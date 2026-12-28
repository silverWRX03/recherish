"""Makes beat-this-small0.f16 from the file its makers publish (README.md here says where it comes from).

Such a file can hold program code, so it isn't opened the usual way: only the numbers are read out of it, and everything
else in it is passed over. Needs Python and numpy, nothing more:

    python make.py small0.ckpt beat-this-small0.f16
"""

import collections
import hashlib
import io
import pickle
import sys
import zipfile

import numpy as np

SHA256 = "6074be2c4d490c5f6101fcc374a1ec72ae93456e23bb6019783b849f5dc7d47b"


class Nothing:
    """Stands in for whatever else the file names."""

    def __init__(self, *_, **__):
        pass

    def __setstate__(self, _):
        pass


def tensor(storage, offset, size, stride, *_):
    steps = [s * storage.itemsize for s in stride]
    return np.array(np.lib.stride_tricks.as_strided(storage[offset:], size, steps))


def read(path):
    file = zipfile.ZipFile(path)
    root = file.namelist()[0].split("/")[0]

    class Reader(pickle.Unpickler):
        def find_class(self, module, name):
            known = {
                ("collections", "OrderedDict"): collections.OrderedDict,
                ("torch._utils", "_rebuild_tensor_v2"): tensor,
                ("torch", "FloatStorage"): np.float32,
                ("torch", "LongStorage"): np.int64,
            }
            return known.get((module, name), Nothing)

        def persistent_load(self, which):
            return np.frombuffer(file.read(f"{root}/data/{which[2]}"), which[1])

    held = Reader(io.BytesIO(file.read(f"{root}/data.pkl"))).load()
    return {k.replace("_orig_mod.", "").removeprefix("model."): v for k, v in held["state_dict"].items()}


def norm(name):
    return [f"{name}.{part}" for part in ("weight", "bias", "running_mean", "running_var")]


def attention(name):
    parts = ("norm.gamma", "to_qkv.weight", "to_gates.weight", "to_gates.bias", "to_out.0.weight")
    return [f"{name}.{part}" for part in parts]


def forward(name):
    return [f"{name}.net.{part}" for part in ("0.gamma", "1.weight", "1.bias", "4.weight", "4.bias")]


def order():
    """In this order `src/net.rs` reads them."""
    stem = "frontend.stem"
    names = [*norm(f"{stem}.bn1d"), f"{stem}.conv2d.weight", *norm(f"{stem}.bn2d")]
    for i in range(3):
        block = f"frontend.blocks.{i}"
        for way in "FT":
            names += attention(f"{block}.partial.attn{way}") + forward(f"{block}.partial.ff{way}")
        names += [f"{block}.conv2d.weight", *norm(f"{block}.norm")]
    names += ["frontend.linear.weight", "frontend.linear.bias"]
    for i in range(6):
        layer = f"transformer_blocks.layers.{i}"
        names += attention(f"{layer}.0") + forward(f"{layer}.1")
    head = "task_heads.beat_downbeat_lin"
    return [*names, "transformer_blocks.norm.gamma", f"{head}.weight", f"{head}.bias"]


if __name__ == "__main__":
    source, target = sys.argv[1:]
    with open(source, "rb") as f:
        assert hashlib.sha256(f.read()).hexdigest() == SHA256, "not the file it was made from"
    numbers = read(source)
    names = order()
    left = {k for k in numbers if k not in names and not k.endswith(("rotary_embed.freqs", "num_batches_tracked"))}
    assert not left, left
    # Half the size, and the beats are the same.
    with open(target, "wb") as f:
        for name in names:
            f.write(numbers[name].astype("<f2").tobytes())
