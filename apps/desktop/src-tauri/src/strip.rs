//! The pictures of a home movie whose scene is being chosen (V1): small ones for the strip that lies
//! under it, and a sharp one of the moment where the finger rests. They come one by one, in the order the
//! page wants them, and are kept in the box's cache until they take too much room there.
//!
//! Only one strip lies on the table. Asked for others, or left, whatever is still being made for it is
//! let go of at once.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::ffi::OsString;
use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering::Relaxed};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, SystemTime};

use boxes::{BoxId, Library, is_held, patiently};
use recherish_ffmpeg::{Failed, Ffmpeg, Lines, Movie, Record, file, words};
use serde::{Deserialize, Serialize};
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};

use crate::boxes_on_pc::{Answer, Boxes};
use crate::diary;
use crate::keeping::Reel;
use crate::keepsakes::stem;

/// How high they are, in dots.
const SMALL: u32 = 160;
const SHARP: u32 = 720;
/// As much of a box's cache as they may take. A strip is a tenth of a megabyte.
const ROOM: u64 = 100 << 20;
/// One that is half written is there for a moment. After so long nobody is writing it any more.
const HALF: Duration = Duration::from_secs(10 * 60);
/// More than any strip has.
const MOST: usize = 100;
/// A disc is gone through once from its beginning, and leaves a picture for every so many thousandths.
const DISC_STEP: u32 = 2000;
/// Up to so many dots a picture, going through a few minutes is quicker than looking for each moment.
const LIGHT: u32 = 500_000;
/// And up to so many thousandths.
const SHORT: u32 = 10 * 60 * 1000;
const ONE_PICTURE: Duration = Duration::from_secs(60);
/// One of many in a strip, and somebody sits in front of it.
const ONE_OF_MANY: Duration = Duration::from_secs(15);
/// So many of them in a row that take too long, and the rest would be no better.
const TOO_SLOW: usize = 3;
const WHOLE_MOVIE: Duration = Duration::from_secs(60 * 60);

#[derive(Default)]
pub struct Strips {
    /// None where it hasn't been built.
    ffmpeg: Option<Ffmpeg>,
    state: Mutex<Lying>,
    /// Something being made is done, or was let go of.
    ended: Condvar,
    /// Held by whoever makes the still of a scene.
    turn: Mutex<()>,
}

#[derive(Default)]
struct Lying {
    making: Vec<Making>,
    /// The movie last looked through, for its sharp pictures.
    known: Option<Movie>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum What {
    Small,
    Sharp,
    /// The still of a scene. It is wanted on the table too, so other strips leave it be.
    Scene,
}

#[derive(Clone)]
struct Making {
    box_id: String,
    what: What,
    stop: Arc<AtomicBool>,
}

impl Strips {
    pub fn new(ffmpeg: Option<Ffmpeg>) -> Self {
        Self {
            ffmpeg,
            ..Self::default()
        }
    }

    fn lock(&self) -> MutexGuard<'_, Lying> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Others are wanted now, small or sharp: the ones before them no longer.
    fn begin(&self, box_id: &str, what: What) -> Making {
        let making = Making {
            box_id: box_id.to_owned(),
            what,
            stop: Arc::default(),
        };
        let mut state = self.lock();
        let gives_way = |m: &&Making| m.what == what && what != What::Scene;
        for before in state.making.iter().filter(gives_way) {
            before.stop.store(true, Relaxed);
        }
        state.making.push(making.clone());
        making
    }

    fn end(&self, making: &Making) {
        let is_other = |m: &Making| !Arc::ptr_eq(&m.stop, &making.stop);
        self.lock().making.retain(is_other);
        self.ended.notify_all();
    }

    /// Lets go of the strip on the table.
    fn stop(&self) {
        let state = self.lock();
        for making in state.making.iter().filter(|m| m.what != What::Scene) {
            making.stop.store(true, Relaxed);
        }
    }

    /// Lets go of every movie of a box, before the box is thrown away.
    pub fn leave(&self, id: &str) {
        let mut state = self.lock();
        for making in state.making.iter().filter(|m| m.box_id == id) {
            making.stop.store(true, Relaxed);
        }
        while state.making.iter().any(|m| m.box_id == id) {
            let ended = self.ended.wait(state);
            state = ended.unwrap_or_else(PoisonError::into_inner);
        }
    }

    /// The still of a movie's scene that begins at this moment, made if it isn't there yet. None: the one its
    /// movie came with has to do.
    pub fn scene_still(
        &self,
        library: &Library,
        id: BoxId,
        asset: &str,
        ms: u32,
        stopped: &dyn Fn() -> bool,
    ) -> Option<PathBuf> {
        let name = scene_name(asset, ms);
        if let Some(kept) = library.small_copy(id, &name).ok()? {
            return Some(kept);
        }
        let pictures = Pictures {
            ffmpeg: self.ffmpeg.as_ref()?,
            // Asked for first, as it trusts no name.
            reel: Reel::with(library, id, asset, &[ms]).ok()?,
            id: stem(asset).to_owned(),
            cache: library.cache_of(id).ok()?,
            stopped,
        };
        // One at a time: a box opened on another PC may want a whole row of them.
        let _turn = self.turn.lock().unwrap_or_else(PoisonError::into_inner);
        let made = self
            .known(&pictures.reel.file, stopped)
            .and_then(|movie| pictures.of_scene(&movie, ms));
        match made {
            Ok(still) => Some(still),
            Err(Failed::Stopped) => None,
            Err(why) => {
                eprintln!("{asset}: no still of a scene: {why:?}");
                diary::note("a scene has no still", [(&why).into()]);
                None
            }
        }
    }

    /// The movie looked through: that takes a moment, and is done once for a strip.
    fn known(&self, movie: &Path, stopped: &dyn Fn() -> bool) -> Result<Movie, Failed> {
        if let Some(known) = self.lock().known.clone().filter(|m| m.path == movie) {
            return Ok(known);
        }
        let ffmpeg = self.ffmpeg.as_ref().ok_or(Failed::Stopped)?;
        let known = ffmpeg.look(movie, stopped)?;
        self.lock().known = Some(known.clone());
        Ok(known)
    }
}

// ---- Making them ------------------------------------------------------------------------------------

/// The pictures of one movie, and where they are kept.
struct Pictures<'a> {
    ffmpeg: &'a Ffmpeg,
    /// The movie's name in the box, without its ending.
    id: String,
    reel: Reel,
    cache: PathBuf,
    stopped: &'a dyn Fn() -> bool,
}

impl Pictures<'_> {
    fn name(&self, ms: impl std::fmt::Display, tall: u32) -> String {
        format!("{}-strip-{tall}-{ms}.jpg", self.id)
    }

    /// The name of this one, if it is there. It has been wanted just now.
    fn there(&self, ms: u32, tall: u32) -> Option<String> {
        let name = self.name(ms, tall);
        match File::options().write(true).open(self.cache.join(&name)) {
            Ok(kept) => {
                let _ = kept.set_modified(SystemTime::now());
            }
            // Another program reads it. If that can't be noted, it only goes sooner.
            Err(why) if is_held(&why) => {}
            Err(_) => return None,
        }
        Some(name)
    }

    /// Makes the small ones at these moments, and tells of each as soon as it is there.
    fn small(&self, moments: &[u32], tell: &mut dyn FnMut(u32, String)) -> Result<(), Failed> {
        let mut missing = Vec::new();
        for &ms in moments {
            match self.there(ms, SMALL) {
                Some(name) => tell(ms, name),
                None if self.reel.has(ms) => missing.push(ms),
                // Only a part of the movie is there.
                None => {}
            }
        }
        if missing.is_empty() {
            return Ok(());
        }
        fs::create_dir_all(&self.cache).map_err(Failed::NotStarted)?;
        let record = self.ffmpeg.record(&self.reel.file, self.stopped)?;
        if record.kind == "mpeg" {
            return self.off_disc(&missing, tell);
        }
        if let Some(step) = steps(&record, &missing) {
            let from = missing.iter().copied().min().unwrap_or(0);
            let until = missing.iter().copied().max().unwrap_or(0) + step;
            return self.pass(from, Some(until), step, &mut |ended| {
                missing.retain(|&ms| match self.there(ms, SMALL) {
                    Some(name) => {
                        tell(ms, name);
                        false
                    }
                    None => !ended,
                });
            });
        }
        let picture = record.picture.clone();
        let picture = picture.ok_or_else(|| Failed::Refused("no picture in it".to_owned()))?;
        // Whether it was filmed in half pictures can't be seen in one this small.
        let movie = Movie {
            path: self.reel.file.clone(),
            record,
            picture,
            lines: Lines::AsSaid,
            restarts: false,
        };
        one_by_one(&missing, &mut |ms| self.one(&movie, ms, SMALL), tell)
    }

    /// The movie's picture at a moment, upright and in its own shape.
    fn one(&self, movie: &Movie, ms: u32, tall: u32) -> Result<String, Failed> {
        let at = f64::from(self.reel.at(ms)) / 1000.0;
        // Where the clock starts again, all of the movie up to there has to be read, but not looked at:
        // the next picture that is whole in itself is half a second away at most.
        let (skip, find, patience) = if movie.restarts {
            let find = format!("select=gte(t\\,{at:.3}),");
            ("-skip_frame nokey -i".to_owned(), find, WHOLE_MOVIE)
        } else {
            let patience = if tall == SMALL {
                ONE_OF_MANY
            } else {
                ONE_PICTURE
            };
            (format!("-ss {at:.3} -i"), String::new(), patience)
        };
        let mut how: Vec<OsString> = words(&skip).collect();
        how.push(file(&movie.path));
        how.extend(words(&format!(
            "-map 0:{} -frames:v 1 -vf",
            movie.picture.track
        )));
        how.push(OsString::from(format!(
            "{find}{},{}",
            movie.put_right(false),
            as_photo(tall, "in_color_matrix=bt709:out_color_matrix=bt601:")
        )));
        how.extend(words("-c:v mjpeg -q:v 5 -f image2pipe pipe:1"));
        let jpeg = if movie.restarts {
            self.ffmpeg.run(how, patience, self.stopped)?
        } else {
            self.ffmpeg.run_now(how, patience, self.stopped)?
        };
        if jpeg.is_empty() {
            return Err(Failed::Refused("no picture there".to_owned()));
        }
        let name = self.name(ms, tall);
        // A strip and a scene may want the same moment at the same time.
        static HALVES: AtomicU32 = AtomicU32::new(0);
        let half = HALVES.fetch_add(1, Relaxed);
        let half = self.cache.join(format!("{name}.{half}.tmp"));
        patiently(|| fs::write(&half, &jpeg))
            .and_then(|()| patiently(|| fs::rename(&half, self.cache.join(&name))))
            .map_err(Failed::NotStarted)?;
        Ok(name)
    }

    /// The still a scene's print shows: the movie's picture at the moment the scene begins.
    fn of_scene(&self, movie: &Movie, ms: u32) -> Result<PathBuf, Failed> {
        let kept = self.cache.join(scene_name(&self.id, ms));
        if kept.exists() {
            return Ok(kept);
        }
        fs::create_dir_all(&self.cache).map_err(Failed::NotStarted)?;
        // A strip leaves the sharp ones it was asked for, and they may go any time. This one stays.
        let made = match self.there(ms, SHARP) {
            Some(name) => name,
            None => self.one(movie, ms, SHARP)?,
        };
        patiently(|| fs::copy(self.cache.join(&made), &kept)).map_err(Failed::NotStarted)?;
        Ok(kept)
    }

    /// A disc starts its clock again at every recording, so a moment is only found from its beginning. One
    /// pass leaves enough for any strip of it, closed or opened up.
    fn off_disc(&self, moments: &[u32], tell: &mut dyn FnMut(u32, String)) -> Result<(), Failed> {
        let near = |ms: u32| (ms + DISC_STEP / 2) / DISC_STEP * DISC_STEP;
        // The very end may lie nearest to one that would come after it.
        let at = |ms: u32| {
            let there = |ms| self.there(ms, SMALL);
            there(near(ms)).or_else(|| there(near(ms).checked_sub(DISC_STEP)?))
        };
        let mut missing: Vec<u32> = moments.to_vec();
        missing.retain(|&ms| match self.there(near(ms), SMALL) {
            Some(name) => {
                tell(ms, name);
                false
            }
            None => true,
        });
        if missing.is_empty() {
            return Ok(());
        }
        // It comes in this order, so only the first one missing has to be looked for.
        missing.sort_unstable_by(|a, b| b.cmp(a));
        self.pass(0, None, DISC_STEP, &mut |ended| {
            while let Some(&ms) = missing.last() {
                let found = if ended {
                    at(ms)
                } else {
                    self.there(near(ms), SMALL)
                };
                match found {
                    Some(name) => tell(ms, name),
                    None if ended => {}
                    None => break,
                }
                missing.pop();
            }
        })
    }

    /// Goes through the movie, and leaves a picture for every `step`, called after its moment. `look` is
    /// called many times a second, and once more when it has ended.
    fn pass(
        &self,
        from: u32,
        until: Option<u32>,
        step: u32,
        look: &mut dyn FnMut(bool),
    ) -> Result<(), Failed> {
        let sec = |ms: u32| f64::from(ms) / 1000.0;
        let mut how: Vec<OsString> = Vec::new();
        if let Some(until) = until {
            how.extend(words(&format!(
                "-ss {} -t {}",
                sec(self.reel.at(from)),
                sec(until - from)
            )));
        } else {
            // Only the pictures that are whole in themselves: a disc has two a second.
            how.extend(words("-skip_frame nokey"));
        }
        how.extend(["-i".into(), file(&self.reel.file)]);
        // The first picture of every step. A clock may say 4.9999 for 5. The names are thousandths, so the
        // clock is set to those before a moment is put on it: a movie's own would round it to a picture.
        let nth = |t: &str| format!("floor(({t}+0.0015)/{})", sec(step));
        how.extend(words("-map 0:v:0 -vf"));
        how.push(OsString::from(format!(
            "select='isnan(prev_selected_t)+gt({},{})',settb=1/1000,setpts='({}*{}+{})/TB',{}",
            nth("t"),
            nth("prev_selected_t"),
            nth("T"),
            sec(step),
            sec(from),
            as_photo(SMALL, ""),
        )));
        how.extend(words(
            "-fps_mode passthrough -enc_time_base 1:1000 -c:v mjpeg -q:v 5 -f image2 -frame_pts 1 \
             -atomic_writing 1",
        ));
        // Every other "%" is part of a folder's name.
        let folder = self.cache.join(self.name("", SMALL));
        let folder = folder.to_string_lossy().replace('%', "%%");
        let row = folder.replace("-.jpg", "-%d.jpg");
        how.push(file(Path::new(&row)));

        let look = std::cell::RefCell::new(look);
        let stopped = || {
            look.borrow_mut()(false);
            (self.stopped)()
        };
        let patience = if until.is_some() {
            ONE_PICTURE
        } else {
            WHOLE_MOVIE
        };
        let made = self.ffmpeg.run(how, patience, &stopped);
        look.borrow_mut()(true);
        made.map(drop)
    }
}

/// Makes one after the other. One that can't be had, or that hangs, doesn't keep the others from coming.
fn one_by_one(
    moments: &[u32],
    make: &mut dyn FnMut(u32) -> Result<String, Failed>,
    tell: &mut dyn FnMut(u32, String),
) -> Result<(), Failed> {
    let mut slow = 0;
    for &ms in moments {
        match make(ms) {
            Ok(name) => {
                slow = 0;
                tell(ms, name);
            }
            // It may be torn just there, or be over a little sooner than it says.
            Err(Failed::Refused(_)) => {}
            Err(Failed::TooLong) if slow + 1 < TOO_SLOW => slow += 1,
            Err(why) => return Err(why),
        }
    }
    Ok(())
}

/// What the still of a movie's scene that begins at this moment is called, among the box's small copies.
fn scene_name(movie: &str, ms: u32) -> String {
    format!("{}-scene-{ms}.jpg", stem(movie))
}

/// So many dots high, in its own shape and in a photo's colors.
fn as_photo(tall: u32, colors: &str) -> String {
    format!(
        "scale=w='max(2,trunc({tall}*dar/2)*2)':h={tall}:{colors}out_range=pc,setsar=1,format=yuvj420p"
    )
}

/// The steps between these moments, when going through the movie once is the quickest way to them all.
fn steps(record: &Record, moments: &[u32]) -> Option<u32> {
    let picture = record.picture.as_ref()?;
    if picture.width * picture.height > LIGHT {
        return None;
    }
    let mut sorted = moments.to_vec();
    sorted.sort_unstable();
    let step = sorted.get(1)? - sorted[0];
    let even = step > 0 && sorted.windows(2).all(|w| w[1] - w[0] == step);
    let long = sorted[sorted.len() - 1] - sorted[0];
    (even && sorted.len() > 3 && long <= SHORT).then_some(step)
}

/// Those that nobody has wanted for longest go, until the rest take no more than `room`.
fn make_room(cache: &Path, room: u64) -> io::Result<()> {
    let mut all = Vec::new();
    for kept in fs::read_dir(cache)? {
        let kept = kept?;
        let name = kept.file_name();
        let name = name.to_string_lossy();
        if !name.contains("-strip-") {
            continue;
        }
        let Ok(about) = kept.metadata() else {
            continue;
        };
        let written = about.modified()?;
        if !name.ends_with(".tmp") {
            all.push((written, about.len(), kept.path()));
        } else if written.elapsed().is_ok_and(|ago| ago > HALF) {
            let _ = fs::remove_file(kept.path());
        }
    }
    let mut takes: u64 = all.iter().map(|(_, size, _)| size).sum();
    all.sort_unstable();
    for (_, size, path) in all {
        if takes <= room {
            break;
        }
        if fs::remove_file(path).is_ok() {
            takes -= size;
        }
    }
    Ok(())
}

// ---- What the page may ask --------------------------------------------------------------------------

/// The moments whose pictures are wanted, in thousandths of a second and in this order.
#[derive(Debug, Deserialize)]
pub struct Wanted {
    moments: Vec<u32>,
    /// Large enough for the print itself.
    sharp: bool,
}

/// A picture that is there now, by its name among the box's small copies.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Still {
    at: u32,
    name: String,
}

/// Has these pictures of a movie made, and tells of each when it is there. After the last there is a null.
/// It isn't `async`, so that it is always begun before a `strip_left` that was asked later.
#[tauri::command]
pub fn strip(
    id: String,
    asset: String,
    wanted: Wanted,
    tell: Channel<Option<Still>>,
    app: AppHandle,
) {
    let what = if wanted.sharp {
        What::Sharp
    } else {
        What::Small
    };
    let making = app.state::<Strips>().begin(&id, what);
    thread::spawn(move || {
        let strips = app.state::<Strips>();
        let library = app.state::<Boxes>().library();
        let made = make(&strips, &making, &library, &asset, &wanted, &|still| {
            let _ = tell.send(Some(still));
        });
        strips.end(&making);
        if let Err(why) = made
            && !matches!(why, Failed::Stopped)
        {
            eprintln!("{asset}: not all of its strip: {why:?}");
            diary::note("a movie's strip isn't whole", [(&why).into()]);
        }
        let _ = tell.send(None);
    });
}

/// The movie was put down.
#[tauri::command]
pub fn strip_left(strips: State<'_, Strips>) {
    strips.stop();
}

/// The still of a movie's scene that begins at this moment, by its name among the box's small copies.
#[tauri::command(async)]
pub fn scene_still(
    id: &str,
    asset: &str,
    at: u32,
    boxes: State<'_, Boxes>,
    strips: State<'_, Strips>,
) -> Answer<Option<String>> {
    let box_id = BoxId::parse(id)?;
    let making = strips.begin(id, What::Scene);
    let stopped = || making.stop.load(Relaxed);
    let still = strips.scene_still(&boxes.library(), box_id, asset, at, &stopped);
    strips.end(&making);
    let name = still.as_deref().and_then(Path::file_name);
    Ok(name.map(|n| n.to_string_lossy().into_owned()))
}

fn make(
    strips: &Strips,
    making: &Making,
    library: &Library,
    asset: &str,
    wanted: &Wanted,
    tell: &dyn Fn(Still),
) -> Result<(), Failed> {
    let gone = |why: boxes::Error| Failed::Refused(format!("{why:?}"));
    let ffmpeg = strips.ffmpeg.as_ref().ok_or(Failed::Stopped)?;
    let id = BoxId::parse(&making.box_id).map_err(gone)?;
    let moments = &wanted.moments[..wanted.moments.len().min(MOST)];
    let stopped = || making.stop.load(Relaxed);
    let pictures = Pictures {
        ffmpeg,
        // Asked for first, as it trusts no name.
        reel: Reel::with_some(library, id, asset, moments).map_err(gone)?,
        id: stem(asset).to_owned(),
        cache: library.cache_of(id).map_err(gone)?,
        stopped: &stopped,
    };
    let made = if wanted.sharp {
        sharp(strips, &pictures, moments, tell)
    } else {
        pictures.small(moments, &mut |at, name| tell(Still { at, name }))
    };
    if !stopped()
        && let Err(why) = make_room(&pictures.cache, ROOM)
    {
        eprintln!("the strips were not cleared up: {why}");
        diary::note("old strips couldn't be cleared up", [(&why).into()]);
    }
    made
}

fn sharp(
    strips: &Strips,
    pictures: &Pictures,
    moments: &[u32],
    tell: &dyn Fn(Still),
) -> Result<(), Failed> {
    for &at in moments {
        let name = match pictures.there(at, SHARP) {
            Some(name) => name,
            None if !pictures.reel.has(at) => continue,
            None => {
                let movie = strips.known(&pictures.reel.file, pictures.stopped)?;
                if movie.restarts {
                    // It would take as long as going through all of it. The small one has to do.
                    return Ok(());
                }
                pictures.one(&movie, at, SHARP)?
            }
        };
        tell(Still { at, name });
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::fs::FileTimes;
    use std::os::windows::fs::OpenOptionsExt;
    use std::time::Instant;

    use recherish_ffmpeg::Sounding;

    use super::*;

    fn ours() -> Option<Ffmpeg> {
        let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../ffmpeg/built");
        let ours = Ffmpeg::in_folder(&folder);
        assert!(ours.is_some() || std::env::var_os("CI").is_none());
        ours
    }

    /// A movie that gets lighter every second, so that a picture tells which moment it is from.
    struct Tape {
        ffmpeg: Ffmpeg,
        movie: PathBuf,
        cache: PathBuf,
        /// So many shades from one second to the next.
        apart: u32,
        temp: tempfile::TempDir,
    }

    impl Tape {
        /// None: there is no FFmpeg here.
        fn of(sec: u32, size: &str, name: &str, kind: &str) -> Option<Self> {
            let ffmpeg = ours()?;
            let temp = tempfile::tempdir().unwrap();
            let tape = Self {
                ffmpeg,
                movie: temp.path().join(name),
                cache: temp.path().join("100%d"),
                apart: if sec > 24 { 5 } else { 8 },
                temp,
            };
            tape.film(&tape.movie, 0, sec, size, kind);
            Some(tape)
        }

        fn film(&self, to: &Path, from: u32, sec: u32, size: &str, kind: &str) {
            // Drawn small and then made larger: dot by dot it would take a busy PC a minute. A disc doesn't
            // say of every picture when it is, and FFmpeg may be one off there: that must not make it
            // another second.
            let sooner = if kind == DISC { 0.5 } else { 0.02 };
            let how = format!(
                "-f lavfi -i color=black:size=16x16:rate=25:duration={sec},format=yuv420p,\
                 geq=lum='20+{}*floor(T+{from}+{sooner})':cb=128:cr=128,scale={}:flags=neighbor,setsar=16/15 \
                 -threads 2 {kind}",
                self.apart,
                size.replace('x', ":")
            );
            let how = words(&how).chain([file(to)]);
            self.ffmpeg.run(how, ONE_PICTURE, &|| false).unwrap();
        }

        fn pictures<'a>(&'a self, stopped: &'a dyn Fn() -> bool) -> Pictures<'a> {
            Pictures {
                ffmpeg: &self.ffmpeg,
                id: self.movie.file_stem().unwrap().to_string_lossy().into(),
                reel: Reel::whole(self.movie.clone()),
                cache: self.cache.clone(),
                stopped,
            }
        }

        /// The moments told of, and the second of the movie that each picture is from.
        fn small(&self, moments: &[u32]) -> Vec<(u32, u32)> {
            let mut told = Vec::new();
            self.pictures(&|| false)
                .small(moments, &mut |at, name| told.push((at, name)))
                .unwrap();
            let (moments, names): (Vec<u32>, Vec<String>) = told.into_iter().unzip();
            moments.into_iter().zip(self.seconds(&names)).collect()
        }

        /// All of them in one go: on a busy PC, starting FFmpeg for each would take minutes.
        fn said(&self, names: &[String], how: &str) -> Vec<u8> {
            let all: Vec<String> = names
                .iter()
                .map(|name| format!("file:{}", self.cache.join(name).display()))
                .collect();
            let how = words("-f image2pipe -c:v mjpeg -i")
                .chain([format!("concat:{}", all.join("|")).into()])
                .chain(words(how))
                .chain(words("-fps_mode passthrough -f rawvideo pipe:1"));
            self.ffmpeg.run(how, ONE_PICTURE, &|| false).unwrap()
        }

        fn seconds(&self, names: &[String]) -> Vec<u32> {
            if names.is_empty() {
                return Vec::new();
            }
            let how = "-vf scale=1:1:in_range=pc:out_range=tv,format=yuv420p";
            // One dot of each: its light, and two for its color.
            let light = self.said(names, how);
            assert_eq!(light.len(), names.len() * 3);
            // Some of the ways to a small copy make it up to four shades darker.
            let second = |dot: &[u8]| (u32::from(dot[0]) + self.apart / 2 + 1 - 20) / self.apart;
            light.chunks(3).map(second).collect()
        }

        fn is_shaped(&self, name: &str, width: usize, height: usize) {
            let dots = self.said(&[name.to_owned()], "-pix_fmt gray");
            assert_eq!(dots.len(), width * height, "{name}");
        }
    }

    const OLD: &str = "-c:v mpeg4 -q:v 3 -g 250";
    const DISC: &str = "-c:v mpeg2video -q:v 3 -g 12 -f vob";

    #[test]
    fn from_a_part_of_a_movie_each_picture_is_of_its_own_moment() {
        let Some(tape) = Tape::of(40, "320x240", "a.avi", OLD) else {
            return;
        };
        let part = tape.temp.path().join("part.mp4");
        let whole = tape.ffmpeg.look(&tape.movie, &|| false).unwrap();
        let sounding = Sounding::AsItIs;
        tape.ffmpeg
            .copy(&whole, Some(&(10.0..30.0)), sounding, &part, &|| false)
            .unwrap();
        // Gone through once, and looked into moment by moment.
        for wanted in [
            vec![5500, 10_500, 15_500, 20_500, 25_500, 30_500],
            vec![25_500, 12_500],
        ] {
            let mut pictures = tape.pictures(&|| false);
            pictures.reel = Reel::part(part.clone(), 10_000, 30_000);
            pictures.id = format!("of-{}", wanted.len());
            let mut told = Vec::new();
            let tell = &mut |at, name| told.push((at, name));
            pictures.small(&wanted, tell).unwrap();
            let (moments, names): (Vec<u32>, Vec<String>) = told.into_iter().unzip();
            let mut there = wanted.clone();
            there.retain(|ms| (10_000..=30_000).contains(ms));
            assert_eq!(moments, there);
            let seconds: Vec<u32> = there.iter().map(|ms| ms / 1000).collect();
            assert_eq!(tape.seconds(&names), seconds);
        }
    }

    #[test]
    fn every_moment_gets_its_own_picture() {
        // The first is gone through once, the second is looked into moment by moment.
        for size in ["320x240", "1280x720"] {
            let Some(tape) = Tape::of(40, size, "a.avi", OLD) else {
                return;
            };
            let wanted = [20_500, 10_500, 30_500, 15_500, 25_500, 35_500];
            let mut told = tape.small(&wanted);
            if size == "1280x720" {
                let order: Vec<u32> = told.iter().map(|(at, _)| *at).collect();
                assert_eq!(order, wanted);
            }
            told.sort_unstable();
            let right: Vec<_> = [10, 15, 20, 25, 30, 35].map(|s| (s * 1000 + 500, s)).into();
            assert_eq!(told, right, "{size}");
        }
    }

    #[test]
    fn what_is_kept_is_not_made_again_and_the_end_is_no_trouble() {
        let Some(tape) = Tape::of(12, "320x240", "a.avi", OLD) else {
            return;
        };
        assert_eq!(tape.small(&[3000, 9000]).len(), 2);
        // Nothing can be made of it now.
        fs::write(&tape.movie, "").unwrap();
        assert_eq!(tape.small(&[9000, 3000]), [(9000, 9), (3000, 3)]);
        // Nor while another program reads one of them.
        let one = tape.pictures(&|| false).name(3000, SMALL);
        let one = tape.cache.join(one);
        let held = File::options().read(true).share_mode(1).open(one).unwrap();
        assert_eq!(tape.small(&[9000, 3000]), [(9000, 9), (3000, 3)]);
        drop(held);
        let mut told = 0;
        let more = tape
            .pictures(&|| false)
            .small(&[3000, 5000], &mut |_, _| told += 1);
        assert!(matches!(more, Err(Failed::Refused(_))), "{more:?}");
        assert_eq!(told, 1);

        let Some(tape) = Tape::of(3, "320x240", "a.avi", OLD) else {
            return;
        };
        // Past its last picture there is nothing to show.
        assert_eq!(tape.small(&[1000, 2000, 9000]), [(1000, 1), (2000, 2)]);
    }

    #[test]
    fn one_that_hangs_does_not_hold_up_the_others() {
        let strip = |slow: &[u32]| {
            let (mut asked, mut told) = (0, Vec::new());
            let mut make = |ms| {
                asked += 1;
                if slow.contains(&ms) {
                    Err(Failed::TooLong)
                } else {
                    Ok(String::new())
                }
            };
            let made = one_by_one(&[1, 2, 3, 4, 5, 6], &mut make, &mut |ms, _| told.push(ms));
            (made.is_ok(), asked, told)
        };
        assert_eq!(strip(&[1, 2, 4, 5]), (true, 6, vec![3, 6]));
        // A stick that was pulled out, or fell asleep for good.
        assert_eq!(strip(&[2, 3, 4, 5, 6]), (false, 4, vec![1]));
    }

    #[test]
    fn a_disc_is_found_by_going_through_it() {
        let Some(tape) = Tape::of(12, "352x288", "a.mpg", DISC) else {
            return;
        };
        // The second recording, whose clock begins again.
        let second = tape.temp.path().join("b.mpg");
        tape.film(&second, 12, 12, "352x288", DISC);
        let [first, second] = [&tape.movie, &second].map(|part| fs::read(part).unwrap());
        fs::write(&tape.movie, [&first[..], &second[..]].concat()).unwrap();

        let told = tape.small(&[14_000, 2000, 20_000, 8000]);
        assert_eq!(told, [(2000, 2), (8000, 8), (14_000, 14), (20_000, 20)]);
        // Opened up, there is enough already: each gets the one that lies nearest, and nothing is looked for in
        // the movie, whose second recording is gone now.
        fs::write(&tape.movie, first).unwrap();
        assert_eq!(tape.small(&[17_200, 14_900]), [(17_200, 18), (14_900, 14)]);

        let Some(tape) = Tape::of(5, "352x288", "a.mpg", DISC) else {
            return;
        };
        assert_eq!(tape.small(&[1100, 4900]), [(1100, 2), (4900, 4)]);
    }

    #[test]
    fn a_sharp_one_is_upright_and_in_its_shape() {
        let Some(tape) = Tape::of(4, "720x576", "a.avi", OLD) else {
            return;
        };
        let strips = Strips::new(Some(tape.ffmpeg.clone()));
        fs::create_dir(&tape.cache).unwrap();
        let told = Mutex::new(Vec::new());
        let tell = |still| told.lock().unwrap().push(still);
        sharp(&strips, &tape.pictures(&|| false), &[2500], &tell).unwrap();
        let sharp = told.into_inner().unwrap();
        assert_eq!(sharp.len(), 1);
        assert_eq!(sharp[0].at, 2500);
        assert_eq!(tape.seconds(&[sharp[0].name.clone()]), [2]);
        tape.is_shaped(&sharp[0].name, 960, 720);
        tape.small(&[1000]);
        let small = tape.pictures(&|| false).name(1000, SMALL);
        tape.is_shaped(&small, 212, 160);
        assert!(strips.lock().known.is_some());
    }

    #[test]
    fn a_scene_has_a_still_of_its_own_also_off_a_disc() {
        for (restarts, name, kind) in [(false, "a.avi", OLD), (true, "a.mpg", DISC)] {
            let Some(tape) = Tape::of(12, "352x288", name, kind) else {
                return;
            };
            let mut movie = tape.ffmpeg.look(&tape.movie, &|| false).unwrap();
            movie.restarts = restarts;
            let pictures = tape.pictures(&|| false);
            let still = pictures.of_scene(&movie, 7000).unwrap();
            assert_eq!(still, tape.cache.join("a-scene-7000.jpg"));
            assert_eq!(
                tape.seconds(&["a-scene-7000.jpg".to_owned()]),
                [7],
                "{name}"
            );
            // It stays when the strips make room.
            make_room(&tape.cache, 0).unwrap();
            fs::write(&tape.movie, "").unwrap();
            assert_eq!(pictures.of_scene(&movie, 7000).unwrap(), still);
        }
    }

    #[test]
    fn a_scene_gets_its_still_while_a_strip_of_it_is_made_and_cleared_up() {
        let Some(tape) = Tape::of(12, "352x288", "a.avi", OLD) else {
            return;
        };
        let movie = tape.ffmpeg.look(&tape.movie, &|| false).unwrap();
        fs::create_dir_all(&tape.cache).unwrap();
        let over = AtomicBool::new(false);
        thread::scope(|s| {
            s.spawn(|| {
                while !over.load(Relaxed) {
                    make_room(&tape.cache, ROOM).unwrap();
                }
            });
            let made = [0, 1].map(|_| {
                s.spawn(|| {
                    let pictures = tape.pictures(&|| false);
                    let all: Vec<_> = (1..11)
                        .map(|n| {
                            pictures
                                .one(&movie, n * 1000, SHARP)
                                .map_err(|e| format!("{e:?}"))
                        })
                        .collect();
                    all
                })
            });
            let made = made.map(|one| one.join().unwrap());
            over.store(true, Relaxed);
            for one in made.into_iter().flatten() {
                one.unwrap();
            }
        });
    }

    #[test]
    fn a_movie_that_is_put_down_is_let_go_of_at_once() {
        for (name, kind) in [("a.mpg", DISC), ("a.avi", OLD)] {
            let Some(tape) = Tape::of(60, "720x576", name, kind) else {
                return;
            };
            let told = AtomicBool::new(false);
            let ended = {
                let stopped = || told.load(Relaxed);
                let every: Vec<u32> = (0..30).map(|n| n * 2000).collect();
                let mut tell = |_, _| told.store(true, Relaxed);
                tape.pictures(&stopped).small(&every, &mut tell)
            };
            // Or it was so quick that it had all of them at the first look.
            assert!(matches!(ended, Err(Failed::Stopped) | Ok(())), "{ended:?}");
            fs::remove_file(&tape.movie).unwrap();
        }
    }

    #[test]
    fn others_wanted_let_go_of_the_ones_before_and_a_box_of_them_all() {
        let strips = Arc::new(Strips::default());
        let small = strips.begin("emma", What::Small);
        let sharp = strips.begin("emma", What::Sharp);
        let scene = strips.begin("emma", What::Scene);
        assert!(!small.stop.load(Relaxed));
        let next = strips.begin("emma", What::Small);
        assert!(small.stop.load(Relaxed) && !sharp.stop.load(Relaxed));
        let dad = strips.begin("dad", What::Sharp);
        assert!(sharp.stop.load(Relaxed) && !next.stop.load(Relaxed));
        // The table wants the still of a scene, whatever becomes of the strip.
        strips.begin("dad", What::Scene);
        strips.stop();
        assert!(dad.stop.load(Relaxed) && !scene.stop.load(Relaxed));

        // The box can't go before the last of its movies was let go of.
        let start = Instant::now();
        let others = Arc::clone(&strips);
        let ends = thread::spawn(move || {
            thread::sleep(Duration::from_millis(50));
            for making in [small, sharp, scene, next] {
                others.end(&making);
            }
        });
        strips.leave("emma");
        assert!(start.elapsed() >= Duration::from_millis(50));
        assert_eq!(strips.lock().making.len(), 2);
        ends.join().unwrap();
    }

    #[test]
    fn the_ones_nobody_wanted_for_longest_make_room() {
        let temp = tempfile::tempdir().unwrap();
        let there = || {
            let mut names: Vec<_> = fs::read_dir(temp.path())
                .unwrap()
                .map(|f| f.unwrap().file_name().into_string().unwrap())
                .collect();
            names.sort();
            names
        };
        for (name, age) in [
            ("a-strip-160-0.jpg", 30),
            ("b-strip-160-0.jpg", 20),
            ("c-strip-720-0.jpg", 10),
            ("d-strip-160-0.jpg.7.tmp", 3600),
            // Somebody is writing this one just now.
            ("e-strip-720-0.jpg.8.tmp", 0),
            ("a-1600.webp", 90),
            ("a-part-0-8000.mp4", 90),
        ] {
            let path = temp.path().join(name);
            fs::write(&path, [0; 100]).unwrap();
            let then = SystemTime::now() - Duration::from_secs(age);
            let kept = File::options().write(true).open(&path).unwrap();
            kept.set_times(FileTimes::new().set_modified(then)).unwrap();
        }
        make_room(temp.path(), 300).unwrap();
        assert_eq!(there().len(), 6);
        make_room(temp.path(), 150).unwrap();
        assert_eq!(
            there(),
            [
                "a-1600.webp",
                "a-part-0-8000.mp4",
                "c-strip-720-0.jpg",
                "e-strip-720-0.jpg.8.tmp"
            ]
        );
    }
}
