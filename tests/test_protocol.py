import os

from qrairgap import protocol


def test_record_roundtrip():
    chunk = os.urandom(900)
    record = protocol.make_record(7, 120, chunk)
    assert record.startswith("QR1|007/120|")
    assert protocol.parse_record(record) == (7, 120, chunk)


def test_corrupt_record_is_rejected():
    record = protocol.make_record(1, 3, b"hello world")
    head, payload = record.rsplit("|", 1)
    flipped = ("A" if payload[0] != "A" else "B") + payload[1:]
    assert protocol.parse_record(head + "|" + flipped) is None
    assert protocol.parse_record("not a record") is None
    assert protocol.parse_record("QR1|9/3|00000000|AAAA") is None


def test_split_reassembles():
    data = os.urandom(5000)
    chunks = protocol.split(data, 1200)
    assert len(chunks) == 5 and b"".join(chunks) == data


def test_missing_ranges():
    have = {1, 2, 5, 9, 10}
    assert protocol.missing_ranges(have, 10) == [(3, 4), (6, 8)]
    assert protocol.missing_ranges(set(range(1, 11)), 10) == []
    assert protocol.missing_ranges(set(), 3) == [(1, 3)]
