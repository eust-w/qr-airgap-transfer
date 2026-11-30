# Sender prompt — turn a file into a QR-code video

Paste the block below to a coding agent (Claude Code, Cursor, etc.) **on the
machine that holds the file**. Replace `PATH/TO/FILE` first. No app install —
the agent fetches one script and runs it.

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

**Tips the agent will follow:** bigger `--chunk-size` is faster but needs a
sharper recording; `--loops 3` adds a third pass for a shaky camera.
