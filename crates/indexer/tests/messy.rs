//! A messy folder, as a family has it: every date, id, count and way up is checked, and the folder is
//! the same afterwards.

mod common;

use std::collections::{HashMap, HashSet};
use std::ffi::OsString;
use std::fs;
use std::os::windows::ffi::OsStringExt;
use std::path::{Path, PathBuf};

use common::*;
use image::{DynamicImage, ImageFormat};
use recherish_indexer::*;
use sha2::{Digest, Sha256};

/// What should become of a photo or movie: its size, its date, and where the date came from.
struct Want {
    path: PathBuf,
    bytes: Vec<u8>,
    size: (u32, u32),
    date: &'static str,
    source: DateSource,
    ending: &'static str,
    seconds: Option<f64>,
}

const COPIED: &str = "2019-12-31T18:00:00.000-06:00";

struct Folder<'a> {
    root: &'a Path,
    want: Vec<Want>,
}

impl Folder<'_> {
    fn add(
        &mut self,
        name: impl AsRef<Path>,
        bytes: Vec<u8>,
        size: (u32, u32),
        date: &'static str,
        source: DateSource,
        ending: &'static str,
    ) {
        self.want.push(Want {
            path: put(self.root, name, &bytes),
            bytes,
            size,
            date,
            source,
            ending,
            seconds: None,
        });
    }
}

#[test]
fn a_messy_folder_lands_on_the_table() {
    use DateSource::{Exif, FileDate, Filename};
    let temp = temp();
    let root = temp.path().join("From the old PC");
    fs::create_dir_all(&root).unwrap();
    let mut f = Folder {
        root: &root,
        want: Vec::new(),
    };

    // Every way of holding a camera, each with a date in summer or winter time.
    for tag in 1..=8u16 {
        let photo = stored(&picture(tag.into(), 1500, 1000), tag);
        let bytes = jpeg(&photo, Some(record(Some(tag), Some("2014:09:02 08:15:00"))));
        let name = format!("held/way {tag}.JPG");
        f.add(
            name,
            bytes,
            (1500, 1000),
            "2014-09-02T08:15:00.000-05:00",
            Exif,
            "jpg",
        );
    }
    let small = |seed| picture(seed, 300, 200);
    let plain = |seed| jpeg(&small(seed), None);
    let winter = jpeg(&small(20), Some(record(None, Some("2003:01:15 23:30:00"))));
    f.add(
        "winter.jpeg",
        winter,
        (300, 200),
        "2003-01-15T23:30:00.000-06:00",
        Exif,
        "jpeg",
    );

    // The camera's word comes before the name's; a clock never set says nothing.
    let named = jpeg(&small(21), Some(record(None, Some("2010:06:01 12:00:00"))));
    f.add(
        "IMG_20140902_081500.jpg",
        named,
        (300, 200),
        "2010-06-01T12:00:00.000-05:00",
        Exif,
        "jpg",
    );
    let unset = jpeg(&small(22), Some(record(None, Some("0000:00:00 00:00:00"))));
    f.add(
        "IMG_20140902_081501.jpg",
        unset,
        (300, 200),
        "2014-09-02T08:15:01.000-05:00",
        Filename,
        "jpg",
    );
    f.add(
        "IMG-20160229-WA0003.jpg",
        plain(23),
        (300, 200),
        "2016-02-29T12:00:00.000-06:00",
        Filename,
        "jpg",
    );

    // Names from all over, folders inside folders, and paths longer than Windows used to allow.
    f.add(
        "Été/Größe 🎂🎈.jpg",
        plain(24),
        (300, 200),
        COPIED,
        FileDate,
        "jpg",
    );
    f.add(
        "日本/家族.JPEG",
        plain(25),
        (300, 200),
        COPIED,
        FileDate,
        "jpeg",
    );
    f.add(
        "a  b..c - (1) [2] 100%.jpg",
        plain(26),
        (300, 200),
        COPIED,
        FileDate,
        "jpg",
    );
    let deep: PathBuf = (0..8)
        .map(|i| format!("{i}{}", " folder".repeat(6)))
        .collect();
    let deep = deep.join("deep down.jpg");
    assert!(root.join(&deep).as_os_str().len() > 400);
    f.add(deep, plain(27), (300, 200), COPIED, FileDate, "jpg");
    // Half a letter: Windows allows it, and nothing else can write it.
    let half = OsString::from_wide(&[0x61, 0xd83c, 0x2e, 0x6a, 0x70, 0x67]);
    f.add(half, plain(28), (300, 200), COPIED, FileDate, "jpg");

    // Other kinds of photo, one of them under a wrong name.
    let as_kind = |seed, kind| saved(small(seed), kind);
    f.add(
        "2019-05-06.png",
        as_kind(30, ImageFormat::Png),
        (300, 200),
        "2019-05-06T12:00:00.000-05:00",
        Filename,
        "png",
    );
    f.add(
        "wave.gif",
        as_kind(31, ImageFormat::Gif),
        (300, 200),
        COPIED,
        FileDate,
        "gif",
    );
    f.add(
        "paint.bmp",
        as_kind(32, ImageFormat::Bmp),
        (300, 200),
        COPIED,
        FileDate,
        "bmp",
    );
    f.add(
        "web.webp",
        as_kind(33, ImageFormat::WebP),
        (300, 200),
        COPIED,
        FileDate,
        "webp",
    );
    f.add(
        "really a png.jpg",
        as_kind(34, ImageFormat::Png),
        (300, 200),
        COPIED,
        FileDate,
        "jpg",
    );
    f.add(
        "from a web page.jfif",
        plain(35),
        (300, 200),
        COPIED,
        FileDate,
        "jpg",
    );
    let scan = saved(picture(36, 2000, 1400), ImageFormat::Tiff);
    f.add(
        "scans/Grandma 1961.tif",
        scan,
        (2000, 1400),
        COPIED,
        FileDate,
        "tif",
    );

    // Home movies that play as they are.
    let beach = movie("avc1", 42, Some("2012-07-04T20:00:00Z"), 5000);
    f.add(
        "beach.MP4",
        beach,
        (1920, 1080),
        "2012-07-04T15:00:00.000-05:00",
        Exif,
        "mp4",
    );
    f.want.last_mut().unwrap().seconds = Some(42.0);
    let unset = movie("avc1", 7, None, 5000);
    f.add(
        "VID_20130704_101500.mov",
        unset,
        (1920, 1080),
        "2013-07-04T10:15:00.000-05:00",
        Filename,
        "mov",
    );
    f.want.last_mut().unwrap().seconds = Some(7.0);

    let want = f.want;
    // The same photo again, in another folder and under another name.
    put(&root, "zz copies/winter again.jpg", &want[8].bytes);
    put(
        &root,
        "zz copies/Copy of beach.mp4",
        &want[want.len() - 2].bytes,
    );
    // Not photos at all, or not whole ones.
    put(&root, "empty.jpg", b"");
    put(&root, "words.jpg", b"This was never a photo.");
    let whole = jpeg(&small(40), None);
    put(&root, "cut off.jpg", &whole[..whole.len() / 2]);
    let whole = as_kind(41, ImageFormat::Png);
    put(&root, "cut off.png", &whole[..whole.len() / 2]);
    // For later: an iPhone's photos and movies, and a camcorder's.
    put(&root, "IMG_0001.HEIC", b"later");
    put(&root, "IMG_0002.dng", b"later");
    put(&root, "00001.MTS", b"later");
    put(&root, "iphone.mov", &movie("hvc1", 30, None, 100));
    put(&root, "broken.mp4", b"not a movie either");
    // None of our business.
    for other in ["letter.docx", "song.mp3", "Thumbs.db", "no ending"] {
        put(&root, other, b"something else");
    }

    let before = snapshot(&root);
    let found = look(std::slice::from_ref(&root), &Pc, &Stop::default());
    assert_eq!((found.not_yet, found.movies_not_yet), (2, 1));
    assert_eq!(found.closed_folders, 0);
    assert_eq!(found.in_cloud(), InCloud::default());
    let places = places(&temp);
    let told = Told::default();
    let known = HashSet::new();
    let result = adding(&places, &known).add(&found, &Stop::default(), &|p| told.hear(p));
    assert_unchanged(&root, &before);

    assert_eq!(result.ended, Ended::Finished);
    assert_eq!(result.duplicates, 2);
    let away: HashMap<String, Why> = result
        .turned_away
        .iter()
        .map(|a| (a.path.file_name().unwrap().to_string_lossy().into(), a.why))
        .collect();
    let expected = [
        ("empty.jpg", Why::NotYet),
        ("words.jpg", Why::NotYet),
        ("cut off.jpg", Why::Damaged),
        ("cut off.png", Why::Damaged),
        ("iphone.mov", Why::NotYet),
        ("broken.mp4", Why::Damaged),
    ];
    assert_eq!(away, expected.map(|(n, w)| (n.to_string(), w)).into());
    assert_eq!((result.not_yet, result.movies_not_yet), (2 + 4, 1 + 2));

    let by_name: HashMap<&str, &Asset> = result
        .assets
        .iter()
        .map(|a| (a.original_name.as_str(), a))
        .collect();
    assert_eq!(by_name.len(), want.len());
    for want in &want {
        let name = want.path.file_name().unwrap().to_string_lossy();
        let asset = by_name[&*name];
        let hash: String = Sha256::digest(&want.bytes)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect();
        assert_eq!(asset.content_hash, hash, "{name}");
        assert_eq!(asset.id, format!("a{}", &hash[..20]));
        assert_eq!(
            asset.path,
            format!("media/originals/{}.{}", asset.id, want.ending)
        );
        assert_eq!((asset.width, asset.height), want.size, "{name}");
        assert_eq!(
            asset.taken.captured_at.as_deref(),
            Some(want.date),
            "{name}"
        );
        assert_eq!(asset.taken.date_source, want.source, "{name}");
        assert_eq!(asset.duration_sec, want.seconds, "{name}");
        let copied = places
            .originals
            .join(format!("{}.{}", asset.id, want.ending));
        assert!(fs::read(copied).unwrap() == want.bytes, "{name}");
        for size in THUMB_SIZES {
            upright(
                &places.cache.join(thumb_name(&asset.id, size)),
                want.size,
                size,
                &name,
            );
        }
    }
    let mut ids: Vec<String> = result.assets.iter().map(|a| a.id.clone()).collect();
    ids.sort();
    assert_eq!(told.sorted(), ids);

    // One scan, with one working copy, as large as the scan.
    assert_whole(&places, &result.assets, 1);
    let scan = by_name["Grandma 1961.tif"];
    upright(
        &places.cache.join(working_name(&scan.id)),
        (2000, 1400),
        2000,
        "the scan",
    );
}

/// A copy is the size it should be and the right way up, corner by corner.
fn upright(path: &Path, whole: (u32, u32), long_edge: u32, name: &str) {
    let copy = image::open(path).unwrap().into_rgb8();
    let (w, h) = copy.dimensions();
    let size = small_size(whole.0, whole.1, long_edge);
    assert_eq!((w, h), size, "{name}");
    for (x, y, want) in [
        (w / 8, h / 8, [230, 12, 12]),
        (w * 7 / 8, h / 8, [12, 230, 12]),
        (w / 8, h * 7 / 8, [12, 12, 230]),
        (w * 7 / 8, h * 7 / 8, [242, 242, 242]),
    ] {
        let got = copy.get_pixel(x, y).0;
        let near = got.iter().zip(want).all(|(g, w)| g.abs_diff(w) < 30);
        assert!(near, "{name} at {x},{y}: {got:?}, not {want:?}");
    }
}

#[test]
fn it_comes_out_the_same_however_the_work_is_shared() {
    let temp = temp();
    let root = temp.path().join("in");
    for i in 0..30 {
        // Three names for each photo; the first in order gives it its name and its date.
        let bytes = jpeg(&picture(i / 3, 400, 300), None);
        put(&root, format!("{:02} 2014-09-{:02}.jpg", i, i + 1), &bytes);
    }
    let found = look(&[root], &Pc, &Stop::default());
    let mut results = Vec::new();
    for threads in [1, 8, 8] {
        let out = tempfile::TempDir::new_in(temp.path()).unwrap();
        let (places, known) = (places(&out), HashSet::new());
        let adding = Adding {
            threads,
            // Room for hardly one at a time.
            memory: if threads == 1 { 1 << 30 } else { 800_000 },
            ..adding(&places, &known)
        };
        let result = adding.add(&found, &Stop::default(), &quiet);
        assert_eq!((result.assets.len(), result.duplicates), (10, 20));
        assert_eq!(result.assets[1].original_name, "03 2014-09-04.jpg");
        results.push(serde_json::to_string(&result).unwrap());
    }
    assert_eq!(results[0], results[1]);
    assert_eq!(results[0], results[2]);
}

#[test]
fn what_the_box_has_is_not_added_again() {
    let temp = temp();
    let root = temp.path().join("in");
    for i in 0..4 {
        put(&root, format!("{i}.jpg"), &jpeg(&picture(i, 90, 60), None));
    }
    let places = places(&temp);
    let first = add_all(&[root.join("0.jpg"), root.join("2.jpg")], &places);
    assert_eq!(first.assets.len(), 2);
    let known: HashSet<String> = first
        .assets
        .iter()
        .map(|a| a.content_hash.clone())
        .collect();
    let found = look(&[root], &Pc, &Stop::default());
    let again = adding(&places, &known).add(&found, &Stop::default(), &quiet);
    assert_eq!((again.assets.len(), again.duplicates), (2, 2));
    let all = [first.assets, again.assets].concat();
    assert_whole(&places, &all, 0);

    // The whole folder dropped again: nothing is written, so it can't fill the disk either.
    let known: HashSet<String> = all.iter().map(|a| a.content_hash.clone()).collect();
    let full = Filling {
        left: 0.into(),
        error: std::io::ErrorKind::StorageFull,
    };
    let adding = Adding {
        disk: &full,
        ..adding(&places, &known)
    };
    let third = adding.add(&found, &Stop::default(), &quiet);
    assert_eq!((third.ended, third.duplicates), (Ended::Finished, 4));
}

#[test]
fn an_asset_is_written_as_the_schema_has_it() {
    let temp = temp();
    let root = temp.path().join("in");
    put(&root, "a.jpg", &jpeg(&picture(1, 90, 60), None));
    put(&root, "b.mp4", &movie("avc1", 5, None, 10));
    let result = add_all(&[root], &places(&temp));
    let json = serde_json::to_value(&result).unwrap();
    let keys = |v: &serde_json::Value| {
        let mut keys: Vec<String> = v.as_object().unwrap().keys().cloned().collect();
        keys.sort();
        keys.join(" ")
    };
    assert_eq!(keys(&json), "assets duplicates ended moviesNotYet notYet");
    let photo = &json["assets"][0];
    assert_eq!(
        keys(photo),
        "capturedAt contentHash dateSource height id originalName path type width"
    );
    assert_eq!(
        (&photo["type"], &photo["dateSource"]),
        (&"image".into(), &"file_date".into())
    );
    let movie = &json["assets"][1];
    assert_eq!(
        (&movie["type"], &movie["durationSec"]),
        (&"video".into(), &5.0.into())
    );
}

#[test]
fn every_kind_of_scan_and_picture_opens() {
    let temp = temp();
    let root = temp.path().join("in");
    let photo = DynamicImage::ImageRgb8(picture(1, 200, 100));
    let kinds = [
        (
            "gray.jpg",
            DynamicImage::ImageLuma8(photo.to_luma8()),
            ImageFormat::Jpeg,
        ),
        (
            "gray.tif",
            DynamicImage::ImageLuma8(photo.to_luma8()),
            ImageFormat::Tiff,
        ),
        (
            "deep.tif",
            DynamicImage::ImageRgb16(photo.to_rgb16()),
            ImageFormat::Tiff,
        ),
        (
            "deep gray.tiff",
            DynamicImage::ImageLuma16(photo.to_luma16()),
            ImageFormat::Tiff,
        ),
        (
            "deep.png",
            DynamicImage::ImageRgba16(photo.to_rgba16()),
            ImageFormat::Png,
        ),
        (
            "clear.png",
            DynamicImage::ImageLumaA8(photo.to_luma_alpha8()),
            ImageFormat::Png,
        ),
        (
            "clear.webp",
            DynamicImage::ImageRgba8(photo.to_rgba8()),
            ImageFormat::WebP,
        ),
    ];
    let count = kinds.len();
    for (name, image, kind) in kinds {
        put(&root, name, &saved(image, kind));
    }
    // One this crate can't open, and the helper can. The app shows AVIF as it is.
    put(&root, "new.avif", b"\0\0\0\x1cftypavif\0\0\0\0avifmif1miaf");
    let places = places(&temp);
    let result = add_all(&[root], &places);
    assert_eq!(result.turned_away, []);
    assert_eq!(result.assets.len(), count + 1);
    assert_whole(&places, &result.assets, 3);
}

/// Colors are kept: a photo from an iPhone carries its own profile, and so do its small copies.
#[test]
fn a_photos_color_profile_goes_with_its_copies() {
    use image::{ImageDecoder, ImageEncoder, codecs::jpeg::*};
    let temp = temp();
    let root = temp.path().join("in");
    let profile = moxcms::ColorProfile::new_display_p3().encode().unwrap();
    let mut bytes = Vec::new();
    let mut encoder = JpegEncoder::new_with_quality(&mut bytes, 90);
    encoder.set_icc_profile(profile.clone()).unwrap();
    encoder.encode_image(&picture(1, 600, 400)).unwrap();
    put(&root, "p3.jpg", &bytes);
    let places = places(&temp);
    let result = add_all(&[root], &places);
    for size in THUMB_SIZES {
        let copy = fs::read(places.cache.join(thumb_name(&result.assets[0].id, size))).unwrap();
        let mut copy = JpegDecoder::new(std::io::Cursor::new(copy)).unwrap();
        assert_eq!(copy.icc_profile().unwrap().as_ref(), Some(&profile));
    }
}
