//! A voice, recorded into a box while somebody speaks (docs/phases/phase-3.md, milestone 3b).
//!
//! ```text
//! <box>/media/recording/<number>.wav     what is being said now
//! <box>/media/recording/<number>.json    on which photo
//! <box>/media/originals/a<...>.wav       what was said, an original like any other
//! <box>/media/recording/a<...>.wav.json  on which photo, until the box has been saved with it
//! ```
//!
//! Every piece is on the disk before the WAV says that it is there. So after a power cut the WAV says no
//! more than what was kept, and whoever finds it only has to believe it. None of this needs more room than the
//! voice itself: on a full disk what was said until then can still be finished.

use std::collections::HashSet;
use std::fs::{self, File, OpenOptions};
use std::io::{self, Read, Seek, SeekFrom};
use std::os::windows::fs::{FileExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::disk::{Disk, NEW, beside, is_real_file, is_real_folder, patiently};
use crate::error::{Doing, Error, Result};
use crate::names::file_name;
use crate::originals::{self, Original, hex, name_for};

const FOLDER: [&str; 2] = ["media", "recording"];
const NOTE: &str = "json";
const DOING: &str = "keeping what was said";

/// One voice, 48,000 times a second, in 16 bits.
const RATE: u32 = 48_000;
const SAMPLE: u32 = 2;
/// What a WAV says before the sound begins.
const HEAD: u32 = 44;
/// A WAV can't say that it is longer than this: twelve hours.
const LONGEST: u32 = (u32::MAX - HEAD) / SAMPLE * SAMPLE;

/// Windows lets others read the file while it is being written, and nobody write or move it. That is also how
/// [`found`] knows that somebody is still speaking.
const OTHERS_READ: u32 = 1;

/// What a sound in a box can end in. Only these are ever taken away ([`unused`]).
pub const SOUNDS: [&str; 18] = [
    "wav", "mp3", "m4a", "m4b", "aac", "ogg", "oga", "opus", "amr", "awb", "wma", "flac", "aif",
    "aiff", "caf", "mp2", "3ga", "weba",
];

/// Whether a file is a sound, going by its ending, in small letters.
pub fn is_sound(ending: &str) -> bool {
    SOUNDS.contains(&ending)
}

/// What is known of the sounds in the boxes since the app was started.
#[derive(Default)]
pub(crate) struct Known {
    /// The messages the page has heard of, by their files' names. Only those can have been taken away again.
    pub(crate) told: HashSet<String>,
    /// Files on their way into the bin. Windows may ask before it takes one, and for as long as that takes, only
    /// the very same sound has to wait before it comes into the box again ([`Sounds::once_gone`]).
    leaving: HashSet<PathBuf>,
}

#[derive(Default)]
pub(crate) struct Sounds {
    known: Mutex<Known>,
    gone: Condvar,
}

impl Sounds {
    /// Held only for a moment: whoever says something in any box needs it at the end.
    pub(crate) fn lock(&self) -> MutexGuard<'_, Known> {
        self.known.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Before a sound is laid at `place`: waits if the one that lies there is just being taken away.
    pub(crate) fn once_gone(&self, place: &Path) -> MutexGuard<'_, Known> {
        let still = |known: &mut Known| known.leaving.contains(place);
        self.gone
            .wait_while(self.lock(), still)
            .unwrap_or_else(PoisonError::into_inner)
    }

    /// These go into the bin now. Each of them is at rest again when it is let go of.
    pub(crate) fn leave(&self, known: &mut Known, files: Vec<PathBuf>) -> Vec<Leaving<'_>> {
        let mut leaving = Vec::new();
        for file in files {
            if known.leaving.insert(file.clone()) {
                leaving.push(Leaving { sounds: self, file });
            }
        }
        leaving
    }
}

/// A file on its way into the bin.
pub(crate) struct Leaving<'a> {
    sounds: &'a Sounds,
    pub(crate) file: PathBuf,
}

impl Drop for Leaving<'_> {
    fn drop(&mut self) {
        self.sounds.lock().leaving.remove(&self.file);
        self.sounds.gone.notify_all();
    }
}

/// Where a message belongs: on which photo, or over the show from there on.
#[derive(Clone, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Note {
    pub node_id: String,
    /// Over the show, from so many thousandths of a second after the photo came. Without a photo: after its beginning.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub after_ms: Option<u32>,
    /// What the file was called, for one that somebody had already.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub original_name: Option<String>,
}

/// A message that is in the box.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Message {
    pub note: Note,
    pub original: Original,
}

/// How long a voice recorded here lasts, by the size of its file.
pub fn seconds_of(size: u64) -> f64 {
    let sound = size.saturating_sub(HEAD.into()) / u64::from(SAMPLE);
    // Whole thousandths: nobody hears more, and the box's file stays readable.
    let thousandths = sound * 1000 / u64::from(RATE);
    #[allow(clippy::cast_precision_loss)] // Twelve hours are far below where it would matter.
    let seconds = thousandths as f64 / 1000.0;
    seconds
}

/// Whether a WAV was recorded here, whole: then nobody has to look what is in it.
pub fn recorded_here(path: &Path) -> bool {
    let first = File::open(path).and_then(|mut file| {
        let mut first = [0; HEAD as usize];
        file.read_exact(&mut first)?;
        Ok((first, file.metadata()?.len()))
    });
    first.is_ok_and(|(first, size)| {
        u32::try_from(size - u64::from(HEAD)).is_ok_and(|said| first == head(said))
    })
}

/// Somebody is speaking. Let go of without [`finish`](Self::finish), what was said stays where it is, and is
/// found when the box is opened again.
pub struct Recording {
    disk: Disk,
    home: PathBuf,
    path: PathBuf,
    file: File,
    /// How much of the sound is on the disk, in bytes.
    said: u32,
    sounds: Arc<Sounds>,
}

impl Recording {
    /// `home` is the box's folder.
    pub(crate) fn begin(
        disk: &Disk,
        home: &Path,
        note: &Note,
        sounds: Arc<Sounds>,
    ) -> Result<Self> {
        let path = make_folder(home)?.join(format!("{}.wav", Uuid::new_v4()));
        let text = serde_json::to_vec(note).map_err(io::Error::other);
        text.and_then(|text| disk.write_whole(&note_of(&path), &text))
            .doing(DOING)?;
        let made = OpenOptions::new()
            .read(true)
            .write(true)
            .create_new(true)
            .share_mode(OTHERS_READ)
            .open(&path)
            .and_then(|file| {
                disk.step("the wav is made")?;
                put(&file, &head(0), 0)?;
                file.sync_all()?;
                disk.step("the wav has begun")?;
                Ok(file)
            });
        let file = made.doing(DOING).inspect_err(|_| forget(&path))?;
        Ok(Self {
            disk: disk.clone(),
            home: home.to_owned(),
            path,
            file,
            said: 0,
            sounds,
        })
    }

    /// The next piece of what is said, as 16-bit numbers, the low byte first. It is on the disk when this
    /// returns. If it fails, everything before it still is.
    pub fn add(&mut self, samples: &[u8]) -> Result<()> {
        let now = u32::try_from(samples.len())
            .ok()
            .and_then(|more| self.said.checked_add(more))
            .filter(|&now| now <= LONGEST)
            .ok_or(Error::NoRoom)?;
        if !now.is_multiple_of(SAMPLE) {
            return Err(io::Error::from(io::ErrorKind::InvalidInput)).doing(DOING);
        }
        self.keep(samples, now).doing(DOING)?;
        self.said = now;
        Ok(())
    }

    fn keep(&self, samples: &[u8], now: u32) -> io::Result<()> {
        let (first, rest) = samples.split_at(samples.len() / 2);
        let at = u64::from(HEAD + self.said);
        put(&self.file, first, at)?;
        self.disk.step("half a piece")?;
        put(&self.file, rest, at + first.len() as u64)?;
        self.disk.step("a piece")?;
        self.file.sync_data()?;
        self.disk.step("the piece is on the disk")?;
        put(&self.file, &head(now), 0)?;
        self.file.sync_data()?;
        self.disk.step("the wav says so")
    }

    /// They are done: what was said is an original of the box from now on. None when nothing was.
    pub fn finish(self) -> Result<Option<Message>> {
        let (sounds, path) = (&self.sounds, &self.path);
        let said = finish(&self.disk, &self.home, path, self.file, self.said, sounds)?;
        if let Some(said) = &said {
            let name = said.original.file_name.clone();
            sounds.lock().told.insert(name);
        }
        Ok(said)
    }

    /// They left off: nothing of it is kept.
    pub fn leave_off(self) {
        drop(self.file);
        forget(&self.path);
    }
}

/// Gives a recording its name. Stopped anywhere in between, [`found`] does it again and comes out the same.
fn finish(
    disk: &Disk,
    home: &Path,
    path: &Path,
    file: File,
    said: u32,
    sounds: &Sounds,
) -> Result<Option<Message>> {
    if said == 0 {
        drop(file);
        forget(path);
        return Ok(None);
    }
    // Without what came after the last whole piece.
    let content_hash = whole(&file, said).doing(DOING)?;
    disk.step("the wav is whole").doing(DOING)?;
    drop(file);
    let name = name_for(&content_hash, "wav");
    let place = originals::make_folder(home)?.join(&name);
    let laid = note_of(&path.with_file_name(&name));
    let at_rest = sounds.once_gone(&place);
    // The note goes first: without it nobody would know on which photo the voice belongs.
    match disk.swap_in(&note_of(path), &laid) {
        Err(e) if e.kind() == io::ErrorKind::NotFound && is_real_file(&laid) => {}
        done => done.doing(DOING)?,
    }
    let already_there = match disk.move_new(path, &place) {
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {
            let _ = fs::remove_file(path);
            true
        }
        done => done.map(|()| false).doing(DOING)?,
    };
    drop(at_rest);
    if !is_real_file(&place) {
        return Err(Error::Link);
    }
    Ok(Some(Message {
        note: read_note(&laid).doing(DOING)?,
        original: Original {
            file_name: name,
            content_hash,
            size: u64::from(HEAD + said),
            already_there,
        },
    }))
}

/// Cuts a WAV to what was kept of it, and gives its fingerprint.
fn whole(file: &File, said: u32) -> io::Result<String> {
    file.set_len(u64::from(HEAD + said))?;
    put(file, &head(said), 0)?;
    file.sync_all()?;
    fingerprint(file)
}

fn fingerprint(mut file: &File) -> io::Result<String> {
    file.seek(SeekFrom::Start(0))?;
    let mut hash = Sha256::new();
    let mut piece = vec![0; 1 << 20];
    loop {
        match file.read(&mut piece)? {
            0 => return Ok(hex(&hash.finalize())),
            n => hash.update(&piece[..n]),
        }
    }
}

/// How much of a recording that was broken off is good: what its WAV says, if it is there.
fn kept_of(file: &File) -> io::Result<u32> {
    let there = file.metadata()?.len().saturating_sub(HEAD.into());
    let there = u32::try_from(there).unwrap_or(LONGEST).min(LONGEST) / SAMPLE * SAMPLE;
    let mut first = [0; HEAD as usize];
    let mut reader = file;
    reader.seek(SeekFrom::Start(0))?;
    if reader.read_exact(&mut first).is_err() {
        return Ok(0);
    }
    let [.., a, b, c, d] = first;
    let says = u32::from_le_bytes([a, b, c, d]);
    // A head that isn't ours was damaged on the way down. What is there is better than nothing.
    Ok(if first == head(says) {
        says.min(there)
    } else {
        there
    })
}

/// The messages that no save of the box holds yet, `text` being the box as it is on the disk: the ones a power cut
/// broke off, which are finished here, and the ones that were finished just before it. Asked again, it says the
/// same until the box is saved with them.
pub(crate) fn found(disk: &Disk, home: &Path, text: &str, sounds: &Sounds) -> Result<Vec<Message>> {
    let Some(folder) = folder_of(home) else {
        return Ok(Vec::new());
    };
    for name in names_in(&folder) {
        let path = folder.join(&name);
        if name.ends_with(&format!(".{NOTE}.{NEW}")) {
            let _ = fs::remove_file(&path);
        } else if is_recording(&name) {
            let opened = OpenOptions::new()
                .read(true)
                .write(true)
                .share_mode(OTHERS_READ)
                .open(&path);
            // Somebody is still speaking, or the disk doesn't give it back just now. Then it stays where it is, and
            // the others are found all the same.
            if let Ok(file) = opened
                && let Ok(said) = kept_of(&file)
            {
                let _ = finish(disk, home, &path, file, said, sounds);
            }
        }
    }
    let mut found = Vec::new();
    for name in names_in(&folder) {
        let path = folder.join(&name);
        let Some(of) = name.strip_suffix(&format!(".{NOTE}")) else {
            continue;
        };
        if Uuid::try_parse(of).is_ok() {
            // It was to be recorded, and never was.
            if !path.with_extension("wav").exists() {
                let _ = fs::remove_file(&path);
            }
            continue;
        }
        let place = folder.with_file_name(originals::FOLDER[1]).join(of);
        if file_name(of).is_err() || text.contains(of) || !is_real_file(&place) {
            let _ = fs::remove_file(&path);
            continue;
        }
        let read = File::open(&place).and_then(|file| {
            Ok(Original {
                file_name: of.to_owned(),
                content_hash: fingerprint(&file)?,
                size: file.metadata()?.len(),
                already_there: true,
            })
        });
        let (Ok(note), Ok(original)) = (read_note(&path), read) else {
            continue;
        };
        sounds.lock().told.insert(of.to_owned());
        found.push(Message { note, original });
    }
    clear_folder(home);
    Ok(found)
}

/// Remembers on which photo a file belongs that was just copied into the box.
pub(crate) fn remember(disk: &Disk, home: &Path, name: &str, note: &Note) -> Result<()> {
    let path = note_of(&make_folder(home)?.join(name));
    let text = serde_json::to_vec(note).map_err(io::Error::other);
    text.and_then(|text| disk.write_whole(&path, &text))
        .doing(DOING)
}

/// The box has been saved as `text`: the messages it holds are safe there.
pub(crate) fn saved(home: &Path, text: &str) {
    let Some(folder) = folder_of(home) else {
        return;
    };
    for name in names_in(&folder) {
        if let Some(of) = name.strip_suffix(&format!(".{NOTE}"))
            && file_name(of).is_ok()
            && text.contains(of)
        {
            let _ = fs::remove_file(folder.join(&name));
        }
    }
}

/// The box is closed, and Undo is over: the sounds that neither the box, `text`, nor any earlier copy of it names.
/// `there` are the prints in the box. A message for a print that isn't there was never laid anywhere, and one the
/// page wasn't `told` of nobody has seen: both stay.
pub(crate) fn unused(
    home: &Path,
    text: &str,
    there: &HashSet<&str>,
    told: &HashSet<String>,
    earlier: impl Fn() -> io::Result<Vec<Vec<u8>>>,
) -> io::Result<Vec<PathBuf>> {
    let mut waiting = HashSet::new();
    if let Some(folder) = folder_of(home) {
        for name in names_in(&folder) {
            let path = folder.join(&name);
            let Some(of) = name.strip_suffix(&format!(".{NOTE}")) else {
                continue;
            };
            if file_name(of).is_err() || text.contains(of) {
                continue;
            }
            let on_a_print = read_note(&path)
                .is_ok_and(|n| n.after_ms.is_some() || there.contains(n.node_id.as_str()));
            if on_a_print && told.contains(of) {
                // They took it away again before the box was ever saved with it.
                let _ = fs::remove_file(&path);
            } else {
                waiting.insert(of.to_owned());
            }
        }
        clear_folder(home);
    }
    let originals = home.join(originals::FOLDER[0]).join(originals::FOLDER[1]);
    if !is_real_folder(&originals) {
        return Ok(Vec::new());
    }
    let mut unused = names_in(&originals);
    unused.retain(|name| is_our_sound(name) && !text.contains(name) && !waiting.contains(name));
    if !unused.is_empty() {
        // An earlier copy may be all that is left of a box one day (S7), and then its messages must be there.
        for text in earlier()? {
            unused.retain(|name| !holds(&text, name));
        }
    }
    Ok(unused.iter().map(|name| originals.join(name)).collect())
}

fn holds(text: &[u8], name: &str) -> bool {
    text.windows(name.len()).any(|w| w == name.as_bytes())
}

/// A sound under the name we give (`name_for`). Anything else in the folder is someone else's.
fn is_our_sound(name: &str) -> bool {
    let Some((stem, ending)) = name.split_once('.') else {
        return false;
    };
    let digits = stem.strip_prefix('a').unwrap_or_default();
    digits.len() == 20 && digits.bytes().all(|b| b.is_ascii_hexdigit()) && is_sound(ending)
}

fn is_recording(name: &str) -> bool {
    let number = name.strip_suffix(".wav");
    number.is_some_and(|n| Uuid::try_parse(n).is_ok())
}

// ---- Files ------------------------------------------------------------------------------------------

/// What a WAV with so many bytes of our sound says before it.
fn head(said: u32) -> [u8; HEAD as usize] {
    let mut head = [0; HEAD as usize];
    let parts: [&[u8]; 13] = [
        b"RIFF",
        &(HEAD - 8 + said).to_le_bytes(),
        b"WAVE",
        b"fmt ",
        &16u32.to_le_bytes(),
        // Plain numbers, one voice.
        &1u16.to_le_bytes(),
        &1u16.to_le_bytes(),
        &RATE.to_le_bytes(),
        &(RATE * SAMPLE).to_le_bytes(),
        &2u16.to_le_bytes(),
        &16u16.to_le_bytes(),
        b"data",
        &said.to_le_bytes(),
    ];
    for (to, byte) in head.iter_mut().zip(parts.concat()) {
        *to = byte;
    }
    head
}

fn put(file: &File, mut bytes: &[u8], mut at: u64) -> io::Result<()> {
    while !bytes.is_empty() {
        let written = file.seek_write(bytes, at)?;
        if written == 0 {
            return Err(io::ErrorKind::StorageFull.into());
        }
        bytes = &bytes[written..];
        at += written as u64;
    }
    Ok(())
}

/// `<number>.wav` → `<number>.json`, and `a<...>.wav` → `a<...>.wav.json`.
fn note_of(path: &Path) -> PathBuf {
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    if is_recording(&name) {
        path.with_extension(NOTE)
    } else {
        beside(path, NOTE)
    }
}

fn read_note(path: &Path) -> io::Result<Note> {
    serde_json::from_slice(&patiently(|| fs::read(path))?).map_err(io::Error::other)
}

fn forget(path: &Path) {
    let _ = fs::remove_file(path);
    let _ = fs::remove_file(note_of(path));
}

fn make_folder(home: &Path) -> Result<PathBuf> {
    let mut folder = home.to_owned();
    for part in FOLDER {
        folder.push(part);
        match fs::create_dir(&folder) {
            Err(e) if e.kind() != io::ErrorKind::AlreadyExists => return Err(e).doing(DOING),
            _ if !is_real_folder(&folder) => return Err(Error::Link),
            _ => {}
        }
    }
    Ok(folder)
}

/// None when nothing waits, or it isn't really in the box.
fn folder_of(home: &Path) -> Option<PathBuf> {
    let media = home.join(FOLDER[0]);
    let folder = media.join(FOLDER[1]);
    (is_real_folder(&media) && is_real_folder(&folder)).then_some(folder)
}

/// It is there only while something waits in it.
fn clear_folder(home: &Path) {
    if let Some(folder) = folder_of(home) {
        let _ = fs::remove_dir(folder);
    }
}

fn names_in(folder: &Path) -> Vec<String> {
    let files = fs::read_dir(folder).into_iter().flatten().flatten();
    let mut names: Vec<String> = files
        .filter_map(|f| f.file_name().into_string().ok())
        .collect();
    names.sort();
    names
}
