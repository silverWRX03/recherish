//! A PC left alone goes to sleep, or gets locked. While a TV video is being made it is kept awake, and if it
//! rests anyway, the making waits and goes on.

use std::marker::PhantomData;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::time::{Duration, Instant};

use windows_sys::Win32::System::Power::{
    ES_CONTINUOUS, ES_SYSTEM_REQUIRED, EXECUTION_STATE, GetPwrCapabilities,
    SYSTEM_POWER_CAPABILITIES, SetThreadExecutionState,
};
use windows_sys::Win32::System::RemoteDesktop::{
    WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION, WTS_SESSIONSTATE_LOCK, WTSFreeMemory,
    WTSINFOEXW, WTSQuerySessionInformationW, WTSSessionInfoEx,
};
use windows_sys::Win32::System::WindowsProgramming::QueryUnbiasedInterruptTime;

use crate::boxes_on_pc::{Answer, Why};

// ---- Kept awake -------------------------------------------------------------------------------------

/// The PC doesn't go to sleep by itself for as long as this is kept. Its screen may go dark. Windows
/// remembers who asked by thread, so it stays on the thread it was begun on.
pub struct Awake(PhantomData<*const ()>);

impl Awake {
    pub fn begin() -> Self {
        ask(ES_CONTINUOUS | ES_SYSTEM_REQUIRED);
        Self(PhantomData)
    }
}

impl Drop for Awake {
    fn drop(&mut self) {
        ask(ES_CONTINUOUS);
    }
}

/// Gives what this thread had asked for before.
fn ask(what: EXECUTION_STATE) -> EXECUTION_STATE {
    // SAFETY: it only takes flags.
    unsafe { SetThreadExecutionState(what) }
}

/// Whether this is a laptop, and certainly one. Closed, or on its battery, it goes to sleep whoever asked it not to:
/// Windows heeds that on a battery for only five minutes more.
#[tauri::command(async)]
pub fn on_laptop() -> bool {
    let mut has = SYSTEM_POWER_CAPABILITIES::default();
    // SAFETY: `has` is there to be written to.
    let told = unsafe { GetPwrCapabilities(&raw mut has) };
    told != 0 && is_laptop(&has)
}

/// A battery alone may be one that only bridges a power cut, beside an ordinary PC.
fn is_laptop(has: &SYSTEM_POWER_CAPABILITIES) -> bool {
    has.LidPresent != 0 && has.SystemBatteriesPresent != 0 && has.BatteriesAreShortTerm == 0
}

// ---- Asleep -----------------------------------------------------------------------------------------

/// A clock that stands still while the PC sleeps.
pub fn awake_time() -> Duration {
    let mut tenths = 0;
    // SAFETY: `tenths` is there to be written to.
    unsafe { QueryUnbiasedInterruptTime(&raw mut tenths) };
    // Windows counts tenths of a microsecond.
    Duration::from_nanos(tenths.saturating_mul(100))
}

/// Both clocks run a little apart. This much, and the PC has slept.
const SLEPT: Duration = Duration::from_secs(2);

/// A test has said that the PC slept.
static PRETENDED: AtomicBool = AtomicBool::new(false);

/// Notices that the PC has slept: an ordinary clock goes on meanwhile.
pub struct Sleeps {
    real: Instant,
    awake: Duration,
}

impl Sleeps {
    pub fn new() -> Self {
        Self {
            real: Instant::now(),
            awake: awake_time(),
        }
    }

    /// Whether it has slept since this was last asked.
    pub fn slept(&mut self) -> bool {
        let before = std::mem::replace(self, Self::new());
        let awake = self.awake.saturating_sub(before.awake);
        PRETENDED.swap(false, Relaxed) || has_slept(self.real - before.real, awake)
    }
}

/// Whether the PC slept while so much time went by, and it was awake for so much of it.
fn has_slept(real: Duration, awake: Duration) -> bool {
    real.saturating_sub(awake) > SLEPT
}

/// The desktop tests' way of putting the PC to sleep, which they never do.
#[tauri::command(async)]
pub fn pretend_to_sleep() -> Answer<()> {
    if !crate::window::testing() {
        return Err(Why::asked_wrong("only for tests"));
    }
    PRETENDED.store(true, Relaxed);
    Ok(())
}

// ---- Locked -----------------------------------------------------------------------------------------

/// Whether the PC is locked now. If Windows can't say, it isn't.
pub fn locked() -> bool {
    let mut about = std::ptr::null_mut();
    let mut bytes = 0;
    // SAFETY: both are there to be written to. What Windows hands over is read only when it is as large as
    // it should be, and given back once.
    unsafe {
        let told = WTSQuerySessionInformationW(
            WTS_CURRENT_SERVER_HANDLE,
            WTS_CURRENT_SESSION,
            WTSSessionInfoEx,
            &raw mut about,
            &raw mut bytes,
        );
        if told == 0 || about.is_null() {
            return false;
        }
        let whole = bytes as usize >= size_of::<WTSINFOEXW>();
        let info = whole.then(|| about.cast::<WTSINFOEXW>().read_unaligned());
        WTSFreeMemory(about.cast());
        // "Locked" is a zero, so an answer that wasn't filled in would say it too.
        info.is_some_and(|i| {
            i.Level == 1
                && u32::try_from(i.Data.WTSInfoExLevel1.SessionFlags) == Ok(WTS_SESSIONSTATE_LOCK)
        })
    }
}

/// So often Windows is asked whether the PC is locked.
const ASK_EVERY: Duration = Duration::from_secs(1);

/// How long nothing has come, leaving out while the PC slept or was locked.
pub struct Patience(Waiting);

impl Patience {
    pub fn new() -> Self {
        Self(Waiting::from(awake_time()))
    }

    /// Asked many times a second. How long it has been waited so far.
    pub fn waited(&mut self) -> Duration {
        self.0.until(awake_time(), locked)
    }
}

struct Waiting {
    waited: Duration,
    seen: Duration,
    asked: Duration,
    locked: bool,
}

impl Waiting {
    fn from(now: Duration) -> Self {
        Self {
            waited: Duration::ZERO,
            seen: now,
            asked: now,
            locked: false,
        }
    }

    fn until(&mut self, now: Duration, locked: impl FnOnce() -> bool) -> Duration {
        if now.saturating_sub(self.asked) >= ASK_EVERY {
            self.asked = now;
            self.locked = locked();
        }
        if !self.locked {
            self.waited += now.saturating_sub(self.seen);
        }
        self.seen = now;
        self.waited
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_lid_and_a_battery_of_its_own_make_a_laptop() {
        let has = |lid, battery, bridges| {
            is_laptop(&SYSTEM_POWER_CAPABILITIES {
                LidPresent: lid,
                SystemBatteriesPresent: battery,
                BatteriesAreShortTerm: bridges,
                ..Default::default()
            })
        };
        assert!(has(1, 1, 0));
        // An ordinary PC, one with a battery for power cuts, and one that is only wrong about a lid.
        assert!(!has(0, 0, 0) && !has(0, 1, 1) && !has(1, 1, 1) && !has(1, 0, 0));
        // Windows can be asked on every PC.
        on_laptop();
    }

    const fn secs(n: u64) -> Duration {
        Duration::from_secs(n)
    }

    #[test]
    fn it_is_kept_awake_for_as_long_as_that_is_kept() {
        let now = || ask(ES_CONTINUOUS) & ES_SYSTEM_REQUIRED != 0;
        assert!(!now());
        let awake = Awake::begin();
        // Asking what was asked for takes it back, so it is asked for again.
        assert!(now());
        ask(ES_CONTINUOUS | ES_SYSTEM_REQUIRED);
        drop(awake);
        assert!(!now());
    }

    #[test]
    fn a_night_is_noticed_and_a_moment_isnt() {
        assert!(has_slept(secs(8 * 3600), secs(3)));
        assert!(!has_slept(secs(8 * 3600), secs(8 * 3600)));
        assert!(!has_slept(Duration::from_millis(1100), secs(1)));
        // The clocks are read one after the other.
        assert!(!has_slept(secs(1), Duration::from_millis(1016)));
    }

    #[test]
    fn an_awake_pc_has_not_slept() {
        let mut sleeps = Sleeps::new();
        let before = awake_time();
        std::thread::sleep(Duration::from_millis(100));
        assert!(awake_time() - before >= Duration::from_millis(50));
        assert!(!sleeps.slept());
        PRETENDED.store(true, Relaxed);
        assert!(sleeps.slept());
        assert!(!sleeps.slept());
    }

    #[test]
    fn while_it_is_locked_no_time_goes_by() {
        let mut waiting = Waiting::from(secs(100));
        for t in 101..=130 {
            waiting.until(secs(t), || false);
        }
        assert_eq!(waiting.waited, secs(30));
        // An hour locked, and one long look away in the middle of it.
        for t in [131, 132, 900, 3730] {
            assert_eq!(waiting.until(secs(t), || true), secs(30));
        }
        assert_eq!(waiting.until(secs(3731), || false), secs(31));
    }

    #[test]
    fn windows_is_not_asked_every_time() {
        let mut waiting = Waiting::from(secs(5));
        let mut asked = 0;
        for tenth in 1..=50 {
            waiting.until(secs(5) + Duration::from_millis(100) * tenth, || {
                asked += 1;
                false
            });
        }
        assert_eq!(asked, 5);
        // Whatever this PC says just now.
        let _ = locked();
    }
}
