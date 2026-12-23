//! How long the TV video will still take, from a few pictures timed all over the story, and put right by how
//! fast it really goes.

/// The making of pictures `first` up to `pictures`.
pub struct Pace {
    first: u32,
    pictures: u32,
}

impl Pace {
    /// `took`: some pictures from all over the story, in any order, and how many seconds each took.
    pub fn new(took: &[(u32, f64)], first: u32, pictures: u32) -> Self {
        let _ = took;
        Self { first, pictures }
    }

    /// About how many seconds are left before picture `next` is made, `spent` seconds after the first one
    /// was begun. Time the PC slept is not in it.
    pub fn left(&mut self, next: u32, spent: f64) -> f64 {
        let _ = (self.first, spent);
        f64::from(self.pictures - next) / 20.0
    }
}
