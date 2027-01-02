//! Writes a keepsake folder (V6): the page, and beside it every photo in the story, the part of each home movie
//! that plays, and the messages and songs that are heard. It opens on any PC, without us. Save & Share asks for it.
//!
//! The page of the app makes the keepsake's own page, as it knows how the story is laid out. It never
//! learns or says where the folder goes: Windows' chooser does.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::collections::HashSet;
use std::ffi::{OsStr, OsString};
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering::Relaxed};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::Duration;

use boxes::{BoxId, Library, patiently, patiently_for, safe_name, safely_there};
use recherish_indexer::{Disk, Giving, Helper, Pc, Sizes, Stop, thumb_name};
use serde::Deserialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State, WebviewWindow};
use windows_core::w;
use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

use crate::adding::{Hands, Told, aside, by_the_page, copies_in_box};
use crate::boxes_on_pc::{Answer, Boxes, Why};
use crate::choosing::{Pick, pick};
use crate::diary::{self, Fact};
use crate::filming::Going;
use crate::movies::{Giver, Movies, Said, Shown};
use crate::shutting_down::NotYet;
use crate::songs::Songs;
use crate::strip::Strips;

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
        /// Of the scene somebody chose, which begins here, in thousandths of a second.
        #[serde(default)]
        scene: Option<u32>,
    },
    Movie {
        #[serde(flatten)]
        shown: Shown,
        /// What it is called there. Not `to`: that is where its part ends.
        file: String,
    },
    /// A message, or a song of their own. All of it, small, and as every browser plays it.
    Sound {
        #[serde(flatten)]
        said: Said,
        file: String,
    },
    /// One of our songs, just as it is.
    Song {
        set: String,
        song: String,
        file: String,
    },
}

/// The keepsake being saved, if there is one, and the last one that was.
#[derive(Default)]
pub struct Saving {
    going: Mutex<Option<Stop>>,
    /// Whether a keepsake folder is being filled, from the moment its place was chosen.
    filling: AtomicBool,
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

    /// Whether a keepsake folder would be lost if the app closed now.
    pub fn filling(&self) -> bool {
        self.filling.load(Relaxed)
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
        let _filling = Going::begin(&state.filling);
        let _not_yet = NotYet::begin(&app, w!("The keepsake isn’t saved yet."));
        let library = app.state::<Boxes>().library();
        let id = BoxId::parse(&id)?;
        let name = safe_name(&name);
        let saving = make_free(&place, &format!("{name} (saving)")).map_err(Why::shut)?;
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
        let stopped = || turn.1.asked();
        let made = write(&saving.join(format!("{name}.html")), page.as_bytes())
            .map_err(Why::from)
            .and_then(|()| filling.fill(&beside));
        // Once it is whole, only "Stop" takes it away again.
        if made.is_ok()
            && !stopped()
            && let Some(folder) = give_name(&saving, &place, &name, &stopped, NAME_LATER)?
        {
            state.saved(folder);
            if let Ok(movies @ 1..) = made {
                let _ = tell.send(Told::AsPhotos { movies });
            }
            return Ok(true);
        }
        // Only what was just made here. A folder that isn't whole must not look like one that is.
        let _ = patiently(|| fs::remove_dir_all(&saving));
        match made {
            Err(why) if !stopped() => Err(why),
            _ => Ok(false),
        }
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
/// video picked out among whatever lies around it.
#[tauri::command]
pub async fn show_saved(app: AppHandle) -> Answer<Option<PathBuf>> {
    aside(move || {
        let saved = lock(&app.state::<Saving>().last).clone();
        let saved = saved.filter(|path| path.exists()).ok_or(Why {
            kind: "gone",
            more: "it isn't there any more".to_owned(),
        })?;
        Ok(show(saved)?)
    })
    .await?
}

/// Shows a folder, or a file picked out in its own. A test only hears what would be shown.
pub fn show(saved: PathBuf) -> io::Result<Option<PathBuf>> {
    use std::os::windows::ffi::OsStrExt;
    if crate::window::testing() {
        return Ok(Some(saved));
    }
    let wide = |s: &OsStr| s.encode_wide().chain([0]).collect::<Vec<u16>>();
    let (how, path, picked) = if saved.is_dir() {
        (wide("explore".as_ref()), wide(saved.as_os_str()), None)
    } else {
        // No name on Windows has a quote in it.
        let mut picked = OsString::from("/select,\"");
        picked.push(&saved);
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
        Ok(None)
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
    /// Puts everything beside the page, or as much as there was before it was stopped. Gives how many movies
    /// couldn't be played and went along as photos.
    pub fn fill(&self, beside: &[Beside]) -> Answer<usize> {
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
        let mut as_photos = HashSet::new();
        for one in others {
            if self.stop.asked() {
                break;
            }
            if self.put(one, &giving, &helper)?
                && let Beside::Movie { shown, .. } = one
            {
                as_photos.insert(&shown.name);
            }
        }
        Ok(as_photos.len())
    }

    /// True for a movie that can't be played and went along as a photo.
    fn put(&self, one: &Beside, giving: &Giving, helper: &dyn Helper) -> Answer<bool> {
        let mut as_photo = false;
        match one {
            Beside::Photo { name, to } => {
                let to = self.media.join(plain(to)?);
                let photo = self.photo(name, giving, helper)?;
                self.has_room(photo.len() as u64)?;
                write(&to, &photo)?;
            }
            Beside::Still { name, to, scene } => {
                let to = self.media.join(plain(to)?);
                let strips = self.app.state::<Strips>();
                let stopped = || self.stop.asked();
                let still = scene
                    .and_then(|ms| strips.scene_still(self.library, self.id, name, ms, &stopped));
                let still = match still {
                    Some(still) => still,
                    None => self.small_copy(name)?,
                };
                // It may have been made only just now.
                let still = patiently(|| fs::read(&still))?;
                self.has_room(still.len() as u64)?;
                write(&to, &still)?;
            }
            Beside::Movie { shown, file } => {
                let to = self.media.join(plain(file)?);
                let well = || {
                    self.has_room(shown.at_most())?;
                    shown.is_there(self.library, self.id)
                };
                well()?;
                let giver = Giver {
                    well: &well,
                    still: &|| self.small_copy(&shown.name),
                    stopped: &|| self.stop.asked(),
                };
                let movies = self.app.state::<Movies>();
                as_photo = movies.give(self.library, self.id, shown, &to, &giver)?;
                safely_there(&to, &|| self.stop.asked())?;
            }
            Beside::Sound { said, file } => {
                let to = self.media.join(plain(file)?);
                // Its copy is smaller, or not much larger.
                let original = self.library.original(self.id, &said.name)?;
                self.has_room(fs::metadata(original)?.len())?;
                let movies = self.app.state::<Movies>();
                let stopped = || self.stop.asked();
                movies.give_sound(self.library, self.id, said, &to, &stopped)?;
                safely_there(&to, &stopped)?;
            }
            Beside::Song { set, song, file } => {
                let to = self.media.join(plain(file)?);
                let gone = || Why::asked_wrong("no such song");
                let from = self.app.state::<Songs>().find(set, song);
                let from = from.ok_or_else(gone)?;
                self.has_room(fs::metadata(&from)?.len())?;
                fs::copy(from, &to)?;
                safely_there(&to, &|| self.stop.asked())?;
            }
        }
        self.say(self.done.fetch_add(1, Relaxed) + 1);
        Ok(as_photo)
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

    /// The photo as it is given away. One that can't be opened any more, or isn't there any more, is given as the
    /// largest small copy there is: a photo a little soft is better than no keepsake.
    fn photo(&self, name: &str, giving: &Giving, helper: &dyn Helper) -> Answer<Vec<u8>> {
        let (why, fact) = match self.library.original(self.id, name) {
            Ok(file) => match giving.photo(&file, helper) {
                Ok(photo) => return Ok(photo),
                Err(why) => {
                    let more = format!("{why:?}");
                    let kind = "failed";
                    (Why { kind, more }, Fact::from(why))
                }
            },
            Err(why) => {
                let fact = Fact::from(&why);
                (why.into(), fact)
            }
        };
        diary::note("a photo can't be given as it is", [fact]);
        let Some(copy) = self.small_there(name)? else {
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
        let made = copies_in_box(self.app, library, id, name, Sizes::All);
        match self.small_there(name)? {
            Some(path) => Ok(path),
            None => Err(made
                .err()
                .unwrap_or_else(|| Why::asked_wrong("a small copy that can't be made"))),
        }
    }

    /// The largest small copy there is. The one that came in the box is a smaller one.
    fn small_there(&self, name: &str) -> Answer<Option<PathBuf>> {
        for size in [1280, 480] {
            let copy = thumb_name(stem(name), size);
            if let Some(path) = self.library.small_copy(self.id, &copy)? {
                return Ok(Some(path));
            }
        }
        Ok(None)
    }
}

/// A file's name without its ending.
pub fn stem(name: &str) -> &str {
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
pub fn names(place: &Path, name: &str) -> impl Iterator<Item = PathBuf> {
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

/// How long a finished keepsake waits for its name. There is another way to give it one after that, so nobody has
/// to sit out all of what a program sends from their Desktop.
const NAME_LATER: Duration = Duration::from_secs(20);

/// Gives a whole folder its name, and says what it is called now. Nothing if it was stopped.
///
/// Windows won't do that while anything in the folder is open, and a program that keeps the Desktop online
/// reads one file after another for as long as the sending takes. After so `long` its files are put in a
/// new folder of that name instead. If that can't be done either it keeps the name it has: all of it is
/// there, and it opens just the same.
pub fn give_name(
    folder: &Path,
    place: &Path,
    name: &str,
    stopped: &dyn Fn() -> bool,
    long: Duration,
) -> io::Result<Option<PathBuf>> {
    let named = patiently_for(long, stopped, || {
        let free = names(place, name).find(|path| !path.exists());
        let free = free.ok_or(io::ErrorKind::AlreadyExists)?;
        // Windows won't put it over another folder, should one appear just now.
        fs::rename(folder, &free).map(|()| free)
    });
    let why = match named {
        Ok(free) => return Ok(Some(free)),
        Err(_) if stopped() => return Ok(None),
        Err(why) => why,
    };
    eprintln!("the folder can't be given its name: {why}");
    diary::note("a keepsake can't be given its name", [(&why).into()]);
    if let Ok(other) = make_free(place, name) {
        match put_too(folder, &other, stopped) {
            Ok(()) => {
                clear(folder);
                return Ok(Some(other));
            }
            Err(why) => {
                eprintln!("nor can its files: {why}");
                diary::note("nor can its files", [(&why).into()]);
            }
        }
        clear(&other);
    }
    if stopped() {
        return Ok(None);
    }
    // Unless the drive itself has gone.
    fs::metadata(folder)?;
    Ok(Some(folder.to_owned()))
}

/// Puts a keepsake's files in another folder too. A file that is open can't always be moved, but it can have
/// a second name, and then nothing is copied. A stick has no such thing. The page comes last, so that a
/// power cut leaves nothing that only looks whole.
fn put_too(from: &Path, to: &Path, stopped: &dyn Fn() -> bool) -> io::Result<()> {
    fs::create_dir(to.join(MEDIA))?;
    for part in [Path::new(MEDIA), Path::new("")] {
        for file in fs::read_dir(from.join(part))? {
            let file = file?;
            if file.file_type()?.is_dir() {
                continue;
            }
            if stopped() {
                return Err(io::ErrorKind::Interrupted.into());
            }
            let to = to.join(part).join(file.file_name());
            if fs::hard_link(file.path(), &to).is_err() {
                fs::copy(file.path(), &to)?;
                safely_there(&to, stopped)?;
            }
        }
    }
    Ok(())
}

/// Takes a keepsake's folder away, the page first. A file that is still open may have to stay.
fn clear(folder: &Path) {
    for part in [Path::new(""), Path::new(MEDIA)] {
        for file in fs::read_dir(folder.join(part))
            .into_iter()
            .flatten()
            .flatten()
        {
            let _ = fs::remove_file(file.path());
        }
    }
    let _ = patiently(|| fs::remove_dir_all(folder));
}

#[cfg(test)]
mod tests {
    use std::os::windows::fs::OpenOptionsExt;
    use std::time::Instant;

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
        let saved = named(&saving, NAME_LATER).unwrap().unwrap();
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
        let looking = thread::spawn(move || {
            // Longer than `patiently` waits.
            thread::sleep(Duration::from_millis(1000));
            drop(held);
        });
        let saved = named(&saving, NAME_LATER).unwrap().unwrap();
        assert_eq!(saved, temp.path().join("For Emma"));
        assert_eq!(fs::read(saved.join(PAGE)).unwrap(), b"her story");
        assert!(!saving.exists());
        looking.join().unwrap();
    }

    /// Everybody else may read a file that is open so, and change it, and take it away.
    const SHARED: u32 = 7;
    const ONLY_READ: u32 = 1;
    const NOT_SHARED: u32 = 0;

    /// A whole keepsake that waits for its name, and the movie in it, open as another program has it.
    fn whole(place: &Path, shared: u32) -> (PathBuf, File) {
        let saving = make_free(place, "For Emma (saving)").unwrap();
        fs::create_dir(saving.join(MEDIA)).unwrap();
        for (file, what) in [(PAGE, "her story"), ("media/a1.mp4", "a movie")] {
            fs::write(saving.join(file), what).unwrap();
        }
        let mut how = File::options();
        let movie = how.read(true).share_mode(shared);
        let open = movie.open(saving.join("media/a1.mp4")).unwrap();
        (saving, open)
    }

    fn is_whole(folder: &Path) {
        assert_eq!(fs::read(folder.join(PAGE)).unwrap(), b"her story");
        assert_eq!(fs::read(folder.join("media/a1.mp4")).unwrap(), b"a movie");
    }

    fn named(saving: &Path, long: Duration) -> io::Result<Option<PathBuf>> {
        let place = saving.parent().unwrap();
        give_name(saving, place, "For Emma", &|| false, long)
    }

    #[test]
    fn a_folder_in_use_for_long_is_saved_all_the_same() {
        for shared in [SHARED, ONLY_READ, NOT_SHARED] {
            let temp = tempfile::tempdir().unwrap();
            let (saving, open) = whole(temp.path(), shared);
            let saved = named(&saving, Duration::from_millis(50)).unwrap().unwrap();
            assert_eq!(saved, temp.path().join("For Emma"));
            // Only the file that is open may stay behind, and nothing that looks like a keepsake.
            assert!(!saving.join(PAGE).exists());
            assert_eq!(saving.exists(), shared != SHARED);
            drop(open);
            is_whole(&saved);
        }
    }

    #[test]
    fn a_whole_folder_is_never_thrown_away() {
        // There is no name left for it.
        let temp = tempfile::tempdir().unwrap();
        for taken in names(temp.path(), "For Emma") {
            fs::write(taken, "a file of theirs").unwrap();
        }
        let (saving, open) = whole(temp.path(), SHARED);
        drop(open);
        assert_eq!(named(&saving, NAME_LATER).unwrap().as_ref(), Some(&saving));
        is_whole(&saving);
        // With the stick pulled out there is nothing to show.
        assert!(named(&temp.path().join("gone"), NAME_LATER).is_err());
    }

    #[test]
    fn stop_is_heard_while_it_waits_for_its_name() {
        let temp = tempfile::tempdir().unwrap();
        let (saving, _open) = whole(temp.path(), SHARED);
        let begun = Instant::now();
        let stopped = || begun.elapsed() > Duration::from_millis(100);
        let saved = give_name(&saving, temp.path(), "For Emma", &stopped, NAME_LATER).unwrap();
        assert_eq!(saved, None);
        assert!(begun.elapsed() < Duration::from_secs(5));
        assert!(!temp.path().join("For Emma").exists());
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
