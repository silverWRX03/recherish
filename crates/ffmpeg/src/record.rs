//! What a movie says about itself, whatever kind it is.

use std::collections::HashMap;

use serde::Deserialize;

/// A movie, as far as Recherish needs to know it.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Record {
    /// FFmpeg's names for the kind of file, such as `mov,mp4,m4a,3gp,3g2,mj2` or `mpegts`.
    pub kind: String,
    pub duration_sec: Option<f64>,
    /// When it was filmed, in its own words: `2003-08-14T15:02:11.000000Z`.
    pub filmed_at: Option<String>,
    /// The first picture track. A still picture beside the sound of a song isn't one.
    pub picture: Option<Picture>,
    /// The first sound track that can be heard. Newer phones add one of a kind only they can play.
    pub sound: Option<Sound>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Picture {
    /// Its place among the tracks.
    pub track: u32,
    /// FFmpeg's name for how it is coded, such as `h264` or `dvvideo`.
    pub coding: String,
    pub width: u32,
    pub height: u32,
    /// How each dot is kept, such as `yuv420p`.
    pub dots: String,
    /// How wide a dot is for its height. None when it doesn't say.
    pub dot_shape: Option<f64>,
    /// Whether it says that each picture is two half pictures, a moment apart.
    pub interlaced: Option<bool>,
    /// Pictures a second: over the whole movie, and at its steadiest.
    pub rate: Option<Rate>,
    pub steady_rate: Option<Rate>,
    /// FFmpeg's names for how its colors are meant. None where it doesn't say.
    pub primaries: Option<String>,
    pub transfer: Option<String>,
    pub matrix: Option<String>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Sound {
    /// Its place among the tracks.
    pub track: u32,
    pub coding: String,
    pub channels: u32,
}

/// Pictures a second, as a whole number of pictures in a whole number of seconds.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rate {
    pub pictures: u32,
    pub seconds: u32,
}

impl Rate {
    pub fn per_second(self) -> f64 {
        f64::from(self.pictures) / f64::from(self.seconds)
    }
}

#[derive(Deserialize)]
struct Said {
    #[serde(default)]
    streams: Vec<Stream>,
    format: Option<Format>,
}

type Tags = HashMap<String, String>;

#[derive(Deserialize)]
struct Format {
    format_name: Option<String>,
    duration: Option<String>,
    #[serde(default)]
    tags: Tags,
}

#[derive(Deserialize)]
struct Stream {
    index: Option<u32>,
    codec_type: Option<String>,
    codec_name: Option<String>,
    width: Option<u32>,
    height: Option<u32>,
    pix_fmt: Option<String>,
    sample_aspect_ratio: Option<String>,
    field_order: Option<String>,
    avg_frame_rate: Option<String>,
    r_frame_rate: Option<String>,
    color_primaries: Option<String>,
    color_transfer: Option<String>,
    color_space: Option<String>,
    channels: Option<u32>,
    sample_fmt: Option<String>,
    #[serde(default)]
    disposition: Disposition,
    #[serde(default)]
    tags: Tags,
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
    let sound = said.streams.iter().filter(|s| is(s, "audio"));
    let format = said.format.as_ref();
    let seconds = format.and_then(|f| f.duration.as_ref()?.parse().ok());
    // Some kinds say when for the whole movie, some for the picture.
    let when = |tags: &Tags| tags.get("creation_time").cloned();
    let filmed_at = format.and_then(|f| when(&f.tags));
    Some(Record {
        kind: format
            .and_then(|f| f.format_name.clone())
            .unwrap_or_default(),
        duration_sec: seconds.filter(|s: &f64| s.is_finite() && *s > 0.0),
        filmed_at: filmed_at.or_else(|| when(&picture?.tags)),
        picture: picture.and_then(read_picture),
        sound: sound.into_iter().find_map(read_sound),
    })
}

fn read_picture(s: &Stream) -> Option<Picture> {
    Some(Picture {
        track: s.index?,
        coding: known(s.codec_name.as_ref())?,
        width: s.width.filter(|&w| w > 0)?,
        height: s.height.filter(|&h| h > 0)?,
        dots: s.pix_fmt.clone().unwrap_or_default(),
        dot_shape: s
            .sample_aspect_ratio
            .as_deref()
            .and_then(|r| two_numbers(r, ':'))
            .map(Rate::per_second),
        interlaced: match s.field_order.as_deref() {
            Some("progressive") => Some(false),
            Some("tt" | "bb" | "tb" | "bt") => Some(true),
            _ => None,
        },
        rate: s
            .avg_frame_rate
            .as_deref()
            .and_then(|r| two_numbers(r, '/')),
        steady_rate: s.r_frame_rate.as_deref().and_then(|r| two_numbers(r, '/')),
        primaries: known(s.color_primaries.as_ref()),
        transfer: known(s.color_transfer.as_ref()),
        matrix: known(s.color_space.as_ref()),
    })
}

fn read_sound(s: &Stream) -> Option<Sound> {
    // Where FFmpeg can't decode it, it doesn't know what a sample of it is either.
    known(s.sample_fmt.as_ref())?;
    Some(Sound {
        track: s.index?,
        coding: known(s.codec_name.as_ref())?,
        channels: s.channels.filter(|&c| c > 0)?,
    })
}

fn known(name: Option<&String>) -> Option<String> {
    let name = name?;
    (!matches!(name.as_str(), "" | "unknown" | "none" | "reserved")).then(|| name.clone())
}

/// `30000/1001`. Either of them zero means it isn't known.
fn two_numbers(said: &str, between: char) -> Option<Rate> {
    let (pictures, seconds) = said.split_once(between)?;
    let rate = Rate {
        pictures: pictures.parse().ok()?,
        seconds: seconds.parse().ok()?,
    };
    (rate.pictures > 0 && rate.seconds > 0).then_some(rate)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_song_with_its_cover_is_not_a_movie() {
        let said = br#"{"streams": [
            {"index": 0, "codec_type": "video", "codec_name": "mjpeg", "width": 500, "height": 500,
             "disposition": {"attached_pic": 1}},
            {"index": 1, "codec_type": "audio", "codec_name": "mp3", "channels": 2,
             "sample_fmt": "fltp"}],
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
        let said = br#"{"streams": [{"index": 0, "codec_type": "video", "codec_name": "wmv2",
            "width": 320, "height": 240, "sample_aspect_ratio": "0:1", "avg_frame_rate": "0/0",
            "color_space": "unknown", "field_order": "unknown"}]}"#;
        let picture = read(said).unwrap().picture.unwrap();
        assert_eq!((picture.dot_shape, picture.rate), (None, None));
        assert_eq!((picture.matrix, picture.interlaced), (None, None));
        assert_eq!(read(b"not a record"), None);
    }

    #[test]
    fn the_sound_only_a_phone_can_play_is_passed_over() {
        let said = br#"{"streams": [
            {"index": 0, "codec_type": "audio", "codec_name": "unknown", "channels": 4},
            {"index": 1, "codec_type": "audio", "codec_name": "aac", "channels": 2,
             "sample_fmt": "fltp"},
            {"index": 2, "codec_type": "video", "codec_name": "hevc", "width": 1920, "height": 1080,
             "tags": {"creation_time": "2024-06-01T17:20:00.000000Z"}}]}"#;
        let record = read(said).unwrap();
        let sound = record.sound.unwrap();
        assert_eq!((sound.track, sound.coding.as_str()), (1, "aac"));
        assert_eq!(record.picture.unwrap().track, 2);
        assert_eq!(record.filmed_at.unwrap(), "2024-06-01T17:20:00.000000Z");
    }
}
