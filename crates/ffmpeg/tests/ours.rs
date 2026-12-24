//! The FFmpeg we build ourselves: that it is made as decided (L4), opens what families have, and does
//! what the app will ask of it. Every movie here is made by FFmpeg itself.
//!
//! It is looked for in `ffmpeg/built`, where `ffmpeg/README.md` says to put it. Where it hasn't been
//! built these tests pass over it, except on GitHub, where it must be there.

use std::ffi::OsString;
use std::path::Path;
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use common::{FOR_TV, PATIENCE, color_of_bmp, go, movie, ours, says, size_of_bmp};
use recherish_ffmpeg::{Failed, file, words};

mod common;

#[test]
fn it_is_built_as_decided() {
    let Some(ffmpeg) = ours() else { return };
    let how = says(&ffmpeg, "-buildconf");
    for with in [
        "--enable-gpl",
        "--enable-version3",
        "--enable-libx264",
        "--enable-libzimg",
        "--enable-libdav1d",
        "--disable-autodetect",
        "--disable-network",
    ] {
        assert!(how.contains(with), "{with}\n{how}");
    }
    assert!(!how.contains("nonfree"), "{how}");
    // Nor does it say where on somebody's disk it was built.
    assert!(how.contains("--prefix=./made"), "{how}");
    let license = says(&ffmpeg, "-L");
    assert!(license.contains("GNU General Public License") && license.contains("version 3"));
}

#[test]
fn it_reaches_files_and_nothing_else() {
    let Some(ffmpeg) = ours() else { return };
    let ways = says(&ffmpeg, "-protocols");
    let mut ways: Vec<&str> = ways.lines().skip(1).map(str::trim).collect();
    ways.retain(|w| !w.is_empty() && !w.ends_with(':'));
    ways.sort_unstable();
    ways.dedup();
    assert_eq!(ways, ["concat", "file", "pipe"]);
    // Kinds of "movie" that are a list of other files.
    let kinds = says(&ffmpeg, "-demuxers");
    for list in [" hls ", " dash ", " concat ", " imf ", " sdp ", " rtsp "] {
        assert!(!kinds.contains(list), "{list}");
    }
}

#[test]
fn it_opens_what_families_have() {
    let Some(ffmpeg) = ours() else { return };
    let (kinds, codings) = (says(&ffmpeg, "-demuxers"), says(&ffmpeg, "-decoders"));
    let has = |all: &str, name: &str| {
        let mut names = all.lines().filter_map(|l| l.split_whitespace().nth(1));
        names.any(|n| n.split(',').any(|n| n == name))
    };
    // Phones, camcorders, tapes copied to a PC, burned discs, and cameras that also filmed.
    for kind in
        "mov mp4 3gp avi mpegts mpeg asf dv matroska webm flv rm ogg mjpeg mpegvideo wav mp3 aac \
                 amr caf flac"
            .split_whitespace()
    {
        assert!(has(&kinds, kind), "{kind}");
    }
    for coding in
        "h264 hevc libdav1d mpeg1video mpeg2video mpeg4 msmpeg4v1 msmpeg4v2 msmpeg4 h263 \
                   h263p dvvideo mjpeg wmv1 wmv2 wmv3 vc1 flv vp6f vp8 vp9 svq1 svq3 cinepak indeo3 \
                   indeo4 indeo5 rv10 rv20 rv30 rv40 theora prores qtrle rpza msrle msvideo1 huffyuv \
                   aac ac3 eac3 mp2 mp3 amrnb amrwb wmav1 wmav2 wmapro pcm_s16le pcm_s16be pcm_dvd \
                   pcm_bluray pcm_mulaw pcm_alaw adpcm_ima_wav adpcm_ima_qt adpcm_ms qdm2 mace6 alac \
                   flac vorbis opus cook nellymoser"
            .split_whitespace()
    {
        assert!(has(&codings, coding), "{coding}");
    }
}

#[test]
fn it_makes_a_movie_any_tv_plays_and_reads_it_back() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let to = folder.path().join("for TV.mp4");
    movie(&ffmpeg, &to, "640x360", FOR_TV);
    let record = ffmpeg.record(&to, &|| false).unwrap();
    let picture = record.picture.unwrap();
    assert_eq!(picture.coding, "h264");
    assert_eq!((picture.width, picture.height), (640, 360));
    assert_eq!(record.sound.unwrap().coding, "aac");
    assert!((record.duration_sec.unwrap() - 2.0).abs() < 0.1);
}

#[test]
fn old_kinds_become_a_movie_the_app_can_play() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let old = [
        (
            "tape.avi",
            "720x576",
            "-c:v dvvideo -pix_fmt yuv420p -c:a pcm_s16le",
        ),
        ("camera.dv", "720x576", "-target pal-dv"),
        (
            "camcorder.mts",
            "720x480",
            "-c:v libx264 -pix_fmt yuv420p -c:a ac3 -f mpegts",
        ),
        ("disc.vob", "720x576", "-c:v mpeg2video -c:a mp2 -f vob"),
        ("old pc.wmv", "640x480", "-c:v wmv2 -c:a wmav2"),
        (
            "old phone.3gp",
            "176x144",
            "-c:v h263 -c:a aac -ar 16000 -ac 1",
        ),
        ("download.avi", "640x480", "-c:v msmpeg4v3 -c:a mp2"),
        (
            "small camera.avi",
            "640x480",
            "-c:v mjpeg -pix_fmt yuvj422p -c:a adpcm_ima_wav",
        ),
        ("shared.mkv", "640x480", "-c:v mpeg4 -c:a ac3"),
    ];
    for (name, size, how) in old {
        let from = folder.path().join(name);
        movie(&ffmpeg, &from, size, how);
        let to = from.with_extension("copy.mp4");
        let mut again: Vec<OsString> = words("-i").collect();
        again.push(file(&from));
        again.extend(words(FOR_TV));
        again.push(file(&to));
        go(&ffmpeg, again);
        let copy = ffmpeg.record(&to, &|| false).unwrap();
        assert_eq!(copy.picture.unwrap().coding, "h264", "{name}");
        assert!(copy.sound.is_some(), "{name}");
        assert!(
            (copy.duration_sec.unwrap() - 2.0).abs() < 0.2,
            "{name}: {:?}",
            copy.duration_sec
        );
    }
}

#[test]
fn bright_phone_movies_come_into_ordinary_colors() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let from = folder.path().join("bright.mov");
    // A mid gray and a red, told in the wide, bright colors (HLG) an iPhone films in.
    let make = "-f lavfi -i color=c=0xb04030:size=320x180:rate=25:duration=1 -vf \
                zscale=tin=bt709:min=bt709:pin=bt709:rin=full:t=arib-std-b67:m=bt2020nc:p=bt2020:r=limited:npl=203,format=yuv422p10le \
                -c:v prores_ks -color_trc arib-std-b67 -color_primaries bt2020 -colorspace bt2020nc";
    go(
        &ffmpeg,
        words(make).chain([file(&from)]).collect::<Vec<_>>(),
    );
    let mut show: Vec<OsString> = words("-i").collect();
    show.push(file(&from));
    show.extend(words(
        "-frames:v 1 -vf \
         zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=clip,zscale=t=bt709:m=bt709:r=limited,format=bgr24 \
         -c:v bmp -f image2pipe pipe:1",
    ));
    let [red, green, blue] = color_of_bmp(&go(&ffmpeg, show));
    // The red it was, not a pale one.
    assert!((red - 176.0).abs() < 25.0, "{red} {green} {blue}");
    assert!((green - 64.0).abs() < 25.0, "{red} {green} {blue}");
    assert!((blue - 48.0).abs() < 25.0, "{red} {green} {blue}");
}

#[test]
fn a_still_is_upright_and_its_own_shape() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    // A tape's dots are a little wider than high.
    let tape = folder.path().join("tape.avi");
    movie(
        &ffmpeg,
        &tape,
        "720x576",
        "-vf setsar=16/15 -c:v dvvideo -pix_fmt yuv420p -c:a pcm_s16le",
    );
    let tape = ffmpeg.look(&tape, &|| false).unwrap();
    let still = ffmpeg.still(&tape, 0.5, &|| false).unwrap();
    assert_eq!(size_of_bmp(&still), (768, 576));

    // A phone held upright films sideways, and says so.
    let flat = folder.path().join("flat.mp4");
    movie(&ffmpeg, &flat, "640x360", FOR_TV);
    let turned = folder.path().join("turned.mp4");
    let mut turn: Vec<OsString> = words("-display_rotation 90 -i").collect();
    turn.push(file(&flat));
    turn.extend(words("-c copy"));
    turn.push(file(&turned));
    go(&ffmpeg, turn);
    let turned = ffmpeg.look(&turned, &|| false).unwrap();
    let still = ffmpeg.still(&turned, 0.5, &|| false).unwrap();
    assert_eq!(size_of_bmp(&still), (360, 640));

    // Past the end there is no picture, and that is said.
    let flat = ffmpeg.look(&flat, &|| false).unwrap();
    assert!(matches!(
        ffmpeg.still(&flat, 90.0, &|| false),
        Err(Failed::Refused(_))
    ));
}

#[test]
fn a_file_name_is_never_an_instruction() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let plain = folder.path().join("plain.mp4");
    movie(&ffmpeg, &plain, "320x180", FOR_TV);
    for name in [
        "-y.mp4",
        "June%03d.mp4",
        "a, b [c]; 'd'.mp4",
        "Été chez mémé 👵.mp4",
        "100% &calc& ^fun!.mp4",
        "concat;plain.mp4",
    ] {
        let odd = folder.path().join(name);
        std::fs::copy(&plain, &odd).unwrap();
        let looked = ffmpeg.look(&odd, &|| false).unwrap();
        assert!(ffmpeg.still(&looked, 0.5, &|| false).is_ok(), "{name}");
    }
    // Longer than Windows' old limit for a path.
    let mut deep = folder.path().to_owned();
    for _ in 0..6 {
        deep.push("a folder with quite a long name, as some families have them");
    }
    std::fs::create_dir_all(&deep).unwrap();
    let deep = deep.join("deep.mp4");
    std::fs::copy(&plain, &deep).unwrap();
    assert!(ffmpeg.record(&deep, &|| false).unwrap().picture.is_some());
}

#[test]
fn a_file_is_never_written_over_and_a_damaged_one_is_refused() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let mine = folder.path().join("mine.mp4");
    std::fs::write(&mine, "not a movie at all").unwrap();
    let mut over: Vec<OsString> = words("-f lavfi -i testsrc2=duration=1").collect();
    over.push(file(&mine));
    assert!(matches!(
        ffmpeg.run(over, PATIENCE, &|| false),
        Err(Failed::Refused(_))
    ));
    assert_eq!(std::fs::read(&mine).unwrap(), b"not a movie at all");
    assert!(matches!(
        ffmpeg.record(&mine, &|| false),
        Err(Failed::Refused(_))
    ));
}

#[test]
fn a_movie_that_never_says_how_long_it_is_is_measured() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let make = |name: &str, how: &str| {
        let to = folder.path().join(name);
        movie(&ffmpeg, &to, "320x240", how);
        to
    };
    let long = |movie: &Path| {
        let said = ffmpeg.record(movie, &|| false).unwrap().duration_sec;
        assert_eq!(said, None, "{}", movie.display());
        ffmpeg.look(movie, &|| false).unwrap().record.duration_sec
    };
    // As a browser records, or a program that was ended in the middle; and pictures with nothing around
    // them.
    let going = make("going.mkv", &format!("{FOR_TV} -live 1"));
    let bare = make("bare.m2v", "-c:v mpeg2video -an -f image2pipe");
    let bare_too = bare.clone();
    for movie in [going, bare] {
        let long = long(&movie).unwrap();
        assert!((long - 2.0).abs() < 0.05, "{}: {long}", movie.display());
    }
    // While it is being added, too.
    let added = ffmpeg.look_at_new(&bare_too, &|| false).unwrap();
    assert!((added.record.duration_sec.unwrap() - 2.0).abs() < 0.05);
    // Half of it came.
    let torn = make("torn.wmv", "-c:v wmv2 -c:a wmav2");
    let bytes = std::fs::read(&torn).unwrap();
    std::fs::write(&torn, &bytes[..bytes.len() / 2]).unwrap();
    let half = long(&torn).unwrap();
    assert!((0.5..1.5).contains(&half), "{half}");
    // One picture is a photo, whatever it is called.
    let photo = make(
        "photo.mp4",
        "-c:v mjpeg -pix_fmt yuvj420p -frames:v 1 -an -f image2pipe",
    );
    assert_eq!(long(&photo), None);
}

/// Work without an end, at the pace of a clock, that holds `to` open.
fn endless(to: &Path) -> Vec<OsString> {
    let how =
        words("-re -f lavfi -i testsrc2=size=64x64 -c:v rawvideo -f framemd5 -flush_packets 1");
    how.chain([file(to)]).collect()
}

/// Windows lets a file go only when nobody holds it any more.
fn let_go_within(what: &Path, patience: Duration) -> bool {
    let start = Instant::now();
    while start.elapsed() < patience {
        if std::fs::remove_file(what).is_ok() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    false
}

#[test]
fn it_stops_when_it_is_asked_to() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let to = folder.path().join("endless.txt");
    let stop = AtomicBool::new(false);
    std::thread::scope(|s| {
        let work = s.spawn(|| ffmpeg.run(endless(&to), PATIENCE, &|| stop.load(Ordering::Relaxed)));
        while !to.exists() {
            std::thread::sleep(Duration::from_millis(20));
        }
        let asked = Instant::now();
        stop.store(true, Ordering::Relaxed);
        assert!(matches!(work.join().unwrap(), Err(Failed::Stopped)));
        assert!(asked.elapsed() < Duration::from_secs(1));
    });
    assert!(let_go_within(&to, Duration::from_secs(2)));

    let again = folder.path().join("again.txt");
    let short = Duration::from_millis(300);
    assert!(matches!(
        ffmpeg.run(endless(&again), short, &|| false),
        Err(Failed::TooLong)
    ));
}

#[test]
fn a_busy_pc_costs_no_movie() {
    let Some(ffmpeg) = ours() else { return };
    let patience = Duration::from_secs(3);
    let work = |how: &str| ffmpeg.run(words(how), patience, &|| false);
    // It takes its time and does next to nothing, as when everything else on the PC comes first.
    let waits = "-re -f lavfi -i testsrc2=size=64x64:duration=5 -f null -";
    let done = work(waits);
    assert!(done.is_ok(), "{done:?}");
    // This one is hard at work, and would be for ever.
    let endless = "-f lavfi -i testsrc2=size=640x480 -f null -";
    assert!(matches!(work(endless), Err(Failed::TooLong)));

    // Every core has something else to do for far longer than it may work: it is waited for all the same.
    let begun = Instant::now();
    let busy = Duration::from_secs(8);
    std::thread::scope(|s| {
        for _ in 0..std::thread::available_parallelism().map_or(1, usize::from) {
            s.spawn(|| while begun.elapsed() < busy {});
        }
        let short = "-f lavfi -i testsrc2=size=64x64:duration=1 -f null -";
        let done = ffmpeg.run(words(short), Duration::from_secs(1), &|| false);
        assert!(done.is_ok(), "{done:?}");
    });
}

/// Set for the program that the test below starts and then ends.
const PRETEND: &str = "RECHERISH_TEST_ENDLESS";

#[test]
fn it_ends_when_the_app_is_gone() {
    let Some(ffmpeg) = ours() else { return };
    if let Some(to) = std::env::var_os(PRETEND) {
        let _ = ffmpeg.run(endless(Path::new(&to)), PATIENCE, &|| false);
        return;
    }
    let folder = tempfile::tempdir().unwrap();
    let to = folder.path().join("endless.txt");
    let mut app = Command::new(std::env::current_exe().unwrap())
        .args(["--exact", "it_ends_when_the_app_is_gone"])
        .env(PRETEND, &to)
        .spawn()
        .unwrap();
    let start = Instant::now();
    while !to.exists() && start.elapsed() < PATIENCE {
        std::thread::sleep(Duration::from_millis(20));
    }
    assert!(std::fs::remove_file(&to).is_err(), "it isn't at work");
    // As in a crash: nothing gets the chance to tidy up.
    app.kill().unwrap();
    app.wait().unwrap();
    assert!(let_go_within(&to, Duration::from_secs(5)));
}
