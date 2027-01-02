//! Measures how loud each home movie, message and song in a box is (`crates/ffmpeg/src/loud.rs` says how), and
//! finds the beat of each song (`crates/beats`): once, in the background, one at a time, and only while the PC has
//! nothing else to do for the family. A two-hour tape is read from beginning to end for it, which takes a minute
//! or more.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::path::Path;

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
use crate::turns::Turns;

#[derive(Default)]
pub struct Listening {
    ffmpeg: Option<Ffmpeg>,
    turns: Turns,
}

impl Listening {
    pub fn new(ffmpeg: Option<Ffmpeg>) -> Self {
        Self {
            ffmpeg,
            ..Self::default()
        }
    }

    /// Stops everything asked for a box, and waits until none of its files is open any more.
    pub fn leave(&self, id: BoxId) {
        self.turns.leave(id);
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
        let done = listening.turns.in_turn(id, &busy, |stop| {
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
