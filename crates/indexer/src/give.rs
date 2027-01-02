//! Photos on their way into a keepsake, for someone else's PC.

use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::Path;

use crate::add::{Helper, MEMORY};
use crate::bare::bare_jpeg;
use crate::gate::Gate;
use crate::not_opened::Why;
use crate::pictures::{GIVEN_EDGE, open, read_file};

/// Presses photos to give away. Several may be asked for at once: big ones wait until there is memory.
pub struct Giving {
    gate: Gate,
}

impl Default for Giving {
    fn default() -> Self {
        Self {
            gate: Gate::new(MEMORY),
        }
    }
}

impl Giving {
    /// A photo as a JPEG that says nothing but what is in the picture, whatever kind it was. One that is
    /// a JPEG already and small enough isn't pressed again: that could only make it worse.
    pub fn photo(&self, file: &Path, helper: &dyn Helper) -> Result<Vec<u8>, Why> {
        let pressed = AssertUnwindSafe(|| {
            let open = open(file, &self.gate, helper)?;
            let (width, height) = open.size();
            if width.max(height) <= GIVEN_EDGE {
                let bytes = read_file(file, u64::MAX).ok().flatten();
                if let Some(bare) = bare_jpeg(&bytes.ok_or(Why::Unreadable)?) {
                    return Ok(bare);
                }
            }
            open.given()
        });
        // A damaged photo can make a decoder panic. That costs only that photo.
        catch_unwind(pressed).unwrap_or(Err(Why::Damaged))
    }
}
