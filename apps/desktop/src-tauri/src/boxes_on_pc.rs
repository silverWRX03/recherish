//! What the page may ask about boxes. Every box, photo and movie goes through [`Library`], which
//! trusts no name the page sends.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::collections::HashMap;
use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, RwLock};

use boxes::{Bin, BoxId, BoxSummary, Error, Incoming, Library, OffsetDateTime, RecycleBin};
use serde::Serialize;
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager, State, WebviewWindow};

use crate::adding::aside;
use crate::choosing::{Pick, pick};
use crate::diary::{self, Fact};
use crate::keeping::Keeping;
use crate::keepsakes::show;
use crate::loudness::Listening;
use crate::messages::Messages;
use crate::movies::Movies;
use crate::places::{Places, TEST_HOME};
use crate::strip::Strips;

pub struct Boxes {
    places: Places,
    library: RwLock<Arc<Library>>,
    /// Photos and movies the page is sending over, piece by piece.
    arriving: Mutex<HashMap<u32, Incoming>>,
    next: AtomicU32,
}

impl Boxes {
    pub fn new(places: Places) -> Self {
        let library = library_in(&places);
        library.sweep();
        Self {
            places,
            library: RwLock::new(library),
            arriving: Mutex::default(),
            next: AtomicU32::new(1),
        }
    }

    pub fn library(&self) -> Arc<Library> {
        let library = self.library.read().unwrap_or_else(PoisonError::into_inner);
        Arc::clone(&library)
    }

    fn arriving(&self) -> MutexGuard<'_, HashMap<u32, Incoming>> {
        self.arriving.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

fn library_in(places: &Places) -> Arc<Library> {
    let (home, others) = places.all();
    let library = Library::new(home, others).remembering(places.shelf());
    Arc::new(library.finding(places.lying(), recherish_indexer::from_zip))
}

/// Why something didn't work: a word the page can act on, and the whole story for the log.
#[derive(Debug, Serialize)]
pub struct Why {
    pub kind: &'static str,
    pub more: String,
}

/// What the page is only told as "failed" goes into the diary here, while it is still known what it was.
const FAILED: &str = "something was asked for that couldn't be done";

impl From<Error> for Why {
    fn from(e: Error) -> Self {
        let kind = match e {
            Error::NoRoom => "no room",
            Error::Newer(_) => "newer",
            Error::NotRecycled(_) => "not recycled",
            Error::NoSuchBox | Error::NoSuchFile => "gone",
            Error::Away => "away",
            Error::AlreadyHere => "already here",
            _ => {
                diary::note(FAILED, [(&e).into()]);
                "failed"
            }
        };
        let more = e.to_string();
        Self { kind, more }
    }
}

impl From<io::Error> for Why {
    fn from(e: io::Error) -> Self {
        let kind = match e.kind() {
            io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded => "no room",
            // They stopped it themselves.
            io::ErrorKind::Interrupted => "failed",
            _ => {
                diary::note(FAILED, [(&e).into()]);
                "failed"
            }
        };
        let more = e.to_string();
        Self { kind, more }
    }
}

impl From<tauri::Error> for Why {
    fn from(e: tauri::Error) -> Self {
        diary::note(FAILED, [(&e).into()]);
        Self {
            kind: "failed",
            more: e.to_string(),
        }
    }
}

impl Why {
    /// `more` is ours alone, never what somebody asked for: it goes into the diary.
    pub fn asked_wrong(more: &'static str) -> Self {
        diary::note(FAILED, [Fact::word(more)]);
        Self {
            kind: "failed",
            more: more.to_owned(),
        }
    }

    /// Nothing could be put in the place they chose for a keepsake: it isn't theirs, it is locked, or it is gone.
    /// Only another place helps, so it isn't said to have merely failed. A full one is still said to be full.
    pub fn shut(e: io::Error) -> Self {
        let why = Self::from(e);
        match why.kind {
            "failed" => Self {
                kind: "shut",
                ..why
            },
            _ => why,
        }
    }
}

pub type Answer<T> = Result<T, Why>;

/// The family's own clock, so that a day is their day.
pub fn now() -> OffsetDateTime {
    OffsetDateTime::now_local().unwrap_or_else(|_| OffsetDateTime::now_utc())
}

#[derive(Serialize)]
pub struct Shelf {
    boxes: Vec<BoxSummary>,
    /// How many box folders are there but can't be read.
    unreadable: usize,
    /// A drive that boxes are kept on can't be reached just now.
    away: bool,
}

#[tauri::command(async)]
pub fn list_boxes(state: State<'_, Boxes>) -> Shelf {
    let shelf = state.library().list();
    let unreadable = shelf.unreadable.iter();
    let unreadable: Vec<_> = unreadable
        .filter(|u| !matches!(u.why, Error::Away))
        .collect();
    for u in &unreadable {
        eprintln!("a box can't be read: {}", u.why);
        diary::note("a box can't be read", [(&u.why).into()]);
    }
    Shelf {
        unreadable: unreadable.len(),
        away: unreadable.len() < shelf.unreadable.len(),
        boxes: shelf.boxes,
    }
}

#[tauri::command(async)]
pub fn make_box(text: &str, state: State<'_, Boxes>) -> Answer<()> {
    state.library().create(text, now())?;
    Ok(())
}

#[derive(Serialize)]
pub struct Opened {
    text: String,
    /// The box's own file was damaged or missing, and an earlier copy was opened (S7).
    earlier: bool,
}

#[tauri::command(async)]
pub fn open_box(id: &str, state: State<'_, Boxes>) -> Answer<Opened> {
    let opened = state.library().open(BoxId::parse(id)?, now())?;
    if let Some(earlier) = &opened.earlier {
        eprintln!(
            "opened the copy of {}: {:?}",
            earlier.saved_at, earlier.problems
        );
        let why = match earlier.problems.len() {
            0 => Fact::word("its file was missing"),
            n => Fact::count("things wrong with its file:", n as u64),
        };
        diary::note("an earlier copy of a box was opened", [why]);
    }
    Ok(Opened {
        text: opened.project_json,
        earlier: opened.earlier.is_some(),
    })
}

#[tauri::command(async)]
pub fn save_box(id: &str, text: &str, state: State<'_, Boxes>) -> Answer<()> {
    let saved = state.library().save(BoxId::parse(id)?, text, now())?;
    if let boxes::Backup::Failed(why) = saved.backup {
        eprintln!("saved, but without a backup: {why}");
        diary::note("a box was saved without a backup", [(&why).into()]);
    }
    Ok(())
}

/// Into the Recycle Bin, or with `for_good` past it.
#[tauri::command(async)]
pub fn throw_away(
    id: &str,
    for_good: bool,
    window: WebviewWindow,
    state: State<'_, Boxes>,
    movies: State<'_, Movies>,
    strips: State<'_, Strips>,
    messages: State<'_, Messages>,
) -> Answer<()> {
    strips.leave(id);
    let id = BoxId::parse(id)?;
    movies.leave(&state.library(), id);
    window.state::<Listening>().leave(id);
    window.state::<Keeping>().leave(id);
    messages.leave(id);
    if for_good {
        state.library().remove_for_good(id)?;
    } else {
        state.library().throw_away(id, bin(&window).as_ref())?;
    }
    Ok(())
}

/// Off the shelf, when the drive it is on is gone for good. The box itself stays as it is.
#[tauri::command(async)]
pub fn take_off(id: &str, state: State<'_, Boxes>) -> Answer<()> {
    state.library().take_off(BoxId::parse(id)?);
    Ok(())
}

pub fn bin(window: &WebviewWindow) -> Box<dyn Bin> {
    let window = window.hwnd().map_or(0, |h| h.0 as isize);
    match std::env::var_os(TEST_HOME) {
        Some(home) => Box::new(TestBin(PathBuf::from(home).join("bin"))),
        None => Box::new(RecycleBin { window }),
    }
}

/// The desktop tests' bin: a folder of their own, so nothing of theirs ends up in a person's.
struct TestBin(PathBuf);

impl Bin for TestBin {
    fn take(&self, folder: &Path) -> io::Result<()> {
        std::fs::create_dir_all(&self.0)?;
        let name = folder.file_name().ok_or(io::ErrorKind::InvalidInput)?;
        std::fs::rename(folder, self.0.join(name))
    }
}

// ---- Photos and movies the page has -----------------------------------------------------------------
// A movie can be gigabytes, so it comes in pieces: begin, add, add, finish.

#[tauri::command(async)]
pub fn begin_original(id: &str, state: State<'_, Boxes>) -> Answer<u32> {
    let incoming = state.library().begin_original(BoxId::parse(id)?)?;
    let ticket = state.next.fetch_add(1, Ordering::Relaxed);
    state.arriving().insert(ticket, incoming);
    Ok(ticket)
}

#[tauri::command(async)]
pub fn add_to_original(request: Request<'_>, state: State<'_, Boxes>) -> Answer<()> {
    let ticket = header(&request, "ticket")?
        .parse()
        .map_err(|_| Why::asked_wrong("not a ticket"))?;
    // Taken out while it is written, so that others can arrive at the same time.
    let Some(mut incoming) = state.arriving().remove(&ticket) else {
        return Err(Why::asked_wrong("no such ticket"));
    };
    incoming.write_all(piece(&request)?)?;
    state.arriving().insert(ticket, incoming);
    Ok(())
}

/// With a name, the file is in the box. Without one it is let go, and nothing is left of it.
#[tauri::command(async)]
pub fn finish_original(ticket: u32, name: Option<&str>, state: State<'_, Boxes>) -> Answer<()> {
    let Some(incoming) = state.arriving().remove(&ticket) else {
        return Err(Why::asked_wrong("no such ticket"));
    };
    if let Some(name) = name {
        incoming.finish_as(name)?;
    }
    Ok(())
}

#[tauri::command(async)]
pub fn put_small_copy(request: Request<'_>, state: State<'_, Boxes>) -> Answer<()> {
    let id = BoxId::parse(header(&request, "box")?)?;
    let name = header(&request, "name")?;
    Ok(state.library().put_small_copy(id, name, piece(&request)?)?)
}

#[tauri::command(async)]
pub fn has_small_copy(id: &str, name: &str, state: State<'_, Boxes>) -> Answer<bool> {
    let small = state.library().small_copy(BoxId::parse(id)?, name)?;
    Ok(small.is_some())
}

pub fn header<'a>(request: &'a Request<'_>, name: &str) -> Answer<&'a str> {
    let value = request.headers().get(name).and_then(|v| v.to_str().ok());
    value.ok_or_else(|| Why::asked_wrong("something is missing"))
}

pub fn piece<'a>(request: &'a Request<'_>) -> Answer<&'a [u8]> {
    match request.body() {
        InvokeBody::Raw(bytes) => Ok(bytes),
        InvokeBody::Json(_) => Err(Why::asked_wrong("not a file")),
    }
}

// ---- Settings → Advanced ----------------------------------------------------------------------------

#[tauri::command(async)]
pub fn where_kept(state: State<'_, Boxes>) -> PathBuf {
    state.places.all().0.boxes
}

/// Shows that folder in Windows' own window for folders.
#[tauri::command]
pub async fn show_kept(app: AppHandle) -> Answer<Option<PathBuf>> {
    aside(move || {
        let folder = where_kept(app.state());
        // Before the first box there is none.
        fs::create_dir_all(&folder)?;
        Ok(show(folder)?)
    })
    .await?
}

/// Opens Windows' folder chooser. New boxes go in the folder picked there; nothing if none was.
#[tauri::command(async)]
pub fn keep_elsewhere(
    app: AppHandle,
    window: WebviewWindow,
    state: State<'_, Boxes>,
) -> Answer<Option<PathBuf>> {
    let Some(picked) = pick(&app, &window, Pick::Folder).pop() else {
        return Ok(None);
    };
    state.places.choose(&picked)?;
    let mut library = state
        .library
        .write()
        .unwrap_or_else(PoisonError::into_inner);
    *library = library_in(&state.places);
    drop(library);
    Ok(Some(where_kept(state)))
}
