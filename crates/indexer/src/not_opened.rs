//! What couldn't be opened, by name, so that whoever brought it knows which it was. The names are the family's own:
//! they are for the screen, and are never written down.

use std::ffi::OsStr;
use std::fmt;
use std::path::Path;

use serde::Serialize;

use crate::look::is_zip;

/// Why something couldn't be opened. The page has a few plain words for each (`notOpened.ts`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Why {
    /// Empty, cut off, or not a photo or movie at all.
    Damaged,
    /// Windows couldn't read it: another program holds it, it is gone, or its download failed. Or another
    /// program didn't let go of its copy in the box, or took that away.
    Unreadable,
    /// Larger than any real photo.
    TooLarge,
    /// It needs the helper, which isn't there or couldn't open it.
    WontOpen,
    /// The helper was still at it after longer than any real movie takes.
    TooLong,
    /// A kind that will be opened one day, by its name alone: nobody tried.
    Later,
    /// A kind nobody has planned to open, by its name alone.
    OtherKind,
    /// A zip in a zip. Nothing is unpacked, so nobody can say what is in it.
    ZipInZip,
    /// A zip that wouldn't open: most often a download that was cut off.
    Zip,
    /// A folder Windows wouldn't let us look into.
    Folder,
}

impl Why {
    /// Whether many photos may be missing with this one.
    pub(crate) fn is_of_many(self) -> bool {
        matches!(self, Why::Zip | Why::Folder)
    }
}

/// Something that couldn't be opened, as the page tells of it: its name and its folder's, never where that lies.
#[derive(Clone, PartialEq, Eq, Serialize)]
pub struct NotOpened {
    /// Without its ending, as Windows shows it.
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub folder: Option<String>,
    pub why: Why,
}

/// Printed, it gives no name away.
impl fmt::Debug for NotOpened {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "NotOpened({:?})", self.why)
    }
}

impl NotOpened {
    pub(crate) fn file(path: &Path, in_zip: bool, why: Why) -> Self {
        Self {
            name: path.file_stem().map(text).unwrap_or_default(),
            folder: folder_of(path, in_zip),
            why,
        }
    }

    pub(crate) fn folder(path: &Path) -> Self {
        // A whole drive has no name but its letter.
        let drive = || {
            let whole = path.to_string_lossy();
            let whole = whole.trim_start_matches(r"\\?\").trim_end_matches('\\');
            whole.to_owned()
        };
        Self {
            name: path.file_name().map_or_else(drive, text),
            folder: folder_of(path, false),
            why: Why::Folder,
        }
    }
}

/// The name of the folder something is directly in. A zip counts as one, without its ending.
pub(crate) fn folder_of(path: &Path, in_zip: bool) -> Option<String> {
    let folder = path.parent()?;
    let name = if in_zip && is_zip(folder) {
        folder.file_stem()
    } else {
        folder.file_name()
    };
    name.map(text)
}

fn text(name: &OsStr) -> String {
    name.to_string_lossy().into_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_has_the_name_windows_shows_and_never_a_path() {
        let is = |name: &str, folder: Option<&str>| (name.to_owned(), folder.map(str::to_owned));
        for (path, in_zip, want) in [
            (
                r"C:\Users\mom\Summer 2019\IMG_2041.HEIC",
                false,
                is("IMG_2041", Some("Summer 2019")),
            ),
            (
                r"D:\St. Louis Jr.\a.b.jpg",
                false,
                is("a.b", Some("St. Louis Jr.")),
            ),
            (
                r"D:\takeout-001.zip\one.jpg",
                true,
                is("one", Some("takeout-001")),
            ),
            (r"E:\one.jpg", false, is("one", None)),
        ] {
            let n = NotOpened::file(Path::new(path), in_zip, Why::Damaged);
            assert_eq!(format!("{n:?}"), "NotOpened(Damaged)");
            assert_eq!((n.name, n.folder), want);
        }
        for (path, want) in [
            (r"\\?\D:\Photos\Mr. Green", is("Mr. Green", Some("Photos"))),
            (r"\\?\E:\", is("E:", None)),
        ] {
            let n = NotOpened::folder(Path::new(path));
            assert_eq!((n.name, n.folder), want);
        }
    }
}
