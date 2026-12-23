//! How long working copies take, and how large they are. Measured by hand, on movies in a folder:
//!
//! `RECHERISH_MOVIES=<folder> cargo test --release -p recherish-ffmpeg --test speed -- --ignored --nocapture`

use std::ops::Range;
use std::path::PathBuf;
use std::time::Instant;

use common::ours;
use recherish_ffmpeg::Sounding;

mod common;

#[test]
#[ignore = "measured by hand"]
fn how_long_a_copy_takes() {
    let (Some(ffmpeg), Some(folder)) = (ours(), std::env::var_os("RECHERISH_MOVIES")) else {
        return;
    };
    let copies = tempfile::tempdir_in(&folder).unwrap();
    let files = std::fs::read_dir(&folder).unwrap().flatten();
    let mut movies: Vec<PathBuf> = files.map(|f| f.path()).filter(|p| p.is_file()).collect();
    movies.sort();
    for from in movies {
        let name = from.file_name().unwrap().to_string_lossy().into_owned();
        let to = copies.path().join("copy.mp4");
        let start = Instant::now();
        let movie = ffmpeg.look(&from, &|| false).unwrap();
        let looked = start.elapsed().as_secs_f64();
        ffmpeg.still(&movie, 1.0, &|| false).unwrap();
        let still = start.elapsed().as_secs_f64() - looked;
        let mb = |path: &PathBuf| std::fs::metadata(path).unwrap().len() as f64 / 1e6;
        let copied = |part: Option<&Range<f64>>| {
            let start = Instant::now();
            ffmpeg
                .copy(&movie, part, Sounding::AsItIs, &to, &|| false)
                .unwrap();
            let size = mb(&to);
            std::fs::remove_file(&to).unwrap();
            (start.elapsed().as_secs_f64(), size)
        };
        let (part_took, part_size) = copied(Some(&(1.0..9.5)));
        let (took, size) = copied(None);
        let minutes = movie.record.duration_sec.unwrap() / 60.0;
        println!(
            "{name}: looked through in {looked:.1} s, still in {still:.1} s; the part that plays in \
             {part_took:.1} s, {part_size:.0} MB; a minute of it in {:.0} s, from {:.0} MB to {:.0} MB{}",
            took / minutes,
            mb(&from) / minutes,
            size / minutes,
            if movie.record.plays_as_it_is() {
                " (plays as it is)"
            } else {
                ""
            },
        );
    }
}
