//! Shutting the PC down before bed, out of habit, while a video isn't finished: Windows says so on its own screen,
//! and waits for an answer. They can always shut down all the same, and what was made is kept.

use std::sync::atomic::{AtomicBool, Ordering::Relaxed};

use tauri::{AppHandle, Manager, WebviewWindow};
use windows_core::PCWSTR;
use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::System::Shutdown::{ShutdownBlockReasonCreate, ShutdownBlockReasonDestroy};
use windows_sys::Win32::UI::Shell::{DefSubclassProc, SetWindowSubclass};
use windows_sys::Win32::UI::WindowsAndMessaging::{ENDSESSION_CRITICAL, WM_QUERYENDSESSION};

use crate::window::MAIN;

/// Something is being written that isn't whole yet.
static WRITING: AtomicBool = AtomicBool::new(false);

/// While this is kept, Windows asks before it shuts down, and gives the reason in these words. Only one is ever
/// kept: one keepsake is saved at a time.
pub struct NotYet<'a>(&'a AppHandle);

impl<'a> NotYet<'a> {
    pub fn begin(app: &'a AppHandle, words: PCWSTR) -> Self {
        WRITING.store(true, Relaxed);
        let words = words.0 as usize;
        on_its_thread(app, move |window| {
            // SAFETY: on the window's own thread, and the words are there for as long as the app is.
            unsafe { ShutdownBlockReasonCreate(window, words as *const u16) };
        });
        Self(app)
    }
}

impl Drop for NotYet<'_> {
    fn drop(&mut self) {
        WRITING.store(false, Relaxed);
        on_its_thread(self.0, |window| {
            // SAFETY: on the window's own thread. Without a reason there, it does nothing.
            unsafe { ShutdownBlockReasonDestroy(window) };
        });
    }
}

/// Windows takes a reason only from the thread the window belongs to.
fn on_its_thread(app: &AppHandle, what: impl FnOnce(HWND) + Send + 'static) {
    let own = app.clone();
    let _ = app.run_on_main_thread(move || {
        let window = own.get_webview_window(MAIN);
        if let Some(Ok(window)) = window.map(|w| w.hwnd()) {
            what(window.0.cast());
        }
    });
}

/// Has the window answer when Windows asks whether it may shut down. Called once, on the window's own thread.
pub fn answer_for(window: &WebviewWindow) -> tauri::Result<()> {
    // SAFETY: the window was made just now, on this thread, and `answer` is there for as long as the app is.
    unsafe { SetWindowSubclass(window.hwnd()?.0.cast(), Some(answer), 1, 0) };
    Ok(())
}

/// # Safety
/// Only Windows calls it, for a message to the window.
unsafe extern "system" fn answer(
    window: HWND,
    message: u32,
    wide: WPARAM,
    long: LPARAM,
    _: usize,
    _: usize,
) -> LRESULT {
    if message == WM_QUERYENDSESSION && !may_shut_down(WRITING.load(Relaxed), long) {
        return 0;
    }
    // SAFETY: handed on just as it came.
    unsafe { DefSubclassProc(window, message, wide, long) }
}

/// What to say when Windows asks. `how` is what comes with the question: when it is critical, nobody is asked
/// anything any more.
fn may_shut_down(writing: bool, how: LPARAM) -> bool {
    !writing || how & ENDSESSION_CRITICAL as LPARAM != 0
}

#[cfg(test)]
mod tests {
    use windows_sys::Win32::UI::WindowsAndMessaging::{ENDSESSION_CLOSEAPP, ENDSESSION_LOGOFF};

    use super::*;

    #[test]
    fn only_what_isnt_finished_is_a_reason_to_wait() {
        for how in [0, ENDSESSION_LOGOFF, ENDSESSION_CLOSEAPP] {
            assert!(may_shut_down(false, how as LPARAM));
            assert!(!may_shut_down(true, how as LPARAM));
        }
    }

    #[test]
    fn when_it_is_critical_nothing_is_in_the_way() {
        for how in [ENDSESSION_CRITICAL, ENDSESSION_CRITICAL | ENDSESSION_LOGOFF] {
            assert!(may_shut_down(true, how as LPARAM));
        }
    }
}
