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
mod files;
mod film_room;
mod filming;
mod keepsakes;
mod loudness;
mod messages;
mod mixing;
mod movies;
mod pace;
mod pieces;
mod places;
mod pressing;
mod resting;
mod showing;
mod shutting_down;
mod songs;
mod strip;
mod window;

use tauri::Manager;
use tauri::http::StatusCode;

use adding::Hands;
use boxes_on_pc::Boxes;
use filming::Filming;
use keepsakes::Saving;
use loudness::Listening;
use messages::Messages;
use movies::Movies;
use recherish_ffmpeg::Ffmpeg;
use songs::Songs;
use strip::Strips;

fn main() {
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
            let ffmpeg = Ffmpeg::in_folder(&app.path().resource_dir()?.join("ffmpeg"));
            app.manage(Hands::new(ffmpeg.clone()));
            app.manage(Filming::new(ffmpeg.clone()));
            app.manage(Listening::new(ffmpeg.clone()));
            app.manage(Strips::new(ffmpeg.clone()));
            app.manage(Messages::new(ffmpeg.clone()));
            app.manage(Movies::new(ffmpeg));
            app.manage(Saving::default());
            app.manage(Songs::of(app.handle())?);
            let places = places::Places::of(app.handle())?;
            if let Err(err) = places.note_down() {
                eprintln!("where boxes are kept isn't noted: {err}");
            }
            let (home, others) = places.all();
            std::thread::spawn(move || {
                let caches = others.iter().chain([&home]).map(|place| &place.cache);
                caches.for_each(|cache| pieces::let_old_go(cache));
            });
            app.manage(Boxes::new(places));
            window::open(app.handle())?;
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
            loudness::loudness,
            loudness::loudness_left,
            strip::strip,
            strip::strip_left,
            strip::scene_still,
            keepsakes::save_keepsake,
            keepsakes::stop_saving,
            keepsakes::show_saved,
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
            window::close_anyway,
            window::stay_open,
            window::all_saved,
        ])
        .run(tauri::generate_context!());
    // Nothing on screen yet to say it in, so the reason goes where a developer will find it.
    if let Err(err) = run {
        eprintln!("Recherish could not start: {err}");
        std::process::exit(1);
    }
}
