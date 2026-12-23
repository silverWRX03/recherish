//! Working copies (V2): one stand-in for each kind of home movie a family has, made here by FFmpeg
//! itself, and its copy checked by FFmpeg too. In each, the picture goes white and a tone sounds at
//! the same moment, so that it shows if the two come apart.

use std::ffi::OsString;
use std::path::Path;

use common::{color_of_bmp, go, ours, size_of_bmp};
use recherish_ffmpeg::{Failed, Ffmpeg, Lines, Movie, Sounding, file, words};

mod common;

/// When it goes white and the tone sounds, and for how long.
const MOMENT: &str = "between(t,1,1.5)";

/// Makes a movie three seconds long: a moving test picture, filtered and coded as asked.
fn film(ffmpeg: &Ffmpeg, to: &Path, picture: &str, filters: &str, how: &str) {
    let flash = format!("drawbox=c=white:t=fill:enable='{MOMENT}'");
    let tone = format!("aevalsrc='if({MOMENT},0.5*sin(440*2*PI*t),0)':s=48000:d=3");
    let mut all: Vec<OsString> = words("-f lavfi -i").collect();
    all.push(format!("testsrc2={picture}:duration=3,{flash}{filters}").into());
    all.extend(words("-f lavfi -i"));
    all.push(tone.into());
    all.extend(words(how));
    all.push(file(to));
    go(ffmpeg, all);
}

fn look(ffmpeg: &Ffmpeg, movie: &Path) -> Movie {
    ffmpeg.look(movie, &|| false).unwrap()
}

/// What a filter wrote about each picture or sound of a movie.
fn told(ffmpeg: &Ffmpeg, movie: &Path, filter: &str) -> String {
    let mut how: Vec<OsString> = words("-i").collect();
    how.push(file(movie));
    how.extend(words(filter));
    how.extend(words("-f null -"));
    String::from_utf8(go(ffmpeg, how)).unwrap()
}

/// The moments the picture goes white, in seconds.
fn flashes(ffmpeg: &Ffmpeg, movie: &Path) -> Vec<f64> {
    let said = told(
        ffmpeg,
        movie,
        "-an -vf signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-",
    );
    let (mut at, mut white, mut all) = (0.0, false, Vec::new());
    for line in said.lines() {
        if let Some((_, time)) = line.split_once("pts_time:") {
            at = time.trim().parse().unwrap();
        } else if let Some((_, light)) = line.split_once("YAVG=") {
            let is_white = light.trim().parse::<f64>().unwrap() > 215.0;
            if is_white && !white {
                all.push(at);
            }
            white = is_white;
        }
    }
    all
}

/// The moments the tone begins.
fn beeps(ffmpeg: &Ffmpeg, movie: &Path) -> Vec<f64> {
    let said = told(
        ffmpeg,
        movie,
        "-vn -af silencedetect=n=-30dB:d=0.2,ametadata=print:key=lavfi.silence_end:file=-",
    );
    said.lines()
        .filter_map(|l| l.strip_prefix("lavfi.silence_end=")?.trim().parse().ok())
        .collect()
}

/// How many of a movie's pictures look combed, and how many surely don't.
fn combed(ffmpeg: &Ffmpeg, movie: &Path) -> (f64, f64) {
    let said = told(
        ffmpeg,
        movie,
        "-an -vf extractplanes=y,idet,metadata=print:file=-",
    );
    let last = |what: &str| -> f64 {
        let name = format!("lavfi.idet.multiple.{what}=");
        let mut found = said.lines().rev().filter_map(|l| l.strip_prefix(&name));
        found.next().unwrap().trim().parse().unwrap()
    };
    (last("tff") + last("bff"), last("progressive"))
}

/// How many of a movie's pictures don't lean on the ones before them.
fn whole_pictures(ffmpeg: &Ffmpeg, movie: &Path) -> usize {
    let mut how: Vec<OsString> = words("-skip_frame nokey -i").collect();
    how.push(file(movie));
    how.extend(words(
        "-an -vf signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=- -f null -",
    ));
    let said = String::from_utf8(go(ffmpeg, how)).unwrap();
    said.lines().filter(|l| l.starts_with("frame:")).count()
}

struct Want {
    size: (u32, u32),
    rate: f64,
    seconds: f64,
}

/// Copies a movie, and checks everything a copy must be.
fn copied(ffmpeg: &Ffmpeg, from: &Path, want: &Want) -> std::path::PathBuf {
    let name = from.file_name().unwrap().to_string_lossy().into_owned();
    let movie = look(ffmpeg, from);
    assert!(!movie.record.plays_as_it_is(), "{name}: {movie:?}");
    let to = from.with_extension("copy.mp4");
    ffmpeg
        .copy(&movie, None, Sounding::AsItIs, &to, &|| false)
        .unwrap();

    let copy = ffmpeg.record(&to, &|| false).unwrap();
    assert!(copy.plays_as_it_is(), "{name}: {copy:?}");
    let picture = copy.picture.unwrap();
    assert_eq!((picture.width, picture.height), want.size, "{name}");
    assert_eq!(picture.dot_shape, Some(1.0), "{name}");
    assert_eq!(picture.interlaced, Some(false), "{name}");
    assert_eq!(picture.matrix.as_deref(), Some("bt709"), "{name}");
    assert_eq!(picture.rate, picture.steady_rate, "{name}");
    let rate = picture.rate.unwrap().per_second();
    assert!((rate - want.rate).abs() < 0.001, "{name}: {rate}");
    let seconds = copy.duration_sec.unwrap();
    assert!((seconds - want.seconds).abs() < 0.15, "{name}: {seconds}");
    let thought = movie.record.duration_sec.unwrap();
    assert!((seconds - thought).abs() < 0.25, "{name}: {thought}");

    let (bad, good) = combed(ffmpeg, &to);
    // FFmpeg takes the first four or five of any movie for combed.
    assert!(bad <= 5.0 && good > bad, "{name}: {bad} combed, {good} not");

    let (seen, heard) = (flashes(ffmpeg, &to), beeps(ffmpeg, &to));
    assert!(
        !seen.is_empty() && seen.len() == heard.len(),
        "{name}: {seen:?} {heard:?}"
    );
    for (seen, heard) in seen.iter().zip(&heard) {
        let apart = (seen - heard).abs();
        assert!(apart < 1.01 / rate, "{name}: seen {seen}, heard {heard}");
    }
    // Two whole pictures a second at least.
    let whole = whole_pictures(ffmpeg, &to);
    assert!(whole as f64 >= seconds * 2.0 - 1.0, "{name}: {whole}");
    to
}

/// Half pictures, as a tape has them: each line from its own moment.
const HALVES: &str = ",tinterlace=interleave_top";

#[test]
fn a_tape_is_whole_again_and_its_own_shape() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    // As a camcorder sends it down the cable, in Europe and in America: the lower half first.
    let europe = folder.path().join("europe.avi");
    film(
        &ffmpeg,
        &europe,
        "size=720x576:rate=50",
        ",tinterlace=interleave_bottom,setsar=16/15",
        "-c:v dvvideo -pix_fmt yuv420p -c:a pcm_s16le",
    );
    let size = (768, 576);
    let (rate, seconds) = (25.0, 3.0);
    copied(
        &ffmpeg,
        &europe,
        &Want {
            size,
            rate,
            seconds,
        },
    );
    let america = folder.path().join("america.dv");
    film(
        &ffmpeg,
        &america,
        "size=720x480:rate=60000/1001",
        ",tinterlace=interleave_bottom,setsar=8/9",
        "-c:v dvvideo -pix_fmt yuv411p -c:a pcm_s16le -ac 2",
    );
    let size = (640, 480);
    let rate = 30000.0 / 1001.0;
    copied(
        &ffmpeg,
        &america,
        &Want {
            size,
            rate,
            seconds,
        },
    );
}

#[test]
fn a_capture_that_says_nothing_is_seen_for_what_it_is() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    // It names neither its halves nor the shape of its dots, as many capture boxes leave it.
    let from = folder.path().join("capture.avi");
    let says_nothing = ",setfield=prog,setsar=0";
    film(
        &ffmpeg,
        &from,
        "size=720x576:rate=50",
        &format!("{HALVES}{says_nothing}"),
        "-c:v mpeg4 -q:v 3 -c:a pcm_s16le",
    );
    let movie = look(&ffmpeg, &from);
    assert_ne!(movie.picture.interlaced, Some(true));
    assert_eq!(movie.lines, Lines::TopFirst);
    let (size, rate, seconds) = ((768, 576), 25.0, 3.0);
    copied(
        &ffmpeg,
        &from,
        &Want {
            size,
            rate,
            seconds,
        },
    );
}

#[test]
fn camcorder_disc_and_old_pc_movies() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let make = |name: &str, picture: &str, filters: &str, how: &str| {
        let to = folder.path().join(name);
        film(&ffmpeg, &to, picture, filters, how);
        to
    };
    let camcorder = make(
        "00001.MTS",
        "size=1440x1080:rate=50",
        &format!("{HALVES},setsar=4/3"),
        "-c:v libx264 -preset ultrafast -flags +ildct+ilme -x264-params tff=1 -pix_fmt yuv420p \
         -c:a ac3 -f mpegts",
    );
    let seconds = 3.0;
    let (size, rate) = ((1920, 1080), 25.0);
    copied(
        &ffmpeg,
        &camcorder,
        &Want {
            size,
            rate,
            seconds,
        },
    );
    let disc = make(
        "VTS_01_1.VOB",
        "size=720x480:rate=60000/1001",
        &format!("{HALVES},setsar=8/9"),
        "-c:v mpeg2video -b:v 6M -flags +ildct+ilme -c:a mp2 -f vob",
    );
    let (size, rate) = ((640, 480), 30000.0 / 1001.0);
    copied(
        &ffmpeg,
        &disc,
        &Want {
            size,
            rate,
            seconds,
        },
    );
    let pc = make(
        "old pc.wmv",
        "size=640x480:rate=30",
        "",
        "-c:v wmv2 -q:v 4 -c:a wmav2",
    );
    let (size, rate) = ((640, 480), 30.0);
    copied(
        &ffmpeg,
        &pc,
        &Want {
            size,
            rate,
            seconds,
        },
    );
    let phone = make(
        "old phone.3gp",
        "size=176x144:rate=15",
        "",
        "-c:v h263 -c:a aac -aac_coder twoloop -ar 16000 -ac 1",
    );
    let (size, rate) = ((176, 144), 15.0);
    copied(
        &ffmpeg,
        &phone,
        &Want {
            size,
            rate,
            seconds,
        },
    );
    let camera = make(
        "small camera.avi",
        "size=640x480:rate=15",
        "",
        "-c:v mjpeg -pix_fmt yuvj422p -c:a adpcm_ima_wav",
    );
    let (size, rate) = ((640, 480), 15.0);
    copied(
        &ffmpeg,
        &camera,
        &Want {
            size,
            rate,
            seconds,
        },
    );
}

#[test]
fn a_disc_in_pieces_is_as_long_as_all_of_them() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    // Two recordings, one after the other. The disc's clock starts again at the second.
    let one = folder.path().join("one.vob");
    film(
        &ffmpeg,
        &one,
        "size=720x576:rate=50",
        &format!("{HALVES},setsar=16/15"),
        "-c:v mpeg2video -b:v 6M -flags +ildct+ilme -c:a mp2 -f vob",
    );
    let both = folder.path().join("both.vob");
    let piece = std::fs::read(&one).unwrap();
    std::fs::write(&both, [&piece[..], &piece[..]].concat()).unwrap();
    let (size, rate, seconds) = ((768, 576), 25.0, 6.0);
    let copy = copied(
        &ffmpeg,
        &both,
        &Want {
            size,
            rate,
            seconds,
        },
    );
    let seen = flashes(&ffmpeg, &copy);
    assert_eq!(seen.len(), 2, "{seen:?}");
    assert!((seen[1] - 4.0).abs() < 0.15, "{seen:?}");

    // A part of the second recording is found too, though the disc's clock says it was before.
    let part = folder.path().join("part.mp4");
    let movie = look(&ffmpeg, &both);
    assert!(movie.restarts && !look(&ffmpeg, &one).restarts);
    ffmpeg
        .copy(&movie, Some(&(3.6..5.1)), Sounding::AsItIs, &part, &|| {
            false
        })
        .unwrap();
    let (seen, heard) = (flashes(&ffmpeg, &part), beeps(&ffmpeg, &part));
    assert!((seen[0] - 0.4).abs() < 0.15, "{seen:?}");
    assert!((heard[0] - seen[0]).abs() < 0.1, "{seen:?} {heard:?}");
    let seconds = ffmpeg.record(&part, &|| false).unwrap().duration_sec;
    assert!((seconds.unwrap() - 1.5).abs() < 0.1, "{seconds:?}");
}

#[test]
fn a_phone_held_upright_whose_pace_wanders() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let flat = folder.path().join("flat.mov");
    // Pictures left out here and there, as in the dusk.
    film(
        &ffmpeg,
        &flat,
        "size=1280x720:rate=30",
        ",select='not(eq(mod(n,7),3))*not(between(n,50,58))'",
        "-fps_mode vfr -c:v mpeg4 -q:v 4 -c:a aac",
    );
    let turned = folder.path().join("turned.mov");
    let mut turn: Vec<OsString> = words("-display_rotation 90 -i").collect();
    turn.push(file(&flat));
    turn.extend(words("-c copy"));
    turn.push(file(&turned));
    go(&ffmpeg, turn);
    let (size, rate, seconds) = ((720, 1280), 30.0, 3.0);
    copied(
        &ffmpeg,
        &turned,
        &Want {
            size,
            rate,
            seconds,
        },
    );
}

#[test]
fn sound_that_starts_late_or_has_a_hole_stays_in_step() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let whole = folder.path().join("whole.mkv");
    film(
        &ffmpeg,
        &whole,
        "size=640x480:rate=25",
        "",
        "-c:v mpeg4 -q:v 4 -c:a pcm_s16le",
    );
    let (size, rate, seconds) = ((640, 480), 25.0, 3.0);
    let late = folder.path().join("late.mkv");
    let mut how: Vec<OsString> = words("-i").collect();
    how.push(file(&whole));
    how.extend(words("-c:v copy -af"));
    how.push("aselect='gt(t,0.4)*not(between(t,0.6,0.8))'".into());
    how.extend(words("-c:a pcm_s16le"));
    how.push(file(&late));
    go(&ffmpeg, how);
    copied(
        &ffmpeg,
        &late,
        &Want {
            size,
            rate,
            seconds,
        },
    );
}

/// Three seconds of one color, told in the wide, bright colors (HLG) an iPhone films in.
fn bright(ffmpeg: &Ffmpeg, to: &Path, color: &str, size: &str) {
    let make = format!(
        "-f lavfi -i color=c={color}:size={size}:rate=30:duration=3 -vf \
         zscale=tin=bt709:min=bt709:pin=bt709:rin=full:t=arib-std-b67:m=bt2020nc:p=bt2020:r=limited:npl=203,format=yuv422p10le \
         -c:v prores_ks -color_trc arib-std-b67 -color_primaries bt2020 -colorspace bt2020nc"
    );
    go(ffmpeg, words(&make).chain([file(to)]).collect());
}

/// The color a movie shows, read as any player would.
fn color(ffmpeg: &Ffmpeg, movie: &Path) -> [f64; 3] {
    let mut show: Vec<OsString> = words("-ss 1 -i").collect();
    show.push(file(movie));
    show.extend(words(
        "-frames:v 1 -pix_fmt bgr24 -c:v bmp -f image2pipe pipe:1",
    ));
    color_of_bmp(&go(ffmpeg, show))
}

fn near(got: [f64; 3], want: [f64; 3], within: f64) -> bool {
    got.iter().zip(want).all(|(g, w)| (g - w).abs() <= within)
}

#[test]
fn colors_come_out_as_they_were_filmed() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    // A bright phone movie, larger than any copy. Skin and sweaters stay; white eases down a little.
    for (color_of, want, within) in [
        ("0xb04030", [176.0, 64.0, 48.0], 14.0),
        ("0x808080", [128.0, 128.0, 128.0], 6.0),
        ("0xffffff", [228.0, 228.0, 228.0], 12.0),
    ] {
        let from = folder.path().join(format!("bright {color_of}.mov"));
        bright(&ffmpeg, &from, color_of, "2560x1440");
        let to = from.with_extension("copy.mp4");
        let movie = look(&ffmpeg, &from);
        ffmpeg
            .copy(&movie, None, Sounding::AsItIs, &to, &|| false)
            .unwrap();
        let picture = ffmpeg.record(&to, &|| false).unwrap().picture.unwrap();
        assert_eq!((picture.width, picture.height), (1920, 1080));
        assert_eq!(picture.transfer.as_deref(), Some("bt709"));
        let got = color(&ffmpeg, &to);
        assert!(near(got, want, within), "{color_of}: {got:?}");
        let still = ffmpeg.still(&movie, 1.0, &|| false).unwrap();
        assert_eq!(size_of_bmp(&still), (2560, 1440));
        let got = color_of_bmp(&still);
        assert!(near(got, want, within), "{color_of}, still: {got:?}");
    }
    // An old camera, whose every dot uses the whole range, and a small and a large movie that leave out
    // how their colors are meant.
    for (name, how) in [
        (
            "camera.avi",
            "-vf scale=out_range=pc,format=yuvj422p -c:v mjpeg -q:v 2",
        ),
        (
            "small.avi",
            "-vf scale=out_color_matrix=smpte170m -pix_fmt yuv420p -c:v mpeg4 -q:v 2",
        ),
        (
            "large.avi",
            "-vf scale=1920:1080:out_color_matrix=bt709 -pix_fmt yuv420p -c:v mpeg4 -q:v 2",
        ),
    ] {
        let from = folder.path().join(name);
        let make = "-f lavfi -i color=c=0xb04030:size=640x480:rate=25:duration=3";
        let how = words(make).chain(words(how)).chain([file(&from)]);
        go(&ffmpeg, how.collect());
        let movie = look(&ffmpeg, &from);
        let to = from.with_extension("copy.mp4");
        ffmpeg
            .copy(&movie, None, Sounding::AsItIs, &to, &|| false)
            .unwrap();
        for got in [
            color(&ffmpeg, &to),
            color_of_bmp(&ffmpeg.still(&movie, 1.0, &|| false).unwrap()),
        ] {
            assert!(near(got, [176.0, 64.0, 48.0], 6.0), "{name}: {got:?}");
        }
    }
}

#[test]
fn a_movie_that_plays_already_is_left_alone() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let phone = folder.path().join("phone.mp4");
    let how = "-c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac";
    film(&ffmpeg, &phone, "size=640x360:rate=30", "", how);
    assert!(look(&ffmpeg, &phone).record.plays_as_it_is());
    let halves = "-c:v libx264 -preset ultrafast -flags +ildct+ilme -x264-params tff=1 \
                  -pix_fmt yuv420p -c:a aac";
    let camera = "-c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a pcm_s16le";
    // The same picture, but half and half, or in bright colors, or with sound an old camera wrote.
    for (name, filters, how) in [
        ("halves.mp4", "", halves),
        ("bright.mp4", ",setparams=color_trc=arib-std-b67", how),
        ("camera.mov", "", camera),
        ("other.mkv", "", how),
    ] {
        let from = folder.path().join(name);
        film(&ffmpeg, &from, "size=640x360:rate=30", filters, how);
        assert!(!look(&ffmpeg, &from).record.plays_as_it_is(), "{name}");
    }
}

#[test]
fn a_song_or_a_damaged_file_is_not_a_movie() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let song = folder.path().join("song.wav");
    let make = words("-f lavfi -i sine=duration=1").chain([file(&song)]);
    go(&ffmpeg, make.collect());
    let torn = folder.path().join("torn.mpg");
    std::fs::write(&torn, vec![7; 5000]).unwrap();
    for not in [song, torn] {
        let refused = ffmpeg.look(&not, &|| false);
        assert!(
            matches!(refused, Err(Failed::Refused(_))),
            "{}",
            not.display()
        );
    }
}

/// Only the seconds that Watch shows, ready long before the whole of a long tape is.
#[test]
fn a_part_begins_where_it_should() {
    let Some(ffmpeg) = ours() else { return };
    let folder = tempfile::tempdir().unwrap();
    let tape = folder.path().join("tape.avi");
    film(
        &ffmpeg,
        &tape,
        "size=720x576:rate=50",
        ",tinterlace=interleave_bottom,setsar=16/15",
        "-c:v dvvideo -pix_fmt yuv420p -c:a pcm_s16le",
    );
    let phone = folder.path().join("phone.mov");
    film(
        &ffmpeg,
        &phone,
        "size=640x360:rate=30",
        "",
        "-c:v mpeg4 -g 60 -q:v 4 -c:a aac",
    );
    for (from, rate) in [(tape, 25.0), (phone, 30.0)] {
        let to = from.with_extension("part.mp4");
        let movie = look(&ffmpeg, &from);
        ffmpeg
            .copy(&movie, Some(&(0.6..2.1)), Sounding::AsItIs, &to, &|| false)
            .unwrap();
        let part = ffmpeg.record(&to, &|| false).unwrap();
        assert!(part.plays_as_it_is());
        let seconds = part.duration_sec.unwrap();
        assert!((seconds - 1.5).abs() < 0.1, "{seconds}");
        // It goes white at 1.0 in the movie.
        let (seen, heard) = (flashes(&ffmpeg, &to), beeps(&ffmpeg, &to));
        assert!((seen[0] - 0.4).abs() < 1.01 / rate, "{seen:?}");
        assert!((heard[0] - 0.4).abs() < 1.01 / rate, "{heard:?}");
    }
}
