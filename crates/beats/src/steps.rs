//! From how much each moment sounds like a beat to the beats themselves: the steadiest way through the song that
//! meets the surest moments. A tempo may drift, as in a song played by people, but it doesn't jump about.

use crate::Beats;
use crate::looks;

/// Moments are told apart a hundred times a second.
const PER_SEC: usize = 100;
/// From beat to beat, in such moments: 200 to 45 beats a minute.
const SHORTEST: usize = 30;
const LONGEST: usize = 133;
const PACES: usize = LONGEST - SHORTEST + 1;
/// What it costs to change the pace.
const STEADY: f32 = 300.0;
/// No moment is surer than this, or less sure.
const SUREST: f32 = 6.0;
/// The model hears a beat a little after it begins.
const LATE_SEC: f64 = 0.0095;
/// What it costs to go from three in a bar to four, and to break a bar off.
const OTHER_BAR: f32 = 4.0;
const BROKEN_BAR: f32 = 10.0;
/// Fewer than this, or less sure than this on the whole, and nobody could tap along.
const LEAST: usize = 8;
const LEAST_SURE: f32 = 0.0;

pub fn through(sure: &[[f32; 2]]) -> Beats {
    let beat = finer(sure, 0);
    let first = finer(sure, 1);
    let found = steps(&beat);
    #[allow(clippy::cast_precision_loss)] // As many as a song has beats.
    let on_the_whole = found
        .iter()
        .map(|&t| beat[t].clamp(-SUREST, SUREST))
        .sum::<f32>()
        / found.len().max(1) as f32;
    if found.len() < LEAST || on_the_whole <= LEAST_SURE {
        return Beats::default();
    }
    let sec = |t: usize| {
        #[allow(clippy::cast_precision_loss)] // Hundredths of a second within a song.
        let at = (t as f64 + top(&beat, t)) / PER_SEC as f64 - LATE_SEC;
        (at.max(0.0) * 1000.0).round() / 1000.0
    };
    let begins = bars(&found, &first);
    let mut out = Beats::default();
    for (&t, begins) in found.iter().zip(begins) {
        let at = sec(t);
        if out.at.last().is_some_and(|&before| at <= before) {
            continue;
        }
        out.at.push(at);
        if begins {
            out.bars.push(at);
        }
    }
    out
}

/// One of the two, with straight lines between the looks.
fn finer(sure: &[[f32; 2]], which: usize) -> Vec<f32> {
    let between = PER_SEC / looks::PER_SEC as usize;
    (0..sure.len() * between)
        .map(|n| {
            let (a, b) = (n / between, (n / between + 1).min(sure.len() - 1));
            #[allow(clippy::cast_precision_loss)] // 0 or 1.
            let share = (n % between) as f32 / between as f32;
            sure[a][which] * (1.0 - share) + sure[b][which] * share
        })
        .collect()
}

/// The best way through, as places in `beat`. It may begin and end anywhere: before a song has a beat, and after.
fn steps(beat: &[f32]) -> Vec<usize> {
    const NONE: u8 = u8::MAX;
    let ln = |pace: usize| f32::from(u8::try_from(pace + SHORTEST).expect("below 134")).ln();
    let dear: Vec<[f32; PACES]> = (0..PACES)
        .map(|to| std::array::from_fn(|from| STEADY * (ln(to) - ln(from)).powi(2)))
        .collect();
    let mut score = vec![[0.0f32; PACES]; beat.len()];
    let mut before = vec![[NONE; PACES]; beat.len()];
    let mut best = (0.0, 0, 0);
    for t in 0..beat.len() {
        let here = beat[t].clamp(-SUREST, SUREST);
        for to in 0..PACES {
            let mut most = 0.0;
            if let Some(then) = t.checked_sub(to + SHORTEST) {
                for (from, (had, dear)) in score[then].iter().zip(&dear[to]).enumerate() {
                    if had - dear > most {
                        most = had - dear;
                        before[t][to] = u8::try_from(from).expect("104 paces");
                    }
                }
            }
            score[t][to] = most + here;
            if score[t][to] > best.0 {
                best = (score[t][to], t, to);
            }
        }
    }
    let (_, mut t, mut pace) = best;
    let mut way = Vec::new();
    if best.0 > 0.0 {
        loop {
            way.push(t);
            let from = before[t][pace];
            if from == NONE {
                break;
            }
            t -= pace + SHORTEST;
            pace = usize::from(from);
        }
    }
    way.reverse();
    way
}

/// How far the top of the hill at `t` is from it: at most three moments either way.
fn top(beat: &[f32], t: usize) -> f64 {
    let near = t.saturating_sub(2).max(1)..(t + 3).min(beat.len().saturating_sub(1));
    let Some(p) = near.max_by(|&a, &b| beat[a].total_cmp(&beat[b])) else {
        return 0.0;
    };
    let [a, b, c] = [beat[p - 1], beat[p], beat[p + 1]].map(f64::from);
    let bend = a - 2.0 * b + c;
    let more = if bend < -1e-6 {
        (0.5 * (a - c) / bend).clamp(-1.0, 1.0)
    } else {
        0.0
    };
    #[allow(clippy::cast_precision_loss)] // Hundredths of a second within a song.
    let from = p as f64 - t as f64;
    from + more
}

/// Which of the beats begin a bar, of three or of four.
fn bars(beats: &[usize], first: &[f32]) -> Vec<bool> {
    const STATES: [(usize, usize); 7] = [(3, 0), (3, 1), (3, 2), (4, 0), (4, 1), (4, 2), (4, 3)];
    let like_first = |t: usize| {
        let near = &first[t.saturating_sub(2)..(t + 3).min(first.len())];
        near.iter().copied().fold(-SUREST, f32::max).min(SUREST)
    };
    let mut score = [0.0f32; 7];
    let mut before = Vec::with_capacity(beats.len());
    for (n, &t) in beats.iter().enumerate() {
        let here = like_first(t);
        let mut next = [0.0; 7];
        let mut from = [0; 7];
        for (to, (bar, place)) in STATES.into_iter().enumerate() {
            let way = |(was, (in_bar, at)): (usize, (usize, usize))| {
                let costs = if in_bar == bar && (at + 1) % bar == place {
                    0.0
                } else if place == 0 && at + 1 == in_bar {
                    OTHER_BAR
                } else if place == 0 {
                    BROKEN_BAR
                } else {
                    return None;
                };
                Some((was, score[was] - costs))
            };
            let ways = STATES.into_iter().enumerate().filter_map(way);
            let (was, had) = ways
                .max_by(|a, b| a.1.total_cmp(&b.1))
                .expect("each has one before it");
            from[to] = was;
            next[to] = if n == 0 { 0.0 } else { had } + if place == 0 { here } else { 0.0 };
        }
        score = next;
        before.push(from);
    }
    let mut state = (0..7)
        .max_by(|&a, &b| score[a].total_cmp(&score[b]))
        .unwrap_or(0);
    let mut out = vec![false; beats.len()];
    for n in (0..beats.len()).rev() {
        out[n] = STATES[state].1 == 0;
        state = before[n][state];
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Beats so many looks apart, every so many of them the first of a bar, with nothing in between.
    fn song(apart: usize, in_bar: usize, looks: usize) -> Vec<[f32; 2]> {
        let mut sure = vec![[-6.0, -8.0]; looks];
        for (n, t) in (10..looks - 5).step_by(apart).enumerate() {
            sure[t] = [5.0, if n % in_bar == 0 { 4.0 } else { -5.0 }];
        }
        sure
    }

    #[test]
    fn a_steady_song_has_its_beats_and_bars() {
        for in_bar in [3, 4] {
            let Beats { at, bars } = through(&song(25, in_bar, 1000));
            assert_eq!(at.len(), 40);
            assert!((at[0] - 0.2 + LATE_SEC).abs() < 0.002, "{}", at[0]);
            assert!(at.windows(2).all(|w| (w[1] - w[0] - 0.5).abs() < 0.002));
            assert_eq!(bars, at.iter().copied().step_by(in_bar).collect::<Vec<_>>());
        }
    }

    #[test]
    fn a_beat_that_is_not_heard_is_still_there() {
        let mut sure = song(25, 4, 1000);
        sure[10 + 25 * 7] = [-3.0, -8.0];
        assert_eq!(through(&sure).at.len(), 40);
    }

    #[test]
    fn where_nobody_could_tap_along_there_is_none() {
        assert_eq!(through(&[]), Beats::default());
        assert_eq!(through(&[[-7.0, -9.0]; 800]), Beats::default());
        // Three knocks at a door.
        assert_eq!(through(&song(25, 4, 800)[..75]), Beats::default());
    }
}
