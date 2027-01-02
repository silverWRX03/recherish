//! Where a photo or movie of a box is whole: in the box, or where it lies on this PC. What the keepsake shows is
//! copied in from there (docs/phases/phase-photos-stay.md, Decided #62).
//!
//! ```text
//! <boxes>/Emma/media/originals/<file>               whole, once it is in the keepsake
//! <boxes>/Emma/media/parts/<id>-<from>-<to>.mp4     what plays of a long movie, and some before and after it
//! <boxes>/Emma/media/small/<id>-480.jpg             of all the others, so that they can be seen on another PC
//! <boxes>/Emma/media/small/<id>-1280.jpg            of a movie that is only seen as a still in the keepsake
//! <cache>/<box id>/whole/<file>                     taken out of a zip, for what needs a file of its own
//! ```
//!
//! Nobody else may say where something lies: a path comes from what was added to this very box, and never from the
//! page.

use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{self, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::mpsc::channel;
use std::thread;
use std::time::{Duration, Instant, SystemTime};

use sha2::{Digest, Sha256};

use crate::disk::{
    A_MINUTE, A_WHILE, is_real_file, is_real_folder, open_source, patiently, patiently_for,
    safely_there,
};
use crate::error::{Doing, Error, Result};
use crate::library::{Drive, Home, Library, locked, originals_in};
use crate::lying::{Lies, Piece, Stamp};
use crate::names::{BoxId, file_name};
use crate::originals::{self, Incoming, hex, make_folder_for, passing_name};

pub(crate) const PARTS: [&str; 2] = ["media", "parts"];
const SMALL: [&str; 2] = ["media", "small"];
/// In the cache: what was in a zip, or in pieces.
pub(crate) const WHOLE: &str = "whole";
/// So much of it is kept there. What was wanted last goes last.
const MOST_WHOLE: u64 = 2 << 30;
/// How much is read at a time.
const PIECE: usize = 1 << 20;
/// A drive that gave no answer isn't asked again for so long: a story has hundreds of photos.
const ASK_AGAIN: Duration = Duration::from_secs(10);

/// Opens one of the files in a zip, and hands it over to be read from its start. `crates/indexer` does it, as this
/// crate knows nothing of zips.
pub type FromZip =
    fn(&Path, usize, &mut dyn FnMut(&mut dyn Read) -> io::Result<()>) -> io::Result<()>;

pub(crate) fn no_zips(
    _: &Path,
    _: usize,
    _: &mut dyn FnMut(&mut dyn Read) -> io::Result<()>,
) -> io::Result<()> {
    Err(io::ErrorKind::Unsupported.into())
}

/// What came of copying a photo or movie in.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kept {
    /// The box had it already.
    There,
    Copied,
    /// It isn't where it lay, or is another picture now.
    Nowhere,
    Stopped,
}

/// A part of a movie that is in the box, when all of it isn't.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MoviePart {
    pub path: PathBuf,
    /// From when to when of the whole movie, in thousandths of a second.
    pub from: u32,
    pub to: u32,
}

/// A photo or movie as the box's file names it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AssetFile {
    /// Its file in `media/originals`, whether or not it is there.
    pub name: String,
    pub is_movie: bool,
}

/// Why something couldn't be read through.
enum Broke {
    Reading,
    Writing(Error),
    Stopped,
}

impl Library {
    // ---- Where it lies -----------------------------------------------------------------------------

    /// Remembers where photos and movies of a box lie. They may be in the box already: the same folder added again
    /// says where it is now. Gives the ids of those that were nowhere until now.
    pub fn remember(&self, id: BoxId, all: Vec<Lies>) -> Result<Vec<String>> {
        let home = self.place_of(id)?;
        let there = originals_in(&home.folder).and_then(|f| fs::read_dir(f).doing("looking"));
        let there = there.into_iter().flatten().flatten();
        let in_box: HashSet<String> = there
            .filter_map(|file| Some(stem(file.file_name().to_str()?).to_owned()))
            .collect();
        let mut found: Vec<String> = all.iter().map(Lies::asset).collect();
        found.sort_unstable();
        found.dedup();
        found.retain(|asset| {
            let known = || self.lying.of(id, asset);
            !in_box.contains(asset) && !known().iter().any(|lies| self.is_untouched(lies))
        });
        let doing = "remembering where the photos lie";
        self.lying.add(id, all).doing(doing)?;
        Ok(found)
    }

    /// A photo or movie, whole, to read it from: the one in the box, or else the one where it lies, if it is still the
    /// same. This is the only place that answers that.
    pub fn original(&self, id: BoxId, name: &str) -> Result<PathBuf> {
        let name = file_name(name)?;
        let home = self.place_of(id)?;
        if let Some(path) = in_box(&home, name) {
            return Ok(path);
        }
        for lies in self.lying.of(id, stem(name)) {
            if !self.is_still_it(id, &lies) {
                continue;
            }
            if let [piece] = &lies.pieces[..]
                && piece.in_zip.is_none()
            {
                return Ok(piece.path.clone());
            }
            match self.put_together(&home, name, &lies) {
                Ok(path) => return Ok(path),
                Err(Broke::Writing(why)) => return Err(why),
                Err(Broke::Reading | Broke::Stopped) => {}
            }
        }
        Err(Error::NoSuchFile)
    }

    /// Whether all of it is in the box.
    pub fn is_in_box(&self, id: BoxId, name: &str) -> Result<bool> {
        let name = file_name(name)?;
        Ok(in_box(&self.place_of(id)?, name).is_some())
    }

    /// Whether a file is as it was, going by its size and its date. None: it isn't there.
    fn is_untouched(&self, lies: &Lies) -> bool {
        let mut pieces = lies.pieces.iter();
        pieces.all(|p| self.stamp(&p.path) == Some(p.stamp))
    }

    /// Whether it is still this photo that lies there. One with another date is read again, once: a folder that was
    /// copied has new dates and the same photos, and an editor may have saved another picture over this one.
    fn is_still_it(&self, id: BoxId, lies: &Lies) -> bool {
        let mut now = lies.clone();
        for piece in &mut now.pieces {
            let Some(stamp) = self.stamp(&piece.path) else {
                return false;
            };
            piece.stamp = stamp;
        }
        if now == *lies {
            return true;
        }
        if locked(&self.changed).contains(&now) {
            return false;
        }
        let plain = now.pieces.iter().all(|p| p.in_zip.is_none());
        let long: u64 = now.pieces.iter().map(|p| p.stamp.bytes).sum();
        let hash = if plain && long != lies.bytes {
            None
        } else {
            match self.fingerprint(&now) {
                Ok(hash) => Some(hash),
                // It can't be read just now. Another time, perhaps.
                Err(_) => return false,
            }
        };
        if hash.as_ref() == Some(&lies.hash) {
            // If that can't be written down, it is only read again next time.
            let _ = self.lying.add(id, [now]);
            true
        } else {
            locked(&self.changed).insert(now);
            false
        }
    }

    /// A file's size and date now. None: it isn't there, or its drive gives no answer. One that is asleep is waited
    /// for only so long, and then left alone for a while.
    fn stamp(&self, path: &Path) -> Option<Stamp> {
        if self.drive_of(path) == Drive::Own {
            return Stamp::of(path).ok();
        }
        let drive = path.ancestors().last()?.to_owned();
        let asked = locked(&self.no_answer).get(&drive).map(Instant::elapsed);
        if asked.is_some_and(|ago| ago < ASK_AGAIN) {
            return None;
        }
        let (tell, hear) = channel();
        let (disk, path) = (self.disk.clone(), path.to_owned());
        thread::spawn(move || {
            let there = disk.asked(&path).and_then(|()| Stamp::of(&path));
            let _ = tell.send(there.ok());
        });
        if let Ok(stamp) = hear.recv_timeout(self.answers_within) {
            return stamp;
        }
        locked(&self.no_answer).insert(drive, Instant::now());
        None
    }

    fn fingerprint(&self, lies: &Lies) -> std::result::Result<String, Broke> {
        let mut sha = Sha256::new();
        self.read_through(lies, &|| false, &mut |bit| {
            sha.update(bit);
            Ok(())
        })?;
        Ok(hex(&sha.finalize()))
    }

    /// Reads all of it, piece after piece.
    fn read_through(
        &self,
        lies: &Lies,
        stopped: &dyn Fn() -> bool,
        each: &mut dyn FnMut(&[u8]) -> Result<()>,
    ) -> std::result::Result<(), Broke> {
        let mut buffer = vec![0; PIECE];
        let mut broke = None;
        let mut through = |from: &mut dyn Read| -> io::Result<()> {
            loop {
                if stopped() {
                    broke = Some(Broke::Stopped);
                    return Err(io::ErrorKind::Other.into());
                }
                let n = match from.read(&mut buffer) {
                    Ok(0) => return Ok(()),
                    Ok(n) => n,
                    Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
                    Err(e) => return Err(e),
                };
                if let Err(why) = each(&buffer[..n]) {
                    broke = Some(Broke::Writing(why));
                    return Err(io::ErrorKind::Other.into());
                }
            }
        };
        let mut all = lies.pieces.iter();
        let read = all.try_for_each(|Piece { path, in_zip, .. }| match in_zip {
            None => open_source(path).and_then(|mut file| through(&mut file)),
            Some(at) => (self.from_zip)(path, *at, &mut through),
        });
        match read {
            Ok(()) => Ok(()),
            Err(_) => Err(broke.unwrap_or(Broke::Reading)),
        }
    }

    /// Reads it into a new file, which gets its name only if it is the photo it should be.
    fn read_into(
        &self,
        mut new: Incoming,
        name: &str,
        lies: &Lies,
        stopped: &dyn Fn() -> bool,
    ) -> std::result::Result<(), Broke> {
        self.read_through(lies, stopped, &mut |bit| {
            self.disk.step("a bit of it read").doing(COPYING)?;
            io::Write::write_all(&mut new, bit).doing(COPYING)
        })?;
        match new.finish_as(name) {
            Ok(_) => Ok(()),
            // It was changed while it was read.
            Err(Error::WrongFingerprint) => Err(Broke::Reading),
            Err(why) => Err(Broke::Writing(why)),
        }
    }

    /// What is in a zip, or in pieces, as a file of its own in the cache.
    fn put_together(
        &self,
        home: &Home,
        name: &str,
        lies: &Lies,
    ) -> std::result::Result<PathBuf, Broke> {
        let folder = home.cache.join(WHOLE);
        let path = folder.join(name);
        let _one_at_a_time = locked(&self.together);
        if is_real_folder(&folder) && is_real_file(&path) {
            let file = File::options().write(true).open(&path);
            // If that can't be noted, it only goes sooner.
            let _ = file.and_then(|f| f.set_modified(SystemTime::now()));
            return Ok(path);
        }
        let made = fs::create_dir_all(&folder).doing("making the cache");
        made.map_err(Broke::Writing)?;
        if !is_real_folder(&folder) {
            return Err(Broke::Writing(Error::Link));
        }
        make_room(&folder, MOST_WHOLE.saturating_sub(lies.bytes));
        if !self.disk.has_room(&folder, lies.bytes) {
            return Err(Broke::Writing(Error::NoRoom));
        }
        let new = Incoming::in_folder(&self.disk, folder).map_err(Broke::Writing)?;
        self.read_into(new, name, lies, &|| false)?;
        Ok(path)
    }

    // ---- Copying in --------------------------------------------------------------------------------

    /// Copies a photo or movie into the box, whole, from where it lies. Until all of it is there and is the right one,
    /// it has no name; what a power cut leaves of it is cleared away when the app starts. It never takes the room that
    /// is always left free.
    pub fn keep_whole(&self, id: BoxId, name: &str, stopped: &dyn Fn() -> bool) -> Result<Kept> {
        let name = file_name(name)?;
        let home = self.place_of(id)?;
        if in_box(&home, name).is_some() {
            return Ok(Kept::There);
        }
        for lies in self.lying.of(id, stem(name)) {
            if !self.is_still_it(id, &lies) {
                continue;
            }
            match self.copied_from(&lies, &home, name, stopped)? {
                Kept::Nowhere => {}
                kept => return Ok(kept),
            }
        }
        Ok(Kept::Nowhere)
    }

    /// The same, but from this very place, which isn't remembered: it is cleared away before long.
    pub fn keep_from(
        &self,
        id: BoxId,
        name: &str,
        lies: &Lies,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Kept> {
        let name = file_name(name)?;
        let home = self.place_of(id)?;
        if in_box(&home, name).is_some() {
            return Ok(Kept::There);
        }
        self.copied_from(lies, &home, name, stopped)
    }

    fn copied_from(
        &self,
        lies: &Lies,
        home: &Home,
        name: &str,
        stopped: &dyn Fn() -> bool,
    ) -> Result<Kept> {
        if !self.disk.has_room(&home.folder, lies.bytes) {
            return Err(Error::NoRoom);
        }
        let new = Incoming::begin(&self.disk, &home.folder)?;
        match self.read_into(new, name, lies, stopped) {
            Ok(()) => {
                // These did their part.
                let _ = fs::remove_file(home.cache.join(WHOLE).join(name));
                for part in parts_of(home, stem(name)) {
                    let _ = fs::remove_file(part.path);
                }
                Ok(Kept::Copied)
            }
            Err(Broke::Writing(why)) => Err(why),
            Err(Broke::Stopped) => Ok(Kept::Stopped),
            Err(Broke::Reading) => Ok(Kept::Nowhere),
        }
    }

    /// How many bytes a photo or movie has, wherever it is whole. Nothing is taken out of a zip for that.
    pub fn bytes_of(&self, id: BoxId, name: &str) -> Result<u64> {
        let name = file_name(name)?;
        if let Some(path) = in_box(&self.place_of(id)?, name) {
            return Ok(fs::metadata(path).doing("looking at a photo")?.len());
        }
        let lies = self.lying.of(id, stem(name));
        let there = lies.iter().find(|lies| self.is_still_it(id, lies));
        there.map(|lies| lies.bytes).ok_or(Error::NoSuchFile)
    }

    /// How many bytes each photo and movie has that was seen anywhere, for whoever looks for one of them.
    pub fn sizes(&self, id: BoxId) -> HashSet<u64> {
        self.lying.sizes(id)
    }

    /// The parts of a movie that are in the box, the newest first.
    pub fn parts(&self, id: BoxId, name: &str) -> Result<Vec<MoviePart>> {
        let name = file_name(name)?;
        let home = self.place_of(id)?;
        Ok(parts_of(&home, stem(name)))
    }

    /// Keeps a part of a movie in the box. `make` writes it, to a file that isn't there yet. It takes no more than
    /// `at_most` bytes.
    pub fn keep_part<E>(
        &self,
        id: BoxId,
        name: &str,
        (from, to): (u32, u32),
        at_most: u64,
        make: impl FnOnce(&Path) -> std::result::Result<(), E>,
    ) -> std::result::Result<(), E>
    where
        E: From<Error>,
    {
        const DOING: &str = "keeping a part of a movie";
        let asset = stem(file_name(name)?);
        let home = self.place_of(id)?;
        if !self.disk.has_room(&home.folder, at_most) {
            return Err(Error::NoRoom.into());
        }
        let folder = make_folder_for(&home.folder, PARTS)?;
        let new = Passing(folder.join(passing_name()));
        make(&new.0)?;
        let named = || -> Result<()> {
            self.disk.step("a part made").doing(DOING)?;
            safely_there(&new.0, &|| false).doing(DOING)?;
            let path = folder.join(format!("{asset}-{from}-{to}.mp4"));
            self.disk.move_new(&new.0, &path).doing(DOING)
        };
        Ok(named()?)
    }

    /// Lets go of the parts of a movie that nothing shows any more. As long as all of it can't be had they stay: there
    /// would be no other of them.
    pub fn let_parts_go(&self, id: BoxId, name: &str, but: &[(u32, u32)]) -> Result<()> {
        let old = self.parts(id, name)?.into_iter();
        let mut old = old.filter(|p| !but.contains(&(p.from, p.to))).peekable();
        if old.peek().is_some() && self.bytes_of(id, name).is_ok() {
            for part in old {
                // One that plays just now goes another time.
                let _ = fs::remove_file(part.path);
            }
        }
        Ok(())
    }

    /// Puts a small copy from the cache in the box, for a photo that isn't in it: on another PC that is all there is of
    /// it. False if there is none in the cache.
    pub fn keep_small(&self, id: BoxId, name: &str) -> Result<bool> {
        const DOING: &str = "keeping a small copy in the box";
        let name = file_name(name)?;
        let home = self.place_of(id)?;
        let path = home.folder.join(SMALL[0]).join(SMALL[1]).join(name);
        if is_whole_jpeg(&path) {
            return Ok(true);
        }
        let from = home.cache.join(name);
        if !is_real_folder(&home.cache) || !is_whole_jpeg(&from) {
            return Ok(false);
        }
        let bytes = patiently(|| fs::read(&from)).doing(DOING)?;
        if !self.disk.has_room(&home.folder, bytes.len() as u64) {
            return Err(Error::NoRoom);
        }
        let new = Passing(make_folder_for(&home.folder, SMALL)?.join(passing_name()));
        // There are thousands, so none waits for the disk. One that a power cut left half written is known by its end,
        // and made again.
        fs::write(&new.0, bytes).doing(DOING)?;
        patiently_for(A_WHILE, &|| false, || fs::rename(&new.0, &path)).doing(DOING)?;
        Ok(true)
    }

    /// The photos and movies of a box as it was last saved.
    pub fn assets(&self, id: BoxId) -> Result<Vec<AssetFile>> {
        let assets = self.saved(id)?.checked.peek.assets;
        let assets = assets.into_iter().filter_map(|a| {
            let name = a.path.rsplit('/').next()?;
            Some(AssetFile {
                name: file_name(name).ok()?.to_owned(),
                is_movie: a.kind == "video",
            })
        });
        Ok(assets.collect())
    }
}

const COPYING: &str = "copying into the box";

/// A file on its way in. Dropped, it goes, unless it has another name by then.
struct Passing(PathBuf);

impl Drop for Passing {
    fn drop(&mut self) {
        let _ = patiently_for(A_MINUTE, &|| !self.0.exists(), || fs::remove_file(&self.0));
    }
}

/// Clears what a crash left in the folders that are only ours.
pub(crate) fn sweep(home: &Path) {
    for [media, folder] in [PARTS, SMALL] {
        let media = home.join(media);
        let folder = media.join(folder);
        if is_real_folder(&media) && is_real_folder(&folder) {
            originals::sweep(&folder);
        }
    }
}

fn stem(name: &str) -> &str {
    name.split_once('.').map_or(name, |(stem, _)| stem)
}

fn in_box(home: &Home, name: &str) -> Option<PathBuf> {
    let path = originals_in(&home.folder).ok()?.join(name);
    is_real_file(&path).then_some(path)
}

/// The small copy that came in the box, when the cache has none.
pub(crate) fn small_in_box(home: &Home, name: &str) -> Option<PathBuf> {
    let folder = home.folder.join(SMALL[0]).join(SMALL[1]);
    let path = folder.join(name);
    (is_real_folder(&folder) && is_whole_jpeg(&path)).then_some(path)
}

/// The parts of a movie in the box, the newest first: one for each scene of it, unless they lie close together.
fn parts_of(home: &Home, asset: &str) -> Vec<MoviePart> {
    let folder = home.folder.join(PARTS[0]).join(PARTS[1]);
    if !is_real_folder(&folder) {
        return Vec::new();
    }
    let mut parts = Vec::new();
    for file in fs::read_dir(folder).into_iter().flatten().flatten() {
        let name = file.file_name();
        let times = || {
            let times = name.to_str()?.strip_prefix(asset)?.strip_prefix('-')?;
            let (from, to) = times.strip_suffix(".mp4")?.split_once('-')?;
            Some((from.parse().ok()?, to.parse().ok()?))
        };
        if let Some((from, to)) = times()
            && let Ok(about) = file.metadata()
            && about.is_file()
        {
            let path = file.path();
            parts.push((about.modified().ok(), MoviePart { path, from, to }));
        }
    }
    parts.sort_by(|(a, _), (b, _)| b.cmp(a));
    parts.into_iter().map(|(_, part)| part).collect()
}

/// Whether a JPEG of ours is there from its first byte to its last.
fn is_whole_jpeg(path: &Path) -> bool {
    let ends = || -> io::Result<[u8; 4]> {
        let mut file = File::open(path)?;
        let mut ends = [0; 4];
        file.read_exact(&mut ends[..2])?;
        file.seek(SeekFrom::End(-2))?;
        file.read_exact(&mut ends[2..])?;
        Ok(ends)
    };
    is_real_file(path) && ends().is_ok_and(|ends| ends == [0xff, 0xd8, 0xff, 0xd9])
}

/// Those wanted longest ago go, until the rest take no more than `room`.
fn make_room(folder: &Path, room: u64) {
    let files = fs::read_dir(folder).into_iter().flatten().flatten();
    let mut all: Vec<_> = files
        .filter_map(|file| {
            let about = file.metadata().ok()?;
            Some((about.modified().ok()?, about.len(), file.path()))
        })
        .collect();
    all.sort_unstable();
    let mut takes: u64 = all.iter().map(|(_, bytes, _)| bytes).sum();
    for (_, bytes, path) in all {
        if takes <= room {
            break;
        }
        // One that is open stays.
        if fs::remove_file(path).is_ok() {
            takes -= bytes;
        }
    }
}
