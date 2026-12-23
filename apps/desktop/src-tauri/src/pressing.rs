//! What FFmpeg is asked for the TV video: the exact pictures of a home movie, a piece of the video, and all of
//! it with its sound, told once or round and round for about an hour. `filming.rs` says when.

use std::ffi::OsString;
use std::ops::Range;
use std::path::{Path, PathBuf};

use recherish_ffmpeg::{file, words};
use serde::Deserialize;

use crate::film_room::LARGEST;

/// What a TV shows (V1).
pub const SIZE: (i32, i32) = (1920, 1080);
pub const EACH_SECOND: u32 = 30;
/// So many pictures before the first one wanted, FFmpeg begins to look.
const EARLY: u32 = 6;
/// Of the sound, 48,000 a second.
const SAMPLES: u32 = 48_000 / EACH_SECOND;
/// So many pictures at most when it goes round and round.
const HOUR: u32 = 60 * 60 * EACH_SECOND;
/// What a test wants instead.
const HOUR_ASKED: &str = "RECHERISH_TEST_HOUR";

/// One home movie's part in the story. Times are in seconds.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct OnFilm {
    /// What the movie is called beside the page, and its exact pictures.
    pub movie: String,
    pub file: String,
    /// Where in the movie its first picture lies, and how many there are.
    pub at: f64,
    pub pictures: u32,
    /// Its sound: from where in the movie, when in the story, and for how long.
    pub from: f64,
    pub start: f64,
    pub lasts: f64,
}

pub fn length(pictures: &Range<u32>) -> u32 {
    pictures.end.saturating_sub(pictures.start)
}

/// How often a round goes into an hour and into one file: whole ones only, and one at least. `round` pictures
/// are in it, the last `rest` of them its rest, which the last round goes without. It takes `bytes`.
pub fn rounds(round: u32, rest: u32, bytes: u64) -> u32 {
    let test = std::env::var(HOUR_ASKED).ok();
    let test = test.filter(|_| crate::window::testing());
    let hour = test.and_then(|n| n.parse().ok()).unwrap_or(HOUR);
    let in_an_hour = (hour + rest) / round.max(1);
    let in_a_file = u32::try_from(LARGEST / bytes.max(1)).unwrap_or(u32::MAX);
    in_an_hour.min(in_a_file).max(1)
}

/// About how much the sound of so many pictures takes, 192 kbit a second and a little for its wrapping.
pub fn sound_of(pictures: u32) -> u64 {
    u64::from(pictures) * 200_000 / 8 / u64::from(EACH_SECOND)
}

/// The part of a movie that plays, as one whole picture for each picture of the video (V4). The page can
/// then show exactly the right one. A few more of the last picture are put behind it, to stand on.
pub fn exact(movie: &OnFilm, from: &Path, to: &Path) -> Vec<OsString> {
    // Begun a little early: the picture on screen at the first moment may have started before it. Near the
    // beginning of the movie there is no earlier, so its clock is put forward instead.
    let begin = movie.at - f64::from(EARLY) / f64::from(EACH_SECOND);
    let mut how: Vec<OsString> = words(&format!("-ss {:.6} -i", begin.max(0.0))).collect();
    how.push(file(from));
    how.extend(words(&format!(
        "-map 0:v:0 -an -vf setpts=PTS+{:.6}/TB,fps={EACH_SECOND}:round=up:start_time=0,\
         trim=start_frame={EARLY},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop=-1 -frames:v {} \
         -c:v libx264 -preset ultrafast -crf 12 -g 1 -pix_fmt yuv420p -f mp4",
        (-begin).max(0.0),
        movie.pictures
    )));
    how.push(file(to));
    how
}

/// A piece of the TV's kind of video (T1), without its sound: pictures from the page, the first of them
/// `begins` pictures into the video. Each piece's clock goes on where the one before it ends, and all of them
/// start later than nothing, so that they join without a seam (`docs/phases/phase-4.md`, "The hard parts").
pub fn piece(begins: u32, to: &Path) -> Vec<OsString> {
    let mut how: Vec<OsString> = words(&format!(
        "-f rawvideo -pix_fmt bgr0 -s {}x{} -r {EACH_SECOND} -i pipe:0 \
         -vf scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,\
         setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709 \
         -c:v libx264 -preset medium -profile:v main -level 4.0 -crf 20 -maxrate 12M -bufsize 24M \
         -g 60 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
         -output_ts_offset {:.6} -f mpegts",
        SIZE.0,
        SIZE.1,
        10.0 + f64::from(begins) / f64::from(EACH_SECOND),
    ))
    .collect();
    how.push(file(to));
    how
}

/// The video from its pieces, just as they are, with the sound of the home movies. `all` says which pictures
/// those are.
pub fn joined(
    all: &Range<u32>,
    sounds: &[(&OnFilm, PathBuf)],
    pieces: &[PathBuf],
    to: &Path,
) -> Vec<OsString> {
    let mut how = vec!["-i".into(), one_after_another(pieces)];
    let mix = mixed(&mut how, 1, all, sounds);
    how.extend(["-filter_complex".into(), (mix + "[a]").into()]);
    how.extend(words("-map 0:v -map [a]"));
    how.extend(as_a_tv_likes_it());
    how.push(file(to));
    how
}

/// The pictures of one round, joined from its pieces: a file that begins at nothing, and so can be played over
/// and over.
pub fn round_shown(pieces: &[PathBuf], to: &Path) -> Vec<OsString> {
    let mut how = vec!["-i".into(), one_after_another(pieces)];
    how.extend(words("-map 0:v -c copy -map_metadata -1 -f mp4"));
    how.push(file(to));
    how
}

/// The sound of one round, as plain numbers, and not one too many or too few: each round begins exactly with
/// its first picture, the last one too.
pub fn round_heard(all: &Range<u32>, sounds: &[(&OnFilm, PathBuf)], to: &Path) -> Vec<OsString> {
    let mut how = Vec::new();
    let mix = mixed(&mut how, 0, all, sounds);
    let mix = format!("{mix},apad,atrim=end_sample={}[a]", length(all) * SAMPLES);
    how.extend(["-filter_complex".into(), mix.into()]);
    how.extend(words("-map [a] -ar 48000 -ac 2 -f s16le"));
    how.push(file(to));
    how
}

/// So many rounds in one file, but for the rest after the last one.
pub fn over_and_over(
    shown: &Path,
    heard: &Path,
    round: u32,
    rest: u32,
    rounds: u32,
    to: &Path,
) -> Vec<OsString> {
    let pictures = round * rounds - rest;
    let again = rounds - 1;
    let mut how: Vec<OsString> = words(&format!("-stream_loop {again} -i")).collect();
    how.push(file(shown));
    how.extend(words(&format!(
        "-stream_loop {again} -f s16le -ar 48000 -ac 2 -i"
    )));
    how.push(file(heard));
    how.extend(words(&format!(
        "-map 0:v -map 1:a -frames:v {pictures} -t {:.6}",
        f64::from(pictures) / f64::from(EACH_SECOND)
    )));
    how.extend(as_a_tv_likes_it());
    how.push(file(to));
    how
}

fn one_after_another(pieces: &[PathBuf]) -> OsString {
    let mut all = OsString::from("concat:");
    for (n, piece) in pieces.iter().enumerate() {
        if n > 0 {
            all.push("|");
        }
        all.push(file(piece));
    }
    all
}

/// Silence as long as the pictures, and in it the sound of each home movie where it plays, dying away as it
/// does in Watch (`loudnessAt`). What FFmpeg has to open for that goes into `how`, which opens `before`
/// others first.
fn mixed(
    how: &mut Vec<OsString>,
    before: usize,
    all: &Range<u32>,
    sounds: &[(&OnFilm, PathBuf)],
) -> String {
    let lasts = f64::from(all.end) / f64::from(EACH_SECOND);
    let begins = f64::from(all.start) / f64::from(EACH_SECOND);
    how.extend(words(&format!(
        "-f lavfi -t {lasts:.6} -i anullsrc=r=48000:cl=stereo"
    )));
    let mut mix = String::new();
    let mut heard = format!("[{before}:a]");
    for (n, (movie, from)) in sounds.iter().enumerate() {
        how.extend(["-i".into(), file(from)]);
        let fade = movie.lasts.min(0.25);
        mix += &format!(
            "[{}:a]aresample=48000,atrim={:.6}:{:.6},asetpts=PTS-STARTPTS,\
             afade=t=out:st={:.6}:d={fade:.6}:curve=tri,adelay={:.3}:all=1[s{n}];",
            before + 1 + n,
            movie.from,
            movie.from + movie.lasts,
            movie.lasts - fade,
            movie.start * 1000.0,
        );
        heard += &format!("[s{n}]");
    }
    mix + &format!(
        "{heard}amix=inputs={}:normalize=0:duration=first,\
         atrim=start={begins:.6},asetpts=PTS-STARTPTS",
        sounds.len() + 1
    )
}

fn as_a_tv_likes_it() -> impl Iterator<Item = OsString> {
    words(
        "-c:v copy -c:a aac -aac_coder twoloop -b:a 192k -ar 48000 -ac 2 \
         -map_metadata -1 -movflags +faststart -f mp4",
    )
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use recherish_ffmpeg::Ffmpeg;

    use super::*;

    const PATIENCE: Duration = Duration::from_secs(60);
    const BYTES: usize = 1920 * 1080 * 4;

    fn ours() -> Option<Ffmpeg> {
        let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../ffmpeg/built");
        let ours = Ffmpeg::in_folder(&folder);
        assert!(ours.is_some() || std::env::var_os("CI").is_none());
        ours
    }

    /// Every picture is all of one gray, and each a little lighter than the one before.
    fn gray(number: u32) -> u8 {
        u8::try_from(20 + number * 3).unwrap()
    }

    fn never() -> bool {
        false
    }

    /// The video in `to` shows the pictures `shown`, one after another, and its sound begins and ends `at`
    /// those samples.
    fn holds(ffmpeg: &Ffmpeg, to: &Path, shown: &[u32], at: &[Range<usize>]) {
        assert_eq!(ffmpeg.pictures(to, &never).unwrap() as usize, shown.len());
        // Passed through as they come, a gap would be a picture missing here, or one there twice.
        let ask = |how: &str| {
            let how = words("-i").chain([file(to)]).chain(words(how));
            ffmpeg.run(how, PATIENCE, &never).unwrap()
        };
        let there =
            ask("-map 0:v -r 30 -fps_mode cfr -vf scale=1:1 -pix_fmt rgb24 -f rawvideo pipe:1");
        assert_eq!(there.len(), 3 * shown.len());
        for ((n, number), there) in shown.iter().enumerate().zip(there.as_chunks::<3>().0) {
            assert!(there[1].abs_diff(gray(*number)) <= 2, "{n}: {there:?}");
        }
        let heard = ask("-map 0:a -ac 1 -f s16le pipe:1");
        let loud: Vec<_> = heard
            .as_chunks::<2>()
            .0
            .iter()
            .enumerate()
            .filter(|(_, b)| i16::from_le_bytes(**b).unsigned_abs() > 800)
            .map(|(n, _)| n)
            .collect();
        let mut beeps: Vec<Range<usize>> = Vec::new();
        for n in loud {
            match beeps.last_mut() {
                Some(beep) if n - beep.end < 2000 => beep.end = n,
                _ => beeps.push(n..n),
            }
        }
        assert_eq!(beeps.len(), at.len(), "{beeps:?}");
        for (beep, at) in beeps.iter().zip(at) {
            assert!(beep.start.abs_diff(at.start) < 500, "{beep:?} {at:?}");
            // It dies away in the second half, so the end is quiet.
            assert!(
                (at.end - 8000..at.end + 100).contains(&beep.end),
                "{beep:?} {at:?}"
            );
        }
    }

    #[test]
    fn pieces_join_without_a_seam_and_the_sound_is_in_its_place() {
        let Some(ffmpeg) = ours() else { return };
        let temp = tempfile::tempdir().unwrap();
        // Only a part of the story, whose first picture is number 60: the sound begins 2 seconds in too.
        let (first, pictures) = (60, 130);
        let beep = temp.path().join("beep.wav");
        let how = words("-f lavfi -i sine=frequency=1000:duration=1:r=48000 -ac 1 -f wav");
        let how = how.chain([file(&beep)]);
        ffmpeg.run(how, PATIENCE, &never).unwrap();
        let movie = OnFilm {
            start: 3.0,
            lasts: 0.5,
            ..OnFilm::default()
        };
        let sounds = [(&movie, beep)];

        // One ends in the middle of what FFmpeg looks ahead, and the last is as short as they get.
        let mut pieces = Vec::new();
        for part in [60..90, 90..120, 120..130] {
            let to = temp.path().join(format!("{}.ts", part.start));
            let mut press = ffmpeg.press(piece(part.start - first, &to)).unwrap();
            for number in part.clone() {
                press.feed(&vec![gray(number - first); BYTES]).unwrap();
            }
            press.finish(PATIENCE, &never).unwrap();
            assert_eq!(ffmpeg.pictures(&to, &never).unwrap(), length(&part));
            pieces.push(to);
        }

        // The beep is at 3 seconds of the story, and the video begins at 2.
        let once = temp.path().join("Emma.mp4");
        let how = joined(&(first..pictures), &sounds, &pieces, &once);
        ffmpeg.run(how, PATIENCE, &never).unwrap();
        let shown: Vec<u32> = (0..70).collect();
        let beep = 48_000..72_000;
        holds(&ffmpeg, &once, &shown, std::slice::from_ref(&beep));

        // Three times over, the last piece being the rest: 70 pictures and 70 and 60.
        let (round, heard) = (temp.path().join("round.mp4"), temp.path().join("round.pcm"));
        let how = round_shown(&pieces, &round);
        ffmpeg.run(how, PATIENCE, &never).unwrap();
        let how = round_heard(&(first..pictures), &sounds, &heard);
        ffmpeg.run(how, PATIENCE, &never).unwrap();
        let samples = std::fs::metadata(&heard).unwrap().len() / 4;
        assert_eq!(samples, 70 * 1600);
        let hour = temp.path().join("Emma (about an hour).mp4");
        let how = over_and_over(&round, &heard, 70, 10, 3, &hour);
        ffmpeg.run(how, PATIENCE, &never).unwrap();
        let shown: Vec<u32> = (0..200).map(|n| n % 70).collect();
        let beeps = [0, 1, 2].map(|n| n * 112_000 + 48_000..n * 112_000 + 72_000);
        holds(&ffmpeg, &hour, &shown, &beeps);
    }

    #[test]
    fn as_many_whole_rounds_as_fit_in_an_hour_and_in_one_file() {
        const REST: u32 = 7 * EACH_SECOND;
        let round = |minutes: u32| minutes * 60 * EACH_SECOND + REST;
        let mb = |minutes: u32, each: u64| u64::from(minutes) * each * 1_000_000;
        // Light ones fill the hour: nine times 6 minutes and the eight rests between them, but not ten.
        assert_eq!(rounds(round(6), REST, mb(6, 40)), 9);
        // At what was measured, the file is full before the hour is.
        assert_eq!(rounds(round(6), REST, mb(6, 80)), 8);
        // The rest after the last one isn't there, and doesn't count: twice 29:56 and 7 seconds.
        let nearly_half = 30 * 60 * EACH_SECOND - REST / 2;
        assert_eq!(rounds(nearly_half + REST, REST, 1), 2);
        assert_eq!(rounds(nearly_half + REST + 1, REST, 1), 1);
        // One, however long it is or large.
        assert_eq!(rounds(round(90), REST, 1), 1);
        assert_eq!(rounds(round(6), REST, LARGEST * 2), 1);
    }
}
