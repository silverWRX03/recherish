//! Drives that somebody takes out one day, and with them whatever lies there.

use std::fs::File;
use std::iter::once;
use std::mem::offset_of;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::fs::OpenOptionsExt;
use std::os::windows::io::AsRawHandle;
use std::path::{Component, Path, Prefix};
use std::ptr::null_mut;

use windows_sys::Win32::Storage::FileSystem::{
    BusType1394, BusTypeUsb, GetDriveTypeW, STORAGE_BUS_TYPE,
};
use windows_sys::Win32::System::IO::DeviceIoControl;
use windows_sys::Win32::System::Ioctl::{
    IOCTL_STORAGE_QUERY_PROPERTY, PropertyStandardQuery, STORAGE_DEVICE_DESCRIPTOR,
    STORAGE_PROPERTY_QUERY, StorageDeviceProperty,
};

/// What Windows calls a stick or a card, a drive that stays, and a disc.
const DRIVE_REMOVABLE: u32 = 2;
const DRIVE_FIXED: u32 = 3;
const DRIVE_CDROM: u32 = 5;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Loose {
    /// A stick, a card or a disc.
    Stick,
    /// A large one that hangs on a cable. Windows counts it among those that stay.
    Cable,
}

/// Whether what lies here goes with its drive one day.
pub fn loose(path: &Path) -> Option<Loose> {
    match kind_of(path) {
        DRIVE_REMOVABLE | DRIVE_CDROM => Some(Loose::Stick),
        DRIVE_FIXED if bus_of(path).is_some_and(is_a_cable) => Some(Loose::Cable),
        _ => None,
    }
}

/// Whether both are on the same drive: where one of them is, the other is too.
pub fn on_one_drive(one: &Path, other: &Path) -> bool {
    letter_of(one).is_some_and(|letter| letter_of(other) == Some(letter))
}

pub(crate) fn is_stick(path: &Path) -> bool {
    kind_of(path) == DRIVE_REMOVABLE
}

fn kind_of(path: &Path) -> u32 {
    let root = path.ancestors().last().unwrap_or(path);
    let wide: Vec<u16> = root.as_os_str().encode_wide().chain(once(0)).collect();
    // SAFETY: a path that ends in a zero, and it is only read.
    unsafe { GetDriveTypeW(wide.as_ptr()) }
}

fn letter_of(path: &Path) -> Option<char> {
    let Component::Prefix(drive) = path.components().next()? else {
        return None;
    };
    match drive.kind() {
        Prefix::Disk(letter) | Prefix::VerbatimDisk(letter) => {
            Some(char::from(letter).to_ascii_uppercase())
        }
        _ => None,
    }
}

fn is_a_cable(bus: STORAGE_BUS_TYPE) -> bool {
    [BusTypeUsb, BusType1394].contains(&bus)
}

/// How a drive is joined to the PC, as Windows knows it. Nothing on it is read for that, and if it sleeps it sleeps on.
fn bus_of(path: &Path) -> Option<STORAGE_BUS_TYPE> {
    let drive = format!(r"\\.\{}:", letter_of(path)?);
    let drive = File::options().access_mode(0).open(drive).ok()?;
    let asked = STORAGE_PROPERTY_QUERY {
        PropertyId: StorageDeviceProperty,
        QueryType: PropertyStandardQuery,
        AdditionalParameters: [0],
    };
    let mut told = STORAGE_DEVICE_DESCRIPTOR::default();
    let mut long = 0;
    #[allow(clippy::cast_possible_truncation)] // A few dozen bytes each.
    let long_as = |bytes: usize| bytes as u32;
    // SAFETY: both are as long as it is told, and here until it has answered. What it has no room for it leaves out.
    let done = unsafe {
        DeviceIoControl(
            drive.as_raw_handle(),
            IOCTL_STORAGE_QUERY_PROPERTY,
            (&raw const asked).cast(),
            long_as(size_of::<STORAGE_PROPERTY_QUERY>()),
            (&raw mut told).cast(),
            long_as(size_of::<STORAGE_DEVICE_DESCRIPTOR>()),
            &raw mut long,
            null_mut(),
        )
    };
    let is_told = long as usize >= offset_of!(STORAGE_DEVICE_DESCRIPTOR, RawPropertiesLength);
    (done != 0 && is_told).then_some(told.BusType)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_drive_says_how_it_is_joined_to_the_pc() {
        let here = Path::new(env!("CARGO_MANIFEST_DIR"));
        assert!(bus_of(here).is_some());
        let long = here.canonicalize().unwrap();
        assert!(long.to_str().unwrap().starts_with(r"\\?\"));
        assert_eq!(bus_of(&long), bus_of(here));
        // Somebody may well keep this on such a drive.
        let cable = bus_of(here).is_some_and(is_a_cable);
        assert_eq!(loose(here) == Some(Loose::Cable), cable);
        assert!(on_one_drive(here, &long));
    }

    #[test]
    fn what_has_no_drive_of_its_own_stays() {
        for path in [r"\\nas\photos\2009", r"\\?\UNC\nas\photos", r"photos\2009"] {
            assert_eq!(bus_of(Path::new(path)), None);
            assert!(!on_one_drive(Path::new(path), Path::new(path)));
        }
        assert!(on_one_drive(Path::new(r"e:\a"), Path::new(r"\\?\E:\b")));
        assert!(!on_one_drive(Path::new(r"D:\a"), Path::new(r"E:\a")));
    }
}
