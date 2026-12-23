//! Whatever goes wrong halfway, everything added so far is whole and nothing half made is left.

#![allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // Small numbers, all of them.

mod common;

use std::collections::HashSet;
use std::fs::{self, File};
use std::io;
use std::os::windows::fs::OpenOptionsExt;
use std::path::Path;
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use common::*;
use image::{ImageFormat, RgbImage};
use recherish_indexer::*;

fn folder_of(count: u32, root: &Path) -> Found {
    for i in 0..count {
        put(
            root,
            format!("{i:03}.jpg"),
            &jpeg(&picture(i, 400, 300), None),
        );
    }
    look(&[root.to_path_buf()], &Pc, &Stop::default())
}

#[test]
fn a_stop_midway_leaves_what_was_added_whole() {
    let temp = temp();
    let found = folder_of(40, &temp.path().join("in"));
    let places = places(&temp);
    let known = HashSet::new();
    let stop = Stop::default();
    let result = adding(&places, &known).add(&found, &stop, &|p| {
        if p.done == 9 {
            stop.stop();
        }
    });
    assert_eq!(result.ended, Ended::Stopped);
    let added = result.assets.len();
    assert!((9..40).contains(&added), "{added}");
    assert_eq!((result.not_yet, result.duplicates), (0, 0));
    assert_whole(&places, &result.assets, 0);
    // Going on later adds the rest.
    let known: HashSet<String> = result
        .assets
        .iter()
        .map(|a| a.content_hash.clone())
        .collect();
    let rest = adding(&places, &known).add(&found, &Stop::default(), &quiet);
    assert_eq!((rest.assets.len(), rest.duplicates), (40 - added, added));
}

/// A disk that gets no further than the middle of a long movie before the stop comes, however fast the PC is.
struct Halfway<'a>(&'a Stop);

struct HalfwayFile<'a> {
    stop: &'a Stop,
    file: File,
    written: usize,
}

impl Disk for Halfway<'_> {
    fn room(&self, _: &Path) -> io::Result<DriveRoom> {
        unreachable!("not asked while adding")
    }

    fn create(&self, path: &Path) -> io::Result<Box<dyn NewFile + '_>> {
        Ok(Box::new(HalfwayFile {
            stop: self.0,
            file: File::create_new(path)?,
            written: 0,
        }))
    }
}

impl io::Write for HalfwayFile<'_> {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let begun = Instant::now();
        while self.written > 40_000_000 && !self.stop.asked() {
            assert!(begun.elapsed() < Duration::from_secs(60), "never stopped");
            thread::sleep(Duration::from_millis(5));
        }
        let n = self.file.write(bytes)?;
        self.written += n;
        Ok(n)
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl NewFile for HalfwayFile<'_> {
    fn finish(self: Box<Self>, _: bool) -> io::Result<()> {
        Ok(())
    }
}

#[test]
fn a_stop_in_the_middle_of_a_long_movie_leaves_nothing_of_it() {
    let temp = temp();
    let root = temp.path().join("in");
    put(&root, "a.jpg", &jpeg(&picture(1, 90, 60), None));
    put(&root, "long.mp4", &movie("avc1", 600, None, 80_000_000));
    let found = look(&[root], &Pc, &Stop::default());
    let places = places(&temp);
    let known = HashSet::new();
    let stop = Stop::default();
    let adding = Adding {
        disk: &Halfway(&stop),
        threads: 2,
        ..adding(&places, &known)
    };
    let result = adding.add(&found, &stop, &|_| stop.stop());
    assert_eq!(result.ended, Ended::Stopped);
    assert_whole(&places, &result.assets, 0);
    assert_eq!(result.assets.len(), 1);
}

#[test]
fn a_full_disk_ends_it_and_keeps_what_was_added() {
    let temp = temp();
    let found = folder_of(30, &temp.path().join("in"));
    let known = HashSet::new();
    // Wherever it fills up: in an original, or in one of the small copies.
    for (room, error, ended) in [
        (0, io::ErrorKind::StorageFull, Ended::DiskFull),
        (300_000, io::ErrorKind::StorageFull, Ended::DiskFull),
        (333_333, io::ErrorKind::StorageFull, Ended::DiskFull),
        (350_000, io::ErrorKind::StorageFull, Ended::DiskFull),
        (300_000, io::ErrorKind::NotConnected, Ended::CantWrite),
    ] {
        let out = tempfile::TempDir::new_in(temp.path()).unwrap();
        let places = places(&out);
        let disk = Filling {
            left: Mutex::new(room),
            error,
        };
        let adding = Adding {
            disk: &disk,
            ..adding(&places, &known)
        };
        let told = Told::default();
        let result = adding.add(&found, &Stop::default(), &|p| told.hear(p));
        assert_eq!(result.ended, ended);
        assert!(result.assets.len() < 30);
        assert_eq!(told.sorted().len(), result.assets.len());
        assert_eq!(
            (result.not_yet, result.turned_away.len()),
            (0, 0),
            "no photo is to blame"
        );
        assert_whole(&places, &result.assets, 0);
    }
}

#[test]
fn a_box_that_cant_be_reached_adds_nothing() {
    let temp = temp();
    let found = folder_of(2, &temp.path().join("in"));
    let places = Places {
        originals: put(temp.path(), "a file, not a folder", b"x").join("originals"),
        cache: temp.path().join("cache"),
    };
    let result = adding(&places, &HashSet::new()).add(&found, &Stop::default(), &quiet);
    assert_eq!((result.ended, result.assets.len()), (Ended::CantWrite, 0));
}

#[test]
fn a_file_another_program_holds_is_turned_away_alone() {
    let temp = temp();
    let root = temp.path().join("in");
    let found = folder_of(3, &root);
    let _held = fs::File::options()
        .read(true)
        .share_mode(0)
        .open(root.join("001.jpg"))
        .unwrap();
    // This one is open in an editor that doesn't mind company.
    let _shared = fs::File::options()
        .read(true)
        .write(true)
        .open(root.join("002.jpg"))
        .unwrap();
    let result = adding(&places(&temp), &HashSet::new()).add(&found, &Stop::default(), &quiet);
    assert_eq!((result.assets.len(), result.not_yet), (2, 1));
    assert_eq!(result.turned_away[0].why, Why::Unreadable);
}

struct Panics;

impl Helper for Panics {
    fn photo(&self, _: &Path) -> Option<Picture> {
        panic!("as a decoder might, on a strange file")
    }
    fn opens(&self, _: Option<&MovieRecord>) -> bool {
        true
    }
    fn movie(&self, _: &Path, _: Option<&MovieRecord>) -> Option<Seen> {
        panic!("as a decoder might, on a strange file")
    }
}

#[test]
fn a_decoder_that_panics_costs_one_file() {
    let temp = temp();
    let root = temp.path().join("in");
    // Two the same size: the second must not wait for ever for the first.
    put(&root, "1.jpg", b"strange 1");
    put(&root, "2.jpg", b"strange 2");
    put(&root, "3.mp4", &movie("avc1", 9, None, 10));
    folder_of(3, &root);
    let found = look(&[root], &Pc, &Stop::default());
    let (places, known) = (places(&temp), HashSet::new());
    let result = Adding {
        helper: &Panics,
        ..adding(&places, &known)
    }
    .add(&found, &Stop::default(), &quiet);
    assert_eq!(
        (result.assets.len(), result.not_yet, result.movies_not_yet),
        (3, 2, 1)
    );
    assert_eq!(result.ended, Ended::Finished);
    assert_whole(&places, &result.assets, 0);
}

#[test]
fn absurd_sizes_are_refused_and_never_tried() {
    let temp = temp();
    let root = temp.path().join("in");
    // A PNG and a BMP of a few bytes that say they are 100,000 pixels each way.
    let mut png = saved(RgbImage::new(4, 4), ImageFormat::Png);
    png[16..20].copy_from_slice(&100_000u32.to_be_bytes());
    png[20..24].copy_from_slice(&100_000u32.to_be_bytes());
    let sum = crc(&png[12..29]);
    png[29..33].copy_from_slice(&sum.to_be_bytes());
    put(&root, "vast.png", &png);
    let mut bmp = saved(RgbImage::new(4, 4), ImageFormat::Bmp);
    bmp[18..22].copy_from_slice(&30_000i32.to_le_bytes());
    bmp[22..26].copy_from_slice(&30_000i32.to_le_bytes());
    put(&root, "vast.bmp", &bmp);
    // As long as a JPEG can be, and one pixel high: odd, but it fits.
    put(
        &root,
        "thin.png",
        &saved(RgbImage::new(60_000, 1), ImageFormat::Png),
    );
    let result = add_all(&[root], &places(&temp));
    let whys: Vec<Why> = result.turned_away.iter().map(|a| a.why).collect();
    assert_eq!(whys, [Why::TooLarge, Why::TooLarge]);
    assert_eq!(
        (result.assets[0].width, result.assets[0].height),
        (60_000, 1)
    );
}

fn crc(bytes: &[u8]) -> u32 {
    !bytes.iter().fold(!0u32, |sum, b| {
        (0..8).fold(sum ^ u32::from(*b), |s, _| {
            (s >> 1) ^ (0xedb8_8320 & (s & 1).wrapping_neg())
        })
    })
}

#[test]
fn what_is_taken_away_while_it_is_added_costs_only_itself() {
    let temp = temp();
    let root = temp.path().join("stick");
    for i in 0..30 {
        put(
            &root,
            format!("{i:02}/{i}.jpg"),
            &jpeg(&picture(i, 400, 300), None),
        );
        put(
            &root,
            format!("{i:02}/{i}.mp4"),
            &movie("avc1", 9, None, 100 + i as usize),
        );
    }
    let found = look(std::slice::from_ref(&root), &Pc, &Stop::default());
    assert_eq!(found.files.len(), 60);
    let (places, known) = (places(&temp), HashSet::new());
    // The stick is pulled out once the first few are in.
    let pulled = |p: Progress| {
        if p.done == 8 {
            for i in 15..30 {
                fs::remove_dir_all(root.join(format!("{i:02}"))).unwrap();
            }
        }
    };
    let result = adding(&places, &known).add(&found, &Stop::default(), &pulled);
    assert_eq!(result.ended, Ended::Finished);
    assert_eq!((result.assets.len(), result.turned_away.len()), (30, 30));
    assert!(result.turned_away.iter().all(|a| a.why == Why::Unreadable));
    assert_whole(&places, &result.assets, 0);
}

/// Files spoiled in every way: each is added or turned away, and it always comes to an end.
#[test]
fn spoiled_files_never_stop_the_rest() {
    let temp = temp();
    let root = temp.path().join("in");
    let photo = picture(1, 120, 80);
    let record = record(Some(6), Some("2014:09:02 08:15:00"));
    let whole = [
        ("jpg", jpeg(&photo, Some(record))),
        ("png", saved(photo.clone(), ImageFormat::Png)),
        ("gif", saved(photo.clone(), ImageFormat::Gif)),
        ("bmp", saved(photo.clone(), ImageFormat::Bmp)),
        ("webp", saved(photo.clone(), ImageFormat::WebP)),
        ("tif", saved(photo, ImageFormat::Tiff)),
        ("mp4", movie("avc1", 9, Some("2014-09-02T08:15:00Z"), 100)),
    ];
    let mut seed = 12345u32;
    let mut random = move |below: usize| {
        seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        (seed >> 8) as usize % below
    };
    for (ending, bytes) in &whole {
        for i in 0..60 {
            let mut spoiled = bytes.clone();
            if i % 3 == 0 {
                spoiled.truncate(random(bytes.len()));
            } else {
                // Mostly near the front, where a file says what it is.
                for _ in 0..1 + i % 5 {
                    let at = random(if i % 2 == 0 {
                        bytes.len().min(200)
                    } else {
                        bytes.len()
                    });
                    spoiled[at] = random(256) as u8;
                }
            }
            put(&root, format!("{ending} {i}.{ending}"), &spoiled);
        }
    }
    let found = look(&[root], &Pc, &Stop::default());
    let (places, known) = (places(&temp), HashSet::new());
    let result = adding(&places, &known).add(&found, &Stop::default(), &quiet);
    assert_eq!(result.ended, Ended::Finished);
    let dealt_with = result.assets.len() + result.turned_away.len() + result.duplicates;
    assert_eq!(dealt_with, whole.len() * 60);
    let working = result
        .assets
        .iter()
        .filter(|a| places.cache.join(working_name(&a.id)).exists())
        .count();
    assert_whole(&places, &result.assets, working);
}
