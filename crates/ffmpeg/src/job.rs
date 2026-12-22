//! Windows ends the helper when the app goes, however it goes: a crash must not leave it at work, with
//! a family's movie held open. All of this crate's unsafe code is here.
#![allow(unsafe_code)]

use std::os::windows::io::AsRawHandle;
use std::process::Child;
use std::sync::OnceLock;

use windows_sys::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JobObjectExtendedLimitInformation,
    SetInformationJobObject,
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

pub(crate) fn end_with_us(child: &Child) {
    // SAFETY: both are open: the job for as long as we run, the child for as long as it is borrowed.
    // Should Windows refuse, the child is still ended by whoever waits for it.
    unsafe {
        AssignProcessToJobObject(job().0 as _, child.as_raw_handle());
    }
}
