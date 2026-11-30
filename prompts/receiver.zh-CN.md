# 接收端提示词 — 从录像还原文件

在**有摄像头录像的那台机器**上，把下面整段发给一个 agent。先替换
`录像/路径.mp4`（有哈希的话也填上）。无需安装应用。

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
