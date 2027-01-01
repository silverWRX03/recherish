//! What Edge is told so that it keeps to itself. Edge (WebView2) is the part of Windows that shows our windows. Left to
//! itself it asks Microsoft for its settings whenever a window opens and for new parts a minute later, and what was in
//! memory when it breaks down goes there too. Nothing of ours needs the internet, so none of that happens here: who it
//! called before and what is left is in `docs/measurements/sends-nothing.md`, and `sends-nothing.spec.ts` watches it.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::channel;
use std::thread::sleep;
use std::time::{Duration, Instant};

use tauri::{AppHandle, WebviewWindow, WebviewWindowBuilder, Wry};
use webview2_com::Microsoft::Web::WebView2::Win32::{
    CreateCoreWebView2EnvironmentWithOptions, ICoreWebView2Environment,
    ICoreWebView2EnvironmentOptions, ICoreWebView2Settings8,
};
use webview2_com::{
    CoreWebView2EnvironmentOptions, CreateCoreWebView2EnvironmentCompletedHandler, wait_with_pump,
};
use windows_core::{HSTRING, Interface, PCWSTR};
use windows_sys::Win32::Globalization::{
    GetUserDefaultUILanguage, LCIDToLocaleName, LOCALE_ALLOW_NEUTRAL_NAMES,
};
use windows_sys::Win32::System::Com::{COINIT_APARTMENTTHREADED, CoInitializeEx};

use crate::diary;
use crate::window::testing;

/// Said to the Edge of every window of ours. Microsoft doesn't promise to keep any of these words, so there are two
/// that stop what Edge is known to do, and a wall behind them for whatever it takes up later:
/// - It doesn't ask for its settings and what to try out (config.edge.skype.com).
/// - It doesn't ask for new parts of itself, and fetches none (edge.microsoft.com). Windows still keeps Edge up to
///   date, by a program of its own: this is only about lists and extras, for websites we never show.
/// - It doesn't ask the network for a proxy, nor use one: that would look names up behind the wall.
/// - There is no other PC, whatever its name or number. Our own page and `npm run dev` are on this one.
///
/// None of it changes a picture, so `window::how_it_draws` leaves it out: a video that was begun is gone on with.
const SENDS_NOTHING: &str = "--disable-background-networking \
     --disable-component-update \
     --no-proxy-server \
     --host-resolver-rules=\"MAP * ~NOTFOUND , EXCLUDE *.localhost , EXCLUDE localhost , EXCLUDE 127.0.0.1\"";

/// A laptop often has two graphics cards: a weak one in its processor and a strong one beside it. Left to itself Edge
/// draws with the one Windows names first, which can be the weak one, and then a story may stand still on its way from
/// photo to photo. This is Edge's own word for the stronger of the two. With a single card it changes nothing
/// (`docs/measurements/two-cards.md`).
const STRONGER_CARD: &str = "--force_high_performance_gpu";

/// The folder in which Edge writes down, for a test, all that each of our windows wants of the internet.
const NOTES: &str = "RECHERISH_TEST_NET";
/// Set by a test that wants to see what Edge does if nobody tells it any of this.
const LET_THROUGH: &str = "RECHERISH_TEST_LET_THROUGH";

/// All that the Edge of the window called `label` is told: the `ways` it is to draw in, with which card, and to keep to
/// itself.
fn told(ways: &str, label: &str) -> String {
    static WINDOWS: AtomicU32 = AtomicU32::new(0);
    let mut told = format!("{ways} {STRONGER_CARD}");
    if !let_through() {
        told += " ";
        told += SENDS_NOTHING;
    }
    if let Some(folder) = std::env::var_os(NOTES).filter(|_| testing()) {
        let (app, n) = (std::process::id(), WINDOWS.fetch_add(1, Ordering::Relaxed));
        let notes = PathBuf::from(folder).join(format!("{label}-{app}-{n}.json"));
        let notes = notes.display();
        told += &format!(" --log-net-log=\"{notes}\" --net-log-capture-mode=IncludeSensitive");
    }
    told
}

fn let_through() -> bool {
    testing() && std::env::var_os(LET_THROUGH).is_some()
}

/// Has the window called `label` shown by an Edge that is told all this, and keeps its things in `keeps`. Only on the
/// thread that has the windows.
pub fn shown_by_edge<'a>(
    window: WebviewWindowBuilder<'a, Wry, AppHandle>,
    label: &str,
    ways: &str,
    keeps: PathBuf,
) -> WebviewWindowBuilder<'a, Wry, AppHandle> {
    let told = told(ways, label);
    let edge = start(&told, &keeps);
    let window = window.additional_browser_args(&told).data_directory(keeps);
    match edge {
        Ok(edge) => window.with_environment(edge),
        // Tauri tries once more, and says what is wrong in a way the app knows (`starting.rs`).
        Err(err) => {
            eprintln!("Edge can't be started our way: {err:?}");
            diary::note("Edge can't be started our way", []);
            window
        }
    }
}

/// How Windows says that an Edge with the same folder is there, and was told something else.
const TOLD_OTHERWISE: &str = "0x8007139F";
/// So long the one before may take to end.
const ENDS_WITHIN: Duration = Duration::from_secs(20);

/// Opens a window whose Edge keeps its things in `keeps`. Edge ends a moment after the app, on a busy PC much later. If
/// it was told something else, as it is by another version, a new one can't start until it has gone: that is waited for.
pub fn once_it_lets(
    keeps: &Path,
    open: impl Fn() -> tauri::Result<WebviewWindow>,
) -> tauri::Result<WebviewWindow> {
    let until = Instant::now() + ENDS_WITHIN;
    // Edge has this for as long as it runs, and takes it away at its end.
    let runs = keeps.join("EBWebView").join("lockfile");
    loop {
        match open() {
            Err(err) if err.to_string().contains(TOLD_OTHERWISE) && Instant::now() < until => {
                // Not by opening it again and again: each time a window would flash.
                sleep(Duration::from_millis(200));
                while runs.exists() && Instant::now() < until {
                    sleep(Duration::from_millis(100));
                }
            }
            opened => return opened,
        }
    }
}

/// As Tauri starts it, but for one thing it has no word for: what was in memory when Edge breaks down stays on this PC.
/// It can hold a name, or words they have just written.
fn start(told: &str, keeps: &Path) -> webview2_com::Result<ICoreWebView2Environment> {
    // Tauri makes it as well, but only afterwards.
    std::fs::create_dir_all(keeps).map_err(|err| webview2_com::Error::WindowsError(err.into()))?;
    let options = CoreWebView2EnvironmentOptions::default();
    // SAFETY: nobody else has it yet.
    unsafe {
        options.set_additional_browser_arguments(told.to_owned());
        options.set_language(language());
        options.set_is_custom_crash_reporting_enabled(!let_through());
    }
    let options = ICoreWebView2EnvironmentOptions::from(options);
    let (tell, started) = channel();
    let ready =
        CreateCoreWebView2EnvironmentCompletedHandler::create(Box::new(move |how, edge| {
            let _ = tell.send(how.map(|()| edge));
            Ok(())
        }));
    // SAFETY: on the window's own thread, and all of it is there until this returns. For the first window nobody has
    // said yet how this thread works with parts of Windows. Tauri says the same a moment later; twice does no harm.
    unsafe {
        CoInitializeEx(std::ptr::null(), COINIT_APARTMENTTHREADED as u32);
        CreateCoreWebView2EnvironmentWithOptions(
            PCWSTR::null(),
            &HSTRING::from(keeps),
            &options,
            &ready,
        )
    }
    .map_err(webview2_com::Error::WindowsError)?;
    let edge = wait_with_pump(started)?.map_err(webview2_com::Error::WindowsError)?;
    edge.ok_or(webview2_com::Error::TaskCanceled)
}

/// Edge isn't to ask Microsoft whether our page is a safe one. The words in `window.rs` say so as well
/// (`msSmartScreenProtection`), but this is the setting Microsoft stands by.
pub fn asks_nobody(window: &WebviewWindow) -> tauri::Result<()> {
    window.with_webview(|page| {
        // SAFETY: on the window's own thread, with what Tauri has open there.
        let told = unsafe {
            let settings = page
                .controller()
                .CoreWebView2()
                .and_then(|page| page.Settings());
            settings
                .and_then(|all| all.cast::<ICoreWebView2Settings8>())
                .and_then(|all| all.SetIsReputationCheckingRequired(let_through()))
        };
        if let Err(err) = told {
            eprintln!("Edge may ask about our page: {err}");
        }
    })
}

/// The language Windows speaks, as in `de-DE`.
fn language() -> String {
    let mut name = [0; 85];
    // SAFETY: it writes no more than there is room for.
    let length = unsafe {
        let language = u32::from(GetUserDefaultUILanguage());
        LCIDToLocaleName(language, name.as_mut_ptr(), 85, LOCALE_ALLOW_NEUTRAL_NAMES)
    };
    // The nought at its end counts too.
    let length = usize::try_from(length).unwrap_or(0).saturating_sub(1);
    String::from_utf16_lossy(&name[..length])
}
