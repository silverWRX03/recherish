//! Voices: kept while they are spoken, found after a power cut, and into the bin only when nobody needs them.

use std::cell::RefCell;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, Mutex};

use tempfile::TempDir;
use time::Duration;

use crate::disk::Disk;
use crate::testing::{
    EMMA, LIAM, NOW, Room, a_box, id, library_in, names_in, on_a_stick, place_in,
};
use crate::{Bin, Error, Library, Note, Recording, recorded_here, seconds_of};

/// The one print in Emma's box.
const PRINT: &str = "n1";

fn note(node: &str) -> Note {
    Note {
        node_id: node.to_owned(),
        after_ms: None,
        original_name: None,
    }
}

/// A quarter of a second in which each piece says something else.
fn piece(n: u8) -> Vec<u8> {
    [n, 1].repeat(12_000)
}

fn spoken(pieces: std::ops::Range<u8>) -> Vec<u8> {
    pieces.flat_map(piece).collect()
}

fn a_room() -> Room {
    let room = Room::new();
    room.library.create(&a_box("Emma"), NOW).unwrap();
    room
}

/// Emma's box with this voice on her photo.
fn with_voice(file: &str) -> String {
    let mut text: serde_json::Value = serde_json::from_str(&a_box("Emma")).unwrap();
    let stem = file.split('.').next().unwrap();
    let asset = serde_json::json!({
        "id": stem, "type": "audio", "path": format!("media/originals/{file}"), "dateSource": "unknown",
    });
    text["assets"].as_array_mut().unwrap().push(asset);
    text["nodes"][0]["back"]["voiceAssetId"] = stem.into();
    text.to_string()
}

fn say(library: &Library, pieces: std::ops::Range<u8>) -> String {
    let mut voice = library.begin_message(id(EMMA), &note(PRINT)).unwrap();
    for n in pieces {
        voice.add(&piece(n)).unwrap();
    }
    voice.finish().unwrap().unwrap().original.file_name
}

fn originals(room: &Room) -> Vec<String> {
    names_in(&room.boxes().join("Emma/media/originals"))
}

fn recording(room: &Room) -> Vec<String> {
    names_in(&room.boxes().join("Emma/media/recording"))
}

/// The sound in a WAV that says exactly what is in it.
fn sound_of(path: &Path) -> Vec<u8> {
    assert!(recorded_here(path), "{}", path.display());
    fs::read(path).unwrap().split_off(44)
}

/// Takes files one by one, as the Recycle Bin does.
struct ABin(PathBuf);

impl Bin for ABin {
    fn take(&self, file: &Path) -> io::Result<()> {
        fs::create_dir_all(&self.0)?;
        fs::rename(file, self.0.join(file.file_name().unwrap()))
    }
}

struct NoBin(RefCell<usize>);

impl Bin for NoBin {
    fn take(&self, _: &Path) -> io::Result<()> {
        *self.0.borrow_mut() += 1;
        Err(io::Error::other("this drive has no Recycle Bin"))
    }
}

#[test]
fn what_was_said_is_an_original_like_any_other() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    let mut voice = library.begin_message(emma, &note(PRINT)).unwrap();
    for n in 0..6 {
        voice.add(&piece(n)).unwrap();
    }
    let said = voice.finish().unwrap().unwrap();
    assert_eq!(said.note, note(PRINT));
    let name = said.original.file_name.clone();
    let path = library.original(emma, &name).unwrap();
    assert_eq!(sound_of(&path), spoken(0..6));
    assert!((seconds_of(said.original.size) - 1.5).abs() < 1e-9);
    assert_eq!(originals(&room), [name.as_str()]);
    assert_eq!(name, format!("a{}.wav", &said.original.content_hash[..20]));

    // Until the box is saved with it, it is found: the save may not get to happen.
    for _ in 0..2 {
        assert_eq!(library.messages_found(emma).unwrap()[0].note, note(PRINT));
    }
    library.save(emma, &a_box("Emma"), NOW).unwrap();
    assert_eq!(library.messages_found(emma).unwrap().len(), 1);
    library.save(emma, &with_voice(&name), NOW).unwrap();
    assert!(library.messages_found(emma).unwrap().is_empty());
    // Taken away after that, it doesn't come back by itself.
    library.save(emma, &a_box("Emma"), NOW).unwrap();
    assert!(library.messages_found(emma).unwrap().is_empty());
    assert_eq!(names_in(&room.boxes().join("Emma/media")), ["originals"]);
}

#[test]
fn nothing_said_and_leaving_off_leave_nothing() {
    let room = a_room();
    let begin = || room.library.begin_message(id(EMMA), &note(PRINT));
    assert_eq!(begin().unwrap().finish().unwrap(), None);
    let mut voice = begin().unwrap();
    voice.add(&piece(0)).unwrap();
    assert!(voice.add(&[1]).is_err(), "half a sample");
    voice.leave_off();
    assert!(recording(&room).is_empty() && originals(&room).is_empty());
    let nobody = room.library.begin_message(id(LIAM), &note(PRINT));
    assert!(matches!(nobody, Err(Error::NoSuchBox)));
}

#[test]
fn whoever_is_speaking_is_left_alone() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    let mut voice = library.begin_message(emma, &note(PRINT)).unwrap();
    voice.add(&piece(0)).unwrap();
    library.sweep();
    assert!(library.messages_found(emma).unwrap().is_empty());
    library.save(emma, &a_box("Emma"), NOW).unwrap();
    let bin = ABin(room.dir.path().join("bin"));
    assert!(library.close(emma, &bin).unwrap().is_empty());
    voice.add(&piece(1)).unwrap();
    let said = voice.finish().unwrap().unwrap().original.file_name;
    let path = library.original(emma, &said).unwrap();
    assert_eq!(sound_of(&path), spoken(0..2));
}

#[test]
fn a_box_can_be_thrown_away_once_the_voice_is_let_go() {
    let room = a_room();
    let bin = room.dir.path().join("bin");
    let mut voice = room.library.begin_message(id(EMMA), &note(PRINT)).unwrap();
    voice.add(&piece(0)).unwrap();
    drop(voice);
    let whole = ABin(bin.clone());
    room.library.throw_away(id(EMMA), &whole).unwrap();
    // And should they want it back, the voice is there too.
    fs::rename(bin.join("Emma"), room.boxes().join("Emma")).unwrap();
    assert_eq!(room.library.messages_found(id(EMMA)).unwrap().len(), 1);
}

/// What a power cut can leave: the WAV says what is good, and more or less of it is there.
#[test]
fn a_wav_that_was_broken_off_is_believed() {
    type Break = fn(&mut Vec<u8>);
    let cases: [(&str, Break, Option<Vec<u8>>); 6] = [
        ("as it was", |_| {}, Some(spoken(0..4))),
        (
            "more behind it, never said to be good",
            |wav| wav.extend([0x55; 3001]),
            Some(spoken(0..4)),
        ),
        (
            "less than it says",
            |wav| wav.truncate(44 + 24_001),
            Some(spoken(0..1)),
        ),
        (
            "its head is gone",
            |wav| wav[..44].fill(0),
            Some(spoken(0..4)),
        ),
        ("only its head", |wav| wav.truncate(44), None),
        ("nothing at all", Vec::clear, None),
    ];
    for (what, break_it, left) in cases {
        let room = a_room();
        let (library, emma) = (&room.library, id(EMMA));
        let mut voice = library.begin_message(emma, &note(PRINT)).unwrap();
        for n in 0..4 {
            voice.add(&piece(n)).unwrap();
        }
        drop(voice);
        let folder = room.boxes().join("Emma/media/recording");
        let wav = names_in(&folder).into_iter().find(|n| n.ends_with(".wav"));
        let wav = folder.join(wav.unwrap());
        let mut bytes = fs::read(&wav).unwrap();
        break_it(&mut bytes);
        fs::write(&wav, bytes).unwrap();

        library.sweep();
        let found = library.messages_found(emma).unwrap();
        let sounds: Vec<_> = found
            .iter()
            .map(|m| sound_of(&library.original(emma, &m.original.file_name).unwrap()))
            .collect();
        assert_eq!(sounds, Vec::from_iter(left), "{what}");
        assert!(found.iter().all(|m| m.note == note(PRINT)), "{what}");
        assert_eq!(recording(&room).len(), found.len(), "{what}");
    }
}

#[test]
fn on_a_full_disk_what_was_said_until_then_stays() {
    for refuse_at in 0.. {
        let dir = TempDir::new().unwrap();
        library_in(dir.path()).create(&a_box("Emma"), NOW).unwrap();
        let steps = Arc::new(AtomicUsize::new(0));
        let count = Arc::clone(&steps);
        // Full from that step on, for as long as they speak.
        let hook = move |_: &str| match count.fetch_add(1, Ordering::SeqCst) >= refuse_at {
            true => Err(io::ErrorKind::StorageFull.into()),
            false => Ok(()),
        };
        let disk = Disk {
            hook: Some(Arc::new(hook)),
            ..Disk::default()
        };
        let library = Library::on(disk, place_in(dir.path()), Vec::new());
        let mut kept = 0;
        let mut speak = || -> Result<Recording, Error> {
            let mut voice = library.begin_message(id(EMMA), &note(PRINT))?;
            for n in 0..4 {
                if let Err(why) = voice.add(&piece(n)) {
                    assert!(matches!(why, Error::NoRoom), "{why:?}");
                    break;
                }
                kept += 1;
            }
            Ok(voice)
        };
        let voice = speak();
        let after = library_in(dir.path());
        if let Ok(voice) = voice {
            // The hook refuses steps that need no room, too: then it is finished the next time.
            let _ = voice.finish();
        } else {
            assert!(after.messages_found(id(EMMA)).unwrap().is_empty());
            continue;
        }
        let found = after.messages_found(id(EMMA)).unwrap();
        let sounds: Vec<_> = found
            .iter()
            .map(|m| sound_of(&after.original(id(EMMA), &m.original.file_name).unwrap()))
            .collect();
        let expected = (kept > 0).then(|| spoken(0..kept));
        assert_eq!(sounds, Vec::from_iter(expected), "refused at {refuse_at}");
        if steps.load(Ordering::SeqCst) < refuse_at {
            assert!(kept == 4 && refuse_at > 20);
            return;
        }
    }
}

#[test]
fn a_voice_over_the_show_is_found_with_its_place() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    let bin = ABin(room.dir.path().join("bin"));
    // The second began before the first photo came.
    for (n, node, after_ms) in [(0, PRINT, 2500), (2, "", 400)] {
        let place = Note {
            after_ms: Some(after_ms),
            ..note(node)
        };
        let mut voice = library.begin_message(emma, &place).unwrap();
        voice.add(&piece(n)).unwrap();
        // The power goes.
        drop(voice);
        let found = library.messages_found(emma).unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].note, place);
        // Laid over the show, and taken away again before the box was ever saved with it.
        let name = found[0].original.file_name.clone();
        assert_eq!(library.close(emma, &bin).unwrap(), [name]);
        assert!(library.messages_found(emma).unwrap().is_empty());
    }
    // One on a back says nothing of a show, as before there were any.
    let text = serde_json::to_string(&note(PRINT)).unwrap();
    assert_eq!(text, r#"{"nodeId":"n1"}"#);
}

#[test]
fn what_was_replaced_goes_into_the_bin_when_the_box_is_closed() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    let bin = ABin(room.dir.path().join("bin"));
    let first = say(library, 0..2);
    library.save(emma, &with_voice(&first), NOW).unwrap();
    let second = say(library, 2..4);
    library.save(emma, &with_voice(&second), NOW).unwrap();
    // Said, and taken away again before the box was ever saved with it.
    let third = say(library, 4..6);
    library.save(emma, &with_voice(&second), NOW).unwrap();
    let folder = room.boxes().join("Emma/media/originals");
    fs::write(folder.join("Grandma.mp3"), "theirs").unwrap();
    fs::write(folder.join("a0123456789abcdef0123.jpg"), "a photo").unwrap();

    let none = NoBin(RefCell::new(0));
    assert!(library.close(emma, &none).unwrap().is_empty());
    assert_eq!((none.0.take(), originals(&room).len()), (2, 5));

    let mut gone = library.close(emma, &bin).unwrap();
    gone.sort();
    let mut expected = [first, third];
    expected.sort();
    assert_eq!(gone, expected);
    assert_eq!(names_in(&bin.0), expected);
    let mut left = [
        "Grandma.mp3".to_owned(),
        "a0123456789abcdef0123.jpg".to_owned(),
        second,
    ];
    left.sort();
    assert_eq!(originals(&room), left);
    assert!(library.close(emma, &bin).unwrap().is_empty());
}

/// Windows asks whether it may, and nobody answers for a while.
struct SlowBin {
    bin: ABin,
    asks: Sender<()>,
    answer: Mutex<Receiver<()>>,
}

impl Bin for SlowBin {
    fn take(&self, file: &Path) -> io::Result<()> {
        self.asks.send(()).unwrap();
        self.answer.lock().unwrap().recv().unwrap();
        self.bin.take(file)
    }
}

#[test]
fn while_windows_asks_only_the_very_same_sound_waits() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    let first = say(library, 0..2);
    library.save(emma, &with_voice(&first), NOW).unwrap();
    let second = say(library, 2..4);
    library.save(emma, &with_voice(&second), NOW).unwrap();

    let (asks, asked) = channel();
    let (answers, answer) = channel();
    let slow = SlowBin {
        bin: ABin(room.dir.path().join("bin")),
        asks,
        answer: Mutex::new(answer),
    };
    let (did, done) = channel();
    let long = std::time::Duration::from_secs(20);
    std::thread::scope(|all| {
        let closing = all.spawn(|| library.close(emma, &slow).unwrap());
        asked.recv_timeout(long).unwrap();

        // Somebody says something else, and the box is opened again.
        let other = did.clone();
        all.spawn(move || {
            let third = say(library, 4..6);
            assert_eq!(library.messages_found(emma).unwrap().len(), 1);
            other.send(third).unwrap();
        });
        let third = done.recv_timeout(long);

        // The one that is just going is brought in again.
        let same = did.clone();
        all.spawn(move || same.send(say(library, 0..2)).unwrap());
        let too_soon = done.recv_timeout(std::time::Duration::from_millis(500));

        // Nothing is asserted before the answer is there, or a failure would wait for it for good.
        answers.send(()).unwrap();
        let again = done.recv_timeout(long).unwrap();
        assert_eq!(closing.join().unwrap(), std::slice::from_ref(&first));
        assert!(third.is_ok(), "saying something else waited for the bin");
        assert!(too_soon.is_err());
        assert_eq!(again, first);
    });
    assert!(originals(&room).contains(&first));
    assert_eq!(names_in(&slow.bin.0), [first]);
}

#[test]
fn a_message_an_earlier_copy_of_the_box_names_stays() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    let bin = ABin(room.dir.path().join("bin"));
    let first = say(library, 0..2);
    let later = NOW + Duration::minutes(20);
    library.save(emma, &with_voice(&first), later).unwrap();
    library.save(emma, &a_box("Emma"), later).unwrap();
    assert!(library.close(emma, &bin).unwrap().is_empty());

    // The box's own file is damaged one day, and the earlier copy opens with the voice it had.
    fs::write(room.boxes().join("Emma/project.json"), "{").unwrap();
    assert!(library.close(emma, &bin).unwrap().is_empty());
    let opened = library.open(emma, later).unwrap();
    assert!(opened.project_json.contains(&first));
    assert!(library.original(emma, &first).is_ok());
}

#[test]
fn a_message_for_a_photo_that_is_not_there_is_never_thrown_away() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    let mut voice = library.begin_message(emma, &note("n7")).unwrap();
    voice.add(&piece(0)).unwrap();
    drop(voice);
    let bin = ABin(room.dir.path().join("bin"));
    for _ in 0..2 {
        assert_eq!(library.messages_found(emma).unwrap()[0].note, note("n7"));
        assert!(library.close(emma, &bin).unwrap().is_empty());
    }
}

/// The PC stopped before the box was saved, and the next time the page never came to ask.
#[test]
fn a_message_nobody_has_heard_of_stays_when_the_box_is_closed() {
    let room = a_room();
    let bin = ABin(room.dir.path().join("bin"));
    let said = say(&room.library, 0..2);
    let again = library_in(room.dir.path());
    assert!(again.close(id(EMMA), &bin).unwrap().is_empty());
    let found = again.messages_found(id(EMMA)).unwrap();
    assert_eq!(found[0].original.file_name, said);
    // Now they have, and took it away.
    assert_eq!(again.close(id(EMMA), &bin).unwrap(), [said]);
}

#[test]
fn a_recording_somebody_has_comes_in_as_it_is() {
    let room = a_room();
    let (library, emma) = (&room.library, id(EMMA));
    let mut from = note(PRINT);
    from.original_name = Some("Voicemail from Grandma.amr".to_owned());
    let bring = |note, bytes: &[u8]| library.bring_sound(emma, note, &mut { bytes }, "amr");
    let brought = bring(Some(&from), b"hello dear").unwrap();
    assert!(brought.file_name.ends_with(".amr") && !brought.already_there);
    let found = library.messages_found(emma).unwrap();
    assert_eq!(
        (&found[0].note, &found[0].original.content_hash),
        (&from, &brought.content_hash)
    );
    // A song belongs to no photo, and nobody has to find it.
    let song = bring(None, b"their song").unwrap();
    assert_eq!(library.messages_found(emma).unwrap().len(), 1);
    assert!(library.original(emma, &song.file_name).is_ok());
}

#[test]
fn a_box_brought_from_elsewhere_brings_what_was_being_said() {
    let room = Room::new();
    let stick = on_a_stick(&room.dir.path().join("stick"), &a_box("Emma"));
    let there = Library::new(
        crate::Place {
            boxes: room.dir.path().join("stick"),
            cache: room.dir.path().join("their cache"),
        },
        Vec::new(),
    );
    let mut voice = there.begin_message(id(EMMA), &note(PRINT)).unwrap();
    voice.add(&piece(3)).unwrap();
    drop(voice);
    room.library.copy_in(&stick).unwrap();
    let found = room.library.messages_found(id(EMMA)).unwrap();
    let path = room
        .library
        .original(id(EMMA), &found[0].original.file_name);
    assert_eq!(sound_of(&path.unwrap()), piece(3));
}
