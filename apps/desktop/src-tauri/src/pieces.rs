//! What there is of a TV video that isn't finished yet, in a folder of its own in the box's cache. It is made
//! in pieces of a minute, each whole or not there at all, so whatever stops it costs one piece at most. It is
//! gone on with only for the very same story, and only by a Recherish that draws it just as the one that began it:
//! the Store may put a newer one here overnight, and half a night's work isn't thrown away for that. The pieces are
//! the same whether the story is told once or for about an hour.

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::ops::Range;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use boxes::{A_MINUTE, patiently, patiently_for, safely_there};
use recherish_indexer::Stop;
use serde::{Deserialize, Serialize};

use crate::diary;
use crate::resting::awake_time;

const FOLDER: &str = "filming";
const ASKED: &str = "asked.json";
const AS_PHOTOS: &str = "as-photos";
/// So many pictures are in a piece: a minute.
const EACH: u32 = 60 * 30;
/// No piece is shorter than this, if there is another to put it to. FFmpeg gives one or two pictures by themselves
/// another clock than more of them, and the next piece wouldn't follow evenly.
const LEAST: u32 = 10;
/// What a test wants in a piece instead.
const EACH_ASKED: &str = "RECHERISH_TEST_PIECE";
/// So long a video that isn't finished waits for its box to be opened again.
const KEPT: Duration = Duration::from_secs(30 * 24 * 60 * 60);
/// How often the page hears how long copying it still takes.
const TELL_EVERY: Duration = Duration::from_secs(3);

/// How often the story is told in a video.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Plays {
    Once,
    /// Round and round for about an hour.
    Hour,
}

/// What was asked for, and by whom.
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Asked {
    /// The same letters only for the same story.
    story: String,
    first: u32,
    pictures: u32,
    /// So many more for the rest between two rounds. None when it is told once.
    #[serde(default)]
    rest: u32,
    /// So many more the last one stands for, until the last note is over. None when it goes round and round.
    #[serde(default)]
    stands: u32,
    each: u32,
    /// What it is drawn and pressed with. Another Recherish may draw a little differently.
    drawn_by: Vec<String>,
    pub place: PathBuf,
    /// The copy being written there. Left behind by a power cut, it is ours to clear away.
    half: Option<PathBuf>,
}

impl Asked {
    /// `pictures` are the story's. After them come so many of a `rest`, or so many that the last one `stands` for.
    pub fn new(
        story: String,
        pictures: Range<u32>,
        rest: u32,
        stands: u32,
        place: PathBuf,
    ) -> Self {
        let test = std::env::var(EACH_ASKED).ok();
        let test = test.filter(|_| crate::window::testing());
        Self {
            story,
            first: pictures.start,
            pictures: pictures.end,
            rest,
            stands,
            each: test.and_then(|n| n.parse().ok()).unwrap_or(EACH).max(1),
            drawn_by: ours(),
            place,
            half: None,
        }
    }

    /// Whether the pieces there are can be gone on with for `other`, wherever it is to go and however often the
    /// story is told in it.
    fn fits(&self, other: &Self) -> bool {
        self.is_of(&other.story)
            && (self.first, self.pictures, self.each) == (other.first, other.pictures, other.each)
    }

    pub fn is_of(&self, story: &str) -> bool {
        self.story == story && self.drawn_by == ours()
    }

    pub fn plays(&self) -> Plays {
        if self.rest == 0 {
            Plays::Once
        } else {
            Plays::Hour
        }
    }

    /// Which pictures are in each piece. The story's are the same however often it is told; what comes after it is
    /// one more.
    pub fn pieces(&self) -> Vec<Range<u32>> {
        let begins = (self.first..self.pictures).step_by(self.each as usize);
        let mut begins: Vec<u32> = begins.collect();
        if begins.len() > 1 && begins.last().is_some_and(|b| self.pictures - b < LEAST) {
            begins.pop();
        }
        let end = self.pictures + self.rest + self.stands;
        if end > self.pictures {
            begins.push(self.pictures);
        }
        let ends = begins.iter().copied().skip(1).chain([end]);
        begins.iter().zip(ends).map(|(b, e)| *b..e).collect()
    }
}

static OURS: OnceLock<Vec<String>> = OnceLock::new();

/// Said once, before anything here is asked: what this Recherish draws and presses a video with (`filming.rs`).
pub fn drawn_by(what: Vec<String>) {
    let _ = OURS.set(what);
}

/// While developing nobody can say what it is. Then it is this very program: when it was built and how large it is, as
/// the disk says it.
fn ours() -> Vec<String> {
    OURS.get().cloned().unwrap_or_else(|| {
        let about = std::env::current_exe().and_then(fs::metadata);
        about.map_or_else(
            |_| Vec::new(),
            |about| {
                let when = about.modified().ok();
                let when = when.and_then(|w| w.duration_since(UNIX_EPOCH).ok());
                let when = when.unwrap_or_default().as_secs();
                vec![when.to_string(), about.len().to_string()]
            },
        )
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
        let text = patiently(|| fs::read(self.folder.join(ASKED))).ok()?;
        serde_json::from_slice(&text).ok()
    }

    /// Goes on with what there is, if it is of the same story; or else lets it go, and begins.
    pub fn begin(&self, asked: &Asked) -> io::Result<()> {
        // Joined already, it is one or the other: told once, or for about an hour.
        let ends = |asked: &Asked| (asked.rest, asked.stands);
        let was = self.asked().filter(|was| was.fits(asked));
        match was {
            Some(was) if ends(&was) == ends(asked) => {}
            Some(was) if !self.joined().exists() => {
                // The story's pieces are the same, but not what comes after it.
                let many = was.pieces().len().max(asked.pieces().len());
                self.drop_from(many - 1, many)?;
            }
            _ => {
                self.clear()?;
                fs::create_dir_all(&self.folder)?;
            }
        }
        self.tidy()?;
        self.write(asked)
    }

    /// Whether somebody may still want it finished.
    fn is_waited_for(&self) -> bool {
        let begun = fs::metadata(self.folder.join(ASKED)).and_then(|about| about.modified());
        // From a clock that has been put back since, it counts as new.
        let old = begun.map(|b| SystemTime::now().duration_since(b).unwrap_or_default() > KEPT);
        self.asked().is_some_and(|a| a.drawn_by == ours()) && old.is_ok_and(|old| !old)
    }

    fn write(&self, asked: &Asked) -> io::Result<()> {
        let new = self.folder.join("asked.json.new");
        let mut file = patiently(|| File::create(&new))?;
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

    /// Notes with them how many movies couldn't be played and are there as photos: the video may be finished another
    /// day.
    pub fn note_as_photos(media: &Path, movies: usize) -> io::Result<()> {
        if movies == 0 {
            return Ok(());
        }
        fs::write(media.join(AS_PHOTOS), movies.to_string())
    }

    /// How many that were, if any.
    pub fn as_photos(&self) -> Option<usize> {
        let noted = self.media().join(AS_PHOTOS);
        let noted = patiently(|| fs::read_to_string(&noted)).ok()?;
        noted.parse().ok()
    }

    /// Piece `n`. Only there when it is whole.
    pub fn piece(&self, n: usize) -> PathBuf {
        self.folder.join(format!("piece-{n:03}.ts"))
    }

    /// The pieces joined, with their sound. Only there when it is whole.
    pub fn joined(&self) -> PathBuf {
        self.folder.join("video.mp4")
    }

    /// Whether there is anything of the video itself to go on with.
    pub fn has_some(&self) -> bool {
        self.joined().exists() || self.piece(0).exists()
    }

    /// Lets go of a file that isn't needed any more, for its room. One that is held goes with the rest at the end: it
    /// must never cost a video that took an hour.
    pub fn done_with(&self, file: &Path) {
        if let Err(why) = remove(file) {
            eprintln!("a piece stays for now: {why}");
            diary::note("a piece of a video stays for now", [(&why).into()]);
        }
    }

    /// A file only needed while the pieces are joined, begun anew each time.
    pub fn fresh(&self, name: &str) -> io::Result<PathBuf> {
        let path = self.folder.join(name);
        remove(&path)?;
        Ok(path)
    }

    /// Makes one of those under another name, and gives it its own once `make` is through and all of it has
    /// truly reached the disk. A virus checker may still be reading it: it took minutes to make, so that is
    /// waited for.
    pub fn whole<E: From<io::Error>>(
        &self,
        to: &Path,
        stop: &Stop,
        make: impl FnOnce(&Path) -> Result<(), E>,
    ) -> Result<(), E> {
        let mut half = to.as_os_str().to_owned();
        half.push(".part");
        let half = PathBuf::from(half);
        remove(&half)?;
        let made = make(&half);
        if made.is_err() {
            // Perhaps it was what filled the disk.
            let _ = remove(&half);
        }
        made?;
        if half.is_file() {
            safely_there(&half, &|| stop.asked())?;
        }
        let named = patiently_for(A_MINUTE, &|| stop.asked(), || fs::rename(&half, to));
        Ok(named?)
    }

    /// The pieces from `n` on are to be made again.
    pub fn drop_from(&self, n: usize, of: usize) -> io::Result<()> {
        (n..of).try_for_each(|n| remove(&self.piece(n)))
    }

    /// Puts the finished video in the place it is for, under a name nothing there has. Perhaps another drive,
    /// so it is copied, and under another name until it is whole. When that takes long, `left` hears every now
    /// and then for about how many seconds more. Nothing if it was stopped.
    pub fn give(&self, name: &str, stop: &Stop, left: &dyn Fn(f64)) -> io::Result<Option<PathBuf>> {
        let mut asked = self.asked().ok_or(io::ErrorKind::NotFound)?;
        let to = free_name(&asked.place, name)?;
        let half = half_of(&to);
        let mut from = patiently(|| File::open(self.joined()))?;
        // Never over something of theirs, should there be one of that name.
        let mut copy = File::create_new(&half)?;
        asked.half = Some(half.clone());
        let done = self
            .write(&asked)
            .and_then(|()| copy_all(&mut from, &mut copy, stop, left))
            .and_then(|whole| {
                drop(copy);
                if !whole {
                    return Ok(None);
                }
                let named = patiently_for(A_MINUTE, &|| stop.asked(), || {
                    // Copying takes minutes. What has come there meanwhile under that name is theirs.
                    let to = if to.exists() {
                        free_name(&asked.place, name)?
                    } else {
                        to.clone()
                    };
                    fs::rename(&half, &to).map(|()| to)
                });
                match named {
                    Err(_) if stop.asked() => Ok(None),
                    named => named.map(Some),
                }
            });
        if !matches!(done, Ok(Some(_))) {
            let _ = patiently(|| fs::remove_file(&half));
        }
        done
    }
}

/// Lets go of unfinished videos nobody came back to: each takes a few hundred MB, and only opening its box would
/// ask about it or clear it away. `cache` holds a folder for every box. What a Recherish began that draws in another
/// way goes at once, as this one can't go on with it.
pub fn let_old_go(cache: &Path) {
    for box_ in fs::read_dir(cache).into_iter().flatten().flatten() {
        let work = Work::of(&box_.path());
        if work.folder.is_dir() && !work.is_waited_for() {
            // Tried again the next time.
            let _ = work.clear();
        }
    }
}

/// Whether all of it was copied, and has reached the drive. False when it was stopped.
fn copy_all(from: &mut File, to: &mut File, stop: &Stop, left: &dyn Fn(f64)) -> io::Result<bool> {
    let all = from.metadata()?.len();
    let mut bit = vec![0; 4 << 20];
    let mut done = 0;
    let begun = awake_time();
    let mut told = begun;
    loop {
        if stop.asked() {
            return Ok(false);
        }
        match from.read(&mut bit)? {
            0 => break,
            n => {
                to.write_all(&bit[..n])?;
                done += n as u64;
            }
        }
        let now = awake_time();
        if now.saturating_sub(told) > TELL_EVERY {
            told = now;
            left(still(all, done, now.saturating_sub(begun)));
        }
    }
    to.sync_all()?;
    Ok(true)
}

/// About how many seconds the rest of `all` bytes takes, when `done` of them took `spent`.
#[allow(clippy::cast_precision_loss)] // About.
fn still(all: u64, done: u64, spent: Duration) -> f64 {
    all.saturating_sub(done) as f64 * spent.as_secs_f64() / done.max(1) as f64
}

/// The name a video has while it is copied.
fn half_of(video: &Path) -> PathBuf {
    video.with_extension("mp4.part")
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

/// Whether a video called `name` can be put there, tried as `Work::give` does it. Asked before the first picture is
/// drawn: a place where nothing may be written is found out at once, and not when the night is over.
pub fn can_go_to(place: &Path, name: &str) -> io::Result<()> {
    let half = half_of(&free_name(place, name)?);
    drop(File::create_new(&half)?);
    patiently(|| fs::remove_file(&half))
}

/// "Emma.mp4", or "Emma 2.mp4" when there is one already, or half of one: that may still lie on a stick that was
/// pulled out while it was written to, and nobody knows any more whose it is.
fn free_name(place: &Path, name: &str) -> io::Result<PathBuf> {
    let more = (2..1000).map(|n| format!("{name} {n}.mp4"));
    std::iter::once(format!("{name}.mp4"))
        .chain(more)
        .map(|name| place.join(name))
        .find(|path| !path.exists() && !half_of(path).exists())
        .ok_or_else(|| io::ErrorKind::AlreadyExists.into())
}

#[cfg(test)]
mod tests {
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    use std::thread::JoinHandle;
    use std::time::Instant;

    use super::*;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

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
        Asked::new(story.into(), 0..4000, 0, 0, pc.place.clone())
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
    fn a_place_where_nothing_may_be_written_is_found_out_beforehand() {
        let pc = pc();
        can_go_to(&pc.place, "Emma").unwrap();
        fs::write(pc.place.join("Emma.mp4"), "the one before").unwrap();
        can_go_to(&pc.place, "Emma").unwrap();
        assert_eq!(names(&pc.place), ["Emma.mp4"], "it leaves nothing there");
        assert!(can_go_to(&pc.place.join("gone"), "Emma").is_err());

        // Everybody may look into it, and nobody may put anything there.
        let may = |what: &[&str]| {
            let done = Command::new("icacls")
                .arg(&pc.place)
                .args(what)
                .creation_flags(CREATE_NO_WINDOW)
                .output();
            assert!(done.unwrap().status.success());
        };
        may(&["/deny", "*S-1-1-0:(WD,AD)"]);
        let shut = can_go_to(&pc.place, "Emma");
        may(&["/reset"]);
        assert_eq!(shut.unwrap_err().kind(), io::ErrorKind::PermissionDenied);
    }

    #[test]
    fn a_piece_is_a_minute_and_the_last_one_what_is_left() {
        let pc = pc();
        assert_eq!(asked(&pc, "a").pieces(), [0..1800, 1800..3600, 3600..4000]);
        let pieces = |pictures, rest| {
            let asked = Asked::new("a".into(), pictures, rest, 0, pc.place.clone());
            asked.pieces()
        };
        assert_eq!(pieces(100..1900, 0), vec![100..1900; 1]);
        // A few pictures are no piece of their own.
        assert_eq!(pieces(0..3609, 0), [0..1800, 1800..3609]);
        assert_eq!(pieces(0..3610, 0), [0..1800, 1800..3600, 3600..3610]);
        assert_eq!(pieces(0..3, 0), vec![0..3; 1]);
        // The rest after the story is one more, and the others stay as they are.
        assert_eq!(pieces(0..3609, 210), [0..1800, 1800..3609, 3609..3819]);
    }

    #[test]
    fn told_once_or_for_an_hour_the_pieces_are_the_same_until_they_are_joined() {
        let pc = pc();
        let hour = Asked::new("a".into(), 0..4000, 210, 0, pc.place.clone());
        pc.work.begin(&hour).unwrap();
        assert_eq!(pc.work.asked().unwrap().plays(), Plays::Hour);
        assert!(!pc.work.has_some());
        fs::write(pc.work.piece(0), "a minute").unwrap();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        assert_eq!(pc.work.asked().unwrap().plays(), Plays::Once);
        assert!(pc.work.piece(0).exists() && pc.work.has_some());

        fs::write(pc.work.joined(), "her story").unwrap();
        pc.work.done_with(&pc.work.piece(0));
        assert!(pc.work.has_some());
        pc.work.begin(&asked(&pc, "a")).unwrap();
        assert!(pc.work.joined().exists());
        pc.work.begin(&hour).unwrap();
        assert!(!pc.work.joined().exists());
    }

    #[test]
    fn what_comes_after_the_story_is_made_anew_when_it_ends_in_another_way() {
        let pc = pc();
        // Told once, the last picture stands until the last note is over.
        let once = Asked::new("a".into(), 0..4000, 0, 120, pc.place.clone());
        assert_eq!(once.pieces()[2..], [3600..4000, 4000..4120]);
        assert_eq!(once.plays(), Plays::Once);
        pc.work.begin(&once).unwrap();
        for n in 0..4 {
            fs::write(pc.work.piece(n), "a minute").unwrap();
        }
        pc.work.begin(&once).unwrap();
        assert!(pc.work.piece(3).exists());
        let hour = Asked::new("a".into(), 0..4000, 210, 0, pc.place.clone());
        pc.work.begin(&hour).unwrap();
        assert!(pc.work.piece(2).exists());
        assert!(!pc.work.piece(3).exists());
    }

    #[test]
    fn how_long_the_copying_takes_comes_from_how_long_it_took() {
        let spent = Duration::from_secs(30);
        assert!((still(4000, 1000, spent) - 90.0).abs() < 1e-9);
        assert!(still(4000, 4000, spent).abs() < 1e-9);
        assert!(still(4000, 0, spent).is_finite());
    }

    #[test]
    fn it_is_known_another_day_that_a_movie_is_there_as_a_photo() {
        let pc = pc();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        fs::create_dir(pc.work.media()).unwrap();
        Work::note_as_photos(&pc.work.media(), 0).unwrap();
        assert_eq!(pc.work.as_photos(), None);
        assert!(names(&pc.work.media()).is_empty());
        Work::note_as_photos(&pc.work.media(), 2).unwrap();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        assert_eq!(pc.work.as_photos(), Some(2));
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
    fn what_was_drawn_in_another_way_is_not_gone_on_with() {
        let pc = pc();
        let mut other = asked(&pc, "a");
        other.drawn_by = vec!["another page".into()];
        pc.work.begin(&other).unwrap();
        fs::write(pc.work.piece(0), "a minute").unwrap();
        assert!(!pc.work.asked().unwrap().is_of("a"));
        pc.work.begin(&asked(&pc, "a")).unwrap();
        assert!(!pc.work.piece(0).exists());
    }

    #[test]
    fn what_a_recherish_before_1_0_noted_is_let_go() {
        let pc = pc();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        fs::write(pc.work.piece(0), "a minute").unwrap();
        let note = pc.work.folder.join(ASKED);
        let old = r#"{"story":"a","first":0,"pictures":4000,"each":1800,"made_by":[1,2],"place":"D:\\","half":null}"#;
        fs::write(note, old).unwrap();
        assert!(pc.work.asked().is_none() && !pc.work.is_waited_for());
        pc.work.begin(&asked(&pc, "a")).unwrap();
        assert!(!pc.work.piece(0).exists());
    }

    #[test]
    fn a_video_nobody_came_back_to_is_let_go_after_a_month() {
        let pc = pc();
        let cache = pc.temp.path().join("cache");
        let begun = |id: &str, days: u64, by_another: bool| {
            let work = Work::of(&cache.join(id));
            let mut asked = asked(&pc, "a");
            if by_another {
                asked.drawn_by = vec!["another page".into()];
            }
            work.begin(&asked).unwrap();
            fs::write(work.piece(0), "a minute").unwrap();
            let then = SystemTime::now() - Duration::from_secs(days * 24 * 60 * 60);
            let file = File::options().write(true).open(work.folder.join(ASKED));
            file.unwrap().set_modified(then).unwrap();
            work
        };
        let (new, old) = (begun("new", 29, false), begun("old", 31, false));
        let other = begun("other", 0, true);
        let small_copy = cache.join("old").join("photo-240.jpg");
        fs::write(&small_copy, "small").unwrap();

        let_old_go(&cache);
        assert!(new.piece(0).exists());
        assert!(!old.folder.exists() && !other.folder.exists());
        assert!(small_copy.exists());
        // Nothing there yet, as on the first day.
        let_old_go(&pc.temp.path().join("none"));
    }

    #[test]
    fn half_a_piece_never_has_the_name_of_a_whole_one() {
        let pc = pc();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        let piece = pc.work.piece(0);
        let cut_off = pc.work.whole(&piece, &Stop::default(), |half| {
            fs::write(half, "half a")?;
            Err(io::Error::other("the power went"))
        });
        assert!(cut_off.is_err() && !piece.exists());
        assert_eq!(names(&pc.work.folder), ["asked.json"]);
        // A power cut leaves half of it, and that is in nobody's way.
        fs::write(pc.work.folder.join("piece-000.ts.part"), "half a").unwrap();
        let made = pc
            .work
            .whole(&piece, &Stop::default(), |half| fs::write(half, "a minute"));
        made.unwrap();
        assert_eq!(fs::read(&piece).unwrap(), b"a minute");
        assert_eq!(names(&pc.work.folder), ["asked.json", "piece-000.ts"]);
    }

    #[test]
    fn a_piece_somebody_reads_already_is_whole_when_they_are_done() {
        use std::os::windows::fs::OpenOptionsExt;
        let pc = pc();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        let piece = pc.work.piece(0);
        let made = pc.work.whole(&piece, &Stop::default(), |half| {
            fs::write(half, "a minute")?;
            // Others may read it, but not write to it.
            let held = File::options().read(true).share_mode(1).open(half)?;
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(1500));
                drop(held);
            });
            Ok::<_, io::Error>(())
        });
        made.unwrap();
        assert_eq!(names(&pc.work.folder), ["asked.json", "piece-000.ts"]);
        // What isn't needed any more may stay for now, and costs nothing.
        let held = File::options().read(true).share_mode(1).open(&piece);
        pc.work.done_with(&piece);
        assert!(piece.exists());
        drop(held);
        pc.work.done_with(&piece);
        assert!(!piece.exists());
    }

    #[test]
    fn the_video_never_takes_the_place_of_another() {
        let pc = pc();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        fs::write(pc.work.joined(), "her story").unwrap();
        fs::write(pc.place.join("Emma.mp4"), "theirs").unwrap();
        let to = pc
            .work
            .give("Emma", &Stop::default(), &|_| ())
            .unwrap()
            .unwrap();
        assert_eq!(to, pc.place.join("Emma 2.mp4"));
        assert_eq!(fs::read(to).unwrap(), b"her story");
        assert_eq!(names(&pc.place), ["Emma 2.mp4", "Emma.mp4"]);
    }

    /// Holds `half` as a virus checker does that opens it as soon as it is there: nobody can rename it until
    /// `then` is through.
    fn read_by_another(half: PathBuf, then: impl FnOnce() + Send + 'static) -> JoinHandle<()> {
        use std::os::windows::fs::OpenOptionsExt;
        let (ready, begun) = std::sync::mpsc::channel();
        let reads = std::thread::spawn(move || {
            let mut how = File::options();
            // Others may read it and write to it.
            let how = how.read(true).share_mode(3);
            let _ = ready.send(());
            let late = Instant::now() + Duration::from_secs(20);
            let open = loop {
                match how.open(&half) {
                    Ok(open) => break open,
                    // Never for good: it may have been there and gone again unseen.
                    Err(why) => assert!(Instant::now() < late, "it was never there: {why}"),
                }
            };
            then();
            drop(open);
        });
        begun.recv().unwrap();
        reads
    }

    /// Enough of it that copying it takes a moment, and somebody can open it meanwhile.
    fn a_long_story(pc: &Pc) {
        pc.work.begin(&asked(pc, "a")).unwrap();
        fs::write(pc.work.joined(), vec![7; 48 << 20]).unwrap();
    }

    #[test]
    fn a_video_somebody_still_reads_is_given_its_name_when_they_are_done() {
        let pc = pc();
        a_long_story(&pc);
        // Longer than a moment.
        let reads = read_by_another(pc.place.join("Emma.mp4.part"), || {
            std::thread::sleep(Duration::from_millis(1500));
        });
        let to = pc.work.give("Emma", &Stop::default(), &|_| ());
        assert_eq!(to.unwrap(), Some(pc.place.join("Emma.mp4")));
        assert_eq!(names(&pc.place), ["Emma.mp4"]);
        reads.join().unwrap();
    }

    #[test]
    fn what_came_there_while_it_was_copied_stays_theirs() {
        let pc = pc();
        a_long_story(&pc);
        let theirs = pc.place.join("Emma.mp4");
        let comes = {
            let theirs = theirs.clone();
            read_by_another(pc.place.join("Emma.mp4.part"), move || {
                fs::write(theirs, "theirs").unwrap();
                std::thread::sleep(Duration::from_millis(500));
            })
        };
        let to = pc.work.give("Emma", &Stop::default(), &|_| ());
        comes.join().unwrap();
        assert_eq!(to.unwrap(), Some(pc.place.join("Emma 2.mp4")));
        assert_eq!(fs::read(theirs).unwrap(), b"theirs");
        assert_eq!(names(&pc.place), ["Emma 2.mp4", "Emma.mp4"]);
    }

    #[test]
    fn half_a_video_on_a_stick_that_was_pulled_out_is_in_nobodys_way() {
        let pc = pc();
        fs::write(pc.place.join("Emma.mp4.part"), "her st").unwrap();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        fs::write(pc.work.joined(), "her story").unwrap();
        let to = pc.work.give("Emma", &Stop::default(), &|_| ());
        assert_eq!(to.unwrap(), Some(pc.place.join("Emma 2.mp4")));
        assert_eq!(names(&pc.place), ["Emma 2.mp4", "Emma.mp4.part"]);
    }

    #[test]
    fn stopped_it_leaves_nothing_there_and_a_power_cut_is_cleared_up_after() {
        let pc = pc();
        pc.work.begin(&asked(&pc, "a")).unwrap();
        fs::write(pc.work.joined(), "her story").unwrap();
        let stop = Stop::default();
        stop.stop();
        assert_eq!(pc.work.give("Emma", &stop, &|_| ()).unwrap(), None);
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
