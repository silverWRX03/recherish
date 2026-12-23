//! How loud a movie, a message or a song is, measured once, and the ways to make it as loud as asked. A home
//! movie can be a whisper from an old tape or a phone held against a loudspeaker; in a keepsake they come one
//! after another, and nobody should have to reach for the remote.

use std::path::Path;

use serde::Serialize;

use crate::{Failed, Ffmpeg, file, long_work, words};

/// How loud something is, as `Loud` in `packages/schema/src/project.ts` has it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
pub struct Loud {
    /// As TV stations measure it (LUFS). None when nothing can be heard in it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lufs: Option<f64>,
    /// Its highest peak, in dB.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub peak: Option<f64>,
    /// Nobody talks in it, as far as can be told: only hiss or wind.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub even: bool,
    /// The second after which nothing is heard any more. None when it is heard to its very end.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub until: Option<f64>,
}

/// Quieter than this counts as silence, as it does for TV stations.
const SILENT: f64 = -70.0;
/// Whatever is this much louder than the quiet stretches stands out: in the hiss of a tape nothing does, and a
/// voice by 17 dB and more (`docs/measurements/keepsake-sound.md`).
const STANDS_OUT: f64 = 6.0;
/// It is looked at ten times a second, 0.4 seconds at a time. One bang is seen four or five times, so this is
/// about three bangs, or one word.
const A_WORD: usize = 15;
/// A song has died away when it is this quiet, or so much quieter than all of it.
const DIED_AWAY: f64 = -50.0;
const FAR_BELOW: f64 = 30.0;
/// The end of a song is worth telling when so many tenths of a second of nothing come after it.
const NOTHING_AFTER: usize = 10;

/// What `ebur128` says as it goes along.
#[derive(Default)]
struct Told {
    /// How loud each 0.4 seconds are, ten times a second.
    each: Vec<f64>,
    /// How loud all of it is so far.
    all: Option<f64>,
    /// The highest peak so far: 1 is as high as a sound can be kept.
    peak: f64,
}

impl Told {
    fn hear(&mut self, line: &str) {
        let Some((what, number)) = line
            .strip_prefix("lavfi.r128.")
            .and_then(|l| l.split_once('='))
        else {
            return;
        };
        let Ok(number) = number.trim().parse::<f64>() else {
            return;
        };
        match what {
            "M" => self.each.push(number),
            "I" => self.all = Some(number),
            "true_peak" => self.peak = self.peak.max(number),
            _ => {}
        }
    }

    /// The second at which it has died away, if it goes on for a while after that.
    fn until(&self) -> Option<f64> {
        let least = DIED_AWAY.max(self.all? - FAR_BELOW);
        let last = self.each.iter().rposition(|&loud| loud > least)?;
        // What was heard a moment ago still counts for 0.3 seconds.
        let end = (last + 1).saturating_sub(3);
        #[allow(clippy::cast_precision_loss)] // Tenths of a second, for longer than any tape lasts.
        (self.each.len() > end + NOTHING_AFTER).then(|| end as f64 / 10.0)
    }

    fn loud(mut self) -> Loud {
        let until = self.until();
        self.each.retain(|&loud| loud > SILENT);
        if self.each.is_empty() {
            return Loud::default();
        }
        let tenth = |number: f64| (number * 10.0).round() / 10.0;
        self.each.sort_by(f64::total_cmp);
        let quiet = self.each[self.each.len() / 10];
        let begins = self
            .each
            .partition_point(|&loud| loud <= quiet + STANDS_OUT);
        Loud {
            lufs: self.all.map(tenth),
            peak: (self.peak > 0.0).then(|| tenth(20.0 * self.peak.log10())),
            even: self.each.len() - begins < A_WORD,
            until,
        }
    }
}

impl Ffmpeg {
    /// Measures how loud all of a movie, a message or a song is. One without sound, or without anything to be
    /// heard in it, gives an empty answer.
    pub fn loudness(&self, of: &Path, stopped: &dyn Fn() -> bool) -> Result<Loud, Failed> {
        let record = self.record(of, stopped)?;
        let Some(sound) = &record.sound else {
            return Ok(Loud::default());
        };
        let measure = format!(
            "-map 0:{} -af {},aresample=48000,ebur128=metadata=1:peak=true,ametadata=print:file=- -f null -",
            sound.track,
            in_both_ears(sound.channels)
        );
        let how = words("-vn -sn -dn -i").chain([file(of)]);
        let how = how.chain(words(&measure));
        let mut told = Told::default();
        self.run_and_hear(how, long_work(&record), stopped, &mut |line| {
            told.hear(line);
        })?;
        Ok(told.loud())
    }
}

/// The filter that gives a sound of so many channels to two ears. One channel stays as loud as it was: left to
/// itself FFmpeg makes it 3 dB quieter.
pub fn in_both_ears(channels: u32) -> &'static str {
    if channels == 1 {
        "pan=stereo|c0=c0|c1=c0"
    } else {
        "aformat=channel_layouts=stereo"
    }
}

/// The filter that makes a sound louder by so many dB. What would become too loud to be kept, such as a door
/// that bangs, is held down for just that moment.
pub fn louder_by(db: f64) -> String {
    format!("volume={db:.1}dB,alimiter=limit=0.891:attack=5:release=50:level=0:latency=1")
}
