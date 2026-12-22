//! What a file is, going by its name, sorted as `importer.ts` sorts it.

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
    /// A photo or movie that has to wait for a later milestone.
    NotYet(Kind),
    /// Anything else in the folder: documents, music, programs.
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
        "heic" | "heif" | "dng" | "cr2" | "nef" | "arw" => Sorted::NotYet(Photo),
        "avi" | "mts" | "m2ts" | "3gp" | "wmv" | "mpg" | "mpeg" | "vob" | "mkv" | "webm"
        | "flv" | "dv" | "mod" | "tod" => Sorted::NotYet(Movie),
        // Not named in importer.ts, but Windows tells the browser these are video, so it counts them.
        "3g2" | "3gp2" | "3gpp" | "asf" | "m1v" | "m2t" | "m2v" | "mp2v" | "mpe" | "mpv2"
        | "ogv" | "ts" | "tts" | "wm" => Sorted::NotYet(Movie),
        _ => Sorted::Other,
    }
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
        assert_eq!(sort("IMG_1.HEIC"), Sorted::NotYet(Kind::Photo));
        assert_eq!(sort("00012.MTS"), Sorted::NotYet(Kind::Movie));
        assert_eq!(sort("letter.docx"), Sorted::Other);
        assert_eq!(sort("jpg"), Sorted::Other);
        assert_eq!(sort("photo.jpg.txt"), Sorted::Other);
        assert_eq!(sort(""), Sorted::Other);
    }
}
