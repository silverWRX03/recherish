//! Folders that are cleared away by themselves. Whoever opens a zip and drags photos out of its window, or out of a
//! mail, drops files that Windows or the other program put there for a moment: by tomorrow they are gone. What lies in
//! such a folder is copied into the box whole, however it came.

use std::collections::HashMap;
use std::env;
use std::fs;
use std::path::{Path, PathBuf};

/// Windows says where these are: its folder for what is there only for now, and the one where each program keeps what
/// it was sent, as mail, browsers and chats do. Windows' own folder is in there too, for who has moved theirs. Nobody
/// puts their photos there by hand.
const THEIRS: [&str; 3] = ["TMP", "TEMP", "LOCALAPPDATA"];

/// The same by their names, wherever they are: what was thrown away, here and on a NAS, and what came with mails.
const NAMES: [&str; 5] = [
    "$recycle.bin",
    "recycler",
    "#recycle",
    "@recycle",
    "inetcache",
];

/// Those on this PC.
pub(crate) fn of_this_pc() -> Vec<PathBuf> {
    let theirs = THEIRS
        .into_iter()
        .filter_map(env::var_os)
        .map(PathBuf::from);
    let windows = env::var_os("SystemRoot").map(|windows| Path::new(&windows).join("Temp"));
    theirs.chain(windows).chain([env::temp_dir()]).collect()
}

/// Tells for each file that was found whether it lies in one of them.
pub(crate) struct Cleared {
    folders: Vec<PathBuf>,
    /// For each of the dropped things, the folder it was in, or that it is: as it was said, and as it really is.
    dropped: Vec<(PathBuf, PathBuf)>,
    /// Each is asked once: somebody may drop thousands of photos out of one folder.
    asked: HashMap<PathBuf, PathBuf>,
}

impl Cleared {
    pub fn new(folders: Vec<PathBuf>) -> Self {
        // An empty one would have everything in it.
        let folders = folders.into_iter().filter(|f| f.is_absolute());
        Self {
            folders: folders.map(|f| real(&f)).collect(),
            dropped: Vec::new(),
            asked: HashMap::new(),
        }
    }

    /// The next of the dropped things was in this folder, or is this folder. No link is followed further in, so what
    /// is in it is known from that.
    pub fn next(&mut self, folder: &Path) {
        let asked = self.asked.entry(folder.to_owned());
        let real = asked.or_insert_with(|| real(folder)).clone();
        self.dropped.push((plain(folder), real));
    }

    /// `file` came with one of the dropped things. Of a photo in a zip it is the zip.
    pub fn has(&self, dropped: usize, file: &Path) -> bool {
        let file = plain(file);
        let real = self.dropped.get(dropped).and_then(|(said, real)| {
            let rest = file.strip_prefix(said).ok()?;
            Some(real.join(rest))
        });
        let real = real.as_ref().unwrap_or(&file);
        let named = |path: &Path| {
            path.components()
                .any(|c| NAMES.iter().any(|name| c.as_os_str() == *name))
        };
        self.folders.iter().any(|f| real.starts_with(f)) || named(real) || named(&file)
    }
}

/// A folder's one real name: not a short one ("JOHNDO~1"), nor that of a link or a letter that stands for it. Only
/// what is there can be asked for it: of one that isn't, the nearest folder it would be in.
fn real(folder: &Path) -> PathBuf {
    let there = |up: &Path| fs::canonicalize(up).ok();
    let known = folder
        .ancestors()
        .find_map(|up| Some(there(up)?.join(folder.strip_prefix(up).ok()?)));
    plain(known.as_deref().unwrap_or(folder))
}

/// Only to compare: Windows takes large and small letters for the same, and has two ways to write a path.
fn plain(path: &Path) -> PathBuf {
    let text = path.to_string_lossy().to_lowercase().replace('/', "\\");
    match text.strip_prefix(r"\\?\") {
        Some(long) => match long.strip_prefix(r"unc\") {
            Some(rest) => format!(r"\\{rest}").into(),
            None => long.into(),
        },
        None => text.into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn has(folders: &[&str], folder: &str, file: &str) -> bool {
        let folders = folders.iter().map(PathBuf::from).collect();
        let mut cleared = Cleared::new(folders);
        cleared.next(Path::new(folder));
        cleared.has(0, Path::new(file))
    }

    #[test]
    fn this_pc_has_some() {
        let all = of_this_pc();
        let mut cleared = Cleared::new(all);
        cleared.next(&env::temp_dir().join("photos"));
        assert!(cleared.has(0, &env::temp_dir().join("photos").join("a.jpg")));
        for (program, inside) in [
            ("LOCALAPPDATA", r"Temp\Temp1_photos.zip\a.jpg"),
            (
                "LOCALAPPDATA",
                r"Microsoft\Windows\INetCache\Content.Outlook\X\a.jpg",
            ),
            ("SystemRoot", r"Temp\a.jpg"),
        ] {
            let Some(folder) = env::var_os(program) else {
                continue;
            };
            let file = Path::new(&folder).join(inside);
            cleared.next(file.parent().unwrap());
            assert!(cleared.has(cleared.dropped.len() - 1, &file), "{inside}");
        }
        for home in ["USERPROFILE", "SystemRoot"] {
            let Some(folder) = env::var_os(home) else {
                continue;
            };
            let file = Path::new(&folder).join("Pictures").join("a.jpg");
            cleared.next(file.parent().unwrap());
            assert!(!cleared.has(cleared.dropped.len() - 1, &file), "{home}");
        }
    }

    #[test]
    fn a_folder_is_known_by_its_short_name_too() {
        let (Some(drive), Some(long)) = (env::var_os("SystemDrive"), env::var_os("ProgramFiles"))
        else {
            return;
        };
        let short = Path::new(&format!(r"{}\", drive.display())).join("PROGRA~1");
        // Windows can be told to give none.
        if !short.exists() {
            return;
        }
        for inside in ["", "nobody has this"] {
            let folder = short.join(inside);
            let mut cleared = Cleared::new(vec![PathBuf::from(&long)]);
            cleared.next(&folder);
            assert!(cleared.has(0, &folder.join("a.jpg")), "{inside}");
        }
    }

    #[test]
    fn a_folder_is_known_however_it_is_written() {
        // None of these is there, so each is taken as it is written.
        let temp = [r"Q:\Users\Jörg\AppData\Local\Temp", "", "temp"];
        for file in [
            r"Q:\Users\Jörg\AppData\Local\Temp\a.jpg",
            r"q:\users\JÖRG\appdata\local\TEMP\7zO1\a.jpg",
            r"\\?\Q:\Users\Jörg\AppData\Local\Temp\b\a.jpg",
            "Q:/Users/Jörg/AppData/Local/Temp/b/a.jpg",
        ] {
            let folder = Path::new(file).parent().unwrap().to_str().unwrap();
            assert!(has(&temp, folder, file), "{file}");
            // And with a whole drive dropped.
            assert!(has(&temp, r"Q:\", file), "{file}");
        }
        for file in [
            r"Q:\Users\Jörg\Pictures\a.jpg",
            r"Q:\Users\Jörg\AppData\Local\Temporary\a.jpg",
            r"Q:\temp\a.jpg",
            r"\\nas\photos\temp\a.jpg",
        ] {
            let folder = Path::new(file).parent().unwrap().to_str().unwrap();
            assert!(!has(&temp, folder, file), "{file}");
        }
        assert!(has(
            &[r"\\nas\temp"],
            r"\\nas\temp",
            r"\\?\UNC\nas\temp\a.jpg"
        ));
    }

    #[test]
    fn what_was_thrown_away_is_known_by_its_folder() {
        for file in [
            r"Q:\$Recycle.Bin\S-1-5-21-1\$RAB12.jpg",
            r"Q:\$RECYCLE.BIN\S-1-5-21-1\$RAB12\b\a.jpg",
            r"\\nas\photos\#recycle\a.jpg",
            r"Q:\mail\INetCache\Content.Outlook\7\a.jpg",
        ] {
            let folder = Path::new(file).parent().unwrap().to_str().unwrap();
            assert!(has(&[], folder, file), "{file}");
        }
        assert!(!has(&[], r"Q:\Recycled", r"Q:\Recycled\a.jpg"));
    }
}
