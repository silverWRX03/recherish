//! What can go wrong. The words here are for the log; what a parent reads is the app's to say.

use std::io;

#[derive(Debug, thiserror::Error)]
pub enum Error {
    /// The page asked for something that isn't a box's id.
    #[error("not a box id")]
    NotAnId,
    /// The page asked for a file by a name no file in a box has.
    #[error("not a name a file in a box can have")]
    NotAName,
    #[error("no such box")]
    NoSuchBox,
    #[error("no such file in this box")]
    NoSuchFile,
    #[error("this folder is not a box")]
    NotABox,
    #[error("a box with this id is already here")]
    AlreadyHere,
    /// Not written: the box failed its check (invariant 4).
    #[error("the box failed its check: {}", .0.join("; "))]
    Invalid(Vec<String>),
    /// Neither the box's file nor any of its backups can be read.
    #[error("nothing in this box can be read: {}", .0.join("; "))]
    Damaged(Vec<String>),
    /// Made by a later Recherish: by its version, or by keys we have never heard of. Left exactly as it
    /// is, so going back a version loses nothing.
    #[error("made with a newer Recherish (schema version {0})")]
    Newer(u64),
    /// A save for one box was sent to another.
    #[error("this belongs to another box")]
    AnotherBox,
    #[error("the name does not match what is in the file")]
    WrongFingerprint,
    /// Something in the box leads out of its folder, and is never followed.
    #[error("there is a link where the box should have a folder of its own")]
    Link,
    #[error("there is not enough room on the drive")]
    NoRoom,
    /// The boxes there are safe, but can't be seen until it is back.
    #[error("the drive or the network folder with the boxes isn't there")]
    Away,
    /// The box is still where it was.
    #[error("the Recycle Bin did not take the box: {0}")]
    NotRecycled(io::Error),
    #[error("{doing}: {source}")]
    Io {
        doing: &'static str,
        source: io::Error,
    },
}

pub type Result<T> = std::result::Result<T, Error>;

/// Says what was being done when the disk refused.
pub(crate) trait Doing<T> {
    fn doing(self, doing: &'static str) -> Result<T>;
}

impl<T> Doing<T> for io::Result<T> {
    fn doing(self, doing: &'static str) -> Result<T> {
        self.map_err(|source| match source.kind() {
            io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded => Error::NoRoom,
            _ => Error::Io { doing, source },
        })
    }
}
