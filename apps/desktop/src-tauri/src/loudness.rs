//! Measures how loud each home movie, message and song in a box is (`crates/ffmpeg/src/loud.rs` says how), and
//! finds the beat of each song (`crates/beats`): once, in the background, one at a time, and only while the PC has
//! nothing else to do for the family. A two-hour tape is read from beginning to end for it, which takes a minute
//! or more.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::path::Path;
use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use boxes::BoxId;
use recherish_ffmpeg::{Ffmpeg, Loud};
use recherish_indexer::Stop;
use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use crate::adding::{Hands, aside};
use crate::boxes_on_pc::{Answer, Boxes, Why};
use crate::filming::Filming;
use crate::keepsakes::Saving;
use crate::movies::Movies;

/// How often it looks whether the PC is still busy with something else.
const LOOK_AGAIN: Duration = Duration::from_millis(300);

/// Who waits to be measured. The first is being measured, or is next.
#[derive(Default)]
pub struct Listening {
    ffmpeg: Option<Ffmpeg>,
    line: Mutex<Vec<(BoxId, Stop)>>,
    changed: Condvar,
}

/// A place in the line. It is given up with this, however the measuring ends.
struct Place<'a>(&'a Listening, Stop);

impl Listening {
    pub fn new(ffmpeg: Option<Ffmpeg>) -> Self {
        Self {
            ffmpeg,
            ..Self::default()
        }
    }

    fn lock(&self) -> MutexGuard<'_, Vec<(BoxId, Stop)>> {
        self.line.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Does `work` when it is its turn and nobody is `busy`. None when the box was let go of meanwhile.
    fn in_turn<T>(
        &self,
        id: BoxId,
        busy: &dyn Fn() -> bool,
        work: impl FnOnce(&Stop) -> T,
    ) -> Option<T> {
        let stop = Stop::default();
        self.lock().push((id, stop.clone()));
        let place = Place(self, stop);
        let mut line = self.lock();
        while !place.1.asked() && (!is_first(&line, &place.1) || busy()) {
            let woken = self.changed.wait_timeout(line, LOOK_AGAIN);
            line = woken.unwrap_or_else(PoisonError::into_inner).0;
        }
        drop(line);
        if place.1.asked() {
            return None;
        }
        let done = work(&place.1);
        (!place.1.asked()).then_some(done)
    }

    /// Stops everything asked for a box, and waits until none of its files is open any more: Windows wouldn't let
    /// the folder go.
    pub fn leave(&self, id: BoxId) {
        let mut line = self.lock();
        let of_box = |line: &[(BoxId, Stop)]| {
            let of_box = line.iter().filter(|(of, _)| *of == id);
            of_box.map(|(_, stop)| stop.clone()).collect::<Vec<_>>()
        };
        for stop in of_box(&line) {
            stop.stop();
        }
        self.changed.notify_all();
        while !of_box(&line).is_empty() {
            let woken = self.changed.wait(line);
            line = woken.unwrap_or_else(PoisonError::into_inner);
        }
    }
}

fn is_first(line: &[(BoxId, Stop)], stop: &Stop) -> bool {
    line.first().is_some_and(|(_, first)| first.is(stop))
}

impl Drop for Place<'_> {
    fn drop(&mut self) {
        self.0.lock().retain(|(_, stop)| !stop.is(&self.1));
        self.0.changed.notify_all();
    }
}

/// Does `work` with a file in a box when everything else has been done, one after another.
async fn listen<T: Send + 'static>(
    app: AppHandle,
    id: String,
    asset: String,
    work: fn(&Ffmpeg, &Path, &Stop) -> Answer<T>,
) -> Answer<T> {
    let measured = aside(move || {
        let id = BoxId::parse(&id)?;
        let listening = app.state::<Listening>();
        let Some(ffmpeg) = &listening.ffmpeg else {
            return Err(Why::asked_wrong("nothing here can measure it"));
        };
        let busy = || {
            app.state::<Movies>().busy()
                || app.state::<Hands>().busy()
                || app.state::<Filming>().going()
                || app.state::<Saving>().filling()
        };
        let done = listening.in_turn(id, &busy, |stop| {
            let file = app.state::<Boxes>().library().original(id, &asset)?;
            work(ffmpeg, &file, stop)
        });
        // That is no fault, and nobody waits for it any more.
        done.unwrap_or_else(|| Err(closed()))
    });
    measured.await?
}

fn closed() -> Why {
    Why {
        kind: "stopped",
        more: "the box was closed".into(),
    }
}

/// How loud a movie, a message or a song in a box is. `asset` is its file there. Answered when it is known, which
/// may take a while: everything else goes first.
#[tauri::command]
pub async fn loudness(id: String, asset: String, app: AppHandle) -> Answer<Loud> {
    let how =
        |ffmpeg: &Ffmpeg, file: &Path, stop: &Stop| Ok(ffmpeg.loudness(file, &|| stop.asked())?);
    listen(app, id, asset, how).await
}

/// When somebody would tap along with a song, as `Beat` in `packages/schema/src/project.ts` has it.
#[derive(Debug, Serialize)]
pub struct Beat {
    at: Vec<f64>,
    bars: Vec<f64>,
}

/// The beats of a song in a box. Both are empty where it has none. Answered like `loudness`.
#[tauri::command]
pub async fn beats(id: String, asset: String, app: AppHandle) -> Answer<Beat> {
    listen(app, id, asset, beats_of).await
}

fn beats_of(ffmpeg: &Ffmpeg, file: &Path, stop: &Stop) -> Answer<Beat> {
    let sound = ffmpeg.numbers(file, recherish_beats::RATE, &|| stop.asked())?;
    let found = recherish_beats::find(&sound, &|| stop.asked()).ok_or_else(closed)?;
    Ok(Beat {
        at: found.at,
        bars: found.bars,
    })
}

/// The box was closed: nobody needs to know any more.
#[tauri::command(async)]
pub fn loudness_left(id: &str, listening: State<'_, Listening>) -> Answer<()> {
    listening.leave(BoxId::parse(id)?);
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
    use std::sync::mpsc::channel;
    use std::thread;
    use std::time::Instant;

    use super::*;

    const EMMA: &str = "7d8f6a3e-52c1-4b8e-9f0d-3c1a2b4d5e6f";
    const DAD: &str = "0b9d2c11-6a75-4f0e-8a55-1f2e3d4c5b6a";

    fn id(of: &str) -> BoxId {
        BoxId::parse(of).unwrap()
    }

    fn free() -> bool {
        false
    }

    fn waits(listening: &Listening, many: usize) {
        let start = Instant::now();
        while listening.lock().len() != many {
            assert!(start.elapsed().as_secs() < 5);
            thread::sleep(Duration::from_millis(1));
        }
    }

    #[test]
    fn one_at_a_time_and_in_the_order_they_were_asked_for() {
        let listening = Arc::new(Listening::default());
        let (go, wait) = channel::<()>();
        let done = Arc::new(Mutex::new(Vec::new()));
        let mut all = Vec::new();
        let mut wait = Some(wait);
        for n in 0..3 {
            let (listening, done, wait) = (Arc::clone(&listening), Arc::clone(&done), wait.take());
            let there = n + 1;
            let ours = Arc::clone(&listening);
            all.push(thread::spawn(move || {
                ours.in_turn(id(EMMA), &free, |_| {
                    if let Some(wait) = wait {
                        wait.recv().unwrap();
                    }
                    done.lock().unwrap().push(n);
                })
            }));
            waits(&listening, there);
        }
        thread::sleep(Duration::from_millis(30));
        assert!(done.lock().unwrap().is_empty());
        go.send(()).unwrap();
        for one in all {
            assert!(one.join().unwrap().is_some());
        }
        assert_eq!(*done.lock().unwrap(), [0, 1, 2]);
        waits(&listening, 0);
    }

    #[test]
    fn everything_else_goes_first() {
        let listening = Listening::default();
        let busy = AtomicBool::new(true);
        thread::scope(|s| {
            let asked = s.spawn(|| {
                listening.in_turn(id(EMMA), &|| busy.load(Relaxed), |_| busy.load(Relaxed))
            });
            thread::sleep(Duration::from_millis(50));
            assert!(!asked.is_finished());
            busy.store(false, Relaxed);
            assert_eq!(asked.join().unwrap(), Some(false));
        });
    }

    #[test]
    fn a_box_that_is_closed_is_let_go_of_at_once() {
        let listening = Listening::default();
        thread::scope(|s| {
            let hers = s.spawn(|| {
                listening.in_turn(id(EMMA), &free, |stop| {
                    while !stop.asked() {
                        thread::sleep(Duration::from_millis(1));
                    }
                })
            });
            waits(&listening, 1);
            let next = s.spawn(|| listening.in_turn(id(EMMA), &free, |_| ()));
            waits(&listening, 2);
            let his = s.spawn(|| listening.in_turn(id(DAD), &|| true, |_| ()));
            waits(&listening, 3);
            listening.leave(id(EMMA));
            // By now nothing of hers is open.
            assert_eq!(listening.lock().len(), 1);
            assert_eq!(hers.join().unwrap(), None);
            assert_eq!(next.join().unwrap(), None);
            assert!(!his.is_finished());
            listening.leave(id(DAD));
            assert_eq!(his.join().unwrap(), None);
        });
    }
}
