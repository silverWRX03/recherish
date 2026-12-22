//! A photo to give away: the picture, and nothing the camera wrote beside it.

use image::metadata::Orientation;

/// A JPEG without its record: no place it was taken, no date, no camera, no name, and no little movie
/// hidden behind the picture, as some phones keep one. What it takes to show it as it was stays: its
/// colors, and which way up it goes. The picture itself isn't touched. None if this isn't a whole JPEG.
///
/// A keepsake is handed to guests and friends, and a photo from a phone says where the family lives.
pub fn bare_jpeg(jpeg: &[u8]) -> Option<Vec<u8>> {
    let mut rest = jpeg.strip_prefix(&[0xFF, 0xD8])?;
    let mut kept = Vec::with_capacity(jpeg.len());
    let mut turn = Orientation::NoTransforms;
    loop {
        // Any number of FFs may stand before a mark.
        let marks = rest.iter().take_while(|&&b| b == 0xFF).count();
        let (&mark, after) = rest.get(marks..)?.split_first()?;
        if marks == 0 {
            return None;
        }
        // The end of the picture: whatever comes after it is something else.
        if mark == 0xD9 {
            break;
        }
        let long = usize::from(u16::from_be_bytes([*after.first()?, *after.get(1)?]));
        let (part, mut next) = (after.get(2..long)?, after.get(long..)?);
        let keep = match mark {
            0xE1 => {
                if let Some(record) = part.strip_prefix(b"Exif\0\0") {
                    turn = Orientation::from_exif_chunk(record).unwrap_or(turn);
                }
                false
            }
            0xE2 => part.starts_with(b"ICC_PROFILE\0"),
            // How its colors are kept (Adobe), and that it is an ordinary JPEG (JFIF).
            0xE0 | 0xEE => true,
            0xE3..=0xEF | 0xFE => false,
            _ => true,
        };
        if keep {
            kept.extend([0xFF, mark]);
            kept.extend(&after[..long]);
        }
        // After this mark comes the picture itself, up to the next mark. FF 00 is an FF in the picture,
        // and D0 to D7 only divide it.
        if mark == 0xDA {
            let ends = |two: &[u8]| two[0] == 0xFF && !matches!(two[1], 0x00 | 0xD0..=0xD7 | 0xFF);
            let picture = next.windows(2).position(ends)?;
            kept.extend(&next[..picture]);
            next = &next[picture..];
        }
        rest = next;
    }

    let mut bare = vec![0xFF, 0xD8];
    if turn != Orientation::NoTransforms {
        // The shortest record there is: one entry, which way up.
        bare.extend(b"\xFF\xE1\x00\x22Exif\0\0MM\0*\0\0\0\x08\0\x01\x01\x12\0\x03\0\0\0\x01\0");
        bare.extend([turn.to_exif(), 0, 0, 0, 0, 0, 0]);
    }
    bare.append(&mut kept);
    bare.extend([0xFF, 0xD9]);
    Some(bare)
}
