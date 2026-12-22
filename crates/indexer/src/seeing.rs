//! What a picture is like, from its gray pixels alone: how sharp it is, and a mark to know it by. The
//! browser does the same sums (`apps/desktop/src/app/seeing.ts`), in whole numbers, and both are tested
//! with the same made-up pictures (`fixtures/shared/seeing.json`). Change both, or neither.

use image::DynamicImage;

/// How light each pixel of a picture is, row by row: 0 is black, 255 is white.
pub(crate) struct Gray {
    width: usize,
    height: usize,
    light: Vec<u8>,
}

/// What looking at a picture found.
pub(crate) struct Likeness {
    pub sharp: u32,
    pub mark: Option<String>,
}

impl Gray {
    /// An open picture is 8 bits, in color or gray (`pictures.rs`).
    pub fn of(image: &DynamicImage) -> Self {
        let bytes = image.as_bytes();
        let light = if matches!(image, DynamicImage::ImageLuma8(_)) {
            bytes.to_vec()
        } else {
            let gray = |&[r, g, b]: &[u8; 3]| {
                let sum = 54 * u16::from(r) + 183 * u16::from(g) + 19 * u16::from(b);
                // Divided by 256: the upper of its two bytes.
                sum.to_be_bytes()[0]
            };
            bytes.as_chunks::<3>().0.iter().map(gray).collect()
        };
        Gray {
            width: image.width() as usize,
            height: image.height() as usize,
            light,
        }
    }

    pub fn likeness(&self) -> Likeness {
        Likeness {
            sharp: self.sharpness(),
            mark: self.mark(),
        }
    }
}

// ---- How sharp ---------------------------------------------------------------------------------------

/// The picture is judged in squares, this many along its long side.
const ACROSS: usize = 16;
const SMALLEST_SQUARE: usize = 4;
/// Only the sharpest squares count, one in this many: a portrait's background is meant to be soft.
const ONE_IN: usize = 16;
/// The long edge of the copy that is judged. A smaller picture looks softer than it is, shown as large.
const FULL: usize = 1280;
/// Four pixels are taken together, and then three rows or columns with weights 1, 2 and 1: 16 in all.
const SUMMED: f64 = 256.0;
/// How much a square must vary to say anything: more than a soft shadow does.
const TELLS: f64 = 12.0;
/// Less than this and it is one even tone: white sky, or black.
const EVEN: f64 = 0.5;
/// The most that can be grain, as a slope and as a bend. More than that is part of the picture.
const GRAIN: Square = Square {
    slope: 6.0,
    bend: 18.0,
};

/// One square in one direction: how steep it is, and how much that changes, for each pixel.
#[derive(Clone, Copy)]
struct Square {
    slope: f64,
    bend: f64,
}

impl Gray {
    /// How sharp a picture's sharpest places are: 0 with nothing in it to tell by, about 600 for a good
    /// photo, 250 for one that is plainly blurred. How strong an edge is makes no difference, only how
    /// suddenly it comes, so a gray day can be as sharp as a bright one. Side to side and up and down are
    /// judged apart, and the softer one counts: a hand that shook blurs only one of them.
    ///
    /// An edge has a slope, and where the slope begins and ends it bends. The narrower the edge, the more
    /// it bends for its slope. Grain bends too, so what the evener squares have of it is taken off first.
    pub fn sharpness(&self) -> u32 {
        let (width, height, light) = self.halved();
        let side = SMALLEST_SQUARE.max(width.max(height) / ACROSS);
        let (cols, rows) = ((width / side).max(1), (height / side).max(1));
        let mut across = Vec::with_capacity(cols * rows);
        let mut down = Vec::with_capacity(cols * rows);
        for row in 0..rows {
            let (y0, y1) = (
                (row * side).max(1),
                ((row + 1) * side).min(height.max(1) - 1),
            );
            for col in 0..cols {
                let (x0, x1) = (
                    (col * side).max(1),
                    ((col + 1) * side).min(width.max(1) - 1),
                );
                if x1 <= x0 || y1 <= y0 {
                    continue;
                }
                let mut sums = [0u64; 4];
                for y in y0..y1 {
                    let line = |y: usize| &light[y * width + x0 - 1..=y * width + x1];
                    add_line(&mut sums, line(y - 1), line(y), line(y + 1));
                }
                let all = as_f64((x1 - x0) * (y1 - y0)) * SUMMED;
                #[allow(clippy::cast_precision_loss)] // Far below 2^53.
                let [slope_x, bend_x, slope_y, bend_y] = sums.map(|s| s as f64 / all);
                across.push(Square {
                    slope: slope_x,
                    bend: bend_x,
                });
                down.push(Square {
                    slope: slope_y,
                    bend: bend_y,
                });
            }
        }
        let count = (cols * rows).div_ceil(ONE_IN);
        let ((a, a_enough), (d, d_enough)) =
            (of_the_best(&across, count), of_the_best(&down, count));
        // Only one of them may have anything to say: the sea is all level lines.
        let sharp = match (a_enough, d_enough) {
            (true, false) => a,
            (false, true) => d,
            _ => a.min(d),
        };
        let long = as_f64(self.width.max(self.height).min(FULL));
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
        // A few thousand at most.
        let sharp = (1000.0 * sharp * long / as_f64(FULL) + 0.5).floor() as u32;
        sharp
    }

    /// Half as wide and half as high, each pixel the sum of four. That evens out most of the grain.
    fn halved(&self) -> (usize, usize, Vec<u16>) {
        let (width, height) = (self.width / 2, self.height / 2);
        let mut out = Vec::with_capacity(width * height);
        for two in self.light.chunks_exact((self.width * 2).max(1)) {
            let (upper, lower) = two.split_at(self.width);
            let pairs = upper
                .as_chunks::<2>()
                .0
                .iter()
                .zip(lower.as_chunks::<2>().0);
            out.extend(pairs.map(|(&[a, b], &[c, d])| {
                u16::from(a) + u16::from(b) + u16::from(c) + u16::from(d)
            }));
        }
        (width, height, out)
    }
}

/// Adds up one line of a square: slopes and bends side to side, then up and down, each squared. The three
/// lines reach one pixel further on both sides.
fn add_line(sums: &mut [u64; 4], above: &[u16], here: &[u16], below: &[u16]) {
    // A square is 40 pixels wide at the most, so a line of it can't add up to more than this holds.
    let mut line = [0u32; 4];
    let threes = above.windows(3).zip(here.windows(3)).zip(below.windows(3));
    for ((a, h), b) in threes {
        let [nw, n, ne] = [a[0], a[1], a[2]].map(i32::from);
        let [w, c, e] = [h[0], h[1], h[2]].map(i32::from);
        let [sw, s, se] = [b[0], b[1], b[2]].map(i32::from);
        let (left, right) = (nw + 2 * w + sw, ne + 2 * e + se);
        let (top, bottom) = (nw + 2 * n + ne, sw + 2 * s + se);
        let bent_x = left + right - 2 * (n + 2 * c + s);
        let bent_y = top + bottom - 2 * (w + 2 * c + e);
        let all = [right - left, bent_x, bottom - top, bent_y];
        for (sum, v) in line.iter_mut().zip(all) {
            *sum += (v * v).cast_unsigned();
        }
    }
    for (sum, line) in sums.iter_mut().zip(line) {
        *sum += u64::from(line);
    }
}

/// Of the sharpest few squares, the one in the middle: a date printed in the corner can't speak for the
/// whole picture. And whether at least half as many as asked for had anything to say.
fn of_the_best(squares: &[Square], count: usize) -> (f64, bool) {
    let varied: Vec<Square> = squares
        .iter()
        .copied()
        .filter(|q| q.slope >= EVEN)
        .collect();
    let quarter = |of: fn(&Square) -> f64| {
        let mut all: Vec<f64> = varied.iter().map(of).collect();
        all.sort_by(f64::total_cmp);
        all.get(varied.len() / 4).copied().unwrap_or(0.0)
    };
    let grain = Square {
        slope: quarter(|q| q.slope).min(GRAIN.slope),
        bend: quarter(|q| q.bend).min(GRAIN.bend),
    };
    let mut best: Vec<f64> = varied
        .iter()
        .map(|q| (q.slope - grain.slope, (q.bend - grain.bend).max(0.0)))
        .filter(|(slope, _)| *slope >= TELLS)
        .map(|(slope, bend)| (bend / (slope + TELLS)).sqrt())
        .collect();
    best.sort_by(|p, q| q.total_cmp(p));
    best.truncate(count);
    let middle = best.get(best.len() / 2).copied().unwrap_or(0.0);
    (middle, best.len() * 2 >= count)
}

#[allow(clippy::cast_precision_loss)] // Numbers of pixels, far below 2^53.
fn as_f64(n: usize) -> f64 {
    n as f64
}

// ---- What it looks like ------------------------------------------------------------------------------

const COLS: usize = 9;
const ROWS: usize = 8;
/// A square is lighter than the next when it is by this much, in 16ths: saving it again changes less.
const LIGHTER: i64 = 32;
/// With fewer squares than this that clearly differ from the next, a picture is too plain to be known by.
const TELLING: usize = 16;
const CLEARLY: i64 = 64;

impl Gray {
    /// What a picture looks like, in 64 yes-or-no answers written as 16 letters: it is made 9 squares wide
    /// and 8 high, and each is asked if it is lighter than the next. The same picture saved again gives
    /// nearly the same answers. None for one too plain to say: a snowy field, a dark room.
    pub fn mark(&self) -> Option<String> {
        if self.width < COLS || self.height < ROWS {
            return None;
        }
        let mut mark = 0u64;
        let mut telling = 0;
        for row in 0..ROWS {
            let lines = row * self.height / ROWS..(row + 1) * self.height / ROWS;
            let mut sums = [0u64; COLS];
            for y in lines.clone() {
                let line = &self.light[y * self.width..(y + 1) * self.width];
                for (col, sum) in sums.iter_mut().enumerate() {
                    let square = &line[col * self.width / COLS..(col + 1) * self.width / COLS];
                    *sum += u64::from(square.iter().copied().map(u32::from).sum::<u32>());
                }
            }
            let mut before = 0;
            for (col, sum) in sums.into_iter().enumerate() {
                let wide = (col + 1) * self.width / COLS - col * self.width / COLS;
                let level = (sum * 16 / (wide * lines.len()) as u64).cast_signed();
                if col > 0 {
                    mark = mark << 1 | u64::from(before - level >= LIGHTER);
                    telling += usize::from((before - level).abs() >= CLEARLY);
                }
                before = level;
            }
        }
        (telling >= TELLING).then(|| format!("{mark:016x}"))
    }
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::*;

    /// The same row of numbers for the same seed, in any language.
    struct Numbers(u32);

    impl Numbers {
        fn next(&mut self) -> usize {
            self.0 = self.0.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (self.0 >> 16) as usize
        }
    }

    /// Draws a picture from its recipe, as `apps/desktop/src/dev/madeUp.ts` does.
    fn draw(recipe: &Value) -> Gray {
        let number = |v: &Value| v.as_u64().map(|n| n as usize);
        let width = number(&recipe["width"]).unwrap();
        let height = number(&recipe["height"]).unwrap();
        let mut light = vec![128u8; width * height];
        for step in recipe["steps"].as_array().unwrap() {
            let get = |key: &str| number(&step[key]);
            let mut numbers = Numbers(get("seed").unwrap_or(1) as u32);
            if let Some(gray) = get("ground") {
                light.fill(gray as u8);
            }
            if let Some(boxes) = get("boxes") {
                let (times, small) = (get("times").unwrap_or(1), get("small").unwrap_or(2));
                let (from, to) = (get("from").unwrap_or(0), get("to").unwrap_or(255));
                let inside = step["inside"].as_array();
                let inside = inside.map(|n| n.iter().map(|n| number(n).unwrap()).collect());
                let inside: Vec<usize> =
                    inside.unwrap_or_else(|| vec![0, 0, width / times, height / times]);
                let [left, top, w, h] = inside[..] else {
                    panic!("four numbers")
                };
                for _ in 0..boxes {
                    let (x, y) = (left + numbers.next() % w, top + numbers.next() % h);
                    let (wide, high) = (
                        6 + numbers.next() % (w / small),
                        6 + numbers.next() % (h / small),
                    );
                    let gray = (from + numbers.next() % (to - from + 1)) as u8;
                    let right = (x + wide).min(left + w) * times;
                    for row in y * times..(y + high).min(top + h) * times {
                        light[row * width + x * times..row * width + right].fill(gray);
                    }
                }
            }
            if let Some(far) = step["soften"].as_array() {
                let [across, down] = [&far[0], &far[1]].map(|n| number(n).unwrap());
                light = soften(&light, width, height, (across, 0));
                light = soften(&light, width, height, (0, down));
            }
            let (grain, lighter) = (get("grain").unwrap_or(0), get("lighter").unwrap_or(0));
            if grain + lighter > 0 {
                for v in &mut light {
                    let up = if grain > 0 {
                        numbers.next() % (2 * grain + 1)
                    } else {
                        0
                    };
                    *v = (usize::from(*v) + up + lighter)
                        .saturating_sub(grain)
                        .min(255) as u8;
                }
            }
        }
        Gray {
            width,
            height,
            light,
        }
    }

    fn soften(light: &[u8], width: usize, height: usize, (dx, dy): (usize, usize)) -> Vec<u8> {
        let far = dx.max(dy);
        let near = |at: usize, k: usize, far: usize, end: usize| {
            if far == 0 {
                at
            } else {
                (at + k).saturating_sub(far).min(end - 1)
            }
        };
        (0..light.len())
            .map(|i| {
                let (x, y) = (i % width, i / width);
                let sum: usize = (0..=2 * far)
                    .map(|k| near(y, k, dy, height) * width + near(x, k, dx, width))
                    .map(|at| usize::from(light[at]))
                    .sum();
                ((sum + far) / (2 * far + 1)) as u8
            })
            .collect()
    }

    fn apart(a: &str, b: &str) -> u32 {
        let bits = |mark: &str| u64::from_str_radix(mark, 16).unwrap();
        (bits(a) ^ bits(b)).count_ones()
    }

    #[test]
    fn sees_what_the_browser_sees() {
        let shared = include_str!("../../../fixtures/shared/seeing.json");
        let shared: Value = serde_json::from_str(shared).unwrap();
        let pictures = shared["pictures"].as_array().unwrap();
        for picture in pictures {
            let seen = draw(picture).likeness();
            let name = &picture["name"];
            assert_eq!(picture["sharp"], seen.sharp, "{name}");
            assert_eq!(picture["mark"].as_str(), seen.mark.as_deref(), "{name}");
        }
        let of = |name: &Value| pictures.iter().find(|p| p["name"] == *name).unwrap();
        for pair in shared["sharper"].as_array().unwrap() {
            let [a, b] = [&pair[0], &pair[1]].map(|n| of(n)["sharp"].as_f64().unwrap());
            assert!(a > b * 1.2, "{pair}: {a} and {b}");
        }
        for (kind, right) in [("same", 0..=3), ("other", 11..=64)] {
            for pair in shared[kind].as_array().unwrap() {
                let [a, b] = [&pair[0], &pair[1]].map(|n| of(n)["mark"].as_str().unwrap());
                assert!(right.contains(&apart(a, b)), "{kind} {pair}");
            }
        }
    }

    #[test]
    fn a_picture_with_hardly_any_pixels_says_nothing() {
        for (width, height) in [(1, 1), (1, 900), (900, 1), (2, 2), (3, 5), (8, 9), (9, 7)] {
            let light = (0..width * height).map(|i| (i * 90 % 256) as u8).collect();
            let seen = Gray {
                width,
                height,
                light,
            };
            let seen = seen.likeness();
            assert_eq!(seen.mark, None, "{width} x {height}");
            assert!(seen.sharp < 100, "{width} x {height}: {}", seen.sharp);
        }
    }
}
