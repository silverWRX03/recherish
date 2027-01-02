//! Where the photos and movies of a box lie on this PC. They are read there, and only what the keepsake shows is
//! copied into the box (docs/phases/phase-photos-stay.md).
//!
//! It is kept in the app's own data, and never in the box: a path often holds somebody's name, and a box is given
//! away. Each box has a file of its own, with a line for each place. Lines are only added, so that 13,000 photos
//! aren't written again for one more, and half a last line, left by a power cut, is passed over.

use std::collections::{HashMap, HashSet};
use std::ffi::OsString;
use std::fmt;
use std::fs::{self, OpenOptions};
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::os::windows::fs::MetadataExt;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};

use crate::disk::{Disk, patiently, patiently_for};
use crate::library::locked;
use crate::names::BoxId;

/// What this Recherish writes. A file from a later one is left alone.
const VERSION: u64 = 1;
const ENDING: &str = "jsonl";
/// So many places are known for one photo, the newest first: two folders often hold the same one, and one may go.
const MOST: usize = 3;
/// How long another program may hold the file.
const PATIENCE: Duration = Duration::from_secs(2);
/// A file with so many lines nobody needs is written afresh.
const TOO_MANY: usize = 1000;
/// A box that was thrown away can be had back from the Recycle Bin. After so long nobody looks for it there.
const LONG_GONE: Duration = Duration::from_secs(90 * 24 * 60 * 60);

/// How large a file is, and when it was last changed, in Windows' own count. Nothing opens it to find out.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Deserialize, Serialize)]
pub struct Stamp {
    pub bytes: u64,
    modified: u64,
}

impl Stamp {
    pub fn of(file: &Path) -> io::Result<Self> {
        let about = fs::metadata(file)?;
        if !about.is_file() {
            return Err(io::ErrorKind::NotFound.into());
        }
        Ok(Self::said(&about))
    }

    /// The same, of a file that has been asked already.
    pub fn said(about: &fs::Metadata) -> Self {
        Self {
            bytes: about.len(),
            modified: about.last_write_time(),
        }
    }
}

/// A file on the PC that a photo or movie is read from, or one of the files in a zip.
#[derive(Clone, PartialEq, Eq, Hash)]
pub struct Piece {
    /// The file, or the zip.
    pub path: PathBuf,
    /// Which of the files in the zip it is.
    pub in_zip: Option<usize>,
    /// The file's, or the zip's, when it was read.
    pub stamp: Stamp,
}

/// Where a photo or movie lies, and how it is known again.
#[derive(Clone, PartialEq, Eq, Hash)]
pub struct Lies {
    /// SHA-256 of all of it, as `contentHash` in the box's file.
    pub hash: String,
    /// How long it is, all of it.
    pub bytes: u64,
    /// One, but for a disc's recording, which may lie there in several: together they are the movie.
    pub pieces: Vec<Piece>,
}

/// Printed, it never gives a name away.
impl fmt::Debug for Lies {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(
            f,
            "Lies({} bytes, {} pieces)",
            self.bytes,
            self.pieces.len()
        )
    }
}

impl Lies {
    /// The id of the photo or movie in the box, as `name_for` has it.
    pub fn asset(&self) -> String {
        format!("a{}", self.hash.get(..20).unwrap_or_default())
    }

    /// Whether it is the very same place, whatever lies there now.
    fn is_where(&self, other: &Self) -> bool {
        let places = |lies: &Self| -> Vec<_> {
            let pieces = lies.pieces.iter();
            pieces.map(|p| (p.path.clone(), p.in_zip)).collect()
        };
        places(self) == places(other)
    }
}

/// A path as it is written down. Windows allows names that no text can hold.
#[derive(Deserialize, Serialize)]
#[serde(untagged)]
enum Written {
    Text(String),
    Units(Vec<u16>),
}

#[derive(Deserialize, Serialize)]
struct WrittenPiece {
    path: Written,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    zip: Option<usize>,
    #[serde(flatten)]
    stamp: Stamp,
}

#[derive(Deserialize, Serialize)]
struct Line {
    hash: String,
    long: u64,
    at: Vec<WrittenPiece>,
}

impl Line {
    fn of(lies: &Lies) -> Self {
        let piece = |p: &Piece| WrittenPiece {
            path: match p.path.to_str() {
                Some(text) => Written::Text(text.to_owned()),
                None => Written::Units(p.path.as_os_str().encode_wide().collect()),
            },
            zip: p.in_zip,
            stamp: p.stamp,
        };
        Self {
            hash: lies.hash.clone(),
            long: lies.bytes,
            at: lies.pieces.iter().map(piece).collect(),
        }
    }

    fn lies(self) -> Lies {
        let piece = |p: WrittenPiece| Piece {
            path: match p.path {
                Written::Text(text) => text.into(),
                Written::Units(units) => OsString::from_wide(&units).into(),
            },
            in_zip: p.zip,
            stamp: p.stamp,
        };
        Lies {
            hash: self.hash,
            bytes: self.long,
            pieces: self.at.into_iter().map(piece).collect(),
        }
    }
}

/// What the file is good for.
#[derive(Clone, Copy, Default, PartialEq)]
enum File {
    #[default]
    Unread,
    Ours,
    Newer,
}

/// Where everything in one box lies.
#[derive(Default)]
struct Places {
    /// By the asset's id.
    places: HashMap<String, Vec<Lies>>,
    file: File,
}

impl Places {
    /// The newest first. False if it was known just so.
    fn add(&mut self, lies: Lies) -> bool {
        let known = self.places.entry(lies.asset()).or_default();
        if known.first() == Some(&lies) {
            return false;
        }
        known.retain(|k| !k.is_where(&lies));
        known.insert(0, lies);
        known.truncate(MOST);
        true
    }
}

/// Where everything lies, for every box on this PC.
#[derive(Default)]
pub(crate) struct Lying {
    /// None: only for as long as the app runs.
    folder: Option<PathBuf>,
    boxes: Mutex<HashMap<BoxId, Arc<Mutex<Places>>>>,
}

impl Lying {
    pub fn in_folder(folder: PathBuf) -> Self {
        Self {
            folder: Some(folder),
            boxes: Mutex::default(),
        }
    }

    fn file(&self, id: BoxId) -> Option<PathBuf> {
        let folder = self.folder.as_ref()?;
        Some(folder.join(format!("{id}.{ENDING}")))
    }

    /// Does something with what is known of a box, which is read first if it hasn't been. Nobody with another box
    /// waits for it.
    fn with<T>(
        &self,
        id: BoxId,
        what: impl FnOnce(&mut Places, Option<&Path>) -> io::Result<T>,
    ) -> io::Result<T> {
        let of = Arc::clone(locked(&self.boxes).entry(id).or_default());
        let mut of = locked(&of);
        let file = self.file(id);
        if of.file == File::Unread {
            match &file {
                Some(file) => read(&mut of, file)?,
                None => of.file = File::Ours,
            }
        }
        what(&mut of, file.as_deref())
    }

    /// Every place where this photo or movie was seen, the newest first. `asset` is its id.
    pub fn of(&self, id: BoxId, asset: &str) -> Vec<Lies> {
        let known = self.with(id, |of, _| Ok(of.places.get(asset).cloned()));
        known.ok().flatten().unwrap_or_default()
    }

    /// How many bytes each of them has.
    pub fn sizes(&self, id: BoxId) -> HashSet<u64> {
        let all = self.with(id, |of, _| {
            let all = of.places.values().flatten();
            Ok(all.map(|lies| lies.bytes).collect())
        });
        all.unwrap_or_default()
    }

    /// Remembers all of these. Once it is done they are on the disk.
    pub fn add(&self, id: BoxId, all: impl IntoIterator<Item = Lies>) -> io::Result<()> {
        self.with(id, |of, file| {
            let mut lines = Vec::new();
            for lies in all {
                let line = serde_json::to_vec(&Line::of(&lies)).map_err(io::Error::other)?;
                if of.add(lies) {
                    lines.extend(line);
                    lines.push(b'\n');
                }
            }
            match file.filter(|_| of.file == File::Ours && !lines.is_empty()) {
                Some(file) => append(file, &lines),
                None => Ok(()),
            }
        })
    }

    /// Another box has the same photos now: a copy of this one.
    pub fn copy(&self, from: BoxId, to: BoxId) -> io::Result<()> {
        let all = self.with(from, |of, _| {
            // The newest last, as they came.
            let places = of.places.values();
            Ok(places
                .flat_map(|p| p.iter().rev().cloned())
                .collect::<Vec<_>>())
        })?;
        self.add(to, all)
    }

    /// The box is gone for good.
    pub fn forget(&self, id: BoxId) {
        locked(&self.boxes).remove(&id);
        if let Some(file) = self.file(id) {
            let _ = patiently(|| fs::remove_file(&file));
        }
    }

    /// The box was thrown away. Should it be had back, its photos are found again.
    pub fn let_go(&self, id: BoxId) {
        locked(&self.boxes).remove(&id);
        let file = self.file(id);
        let file = file.and_then(|file| OpenOptions::new().append(true).open(file).ok());
        // From now on it is counted how long nobody has needed it.
        let _ = file.map(|file| file.set_modified(SystemTime::now()));
    }

    /// Forgets boxes that aren't among `there`, and haven't been for long.
    pub fn tidy(&self, there: impl Fn(BoxId) -> bool) {
        let files = self.folder.as_ref().and_then(|f| fs::read_dir(f).ok());
        for file in files.into_iter().flatten().flatten() {
            let name = file.file_name();
            let id = name.to_str().and_then(|n| n.strip_suffix(ENDING));
            let id = id.and_then(|n| BoxId::parse(n.strip_suffix('.')?).ok());
            let changed = file.metadata().and_then(|m| m.modified());
            let long = |at| SystemTime::now().duration_since(at).unwrap_or_default();
            if let Some(id) = id
                && !there(id)
                && changed.is_ok_and(|at| long(at) > LONG_GONE)
            {
                self.forget(id);
            }
        }
    }
}

/// Reads a box's file. One that another program holds is waited for, and then it is an error: nothing may be written
/// that doesn't know what was there.
fn read(of: &mut Places, file: &Path) -> io::Result<()> {
    let text = match patiently_for(PATIENCE, &|| false, || fs::read(file)) {
        Ok(text) => text,
        Err(e) if e.kind() == io::ErrorKind::NotFound => {
            of.file = File::Ours;
            return Ok(());
        }
        Err(e) => return Err(e),
    };
    let mut lines = text.split(|b| *b == b'\n').filter(|l| !l.is_empty());
    let version = lines.next().and_then(|first| {
        let first: serde_json::Value = serde_json::from_slice(first).ok()?;
        first.get("version")?.as_u64()
    });
    if version > Some(VERSION) {
        of.file = File::Newer;
        return Ok(());
    }
    let mut many = 0;
    for line in lines {
        many += 1;
        if let Ok(line) = serde_json::from_slice::<Line>(line) {
            of.add(line.lies());
        }
    }
    of.file = File::Ours;
    let known: usize = of.places.values().map(Vec::len).sum();
    if version.is_none() || many > known * 2 + TOO_MANY {
        // If that can't be done now, it is done another time.
        let _ = Disk::default().write_whole(file, &afresh(of)?);
    }
    Ok(())
}

fn head() -> Vec<u8> {
    format!("{{\"version\":{VERSION}}}\n").into_bytes()
}

fn afresh(of: &Places) -> io::Result<Vec<u8>> {
    let mut text = head();
    for lies in of.places.values().flat_map(|places| places.iter().rev()) {
        serde_json::to_writer(&mut text, &Line::of(lies)).map_err(io::Error::other)?;
        text.push(b'\n');
    }
    Ok(text)
}

fn append(path: &Path, lines: &[u8]) -> io::Result<()> {
    path.parent().map_or(Ok(()), fs::create_dir_all)?;
    let mut open = OpenOptions::new();
    let open = open.read(true).write(true).create(true).truncate(false);
    let mut file = patiently(|| open.open(path))?;
    let long = file.seek(SeekFrom::End(0))?;
    let mut all = Vec::new();
    if long == 0 {
        all = head();
    } else {
        // A power cut may have left half a line.
        let mut last = [0];
        file.seek(SeekFrom::End(-1))?;
        file.read_exact(&mut last)?;
        if last != *b"\n" {
            all.push(b'\n');
        }
    }
    all.extend(lines);
    let done = file.write_all(&all).and_then(|()| file.sync_all());
    if done.is_err() {
        // A full disk: what was there before is still good.
        let _ = file.set_len(long);
    }
    done
}
