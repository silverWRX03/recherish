//! "Leave a message" (docs/phases/phase-3.md, 3b): the page hears the microphone and sends what is said, a
//! piece at a time, and [`Recording`] keeps each piece in the box at once. A recording somebody already has, such
//! as a saved voicemail, is copied in as it is.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::collections::HashMap;
use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::Duration;

use boxes::{BoxId, Library, Note, Original, Recording, is_sound, recorded_here};
use recherish_ffmpeg::{Failed, Ffmpeg, Record, file, words};
use serde::Serialize;
use tauri::ipc::Request;
use tauri::{AppHandle, Manager, State, WebviewWindow};
use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

use crate::adding::{Hands, aside};
use crate::boxes_on_pc::{Answer, Boxes, Why, bin, header, piece};
use crate::keepsakes::lock;

/// Longer than it takes to go through hours of sound, even on a slow laptop.
const PATIENCE: Duration = Duration::from_secs(10 * 60);

#[derive(Default)]
pub struct Messages {
    ffmpeg: Option<Ffmpeg>,
    next: AtomicU32,
    /// What is being said now.
    going: Mutex<HashMap<u32, (BoxId, Recording)>>,
    /// Copies the window can play are made one at a time.
    copying: Mutex<()>,
}

impl Messages {
    pub fn new(ffmpeg: Option<Ffmpeg>) -> Self {
        Self {
            ffmpeg,
            ..Self::default()
        }
    }

    /// Lets go of a box's files, before the box is closed or thrown away. What was being said stays in it, and is
    /// found the next time.
    pub fn leave(&self, id: BoxId) {
        lock(&self.going).retain(|_, (of, _)| *of != id);
    }

    fn take(&self, message: u32) -> Answer<Recording> {
        let taken = lock(&self.going).remove(&message);
        let (_, recording) = taken.ok_or_else(no_such)?;
        Ok(recording)
    }

    fn ffmpeg(&self) -> Answer<&Ffmpeg> {
        let missing = || Why::asked_wrong("nothing here can open a sound");
        self.ffmpeg.as_ref().ok_or_else(missing)
    }
}

fn no_such() -> Why {
    Why::asked_wrong("no such message")
}

/// A message as the box's file has it (`Asset` in packages/schema).
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Asset {
    id: String,
    #[serde(rename = "type")]
    kind: &'static str,
    path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    original_name: Option<String>,
    duration_sec: f64,
    date_source: &'static str,
    content_hash: String,
}

fn asset(original: Original, original_name: Option<String>, seconds: f64) -> Asset {
    let name = original.file_name;
    Asset {
        id: name.split('.').next().unwrap_or(&name).to_owned(),
        kind: "audio",
        path: format!("media/originals/{name}"),
        original_name,
        duration_sec: seconds,
        date_source: "unknown",
        content_hash: original.content_hash,
    }
}

// ---- Speaking ---------------------------------------------------------------------------------------

/// They begin to speak, about the photo `node_id`.
#[tauri::command(async)]
pub fn message_begin(
    id: &str,
    node_id: String,
    boxes: State<'_, Boxes>,
    messages: State<'_, Messages>,
) -> Answer<u32> {
    let id = BoxId::parse(id)?;
    let note = Note {
        node_id,
        original_name: None,
    };
    let recording = boxes.library().begin_message(id, &note)?;
    let message = messages.next.fetch_add(1, Ordering::Relaxed);
    lock(&messages.going).insert(message, (id, recording));
    Ok(message)
}

/// The next piece of it. Once this has answered, a power cut can't take it any more.
#[tauri::command(async)]
pub fn message_more(request: Request<'_>, messages: State<'_, Messages>) -> Answer<()> {
    let message = header(&request, "message")?
        .parse()
        .map_err(|_| no_such())?;
    let mut going = lock(&messages.going);
    let (_, recording) = going.get_mut(&message).ok_or_else(no_such)?;
    Ok(recording.add(piece(&request)?)?)
}

/// They are done. Nothing, if nothing was said. After a piece that couldn't be kept, this gives what was said
/// before it.
#[tauri::command]
pub async fn message_done(message: u32, app: AppHandle) -> Answer<Option<Asset>> {
    let recording = app.state::<Messages>().take(message)?;
    aside(move || {
        let said = recording.finish()?;
        Ok(said.map(|said| {
            let seconds = boxes::seconds_of(said.original.size);
            asset(said.original, None, seconds)
        }))
    })
    .await?
}

/// They left off: nothing of it is kept.
#[tauri::command(async)]
pub fn message_left_off(message: u32, messages: State<'_, Messages>) -> Answer<()> {
    messages.take(message)?.leave_off();
    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Found {
    node_id: String,
    asset: Asset,
}

/// What was said in this box and is on no photo yet, because the PC stopped before the box was saved with it.
#[tauri::command]
pub async fn messages_found(id: String, app: AppHandle) -> Answer<Vec<Found>> {
    aside(move || {
        let (library, id) = (app.state::<Boxes>().library(), BoxId::parse(&id)?);
        let messages = app.state::<Messages>();
        let mut found = Vec::new();
        for said in library.messages_found(id)? {
            let path = library.original(id, &said.original.file_name)?;
            let seconds = if recorded_here(&path) {
                Ok(boxes::seconds_of(said.original.size))
            } else {
                messages.ffmpeg().and_then(|f| lasts(f, &path))
            };
            match seconds {
                Ok(seconds) => found.push(Found {
                    node_id: said.note.node_id,
                    asset: asset(said.original, said.note.original_name, seconds),
                }),
                // It stays in the box, and is looked at again the next time.
                Err(why) => eprintln!("{}: {}", path.display(), why.more),
            }
        }
        Ok(found)
    })
    .await?
}

/// The box is closed, and its last change is on the disk: Undo is over. What was replaced or removed goes to the
/// Recycle Bin, and says so by its name.
#[tauri::command]
pub async fn box_closed(id: String, app: AppHandle, window: WebviewWindow) -> Answer<Vec<String>> {
    aside(move || {
        let (library, id) = (app.state::<Boxes>().library(), BoxId::parse(&id)?);
        app.state::<Messages>().leave(id);
        let gone = library.close(id, bin(&window).as_ref())?;
        let cache = library.cache_of(id)?;
        for name in &gone {
            let _ = fs::remove_file(cache.join(copy_of(name)));
        }
        Ok(gone)
    })
    .await?
}

// ---- A recording somebody has already ---------------------------------------------------------------

/// Copies the sound that was dropped into the box, as it is: a message for the photo `node_id`, or without one a
/// song of their own.
#[tauri::command]
pub async fn sound_from_file(
    id: String,
    node_id: Option<String>,
    held: u32,
    app: AppHandle,
) -> Answer<Asset> {
    aside(move || {
        let path = app.state::<Hands>().one_sound(held)?;
        let messages = app.state::<Messages>();
        let library = app.state::<Boxes>().library();
        let id = BoxId::parse(&id)?;
        bring(messages.ffmpeg()?, &library, id, node_id, &path)
    })
    .await?
}

fn bring(
    ffmpeg: &Ffmpeg,
    library: &Library,
    id: BoxId,
    node_id: Option<String>,
    path: &Path,
) -> Answer<Asset> {
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    let ending = ending_of(path).filter(|e| is_sound(e));
    let ending = ending.ok_or_else(|| Why::asked_wrong("not a sound"))?;
    // Looked at before it is copied: what can't be heard has no place in the box.
    let seconds = lasts(ffmpeg, path)?;
    // As much of it as the box's file has room for.
    let original_name = Some(name.chars().take(200).collect());
    let note = node_id.map(|node_id| Note {
        node_id,
        original_name: original_name.clone(),
    });
    let mut sound = File::open(path)?;
    let original = library.bring_sound(id, note.as_ref(), &mut sound, &ending)?;
    Ok(asset(original, original_name, seconds))
}

fn ending_of(path: &Path) -> Option<String> {
    Some(path.extension()?.to_str()?.to_ascii_lowercase())
}

fn failed(path: &Path, why: &Failed) -> Why {
    Why {
        kind: "failed",
        more: format!("{}: {why:?}", path.display()),
    }
}

/// How long a sound is, by going through it: what a file says of itself is often a guess, and the photo is held
/// for exactly as long as the voice.
fn lasts(ffmpeg: &Ffmpeg, path: &Path) -> Answer<f64> {
    let record = ffmpeg.record(path, &|| false);
    let record = record.map_err(|why| failed(path, &why))?;
    let track = record.sound.filter(|_| record.picture.is_none());
    let track = track
        .ok_or_else(|| Why::asked_wrong("nothing to hear in it"))?
        .track;
    let mut how = vec!["-i".into(), file(path)];
    // A thousand numbers a second: one for each thousandth.
    how.extend(words(&format!(
        "-map 0:{track} -ac 1 -ar 1000 -f s16le pipe:1"
    )));
    let all = ffmpeg.run(how, PATIENCE, &|| false);
    let thousandths = all.map_err(|why| failed(path, &why))?.len() / 2;
    if thousandths == 0 {
        return Err(Why::asked_wrong("nothing to hear in it"));
    }
    #[allow(clippy::cast_precision_loss)] // No sound is that long.
    let seconds = thousandths as f64 / 1000.0;
    Ok(seconds)
}

/// What the window plays for a sound, by its name in the box: the file itself, or a copy in the cache.
#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct ToPlay {
    kind: &'static str,
    name: String,
}

/// What to play for a message or a song of their own. Nothing if it can't be played at all. `anyway`: the file
/// itself didn't play after all.
#[tauri::command]
pub async fn sound_to_play(
    id: String,
    name: String,
    anyway: Option<bool>,
    app: AppHandle,
) -> Answer<Option<ToPlay>> {
    aside(move || {
        let library = app.state::<Boxes>().library();
        let messages = app.state::<Messages>();
        let id = BoxId::parse(&id)?;
        to_play(&messages, &library, id, name, anyway == Some(true))
    })
    .await?
}

fn to_play(
    messages: &Messages,
    library: &Library,
    id: BoxId,
    name: String,
    anyway: bool,
) -> Answer<Option<ToPlay>> {
    let path = library.original(id, &name)?;
    let as_it_is = |name| {
        Ok(Some(ToPlay {
            kind: "original",
            name,
        }))
    };
    if !anyway && recorded_here(&path) {
        return as_it_is(name);
    }
    let _one_at_a_time = lock(&messages.copying);
    let copy = copy_of(&name);
    let small = |name| ToPlay {
        kind: "small",
        name,
    };
    if library.small_copy(id, &copy)?.is_some() {
        return Ok(Some(small(copy)));
    }
    let Some(ffmpeg) = &messages.ffmpeg else {
        return as_it_is(name);
    };
    let record = match ffmpeg.record(&path, &|| false) {
        Ok(record) if !anyway && plays_as_it_is(&record) => return as_it_is(name),
        Ok(record) => record,
        Err(why) => {
            eprintln!("{}: {why:?}", path.display());
            return Ok(None);
        }
    };
    let cache = library.cache_of(id)?;
    fs::create_dir_all(&cache)?;
    let made = make_copy(ffmpeg, &path, &record, &cache.join(&copy));
    match made {
        Ok(()) => Ok(Some(small(copy))),
        Err(Failed::NotStarted(e)) if e.kind() == io::ErrorKind::StorageFull => Err(e.into()),
        Err(why) => {
            eprintln!("{}: no copy to play: {why:?}", path.display());
            Ok(None)
        }
    }
}

/// `a0123.amr` → `a0123-voice.m4a`.
fn copy_of(name: &str) -> String {
    let stem = name.split('.').next().unwrap_or(name);
    format!("{stem}-voice.m4a")
}

fn make_copy(ffmpeg: &Ffmpeg, path: &Path, record: &Record, to: &Path) -> Result<(), Failed> {
    let nothing = || Failed::Refused("nothing to hear in it".to_owned());
    let sound = record.sound.as_ref().ok_or_else(nothing)?;
    let part: PathBuf = to.with_extension("part");
    let _ = fs::remove_file(&part);
    let mut how = vec!["-i".into(), file(path)];
    how.extend(words(&format!(
        "-map 0:{} -c:a aac -b:a 128k -ar 48000 -map_metadata -1 -map_chapters -1 -f mp4",
        sound.track
    )));
    how.push(file(&part));
    let made = ffmpeg
        .run(how, PATIENCE, &|| false)
        .and_then(|_| fs::rename(&part, to).map_err(Failed::NotStarted));
    if made.is_err() {
        let _ = fs::remove_file(&part);
    }
    made
}

/// The kinds of sound that Edge opens on every Windows.
fn plays_as_it_is(record: &Record) -> bool {
    let Some(sound) = &record.sound else {
        return false;
    };
    let is = |all: &[&str]| all.contains(&sound.coding.as_str());
    match record.kind.as_str() {
        "wav" => is(&["pcm_s16le", "pcm_u8", "pcm_s24le", "pcm_f32le"]),
        "mp3" => is(&["mp3"]),
        "ogg" => is(&["opus", "vorbis", "flac"]),
        "flac" => is(&["flac"]),
        "aac" => is(&["aac"]),
        kind if kind.contains("mp4") => is(&["aac"]),
        _ => false,
    }
}

// ---- When Windows says no ---------------------------------------------------------------------------

/// Where Windows' own switch for the microphone is.
const PRIVACY: &str = "ms-settings:privacy-microphone";

/// Opens Windows' own page about who may use the microphone. A test only hears which one it would be.
#[tauri::command]
pub async fn open_microphone_settings() -> Answer<Option<&'static str>> {
    if crate::window::testing() {
        return Ok(Some(PRIVACY));
    }
    aside(|| {
        let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
        let (how, what) = (wide("open"), wide(PRIVACY));
        let none = std::ptr::null();
        // SAFETY: the texts end with a zero and are alive until it returns.
        let opened = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                how.as_ptr(),
                what.as_ptr(),
                none,
                none,
                SW_SHOWNORMAL,
            )
        };
        // As Windows has it since 1993: anything above 32 is no error.
        if opened as usize > 32 {
            Ok(None)
        } else {
            Err(io::Error::last_os_error().into())
        }
    })
    .await?
}
