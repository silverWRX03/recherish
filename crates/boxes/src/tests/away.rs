//! Boxes on a drive that can't be reached: nothing seems lost, and nothing is.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use tempfile::TempDir;

use crate::disk::Disk;
use crate::library::Drive;
use crate::remembered::Whereabouts;
use crate::testing::{EMMA, LIAM, NOW, a_box, a_box_with, id, names_in, place_in};
use crate::{BoxSummary, Error, Library};

#[derive(Clone, Copy, PartialEq)]
enum Is {
    Here,
    Away,
    /// It takes so many thousandths of a second to answer.
    Slow(u64),
    /// It answers when it is something else again.
    Asleep,
}

/// Boxes at home, and others on a stick.
struct Desk {
    dir: TempDir,
    stick: Arc<Mutex<Is>>,
    /// How often the stick was asked.
    asked: Arc<Mutex<usize>>,
}

impl Desk {
    fn new() -> Self {
        Self {
            dir: TempDir::new().unwrap(),
            stick: Arc::new(Mutex::new(Is::Here)),
            asked: Arc::default(),
        }
    }

    fn at(&self, path: &str) -> PathBuf {
        self.dir.path().join(path)
    }

    fn is(&self, drive: Is) {
        *self.stick.lock().unwrap() = drive;
    }

    /// The app, just started.
    fn app(&self) -> Library {
        let (stick, asked) = (Arc::clone(&self.stick), Arc::clone(&self.asked));
        let on_stick = self.at("stick");
        let drives = move |folder: &Path| {
            if !folder.starts_with(&on_stick) {
                return Ok(());
            }
            *asked.lock().unwrap() += 1;
            let is = *stick.lock().unwrap();
            match is {
                Is::Here => Ok(()),
                Is::Away => Err(std::io::ErrorKind::NotFound.into()),
                Is::Slow(ms) => {
                    thread::sleep(Duration::from_millis(ms));
                    Ok(())
                }
                Is::Asleep => {
                    while *stick.lock().unwrap() == Is::Asleep {
                        thread::sleep(Duration::from_millis(5));
                    }
                    Ok(())
                }
            }
        };
        let disk = Disk {
            drives: Some(Arc::new(drives)),
            ..Disk::default()
        };
        let (home, stick) = (place_in(&self.at("home")), place_in(&self.at("stick")));
        let mut library =
            Library::on(disk, home, vec![stick]).remembering(self.at("home/shelf.json"));
        // Longer than any PC takes, however busy it is.
        library.answers_within = Duration::from_secs(60);
        library.drive_of = |_, folder| match folder.components().any(|c| c.as_os_str() == "stick") {
            true => Drive::Other,
            false => Drive::Own,
        };
        library
    }

    /// Liam's box at home, and Emma's on the stick.
    fn with_boxes(self) -> Self {
        Library::new(place_in(&self.at("stick")), Vec::new())
            .create(&a_box("Emma"), NOW)
            .unwrap();
        self.app()
            .create(&a_box_with(LIAM, &["Liam"], ""), NOW)
            .unwrap();
        self
    }

    fn emmas_file(&self) -> String {
        fs::read_to_string(self.at("stick/boxes/Emma/project.json")).unwrap()
    }
}

/// Each box by its name, and whether it is there.
fn shelf(library: &Library) -> Vec<(String, bool)> {
    let boxes = library.list().boxes.into_iter();
    let mut all: Vec<_> = boxes.map(|b| (b.title, b.away.is_none())).collect();
    all.sort();
    all
}

fn there(name: &str, is: bool) -> (String, bool) {
    (format!("For {name}"), is)
}

fn emma(library: &Library) -> BoxSummary {
    let mut boxes = library.list().boxes.into_iter();
    boxes.find(|b| b.id == EMMA).unwrap()
}

#[test]
fn they_stay_on_the_shelf() {
    let desk = Desk::new().with_boxes();
    let app = desk.app();
    let both = [there("Emma", true), there("Liam", true)];
    let emma_away = [there("Emma", false), there("Liam", true)];
    assert_eq!(shelf(&app), both);

    desk.is(Is::Away);
    assert_eq!(shelf(&app), emma_away);
    // It stands after those that are there, and only its name is known.
    let last = app.list().boxes.pop().unwrap();
    let drive = Whereabouts::of(desk.dir.path()).unwrap();
    assert_eq!((last.id.as_str(), last.folder.as_str()), (EMMA, "Emma"));
    assert_eq!((last.photo_count, last.away.unwrap().at), (0, Some(drive)));
    // So it is when the app starts, too.
    drop(app);
    let app = desk.app();
    assert_eq!(shelf(&app), emma_away);
    assert_eq!(shelf(&app), emma_away);

    desk.is(Is::Here);
    assert_eq!(shelf(&app), both);
    assert!(emma(&app).away.is_none());
}

#[test]
fn only_the_folder_the_name_and_the_number_are_written_down() {
    let desk = Desk::new().with_boxes();
    let app = desk.app();
    app.list();
    let written = fs::read(desk.at("home/shelf.json")).unwrap();
    let written: Value = serde_json::from_slice(&written).unwrap();
    assert_eq!(
        written,
        json!({
            "version": 1,
            "boxes": [
                { "id": LIAM, "title": "For Liam", "folder": desk.at("home").join("boxes").join("Liam") },
                { "id": EMMA, "title": "For Emma", "folder": desk.at("stick").join("boxes").join("Emma") },
            ],
        })
    );
}

#[test]
fn a_drive_that_is_asleep_holds_nobody_up() {
    let desk = Desk::new().with_boxes();
    let mut app = desk.app();
    app.list();
    app.answers_within = Duration::from_secs(1);
    *desk.asked.lock().unwrap() = 0;
    desk.is(Is::Slow(6000));

    let begun = Instant::now();
    assert_eq!(shelf(&app), [there("Emma", false), there("Liam", true)]);
    // Nor is a box on it taken for an empty one, or for an earlier copy of itself.
    assert!(matches!(app.open(id(EMMA), NOW), Err(Error::Away)));
    assert!(matches!(
        app.save(id(EMMA), &a_box("Emily"), NOW),
        Err(Error::Away)
    ));
    assert!(begun.elapsed() < Duration::from_secs(5));
    assert_eq!(*desk.asked.lock().unwrap(), 1, "it is asked once at a time");

    // It is awake: nobody has to do anything for the box to be there.
    desk.is(Is::Here);
    app.answers_within = Duration::from_secs(60);
    assert!(emma(&app).away.is_none());
    assert_eq!(app.open(id(EMMA), NOW).unwrap().project_json, a_box("Emma"));
}

#[test]
fn nobody_with_another_box_waits_for_a_drive_that_is_asleep() {
    let desk = Desk::new().with_boxes();
    let app = desk.app();
    for one in [EMMA, LIAM] {
        app.open(id(one), NOW).unwrap();
    }
    // The shelf is looked at, or a change to Emma's box is tried again. Liam's is on the table meanwhile.
    let look = || drop(app.list());
    let save = || drop(app.save(id(EMMA), &a_box("Emily"), NOW).unwrap());
    let photo = || drop(app.folders(id(EMMA), true).unwrap());
    let jobs: [&(dyn Fn() + Sync); 3] = [&look, &save, &photo];
    for (n, job) in jobs.into_iter().enumerate() {
        *desk.asked.lock().unwrap() = 0;
        if n == 2 {
            // It has to be looked for: the folder has another name now.
            let boxes = desk.at("stick/boxes");
            fs::rename(boxes.join("Emma"), boxes.join("Our girl")).unwrap();
        }
        desk.is(Is::Asleep);
        thread::scope(|s| {
            let waits = s.spawn(job);
            while *desk.asked.lock().unwrap() == 0 {
                thread::sleep(Duration::from_millis(5));
            }
            let liams = a_box_with(LIAM, &["Liam"], "");
            app.save(id(LIAM), &liams, NOW).unwrap();
            app.folders(id(LIAM), true).unwrap();
            app.open(id(LIAM), NOW).unwrap();
            assert!(!waits.is_finished(), "{n}: Liam's box had to wait");
            desk.is(Is::Here);
        });
    }
    let text = fs::read_to_string(desk.at("stick/boxes/Our girl/project.json")).unwrap();
    assert_eq!(text, a_box("Emily"));
}

#[test]
fn all_drives_are_asked_at_once() {
    let desk = Desk::new();
    let asked: Arc<Mutex<Vec<PathBuf>>> = Arc::default();
    // Neither answers before the other has been asked, too.
    let drives = {
        let asked = Arc::clone(&asked);
        move |folder: &Path| {
            asked.lock().unwrap().push(folder.to_owned());
            let begun = Instant::now();
            while begun.elapsed() < Duration::from_secs(60) {
                let asked = asked.lock().unwrap();
                if asked.iter().any(|f| f != folder) {
                    break;
                }
                drop(asked);
                thread::sleep(Duration::from_millis(5));
            }
            Ok(())
        }
    };
    let disk = Disk {
        drives: Some(Arc::new(drives)),
        ..Disk::default()
    };
    let [stick, nas] = ["stick", "nas"].map(|drive| place_in(&desk.at(drive)));
    for place in [&stick, &nas] {
        fs::create_dir_all(&place.boxes).unwrap();
    }
    let mut app = Library::on(disk, stick, vec![nas]);
    app.answers_within = Duration::from_secs(10);
    app.drive_of = |_, _| Drive::Other;
    assert!(app.list().unreadable.is_empty());
}

#[test]
fn what_is_changed_meanwhile_is_kept_and_nothing_is_written_over() {
    let desk = Desk::new().with_boxes();
    let app = desk.app();
    app.open(id(EMMA), NOW).unwrap();
    desk.is(Is::Away);
    let before = (
        desk.emmas_file(),
        names_in(&desk.at("stick/boxes")),
        names_in(&desk.at("home/boxes")),
    );
    for _ in 0..3 {
        let saved = app.save(id(EMMA), &a_box("Emily"), NOW);
        assert!(matches!(saved, Err(Error::Away)), "{saved:?}");
        assert!(matches!(app.open(id(EMMA), NOW), Err(Error::Away)));
        app.list();
    }
    let after = (
        desk.emmas_file(),
        names_in(&desk.at("stick/boxes")),
        names_in(&desk.at("home/boxes")),
    );
    assert_eq!(after, before);

    // It is back, and the app tries again.
    desk.is(Is::Here);
    app.save(id(EMMA), &a_box("Emily"), NOW).unwrap();
    assert_eq!(desk.emmas_file(), a_box("Emily"));
    assert_eq!(shelf(&app), [there("Emily", true), there("Liam", true)]);
}

#[test]
fn a_second_box_with_its_number_is_never_taken_for_it() {
    let desk = Desk::new().with_boxes();
    let app = desk.app();
    app.open(id(EMMA), NOW).unwrap();
    desk.is(Is::Away);
    // Somebody had copied the folder.
    let copy = desk.at("home/boxes/Emma from the stick");
    fs::create_dir_all(&copy).unwrap();
    fs::write(copy.join("project.json"), a_box("Emma")).unwrap();

    // The one that can be reached counts on the shelf, and what was changed waits for the other.
    assert_eq!(shelf(&app), [there("Emma", true), there("Liam", true)]);
    let saved = app.save(id(EMMA), &a_box("Emily"), NOW);
    assert!(matches!(saved, Err(Error::Away)), "{saved:?}");
    let text = fs::read_to_string(copy.join("project.json")).unwrap();
    assert_eq!(text, a_box("Emma"));

    desk.is(Is::Here);
    app.save(id(EMMA), &a_box("Emily"), NOW).unwrap();
    assert_eq!(desk.emmas_file(), a_box("Emily"));
    let all = [
        there("Emily", true),
        there("Emma", true),
        there("Liam", true),
    ];
    assert_eq!(shelf(&app), all);
}

#[test]
fn a_copy_brought_in_meanwhile_gets_a_number_of_its_own() {
    let desk = Desk::new().with_boxes();
    let app = desk.app();
    app.list();
    desk.is(Is::Away);
    let arrived = app.copy_in(&desk.at("stick/boxes/Emma")).unwrap();
    assert!(arrived.second && arrived.id != id(EMMA));
    let all = [
        there("Emma", false),
        there("Emma", true),
        there("Liam", true),
    ];
    assert_eq!(shelf(&app), all);
}

#[test]
fn a_new_box_is_never_made_where_nobody_can_look() {
    let desk = Desk::new();
    desk.is(Is::Away);
    let (disk, stick) = (desk.app().disk, place_in(&desk.at("stick")));
    let app = Library::on(disk, stick, Vec::new());
    assert!(matches!(app.create(&a_box("Emma"), NOW), Err(Error::Away)));
    assert!(!desk.at("stick").exists());
}

#[test]
fn another_stick_in_its_place() {
    let desk = Desk::new().with_boxes();
    let mut app = desk.app();
    app.drive_of = |_, folder| match folder.ends_with("stick/boxes") {
        true => Drive::Stick,
        false => Drive::Own,
    };
    app.open(id(EMMA), NOW).unwrap();
    // Another one with boxes on it has the same letter.
    let (here, elsewhere) = (desk.at("stick/boxes"), desk.at("in a drawer"));
    fs::rename(&here, &elsewhere).unwrap();
    fs::create_dir_all(here.join("Notes")).unwrap();
    assert_eq!(shelf(&app), [there("Emma", false), there("Liam", true)]);
    let saved = app.save(id(EMMA), &a_box("Emily"), NOW);
    assert!(matches!(saved, Err(Error::Away)), "{saved:?}");
    assert_eq!(names_in(&here), ["Notes"]);

    fs::remove_dir_all(&here).unwrap();
    fs::rename(&elsewhere, &here).unwrap();
    app.save(id(EMMA), &a_box("Emily"), NOW).unwrap();
    // Renamed on the stick, it is still the same one.
    fs::rename(here.join("Emma"), here.join("Our girl")).unwrap();
    assert_eq!(shelf(&app), [there("Emily", true), there("Liam", true)]);
    // What they removed themselves is gone.
    app.remove_for_good(id(EMMA)).unwrap();
    assert_eq!(shelf(&app), [there("Liam", true)]);
}

#[test]
fn moved_or_put_away_on_this_pc_it_is_not_waited_for() {
    let desk = Desk::new().with_boxes();
    let app = desk.app();
    app.list();
    fs::rename(desk.at("home/boxes/Liam"), desk.at("Liam")).unwrap();
    assert_eq!(shelf(&app), [there("Emma", true)]);
    // On another disk nobody can know that: another one may have the same letter today.
    fs::rename(desk.at("stick/boxes"), desk.at("stick/other")).unwrap();
    assert_eq!(shelf(&app), [there("Emma", false)]);
    fs::create_dir(desk.at("stick/boxes")).unwrap();
    assert!(shelf(&app).is_empty());
}

/// Whether they are told that a drive can't be reached.
fn is_told(library: &Library) -> bool {
    let unreadable = library.list().unreadable;
    unreadable.iter().any(|u| matches!(u.why, Error::Away))
}

#[test]
fn taken_off_the_shelf_it_is_gone_until_it_can_be_reached() {
    let desk = Desk::new().with_boxes();
    let app = desk.app();
    app.list();
    let before = desk.emmas_file();
    desk.is(Is::Away);
    assert!(is_told(&app));
    app.take_off(id(EMMA));
    // So it is the next time the app starts, too, and nobody is told of a drive that nobody waits for.
    for app in [app, desk.app()] {
        assert_eq!(shelf(&app), [there("Liam", true)]);
        assert!(!is_told(&app));
        assert!(matches!(app.open(id(EMMA), NOW), Err(Error::Away)));
    }

    // The stick turns up again, with all that was on it.
    desk.is(Is::Here);
    let app = desk.app();
    assert_eq!(shelf(&app), [there("Emma", true), there("Liam", true)]);
    assert_eq!(desk.emmas_file(), before);
    // From then on it is waited for, as ever.
    desk.is(Is::Away);
    assert_eq!(shelf(&app), [there("Emma", false), there("Liam", true)]);
    assert!(is_told(&app));
}

#[test]
fn only_that_one_is_taken_off() {
    let desk = Desk::new();
    let stick = Library::new(place_in(&desk.at("stick")), Vec::new());
    for one in [a_box("Emma"), a_box_with(LIAM, &["Liam"], "")] {
        stick.create(&one, NOW).unwrap();
    }
    let app = desk.app();
    app.list();
    // One that can be reached stays, whoever asks.
    app.take_off(id(EMMA));
    assert_eq!(shelf(&app), [there("Emma", true), there("Liam", true)]);

    desk.is(Is::Away);
    app.list();
    app.take_off(id(EMMA));
    assert_eq!(shelf(&app), [there("Liam", false)]);
    assert!(is_told(&app));
}

#[test]
fn taken_off_with_another_stick_in_its_place() {
    let desk = Desk::new().with_boxes();
    let mut app = desk.app();
    app.drive_of = |_, folder| match folder.ends_with("stick/boxes") {
        true => Drive::Stick,
        false => Drive::Own,
    };
    app.list();
    let (here, elsewhere) = (desk.at("stick/boxes"), desk.at("in a drawer"));
    fs::rename(&here, &elsewhere).unwrap();
    // With nothing of ours on it, and then with a folder for boxes.
    app.list();
    app.take_off(id(EMMA));
    assert_eq!(shelf(&app), [there("Liam", true)]);
    fs::create_dir(&here).unwrap();
    assert_eq!(shelf(&app), [there("Liam", true)]);
    assert!(!is_told(&app));

    fs::remove_dir(&here).unwrap();
    fs::rename(&elsewhere, &here).unwrap();
    assert_eq!(shelf(&app), [there("Emma", true), there("Liam", true)]);
}

#[test]
fn where_new_boxes_go_they_are_told_all_the_same() {
    let desk = Desk::new().with_boxes();
    let (disk, stick) = (desk.app().disk, place_in(&desk.at("stick")));
    let mut app = Library::on(disk, stick, Vec::new());
    app.drive_of = |_, _| Drive::Other;
    app.list();
    desk.is(Is::Away);
    app.take_off(id(EMMA));
    assert!(shelf(&app).is_empty());
    assert!(is_told(&app));
    let liams = a_box_with(LIAM, &["Liam"], "");
    assert!(matches!(app.create(&liams, NOW), Err(Error::Away)));
}

#[test]
fn a_copy_brought_in_for_one_taken_off_is_that_box() {
    let desk = Desk::new().with_boxes();
    let app = desk.app();
    app.list();
    desk.is(Is::Away);
    app.take_off(id(EMMA));
    let arrived = app.copy_in(&desk.at("stick/boxes/Emma")).unwrap();
    assert!(!arrived.second && arrived.id == id(EMMA));
    assert_eq!(shelf(&app), [there("Emma", true), there("Liam", true)]);
    app.open(id(EMMA), NOW).unwrap();
    app.save(id(EMMA), &a_box("Emily"), NOW).unwrap();

    // The stick turns up after all: two boxes, and neither is written over the other.
    desk.is(Is::Here);
    let all = [
        there("Emily", true),
        there("Emma", true),
        there("Liam", true),
    ];
    assert_eq!(shelf(&app), all);
    let kept = fs::read_to_string(desk.at("home/boxes/Emma/project.json")).unwrap();
    assert_eq!(kept, a_box("Emily"));
}

#[test]
fn a_file_nobody_can_read_costs_nothing() {
    let desk = Desk::new().with_boxes();
    let file = desk.at("home/shelf.json");
    for broken in ["", "{", "[]", r#"{"version":1,"boxes":[{"id":7}]}"#] {
        fs::write(&file, broken).unwrap();
        desk.is(Is::Away);
        let app = desk.app();
        assert_eq!(shelf(&app), [there("Liam", true)], "{broken}");
        desk.is(Is::Here);
        assert_eq!(shelf(&app).len(), 2);
        desk.is(Is::Away);
        assert_eq!(shelf(&desk.app()).len(), 2, "it is written anew");
    }
    // A later Recherish knows more: its file stays as it is.
    let newer = r#"{"version":2,"boxes":"in another way"}"#;
    fs::write(&file, newer).unwrap();
    desk.is(Is::Here);
    let app = desk.app();
    assert_eq!(shelf(&app).len(), 2);
    desk.is(Is::Away);
    assert_eq!(shelf(&app), [there("Emma", false), there("Liam", true)]);
    assert_eq!(fs::read_to_string(&file).unwrap(), newer);
}

#[test]
fn a_letter_without_a_drive() {
    let desk = Desk::new();
    let free = ('D'..='Z').map(|d| PathBuf::from(format!("{d}:\\")));
    let Some(drive) = free.into_iter().find(|d| !d.exists()) else {
        return;
    };
    let mut place = place_in(&desk.at("stick"));
    place.boxes = drive.join("Recherish");
    let folder = place.boxes.join("Emma");
    let known = json!([{ "id": EMMA, "title": "For Emma", "folder": folder }]);
    let written = json!({ "version": 1, "boxes": known }).to_string();
    fs::create_dir_all(desk.at("home")).unwrap();
    fs::write(desk.at("home/shelf.json"), written).unwrap();
    let app = Library::new(place_in(&desk.at("home")), vec![place])
        .remembering(desk.at("home/shelf.json"));
    let away = serde_json::to_value(emma(&app)).unwrap()["away"].take();
    let letter = drive.to_string_lossy()[..1].to_owned();
    assert_eq!(away, json!({ "drive": letter }));
    let nas = Whereabouts::of(Path::new(r"\\NAS\photos\Recherish\Emma"));
    assert_eq!(nas, Some(Whereabouts::Computer("NAS".to_owned())));
}
