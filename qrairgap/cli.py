"""Command line entry point: ``qrairgap encode`` / ``qrairgap decode``."""
import argparse
import os
import sys

from . import __version__, protocol


def _encode(args) -> int:
    from .encode import encode_file
    info = encode_file(args.file, args.output, chunk_size=args.chunk_size, rate=args.rate,
                       fps=args.fps, size=args.size, error=args.error, loops=args.loops)
    print(f"wrote {info['video']}")
    print(f"  {info['bytes']} bytes -> {info['chunks']} chunks, QR version {info['qr_version']}, "
          f"{info['seconds']:.0f} s of video ({args.loops} passes)")
    print(f"  sha256 {info['sha256']}")
    print("Play it full screen, record the screen with a camera, then run `qrairgap decode`.")
    return 0


def _decode(args) -> int:
    from .decode import decode_videos
    result = decode_videos(args.videos, step=args.step, segment=args.segment, jobs=args.jobs)
    if not result["total"]:
        print("No valid chunk found. Is the whole QR code (all three corner squares) in frame and in focus?",
              file=sys.stderr)
        return 1
    if result["missing"]:
        count = result["total"] - result["have"]
        spans = ", ".join(str(a) if a == b else f"{a}-{b}" for a, b in result["missing"])
        print(f"Incomplete: {result['have']}/{result['total']} chunks, {count} missing: {spans}", file=sys.stderr)
        print("Record another pass (or just those parts) and decode all recordings together:", file=sys.stderr)
        print("  qrairgap decode first.mp4 second.mp4 -o out.bin", file=sys.stderr)
        return 2
    out = args.output
    kind = result["type"]
    if out is None:
        out = f"recovered.{kind}" if kind else "recovered.bin"
    elif kind and not out.lower().endswith("." + kind) and not (kind == "tar" and ".tar" in out.lower()):
        print(f"note: content looks like {kind}, but the output name is {os.path.basename(out)}", file=sys.stderr)
    with open(out, "wb") as f:
        f.write(result["data"])
    print(f"wrote {out}  ({len(result['data'])} bytes, {result['total']} chunks)")
    print(f"sha256 {result['sha256']}")
    if args.sha256:
        if result["sha256"] == args.sha256.strip().lower():
            print("SHA-256 MATCH")
        else:
            print("SHA-256 MISMATCH", file=sys.stderr)
            return 3
    return 0


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="qrairgap", description="Move files across an air gap with QR-code video.")
    parser.add_argument("--version", action="version", version=__version__)
    sub = parser.add_subparsers(dest="command", required=True)

    enc = sub.add_parser("encode", help="turn a file into a QR-code video")
    enc.add_argument("file")
    enc.add_argument("-o", "--output", default="transfer.mp4")
    enc.add_argument("--chunk-size", type=int, default=protocol.DEFAULT_CHUNK_SIZE, help="raw bytes per QR code")
    enc.add_argument("--rate", type=float, default=10.0, help="QR codes per second")
    enc.add_argument("--fps", type=int, default=30, help="video frame rate")
    enc.add_argument("--size", type=int, default=1080, help="video width and height in pixels")
    enc.add_argument("--error", choices="LMQH", default="M", help="QR error-correction level")
    enc.add_argument("--loops", type=int, default=2, help="how many times to show every chunk")
    enc.set_defaults(func=_encode)

    dec = sub.add_parser("decode", help="rebuild the file from one or more camera recordings")
    dec.add_argument("videos", nargs="+")
    dec.add_argument("-o", "--output", help="output file (default: recovered.<detected type>)")
    dec.add_argument("--sha256", help="expected SHA-256 of the original file")
    dec.add_argument("--step", type=int, default=2, help="decode every Nth frame")
    dec.add_argument("--segment", type=float, default=30.0, help="seconds of video per worker task")
    dec.add_argument("-j", "--jobs", type=int, help="worker processes (default: CPU count - 1)")
    dec.set_defaults(func=_decode)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
