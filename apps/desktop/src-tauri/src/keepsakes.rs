//! Writes a keepsake folder (V6): the page, and beside it every photo in the story and the part of each
//! home movie that plays. It opens on any PC, without us. Save & Share asks for it (Phase 4).
//!
//! The page of the app makes the keepsake's own page, as it knows how the story is laid out. It never
//! learns or says where the folder goes: Windows' chooser does.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use boxes::{BoxId, Library, patiently, safe_name};
use recherish_indexer::{Disk, Pc, bare_jpeg, thumb_name, working_name};
use serde::Deserialize;
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::adding::{aside, copies_in_box};
use crate::boxes_on_pc::{Answer, Boxes, Why};
use crate::choosing::{Pick, pick};
use crate::movies::{Movies, Shown};

/// The page that opens the keepsake, and the folder for what it shows.
const PAGE: &str = "index.html";
const MEDIA: &str = "media";
/// Left free on the drive. It may be a small stick, so it isn't much.
const SPARE: u64 = 20 * 1024 * 1024;

/// Something to put beside the page. `name` is its file in the box, and `to` what it is called there.
#[derive(Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Beside {
    Photo {
        name: String,
        to: String,
    },
    /// What a movie's print shows while the movie isn't on.
    Still {
        name: String,
        to: String,
    },
    Movie {
        #[serde(flatten)]
        shown: Shown,
        /// What it is called there. Not `to`: that is where its part ends.
        file: String,
    },
}

/// Asks where, and saves a keepsake there in a folder of its own called `name`. Gives the folder, or
/// nothing if no place was chosen.
#[tauri::command]
pub async fn save_keepsake(
    id: String,
    name: String,
    page: String,
    beside: Vec<Beside>,
    app: AppHandle,
    window: WebviewWindow,
) -> Answer<Option<PathBuf>> {
    let saved = aside(move || {
        let Some(place) = pick(&app, &window, Pick::Folder).pop() else {
            return Ok(None);
        };
        let library = app.state::<Boxes>().library();
        let id = BoxId::parse(&id)?;
        let saving = make_free(&place, &format!("{} (saving)", safe_name(&name)))?;
        let done = fill(&app, &library, id, &page, &beside, &saving)
            .and_then(|()| Ok(name_free(&saving, &place, &safe_name(&name))?));
        if done.is_err() {
            // Only what was just made here. A folder that isn't whole must not look like one that is.
            let _ = fs::remove_dir_all(&saving);
        }
        done.map(Some)
    });
    saved.await?
}

fn fill(
    app: &AppHandle,
    library: &Library,
    id: BoxId,
    page: &str,
    beside: &[Beside],
    folder: &Path,
) -> Answer<()> {
    let media = folder.join(MEDIA);
    fs::create_dir(&media)?;
    write(&folder.join(PAGE), page.as_bytes())?;
    for one in beside {
        // Asked each time, as what a movie's part takes is known only once it is made. A drive that can't
        // be asked may still have room.
        let next = match one {
            Beside::Photo { name, .. } => fs::metadata(library.original(id, name)?)?.len(),
            Beside::Still { .. } => 0,
            Beside::Movie { shown, .. } => shown.at_most(),
        };
        let free = Pc.room(&media).map_or(u64::MAX, |r| r.free);
        if free < next.saturating_add(SPARE) {
            return Err(io::Error::from(io::ErrorKind::StorageFull).into());
        }
        match one {
            Beside::Photo { name, to } => {
                let photo = whole_photo(app, library, id, name)?;
                let to = media.join(plain(to)?);
                let bytes = fs::read(photo)?;
                write(&to, &bare_jpeg(&bytes).unwrap_or(bytes))?;
            }
            Beside::Still { name, to } => {
                let still = thumb_name(stem(name), 1280);
                let still = small_copy(app, library, id, name, &still)?;
                write(&media.join(plain(to)?), &fs::read(still)?)?;
            }
            Beside::Movie { shown, file } => {
                let to = media.join(plain(file)?);
                app.state::<Movies>().give(library, id, shown, &to)?;
                File::options().write(true).open(&to)?.sync_all()?;
            }
        }
    }
    Ok(())
}

/// The photo as any PC shows it: itself, or for a scan its working copy.
fn whole_photo(app: &AppHandle, library: &Library, id: BoxId, name: &str) -> Answer<PathBuf> {
    let original = library.original(id, name)?;
    let ending = original.extension().unwrap_or_default().to_string_lossy();
    if matches!(&*ending, "tif" | "tiff") {
        small_copy(app, library, id, name, &working_name(stem(name)))
    } else {
        Ok(original)
    }
}

/// A small copy from the cache, made again if it is gone.
fn small_copy(
    app: &AppHandle,
    library: &Library,
    id: BoxId,
    name: &str,
    copy: &str,
) -> Answer<PathBuf> {
    if let Some(path) = library.small_copy(id, copy)? {
        return Ok(path);
    }
    copies_in_box(app, library, id, name)?;
    let made = library.small_copy(id, copy)?;
    made.ok_or_else(|| Why::asked_wrong("a small copy that can't be made"))
}

fn stem(name: &str) -> &str {
    name.split_once('.').map_or(name, |(stem, _)| stem)
}

/// A name the page chose for a file, if it is only that: letters, digits and dashes, and an ending.
fn plain(name: &str) -> Answer<&str> {
    let fits = |part: &str| {
        !part.is_empty() && part.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
    };
    match name.split_once('.') {
        Some((stem, ending)) if fits(stem) && fits(ending) && safe_name(name) == name => Ok(name),
        _ => Err(Why::asked_wrong("not a file name")),
    }
}

/// Written to the end, and truly on the drive: a stick is often pulled out the moment it looks done.
fn write(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = File::create_new(path)?;
    file.write_all(bytes)?;
    file.sync_all()
}

/// "For Emma", or "For Emma 2" when there is one already. Nothing that is there is ever touched.
fn names(place: &Path, name: &str) -> impl Iterator<Item = PathBuf> {
    let more = (2..1000).map(move |n| format!("{name} {n}"));
    let all = std::iter::once(name.to_owned()).chain(more.collect::<Vec<_>>());
    all.map(|name| place.join(name))
}

fn make_free(place: &Path, name: &str) -> io::Result<PathBuf> {
    for path in names(place, name) {
        match fs::create_dir(&path) {
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {}
            made => return made.map(|()| path),
        }
    }
    Err(io::ErrorKind::AlreadyExists.into())
}

fn name_free(folder: &Path, place: &Path, name: &str) -> io::Result<PathBuf> {
    let free = names(place, name).find(|path| !path.exists());
    let free = free.ok_or(io::ErrorKind::AlreadyExists)?;
    // Windows won't put it over another folder, should one appear just now.
    patiently(|| fs::rename(folder, &free))?;
    Ok(free)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_folder_never_takes_the_place_of_another() {
        let temp = tempfile::tempdir().unwrap();
        fs::create_dir(temp.path().join("For Emma")).unwrap();
        fs::write(temp.path().join("For Emma 2"), "a file of theirs").unwrap();
        let saving = make_free(temp.path(), "For Emma (saving)").unwrap();
        fs::write(saving.join(PAGE), "her story").unwrap();
        let saved = name_free(&saving, temp.path(), "For Emma").unwrap();
        assert_eq!(saved, temp.path().join("For Emma 3"));
        assert_eq!(fs::read(saved.join(PAGE)).unwrap(), b"her story");
        assert!(!saving.exists());
    }

    #[test]
    fn a_virus_checker_may_look_first() {
        let temp = tempfile::tempdir().unwrap();
        let saving = make_free(temp.path(), "For Emma (saving)").unwrap();
        fs::write(saving.join(PAGE), "her story").unwrap();
        let held = File::open(saving.join(PAGE)).unwrap();
        assert!(fs::rename(&saving, temp.path().join("other")).is_err());
        let looking = std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(150));
            drop(held);
        });
        let saved = name_free(&saving, temp.path(), "For Emma").unwrap();
        assert_eq!(fs::read(saved.join(PAGE)).unwrap(), b"her story");
        looking.join().unwrap();
    }

    #[test]
    fn only_plain_names_are_written() {
        for good in ["a1.jpg", "a0f3-still.jpg", "v0.mp4"] {
            assert_eq!(plain(good).unwrap(), good);
        }
        for bad in [
            "", "a", "a.", ".jpg", "../a.jpg", "a/b.jpg", "a.jpg:x", "a b.jpg", "nul.jpg",
            "C:a.jpg",
        ] {
            assert!(plain(bad).is_err(), "{bad}");
        }
    }
}
