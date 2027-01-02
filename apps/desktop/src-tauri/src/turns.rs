//! A line for what is done quietly behind everything else, one thing at a time. Whatever is being done for a box can
//! be let go of at once.

use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use boxes::BoxId;
use recherish_indexer::Stop;

/// How often it looks whether the PC is still busy with something else.
const LOOK_AGAIN: Duration = Duration::from_millis(300);

/// Who waits. The first has its turn, or is next.
#[derive(Default)]
pub struct Turns {
    line: Mutex<Vec<(BoxId, Stop)>>,
    changed: Condvar,
}

/// A place in the line. It is given up with this, however the work ends.
struct Place<'a>(&'a Turns, Stop);

impl Turns {
    fn lock(&self) -> MutexGuard<'_, Vec<(BoxId, Stop)>> {
        self.line.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Does `work` when it is its turn and nobody is `busy`. None when the box was let go of meanwhile.
    pub fn in_turn<T>(
        &self,
        id: BoxId,
        busy: &dyn Fn() -> bool,
        work: impl FnOnce(&Stop) -> T,
    ) -> Option<T> {
        let stop = Stop::default();
        self.lock().push((id, stop.clone()));
        let place = Place(self, stop);
        let mut line = self.lock();
        while !place.1.asked() && (!is_first(&line, &place.1) || busy()) {
            let woken = self.changed.wait_timeout(line, LOOK_AGAIN);
            line = woken.unwrap_or_else(PoisonError::into_inner).0;
        }
        drop(line);
        if place.1.asked() {
            return None;
        }
        let done = work(&place.1);
        (!place.1.asked()).then_some(done)
    }

    /// Stops everything asked for a box, and waits until none of its files is open any more: Windows wouldn't let
    /// the folder go.
    pub fn leave(&self, id: BoxId) {
        let mut line = self.lock();
        let of_box = |line: &[(BoxId, Stop)]| {
            let of_box = line.iter().filter(|(of, _)| *of == id);
            of_box.map(|(_, stop)| stop.clone()).collect::<Vec<_>>()
        };
        for stop in of_box(&line) {
            stop.stop();
        }
        self.changed.notify_all();
        while !of_box(&line).is_empty() {
            let woken = self.changed.wait(line);
            line = woken.unwrap_or_else(PoisonError::into_inner);
        }
    }
}

fn is_first(line: &[(BoxId, Stop)], stop: &Stop) -> bool {
    line.first().is_some_and(|(_, first)| first.is(stop))
}

impl Drop for Place<'_> {
    fn drop(&mut self) {
        self.0.lock().retain(|(_, stop)| !stop.is(&self.1));
        self.0.changed.notify_all();
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
    use std::sync::mpsc::channel;
    use std::thread;
    use std::time::Instant;

    use super::*;

    const EMMA: &str = "7d8f6a3e-52c1-4b8e-9f0d-3c1a2b4d5e6f";
    const DAD: &str = "0b9d2c11-6a75-4f0e-8a55-1f2e3d4c5b6a";

    fn id(of: &str) -> BoxId {
        BoxId::parse(of).unwrap()
    }

    fn free() -> bool {
        false
    }

    fn waits(turns: &Turns, many: usize) {
        let start = Instant::now();
        while turns.lock().len() != many {
            assert!(start.elapsed().as_secs() < 5);
            thread::sleep(Duration::from_millis(1));
        }
    }

    #[test]
    fn one_at_a_time_and_in_the_order_they_were_asked_for() {
        let turns = Arc::new(Turns::default());
        let (go, wait) = channel::<()>();
        let done = Arc::new(Mutex::new(Vec::new()));
        let mut all = Vec::new();
        let mut wait = Some(wait);
        for n in 0..3 {
            let (turns, done, wait) = (Arc::clone(&turns), Arc::clone(&done), wait.take());
            let there = n + 1;
            let ours = Arc::clone(&turns);
            all.push(thread::spawn(move || {
                ours.in_turn(id(EMMA), &free, |_| {
                    if let Some(wait) = wait {
                        wait.recv().unwrap();
                    }
                    done.lock().unwrap().push(n);
                })
            }));
            waits(&turns, there);
        }
        thread::sleep(Duration::from_millis(30));
        assert!(done.lock().unwrap().is_empty());
        go.send(()).unwrap();
        for one in all {
            assert!(one.join().unwrap().is_some());
        }
        assert_eq!(*done.lock().unwrap(), [0, 1, 2]);
        waits(&turns, 0);
    }

    #[test]
    fn everything_else_goes_first() {
        let turns = Turns::default();
        let busy = AtomicBool::new(true);
        thread::scope(|s| {
            let asked =
                s.spawn(|| turns.in_turn(id(EMMA), &|| busy.load(Relaxed), |_| busy.load(Relaxed)));
            thread::sleep(Duration::from_millis(50));
            assert!(!asked.is_finished());
            busy.store(false, Relaxed);
            assert_eq!(asked.join().unwrap(), Some(false));
        });
    }

    #[test]
    fn a_box_that_is_closed_is_let_go_of_at_once() {
        let turns = Turns::default();
        thread::scope(|s| {
            let hers = s.spawn(|| {
                turns.in_turn(id(EMMA), &free, |stop| {
                    while !stop.asked() {
                        thread::sleep(Duration::from_millis(1));
                    }
                })
            });
            waits(&turns, 1);
            let next = s.spawn(|| turns.in_turn(id(EMMA), &free, |_| ()));
            waits(&turns, 2);
            let his = s.spawn(|| turns.in_turn(id(DAD), &|| true, |_| ()));
            waits(&turns, 3);
            turns.leave(id(EMMA));
            // By now nothing of hers is open.
            assert_eq!(turns.lock().len(), 1);
            assert_eq!(hers.join().unwrap(), None);
            assert_eq!(next.join().unwrap(), None);
            assert!(!his.is_finished());
            turns.leave(id(DAD));
            assert_eq!(his.join().unwrap(), None);
        });
    }
}
