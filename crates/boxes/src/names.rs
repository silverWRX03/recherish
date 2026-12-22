//! Names: the ids and file names the page may ask for, and what a box's folder is called.

use std::fmt;
use std::str::FromStr;

use uuid::Uuid;

use crate::error::{Error, Result};

/// A box's own id, from inside its file. Only ever a UUID, so it is safe as a folder name too.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct BoxId(Uuid);

impl BoxId {
    pub fn parse(text: &str) -> Result<Self> {
        // `Uuid` also reads braces, `urn:uuid:` and no dashes; a box's file never has those.
        if text.len() != 36 {
            return Err(Error::NotAnId);
        }
        Uuid::try_parse(text).map(Self).map_err(|_| Error::NotAnId)
    }

    pub(crate) fn fresh() -> Self {
        Self(Uuid::new_v4())
    }
}

impl fmt::Display for BoxId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.hyphenated().fmt(f)
    }
}

impl FromStr for BoxId {
    type Err = Error;
    fn from_str(text: &str) -> Result<Self> {
        Self::parse(text)
    }
}

/// The longest name and ending a file in a box can have. Asset ids go up to 64 letters, and a small
/// copy adds its size.
const LONGEST_STEM: usize = 80;
const LONGEST_ENDING: usize = 8;

/// Checks a file name that came from the page: letters, digits, `_` and `-`, one dot, an ending.
/// Saying what is allowed rules out the rest at once: folders, `..`, drives, streams (`a.jpg:x`),
/// trailing dots and spaces. Only the device names have to be named.
pub(crate) fn file_name(name: &str) -> Result<&str> {
    let (stem, ending) = name.split_once('.').ok_or(Error::NotAName)?;
    let plain = |c: char| c.is_ascii_alphanumeric();
    let good = (1..=LONGEST_STEM).contains(&stem.len())
        && (1..=LONGEST_ENDING).contains(&ending.len())
        && stem.chars().all(|c| plain(c) || c == '_' || c == '-')
        && ending.chars().all(plain)
        && !is_device(name);
    if good { Ok(name) } else { Err(Error::NotAName) }
}

/// Names Windows keeps for devices, with any ending: `CON`, `nul.jpg`, `Com1.tar.gz`.
fn is_device(name: &str) -> bool {
    let stem = name.split('.').next().unwrap_or(name).trim_end();
    let stem = stem.to_uppercase();
    if matches!(
        stem.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) {
        return true;
    }
    ["COM", "LPT"].iter().any(|port| {
        stem.strip_prefix(port).is_some_and(|n| {
            let mut n = n.chars();
            matches!(n.next(), Some('0'..='9' | '¹' | '²' | '³')) && n.next().is_none()
        })
    })
}

/// The longest folder name, in the units Windows counts. It leaves room for " (copy) 12", and for
/// what goes inside, in the 260 that older programs can open.
const LONGEST_FOLDER: usize = 60;

/// What a box's folder is called: the names on its lid, as they are said ("Mom and Dad"), without
/// what Windows doesn't allow. "Box" when nothing is left.
pub(crate) fn folder_name(subjects: &[String]) -> String {
    let said = match subjects {
        [] => String::new(),
        [one] => one.clone(),
        [most @ .., last] => format!("{} and {last}", most.join(", ")),
    };
    safe_name(&said)
}

/// What can be on a lid, as a folder's name: without what Windows doesn't allow. "Box" when nothing is
/// left.
pub fn safe_name(said: &str) -> String {
    let mut name = String::new();
    let mut length = 0;
    for c in said.chars().filter(|c| !is_unseen(*c)) {
        let forbidden = matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*');
        let c = if forbidden || c.is_control() || c.is_whitespace() {
            ' '
        } else {
            c
        };
        if c == ' ' && name.ends_with(' ') {
            continue;
        }
        length += c.len_utf16();
        if length > LONGEST_FOLDER {
            break;
        }
        name.push(c);
    }
    // Windows drops dots and spaces at the end by itself, and a dot in front reads as hidden.
    let name = name.trim_matches([' ', '.', '\u{200d}']);
    if name
        .chars()
        .all(|c| matches!(c, '\u{200c}' | '\u{200d}' | '\u{fe00}'..='\u{fe0f}'))
    {
        "Box".to_owned()
    } else if is_device(name) {
        format!("For {name}")
    } else {
        name.to_owned()
    }
}

/// Marks that take no room but can hide a name or turn it around on screen. The joiners that emoji
/// and some scripts need are not among them.
fn is_unseen(c: char) -> bool {
    matches!(
        c,
        '\u{ad}' | '\u{200b}' | '\u{200e}' | '\u{200f}' | '\u{202a}'..='\u{202e}'
            | '\u{2060}'..='\u{2069}' | '\u{feff}'
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn named(subjects: &[&str]) -> String {
        folder_name(&subjects.iter().map(|&s| s.to_owned()).collect::<Vec<_>>())
    }

    #[test]
    fn folders_are_named_as_the_lid_is_said() {
        assert_eq!(named(&["Emma"]), "Emma");
        assert_eq!(named(&["Mom", "Dad"]), "Mom and Dad");
        assert_eq!(named(&["Ana", "Ben", "Cy"]), "Ana, Ben and Cy");
        assert_eq!(named(&["Zoë 🎓"]), "Zoë 🎓");
        assert_eq!(named(&["👨‍👩‍👧"]), "👨‍👩‍👧");
    }

    #[test]
    fn folder_names_are_safe_on_windows() {
        for (lid, folder) in [
            ("Emma/Liam", "Emma Liam"),
            ("..\\..\\Windows", "Windows"),
            ("Robert \"Bob\" Smith", "Robert Bob Smith"),
            ("C:\\Users", "C Users"),
            ("Dr. J.", "Dr. J"),
            ("Emma . . ", "Emma"),
            (" . Emma", "Emma"),
            ("Emma\u{0}\n\tRose", "Emma Rose"),
            ("Em\u{202e}ma", "Emma"),
            ("???", "Box"),
            ("...", "Box"),
            ("", "Box"),
            ("   ", "Box"),
            ("\u{200b}\u{200d}\u{fe0f}", "Box"),
            ("Con", "For Con"),
            ("nul.jpg", "For nul.jpg"),
            ("COM1", "For COM1"),
            ("lpt³", "For lpt³"),
            ("Connor", "Connor"),
            ("COM10", "COM10"),
        ] {
            assert_eq!(named(&[lid]), folder, "{lid:?}");
        }
    }

    #[test]
    fn long_folder_names_are_cut_between_letters() {
        assert_eq!(named(&["a".repeat(80).as_str()]), "a".repeat(60));
        let emoji = named(&["🎓".repeat(80).as_str()]);
        assert_eq!(emoji, "🎓".repeat(30));
        let cut_at_a_space = named(&[format!("{} b", "a".repeat(59)).as_str()]);
        assert_eq!(cut_at_a_space, "a".repeat(59));
    }

    #[test]
    fn file_names_from_the_page() {
        for good in [
            "a0123456789abcdef0123.jpg",
            "a0123456789abcdef0123-160.jpg",
            "my_photo-2.JPEG",
            "v1.mp4",
        ] {
            assert!(file_name(good).is_ok(), "{good}");
        }
        for bad in [
            "",
            ".",
            "..",
            "a",
            ".jpg",
            "a.",
            "a.jpg.",
            "a.jpg ",
            " a.jpg",
            "a b.jpg",
            "a.tar.gz",
            "../a.jpg",
            "..\\a.jpg",
            "x/a.jpg",
            "x\\a.jpg",
            "/a.jpg",
            "C:a.jpg",
            "C:\\a.jpg",
            "\\\\server\\share\\a.jpg",
            "\\\\?\\C:\\a.jpg",
            "a.jpg:stream",
            "a:b.jpg",
            "a.jpg::$DATA",
            "PHOTOS~1.jpg",
            "con.jpg",
            "NUL.png",
            "Aux.mp4",
            "com1.jpg",
            "LPT9.jpg",
            "a\u{0}.jpg",
            "a\n.jpg",
            "a%2e.jpg",
            "ａ.jpg",
            "a*.jpg",
            "a?.jpg",
        ] {
            assert!(matches!(file_name(bad), Err(Error::NotAName)), "{bad:?}");
        }
        assert!(file_name(&format!("{}.jpg", "a".repeat(81))).is_err());
        assert!(file_name("a.123456789").is_err());
    }

    #[test]
    fn box_ids_from_the_page() {
        let id = BoxId::parse("6F1C2A3B-4d5e-4f60-8a7b-9c0d1e2f3a4b").unwrap();
        assert_eq!(id.to_string(), "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b");
        for bad in [
            "",
            "..",
            "Emma",
            "6f1c2a3b4d5e4f608a7b9c0d1e2f3a4b",
            "{6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b}",
            "urn:uuid:6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
            "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4/",
            "../../../../../../../../../../../ab.c",
        ] {
            assert!(matches!(BoxId::parse(bad), Err(Error::NotAnId)), "{bad:?}");
        }
    }
}
