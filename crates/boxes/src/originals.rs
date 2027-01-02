//! Copying a photo or movie into a box. It gets its name from what is in it, is written once, and is
//! never changed after that (invariant 3).

use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::disk::{Disk, is_real_file, is_real_folder, patiently};
use crate::error::{Doing, Error, Result};
use crate::names::file_name;

/// Where originals lie in a box.
pub(crate) const FOLDER: [&str; 2] = ["media", "originals"];
const PREFIX: &str = ".incoming-";
/// What `crates/indexer` begins its half-written files with.
const ADDING: &str = ".adding-";
const SUFFIX: &str = ".part";

/// A photo or movie on its way into a box. Write its bytes, in as many pieces as they come, then
/// [`finish`](Self::finish). Dropped before that, it leaves nothing behind.
pub struct Incoming {
    disk: Disk,
    folder: PathBuf,
    part: PathBuf,
    /// Open until the file is finished or let go: Windows won't move or remove an open file.
    file: Option<File>,
    hash: Sha256,
    size: u64,
}

/// A photo or movie that is in the box.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Original {
    /// Such as `a0123456789abcdef0123.jpg`: `a`, the start of the fingerprint, and the ending.
    pub file_name: String,
    /// SHA-256, lowercase, as `contentHash` in the box's file.
    pub content_hash: String,
    pub size: u64,
    /// Whether the box had it already. Then nothing was written.
    pub already_there: bool,
}

/// A box's folder for its originals, made if it isn't there yet.
pub(crate) fn make_folder(home: &Path) -> Result<PathBuf> {
    make_folder_for(home, FOLDER)
}

/// The same for another of our folders in a box.
pub(crate) fn make_folder_for(home: &Path, parts: [&str; 2]) -> Result<PathBuf> {
    let mut folder = home.to_owned();
    for part in parts {
        folder.push(part);
        match fs::create_dir(&folder) {
            Err(e) if e.kind() != io::ErrorKind::AlreadyExists => {
                return Err(e).doing("making a folder in the box");
            }
            _ if !is_real_folder(&folder) => return Err(Error::Link),
            _ => {}
        }
    }
    Ok(folder)
}

impl Incoming {
    /// `home` is the box's folder.
    pub(crate) fn begin(disk: &Disk, home: &Path) -> Result<Self> {
        Self::in_folder(disk, make_folder(home)?)
    }

    /// Into a folder that is there already.
    pub(crate) fn in_folder(disk: &Disk, folder: PathBuf) -> Result<Self> {
        let part = folder.join(passing_name());
        let file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&part)
            .doing("copying into the box")?;
        Ok(Self {
            disk: disk.clone(),
            folder,
            part,
            file: Some(file),
            hash: Sha256::new(),
            size: 0,
        })
    }

    /// Where [`finish`](Self::finish) will put it.
    pub(crate) fn place(&self, extension: &str) -> PathBuf {
        let content_hash = hex(&self.hash.clone().finalize());
        self.folder
            .join(name_for(&content_hash, &extension.to_ascii_lowercase()))
    }

    /// Puts the file in the box under the name its contents give it. `extension` is the original's
    /// own, without the dot.
    pub fn finish(mut self, extension: &str) -> Result<Original> {
        let content_hash = self.fingerprint();
        let name = name_for(&content_hash, &extension.to_ascii_lowercase());
        self.put_down(name, content_hash)
    }

    /// The same, for a caller that has worked out the name itself. It must be the right one.
    pub fn finish_as(mut self, name: &str) -> Result<Original> {
        let content_hash = self.fingerprint();
        let extension = name.rsplit('.').next().unwrap_or_default();
        if name != name_for(&content_hash, extension) {
            return Err(Error::WrongFingerprint);
        }
        self.put_down(name.to_owned(), content_hash)
    }

    fn fingerprint(&mut self) -> String {
        hex(&self.hash.finalize_reset())
    }

    fn put_down(mut self, name: String, content_hash: String) -> Result<Original> {
        let place = self.folder.join(file_name(&name)?);
        if let Some(file) = self.file.take() {
            file.sync_all().doing("copying into the box")?;
        }
        let already_there = match self.disk.move_new(&self.part, &place) {
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => true,
            done => done.map(|()| false).doing("copying into the box")?,
        };
        if !is_real_file(&place) {
            return Err(Error::Link);
        }
        Ok(Original {
            file_name: name,
            content_hash,
            size: self.size,
            already_there,
        })
    }
}

/// What a file is called until it is whole. [`is_leftover`] knows it again.
pub(crate) fn passing_name() -> String {
    format!("{PREFIX}{}{SUFFIX}", Uuid::new_v4())
}

pub(crate) fn hex(hash: &[u8]) -> String {
    hash.iter().map(|b| format!("{b:02x}")).collect()
}

/// As importer.ts names them.
pub(crate) fn name_for(content_hash: &str, extension: &str) -> String {
    format!("a{}.{extension}", &content_hash[..20])
}

impl Write for Incoming {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let file = self.file.as_mut().ok_or(io::ErrorKind::BrokenPipe)?;
        let written = file.write(bytes)?;
        self.hash.update(&bytes[..written]);
        self.size += written as u64;
        Ok(written)
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl Drop for Incoming {
    fn drop(&mut self) {
        self.file = None;
        let _ = patiently(|| fs::remove_file(&self.part));
    }
}

/// Clears what a crash left in an originals folder.
pub(crate) fn sweep(folder: &Path) {
    for file in fs::read_dir(folder).into_iter().flatten().flatten() {
        if file.file_name().to_str().is_some_and(is_leftover) {
            let _ = fs::remove_file(file.path());
        }
    }
}

/// Whether a file is what an [`Incoming`], or adding from the PC (`crates/indexer`), leaves when the
/// PC stops under it.
pub(crate) fn is_leftover(name: &str) -> bool {
    let Some(name) = name.strip_suffix(SUFFIX) else {
        return false;
    };
    name.starts_with(ADDING)
        || name
            .strip_prefix(PREFIX)
            .is_some_and(|id| Uuid::try_parse(id).is_ok())
}
