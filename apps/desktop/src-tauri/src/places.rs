//! Where boxes are kept (S2, S3): `C:\Users\<you>\Recherish`, or a folder chosen in Settings →
//! Advanced. Boxes made before a change stay where they are and still open.

use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use boxes::{Place, patiently, patiently_for};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

/// Set by the desktop tests: everything the app keeps goes in this folder, and nowhere else.
pub const TEST_HOME: &str = "RECHERISH_TEST_HOME";
/// The folder of ours inside the one a person picks, so `D:\` doesn't fill up with boxes.
const OURS: &str = "Recherish";
/// Lies in the usual place, once another was chosen, and says the same as our settings. Those are cleared with an app
/// from the Store when it is uninstalled; installed again, it would find no box on the other drive.
const NOTE: &str = "places.json";
/// How long another program may hold the list of folders before it counts as one that can't be read.
const PATIENCE: Duration = Duration::from_secs(2);

/// The folders chosen so far. An empty list is the usual place.
#[derive(Default, Deserialize, Serialize)]
struct Chosen {
    /// Newest first: new boxes go in the first.
    boxes: Vec<PathBuf>,
}

/// The app's own folder, where its settings are. There is none for a test that has no home of its own.
pub fn own_folder(identifier: &str) -> Option<PathBuf> {
    if let Some(home) = std::env::var_os(TEST_HOME) {
        return Some(home.into());
    }
    let roaming = std::env::var_os("APPDATA").filter(|_| !crate::window::testing())?;
    Some(PathBuf::from(roaming).join(identifier))
}

/// Their desktop. A test has one in its own home, and never writes on the one of the PC it runs on.
pub fn desktop(app: &AppHandle) -> tauri::Result<PathBuf> {
    match std::env::var_os(TEST_HOME) {
        Some(home) => Ok(PathBuf::from(home).join("desktop")),
        None if crate::window::testing() => Err(no_home()),
        None => app.path().desktop_dir(),
    }
}

fn no_home() -> tauri::Error {
    io::Error::other(format!("a test must set {TEST_HOME}")).into()
}

pub struct Places {
    /// Our settings, in the app's own folder. It counts where there is no note: before 1.0 there was none, and
    /// somebody may clear away a folder without boxes in it.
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
            return Err(no_home());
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
        let mut folders = self.chosen().unwrap_or_default().boxes;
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

    /// Which boxes there are, for when the drive they are on can't be reached.
    pub fn shelf(&self) -> PathBuf {
        self.file.with_file_name("shelf.json")
    }

    /// Where the photos and movies of each box lie on this PC. It never leaves it, and is in no box: where somebody
    /// keeps their photos often says who they are.
    pub fn lying(&self) -> PathBuf {
        self.file.with_file_name("lying")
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
        // A virus checker looks at a new file for a moment. That is no reason to turn a good folder down.
        let trial = folder.join(".trial");
        patiently(|| fs::write(&trial, b""))?;
        patiently(|| fs::remove_file(&trial))?;

        let mut chosen = self.chosen()?;
        if chosen.boxes.is_empty() {
            chosen.boxes.push(self.usual.boxes.clone());
        }
        chosen.boxes.retain(|b| !same(b, &folder));
        chosen.boxes.insert(0, folder);
        let text = serde_json::to_vec_pretty(&chosen).map_err(io::Error::other)?;
        // The note counts before the settings do. One that says something older would undo this choice.
        match written(&self.note(), &text) {
            Err(e) if self.note().exists() => Err(e),
            _ => written(&self.file, &text),
        }
    }

    fn note(&self) -> PathBuf {
        self.usual.boxes.join(NOTE)
    }

    /// Somebody chose a folder before there was a note, in a try-out: now there is one.
    pub fn note_down(&self) -> io::Result<()> {
        if self.note().exists() {
            return Ok(());
        }
        let chosen = self.chosen()?;
        if chosen.boxes.is_empty() {
            return Ok(());
        }
        let text = serde_json::to_vec_pretty(&chosen).map_err(io::Error::other)?;
        written(&self.note(), &text)
    }

    /// The folders chosen so far. That the list can't be read doesn't mean there are none: boxes would be missing
    /// from the shelf, and the next choice would forget where they are for good.
    fn chosen(&self) -> io::Result<Chosen> {
        for list in [&self.note(), &self.file] {
            match patiently_for(PATIENCE, &|| false, || fs::read(list)) {
                Ok(text) => {
                    if let Ok(chosen) = serde_json::from_slice(&text) {
                        return Ok(chosen);
                    }
                }
                Err(e) if e.kind() == io::ErrorKind::NotFound => {}
                Err(e) => return Err(e),
            }
        }
        Ok(Chosen::default())
    }
}

/// All of it has reached the disk before it counts: after a power cut an empty list would hide every box that isn't
/// in the usual place.
fn written(path: &Path, text: &[u8]) -> io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let new = path.with_extension("json.new");
    let mut file = patiently(|| fs::File::create(&new))?;
    file.write_all(text)?;
    file.sync_all()?;
    drop(file);
    patiently(|| fs::rename(&new, path))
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

#[cfg(test)]
mod tests {
    use std::os::windows::fs::OpenOptionsExt;
    use std::thread;

    use super::*;

    fn places_in(home: &Path) -> Places {
        Places {
            file: home.join("settings.json"),
            usual: Place {
                boxes: home.join(OURS),
                cache: home.join("cache"),
            },
        }
    }

    fn folders(places: &Places) -> Vec<PathBuf> {
        let (home, others) = places.all();
        let all = std::iter::once(home).chain(others);
        all.map(|place| place.boxes).collect()
    }

    /// Another program has the file all to itself for so long.
    fn held(path: &Path, long: Duration) -> thread::JoinHandle<()> {
        let mut alone = fs::OpenOptions::new();
        let file = alone.read(true).share_mode(0).open(path).unwrap();
        thread::spawn(move || {
            thread::sleep(long);
            drop(file);
        })
    }

    #[test]
    fn a_folder_is_chosen_and_found_while_a_virus_checker_looks() {
        let home = tempfile::tempdir().unwrap();
        let places = places_in(home.path());
        let [usual, one, two] = ["", "one", "two"].map(|name| home.path().join(name).join(OURS));
        assert_eq!(folders(&places), std::slice::from_ref(&usual));
        let moment = Duration::from_millis(200);

        // The file it tries the new folder with.
        fs::create_dir_all(&one).unwrap();
        fs::write(one.join(".trial"), b"").unwrap();
        let looking = held(&one.join(".trial"), moment);
        places.choose(&home.path().join("one")).unwrap();
        looking.join().unwrap();
        assert!(!one.join(".trial").exists());

        // The list, just after it was written.
        let looking = held(&places.note(), moment);
        assert_eq!(folders(&places), [one.clone(), usual.clone()]);
        looking.join().unwrap();
        let looking = held(&places.note(), moment);
        places.choose(&home.path().join("two")).unwrap();
        looking.join().unwrap();
        assert_eq!(folders(&places), [two, one, usual]);
    }

    #[test]
    fn a_list_that_cant_be_read_is_never_written_over() {
        let home = tempfile::tempdir().unwrap();
        let places = places_in(home.path());
        places.choose(&home.path().join("one")).unwrap();
        let before = fs::read(places.note()).unwrap();
        let looking = held(&places.note(), PATIENCE * 2);
        assert!(places.choose(&home.path().join("two")).is_err());
        looking.join().unwrap();
        for list in [&places.note(), &places.file] {
            assert_eq!(fs::read(list).unwrap(), before);
        }
    }

    #[test]
    fn the_folder_they_chose_outlives_our_settings_and_a_cleared_folder() {
        let home = tempfile::tempdir().unwrap();
        let places = places_in(home.path());
        let [usual, one] = ["", "one"].map(|name| home.path().join(name).join(OURS));
        // Nobody chose anything: nothing of ours lies among their boxes.
        places.note_down().unwrap();
        assert!(!places.note().exists());

        // Uninstalled, and installed again.
        places.choose(&home.path().join("one")).unwrap();
        fs::remove_file(&places.file).unwrap();
        assert_eq!(folders(&places), [one.clone(), usual.clone()]);

        // Chosen in a try-out, before there was a note.
        fs::rename(places.note(), &places.file).unwrap();
        assert_eq!(folders(&places), [one.clone(), usual.clone()]);
        places.note_down().unwrap();
        fs::remove_file(&places.file).unwrap();
        assert_eq!(folders(&places), [one.clone(), usual.clone()]);

        // They threw the folder away, as there was no box in it. A note that broke is no better.
        fs::copy(places.note(), &places.file).unwrap();
        fs::write(places.note(), b"{").unwrap();
        assert_eq!(folders(&places), [one.clone(), usual.clone()]);
        fs::remove_dir_all(&usual).unwrap();
        assert_eq!(folders(&places), [one, usual]);
    }
}
