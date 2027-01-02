//! Originals and small copies.

use std::fs;
use std::io::Write;

use crate::testing::{EMMA, LIAM, NOW, Room, a_box, hold, id, junction, names_in};
use crate::{BoxId, Error};

// SHA-256 of "a photo", worked out elsewhere.
const HASH: &str = "d4e24d749a4fe2f161af2de913c0402b04e3ae287dafd0f9dbfa4a5c56c69285";

fn name() -> String {
    format!("a{}.jpg", &HASH[..20])
}

fn a_room() -> Room {
    let room = Room::new();
    room.library.create(&a_box("Emma"), NOW).unwrap();
    room
}

#[test]
fn an_original_is_written_once_under_the_name_its_contents_give_it() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    let put = library
        .put_original(emma, &name(), &mut &b"a photo"[..])
        .unwrap();
    assert_eq!(
        (put.file_name.as_str(), put.content_hash.as_str()),
        (name().as_str(), HASH)
    );
    assert_eq!((put.size, put.already_there), (7, false));
    let path = library.original(emma, &name()).unwrap();
    assert_eq!(path, room.boxes().join("Emma/media/originals").join(name()));
    assert_eq!(fs::read(&path).unwrap(), b"a photo");

    let written = fs::metadata(&path).unwrap().modified().unwrap();
    assert!(
        library
            .put_original(emma, &name(), &mut &b"a photo"[..])
            .unwrap()
            .already_there
    );
    assert_eq!(fs::metadata(&path).unwrap().modified().unwrap(), written);

    // Another photo can't take its place, or a name that isn't its own.
    let other = library.put_original(emma, &name(), &mut &b"another"[..]);
    assert!(matches!(other, Err(Error::WrongFingerprint)));
    assert_eq!(fs::read(&path).unwrap(), b"a photo");
    assert_eq!(
        names_in(path.parent().unwrap()),
        [name()],
        "nothing half done stays"
    );
}

#[test]
fn an_original_can_come_in_pieces() {
    let room = a_room();
    let mut movie = room.library.begin_original(id(EMMA)).unwrap();
    for piece in [&b"a "[..], b"ph", b"oto"] {
        movie.write_all(piece).unwrap();
    }
    assert_eq!(movie.finish("JPG").unwrap().file_name, name());

    let mut dropped = room.library.begin_original(id(EMMA)).unwrap();
    dropped.write_all(b"half of").unwrap();
    drop(dropped);
    let odd = room
        .library
        .begin_original(id(EMMA))
        .unwrap()
        .finish("jpg/../../x");
    assert!(matches!(odd, Err(Error::NotAName)));
    assert_eq!(
        names_in(&room.boxes().join("Emma/media/originals")),
        [name()]
    );
}

#[test]
fn a_photo_half_added_when_the_pc_stopped_is_swept_away() {
    let room = a_room();
    let folder = room.boxes().join("Emma/media/originals");
    let mut movie = room.library.begin_original(id(EMMA)).unwrap();
    movie.write_all(b"half").unwrap();
    std::mem::forget(movie); // The file stays open here, so another stands in for it below.
    let left = ".incoming-6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b.part";
    fs::write(folder.join(left), "half").unwrap();
    // As crates/indexer names its own.
    fs::write(folder.join(".adding-7-0.part"), "half").unwrap();
    fs::write(folder.join("mine.part"), "not ours").unwrap();
    room.library.sweep();
    let names = names_in(&folder);
    assert!(!names.contains(&left.to_owned()) && names.contains(&"mine.part".to_owned()));
    assert!(!names.iter().any(|n| n.starts_with(".adding-")));
}

#[test]
fn the_folder_for_photos_is_there_when_it_is_asked_for() {
    let room = a_room();
    // Nothing is to go in yet: then it is only said where that would be.
    let media = room.boxes().join("Emma/media");
    let (asked, _) = room.library.folders(id(EMMA), false).unwrap();
    assert!(!media.exists());
    let (originals, cache) = room.library.folders(id(EMMA), true).unwrap();
    assert_eq!(originals, media.join("originals"));
    assert_eq!(asked, originals);
    assert!(originals.is_dir());
    assert!(!cache.starts_with(room.boxes().join("Emma")));
    assert!(matches!(
        room.library.folders(BoxId::fresh(), true),
        Err(Error::NoSuchBox)
    ));
}

#[test]
fn names_from_the_page_never_lead_out_of_the_box() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    fs::create_dir_all(room.boxes().join("Emma/media/originals")).unwrap();
    for name in [
        "../../project.json",
        "..\\..\\project.json",
        "project.json:x",
        "C:\\a.jpg",
        "nul.jpg",
    ] {
        assert!(
            matches!(library.original(emma, name), Err(Error::NotAName)),
            "{name}"
        );
        assert!(
            matches!(library.small_copy(emma, name), Err(Error::NotAName)),
            "{name}"
        );
        assert!(
            matches!(
                library.put_small_copy(emma, name, b""),
                Err(Error::NotAName)
            ),
            "{name}"
        );
        let put = library.put_original(emma, name, &mut &b""[..]);
        assert!(matches!(put, Err(Error::NotAName)), "{name}");
    }
    assert!(matches!(
        library.original(emma, "a1.jpg"),
        Err(Error::NoSuchFile)
    ));
    assert!(matches!(
        library.original(id(LIAM), "a1.jpg"),
        Err(Error::NoSuchBox)
    ));
}

#[test]
fn a_box_with_a_link_for_a_folder_reads_and_writes_nothing_through_it() {
    let room = a_room();
    let private = room.dir.path().join("private");
    fs::create_dir(&private).unwrap();
    fs::write(private.join("a1.jpg"), "private").unwrap();
    fs::create_dir(room.boxes().join("Emma/media")).unwrap();
    junction(&room.boxes().join("Emma/media/originals"), &private);
    let (library, emma) = (&room.library, id(EMMA));
    assert!(matches!(
        library.original(emma, "a1.jpg"),
        Err(Error::NoSuchFile)
    ));
    let put = library.put_original(emma, &name(), &mut &b"a photo"[..]);
    assert!(matches!(put, Err(Error::Link)));
    for to_copy in [true, false] {
        let folders = library.folders(emma, to_copy);
        assert!(matches!(folders, Err(Error::Link)));
    }
    library.sweep();
    assert_eq!(names_in(&private), ["a1.jpg"]);
}

#[test]
fn a_small_copy_somebody_reads_is_put_down_when_they_are_done() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    let put = |bytes: &[u8]| library.put_small_copy(emma, "a1-160.jpg", bytes);
    put(b"small").unwrap();
    let path = room.cache().join(EMMA).join("a1-160.jpg");
    // Longer than a moment.
    let reads = hold(&path, true, 1500);
    put(b"smaller").unwrap();
    assert_eq!(fs::read(path).unwrap(), b"smaller");
    assert_eq!(names_in(&room.cache().join(EMMA)), ["a1-160.jpg"]);
    reads.join().unwrap();
}

#[test]
fn small_copies_can_always_be_made_again() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    assert_eq!(
        library.small_copy(emma, "a1-160.jpg").unwrap(),
        None,
        "no cache at all yet"
    );
    library
        .put_small_copy(emma, "a1-160.jpg", b"small")
        .unwrap();
    library
        .put_small_copy(emma, "a1-160.jpg", b"smaller")
        .unwrap();
    let path = library.small_copy(emma, "a1-160.jpg").unwrap().unwrap();
    assert_eq!(path, room.cache().join(EMMA).join("a1-160.jpg"));
    assert_eq!(fs::read(path).unwrap(), b"smaller");
    assert_eq!(names_in(&room.cache().join(EMMA)), ["a1-160.jpg"]);

    fs::remove_dir_all(room.cache()).unwrap();
    assert_eq!(library.small_copy(emma, "a1-160.jpg").unwrap(), None);
    library.save(emma, &a_box("Emma"), NOW).unwrap();
    library
        .put_small_copy(emma, "a1-160.jpg", b"again")
        .unwrap();
    assert!(library.small_copy(emma, "a1-160.jpg").unwrap().is_some());
    assert!(matches!(
        library.put_small_copy(id(LIAM), "a1-160.jpg", b""),
        Err(Error::NoSuchBox)
    ));
}
