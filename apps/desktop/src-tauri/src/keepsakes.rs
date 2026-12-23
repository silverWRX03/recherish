//! Writes a keepsake folder (V6): the page, and beside it every photo in the story and the part of each
//! home movie that plays. It opens on any PC, without us. Save & Share asks for it.
//!
//! The page of the app makes the keepsake's own page, as it knows how the story is laid out. It never
//! learns or says where the folder goes: Windows' chooser does.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::ffi::{OsStr, OsString};
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::thread;

use boxes::{BoxId, Library, patiently, safe_name};
use recherish_indexer::{Disk, Giving, Helper, Pc, Stop, thumb_name};
use serde::Deserialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State, WebviewWindow};
use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

use crate::adding::{Hands, Told, aside, by_the_page, copies_in_box};
use crate::boxes_on_pc::{Answer, Boxes, Why};
use crate::choosing::{Pick, pick};
use crate::movies::{Movies, Shown};

/// The folder for what the page shows. The page itself has the keepsake's name: "For Emma" is what
/// someone who is handed the folder looks for, and nobody knows what an index is.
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

/// The keepsake being saved, if there is one, and the last one that was.
#[derive(Default)]
pub struct Saving {
    going: Mutex<Option<Stop>>,
    last: Mutex<Option<PathBuf>>,
}

pub fn lock<T>(what: &Mutex<T>) -> MutexGuard<'_, T> {
    what.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The turn of the one keepsake being saved. It ends with this, however the saving ends.
pub struct Turn<'a>(&'a Saving, pub Stop);

impl Saving {
    pub fn begin(&self) -> Option<Turn<'_>> {
        let mut going = lock(&self.going);
        if going.is_some() {
            return None;
        }
        let stop = Stop::default();
        *going = Some(stop.clone());
        Some(Turn(self, stop))
    }

    /// `what` is all there, for "Show me".
    pub fn saved(&self, what: PathBuf) {
        *lock(&self.last) = Some(what);
    }
}

impl Drop for Turn<'_> {
    fn drop(&mut self) {
        *lock(&self.0.going) = None;
    }
}

/// Asks where, and saves a keepsake there in a folder of its own called `name`. False when no place was
/// chosen, or it was stopped. The page hears that it has begun, and how far it is.
#[tauri::command]
pub async fn save_keepsake(
    id: String,
    name: String,
    page: String,
    beside: Vec<Beside>,
    tell: Channel<Told>,
    app: AppHandle,
    window: WebviewWindow,
) -> Answer<bool> {
    let saved = aside(move || {
        let state = app.state::<Saving>();
        let Some(turn) = state.begin() else {
            return Err(Why::asked_wrong("a keepsake is being saved already"));
        };
        let Some(place) = pick(&app, &window, Pick::Folder).pop() else {
            return Ok(false);
        };
        let library = app.state::<Boxes>().library();
        let id = BoxId::parse(&id)?;
        let name = safe_name(&name);
        let saving = make_free(&place, &format!("{name} (saving)"))?;
        let filling = Filling {
            app: &app,
            library: &library,
            id,
            media: saving.join(MEDIA),
            tell: &tell,
            stop: &turn.1,
            total: beside.len(),
            done: AtomicUsize::new(0),
        };
        let done = write(&saving.join(format!("{name}.html")), page.as_bytes())
            .map_err(Why::from)
            .and_then(|()| filling.fill(&beside))
            .and_then(|()| {
                if turn.1.asked() {
                    return Ok(None);
                }
                Ok(Some(name_free(&saving, &place, &name)?))
            });
        if !matches!(done, Ok(Some(_))) {
            // Only what was just made here. A folder that isn't whole must not look like one that is.
            let _ = patiently(|| fs::remove_dir_all(&saving));
        }
        if turn.1.asked() && done.is_err() {
            return Ok(false);
        }
        let Some(folder) = done? else {
            return Ok(false);
        };
        state.saved(folder);
        Ok(true)
    });
    saved.await?
}

/// Stops the keepsake being saved. What there is of it goes again.
#[tauri::command(async)]
pub fn stop_saving(saving: State<'_, Saving>) {
    if let Some(stop) = &*lock(&saving.going) {
        stop.stop();
    }
}

/// Shows the last keepsake that was saved, in Windows' own window for folders: the folder opened, or the
/// video picked out among whatever lies around it. A test only hears which one it would be.
#[tauri::command]
pub async fn show_saved(app: AppHandle) -> Answer<Option<PathBuf>> {
    aside(move || {
        let saved = lock(&app.state::<Saving>().last).clone();
        let saved = saved.filter(|path| path.exists()).ok_or(Why {
            kind: "gone",
            more: "it isn't there any more".to_owned(),
        })?;
        if crate::window::testing() {
            return Ok(Some(saved));
        }
        show(&saved)?;
        Ok(None)
    })
    .await?
}

fn show(saved: &Path) -> io::Result<()> {
    use std::os::windows::ffi::OsStrExt;
    let wide = |s: &OsStr| s.encode_wide().chain([0]).collect::<Vec<u16>>();
    let (how, path, picked) = if saved.is_dir() {
        (wide("explore".as_ref()), wide(saved.as_os_str()), None)
    } else {
        // No name on Windows has a quote in it.
        let mut picked = OsString::from("/select,\"");
        picked.push(saved);
        picked.push("\"");
        let explorer = wide("explorer.exe".as_ref());
        (wide("open".as_ref()), explorer, Some(wide(&picked)))
    };
    let null = std::ptr::null();
    // SAFETY: the texts end with a zero and are alive until it returns.
    let opened = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            how.as_ptr(),
            path.as_ptr(),
            picked.as_ref().map_or(null, Vec::as_ptr),
            null,
            SW_SHOWNORMAL,
        )
    };
    // As Windows has it since 1993: anything above 32 is no error.
    if opened as usize > 32 {
        Ok(())
    } else {
        Err(io::Error::last_os_error())
    }
}

/// One keepsake folder being filled. The TV video is made from one too.
pub struct Filling<'a> {
    pub app: &'a AppHandle,
    pub library: &'a Library,
    pub id: BoxId,
    pub media: PathBuf,
    pub tell: &'a Channel<Told>,
    pub stop: &'a Stop,
    pub total: usize,
    pub done: AtomicUsize,
}

impl Filling<'_> {
    /// Puts everything beside the page, or as much as there was before it was stopped.
    pub fn fill(&self, beside: &[Beside]) -> Answer<()> {
        fs::create_dir(&self.media)?;
        self.say(0);
        // Photos take the most work and don't wait for each other. Half the PC is left to whoever goes on
        // sorting meanwhile.
        let (photos, others): (Vec<_>, Vec<_>) = beside
            .iter()
            .partition(|one| matches!(one, Beside::Photo { .. }));
        let giving = Giving::default();
        let hands = self.app.state::<Hands>();
        let helper = by_the_page(&hands, self.tell, self.stop);
        let next = AtomicUsize::new(0);
        let trouble = Mutex::new(None);
        let work = || {
            while !self.stop.asked() && lock(&trouble).is_none() {
                let Some(one) = photos.get(next.fetch_add(1, Relaxed)) else {
                    return;
                };
                if let Err(why) = self.put(one, &giving, &helper) {
                    lock(&trouble).get_or_insert(why);
                }
            }
        };
        let cores = thread::available_parallelism().map_or(1, usize::from);
        thread::scope(|s| {
            for _ in 0..(cores / 2).max(1) {
                s.spawn(work);
            }
        });
        if let Some(why) = trouble.into_inner().unwrap_or_else(PoisonError::into_inner) {
            return Err(why);
        }
        for one in others {
            if self.stop.asked() {
                break;
            }
            self.put(one, &giving, &helper)?;
        }
        Ok(())
    }

    fn put(&self, one: &Beside, giving: &Giving, helper: &dyn Helper) -> Answer<()> {
        match one {
            Beside::Photo { name, to } => {
                let to = self.media.join(plain(to)?);
                let photo = self.photo(name, giving, helper)?;
                self.has_room(photo.len() as u64)?;
                write(&to, &photo)?;
            }
            Beside::Still { name, to } => {
                let to = self.media.join(plain(to)?);
                let still = fs::read(self.small_copy(name)?)?;
                self.has_room(still.len() as u64)?;
                write(&to, &still)?;
            }
            Beside::Movie { shown, file } => {
                let to = self.media.join(plain(file)?);
                self.has_room(shown.at_most())?;
                let movies = self.app.state::<Movies>();
                movies.give(self.library, self.id, shown, &to, &|| self.stop.asked())?;
                File::options().write(true).open(&to)?.sync_all()?;
            }
        }
        self.say(self.done.fetch_add(1, Relaxed) + 1);
        Ok(())
    }

    fn say(&self, done: usize) {
        let total = self.total;
        let _ = self.tell.send(Told::Done {
            id: None,
            done,
            total,
        });
    }

    /// Asked each time, as what a photo or a movie's part takes is known only once it is made. A drive
    /// that can't be asked may still have room.
    fn has_room(&self, bytes: u64) -> io::Result<()> {
        let free = Pc.room(&self.media).map_or(u64::MAX, |r| r.free);
        if free < bytes.saturating_add(SPARE) {
            return Err(io::ErrorKind::StorageFull.into());
        }
        Ok(())
    }

    /// The photo as it is given away. One that can't be opened any more is given as the small copy the
    /// table shows: a photo a little soft is better than no keepsake.
    fn photo(&self, name: &str, giving: &Giving, helper: &dyn Helper) -> Answer<Vec<u8>> {
        let why = match self.library.original(self.id, name) {
            Ok(file) => match giving.photo(&file, helper) {
                Ok(photo) => return Ok(photo),
                Err(why) => Why {
                    kind: "failed",
                    more: format!("{why:?}"),
                },
            },
            Err(why) => why.into(),
        };
        let small = thumb_name(stem(name), 1280);
        let Some(copy) = self.library.small_copy(self.id, &small)? else {
            return Err(why);
        };
        eprintln!("{name} goes along small: {}", why.more);
        Ok(fs::read(copy)?)
    }

    /// A movie's still from the cache, made again if it is gone.
    fn small_copy(&self, name: &str) -> Answer<PathBuf> {
        let (library, id) = (self.library, self.id);
        let copy = thumb_name(stem(name), 1280);
        if let Some(path) = library.small_copy(id, &copy)? {
            return Ok(path);
        }
        copies_in_box(self.app, library, id, name)?;
        let made = library.small_copy(id, &copy)?;
        made.ok_or_else(|| Why::asked_wrong("a small copy that can't be made"))
    }
}

fn stem(name: &str) -> &str {
    name.split_once('.').map_or(name, |(stem, _)| stem)
}

/// A name the page chose for a file, if it is only that: letters, digits and dashes, and an ending.
pub fn plain(name: &str) -> Answer<&str> {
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

    const PAGE: &str = "For Emma.html";

    #[test]
    fn one_keepsake_is_saved_at_a_time() {
        let saving = Saving::default();
        let turn = saving.begin().unwrap();
        assert!(saving.begin().is_none());
        lock(&saving.going).as_ref().unwrap().stop();
        assert!(turn.1.asked());
        drop(turn);
        // The next one isn't stopped by what stopped the last.
        assert!(!saving.begin().unwrap().1.asked());
    }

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
