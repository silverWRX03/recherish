//! Recherish on the PC: the same Family Table as in the browser, in a window of its own.
//!
//! The page has no way to the disk or to Windows: no Tauri permissions are given to it (see
//! `tauri.conf.json`), and there are no commands of our own yet.

// Never a console window beside the app, not even from a development build.
#![windows_subsystem = "windows"]

mod window;

use tauri::Manager;

fn main() {
    let mut app = tauri::Builder::default();
    // Two windows must never write the same box. Opening Recherish again shows the one already open.
    if !window::out_of_sight() {
        app = app.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window(window::MAIN) {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }));
    }
    let run = app
        .setup(|app| Ok(window::open(app.handle())?))
        .run(tauri::generate_context!());
    // Nothing on screen yet to say it in, so the reason goes where a developer will find it.
    if let Err(err) = run {
        eprintln!("Recherish could not start: {err}");
        std::process::exit(1);
    }
}
