//! Breaks things on purpose in many parts of the app, on a made-up family's PC where everything is called after
//! somebody, and looks for every one of those names in the diary and in the report.

use std::fs;
use std::io;
use std::os::windows::fs::OpenOptionsExt;
use std::panic::Location;
use std::path::{Path, PathBuf};
use std::time::Duration;

use boxes::{BoxId, Library, OffsetDateTime, Place};
use recherish_ffmpeg::Ffmpeg;
use recherish_indexer::{Giving, NoHelper};
use serde_json::json;
use tauri::http::{Request, StatusCode};

use crate::adding::Hands;
use crate::boxes_on_pc::{Why, now};
use crate::diary::{self, Fact};
use crate::filming::Filming;
use crate::keepsakes::give_name;
use crate::movies::{Giver, Movies};
use crate::songs::Songs;
use crate::strip::Strips;
use crate::{files, messages, page_faults, pieces, report};

/// A box somebody may have, with somebody else's names in it.
const A_BOX: &str = include_str!("../../../../fixtures/boxes/0.0.1.json");

const NAMES: &[&str] = &[
    "Emmeline",
    "Quillhaven",
    "Tobias",
    "Marrowby",
    "Porch song",
    "First day",
    "counted your fingers",
    "3d7a1f52",
    // And nothing that looks like a folder.
    "\\",
    ".jpg",
    ".mp4",
    ".mp3",
];

/// As in a command: the page is told why, and the diary notes it.
#[track_caller]
fn told<E: Into<Why>>(broke: Result<impl Sized, E>) {
    assert!(broke.map_err(Into::into).is_err());
}

struct Family {
    home: PathBuf,
    library: Library,
    id: BoxId,
    originals: PathBuf,
}

impl Family {
    fn at(pc: &Path) -> Self {
        let home = pc.join("Emmeline Marrowby");
        let library = Library::new(
            Place {
                boxes: home.join("Boxes of Quillhaven"),
                cache: home.join("cache"),
            },
            Vec::new(),
        );
        let text = A_BOX.replace("Wren", "Emmeline");
        let id = library.create(&text, now()).unwrap();
        let (originals, _) = library.folders(id).unwrap();
        Self {
            home,
            library,
            id,
            originals,
        }
    }

    fn has(&self, name: &str) -> PathBuf {
        let file = self.originals.join(name);
        fs::write(&file, "Tobias wrote this, and no camera").unwrap();
        file
    }
}

/// Of the boxes themselves.
fn boxes_break(family: &Family) {
    let Family { library, id, .. } = family;
    let today: OffsetDateTime = now();
    let text = A_BOX.replace("Wren", "Emmeline");
    let wrong = text.replace("\"seed\": 2026", "\"seed\": \"Quillhaven\"");
    told(library.save(*id, &wrong, today));
    let other = text.replace("3d7a1f52", "4d7a1f52");
    told(library.save(*id, &other, today));
    told(BoxId::parse("Emmeline"));
    let away = library.original(*id, "..\\Quillhaven.jpg");
    told(away);

    let of_tobias = library.create(&other.replace("Emmeline", "Tobias"), today);
    let of_tobias = of_tobias.unwrap();
    // The originals are in media/originals.
    let (originals, _) = library.folders(of_tobias).unwrap();
    let folder = originals.ancestors().nth(2).unwrap();
    fs::write(folder.join("project.json"), "{ \"Tobias\"").unwrap();
    let _ = fs::remove_dir_all(folder.join("backups"));
    told(library.open(of_tobias, today));
}

/// Of files, wherever they are.
fn files_break(family: &Family) {
    let Family { home, library, .. } = family;
    // Another program has the photo all to itself.
    let photo = family.has("Emmeline.jpg");
    let held = fs::File::options().read(true).share_mode(0).open(&photo);
    let songs = Songs::in_folder(home.join("songs"));
    let address = format!("box://localhost/{}/original/Emmeline.jpg", family.id);
    let asked = Request::get(address).body(Vec::new()).unwrap();
    let (hands, filming) = (Hands::new(None), Filming::new(None));
    let answer = files::answer(library, &hands, &filming, &songs, &asked);
    assert_eq!(answer.status(), StatusCode::NOT_FOUND);
    pieces::Work::of(home).done_with(&photo);
    drop(held);

    let why = Giving::default().photo(&photo, &NoHelper).unwrap_err();
    diary::note("a photo can't be given as it is", [why.into()]);
    told(hands.one_sound(12));
    let gone = home.join("For Emmeline (saving)");
    let named = give_name(&gone, home, "For Emmeline", &|| false, Duration::ZERO);
    told(named);
    told(report::put(&photo, "Emmeline"));
    let theirs = io::Error::other("Tobias has it open in Quillhaven");
    told(Err::<(), _>(theirs));
    let theirs = tauri::Error::from(io::Error::other("Emmeline's window"));
    told(Err::<(), _>(theirs));
}

/// Of movies and sounds, which FFmpeg says a lot about.
fn movies_break(family: &Family, ffmpeg: &Ffmpeg) {
    let Family { library, id, .. } = family;
    family.has("Quillhaven.mp4");
    let sound = family.has("Tobias.mp3");
    let to = family.home.join("Emmeline swims.mp4");
    let strips = Strips::new(Some(ffmpeg.clone()));
    let still = strips.scene_still(library, *id, "Quillhaven.mp4", 100, &|| false);
    assert!(still.is_none());

    let movies = Movies::new(Some(ffmpeg.clone()));
    let part = json!({ "name": "Quillhaven.mp4", "from": 0, "to": 2000 });
    let giver = Giver {
        well: &|| Ok(()),
        still: &|| Err(Why::asked_wrong("no still of it")),
        stopped: &|| false,
    };
    let part = serde_json::from_value(part).unwrap();
    told(movies.give(library, *id, &part, &to, &giver));
    let said = serde_json::from_value(json!({ "name": "Tobias.mp3" })).unwrap();
    told(movies.give_sound(library, *id, &said, &to, &|| false));
    told(messages::lasts(ffmpeg, &sound));
}

/// Of the page, which may say anything.
fn page_breaks() {
    for (what, kind) in [
        ("open", "SyntaxError"),
        ("save", "Emmeline"),
        ("song", "TypeError"),
        ("uncaught", "Unexpected token in Quillhaven"),
        ("Tobias", "Error"),
    ] {
        page_faults::tests::noted(json!({
            "what": what,
            "kind": kind,
            "trouble": "no room for Emmeline",
            "at": [["Quillhaven.js", 1, 2], ["index-Ab_1.js", 3, 4]],
        }));
    }
    page_faults::tests::noted(json!({ "what": "save", "at": [], "message": "Emmeline" }));
}

#[test]
fn nobody_can_be_known_from_the_diary_or_the_report() {
    let pc = tempfile::tempdir().unwrap();
    let file = pc.path().join("Quillhaven").join(diary::NAME);
    // The only test that begins the real one: what others break meanwhile is in it too.
    diary::begin(file.clone(), "1.2.3".into());

    let family = Family::at(pc.path());
    boxes_break(&family);
    files_break(&family);
    page_breaks();
    let built = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../ffmpeg/built");
    let ffmpeg = Ffmpeg::in_folder(&built);
    assert!(ffmpeg.is_some() || std::env::var_os("CI").is_none());
    let movies = ffmpeg.is_some_and(|ffmpeg| {
        movies_break(&family, &ffmpeg);
        true
    });
    let theirs = windows_core::Error::new(windows_core::HRESULT(-2), "Emmeline's microphone");
    diary::note("the microphone can't be allowed", [Fact::from(&theirs)]);
    diary::note_panic(Some(Location::caller()));
    diary::settle(Duration::from_secs(20));

    let faults = fs::read_to_string(&file).unwrap();
    let least = if movies { 20 } else { 15 };
    assert!(faults.lines().count() >= least, "{faults}");
    for one in [
        "it failed its check",
        "it is another box's",
        "not a name for a file",
        "nothing in it can be read",
        "a file can't be shown",
        // Another program has it.
        "(Windows 32)",
        "a photo can't be given as it is: it won't open",
        "a piece of a video stays for now",
        "a keepsake can't be given its name: NotFound (Windows 2)",
        "a box couldn't be opened: SyntaxError, index-Ab_1.js 3:4",
        "a change couldn't be saved: another kind of error",
        "Windows 0xfffffffe",
        "something in the app gave up",
    ] {
        assert!(faults.contains(one), "{one}\n{faults}");
    }
    if movies {
        for one in [
            "a scene has no still: FFmpeg refused",
            "a movie goes along as its still: FFmpeg refused",
            "a sound can't be measured: FFmpeg refused",
        ] {
            assert!(faults.contains(one), "{one}\n{faults}");
        }
    }

    let desktop = pc.path().join("desktop");
    let text = report::words("1.2.3", "Windows 11 (10.0.22631)", &faults, "");
    let name = report::put(&desktop, &text).unwrap();
    let report = fs::read_to_string(desktop.join(name).with_extension("txt")).unwrap();
    assert!(report.contains("it failed its check"));
    for text in [&faults, &report] {
        let text = text.to_lowercase();
        for name in NAMES {
            assert!(!text.contains(&name.to_lowercase()), "{name}\n{text}");
        }
    }
}
