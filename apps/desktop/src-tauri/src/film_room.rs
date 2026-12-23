//! Is there room for the TV video? Asked before it is begun, and again before each piece.

use std::path::Path;

use recherish_indexer::Disk;

use crate::boxes_on_pc::{Answer, Why};

/// The most one picture of the video takes, with its share of the sound: 12 and 0.192 million bits a second
/// are as much as the recipe allows (`filming.rs`). Most take less than half of it.
const PICTURE: u64 = (12_000_000 + 192_000) / 8 / 30;
/// Left free on the PC's own drive, so that Windows stays well.
const SPARE: u64 = 1024 * 1024 * 1024;
/// Left free where the video goes. It may be a small stick.
const SPARE_THERE: u64 = 20 * 1024 * 1024;

/// `to_make` pictures are still to be made, of a video of `pictures`. Its pieces and the joined video lie in
/// `work`, on the PC, and the finished one goes to `place`. Trouble is "pc full" or, for the place, "no room".
pub fn check(
    work: &Path,
    place: &Path,
    to_make: u32,
    pictures: u32,
    disk: &dyn Disk,
) -> Answer<()> {
    let bytes = |pictures: u32| u64::from(pictures) * PICTURE;
    let video = bytes(pictures);
    // A drive that can't be asked may still have room.
    let (here, there) = (disk.room(work).ok(), disk.room(place).ok());
    let need = bytes(to_make) + video + SPARE;
    if let Some(here) = &here
        && here.free < need
    {
        return Err(full("pc full", need, here.free));
    }
    // On the same drive that is enough for the copy too: the pieces are let go before it is made.
    let same = here.is_some_and(|here| there.as_ref().is_some_and(|t| t.drive == here.drive));
    let need = video + SPARE_THERE;
    match there {
        Some(there) if !same && there.free < need => Err(full("no room", need, there.free)),
        _ => Ok(()),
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
        let work = Path::new("C:\\cache\\filming");
        let asked = check(work, Path::new(place), to_make, PICTURES, drives);
        asked.err().map(|why| why.kind)
    }

    #[test]
    fn eight_minutes_take_about_700_mb_twice_on_the_pc() {
        let video = u64::from(PICTURES) * PICTURE;
        assert!((650 * MB..750 * MB).contains(&video));
        for place in ["C:\\Videos", "E:\\"] {
            let there = Some(64 * SPARE);
            let enough = Drives(2 * video + SPARE, there);
            assert_eq!(trouble(place, PICTURES, &enough), None);
            let short = Drives(2 * video + SPARE - 1, there);
            assert_eq!(trouble(place, PICTURES, &short), Some("pc full"));
        }
    }

    #[test]
    fn what_is_made_already_takes_no_more_room() {
        let video = u64::from(PICTURES) * PICTURE;
        let drives = Drives(video + video / 2 + SPARE, None);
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
    fn a_drive_that_cant_be_asked_may_have_room() {
        assert_eq!(trouble("E:\\", PICTURES, &Drives(64 * SPARE, None)), None);
    }
}
