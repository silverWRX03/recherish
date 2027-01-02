//! Adding photos and movies straight from the PC. `crates/indexer` does the work; this holds what the
//! person dropped or chose, under a number, and lets the page ask them what they want. The page
//! never sees a path and can't name one. They stay where they lie (Decided #62): what the keepsake shows is copied in
//! later (`keeping.rs`).

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{RecvTimeoutError, SyncSender, sync_channel};
use std::sync::{Mutex, MutexGuard, PoisonError, TryLockError};
use std::time::{Duration, Instant};

use boxes::{BoxId, Error, Kept, Library, Lies, Loose};
use recherish_ffmpeg::{Failed, Ffmpeg};
use recherish_indexer::{
    Adding, Attributes, Ended, Found, Helper, ImportResult, MovieRecord, Pc, Picture, Places,
    Progress, Room, Seen, Sizes, Step, Stop, Why as NotOpened, check_room, copies_again, look,
    look_and_download, playable_now, still_moment,
};
use serde::{Deserialize, Serialize};
use tauri::ipc::{Channel, Request};
use tauri::{AppHandle, DragDropEvent, Manager, State, WebviewWindow};

use crate::boxes_on_pc::{Answer, Boxes, Why, header, piece};
use crate::choosing::{Pick, pick};
use crate::diary;
use crate::keepsakes::stem;

/// How long the page may take to show a movie's picture. It gives up by itself before this.
const PATIENCE: Duration = Duration::from_secs(60);

/// Everything on its way in.
#[derive(Default)]
pub struct Hands {
    ffmpeg: Option<Ffmpeg>,
    next: AtomicU32,
    held: Mutex<HashMap<u32, Held>>,
    /// Files the page has been asked for a picture of, while they are on their way in.
    shown: Mutex<HashMap<u32, Shown>>,
    /// Photos are added one drop at a time, and pictures asked for one at a time.
    adding: Mutex<()>,
    asking: Mutex<()>,
}

/// What was dropped or chosen at one time.
struct Held {
    paths: Vec<PathBuf>,
    found: Option<Found>,
    stop: Stop,
}

struct Shown {
    path: PathBuf,
    give: SyncSender<Option<(Picture, f64)>>,
}

fn lock<T>(what: &Mutex<T>) -> MutexGuard<'_, T> {
    what.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Hands {
    pub fn new(ffmpeg: Option<Ffmpeg>) -> Self {
        Self {
            ffmpeg,
            ..Self::default()
        }
    }

    /// Whether photos are being added.
    pub fn busy(&self) -> bool {
        matches!(self.adding.try_lock(), Err(TryLockError::WouldBlock))
    }

    fn number(&self) -> u32 {
        self.next.fetch_add(1, Ordering::Relaxed)
    }

    fn hold(&self, paths: Vec<PathBuf>) -> u32 {
        let number = self.number();
        let held = Held {
            paths,
            found: None,
            stop: Stop::default(),
        };
        lock(&self.held).insert(number, held);
        number
    }

    /// Where a file on its way in lies, for the page to make a picture of (`files.rs`).
    pub fn shown(&self, number: &str) -> Option<PathBuf> {
        let number = number.parse().ok()?;
        lock(&self.shown).get(&number).map(|s| s.path.clone())
    }

    /// The next sound of those that were dropped or chosen, for a message or a song. It is no longer held after this,
    /// and with the last one nothing is.
    pub fn one_sound(&self, number: u32) -> Answer<PathBuf> {
        let mut all = lock(&self.held);
        let held = all.get_mut(&number).ok_or_else(gone)?;
        let next = held.paths.iter().position(|p| is_a_sound(p));
        let sound = next.map(|at| held.paths.remove(at));
        if sound.is_none() || held.paths.is_empty() {
            all.remove(&number);
        }
        sound.ok_or_else(|| Why::asked_wrong("not a sound"))
    }

    fn paths(&self, number: u32) -> Answer<(Vec<PathBuf>, Stop)> {
        let held = lock(&self.held);
        let held = held.get(&number).ok_or_else(gone)?;
        Ok((held.paths.clone(), held.stop.clone()))
    }
}

fn is_a_sound(path: &Path) -> bool {
    let ending = path.extension().and_then(|e| e.to_str());
    ending.is_some_and(|e| boxes::is_sound(&e.to_ascii_lowercase())) && path.is_file()
}

fn gone() -> Why {
    Why::asked_wrong("nothing is held under that number")
}

/// Runs what may take long on a thread of its own. Tauri has one worker for each core, and on a small
/// laptop a chooser left open and a long import would leave none for the page's other questions.
pub async fn aside<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> Answer<T> {
    let done = tauri::async_runtime::spawn_blocking(work).await;
    done.map_err(|e| Why {
        kind: "failed",
        more: e.to_string(),
    })
}

// ---- Dropping and choosing --------------------------------------------------------------------------

/// Something is over the window, has left again, or was let go on it.
pub fn on_drag(page: &WebviewWindow, event: &DragDropEvent) {
    let said = match event {
        DragDropEvent::Enter { .. } => "{over:true}".to_owned(),
        DragDropEvent::Leave => "{over:false}".to_owned(),
        DragDropEvent::Drop { paths, position } => {
            // On which photo it was let go, for a voice: in the page's own measure.
            let scale = page.scale_factor().unwrap_or(1.0);
            let (x, y) = (position.x / scale, position.y / scale);
            let sounds = if paths.iter().all(|p| is_a_sound(p)) {
                paths.len()
            } else {
                0
            };
            let number = page.state::<Hands>().hold(paths.clone());
            format!("{{over:false,held:{number},x:{x},y:{y},sounds:{sounds}}}")
        }
        _ => return,
    };
    let _ = page.eval(format!("window.__recherishDrag?.({said})"));
}

/// The desktop tests' way of dropping something, as no program can drop a file on a window for them.
#[tauri::command(async)]
pub fn pretend_to_drop(
    x: Option<f64>,
    y: Option<f64>,
    app: AppHandle,
    window: WebviewWindow,
) -> Answer<()> {
    if !crate::window::testing() {
        return Err(Why::asked_wrong("only for tests"));
    }
    let paths = pick(&app, &window, Pick::Photos);
    let scale = window.scale_factor().unwrap_or(1.0);
    let there = |at: Option<f64>| at.unwrap_or(0.0) * scale;
    let position = tauri::PhysicalPosition::new(there(x), there(y));
    on_drag(&window, &DragDropEvent::Drop { paths, position });
    Ok(())
}

/// What the page may ask the person to choose.
#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Asked {
    Photos,
    Folders,
    Song,
}

/// Opens Windows' chooser. Nothing if nothing was chosen. The page only gets the number it is held under.
#[tauri::command]
pub async fn choose(what: Asked, app: AppHandle, window: WebviewWindow) -> Answer<Option<u32>> {
    let what = match what {
        Asked::Photos => Pick::Photos,
        Asked::Folders => Pick::Folders,
        Asked::Song => Pick::Song,
    };
    aside(move || {
        let paths = pick(&app, &window, what);
        (!paths.is_empty()).then(|| app.state::<Hands>().hold(paths))
    })
    .await
}

/// Lets go of what was held, and stops whatever is being done with it.
#[tauri::command(async)]
pub fn let_go(held: u32, hands: State<'_, Hands>) {
    if let Some(held) = lock(&hands.held).remove(&held) {
        held.stop.stop();
    }
}

// ---- Looking it through -----------------------------------------------------------------------------

/// What was found, for the page to ask the person about.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Looked {
    /// How many photos and movies can be added.
    files: usize,
    /// Everything dropped is a box, not photos.
    boxes: bool,
    /// Still online: adding them would download them (S4).
    online: Online,
    /// What is written when they stay where they are.
    #[serde(flatten)]
    staying: Takes,
    /// And when all of them are copied in.
    copied: Takes,
    /// Some of it is on a stick, a card or a disc, and is gone with it unless it is copied in.
    on_stick: bool,
    /// The same of a large drive that hangs on a cable.
    on_drive: bool,
    /// Songs among it, which aren't added with the photos.
    songs: usize,
}

/// Whether there is room for it.
#[derive(Serialize)]
pub struct Takes {
    /// "fits", "big", "only photos" or "none" (V6).
    room: &'static str,
    bytes: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Online {
    photos: usize,
    movies: usize,
    bytes: u64,
    /// Zipped downloads, with who knows what in them.
    zips: usize,
    zip_bytes: u64,
}

/// Looks through what is held, without copying anything. `download`: the person has said that zips
/// still online may be downloaded, which is the only way to know what is in them.
#[tauri::command]
pub async fn look_through(held: u32, id: String, download: bool, app: AppHandle) -> Answer<Looked> {
    aside(move || {
        let hands = app.state::<Hands>();
        let (paths, stop) = hands.paths(held)?;
        let look = if download { look_and_download } else { look };
        let found = look(&paths, &Here, &stop);
        let places = places(&app.state::<Boxes>().library(), &id, false)?;
        let mut looked = weigh(&found, &places);
        looked.boxes = paths.iter().all(|p| is_box(p));
        keep_found(&hands, held, found)?;
        Ok(looked)
    })
    .await?
}

/// Leaves out what is still online, or the movies, and weighs the rest.
#[tauri::command(async)]
pub fn leave_out(
    held: u32,
    movies: bool,
    id: &str,
    hands: State<'_, Hands>,
    boxes: State<'_, Boxes>,
) -> Answer<Looked> {
    let places = places(&boxes.library(), id, false)?;
    let found = take_found(&hands, held)?;
    let found = if movies {
        found.photos_only()
    } else {
        found.without_cloud()
    };
    let looked = weigh(&found, &places);
    keep_found(&hands, held, found)?;
    Ok(looked)
}

fn keep_found(hands: &Hands, number: u32, found: Found) -> Answer<()> {
    let mut held = lock(&hands.held);
    held.get_mut(&number).ok_or_else(gone)?.found = Some(found);
    Ok(())
}

fn take_found(hands: &Hands, number: u32) -> Answer<Found> {
    let mut held = lock(&hands.held);
    let found = held.get_mut(&number).and_then(|h| h.found.take());
    found.ok_or_else(gone)
}

fn weigh(found: &Found, places: &Places) -> Looked {
    let takes = |copy_in: bool| {
        // A drive that can't be asked how full it is may still have room: the copying will tell.
        let room = check_room(found, places, copy_in, &Pc).unwrap_or_else(|e| {
            eprintln!("how much room there is can't be told: {e}");
            diary::note("it isn't known how much room there is", [(&e).into()]);
            Room::Fits { bytes: 0 }
        });
        let (room, bytes) = match room {
            Room::Fits { bytes } => ("fits", bytes),
            Room::Big { bytes } => ("big", bytes),
            Room::OnlyPhotosFit { photos, .. } => ("only photos", photos),
            Room::DoesntFit { bytes } => ("none", bytes),
        };
        Takes { room, bytes }
    };
    let online = found.in_cloud();
    let loose = loose(found, &places.originals);
    Looked {
        files: found.files.len(),
        boxes: false,
        online: Online {
            photos: online.photos,
            movies: online.movies,
            bytes: online.bytes,
            zips: found.zips_online,
            zip_bytes: found.zips_online_bytes,
        },
        staying: takes(false),
        copied: takes(true),
        on_stick: loose == Some(Loose::Stick),
        on_drive: loose == Some(Loose::Cable),
        songs: found.songs,
    }
}

/// A test has no stick to put in. It says which folder is one.
const TEST_STICK: &str = "RECHERISH_TEST_STICK";

fn loose(found: &Found, the_box: &Path) -> Option<Loose> {
    match std::env::var_os(TEST_STICK).filter(|_| crate::window::testing()) {
        Some(stick) => {
            let is_there = found.files.iter().any(|f| f.path.starts_with(&stick));
            is_there.then_some(Loose::Stick)
        }
        None => found.loose(the_box),
    }
}

/// This PC. Only the tests have their photos in a folder that is cleared away by itself: they say which one is.
struct Here;

const TEST_CLEARED: &str = "RECHERISH_TEST_CLEARED";

impl Attributes for Here {
    fn of(&self, path: &Path, listed: u32) -> u32 {
        Pc.of(path, listed)
    }

    fn cleared(&self) -> Vec<PathBuf> {
        match std::env::var_os(TEST_CLEARED).filter(|_| crate::window::testing()) {
            Some(folder) => vec![folder.into()],
            None => Pc.cleared(),
        }
    }
}

fn places(library: &Library, id: &str, to_copy: bool) -> Answer<Places> {
    let (originals, cache) = library.folders(BoxId::parse(id)?, to_copy)?;
    Ok(Places { originals, cache })
}

/// Nothing of a family's may have been copied into it yet: then it has no folder for that.
fn is_box(folder: &Path) -> bool {
    let has = |name: &str| folder.join(name).is_dir();
    folder.join("project.json").is_file() && (has("media") || has("backups"))
}

// ---- Adding -----------------------------------------------------------------------------------------

/// What the page hears while photos are being added, or a keepsake is saved.
#[derive(Clone, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Told {
    /// One more is dealt with; with an id, it can be shown. None yet: it has begun.
    Done {
        #[serde(skip_serializing_if = "Option::is_none")]
        id: Option<String>,
        done: usize,
        total: usize,
    },
    /// Make a picture of this file, and hand it over with `give_picture`.
    Show {
        number: u32,
        movie: bool,
        #[serde(skip_serializing_if = "Option::is_none")]
        seconds: Option<f64>,
    },
    /// About so many seconds more, for a TV video.
    Left { seconds: f64 },
    /// So many movies couldn't be played, and go along in the keepsake as photos.
    AsPhotos { movies: usize },
}

/// What came of adding, and the ids of photos that are in the box already and could be found nowhere any more:
/// they are whole again, as they lay in what was added now.
#[derive(Serialize)]
pub struct Added {
    #[serde(flatten)]
    result: ImportResult,
    again: Vec<String>,
}

/// Adds what was found to the box. It stays where it lies, which is remembered, unless it is to be `copy_in`: then all
/// of it is copied into the box, whole. What would be gone from there before long is copied in either way. `known` is the
/// fingerprint of everything in it already.
#[tauri::command]
pub async fn add_held(
    held: u32,
    id: String,
    known: HashSet<String>,
    copy_in: bool,
    tell: Channel<Told>,
    app: AppHandle,
) -> Answer<Added> {
    aside(move || {
        let library = app.state::<Boxes>().library();
        add(
            held,
            &library,
            &id,
            &known,
            copy_in,
            tell,
            &app.state::<Hands>(),
        )
    })
    .await?
}

fn add(
    held: u32,
    library: &Library,
    id: &str,
    known: &HashSet<String>,
    copy_in: bool,
    tell: Channel<Told>,
    hands: &Hands,
) -> Answer<Added> {
    let _one_at_a_time = lock(&hands.adding);
    let (_, stop) = hands.paths(held)?;
    let found = take_found(hands, held)?;
    let to_copy = copy_in || found.files.iter().any(|f| f.passing);
    let places = &places(library, id, to_copy)?;
    let id = BoxId::parse(id)?;
    let helpers = Helpers {
        ffmpeg: hands.ffmpeg.as_ref(),
        page: Some(Page {
            hands,
            tell: tell.clone(),
        }),
        stop: &stop,
    };
    let mut adding = Adding::new(places, known);
    adding.helper = &helpers;
    adding.copy_in = copy_in;
    adding.known_sizes = library.sizes(id);
    let mut result = adding.add(&found, &stop, &|Progress { done, total, step }| {
        let id = match step {
            Step::Added { asset, .. } => Some(asset.id.clone()),
            _ => None,
        };
        let _ = tell.send(Told::Done { id, done, total });
    });
    for away in &result.turned_away {
        eprintln!("one {:?} was turned away: {:?}", away.kind, away.why);
        let what = match away.kind {
            recherish_indexer::Kind::Photo => "a photo was turned away",
            recherish_indexer::Kind::Movie => "a movie was turned away",
        };
        diary::note(what, [away.why.into()]);
    }
    lock(&hands.held).remove(&held);
    // Before the page hears of them: what it saves in the box must be there to be found.
    let lies = std::mem::take(&mut result.lies);
    let there: HashSet<String> = lies.iter().map(Lies::asset).collect();
    let mut again = library.remember(id, lies)?;
    let new: HashSet<&str> = result.assets.iter().map(|a| &*a.id).collect();
    again.retain(|asset| !new.contains(&**asset));
    let copied = match copy_in {
        true => copy_known(library, id, &there, &stop),
        false => Ok(()),
    };
    let passing = std::mem::take(&mut result.passing);
    let copied = copied.and_then(|()| copy_passing(library, id, passing, &stop));
    let copied = copied.map(|more| again.extend(more));
    if let Err(why) = copied {
        // What is new is there all the same.
        eprintln!("a photo that was known can't be copied in: {why}");
        diary::note("a photo that was known can't be copied in", [(&why).into()]);
        result.ended = match why {
            Error::NoRoom => Ended::DiskFull,
            _ => Ended::CantWrite,
        };
    }
    Ok(Added { result, again })
}

/// Those that were known before they were added with the others may have been nowhere but on the stick.
fn copy_known(
    library: &Library,
    id: BoxId,
    there: &HashSet<String>,
    stop: &Stop,
) -> boxes::Result<()> {
    for asset in library.assets(id)? {
        if there.contains(stem(&asset.name)) && !stop.asked() {
            library.keep_whole(id, &asset.name, &|| stop.asked())?;
        }
    }
    Ok(())
}

/// Those that were known before, and lie now where they are cleared away before long. What can't be had anywhere else is
/// copied in from there. Gives the ids of these.
fn copy_passing(
    library: &Library,
    id: BoxId,
    passing: Vec<Lies>,
    stop: &Stop,
) -> boxes::Result<Vec<String>> {
    let mut again = Vec::new();
    if passing.is_empty() {
        return Ok(again);
    }
    let passing: HashMap<String, Lies> = passing.into_iter().map(|l| (l.asset(), l)).collect();
    for asset in library.assets(id)? {
        let Some(lies) = passing.get(stem(&asset.name)) else {
            continue;
        };
        if stop.asked() || library.bytes_of(id, &asset.name).is_ok() {
            continue;
        }
        if library.keep_from(id, &asset.name, lies, &|| stop.asked())? == Kept::Copied {
            again.push(lies.asset());
        }
    }
    Ok(again)
}

/// Who opens what `crates/indexer` can't: FFmpeg every movie, and the page the few newer kinds of
/// photo that Edge can. Where FFmpeg is missing, as before it has been built, the page shows movies too.
struct Helpers<'a> {
    ffmpeg: Option<&'a Ffmpeg>,
    page: Option<Page<'a>>,
    stop: &'a Stop,
}

impl Helper for Helpers<'_> {
    fn photo(&self, file: &Path) -> Option<Picture> {
        let (picture, _) = self.page.as_ref()?.ask(file, false, None, self.stop)?;
        Some(picture)
    }

    fn opens(&self, record: Option<&MovieRecord>) -> bool {
        self.ffmpeg.is_some() || record.is_some_and(playable_now)
    }

    fn movie(&self, movie: &Path, record: Option<&MovieRecord>) -> Result<Seen, NotOpened> {
        let Some(ffmpeg) = self.ffmpeg else {
            let page = self.page.as_ref().ok_or(NotOpened::WontOpen)?;
            let said = record.ok_or(NotOpened::WontOpen)?.duration_sec;
            let shown = page.ask(movie, true, said, self.stop);
            let (still, seconds) = shown.ok_or(NotOpened::WontOpen)?;
            return Ok(Seen {
                still,
                duration_sec: (seconds > 0.0).then_some(seconds),
                filmed_at: None,
            });
        };
        see(ffmpeg, movie, &|| self.stop.asked()).map_err(|why| {
            if !matches!(why, Failed::Stopped) {
                eprintln!("a movie won't open: {why:?}");
                diary::note("a movie won't open", [(&why).into()]);
            }
            match why {
                Failed::TooLong => NotOpened::TooLong,
                _ => NotOpened::WontOpen,
            }
        })
    }
}

fn see(ffmpeg: &Ffmpeg, movie: &Path, stopped: &dyn Fn() -> bool) -> Result<Seen, Failed> {
    let movie = ffmpeg.look_at_new(movie, stopped)?;
    let at = still_moment(movie.record.duration_sec);
    let still = match ffmpeg.still(&movie, at, stopped) {
        // A movie that is shorter than it says still has a first picture.
        Err(Failed::Refused(_)) if at > 0.0 => ffmpeg.still(&movie, 0.0, stopped),
        still => still,
    }?;
    let still = Picture::from_bmp(&still);
    Ok(Seen {
        still: still.ok_or_else(|| Failed::Refused("no still".to_owned()))?,
        duration_sec: movie.record.duration_sec,
        filmed_at: movie.record.filmed_at,
    })
}

/// The page alone, for the few kinds of photo that only Edge opens.
pub fn by_the_page<'a>(
    hands: &'a Hands,
    tell: &Channel<Told>,
    stop: &'a Stop,
) -> impl Helper + use<'a> {
    let tell = tell.clone();
    Helpers {
        ffmpeg: None,
        page: Some(Page { hands, tell }),
        stop,
    }
}

struct Page<'a> {
    hands: &'a Hands,
    tell: Channel<Told>,
}

impl Page<'_> {
    fn ask(
        &self,
        file: &Path,
        movie: bool,
        seconds: Option<f64>,
        stop: &Stop,
    ) -> Option<(Picture, f64)> {
        let _one_at_a_time = lock(&self.hands.asking);
        let number = self.hands.number();
        let (give, get) = sync_channel(1);
        let path = file.to_owned();
        lock(&self.hands.shown).insert(number, Shown { path, give });
        let asked = Instant::now();
        let mut answer = None;
        let show = Told::Show {
            number,
            movie,
            seconds,
        };
        if self.tell.send(show).is_ok() {
            while asked.elapsed() < PATIENCE && !stop.asked() {
                match get.recv_timeout(Duration::from_millis(200)) {
                    Err(RecvTimeoutError::Timeout) => {}
                    given => {
                        answer = given.ok().flatten();
                        break;
                    }
                }
            }
        }
        lock(&self.hands.shown).remove(&number);
        answer
    }
}

/// The picture asked for, as a JPEG, and how long the movie is. Empty when there is none to be had.
#[tauri::command(async)]
pub fn give_picture(request: Request<'_>, hands: State<'_, Hands>) -> Answer<()> {
    let wrong = |_| Why::asked_wrong("not a number");
    let number: u32 = header(&request, "number")?.parse().map_err(wrong)?;
    let seconds: f64 = header(&request, "seconds")?
        .parse()
        .map_err(|_| Why::asked_wrong("not a length"))?;
    let picture = Picture::from_jpeg(piece(&request)?);
    if let Some(shown) = lock(&hands.shown).remove(&number) {
        let _ = shown.give.send(picture.map(|p| (p, seconds)));
    }
    Ok(())
}

/// A photo's or movie's small copies aren't in the cache: they are made from the photo, wherever it lies. The largest
/// only when it is that one that is wanted. "gone": there is nothing to make them from.
#[tauri::command(async)]
pub fn make_copies_again(
    id: &str,
    name: &str,
    large: bool,
    boxes: State<'_, Boxes>,
    hands: State<'_, Hands>,
) -> Answer<()> {
    let sizes = if large { Sizes::All } else { Sizes::Table };
    copies_of(&boxes.library(), &hands, BoxId::parse(id)?, name, sizes)
}

/// The same, for the app itself.
pub fn copies_in_box(
    app: &AppHandle,
    library: &Library,
    id: BoxId,
    name: &str,
    sizes: Sizes,
) -> Answer<()> {
    copies_of(library, &app.state::<Hands>(), id, name, sizes)
}

fn copies_of(library: &Library, hands: &Hands, id: BoxId, name: &str, sizes: Sizes) -> Answer<()> {
    // Asked for first, as it trusts no name.
    let file = library.original(id, name)?;
    let cache = library.cache_of(id)?;
    let helpers = Helpers {
        ffmpeg: hands.ffmpeg.as_ref(),
        page: None,
        stop: &Stop::default(),
    };
    copies_again(&file, name, &cache, sizes, &helpers, &Pc)?;
    Ok(())
}

// ---- A box from somewhere else ----------------------------------------------------------------------

/// Copies the box folders among what was dropped onto the shelf (S8), and says which they became.
/// None of them is a box: nothing.
#[tauri::command]
pub async fn bring_in(held: u32, app: AppHandle) -> Answer<Vec<String>> {
    aside(move || copy_in(held, &app.state::<Hands>(), &app.state::<Boxes>())).await?
}

fn copy_in(held: u32, hands: &Hands, boxes: &Boxes) -> Answer<Vec<String>> {
    let (paths, _) = hands.paths(held)?;
    lock(&hands.held).remove(&held);
    let library = boxes.library();
    let mut ids = Vec::new();
    for folder in paths.iter().filter(|p| is_box(p)) {
        ids.push(library.copy_in(folder)?.id.to_string());
    }
    Ok(ids)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use boxes::{Kept, Place};

    use super::*;
    use crate::boxes_on_pc::now;

    /// 400 by 300, in one color.
    fn a_picture() -> Vec<u8> {
        let (width, height) = (400_u32, 300_u32);
        let bytes = width * height * 3;
        let mut bmp = b"BM".to_vec();
        for n in [54 + bytes, 0, 54, 40, width, height, 1 | 24 << 16] {
            bmp.extend(n.to_le_bytes());
        }
        bmp.extend([0; 24]);
        bmp.extend([90, 140, 200].repeat((width * height) as usize));
        bmp
    }

    /// Where the tests put things is just such a folder.
    struct Clears(Vec<PathBuf>);

    impl Attributes for Clears {
        fn of(&self, _: &Path, listed: u32) -> u32 {
            listed
        }

        fn cleared(&self) -> Vec<PathBuf> {
            self.0.clone()
        }
    }

    /// A box for the tests, and what is in its `media/originals`.
    fn a_box(home: &Path) -> (Library, String, PathBuf) {
        let place = Place {
            boxes: home.join("boxes"),
            cache: home.join("cache"),
        };
        let library = Library::new(place, Vec::new())
            .finding(home.join("lying"), recherish_indexer::from_zip);
        let text = include_str!("../../../../fixtures/boxes/0.0.1.json");
        let id = library.create(text, now()).unwrap();
        let originals = library.folders(id, false).unwrap().0;
        (library, id.to_string(), originals)
    }

    /// Whoever drags photos out of an open zip drops files that are gone soon after.
    #[test]
    fn what_is_cleared_away_before_long_is_whole_in_the_box() {
        let temp = tempfile::tempdir().unwrap();
        let (library, id, originals) = a_box(temp.path());
        let (passing, pictures) = (temp.path().join("Temp"), temp.path().join("Pictures"));
        let hands = Hands::default();
        let clears = Clears(vec![passing.clone()]);
        let drop = |known: &HashSet<String>| {
            let held = hands.hold(Vec::new());
            let found = look(
                &[passing.clone(), pictures.clone()],
                &clears,
                &Stop::default(),
            );
            keep_found(&hands, held, found).unwrap();
            let tell = Channel::new(|_| Ok(()));
            add(held, &library, &id, known, false, tell, &hands).unwrap()
        };
        let photo = |blue: u8| {
            let mut photo = a_picture();
            photo[54] = blue;
            photo
        };
        let put = |folder: &Path, day: u8| {
            fs::create_dir_all(folder).unwrap();
            let name = format!("201206{day}_120000.bmp");
            fs::write(folder.join(name), photo(day)).unwrap();
        };
        put(&passing, 15);
        put(&passing, 16);
        put(&pictures, 17);
        let added = drop(&HashSet::new());
        fs::remove_dir_all(&passing).unwrap();
        assert_eq!(added.result.assets.len(), 3);
        let id = BoxId::parse(&id).unwrap();
        for asset in &added.result.assets {
            let name = asset.path.rsplit('/').next().unwrap();
            let day = asset.original_name[6..8].parse().unwrap();
            let whole = library.original(id, name).unwrap();
            assert_eq!(fs::read(whole).unwrap(), photo(day));
            assert_eq!(originals.join(name).is_file(), day != 17);
        }

        // One of the box whose folder is gone is found again there, and is whole from then on.
        let mut saved: serde_json::Value =
            serde_json::from_str(include_str!("../../../../fixtures/boxes/0.0.1.json")).unwrap();
        let assets = serde_json::to_value(&added.result.assets).unwrap();
        saved["assets"]
            .as_array_mut()
            .unwrap()
            .extend(assets.as_array().unwrap().iter().cloned());
        library.save(id, &saved.to_string(), now()).unwrap();
        fs::remove_dir_all(&pictures).unwrap();
        put(&passing, 15);
        put(&passing, 17);
        let hashes = added.result.assets.iter().map(|a| a.content_hash.clone());
        let added = drop(&hashes.collect());
        fs::remove_dir_all(&passing).unwrap();
        assert!(added.result.assets.is_empty());
        let [again] = &added.again[..] else {
            panic!("one was gone: {:?}", added.again)
        };
        let name = format!("{again}.bmp");
        assert_eq!(fs::read(originals.join(name)).unwrap(), photo(17));
    }

    /// The whole way of a folder that is dropped on a box with nothing in it, as the page asks for it.
    #[test]
    fn a_folder_stays_where_it_is_or_is_copied_in() {
        let temp = tempfile::tempdir().unwrap();
        let pictures = temp.path().join("Pictures");
        fs::create_dir(&pictures).unwrap();
        let photo = a_picture();
        fs::write(pictures.join("20120615_120000.bmp"), &photo).unwrap();

        for copy_in in [false, true] {
            let home = temp.path().join(format!("copied {copy_in}"));
            let (library, id, originals) = a_box(&home);
            let hands = Hands::default();
            let drop = |known: &HashSet<String>, copy_in| {
                let held = hands.hold(vec![pictures.clone()]);
                let nowhere = Clears(Vec::new());
                let found = look(std::slice::from_ref(&pictures), &nowhere, &Stop::default());
                let places = places(&library, &id, false).unwrap();
                let looked = weigh(&found, &places);
                assert_eq!((looked.files, looked.on_stick), (1, false));
                assert!(looked.staying.bytes < looked.copied.bytes);
                keep_found(&hands, held, found).unwrap();
                let tell = Channel::new(|_| Ok(()));
                add(held, &library, &id, known, copy_in, tell, &hands).unwrap()
            };

            let added = drop(&HashSet::new(), copy_in);
            assert!(added.again.is_empty());
            let [asset] = &added.result.assets[..] else {
                panic!("one photo")
            };
            assert_eq!(originals.exists(), copy_in);
            let id = BoxId::parse(&id).unwrap();
            let name = asset.path.rsplit('/').next().unwrap();
            assert_eq!(
                fs::read(library.original(id, name).unwrap()).unwrap(),
                photo
            );

            // Known already, it is not added again, and where it lies is known all the same.
            let known = HashSet::from([asset.content_hash.clone()]);
            let added = drop(&known, copy_in);
            assert!(added.result.assets.is_empty() && added.again.is_empty());
            let kept = library.keep_whole(id, name, &|| false).unwrap();
            assert_eq!(kept, if copy_in { Kept::There } else { Kept::Copied });
            assert!(originals.join(name).is_file());
        }
    }
}
