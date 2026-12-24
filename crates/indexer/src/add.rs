//! Adding what was found: each file is copied into the box untouched (Decided #10), given an id from
//! its content (so the same file twice is added once, G6), dated, and given small copies for the
//! table. A home movie's small copies are of a still from it.

use std::collections::{HashMap, HashSet};
use std::fmt;
use std::fs::File;
use std::io::{self, BufReader};
use std::num::NonZero;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use boxes::{A_WHILE, is_held, patiently_for};
use serde::Serialize;

use crate::claims::{Claims, Turn};
use crate::copy::{
    NotCopied, Part, Wait, asset_id, copy, fingerprint, sizes_in, sweep, takes_files, write_whole,
};
use crate::dates::{Clock, DateSource, Taken, camera_moment, said_moment, when};
use crate::gate::Gate;
use crate::kinds::{Kind, is_movie};
use crate::look::{Found, Incoming, LivePair, Pc, Stop, is_zip, live_pair};
use crate::movie::{MovieRecord, read_movie};
use crate::notes::Note;
use crate::pictures::{Open, Picture, open};
use crate::room::Disk;
use crate::source::open_source;
use crate::tells::{is_scan, is_screenshot};

/// How much memory open pictures may take between them.
pub(crate) const MEMORY: u64 = 1 << 30;
/// What a movie's still is taken to need.
const STILL_NEEDS: u64 = 64 * 1024 * 1024;

/// Where one box's files go.
#[derive(Clone, Debug)]
pub struct Places {
    /// The box's own `media/originals`.
    pub originals: PathBuf,
    /// The box's folder in the cache, for what can be made again (S2).
    pub cache: PathBuf,
}

/// The helper program (FFmpeg), for what this crate can't open itself.
pub trait Helper: Sync {
    /// A whole photo of a kind this crate can't read, upright. None if it isn't a photo at all: a
    /// movie named `.jpg` comes here too.
    fn photo(&self, file: &Path) -> Option<Picture>;
    /// Whether it is worth copying a movie to show it to the helper. `record` is what an MP4 or a
    /// QuickTime movie says about itself; other kinds have none that this crate can read.
    fn opens(&self, record: Option<&MovieRecord>) -> bool;
    /// A movie looked through, with a still taken at [`crate::still_moment`]. None if it won't open or
    /// never shows a picture: then it isn't added, so that no print is ever blank.
    fn movie(&self, movie: &Path, record: Option<&MovieRecord>) -> Option<Seen>;
}

/// What the helper saw of a movie.
pub struct Seen {
    /// Upright, and the shape it is meant to have.
    pub still: Picture,
    /// How long it is, if that is better known than from its own record.
    pub duration_sec: Option<f64>,
    /// When it says it was filmed, word for word.
    pub filmed_at: Option<String>,
}

/// No helper yet: movies, and photos this crate can't open, wait.
pub struct NoHelper;

impl Helper for NoHelper {
    fn photo(&self, _: &Path) -> Option<Picture> {
        None
    }
    fn opens(&self, _: Option<&MovieRecord>) -> bool {
        false
    }
    fn movie(&self, _: &Path, _: Option<&MovieRecord>) -> Option<Seen> {
        None
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum AssetType {
    Image,
    Video,
}

/// A photo or movie as `project.json` keeps it: `Asset` in the schema package.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Asset {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: AssetType,
    pub path: String,
    pub original_name: String,
    pub width: u32,
    pub height: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration_sec: Option<f64>,
    #[serde(flatten)]
    pub taken: Taken,
    /// None for a movie: only photos are looked at.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub look: Option<Look>,
    pub content_hash: String,
}

/// What was found by looking at a photo: `Look` in the schema package.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Look {
    /// Only ever compared with photos taken near it.
    pub sharp: u32,
    /// None when it is too plain to be known by.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mark: Option<String>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub screenshot: bool,
}

/// What a file's place on the PC says about it: `Came` in bundles.ts. It is for the page to work with while
/// photos are added, and is never kept in the box or written down anywhere: a folder's name is private.
#[derive(Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CameFrom {
    /// The name of the folder it was directly in. A zip counts as one, without its ending.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub folder: Option<String>,
    /// Which folder that was, as two can have the same name: a number good for this one import only.
    pub folder_number: usize,
    /// The year the file itself was made: of the scan, if a scanner made it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_year: Option<i32>,
}

/// Printed, it never gives the folder's name away.
impl fmt::Debug for CameFrom {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.write_str("CameFrom(..)")
    }
}

/// Why a file was turned away.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Why {
    /// Empty, cut off, or not a photo or movie at all.
    Damaged,
    /// Windows couldn't read it: another program holds it, it is gone, or its download failed. Or another
    /// program didn't let go of its copy in the box, or took that away.
    Unreadable,
    /// Larger than any real photo.
    TooLarge,
    /// A kind that needs the helper, which isn't there or couldn't open it.
    NotYet,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TurnedAway {
    pub path: PathBuf,
    pub kind: Kind,
    pub why: Why,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Ended {
    /// Every file was dealt with.
    Finished,
    /// It was asked to stop.
    Stopped,
    DiskFull,
    /// The box or the cache can't be written to: a stick pulled out, say.
    CantWrite,
}

/// What came of it. However it ended, everything in `assets` is whole. The page takes it as `Added` in
/// fromPC.ts.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    /// In the order they were found.
    pub assets: Vec<Asset>,
    /// Where each of them came from, in the same order.
    pub came: Vec<CameFrom>,
    /// Files that look like photos but can't be opened yet, or are damaged.
    pub not_yet: usize,
    /// Movies that can't be played yet.
    pub movies_not_yet: usize,
    /// Photos and movies already in the box.
    pub duplicates: usize,
    pub ended: Ended,
    /// The Live Photos among them.
    #[serde(skip)]
    pub live: Vec<LivePair>,
    /// Each file opened and turned away, and why. (Those `look` sorted out by name aren't here.)
    #[serde(skip)]
    pub turned_away: Vec<TurnedAway>,
}

/// One file dealt with. They come from several threads, in the order they are finished.
#[derive(Clone, Copy, Debug)]
pub struct Progress<'a> {
    pub done: usize,
    pub total: usize,
    pub step: Step<'a>,
}

#[derive(Clone, Copy, Debug)]
pub enum Step<'a> {
    /// It is in the box, and its small copies are in the cache.
    Added {
        asset: &'a Asset,
        /// The app shows its working copy (`working_name`), not the original.
        working_copy: bool,
    },
    Duplicate(&'a Path),
    TurnedAway(&'a TurnedAway),
    /// A Live Photo's movie, when those are left out.
    LiveMovie(&'a LivePair),
    /// It was in the bin in Google Photos, and comes with a download all the same.
    ThrownAway(&'a Path),
}

/// Everything adding needs to know. [`Adding::new`] gives what the app uses.
pub struct Adding<'a> {
    pub places: &'a Places,
    /// The `contentHash` of everything in the box already.
    pub known: &'a HashSet<String>,
    pub helper: &'a dyn Helper,
    pub disk: &'a dyn Disk,
    pub clock: Clock,
    /// How many files are worked on at once.
    pub threads: usize,
    /// How long another program may hold a file that was just written. After that its photo is left out.
    pub patience: Duration,
    /// How much memory open pictures may take between them, in bytes.
    pub memory: u64,
    /// Leave out the little movie of a Live Photo. Off, as today, until 2.4.
    pub leave_out_live_movies: bool,
}

struct Added {
    asset: Asset,
    working_copy: bool,
}

/// Why a file isn't added.
enum NotAdded {
    Duplicate,
    Away(Why),
    LiveMovie(LivePair),
    ThrownAway,
    Stopped,
    CantWrite(io::Error),
}

impl From<Why> for NotAdded {
    fn from(why: Why) -> Self {
        NotAdded::Away(why)
    }
}

impl From<NotCopied> for NotAdded {
    fn from(not: NotCopied) -> Self {
        match not {
            NotCopied::Reading => NotAdded::Away(Why::Unreadable),
            NotCopied::Writing(e) => NotAdded::CantWrite(e),
            NotCopied::Stopped => NotAdded::Stopped,
        }
    }
}

struct Run<'a> {
    stop: &'a Stop,
    claims: Claims,
    gate: Gate,
    next: AtomicUsize,
    tally: Mutex<Tally>,
}

#[derive(Default)]
struct Tally {
    done: usize,
    duplicates: usize,
    assets: Vec<(usize, Asset)>,
    away: Vec<(usize, TurnedAway)>,
    live: Vec<(usize, LivePair)>,
    failed: Option<Ended>,
}

impl Run<'_> {
    fn tally(&self) -> MutexGuard<'_, Tally> {
        self.tally.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn over(&self) -> bool {
        self.stop.asked() || self.tally().failed.is_some()
    }
}

impl<'a> Adding<'a> {
    pub fn new(places: &'a Places, known: &'a HashSet<String>) -> Self {
        let cores = std::thread::available_parallelism().map_or(4, NonZero::get);
        Adding {
            places,
            known,
            helper: &NoHelper,
            disk: &Pc,
            clock: Clock::here(),
            // One is left for the table, so prints can be moved while more land.
            threads: cores.saturating_sub(1).max(1),
            patience: A_WHILE,
            memory: MEMORY,
            leave_out_live_movies: false,
        }
    }

    /// Adds everything found, telling `tell` about each file as it is done. It returns when all are
    /// done, or soon after `stop` is asked for. One damaged file never stops the rest.
    pub fn add(
        &self,
        found: &Found,
        stop: &Stop,
        tell: &(dyn Fn(Progress) + Sync),
    ) -> ImportResult {
        let files = &found.files;
        let run = Run {
            stop,
            claims: Claims::new(
                self.known,
                sizes_in(&self.places.originals),
                files.iter().map(|f| f.bytes),
            ),
            gate: Gate::new(self.memory),
            next: AtomicUsize::new(0),
            tally: Mutex::default(),
        };
        let folders = [&self.places.originals, &self.places.cache];
        match folders.iter().try_for_each(std::fs::create_dir_all) {
            Ok(()) => {
                folders.into_iter().for_each(|f| sweep(f));
                std::thread::scope(|s| {
                    for _ in 0..self.threads.clamp(1, files.len().max(1)) {
                        s.spawn(|| self.work(files, &run, tell));
                    }
                });
            }
            Err(e) => run.tally().failed = Some(ended_by(&e)),
        }

        let mut tally = run
            .tally
            .into_inner()
            .unwrap_or_else(PoisonError::into_inner);
        tally.assets.sort_by_key(|(place, _)| *place);
        tally.away.sort_by_key(|(place, _)| *place);
        tally.live.sort_by_key(|(place, _)| *place);
        let mut folders = HashMap::new();
        let came = tally.assets.iter().map(|(place, asset)| {
            let file = &files[*place];
            let next = folders.len();
            let number = *folders.entry(file.path.parent()).or_insert(next);
            self.came_from(file, asset, number)
        });
        let came = came.collect();
        let away = |kind| tally.away.iter().filter(|(_, a)| a.kind == kind).count();
        ImportResult {
            not_yet: found.not_yet + away(Kind::Photo),
            movies_not_yet: found.movies_not_yet + away(Kind::Movie),
            duplicates: tally.duplicates,
            ended: tally.failed.unwrap_or(if tally.done < files.len() {
                Ended::Stopped
            } else {
                Ended::Finished
            }),
            came,
            assets: tally.assets.into_iter().map(|(_, a)| a).collect(),
            live: tally.live.into_iter().map(|(_, l)| l).collect(),
            turned_away: tally.away.into_iter().map(|(_, a)| a).collect(),
        }
    }

    /// Takes the files one after another, in order (`Claims` counts on that), until none are left.
    fn work(&self, files: &[Incoming], run: &Run, tell: &(dyn Fn(Progress) + Sync)) {
        while !run.over() {
            let place = run.next.fetch_add(1, Relaxed);
            let Some(file) = files.get(place) else {
                return;
            };
            // Taken before anything can go wrong with this file, as later ones may wait for it.
            let turn = run.claims.turn(place, file.bytes);
            // A decoder that panics on a strange file costs that file and nothing else.
            let added = catch_unwind(AssertUnwindSafe(|| {
                let note = file.note.as_ref().and_then(Note::read);
                match file.kind {
                    _ if note.is_some_and(|n| n.trashed) => Err(NotAdded::ThrownAway),
                    Kind::Photo => self.photo(turn, file, note, run),
                    Kind::Movie => self.movie(turn, file, note, run),
                }
            }))
            .unwrap_or(Err(NotAdded::Away(Why::Damaged)))
            .map_err(|not| self.whose_fault(not, run));
            // Each is counted before it is told, and told without holding anyone else up.
            let count = |what: &dyn Fn(&mut Tally)| {
                let mut tally = run.tally();
                what(&mut tally);
                tally.done += 1;
                tally.done
            };
            let say = |done, step| {
                tell(Progress {
                    done,
                    total: files.len(),
                    step,
                });
            };
            match added {
                Ok(Added {
                    asset,
                    working_copy,
                }) => {
                    let done = count(&|t| t.assets.push((place, asset.clone())));
                    let asset = &asset;
                    say(
                        done,
                        Step::Added {
                            asset,
                            working_copy,
                        },
                    );
                }
                Err(NotAdded::Duplicate) => {
                    let done = count(&|t| t.duplicates += 1);
                    say(done, Step::Duplicate(&file.path));
                }
                Err(NotAdded::Away(why)) => {
                    let away = TurnedAway {
                        path: file.path.clone(),
                        kind: file.kind,
                        why,
                    };
                    let done = count(&|t| t.away.push((place, away.clone())));
                    say(done, Step::TurnedAway(&away));
                }
                Err(NotAdded::LiveMovie(pair)) => {
                    let done = count(&|t| t.live.push((place, pair.clone())));
                    say(done, Step::LiveMovie(&pair));
                }
                Err(NotAdded::ThrownAway) => {
                    let done = count(&|_| {});
                    say(done, Step::ThrownAway(&file.path));
                }
                Err(NotAdded::Stopped) => {}
                Err(NotAdded::CantWrite(e)) => {
                    run.tally().failed.get_or_insert(ended_by(&e));
                }
            }
        }
    }

    /// A virus checker may hold a new file for good, or take it away. That is about this one photo as long as others
    /// can still be put there, and then the rest go on.
    fn whose_fault(&self, not: NotAdded, run: &Run) -> NotAdded {
        match not {
            NotAdded::CantWrite(e) if is_held(&e) || e.kind() == io::ErrorKind::NotFound => {
                let stopped = || run.over();
                let wait = self.wait(&stopped);
                let folders = [&self.places.originals, &self.places.cache];
                let others_can =
                    !stopped() && folders.iter().all(|f| takes_files(f, self.disk, &wait));
                if stopped() {
                    NotAdded::Stopped
                } else if others_can {
                    NotAdded::Away(Why::Unreadable)
                } else {
                    NotAdded::CantWrite(e)
                }
            }
            not => not,
        }
    }

    fn wait<'w>(&self, stopped: &'w dyn Fn() -> bool) -> Wait<'w> {
        Wait {
            long: self.patience,
            stopped,
        }
    }

    fn photo(
        &self,
        turn: Turn,
        file: &Incoming,
        note: Option<Note>,
        run: &Run,
    ) -> Result<Added, NotAdded> {
        let copied = self.copy_in(turn, file, run)?;
        let open = open(copied.1.path(), &run.gate, self.helper)?;
        let written = open.written.as_ref();
        let camera = written
            .and_then(|w| w.when.as_deref())
            .and_then(|text| camera_moment(text, &self.clock));
        let scanned = written.is_some_and(is_scan);
        let taken = when(
            camera,
            scanned,
            &file.name,
            file.modified,
            note,
            &self.clock,
        );
        let screenshot = is_screenshot(&file.name, open.size(), written);
        self.finish(file, copied, open, taken, None, Some(screenshot), run)
    }

    fn movie(
        &self,
        turn: Turn,
        file: &Incoming,
        note: Option<Note>,
        run: &Run,
    ) -> Result<Added, NotAdded> {
        let place = turn.place;
        // One in a zip can only be read from its start, so it is copied in before it is asked.
        let (record, copied) = if file.inside.is_some() {
            let copied = self.copy_in(turn, file, run)?;
            (self.record(copied.1.path(), file, place, run)?, copied)
        } else {
            let record = self.record(&file.path, file, place, run)?;
            (record, self.copy_in(turn, file, run)?)
        };
        // Then the proof: it opens, and shows a picture.
        let room = run.gate.enter(STILL_NEEDS);
        let seen = self.helper.movie(copied.1.path(), record.as_ref());
        let seen = seen.ok_or(Why::NotYet)?;
        let said = record.as_ref().and_then(|r| r.duration_sec);
        let seconds = seen.duration_sec.or(said).filter(|s| *s > 0.0);
        let seconds = (seconds.ok_or(Why::NotYet)? * 1000.0).round() / 1000.0;
        let filmed_at = match &record {
            Some(record) => record.filmed_at,
            None => seen.filmed_at.and_then(|t| said_moment(&t, &self.clock)),
        };
        let open = Open::upright(seen.still, room)?;
        let taken = when(
            filmed_at,
            false,
            &file.name,
            file.modified,
            note,
            &self.clock,
        );
        self.finish(file, copied, open, taken, Some(seconds), None, run)
    }

    /// What a movie says about itself, if it is a kind that says so at the front door; and whether that
    /// is reason enough not to add it.
    fn record(
        &self,
        movie: &Path,
        file: &Incoming,
        place: usize,
        run: &Run,
    ) -> Result<Option<MovieRecord>, NotAdded> {
        let source = open_source(movie).map_err(|_| Why::Unreadable)?;
        let record = read_movie(BufReader::new(source), file.bytes, &self.clock);
        let record = record.map_err(|_| Why::Unreadable)?;
        if let Some(pair) = record.as_ref().and_then(|r| live_pair(file, r)) {
            if self.leave_out_live_movies {
                return Err(NotAdded::LiveMovie(pair));
            }
            run.tally().live.push((place, pair));
        }
        if self.helper.opens(record.as_ref()) {
            Ok(record)
        } else {
            Err(Why::NotYet.into())
        }
    }

    /// Copies a file in under a passing name, unless the box has it already. It is read only once,
    /// but for one that may well be there: that is looked at before it is copied, so dropping the
    /// same folder again writes nothing.
    fn copy_in(&self, turn: Turn, file: &Incoming, run: &Run) -> Result<(String, Part), NotAdded> {
        let pieces = file.pieces();
        let over = || run.over();
        let part = Part::in_folder(&self.places.originals);
        let copied = || copy(&pieces, &part, self.disk, &over);
        let (hash, is_new) = if turn.may_be_known() {
            let hash = fingerprint(&pieces, &over)?;
            let is_new = turn.claim(&hash);
            if is_new && copied()? != hash {
                // It is being written to at this moment.
                return Err(Why::Unreadable.into());
            }
            (hash, is_new)
        } else {
            let hash = copied()?;
            let is_new = turn.claim(&hash);
            (hash, is_new)
        };
        if !is_new {
            return Err(NotAdded::Duplicate);
        }
        // It is opened next, here or by the helper, and may be held just now.
        match patiently_for(self.patience, &over, || File::open(part.path())) {
            Ok(_) => Ok((hash, part)),
            Err(_) if over() => Err(NotAdded::Stopped),
            Err(_) => Err(Why::Unreadable.into()),
        }
    }

    /// Writes the small copies, and only then gives the original its name: a photo in the box is
    /// always whole. `screenshot` is none for a movie, which isn't looked at.
    #[allow(clippy::too_many_arguments)] // Each is something found out about the file.
    fn finish(
        &self,
        file: &Incoming,
        (hash, part): (String, Part),
        open: Open,
        taken: Taken,
        duration_sec: Option<f64>,
        screenshot: Option<bool>,
        run: &Run,
    ) -> Result<Added, NotAdded> {
        let id = asset_id(&hash);
        let working_copy = open.needs_working;
        let copies = open.copies(&id, screenshot.is_some())?;
        let stopped = || run.over();
        let wait = self.wait(&stopped);
        let mut made = Made(Vec::new());
        for (name, bytes) in &copies.files {
            let path = self.places.cache.join(name);
            write_whole(bytes, &path, self.disk, &wait).map_err(NotAdded::CantWrite)?;
            made.0.push(path);
        }
        let name = format!("{id}.{}", file.ending);
        part.keep(&self.places.originals.join(&name), &wait)
            .map_err(NotAdded::CantWrite)?;
        made.0.clear();
        Ok(Added {
            asset: Asset {
                id,
                kind: match file.kind {
                    Kind::Photo => AssetType::Image,
                    Kind::Movie => AssetType::Video,
                },
                path: format!("media/originals/{name}"),
                original_name: file.name.clone(),
                width: copies.width,
                height: copies.height,
                duration_sec,
                taken,
                look: copies
                    .likeness
                    .zip(screenshot)
                    .map(|(seen, screenshot)| Look {
                        sharp: seen.sharp,
                        mark: seen.mark,
                        screenshot,
                    }),
                content_hash: hash,
            },
            working_copy,
        })
    }

    fn came_from(&self, file: &Incoming, asset: &Asset, folder_number: usize) -> CameFrom {
        let folder = file.path.parent();
        // At the front of a zip, the zip itself is the folder.
        let of_zip = |f: &&Path| file.inside.is_some() && is_zip(f);
        let name = match folder.filter(of_zip) {
            Some(zip) => zip.file_stem(),
            None => folder.and_then(Path::file_name),
        };
        let own = || Clock::file_date(file.modified).map(|at| self.clock.written(at));
        let made = match &asset.taken {
            taken if taken.date_source == DateSource::FileDate => taken.captured_at.clone(),
            _ => own(),
        };
        CameFrom {
            folder: name.map(|n| n.to_string_lossy().into_owned()),
            folder_number,
            file_year: made.and_then(|day| day.get(..4)?.parse().ok()),
        }
    }
}

/// Makes the small copies of a photo or movie in the box again, when they are gone (S2). `name` is
/// its file in `originals`, and its small copies are named after it.
pub fn copies_again(
    places: &Places,
    name: &str,
    helper: &dyn Helper,
    disk: &dyn Disk,
) -> io::Result<()> {
    let cant = |why: Why| io::Error::other(format!("{name}: {why:?}"));
    let path = places.originals.join(name);
    let id = path.file_stem().unwrap_or_default().to_string_lossy();
    let ending = path.extension().unwrap_or_default().to_string_lossy();
    let gate = Gate::new(MEMORY);
    let open = if is_movie(&ending) {
        let seen = helper.movie(&path, None).ok_or_else(|| cant(Why::NotYet))?;
        Open::upright(seen.still, gate.enter(STILL_NEEDS))
    } else {
        open(&path, &gate, helper)
    };
    let copies = open.and_then(|o| o.copies(&id, false)).map_err(cant)?;
    std::fs::create_dir_all(&places.cache)?;
    let wait = Wait {
        long: A_WHILE,
        stopped: &|| false,
    };
    for (name, bytes) in &copies.files {
        write_whole(bytes, &places.cache.join(name), disk, &wait)?;
    }
    Ok(())
}

/// Small copies whose photo isn't in the box yet. Dropped before it is, they go too.
struct Made(Vec<PathBuf>);

impl Drop for Made {
    fn drop(&mut self) {
        for path in &self.0 {
            let _ = std::fs::remove_file(path);
        }
    }
}

fn ended_by(error: &io::Error) -> Ended {
    match error.kind() {
        io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded => Ended::DiskFull,
        _ => Ended::CantWrite,
    }
}
