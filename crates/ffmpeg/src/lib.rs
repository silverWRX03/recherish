//! Runs FFmpeg, the helper program that opens home movies (`ffmpeg/` at the top of the repo says how
//! ours is made). It never shows a window, stays out of the way of whatever else the PC is doing unless it
//! is only a short look at a file, and ends when it is told to, or when the app does.
//!
//! What it is asked is always written here, in our own code. A family's file names go in only as
//! [`file`] writes them, so that none can be taken for an instruction.

mod job;
mod loud;
mod movie;
mod record;
mod run;

use std::ffi::OsString;
use std::ops::Range;
use std::path::{Path, PathBuf};
use std::time::Duration;

pub use loud::{AS_AAC, Loud, Sounding, copied, in_both_ears};
use movie::Combs;
pub use movie::{Lines, Movie};
pub use record::{Picture, Rate, Record, Sound};
use run::Turn;
pub use run::{Failed, Pressing};

/// The helper, in the folder it was put in.
#[derive(Clone, Debug)]
pub struct Ffmpeg {
    folder: PathBuf,
    /// Whose turn it is while it makes copies.
    turn: Turn,
}

/// A copy of no more than so many seconds is soon made.
const SOON_MADE: f64 = 30.0;

/// Longer than any still or record takes, even from a slow stick.
const SHORT_WORK: Duration = Duration::from_secs(60);

/// Longer than anything done with the whole of a movie takes, even on a slow laptop. A strange file
/// that would keep it busy for ever is given up on after this.
fn long_work(movie: &Record) -> Duration {
    let minutes = movie.duration_sec.unwrap_or(0.0).min(1e6) / 60.0;
    Duration::from_secs(20 * 60) + Duration::from_secs_f64(minutes * 30.0 * 60.0)
}

/// How much work a new movie may take that has to be read to its end, by its size in bytes. The slowest kinds were
/// measured at 7 seconds for a gigabyte, and a slow laptop needs some times as many.
fn work_for_new(bytes: u64) -> Duration {
    Duration::from_secs(2 * 60) + Duration::from_secs(bytes.div_ceil(1 << 30) * 60)
}

impl Ffmpeg {
    /// None when it isn't there.
    pub fn in_folder(folder: &Path) -> Option<Self> {
        let there = |name| folder.join(name).is_file();
        (there("ffmpeg.exe") && there("ffprobe.exe")).then(|| Self {
            folder: folder.to_owned(),
            turn: Turn::After,
        })
    }

    /// The same helper for somebody who has just pressed a button and waits for a copy of so many seconds. A
    /// short one doesn't let everything else on the PC go first: on a busy one it might get no turn for minutes.
    pub fn waited_for(&self, seconds: f64) -> Self {
        if seconds <= SOON_MADE {
            return self.in_its_turn();
        }
        Self {
            folder: self.folder.clone(),
            turn: Turn::After,
        }
    }

    /// The same helper for the last bit of something long that somebody waits for. Letting all others go first, 14
    /// seconds of work took a full PC three minutes.
    pub fn in_its_turn(&self) -> Self {
        Self {
            folder: self.folder.clone(),
            turn: Turn::Now,
        }
    }

    /// Runs FFmpeg and gives what it wrote to `pipe:1`. `stopped` is asked many times a second. Everything
    /// else on the PC goes first, unless it is [`waited_for`](Self::waited_for) or takes [its own
    /// turn](Self::in_its_turn).
    pub fn run(
        &self,
        how: impl IntoIterator<Item = OsString>,
        patience: Duration,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Vec<u8>, Failed> {
        run::run(
            &self.folder.join("ffmpeg.exe"),
            quietly(how),
            self.turn,
            patience,
            stopped,
        )
    }

    /// The same for a short look at a file that somebody is waiting for: it doesn't let the others go first.
    pub fn run_now(
        &self,
        how: impl IntoIterator<Item = OsString>,
        patience: Duration,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Vec<u8>, Failed> {
        let program = self.folder.join("ffmpeg.exe");
        run::run(&program, quietly(how), Turn::Now, patience, stopped)
    }

    /// The same for something it writes a great deal of: it is taken bit by bit as it comes, and none is kept.
    pub fn run_and_take(
        &self,
        how: impl IntoIterator<Item = OsString>,
        patience: Duration,
        stopped: &dyn Fn() -> bool,
        take: &mut (dyn FnMut(&[u8]) + Send),
    ) -> Result<(), Failed> {
        let program = self.folder.join("ffmpeg.exe");
        run::run_and_take(&program, quietly(how), self.turn, patience, stopped, take)
    }

    /// The same for something it says a great deal about: each line is heard as it comes, and none is kept.
    pub fn run_and_hear(
        &self,
        how: impl IntoIterator<Item = OsString>,
        patience: Duration,
        stopped: &dyn Fn() -> bool,
        hear: &mut (dyn FnMut(&str) + Send),
    ) -> Result<(), Failed> {
        self.run_and_take(how, patience, stopped, &mut in_lines(hear))
    }

    /// Starts FFmpeg on something it is to be fed through `pipe:0`. Once it is `stopped`, it ends within a second or
    /// so, whatever it is doing.
    pub fn press(
        &self,
        how: impl IntoIterator<Item = OsString>,
        stopped: impl Fn() -> bool + Send + 'static,
    ) -> Result<Pressing, Failed> {
        let first = ["-hide_banner", "-v", "error", "-n"];
        let all = first.into_iter().map(OsString::from).chain(how);
        Pressing::start(&self.folder.join("ffmpeg.exe"), all, stopped)
    }

    /// What a movie says about itself.
    pub fn record(&self, movie: &Path, stopped: &dyn Fn() -> bool) -> Result<Record, Failed> {
        let how = words("-hide_banner -v error -of json -show_format -show_streams");
        let how = how.chain([file(movie)]);
        let program = self.folder.join("ffprobe.exe");
        let said = run::run(&program, how, Turn::Now, SHORT_WORK, stopped)?;
        record::read(&said).ok_or_else(|| Failed::Refused("no record of it".to_owned()))
    }

    /// Looks a movie through: its record, and whether its pictures are really halves.
    pub fn look(&self, movie: &Path, stopped: &dyn Fn() -> bool) -> Result<Movie, Failed> {
        self.look_for(movie, long_work, stopped)
    }

    /// The same for one that is being added. Somebody waits for that, and nothing is made of it yet, so it is given
    /// up on much sooner.
    pub fn look_at_new(&self, movie: &Path, stopped: &dyn Fn() -> bool) -> Result<Movie, Failed> {
        let bytes = std::fs::metadata(movie).map_or(0, |m| m.len());
        self.look_for(movie, |_| work_for_new(bytes), stopped)
    }

    fn look_for(
        &self,
        movie: &Path,
        patience: impl Fn(&Record) -> Duration,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Movie, Failed> {
        let mut record = self.record(movie, stopped)?;
        let patience = patience(&record);
        let no_picture = || Failed::Refused("no picture in it".to_owned());
        let picture = record.picture.clone().ok_or_else(no_picture)?;
        let mut restarts = false;
        if record.kind == "mpeg"
            && let Some(counted) = self.count(movie, &picture, patience, stopped)?
        {
            // A disc starts its clock again at every recording, so its last moment says nothing.
            let said = record.duration_sec.replace(counted);
            restarts = said.is_none_or(|said| (said - counted).abs() > 1.0);
        }
        if record.duration_sec.is_none() {
            record.duration_sec = self.measure(movie, &picture, patience, stopped)?;
        }
        let lines = if picture.is_modern() || record.plays_as_it_is() {
            Lines::AsSaid
        } else {
            self.combs(movie, &record, &picture, stopped)?.lines()
        };
        let mut movie = Movie::new(movie, record, picture, lines);
        movie.restarts = restarts;
        Ok(movie)
    }

    /// How long a movie is that doesn't say so, from its first picture to its last: a browser's recording,
    /// one whose program was ended in the middle, or a download that was cut off. One picture is a photo.
    fn measure(
        &self,
        movie: &Path,
        picture: &Picture,
        patience: Duration,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Option<f64>, Failed> {
        let reaches = self.reaches(movie, picture.track, patience, stopped)?;
        Ok(reaches.map(|long| long + 1.0 / picture.own_rate().per_second()))
    }

    /// Whether it is really a song: a picture, or a moment of them, and then only sound.
    pub fn is_a_song(&self, movie: &Path, stopped: &dyn Fn() -> bool) -> Result<bool, Failed> {
        const A_MOMENT: f64 = 1.0;
        let record = self.record(movie, stopped)?;
        let (Some(picture), Some(sound)) = (&record.picture, &record.sound) else {
            return Ok(false);
        };
        let long = |track| self.reaches(movie, track, long_work(&record), stopped);
        let shown = long(picture.track)?.unwrap_or(0.0);
        let heard = long(sound.track)?.unwrap_or(0.0);
        Ok(shown <= A_MOMENT && heard > shown + A_MOMENT)
    }

    /// From the beginning of a track's first bit to that of its last. None when there aren't two.
    fn reaches(
        &self,
        movie: &Path,
        track: u32,
        patience: Duration,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Option<f64>, Failed> {
        let mut how: Vec<OsString> = words(&format!(
            "-v error -select_streams {track} -show_entries packet=pts_time,dts_time -of csv=p=0"
        ))
        .collect();
        how.push(file(movie));
        let program = self.folder.join("ffprobe.exe");
        let (mut first, mut last) = (f64::INFINITY, f64::NEG_INFINITY);
        // Where only one of its two times is known, it is that one. There can be millions, and none is kept.
        let mut hear = |line: &str| {
            if let Some(at) = line.split(',').find_map(|t| t.trim().parse::<f64>().ok()) {
                (first, last) = (first.min(at), last.max(at));
            }
        };
        run::run_and_take(
            &program,
            how,
            Turn::After,
            patience,
            stopped,
            &mut in_lines(&mut hear),
        )?;
        Ok((last > first).then_some(last - first))
    }

    /// How long a movie is, by counting its pictures. It has to be read to its end for that.
    fn count(
        &self,
        movie: &Path,
        picture: &Picture,
        patience: Duration,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Option<f64>, Failed> {
        let track = picture.track.to_string();
        let pictures = self.packets(movie, &track, patience, stopped)?;
        Ok(pictures.map(|n| f64::from(n) / picture.own_rate().per_second()))
    }

    /// How many pictures there are in a video we made: whether all of it is there.
    pub fn pictures(&self, video: &Path, stopped: &dyn Fn() -> bool) -> Result<u32, Failed> {
        let counted = self.packets(video, "v:0", SHORT_WORK * 5, stopped)?;
        Ok(counted.unwrap_or(0))
    }

    /// How many pictures a track has. None when there are none, or it can't be said.
    fn packets(
        &self,
        movie: &Path,
        track: &str,
        patience: Duration,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Option<u32>, Failed> {
        let mut how: Vec<OsString> = words(&format!(
            "-v error -count_packets -select_streams {track} -show_entries stream=nb_read_packets \
             -of csv=p=0"
        ))
        .collect();
        how.push(file(movie));
        let program = self.folder.join("ffprobe.exe");
        let said = run::run(&program, how, self.turn, patience, stopped)?;
        let said = String::from_utf8_lossy(&said);
        let counted = said.lines().find_map(|l| l.trim().parse().ok());
        Ok(counted.filter(|&n| n > 0))
    }

    /// Looks for combs in a few places, in light and dark alone: how colors are kept can look like
    /// combs to it. Tapes copied to a PC often don't say what they are.
    fn combs(
        &self,
        movie: &Path,
        record: &Record,
        picture: &Picture,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Combs, Failed> {
        let long = record.duration_sec.unwrap_or(0.0);
        let mut all = Combs::default();
        for part in [0.1, 0.5, 0.8] {
            let mut how: Vec<OsString> =
                words(&format!("-ss {:.3} -t 2 -i", long * part)).collect();
            how.push(file(movie));
            how.extend(words(&format!(
                "-map 0:{} -vf extractplanes=y,idet,metadata=mode=print:file=- -f null -",
                picture.track
            )));
            match self.run_now(how, SHORT_WORK, stopped) {
                Ok(said) => all.add(&String::from_utf8_lossy(&said)),
                // It may not open just there; the other places tell.
                Err(Failed::Refused(_)) => {}
                Err(e) => return Err(e),
            }
        }
        Ok(all)
    }

    /// The picture a movie shows at a moment, as a BMP file: whole, upright, and its own shape.
    pub fn still(
        &self,
        movie: &Movie,
        at_sec: f64,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Vec<u8>, Failed> {
        let track = movie.picture.track;
        let how = [
            words(&format!("-ss {at_sec:.3} -i")).collect(),
            vec![file(&movie.path)],
            words(&format!("-map 0:{track} -frames:v 1 -vf")).collect(),
            vec![OsString::from(movie.put_right(false))],
            words("-pix_fmt bgr24 -c:v bmp -f image2pipe pipe:1").collect(),
        ];
        let bmp = self.run_now(how.concat(), SHORT_WORK, stopped)?;
        if bmp.is_empty() {
            return Err(Failed::Refused("no picture there".to_owned()));
        }
        Ok(bmp)
    }

    /// Makes a movie's working copy (V2): one the app's window plays, and can set to an exact moment
    /// quickly. With a `part`, in seconds, it holds only that, and begins there. `to` must not be there
    /// yet. If it fails, what there is of it is left behind.
    pub fn copy(
        &self,
        movie: &Movie,
        part: Option<&Range<f64>>,
        sounding: Sounding,
        to: &Path,
        stopped: &dyn Fn() -> bool,
    ) -> Result<(), Failed> {
        let picture = &movie.picture;
        let mut how: Vec<OsString> = Vec::new();
        let (mut cut, mut cut_sound) = (String::new(), String::new());
        if let Some(Range { start, end }) = part {
            if movie.restarts {
                cut = format!("trim={start:.3}:{end:.3},setpts=PTS-{start:.3}/TB,");
                cut_sound = format!("atrim={start:.3}:{end:.3},asetpts=PTS-{start:.3}/TB,");
            } else {
                how.extend(words(&format!("-ss {start:.3} -t {:.3}", end - start)));
            }
        }
        how.extend(["-i".into(), file(&movie.path)]);
        how.extend(words(&format!("-map 0:{}", picture.track)));
        let sound = movie.record.sound.as_ref();
        if let Some(sound) = sound.filter(|_| sounding != Sounding::Silent) {
            how.extend(words(&format!(
                "-map 0:{} -af {cut_sound}{} {AS_AAC} -b:a 160k",
                sound.track,
                copied(sound.channels, sounding)
            )));
        }
        how.extend(["-vf".into(), (cut + &movie.put_right(true)).into()]);
        // A whole picture twice a second: Watch can then set it to any moment at once.
        let rate = picture.own_rate();
        let whole = (rate.per_second() / 2.0).round();
        let bits = movie.most_bits();
        how.extend(words(&format!(
            "-c:v libx264 -preset veryfast -crf 20 -maxrate {bits} -bufsize {} -profile:v high \
             -g {whole} -fps_mode cfr -r {}/{}",
            bits * 2,
            rate.pictures,
            rate.seconds
        )));
        // Nothing of the original's own words goes along, and some old kinds mix their tracks badly.
        how.extend(words(
            "-map_metadata -1 -map_chapters -1 -max_muxing_queue_size 9999 -f mp4",
        ));
        how.push(file(to));
        // Straight to the part, it takes seconds, however long the movie is.
        let (turn, patience) = if part.is_some() && !movie.restarts {
            (self.turn, SHORT_WORK * 5)
        } else {
            (Turn::After, long_work(&movie.record))
        };
        let program = self.folder.join("ffmpeg.exe");
        run::run(&program, quietly(how), turn, patience, stopped).map(drop)
    }
}

/// Never a question, never a file written over, and only what went wrong is said.
fn quietly(how: impl IntoIterator<Item = OsString>) -> impl Iterator<Item = OsString> {
    let first = ["-nostdin", "-hide_banner", "-v", "error", "-n"];
    first.into_iter().map(OsString::from).chain(how)
}

/// What comes bit by bit, line by line. A last line without an end isn't heard.
fn in_lines(hear: &mut (dyn FnMut(&str) + Send)) -> impl FnMut(&[u8]) + Send {
    let mut half = Vec::new();
    move |bit| {
        half.extend_from_slice(bit);
        let Some(end) = half.iter().rposition(|&b| b == b'\n') else {
            return;
        };
        String::from_utf8_lossy(&half[..=end])
            .lines()
            .for_each(&mut *hear);
        half.drain(..=end);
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_new_movie_is_given_up_on_after_a_while() {
        let minutes = |bytes| work_for_new(bytes).as_secs() / 60;
        assert_eq!(minutes(0), 2);
        assert_eq!(minutes(300 << 20), 3);
        // An evening of tape.
        assert_eq!(minutes(26 << 30), 28);
    }

    #[test]
    fn lines_are_heard_whole_however_they_come() {
        let mut heard = Vec::new();
        let mut hear = |line: &str| heard.push(line.to_owned());
        let mut take = in_lines(&mut hear);
        for bit in ["0.0", "4,0.04\n0.08", "\r\n", "", "0.12\n0.16\n0.2"] {
            take(bit.as_bytes());
        }
        drop(take);
        assert_eq!(heard, ["0.04,0.04", "0.08", "0.12", "0.16"]);
    }
}
