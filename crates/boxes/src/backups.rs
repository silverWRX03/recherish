//! Earlier copies of a box, in its `backups` folder: the last 20 saves, at most one every 10 minutes,
//! plus the first of each of the last 14 days (S7).

use std::fs;
use std::io;
use std::path::Path;

use time::format_description::BorrowedFormatItem;
use time::macros::format_description;
use time::{Duration, OffsetDateTime};

use crate::disk::{Disk, is_real_folder};

pub(crate) const FOLDER: &str = "backups";
const APART: Duration = Duration::minutes(10);
const NEWEST: usize = 20;
const DAYS: i64 = 14;
/// A backup dated further ahead than this was made while the PC's clock was wrong.
const AHEAD: Duration = Duration::days(1);

/// The day and time on the family's own clock, readable in Explorer, with the offset so that copies
/// stay in order when the clocks change.
const STAMP: &[BorrowedFormatItem<'_>] = format_description!(
    "[year]-[month]-[day] [hour]-[minute]-[second] [offset_hour sign:mandatory][offset_minute]"
);

#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Backup {
    pub name: String,
    pub at: OffsetDateTime,
}

pub(crate) fn stamp(at: OffsetDateTime) -> io::Result<String> {
    at.format(STAMP).map_err(io::Error::other)
}

/// The backups in a box, oldest first. Anything else in the folder is someone else's, and left alone.
pub(crate) fn kept(home: &Path) -> Vec<Backup> {
    let folder = home.join(FOLDER);
    let mut found = Vec::new();
    if !is_real_folder(&folder) {
        return found;
    }
    for entry in fs::read_dir(folder).into_iter().flatten().flatten() {
        let Ok(name) = entry.file_name().into_string() else {
            continue;
        };
        if let Some(at) = name
            .strip_suffix(".json")
            .and_then(|s| OffsetDateTime::parse(s, STAMP).ok())
            && entry.file_type().is_ok_and(|t| t.is_file())
        {
            found.push(Backup { name, at });
        }
    }
    found.sort_by(|a, b| a.at.cmp(&b.at).then_with(|| a.name.cmp(&b.name)));
    found
}

/// Clears what a crash left in a box's backups folder.
pub(crate) fn sweep(home: &Path) {
    let folder = home.join(FOLDER);
    if !is_real_folder(&folder) {
        return;
    }
    for file in fs::read_dir(folder).into_iter().flatten().flatten() {
        let name = file.file_name();
        let backup = name.to_str().and_then(|n| n.strip_suffix(".json.new"));
        if backup.is_some_and(|s| OffsetDateTime::parse(s, STAMP).is_ok()) {
            let _ = fs::remove_file(file.path());
        }
    }
}

/// Keeps a copy of this save if one is due, and lets go of the ones no longer needed.
pub(crate) fn keep(disk: &Disk, home: &Path, text: &str, now: OffsetDateTime) -> io::Result<bool> {
    let mut all = kept(home);
    if !is_due(&all, now) {
        return Ok(false);
    }
    let folder = home.join(FOLDER);
    if !is_real_folder(&folder) {
        fs::create_dir(&folder)?;
    }
    let name = format!("{}.json", stamp(now)?);
    disk.write_whole(&folder.join(&name), text.as_bytes())?;
    all.retain(|b| b.name != name);
    all.push(Backup { name, at: now });
    all.sort_by_key(|b| b.at);
    for old in no_longer_needed(&all, now) {
        // One that can't be removed now is tried again at the next backup.
        let _ = fs::remove_file(folder.join(&old.name));
        disk.step("old backup let go")?;
    }
    Ok(true)
}

/// Ten minutes since the last one, or the first save of a day.
fn is_due(kept: &[Backup], now: OffsetDateTime) -> bool {
    // Only those before now count: a clock put back must not stop backups until it catches up.
    kept.iter()
        .rfind(|b| b.at <= now)
        .is_none_or(|last| now - last.at >= APART || last.at.date() != now.date())
}

/// `all` is oldest first.
fn no_longer_needed(all: &[Backup], now: OffsetDateTime) -> Vec<&Backup> {
    // Those from a wrong clock are the first to go, or they would push out every new one.
    let (ahead, past): (Vec<_>, Vec<_>) = all.iter().partition(|b| b.at - now > AHEAD);
    let ranked: Vec<&Backup> = ahead.into_iter().chain(past).collect();
    let older = &ranked[..ranked.len().saturating_sub(NEWEST)];
    let first_of_its_day = |b: &Backup| {
        let age = (now.date() - b.at.date()).whole_days();
        (0..DAYS).contains(&age) && all.iter().find(|x| x.at.date() == b.at.date()) == Some(b)
    };
    older
        .iter()
        .copied()
        .filter(|b| !first_of_its_day(b))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    fn at(times: &[OffsetDateTime]) -> Vec<Backup> {
        times
            .iter()
            .map(|&at| Backup {
                name: stamp(at).unwrap(),
                at,
            })
            .collect()
    }

    #[test]
    fn names_are_read_back_as_they_were_written() {
        for t in [
            datetime!(2026-12-22 21:04:09 -5),
            datetime!(2026-12-22 21:04:09 +05:45),
            datetime!(2026-01-02 03:04:05 -03:30),
            datetime!(2026-01-02 03:04:05 UTC),
        ] {
            let back = OffsetDateTime::parse(&stamp(t).unwrap(), STAMP).unwrap();
            assert_eq!((back, back.offset()), (t, t.offset()));
        }
        assert_eq!(
            stamp(datetime!(2026-12-22 21:04:09 -5)).unwrap(),
            "2026-12-22 21-04-09 -0500"
        );
    }

    #[test]
    fn due_every_ten_minutes_and_on_a_new_day() {
        let one = at(&[datetime!(2026-12-22 23:55 -5)]);
        assert!(is_due(&[], datetime!(2026-12-22 23:55 -5)));
        assert!(!is_due(&one, datetime!(2026-12-22 23:59:59 -5)));
        assert!(
            is_due(&one, datetime!(2026-12-23 00:00 -5)),
            "the first of the day"
        );
        let evening = at(&[datetime!(2026-12-22 20:00 -5)]);
        assert!(!is_due(&evening, datetime!(2026-12-22 20:09:59 -5)));
        assert!(is_due(&evening, datetime!(2026-12-22 20:10 -5)));
    }

    #[test]
    fn a_wrong_clock_stops_nothing() {
        let now = datetime!(2026-12-22 20:00 -5);
        let mut all = at(&[now]);
        all.extend((0..20).map(|i| at(&[datetime!(2031-01-01 08:00 -5) + APART * i]).remove(0)));
        assert!(is_due(&all[1..], now), "only backups from the future");
        let gone = no_longer_needed(&all, now);
        assert_eq!(gone, [&all[1]], "the future ones go first");
    }

    #[test]
    fn days_are_the_familys_own_when_the_clocks_change() {
        // Kept as the first of its day at 00:10 summer time; an hour later on the clock's new offset
        // it would fall on the day before.
        let mut times = vec![
            datetime!(2026-10-31 20:00 -4),
            datetime!(2026-11-01 00:10 -4),
        ];
        times.extend((0..20).map(|i| datetime!(2026-11-02 18:00 -5) + APART * i));
        let all = at(&times);
        assert_eq!(
            no_longer_needed(&all, datetime!(2026-11-02 21:10 -5)),
            Vec::<&Backup>::new()
        );
    }
}
