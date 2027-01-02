//! Opening photos and making their small copies: the same sizes and names as `media.ts`, turned the
//! way the camera's tag says, in the photo's own colors.

use std::borrow::Cow;
use std::io::{self, BufRead, BufReader, Cursor, Read, Seek};
use std::path::Path;

use boxes::open_source;
use fast_image_resize as fir;
use image::codecs::{bmp, gif, jpeg, png, tiff, webp};
use image::metadata::Orientation;
use image::{
    DynamicImage, GrayImage, ImageDecoder, ImageEncoder, ImageError, ImageFormat, Limits, RgbImage,
};
use moxcms::{ColorProfile, Layout, TransformOptions};

use crate::add::Helper;
use crate::camera::{Written, written};
use crate::gate::{Gate, Permit};
use crate::not_opened::Why;
use crate::seeing::{Gray, Likeness};

/// The long edges of the small copies.
pub const THUMB_SIZES: [u32; 3] = [160, 480, 1280];

/// The largest copy the table needs of every photo.
const TABLE_EDGE: u32 = 480;

/// Which small copies to make.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Sizes {
    /// Those for the table. Thousands of photos lie on it.
    Table,
    /// The large one too, and a working copy where the app can't show the original: for the few that are looked at, or
    /// that the keepsake shows. They take four times the room.
    All,
}

/// What a small copy is called in the cache.
pub fn thumb_name(asset_id: &str, size: u32) -> String {
    format!("{asset_id}-{size}.jpg")
}

/// What a photo's working copy is called in the cache: the whole photo as a JPEG, for a kind the app
/// can't show as it is, such as a TIFF scan.
pub fn working_name(asset_id: &str) -> String {
    format!("{asset_id}-full.jpg")
}

/// The long edge of a photo that is given away: as sharp as a 4K screen shows one beside others, and a
/// folder of 240 of them is no gigabyte.
pub const GIVEN_EDGE: u32 = 2560;
const GIVEN_QUALITY: u8 = 90;

/// 0.86 in importer.ts.
const SMALL_QUALITY: u8 = 86;
const WORKING_QUALITY: u8 = 92;

/// A JPEG can't be longer than this, and no family photo is.
const MAX_SIDE: u32 = 65_500;
/// The largest picture a browser will draw (16,384 squared): a phone's largest is 200 million.
const MAX_PIXELS: u64 = 1 << 28;
/// The same, opened, in bytes.
const MAX_OPEN: u64 = 1 << 30;
/// A JPEG is read whole before it is opened.
const MAX_JPEG_FILE: u64 = 1 << 29;
/// What a picture opened by the helper is taken to need, as its size isn't known beforehand.
const HELPER_NEEDS: u64 = 1 << 28;
/// Color profiles are usually a few hundred bytes. A scanner's can be larger than the small copy.
const SMALL_PROFILE: usize = 16 * 1024;

/// A picture, upright, from the helper program.
pub struct Picture {
    pub image: DynamicImage,
    /// Its color profile (ICC), if it isn't plain sRGB.
    pub profile: Option<Vec<u8>>,
}

impl Picture {
    /// One that comes as a JPEG in ordinary colors.
    pub fn from_jpeg(bytes: &[u8]) -> Option<Self> {
        Self::from(bytes, ImageFormat::Jpeg)
    }

    pub fn from_bmp(bytes: &[u8]) -> Option<Self> {
        Self::from(bytes, ImageFormat::Bmp)
    }

    fn from(bytes: &[u8], kind: ImageFormat) -> Option<Self> {
        let image = image::load_from_memory_with_format(bytes, kind).ok()?;
        Some(Picture {
            image,
            profile: None,
        })
    }
}

/// An open photo: 8 bits, in color or gray, and not yet turned upright.
pub(crate) struct Open<'g> {
    image: DynamicImage,
    turn: Orientation,
    profile: Option<Vec<u8>>,
    /// What the camera wrote in it. None if this kind of file couldn't be asked.
    pub written: Option<Written>,
    /// The app can't show the original as it is.
    pub needs_working: bool,
    _room: Permit<'g>,
}

/// Pictures made from one photo, ready to be written.
pub(crate) struct Copies {
    /// The whole photo's own size, upright.
    pub width: u32,
    pub height: u32,
    /// Their names and contents.
    pub files: Vec<(String, Vec<u8>)>,
    /// What was seen in the largest small copy, if it was to be looked at.
    pub likeness: Option<Likeness>,
}

trait Reader: BufRead + Seek {}
impl<R: BufRead + Seek> Reader for R {}

/// What a photo is opened from.
enum From<'a> {
    File(&'a Path),
    /// All of it, when it has been read already.
    Read(&'a [u8]),
}

impl<'a> From<'a> {
    fn reader(&self) -> Result<Box<dyn Reader + 'a>, Why> {
        Ok(match self {
            Self::File(path) => {
                let file = open_source(path).map_err(|_| Why::Unreadable)?;
                Box::new(BufReader::new(file))
            }
            Self::Read(bytes) => Box::new(Cursor::new(*bytes)),
        })
    }

    fn whole_jpeg(&self) -> Result<Cow<'a, [u8]>, Why> {
        match self {
            Self::File(path) => match read_file(path, MAX_JPEG_FILE) {
                Ok(Some(bytes)) => Ok(bytes.into()),
                Ok(None) => Err(Why::TooLarge),
                Err(_) => Err(Why::Unreadable),
            },
            Self::Read(bytes) => Ok((*bytes).into()),
        }
    }
}

/// All of a file. None if it is larger than `most`.
pub(crate) fn read_file(path: &Path, most: u64) -> io::Result<Option<Vec<u8>>> {
    let mut file = open_source(path)?;
    let long = file.metadata()?.len();
    if long > most {
        return Ok(None);
    }
    let mut bytes = Vec::with_capacity(usize::try_from(long).unwrap_or_default());
    file.read_to_end(&mut bytes)?;
    Ok(Some(bytes))
}

/// Opens a photo, going by what is inside it and not by its name. What this crate can't read is
/// offered to the helper.
pub(crate) fn open<'g>(path: &Path, gate: &'g Gate, helper: &dyn Helper) -> Result<Open<'g>, Why> {
    match open_from(&From::File(path), gate)? {
        Tried::Open(open) => Ok(open),
        Tried::ForHelper { needs_working } => from_helper(path, gate, helper, needs_working),
    }
}

/// The same for one that has been read into memory. None: only the helper can open it, and that needs a file.
pub(crate) fn open_read<'g>(bytes: &[u8], gate: &'g Gate) -> Result<Option<Open<'g>>, Why> {
    Ok(match open_from(&From::Read(bytes), gate)? {
        Tried::Open(open) => Some(open),
        Tried::ForHelper { .. } => None,
    })
}

enum Tried<'g> {
    Open(Open<'g>),
    /// This crate can't read it.
    ForHelper {
        needs_working: bool,
    },
}

fn open_from<'g>(from: &From, gate: &'g Gate) -> Result<Tried<'g>, Why> {
    let read = || from.reader();
    let mut head = Vec::new();
    let front = read()?.take(32).read_to_end(&mut head);
    front.map_err(|_| Why::Unreadable)?;
    let kind = image::guess_format(&head).ok();
    let open = match kind {
        Some(ImageFormat::Jpeg) => {
            let whole = from.whole_jpeg()?;
            let mut bytes = &whole[..];
            let ends = is_whole_jpeg(bytes);
            // Half of the mark at its end is no more than none of it, but the decoder stumbles over it.
            while !ends && let Some(rest) = bytes.strip_suffix(&[0xff]) {
                bytes = rest;
            }
            let open = decode(jpeg::JpegDecoder::new(Cursor::new(bytes)), gate)?;
            if ends || reaches_its_corner(&open.image) {
                Ok(open)
            } else {
                Err(Why::Damaged)
            }
        }
        Some(ImageFormat::Png) => decode(png::PngDecoder::new(read()?), gate),
        Some(ImageFormat::Gif) => decode(gif::GifDecoder::new(read()?), gate),
        Some(ImageFormat::Bmp) => decode(bmp::BmpDecoder::new(read()?), gate),
        Some(ImageFormat::WebP) => decode(webp::WebPDecoder::new(read()?), gate),
        Some(ImageFormat::Tiff) => {
            let written = written(read()?);
            match decode(tiff::TiffDecoder::new(read()?), gate) {
                Ok(open) => Ok(Open {
                    written: Some(written),
                    needs_working: true,
                    ..open
                }),
                Err(Why::WontOpen) => {
                    return Ok(Tried::ForHelper {
                        needs_working: true,
                    });
                }
                Err(why) => Err(why),
            }
        }
        // The app shows AVIF by itself. Anything else the helper can open needs a working copy.
        kind => {
            return Ok(Tried::ForHelper {
                needs_working: kind != Some(ImageFormat::Avif),
            });
        }
    };
    open.map(Tried::Open)
}

fn decode<D: ImageDecoder>(decoder: Result<D, ImageError>, gate: &Gate) -> Result<Open<'_>, Why> {
    let mut decoder = decoder.map_err(why)?;
    let (width, height) = decoder.dimensions();
    if !is_sensible(width, height) || decoder.total_bytes() > MAX_OPEN {
        return Err(Why::TooLarge);
    }
    // Opening takes about as much again as the open picture.
    let room = gate.enter(decoder.total_bytes() * 2);
    let mut limits = Limits::no_limits();
    limits.max_alloc = Some(MAX_OPEN * 2);
    decoder.set_limits(limits).map_err(why)?;
    let exif = decoder.exif_metadata().ok().flatten();
    // Some programs leave the JPEG's own label on it when they save another kind.
    let exif = exif.map(|e| {
        e.strip_prefix(b"Exif\0\0")
            .map_or(e.clone(), <[u8]>::to_vec)
    });
    let turn = match &exif {
        Some(exif) => Orientation::from_exif_chunk(exif),
        None => decoder.orientation().ok(),
    };
    let profile = decoder.icc_profile().ok().flatten();
    let image = DynamicImage::from_decoder(decoder).map_err(why)?;
    let (image, profile) = in_its_colors(on_black(image), profile);
    Ok(Open {
        image,
        turn: turn.unwrap_or(Orientation::NoTransforms),
        profile,
        written: Some(exif.map_or_else(Written::default, |e| written(Cursor::new(e)))),
        needs_working: false,
        _room: room,
    })
}

fn from_helper<'g>(
    path: &Path,
    gate: &'g Gate,
    helper: &dyn Helper,
    needs_working: bool,
) -> Result<Open<'g>, Why> {
    let room = gate.enter(HELPER_NEEDS);
    let picture = helper.photo(path).ok_or(Why::WontOpen)?;
    Ok(Open {
        needs_working,
        ..Open::upright(picture, room)?
    })
}

#[allow(clippy::needless_pass_by_value)] // As `map_err` hands it over.
fn why(error: ImageError) -> Why {
    match error {
        ImageError::Limits(_) => Why::TooLarge,
        ImageError::Unsupported(_) => Why::WontOpen,
        _ => Why::Damaged,
    }
}

fn is_sensible(width: u32, height: u32) -> bool {
    width.min(height) > 0
        && width.max(height) <= MAX_SIDE
        && u64::from(width) * u64::from(height) <= MAX_PIXELS
}

impl<'g> Open<'g> {
    /// A picture that comes upright: the helper's, or a movie's still.
    pub fn upright(picture: Picture, room: Permit<'g>) -> Result<Self, Why> {
        if !is_sensible(picture.image.width(), picture.image.height()) {
            return Err(Why::TooLarge);
        }
        let (image, profile) = in_its_colors(on_black(picture.image), picture.profile);
        Ok(Open {
            image,
            turn: Orientation::NoTransforms,
            profile,
            written: None,
            needs_working: false,
            _room: room,
        })
    }

    /// Its width and height, as it lies in the file.
    pub fn size(&self) -> (u32, u32) {
        (self.image.width(), self.image.height())
    }

    /// Makes the small copies, and the working copy if the photo needs one and all are wanted. The largest is made
    /// first and each from the one before, as the browser does. `look`: the largest is looked at too,
    /// upright by then, so the same picture saved lying on its side is still the same.
    pub fn copies(mut self, id: &str, sizes: Sizes, look: bool) -> Result<Copies, Why> {
        let mut files = Vec::new();
        let mut likeness = None;
        if self.needs_working && sizes == Sizes::All {
            self.image.apply_orientation(self.turn);
            self.turn = Orientation::NoTransforms;
            let whole = self.encode(&self.image, WORKING_QUALITY)?;
            files.push((working_name(id), whole));
        }
        let sideways = matches!(
            self.turn,
            Orientation::Rotate90
                | Orientation::Rotate270
                | Orientation::Rotate90FlipH
                | Orientation::Rotate270FlipH
        );
        let (mut width, mut height) = (self.image.width(), self.image.height());
        if sideways {
            (width, height) = (height, width);
        }
        for size in THUMB_SIZES.into_iter().rev() {
            self.image = shrink(&self.image, size)?;
            // Turned once it is small, which is much less work.
            self.image.apply_orientation(self.turn);
            self.turn = Orientation::NoTransforms;
            if look && likeness.is_none() {
                likeness = Some(Gray::of(&self.image).likeness());
            }
            if sizes == Sizes::All || size <= TABLE_EDGE {
                files.push((
                    thumb_name(id, size),
                    self.encode(&self.image, SMALL_QUALITY)?,
                ));
            }
        }
        Ok(Copies {
            width,
            height,
            files,
            likeness,
        })
    }

    /// The photo as it is given away: upright, no larger than [`GIVEN_EDGE`], and pressed afresh, so that
    /// nothing but the picture and its colors is in it.
    pub fn given(mut self) -> Result<Vec<u8>, Why> {
        self.image = shrink(&self.image, GIVEN_EDGE)?;
        self.image.apply_orientation(self.turn);
        self.encode(&self.image, GIVEN_QUALITY)
    }

    fn encode(&self, image: &DynamicImage, quality: u8) -> Result<Vec<u8>, Why> {
        let mut out = Vec::new();
        let mut encoder = jpeg::JpegEncoder::new_with_quality(&mut out, quality);
        if let Some(profile) = &self.profile {
            encoder
                .set_icc_profile(profile.clone())
                .map_err(|_| Why::Damaged)?;
        }
        encoder
            .write_image(
                image.as_bytes(),
                image.width(),
                image.height(),
                image.color().into(),
            )
            .map_err(|_| Why::Damaged)?;
        Ok(out)
    }
}

/// The size of a copy whose long edge is `long_edge`: never larger than the photo, and rounded as
/// JavaScript rounds.
pub fn small_size(width: u32, height: u32, long_edge: u32) -> (u32, u32) {
    let k = (f64::from(long_edge) / f64::from(width.max(height).max(1))).min(1.0);
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)] // Between 0 and `n`.
    let side = |n: u32| ((f64::from(n) * k + 0.5).floor() as u32).max(1);
    (side(width), side(height))
}

/// A smaller copy. Every pixel of the photo counts towards it, so fine stripes and lace turn into
/// an even tone and never into moiré.
fn shrink(image: &DynamicImage, long_edge: u32) -> Result<DynamicImage, Why> {
    let (width, height) = small_size(image.width(), image.height(), long_edge);
    if (width, height) == (image.width(), image.height()) {
        return Ok(image.clone());
    }
    let gray = matches!(image, DynamicImage::ImageLuma8(_));
    let kind = if gray {
        fir::PixelType::U8
    } else {
        fir::PixelType::U8x3
    };
    let from = fir::images::ImageRef::new(image.width(), image.height(), image.as_bytes(), kind)
        .map_err(|_| Why::Damaged)?;
    let mut to = fir::images::Image::new(width, height, kind);
    let how = fir::ResizeOptions::new()
        .resize_alg(fir::ResizeAlg::Convolution(fir::FilterType::Lanczos3));
    fir::Resizer::new()
        .resize(&from, &mut to, &how)
        .map_err(|_| Why::Damaged)?;
    from_bytes(gray, width, height, to.into_vec())
}

fn from_bytes(gray: bool, width: u32, height: u32, bytes: Vec<u8>) -> Result<DynamicImage, Why> {
    if gray {
        GrayImage::from_raw(width, height, bytes).map(DynamicImage::ImageLuma8)
    } else {
        RgbImage::from_raw(width, height, bytes).map(DynamicImage::ImageRgb8)
    }
    .ok_or(Why::Damaged)
}

/// 8 bits, in color or gray. Clear parts turn black, as they do when a browser saves a JPEG.
fn on_black(image: DynamicImage) -> DynamicImage {
    use DynamicImage::{ImageLuma8, ImageLuma16, ImageLumaA8, ImageLumaA16, ImageRgb8};
    #[allow(clippy::cast_possible_truncation)] // 255 at the most.
    let over = |c: u8, a: u8| ((u16::from(c) * u16::from(a) + 127) / 255) as u8;
    match image {
        ImageLuma8(_) | ImageRgb8(_) => image,
        ImageLuma16(_) => ImageLuma8(image.into_luma8()),
        ImageLumaA8(_) | ImageLumaA16(_) => {
            let clear = image.into_luma_alpha8();
            ImageLuma8(GrayImage::from_fn(clear.width(), clear.height(), |x, y| {
                let [c, a] = clear.get_pixel(x, y).0;
                image::Luma([over(c, a)])
            }))
        }
        _ if image.color().has_alpha() => {
            let clear = image.into_rgba8();
            ImageRgb8(RgbImage::from_fn(clear.width(), clear.height(), |x, y| {
                let [r, g, b, a] = clear.get_pixel(x, y).0;
                image::Rgb([over(r, a), over(g, a), over(b, a)])
            }))
        }
        _ => ImageRgb8(image.into_rgb8()),
    }
}

/// The picture and the color profile its copies carry, so their colors match the original's. A large
/// profile would weigh more than the small copies themselves, so the colors are converted instead.
fn in_its_colors(image: DynamicImage, profile: Option<Vec<u8>>) -> (DynamicImage, Option<Vec<u8>>) {
    let gray = matches!(image, DynamicImage::ImageLuma8(_));
    // A profile for another kind of picture (a print shop's CMYK) says nothing about these pixels.
    let space: &[u8] = if gray { b"GRAY" } else { b"RGB " };
    let Some(profile) =
        profile.filter(|p| p.get(16..20) == Some(space) && p.get(36..40) == Some(b"acsp"))
    else {
        return (image, None);
    };
    if profile.len() <= SMALL_PROFILE {
        return (image, Some(profile));
    }
    match to_srgb(&image, gray, &profile) {
        Some(converted) => (converted, None),
        // Not a profile after all: a browser takes no notice of it either.
        None => (image, None),
    }
}

fn to_srgb(image: &DynamicImage, gray: bool, profile: &[u8]) -> Option<DynamicImage> {
    let layout = if gray { Layout::Gray } else { Layout::Rgb };
    let turn = ColorProfile::new_from_slice(profile)
        .ok()?
        .create_transform_8bit(
            layout,
            &ColorProfile::new_srgb(),
            Layout::Rgb,
            TransformOptions::default(),
        )
        .ok()?;
    let mut out = RgbImage::new(image.width(), image.height());
    turn.transform(image.as_bytes(), &mut out).ok()?;
    Some(DynamicImage::ImageRgb8(out))
}

/// The side of the piece that is looked at: a JPEG is made of such squares, from the top left on.
const CORNER: u32 = 8;

/// Whether there is a picture down to the last corner. Where a JPEG broke off, the rest is one even tone.
/// Old cameras and rescued cards leave out no more than the mark at its end: every other program shows
/// such a photo whole, and it belongs on the table.
fn reaches_its_corner(image: &DynamicImage) -> bool {
    let (w, h) = (image.width().min(CORNER), image.height().min(CORNER));
    let corner = image.crop_imm(image.width() - w, image.height() - h, w, h);
    let size = usize::from(corner.color().bytes_per_pixel());
    let mut dots = corner.as_bytes().chunks_exact(size);
    let first = dots.next();
    dots.any(|dot| Some(dot) != first)
}

/// Whether a JPEG goes on to its end. One cut off by a pulled stick or a half download still opens,
/// with its lower part gray: that one is turned away (`reaches_its_corner`).
fn is_whole_jpeg(b: &[u8]) -> bool {
    const END: u8 = 0xd9;
    if b.ends_with(&[0xff, END]) {
        return true;
    }
    // Phones may put more after the end, so walk there: over each part by its length, and through
    // the picture itself, where a lone FF is always followed by a zero or a restart mark.
    let mut at = 2;
    let mut in_picture = false;
    loop {
        let Some(mark) = b.get(at..).and_then(|b| b.iter().position(|&c| c == 0xff)) else {
            return false;
        };
        at += mark + 1;
        match b.get(at) {
            None => return false,
            Some(0xff) => {}
            Some(0x00 | 0x01 | 0xd0..=0xd8) => at += 1,
            Some(&END) => {
                if in_picture {
                    return true;
                }
                at += 1;
            }
            Some(&part) => {
                let Some(&[high, low]) = b.get(at + 1..at + 3) else {
                    return false;
                };
                in_picture |= part == 0xda;
                at += 1 + usize::from(u16::from_be_bytes([high, low]));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn small_copies_keep_the_shape_and_are_never_larger() {
        assert_eq!(small_size(4000, 3000, 1280), (1280, 960));
        assert_eq!(small_size(3000, 4000, 480), (360, 480));
        assert_eq!(small_size(100, 50, 160), (100, 50));
        assert_eq!(small_size(10_000, 1, 160), (160, 1));
        // A half rounds up, as JavaScript's does.
        assert_eq!(small_size(2560, 1281, 1280), (1280, 641));
    }

    #[test]
    fn fine_stripes_turn_into_an_even_tone() {
        let checks = RgbImage::from_fn(4000, 3000, |x, y| {
            image::Rgb([if (x + y) % 2 == 0 { 255 } else { 0 }; 3])
        });
        let small = shrink(&DynamicImage::ImageRgb8(checks), 1280).unwrap();
        let (mut low, mut high) = (255, 0);
        for p in small.into_rgb8().enumerate_pixels() {
            // The very edge has fewer neighbours to even it out.
            if (4..1276).contains(&p.0) && (4..956).contains(&p.1) {
                low = low.min(p.2.0[0]);
                high = high.max(p.2.0[0]);
            }
        }
        assert!(low >= 122 && high <= 133, "{low} to {high}");
    }

    fn jpeg_of(image: &DynamicImage) -> Vec<u8> {
        let mut out = Vec::new();
        jpeg::JpegEncoder::new_with_quality(&mut out, 90)
            .encode_image(image)
            .unwrap();
        out
    }

    #[test]
    fn knows_a_jpeg_cut_off_anywhere() {
        let noise = RgbImage::from_fn(64, 64, |x, y| {
            image::Rgb([(x * 37 + y * 91) as u8, (x * y) as u8, (x * 5) as u8])
        });
        let whole = jpeg_of(&DynamicImage::ImageRgb8(noise));
        assert!(is_whole_jpeg(&whole));
        for cut in 2..whole.len() {
            assert!(!is_whole_jpeg(&whole[..cut]), "cut at {cut}");
        }
        // More after the end, as some phones write.
        assert!(is_whole_jpeg(
            &[whole.clone(), b"more of something".to_vec()].concat()
        ));
        // The little preview inside a camera's record has an end of its own, which doesn't count.
        let mut preview = vec![0xff, 0xd8, 0xff, 0xe1, 0, 8, 1, 2, 0xff, 0xd9, 3, 4];
        preview.extend(&whole[2..whole.len() - 2]);
        assert!(!is_whole_jpeg(&preview));
        preview.extend([0xff, 0xd9, 0, 0]);
        assert!(is_whole_jpeg(&preview));
    }

    #[test]
    fn clear_parts_turn_black() {
        let clear = image::RgbaImage::from_pixel(1, 1, image::Rgba([200, 100, 50, 128]));
        let flat = on_black(DynamicImage::ImageRgba8(clear)).into_rgb8();
        assert_eq!(flat.get_pixel(0, 0).0, [100, 50, 25]);
    }

    #[test]
    fn keeps_a_small_profile_converts_a_large_one_and_drops_a_wrong_one() {
        let red = || DynamicImage::ImageRgb8(RgbImage::from_pixel(1, 1, image::Rgb([200, 30, 30])));
        let p3 = ColorProfile::new_display_p3().encode().unwrap();
        let (same, kept) = in_its_colors(red(), Some(p3.clone()));
        assert_eq!(
            (same.as_bytes(), &kept),
            (&[200, 30, 30][..], &Some(p3.clone()))
        );

        let mut large = p3.clone();
        large.resize(200_000, 0);
        let (converted, none) = in_its_colors(red(), Some(large));
        assert_eq!(none, None);
        // The same red needs more of it where red reaches less far.
        assert!(converted.as_bytes()[0] > 210, "{:?}", converted.as_bytes());

        let gray = DynamicImage::ImageLuma8(GrayImage::new(1, 1));
        assert_eq!(in_its_colors(gray, Some(p3)).1, None);
        assert_eq!(in_its_colors(red(), Some(vec![7; 99])).1, None);
    }
}
