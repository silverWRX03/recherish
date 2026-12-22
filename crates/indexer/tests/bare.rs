//! Photos to give away say nothing but what is in the picture.

use std::io::Cursor;

use common::{jpeg, picture, record, stored};
use image::{DynamicImage, ImageDecoder, ImageReader, metadata::Orientation};
use recherish_indexer::bare_jpeg;

mod common;

const SECRET: &[u8] = b"44.9778 N, 93.2650 W";

/// A part of a JPEG that says something in words.
fn part(mark: u8, words: &[u8]) -> Vec<u8> {
    let long = u16::try_from(words.len() + 2).unwrap().to_be_bytes();
    [&[0xFF, mark], &long[..], words].concat()
}

fn seen(jpeg: &[u8]) -> (DynamicImage, Orientation, Option<Vec<u8>>) {
    let reader = ImageReader::new(Cursor::new(jpeg)).with_guessed_format();
    let mut decoder = reader.unwrap().into_decoder().unwrap();
    let turn = decoder.orientation().unwrap();
    let colors = decoder.icc_profile().unwrap();
    (DynamicImage::from_decoder(decoder).unwrap(), turn, colors)
}

fn holds(bytes: &[u8], words: &[u8]) -> bool {
    bytes.windows(words.len()).any(|w| w == words)
}

#[test]
fn a_photo_to_give_away_says_only_what_is_in_it() {
    for tag in 1..=8u16 {
        let upright = picture(tag.into(), 300, 200);
        let camera = record(Some(tag), Some("2014:09:02 08:15:00"));
        let plain = jpeg(&stored(&upright, tag), Some(camera));
        let icc = [&b"ICC_PROFILE\0\x01\x01"[..], b"these are its colors"].concat();
        // As phones write them: words in several places, and a movie after the end.
        let photo = [
            &plain[..2],
            &part(
                0xE1,
                &[&b"http://ns.adobe.com/xap/1.0/\0"[..], SECRET].concat(),
            ),
            &part(0xE2, &icc),
            &part(0xE2, &[&b"MPF\0"[..], SECRET].concat()),
            &part(0xED, SECRET),
            &part(0xFE, SECRET),
            &plain[2..],
            b"\0\0\0\x18ftypmp42",
            SECRET,
        ]
        .concat();
        let bare = bare_jpeg(&photo).unwrap();
        for words in [SECRET, b"2014:09", b"ftyp", b"MPF", b"adobe"] {
            assert!(holds(&photo, words) && !holds(&bare, words), "{tag}");
        }
        let (was, turn, colors) = seen(&photo);
        assert_eq!(turn.to_exif(), u8::try_from(tag).unwrap());
        assert_eq!(colors.as_deref(), Some(&b"these are its colors"[..]));
        assert!(seen(&bare) == (was, turn, colors), "{tag}");
        // Nothing more to leave out.
        assert_eq!(bare_jpeg(&bare).unwrap(), bare);
    }
}

#[test]
fn what_is_no_whole_jpeg_is_left_to_others() {
    let photo = jpeg(&picture(1, 300, 200), None);
    assert!(bare_jpeg(b"").is_none());
    assert!(bare_jpeg(b"\x89PNG\r\n").is_none());
    for end in [2, 3, 20, 200, photo.len() - 2] {
        assert!(bare_jpeg(&photo[..end]).is_none(), "{end}");
    }
}
