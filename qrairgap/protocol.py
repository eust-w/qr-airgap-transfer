"""Wire format shared by the encoder and the decoder.

Every QR code carries one text record:

    QR1|<index>/<total>|<crc32 hex>|<base64 chunk>

* ``index`` is 1-based, zero-padded to the width of ``total``.
* ``crc32`` covers the raw (pre-base64) chunk bytes, 8 lowercase hex digits.
* Chunks concatenated in index order reproduce the original file byte for byte.
"""
import base64
import binascii
import zlib
from typing import List, Optional, Tuple

MAGIC = "QR1"
DEFAULT_CHUNK_SIZE = 1200  # raw bytes per QR code


def split(data: bytes, chunk_size: int = DEFAULT_CHUNK_SIZE) -> List[bytes]:
    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive")
    if not data:
        raise ValueError("refusing to encode an empty file")
    return [data[i:i + chunk_size] for i in range(0, len(data), chunk_size)]


def make_record(index: int, total: int, chunk: bytes) -> str:
    width = len(str(total))
    crc = zlib.crc32(chunk) & 0xFFFFFFFF
    payload = base64.b64encode(chunk).decode("ascii")
    return f"{MAGIC}|{index:0{width}d}/{total}|{crc:08x}|{payload}"


def parse_record(text: str) -> Optional[Tuple[int, int, bytes]]:
    """Return (index, total, chunk) or None if the record is malformed or corrupt."""
    parts = text.strip().split("|")
    if len(parts) != 4 or parts[0] != MAGIC or "/" not in parts[1]:
        return None
    try:
        index_s, total_s = parts[1].split("/")
        index, total = int(index_s), int(total_s)
        crc = int(parts[2], 16)
        chunk = base64.b64decode(parts[3], validate=True)
    except (ValueError, binascii.Error):
        return None
    if not 1 <= index <= total:
        return None
    if zlib.crc32(chunk) & 0xFFFFFFFF != crc:
        return None
    return index, total, chunk


def missing_ranges(have, total: int) -> List[Tuple[int, int]]:
    """Compress the missing indices into inclusive (start, end) ranges."""
    ranges, start = [], None
    for i in range(1, total + 2):
        absent = i <= total and i not in have
        if absent and start is None:
            start = i
        elif not absent and start is not None:
            ranges.append((start, i - 1))
            start = None
    return ranges
