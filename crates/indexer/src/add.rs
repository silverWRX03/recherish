//! Adding what was found: each file is read where it lies (Decided #62), given an id from its content (so
//! the same file twice is added once, G6), dated, and given small copies for the table. A home movie's
//! small copies are of a still from it. Only if that is wanted is it copied into the box as well,
//! untouched (Decided #10).

use std::collections::{HashMap, HashSet};
use std::fmt;
use std::fs::File;
use std::io::{self, BufReader, Write};
use std::num::NonZero;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use boxes::{A_WHILE, Lies, Piece, is_held, open_source, patiently_for};
use serde::Serialize;

use crate::claims::{Claims, Turn};
use crate::copy::{
    NotCopied, Part, Wait, asset_id, copy, fingerprint, read_whole, sizes_in, sweep, takes_files,
    write_whole,
};
use crate::dates::{Clock, DateSource, Taken, camera_moment, said_moment, when};
use crate::gate::Gate;
use crate::kinds::{Kind, is_movie};
use crate::look::{Found, Incoming, LivePair, Pc, Stop, live_pair};
use crate::movie::{MovieRecord, read_movie};
use crate::not_opened::{NotOpened, Why, folder_of};
use crate::notes::Note;
use crate::pictures::{Open, Picture, Sizes, open, open_read};
use crate::room::Disk;
use crate::source::Source;
use crate::tells::{is_scan, is_screenshot};
use crate::turns::Turns;

/// How much memory open pictures may take between them.
pub(crate) const MEMORY: u64 = 1 << 30;
/// What a movie's still is taken to need.
const STILL_NEEDS: u64 = 64 * 1024 * 1024;
/// A photo up to this size is read once, into memory. Few are larger, and those are read again to be opened.
const HELD: u64 = 64 * 1024 * 1024;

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
    /// A movie looked through, with a still taken at [`crate::still_moment`]. One that won't open, never shows
    /// a picture or never comes to an end isn't added, so that no print is ever blank. It may take minutes.
    fn movie(&self, movie: &Path, record: Option<&MovieRecord>) -> Result<Seen, Why>;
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
    fn movie(&self, _: &Path, _: Option<&MovieRecord>) -> Result<Seen, Why> {
        Err(Why::WontOpen)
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
    /// Everything that couldn't be opened, by name: whole downloads and folders first, as the most is in those, and
    /// then what was tried, before what nobody could have opened.
    pub not_opened: Vec<NotOpened>,
    /// Photos and movies already in the box.
    pub duplicates: usize,
    pub ended: Ended,
    /// The Live Photos among them.
    #[serde(skip)]
    pub live: Vec<LivePair>,
    /// Each file opened and turned away, and why. (Those `look` sorted out by name aren't here.)
    #[serde(skip)]
    pub turned_away: Vec<TurnedAway>,
    /// Where each of them lies, and each of the duplicates, for `Library::remember`. It goes nowhere else: a path is
    /// private. Those that were copied in from a folder that is cleared away aren't here.
    #[serde(skip)]
    pub lies: Vec<Lies>,
    /// The duplicates in such a folder. If one of them can't be had anywhere else, it has to be copied in as well.
    #[serde(skip)]
    pub passing: Vec<Lies>,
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
    /// It can be used, and its small copies are in the cache.
    Added {
        asset: &'a Asset,
        /// The app will show a working copy (`working_name`), not the original. It is made when it is wanted.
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
    /// The `contentHash` of everything that was added already.
    pub known: &'a HashSet<String>,
    /// How large those are that aren't in the box itself. Only to save work: others of that size may be the same.
    pub known_sizes: HashSet<u64>,
    /// Copy everything into the box too, whole: for what is on a stick, or for who wants it so. Otherwise only what
    /// would be gone before long is written there.
    pub copy_in: bool,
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
    lies: Lies,
}

/// A file that was read to its end, and isn't there already.
struct Held {
    lies: Lies,
    /// A copy of it under a passing name: on its way into the box, or only for as long as it is looked at.
    part: Option<Part>,
    /// All of it, if it isn't large.
    bytes: Option<Vec<u8>>,
}

impl Held {
    /// A file with all of it in.
    fn path<'h>(&'h self, file: &'h Incoming) -> &'h Path {
        self.part.as_ref().map_or(&file.path, Part::path)
    }
}

/// Why a file isn't added.
enum NotAdded {
    Duplicate(Lies),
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
    turns: Turns,
    /// Something is written in each of these.
    folders: Vec<&'a PathBuf>,
    tally: Mutex<Tally>,
}

#[derive(Default)]
struct Tally {
    done: usize,
    duplicates: usize,
    assets: Vec<(usize, Asset)>,
    away: Vec<(usize, TurnedAway)>,
    lies: Vec<(usize, Lies)>,
    passing: Vec<(usize, Lies)>,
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

/// How many files the app works on at once. One core is left for the table, so prints can be moved while more land.
pub(crate) fn at_once() -> usize {
    let cores = std::thread::available_parallelism().map_or(4, NonZero::get);
    cores.saturating_sub(1).max(1)
}

impl<'a> Adding<'a> {
    pub fn new(places: &'a Places, known: &'a HashSet<String>) -> Self {
        Adding {
            places,
            known,
            known_sizes: HashSet::new(),
            copy_in: false,
            helper: &NoHelper,
            disk: &Pc,
            clock: Clock::here(),
            threads: at_once(),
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
        let threads = self.threads.clamp(1, files.len().max(1));
        let run = Run {
            stop,
            claims: Claims::new(
                self.known,
                &sizes_in(&self.places.originals) | &self.known_sizes,
                files.iter().map(|f| f.bytes),
            ),
            gate: Gate::new(self.memory),
            turns: Turns::new(files.iter().map(|f| f.kind), threads),
            folders: self.written_to(files),
            tally: Mutex::default(),
        };
        match run.folders.iter().try_for_each(std::fs::create_dir_all) {
            Ok(()) => {
                run.folders.iter().for_each(|f| sweep(f));
                std::thread::scope(|s| {
                    for _ in 0..run.turns.threads {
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
        tally.lies.sort_by_key(|(place, _)| *place);
        tally.passing.sort_by_key(|(place, _)| *place);
        let mut folders = HashMap::new();
        let came = tally.assets.iter().map(|(place, asset)| {
            let file = &files[*place];
            let next = folders.len();
            let number = *folders.entry(file.path.parent()).or_insert(next);
            self.came_from(file, asset, number)
        });
        let came = came.collect();
        let tried = tally.away.iter().map(|(place, a)| {
            let file = &files[*place];
            NotOpened::file(&file.path, file.inside.is_some(), a.why)
        });
        let known = found.not_opened.iter().cloned();
        let (first, last): (Vec<_>, Vec<_>) = known.partition(|n| n.why.is_of_many());
        ImportResult {
            not_opened: first.into_iter().chain(tried).chain(last).collect(),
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
            lies: tally.lies.into_iter().map(|(_, l)| l).collect(),
            passing: tally.passing.into_iter().map(|(_, l)| l).collect(),
        }
    }

    /// Whether a file is copied into the box as well.
    fn copies_in(&self, file: &Incoming) -> bool {
        self.copy_in || file.passing
    }

    /// The folders something is written in.
    fn written_to(&self, files: &[Incoming]) -> Vec<&'a PathBuf> {
        let Places { originals, cache } = self.places;
        let any = self.copy_in || files.iter().any(|f| f.passing);
        let originals = any.then_some(originals);
        originals.into_iter().chain([cache]).collect()
    }

    /// Takes the files one after another, as [`Turns`] deals them out, until none are left.
    fn work(&self, files: &[Incoming], run: &Run, tell: &(dyn Fn(Progress) + Sync)) {
        while !run.over() {
            let Some(place) = run.turns.next() else {
                return;
            };
            let file = &files[place];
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
            run.turns.done(file.kind);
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
                    lies,
                }) => {
                    let done = count(&|t| {
                        t.assets.push((place, asset.clone()));
                        if !file.passing {
                            t.lies.push((place, lies.clone()));
                        }
                    });
                    let asset = &asset;
                    say(
                        done,
                        Step::Added {
                            asset,
                            working_copy,
                        },
                    );
                }
                Err(NotAdded::Duplicate(lies)) => {
                    let done = count(&|t| {
                        t.duplicates += 1;
                        let lie = match file.passing {
                            true => &mut t.passing,
                            false => &mut t.lies,
                        };
                        lie.push((place, lies.clone()));
                    });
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
                let all_take = |folders: &[&PathBuf]| {
                    let mut folders = folders.iter();
                    folders.all(|f| takes_files(f, self.disk, &wait))
                };
                let others_can = !stopped() && all_take(&run.folders);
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
        let mut held = self.hold(turn, file, run)?;
        let open = self.open(&mut held, file, run)?;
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
        self.finish(file, held, open, taken, None, Some(screenshot), run)
    }

    fn movie(
        &self,
        turn: Turn,
        file: &Incoming,
        note: Option<Note>,
        run: &Run,
    ) -> Result<Added, NotAdded> {
        let place = turn.place;
        // One in a zip can only be read from its start, so it is copied before it is asked.
        let (record, held) = if file.inside.is_some() {
            let held = self.hold(turn, file, run)?;
            (self.record(held.path(file), file, place, run)?, held)
        } else {
            let record = self.record(&file.path, file, place, run)?;
            (record, self.hold(turn, file, run)?)
        };
        // Then the proof: it opens, and shows a picture. That may take minutes, and a photo that needs a lot of room
        // must not have to wait for it, so it takes none until then.
        let seen = match self.helper.movie(held.path(file), record.as_ref()) {
            Ok(seen) => seen,
            Err(_) if run.over() => return Err(NotAdded::Stopped),
            Err(why) => return Err(why.into()),
        };
        let room = run.gate.enter(STILL_NEEDS);
        let said = record.as_ref().and_then(|r| r.duration_sec);
        let seconds = seen.duration_sec.or(said).filter(|s| *s > 0.0);
        let seconds = (seconds.ok_or(Why::WontOpen)? * 1000.0).round() / 1000.0;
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
        self.finish(file, held, open, taken, Some(seconds), None, run)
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
            Err(Why::WontOpen.into())
        }
    }

    /// Reads a file to its end, unless it was added already, and makes a copy of it if one is needed: for the box, or
    /// because it lies in a zip or in pieces, and has to be looked at as one file.
    fn hold(&self, turn: Turn, file: &Incoming, run: &Run) -> Result<Held, NotAdded> {
        let pieces = file.pieces();
        let over = || run.over();
        // Asked before it is read: should it be changed meanwhile, it isn't taken for the same one later.
        let lies = pieces.iter().map(Source::piece).collect::<Result<_, _>>();
        let lies: Vec<Piece> = lies.map_err(|_| Why::Unreadable)?;
        let long = match file.inside {
            Some(_) => file.bytes,
            None => lies.iter().map(|piece| piece.stamp.bytes).sum(),
        };
        let lies = |hash: String, bytes| Lies {
            hash,
            bytes,
            pieces: lies,
        };
        let copies_in = self.copies_in(file);
        if file.kind == Kind::Photo && !copies_in && file.bytes <= HELD {
            let (bytes, hash) = read_whole(&pieces, file.bytes, &over)?;
            let is_new = turn.claim(&hash);
            let lies = lies(hash, bytes.len() as u64);
            return if is_new {
                Ok(Held {
                    lies,
                    part: None,
                    bytes: Some(bytes),
                })
            } else {
                Err(NotAdded::Duplicate(lies))
            };
        }
        let folder = if copies_in {
            Some(&self.places.originals)
        } else {
            let in_one = file.inside.is_none() && file.more.is_empty();
            (!in_one).then_some(&self.places.cache)
        };
        let part = folder.map(|folder| Part::in_folder(folder));
        let copied = |part| copy(&pieces, part, self.disk, &over);
        // It is read only once, but for one that may well be there: that is looked at before it is copied, so adding
        // the same folder again writes nothing.
        let (hash, is_new) = match &part {
            Some(part) if !turn.may_be_known() => {
                let hash = copied(part)?;
                let is_new = turn.claim(&hash);
                (hash, is_new)
            }
            part => {
                let hash = fingerprint(&pieces, &over)?;
                let is_new = turn.claim(&hash);
                if let Some(part) = part
                    && is_new
                    && copied(part)? != hash
                {
                    // It is being written to at this moment.
                    return Err(Why::Unreadable.into());
                }
                (hash, is_new)
            }
        };
        let lies = lies(hash, long);
        if !is_new {
            return Err(NotAdded::Duplicate(lies));
        }
        self.can_be_opened(part.as_ref(), run)?;
        Ok(Held {
            lies,
            part,
            bytes: None,
        })
    }

    /// A copy is opened next, here or by the helper, and may be held just now.
    fn can_be_opened(&self, part: Option<&Part>, run: &Run) -> Result<(), NotAdded> {
        let Some(part) = part else {
            return Ok(());
        };
        let over = || run.over();
        match patiently_for(self.patience, &over, || File::open(part.path())) {
            Ok(_) => Ok(()),
            Err(_) if over() => Err(NotAdded::Stopped),
            Err(_) => Err(Why::Unreadable.into()),
        }
    }

    /// Opens a photo from memory, or else from its file. One in a zip that only the helper can open is put in a file
    /// for it.
    fn open<'r>(
        &self,
        held: &mut Held,
        file: &Incoming,
        run: &'r Run,
    ) -> Result<Open<'r>, NotAdded> {
        if let Some(bytes) = held.bytes.take() {
            if let Some(open) = open_read(&bytes, &run.gate)? {
                return Ok(open);
            }
            if file.inside.is_some() {
                let part = Part::in_folder(&self.places.cache);
                let written = self.disk.create(part.path()).and_then(|mut new| {
                    new.write_all(&bytes)?;
                    new.finish(false)
                });
                written.map_err(NotAdded::CantWrite)?;
                self.can_be_opened(Some(&part), run)?;
                held.part = Some(part);
            }
        }
        Ok(open(held.path(file), &run.gate, self.helper)?)
    }

    /// Writes the small copies, and only then gives a copy in the box its name: a photo there is always whole.
    /// `screenshot` is none for a movie, which isn't looked at.
    #[allow(clippy::too_many_arguments)] // Each is something found out about the file.
    fn finish(
        &self,
        file: &Incoming,
        Held { lies, part, .. }: Held,
        open: Open,
        taken: Taken,
        duration_sec: Option<f64>,
        screenshot: Option<bool>,
        run: &Run,
    ) -> Result<Added, NotAdded> {
        let id = asset_id(&lies.hash);
        let working_copy = open.needs_working;
        // There are few movies, and to get a still from one again takes long.
        let sizes = match file.kind {
            Kind::Photo => Sizes::Table,
            Kind::Movie => Sizes::All,
        };
        let copies = open.copies(&id, sizes, screenshot.is_some())?;
        let stopped = || run.over();
        let wait = self.wait(&stopped);
        let mut made = Made(Vec::new());
        for (name, bytes) in &copies.files {
            let path = self.places.cache.join(name);
            write_whole(bytes, &path, self.disk, &wait).map_err(NotAdded::CantWrite)?;
            made.0.push(path);
        }
        let name = format!("{id}.{}", file.ending);
        if let Some(part) = part.filter(|_| self.copies_in(file)) {
            part.keep(&self.places.originals.join(&name), &wait)
                .map_err(NotAdded::CantWrite)?;
        }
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
                content_hash: lies.hash.clone(),
            },
            working_copy,
            lies,
        })
    }

    fn came_from(&self, file: &Incoming, asset: &Asset, folder_number: usize) -> CameFrom {
        let own = || Clock::file_date(file.modified).map(|at| self.clock.written(at));
        let made = match &asset.taken {
            taken if taken.date_source == DateSource::FileDate => taken.captured_at.clone(),
            _ => own(),
        };
        CameFrom {
            folder: folder_of(&file.path, file.inside.is_some()),
            folder_number,
            file_year: made.and_then(|day| day.get(..4)?.parse().ok()),
        }
    }
}

/// Makes the small copies of a photo or movie again, when they are gone (S2), or the large one the first time it is
/// wanted. `file` is where it is whole. `name` is its name in the box: its small copies are named after that.
pub fn copies_again(
    file: &Path,
    name: &str,
    cache: &Path,
    sizes: Sizes,
    helper: &dyn Helper,
    disk: &dyn Disk,
) -> io::Result<()> {
    let cant = |why: Why| io::Error::other(format!("{name}: {why:?}"));
    let (id, ending) = name.split_once('.').unwrap_or((name, ""));
    let gate = Gate::new(MEMORY);
    let (open, sizes) = if is_movie(ending) {
        let seen = helper.movie(file, None).map_err(cant)?;
        let open = Open::upright(seen.still, gate.enter(STILL_NEEDS));
        (open, Sizes::All)
    } else {
        (open(file, &gate, helper), sizes)
    };
    let copies = open.and_then(|o| o.copies(id, sizes, false));
    let copies = copies.map_err(cant)?;
    std::fs::create_dir_all(cache)?;
    let wait = Wait {
        long: A_WHILE,
        stopped: &|| false,
    };
    for (name, bytes) in &copies.files {
        write_whole(bytes, &cache.join(name), disk, &wait)?;
    }
    Ok(())
}

/// Small copies of a photo that isn't added yet. Dropped before it is, they go too.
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
