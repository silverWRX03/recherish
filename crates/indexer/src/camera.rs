//! The camera's own record of when a photo was taken, and what made it. A record (EXIF) is laid out as a
//! tiny TIFF file, inside a photo of any kind; a TIFF scan is one itself. Only the few bytes that say so
//! are read, so a scan of hundreds of megabytes is never loaded for them.

use std::io::{self, Read, Seek, SeekFrom};

/// Who made the camera or scanner, which one it is, and the program that saved the file.
const MAKER: u16 = 0x010f;
const MODEL: u16 = 0x0110;
const PROGRAM: u16 = 0x0131;
/// Points from the first list of entries to the camera's own list.
const CAMERA_LIST: u16 = 0x8769;
/// `DateTimeOriginal`: when the picture was taken.
const TAKEN: u16 = 0x9003;
/// `CreateDate` (`DateTimeDigitized`): when it was stored.
const STORED: u16 = 0x9004;
const TEXT: u16 = 2;

/// What is written in a file about itself, word for word. What it doesn't say is empty.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub(crate) struct Written {
    /// As exifr gives it to the browser: when it was taken, and only if that isn't there at all, when
    /// it was stored.
    pub when: Option<String>,
    pub make: String,
    pub model: String,
    pub software: String,
}

struct Record<R> {
    from: R,
    big_endian: bool,
}

/// What the camera, or the scanner, wrote. A damaged record says as much as can be read of it.
pub(crate) fn written<R: Read + Seek>(from: R) -> Written {
    let mut record = Record {
        from,
        big_endian: false,
    };
    let Ok(Some(first)) = record.first_list() else {
        return Written::default();
    };
    let mut says = |tag| record.words(first, tag).ok().flatten().unwrap_or_default();
    Written {
        make: says(MAKER),
        model: says(MODEL),
        software: says(PROGRAM),
        when: record.when(first).ok().flatten(),
    }
}

impl<R: Read + Seek> Record<R> {
    fn first_list(&mut self) -> io::Result<Option<u32>> {
        let mut head = [0; 4];
        self.from.seek(SeekFrom::Start(0))?;
        self.from.read_exact(&mut head)?;
        self.big_endian = match &head {
            b"II*\0" => false,
            b"MM\0*" => true,
            _ => return Ok(None),
        };
        self.u32().map(Some)
    }

    fn words(&mut self, list: u32, tag: u16) -> io::Result<Option<String>> {
        let entry = self.entry(list, tag)?.filter(|e| e.kind == TEXT);
        let text = entry.map(|e| self.text(&e)).transpose()?;
        Ok(text.map(|t| t.trim().to_owned()))
    }

    fn when(&mut self, first: u32) -> io::Result<Option<String>> {
        let Some(list) = self.entry(first, CAMERA_LIST)? else {
            return Ok(None);
        };
        let list = list.value;
        for tag in [TAKEN, STORED] {
            if let Some(entry) = self.entry(list, tag)?
                && entry.kind == TEXT
            {
                return self.text(&entry).map(Some);
            }
        }
        Ok(None)
    }

    fn entry(&mut self, list: u32, tag: u16) -> io::Result<Option<Entry>> {
        self.from.seek(SeekFrom::Start(list.into()))?;
        let count = self.u16()?;
        for _ in 0..count {
            let found = self.u16()?;
            let entry = Entry {
                kind: self.u16()?,
                count: self.u32()?,
                at: self.from.stream_position()?,
                value: self.u32()?,
            };
            if found == tag {
                return Ok(Some(entry));
            }
        }
        Ok(None)
    }

    fn text(&mut self, entry: &Entry) -> io::Result<String> {
        // Up to four letters sit in the entry itself; more are kept elsewhere, and it says where.
        let at = if entry.count <= 4 {
            entry.at
        } else {
            entry.value.into()
        };
        self.from.seek(SeekFrom::Start(at))?;
        let mut text = Vec::new();
        // A date is 19 letters, and so many are enough to know any maker by.
        (&mut self.from)
            .take(u64::from(entry.count).min(64))
            .read_to_end(&mut text)?;
        let end = text.iter().position(|&c| c == 0).unwrap_or(text.len());
        Ok(String::from_utf8_lossy(&text[..end]).into_owned())
    }

    fn u16(&mut self) -> io::Result<u16> {
        let mut b = [0; 2];
        self.from.read_exact(&mut b)?;
        Ok(if self.big_endian {
            u16::from_be_bytes(b)
        } else {
            u16::from_le_bytes(b)
        })
    }

    fn u32(&mut self) -> io::Result<u32> {
        let mut b = [0; 4];
        self.from.read_exact(&mut b)?;
        Ok(if self.big_endian {
            u32::from_be_bytes(b)
        } else {
            u32::from_le_bytes(b)
        })
    }
}

struct Entry {
    kind: u16,
    count: u32,
    /// Where the value itself lies.
    at: u64,
    value: u32,
}

#[cfg(test)]
mod tests {
    use std::io::Cursor;

    use super::*;

    /// A record that says what made the picture, with one pointer to a camera's list, which holds these
    /// dates.
    fn record(big: bool, made_by: &[(u16, &str)], dates: &[(u16, &str)]) -> Vec<u8> {
        let two = |v: u16| {
            if big {
                v.to_be_bytes()
            } else {
                v.to_le_bytes()
            }
        };
        let four = |v: u32| {
            if big {
                v.to_be_bytes()
            } else {
                v.to_le_bytes()
            }
        };
        let size = |entries: usize| 2 + 12 * entries as u32 + 4;
        let camera_list = 8 + size(made_by.len() + 1);
        let mut text_at = camera_list + size(dates.len());
        let mut texts = Vec::new();
        let mut words = |tag: u16, text: &str| {
            let long = text.len() as u32 + 1;
            // Up to four letters fit in the entry itself.
            let value = if long <= 4 {
                let mut short = [0; 4];
                short[..text.len()].copy_from_slice(text.as_bytes());
                short
            } else {
                texts.extend(text.as_bytes());
                texts.push(0);
                text_at += long;
                four(text_at - long)
            };
            [&two(tag)[..], &two(TEXT), &four(long), &value].concat()
        };
        let made_by: Vec<u8> = made_by.iter().flat_map(|(t, w)| words(*t, w)).collect();
        let written: Vec<u8> = dates.iter().flat_map(|(t, w)| words(*t, w)).collect();
        let mut out = if big { b"MM\0*" } else { b"II*\0" }.to_vec();
        out.extend(four(8));
        out.extend(two((made_by.len() / 12) as u16 + 1));
        out.extend(made_by);
        out.extend([&two(CAMERA_LIST)[..], &two(4), &four(1), &four(camera_list)].concat());
        out.extend(four(0));
        out.extend(two(dates.len() as u16));
        out.extend(written);
        out.extend(four(0));
        out.extend(texts);
        out
    }

    const A: &str = "2014:09:02 08:15:00";
    const B: &str = "2015:01:01 00:00:00";

    #[test]
    fn reads_either_byte_order_and_prefers_when_it_was_taken() {
        let when = |record: Vec<u8>| written(Cursor::new(record)).when;
        for big in [false, true] {
            let both = record(big, &[], &[(STORED, B), (TAKEN, A)]);
            assert_eq!(when(both).as_deref(), Some(A));
            assert_eq!(when(record(big, &[], &[(STORED, B)])).as_deref(), Some(B));
            assert_eq!(when(record(big, &[], &[])), None);
        }
    }

    #[test]
    fn says_what_made_it() {
        for big in [false, true] {
            let made_by = [
                (MAKER, "HP "),
                (MODEL, "HP Scanjet G4050"),
                (PROGRAM, "VueScan 9"),
            ];
            let says = written(Cursor::new(record(big, &made_by, &[(TAKEN, A)])));
            let want = Written {
                when: Some(A.to_owned()),
                make: "HP".to_owned(),
                model: "HP Scanjet G4050".to_owned(),
                software: "VueScan 9".to_owned(),
            };
            assert_eq!(says, want);
        }
    }

    #[test]
    fn a_broken_record_is_no_record() {
        let whole = record(true, &[(MAKER, "Kodak")], &[(TAKEN, A)]);
        for cut in 0..whole.len() {
            // Cut anywhere, it says nothing or part of it, and never fails.
            let _ = written(Cursor::new(&whole[..cut]));
        }
        for at in 0..whole.len() {
            let mut spoiled = whole.clone();
            spoiled[at] = 0xff;
            let _ = written(Cursor::new(&spoiled));
        }
        let nothing = written(Cursor::new(b"not a record"));
        assert_eq!(nothing, Written::default());
    }
}
