//! Copying a box folder in from elsewhere (S8).

use std::fs;

use crate::Error;
use crate::testing::{EMMA, NOW, Room, a_box, a_box_with, id, junction, names_in, on_a_stick};

#[test]
fn a_box_from_a_stick_comes_with_everything_in_it() {
    let room = Room::new();
    let stick = on_a_stick(&room.dir.path().join("stick"), &a_box("Emma"));
    fs::write(stick.join("project.json.new"), "{ half").unwrap();
    let leftover = ".incoming-6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b.part";
    fs::write(stick.join("media/originals").join(leftover), "half").unwrap();
    let mut marked = fs::metadata(stick.join("project.json"))
        .unwrap()
        .permissions();
    marked.set_readonly(true);
    fs::set_permissions(stick.join("project.json"), marked).unwrap();

    let arrived = room.library.copy_in(&stick).unwrap();
    assert_eq!((arrived.id, arrived.second), (id(EMMA), false));
    assert_eq!(arrived.folder, room.boxes().join("Emma"));
    assert_eq!(
        names_in(&arrived.folder),
        ["backups", "media", "project.json", "read me.txt"]
    );
    assert_eq!(
        names_in(&arrived.folder.join("media/originals")),
        ["a1.jpg"]
    );
    let date = |f: &std::path::Path| fs::metadata(f).unwrap().modified().unwrap();
    let photo = "media/originals/a1.jpg";
    assert_eq!(date(&arrived.folder.join(photo)), date(&stick.join(photo)));

    // The stick can go, and the box is a box like any other.
    room.library.save(id(EMMA), &a_box("Emily"), NOW).unwrap();
    assert_eq!(
        fs::read_to_string(stick.join("project.json")).unwrap(),
        a_box("Emma")
    );
}

#[test]
fn a_box_already_here_comes_as_a_second_one() {
    let room = Room::new();
    let mine = a_box_with(EMMA, &["Emma"], "mine");
    room.library.create(&mine, NOW).unwrap();
    let stick = on_a_stick(&room.dir.path().join("stick"), &a_box("Emma"));

    let one = room.library.copy_in(&stick).unwrap();
    let two = room.library.copy_in(&stick).unwrap();
    assert!(one.second && two.second);
    assert_eq!(room.folders(), ["Emma", "Emma (copy)", "Emma (copy) 2"]);
    assert_eq!(room.library.list().boxes.len(), 3);
    assert!(one.id != id(EMMA) && two.id != id(EMMA) && one.id != two.id);

    assert_eq!(room.library.open(id(EMMA), NOW).unwrap().project_json, mine);
    let copy = room.library.open(one.id, NOW).unwrap().project_json;
    assert_eq!(
        copy,
        a_box("Emma").replace(EMMA, &one.id.to_string()),
        "only the id is new"
    );
    // Its backups are its own too.
    fs::write(one.folder.join("project.json"), "").unwrap();
    assert!(room.library.open(one.id, NOW).unwrap().earlier.is_some());
    // And its photos, under its own id.
    assert!(room.library.original(one.id, "a1.jpg").is_ok());
}

#[test]
fn another_box_for_someone_of_the_same_name_is_not_a_copy() {
    let room = Room::new();
    let other = "33333333-2222-4333-8444-555555555555";
    room.library
        .create(&a_box_with(other, &["Emma"], ""), NOW)
        .unwrap();
    let stick = on_a_stick(&room.dir.path().join("stick"), &a_box("Emma"));
    assert!(!room.library.copy_in(&stick).unwrap().second);
    assert_eq!(room.folders(), ["Emma", "Emma 2"]);
}

#[test]
fn a_damaged_box_from_a_stick_opens_its_backup() {
    let room = Room::new();
    let stick = on_a_stick(&room.dir.path().join("stick"), &a_box("Emma"));
    fs::write(stick.join("project.json"), "{ cut sh").unwrap();
    let arrived = room.library.copy_in(&stick).unwrap();
    let opened = room.library.open(arrived.id, NOW).unwrap();
    assert_eq!(opened.project_json, a_box("Emma"));
    assert!(opened.earlier.unwrap().kept_aside.is_some());
}

#[test]
fn what_is_not_a_box_is_not_copied() {
    let room = Room::new();
    let photos = room.dir.path().join("photos");
    fs::create_dir(&photos).unwrap();
    fs::write(photos.join("a.jpg"), "a photo").unwrap();
    assert!(matches!(room.library.copy_in(&photos), Err(Error::NotABox)));
    assert!(matches!(
        room.library.copy_in(&photos.join("a.jpg")),
        Err(Error::NotABox)
    ));
    assert!(matches!(
        room.library.copy_in(&photos.join("gone")),
        Err(Error::NotABox)
    ));
    fs::write(photos.join("project.json"), "{").unwrap();
    assert!(matches!(
        room.library.copy_in(&photos),
        Err(Error::Damaged(_))
    ));
    assert!(room.folders().is_empty(), "nothing is left behind");
}

#[test]
fn links_are_not_followed_on_the_way_in() {
    let room = Room::new();
    let stick = on_a_stick(&room.dir.path().join("stick"), &a_box("Emma"));
    let private = room.dir.path().join("private");
    fs::create_dir(&private).unwrap();
    fs::write(private.join("diary.txt"), "secret").unwrap();
    junction(&stick.join("media/more"), &private);
    // A circle, which would never end.
    junction(&stick.join("media/around"), &stick);

    let arrived = room.library.copy_in(&stick).unwrap();
    assert_eq!(arrived.links_left_out, 2);
    assert_eq!(names_in(&arrived.folder.join("media")), ["originals"]);
}
