<div align="center">

# qr-airgap-transfer

**Move a file across an air gap with nothing but a screen and a camera.**

Encode any file into a video of QR codes, play it on one machine, film the
screen with a phone or webcam on another, and decode the recording back into
the original file — byte for byte.

[English](#english) · [中文](#中文)

![demo](demo-video/optical-ferry-demo-en.mp4)

**Demo video:** [English](demo-video/optical-ferry-demo-en.mp4) · [中文](demo-video/optical-ferry-demo-zh.mp4)

</div>

---

## English

### Why

An air-gapped machine has no network and no trusted USB path, but it still has
a screen, and you still have a camera. That one-way channel — photons from the
display into a lens — is enough to carry a whole file out, as long as you can
survive a shaky, blurry, partially-missed recording. This tool makes that
channel reliable.

### How it works

```
file ──encode──► QR-code video ──play & film──► recording ──decode──► file
```

1. **Encode.** The file is split into fixed-size chunks. Each chunk becomes one
   QR code carrying `QR1|index/total|crc32|base64`. The codes are written to a
   video, shown a few times over (so a missed frame gets another chance).
2. **Play & film.** Play the video full screen on the source machine. Record
   the screen with any camera on the destination machine.
3. **Decode.** Every frame is scanned; each chunk is checked against its CRC-32,
   so misreads are dropped, not trusted. Chunks are reassembled by index, and
   the result is checked against the original's SHA-256.

The design — per-chunk CRC, index/total ordering, repeated passes, end-to-end
hash — is what makes it robust to a real camera. See
[docs/PROTOCOL.md](docs/PROTOCOL.md).

### Install

```bash
pip install -e .
# or just: pip install numpy opencv-python-headless segno zxing-cpp
```

### Use

Encode a file into a QR-code video:

```bash
qrairgap encode secret.zip -o transfer.mp4
```

Play `transfer.mp4` full screen on the air-gapped machine and film it with a
camera. Then decode the recording:

```bash
qrairgap decode recording.mp4 -o recovered.zip --sha256 <hash printed by encode>
```

If some chunks were never captured, the decoder tells you exactly which are
missing. Film another pass and decode everything together:

```bash
qrairgap decode pass1.mp4 pass2.mp4 -o recovered.zip
```

### Tips for a clean capture

- Keep the **whole** QR code in frame, including all four corners and a little
  white margin. A cropped code cannot be read.
- Hold the camera square to the screen to avoid skew and moiré.
- Max screen brightness, steady camera, good focus.
- Record 4K if you can; more pixels per module means a higher read rate.

### Options

| `encode`        | default | meaning                          |
|-----------------|---------|----------------------------------|
| `--chunk-size`  | 1200    | raw bytes per QR code            |
| `--rate`        | 10      | QR codes shown per second        |
| `--fps`         | 30      | video frame rate                 |
| `--size`        | 1080    | video width/height in pixels     |
| `--error`       | M       | QR error-correction level (LMQH) |
| `--loops`       | 2       | how many times to show each chunk|

| `decode`   | default | meaning                             |
|------------|---------|-------------------------------------|
| `--step`   | 2       | decode every Nth frame              |
| `--segment`| 30      | seconds of video per worker process |
| `--jobs`   | CPU-1   | parallel worker processes           |
| `--sha256` | —       | verify the rebuilt file's hash      |

### Limits & honest caveats

- It is **slow**: a one-way optical channel of roughly a few KB/s. This is for
  getting a file *out*, not for speed.
- Capture quality decides everything. A badly framed or out-of-focus recording
  may need several passes.
- This moves bytes; it is not encryption. Encrypt the file first if it is
  sensitive — the QR codes are readable by anyone who films the same screen.

### Development

```bash
pip install -e ".[test]"
pytest
```

The test suite round-trips real files through an encoded video, and even
simulates a bad camera pass (blanked, blurred, darkened frames) to prove that a
second recording fills the gaps and the SHA-256 still matches.

### License

MIT — see [LICENSE](LICENSE).

---

## 中文

### 这是什么

一台物理隔离（air-gapped）的机器没有网络、没有可信的 U 盘通道，但它有屏幕，而你有
摄像头。屏幕发出的光进入镜头，这条单向通道足以把一整个文件传出来 —— 前提是能扛住手抖、
模糊、漏拍的真实录像。这个工具让这条通道变得可靠。

### 原理

```
文件 ──编码──► 二维码视频 ──播放并拍摄──► 录像 ──解码──► 文件
```

1. **编码**：把文件切成固定大小的分片，每片编码成一张二维码，内容是
   `QR1|序号/总数|crc32|base64`。所有二维码写进一段视频，并重复播放几轮（漏拍的帧还有机会补上）。
2. **播放并拍摄**：在源机器上全屏播放视频，用任意摄像头在目标机器一侧录屏。
3. **解码**：逐帧扫描，每个分片用 CRC-32 校验，读错的直接丢弃、绝不采信；按序号重组，
   最后用原文件的 SHA-256 核对。

每片 CRC 校验、序号/总数排序、多轮重播、端到端哈希 —— 正是这套设计让它能扛住真实摄像头。
详见 [docs/PROTOCOL.md](docs/PROTOCOL.md)。

### 安装

```bash
pip install -e .
# 或者直接：pip install numpy opencv-python-headless segno zxing-cpp
```

### 使用

把文件编码成二维码视频：

```bash
qrairgap encode secret.zip -o transfer.mp4
```

在隔离机器上全屏播放 `transfer.mp4`，用摄像头拍下来，然后解码录像：

```bash
qrairgap decode recording.mp4 -o recovered.zip --sha256 <encode 打印出的哈希>
```

如果有分片没拍到，解码器会告诉你缺哪些。再拍一轮，把所有录像一起解码：

```bash
qrairgap decode pass1.mp4 pass2.mp4 -o recovered.zip
```

### 拍摄建议

- 让**整个**二维码都在画面里，四个角和一圈白边都要在。拍残了就读不出来。
- 镜头正对屏幕，别斜着，避免变形和摩尔纹。
- 屏幕亮度拉满，相机拿稳，对好焦。
- 能拍 4K 就拍 4K，每个模块的像素越多，识别率越高。

### 参数

| `encode`       | 默认 | 含义                     |
|----------------|------|--------------------------|
| `--chunk-size` | 1200 | 每张二维码的原始字节数   |
| `--rate`       | 10   | 每秒播放多少张二维码     |
| `--fps`        | 30   | 视频帧率                 |
| `--size`       | 1080 | 视频边长（像素）         |
| `--error`      | M    | 二维码纠错等级（LMQH）   |
| `--loops`      | 2    | 每个分片播放几遍         |

| `decode`    | 默认  | 含义                     |
|-------------|-------|--------------------------|
| `--step`    | 2     | 每隔几帧解码一次         |
| `--segment` | 30    | 每个进程处理多少秒视频   |
| `--jobs`    | CPU-1 | 并行进程数               |
| `--sha256`  | —     | 校验重组文件的哈希       |

### 局限与实话

- 它**很慢**：单向光学通道大约每秒几 KB。这是为了把文件**传出来**，不是为了快。
- 拍摄质量决定一切。取景差或脱焦的录像可能要拍好几轮。
- 它只负责搬运字节，**不是加密**。敏感文件请先自行加密 —— 二维码谁拍谁都能读。

### 开发

```bash
pip install -e ".[test]"
pytest
```

测试会把真实文件完整走一遍「编码→视频→解码」，还会模拟一次糟糕的拍摄（抹黑、模糊、压暗
若干帧），证明第二段录像能补齐缺口、SHA-256 依然一致。

### 许可证

MIT，见 [LICENSE](LICENSE)。
