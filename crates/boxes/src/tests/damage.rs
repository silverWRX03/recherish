//! A box's file that is missing, empty, cut short or wrong.

use std::fs;

use time::Duration;

use crate::Error;
use crate::testing::{EMMA, NOW, Room, a_box, a_box_with, id, names_in, samples};

fn note(note: &str) -> String {
    a_box_with(EMMA, &["Emma"], note)
}

/// Three saves an hour apart, each with a backup.
fn three_saves() -> Room {
    let room = Room::new();
    room.library.create(&note("one"), NOW).unwrap();
    for (n, text) in [(1, "two"), (2, "three")] {
        room.library
            .save(id(EMMA), &note(text), NOW + Duration::hours(n))
            .unwrap();
    }
    room
}

fn kinds_of_damage() -> Vec<(String, Vec<u8>)> {
    let whole = note("three").into_bytes();
    let mut kinds = vec![
        ("empty".to_owned(), Vec::new()),
        ("half written".to_owned(), whole[..whole.len() / 2].to_vec()),
        (
            "all but the last letter".to_owned(),
            whole[..whole.len() - 1].to_vec(),
        ),
        // What a power cut can leave when a program didn't wait for the disk.
        ("only zeros".to_owned(), vec![0; whole.len()]),
        ("not text".to_owned(), vec![0xff, 0xfe, 0x00]),
        (
            "another program's".to_owned(),
            b"{\"hello\":\"world\"}".to_vec(),
        ),
    ];
    for broken in samples().broken {
        if !broken.only_links && !broken.newer {
            kinds.push((broken.what.clone(), broken.text().into_bytes()));
        }
    }
    kinds
}

#[test]
fn the_newest_good_backup_opens_and_the_damaged_file_is_kept() {
    for (what, damage) in kinds_of_damage() {
        let room = three_saves();
        let home = room.boxes().join("Emma");
        fs::write(home.join("project.json"), &damage).unwrap();
        // The newest backup is damaged as well: it is passed over.
        fs::write(home.join("backups/2026-12-22 23-00-00 -0500.json"), "{").unwrap();

        // It is still on the shelf, and looking at the shelf changes nothing.
        let shelf = room.library.list();
        assert_eq!(
            (shelf.boxes.len(), shelf.unreadable.len()),
            (1, 0),
            "{what}"
        );
        assert_eq!(
            fs::read(home.join("project.json")).unwrap(),
            damage,
            "{what}"
        );

        let opened = room.library.open(id(EMMA), NOW).unwrap();
        assert_eq!(opened.project_json, note("two"), "{what}");
        let earlier = opened.earlier.unwrap();
        assert_eq!(earlier.saved_at, NOW + Duration::hours(1), "{what}");
        assert!(!earlier.problems.is_empty(), "{what}");
        let aside = earlier.kept_aside.unwrap();
        assert_eq!(aside, "project damaged 2026-12-22 21-00-00 -0500.json");
        assert_eq!(fs::read(home.join(aside)).unwrap(), damage, "{what}");

        // Put right: from now on it opens as itself.
        let again = room.library.open(id(EMMA), NOW).unwrap();
        assert_eq!(
            (again.project_json, again.earlier.is_none()),
            (note("two"), true),
            "{what}"
        );
    }
}

#[test]
fn a_missing_file_opens_the_newest_backup() {
    let room = three_saves();
    fs::remove_file(room.boxes().join("Emma/project.json")).unwrap();
    let opened = room.library.open(id(EMMA), NOW).unwrap();
    assert_eq!(opened.project_json, note("three"));
    let earlier = opened.earlier.unwrap();
    assert!(earlier.problems.is_empty() && earlier.kept_aside.is_none());
}

#[test]
fn a_save_over_a_damaged_file_keeps_it_too() {
    let room = three_saves();
    let home = room.boxes().join("Emma");
    for name in [
        "project damaged 2026-12-22 21-00-00 -0500.json",
        "project damaged 2026-12-22 21-00-00 -0500 2.json",
    ] {
        fs::write(home.join("project.json"), name).unwrap();
        room.library.save(id(EMMA), &note("four"), NOW).unwrap();
        assert_eq!(fs::read_to_string(home.join(name)).unwrap(), name);
        assert_eq!(
            room.library.open(id(EMMA), NOW).unwrap().project_json,
            note("four")
        );
    }
}

#[test]
fn with_nothing_good_left_the_files_stay_as_they_are() {
    let room = Room::new();
    let home = room.boxes().join("Emma");
    room.library.create(&a_box("Emma"), NOW).unwrap();
    fs::write(home.join("project.json"), "{").unwrap();
    fs::write(home.join("backups/2026-12-22 21-00-00 -0500.json"), "").unwrap();
    let shelf = room.library.list();
    assert!(shelf.boxes.is_empty());
    assert_eq!(shelf.unreadable[0].folder, home);
    assert!(matches!(shelf.unreadable[0].why, Error::Damaged(_)));
    assert!(room.library.open(id(EMMA), NOW).is_err());
    assert_eq!(names_in(&home), ["backups", "project.json"]);
    assert_eq!(fs::read_to_string(home.join("project.json")).unwrap(), "{");
}

/// The app still has the box in its hands: saving it must not be refused.
#[test]
fn an_open_box_is_saved_even_when_all_its_files_are_damaged() {
    let room = Room::new();
    let home = room.boxes().join("Emma");
    room.library.create(&note("one"), NOW).unwrap();
    fs::write(home.join("project.json"), "{").unwrap();
    fs::write(home.join("backups/2026-12-22 21-00-00 -0500.json"), "").unwrap();
    room.library.list();
    room.library.save(id(EMMA), &note("two"), NOW).unwrap();
    let opened = room.library.open(id(EMMA), NOW).unwrap();
    assert_eq!(
        (opened.project_json, opened.earlier.is_none()),
        (note("two"), true)
    );
    let aside = home.join("project damaged 2026-12-22 21-00-00 -0500.json");
    assert_eq!(fs::read_to_string(aside).unwrap(), "{");
}

/// Going back to an older Recherish must not swap a box for an earlier copy of it.
#[test]
fn a_box_from_a_newer_recherish_is_not_damaged() {
    for (old, new) in [
        ("\"schemaVersion\":1", "\"schemaVersion\":2"),
        ("\"quarterTurns\":", "\"sparkle\":true,\"quarterTurns\":"),
    ] {
        let room = three_saves();
        let file = room.boxes().join("Emma/project.json");
        let newer = note("three").replace(old, new);
        fs::write(&file, &newer).unwrap();
        assert!(matches!(
            room.library.list().unreadable[0].why,
            Error::Newer(_)
        ));
        assert!(matches!(
            room.library.open(id(EMMA), NOW),
            Err(Error::Newer(_))
        ));
        assert!(room.library.save(id(EMMA), &note("four"), NOW).is_err());
        assert_eq!(fs::read_to_string(&file).unwrap(), newer);
    }
}

/// A sync program holding the file is not damage.
#[test]
fn a_file_in_use_is_not_replaced() {
    use std::os::windows::fs::OpenOptionsExt;
    let room = three_saves();
    let file = room.boxes().join("Emma/project.json");
    let held = fs::OpenOptions::new()
        .read(true)
        .share_mode(0)
        .open(&file)
        .unwrap();
    assert!(matches!(
        room.library.open(id(EMMA), NOW),
        Err(Error::Io { .. })
    ));
    assert!(matches!(
        room.library.save(id(EMMA), &note("four"), NOW),
        Err(Error::Io { .. })
    ));
    // It keeps its id, even with a copy of it beside it, and its photos can still be shown.
    let copy = room.boxes().join("Emma - Copy");
    fs::create_dir(&copy).unwrap();
    fs::write(copy.join("project.json"), note("copy")).unwrap();
    assert_ne!(room.library.list().boxes[0].id, EMMA);
    assert!(room.library.small_copy(id(EMMA), "a1-160.jpg").is_ok());
    drop(held);
    let opened = room.library.open(id(EMMA), NOW).unwrap();
    assert_eq!(
        (opened.project_json, opened.earlier.is_none()),
        (note("three"), true)
    );
}
