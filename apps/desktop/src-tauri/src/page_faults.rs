//! Faults in the page, for the diary. The page sends which of our phrases it is, the kind of error, and where in our
//! scripts it happened. All of that is looked up here in lists of our own, and what isn't in them is thrown away: so
//! nothing the page sends is ever written down itself.

use std::collections::HashMap;
use std::sync::OnceLock;

use serde::Deserialize;
use serde_json::Value;
use tauri::AppHandle;

use crate::diary::{self, Fact};

/// What broke, by the name `faults.ts` has for it.
const PHRASES: &str = include_str!("../../src/app/faults.json");

/// What JavaScript, Edge and we ourselves call an error.
const KINDS: &[&str] = &[
    "AbortError",
    "AggregateError",
    "ConstraintError",
    "DataCloneError",
    "DataError",
    "EncodingError",
    "Error",
    "EvalError",
    "IndexSizeError",
    "InvalidAccessError",
    "InvalidCharacterError",
    "InvalidModificationError",
    "InvalidStateError",
    "KeepError",
    "NetworkError",
    "NotAllowedError",
    "NotFoundError",
    "NotReadableError",
    "NotSupportedError",
    "OperationError",
    "OverconstrainedError",
    "QuotaExceededError",
    "RangeError",
    "ReferenceError",
    "SecurityError",
    "SyntaxError",
    "TimeoutError",
    "TransactionInactiveError",
    "TypeError",
    "URIError",
    "UnknownError",
    "VersionError",
    "ZodError",
];

/// What the page calls a trouble it can act on (`keeper.ts`). "failed" says nothing, and is left out.
const TROUBLES: &[&str] = &[
    "already here",
    "away",
    "gone",
    "newer",
    "no room",
    "not recycled",
    "pc full",
    "shut",
];

/// So many places in our scripts, from where it broke outwards.
const PLACES: usize = 5;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct FromPage {
    what: String,
    kind: Option<String>,
    trouble: Option<String>,
    /// Script, line and column.
    at: Vec<(String, u32, u32)>,
}

/// Notes what broke in the page.
#[tauri::command(async)]
#[allow(clippy::needless_pass_by_value)] // Tauri hands it over.
pub fn note_fault(fault: Value, app: AppHandle) {
    static SCRIPTS: OnceLock<Vec<String>> = OnceLock::new();
    let scripts = SCRIPTS.get_or_init(|| {
        let all = app.asset_resolver();
        let names = all.iter().filter_map(|(path, _)| script(&path));
        names.collect()
    });
    if let Some((what, facts)) = looked_up(fault, scripts) {
        diary::note_all(what, facts);
    }
}

/// The name of a script of ours, by where it lies in the app.
fn script(path: &str) -> Option<String> {
    let name = path.strip_prefix("/assets/")?;
    name.ends_with(".js").then(|| name.to_owned())
}

fn looked_up(fault: Value, scripts: &'static [String]) -> Option<(&'static str, Vec<Fact>)> {
    let fault: FromPage = serde_json::from_value(fault).ok()?;
    let what = phrases().get(fault.what.as_str())?;
    let mut facts = Vec::new();
    if let Some(kind) = &fault.kind {
        facts.push(Fact::word(
            one_of(KINDS, kind).unwrap_or("another kind of error"),
        ));
    }
    let trouble = fault.trouble.and_then(|trouble| one_of(TROUBLES, &trouble));
    facts.extend(trouble.map(Fact::word));
    let places = fault.at.iter().filter_map(|(name, line, column)| {
        let script = scripts.iter().find(|script| *script == name)?;
        Some(Fact::in_script(script, *line, *column))
    });
    facts.extend(places.take(PLACES));
    Some((what, facts))
}

fn one_of(ours: &[&'static str], theirs: &str) -> Option<&'static str> {
    ours.iter().copied().find(|word| *word == theirs)
}

fn phrases() -> &'static HashMap<&'static str, &'static str> {
    static ALL: OnceLock<HashMap<&str, &str>> = OnceLock::new();
    // A test makes sure that it can be read.
    ALL.get_or_init(|| serde_json::from_str(PHRASES).unwrap_or_default())
}

#[cfg(test)]
pub mod tests {
    use serde_json::json;

    use super::*;

    /// As if the app had these two.
    fn scripts() -> &'static [String] {
        static SCRIPTS: OnceLock<Vec<String>> = OnceLock::new();
        SCRIPTS.get_or_init(|| vec!["index-Ab_1.js".into(), "film-Cd-2.js".into()])
    }

    /// Notes it, as the command does.
    pub fn noted(fault: Value) {
        if let Some((what, facts)) = looked_up(fault, scripts()) {
            diary::note_all(what, facts);
        }
    }

    /// What would be written of it.
    fn written(fault: Value) -> Option<String> {
        let (what, facts) = looked_up(fault, scripts())?;
        let facts: Vec<_> = facts.iter().map(Fact::to_string).collect();
        Some(format!("{what}: {}", facts.join(", ")))
    }

    #[test]
    fn every_phrase_is_there_and_is_plain() {
        assert!(phrases().len() > 30);
        for (name, phrase) in phrases() {
            assert!(name.chars().all(char::is_alphabetic), "{name}");
            assert!(phrase.is_ascii() && phrase.len() < 80, "{phrase}");
            assert!(!phrase.contains(['\r', '\n', ':']), "{phrase}");
        }
    }

    #[test]
    fn a_fault_is_written_in_our_own_words() {
        let fault = json!({
            "what": "save",
            "kind": "KeepError",
            "trouble": "no room",
            "at": [["index-Ab_1.js", 3, 4056], ["film-Cd-2.js", 1, 2]],
        });
        assert_eq!(
            written(fault).unwrap(),
            "a change couldn't be saved: KeepError, no room, index-Ab_1.js 3:4056, film-Cd-2.js 1:2"
        );
        // Not everything that breaks says what it is, or where.
        let fault = json!({ "what": "open", "kind": null, "trouble": null, "at": [] });
        assert_eq!(written(fault).unwrap(), "a box couldn't be opened: ");
        let many = vec![json!(["index-Ab_1.js", 1, 1]); 50];
        let fault = json!({ "what": "open", "kind": null, "trouble": null, "at": many });
        assert_eq!(written(fault).unwrap().matches("index").count(), PLACES);
    }

    #[test]
    fn what_isnt_ours_is_thrown_away() {
        let name = "Emmeline";
        // All of it, when it isn't a fault as the page tells one.
        for fault in [
            json!(name),
            json!(null),
            json!([name]),
            json!({}),
            json!({ "what": name, "at": [] }),
            json!({ "what": "a change couldn't be saved", "at": [] }),
            json!({ "what": "save" }),
            json!({ "what": "save", "at": name }),
            json!({ "what": "save", "at": [], "message": name }),
            json!({ "what": "save", "at": [["index-Ab_1.js", name, 1]] }),
            json!({ "what": "save", "at": [["index-Ab_1.js", 1, -1]] }),
            json!({ "what": "save", "at": [["index-Ab_1.js", 1, 1, name]] }),
        ] {
            assert_eq!(written(fault.clone()), None, "{fault}");
        }
        // Or only the part that isn't.
        let fault = json!({
            "what": "save",
            "kind": name,
            "trouble": format!("no room for {name}"),
            "at": [
                [name, 1, 2],
                [format!("{name}/index-Ab_1.js"), 3, 4],
                ["INDEX-AB_1.JS", 5, 6],
                ["index-Ab_1.js", 7, 8],
            ],
        });
        assert_eq!(
            written(fault).unwrap(),
            "a change couldn't be saved: another kind of error, index-Ab_1.js 7:8"
        );
    }

    #[test]
    fn only_scripts_of_the_page_count() {
        assert_eq!(
            script("/assets/index-Ab_1.js").as_deref(),
            Some("index-Ab_1.js")
        );
        for other in ["/index.html", "/assets/keepsake-1.txt", "/assets/a.css"] {
            assert_eq!(script(other), None);
        }
    }
}
