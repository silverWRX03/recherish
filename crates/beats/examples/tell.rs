//! Tells the beats of sounds, a line of JSON for each: raw little-endian numbers, one channel, `RATE` a second.
//! For `scripts/songs/beats.ts` and for measuring.

use std::time::Instant;

fn main() {
    for path in std::env::args().skip(1) {
        let bytes = std::fs::read(&path).expect("a file");
        let sound: Vec<f32> = bytes
            .as_chunks::<4>()
            .0
            .iter()
            .map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]]))
            .collect();
        let began = Instant::now();
        let found = recherish_beats::find(&sound, &|| false).expect("nobody stops it");
        let took = began.elapsed().as_secs_f64();
        println!(
            r#"{{"path":{path:?},"beats":{:?},"bars":{:?},"sec":{took:.2}}}"#,
            found.at, found.bars
        );
    }
}
