//! The boxes themselves: listing, making, opening, saving, copying in and throwing away.

use std::cmp::Reverse;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{self, Read};
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::sync::mpsc::channel;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;
use time::OffsetDateTime;
use uuid::Uuid;
use windows_sys::Win32::Storage::FileSystem::GetDriveTypeW;

use crate::backups;
use crate::check::{Checked, check, with_id};
use crate::disk::{
    A_WHILE, Disk, NEW, beside, is_real_file, is_real_folder, is_worn, patiently, patiently_for,
};
use crate::error::{Doing, Error, Result};
use crate::lying::{Lies, Lying};
use crate::messages::{self, Message, Note, Recording, Sounds};
use crate::names::{BoxId, file_name, folder_name};
use crate::originals::{self, Incoming, Original};
use crate::recycle::Bin;
use crate::remembered::{Known, Remembered, Whereabouts};
use crate::whole::{self, FromZip, WHOLE, no_zips, small_in_box};

const FILE: &str = "project.json";
/// Far more than any box has (the rules stop at 100,000 prints), and not enough to fill the memory.
const LARGEST_FILE: u64 = 256 << 20;
/// Folders on their way in or out. They are never listed, and [`Library::sweep`] clears them.
const ARRIVING: &str = ".arriving-";
const LEAVING: &str = ".leaving-";
/// The pile of prints left out by hand (`LEFT_OUT` in packages/autobuilder): never on the lid.
const LEFT_OUT: &str = "g-out";

/// How long a drive may take to answer before it counts as away for now. One that is asleep takes much longer, and
/// nobody should have to look at an empty table meanwhile.
const ANSWERS_WITHIN: Duration = Duration::from_secs(4);
/// When the app starts, for what can wait until the next time.
const ANSWERS_AT_ONCE: Duration = Duration::from_secs(1);

/// A folder of boxes and the folder for their small copies.
#[derive(Clone, Debug)]
pub struct Place {
    pub boxes: PathBuf,
    pub cache: PathBuf,
}

/// Every box on this PC. One of these is kept for as long as the app runs; it can be shared between
/// threads, and does one thing to the boxes at a time.
pub struct Library {
    home: Place,
    others: Vec<Place>,
    index: Mutex<Index>,
    sounds: Arc<Sounds>,
    pub(crate) disk: Disk,
    /// What was last seen on drives that may be away.
    remembered: Remembered,
    /// Where the photos and movies lie that aren't in their box.
    pub(crate) lying: Lying,
    /// Files that were changed since they were added, and aren't that photo any more.
    pub(crate) changed: Mutex<HashSet<Lies>>,
    /// Drives that gave no answer about a photo, and when.
    pub(crate) no_answer: Mutex<HashMap<PathBuf, Instant>>,
    /// Held while something is taken out of a zip: whoever wants the same one waits for it.
    pub(crate) together: Mutex<()>,
    pub(crate) from_zip: FromZip,
    /// Where each box lay that was opened: what is changed in it goes back there and nowhere else.
    opened: Mutex<HashMap<BoxId, PathBuf>>,
    /// Folders on drives that have been asked and haven't answered yet, and since when.
    asked: Arc<Mutex<HashMap<PathBuf, Instant>>>,
    pub(crate) answers_within: Duration,
    /// The tests say it for drives they haven't got.
    pub(crate) drive_of: fn(&Remembered, &Path) -> Drive,
}

/// What a folder is on.
#[derive(Clone, Copy, PartialEq)]
pub(crate) enum Drive {
    /// The app's own. It is always there, so whatever is missing from it was moved or put away by the person.
    Own,
    /// Another disk, or another computer.
    Other,
    /// Another stick or card may be in its place today.
    Stick,
}

/// Where each box was last seen.
type Index = HashMap<BoxId, Home>;

#[derive(Clone)]
pub(crate) struct Home {
    pub folder: PathBuf,
    /// This box's own small copies.
    pub cache: PathBuf,
}

/// What the Boxes screen shows (`BoxSummary` in the app's storage.ts), and the folder's name.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BoxSummary {
    pub id: String,
    pub title: String,
    pub subjects: Vec<String>,
    pub updated_at: String,
    pub photo_count: usize,
    pub movie_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cover_asset_id: Option<String>,
    /// Quarter turns the person gave it.
    pub cover_turns: u8,
    /// "Emma (copy)": tells two boxes with the same lid apart.
    pub folder: String,
    /// It can't be reached just now, and this is where it is. Only its name is known then.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub away: Option<Away>,
}

/// A drive or another computer that doesn't answer.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Away {
    /// None for a path that names neither.
    #[serde(flatten)]
    pub at: Option<Whereabouts>,
}

/// The boxes, the last one changed first, and the folders that look like boxes but can't be read.
#[derive(Debug, Default)]
pub struct Shelf {
    pub boxes: Vec<BoxSummary>,
    pub unreadable: Vec<Unreadable>,
}

#[derive(Debug)]
pub struct Unreadable {
    pub folder: PathBuf,
    pub why: Error,
}

#[derive(Debug)]
pub struct Opened {
    pub project_json: String,
    /// Set when the box's own file was missing or damaged, and an earlier copy was opened.
    pub earlier: Option<Earlier>,
}

#[derive(Debug)]
pub struct Earlier {
    pub saved_at: OffsetDateTime,
    /// What was wrong with the box's file. Empty when it was missing.
    pub problems: Vec<String>,
    /// The damaged file's new name in the box's folder.
    pub kept_aside: Option<String>,
}

#[derive(Debug)]
pub struct Saved {
    pub backup: Backup,
}

/// The save itself is safe in every case.
#[derive(Debug)]
pub enum Backup {
    Made,
    /// The last one is less than ten minutes old.
    NotDue,
    Failed(io::Error),
}

#[derive(Debug)]
pub struct Arrived {
    pub id: BoxId,
    pub folder: PathBuf,
    /// This box was here already, so it came as a second one with an id of its own.
    pub second: bool,
    /// Links and junctions that were not followed.
    pub links_left_out: usize,
}

/// All that a look at the places found.
struct Scanned {
    found: Vec<(Home, Reading)>,
    unreadable: Vec<Unreadable>,
    /// Boxes that can't be reached just now, those too that were taken off the shelf.
    away: Vec<Known>,
    /// Nor can the drive that new boxes go on.
    home_is_away: bool,
}

/// Places that gave no answer. They are asked before the boxes are locked: whoever is busy with another box, or
/// wants a photo of it, never waits for a drive that is asleep.
type Silent = HashSet<PathBuf>;

/// What a place answered.
enum Answer {
    Folders(Vec<(String, PathBuf)>),
    /// The drive is there, but this folder isn't.
    NoFolder,
    Failed(io::Error),
    /// Nothing at all, or not in time.
    Away,
}

pub(crate) struct Reading {
    pub checked: Checked,
    earlier: Option<Earlier>,
}

enum FileState {
    Good(Checked),
    Missing,
    Damaged(Vec<String>),
}

impl Library {
    /// `home` is where new boxes go. `others` are places boxes were kept before: those stay where
    /// they are and still open (S3). A place that is missing, such as an unplugged drive, is empty.
    pub fn new(home: Place, others: Vec<Place>) -> Self {
        Self::on(Disk::default(), home, others)
    }

    pub(crate) fn on(disk: Disk, home: Place, others: Vec<Place>) -> Self {
        Self {
            home,
            others,
            index: Mutex::default(),
            sounds: Arc::default(),
            disk,
            remembered: Remembered::default(),
            lying: Lying::default(),
            changed: Mutex::default(),
            no_answer: Mutex::default(),
            together: Mutex::default(),
            from_zip: no_zips,
            opened: Mutex::default(),
            asked: Arc::default(),
            answers_within: ANSWERS_WITHIN,
            drive_of,
        }
    }

    /// The same, and which boxes there are is kept in this file: those on a drive that is away when the app starts
    /// are on the shelf all the same.
    #[must_use]
    pub fn remembering(self, file: PathBuf) -> Self {
        Self {
            remembered: Remembered::in_file(file),
            ..self
        }
    }

    /// The same, and where the photos of each box lie is kept in this folder, which is never in a box. `from_zip` reads
    /// the ones that lie in a zip.
    #[must_use]
    pub fn finding(self, folder: PathBuf, from_zip: FromZip) -> Self {
        Self {
            lying: Lying::in_folder(folder),
            from_zip,
            ..self
        }
    }

    /// Clears what a crash or a power cut left half done: boxes half copied in, boxes half thrown
    /// away, photos half added. Call it once, when the app starts and nothing else is going on.
    pub fn sweep(&self) {
        let silent = self.silent(self.all_places(), ANSWERS_AT_ONCE);
        for place in self.places() {
            let Answer::Folders(folders) = self.ask(&place.boxes, &silent) else {
                continue;
            };
            for (name, folder) in folders {
                if is_passing(&name) {
                    let _ = fs::remove_dir_all(&folder);
                    continue;
                }
                let _ = fs::remove_file(beside(&folder.join(FILE), NEW));
                backups::sweep(&folder);
                if let Ok(originals) = originals_in(&folder) {
                    originals::sweep(&originals);
                }
                whole::sweep(&folder);
            }
            // What was taken out of a zip is taken out again when it is wanted.
            for cache in fs::read_dir(&place.cache).into_iter().flatten().flatten() {
                if cache.file_type().is_ok_and(|t| t.is_dir()) {
                    let _ = fs::remove_dir_all(cache.path().join(WHOLE));
                }
            }
        }
    }

    // ---- The shelf ---------------------------------------------------------------------------------

    /// Every box. One that can't be read is set apart and never stops the others.
    ///
    /// A box folder someone copied by hand in Explorer has the same id as the first; it is given its
    /// own here, so that saving one never writes over the other.
    pub fn list(&self) -> Shelf {
        let silent = self.silent(self.all_places(), self.answers_within);
        let now = self.scan(&mut self.lock(), &silent);
        if now.unreadable.is_empty() {
            let away: HashSet<&str> = now.away.iter().map(|k| k.id.as_str()).collect();
            let is = |r: &Reading, id| r.checked.id == id;
            self.lying.tidy(|id| {
                let id_text = id.to_string();
                away.contains(id_text.as_str()) || now.found.iter().any(|(_, r)| is(r, id))
            });
        }
        let mut boxes: Vec<BoxSummary> = now.found.iter().map(|(h, r)| summary(h, r)).collect();
        boxes.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        // Nobody knows when those were last changed, so they stand after the others.
        let away = now.away.into_iter().filter(|k| !k.off);
        boxes.extend(away.map(out_of_reach));
        Shelf {
            boxes,
            unreadable: now.unreadable,
        }
    }

    /// Makes a new box from its first file, in a folder named after its lid: "Emma", then "Emma 2".
    pub fn create(&self, project_json: &str, now: OffsetDateTime) -> Result<BoxId> {
        let new = check(project_json)?;
        let silent = self.silent(self.all_places(), self.answers_within);
        let mut index = self.lock();
        let there = self.scan(&mut index, &silent);
        if index.contains_key(&new.id) {
            return Err(Error::AlreadyHere);
        }
        if there.home_is_away {
            return Err(Error::Away);
        }
        let arriving = self.passing_folder(ARRIVING)?;
        let made = self
            .disk
            .write_whole(&arriving.join(FILE), new.text.as_bytes())
            .and_then(|()| backups::keep(&self.disk, &arriving, &new.text, now))
            .doing("making the box")
            .and_then(|_| self.give_name(&arriving, &folder_name(&new.peek.meta.subjects)));
        let folder = made.inspect_err(|_| {
            let _ = fs::remove_dir_all(&arriving);
        })?;
        self.opened().insert(new.id, folder.clone());
        self.saw(&new, &folder);
        index.insert(new.id, self.home.home_of(new.id, folder));
        Ok(new.id)
    }

    /// Opens a box. If its file is missing or fails its check, the newest good backup takes its
    /// place, and a damaged file is kept aside in the box's folder.
    pub fn open(&self, id: BoxId, now: OffsetDateTime) -> Result<Opened> {
        let silent = self.silent_for(id);
        // Held to the end, so a save can't land in between and be taken for the damaged file.
        let mut index = self.lock();
        let (home, mut reading) = self.find(&mut index, id, &silent)?;
        self.opened().insert(id, home.folder.clone());
        self.saw(&reading.checked, &home.folder);
        if let Some(earlier) = &mut reading.earlier {
            // If this can't be done now (a full disk), the box still opens, and the next save tries
            // again.
            if let Ok(name) = self.set_aside(&home.folder, now) {
                earlier.kept_aside = name;
                let text = reading.checked.text.as_bytes();
                let _ = self.disk.write_whole(&home.folder.join(FILE), text);
            }
        }
        Ok(Opened {
            project_json: reading.checked.text,
            earlier: reading.earlier,
        })
    }

    /// Saves a box. After a crash or a power cut at any moment, the box is as it was or as it was
    /// meant to be. The text is written as it comes, `updatedAt` and all.
    pub fn save(&self, id: BoxId, project_json: &str, now: OffsetDateTime) -> Result<Saved> {
        let new = check(project_json)?;
        if new.id != id {
            return Err(Error::AnotherBox);
        }
        let silent = self.silent_for(id);
        let mut index = self.lock();
        // Another box may have this number, too, and be the only one there while the one they changed was on a drive
        // that is away. What they changed goes back where it came from: that one is waited for.
        let from = self.opened().get(&id).cloned();
        if let Some(from) = from
            && index.get(&id).is_none_or(|home| home.folder != from)
        {
            if self.is_out_of_reach(&from, &silent) {
                return Err(Error::Away);
            }
            self.scan(&mut index, &silent);
        }
        let (home, whole) = match self.find(&mut index, id, &silent) {
            Ok((home, reading)) => (home, reading.earlier.is_none()),
            // Nothing good is left on the disk, but the app holds a good box: this is what saves it.
            Err(Error::Damaged(problems)) => {
                let home = index.get(&id).cloned();
                (home.ok_or(Error::Damaged(problems))?, false)
            }
            Err(e) => return Err(e),
        };
        self.opened().insert(id, home.folder.clone());
        if !whole {
            self.set_aside(&home.folder, now)
                .doing("keeping the damaged file aside")?;
        }
        self.disk
            .write_whole(&home.folder.join(FILE), new.text.as_bytes())
            .doing("saving the box")?;
        self.saw(&new, &home.folder);
        messages::saved(&home.folder, &new.text);
        let backup = match backups::keep(&self.disk, &home.folder, &new.text, now) {
            Ok(true) => Backup::Made,
            Ok(false) => Backup::NotDue,
            Err(e) => Backup::Failed(e),
        };
        Ok(Saved { backup })
    }

    // ---- Coming and going --------------------------------------------------------------------------

    /// Copies a box folder in from anywhere, such as a USB stick (S8). Nothing here is overwritten,
    /// and until all of it is on the disk it isn't a box. Files the family put in the folder
    /// themselves come too.
    pub fn copy_in(&self, from: &Path) -> Result<Arrived> {
        // Nothing is copied unless it is a box that opens.
        read_box(from)?;
        let (folders, files, links_left_out) = everything_in(from).doing("reading the box")?;
        let arriving = self.passing_folder(ARRIVING)?;
        let copied = || -> io::Result<()> {
            for folder in folders {
                fs::create_dir(arriving.join(folder))?;
            }
            for file in files {
                self.disk
                    .copy_file(&from.join(&file), &arriving.join(&file))?;
            }
            Ok(())
        };
        let arrived = copied()
            .doing("copying the box in")
            .and_then(|()| self.take_in(&arriving))
            .inspect_err(|_| {
                let _ = fs::remove_dir_all(&arriving);
            })?;
        Ok(Arrived {
            links_left_out,
            ..arrived
        })
    }

    /// Gives a box that has been copied whole its name, and its own id if this one is taken.
    fn take_in(&self, arriving: &Path) -> Result<Arrived> {
        let silent = self.silent(self.all_places(), self.answers_within);
        let mut index = self.lock();
        let now = self.scan(&mut index, &silent);
        let checked = read_box(arriving)?.checked;
        // One that was taken off the shelf has given its number back.
        let is_away = |k: &Known| !k.off && k.id == checked.id.to_string();
        let second = index.contains_key(&checked.id) || now.away.iter().any(is_away);
        let mut name = folder_name(&checked.peek.meta.subjects);
        let mut id = checked.id;
        if second {
            id = BoxId::fresh();
            self.give_id(arriving, id)?;
            // What isn't in the folder lies where it does for the first one.
            let _ = self.lying.copy(checked.id, id);
            name.push_str(" (copy)");
        }
        let folder = self.give_name(arriving, &name)?;
        index.insert(id, self.home.home_of(id, folder.clone()));
        Ok(Arrived {
            id,
            folder,
            second,
            links_left_out: 0,
        })
    }

    /// Throws a box away, whole, into `bin`. If the bin doesn't take it, the box stays, and the app
    /// can ask whether to [remove it for good](Self::remove_for_good).
    pub fn throw_away(&self, id: BoxId, bin: &dyn Bin) -> Result<()> {
        let silent = self.silent_for(id);
        let mut index = self.lock();
        let (home, _) = self.find(&mut index, id, &silent)?;
        bin.take(&home.folder).map_err(Error::NotRecycled)?;
        if fs::symlink_metadata(&home.folder).is_ok() {
            return Err(Error::NotRecycled(io::Error::other(
                "the folder is still there",
            )));
        }
        index.remove(&id);
        self.opened().remove(&id);
        self.remembered.forget(id);
        self.lying.let_go(id);
        clear_cache(&home);
        Ok(())
    }

    /// Takes a box off the shelf that can't be reached, and won't be: its stick was given away. Nothing of the box
    /// itself is touched. Should it be reached again after all, it is back on the shelf.
    pub fn take_off(&self, id: BoxId) {
        // Whoever is looking through the boxes would write down what it knew before.
        let _index = self.lock();
        self.remembered.take_off(id);
    }

    /// Removes a box and everything in it, with no way back. A link in it is removed; what it leads
    /// to is not touched.
    pub fn remove_for_good(&self, id: BoxId) -> Result<()> {
        let silent = self.silent_for(id);
        let mut index = self.lock();
        let (home, _) = self.find(&mut index, id, &silent)?;
        // Off the shelf in one move, so half a box is never left on it.
        let leaving = home
            .folder
            .with_file_name(format!("{LEAVING}{}", Uuid::new_v4()));
        self.disk
            .move_new(&home.folder, &leaving)
            .doing("throwing the box away")?;
        index.remove(&id);
        self.opened().remove(&id);
        self.remembered.forget(id);
        self.lying.forget(id);
        // What can't be removed now (a movie still playing) goes at the next start.
        let _ = fs::remove_dir_all(&leaving);
        clear_cache(&home);
        Ok(())
    }

    // ---- Photos and movies -------------------------------------------------------------------------

    /// Where a box's photos and movies go and where its small copies go, for `crates/indexer`, which
    /// writes many at once. The cache may not be made yet, and nor may the first when nothing is `to_copy` there.
    pub fn folders(&self, id: BoxId, to_copy: bool) -> Result<(PathBuf, PathBuf)> {
        let home = self.place_of(id)?;
        let originals = if to_copy {
            originals::make_folder(&home.folder)?
        } else {
            let mut folder = home.folder;
            for part in originals::FOLDER {
                folder.push(part);
                if !is_real_folder(&folder) && fs::symlink_metadata(&folder).is_ok() {
                    return Err(Error::Link);
                }
            }
            folder
        };
        Ok((originals, home.cache))
    }

    /// Where what the app makes for a box goes, such as its small copies. It may not be made yet, and nor may
    /// anything have been put in the box.
    pub fn cache_of(&self, id: BoxId) -> Result<PathBuf> {
        Ok(self.place_of(id)?.cache)
    }

    /// Begins copying a photo or movie into a box, for a caller that has it in pieces.
    pub fn begin_original(&self, id: BoxId) -> Result<Incoming> {
        let home = self.place_of(id)?;
        Incoming::begin(&self.disk, &home.folder)
    }

    /// Copies a photo or movie into a box, once. `name` must be the one its contents give it, as
    /// importer.ts names them: `a`, the first 20 digits of its SHA-256, and the ending.
    pub fn put_original(&self, id: BoxId, name: &str, data: &mut dyn Read) -> Result<Original> {
        file_name(name)?;
        let mut incoming = self.begin_original(id)?;
        io::copy(data, &mut incoming).doing("copying into the box")?;
        incoming.finish_as(name)
    }

    /// Keeps a small copy. It can always be made again, so nothing waits for it to reach the disk.
    pub fn put_small_copy(&self, id: BoxId, name: &str, bytes: &[u8]) -> Result<()> {
        let name = file_name(name)?;
        let cache = self.place_of(id)?.cache;
        fs::create_dir_all(&cache).doing("making the cache")?;
        if !is_real_folder(&cache) {
            return Err(Error::Link);
        }
        let path = cache.join(name);
        let part = beside(&path, &format!("{}.part", Uuid::new_v4()));
        let done = fs::write(&part, bytes)
            .and_then(|()| patiently_for(A_WHILE, &|| false, || fs::rename(&part, &path)));
        if done.is_err() {
            let _ = patiently(|| fs::remove_file(&part));
        }
        done.doing("keeping a small copy")
    }

    /// Where a small copy lies: in the cache, or else the one that came in the box. `None` means it has to be made
    /// again: that is never an error.
    pub fn small_copy(&self, id: BoxId, name: &str) -> Result<Option<PathBuf>> {
        let name = file_name(name)?;
        let home = self.place_of(id)?;
        let path = home.cache.join(name);
        if is_real_folder(&home.cache) && is_real_file(&path) {
            return Ok(Some(path));
        }
        // There is one size of them in the box: for the smallest it does as well.
        let other = name
            .strip_suffix("-160.jpg")
            .map(|id| format!("{id}-480.jpg"));
        Ok(small_in_box(&home, other.as_deref().unwrap_or(name)))
    }

    // ---- Messages ----------------------------------------------------------------------------------

    /// Somebody begins to speak.
    pub fn begin_message(&self, id: BoxId, note: &Note) -> Result<Recording> {
        let home = self.place_of(id)?;
        Recording::begin(&self.disk, &home.folder, note, Arc::clone(&self.sounds))
    }

    /// Copies a sound that somebody has already into a box: a message, with a `note` for which photo, or a song.
    /// `ending` is its own, without the dot.
    pub fn bring_sound(
        &self,
        id: BoxId,
        note: Option<&Note>,
        data: &mut dyn Read,
        ending: &str,
    ) -> Result<Original> {
        let home = self.place_of(id)?;
        let mut incoming = Incoming::begin(&self.disk, &home.folder)?;
        io::copy(data, &mut incoming).doing("copying into the box")?;
        let mut known = self.sounds.once_gone(&incoming.place(ending));
        let original = incoming.finish(ending)?;
        if let Some(note) = note {
            messages::remember(&self.disk, &home.folder, &original.file_name, note)?;
            known.told.insert(original.file_name.clone());
        }
        Ok(original)
    }

    /// What was said and is on no photo yet, as the PC stopped before the box was saved with it. It is
    /// finished here if need be, and found again until the box has been saved with it.
    pub fn messages_found(&self, id: BoxId) -> Result<Vec<Message>> {
        let silent = self.silent_for(id);
        let (home, reading) = self.find(&mut self.lock(), id, &silent)?;
        messages::found(
            &self.disk,
            &home.folder,
            &reading.checked.text,
            &self.sounds,
        )
    }

    /// The box is closed as it was saved, and nothing can be undone any more: messages that were replaced or
    /// removed go into `bin`. Those that an earlier copy of the box still names stay, and so do all of them
    /// where there is no bin. Says which files are gone.
    pub fn close(&self, id: BoxId, bin: &dyn Bin) -> Result<Vec<String>> {
        let silent = self.silent_for(id);
        let unused = {
            let mut known = self.sounds.lock();
            let (home, reading) = self.find(&mut self.lock(), id, &silent)?;
            if reading.earlier.is_some() {
                return Ok(Vec::new());
            }
            let nodes = &reading.checked.peek.nodes;
            let there: HashSet<&str> = nodes.iter().map(|n| n.id.as_str()).collect();
            let earlier = || earlier_copies(&home.folder);
            let text = &reading.checked.text;
            let unused = messages::unused(&home.folder, text, &there, &known.told, earlier)
                .doing("looking for messages nobody needs")?;
            self.sounds.leave(&mut known, unused)
        };
        // Windows may ask before it takes something large, and nothing else has to wait for that.
        let mut gone = Vec::new();
        for leaving in unused {
            if bin.take(&leaving.file).is_ok()
                && let Some(name) = leaving.file.file_name()
            {
                gone.push(name.to_string_lossy().into_owned());
            }
        }
        Ok(gone)
    }

    // ---- Finding boxes -----------------------------------------------------------------------------

    fn places(&self) -> impl Iterator<Item = &Place> {
        std::iter::once(&self.home).chain(&self.others)
    }

    /// Nothing is left half changed in the index if a thread stops, so it stays good to use.
    fn lock(&self) -> MutexGuard<'_, Index> {
        self.index.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn opened(&self) -> MutexGuard<'_, HashMap<BoxId, PathBuf>> {
        self.opened.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(crate) fn drive_of(&self, folder: &Path) -> Drive {
        (self.drive_of)(&self.remembered, folder)
    }

    fn all_places(&self) -> impl Iterator<Item = &Path> {
        self.places().map(|place| place.boxes.as_path())
    }

    /// Which of these places give no answer. They are asked all at once.
    fn silent<'a>(&self, places: impl Iterator<Item = &'a Path>, long: Duration) -> Silent {
        // The app's own drive is always there.
        let places = places.filter(|place| self.drive_of(place) != Drive::Own);
        thread::scope(|all| {
            let ask = |place: &'a Path| {
                let asked = move || matches!(self.ask_for(place, long), Answer::Away);
                (place, all.spawn(asked))
            };
            let asked: Vec<_> = places.map(ask).collect();
            asked
                .into_iter()
                .filter_map(|(place, asked)| asked.join().ok()?.then(|| place.to_owned()))
                .collect()
        })
    }

    /// The same before something is done with one box. The other places matter only when it isn't where it was.
    fn silent_for(&self, id: BoxId) -> Silent {
        let last = self.lock().get(&id).map(|home| home.folder.clone());
        let opened = self.opened().get(&id).cloned();
        if let Some(folder) = last
            && opened.is_none_or(|opened| opened == folder)
        {
            let silent = self.silent(folder.parent().into_iter(), self.answers_within);
            if !silent.is_empty() || folder.join(FILE).is_file() {
                return silent;
            }
        }
        self.silent(self.all_places(), self.answers_within)
    }

    fn ask(&self, folder: &Path, silent: &Silent) -> Answer {
        if silent.contains(folder) {
            return Answer::Away;
        }
        self.ask_for(folder, self.answers_within)
    }

    /// Asks for the boxes in a folder. A drive that is asleep, or a network that is gone, can hold up whoever asks for
    /// a minute, so somebody else asks, and is waited for only so `long`. Until they are back nobody asks again.
    fn ask_for(&self, folder: &Path, long: Duration) -> Answer {
        if self.drive_of(folder) == Drive::Own {
            return answer(&self.disk, folder);
        }
        let folder = folder.to_owned();
        loop {
            let mut asked = locked(&self.asked);
            match asked.get(&folder) {
                None => {
                    asked.insert(folder.clone(), Instant::now());
                    break;
                }
                Some(since) if since.elapsed() >= long => return Answer::Away,
                Some(_) => {}
            }
            drop(asked);
            thread::sleep(Duration::from_millis(20));
        }
        let (tell, hear) = channel();
        let (disk, asked) = (self.disk.clone(), Arc::clone(&self.asked));
        thread::spawn(move || {
            let answer = answer(&disk, &folder);
            locked(&asked).remove(&folder);
            let _ = tell.send(answer);
        });
        hear.recv_timeout(long).unwrap_or(Answer::Away)
    }

    fn saw(&self, checked: &Checked, folder: &Path) {
        self.remembered.saw(Known::of(checked, folder));
    }

    /// Whether a box's folder is where nobody can look just now.
    fn is_out_of_reach(&self, folder: &Path, silent: &Silent) -> bool {
        let Some(place) = folder.parent() else {
            return false;
        };
        match self.ask(place, silent) {
            Answer::Away => true,
            Answer::Folders(there) => {
                !there.iter().any(|(_, f)| f == folder) && self.drive_of(place) == Drive::Stick
            }
            Answer::NoFolder => self.drive_of(place) != Drive::Own,
            Answer::Failed(_) => false,
        }
    }

    /// Reads every box there is, and remembers where each one lies.
    fn scan(&self, index: &mut Index, silent: &Silent) -> Scanned {
        let mut found = Vec::new();
        let mut unreadable = Vec::new();
        let earlier = self.remembered.boxes();
        let mut away = Vec::new();
        let mut home_is_away = false;
        for place in self.places() {
            let drive = self.drive_of(&place.boxes);
            let here = |k: &&Known| k.folder.parent() == Some(&place.boxes);
            let known: Vec<&Known> = earlier.iter().filter(here).collect();
            let folders = match self.ask(&place.boxes, silent) {
                Answer::Folders(folders) => folders,
                // The first box makes the folder. But where there were boxes, another stick may be in its place.
                Answer::NoFolder if known.is_empty() || drive == Drive::Own => continue,
                Answer::Failed(source) => {
                    unreadable.push(Unreadable {
                        folder: place.boxes.clone(),
                        why: Error::Io {
                            doing: "listing the boxes",
                            source,
                        },
                    });
                    away.extend(known.into_iter().cloned());
                    continue;
                }
                answer => {
                    let is_home = place.boxes == self.home.boxes;
                    // Where nothing is waited for any more, nobody is told. New boxes would go on this one, though.
                    let let_go = !known.is_empty() && known.iter().all(|k| k.off);
                    if is_home || !let_go {
                        unreadable.push(Unreadable {
                            folder: place.boxes.clone(),
                            why: Error::Away,
                        });
                    }
                    home_is_away |= matches!(answer, Answer::Away) && is_home;
                    away.extend(known.into_iter().cloned());
                    continue;
                }
            };
            if drive == Drive::Stick {
                let gone = |k: &&Known| !folders.iter().any(|(_, f)| *f == k.folder);
                away.extend(known.into_iter().filter(gone).cloned());
            }
            for (name, folder) in folders {
                if is_passing(&name) {
                    continue;
                }
                match read_box(&folder) {
                    Ok(reading) => found.push((place.home_of(reading.checked.id, folder), reading)),
                    Err(Error::NotABox) => {}
                    Err(why) => unreadable.push(Unreadable { folder, why }),
                }
            }
        }

        // A box we know whose file can't be read just now (a sync program holds it) is still there,
        // and still has its id.
        let known = std::mem::take(index);
        for (id, home) in &known {
            let held = |u: &Unreadable| {
                u.folder == home.folder && matches!(u.why, Error::Io { .. } | Error::Newer(_))
            };
            if unreadable.iter().any(held) {
                index.insert(*id, home.clone());
            }
        }
        // Two folders with one id: the box that was opened keeps it, as changes to that one may still wait to be
        // saved, then the one we already know, or else the one made first.
        let opened = self.opened().clone();
        found.sort_by_cached_key(|(home, reading)| {
            let id = &reading.checked.id;
            let open = opened.get(id) == Some(&home.folder);
            let known = known.get(id).is_some_and(|k| k.folder == home.folder);
            let made = fs::metadata(&home.folder).and_then(|m| m.created()).ok();
            (Reverse(open), Reverse(known), made, home.folder.clone())
        });
        let mut boxes = Vec::new();
        for (mut home, mut reading) in found {
            if index.contains_key(&reading.checked.id) {
                let id = BoxId::fresh();
                let first = reading.checked.id;
                match self
                    .give_id(&home.folder, id)
                    .and_then(|()| read_box(&home.folder))
                {
                    Ok(again) => {
                        let _ = self.lying.copy(first, id);
                        reading = again;
                    }
                    Err(why) => {
                        unreadable.push(Unreadable {
                            folder: home.folder,
                            why,
                        });
                        continue;
                    }
                }
                home.cache.set_file_name(id.to_string());
            }
            index.insert(reading.checked.id, home.clone());
            boxes.push((home, reading));
        }
        // One damaged past reading keeps its place too: if it is open in the app, the next save is
        // what brings it back.
        for (id, home) in known {
            if !index.contains_key(&id) && unreadable.iter().any(|u| u.folder == home.folder) {
                index.insert(id, home);
            }
        }
        // Of two with one id, the one that can be reached counts.
        away.retain(|k| BoxId::parse(&k.id).is_ok_and(|id| !index.contains_key(&id)));
        let seen = boxes
            .iter()
            .map(|(home, r)| Known::of(&r.checked, &home.folder));
        let mut now: Vec<Known> = seen.collect();
        // One whose file is only held, or damaged, is still there.
        let held = |k: &&Known| unreadable.iter().any(|u| u.folder == k.folder);
        now.extend(earlier.iter().filter(held).cloned());
        now.extend(away.iter().cloned());
        self.remembered.now(now);
        Scanned {
            found: boxes,
            unreadable,
            away,
            home_is_away,
        }
    }

    /// Finds a box and reads it. Always looks inside: folders can be renamed or swapped in Explorer
    /// while the app is open, and one box must never be saved over another.
    fn find(&self, index: &mut Index, id: BoxId, silent: &Silent) -> Result<(Home, Reading)> {
        let mut why = Error::NoSuchBox;
        if let Some(home) = index.get(&id) {
            if let Some(place) = home.folder.parent()
                && matches!(self.ask(place, silent), Answer::Away)
            {
                return Err(Error::Away);
            }
            match read_box(&home.folder) {
                Ok(reading) if reading.checked.id == id => return Ok((home.clone(), reading)),
                Ok(_) | Err(Error::NotABox) => {}
                Err(e) => why = e,
            }
        }
        let now = self.scan(index, silent);
        let is_it = |(_, reading): &(Home, Reading)| reading.checked.id == id;
        now.found.into_iter().find(is_it).ok_or_else(|| {
            if now.away.iter().any(|k| k.id == id.to_string()) {
                Error::Away
            } else {
                why
            }
        })
    }

    /// A box as it was last saved.
    pub(crate) fn saved(&self, id: BoxId) -> Result<Reading> {
        let silent = self.silent_for(id);
        Ok(self.find(&mut self.lock(), id, &silent)?.1)
    }

    /// Where a box lies, for its photos: asked for hundreds of times in a row, so it only makes sure
    /// that the folder is still there. Photos are named after what is in them, so the wrong one can't
    /// be shown.
    pub(crate) fn place_of(&self, id: BoxId) -> Result<Home> {
        // Looked at without the lock, too: a drive may take its time over this.
        let last = self.lock().get(&id).cloned();
        if let Some(home) = &last
            && is_real_folder(&home.folder)
        {
            return Ok(home.clone());
        }
        let silent = self.silent_for(id);
        if last.is_some_and(|home| home.folder.parent().is_some_and(|p| silent.contains(p))) {
            return Err(Error::Away);
        }
        let mut index = self.lock();
        let now = self.scan(&mut index, &silent);
        let is_away = || now.away.iter().any(|k| k.id == id.to_string());
        index.get(&id).cloned().ok_or_else(|| {
            if is_away() {
                Error::Away
            } else {
                Error::NoSuchBox
            }
        })
    }

    // ---- Folders and files -------------------------------------------------------------------------

    /// A new folder beside the boxes that isn't one yet.
    fn passing_folder(&self, prefix: &str) -> Result<PathBuf> {
        let folder = self.home.boxes.join(format!("{prefix}{}", Uuid::new_v4()));
        fs::create_dir_all(&folder).doing("making a folder for the box")?;
        Ok(folder)
    }

    /// Turns a finished folder into a box: "Emma", or "Emma 2" if there is anything by that name.
    fn give_name(&self, arriving: &Path, name: &str) -> Result<PathBuf> {
        for n in 1u32.. {
            let folder = self.home.boxes.join(match n {
                1 => name.to_owned(),
                _ => format!("{name} {n}"),
            });
            // The cache may be a folder beside the boxes that hasn't been made yet.
            if folder.as_os_str().eq_ignore_ascii_case(&self.home.cache) {
                continue;
            }
            match self.disk.move_new(arriving, &folder) {
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {}
                done => return done.map(|()| folder).doing("naming the box's folder"),
            }
        }
        Err(Error::AlreadyHere)
    }

    /// Gives every readable copy of a box's file another id. Damaged ones stay as they are.
    fn give_id(&self, folder: &Path, id: BoxId) -> Result<()> {
        let backups = folder.join(backups::FOLDER);
        let earlier = backups::kept(folder)
            .into_iter()
            .map(|b| backups.join(b.name));
        for path in std::iter::once(folder.join(FILE)).chain(earlier) {
            if let Ok(FileState::Good(checked)) = read_file(&path)
                && let Some(text) = with_id(&checked.text, id)
            {
                check(&text)?;
                self.disk
                    .write_whole(&path, text.as_bytes())
                    .doing("giving the copy its own id")?;
            }
        }
        Ok(())
    }

    /// Moves a damaged file out of the way, still in the box's folder. Nothing deletes it.
    fn set_aside(&self, folder: &Path, now: OffsetDateTime) -> io::Result<Option<String>> {
        let file = folder.join(FILE);
        if matches!(fs::symlink_metadata(&file), Err(e) if e.kind() == io::ErrorKind::NotFound) {
            return Ok(None);
        }
        let stamp = backups::stamp(now)?;
        for n in 1u32.. {
            let name = match n {
                1 => format!("project damaged {stamp}.json"),
                _ => format!("project damaged {stamp} {n}.json"),
            };
            match self.disk.move_new(&file, &folder.join(&name)) {
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {}
                done => return done.map(|()| Some(name)),
            }
        }
        Err(io::ErrorKind::AlreadyExists.into())
    }
}

impl Place {
    fn home_of(&self, id: BoxId, folder: PathBuf) -> Home {
        Home {
            folder,
            cache: self.cache.join(id.to_string()),
        }
    }
}

fn summary(home: &Home, reading: &Reading) -> BoxSummary {
    let peek = &reading.checked.peek;
    // A photo rather than a movie, and either rather than one they left out.
    let cover = peek
        .nodes
        .iter()
        .filter(|n| n.kind == "photo" || n.kind == "video")
        .min_by_key(|n| (n.group_id == LEFT_OUT, n.kind != "photo"));
    let count = |kind| peek.assets.iter().filter(|a| a.kind == kind).count();
    let folder = home.folder.file_name().unwrap_or_default();
    BoxSummary {
        id: peek.project_id.clone(),
        title: peek.meta.title.clone(),
        subjects: peek.meta.subjects.clone(),
        updated_at: peek.meta.updated_at.clone(),
        photo_count: count("image"),
        movie_count: count("video"),
        cover_asset_id: cover.and_then(|n| n.asset_id.clone()),
        cover_turns: cover.map_or(0, |n| n.quarter_turns),
        folder: folder.to_string_lossy().into_owned(),
        away: None,
    }
}

/// A box nobody can look into just now.
fn out_of_reach(known: Known) -> BoxSummary {
    let folder = known.folder.file_name().unwrap_or_default();
    BoxSummary {
        folder: folder.to_string_lossy().into_owned(),
        away: Some(Away {
            at: Whereabouts::of(&known.folder),
        }),
        id: known.id,
        title: known.title,
        subjects: Vec::new(),
        updated_at: String::new(),
        photo_count: 0,
        movie_count: 0,
        cover_asset_id: None,
        cover_turns: 0,
    }
}

/// Reads a box: its file, or else its newest good backup. Changes nothing.
fn read_box(folder: &Path) -> Result<Reading> {
    let problems = match read_file(&folder.join(FILE))? {
        FileState::Good(checked) => {
            return Ok(Reading {
                checked,
                earlier: None,
            });
        }
        FileState::Missing => Vec::new(),
        FileState::Damaged(problems) => problems,
    };
    let backups = backups::kept(folder);
    if problems.is_empty() {
        if backups.is_empty() {
            return Err(Error::NotABox);
        }
        // A drive that is only just back may not have shown it, and an earlier copy must never take its place.
        if let FileState::Good(checked) = read_file(&folder.join(FILE))? {
            return Ok(Reading {
                checked,
                earlier: None,
            });
        }
    }
    for backup in backups.into_iter().rev() {
        let path = folder.join(backups::FOLDER).join(&backup.name);
        if let Ok(FileState::Good(checked)) = read_file(&path) {
            let earlier = Earlier {
                saved_at: backup.at,
                problems,
                kept_aside: None,
            };
            return Ok(Reading {
                checked,
                earlier: Some(earlier),
            });
        }
    }
    Err(Error::Damaged(problems))
}

/// Everything a box's file has been before: its backups, and damaged ones kept aside.
fn earlier_copies(home: &Path) -> io::Result<Vec<Vec<u8>>> {
    let mut texts = Vec::new();
    for folder in [home.join(backups::FOLDER), home.to_owned()] {
        if !is_real_folder(&folder) {
            continue;
        }
        for file in fs::read_dir(&folder)? {
            let path = file?.path();
            let is_copy = path.extension().is_some_and(|e| e == "json") && is_real_file(&path);
            if is_copy && path != home.join(FILE) {
                texts.push(fs::read(path)?);
            }
        }
    }
    Ok(texts)
}

/// A file that is only in use, or not ours to read, is an error and not damage: nothing may be put in
/// its place.
fn read_file(path: &Path) -> Result<FileState> {
    let damaged = |why: &str| Ok(FileState::Damaged(vec![why.to_owned()]));
    let size = match fs::symlink_metadata(path) {
        Ok(meta) if meta.is_file() => meta.len(),
        Ok(_) => return damaged("not a file"),
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(FileState::Missing),
        Err(e) => return Err(e).doing("reading the box"),
    };
    if size > LARGEST_FILE {
        return damaged("too large to be a box");
    }
    let bytes = match patiently(|| fs::read(path)) {
        Ok(bytes) => bytes,
        Err(e) if is_worn(&e) => return damaged("the disk could not read it back"),
        Err(e) => return Err(e).doing("reading the box"),
    };
    let Ok(text) = String::from_utf8(bytes) else {
        return damaged("not text");
    };
    match check(&text) {
        Ok(checked) => Ok(FileState::Good(checked)),
        Err(Error::Invalid(problems)) => Ok(FileState::Damaged(problems)),
        Err(e) => Err(e),
    }
}

/// The folders in a folder, by name. Links and junctions are not among them.
fn folders_in(folder: &Path) -> io::Result<Vec<(String, PathBuf)>> {
    let mut folders = Vec::new();
    for entry in fs::read_dir(folder)? {
        // A stick pulled out in the middle: half a list would look as if the others were gone.
        let entry = entry?;
        if entry.file_type().is_ok_and(|t| t.is_dir()) {
            folders.push((
                entry.file_name().to_string_lossy().into_owned(),
                entry.path(),
            ));
        }
    }
    folders.sort();
    Ok(folders)
}

/// Whether a folder is on its way in or out, by the exact name we give those.
fn is_passing(name: &str) -> bool {
    [ARRIVING, LEAVING]
        .iter()
        .filter_map(|prefix| name.strip_prefix(prefix))
        .any(|id| Uuid::try_parse(id).is_ok())
}

/// A box's originals folder, if it is really in the box.
pub(crate) fn originals_in(home: &Path) -> Result<PathBuf> {
    let mut folder = home.to_owned();
    for part in originals::FOLDER {
        folder.push(part);
        if !is_real_folder(&folder) {
            return Err(Error::NoSuchFile);
        }
    }
    Ok(folder)
}

/// Every folder (outer ones first) and file below a folder, relative to it, and how many links there
/// were. Links are never followed, and files a crash left half written stay behind.
fn everything_in(top: &Path) -> io::Result<(Vec<PathBuf>, Vec<PathBuf>, usize)> {
    let mut folders = Vec::new();
    let mut files = Vec::new();
    let mut links = 0;
    let mut to_read = vec![PathBuf::new()];
    while let Some(folder) = to_read.pop() {
        for entry in fs::read_dir(top.join(&folder))? {
            let entry = entry?;
            let kind = entry.file_type()?;
            let path = folder.join(entry.file_name());
            if kind.is_dir() {
                folders.push(path.clone());
                to_read.push(path);
            } else if kind.is_symlink() {
                links += 1;
            } else if !entry.file_name().to_str().is_some_and(is_half_written) {
                files.push(path);
            }
        }
    }
    Ok((folders, files, links))
}

fn is_half_written(name: &str) -> bool {
    name.ends_with(".json.new") || originals::is_leftover(name)
}

/// Whether there is a drive, or a folder on the network, where `path` says.
fn drive_is_here(path: &Path) -> bool {
    path.ancestors().last().is_some_and(Path::exists)
}

/// It may take as long as the drive does.
fn answer(disk: &Disk, folder: &Path) -> Answer {
    if disk.asked(folder).is_err() {
        return Answer::Away;
    }
    match folders_in(folder) {
        Ok(folders) => Answer::Folders(folders),
        Err(_) if !drive_is_here(folder) => Answer::Away,
        Err(e) if e.kind() == io::ErrorKind::NotFound => Answer::NoFolder,
        Err(e) => Answer::Failed(e),
    }
}

/// What Windows calls a stick or a card.
const DRIVE_REMOVABLE: u32 = 2;
const DRIVE_CDROM: u32 = 5;

/// Whether what lies here is gone as soon as somebody pulls a stick or a card out, or takes a disc. A large drive with
/// a cable says of itself that it stays.
pub fn can_be_taken_out(path: &Path) -> bool {
    matches!(kind_of_drive(path), DRIVE_REMOVABLE | DRIVE_CDROM)
}

fn kind_of_drive(path: &Path) -> u32 {
    let root = path.ancestors().last().unwrap_or(path);
    let wide: Vec<u16> = root.as_os_str().encode_wide().chain([0]).collect();
    // SAFETY: a path that ends in a zero, and it is only read.
    unsafe { GetDriveTypeW(wide.as_ptr()) }
}

fn drive_of(remembered: &Remembered, folder: &Path) -> Drive {
    if remembered.is_beside(folder) {
        return Drive::Own;
    }
    if kind_of_drive(folder) == DRIVE_REMOVABLE {
        Drive::Stick
    } else {
        Drive::Other
    }
}

pub(crate) fn locked<T>(lock: &Mutex<T>) -> MutexGuard<'_, T> {
    lock.lock().unwrap_or_else(PoisonError::into_inner)
}

fn clear_cache(home: &Home) {
    if is_real_folder(&home.cache) {
        let _ = fs::remove_dir_all(&home.cache);
    }
}
