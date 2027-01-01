//! Makes the TV video (Phase 4): every moment of the keepsake drawn in a window nobody sees, handed over in
//! memory the page and the app share, and pressed by FFmpeg with everything that is heard in it.
//!
//! What is drawn is made ready first, just as for a keepsake folder (`keepsakes.rs`), so the two show the
//! same. The page (`src/film/main.tsx`) draws one picture, says so, and waits until it is taken.
//!
//! It is made in pieces of a minute (`pieces.rs`), so whatever stops it costs one of them at most. At the end
//! they are joined, and the sound is made for all of it at once (`mixing.rs`, `pressing.rs`). For about an hour
//! the same pieces are used over and over, with a rest between two rounds as when a keepsake keeps playing.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::cell::Cell;
use std::fs;
use std::ops::Range;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering::Relaxed};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, SyncSender, channel, sync_channel};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use boxes::{BoxId, safe_name, safely_there};
use recherish_ffmpeg::{Failed, Ffmpeg};
use recherish_indexer::{Pc, Stop};
use serde::{Deserialize, Serialize};
use tauri::ipc::{Channel, Response};
use tauri::{AppHandle, Manager, State, WebviewWindow};
use webview2_com::Microsoft::Web::WebView2::Win32::{
    COREWEBVIEW2_PROCESS_FAILED_KIND, COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED,
    COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED, COREWEBVIEW2_PROCESS_FAILED_REASON,
    COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_WRITE, ICoreWebView2_17, ICoreWebView2Controller3,
    ICoreWebView2Environment12, ICoreWebView2ProcessFailedEventArgs,
    ICoreWebView2ProcessFailedEventArgs2, ICoreWebView2SharedBuffer,
};
use webview2_com::{CallDevToolsProtocolMethodCompletedHandler, ProcessFailedEventHandler};
use windows_core::{Interface, PCWSTR, w};

use crate::adding::{Told, aside};
use crate::boxes_on_pc::{Answer, Boxes, Why};
use crate::choosing::{Pick, pick};
use crate::diary::{self, Fact};
use crate::film_room;
use crate::keepsakes::{Beside, Filling, Saving, lock, plain};
use crate::mixing::{Mix, Small, Sound};
use crate::pace::Pace;
use crate::pieces::{Asked, Plays, Work, can_go_to};
use crate::pressing::{self, EACH_SECOND, OnFilm, SIZE};
use crate::resting::{Awake, Patience, Sleeps, awake_time, locked};
use crate::shutting_down::NotYet;
use crate::window::{FILM, how_it_draws, mind_filming, open_for_filming};

const BYTES: usize = 1920 * 1080 * 4;
/// So many pictures may wait for FFmpeg. Each is 8 MB.
const WAITING: usize = 4;
/// The slowest picture measured took a tenth of a second. After this long, none is coming.
const PATIENCE: Duration = Duration::from_secs(90);
/// The window has to open first, hold both ways side by side and time some pictures.
const GETTING_READY: Duration = Duration::from_secs(4 * 60);
/// How long FFmpeg gets to write the end, once it has every picture.
const LAST_WORK: Duration = Duration::from_secs(10 * 60);
/// And to write about an hour of them, perhaps to an old drive.
const HOUR_WORK: Duration = Duration::from_secs(60 * 60);
/// Putting it together and copying it takes about so many seconds, once the pictures are made. Two stories took 29 and
/// 125 on a very full PC, and 48 minutes to play took 55 (`docs/measurements/tv-video.md`).
const JOINING: f64 = 60.0;
/// So often a window that breaks down is opened again, if nothing comes of it in between.
const TRIES: u32 = 3;
/// How often the page hears how long it still takes.
const TELL_EVERY: Duration = Duration::from_secs(2);

/// The video as the page wants it. `packages/keepsake/src/video.ts` works it out.
#[derive(Debug, Deserialize)]
pub struct Video {
    /// The keepsake, as a keepsake folder holds it. Only the page that draws it reads it.
    keepsake: serde_json::Value,
    /// The story's pictures: from which, and up to which.
    #[serde(default)]
    first: u32,
    pictures: u32,
    /// So many more are the rest between two rounds. None when it is told once.
    rest: u32,
    /// For so many more the last one stands still, until the last note is over. Only when it is told once.
    #[serde(default)]
    stands: u32,
    beside: Vec<Beside>,
    movies: Vec<OnFilm>,
    /// Everything that is heard: the movies, the messages and the songs.
    sounds: Vec<Sound>,
    /// And the small sounds under all that.
    #[serde(default)]
    small: Small,
}

impl Video {
    /// So many pictures of the rest the last round goes without: those in which nothing is heard any more. The
    /// light goes down with the last note.
    fn quiet(&self) -> u32 {
        let ends = self.sounds.iter().map(Sound::ends);
        let ends = ends.fold(0.0, f64::max) * f64::from(EACH_SECOND);
        // A hair more than a whole picture is no picture.
        let rings = (ends - 0.01).ceil() - f64::from(self.pictures);
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // Between the two.
        let rings = rings.clamp(0.0, f64::from(self.rest)) as u32;
        self.rest - rings
    }
}

/// What the page that draws is told.
#[derive(Clone, Serialize)]
pub struct Job {
    #[serde(rename = "boxId")]
    box_id: String,
    keepsake: serde_json::Value,
    first: u32,
    pictures: u32,
    rest: u32,
    stands: u32,
    movies: Vec<(String, f64)>,
    /// From this picture on it is drawn the slower way: the faster one came to grief there.
    slower: Option<u32>,
}

enum Said {
    /// How long some pictures from all over the story took.
    Timed(Vec<(u32, f64)>),
    Picture(Vec<u8>),
    Trouble(String),
}

/// The memory shared with the page.
struct Memory {
    buffer: ICoreWebView2SharedBuffer,
    at: *const u8,
}

// SAFETY: the buffer itself is only touched on the window's own thread (`Drawing`). Its memory may be
// read from any thread, and is there until the buffer is closed, which happens after the last reading.
unsafe impl Send for Memory {}

struct Film {
    job: Job,
    media: PathBuf,
    memory: Option<Memory>,
    next: u32,
    say: SyncSender<Said>,
    /// What Edge says when the page has ended by itself. The page can't say so any more.
    ended: Arc<OnceLock<String>>,
}

/// The one video being made, if there is one.
pub struct Filming {
    ffmpeg: Option<Ffmpeg>,
    now: Mutex<Option<Film>>,
    going: AtomicBool,
}

impl Filming {
    pub fn new(ffmpeg: Option<Ffmpeg>) -> Self {
        Self {
            ffmpeg,
            now: Mutex::default(),
            going: AtomicBool::new(false),
        }
    }

    /// Whether a video is being made, from the moment its place was chosen until it is there.
    pub fn going(&self) -> bool {
        self.going.load(Relaxed)
    }

    /// A photo or movie made ready for the video, for the page that draws it.
    pub fn lies(&self, name: &str) -> Option<PathBuf> {
        let name = plain(name).ok()?;
        lock(&self.now).as_ref().map(|film| film.media.join(name))
    }
}

// ---- The whole of it --------------------------------------------------------------------------------

/// Asks where, and saves the keepsake there as a video called `name`. What there is already of a video of the
/// same `story` is gone on with; the letters of `story` are the same only for the same one. It is told once, or
/// goes round and round for about an hour. With `again` it goes where that one was to go. False when no place
/// was chosen, or it was stopped.
#[tauri::command]
#[allow(clippy::too_many_arguments)] // Each is something the page says, or Tauri hands over.
pub async fn make_video(
    id: String,
    name: String,
    story: String,
    mut video: Video,
    plays: Plays,
    again: bool,
    tell: Channel<Told>,
    app: AppHandle,
    window: WebviewWindow,
) -> Answer<bool> {
    match plays {
        Plays::Once => video.rest = 0,
        Plays::Hour => video.stands = 0,
    }
    let made = aside(move || {
        let state = app.state::<Saving>();
        let Some(turn) = state.begin() else {
            return Err(Why::asked_wrong("a keepsake is being saved already"));
        };
        let id = BoxId::parse(&id)?;
        let work = work_of(&app, id)?;
        let name = safe_name(&name);
        let last = work.asked().filter(|_| again).map(|asked| asked.place);
        // Where nothing can be put any more, they choose anew.
        let last = last.filter(|place| can_go_to(place, &name).is_ok());
        let Some(place) = last.or_else(|| pick(&app, &window, Pick::Folder).pop()) else {
            return Ok(false);
        };
        can_go_to(&place, &name).map_err(Why::shut)?;
        let filming = app.state::<Filming>();
        let Some(ffmpeg) = &filming.ffmpeg else {
            return Err(Why::asked_wrong("nothing here can make a video"));
        };
        let _going = Going::begin(&filming.going);
        let _awake = Awake::begin();
        let _not_yet = NotYet::begin(&app, w!("The video isn’t finished."));
        let asked = Asked::new(
            story,
            video.first..video.pictures,
            video.rest,
            video.stands,
            place.clone(),
        );
        let making = Making {
            app: &app,
            ffmpeg,
            id,
            video: &video,
            work: &work,
            place: &place,
            tell: &tell,
            stop: &turn.1,
            pieces: asked.pieces(),
        };
        work.begin(&asked)?;
        let made = making.make().and_then(|()| making.give(&name));
        // Whatever went wrong, what there is of it stays: trying again goes on from there.
        match made {
            Ok(Some(video)) => {
                let _ = work.clear();
                state.saved(video);
                Ok(true)
            }
            Ok(None) => Ok(false),
            Err(_) if turn.1.asked() => Ok(false),
            Err(why) => Err(why),
        }
    });
    made.await?
}

/// What a picture of the video and a piece of it depend on, but for the story: the page that draws and what Edge is
/// told for it, how a piece is pressed, and by which FFmpeg. Pieces join only if all of it is the same, so whatever
/// else is ever to change a picture belongs in here. A newer Recherish in which only something else has changed goes on
/// with what the one before it began. Nothing while developing: the page is another one with every change.
pub fn drawn_by(app: &AppHandle) -> Option<Vec<String>> {
    if tauri::is_dev() {
        return None;
    }
    // The build puts it beside the pages (`vite.config.ts`).
    let page = app.asset_resolver().get("drawn-by.txt".into());
    Some(with_the_page(&String::from_utf8(page?.bytes).ok()?))
}

fn with_the_page(page: &str) -> Vec<String> {
    let pressed = pressing::piece(0, 0, Path::new("piece"));
    let pressed: Vec<_> = pressed.iter().map(|word| word.to_string_lossy()).collect();
    let ffmpeg = include_str!("../../../../ffmpeg/fingerprints.txt");
    let ffmpeg: Vec<_> = ffmpeg.split_whitespace().collect();
    vec![
        page.trim().to_owned(),
        how_it_draws().to_owned(),
        pressed.join(" "),
        ffmpeg.join(" "),
    ]
}

fn work_of(app: &AppHandle, id: BoxId) -> Answer<Work> {
    let cache = app.state::<Boxes>().library().cache_of(id)?;
    Ok(Work::of(&cache))
}

/// Whether a video of this box was begun and not finished, and which of the two it was to be. With `story`, only
/// if it is of that very story and this Recherish draws it just so; if not, it is let go. Never
/// while one is being made.
#[tauri::command(async)]
pub fn unfinished_video(id: &str, story: Option<&str>, app: AppHandle) -> Answer<Option<Plays>> {
    let work = work_of(&app, BoxId::parse(id)?)?;
    if app.state::<Filming>().going() {
        return Ok(None);
    }
    let asked = work.asked();
    let there = asked.filter(|asked| story.is_none_or(|story| asked.is_of(story)));
    if there.is_none() {
        work.clear()?;
    }
    Ok(there.map(|asked| asked.plays()))
}

/// Whether there is something of a video that wasn't finished to go on with.
#[tauri::command(async)]
pub fn video_kept(id: &str, app: AppHandle) -> Answer<bool> {
    Ok(work_of(&app, BoxId::parse(id)?)?.has_some())
}

/// Lets go of what there is of a video that wasn't finished.
#[tauri::command(async)]
pub fn forget_video(id: &str, app: AppHandle) -> Answer<()> {
    if app.state::<Filming>().going() {
        return Err(Why::asked_wrong("a video is being made"));
    }
    Ok(work_of(&app, BoxId::parse(id)?)?.clear()?)
}

/// While this is kept, a video is being made, or a keepsake folder filled.
pub struct Going<'a>(&'a AtomicBool);

impl<'a> Going<'a> {
    pub fn begin(going: &'a AtomicBool) -> Self {
        going.store(true, Relaxed);
        Self(going)
    }
}

impl Drop for Going<'_> {
    fn drop(&mut self) {
        self.0.store(false, Relaxed);
    }
}

/// Why no more pictures come.
enum Broke {
    /// The window that draws, and at which picture. A new one may do better.
    Window {
        what: String,
        at: u32,
    },
    /// The PC slept. What the graphics card held may be gone, so the piece is begun again in a new window.
    Slept,
    Otherwise(Why),
}

impl<E: Into<Why>> From<E> for Broke {
    fn from(why: E) -> Self {
        Self::Otherwise(why.into())
    }
}

impl From<Failed> for Why {
    fn from(failed: Failed) -> Self {
        if !matches!(failed, Failed::Stopped) {
            diary::note("FFmpeg's work couldn't be done", [(&failed).into()]);
        }
        broken(format!("{failed:?}"))
    }
}

/// A video being made: what stays the same from its first piece to its last.
struct Making<'a> {
    app: &'a AppHandle,
    ffmpeg: &'a Ffmpeg,
    id: BoxId,
    video: &'a Video,
    work: &'a Work,
    place: &'a Path,
    tell: &'a Channel<Told>,
    stop: &'a Stop,
    /// Which pictures are in each.
    pieces: Vec<Range<u32>>,
}

impl Making<'_> {
    /// Makes what is still missing of it.
    fn make(&self) -> Answer<()> {
        // The page hears that it has begun. Looking through what there is already takes its time on a busy PC.
        let _ = self.tell.send(Told::Done {
            id: None,
            done: 0,
            total: self.video.beside.len(),
        });
        let mut whole = 0;
        if !self.work.joined().exists() {
            whole = self.there()?;
            self.has_room(whole)?;
        }
        self.make_ready()?;
        if let Some(movies) = self.work.as_photos() {
            let _ = self.tell.send(Told::AsPhotos { movies });
        }
        if self.work.joined().exists() {
            return Ok(());
        }
        let mut tries = 0;
        let mut slower = None;
        while whole < self.pieces.len() {
            let before = whole;
            match self.film(&mut whole, slower) {
                Ok(()) => {}
                Err(Broke::Slept) => {
                    eprintln!("the PC slept: piece {whole} is begun again");
                    let piece = Fact::count("piece", whole as u64);
                    diary::note("the PC slept while a video was made", [piece]);
                }
                Err(Broke::Otherwise(why)) => return Err(why),
                Err(Broke::Window { what, at }) => {
                    eprintln!("the window that draws broke down at picture {at}: {what}");
                    if !self.stop.asked() {
                        let picture = Fact::count("picture", at.into());
                        diary::note("the window that draws broke down", [picture]);
                    }
                    tries = if whole > before { 1 } else { tries + 1 };
                    let begins = self.pieces.get(whole).map_or(at, |piece| piece.start);
                    slower = Some(slower_from(slower, at, begins, tries));
                    if tries >= TRIES || self.stop.asked() {
                        return Err(broken(what));
                    }
                    // Nothing may be drawn while the PC is locked. That is nobody's fault.
                    while locked() && !self.stop.asked() {
                        thread::sleep(Duration::from_millis(500));
                    }
                }
            }
        }
        self.join()
    }

    /// How many pieces there are already, one after another. One that isn't whole after all is made again, and
    /// so are those after it.
    fn there(&self) -> Answer<usize> {
        let mut whole = 0;
        for (n, pictures) in self.pieces.iter().enumerate() {
            let piece = self.work.piece(n);
            if !piece.exists() {
                break;
            }
            match self.ffmpeg.pictures(&piece, &|| self.stop.asked()) {
                Ok(there) if there as usize == pictures.len() => whole += 1,
                Ok(_) | Err(Failed::Refused(_)) => break,
                Err(failed) => return Err(failed.into()),
            }
        }
        self.work.drop_from(whole, self.pieces.len())?;
        Ok(whole)
    }

    fn has_room(&self, whole: usize) -> Answer<()> {
        let all = self.all();
        let next = self.pieces.get(whole).map_or(all.end, |piece| piece.start);
        let round = pressing::length(&all);
        let rounds = pressing::rounds(round, self.video.quiet(), film_room::at_most(round));
        let to_make = all.end - next;
        film_room::check(&self.work.folder, self.place, to_make, round, rounds, &Pc)
    }

    /// Every picture that is drawn: the story's, and those after it.
    fn all(&self) -> Range<u32> {
        let Video { pictures, rest, .. } = *self.video;
        self.video.first..pictures + rest + self.video.stands
    }

    /// Makes the photos and movies ready, unless they are.
    fn make_ready(&self) -> Answer<()> {
        let (media, total) = (self.work.media(), self.video.beside.len());
        if media.exists() || self.work.joined().exists() {
            return Ok(());
        }
        self.work.whole(&media, self.stop, |half| {
            self.fill(half, total)
                .map_err(|why| film_room::or_full(why, &self.work.folder, &Pc))
        })
    }

    /// Puts the photos and movies in `half`, and makes the exact pictures of each movie.
    fn fill(&self, half: &Path, total: usize) -> Answer<()> {
        let filling = Filling {
            app: self.app,
            library: &self.app.state::<Boxes>().library(),
            id: self.id,
            media: half.to_owned(),
            tell: self.tell,
            stop: self.stop,
            total,
            done: AtomicUsize::new(0),
        };
        let as_photos = filling.fill(&self.video.beside)?;
        for movie in &self.video.movies {
            let (from, to) = (half.join(plain(&movie.movie)?), plain(&movie.file)?);
            let to = half.join(to);
            film_room::check_exact(&self.work.folder, movie.pictures, &Pc)?;
            let how = pressing::exact(movie, &from, &to);
            let lasts = f64::from(movie.pictures) / f64::from(EACH_SECOND);
            let ffmpeg = self.ffmpeg.waited_for(lasts);
            ffmpeg.run(how, LAST_WORK, &|| self.stop.asked())?;
            safely_there(&to, &|| self.stop.asked())?;
        }
        // Stopped, it filled in only as much as there was until then.
        if self.stop.asked() {
            return Err(broken("stopped"));
        }
        Ok(Work::note_as_photos(half, as_photos)?)
    }

    /// Makes pieces, one after another, for as long as the window draws. `whole` counts them.
    fn film(&self, whole: &mut usize, slower: Option<u32>) -> Result<(), Broke> {
        let Some(begin) = self.pieces.get(*whole) else {
            return Ok(());
        };
        let mut sleeps = Sleeps::new();
        let (say, said) = sync_channel(WAITING);
        let mut window = Drawing::begin(self, begin.start, slower, say)?;
        while let Some(pictures) = self.pieces.get(*whole) {
            self.has_room(*whole)?;
            self.work
                .whole(&self.work.piece(*whole), self.stop, |half| {
                    let begins = pictures.start - self.video.first;
                    let stop = self.stop.clone();
                    let of = pressing::length(&self.all());
                    let how = pressing::piece(begins, of, half);
                    let mut press = self.ffmpeg.press(how, move || stop.asked())?;
                    for number in pictures.clone() {
                        press.feed(&window.next(&said, number)?)?;
                        if sleeps.slept() {
                            return Err(Broke::Slept);
                        }
                        window.tell_left(number + 1);
                    }
                    Ok(press.finish(LAST_WORK, &|| self.stop.asked())?)
                })?;
            *whole += 1;
        }
        Ok(())
    }

    /// Joins the pieces, and puts the sound to them. It is the last bit, so it takes its turn like any program.
    fn join(&self) -> Answer<()> {
        let stopped = || self.stop.asked();
        let ffmpeg = self.ffmpeg.in_its_turn();
        let heard = self.work.fresh("heard.pcm")?;
        self.mix(&heard)
            .map_err(|why| film_room::or_full(why, &self.work.folder, &Pc))?;
        let count = self.pieces.len();
        let pieces: Vec<_> = (0..count).map(|n| self.work.piece(n)).collect();
        self.work.whole(&self.work.joined(), self.stop, |half| {
            let pictures = if self.video.rest == 0 {
                let how = pressing::joined(&pieces, &heard, half);
                ffmpeg.run(how, LAST_WORK, &stopped)?;
                pressing::length(&self.all())
            } else {
                self.go_round(&heard, &pieces, half)?
            };
            let there = ffmpeg.pictures(half, &stopped)?;
            if there == pictures {
                return Ok(());
            }
            // Something is wrong with one of them, and nobody can say which.
            self.work.drop_from(0, count)?;
            let counted = [
                Fact::count("there are", there.into()),
                Fact::count("not", pictures.into()),
            ];
            diary::note("a video joined has the wrong number of pictures", counted);
            Err(broken(format!(
                "joined, there are {there} pictures, not {pictures}"
            )))
        })?;
        // It is all in there now, and the copy of it needs the room.
        self.work.done_with(&heard);
        (0..count).for_each(|n| self.work.done_with(&self.work.piece(n)));
        Ok(())
    }

    /// Adds up everything that is heard, from the first picture to the last.
    fn mix(&self, to: &Path) -> Answer<()> {
        let media = self.work.media();
        let mut mix = Mix::new(to, self.all())?;
        let ffmpeg = self.ffmpeg.in_its_turn();
        for sound in &self.video.sounds {
            let from = media.join(plain(&sound.file)?);
            let track = self.work.fresh("loud.pcm")?;
            mix.add(&ffmpeg, sound, &from, &track, &|| self.stop.asked())?;
        }
        mix.add_small(&self.video.small, &|| self.stop.asked())?;
        Ok(())
    }

    /// Joins the pieces to one round, and that and what is `heard` in it as often as it goes into an hour and
    /// into one file. Gives how many pictures there are then. An hour of sound is minutes of work, and lets
    /// everything else on the PC go first.
    fn go_round(&self, heard: &Path, pieces: &[PathBuf], to: &Path) -> Answer<u32> {
        let stopped = || self.stop.asked();
        let (all, rest) = (self.all(), self.video.quiet());
        let shown = self.work.fresh("round.mp4")?;
        let how = pressing::round_shown(pieces, &shown);
        self.ffmpeg.run(how, LAST_WORK, &stopped)?;
        let round = pressing::length(&all);
        let bytes = fs::metadata(&shown)?.len() + pressing::sound_of(round);
        let rounds = pressing::rounds(round, rest, bytes);
        let how = pressing::over_and_over(&shown, heard, round, rest, rounds, to);
        self.ffmpeg.run(how, HOUR_WORK, &stopped)?;
        self.work.done_with(&shown);
        Ok(round * rounds - rest)
    }

    /// Puts the finished video where it is to go. Nothing if it was stopped.
    fn give(&self, name: &str) -> Answer<Option<PathBuf>> {
        let left = |seconds| {
            let _ = self.tell.send(Told::Left { seconds });
        };
        Ok(self.work.give(name, self.stop, &left)?)
    }
}

// ---- The window that draws --------------------------------------------------------------------------

/// From which picture on it is drawn the slower way, once the window has broken down `at` one of them. That is
/// tried from there on first. If it doesn't help, the whole piece is drawn that way, from where it `begins`.
fn slower_from(before: Option<u32>, at: u32, begins: u32, tries: u32) -> u32 {
    let from = if tries > 1 { begins } else { at };
    before.map_or(from, |before| before.min(from))
}

/// The window, open for as long as this is kept.
struct Drawing<'a> {
    making: &'a Making<'a>,
    first: u32,
    ended: Arc<OnceLock<String>>,
    /// When it was last seen to be in its place.
    minded: Cell<Instant>,
    /// It has said something.
    ready: bool,
    /// How long it still takes, and since when it is being made, once the page has timed some pictures.
    pace: Option<(Pace, Duration)>,
    told: Duration,
}

impl<'a> Drawing<'a> {
    /// Opens it, to draw every picture from `first` on.
    fn begin(
        making: &'a Making<'_>,
        first: u32,
        slower: Option<u32>,
        say: SyncSender<Said>,
    ) -> Result<Self, Broke> {
        let Making { app, video, .. } = *making;
        let movies = video.movies.iter().map(|m| (m.file.clone(), m.at));
        let ended = Arc::default();
        *lock(&app.state::<Filming>().now) = Some(Film {
            job: Job {
                box_id: making.id.to_string(),
                keepsake: video.keepsake.clone(),
                first,
                pictures: video.pictures,
                rest: video.rest,
                stands: video.stands,
                movies: movies.collect(),
                slower,
            },
            media: making.work.media(),
            memory: None,
            next: first,
            say,
            ended: Arc::clone(&ended),
        });
        let window = Self {
            making,
            first,
            ended,
            minded: Cell::new(Instant::now()),
            ready: false,
            pace: None,
            told: Duration::ZERO,
        };
        // The one before may still be on its way out.
        let asked = Instant::now();
        while app.get_webview_window(FILM).is_some() && asked.elapsed() < Duration::from_secs(5) {
            thread::sleep(Duration::from_millis(50));
        }
        let opened = open_for_filming(app, keeps(app)?, SIZE);
        opened.map_err(|err| {
            diary::note("the window that draws can't open", [(&err).into()]);
            Broke::Window {
                what: err.to_string(),
                at: first,
            }
        })?;
        Ok(window)
    }

    /// The next picture the page has drawn. It is to be picture `number`.
    fn next(&mut self, said: &Receiver<Said>, number: u32) -> Result<Vec<u8>, Broke> {
        let mut patience = Patience::new();
        let trouble = |what: &str| {
            Err(Broke::Window {
                what: what.to_owned(),
                at: number,
            })
        };
        loop {
            if self.making.stop.asked() {
                return trouble("stopped");
            }
            if self.minded.get().elapsed() > Duration::from_secs(1) {
                self.minded.set(Instant::now());
                let _ = mind_filming(self.making.app);
            }
            match said.recv_timeout(Duration::from_millis(100)) {
                Ok(Said::Picture(picture)) => {
                    self.ready = true;
                    return Ok(picture);
                }
                Ok(Said::Timed(took)) => {
                    self.ready = true;
                    patience = Patience::new();
                    self.timed(&took);
                }
                Ok(Said::Trouble(what)) => return trouble(&what),
                Err(why) => {
                    // Only once every picture it had still drawn is taken.
                    if let Some(what) = self.ended.get() {
                        return trouble(what);
                    }
                    if why != RecvTimeoutError::Timeout || patience.waited() >= self.patience() {
                        return trouble("no more pictures came");
                    }
                }
            }
        }
    }

    fn patience(&self) -> Duration {
        if self.ready { PATIENCE } else { GETTING_READY }
    }

    fn timed(&mut self, took: &[(u32, f64)]) {
        let pace = Pace::new(took, self.first, self.making.all().end);
        self.pace = Some((pace, awake_time()));
        self.told = Duration::ZERO;
        self.tell_left(self.first);
    }

    /// Says how long it still takes before picture `next` is made, every now and then.
    fn tell_left(&mut self, next: u32) {
        let now = awake_time();
        if let Some((pace, begun)) = &mut self.pace
            && now.saturating_sub(self.told) > TELL_EVERY
        {
            self.told = now;
            let spent = now.saturating_sub(*begun).as_secs_f64();
            if let Some(left) = pace.left(next, spent) {
                let seconds = left + JOINING;
                let _ = self.making.tell.send(Told::Left { seconds });
            }
        }
    }
}

impl Drop for Drawing<'_> {
    fn drop(&mut self) {
        let app = self.making.app;
        if let Some(window) = app.get_webview_window(FILM) {
            let _ = window.destroy();
        }
        let film = lock(&app.state::<Filming>().now).take();
        if let Some(memory) = film.and_then(|f| f.memory) {
            let _ = app.run_on_main_thread(move || {
                let memory = memory;
                // SAFETY: on its own thread, and nobody can read it any more.
                let _ = unsafe { memory.buffer.Close() };
            });
        }
    }
}

/// The same of something Windows or Tauri said, which goes into the diary while it is known what it was.
fn refused<E: std::fmt::Display>(err: E) -> Why
where
    Fact: for<'a> From<&'a E>,
{
    diary::note("the window that draws can't be reached", [(&err).into()]);
    broken(err)
}

fn broken(err: impl std::fmt::Display) -> Why {
    Why {
        kind: "failed",
        more: err.to_string(),
    }
}

/// Where this window's Edge keeps its own things.
fn keeps(app: &AppHandle) -> Answer<PathBuf> {
    const FOLDER: &str = "film-window";
    if let Some(home) = std::env::var_os(crate::places::TEST_HOME) {
        return Ok(PathBuf::from(home).join(FOLDER));
    }
    let ours = app.path().app_local_data_dir()?;
    Ok(ours.join(FOLDER))
}

/// The film being made, for the window that draws it and no other.
fn on_film<'a>(
    window: &WebviewWindow,
    filming: &'a Filming,
) -> Answer<MutexGuard<'a, Option<Film>>> {
    if window.label() != FILM {
        return Err(Why::asked_wrong("only the window that draws may ask"));
    }
    Ok(lock(&filming.now))
}

/// How long the page took for some pictures from all over the story: each picture's number, and seconds.
/// Said once, before the first picture.
#[tauri::command(async)]
pub fn film_timed(
    took: Vec<(u32, f64)>,
    window: WebviewWindow,
    filming: State<'_, Filming>,
) -> Answer<()> {
    let say = on_film(&window, &filming)?.as_ref().map(|f| f.say.clone());
    if let Some(say) = say {
        say.send(Said::Timed(took)).map_err(broken)?;
    }
    Ok(())
}

/// What to draw. The memory to put it in reaches the page by itself.
#[tauri::command(async)]
pub fn film_job(window: WebviewWindow, filming: State<'_, Filming>) -> Answer<Job> {
    // It was stopped just now.
    let gone = || Why {
        kind: "stopped",
        more: "there is no video to draw".into(),
    };
    let (job, ended) = on_film(&window, &filming)?
        .as_ref()
        .map(|film| (film.job.clone(), Arc::clone(&film.ended)))
        .ok_or_else(gone)?;
    let (made, memory) = channel();
    let shared = window.with_webview(move |page| {
        // SAFETY: on the window's own thread, with what Tauri has open there.
        let _ = made.send(unsafe {
            one_to_one(&page)
                .and_then(|()| hear_its_end(&page, ended))
                .and_then(|()| share(&page))
        });
    });
    shared.map_err(refused)?;
    let memory = memory.recv().map_err(broken)?.map_err(refused)?;
    let mut now = on_film(&window, &filming)?;
    now.as_mut().ok_or_else(gone)?.memory = Some(memory);
    Ok(job)
}

/// A dot of the page is a dot of the picture, also on a laptop set to 150%.
///
/// # Safety
/// Only on the thread the page's window belongs to.
unsafe fn one_to_one(page: &tauri::webview::PlatformWebview) -> windows_core::Result<()> {
    // SAFETY: as whoever calls this has made sure.
    unsafe {
        let window: ICoreWebView2Controller3 = page.controller().cast()?;
        window.SetShouldDetectMonitorScaleChanges(false)?;
        window.SetRasterizationScale(1.0)
    }
}

/// Edge says when a page has ended by itself, as it does with too little memory. Nothing comes from it any more.
///
/// # Safety
/// Only on the thread the page's window belongs to.
unsafe fn hear_its_end(
    page: &tauri::webview::PlatformWebview,
    ended: Arc<OnceLock<String>>,
) -> windows_core::Result<()> {
    let hear = Box::new(move |_, how: Option<ICoreWebView2ProcessFailedEventArgs>| {
        let Some(how) = how else { return Ok(()) };
        let mut what = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
        let mut why = COREWEBVIEW2_PROCESS_FAILED_REASON::default();
        // SAFETY: Edge has just handed it over, and waits for the answer.
        unsafe {
            how.ProcessFailedKind(&raw mut what)?;
            if let Ok(how) = how.cast::<ICoreWebView2ProcessFailedEventArgs2>() {
                how.Reason(&raw mut why)?;
            }
        }
        // Edge starts its other helpers again by itself.
        if what == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED
            || what == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED
        {
            let _ = ended.set(format!("the page ended by itself ({}, {})", what.0, why.0));
        }
        Ok(())
    });
    let mut token = 0;
    // SAFETY: as whoever calls this has made sure.
    unsafe {
        page.controller()
            .CoreWebView2()?
            .add_ProcessFailed(&ProcessFailedEventHandler::create(hear), &raw mut token)
    }
}

/// # Safety
/// Only on the thread the page's window belongs to.
unsafe fn share(page: &tauri::webview::PlatformWebview) -> windows_core::Result<Memory> {
    // SAFETY: as whoever calls this has made sure.
    unsafe {
        let edge: ICoreWebView2Environment12 = page.environment().cast()?;
        let view: ICoreWebView2_17 = page.controller().CoreWebView2()?.cast()?;
        let buffer = edge.CreateSharedBuffer(BYTES as u64)?;
        let mut at = std::ptr::null_mut();
        buffer.Buffer(&raw mut at)?;
        view.PostSharedBufferToScript(
            &buffer,
            COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_WRITE,
            w!("{}"),
        )?;
        Ok(Memory { buffer, at })
    }
}

/// The page has drawn picture `number` into the memory. Answered once it is taken, and there is room.
#[tauri::command(async)]
pub fn film_picture(number: u32, window: WebviewWindow, filming: State<'_, Filming>) -> Answer<()> {
    let (say, picture) = {
        let mut now = on_film(&window, &filming)?;
        let film = now.as_mut().filter(|film| film.next == number);
        let Some((film, at)) = film.and_then(|f| f.memory.as_ref().map(|m| m.at).map(|at| (f, at)))
        else {
            return Err(Why::asked_wrong("not the picture that comes next"));
        };
        film.next += 1;
        // SAFETY: it holds `BYTES`, is open while `now` is held, and the page waits for our answer before
        // it writes there again.
        let picture = unsafe { std::slice::from_raw_parts(at, BYTES) }.to_vec();
        (film.say.clone(), picture)
    };
    say.send(Said::Picture(picture)).map_err(broken)
}

/// What the window shows now, as Edge itself pictures it. The slower way to a picture of the page, and what
/// the faster one is held against. Not `exactly`, it comes far sooner, and no eye sees the difference.
/// Answers as Edge does: the picture is under `data`.
#[tauri::command(async)]
pub fn film_look(
    exactly: bool,
    window: WebviewWindow,
    filming: State<'_, Filming>,
) -> Answer<Response> {
    drop(on_film(&window, &filming)?);
    let how = if exactly {
        w!(r#"{"format":"png","optimizeForSpeed":true}"#)
    } else {
        w!(r#"{"format":"jpeg","quality":100,"optimizeForSpeed":true}"#)
    };
    tell_edge(&window, Asks(w!("Page.captureScreenshot"), how)).map(Response::new)
}

/// Lets go of what the page has no more use for. For each picture Edge copies all the canvases in it, and left
/// to itself it keeps the copies until they are gigabytes (`docs/measurements/tv-video.md`).
#[tauri::command(async)]
pub fn film_clear(window: WebviewWindow, filming: State<'_, Filming>) -> Answer<()> {
    drop(on_film(&window, &filming)?);
    let clear = Asks(w!("HeapProfiler.collectGarbage"), w!("{}"));
    tell_edge(&window, clear).map(drop)
}

/// What Edge is asked about the window's page, and how, in its own words.
struct Asks(PCWSTR, PCWSTR);

// SAFETY: both are written in the program itself, and never change.
unsafe impl Send for Asks {}

/// Asks Edge, and waits for the answer.
fn tell_edge(window: &WebviewWindow, what: Asks) -> Answer<String> {
    let (made, said) = channel();
    let asked = window.with_webview(move |page| {
        // SAFETY: on the window's own thread, with what Tauri has open there.
        if let Err(err) = unsafe { ask_edge(&page, &what, made.clone()) } {
            let _ = made.send(Err(err));
        }
    });
    asked.map_err(refused)?;
    let said = said.recv_timeout(PATIENCE).map_err(broken)?;
    said.map_err(refused)
}

/// # Safety
/// Only on the thread the page's window belongs to.
unsafe fn ask_edge(
    page: &tauri::webview::PlatformWebview,
    what: &Asks,
    made: Sender<windows_core::Result<String>>,
) -> windows_core::Result<()> {
    let answer = Box::new(move |went: windows_core::Result<()>, said: String| {
        let _ = made.send(went.map(|()| said));
        Ok(())
    });
    let answer = CallDevToolsProtocolMethodCompletedHandler::create(answer);
    // SAFETY: as whoever calls this has made sure.
    unsafe {
        page.controller()
            .CoreWebView2()?
            .CallDevToolsProtocolMethod(what.0, what.1, &answer)
    }
}

/// The page can't go on.
#[tauri::command(async)]
pub fn film_trouble(
    what: String,
    window: WebviewWindow,
    filming: State<'_, Filming>,
) -> Answer<()> {
    let say = on_film(&window, &filming)?.as_ref().map(|f| f.say.clone());
    if let Some(say) = say {
        let _ = say.send(Said::Trouble(what));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_piece_depends_on_the_page_on_edge_and_on_ffmpeg_but_on_no_version() {
        let what = with_the_page("a1b2\n");
        assert_eq!(what[0], "a1b2");
        assert_ne!(what, with_the_page("c3d4"));
        assert!(what[1].contains("--force-device-scale-factor=1"));
        assert!(what[2].contains("1920x1080") && what[2].contains("libx264"));
        assert!(what[3].contains("ffmpeg.exe") && what[3].contains("avcodec"));
        let version = env!("CARGO_PKG_VERSION");
        assert!(!what[..3].concat().contains(version), "{what:?}");
    }

    #[test]
    fn it_goes_on_the_slower_way_from_where_it_broke_down() {
        // A piece of the pictures 1800 to 3600 breaks down at 2100, and the next time before it is there.
        let once = slower_from(None, 2100, 1800, 1);
        assert_eq!(once, 2100);
        assert_eq!(slower_from(Some(once), 1950, 1800, 2), 1800);
        assert_eq!(slower_from(None, 1800, 1800, 1), 1800);
        // It never goes back to the faster way, whatever a later piece does.
        assert_eq!(slower_from(Some(2100), 4000, 3600, 1), 2100);
    }

    #[test]
    fn the_last_round_ends_when_the_last_note_is_over() {
        let quiet = |sounds: &str| {
            let video = format!(
                r#"{{ "keepsake": null, "pictures": 300, "rest": 210, "beside": [], "movies": [],
                    "sounds": [{sounds}] }}"#
            );
            let video: Video = serde_json::from_str(&video).unwrap();
            video.quiet()
        };
        let until = |sec: f64| {
            format!(
                r#"{{ "file": "a.m4a", "from": 0, "start": 2, "lasts": {}, "loud": [[2, 1]] }}"#,
                sec - 2.0
            )
        };
        // Without music, or with a song that is over before the story is, it goes without any rest.
        assert_eq!(quiet(""), 210);
        assert_eq!(quiet(&until(9.5)), 210);
        assert_eq!(quiet(&until(10.0)), 210);
        // Two seconds more are sixty pictures, whichever sound it is that ends last.
        assert_eq!(quiet(&until(12.0)), 150);
        assert_eq!(quiet(&format!("{}, {}", until(12.0), until(4.0))), 150);
        assert_eq!(quiet(&until(60.0)), 0);
    }
}
