//! What gives away a picture of a screen, and a scan. The browser goes by the same lists
//! (`apps/desktop/src/app/tells.ts`), and both are tested with `fixtures/shared/tells.json`.

use std::collections::BTreeMap;
use std::sync::LazyLock;

use serde::Deserialize;

use crate::camera::Written;

#[derive(Deserialize)]
struct Tells {
    screenshots: Screenshots,
    scanners: Vec<Vec<String>>,
}

#[derive(Deserialize)]
struct Screenshots {
    names: Vec<String>,
    screens: BTreeMap<String, Vec<(u32, u32)>>,
}

static TELLS: LazyLock<Tells> =
    LazyLock::new(|| serde_json::from_str(include_str!("tells.json")).expect("our own list"));

/// Whether this is a picture of a screen: its name says so, or no camera's name is in it and it is exactly
/// the size of a phone's or tablet's screen, either way up. `written` is none when the file can't be asked;
/// when in doubt, it is a photo.
pub(crate) fn is_screenshot(name: &str, size: (u32, u32), written: Option<&Written>) -> bool {
    let list = &TELLS.screenshots;
    let name = name.to_lowercase();
    if list.names.iter().any(|n| name.starts_with(n.as_str())) {
        return true;
    }
    let no_camera = written.is_some_and(|w| w.make.is_empty() && w.model.is_empty());
    let size = (size.0.min(size.1), size.0.max(size.1));
    no_camera
        && list
            .screens
            .values()
            .flatten()
            .any(|screen| *screen == size)
}

/// Whether a scanner made it. Then the date in it is the day it was scanned.
pub(crate) fn is_scan(written: &Written) -> bool {
    let made_by = format!("{} {} {}", written.make, written.model, written.software);
    let made_by = made_by.to_lowercase();
    let all_in = |words: &Vec<String>| words.iter().all(|w| made_by.contains(w.as_str()));
    TELLS.scanners.iter().any(all_in)
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::*;

    fn shared() -> Value {
        serde_json::from_str(include_str!("../../../fixtures/shared/tells.json")).unwrap()
    }

    fn written(of: &Value) -> Written {
        let says = |key: &str| of[key].as_str().unwrap_or_default().to_owned();
        Written {
            when: None,
            make: says("make"),
            model: says("model"),
            software: says("software"),
        }
    }

    #[test]
    fn knows_a_picture_of_a_screen() {
        for picture in shared()["pictures"].as_array().unwrap() {
            let name = picture["name"].as_str().unwrap();
            let size: (u32, u32) = serde_json::from_value(picture["size"].clone()).unwrap();
            let written = picture["unasked"].is_null().then(|| written(picture));
            let is = is_screenshot(name, size, written.as_ref());
            assert_eq!(is, picture["screenshot"].as_bool().unwrap(), "{name}");
        }
    }

    #[test]
    fn knows_a_scanner_from_a_camera() {
        for maker in shared()["makers"].as_array().unwrap() {
            let scan = maker["scan"].as_bool().unwrap();
            assert_eq!(is_scan(&written(maker)), scan, "{maker}");
        }
    }
}
