//! "Beat This!" (F. Foscarin, J. Schlüter, G. Widmer, ISMIR 2024), its small model, worked out by hand: a few
//! hundred lines instead of a library for any model there is. The numbers in it are theirs (`model/README.md`).
//!
//! Tables of numbers lie row after row. A sound comes as looks (time) by bands of pitch.

use crate::looks::BANDS;

/// Made by `model/make.py`: half-precision numbers, in the order in which `Net::load` asks for them.
static MODEL: &[u8] = include_bytes!("../model/beat-this-small0.f16");

/// The width of one head of attention.
const HEAD: usize = 32;
/// The width of the six layers at the end.
const WIDE: usize = 128;

/// Moves and stretches each channel (batch normalization, once it is trained).
struct Norm {
    by: Vec<f32>,
    plus: Vec<f32>,
}

struct Attention {
    gamma: Vec<f32>,
    qkv: Vec<f32>,
    gates: Vec<f32>,
    gates_plus: Vec<f32>,
    out: Vec<f32>,
    wide: usize,
}

struct Forward {
    gamma: Vec<f32>,
    up: Vec<f32>,
    up_plus: Vec<f32>,
    down: Vec<f32>,
    down_plus: Vec<f32>,
    wide: usize,
}

/// First each moment by itself, across its pitches, then each pitch by itself, through time; then the pitches are
/// taken together in twos.
struct Block {
    across: (Attention, Forward),
    along: (Attention, Forward),
    fold: Vec<f32>,
    norm: Norm,
}

pub struct Net {
    first: Norm,
    stem: Vec<f32>,
    stem_norm: Norm,
    blocks: Vec<Block>,
    join: Vec<f32>,
    join_plus: Vec<f32>,
    layers: Vec<(Attention, Forward)>,
    gamma: Vec<f32>,
    say: Vec<f32>,
    say_plus: Vec<f32>,
}

struct Reader(&'static [u8]);

impl Reader {
    fn take(&mut self, many: usize) -> Vec<f32> {
        let (now, rest) = self.0.split_at(many * 2);
        self.0 = rest;
        now.as_chunks::<2>()
            .0
            .iter()
            .map(|b| from_half(u16::from_le_bytes([b[0], b[1]])))
            .collect()
    }

    fn norm(&mut self, channels: usize) -> Norm {
        let [weight, bias, mean, var] = [0; 4].map(|_| self.take(channels));
        let by: Vec<f32> = weight
            .iter()
            .zip(&var)
            .map(|(w, v)| w / (v + 1e-5).sqrt())
            .collect();
        let plus = bias
            .iter()
            .zip(&by)
            .zip(&mean)
            .map(|((b, by), m)| b - m * by)
            .collect();
        Norm { by, plus }
    }

    fn attention(&mut self, wide: usize) -> Attention {
        let heads = wide / HEAD;
        Attention {
            gamma: self.take(wide),
            qkv: self.take(3 * wide * wide),
            gates: self.take(heads * wide),
            gates_plus: self.take(heads),
            out: self.take(wide * wide),
            wide,
        }
    }

    fn forward(&mut self, wide: usize) -> Forward {
        Forward {
            gamma: self.take(wide),
            up: self.take(4 * wide * wide),
            up_plus: self.take(4 * wide),
            down: self.take(4 * wide * wide),
            down_plus: self.take(wide),
            wide,
        }
    }
}

fn from_half(h: u16) -> f32 {
    let sign = u32::from(h >> 15) << 31;
    let power = u32::from(h >> 10) & 31;
    let rest = u32::from(h & 1023);
    if power == 0 {
        #[allow(clippy::cast_precision_loss)] // Below 1024.
        let tiny = rest as f32 / 16_777_216.0;
        return if sign == 0 { tiny } else { -tiny };
    }
    f32::from_bits(sign | ((power + 112) << 23) | (rest << 13))
}

impl Net {
    pub fn load() -> Self {
        let mut r = Reader(MODEL);
        let first = r.norm(BANDS);
        let stem = r.take(HEAD * 4 * 3);
        let stem_norm = r.norm(HEAD);
        let blocks = [32, 64, 128].map(|wide| Block {
            across: (r.attention(wide), r.forward(wide)),
            along: (r.attention(wide), r.forward(wide)),
            fold: r.take(2 * wide * wide * 2 * 3),
            norm: r.norm(2 * wide),
        });
        let net = Self {
            first,
            stem,
            stem_norm,
            blocks: blocks.into(),
            join: r.take(WIDE * 1024),
            join_plus: r.take(WIDE),
            layers: (0..6)
                .map(|_| (r.attention(WIDE), r.forward(WIDE)))
                .collect(),
            gamma: r.take(WIDE),
            say: r.take(2 * WIDE),
            say_plus: r.take(2),
        };
        debug_assert!(r.0.is_empty());
        net
    }

    /// For each of `count` looks how much it sounds like a beat, and like the first of a bar.
    pub fn hear(&self, looks: &[f32], count: usize) -> Vec<[f32; 2]> {
        // Channel by pitch by time.
        let mut x = vec![0.0; BANDS * count];
        for band in 0..BANDS {
            let (by, plus) = (self.first.by[band], self.first.plus[band]);
            for t in 0..count {
                x[band * count + t] = looks[t * BANDS + band] * by + plus;
            }
        }
        let mut x = folded(&x, [1, BANDS, count], &self.stem, 4, &self.stem_norm);
        let (mut wide, mut pitches) = (HEAD, BANDS / 4);
        for block in &self.blocks {
            let mut y = turned(&x, [wide, pitches, count]);
            block.across.0.add(&mut y, pitches);
            block.across.1.add(&mut y);
            let mut y = swapped(&y, [count, pitches, wide]);
            block.along.0.add(&mut y, count);
            block.along.1.add(&mut y);
            let y = turned(&swapped(&y, [pitches, count, wide]), [count, pitches, wide]);
            x = folded(&y, [wide, pitches, count], &block.fold, 2, &block.norm);
            (wide, pitches) = (wide * 2, pitches / 2);
        }
        // All channels of all pitches of a moment together.
        let mut side_by_side = vec![0.0; x.len()];
        for (c, row) in x.chunks_exact(count).enumerate() {
            for (t, v) in row.iter().enumerate() {
                side_by_side[t * wide * pitches + c] = *v;
            }
        }
        let mut y = linear(
            &side_by_side,
            wide * pitches,
            &self.join,
            Some(&self.join_plus),
            WIDE,
        );
        for (attention, forward) in &self.layers {
            attention.add(&mut y, count);
            forward.add(&mut y);
        }
        let y = evened(&y, &self.gamma);
        linear(&y, WIDE, &self.say, Some(&self.say_plus), 2)
            .as_chunks::<2>()
            .0
            .iter()
            .map(|v| [v[0] + v[1], v[1]])
            .collect()
    }
}

/// `[a, b, c]` as `[c, b, a]`.
fn turned(x: &[f32], [a, b, c]: [usize; 3]) -> Vec<f32> {
    let mut out = vec![0.0; x.len()];
    for i in 0..a {
        for j in 0..b {
            let row = &x[(i * b + j) * c..][..c];
            for (k, v) in row.iter().enumerate() {
                out[(k * b + j) * a + i] = *v;
            }
        }
    }
    out
}

/// `[a, b, c]` as `[b, a, c]`.
fn swapped(x: &[f32], [a, b, c]: [usize; 3]) -> Vec<f32> {
    let mut out = Vec::with_capacity(x.len());
    for j in 0..b {
        for i in 0..a {
            out.extend_from_slice(&x[(i * b + j) * c..][..c]);
        }
    }
    out
}

/// `into` = `a` (rows by `deep`) times `b` (`deep` by columns); `turned` when `b` lies there column after column.
fn times(a: &[f32], b: &[f32], b_turned: bool, [rows, deep, cols]: [usize; 3], into: &mut [f32]) {
    assert!(a.len() >= rows * deep && b.len() >= deep * cols && into.len() >= rows * cols);
    let step = |n: usize| isize::try_from(n).expect("small tables");
    let (down, right) = if b_turned { (1, deep) } else { (cols, 1) };
    // SAFETY: all three tables are at least as long as these rows and columns reach, as was just asserted, and
    // `into` is borrowed for this alone.
    unsafe {
        matrixmultiply::sgemm(
            rows,
            deep,
            cols,
            1.0,
            a.as_ptr(),
            step(deep),
            1,
            b.as_ptr(),
            step(down),
            step(right),
            0.0,
            into.as_mut_ptr(),
            step(cols),
            1,
        );
    }
}

/// Each row of `x` (`from` numbers) times the weights, which have a row for each of the `to` numbers that come out.
fn linear(x: &[f32], from: usize, weights: &[f32], plus: Option<&[f32]>, to: usize) -> Vec<f32> {
    let rows = x.len() / from;
    let mut out = vec![0.0; rows * to];
    times(x, weights, true, [rows, from, to], &mut out);
    if let Some(plus) = plus {
        for row in out.chunks_exact_mut(to) {
            row.iter_mut().zip(plus).for_each(|(v, p)| *v += p);
        }
    }
    out
}

/// Takes `by` pitches at a time together, with the moment before and the one after, into twice as many channels.
fn folded(
    x: &[f32],
    [wide, pitches, count]: [usize; 3],
    w: &[f32],
    by: usize,
    norm: &Norm,
) -> Vec<f32> {
    let to = norm.by.len();
    let deep = wide * by * 3;
    let mut out = vec![0.0; to * (pitches / by) * count];
    let mut near = vec![0.0; deep * count];
    let mut here = vec![0.0; to * count];
    for f in 0..pitches / by {
        for c in 0..wide {
            for k in 0..by {
                let row = &x[(c * pitches + f * by + k) * count..][..count];
                let at = (c * by + k) * 3 * count;
                near[at + 1..at + count].copy_from_slice(&row[..count - 1]);
                near[at + count..at + 2 * count].copy_from_slice(row);
                near[at + 2 * count..at + 3 * count - 1].copy_from_slice(&row[1..]);
            }
        }
        times(w, &near, false, [to, deep, count], &mut here);
        for (o, row) in here.chunks_exact(count).enumerate() {
            let into = &mut out[(o * (pitches / by) + f) * count..][..count];
            for (to, v) in into.iter_mut().zip(row) {
                *to = gelu(v * norm.by[o] + norm.plus[o]);
            }
        }
    }
    out
}

/// Every row made equally long, and then each number as large as it was learned to be.
fn evened(x: &[f32], gamma: &[f32]) -> Vec<f32> {
    let wide = gamma.len();
    #[allow(clippy::cast_precision_loss)] // 128 at most.
    let root = (wide as f32).sqrt();
    let mut out = x.to_vec();
    for row in out.chunks_exact_mut(wide) {
        let long = row.iter().map(|v| v * v).sum::<f32>().sqrt().max(1e-12);
        row.iter_mut()
            .zip(gamma)
            .for_each(|(v, g)| *v *= root / long * g);
    }
    out
}

/// e to the power of `x`, close enough and many at a time: `x` is never above 0 by much.
#[inline]
fn exp(x: f32) -> f32 {
    const ROUND: f32 = 12_582_912.0;
    let x = x.max(-87.0);
    let turns = x * std::f32::consts::LOG2_E + ROUND;
    let n = turns - ROUND;
    let r = x - n * 0.693_359_4 + n * 2.121_944_4e-4;
    let p = 1.987_569_1e-4 * r + 1.398_2e-3;
    let p = p * r + 8.333_452e-3;
    let p = p * r + 4.166_579_6e-2;
    let p = p * r + 0.166_666_65;
    let p = p * r + 0.5;
    let p = p * r * r + r + 1.0;
    p * f32::from_bits((turns.to_bits() << 23).wrapping_add(1.0f32.to_bits()))
}

/// Lets through what is above 0, and nearly nothing of what is below.
#[inline]
fn gelu(x: f32) -> f32 {
    // Abramowitz and Stegun, 7.1.26.
    let z = x.abs() * std::f32::consts::FRAC_1_SQRT_2;
    let t = 1.0 / (1.0 + 0.327_591_1 * z);
    let p = 1.061_405_4 * t - 1.453_152;
    let p = p * t + 1.421_413_7;
    let p = p * t - 0.284_496_74;
    let p = p * t + 0.254_829_6;
    let within = 1.0 - p * t * exp(-z * z);
    0.5 * x * (1.0 + within.copysign(x))
}

impl Attention {
    /// Lets each of `many` moments in a row look at all the others, for every such row by itself.
    fn add(&self, x: &mut [f32], many: usize) {
        /// So many moments look at once: what they see then stays close at hand.
        const AT_ONCE: usize = 48;
        let (wide, heads) = (self.wide, self.wide / HEAD);
        let even = evened(x, &self.gamma);
        let qkv = linear(&even, wide, &self.qkv, None, 3 * wide);
        let gates = linear(&even, wide, &self.gates, Some(&self.gates_plus), heads);
        let turns = turns(many);
        let mut said = vec![0.0; x.len()];
        let [mut q, mut k, mut v] = [0; 3].map(|_| vec![0.0; many * HEAD]);
        let mut seen = vec![0.0; AT_ONCE * many];
        let mut told = vec![0.0; AT_ONCE * HEAD];
        for (one, said) in said.chunks_exact_mut(many * wide).enumerate() {
            let all = &qkv[one * many * 3 * wide..][..many * 3 * wide];
            for h in 0..heads {
                for (n, row) in all.chunks_exact(3 * wide).enumerate() {
                    let part = |which: usize| &row[which * wide + h * HEAD..][..HEAD];
                    turn(part(0), &turns[n], &mut q[n * HEAD..][..HEAD]);
                    turn(part(1), &turns[n], &mut k[n * HEAD..][..HEAD]);
                    v[n * HEAD..][..HEAD].copy_from_slice(part(2));
                }
                for from in (0..many).step_by(AT_ONCE) {
                    let rows = AT_ONCE.min(many - from);
                    times(&q[from * HEAD..], &k, true, [rows, HEAD, many], &mut seen);
                    for row in seen.chunks_exact_mut(many).take(rows) {
                        shared(row);
                    }
                    times(&seen, &v, false, [rows, many, HEAD], &mut told);
                    for r in 0..rows {
                        let gate =
                            1.0 / (1.0 + (-gates[(one * many + from + r) * heads + h]).exp());
                        let into = &mut said[(from + r) * wide + h * HEAD..][..HEAD];
                        for (to, v) in into.iter_mut().zip(&told[r * HEAD..]) {
                            *to = v * gate;
                        }
                    }
                }
            }
        }
        let out = linear(&said, wide, &self.out, None, wide);
        x.iter_mut().zip(&out).for_each(|(x, o)| *x += o);
    }
}

/// Makes shares of one whole out of how much each is wanted.
fn shared(row: &mut [f32]) {
    // The root of `HEAD`, the other way round.
    const EACH: f32 = 0.176_776_7;
    let most = row.iter().copied().fold(f32::NEG_INFINITY, f32::max);
    for v in row.iter_mut() {
        *v = exp((*v - most) * EACH);
    }
    let all: f32 = row.iter().sum();
    row.iter_mut().for_each(|v| *v /= all);
}

/// How far each moment is turned, so that they know how far apart they are.
fn turns(many: usize) -> Vec<[(f32, f32); HEAD / 2]> {
    #[allow(clippy::cast_precision_loss, clippy::cast_possible_truncation)]
    // Below 1500, and rounded, as meant.
    let at = |n: usize, i: usize| {
        let by = n as f64 / 10_000f64.powf(2.0 * i as f64 / HEAD as f64);
        (by.cos() as f32, by.sin() as f32)
    };
    (0..many)
        .map(|n| std::array::from_fn(|i| at(n, i)))
        .collect()
}

fn turn(from: &[f32], by: &[(f32, f32); HEAD / 2], into: &mut [f32]) {
    for ((pair, (c, s)), to) in from
        .as_chunks::<2>()
        .0
        .iter()
        .zip(by)
        .zip(into.as_chunks_mut::<2>().0)
    {
        to[0] = pair[0] * c - pair[1] * s;
        to[1] = pair[1] * c + pair[0] * s;
    }
}

impl Forward {
    fn add(&self, x: &mut [f32]) {
        let wide = self.wide;
        let even = evened(x, &self.gamma);
        let mut up = linear(&even, wide, &self.up, Some(&self.up_plus), 4 * wide);
        up.iter_mut().for_each(|v| *v = gelu(*v));
        let down = linear(&up, 4 * wide, &self.down, Some(&self.down_plus), wide);
        x.iter_mut().zip(&down).for_each(|(x, d)| *x += d);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn halves_are_read_as_they_were_written() {
        for (half, is) in [
            (0x3c00, 1.0),
            (0xc000, -2.0),
            (0x3555, 0.333_251_95),
            (0x0001, 5.960_464_5e-8),
            (0x8000, 0.0),
        ] {
            assert!((from_half(half) - is).abs() < 1e-12, "{half:x}");
        }
    }

    #[test]
    fn the_quick_ways_are_as_good_as_the_slow_ones() {
        for n in -800..=20 {
            let x = f32::from(i16::try_from(n).unwrap()) / 10.0;
            assert!((exp(x) - x.exp()).abs() <= 2e-6 * x.exp(), "e to the {x}");
        }
        for (x, is) in [
            (-3.0, -0.004_049_694),
            (-0.5, -0.154_268_77),
            (0.0, 0.0),
            (1.0, 0.841_344_7),
            (4.0, 3.999_873_4),
        ] {
            assert!((gelu(x) - is).abs() < 2e-6, "{x}");
        }
    }

    #[test]
    fn tables_are_turned_round() {
        let x: Vec<f32> = (0u8..24).map(f32::from).collect();
        assert_eq!(turned(&turned(&x, [2, 3, 4]), [4, 3, 2]), x);
        assert_eq!(swapped(&swapped(&x, [2, 3, 4]), [3, 2, 4]), x);
        assert_eq!(turned(&x, [2, 3, 4])[..2], [0.0, 12.0]);
        assert_eq!(swapped(&x, [2, 3, 4])[4..6], [12.0, 13.0]);
    }
}
