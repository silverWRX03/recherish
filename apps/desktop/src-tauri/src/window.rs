//! The one window.

use tauri::{AppHandle, WebviewWindow, WebviewWindowBuilder, Wry};
use windows_sys::Win32::Graphics::Gdi::{MONITOR_DEFAULTTONULL, MonitorFromWindow};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    SW_SHOWNOACTIVATE, SWP_NOACTIVATE, SWP_NOSIZE, SWP_NOZORDER, SetWindowPos, ShowWindow,
};

pub const MAIN: &str = "main";

/// Set by the desktop tests: the window opens beyond the edge of every screen, so nobody sees it, and
/// leaves the keyboard to whoever is using the PC.
///
/// Its value is the port the tests drive the page through. We hand that to Edge ourselves: the setting
/// Edge itself reads for it (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`) does nothing on GitHub's machines.
const OUT_OF_SIGHT: &str = "RECHERISH_TEST_WINDOW";
/// The same for the few tests that need an ordinary window in sight, on machines nobody sits at.
const IN_SIGHT: &str = "RECHERISH_TEST_WINDOW_IN_SIGHT";
/// Where Edge keeps its own things during a test, passed on for the same reason.
const EDGE_KEEPS: &str = "WEBVIEW2_USER_DATA_FOLDER";

/// What Tauri always tells Edge. Telling it anything more replaces these, so they are said again.
const AS_ALWAYS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";
/// Edge stops drawing a window nobody can see. The tests need it to go on.
const DRAW_ANYWAY: &str = "--disable-features=CalculateNativeWinOcclusion,msWebOOUI,msPdfOOUI,msSmartScreenProtection \
     --disable-backgrounding-occluded-windows --disable-renderer-backgrounding";

/// Watch asks for the whole screen, and Tauri would give it the nearest one. A test has to do without:
/// the story then plays in the window, as it does whenever the screen isn't given.
const NO_WHOLE_SCREEN: &str =
    "Element.prototype.requestFullscreen = () => Promise.reject(new Error('out of sight'));";

/// A test nobody may see, which leaves alone the Recherish someone may have open.
pub fn out_of_sight() -> bool {
    std::env::var_os(OUT_OF_SIGHT).is_some()
}

/// What to tell Edge so that a test can drive the page.
fn driven(ways: &str, port: &str) -> Option<String> {
    let port = std::env::var(port).ok()?.parse::<u16>().unwrap_or(0);
    Some(format!("{ways} --remote-debugging-port={port}"))
}

pub fn open(app: &AppHandle) -> tauri::Result<()> {
    let Some(config) = app.config().app.windows.iter().find(|w| w.label == MAIN) else {
        return Err(tauri::Error::WindowNotFound);
    };
    let mut config = config.clone();
    if !out_of_sight() {
        config.additional_browser_args = driven(AS_ALWAYS, IN_SIGHT);
        let mut window = WebviewWindowBuilder::from_config(app, &config)?;
        if config.additional_browser_args.is_some() {
            window = kept_apart(window);
        }
        window.build()?;
        return Ok(());
    }

    config.maximized = false;
    config.center = false;
    config.visible = false;
    config.focus = false;
    config.skip_taskbar = true;
    (config.width, config.height) = (1440.0, 900.0);
    config.additional_browser_args = driven(DRAW_ANYWAY, OUT_OF_SIGHT);
    let window = WebviewWindowBuilder::from_config(app, &config)?;
    let window = kept_apart(window)
        .initialization_script(NO_WHOLE_SCREEN)
        .build()?;
    show_out_of_sight(&window)
}

type Builder<'a> = WebviewWindowBuilder<'a, Wry, AppHandle>;

/// A test's window keeps its own things in the test's own folder.
fn kept_apart(window: Builder<'_>) -> Builder<'_> {
    match std::env::var_os(EDGE_KEEPS) {
        Some(folder) => window.data_directory(folder.into()),
        None => window,
    }
}

/// Shows the window to the right of every screen there is, or not at all. It is moved while still
/// hidden, and by Windows itself: Tauri lets Windows choose when a place is on no screen.
fn show_out_of_sight(window: &WebviewWindow) -> tauri::Result<()> {
    let edge = window
        .available_monitors()?
        .iter()
        .map(|m| m.position().x.saturating_add_unsigned(m.size().width))
        .max()
        .unwrap_or(0);
    let hwnd = window.hwnd()?.0.cast();
    let keep = SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE;
    // SAFETY: the window was made just now, on this thread, and is still open.
    let shown = unsafe {
        SetWindowPos(hwnd, std::ptr::null_mut(), edge + 400, 0, 0, 0, keep) != 0
            && MonitorFromWindow(hwnd, MONITOR_DEFAULTTONULL).is_null()
            && {
                ShowWindow(hwnd, SW_SHOWNOACTIVATE);
                true
            }
    };
    if shown {
        Ok(())
    } else {
        Err(std::io::Error::other("a test window must stay out of sight").into())
    }
}
