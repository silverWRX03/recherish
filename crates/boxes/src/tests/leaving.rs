//! Throwing a box away. The real Recycle Bin is never touched here: a bin of our own stands in.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use crate::testing::{EMMA, NOW, Room, a_box, id, junction, names_in, on_a_stick};
use crate::{Bin, Error};

/// Takes a folder the way the Recycle Bin does: whole, in one move.
struct ABin(PathBuf);

impl Bin for ABin {
    fn take(&self, folder: &Path) -> io::Result<()> {
        fs::rename(folder, &self.0)
    }
}

struct NoBin;

impl Bin for NoBin {
    fn take(&self, _: &Path) -> io::Result<()> {
        Err(io::Error::other("this drive has no Recycle Bin"))
    }
}

struct Forgetful;

impl Bin for Forgetful {
    fn take(&self, _: &Path) -> io::Result<()> {
        Ok(())
    }
}

fn a_room() -> Room {
    let room = Room::new();
    let stick = on_a_stick(&room.dir.path().join("stick"), &a_box("Emma"));
    room.library.copy_in(&stick).unwrap();
    room.library
        .put_small_copy(id(EMMA), "a1-160.jpg", b"small")
        .unwrap();
    room
}

#[test]
fn a_box_goes_into_the_bin_whole_and_can_come_back() {
    let room = a_room();
    let bin = room.dir.path().join("bin");
    room.library
        .throw_away(id(EMMA), &ABin(bin.clone()))
        .unwrap();
    assert!(room.library.list().boxes.is_empty());
    assert!(
        names_in(&room.cache()).is_empty(),
        "its small copies are gone"
    );
    assert!(matches!(
        room.library.open(id(EMMA), NOW),
        Err(Error::NoSuchBox)
    ));
    let small = room.library.put_small_copy(id(EMMA), "a1-160.jpg", b"late");
    assert!(
        small.is_err() && names_in(&room.cache()).is_empty(),
        "nothing brings them back"
    );

    fs::rename(&bin, room.boxes().join("Emma")).unwrap();
    assert_eq!(
        room.library.open(id(EMMA), NOW).unwrap().project_json,
        a_box("Emma")
    );
    assert!(room.library.original(id(EMMA), "a1.jpg").is_ok());
}

#[test]
fn a_box_the_bin_does_not_take_stays() {
    let room = a_room();
    for bin in [&NoBin as &dyn Bin, &Forgetful] {
        let refused = room.library.throw_away(id(EMMA), bin);
        assert!(matches!(refused, Err(Error::NotRecycled(_))));
        assert_eq!(room.library.list().boxes.len(), 1);
        assert!(
            room.library
                .small_copy(id(EMMA), "a1-160.jpg")
                .unwrap()
                .is_some()
        );
    }
}

#[test]
fn removing_for_good_never_follows_a_link_out_of_the_box() {
    let room = a_room();
    let mine = room.dir.path().join("my photos");
    fs::create_dir(&mine).unwrap();
    fs::write(mine.join("wedding.jpg"), "precious").unwrap();
    junction(&room.boxes().join("Emma/media/link"), &mine);
    junction(&room.cache().join(EMMA).join("link"), &mine);
    let photo = room.library.original(id(EMMA), "a1.jpg").unwrap();
    let mut marked = fs::metadata(&photo).unwrap().permissions();
    marked.set_readonly(true);
    fs::set_permissions(&photo, marked).unwrap();

    room.library.remove_for_good(id(EMMA)).unwrap();
    assert!(room.folders().is_empty() && names_in(&room.cache()).is_empty());
    assert_eq!(names_in(&mine), ["wedding.jpg"]);
}

#[test]
fn a_box_half_thrown_away_is_off_the_shelf_and_swept_up() {
    let room = a_room();
    let leaving = room
        .boxes()
        .join(".leaving-6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b");
    fs::rename(room.boxes().join("Emma"), leaving).unwrap();
    // Not ours, whatever it looks like.
    fs::create_dir(room.boxes().join(".leaving-home")).unwrap();
    assert!(room.library.list().boxes.is_empty());
    room.library.sweep();
    assert_eq!(room.folders(), [".leaving-home"]);
}
