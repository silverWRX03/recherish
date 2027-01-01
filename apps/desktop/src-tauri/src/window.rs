//! The one window.

use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::mpsc::channel;
use std::time::{Duration, Instant};

use tauri::webview::PlatformWebview;
use tauri::{
    AppHandle, CloseRequestApi, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Window,
    WindowEvent,
};
use webview2_com::Microsoft::Web::WebView2::Win32::{
    COREWEBVIEW2_PERMISSION_KIND, COREWEBVIEW2_PERMISSION_KIND_MICROPHONE,
    COREWEBVIEW2_PERMISSION_STATE_ALLOW, COREWEBVIEW2_PERMISSION_STATE_DENY,
    ICoreWebView2PermissionRequestedEventArgs, ICoreWebView2PermissionRequestedEventArgs3,
    ICoreWebView2Settings5,
};
use webview2_com::{PermissionRequestedEventHandler, take_pwstr};
use windows_core::{Interface, PWSTR};
use windows_sys::Win32::Graphics::Gdi::{MONITOR_DEFAULTTONULL, MonitorFromWindow};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GWL_EXSTYLE, GetWindowLongPtrW, SW_SHOWNOACTIVATE, SWP_NOACTIVATE, SWP_NOSIZE, SWP_NOZORDER,
    SetWindowLongPtrW, SetWindowPos, ShowWindow, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
};

use crate::diary;
use crate::edge::{asks_nobody, once_it_lets, shown_by_edge};
use crate::filming::Filming;
use crate::keepsakes::{Saving, lock};
use crate::shutting_down;

pub const MAIN: &str = "main";
/// Where the TV video is drawn. Nobody ever sees it (`filming.rs`).
pub const FILM: &str = "film";

/// Set by the desktop tests: the window opens beyond the edge of every screen, so nobody sees it, and
/// leaves the keyboard to whoever is using the PC.
///
/// Its value is the port the tests drive the page through. We hand that to Edge ourselves: the setting
/// Edge itself reads for it (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`) does nothing on GitHub's machines.
const OUT_OF_SIGHT: &str = "RECHERISH_TEST_WINDOW";
/// The same for the few tests that need an ordinary window in sight, on machines nobody sits at.
const IN_SIGHT: &str = "RECHERISH_TEST_WINDOW_IN_SIGHT";
/// Where Edge keeps the main window's things during a test. Not Edge's own setting for it: that one would
/// put the window that draws the TV video in the same folder, which Edge refuses.
const EDGE_KEEPS: &str = "RECHERISH_TEST_EDGE";

/// What a test has the pretend microphone say: a sound file with a made-up voice. Without it, it beeps.
const MICROPHONE: &str = "RECHERISH_TEST_MICROPHONE";

/// What a test has told Edge instead of `FOR_FILMING`: how to look in, or to draw some other way.
const FILM_ASKED: &str = "RECHERISH_TEST_FILM";

/// What Tauri always tells Edge, and that a movie may be heard before anyone has pressed anything (O13):
/// after a night's sleep a keepsake that keeps playing goes on by itself. Telling Edge anything at all
/// replaces what Tauri says, so both are said here. What every window's Edge is told besides is in `edge.rs`.
const AS_ALWAYS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection \
     --autoplay-policy=no-user-gesture-required";
/// Edge stops drawing a window nobody can see. The tests need it to go on.
const DRAW_ANYWAY: &str = "--disable-features=CalculateNativeWinOcclusion,msWebOOUI,msPdfOOUI,msSmartScreenProtection \
     --autoplay-policy=no-user-gesture-required \
     --disable-backgrounding-occluded-windows --disable-renderer-backgrounding";

/// For the window the TV video is drawn in: drawn though nobody sees it, always at the same size, and in
/// Edge's older way, as the newest one makes tilted lines far too thick (`docs/measurements/tv-video.md`).
const FOR_FILMING: &str = "--disable-features=SkiaGraphite,CalculateNativeWinOcclusion,msWebOOUI,msPdfOOUI,msSmartScreenProtection \
     --autoplay-policy=no-user-gesture-required --force-device-scale-factor=1 \
     --disable-backgrounding-occluded-windows --disable-renderer-backgrounding";

/// The page itself never asks for the whole screen in the app (`showing.rs` fills it). If it did, Tauri
/// would give it the nearest one, and a test would be seen.
const NO_WHOLE_SCREEN: &str =
    "Element.prototype.requestFullscreen = () => Promise.reject(new Error('out of sight'));";

/// A test nobody may see, which leaves alone the Recherish someone may have open.
pub fn out_of_sight() -> bool {
    std::env::var_os(OUT_OF_SIGHT).is_some()
}

/// Any test at all.
pub fn testing() -> bool {
    out_of_sight() || std::env::var_os(IN_SIGHT).is_some()
}

/// What to tell Edge so that a test can drive the page, and isn't heard: movies play in some, at any hour. Nor
/// does it hear: Edge pretends to have a microphone, and never opens the one that is there.
fn driven(ways: &str, port: &str) -> Option<String> {
    let port = std::env::var(port).ok()?.parse::<u16>().unwrap_or(0);
    let says = std::env::var(MICROPHONE).map_or(String::new(), |file| {
        format!(" --use-file-for-fake-audio-capture=\"{file}\"")
    });
    Some(format!(
        "{ways} --mute-audio --use-fake-device-for-media-stream{says} --remote-debugging-port={port}"
    ))
}

pub fn open(app: &AppHandle) -> tauri::Result<()> {
    let Some(config) = app.config().app.windows.iter().find(|w| w.label == MAIN) else {
        return Err(tauri::Error::WindowNotFound);
    };
    let mut config = config.clone();
    let keeps = edge_keeps(app)?;
    // Only for whoever works on the app: a parent who bumps F5 mustn't load the page again, and lose
    // their place in the story, or print it.
    config.browser_accelerator_keys = cfg!(debug_assertions);
    if !out_of_sight() {
        let ways = driven(AS_ALWAYS, IN_SIGHT).unwrap_or_else(|| AS_ALWAYS.into());
        let window = once_it_lets(&keeps, || {
            let window = WebviewWindowBuilder::from_config(app, &config)?;
            shown_by_edge(window, MAIN, &ways, keeps.clone()).build()
        })?;
        asks_nobody(&window)?;
        answer_for_microphone(&window)?;
        let_pinch(&window)?;
        return shutting_down::answer_for(&window);
    }

    config.maximized = false;
    config.center = false;
    config.visible = false;
    config.focus = false;
    config.skip_taskbar = true;
    (config.width, config.height) = (1440.0, 900.0);
    let ways = driven(DRAW_ANYWAY, OUT_OF_SIGHT).unwrap_or_else(|| DRAW_ANYWAY.into());
    let window = once_it_lets(&keeps, || {
        let window = WebviewWindowBuilder::from_config(app, &config)?;
        shown_by_edge(window, MAIN, &ways, keeps.clone())
            .initialization_script(NO_WHOLE_SCREEN)
            .build()
    })?;
    asks_nobody(&window)?;
    answer_for_microphone(&window)?;
    let_pinch(&window)?;
    shutting_down::answer_for(&window)?;
    show_out_of_sight(&window, None)
}

/// Edge asks in words of its own whether a page may use the microphone. Whoever pressed "Leave a message" has
/// said so already, so the app answers for them: for the microphone alone, and for its own page alone. Windows'
/// own switch still counts.
fn answer_for_microphone(window: &WebviewWindow) -> tauri::Result<()> {
    let ours = match &window.config().build.dev_url {
        Some(page) if tauri::is_dev() => from_where(page),
        _ => "https://tauri.localhost".to_owned(),
    };
    window.with_webview(move |page| {
        // SAFETY: on the window's own thread, with what Tauri has open there.
        if let Err(err) = unsafe { answer_edge(&page, ours) } {
            eprintln!("the microphone can't be allowed: {err}");
            diary::note("the microphone can't be allowed", [(&err).into()]);
        }
    })
}

/// Two fingers apart on a touchpad are for the table. Tauri has Edge leave them out altogether, and then the page never
/// hears of them. The page sees to it that they enlarge nothing else (`main.tsx`).
fn let_pinch(window: &WebviewWindow) -> tauri::Result<()> {
    window.with_webview(|page| {
        // SAFETY: on the window's own thread, with what Tauri has open there.
        let let_through = || unsafe {
            let settings = page.controller().CoreWebView2()?.Settings()?;
            settings
                .cast::<ICoreWebView2Settings5>()?
                .SetIsPinchZoomEnabled(true)
        };
        if let Err(err) = let_through() {
            diary::note("two fingers can't zoom", [(&err).into()]);
        }
    })
}

/// The site an address belongs to, without the page: `https://tauri.localhost`.
fn from_where(page: &tauri::Url) -> String {
    page.origin().ascii_serialization()
}

/// # Safety
/// Only on the thread the page's window belongs to.
unsafe fn answer_edge(page: &PlatformWebview, ours: String) -> windows_core::Result<()> {
    let answer = Box::new(
        move |_, asked: Option<ICoreWebView2PermissionRequestedEventArgs>| {
            let Some(asked) = asked else { return Ok(()) };
            // SAFETY: Edge has just handed it over, and waits for the answer.
            unsafe {
                let mut what = COREWEBVIEW2_PERMISSION_KIND::default();
                asked.PermissionKind(&raw mut what)?;
                if what != COREWEBVIEW2_PERMISSION_KIND_MICROPHONE {
                    return Ok(());
                }
                let mut who = PWSTR::null();
                asked.Uri(&raw mut who)?;
                let who = tauri::Url::parse(&take_pwstr(who));
                let answer = if who.is_ok_and(|who| from_where(&who) == ours) {
                    COREWEBVIEW2_PERMISSION_STATE_ALLOW
                } else {
                    COREWEBVIEW2_PERMISSION_STATE_DENY
                };
                asked.SetState(answer)?;
                // Not to be remembered: a "no" from today must not still count tomorrow.
                if let Ok(asked) = asked.cast::<ICoreWebView2PermissionRequestedEventArgs3>() {
                    asked.SetSavesInProfile(false)?;
                }
                Ok(())
            }
        },
    );
    let mut token = 0;
    // SAFETY: as whoever calls this has made sure.
    unsafe {
        page.controller().CoreWebView2()?.add_PermissionRequested(
            &PermissionRequestedEventHandler::create(answer),
            &raw mut token,
        )
    }
}

/// Opens the window the TV video is drawn in, beyond every screen. Edge allows it ways of its own only
/// with a folder of its own, `keeps`.
pub fn open_for_filming(app: &AppHandle, keeps: PathBuf, size: (i32, i32)) -> tauri::Result<()> {
    let (tell, opened) = channel();
    let own = app.clone();
    // Edge only starts on the thread that has the windows, and this is asked from another.
    app.run_on_main_thread(move || {
        let _ = tell.send(film_window(&own, keeps, size));
    })?;
    opened
        .recv()
        .unwrap_or_else(|_| Err(std::io::Error::other("the app is closing").into()))
}

fn film_window(app: &AppHandle, keeps: PathBuf, size: (i32, i32)) -> tauri::Result<()> {
    let page = WebviewUrl::App("film.html".into());
    let asked = std::env::var(FILM_ASKED).ok().filter(|_| testing());
    let ways = asked.as_deref().unwrap_or(FOR_FILMING);
    let window = shown_by_edge(
        WebviewWindowBuilder::new(app, FILM, page),
        FILM,
        ways,
        keeps,
    )
    .title("Recherish")
    .use_https_scheme(true)
    .browser_accelerator_keys(false)
    .inner_size(f64::from(size.0), f64::from(size.1))
    .decorations(false)
    .shadow(false)
    .resizable(false)
    .minimizable(false)
    .skip_taskbar(true)
    .focused(false)
    .visible(false)
    .build()?;
    asks_nobody(&window)?;
    unlisted(&window)?;
    show_out_of_sight(&window, Some(size))
}

/// How Edge draws in it. Another way makes another picture.
pub fn how_it_draws() -> &'static str {
    FOR_FILMING
}

/// Where Edge keeps the main window's things: in the app's own folder, as Tauri has it. A test has a folder of its own.
fn edge_keeps(app: &AppHandle) -> tauri::Result<PathBuf> {
    match std::env::var_os(EDGE_KEEPS).filter(|_| testing()) {
        Some(folder) => Ok(folder.into()),
        None => app.path().app_local_data_dir(),
    }
}

/// Where the screen furthest to the right ends.
pub fn beyond_every_screen(window: &WebviewWindow) -> tauri::Result<i32> {
    let screens = window.available_monitors()?;
    let ends = screens
        .iter()
        .map(|m| m.position().x.saturating_add_unsigned(m.size().width));
    Ok(ends.max().unwrap_or(0))
}

/// So far beyond the last screen a window nobody should see stands.
const BEYOND: i32 = 400;

/// Shows the window to the right of every screen there is, or not at all. It is moved while still
/// hidden, and by Windows itself: Tauri lets Windows choose when a place is on no screen.
fn show_out_of_sight(window: &WebviewWindow, size: Option<(i32, i32)>) -> tauri::Result<()> {
    if place_out_of_sight(window, size)? {
        // SAFETY: the window was made just now, and is still open.
        unsafe { ShowWindow(window.hwnd()?.0.cast(), SW_SHOWNOACTIVATE) };
        return Ok(());
    }
    Err(std::io::Error::other("this window must stay out of sight").into())
}

/// Whether it is on no screen now.
fn place_out_of_sight(window: &WebviewWindow, size: Option<(i32, i32)>) -> tauri::Result<bool> {
    let x = beyond_every_screen(window)? + BEYOND;
    let hwnd = window.hwnd()?.0.cast();
    let (width, height) = size.unwrap_or_default();
    let same = if size.is_some() { 0 } else { SWP_NOSIZE };
    let keep = same | SWP_NOZORDER | SWP_NOACTIVATE;
    let first = std::ptr::null_mut();
    // SAFETY: only asks and moves. Of a window that has just closed, Windows says so.
    Ok(unsafe {
        SetWindowPos(hwnd, first, x, 0, width, height, keep) != 0
            && MonitorFromWindow(hwnd, MONITOR_DEFAULTTONULL).is_null()
    })
}

/// Keeps the window that draws the TV video where nobody sees it, and drawing: a TV may have been plugged
/// in where it stands, or every window put away at once.
pub fn mind_filming(app: &AppHandle) -> tauri::Result<()> {
    let Some(window) = app.get_webview_window(FILM) else {
        return Ok(());
    };
    if window.is_minimized()? {
        // SAFETY: only shows it, where it was. Of a window that has just closed, Windows says so.
        unsafe { ShowWindow(window.hwnd()?.0.cast(), SW_SHOWNOACTIVATE) };
    }
    if window.outer_position()?.x != beyond_every_screen(&window)? + BEYOND {
        place_out_of_sight(&window, None)?;
    }
    Ok(())
}

/// Leaves the window out when someone goes through their windows with Alt and Tab.
fn unlisted(window: &WebviewWindow) -> tauri::Result<()> {
    let hwnd = window.hwnd()?.0.cast();
    // SAFETY: the window was made just now, and is still open.
    unsafe {
        let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let style = (style | WS_EX_TOOLWINDOW as isize) & !(WS_EX_APPWINDOW as isize);
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style);
    }
    Ok(())
}

// ---- Closing ----------------------------------------------------------------------------------------

/// How long the page gets for its last save. A box of 2,000 prints takes a fifth of a second.
const PATIENCE: Duration = Duration::from_secs(5);
static CLOSING: AtomicBool = AtomicBool::new(false);
/// Goes up with every closing, and when the window comes back. A closing that has waited long enough then
/// sees whether it is still the one that counts.
static CLOSINGS: AtomicU32 = AtomicU32::new(0);

/// When the page was asked whether to close, until it says something.
static ASKED: Mutex<Option<Instant>> = Mutex::new(None);
/// Some people press everything twice. Two presses this near each other are one.
const ONE_PRESS: Duration = Duration::from_secs(1);

pub fn on_event(window: &Window, event: &WindowEvent) {
    if window.label() != MAIN {
        // Whoever asks all of the app's windows to close, as Windows does, means the one they see. The one
        // that draws goes when the video is done or stopped.
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
        }
        return;
    }
    if matches!(event, WindowEvent::Destroyed) {
        // Left open, it would keep the app going with nothing on screen.
        if let Some(film) = window.app_handle().get_webview_window(FILM) {
            let _ = film.destroy();
        }
        return;
    }
    let Some(page) = window.app_handle().get_webview_window(window.label()) else {
        return;
    };
    match event {
        WindowEvent::DragDrop(drag) => crate::adding::on_drag(&page, drag),
        WindowEvent::CloseRequested { api, .. } => close(&page, api),
        _ => {}
    }
}

/// The window's X. While a video is being made or a keepsake saved it only asks, once.
fn close(page: &WebviewWindow, api: &CloseRequestApi) {
    if CLOSING.load(Ordering::Relaxed) {
        return;
    }
    let making = page.state::<Filming>().going() || page.state::<Saving>().filling();
    if (making && ask_first(page)) || close_now(page) {
        api.prevent_close();
    }
}

/// Has the page ask whether to close all the same. Pressed again while it asks, the page closes the window
/// itself (`saving.ts`). False when the window is to close now: the page can't be asked, or doesn't answer.
fn ask_first(page: &WebviewWindow) -> bool {
    let before = *lock(&ASKED);
    if let Some(when) = before {
        return when.elapsed() < ONE_PRESS;
    }
    *lock(&ASKED) = Some(Instant::now());
    let own = page.clone();
    let asked = page.eval_with_callback(
        "window.__recherishAskClose?.() ?? false",
        move |will_ask: String| {
            *lock(&ASKED) = None;
            // It has nothing to ask about any more, or isn't all there.
            if will_ask != "true" && !close_now(&own) {
                let _ = own.destroy();
            }
        },
    );
    if asked.is_err() {
        *lock(&ASKED) = None;
        return false;
    }
    // Closed from the taskbar it may be put away, and nobody would see what it asks.
    if !out_of_sight() && page.is_minimized().unwrap_or(false) {
        in_front(page);
    }
    true
}

fn in_front(page: &WebviewWindow) {
    let _ = page.unminimize();
    let _ = page.set_focus();
}

/// Closes the window at once to look at, and for real when the last change is on the disk. False when the
/// page can't be told.
fn close_now(page: &WebviewWindow) -> bool {
    if CLOSING.swap(true, Ordering::Relaxed) {
        return true;
    }
    if page.eval("window.__recherishClosing?.()").is_err() {
        return false;
    }
    let _ = page.hide();
    let this = CLOSINGS.fetch_add(1, Ordering::Relaxed) + 1;
    let page = page.clone();
    std::thread::spawn(move || {
        std::thread::sleep(PATIENCE);
        if CLOSINGS.load(Ordering::Relaxed) == this {
            let _ = page.destroy();
        }
    });
    true
}

/// The page couldn't save the last change, and has to ask. The window is back when this is answered, and the
/// closing that was going on is over.
#[tauri::command]
#[allow(clippy::needless_pass_by_value)] // Tauri hands it over.
pub fn stay_open(window: WebviewWindow) -> tauri::Result<()> {
    CLOSINGS.fetch_add(1, Ordering::Relaxed);
    CLOSING.store(false, Ordering::Relaxed);
    if out_of_sight() {
        return show_out_of_sight(&window, None);
    }
    window.show()?;
    in_front(&window);
    Ok(())
}

/// The page has asked about what isn't finished, and they want to close all the same.
#[tauri::command]
#[allow(clippy::needless_pass_by_value)] // Tauri hands it over.
pub fn close_anyway(window: WebviewWindow) {
    if !close_now(&window) {
        let _ = window.destroy();
    }
}

/// The page has saved its last change.
#[tauri::command]
#[allow(clippy::needless_pass_by_value)] // Tauri hands it over.
pub fn all_saved(window: WebviewWindow) {
    if CLOSING.load(Ordering::Relaxed) {
        let _ = window.destroy();
    }
}
