//! The check every box file passes before it is written and when it is opened (O9): the JSON Schema
//! made from the TypeScript rules, and the two rules about one value that a JSON Schema can't say.
//! The links between parts (every print points at a real photo) are checked in TypeScript.

use std::borrow::Cow;
use std::sync::LazyLock;

use jsonschema::error::ValidationErrorKind;
use jsonschema::{ValidationError, Validator};
use serde::Deserialize;
use serde_json::Value;
use serde_json::value::RawValue;

use crate::error::{Error, Result};
use crate::names::BoxId;

const SCHEMA: &str = include_str!("../../../packages/schema/json-schema/project.v1.schema.json");
const VERSION: u64 = 1;
/// Enough to see what is wrong without filling the log.
const MOST_PROBLEMS: usize = 20;

static VALIDATOR: LazyLock<std::result::Result<Validator, String>> = LazyLock::new(|| {
    let schema: Value = serde_json::from_str(SCHEMA).map_err(|e| e.to_string())?;
    jsonschema::validator_for(&schema).map_err(|e| e.to_string())
});

/// A box file that passed, and the little that the Boxes screen and the folders need from it.
pub(crate) struct Checked {
    pub text: String,
    pub id: BoxId,
    pub peek: Peek,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Peek {
    pub project_id: String,
    pub meta: Meta,
    pub assets: Vec<Asset>,
    pub nodes: Vec<Node>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Meta {
    pub title: String,
    pub subjects: Vec<String>,
    pub updated_at: String,
}

#[derive(Deserialize)]
pub(crate) struct Asset {
    #[serde(rename = "type")]
    pub kind: String,
    pub path: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Node {
    pub id: String,
    pub kind: String,
    pub group_id: String,
    pub asset_id: Option<String>,
    pub quarter_turns: u8,
    video_part: Option<Part>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Part {
    start_sec: f64,
    end_sec: f64,
}

pub(crate) fn check(text: &str) -> Result<Checked> {
    let text = mend(text);
    let wrong = |problem: String| Error::Invalid(vec![problem]);
    let project: Value = serde_json::from_str(&text).map_err(|e| wrong(e.to_string()))?;
    if let Some(version) = project.get("schemaVersion").and_then(Value::as_u64)
        && version > VERSION
    {
        return Err(Error::Newer(version));
    }
    let validator = VALIDATOR.as_ref().map_err(|e| wrong(e.clone()))?;
    let mut newer = true;
    // Masked, so a family's words never end up in a log.
    let mut problems: Vec<String> = validator
        .iter_errors(&project)
        .inspect(|e| newer &= only_unknown_keys(e))
        .take(MOST_PROBLEMS)
        .map(|e| format!("{}: {}", e.instance_path(), e.masked()))
        .collect();
    if !problems.is_empty() {
        return Err(if newer {
            Error::Newer(VERSION)
        } else {
            Error::Invalid(problems)
        });
    }

    let peek = Peek::deserialize(&project).map_err(|e| wrong(e.to_string()))?;
    for (i, asset) in peek.assets.iter().enumerate() {
        if !inside_the_box(&asset.path) {
            problems.push(format!(
                "/assets/{i}/path: must stay inside the box, under media/"
            ));
        }
    }
    for (i, node) in peek.nodes.iter().enumerate() {
        if node
            .video_part
            .as_ref()
            .is_some_and(|p| p.end_sec <= p.start_sec)
        {
            problems.push(format!("/nodes/{i}/videoPart: must end after it starts"));
        }
    }
    if !problems.is_empty() {
        problems.truncate(MOST_PROBLEMS);
        return Err(Error::Invalid(problems));
    }
    let id = BoxId::parse(&peek.project_id)?;
    Ok(Checked {
        text: text.into_owned(),
        id,
        peek,
    })
}

/// Nothing wrong but a key we don't know. Damage doesn't look like that: a later Recherish wrote it, and
/// calling the box damaged would swap it for an earlier copy.
fn only_unknown_keys(e: &ValidationError) -> bool {
    match e.kind() {
        ValidationErrorKind::AdditionalProperties { .. } => true,
        // One of several kinds of thing (a photo, a movie, a card): it is one of them, but for its keys.
        ValidationErrorKind::AnyOf { context } | ValidationErrorKind::OneOfNotValid { context } => {
            context
                .iter()
                .any(|kind| !kind.is_empty() && kind.iter().all(only_unknown_keys))
        }
        _ => false,
    }
}

/// `BoxPath` in packages/schema: under `media/`, and never out of the box.
fn inside_the_box(path: &str) -> bool {
    path.starts_with("media/")
        && !path.contains('\\')
        && !path.split('/').any(|part| matches!(part, "" | "." | ".."))
}

/// The same box under another id. Only the id's own letters change; the rest stays as it was
/// written, number for number.
pub(crate) fn with_id(text: &str, id: BoxId) -> Option<String> {
    #[derive(Deserialize)]
    struct Head<'a> {
        #[serde(borrow, rename = "projectId")]
        id: &'a RawValue,
    }
    let head: Head = serde_json::from_str(text).ok()?;
    let start = head
        .id
        .get()
        .as_ptr()
        .addr()
        .checked_sub(text.as_ptr().addr())?;
    let before = text.get(..start)?;
    let after = text.get(start + head.id.get().len()..)?;
    Some(format!("{before}\"{id}\"{after}"))
}

/// JavaScript can cut an emoji in two (`slice` on a long file name) and writes the half as `\ud83d`.
/// It reads that back; other languages refuse the whole file. The half already shows as `�`, so that
/// is what is written, and a box is never refused over it.
fn mend(text: &str) -> Cow<'_, str> {
    let bytes = text.as_bytes();
    let unit = |at: usize| -> Option<u32> {
        let hex = bytes.get(at..at + 6)?.strip_prefix(b"\\u")?;
        u32::from_str_radix(std::str::from_utf8(hex).ok()?, 16).ok()
    };
    let mut halves = Vec::new();
    let mut at = 0;
    while let Some(next) = bytes
        .get(at..)
        .and_then(|b| b.iter().position(|&c| c == b'\\'))
    {
        at += next;
        at += match (unit(at), unit(at + 6)) {
            (Some(0xd800..=0xdbff), Some(0xdc00..=0xdfff)) => 12,
            (Some(0xd800..=0xdfff), _) => {
                halves.push(at);
                6
            }
            // Any other escape: past the backslash and what it stands before, so `\\ud83d` (a
            // backslash, then letters) is left alone.
            _ => 2,
        };
    }
    if halves.is_empty() {
        return Cow::Borrowed(text);
    }
    let mut mended = text.to_owned();
    for at in halves {
        mended.replace_range(at..at + 6, "\\ufffd");
    }
    Cow::Owned(mended)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{a_box, samples};

    #[test]
    fn accepts_the_sample_boxes() {
        let samples = samples();
        assert!(samples.good.len() >= 5);
        for s in samples.good {
            let text = s.text();
            let checked = check(&text).unwrap_or_else(|e| panic!("{}: {e}", s.what));
            assert_eq!(checked.text, text, "{}: kept as it was", s.what);
        }
    }

    #[test]
    fn rejects_the_broken_boxes_except_for_their_links() {
        let samples = samples();
        assert!(samples.broken.len() >= 20);
        for s in samples.broken {
            // Exactly what TypeScript checks alone: if that changes, this says so.
            assert_eq!(check(&s.text()).is_ok(), s.only_links, "{}", s.what);
        }
    }

    #[test]
    fn rejects_what_is_not_a_box_at_all() {
        for text in [
            "",
            " ",
            "{",
            "null",
            "[]",
            "{}",
            "\"box\"",
            "{\"schemaVersion\":1}",
        ] {
            assert!(matches!(check(text), Err(Error::Invalid(_))), "{text:?}");
        }
        let deep = format!("{}{}", "[".repeat(100_000), "]".repeat(100_000));
        assert!(check(&deep).is_err());
        // `\d` means 0 to 9, as it does in JavaScript, not every script's digits.
        let arabic = a_box("Emma").replace("2026-12-20T21", "٢٠٢٦-12-20T21");
        assert!(check(&arabic).is_err());
    }

    #[test]
    fn knows_a_box_from_a_newer_recherish() {
        let text = a_box("Emma").replace("\"schemaVersion\":1", "\"schemaVersion\":2");
        assert!(matches!(check(&text), Err(Error::Newer(2))));
        // New fields come without a new version. Wherever they are, they are the only thing wrong.
        for (old, new) in [
            ("\"seed\":", "\"weather\":\"sunny\",\"seed\":"),
            ("\"quarterTurns\":", "\"sparkle\":true,\"quarterTurns\":"),
            ("\"dateSource\":", "\"smell\":\"roses\",\"dateSource\":"),
        ] {
            let later = a_box("Emma").replace(old, new);
            assert!(matches!(check(&later), Err(Error::Newer(1))), "{new}");
            let broken = later.replace("\"occasion\":\"graduation\"", "\"occasion\":7");
            assert!(matches!(check(&broken), Err(Error::Invalid(_))), "{new}");
        }
        let balloon = a_box("Emma").replace("\"kind\":\"photo\"", "\"kind\":\"balloon\"");
        assert!(matches!(check(&balloon), Err(Error::Invalid(_))));
    }

    #[test]
    fn a_new_id_changes_nothing_else() {
        let id = BoxId::parse("11111111-2222-4333-8444-555555555555").unwrap();
        let text = "{ \"seed\": 1e2, \"a\": {\"projectId\": \"x\"},\n \"projectId\" : \"old\" , \"z\": 0.10 }";
        assert_eq!(
            with_id(text, id).unwrap(),
            "{ \"seed\": 1e2, \"a\": {\"projectId\": \"x\"},\n \"projectId\" : \"11111111-2222-4333-8444-555555555555\" , \"z\": 0.10 }"
        );
        assert!(with_id("{}", id).is_none());
        assert!(with_id("{", id).is_none());
    }

    #[test]
    fn half_an_emoji_never_stops_a_save() {
        let cut = a_box("Emma").replace("For Emma", "For Emma \\ud83d");
        assert!(
            serde_json::from_str::<Value>(&cut).is_err(),
            "Rust alone would refuse it"
        );
        assert_eq!(check(&cut).unwrap().peek.meta.title, "For Emma \u{fffd}");

        assert_eq!(
            mend(r"\udc00 \ud83d\ud83d\ude00"),
            r"\ufffd \ufffd\ud83d\ude00"
        );
        for whole in [
            r"\ud83d\ude00",
            r"\\ud83d",
            r"C:\\ud83d",
            r"\u00e9\n",
            "é \\",
            r"\u12",
        ] {
            assert_eq!(mend(whole), whole);
        }
    }
}
