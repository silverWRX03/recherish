//! The file-name rules, with the same names `dates.test.ts` uses.

use recherish_indexer::{Clock, date_from_name};

#[test]
fn finds_the_dates_the_browser_finds() {
    let shared = include_str!("../../../fixtures/shared/file-name-dates.json");
    let shared: serde_json::Value = serde_json::from_str(shared).unwrap();
    // The answers are times on the wall, so they hold in any zone.
    for zone in ["America/Chicago", "Europe/Berlin", "Asia/Kolkata"] {
        let zone = jiff::tz::TimeZone::get(zone).unwrap();
        let wall = |text: &str| -> jiff::Timestamp {
            let wall: jiff::civil::DateTime = text.parse().unwrap();
            zone.to_timestamp(wall).unwrap()
        };
        let clock = Clock {
            now: wall(shared["now"].as_str().unwrap()),
            zone: zone.clone(),
        };
        for name in shared["names"].as_array().unwrap() {
            let want = name["date"].as_str().map(&wall);
            let name = name["name"].as_str().unwrap();
            assert_eq!(date_from_name(name, &clock), want, "{name}");
        }
    }
}
