//! Working copies of home movies (V2). A movie the window can't play as it is gets a copy that it can,
//! kept in the box's cache: only of the part that plays, as an hour of tape would take minutes to copy
//! and gigabytes to keep, and nobody sees more than a few seconds of it.
//!
//! They are made in the background, one at a time and out of the way of everything else. One that
//! someone is waiting for goes first, beside whatever is being made already.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::collections::{HashMap, HashSet, VecDeque};
use std::ffi::OsString;
use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::Duration;

use boxes::{BoxId, Library, patiently};
use recherish_ffmpeg::{Failed, Ffmpeg, file, words};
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

/// Longer than it takes to make a still last as long as a part, even on a slow laptop.
const STILL_WORK: Duration = Duration::from_secs(5 * 60);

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
    /// What can be played at once. None: it needs a copy, and has none yet, or it was stopped.
    fn look(&self, part: &Part, stopped: &dyn Fn() -> bool) -> Option<Plays>;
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

/// What whoever puts a part in a keepsake has to say while it is made.
pub struct Giver<'a> {
    /// An error if it can't be done, whatever the movie is like: the drive is full, or the movie is gone.
    pub well: &'a dyn Fn() -> Answer<()>,
    /// The movie's still, made again if need be.
    pub still: &'a dyn Fn() -> Answer<PathBuf>,
    pub stopped: &'a dyn Fn() -> bool,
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
        giver: &Giver,
    ) -> Answer<()> {
        let part = part(library, id, shown)?;
        if part.copy().exists() {
            fs::copy(part.copy(), to)?;
            return Ok(());
        }
        let Some(ffmpeg) = &self.ffmpeg else {
            return Err(Why::asked_wrong("nothing here can cut a movie"));
        };
        give_part(ffmpeg, &part, to, giver)
    }

    /// Whether a copy is being made, or somebody waits for one.
    pub fn busy(&self) -> bool {
        self.line.as_ref().is_some_and(|line| {
            let state = line.lock();
            !(state.asked.is_empty() && state.soon.is_empty() && state.doing.is_empty())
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
        } else if let Some(plays) = self.maker.look(&part, &|| false) {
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
            let known = self.maker.look(&part, &stopped);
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
    fn look(&self, part: &Part, stopped: &dyn Fn() -> bool) -> Option<Plays> {
        if part.plays().exists() {
            return Some(Plays::Original);
        }
        if part.copy().exists() {
            return Some(Plays::Copy);
        }
        if part.doesnt_play().exists() {
            return None;
        }
        let record = self.record(&part.original, stopped).ok()?;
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
    plays(ffmpeg, to, stopped)
}

fn plays(ffmpeg: &Ffmpeg, made: &Path, stopped: &dyn Fn() -> bool) -> Result<(), Failed> {
    let made = ffmpeg.record(made, stopped)?;
    if made.plays_as_it_is() && made.duration_sec.is_some() {
        Ok(())
    } else {
        Err(Failed::Refused("its copy doesn't play either".to_owned()))
    }
}

/// Puts the part in `to`. A few movies have no picture left where their part begins: a song sent as a
/// movie with one picture, a download that broke off. Such a one goes along as its still, for as long as
/// its part lasts and with its sound: one odd movie must never cost a family the whole keepsake.
fn give_part(ffmpeg: &Ffmpeg, part: &Part, to: &Path, giver: &Giver) -> Answer<()> {
    let failed = |why: &Failed| Why {
        kind: "failed",
        more: format!("{}: {why:?}", part.original.display()),
    };
    // Why nothing came of it, if that may be the movie's own doing.
    let tried = |done: Result<(), Failed>| -> Answer<Option<Failed>> {
        match done {
            Ok(()) => Ok(None),
            Err(why @ (Failed::Stopped | Failed::NotStarted(_))) => Err(failed(&why)),
            Err(why) => {
                // Asked while what there is of it still takes its room.
                (giver.well)()?;
                patiently(|| File::open(&part.original))?;
                let _ = fs::remove_file(to);
                Ok(Some(why))
            }
        }
    };
    let mut odd = tried(cut(ffmpeg, part, to, giver.stopped))?;
    if let Some(Failed::Refused(_)) = odd {
        // Something else may have been in its way just then.
        odd = tried(cut(ffmpeg, part, to, giver.stopped))?;
    }
    let Some(mut why) = odd else {
        return Ok(());
    };
    eprintln!(
        "{} goes along as its still: {why:?}",
        part.original.display()
    );
    let still = (giver.still)()?;
    let record = ffmpeg.record(&part.original, giver.stopped);
    let sound = record.ok().and_then(|r| Some((r.sound?.track, r.kind)));
    for sound in sound.as_ref().map(Some).into_iter().chain([None]) {
        let made = stand_still(ffmpeg, part, &still, sound, to, giver.stopped);
        match tried(made)? {
            None => return Ok(()),
            Some(because) => why = because,
        }
    }
    Err(failed(&why))
}

/// A movie like any other copy, that shows nothing but the still for as long as the part lasts. `sound` is
/// the movie's track to be heard with it, and what kind of file the movie is.
fn stand_still(
    ffmpeg: &Ffmpeg,
    part: &Part,
    still: &Path,
    sound: Option<&(u32, String)>,
    to: &Path,
    stopped: &dyn Fn() -> bool,
) -> Result<(), Failed> {
    let from = f64::from(part.from) / 1000.0;
    let lasts = f64::from(part.to.saturating_add(TAIL_MS).saturating_sub(part.from)) / 1000.0;
    // Or a "%" in the name of a folder would be taken for a row of pictures.
    let mut how: Vec<OsString> =
        words("-f image2 -pattern_type none -loop 1 -framerate 30 -i").collect();
    how.push(file(still));
    if let Some((track, kind)) = sound {
        // A disc starts its clock again at every recording: the moment is only found from the beginning.
        let (skip, cut) = if kind == "mpeg" {
            (
                String::new(),
                format!("atrim=start={from:.3},asetpts=PTS-{from:.3}/TB,"),
            )
        } else {
            (format!("-ss {from:.3} -t {lasts:.3} "), String::new())
        };
        how.extend(words(&format!("{skip}-i")));
        how.push(file(&part.original));
        // Where it ends before the part does, it is quiet.
        how.extend(words(&format!(
            "-map 1:{track} -af {cut}aresample=async=1:min_hard_comp=0.04:first_pts=0,apad \
             -c:a aac -aac_coder twoloop -b:a 160k -ac 2 -ar 48000"
        )));
    }
    how.extend(words(&format!(
        "-map 0:v -vf scale=w='max(2,trunc(iw/2+0.5)*2)':h='max(2,trunc(ih/2+0.5)*2)':\
         flags=bicubic+accurate_rnd:out_color_matrix=bt709:out_range=tv,setsar=1,format=yuv420p,\
         setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv \
         -c:v libx264 -preset veryfast -crf 20 -profile:v high -g 15 -t {lasts:.3} \
         -map_metadata -1 -map_chapters -1 -f mp4"
    )));
    how.push(file(to));
    ffmpeg.run(how, STILL_WORK, stopped)?;
    plays(ffmpeg, to, stopped)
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
    pub name: String,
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
    use std::os::windows::fs::OpenOptionsExt;
    use std::time::Instant;

    use super::*;
    use crate::pressing::{OnFilm, exact};

    /// Makes nothing, and notes what it was asked for. Each takes until it is let go.
    #[derive(Default)]
    struct Pretend {
        begun: Mutex<Vec<String>>,
        let_go: Mutex<HashSet<String>>,
    }

    struct Shared(Arc<Pretend>);

    impl Maker for Shared {
        fn look(&self, part: &Part, stopped: &dyn Fn() -> bool) -> Option<Plays> {
            if part.id().starts_with("asleep") {
                self.0.begun.lock().unwrap().push(part.id());
                let start = Instant::now();
                while !stopped() && start.elapsed().as_secs() < 3 {
                    thread::sleep(Duration::from_millis(1));
                }
            }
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

    #[test]
    fn a_drive_that_doesnt_answer_holds_no_box_back() {
        let (line, maker) = line(&["Emma/asleep.avi"]);
        maker.has_begun(&["asleep"]);
        let start = Instant::now();
        line.leave(Path::new(r"C:\boxes\Emma"));
        assert!(start.elapsed().as_secs() < 2, "{:?}", start.elapsed());
    }

    // ---- Parts that can't be cut out ----------------------------------------------------------------

    const PATIENCE: Duration = Duration::from_secs(60);

    fn ours() -> Option<Ffmpeg> {
        let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../ffmpeg/built");
        let ours = Ffmpeg::in_folder(&folder);
        assert!(ours.is_some() || std::env::var_os("CI").is_none());
        ours
    }

    fn go(ffmpeg: &Ffmpeg, how: &str, last: OsString) -> Vec<u8> {
        let how = words(how).chain([last]);
        ffmpeg.run(how, PATIENCE, &|| false).unwrap()
    }

    /// A made-up box with one movie in it, whose still is red.
    struct Home {
        ffmpeg: Ffmpeg,
        part: Part,
        still: PathBuf,
        to: PathBuf,
        _temp: tempfile::TempDir,
    }

    impl Home {
        /// None: there is no FFmpeg here. The movie's pictures and its sound last so many seconds.
        fn with(name: &str, pictures: f64, sound: f64) -> Option<Self> {
            let ffmpeg = ours()?;
            let temp = tempfile::tempdir().unwrap();
            // FFmpeg would take such a name for a row of pictures.
            let cache = temp.path().join("100%03d");
            fs::create_dir(&cache).unwrap();
            let part = Part {
                original: temp.path().join(name),
                cache,
                from: 1000,
                to: 3000,
            };
            let kind = if Path::new(name).extension() == Some("mpg".as_ref()) {
                "-c:v mpeg2video -c:a mp2 -f vob"
            } else {
                "-c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -movflags +faststart"
            };
            let made = format!(
                "-f lavfi -i testsrc2=size=320x180:rate=30:duration={pictures} \
                 -f lavfi -i sine=duration={sound}:r=48000 {kind}"
            );
            go(&ffmpeg, &made, file(&part.original));
            let still = temp.path().join("still.jpg");
            let red = "-f lavfi -i color=red:size=321x181 -frames:v 1 -pix_fmt yuvj444p -update 1";
            go(&ffmpeg, red, file(&still));
            let to = part.cache.join("odd-1280.jpg");
            fs::rename(&still, &to).unwrap();
            Some(Self {
                ffmpeg,
                still: to,
                to: temp.path().join("a1.mp4"),
                part,
                _temp: temp,
            })
        }

        fn give(&self) -> Answer<()> {
            self.give_if(&|| Ok(()), &|| false)
        }

        fn give_if(&self, well: &dyn Fn() -> Answer<()>, stopped: &dyn Fn() -> bool) -> Answer<()> {
            let still = || Ok(self.still.clone());
            let giver = Giver {
                well,
                still: &still,
                stopped,
            };
            give_part(&self.ffmpeg, &self.part, &self.to, &giver)
        }

        /// It lasts as long as the part and shows the still from its beginning to its end, and so do its
        /// exact pictures for the TV video. Gives how loud it gets.
        fn stands_still(&self) -> u16 {
            let record = self.ffmpeg.record(&self.to, &|| false).unwrap();
            assert!(record.plays_as_it_is(), "{record:?}");
            assert!(
                (record.duration_sec.unwrap() - 2.5).abs() < 0.05,
                "{record:?}"
            );
            let picture = record.picture.unwrap();
            assert_eq!((picture.width, picture.height), (322, 182));

            let on_film = OnFilm {
                pictures: 62,
                ..OnFilm::default()
            };
            let film = self.to.with_file_name("film.mp4");
            let how = exact(&on_film, &self.to, &film);
            self.ffmpeg.run(how, PATIENCE, &|| false).unwrap();
            for (movie, pictures) in [(&self.to, 75), (&film, 62)] {
                let dots = self.said(movie, "-map 0:v -vf scale=1:1 -pix_fmt rgb24 -f rawvideo");
                assert_eq!(dots.len(), pictures * 3);
                for dot in dots.as_chunks::<3>().0 {
                    assert!(dot[0] > 240 && dot[1] < 15 && dot[2] < 15, "{dot:?}");
                }
            }
            let heard = self.said(&self.to, "-map 0:a -ac 1 -f s16le");
            let loud = heard.as_chunks::<2>().0.iter();
            loud.map(|b| i16::from_le_bytes(*b).unsigned_abs())
                .max()
                .unwrap()
        }

        fn said(&self, movie: &Path, how: &str) -> Vec<u8> {
            let how = words("-i").chain([file(movie)]).chain(words(how));
            let how = how.chain(["pipe:1".into()]);
            self.ffmpeg.run(how, PATIENCE, &|| false).unwrap()
        }
    }

    #[test]
    fn a_movie_whose_picture_ends_early_goes_along_as_its_still_with_its_sound() {
        // A song with one picture, and movies that lost their pictures after a moment, one from a disc.
        for (name, pictures, sound) in [
            ("a.mp4", 0.03, 5.0),
            ("a.mp4", 0.7, 5.0),
            ("a.mpg", 0.7, 5.0),
        ] {
            let Some(home) = Home::with(name, pictures, sound) else {
                return;
            };
            let cut = cut(&home.ffmpeg, &home.part, &home.to, &|| false);
            assert!(matches!(cut, Err(Failed::Refused(_))), "{cut:?}");
            home.give().unwrap();
            assert!(home.stands_still() > 2000);
        }
    }

    #[test]
    fn a_download_that_broke_off_goes_along_as_its_still() {
        let Some(home) = Home::with("a.mp4", 20.0, 20.0) else {
            return;
        };
        let movie = &home.part.original;
        let whole = fs::metadata(movie).unwrap().len();
        let file = File::options().write(true).open(movie).unwrap();
        file.set_len(whole / 25).unwrap();
        drop(file);
        assert!(cut(&home.ffmpeg, &home.part, &home.to, &|| false).is_err());
        home.give().unwrap();
        // Nothing of the part's sound came down either.
        assert!(home.stands_still() < 100);
    }

    #[test]
    fn a_movie_that_is_well_is_cut() {
        let Some(home) = Home::with("a.mp4", 3.0, 3.0) else {
            return;
        };
        home.give().unwrap();
        let first = home.said(
            &home.to,
            "-map 0:v -frames:v 1 -vf scale=1:1 -pix_fmt rgb24 -f rawvideo",
        );
        assert!(first[1] > 40, "{first:?}");
    }

    #[test]
    fn what_is_not_the_movies_fault_is_told() {
        let Some(home) = Home::with("a.mp4", 0.03, 5.0) else {
            return;
        };
        let full = || Err(std::io::Error::from(std::io::ErrorKind::StorageFull).into());
        assert_eq!(home.give_if(&full, &|| false).unwrap_err().kind, "no room");
        let gone = || Err(boxes::Error::NoSuchFile.into());
        assert_eq!(home.give_if(&gone, &|| false).unwrap_err().kind, "gone");
        assert!(home.give_if(&|| Ok(()), &|| true).is_err());

        // Another program has it all to itself. It may be let go of before they try again.
        let _ = fs::remove_file(&home.to);
        let mut only_one = File::options();
        let held = only_one.read(true).share_mode(0).open(&home.part.original);
        assert_eq!(home.give().unwrap_err().kind, "failed");
        drop(held);
        home.give().unwrap();
    }
}
