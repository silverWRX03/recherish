//! Whose turn it is. A photo takes a moment, and a movie may take minutes when it has to be read to its end, so the
//! photos never wait for the movies: while there are photos left, some of the hands are kept for them alone.

use std::collections::VecDeque;
use std::sync::{Mutex, MutexGuard, PoisonError};

use crate::kinds::Kind;

pub(crate) struct Turns {
    /// How many work at once.
    pub threads: usize,
    left: Mutex<Left>,
}

/// The files nobody has taken up, by their places, each kind in order.
struct Left {
    photos: VecDeque<usize>,
    movies: VecDeque<usize>,
    /// Movies being looked at.
    under_way: usize,
}

impl Turns {
    pub fn new(kinds: impl Iterator<Item = Kind>, threads: usize) -> Self {
        let mut left = Left {
            photos: VecDeque::new(),
            movies: VecDeque::new(),
            under_way: 0,
        };
        for (place, kind) in kinds.enumerate() {
            match kind {
                Kind::Photo => left.photos.push_back(place),
                Kind::Movie => left.movies.push_back(place),
            }
        }
        let both = !left.photos.is_empty() && !left.movies.is_empty();
        Self {
            threads: threads.max(if both { 2 } else { 1 }),
            left: Mutex::new(left),
        }
    }

    /// The next file, which is the first one left unless that is a movie and enough of them are under way. None when
    /// all have been taken up.
    ///
    /// A movie is taken up only after everything before it, and whatever a photo may be waiting for (`Claims`) is
    /// the next movie to be taken up, so nothing waits for ever.
    pub fn next(&self) -> Option<usize> {
        let mut left = self.left();
        let movie = match (left.photos.front(), left.movies.front()) {
            (Some(photo), Some(movie)) => movie < photo && left.under_way < self.threads / 2,
            (photo, _) => photo.is_none(),
        };
        if movie {
            let place = left.movies.pop_front()?;
            left.under_way += 1;
            Some(place)
        } else {
            left.photos.pop_front()
        }
    }

    /// One of them is dealt with, whatever became of it.
    pub fn done(&self, kind: Kind) {
        if kind == Kind::Movie {
            self.left().under_way -= 1;
        }
    }

    fn left(&self) -> MutexGuard<'_, Left> {
        self.left.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn turns(files: &str, threads: usize) -> Turns {
        let kind = |c| if c == 'm' { Kind::Movie } else { Kind::Photo };
        Turns::new(files.chars().map(kind), threads)
    }

    fn all_next(turns: &Turns, n: usize) -> Vec<usize> {
        (0..n).filter_map(|_| turns.next()).collect()
    }

    #[test]
    fn photos_go_on_while_movies_take_their_time() {
        let turns = turns("mmmmpppmp", 4);
        // Two of the four hands are for photos, for as long as there are any.
        assert_eq!(all_next(&turns, 5), [0, 1, 4, 5, 6]);
        // One movie is dealt with, so the next has its turn.
        turns.done(Kind::Movie);
        assert_eq!(all_next(&turns, 2), [2, 8]);
        // No photos are left: now everybody takes movies.
        assert_eq!(all_next(&turns, 9), [3, 7]);
        assert_eq!(turns.next(), None);
    }

    #[test]
    fn in_order_when_nothing_takes_long() {
        let turns = turns("pmpmmp", 2);
        for place in 0..6 {
            assert_eq!(turns.next(), Some(place));
            turns.done(if [1, 3, 4].contains(&place) {
                Kind::Movie
            } else {
                Kind::Photo
            });
        }
        assert_eq!(turns.next(), None);
    }

    #[test]
    fn there_is_always_a_hand_for_the_photos() {
        assert_eq!(turns("mp", 1).threads, 2);
        assert_eq!(turns("mm", 1).threads, 1);
        assert_eq!(turns("pp", 1).threads, 1);
        assert_eq!(turns("", 1).next(), None);
        let three = turns("mmp", 3);
        assert_eq!(all_next(&three, 2), [0, 2]);
    }
}
