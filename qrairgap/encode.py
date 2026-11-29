"""File -> QR-code video."""
import hashlib
import os
from typing import Optional

import cv2
import numpy as np
import segno

from . import protocol


def _render(record: str, error: str, size: int, version: Optional[int]) -> np.ndarray:
    qr = segno.make(record, error=error, version=version, mode="byte", micro=False, boost_error=False)
    border = 4
    matrix = np.array(qr.matrix, dtype=np.uint8)
    modules = matrix.shape[0] + 2 * border
    scale = max(1, size // modules)
    img = np.full((modules, modules), 255, np.uint8)
    img[border:-border, border:-border] = np.where(matrix > 0, 0, 255)
    img = np.kron(img, np.ones((scale, scale), np.uint8))
    canvas = np.full((size, size), 255, np.uint8)
    off = (size - img.shape[0]) // 2
    canvas[off:off + img.shape[0], off:off + img.shape[1]] = img
    return canvas


def encode_file(path: str, out: str, chunk_size: int = protocol.DEFAULT_CHUNK_SIZE,
                rate: float = 10.0, fps: int = 30, size: int = 1080, error: str = "M",
                loops: int = 2, progress=print) -> dict:
    """Write a video that shows every chunk of ``path`` as a QR code, ``loops`` times."""
    with open(path, "rb") as f:
        data = f.read()
    chunks = protocol.split(data, chunk_size)
    total = len(chunks)
    records = [protocol.make_record(i + 1, total, c) for i, c in enumerate(chunks)]
    # Use one QR version for the whole video so the picture never changes size.
    version = max(segno.make(r, error=error, mode="byte", micro=False, boost_error=False).version
                  for r in (records[0], records[-1], max(records, key=len)))
    hold = max(1, round(fps / rate))

    writer = cv2.VideoWriter(out, cv2.VideoWriter_fourcc(*"mp4v"), fps, (size, size), False)
    if not writer.isOpened():
        raise RuntimeError(f"cannot open video writer for {out}")
    try:
        for loop in range(loops):
            for i, record in enumerate(records):
                frame = _render(record, error, size, version)
                for _ in range(hold):
                    writer.write(frame)
                if (i + 1) % 200 == 0 or i + 1 == total:
                    progress(f"pass {loop + 1}/{loops}  chunk {i + 1}/{total}")
    finally:
        writer.release()

    digest = hashlib.sha256(data).hexdigest()
    return {
        "chunks": total, "bytes": len(data), "sha256": digest, "qr_version": version,
        "seconds": loops * total * hold / fps, "video": os.path.abspath(out),
    }
