//! Recherish's boxes as folders on the PC (docs/phases/phase-2.md, milestone 2.1).
//!
//! ```text
//! <boxes>/Emma/project.json              the box itself
//! <boxes>/Emma/backups/<when>.json       earlier saves
//! <boxes>/Emma/media/originals/<file>    the photos and movies copied in, never changed
//! <cache>/<box id>/<file>                small copies, made again whenever they're missing
//! ```
//!
//! Everything goes through [`Library`]. It reads the time only from its caller, knows nothing of
//! windows or the page, and trusts no name that comes from either.

mod backups;
mod check;
mod disk;
mod error;
mod library;
mod names;
mod originals;
mod recycle;
#[cfg(test)]
mod testing;
#[cfg(test)]
mod tests;

pub use disk::{A_MINUTE, patiently, patiently_for};
pub use error::{Error, Result};
pub use library::{
    Arrived, Backup, BoxSummary, Earlier, Library, Opened, Place, Saved, Shelf, Unreadable,
};
pub use names::{BoxId, safe_name};
pub use originals::{Incoming, Original};
pub use recycle::{Bin, RecycleBin};
/// The time a caller passes in: `now_local()`, so that a day is the family's day.
pub use time::OffsetDateTime;
