import hashlib
import os

import cv2
import numpy as np

from qrairgap.cli import main
from qrairgap.decode import decode_videos, sniff
from qrairgap.encode import encode_file


def test_encode_then_decode(tmp_path):
    src = tmp_path / "payload.bin"
    data = os.urandom(20_000)
    src.write_bytes(data)
    video = tmp_path / "transfer.mp4"
    info = encode_file(str(src), str(video), chunk_size=600, size=720, loops=1, progress=lambda *_: None)
    assert info["chunks"] == 34

    result = decode_videos([str(video)], step=1, segment=5, jobs=2, progress=lambda *_: None)
    assert result["missing"] == []
    assert result["data"] == data
    assert result["sha256"] == hashlib.sha256(data).hexdigest() == info["sha256"]


def _degrade(src: str, dst: str, drop_from: int, drop_to: int) -> None:
    """Simulate a bad camera pass: blank a stretch of frames, blur and darken the rest."""
    cap = cv2.VideoCapture(src)
    fps = cap.get(cv2.CAP_PROP_FPS)
    size = (int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)))
    out = cv2.VideoWriter(dst, cv2.VideoWriter_fourcc(*"mp4v"), fps, size)
    n = 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        if drop_from <= n < drop_to:
            frame = np.zeros_like(frame)
        else:
            frame = cv2.GaussianBlur(frame, (3, 3), 0)
            frame = (frame * 0.6).astype(np.uint8)
        out.write(frame)
        n += 1
    cap.release()
    out.release()


def test_second_recording_fills_gaps(tmp_path, capsys):
    src = tmp_path / "payload.zip"
    data = b"PK\x03\x04" + os.urandom(15_000)
    src.write_bytes(data)
    video = tmp_path / "transfer.mp4"
    encode_file(str(src), str(video), chunk_size=600, size=720, loops=1, progress=lambda *_: None)

    first, second = tmp_path / "first.mp4", tmp_path / "second.mp4"
    _degrade(str(video), str(first), 30, 60)    # loses chunks 11-20
    _degrade(str(video), str(second), 0, 15)    # loses chunks 1-5, has 11-20

    partial = decode_videos([str(first)], step=1, segment=5, jobs=2, progress=lambda *_: None)
    assert partial["data"] is None
    assert partial["missing"] == [(11, 20)]

    out = tmp_path / "out.zip"
    code = main(["decode", str(first), str(second), "-o", str(out), "--step", "1",
                 "--sha256", hashlib.sha256(data).hexdigest()])
    assert code == 0
    assert out.read_bytes() == data
    assert "SHA-256 MATCH" in capsys.readouterr().out


def test_sniff():
    assert sniff(b"PK\x03\x04rest") == "zip"
    assert sniff(b"\xfd7zXZ\x00rest") == "xz"
    assert sniff(b"plain text") is None
