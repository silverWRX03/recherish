//! What a file is, going by its name. Photos are sorted as `importer.ts` sorts them; movies come in
//! more kinds here than a browser can play, as the helper opens them.

use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Photo,
    Movie,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Sorted {
    /// To be added, and the ending its copy in the box gets.
    Add(Kind, &'static str),
    /// An iPhone's photo, which has to wait for milestone 2.4.
    Later,
    /// A photo of a kind nobody has planned to open.
    OtherPhoto,
    /// A song. It isn't added with the photos, but they are told where songs go in.
    Song,
    /// Anything else in the folder: documents, voice notes, programs.
    Other,
}

pub(crate) fn sort(name: &str) -> Sorted {
    use Kind::{Movie, Photo};
    let Some((_, ending)) = name.rsplit_once('.') else {
        return Sorted::Other;
    };
    match ending.to_ascii_lowercase().as_str() {
        "jpg" => Sorted::Add(Photo, "jpg"),
        "jpeg" => Sorted::Add(Photo, "jpeg"),
        "png" => Sorted::Add(Photo, "png"),
        "webp" => Sorted::Add(Photo, "webp"),
        "gif" => Sorted::Add(Photo, "gif"),
        "avif" => Sorted::Add(Photo, "avif"),
        "bmp" | "dib" => Sorted::Add(Photo, "bmp"),
        // Scans, which the browser can't show: they get a working copy.
        "tif" => Sorted::Add(Photo, "tif"),
        "tiff" => Sorted::Add(Photo, "tiff"),
        // Other names for a JPEG: Windows itself saves pictures from web pages as .jfif.
        "jfif" | "jpe" | "pjpeg" | "pjp" => Sorted::Add(Photo, "jpg"),
        "mp4" | "mp4v" => Sorted::Add(Movie, "mp4"),
        "m4v" => Sorted::Add(Movie, "m4v"),
        "mov" | "qt" => Sorted::Add(Movie, "mov"),
        // A disc's menus are no home movie.
        "vob" if is_menu(name) => Sorted::Other,
        "heic" | "heif" => Sorted::Later,
        ending if OTHER_PHOTOS.contains(&ending) => Sorted::OtherPhoto,
        ending if SONGS.contains(&ending) => Sorted::Song,
        ending => match OLD_MOVIES.iter().find(|old| **old == ending) {
            Some(old) => Sorted::Add(Movie, old),
            None => Sorted::Other,
        },
    }
}

/// Photos of other new kinds, and what each maker's cameras write when they are asked to keep everything (RAW).
const OTHER_PHOTOS: [&str; 29] = [
    "heics", "heifs", "hif", "avci", "jxl", "dng", "cr2", "cr3", "crw", "nef", "nrw", "arw", "sr2",
    "srf", "raf", "orf", "ori", "rw2", "raw", "rwl", "pef", "srw", "x3f", "mrw", "erf", "dcr",
    "kdc", "3fr", "gpr",
];

/// What music comes as. Voice notes from chats and phones (.opus, .ogg, .amr) are sounds too, and no songs.
const SONGS: [&str; 6] = ["mp3", "m4a", "aac", "flac", "wma", "wav"];

/// Camcorders, tapes copied to a PC, burned discs, old PCs and phones.
const OLD_MOVIES: [&str; 32] = [
    "avi", "mts", "m2ts", "m2t", "ts", "tts", "mod", "tod", "dv", "mpg", "mpeg", "mpe", "m1v",
    "m2v", "mp2v", "mpv2", "vob", "wmv", "wm", "asf", "3gp", "3g2", "3gp2", "3gpp", "mkv", "webm",
    "flv", "f4v", "divx", "ogv", "rm", "rmvb",
];

/// Whether a file in a box is a movie, going by its ending.
pub fn is_movie(ending: &str) -> bool {
    matches!(ending, "mp4" | "m4v" | "mov") || OLD_MOVIES.contains(&ending)
}

/// `VIDEO_TS.VOB`, and `VTS_01_0.VOB` for each recording.
fn is_menu(name: &str) -> bool {
    name.eq_ignore_ascii_case("VIDEO_TS.VOB") || disc_piece(name).is_some_and(|(_, n)| n == 0)
}

/// Which recording on a disc a file is a piece of, and which piece: `VTS_01_2.VOB` is the second of
/// the first. A disc cuts its movies up wherever a file would grow past 1 GB.
pub(crate) fn disc_piece(name: &str) -> Option<(u32, u32)> {
    let name = name.to_ascii_uppercase();
    let (recording, piece) = name
        .strip_prefix("VTS_")?
        .strip_suffix(".VOB")?
        .split_once('_')?;
    let number = |n: &str, digits| {
        let plain = n.len() == digits && n.bytes().all(|b| b.is_ascii_digit());
        plain.then(|| n.parse().ok()).flatten()
    };
    Some((number(recording, 2)?, number(piece, 1)?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sorts_by_ending_whatever_the_case() {
        assert_eq!(sort("IMG_0001.JPG"), Sorted::Add(Kind::Photo, "jpg"));
        assert_eq!(sort("a.b.Jpeg"), Sorted::Add(Kind::Photo, "jpeg"));
        assert_eq!(sort("from the web.jfif"), Sorted::Add(Kind::Photo, "jpg"));
        assert_eq!(sort("scan 12.TIF"), Sorted::Add(Kind::Photo, "tif"));
        assert_eq!(sort("MVI_1.MOV"), Sorted::Add(Kind::Movie, "mov"));
        assert_eq!(sort("IMG_1.HEIC"), Sorted::Later);
        for raw in [
            "DSC.CR3", "DSC.crw", "DSC.RAF", "DSC.ORF", "DSC.RW2", "DSC.PEF", "DSC.SRW", "DSC.NRW",
            "DSC.HIF",
        ] {
            assert_eq!(sort(raw), Sorted::OtherPhoto, "{raw}");
        }
        assert_eq!(sort("00012.MTS"), Sorted::Add(Kind::Movie, "mts"));
        assert_eq!(sort("Tape 3.AVI"), Sorted::Add(Kind::Movie, "avi"));
        assert_eq!(sort("Our song.MP3"), Sorted::Song);
        assert_eq!(sort("PTT-20190612-WA0003.opus"), Sorted::Other);
        assert_eq!(sort("letter.docx"), Sorted::Other);
        assert_eq!(sort("jpg"), Sorted::Other);
        assert_eq!(sort("photo.jpg.txt"), Sorted::Other);
        assert_eq!(sort(""), Sorted::Other);
    }

    #[test]
    fn a_disc_is_its_recordings_and_not_its_menus() {
        assert_eq!(sort("VTS_01_1.VOB"), Sorted::Add(Kind::Movie, "vob"));
        assert_eq!(sort("vts_12_0.vob"), Sorted::Other);
        assert_eq!(sort("VIDEO_TS.VOB"), Sorted::Other);
        assert_eq!(sort("VIDEO_TS.IFO"), Sorted::Other);
        assert_eq!(sort("wedding.vob"), Sorted::Add(Kind::Movie, "vob"));
        assert_eq!(disc_piece("VTS_01_3.VOB"), Some((1, 3)));
        for not in [
            "VTS_1_3.VOB",
            "VTS_01_33.VOB",
            "VTS_01_+.VOB",
            "VTS_01.VOB",
            "x.vob",
        ] {
            assert_eq!(disc_piece(not), None, "{not}");
        }
    }
}
