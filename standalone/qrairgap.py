#!/usr/bin/env python3
"""qr-airgap-transfer — single-file edition.

One file, no package install. Turn a file into a QR-code video, or rebuild a
file from a camera recording of that video.

    python qrairgap.py encode  myfile.zip -o transfer.mp4
    python qrairgap.py decode  recording.mp4 -o myfile.zip --sha256 <hash>

Dependencies (install once with pip):
    pip install numpy opencv-python-headless segno zxing-cpp

Wire format per QR code:  QR1|<index>/<total>|<crc32 hex>|<base64 chunk>
Project: https://github.com/eust-w/qr-airgap-transfer  (MIT)

This is a plain file-transfer tool. Use it on machines and data you are
authorized to move — offline backups, your own lab machines, and the like.
"""
import argparse
import base64
import binascii
import hashlib
import multiprocessing as mp
import os
import sys
import zlib
from typing import Dict, List, Optional, Tuple

MAGIC = "QR1"
DEFAULT_CHUNK_SIZE = 1200
MAGIC_TYPES = [
    (b"PK\x03\x04", "zip"), (b"\xfd7zXZ\x00", "xz"), (b"\x1f\x8b", "gz"),
    (b"7z\xbc\xaf\x27\x1c", "7z"), (b"BZh", "bz2"), (b"%PDF", "pdf"),
]


# ───────────────────────────── protocol ─────────────────────────────
def split(data: bytes, chunk_size: int) -> List[bytes]:
    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive")
    if not data:
        raise ValueError("refusing to encode an empty file")
    return [data[i:i + chunk_size] for i in range(0, len(data), chunk_size)]


def make_record(index: int, total: int, chunk: bytes) -> str:
    width = len(str(total))
    crc = zlib.crc32(chunk) & 0xFFFFFFFF
    return f"{MAGIC}|{index:0{width}d}/{total}|{crc:08x}|{base64.b64encode(chunk).decode()}"


def parse_record(text: str) -> Optional[Tuple[int, int, bytes]]:
    parts = text.strip().split("|")
    if len(parts) != 4 or parts[0] != MAGIC or "/" not in parts[1]:
        return None
    try:
        index, total = (int(x) for x in parts[1].split("/"))
        crc = int(parts[2], 16)
        chunk = base64.b64decode(parts[3], validate=True)
    except (ValueError, binascii.Error):
        return None
    if not 1 <= index <= total or zlib.crc32(chunk) & 0xFFFFFFFF != crc:
        return None
    return index, total, chunk


def missing_ranges(have, total: int) -> List[Tuple[int, int]]:
    ranges, start = [], None
    for i in range(1, total + 2):
        absent = i <= total and i not in have
        if absent and start is None:
            start = i
        elif not absent and start is not None:
            ranges.append((start, i - 1))
            start = None
    return ranges


def sniff(data: bytes) -> Optional[str]:
    for magic, name in MAGIC_TYPES:
        if data.startswith(magic):
            return name
    if len(data) > 262 and data[257:262] == b"ustar":
        return "tar"
    return None


# ───────────────────────────── encode ─────────────────────────────
def encode_file(path, out, chunk_size=DEFAULT_CHUNK_SIZE, rate=10.0, fps=30,
                size=1080, error="M", loops=2, progress=print) -> dict:
    import cv2
    import numpy as np
    import segno

    with open(path, "rb") as f:
        data = f.read()
    chunks = split(data, chunk_size)
    total = len(chunks)
    records = [make_record(i + 1, total, c) for i, c in enumerate(chunks)]
    version = max(segno.make(r, error=error, mode="byte", micro=False, boost_error=False).version
                  for r in (records[0], records[-1], max(records, key=len)))
    hold = max(1, round(fps / rate))
    border = 4

    def render(record):
        qr = segno.make(record, error=error, version=version, mode="byte", micro=False, boost_error=False)
        m = np.array(qr.matrix, dtype=np.uint8)
        modules = m.shape[0] + 2 * border
        scale = max(1, size // modules)
        img = np.full((modules, modules), 255, np.uint8)
        img[border:-border, border:-border] = np.where(m > 0, 0, 255)
        img = np.kron(img, np.ones((scale, scale), np.uint8))
        canvas = np.full((size, size), 255, np.uint8)
        off = (size - img.shape[0]) // 2
        canvas[off:off + img.shape[0], off:off + img.shape[1]] = img
        return canvas

    writer = cv2.VideoWriter(out, cv2.VideoWriter_fourcc(*"mp4v"), fps, (size, size), False)
    if not writer.isOpened():
        raise RuntimeError(f"cannot open video writer for {out}")
    try:
        for loop in range(loops):
            for i, record in enumerate(records):
                frame = render(record)
                for _ in range(hold):
                    writer.write(frame)
                if (i + 1) % 200 == 0 or i + 1 == total:
                    progress(f"pass {loop + 1}/{loops}  chunk {i + 1}/{total}")
    finally:
        writer.release()
    return {"chunks": total, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
            "qr_version": version, "seconds": loops * total * hold / fps, "video": os.path.abspath(out)}


# ───────────────────────────── decode ─────────────────────────────
def _read(img):
    import zxingcpp
    found = []
    for r in zxingcpp.read_barcodes(img, formats=zxingcpp.BarcodeFormat.QRCode):
        rec = parse_record(r.text)
        if rec:
            found.append(rec)
    return found


def decode_frame(gray, clahe=None):
    import cv2
    found = _read(gray)
    if found:
        return found
    clahe = clahe or cv2.createCLAHE(2.0, (8, 8))
    pad = max(40, gray.shape[1] // 10)
    return _read(cv2.copyMakeBorder(clahe.apply(gray), pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=255))


def _work(args):
    import cv2
    path, start, duration, step = args
    cap = cv2.VideoCapture(path)
    cap.set(cv2.CAP_PROP_POS_MSEC, start * 1000.0)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    limit = int(duration * fps) + 1
    clahe = cv2.createCLAHE(2.0, (8, 8))
    got: Dict[int, bytes] = {}
    total, frames, misses, n = None, 0, 0, 0
    while n < limit:
        ok, frame = cap.read()
        if not ok:
            break
        n += 1
        if n % step:
            continue
        frames += 1
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY) if frame.ndim == 3 else frame
        found = decode_frame(gray, clahe)
        if not found:
            misses += 1
        for index, tot, chunk in found:
            total = tot
            got.setdefault(index, chunk)
    cap.release()
    return path, start, frames, misses, total, got


def _duration(path):
    import cv2
    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        raise RuntimeError(f"cannot open {path}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frames = cap.get(cv2.CAP_PROP_FRAME_COUNT)
    cap.release()
    return frames / fps if frames > 0 else 0.0


def decode_videos(paths, step=2, segment=30.0, jobs=None, progress=print) -> dict:
    tasks = []
    for path in paths:
        duration = _duration(path)
        start = 0.0
        while start < max(duration, 0.001):
            tasks.append((path, start, segment + 1.0, step))
            start += segment
    chunks: Dict[int, bytes] = {}
    total = None
    jobs = jobs or max(1, (mp.cpu_count() or 2) - 1)
    with mp.Pool(min(jobs, len(tasks))) as pool:
        for done, (path, start, frames, misses, tot, got) in enumerate(pool.imap_unordered(_work, tasks), 1):
            if tot is not None:
                if total is not None and tot != total:
                    raise RuntimeError(f"recordings disagree on chunk count ({total} vs {tot})")
                total = tot
            for index, chunk in got.items():
                chunks.setdefault(index, chunk)
            progress(f"segment {done}/{len(tasks)}  frames {frames}  unreadable {misses}  "
                     f"chunks {len(chunks)}/{total if total else '?'}")
            if total and len(chunks) == total:
                pool.terminate()
                break
    missing = missing_ranges(chunks, total) if total else []
    result = {"total": total, "have": len(chunks), "missing": missing, "data": None, "sha256": None, "type": None}
    if total and not missing:
        data = b"".join(chunks[i] for i in range(1, total + 1))
        result.update(data=data, sha256=hashlib.sha256(data).hexdigest(), type=sniff(data))
    return result


# ───────────────────────────── CLI ─────────────────────────────
def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="qrairgap.py", description="Move a file across an air gap with QR-code video.")
    sub = ap.add_subparsers(dest="command", required=True)
    e = sub.add_parser("encode", help="file -> QR-code video")
    e.add_argument("file")
    e.add_argument("-o", "--output", default="transfer.mp4")
    e.add_argument("--chunk-size", type=int, default=DEFAULT_CHUNK_SIZE)
    e.add_argument("--rate", type=float, default=10.0)
    e.add_argument("--fps", type=int, default=30)
    e.add_argument("--size", type=int, default=1080)
    e.add_argument("--error", choices="LMQH", default="M")
    e.add_argument("--loops", type=int, default=2)
    d = sub.add_parser("decode", help="camera recording -> file")
    d.add_argument("videos", nargs="+")
    d.add_argument("-o", "--output")
    d.add_argument("--sha256")
    d.add_argument("--step", type=int, default=2)
    d.add_argument("--segment", type=float, default=30.0)
    d.add_argument("-j", "--jobs", type=int)
    a = ap.parse_args(argv)

    if a.command == "encode":
        info = encode_file(a.file, a.output, chunk_size=a.chunk_size, rate=a.rate, fps=a.fps,
                           size=a.size, error=a.error, loops=a.loops)
        print(f"wrote {info['video']}")
        print(f"  {info['bytes']} bytes -> {info['chunks']} chunks, QR version {info['qr_version']}, "
              f"{info['seconds']:.0f} s of video ({a.loops} passes)")
        print(f"  sha256 {info['sha256']}")
        print("Play it full screen, film the screen with a camera, then run `decode`.")
        return 0

    result = decode_videos(a.videos, step=a.step, segment=a.segment, jobs=a.jobs)
    if not result["total"]:
        print("No valid chunk found. Is the whole QR code (all corners) in frame and in focus?", file=sys.stderr)
        return 1
    if result["missing"]:
        count = result["total"] - result["have"]
        spans = ", ".join(str(x) if x == y else f"{x}-{y}" for x, y in result["missing"])
        print(f"Incomplete: {result['have']}/{result['total']} chunks, {count} missing: {spans}", file=sys.stderr)
        print("Film another pass and decode every recording together:", file=sys.stderr)
        print("  python qrairgap.py decode pass1.mp4 pass2.mp4 -o out.bin", file=sys.stderr)
        return 2
    out = a.output or (f"recovered.{result['type']}" if result["type"] else "recovered.bin")
    with open(out, "wb") as f:
        f.write(result["data"])
    print(f"wrote {out}  ({len(result['data'])} bytes, {result['total']} chunks)")
    print(f"sha256 {result['sha256']}")
    if a.sha256:
        ok = result["sha256"] == a.sha256.strip().lower()
        print("SHA-256 MATCH" if ok else "SHA-256 MISMATCH", file=sys.stderr if not ok else sys.stdout)
        return 0 if ok else 3
    return 0


if __name__ == "__main__":
    sys.exit(main())
