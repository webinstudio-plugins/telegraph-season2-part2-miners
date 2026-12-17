#!/usr/bin/env python3
"""Exact Python port of Telegraph's official Go Stage-1 LoRA-v2 validator
(pkg/wasm/runtime/lora_adapter.go + adaptermeta.go + pkg/adapterbuild/lora.go)
plus verified Ethereum Keccak-256 (NOT NIST SHA3-256) and SHA-256 hashing.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import struct
import sys
from pathlib import Path

# ---------------------------------------------------------------------------
# Pure-Python Keccak-256 (Ethereum / original Keccak padding 0x01, NOT 0x06)
# ---------------------------------------------------------------------------
_RC = [
    0x0000000000000001, 0x0000000000008082, 0x800000000000808A, 0x8000000080008000,
    0x000000000000808B, 0x0000000080000001, 0x8000000080008081, 0x8000000000008009,
    0x000000000000008A, 0x0000000000000088, 0x0000000080008009, 0x000000008000000A,
    0x000000008000808B, 0x800000000000008B, 0x8000000000008089, 0x8000000000008003,
    0x8000000000008002, 0x8000000000000080, 0x000000000000800A, 0x800000008000000A,
    0x8000000080008081, 0x8000000000008080, 0x0000000080000001, 0x8000000080008008,
]
_ROT = [
    [0, 36, 3, 41, 18],
    [1, 44, 10, 45, 2],
    [62, 6, 43, 15, 61],
    [28, 55, 25, 21, 56],
    [27, 20, 39, 8, 14],
]
_MASK64 = (1 << 64) - 1


def _rol64(x: int, n: int) -> int:
    return ((x << n) | (x >> (64 - n))) & _MASK64


def _keccak_f1600(s: list[int]) -> None:
    for rc in _RC:
        # Theta
        c = [s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20] for x in range(5)]
        d = [c[(x - 1) % 5] ^ _rol64(c[(x + 1) % 5], 1) for x in range(5)]
        for x in range(5):
            dx = d[x]
            for y in range(0, 25, 5):
                s[x + y] ^= dx
        # Rho and Pi
        b = [0] * 25
        for x in range(5):
            for y in range(5):
                b[y + 5 * ((2 * x + 3 * y) % 5)] = _rol64(s[x + 5 * y], _ROT[x][y])
        # Chi
        for y in range(0, 25, 5):
            b0, b1, b2, b3, b4 = b[y], b[y + 1], b[y + 2], b[y + 3], b[y + 4]
            s[y] = b0 ^ ((~b1 & _MASK64) & b2)
            s[y + 1] = b1 ^ ((~b2 & _MASK64) & b3)
            s[y + 2] = b2 ^ ((~b3 & _MASK64) & b4)
            s[y + 3] = b3 ^ ((~b4 & _MASK64) & b0)
            s[y + 4] = b4 ^ ((~b0 & _MASK64) & b1)
        # Iota
        s[0] ^= rc


def keccak256(data: bytes) -> bytes:
    """Ethereum Keccak-256 (rate=136 bytes, capacity=64 bytes, pad byte 0x01)."""
    rate = 136
    state = [0] * 25
    # Pad: 0x01 ... 0x80
    rem = len(data) % rate
    pad_len = rate - rem
    if pad_len == 1:
        padded = data + b"\x81"
    else:
        padded = data + b"\x01" + (b"\x00" * (pad_len - 2)) + b"\x80"

    mv = memoryview(padded)
    unpack17 = struct.Struct("<17Q").unpack_from
    for off in range(0, len(padded), rate):
        lanes = unpack17(mv, off)
        for i in range(17):
            state[i] ^= lanes[i]
        _keccak_f1600(state)
    return struct.pack("<4Q", state[0], state[1], state[2], state[3])


def _self_test_keccak() -> None:
    assert keccak256(b"").hex() == "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470"
    assert keccak256(b"abc").hex() == "4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45"
    assert keccak256(b"testing").hex() == "5f16f4c7f149ac4f9510d9cf8cf384038ad348b3bcdc01915f95de12df9d1b02"


_self_test_keccak()

# ---------------------------------------------------------------------------
# Stage-1 LoRA-v2 Validator (exact port of lora_adapter.go)
# ---------------------------------------------------------------------------
ALLOWED_TARGETS = {"attn.query": (1024, 1024), "attn.key": (1024, 1024),
                   "attn.value": (1024, 1024), "attn.out": (1024, 1024)}
NUM_LAYERS = 24
HIDDEN_SIZE = 1024
HEAD_CLASSES = 2
R_MAX = 16
MAX_TOKENS = 512
MAX_BYTES = 64 << 20
KNOWN_META_KEYS = {
    "format_version", "abi", "class", "intent", "foundation_hash", "foundation_version",
    "tokenizer_hash", "rank", "alpha", "target_modules", "max_tokens", "training",
}


def is_child(family: str, intent: str) -> bool:
    return intent == family or intent.startswith(family + "_")


def validate_package(pkg_path: Path, manifest_path: Path, expected_intent: str, expected_class: str) -> dict:
    man_raw = manifest_path.read_bytes()
    man = json.loads(man_raw)
    want_fnd_hash = hashlib.sha256(man_raw).hexdigest()
    want_tok_hash = man["tokenizer_sha256"]

    raw = pkg_path.read_bytes()
    if len(raw) > MAX_BYTES:
        raise ValueError(f"too_large: {len(raw)} > {MAX_BYTES}")
    if len(raw) < 9:
        raise ValueError("bad_container: shorter than header")
    hl = struct.unpack_from("<Q", raw, 0)[0]
    if hl == 0 or hl > (1 << 20):
        raise ValueError(f"bad_container: invalid header length {hl}")
    if len(raw) < 8 + hl:
        raise ValueError("truncated: header past EOF")
    hdr_bytes = raw[8:8 + hl]
    if hdr_bytes[0:1] != b"{":
        raise ValueError("bad_container: header does not start with '{'")
    entries = json.loads(hdr_bytes.decode("utf-8"))
    if "__metadata__" not in entries or not isinstance(entries["__metadata__"], dict):
        raise ValueError("missing_metadata: no __metadata__")
    meta = entries["__metadata__"]
    for k, v in meta.items():
        if not isinstance(v, str):
            raise ValueError(f"missing_metadata: __metadata__[{k!r}] is not string")

    required = ["format_version", "abi", "class", "intent", "foundation_hash", "foundation_version",
                "tokenizer_hash", "rank", "alpha", "target_modules", "max_tokens"]
    for k in required:
        if k not in meta:
            raise ValueError(f"missing_metadata: missing {k}")
    for k in meta:
        if k not in KNOWN_META_KEYS and not k.startswith("x-"):
            raise ValueError(f"bad_header: unknown metadata key {k!r}")

    fmt_ver = int(meta["format_version"])
    if fmt_ver != 2:
        raise ValueError(f"bad_version: {fmt_ver}")
    if meta["abi"] != "lora-v2":
        raise ValueError(f"bad_abi: {meta['abi']}")
    if meta["foundation_hash"].lower() != want_fnd_hash.lower():
        raise ValueError(f"foundation_mismatch: {meta['foundation_hash']} != {want_fnd_hash}")
    if meta["tokenizer_hash"].lower() != want_tok_hash.lower():
        raise ValueError(f"tokenizer_mismatch: {meta['tokenizer_hash']} != {want_tok_hash}")
    if meta["class"] not in ("judgment", "hybrid") or meta["class"] != expected_class:
        raise ValueError(f"class_mismatch: {meta['class']} != {expected_class}")
    if meta["intent"] != expected_intent:
        raise ValueError(f"bad_header: intent {meta['intent']} != {expected_intent}")
    rank = int(meta["rank"])
    if not (1 <= rank <= R_MAX):
        raise ValueError(f"rank_too_large: {rank}")
    alpha = float(meta["alpha"])
    if not (alpha > 0 and math.isfinite(alpha)):
        raise ValueError(f"bad_header: alpha {alpha}")
    targets = json.loads(meta["target_modules"])
    if not isinstance(targets, list) or not targets or len(targets) != len(set(targets)):
        raise ValueError(f"bad_target_module: {targets}")
    for t in targets:
        if t not in ALLOWED_TARGETS:
            raise ValueError(f"bad_target_module: {t}")
    max_tok = int(meta["max_tokens"])
    if not (1 <= max_tok <= MAX_TOKENS):
        raise ValueError(f"bad_max_tokens: {max_tok}")

    training_rec = None
    if "training" in meta:
        training_rec = json.loads(meta["training"])
        if training_rec.get("family") != expected_intent:
            raise ValueError(f"training_record: family {training_rec.get('family')} != {expected_intent}")
        children = training_rec.get("children", [])
        if not children:
            raise ValueError("training_record: empty children")
        seen_c = set()
        for c in children:
            ci = c.get("intent", "")
            if not ci or not is_child(expected_intent, ci) or ci in seen_c:
                raise ValueError(f"training_record: invalid or duplicate child {ci!r}")
            seen_c.add(ci)
            if c.get("pairs", -1) < 0:
                raise ValueError("training_record: negative pairs")
            if not (0.0 <= float(c.get("accuracy", -1)) <= 1.0):
                raise ValueError("training_record: accuracy out of [0,1]")
            if not (-1.0 <= float(c.get("spearman", 9)) <= 1.0):
                raise ValueError("training_record: spearman out of [-1,1]")

    # Expected shapes
    want_shapes = {}
    for l in range(NUM_LAYERS):
        for t in sorted(targets):
            d_in, d_out = ALLOWED_TARGETS[t]
            want_shapes[f"lora.{l}.{t}.A"] = [d_in, rank]
            want_shapes[f"lora.{l}.{t}.B"] = [rank, d_out]
    want_shapes["head.weight"] = [HIDDEN_SIZE, HEAD_CLASSES]
    want_shapes["head.bias"] = [HEAD_CLASSES]

    tensors = []
    for name, info in entries.items():
        if name == "__metadata__":
            continue
        tensors.append((info["data_offsets"][0], name, info))
    tensors.sort(key=lambda x: (x[0], x[1]))
    if len(tensors) != len(want_shapes):
        raise ValueError(f"bad_shape: {len(tensors)} tensors, want {len(want_shapes)}")

    data = raw[8 + hl:]
    off = 0
    seen_t = set()
    for start_off, name, info in tensors:
        if name not in want_shapes or name in seen_t:
            raise ValueError(f"bad_shape: unexpected/duplicate {name}")
        seen_t.add(name)
        if info["dtype"] != "F32":
            raise ValueError(f"bad_dtype: {name} is {info['dtype']}")
        if info["shape"] != want_shapes[name]:
            raise ValueError(f"bad_shape: {name} shape {info['shape']} != {want_shapes[name]}")
        n_bytes = 4
        for dim in info["shape"]:
            n_bytes *= dim
        end_off = info["data_offsets"][1]
        if end_off - start_off != n_bytes:
            raise ValueError(f"bad_offsets: {name} span {end_off - start_off} != {n_bytes}")
        if start_off != off:
            raise ValueError(f"bad_offsets: {name} offset {start_off} != {off}")
        if end_off > len(data):
            raise ValueError(f"truncated: {name} ends past data")
        off += n_bytes
    if off != len(data):
        raise ValueError(f"trailing_bytes: {len(data) - off} trailing bytes")

    # Finite check on every single float32 value
    import numpy as np
    arr = np.frombuffer(data, dtype="<f4")
    if not np.isfinite(arr).all():
        raise ValueError("non_finite: NaN or Inf found in tensor data")

    sha = hashlib.sha256(raw).hexdigest()
    kec = "0x" + keccak256(raw).hex()
    return {
        "stage1_valid": True,
        "intent": expected_intent,
        "class": expected_class,
        "abi": meta["abi"],
        "format_version": fmt_ver,
        "foundation_hash": meta["foundation_hash"],
        "foundation_version": meta["foundation_version"],
        "tokenizer_hash": meta["tokenizer_hash"],
        "rank": rank,
        "alpha": alpha,
        "target_modules": targets,
        "max_tokens": max_tok,
        "tensors": len(tensors),
        "delta_bytes": len(data),
        "file_bytes": len(raw),
        "sha256": sha,
        "keccak256": kec,
        "training": training_rec,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--package", required=True)
    ap.add_argument("--manifest", required=True)
    ap.add_argument("--intent", required=True)
    ap.add_argument("--class", dest="cls", required=True, choices=["judgment", "hybrid"])
    a = ap.parse_args()
    res = validate_package(Path(a.package), Path(a.manifest), a.intent, a.cls)
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
