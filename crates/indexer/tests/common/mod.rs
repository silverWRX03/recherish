//! Stand-ins for a family's folder, made here: never real photos.
#![allow(dead_code)]
#![allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // Small numbers, all of them.

use std::cell::Cell;
use std::collections::{BTreeMap, HashSet};
use std::fs::{self, File, FileTimes};
use std::io;
use std::os::windows::fs::{FileTimesExt, MetadataExt};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};

use image::codecs::jpeg::JpegEncoder;
use image::{DynamicImage, ImageEncoder, ImageFormat, Rgb, RgbImage};
use recherish_indexer::*;
use tempfile::TempDir;

/// A folder that clears itself away. It is on the drive the build is on.
pub fn temp() -> TempDir {
    TempDir::new_in(env!("CARGO_TARGET_TMPDIR")).unwrap()
}

/// A clock in Chicago, a few days before Christmas 2026.
pub fn clock() -> Clock {
    Clock {
        zone: jiff::tz::TimeZone::get("America/Chicago").unwrap(),
        now: "2026-12-22T18:00:00Z".parse().unwrap(),
    }
}

pub fn places(temp: &TempDir) -> Places {
    let made = temp.path().join("made");
    Places {
        originals: made.join("Emma/media/originals"),
        cache: made.join("cache/box"),
    }
}

pub fn quiet(_: Progress) {}

thread_local! {
    static COPY_IN: Cell<bool> = const { Cell::new(false) };
}

/// Runs tests again with everything copied into the box too, as for photos on a stick. Otherwise they stay where
/// they lie.
pub fn copying_in(tests: &[fn()]) {
    COPY_IN.set(true);
    tests.iter().for_each(|test| test());
    COPY_IN.set(false);
}

pub fn copies_in() -> bool {
    COPY_IN.get()
}

/// What couldn't be opened: each by its name, and why.
pub fn named(not_opened: &[NotOpened]) -> Vec<(&str, Why)> {
    let named = not_opened.iter().map(|n| (n.name.as_str(), n.why));
    named.collect()
}

/// Looks and adds, as the app would, with a helper that can open movies.
pub fn add_all(dropped: &[PathBuf], places: &Places) -> ImportResult {
    let none = HashSet::new();
    let found = look(dropped, &Pc, &Stop::default());
    adding(places, &none).add(&found, &Stop::default(), &quiet)
}

pub fn adding<'a>(places: &'a Places, known: &'a HashSet<String>) -> Adding<'a> {
    Adding {
        clock: clock(),
        helper: &Pretend,
        copy_in: copies_in(),
        ..Adding::new(places, known)
    }
}

/// Red, green, blue and white corners, so it is plain which way up a copy is. `seed` makes each
/// different from the last.
pub fn picture(seed: u32, width: u32, height: u32) -> RgbImage {
    RgbImage::from_fn(width, height, |x, y| {
        let tint = ((seed * 7 + x / (5 + seed) + y / 16) % 24) as u8;
        Rgb(match (x < width / 2, y < height / 2) {
            (true, true) => [230, tint, tint],
            (false, true) => [tint, 230, tint],
            (true, false) => [tint, tint, 230],
            (false, false) => [230 + tint, 230 + tint, 230 + tint],
        })
    })
}

/// How a camera held another way stores the picture: turned by `tag` (1 to 8), it is upright again.
pub fn stored(upright: &RgbImage, tag: u16) -> RgbImage {
    let (w, h) = upright.dimensions();
    let (sw, sh) = if tag >= 5 { (h, w) } else { (w, h) };
    let mut out = RgbImage::new(sw, sh);
    for (x, y, pixel) in upright.enumerate_pixels() {
        let (sx, sy) = match tag {
            2 => (w - 1 - x, y),
            3 => (w - 1 - x, h - 1 - y),
            4 => (x, h - 1 - y),
            5 => (y, x),
            6 => (y, w - 1 - x),
            7 => (h - 1 - y, w - 1 - x),
            8 => (h - 1 - y, x),
            _ => (x, y),
        };
        out.put_pixel(sx, sy, *pixel);
    }
    out
}

/// A camera's record, with the way it was held and when.
pub fn record(tag: Option<u16>, taken: Option<&str>) -> Vec<u8> {
    record_by("", tag, taken)
}

/// The same, with the name of what made it.
pub fn record_by(model: &str, tag: Option<u16>, taken: Option<&str>) -> Vec<u8> {
    let mut b = b"II*\0\x08\0\0\0".to_vec();
    let entry = |b: &mut Vec<u8>, tag: u16, kind: u16, count: u32, value: u32| {
        b.extend(tag.to_le_bytes());
        b.extend(kind.to_le_bytes());
        b.extend(count.to_le_bytes());
        b.extend(value.to_le_bytes());
    };
    // The first list, then the camera's own with the date after it, then the name.
    let named = !model.is_empty();
    let camera = if named { 50 } else { 38 };
    let taken_at = camera + 18;
    let long = taken.map_or(0, str::len) as u32;
    b.extend((2 + u16::from(named)).to_le_bytes());
    if named {
        entry(
            &mut b,
            0x0110,
            2,
            model.len() as u32 + 1,
            taken_at + long + 1,
        );
    }
    entry(&mut b, 0x0112, 3, 1, tag.unwrap_or(1).into());
    entry(&mut b, 0x8769, 4, 1, camera);
    b.extend([0; 4]);
    b.extend(u16::from(taken.is_some()).to_le_bytes());
    if taken.is_some() {
        entry(&mut b, 0x9003, 2, long + 1, taken_at);
    } else {
        b.extend([0; 12]);
    }
    b.extend([0; 4]);
    b.extend(taken.unwrap_or_default().as_bytes());
    b.push(0);
    b.extend(model.as_bytes());
    b.push(0);
    b
}

pub fn jpeg(image: &RgbImage, record: Option<Vec<u8>>) -> Vec<u8> {
    let mut out = Vec::new();
    let mut encoder = JpegEncoder::new_with_quality(&mut out, 90);
    if let Some(record) = record {
        encoder.set_exif_metadata(record).unwrap();
    }
    encoder.encode_image(image).unwrap();
    out
}

pub fn saved(image: impl Into<DynamicImage>, format: ImageFormat) -> Vec<u8> {
    let mut out = io::Cursor::new(Vec::new());
    image.into().write_to(&mut out, format).unwrap();
    out.into_inner()
}

fn boxed(kind: &str, body: &[u8]) -> Vec<u8> {
    let mut b = (8 + body.len() as u32).to_be_bytes().to_vec();
    b.extend(kind.as_bytes());
    b.extend(body);
    b
}

/// An MP4 with a description and no pictures: enough to say what it is.
pub fn movie(coding: &str, seconds: u32, filmed: Option<&str>, pictures: usize) -> Vec<u8> {
    let filmed = filmed.map_or(0, |f| {
        let at: jiff::Timestamp = f.parse().unwrap();
        (at.as_second() + 2_082_844_800) as u32
    });
    let mut mvhd = vec![0; 4];
    mvhd.extend(
        [filmed, filmed, 600, seconds * 600]
            .map(u32::to_be_bytes)
            .concat(),
    );
    mvhd.extend([0; 80]);
    let hdlr = [&[0; 8][..], b"vide", &[0; 13]].concat();
    let stsd = [&[0, 0, 0, 0, 0, 0, 0, 1][..], &boxed(coding, &[0; 70])].concat();
    let minf = boxed("minf", &boxed("stbl", &boxed("stsd", &stsd)));
    let mdia = boxed("mdia", &[boxed("hdlr", &hdlr), minf].concat());
    let moov = [boxed("mvhd", &mvhd), boxed("trak", &mdia)].concat();
    [
        boxed("ftyp", b"isom\0\0\0\0isom"),
        boxed("mdat", &vec![7; pictures]),
        boxed("moov", &moov),
    ]
    .concat()
}

/// A helper that shows a still for any movie, and opens "AVIF" photos, which here are only a name.
pub struct Pretend;

impl Helper for Pretend {
    fn photo(&self, file: &Path) -> Option<Picture> {
        let bytes = fs::read(file).ok()?;
        bytes.get(4..)?.starts_with(b"ftyp").then(|| Picture {
            image: picture(1, 640, 480).into(),
            profile: None,
        })
    }

    fn opens(&self, _: Option<&MovieRecord>) -> bool {
        true
    }

    /// A movie of an old kind is here only words: what it is, how long, and when it was filmed.
    fn movie(&self, movie: &Path, record: Option<&MovieRecord>) -> Result<Seen, Why> {
        let bytes = fs::read(movie).map_err(|_| Why::WontOpen)?;
        let mut words = bytes.split(|b| *b == b'|').map(String::from_utf8_lossy);
        let (duration_sec, filmed_at) = match record {
            Some(record) => (record.duration_sec, None),
            None if words.next().is_some_and(|w| w == "old movie") => {
                let seconds = words.next().and_then(|s| s.parse().ok());
                (seconds, words.next().map(String::from))
            }
            None => return Err(Why::WontOpen),
        };
        assert!(still_moment(duration_sec) <= 1.0);
        Ok(Seen {
            still: Picture {
                image: picture(2, 1920, 1080).into(),
                profile: None,
            },
            duration_sec,
            filmed_at,
        })
    }
}

/// A disk that fills up once this many bytes are written.
pub struct Filling {
    pub left: Mutex<u64>,
    pub error: io::ErrorKind,
}

struct FillingFile<'a> {
    disk: &'a Mutex<u64>,
    error: io::ErrorKind,
    file: File,
}

impl Disk for Filling {
    fn room(&self, _: &Path) -> io::Result<DriveRoom> {
        unreachable!("not asked while adding")
    }

    fn create(&self, path: &Path) -> io::Result<Box<dyn NewFile + '_>> {
        Ok(Box::new(FillingFile {
            disk: &self.left,
            error: self.error,
            file: File::create_new(path)?,
        }))
    }
}

impl io::Write for FillingFile<'_> {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        let mut left = self.disk.lock().unwrap();
        *left = left.checked_sub(bytes.len() as u64).ok_or(self.error)?;
        self.file.write(bytes)
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl NewFile for FillingFile<'_> {
    fn finish(self: Box<Self>, _: bool) -> io::Result<()> {
        Ok(())
    }
}

/// Writes a file with a date of its own.
pub fn put(folder: &Path, name: impl AsRef<Path>, bytes: &[u8]) -> PathBuf {
    let path = folder.join(name);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(&path, bytes).unwrap();
    // 1 January 2020, midnight UTC: the day these "were copied to the PC".
    let day = SystemTime::UNIX_EPOCH + Duration::from_secs(1_577_836_800);
    let file = File::options().write(true).open(&path).unwrap();
    file.set_times(FileTimes::new().set_modified(day).set_created(day))
        .unwrap();
    path
}

/// Everything about a folder that adding from it must not change.
pub fn snapshot(folder: &Path) -> BTreeMap<PathBuf, (u32, u64, u64, Vec<u8>)> {
    let mut out = BTreeMap::new();
    let mut folders = vec![folder.to_path_buf()];
    while let Some(folder) = folders.pop() {
        for entry in fs::read_dir(folder).unwrap() {
            let entry = entry.unwrap();
            // Asked of the file itself: a folder's listing can be a moment behind.
            let about = fs::symlink_metadata(entry.path()).unwrap();
            let mut bytes = Vec::new();
            if about.is_dir() {
                folders.push(entry.path());
            } else if about.is_file() {
                bytes = fs::read(entry.path()).unwrap();
            }
            let about = (
                about.file_attributes(),
                about.creation_time(),
                about.last_write_time(),
                bytes,
            );
            out.insert(entry.path(), about);
        }
    }
    out
}

/// Fails with the names of whatever changed.
pub fn assert_unchanged(folder: &Path, before: &BTreeMap<PathBuf, (u32, u64, u64, Vec<u8>)>) {
    let after = snapshot(folder);
    let paths: std::collections::BTreeSet<_> = before.keys().chain(after.keys()).collect();
    for path in paths {
        let (was, is) = (before.get(path), after.get(path));
        assert!(
            was == is,
            "{} changed: {:?}, {:?}",
            path.display(),
            was.map(|w| (w.0, w.1, w.2)),
            is.map(|w| (w.0, w.1, w.2))
        );
    }
}

pub fn names_in(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(folder)
        .map(|all| {
            all.map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
                .collect()
        })
        .unwrap_or_default();
    names.sort();
    names
}

/// The small copies an asset has once it is added.
pub fn sizes_of(asset: &Asset) -> &'static [u32] {
    match asset.kind {
        AssetType::Image => &THUMB_SIZES[..2],
        AssetType::Video => &THUMB_SIZES,
    }
}

/// The box and the cache hold exactly what these assets need, whole, and nothing else.
pub fn assert_whole(places: &Places, assets: &[Asset]) {
    let mut originals: Vec<String> = assets
        .iter()
        .map(|a| a.path.strip_prefix("media/originals/").unwrap().to_string())
        .collect();
    originals.sort();
    if copies_in() {
        assert_eq!(names_in(&places.originals), originals);
    } else {
        assert!(!places.originals.exists());
    }
    let small: usize = assets.iter().map(|a| sizes_of(a).len()).sum();
    assert_eq!(names_in(&places.cache).len(), small);
    for asset in assets {
        for &size in sizes_of(asset) {
            let copy = image::open(places.cache.join(thumb_name(&asset.id, size))).unwrap();
            let long = asset.width.max(asset.height).min(size);
            assert_eq!(copy.width().max(copy.height()), long, "{asset:?}");
        }
    }
}

/// Adds every asset told about, for checking against the result.
#[derive(Default)]
pub struct Told(pub Mutex<Vec<String>>);

impl Told {
    pub fn hear(&self, progress: Progress) {
        if let Step::Added { asset, .. } = progress.step {
            self.0.lock().unwrap().push(asset.id.clone());
        }
    }
    pub fn sorted(&self) -> Vec<String> {
        let mut told = self.0.lock().unwrap().clone();
        told.sort();
        told
    }
}
