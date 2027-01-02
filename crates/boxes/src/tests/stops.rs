//! A crash or a power cut at every single step. The work is done in a process of its own that ends
//! at that step with nothing tidied up, and what it left on the disk is opened here.

use std::fs;
use std::io;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Command, exit};
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use tempfile::TempDir;
use time::Duration;

use crate::disk::Disk;
use crate::testing::{
    EMMA, NOW, a_box, a_box_with, id, library_in, names_in, on_a_stick, place_in,
};
use crate::tests::lying::{app_in, lies, name_of, piece as lying_in};
use crate::{Error, Kept, Library, Lies, Note};

/// How long somebody speaks, in quarters of a second.
const PIECES: u8 = 5;

fn piece(n: u8) -> Vec<u8> {
    [n, 1].repeat(12_000)
}

/// Long enough to be read in several pieces.
static MOVIE: [u8; 6_000_000] = [7; 6_000_000];

fn where_it_lies(dir: &Path) -> Lies {
    lies(&MOVIE, vec![lying_in(dir.join("swimming.jpg"), None)])
}

const STOPPED: i32 = 77;
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

fn old() -> String {
    a_box("Emma")
}

fn new() -> String {
    a_box_with(EMMA, &["Emma"], "First day of school. She waved.")
}

fn work(name: &str, library: &Library, dir: &Path) -> Result<(), Error> {
    // Late enough for a backup, and for the oldest to be let go.
    let later = NOW + Duration::days(20);
    match name {
        "save" => library.save(id(EMMA), &new(), later).map(drop),
        "open" => library.open(id(EMMA), later).map(drop),
        "create" => library.create(&new(), later).map(drop),
        "copy in" => library.copy_in(&dir.join("stick/Emma")).map(drop),
        "keep" => library
            .keep_whole(id(EMMA), &name_of(&MOVIE), &|| false)
            .map(drop),
        "speak" => {
            let note = Note {
                node_id: "n1".to_owned(),
                after_ms: None,
                original_name: None,
            };
            let mut voice = library.begin_message(id(EMMA), &note)?;
            for n in 0..PIECES {
                voice.add(&piece(n))?;
                // How far they were told that it is safe.
                fs::write(dir.join("safe.txt"), (n + 1).to_string()).unwrap();
            }
            voice.finish().map(drop)
        }
        _ => unreachable!("{name}"),
    }
}

/// Not a test by itself: the process that is stopped.
#[test]
fn the_process_that_stops() {
    let Ok(name) = std::env::var("BOXES_WORK") else {
        return;
    };
    let stop_at: usize = std::env::var("BOXES_STOP_AT").unwrap().parse().unwrap();
    let dir = std::path::PathBuf::from(std::env::var_os("BOXES_DIR").unwrap());
    let steps = AtomicUsize::new(0);
    let hook = move |_: &str| {
        if steps.fetch_add(1, Ordering::SeqCst) == stop_at {
            // No unwinding, so nothing that tidies up gets to run.
            exit(STOPPED);
        }
        Ok(())
    };
    let disk = Disk {
        hook: Some(Arc::new(hook)),
        ..Disk::default()
    };
    let library = app_in(&dir, disk);
    work(&name, &library, &dir).unwrap();
}

/// Sets the scene, does the work up to a step, stops, and looks; then the same for the next step,
/// until the work gets to its end. `look` is told whether it did.
fn stopped_everywhere(name: &str, set: impl Fn(&Path), look: impl Fn(&Path, bool, &str)) {
    for stop_at in 0.. {
        let dir = TempDir::new().unwrap();
        set(dir.path());
        let child = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "tests::stops::the_process_that_stops"])
            .env("BOXES_WORK", name)
            .env("BOXES_STOP_AT", stop_at.to_string())
            .env("BOXES_DIR", dir.path())
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .unwrap();
        let finished = match child.status.code() {
            Some(0) => true,
            Some(STOPPED) => false,
            code => panic!("{code:?}: {}", String::from_utf8_lossy(&child.stdout)),
        };
        look(
            dir.path(),
            finished,
            &format!("{name}, stopped at step {stop_at}"),
        );
        if finished {
            assert!(stop_at >= 6, "{name}: only {stop_at} steps");
            return;
        }
    }
}

/// Emma's box with 21 backups, so that the next one lets an old one go.
fn a_box_with_a_past(dir: &Path) {
    let library = library_in(dir);
    library.create(&old(), NOW).unwrap();
    for n in 1..=20 {
        library
            .save(id(EMMA), &old(), NOW + Duration::minutes(10) * n)
            .unwrap();
    }
}

#[test]
fn a_save_leaves_the_old_box_or_the_new_one() {
    stopped_everywhere("save", a_box_with_a_past, |dir, finished, at| {
        let library = library_in(dir);
        assert_eq!(library.list().boxes.len(), 1, "{at}");
        let opened = library.open(id(EMMA), NOW).unwrap();
        assert!(
            opened.earlier.is_none(),
            "{at}: the box's own file is whole"
        );
        let text = opened.project_json;
        assert!(text == new() || (text == old() && !finished), "{at}");

        // The next start clears what was left, and the next save goes through.
        library.sweep();
        library
            .save(id(EMMA), &new(), NOW + Duration::days(21))
            .unwrap();
        assert_eq!(
            library.open(id(EMMA), NOW).unwrap().project_json,
            new(),
            "{at}"
        );
        let home = dir.join("boxes/Emma");
        assert_eq!(names_in(&home), ["backups", "project.json"], "{at}");
        let halves = names_in(&home.join("backups"));
        assert!(
            halves.iter().all(|n| n.ends_with("00.json")),
            "{at}: {halves:?}"
        );
    });
}

#[test]
fn a_save_that_the_disk_refuses_leaves_the_old_box_or_the_new_one() {
    for refuse_at in 0.. {
        let dir = TempDir::new().unwrap();
        a_box_with_a_past(dir.path());
        let steps = AtomicUsize::new(0);
        let hook = move |_: &str| match steps.fetch_add(1, Ordering::SeqCst) == refuse_at {
            true => Err(io::ErrorKind::StorageFull.into()),
            false => Ok(()),
        };
        let disk = Disk {
            hook: Some(Arc::new(hook)),
            ..Disk::default()
        };
        let library = Library::on(disk, place_in(dir.path()), Vec::new());
        let done = work("save", &library, dir.path());

        let opened = library_in(dir.path()).open(id(EMMA), NOW).unwrap();
        assert!(opened.earlier.is_none());
        let text = opened.project_json;
        match done {
            Ok(()) => assert_eq!(text, new(), "refused at {refuse_at}"),
            Err(e) => {
                assert!(matches!(e, Error::NoRoom), "{e:?}");
                assert!(text == new() || text == old());
            }
        }
        let home = names_in(&dir.path().join("boxes/Emma"));
        assert_eq!(
            home,
            ["backups", "project.json"],
            "nothing half written stays"
        );
        if refuse_at > 20 {
            return;
        }
    }
}

#[test]
fn putting_a_damaged_box_right_never_loses_either_copy() {
    let damaged = "{\"schemaVersion\":1,\"projec";
    let set = |dir: &Path| {
        a_box_with_a_past(dir);
        fs::write(dir.join("boxes/Emma/project.json"), damaged).unwrap();
    };
    stopped_everywhere("open", set, |dir, finished, at| {
        let home = dir.join("boxes/Emma");
        let opened = library_in(dir).open(id(EMMA), NOW).unwrap();
        assert_eq!(opened.project_json, old(), "{at}");
        assert!(
            !finished || opened.earlier.is_none(),
            "{at}: put right the first time"
        );
        let aside: Vec<String> = names_in(&home)
            .into_iter()
            .filter(|n| n.starts_with("project damaged"))
            .collect();
        assert_eq!(aside.len(), 1, "{at}");
        assert_eq!(
            fs::read_to_string(home.join(&aside[0])).unwrap(),
            damaged,
            "{at}"
        );
    });
}

#[test]
fn a_new_box_is_there_whole_or_not_at_all() {
    stopped_everywhere(
        "create",
        |_| {},
        |dir, finished, at| {
            let library = library_in(dir);
            library.sweep();
            let shelf = library.list();
            assert!(shelf.unreadable.is_empty(), "{at}");
            if shelf.boxes.is_empty() {
                assert!(!finished, "{at}");
                assert!(
                    names_in(&dir.join("boxes")).is_empty(),
                    "{at}: nothing left behind"
                );
                library.create(&new(), NOW).unwrap();
            }
            assert_eq!(
                names_in(&dir.join("boxes")),
                ["Emma"],
                "{at}: the name is still free"
            );
            let opened = library.open(id(EMMA), NOW).unwrap();
            assert_eq!(
                (opened.project_json, opened.earlier.is_none()),
                (new(), true),
                "{at}"
            );
        },
    );
}

#[test]
fn a_box_half_copied_in_is_never_a_box() {
    for already_here in [false, true] {
        let set = |dir: &Path| {
            on_a_stick(&dir.join("stick"), &old());
            if already_here {
                library_in(dir).create(&new(), NOW).unwrap();
            }
        };
        stopped_everywhere("copy in", set, |dir, finished, at| {
            let library = library_in(dir);
            let before = usize::from(already_here);
            // Listed both before and after what was left is cleared away.
            let seen = library.list().boxes.len();
            library.sweep();
            let shelf = library.list();
            assert_eq!(
                (shelf.boxes.len(), shelf.unreadable.len()),
                (seen, 0),
                "{at}"
            );
            assert_eq!(
                names_in(&dir.join("boxes")).len(),
                seen,
                "{at}: nothing left behind"
            );
            assert!(seen == before + 1 || (seen == before && !finished), "{at}");

            if already_here {
                let mine = library.open(id(EMMA), NOW).unwrap();
                assert_eq!(
                    mine.project_json,
                    new(),
                    "{at}: the box that was here is untouched"
                );
            }
            let name = if already_here { "Emma (copy)" } else { "Emma" };
            if seen == before {
                library.copy_in(&dir.join("stick/Emma")).unwrap();
            }
            let copy = dir.join("boxes").join(name);
            assert_eq!(
                fs::read(copy.join("media/originals/a1.jpg")).unwrap(),
                b"a photo",
                "{at}"
            );
            assert_eq!(names_in(&copy.join("backups")).len(), 1, "{at}");
        });
    }
}

#[test]
fn what_was_said_before_a_power_cut_is_found_on_its_photo() {
    let set = |dir: &Path| {
        library_in(dir).create(&old(), NOW).unwrap();
    };
    stopped_everywhere("speak", set, |dir, finished, at| {
        let safe = fs::read_to_string(dir.join("safe.txt")).map_or(0, |n| n.parse().unwrap());
        assert!(safe == PIECES || !finished, "{at}");
        let library = library_in(dir);
        library.sweep();
        let found = library.messages_found(id(EMMA)).unwrap();
        assert_eq!(library.messages_found(id(EMMA)).unwrap(), found, "{at}");
        let Some(said) = found.first() else {
            // Stopped before the first piece was safe.
            assert_eq!(safe, 0, "{at}");
            return;
        };
        assert_eq!((found.len(), said.note.node_id.as_str()), (1, "n1"), "{at}");
        let path = library.original(id(EMMA), &said.original.file_name);
        let wav = fs::read(path.unwrap()).unwrap();
        // Nothing that was safe is missing, and what comes after it is what was said next.
        let all: Vec<u8> = (0..PIECES).flat_map(piece).collect();
        let sound = &wav[44..];
        assert!(sound.len() >= usize::from(safe) * 24_000, "{at}");
        assert!(all.starts_with(sound), "{at}");
        let left = names_in(&dir.join("boxes/Emma/media/originals"));
        assert_eq!(left, [said.original.file_name.as_str()], "{at}");
    });
}

#[test]
fn a_photo_half_copied_in_is_never_taken_for_a_whole_one() {
    let set = |dir: &Path| {
        fs::write(dir.join("swimming.jpg"), &MOVIE[..]).unwrap();
        let library = app_in(dir, Disk::default());
        library.create(&old(), NOW).unwrap();
        let lies = vec![where_it_lies(dir)];
        library.remember(id(EMMA), lies).unwrap();
    };
    stopped_everywhere("keep", set, |dir, finished, at| {
        let library = app_in(dir, Disk::default());
        let name = name_of(&MOVIE);
        let in_box = library.is_in_box(id(EMMA), &name).unwrap();
        assert!(in_box || !finished, "{at}");
        // Whole, wherever it is read.
        let path = library.original(id(EMMA), &name).unwrap();
        assert!(fs::read(path).unwrap() == MOVIE, "{at}");
        library.sweep();
        let folder = dir.join("boxes/Emma/media/originals");
        assert_eq!(names_in(&folder).len(), usize::from(in_box), "{at}");

        // It goes on where it was.
        let kept = library.keep_whole(id(EMMA), &name, &|| false).unwrap();
        assert_eq!(kept == Kept::There, in_box, "{at}");
        assert_eq!(names_in(&folder), [name], "{at}");
        assert!(fs::read(dir.join("swimming.jpg")).unwrap() == MOVIE, "{at}");
    });
}
