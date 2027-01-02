//! Reading a file and fingerprinting it, in one read, and copying it into the box if that is wanted.

use std::collections::HashSet;
use std::fs;
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::time::Duration;

use boxes::{patiently, patiently_for};
use sha2::{Digest, Sha256};

use crate::room::Disk;
use crate::source::Source;

const PIECE: usize = 1024 * 1024;
const PART: &str = ".adding-";

/// Why a copy wasn't made.
#[derive(Debug)]
pub(crate) enum NotCopied {
    /// The person's file couldn't be read: this one is turned away, and the rest go on.
    Reading,
    /// The copy couldn't be written: the disk is full or gone, and nothing more will go in.
    Writing(io::Error),
    Stopped,
}

/// How long to wait for a virus checker, or a program that keeps the folder online, to let go of a new file.
pub(crate) struct Wait<'a> {
    pub long: Duration,
    pub stopped: &'a dyn Fn() -> bool,
}

/// A file on its way in, under a name of its own. It is thrown away unless it is kept, so a stop
/// at any point leaves no half file behind.
pub(crate) struct Part {
    path: PathBuf,
    kept: bool,
}

impl Part {
    pub fn in_folder(folder: &Path) -> Self {
        static NEXT: AtomicU64 = AtomicU64::new(0);
        let n = NEXT.fetch_add(1, Relaxed);
        Part {
            path: folder.join(format!("{PART}{}-{n}.part", std::process::id())),
            kept: false,
        }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Swaps it in under its real name. Another program may hold it, as it is new: that is waited for.
    pub fn keep(mut self, name: &Path, wait: &Wait) -> io::Result<()> {
        patiently_for(wait.long, wait.stopped, || fs::rename(&self.path, name))?;
        self.kept = true;
        Ok(())
    }
}

impl Drop for Part {
    fn drop(&mut self) {
        if !self.kept {
            let _ = patiently(|| fs::remove_file(&self.path));
        }
    }
}

/// Clears away what a crash or a power cut left half made. Nothing this run is making is touched.
pub(crate) fn sweep(folder: &Path) {
    let ours = format!("{PART}{}-", std::process::id());
    for entry in fs::read_dir(folder).into_iter().flatten().flatten() {
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if name.starts_with(PART) && name.ends_with(".part") && !name.starts_with(&ours) {
            let _ = fs::remove_file(entry.path());
        }
    }
}

/// How large each file in a folder is.
pub(crate) fn sizes_in(folder: &Path) -> HashSet<u64> {
    let entries = fs::read_dir(folder).into_iter().flatten().flatten();
    entries
        .filter_map(|e| e.metadata().ok())
        .filter(fs::Metadata::is_file)
        .map(|m| m.len())
        .collect()
}

/// Copies a file and gives its fingerprint, in one read. In several pieces, they become one.
pub(crate) fn copy(
    from: &[Source],
    to: &Part,
    disk: &dyn Disk,
    stopped: &dyn Fn() -> bool,
) -> Result<String, NotCopied> {
    let mut file = disk.create(to.path()).map_err(NotCopied::Writing)?;
    let hash = read_through(from, stopped, |piece| file.write_all(piece))?;
    file.finish(true).map_err(NotCopied::Writing)?;
    Ok(hash)
}

/// A file's fingerprint alone.
pub(crate) fn fingerprint(
    from: &[Source],
    stopped: &dyn Fn() -> bool,
) -> Result<String, NotCopied> {
    read_through(from, stopped, |_| Ok(()))
}

/// All of a file, for one that isn't long, and its fingerprint.
pub(crate) fn read_whole(
    from: &[Source],
    long: u64,
    stopped: &dyn Fn() -> bool,
) -> Result<(Vec<u8>, String), NotCopied> {
    let mut all = Vec::with_capacity(usize::try_from(long).unwrap_or_default());
    let hash = read_through(from, stopped, |piece| {
        all.extend_from_slice(piece);
        Ok(())
    })?;
    Ok((all, hash))
}

/// Reads a file to its end and gives its fingerprint: the SHA-256 of all of it, in lowercase hex, as
/// `fingerprint` in sha256.ts gives it.
fn read_through(
    from: &[Source],
    stopped: &dyn Fn() -> bool,
    mut each: impl FnMut(&[u8]) -> io::Result<()>,
) -> Result<String, NotCopied> {
    let mut sha = Sha256::new();
    let mut piece = vec![0; PIECE];
    let mut through = |file: &mut dyn Read| {
        loop {
            if stopped() {
                return Err(NotCopied::Stopped);
            }
            let n = match file.read(&mut piece) {
                Ok(0) => return Ok(()),
                Ok(n) => n,
                Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
                Err(_) => return Err(NotCopied::Reading),
            };
            sha.update(&piece[..n]);
            each(&piece[..n]).map_err(NotCopied::Writing)?;
        }
    };
    for file in from {
        file.read(&mut through).map_err(|_| NotCopied::Reading)??;
    }
    Ok(hex(&sha.finalize()))
}

/// Writes a file that can always be made again, whole or not at all.
pub(crate) fn write_whole(
    bytes: &[u8],
    name: &Path,
    disk: &dyn Disk,
    wait: &Wait,
) -> io::Result<()> {
    let part = Part::in_folder(name.parent().unwrap_or(Path::new("")));
    let mut file = disk.create(part.path())?;
    file.write_all(bytes)?;
    file.finish(false)?;
    part.keep(name, wait)
}

/// Whether new files can be put in a folder at all: one is, and taken away again.
pub(crate) fn takes_files(folder: &Path, disk: &dyn Disk, wait: &Wait) -> bool {
    // It isn't kept under this name, so it goes again.
    let name = Part::in_folder(folder);
    write_whole(b"-", name.path(), disk, wait).is_ok()
}

/// A file's id in the box, from its fingerprint.
pub(crate) fn asset_id(hash: &str) -> String {
    format!("a{}", &hash[..20])
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::look::Pc;

    #[test]
    fn copies_exactly_and_gives_the_ids_the_browser_gives() {
        let shared = include_str!("../../../fixtures/shared/fingerprints.json");
        let shared: serde_json::Value = serde_json::from_str(shared).unwrap();
        let folder = tempfile::tempdir().unwrap();
        for file in shared["files"].as_array().unwrap() {
            let length = file["length"].as_u64().unwrap();
            let seed = file["seed"].as_u64().unwrap();
            let bytes: Vec<u8> = (0..length)
                .map(|i| (i * 31 + (i >> 8) * 17 + seed) as u8)
                .collect();
            // As one file, and as a disc's recording in two pieces.
            let half = bytes.len() / 2;
            let from = |bytes: &[u8]| {
                let path = folder.path().join(format!("from {}", bytes.len()));
                fs::write(&path, bytes).unwrap();
                Source { path, inside: None }
            };
            let whole = [from(&bytes)];
            let part = Part::in_folder(folder.path());
            let hash = copy(&whole, &part, &Pc, &|| false).unwrap();
            assert_eq!(file["hash"], hash, "{length} bytes");
            assert_eq!(file["id"], asset_id(&hash));
            assert_eq!(fingerprint(&whole, &|| false).unwrap(), hash);
            if half > 0 {
                let first = from(&bytes[..half]);
                fs::rename(&first.path, folder.path().join("first")).unwrap();
                let first = Source {
                    path: folder.path().join("first"),
                    inside: None,
                };
                let pieces = [first, from(&bytes[half..])];
                assert_eq!(fingerprint(&pieces, &|| false).unwrap(), hash);
            }
            let kept = folder.path().join("kept");
            let wait = Wait {
                long: Duration::ZERO,
                stopped: &|| false,
            };
            part.keep(&kept, &wait).unwrap();
            assert!(fs::read(&kept).unwrap() == bytes, "{length} bytes");
        }
    }

    #[test]
    fn a_stop_leaves_nothing_behind() {
        let folder = tempfile::tempdir().unwrap();
        let part = Part::in_folder(folder.path());
        let asked = std::cell::Cell::new(0);
        let stopped = || {
            asked.set(asked.get() + 1);
            asked.get() > 2
        };
        let elsewhere = tempfile::tempdir().unwrap();
        let path = elsewhere.path().join("long");
        fs::write(&path, vec![1; 5 * PIECE]).unwrap();
        let result = copy(&[Source { path, inside: None }], &part, &Pc, &stopped);
        assert!(matches!(result, Err(NotCopied::Stopped)));
        assert!(part.path().exists());
        drop(part);
        assert_eq!(fs::read_dir(folder.path()).unwrap().count(), 0);
    }

    #[test]
    fn clears_away_what_a_crash_left_but_nothing_else() {
        let folder = tempfile::tempdir().unwrap();
        let ours = Part::in_folder(folder.path());
        fs::write(ours.path(), "being made").unwrap();
        for name in [".adding-1-1.part", "a123.jpg", "notes.part"] {
            fs::write(folder.path().join(name), "x").unwrap();
        }
        sweep(folder.path());
        assert!(ours.path().exists());
        assert!(!folder.path().join(".adding-1-1.part").exists());
        assert!(folder.path().join("a123.jpg").exists());
        assert!(folder.path().join("notes.part").exists());
    }
}
