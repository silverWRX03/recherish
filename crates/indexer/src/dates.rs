//! When was a photo taken, or a home movie filmed? The same order as `dates.ts`: the camera's own
//! record, then the file name. Failing both, the file's own date is noted but never sorts anything
//! (`takenAt` in the schema package): the print waits in "Not sure when".

use std::ops::RangeInclusive;

use jiff::tz::TimeZone;
use jiff::{SignedDuration, Timestamp, civil};
use serde::Serialize;

/// Where a date came from, as the schema names it. (`Exif` means "the camera's own record" for
/// movies too.)
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DateSource {
    Exif,
    Filename,
    FileDate,
    Unknown,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Taken {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub captured_at: Option<String>,
    pub date_source: DateSource,
}

/// The PC's time zone and the time now. A camera writes the time on its own clock with no zone, so
/// it is read in the PC's, as the browser does.
#[derive(Clone, Debug)]
pub struct Clock {
    pub zone: TimeZone,
    pub now: Timestamp,
}

impl Clock {
    /// This PC's, now.
    pub fn here() -> Self {
        Clock {
            zone: TimeZone::system(),
            now: Timestamp::now(),
        }
    }

    /// A time on the wall as a moment. An hour the clocks skipped or repeated is read as
    /// JavaScript reads it: skipped ones move on an hour, repeated ones are the first.
    fn moment(&self, wall: civil::DateTime) -> Option<Timestamp> {
        self.zone.to_ambiguous_timestamp(wall).compatible().ok()
    }

    /// The moment as this clock showed it, with the offset beside it, exactly as `localTime` in the
    /// schema package writes it: `2008-12-31T20:00:00.000-06:00`. The first ten letters are the day
    /// it was for the family. In UTC that evening is already the next day, and the next year.
    fn written(&self, at: Timestamp) -> String {
        let here = at.to_zoned_datetime(self.zone.clone());
        // Before the 1930s some places were seconds off the hour; an offset has no room for those.
        let behind: i32 = -here.offset().seconds();
        let ahead = -(behind + 30).div_euclid(60);
        let sign = if ahead < 0 { '-' } else { '+' };
        let (hours, minutes) = (ahead.abs() / 60, ahead.abs() % 60);
        let wall = here.strftime("%Y-%m-%dT%H:%M:%S.%3f");
        format!("{wall}{sign}{hours:02}:{minutes:02}")
    }

    /// True for anything more than a day ahead: a clock set wrong, or not a date at all.
    pub(crate) fn is_ahead(&self, at: Timestamp) -> bool {
        at.duration_since(self.now) > SignedDuration::from_hours(24)
    }
}

/// The cascade, from what is known of a file. `modified` is in milliseconds since 1970.
pub(crate) fn when(camera: Option<Timestamp>, name: &str, modified: i64, clock: &Clock) -> Taken {
    let file = || (modified > 0).then(|| Timestamp::from_millisecond(modified).ok());
    let (at, date_source) = if let Some(at) = camera {
        (Some(at), DateSource::Exif)
    } else if let Some(at) = date_from_name(name, clock) {
        (Some(at), DateSource::Filename)
    } else if let Some(Some(at)) = file() {
        (Some(at), DateSource::FileDate)
    } else {
        (None, DateSource::Unknown)
    };
    Taken {
        captured_at: at.map(|at| clock.written(at)),
        date_source,
    }
}

/// Dates from names like IMG_20140902_081500.jpg, PXL_20210101…, 2014-09-02 12.30.15.jpg. The rules
/// are those of `dateFromName` in dates.ts, and `fixtures/shared/file-name-dates.json` holds the
/// names both are tested with.
pub fn date_from_name(name: &str, clock: &Clock) -> Option<Timestamp> {
    let name = name.as_bytes();
    let found = (0..name.len()).find_map(|at| written_at(name, at))?;
    let (y, [mo, d, h, mi, s]) = found;
    // 31 February and friends have no date.
    let day = civil::Date::new(y, mo, d).ok()?;
    let at = clock.moment(day.at(h, mi, s, 0))?;
    (!clock.is_ahead(at)).then_some(at)
}

/// A date starting exactly here, standing alone: no digit just before it or just after.
fn written_at(name: &[u8], start: usize) -> Option<(i16, [i8; 5])> {
    let digit = |at: usize| name.get(at).is_some_and(u8::is_ascii_digit);
    if start > 0 && digit(start - 1) {
        return None;
    }
    let mut at = start;
    let y = number(name, &mut at, b"", 4, 1900..=2099)?;
    let mut two = |after, at_all| i8::try_from(number(name, &mut at, after, 2, at_all)?).ok();
    let mo = two(b"-_.", 1..=12)?;
    let d = two(b"-_.", 1..=31)?;
    let mut end = at;
    let mut time = |after, most| i8::try_from(number(name, &mut end, after, 2, 0..=most)?).ok();
    if let (Some(h), Some(mi), Some(s)) = (time(b"-_T ", 23), time(b"-_.:", 59), time(b"-_.:", 59))
        && !digit(end)
    {
        return Some((y, [mo, d, h, mi, s]));
    }
    // With no time it is taken to be noon, so no time zone can move it to another day.
    (!digit(at)).then_some((y, [mo, d, 12, 0, 0]))
}

/// The number written at `at`, which may follow one of these marks, and moves `at` past it.
fn number(
    name: &[u8],
    at: &mut usize,
    after: &[u8],
    digits: usize,
    allowed: RangeInclusive<i16>,
) -> Option<i16> {
    let marked = name.get(*at).is_some_and(|c| after.contains(c));
    let from = *at + usize::from(marked);
    let written = name.get(from..from + digits)?;
    if !written.iter().all(u8::is_ascii_digit) {
        return None;
    }
    let n = written.iter().fold(0, |n, c| n * 10 + i16::from(c - b'0'));
    *at = from + digits;
    allowed.contains(&n).then_some(n)
}

/// The camera's record of when, such as "2014:09:02 08:15:00", as a moment. Read the way exifr reads
/// it for the browser, which is forgiving: a 31 September is 1 October. A clock never set (all
/// zeros, or blanks) is no date.
pub(crate) fn camera_moment(text: &str, clock: &Clock) -> Option<Timestamp> {
    let parts: Vec<Option<i64>> = text
        .trim()
        .split(['-', ':', ' '])
        .map(|part| match part.trim() {
            "" => Some(0),
            part => {
                let n: f64 = part.parse().ok()?;
                // Numbers no camera would write are not dates.
                #[allow(clippy::cast_possible_truncation)] // Cut to a whole number on purpose.
                (n.abs() < 100_000.0).then_some(n as i64)
            }
        })
        .collect();
    let &[Some(year), Some(month), Some(day), h, mi, s, ..] = parts.as_slice() else {
        return None;
    };
    let time = match (h, mi, s) {
        (Some(h), Some(mi), Some(s)) => h * 3600 + mi * 60 + s,
        _ => 0,
    };
    // JavaScript takes years 0 to 99 to be 1900 to 1999.
    let year = if (0..100).contains(&year) {
        1900 + year
    } else {
        year
    };
    let months = year * 12 + month - 1;
    let first = civil::Date::new(
        i16::try_from(months.div_euclid(12)).ok()?,
        i8::try_from(months.rem_euclid(12) + 1).ok()?,
        1,
    )
    .ok()?;
    let wall = first
        .at(0, 0, 0, 0)
        .checked_add(SignedDuration::from_hours((day - 1) * 24))
        .ok()?
        .checked_add(SignedDuration::from_secs(time))
        .ok()?;
    if wall.year() <= 1900 {
        return None;
    }
    clock.moment(wall)
}

/// When a movie of any kind says it was filmed, as the helper reads it: with a `Z` a moment, without
/// one the time on the camera's own clock. Nonsense is no date, as in `movie.rs`.
pub(crate) fn said_moment(text: &str, clock: &Clock) -> Option<Timestamp> {
    let wall = || clock.moment(text.trim().parse::<civil::DateTime>().ok()?);
    let at = text.trim().parse::<Timestamp>().ok().or_else(wall)?;
    let year = at.to_zoned_datetime(clock.zone.clone()).year();
    (year >= 1980 && !clock.is_ahead(at)).then_some(at)
}

/// Windows counts tenths of a microsecond since 1601; JavaScript, milliseconds since 1970.
pub(crate) fn js_milliseconds(windows: u64) -> i64 {
    const TO_1970: i64 = 11_644_473_600_000;
    i64::try_from(windows / 10_000).map_or(0, |ms| ms - TO_1970)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn chicago() -> Clock {
        Clock {
            zone: TimeZone::get("America/Chicago").unwrap(),
            now: "2026-12-22T12:00:00Z".parse().unwrap(),
        }
    }

    #[test]
    fn a_movie_of_any_kind_says_when() {
        let said = |text: &str| said_moment(text, &chicago()).map(|at| at.to_string());
        let is = |text: &str, at: &str| assert_eq!(said(text).as_deref(), Some(at), "{text}");
        is("2003-08-14T15:02:11.000000Z", "2003-08-14T15:02:11Z");
        // A tape's own clock, in Chicago.
        is("1998-12-25 18:30:00", "1998-12-26T00:30:00Z");
        for nonsense in [
            "1904-01-01T00:00:00Z",
            "1970-01-01 00:00:00",
            "2031-01-01T00:00:00Z",
            "",
            "June",
        ] {
            assert_eq!(said(nonsense), None, "{nonsense}");
        }
    }

    fn camera(text: &str) -> Option<String> {
        camera_moment(text, &chicago()).map(|at| at.strftime("%Y-%m-%dT%H:%M:%S.%3fZ").to_string())
    }

    #[test]
    fn reads_the_cameras_clock_in_the_pcs_zone() {
        assert_eq!(
            camera("2014:09:02 08:15:00").unwrap(),
            "2014-09-02T13:15:00.000Z"
        );
        assert_eq!(
            camera("2014:01:02 08:15:00").unwrap(),
            "2014-01-02T14:15:00.000Z"
        );
        assert_eq!(
            camera("2014-09-02 08:15:00 ").unwrap(),
            "2014-09-02T13:15:00.000Z"
        );
        assert_eq!(
            camera("2014:09:02 a:b:c").unwrap(),
            "2014-09-02T05:00:00.000Z"
        );
        // Rolled on, as the browser does.
        assert_eq!(
            camera("2014:09:31 08:15:00").unwrap(),
            "2014-10-01T13:15:00.000Z"
        );
    }

    #[test]
    fn an_hour_skipped_or_repeated_is_read_as_the_browser_does() {
        // 2:30 on 9 March 2014 never was: the clocks went from 2 to 3.
        assert_eq!(
            camera("2014:03:09 02:30:00").unwrap(),
            "2014-03-09T08:30:00.000Z"
        );
        // 1:30 on 2 November 2014 came twice: the first of them.
        assert_eq!(
            camera("2014:11:02 01:30:00").unwrap(),
            "2014-11-02T06:30:00.000Z"
        );
        // The rules of the day, not today's: summer time began in April until 2006.
        assert_eq!(
            camera("1995:03:20 12:00:00").unwrap(),
            "1995-03-20T18:00:00.000Z"
        );
    }

    #[test]
    fn a_clock_never_set_is_no_date() {
        for text in [
            "0000:00:00 00:00:00",
            "    :  :     :  :  ",
            "",
            "2014:09:02",
            "2014:09:02 08:15",
            "yesterday",
            "2014:09:02T08:15:00",
            "99999999999999:99:99 99:99:99",
            "-5:-5:-5 -5:-5:-5",
        ] {
            assert_eq!(camera(text), None, "{text:?}");
        }
    }

    #[test]
    fn writes_the_time_it_was_for_the_family() {
        let shared = include_str!("../../../fixtures/shared/local-times.json");
        let shared: serde_json::Value = serde_json::from_str(shared).unwrap();
        for time in shared["times"].as_array().unwrap() {
            let said = |key: &str| time[key].as_str().unwrap();
            let clock = Clock {
                zone: TimeZone::get(said("zone")).unwrap(),
                now: Timestamp::now(),
            };
            let moment: Timestamp = said("moment").parse().unwrap();
            assert_eq!(clock.written(moment), said("written"));
        }
    }

    #[test]
    fn takes_the_camera_then_the_name_then_the_file() {
        let clock = chicago();
        let camera = camera_moment("2014:09:02 08:15:00", &clock);
        let file = 1_577_836_800_000; // 1 January 2020
        let got = |camera, name, modified| {
            let taken = when(camera, name, modified, &clock);
            (taken.date_source, taken.captured_at.unwrap_or_default())
        };
        assert_eq!(
            got(camera, "IMG_20130704_101500.jpg", file),
            (DateSource::Exif, "2014-09-02T08:15:00.000-05:00".into())
        );
        assert_eq!(
            got(None, "IMG_20130704_101500.jpg", file),
            (DateSource::Filename, "2013-07-04T10:15:00.000-05:00".into())
        );
        assert_eq!(
            got(None, "birthday.jpg", file + 7),
            (DateSource::FileDate, "2019-12-31T18:00:00.007-06:00".into())
        );
        assert_eq!(
            got(None, "birthday.jpg", 0),
            (DateSource::Unknown, String::new())
        );
    }

    #[test]
    fn a_files_date_counts_as_javascript_counts() {
        assert_eq!(js_milliseconds(116_444_736_000_000_000), 0);
        assert_eq!(js_milliseconds(116_444_736_000_000_000 + 12_345_678), 1234);
        assert!(js_milliseconds(0) < 0);
    }
}
