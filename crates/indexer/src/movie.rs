//! Reading a home movie's own record of itself, as `movieFile.ts` does: when it was filmed, how long
//! it is, and what kind of picture and sound are inside. Only the few small parts of the file that
//! say so are read, so a long movie is never loaded whole.
//!
//! An MP4 is a nest of boxes, each starting with its size and a four-letter type. The parts read:
//!
//! ```text
//! moov                    the movie's description (often at the end of a camera's file)
//!   mvhd                  when it was made, and how long it is
//!   trak                  one per track, picture or sound
//!     mdia / hdlr         which kind of track
//!     mdia / minf / stbl / stsd   how it is coded: avc1 is H.264, hvc1 is HEVC, mp4a is AAC
//! ```

use std::io::{self, Read, Seek, SeekFrom};

use jiff::Timestamp;
use jiff::tz::TimeZone;

use crate::dates::{Clock, is_where_clocks_begin};

/// Seconds from 1904-01-01 (where MP4 times count from) to 1970-01-01.
const MAC_EPOCH: u64 = 2_082_844_800;
/// The description of a movie is small; anything larger than this is not one.
const MAX_MOOV: u64 = 64 * 1024 * 1024;

type Code = [u8; 4];

#[derive(Clone, Debug, Default, PartialEq)]
pub struct MovieRecord {
    /// When the camera says it was filmed. None when it doesn't say, or says nonsense.
    pub filmed_at: Option<Timestamp>,
    pub duration_sec: Option<f64>,
    /// The four-letter code of each picture track's coding, such as `avc1`.
    pub video: Vec<Code>,
    /// The four-letter code of each sound track's coding, such as `mp4a`.
    pub audio: Vec<Code>,
}

/// Finds the movie's description among the file's top-level boxes and reads it. None if it isn't a
/// movie of this kind.
pub fn read_movie<R: Read + Seek>(
    mut from: R,
    size: u64,
    clock: &Clock,
) -> io::Result<Option<MovieRecord>> {
    let mut at = 0u64;
    for _ in 0..10_000 {
        if size.saturating_sub(at) < 8 {
            break;
        }
        from.seek(SeekFrom::Start(at))?;
        let mut head = Vec::with_capacity(16);
        (&mut from).take(16).read_to_end(&mut head)?;
        let Some(found) = header(&head, size - at) else {
            return Ok(None);
        };
        if &found.kind == b"moov" {
            let length = found.size - found.start;
            if length > MAX_MOOV {
                return Ok(None);
            }
            from.seek(SeekFrom::Start(at + found.start))?;
            let mut body = Vec::new();
            (&mut from).take(length).read_to_end(&mut body)?;
            return Ok(Some(describe(&body, clock)));
        }
        at += found.size;
    }
    Ok(None)
}

struct Header {
    kind: Code,
    /// Where its contents start, and where it ends, from its own beginning.
    start: u64,
    size: u64,
}

/// The size and type of the box at the front of `buf`; `room` is how many bytes its parent has left.
fn header(buf: &[u8], room: u64) -> Option<Header> {
    let kind = buf.get(4..8)?.try_into().ok()?;
    let (start, size) = match u32_at(buf, 0)? {
        1 => (16, u64_at(buf, 8)?),
        // To the end of the parent.
        0 => (8, room),
        size => (8, size.into()),
    };
    (size >= start && size <= room).then_some(Header { kind, start, size })
}

/// The boxes inside this one, in order, as far as they make sense.
fn children(mut inside: &[u8]) -> impl Iterator<Item = (Code, &[u8])> {
    std::iter::from_fn(move || {
        let found = header(inside, inside.len() as u64)?;
        let (this, rest) = inside.split_at_checked(usize::try_from(found.size).ok()?)?;
        inside = rest;
        Some((found.kind, this.get(usize::try_from(found.start).ok()?..)?))
    })
}

fn child<'a>(inside: &'a [u8], kind: &Code) -> Option<&'a [u8]> {
    children(inside).find(|(k, _)| k == kind).map(|(_, b)| b)
}

fn describe(moov: &[u8], clock: &Clock) -> MovieRecord {
    let mut record = MovieRecord::default();
    for (kind, inside) in children(moov) {
        match &kind {
            b"mvhd" => {
                if let Some((created, length)) = movie_header(inside) {
                    record.filmed_at = filmed_at(created, clock).or(record.filmed_at);
                    record.duration_sec = length.or(record.duration_sec);
                }
            }
            b"trak" => {
                let Some(mdia) = child(inside, b"mdia") else {
                    continue;
                };
                let track = child(mdia, b"hdlr").and_then(|b| code_at(b, 8));
                // A version and flags, an entry count, then the first entry: its size, its coding.
                let coding = child(mdia, b"minf")
                    .and_then(|b| child(b, b"stbl"))
                    .and_then(|b| child(b, b"stsd"))
                    .and_then(|b| code_at(b, 12));
                match (track, coding) {
                    (Some(t), Some(coding)) if &t == b"vide" => record.video.push(coding),
                    (Some(t), Some(coding)) if &t == b"soun" => record.audio.push(coding),
                    _ => {}
                }
            }
            _ => {}
        }
    }
    record
}

/// When it was made, on the movie's own clock, and how long it is.
fn movie_header(b: &[u8]) -> Option<(u64, Option<f64>)> {
    let (created, scale, length) = if b.first() == Some(&1) {
        (u64_at(b, 4)?, u32_at(b, 20)?, u64_at(b, 24)?)
    } else {
        let short = |at| u32_at(b, at).map(u64::from);
        (short(4)?, u32_at(b, 12)?, short(16)?)
    };
    let sensible = scale > 0 && length > 0 && length < 1 << 52;
    Some((created, sensible.then(|| length as f64 / f64::from(scale))))
}

/// A camera's clock, read as a date. Many cameras write nothing (0) or a clock never set, which
/// reads as 1904, 1970, or the first day of 1980 or 2000; those dates mean nothing and are dropped.
fn filmed_at(seconds_since_1904: u64, clock: &Clock) -> Option<Timestamp> {
    /// 1 January 1980.
    const EARLIEST: i64 = 315_532_800;
    let seconds = i64::try_from(seconds_since_1904.checked_sub(MAC_EPOCH)?).ok()?;
    let at = Timestamp::from_second(seconds).ok()?;
    let was_set = !is_where_clocks_begin(TimeZone::UTC.to_datetime(at).date());
    (seconds >= EARLIEST && was_set && !clock.is_ahead(at)).then_some(at)
}

fn code_at(b: &[u8], at: usize) -> Option<Code> {
    b.get(at..at + 4)?.try_into().ok()
}

fn u32_at(b: &[u8], at: usize) -> Option<u32> {
    code_at(b, at).map(u32::from_be_bytes)
}

fn u64_at(b: &[u8], at: usize) -> Option<u64> {
    Some(u64::from_be_bytes(b.get(at..at + 8)?.try_into().ok()?))
}

/// Whether a movie can be shown now, as it is: H.264 pictures, with AAC sound or none. Everything
/// else (HEVC from newer iPhones, old camera formats) waits for a working copy.
pub fn playable_now(record: &MovieRecord) -> bool {
    !record.video.is_empty()
        && record.video.iter().all(|c| matches!(c, b"avc1" | b"avc3"))
        && record.audio.iter().all(|c| c == b"mp4a")
}

/// Where in a movie its still is taken: the moment its part starts, as `defaultPart` in the engine
/// has it. The first moment is often the camera still being raised, so it is skipped when there is
/// room for a whole part after it.
pub fn still_moment(duration_sec: Option<f64>) -> f64 {
    const PART_SEC: f64 = 8.0;
    const LEAD_IN_SEC: f64 = 1.0;
    match duration_sec {
        Some(d) if d.is_finite() && d > 0.0 => ((d - PART_SEC) / 2.0).clamp(0.0, LEAD_IN_SEC),
        _ => 0.0,
    }
}

#[cfg(test)]
mod tests {
    use std::io::Cursor;

    use super::*;

    fn boxed(kind: &Code, parts: &[&[u8]]) -> Vec<u8> {
        let body = parts.concat();
        let mut out = (8 + body.len() as u32).to_be_bytes().to_vec();
        out.extend(kind);
        out.extend(body);
        out
    }

    fn mvhd(created: u64, scale: u32, length: u64, long: bool) -> Vec<u8> {
        let mut b = vec![u8::from(long), 0, 0, 0];
        if long {
            b.extend([created, created].map(u64::to_be_bytes).concat());
            b.extend(scale.to_be_bytes());
            b.extend(length.to_be_bytes());
        } else {
            b.extend(
                [created as u32, created as u32, scale, length as u32]
                    .map(u32::to_be_bytes)
                    .concat(),
            );
        }
        b.extend([0; 80]);
        boxed(b"mvhd", &[&b])
    }

    fn track(kind: &Code, coding: &Code) -> Vec<u8> {
        let hdlr = boxed(b"hdlr", &[&[0; 8], kind, &[0; 13]]);
        let entry = boxed(coding, &[&[0; 70]]);
        let stsd = boxed(b"stsd", &[&[0, 0, 0, 0, 0, 0, 0, 1], &entry]);
        let minf = boxed(b"minf", &[&boxed(b"stbl", &[&stsd])]);
        let mdia = boxed(b"mdia", &[&hdlr, &minf]);
        boxed(b"trak", &[&boxed(b"tkhd", &[&[0; 84]]), &mdia])
    }

    /// 2 September 2014, 08:15 UTC.
    const FILMED: u64 = 1_409_645_700 + MAC_EPOCH;

    fn clock() -> Clock {
        Clock {
            zone: jiff::tz::TimeZone::UTC,
            now: "2026-12-22T12:00:00Z".parse().unwrap(),
        }
    }

    fn movie(header: &[u8], tracks: &[Vec<u8>]) -> Vec<u8> {
        boxed(b"moov", &[header, &tracks.concat()])
    }

    fn read(file: &[u8]) -> Option<MovieRecord> {
        read_movie(Cursor::new(file), file.len() as u64, &clock()).unwrap()
    }

    #[test]
    fn reads_when_how_long_and_how_it_is_coded() {
        for (header, length) in [
            (mvhd(FILMED, 600, 25_500, false), 42.5),
            (mvhd(FILMED, 90_000, 630_000, true), 7.0),
        ] {
            let record = read(&movie(
                &header,
                &[track(b"vide", b"avc1"), track(b"soun", b"mp4a")],
            ))
            .unwrap();
            assert_eq!(
                record.filmed_at.unwrap().to_string(),
                "2014-09-02T08:15:00Z"
            );
            assert_eq!(record.duration_sec, Some(length));
            assert_eq!(
                (record.video, record.audio),
                (vec![*b"avc1"], vec![*b"mp4a"])
            );
        }
    }

    #[test]
    fn plays_now_only_as_h264_with_aac_or_no_sound() {
        let plays = |tracks: &[Vec<u8>]| {
            playable_now(&read(&movie(&mvhd(FILMED, 600, 6000, false), tracks)).unwrap())
        };
        assert!(plays(&[track(b"vide", b"avc1")]));
        assert!(plays(&[track(b"vide", b"avc3"), track(b"soun", b"mp4a")]));
        assert!(!plays(&[track(b"vide", b"hvc1"), track(b"soun", b"mp4a")]));
        assert!(!plays(&[track(b"vide", b"avc1"), track(b"soun", b"sowt")]));
        assert!(!plays(&[track(b"soun", b"mp4a")]));
    }

    #[test]
    fn drops_a_date_from_a_clock_never_set() {
        let ahead = clock().now.as_second() as u64 + MAC_EPOCH + 3 * 86_400;
        for created in [
            0,
            1000,
            MAC_EPOCH,
            MAC_EPOCH + 5 * 365 * 86_400,
            // The first mornings of 1980 and of 2000.
            MAC_EPOCH + 315_532_800 + 20,
            MAC_EPOCH + 946_684_800 + 5 * 3600,
            ahead,
            u64::MAX,
        ] {
            let record = read(&movie(&mvhd(created, 600, 6000, true), &[])).unwrap();
            assert_eq!(record.filmed_at, None, "{created}");
        }
    }

    #[test]
    fn finds_the_description_after_the_pictures() {
        let mut file = boxed(b"ftyp", &[b"isom\0\0\0\0isomavc1"]);
        // A large picture box, written in the long form a camera uses past 4 GB.
        file.extend([0, 0, 0, 1]);
        file.extend(b"mdat");
        file.extend(50_016u64.to_be_bytes());
        file.extend(vec![7; 50_000]);
        file.extend(movie(
            &mvhd(FILMED, 600, 25_500, false),
            &[track(b"vide", b"avc1")],
        ));
        assert_eq!(read(&file).unwrap().duration_sec, Some(42.5));
    }

    #[test]
    fn says_nothing_for_junk_and_never_fails_on_a_spoiled_file() {
        let junk: Vec<u8> = (0..4000).map(|i| (i * 37 % 256) as u8).collect();
        assert_eq!(read(&junk), None);
        assert_eq!(read(&[]), None);
        let whole = movie(&mvhd(FILMED, 600, 6000, false), &[track(b"vide", b"avc1")]);
        assert_eq!(read(&whole[..whole.len() - 30]), None);
        for at in 0..whole.len() {
            for v in [0, 1, 0xff] {
                let mut spoiled = whole.clone();
                spoiled[at] = v;
                let _ = read(&spoiled);
            }
        }
    }

    #[test]
    fn takes_the_still_where_the_part_starts() {
        assert_eq!(still_moment(Some(60.0)), 1.0);
        assert_eq!(still_moment(Some(9.0)), 0.5);
        assert_eq!(still_moment(Some(3.0)), 0.0);
        assert_eq!(still_moment(None), 0.0);
    }
}
