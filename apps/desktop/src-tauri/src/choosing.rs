//! Windows' own choosers for files and folders.

use std::path::PathBuf;

use tauri::{AppHandle, WebviewWindow};
use tauri_plugin_dialog::{DialogExt, FilePath};

/// Set by the desktop tests, which can't click in a chooser: a file with what it gives, a path on
/// each line. It is read each time, so a test can choose one thing after another.
const TEST_PICKS: &str = "RECHERISH_TEST_PICKS";

/// What the chooser for photos shows. Everything the app knows, what it will say "not yet" to, and
/// downloads, which are looked into like folders.
const PHOTOS_AND_MOVIES: &[&str] = &[
    "jpg", "jpeg", "jfif", "png", "webp", "gif", "avif", "bmp", "tif", "tiff", "heic", "heif",
    "mp4", "m4v", "mov", "avi", "mts", "m2ts", "3gp", "wmv", "mpg", "mpeg", "mkv", "dv", "zip",
];

/// A bought song that is locked to its shop's own player. Nothing here can open it, and then that is said: nobody
/// should have to wonder why it isn't in the chooser.
const LOCKED: &str = "m4p";

#[derive(Clone, Copy)]
pub enum Pick {
    Photos,
    /// One song.
    Song,
    /// One folder.
    Folder,
    Folders,
}

/// Waits for the person to choose. Nothing if they didn't.
pub fn pick(app: &AppHandle, window: &WebviewWindow, what: Pick) -> Vec<PathBuf> {
    if crate::window::testing() {
        let picks = std::env::var_os(TEST_PICKS);
        let picks = picks.map(|file| boxes::patiently(|| std::fs::read_to_string(&file)));
        let picks = picks.and_then(Result::ok).unwrap_or_default();
        return picks.lines().map(PathBuf::from).collect();
    }
    let chooser = app.dialog().file().set_parent(window);
    let picked = match what {
        Pick::Photos => chooser
            .add_filter("Photos and movies", PHOTOS_AND_MOVIES)
            .blocking_pick_files(),
        Pick::Song => {
            let songs: Vec<&str> = boxes::SOUNDS.into_iter().chain([LOCKED]).collect();
            let one = chooser.add_filter("Songs", &songs).blocking_pick_file();
            one.map(|f| vec![f])
        }
        Pick::Folder => chooser.blocking_pick_folder().map(|f| vec![f]),
        Pick::Folders => chooser.blocking_pick_folders(),
    };
    let picked = picked.unwrap_or_default();
    picked
        .into_iter()
        .map(FilePath::into_path)
        .filter_map(Result::ok)
        .collect()
}
