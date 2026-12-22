//! What a movie says about itself, whatever kind it is.

use serde::Deserialize;

/// A movie, as far as Recherish needs to know it.
#[derive(Clone, Debug, PartialEq)]
pub struct Record {
    pub duration_sec: Option<f64>,
    /// The first picture track. A still picture beside the sound of a song isn't one.
    pub picture: Option<Picture>,
    pub sound: Option<Sound>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Picture {
    /// FFmpeg's name for how it is coded, such as `h264` or `dvvideo`.
    pub coding: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Sound {
    pub coding: String,
    pub channels: u32,
}

#[derive(Deserialize)]
struct Said {
    #[serde(default)]
    streams: Vec<Stream>,
    format: Option<Format>,
}

#[derive(Deserialize)]
struct Format {
    duration: Option<String>,
}

#[derive(Deserialize)]
struct Stream {
    codec_type: Option<String>,
    codec_name: Option<String>,
    width: Option<u32>,
    height: Option<u32>,
    channels: Option<u32>,
    #[serde(default)]
    disposition: Disposition,
}

#[derive(Default, Deserialize)]
struct Disposition {
    #[serde(default)]
    attached_pic: u8,
}

pub(crate) fn read(said: &[u8]) -> Option<Record> {
    let said: Said = serde_json::from_slice(said).ok()?;
    let is = |s: &&Stream, kind: &str| s.codec_type.as_deref() == Some(kind);
    let picture = said
        .streams
        .iter()
        .find(|s| is(s, "video") && s.disposition.attached_pic == 0);
    let sound = said.streams.iter().find(|s| is(s, "audio"));
    let seconds = said.format.and_then(|f| f.duration?.parse().ok());
    Some(Record {
        duration_sec: seconds.filter(|s: &f64| s.is_finite() && *s > 0.0),
        picture: picture.and_then(|s| {
            Some(Picture {
                coding: s.codec_name.clone()?,
                width: s.width.filter(|&w| w > 0)?,
                height: s.height.filter(|&h| h > 0)?,
            })
        }),
        sound: sound.and_then(|s| {
            Some(Sound {
                coding: s.codec_name.clone()?,
                channels: s.channels.unwrap_or(1),
            })
        }),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_song_with_its_cover_is_not_a_movie() {
        let said = br#"{"streams": [
            {"codec_type": "video", "codec_name": "mjpeg", "width": 500, "height": 500,
             "disposition": {"attached_pic": 1}},
            {"codec_type": "audio", "codec_name": "mp3", "channels": 2}],
            "format": {"duration": "181.29"}}"#;
        let record = read(said).unwrap();
        assert_eq!(record.picture, None);
        assert_eq!(record.sound.unwrap().coding, "mp3");
        assert_eq!(record.duration_sec, Some(181.29));
    }

    #[test]
    fn what_it_leaves_out_is_not_made_up() {
        let record = read(br#"{"streams": [], "format": {"duration": "N/A"}}"#).unwrap();
        assert_eq!((record.duration_sec, record.picture), (None, None));
        assert_eq!(read(b"not a record"), None);
    }
}
