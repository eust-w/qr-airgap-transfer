"""The single-file edition must stay in sync with the package protocol."""
import importlib.util
import os

import qrairgap.protocol as pkg

_path = os.path.join(os.path.dirname(__file__), "..", "standalone", "qrairgap.py")
_spec = importlib.util.spec_from_file_location("qrairgap_solo", _path)
solo = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(solo)


def test_record_format_matches_package():
    chunk = b"air-gap optical transfer"
    assert solo.make_record(3, 40, chunk) == pkg.make_record(3, 40, chunk)
    assert solo.parse_record(pkg.make_record(3, 40, chunk)) == (3, 40, chunk)


def test_missing_ranges_matches_package():
    have = {1, 2, 5}
    assert solo.missing_ranges(have, 6) == pkg.missing_ranges(have, 6)


def test_sniff():
    assert solo.sniff(b"PK\x03\x04x") == "zip"
    assert solo.sniff(b"nope") is None
