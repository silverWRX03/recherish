//! How long the TV video will still take, from a few pictures timed all over the story, and put right by how
//! fast it really goes.

/// What the timing of a picture leaves out: handing it over, and opening the photos that come into view.
const HANDED_OVER: f64 = 0.004;
/// However quickly a picture is drawn, it takes about so long with FFmpeg working beside the window. Measured
/// with two whole stories on a PC that was busy with other work: mostly 33 to 39 ms a picture, where most
/// had been timed at 17 to 32.
const PRESSED: f64 = 0.033;
/// So many seconds are taken to have gone just as expected before the first picture, so that a slow first
/// one doesn't swing it.
const DOUBT: f64 = 10.0;
/// What was seen longer ago than about this many seconds hardly counts.
const MEMORY: f64 = 60.0;
/// What a picture takes when none was timed: about what an ordinary PC was measured to need.
const UNTIMED: f64 = 0.05;

/// The making of pictures `first` up to `pictures`.
pub struct Pace {
    first: u32,
    /// How many seconds everything before each picture should take, and at the end all of them.
    expected: Vec<f64>,
    /// When it was last asked: before which picture, and after how many seconds.
    asked: (u32, f64),
    /// How long the pictures made lately took, and how long they should have.
    took: f64,
    should: f64,
}

impl Pace {
    /// `took`: some pictures from all over the story, in any order, and how many seconds each took.
    pub fn new(took: &[(u32, f64)], first: u32, pictures: u32) -> Self {
        let mut timed: Vec<_> = took
            .iter()
            .copied()
            .filter(|(_, sec)| sec.is_finite() && *sec > 0.0)
            .collect();
        timed.sort_by_key(|&(number, _)| number);
        let mut sum = 0.0;
        let mut expected = vec![0.0];
        expected.extend((first..pictures).map(|number| {
            sum += (between(&timed, number) + HANDED_OVER).max(PRESSED);
            sum
        }));
        Self {
            first,
            expected,
            asked: (first, 0.0),
            took: DOUBT,
            should: DOUBT,
        }
    }

    /// About how many seconds are left before picture `next` is made, `spent` seconds after the first one
    /// was begun. Time the PC slept is not in it.
    pub fn left(&mut self, next: u32, spent: f64) -> f64 {
        let (before, then) = self.asked;
        let next = next.max(before);
        let took = (spent - then).max(0.0);
        self.asked = (next, spent.max(then));
        let forgotten = (-took / MEMORY).exp();
        self.took = self.took * forgotten + took;
        self.should = self.should * forgotten + self.until(next) - self.until(before);
        (self.until(u32::MAX) - self.until(next)) * self.took / self.should
    }

    fn until(&self, number: u32) -> f64 {
        let n = (number - self.first) as usize;
        self.expected[n.min(self.expected.len() - 1)]
    }
}

/// How long a picture takes, from the ones timed before and after it.
fn between(timed: &[(u32, f64)], number: u32) -> f64 {
    let after = timed.partition_point(|&(n, _)| n < number);
    match (
        after.checked_sub(1).and_then(|i| timed.get(i)),
        timed.get(after),
    ) {
        (Some(&(a, one)), Some(&(b, other))) => {
            one + (other - one) * f64::from(number - a) / f64::from(b - a)
        }
        (Some(&(_, only)), None) | (None, Some(&(_, only))) => only,
        (None, None) => UNTIMED,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Makes the pictures, each as long as `takes` says, and gives what was said before each hundredth one,
    /// with how long it really was.
    fn made(pace: &mut Pace, pictures: u32, takes: impl Fn(u32) -> f64) -> Vec<(f64, f64)> {
        let all: f64 = (0..pictures).map(&takes).sum();
        let mut spent = 0.0;
        let mut said = Vec::new();
        for number in 0..pictures {
            if number % 100 == 0 {
                said.push((pace.left(number, spent), all - spent));
            }
            spent += takes(number);
        }
        said
    }

    fn near((said, really): (f64, f64), by: f64) -> bool {
        (said - really).abs() <= really * by + 1.0
    }

    #[test]
    fn at_an_even_speed_it_is_right_from_the_beginning() {
        let mut pace = Pace::new(&[(0, 0.04), (8999, 0.04)], 0, 9000);
        for said in made(&mut pace, 9000, |_| 0.04 + HANDED_OVER) {
            assert!(near(said, 0.01), "{said:?}");
        }
        assert!(pace.left(9000, 400.0).abs() < 1e-9);
    }

    #[test]
    fn however_quickly_it_is_drawn_it_has_to_be_pressed_too() {
        let mut pace = Pace::new(&[(0, 0.001), (8999, 0.02)], 0, 9000);
        for said in made(&mut pace, 9000, |_| PRESSED) {
            assert!(near(said, 0.01), "{said:?}");
        }
    }

    #[test]
    fn a_slow_ending_is_seen_coming() {
        // The last view takes three times as long, and is timed like every other place.
        let takes = |n: u32| if n < 8000 { 0.04 } else { 0.12 };
        let timed: Vec<_> = (0..=20).rev().map(|n| (n * 450, takes(n * 450))).collect();
        let mut pace = Pace::new(&timed, 0, 9000);
        for said in made(&mut pace, 9000, |n| takes(n) + HANDED_OVER) {
            assert!(near(said, 0.15), "{said:?}");
        }
    }

    #[test]
    fn a_pc_that_gets_busy_puts_it_right_within_two_minutes() {
        let mut pace = Pace::new(&[(0, 0.04)], 0, 12_000);
        let takes = |n: u32| (0.04 + HANDED_OVER) * if n < 6000 { 1.0 } else { 2.0 };
        let said = made(&mut pace, 12_000, takes);
        assert!(near(said[0], 0.51) && said[0].0 < said[0].1);
        let slow = (0u32..)
            .step_by(100)
            .zip(said)
            .skip_while(|(n, _)| *n < 6000);
        for (n, said) in slow {
            let since = f64::from(n - 6000) * takes(n);
            assert!(since < 120.0 || near(said, 0.15), "{n}: {said:?}");
        }
    }

    #[test]
    fn the_first_seconds_dont_swing_it() {
        let mut pace = Pace::new(&[(0, 0.04)], 0, 9000);
        let first = pace.left(0, 0.0);
        // Ten pictures in two seconds: five times as slow.
        assert!(pace.left(10, 2.0) < first * 1.25);
    }

    #[test]
    fn carried_on_it_is_only_what_is_left() {
        let mut whole = Pace::new(&[(0, 0.04), (9000, 0.1)], 0, 9000);
        let mut rest = Pace::new(&[(0, 0.04), (9000, 0.1)], 5400, 9000);
        let should = whole.until(9000) - whole.until(5400);
        assert!((rest.left(5400, 0.0) - should).abs() < 1e-6);
        assert!(whole.left(0, 0.0) > should);
    }

    #[test]
    fn with_nothing_timed_it_still_says_something() {
        for took in [&[][..], &[(5, 0.0), (9, f64::NAN), (12, -1.0)]] {
            let left = Pace::new(took, 0, 7200).left(0, 0.0);
            assert!((60.0..1200.0).contains(&left), "{left}");
        }
        let mut nothing = Pace::new(&[], 30, 30);
        assert_eq!(nothing.left(30, 0.0), 0.0);
    }
}
