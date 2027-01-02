//! Recherish on the PC: the same Family Table as in the browser, in a window of its own.
//!
//! The page can only ask for what is listed in `invoke_handler`, and see the files `files.rs` hands it.
//! It has no other way to the disk or to Windows: no Tauri permissions are given to it (see
//! `tauri.conf.json`).

// Never a console window beside the app, not even from a development build.
#![windows_subsystem = "windows"]

mod adding;
mod boxes_on_pc;
mod choosing;
mod diary;
mod edge;
mod files;
mod film_room;
mod filming;
mod keeping;
mod keepsakes;
mod loudness;
mod messages;
mod mixing;
mod movies;
#[cfg(test)]
mod nobody_named;
mod pace;
mod page_faults;
mod pieces;
mod places;
mod pressing;
mod report;
mod resting;
mod showing;
mod shutting_down;
mod songs;
mod starting;
mod strip;
mod turns;
mod watches;
mod window;

use tauri::http::StatusCode;
use tauri::{AppHandle, Manager};

use adding::Hands;
use boxes_on_pc::Boxes;
use filming::Filming;
use keeping::Keeping;
use keepsakes::Saving;
use loudness::Listening;
use messages::Messages;
use movies::Movies;
use recherish_ffmpeg::Ffmpeg;
use songs::Songs;
use strip::Strips;

fn main() {
    starting::keeps_its_memory();
    let context = tauri::generate_context!();
    if let Some(own) = places::own_folder(&context.config().identifier) {
        let version = context.package_info().version.to_string();
        diary::begin(own.join(diary::NAME), version);
    }
    let as_always = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |what| {
        as_always(what);
        starting::gave_up(what);
    }));
    starting::needs_edge();

    let mut app = tauri::Builder::default().plugin(tauri_plugin_dialog::init());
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
        .register_asynchronous_uri_scheme_protocol(files::SCHEME, |asker, request, done| {
            let app = asker.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                done.respond(match app.try_state::<Boxes>() {
                    Some(boxes) => files::answer(
                        &boxes.library(),
                        &app.state::<Hands>(),
                        &app.state::<Filming>(),
                        &app.state::<Songs>(),
                        &request,
                    ),
                    None => files::empty(StatusCode::SERVICE_UNAVAILABLE),
                });
            });
        })
        .setup(|app| {
            // Tauri would only give up at an error from here.
            match open(app.handle()) {
                Ok(()) => starting::is_open(),
                Err(err) => starting::cant_open(&err),
            }
            Ok(())
        })
        .on_window_event(window::on_event)
        .on_page_load(showing::on_page_load)
        .invoke_handler(tauri::generate_handler![
            boxes_on_pc::list_boxes,
            boxes_on_pc::make_box,
            boxes_on_pc::open_box,
            boxes_on_pc::save_box,
            boxes_on_pc::throw_away,
            boxes_on_pc::take_off,
            boxes_on_pc::begin_original,
            boxes_on_pc::add_to_original,
            boxes_on_pc::finish_original,
            boxes_on_pc::put_small_copy,
            boxes_on_pc::has_small_copy,
            boxes_on_pc::where_kept,
            boxes_on_pc::keep_elsewhere,
            boxes_on_pc::show_kept,
            adding::choose,
            adding::look_through,
            adding::leave_out,
            adding::add_held,
            adding::give_picture,
            adding::let_go,
            adding::make_copies_again,
            adding::bring_in,
            adding::pretend_to_drop,
            messages::message_begin,
            messages::message_more,
            messages::message_done,
            messages::message_left_off,
            messages::messages_found,
            messages::box_closed,
            messages::sound_from_file,
            messages::open_microphone_settings,
            movies::movie_to_play,
            movies::movies_soon,
            movies::sound_to_play,
            loudness::beats,
            loudness::loudness,
            loudness::loudness_left,
            keeping::keep_shown,
            strip::strip,
            strip::strip_left,
            strip::scene_still,
            keepsakes::save_keepsake,
            keepsakes::stop_saving,
            keepsakes::show_saved,
            page_faults::note_fault,
            report::save_report,
            watches::note_watch,
            watches::is_copying,
            filming::make_video,
            filming::film_job,
            filming::film_picture,
            filming::film_look,
            filming::film_clear,
            filming::unfinished_video,
            filming::video_kept,
            filming::forget_video,
            filming::film_timed,
            filming::film_trouble,
            resting::on_laptop,
            resting::pretend_to_sleep,
            showing::fill_screen,
            showing::give_screen_back,
            showing::stay_awake,
            shutting_down::saved_for_now,
            window::close_anyway,
            window::stay_open,
            window::all_saved,
        ])
        .run(context);
    if let Err(err) = run {
        starting::cant_open(&err);
    }
}

/// Gets everything ready that the page may ask for, and opens the window.
fn open(app: &AppHandle) -> tauri::Result<()> {
    let ffmpeg = Ffmpeg::in_folder(&app.path().resource_dir()?.join("ffmpeg"));
    app.manage(Hands::new(ffmpeg.clone()));
    app.manage(Filming::new(ffmpeg.clone()));
    app.manage(Listening::new(ffmpeg.clone()));
    app.manage(Keeping::new(ffmpeg.clone()));
    app.manage(Strips::new(ffmpeg.clone()));
    app.manage(Messages::new(ffmpeg.clone()));
    app.manage(Movies::new(ffmpeg));
    app.manage(Saving::default());
    app.manage(Songs::of(app)?);
    let places = places::Places::of(app)?;
    if let Err(err) = places.note_down() {
        eprintln!("where boxes are kept isn't noted: {err}");
        diary::note("where boxes are kept isn't noted", [(&err).into()]);
    }
    let (home, others) = places.all();
    if let Some(what) = filming::drawn_by(app) {
        pieces::drawn_by(what);
    }
    std::thread::spawn(move || {
        let caches = others.iter().chain([&home]).map(|place| &place.cache);
        caches.for_each(|cache| pieces::let_old_go(cache));
    });
    app.manage(Boxes::new(places));
    window::open(app)
}
