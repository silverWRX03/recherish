//! Boxes from every version that people got (`fixtures/boxes`): each still opens, as it was.

use std::fs;
use std::path::Path;

use serde_json::Value;

use crate::testing::{NOW, Room, id};

#[test]
fn every_box_from_an_earlier_version_still_opens() {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/boxes");
    let files = fs::read_dir(folder).unwrap().map(|e| e.unwrap().path());
    let mut opened = 0;
    for file in files.filter(|f| f.extension().is_some_and(|e| e == "json")) {
        let version = file.file_stem().unwrap().to_str().unwrap();
        let text = fs::read_to_string(&file).unwrap();
        let project: Value = serde_json::from_str(&text).unwrap();
        let project_id = project["projectId"].as_str().unwrap();

        // As it would lie on the family's PC when they get the new version.
        let room = Room::new();
        let there = room.boxes().join("A box");
        fs::create_dir_all(&there).unwrap();
        fs::write(there.join("project.json"), &text).unwrap();

        let shelf = room.library.list();
        assert_eq!(shelf.boxes.len(), 1, "{version}: {:?}", shelf.unreadable);
        let box_id = id(project_id);
        let now = room.library.open(box_id, NOW);
        let now = now.unwrap_or_else(|e| panic!("{version} doesn't open: {e}"));
        assert!(now.earlier.is_none(), "{version}: {:?}", now.earlier);
        assert_eq!(now.project_json, text, "{version}");
        // And the first change to it is saved.
        room.library.save(box_id, &text, NOW).unwrap();
        opened += 1;
    }
    assert!(opened > 0);
}
