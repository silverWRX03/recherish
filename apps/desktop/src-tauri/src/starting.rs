//! When Recherish can't open. There is no page to say it on, so Windows shows it in a small window of its own: what is
//! wrong, and what they can do.

use std::panic::PanicHookInfo;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::Duration;

use windows_sys::Win32::System::ErrorReporting::{WER_FAULT_REPORTING_FLAG_NOHEAP, WerSetFlags};
use windows_sys::Win32::UI::WindowsAndMessaging::{MB_OK, MB_SETFOREGROUND, MessageBoxW};

use crate::diary::{self, Fact};
use crate::window;

/// Set by a test: as if the part of Windows that shows the page weren't there.
const TEST_NO_EDGE: &str = "RECHERISH_TEST_NO_EDGE";

/// Why it can't open, as far as they can do something about it.
#[derive(Clone, Copy, Debug)]
enum Trouble {
    /// What shows the page is Edge's. Windows 11 has it; from a few PCs with Windows 10 it is missing.
    NoEdge,
    /// It is there, but doesn't start.
    EdgeBroken,
    Other,
}

/// Its window is up. What goes wrong from now on, the page can say.
static OPEN: AtomicBool = AtomicBool::new(false);

pub fn is_open() {
    OPEN.store(true, Ordering::Relaxed);
}

/// When a program breaks down, Windows may send Microsoft a report, and with it what the program had in memory if the
/// person lets Windows send more than it has to. Ours can hold a name or a photo, so Windows is asked to leave it out.
pub fn keeps_its_memory() {
    // SAFETY: a number goes in, and an answer comes out.
    let told = unsafe { WerSetFlags(WER_FAULT_REPORTING_FLAG_NOHEAP) };
    if told < 0 {
        eprintln!("Windows may add what is in memory to a report: {told:#x}");
    }
}

/// Makes sure that there is something to show the page with. Before anything else: Tauri would find out by itself, and
/// say so in words of its own.
pub fn needs_edge() {
    let pretend = window::testing() && std::env::var_os(TEST_NO_EDGE).is_some();
    if pretend || tauri::webview_version().is_err() {
        give_up(Trouble::NoEdge, Some(Fact::word("WebView2 is missing")));
    }
}

/// It can't open, and why.
pub fn cant_open(err: &tauri::Error) -> ! {
    eprintln!("Recherish could not open: {err}");
    let trouble = match err {
        tauri::Error::Runtime(_) => Trouble::EdgeBroken,
        _ => Trouble::Other,
    };
    give_up(trouble, Some(err.into()));
}

/// Something in the app gave up. While it opens nobody would see more of that than nothing happening.
pub fn gave_up(what: &PanicHookInfo<'_>) {
    diary::note_panic(what.location());
    if !OPEN.load(Ordering::Relaxed) && thread::current().name() == Some("main") {
        give_up(Trouble::Other, None);
    }
}

fn give_up(trouble: Trouble, why: Option<Fact>) -> ! {
    diary::note_all("the app can't open", why.into_iter().collect());
    diary::settle(Duration::from_secs(1));
    say(words(trouble));
    std::process::exit(1);
}

fn words(trouble: Trouble) -> &'static str {
    match trouble {
        // The page is Microsoft's own for this, for people who aren't developers.
        Trouble::NoEdge => {
            "Recherish can’t open yet. It needs a part of Windows that isn’t on this PC. It is free, and comes from \
             Microsoft.\n\n\
             1. In your browser, go to\n\
             developer.microsoft.com/microsoft-edge/webview2/consumer\n\
             2. Press the download button, and open the file you get.\n\
             3. When it is done, open Recherish again.\n\n\
             Your boxes are just as you left them.\n\n\
             For whoever helps you: the part is called Microsoft Edge WebView2 Runtime."
        }
        Trouble::EdgeBroken => {
            "Recherish can’t open just now. A part of Windows that it needs didn’t start.\n\n\
             Restart the PC, and open Recherish again.\n\n\
             Your boxes are just as you left them.\n\n\
             For whoever helps you, if it goes on: the part is called Microsoft Edge WebView2 Runtime, and may have \
             to be repaired."
        }
        Trouble::Other => {
            "Recherish can’t open just now. Something in it didn’t start.\n\n\
             Restart the PC, and open Recherish again. If that doesn’t help, install Recherish once more.\n\n\
             Your boxes are just as you left them, and stay where they are."
        }
    }
}

fn say(words: &str) {
    // A test reads them here instead: on the PC it runs on, no window may open.
    if cfg!(test) || window::testing() {
        eprintln!("{words}");
        return;
    }
    let [words, title] = [words, "Recherish"].map(|text| {
        let wide: Vec<u16> = text.encode_utf16().chain([0]).collect();
        wide
    });
    // On a thread of its own: this one may be in the middle of something Windows waits for.
    let shows = thread::Builder::new().spawn(move || {
        let how = MB_OK | MB_SETFOREGROUND;
        // SAFETY: both are nul-terminated, and live until it is closed.
        unsafe { MessageBoxW(std::ptr::null_mut(), words.as_ptr(), title.as_ptr(), how) };
    });
    if let Ok(shows) = shows {
        let _ = shows.join();
    }
}

#[cfg(test)]
mod tests {
    use windows_sys::Win32::System::ErrorReporting::WerGetFlags;

    use super::*;

    const ALL: [Trouble; 3] = [Trouble::NoEdge, Trouble::EdgeBroken, Trouble::Other];

    #[test]
    fn windows_is_asked_to_leave_our_memory_out_of_its_reports() {
        keeps_its_memory();
        let mut told = 0;
        // SAFETY: -1 is this very program (GetCurrentProcess), and there is room for the answer.
        let how = unsafe { WerGetFlags(-1_isize as _, &raw mut told) };
        assert_eq!((how, told), (0, WER_FAULT_REPORTING_FLAG_NOHEAP));
    }

    #[test]
    fn it_says_what_to_do_and_that_nothing_is_lost() {
        for trouble in ALL {
            let words = words(trouble);
            assert!(words.starts_with("Recherish can’t open"), "{words}");
            assert!(words.contains("open Recherish again"), "{words}");
            assert!(
                words.contains("Your boxes are just as you left them"),
                "{words}"
            );
            assert!(!words.contains(['!', '\'']) && words.len() < 520, "{words}");
        }
    }

    #[test]
    fn the_name_of_the_part_is_only_for_whoever_helps() {
        for trouble in ALL {
            let theirs = words(trouble)
                .split("For whoever helps you")
                .next()
                .unwrap();
            // The address of the page it is on can't do without.
            let theirs = theirs.replace("microsoft-edge/webview2/consumer", "");
            for jargon in ["WebView", "webview", "Runtime", "Tauri", "error", "Edge"] {
                assert!(!theirs.contains(jargon), "{jargon}: {theirs}");
            }
        }
    }
}
