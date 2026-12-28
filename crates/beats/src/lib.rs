//! The beat of any song: when somebody would tap along with it, and which of those taps begin a bar. Pure: the same
//! sound always has the same beats.
//!
//! A small trained model ("Beat This!", `model/README.md`) says for each fiftieth of a second how much it sounds
//! like a beat; `steps.rs` then finds the steadiest way through. Nothing leaves the PC for it.

mod looks;
mod net;
mod steps;

use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::thread;

/// What the sound has to be given in: one channel, so many numbers a second, between -1 and 1.
pub const RATE: u32 = 22_050;

/// When the beats are, in seconds, in order. Empty where nobody could tap along.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Beats {
    pub at: Vec<f64>,
    /// Those of them that begin a bar.
    pub bars: Vec<f64>,
}

/// So many looks at the sound go through the model at once, and so many at either end of them are only there for
/// it to know what comes before and after.
const PIECE: usize = 1500;
const EDGE: usize = 6;
/// The PC is somebody's, and they may be doing something else on it.
const AT_ONCE: usize = 2;

/// Finds the beats of a sound. None when it was `stopped`.
pub fn find(sound: &[f32], stopped: &(dyn Fn() -> bool + Sync)) -> Option<Beats> {
    let looks = looks::through(sound);
    let count = looks.len() / looks::BANDS;
    let sure = sureness(&looks, count, stopped)?;
    Some(steps::through(&sure))
}

/// For each look, how much it sounds like a beat and like the first of a bar: above 0 more likely than not.
fn sureness(
    looks: &[f32],
    count: usize,
    stopped: &(dyn Fn() -> bool + Sync),
) -> Option<Vec<[f32; 2]>> {
    let net = net::Net::load();
    let inside = PIECE - 2 * EDGE;
    let pieces = count.div_ceil(inside);
    let next = AtomicUsize::new(0);
    let work = || {
        let mut done = Vec::new();
        loop {
            let n = next.fetch_add(1, Relaxed);
            if n >= pieces || stopped() {
                return done;
            }
            // The last piece reaches back, so that it too is full of sound.
            let begins = (n * inside).min(count.saturating_sub(inside));
            let mut piece = vec![0.0; PIECE * looks::BANDS];
            let skipped = EDGE.saturating_sub(begins);
            let from = (begins + skipped - EDGE) * looks::BANDS;
            let to = ((begins + inside + EDGE).min(count)) * looks::BANDS;
            let at = skipped * looks::BANDS;
            piece[at..at + to - from].copy_from_slice(&looks[from..to]);
            done.push((begins, net.hear(&piece, PIECE)));
        }
    };
    let mut done = thread::scope(|s| {
        let others: Vec<_> = (1..AT_ONCE.min(pieces)).map(|_| s.spawn(work)).collect();
        let mut done = work();
        for other in others {
            done.extend(other.join().expect("a sum can't go wrong"));
        }
        done
    });
    if done.len() < pieces {
        return None;
    }
    // Where two reach the same look, the earlier one has it.
    done.sort_by_key(|(begins, _)| std::cmp::Reverse(*begins));
    let mut sure = vec![[-9.0; 2]; count];
    for (begins, heard) in done {
        for (to, from) in sure[begins..].iter_mut().zip(&heard[EDGE..PIECE - EDGE]) {
            *to = *from;
        }
    }
    Some(sure)
}
