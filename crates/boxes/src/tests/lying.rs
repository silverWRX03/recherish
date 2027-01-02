//! Photos that stay where they are: found there, read there, and copied in when the keepsake shows them.

use std::collections::HashSet;
use std::ffi::OsString;
use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::os::windows::ffi::OsStringExt;
use std::os::windows::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime};

use sha2::{Digest, Sha256};
use tempfile::TempDir;

use crate::disk::Disk;
use crate::library::Drive;
use crate::originals::{hex, name_for};
use crate::testing::{EMMA, LIAM, NOW, a_box, a_box_with, id, names_in, place_in};
use crate::{BoxId, Error, Kept, Library, Lies, Piece, SPARE, Stamp};

/// A family's PC: their own folders, and the app's.
struct Pc(TempDir);

/// Stands in for a zip: each line is one of the files in it.
fn a_line(
    zip: &Path,
    at: usize,
    read: &mut dyn FnMut(&mut dyn Read) -> io::Result<()>,
) -> io::Result<()> {
    let text = fs::read(zip)?;
    let mut line = text.split(|b| *b == b'\n').nth(at).unwrap_or_default();
    read(&mut line)
}

impl Pc {
    /// With Emma's box on it.
    fn new() -> Self {
        let pc = Self(TempDir::new().unwrap());
        pc.app().create(&a_box("Emma"), NOW).unwrap();
        pc
    }

    fn at(&self, path: &str) -> PathBuf {
        self.0.path().join(path)
    }

    /// The app, just started.
    fn app(&self) -> Library {
        self.app_on(Disk::default())
    }

    fn app_on(&self, disk: Disk) -> Library {
        app_in(self.0.path(), disk)
    }

    /// One of the family's photos, and the name it has in a box.
    fn photo(&self, path: &str, picture: &[u8]) -> String {
        let path = self.at(path);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, picture).unwrap();
        name_of(picture)
    }

    fn lies(&self, path: &str) -> Lies {
        let path = self.at(path);
        let picture = fs::read(&path).unwrap();
        lies(&picture, vec![piece(path, None)])
    }

    fn box_has(&self) -> Vec<String> {
        names_in(&self.at("boxes/Emma/media/originals"))
    }
}

pub fn app_in(dir: &Path, disk: Disk) -> Library {
    let mut app = Library::on(disk, place_in(dir), Vec::new()).finding(dir.join("lying"), a_line);
    app.drive_of = |_, _| Drive::Own;
    app
}

pub fn lies(picture: &[u8], pieces: Vec<Piece>) -> Lies {
    Lies {
        hash: hex(&Sha256::digest(picture)),
        bytes: picture.len() as u64,
        pieces,
    }
}

pub fn piece(path: PathBuf, in_zip: Option<usize>) -> Piece {
    let stamp = Stamp::of(&path).unwrap();
    Piece {
        path,
        in_zip,
        stamp,
    }
}

pub fn name_of(picture: &[u8]) -> String {
    name_for(&hex(&Sha256::digest(picture)), "jpg")
}

fn never() -> bool {
    false
}

/// So that a file written just now has another date than the one before.
fn years_ago(path: &Path, years: u64) {
    let file = File::options().write(true).open(path).unwrap();
    let year = Duration::from_secs(365 * 24 * 60 * 60);
    file.set_modified(SystemTime::now() - year * u32::try_from(years).unwrap())
        .unwrap();
}

/// Everything in every file below a folder, and the files' names.
fn all_in(folder: &Path) -> Vec<u8> {
    let mut all = Vec::new();
    for entry in fs::read_dir(folder).into_iter().flatten().flatten() {
        all.extend(entry.file_name().to_string_lossy().bytes());
        if entry.path().is_dir() {
            all.extend(all_in(&entry.path()));
        } else {
            all.extend(fs::read(entry.path()).unwrap());
        }
    }
    all
}

#[test]
fn a_photo_is_read_where_it_lies_and_the_box_stays_empty() {
    let pc = Pc::new();
    let name = pc.photo("Pictures/Quillhaven/beach.jpg", b"the beach");
    let app = pc.app();
    assert!(matches!(
        app.original(id(EMMA), &name),
        Err(Error::NoSuchFile)
    ));
    let found = app.remember(id(EMMA), vec![pc.lies("Pictures/Quillhaven/beach.jpg")]);
    assert_eq!(found.unwrap(), [name.split('.').next().unwrap()]);

    for app in [app, pc.app()] {
        let path = app.original(id(EMMA), &name).unwrap();
        assert_eq!(path, pc.at("Pictures/Quillhaven/beach.jpg"));
        assert!(!app.is_in_box(id(EMMA), &name).unwrap());
    }
    assert_eq!(names_in(&pc.at("boxes/Emma")), ["backups", "project.json"]);
    let kept = String::from_utf8_lossy(&all_in(&pc.at("boxes"))).into_owned();
    assert!(!kept.contains("Quillhaven") && !kept.contains("beach"));
}

#[test]
fn only_what_was_added_to_this_box_can_be_read() {
    let pc = Pc::new();
    let app = pc.app();
    app.create(&a_box_with(LIAM, &["Liam"], ""), NOW).unwrap();
    let name = pc.photo("Pictures/beach.jpg", b"the beach");
    app.remember(id(EMMA), vec![pc.lies("Pictures/beach.jpg")])
        .unwrap();
    assert!(matches!(
        app.original(id(LIAM), &name),
        Err(Error::NoSuchFile)
    ));
    let other = name_of(b"something else on this PC");
    assert!(matches!(
        app.original(id(EMMA), &other),
        Err(Error::NoSuchFile)
    ));
    for path in ["../../Pictures/beach.jpg", "Pictures\\beach.jpg"] {
        assert!(matches!(app.original(id(EMMA), path), Err(Error::NotAName)));
    }
}

#[test]
fn a_photo_that_was_moved_is_nowhere_until_it_is_added_again() {
    let pc = Pc::new();
    let name = pc.photo("Pictures/beach.jpg", b"the beach");
    let asset = name.split('.').next().unwrap();
    let app = pc.app();
    app.remember(id(EMMA), vec![pc.lies("Pictures/beach.jpg")])
        .unwrap();
    fs::rename(pc.at("Pictures"), pc.at("Old pictures")).unwrap();
    assert!(matches!(
        app.original(id(EMMA), &name),
        Err(Error::NoSuchFile)
    ));
    assert_eq!(
        app.keep_whole(id(EMMA), &name, &never).unwrap(),
        Kept::Nowhere
    );

    let again = vec![pc.lies("Old pictures/beach.jpg")];
    assert_eq!(app.remember(id(EMMA), again.clone()).unwrap(), [asset]);
    assert_eq!(
        app.original(id(EMMA), &name).unwrap(),
        pc.at("Old pictures/beach.jpg")
    );
    // And now it is known.
    assert!(app.remember(id(EMMA), again).unwrap().is_empty());

    // Back where it was, it counts there too: whichever of the two goes, the other is left.
    fs::create_dir(pc.at("Pictures")).unwrap();
    fs::copy(pc.at("Old pictures/beach.jpg"), pc.at("Pictures/beach.jpg")).unwrap();
    fs::remove_file(pc.at("Old pictures/beach.jpg")).unwrap();
    assert_eq!(
        pc.app().original(id(EMMA), &name).unwrap(),
        pc.at("Pictures/beach.jpg")
    );
}

#[test]
fn another_picture_in_its_place_is_not_this_photo() {
    let pc = Pc::new();
    let name = pc.photo("Pictures/beach.jpg", b"the beach");
    let path = pc.at("Pictures/beach.jpg");
    let app = pc.app();
    app.remember(id(EMMA), vec![pc.lies("Pictures/beach.jpg")])
        .unwrap();

    // As long as it was, and then longer.
    for other in [&b"a garden."[..], b"a whole garden"] {
        fs::write(&path, other).unwrap();
        years_ago(&path, 1);
        for _ in 0..2 {
            assert!(matches!(
                app.original(id(EMMA), &name),
                Err(Error::NoSuchFile)
            ));
        }
        let kept = app.keep_whole(id(EMMA), &name, &never).unwrap();
        assert_eq!((kept, pc.box_has()), (Kept::Nowhere, Vec::new()));
        assert_eq!(fs::read(&path).unwrap(), other, "nothing touches it");
    }

    // The same photo with another date: a folder that was copied, or put back.
    fs::write(&path, b"the beach").unwrap();
    years_ago(&path, 2);
    assert_eq!(app.original(id(EMMA), &name).unwrap(), path);
    // That was written down, so nobody has to read it again.
    let known = pc.app().lying.of(id(EMMA), name.split('.').next().unwrap());
    assert_eq!(known[0].pieces[0].stamp, Stamp::of(&path).unwrap());
}

#[test]
fn what_is_copied_in_is_the_very_same_and_the_photo_is_left_as_it_was() {
    let pc = Pc::new();
    let picture = vec![7; 3_000_000];
    let name = pc.photo("Pictures/beach.jpg", &picture);
    let path = pc.at("Pictures/beach.jpg");
    years_ago(&path, 9);
    let mut read_only = fs::metadata(&path).unwrap().permissions();
    read_only.set_readonly(true);
    fs::set_permissions(&path, read_only.clone()).unwrap();
    let before = fs::metadata(&path).unwrap();

    let app = pc.app();
    app.remember(id(EMMA), vec![pc.lies("Pictures/beach.jpg")])
        .unwrap();
    // Another program has it open, too.
    let held = File::options().read(true).share_mode(7).open(&path);
    let keep = || app.keep_whole(id(EMMA), &name, &never).unwrap();
    assert_eq!((keep(), keep()), (Kept::Copied, Kept::There));
    drop(held);
    let copy = pc.at("boxes/Emma/media/originals").join(&name);
    assert_eq!(app.original(id(EMMA), &name).unwrap(), copy);
    assert_eq!(fs::read(&copy).unwrap(), picture);
    assert_eq!(pc.box_has(), std::slice::from_ref(&name));

    let after = fs::metadata(&path).unwrap();
    assert_eq!(fs::read(&path).unwrap(), picture);
    assert_eq!(after.modified().unwrap(), before.modified().unwrap());
    assert!(after.permissions().readonly());
    #[allow(clippy::permissions_set_readonly_false)]
    read_only.set_readonly(false);
    fs::set_permissions(&path, read_only).unwrap();
    // Without it the box still has it.
    fs::remove_file(&path).unwrap();
    assert_eq!(app.original(id(EMMA), &name).unwrap(), copy);
}

#[test]
fn copying_in_stops_at_once_and_leaves_nothing_half_done() {
    let pc = Pc::new();
    let name = pc.photo("Pictures/swimming.jpg", &vec![7; 5_000_000]);
    let app = pc.app();
    app.remember(id(EMMA), vec![pc.lies("Pictures/swimming.jpg")])
        .unwrap();
    let asked = AtomicUsize::new(0);
    let stopped = || asked.fetch_add(1, Ordering::SeqCst) >= 2;
    assert_eq!(
        app.keep_whole(id(EMMA), &name, &stopped).unwrap(),
        Kept::Stopped
    );
    assert!(pc.box_has().is_empty());
    assert_eq!(
        app.keep_whole(id(EMMA), &name, &never).unwrap(),
        Kept::Copied
    );
}

#[test]
fn a_full_disk_is_never_filled_to_the_brim() {
    let pc = Pc::new();
    let name = pc.photo("Pictures/beach.jpg", &[7; 1000]);
    for (free, fits) in [(SPARE + 999, false), (SPARE + 1000, true)] {
        let app = pc.app_on(Disk {
            free: Some(Arc::new(move |_| free)),
            ..Disk::default()
        });
        app.remember(id(EMMA), vec![pc.lies("Pictures/beach.jpg")])
            .unwrap();
        let kept = app.keep_whole(id(EMMA), &name, &never);
        if fits {
            assert_eq!(kept.unwrap(), Kept::Copied);
        } else {
            assert!(matches!(kept, Err(Error::NoRoom)));
            let part = app.keep_part(id(EMMA), &name, (0, 1), 1000, |_| -> Result<(), Error> {
                unreachable!("it isn't even begun")
            });
            assert!(matches!(part, Err(Error::NoRoom)));
            assert!(pc.box_has().is_empty());
        }
    }

    // And it may fill up all the same, by somebody else, in the middle of it.
    let pc = Pc::new();
    let name = pc.photo("Pictures/beach.jpg", &vec![7; 3_000_000]);
    let hook = |reached: &str| match reached {
        "a bit of it read" => Err(io::ErrorKind::StorageFull.into()),
        _ => Ok(()),
    };
    let full = pc.app_on(Disk {
        hook: Some(Arc::new(hook)),
        ..Disk::default()
    });
    full.remember(id(EMMA), vec![pc.lies("Pictures/beach.jpg")])
        .unwrap();
    let kept = full.keep_whole(id(EMMA), &name, &never);
    assert!(matches!(kept, Err(Error::NoRoom)));
    assert!(pc.box_has().is_empty());
}

#[test]
fn two_boxes_with_the_same_photo_each_have_their_own() {
    let pc = Pc::new();
    let app = pc.app();
    app.create(&a_box_with(LIAM, &["Liam"], ""), NOW).unwrap();
    let name = pc.photo("Pictures/beach.jpg", b"the beach");
    for who in [EMMA, LIAM] {
        app.remember(id(who), vec![pc.lies("Pictures/beach.jpg")])
            .unwrap();
    }
    app.keep_whole(id(EMMA), &name, &never).unwrap();
    assert!(!app.is_in_box(id(LIAM), &name).unwrap());
    app.remove_for_good(id(EMMA)).unwrap();
    assert_eq!(
        app.original(id(LIAM), &name).unwrap(),
        pc.at("Pictures/beach.jpg")
    );
    assert_eq!(names_in(&pc.at("lying")), [format!("{LIAM}.jsonl")]);
}

#[test]
fn a_photo_in_a_zip_is_taken_out_when_it_is_wanted() {
    let pc = Pc::new();
    pc.photo("Downloads/takeout.zip", b"one\ntwo\nthree");
    let zip = pc.at("Downloads/takeout.zip");
    let app = pc.app();
    let two = lies(b"two", vec![piece(zip.clone(), Some(1))]);
    app.remember(id(EMMA), vec![two]).unwrap();
    let name = name_of(b"two");
    let out = app.original(id(EMMA), &name).unwrap();
    assert!(out.starts_with(pc.at("cache")));
    assert_eq!(fs::read(&out).unwrap(), b"two");
    assert_eq!(app.original(id(EMMA), &name).unwrap(), out);

    // When the app starts again it is taken out anew.
    let app = pc.app();
    app.sweep();
    assert!(!out.exists());
    assert_eq!(app.original(id(EMMA), &name).unwrap(), out);
    let kept = app.keep_whole(id(EMMA), &name, &never).unwrap();
    assert_eq!(kept, Kept::Copied);
    assert!(!out.exists(), "the box has it now");
    fs::remove_file(&zip).unwrap();
    assert!(app.original(id(EMMA), &name).is_ok());
}

#[test]
fn a_recording_in_pieces_is_put_together() {
    let pc = Pc::new();
    pc.photo("disc/1.vob", b"first ");
    pc.photo("disc/2.vob", b"and second");
    let app = pc.app();
    let pieces = ["disc/1.vob", "disc/2.vob"].map(|p| piece(pc.at(p), None));
    let whole = b"first and second";
    app.remember(id(EMMA), vec![lies(whole, pieces.into())])
        .unwrap();
    let path = app.original(id(EMMA), &name_of(whole)).unwrap();
    assert_eq!(fs::read(path).unwrap(), whole);
    // One of them isn't as long as it was: that can't be it.
    fs::write(pc.at("disc/2.vob"), b"and another").unwrap();
    assert!(app.original(id(EMMA), &name_of(whole)).is_err());
}

#[test]
fn half_a_last_line_loses_only_that_one() {
    let pc = Pc::new();
    let names = [1, 2, 3].map(|n| {
        let name = pc.photo(&format!("Pictures/{n}.jpg"), &[n]);
        let app = pc.app();
        app.remember(id(EMMA), vec![pc.lies(&format!("Pictures/{n}.jpg"))])
            .unwrap();
        name
    });
    let file = pc.at(&format!("lying/{EMMA}.jsonl"));
    let text = fs::read(&file).unwrap();
    fs::write(&file, &text[..text.len() - 30]).unwrap();
    let app = pc.app();
    let there = |app: &Library| names.each_ref().map(|n| app.original(id(EMMA), n).is_ok());
    assert_eq!(there(&app), [true, true, false]);
    app.remember(id(EMMA), vec![pc.lies("Pictures/3.jpg")])
        .unwrap();
    assert_eq!(there(&pc.app()), [true, true, true]);

    // A later Recherish wrote it: it is not read, and not changed.
    fs::write(&file, "{\"version\":2}\nwho knows").unwrap();
    let app = pc.app();
    assert_eq!(there(&app), [false; 3]);
    app.remember(id(EMMA), vec![pc.lies("Pictures/3.jpg")])
        .unwrap();
    assert_eq!(there(&app), [false, false, true], "until the app is closed");
    assert!(fs::read_to_string(&file).unwrap().ends_with("who knows"));
}

#[test]
fn a_file_with_too_many_old_lines_is_written_afresh() {
    let pc = Pc::new();
    let name = pc.photo("Pictures/beach.jpg", b"the beach");
    let app = pc.app();
    for years in 0..1100 {
        let mut one = pc.lies("Pictures/beach.jpg");
        one.pieces[0].path = pc.at(&format!("Pictures/{}.jpg", years % 2));
        app.lying.add(id(EMMA), [one]).unwrap();
    }
    app.remember(id(EMMA), vec![pc.lies("Pictures/beach.jpg")])
        .unwrap();
    let file = pc.at(&format!("lying/{EMMA}.jsonl"));
    let lines = || fs::read_to_string(&file).unwrap().lines().count();
    assert!(lines() > 1000);
    assert!(pc.app().original(id(EMMA), &name).is_ok());
    assert_eq!(lines(), 1 + 3);
    assert!(pc.app().original(id(EMMA), &name).is_ok());
}

#[test]
fn a_name_that_no_text_can_hold_is_found_again() {
    let pc = Pc::new();
    let odd = OsString::from_wide(&[0x62, 0xd800, 0x2e, 0x6a, 0x70, 0x67]);
    let path = pc.at("").join(odd);
    fs::write(&path, b"the beach").unwrap();
    let lies = lies(b"the beach", vec![piece(path.clone(), None)]);
    pc.app().remember(id(EMMA), vec![lies]).unwrap();
    let found = pc.app().original(id(EMMA), &name_of(b"the beach"));
    assert_eq!(found.unwrap(), path);
}

#[test]
fn a_copy_of_a_box_finds_its_photos_too() {
    let pc = Pc::new();
    let name = pc.photo("Pictures/beach.jpg", b"the beach");
    let app = pc.app();
    app.remember(id(EMMA), vec![pc.lies("Pictures/beach.jpg")])
        .unwrap();
    let second = app.copy_in(&pc.at("boxes/Emma")).unwrap();
    assert!(second.second);
    assert!(app.original(second.id, &name).is_ok());

    // And one that somebody copied in Explorer.
    let by_hand = pc.at("boxes/Emma for grandma");
    fs::create_dir(&by_hand).unwrap();
    fs::copy(
        pc.at("boxes/Emma/project.json"),
        by_hand.join("project.json"),
    )
    .unwrap();
    for one in pc.app().list().boxes {
        let one: BoxId = BoxId::parse(&one.id).unwrap();
        assert!(app.original(one, &name).is_ok());
    }
    assert_eq!(names_in(&pc.at("lying")).len(), 3);
}

#[test]
fn boxes_nobody_has_had_for_long_are_forgotten() {
    let pc = Pc::new();
    let gone = BoxId::fresh();
    pc.photo("Pictures/beach.jpg", b"the beach");
    let app = pc.app();
    for who in [id(EMMA), gone] {
        app.lying.add(who, [pc.lies("Pictures/beach.jpg")]).unwrap();
    }
    app.list();
    assert_eq!(names_in(&pc.at("lying")).len(), 2, "it may be had back");
    for file in names_in(&pc.at("lying")) {
        years_ago(&pc.at("lying").join(file), 1);
    }
    app.list();
    assert_eq!(names_in(&pc.at("lying")), [format!("{EMMA}.jsonl")]);
}

#[test]
fn a_drive_that_is_asleep_is_waited_for_once() {
    let pc = Pc::new();
    let asked = Arc::new(Mutex::new(0));
    let count = Arc::clone(&asked);
    let asleep = move |path: &Path| {
        if path.components().any(|c| c.as_os_str() == "far") {
            *count.lock().unwrap() += 1;
            std::thread::sleep(Duration::from_millis(600));
        }
        Ok(())
    };
    let mut app = pc.app_on(Disk {
        drives: Some(Arc::new(asleep)),
        ..Disk::default()
    });
    app.drive_of = |_, path| match path.components().any(|c| c.as_os_str() == "far") {
        true => Drive::Other,
        false => Drive::Own,
    };
    app.answers_within = Duration::from_millis(100);
    let photos = [1, 2, 3, 4, 5].map(|n| {
        let path = format!("far/{n}.jpg");
        let name = pc.photo(&path, &[n]);
        app.lying.add(id(EMMA), [pc.lies(&path)]).unwrap();
        name
    });
    let began = Instant::now();
    for name in &photos {
        assert!(app.original(id(EMMA), name).is_err());
    }
    assert_eq!(*asked.lock().unwrap(), 1);
    assert!(began.elapsed() < Duration::from_millis(500));
}

#[test]
fn a_part_of_each_scene_is_kept_until_nothing_shows_it() {
    let pc = Pc::new();
    let name = pc
        .photo("Movies/swimming.mp4", b"all of it")
        .replace("jpg", "mp4");
    let asset = name.split('.').next().unwrap();
    let app = pc.app();
    assert!(app.parts(id(EMMA), &name).unwrap().is_empty());
    let keep = |from, to| {
        app.keep_part(id(EMMA), &name, (from, to), 100, |to| {
            File::create_new(to)
                .and_then(|mut f| f.write_all(b"a part"))
                .map_err(|_| Error::NoSuchFile)
        })
    };
    keep(1000, 5000).unwrap();
    keep(9000, 12_000).unwrap();
    let parts = app.parts(id(EMMA), &name).unwrap();
    let mut parts: Vec<_> = parts.iter().map(|p| (p.from, p.to)).collect();
    parts.sort_unstable();
    assert_eq!(parts, [(1000, 5000), (9000, 12_000)]);

    // One that can't be made leaves the others.
    let broke = app.keep_part(id(EMMA), &name, (0, 1), 100, |to| {
        fs::write(to, b"half").unwrap();
        Err(Error::NoSuchFile)
    });
    assert!(broke.is_err());
    let folder = pc.at("boxes/Emma/media/parts");
    assert_eq!(names_in(&folder).len(), 2);

    // Nobody could make another of the first now, so it stays as long as the movie is nowhere.
    app.let_parts_go(id(EMMA), &name, &[(9000, 12_000)])
        .unwrap();
    assert_eq!(names_in(&folder).len(), 2);
    app.remember(id(EMMA), vec![pc.lies("Movies/swimming.mp4")])
        .unwrap();
    app.let_parts_go(id(EMMA), &name, &[(9000, 12_000)])
        .unwrap();
    assert_eq!(names_in(&folder), [format!("{asset}-9000-12000.mp4")]);

    // All of it is better.
    app.keep_whole(id(EMMA), &name, &never).unwrap();
    assert!(names_in(&folder).is_empty());
}

#[test]
fn it_is_known_how_large_a_photo_is_wherever_it_lies() {
    let pc = Pc::new();
    let name = pc.photo("Beach/IMG_1.jpg", b"the beach");
    let app = pc.app();
    assert!(app.bytes_of(id(EMMA), &name).is_err());
    assert!(app.sizes(id(EMMA)).is_empty());
    app.remember(id(EMMA), vec![pc.lies("Beach/IMG_1.jpg")])
        .unwrap();
    assert_eq!(app.bytes_of(id(EMMA), &name).unwrap(), 9);
    assert_eq!(app.sizes(id(EMMA)), HashSet::from([9]));
    app.keep_whole(id(EMMA), &name, &never).unwrap();
    fs::remove_file(pc.at("Beach/IMG_1.jpg")).unwrap();
    assert_eq!(app.bytes_of(id(EMMA), &name).unwrap(), 9);
}

#[test]
fn a_box_on_another_pc_still_shows_a_small_copy_of_every_photo() {
    let pc = Pc::new();
    let app = pc.app();
    let small = format!("{}-480.jpg", &name_of(b"the beach")[..21]);
    assert!(!app.keep_small(id(EMMA), &small).unwrap(), "there is none");
    let jpeg = b"\xff\xd8 small \xff\xd9";
    app.put_small_copy(id(EMMA), &small, jpeg).unwrap();
    assert!(app.keep_small(id(EMMA), &small).unwrap());
    assert!(app.keep_small(id(EMMA), &small).unwrap());

    let other = Pc(TempDir::new().unwrap());
    let there = other.app();
    there.copy_in(&pc.at("boxes/Emma")).unwrap();
    let path = there.small_copy(id(EMMA), &small).unwrap().unwrap();
    assert_eq!(fs::read(path).unwrap(), jpeg);
    // The smallest isn't there, and can't be made from anything.
    let smallest = small.replace("480", "160");
    let path = there.small_copy(id(EMMA), &smallest).unwrap().unwrap();
    assert_eq!(fs::read(path).unwrap(), jpeg);

    // One that a power cut left without its end is made again.
    let kept = pc.at("boxes/Emma/media/small").join(&small);
    fs::write(&kept, b"\xff\xd8 sma\0\0\0\0").unwrap();
    assert!(app.keep_small(id(EMMA), &small).unwrap());
    assert_eq!(fs::read(&kept).unwrap(), jpeg);
}
