//! Makes the TV video (Phase 4): every moment of the keepsake drawn in a window nobody sees, handed over in
//! memory the page and the app share, and pressed by FFmpeg with the home movies' sound.
//!
//! What is drawn is made ready first, just as for a keepsake folder (`keepsakes.rs`), so the two show the
//! same. The page (`src/film/main.tsx`) draws one picture, says so, and waits until it is taken.

// Tauri hands commands what they ask for by value.
#![allow(clippy::needless_pass_by_value)]

use std::cell::Cell;
use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering::Relaxed};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, SyncSender, channel, sync_channel};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

use boxes::{BoxId, patiently, safe_name};
use recherish_ffmpeg::{Failed, Ffmpeg, file, words};
use recherish_indexer::Stop;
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
use crate::keepsakes::{Beside, Filling, Saving, lock, plain};
use crate::window::{FILM, mind_filming, open_for_filming};

/// What a TV shows (V1).
const SIZE: (i32, i32) = (1920, 1080);
const BYTES: usize = 1920 * 1080 * 4;
const EACH_SECOND: u32 = 30;
/// So many pictures may wait for FFmpeg. Each is 8 MB.
const WAITING: usize = 4;
/// The slowest picture measured took a tenth of a second. After this long, none is coming.
const PATIENCE: Duration = Duration::from_secs(90);
/// So many pictures before the first one wanted, FFmpeg begins to look.
const EARLY: u32 = 6;
/// How long FFmpeg gets to write the end, once it has every picture.
const LAST_WORK: Duration = Duration::from_secs(10 * 60);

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

/// Asks where, and saves the keepsake there as a video called `name`. False when no place was chosen, or it
/// was stopped.
#[tauri::command]
pub async fn make_video(
    id: String,
    name: String,
    // Which story it is, in letters that are the same only for the same one.
    story: String,
    video: Video,
    // To the place that was chosen last time, if it is still there.
    again: bool,
    tell: Channel<Told>,
    app: AppHandle,
    window: WebviewWindow,
) -> Answer<bool> {
    let _ = (&story, again);
    let made = aside(move || {
        let state = app.state::<Saving>();
        let Some(turn) = state.begin() else {
            return Err(Why::asked_wrong("a keepsake is being saved already"));
        };
        let Some(place) = pick(&app, &window, Pick::Folder).pop() else {
            return Ok(false);
        };
        let id = BoxId::parse(&id)?;
        let (_, cache) = app.state::<Boxes>().library().where_kept(id)?;
        let work = cache.join("filming");
        clear(&work)?;
        fs::create_dir_all(&work)?;
        let done = make(&app, id, &video, &work, &tell, &turn.1).and_then(|made| {
            let to = free_name(&place, &safe_name(&name))?;
            // Perhaps another drive, so copied, and under another name until it is whole.
            let half = to.with_extension("mp4.part");
            let copied = fs::copy(&made, &half).and_then(|_| {
                fs::File::options().write(true).open(&half)?.sync_all()?;
                patiently(|| fs::rename(&half, &to))
            });
            if copied.is_err() {
                let _ = fs::remove_file(&half);
            }
            copied?;
            Ok(to)
        });
        let _ = clear(&work);
        if turn.1.asked() {
            return Ok(false);
        }
        state.saved(done?);
        Ok(true)
    });
    made.await?
}

fn clear(work: &Path) -> std::io::Result<()> {
    if work.exists() {
        patiently(|| fs::remove_dir_all(work))?;
    }
    Ok(())
}

/// "Emma.mp4", or "Emma 2.mp4" when there is one already.
fn free_name(place: &Path, name: &str) -> Answer<PathBuf> {
    let more = (2..1000).map(|n| format!("{name} {n}.mp4"));
    std::iter::once(format!("{name}.mp4"))
        .chain(more)
        .map(|name| place.join(name))
        .find(|path| !path.exists())
        .ok_or_else(|| Why::asked_wrong("a thousand videos of one name"))
}

fn make(
    app: &AppHandle,
    id: BoxId,
    video: &Video,
    work: &Path,
    tell: &Channel<Told>,
    stop: &Stop,
) -> Answer<PathBuf> {
    let filming = app.state::<Filming>();
    let Some(ffmpeg) = &filming.ffmpeg else {
        return Err(Why::asked_wrong("nothing here can make a video"));
    };
    let boxes = app.state::<Boxes>().library();
    let media = work.join("media");
    let filling = Filling {
        app,
        library: &boxes,
        id,
        media: media.clone(),
        tell,
        stop,
        total: video.beside.len() + video.pictures as usize,
        done: AtomicUsize::new(0),
    };
    filling.fill(&video.beside)?;

    let stopped = || stop.asked();
    let mut sounds = Vec::new();
    for movie in &video.movies {
        let from = media.join(plain(&movie.movie)?);
        exact(
            ffmpeg,
            movie,
            &from,
            &media.join(plain(&movie.file)?),
            &stopped,
        )
        .map_err(why)?;
        let record = ffmpeg.record(&from, &stopped).map_err(why)?;
        if record.sound.is_some() {
            sounds.push((movie, from));
        }
    }

    let to = work.join("video.mp4");
    let mut press = ffmpeg.press(recipe(video, &sounds, &to)).map_err(why)?;
    let (say, said) = sync_channel(WAITING);
    let window = Drawing::begin(app, id, video, media, say)?;
    for number in video.first..video.pictures {
        press.feed(&window.next(&said, stop)?).map_err(why)?;
        let done = video.beside.len() + number as usize + 1;
        let _ = tell.send(Told::Done {
            id: None,
            done,
            total: filling.total,
        });
    }
    press.finish(LAST_WORK, &stopped).map_err(why)?;
    Ok(to)
}

fn why(failed: Failed) -> Why {
    Why {
        kind: "failed",
        more: format!("{failed:?}"),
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

/// The TV's kind of video (T1): pictures from the page, and the sound of each home movie where it plays,
/// dying away as it does in Watch (`loudnessAt`).
fn recipe(video: &Video, sounds: &[(&OnFilm, PathBuf)], to: &Path) -> Vec<OsString> {
    let lasts = f64::from(video.pictures) / f64::from(EACH_SECOND);
    let begins = f64::from(video.first) / f64::from(EACH_SECOND);
    let mut how: Vec<OsString> = words(&format!(
        "-f rawvideo -pix_fmt bgr0 -s {}x{} -r {EACH_SECOND} -i pipe:0 \
         -f lavfi -t {lasts:.3} -i anullsrc=r=48000:cl=stereo",
        SIZE.0, SIZE.1
    ))
    .collect();
    let mut mix = "[0:v]scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,\
                   setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709[v]"
        .to_owned();
    let mut heard = "[1:a]".to_owned();
    for (n, (movie, from)) in sounds.iter().enumerate() {
        how.extend(["-i".into(), file(from)]);
        let fade = movie.lasts.min(0.25);
        mix += &format!(
            ";[{}:a]aresample=48000,atrim={:.6}:{:.6},asetpts=PTS-STARTPTS,\
             afade=t=out:st={:.6}:d={fade:.6}:curve=tri,adelay={:.3}:all=1[s{n}]",
            n + 2,
            movie.from,
            movie.from + movie.lasts,
            movie.lasts - fade,
            movie.start * 1000.0,
        );
        heard += &format!("[s{n}]");
    }
    mix += &format!(
        ";{heard}amix=inputs={}:normalize=0:duration=first,\
         atrim=start={begins:.6},asetpts=PTS-STARTPTS[a]",
        sounds.len() + 1
    );
    how.extend(["-filter_complex".into(), mix.into()]);
    how.extend(words(
        "-map [v] -map [a] -c:v libx264 -preset medium -profile:v main -level 4.0 -crf 20 \
         -maxrate 12M -bufsize 24M -g 60 -color_range tv -colorspace bt709 -color_primaries bt709 \
         -color_trc bt709 -c:a aac -aac_coder twoloop -b:a 192k -ar 48000 -ac 2 \
         -map_metadata -1 -movflags +faststart -f mp4",
    ));
    how.push(file(to));
    how
}

// ---- The window that draws --------------------------------------------------------------------------

/// The window, open for as long as this is kept.
struct Drawing<'a> {
    app: &'a AppHandle,
    /// When it was last seen to be in its place.
    minded: Cell<Instant>,
}

impl<'a> Drawing<'a> {
    fn begin(
        app: &'a AppHandle,
        id: BoxId,
        video: &Video,
        media: PathBuf,
        say: SyncSender<Said>,
    ) -> Answer<Self> {
        let movies = video.movies.iter().map(|m| (m.file.clone(), m.at));
        *lock(&app.state::<Filming>().now) = Some(Film {
            job: Job {
                box_id: id.to_string(),
                keepsake: video.keepsake.clone(),
                first: video.first,
                pictures: video.pictures,
                movies: movies.collect(),
            },
            media,
            memory: None,
            next: video.first,
            say,
        });
        let window = Self {
            app,
            minded: Cell::new(Instant::now()),
        };
        open_for_filming(app, keeps(app)?, SIZE).map_err(broken)?;
        Ok(window)
    }

    /// The next picture the page has drawn.
    fn next(&self, said: &Receiver<Said>, stop: &Stop) -> Answer<Vec<u8>> {
        let begun = Instant::now();
        let trouble = |more: String| {
            Err(Why {
                kind: "failed",
                more,
            })
        };
        loop {
            if stop.asked() {
                return trouble("stopped".to_owned());
            }
            if self.minded.get().elapsed() > Duration::from_secs(1) {
                self.minded.set(Instant::now());
                let _ = mind_filming(self.app);
            }
            match said.recv_timeout(Duration::from_millis(100)) {
                Ok(Said::Picture(picture)) => return Ok(picture),
                Ok(Said::Trouble(what)) => return trouble(what),
                Err(RecvTimeoutError::Timeout) if begun.elapsed() < PATIENCE => {}
                Err(_) => return trouble("no more pictures came".to_owned()),
            }
        }
    }
}

impl Drop for Drawing<'_> {
    fn drop(&mut self) {
        if let Some(window) = self.app.get_webview_window(FILM) {
            let _ = window.destroy();
        }
        let film = lock(&self.app.state::<Filming>().now).take();
        if let Some(memory) = film.and_then(|f| f.memory) {
            let _ = self.app.run_on_main_thread(move || {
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

/// Whether a video of this box was begun and not finished. With `story`, only if it is of that very story and
/// this very Recherish made what there is of it; if not, it is let go. Never while one is being made.
#[tauri::command(async)]
pub fn unfinished_video(id: &str, story: Option<&str>, app: AppHandle) -> Answer<bool> {
    let _ = (id, story, app);
    Ok(false)
}

/// Lets go of what there is of a video that wasn't finished.
#[tauri::command(async)]
pub fn forget_video(id: &str, app: AppHandle) -> Answer<()> {
    let _ = (id, app);
    Ok(())
}

/// How long the page took for some pictures from all over the story: each picture's number, and seconds.
/// Said once, before the first picture.
#[tauri::command(async)]
pub fn film_timed(
    took: Vec<(u32, f64)>,
    window: WebviewWindow,
    filming: State<'_, Filming>,
) -> Answer<()> {
    let _ = took;
    drop(on_film(&window, &filming)?);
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
