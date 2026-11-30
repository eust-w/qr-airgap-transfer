<div align="center">

<img src="docs/assets/hero.gif" alt="A file is sliced into chunks, encoded as QR codes, filmed by a camera and rebuilt on the other side" width="720">

# qr-airgap-transfer

### Move a file across an air gap with nothing but a screen and a camera.

No network. No cable. No USB stick. Just light.

[![CI](https://github.com/eust-w/qr-airgap-transfer/actions/workflows/ci.yml/badge.svg)](https://github.com/eust-w/qr-airgap-transfer/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-00e5ff.svg)](LICENSE)
[![Python 3.9+](https://img.shields.io/badge/python-3.9%2B-3776ab.svg?logo=python&logoColor=white)](pyproject.toml)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-ff3df2.svg)](CONTRIBUTING.md)

**English** · [简体中文](README.zh-CN.md)

[Quick start](#-quick-start) · [How it works](#-how-it-works) · [Capture guide](#-capture-guide) · [FAQ](#-faq) · [Demo video](#-demo-video)

**🤖 Nothing to install — hand your coding agent [one prompt on each side](#-use-it-with-an-ai-agent-no-install) and it does the rest.**

</div>

---

`qr-airgap-transfer` turns any file into a video of QR codes. Play the video on
one machine, film the screen with a phone or webcam, and decode the recording
on another machine. You get the original file back **byte for byte**, proven by
SHA-256.

```bash
qrairgap encode report.zip -o transfer.mp4      # on the isolated machine
qrairgap decode recording.mp4 -o report.zip     # on the other side
```

## ✨ Why this one

<table>
<tr><td width="34%">🎥 <b>Built for real cameras</b></td><td>Shaky hands, blur, moiré, missed frames, a recording that starts halfway through: all expected, all handled.</td></tr>
<tr><td width="34%">🧩 <b>Every chunk checks itself</b></td><td>Each QR code carries its own index and CRC-32. A misread frame is dropped; it can never corrupt the output.</td></tr>
<tr><td width="34%">🔁 <b>Gaps heal themselves</b></td><td>Chunks repeat across passes. Still missing some? Film again and decode all recordings together.</td></tr>
<tr><td width="34%">🧾 <b>It tells you what is missing</b></td><td>No guessing: <code>Incomplete: 238/250 chunks, 12 missing: 101-112</code>.</td></tr>
<tr><td width="34%">🔒 <b>End-to-end proof</b></td><td>The encoder prints the file's SHA-256; the decoder verifies it.</td></tr>
<tr><td width="34%">⚡ <b>Fast decoding</b></td><td>Parallel across CPU cores, and it stops the moment the last chunk arrives.</td></tr>
<tr><td width="34%">🪶 <b>Small and auditable</b></td><td>About 350 lines of Python and a one-line wire format you can read in a minute.</td></tr>
</table>

## 🚀 Quick start

```bash
pip install git+https://github.com/eust-w/qr-airgap-transfer
```

**1. Encode** on the machine that has the file:

```console
$ qrairgap encode report.zip -o transfer.mp4
wrote /home/me/transfer.mp4
  300000 bytes -> 250 chunks, QR version 33, 50 s of video (2 passes)
  sha256 4341690d…0166bb43
```

**2. Film it.** Play `transfer.mp4` full screen and record the screen with any
camera. See the [capture guide](#-capture-guide).

**3. Decode** the recording:

```console
$ qrairgap decode recording.mp4 -o report.zip --sha256 4341690d…0166bb43
segment 1/2  frames 300  unreadable 0  chunks 200/250
segment 2/2  frames 465  unreadable 0  chunks 250/250
wrote report.zip  (300000 bytes, 250 chunks)
sha256 4341690d…0166bb43
SHA-256 MATCH
```

Missed a few chunks? Record another pass and feed every recording in at once:

```bash
qrairgap decode pass1.mp4 pass2.mp4 -o report.zip
```

## 🤖 Use it with an AI agent (no install)

Nothing to install — hand a coding agent (Claude Code, Cursor, …) **one prompt
on each side**. It fetches a single script
([`standalone/qrairgap.py`](standalone/qrairgap.py)) and runs the encode or
decode for you, end to end.

<details open>
<summary>🖥️ <b>On the sending machine</b> — paste this (set your file path)</summary>

```text
I want to move a file I own off this machine optically, by displaying it as a
QR-code video that I will film with a camera. Please:

1. Get the single-file tool. If this machine is online:
       curl -fsSL https://raw.githubusercontent.com/eust-w/qr-airgap-transfer/main/standalone/qrairgap.py -o qrairgap.py
   If it is offline, tell me and I will copy qrairgap.py over; wait for it.
2. Make sure its dependencies are present (install only if missing):
       pip install numpy opencv-python-headless segno zxing-cpp
3. Encode my file (compress it first if it is large and not already compressed):
       python qrairgap.py encode "PATH/TO/FILE" -o transfer.mp4
4. Show me the SHA-256 it prints and the number of chunks, then tell me to play
   transfer.mp4 full screen so I can film it. Do not open any network connection
   other than the download in step 1.
```
</details>

<details open>
<summary>📷 <b>On the receiving machine</b> — paste this (set your recording path)</summary>

```text
I filmed a QR-code video and want the original file back, verified. Please:

1. Get the single-file tool (if online):
       curl -fsSL https://raw.githubusercontent.com/eust-w/qr-airgap-transfer/main/standalone/qrairgap.py -o qrairgap.py
   If offline, tell me and wait while I copy qrairgap.py over.
2. Install dependencies if missing:
       pip install numpy opencv-python-headless segno zxing-cpp
3. Decode my recording:
       python qrairgap.py decode "PATH/TO/RECORDING.mp4" -o recovered.out
   If I gave you a SHA-256, add:  --sha256 <that hash>
4. If it reports missing chunks, tell me the exact missing ranges and that I
   should film another pass. When I give you a second recording, decode them
   together:
       python qrairgap.py decode first.mp4 second.mp4 -o recovered.out
5. When it says SHA-256 MATCH (or all chunks are present), tell me the output
   path and the detected file type, and rename it with the right extension.
```
</details>

Prompts also live in [`prompts/`](prompts/) (with 中文 versions) if you'd rather link to a file.


## 🔬 How it works

```mermaid
flowchart TB
    subgraph S["🖥️ Sender (isolated machine)"]
        direction LR
        A["📄 File"] -->|split| B["🧩 Chunks"] -->|"index + CRC-32"| C["▦ QR codes"] -->|"10 per second"| D["Screen"]
    end
    subgraph R["📷 Receiver"]
        direction LR
        E["Camera"] -->|"every frame"| F{"CRC ok?"} -->|yes| H["🗂️ Order by index"] -->|"SHA-256"| I["✅ Same file"]
        F -.->|no| G["🗑️ Dropped"]
    end
    S -.->|"light only"| R
```

Each QR code holds one line of text:

```
QR1|042/250|9f3c1a2b|<base64 chunk>
     │    │      │
     │    │      └─ CRC-32 of the chunk
     │    └─ total chunks
     └─ this chunk's index
```

Four small ideas make it hold up against a real camera:

1. **Per-chunk CRC.** A bad read fails its checksum and is thrown away.
2. **Index and total.** Order, duplicates and dropped frames stop mattering.
3. **Repetition.** What one pass misses, another catches.
4. **End-to-end hash.** The final SHA-256 proves a bit-perfect copy.

Full specification: [docs/PROTOCOL.md](docs/PROTOCOL.md).

<div align="center">
<img src="docs/assets/slice.jpg" width="32%" alt="Slicing the file into chunks">
<img src="docs/assets/capture.jpg" width="32%" alt="Filming the screen with a camera">
<img src="docs/assets/decode.jpg" width="32%" alt="Verifying every chunk">
</div>

## 🎯 Capture guide

Capture quality decides everything. Four rules:

- **Whole code in frame.** All corners plus a little white margin. A cropped code cannot be read.
- **Square to the screen.** Avoid skew and moiré; a small tripod helps a lot.
- **Bright and sharp.** Screen brightness at maximum, focus locked on the screen.
- **More pixels.** Record in 4K if you can.

> **Tip:** pause the video and decode a 5-second test clip before filming the whole thing.

## ⚙️ Options

| `encode` | default | meaning |
|---|---|---|
| `--chunk-size` | `1200` | raw bytes per QR code |
| `--rate` | `10` | QR codes per second |
| `--loops` | `2` | how many times each chunk is shown |
| `--error` | `M` | QR error-correction level (`L` `M` `Q` `H`) |
| `--size` / `--fps` | `1080` / `30` | video size and frame rate |

| `decode` | default | meaning |
|---|---|---|
| `--sha256` | none | verify the rebuilt file |
| `--step` | `2` | decode every Nth frame |
| `-j`, `--jobs` | CPU − 1 | parallel workers |
| `--segment` | `30` | seconds of video per worker task |

**Throughput.** At the defaults, one pass carries 12 KB/s (1200 bytes × 10 codes
per second), so a 5 MB file needs roughly 7 minutes per pass. Bigger chunks are
faster but need a sharper recording.

## ❓ FAQ

<details>
<summary><b>Is this encryption?</b></summary>

No. It moves bytes. Anyone who films the same screen can decode them. Encrypt
the file first (`age`, `gpg`, an encrypted zip) if it is sensitive.
</details>

<details>
<summary><b>Should I use this to get data out of my company's network?</b></summary>

Only with permission. Air gaps usually exist for a reason. This tool is for
your own machines, labs, offline backups, and environments where you are
authorized to move the data.
</details>

<details>
<summary><b>The decoder finds nothing. What now?</b></summary>

Nine times out of ten the code is cropped: check that every corner square is
inside the picture. Then check focus and brightness, and try a 4K recording.
</details>

<details>
<summary><b>Why not one giant QR code, or a fountain code?</b></summary>

Small independent chunks are easy to reason about and easy to audit, and the
decoder can tell you exactly which ones are missing. Fountain codes are on the
roadmap for long transfers.
</details>

<details>
<summary><b>Does the recording have to start at the beginning?</b></summary>

No. Start anywhere, stop anywhere, record in several pieces. The index in every
chunk puts things back in order.
</details>

## 🗺️ Roadmap

- [ ] Self-contained HTML player (no video file needed on the sender)
- [ ] Live decoding straight from a webcam
- [ ] Fountain codes, so any N frames rebuild the file
- [ ] Optional built-in encryption
- [ ] Colour codes for higher density

Ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## 🎬 Demo video

A 72-second animated explainer, built with Three.js. Everything on screen is
synthetic sample data.

**[▶ English](demo-video/optical-ferry-demo-en.mp4)** · **[▶ 中文](demo-video/optical-ferry-demo-zh.mp4)** · [source](demo-video/src)

## 🧪 Development

```bash
git clone https://github.com/eust-w/qr-airgap-transfer && cd qr-airgap-transfer
pip install -e ".[test]"
pytest
```

The tests round-trip real files through an encoded video and simulate a bad
camera pass (blanked, blurred, darkened frames) to prove that a second
recording fills the gaps.

## 📄 License

[MIT](LICENSE)

<div align="center">

**If this got your file across, a ⭐ helps others find it.**

</div>
