//! What only Windows can do for the helper. It ends it when the app goes, however it goes: a crash must
//! not leave it at work, with a family's movie held open. And it knows how long the helper has worked.
//! All of this crate's unsafe code is here.
#![allow(unsafe_code)]

use std::os::windows::io::AsRawHandle;
use std::process::Child;
use std::sync::OnceLock;
use std::time::Duration;

use windows_sys::Win32::Foundation::FILETIME;
use windows_sys::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JobObjectExtendedLimitInformation,
    SetInformationJobObject,
};
use windows_sys::Win32::System::Threading::{
    GetProcessTimes, GetSystemTimes, HIGH_PRIORITY_CLASS, SetPriorityClass,
};

/// A job that ends everything in it when the last hold on it is let go, which is when we end.
struct Job(usize);

fn job() -> &'static Job {
    static JOB: OnceLock<Job> = OnceLock::new();
    JOB.get_or_init(|| {
        // SAFETY: the struct is plain numbers, for which zero is a value, and Windows is told its size.
        unsafe {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            let mut how: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            how.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            let size = size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>();
            SetInformationJobObject(
                job,
                JobObjectExtendedLimitInformation,
                (&raw const how).cast(),
                u32::try_from(size).unwrap_or_default(),
            );
            Job(job as usize)
        }
    })
}

/// How long the PC has worked on it, on all its cores together.
pub(crate) fn worked(child: &Child) -> Duration {
    let mut times = [FILETIME::default(); 4];
    let [begun, ended, for_windows, itself] = &mut times;
    // SAFETY: the child is open for as long as it is borrowed, and the four are there to be filled in.
    // Should Windows refuse, they stay zero.
    unsafe {
        GetProcessTimes(child.as_raw_handle(), begun, ended, for_windows, itself);
    }
    long(times[2]).saturating_add(long(times[3]))
}

/// How long the PC's cores have had nothing to do since it was started, all of them together.
pub(crate) fn idle() -> Duration {
    let mut idle = FILETIME::default();
    // SAFETY: it is there to be filled in, and the others needn't be. Should Windows refuse, it stays zero.
    unsafe {
        GetSystemTimes(&raw mut idle, std::ptr::null_mut(), std::ptr::null_mut());
    }
    long(idle)
}

/// Windows counts tenths of a microsecond.
fn long(t: FILETIME) -> Duration {
    let all = (u64::from(t.dwHighDateTime) << 32) | u64::from(t.dwLowDateTime);
    Duration::from_nanos(all.saturating_mul(100))
}

/// Ends it. It has to have a turn for that too: behind everything else on a full PC it took up to 20 seconds to go.
pub(crate) fn end(child: &mut Child) {
    // SAFETY: the child is open for as long as it is borrowed. Should Windows refuse, it goes when it can.
    unsafe {
        SetPriorityClass(child.as_raw_handle(), HIGH_PRIORITY_CLASS);
    }
    let _ = child.kill();
}

#[cfg(test)]
pub(crate) fn priority(child: &Child) -> u32 {
    // SAFETY: the child is open for as long as it is borrowed.
    unsafe { windows_sys::Win32::System::Threading::GetPriorityClass(child.as_raw_handle()) }
}

pub(crate) fn end_with_us(child: &Child) {
    // SAFETY: both are open: the job for as long as we run, the child for as long as it is borrowed.
    // Should Windows refuse, the child is still ended by whoever waits for it.
    unsafe {
        AssignProcessToJobObject(job().0 as _, child.as_raw_handle());
    }
}
