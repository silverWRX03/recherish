//! The camera's own record of when a photo was taken. A record (EXIF) is laid out as a tiny TIFF
//! file, inside a photo of any kind; a TIFF scan is one itself. Only the few bytes that say when are
//! read, so a scan of hundreds of megabytes is never loaded for them.

use std::io::{self, Read, Seek, SeekFrom};

/// Points from the first list of entries to the camera's own list.
const CAMERA_LIST: u16 = 0x8769;
/// `DateTimeOriginal`: when the picture was taken.
const TAKEN: u16 = 0x9003;
/// `CreateDate` (`DateTimeDigitized`): when it was stored.
const STORED: u16 = 0x9004;
const TEXT: u16 = 2;

struct Record<R> {
    from: R,
    big_endian: bool,
}

/// What the camera wrote for when, word for word. As exifr gives it to the browser: when it was
/// taken, and only if that isn't there at all, when it was stored.
pub(crate) fn when_written<R: Read + Seek>(from: R) -> Option<String> {
    Record {
        from,
        big_endian: false,
    }
    .when()
    .ok()
    .flatten()
}

impl<R: Read + Seek> Record<R> {
    fn when(&mut self) -> io::Result<Option<String>> {
        let mut head = [0; 4];
        self.from.seek(SeekFrom::Start(0))?;
        self.from.read_exact(&mut head)?;
        self.big_endian = match &head {
            b"II*\0" => false,
            b"MM\0*" => true,
            _ => return Ok(None),
        };
        let first = self.u32()?;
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
        // A date is 19 letters; anything much longer is not one.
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

    /// A record with one pointer to a camera's list, which holds these dates.
    fn record(big: bool, dates: &[(u16, &str)]) -> Vec<u8> {
        let mut out = Vec::new();
        let two = |out: &mut Vec<u8>, v: u16| {
            out.extend(if big {
                v.to_be_bytes()
            } else {
                v.to_le_bytes()
            });
        };
        let four = |out: &mut Vec<u8>, v: u32| {
            out.extend(if big {
                v.to_be_bytes()
            } else {
                v.to_le_bytes()
            });
        };
        out.extend(if big { b"MM\0*" } else { b"II*\0" });
        four(&mut out, 8);
        two(&mut out, 1);
        two(&mut out, CAMERA_LIST);
        two(&mut out, 4);
        four(&mut out, 1);
        four(&mut out, 26);
        four(&mut out, 0);
        two(&mut out, dates.len() as u16);
        let mut text_at = 26 + 2 + 12 * dates.len() as u32 + 4;
        for (tag, text) in dates {
            two(&mut out, *tag);
            two(&mut out, TEXT);
            four(&mut out, text.len() as u32 + 1);
            four(&mut out, text_at);
            text_at += text.len() as u32 + 1;
        }
        four(&mut out, 0);
        for (_, text) in dates {
            out.extend(text.as_bytes());
            out.push(0);
        }
        out
    }

    const A: &str = "2014:09:02 08:15:00";
    const B: &str = "2015:01:01 00:00:00";

    #[test]
    fn reads_either_byte_order_and_prefers_when_it_was_taken() {
        for big in [false, true] {
            let both = record(big, &[(STORED, B), (TAKEN, A)]);
            assert_eq!(when_written(Cursor::new(&both)).as_deref(), Some(A));
            let stored = record(big, &[(STORED, B)]);
            assert_eq!(when_written(Cursor::new(&stored)).as_deref(), Some(B));
            assert_eq!(when_written(Cursor::new(&record(big, &[]))), None);
        }
    }

    #[test]
    fn a_broken_record_is_no_record() {
        let whole = record(true, &[(TAKEN, A)]);
        for cut in 0..whole.len() {
            // Cut anywhere, it says nothing or part of the date, and never fails.
            let _ = when_written(Cursor::new(&whole[..cut]));
        }
        for at in 0..whole.len() {
            let mut spoiled = whole.clone();
            spoiled[at] = 0xff;
            let _ = when_written(Cursor::new(&spoiled));
        }
        assert_eq!(when_written(Cursor::new(b"not a record")), None);
    }
}
