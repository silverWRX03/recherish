//! "Save report" in Settings → Advanced: one text file on their desktop with what went wrong and how smoothly the last
//! stories played (`watches.rs`), for whoever helps them.
//! They can read all of it first, and nobody but them sends it anywhere.

use std::fs;
use std::io::{self, Write};
use std::path::Path;
use std::time::Duration;

use boxes::patiently;
use tauri::AppHandle;
use windows_sys::Wdk::System::SystemServices::RtlGetVersion;
use windows_sys::Win32::System::SystemInformation::OSVERSIONINFOW;

use crate::boxes_on_pc::Answer;
use crate::keepsakes::names;
use crate::{diary, places, watches};

const CALLED: &str = "Recherish report";

const ABOUT: &str = "This file says what went wrong in Recherish on this PC, and when, how smoothly the last stories played, and what
the PC is made of. It is for whoever helps you with it.

It names no person, no photo and no place, and says nothing you wrote or recorded.
Nothing was sent to anybody. Read it if you like. Send it to whoever helps you, or don't: that is up to you.
";

/// Puts the report on the desktop, and answers what it is called there.
#[tauri::command(async)]
#[allow(clippy::needless_pass_by_value)] // Tauri hands it over.
pub fn save_report(app: AppHandle) -> Answer<String> {
    diary::settle(Duration::from_secs(2));
    let own = places::own_folder(&app.config().identifier);
    let played = own.as_deref().map(watches::kept).unwrap_or_default();
    let file = own.map(|own| own.join(diary::NAME));
    let faults = match file.map(|file| patiently(|| fs::read(&file))) {
        Some(Err(e)) if e.kind() != io::ErrorKind::NotFound => return Err(e.into()),
        Some(Ok(faults)) => String::from_utf8_lossy(&faults).into_owned(),
        _ => String::new(),
    };
    let version = app.package_info().version.to_string();
    // What shows the page is a part of Windows with versions of its own.
    let page = tauri::webview_version().unwrap_or_else(|_| "unknown".into());
    let text = words(
        &version,
        &format!("{}\nWebView2 {page}", windows()),
        &faults,
        &played,
    );
    Ok(put(&places::desktop(&app)?, &text)?)
}

pub fn words(version: &str, windows: &str, faults: &str, played: &str) -> String {
    let faults = match faults {
        "" => "Recherish has noticed nothing that went wrong.",
        faults => &format!("What went wrong, the newest last:\n\n{faults}"),
    };
    let played = match played {
        "" => "No story was watched yet.",
        played => &format!("How smoothly the last stories played, the newest last:\n\n{played}"),
    };
    let faults = faults.trim_end();
    let text =
        format!("{CALLED}\n\n{ABOUT}\nRecherish {version}\n{windows}\n\n{faults}\n\n{played}");
    // As Notepad has always wanted its lines.
    let lines: Vec<_> = text.trim_end().lines().collect();
    format!("{}\r\n", lines.join("\r\n"))
}

/// "Recherish report", or "Recherish report 2" when there is one already. Nothing that is there is ever touched.
pub fn put(desktop: &Path, text: &str) -> io::Result<String> {
    fs::create_dir_all(desktop)?;
    for path in names(desktop, CALLED) {
        let file = path.with_extension("txt");
        if file.exists() {
            continue;
        }
        // It may have come there just now.
        let mut new = match fs::File::create_new(&file) {
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            new => new?,
        };
        if let Err(e) = new.write_all(text.as_bytes()) {
            drop(new);
            let _ = fs::remove_file(&file);
            return Err(e);
        }
        let name = path.file_name().unwrap_or_default();
        return Ok(name.to_string_lossy().into_owned());
    }
    Err(io::ErrorKind::AlreadyExists.into())
}

/// "Windows 11 (10.0.22631)". Asked in the one way that gives a program the truth, whatever it was made for.
fn windows() -> String {
    #[allow(clippy::cast_possible_truncation)] // It is a few hundred bytes long.
    const LONG: u32 = size_of::<OSVERSIONINFOW>() as u32;
    let mut it = OSVERSIONINFOW {
        dwOSVersionInfoSize: LONG,
        ..Default::default()
    };
    // SAFETY: only fills in what it is given, which knows its own size.
    unsafe { RtlGetVersion(&raw mut it) };
    // Windows 11 still calls itself 10.
    let known = if it.dwMajorVersion == 10 && it.dwBuildNumber >= 22000 {
        11
    } else {
        it.dwMajorVersion
    };
    let (major, minor, build) = (it.dwMajorVersion, it.dwMinorVersion, it.dwBuildNumber);
    format!("Windows {known} ({major}.{minor}.{build})")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_in_plain_words_what_it_is_and_then_what_went_wrong() {
        let faults = "2026-12-24 21:14:05  1.2.3  a box couldn't be opened\r\n";
        let text = words(
            "1.2.3",
            "Windows 11 (10.0.22631)",
            faults,
            "a story\r\n  more",
        );
        let lines: Vec<_> = text.split("\r\n").collect();
        assert_eq!(lines[0], CALLED);
        assert_eq!(
            lines[lines.len() - 12..],
            [
                "Recherish 1.2.3",
                "Windows 11 (10.0.22631)",
                "",
                "What went wrong, the newest last:",
                "",
                faults.trim_end(),
                "",
                "How smoothly the last stories played, the newest last:",
                "",
                "a story",
                "  more",
                "",
            ]
        );
        for says in [
            "no person, no photo and no place",
            "Nothing was sent",
            "or don't",
        ] {
            assert!(ABOUT.contains(says), "{says}");
        }
        assert!(!text.replace("\r\n", "").contains(['\r', '\n', '!']));

        let nothing = words("1.2.3", "Windows 10 (10.0.19045)", "", "");
        let ends =
            "Recherish has noticed nothing that went wrong.\r\n\r\nNo story was watched yet.\r\n";
        assert!(nothing.ends_with(ends));
    }

    #[test]
    fn a_second_one_gets_a_number_and_nothing_is_written_over() {
        let pc = tempfile::tempdir().unwrap();
        let desktop = pc.path().join("Desktop");
        assert_eq!(put(&desktop, "one").unwrap(), "Recherish report");
        // A folder can be in its way too.
        fs::create_dir(desktop.join("Recherish report 2.txt")).unwrap();
        assert_eq!(put(&desktop, "three").unwrap(), "Recherish report 3");
        let read = |name: &str| fs::read_to_string(desktop.join(name)).unwrap();
        assert_eq!(read("Recherish report.txt"), "one");
        assert_eq!(read("Recherish report 3.txt"), "three");

        let no_folder = desktop.join("Recherish report.txt");
        assert!(put(&no_folder, "four").is_err());
        assert_eq!(read("Recherish report.txt"), "one");
    }

    #[test]
    fn knows_which_windows_it_is() {
        let windows = windows();
        let (name, numbers) = windows.split_once(" (").unwrap();
        assert!(["Windows 10", "Windows 11"].contains(&name), "{windows}");
        assert!(numbers.starts_with("10.0."), "{windows}");
    }
}
