# The model that hears the beat

`beat-this-small0.f16` holds the numbers of **Beat This!**, its small model (2.1 million of them), by Francesco Foscarin,
Jan Schlüter and Gerhard Widmer, Institute of Computational Perception, JKU Linz (ISMIR 2024,
[the paper](https://arxiv.org/abs/2407.21658)).

| | |
|---|---|
| Where it comes from | `small0.ckpt`, from the address in the makers' own [program](https://github.com/CPJKU/beat_this) (`cloud.cp.jku.at`), 2026-12-28, 8,451,101 bytes |
| Its SHA-256 | `6074be2c4d490c5f6101fcc374a1ec72ae93456e23bb6019783b849f5dc7d47b` |
| License | MIT ([`LICENSE`](LICENSE)), the numbers too. Their README: "The code and the published model weights are released under the MIT license." |
| May it go into an app | Yes. The makers, asked just that ([issue 21](https://github.com/CPJKU/beat_this/issues/21), 2026-10-25): "you're free to use them commercially and also free to redistribute them." |
| What is not certain | It learned from recordings that are mostly under copyright. The makers know of nobody who ever objected to that for a program that only listens and makes no music, and say that they are no lawyers |

`make.py` turned it into this file: the same numbers at half the length, 4.2 MB instead of 8.5. It reads nothing but numbers out
of the original. No code of theirs is in Recherish: `src/net.rs` works the sum out by itself.

A copy of this model that was trained further on songs somebody owns is **not** used, and must not be: what it was trained on
isn't free to pass on.

How well it hears is in [`docs/measurements/beats.md`](../../../docs/measurements/beats.md).
