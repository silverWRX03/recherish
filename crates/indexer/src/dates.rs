//! When was a photo taken, or a home movie filmed? The same order as `dates.ts`: the camera's own
//! record, then the file name. Failing both, the file's own date is noted but never sorts anything
//! (`takenAt` in the schema package): the print waits in "Not sure when".

use std::ops::RangeInclusive;

use jiff::tz::TimeZone;
use jiff::{SignedDuration, Timestamp, civil};
use serde::Serialize;

use crate::notes::Note;

/// Where a date came from, as the schema names it. (`Exif` means "the camera's own record" for
/// movies too.)
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DateSource {
    Exif,
    Filename,
    FileDate,
    /// The person said so.
    Manual,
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
    pub(crate) fn moment(&self, wall: civil::DateTime) -> Option<Timestamp> {
        self.zone.to_ambiguous_timestamp(wall).compatible().ok()
    }

    /// The moment as this clock showed it, with the offset beside it, exactly as `localTime` in the
    /// schema package writes it: `2008-12-31T20:00:00.000-06:00`. The first ten letters are the day
    /// it was for the family. In UTC that evening is already the next day, and the next year.
    pub(crate) fn written(&self, at: Timestamp) -> String {
        let here = at.to_zoned_datetime(self.zone.clone());
        // Before the 1930s some places were seconds off the hour; an offset has no room for those.
        let behind: i32 = -here.offset().seconds();
        let ahead = -(behind + 30).div_euclid(60);
        let sign = if ahead < 0 { '-' } else { '+' };
        let (hours, minutes) = (ahead.abs() / 60, ahead.abs() % 60);
        let wall = here.strftime("%Y-%m-%dT%H:%M:%S.%3f");
        format!("{wall}{sign}{hours:02}:{minutes:02}")
    }

    /// The file's own date, if it has one.
    pub(crate) fn file_date(modified: i64) -> Option<Timestamp> {
        (modified > 0).then(|| Timestamp::from_millisecond(modified).ok())?
    }

    /// True for anything more than a day ahead: a clock set wrong, or not a date at all.
    pub(crate) fn is_ahead(&self, at: Timestamp) -> bool {
        at.duration_since(self.now) > SignedDuration::from_hours(24)
    }
}

/// Whether this is the day a clock begins that was never set, or whose battery ran out. A camera is still
/// on that day when it is next used, however long that is after. A family's own photo of the first of
/// January 2000 can't be told from those: it waits in "Not sure when", which is true of it too.
pub(crate) fn is_where_clocks_begin(day: civil::Date) -> bool {
    matches!(day.year(), 1970 | 1980 | 2000) && day.month() == 1 && day.day() == 1
}

/// The cascade, from what is known of a file. `modified` is in milliseconds since 1970, and `note` is
/// what Google Photos knew of it, if it came from there. `scanned`: a scanner made it, so `camera` is
/// only the day of the scan, which says no more than the file's own date.
pub(crate) fn when(
    camera: Option<Timestamp>,
    scanned: bool,
    name: &str,
    modified: i64,
    note: Option<Note>,
    clock: &Clock,
) -> Taken {
    let note = note.unwrap_or_default();
    let known = note.taken.filter(|at| !clock.is_ahead(*at));
    let own = Clock::file_date(modified);
    let scan = camera.filter(|_| scanned);
    // A scanner names its files by the day as well ("Scan_20240115"). Another day in the name of a scan is
    // one that a person wrote there.
    let same_day = |a: Timestamp, b: Timestamp| clock.written(a)[..10] == clock.written(b)[..10];
    let of_the_scan =
        |at: Timestamp| scanned && [scan, own].into_iter().flatten().any(|b| same_day(at, b));
    let wall = |at: Timestamp| at.to_zoned_datetime(clock.zone.clone()).datetime();
    let was_set = |at: &Timestamp| !is_where_clocks_begin(wall(*at).date()) && !clock.is_ahead(*at);
    // Cameras name their files by the same clock, to the second. A person writes only the day, which is
    // read as noon.
    let is_a_persons = |at: &Timestamp| wall(*at).time() == civil::time(12, 0, 0, 0);
    let named = || {
        let at = date_from_name(name, clock).filter(|at| !of_the_scan(*at))?;
        (was_set(&at) || is_a_persons(&at)).then_some(at)
    };
    let (at, date_source) = if let Some(at) = known.filter(|at| was_put_right(*at, camera, &note)) {
        (Some(at), DateSource::Manual)
    } else if let Some(at) = camera.filter(|at| !scanned && was_set(at)) {
        (Some(at), DateSource::Exif)
    } else if let Some(at) = named() {
        (Some(at), DateSource::Filename)
    } else if let Some(at) = scan.filter(was_set).or(known).or(own) {
        (Some(at), DateSource::FileDate)
    } else {
        (None, DateSource::Unknown)
    };
    Taken {
        captured_at: at.map(|at| clock.written(at)),
        date_source,
    }
}

/// Whether the person gave this date themselves in Google Photos, as people do for scans. Google
/// doesn't say so. What it does with a photo it knows nothing of is to take the file's own date, or the
/// day it was uploaded, and those are often the day of the scan. So a date counts only where neither
/// can be it: it isn't what the camera wrote, or it is from before there were such files.
fn was_put_right(at: Timestamp, camera: Option<Timestamp>, note: &Note) -> bool {
    // A camera's clock has no zone, so the same moment can seem to be most of a day off.
    let near = |other: Timestamp| at.duration_since(other).abs() <= SignedDuration::from_hours(26);
    if note.uploaded.is_some_and(near) {
        return false;
    }
    let day = |y| TimeZone::UTC.to_timestamp(civil::date(y, 1, 1).at(0, 0, 0, 0));
    match camera {
        Some(camera) => !near(camera),
        // 1970 and 1980 are where clocks begin that were never set.
        None => {
            day(2000).is_ok_and(|d| at < d)
                && ![1970, 1980].map(day).into_iter().flatten().any(near)
        }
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
    let day = |zone| at.to_zoned_datetime(zone).date();
    let (here, in_utc) = (day(clock.zone.clone()), day(TimeZone::UTC));
    let was_set = here.year() >= 1980 && ![here, in_utc].into_iter().any(is_where_clocks_begin);
    (was_set && !clock.is_ahead(at)).then_some(at)
}

/// Windows counts tenths of a microsecond since 1601; JavaScript, milliseconds since 1970.
pub(crate) fn js_milliseconds(windows: u64) -> i64 {
    const TO_1970: i64 = 11_644_473_600_000;
    i64::try_from(windows / 10_000).map_or(0, |ms| ms - TO_1970)
}

/// The other way round.
pub(crate) fn windows_time(js: i64) -> u64 {
    const TO_1970: i64 = 11_644_473_600_000;
    u64::try_from(js + TO_1970).unwrap_or(0) * 10_000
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
            "1980-01-01T00:00:20.000000Z",
            "2000-01-01T00:03:20.000000Z",
            "2000-01-01 09:03:20",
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
            let taken = when(camera, false, name, modified, None, &clock);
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
    fn a_camera_whose_clock_was_never_set_or_is_ahead_is_not_believed() {
        let clock = chicago();
        let got = |taken: &str, name| {
            let camera = camera_moment(taken, &clock);
            when(camera, false, name, 1_577_836_800_000, None, &clock)
        };
        for wrong in [
            "1970:01:01 00:00:12",
            "1980:01:01 00:03:00",
            "2000:01:01 00:00:00",
            "2000:01:01 21:12:00",
            "2031:05:06 10:00:00",
            "2098:07:04 10:00:00",
        ] {
            // "Not sure when", and never the first or the last thing in the story.
            let taken = got(wrong, "DSC00012.JPG");
            assert_eq!(taken.date_source, DateSource::FileDate, "{wrong}");
            assert_eq!(&taken.captured_at.unwrap()[..10], "2019-12-31");
            // The name may know better.
            let taken = got(wrong, "IMG_20140902_081500.jpg");
            assert_eq!(taken.date_source, DateSource::Filename, "{wrong}");
            assert_eq!(&taken.captured_at.unwrap()[..10], "2014-09-02");
        }
        for right in [
            "1979:12:31 23:59:00",
            "1980:01:02 00:03:00",
            "1999:12:31 23:59:00",
            "2000:01:02 10:00:00",
            "2009:01:01 00:03:00",
            "2026:12:22 23:00:00",
        ] {
            let taken = got(right, "DSC00012.JPG");
            assert_eq!(taken.date_source, DateSource::Exif, "{right}");
        }
        // Nor is a scanner's, even for the day of the scan.
        let scan = camera_moment("2098:07:04 10:00:00", &clock);
        let taken = when(scan, true, "a.jpg", 1_577_836_800_000, None, &clock);
        assert_eq!(&taken.captured_at.unwrap()[..10], "2019-12-31");
    }

    #[test]
    fn a_name_given_by_such_a_clock_is_not_believed_either() {
        let clock = chicago();
        let got = |name| when(None, false, name, 1_577_836_800_000, None, &clock).date_source;
        for name in [
            "IMG_19700101_000012.jpg",
            "VID_19800101_000300.mp4",
            "2000-01-01 05.12.00.jpg",
        ] {
            assert_eq!(got(name), DateSource::FileDate, "{name}");
        }
        // Only a person writes the day and no time.
        for name in ["1980-01-01 Grandma.jpg", "New Year 2000-01-01.jpg"] {
            assert_eq!(got(name), DateSource::Filename, "{name}");
        }
    }

    #[test]
    fn a_scanner_only_knows_the_day_of_the_scan() {
        let shared = include_str!("../../../fixtures/shared/tells.json");
        let shared: serde_json::Value = serde_json::from_str(shared).unwrap();
        let clock = chicago();
        let at = |wall: &serde_json::Value| {
            let wall: civil::DateTime = wall.as_str()?.parse().unwrap();
            clock.moment(wall)
        };
        for file in shared["dates"].as_array().unwrap() {
            let said = |key: &str| file[key].as_str().unwrap();
            let taken = when(
                at(&file["taken"]),
                file["scanned"].as_bool().unwrap(),
                said("name"),
                at(&file["modified"]).unwrap().as_millisecond(),
                None,
                &clock,
            );
            let source = serde_json::to_value(taken.date_source).unwrap();
            assert_eq!(source, file["source"], "{file}");
            assert_eq!(&taken.captured_at.unwrap()[..10], said("day"), "{file}");
        }
    }

    #[test]
    fn google_is_believed_where_only_the_person_can_have_said_it() {
        let clock = chicago();
        let at = |text: &str| text.parse::<Timestamp>().unwrap();
        let got = |camera: Option<&str>, name, taken: &str, uploaded: &str| {
            let note = Note {
                taken: Some(at(taken)),
                uploaded: Some(at(uploaded)),
                trashed: false,
            };
            let camera = camera.map(at);
            let taken = when(camera, false, name, 1_577_836_800_000, Some(note), &clock);
            let day = taken.captured_at.unwrap()[..10].to_string();
            (taken.date_source, day)
        };
        let is = |got: (DateSource, String), source, day: &str| {
            assert_eq!(got, (source, day.to_string()));
        };
        let up = "2020-05-05T12:00:00Z";
        // The same moment, but for the zone.
        let camera = Some("2014-09-02T13:15:00Z");
        is(
            got(camera, "a.jpg", "2014-09-02T08:15:00Z", up),
            DateSource::Exif,
            "2014-09-02",
        );
        // A scanner writes the day of the scan; the family knew better.
        let scanner = Some("2019-11-03T15:00:00Z");
        is(
            got(scanner, "a.jpg", "1987-06-14T17:00:00Z", up),
            DateSource::Manual,
            "1987-06-14",
        );
        is(
            got(None, "a.jpg", "1958-06-14T17:00:00Z", up),
            DateSource::Manual,
            "1958-06-14",
        );
        // Google knew nothing, and took the day it came.
        is(
            got(scanner, "a.jpg", "2020-05-05T11:00:00Z", up),
            DateSource::Exif,
            "2019-11-03",
        );
        // It may only be the file's own date: noted, and in "Not sure when".
        is(
            got(None, "a.jpg", "2016-03-01T17:00:00Z", up),
            DateSource::FileDate,
            "2016-03-01",
        );
        is(
            got(None, "a.jpg", "1980-01-01T00:00:00Z", up),
            DateSource::FileDate,
            "1979-12-31",
        );
        is(
            got(None, "IMG-20140902-WA0001.jpg", "2016-03-01T17:00:00Z", up),
            DateSource::Filename,
            "2014-09-02",
        );
        // A date that hasn't come yet is none.
        is(
            got(None, "a.jpg", "2031-01-01T17:00:00Z", up),
            DateSource::FileDate,
            "2019-12-31",
        );
    }

    #[test]
    fn a_files_date_counts_as_javascript_counts() {
        assert_eq!(
            js_milliseconds(windows_time(1_577_836_800_123)),
            1_577_836_800_123
        );
        assert_eq!(windows_time(i64::MIN / 2), 0);
        assert_eq!(js_milliseconds(116_444_736_000_000_000), 0);
        assert_eq!(js_milliseconds(116_444_736_000_000_000 + 12_345_678), 1234);
        assert!(js_milliseconds(0) < 0);
    }
}
