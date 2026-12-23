//! The few things only Windows can say: a file's listing without opening it, and the free room on a
//! drive. All of this crate's unsafe code is here.
#![allow(unsafe_code)]

use std::io;
use std::os::windows::ffi::OsStrExt;
use std::path::{Component, Path, PathBuf};

use windows_sys::Win32::Foundation::INVALID_HANDLE_VALUE;
use windows_sys::Win32::Storage::FileSystem::{
    FILE_ATTRIBUTE_REPARSE_POINT, FindClose, FindFirstFileW, GetDiskFreeSpaceExW,
    GetVolumePathNameW, WIN32_FIND_DATAW,
};

/// What a folder's listing says about one file.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Listed {
    pub attributes: u32,
    pub bytes: u64,
    /// Windows' own count: tenths of a microsecond since 1601.
    pub modified: u64,
    /// A link to somewhere else. A OneDrive file still online is marked in a similar way, but isn't.
    pub link: bool,
}

/// One file's listing. Asking the file itself would open it, and Windows only says "opening this
/// downloads it" in a listing.
pub(crate) fn listed(path: &Path) -> io::Result<Listed> {
    let name = wide(path)?;
    // SAFETY: `name` ends in a zero, `data` is a plain struct for Windows to fill in, and the handle
    // is closed once.
    let data = unsafe {
        let mut data: WIN32_FIND_DATAW = std::mem::zeroed();
        let handle = FindFirstFileW(name.as_ptr(), &mut data);
        if handle == INVALID_HANDLE_VALUE {
            return Err(io::Error::last_os_error());
        }
        FindClose(handle);
        data
    };
    let both = |high: u32, low: u32| (u64::from(high) << 32) | u64::from(low);
    let modified = data.ftLastWriteTime;
    Ok(Listed {
        attributes: data.dwFileAttributes,
        bytes: both(data.nFileSizeHigh, data.nFileSizeLow),
        modified: both(modified.dwHighDateTime, modified.dwLowDateTime),
        link: data.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT != 0
            // The bit that marks a stand-in for another name.
            && data.dwReserved0 & 0x2000_0000 != 0,
    })
}

/// The drive a folder is on, and how many bytes are free there for this person.
pub(crate) fn drive_room(folder: &Path) -> io::Result<(String, u64)> {
    // The folder may not be made yet: its nearest parent that is there is on the same drive.
    let there = std::path::absolute(folder)?;
    let there = there
        .ancestors()
        .find(|p| p.is_dir())
        .ok_or(io::ErrorKind::NotFound)?;
    let name = wide(there)?;
    let mut drive = vec![0u16; name.len().max(260) + 1];
    let mut free = 0u64;
    let size = u32::try_from(drive.len()).map_err(|_| io::ErrorKind::InvalidInput)?;
    // SAFETY: both names end in a zero, `drive` is as long as Windows is told, and the numbers not
    // wanted may be null.
    unsafe {
        if GetVolumePathNameW(name.as_ptr(), drive.as_mut_ptr(), size) == 0 {
            return Err(io::Error::last_os_error());
        }
        if GetDiskFreeSpaceExW(
            name.as_ptr(),
            &mut free,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        ) == 0
        {
            return Err(io::Error::last_os_error());
        }
    }
    let end = drive.iter().position(|&c| c == 0).unwrap_or(drive.len());
    let drive = String::from_utf16_lossy(&drive[..end]).to_uppercase();
    Ok((drive.trim_start_matches(r"\\?\").to_string(), free))
}

/// A path as Windows wants it. Paths past 260 letters need the long form.
fn wide(path: &Path) -> io::Result<Vec<u16>> {
    let full = std::path::absolute(path)?;
    let long = full.as_os_str().encode_wide().count() >= 248;
    let full = if long { long_form(&full) } else { full };
    let mut name: Vec<u16> = full.as_os_str().encode_wide().collect();
    if name.contains(&0) {
        return Err(io::ErrorKind::InvalidInput.into());
    }
    name.push(0);
    Ok(name)
}

/// Windows tidies a path before it opens it: a name loses the dot or the space at its end, and "aux" is
/// taken for a plug at the back of the PC. "Christmas etc." can come from a Mac, a phone or a NAS, and is
/// only found when Windows is told to take its name to the letter.
pub(crate) fn to_the_letter(path: PathBuf) -> PathBuf {
    let is_whole = path.is_absolute() && !path.components().any(|c| c == Component::ParentDir);
    match std::path::absolute(&path) {
        Ok(tidied) if is_whole && tidied != path => {
            long_form(&path.components().collect::<PathBuf>())
        }
        _ => path,
    }
}

fn long_form(path: &Path) -> PathBuf {
    let text = path.as_os_str();
    let starts = |s: &str| {
        let s: Vec<u16> = s.encode_utf16().collect();
        text.encode_wide().take(s.len()).eq(s)
    };
    if starts(r"\\?\") || starts(r"\\.\") {
        return path.to_path_buf();
    }
    let unc = starts(r"\\");
    let mut long = std::ffi::OsString::from(if unc { r"\\?\UNC" } else { r"\\?\" });
    if unc {
        // \\server\share becomes \\?\UNC\server\share.
        let rest: Vec<u16> = text.encode_wide().skip(1).collect();
        long.push(<std::ffi::OsString as std::os::windows::ffi::OsStringExt>::from_wide(&rest));
    } else {
        long.push(text);
    }
    long.into()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn long_paths_take_the_long_form() {
        let form = |s: &str| long_form(Path::new(s)).to_string_lossy().into_owned();
        assert_eq!(form(r"C:\a\b"), r"\\?\C:\a\b");
        assert_eq!(form(r"\\server\share\a"), r"\\?\UNC\server\share\a");
        assert_eq!(form(r"\\?\C:\a"), r"\\?\C:\a");
    }

    #[test]
    fn only_a_name_windows_would_change_is_taken_to_the_letter() {
        let form = |s: &str| to_the_letter(s.into()).to_string_lossy().into_owned();
        assert_eq!(form(r"C:\a\etc.\b.jpg"), r"\\?\C:\a\etc.\b.jpg");
        assert_eq!(form("C:/a/etc./b.jpg"), r"\\?\C:\a\etc.\b.jpg");
        assert_eq!(form(r"\\nas\photos\Jr."), r"\\?\UNC\nas\photos\Jr.");
        for same in [
            r"C:\a\.b\c d..e.jpg",
            "C:/a/b.jpg",
            r"C:\",
            r"C:\a\..\b.",
            r"\\nas\photos",
            r"\\?\C:\a.",
            "a.",
        ] {
            assert_eq!(form(same), same);
        }
    }

    #[test]
    fn a_drive_is_found_for_a_folder_not_made_yet() {
        let temp = std::env::temp_dir();
        let (drive, free) = drive_room(&temp.join("not").join("made").join("yet")).unwrap();
        assert_eq!(drive_room(&temp).unwrap().0, drive);
        assert!(drive.ends_with('\\'), "{drive}");
        assert!(free > 0);
    }
}
