//! The list of boxes, and finding one by its id.

use std::fs;
use std::path::PathBuf;

use serde_json::json;

use crate::testing::{
    EMMA, LIAM, NOW, Room, a_box, a_box_with, id, junction, library_in, names_in, place_in, samples,
};
use crate::{Error, Library, Place, Unreadable};

#[test]
fn a_summary_is_what_the_boxes_screen_asks_for() {
    let room = Room::new();
    room.library.create(&a_box("Emma"), NOW).unwrap();
    let summary = serde_json::to_value(&room.library.list().boxes[0]).unwrap();
    assert_eq!(
        summary,
        json!({
            "id": EMMA,
            "title": "For Emma",
            "subjects": ["Emma"],
            "updatedAt": "2026-12-20T21:00:00.000Z",
            "photoCount": 1,
            "movieCount": 0,
            "coverAssetId": "a1",
            "coverTurns": 0,
            "folder": "Emma",
        })
    );
}

#[test]
fn the_cover_is_the_first_photo_that_is_not_left_out() {
    let mut project: serde_json::Value = serde_json::from_str(&a_box("Emma")).unwrap();
    let mut second = project["nodes"][0].clone();
    second["id"] = "n2".into();
    second["assetId"] = "a2".into();
    second["quarterTurns"] = 3.into();
    project["nodes"][0]["groupId"] = "g-out".into();
    project["nodes"].as_array_mut().unwrap().push(second);
    let cover = |project: &serde_json::Value| {
        let room = Room::new();
        room.library.create(&project.to_string(), NOW).unwrap();
        let summary = room.library.list().boxes.remove(0);
        (summary.cover_asset_id, summary.cover_turns)
    };
    assert_eq!(cover(&project), (Some("a2".to_owned()), 3));
    project["nodes"][1]["groupId"] = "g-out".into();
    assert_eq!(
        cover(&project),
        (Some("a1".to_owned()), 0),
        "all left out: the first"
    );
    let empty: serde_json::Value = serde_json::from_str(&samples().good[0].text()).unwrap();
    assert_eq!(cover(&empty), (None, 0));
}

/// A box of nothing but home movies stood there as if it were empty, and an empty box is soon thrown away.
#[test]
fn a_box_of_home_movies_does_not_look_empty() {
    let mut project: serde_json::Value = serde_json::from_str(&a_box("Emma")).unwrap();
    for asset in project["assets"].as_array_mut().unwrap() {
        asset["type"] = "video".into();
        asset["durationSec"] = 9.into();
    }
    project["nodes"][0]["kind"] = "video".into();
    let room = Room::new();
    room.library.create(&project.to_string(), NOW).unwrap();
    let summary = room.library.list().boxes.remove(0);
    assert_eq!((summary.photo_count, summary.movie_count), (0, 1));
    assert_eq!(summary.cover_asset_id.as_deref(), Some("a1"));
}

#[test]
fn boxes_come_last_changed_first() {
    let room = Room::new();
    assert!(
        room.library.list().boxes.is_empty(),
        "before the folder is even made"
    );
    let newer = a_box_with(LIAM, &["Liam"], "").replace(
        "\"updatedAt\":\"2026-12-20T21:00:00.000Z\"",
        "\"updatedAt\":\"2026-12-21T09:00:00.000Z\"",
    );
    room.library.create(&a_box("Emma"), NOW).unwrap();
    room.library.create(&newer, NOW).unwrap();
    let titles: Vec<_> = room
        .library
        .list()
        .boxes
        .into_iter()
        .map(|b| b.title)
        .collect();
    assert_eq!(titles, ["For Liam", "For Emma"]);
}

#[test]
fn what_is_not_a_box_never_breaks_the_list() {
    let room = Room::new();
    room.library.create(&a_box("Emma"), NOW).unwrap();
    let boxes = room.boxes();
    fs::write(boxes.join("shopping.txt"), "milk").unwrap();
    fs::create_dir(boxes.join("New folder")).unwrap();
    fs::create_dir_all(boxes.join("Trip/project.json")).unwrap();
    fs::create_dir(boxes.join("Broken")).unwrap();
    fs::write(boxes.join("Broken/project.json"), "{").unwrap();
    // A box somewhere else, behind a junction.
    let elsewhere = room.dir.path().join("elsewhere");
    fs::create_dir(&elsewhere).unwrap();
    fs::write(
        elsewhere.join("project.json"),
        a_box_with(LIAM, &["Liam"], ""),
    )
    .unwrap();
    junction(&boxes.join("Liam"), &elsewhere);

    let shelf = room.library.list();
    assert_eq!(shelf.boxes.len(), 1);
    let mut unreadable: Vec<_> = shelf.unreadable.into_iter().map(|u| u.folder).collect();
    unreadable.sort();
    assert_eq!(unreadable, [boxes.join("Broken"), boxes.join("Trip")]);
}

#[test]
fn boxes_on_a_drive_that_is_away_are_not_said_to_be_gone() {
    let dir = tempfile::tempdir().unwrap();
    let at = |boxes: PathBuf| Place {
        cache: boxes.join("cache"),
        boxes,
    };
    let away = |place: Place| {
        let shelf = Library::new(place_in(dir.path()), vec![place]).list();
        let kinds = shelf.unreadable.iter();
        kinds
            .map(|u| matches!(u.why, Error::Away))
            .collect::<Vec<_>>()
    };
    let no_drive = ('D'..='Z').map(|d| PathBuf::from(format!("{d}:\\")));
    let Some(no_drive) = no_drive.into_iter().find(|d| !d.exists()) else {
        return;
    };
    assert_eq!(away(at(no_drive.join("Recherish"))), [true]);
    // Where there is a drive, the folder is only not made yet, or was put away by the person.
    assert!(away(at(dir.path().join("Recherish"))).is_empty());
}

#[test]
fn a_folder_renamed_or_swapped_in_explorer_is_found_by_its_id() {
    let room = Room::new();
    let (emma, liam) = (id(EMMA), id(LIAM));
    room.library.create(&a_box("Emma"), NOW).unwrap();
    room.library
        .create(&a_box_with(LIAM, &["Liam"], ""), NOW)
        .unwrap();
    let at = |name: &str| room.boxes().join(name);

    fs::rename(at("Emma"), at("Emma's graduation")).unwrap();
    room.library.save(emma, &a_box("Emily"), NOW).unwrap();
    assert_eq!(room.folders(), ["Emma's graduation", "Liam"]);

    fs::rename(at("Emma's graduation"), at("x")).unwrap();
    fs::rename(at("Liam"), at("Emma's graduation")).unwrap();
    fs::rename(at("x"), at("Liam")).unwrap();
    room.library.save(emma, &a_box("Emma"), NOW).unwrap();
    assert_eq!(
        room.library.open(emma, NOW).unwrap().project_json,
        a_box("Emma")
    );
    let still_liam = a_box_with(LIAM, &["Liam"], "");
    assert_eq!(
        room.library.open(liam, NOW).unwrap().project_json,
        still_liam
    );
}

#[test]
fn a_box_copied_by_hand_gets_an_id_of_its_own() {
    let room = Room::new();
    room.library.create(&a_box("Emma"), NOW).unwrap();
    let (mine, copy) = (room.boxes().join("Emma"), room.boxes().join("Emma - Copy"));
    fs::create_dir_all(copy.join("backups")).unwrap();
    for file in ["project.json", "backups/2026-12-22 21-00-00 -0500.json"] {
        fs::copy(mine.join(file), copy.join(file)).unwrap();
    }

    let shelf = room.library.list();
    assert_eq!((shelf.boxes.len(), shelf.unreadable.len()), (2, 0));
    let other = shelf
        .boxes
        .iter()
        .find(|b| b.folder == "Emma - Copy")
        .unwrap();
    let mine_now = shelf.boxes.iter().find(|b| b.folder == "Emma").unwrap();
    assert_eq!(mine_now.id, EMMA, "the one we know keeps its id");
    assert_ne!(other.id, EMMA);

    // Saving one leaves the other alone, and the copy keeps its own id even from its backup.
    room.library.save(id(EMMA), &a_box("Emily"), NOW).unwrap();
    fs::remove_file(copy.join("project.json")).unwrap();
    let opened = room.library.open(id(&other.id), NOW).unwrap();
    assert_eq!(opened.project_json, a_box("Emma").replace(EMMA, &other.id));
    let again = library_in(room.dir.path()).list();
    assert_eq!(again.boxes.len(), 2);
}

#[test]
fn boxes_kept_somewhere_else_before_still_open() {
    let before = Room::new();
    before.library.create(&a_box("Emma"), NOW).unwrap();
    let now = Room::new();
    let unplugged = Place {
        boxes: "Q:\\nowhere\\boxes".into(),
        cache: "Q:\\nowhere\\cache".into(),
    };
    let others = vec![place_in(before.dir.path()), unplugged];
    let library = Library::new(place_in(now.dir.path()), others);
    library
        .create(&a_box_with(LIAM, &["Liam"], ""), NOW)
        .unwrap();

    let shelf = library.list();
    let away = |u: &Unreadable| matches!(u.why, Error::Away);
    assert_eq!(shelf.boxes.len(), 2);
    assert!(shelf.unreadable.len() == 1 && away(&shelf.unreadable[0]));
    library.save(id(EMMA), &a_box("Emily"), NOW).unwrap();
    library
        .put_small_copy(id(EMMA), "a1-160.jpg", b"small")
        .unwrap();
    assert_eq!(before.folders(), ["Emma"], "it stays where it was");
    assert_eq!(
        names_in(&before.cache()),
        [EMMA],
        "and so do its small copies"
    );
    assert_eq!(now.folders(), ["Liam"]);
}

#[test]
fn a_box_never_takes_the_caches_folder() {
    let room = Room::new();
    let boxes = room.boxes();
    let library = Library::new(
        Place {
            cache: boxes.join("cache"),
            boxes,
        },
        Vec::new(),
    );
    library.create(&a_box("Cache"), NOW).unwrap();
    library
        .put_small_copy(id(EMMA), "a1-160.jpg", b"small")
        .unwrap();
    assert_eq!(room.folders(), ["Cache 2", "cache"]);
    let shelf = library.list();
    assert_eq!((shelf.boxes.len(), shelf.unreadable.len()), (1, 0));
}

#[test]
fn it_can_be_shared_between_threads() {
    fn shared<T: Send + Sync + 'static>() {}
    shared::<Library>();
    let room = Room::new();
    room.library.create(&a_box("Emma"), NOW).unwrap();
    std::thread::scope(|s| {
        for n in 0..4 {
            let library = &room.library;
            s.spawn(move || {
                for i in 0..10 {
                    let text = a_box_with(EMMA, &["Emma"], &format!("{n} {i}"));
                    library.save(id(EMMA), &text, NOW).unwrap();
                    assert_eq!(library.list().boxes.len(), 1);
                }
            });
        }
    });
}
