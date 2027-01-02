//! Walking what was dropped, and sorting it out before anything is copied.

use std::collections::{HashMap, HashSet};
use std::ffi::OsString;
use std::fs;
use std::io::BufReader;
use std::os::windows::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::{Arc, Mutex, PoisonError};

use boxes::{Loose, loose, on_one_drive, open_source};
use rayon::prelude::*;
use windows_sys::Win32::Storage::FileSystem::{
    FILE_ATTRIBUTE_DIRECTORY, FILE_ATTRIBUTE_HIDDEN, FILE_ATTRIBUTE_OFFLINE,
    FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS, FILE_ATTRIBUTE_RECALL_ON_OPEN, FILE_ATTRIBUTE_SYSTEM,
};

use crate::cleared::{self, Cleared};
use crate::dates::{Clock, js_milliseconds, windows_time};
use crate::kinds::{Kind, Sorted, disc_piece, sort};
use crate::movie::{MovieRecord, read_movie};
use crate::not_opened::{NotOpened, Why};
use crate::notes::Notes;
use crate::source::{InZip, Source, Zip};
use crate::windows::{Listed, listed, to_the_letter};

/// Any of these means that opening the file downloads it (S4).
const ONLINE: u32 =
    FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS | FILE_ATTRIBUTE_RECALL_ON_OPEN | FILE_ATTRIBUTE_OFFLINE;

/// A Live Photo's movie lasts two or three seconds; a home movie is hardly ever this short.
const LIVE_SECONDS: f64 = 4.0;

/// Folders where a NAS or Windows keeps what was thrown away, and a NAS its own small copies of every
/// photo. On the PC itself they are hidden; on a NAS or another PC's drive they lie among the others.
const NOT_THE_PERSONS: [&str; 5] = ["#recycle", "@Recycle", "@eaDir", "$RECYCLE.BIN", "RECYCLER"];

/// Asks for the work to stop. Hand a clone to whoever may want to.
#[derive(Clone, Debug, Default)]
pub struct Stop(Arc<AtomicBool>);

impl Stop {
    pub fn stop(&self) {
        self.0.store(true, Relaxed);
    }

    pub fn asked(&self) -> bool {
        self.0.load(Relaxed)
    }

    /// Whether both stop the same thing.
    pub fn is(&self, other: &Self) -> bool {
        Arc::ptr_eq(&self.0, &other.0)
    }
}

/// A file's Windows attributes. A trait, so that a test can pretend a file is still online.
pub trait Attributes: Sync {
    /// `listed` is what the folder's own listing said. Reading that never opens the file.
    fn of(&self, path: &Path, listed: u32) -> u32;

    /// The folders on this PC that are cleared away by themselves. Tests put their photos in just those, and say of
    /// others that they are.
    fn cleared(&self) -> Vec<PathBuf> {
        cleared::of_this_pc()
    }
}

/// This PC: its files' real attributes here, and its real drives in [`crate::Disk`].
#[derive(Clone, Copy, Debug, Default)]
pub struct Pc;

impl Attributes for Pc {
    fn of(&self, _: &Path, listed: u32) -> u32 {
        listed
    }
}

/// A photo or movie that can be added.
#[derive(Clone, Debug)]
pub struct Incoming {
    /// Where it lies. In a zip, it is the zip's own path and then the one inside it.
    pub path: PathBuf,
    /// Its name, as the person knows it.
    pub name: String,
    pub kind: Kind,
    pub bytes: u64,
    /// The file's own date, in milliseconds since 1970.
    pub modified: i64,
    /// Its contents are still online: opening it would download it.
    pub in_cloud: bool,
    /// It lies where it is cleared away before long: dragged out of an open zip or a mail, say, or thrown away already.
    /// It is copied into the box, whatever becomes of the others.
    pub passing: bool,
    /// A photo of the same name beside this movie. If the movie is short, the two are a Live Photo.
    pub(crate) beside: Option<PathBuf>,
    /// What the copy in the box ends with.
    pub(crate) ending: &'static str,
    /// The rest of a disc's recording, in order, when it lies there in pieces. They are one movie.
    pub(crate) more: Vec<Source>,
    pub(crate) inside: Option<InZip>,
    /// What Google Photos wrote down about it.
    pub(crate) note: Option<Source>,
}

impl Incoming {
    /// What to read, one after another, to have all of it.
    pub(crate) fn pieces(&self) -> Vec<Source> {
        let first = Source {
            path: self.path.clone(),
            inside: self.inside.clone(),
        };
        std::iter::once(first)
            .chain(self.more.iter().cloned())
            .collect()
    }
}

/// An iPhone Live Photo: a photo, and the two or three seconds around it as a movie.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LivePair {
    pub photo: PathBuf,
    pub movie: PathBuf,
}

/// How many files are still online, and how much would come down.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct InCloud {
    pub photos: usize,
    pub movies: usize,
    pub bytes: u64,
}

/// What was dropped, sorted out. Nothing has been copied.
#[derive(Clone, Debug, Default)]
pub struct Found {
    /// What can be added, in order: as it was dropped, and by name inside each folder.
    pub files: Vec<Incoming>,
    /// What can't be opened, before anything was tried: folders Windows wouldn't let us look into, zips that are
    /// broken, zips in a zip, and photos of other kinds, by their names (HEIC, camera RAW).
    pub not_opened: Vec<NotOpened>,
    /// Live Photos. Their movies are in `files` too. A movie still online, or in a zip, isn't opened to
    /// see how long it is, so its pair is only known once it has been added (`ImportResult::live`).
    pub live: Vec<LivePair>,
    /// Zips that were dropped and are still online, so nobody can say yet what is in them. Once the
    /// person says they may be downloaded, [`look_and_download`] looks into those too.
    pub zips_online: usize,
    pub zips_online_bytes: u64,
    /// Songs among it. Nothing is done with them here.
    pub songs: usize,
}

impl Found {
    pub fn in_cloud(&self) -> InCloud {
        let mut sum = InCloud::default();
        for f in self.files.iter().filter(|f| f.in_cloud) {
            match f.kind {
                Kind::Photo => sum.photos += 1,
                Kind::Movie => sum.movies += 1,
            }
            sum.bytes += f.bytes;
        }
        sum
    }

    /// Whether any of it lies on a stick, or on a drive with a cable: what stays there is gone with it. Not where the
    /// box lies there too.
    pub fn loose(&self, the_box: &Path) -> Option<Loose> {
        let drives = self.files.iter().filter_map(|f| f.path.ancestors().last());
        let drives: HashSet<&Path> = drives.collect();
        let elsewhere = drives.into_iter().filter(|d| !on_one_drive(d, the_box));
        let all: Vec<Loose> = elsewhere.filter_map(loose).collect();
        let first = all.first().copied();
        all.contains(&Loose::Stick)
            .then_some(Loose::Stick)
            .or(first)
    }

    /// The same without the files still online, when the answer is "Skip them".
    pub fn without_cloud(mut self) -> Self {
        self.files.retain(|f| !f.in_cloud);
        self
    }

    /// Only the photos, when the movies won't fit.
    pub fn photos_only(mut self) -> Self {
        self.files.retain(|f| f.kind == Kind::Photo);
        self.live.clear();
        self
    }
}

/// A file as its folder lists it.
struct Seen {
    /// Which of the dropped things it came with.
    dropped: usize,
    path: PathBuf,
    listed: Listed,
    inside: Option<InZip>,
}

/// Walks what was dropped: files, and folders to any depth. A zip is looked into like a folder. Hidden
/// and system files are passed over, what was thrown away too, and so are links to other places, so a
/// folder that leads back to itself is walked once. What the person dropped is always looked at,
/// whatever it is.
pub fn look(dropped: &[PathBuf], attributes: &dyn Attributes, stop: &Stop) -> Found {
    look_through(dropped, attributes, stop, false)
}

/// The same, and dropped zips that are still online are downloaded to look into them.
pub fn look_and_download(dropped: &[PathBuf], attributes: &dyn Attributes, stop: &Stop) -> Found {
    look_through(dropped, attributes, stop, true)
}

fn look_through(
    dropped: &[PathBuf],
    attributes: &dyn Attributes,
    stop: &Stop,
    download: bool,
) -> Found {
    let walk = Walk {
        attributes,
        download,
        zips_online: Mutex::default(),
        seen: Mutex::new(Vec::new()),
        closed: Mutex::default(),
        clock: Clock::here(),
        stop,
    };
    let mut cleared = Cleared::new(attributes.cleared());
    rayon::scope(|s| {
        for (at, path) in dropped.iter().enumerate() {
            let path = to_the_letter(path.clone());
            let path = std::path::absolute(&path).unwrap_or(path);
            // A link that was itself dropped is followed, this once.
            let path = match listed(&path) {
                Ok(l) if l.link => fs::canonicalize(&path).unwrap_or(path),
                _ => path,
            };
            match listed(&path) {
                Ok(l) if l.attributes & FILE_ATTRIBUTE_DIRECTORY == 0 => {
                    cleared.next(path.parent().unwrap_or(&path));
                    if is_zip(&path) {
                        let walk = &walk;
                        s.spawn(move |_| walk.zip(at, &path, l, true));
                    } else {
                        walk.keep(at, path, l, None);
                    }
                }
                // A folder, or a whole drive, which is in no folder's listing.
                _ => {
                    cleared.next(&path);
                    let walk = &walk;
                    s.spawn(move |s| walk.folder(s, at, path));
                }
            }
        }
    });
    let mut seen = walk
        .seen
        .into_inner()
        .unwrap_or_else(PoisonError::into_inner);
    seen.par_sort_by(|a, b| (a.dropped, &a.path).cmp(&(b.dropped, &b.path)));
    let mut found = sort_out(seen, attributes, &cleared);
    let closed = walk.closed.into_inner();
    let mut closed = closed.unwrap_or_else(PoisonError::into_inner);
    closed.sort();
    let closed = closed.into_iter().map(|(_, path, is_zip)| {
        if is_zip {
            NotOpened::file(&path, false, Why::Zip)
        } else {
            NotOpened::folder(&path)
        }
    });
    found.not_opened.extend(closed);
    let online = walk.zips_online.into_inner();
    let online = online.unwrap_or_else(PoisonError::into_inner);
    found.zips_online = online.len();
    found.zips_online_bytes = online.iter().sum();
    found.live = live_pairs(&found.files, stop);
    found
}

struct Walk<'a> {
    attributes: &'a dyn Attributes,
    /// Zips still online may be downloaded.
    download: bool,
    /// How big each of those is that may not.
    zips_online: Mutex<Vec<u64>>,
    seen: Mutex<Vec<Seen>>,
    /// Folders and zips that wouldn't open: which of the dropped things each came with, and whether it is a zip.
    closed: Mutex<Vec<(usize, PathBuf, bool)>>,
    clock: Clock,
    stop: &'a Stop,
}

pub(crate) fn is_zip(path: &Path) -> bool {
    path.extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("zip"))
}

impl Walk<'_> {
    fn keep(&self, dropped: usize, path: PathBuf, listed: Listed, inside: Option<InZip>) {
        let mut seen = self.seen.lock().unwrap_or_else(PoisonError::into_inner);
        seen.push(Seen {
            dropped,
            path,
            listed,
            inside,
        });
    }

    fn wont_open(&self, dropped: usize, path: PathBuf, is_zip: bool) {
        let mut closed = self.closed.lock().unwrap_or_else(PoisonError::into_inner);
        closed.push((dropped, path, is_zip));
    }

    /// `itself`: this zip was dropped, not a folder with it in. In a folder there may be all sorts of
    /// zips, so it has to look like photos; and one still online is left alone, as nobody could say
    /// whether it is worth downloading.
    fn zip(&self, dropped: usize, path: &Path, listed: Listed, itself: bool) {
        let online = self.attributes.of(path, listed.attributes) & ONLINE != 0;
        if online && !(itself && self.download) {
            if itself {
                let online = self.zips_online.lock();
                let mut online = online.unwrap_or_else(PoisonError::into_inner);
                online.push(listed.bytes);
            }
            return;
        }
        let Ok(zip) = Zip::open(path) else {
            self.wont_open(dropped, path.to_owned(), true);
            return;
        };
        let files = zip.files(&self.clock);
        let is_photo = |path: &str| {
            let name = path.rsplit('\\').next().unwrap_or(path);
            !matches!(sort(name), Sorted::Song | Sorted::Other)
        };
        let (photos, others): (Vec<_>, Vec<_>) = files.into_iter().partition(|f| is_photo(&f.path));
        let not_notes = others.iter().filter(|f| !f.path.ends_with(".json"));
        if !itself && not_notes.count() > photos.len() {
            return;
        }
        for file in photos.into_iter().chain(others) {
            let listed = Listed {
                attributes: 0,
                bytes: file.bytes,
                modified: windows_time(file.modified),
                link: false,
            };
            let mut whole = path.as_os_str().to_owned();
            whole.push("\\");
            whole.push(file.path);
            self.keep(dropped, whole.into(), listed, Some(file.inside));
        }
    }

    #[allow(clippy::needless_pass_by_value)] // Each folder is walked by a job of its own, which has it.
    fn folder<'s>(&'s self, s: &rayon::Scope<'s>, dropped: usize, folder: PathBuf) {
        let Ok(entries) = fs::read_dir(&folder) else {
            self.wont_open(dropped, folder, false);
            return;
        };
        for entry in entries {
            if self.stop.asked() {
                return;
            }
            // On Windows this is what the folder's listing said; the file itself isn't touched.
            let Ok((entry, about)) = entry.and_then(|e| e.metadata().map(|m| (e, m))) else {
                continue;
            };
            let attributes = about.file_attributes();
            // Phones and Macs hide a file by starting its name with a dot: ".thumbnails", and the
            // "._IMG_1234.jpg" a Mac leaves on a USB stick beside each photo.
            let hidden = attributes & FILE_ATTRIBUTE_HIDDEN != 0
                || entry.file_name().as_encoded_bytes().starts_with(b".");
            if hidden || about.file_type().is_symlink() {
                continue;
            }
            if about.is_dir() {
                let name = entry.file_name();
                if NOT_THE_PERSONS.iter().any(|n| name.eq_ignore_ascii_case(n)) {
                    continue;
                }
                // A folder with a picture of its own (Pictures, OneDrive) may be marked "system".
                let path = to_the_letter(entry.path());
                s.spawn(move |s| self.folder(s, dropped, path));
            } else if attributes & FILE_ATTRIBUTE_SYSTEM == 0 {
                let listed = Listed {
                    attributes,
                    bytes: about.file_size(),
                    modified: about.last_write_time(),
                    link: false,
                };
                let path = to_the_letter(entry.path());
                if is_zip(&path) {
                    s.spawn(move |_| self.zip(dropped, &path, listed, false));
                } else {
                    self.keep(dropped, path, listed, None);
                }
            }
        }
    }
}

fn sort_out(seen: Vec<Seen>, attributes: &dyn Attributes, cleared: &Cleared) -> Found {
    let mut found = Found::default();
    // Where in `files` each disc's recordings are.
    let mut discs: HashMap<(usize, PathBuf, u32), usize> = HashMap::new();
    let mut photos: HashMap<(PathBuf, OsString), PathBuf> = HashMap::new();
    let mut notes = Notes::default();
    let same_name = |path: &Path| {
        let folder = path.parent()?.to_path_buf();
        Some((folder, path.file_stem()?.to_ascii_lowercase()))
    };
    // They come by name within each folder, so a disc's pieces are in order.
    for Seen {
        dropped,
        path,
        listed,
        inside,
    } in seen
    {
        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        let sorted = sort(&name);
        if let Sorted::Add(Kind::Photo, _) | Sorted::Later | Sorted::OtherPhoto = sorted
            && let Some(key) = same_name(&path)
        {
            photos.entry(key).or_insert_with(|| path.clone());
        }
        let in_zip = inside.is_some();
        let mut not_opened = |why| {
            let this = NotOpened::file(&path, in_zip, why);
            found.not_opened.push(this);
        };
        match sorted {
            Sorted::Add(kind, ending) => {
                // A zip that was opened is all here.
                let in_cloud =
                    inside.is_none() && attributes.of(&path, listed.attributes) & ONLINE != 0;
                if let (Some((recording, _)), Some(folder)) = (disc_piece(&name), path.parent()) {
                    let disc = (dropped, folder.to_path_buf(), recording);
                    if let Some(&first) = discs.get(&disc) {
                        let first: &mut Incoming = &mut found.files[first];
                        first.bytes += listed.bytes;
                        first.in_cloud |= in_cloud;
                        first.more.push(Source { path, inside });
                        continue;
                    }
                    discs.insert(disc, found.files.len());
                }
                let file = inside.as_ref().map_or(&*path, InZip::zip);
                found.files.push(Incoming {
                    in_cloud,
                    passing: cleared.has(dropped, file),
                    path,
                    name,
                    kind,
                    bytes: listed.bytes,
                    modified: js_milliseconds(listed.modified),
                    beside: None,
                    ending,
                    more: Vec::new(),
                    inside,
                    note: None,
                });
            }
            Sorted::Later => not_opened(Why::Later),
            Sorted::OtherPhoto => not_opened(Why::OtherKind),
            Sorted::Song => found.songs += 1,
            Sorted::Other if inside.is_some() && is_zip(&path) => not_opened(Why::ZipInZip),
            Sorted::Other => {
                if listed.attributes & ONLINE == 0 {
                    notes.keep(&Source { path, inside });
                }
            }
        }
    }
    for file in &mut found.files {
        file.note = notes.about(&file.path, file.kind).cloned();
    }
    for movie in found.files.iter_mut().filter(|f| f.kind == Kind::Movie) {
        movie.beside = same_name(&movie.path).and_then(|key| photos.get(&key).cloned());
    }
    found
}

fn live_pairs(files: &[Incoming], stop: &Stop) -> Vec<LivePair> {
    let clock = Clock::here();
    files
        .par_iter()
        // One in a zip is read when it is copied out.
        .filter(|f| f.beside.is_some() && !f.in_cloud && f.inside.is_none() && !stop.asked())
        .filter_map(|f| {
            let movie = open_source(&f.path).ok()?;
            let record = read_movie(BufReader::new(movie), f.bytes, &clock).ok()??;
            live_pair(f, &record)
        })
        .collect()
}

/// The Live Photo this movie is half of, if it is one.
pub(crate) fn live_pair(movie: &Incoming, record: &MovieRecord) -> Option<LivePair> {
    let photo = movie.beside.clone()?;
    (record.duration_sec? <= LIVE_SECONDS).then(|| LivePair {
        photo,
        movie: movie.path.clone(),
    })
}
