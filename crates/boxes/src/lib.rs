//! Recherish's boxes as folders on the PC (docs/phases/phase-2.md, milestone 2.1).
//!
//! ```text
//! <boxes>/Emma/project.json              the box itself
//! <boxes>/Emma/backups/<when>.json       earlier saves
//! <boxes>/Emma/media/originals/<file>    the photos and movies copied in, never changed
//! <boxes>/Emma/media/parts/<file>        what plays of a movie that is too long to copy
//! <boxes>/Emma/media/small/<file>        small copies of what isn't copied in
//! <boxes>/Emma/media/recording/<file>    a message, only until the box has been saved with it
//! <cache>/<box id>/<file>                small copies, made again whenever they're missing
//! <app>/lying/<box id>.jsonl             where the others lie on this PC
//! ```
//!
//! Everything goes through [`Library`]. It reads the time only from its caller, knows nothing of
//! windows or the page, and trusts no name that comes from either.

mod backups;
mod check;
mod disk;
mod drives;
mod error;
mod library;
mod lying;
mod messages;
mod names;
mod originals;
mod recycle;
mod remembered;
#[cfg(test)]
mod testing;
#[cfg(test)]
mod tests;
mod whole;

pub use disk::{
    A_MINUTE, A_WHILE, SPARE, is_held, open_source, patiently, patiently_for, safely_there,
};
pub use drives::{Loose, loose, on_one_drive};
pub use error::{Error, Result};
pub use library::{
    Arrived, Away, Backup, BoxSummary, Earlier, Library, Opened, Place, Saved, Shelf, Unreadable,
};
pub use lying::{Lies, Piece, Stamp};
pub use messages::{Message, Note, Recording, SOUNDS, is_sound, recorded_here, seconds_of};
pub use names::{BoxId, safe_name};
pub use originals::{Incoming, Original};
pub use recycle::{Bin, RecycleBin};
pub use remembered::Whereabouts;
/// The time a caller passes in: `now_local()`, so that a day is the family's day.
pub use time::OffsetDateTime;
pub use whole::{AssetFile, FromZip, Kept, MoviePart};
