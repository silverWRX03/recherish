//! The sound looked at fifty times a second, each time 46 thousandths of one, in 128 bands of pitch as the ear has
//! them. It has to be just what the model was trained on (torchaudio's mel spectrogram, Slaney's scale).

use std::f64::consts::PI;

use crate::RATE;

pub const BANDS: usize = 128;
pub const PER_SEC: u32 = 50;
const LOOK: usize = 1024;
const HOP: usize = (RATE / PER_SEC) as usize;
const PITCHES: usize = LOOK / 2 + 1;
const LOWEST: f64 = 30.0;
const HIGHEST: f64 = 11_000.0;

/// All looks, one after another, `BANDS` numbers each.
pub fn through(sound: &[f32]) -> Vec<f32> {
    if sound.len() <= LOOK {
        return Vec::new();
    }
    let count = sound.len() / HOP + 1;
    let bands = bands();
    let turns = turns();
    let fade: Vec<f32> = (0..LOOK)
        .map(|i| small(0.5 - 0.5 * (2.0 * PI * whole(i) / whole(LOOK)).cos()))
        .collect();
    let mut out = vec![0.0; count * BANDS];
    let (mut re, mut im) = ([0.0f32; LOOK], [0.0f32; LOOK]);
    for (n, look) in out.as_chunks_mut::<BANDS>().0.iter_mut().enumerate() {
        for i in 0..LOOK {
            // Before its beginning and after its end the sound is mirrored.
            let at = (n * HOP + i).abs_diff(LOOK / 2);
            let at = if at < sound.len() {
                at
            } else {
                2 * (sound.len() - 1) - at
            };
            re[i] = sound[at] * fade[i];
        }
        im.fill(0.0);
        take_apart(&mut re, &mut im, &turns);
        for (band, (from, shares)) in look.iter_mut().zip(&bands) {
            let sum: f32 = shares
                .iter()
                .enumerate()
                .map(|(k, share)| share * re[from + k].hypot(im[from + k]))
                .sum();
            // 32 is the root of `LOOK`.
            *band = (1000.0 * sum / 32.0).ln_1p();
        }
    }
    out
}

#[allow(clippy::cast_precision_loss)] // A place within one look.
fn whole(n: usize) -> f64 {
    n as f64
}

#[allow(clippy::cast_possible_truncation)] // Rounded, as meant.
fn small(v: f64) -> f32 {
    v as f32
}

/// For each band the first pitch in it, and how much of that one and of those after it belongs to the band.
fn bands() -> Vec<(usize, Vec<f32>)> {
    // Slaney's scale: even up to 1000 Hz, and then each step so many times higher.
    let step = 200.0 / 3.0;
    let bend = 1000.0 / step;
    let each = 6.4f64.ln() / 27.0;
    let to_scale = |hz: f64| {
        if hz < 1000.0 {
            hz / step
        } else {
            bend + (hz / 1000.0).ln() / each
        }
    };
    let to_hz = |m: f64| {
        if m < bend {
            m * step
        } else {
            1000.0 * (each * (m - bend)).exp()
        }
    };
    let (low, high) = (to_scale(LOWEST), to_scale(HIGHEST));
    let edge = |i: usize| to_hz(low + (high - low) * whole(i) / whole(BANDS + 1));
    (0..BANDS)
        .map(|b| {
            let (from, top, to) = (edge(b), edge(b + 1), edge(b + 2));
            let share = |p: usize| {
                let hz = whole(p) * f64::from(RATE) / whole(LOOK);
                ((hz - from) / (top - from))
                    .min((to - hz) / (to - top))
                    .max(0.0)
            };
            let within: Vec<usize> = (0..PITCHES).filter(|&p| share(p) > 0.0).collect();
            let first = within.first().copied().unwrap_or(0);
            (first, within.iter().map(|&p| small(share(p))).collect())
        })
        .collect()
}

fn turns() -> Vec<(f32, f32)> {
    (0..LOOK / 2)
        .map(|k| {
            let by = -2.0 * PI * whole(k) / whole(LOOK);
            (small(by.cos()), small(by.sin()))
        })
        .collect()
}

/// Takes a sound apart into its pitches, in place (a plain FFT).
fn take_apart(re: &mut [f32; LOOK], im: &mut [f32; LOOK], turns: &[(f32, f32)]) {
    let bits = LOOK.trailing_zeros();
    for i in 0..LOOK {
        let j = i.reverse_bits() >> (usize::BITS - bits);
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }
    let mut size = 2;
    while size <= LOOK {
        let half = size / 2;
        for from in (0..LOOK).step_by(size) {
            for k in 0..half {
                let (c, s) = turns[k * (LOOK / size)];
                let (i, j) = (from + k, from + k + half);
                let (a, b) = (re[j] * c - im[j] * s, re[j] * s + im[j] * c);
                (re[j], im[j]) = (re[i] - a, im[i] - b);
                (re[i], im[i]) = (re[i] + a, im[i] + b);
            }
        }
        size *= 2;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pure_tone_is_loudest_in_its_own_band() {
        let tone = |hz: f64| -> Vec<f32> {
            (0..RATE)
                .map(|i| small((2.0 * PI * hz * f64::from(i) / f64::from(RATE)).sin() * 0.5))
                .collect()
        };
        let mut before = 0;
        for hz in [110.0, 440.0, 1760.0, 7040.0] {
            let looks = through(&tone(hz));
            assert_eq!(looks.len(), 51 * BANDS);
            let look = &looks[25 * BANDS..26 * BANDS];
            let top = (0..BANDS)
                .max_by(|&a, &b| look[a].total_cmp(&look[b]))
                .unwrap();
            assert!(top > before, "{hz} Hz is in band {top}");
            before = top;
        }
    }

    #[test]
    fn next_to_nothing_has_no_looks() {
        assert!(through(&[]).is_empty());
        assert!(through(&[0.1; 900]).is_empty());
        assert!(through(&[0.0; 5000]).iter().all(|&v| v == 0.0));
    }
}
