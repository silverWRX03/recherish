//! The same photo from two folders is added once (G6), and always the same one of the two: the first
//! in the order they were found, however the work happened to be shared out.
//!
//! Two files can only be the same if they are the same size, so a file waits only for earlier ones of
//! its size to be fingerprinted. Those are under way already, or are movies that have the next turns
//! (`turns.rs`), so nothing waits for ever.

use std::collections::{HashMap, HashSet};
use std::sync::{Condvar, Mutex, PoisonError};

pub(crate) struct Claims {
    /// Sizes that more than one file has, counting those in the box.
    shared: HashSet<u64>,
    state: Mutex<State>,
    changed: Condvar,
}

struct State {
    /// Fingerprints in the box already, or claimed by a file being added.
    seen: HashSet<String>,
    /// For each size, the files of that size not fingerprinted yet, by their place in the order.
    waiting: HashMap<u64, Vec<usize>>,
}

/// One file's turn. Dropping it lets later files of its size go on, whatever became of this one.
pub(crate) struct Turn<'a> {
    claims: &'a Claims,
    size: u64,
    pub place: usize,
}

impl Claims {
    /// `in_box` is the sizes of the files in the box already, and `sizes` those of the files to add.
    pub fn new(
        known: &HashSet<String>,
        in_box: HashSet<u64>,
        sizes: impl Iterator<Item = u64>,
    ) -> Self {
        let mut shared = in_box;
        let mut waiting: HashMap<u64, Vec<usize>> = HashMap::new();
        for (place, size) in sizes.enumerate() {
            let same = waiting.entry(size).or_default();
            same.push(place);
            if same.len() > 1 {
                shared.insert(size);
            }
        }
        Claims {
            shared,
            state: Mutex::new(State {
                seen: known.clone(),
                waiting,
            }),
            changed: Condvar::new(),
        }
    }

    pub fn turn(&self, place: usize, size: u64) -> Turn<'_> {
        Turn {
            claims: self,
            size,
            place,
        }
    }
}

impl Turn<'_> {
    /// Another file is just this size, so this may well be one the box has.
    pub fn may_be_known(&self) -> bool {
        self.claims.shared.contains(&self.size)
    }

    /// Claims this content. False if it is in the box already, or an earlier file has it.
    pub fn claim(self, hash: &str) -> bool {
        let lock = &self.claims.state;
        let mut state = lock.lock().unwrap_or_else(PoisonError::into_inner);
        while state
            .waiting
            .get(&self.size)
            .is_some_and(|w| w.iter().any(|&p| p < self.place))
        {
            state = self
                .claims
                .changed
                .wait(state)
                .unwrap_or_else(PoisonError::into_inner);
        }
        state.seen.insert(hash.to_string())
    }
}

impl Drop for Turn<'_> {
    fn drop(&mut self) {
        let lock = &self.claims.state;
        let mut state = lock.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(waiting) = state.waiting.get_mut(&self.size) {
            waiting.retain(|&p| p != self.place);
        }
        self.claims.changed.notify_all();
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::*;

    #[test]
    fn the_first_in_order_has_it_even_when_it_is_slower() {
        let known = HashSet::from(["old".into()]);
        let claims = Claims::new(&known, HashSet::from([9]), [5, 5, 9, 5, 7].into_iter());
        std::thread::scope(|s| {
            let slow = claims.turn(0, 5);
            let later = s.spawn(|| claims.turn(1, 5).claim("same"));
            // Another size has nobody to wait for.
            assert!(claims.turn(2, 9).claim("other"));
            std::thread::sleep(Duration::from_millis(30));
            assert!(slow.claim("same"));
            assert!(!later.join().unwrap());
        });
        assert!(!claims.turn(3, 5).claim("old"));
        let may = [(3, 5), (2, 9), (4, 7)].map(|(p, s)| claims.turn(p, s).may_be_known());
        assert_eq!(may, [true, true, false]);
    }

    #[test]
    fn one_that_fails_lets_the_next_go_on() {
        let claims = Claims::new(&HashSet::new(), HashSet::new(), [5, 5].into_iter());
        drop(claims.turn(0, 5));
        assert!(claims.turn(1, 5).claim("x"));
    }
}
