# Demo video

A 72-second animated explainer of how this tool works (Three.js, rendered
headless with Chrome + ffmpeg), with voice-over:

- `optical-ferry-demo-en.mp4` — English
- `optical-ferry-demo-zh.mp4` — 中文

Everything on screen is **synthetic sample data** — the QR codes, chunk labels
and hash are random placeholders, not any real file.

## Rebuild it

```bash
cd src
npm install three qrcode-generator playwright-core
node render.mjs render out.mp4 30 0 72         # Chinese
VIDEO_LANG=en node render.mjs render out_en.mp4 30 0 72   # English
python3 make_audio.py                          # optional synth soundtrack
```

Add `?lang=en` to switch the overlay language.
