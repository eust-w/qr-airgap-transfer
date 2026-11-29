// Usage:
//   node render.mjs preview 3 12 25 ...        -> preview/t_<sec>.jpg
//   node render.mjs render out.mp4 [fps=30] [from=0] [to=72]
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';

const root = process.cwd();
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const port = server.address().port;

const [mode, ...rest] = process.argv.slice(2);
const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-gl=angle', '--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
page.on('console', m => console.log('[page]', m.text()));
page.on('pageerror', e => console.log('[pageerror]', e.message));
const lang = process.env.VIDEO_LANG === 'en' ? 'en' : 'zh';
await page.goto(`http://127.0.0.1:${port}/index.html?lang=${lang}`);
await page.waitForFunction('window.ready===true', null, { timeout: 90000 });

if (mode === 'preview') {
  fs.mkdirSync('preview', { recursive: true });
  for (const s of rest) {
    const t = parseFloat(s);
    await page.evaluate(t => window.renderFrame(t), t);
    await page.screenshot({ path: `preview/${lang}_${s}.jpg`, type: 'jpeg', quality: 90 });
    console.log('preview', s);
  }
} else if (mode === 'render') {
  const out = rest[0] || 'out.mp4';
  const fps = parseFloat(rest[1] || '30');
  const from = parseFloat(rest[2] || '0');
  const to = parseFloat(rest[3] || '72');
  const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round((to - from) * fps);
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    const t = from + i / fps;
    await page.evaluate(t => window.renderFrame(t), t);
    const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 60 === 0) console.log(`frame ${i}/${n}  t=${t.toFixed(1)}s  elapsed ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log('DONE', out);
}
await browser.close();
server.close();
