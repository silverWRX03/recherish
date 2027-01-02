//! Walking what was dropped, files still online, and whether there is room.

mod common;

use std::fs;
use std::io;
use std::os::windows::fs::OpenOptionsExt;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use common::*;
use recherish_indexer::*;

/// Runs one of Windows' own small commands, with no window.
fn quietly(program: &str, args: &[&str]) {
    const NO_WINDOW: u32 = 0x0800_0000;
    let done = Command::new(program)
        .args(args)
        .creation_flags(NO_WINDOW)
        .output()
        .unwrap();
    assert!(done.status.success(), "{program} {args:?}: {done:?}");
}

/// The way these commands want a path: a slash means something else to them.
fn backslashes(path: &Path) -> String {
    path.to_str().unwrap().replace('/', "\\")
}

fn found_names(found: &Found) -> Vec<&str> {
    found.files.iter().map(|f| f.name.as_str()).collect()
}

fn look_at(dropped: &[&Path]) -> Found {
    let dropped: Vec<PathBuf> = dropped.iter().map(|p| p.to_path_buf()).collect();
    look(&dropped, &Pc, &Stop::default())
}

#[test]
fn hidden_and_system_files_are_passed_over() {
    let temp = temp();
    let root = temp.path();
    for name in [
        "a.jpg",
        "b.jpg",
        "c.jpg",
        "._a.jpg",
        ".thumbnails/d.jpg",
        "secret/e.jpg",
        "own icon/f.jpg",
    ] {
        put(root, name, b"x");
    }
    let mark = |marks: &[&str], name: &str| {
        quietly(
            "attrib",
            &[marks, &[&backslashes(&root.join(name))]].concat(),
        );
    };
    mark(&["+h"], "b.jpg");
    mark(&["+s"], "c.jpg");
    mark(&["+h"], "secret");
    // Windows marks a folder with its own icon this way; the photos in it are the person's.
    mark(&["+s"], "own icon");
    assert_eq!(found_names(&look_at(&[root])), ["a.jpg", "f.jpg"]);
    // What was dropped by hand counts, hidden or not.
    let found = look_at(&[&root.join("b.jpg"), &root.join("secret")]);
    assert_eq!(found_names(&found), ["b.jpg", "e.jpg"]);
}

#[test]
fn a_folder_that_leads_back_to_itself_is_walked_once() {
    let temp = temp();
    let root = temp.path().join("in");
    let elsewhere = temp.path().join("elsewhere");
    put(&root, "deep/a.jpg", b"x");
    put(&elsewhere, "b.jpg", b"x");
    let link = |name: &str, to: &Path| {
        let link = root.join(name);
        quietly(
            "cmd",
            &["/c", "mklink", "/J", &backslashes(&link), &backslashes(to)],
        );
        link
    };
    link("deep/round", &root);
    let away = link("away", &elsewhere);
    assert_eq!(found_names(&look_at(&[&root])), ["a.jpg"]);
    // A link that is itself dropped leads where it leads.
    assert_eq!(found_names(&look_at(&[&away])), ["b.jpg"]);
}

#[test]
fn names_windows_itself_trips_over_are_found_and_added() {
    let temp = temp();
    // The long form is the only way to make these on Windows. They come from Macs, phones and a NAS.
    let long = format!(r"\\?\{}", backslashes(temp.path()));
    let root = Path::new(&long).join("in");
    for (seed, name) in [
        (1, r"Christmas etc.\1.jpg"),
        (2, r"St. Louis Jr.\deep.\2.jpg"),
        (3, r"beach \3.jpg"),
        (4, r"aux\con.jpg"),
    ] {
        let path = root.join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, jpeg(&picture(seed, 90, 60), None)).unwrap();
    }
    let plain = temp.path().join("in");
    let found = look_at(&[&plain]);
    let mut names = found_names(&found);
    names.sort_unstable();
    assert_eq!(names, ["1.jpg", "2.jpg", "3.jpg", "con.jpg"]);
    assert_eq!(found.not_opened, []);
    let result = add_all(std::slice::from_ref(&plain), &places(&temp));
    assert_eq!((result.assets.len(), result.not_opened.len()), (4, 0));
    // The folder each was in, as it is called.
    let mut folders: Vec<_> = result.came.iter().flat_map(|c| c.folder.clone()).collect();
    folders.sort_unstable();
    assert_eq!(folders, ["Christmas etc.", "aux", "beach ", "deep."]);
    // Dropped by itself.
    for (name, inside) in [("Christmas etc.", "1.jpg"), ("beach ", "3.jpg")] {
        let found = look_at(&[&PathBuf::from(format!(r"{}\{name}", backslashes(&plain)))]);
        assert_eq!(found_names(&found), [inside], "{name}");
    }
    // Nothing else can clear these away.
    fs::remove_dir_all(&root).unwrap();
}

#[test]
fn what_a_nas_keeps_for_itself_stays_out() {
    let temp = temp();
    let root = temp.path();
    for name in [
        "a.jpg",
        "#recycle/thrown away.jpg",
        "@Recycle/thrown away.jpg",
        "2014/@eaDir/b.jpg/SYNOPHOTO_THUMB_XL.jpg",
        "2014/b.jpg",
        "$RECYCLE.BIN/S-1-5-21/$RAB12CD.jpg",
        "RECYCLER/S-1-5-21/Dc1.jpg",
        "#1 dad/c.jpg",
    ] {
        put(root, name, b"x");
    }
    assert_eq!(found_names(&look_at(&[root])), ["c.jpg", "b.jpg", "a.jpg"]);
    // Dropped by hand, it counts.
    let found = look_at(&[&root.join("#recycle")]);
    assert_eq!(found_names(&found), ["thrown away.jpg"]);
}

#[test]
fn they_come_in_the_order_they_were_dropped() {
    let temp = temp();
    let root = temp.path();
    for name in ["z/2.jpg", "z/1.jpg", "a/3.jpg", "4.jpg"] {
        put(root, name, b"x");
    }
    let found = look_at(&[
        &root.join("z"),
        &root.join("4.jpg"),
        &root.join("a"),
        &root.join("gone"),
    ]);
    assert_eq!(found_names(&found), ["1.jpg", "2.jpg", "4.jpg", "3.jpg"]);
    assert_eq!(named(&found.not_opened), [("gone", Why::Folder)]);
    assert_eq!(
        (found.files[0].bytes, found.files[0].modified),
        (1, 1_577_836_800_000)
    );
}

#[test]
fn a_stop_ends_the_walk() {
    let temp = temp();
    put(temp.path(), "a/a.jpg", b"x");
    let stop = Stop::default();
    stop.stop();
    assert!(
        look(&[temp.path().to_path_buf()], &Pc, &stop)
            .files
            .is_empty()
    );
}

#[test]
fn a_live_photo_is_a_photo_and_a_short_movie_of_the_same_name() {
    let temp = temp();
    let root = temp.path().join("in");
    let long = |seconds| movie("avc1", seconds, None, 10);
    let photo = put(&root, "IMG_1.HEIC", b"later");
    let live = put(&root, "IMG_1.MOV", &long(3));
    put(&root, "IMG_2.JPG", &jpeg(&picture(2, 90, 60), None));
    let other = put(&root, "img_2.mov", &long(2));
    // A real home movie, a short one by itself, and one whose photo is in another folder.
    put(&root, "IMG_3.JPG", &jpeg(&picture(3, 90, 60), None));
    put(&root, "IMG_3.MOV", &long(40));
    put(&root, "IMG_4.MOV", &movie("avc1", 2, None, 11));
    put(&root, "else/IMG_4.JPG", &jpeg(&picture(4, 90, 60), None));

    let found = look_at(&[&root]);
    let pairs = [
        LivePair { photo, movie: live },
        LivePair {
            photo: root.join("IMG_2.JPG"),
            movie: other,
        },
    ];
    assert_eq!(found.live, pairs);

    let known = Default::default();
    let first = places(&temp);
    let as_today = adding(&first, &known).add(&found, &Stop::default(), &quiet);
    assert_eq!(
        (as_today.assets.len(), as_today.live.as_slice()),
        (7, &pairs[..])
    );
    let second = Places {
        originals: temp.path().join("o"),
        cache: temp.path().join("c"),
    };
    let mut adding = adding(&second, &known);
    adding.leave_out_live_movies = true;
    let result = adding.add(&found, &Stop::default(), &quiet);
    assert_eq!(
        (result.assets.len(), result.live.as_slice()),
        (5, &pairs[..])
    );
    assert_eq!(named(&result.not_opened), [("IMG_1", Why::Later)]);
    assert_eq!(result.duplicates, 0);
    assert_eq!(result.ended, Ended::Finished);
}

// ---- Files still online -----------------------------------------------------------------------------

/// Pretends that files with "online" in their path are, each marked in one of the ways Windows has.
struct Cloud;

impl Attributes for Cloud {
    fn of(&self, path: &Path, listed: u32) -> u32 {
        let path = path.to_string_lossy();
        let marks = [
            ("online 1", 0x40_0000),
            ("online 2", 0x4_0000),
            ("online 3", 0x1000),
        ];
        marks
            .iter()
            .find(|(name, _)| path.contains(name))
            .map_or(listed, |(_, mark)| listed | mark)
    }
}

#[test]
fn files_still_online_are_counted_without_being_opened() {
    let temp = temp();
    let root = temp.path().join("in");
    let photo = |seed| jpeg(&picture(seed, 90, 60), None);
    put(&root, "here.jpg", &photo(1));
    let online = [
        put(&root, "online 1.jpg", &photo(2)),
        put(&root, "online 2/a.png", &photo(3)),
        put(&root, "online 3.mp4", &movie("avc1", 2, None, 1000)),
        // Beside the movie, so that it looks like half a Live Photo.
        put(&root, "online 3.jpg", &photo(4)),
    ];
    put(&root, "online 1.HEIC", b"later");
    let bytes: u64 = online.iter().map(|p| fs::metadata(p).unwrap().len()).sum();
    // Held so that nobody else can open them: only the listing can be read.
    let held: Vec<fs::File> = online
        .iter()
        .map(|p| {
            fs::File::options()
                .read(true)
                .share_mode(0)
                .open(p)
                .unwrap()
        })
        .collect();
    let found = look(std::slice::from_ref(&root), &Cloud, &Stop::default());
    assert_eq!(
        found.in_cloud(),
        InCloud {
            photos: 3,
            movies: 1,
            bytes
        }
    );
    assert_eq!(found.live, []);
    assert_eq!(named(&found.not_opened), [("online 1", Why::Later)]);

    let skipped = found.clone().without_cloud();
    assert_eq!(found_names(&skipped), ["here.jpg"]);
    let places = places(&temp);
    let known = Default::default();
    let result = adding(&places, &known).add(&skipped, &Stop::default(), &quiet);
    assert_eq!((result.assets.len(), result.not_opened.len()), (1, 1));

    // A download that fails turns away only that file.
    let result = adding(&places, &known).add(&found, &Stop::default(), &quiet);
    assert_eq!((result.assets.len(), result.not_opened.len()), (1, 5));
    assert!(result.turned_away.iter().all(|a| a.why == Why::Unreadable));
    drop(held);
    // "Download them": adding opens them, and the pair is known now.
    let result = adding(&places, &known).add(&found, &Stop::default(), &quiet);
    assert_eq!((result.assets.len(), result.live.len()), (5, 1));
}

// ---- Room -------------------------------------------------------------------------------------------

const GB: u64 = 1 << 30;

/// The free room on the box's drive, and on the cache's if that is another.
struct Drives(u64, Option<u64>);

impl Disk for Drives {
    fn room(&self, folder: &Path) -> io::Result<DriveRoom> {
        let cache = folder.ends_with("cache");
        let (drive, free) = match (cache, self.1) {
            (true, Some(free)) => ("D:\\", free),
            _ => ("C:\\", self.0),
        };
        Ok(DriveRoom {
            drive: drive.into(),
            free,
        })
    }
    fn create(&self, _: &Path) -> io::Result<Box<dyn NewFile + '_>> {
        unreachable!("nothing is written to find out")
    }
}

#[test]
fn says_whether_it_fits_before_anything_is_copied() {
    let temp = temp();
    let root = temp.path();
    put(root, "a.jpg", b"x");
    put(root, "scan.tif", b"x");
    put(root, "b.mp4", b"x");
    let mut found = look_at(&[root]);
    // Pretend sizes, so that nothing has to be written.
    let mut sized = |photo: u64, scan: u64, movie: u64| {
        for f in &mut found.files {
            f.bytes = match f.name.as_str() {
                "a.jpg" => photo,
                "scan.tif" => scan,
                _ => movie,
            };
        }
        found.clone()
    };
    let places = Places {
        originals: "C:\\box\\media\\originals".into(),
        cache: "D:\\cache".into(),
    };
    let ask = |found: &Found, drives| check_room(found, &places, true, &drives).unwrap();
    // Two small copies of a photo for the table, and all three of a movie's still.
    let small = (2 * 150 + 600) * 1024;
    let part = 25 * 1024 * 1024;

    // Little enough to say nothing about. Working copies are counted: a quarter of a scan, and the part
    // of a movie that plays.
    let little = sized(GB, GB, GB);
    let bytes = 3 * GB + GB / 4 + part + small;
    assert_eq!(ask(&little, Drives(100 * GB, None)), Room::Fits { bytes });
    // 2 GB stay free, to the byte.
    assert_eq!(
        ask(&little, Drives(bytes + 2 * GB, None)),
        Room::Fits { bytes }
    );
    let photos = bytes - GB - part - 600 * 1024;
    assert_eq!(
        ask(&little, Drives(bytes + 2 * GB - 1, None)),
        Room::OnlyPhotosFit { bytes, photos }
    );
    assert_eq!(
        ask(&little, Drives(photos + 2 * GB - 1, None)),
        Room::DoesntFit { bytes }
    );
    // On two drives, each needs room for its own part.
    let cache = GB / 4 + part + small;
    assert_eq!(
        ask(&little, Drives(5 * GB, Some(cache + 2 * GB))),
        Room::Fits { bytes }
    );
    assert_eq!(
        ask(&little, Drives(5 * GB, Some(2 * GB))),
        Room::DoesntFit { bytes }
    );
    let photos = bytes - GB - part - 600 * 1024;
    assert_eq!(
        ask(&little, Drives(4 * GB, Some(9 * GB))),
        Room::OnlyPhotosFit { bytes, photos }
    );
    assert_eq!(
        ask(&little, Drives(4 * GB - 1, Some(9 * GB))),
        Room::DoesntFit { bytes }
    );

    let big = sized(GB, 0, 11 * GB);
    let bytes = 12 * GB + part + small;
    assert_eq!(ask(&big, Drives(100 * GB, None)), Room::Big { bytes });
    let photos = GB + 2 * 150 * 1024;
    assert_eq!(
        ask(&big, Drives(10 * GB, None)),
        Room::OnlyPhotosFit { bytes, photos }
    );
    assert_eq!(
        ask(&big.photos_only(), Drives(10 * GB, None)),
        Room::Fits { bytes: photos }
    );

    // Only movies: there are no photos to offer instead.
    let mut movies = sized(0, 0, 50 * GB);
    movies.files.retain(|f| f.kind == Kind::Movie);
    let bytes = 50 * GB + part + 600 * 1024;
    assert_eq!(
        ask(&movies, Drives(10 * GB, None)),
        Room::DoesntFit { bytes }
    );
    // Nothing to add always fits.
    assert_eq!(
        ask(&Found::default(), Drives(0, None)),
        Room::Fits { bytes: 0 }
    );
    // A number no disk has is only a large number.
    let vast = sized(u64::MAX, u64::MAX, u64::MAX);
    assert_eq!(
        ask(&vast, Drives(GB, None)),
        Room::DoesntFit { bytes: u64::MAX }
    );
}

#[test]
fn what_stays_where_it_lies_needs_hardly_any_room() {
    let temp = temp();
    let root = temp.path();
    put(root, "a.jpg", b"x");
    put(root, "b.mp4", b"x");
    let mut found = look_at(&[root]);
    for f in &mut found.files {
        f.bytes = 100 * GB;
    }
    let places = Places {
        originals: "C:\\box\\media\\originals".into(),
        cache: "D:\\cache".into(),
    };
    let ask = |drives| check_room(&found, &places, false, &drives).unwrap();
    let bytes = 750 * 1024;
    // Nothing goes on the drive with the boxes.
    for (boxes, cache) in [(2 * GB, Some(2 * GB + bytes)), (2 * GB + bytes, None)] {
        assert_eq!(ask(Drives(boxes, cache)), Room::Fits { bytes });
    }
    let photos = 150 * 1024;
    assert_eq!(
        ask(Drives(2 * GB, Some(2 * GB + bytes - 1))),
        Room::OnlyPhotosFit { bytes, photos }
    );
}

#[test]
fn asks_this_pcs_real_drives() {
    let temp = temp();
    let places = places(&temp);
    let room = Pc.room(&places.originals).unwrap();
    assert!(room.free > 0);
    assert_eq!(room.drive, Pc.room(temp.path()).unwrap().drive);
}
