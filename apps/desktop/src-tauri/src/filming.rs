//! Makes the TV video (Phase 4): every moment of the keepsake drawn in a window nobody sees, handed over in
//! memory the page and the app share, and pressed by FFmpeg with the home movies' sound.
//!
//! What is drawn is made ready first, just as for a keepsake folder (`keepsakes.rs`), so the two show the
//! same. The page (`src/film/main.tsx`) draws one picture, says so, and waits until it is taken.
//!
//! It is made in pieces of a minute (`pieces.rs`), so whatever stops it costs one of them at most. At the end
//! they are joined, and the sound is made for all of it at once.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::cell::Cell;
use std::ffi::OsString;
use std::fs;
use std::ops::Range;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering::Relaxed};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, SyncSender, channel, sync_channel};
use std::sync::{Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use boxes::{BoxId, safe_name};
use recherish_ffmpeg::{Failed, Ffmpeg, file, words};
use recherish_indexer::{Pc, Stop};
use serde::{Deserialize, Serialize};
use tauri::ipc::{Channel, Response};
use tauri::{AppHandle, Manager, State, WebviewWindow};
use webview2_com::CallDevToolsProtocolMethodCompletedHandler;
use webview2_com::Microsoft::Web::WebView2::Win32::{
    COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_WRITE, ICoreWebView2_17, ICoreWebView2Controller3,
    ICoreWebView2Environment12, ICoreWebView2SharedBuffer,
};
use windows_core::{Interface, w};

use crate::adding::{Told, aside};
use crate::boxes_on_pc::{Answer, Boxes, Why};
use crate::choosing::{Pick, pick};
use crate::film_room;
use crate::keepsakes::{Beside, Filling, Saving, lock, plain};
use crate::pace::Pace;
use crate::pieces::{Asked, Work};
use crate::resting::{Awake, Patience, Sleeps, awake_time, locked};
use crate::window::{FILM, mind_filming, open_for_filming};

/// What a TV shows (V1).
const SIZE: (i32, i32) = (1920, 1080);
const BYTES: usize = 1920 * 1080 * 4;
const EACH_SECOND: u32 = 30;
/// So many pictures may wait for FFmpeg. Each is 8 MB.
const WAITING: usize = 4;
/// The slowest picture measured took a tenth of a second. After this long, none is coming.
const PATIENCE: Duration = Duration::from_secs(90);
/// The window has to open first, hold both ways side by side and time some pictures.
const GETTING_READY: Duration = Duration::from_secs(4 * 60);
/// So many pictures before the first one wanted, FFmpeg begins to look.
const EARLY: u32 = 6;
/// How long FFmpeg gets to write the end, once it has every picture.
const LAST_WORK: Duration = Duration::from_secs(10 * 60);
/// So often a window that breaks down is opened again, if nothing comes of it in between.
const TRIES: u32 = 3;
/// How often the page hears how long it still takes.
const TELL_EVERY: Duration = Duration::from_secs(2);

/// The video as the page wants it. `packages/keepsake/src/video.ts` works it out.
#[derive(Debug, Deserialize)]
pub struct Video {
    /// The keepsake, as a keepsake folder holds it. Only the page that draws it reads it.
    keepsake: serde_json::Value,
    /// Its pictures: from which, and up to which.
    #[serde(default)]
    first: u32,
    pictures: u32,
    beside: Vec<Beside>,
    movies: Vec<OnFilm>,
}

/// One home movie's part in the story. Times are in seconds.
#[derive(Clone, Debug, Deserialize)]
pub struct OnFilm {
    /// What the movie is called beside the page, and its exact pictures.
    movie: String,
    file: String,
    /// Where in the movie its first picture lies, and how many there are.
    at: f64,
    pictures: u32,
    /// Its sound: from where in the movie, when in the story, and for how long.
    from: f64,
    start: f64,
    lasts: f64,
}

/// What the page that draws is told.
#[derive(Clone, Serialize)]
pub struct Job {
    #[serde(rename = "boxId")]
    box_id: String,
    keepsake: serde_json::Value,
    first: u32,
    pictures: u32,
    movies: Vec<(String, f64)>,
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
/// same `story` is gone on with; the letters of `story` are the same only for the same one. With `again` it
/// goes where that one was to go. False when no place was chosen, or it was stopped.
#[tauri::command]
#[allow(clippy::too_many_arguments)] // Each is something the page says, or Tauri hands over.
pub async fn make_video(
    id: String,
    name: String,
    story: String,
    video: Video,
    again: bool,
    tell: Channel<Told>,
    app: AppHandle,
    window: WebviewWindow,
) -> Answer<bool> {
    let made = aside(move || {
        let state = app.state::<Saving>();
        let Some(turn) = state.begin() else {
            return Err(Why::asked_wrong("a keepsake is being saved already"));
        };
        let id = BoxId::parse(&id)?;
        let work = work_of(&app, id)?;
        let last = work.asked().filter(|_| again).map(|asked| asked.place);
        let place = last.filter(|place| place.is_dir());
        let Some(place) = place.or_else(|| pick(&app, &window, Pick::Folder).pop()) else {
            return Ok(false);
        };
        let filming = app.state::<Filming>();
        let Some(ffmpeg) = &filming.ffmpeg else {
            return Err(Why::asked_wrong("nothing here can make a video"));
        };
        let _going = Going::begin(&filming);
        let _awake = Awake::begin();
        let asked = Asked::new(story, video.first, video.pictures, place.clone());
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
        let made = making
            .make()
            .and_then(|()| Ok(work.give(&safe_name(&name), &turn.1)?));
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

fn work_of(app: &AppHandle, id: BoxId) -> Answer<Work> {
    let (_, cache) = app.state::<Boxes>().library().where_kept(id)?;
    Ok(Work::of(&cache))
}

/// Whether a video of this box was begun and not finished. With `story`, only if it is of that very story and
/// this very Recherish made what there is of it; if not, it is let go. Never while one is being made.
#[tauri::command(async)]
pub fn unfinished_video(id: &str, story: Option<&str>, app: AppHandle) -> Answer<bool> {
    let work = work_of(&app, BoxId::parse(id)?)?;
    if app.state::<Filming>().going() {
        return Ok(false);
    }
    let asked = work.asked();
    let there = asked.is_some_and(|asked| story.is_none_or(|story| asked.is_of(story)));
    if !there {
        work.clear()?;
    }
    Ok(there)
}

/// Lets go of what there is of a video that wasn't finished.
#[tauri::command(async)]
pub fn forget_video(id: &str, app: AppHandle) -> Answer<()> {
    if app.state::<Filming>().going() {
        return Err(Why::asked_wrong("a video is being made"));
    }
    Ok(work_of(&app, BoxId::parse(id)?)?.clear()?)
}

/// While this is kept, a video is being made.
struct Going<'a>(&'a AtomicBool);

impl<'a> Going<'a> {
    fn begin(filming: &'a Filming) -> Self {
        filming.going.store(true, Relaxed);
        Self(&filming.going)
    }
}

impl Drop for Going<'_> {
    fn drop(&mut self) {
        self.0.store(false, Relaxed);
    }
}

/// Why no more pictures come.
enum Broke {
    /// The window that draws. A new one may do better.
    Window(String),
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
        let mut whole = 0;
        if !self.work.joined().exists() {
            whole = self.there()?;
            self.has_room(whole)?;
        }
        self.make_ready()?;
        if self.work.joined().exists() {
            return Ok(());
        }
        let mut tries = 0;
        while whole < self.pieces.len() {
            let before = whole;
            match self.film(&mut whole) {
                Ok(()) => {}
                Err(Broke::Slept) => eprintln!("the PC slept: piece {whole} is begun again"),
                Err(Broke::Otherwise(why)) => return Err(why),
                Err(Broke::Window(what)) => {
                    eprintln!("the window that draws broke down: {what}");
                    tries = if whole > before { 1 } else { tries + 1 };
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
        let Video {
            first, pictures, ..
        } = *self.video;
        let next = self.pieces.get(whole).map_or(pictures, |piece| piece.start);
        let (to_make, all) = (pictures - next, pictures.saturating_sub(first));
        film_room::check(&self.work.folder, self.place, to_make, all, &Pc)
    }

    /// Makes the photos and movies ready, unless they are. The page hears that it has begun.
    fn make_ready(&self) -> Answer<()> {
        let (media, total) = (self.work.media(), self.video.beside.len());
        if media.exists() || self.work.joined().exists() {
            let _ = self.tell.send(Told::Done {
                id: None,
                done: total,
                total,
            });
            return Ok(());
        }
        self.work.whole(&media, |half| {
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
            filling.fill(&self.video.beside)?;
            for movie in &self.video.movies {
                let (from, to) = (half.join(plain(&movie.movie)?), plain(&movie.file)?);
                let to = half.join(to);
                exact(self.ffmpeg, movie, &from, &to, &|| self.stop.asked())?;
                fs::File::options().write(true).open(&to)?.sync_all()?;
            }
            // Stopped, it filled in only as much as there was until then.
            if self.stop.asked() {
                return Err(broken("stopped"));
            }
            Ok(())
        })
    }

    /// Makes pieces, one after another, for as long as the window draws. `whole` counts them.
    fn film(&self, whole: &mut usize) -> Result<(), Broke> {
        let Some(begin) = self.pieces.get(*whole) else {
            return Ok(());
        };
        let mut sleeps = Sleeps::new();
        let (say, said) = sync_channel(WAITING);
        let mut window = Drawing::begin(self, begin.start, say)?;
        while let Some(pictures) = self.pieces.get(*whole) {
            self.has_room(*whole)?;
            self.work.whole(&self.work.piece(*whole), |half| {
                let begins = pictures.start - self.video.first;
                let mut press = self.ffmpeg.press(piece(begins, half))?;
                for number in pictures.clone() {
                    press.feed(&window.next(&said)?)?;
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

    /// Joins the pieces, and puts the sound to them.
    fn join(&self) -> Answer<()> {
        let stopped = || self.stop.asked();
        let media = self.work.media();
        let mut sounds = Vec::new();
        for movie in &self.video.movies {
            let from = media.join(plain(&movie.movie)?);
            if self.ffmpeg.record(&from, &stopped)?.sound.is_some() {
                sounds.push((movie, from));
            }
        }
        let count = self.pieces.len();
        let pieces: Vec<_> = (0..count).map(|n| self.work.piece(n)).collect();
        self.work.whole(&self.work.joined(), |half| {
            let how = joined(self.video, &sounds, &pieces, half);
            self.ffmpeg.run(how, LAST_WORK, &stopped)?;
            let there = self.ffmpeg.pictures(half, &stopped)?;
            if there == self.video.pictures - self.video.first {
                return Ok(());
            }
            // Something is wrong with one of them, and nobody can say which.
            self.work.drop_from(0, count)?;
            Err(broken(format!("joined, there are {there} pictures")))
        })?;
        // It is all in there now, and the copy of it needs the room.
        Ok(self.work.drop_from(0, count)?)
    }
}

// ---- What FFmpeg is asked ---------------------------------------------------------------------------

/// The part of a movie that plays, as one whole picture for each picture of the video (V4). The page can
/// then show exactly the right one. A few more of the last picture are put behind it, to stand on.
fn exact(
    ffmpeg: &Ffmpeg,
    movie: &OnFilm,
    from: &Path,
    to: &Path,
    stopped: &dyn Fn() -> bool,
) -> Result<(), Failed> {
    // Begun a little early: the picture on screen at the first moment may have started before it. Near the
    // beginning of the movie there is no earlier, so its clock is put forward instead.
    let begin = movie.at - f64::from(EARLY) / f64::from(EACH_SECOND);
    let mut how: Vec<OsString> = words(&format!("-ss {:.6} -i", begin.max(0.0))).collect();
    how.push(file(from));
    how.extend(words(&format!(
        "-map 0:v:0 -an -vf setpts=PTS+{:.6}/TB,fps={EACH_SECOND}:round=up:start_time=0,\
         trim=start_frame={EARLY},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop=-1 -frames:v {} \
         -c:v libx264 -preset ultrafast -crf 12 -g 1 -pix_fmt yuv420p -f mp4",
        (-begin).max(0.0),
        movie.pictures
    )));
    how.push(file(to));
    ffmpeg.run(how, LAST_WORK, stopped).map(drop)
}

/// A piece of the TV's kind of video (T1), without its sound: pictures from the page, the first of them
/// `begins` pictures into the video. Each piece's clock goes on where the one before it ends, and all of them
/// start later than nothing, so that they join without a seam (`docs/phases/phase-4.md`, "The hard parts").
fn piece(begins: u32, to: &Path) -> Vec<OsString> {
    let mut how: Vec<OsString> = words(&format!(
        "-f rawvideo -pix_fmt bgr0 -s {}x{} -r {EACH_SECOND} -i pipe:0 \
         -vf scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,\
         setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709 \
         -c:v libx264 -preset medium -profile:v main -level 4.0 -crf 20 -maxrate 12M -bufsize 24M \
         -g 60 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
         -output_ts_offset {:.6} -f mpegts",
        SIZE.0,
        SIZE.1,
        10.0 + f64::from(begins) / f64::from(EACH_SECOND),
    ))
    .collect();
    how.push(file(to));
    how
}

/// The whole video from its pieces, just as they are, with the sound of each home movie where it plays, dying
/// away as it does in Watch (`loudnessAt`).
fn joined(
    video: &Video,
    sounds: &[(&OnFilm, PathBuf)],
    pieces: &[PathBuf],
    to: &Path,
) -> Vec<OsString> {
    let lasts = f64::from(video.pictures) / f64::from(EACH_SECOND);
    let begins = f64::from(video.first) / f64::from(EACH_SECOND);
    let mut all = OsString::from("concat:");
    for (n, piece) in pieces.iter().enumerate() {
        if n > 0 {
            all.push("|");
        }
        all.push(file(piece));
    }
    let mut how: Vec<OsString> = vec!["-i".into(), all];
    how.extend(words(&format!(
        "-f lavfi -t {lasts:.6} -i anullsrc=r=48000:cl=stereo"
    )));
    let mut mix = String::new();
    let mut heard = "[1:a]".to_owned();
    for (n, (movie, from)) in sounds.iter().enumerate() {
        how.extend(["-i".into(), file(from)]);
        let fade = movie.lasts.min(0.25);
        mix += &format!(
            "[{}:a]aresample=48000,atrim={:.6}:{:.6},asetpts=PTS-STARTPTS,\
             afade=t=out:st={:.6}:d={fade:.6}:curve=tri,adelay={:.3}:all=1[s{n}];",
            n + 2,
            movie.from,
            movie.from + movie.lasts,
            movie.lasts - fade,
            movie.start * 1000.0,
        );
        heard += &format!("[s{n}]");
    }
    mix += &format!(
        "{heard}amix=inputs={}:normalize=0:duration=first,\
         atrim=start={begins:.6},asetpts=PTS-STARTPTS[a]",
        sounds.len() + 1
    );
    how.extend(["-filter_complex".into(), mix.into()]);
    how.extend(words(
        "-map 0:v -map [a] -c:v copy -c:a aac -aac_coder twoloop -b:a 192k -ar 48000 -ac 2 \
         -map_metadata -1 -movflags +faststart -f mp4",
    ));
    how.push(file(to));
    how
}

// ---- The window that draws --------------------------------------------------------------------------

/// The window, open for as long as this is kept.
struct Drawing<'a> {
    making: &'a Making<'a>,
    first: u32,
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
    fn begin(making: &'a Making<'_>, first: u32, say: SyncSender<Said>) -> Result<Self, Broke> {
        let Making { app, video, .. } = *making;
        let movies = video.movies.iter().map(|m| (m.file.clone(), m.at));
        *lock(&app.state::<Filming>().now) = Some(Film {
            job: Job {
                box_id: making.id.to_string(),
                keepsake: video.keepsake.clone(),
                first,
                pictures: video.pictures,
                movies: movies.collect(),
            },
            media: making.work.media(),
            memory: None,
            next: first,
            say,
        });
        let window = Self {
            making,
            first,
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
        opened.map_err(|err| Broke::Window(err.to_string()))?;
        Ok(window)
    }

    /// The next picture the page has drawn.
    fn next(&mut self, said: &Receiver<Said>) -> Result<Vec<u8>, Broke> {
        let mut patience = Patience::new();
        let trouble = |what: &str| Err(Broke::Window(what.to_owned()));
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
                Err(RecvTimeoutError::Timeout) if patience.waited() < self.patience() => {}
                Err(_) => return trouble("no more pictures came"),
            }
        }
    }

    fn patience(&self) -> Duration {
        if self.ready { PATIENCE } else { GETTING_READY }
    }

    fn timed(&mut self, took: &[(u32, f64)]) {
        let pace = Pace::new(took, self.first, self.making.video.pictures);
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
            let seconds = pace.left(next, now.saturating_sub(*begun).as_secs_f64());
            let _ = self.making.tell.send(Told::Left { seconds });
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
    let ours = app.path().app_local_data_dir().map_err(broken)?;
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
    let gone = || Why::asked_wrong("there is no video to draw");
    let job = on_film(&window, &filming)?
        .as_ref()
        .map(|film| film.job.clone())
        .ok_or_else(gone)?;
    let (made, memory) = channel();
    let shared = window.with_webview(move |page| {
        // SAFETY: on the window's own thread, with what Tauri has open there.
        let _ = made.send(unsafe { one_to_one(&page).and_then(|()| share(&page)) });
    });
    shared.map_err(broken)?;
    let memory = memory.recv().map_err(broken)?.map_err(broken)?;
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
    let (made, look) = channel();
    let asked = window.with_webview(move |page| {
        // SAFETY: on the window's own thread, with what Tauri has open there.
        if let Err(err) = unsafe { look_at(&page, exactly, made.clone()) } {
            let _ = made.send(Err(err));
        }
    });
    asked.map_err(broken)?;
    let look = look.recv_timeout(PATIENCE).map_err(broken)?;
    Ok(Response::new(look.map_err(broken)?))
}

/// # Safety
/// Only on the thread the page's window belongs to.
unsafe fn look_at(
    page: &tauri::webview::PlatformWebview,
    exactly: bool,
    made: Sender<windows_core::Result<String>>,
) -> windows_core::Result<()> {
    let answer = Box::new(move |went: windows_core::Result<()>, look: String| {
        let _ = made.send(went.map(|()| look));
        Ok(())
    });
    let how = if exactly {
        w!(r#"{"format":"png","optimizeForSpeed":true}"#)
    } else {
        w!(r#"{"format":"jpeg","quality":100,"optimizeForSpeed":true}"#)
    };
    // SAFETY: as whoever calls this has made sure.
    unsafe {
        page.controller()
            .CoreWebView2()?
            .CallDevToolsProtocolMethod(
                w!("Page.captureScreenshot"),
                how,
                &CallDevToolsProtocolMethodCompletedHandler::create(answer),
            )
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

    const PATIENCE: Duration = Duration::from_secs(60);

    fn ours() -> Option<Ffmpeg> {
        let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../ffmpeg/built");
        let ours = Ffmpeg::in_folder(&folder);
        assert!(ours.is_some() || std::env::var_os("CI").is_none());
        ours
    }

    /// Every picture is all of one gray, and each a little lighter than the one before.
    fn gray(number: u32) -> u8 {
        u8::try_from(20 + number * 3).unwrap()
    }

    #[test]
    fn pieces_join_without_a_seam_and_the_sound_is_in_its_place() {
        let Some(ffmpeg) = ours() else { return };
        let temp = tempfile::tempdir().unwrap();
        let never = || false;
        // Only a part of the story, whose first picture is number 60: the sound begins 2 seconds in too.
        let (first, pictures) = (60, 130);
        let beep = temp.path().join("beep.wav");
        let how = words("-f lavfi -i sine=frequency=1000:duration=1:r=48000 -ac 1 -f wav");
        let how = how.chain([file(&beep)]);
        ffmpeg.run(how, PATIENCE, &never).unwrap();
        let movie = OnFilm {
            movie: String::new(),
            file: String::new(),
            at: 0.0,
            pictures: 0,
            from: 0.0,
            start: 3.0,
            lasts: 0.5,
        };
        let video = Video {
            keepsake: serde_json::Value::Null,
            first,
            pictures,
            beside: Vec::new(),
            movies: Vec::new(),
        };

        // One ends in the middle of what FFmpeg looks ahead, and one is a single picture.
        let mut pieces = Vec::new();
        for part in [60..90, 90..129, 129..130] {
            let to = temp.path().join(format!("{}.ts", part.start));
            let mut press = ffmpeg.press(piece(part.start - first, &to)).unwrap();
            for number in part.clone() {
                press.feed(&vec![gray(number - first); BYTES]).unwrap();
            }
            press.finish(PATIENCE, &never).unwrap();
            assert_eq!(ffmpeg.pictures(&to, &never).unwrap() as usize, part.len());
            pieces.push(to);
        }
        let to = temp.path().join("Emma.mp4");
        let how = joined(&video, &[(&movie, beep)], &pieces, &to);
        ffmpeg.run(how, PATIENCE, &never).unwrap();
        assert_eq!(ffmpeg.pictures(&to, &never).unwrap(), pictures - first);

        // Passed through as they come, a gap would be a picture missing here, or one there twice.
        let ask = |how: &str| {
            let how = words("-i").chain([file(&to)]).chain(words(how));
            ffmpeg.run(how, PATIENCE, &never).unwrap()
        };
        let shown =
            ask("-map 0:v -r 30 -fps_mode cfr -vf scale=1:1 -pix_fmt rgb24 -f rawvideo pipe:1");
        assert_eq!(shown.len(), 3 * (pictures - first) as usize);
        for (n, shown) in (0..).zip(shown.as_chunks::<3>().0) {
            assert!(shown[1].abs_diff(gray(n)) <= 2, "{n}: {shown:?}");
        }
        // The beep is at 3 seconds of the story, and the video begins at 2.
        let heard = ask("-map 0:a -ac 1 -f s16le pipe:1");
        let heard: Vec<_> = heard
            .as_chunks::<2>()
            .0
            .iter()
            .map(|b| i16::from_le_bytes(*b).unsigned_abs())
            .collect();
        let loud = |v: &u16| *v > 800;
        let begins = heard.iter().position(loud).unwrap();
        let ends = heard.iter().rposition(loud).unwrap();
        assert!(begins.abs_diff(48_000) < 500, "{begins}");
        // It lasts half a second, and dies away in the second half of that.
        assert!(ends > 64_000 && ends < 72_100, "{ends}");
    }
}
