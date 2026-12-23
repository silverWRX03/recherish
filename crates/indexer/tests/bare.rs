//! Photos to give away say nothing but what is in the picture.

use std::io::Cursor;

use common::{jpeg, picture, record, record_by, saved, stored};
use image::imageops::FilterType;
use image::metadata::Orientation;
use image::{DynamicImage, ImageDecoder, ImageFormat, ImageReader, RgbImage};
use recherish_indexer::{GIVEN_EDGE, Giving, NoHelper, bare_jpeg};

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

/// Every kind of photo, larger than it is given and smaller, with the family's address in it.
#[test]
fn a_photo_is_given_as_a_small_jpeg_that_says_nothing_whatever_it_was() {
    let temp = common::temp();
    let words = String::from_utf8(SECRET.to_vec()).unwrap();
    let giving = Giving::default();
    let kinds = ["a.jpg", "a.png", "a.webp", "a.gif", "a.bmp", "a.tif"];
    std::thread::scope(|s| {
        for (width, height) in [(2700, 1800), (300, 200)] {
            for name in kinds {
                let (temp, words, giving) = (&temp, &words, &giving);
                s.spawn(move || {
                    let upright = picture(5, width, height);
                    let bytes = match name {
                        "a.jpg" => {
                            let camera = record_by(words, Some(6), Some("2014:09:02 08:15:00"));
                            jpeg(&stored(&upright, 6), Some(camera))
                        }
                        "a.png" => png_that_says(&upright, words),
                        "a.webp" => saved(upright.clone(), ImageFormat::WebP),
                        "a.gif" => saved(upright.clone(), ImageFormat::Gif),
                        "a.bmp" => saved(upright.clone(), ImageFormat::Bmp),
                        _ => saved(upright.clone(), ImageFormat::Tiff),
                    };
                    let says = matches!(name, "a.jpg" | "a.png");
                    assert_eq!(holds(&bytes, SECRET), says, "{name}");
                    let folder = temp.path().join(width.to_string());
                    let file = common::put(&folder, name, &bytes);
                    let given = giving.photo(&file, &NoHelper).unwrap();
                    only_the_picture(&given, &upright, name);
                });
            }
        }
    });
}

fn only_the_picture(given: &[u8], upright: &RgbImage, name: &str) {
    assert!(given.starts_with(&[0xFF, 0xD8, 0xFF]), "{name}");
    for secret in [SECRET, b"2014:09"] {
        assert!(!holds(given, secret), "{name}");
    }
    let (mut shown, turn, _) = seen(given);
    shown.apply_orientation(turn);
    let (width, height) = upright.dimensions();
    let expected = if width > GIVEN_EDGE {
        (2560, 1707)
    } else {
        (width, height)
    };
    assert_eq!((shown.width(), shown.height()), expected, "{name}");
    // The same picture, the same way up.
    let small = |i: &DynamicImage| i.resize_exact(12, 8, FilterType::Triangle).into_rgb8();
    let (a, b) = (
        small(&shown),
        small(&DynamicImage::ImageRgb8(upright.clone())),
    );
    let far = a.iter().zip(b.iter()).map(|(a, b)| a.abs_diff(*b)).max();
    // A GIF has only 256 colors.
    let near = if name == "a.gif" { 40 } else { 12 };
    assert!(far < Some(near), "{name} {far:?}");
}

#[test]
fn a_photo_that_is_small_already_isnt_pressed_again() {
    let temp = common::temp();
    let photo = jpeg(&picture(2, 300, 200), None);
    let file = common::put(temp.path(), "a.jpg", &photo);
    let given = Giving::default().photo(&file, &NoHelper).unwrap();
    assert_eq!(given, bare_jpeg(&photo).unwrap());
}

#[test]
fn a_photo_that_wont_open_is_never_given_as_it_is() {
    let temp = common::temp();
    let photo = jpeg(&picture(3, 300, 200), None);
    let giving = Giving::default();
    let cut_off = common::put(temp.path(), "a.jpg", &photo[..photo.len() / 2]);
    let other = common::put(
        temp.path(),
        "b.avif",
        b"\0\0\0\x1cftypavif and where it was taken",
    );
    assert!(giving.photo(&cut_off, &NoHelper).is_err());
    assert!(giving.photo(&other, &NoHelper).is_err());
    assert!(
        giving
            .photo(&temp.path().join("gone.jpg"), &NoHelper)
            .is_err()
    );
}

/// A PNG with a line of words in it, as photo programs write them.
fn png_that_says(image: &RgbImage, words: &str) -> Vec<u8> {
    let png = saved(image.clone(), ImageFormat::Png);
    let text = [b"tEXtComment\0", words.as_bytes()].concat();
    let long = u32::try_from(text.len() - 4).unwrap().to_be_bytes();
    // After the signature (8) and the first part (25).
    [
        &png[..33],
        &long,
        &text,
        &crc(&text).to_be_bytes(),
        &png[33..],
    ]
    .concat()
}

/// A PNG's own check on each part.
fn crc(bytes: &[u8]) -> u32 {
    !bytes.iter().fold(!0, |crc, &b| {
        (0..8).fold(crc ^ u32::from(b), |c, _| {
            (c >> 1) ^ (0xEDB8_8320 & (!(c & 1)).wrapping_add(1))
        })
    })
}
