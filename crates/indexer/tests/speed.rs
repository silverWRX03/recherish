//! How fast photos land. Not part of the usual tests, as it measures this PC and not the code:
//!
//! ```text
//! cargo test --release --test speed -- --ignored --nocapture
//! ```

#![allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // Small numbers, all of them.

mod common;

use std::collections::HashSet;
use std::io::Write;
use std::sync::Mutex;
use std::sync::atomic::Ordering::Relaxed;
use std::time::{Duration, Instant};

use common::*;
use image::{Rgb, RgbImage};
use recherish_indexer::*;

const PHOTOS: usize = 300;

/// A 12-megapixel stand-in about as hard to open as a real photo: soft light, some edges, some grain.
fn stand_in(seed: u32) -> Vec<u8> {
    let mut grain = seed + 1;
    let image = RgbImage::from_fn(4000, 3000, |x, y| {
        grain = grain.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        let grain = (grain >> 27) as f32;
        let light = ((x + seed * 97) as f32 / 700.0).sin() * 60.0 + (y as f32 / 500.0).cos() * 50.0;
        let edge = if (x / 90 + y / 70 + seed).is_multiple_of(7) {
            40.0
        } else {
            0.0
        };
        let c = 120.0 + light + edge + grain;
        Rgb([c as u8, (c * 0.9) as u8, (c * 0.7 + 20.0) as u8])
    });
    jpeg(&image, Some(record(Some(6), Some("2014:09:02 08:15:00"))))
}

#[test]
#[ignore = "measures this PC"]
fn photos_per_minute() {
    let temp = temp();
    let root = temp.path().join("in");
    let kinds: Vec<Vec<u8>> = std::thread::scope(|s| {
        let made: Vec<_> = (0..8).map(|i| s.spawn(move || stand_in(i))).collect();
        made.into_iter().map(|m| m.join().unwrap()).collect()
    });
    let mut bytes = 0;
    let mut zip = zip::ZipWriter::new(std::fs::File::create(temp.path().join("in.zip")).unwrap());
    let squeezed = zip::write::SimpleFileOptions::default();
    for i in 0..PHOTOS {
        // The same picture with a comment of its own is another photo, and as much work. Each comment
        // is a letter longer, as no two real photos are likely to be the same size.
        let kind = &kinds[i % kinds.len()];
        let length = (i as u16 + 2).to_be_bytes();
        let comment = [&[0xff, 0xfe][..], &length, &vec![b'x'; i]].concat();
        let photo = [&kind[..2], &comment, &kind[2..]].concat();
        bytes += photo.len();
        let name = format!("{}/{i}.jpg", i % 10);
        zip.start_file(&name, squeezed).unwrap();
        zip.write_all(&photo).unwrap();
        put(&root, name, &photo);
    }
    zip.finish().unwrap();
    let zipped = temp.path().join("in.zip");
    println!(
        "{PHOTOS} photos of 12 megapixels, {} MB each",
        bytes / PHOTOS / 1_000_000
    );

    let known = HashSet::new();
    let cores = std::thread::available_parallelism().unwrap().get();
    for (threads, from) in [
        (1, &root),
        (cores - 1, &root),
        (cores, &root),
        (1, &zipped),
        (cores - 1, &zipped),
    ] {
        if from == &zipped {
            print!("Zipped, ");
        }
        let out = tempfile::TempDir::new_in(temp.path()).unwrap();
        let places = places(&out);
        let start = Instant::now();
        let mut found = look(std::slice::from_ref(from), &Pc, &Stop::default());
        let looked = start.elapsed();
        if threads == 1 {
            found.files.truncate(30);
        }
        let first: Mutex<Option<Duration>> = Mutex::new(None);
        let adding = Adding {
            threads,
            ..adding(&places, &known)
        };
        let result = adding.add(&found, &Stop::default(), &|_| {
            first.lock().unwrap().get_or_insert(start.elapsed());
        });
        let took = start.elapsed();
        assert_eq!(result.assets.len(), found.files.len());
        println!(
            "{threads} at once: {:.0} a minute; looked in {looked:.1?}, the first after {:.0?}",
            found.files.len() as f64 / took.as_secs_f64() * 60.0,
            first.lock().unwrap().unwrap(),
        );
    }
}

/// How long a keepsake folder of 240 photos takes to press, with half the PC as the app does it, and how
/// large it is.
#[test]
#[ignore = "measures this PC"]
fn a_folder_to_give_away() {
    let temp = temp();
    let files: Vec<_> = std::thread::scope(|s| {
        let made: Vec<_> = (0..8).map(|i| s.spawn(move || stand_in(i))).collect();
        let photos = made.into_iter().map(|m| m.join().unwrap()).enumerate();
        photos
            .map(|(i, photo)| (put(temp.path(), format!("{i}.jpg"), &photo), photo.len()))
            .collect()
    });
    let threads = std::thread::available_parallelism().unwrap().get() / 2;
    let giving = Giving::default();
    let (next, given) = (Mutex::new(0..240), Mutex::new(0));
    let start = Instant::now();
    std::thread::scope(|s| {
        for _ in 0..threads {
            s.spawn(|| {
                while let Some(i) = { next.lock().unwrap().next() } {
                    let photo = giving.photo(&files[i % files.len()].0, &NoHelper).unwrap();
                    *given.lock().unwrap() += photo.len();
                }
            });
        }
    });
    let took = start.elapsed();
    let whole: usize = files.iter().map(|(_, bytes)| bytes * 30).sum();
    println!(
        "240 photos of 12 megapixels, {} MB, given as {} MB in {took:.1?}, {threads} at once",
        whole / 1_000_000,
        *given.lock().unwrap() / 1_000_000,
    );
}

/// How long a folder of a family's size takes, and how much room, copied in and where it lies; and then what the
/// keepsake shows of it, 300 photos. `RECHERISH_MANY` is a folder of made-up photos; the box and the small copies are
/// made beside it, and are gone afterwards.
#[test]
#[ignore = "measures this PC"]
fn a_large_folder() {
    let root = std::path::PathBuf::from(std::env::var_os("RECHERISH_MANY").expect("a folder"));
    let megabytes = |folder: &std::path::Path| -> u64 {
        let files = std::fs::read_dir(folder).into_iter().flatten().flatten();
        files.map(|f| f.metadata().unwrap().len()).sum::<u64>() / 1_000_000
    };
    for copy_in in [true, false] {
        let out = tempfile::TempDir::new_in(root.parent().unwrap()).unwrap();
        let (places, known) = (places(&out), HashSet::new());
        let begun = Instant::now();
        let found = look(std::slice::from_ref(&root), &Pc, &Stop::default());
        let adding = |known| Adding {
            helper: &NoHelper,
            copy_in,
            ..adding(&places, known)
        };
        let result = adding(&known).add(&found, &Stop::default(), &quiet);
        let took = begun.elapsed();
        assert_eq!(result.assets.len(), found.files.len());
        let there: u64 = found.files.iter().map(|f| f.bytes).sum();
        println!(
            "copied in: {copy_in}. {} photos, {} MB: added in {took:.1?}; {} MB in the box, {} MB of small copies",
            found.files.len(),
            there / 1_000_000,
            megabytes(&places.originals),
            megabytes(&places.cache),
        );
        let begun = Instant::now();
        let known = result.assets.iter().map(|a| a.content_hash.clone());
        let again = adding(&known.collect()).add(&found, &Stop::default(), &quiet);
        assert_eq!(again.duplicates, found.files.len());
        println!("the same folder again: {:.1?}", begun.elapsed());

        let before = megabytes(&places.cache);
        let shown: Vec<_> = result
            .lies
            .iter()
            .step_by(result.lies.len() / 300)
            .collect();
        let begun = Instant::now();
        let next = std::sync::atomic::AtomicUsize::new(0);
        std::thread::scope(|all| {
            for _ in 0..std::thread::available_parallelism().unwrap().get() / 2 {
                all.spawn(|| {
                    while let Some(lies) = shown.get(next.fetch_add(1, Relaxed)) {
                        let (file, name) = (&lies.pieces[0].path, lies.asset() + ".jpg");
                        copies_again(file, &name, &places.cache, Sizes::All, &NoHelper, &Pc)
                            .unwrap();
                    }
                });
            }
        });
        println!(
            "the large copies of {}: {:.1?}, {} MB more",
            shown.len(),
            begun.elapsed(),
            megabytes(&places.cache) - before
        );
    }
}
