"""Camera recording of a QR-code video -> original file."""
import hashlib
import multiprocessing as mp
from typing import Dict, Iterable, List, Optional, Tuple

import cv2
import zxingcpp

from . import protocol

MAGIC_TYPES = [
    (b"PK\x03\x04", "zip"), (b"\xfd7zXZ\x00", "xz"), (b"\x1f\x8b", "gz"),
    (b"7z\xbc\xaf\x27\x1c", "7z"), (b"BZh", "bz2"), (b"%PDF", "pdf"),
]


def sniff(data: bytes) -> Optional[str]:
    """Best-effort file type from magic bytes, so the output gets a sane extension."""
    for magic, name in MAGIC_TYPES:
        if data.startswith(magic):
            return name
    if len(data) > 262 and data[257:262] == b"ustar":
        return "tar"
    return None


def _read(img) -> List[Tuple[int, int, bytes]]:
    found = []
    for result in zxingcpp.read_barcodes(img, formats=zxingcpp.BarcodeFormat.QRCode):
        record = protocol.parse_record(result.text)
        if record:
            found.append(record)
    return found


def decode_frame(gray, clahe=None) -> List[Tuple[int, int, bytes]]:
    """Try the plain frame first, then a contrast-boosted copy with a white border.

    The second attempt rescues frames where the code touches the edge of the
    picture (no quiet zone) or the screen was dim.
    """
    found = _read(gray)
    if found:
        return found
    clahe = clahe or cv2.createCLAHE(2.0, (8, 8))
    pad = max(40, gray.shape[1] // 10)
    boosted = cv2.copyMakeBorder(clahe.apply(gray), pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=255)
    return _read(boosted)


def _work(args) -> Tuple[str, float, int, int, Optional[int], Dict[int, bytes]]:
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


def _duration(path: str) -> float:
    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        raise RuntimeError(f"cannot open {path}")
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frames = cap.get(cv2.CAP_PROP_FRAME_COUNT)
    cap.release()
    return frames / fps if frames > 0 else 0.0


def decode_videos(paths: Iterable[str], step: int = 2, segment: float = 30.0,
                  jobs: Optional[int] = None, progress=print) -> dict:
    """Decode one or more recordings and merge their chunks.

    Stops early as soon as every chunk has been collected.
    """
    tasks = []
    for path in paths:
        duration = _duration(path)
        start = 0.0
        while start < max(duration, 0.001):
            tasks.append((path, start, segment + 1.0, step))
            start += segment
    chunks: Dict[int, bytes] = {}
    total: Optional[int] = None
    jobs = jobs or max(1, (mp.cpu_count() or 2) - 1)
    with mp.Pool(min(jobs, len(tasks))) as pool:
        for done, (path, start, frames, misses, tot, got) in enumerate(pool.imap_unordered(_work, tasks), 1):
            if tot is not None:
                if total is not None and tot != total:
                    raise RuntimeError(f"recordings disagree on chunk count ({total} vs {tot}); "
                                       "are they from the same transfer?")
                total = tot
            for index, chunk in got.items():
                chunks.setdefault(index, chunk)
            progress(f"segment {done}/{len(tasks)}  frames {frames}  unreadable {misses}  "
                     f"chunks {len(chunks)}/{total if total else '?'}")
            if total and len(chunks) == total:
                pool.terminate()
                break
    missing = protocol.missing_ranges(chunks, total) if total else []
    result = {"total": total, "have": len(chunks), "missing": missing, "data": None, "sha256": None, "type": None}
    if total and not missing:
        data = b"".join(chunks[i] for i in range(1, total + 1))
        result.update(data=data, sha256=hashlib.sha256(data).hexdigest(), type=sniff(data))
    return result
