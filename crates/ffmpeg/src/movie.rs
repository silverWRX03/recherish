//! A movie looked through: what it says about itself, and what only its pictures tell. From that comes
//! the one way its pictures are made right, for its print and for its working copy alike (V2):
//! whole pictures instead of two halves, square dots, its own shape, ordinary colors.

use std::fmt::Write;
use std::path::{Path, PathBuf};

use crate::record::{Picture, Rate, Record, Sound};

/// The largest a working copy gets: 1080p, whichever way up.
const LONG_SIDE: u32 = 1920;
const SHORT_SIDE: u32 = 1080;

#[derive(Clone, Debug)]
pub struct Movie {
    pub path: PathBuf,
    pub record: Record,
    pub picture: Picture,
    pub lines: Lines,
    /// Its clock starts again somewhere, as a disc's does at every recording. A moment in it can then
    /// only be found by going through it from the start.
    pub restarts: bool,
}

/// Tapes and older camcorders film half pictures, every other line of one and then of the next. Shown
/// together, whatever moves has a comb at its edges.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Lines {
    /// No comb was seen. Any picture that says it is made of halves is still put right.
    AsSaid,
    /// Combs were seen, whatever the movie says, and which half comes first.
    TopFirst,
    BottomFirst,
}

/// How many of the pictures looked at had a comb, and how many surely had none.
#[derive(Clone, Copy, Debug, Default)]
pub(crate) struct Combs {
    pub top_first: f64,
    pub bottom_first: f64,
    pub none: f64,
}

impl Combs {
    /// Adds what FFmpeg's `idet` counted. It counts up, so its last word on each is the whole.
    pub(crate) fn add(&mut self, said: &str) {
        let last = |what: &str| {
            let name = format!("lavfi.idet.multiple.{what}=");
            let mut found = said.lines().rev().filter_map(|l| l.strip_prefix(&name));
            let count = found.next().and_then(|n| n.trim().parse::<f64>().ok());
            count.unwrap_or(0.0)
        };
        // It takes the first four or five of any movie for combed.
        self.top_first += (last("tff") - 5.0).max(0.0);
        self.bottom_first += (last("bff") - 5.0).max(0.0);
        self.none += last("progressive");
    }

    pub(crate) fn lines(self) -> Lines {
        let combed = self.top_first + self.bottom_first;
        // A few pictures of a clean movie may look combed: a fence, a striped shirt.
        if combed <= 5.0 || combed * 4.0 < self.none {
            Lines::AsSaid
        } else if self.top_first >= self.bottom_first {
            Lines::TopFirst
        } else {
            Lines::BottomFirst
        }
    }
}

impl Record {
    /// Whether the app's window plays it as it is: H.264 pictures that are whole and in ordinary
    /// colors, and AAC or MP3 sound, in an MP4 or a QuickTime file. Anything else gets a working copy.
    pub fn plays_as_it_is(&self) -> bool {
        let Some(picture) = &self.picture else {
            return false;
        };
        let sound = |s: &Sound| matches!(s.coding.as_str(), "aac" | "mp3");
        self.kind.split(',').any(|k| k == "mp4")
            && picture.coding == "h264"
            && matches!(picture.dots.as_str(), "yuv420p" | "yuvj420p")
            && picture.interlaced != Some(true)
            && !picture.is_wide_color()
            && self.sound.as_ref().is_none_or(sound)
    }
}

impl Record {
    /// Whether the app's window plays a message or a song as it is.
    pub fn sounds_as_it_is(&self) -> bool {
        let Some(sound) = &self.sound else {
            return false;
        };
        let is = |kind: &str| self.kind.split(',').any(|k| k == kind);
        match sound.coding.as_str() {
            "aac" => is("mp4") || is("aac"),
            "mp3" => is("mp3") || is("mp4"),
            "flac" => is("flac") || is("ogg"),
            "opus" | "vorbis" => is("ogg"),
            "pcm_s16le" | "pcm_u8" | "pcm_s24le" | "pcm_f32le" => is("wav"),
            _ => false,
        }
    }
}

impl Picture {
    /// Newer phones film brighter and in more colors than an ordinary screen shows.
    fn is_bright(&self) -> bool {
        matches!(self.transfer.as_deref(), Some("arib-std-b67" | "smpte2084"))
    }

    fn is_wide_color(&self) -> bool {
        self.is_bright() || self.primaries.as_deref() == Some("bt2020")
    }

    /// Kinds that only ever hold whole pictures.
    pub(crate) fn is_modern(&self) -> bool {
        matches!(self.coding.as_str(), "hevc" | "av1" | "vp8" | "vp9")
    }

    /// The shape of a dot, when the movie doesn't say and its size gives it away: these are the sizes of
    /// tapes and discs, whose picture is 4:3 however many dots it has. Programs that copy tapes often
    /// say "square" without a thought, and then everyone on them looks too wide or too thin.
    fn assumed_dot_shape(&self) -> Option<f64> {
        let tape = matches!(
            (self.width, self.height),
            (720 | 704 | 480 | 352, 480 | 576) | (720, 486)
        );
        let said = self.dot_shape.is_some_and(|s| (s - 1.0).abs() > 0.001);
        (tape && !said).then(|| 4.0 / 3.0 * f64::from(self.height) / f64::from(self.width))
    }

    /// The steady rate its working copy runs at: its own, wherever it has one.
    pub(crate) fn own_rate(&self) -> Rate {
        let rate = |pictures, seconds| Rate { pictures, seconds };
        let usual = [
            rate(24000, 1001),
            rate(24, 1),
            rate(25, 1),
            rate(30000, 1001),
            rate(30, 1),
            rate(50, 1),
            rate(60000, 1001),
            rate(60, 1),
        ];
        let near =
            |a: Rate, b: Rate, within: f64| (a.per_second() / b.per_second() - 1.0).abs() < within;
        let said = [self.rate, self.steady_rate];
        let ordinary = |r: &Rate| r.per_second() <= 61.0;
        let Some(mean) = said.into_iter().flatten().find(ordinary) else {
            // Filmed to be slowed down, though it plays at its own speed. Or it says nothing: old
            // kinds then give how finely they count time, which is far more.
            let fast = |r: Rate| r.per_second() < 900.0;
            let is_fast = said.into_iter().flatten().any(fast);
            return rate(if is_fast { 60 } else { 30 }, 1);
        };
        if let Some(&own) = usual.iter().find(|&&u| near(mean, u, 0.0004)) {
            return own;
        }
        match self.steady_rate {
            // Steady at a rate of its own, such as an old camera's 15.
            Some(steady) if near(mean, steady, 0.002) => steady,
            // It wanders, as phones do in the dusk.
            _ => {
                let off = |u: &&Rate| (u.per_second() - mean.per_second()).abs();
                let nearest = usual.iter().min_by(|a, b| off(a).total_cmp(&off(b)));
                let nearest = nearest.filter(|&&u| near(mean, u, 0.015));
                let above = if mean.per_second() < 30.0 { 30 } else { 60 };
                nearest.copied().unwrap_or(rate(above, 1))
            }
        }
    }
}

impl Movie {
    /// The most bits a second its working copy may take. A noisy picture would take ten times what the
    /// phone gave it, to keep noise nobody will miss.
    pub(crate) fn most_bits(&self) -> u32 {
        let p = &self.picture;
        let dots = (p.width * p.height).min(LONG_SIDE * SHORT_SIDE);
        let a_second = f64::from(dots) * p.own_rate().per_second();
        #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // Between the two.
        let bits = (a_second / 4.0).clamp(5e6, 32e6) as u32;
        bits
    }

    pub(crate) fn new(path: &Path, record: Record, picture: Picture, lines: Lines) -> Self {
        Self {
            path: path.to_owned(),
            record,
            picture,
            lines,
            restarts: false,
        }
    }

    /// The filters that make its pictures right. FFmpeg has turned them upright by then, going by the
    /// tag the phone wrote. For a working copy they also come steadily, and no larger than 1080p.
    pub fn put_right(&self, for_copy: bool) -> String {
        let p = &self.picture;
        let mut all = self.name_colors();
        if !p.is_modern() {
            let how = match self.lines {
                Lines::AsSaid => "parity=auto:deint=interlaced",
                Lines::TopFirst => "parity=tff:deint=all",
                Lines::BottomFirst => "parity=bff:deint=all",
            };
            let _ = write!(all, "bwdif=mode=send_frame:{how},");
        }
        if for_copy {
            let rate = p.own_rate();
            // From the very start, so that a picture that begins late doesn't pull the sound forward.
            let _ = write!(all, "fps={}/{}:start_time=0,", rate.pictures, rate.seconds);
        }
        if let Some(shape) = p.assumed_dot_shape() {
            let _ = write!(all, "setsar={shape:.6}:max=1000,");
        }
        let smaller = if for_copy {
            format!("min(1,min({LONG_SIDE}/max(iw*sar,ih),{SHORT_SIDE}/min(iw*sar,ih)))")
        } else {
            "1".to_owned()
        };
        // Quoted, for the commas in it.
        let side = |of: &str| format!("'max(2,trunc({of}*{smaller}/2+0.5)*2)'");
        let (width, height) = (side("iw*sar"), side("ih"));
        let colors = if p.is_wide_color() {
            ""
        } else {
            ":out_color_matrix=bt709:out_range=tv"
        };
        let _ = write!(
            all,
            "scale=w={width}:h={height}:flags=bicubic+accurate_rnd{colors},setsar=1,"
        );
        if p.is_wide_color() {
            all.push_str(&p.to_ordinary_colors());
        }
        all.push_str("format=yuv420p,");
        all.push_str("setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv");
        all
    }

    /// Says what the movie leaves out about its colors, as whoever made its kind meant it.
    fn name_colors(&self) -> String {
        let p = &self.picture;
        let mut said = Vec::new();
        if p.is_wide_color() {
            if p.matrix.is_none() {
                said.push("colorspace=bt2020nc");
            }
            if p.primaries.is_none() {
                said.push("color_primaries=bt2020");
            }
            if p.transfer.is_none() {
                said.push("color_trc=bt709");
            }
        } else if p.matrix.is_none() && !p.dots.contains("rgb") && !p.dots.contains("bgr") {
            let hd = p.width.min(p.height) >= 720;
            said.push(if hd {
                "colorspace=bt709"
            } else {
                "colorspace=smpte170m"
            });
        }
        if said.is_empty() {
            String::new()
        } else {
            format!("setparams={},", said.join(":"))
        }
    }
}

impl Picture {
    /// From the bright, wide colors phones film in to those of any screen. What isn't very bright stays
    /// as it was; only the brightest is eased down, so that a sky keeps its clouds.
    fn to_ordinary_colors(&self) -> String {
        // White paper is 203 nits in these movies, and their brightest is 1000.
        let (white, ease) = if self.is_bright() {
            (203, "tonemap=mobius:param=0.5:peak=4.93,")
        } else {
            (100, "")
        };
        format!(
            "zscale=t=linear:npl={white},format=gbrpf32le,zscale=p=bt709,{ease}\
             zscale=t=bt709:m=bt709:r=limited,"
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(rate: (u32, u32), steady: (u32, u32)) -> (u32, u32) {
        let read = |(pictures, seconds)| (seconds > 0).then_some(Rate { pictures, seconds });
        let picture = Picture {
            rate: read(rate),
            steady_rate: read(steady),
            ..Picture::default()
        };
        let own = picture.own_rate();
        (own.pictures, own.seconds)
    }

    #[test]
    fn a_movie_keeps_its_own_pace() {
        assert_eq!(at((25, 1), (25, 1)), (25, 1));
        assert_eq!(at((30000, 1001), (30000, 1001)), (30000, 1001));
        // A camcorder counts its halves.
        assert_eq!(at((25, 1), (50, 1)), (25, 1));
        // An old camera.
        assert_eq!(at((15, 1), (15, 1)), (15, 1));
        assert_eq!(at((1_000_000, 66_667), (15, 1)), (15, 1));
        // A little off, as most phones are.
        assert_eq!(at((179_940, 6001), (30, 1)), (30, 1));
        assert_eq!(at((2_997, 100), (30, 1)), (30000, 1001));
    }

    #[test]
    fn a_wandering_or_unsaid_pace_is_made_steady() {
        // A phone at dusk.
        assert_eq!(at((2130, 100), (30, 1)), (30, 1));
        assert_eq!(at((4300, 100), (60, 1)), (60, 1));
        // Slow motion.
        assert_eq!(at((240, 1), (240, 1)), (60, 1));
        // A tape copied as it is, and an old PC's movie: one of the two is nonsense.
        assert_eq!(at((60000, 1), (30000, 1001)), (30000, 1001));
        assert_eq!(at((0, 0), (1000, 1)), (30, 1));
        assert_eq!(at((0, 0), (0, 0)), (30, 1));
    }

    #[test]
    fn a_few_combed_pictures_are_not_a_tape() {
        let lines = |top_first, bottom_first, none| {
            Combs {
                top_first,
                bottom_first,
                none,
            }
            .lines()
        };
        assert_eq!(lines(4.0, 0.0, 71.0), Lines::AsSaid);
        assert_eq!(lines(12.0, 3.0, 140.0), Lines::AsSaid);
        assert_eq!(lines(2.0, 0.0, 0.0), Lines::AsSaid);
        assert_eq!(lines(90.0, 4.0, 50.0), Lines::TopFirst);
        assert_eq!(lines(0.0, 150.0, 0.0), Lines::BottomFirst);
    }

    #[test]
    fn a_tape_that_says_square_is_not_believed() {
        let shape = |width, height, dot_shape| {
            let picture = Picture {
                width,
                height,
                dot_shape,
                ..Picture::default()
            };
            picture.assumed_dot_shape()
        };
        let is = |got: Option<f64>, want: f64| got.is_some_and(|g| (g - want).abs() < 1e-6);
        assert!(is(shape(720, 576, None), 16.0 / 15.0));
        assert!(is(shape(720, 480, Some(1.0)), 8.0 / 9.0));
        // Widescreen, and it says so.
        assert_eq!(shape(720, 576, Some(64.0 / 45.0)), None);
        assert_eq!(shape(640, 480, None), None);
        assert_eq!(shape(1280, 720, None), None);
    }
}
