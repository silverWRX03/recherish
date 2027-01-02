//! Photos stay where they are (docs/phases/phase-photos-stay.md): adding writes nothing into the box, and everything
//! is found again where it lies.

mod common;

use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{Cursor, Write};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use boxes::{BoxId, Kept, Library, OffsetDateTime, Place};
use common::*;
use recherish_indexer::*;
use tempfile::TempDir;
use zip::ZipWriter;
use zip::write::SimpleFileOptions;

const A_BOX: &str = include_str!("../../../fixtures/boxes/0.0.1.json");

/// A PC with a box on it, and a folder whose path says whose photos they are.
struct Family {
    temp: TempDir,
    library: Library,
    id: BoxId,
}

impl Family {
    fn new() -> Self {
        let temp = temp();
        let library = library_at(temp.path());
        let id = library.create(A_BOX, now()).unwrap();
        Self { temp, library, id }
    }

    fn theirs(&self) -> PathBuf {
        self.temp.path().join("Pictures/Quillhaven/Emmeline")
    }

    fn places(&self) -> Places {
        let home = self.temp.path().join("boxes");
        let home = home.join(&names_in(&home)[0]);
        Places {
            originals: home.join("media/originals"),
            cache: self.library.cache_of(self.id).unwrap(),
        }
    }

    /// As the app does it: looks, adds, and remembers where everything lies.
    fn add(&self, folder: &Path, known: &HashSet<String>) -> (ImportResult, Vec<String>) {
        let found = look(&[folder.to_path_buf()], &Pc, &Stop::default());
        let places = self.places();
        let mut result = adding(&places, known).add(&found, &Stop::default(), &quiet);
        let lies = std::mem::take(&mut result.lies);
        let whole = self.library.remember(self.id, lies).unwrap();
        (result, whole)
    }

    fn box_has(&self) -> Vec<PathBuf> {
        snapshot(&self.temp.path().join("boxes"))
            .into_keys()
            .collect()
    }
}

/// A PC that clears just this folder away by itself.
struct Clears(PathBuf);

impl Attributes for Clears {
    fn of(&self, _: &Path, listed: u32) -> u32 {
        listed
    }

    fn cleared(&self) -> Vec<PathBuf> {
        vec![self.0.clone()]
    }
}

fn library_at(folder: &Path) -> Library {
    let place = Place {
        boxes: folder.join("boxes"),
        cache: folder.join("cache"),
    };
    Library::new(place, Vec::new()).finding(folder.join("own/lying"), from_zip)
}

fn now() -> OffsetDateTime {
    OffsetDateTime::from_unix_timestamp(1_798_000_000).unwrap()
}

fn file(asset: &Asset) -> &str {
    asset.path.strip_prefix("media/originals/").unwrap()
}

fn known(assets: &[Asset]) -> HashSet<String> {
    assets.iter().map(|a| a.content_hash.clone()).collect()
}

fn zipped(files: &[(&str, &[u8])]) -> Vec<u8> {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    for (name, bytes) in files {
        zip.start_file(*name, SimpleFileOptions::default()).unwrap();
        zip.write_all(bytes).unwrap();
    }
    zip.finish().unwrap().into_inner()
}

#[test]
fn adding_writes_nothing_into_the_box_and_changes_nothing_of_theirs() {
    let pc = Family::new();
    let root = pc.theirs();
    for i in 0..5 {
        put(
            &root,
            format!("{i}.jpg"),
            &jpeg(&picture(i, 400, 300), None),
        );
    }
    // One that can't be written to, as from a CD, and a movie.
    let locked = put(&root, "locked.jpg", &jpeg(&picture(9, 400, 300), None));
    let mut read_only = fs::metadata(&locked).unwrap().permissions();
    read_only.set_readonly(true);
    fs::set_permissions(&locked, read_only.clone()).unwrap();
    let swimming = put(&root, "swimming.mp4", &movie("avc1", 9, None, 5000));
    let (before, empty) = (snapshot(&root), pc.box_has());

    let (result, _) = pc.add(&root, &HashSet::new());
    assert_eq!((result.ended, result.assets.len()), (Ended::Finished, 7));
    assert_eq!(pc.box_has(), empty);

    // Each is read whole, and then copied in, and still nothing of theirs is another.
    for asset in &result.assets {
        let path = pc.library.original(pc.id, file(asset)).unwrap();
        assert!(before.contains_key(&root.join(path.file_name().unwrap())));
    }
    let movie = result.assets.iter().find(|a| a.kind == AssetType::Video);
    let kept = pc
        .library
        .keep_whole(pc.id, file(movie.unwrap()), &|| false)
        .unwrap();
    assert_eq!(kept, Kept::Copied);
    let copy = pc.places().originals.join(file(movie.unwrap()));
    assert!(fs::read(copy).unwrap() == fs::read(swimming).unwrap());
    assert_unchanged(&root, &before);

    #[allow(clippy::permissions_set_readonly_false)]
    read_only.set_readonly(false);
    fs::set_permissions(&locked, read_only).unwrap();
}

#[test]
fn no_file_in_the_box_says_where_the_photos_lie() {
    let pc = Family::new();
    let root = pc.theirs();
    put(&root, "first day.jpg", &jpeg(&picture(1, 400, 300), None));
    let (result, _) = pc.add(&root, &HashSet::new());
    let name = file(&result.assets[0]);
    pc.library.keep_whole(pc.id, name, &|| false).unwrap();
    let small = thumb_name(&result.assets[0].id, 480);
    assert!(pc.library.keep_small(pc.id, &small).unwrap());
    for (path, (.., bytes)) in snapshot(&pc.temp.path().join("boxes")) {
        for name in ["Quillhaven", "Emmeline", "first day"] {
            let text = String::from_utf8_lossy(&bytes);
            assert!(!text.contains(name), "{}", path.display());
            assert!(!path.to_string_lossy().contains(name));
        }
    }
    // Nor does what goes to the page, but for the folder's own name.
    let page = serde_json::to_string(&result).unwrap();
    assert!(!page.contains("Quillhaven"), "{page}");
    assert!(!format!("{result:?}").contains("Quillhaven"));
}

#[test]
fn a_folder_that_was_moved_is_found_when_it_is_added_again() {
    let pc = Family::new();
    let root = pc.theirs();
    for i in 0..4 {
        put(
            &root,
            format!("{i}.jpg"),
            &jpeg(&picture(i, 400, 300), None),
        );
    }
    let (first, _) = pc.add(&root, &HashSet::new());
    let moved = pc.temp.path().join("Old pictures");
    fs::rename(&root, &moved).unwrap();
    for asset in &first.assets {
        assert!(pc.library.original(pc.id, file(asset)).is_err());
    }

    let (again, whole) = pc.add(&moved, &known(&first.assets));
    assert_eq!((again.assets.len(), again.duplicates), (0, 4));
    let mut ids: Vec<_> = first.assets.iter().map(|a| a.id.clone()).collect();
    ids.sort();
    assert_eq!(whole, ids, "each can be seen whole again");
    for asset in &first.assets {
        let path = pc.library.original(pc.id, file(asset)).unwrap();
        assert!(path.starts_with(&moved));
    }
    // A third time there is nothing to say.
    let (_, whole) = pc.add(&moved, &known(&first.assets));
    assert!(whole.is_empty());
}

#[test]
fn a_photo_that_was_changed_or_deleted_is_not_shown_as_another() {
    let pc = Family::new();
    let root = pc.theirs();
    for i in 0..3 {
        put(
            &root,
            format!("{i}.jpg"),
            &jpeg(&picture(i, 400, 300), None),
        );
    }
    let (result, _) = pc.add(&root, &HashSet::new());
    let there = |i: usize| pc.library.original(pc.id, file(&result.assets[i])).is_ok();
    // An editor saved over the first, and the second is gone. The third was only copied back.
    fs::write(root.join("0.jpg"), jpeg(&picture(50, 400, 300), None)).unwrap();
    fs::remove_file(root.join("1.jpg")).unwrap();
    let third = File::options().write(true).open(root.join("2.jpg"));
    let day = SystemTime::UNIX_EPOCH + Duration::from_secs(1_600_000_000);
    third.unwrap().set_modified(day).unwrap();
    assert_eq!([there(0), there(1), there(2)], [false, false, true]);

    // What the editor saved can be added: it is a photo of its own.
    let (new, _) = pc.add(&root, &known(&result.assets));
    assert_eq!((new.assets.len(), new.duplicates), (1, 1));
    assert!(pc.library.original(pc.id, file(&new.assets[0])).is_ok());
    assert!(!there(0));
}

#[test]
fn what_is_in_a_zip_stays_there_and_is_read_from_there() {
    let pc = Family::new();
    let beach = jpeg(&picture(1, 400, 300), None);
    // One kind is opened by the helper, which needs a file, and so does a movie.
    let odd = [&[0, 0, 0, 24][..], b"ftypmif1", &[0; 40]].concat();
    let film = movie("avc1", 9, None, 5000);
    let files: [(&str, &[u8]); 3] = [
        ("Emma/beach.jpg", &beach),
        ("Emma/odd.avif", &odd),
        ("Emma/film.mp4", &film),
    ];
    let root = pc.theirs();
    let zip = put(&root, "Takeout.zip", &zipped(&files));
    let (before, empty) = (snapshot(&root), pc.box_has());
    let (result, _) = pc.add(&zip, &HashSet::new());
    assert_eq!(result.assets.len(), 3, "{:?}", result.not_opened);
    assert_eq!(pc.box_has(), empty);
    assert_unchanged(&root, &before);
    assert!(!root.join("Emma").exists());

    for asset in &result.assets {
        let whole = files.iter().find(|f| f.0.ends_with(&asset.original_name));
        let path = pc.library.original(pc.id, file(asset)).unwrap();
        assert!(fs::read(path).unwrap() == whole.unwrap().1);
        let kept = pc.library.keep_whole(pc.id, file(asset), &|| false);
        assert_eq!(kept.unwrap(), Kept::Copied);
    }
    // The same zip again brings nothing, and nothing that was unpacked stays.
    let (again, _) = pc.add(&zip, &known(&result.assets));
    assert_eq!((again.assets.len(), again.duplicates), (0, 3));
    let cache = names_in(&pc.places().cache);
    assert!(!cache.iter().any(|n| n.starts_with('.')), "{cache:?}");
}

#[test]
fn a_photo_in_two_folders_is_found_while_one_of_them_is_there() {
    let pc = Family::new();
    let root = pc.theirs();
    let same = jpeg(&picture(1, 400, 300), None);
    put(&root, "phone/IMG_1.jpg", &same);
    put(&root, "best/beach.jpg", &same);
    let (result, _) = pc.add(&root, &HashSet::new());
    assert_eq!((result.assets.len(), result.duplicates), (1, 1));
    let name = file(&result.assets[0]);
    for gone in ["best", "phone"] {
        assert!(pc.library.original(pc.id, name).is_ok());
        fs::remove_dir_all(root.join(gone)).unwrap();
    }
    assert!(pc.library.original(pc.id, name).is_err());
}

#[test]
fn a_box_from_another_pc_finds_its_photos_when_they_are_added_there() {
    let pc = Family::new();
    let root = pc.theirs();
    put(&root, "beach.jpg", &jpeg(&picture(1, 400, 300), None));
    let (result, _) = pc.add(&root, &HashSet::new());
    let name = file(&result.assets[0]);

    let new = temp();
    let library = library_at(new.path());
    let box_folder = pc.places().originals.ancestors().nth(2).unwrap().to_owned();
    let arrived = library.copy_in(&box_folder).unwrap();
    assert!(library.original(arrived.id, name).is_err());
    let there = Family {
        temp: new,
        library,
        id: arrived.id,
    };
    put(
        &there.theirs(),
        "beach.jpg",
        &fs::read(root.join("beach.jpg")).unwrap(),
    );
    let (again, whole) = there.add(&there.theirs(), &known(&result.assets));
    assert_eq!((again.duplicates, whole.len()), (1, 1));
    assert!(there.library.original(arrived.id, name).is_ok());
}

#[test]
fn what_is_cleared_away_before_long_is_copied_in_and_nothing_else_is() {
    let pc = Family::new();
    let (theirs, passing) = (pc.theirs(), pc.temp.path().join("Temp"));
    let photo = |seed| jpeg(&picture(seed, 400, 300), None);
    put(&theirs, "here.jpg", &photo(1));
    put(&theirs, "$Recycle.Bin.jpg", &photo(2));
    // Out of an open zip, a mail with a zip and a disc's recording.
    put(&passing, "Temp1_photos.zip/dragged.jpg", &photo(3));
    put(
        &passing,
        "mailed.zip",
        &zipped(&[("in a zip.jpg", &photo(4))]),
    );
    put(&passing, "party.mp4", &movie("avc1", 9, None, 5000));
    // And one that was thrown away, which nobody has to say.
    let thrown = pc.temp.path().join("$Recycle.Bin/S-1-5-21-7");
    put(&thrown, "$RA1B2C3.jpg", &photo(5));

    let clears = Clears(passing.clone());
    let all = [theirs.clone(), passing.clone(), thrown.clone()];
    let found = look(&all, &clears, &Stop::default());
    let is_passing: Vec<_> = found.files.iter().map(|f| (&*f.name, f.passing)).collect();
    assert_eq!(
        is_passing,
        [
            ("$Recycle.Bin.jpg", false),
            ("here.jpg", false),
            ("dragged.jpg", true),
            ("in a zip.jpg", true),
            ("party.mp4", true),
            ("$RA1B2C3.jpg", true),
        ]
    );
    // All of these take the room of a whole photo or movie, and the others don't.
    let places = pc.places();
    let whole = found.files.iter().filter(|f| f.passing).map(|f| f.bytes);
    let whole: u64 = whole.sum();
    let Room::Fits { bytes } = check_room(&found, &places, false, &Pc).unwrap() else {
        panic!("it fits")
    };
    let small = (5 * 150 + 600) * 1024;
    let mut movies = found.files.iter().filter(|f| f.kind == Kind::Movie);
    assert_eq!(bytes, whole + small + movies.next().unwrap().bytes);

    let none = HashSet::new();
    let mut result = adding(&places, &none).add(&found, &Stop::default(), &quiet);
    assert_eq!((result.ended, result.assets.len()), (Ended::Finished, 6));
    let lies = std::mem::take(&mut result.lies);
    assert_eq!(lies.len(), 2, "no place is remembered that will be gone");
    pc.library.remember(pc.id, lies).unwrap();
    assert!(result.passing.is_empty());
    assert_eq!(names_in(&places.originals).len(), 4);

    fs::remove_dir_all(&passing).unwrap();
    fs::remove_dir_all(&thrown).unwrap();
    for asset in &result.assets {
        let path = pc.library.original(pc.id, file(asset)).unwrap();
        let bytes = fs::metadata(&path).unwrap().len();
        let was = found.files.iter().find(|f| f.name == asset.original_name);
        let was = was.unwrap();
        assert_eq!(bytes, was.bytes, "{}", was.name);
        assert_eq!(path.starts_with(&places.originals), was.passing);
    }
    assert!(
        names_in(&places.originals)
            .iter()
            .all(|n| !n.starts_with('.'))
    );

    // Dropped out of there again, they are known, and nothing is written.
    put(&passing, "again.jpg", &photo(3));
    put(&passing, "also here.jpg", &photo(1));
    let found = look(std::slice::from_ref(&passing), &clears, &Stop::default());
    let known = known(&result.assets);
    let result = adding(&places, &known).add(&found, &Stop::default(), &quiet);
    assert_eq!((result.duplicates, result.assets.len()), (2, 0));
    assert_eq!((result.lies.len(), result.passing.len()), (0, 2));
    assert_eq!(names_in(&places.originals).len(), 4);
}

/// A folder has a short name too, and can be reached by another way. It is the same one.
#[test]
fn a_folder_that_is_cleared_away_is_known_by_another_way_there() {
    let temp = temp();
    let real = temp.path().join("A folder for a while");
    put(&real, "deep in/a.jpg", b"x");
    let link = temp.path().join("link");
    // `mklink` takes a forward slash for a switch.
    let said = |path: &Path| path.to_string_lossy().replace('/', "\\");
    let made = std::process::Command::new("cmd")
        .creation_flags(0x0800_0000) // No window.
        .args(["/c", "mklink", "/J"])
        .args([said(&link), said(&real)])
        .output()
        .unwrap();
    assert!(made.status.success());
    let mut ways = vec![
        link.join("deep in"),
        link.join("deep in").join("a.jpg"),
        link,
    ];
    // Not every drive has short names.
    ways.extend(short(&real));
    for way in ways {
        for clears in [Clears(real.clone()), Clears(temp.path().join("link"))] {
            let found = look(std::slice::from_ref(&way), &clears, &Stop::default());
            assert_eq!(found.files.len(), 1);
            assert!(found.files[0].passing);
        }
        let clears = Clears(temp.path().join("another"));
        let found = look(std::slice::from_ref(&way), &clears, &Stop::default());
        assert!(!found.files[0].passing);
    }
}

/// "A folder for a while" is "AFOLDE~1" as well, where the drive keeps such names.
fn short(folder: &Path) -> Option<PathBuf> {
    let short = folder.with_file_name("AFOLDE~1");
    short.exists().then_some(short)
}
