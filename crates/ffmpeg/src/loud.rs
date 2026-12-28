//! How loud a movie, a message or a song is, measured once, and the ways to make it as loud as asked. A home
//! movie can be a whisper from an old tape or a phone held against a loudspeaker; in a keepsake they come one
//! after another, and nobody should have to reach for the remote.

use std::path::Path;
use std::time::Duration;

use serde::Serialize;

use crate::{Failed, Ffmpeg, Record, file, long_work, words};

/// How loud something is, as `Loud` in `packages/schema/src/project.ts` has it.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Loud {
    /// As TV stations measure it (LUFS). None when nothing can be heard in it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lufs: Option<f64>,
    /// Its highest peak, in dB.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub peak: Option<f64>,
    /// Nobody talks in it, as far as can be told: only hiss or wind. This is said of movies alone: what has no
    /// picture somebody recorded on purpose, and "Love you, kid" is over in a second.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub even: bool,
    /// The second at which it is first heard. None when that is at once. Not said of movies.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub from: Option<f64>,
    /// The second after which it is never more than a trace of itself: as a song fades, or its last note rings.
    /// Not said of movies.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thins: Option<f64>,
    /// The second after which nothing is heard any more. None when it is heard to its very end.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub until: Option<f64>,
    /// When whoever talks in a movie stops for a moment, in seconds, within its beginning. Said of movies alone.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pauses: Option<Vec<f64>>,
}

/// Quieter than this counts as silence, as it does for TV stations.
const SILENT: f64 = -70.0;
/// Whatever is this much louder than the quiet stretches stands out: in the hiss of a tape nothing does, and a
/// voice by 17 dB and more (`docs/measurements/keepsake-sound.md`).
const STANDS_OUT: f64 = 6.0;
/// It is looked at ten times a second, 0.4 seconds at a time. One bang is seen four or five times, so this is
/// about three bangs, or one word.
const A_WORD: usize = 15;
/// Nothing is said of what is shorter than those 0.4 seconds, 48,000 numbers a second. A silence after it makes
/// it long enough, or a single word would count as nothing at all.
const LONG_ENOUGH: usize = 19_200;
/// A song has died away when it is this quiet, or so much quieter than all of it.
const DIED_AWAY: f64 = -50.0;
const FAR_BELOW: f64 = 30.0;
/// A song is heard when it is no more than so much quieter than all of it, and thin when it stays so much quieter.
const HEARD: f64 = 20.0;
const THIN: f64 = 15.0;
/// It begins at once when it is heard within so many tenths of a second.
const AT_ONCE: usize = 4;
/// The end of a song is worth telling when so many tenths of a second of nothing come after it.
const NOTHING_AFTER: usize = 10;

/// The part of a movie that plays by itself lies within so many seconds: a look may ask for 30, it begins after
/// one, and it may end two later.
const BEGINNING: u32 = 34;
/// Pauses are looked for twenty times a second.
const LOOKS: u32 = 20;
/// Longer than that takes on a PC full of other work.
const WORK_FOR_PAUSES: Duration = Duration::from_secs(10 * 60);
/// Somebody has stopped talking when it is so many dB quieter than the loud moments within a second and a half on
/// either side, for a fifth of a second. Tried on made-up speech with hiss and wind over it (`keepsake-sound.md`).
const HUSHED: f64 = 15.0;
const AROUND: usize = 30;
const A_PAUSE: usize = 4;

/// Where the pauses begin, in seconds, from how loud each twentieth of a second is. One it begins with is none:
/// nobody has said anything yet.
fn pauses(each: &[f64]) -> Vec<f64> {
    let hushed = |n: usize| {
        let mut near = each[n.saturating_sub(AROUND)..each.len().min(n + AROUND + 1)].to_vec();
        near.sort_by(f64::total_cmp);
        each[n] < near[near.len() * 9 / 10] - HUSHED
    };
    let mut found = Vec::new();
    let mut since = None;
    for n in 0..=each.len() {
        if n < each.len() && hushed(n) {
            since.get_or_insert(n);
        } else if let Some(began) = since.take()
            && began > 0
            && n - began >= A_PAUSE
        {
            #[allow(clippy::cast_precision_loss)] // Within half a minute.
            found.push(began as f64 / f64::from(LOOKS));
        }
    }
    found
}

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

    /// The second at which it is first heard, if that isn't at once.
    fn from(&self) -> Option<f64> {
        let least = self.all? - HEARD;
        let first = self.each.iter().position(|&loud| loud > least)?;
        // The first look is over only after 0.4 seconds, but the sound of a moment lifts it at once.
        #[allow(clippy::cast_precision_loss)]
        (first > AT_ONCE).then(|| (first - 1) as f64 / 10.0)
    }

    /// The second after which it is only a trace of itself.
    fn thins(&self) -> Option<f64> {
        let least = self.all? - THIN;
        let last = self.each.iter().rposition(|&loud| loud > least)?;
        #[allow(clippy::cast_precision_loss)]
        Some((last + 1).saturating_sub(3) as f64 / 10.0)
    }

    fn loud(mut self) -> Loud {
        let (from, thins, until) = (self.from(), self.thins(), self.until());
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
            from,
            thins,
            until,
            pauses: None,
        }
    }
}

/// Of a sound longer than this only the beginning is listened to: it is hardly a song any more.
const A_SONG_SEC: u32 = 15 * 60;

impl Ffmpeg {
    /// A sound as numbers between -1 and 1, its channels made one, `rate` of them a second.
    pub fn numbers(
        &self,
        of: &Path,
        rate: u32,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Vec<f32>, Failed> {
        let record = self.record(of, stopped)?;
        let Some(sound) = &record.sound else {
            return Ok(Vec::new());
        };
        // From the very beginning of the file, as a player counts it, also where the sound begins later.
        let how = format!(
            "-map 0:{} -vn -af aresample=async=1:min_hard_comp=0.04:first_pts=0 -ac 1 -ar {rate} \
             -c:a pcm_f32le -f f32le -",
            sound.track
        );
        let begin = format!("-t {A_SONG_SEC} -i");
        let how = words(&begin).chain([file(of)]).chain(words(&how));
        let mut numbers = Vec::new();
        let mut rest = Vec::new();
        self.run_and_take(how, long_work(&record), stopped, &mut |bit| {
            rest.extend_from_slice(bit);
            let whole = rest.len() - rest.len() % 4;
            let (read, _) = rest[..whole].as_chunks::<4>();
            numbers.extend(read.iter().map(|b| f32::from_le_bytes(*b)));
            rest.drain(..whole);
        })?;
        Ok(numbers)
    }

    /// Measures how loud all of a movie, a message or a song is. One without sound, or without anything to be
    /// heard in it, gives an empty answer.
    pub fn loudness(&self, of: &Path, stopped: &dyn Fn() -> bool) -> Result<Loud, Failed> {
        let record = self.record(of, stopped)?;
        let Some(sound) = &record.sound else {
            return Ok(Loud::default());
        };
        let measure = format!(
            "-map 0:{} -af {},aresample=48000,apad=whole_len={LONG_ENOUGH},ebur128=metadata=1:peak=true,\
             ametadata=print:file=- -f null -",
            sound.track,
            in_both_ears(sound.channels)
        );
        let how = words("-vn -sn -dn -i").chain([file(of)]);
        let how = how.chain(words(&measure));
        let mut told = Told::default();
        self.run_and_hear(how, long_work(&record), stopped, &mut |line| {
            told.hear(line);
        })?;
        let mut loud = told.loud();
        if record.picture.is_none() {
            loud.even = false;
        } else if loud.lufs.is_some() {
            (loud.from, loud.thins) = (None, None);
            // Also where the wind is so loud that nobody seems to talk: a word is a word.
            loud.pauses = Some(self.pauses(of, sound.track, stopped)?);
        }
        Ok(loud)
    }

    /// When whoever talks at the beginning of a movie stops for a moment. Only what is as high as a voice counts, so
    /// that the wind doesn't fill the pauses.
    fn pauses(
        &self,
        of: &Path,
        track: u32,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Vec<f64>, Failed> {
        let measure = format!(
            "-map 0:{track} -af aresample=async=1:min_hard_comp=0.04:first_pts=0,aformat=channel_layouts=mono,\
             aresample=48000,highpass=f=150,lowpass=f=3500,asetnsamples=n={}:p=0,\
             astats=metadata=1:reset=1:measure_perchannel=none:measure_overall=RMS_level,\
             ametadata=print:file=- -f null -",
            48_000 / LOOKS
        );
        let begin = format!("-t {BEGINNING} -vn -sn -dn -i");
        let how = words(&begin).chain([file(of)]);
        let mut each = Vec::new();
        self.run_and_hear(
            how.chain(words(&measure)),
            WORK_FOR_PAUSES,
            stopped,
            &mut |line| {
                let level = line.strip_prefix("lavfi.astats.Overall.RMS_level=");
                if let Some(Ok(level)) = level.map(|l| l.trim().parse::<f64>()) {
                    each.push(level.max(SILENT));
                }
            },
        )?;
        Ok(pauses(&each))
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

/// How a copy of something is to sound.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash)]
pub enum Sounding {
    /// As loud as it is.
    #[default]
    AsItIs,
    /// Louder, by so many tenths of a dB. What would then be too loud to be kept, such as a door that bangs, is
    /// held down for just that moment.
    Louder(u32),
    /// Nothing of it may be heard, whoever opens the copy.
    Silent,
}

impl Sounding {
    /// What has to be put after the other filters, if anything.
    fn filter(self) -> String {
        match self {
            Self::Louder(tenths) => format!(
                ",volume={:.1}dB,alimiter=limit=0.891:attack=5:release=50:level=0:latency=1",
                f64::from(tenths) / 10.0
            ),
            Self::AsItIs | Self::Silent => String::new(),
        }
    }
}

/// The filters for the sound of a movie's copy, which has so many channels. Silence is put where it has a hole, so
/// that what comes after it stays in step.
pub fn copied(channels: u32, sounding: Sounding) -> String {
    format!(
        "aresample=async=1:min_hard_comp=0.04:first_pts=0,{}{}",
        in_both_ears(channels),
        sounding.filter()
    )
}

/// How a copy's sound is kept: what every browser plays. The older way of finding what can be left out, as
/// 9.1's new one never ends on some sounds.
pub const AS_AAC: &str = "-c:a aac -aac_coder twoloop -ar 48000";

impl Ffmpeg {
    /// Makes a copy of a message or a song, in one or two channels as it was: one that every browser plays, and
    /// small. `to` must not be there yet. If it fails, what there is of it is left behind.
    pub fn sound(
        &self,
        of: &Path,
        sounding: Sounding,
        to: &Path,
        stopped: &dyn Fn() -> bool,
    ) -> Result<(), Failed> {
        let no_sound = || Failed::Refused("no sound in it".to_owned());
        let record = self.record(of, stopped)?;
        let sound = record.sound.as_ref().ok_or_else(no_sound)?;
        let channels = sound.channels.min(2);
        let how = format!(
            "-map 0:{} -vn -af aresample=async=1:min_hard_comp=0.04:first_pts=0{} {AS_AAC} -b:a {}k \
             -ac {channels} -map_metadata -1 -map_chapters -1 -movflags +faststart -f mp4",
            sound.track,
            sounding.filter(),
            channels * 96
        );
        let how = words("-i").chain([file(of)]).chain(words(&how));
        self.run(how.chain([file(to)]), long_work(&record), stopped)?;
        let made = self.record(to, stopped)?;
        let long = |record: &Record| record.duration_sec;
        // Not a word of a message may be missing. Where it doesn't say how long it is, nobody can tell.
        let whole = match (long(&record), long(&made)) {
            (Some(was), Some(is)) => is > was - 0.1,
            (None, Some(_)) => true,
            (_, None) => false,
        };
        if whole && made.sound.is_some_and(|s| s.coding == "aac") {
            Ok(())
        } else {
            Err(Failed::Refused("its copy isn't whole".to_owned()))
        }
    }
}
