//! Watch fills a whole screen with the window itself. A page's own way of doing that ends at a tap on Esc
//! before the page hears of it, and can't go over to another screen.
//!
//! When the keepsake keeps playing the window goes to the TV, the PC stays awake, and if the cable is
//! pulled or put back in the window goes where the story can be seen. Afterwards it is exactly where it
//! was, and how it was.

use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError, mpsc};
use std::time::Duration;

use tauri::webview::{PageLoadEvent, PageLoadPayload};
use tauri::{Manager, Webview, WebviewWindow};
use windows_sys::Win32::Foundation::{HWND, RECT};
use windows_sys::Win32::System::Power::{
    ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED, SetThreadExecutionState,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetWindowPlacement, GetWindowRect, SW_SHOWMAXIMIZED, SW_SHOWNORMAL, SWP_NOACTIVATE,
    SWP_NOZORDER, SetWindowPlacement, SetWindowPos, WINDOWPLACEMENT,
};

use crate::window::{self, MAIN, out_of_sight};

// ---- Which screen ---------------------------------------------------------------------------------

/// A screen, or a window: where its corner is, counted from the main screen's, and its size.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Place {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

/// Windows counts every place from the corner of its main screen, so that one begins at nothing.
fn is_main(screen: &Place) -> bool {
    (screen.x, screen.y) == (0, 0)
}

/// The TV: the one other screen, beside the PC's own. With one screen there is none, or it shows the
/// same as the PC does; with three nobody can tell which is meant.
fn tv(screens: &[Place]) -> Option<Place> {
    match screens {
        [a, b] if is_main(a) != is_main(b) => Some(if is_main(a) { *b } else { *a }),
        _ => None,
    }
}

/// Keeps an eye on the screens while a keepsake keeps playing.
struct Evening {
    number: u32,
    screens: Vec<Place>,
    /// Looks still to come in which the window is put in its place whatever happened.
    unsettled: u8,
}

/// Windows goes on moving windows about for a moment after a screen has come or gone.
const UNTIL_SETTLED: u8 = 3;

impl Evening {
    fn new(number: u32, screens: Vec<Place>) -> Self {
        Self {
            number,
            screens,
            unsettled: 0,
        }
    }

    /// Whether the window has to be put in its place: only after the screens have changed. A window that
    /// somebody has moved to another screen by hand stays there.
    fn look(&mut self, screens: Vec<Place>) -> bool {
        if screens != self.screens {
            self.screens = screens;
            self.unsettled = UNTIL_SETTLED;
        }
        let put = self.unsettled > 0;
        self.unsettled = self.unsettled.saturating_sub(1);
        put
    }
}

// ---- Filling it, and giving it back -----------------------------------------------------------------

/// How the window was before it filled a screen.
#[derive(Clone, Copy)]
struct Before {
    placement: WINDOWPLACEMENT,
    place: Place,
}

struct Showing {
    before: Before,
    /// While the keepsake keeps playing.
    evening: Option<Evening>,
}

static SHOWING: Mutex<Option<Showing>> = Mutex::new(None);
static EVENINGS: AtomicU32 = AtomicU32::new(0);
const LOOK_EVERY: Duration = Duration::from_secs(2);

fn showing() -> MutexGuard<'static, Option<Showing>> {
    SHOWING.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Does something with the window where windows are handled, and gives what came of it.
fn on_main<T: Send + 'static>(
    window: &WebviewWindow,
    work: impl FnOnce(&WebviewWindow) -> T + Send + 'static,
) -> Option<T> {
    let (tell, told) = mpsc::channel();
    let own = window.clone();
    let asked = window.run_on_main_thread(move || {
        let _ = tell.send(work(&own));
    });
    asked.ok().and_then(|()| told.recv().ok())
}

/// The story fills the screen the window is on. When it keeps playing, it fills the TV if there is one.
/// If it can't, it plays in the window.
#[tauri::command(async)]
#[allow(clippy::needless_pass_by_value)] // Tauri hands it over.
pub fn fill_screen(window: WebviewWindow, keep: bool) {
    let number = on_main(&window, move |w| fill(w, keep).unwrap_or(None)).flatten();
    if let Some(number) = number {
        std::thread::spawn(move || {
            loop {
                std::thread::sleep(LOOK_EVERY);
                // Until it is stopped, or the window is gone.
                if on_main(&window, move |w| look_again(w, number)) != Some(true) {
                    return;
                }
            }
        });
    }
}

#[tauri::command(async)]
#[allow(clippy::needless_pass_by_value)] // Tauri hands it over.
pub fn give_screen_back(window: WebviewWindow) {
    on_main(&window, |w| give_back(w).ok());
}

/// Fills the screen, unless it does already. Gives the evening's number when one begins.
fn fill(window: &WebviewWindow, keep: bool) -> tauri::Result<Option<u32>> {
    let hwnd = window.hwnd()?.0.cast();
    let first = showing().is_none();
    if first {
        let before = Before {
            placement: placement(hwnd),
            place: place(hwnd),
        };
        *showing() = Some(Showing {
            before,
            evening: None,
        });
        // A test's window stays as it is: it would come into sight.
        if !out_of_sight() {
            window.set_fullscreen(true)?;
        }
    }
    if !keep {
        return Ok(None);
    }
    let screens = screens(window)?;
    if let Some(showing) = showing().as_mut() {
        if showing.evening.is_some() {
            return Ok(None);
        }
        let number = EVENINGS.fetch_add(1, Ordering::Relaxed);
        showing.evening = Some(Evening::new(number, screens.clone()));
        if let Some(tv) = tv(&screens) {
            put(hwnd, tv);
        }
        return Ok(Some(number));
    }
    Ok(None)
}

/// Whether that evening is still going on. If a screen has come or gone, the window is put in its place.
fn look_again(window: &WebviewWindow, number: u32) -> bool {
    let now = screens(window).unwrap_or_default();
    let put_it = match showing().as_mut().and_then(|s| s.evening.as_mut()) {
        Some(evening) if evening.number == number => evening.look(now.clone()),
        _ => return false,
    };
    if put_it {
        let _ = put_in_place(window, &now);
    }
    true
}

/// On the TV when there is one, or all over whatever screen Windows has moved the window to.
fn put_in_place(window: &WebviewWindow, screens: &[Place]) -> tauri::Result<()> {
    // Windows puts away the windows of a screen that is gone.
    if window.is_minimized()? {
        window.unminimize()?;
    }
    let here = window.current_monitor()?.as_ref().map(place_of);
    if let Some(screen) = tv(screens).or(here) {
        put(window.hwnd()?.0.cast(), screen);
    }
    Ok(())
}

fn give_back(window: &WebviewWindow) -> tauri::Result<()> {
    let Some(Showing { before, .. }) = showing().take() else {
        return Ok(());
    };
    let hwnd = window.hwnd()?.0.cast();
    if out_of_sight() {
        put(hwnd, before.place);
        return Ok(());
    }
    window.set_fullscreen(false)?;
    put_back(hwnd, &before);
    Ok(())
}

/// The page is loaded again, or another one: whatever filled the screen is gone.
pub fn on_page_load(page: &Webview, load: &PageLoadPayload<'_>) {
    if page.label() == MAIN
        && load.event() == PageLoadEvent::Started
        && let Some(window) = page.app_handle().get_webview_window(MAIN)
    {
        let _ = give_back(&window);
        keep_awake(false);
    }
}

// ---- Windows' own words -----------------------------------------------------------------------------

fn place_of(screen: &tauri::Monitor) -> Place {
    let (at, size) = (screen.position(), screen.size());
    Place {
        x: at.x,
        y: at.y,
        width: i32::try_from(size.width).unwrap_or(i32::MAX),
        height: i32::try_from(size.height).unwrap_or(i32::MAX),
    }
}

/// Every screen there is. A test that nobody may see has a TV of its own, further out of sight.
fn screens(window: &WebviewWindow) -> tauri::Result<Vec<Place>> {
    if out_of_sight() {
        let far = Place {
            x: window::beyond_every_screen(window)? + 3000,
            y: 0,
            width: 1280,
            height: 720,
        };
        let main = Place {
            x: 0,
            y: 0,
            width: 1440,
            height: 900,
        };
        return Ok(vec![main, far]);
    }
    Ok(window.available_monitors()?.iter().map(place_of).collect())
}

fn place(hwnd: HWND) -> Place {
    let mut r = RECT::default();
    // SAFETY: the window is open, and `r` is there to be written to.
    unsafe { GetWindowRect(hwnd, &raw mut r) };
    Place {
        x: r.left,
        y: r.top,
        width: r.right - r.left,
        height: r.bottom - r.top,
    }
}

/// Puts the window exactly there. Said again if it isn't: on the way to a screen with dots of another
/// size, the window is made larger or smaller to match.
fn put(hwnd: HWND, to: Place) {
    for _ in 0..3 {
        if place(hwnd) == to {
            return;
        }
        let keep = SWP_NOZORDER | SWP_NOACTIVATE;
        // SAFETY: the window is open, and this is its own thread.
        unsafe {
            SetWindowPos(
                hwnd,
                std::ptr::null_mut(),
                to.x,
                to.y,
                to.width,
                to.height,
                keep,
            )
        };
    }
}

fn placement(hwnd: HWND) -> WINDOWPLACEMENT {
    let mut now = WINDOWPLACEMENT {
        length: u32::try_from(size_of::<WINDOWPLACEMENT>()).unwrap_or(0),
        ..WINDOWPLACEMENT::default()
    };
    // SAFETY: the window is open, and `now` says how large it is.
    unsafe { GetWindowPlacement(hwnd, &raw mut now) };
    now
}

/// The window is exactly where and how it was. Tauri has put it back already, but one that comes over
/// from the TV may have been made larger or smaller on the way, or opened out on the TV instead.
fn put_back(hwnd: HWND, before: &Before) {
    for placement in still_to_say(before, place(hwnd)) {
        // SAFETY: the window is open, this is its own thread, and Windows gave us this placement itself.
        unsafe { SetWindowPlacement(hwnd, &raw const placement) };
    }
}

/// What Windows still has to be told before a window that is `now` there is as it was `before`: nothing
/// when it is, and otherwise first where it stands when it doesn't fill the screen. That is said twice:
/// coming from a screen with dots of another size, the first time it only gets to the right screen. A
/// window that filled its screen is then opened out again, on the screen it now stands on.
fn still_to_say(before: &Before, now: Place) -> Vec<WINDOWPLACEMENT> {
    if now == before.place {
        return Vec::new();
    }
    let show = |how: i32| u32::try_from(how).unwrap_or(0);
    let standing = WINDOWPLACEMENT {
        showCmd: show(SW_SHOWNORMAL),
        ..before.placement
    };
    let mut say = vec![standing, standing];
    if before.placement.showCmd == show(SW_SHOWMAXIMIZED) {
        say.push(before.placement);
    }
    say
}

// ---- Awake --------------------------------------------------------------------------------------------

/// While a story plays nobody touches the PC: it mustn't go to sleep, nor its screen go dark. Gives
/// whether it was being kept awake already.
#[tauri::command(async)]
#[allow(clippy::needless_pass_by_value)] // Tauri hands it over.
pub fn stay_awake(window: WebviewWindow, on: bool) -> bool {
    // Windows remembers who asked by thread, and forgets when that thread ends: this one stays.
    on_main(&window, move |_| keep_awake(on)).unwrap_or(false)
}

/// Whether the page has asked for it, and not to let it rest again.
static AWAKE: AtomicBool = AtomicBool::new(false);

/// Whether somebody watches a story just now. While it is held, nobody does.
pub fn is_playing() -> bool {
    AWAKE.load(Ordering::Relaxed)
}

fn keep_awake(on: bool) -> bool {
    AWAKE.store(on, Ordering::Relaxed);
    let ask = if on {
        ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED
    } else {
        ES_CONTINUOUS
    };
    // SAFETY: it only takes flags.
    let was = unsafe { SetThreadExecutionState(ask) };
    was & ES_DISPLAY_REQUIRED != 0
}

#[cfg(test)]
mod tests {
    use super::*;

    const LAPTOP: Place = Place {
        x: 0,
        y: 0,
        width: 1920,
        height: 1200,
    };
    const TV: Place = Place {
        x: 1920,
        y: -300,
        width: 3840,
        height: 2160,
    };
    const PROJECTOR: Place = Place {
        x: -1280,
        y: 0,
        width: 1280,
        height: 720,
    };

    #[test]
    fn the_tv_is_the_one_other_screen() {
        assert_eq!(tv(&[LAPTOP, TV]), Some(TV));
        // In whatever order Windows names them, and on whatever side it stands.
        assert_eq!(tv(&[TV, LAPTOP]), Some(TV));
        assert_eq!(tv(&[PROJECTOR, LAPTOP]), Some(PROJECTOR));
    }

    #[test]
    fn without_exactly_one_other_screen_it_stays_where_it_is() {
        assert_eq!(tv(&[]), None);
        assert_eq!(tv(&[LAPTOP]), None);
        assert_eq!(tv(&[LAPTOP, TV, PROJECTOR]), None);
        // Two screens that show the same are one place.
        assert_eq!(tv(&[LAPTOP, LAPTOP]), None);
    }

    #[test]
    fn the_window_is_only_put_in_its_place_after_the_screens_have_changed() {
        let mut evening = Evening::new(0, vec![LAPTOP, TV]);
        assert!(!evening.look(vec![LAPTOP, TV]));
        // The cable is pulled out. Windows takes a moment to have moved everything.
        for _ in 0..UNTIL_SETTLED {
            assert!(evening.look(vec![LAPTOP]));
        }
        assert!(!evening.look(vec![LAPTOP]));
        // And put back in.
        assert!(evening.look(vec![LAPTOP, TV]));
        assert_eq!(tv(&evening.screens), Some(TV));
        for _ in 1..UNTIL_SETTLED {
            assert!(evening.look(vec![LAPTOP, TV]));
        }
        assert!(!evening.look(vec![LAPTOP, TV]));
    }

    #[test]
    fn afterwards_the_window_is_where_and_how_it_was() {
        let standing = Place {
            x: 300,
            y: 200,
            width: 1300,
            height: 800,
        };
        let was = |how: i32, place: Place| Before {
            placement: WINDOWPLACEMENT {
                showCmd: u32::try_from(how).unwrap(),
                rcNormalPosition: RECT {
                    left: 300,
                    top: 200,
                    right: 1600,
                    bottom: 1000,
                },
                ..WINDOWPLACEMENT::default()
            },
            place,
        };
        let said = |before: &Before, now: Place| -> Vec<(i32, i32, i32)> {
            still_to_say(before, now)
                .iter()
                .map(|p| {
                    let r = p.rcNormalPosition;
                    (i32::try_from(p.showCmd).unwrap(), r.left, r.right)
                })
                .collect()
        };
        // It is there already: nothing is touched, so nothing flickers.
        assert!(said(&was(SW_SHOWNORMAL, standing), standing).is_empty());
        assert!(said(&was(SW_SHOWMAXIMIZED, LAPTOP), LAPTOP).is_empty());
        // Made larger on its way from the TV.
        let larger = Place {
            width: 2600,
            height: 1600,
            ..standing
        };
        let there = (SW_SHOWNORMAL, 300, 1600);
        assert_eq!(said(&was(SW_SHOWNORMAL, standing), larger), [there, there]);
        // It filled the laptop's screen, and has opened out on the TV instead: over there first, and
        // only then opened out.
        let opened = (SW_SHOWMAXIMIZED, 300, 1600);
        assert_eq!(
            said(&was(SW_SHOWMAXIMIZED, LAPTOP), TV),
            [there, there, opened]
        );
    }

    #[test]
    fn windows_is_asked_to_stay_awake_and_then_let_rest() {
        assert!(!keep_awake(true));
        assert!(is_playing());
        assert!(keep_awake(true));
        assert!(keep_awake(false));
        assert!(!is_playing());
        assert!(!keep_awake(false));
    }
}
