//! Where a file is read from: by itself on the disk, or out of a zip, which is looked into as if it
//! were a folder (G2). Google Photos and iCloud.com hand out photos that way.
//!
//! A zip has a list of what is in it at its end. Only that is read to look it through; each photo is
//! taken out as it is copied into the box, and nothing is ever unpacked beside it.

use std::fs::{File, OpenOptions};
use std::io::{self, BufReader, Read, Seek, SeekFrom};
use std::os::windows::fs::{FileExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use windows_sys::Win32::Storage::FileSystem::{
    FILE_FLAG_SEQUENTIAL_SCAN, FILE_SHARE_DELETE, FILE_SHARE_READ, FILE_SHARE_WRITE,
};
use zip::ZipArchive;
use zip::read::{ZipArchiveMetadata, ZipReadOptions};

use crate::dates::Clock;

/// How much is read at a time to unpack from.
const PIECE: usize = 256 * 1024;
/// A zip can say any size it likes. These are added up, so none counts for more than this.
const BIGGEST: u64 = 1 << 40;

/// Opens one of the person's own files: only to read, and leaving other programs free to use it.
pub(crate) fn open_source(path: &Path) -> io::Result<File> {
    OpenOptions::new()
        .read(true)
        .share_mode(FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE)
        .custom_flags(FILE_FLAG_SEQUENTIAL_SCAN)
        .open(path)
}

#[derive(Clone, Debug)]
pub(crate) struct Source {
    /// For a file in a zip, the zip's own path and then the one inside it. It opens nothing.
    pub path: PathBuf,
    pub inside: Option<InZip>,
}

impl Source {
    /// Opens it and hands it over to be read, once, from its start.
    pub fn read<T>(&self, with: impl FnOnce(&mut dyn Read) -> T) -> io::Result<T> {
        match &self.inside {
            None => Ok(with(&mut open_source(&self.path)?)),
            Some(inside) => inside.read(with),
        }
    }
}

pub(crate) struct Zip {
    file: Shared,
    list: Arc<ZipArchiveMetadata>,
}

/// One file in a zip.
#[derive(Clone)]
pub(crate) struct InZip {
    zip: Arc<Zip>,
    at: usize,
}

/// A file as the zip lists it.
pub(crate) struct Entry {
    /// Its folders and its name, with a backslash between them. Only ever to tell files apart, and never
    /// a place to write to: a zip can say anything here.
    pub path: String,
    pub bytes: u64,
    /// In milliseconds since 1970; 0 when it doesn't say.
    pub modified: i64,
    pub inside: InZip,
}

impl Zip {
    /// Reads the list of what is in it. Fails for a download that was cut off, as the list comes last.
    pub fn open(path: &Path) -> io::Result<Arc<Self>> {
        let file = open_source(path)?;
        let long = file.metadata()?.len();
        let file = Shared {
            file: Arc::new(file),
            at: 0,
            long,
        };
        let list = ZipArchive::new(BufReader::with_capacity(PIECE, file.clone()))?.metadata();
        Ok(Arc::new(Self { file, list }))
    }

    /// The files in it, but for hidden ones: a Mac puts a "__MACOSX" folder in every zip it makes.
    pub fn files(self: &Arc<Self>, clock: &Clock) -> Vec<Entry> {
        let files = (0..self.list.len()).filter_map(|at| {
            let entry = self.list.entry(at).ok()?;
            if !entry.is_file() {
                return None;
            }
            let name = entry.name().ok()?;
            // Older Windows wrote them with backslashes.
            let parts = name.split(['/', '\\']);
            let parts: Vec<_> = parts.filter(|p| !matches!(*p, "" | "." | "..")).collect();
            if parts.iter().any(|p| p.starts_with('.') || *p == "__MACOSX") {
                return None;
            }
            // Only the time on the clock where the zip was made. Nothing is sorted by it.
            // 1980 is where that clock begins: it says nothing.
            let written = entry.last_modified().filter(|t| t.year() > 1980);
            let written = written.and_then(|t| {
                let number = |n: u8| i8::try_from(n).ok();
                let day = jiff::civil::Date::new(
                    i16::try_from(t.year()).ok()?,
                    number(t.month())?,
                    number(t.day())?,
                );
                let [h, m, s] = [t.hour(), t.minute(), t.second()].map(number);
                let time = jiff::civil::Time::new(h?, m?, s?, 0);
                clock.moment(day.ok()?.to_datetime(time.ok()?))
            });
            Some(Entry {
                path: parts.join("\\"),
                bytes: entry.size().min(BIGGEST),
                modified: written.map_or(0, jiff::Timestamp::as_millisecond),
                inside: InZip {
                    zip: Arc::clone(self),
                    at,
                },
            })
        });
        files.collect()
    }
}

impl InZip {
    fn read<T>(&self, with: impl FnOnce(&mut dyn Read) -> T) -> io::Result<T> {
        let entry = self.zip.list.entry(self.at)?;
        let left = entry.size();
        let mut file = BufReader::with_capacity(PIECE, self.zip.file.clone());
        let from = entry.with_reader(&mut file, ZipReadOptions::new())?;
        Ok(with(&mut Exactly { from, left }))
    }
}

impl std::fmt::Debug for InZip {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "InZip({})", self.at)
    }
}

/// Reads as much as the zip says there is. One that goes on for longer isn't what it says: a few
/// kilobytes can be made to unpack until the disk is full.
struct Exactly<R> {
    from: R,
    left: u64,
}

impl<R: Read> Read for Exactly<R> {
    fn read(&mut self, piece: &mut [u8]) -> io::Result<usize> {
        // At the end, too: that is when the zip's own check of the whole file is made.
        let n = self.from.read(piece)?;
        let wrong = if n == 0 {
            self.left > 0 && !piece.is_empty()
        } else {
            n as u64 > self.left
        };
        if wrong {
            return Err(io::ErrorKind::InvalidData.into());
        }
        self.left -= n as u64;
        Ok(n)
    }
}

/// One open file read by several threads at once, each at its own place in it.
#[derive(Clone)]
struct Shared {
    file: Arc<File>,
    at: u64,
    long: u64,
}

impl Read for Shared {
    fn read(&mut self, piece: &mut [u8]) -> io::Result<usize> {
        let n = self.file.seek_read(piece, self.at)?;
        self.at += n as u64;
        Ok(n)
    }
}

impl Seek for Shared {
    fn seek(&mut self, to: SeekFrom) -> io::Result<u64> {
        let to = match to {
            SeekFrom::Start(at) => Some(at),
            SeekFrom::End(by) => self.long.checked_add_signed(by),
            SeekFrom::Current(by) => self.at.checked_add_signed(by),
        };
        self.at = to.ok_or(io::ErrorKind::InvalidInput)?;
        Ok(self.at)
    }
}
