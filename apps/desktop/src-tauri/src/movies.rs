//! Working copies of home movies (V2). A movie the window can't play as it is gets a copy that it can,
//! kept in the box's cache: only of the part that plays, as an hour of tape would take minutes to copy
//! and gigabytes to keep, and nobody sees more than a few seconds of it.
//!
//! They are made in the background, one at a time and out of the way of everything else. One that
//! someone is waiting for goes first, beside whatever is being made already.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::collections::{HashMap, HashSet, VecDeque};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::thread;

use boxes::{BoxId, Library};
use recherish_ffmpeg::{Failed, Ffmpeg};
use serde::{Deserialize, Serialize};
use tauri::async_runtime::{Receiver, Sender, channel};
use tauri::{AppHandle, Manager, State};

use crate::boxes_on_pc::{Answer, Boxes, Why};

/// A movie in a box, and the part of it that plays, in thousandths of a second.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
struct Part {
    original: PathBuf,
    /// The box's folder in the cache.
    cache: PathBuf,
    from: u32,
    to: u32,
}

/// How much longer a copy is than its part, so that its end never shows.
const TAIL_MS: u32 = 500;

impl Part {
    /// The movie's name in the box, without its ending.
    fn id(&self) -> String {
        let id = self.original.file_stem().unwrap_or_default();
        id.to_string_lossy().into_owned()
    }

    fn copy(&self) -> PathBuf {
        let name = format!("{}-part-{}-{}.mp4", self.id(), self.from, self.to);
        self.cache.join(name)
    }

    /// Two empty files that say whether the window plays the movie as it is, so that it needn't be
    /// looked at again. The second goes before what the movie says of itself: it was tried.
    fn plays(&self) -> PathBuf {
        self.cache.join(format!("{}-plays", self.id()))
    }

    fn doesnt_play(&self) -> PathBuf {
        self.cache.join(format!("{}-doesnt-play", self.id()))
    }
}

/// What the window should play for a movie.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Plays {
    Original,
    Copy,
    /// Neither: the print keeps its still.
    Nothing,
}

/// How the copies are made: by FFmpeg, or a stand-in in the tests here.
trait Maker: Send + Sync {
    /// What can be played at once. None: it needs a copy, and has none yet.
    fn look(&self, part: &Part) -> Option<Plays>;
    /// Makes the copy. None: it was stopped.
    fn make(&self, part: &Part, stopped: &dyn Fn() -> bool) -> Option<Plays>;
}

// ---- The line ---------------------------------------------------------------------------------------

pub struct Movies {
    /// None where it hasn't been built: then every movie is played as it is.
    ffmpeg: Option<Ffmpeg>,
    line: Option<Arc<Line>>,
}

struct Line {
    maker: Box<dyn Maker>,
    state: Mutex<Waiting>,
    /// Something was added to the line, or is done.
    changed: Condvar,
}

#[derive(Default)]
struct Waiting {
    /// Someone is looking at these now. The latest is first.
    asked: VecDeque<Part>,
    /// These will be needed, in this order.
    soon: VecDeque<Part>,
    doing: Vec<(Part, Arc<AtomicBool>)>,
    /// No copy could be made, and another try won't change that until the app is opened again.
    hopeless: HashSet<Part>,
    asking: HashMap<Part, Vec<Sender<Plays>>>,
}

enum Asked {
    Now(Plays),
    /// When its copy is ready.
    Later(Receiver<Plays>),
}

impl Movies {
    pub fn new(ffmpeg: Option<Ffmpeg>) -> Self {
        let line = ffmpeg.clone().map(|f| Line::start(Box::new(f)));
        Self { ffmpeg, line }
    }

    /// Puts a part of a movie in a keepsake folder: the copy that Watch plays, if there is one.
    pub fn give(
        &self,
        library: &Library,
        id: BoxId,
        shown: &Shown,
        to: &Path,
        stopped: &dyn Fn() -> bool,
    ) -> Answer<()> {
        let part = part(library, id, shown)?;
        if part.copy().exists() {
            fs::copy(part.copy(), to)?;
            return Ok(());
        }
        let Some(ffmpeg) = &self.ffmpeg else {
            return Err(Why::asked_wrong("nothing here can cut a movie"));
        };
        cut(ffmpeg, &part, to, stopped).map_err(|why| Why {
            kind: "failed",
            more: format!("{}: {why:?}", shown.name),
        })
    }

    /// Lets go of every movie of a box, before the box is thrown away.
    pub fn leave(&self, library: &Library, id: BoxId) {
        if let (Some(line), Ok((originals, _))) = (&self.line, library.where_kept(id)) {
            line.leave(&originals);
        }
    }
}

impl Line {
    fn start(maker: Box<dyn Maker>) -> Arc<Self> {
        let line = Arc::new(Self {
            maker,
            state: Mutex::default(),
            changed: Condvar::new(),
        });
        for only_asked in [false, true] {
            let line = Arc::clone(&line);
            thread::spawn(move || line.work(only_asked));
        }
        line
    }

    fn lock(&self) -> MutexGuard<'_, Waiting> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn wait<'a>(&self, state: MutexGuard<'a, Waiting>) -> MutexGuard<'a, Waiting> {
        let changed = self.changed.wait(state);
        changed.unwrap_or_else(PoisonError::into_inner)
    }

    /// Parts that will be needed, in this order: before any others that nobody is waiting for.
    fn soon(&self, parts: Vec<Part>) {
        let mut state = self.lock();
        state.soon.retain(|p| !parts.contains(p));
        for part in parts.into_iter().rev() {
            state.soon.push_front(part);
        }
        self.changed.notify_all();
    }

    /// What to play for a movie that is being looked at now. With `anyway`, what was said before turned
    /// out not to play.
    fn ask(&self, part: Part, anyway: bool) -> Asked {
        if anyway {
            // It is copied, again if need be, whatever it says about itself.
            let _ = fs::create_dir_all(&part.cache);
            let _ = fs::write(part.doesnt_play(), "");
            for old in [part.plays(), part.copy()] {
                let _ = fs::remove_file(old);
            }
        } else if let Some(plays) = self.maker.look(&part) {
            return Asked::Now(plays);
        }
        let mut state = self.lock();
        if state.hopeless.contains(&part) {
            return Asked::Now(Plays::Nothing);
        }
        let (tell, hear) = channel(1);
        state.asking.entry(part.clone()).or_default().push(tell);
        if !state.doing.iter().any(|(p, _)| *p == part) {
            state.asked.retain(|p| *p != part);
            state.asked.push_front(part);
            self.changed.notify_all();
        }
        Asked::Later(hear)
    }

    fn leave(&self, folder: &Path) {
        let mut state = self.lock();
        let is_in = |part: &Part| part.original.starts_with(folder);
        state.asked.retain(|p| !is_in(p));
        state.soon.retain(|p| !is_in(p));
        state.asking.retain(|p, _| !is_in(p));
        for (_, stop) in state.doing.iter().filter(|(p, _)| is_in(p)) {
            stop.store(true, Relaxed);
        }
        // Until it is, Windows won't let the folder go.
        while state.doing.iter().any(|(p, _)| is_in(p)) {
            state = self.wait(state);
        }
    }

    /// One of the two who work: the second only on what someone is waiting for.
    fn work(&self, only_asked: bool) {
        loop {
            let (part, stop) = self.next(only_asked);
            let stopped = || stop.load(Relaxed);
            let known = self.maker.look(&part);
            let plays = known.or_else(|| self.maker.make(&part, &stopped));
            let mut state = self.lock();
            state.doing.retain(|(p, _)| *p != part);
            if let Some(plays) = plays {
                for tell in state.asking.remove(&part).into_iter().flatten() {
                    let _ = tell.try_send(plays);
                }
                if plays == Plays::Nothing {
                    state.hopeless.insert(part);
                }
            }
            self.changed.notify_all();
        }
    }

    fn next(&self, only_asked: bool) -> (Part, Arc<AtomicBool>) {
        let mut state = self.lock();
        loop {
            let mut next = state.asked.pop_front();
            if next.is_none() && !only_asked {
                next = state.soon.pop_front();
            }
            let Some(part) = next else {
                state = self.wait(state);
                continue;
            };
            let known = state.hopeless.contains(&part);
            if !known && !state.doing.iter().any(|(p, _)| *p == part) {
                let stop = Arc::new(AtomicBool::new(false));
                state.doing.push((part.clone(), Arc::clone(&stop)));
                return (part, stop);
            }
        }
    }
}

// ---- Making them ------------------------------------------------------------------------------------

impl Maker for Ffmpeg {
    fn look(&self, part: &Part) -> Option<Plays> {
        if part.plays().exists() {
            return Some(Plays::Original);
        }
        if part.copy().exists() {
            return Some(Plays::Copy);
        }
        if part.doesnt_play().exists() {
            return None;
        }
        let record = self.record(&part.original, &|| false).ok()?;
        record.plays_as_it_is().then(|| {
            // If this can't be written, it is only looked at again next time.
            let _ = fs::create_dir_all(&part.cache);
            let _ = fs::write(part.plays(), "");
            Plays::Original
        })
    }

    fn make(&self, part: &Part, stopped: &dyn Fn() -> bool) -> Option<Plays> {
        match copy(self, part, stopped) {
            Ok(()) => Some(Plays::Copy),
            Err(Failed::Stopped) => None,
            Err(why) => {
                eprintln!("{}: no working copy: {why:?}", part.original.display());
                Some(Plays::Nothing)
            }
        }
    }
}

fn copy(ffmpeg: &Ffmpeg, part: &Part, stopped: &dyn Fn() -> bool) -> Result<(), Failed> {
    fs::create_dir_all(&part.cache).map_err(Failed::NotStarted)?;
    // Only one app is open at a time, and it makes each copy once: nobody else has this. It may have
    // been left by a crash, or by the app being closed.
    let unfinished = part.copy().with_extension("part");
    let _ = fs::remove_file(&unfinished);
    let made = cut(ffmpeg, part, &unfinished, stopped).and_then(|()| {
        clear_others(part);
        fs::rename(&unfinished, part.copy()).map_err(Failed::NotStarted)
    });
    if made.is_err() {
        let _ = fs::remove_file(&unfinished);
    }
    made
}

/// Copies the part out of the movie, as a movie of its own that begins at 0 and plays anywhere.
fn cut(ffmpeg: &Ffmpeg, part: &Part, to: &Path, stopped: &dyn Fn() -> bool) -> Result<(), Failed> {
    let movie = ffmpeg.look(&part.original, stopped)?;
    let seconds = |ms: u32| f64::from(ms) / 1000.0;
    let shown = seconds(part.from)..seconds(part.to.saturating_add(TAIL_MS));
    ffmpeg.copy(&movie, Some(&shown), to, stopped)?;
    let made = ffmpeg.record(to, stopped)?;
    if made.plays_as_it_is() && made.duration_sec.is_some() {
        Ok(())
    } else {
        Err(Failed::Refused("its copy doesn't play either".to_owned()))
    }
}

/// Another look plays more or less of each movie: the copies made for the last one go.
fn clear_others(part: &Part) {
    let ours = format!("{}-part-", part.id());
    for file in fs::read_dir(&part.cache).into_iter().flatten().flatten() {
        let name = file.file_name();
        let name = name.to_string_lossy();
        if name.starts_with(&ours) && name.ends_with(".mp4") {
            let _ = fs::remove_file(file.path());
        }
    }
}

// ---- What the page may ask --------------------------------------------------------------------------

/// A movie in the open box, and the part of it that plays, in thousandths of a second.
#[derive(Debug, Deserialize)]
pub struct Shown {
    name: String,
    from: u32,
    to: u32,
}

impl Shown {
    /// The most its copy can take, in bytes: `Ffmpeg::copy` holds it to 32 million bits a second, and
    /// its sound is little beside that.
    pub fn at_most(&self) -> u64 {
        let ms = self.to.saturating_sub(self.from).saturating_add(TAIL_MS);
        u64::from(ms) * 4_200
    }
}

/// The file the window should play.
#[derive(Serialize)]
pub struct ToPlay {
    /// "original", which holds the whole movie, or "small", as `files.rs` has them.
    kind: &'static str,
    name: String,
}

fn part(library: &Library, id: BoxId, shown: &Shown) -> Answer<Part> {
    // Asked for first, as it trusts no name.
    let original = library.original(id, &shown.name)?;
    let (_, cache) = library.where_kept(id)?;
    Ok(Part {
        original,
        cache,
        from: shown.from,
        to: shown.to,
    })
}

/// What to play for a movie that is being looked at, answered when it can be played. With `anyway`,
/// what was answered before didn't play after all.
#[tauri::command]
pub async fn movie_to_play(
    id: String,
    shown: Shown,
    anyway: bool,
    app: AppHandle,
) -> Answer<Option<ToPlay>> {
    let asked = crate::adding::aside(move || -> Answer<(Part, Asked)> {
        let library = app.state::<Boxes>().library();
        let part = part(&library, BoxId::parse(&id)?, &shown)?;
        let asked = match &app.state::<Movies>().line {
            Some(line) => line.ask(part.clone(), anyway),
            None if anyway => Asked::Now(Plays::Nothing),
            None => Asked::Now(Plays::Original),
        };
        Ok((part, asked))
    });
    let (part, asked) = asked.await??;
    let plays = match asked {
        Asked::Now(plays) => plays,
        Asked::Later(mut hear) => hear.recv().await.unwrap_or(Plays::Nothing),
    };
    let (kind, file) = match plays {
        Plays::Original => ("original", part.original),
        Plays::Copy => ("small", part.copy()),
        Plays::Nothing => return Ok(None),
    };
    let name = file.file_name().unwrap_or_default();
    let name = name.to_string_lossy().into_owned();
    Ok(Some(ToPlay { kind, name }))
}

/// The movies of the open box, or of the story about to be watched, in the order they will be needed.
#[tauri::command(async)]
pub fn movies_soon(
    id: &str,
    shown: Vec<Shown>,
    boxes: State<'_, Boxes>,
    movies: State<'_, Movies>,
) -> Answer<()> {
    let (library, id) = (boxes.library(), BoxId::parse(id)?);
    let parts = shown.iter().filter_map(|s| part(&library, id, s).ok());
    if let Some(line) = &movies.line {
        line.soon(parts.collect());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, Instant};

    use super::*;

    /// Makes nothing, and notes what it was asked for. Each takes until it is let go.
    #[derive(Default)]
    struct Pretend {
        begun: Mutex<Vec<String>>,
        let_go: Mutex<HashSet<String>>,
    }

    struct Shared(Arc<Pretend>);

    impl Maker for Shared {
        fn look(&self, part: &Part) -> Option<Plays> {
            part.id().starts_with("phone").then_some(Plays::Original)
        }

        fn make(&self, part: &Part, stopped: &dyn Fn() -> bool) -> Option<Plays> {
            let name = part.id();
            self.0.begun.lock().unwrap().push(name.clone());
            while !self.0.let_go.lock().unwrap().contains(&name) {
                if stopped() {
                    return None;
                }
                thread::sleep(Duration::from_millis(1));
            }
            Some(if name.starts_with("torn") {
                Plays::Nothing
            } else {
                Plays::Copy
            })
        }
    }

    impl Pretend {
        fn finish(&self, name: &str) {
            self.let_go.lock().unwrap().insert(name.to_owned());
        }

        /// Waits until these have been begun, in this order.
        fn has_begun(&self, names: &[&str]) {
            let start = Instant::now();
            while *self.begun.lock().unwrap() != names {
                let begun = self.begun.lock().unwrap().clone();
                assert!(start.elapsed().as_secs() < 5, "{begun:?}, not {names:?}");
                thread::sleep(Duration::from_millis(1));
            }
        }
    }

    fn part(name: &str) -> Part {
        Part {
            original: Path::new(r"C:\boxes").join(name),
            cache: PathBuf::from(r"C:\cache"),
            from: 1000,
            to: 9000,
        }
    }

    fn line(names: &[&str]) -> (Arc<Line>, Arc<Pretend>) {
        let maker = Arc::new(Pretend::default());
        let line = Line::start(Box::new(Shared(Arc::clone(&maker))));
        line.soon(names.iter().map(|n| part(n)).collect());
        (line, maker)
    }

    fn hear(asked: Asked) -> Option<Plays> {
        match asked {
            Asked::Now(plays) => Some(plays),
            Asked::Later(mut hear) => hear.blocking_recv(),
        }
    }

    #[test]
    fn one_at_a_time_and_each_once() {
        let (line, maker) = line(&["phone.mp4", "1.avi", "2.avi"]);
        maker.has_begun(&["1"]);
        line.soon(vec![part("2.avi"), part("1.avi")]);
        thread::sleep(Duration::from_millis(30));
        maker.has_begun(&["1"]);
        maker.finish("1");
        maker.has_begun(&["1", "2"]);
    }

    #[test]
    fn the_one_looked_at_goes_first_beside_the_one_being_made() {
        let (line, maker) = line(&["1.avi", "2.avi", "3.avi"]);
        maker.has_begun(&["1"]);
        let three = line.ask(part("3.avi"), false);
        maker.has_begun(&["1", "3"]);
        // Asked for again, and the one that was being made all along: neither is begun twice.
        let again = line.ask(part("3.avi"), false);
        let one = line.ask(part("1.avi"), false);
        maker.finish("3");
        assert_eq!(hear(three), Some(Plays::Copy));
        assert_eq!(hear(again), Some(Plays::Copy));
        maker.finish("1");
        assert_eq!(hear(one), Some(Plays::Copy));
        maker.has_begun(&["1", "3", "2"]);
    }

    #[test]
    fn a_story_is_made_ready_in_its_order() {
        let (line, maker) = line(&["1.avi", "2.avi", "3.avi", "4.avi"]);
        maker.has_begun(&["1"]);
        // Watch is opened, and later someone skips ahead in it.
        line.soon(vec![part("4.avi"), part("2.avi"), part("3.avi")]);
        maker.finish("1");
        maker.has_begun(&["1", "4"]);
        let three = line.ask(part("3.avi"), false);
        maker.has_begun(&["1", "4", "3"]);
        maker.finish("3");
        assert_eq!(hear(three), Some(Plays::Copy));
        maker.finish("4");
        maker.has_begun(&["1", "4", "3", "2"]);
    }

    #[test]
    fn a_movie_that_plays_is_not_kept_waiting() {
        let (line, maker) = line(&["1.avi"]);
        let two = line.ask(part("2.avi"), false);
        let phone = line.ask(part("phone.mp4"), false);
        assert!(matches!(phone, Asked::Now(Plays::Original)));
        maker.finish("2");
        assert_eq!(hear(two), Some(Plays::Copy));
    }

    #[test]
    fn a_torn_one_is_tried_once() {
        let (line, maker) = line(&["torn.avi"]);
        maker.has_begun(&["torn"]);
        let torn = line.ask(part("torn.avi"), false);
        maker.finish("torn");
        assert_eq!(hear(torn), Some(Plays::Nothing));
        line.soon(vec![part("torn.avi"), part("1.avi")]);
        maker.has_begun(&["torn", "1"]);
        let again = line.ask(part("torn.avi"), false);
        assert!(matches!(again, Asked::Now(Plays::Nothing)));
    }

    #[test]
    fn a_box_thrown_away_is_let_go_of() {
        let (line, maker) = line(&["Emma/1.avi", "Emma/2.avi", "Emma/3.avi", "Dad/4.avi"]);
        maker.has_begun(&["1"]);
        let two = line.ask(part("Emma/2.avi"), false);
        maker.has_begun(&["1", "2"]);
        line.leave(Path::new(r"C:\boxes\Emma"));
        // Nobody holds anything of hers any more, and whoever waited is told.
        assert_eq!(hear(two), None);
        maker.has_begun(&["1", "2", "4"]);
        let state = line.lock();
        assert!(state.doing.iter().all(|(p, _)| p.id() == "4"));
    }
}
