#!/usr/bin/env python3
"""Build narrated zh/en versions using macOS `say` (offline), aligned to chapters.

Each line is spoken, time-fitted into its chapter window (atempo, capped so it
stays natural), delayed to its start, mixed with a lowered music bed, and muxed
onto the matching silent render.
"""
import json
import os
import subprocess
import tempfile

STARTS = [0, 7, 18, 30, 42, 55, 65]
END = 72
GAP = 0.3
ATEMPO_MAX = 1.55

LINES = {
    "zh": {
        "voice": "Tingting", "rate": 200, "silent": "silent.mp4", "out": "dist/optical_ferry_zh_narrated.mp4",
        "text": [
            "两台机器，一台联网，一台与世隔绝。它们之间没有网线，没有U盘。",
            "要把文件送出去，先把它压缩，再切成许多小分片，每一片都带着自己的编号和校验码。",
            "每个分片编码成一张二维码，一张接一张连起来，就是一段视频。",
            "在隔离的屏幕上播放这段视频，用一台普通摄像头，直接把屏幕拍下来。",
            "逐帧识别，逐片校验。读错的帧当场丢弃，绝不会污染数据。",
            "多播放几轮，漏掉的分片自动补齐。最后用哈希核对，一字不差。",
            "逐片校验，冗余补缺，端到端哈希。光，就是唯一的通道。",
        ],
    },
    "en": {
        "voice": "Samantha", "rate": 178, "silent": "silent_en.mp4", "out": "dist/optical_ferry_en_narrated.mp4",
        "text": [
            "Two machines. One is online, one is sealed off. No cable between them, no USB.",
            "To get a file out, we compress it, then slice it into many small chunks, each tagged with its own index and checksum.",
            "Each chunk becomes a QR code. One after another, they form a video.",
            "Play that video on the sealed screen, and film it, with nothing more than an ordinary camera.",
            "Every frame is read, every chunk verified. A bad read is dropped on the spot. It never corrupts the data.",
            "Replay a few times and the missing chunks fill themselves in. A final hash check proves it: bit for bit, identical.",
            "Verify every chunk. Repeat to fill the gaps. Hash end to end. Light is the only channel.",
        ],
    },
}


def dur(path):
    out = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                   "-of", "csv=p=0", path]).decode().strip()
    return float(out)


def build(lang, cfg, tmp):
    clips = []
    for i, text in enumerate(cfg["text"]):
        aiff = os.path.join(tmp, f"{lang}_{i}.aiff")
        wav = os.path.join(tmp, f"{lang}_{i}.wav")
        subprocess.run(["say", "-v", cfg["voice"], "-r", str(cfg["rate"]), "-o", aiff, text], check=True)
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", aiff,
                        "-ar", "44100", "-ac", "2", wav], check=True)
        window = (STARTS[i + 1] if i + 1 < len(STARTS) else END) - STARTS[i] - GAP
        d = dur(wav)
        tempo = min(ATEMPO_MAX, max(1.0, d / window)) if d > window else 1.0
        clips.append((wav, STARTS[i], tempo))

    # one filter graph: per clip -> atempo -> delay -> amix, plus lowered music bed
    inputs = ["-i", "audio.m4a"]
    for wav, _, _ in clips:
        inputs += ["-i", wav]
    parts = ["[0:a]volume=0.34[bed]"]
    labels = ["[bed]"]
    for idx, (_, start, tempo) in enumerate(clips, start=1):
        ms = int(start * 1000)
        chain = f"[{idx}:a]"
        if tempo > 1.001:
            chain += f"atempo={tempo:.4f},"
        chain += f"adelay={ms}|{ms},volume=1.9[v{idx}]"
        parts.append(chain)
        labels.append(f"[v{idx}]")
    parts.append("".join(labels) + f"amix=inputs={len(labels)}:duration=longest:normalize=0,"
                 f"alimiter=limit=0.96,afade=t=out:st=70:d=2[mix]")
    fcomplex = ";".join(parts)
    narr = os.path.join(tmp, f"{lang}_narr.m4a")
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *inputs,
                    "-filter_complex", fcomplex, "-map", "[mix]", "-t", str(END),
                    "-c:a", "aac", "-b:a", "192k", narr], check=True)

    os.makedirs("dist", exist_ok=True)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                    "-i", cfg["silent"], "-i", narr, "-map", "0:v", "-map", "1:a",
                    "-c:v", "libx264", "-preset", "slow", "-crf", "22", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-t", str(END),
                    cfg["out"]], check=True)
    print(f"{lang}: wrote {cfg['out']}  ({dur(cfg['out']):.1f}s)")
    for wav, start, tempo in clips:
        print(f"   t={start:>2}s  tempo={tempo:.2f}  len={dur(wav):.1f}s")


def main():
    with tempfile.TemporaryDirectory() as tmp:
        for lang, cfg in LINES.items():
            build(lang, cfg, tmp)


if __name__ == "__main__":
    main()
