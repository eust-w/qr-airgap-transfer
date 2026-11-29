# Contributing

Thanks for helping. Issues, ideas and pull requests are all welcome.

## Setup

```bash
git clone https://github.com/eust-w/qr-airgap-transfer && cd qr-airgap-transfer
pip install -e ".[test]"
pytest
```

## Guidelines

- **Keep the wire format stable.** `QR1|index/total|crc32|base64` is a
  compatibility promise. A breaking change needs a new magic tag (`QR2`).
- **Add a test** for any behaviour change. `tests/test_roundtrip.py` shows how
  to simulate a degraded camera pass.
- **Stay small.** The whole tool should remain readable in one sitting.
- **Never commit real transfer data** (recordings, recovered files). Use
  random bytes in tests and examples.

## Good first issues

See the roadmap in the [README](README.md): an HTML player, live webcam
decoding and fountain codes are all open.

---

# 参与贡献

欢迎提 issue、想法和 PR。

- **保持传输格式稳定**：`QR1|序号/总数|crc32|base64` 是兼容性承诺，破坏性修改需要新的标识（`QR2`）。
- **改行为就加测试**：`tests/test_roundtrip.py` 演示了如何模拟一次糟糕的拍摄。
- **保持小巧**：整个工具应该能一口气读完。
- **不要提交真实传输数据**（录像、还原出的文件）。测试和示例请用随机字节。
