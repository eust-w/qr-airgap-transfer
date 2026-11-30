# Receiver prompt — rebuild the file from your recording

Paste the block below to a coding agent **on the machine where your camera
recording is**. Replace `PATH/TO/RECORDING.mp4` (and the expected hash if you
have it). No app install.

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
