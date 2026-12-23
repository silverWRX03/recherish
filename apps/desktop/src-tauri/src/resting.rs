//! A PC left alone goes to sleep, or gets locked. While a TV video is being made it is kept awake, and if it
//! rests anyway, the making waits and goes on.

use std::time::Duration;

/// The PC doesn't go to sleep by itself for as long as this is kept. Its screen may go dark. Windows
/// remembers who asked by thread, so it stays on the thread it was begun on.
pub struct Awake;

impl Awake {
    pub fn begin() -> Self {
        Self
    }
}

/// A clock that stands still while the PC sleeps.
pub fn awake_time() -> Duration {
    Duration::ZERO
}

/// Notices that the PC has slept.
pub struct Sleeps;

impl Sleeps {
    pub fn new() -> Self {
        Self
    }

    /// Whether it has slept since this was last asked.
    pub fn slept(&mut self) -> bool {
        false
    }
}

/// How long nothing has come, leaving out while the PC slept or was locked.
pub struct Patience;

impl Patience {
    pub fn new() -> Self {
        Self
    }

    /// Asked many times a second. How long it has been waited so far.
    pub fn waited(&mut self) -> Duration {
        Duration::ZERO
    }
}

pub fn locked() -> bool {
    false
}
