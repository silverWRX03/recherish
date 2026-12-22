//! Walking what was dropped, and sorting it out before anything is copied.

use std::collections::HashMap;
use std::ffi::OsString;
use std::fs;
use std::io::BufReader;
use std::os::windows::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering::Relaxed};
use std::sync::{Arc, Mutex, PoisonError};

use rayon::prelude::*;
use windows_sys::Win32::Storage::FileSystem::{
    FILE_ATTRIBUTE_DIRECTORY, FILE_ATTRIBUTE_HIDDEN, FILE_ATTRIBUTE_OFFLINE,
    FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS, FILE_ATTRIBUTE_RECALL_ON_OPEN, FILE_ATTRIBUTE_SYSTEM,
};

use crate::dates::{Clock, js_milliseconds};
use crate::kinds::{Kind, Sorted, disc_piece, sort};
use crate::movie::{MovieRecord, read_movie};
use crate::windows::{Listed, listed};

/// Any of these means that opening the file downloads it (S4).
const ONLINE: u32 =
    FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS | FILE_ATTRIBUTE_RECALL_ON_OPEN | FILE_ATTRIBUTE_OFFLINE;

/// A Live Photo's movie lasts two or three seconds; a home movie is hardly ever this short.
const LIVE_SECONDS: f64 = 4.0;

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
}

/// A file's Windows attributes. A trait, so that a test can pretend a file is still online.
pub trait Attributes: Sync {
    /// `listed` is what the folder's own listing said. Reading that never opens the file.
    fn of(&self, path: &Path, listed: u32) -> u32;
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
    pub path: PathBuf,
    /// Its name, as the person knows it.
    pub name: String,
    pub kind: Kind,
    pub bytes: u64,
    /// The file's own date, in milliseconds since 1970.
    pub modified: i64,
    /// Its contents are still online: opening it would download it.
    pub in_cloud: bool,
    /// A photo of the same name beside this movie. If the movie is short, the two are a Live Photo.
    pub(crate) beside: Option<PathBuf>,
    /// What the copy in the box ends with.
    pub(crate) ending: &'static str,
    /// The rest of a disc's recording, in order, when it lies there in pieces. They are one movie.
    pub(crate) more: Vec<PathBuf>,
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
    /// Photos that can't be opened yet, by their names (HEIC, camera RAW).
    pub not_yet: usize,
    /// Movies of other kinds, by their names.
    pub movies_not_yet: usize,
    /// Live Photos. Their movies are in `files` too. A movie still online isn't opened to see how long
    /// it is, so its pair is only known once it has been added (`ImportResult::live`).
    pub live: Vec<LivePair>,
    /// Folders Windows wouldn't let us look into.
    pub closed_folders: usize,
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
}

/// Walks what was dropped: files, and folders to any depth. Hidden and system files are passed over,
/// and so are links to other places, so a folder that leads back to itself is walked once. What the
/// person dropped is always looked at, whatever it is.
pub fn look(dropped: &[PathBuf], attributes: &dyn Attributes, stop: &Stop) -> Found {
    let walk = Walk {
        seen: Mutex::new(Vec::new()),
        closed: AtomicUsize::new(0),
        stop,
    };
    rayon::scope(|s| {
        for (at, path) in dropped.iter().enumerate() {
            let path = std::path::absolute(path).unwrap_or_else(|_| path.clone());
            // A link that was itself dropped is followed, this once.
            let path = match listed(&path) {
                Ok(l) if l.link => fs::canonicalize(&path).unwrap_or(path),
                _ => path,
            };
            match listed(&path) {
                Ok(l) if l.attributes & FILE_ATTRIBUTE_DIRECTORY == 0 => walk.keep(at, path, l),
                // A folder, or a whole drive, which is in no folder's listing.
                _ => {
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
    let mut found = sort_out(seen, attributes);
    found.closed_folders = walk.closed.into_inner();
    found.live = live_pairs(&found.files, stop);
    found
}

struct Walk<'a> {
    seen: Mutex<Vec<Seen>>,
    closed: AtomicUsize,
    stop: &'a Stop,
}

impl Walk<'_> {
    fn keep(&self, dropped: usize, path: PathBuf, listed: Listed) {
        let mut seen = self.seen.lock().unwrap_or_else(PoisonError::into_inner);
        seen.push(Seen {
            dropped,
            path,
            listed,
        });
    }

    #[allow(clippy::needless_pass_by_value)] // Each folder is walked by a job of its own, which has it.
    fn folder<'s>(&'s self, s: &rayon::Scope<'s>, dropped: usize, folder: PathBuf) {
        let Ok(entries) = fs::read_dir(&folder) else {
            self.closed.fetch_add(1, Relaxed);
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
                // A folder with a picture of its own (Pictures, OneDrive) may be marked "system".
                let path = entry.path();
                s.spawn(move |s| self.folder(s, dropped, path));
            } else if attributes & FILE_ATTRIBUTE_SYSTEM == 0 {
                let listed = Listed {
                    attributes,
                    bytes: about.file_size(),
                    modified: about.last_write_time(),
                    link: false,
                };
                self.keep(dropped, entry.path(), listed);
            }
        }
    }
}

fn sort_out(seen: Vec<Seen>, attributes: &dyn Attributes) -> Found {
    let mut found = Found::default();
    // Where in `files` each disc's recordings are.
    let mut discs: HashMap<(usize, PathBuf, u32), usize> = HashMap::new();
    let mut photos: HashMap<(PathBuf, OsString), PathBuf> = HashMap::new();
    let same_name = |path: &Path| {
        let folder = path.parent()?.to_path_buf();
        Some((folder, path.file_stem()?.to_ascii_lowercase()))
    };
    // They come by name within each folder, so a disc's pieces are in order.
    for Seen {
        dropped,
        path,
        listed,
    } in seen
    {
        let name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        let sorted = sort(&name);
        if let Sorted::Add(Kind::Photo, _) | Sorted::NotYet(Kind::Photo) = sorted
            && let Some(key) = same_name(&path)
        {
            photos.entry(key).or_insert_with(|| path.clone());
        }
        match sorted {
            Sorted::Add(kind, ending) => {
                let in_cloud = attributes.of(&path, listed.attributes) & ONLINE != 0;
                if let (Some((recording, _)), Some(folder)) = (disc_piece(&name), path.parent()) {
                    let disc = (dropped, folder.to_path_buf(), recording);
                    if let Some(&first) = discs.get(&disc) {
                        let first: &mut Incoming = &mut found.files[first];
                        first.bytes += listed.bytes;
                        first.in_cloud |= in_cloud;
                        first.more.push(path);
                        continue;
                    }
                    discs.insert(disc, found.files.len());
                }
                found.files.push(Incoming {
                    in_cloud,
                    path,
                    name,
                    kind,
                    bytes: listed.bytes,
                    modified: js_milliseconds(listed.modified),
                    beside: None,
                    ending,
                    more: Vec::new(),
                });
            }
            Sorted::NotYet(Kind::Photo) => found.not_yet += 1,
            Sorted::NotYet(Kind::Movie) => found.movies_not_yet += 1,
            Sorted::Other => {}
        }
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
        .filter(|f| f.beside.is_some() && !f.in_cloud && !stop.asked())
        .filter_map(|f| {
            let movie = fs::File::open(&f.path).ok()?;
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
