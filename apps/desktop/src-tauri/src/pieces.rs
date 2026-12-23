//! What there is of a TV video that isn't finished yet, in a folder of its own in the box's cache. It is made
//! in pieces of a minute, each whole or not there at all, so whatever stops it costs one piece at most. It is
//! gone on with only for the very same story, and only by the Recherish that began it.

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::ops::Range;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use boxes::patiently;
use recherish_indexer::Stop;
use serde::{Deserialize, Serialize};

const FOLDER: &str = "filming";
const ASKED: &str = "asked.json";
/// So many pictures are in a piece: a minute.
const EACH: u32 = 60 * 30;
/// What a test wants in a piece instead.
const EACH_ASKED: &str = "RECHERISH_TEST_PIECE";

/// What was asked for, and by whom.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Asked {
    /// The same letters only for the same story.
    story: String,
    first: u32,
    pictures: u32,
    each: u32,
    /// Another Recherish may draw a little differently.
    made_by: (u64, u64),
    pub place: PathBuf,
    /// The copy being written there. Left behind by a power cut, it is ours to clear away.
    half: Option<PathBuf>,
}

impl Asked {
    pub fn new(story: String, first: u32, pictures: u32, place: PathBuf) -> Self {
        let test = std::env::var(EACH_ASKED).ok();
        let test = test.filter(|_| crate::window::testing());
        Self {
            story,
            first,
            pictures,
            each: test.and_then(|n| n.parse().ok()).unwrap_or(EACH).max(1),
            made_by: this_app(),
            place,
            half: None,
        }
    }

    /// Whether what there is can be gone on with for `other`, wherever it is to go.
    fn fits(&self, other: &Self) -> bool {
        self.is_of(&other.story)
            && (self.first, self.pictures, self.each) == (other.first, other.pictures, other.each)
    }

    pub fn is_of(&self, story: &str) -> bool {
        self.story == story && self.made_by == this_app()
    }

    /// Which pictures are in each piece.
    pub fn pieces(&self) -> Vec<Range<u32>> {
        let begins = (self.first..self.pictures).step_by(self.each as usize);
        begins
            .map(|from| from..from.saturating_add(self.each).min(self.pictures))
            .collect()
    }
}

/// When this program was built and how large it is, as the disk says it.
fn this_app() -> (u64, u64) {
    let about = std::env::current_exe().and_then(fs::metadata);
    about.map_or((0, 0), |about| {
        let when = about.modified().ok();
        let when = when.and_then(|w| w.duration_since(UNIX_EPOCH).ok());
        (when.map_or(0, |w| w.as_secs()), about.len())
    })
}

/// The folder, whether or not there is anything in it.
pub struct Work {
    pub folder: PathBuf,
}

impl Work {
    pub fn of(cache: &Path) -> Self {
        Self {
            folder: cache.join(FOLDER),
        }
    }

    /// The video that was begun here, if there is one.
    pub fn asked(&self) -> Option<Asked> {
        let text = fs::read(self.folder.join(ASKED)).ok()?;
        serde_json::from_slice(&text).ok()
    }

    /// Goes on with what there is, if it is the same video; or else lets it go, and begins.
    pub fn begin(&self, asked: &Asked) -> io::Result<()> {
        if self.asked().is_none_or(|was| !was.fits(asked)) {
            self.clear()?;
            fs::create_dir_all(&self.folder)?;
        }
        self.tidy()?;
        self.write(asked)
    }

    fn write(&self, asked: &Asked) -> io::Result<()> {
        let new = self.folder.join("asked.json.new");
        let mut file = File::create(&new)?;
        file.write_all(&serde_json::to_vec(asked).map_err(io::Error::other)?)?;
        file.sync_all()?;
        drop(file);
        patiently(|| fs::rename(&new, self.folder.join(ASKED)))
    }

    /// Half a copy that a power cut left in the place it was to go to.
    fn tidy(&self) -> io::Result<()> {
        match self.asked().and_then(|asked| asked.half) {
            // The place itself may be gone, as a stick is.
            Some(half) if half.is_file() => patiently(|| fs::remove_file(&half)),
            _ => Ok(()),
        }
    }

    /// Lets all of it go.
    pub fn clear(&self) -> io::Result<()> {
        if self.folder.exists() {
            let _ = self.tidy();
            patiently(|| fs::remove_dir_all(&self.folder))?;
        }
        Ok(())
    }

    // ---- What is in it ------------------------------------------------------------------------------

    /// The photos and movies made ready for it. Only there when all of them are.
    pub fn media(&self) -> PathBuf {
        self.folder.join("media")
    }

    /// Piece `n`. Only there when it is whole.
    pub fn piece(&self, n: usize) -> PathBuf {
        self.folder.join(format!("piece-{n:03}.ts"))
    }

    /// The pieces joined, with their sound. Only there when it is whole.
    pub fn joined(&self) -> PathBuf {
        self.folder.join("video.mp4")
    }

    /// Makes one of those under another name, and gives it its own once `make` is through and all of it has
    /// truly reached the disk.
    pub fn whole<E: From<io::Error>>(
        &self,
        to: &Path,
        make: impl FnOnce(&Path) -> Result<(), E>,
    ) -> Result<(), E> {
        let mut half = to.as_os_str().to_owned();
        half.push(".part");
        let half = PathBuf::from(half);
        remove(&half)?;
        make(&half)?;
        if half.is_file() {
            File::options().write(true).open(&half)?.sync_all()?;
        }
        Ok(patiently(|| fs::rename(&half, to))?)
    }

    /// The pieces from `n` on are to be made again.
    pub fn drop_from(&self, n: usize, of: usize) -> io::Result<()> {
        (n..of).try_for_each(|n| remove(&self.piece(n)))
    }

    /// Puts the finished video in the place it is for, under a name nothing there has. Perhaps another drive,
    /// so it is copied, and under another name until it is whole. Nothing if it was stopped.
    pub fn give(&self, name: &str, stop: &Stop) -> io::Result<Option<PathBuf>> {
        let mut asked = self.asked().ok_or(io::ErrorKind::NotFound)?;
        let to = free_name(&asked.place, name)?;
        let half = to.with_extension("mp4.part");
        let mut from = File::open(self.joined())?;
        // Never over something of theirs, should there be one of that name.
        let mut copy = File::create_new(&half)?;
        asked.half = Some(half.clone());
        let done = self
            .write(&asked)
            .and_then(|()| copy_all(&mut from, &mut copy, stop))
            .and_then(|whole| {
                drop(copy);
                if whole {
                    patiently(|| fs::rename(&half, &to))?;
                }
                Ok(whole)
            });
        if !matches!(done, Ok(true)) {
            let _ = patiently(|| fs::remove_file(&half));
        }
        Ok(done?.then_some(to))
    }
}

/// Whether all of it was copied, and has reached the drive. False when it was stopped.
fn copy_all(from: &mut File, to: &mut File, stop: &Stop) -> io::Result<bool> {
    let mut bit = vec![0; 4 << 20];
    loop {
        if stop.asked() {
            return Ok(false);
        }
        match from.read(&mut bit)? {
            0 => break,
            n => to.write_all(&bit[..n])?,
        }
    }
    to.sync_all()?;
    Ok(true)
}

/// A file or a folder, if it is there.
fn remove(what: &Path) -> io::Result<()> {
    if what.is_dir() {
        patiently(|| fs::remove_dir_all(what))
    } else if what.exists() {
        patiently(|| fs::remove_file(what))
    } else {
        Ok(())
    }
}

/// "Emma.mp4", or "Emma 2.mp4" when there is one already.
fn free_name(place: &Path, name: &str) -> io::Result<PathBuf> {
    let more = (2..1000).map(|n| format!("{name} {n}.mp4"));
    std::iter::once(format!("{name}.mp4"))
        .chain(more)
        .map(|name| place.join(name))
        .find(|path| !path.exists())
        .ok_or_else(|| io::ErrorKind::AlreadyExists.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Pc {
        temp: tempfile::TempDir,
        work: Work,
        place: PathBuf,
    }

    fn pc() -> Pc {
        let temp = tempfile::tempdir().unwrap();
        let place = temp.path().join("videos");
        fs::create_dir(&place).unwrap();
        let work = Work::of(&temp.path().join("cache"));
        Pc { temp, work, place }
    }

    fn asked(pc: &Pc, story: &str) -> Asked {
        Asked::new(story.into(), 0, 4000, pc.place.clone())
    }

    fn names(folder: &Path) -> Vec<String> {
        let all = fs::read_dir(folder).unwrap();
        let mut all: Vec<_> = all
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .collect();
        all.sort();
        all
    }

    #[test]
    fn a_piece_is_a_minute_and_the_last_one_what_is_left() {
        let pc = pc();
        assert_eq!(asked(&pc, "a").pieces(), [0..1800, 1800..3600, 3600..4000]);
        let part = Asked::new("a".into(), 100, 1900, pc.place.clone());
        assert_eq!(
            part.pieces(),
            [Range {
                start: 100,
                end: 1900
            }]
        );
    }

    #[test]
    fn the_same_story_goes_on_wherever_it_is_to_go_and_another_begins_anew() {
        let pc = pc();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        fs::write(pc.work.piece(0), "a minute").unwrap();

        let elsewhere = pc.temp.path().join("stick");
        let mut same = asked(&pc, "a");
        same.place.clone_from(&elsewhere);
        pc.work.begin(&same).unwrap();
        assert!(pc.work.piece(0).exists());
        assert_eq!(pc.work.asked().unwrap().place, elsewhere);

        pc.work.begin(&asked(&pc, "b")).unwrap();
        assert!(!pc.work.piece(0).exists());
        assert!(pc.work.asked().unwrap().is_of("b"));
    }

    #[test]
    fn what_another_recherish_began_is_not_gone_on_with() {
        let pc = pc();
        let mut other = asked(&pc, "a");
        other.made_by = (1, 2);
        pc.work.begin(&other).unwrap();
        fs::write(pc.work.piece(0), "a minute").unwrap();
        assert!(!pc.work.asked().unwrap().is_of("a"));
        pc.work.begin(&asked(&pc, "a")).unwrap();
        assert!(!pc.work.piece(0).exists());
    }

    #[test]
    fn half_a_piece_never_has_the_name_of_a_whole_one() {
        let pc = pc();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        let piece = pc.work.piece(0);
        let cut_off = pc.work.whole(&piece, |half| {
            fs::write(half, "half a")?;
            Err(io::Error::other("the power went"))
        });
        assert!(cut_off.is_err() && !piece.exists());
        // What is left of it is in nobody's way.
        let made = pc.work.whole(&piece, |half| fs::write(half, "a minute"));
        made.unwrap();
        assert_eq!(fs::read(&piece).unwrap(), b"a minute");
        assert_eq!(names(&pc.work.folder), ["asked.json", "piece-000.ts"]);
    }

    #[test]
    fn the_video_never_takes_the_place_of_another() {
        let pc = pc();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        fs::write(pc.work.joined(), "her story").unwrap();
        fs::write(pc.place.join("Emma.mp4"), "theirs").unwrap();
        let to = pc.work.give("Emma", &Stop::default()).unwrap().unwrap();
        assert_eq!(to, pc.place.join("Emma 2.mp4"));
        assert_eq!(fs::read(to).unwrap(), b"her story");
        assert_eq!(names(&pc.place), ["Emma 2.mp4", "Emma.mp4"]);
    }

    #[test]
    fn stopped_it_leaves_nothing_there_and_a_power_cut_is_cleared_up_after() {
        let pc = pc();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        fs::write(pc.work.joined(), "her story").unwrap();
        let stop = Stop::default();
        stop.stop();
        assert_eq!(pc.work.give("Emma", &stop).unwrap(), None);
        assert!(names(&pc.place).is_empty());

        // As if the power had gone while it was copied.
        let half = pc.place.join("Emma.mp4.part");
        fs::write(&half, "her st").unwrap();
        let theirs = pc.place.join("Other.mp4.part");
        fs::write(&theirs, "theirs").unwrap();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        assert_eq!(names(&pc.place), ["Other.mp4.part"]);
        assert!(pc.work.joined().exists());
        pc.work.clear().unwrap();
        assert!(!pc.work.folder.exists() && theirs.exists());
    }
}
