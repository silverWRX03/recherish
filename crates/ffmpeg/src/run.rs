//! Starting it, listening to it, and ending it.

use std::ffi::OsString;
use std::io::{self, Read, Write};
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::SeqCst};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::thread::{self, JoinHandle, Thread};
use std::time::{Duration, Instant};

use windows_sys::Win32::System::Threading::{
    BELOW_NORMAL_PRIORITY_CLASS, CREATE_NO_WINDOW, NORMAL_PRIORITY_CLASS,
};

use crate::job;

/// How often it is asked whether it is done, and whoever wants it whether they still do.
const LOOK_AGAIN: Duration = Duration::from_millis(15);
/// After standing still for so long it hangs.
const HANGS: Duration = Duration::from_secs(4 * 60);
/// It gets on if it has worked for as much as this. One that hangs still looks at the clock now and then.
const A_LITTLE: Duration = Duration::from_millis(100);
const A_MOMENT: Duration = Duration::from_secs(1);
/// As much of its complaints as is worth keeping.
const COMPLAINTS: usize = 4096;

/// Whose turn it is when the PC has more to do than it can.
#[derive(Clone, Copy, Debug)]
pub(crate) enum Turn {
    /// Its own, like any other program's: a short look at a file, and somebody is waiting for it.
    Now,
    /// Everybody else's first: all that takes long.
    After,
}

/// Why nothing came of it.
#[derive(Debug)]
pub enum Failed {
    /// It couldn't be started.
    NotStarted(io::Error),
    /// Whoever wanted it doesn't any more.
    Stopped,
    /// It took too long.
    TooLong,
    /// It couldn't do it, and this is what it said. For the log, never for the screen.
    Refused(String),
}

/// Runs one of its programs to the end and gives what it wrote.
pub(crate) fn run(
    program: &Path,
    how: impl IntoIterator<Item = OsString>,
    turn: Turn,
    patience: Duration,
    stopped: &dyn Fn() -> bool,
) -> Result<Vec<u8>, Failed> {
    let mut all = Vec::new();
    run_and_take(program, how, turn, patience, stopped, &mut |bit| {
        all.extend_from_slice(bit);
    })?;
    Ok(all)
}

/// The same, but what it writes is taken bit by bit as it comes, and nothing of it is kept.
pub(crate) fn run_and_take(
    program: &Path,
    how: impl IntoIterator<Item = OsString>,
    turn: Turn,
    patience: Duration,
    stopped: &dyn Fn() -> bool,
    take: &mut (dyn FnMut(&[u8]) + Send),
) -> Result<(), Failed> {
    let how: Vec<OsString> = how.into_iter().collect();
    let names = names_in(&how);
    let mut child = start(program, how, turn)?;

    // Both are read as they come: a full pipe would hold it up for ever.
    let (out, err) = (child.stdout.take(), child.stderr.take());
    let (ended, complaints) = thread::scope(|s| {
        s.spawn(|| take_all(out, take));
        let complaints = s.spawn(|| last_of(err));
        let ended = wait(&mut child, patience, stopped);
        if ended.is_err() {
            job::end(&mut child);
            let _ = child.wait();
        }
        (ended, complaints.join().unwrap_or_default())
    });
    if ended? {
        Ok(())
    } else {
        Err(Failed::Refused(without(&names, &complaints)))
    }
}

fn start(
    program: &Path,
    how: impl IntoIterator<Item = OsString>,
    turn: Turn,
) -> Result<Child, Failed> {
    let priority = match turn {
        Turn::Now => NORMAL_PRIORITY_CLASS,
        Turn::After => BELOW_NORMAL_PRIORITY_CLASS,
    };
    let child = Command::new(program)
        .args(how)
        // This would have it write a report into whatever folder it is in.
        .env_remove("FFREPORT")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(CREATE_NO_WINDOW | priority)
        .spawn()
        .map_err(Failed::NotStarted)?;
    job::end_with_us(&child);
    Ok(child)
}

/// FFmpeg at work on something that is handed to it bit by bit. Let go of before it is finished, it ends.
pub struct Pressing {
    takes: Option<ChildStdin>,
    complaints: Option<JoinHandle<String>>,
    names: Vec<String>,
    taking: Arc<Taking>,
    watcher: Thread,
}

impl Pressing {
    pub(crate) fn start(
        program: &Path,
        how: impl IntoIterator<Item = OsString>,
        stopped: impl Fn() -> bool + Send + 'static,
    ) -> Result<Self, Failed> {
        Self::start_and_watch(program, how, HANGS, job::idle, stopped)
    }

    /// It has so much `patience` with every single bit, on a PC whose cores have been `idle` for so long.
    fn start_and_watch(
        program: &Path,
        how: impl IntoIterator<Item = OsString>,
        patience: Duration,
        idle: fn() -> Duration,
        stopped: impl Fn() -> bool + Send + 'static,
    ) -> Result<Self, Failed> {
        let how: Vec<OsString> = how.into_iter().collect();
        let names = names_in(&how);
        let mut child = Command::new(program)
            .args(how)
            .env_remove("FFREPORT")
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .creation_flags(CREATE_NO_WINDOW | BELOW_NORMAL_PRIORITY_CLASS)
            .spawn()
            .map_err(Failed::NotStarted)?;
        job::end_with_us(&child);
        let (takes, err) = (child.stdin.take(), child.stderr.take());
        let taking = Arc::new(Taking {
            child: Mutex::new(child),
            bits: AtomicU64::new(0),
            given_up: AtomicBool::new(false),
            stopped: AtomicBool::new(false),
            over: AtomicBool::new(false),
        });
        let watched = Arc::clone(&taking);
        let watcher = thread::spawn(move || watched.watch(patience, idle, &stopped));
        Ok(Self {
            takes,
            complaints: Some(thread::spawn(move || last_of(err))),
            names,
            taking,
            watcher: watcher.thread().clone(),
        })
    }

    /// Hands it the next bit, and waits until it has taken it. One that hangs is given up on, and nobody who
    /// has stopped it waits for it.
    pub fn feed(&mut self, bit: &[u8]) -> Result<(), Failed> {
        self.taking.bits.fetch_add(1, SeqCst);
        let taken = self.takes.as_mut().map(|to| to.write_all(bit));
        self.taking.bits.fetch_add(1, SeqCst);
        if matches!(taken, Some(Ok(()))) {
            return Ok(());
        }
        self.end();
        if self.taking.stopped.load(SeqCst) {
            return Err(Failed::Stopped);
        }
        if self.taking.given_up.load(SeqCst) {
            return Err(Failed::TooLong);
        }
        // It has gone, and only its complaints can say why.
        Err(Failed::Refused(self.complained()))
    }

    /// There is no more. Waits until it has written everything.
    pub fn finish(mut self, patience: Duration, stopped: &dyn Fn() -> bool) -> Result<(), Failed> {
        drop(self.takes.take());
        self.unwatch();
        let ended = wait(&mut self.taking.child(), patience, stopped);
        if ended? {
            Ok(())
        } else {
            Err(Failed::Refused(self.complained()))
        }
    }

    fn end(&mut self) {
        drop(self.takes.take());
        self.unwatch();
        let mut child = self.taking.child();
        job::end(&mut child);
        let _ = child.wait();
    }

    fn unwatch(&self) {
        self.taking.over.store(true, SeqCst);
        self.watcher.unpark();
    }

    fn complained(&mut self) -> String {
        let said = self.complaints.take().and_then(|c| c.join().ok());
        without(&self.names, &said.unwrap_or_default())
    }
}

impl Drop for Pressing {
    fn drop(&mut self) {
        // Nothing happens to one that has ended by itself.
        self.end();
    }
}

/// Whoever hands it a bit stands there until it is taken, so somebody else has to see that it is.
struct Taking {
    child: Mutex<Child>,
    /// One more as a bit is handed to it, and one more once that is taken: while it is odd, somebody waits.
    bits: AtomicU64,
    given_up: AtomicBool,
    /// Whoever wanted it doesn't any more.
    stopped: AtomicBool,
    over: AtomicBool,
}

impl Taking {
    fn child(&self) -> MutexGuard<'_, Child> {
        self.child.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Ends it if it doesn't get on with the bit before it, or once it is `stopped`. Only then does whoever hands it
    /// over come away. How long it waits for a bit itself is no fault of its own, and doesn't count.
    fn watch(&self, patience: Duration, idle: fn() -> Duration, stopped: &dyn Fn() -> bool) {
        let mut bit = 0;
        let mut before = Duration::ZERO;
        let mut course = Course::default();
        let mut looked = Instant::now();
        loop {
            thread::park_timeout(A_MOMENT);
            if self.over.load(SeqCst) {
                return;
            }
            if stopped() {
                self.stopped.store(true, SeqCst);
                job::end(&mut self.child());
                return;
            }
            let passed = looked.elapsed().min(A_MOMENT);
            looked = Instant::now();
            let worked = job::worked(&self.child());
            let now = self.bits.load(SeqCst);
            if now.is_multiple_of(2) || now != bit {
                (bit, before) = (now, worked);
                course = Course {
                    idle: idle(),
                    ..Course::default()
                };
                continue;
            }
            course.goes_on(passed, worked.saturating_sub(before), idle());
            if course.is_hopeless(patience) {
                self.given_up.store(true, SeqCst);
                job::end(&mut self.child());
                return;
            }
        }
    }
}

/// Whether it still gets on. It is given up on when it has been hard at work for longer than it may, or hangs. When
/// everything else on the PC comes first it may get next to nothing done for a very long time, and that is no fault
/// of the movie's: then it is waited for, until it is done or nobody wants it any more.
#[derive(Default)]
struct Course {
    waited: Duration,
    worked: Duration,
    /// How much it had worked when it was last seen to get on.
    got_on: Duration,
    /// How long it has stood still since, not counting when it couldn't have had a turn.
    stood: Duration,
    /// When the PC was last looked at, and for how long its cores had had nothing to do by then.
    looked: Duration,
    idle: Duration,
}

impl Course {
    /// `passed` since the last look, it has `worked` for so long, and the PC's cores have been `idle` for so long.
    fn goes_on(&mut self, passed: Duration, worked: Duration, idle: Duration) {
        self.waited += passed;
        self.worked = worked;
        if worked >= self.got_on + A_LITTLE {
            self.got_on = worked;
            self.stood = Duration::ZERO;
        }
        let since = self.waited - self.looked;
        if since >= A_MOMENT {
            // With half a core to spare it was held up by nobody.
            if idle.saturating_sub(self.idle) >= since / 2 {
                self.stood += since;
            }
            (self.looked, self.idle) = (self.waited, idle);
        }
    }

    fn is_hopeless(&self, patience: Duration) -> bool {
        self.stood >= HANGS.min(patience * 4) || (self.waited > patience && self.worked > patience)
    }
}

/// Whether it says it went well.
fn wait(child: &mut Child, patience: Duration, stopped: &dyn Fn() -> bool) -> Result<bool, Failed> {
    let mut course = Course {
        idle: job::idle(),
        ..Course::default()
    };
    let mut looked = Instant::now();
    loop {
        if stopped() {
            return Err(Failed::Stopped);
        }
        // A PC that slept in between didn't work on it: no look counts for more than a moment.
        course.goes_on(
            looked.elapsed().min(A_MOMENT),
            job::worked(child),
            job::idle(),
        );
        looked = Instant::now();
        match child.try_wait() {
            Ok(Some(status)) => return Ok(status.success()),
            Ok(None) if course.is_hopeless(patience) => return Err(Failed::TooLong),
            Ok(None) => thread::sleep(LOOK_AGAIN),
            Err(e) => return Err(Failed::NotStarted(e)),
        }
    }
}

fn take_all(from: Option<impl Read>, take: &mut dyn FnMut(&[u8])) {
    if let Some(mut from) = from {
        let mut piece = vec![0; 1 << 16];
        while let Ok(n @ 1..) = from.read(&mut piece) {
            take(&piece[..n]);
        }
    }
}

/// The files it was given. It names them when it complains, and they are the family's own: none belongs in a log.
fn names_in(how: &[OsString]) -> Vec<String> {
    let how = how.iter().map(|word| word.to_string_lossy());
    how.filter_map(|word| word.strip_prefix("file:").map(str::to_owned))
        .filter(|name| !name.is_empty())
        .collect()
}

fn without(names: &[String], complaints: &str) -> String {
    let said = complaints.trim().to_owned();
    names
        .iter()
        .fold(said, |said, name| said.replace(name, "(it)"))
}

/// The end of what it complained about. A badly damaged movie can make it complain for megabytes.
fn last_of(from: Option<impl Read>) -> String {
    let mut last = Vec::new();
    if let Some(mut from) = from {
        let mut piece = [0; COMPLAINTS];
        while let Ok(n @ 1..) = from.read(&mut piece) {
            last.extend_from_slice(&piece[..n]);
            last.drain(..last.len().saturating_sub(COMPLAINTS));
        }
    }
    String::from_utf8_lossy(&last).into_owned()
}

#[cfg(test)]
mod tests {
    use std::sync::OnceLock;

    use super::*;

    /// After how many seconds it is given up on that works for so much of each, on a PC with so much of a core to
    /// spare. None: not within three hours.
    fn given_up_after(patience: u64, works: f64, idle: f64) -> Option<u32> {
        let mut course = Course::default();
        // Four looks in each.
        let look = Duration::from_millis(250);
        (1..=4 * 3 * 3600).find_map(|n| {
            course.goes_on(look, (look * n).mul_f64(works), (look * n).mul_f64(idle));
            let hopeless = course.is_hopeless(Duration::from_secs(patience));
            hopeless.then_some(n / 4)
        })
    }

    #[test]
    fn it_is_given_up_on_for_its_own_slowness_and_not_for_the_pcs() {
        // Eight cores together do more in a minute than a minute's work.
        assert_eq!(given_up_after(60, 8.0, 0.0), Some(60));
        assert_eq!(given_up_after(60, 0.5, 6.0), Some(120));
        // Measured on a PC with ten other programs hard at work: it had a turn of a few thousandths of a second now
        // and then, 60 of them in 100 seconds.
        assert_eq!(given_up_after(60, 0.0006, 0.0), None);
        assert_eq!(given_up_after(60, 0.0, 0.0), None);
        // One that hangs works for as little, but had all the turns it could want.
        assert_eq!(given_up_after(60, 0.0001, 7.0), Some(240));
        assert_eq!(given_up_after(600, 0.0, 7.0), Some(240));
        // Slow, as from a drive that is, but it gets on.
        assert_eq!(given_up_after(60, 0.005, 7.0), None);
    }

    /// Something to hand pictures to: this program itself, doing nothing but one of the two tests below.
    fn handed_to(which: &str, idle: fn() -> Duration) -> Pressing {
        stopped_when(which, idle, || false)
    }

    fn stopped_when(which: &str, idle: fn() -> Duration, stopped: fn() -> bool) -> Pressing {
        let ourselves = std::env::current_exe().unwrap();
        let which = format!("run::tests::{which}");
        let how = ["--exact", &which, HANDED, "--nocapture"].map(OsString::from);
        // Standing still for a second, it is given up on.
        Pressing::start_and_watch(&ourselves, how, Duration::from_millis(250), idle, stopped)
            .unwrap()
    }

    const HANDED: &str = "handed-pictures";
    /// More than fits between two programs.
    static A_PICTURE: [u8; 1 << 20] = [7; 1 << 20];

    /// Among the other tests these two do nothing.
    fn is_handed_pictures() -> bool {
        std::env::args().any(|word| word == HANDED)
    }

    #[test]
    fn it_hangs() {
        if is_handed_pictures() {
            thread::sleep(Duration::from_secs(120));
        }
    }

    #[test]
    fn it_takes_them_but_not_at_once() {
        if is_handed_pictures() {
            thread::sleep(Duration::from_secs(4));
            let _ = io::copy(&mut io::stdin(), &mut io::sink());
        }
    }

    /// As on a PC with nothing else to do, from when it is first asked.
    fn at_rest() -> Duration {
        static SINCE: OnceLock<Instant> = OnceLock::new();
        SINCE.get_or_init(Instant::now).elapsed()
    }

    #[test]
    fn one_that_takes_no_more_pictures_is_given_up_on() {
        let mut press = handed_to("it_hangs", at_rest);
        let taken = press.feed(&A_PICTURE);
        assert!(matches!(taken, Err(Failed::TooLong)), "{taken:?}");
        // And it is gone.
        assert!(matches!(press.taking.child().try_wait(), Ok(Some(_))));
    }

    #[test]
    fn whoever_stops_it_doesnt_wait_until_it_is_given_up_on() {
        static STOPPED: AtomicBool = AtomicBool::new(false);
        // On a full PC nobody would ever give up on it.
        let mut press = stopped_when("it_hangs", || Duration::ZERO, || STOPPED.load(SeqCst));
        let stops = thread::spawn(|| {
            thread::sleep(Duration::from_secs(2));
            STOPPED.store(true, SeqCst);
            Instant::now()
        });
        let taken = press.feed(&A_PICTURE);
        assert!(matches!(taken, Err(Failed::Stopped)), "{taken:?}");
        let waited = stops.join().unwrap().elapsed();
        assert!(waited < Duration::from_secs(10), "{waited:?}");
        assert!(matches!(press.taking.child().try_wait(), Ok(Some(_))));
    }

    #[test]
    fn a_full_pc_may_take_as_long_as_it_needs_over_a_picture() {
        let mut press = handed_to("it_takes_them_but_not_at_once", || Duration::ZERO);
        press.feed(&A_PICTURE).unwrap();
        press.finish(HANGS, &|| false).unwrap();
    }

    #[test]
    fn while_it_waits_for_a_picture_itself_nobody_gives_up_on_it() {
        static WAITS: OnceLock<Instant> = OnceLock::new();
        let idle = || WAITS.get().map_or(Duration::ZERO, Instant::elapsed);
        let mut press = handed_to("it_takes_them_but_not_at_once", idle);
        press.feed(&A_PICTURE).unwrap();
        // From here on nothing holds it up but us.
        WAITS.set(Instant::now()).unwrap();
        thread::sleep(Duration::from_secs(5));
        assert!(!press.taking.given_up.load(SeqCst));
        press.finish(HANGS, &|| false).unwrap();
    }

    #[test]
    fn its_complaints_name_no_file() {
        let how = ["-i", r"file:E:\Emma\first day.mp4", "-f", "null"].map(OsString::from);
        let said = r"[in#0] Error opening input: Invalid data
file:E:\Emma\first day.mp4: Invalid data
";
        let kept = without(&names_in(&how), said);
        assert_eq!(
            kept,
            "[in#0] Error opening input: Invalid data\nfile:(it): Invalid data"
        );
    }

    #[test]
    fn only_long_work_lets_everybody_else_go_first() {
        // Any program will do: this one says what tests it has, and ends.
        let ourselves = std::env::current_exe().unwrap();
        let priority = |turn| {
            let mut child = start(&ourselves, ["--list".into()], turn).unwrap();
            let is = job::priority(&child);
            let _ = child.kill();
            let _ = child.wait();
            is
        };
        assert_eq!(priority(Turn::Now), NORMAL_PRIORITY_CLASS);
        assert_eq!(priority(Turn::After), BELOW_NORMAL_PRIORITY_CLASS);
    }

    #[test]
    fn a_short_copy_somebody_waits_for_has_its_turn() {
        let ours = crate::Ffmpeg {
            folder: std::path::PathBuf::new(),
            turn: Turn::After,
        };
        assert!(matches!(ours.waited_for(9.0).turn, Turn::Now));
        assert!(matches!(ours.waited_for(90.0).turn, Turn::After));
        assert!(matches!(ours.in_its_turn().turn, Turn::Now));
    }
}
