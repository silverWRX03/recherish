//! How loud things are, on made-up sounds that are only ever written to files.

use std::path::{Path, PathBuf};

use common::{go, ours};
use recherish_ffmpeg::{Ffmpeg, Loud, file, words};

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
fn a_voice_is_told_from_hiss() {
    let Some(ffmpeg) = ours() else { return };
    let temp = tempfile::tempdir().unwrap();
    let even = |name: &str, graph: &str| {
        let to = temp.path().join(name);
        let loud = measured(&ffmpeg, &sound(&ffmpeg, &to, graph, "-c:a pcm_s16le"));
        println!("{name}: {loud:?}");
        assert!(loud.lufs.is_some(), "{name}");
        loud.even
    };
    let hiss = "anoisesrc=a=0.005:c=white:r=48000:d=30:seed=7";
    assert!(even("hiss.wav", hiss));
    // A tape that is blank at first, and one where the button was heard.
    assert!(even(
        "blank.wav",
        &format!("{hiss},volume=0:enable='lt(t,9)'")
    ));
    assert!(even(
        "click.wav",
        &format!("{hiss},volume=40:enable='between(t,12,12.05)'")
    ));
    assert!(!even("talk.wav", &talk(0.5, 0.001, 30)));
    assert!(!even("old tape.wav", &talk(0.06, 0.005, 30)));
    // Three words in two minutes of nothing.
    let words = "0.05*sin(2*PI*220*t)*between(t,60,62)";
    assert!(!even(
        "three words.wav",
        &format!(
            "aevalsrc='{words}':s=48000:d=120[v];anoisesrc=a=0.002:r=48000:d=120:seed=7[h];\
             [v][h]amix=inputs=2:normalize=0"
        )
    ));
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
