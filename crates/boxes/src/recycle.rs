//! Throwing a box away: into the Recycle Bin, where it can still be had back.

use std::ffi::c_void;
use std::io;
use std::os::windows::ffi::OsStrExt;
use std::path::{Component, Path, Prefix};

use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;
use windows_sys::Win32::UI::Shell::{
    FO_DELETE, FOF_ALLOWUNDO, FOF_NO_UI, FOF_WANTNUKEWARNING, SHFILEOPSTRUCTW, SHFileOperationW,
};

/// Where a box goes when it is thrown away. After `Ok`, the folder must be gone from where it was.
pub trait Bin {
    fn take(&self, folder: &Path) -> io::Result<()>;
}

/// The Windows Recycle Bin.
///
/// `SHFileOperationW` through `windows-sys`, which the crate needs anyway: the `trash` crate is no
/// longer looked after. Windows deletes for good, without a word, whatever a bin can't hold, so
/// drives that have no bin are refused, and for a box too big for the bin Windows asks first.
#[derive(Clone, Copy, Debug, Default)]
pub struct RecycleBin {
    /// The app's window (its `HWND`), for Windows to put that question over. 0 for none.
    pub window: isize,
}

const DRIVE_FIXED: u32 = 3;

impl Bin for RecycleBin {
    fn take(&self, folder: &Path) -> io::Result<()> {
        let folder = std::path::absolute(folder)?;
        // The shell doesn't read the `\\?\` form; both forms of a drive's letter are the same place.
        let letter = match folder.components().next() {
            Some(Component::Prefix(p)) => match p.kind() {
                Prefix::Disk(d) | Prefix::VerbatimDisk(d) => char::from(d),
                _ => return Err(io::Error::other("not on a drive of this PC")),
            },
            _ => return Err(io::ErrorKind::InvalidInput.into()),
        };
        let root: Vec<u16> = format!("{letter}:\\\0").encode_utf16().collect();
        // SAFETY: nul-terminated, and lives until the call returns.
        if unsafe { GetDriveTypeW(root.as_ptr()) } != DRIVE_FIXED {
            return Err(io::Error::other("this drive has no Recycle Bin"));
        }

        let mut from: Vec<u16> = folder.as_os_str().encode_wide().collect();
        if from.starts_with(&"\\\\?\\".encode_utf16().collect::<Vec<_>>()) {
            from.drain(..4);
        }
        if from.contains(&0) {
            return Err(io::ErrorKind::InvalidInput.into());
        }
        // A list of names, ended by an empty one.
        from.extend([0, 0]);
        let flags = FOF_ALLOWUNDO | FOF_NO_UI | FOF_WANTNUKEWARNING;
        let mut operation = SHFILEOPSTRUCTW {
            hwnd: self.window as *mut c_void,
            wFunc: FO_DELETE,
            pFrom: from.as_ptr(),
            fFlags: u16::try_from(flags).map_err(io::Error::other)?,
            ..Default::default()
        };
        // SAFETY: the list ends in two nuls and lives until the call returns, and the fields left
        // out are allowed to be null.
        let code = unsafe { SHFileOperationW(&raw mut operation) };
        // These codes are the shell's own, older than Windows' error numbers.
        if code != 0 {
            return Err(io::Error::other(format!("shell error {code:#x}")));
        }
        if operation.fAnyOperationsAborted != 0 {
            return Err(io::Error::other("stopped"));
        }
        Ok(())
    }
}
