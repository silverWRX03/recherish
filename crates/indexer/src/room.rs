//! Is there room for it all? Asked before anything is added (V6).

use std::fs::{File, OpenOptions};
use std::io::{self, Write};
use std::os::windows::fs::OpenOptionsExt;
use std::path::Path;

use boxes::SPARE;
use windows_sys::Win32::Storage::FileSystem::FILE_SHARE_READ;

use crate::add::{Places, at_once};
use crate::kinds::{Kind, is_movie};
use crate::look::{Found, Incoming, Pc};
use crate::windows::drive_room;

const GB: u64 = 1024 * 1024 * 1024;
/// More than this is said out loud first.
const BIG: u64 = 5 * GB;
/// The three small copies of one photo or movie, taken generously.
const SMALL_COPIES: u64 = 600 * 1024;
/// The two that the table needs of every photo, and one of them once more in the box.
const TABLE_COPIES: u64 = 150 * 1024;
/// The part of a movie that plays, where it needs a working copy.
const MOVIE_COPY: u64 = 25 * 1024 * 1024;

/// How much room there is on a drive.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DriveRoom {
    /// Which drive it is, so that two folders on the same one are counted together.
    pub drive: String,
    pub free: u64,
}

/// A new file being written.
pub trait NewFile: Write + Send {
    /// The whole file is written. `safe` waits until it has truly reached the disk, for what can't be
    /// made again: a power cut a moment later must not leave a photo of zeros.
    fn finish(self: Box<Self>, safe: bool) -> io::Result<()>;
}

/// The drives the box and the cache are on. A trait, so that a test can fill one up.
pub trait Disk: Sync {
    /// The drive `folder` is on. The folder itself may not be made yet.
    fn room(&self, folder: &Path) -> io::Result<DriveRoom>;
    fn create(&self, path: &Path) -> io::Result<Box<dyn NewFile + '_>>;
}

impl Disk for Pc {
    fn room(&self, folder: &Path) -> io::Result<DriveRoom> {
        let (drive, free) = drive_room(folder)?;
        Ok(DriveRoom { drive, free })
    }

    fn create(&self, path: &Path) -> io::Result<Box<dyn NewFile + '_>> {
        let file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .share_mode(FILE_SHARE_READ)
            .open(path)?;
        Ok(Box::new(file))
    }
}

impl NewFile for File {
    fn finish(self: Box<Self>, safe: bool) -> io::Result<()> {
        if safe { self.sync_all() } else { Ok(()) }
    }
}

/// The answer, with how much it all needs in bytes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Room {
    /// Go ahead.
    Fits {
        bytes: u64,
    },
    /// It fits, but it is a lot: say how much, and ask.
    Big {
        bytes: u64,
    },
    /// Not all of it, but the photos alone would fit.
    OnlyPhotosFit {
        bytes: u64,
        photos: u64,
    },
    DoesntFit {
        bytes: u64,
    },
}

/// Adds up what adding all this would take, on the box's drive and the cache's, and compares it with
/// what is free. With `copy_in` everything is copied into the box too. It counts every file, even one that turns out to be in the box already: that is only
/// known once it has been read. Fails only if a drive can't be asked.
pub fn check_room(
    found: &Found,
    places: &Places,
    copy_in: bool,
    disk: &dyn Disk,
) -> io::Result<Room> {
    let box_drive = disk.room(&places.originals)?;
    let cache_drive = disk.room(&places.cache)?;
    let fits = |need: Need| {
        let has = |drive: &DriveRoom, bytes: u64| drive.free >= bytes.saturating_add(SPARE);
        if box_drive.drive == cache_drive.drive {
            has(&box_drive, need.all())
        } else {
            has(&box_drive, need.originals) && has(&cache_drive, need.cache)
        }
    };
    let need = match copy_in {
        true => Need::copied_in,
        false => Need::where_they_lie,
    };
    let all = need(found, &|_| true);
    let photos = need(found, &|kind| kind == Kind::Photo);
    let bytes = all.all();
    Ok(if bytes == 0 {
        Room::Fits { bytes }
    } else if fits(all) {
        if bytes > BIG {
            Room::Big { bytes }
        } else {
            Room::Fits { bytes }
        }
    } else if photos.all() > 0 && photos.all() < bytes && fits(photos) {
        Room::OnlyPhotosFit {
            bytes,
            photos: photos.all(),
        }
    } else {
        Room::DoesntFit { bytes }
    })
}

/// About how much a file's working copy takes, going by what kind it is. It errs on the large side.
fn working_copy(ending: &str, bytes: u64) -> u64 {
    match ending {
        // A JPEG, a fraction of the size of the scan.
        "tif" | "tiff" => bytes / 4,
        ending if is_movie(ending) => bytes.min(MOVIE_COPY),
        _ => 0,
    }
}

#[derive(Clone, Copy, Default)]
struct Need {
    originals: u64,
    cache: u64,
}

impl Need {
    /// Nothing goes into the box. A movie in a zip, or in pieces, is put together for as long as it is looked at.
    fn where_they_lie(found: &Found, wanted: &dyn Fn(Kind) -> bool) -> Self {
        let wanted = || found.files.iter().filter(|f| wanted(f.kind));
        let copies = wanted().map(|f| match f.kind {
            Kind::Photo => TABLE_COPIES,
            Kind::Movie => SMALL_COPIES,
        });
        let apart = |f: &&Incoming| f.inside.is_some() || !f.more.is_empty();
        let movies = wanted().filter(|f| f.kind == Kind::Movie).filter(apart);
        let mut passing: Vec<u64> = movies.map(|f| f.bytes).collect();
        passing.sort_unstable_by(|a, b| b.cmp(a));
        let cache = copies.chain(passing.into_iter().take(at_once()));
        Need {
            originals: 0,
            cache: cache.fold(0, u64::saturating_add),
        }
    }

    fn copied_in(found: &Found, wanted: &dyn Fn(Kind) -> bool) -> Self {
        let mut need = Need::default();
        for f in found.files.iter().filter(|f| wanted(f.kind)) {
            need.originals = need.originals.saturating_add(f.bytes);
            let copies = SMALL_COPIES.saturating_add(working_copy(f.ending, f.bytes));
            need.cache = need.cache.saturating_add(copies);
        }
        need
    }

    fn all(self) -> u64 {
        self.originals.saturating_add(self.cache)
    }
}
