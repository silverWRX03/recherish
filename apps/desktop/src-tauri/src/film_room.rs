//! Is there room for the TV video? Asked before it is begun, and again before each piece.

use std::path::Path;

use recherish_indexer::Disk;

use crate::boxes_on_pc::{Answer, Why};

/// The most bits a second a TV is given (T1), and what the sound takes of them.
const BITS: u64 = 12_000_000;
const SOUND: u64 = 192_000;
/// The most one picture of the video takes, with its share of the sound (`pressing.rs`). Most take less than half of it.
const PICTURE: u64 = (BITS + SOUND) / 8 / 30;
/// No video gets larger than this. The older kind of stick holds no file of 4 GB and more (4,294,967,295 bytes),
/// and this leaves room for what comes to it besides pictures and sound.
pub const LARGEST: u64 = 4_000_000_000;
/// The most one exact picture of a home movie takes, made ready for the page (`pressing::exact`). Clear ones take
/// about 300 KB; those of a grainy old tape several times that.
const EXACT: u64 = 1_500_000;
/// With less than this left on the PC, whatever went wrong went wrong because of it.
const NOTHING: u64 = 64 * 1024 * 1024;
/// Left free on the PC's own drive, so that Windows stays well.
const SPARE: u64 = 1024 * 1024 * 1024;
/// Left free where the video goes. It may be a small stick.
const SPARE_THERE: u64 = 20 * 1024 * 1024;

/// What the sound of one picture takes while everything heard is added up (`mixing.rs`).
const HEARD: u64 = crate::mixing::A_PICTURE;

/// The most so many pictures of one video take. However long it is, it goes into one file (`bits_a_second`).
pub fn at_most(pictures: u32) -> u64 {
    (u64::from(pictures) * PICTURE).min(LARGEST)
}

/// The most bits a second the pictures of a video get, that has so many of them. From about 40 minutes on it is a little
/// less than a TV takes, so that the video still goes onto the older kind of stick. A twentieth is left over: each piece
/// may begin with more than its share.
pub fn bits_a_second(pictures: u32) -> u64 {
    let all = LARGEST / 20 * 19 * 8 * 30 / u64::from(pictures.max(1));
    all.saturating_sub(SOUND).min(BITS)
}

/// `to_make` pictures are still to be made, of `round` that are told once, or more often. The pieces and the
/// joined video lie in `work`, on the PC, and the finished one goes to `place`. Trouble is "pc full" or, for the
/// place, "no room".
pub fn check(
    work: &Path,
    place: &Path,
    to_make: u32,
    round: u32,
    rounds: u32,
    disk: &dyn Disk,
) -> Answer<()> {
    let once = at_most(round);
    let video = if rounds > 1 {
        (once * u64::from(rounds)).min(LARGEST.max(once))
    } else {
        once
    };
    // A drive that can't be asked may still have room.
    let (here, there) = (disk.room(work).ok(), disk.room(place).ok());
    let same = matches!((&here, &there), (Some(here), Some(there)) if here.drive == there.drive);
    // Beside the pieces lies what is heard, and one round joined if it is told more often. On the same drive the
    // copy needs room too, but by then all of that is let go.
    let heard = u64::from(round) * HEARD;
    let one = heard + if rounds > 1 { once } else { 0 };
    let beside = if same { one.max(video - once) } else { one };
    let need = at_most(to_make) + beside + video + SPARE;
    if let Some(here) = &here
        && here.free < need
    {
        return Err(full("pc full", need, here.free));
    }
    let need = video + SPARE_THERE;
    match there {
        Some(there) if !same && there.free < need => Err(full("no room", need, there.free)),
        _ => Ok(()),
    }
}

/// Before a home movie is made into so many exact pictures, in `work`.
pub fn check_exact(work: &Path, pictures: u32, disk: &dyn Disk) -> Answer<()> {
    let need = u64::from(pictures) * EXACT + SPARE;
    match disk.room(work) {
        Ok(here) if here.free < need => Err(full("pc full", need, here.free)),
        _ => Ok(()),
    }
}

/// Something went wrong while `work` was written to. A full disk is said to be one, whatever was heard of it.
pub fn or_full(why: Why, work: &Path, disk: &dyn Disk) -> Why {
    match disk.room(work) {
        Ok(here) if why.kind == "no room" || here.free < NOTHING => {
            full("pc full", NOTHING, here.free)
        }
        _ => why,
    }
}

fn full(kind: &'static str, need: u64, free: u64) -> Why {
    Why {
        kind,
        more: format!("the video needs {need} bytes there, and {free} are free"),
    }
}

#[cfg(test)]
mod tests {
    use std::io;

    use recherish_indexer::{DriveRoom, NewFile};

    use super::*;

    /// Eight minutes.
    const PICTURES: u32 = 8 * 60 * 30;
    const LOUD: u64 = PICTURES as u64 * HEARD;
    const MB: u64 = 1024 * 1024;

    /// How much is free on C and on E. E can't be asked when that isn't said.
    struct Drives(u64, Option<u64>);

    impl Disk for Drives {
        fn room(&self, folder: &Path) -> io::Result<DriveRoom> {
            let on_c = folder.starts_with("C:\\");
            Ok(DriveRoom {
                drive: if on_c { "C:\\" } else { "E:\\" }.to_owned(),
                free: if on_c { Some(self.0) } else { self.1 }.ok_or(io::ErrorKind::NotFound)?,
            })
        }

        fn create(&self, _: &Path) -> io::Result<Box<dyn NewFile + '_>> {
            Err(io::ErrorKind::Unsupported.into())
        }
    }

    fn trouble(place: &str, to_make: u32, drives: &Drives) -> Option<&'static str> {
        told(1, place, to_make, drives)
    }

    fn told(rounds: u32, place: &str, to_make: u32, drives: &Drives) -> Option<&'static str> {
        let work = Path::new("C:\\cache\\filming");
        let asked = check(work, Path::new(place), to_make, PICTURES, rounds, drives);
        asked.err().map(|why| why.kind)
    }

    #[test]
    fn eight_minutes_take_about_700_mb_twice_on_the_pc() {
        let video = u64::from(PICTURES) * PICTURE;
        assert!((650 * MB..750 * MB).contains(&video));
        // And while they are joined, all that is heard.
        assert!((150 * MB..200 * MB).contains(&LOUD));
        for place in ["C:\\Videos", "E:\\"] {
            let there = Some(64 * SPARE);
            let enough = Drives(2 * video + LOUD + SPARE, there);
            assert_eq!(trouble(place, PICTURES, &enough), None);
            let short = Drives(2 * video + LOUD + SPARE - 1, there);
            assert_eq!(trouble(place, PICTURES, &short), Some("pc full"));
        }
    }

    #[test]
    fn what_is_made_already_takes_no_more_room() {
        let video = u64::from(PICTURES) * PICTURE;
        let drives = Drives(video + video / 2 + LOUD + SPARE, None);
        assert_eq!(trouble("C:\\Videos", PICTURES, &drives), Some("pc full"));
        assert_eq!(trouble("C:\\Videos", PICTURES / 2, &drives), None);
    }

    #[test]
    fn a_stick_only_has_to_hold_the_video() {
        let video = u64::from(PICTURES) * PICTURE;
        let stick = |free| Drives(64 * SPARE, Some(free));
        assert_eq!(trouble("E:\\", PICTURES, &stick(video + SPARE_THERE)), None);
        // However little of it is still to be made.
        assert_eq!(trouble("E:\\", 0, &stick(video)), Some("no room"));
    }

    #[test]
    fn there_has_to_be_room_for_the_pictures_of_a_home_movie_too() {
        let work = Path::new("C:\\cache\\filming");
        let kind = |free| check_exact(work, 240, &Drives(free, None)).err();
        assert!(kind(240 * EXACT + SPARE).is_none());
        let short = kind(240 * EXACT + SPARE - 1);
        assert_eq!(short.map(|why| why.kind), Some("pc full"));
    }

    #[test]
    fn a_full_disk_is_said_to_be_one() {
        let work = Path::new("C:\\cache\\filming");
        let told = |why, free| or_full(why, work, &Drives(free, None)).kind;
        // FFmpeg only says that it couldn't.
        assert_eq!(told(Why::asked_wrong("it refused"), 0), "pc full");
        assert_eq!(told(Why::asked_wrong("it refused"), SPARE), "failed");
        // It is the PC that is full, not the place that was chosen.
        assert_eq!(told(full("no room", 1, 0), SPARE), "pc full");
    }

    #[test]
    fn a_drive_that_cant_be_asked_may_have_room() {
        assert_eq!(trouble("E:\\", PICTURES, &Drives(64 * SPARE, None)), None);
    }

    #[test]
    fn about_an_hour_takes_no_more_than_one_file_may_hold() {
        let once = at_most(PICTURES);
        // Five times over is 3.6 GB, and seven times would be more than a file may hold.
        for (rounds, video) in [(5, 5 * once), (7, LARGEST)] {
            let stick = |free| Drives(64 * SPARE, Some(free));
            let enough = stick(video + SPARE_THERE);
            assert_eq!(told(rounds, "E:\\", PICTURES, &enough), None);
            let short = stick(video + SPARE_THERE - 1);
            assert_eq!(told(rounds, "E:\\", PICTURES, &short), Some("no room"));

            // The pieces, one round joined, and all of it. On the same drive, all of it twice at last.
            let elsewhere = Drives(2 * once + LOUD + video + SPARE, Some(64 * SPARE));
            assert_eq!(told(rounds, "E:\\", PICTURES, &elsewhere), None);
            let same = |short| Drives(2 * video + SPARE - short, None);
            assert_eq!(told(rounds, "C:\\Videos", PICTURES, &same(0)), None);
            let short = told(rounds, "C:\\Videos", PICTURES, &same(1));
            assert_eq!(short, Some("pc full"));
        }
    }

    #[test]
    fn however_long_the_story_is_its_video_goes_onto_an_old_stick() {
        let minutes = |n: u32| n * 60 * 30;
        // As much as a TV takes, for nearly every story there is.
        for n in [1, 8, 15, 30, 40] {
            assert_eq!(bits_a_second(minutes(n)), BITS);
        }
        // Then a little less: hardly any story needs even half of it.
        assert!((10_500_000..BITS).contains(&bits_a_second(minutes(45))));
        for n in [45, 54, 90, 180] {
            let pictures = minutes(n);
            let bytes = (bits_a_second(pictures) + SOUND) / 8 * u64::from(pictures) / 30;
            assert!(bytes <= LARGEST, "{n} minutes: {bytes}");
            assert_eq!(at_most(pictures), LARGEST);
        }
    }
}
