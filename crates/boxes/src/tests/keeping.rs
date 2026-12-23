//! Making, saving and opening, and how backups roll.

use std::fs;

use time::macros::datetime;
use time::{Duration, OffsetDateTime};

use crate::testing::{EMMA, LIAM, NOW, Room, a_box, a_box_with, id, names_in, samples};
use crate::{Backup, Error};

#[test]
fn a_box_is_a_folder_named_after_its_lid_and_keeps_that_name() {
    let room = Room::new();
    let emma = room.library.create(&a_box("Emma"), NOW).unwrap();
    assert_eq!(emma, id(EMMA));
    room.library
        .create(&a_box_with(LIAM, &["emma"], ""), NOW)
        .unwrap();
    let third = "33333333-2222-4333-8444-555555555555";
    room.library
        .create(&a_box_with(third, &["Mom", "Dad"], ""), NOW)
        .unwrap();
    assert_eq!(room.folders(), ["Emma", "Mom and Dad", "emma 2"]);

    // The lid is written again; the folder stays.
    let renamed = a_box("Emily");
    room.library.save(emma, &renamed, NOW).unwrap();
    assert_eq!(room.library.open(emma, NOW).unwrap().project_json, renamed);
    assert_eq!(room.folders(), ["Emma", "Mom and Dad", "emma 2"]);
}

#[test]
fn anything_by_that_name_already_is_left_alone() {
    let room = Room::new();
    fs::create_dir_all(room.boxes().join("Emma")).unwrap();
    fs::write(room.boxes().join("Emma 2"), "a file").unwrap();
    room.library.create(&a_box("Emma"), NOW).unwrap();
    assert_eq!(room.folders(), ["Emma", "Emma 2", "Emma 3"]);
    assert!(names_in(&room.boxes().join("Emma")).is_empty());
}

#[test]
fn a_file_is_written_exactly_as_it_comes() {
    let room = Room::new();
    let text = format!(
        "{}\n",
        a_box("Emma").replace("\"seed\":42", "\"seed\" : 42")
    );
    room.library.create(&text, NOW).unwrap();
    let file = room.boxes().join("Emma/project.json");
    assert_eq!(fs::read_to_string(&file).unwrap(), text);
    assert_eq!(room.library.open(id(EMMA), NOW).unwrap().project_json, text);
}

#[test]
fn nothing_that_fails_its_check_is_written() {
    let room = Room::new();
    let good = a_box("Emma");
    room.library.create(&good, NOW).unwrap();
    for broken in samples().broken.iter().filter(|b| !b.only_links) {
        let text = broken.text();
        let refused = room.library.save(id(EMMA), &text, NOW);
        let as_it_should = match refused {
            Err(Error::Newer(_)) => broken.newer,
            Err(Error::Invalid(_)) => !broken.newer,
            _ => false,
        };
        assert!(as_it_should, "{}", broken.what);
        assert!(room.library.create(&text, NOW).is_err());
    }
    let wrong_box = room
        .library
        .save(id(EMMA), &a_box_with(LIAM, &["Liam"], ""), NOW);
    assert!(matches!(wrong_box, Err(Error::AnotherBox)));
    assert!(matches!(
        room.library.create(&good, NOW),
        Err(Error::AlreadyHere)
    ));
    assert_eq!(room.library.open(id(EMMA), NOW).unwrap().project_json, good);
    assert_eq!(room.folders(), ["Emma"]);

    let liam = id(LIAM);
    assert!(matches!(
        room.library.open(liam, NOW),
        Err(Error::NoSuchBox)
    ));
    let unknown = room
        .library
        .save(liam, &a_box_with(LIAM, &["Liam"], ""), NOW);
    assert!(matches!(unknown, Err(Error::NoSuchBox)));
}

#[test]
fn a_box_marked_read_only_can_still_be_saved() {
    let room = Room::new();
    room.library.create(&a_box("Emma"), NOW).unwrap();
    let file = room.boxes().join("Emma/project.json");
    let mut marked = fs::metadata(&file).unwrap().permissions();
    marked.set_readonly(true);
    fs::set_permissions(&file, marked).unwrap();
    room.library.save(id(EMMA), &a_box("Emily"), NOW).unwrap();
    assert_eq!(fs::read_to_string(&file).unwrap(), a_box("Emily"));
}

/// A month of evenings: an hour each, from eight to nine, saving every five minutes.
#[test]
fn backups_roll_over_a_month() {
    let room = Room::new();
    let emma = id(EMMA);
    let text = |t: OffsetDateTime| a_box_with(EMMA, &["Emma"], &t.to_string());
    let first = datetime!(2026-11-25 20:00 -5);
    let mut saves: Vec<OffsetDateTime> = Vec::new();
    for day in 0..30 {
        for five in 0..=12 {
            saves.push(first + Duration::days(day) + Duration::minutes(5) * five);
        }
    }
    let folder = room.boxes().join("Emma/backups");
    let mut made: Vec<OffsetDateTime> = Vec::new();
    for (i, &now) in saves.iter().enumerate() {
        let backup = if i == 0 {
            room.library.create(&text(now), now).unwrap();
            Backup::Made
        } else {
            room.library.save(emma, &text(now), now).unwrap().backup
        };
        // Every other save, since they come every five minutes; and the first of each evening.
        let due = now.minute() % 10 == 0;
        assert_eq!(matches!(backup, Backup::Made), due, "{now}");
        if due {
            made.push(now);
        }
        let expected: Vec<String> = made
            .iter()
            .enumerate()
            .filter(|(i, t)| {
                let one_of_the_last_20 = i + 20 >= made.len();
                let first_of_one_of_the_last_14_days =
                    (t.hour(), t.minute()) == (20, 0) && (now.date() - t.date()).whole_days() < 14;
                one_of_the_last_20 || first_of_one_of_the_last_14_days
            })
            .map(|(_, t)| {
                format!(
                    "{} {:02}-{:02}-00 -0500.json",
                    t.date(),
                    t.hour(),
                    t.minute()
                )
            })
            .collect();
        assert_eq!(names_in(&folder), expected, "after the save at {now}");
    }

    // By hand, for the last evening (24 December). Seven a night: all of the 24th and the 23rd, six
    // of the 22nd, and the first of each day from the 11th to the 22nd.
    let last = names_in(&folder);
    assert_eq!(last.len(), 7 + 7 + 6 + 12);
    assert_eq!(last[0], "2026-12-11 20-00-00 -0500.json");
    assert_eq!(last[11], "2026-12-22 20-00-00 -0500.json");
    assert_eq!(last[12], "2026-12-22 20-10-00 -0500.json");
    assert_eq!(last[31], "2026-12-24 21-00-00 -0500.json");
    // Each holds the save it is named after.
    let kept = fs::read_to_string(folder.join(&last[0])).unwrap();
    assert_eq!(kept, text(datetime!(2026-12-11 20:00 -5)));
}

#[test]
fn backups_leave_other_files_alone() {
    let room = Room::new();
    room.library.create(&a_box("Emma"), NOW).unwrap();
    let folder = room.boxes().join("Emma/backups");
    fs::write(folder.join("before the party.json"), "mine").unwrap();
    for n in 1..60 {
        let now = NOW + Duration::days(n);
        room.library.save(id(EMMA), &a_box("Emma"), now).unwrap();
    }
    let names = names_in(&folder);
    assert_eq!(names.len(), 21);
    assert_eq!(names.last().unwrap(), "before the party.json");
}

#[test]
fn a_save_stands_when_its_backup_cannot_be_made() {
    let room = Room::new();
    room.library.create(&a_box("Emma"), NOW).unwrap();
    let folder = room.boxes().join("Emma/backups");
    fs::remove_dir_all(&folder).unwrap();
    fs::write(&folder, "in the way").unwrap();
    let saved = room.library.save(id(EMMA), &a_box("Emily"), NOW).unwrap();
    assert!(matches!(saved.backup, Backup::Failed(_)));
    assert_eq!(
        room.library.open(id(EMMA), NOW).unwrap().project_json,
        a_box("Emily")
    );
}
