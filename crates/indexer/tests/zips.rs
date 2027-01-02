//! Downloads from Google Photos and iCloud.com, dropped as they come: zipped (G2).

use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::io::{Cursor, Write};
use std::path::{Path, PathBuf};

use common::*;
use recherish_indexer::*;
use zip::CompressionMethod::{Deflated, Stored};
use zip::write::{SimpleFileOptions, ZipWriter};

mod common;

/// A zip with these files in it, by their paths, every other one squeezed.
fn zip(files: &[(&str, Vec<u8>)]) -> Vec<u8> {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    for (i, (path, bytes)) in files.iter().enumerate() {
        let how = if i % 2 == 0 { Deflated } else { Stored };
        let how = SimpleFileOptions::default()
            .compression_method(how)
            // As those who make a zip while sending it do, not knowing how long a file will be.
            .large_file(i % 3 == 0);
        zip.start_file(*path, how).unwrap();
        zip.write_all(bytes).unwrap();
    }
    zip.finish().unwrap().into_inner()
}

fn put(folder: &Path, name: &str, bytes: &[u8]) -> PathBuf {
    let path = folder.join(name);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(&path, bytes).unwrap();
    path
}

fn photo(seed: u32, taken: Option<&str>) -> Vec<u8> {
    let camera = taken.map(|t| record(None, Some(t)));
    jpeg(&picture(seed, 400, 300), camera)
}

/// What Google writes beside a photo: when it was taken and uploaded, in seconds since 1970.
fn note(taken: i64, uploaded: i64, more: &str) -> Vec<u8> {
    format!(
        r#"{{"title": "a", "description": "", "imageViews": "3",
            "creationTime": {{"timestamp": "{uploaded}", "formatted": "May 5, 2020, 12:00:00 PM UTC"}},
            "photoTakenTime": {{"timestamp": "{taken}", "formatted": "x"}},
            "geoData": {{"latitude": 0.0, "longitude": 0.0}}{more}}}"#
    )
    .into_bytes()
}

/// Each asset's day and where that came from, by its name.
fn days(result: &ImportResult) -> BTreeMap<&str, (DateSource, &str)> {
    let day = |a: &'_ Asset| -> usize { a.taken.captured_at.as_ref().map_or(0, |_| 10) };
    let assets = result.assets.iter();
    assets
        .map(|a| {
            let at = a.taken.captured_at.as_deref().unwrap_or_default();
            (
                a.original_name.as_str(),
                (a.taken.date_source, &at[..day(a)]),
            )
        })
        .collect()
}

/// Nothing in the box but whole photos and movies, and nothing at all when they stay in the zip.
fn kept_whole(places: &Places, files: &[&Vec<u8>]) {
    if !copies_in() {
        assert!(!places.originals.exists());
        return;
    }
    let mut kept: Vec<Vec<u8>> = fs::read_dir(&places.originals)
        .unwrap()
        .map(|e| fs::read(e.unwrap().path()).unwrap())
        .collect();
    let mut want: Vec<Vec<u8>> = files.iter().map(|&f| f.clone()).collect();
    kept.sort();
    want.sort();
    assert!(kept == want, "{} of {}", kept.len(), want.len());
}

#[test]
fn a_google_photos_download_in_two_parts() {
    let temp = temp();
    let places = places(&temp);
    let camera = photo(1, Some("2015:06:14 10:00:00"));
    let scan = photo(2, Some("2019:11:03 09:00:00"));
    let old = photo(3, None);
    let unknown = photo(4, None);
    let gone = photo(5, Some("2015:06:15 10:00:00"));
    let film = movie("avc1", 12, Some("2015-06-14T16:00:00Z"), 3);
    let uploaded = 1_588_680_000; // 5 May 2020
    let year = |name: &str| format!("Takeout/Google Photos/Photos from 2015/{name}");
    let trash = |name: &str| format!("Takeout/Google Photos/Trash/{name}");
    let album = |name: &str| format!("Takeout/Google Photos/Emma/{name}");

    let first = zip(&[
        ("Takeout/archive_browser.html", b"<html>".to_vec()),
        (&year("IMG_1.jpg"), camera.clone()),
        (&year("Scan35.jpg"), scan.clone()),
        (&year("grandma.jpg"), old.clone()),
        (&year("cat.jpg"), unknown.clone()),
        (&year("MVI_1.MP4"), film.clone()),
        (&trash("blurry.jpg"), gone.clone()),
    ]);
    // Every note is in the second, and the album has the same photo again.
    let second = zip(&[
        (
            &year("IMG_1.jpg.supplemental-metadata.json"),
            note(1_434_276_000, uploaded, ""),
        ),
        // The family put these right: 14 June 1987, and 1958.
        (
            &year("Scan35.jpg.supplemental-metada.json"),
            note(550_688_400, uploaded, ""),
        ),
        (
            &year("grandma.jpg.supplemental-metadata.json"),
            note(-364_719_600, uploaded, ""),
        ),
        (
            &year("cat.jpg.supplemental-metadata.json"),
            note(1_456_851_600, uploaded, ""),
        ),
        (
            &trash("blurry.jpg.supplemental-metadata.json"),
            note(1_434_362_400, uploaded, r#", "trashed": true"#),
        ),
        (&album("metadata.json"), br#"{"title": "Emma"}"#.to_vec()),
        (&album("IMG_1.jpg"), camera.clone()),
    ]);
    let dropped = [
        put(temp.path(), "takeout-20261222T101500Z-001.zip", &first),
        put(temp.path(), "takeout-20261222T101500Z-002.zip", &second),
    ];

    let found = look(&dropped, &Pc, &Stop::default());
    assert_eq!((found.files.len(), found.not_opened.len()), (7, 0));
    let whole: u64 = found.files.iter().map(|f| f.bytes).sum();
    let sizes = [&camera, &scan, &old, &unknown, &gone, &film, &camera];
    assert_eq!(whole, sizes.iter().map(|b| b.len() as u64).sum::<u64>());

    let result = add_all(&dropped, &places);
    assert_eq!(result.ended, Ended::Finished);
    assert_eq!((result.duplicates, result.not_opened.len()), (1, 0));
    let want = BTreeMap::from([
        ("IMG_1.jpg", (DateSource::Exif, "2015-06-14")),
        ("MVI_1.MP4", (DateSource::Exif, "2015-06-14")),
        ("Scan35.jpg", (DateSource::Manual, "1987-06-14")),
        // Google may only have had the file's own date for this one.
        ("cat.jpg", (DateSource::FileDate, "2016-03-01")),
        ("grandma.jpg", (DateSource::Manual, "1958-06-11")),
    ]);
    assert_eq!(days(&result), want);
    kept_whole(&places, &[&camera, &scan, &old, &unknown, &film]);

    // Unzipped by hand, each part in a folder of its own, it is all the same.
    let unzipped = temp.path().join("unzipped");
    for (part, bytes) in [("one", &first), ("two", &second)] {
        let mut archive = zip::ZipArchive::new(Cursor::new(bytes)).unwrap();
        archive.extract(unzipped.join(part)).unwrap();
    }
    let elsewhere = common::temp();
    let again = add_all(&[unzipped], &common::places(&elsewhere));
    let dated = |r: &ImportResult| {
        let mut days: Vec<_> = days(r)
            .into_iter()
            .filter(|(_, (source, _))| *source != DateSource::FileDate)
            .map(|(name, (source, day))| (name.to_owned(), source, day.to_owned()))
            .collect();
        days.sort_by(|a, b| a.0.cmp(&b.0));
        days
    };
    assert_eq!(dated(&again), dated(&result));
    // The zips are as they were.
    assert!(fs::read(&dropped[0]).unwrap() == first && fs::read(&dropped[1]).unwrap() == second);
}

#[test]
fn an_icloud_download_with_what_a_mac_puts_in() {
    let temp = temp();
    let places = places(&temp);
    let one = photo(1, Some("2015:06:14 10:00:00"));
    let film = movie("avc1", 12, None, 3);
    let live = movie("avc1", 2, None, 3);
    let bytes = zip(&[
        ("iCloud Photos/", Vec::new()),
        ("iCloud Photos/IMG_0001.JPG", one.clone()),
        ("iCloud Photos/IMG_0001.MOV", live.clone()),
        ("iCloud Photos/IMG_0002.HEIC", b"not yet".to_vec()),
        ("iCloud Photos/IMG_0003.MOV", film.clone()),
        ("iCloud Photos/.DS_Store", b"x".to_vec()),
        ("__MACOSX/iCloud Photos/._IMG_0001.JPG", b"x".to_vec()),
        ("__MACOSX/IMG_0009.JPG", b"x".to_vec()),
        // A name that would climb out of a folder is only ever a name.
        ("./../../IMG_0004.JPG", photo(2, None)),
        ("C:\\Windows\\IMG_0005.JPG", photo(3, None)),
    ]
    .into_iter()
    .filter(|(path, _)| !path.ends_with('/'))
    .collect::<Vec<_>>());
    let dropped = put(temp.path(), "iCloud Photos.ZIP", &bytes);
    let result = add_all(std::slice::from_ref(&dropped), &places);
    assert_eq!(result.assets.len(), 5, "{result:?}");
    assert_eq!(named(&result.not_opened), [("IMG_0002", Why::Later)]);
    assert_eq!(result.live.len(), 1);
    assert_eq!(result.live[0].photo.file_name().unwrap(), "IMG_0001.JPG");
    // The zip says nothing of when, and neither do they.
    assert_eq!(days(&result)["IMG_0004.JPG"], (DateSource::Unknown, ""));
    kept_whole(
        &places,
        &[&one, &film, &live, &photo(2, None), &photo(3, None)],
    );
    let beside: Vec<_> = fs::read_dir(temp.path()).unwrap().flatten().collect();
    assert_eq!(beside.len(), 2, "nothing is unpacked beside it: {beside:?}");

    // Dropped again, nothing is written.
    let known: HashSet<String> = result
        .assets
        .iter()
        .map(|a| a.content_hash.clone())
        .collect();
    let found = look(&[dropped], &Pc, &Stop::default());
    let again = adding(&places, &known).add(&found, &Stop::default(), &quiet);
    assert_eq!((again.assets.len(), again.duplicates), (0, 5));
}

#[test]
fn a_download_that_was_cut_off_is_said_and_the_rest_go_in() {
    let temp = temp();
    let places = places(&temp);
    let whole = zip(&[("a.jpg", photo(1, None)), ("b.jpg", photo(2, None))]);
    let folder = temp.path().join("Downloads");
    put(&folder, "Photos-001.zip", &whole);
    put(&folder, "Photos-002.zip", &whole[..whole.len() / 2]);
    put(&folder, "Photos-003.zip", b"");
    // Something else that came in a zip, with a few pictures of its own.
    let program = zip(&[
        ("Setup/icon.png", photo(3, None)),
        ("Setup/setup.exe", b"MZ".to_vec()),
        ("Setup/readme.txt", b"hello".to_vec()),
    ]);
    let program = put(&folder, "Setup.zip", &program);
    let result = |dropped: PathBuf| {
        let found = look(&[dropped], &Pc, &Stop::default());
        (found.files.len(), found.not_opened)
    };
    let (files, not_opened) = result(folder.clone());
    let cut_off = [("Photos-002", Why::Zip), ("Photos-003", Why::Zip)];
    assert_eq!((files, named(&not_opened)), (2, cut_off.to_vec()));
    // Dropped itself, it is meant.
    assert_eq!(result(program), (1, vec![]));
    // The download is told of first: it may have had hundreds of photos in it.
    put(&folder, "A.HEIC", b"later");
    put(&folder, "words.jpg", b"This was never a photo.");
    let result = add_all(&[folder], &places);
    assert_eq!(result.assets.len(), 2);
    let others = [("words", Why::WontOpen), ("A", Why::Later)];
    assert_eq!(named(&result.not_opened), [cut_off, others].concat());
    let said = serde_json::to_value(&result.not_opened[2]).unwrap();
    let want = serde_json::json!({"name": "words", "folder": "Downloads", "why": "wontOpen"});
    assert_eq!(said, want);
}

#[test]
fn a_zip_in_a_zip_is_said_to_be_there() {
    let temp = temp();
    let inner = zip(&[("a.jpg", photo(1, None)), ("b.jpg", photo(2, None))]);
    let both = zip(&[
        ("c.jpg", photo(3, None)),
        ("More photos.ZIP", inner.clone()),
    ]);
    let only = zip(&[("Part 1.zip", inner.clone()), ("Part 2.zip", inner)]);
    let both = put(temp.path(), "both.zip", &both);
    let only = put(temp.path(), "only.zip", &only);
    let result = |dropped: PathBuf| {
        let found = look(&[dropped], &Pc, &Stop::default());
        (found.files.len(), found.not_opened)
    };
    // Nobody is left to think that everything came in.
    let (files, not_opened) = result(both);
    assert_eq!(files, 1);
    assert_eq!(named(&not_opened), [("More photos", Why::ZipInZip)]);
    assert_eq!(not_opened[0].folder.as_deref(), Some("both"));
    let (files, not_opened) = result(only);
    assert_eq!((files, not_opened.len()), (0, 2));
}

/// Pretends that whatever has "online" in its path is.
struct Cloud;

impl Attributes for Cloud {
    fn of(&self, path: &Path, listed: u32) -> u32 {
        let online = path.to_string_lossy().contains("online");
        listed | if online { 0x40_0000 } else { 0 }
    }
}

#[test]
fn a_zip_still_online_is_not_opened_unasked() {
    let temp = temp();
    let here = zip(&[("a.jpg", photo(1, None))]);
    let there = zip(&[("b.jpg", photo(2, None)), ("c.jpg", photo(3, None))]);
    let dropped = [
        put(temp.path(), "here.zip", &here),
        put(temp.path(), "online.zip", &there),
        put(temp.path(), "folder/online too.zip", &there),
    ];
    let dropped = [
        dropped[0].clone(),
        dropped[1].clone(),
        temp.path().join("folder"),
    ];
    // Held so that nobody else can open it: only the listing can be read.
    let alone = |path: &Path| {
        use std::os::windows::fs::OpenOptionsExt;
        fs::File::options()
            .read(true)
            .share_mode(0)
            .open(path)
            .unwrap()
    };
    let held = alone(&dropped[1]);
    let found = look(&dropped, &Cloud, &Stop::default());
    assert_eq!((found.files.len(), found.not_opened.len()), (1, 0));
    assert_eq!(
        (found.zips_online, found.zips_online_bytes),
        (1, there.len() as u64)
    );
    drop(held);

    let found = look_and_download(&dropped, &Cloud, &Stop::default());
    assert_eq!((found.files.len(), found.zips_online), (3, 0));
    // The person has said yes, and isn't asked again.
    assert_eq!(found.in_cloud(), InCloud::default());
}

/// Changes two bytes in each place a zip says something about its first file: before the file itself,
/// and in the list at the end.
fn changed(zip: &[u8], in_front: usize, in_list: usize, to: [u8; 2]) -> Vec<u8> {
    let mut zip = zip.to_vec();
    let list = zip.windows(4).position(|w| w == b"PK\x01\x02").unwrap();
    zip[in_front..in_front + 2].copy_from_slice(&to);
    zip[list + in_list..list + in_list + 2].copy_from_slice(&to);
    zip
}

#[test]
fn a_zip_that_lies_or_is_locked_costs_only_what_is_in_it() {
    let temp = temp();
    let places = places(&temp);
    let one = SimpleFileOptions::default().compression_method(Deflated);
    let single = |bytes: &[u8]| {
        let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
        zip.start_file("a.jpg", one).unwrap();
        zip.write_all(bytes).unwrap();
        zip.finish().unwrap().into_inner()
    };
    let good = photo(1, None);
    let much = vec![7; 60_000_000];
    // It says it unpacks to a few thousand bytes. Then: it needs a password. Then: a torn one.
    let lies = changed(&single(&much), 22, 24, [0x10, 0x10]);
    let lies = changed(&lies, 24, 26, [0, 0]);
    let locked = changed(&single(&good), 6, 8, [1, 0]);
    let mut torn = single(&good);
    let middle = torn.len() / 2;
    torn[middle] ^= 0x55;
    let dropped = [
        put(temp.path(), "lies.zip", &lies),
        put(temp.path(), "locked.zip", &locked),
        put(temp.path(), "torn.zip", &torn),
        put(temp.path(), "good.zip", &single(&good)),
    ];
    let result = add_all(&dropped, &places);
    assert_eq!(result.assets.len(), 1, "{result:?}");
    assert_eq!(result.not_opened.len(), 3);
    kept_whole(&places, &[&good]);
}

#[test]
fn a_box_in_a_zip_is_read_by_many_at_once() {
    let temp = temp();
    let places = places(&temp);
    let photos: Vec<Vec<u8>> = (0..60).map(|n| photo(n, None)).collect();
    let names: Vec<String> = (0..60).map(|n| format!("Emma/{n:03}.jpg")).collect();
    let files: Vec<_> = names
        .iter()
        .map(String::as_str)
        .zip(photos.clone())
        .collect();
    let dropped = put(temp.path(), "Emma.zip", &zip(&files));
    let result = add_all(&[dropped], &places);
    let got: Vec<_> = result
        .assets
        .iter()
        .map(|a| a.original_name.clone())
        .collect();
    let want: Vec<_> = (0..60).map(|n| format!("{n:03}.jpg")).collect();
    assert_eq!(got, want);
    kept_whole(&places, &photos.iter().collect::<Vec<_>>());
}

#[test]
fn all_of_it_when_they_are_copied_in() {
    copying_in(&[
        a_google_photos_download_in_two_parts,
        an_icloud_download_with_what_a_mac_puts_in,
        a_zip_that_lies_or_is_locked_costs_only_what_is_in_it,
        a_box_in_a_zip_is_read_by_many_at_once,
    ]);
}
