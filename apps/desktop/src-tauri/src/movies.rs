//! Working copies of home movies (V2). A movie the window can't play as it is gets a copy that it can,
//! kept in the box's cache: only of the part that plays, as an hour of tape would take minutes to copy
//! and gigabytes to keep, and nobody sees more than a few seconds of it.
//!
//! They are made in the background, one at a time and out of the way of everything else. One that
//! someone is waiting for goes first, beside whatever is being made already.
//!
//! What is too quiet gets a louder copy, also when the window could play it as it is: a page can turn sound
//! down, but never up. So do messages and songs of their own, which stand in the same line.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::collections::{HashMap, HashSet, VecDeque};
use std::ffi::OsString;
use std::fs::{self, File};
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::Duration;

use boxes::{A_MINUTE, BoxId, Error, Library, patiently, patiently_for};
use recherish_ffmpeg::{AS_AAC, Failed, Ffmpeg, Sound, Sounding, copied, file, words};
use serde::{Deserialize, Serialize};
use tauri::async_runtime::{Receiver, Sender, channel};
use tauri::{AppHandle, Manager, State};

use crate::boxes_on_pc::{Answer, Boxes, Why};
use crate::diary;
use crate::keeping::Reel;
use crate::keepsakes::stem;

/// A movie in a box, and the part of it that plays; or a message or a song, all of it.
#[derive(Clone, Debug)]
struct Part {
    /// Its file's name in the box.
    name: String,
    /// Where it can be read.
    reel: Reel,
    /// The box's folder in the cache.
    cache: PathBuf,
    what: What,
    sounding: Sounding,
}

/// Wherever it is read: while it is copied into the box, it is the same part with the same copy.
impl PartialEq for Part {
    fn eq(&self, other: &Self) -> bool {
        self.is() == other.is()
    }
}

impl Eq for Part {}

impl Hash for Part {
    fn hash<H: Hasher>(&self, state: &mut H) {
        self.is().hash(state);
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
enum What {
    /// From when to when, in thousandths of a second.
    Movie {
        from: u32,
        to: u32,
    },
    Sound,
}

/// So many tenths of a dB is the most a copy is made louder. More would lift the hiss of an old tape as well.
const MOST_LOUDER: f64 = 120.0;

/// How much longer a copy is than its part, so that its end never shows.
const TAIL_MS: u32 = 500;

/// Longer than it takes to make a still last as long as a part, even on a slow laptop.
const STILL_WORK: Duration = Duration::from_secs(5 * 60);

impl Part {
    fn is(&self) -> (&Path, &str, What, Sounding) {
        (&self.cache, &self.name, self.what, self.sounding)
    }

    /// The movie's name in the box, without its ending.
    fn id(&self) -> &str {
        stem(&self.name)
    }

    /// The movie it is a part of, whichever part.
    fn movie(&self) -> PathBuf {
        self.cache.join(&self.name)
    }

    /// Its name says what it holds and how loud it is, so that one made for something else is never taken for
    /// it. Those from before that was said were 3 dB too quiet where the movie has one channel of sound.
    fn copy(&self) -> PathBuf {
        let sounding = match self.sounding {
            Sounding::AsItIs => "0".to_owned(),
            Sounding::Louder(tenths) => tenths.to_string(),
            Sounding::Silent => "silent".to_owned(),
        };
        let name = match self.what {
            What::Movie { from, to } => format!("{from}-{to}-{sounding}.mp4"),
            What::Sound => format!("{sounding}.m4a"),
        };
        self.cache.join(format!("{}{name}", self.copies()))
    }

    /// How the names of all its copies begin.
    fn copies(&self) -> String {
        let what = match self.what {
            What::Movie { .. } => "part",
            What::Sound => "sound",
        };
        format!("{}-{what}-", self.id())
    }

    fn is_louder(&self) -> bool {
        matches!(self.sounding, Sounding::Louder(_))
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
    /// Makes the copy. None: it was stopped. Other copies go for it, but those that are `wanted`.
    fn make(
        &self,
        part: &Part,
        wanted: &dyn Fn(&Path) -> bool,
        stopped: &dyn Fn() -> bool,
    ) -> Option<Plays>;
    /// Whether what it is made from isn't there any more, as when a drive was pulled out. It may come back.
    fn is_gone(&self, _: &Part) -> bool {
        false
    }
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
    /// No copy could be made, and another try won't change that until the app is opened again. This is what there
    /// is to play all the same.
    hopeless: HashMap<Part, Plays>,
    asking: HashMap<Part, Vec<Sender<Plays>>>,
    /// The copies of each movie that may be needed again: one for each scene of it on the table.
    wanted: HashMap<PathBuf, HashSet<PathBuf>>,
}

impl Waiting {
    fn wants(&mut self, part: &Part) {
        let of_it = self.wanted.entry(part.movie()).or_default();
        of_it.insert(part.copy());
    }

    fn is_wanted(&self, movie: &Path, copy: &Path) -> bool {
        let of_it = self.wanted.get(movie);
        of_it.is_some_and(|copies| copies.contains(copy))
    }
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

    /// Puts a part of a movie in a keepsake folder: the copy that Watch plays, if there is one. True when the movie
    /// can't be played and goes along as a photo.
    pub fn give(
        &self,
        library: &Library,
        id: BoxId,
        shown: &Shown,
        to: &Path,
        giver: &Giver,
    ) -> Answer<bool> {
        let part = part(library, id, shown)?;
        if part.copy().exists() {
            patiently(|| fs::copy(part.copy(), to))?;
            return Ok(false);
        }
        let Some(ffmpeg) = &self.ffmpeg else {
            return Err(Why::asked_wrong("nothing here can cut a movie"));
        };
        let lasts = shown.to.saturating_sub(shown.from);
        let ffmpeg = ffmpeg.waited_for(f64::from(lasts) / 1000.0);
        give_part(&ffmpeg, &part, to, giver)
    }

    /// The same for a message, or a song of their own. There is nothing to put in its place: a keepsake without
    /// somebody's words isn't given away as if they had said nothing.
    pub fn give_sound(
        &self,
        library: &Library,
        id: BoxId,
        said: &Said,
        to: &Path,
        stopped: &dyn Fn() -> bool,
    ) -> Answer<()> {
        let part = all_of(library, id, said)?;
        if part.copy().exists() {
            patiently(|| fs::copy(part.copy(), to))?;
            return Ok(());
        }
        let Some(ffmpeg) = &self.ffmpeg else {
            return Err(Why::asked_wrong("nothing here can make a sound small"));
        };
        // Sound alone is soon made, however long it is.
        let ffmpeg = ffmpeg.waited_for(0.0);
        Ok(ffmpeg.sound(&part.reel.file, part.sounding, to, stopped)?)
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
        if let (Some(line), Ok(cache)) = (&self.line, library.cache_of(id)) {
            line.leave(&cache);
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

    /// Parts that will be needed, in this order: before any others that nobody is waiting for. Every part of a
    /// movie that is shown is named: the copies of its others are let go of, those still being made too.
    fn soon(&self, parts: Vec<Part>) {
        let mut state = self.lock();
        for part in &parts {
            state.wanted.remove(&part.movie());
        }
        for part in &parts {
            state.wants(part);
        }
        let Waiting {
            asked,
            soon,
            doing,
            asking,
            wanted,
            ..
        } = &mut *state;
        let is_gone = |p: &Part| {
            wanted
                .get(&p.movie())
                .is_some_and(|w| !w.contains(&p.copy()))
        };
        asked.retain(|p| !is_gone(p));
        soon.retain(|p| !is_gone(p) && !parts.contains(p));
        asking.retain(|p, _| !is_gone(p));
        for (_, stop) in doing.iter().filter(|(p, _)| is_gone(p)) {
            stop.store(true, Relaxed);
        }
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
                let _ = patiently(|| fs::remove_file(&old));
            }
        } else if let Some(plays) = self.maker.look(&part, &|| false) {
            return Asked::Now(plays);
        }
        let mut state = self.lock();
        state.wants(&part);
        match state.hopeless.get(&part) {
            // It isn't there to play all the same, then.
            Some(Plays::Original) if anyway => {
                state.hopeless.remove(&part);
            }
            Some(&plays) => return Asked::Now(plays),
            None => {}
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

    fn leave(&self, cache: &Path) {
        let mut state = self.lock();
        let is_in = |part: &Part| part.cache == cache;
        state.asked.retain(|p| !is_in(p));
        state.soon.retain(|p| !is_in(p));
        state.asking.retain(|p, _| !is_in(p));
        state.wanted.retain(|movie, _| !movie.starts_with(cache));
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
            let is_known = known.is_some();
            let wanted = |copy: &Path| self.lock().is_wanted(&part.movie(), copy);
            let plays = known.or_else(|| self.maker.make(&part, &wanted, &stopped));
            let mut state = self.lock();
            state.doing.retain(|(p, _)| *p != part);
            if let Some(plays) = plays {
                for tell in state.asking.remove(&part).into_iter().flatten() {
                    let _ = tell.try_send(plays);
                }
                if !is_known && plays != Plays::Copy && !self.maker.is_gone(&part) {
                    state.hopeless.insert(part, plays);
                }
            } else if state.is_wanted(&part.movie(), &part.copy()) {
                // It was stopped, but by now it is shown again.
                if state.asking.contains_key(&part) {
                    state.asked.push_front(part);
                } else {
                    state.soon.push_front(part);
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
            let known = state.hopeless.contains_key(&part);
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
        if part.copy().exists() {
            return Some(Plays::Copy);
        }
        if part.is_louder() {
            return None;
        }
        as_it_is(self, part, stopped).then_some(Plays::Original)
    }

    fn make(
        &self,
        part: &Part,
        wanted: &dyn Fn(&Path) -> bool,
        stopped: &dyn Fn() -> bool,
    ) -> Option<Plays> {
        match copy(self, part, wanted, stopped) {
            Ok(()) => Some(Plays::Copy),
            Err(Failed::Stopped) => None,
            Err(why) => {
                eprintln!("no working copy of a movie: {why:?}");
                diary::note("a movie has no working copy", [(&why).into()]);
                // Too quiet is better than not at all.
                let there = part.is_louder() && as_it_is(self, part, stopped);
                Some(if there {
                    Plays::Original
                } else {
                    Plays::Nothing
                })
            }
        }
    }

    fn is_gone(&self, part: &Part) -> bool {
        !part.reel.file.exists()
    }
}

/// Whether the window plays the original. It is looked at only once.
fn as_it_is(ffmpeg: &Ffmpeg, part: &Part, stopped: &dyn Fn() -> bool) -> bool {
    // There is none to play.
    if !part.reel.is_whole() {
        return false;
    }
    if part.plays().exists() {
        return true;
    }
    if part.doesnt_play().exists() {
        return false;
    }
    let Ok(record) = ffmpeg.record(&part.reel.file, stopped) else {
        return false;
    };
    let plays = match part.what {
        What::Movie { .. } => record.plays_as_it_is(),
        What::Sound => record.sounds_as_it_is(),
    };
    if plays {
        // If this can't be written, it is only looked at again next time.
        let _ = fs::create_dir_all(&part.cache);
        let _ = fs::write(part.plays(), "");
    }
    plays
}

fn copy(
    ffmpeg: &Ffmpeg,
    part: &Part,
    wanted: &dyn Fn(&Path) -> bool,
    stopped: &dyn Fn() -> bool,
) -> Result<(), Failed> {
    fs::create_dir_all(&part.cache).map_err(Failed::NotStarted)?;
    // Only one app is open at a time, and it makes each copy once: nobody else has this. It may have
    // been left by a crash, or by the app being closed.
    let unfinished = part.copy().with_extension("part");
    let _ = patiently(|| fs::remove_file(&unfinished));
    let made = cut(ffmpeg, part, &unfinished, stopped).and_then(|()| {
        clear_others(part, wanted);
        let named = patiently_for(A_MINUTE, stopped, || fs::rename(&unfinished, part.copy()));
        named.map_err(|why| {
            if stopped() {
                Failed::Stopped
            } else {
                Failed::NotStarted(why)
            }
        })
    });
    if made.is_err() {
        let _ = patiently(|| fs::remove_file(&unfinished));
    }
    made
}

/// Copies the part out of the movie, as a movie of its own that begins at 0 and plays anywhere. Of a message or a
/// song, all of it.
fn cut(ffmpeg: &Ffmpeg, part: &Part, to: &Path, stopped: &dyn Fn() -> bool) -> Result<(), Failed> {
    let What::Movie { from, to: end } = part.what else {
        return ffmpeg.sound(&part.reel.file, part.sounding, to, stopped);
    };
    let movie = ffmpeg.look(&part.reel.file, stopped)?;
    let seconds = |ms: u32| f64::from(part.reel.at(ms)) / 1000.0;
    let shown = seconds(from)..seconds(end.saturating_add(TAIL_MS));
    ffmpeg.copy(&movie, Some(&shown), part.sounding, to, stopped)?;
    plays(ffmpeg, to, stopped)?;
    // FFmpeg takes a stick that is pulled out meanwhile for the movie's end.
    match fs::metadata(&part.reel.file) {
        Ok(_) => Ok(()),
        Err(why) => Err(Failed::Refused(format!("it was taken away: {why}"))),
    }
}

/// Whether what was made plays in the window.
pub fn plays(ffmpeg: &Ffmpeg, made: &Path, stopped: &dyn Fn() -> bool) -> Result<(), Failed> {
    // A virus checker may have it all to itself for a moment, and FFmpeg wouldn't wait.
    let _ = patiently(|| File::open(made));
    let made = ffmpeg.record(made, stopped)?;
    if made.plays_as_it_is() && made.duration_sec.is_some() {
        Ok(())
    } else {
        Err(Failed::Refused("its copy doesn't play either".to_owned()))
    }
}

/// Puts the part in `to`. A few movies have no picture left where their part begins: a song sent as a
/// movie with one picture, a download that broke off. Such a one goes along as its still, for as long as
/// its part lasts and with its sound: one odd movie must never cost a family the whole keepsake. True if that is a
/// loss, as it isn't with a song.
fn give_part(ffmpeg: &Ffmpeg, part: &Part, to: &Path, giver: &Giver) -> Answer<bool> {
    let failed = |why: &Failed| {
        if !matches!(why, Failed::Stopped) {
            diary::note("a movie can't go along", [why.into()]);
        }
        Why {
            kind: "failed",
            more: format!("{}: {why:?}", part.name),
        }
    };
    // Why nothing came of it, if that may be the movie's own doing.
    let tried = |done: Result<(), Failed>| -> Answer<Option<Failed>> {
        match done {
            Ok(()) => Ok(None),
            Err(why @ (Failed::Stopped | Failed::NotStarted(_))) => Err(failed(&why)),
            Err(why) => {
                // Asked while what there is of it still takes its room.
                (giver.well)()?;
                patiently(|| File::open(&part.reel.file))?;
                let _ = fs::remove_file(to);
                Ok(Some(why))
            }
        }
    };
    let mut odd = tried(cut(ffmpeg, part, to, giver.stopped))?;
    if odd.is_some() {
        // Something else may have been in its way just then.
        odd = tried(cut(ffmpeg, part, to, giver.stopped))?;
    }
    let Some(mut why) = odd else {
        return Ok(false);
    };
    let What::Movie { from, to: end } = part.what else {
        return Err(failed(&why));
    };
    let shown = (from, end);
    eprintln!("a movie goes along as its still: {why:?}");
    diary::note("a movie goes along as its still", [(&why).into()]);
    let still = (giver.still)()?;
    let record = ffmpeg.record(&part.reel.file, giver.stopped);
    let sound = record.ok().and_then(|r| Some((r.sound?, r.kind)));
    let sound = sound.filter(|_| part.sounding != Sounding::Silent);
    for sound in sound.as_ref().map(Some).into_iter().chain([None]) {
        let made = stand_still(ffmpeg, part, shown, &still, sound, to, giver.stopped);
        match tried(made)? {
            None => {
                let song = ffmpeg.is_a_song(&part.reel.file, giver.stopped);
                return Ok(!song.unwrap_or(false));
            }
            Some(because) => why = because,
        }
    }
    Err(failed(&why))
}

/// A movie like any other copy, that shows nothing but the still for as long as the part lasts, `from` when
/// to when. `sound` is the movie's track to be heard with it, and what kind of file the movie is.
fn stand_still(
    ffmpeg: &Ffmpeg,
    part: &Part,
    (from, end): (u32, u32),
    still: &Path,
    sound: Option<&(Sound, String)>,
    to: &Path,
    stopped: &dyn Fn() -> bool,
) -> Result<(), Failed> {
    let lasts = f64::from(end.saturating_add(TAIL_MS).saturating_sub(from)) / 1000.0;
    let from = f64::from(part.reel.at(from)) / 1000.0;
    // Or a "%" in the name of a folder would be taken for a row of pictures. It is read once, and its picture held
    // below: with "-loop 1" one that is damaged gives no picture, and is read again and again for ever.
    let mut how: Vec<OsString> = words("-f image2 -pattern_type none -framerate 30 -i").collect();
    how.push(file(still));
    if let Some((sound, kind)) = sound {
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
        how.push(file(&part.reel.file));
        // Where it ends before the part does, it is quiet.
        how.extend(words(&format!(
            "-map 1:{} -af {cut}{},apad {AS_AAC} -b:a 160k",
            sound.track,
            copied(sound.channels, part.sounding)
        )));
    }
    how.extend(words(&format!(
        "-map 0:v -vf loop=loop=-1:size=1,\
         scale=w='max(2,trunc(iw/2+0.5)*2)':h='max(2,trunc(ih/2+0.5)*2)':\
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
fn clear_others(part: &Part, wanted: &dyn Fn(&Path) -> bool) {
    let ours = part.copies();
    for file in fs::read_dir(&part.cache).into_iter().flatten().flatten() {
        let name = file.file_name();
        let name = name.to_string_lossy();
        let is_copy = name.ends_with(".mp4") || name.ends_with(".m4a");
        if name.starts_with(&ours) && is_copy && !wanted(&file.path()) {
            let _ = fs::remove_file(file.path());
        }
    }
}

/// Clears away what was made of a movie or a sound that isn't in the box any more.
pub fn forget(cache: &Path, name: &str) {
    let its = format!("{}-", name.split('.').next().unwrap_or(name));
    for file in fs::read_dir(cache).into_iter().flatten().flatten() {
        if file.file_name().to_string_lossy().starts_with(&its) {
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
    /// By so many dB it is to be louder.
    #[serde(default)]
    louder: f64,
    /// "Sound off": its copy holds none.
    #[serde(default)]
    silent: bool,
}

/// A message or a song in the open box.
#[derive(Debug, Deserialize)]
pub struct Said {
    pub name: String,
    #[serde(default)]
    louder: f64,
}

impl Shown {
    /// The most its copy can take, in bytes.
    pub fn at_most(&self) -> u64 {
        at_most(self.to.saturating_sub(self.from).saturating_add(TAIL_MS))
    }

    /// Whether there is anything to make its copy from.
    pub fn is_there(&self, library: &Library, id: BoxId) -> Answer<()> {
        part(library, id, self).map(drop)
    }
}

/// The most that so many thousandths of a movie can take, in bytes: `Ffmpeg::copy` holds it to 32 million bits a
/// second, and its sound is little beside that.
pub fn at_most(ms: u32) -> u64 {
    u64::from(ms) * 4_200
}

/// The file the window should play.
#[derive(Serialize)]
pub struct ToPlay {
    /// "original", which holds the whole movie, or "small", as `files.rs` has them.
    kind: &'static str,
    name: String,
}

fn louder(db: f64) -> Sounding {
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // Between the two.
    match (db * 10.0).round().clamp(0.0, MOST_LOUDER) as u32 {
        0 => Sounding::AsItIs,
        tenths => Sounding::Louder(tenths),
    }
}

fn part(library: &Library, id: BoxId, shown: &Shown) -> Answer<Part> {
    let sounding = if shown.silent {
        Sounding::Silent
    } else {
        louder(shown.louder)
    };
    let (from, to) = (shown.from, shown.to);
    part_of(library, id, &shown.name, What::Movie { from, to }, sounding)
}

fn all_of(library: &Library, id: BoxId, said: &Said) -> Answer<Part> {
    part_of(library, id, &said.name, What::Sound, louder(said.louder))
}

fn part_of(
    library: &Library,
    id: BoxId,
    name: &str,
    what: What,
    sounding: Sounding,
) -> Answer<Part> {
    // Asked for first, as it trusts no name.
    let reel = match what {
        What::Movie { from, to } => Reel::with(library, id, name, &[from, to]),
        What::Sound => library.original(id, name).map(Reel::whole),
    };
    let mut part = Part {
        name: name.to_owned(),
        reel: Reel::default(),
        cache: library.cache_of(id)?,
        what,
        sounding,
    };
    match reel {
        Ok(reel) => part.reel = reel,
        // It was on a drive that was pulled out, perhaps. There is its copy.
        Err(Error::NoSuchFile) if part.copy().exists() => {}
        Err(why) => return Err(why.into()),
    }
    Ok(part)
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
    to_play(id, anyway, app, move |library, id| {
        part(library, id, &shown)
    })
    .await
}

/// The same for a message, or a song of their own.
#[tauri::command]
pub async fn sound_to_play(
    id: String,
    shown: Said,
    anyway: bool,
    app: AppHandle,
) -> Answer<Option<ToPlay>> {
    to_play(id, anyway, app, move |library, id| {
        all_of(library, id, &shown)
    })
    .await
}

async fn to_play(
    id: String,
    anyway: bool,
    app: AppHandle,
    part: impl FnOnce(&Library, BoxId) -> Answer<Part> + Send + 'static,
) -> Answer<Option<ToPlay>> {
    let asked = crate::adding::aside(move || -> Answer<(Part, Asked)> {
        let library = app.state::<Boxes>().library();
        let part = part(&library, BoxId::parse(&id)?)?;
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
        Asked::Later(mut hear) => hear.recv().await.ok_or_else(|| Why {
            kind: "stopped",
            more: "nobody shows it any more".into(),
        })?,
    };
    let (kind, name) = match plays {
        Plays::Original => ("original", part.name),
        Plays::Copy => {
            let copy = part.copy();
            let name = copy.file_name().unwrap_or_default();
            ("small", name.to_string_lossy().into_owned())
        }
        Plays::Nothing => return Ok(None),
    };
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
                self.0.begun.lock().unwrap().push(part.id().to_owned());
                let start = Instant::now();
                while !stopped() && start.elapsed().as_secs() < 3 {
                    thread::sleep(Duration::from_millis(1));
                }
            }
            part.id().starts_with("phone").then_some(Plays::Original)
        }

        fn make(
            &self,
            part: &Part,
            _: &dyn Fn(&Path) -> bool,
            stopped: &dyn Fn() -> bool,
        ) -> Option<Plays> {
            let name = part.id().to_owned();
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

    /// "Emma/1.avi" is in her box.
    fn part(name: &str) -> Part {
        let (of, name) = name.split_once('/').unwrap_or(("Dad", name));
        Part {
            name: name.to_owned(),
            reel: Reel::whole(Path::new(r"C:\boxes").join(of).join(name)),
            cache: Path::new(r"C:\cache").join(of),
            what: What::Movie {
                from: 1000,
                to: 9000,
            },
            sounding: Sounding::AsItIs,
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
        line.leave(Path::new(r"C:\cache\Emma"));
        // Nobody holds anything of hers any more, and whoever waited is told.
        assert_eq!(hear(two), None);
        maker.has_begun(&["1", "2", "4"]);
        let state = line.lock();
        assert!(state.doing.iter().all(|(p, _)| p.id() == "4"));
    }

    #[test]
    fn a_scene_nobody_shows_any_more_is_let_go_of() {
        let scene = |from: u32| {
            let what = What::Movie {
                from,
                to: from + 8000,
            };
            Part {
                what,
                ..part("Emma/1.avi")
            }
        };
        let (line, maker) = line(&[]);
        line.soon(vec![scene(0), part("Emma/2.avi")]);
        maker.has_begun(&["1"]);
        let waits = line.ask(scene(0), false);
        // Another scene was chosen. What is made of the other movie goes on in its turn.
        line.soon(vec![scene(1000), part("Emma/2.avi")]);
        assert_eq!(hear(waits), None);
        maker.has_begun(&["1", "1"]);
        // Changed back at once, perhaps before the first was even stopped: it is made after all.
        line.soon(vec![scene(0), part("Emma/2.avi")]);
        line.soon(vec![scene(1000), part("Emma/2.avi")]);
        line.soon(vec![scene(0), part("Emma/2.avi")]);
        let again = line.ask(scene(0), false);
        thread::sleep(Duration::from_millis(30));
        maker.finish("1");
        assert_eq!(hear(again), Some(Plays::Copy));
        maker.finish("2");
    }

    #[test]
    fn what_was_made_of_a_message_goes_with_it() {
        let cache = tempfile::tempdir().unwrap();
        let there = [
            "a12-sound-0.m4a",
            "a12-sound-95.m4a",
            "a12-plays",
            "a123-sound-0.m4a",
        ];
        for name in there {
            fs::write(cache.path().join(name), "").unwrap();
        }
        forget(cache.path(), "a12.wav");
        let left = fs::read_dir(cache.path()).unwrap();
        let left: Vec<_> = left.map(|f| f.unwrap().file_name()).collect();
        assert_eq!(left, ["a123-sound-0.m4a"]);
    }

    #[test]
    fn a_drive_that_doesnt_answer_holds_no_box_back() {
        let (line, maker) = line(&["Emma/asleep.avi"]);
        maker.has_begun(&["asleep"]);
        let start = Instant::now();
        line.leave(Path::new(r"C:\cache\Emma"));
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
                name: name.to_owned(),
                reel: Reel::whole(temp.path().join(name)),
                cache,
                what: What::Movie {
                    from: 1000,
                    to: 3000,
                },
                sounding: Sounding::AsItIs,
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
            go(&ffmpeg, &made, file(&part.reel.file));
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

        /// Whether it went along as a photo.
        fn give(&self) -> Answer<bool> {
            self.give_if(&|| Ok(()), &|| false)
        }

        fn give_if(
            &self,
            well: &dyn Fn() -> Answer<()>,
            stopped: &dyn Fn() -> bool,
        ) -> Answer<bool> {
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
        // Songs with one picture or a moment of them, one from a disc: nobody misses a movie. The last is a movie that
        // lost its pictures on the way.
        for (name, pictures, from, lost) in [
            ("a.mp4", 0.03, 1000, false),
            ("a.mp4", 0.7, 1000, false),
            ("a.mpg", 0.7, 1000, false),
            ("a.mp4", 1.8, 2500, true),
        ] {
            let Some(mut home) = Home::with(name, pictures, 6.0) else {
                return;
            };
            let to = from + 2000;
            home.part.what = What::Movie { from, to };
            let cut = cut(&home.ffmpeg, &home.part, &home.to, &|| false);
            assert!(matches!(cut, Err(Failed::Refused(_))), "{cut:?}");
            assert_eq!(home.give().unwrap(), lost, "{name}, {pictures}");
            assert!(home.stands_still() > 2000);
        }
    }

    #[test]
    fn a_download_that_broke_off_goes_along_as_its_still() {
        let Some(home) = Home::with("a.mp4", 20.0, 20.0) else {
            return;
        };
        let movie = &home.part.reel.file;
        let whole = fs::metadata(movie).unwrap().len();
        let file = File::options().write(true).open(movie).unwrap();
        file.set_len(whole / 25).unwrap();
        drop(file);
        assert!(cut(&home.ffmpeg, &home.part, &home.to, &|| false).is_err());
        assert!(home.give().unwrap());
        // Nothing of the part's sound came down either.
        assert!(home.stands_still() < 100);
    }

    #[test]
    fn a_damaged_still_holds_nobody_up() {
        let Some(home) = Home::with("a.mp4", 0.03, 5.0) else {
            return;
        };
        let rubbish = [&[0xff, 0xd8, 0xff][..], &[7; 9000]].concat();
        for still in [&rubbish[..], &[]] {
            fs::write(&home.still, still).unwrap();
            let begun = Instant::now();
            // It never ended by itself once, and on a busy PC nobody else ends it.
            let too_long = || begun.elapsed() > Duration::from_secs(90);
            assert!(home.give_if(&|| Ok(()), &too_long).is_err());
            assert!(!too_long(), "{} bytes", still.len());
        }
    }

    #[test]
    fn a_movie_that_is_well_is_cut() {
        let Some(home) = Home::with("a.mp4", 3.0, 3.0) else {
            return;
        };
        assert!(!home.give().unwrap());
        let first = home.said(
            &home.to,
            "-map 0:v -frames:v 1 -vf scale=1:1 -pix_fmt rgb24 -f rawvideo",
        );
        assert!(first[1] > 40, "{first:?}");
    }

    #[test]
    fn a_copy_gets_its_name_when_the_one_before_it_is_let_go_of() {
        let Some(home) = Home::with("a.mp4", 3.0, 3.0) else {
            return;
        };
        let to = home.part.copy();
        fs::write(&to, "one that didn't play").unwrap();
        let begun = Instant::now();
        // A virus checker reads it. It lets go long after the new one is made.
        let held = File::options().read(true).share_mode(3).open(&to).unwrap();
        let reads = thread::spawn(move || {
            thread::sleep(Duration::from_secs(5));
            drop(held);
        });
        copy(&home.ffmpeg, &home.part, &|_| true, &|| false).unwrap();
        assert!(begun.elapsed() >= Duration::from_secs(5));
        reads.join().unwrap();
        assert!(home.ffmpeg.record(&to, &|| false).unwrap().plays_as_it_is());
        assert!(!to.with_extension("part").exists());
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
        let held = only_one.read(true).share_mode(0).open(&home.part.reel.file);
        assert_eq!(home.give().unwrap_err().kind, "failed");
        drop(held);
        home.give().unwrap();
    }
}
