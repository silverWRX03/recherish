//! The sound of the TV video: every movie, message and song of the story's one list
//! (`packages/engine/src/sound.ts`), each exactly as loud as the list says, added up. They are taken one after
//! another, so it doesn't matter how many there are.
//!
//! What comes of it is one file of plain numbers, as long as the pictures to the very last number: a round begins
//! exactly with its first picture, however often the story is told.

use std::collections::HashMap;
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::ops::Range;
use std::path::Path;
use std::time::Duration;

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use boxes::patiently;
use recherish_ffmpeg::{Failed, Ffmpeg, file, in_both_ears, words};
use serde::Deserialize;

use crate::pressing::{EACH_SECOND, length};

/// So many numbers a second for each ear.
const A_SECOND: u32 = 48_000;
/// One number for each ear, 4 bytes each.
const BOTH: usize = 8;
/// What the sound of one picture takes.
pub const A_PICTURE: u64 = (A_SECOND / EACH_SECOND) as u64 * BOTH as u64;
/// How FFmpeg is told what is in the file.
pub const PLAIN: &str = "-f f32le -ar 48000 -ac 2";
/// So often a second it is said how loud a sound is to be.
const SAID: u32 = 1000;
/// So much is put before and after that, as FFmpeg looks ahead and back when it fills in the numbers between.
const AROUND: u32 = 100;
/// How long it gets for one sound. A song takes a second or two.
const PATIENCE: Duration = Duration::from_secs(5 * 60);

/// One sound in the story, as `Video.sounds` lists it. Times are in seconds.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct Sound {
    /// What it is called beside the page.
    pub file: String,
    /// Where in the file it begins, when in the story, and for how long it is heard.
    pub from: f64,
    pub start: f64,
    pub lasts: f64,
    /// How loud at which moment of the story, 0 to 1. Straight lines lie between them, and before the first and
    /// after the last it is as loud as they are.
    pub loud: Vec<(f64, f64)>,
}

/// The same as `loudnessOf` in the engine.
fn loud_at(loud: &[(f64, f64)], at: f64) -> f64 {
    let next = loud.partition_point(|(when, _)| *when <= at);
    let before = next.checked_sub(1).and_then(|n| loud.get(n));
    let level = match (before, loud.get(next)) {
        (Some((a, from)), Some((b, to))) => from + (to - from) * (at - a) / (b - a),
        (Some((_, only)), None) | (None, Some((_, only))) => *only,
        (None, None) => 0.0,
    };
    level.clamp(0.0, 1.0)
}

impl Sound {
    pub fn ends(&self) -> f64 {
        self.start + self.lasts
    }

    fn loud_at(&self, at: f64) -> f64 {
        loud_at(&self.loud, at)
    }

    /// How loud it is all along, as a sound of its own that the other is multiplied by. For both ears: with one
    /// for both, FFmpeg would take 3 dB off.
    fn track(&self) -> Vec<u8> {
        let around = f64::from(AROUND);
        let many = (self.lasts * f64::from(SAID)).ceil() + 2.0 * around;
        let mut all = Vec::new();
        let mut n = 0.0;
        while n < many {
            let at = self.start + (n - around) / f64::from(SAID);
            #[allow(clippy::cast_possible_truncation)] // Nobody hears the difference.
            let loud = (self.loud_at(at) as f32).to_le_bytes();
            all.extend(loud.iter().chain(&loud));
            n += 1.0;
        }
        all
    }
}

/// The small sounds under the story, as `Video.small` lists them: a ball that comes down, a pencil on paper. Nobody
/// recorded them, so there are no files: the page makes them, and gives their numbers along.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct Small {
    heard: Vec<One>,
    /// Each by its name: one number for both ears, 16 bits, written as letters (base64).
    made: HashMap<String, String>,
}

/// When one of them is heard, in seconds, and how loud.
#[derive(Clone, Debug, Default, Deserialize)]
struct One {
    source: String,
    start: f64,
    end: f64,
    loud: Vec<(f64, f64)>,
    /// It goes round and round for as long as it lasts.
    #[serde(default)]
    round: bool,
}

/// The file they are added up in. It begins as silence.
pub struct Mix {
    file: File,
    /// Which pictures it is the sound of.
    pictures: Range<u32>,
}

impl Mix {
    /// `to` must not be there yet.
    pub fn new(to: &Path, pictures: Range<u32>) -> io::Result<Self> {
        let file = File::options()
            .read(true)
            .write(true)
            .create_new(true)
            .open(to)?;
        file.set_len(u64::from(length(&pictures)) * A_PICTURE)?;
        Ok(Self { file, pictures })
    }

    /// Adds one sound, whose file is `from`. `track` is needed only meanwhile, and must not be there yet.
    pub fn add(
        &mut self,
        ffmpeg: &Ffmpeg,
        sound: &Sound,
        from: &Path,
        track: &Path,
        stopped: &dyn Fn() -> bool,
    ) -> Result<(), Failed> {
        let Some(heard) = ffmpeg.record(from, stopped)?.sound else {
            return Ok(());
        };
        std::fs::write(track, sound.track()).map_err(Failed::NotStarted)?;
        let first = numbers(sound.from);
        let mut how: Vec<_> = words("-i").chain([file(from)]).collect();
        how.extend(words(&format!("-f f32le -ar {SAID} -ac 2 -i")));
        how.push(file(track));
        how.extend(words(&format!(
            "-filter_complex [0:{}]{},aresample={A_SECOND},atrim=start_sample={first}:end_sample={},\
             asetpts=PTS-STARTPTS[s];[1:a]aresample={A_SECOND},atrim=start_sample={},\
             asetpts=PTS-STARTPTS[l];[s][l]amultiply[a] -map [a] {PLAIN} pipe:1",
            heard.track,
            in_both_ears(heard.channels),
            first + numbers(sound.lasts),
            AROUND * A_SECOND / SAID,
        )));

        let begins = u64::from(self.pictures.start) * A_PICTURE;
        let mut at = numbers(sound.start) * BOTH as u64;
        let mut went = Ok(());
        let mut left: Vec<u8> = Vec::new();
        ffmpeg.run_and_take(how, PATIENCE, stopped, &mut |bit| {
            left.extend_from_slice(bit);
            let whole = left.len() - left.len() % BOTH;
            // Only a part of the story may be wanted, and the sound may have begun before it.
            let before = usize::try_from(begins.saturating_sub(at)).unwrap_or(usize::MAX);
            let before = before.min(whole);
            if went.is_ok() {
                let into = (at + before as u64).saturating_sub(begins);
                went = self.put(into, &left[before..whole]);
            }
            at += whole as u64;
            left.drain(..whole);
        })?;
        went.map_err(Failed::NotStarted)?;
        // The next one waits until it is gone, and the last one goes with the rest.
        let _ = patiently(|| std::fs::remove_file(track));
        Ok(())
    }

    /// Adds all the small sounds. There may be thousands, each a fraction of a second long, so FFmpeg isn't asked.
    pub fn add_small(&mut self, small: &Small, stopped: &dyn Fn() -> bool) -> io::Result<()> {
        let mut made = HashMap::new();
        for (name, letters) in &small.made {
            let bytes = STANDARD.decode(letters).map_err(io::Error::other)?;
            let numbers = bytes.as_chunks::<2>().0.iter();
            let numbers: Vec<_> = numbers
                .map(|b| f32::from(i16::from_le_bytes(*b)) / 32767.0)
                .collect();
            made.insert(name.as_str(), numbers);
        }
        let begins = u64::from(self.pictures.start) * A_PICTURE;
        for one in &small.heard {
            if stopped() {
                break;
            }
            let Some(sound) = made.get(one.source.as_str()).filter(|s| !s.is_empty()) else {
                continue;
            };
            let first = numbers(one.start);
            let many = usize::try_from(numbers(one.end).saturating_sub(first)).unwrap_or(0);
            let many = if one.round {
                many
            } else {
                many.min(sound.len())
            };
            let mut both = Vec::with_capacity(many * BOTH);
            for (n, number) in sound.iter().cycle().take(many).enumerate() {
                #[allow(clippy::cast_precision_loss)] // Seconds of it.
                let at = one.start + n as f64 / f64::from(A_SECOND);
                #[allow(clippy::cast_possible_truncation)] // Nobody hears the difference.
                let number = (number * loud_at(&one.loud, at) as f32).to_le_bytes();
                both.extend(number.iter().chain(&number));
            }
            // Only a part of the story may be wanted, and it may have begun before that.
            let at = first * BOTH as u64;
            let before = usize::try_from(begins.saturating_sub(at)).unwrap_or(usize::MAX);
            let before = before.min(both.len());
            self.put((at + before as u64).saturating_sub(begins), &both[before..])?;
        }
        Ok(())
    }

    /// Adds these numbers to what there is, so many bytes into the file. Nothing is heard after its end.
    fn put(&mut self, at: u64, numbers: &[u8]) -> io::Result<()> {
        let room = self.file.metadata()?.len().saturating_sub(at);
        let fits = usize::try_from(room)
            .unwrap_or(usize::MAX)
            .min(numbers.len());
        let mut there = vec![0; fits];
        self.file.seek(SeekFrom::Start(at))?;
        self.file.read_exact(&mut there)?;
        let numbers = numbers.as_chunks::<4>().0;
        for (there, more) in there.as_chunks_mut::<4>().0.iter_mut().zip(numbers) {
            *there = (f32::from_le_bytes(*there) + f32::from_le_bytes(*more)).to_le_bytes();
        }
        self.file.seek(SeekFrom::Start(at))?;
        self.file.write_all(&there)
    }
}

/// So many numbers for each ear are in these seconds.
#[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // Years of it would fit.
fn numbers(seconds: f64) -> u64 {
    (seconds.max(0.0) * f64::from(A_SECOND)).round() as u64
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use recherish_ffmpeg::Sounding;

    use super::*;

    fn ours() -> Option<Ffmpeg> {
        let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../ffmpeg/built");
        let ours = Ffmpeg::in_folder(&folder);
        assert!(ours.is_some() || std::env::var_os("CI").is_none());
        ours
    }

    fn never() -> bool {
        false
    }

    /// A file with that sound in it, which nobody plays.
    fn sound(ffmpeg: &Ffmpeg, folder: &Path, name: &str, what: &str, how: &str) -> PathBuf {
        let to = folder.join(name);
        let mut all: Vec<_> = words("-f lavfi -i").collect();
        all.push(what.into());
        all.extend(words(how));
        all.push(file(&to));
        ffmpeg.run(all, PATIENCE, &never).unwrap();
        to
    }

    /// All of these added up, as numbers for the left and the right ear.
    fn mixed(
        ffmpeg: &Ffmpeg,
        folder: &Path,
        pictures: Range<u32>,
        sounds: &[(Sound, &Path)],
    ) -> Vec<[f64; 2]> {
        let to = folder.join("mix.pcm");
        let mut mix = Mix::new(&to, pictures).unwrap();
        for (sound, from) in sounds {
            let track = folder.join("loud.pcm");
            mix.add(ffmpeg, sound, from, &track, &never).unwrap();
        }
        drop(mix);
        let all = std::fs::read(&to).unwrap();
        std::fs::remove_file(to).unwrap();
        let number = |b: &[u8]| f64::from(f32::from_le_bytes(b.try_into().unwrap()));
        let all = all.as_chunks::<BOTH>().0.iter();
        all.map(|b| [number(&b[..4]), number(&b[4..])]).collect()
    }

    /// How loud a tone of 1,000 Hz is around a moment, in each ear: what is left of all else falls away.
    fn tone(heard: &[[f64; 2]], hertz: f64, at: f64) -> [f64; 2] {
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
        let middle = (at * 48_000.0) as usize;
        [0, 1].map(|ear| {
            let (mut sin, mut cos) = (0.0, 0.0);
            // Four whole waves of 1,000 Hz.
            for (n, both) in (middle - 96..middle + 96).zip(&heard[middle - 96..]) {
                #[allow(clippy::cast_precision_loss)]
                let turn = std::f64::consts::TAU * hertz * n as f64 / 48_000.0;
                sin += both[ear] * turn.sin();
                cos += both[ear] * turn.cos();
            }
            sin.hypot(cos) / 96.0
        })
    }

    fn near(is: f64, should: f64, what: &str) {
        let off = 20.0 * (is / should).log10();
        assert!(off.abs() < 0.2, "{what}: {is}, not {should}: {off:.2} dB");
    }

    #[test]
    fn every_sound_is_as_loud_as_the_list_says_in_both_ears() {
        let Some(ffmpeg) = ours() else { return };
        let temp = tempfile::tempdir().unwrap();
        // One channel at another speed, and two of which each has its own loudness.
        let one = "aevalsrc=0.5*sin(2*PI*1000*t):s=44100:d=20";
        let one = sound(
            &ffmpeg,
            temp.path(),
            "one.m4a",
            one,
            "-c:a aac -b:a 128k -f mp4",
        );
        let two = "aevalsrc=0.4*sin(2*PI*3000*t)|0.2*sin(2*PI*3000*t):s=48000:d=20";
        let two = sound(&ffmpeg, temp.path(), "two.wav", two, "-c:a pcm_s16le");
        let first = Sound {
            from: 2.0,
            start: 1.0,
            lasts: 12.0,
            loud: vec![
                (1.0, 0.0),
                (3.0, 1.0),
                (6.0, 1.0),
                (6.8, 0.2),
                (9.0, 0.2),
                (13.0, 0.0),
            ],
            ..Sound::default()
        };
        let second = Sound {
            from: 5.0,
            start: 4.0,
            lasts: 8.0,
            loud: vec![(5.0, 0.8), (11.0, 0.4)],
            ..Sound::default()
        };
        let list = [
            (first.clone(), one.as_path()),
            (second.clone(), two.as_path()),
        ];
        let heard = mixed(&ffmpeg, temp.path(), 0..450, &list);
        assert_eq!(heard.len(), 15 * 48_000);
        for n in 0..50 {
            let at = 1.3 + f64::from(n) * 0.23;
            let is = tone(&heard, 1000.0, at);
            for is in is.into_iter().filter(|_| at < 12.9) {
                near(is, 0.5 * first.loud_at(at), &format!("first at {at}"));
            }
            if (4.1..11.9).contains(&at) {
                let [left, right] = tone(&heard, 3000.0, at);
                near(left, 0.4 * second.loud_at(at), &format!("second at {at}"));
                near(right, 0.2 * second.loud_at(at), &format!("second at {at}"));
            }
        }
        // Only a part of the story, begun in the middle of the first one: the very same numbers.
        let part = mixed(&ffmpeg, temp.path(), 105..300, &list);
        assert_eq!(part.len(), 195 * 1600);
        assert!(part == heard[105 * 1600..300 * 1600]);
    }

    #[test]
    fn it_begins_and_ends_to_the_thousandth_of_a_second() {
        let Some(ffmpeg) = ours() else { return };
        let temp = tempfile::tempdir().unwrap();
        // Something that is there from its first moment to its last.
        let what = "aevalsrc=0.5:s=48000:d=30";
        let from = sound(&ffmpeg, temp.path(), "a.wav", what, "-c:a pcm_f32le");
        for (start, lasts) in [(0.0, 1.0), (1.2345, 0.75), (2.0004, 3.3333)] {
            let sound = Sound {
                start,
                lasts,
                loud: vec![(start, 1.0)],
                ..Sound::default()
            };
            let heard = mixed(&ffmpeg, temp.path(), 0..180, &[(sound, &from)]);
            let there: Vec<_> = (0..heard.len()).filter(|&n| heard[n][0] > 0.45).collect();
            #[allow(clippy::cast_precision_loss)]
            let seconds = |n: usize| n as f64 / 48_000.0;
            assert!((seconds(there[0]) - start).abs() < 0.001, "{start}");
            assert!((seconds(there[there.len() - 1]) - start - lasts).abs() < 0.001);
            assert!(seconds(there.len()) > lasts - 0.001);
        }
    }

    #[test]
    fn a_small_sound_is_where_and_as_loud_as_the_page_says() {
        let temp = tempfile::tempdir().unwrap();
        // One that is half as loud as can be, for ten numbers, and one that goes 1, 2, 3, 4 thousandths.
        let letters = |numbers: &[i16]| {
            let bytes: Vec<u8> = numbers.iter().flat_map(|n| n.to_le_bytes()).collect();
            STANDARD.encode(bytes)
        };
        let small = Small {
            made: HashMap::from([
                ("tap".into(), letters(&[16384; 10])),
                ("line".into(), letters(&[33, 66, 98, 131])),
            ]),
            heard: vec![
                One {
                    source: "tap".into(),
                    start: 1.0,
                    end: 1.35,
                    loud: vec![(1.0, 0.5)],
                    round: false,
                },
                One {
                    source: "line".into(),
                    start: 1.5,
                    end: 2.5,
                    loud: vec![(1.5, 0.0), (2.0, 1.0), (2.5, 0.0)],
                    round: true,
                },
                One {
                    source: "never made".into(),
                    end: 3.0,
                    ..One::default()
                },
            ],
        };
        let mixed = |pictures: Range<u32>| {
            let to = temp.path().join("small.pcm");
            let mut mix = Mix::new(&to, pictures).unwrap();
            mix.add_small(&small, &never).unwrap();
            drop(mix);
            let all = std::fs::read(&to).unwrap();
            std::fs::remove_file(to).unwrap();
            let all = all.as_chunks::<4>().0.iter();
            all.map(|b| f32::from_le_bytes(*b)).collect::<Vec<_>>()
        };
        let all = mixed(0..90);
        assert_eq!(all.len(), 3 * 48_000 * 2);
        let near = |is: f32, should: f32| assert!((is - should).abs() < 1e-4, "{is}, not {should}");
        // Once, both ears alike, and not before or after.
        near(all[96_000 - 1], 0.0);
        for n in 0..20 {
            near(all[96_000 + n], 0.25);
        }
        near(all[96_000 + 20], 0.0);
        // Round and round: loudest in the middle, and it has gone round 6,000 times by then.
        near(all[2 * 96_000 + 2], 0.002);
        near(all[2 * 96_000 + 7], 0.004);
        near(all[7 * 24_000 + 6], 0.002);
        near(all[5 * 48_000], 0.0);
        // Only a part of the story, begun in the middle of it: the very same numbers.
        assert!(mixed(60..75) == all[2 * 96_000..5 * 48_000]);
    }

    #[test]
    fn it_does_not_matter_how_many_there_are() {
        let Some(ffmpeg) = ours() else { return };
        let temp = tempfile::tempdir().unwrap();
        let what = "aevalsrc=0.01:s=48000:d=1";
        let from = sound(&ffmpeg, temp.path(), "a.wav", what, "-c:a pcm_f32le");
        let one = Sound {
            lasts: 1.0,
            loud: vec![(0.0, 1.0)],
            ..Sound::default()
        };
        let list: Vec<_> = (0..40).map(|_| (one.clone(), from.as_path())).collect();
        let heard = mixed(&ffmpeg, temp.path(), 0..60, &list);
        near(heard[24_000][0], 0.4, "all of them");
        // One that has no sound, and one that ends sooner than it was said to.
        let none = sound(
            &ffmpeg,
            temp.path(),
            "none.avi",
            "color=s=64x64:d=1",
            "-c:v mpeg4",
        );
        let long = Sound { lasts: 1.9, ..one };
        let heard = mixed(
            &ffmpeg,
            temp.path(),
            0..60,
            &[(long.clone(), &none), (long, &from)],
        );
        near(heard[24_000][1], 0.01, "the one that is heard");
        assert!(heard[50_000..].iter().all(|both| both[0].abs() < 1e-6));
    }

    /// The sound of five minutes with eight movies, and the same with three songs and two messages as well: each
    /// step by itself, three times by turns. Measured by hand:
    /// `cargo test --release -p recherish mixing -- --ignored --nocapture`
    #[test]
    #[ignore = "measured by hand"]
    fn how_long_the_sound_takes() {
        const SECONDS: u32 = 5 * 60;
        let Some(ffmpeg) = ours() else { return };
        let temp = tempfile::tempdir().unwrap();
        // Hiss is harder to press than any tune.
        let hiss = |name: &str, seconds: u32, how: &str| {
            let what = format!("anoisesrc=a=0.1:r=48000:d={seconds}");
            sound(&ffmpeg, temp.path(), name, &what, how)
        };
        let song = hiss("song.m4a", 180, "-ac 2 -c:a aac -b:a 192k -f mp4");
        let said = hiss("said.wav", 20, "-ac 1 -c:a pcm_s16le");
        let movie = hiss("movie.m4a", 9, "-ac 2 -c:a aac -b:a 192k -f mp4");
        // Pictures as large as a TV's, ten seconds of them over and over.
        let shown = "testsrc2=s=1920x1080:r=30:d=10";
        let how = "-c:v libx264 -preset veryfast -b:v 6M -f mpegts";
        let ten = sound(&ffmpeg, temp.path(), "ten.ts", shown, how);
        let shown = temp.path().join("shown.ts");
        let how = format!("-stream_loop {} -i", SECONDS / 10 - 1);
        let how = words(&how).chain([file(&ten)]);
        let how = how.chain(words("-c copy -f mpegts")).chain([file(&shown)]);
        ffmpeg.run(how, PATIENCE, &never).unwrap();

        let heard_at = |start: u32, lasts: u32| Sound {
            start: f64::from(start),
            lasts: f64::from(lasts),
            loud: vec![(0.0, 0.2), (f64::from(SECONDS), 0.6)],
            ..Sound::default()
        };
        for turn in 0..6 {
            let music = turn % 2 == 1;
            let fresh = |name: &str| temp.path().join(format!("{turn}-{name}"));
            let begun = std::time::Instant::now();
            let mut all: Vec<_> = (0..8)
                .map(|n| (heard_at(n * 37, 8), movie.clone()))
                .collect();
            if music {
                for n in 0..3 {
                    let to = fresh(&format!("song-{n}.m4a"));
                    std::fs::copy(&song, &to).unwrap();
                    all.push((heard_at(n * 100, 100), to));
                }
                for n in 0..2 {
                    let to = fresh(&format!("said-{n}.m4a"));
                    let louder = Sounding::Louder(60);
                    ffmpeg.sound(&said, louder, &to, &never).unwrap();
                    all.push((heard_at(40 + n * 90, 20), to));
                }
            }
            let ready = begun.elapsed();
            let (heard, track) = (fresh("heard.pcm"), fresh("loud.pcm"));
            let mut mix = Mix::new(&heard, 0..SECONDS * EACH_SECOND).unwrap();
            for (sound, from) in &all {
                mix.add(&ffmpeg, sound, from, &track, &never).unwrap();
            }
            drop(mix);
            let mixed = begun.elapsed();
            let how =
                crate::pressing::joined(std::slice::from_ref(&shown), &heard, &fresh("video.mp4"));
            ffmpeg.run(how, PATIENCE, &never).unwrap();
            let joined = begun.elapsed();
            println!(
                "{}: made ready in {ready:.1?}, added up in {:.1?}, joined in {:.1?}, together {joined:.1?}",
                if music {
                    "with music and messages"
                } else {
                    "the movies alone"
                },
                mixed.saturating_sub(ready),
                joined.saturating_sub(mixed),
            );
        }
    }
}
