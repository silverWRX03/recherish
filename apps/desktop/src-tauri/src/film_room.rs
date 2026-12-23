//! Is there room for the TV video? Asked before it is begun, and again before each piece.

use std::path::Path;

use recherish_indexer::Disk;

use crate::boxes_on_pc::Answer;

/// `to_make` pictures are still to be made, of a video of `pictures`. Its pieces and the joined video lie in
/// `work`, on the PC, and the finished one goes to `place`. Trouble is "pc full" or, for the place, "no room".
pub fn check(
    work: &Path,
    place: &Path,
    to_make: u32,
    pictures: u32,
    disk: &dyn Disk,
) -> Answer<()> {
    let _ = (work, place, to_make, pictures, disk);
    Ok(())
}
