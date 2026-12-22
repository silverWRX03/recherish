//! What Google keeps about each photo, in a small file beside it, when someone downloads everything
//! they have there ("Takeout"). It knows when a photo was taken where the photo itself doesn't, and
//! which ones were thrown away: those come along in the download too.
//!
//! Google names these files in its own way, and cuts long names short. The rules here follow what
//! others have learned from real downloads (immich-go's tests are the best list of them).

use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};

use jiff::Timestamp;
use serde::Deserialize;

use crate::kinds::Kind;
use crate::source::Source;

/// What a note's name says after the photo's own.
const MORE: &str = ".supplemental-metadata";
/// A name this long may have been cut short: Google stops at 46 letters.
const CUT_AT: usize = 44;
/// A note is a page of text at most.
const LONGEST: u64 = 1024 * 1024;
/// The photos a movie or an edited copy may share its note with.
const PHOTOS: [&str; 8] = ["HEIC", "heic", "JPG", "jpg", "JPEG", "jpeg", "PNG", "png"];

/// What Google says about one photo.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Note {
    pub taken: Option<Timestamp>,
    pub uploaded: Option<Timestamp>,
    pub trashed: bool,
}

impl Note {
    /// None if it can't be read, or is some other file.
    pub fn read(from: &Source) -> Option<Self> {
        #[derive(Deserialize)]
        struct Moment {
            timestamp: String,
        }
        #[derive(Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Written {
            photo_taken_time: Option<Moment>,
            creation_time: Option<Moment>,
            #[serde(default)]
            trashed: bool,
        }
        let mut text = Vec::new();
        let read = from.read(|file| file.take(LONGEST).read_to_end(&mut text));
        read.ok()?.ok()?;
        let written: Written = serde_json::from_slice(&text).ok()?;
        let moment = |m: Option<Moment>| {
            let seconds = m?.timestamp.parse().ok()?;
            // Nothing is 0: "not known".
            (seconds != 0).then(|| Timestamp::from_second(seconds).ok())?
        };
        Some(Note {
            taken: moment(written.photo_taken_time),
            uploaded: moment(written.creation_time),
            trashed: written.trashed,
        })
    }
}

/// The notes in what was dropped. `IMG_1.jpg(2).json` is kept as the second `IMG_1.jpg`.
#[derive(Default)]
pub(crate) struct Notes(HashMap<PathBuf, HashMap<(u32, String), Vec<Source>>>);

impl Notes {
    /// Keeps a file that may be one, going by its name.
    pub fn keep(&mut self, source: &Source) -> bool {
        let name = source.path.file_name().unwrap_or_default();
        let name = name.to_string_lossy();
        let Some((name, "json" | "JSON")) = name.rsplit_once('.') else {
            return false;
        };
        let (name, number) = numbered(name).unwrap_or((name, 0));
        let folder = self.0.entry(folder(&source.path)).or_default();
        let same = folder.entry((number, name.to_owned())).or_default();
        same.push(source.clone());
        true
    }

    /// The note about a photo or movie.
    pub fn about(&self, path: &Path, kind: Kind) -> Option<&Source> {
        let folder = self.0.get(&folder(path))?;
        let name = path.file_name()?.to_string_lossy();
        let (stem, ending) = name.rsplit_once('.')?;
        // "IMG_1(2).jpg" is the second "IMG_1.jpg". But it may also have been called that all along.
        let (plain, number) = numbered(stem).unwrap_or((stem, 0));
        let find = |name: &str, number| {
            let full = format!("{name}{MORE}");
            let ends = full.char_indices().map(|(at, _)| at).chain([full.len()]);
            let mut ends: Vec<usize> = ends.filter(|&e| e >= name.len().min(CUT_AT)).collect();
            ends.reverse();
            let notes = ends
                .into_iter()
                .find_map(|end| folder.get(&(number, full[..end].to_owned())))?;
            match notes.as_slice() {
                [one] => Some(one),
                // Two people's downloads dropped together: only the one that lies beside it.
                several => several.iter().find(|n| n.path.parent() == path.parent()),
            }
        };
        let of_photo = |stem: &str| {
            PHOTOS
                .iter()
                .find_map(|photo| find(&format!("{stem}.{photo}"), number))
        };
        find(&name, 0)
            .or_else(|| find(&format!("{plain}.{ending}"), number))
            // A Live Photo's movie has none of its own.
            .or_else(|| (kind == Kind::Movie).then(|| of_photo(plain))?)
            // "IMG_1-edited.jpg", in whatever language, and that may be cut short as well.
            .or_else(|| {
                let (first, edited) = plain.rsplit_once('-')?;
                let is_word = !edited.chars().any(|c| c.is_ascii_digit());
                is_word.then(|| of_photo(first))?
            })
            // Where a name was cut short, its number may have gone too.
            .or_else(|| find(&format!("{plain}.{ending}"), 0).filter(|_| name.len() >= CUT_AT))
    }
}

/// Where a file lies in a download. One download can come in several zips, with a photo in one and its
/// note in another; the folders inside them are the same.
fn folder(path: &Path) -> PathBuf {
    let folder = path.parent().unwrap_or(Path::new(""));
    let mut parts = folder.components();
    let whole = parts.clone();
    while let Some(part) = parts.next() {
        if part.as_os_str() == "Takeout" {
            return parts.collect();
        }
    }
    whole.collect()
}

/// `IMG_1(2)` is `IMG_1`, and 2.
fn numbered(name: &str) -> Option<(&str, u32)> {
    let (name, number) = name.strip_suffix(')')?.rsplit_once('(')?;
    Some((name, number.parse().ok()?))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Whether a photo or movie finds this note, in the same folder.
    fn pairs(media: &str, note: &str) -> bool {
        let folder = Path::new(r"D:\Takeout\Google Photos\Photos from 2015");
        let source = |name: &str| Source {
            path: folder.join(name),
            inside: None,
        };
        let mut notes = Notes::default();
        assert!(notes.keep(&source(note)), "{note}");
        let movie = media.to_ascii_lowercase().ends_with(".mp4");
        let kind = if movie { Kind::Movie } else { Kind::Photo };
        notes.about(&folder.join(media), kind).is_some()
    }

    #[test]
    fn a_photo_finds_its_note_whatever_google_called_it() {
        for (media, note) in [
            ("DSC_0100.JPG", "DSC_0100.JPG.json"),
            (
                "20161105_170829.jpg",
                "20161105_170829.jpg.supplemental-metadata.json",
            ),
            ("Scan35.jpg", "Scan35.jpg.supplemental-me.json"),
            ("Scan35(1).jpg", "Scan35.jpg.supplemental-metadata(1).json"),
            ("IMG_2710(1).HEIC", "IMG_2710.HEIC(1).json"),
            ("Copy (2).jpg", "Copy (2).jpg.supplemental-metadata.json"),
            (
                "Screenshot_20231027_123303_Facebook(1).jpg",
                "Screenshot_20231027_123303_Facebook.jpg.supple(1).json",
            ),
            (
                "Screenshot_2024-08-31-00-53-48-647_com.snapchat.jpg",
                "Screenshot_2024-08-31-00-53-48-647_com.snapcha.json",
            ),
            (
                "original_1d4caa6f-16c6-4c3d-901b-9387de10e528_P(1).jpg",
                "original_1d4caa6f-16c6-4c3d-901b-9387de10e528_.json",
            ),
            ("IMG_4488.MP4", "IMG_4488.HEIC.supplemental-metadata.json"),
            (
                "IMG_4488(1).MP4",
                "IMG_4488.HEIC.supplemental-metadata(1).json",
            ),
            ("IMG_4488.MP4", "IMG_4488.MP4.supplemental-metadata.json"),
            (
                "IMAG0061-edited.JPG",
                "IMAG0061.JPG.supplemental-metadata.json",
            ),
            (
                "IMAG0061-edi.jpg",
                "IMAG0061.HEIC.supplemental-metadata.json",
            ),
            ("Oma-bearbeitet.jpg", "Oma.jpg.supplemental-metadata.json"),
            ("Obaachan-\u{7de8}\u{96c6}.jpg", "Obaachan.jpg.json"),
        ] {
            assert!(pairs(media, note), "{media} and {note}");
        }
    }

    #[test]
    fn a_photo_never_takes_another_ones_note() {
        for (media, note) in [
            ("DSC_0104(1).JPG", "DSC_0104.JPG.json"),
            ("DSC_0104.JPG", "DSC_0104.JPG(1).json"),
            ("DSC_0104.JPG", "DSC_010.JPG.json"),
            ("DSC_0104.JPG", "DSC_0104.JPG.other.json"),
            ("DSC_0104.JPG", "DSC_0104.json"),
            ("DSC_0104.JPG", "metadata.json"),
            ("IMG-20140902-WA0001.jpg", "IMG-20140902.jpg.json"),
            ("IMG_4488.JPG", "IMG_4488.HEIC.json"),
        ] {
            assert!(!pairs(media, note), "{media} and {note}");
        }
    }

    #[test]
    fn a_note_may_lie_in_another_zip_of_the_download() {
        let source = |path: &str| Source {
            path: path.into(),
            inside: None,
        };
        let in_year = |zip: &str, name: &str| {
            source(&format!(
                r"D:\{zip}\Takeout\Google Photos\Photos from 2015\{name}"
            ))
        };
        let mut notes = Notes::default();
        notes.keep(&in_year("takeout-001.zip", "a.jpg.json"));
        notes.keep(&source(r"D:\Album.zip\a.jpg.json"));
        let about = |path: &Source| notes.about(&path.path, Kind::Photo).map(|n| n.path.clone());
        let same = Some(in_year("takeout-001.zip", "a.jpg.json").path);
        assert_eq!(about(&in_year("takeout-002.zip", "a.jpg")), same);
        assert_eq!(about(&source(r"D:\Other.zip\a.jpg")), None);

        // Two people's at once: each its own, and none where it can't be told.
        notes.keep(&in_year("hers.zip", "a.jpg.json"));
        let about = |path: &Source| notes.about(&path.path, Kind::Photo).map(|n| n.path.clone());
        assert_eq!(about(&in_year("takeout-001.zip", "a.jpg")), same);
        assert_eq!(about(&in_year("takeout-002.zip", "a.jpg")), None);
    }

    #[test]
    fn a_note_says_when_and_whether_it_was_thrown_away() {
        let temp = tempfile::tempdir().unwrap();
        let path = temp.path().join("a.jpg.json");
        let read = |text: &str| {
            std::fs::write(&path, text).unwrap();
            Note::read(&Source {
                path: path.clone(),
                inside: None,
            })
        };
        let note = read(
            r#"{"title": "a.jpg", "creationTime": {"timestamp": "1609459200", "formatted": "x"},
                "photoTakenTime": {"timestamp": "-150000000"}, "trashed": true}"#,
        );
        let at = |s| Timestamp::from_second(s).ok();
        let want = Note {
            taken: at(-150_000_000),
            uploaded: at(1_609_459_200),
            trashed: true,
        };
        assert_eq!(note, Some(want));
        let none = read(r#"{"photoTakenTime": {"timestamp": "0"}}"#);
        assert_eq!(none, Some(Note::default()));
        for not in ["", "[1]", "{", r#"{"photoTakenTime": 5}"#] {
            assert_eq!(read(not), None, "{not}");
        }
    }
}
