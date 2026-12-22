//! How much memory open pictures may take between them. A photo waits here until there is room for
//! it, so eight big scans are never opened at once on a small PC.

use std::sync::{Condvar, Mutex, PoisonError};

pub(crate) struct Gate {
    whole: u64,
    free: Mutex<u64>,
    changed: Condvar,
}

pub(crate) struct Permit<'a> {
    gate: &'a Gate,
    bytes: u64,
}

impl Gate {
    pub fn new(whole: u64) -> Self {
        let whole = whole.max(1);
        Gate {
            whole,
            free: Mutex::new(whole),
            changed: Condvar::new(),
        }
    }

    /// Waits until this much is free. A picture larger than the whole gate goes through alone.
    pub fn enter(&self, bytes: u64) -> Permit<'_> {
        let bytes = bytes.min(self.whole);
        let mut free = self.free.lock().unwrap_or_else(PoisonError::into_inner);
        while *free < bytes {
            free = self
                .changed
                .wait(free)
                .unwrap_or_else(PoisonError::into_inner);
        }
        *free -= bytes;
        Permit { gate: self, bytes }
    }
}

impl Drop for Permit<'_> {
    fn drop(&mut self) {
        *self
            .gate
            .free
            .lock()
            .unwrap_or_else(PoisonError::into_inner) += self.bytes;
        self.gate.changed.notify_all();
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicU64, Ordering::SeqCst};

    use super::*;

    #[test]
    fn never_lets_in_more_than_there_is_room_for() {
        let gate = Gate::new(100);
        let (inside, most) = (AtomicU64::new(0), AtomicU64::new(0));
        std::thread::scope(|s| {
            for i in 0..8 {
                let (gate, inside, most) = (&gate, &inside, &most);
                s.spawn(move || {
                    for j in 0..200 {
                        // Now and then one larger than the gate itself.
                        let want = if j % 50 == 0 { 1000 } else { 10 + i * 7 };
                        let permit = gate.enter(want);
                        most.fetch_max(
                            inside.fetch_add(permit.bytes, SeqCst) + permit.bytes,
                            SeqCst,
                        );
                        inside.fetch_sub(permit.bytes, SeqCst);
                    }
                });
            }
        });
        assert!(most.load(SeqCst) <= 100);
        assert_eq!(*gate.free.lock().unwrap(), 100);
    }
}
