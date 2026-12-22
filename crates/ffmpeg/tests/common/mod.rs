//! What the tests here share: finding the FFmpeg we built, and making movies with it.
#![allow(dead_code)] // Not every test file needs all of it.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::Duration;

use recherish_ffmpeg::{Ffmpeg, file, words};

pub const PATIENCE: Duration = Duration::from_secs(60);

pub fn ours() -> Option<Ffmpeg> {
    let folder = std::env::var_os("RECHERISH_FFMPEG").map_or_else(
        || Path::new(env!("CARGO_MANIFEST_DIR")).join("../../ffmpeg/built"),
        PathBuf::from,
    );
    let ours = Ffmpeg::in_folder(&folder);
    assert!(
        ours.is_some() || std::env::var_os("CI").is_none(),
        "no FFmpeg in {}",
        folder.display()
    );
    if ours.is_none() {
        println!("passed over: no FFmpeg in {}", folder.display());
    }
    ours
}

/// Runs it to the end; it must go well.
pub fn go(ffmpeg: &Ffmpeg, how: Vec<OsString>) -> Vec<u8> {
    let shown = format!("{how:?}");
    ffmpeg
        .run(how, PATIENCE, &|| false)
        .unwrap_or_else(|e| panic!("{shown}\n{e:?}"))
}

pub fn says(ffmpeg: &Ffmpeg, what: &str) -> String {
    String::from_utf8(go(ffmpeg, words(what).collect())).unwrap()
}

/// Makes a movie of a moving test picture with a tone, two seconds long.
pub fn movie(ffmpeg: &Ffmpeg, to: &Path, size: &str, how: &str) {
    let picture = format!("-f lavfi -i testsrc2=size={size}:rate=25:duration=2");
    let sound = "-f lavfi -i sine=frequency=440:sample_rate=48000:duration=2";
    let mut all: Vec<OsString> = words(&picture).chain(words(sound)).collect();
    all.extend(words(how));
    all.push(file(to));
    go(ffmpeg, all);
}

pub const FOR_TV: &str = "-c:v libx264 -pix_fmt yuv420p -c:a aac";

/// How wide and high a BMP is.
pub fn size_of_bmp(bmp: &[u8]) -> (i32, i32) {
    assert_eq!(&bmp[..2], b"BM");
    let number = |at: usize| i32::from_le_bytes(bmp[at..at + 4].try_into().unwrap());
    (number(18), number(22).abs())
}

/// The average color of a BMP with 24 bits to a dot: red, green, blue.
pub fn color_of_bmp(bmp: &[u8]) -> [f64; 3] {
    let start = u32::from_le_bytes(bmp[10..14].try_into().unwrap()) as usize;
    let dots = &bmp[start..];
    let mean = |k: usize| {
        let all = dots.iter().skip(k).step_by(3);
        all.map(|&c| f64::from(c)).sum::<f64>() / (dots.len() / 3) as f64
    };
    [mean(2), mean(1), mean(0)]
}
