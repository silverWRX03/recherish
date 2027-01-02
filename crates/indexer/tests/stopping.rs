//! Whatever goes wrong halfway, everything added so far is whole and nothing half made is left.

#![allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // Small numbers, all of them.

mod common;

use std::collections::HashSet;
use std::fs::{self, File};
use std::io;
use std::os::windows::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering::Relaxed};
use std::sync::{Mutex, PoisonError};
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
    assert_eq!((result.not_opened.len(), result.duplicates), (0, 0));
    assert_whole(&places, &result.assets);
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
        copy_in: true,
        ..adding(&places, &known)
    };
    let result = adding.add(&found, &stop, &|_| stop.stop());
    assert_eq!(result.ended, Ended::Stopped);
    assert_eq!(result.assets.len(), 1);
    assert_eq!(names_in(&places.originals).len(), 1);
    assert_eq!(names_in(&places.cache).len(), 2);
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
        let room = if copies_in() { room } else { room / 5 };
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
            (result.not_opened.len(), result.turned_away.len()),
            (0, 0),
            "no photo is to blame"
        );
        assert_whole(&places, &result.assets);
    }
}

#[test]
fn a_box_that_cant_be_reached_adds_nothing() {
    let temp = temp();
    let found = folder_of(2, &temp.path().join("in"));
    let file = put(temp.path(), "a file, not a folder", b"x");
    let mut places = places(&temp);
    if copies_in() {
        places.originals = file.join("originals");
    } else {
        places.cache = file.join("cache");
    }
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
    assert_eq!((result.assets.len(), result.not_opened.len()), (2, 1));
    assert_eq!(result.turned_away[0].why, Why::Unreadable);
}

/// What a virus checker does with a file that was just written.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Does {
    Nothing,
    LetsGoAfter(u64),
    NeverLetsGo,
    TakesItAway,
}

/// A disk with one on it. Others may read a file it holds, but nobody can rename it.
struct Checked<F> {
    /// Told which file it is, counting the originals and the small copies each by themselves.
    does: F,
    originals: AtomicUsize,
    small: AtomicUsize,
    held: Mutex<Vec<File>>,
}

impl<F: Fn(bool, usize) -> Does + Sync> Checked<F> {
    fn by(does: F) -> Self {
        Self {
            does,
            originals: AtomicUsize::new(0),
            small: AtomicUsize::new(0),
            held: Mutex::default(),
        }
    }
}

struct CheckedFile<'a, F> {
    disk: &'a Checked<F>,
    path: PathBuf,
    file: File,
}

impl<F: Fn(bool, usize) -> Does + Sync> Disk for Checked<F> {
    fn room(&self, _: &Path) -> io::Result<DriveRoom> {
        unreachable!("not asked while adding")
    }

    fn create(&self, path: &Path) -> io::Result<Box<dyn NewFile + '_>> {
        Ok(Box::new(CheckedFile {
            disk: self,
            path: path.to_path_buf(),
            file: File::create_new(path)?,
        }))
    }
}

impl<F: Sync> io::Write for CheckedFile<'_, F> {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.file.write(bytes)
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl<F: Fn(bool, usize) -> Does + Sync> NewFile for CheckedFile<'_, F> {
    fn finish(self: Box<Self>, original: bool) -> io::Result<()> {
        let Self { disk, path, file } = *self;
        drop(file);
        let count = if original {
            &disk.originals
        } else {
            &disk.small
        };
        let does = (disk.does)(original, count.fetch_add(1, Relaxed));
        let open = || File::options().read(true).share_mode(3).open(&path);
        match does {
            Does::Nothing => {}
            Does::LetsGoAfter(thousandths) => {
                let held = open()?;
                thread::spawn(move || {
                    thread::sleep(Duration::from_millis(thousandths));
                    drop(held);
                });
            }
            Does::NeverLetsGo => {
                let mut all = disk.held.lock().unwrap_or_else(PoisonError::into_inner);
                all.push(open()?);
            }
            Does::TakesItAway => fs::remove_file(&path)?,
        }
        Ok(())
    }
}

#[test]
fn every_photo_goes_in_past_a_slow_virus_checker() {
    let temp = temp();
    let found = folder_of(6, &temp.path().join("in"));
    let (places, known) = (places(&temp), HashSet::new());
    let disk = Checked::by(|original, _| Does::LetsGoAfter(if original { 1500 } else { 40 }));
    let adding = Adding {
        disk: &disk,
        ..adding(&places, &known)
    };
    let result = adding.add(&found, &Stop::default(), &quiet);
    assert_eq!((result.ended, result.assets.len()), (Ended::Finished, 6));
    assert_whole(&places, &result.assets);
}

#[test]
fn a_photo_that_is_never_let_go_of_is_left_out_alone() {
    // An original, and one of the small copies of the photo after it.
    for (kind, which) in [(true, 1), (false, 2)] {
        if kind && !copies_in() {
            continue;
        }
        for what in [Does::NeverLetsGo, Does::TakesItAway] {
            let temp = temp();
            let found = folder_of(8, &temp.path().join("in"));
            let (places, known) = (places(&temp), HashSet::new());
            let disk = Checked::by(|original, n| {
                if (original, n) == (kind, which) {
                    what
                } else {
                    Does::Nothing
                }
            });
            let adding = Adding {
                disk: &disk,
                threads: 2,
                patience: Duration::from_millis(200),
                ..adding(&places, &known)
            };
            let done = AtomicUsize::new(0);
            let tell = |p: Progress| {
                done.fetch_max(p.done, Relaxed);
            };
            let result = adding.add(&found, &Stop::default(), &tell);
            let case = format!("{kind} {which} {what:?}");
            assert_eq!(result.ended, Ended::Finished, "{case}");
            assert_eq!(
                (result.assets.len(), result.not_opened.len()),
                (7, 1),
                "{case}"
            );
            assert_eq!(result.turned_away[0].why, Why::Unreadable, "{case}");
            assert_eq!(done.into_inner(), 8, "{case}");
            // Those after it went in.
            let last = result.assets.last().unwrap();
            assert_eq!(last.original_name, "007.jpg", "{case}");

            // What was held is there until Recherish starts again, under no photo's name.
            let left = |folder| {
                let mut all = names_in(folder);
                all.retain(|name| name.starts_with(".adding-"));
                all.len()
            };
            let left = left(&places.originals) + left(&places.cache);
            assert_eq!(left, usize::from(what == Does::NeverLetsGo), "{case}");
            let there = names_in(&places.originals).len();
            let want = if copies_in() { 7 } else { 0 };
            assert_eq!(there, want + usize::from(left == 1 && kind), "{case}");
        }
    }
}

#[test]
fn where_nothing_can_be_renamed_it_ends_and_blames_no_photo() {
    let temp = temp();
    let found = folder_of(30, &temp.path().join("in"));
    let (places, known) = (places(&temp), HashSet::new());
    let disk = Checked::by(|_, _| Does::NeverLetsGo);
    let adding = Adding {
        disk: &disk,
        patience: Duration::from_millis(200),
        ..adding(&places, &known)
    };
    let result = adding.add(&found, &Stop::default(), &quiet);
    assert_eq!((result.ended, result.assets.len()), (Ended::CantWrite, 0));
    assert_eq!((result.not_opened.len(), result.turned_away.len()), (0, 0));
}

#[test]
fn stop_is_heard_while_a_file_is_waited_for() {
    let temp = temp();
    let found = folder_of(4, &temp.path().join("in"));
    let (places, known) = (places(&temp), HashSet::new());
    let disk = Checked::by(|original, _| {
        if original {
            Does::NeverLetsGo
        } else {
            Does::Nothing
        }
    });
    let adding = Adding {
        disk: &disk,
        patience: Duration::from_secs(600),
        copy_in: true,
        ..adding(&places, &known)
    };
    let (stop, begun) = (Stop::default(), Instant::now());
    let result = thread::scope(|s| {
        s.spawn(|| {
            thread::sleep(Duration::from_millis(500));
            stop.stop();
        });
        adding.add(&found, &stop, &quiet)
    });
    assert!(begun.elapsed() < Duration::from_secs(60));
    assert_eq!((result.ended, result.assets.len()), (Ended::Stopped, 0));
    assert_eq!((result.not_opened.len(), result.turned_away.len()), (0, 0));
}

/// It isn't done with any movie until so many photos have landed, and says then that it took too long.
struct Slow {
    photos: usize,
    landed: AtomicUsize,
    in_vain: AtomicUsize,
}

impl Helper for Slow {
    fn photo(&self, _: &Path) -> Option<Picture> {
        None
    }
    fn opens(&self, _: Option<&MovieRecord>) -> bool {
        true
    }
    fn movie(&self, _: &Path, _: Option<&MovieRecord>) -> Result<Seen, Why> {
        let begun = Instant::now();
        while self.landed.load(Relaxed) < self.photos {
            if begun.elapsed() > Duration::from_secs(30) {
                self.in_vain.fetch_add(1, Relaxed);
                break;
            }
            thread::sleep(Duration::from_millis(5));
        }
        Err(Why::TooLong)
    }
}

#[test]
fn photos_go_on_while_movies_are_measured() {
    for threads in [1, 2, 7] {
        let temp = temp();
        let root = temp.path().join("in");
        for i in 0..8 {
            // Before the photos in the order of names.
            let old = format!("old movie|{i}");
            put(&root, format!("0 tape {i}.avi"), old.as_bytes());
        }
        let found = folder_of(9, &root);
        let (places, known) = (places(&temp), HashSet::new());
        let helper = Slow {
            photos: 9,
            landed: AtomicUsize::new(0),
            in_vain: AtomicUsize::new(0),
        };
        let result = Adding {
            helper: &helper,
            threads,
            // As much as one of the photos needs, so that none is left over for anything else.
            memory: 1,
            ..adding(&places, &known)
        }
        .add(&found, &Stop::default(), &|p| {
            if matches!(p.step, Step::Added { .. }) {
                helper.landed.fetch_add(1, Relaxed);
            }
        });
        assert_eq!(helper.in_vain.load(Relaxed), 0, "{threads}");
        assert_eq!((result.ended, result.assets.len()), (Ended::Finished, 9));
        assert_whole(&places, &result.assets);
        // Each is said by name.
        let names: Vec<String> = (0..8).map(|i| format!("0 tape {i}")).collect();
        let late: Vec<_> = names.iter().map(|n| (n.as_str(), Why::TooLong)).collect();
        assert_eq!(named(&result.not_opened), late);
    }
}

struct Panics;

impl Helper for Panics {
    fn photo(&self, _: &Path) -> Option<Picture> {
        panic!("as a decoder might, on a strange file")
    }
    fn opens(&self, _: Option<&MovieRecord>) -> bool {
        true
    }
    fn movie(&self, _: &Path, _: Option<&MovieRecord>) -> Result<Seen, Why> {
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
    assert_eq!((result.assets.len(), result.not_opened.len()), (3, 3));
    assert_eq!(result.ended, Ended::Finished);
    assert_whole(&places, &result.assets);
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
    // The stick is pulled out once the first few are in. That takes a moment, and whoever has finished a file
    // meanwhile waits for it: on a slow PC the others had added some of what was still being taken away.
    let gone = AtomicBool::new(false);
    let pulled = |p: Progress| {
        if p.done == 8 {
            let away = (15..30).try_for_each(|i| fs::remove_dir_all(root.join(format!("{i:02}"))));
            gone.store(true, Relaxed);
            away.unwrap();
        }
        while p.done > 8 && !gone.load(Relaxed) {
            thread::sleep(Duration::from_millis(1));
        }
    };
    let four = Adding {
        threads: 4,
        ..adding(&places, &known)
    };
    let result = four.add(&found, &Stop::default(), &pulled);
    assert_eq!(result.ended, Ended::Finished);
    assert_eq!((result.assets.len(), result.turned_away.len()), (30, 30));
    assert!(result.turned_away.iter().all(|a| a.why == Why::Unreadable));
    assert_whole(&places, &result.assets);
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
    assert_whole(&places, &result.assets);
}

#[test]
fn all_of_it_when_they_are_copied_in() {
    copying_in(&[
        a_stop_midway_leaves_what_was_added_whole,
        a_full_disk_ends_it_and_keeps_what_was_added,
        a_box_that_cant_be_reached_adds_nothing,
        a_file_another_program_holds_is_turned_away_alone,
        every_photo_goes_in_past_a_slow_virus_checker,
        a_photo_that_is_never_let_go_of_is_left_out_alone,
        where_nothing_can_be_renamed_it_ends_and_blames_no_photo,
        photos_go_on_while_movies_are_measured,
        a_decoder_that_panics_costs_one_file,
        what_is_taken_away_while_it_is_added_costs_only_itself,
        spoiled_files_never_stop_the_rest,
    ]);
}
