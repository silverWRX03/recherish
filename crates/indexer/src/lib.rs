//! Adding photos and home movies from the PC (docs/phases/phase-2.md, "Adding from the PC", and
//! docs/phases/phase-photos-stay.md: they stay where they are).
//!
//! It does what `importer.ts` does in the browser, straight from the disk: the same ids, the same
//! small copies, the same dates and the same counts, so a box looks the same whichever way a photo
//! came in. Movies come in more kinds here than a browser can play. In order:
//!
//! 1. [`look`] walks what was dropped and sorts it out. A zip is looked into like a folder. Nothing
//!    still online is opened.
//! 2. [`check_room`] says whether it will fit, before anything is copied (V6).
//! 3. [`Adding::add`] fingerprints, dates and shrinks, many files at once, and copies them into the box only if that
//!    is wanted. While a photo is open it is looked at: how sharp it is, what it looks like, and whether it is a
//!    picture of a screen.
//!
//! The files people drop are only ever opened for reading (invariant 3).

#![deny(unsafe_code)]
// The tests make their stand-ins with small numbers.
#![cfg_attr(test, allow(clippy::cast_possible_truncation, clippy::cast_sign_loss))]

mod add;
mod bare;
mod camera;
mod claims;
mod cleared;
mod copy;
mod dates;
mod gate;
mod give;
mod kinds;
mod look;
mod movie;
mod not_opened;
mod notes;
mod pictures;
mod room;
mod seeing;
mod source;
mod tells;
mod turns;
mod windows;

pub use add::{
    Adding, Asset, AssetType, CameFrom, Ended, Helper, ImportResult, Look, NoHelper, Places,
    Progress, Seen, Step, TurnedAway, copies_again,
};
pub use bare::bare_jpeg;
pub use dates::{Clock, DateSource, Taken, date_from_name};
pub use give::Giving;
pub use kinds::Kind;
pub use look::{Attributes, Found, InCloud, Incoming, LivePair, Pc, Stop, look, look_and_download};
pub use movie::{MovieRecord, playable_now, read_movie, still_moment};
pub use not_opened::{NotOpened, Why};
pub use pictures::{GIVEN_EDGE, Picture, Sizes, THUMB_SIZES, small_size, thumb_name, working_name};
pub use room::{Disk, DriveRoom, NewFile, Room, check_room};
pub use source::from_zip;
