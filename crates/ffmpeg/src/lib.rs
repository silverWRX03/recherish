//! Runs FFmpeg, the helper program that opens home movies (`ffmpeg/` at the top of the repo says how
//! ours is made). It never shows a window, stays out of the way of whatever else the PC is doing, and
//! ends when it is told to, or when the app does.
//!
//! What it is asked is always written here, in our own code. A family's file names go in only as
//! [`file`] writes them, so that none can be taken for an instruction.

mod job;
mod record;
mod run;

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Duration;

pub use record::{Picture, Record, Sound};
pub use run::Failed;

/// The helper, in the folder it was put in.
#[derive(Clone, Debug)]
pub struct Ffmpeg {
    folder: PathBuf,
}

/// Longer than any still or record takes, even from a slow stick.
const SHORT_WORK: Duration = Duration::from_secs(60);

impl Ffmpeg {
    /// None when it isn't there.
    pub fn in_folder(folder: &Path) -> Option<Self> {
        let there = |name| folder.join(name).is_file();
        (there("ffmpeg.exe") && there("ffprobe.exe")).then(|| Self {
            folder: folder.to_owned(),
        })
    }

    /// Runs FFmpeg and gives what it wrote to `pipe:1`. `stopped` is asked many times a second.
    pub fn run(
        &self,
        how: impl IntoIterator<Item = OsString>,
        patience: Duration,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Vec<u8>, Failed> {
        // Never a question, never a file written over, and only what went wrong is said.
        let first = ["-nostdin", "-hide_banner", "-v", "error", "-n"];
        let all = first.into_iter().map(OsString::from).chain(how);
        run::run(&self.folder.join("ffmpeg.exe"), all, patience, stopped)
    }

    /// What a movie says about itself.
    pub fn record(&self, movie: &Path, stopped: &dyn Fn() -> bool) -> Result<Record, Failed> {
        let how = words("-hide_banner -v error -of json -show_format -show_streams");
        let how = how.chain([file(movie)]);
        let said = run::run(&self.folder.join("ffprobe.exe"), how, SHORT_WORK, stopped)?;
        record::read(&said).ok_or_else(|| Failed::Refused("no record of it".to_owned()))
    }

    /// The picture a movie shows at a moment, as a BMP file: whole, upright, and its own shape.
    pub fn still(
        &self,
        movie: &Path,
        at_sec: f64,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Vec<u8>, Failed> {
        let how = [
            words(&format!("-ss {at_sec:.3} -i")).collect(),
            vec![file(movie)],
            // Old tapes have dots that aren't square: they are drawn square before anything else.
            words("-map 0:v:0 -frames:v 1 -vf scale=trunc(iw*sar/2)*2:ih,setsar=1").collect(),
            words("-c:v bmp -f image2pipe pipe:1").collect(),
        ];
        let bmp = self.run(how.concat(), SHORT_WORK, stopped)?;
        if bmp.is_empty() {
            return Err(Failed::Refused("no picture there".to_owned()));
        }
        Ok(bmp)
    }
}

/// Our own words to it, split at the spaces.
pub fn words(all: &str) -> impl Iterator<Item = OsString> {
    all.split(' ').map(OsString::from)
}

/// A file's name as FFmpeg must be told it. Without `file:` in front, a name could start with a dash
/// and be an option, or hold a word such as `concat:` and be a list of others.
pub fn file(path: &Path) -> OsString {
    let mut name = OsString::from("file:");
    name.push(path);
    name
}
