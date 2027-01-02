//! Hands photos and movies to the page, from the boxes and their small copies and nowhere else:
//! `https://box.localhost/<box id>/original/<file>` and `/<box id>/small/<file>`. Our own songs are
//! `/songs/<set>/<song>.m4a`. An original may still be where it lay on the PC: the page names it as if it were in the
//! box, and only what was added to that box can be had.
//!
//! A movie is asked for in ranges, and gets a few megabytes at a time however much is asked, so
//! jumping far into a very large one is as quick as starting it.

use std::io::{self, Read, Seek, SeekFrom};
use std::ops::Range;
use std::path::{Path, PathBuf};

use boxes::{BoxId, Library, open_source};
use tauri::http::{HeaderValue, Method, Request, Response, StatusCode, header};

use crate::adding::Hands;
use crate::diary;
use crate::filming::Filming;
use crate::songs::Songs;

pub const SCHEME: &str = "box";
const MOST_AT_ONCE: u64 = 4 << 20;

pub fn answer(
    library: &Library,
    hands: &Hands,
    filming: &Filming,
    songs: &Songs,
    request: &Request<Vec<u8>>,
) -> Response<Vec<u8>> {
    if request.method() != Method::GET {
        return empty(StatusCode::METHOD_NOT_ALLOWED);
    }
    let asked = request.uri().path();
    let path = if let Some(number) = asked.strip_prefix("/arriving/") {
        // A file being added, that the page was asked for a picture of.
        hands.shown(number)
    } else if let Some(name) = asked.strip_prefix("/filming/") {
        filming.lies(name)
    } else if let Some(song) = asked.strip_prefix("/songs/") {
        let song = song.strip_suffix(".m4a").and_then(|s| s.split_once('/'));
        song.and_then(|(set, song)| songs.find(set, song))
    } else {
        find(library, asked)
    };
    let Some(path) = path else {
        return empty(StatusCode::NOT_FOUND);
    };
    let range = request.headers().get(header::RANGE);
    let range = range.and_then(|v| v.to_str().ok());
    // A photo is read where it lies, and may be called anything there. What it is, its name in the box says.
    let by_name = asked.contains("/original/");
    let kind = kind_of(if by_name { Path::new(asked) } else { &path });
    read(&path, kind, range, stays(asked)).unwrap_or_else(|e| {
        eprintln!("a file can't be handed over: {e}");
        diary::note("a file can't be shown", [(&e).into()]);
        empty(StatusCode::NOT_FOUND)
    })
}

/// Whether what was asked for is always the same under its name, so that the window may keep it. A file in a box is
/// called after what is in it, and so are the photos made ready for a video. But files being added are counted
/// from one again each day, and every video has a "film-0.mp4": kept, it would be another family's movie. A song of
/// ours may be another one in the next Recherish.
fn stays(asked: &str) -> bool {
    let changes = ["/arriving/", "/filming/film-", "/songs/"];
    !changes.iter().any(|begins| asked.starts_with(begins))
}

/// The library makes sure of every part: the id, the name, and that no link leads out of the box.
fn find(library: &Library, path: &str) -> Option<PathBuf> {
    let mut parts = path.strip_prefix('/')?.split('/');
    let (id, kind, name) = (parts.next()?, parts.next()?, parts.next()?);
    if parts.next().is_some() {
        return None;
    }
    let id = BoxId::parse(id).ok()?;
    match kind {
        "original" => library.original(id, name).ok(),
        "small" => library.small_copy(id, name).ok()?,
        _ => None,
    }
}

fn read(
    path: &Path,
    kind: &'static str,
    range: Option<&str>,
    stays: bool,
) -> io::Result<Response<Vec<u8>>> {
    let mut file = open_source(path)?;
    let size = file.metadata()?.len();
    let part = match range.map(|r| part_of(r, size)) {
        None => 0..size,
        Some(Some(part)) => part,
        Some(None) => {
            let mut answer = empty(StatusCode::RANGE_NOT_SATISFIABLE);
            let whole = format!("bytes */{size}")
                .parse()
                .map_err(io::Error::other)?;
            answer.headers_mut().insert(header::CONTENT_RANGE, whole);
            return Ok(answer);
        }
    };
    let length = part.end - part.start;
    let mut body = Vec::with_capacity(usize::try_from(length).map_err(io::Error::other)?);
    file.seek(SeekFrom::Start(part.start))?;
    file.take(length).read_to_end(&mut body)?;

    let keep = if stays {
        "private, max-age=31536000, immutable"
    } else {
        "no-store"
    };
    let mut answer = Response::builder()
        .header(header::CONTENT_TYPE, kind)
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(header::ACCEPT_RANGES, "bytes")
        // Only this window can ask, and it draws small copies from what it gets.
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(header::CACHE_CONTROL, keep);
    if range.is_some() {
        let said = format!("bytes {}-{}/{size}", part.start, part.end - 1);
        answer = answer
            .status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_RANGE, said);
    }
    answer.body(body).map_err(io::Error::other)
}

/// What to send for `bytes=100-`, `bytes=100-199` or `bytes=-100`: as much as fits in one answer.
/// Nothing when it lies outside the file, or isn't one plain range.
fn part_of(range: &str, size: u64) -> Option<Range<u64>> {
    let (from, to) = range.trim().strip_prefix("bytes=")?.split_once('-')?;
    let (start, end) = if from.is_empty() {
        let last: u64 = to.parse().ok()?;
        (size.saturating_sub(last), size)
    } else {
        let start: u64 = from.parse().ok()?;
        let end = match to {
            "" => size,
            _ => to.parse::<u64>().ok()?.saturating_add(1).min(size),
        };
        (start, end)
    };
    (start < end).then(|| start..end.min(start + MOST_AT_ONCE))
}

fn kind_of(path: &Path) -> &'static str {
    let ending = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or_default();
    match ending.to_ascii_lowercase().as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "avif" => "image/avif",
        "bmp" => "image/bmp",
        // Older phones' movies are the same kind inside.
        "mp4" | "m4v" | "3gp" | "3g2" | "3gp2" | "3gpp" => "video/mp4",
        "mov" => "video/quicktime",
        "wav" => "audio/wav",
        "mp3" => "audio/mpeg",
        "m4a" | "m4b" => "audio/mp4",
        "ogg" | "oga" | "opus" => "audio/ogg",
        "flac" => "audio/flac",
        "aac" => "audio/aac",
        // On its way into the box still. Only a movie's kind has to be said: Edge looks inside a photo.
        "part" => "video/mp4",
        _ => "application/octet-stream",
    }
}

pub fn empty(status: StatusCode) -> Response<Vec<u8>> {
    let mut answer = Response::new(Vec::new());
    *answer.status_mut() = status;
    let anyone = HeaderValue::from_static("*");
    answer
        .headers_mut()
        .insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, anyone);
    answer
}

#[cfg(test)]
mod tests {
    use std::fs::File;

    use super::*;

    #[test]
    fn only_what_is_called_after_what_is_in_it_may_be_kept() -> io::Result<()> {
        let folder = tempfile::tempdir()?;
        let path = folder.path().join("a.mp4");
        std::fs::write(&path, "a movie")?;
        for (asked, kept) in [
            ("/6f1c/original/3b9e.mp4", true),
            ("/6f1c/small/3b9e-1600.webp", true),
            ("/filming/3b9e-1600.webp", true),
            ("/filming/film-0.mp4", false),
            ("/arriving/3", false),
            ("/songs/golden-hour/porch-light.m4a", false),
        ] {
            let answer = read(&path, kind_of(&path), None, stays(asked))?;
            let said = &answer.headers()[header::CACHE_CONTROL];
            assert_eq!(said != "no-store", kept, "{asked}");
        }
        Ok(())
    }

    #[test]
    fn a_range_is_cut_to_what_fits_in_one_answer() {
        assert_eq!(part_of("bytes=0-", 100), Some(0..100));
        assert_eq!(part_of("bytes=10-19", 100), Some(10..20));
        assert_eq!(part_of("bytes=90-500", 100), Some(90..100));
        assert_eq!(part_of("bytes=-30", 100), Some(70..100));
        assert_eq!(part_of("bytes=-300", 100), Some(0..100));
        assert_eq!(part_of("bytes=0-", 1 << 40), Some(0..MOST_AT_ONCE));
        let deep = 1 << 39;
        assert_eq!(
            part_of(&format!("bytes={deep}-"), 1 << 40),
            Some(deep..deep + MOST_AT_ONCE)
        );
    }

    #[test]
    fn a_range_outside_the_file_or_of_another_kind_is_refused() {
        for range in [
            "bytes=100-",
            "bytes=20-10",
            "bytes=-0",
            "bytes=a-b",
            "items=0-1",
        ] {
            assert_eq!(part_of(range, 100), None, "{range}");
        }
        assert_eq!(part_of("bytes=0-1,5-6", 100), None);
        assert_eq!(part_of("bytes=0-", 0), None);
        assert_eq!(part_of(&format!("bytes={}-{0}", u64::MAX), 100), None);
    }

    /// The other file servers people have used here stall far into a very large movie.
    #[test]
    fn far_into_a_very_large_movie_is_as_quick_as_its_start() -> io::Result<()> {
        let folder = tempfile::tempdir()?;
        let path = folder.path().join("a.mp4");
        let size: u64 = 6 << 30;
        let far = size / 10 * 8;
        let mut file = File::create(&path)?;
        // Mostly a hole, so the test doesn't write six gigabytes.
        make_sparse(&file)?;
        file.set_len(size)?;
        file.seek(SeekFrom::Start(far))?;
        io::Write::write_all(&mut file, b"the lake")?;
        drop(file);

        let begun = std::time::Instant::now();
        let range = format!("bytes={far}-");
        let answer = read(&path, kind_of(&path), Some(&range), true)?;
        assert_eq!(answer.status(), StatusCode::PARTIAL_CONTENT);
        assert_eq!(answer.headers()[header::CONTENT_TYPE], "video/mp4");
        let said = format!("bytes {far}-{}/{size}", far + MOST_AT_ONCE - 1);
        assert_eq!(answer.headers()[header::CONTENT_RANGE], said.as_str());
        assert!(answer.body().starts_with(b"the lake"));
        assert_eq!(answer.body().len() as u64, MOST_AT_ONCE);
        assert!(begun.elapsed().as_millis() < 500);
        Ok(())
    }

    fn make_sparse(file: &File) -> io::Result<()> {
        use std::os::windows::io::AsRawHandle;
        use windows_sys::Win32::System::IO::DeviceIoControl;
        use windows_sys::Win32::System::Ioctl::FSCTL_SET_SPARSE;
        let mut returned = 0;
        // SAFETY: the file is open, and this control takes and gives no data.
        let done = unsafe {
            DeviceIoControl(
                file.as_raw_handle(),
                FSCTL_SET_SPARSE,
                std::ptr::null(),
                0,
                std::ptr::null_mut(),
                0,
                &raw mut returned,
                std::ptr::null_mut(),
            )
        };
        if done == 0 {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    }
}
