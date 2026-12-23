//! Starting it, listening to it, and ending it.

use std::ffi::OsString;
use std::io::{self, Read, Write};
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use windows_sys::Win32::System::Threading::{
    BELOW_NORMAL_PRIORITY_CLASS, CREATE_NO_WINDOW, NORMAL_PRIORITY_CLASS,
};

use crate::job;

/// How often it is asked whether it is done, and whoever wants it whether they still do.
const LOOK_AGAIN: Duration = Duration::from_millis(15);
/// How much longer it gets, at most, while everything else on the PC comes first.
const FOR_THE_OTHERS: Duration = Duration::from_secs(4 * 60);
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
    let mut child = start(program, how, turn)?;

    // Both are read as they come: a full pipe would hold it up for ever.
    let (out, err) = (child.stdout.take(), child.stderr.take());
    let (ended, complaints) = thread::scope(|s| {
        s.spawn(|| take_all(out, take));
        let complaints = s.spawn(|| last_of(err));
        let ended = wait(&mut child, patience, stopped);
        if ended.is_err() {
            let _ = child.kill();
            let _ = child.wait();
        }
        (ended, complaints.join().unwrap_or_default())
    });
    if ended? {
        Ok(())
    } else {
        Err(Failed::Refused(complaints.trim().to_owned()))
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
    child: Child,
    takes: Option<ChildStdin>,
    complaints: Option<JoinHandle<String>>,
}

impl Pressing {
    pub(crate) fn start(
        program: &Path,
        how: impl IntoIterator<Item = OsString>,
    ) -> Result<Self, Failed> {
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
        let err = child.stderr.take();
        Ok(Self {
            takes: child.stdin.take(),
            complaints: Some(thread::spawn(move || last_of(err))),
            child,
        })
    }

    /// Hands it the next bit, and waits until it has taken it.
    pub fn feed(&mut self, bit: &[u8]) -> Result<(), Failed> {
        let taken = self.takes.as_mut().map(|to| to.write_all(bit));
        if matches!(taken, Some(Ok(()))) {
            return Ok(());
        }
        // It has gone, and only its complaints can say why.
        self.end();
        Err(Failed::Refused(self.complained()))
    }

    /// There is no more. Waits until it has written everything.
    pub fn finish(mut self, patience: Duration, stopped: &dyn Fn() -> bool) -> Result<(), Failed> {
        drop(self.takes.take());
        if wait(&mut self.child, patience, stopped)? {
            Ok(())
        } else {
            Err(Failed::Refused(self.complained()))
        }
    }

    fn end(&mut self) {
        drop(self.takes.take());
        let _ = self.child.kill();
        let _ = self.child.wait();
    }

    fn complained(&mut self) -> String {
        let said = self.complaints.take().and_then(|c| c.join().ok());
        said.unwrap_or_default().trim().to_owned()
    }
}

impl Drop for Pressing {
    fn drop(&mut self) {
        // Nothing happens to one that has ended by itself.
        self.end();
    }
}

/// It is given up on when it has been hard at work for longer than `patience`. When everything else on the
/// PC comes first, it only gets a little done in that time, and that is no fault of the movie's: then it
/// gets five times as long, but never more than a few minutes on top.
fn too_long(waited: Duration, patience: Duration, worked: impl FnOnce() -> Duration) -> bool {
    let more = (patience * 4).min(FOR_THE_OTHERS);
    waited > patience + more || (waited > patience && worked() > patience)
}

/// Whether it says it went well.
fn wait(child: &mut Child, patience: Duration, stopped: &dyn Fn() -> bool) -> Result<bool, Failed> {
    let mut waited = Duration::ZERO;
    let mut looked = Instant::now();
    loop {
        if stopped() {
            return Err(Failed::Stopped);
        }
        // A PC that slept in between didn't work on it: no look counts for more than a moment.
        waited += looked.elapsed().min(A_MOMENT);
        looked = Instant::now();
        match child.try_wait() {
            Ok(Some(status)) => return Ok(status.success()),
            Ok(None) if too_long(waited, patience, || job::worked(child)) => {
                return Err(Failed::TooLong);
            }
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
    use super::*;

    #[test]
    fn it_is_given_up_on_for_its_own_slowness_and_not_for_the_pcs() {
        let gives_up = |waited, worked| {
            let long = Duration::from_secs;
            too_long(long(waited), long(60), || long(worked))
        };
        // Eight cores together do more in a minute than a minute's work.
        assert!(!gives_up(59, 400));
        assert!(gives_up(61, 61));
        assert!(!gives_up(61, 5));
        assert!(!gives_up(299, 60));
        // Something that hangs isn't waited for.
        assert!(gives_up(301, 0));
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
    }
}
