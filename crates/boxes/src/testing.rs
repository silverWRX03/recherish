//! What the tests share: the sample boxes made from the TypeScript side, and a library in a
//! temporary folder.

use std::fs::{self, File};
use std::os::windows::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use serde::Deserialize;
use serde_json::Value;
use tempfile::TempDir;
use time::OffsetDateTime;
use time::macros::datetime;

use crate::{BoxId, Library, Place};

pub const NOW: OffsetDateTime = datetime!(2026-12-22 21:00 -5);
pub const EMMA: &str = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
pub const LIAM: &str = "11111111-2222-4333-8444-555555555555";

#[derive(Deserialize)]
pub struct Samples {
    pub good: Vec<Sample>,
    pub broken: Vec<Sample>,
}

#[derive(Deserialize)]
pub struct Sample {
    pub what: String,
    #[serde(default, rename = "onlyLinks")]
    pub only_links: bool,
    /// Not broken at all: a later Recherish made it.
    #[serde(default)]
    pub newer: bool,
    #[serde(rename = "box")]
    contents: Value,
}

impl Sample {
    pub fn text(&self) -> String {
        self.contents.to_string()
    }
}

/// Written by `npm run gen:schema`; a test there fails when it is stale.
pub fn samples() -> Samples {
    let text = include_str!("../../../packages/schema/json-schema/project.v1.samples.json");
    serde_json::from_str(text).unwrap()
}

/// Emma's box, with one print in it, for someone of this name.
pub fn a_box(name: &str) -> String {
    a_box_with(EMMA, &[name], "First day of school.")
}

pub fn a_box_with(id: &str, names: &[&str], note: &str) -> String {
    let mut sample = samples().good.remove(1).contents;
    sample["projectId"] = id.into();
    sample["meta"]["title"] = format!("For {}", names.join(" and ")).into();
    sample["meta"]["subjects"] = names.into();
    sample["nodes"][0]["back"]["note"] = note.into();
    sample.to_string()
}

/// Holds a file as a virus checker does, for so many thousandths of a second: others may read it, and write to it if
/// `writing`, but nobody can rename it or take it away.
pub fn hold(file: &Path, writing: bool, thousandths: u64) -> JoinHandle<()> {
    let share = if writing { 3 } else { 1 };
    let held = File::options().read(true).share_mode(share).open(file);
    let held = held.unwrap();
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(thousandths));
        drop(held);
    })
}

pub fn id(text: &str) -> BoxId {
    BoxId::parse(text).unwrap()
}

/// A folder of boxes and a cache, gone when the test ends.
pub struct Room {
    pub dir: TempDir,
    pub library: Library,
}

impl Room {
    pub fn new() -> Self {
        let dir = TempDir::new().unwrap();
        let library = library_in(dir.path());
        Self { dir, library }
    }

    pub fn boxes(&self) -> PathBuf {
        self.dir.path().join("boxes")
    }

    pub fn cache(&self) -> PathBuf {
        self.dir.path().join("cache")
    }

    /// What lies in the boxes folder, by name.
    pub fn folders(&self) -> Vec<String> {
        names_in(&self.boxes())
    }
}

pub fn library_in(dir: &Path) -> Library {
    Library::new(place_in(dir), Vec::new())
}

pub fn place_in(dir: &Path) -> Place {
    Place {
        boxes: dir.join("boxes"),
        cache: dir.join("cache"),
    }
}

pub fn names_in(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(folder)
        .into_iter()
        .flatten()
        .map(|e| e.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

/// A box folder as it would lie on a stick: a photo, a backup, and a note the family put there.
pub fn on_a_stick(stick: &Path, text: &str) -> PathBuf {
    let folder = stick.join("Emma");
    fs::create_dir_all(folder.join("media/originals")).unwrap();
    fs::create_dir_all(folder.join("backups")).unwrap();
    fs::write(folder.join("project.json"), text).unwrap();
    fs::write(folder.join("backups/2026-12-20 20-00-00 -0500.json"), text).unwrap();
    fs::write(folder.join("media/originals/a1.jpg"), b"a photo").unwrap();
    fs::write(folder.join("read me.txt"), b"for grandma").unwrap();
    folder
}

/// A junction, which leads somewhere else as a link does but needs no special rights to make.
pub fn junction(link: &Path, to: &Path) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let made = std::process::Command::new("cmd")
        .args(["/c", "mklink", "/J"])
        // `mklink` takes a forward slash for a switch.
        .args([link, to].map(|p| std::path::absolute(p).unwrap()))
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .unwrap();
    assert!(
        made.status.success(),
        "{}",
        String::from_utf8_lossy(&made.stderr)
    );
}
