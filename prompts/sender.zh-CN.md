# 发送端提示词 — 把文件变成二维码视频

在**存有文件的那台机器**上，把下面方框里的内容整段发给一个编码 agent（Claude Code、
Cursor 等）。先替换 `文件/路径`。无需安装应用——agent 只下载一个脚本并运行。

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

**说明**：`--chunk-size` 调大更快，但对录像清晰度要求更高；`--loops 3` 多播一轮，手抖时更稳。
