//! Shutting the PC down before bed, out of habit, while a video isn't finished: Windows says so on its own screen,
//! and waits for an answer. They can always shut down all the same, and what was made is kept.
//!
//! Windows asks in the same words before it puts a newer Recherish in the place of this one. Whatever it is for, right
//! after the answer the app may be ended without another word, so what they have just written is saved first.

use std::sync::OnceLock;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, WebviewWindow};
use windows_core::PCWSTR;
use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::System::Shutdown::{ShutdownBlockReasonCreate, ShutdownBlockReasonDestroy};
use windows_sys::Win32::System::Threading::GetCurrentThreadId;
use windows_sys::Win32::UI::Shell::{DefSubclassProc, SetWindowSubclass};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, ENDSESSION_CRITICAL, MSG, MsgWaitForMultipleObjects, PM_REMOVE, PeekMessageW,
    PostQuitMessage, PostThreadMessageW, QS_ALLINPUT, TranslateMessage, WM_NULL,
    WM_QUERYENDSESSION, WM_QUIT,
};

use crate::window::MAIN;

/// Something is being written that isn't whole yet.
static WRITING: AtomicBool = AtomicBool::new(false);
/// The window that answers.
static ASKED: OnceLock<WebviewWindow> = OnceLock::new();
/// The page has nothing left to save.
static SAVED: AtomicBool = AtomicBool::new(false);
/// How long it gets for that. Windows takes an app that says nothing for five seconds for one that hangs.
const PATIENCE: Duration = Duration::from_secs(4);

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
    let _ = ASKED.set(window.clone());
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
    if message == WM_QUERYENDSESSION {
        save_first();
        if !may_shut_down(WRITING.load(Relaxed), long) {
            return 0;
        }
    }
    // SAFETY: handed on just as it came.
    unsafe { DefSubclassProc(window, message, wide, long) }
}

/// Has the page save what they have just written, a line still being written too, and waits until it has. On the
/// window's own thread. The page needs that thread for saving, so whatever comes for it meanwhile is still done.
fn save_first() {
    let Some(page) = ASKED.get() else { return };
    // It is waited for already, further up.
    static WAITING: AtomicBool = AtomicBool::new(false);
    if WAITING.swap(true, Relaxed) {
        return;
    }
    SAVED.store(false, Relaxed);
    let asked =
        page.eval_with_callback("window.__recherishSaveNow?.() ?? false", |will: String| {
            // The page isn't all there yet: nobody has written anything.
            if will != "true" {
                SAVED.store(true, Relaxed);
            }
        });
    let until = Instant::now() + PATIENCE;
    while asked.is_ok() && !SAVED.load(Relaxed) && Instant::now() < until {
        // SAFETY: on the thread these messages are for, just as the app itself takes them.
        unsafe {
            MsgWaitForMultipleObjects(0, std::ptr::null(), 0, 20, QS_ALLINPUT);
            let mut message = MSG::default();
            while PeekMessageW(&raw mut message, std::ptr::null_mut(), 0, 0, PM_REMOVE) != 0 {
                if message.message == WM_QUIT {
                    // It ends by itself. That is for whoever takes the messages next.
                    PostQuitMessage(i32::try_from(message.wParam).unwrap_or(0));
                    SAVED.store(true, Relaxed);
                    break;
                }
                TranslateMessage(&raw const message);
                DispatchMessageW(&raw const message);
            }
        }
    }
    WAITING.store(false, Relaxed);
    // Windows can ask while this thread waits, further up, for Edge to start: its answer was among the messages taken
    // here then. One more message, so that whoever waits there looks again instead of sleeping on.
    // SAFETY: a message to this very thread that means nothing.
    unsafe { PostThreadMessageW(GetCurrentThreadId(), WM_NULL, 0, 0) };
}

/// The page has saved everything there was, or can't.
#[tauri::command]
pub fn saved_for_now() {
    SAVED.store(true, Relaxed);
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
