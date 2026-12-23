//! Where boxes are kept (S2, S3): `C:\Users\<you>\Recherish`, or a folder chosen in Settings →
//! Advanced. Boxes made before a change stay where they are and still open.

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use boxes::{Place, patiently};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

/// Set by the desktop tests: everything the app keeps goes in this folder, and nowhere else.
pub const TEST_HOME: &str = "RECHERISH_TEST_HOME";
/// The folder of ours inside the one a person picks, so `D:\` doesn't fill up with boxes.
const OURS: &str = "Recherish";

/// The folders chosen so far. An empty list is the usual place.
#[derive(Default, Deserialize, Serialize)]
struct Chosen {
    /// Newest first: new boxes go in the first.
    boxes: Vec<PathBuf>,
}

pub struct Places {
    file: PathBuf,
    usual: Place,
}

impl Places {
    pub fn of(app: &AppHandle) -> tauri::Result<Self> {
        if let Some(home) = std::env::var_os(TEST_HOME).map(PathBuf::from) {
            return Ok(Self {
                file: home.join("settings.json"),
                usual: Place {
                    boxes: home.join(OURS),
                    cache: home.join("cache"),
                },
            });
        }
        if crate::window::testing() {
            // A test must never touch a family's boxes.
            return Err(io::Error::other(format!("a test must set {TEST_HOME}")).into());
        }
        let paths = app.path();
        Ok(Self {
            file: paths.app_config_dir()?.join("settings.json"),
            usual: Place {
                boxes: paths.home_dir()?.join(OURS),
                cache: paths.app_local_data_dir()?.join("cache"),
            },
        })
    }

    /// Where new boxes go, and the other places there are boxes.
    pub fn all(&self) -> (Place, Vec<Place>) {
        let mut folders = self.chosen().boxes;
        if !folders.iter().any(|b| same(b, &self.usual.boxes)) {
            folders.push(self.usual.boxes.clone());
        }
        // The usual place keeps its small copies in the app's own folder, which the uninstaller clears.
        let mut all = folders.into_iter().map(|boxes| {
            if same(&boxes, &self.usual.boxes) {
                self.usual.clone()
            } else {
                beside(boxes)
            }
        });
        let home = all.next().unwrap_or_else(|| self.usual.clone());
        (home, all.collect())
    }

    /// New boxes go in `folder` from now on.
    pub fn choose(&self, folder: &Path) -> io::Result<()> {
        let folder = if folder
            .file_name()
            .is_some_and(|n| n.eq_ignore_ascii_case(OURS))
        {
            folder.to_owned()
        } else {
            folder.join(OURS)
        };
        // It has to be a place that can be written to, now, before anything depends on it.
        fs::create_dir_all(&folder)?;
        let trial = folder.join(".trial");
        fs::write(&trial, b"")?;
        fs::remove_file(&trial)?;

        let mut chosen = self.chosen();
        if chosen.boxes.is_empty() {
            chosen.boxes.push(self.usual.boxes.clone());
        }
        chosen.boxes.retain(|b| !same(b, &folder));
        chosen.boxes.insert(0, folder);
        let text = serde_json::to_vec_pretty(&chosen).map_err(io::Error::other)?;
        if let Some(parent) = self.file.parent() {
            fs::create_dir_all(parent)?;
        }
        // All of it has reached the disk before it counts: after a power cut an empty one would hide every box
        // that isn't in the usual place.
        let new = self.file.with_extension("json.new");
        let mut file = fs::File::create(&new)?;
        file.write_all(&text)?;
        file.sync_all()?;
        drop(file);
        patiently(|| fs::rename(&new, &self.file))
    }

    fn chosen(&self) -> Chosen {
        fs::read(&self.file)
            .ok()
            .and_then(|text| serde_json::from_slice(&text).ok())
            .unwrap_or_default()
    }
}

/// A chosen folder keeps its small copies on the same drive, in a folder beside the boxes: the first
/// drive may be a small one.
fn beside(boxes: PathBuf) -> Place {
    let cache = boxes.join("cache");
    Place { boxes, cache }
}

fn same(a: &Path, b: &Path) -> bool {
    a.as_os_str().eq_ignore_ascii_case(b)
}
