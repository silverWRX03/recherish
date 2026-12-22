//! What is seen in a photo while it is added, and where it came from.

#![allow(clippy::cast_possible_truncation)] // Small numbers, all of them.

use std::io::{Cursor, Write};
use std::path::Path;

use common::*;
use image::imageops::{FilterType, blur, resize};
use image::{ImageFormat, Rgb, RgbImage};
use recherish_indexer::*;

mod common;

/// Boxes of all colors thrown on a table: plenty to see, all of it sharp. Each `seed` throws them another way.
fn scene(seed: u32, width: u32, height: u32) -> RgbImage {
    let mut s = seed;
    let mut next = |below: u32| {
        s = s.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        (s >> 16) % below
    };
    let mut out = RgbImage::from_pixel(width, height, Rgb([128; 3]));
    for _ in 0..160 {
        let (x, y) = (next(width), next(height));
        let (w, h) = (6 + next(width / 2), 6 + next(height / 2));
        let color = Rgb([next(256) as u8, next(256) as u8, next(256) as u8]);
        for y in y..(y + h).min(height) {
            for x in x..(x + w).min(width) {
                out.put_pixel(x, y, color);
            }
        }
    }
    out
}

/// What was seen in each file of a folder, by its name.
fn seen(root: &Path, temp: &tempfile::TempDir) -> impl Fn(&str) -> Look + use<> {
    let result = add_all(&[root.to_path_buf()], &places(temp));
    let assets = result.assets;
    move |name| {
        let asset = assets.iter().find(|a| a.original_name == name);
        let look = asset.unwrap_or_else(|| panic!("{name} wasn't added"));
        look.look.clone().unwrap()
    }
}

fn apart(a: &Look, b: &Look) -> u32 {
    let bits = |look: &Look| u64::from_str_radix(look.mark.as_deref().unwrap(), 16).unwrap();
    (bits(a) ^ bits(b)).count_ones()
}

#[test]
fn the_same_picture_is_the_same_however_it_was_saved() {
    let temp = temp();
    let root = temp.path().join("in");
    let scene = scene(3, 1600, 1200);
    put(&root, "first.jpg", &jpeg(&scene, None));
    // A camera held another way stores it lying down, and says so.
    for tag in 2..=8 {
        let lying = jpeg(&stored(&scene, tag), Some(record(Some(tag), None)));
        put(&root, format!("held {tag}.jpg"), &lying);
    }
    put(&root, "saved.png", &saved(scene.clone(), ImageFormat::Png));
    put(&root, "saved.tif", &saved(scene.clone(), ImageFormat::Tiff));
    let small = resize(&scene, 800, 600, FilterType::Triangle);
    put(&root, "sent.jpg", &jpeg(&small, None));
    put(
        &root,
        "another.jpg",
        &jpeg(&self::scene(4, 1600, 1200), None),
    );

    let seen = seen(&root, &temp);
    let first = seen("first.jpg");
    let held = (2..=8).map(|tag| format!("held {tag}.jpg"));
    let copies = ["saved.png", "saved.tif", "sent.jpg"].map(String::from);
    for name in held.chain(copies) {
        let far = apart(&first, &seen(&name));
        assert!(far <= 3, "{name} is {far} away");
    }
    let far = apart(&first, &seen("another.jpg"));
    assert!(far > 10, "another picture is only {far} away");
    // Turning it doesn't make it any sharper.
    for tag in 2..=8 {
        let sharp = f64::from(seen(&format!("held {tag}.jpg")).sharp);
        let of = f64::from(first.sharp);
        assert!((sharp / of - 1.0).abs() < 0.05, "{tag}: {sharp} and {of}");
    }
}

#[test]
fn the_sharp_one_of_a_burst_is_known() {
    let temp = temp();
    let root = temp.path().join("in");
    let scene = scene(5, 1600, 1200);
    for (i, soft) in [3.0, 1.5, 0.0, 2.2, 6.0].into_iter().enumerate() {
        let shot = if soft > 0.0 {
            blur(&scene, soft)
        } else {
            scene.clone()
        };
        put(&root, format!("{i}.jpg"), &jpeg(&shot, None));
    }
    let seen = seen(&root, &temp);
    let sharp = [2, 1, 3, 0, 4].map(|i| seen(&format!("{i}.jpg")).sharp);
    assert!(sharp.is_sorted_by(|a, b| a > b), "{sharp:?}");
}

#[test]
fn a_picture_of_a_screen_is_known() {
    let temp = temp();
    let root = temp.path().join("in");
    let phone = scene(1, 1170, 2532);
    let of_phone = |seed| self::scene(seed, 1170, 2532);
    let camera = |tag| Some(record_by("iPhone 13", tag, Some("2024:01:15 10:20:30")));
    put(&root, "IMG_0001.PNG", &saved(phone, ImageFormat::Png));
    put(&root, "IMG_0002.JPG", &jpeg(&of_phone(2), None));
    put(&root, "IMG_0003.JPG", &jpeg(&of_phone(3), camera(Some(1))));
    put(&root, "IMG_0004.JPG", &jpeg(&scene(4, 1600, 1200), None));
    put(
        &root,
        "Screenshot_5.png",
        &saved(scene(5, 300, 200), ImageFormat::Png),
    );
    // These two are opened by the helper, so nobody knows what camera they are from.
    put(&root, "IMG_0006.avif", b"\0\0\0\x18ftypavif 6");
    put(&root, "Screenshot_7.avif", b"\0\0\0\x18ftypavif 7");
    let seen = seen(&root, &temp);
    for (name, is) in [
        ("IMG_0001.PNG", true),
        ("IMG_0002.JPG", true),
        ("IMG_0003.JPG", false),
        ("IMG_0004.JPG", false),
        ("Screenshot_5.png", true),
        ("IMG_0006.avif", false),
        ("Screenshot_7.avif", true),
    ] {
        assert_eq!(seen(name).screenshot, is, "{name}");
    }
}

#[test]
fn a_snowy_field_has_no_mark() {
    let temp = temp();
    let root = temp.path().join("in");
    let snow = RgbImage::from_fn(
        900,
        600,
        |x, y| Rgb([236 + ((x * 7 + y * 13) % 3) as u8; 3]),
    );
    put(&root, "snow.jpg", &jpeg(&snow, None));
    let look = seen(&root, &temp)("snow.jpg");
    assert_eq!((look.mark, look.screenshot), (None, false));
}

#[test]
fn a_scan_is_dated_as_a_file_is() {
    let temp = temp();
    let root = temp.path().join("in");
    let by = |model, seed| {
        let record = record_by(model, None, Some("2017:03:05 20:10:00"));
        jpeg(&picture(seed, 90, 60), Some(record))
    };
    put(&root, "a.jpg", &by("HP Scanjet G4050", 1));
    put(&root, "b.jpg", &by("Canon EOS 5D", 2));
    put(
        &root,
        "19850612_grandma.jpg",
        &by("EPSON Perfection V600", 3),
    );
    let result = add_all(&[root], &places(&temp));
    let got = |name: &str| {
        let at = result
            .assets
            .iter()
            .position(|a| a.original_name == name)
            .unwrap();
        let taken = &result.assets[at].taken;
        let day = taken.captured_at.as_ref().unwrap()[..10].to_owned();
        (taken.date_source, day, result.came[at].file_year)
    };
    // The year of the scan, and for the others the year in which the file was made (2019 in Chicago).
    let is = |source, day: &str, year| (source, day.to_owned(), Some(year));
    assert_eq!(got("a.jpg"), is(DateSource::FileDate, "2017-03-05", 2017));
    assert_eq!(got("b.jpg"), is(DateSource::Exif, "2017-03-05", 2019));
    let grandma = got("19850612_grandma.jpg");
    assert_eq!(grandma, is(DateSource::Filename, "1985-06-12", 2019));
}

#[test]
fn says_which_folder_each_was_in_and_never_keeps_it() {
    let temp = temp();
    let root = temp.path().join("Old photos");
    let photo = |seed| jpeg(&picture(seed, 90, 60), None);
    put(&root, "1.jpg", &photo(1));
    put(&root, "Grandma/The lake/2.jpg", &photo(2));
    let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let how = zip::write::SimpleFileOptions::default();
    for (name, seed) in [("3.jpg", 3), ("Takeout/Summer 1994/4.jpg", 4)] {
        zip.start_file(name, how).unwrap();
        zip.write_all(&photo(seed)).unwrap();
    }
    put(
        &root,
        "From June.v2.ZIP",
        &zip.finish().unwrap().into_inner(),
    );

    let result = add_all(&[root], &places(&temp));
    assert_eq!(result.came.len(), result.assets.len());
    let names = result.assets.iter().map(|a| a.original_name.as_str());
    let folders = result.came.iter().map(|c| c.folder.as_deref().unwrap());
    let mut both: Vec<_> = names.zip(folders).collect();
    both.sort_unstable();
    let want = [
        ("1.jpg", "Old photos"),
        ("2.jpg", "The lake"),
        ("3.jpg", "From June.v2"),
        ("4.jpg", "Summer 1994"),
    ];
    assert_eq!(both, want);
    // Two folders of the same name are still two.
    let scans = temp.path().join("scans");
    for (name, seed) in [
        ("Mom/Scans/5.jpg", 5),
        ("Dad/Scans/6.jpg", 6),
        ("Mom/Scans/7.jpg", 7),
    ] {
        put(&scans, name, &photo(seed));
    }
    let other = tempfile::TempDir::new_in(temp.path()).unwrap();
    let of_scans = add_all(&[scans], &places(&other));
    let number = |name: &str| {
        let at = of_scans.assets.iter().position(|a| a.original_name == name);
        of_scans.came[at.unwrap()].folder_number
    };
    assert_eq!(number("5.jpg"), number("7.jpg"));
    assert_ne!(number("5.jpg"), number("6.jpg"));
    // Neither what is kept nor what might be printed gives a folder's name away.
    let kept = serde_json::to_string(&result.assets).unwrap() + &format!("{result:?}");
    for (_, folder) in want {
        assert!(!kept.contains(folder), "{folder}");
    }
}
