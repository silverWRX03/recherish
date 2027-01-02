//! Writing to the disk so that a crash or a power cut leaves what was there before or what was meant
//! to be there, never half (S7), and never following a link out of a box.

use std::fs::{self, File, OpenOptions};
use std::io::{self, BufReader, Write};
use std::os::windows::ffi::OsStrExt;
use std::os::windows::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};
#[cfg(test)]
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use windows_sys::Win32::Foundation::{
    ERROR_ACCESS_DENIED, ERROR_LOCK_VIOLATION, ERROR_SHARING_VIOLATION,
};
use windows_sys::Win32::Storage::FileSystem::{
    FILE_FLAG_SEQUENTIAL_SCAN, FILE_SHARE_DELETE, FILE_SHARE_READ, FILE_SHARE_WRITE,
    GetDiskFreeSpaceExW, MOVE_FILE_FLAGS, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH,
    MoveFileExW,
};

#[cfg(test)]
type Hook = Arc<dyn Fn(&'static str) -> io::Result<()> + Send + Sync>;
#[cfg(test)]
type Drives = Arc<dyn Fn(&Path) -> io::Result<()> + Send + Sync>;
#[cfg(test)]
type Free = Arc<dyn Fn(&Path) -> u64 + Send + Sync>;

/// Always left free on each drive, so that Windows and everything else stay well.
pub const SPARE: u64 = 2 << 30;

/// The ending of a file that isn't finished yet.
pub(crate) const NEW: &str = "new";

/// The disk. Tests can be told of every step of a write, and stop it there.
#[derive(Clone, Default)]
pub(crate) struct Disk {
    #[cfg(test)]
    pub hook: Option<Hook>,
    /// Takes the place of a drive that is slow, or away.
    #[cfg(test)]
    pub drives: Option<Drives>,
    /// How many bytes are free, for a drive that is nearly full.
    #[cfg(test)]
    pub free: Option<Free>,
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

    /// A drive is asked for what is in a folder.
    #[cfg_attr(not(test), allow(clippy::unused_self, clippy::unnecessary_wraps))]
    pub fn asked(&self, _folder: &Path) -> io::Result<()> {
        #[cfg(test)]
        if let Some(drives) = &self.drives {
            drives(_folder)?;
        }
        Ok(())
    }

    /// Whether so many bytes more can be put on the drive `folder` is on, and enough is left free. The folder may not
    /// be made yet. A drive that can't be asked may still have room: writing will tell.
    pub fn has_room(&self, folder: &Path, bytes: u64) -> bool {
        #[cfg(test)]
        if let Some(free) = &self.free {
            return free(folder) >= bytes.saturating_add(SPARE);
        }
        let there = folder.ancestors().find(|p| p.is_dir());
        let free = there.and_then(|there| free_on(there).ok());
        free.is_none_or(|free| free >= bytes.saturating_add(SPARE))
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
        match patiently(|| fs::remove_file(path)) {
            Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e),
            _ => {}
        }
        self.step("before the new file")?;
        let mut file = patiently(|| OpenOptions::new().write(true).create_new(true).open(path))?;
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
pub fn patiently<T>(attempt: impl FnMut() -> io::Result<T>) -> io::Result<T> {
    patiently_for(Duration::from_millis(630), &|| false, attempt)
}

/// How long to be patient with one file of many, that nobody sits and waits for.
pub const A_WHILE: Duration = Duration::from_secs(10);
/// How long to be patient with something that took minutes to make.
pub const A_MINUTE: Duration = Duration::from_secs(60);

/// The same, but it gives up only after so `long`, or as soon as it is `stopped`: for what would be a loss. A
/// program that keeps a folder online may read a large file in it for much longer than a moment.
pub fn patiently_for<T>(
    long: Duration,
    stopped: &dyn Fn() -> bool,
    mut attempt: impl FnMut() -> io::Result<T>,
) -> io::Result<T> {
    let mut wait = Duration::from_millis(10);
    // Only what was waited here counts: a PC that sleeps in between doesn't use it up.
    let mut waited = Duration::ZERO;
    loop {
        match attempt() {
            Err(e) if is_held(&e) && waited < long && !stopped() => {
                wait = wait.min(long.saturating_sub(waited));
                thread::sleep(wait);
                waited += wait;
                // Never so long that "Stop" seems not to be heard.
                wait = (wait * 2).min(Duration::from_millis(250));
            }
            done => return done,
        }
    }
}

/// Makes sure that a file another program wrote, or Windows copied, has truly reached the disk. It has to be opened
/// to be written to for that, which can't be done while a virus checker reads it.
pub fn safely_there(path: &Path, stopped: &dyn Fn() -> bool) -> io::Result<()> {
    let open = || File::options().write(true).open(path);
    patiently_for(A_MINUTE, stopped, open)?.sync_all()
}

/// Whether another program has it just now. Windows says the same of a place nobody may write to.
pub fn is_held(e: &io::Error) -> bool {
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

/// How many bytes are free for this person on the drive a folder is on.
fn free_on(folder: &Path) -> io::Result<u64> {
    let folder = wide(folder)?;
    let mut free = 0;
    let none = std::ptr::null_mut();
    // SAFETY: the name ends in a zero, and the numbers not wanted may be null.
    if unsafe { GetDiskFreeSpaceExW(folder.as_ptr(), &raw mut free, none, none) } == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(free)
}

/// Opens one of the person's own files: only to read, and leaving other programs free to use it.
pub fn open_source(path: &Path) -> io::Result<File> {
    OpenOptions::new()
        .read(true)
        .share_mode(FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE)
        .custom_flags(FILE_FLAG_SEQUENTIAL_SCAN)
        .open(path)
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

#[cfg(test)]
mod tests {
    use std::cell::Cell;
    use std::time::Instant;

    use super::*;
    use crate::testing::hold;

    fn held<T>() -> io::Result<T> {
        Err(io::Error::from_raw_os_error(32))
    }

    #[test]
    fn it_waits_as_long_as_it_was_told_to() {
        let let_go = |after: u64| {
            let begun = Instant::now();
            move || {
                if begun.elapsed() < Duration::from_millis(after) {
                    held()
                } else {
                    Ok(())
                }
            }
        };
        let long = Duration::from_secs(5);
        assert!(patiently(let_go(200)).is_ok());
        assert!(patiently(let_go(60_000)).is_err());
        assert!(patiently_for(long, &|| false, let_go(1000)).is_ok());
        // Anything else isn't waited for.
        let tried = Cell::new(0);
        let gone = patiently_for(long, &|| false, || {
            tried.set(tried.get() + 1);
            Err::<(), _>(io::ErrorKind::NotFound.into())
        });
        assert_eq!((gone.is_err(), tried.get()), (true, 1));
    }

    #[test]
    fn a_save_waits_for_what_the_last_one_left_behind() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("project.json");
        let left = beside(&path, NEW);
        fs::write(&left, "half").unwrap();
        let reads = hold(&left, true, 200);
        Disk::default().write_whole(&path, b"her box").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"her box");
        assert!(!left.exists());
        reads.join().unwrap();
    }

    #[test]
    fn a_file_somebody_reads_is_made_safe_when_they_are_done() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("a movie.mp4");
        fs::write(&path, "her story").unwrap();
        // Longer than a moment.
        let reads = hold(&path, false, 1500);
        assert!(File::options().write(true).open(&path).is_err());
        safely_there(&path, &|| false).unwrap();
        reads.join().unwrap();
        let reads = hold(&path, false, 200);
        assert!(safely_there(&path, &|| true).is_err());
        reads.join().unwrap();
    }

    #[test]
    fn it_ends_at_once_when_it_is_stopped() {
        let begun = Instant::now();
        let stopped = || begun.elapsed() > Duration::from_millis(100);
        assert!(patiently_for(A_MINUTE, &stopped, held::<()>).is_err());
        assert!(begun.elapsed() < Duration::from_secs(5));
    }
}
