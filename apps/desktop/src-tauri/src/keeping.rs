//! Copies what the keepsake shows into its box, quietly, behind everything else (docs/phases/phase-photos-stay.md,
//! Decided #62). Everything else stays where it lies on the PC: of that only a small copy goes in, so that the box
//! can still show every print on another PC.
//!
//! Nothing has to be remembered of how far it came. Asked again, after the app was closed in the middle of it, it
//! passes over what is in the box and goes on with the rest.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::sync::{Mutex, MutexGuard};
use std::thread;
use std::time::Duration;

use boxes::{BoxId, Error, Kept, Library};
use recherish_ffmpeg::{Failed, Ffmpeg, Sounding};
use recherish_indexer::{Sizes, Stop, thumb_name};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use windows_sys::Win32::System::Threading::{
    GetCurrentThread, SetThreadPriority, THREAD_MODE_BACKGROUND_BEGIN, THREAD_MODE_BACKGROUND_END,
    THREAD_PRIORITY_BELOW_NORMAL,
};

use crate::adding::{Hands, aside, copies_in_box};
use crate::boxes_on_pc::{Answer, Boxes, Why};
use crate::diary;
use crate::filming::Filming;
use crate::keepsakes::{Saving, lock, stem};
use crate::movies::{Movies, at_most, plays};
use crate::showing::is_playing;
use crate::turns::Turns;

/// A movie up to this size goes in whole: as much as ten photos or a hundred, and nobody has to wonder later where the
/// rest of it is. Most of what a phone films is smaller.
const SHORT: u64 = 150 << 20;
/// So much of a longer one goes in before and after what plays, in thousandths of a second: its scene can then still
/// be moved a little when the movie itself is gone.
const AROUND: u32 = 15_000;
/// How often it looks whether something else is still being done.
const LOOK_AGAIN: Duration = Duration::from_millis(300);

// ---- Where a movie can be read ----------------------------------------------------------------------

/// A movie to read from: all of it, or a part of it that is in the box. Its moments are always those of the whole
/// movie, in thousandths of a second.
#[derive(Clone, Debug, Default)]
pub struct Reel {
    pub file: PathBuf,
    /// From when to when.
    part: Option<(u32, u32)>,
}

impl Reel {
    pub fn whole(file: PathBuf) -> Self {
        Self { file, part: None }
    }

    pub fn part(file: PathBuf, from: u32, to: u32) -> Self {
        let part = Some((from, to));
        Self { file, part }
    }

    /// One that has all of these moments.
    pub fn with(library: &Library, id: BoxId, name: &str, moments: &[u32]) -> boxes::Result<Self> {
        Self::having(library, id, name, moments, moments.len())
    }

    /// The one that has the most of them.
    pub fn with_some(
        library: &Library,
        id: BoxId,
        name: &str,
        moments: &[u32],
    ) -> boxes::Result<Self> {
        Self::having(library, id, name, moments, 1)
    }

    fn having(
        library: &Library,
        id: BoxId,
        name: &str,
        moments: &[u32],
        least: usize,
    ) -> boxes::Result<Self> {
        let why = match library.original(id, name) {
            Ok(file) => return Ok(Self::whole(file)),
            Err(why) => why,
        };
        let has = |reel: &Self| moments.iter().filter(|&&ms| reel.has(ms)).count();
        let parts = library.parts(id, name).unwrap_or_default().into_iter();
        let parts = parts.map(|part| Self::part(part.path, part.from, part.to));
        let best = parts.max_by_key(has);
        best.filter(|reel| has(reel) >= least).ok_or(why)
    }

    pub fn is_whole(&self) -> bool {
        self.part.is_none()
    }

    pub fn has(&self, ms: u32) -> bool {
        self.part.is_none_or(|(from, to)| (from..=to).contains(&ms))
    }

    /// Where a moment of the movie is in this file.
    pub fn at(&self, ms: u32) -> u32 {
        ms.saturating_sub(self.part.map_or(0, |(from, _)| from))
    }
}

// ---- Copying in -------------------------------------------------------------------------------------

/// One line for all boxes: whoever closes one box and opens the next finds the first one whole all the same.
#[derive(Default)]
pub struct Keeping {
    ffmpeg: Option<Ffmpeg>,
    turns: Turns,
    seen: Mutex<Seen>,
}

#[derive(Default)]
struct Seen {
    /// How many times each box was asked for. Only the last one counts.
    asked: HashMap<BoxId, u64>,
    /// The small copies that are in their box for certain: there are thousands, and each would be looked into.
    small: HashMap<BoxId, HashSet<String>>,
    /// Parts that couldn't be cut out. Another try wouldn't change that.
    hopeless: HashSet<(BoxId, String, Span)>,
}

/// From when to when, in thousandths of a second.
type Span = (u32, u32);

impl Keeping {
    pub fn new(ffmpeg: Option<Ffmpeg>) -> Self {
        Self {
            ffmpeg,
            ..Self::default()
        }
    }

    /// Lets go of every file of a box, before the box is thrown away.
    pub fn leave(&self, id: BoxId) {
        self.turns.leave(id);
        lock(&self.seen).small.remove(&id);
    }

    fn seen(&self) -> MutexGuard<'_, Seen> {
        lock(&self.seen)
    }

    /// What was asked before for this box no longer counts.
    fn newest(&self, id: BoxId) -> u64 {
        let mut seen = self.seen();
        let asked = seen.asked.entry(id).or_default();
        *asked += 1;
        *asked
    }

    fn is_newest(&self, id: BoxId, asked: u64) -> bool {
        self.seen().asked.get(&id) == Some(&asked)
    }
}

/// A photo or movie that the story shows, by its file's name in the box. A movie that is there with several scenes is
/// named for each.
#[derive(Clone, Debug, Deserialize)]
pub struct InStory {
    name: String,
    /// The part of a movie that plays, in thousandths of a second.
    from: Option<u32>,
    to: Option<u32>,
    /// A movie that never plays: only its still is seen.
    #[serde(default)]
    still: bool,
}

/// What came of it.
#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct Copied {
    ended: Ended,
    /// The ids of those that are neither in the box nor where they lay.
    nowhere: Vec<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
enum Ended {
    /// Whatever can be had is in the box.
    Done,
    /// The drive would be too full. Everything still plays from where it lies.
    NoRoom,
    /// The box was thrown away, or this was asked for again with another story.
    Stopped,
}

/// Copies what the story shows into the box, and a small copy of everything else. With `all`, everything goes in
/// whole, and what the story shows first. Answered when it is over, which may take long; asked again for the same box
/// it begins anew, and the one before is over.
#[tauri::command]
pub async fn keep_shown(
    id: String,
    shown: Vec<InStory>,
    all: bool,
    app: AppHandle,
) -> Answer<Copied> {
    aside(move || {
        let id = BoxId::parse(&id)?;
        let keeping = app.state::<Keeping>();
        let asked = keeping.newest(id);
        let busy = || {
            app.state::<Movies>().busy()
                || app.state::<Hands>().busy()
                || app.state::<Filming>().going()
                || app.state::<Saving>().filling()
        };
        let done = keeping.turns.in_turn(id, &busy, |stop| {
            let goes_on = || {
                let counts = || !stop.asked() && keeping.is_newest(id, asked);
                while counts() && busy() {
                    thread::sleep(LOOK_AGAIN);
                }
                counts()
            };
            let unwatched = || {
                while goes_on() && is_playing() {
                    thread::sleep(LOOK_AGAIN);
                }
                goes_on()
            };
            let library = app.state::<Boxes>().library();
            let work = Work {
                keeping: &keeping,
                library: &library,
                id,
                larger: &|name| copies_in_box(&app, &library, id, name, Sizes::All),
                goes_on: &goes_on,
                unwatched: &unwatched,
                stop,
            };
            work.keep(&shown, all)
        });
        done.unwrap_or(Ok(Copied {
            ended: Ended::Stopped,
            nowhere: Vec::new(),
        }))
    })
    .await?
}

/// Everything that is done for one box at one time.
struct Work<'a> {
    keeping: &'a Keeping,
    library: &'a Library,
    id: BoxId,
    /// Makes the largest small copy of a photo.
    larger: &'a (dyn Fn(&str) -> Answer<()> + Sync),
    /// Asked before each photo. It waits while the PC is busy with something else; false when this is over.
    goes_on: &'a (dyn Fn() -> bool + Sync),
    /// The same, but it also waits while a story plays: the photos that are shown come from the same drive.
    unwatched: &'a dyn Fn() -> bool,
    stop: &'a Stop,
}

/// Why it ends before everything is in the box.
enum Ends {
    Stopped,
    NoRoom,
    Broke(Why),
}

impl From<Error> for Ends {
    fn from(why: Error) -> Self {
        match why {
            Error::NoRoom => Self::NoRoom,
            why => Self::Broke(why.into()),
        }
    }
}

impl Work<'_> {
    fn keep(&self, shown: &[InStory], all: bool) -> Answer<Copied> {
        let assets = self.library.assets(self.id)?;
        let is_movie = |name: &str| assets.iter().any(|a| a.is_movie && a.name == name);
        // Each once, in the order of the story.
        let mut photos = Vec::new();
        let mut movies: Vec<(&str, Vec<Span>)> = Vec::new();
        let mut placed = HashMap::new();
        let (stills, shown): (Vec<_>, Vec<_>) = shown.iter().partition(|one| one.still);
        for one in shown {
            let scene = one.from.zip(one.to);
            // Of a movie that nothing is said of, its beginning.
            let scene = scene.or_else(|| is_movie(&one.name).then_some((0, 0)));
            let Some(scene) = scene else {
                if placed.insert(&*one.name, usize::MAX).is_none() {
                    photos.push(&*one.name);
                }
                continue;
            };
            let at = *placed.entry(&*one.name).or_insert_with(|| {
                movies.push((&one.name, Vec::new()));
                movies.len() - 1
            });
            if let Some((_, scenes)) = movies.get_mut(at) {
                scenes.push(scene);
            }
        }
        let rest = assets.iter().map(|asset| &*asset.name);
        let rest: Vec<&str> = rest.filter(|name| !placed.contains_key(name)).collect();

        let mut nowhere = Vec::new();
        let mut copy = || -> Result<(), Ends> {
            self.make_larger(&photos)?;
            for name in &photos {
                self.whole(name, &mut nowhere)?;
            }
            for (name, scenes) in &movies {
                if all {
                    self.whole(name, &mut nowhere)?;
                } else {
                    self.movie(name, scenes, &mut nowhere)?;
                }
            }
            for name in rest.iter().filter(|_| all) {
                self.whole(name, &mut nowhere)?;
            }
            Ok(())
        };
        // A full drive may still have room for the small ones.
        let small = || {
            self.stills(stills.iter().map(|one| &*one.name))?;
            self.small(assets.iter().map(|a| &*a.name))
        };
        let (copied, small) = match copy() {
            Err(Ends::Stopped) => (Err(Ends::Stopped), Ok(())),
            copied => (copied, small()),
        };
        let ended = match copied.and(small) {
            Ok(()) => Ended::Done,
            Err(Ends::Stopped) => Ended::Stopped,
            Err(Ends::NoRoom) => {
                diary::note("not all that the story shows fits in its box", []);
                Ended::NoRoom
            }
            Err(Ends::Broke(why)) => return Err(why),
        };
        Ok(Copied { ended, nowhere })
    }

    fn may_copy(&self) -> Result<(), Ends> {
        if (self.unwatched)() {
            Ok(())
        } else {
            Err(Ends::Stopped)
        }
    }

    /// The largest small copies, which Watch shows, of the photos that have none yet: first, as the story may be
    /// watched any moment or is already, and with half the PC.
    fn make_larger(&self, photos: &[&str]) -> Result<(), Ends> {
        let has = |name: &str| {
            let copy = self
                .library
                .small_copy(self.id, &thumb_name(stem(name), 1280));
            copy.is_ok_and(|copy| copy.is_some())
        };
        let missing: Vec<&&str> = photos.iter().filter(|name| !has(name)).collect();
        let next = AtomicUsize::new(0);
        let work = || {
            // SAFETY: it is this thread, and only how soon it has its turn.
            unsafe { SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL) };
            while let Some(name) = missing.get(next.fetch_add(1, Relaxed)) {
                if !(self.goes_on)() {
                    return;
                }
                // One that can't be made is asked for again when it is shown.
                let _ = (self.larger)(name);
            }
        };
        let cores = thread::available_parallelism().map_or(1, usize::from);
        thread::scope(|s| {
            for _ in 0..(cores / 2).max(1).min(missing.len()) {
                s.spawn(work);
            }
        });
        if (self.goes_on)() {
            Ok(())
        } else {
            Err(Ends::Stopped)
        }
    }

    /// Puts all of it in the box.
    fn whole(&self, name: &str, nowhere: &mut Vec<String>) -> Result<(), Ends> {
        self.may_copy()?;
        let _quietly = Quietly::now();
        let stopped = || self.stop.asked();
        match self.library.keep_whole(self.id, name, &stopped)? {
            Kept::There | Kept::Copied => {}
            Kept::Nowhere => nowhere.push(stem(name).to_owned()),
            Kept::Stopped => return Err(Ends::Stopped),
        }
        Ok(())
    }

    /// Puts a movie in the box: all of a short one, or one that takes no more room than its parts would, and of any other
    /// what plays.
    fn movie(&self, name: &str, scenes: &[Span], nowhere: &mut Vec<String>) -> Result<(), Ends> {
        self.may_copy()?;
        let parts = self.library.parts(self.id, name)?;
        let parts: Vec<Span> = parts.iter().map(|p| (p.from, p.to)).collect();
        // The part that has this scene already.
        let part_of = |&(from, to): &Span| {
            let mut parts = parts.iter();
            parts.find(|part| part.0 <= from && to <= part.1).copied()
        };
        let missing: Vec<Span> = scenes
            .iter()
            .filter(|scene| part_of(scene).is_none())
            .copied()
            .collect();
        let bytes = match self.library.bytes_of(self.id, name) {
            Err(Error::NoSuchFile) if missing.is_empty() => return Ok(()),
            Err(Error::NoSuchFile) => {
                nowhere.push(stem(name).to_owned());
                return Ok(());
            }
            bytes => bytes?,
        };
        let long: u64 = around(scenes).iter().map(takes).sum();
        if bytes <= SHORT.max(long) || self.library.is_in_box(self.id, name)? {
            return self.whole(name, nowhere);
        }
        let mut wanted: Vec<Span> = scenes.iter().filter_map(part_of).collect();
        for part in around(&missing) {
            self.may_copy()?;
            if !self.cut(name, part)? {
                nowhere.push(stem(name).to_owned());
                return Ok(());
            }
            wanted.push(part);
        }
        Ok(self.library.let_parts_go(self.id, name, &wanted)?)
    }

    /// Keeps a part of a movie. One that can't be cut out couldn't be played in a keepsake either: there its still
    /// takes its place, and that is in the box. False when the movie is gone, with the stick it was on perhaps.
    fn cut(&self, name: &str, part: Span) -> Result<bool, Ends> {
        let Some(ffmpeg) = &self.keeping.ffmpeg else {
            return Ok(true);
        };
        let this = (self.id, name.to_owned(), part);
        if self.keeping.seen().hopeless.contains(&this) {
            return Ok(true);
        }
        let stopped = || self.stop.asked();
        let make = |to: &Path| -> Result<(), Broke> {
            let movie = self.library.original(self.id, name)?;
            let movie = ffmpeg.look(&movie, &stopped)?;
            let seconds = |ms: u32| f64::from(ms) / 1000.0;
            let shown = seconds(part.0)..seconds(part.1);
            ffmpeg.copy(&movie, Some(&shown), Sounding::AsItIs, to, &stopped)?;
            plays(ffmpeg, to, &stopped)?;
            // FFmpeg takes a stick that is pulled out meanwhile for the movie's end.
            self.library.original(self.id, name)?;
            Ok(())
        };
        let kept = self
            .library
            .keep_part(self.id, name, part, takes(&part), make);
        match kept {
            Ok(()) => Ok(true),
            Err(Broke::Box(Error::NoSuchFile)) => Ok(false),
            Err(Broke::Box(why)) => Err(why.into()),
            Err(Broke::Movie(Failed::Stopped)) => Err(Ends::Stopped),
            Err(Broke::Movie(_)) if self.library.original(self.id, name).is_err() => Ok(false),
            Err(Broke::Movie(why)) => {
                eprintln!("{name}: what plays of it can't be kept: {why:?}");
                diary::note("what plays of a movie can't be kept", [(&why).into()]);
                self.keeping.seen().hopeless.insert(this);
                Ok(true)
            }
        }
    }

    /// Of a movie that never plays, its still as large as Watch shows it. That is all the keepsake has of it.
    fn stills<'n>(&self, names: impl Iterator<Item = &'n str>) -> Result<(), Ends> {
        for name in names {
            if self.library.is_in_box(self.id, name)? {
                continue;
            }
            self.may_copy()?;
            let _quietly = Quietly::now();
            let copy = thumb_name(stem(name), 1280);
            if !self.library.keep_small(self.id, &copy)? && (self.larger)(name).is_ok() {
                self.library.keep_small(self.id, &copy)?;
            }
        }
        Ok(())
    }

    /// Of everything that isn't whole in the box a small copy goes in.
    fn small<'n>(&self, names: impl Iterator<Item = &'n str>) -> Result<(), Ends> {
        let known = self.keeping.seen().small.remove(&self.id);
        let mut known = known.unwrap_or_default();
        let keep = || -> Result<(), Ends> {
            for name in names {
                let copy = thumb_name(stem(name), 480);
                if known.contains(&copy) || self.library.is_in_box(self.id, name)? {
                    continue;
                }
                self.may_copy()?;
                let _quietly = Quietly::now();
                if self.library.keep_small(self.id, &copy)? {
                    known.insert(copy);
                }
            }
            Ok(())
        };
        let kept = keep();
        self.keeping.seen().small.insert(self.id, known);
        kept
    }
}

/// What can go wrong while a part is made.
enum Broke {
    Box(Error),
    Movie(Failed),
}

impl From<Error> for Broke {
    fn from(why: Error) -> Self {
        Self::Box(why)
    }
}

impl From<Failed> for Broke {
    fn from(why: Failed) -> Self {
        Self::Movie(why)
    }
}

/// These scenes, with some before and after each. Those that then touch are one.
fn around(scenes: &[Span]) -> Vec<Span> {
    let mut all: Vec<Span> = scenes
        .iter()
        .map(|&(from, to)| (from.saturating_sub(AROUND), to.saturating_add(AROUND)))
        .collect();
    all.sort_unstable();
    let mut parts: Vec<Span> = Vec::new();
    for (from, to) in all {
        match parts.last_mut() {
            Some(last) if from <= last.1 => last.1 = last.1.max(to),
            _ => parts.push((from, to)),
        }
    }
    parts
}

/// The most a part can take, in bytes.
fn takes(&(from, to): &Span) -> u64 {
    at_most(to.saturating_sub(from))
}

/// As long as this is held, Windows lets the thread read and write only when nobody else wants to.
struct Quietly;

impl Quietly {
    fn now() -> Self {
        // SAFETY: it is this thread, and only how soon it has its turn.
        unsafe { SetThreadPriority(GetCurrentThread(), THREAD_MODE_BACKGROUND_BEGIN) };
        Self
    }
}

impl Drop for Quietly {
    fn drop(&mut self) {
        // SAFETY: as above.
        unsafe { SetThreadPriority(GetCurrentThread(), THREAD_MODE_BACKGROUND_END) };
    }
}

#[cfg(test)]
pub mod tests {
    use std::fs;
    use std::io::Write;
    use std::sync::atomic::AtomicU32;

    use boxes::{Lies, Piece, Place, Stamp};
    use recherish_ffmpeg::{file, words};
    use serde_json::json;
    use tempfile::TempDir;

    use super::*;
    use crate::boxes_on_pc::now;
    use crate::movies::Giver;

    const A_BOX: &str = include_str!("../../../../fixtures/boxes/0.0.1.json");

    /// A family's photos on their PC, and a box that knows where they lie.
    struct Family {
        keeping: Keeping,
        library: Library,
        id: BoxId,
        /// Of everything in the box, as its file says it.
        assets: Mutex<Vec<serde_json::Value>>,
        temp: TempDir,
    }

    impl Family {
        fn new(ffmpeg: Option<Ffmpeg>) -> Self {
            let temp = tempfile::tempdir().unwrap();
            let place = Place {
                boxes: temp.path().join("boxes"),
                cache: temp.path().join("cache"),
            };
            let library = Library::new(place, Vec::new())
                .finding(temp.path().join("lying"), recherish_indexer::from_zip);
            let id = library.create(A_BOX, now()).unwrap();
            fs::create_dir(temp.path().join("Pictures")).unwrap();
            Self {
                keeping: Keeping::new(ffmpeg),
                library,
                id,
                assets: Mutex::default(),
                temp,
            }
        }

        fn at(&self, name: &str) -> PathBuf {
            self.temp.path().join("Pictures").join(name)
        }

        /// One that lies among their own. The box is told it has so many `bytes`, if that isn't true.
        fn has(&self, called: &str, bytes: Option<u64>) -> String {
            let path = self.at(called);
            let ending = called.rsplit('.').next().unwrap();
            // Only to know what it would be called.
            let mut passing = self.library.begin_original(self.id).unwrap();
            passing.write_all(&fs::read(&path).unwrap()).unwrap();
            let original = passing.finish(ending).unwrap();
            fs::remove_file(self.originals().join(&original.file_name)).unwrap();
            let lies = Lies {
                hash: original.content_hash.clone(),
                bytes: bytes.unwrap_or(original.size),
                pieces: vec![Piece {
                    stamp: Stamp::of(&path).unwrap(),
                    path,
                    in_zip: None,
                }],
            };
            self.library.remember(self.id, vec![lies]).unwrap();
            let name = original.file_name;
            let small = thumb_name(stem(&name), 480);
            let jpeg = b"\xff\xd8 small \xff\xd9";
            self.library.put_small_copy(self.id, &small, jpeg).unwrap();
            lock(&self.assets).push(json!({
                "id": stem(&name),
                "type": if ending == "mp4" { "video" } else { "image" },
                "path": format!("media/originals/{name}"),
                "dateSource": "unknown",
                "contentHash": original.content_hash,
            }));
            let mut text: serde_json::Value = serde_json::from_str(A_BOX).unwrap();
            for list in ["nodes", "groups", "chapters"] {
                text[list] = json!([]);
            }
            text["assets"] = json!(*lock(&self.assets));
            let text = text.to_string();
            self.library.save(self.id, &text, now()).unwrap();
            name
        }

        fn photo(&self, called: &str) -> String {
            fs::write(self.at(called), called).unwrap();
            self.has(called, None)
        }

        /// A movie of a minute that gets lighter every second. Its sound is its own.
        fn movie(&self, called: &str, bytes: Option<u64>) -> String {
            let how = format!(
                "-f lavfi -i color=black:size=16x16:rate=10:duration=60,format=yuv420p,\
                 geq=lum='20+3*floor(T+0.02)':cb=128:cr=128,scale=160:90:flags=neighbor \
                 -f lavfi -i sine=frequency={}:duration=60:r=48000 \
                 -c:v libx264 -preset ultrafast -g 20 -pix_fmt yuv420p -c:a aac",
                called.len() * 50
            );
            let how = words(&how).chain([file(&self.at(called))]);
            let ffmpeg = self.keeping.ffmpeg.as_ref().unwrap();
            let long = Duration::from_secs(60);
            ffmpeg.run(how, long, &|| false).unwrap();
            self.has(called, bytes)
        }

        fn originals(&self) -> PathBuf {
            self.library.folders(self.id, false).unwrap().0
        }

        /// What is in one of the box's folders, in order.
        fn box_has(&self, folder: &str) -> Vec<String> {
            let folder = self.originals().with_file_name(folder);
            let all = fs::read_dir(folder).into_iter().flatten().flatten();
            let mut all: Vec<_> = all
                .map(|f| f.file_name().into_string().unwrap())
                .filter(|name| !name.starts_with('.'))
                .collect();
            all.sort();
            all
        }

        fn keep(
            &self,
            shown: &[InStory],
            all: bool,
            goes_on: &(dyn Fn() -> bool + Sync),
        ) -> Copied {
            keep(&self.keeping, &self.library, self.id, shown, all, goes_on).unwrap()
        }
    }

    fn keep(
        keeping: &Keeping,
        library: &Library,
        id: BoxId,
        shown: &[InStory],
        all: bool,
        goes_on: &(dyn Fn() -> bool + Sync),
    ) -> Answer<Copied> {
        let larger = |name: &str| {
            let copy = thumb_name(stem(name), 1280);
            Ok(library.put_small_copy(id, &copy, b"\xff\xd8 large \xff\xd9")?)
        };
        let work = Work {
            keeping,
            library,
            id,
            larger: &larger,
            goes_on,
            unwatched: goes_on,
            stop: &Stop::default(),
        };
        work.keep(shown, all)
    }

    /// As when the page asks for it, while nothing else is done: of each movie its first seconds.
    pub fn kept(
        library: &Library,
        id: BoxId,
        ffmpeg: Option<Ffmpeg>,
        names: &[&str],
    ) -> Answer<Copied> {
        let shown = names.iter().map(|name| match name.ends_with(".mp4") {
            true => scene(name, 0, 2000),
            false => photo(name),
        });
        let shown: Vec<InStory> = shown.collect();
        let keeping = Keeping::new(ffmpeg);
        keep(&keeping, library, id, &shown, false, &|| true)
    }

    fn photo(name: &str) -> InStory {
        InStory {
            name: name.to_owned(),
            from: None,
            to: None,
            still: false,
        }
    }

    fn scene(name: &str, from: u32, to: u32) -> InStory {
        InStory {
            name: name.to_owned(),
            from: Some(from),
            to: Some(to),
            still: false,
        }
    }

    fn sorted<const N: usize>(mut names: [String; N]) -> [String; N] {
        names.sort();
        names
    }

    fn ours() -> Option<Ffmpeg> {
        let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../ffmpeg/built");
        let ours = Ffmpeg::in_folder(&folder);
        assert!(ours.is_some() || std::env::var_os("CI").is_none());
        ours
    }

    #[test]
    fn what_the_story_shows_goes_in_and_a_small_copy_of_the_rest() {
        let family = Family::new(None);
        let [beach, cake, dog] = ["beach.jpg", "cake.jpg", "dog.jpg"].map(|p| family.photo(p));
        let shown = [photo(&cake), photo(&beach), photo(&cake)];
        let kept = family.keep(&shown, false, &|| true);
        assert_eq!(kept.ended, Ended::Done);
        assert!(kept.nowhere.is_empty());
        let both = sorted([beach.clone(), cake.clone()]);
        assert_eq!(family.box_has("originals"), both);
        assert_eq!(family.box_has("small"), [thumb_name(stem(&dog), 480)]);
        assert_eq!(fs::read(family.at("cake.jpg")).unwrap(), b"cake.jpg");
        for (name, large) in [(&beach, true), (&dog, false)] {
            let copy = thumb_name(stem(name), 1280);
            let copy = family.library.small_copy(family.id, &copy).unwrap();
            assert_eq!(copy.is_some(), large);
        }

        // Asked again, and then for every photo.
        assert_eq!(family.keep(&shown, false, &|| true), kept);
        assert_eq!(family.box_has("originals"), both);
        family.keep(&shown, true, &|| true);
        assert_eq!(family.box_has("originals"), sorted([beach, cake, dog]));
    }

    #[test]
    fn of_a_movie_that_never_plays_only_its_still_goes_in() {
        let family = Family::new(None);
        let [beach, party, dog] = ["beach.jpg", "party.mp4", "dog.mp4"].map(|p| family.photo(p));
        let still = |name: &str| InStory {
            still: true,
            ..photo(name)
        };
        let shown = [photo(&beach), still(&party), still(&dog), scene(&dog, 0, 4)];
        let kept = family.keep(&shown, false, &|| true);
        assert_eq!((kept.ended, kept.nowhere), (Ended::Done, Vec::new()));
        // One that plays elsewhere in the story is there as well.
        assert_eq!(family.box_has("originals"), sorted([beach, dog.clone()]));
        let sizes = [480, 1280].map(|size| thumb_name(stem(&party), size));
        assert_eq!(family.box_has("small"), sorted(sizes));

        // For who wants everything in the box it is no different from the others.
        family.keep(&shown, true, &|| true);
        assert!(family.box_has("originals").contains(&party));
    }

    #[test]
    fn nobody_is_told_of_a_movie_that_is_gone_and_never_played() {
        let family = Family::new(None);
        let party = family.photo("party.mp4");
        let shown = [InStory {
            still: true,
            ..photo(&party)
        }];
        family.keep(&shown, false, &|| true);
        fs::remove_file(family.at("party.mp4")).unwrap();
        assert!(family.keep(&shown, false, &|| true).nowhere.is_empty());
    }

    #[test]
    fn one_that_was_moved_is_told_of_and_keeps_nothing_back() {
        let family = Family::new(None);
        let [beach, cake] = ["beach.jpg", "cake.jpg"].map(|p| family.photo(p));
        fs::remove_file(family.at("beach.jpg")).unwrap();
        let kept = family.keep(&[photo(&beach), photo(&cake)], false, &|| true);
        assert_eq!(kept.ended, Ended::Done);
        assert_eq!(kept.nowhere, [stem(&beach)]);
        assert_eq!(family.box_has("originals"), [cake]);
        assert_eq!(family.box_has("small"), [thumb_name(stem(&beach), 480)]);
    }

    #[test]
    fn stopped_half_way_it_goes_on_the_next_time() {
        let family = Family::new(None);
        let names = ["1.jpg", "2.jpg", "3.jpg", "4.jpg"].map(|p| family.photo(p));
        let shown = names.each_ref().map(|name| photo(name));
        // So that only the photos themselves are counted.
        for name in &names {
            let copy = thumb_name(stem(name), 1280);
            let library = &family.library;
            library.put_small_copy(family.id, &copy, b"").unwrap();
        }
        let asked = AtomicU32::new(0);
        let kept = family.keep(&shown, false, &|| asked.fetch_add(1, Relaxed) < 3);
        assert_eq!(kept.ended, Ended::Stopped);
        assert_eq!(family.box_has("originals").len(), 2);
        let kept = family.keep(&shown, false, &|| true);
        assert_eq!(kept.ended, Ended::Done);
        assert_eq!(family.box_has("originals"), sorted(names));
    }

    #[test]
    fn while_somebody_watches_only_what_they_will_see_is_made_ready() {
        let family = Family::new(None);
        let names = ["1.jpg", "2.jpg", "3.jpg"].map(|p| family.photo(p));
        let shown = names.each_ref().map(|name| photo(name));
        let has_large = |name: &String| {
            let copy = thumb_name(stem(name), 1280);
            let copy = family.library.small_copy(family.id, &copy);
            copy.unwrap().is_some()
        };
        let work = |unwatched: &dyn Fn() -> bool| {
            let work = Work {
                keeping: &family.keeping,
                library: &family.library,
                id: family.id,
                larger: &|name| {
                    let copy = thumb_name(stem(name), 1280);
                    Ok(family.library.put_small_copy(
                        family.id,
                        &copy,
                        b"\xff\xd8 large \xff\xd9",
                    )?)
                },
                goes_on: &|| true,
                unwatched,
                stop: &Stop::default(),
            };
            work.keep(&shown, false).unwrap().ended
        };
        // It would wait here until the story is over.
        let over = work(&|| {
            assert!(names.iter().all(has_large));
            assert!(family.box_has("originals").is_empty());
            false
        });
        assert_eq!(over, Ended::Stopped);
        assert_eq!(work(&|| true), Ended::Done);
        assert_eq!(family.box_has("originals"), sorted(names.clone()));
    }

    #[test]
    fn of_a_long_movie_only_what_plays_goes_in() {
        let Some(ffmpeg) = ours() else {
            return;
        };
        let family = Family::new(Some(ffmpeg.clone()));
        let short = family.movie("short.mp4", None);
        let tape = family.movie("tape.mp4", Some(13 << 30));
        let its = stem(&tape);
        let shown = [scene(&short, 0, 4000), scene(&tape, 20_000, 26_000)];
        let kept = family.keep(&shown, false, &|| true);
        assert_eq!(kept.ended, Ended::Done);
        assert_eq!(family.box_has("originals"), [short]);
        assert_eq!(family.box_has("parts"), [format!("{its}-5000-41000.mp4")]);
        let all = family.library.original(family.id, &tape).unwrap();
        assert_eq!(all, family.at("tape.mp4"));

        // Moved a little it is in that part still. Another scene far from it has one of its own, until only that is
        // shown.
        let moved = scene(&tape, 22_000, 28_000);
        family.keep(std::slice::from_ref(&moved), false, &|| true);
        assert_eq!(family.box_has("parts").len(), 1);
        let end = scene(&tape, 58_000, 60_000);
        family.keep(&[moved.clone(), end.clone()], false, &|| true);
        let parts = [
            format!("{its}-43000-75000.mp4"),
            format!("{its}-5000-41000.mp4"),
        ];
        assert_eq!(family.box_has("parts"), parts);
        family.keep(&[end], false, &|| true);
        assert_eq!(family.box_has("parts"), parts[..1]);

        // The tape is gone, or this is another PC.
        family.keep(std::slice::from_ref(&moved), false, &|| true);
        fs::remove_file(all).unwrap();
        let with = |moments: &[u32]| Reel::with(&family.library, family.id, &tape, moments);
        let reel = with(&[22_000, 28_000]).unwrap();
        assert!(!reel.is_whole());
        assert_eq!(reel.at(22_000), 15_000);
        let record = ffmpeg.record(&reel.file, &|| false).unwrap();
        assert!((record.duration_sec.unwrap() - 36.0).abs() < 0.2);
        assert!(record.sound.is_some());
        assert!(with(&[50_000]).is_err());

        // What is given away is cut out of that part, at the right moment.
        let to = family.at("given.mp4");
        let shown = json!({ "name": tape, "from": 22_000, "to": 28_000 });
        let giver = Giver {
            well: &|| Ok(()),
            still: &|| unreachable!("it can be cut"),
            stopped: &|| false,
        };
        let movies = Movies::new(Some(ffmpeg.clone()));
        let (library, id) = (&family.library, family.id);
        let shown = serde_json::from_value(shown).unwrap();
        assert!(!movies.give(library, id, &shown, &to, &giver).unwrap());
        let first = words("-i").chain([file(&to)]).chain(words(
            "-frames:v 1 -vf scale=1:1:in_range=tv:out_range=tv,format=yuv420p -f rawvideo pipe:1",
        ));
        let first = ffmpeg.run(first, Duration::from_secs(60), &|| false);
        let second = (f64::from(first.unwrap()[0]) - 20.0) / 3.0;
        assert!((second - 22.0).abs() < 0.5, "{second}");
        let kept = family.keep(&[moved], false, &|| true);
        assert!(kept.nowhere.is_empty());
        let kept = family.keep(&[scene(&tape, 50_000, 52_000)], false, &|| true);
        assert_eq!(kept.nowhere, [its]);
        assert_eq!(family.box_has("parts").len(), 1, "there is no other");
    }

    #[test]
    fn a_movie_that_cant_be_cut_keeps_nothing_back() {
        let Some(ffmpeg) = ours() else {
            return;
        };
        let family = Family::new(Some(ffmpeg));
        fs::write(family.at("torn.mp4"), "a download that broke off").unwrap();
        let torn = family.has("torn.mp4", Some(1 << 30));
        let cake = family.photo("cake.jpg");
        let shown = [scene(&torn, 0, 4000), photo(&cake)];
        for _ in 0..2 {
            let kept = family.keep(&shown, false, &|| true);
            assert_eq!(kept.ended, Ended::Done);
        }
        assert_eq!(family.box_has("originals"), [cake]);
        assert!(family.box_has("parts").is_empty());
        assert_eq!(family.box_has("small"), [thumb_name(stem(&torn), 480)]);
    }

    #[test]
    fn a_stick_pulled_out_leaves_nothing_half_done() {
        let Some(ffmpeg) = ours() else {
            return;
        };
        let family = Family::new(Some(ffmpeg));
        let tape = family.movie("tape.mp4", Some(13 << 30));
        let shown = [scene(&tape, 20_000, 26_000)];
        let (stick, pocket) = (family.at("tape.mp4"), family.at("in a pocket.mp4"));
        // Asked before the photos, before the movie, and right before it is cut.
        let asked = AtomicU32::new(0);
        let kept = family.keep(&shown, false, &|| {
            if asked.fetch_add(1, Relaxed) == 2 {
                fs::rename(&stick, &pocket).unwrap();
            }
            true
        });
        assert_eq!(asked.load(Relaxed), 4);
        assert_eq!(kept.ended, Ended::Done);
        assert_eq!(kept.nowhere, [stem(&tape)]);
        assert!(family.box_has("parts").is_empty());

        // In again, it is done after all.
        fs::rename(&pocket, &stick).unwrap();
        let kept = family.keep(&shown, false, &|| true);
        assert!(kept.nowhere.is_empty());
        assert_eq!(family.box_has("parts").len(), 1);
    }

    #[test]
    fn scenes_that_lie_close_together_are_one_part() {
        assert_eq!(around(&[(20_000, 26_000)]), [(5000, 41_000)]);
        assert_eq!(
            around(&[(50_000, 52_000), (1000, 9000)]),
            [(0, 24_000), (35_000, 67_000)]
        );
        let close = [(60_000, 62_000), (40_000, 42_000)];
        assert_eq!(around(&close), [(25_000, 77_000)]);
    }

    #[test]
    fn only_the_last_that_was_asked_for_a_box_counts() {
        let family = Family::new(None);
        let other = BoxId::parse("7d8f6a3e-52c1-4b8e-9f0d-3c1a2b4d5e6f").unwrap();
        let first = family.keeping.newest(family.id);
        let others = family.keeping.newest(other);
        assert!(family.keeping.is_newest(family.id, first));
        let second = family.keeping.newest(family.id);
        assert!(!family.keeping.is_newest(family.id, first));
        assert!(family.keeping.is_newest(family.id, second));
        assert!(family.keeping.is_newest(other, others));
    }
}
