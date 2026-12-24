//! How long the TV video will still take, from a few pictures timed all over the story, and put right by how
//! fast it really goes.

/// What the timing of a picture leaves out: handing it over, and opening the photos that come into view.
const HANDED_OVER: f64 = 0.004;
/// However quickly a picture is drawn, it takes about so long with FFmpeg working beside the window. Measured
/// with two whole stories on a PC that was busy with other work: mostly 33 to 39 ms a picture, where most
/// had been timed at 17 to 32.
const PRESSED: f64 = 0.033;
/// So many seconds are taken to have gone just as expected before the first picture.
const DOUBT: f64 = 2.0;
/// For so many seconds nothing is said: pictures timed by themselves are no measure for a busy PC.
const SETTLED: f64 = 30.0;
/// What was seen longer ago than about this many seconds hardly counts for how fast it goes lately.
const LATELY: f64 = 300.0;
/// What is said is so much longer than what is reckoned: rather too long than too short.
const MORE: f64 = 1.2;
/// What was said runs down with the clock, and is put right only when it is wrong by so many times as long, and by
/// more than so many seconds, or by so many times too long. Otherwise it would go to and fro on a busy PC.
const LATE: (f64, f64) = (1.35, 120.0);
const EARLY: f64 = 1.4;
/// What a picture takes when none was timed: about what an ordinary PC was measured to need.
const UNTIMED: f64 = 0.05;

/// The making of pictures `first` up to `pictures`.
pub struct Pace {
    first: u32,
    /// How many seconds everything before each picture should take, and at the end all of them.
    expected: Vec<f64>,
    /// When it was last asked: before which picture, and after how many seconds.
    asked: (u32, f64),
    lately: Speed,
    so_far: Speed,
    /// After how many seconds it is finished, as was said.
    said: Option<f64>,
}

/// How long some pictures took, and how long they should have.
struct Speed {
    took: f64,
    should: f64,
}

impl Speed {
    fn new() -> Self {
        Self {
            took: DOUBT,
            should: DOUBT,
        }
    }

    /// More pictures. Of those before, only so much still counts.
    fn add(&mut self, took: f64, should: f64, counts: f64) {
        self.took = self.took * counts + took;
        self.should = self.should * counts + should;
    }

    /// So many times as long as expected.
    fn slower(&self) -> f64 {
        self.took / self.should
    }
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
            lately: Speed::new(),
            so_far: Speed::new(),
            said: None,
        }
    }

    /// About how many seconds are left before picture `next` is made, `spent` seconds after the first one
    /// was begun. Time the PC slept is not in it. Nothing until that can be believed.
    pub fn left(&mut self, next: u32, spent: f64) -> Option<f64> {
        let (before, then) = self.asked;
        let next = next.max(before);
        let took = (spent - then).max(0.0);
        self.asked = (next, spent.max(then));
        let should = self.until(next) - self.until(before);
        self.lately.add(took, should, (-took / LATELY).exp());
        self.so_far.add(took, should, 1.0);
        if spent < SETTLED {
            return None;
        }
        // A PC that is free for a moment doesn't stay so.
        let slower = self.lately.slower().max(self.so_far.slower());
        let left = (self.until(u32::MAX) - self.until(next)) * slower;
        let holds = |end: &f64| {
            let said = end - spent;
            (left <= said * LATE.0 || left <= said + LATE.1) && left * EARLY >= said
        };
        let end = self.said.filter(holds).unwrap_or(spent + left * MORE);
        self.said = Some(end);
        Some((end - spent).max(0.0))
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
    /// with how long it really was. Nothing is said about the first ones.
    fn made(pace: &mut Pace, pictures: u32, takes: impl Fn(u32) -> f64) -> Vec<(f64, f64)> {
        let all: f64 = (0..pictures).map(&takes).sum();
        let mut spent = 0.0;
        let mut said = Vec::new();
        for number in 0..pictures {
            if number % 100 == 0 {
                let left = pace.left(number, spent);
                assert_eq!(left.is_some(), spent >= SETTLED);
                said.extend(left.map(|left| (left, all - spent)));
            }
            spent += takes(number);
        }
        said
    }

    /// Whether it was said to take at least and at most so many times as long as it did.
    fn within(said: &[(f64, f64)], least: f64, most: f64) -> bool {
        said.iter()
            .all(|&(said, really)| said >= really * least - 1.0 && said <= really * most + 1.0)
    }

    /// How often it was said to take longer than just before.
    fn longer(said: &[(f64, f64)]) -> usize {
        said.windows(2).filter(|two| two[1].0 > two[0].0).count()
    }

    #[test]
    fn at_an_even_speed_it_is_a_little_too_long_and_only_gets_shorter() {
        let mut pace = Pace::new(&[(0, 0.04), (8999, 0.04)], 0, 9000);
        let said = made(&mut pace, 9000, |_| 0.04 + HANDED_OVER);
        assert!(within(&said, 1.0, EARLY) && longer(&said) == 0, "{said:?}");
        assert!(pace.left(9000, 400.0).unwrap().abs() < 1e-9);
    }

    #[test]
    fn however_quickly_it_is_drawn_it_has_to_be_pressed_too() {
        let mut pace = Pace::new(&[(0, 0.001), (8999, 0.02)], 0, 9000);
        let said = made(&mut pace, 9000, |_| PRESSED);
        assert!(within(&said, 1.0, EARLY) && longer(&said) == 0, "{said:?}");
    }

    #[test]
    fn a_slow_ending_is_seen_coming() {
        // The last view takes three times as long, and is timed like every other place.
        let takes = |n: u32| if n < 8000 { 0.04 } else { 0.12 };
        let timed: Vec<_> = (0..=20).rev().map(|n| (n * 450, takes(n * 450))).collect();
        let mut pace = Pace::new(&timed, 0, 9000);
        let said = made(&mut pace, 9000, |n| takes(n) + HANDED_OVER);
        assert!(
            within(&said, 0.95, EARLY * 1.15) && longer(&said) == 0,
            "{said:?}"
        );
    }

    #[test]
    fn on_a_pc_that_is_busy_from_the_beginning_the_first_word_is_believable() {
        // It takes six times as long as it was timed to.
        let mut pace = Pace::new(&[(0, 0.04)], 0, 9000);
        let said = made(&mut pace, 9000, |_| (0.04 + HANDED_OVER) * 6.0);
        assert!(within(&said, 0.9, EARLY) && longer(&said) == 0, "{said:?}");
    }

    #[test]
    fn a_pc_that_gets_busy_for_good_makes_it_longer_in_a_few_clear_steps() {
        let mut pace = Pace::new(&[(0, 0.04)], 0, 20_000);
        let takes = |n: u32| (0.04 + HANDED_OVER) * if n < 5000 { 1.0 } else { 3.0 };
        let said = made(&mut pace, 20_000, takes);
        assert!((1..=3).contains(&longer(&said)), "{said:?}");
        let mut steps = said.windows(2).filter(|two| two[1].0 > two[0].0);
        assert!(steps.all(|two| two[1].0 > two[0].0 * 1.5), "{said:?}");
        // The pictures from 5000 on take 33 minutes. It takes some of them to be sure.
        let sure = said.partition_point(|(_, really)| *really > 1980.0 - 400.0);
        assert!(within(&said[sure..], 0.6, EARLY), "{:?}", &said[sure..]);
    }

    #[test]
    fn a_pc_that_is_busy_now_and_then_doesnt_send_it_to_and_fro() {
        // A minute as expected, and then a minute eight times as slow, all through the video of 39 minutes.
        let mut pace = Pace::new(&[(0, 0.04)], 0, 30_000);
        let takes = |n: u32| (0.04 + HANDED_OVER) * if n % 1500 < 1330 { 1.0 } else { 8.0 };
        let said = made(&mut pace, 30_000, takes);
        assert!(longer(&said) <= 2, "{said:?}");
    }

    #[test]
    fn a_pc_that_is_free_for_a_minute_isnt_taken_for_a_free_one() {
        // Five minutes busy, and one that isn't.
        let mut pace = Pace::new(&[(0, 0.04)], 0, 20_000);
        pace.left(1500, 300.0);
        let free = pace.until(u32::MAX) - pace.until(2800);
        assert!(pace.left(2800, 360.0).unwrap() > free * 2.5);
    }

    #[test]
    fn carried_on_it_is_only_what_is_left() {
        let whole = Pace::new(&[(0, 0.04), (9000, 0.1)], 0, 9000);
        let mut rest = Pace::new(&[(0, 0.04), (9000, 0.1)], 5400, 9000);
        let should = whole.until(9000) - whole.until(5400);
        // Every picture as quick as expected, until the first word.
        let next = 5400 + 400;
        let spent = rest.until(next);
        assert!(spent >= SETTLED);
        let left = (should - spent) * MORE;
        assert!((rest.left(next, spent).unwrap() - left).abs() < 1e-6);
    }

    #[test]
    fn with_nothing_timed_it_still_says_something() {
        for took in [&[][..], &[(5, 0.0), (9, f64::NAN), (12, -1.0)]] {
            let left = Pace::new(took, 0, 7200).left(600, SETTLED).unwrap();
            assert!((60.0..1200.0).contains(&left), "{left}");
        }
        let mut nothing = Pace::new(&[], 30, 30);
        assert_eq!(nothing.left(30, SETTLED), Some(0.0));
    }
}
