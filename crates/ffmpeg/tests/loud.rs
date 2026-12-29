//! How loud things are, on made-up sounds that are only ever written to files.

use std::path::{Path, PathBuf};

use common::{go, ours};
use recherish_ffmpeg::{Ffmpeg, Loud, Sounding, file, words};

mod common;

/// Writes a sound given as FFmpeg's own sources and filters, `how` it is kept.
fn sound(ffmpeg: &Ffmpeg, to: &Path, graph: &str, how: &str) -> PathBuf {
    let mut all = vec![
        "-filter_complex".into(),
        format!("{graph}[a]").into(),
        "-map".into(),
        "[a]".into(),
    ];
    all.extend(words(how));
    all.push(file(to));
    go(ffmpeg, all);
    to.to_owned()
}

fn measured(ffmpeg: &Ffmpeg, of: &Path) -> Loud {
    ffmpeg.loudness(of, &|| false).unwrap()
}

fn near(is: Option<f64>, should: f64, within: f64) {
    let is = is.unwrap();
    assert!((is - should).abs() <= within, "{is}, not {should}");
}

/// Something like a voice: a low tone that comes and goes in words of half a second, with a rest after some of
/// them, over the hiss of a tape. Both by their loudness, 0 to 1.
fn talk(voice: f64, hiss: f64, seconds: u32) -> String {
    format!(
        "aevalsrc='{voice}*sin(2*PI*220*t)*abs(sin(2*PI*t))*lt(mod(t,4),2.6)':s=48000:d={seconds}[v];\
         anoisesrc=a={hiss}:c=white:r=48000:d={seconds}:seed=7[h];[v][h]amix=inputs=2:normalize=0"
    )
}

#[test]
fn a_tone_is_as_loud_as_it_is_in_whatever_it_is_kept() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    // A tone of 1,000 at -20 dB in both ears is -20 LUFS: that is how the measure is made.
    let tone = "aevalsrc='0.1*sin(2*PI*1000*t)':s=48000:d=5";
    let both = format!("{tone},pan=stereo|c0=c0|c1=c0");
    for (name, graph, how) in [
        ("both.wav", both.as_str(), "-c:a pcm_s16le"),
        // From one channel it is heard in both ears, just as loud.
        ("one.wav", tone, "-c:a pcm_s16le"),
        ("one.m4a", tone, "-c:a aac -f mp4"),
        ("slow.avi", tone, "-ar 8000 -c:a pcm_s16le"),
    ] {
        let loud = measured(
            &ffmpeg,
            &sound(&ffmpeg, &temp.path().join(name), graph, how),
        );
        near(loud.lufs, -20.0, 0.2);
        // Where it sets in at once, AAC goes a little higher.
        near(loud.peak, -20.0, 1.0);
        assert_eq!(loud.until, None, "{name}");
    }
}

#[test]
fn it_knows_when_a_song_has_died_away() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    let until = |name: &str, tone: &str| {
        let to = temp.path().join(name);
        measured(&ffmpeg, &sound(&ffmpeg, &to, tone, "-c:a pcm_s16le")).until
    };
    // Cut off after 6 of 10 seconds, and one that dies away by 60 dB from 4 to 8: half of that is enough.
    let cut = "aevalsrc='0.2*sin(2*PI*440*t)*lt(t,6)':s=48000:d=10";
    near(until("cut.wav", cut), 6.0, 0.15);
    let dies = "aevalsrc='0.2*sin(2*PI*440*t)*pow(10,-3*max(0,t-4)/4)*lt(t,8)':s=48000:d=12";
    near(until("dies.wav", dies), 6.0, 0.3);
}

#[test]
fn it_knows_when_a_song_is_really_heard() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    let edges = |name: &str, tone: &str| {
        let to = temp.path().join(name);
        let loud = measured(&ffmpeg, &sound(&ffmpeg, &to, tone, "-c:a pcm_s16le"));
        (loud.from, loud.thins)
    };
    // From one end to the other.
    let whole = "aevalsrc='0.2*sin(2*PI*440*t)':s=48000:d=10";
    let (from, thins) = edges("whole.wav", whole);
    assert_eq!(from, None);
    near(thins, 9.7, 0.15);
    // Silent for two seconds, then as loud as it gets, and from 6 on 20 dB quieter: only a trace of itself.
    let faint = "aevalsrc='0.2*sin(2*PI*440*t)*gte(t,2)*if(lt(t,6),1,0.1)':s=48000:d=12";
    let (from, thins) = edges("faint.wav", faint);
    near(from, 2.0, 0.15);
    near(thins, 6.0, 0.3);
}

#[test]
fn a_voice_is_told_from_hiss() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    let even = |name: &str, graph: &str| {
        // One picture a second is enough of a movie here.
        let graph = format!("{graph}[a];color=s=64x64:r=1:d=120");
        let how = "-map [a] -shortest -c:v mpeg4 -c:a pcm_s16le";
        let loud = measured(
            &ffmpeg,
            &sound(&ffmpeg, &temp.path().join(name), &graph, how),
        );
        println!("{name}: {loud:?}");
        assert!(loud.lufs.is_some(), "{name}");
        loud.even
    };
    let hiss = "anoisesrc=a=0.005:c=white:r=48000:d=30:seed=7";
    assert!(even("hiss.avi", hiss));
    let short = "anoisesrc=a=0.005:c=white:r=48000:d=3:seed=7";
    assert!(even("three seconds.avi", short));
    // A tape that is blank at first, and one where the button was heard.
    assert!(even(
        "blank.avi",
        &format!("{hiss},volume=0:enable='lt(t,9)'")
    ));
    assert!(even(
        "click.avi",
        &format!("{hiss},volume=40:enable='between(t,12,12.05)'")
    ));
    assert!(!even("talk.avi", &talk(0.5, 0.001, 30)));
    assert!(!even("old tape.avi", &talk(0.06, 0.005, 30)));
    // Three words in two minutes of nothing.
    let words = "0.05*sin(2*PI*220*t)*between(t,60,62)";
    assert!(!even(
        "three words.avi",
        &format!(
            "aevalsrc='{words}':s=48000:d=120[v];anoisesrc=a=0.002:r=48000:d=120:seed=7[h];\
             [v][h]amix=inputs=2:normalize=0"
        )
    ));
}

#[test]
fn it_hears_where_somebody_in_a_movie_stops_for_a_moment() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    let pauses = |name: &str, graph: &str| {
        let graph = format!("{graph}[a];color=s=64x64:r=1:d=60");
        let how = "-map [a] -shortest -c:v mpeg4 -c:a pcm_s16le";
        let made = sound(&ffmpeg, &temp.path().join(name), &graph, how);
        measured(&ffmpeg, &made).pauses.unwrap()
    };
    // They talk for 2.6 of every four seconds. Between two words it is quiet too, but never for long.
    let should: Vec<f64> = (0..8).map(|n| f64::from(n) * 4.0 + 2.6).collect();
    for (name, graph) in [
        ("clear.avi", talk(0.5, 0.0, 40)),
        ("old tape.avi", talk(0.1, 0.004, 40)),
        // Wind, or a car: as loud as they are, but far lower than a voice.
        (
            "wind.avi",
            format!(
                "{}[t];aevalsrc='0.3*sin(2*PI*35*t)':s=48000:d=40[w];[t][w]amix=inputs=2:normalize=0",
                talk(0.3, 0.001, 40).replace("220", "600")
            ),
        ),
    ] {
        let found = pauses(name, &graph);
        println!("{name}: {found:?}");
        assert_eq!(found.len(), should.len(), "{name}");
        for (is, should) in found.iter().zip(&should) {
            assert!((is - should).abs() <= 0.1, "{name}: {is}, not {should}");
        }
    }
    // Nobody talks here, and here nobody stops.
    let none: [f64; 0] = [];
    let hiss = "anoisesrc=a=0.005:c=white:r=48000:d=30:seed=7";
    assert_eq!(pauses("hiss.avi", hiss), none);
    let on = "aevalsrc='0.3*sin(2*PI*600*t)*(0.6+0.4*sin(2*PI*3*t))*gt(t,1)':s=48000:d=30";
    assert_eq!(pauses("on and on.avi", on), none);
    // A message is heard whole, so nobody has to know.
    let said = sound(
        &ffmpeg,
        &temp.path().join("said.wav"),
        &talk(0.5, 0.0, 9),
        "-c:a pcm_s16le",
    );
    assert_eq!(measured(&ffmpeg, &said).pauses, None);
}

#[test]
fn a_message_is_never_too_short_to_be_heard() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    // "Hi", "Love you", "Love you, kid", in a whisper: -35 LUFS while it lasts.
    for (seconds, within) in [(0.2, 4.0), (0.3, 1.5), (0.6, 0.3), (1.2, 0.3)] {
        let word = format!("aevalsrc='0.01778*sin(2*PI*1000*t)':s=48000:d={seconds}");
        let name = format!("{seconds}.wav");
        let to = sound(&ffmpeg, &temp.path().join(name), &word, "-c:a pcm_s16le");
        let loud = measured(&ffmpeg, &to);
        near(loud.lufs, -35.0, within);
        assert!(!loud.even && loud.until.is_none(), "{seconds}: {loud:?}");
    }
    // Nor is one that says nothing for a while, or a hiss that somebody kept.
    let late = "aevalsrc='0.02*sin(2*PI*1000*t)*between(t,2,2.6)':s=48000:d=4";
    let hiss = "anoisesrc=a=0.005:c=white:r=48000:d=3:seed=7";
    for (name, graph) in [("late.wav", late), ("hiss.wav", hiss)] {
        let to = sound(&ffmpeg, &temp.path().join(name), graph, "-c:a pcm_s16le");
        let loud = measured(&ffmpeg, &to);
        assert!(loud.lufs.is_some() && !loud.even, "{name}: {loud:?}");
    }
}

#[test]
fn where_nothing_can_be_heard_the_answer_is_empty() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    let silence = temp.path().join("silence.wav");
    sound(&ffmpeg, &silence, "anullsrc=r=48000:d=5", "-c:a pcm_s16le");
    assert_eq!(measured(&ffmpeg, &silence), Loud::default());
    let silent = temp.path().join("silent.mp4");
    let how = "-f lavfi -i testsrc2=size=64x64:rate=30:duration=1 -c:v libx264 -pix_fmt yuv420p";
    go(&ffmpeg, words(how).chain([file(&silent)]).collect());
    assert_eq!(measured(&ffmpeg, &silent), Loud::default());
    assert_eq!(serde_json::to_string(&Loud::default()).unwrap(), "{}");

    let torn = temp.path().join("torn.mp4");
    std::fs::write(&torn, "not a movie").unwrap();
    assert!(ffmpeg.loudness(&torn, &|| false).is_err());
    assert!(ffmpeg.loudness(&silence, &|| true).is_err());
}

/// A movie of six seconds with that sound.
fn movie(ffmpeg: &Ffmpeg, to: &Path, graph: &str, how: &str) -> PathBuf {
    let how = format!("-map 0:v -t 6 -pix_fmt yuv420p {how}");
    let mut all: Vec<_> = words("-f lavfi -i testsrc2=size=64x64:rate=30:duration=6").collect();
    all.extend(["-filter_complex".into(), format!("{graph}[a]").into()]);
    all.extend(words(&format!("-map [a] {how}")));
    all.push(file(to));
    go(ffmpeg, all);
    to.to_owned()
}

fn copied(ffmpeg: &Ffmpeg, of: &Path, sounding: Sounding, name: &str) -> PathBuf {
    let to = of.with_file_name(name);
    let seen = ffmpeg.look(of, &|| false).unwrap();
    ffmpeg
        .copy(&seen, Some(&(1.0..5.0)), sounding, &to, &|| false)
        .unwrap();
    to
}

#[test]
fn the_copy_of_an_older_cameras_movie_is_as_loud_as_it_was() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    for (name, how) in [
        ("one.avi", "-ac 1 -c:v mpeg4 -c:a pcm_s16le"),
        ("two.avi", "-ac 2 -c:v mpeg4 -c:a pcm_s16le"),
        // A disc, whose parts are cut in another way.
        ("disc.mpg", "-ac 2 -c:v mpeg2video -c:a mp2 -f vob"),
    ] {
        // Given to one channel it is as loud, given to two 3 dB quieter in each: only the copy is judged.
        let tone = "aevalsrc='0.1*sin(2*PI*1000*t)':s=48000:d=6";
        let film = movie(&ffmpeg, &temp.path().join(name), tone, how);
        let was = measured(&ffmpeg, &film);
        let copy = copied(&ffmpeg, &film, Sounding::AsItIs, &format!("{name}.mp4"));
        let is = measured(&ffmpeg, &copy);
        near(is.lufs, was.lufs.unwrap(), 0.2);
        let record = ffmpeg.record(&copy, &|| false).unwrap();
        assert_eq!(record.sound.unwrap().channels, 2, "{name}");
    }
}

/// All that one ear hears, 48,000 numbers a second. Two ears made into one would be 3 dB louder.
fn heard(ffmpeg: &Ffmpeg, of: &Path) -> Vec<f32> {
    let how = words("-i").chain([file(of)]);
    let how = how.chain(words(
        "-map 0:a -af pan=mono|c0=c0 -ar 48000 -f f32le pipe:1",
    ));
    let all = go(ffmpeg, how.collect());
    let all = all.as_chunks::<4>().0.iter();
    all.map(|b| f32::from_le_bytes(*b).abs()).collect()
}

/// The loudest number in one stretch of it, in thousandths of a second.
fn loudest(heard: &[f32], from: usize, to: usize) -> f32 {
    heard[from * 48..to * 48]
        .iter()
        .copied()
        .fold(0.0, f32::max)
}

#[test]
fn a_copy_is_louder_by_what_was_asked_and_a_bang_is_held_down() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    // A quiet voice for three seconds, a door, and the voice again from 4 on.
    let quiet = "aevalsrc='0.02*sin(2*PI*1000*t)*(lt(t,3)+gt(t,4))\
                 +0.8*sin(2*PI*300*t)*between(t,3,3.05)':s=48000:d=6";
    let film = movie(
        &ffmpeg,
        &temp.path().join("a.avi"),
        quiet,
        "-c:v mpeg4 -c:a pcm_s16le",
    );
    let was = heard(
        &ffmpeg,
        &copied(&ffmpeg, &film, Sounding::AsItIs, "was.mp4"),
    );
    let louder = copied(&ffmpeg, &film, Sounding::Louder(115), "louder.mp4");
    let louder = heard(&ffmpeg, &louder);
    // The part begins at 1, so the door is at 2 and the voice is back at 3.
    for (from, to) in [(200, 1800), (3300, 3800)] {
        let by = 20.0 * (loudest(&louder, from, to) / loudest(&was, from, to)).log10();
        assert!((by - 11.5).abs() < 0.3, "{by} dB");
    }
    let bang = loudest(&louder, 1900, 2200);
    assert!((0.7..1.0).contains(&bang), "{bang}");
    // Nothing moved: the voice begins again when it did.
    let begins =
        |heard: &[f32], least: f32| (2800..3200).find(|&t| loudest(heard, t, t + 1) > least);
    let (first, then) = (
        begins(&was, 0.007).unwrap(),
        begins(&louder, 0.007 * 3.76).unwrap(),
    );
    assert!(first.abs_diff(then) <= 1, "{first} {then}");
}

#[test]
fn a_copy_that_is_to_be_silent_holds_no_sound() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    let tone = "aevalsrc='0.1*sin(2*PI*1000*t)':s=48000:d=6";
    let film = movie(
        &ffmpeg,
        &temp.path().join("a.avi"),
        tone,
        "-c:v mpeg4 -c:a pcm_s16le",
    );
    let copy = copied(&ffmpeg, &film, Sounding::Silent, "silent.mp4");
    let record = ffmpeg.record(&copy, &|| false).unwrap();
    assert!(
        record.plays_as_it_is() && record.sound.is_none(),
        "{record:?}"
    );
}

#[test]
fn a_message_goes_along_small_and_whole() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    let said = temp.path().join("said.wav");
    sound(
        &ffmpeg,
        &said,
        &talk(0.05, 0.0005, 20),
        "-ac 1 -c:a pcm_s16le",
    );
    let was = measured(&ffmpeg, &said);
    for (sounding, by) in [(Sounding::AsItIs, 0.0), (Sounding::Louder(80), 8.0)] {
        let to = temp.path().join(format!("{by}.m4a"));
        ffmpeg.sound(&said, sounding, &to, &|| false).unwrap();
        near(measured(&ffmpeg, &to).lufs, was.lufs.unwrap() + by, 0.2);
        let record = ffmpeg.record(&to, &|| false).unwrap();
        assert!(
            (record.duration_sec.unwrap() - 20.0).abs() < 0.05,
            "{record:?}"
        );
        let sound = record.sound.unwrap();
        assert_eq!((sound.coding.as_str(), sound.channels), ("aac", 1));
        let size = |path: &Path| std::fs::metadata(path).unwrap().len();
        assert!(size(&to) * 5 < size(&said));
    }
    let film = temp.path().join("silent.avi");
    let how = "-f lavfi -i testsrc2=size=64x64:rate=30:duration=1 -c:v mpeg4";
    go(&ffmpeg, words(how).chain([file(&film)]).collect());
    let to = temp.path().join("none.m4a");
    assert!(
        ffmpeg
            .sound(&film, Sounding::AsItIs, &to, &|| false)
            .is_err()
    );
}

#[test]
fn a_song_becomes_numbers_where_they_were_in_time() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    // A short click every second, in the right ear only, for ten seconds.
    let clicks = "aevalsrc='0|0.8*sin(2*PI*900*t)*lt(mod(t,1),0.02)':s=44100:d=10";
    for (name, how) in [
        ("clicks.wav", "-c:a pcm_s16le"),
        ("clicks.m4a", "-c:a aac -b:a 160k -f mp4"),
    ] {
        let song = sound(&ffmpeg, &temp.path().join(name), clicks, how);
        let numbers = ffmpeg.numbers(&song, 22_050, &|| false).unwrap();
        assert!(
            numbers.len().abs_diff(220_500) < 2_300,
            "{name}: {}",
            numbers.len()
        );
        for second in 1..9_usize {
            let here = &numbers[second * 22_050 - 2_205..second * 22_050 + 2_205];
            let first = here.iter().position(|v| v.abs() > 0.1).unwrap();
            assert!(first.abs_diff(2_205) < 110, "{name}, {second}: {first}");
        }
    }
    // A movie nobody hears anything in gives none, and nobody waits for one that was stopped.
    let silent = temp.path().join("silent.mp4");
    let how = "-f lavfi -i testsrc2=size=64x64:rate=30:duration=1 -c:v libx264 -pix_fmt yuv420p";
    go(&ffmpeg, words(how).chain([file(&silent)]).collect());
    assert!(
        ffmpeg
            .numbers(&silent, 22_050, &|| false)
            .unwrap()
            .is_empty()
    );
    let song = temp.path().join("clicks.wav");
    assert!(ffmpeg.numbers(&song, 22_050, &|| true).is_err());
}
