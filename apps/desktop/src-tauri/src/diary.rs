//! A small diary of faults, beside the settings: what broke, when, and in which version. It is for whoever helps when
//! something goes wrong, and stays on the PC unless they give it to somebody (`report.rs`).
//!
//! Never a name, a file, a folder, a place or a word of theirs. Nothing is looked for and taken out: what could hold
//! one doesn't fit in. A fault is a phrase of ours and a few [`Fact`]s, and there is no way to make one of those from
//! what an error says of itself.

use std::collections::HashMap;
use std::fmt;
use std::fs;
use std::io::{self, Write};
use std::panic::Location;
use std::path::PathBuf;
use std::sync::OnceLock;
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::thread;
use std::time::Duration;

use boxes::{Error, OffsetDateTime};
use recherish_ffmpeg::Failed;

use crate::boxes_on_pc::now;

/// Its name, beside `settings.json`.
pub const NAME: &str = "faults.txt";
/// More than anybody reads, and no more than an e-mail takes along.
const LARGEST: u64 = 1024 * 1024;
/// So many lines about one kind of fault, until Recherish is opened again: enough to see what is the same each time.
const LINES: u32 = 50;
/// How many may wait to be written down. Any more at once are left out.
const WAITING: usize = 256;

/// Something about a fault that can't hold a name or a word of theirs. Nobody outside this file can make one from
/// free text, and it should stay like that.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Fact(Kind);

#[derive(Clone, Debug, PartialEq, Eq)]
enum Kind {
    Word(&'static str),
    Count(&'static str, u64),
    /// What was being done, what kind of trouble Rust calls it, and Windows' own number for it.
    Disk(&'static str, io::ErrorKind, Option<i32>),
    /// What other parts of Windows answer, written as they are looked up: 0x80070005.
    Windows(i32),
    /// Where in the app.
    Rust(String, u32),
    /// Where in the page.
    Script(&'static str, u32, u32),
}

impl Fact {
    pub const fn word(ours: &'static str) -> Self {
        Self(Kind::Word(ours))
    }

    pub const fn count(of: &'static str, many: u64) -> Self {
        Self(Kind::Count(of, many))
    }

    /// `script` is one of our own files: nothing the page says of itself (`page_faults.rs`).
    pub const fn in_script(script: &'static str, line: u32, column: u32) -> Self {
        Self(Kind::Script(script, line, column))
    }

    fn disk(doing: &'static str, e: &io::Error) -> Self {
        Self(Kind::Disk(doing, e.kind(), e.raw_os_error()))
    }

    /// A place in the source, as the compiler wrote it down.
    fn of_place(place: &Location<'_>) -> Self {
        Self(Kind::Rust(in_source(place.file()), place.line()))
    }
}

/// In other people's libraries a place begins with the folders of the PC the app was built on. Those are nobody's
/// business either.
fn in_source(file: &str) -> String {
    let file = file.replace('\\', "/");
    // The registry has one more folder, for where its libraries come from.
    let of_library = file
        .split_once("/registry/src/")
        .and_then(|(_, rest)| rest.split_once('/'))
        .or_else(|| file.split_once("/library/"))
        .map(|(_, rest)| rest.to_owned());
    of_library.unwrap_or_else(|| match file.contains(':') || file.starts_with('/') {
        true => "elsewhere".to_owned(),
        false => file,
    })
}

impl fmt::Display for Fact {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match &self.0 {
            Kind::Word(word) => f.write_str(word),
            Kind::Count(of, many) => write!(f, "{of} {many}"),
            Kind::Disk(doing, kind, number) => {
                if !doing.is_empty() {
                    write!(f, "{doing}: ")?;
                }
                write!(f, "{kind:?}")?;
                number.map_or(Ok(()), |n| write!(f, " (Windows {n})"))
            }
            Kind::Windows(number) => write!(f, "Windows {number:#010x}"),
            Kind::Rust(file, line) => write!(f, "{file} {line}"),
            Kind::Script(file, line, column) => write!(f, "{file} {line}:{column}"),
        }
    }
}

impl From<&io::Error> for Fact {
    fn from(e: &io::Error) -> Self {
        Self::disk("", e)
    }
}

impl From<&windows_core::Error> for Fact {
    fn from(e: &windows_core::Error) -> Self {
        Self(Kind::Windows(e.code().0))
    }
}

impl From<&Error> for Fact {
    fn from(e: &Error) -> Self {
        Self::word(match e {
            Error::Io { doing, source } => return Self::disk(doing, source),
            Error::NotRecycled(source) => return Self::disk("the Recycle Bin", source),
            Error::Newer(version) => {
                return Self::count("from a newer Recherish, version", *version);
            }
            Error::NotAnId => "not a box's id",
            Error::NotAName => "not a name for a file",
            Error::NoSuchBox => "no such box",
            Error::NoSuchFile => "no such file",
            Error::NotABox => "not a box",
            Error::AlreadyHere => "already here",
            // What was wrong with it is theirs: it may be said in words that are in the box.
            Error::Invalid(_) => "it failed its check",
            Error::Damaged(_) => "nothing in it can be read",
            Error::AnotherBox => "it is another box's",
            Error::WrongFingerprint => "not what its name says",
            Error::Link => "a link out of the box",
            Error::NoRoom => "no room",
            Error::Away => "its drive is away",
        })
    }
}

impl From<&Failed> for Fact {
    fn from(why: &Failed) -> Self {
        Self::word(match why {
            Failed::NotStarted(source) => return Self::disk("getting FFmpeg ready", source),
            Failed::Stopped => "FFmpeg was stopped",
            Failed::TooLong => "FFmpeg took too long",
            // What it says holds the file's name.
            Failed::Refused(_) => "FFmpeg refused",
        })
    }
}

impl From<recherish_indexer::Why> for Fact {
    fn from(why: recherish_indexer::Why) -> Self {
        use recherish_indexer::Why;
        Self::word(match why {
            Why::Damaged => "damaged",
            Why::Unreadable => "unreadable",
            Why::TooLarge => "too large",
            Why::WontOpen => "it won't open",
            Why::TooLong => "it took too long",
            Why::Later => "a kind for later",
            Why::OtherKind => "another kind",
            Why::ZipInZip => "a zip in a zip",
            Why::Zip => "a zip that won't open",
            Why::Folder => "a folder that won't open",
        })
    }
}

impl From<&tauri::Error> for Fact {
    fn from(e: &tauri::Error) -> Self {
        Self::word(match e {
            tauri::Error::Io(source) => return source.into(),
            tauri::Error::Runtime(_) => "its window",
            tauri::Error::WindowNotFound => "no such window",
            tauri::Error::UnknownPath => "a folder of Windows' own",
            _ => "Tauri",
        })
    }
}

struct Entry {
    at: OffsetDateTime,
    what: &'static str,
    facts: Vec<Fact>,
}

enum Told {
    Fault(Entry),
    /// Everything before this is written down.
    Settled(SyncSender<()>),
}

static DIARY: OnceLock<SyncSender<Told>> = OnceLock::new();

/// From now on faults are written down in `file`. Before, and if it can't be begun, they are only let go of.
pub fn begin(file: PathBuf, version: String) {
    let (tell, told) = sync_channel(WAITING);
    let book = Book::new(file, version, LARGEST);
    let writing = thread::Builder::new().name("diary".into());
    if writing.spawn(move || book.keep(&told)).is_ok() {
        let _ = DIARY.set(tell);
    }
}

/// Notes a fault: `what` broke, in our own words. It never waits, and nothing that goes wrong with it is said: a diary
/// must not be one more thing that breaks.
pub fn note<const N: usize>(what: &'static str, facts: [Fact; N]) {
    note_all(what, facts.into());
}

pub fn note_all(what: &'static str, facts: Vec<Fact>) {
    if let Some(diary) = DIARY.get() {
        let at = now();
        let _ = diary.try_send(Told::Fault(Entry { at, what, facts }));
    }
}

/// Waits until all that was noted is on the disk, but no longer than this.
pub fn settle(at_most: Duration) {
    let (done, wait) = sync_channel(1);
    if let Some(diary) = DIARY.get()
        && diary.try_send(Told::Settled(done)).is_ok()
    {
        let _ = wait.recv_timeout(at_most);
    }
}

/// Something in the app gave up. Only where is noted: what it says may be about anything.
pub fn note_panic(place: Option<&Location<'_>>) {
    let facts = place.map(Fact::of_place).into_iter().collect();
    note_all("something in the app gave up", facts);
    // The app may end with it.
    settle(Duration::from_millis(500));
}

struct Book {
    file: PathBuf,
    version: String,
    largest: u64,
    /// How often each has been noted since the app was opened, with all its facts.
    times: HashMap<String, u32>,
    lines: HashMap<&'static str, u32>,
}

impl Book {
    fn new(file: PathBuf, version: String, largest: u64) -> Self {
        Self {
            file,
            version,
            largest,
            times: HashMap::new(),
            lines: HashMap::new(),
        }
    }

    fn keep(mut self, told: &Receiver<Told>) {
        for one in told {
            match one {
                Told::Fault(entry) => {
                    if let Some(line) = self.line(&entry) {
                        let _ = self.write(&line);
                    }
                }
                Told::Settled(done) => {
                    let _ = done.send(());
                }
            }
        }
    }

    /// What to write about it. What happens again and again is written the first, the tenth, the hundredth time.
    fn line(&mut self, Entry { at, what, facts }: &Entry) -> Option<String> {
        let lines = self.lines.entry(what).or_default();
        let facts: Vec<_> = facts.iter().map(Fact::to_string).collect();
        let mut said = (*what).to_owned();
        if !facts.is_empty() {
            said = format!("{said}: {}", facts.join(", "));
        }
        // Once there are enough lines about it, others like it aren't even counted.
        if *lines >= LINES && !self.times.contains_key(&said) {
            return None;
        }
        let times = self.times.entry(said.clone()).or_default();
        *times = times.saturating_add(1);
        if *lines >= LINES || !is_round(*times) {
            return None;
        }
        *lines += 1;
        let times = match *times {
            1 => String::new(),
            n => format!(" ({n} times)"),
        };
        let more = if *lines == LINES {
            " (no more of these are noted)"
        } else {
            ""
        };
        // No difference to Greenwich: that would say where in the world they live.
        let (y, m, d) = (at.year(), u8::from(at.month()), at.day());
        let (hour, min, sec) = (at.hour(), at.minute(), at.second());
        let version = &self.version;
        Some(format!(
            "{y:04}-{m:02}-{d:02} {hour:02}:{min:02}:{sec:02}  {version}  {said}{times}{more}\r\n"
        ))
    }

    fn write(&self, line: &str) -> io::Result<()> {
        if let Some(folder) = self.file.parent() {
            fs::create_dir_all(folder)?;
        }
        let long = fs::metadata(&self.file).map_or(0, |it| it.len());
        if long + line.len() as u64 > self.largest {
            self.cut()?;
        }
        let mut file = fs::File::options()
            .create(true)
            .append(true)
            .open(&self.file)?;
        file.write_all(line.as_bytes())
    }

    /// Lets the older half go.
    fn cut(&self) -> io::Result<()> {
        let all = fs::read(&self.file)?;
        let half = usize::try_from(self.largest / 2).unwrap_or(usize::MAX);
        let newest = &all[all.len().saturating_sub(half)..];
        // From the beginning of a line.
        let begins = newest.iter().position(|b| *b == b'\n').map_or(0, |n| n + 1);
        let new = self.file.with_extension("new");
        fs::write(&new, &newest[begins..])?;
        fs::rename(&new, &self.file)
    }
}

/// 1, 10, 100, and so on.
fn is_round(n: u32) -> bool {
    n.checked_ilog10()
        .is_some_and(|zeros| n == 10_u32.pow(zeros))
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use boxes::BoxId;

    use super::*;

    fn book(file: &Path, largest: u64) -> Book {
        Book::new(file.to_owned(), "1.2.3".into(), largest)
    }

    fn entry(what: &'static str, facts: Vec<Fact>) -> Entry {
        let at = OffsetDateTime::from_unix_timestamp(1_798_146_845).unwrap();
        Entry { at, what, facts }
    }

    /// Notes it, as the diary's own thread does.
    fn noted(book: &mut Book, what: &'static str, facts: Vec<Fact>) {
        if let Some(line) = book.line(&entry(what, facts)) {
            book.write(&line).unwrap();
        }
    }

    fn read(file: &Path) -> String {
        fs::read_to_string(file).unwrap()
    }

    #[test]
    fn says_when_in_which_version_and_what_broke() {
        let home = tempfile::tempdir().unwrap();
        // The app's own folder may not be there yet.
        let file = home.path().join("app").join(NAME);
        let mut book = book(&file, LARGEST);
        noted(&mut book, "a thing broke", vec![]);
        let refused = io::Error::from_raw_os_error(5);
        let facts = vec![
            (&refused).into(),
            Fact::count("picture", 12),
            Fact::word("our own"),
            Fact::in_script("index-Ab1.js", 3, 4056),
            Fact(Kind::Windows(-2_147_024_891)),
        ];
        noted(&mut book, "another broke", facts);
        assert_eq!(
            read(&file),
            "2026-12-24 21:14:05  1.2.3  a thing broke\r\n\
             2026-12-24 21:14:05  1.2.3  another broke: PermissionDenied (Windows 5), picture 12, our own, \
             index-Ab1.js 3:4056, Windows 0x80070005\r\n"
        );
    }

    #[test]
    fn says_what_was_being_done_but_nothing_an_error_tells() {
        let theirs = || "C:\\Photos\\Emmeline in Quillhaven.jpg".to_owned();
        let said = |fact: Fact| fact.to_string();
        let io = || io::Error::other(theirs());
        assert_eq!(said((&io()).into()), "Other");
        let source = io();
        let doing = "reading the box";
        assert_eq!(
            said((&Error::Io { doing, source }).into()),
            "reading the box: Other"
        );
        assert_eq!(
            said((&Error::NotRecycled(io())).into()),
            "the Recycle Bin: Other"
        );
        assert_eq!(
            said((&Error::Invalid(vec![theirs()])).into()),
            "it failed its check"
        );
        assert_eq!(
            said((&Error::Damaged(vec![theirs()])).into()),
            "nothing in it can be read"
        );
        assert_eq!(said((&Failed::Refused(theirs())).into()), "FFmpeg refused");
        assert_eq!(
            said((&Failed::NotStarted(io())).into()),
            "getting FFmpeg ready: Other"
        );
        assert_eq!(said((&tauri::Error::Io(io())).into()), "Other");
        let e = windows_core::Error::new(windows_core::HRESULT(5), theirs());
        assert_eq!(said((&e).into()), "Windows 0x00000005");
        assert!(BoxId::parse("Emmeline").is_err_and(|e| said((&e).into()) == "not a box's id"));
    }

    #[test]
    fn of_a_place_in_the_source_it_keeps_no_folder_of_the_pc_it_was_built_on() {
        let here = Fact::of_place(Location::caller()).to_string();
        assert!(
            here.contains("src/diary.rs ") && !here.contains(':'),
            "{here}"
        );
        for (file, kept) in [
            (
                "apps\\desktop\\src-tauri\\src\\adding.rs",
                "apps/desktop/src-tauri/src/adding.rs",
            ),
            (
                "C:\\Users\\Emmeline\\.cargo\\registry\\src\\index.crates.io-19\\image-0.25.8\\src\\jpeg.rs",
                "image-0.25.8/src/jpeg.rs",
            ),
            (
                "/rustc/4a4ef4/library\\core\\src\\option.rs",
                "core/src/option.rs",
            ),
            ("D:\\Emmeline\\elsewhere.rs", "elsewhere"),
            ("/home/emmeline/other.rs", "elsewhere"),
        ] {
            assert_eq!(in_source(file), kept);
        }
    }

    #[test]
    fn what_happens_again_and_again_takes_a_few_lines() {
        let home = tempfile::tempdir().unwrap();
        let file = home.path().join(NAME);
        let mut book = book(&file, LARGEST);
        for _ in 0..12_345 {
            noted(&mut book, "a file can't be read", vec![Fact::word("held")]);
        }
        let ends: Vec<_> = read(&file)
            .lines()
            .map(|line| line.split_once("  1.2.3  ").unwrap().1.to_owned())
            .collect();
        let held = "a file can't be read: held";
        let times = |n| format!("{held} ({n} times)");
        let all = [
            held.to_owned(),
            times(10),
            times(100),
            times(1000),
            times(10_000),
        ];
        assert_eq!(ends, all);

        // Nor when each is a little different.
        for n in 0..10_000 {
            noted(
                &mut book,
                "a picture is missing",
                vec![Fact::count("picture", n)],
            );
        }
        let text = read(&file);
        let pictures = text.lines().filter(|line| line.contains("a picture"));
        assert_eq!(pictures.count(), LINES as usize);
        assert!(text.ends_with("picture 49 (no more of these are noted)\r\n"));
        assert!(book.times.len() < 100);
    }

    #[test]
    fn at_its_largest_the_older_half_goes() {
        let home = tempfile::tempdir().unwrap();
        let file = home.path().join(NAME);
        let largest = 4096;
        for run in 0..200 {
            // Opened again and again, as nothing is counted from one time to the next.
            let mut book = book(&file, largest);
            noted(&mut book, "a thing broke", vec![Fact::count("run", run)]);
            assert!(fs::metadata(&file).unwrap().len() <= largest);
        }
        let text = read(&file);
        let runs: Vec<_> = text
            .lines()
            .map(|line| line.rsplit_once(' ').unwrap().1.parse::<u64>().unwrap())
            .collect();
        // Whole lines, none missing in between, up to the newest.
        let first = runs[0];
        assert!(first > 0);
        assert_eq!(runs, (first..200).collect::<Vec<_>>());
        assert!(text.len() as u64 > largest / 3);
        assert!(!file.with_extension("new").exists());
    }

    #[test]
    fn a_diary_that_cant_be_written_is_let_be() {
        let home = tempfile::tempdir().unwrap();
        // Its folder can't be made, or something else has its name.
        let no_folder = home.path().join("taken").join(NAME);
        fs::write(home.path().join("taken"), "a file").unwrap();
        let a_folder = home.path().join(NAME);
        fs::create_dir(&a_folder).unwrap();
        for file in [no_folder, a_folder] {
            let (tell, told) = sync_channel(WAITING);
            for _ in 0..3 {
                tell.send(Told::Fault(entry("a thing broke", vec![])))
                    .unwrap();
            }
            let (done, wait) = sync_channel(1);
            tell.send(Told::Settled(done)).unwrap();
            drop(tell);
            book(&file, LARGEST).keep(&told);
            assert!(wait.try_recv().is_ok());
        }
    }

    #[test]
    fn nothing_waits_for_it() {
        // Nobody writes: more than fit are let go of.
        let (tell, _told) = sync_channel(2);
        let sent = (0..5).filter(|_| {
            let one = Told::Fault(entry("a thing broke", vec![]));
            tell.try_send(one).is_ok()
        });
        assert_eq!(sent.count(), 2);
    }
}
