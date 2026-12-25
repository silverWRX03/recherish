//! Our own songs, `songs/<set>/<song>.m4a` beside the program. A keepsake names one by its set and its song; what
//! else is known about them the page has itself.

use std::path::PathBuf;

use tauri::{AppHandle, Manager};

use crate::keepsakes::plain;

/// Where a test keeps songs of its own.
const TEST_SONGS: &str = "RECHERISH_TEST_SONGS";

pub struct Songs(PathBuf);

impl Songs {
    pub fn of(app: &AppHandle) -> tauri::Result<Self> {
        let test = std::env::var_os(TEST_SONGS).filter(|_| crate::window::testing());
        Ok(Self(match test {
            Some(folder) => folder.into(),
            None => app.path().resource_dir()?.join("songs"),
        }))
    }

    #[cfg(test)]
    pub fn in_folder(folder: PathBuf) -> Self {
        Self(folder)
    }

    /// The song's file, if there is one. Neither name can lead out of the folder.
    pub fn find(&self, set: &str, song: &str) -> Option<PathBuf> {
        let song = format!("{song}.m4a");
        // A set is a folder, but the same is asked of its name.
        plain(&format!("{set}.set")).ok()?;
        let file = self.0.join(set).join(plain(&song).ok()?);
        file.is_file().then_some(file)
    }
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;

    #[test]
    fn a_song_is_found_by_its_set_and_name_and_nothing_else_is() {
        let temp = tempfile::tempdir().unwrap();
        let songs = Songs(temp.path().join("songs"));
        let set = temp.path().join("songs").join("golden-hour");
        fs::create_dir_all(&set).unwrap();
        fs::write(set.join("porch-light.m4a"), "a song").unwrap();
        fs::write(temp.path().join("private.m4a"), "not ours").unwrap();
        let found = songs.find("golden-hour", "porch-light");
        assert_eq!(found, Some(set.join("porch-light.m4a")));
        for (set, song) in [
            ("golden-hour", "another"),
            ("..", "private"),
            ("golden-hour", "../../private"),
            ("golden-hour", "..\\..\\private"),
            ("", "porch-light"),
            ("golden-hour/", "porch-light"),
            ("golden-hour", "porch-light.m4a"),
        ] {
            assert_eq!(songs.find(set, song), None, "{set} {song}");
        }
    }
}
