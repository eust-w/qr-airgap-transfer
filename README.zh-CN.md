<div align="center">

<img src="docs/assets/hero-zh.gif" alt="文件被切成分片，编码成二维码，由摄像头拍下，在另一端重组" width="720">

# qr-airgap-transfer

### 只靠一块屏幕和一个摄像头，把文件送过物理隔离。

没有网络，没有线缆，没有 U 盘。只有光。

[![CI](https://github.com/eust-w/qr-airgap-transfer/actions/workflows/ci.yml/badge.svg)](https://github.com/eust-w/qr-airgap-transfer/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-00e5ff.svg)](LICENSE)
[![Python 3.9+](https://img.shields.io/badge/python-3.9%2B-3776ab.svg?logo=python&logoColor=white)](pyproject.toml)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-ff3df2.svg)](CONTRIBUTING.md)

[English](README.md) · **简体中文**

[快速开始](#-快速开始) · [工作原理](#-工作原理) · [拍摄指南](#-拍摄指南) · [常见问题](#-常见问题) · [演示视频](#-演示视频)

**🤖 免安装 —— [两端各发一个提示词给 agent](#-用-ai-agent-来跑免安装)，剩下的交给它。**

</div>

---

`qr-airgap-transfer` 把任意文件变成一段二维码视频。在一台机器上播放，用手机或摄像头把屏幕拍下来，再在另一台机器上解码录像，就能拿回原文件，**一个字节都不差**，并用 SHA-256 证明。

```bash
qrairgap encode report.zip -o transfer.mp4      # 在隔离的机器上
qrairgap decode recording.mp4 -o report.zip     # 在另一端
```

## ✨ 为什么选它

<table>
<tr><td width="34%">🎥 <b>为真实摄像头而生</b></td><td>手抖、模糊、摩尔纹、漏帧、从半截开始录：这些都在预料之中，都能处理。</td></tr>
<tr><td width="34%">🧩 <b>每个分片自己校验自己</b></td><td>每张二维码自带序号和 CRC-32。读错的帧直接丢弃，绝不会污染结果。</td></tr>
<tr><td width="34%">🔁 <b>缺口自动愈合</b></td><td>分片会多轮重复播放。还缺？再拍一段，把所有录像一起解码。</td></tr>
<tr><td width="34%">🧾 <b>明确告诉你缺什么</b></td><td>不用猜：<code>Incomplete: 238/250 chunks, 12 missing: 101-112</code>。</td></tr>
<tr><td width="34%">🔒 <b>端到端证明</b></td><td>编码器打印文件的 SHA-256，解码器负责核对。</td></tr>
<tr><td width="34%">⚡ <b>解码很快</b></td><td>多核并行，收齐最后一个分片就立刻停止。</td></tr>
<tr><td width="34%">🪶 <b>小巧，可审计</b></td><td>约 350 行 Python，传输格式只有一行，一分钟就能读懂。</td></tr>
</table>

## 🚀 快速开始

```bash
pip install git+https://github.com/eust-w/qr-airgap-transfer
```

**1. 编码**：在存有文件的机器上运行。

```console
$ qrairgap encode report.zip -o transfer.mp4
wrote /home/me/transfer.mp4
  300000 bytes -> 250 chunks, QR version 33, 50 s of video (2 passes)
  sha256 4341690d…0166bb43
```

**2. 拍摄**：全屏播放 `transfer.mp4`，用任意摄像头把屏幕录下来。见[拍摄指南](#-拍摄指南)。

**3. 解码**：把录像还原成文件。

```console
$ qrairgap decode recording.mp4 -o report.zip --sha256 4341690d…0166bb43
segment 1/2  frames 300  unreadable 0  chunks 200/250
segment 2/2  frames 465  unreadable 0  chunks 250/250
wrote report.zip  (300000 bytes, 250 chunks)
sha256 4341690d…0166bb43
SHA-256 MATCH
```

漏了几个分片？再录一遍，把所有录像一次交给解码器：

```bash
qrairgap decode pass1.mp4 pass2.mp4 -o report.zip
```

## 🤖 用 AI agent 来跑（免安装）

不用装任何东西——**两端各发一个提示词给编码 agent**（Claude Code、Cursor 等）。
它会自己下载一个脚本（[`standalone/qrairgap.py`](standalone/qrairgap.py)），
替你把编码或解码从头跑到尾。

<details open>
<summary>🖥️ <b>发送端</b>——整段贴给 agent（填上你的文件路径）</summary>

```text
我想把一个我自己有权处理的文件，用光学方式传出这台机器：把它显示成一段二维码视频，
我会用摄像头拍下来。请你动手完成（运行命令、读输出、遇错就修），不要只告诉我步骤：

1. 获取单文件工具。如果这台机器能联网：
       curl -fsSL https://raw.githubusercontent.com/eust-w/qr-airgap-transfer/main/standalone/qrairgap.py -o qrairgap.py
   如果离线，告诉我，我会把 qrairgap.py 拷过来，你等我。
2. 确认依赖已安装（缺了才装）：
       pip install numpy opencv-python-headless segno zxing-cpp
3. 编码我的文件（如果文件大且未压缩，先压缩）：
       python qrairgap.py encode "文件/路径" -o transfer.mp4
4. 把它打印的 SHA-256 和分片数告诉我，然后提示我全屏播放 transfer.mp4 去拍。
   除了第 1 步的下载，不要建立任何其他网络连接。
```
</details>

<details open>
<summary>📷 <b>接收端</b>——整段贴给 agent（填上你的录像路径）</summary>

```text
我拍了一段二维码视频，想把原文件还原出来并校验。请你动手（运行命令、读输出、遇错就修）：

1. 获取单文件工具（能联网时）：
       curl -fsSL https://raw.githubusercontent.com/eust-w/qr-airgap-transfer/main/standalone/qrairgap.py -o qrairgap.py
   离线就告诉我，等我把 qrairgap.py 拷过来。
2. 缺依赖才安装：
       pip install numpy opencv-python-headless segno zxing-cpp
3. 解码我的录像：
       python qrairgap.py decode "录像/路径.mp4" -o recovered.out
   如果我给了 SHA-256，就加上：  --sha256 <那串哈希>
4. 如果提示有分片缺失，把缺失的区间准确告诉我，让我再拍一轮。我给第二段录像后，
   把它们一起解码：
       python qrairgap.py decode first.mp4 second.mp4 -o recovered.out
5. 出现 SHA-256 MATCH（或分片已收齐）后，告诉我输出路径和识别出的文件类型，
   并按正确的扩展名重命名。
```
</details>

提示词也放在 [`prompts/`](prompts/)（含中英文），想用文件链接的话也行。


## 🔬 工作原理

```mermaid
flowchart TB
    subgraph S["🖥️ 发送端（隔离的机器）"]
        direction LR
        A["📄 文件"] -->|切分| B["🧩 分片"] -->|"序号 + CRC-32"| C["▦ 二维码"] -->|"每秒 10 张"| D["屏幕"]
    end
    subgraph R["📷 接收端"]
        direction LR
        E["摄像头"] -->|"逐帧扫描"| F{"CRC 通过？"} -->|是| H["🗂️ 按序号排列"] -->|"SHA-256"| I["✅ 原文件"]
        F -.->|否| G["🗑️ 丢弃"]
    end
    S -.->|"只有光"| R
```

每张二维码里是一行文本：

```
QR1|042/250|9f3c1a2b|<base64 分片>
     │   │     │
     │   │     └─ 该分片的 CRC-32
     │   └─ 分片总数
     └─ 当前分片的序号
```

四个朴素的设计，让它扛得住真实的摄像头：

1. **逐片 CRC**：读错的帧过不了校验，直接扔掉。
2. **序号和总数**：顺序、重复、丢帧都不再是问题。
3. **重复播放**：这一轮漏掉的，下一轮补上。
4. **端到端哈希**：最后的 SHA-256 证明拷贝完全一致。

完整规范见 [docs/PROTOCOL.md](docs/PROTOCOL.md)。

<div align="center">
<img src="docs/assets/slice-zh.jpg" width="32%" alt="把文件切成分片">
<img src="docs/assets/capture-zh.jpg" width="32%" alt="用摄像头拍摄屏幕">
<img src="docs/assets/decode-zh.jpg" width="32%" alt="逐片校验">
</div>

## 🎯 拍摄指南

拍摄质量决定一切。记住四条：

- **整个码都要入画**：四个角加一圈白边。拍残的码读不出来。
- **正对屏幕**：避免倾斜和摩尔纹，有个小三脚架会好很多。
- **够亮、够清晰**：屏幕亮度调到最高，对焦锁定在屏幕上。
- **像素越多越好**：能拍 4K 就拍 4K。

> **建议**：先把视频暂停，录 5 秒试解码，能读出来再拍完整的。

## ⚙️ 参数

| `encode` | 默认值 | 含义 |
|---|---|---|
| `--chunk-size` | `1200` | 每张二维码承载的原始字节数 |
| `--rate` | `10` | 每秒播放的二维码数量 |
| `--loops` | `2` | 每个分片播放几遍 |
| `--error` | `M` | 二维码纠错等级（`L` `M` `Q` `H`） |
| `--size` / `--fps` | `1080` / `30` | 视频边长和帧率 |

| `decode` | 默认值 | 含义 |
|---|---|---|
| `--sha256` | 无 | 校验还原出的文件 |
| `--step` | `2` | 每隔几帧解码一次 |
| `-j`, `--jobs` | CPU − 1 | 并行进程数 |
| `--segment` | `30` | 每个任务处理多少秒视频 |

**传输速度**：默认参数下，单轮约 12 KB/s（1200 字节 × 每秒 10 张），5 MB 的文件每轮大约 7 分钟。分片越大越快，但对录像清晰度的要求也越高。

## ❓ 常见问题

<details>
<summary><b>这算加密吗？</b></summary>

不算。它只负责搬运字节，谁拍到同一块屏幕都能解码。敏感文件请先加密（`age`、`gpg`、加密压缩包）。
</details>

<details>
<summary><b>可以用它把数据带出公司内网吗？</b></summary>

必须先获得许可。物理隔离通常有它的理由。这个工具适用于你自己的机器、实验环境、离线备份，以及你有权转移数据的场景。
</details>

<details>
<summary><b>解码器什么都读不到，怎么办？</b></summary>

十有八九是码没拍全：先确认每个角的定位块都在画面里。再检查对焦和亮度，并试试 4K 录制。
</details>

<details>
<summary><b>为什么不用一张超大二维码，或者喷泉码？</b></summary>

相互独立的小分片容易理解，也容易审计，解码器还能准确说出缺了哪几片。针对长时间传输的喷泉码已在路线图上。
</details>

<details>
<summary><b>录像必须从头开始吗？</b></summary>

不必。从哪里开始、在哪里结束都行，分几段录也行。每个分片自带的序号会把一切归位。
</details>

## 🗺️ 路线图

- [ ] 自包含的 HTML 播放器（发送端无需视频文件）
- [ ] 直接从摄像头实时解码
- [ ] 喷泉码：任意 N 帧即可还原文件
- [ ] 可选的内置加密
- [ ] 彩色码，提高密度

欢迎提想法和 PR，见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 🎬 演示视频

72 秒的动画讲解，用 Three.js 制作。画面里的内容全部是示意数据。

**[▶ 中文](demo-video/optical-ferry-demo-zh.mp4)** · **[▶ English](demo-video/optical-ferry-demo-en.mp4)** · [源码](demo-video/src)

## 🧪 开发

```bash
git clone https://github.com/eust-w/qr-airgap-transfer && cd qr-airgap-transfer
pip install -e ".[test]"
pytest
```

测试会让真实文件完整走一遍「编码 → 视频 → 解码」，并模拟一次糟糕的拍摄（抹黑、模糊、压暗若干帧），证明第二段录像能补齐缺口。

## 📄 许可证

[MIT](LICENSE)

<div align="center">

**如果它帮你把文件送过去了，点个 ⭐ 能让更多人找到它。**

</div>
