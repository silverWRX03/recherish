//! Boxes on a drive that can't be reached just now: a stick that was pulled out, a NAS that is asleep. Nobody can
//! look at those, so what was last seen there is remembered, or they would seem to be gone.
//!
//! The file holds each box's number, its name and its folder, and nothing else of what is in it.

use std::fs;
use std::io;
use std::path::{Component, Path, PathBuf, Prefix};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};

use crate::check::Checked;
use crate::disk::{Disk, patiently_for};
use crate::names::BoxId;

/// What this Recherish writes. A file from a later one is left alone.
const VERSION: u64 = 1;
/// How long another program may hold the file.
const PATIENCE: Duration = Duration::from_secs(2);

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, Serialize)]
pub(crate) struct Known {
    pub id: String,
    pub title: String,
    pub folder: PathBuf,
    /// They took it off the shelf while it couldn't be reached: a stick that was given away. It says nothing any
    /// more, until it can be reached again.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub off: bool,
}

impl Known {
    pub fn of(checked: &Checked, folder: &Path) -> Self {
        Self {
            id: checked.id.to_string(),
            title: checked.peek.meta.title.clone(),
            folder: folder.to_owned(),
            off: false,
        }
    }
}

/// Where a box is that can't be reached, as a person would say it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Whereabouts {
    /// "E".
    Drive(String),
    /// The other computer's or the NAS's own name.
    Computer(String),
}

#[derive(Deserialize, Serialize)]
struct Written {
    version: u64,
    boxes: Vec<Known>,
}

/// What the file is good for.
#[derive(Clone, Copy, Default, PartialEq)]
enum File {
    #[default]
    Unread,
    /// Another program wouldn't let it be read. Until it does, nothing is written over it.
    Held,
    Ours,
    Newer,
}

#[derive(Default)]
struct State {
    boxes: Vec<Known>,
    file: File,
}

#[derive(Default)]
pub(crate) struct Remembered {
    /// None: only for as long as the app runs.
    path: Option<PathBuf>,
    state: Mutex<State>,
}

impl Remembered {
    pub fn in_file(path: PathBuf) -> Self {
        Self {
            path: Some(path),
            state: Mutex::default(),
        }
    }

    /// Whether a folder is on the same drive as the file.
    pub fn is_beside(&self, folder: &Path) -> bool {
        let ours = self.path.as_deref().and_then(Whereabouts::of);
        ours.is_none() || ours == Whereabouts::of(folder)
    }

    pub fn boxes(&self) -> Vec<Known> {
        self.read().boxes.clone()
    }

    pub fn forget(&self, id: BoxId) {
        let id = id.to_string();
        let mut state = self.read();
        let boxes = state.boxes.iter().filter(|k| k.id != id).cloned().collect();
        self.keep(&mut state, boxes);
    }

    /// Until it is seen again.
    pub fn take_off(&self, id: BoxId) {
        let id = id.to_string();
        let mut state = self.read();
        let mut boxes = state.boxes.clone();
        for known in boxes.iter_mut().filter(|k| k.id == id) {
            known.off = true;
        }
        self.keep(&mut state, boxes);
    }

    /// One of them, as it is now.
    pub fn saw(&self, known: Known) {
        let mut state = self.read();
        let others = state.boxes.iter().filter(|k| k.id != known.id);
        let mut boxes: Vec<Known> = others.cloned().collect();
        boxes.push(known);
        self.keep(&mut state, boxes);
    }

    /// These are all the boxes there are now. That the file can't be written costs nothing today.
    pub fn now(&self, boxes: Vec<Known>) {
        let mut state = self.read();
        self.keep(&mut state, boxes);
    }

    fn read(&self) -> MutexGuard<'_, State> {
        let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
        if matches!(state.file, File::Unread | File::Held)
            && let Some(path) = &self.path
        {
            // It is waited for once.
            let long = if state.file == File::Unread {
                PATIENCE
            } else {
                Duration::ZERO
            };
            match patiently_for(long, &|| false, || fs::read(path)) {
                Ok(text) => {
                    let version = |v: &serde_json::Value| v.get("version")?.as_u64();
                    let said: Option<serde_json::Value> = serde_json::from_slice(&text).ok();
                    if said.as_ref().and_then(version) > Some(VERSION) {
                        state.file = File::Newer;
                    } else {
                        state.file = File::Ours;
                        let written = said.and_then(|v| serde_json::from_value(v).ok());
                        let earlier = written.map_or(Vec::new(), |w: Written| w.boxes);
                        for known in earlier {
                            if !state.boxes.iter().any(|k| k.id == known.id) {
                                state.boxes.push(known);
                            }
                        }
                    }
                }
                Err(e) if e.kind() == io::ErrorKind::NotFound => state.file = File::Ours,
                Err(_) => state.file = File::Held,
            }
        }
        state
    }

    fn keep(&self, state: &mut State, mut boxes: Vec<Known>) {
        boxes.sort_by(|a, b| a.id.cmp(&b.id));
        if state.boxes == boxes {
            return;
        }
        state.boxes = boxes;
        if state.file == File::Ours
            && let Some(path) = &self.path
        {
            let written = Written {
                version: VERSION,
                boxes: state.boxes.clone(),
            };
            let kept = serde_json::to_vec_pretty(&written)
                .map_err(io::Error::other)
                .and_then(|text| {
                    path.parent().map_or(Ok(()), fs::create_dir_all)?;
                    Disk::default().write_whole(path, &text)
                });
            if let Err(why) = kept {
                eprintln!("which boxes there are can't be remembered: {why}");
            }
        }
    }
}

impl Whereabouts {
    pub(crate) fn of(folder: &Path) -> Option<Self> {
        let Component::Prefix(prefix) = folder.components().next()? else {
            return None;
        };
        match prefix.kind() {
            Prefix::Disk(letter) | Prefix::VerbatimDisk(letter) => Some(Whereabouts::Drive(
                char::from(letter).to_ascii_uppercase().to_string(),
            )),
            Prefix::UNC(computer, _) | Prefix::VerbatimUNC(computer, _) => Some(
                Whereabouts::Computer(computer.to_string_lossy().into_owned()),
            ),
            _ => None,
        }
    }
}
