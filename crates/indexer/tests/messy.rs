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
    // And movies the helper has to open: an iPhone's, a tape that says when, a camcorder's that doesn't.
    let iphone = movie("hvc1", 30, Some("2021-05-01T17:00:00Z"), 100);
    f.add(
        "iphone.mov",
        iphone,
        (1920, 1080),
        "2021-05-01T12:00:00.000-05:00",
        Exif,
        "mov",
    );
    f.want.last_mut().unwrap().seconds = Some(30.0);
    f.add(
        "tapes/Tape 3.AVI",
        b"old movie|3600.5|1998-12-25 18:30:00".to_vec(),
        (1920, 1080),
        "1998-12-25T18:30:00.000-06:00",
        Exif,
        "avi",
    );
    f.want.last_mut().unwrap().seconds = Some(3600.5);
    f.add(
        "AVCHD/BDMV/STREAM/00001.MTS",
        b"old movie|12.0004".to_vec(),
        (1920, 1080),
        COPIED,
        FileDate,
        "mts",
    );
    f.want.last_mut().unwrap().seconds = Some(12.0);

    let want = f.want;
    // The same photo again, in another folder and under another name.
    put(&root, "zz copies/winter again.jpg", &want[8].bytes);
    put(
        &root,
        "zz copies/Copy of beach.mp4",
        &want[want.len() - 5].bytes,
    );
    // Not photos at all, or not whole ones.
    put(&root, "empty.jpg", b"");
    put(&root, "words.jpg", b"This was never a photo.");
    let whole = jpeg(&small(40), None);
    put(&root, "cut off.jpg", &whole[..whole.len() / 2]);
    let whole = as_kind(41, ImageFormat::Png);
    put(&root, "cut off.png", &whole[..whole.len() / 2]);
    // For later: an iPhone's photos, and a camera's own kind.
    put(&root, "IMG_0001.HEIC", b"later");
    put(&root, "IMG_0002.dng", b"later");
    put(&root, "broken.mp4", b"not a movie either");
    put(&root, "program.ts", b"let mom = 'not a movie';");
    // None of our business.
    for other in ["letter.docx", "song.mp3", "Thumbs.db", "no ending"] {
        put(&root, other, b"something else");
    }

    let before = snapshot(&root);
    let found = look(std::slice::from_ref(&root), &Pc, &Stop::default());
    let later = [("IMG_0001", Why::Later), ("IMG_0002", Why::OtherKind)];
    assert_eq!(common::named(&found.not_opened), later);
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
        ("empty.jpg", Why::WontOpen),
        ("words.jpg", Why::WontOpen),
        ("cut off.jpg", Why::Damaged),
        ("cut off.png", Why::Damaged),
        ("broken.mp4", Why::WontOpen),
        ("program.ts", Why::WontOpen),
    ];
    assert_eq!(away, expected.map(|(n, w)| (n.to_string(), w)).into());
    // The same by name, in the order they lie there, and after them those nobody could have opened.
    let tried = result.turned_away.iter();
    let tried = tried.map(|a| (a.path.file_stem().unwrap().to_str().unwrap(), a.why));
    let all: Vec<_> = tried.chain(later).collect();
    assert_eq!(common::named(&result.not_opened), all);
    let from: HashSet<_> = result
        .not_opened
        .iter()
        .map(|n| n.folder.as_deref())
        .collect();
    assert_eq!(from, HashSet::from([Some("From the old PC")]));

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
        let whole = if copies_in() { &copied } else { &want.path };
        assert!(fs::read(whole).unwrap() == want.bytes, "{name}");
        let lies = result.lies.iter().find(|l| l.asset() == asset.id).unwrap();
        assert_eq!(lies.hash, hash);
        assert_eq!(lies.bytes, want.bytes.len() as u64);
        // The folder may be written in another way.
        let path = fs::canonicalize(&lies.pieces[0].path).unwrap();
        assert_eq!(path, fs::canonicalize(&want.path).unwrap());
        for &size in sizes_of(asset) {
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

    assert_whole(&places, &result.assets);
    // The large copies are made when they are wanted: for a scan there is a working copy, too, as large as the scan.
    let scan = by_name["Grandma 1961.tif"];
    let file = want.iter().find(|w| w.path.ends_with("Grandma 1961.tif"));
    let name = format!("{}.tif", scan.id);
    let again = |sizes| {
        let file = &file.unwrap().path;
        copies_again(file, &name, &places.cache, sizes, &Pretend, &Pc).unwrap();
        names_in(&places.cache).len()
    };
    let before = names_in(&places.cache).len();
    assert_eq!(again(Sizes::Table), before);
    assert_eq!(again(Sizes::All), before + 2);
    let large = places.cache.join(thumb_name(&scan.id, 1280));
    upright(&large, (2000, 1400), 1280, "the scan");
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

/// Old cameras, and cards that were rescued, leave out the mark at the end. Every other program shows such a
/// photo whole, so nobody would know why it isn't on the table. One whose lower part is missing is no whole photo.
#[test]
fn a_photo_without_its_end_mark_is_there_when_all_of_it_can_be_seen() {
    let temp = temp();
    let root = temp.path().join("in");
    // As in a real photo, no two spots are quite alike, down to the last corner.
    let mut photo = picture(3, 640, 480);
    for (x, y, dot) in photo.enumerate_pixels_mut() {
        let by = ((x * 37 + y * 91) % 23) as u8;
        dot.0 = dot.0.map(|c| c.saturating_sub(by));
    }
    let whole = jpeg(&photo, Some(record(None, Some("2014:09:02 08:15:00"))));
    put(&root, "1 no end.jpg", &whole[..whole.len() - 2]);
    put(&root, "2 half an end.jpg", &whole[..whole.len() - 1]);
    for (i, part) in [50, 80, 95].into_iter().enumerate() {
        let name = format!("{} cut at {part}.jpg", i + 3);
        put(&root, name, &whole[..whole.len() * part / 100]);
    }
    let before = snapshot(&root);
    let places = places(&temp);
    let result = add_all(std::slice::from_ref(&root), &places);
    let there: Vec<_> = result.assets.iter().map(|a| &*a.original_name).collect();
    assert_eq!(there, ["1 no end.jpg", "2 half an end.jpg"]);
    for asset in &result.assets {
        assert_eq!((asset.width, asset.height), (640, 480));
        let taken = asset.taken.captured_at.as_deref().unwrap();
        assert!(taken.starts_with("2014-09-02T08:15:00"), "{taken}");
    }
    let away = ["3 cut at 50", "4 cut at 80", "5 cut at 95"].map(|n| (n, Why::Damaged));
    assert_eq!(common::named(&result.not_opened), away);
    assert_whole(&places, &result.assets);
    assert_unchanged(&root, &before);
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
    assert_whole(&places, &all);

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
    assert_eq!(keys(&json), "assets came duplicates ended notOpened");
    let photo = &json["assets"][0];
    assert_eq!(
        keys(photo),
        "capturedAt contentHash dateSource height id look originalName path type width"
    );
    assert_eq!(keys(&photo["look"]), "mark sharp");
    assert_eq!(keys(&json["came"][0]), "fileYear folder folderNumber");
    assert_eq!(
        (&photo["type"], &photo["dateSource"]),
        (&"image".into(), &"file_date".into())
    );
    let movie = &json["assets"][1];
    assert_eq!(
        (&movie["type"], &movie["durationSec"]),
        (&"video".into(), &5.0.into())
    );
    assert!(movie.get("look").is_none(), "only photos are looked at");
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
    assert_whole(&places, &result.assets);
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
    for &size in sizes_of(&result.assets[0]) {
        let copy = fs::read(places.cache.join(thumb_name(&result.assets[0].id, size))).unwrap();
        let mut copy = JpegDecoder::new(std::io::Cursor::new(copy)).unwrap();
        assert_eq!(copy.icc_profile().unwrap().as_ref(), Some(&profile));
    }
}

/// A home-burned disc: its movies cut into pieces, with menus and lists of its own between them.
#[test]
fn a_disc_in_pieces_is_one_movie_for_each_recording() {
    let temp = temp();
    let disc = temp.path().join("in/Christmas 1998/VIDEO_TS");
    let first = [
        &b"old movie|90|"[..],
        b"1998-12-25 18:30:00",
        b"|more|and more",
    ];
    for (n, piece) in first.iter().enumerate() {
        put(&disc, format!("VTS_01_{}.VOB", n + 1), piece);
    }
    let second = b"old movie|20|1998-12-26 09:00:00";
    put(&disc, "VTS_02_1.VOB", second);
    for menu in [
        "VIDEO_TS.VOB",
        "VIDEO_TS.IFO",
        "VTS_01_0.VOB",
        "VTS_01_0.IFO",
        "VTS_01_0.BUP",
    ] {
        put(&disc, menu, b"a menu");
    }
    let before = snapshot(&disc);
    let found = look(&[temp.path().join("in")], &Pc, &Stop::default());
    assert_eq!((found.files.len(), found.not_opened.len()), (2, 0));
    let whole = first.concat();
    assert_eq!(found.files[0].bytes, whole.len() as u64);

    let places = places(&temp);
    let result = adding(&places, &HashSet::new()).add(&found, &Stop::default(), &|_| {});
    assert_unchanged(&disc, &before);
    let [one, two] = &result.assets[..] else {
        panic!("{result:?}");
    };
    assert_eq!(
        (one.duration_sec, two.duration_sec),
        (Some(90.0), Some(20.0))
    );
    assert!(one.path.ends_with(".vob"));
    if copies_in() {
        let copied = places.originals.join(format!("{}.vob", one.id));
        assert_eq!(fs::read(copied).unwrap(), whole);
    } else {
        assert!(!places.originals.exists());
        assert_eq!(result.lies[0].pieces.len(), 3);
    }
    let hash: String = Sha256::digest(&whole)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    assert_eq!(one.content_hash, hash);

    // The same disc again, or one copied by hand into a single file, is known.
    put(temp.path(), "in 2/whole disc.vob", &whole);
    let known = result
        .assets
        .iter()
        .map(|a| a.content_hash.clone())
        .collect();
    let again = look(
        &[temp.path().join("in"), temp.path().join("in 2")],
        &Pc,
        &Stop::default(),
    );
    let result = adding(&places, &known).add(&again, &Stop::default(), &|_| {});
    assert_eq!((result.assets.len(), result.duplicates), (0, 3));
}

/// The small copies of a movie can be made again, like a photo's.
#[test]
fn a_movies_small_copies_are_made_again() {
    let temp = temp();
    let places = places(&temp);
    let again =
        |file: PathBuf, name| copies_again(&file, name, &places.cache, Sizes::Table, &Pretend, &Pc);
    let movie = put(temp.path(), "Swimming.AVI", b"old movie|5");
    again(movie, "a1.avi").unwrap();
    for size in THUMB_SIZES {
        assert!(places.cache.join(thumb_name("a1", size)).is_file());
    }
    let torn = put(temp.path(), "Torn.AVI", b"torn");
    assert!(again(torn, "a2.avi").is_err());
}

#[test]
fn all_of_it_when_they_are_copied_in() {
    copying_in(&[
        a_messy_folder_lands_on_the_table,
        it_comes_out_the_same_however_the_work_is_shared,
        a_photo_without_its_end_mark_is_there_when_all_of_it_can_be_seen,
        what_the_box_has_is_not_added_again,
        every_kind_of_scan_and_picture_opens,
        a_disc_in_pieces_is_one_movie_for_each_recording,
    ]);
}
