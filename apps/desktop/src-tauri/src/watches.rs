//! How smoothly stories played, for "Save report": the last few times somebody watched one. The page counts along
//! (`src/app/smooth.ts`) and tells us numbers and a few words. The words are looked up here in lists of our own, and
//! what isn't in them is thrown away: nothing the page sends is ever written down itself. What the PC is made of, we ask
//! Windows.

use std::fmt::Write as _;
use std::path::Path;
use std::sync::{Mutex, PoisonError};
use std::{fs, io};

use serde::Deserialize;
use serde_json::Value;
use tauri::{AppHandle, State};
use windows_sys::Win32::Graphics::Gdi::{
    DEVMODEW, DISPLAY_DEVICE_ATTACHED_TO_DESKTOP, DISPLAY_DEVICEW, ENUM_CURRENT_SETTINGS,
    EnumDisplayDevicesW, EnumDisplaySettingsW,
};
use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use windows_sys::Win32::System::Registry::{HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RegGetValueW};
use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};

use crate::boxes_on_pc::now;
use crate::movies::Movies;
use crate::places;

/// Its name, beside the diary.
pub const NAME: &str = "watches.txt";
/// So many are kept: the newest say how it is now.
const KEPT: usize = 5;
/// Between one and the next.
const BETWEEN: &str = "\r\n\r\n";

/// What went on in the picture, in the order of `MOMENTS` in `smooth.ts`.
const MOMENTS: &[&str] = &[
    "on the way",
    "photo held",
    "movie: camera goes in",
    "movie: camera is close",
    "movie: camera goes out",
    "movie",
    "inside a thing",
    "the end",
];
const LOOKS: &[&str] = &[
    "celebration",
    "family-table",
    "golden-hour",
    "party",
    "postcards",
    "remembrance",
];
const MADE_OF: &[&str] = &["paper", "clay", "watercolor", "real"];
/// More of each than any story has worth writing down.
const MOST: usize = 60;

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct FromPage {
    seconds: u32,
    prints: u32,
    movies: u32,
    look: String,
    made: Vec<String>,
    width: u32,
    height: u32,
    scale: u32,
    card: String,
    copying: u32,
    paced: Vec<Paced>,
    worst: Vec<(u32, u32, usize)>,
    told: Vec<MovieTold>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Paced {
    what: usize,
    pictures: u32,
    seconds: u32,
    middle: u32,
    most: u32,
    nearly: u32,
    longest: u32,
    over34: u32,
    over50: u32,
    over100: u32,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct MovieTold {
    at: u32,
    width: u32,
    height: u32,
    copy: bool,
    shown: u32,
    dropped: u32,
    jumps: u32,
    nudges: u32,
    waited: u32,
}

/// Notes how smoothly a story played. That it can't be is nobody's trouble.
#[tauri::command(async)]
#[allow(clippy::needless_pass_by_value)] // Tauri hands it over.
pub fn note_watch(watch: Value, app: AppHandle) {
    let at = now();
    // No difference to Greenwich: that would say where in the world they live.
    let when = format!(
        "{:04}-{:02}-{:02} {:02}:{:02}:{:02}  {}",
        at.year(),
        u8::from(at.month()),
        at.day(),
        at.hour(),
        at.minute(),
        at.second(),
        app.package_info().version
    );
    if let Some(said) = said(watch, &when, &Pc::this())
        && let Some(own) = places::own_folder(&app.config().identifier)
    {
        let _ = keep(&own.join(NAME), &said);
    }
}

/// Whether movies are being copied just now: that takes a good part of a PC.
#[tauri::command]
#[allow(clippy::needless_pass_by_value)] // Tauri hands it over.
pub fn is_copying(movies: State<'_, Movies>) -> bool {
    movies.busy()
}

/// All that is kept, the newest last; nothing when no story was watched.
pub fn kept(own: &Path) -> String {
    fs::read(own.join(NAME)).map_or_else(
        |_| String::new(),
        |all| String::from_utf8_lossy(&all).trim_end().to_owned(),
    )
}

fn keep(file: &Path, said: &str) -> io::Result<()> {
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    let _one = ONE_AT_A_TIME.lock().unwrap_or_else(PoisonError::into_inner);
    let before = match fs::read(file) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e),
        before => String::from_utf8_lossy(&before.unwrap_or_default()).into_owned(),
    };
    let mut all: Vec<_> = before
        .split(BETWEEN)
        .map(str::trim_end)
        .filter(|one| !one.is_empty())
        .collect();
    all.push(said);
    let newest = &all[all.len().saturating_sub(KEPT)..];
    if let Some(folder) = file.parent() {
        fs::create_dir_all(folder)?;
    }
    fs::write(file, newest.join(BETWEEN) + "\r\n")
}

/// One of our own words.
fn one_of(ours: &[&'static str], theirs: &str) -> Option<&'static str> {
    ours.iter().copied().find(|word| *word == theirs)
}

/// Tenths of a second into the story, as "1:20.4".
fn moment(tenths: u32) -> String {
    format!("{}:{:02}.{}", tenths / 600, tenths / 10 % 60, tenths % 10)
}

fn said(watch: Value, when: &str, pc: &Pc) -> Option<String> {
    let it: FromPage = serde_json::from_value(watch).ok()?;
    let mut lines = Vec::new();
    let look = one_of(LOOKS, &it.look).unwrap_or("another look");
    let made: Vec<_> = it
        .made
        .iter()
        .filter_map(|made| one_of(MADE_OF, made))
        .take(MOST)
        .collect();
    let made = match made.as_slice() {
        [] => String::new(),
        made => format!(", of {}", made.join(" and ")),
    };
    lines.push(format!(
        "{when}  a story of {}:{:02}, {} prints, {} movies, {look}{made}",
        it.seconds / 60,
        it.seconds % 60,
        it.prints,
        it.movies
    ));
    lines.push(format!(
        "  shown {} x {} at {} %, drawn by {}; movies were being copied for {} s",
        it.width,
        it.height,
        it.scale,
        pc.drawn_by(&it.card),
        it.copying
    ));
    lines.push(format!("  {pc}"));
    lines.push(format!(
        "  {:<24}{:>8}{:>10}{:>8}{:>6}{:>6}{:>9}{:>9}{:>7}{:>8}",
        "in ms", "seconds", "a second", "middle", "95 %", "99 %", "longest", "over 34", "50", "100"
    ));
    for q in it.paced.iter().take(MOST) {
        let Some(what) = MOMENTS.get(q.what) else {
            continue;
        };
        lines.push(format!(
            "  {what:<24}{:>8}{:>10}{:>8}{:>6}{:>6}{:>9}{:>9}{:>7}{:>8}",
            q.seconds,
            q.pictures / q.seconds.max(1),
            q.middle,
            q.most,
            q.nearly,
            q.longest,
            q.over34,
            q.over50,
            q.over100
        ));
    }
    for q in it.told.iter().take(MOST) {
        lines.push(format!(
            "  movie at {}: {} x {}, {}; {} pictures, {} left out, {} jumps, {} nudges, waited {} ms",
            moment(q.at),
            q.width,
            q.height,
            if q.copy { "a copy" } else { "the file itself" },
            q.shown,
            q.dropped,
            q.jumps,
            q.nudges,
            q.waited
        ));
    }
    let worst: Vec<_> = it
        .worst
        .iter()
        .take(MOST)
        .filter_map(|&(at, ms, what)| {
            let what = MOMENTS.get(what)?;
            Some(format!("{} {ms} ms ({what})", moment(at)))
        })
        .collect();
    if !worst.is_empty() {
        lines.push(format!("  stood still at {}", worst.join(", ")));
    }
    Some(lines.join("\r\n"))
}

// ---- What the PC is made of -------------------------------------------------------------------------

#[derive(Default)]
struct Pc {
    processor: String,
    cores: usize,
    /// In MB.
    memory: u64,
    free: u64,
    /// On its battery; nothing when nobody knows.
    battery: Option<bool>,
    cards: Vec<String>,
    /// Width, height, and pictures a second.
    screens: Vec<(u32, u32, u32)>,
}

impl Pc {
    fn this() -> Self {
        let (memory, free) = memory();
        let (cards, screens) = cards_and_screens();
        Self {
            processor: processor(),
            cores: std::thread::available_parallelism().map_or(0, usize::from),
            memory,
            free,
            battery: on_battery(),
            cards,
            screens,
        }
    }

    /// Which of the cards Windows knows Edge means. Its own words stay out.
    fn drawn_by(&self, edge_says: &str) -> &str {
        if ["SwiftShader", "Basic Render"]
            .iter()
            .any(|soft| edge_says.contains(soft))
        {
            return "no graphics card";
        }
        let named = self.cards.iter().find(|card| edge_says.contains(*card));
        named.map_or("a graphics card it doesn't name", String::as_str)
    }
}

impl std::fmt::Display for Pc {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let mut screens = String::new();
        for (i, (width, height, hz)) in self.screens.iter().enumerate() {
            let and = if i > 0 { " and " } else { "" };
            write!(screens, "{and}{width} x {height} at {hz} Hz")?;
        }
        let power = match self.battery {
            Some(true) => "on its battery",
            Some(false) => "plugged in",
            None => "power unknown",
        };
        write!(
            f,
            "PC: {}, {} threads; {} MB of memory, {} free; {power}; cards {}; screens {screens}",
            self.processor,
            self.cores,
            self.memory,
            self.free,
            self.cards.join(" and "),
        )
    }
}

fn processor() -> String {
    let key = wide("HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0");
    let value = wide("ProcessorNameString");
    let mut name = [0u16; 128];
    #[allow(clippy::cast_possible_truncation)] // 256.
    let mut long = size_of_val(&name) as u32;
    // SAFETY: it writes no more than it is told there is room for.
    let went = unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            key.as_ptr(),
            value.as_ptr(),
            RRF_RT_REG_SZ,
            std::ptr::null_mut(),
            name.as_mut_ptr().cast(),
            &raw mut long,
        )
    };
    match went {
        0 => text(&name),
        _ => "unknown processor".into(),
    }
}

/// All there is, and how much of it is free, in MB.
fn memory() -> (u64, u64) {
    #[allow(clippy::cast_possible_truncation)] // 64.
    let mut it = MEMORYSTATUSEX {
        dwLength: size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    // SAFETY: only fills in what it is given, which knows its own size.
    unsafe { GlobalMemoryStatusEx(&raw mut it) };
    (it.ullTotalPhys >> 20, it.ullAvailPhys >> 20)
}

fn on_battery() -> Option<bool> {
    let mut it = SYSTEM_POWER_STATUS::default();
    // SAFETY: only fills in what it is given.
    let told = unsafe { GetSystemPowerStatus(&raw mut it) };
    match (told, it.ACLineStatus) {
        (0, _) => None,
        (_, 0) => Some(true),
        (_, 1) => Some(false),
        _ => None,
    }
}

/// Windows lists a card once for each screen it could have.
fn cards_and_screens() -> (Vec<String>, Vec<(u32, u32, u32)>) {
    let (mut cards, mut screens) = (Vec::new(), Vec::new());
    for n in 0..64 {
        #[allow(clippy::cast_possible_truncation)] // 840.
        let mut card = DISPLAY_DEVICEW {
            cb: size_of::<DISPLAY_DEVICEW>() as u32,
            ..Default::default()
        };
        // SAFETY: only fills in what it is given, which knows its own size.
        if unsafe { EnumDisplayDevicesW(std::ptr::null(), n, &raw mut card, 0) } == 0 {
            break;
        }
        let name = text(&card.DeviceString);
        if !name.is_empty() && !cards.contains(&name) {
            cards.push(name);
        }
        if card.StateFlags & DISPLAY_DEVICE_ATTACHED_TO_DESKTOP == 0 {
            continue;
        }
        #[allow(clippy::cast_possible_truncation)] // 220.
        let mut now = DEVMODEW {
            dmSize: size_of::<DEVMODEW>() as u16,
            ..Default::default()
        };
        // SAFETY: the name ends with a zero, as Windows wrote it.
        let told = unsafe {
            EnumDisplaySettingsW(
                card.DeviceName.as_ptr(),
                ENUM_CURRENT_SETTINGS,
                &raw mut now,
            )
        };
        if told != 0 {
            screens.push((now.dmPelsWidth, now.dmPelsHeight, now.dmDisplayFrequency));
        }
    }
    (cards, screens)
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain([0]).collect()
}

fn text(wide: &[u16]) -> String {
    let end = wide.iter().position(|&c| c == 0).unwrap_or(wide.len());
    String::from_utf16_lossy(&wide[..end]).trim().to_owned()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn watch() -> Value {
        json!({
            "seconds": 372, "prints": 120, "movies": 2, "look": "party", "made": ["clay", "paper"],
            "width": 1920, "height": 1080, "scale": 125,
            "card": "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x2786) Direct3D11 vs_5_0 ps_5_0, D3D11)",
            "copying": 35,
            "paced": [{ "what": 2, "pictures": 480, "seconds": 8, "middle": 17, "most": 34, "nearly": 51,
                "longest": 153, "over34": 11, "over50": 4, "over100": 1 }],
            "worst": [[804, 153, 2]],
            "told": [{ "at": 801, "width": 3840, "height": 2160, "copy": false, "shown": 480, "dropped": 12,
                "jumps": 1, "nudges": 2, "waited": 300 }],
        })
    }

    fn pc() -> Pc {
        Pc {
            processor: "A processor".into(),
            cores: 8,
            memory: 16_000,
            free: 4_000,
            battery: Some(true),
            cards: vec![
                "Intel(R) UHD Graphics".into(),
                "NVIDIA GeForce RTX 4070".into(),
            ],
            screens: vec![(2560, 1440, 60), (1920, 1080, 144)],
        }
    }

    #[test]
    fn says_how_a_story_played() {
        let text = said(watch(), "2026-12-29 21:14:05  1.2.3", &pc()).unwrap();
        let lines: Vec<_> = text.split("\r\n").collect();
        assert_eq!(
            lines,
            [
                "2026-12-29 21:14:05  1.2.3  a story of 6:12, 120 prints, 2 movies, party, of clay and paper",
                "  shown 1920 x 1080 at 125 %, drawn by NVIDIA GeForce RTX 4070; movies were being copied for 35 s",
                "  PC: A processor, 8 threads; 16000 MB of memory, 4000 free; on its battery; cards Intel(R) UHD Graphics and NVIDIA GeForce RTX 4070; screens 2560 x 1440 at 60 Hz and 1920 x 1080 at 144 Hz",
                "  in ms                    seconds  a second  middle  95 %  99 %  longest  over 34     50     100",
                "  movie: camera goes in          8        60      17    34    51      153       11      4       1",
                "  movie at 1:20.1: 3840 x 2160, the file itself; 480 pictures, 12 left out, 1 jumps, 2 nudges, waited 300 ms",
                "  stood still at 1:20.4 153 ms (movie: camera goes in)",
            ]
        );
    }

    #[test]
    fn writes_nothing_the_page_made_up() {
        let mut own = watch();
        own["look"] = json!("Emmeline");
        own["made"] = json!(["Quillhaven", "clay"]);
        own["card"] = json!("Tobias");
        own["worst"] = json!([[1, 2, 99]]);
        let text = said(own, "", &pc()).unwrap();
        assert!(
            !text.contains("Emmeline") && !text.contains("Quillhaven") && !text.contains("Tobias")
        );
        assert!(text.contains("another look, of clay") && text.contains("it doesn't name"));
        assert!(!text.contains("stood still"));

        let mut more = watch();
        more["note"] = json!("Emmeline");
        assert_eq!(said(more, "", &pc()), None);
        let mut words = watch();
        words["seconds"] = json!("Emmeline");
        assert_eq!(said(words, "", &pc()), None);
    }

    #[test]
    fn keeps_the_last_few() {
        let own = tempfile::tempdir().unwrap();
        assert_eq!(kept(own.path()), "");
        for n in 1..=7 {
            keep(
                &own.path().join(NAME),
                &format!("watch {n}\r\n  more of {n}"),
            )
            .unwrap();
        }
        let all = kept(own.path());
        assert!(
            all.starts_with("watch 3\r\n  more of 3\r\n\r\nwatch 4"),
            "{all}"
        );
        assert!(all.ends_with("watch 7\r\n  more of 7"), "{all}");
    }

    #[test]
    fn knows_the_pc_it_is_on() {
        let pc = Pc::this();
        assert!(pc.memory > 1000 && pc.free > 0 && pc.cores > 0);
        assert!(!pc.processor.is_empty());
    }
}
