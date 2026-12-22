//! Writing to the disk so that a crash or a power cut leaves what was there before or what was meant
//! to be there, never half (S7), and never following a link out of a box.

use std::fs::{self, File, OpenOptions};
use std::io::{self, BufReader, Write};
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
#[cfg(test)]
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use windows_sys::Win32::Foundation::{
    ERROR_ACCESS_DENIED, ERROR_LOCK_VIOLATION, ERROR_SHARING_VIOLATION,
};
use windows_sys::Win32::Storage::FileSystem::{
    MOVE_FILE_FLAGS, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH, MoveFileExW,
};

#[cfg(test)]
type Hook = Arc<dyn Fn(&'static str) -> io::Result<()> + Send + Sync>;

/// The ending of a file that isn't finished yet.
pub(crate) const NEW: &str = "new";

/// The disk. Tests can be told of every step of a write, and stop it there.
#[derive(Clone, Default)]
pub(crate) struct Disk {
    #[cfg(test)]
    pub hook: Option<Hook>,
}

impl Disk {
    #[cfg_attr(not(test), allow(clippy::unused_self, clippy::unnecessary_wraps))]
    pub fn step(&self, _reached: &'static str) -> io::Result<()> {
        #[cfg(test)]
        if let Some(hook) = &self.hook {
            hook(_reached)?;
        }
        Ok(())
    }

    /// Writes a whole file beside the old one, makes sure it reached the disk, and swaps it in.
    pub fn write_whole(&self, path: &Path, bytes: &[u8]) -> io::Result<()> {
        let new = beside(path, NEW);
        let done = self
            .write_flushed(&new, bytes)
            .and_then(|()| self.swap_in(&new, path));
        if done.is_err() {
            let _ = fs::remove_file(&new);
        }
        done
    }

    fn write_flushed(&self, path: &Path, bytes: &[u8]) -> io::Result<()> {
        // What a crash left behind goes first, so the file is always ours and never a link.
        match fs::remove_file(path) {
            Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e),
            _ => {}
        }
        self.step("before the new file")?;
        let mut file = OpenOptions::new().write(true).create_new(true).open(path)?;
        self.step("new file made")?;
        let (first, rest) = bytes.split_at(bytes.len() / 2);
        file.write_all(first)?;
        self.step("half written")?;
        file.write_all(rest)?;
        self.step("written")?;
        file.sync_all()?;
        self.step("on the disk")
    }

    /// Puts a finished file in the place of the old one, in one move.
    ///
    /// `MoveFileExW`, not `ReplaceFileW`: on one drive this is a single rename, which the drive's own
    /// journal makes all or nothing. `ReplaceFileW` works in several steps and can stop between them
    /// with no file under the name at all. Write-through: it returns once the move is on the disk.
    pub fn swap_in(&self, new: &Path, path: &Path) -> io::Result<()> {
        allow_writing(path);
        patiently(|| {
            move_file(
                new,
                path,
                MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
            )
        })?;
        self.step("swapped in")
    }

    /// Gives a finished file or folder its name, only if nothing has it yet.
    pub fn move_new(&self, from: &Path, to: &Path) -> io::Result<()> {
        if fs::symlink_metadata(to).is_ok() {
            return Err(io::ErrorKind::AlreadyExists.into());
        }
        patiently(|| move_file(from, to, MOVEFILE_WRITE_THROUGH))?;
        self.step("in its place")
    }

    /// Copies one file's contents and makes sure they reached the disk: the stick it came from may be
    /// gone in a minute. The file's date comes too; its other marks (read-only, hidden) don't.
    pub fn copy_file(&self, from: &Path, to: &Path) -> io::Result<()> {
        let source = File::open(from)?;
        let modified = source.metadata().and_then(|m| m.modified());
        let mut copy = OpenOptions::new().write(true).create_new(true).open(to)?;
        self.step("copy begun")?;
        io::copy(&mut BufReader::with_capacity(1 << 20, source), &mut copy)?;
        if let Ok(modified) = modified {
            let _ = copy.set_modified(modified);
        }
        copy.sync_all()?;
        self.step("copy made")
    }
}

/// `project.json` → `project.json.new`.
pub(crate) fn beside(path: &Path, ending: &str) -> PathBuf {
    let mut name = path.as_os_str().to_owned();
    name.push(".");
    name.push(ending);
    name.into()
}

/// A folder that is really there: not missing, not a file, not a link or junction to somewhere else.
pub(crate) fn is_real_folder(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|m| m.is_dir())
}

/// The same for a file.
pub(crate) fn is_real_file(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|m| m.is_file())
}

/// Whether the disk itself couldn't read a file back, as opposed to the file being missing, in use or
/// not ours to open. (CRC error, device error, damaged file or folder, damaged disk.)
pub(crate) fn is_worn(e: &io::Error) -> bool {
    matches!(e.raw_os_error(), Some(23 | 483 | 1117 | 1392 | 1393))
}

/// Boxes copied from a disc or by some backup programs come marked read-only.
fn allow_writing(path: &Path) {
    if let Ok(meta) = fs::symlink_metadata(path)
        && meta.is_file()
        && meta.permissions().readonly()
    {
        let mut permissions = meta.permissions();
        #[allow(clippy::permissions_set_readonly_false)] // Windows only: it clears one mark.
        permissions.set_readonly(false);
        let _ = fs::set_permissions(path, permissions);
    }
}

/// Virus checkers and sync programs hold a new file for a moment; that must not lose a save. Gives up
/// after two thirds of a second.
pub(crate) fn patiently<T>(mut attempt: impl FnMut() -> io::Result<T>) -> io::Result<T> {
    let mut wait = Duration::from_millis(10);
    loop {
        match attempt() {
            Err(e) if is_held(&e) && wait < Duration::from_millis(600) => {
                thread::sleep(wait);
                wait *= 2;
            }
            done => return done,
        }
    }
}

fn is_held(e: &io::Error) -> bool {
    let held = [
        ERROR_ACCESS_DENIED,
        ERROR_SHARING_VIOLATION,
        ERROR_LOCK_VIOLATION,
    ];
    e.raw_os_error()
        .and_then(|code| u32::try_from(code).ok())
        .is_some_and(|code| held.contains(&code))
}

fn move_file(from: &Path, to: &Path, flags: MOVE_FILE_FLAGS) -> io::Result<()> {
    let (from, to) = (wide(from)?, wide(to)?);
    // SAFETY: both are nul-terminated and live until the call returns.
    let moved = unsafe { MoveFileExW(from.as_ptr(), to.as_ptr(), flags) };
    if moved == 0 {
        Err(io::Error::last_os_error())
    } else {
        Ok(())
    }
}

/// A path as Windows wants it, in the form that has no 260-letter limit.
fn wide(path: &Path) -> io::Result<Vec<u16>> {
    let whole: Vec<u16> = std::path::absolute(path)?
        .as_os_str()
        .encode_wide()
        .collect();
    let slashes = [u16::from(b'\\'); 2];
    let long = if whole.starts_with(&"\\\\?\\".encode_utf16().collect::<Vec<_>>()) {
        whole
    } else if let Some(share) = whole.strip_prefix(&slashes) {
        "\\\\?\\UNC\\"
            .encode_utf16()
            .chain(share.iter().copied())
            .collect()
    } else {
        "\\\\?\\".encode_utf16().chain(whole).collect()
    };
    if long.contains(&0) {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    Ok(long.into_iter().chain([0]).collect())
}
