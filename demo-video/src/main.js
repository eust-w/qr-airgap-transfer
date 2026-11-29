// 光学摆渡 — deterministic Three.js timeline. window.renderFrame(t) renders second t.
// All data shown is synthetic (seeded random). Nothing here refers to any real file.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import qrcode from 'qrcode';

const W = 1920, H = 1080, DUR = 72;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const eo = t => 1 - Math.pow(1 - clamp(t), 3);
const lerp = (a, b, t) => a + (b - a) * t;
const win = (t, a, b, f = 0.5) => sm(a, a + f, t) * (1 - sm(b - f, b, t));

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = mulberry32(20261129);
const hex = (n, r = R) => Array.from({ length: n }, () => '0123456789abcdef'[(r() * 16) | 0]).join('');
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const b64 = (n, r = R) => Array.from({ length: n }, () => B64[(r() * 64) | 0]).join('');


// ───────────────────────── i18n ─────────────────────────
const LANG = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'zh';
const T = {
  zh: {
    title: '光学摆渡', sub: '用二维码视频，在隔离机器之间传文件', note: '示意数据 · 非真实内容',
    pack: '压缩', slice: '切片', encoding: '编码中 …', sent: '发送完成 ✓',
    round1: '第 1 轮 · 接收', round2: '第 2 轮 · 补缺', gaps: '有缺失 → 再播一轮',
    hashok: 'SHA-256  一致 ✓', hashnote: '（示意哈希，非真实）',
    caps: ['两台机器，没有网络，没有线缆。', '先压缩，再切成 N 个小分片，每片自带编号和校验码。',
      '每个分片编码成一张二维码，连起来就是一段视频。', '屏幕播放，普通摄像头直接拍下来。',
      '逐帧识别、逐片校验；读错的帧直接丢弃，不会污染数据。', '重复播放几轮，缺的片自动补齐；最后用哈希核对，一字不差。'],
    chaps: ['隔离', '打包 · 切片', '编码', '拍摄', '解码 · 校验', '重组 · 验证', '总结'],
    end: ['逐片校验', '冗余补缺', '端到端哈希'],
  },
  en: {
    title: 'OPTICAL FERRY', sub: 'Moving files across an air gap with QR-code video', note: 'SAMPLE DATA · NOT REAL CONTENT',
    pack: 'PACK', slice: 'SLICE', encoding: 'ENCODING …', sent: 'SENT ✓',
    round1: 'PASS 1 · RECEIVING', round2: 'PASS 2 · FILLING GAPS', gaps: 'gaps found → play it again',
    hashok: 'SHA-256  MATCH ✓', hashnote: '(sample hash, not real)',
    caps: ['Two machines. No network. No cable.', 'Compress, then slice into N chunks, each with an index and a checksum.',
      'Each chunk becomes a QR code. Together, they become a video.', 'Play it on screen. Record it with an ordinary camera.',
      'Read every frame, verify every chunk. Bad reads are simply dropped.', 'Replay to fill the gaps, then confirm with a hash: bit-perfect.'],
    chaps: ['AIR GAP', 'PACK · SLICE', 'ENCODE', 'CAPTURE', 'DECODE · VERIFY', 'REBUILD · CONFIRM', 'RECAP'],
    end: ['Verify every chunk', 'Repeat to fill gaps', 'Hash end to end'],
  },
}[LANG];

// ───────────────────────── renderer / composer ─────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02040a);
scene.fog = new THREE.FogExp2(0x02040a, 0.028);
const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 200);

const composer = new EffectComposer(renderer);
composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.6, 0.5, 0.62);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finalPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uT; uniform vec2 uRes; varying vec2 vUv;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){
      vec2 c=vUv-.5; float d=dot(c,c); vec2 off=c*d*0.014;
      vec3 col=vec3(texture2D(tDiffuse,vUv+off).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-off).b);
      col*=1.-smoothstep(.12,.8,d*1.7)*.6;
      col+=(h(vUv*uRes+fract(uT)*91.)-.5)*0.03;
      gl_FragColor=vec4(col,1.);
    }`,
});
composer.addPass(finalPass);

// ───────────────────────── lights / backdrop ─────────────────────────
scene.add(new THREE.AmbientLight(0x1a2a44, 0.9));
const keyL = new THREE.DirectionalLight(0xbfe6ff, 0.9); keyL.position.set(3, 8, 8); scene.add(keyL);
const lightS = new THREE.PointLight(0x00e5ff, 90, 22); lightS.position.set(-4.6, 3.2, 2.2); scene.add(lightS);
const lightR = new THREE.PointLight(0xff3df2, 70, 22); lightR.position.set(4.6, 3.2, 2.2); scene.add(lightR);

// floor grid
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2),
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vP;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',
    fragmentShader: `varying vec3 vP;
      void main(){
        vec2 q=vP.xz*0.5; vec2 g=abs(fract(q-0.5)-0.5)/fwidth(q);
        float l=1.-min(min(g.x,g.y),1.);
        float d=length(vP.xz-vec2(0.,0.5));
        float fade=exp(-d*0.055);
        float big=1.-min(min(abs(fract(q*0.2-0.5)-0.5).x/fwidth(q.x*0.2),abs(fract(q*0.2-0.5)-0.5).y/fwidth(q.y*0.2)),1.);
        vec3 c=mix(vec3(0.0,0.45,0.75),vec3(0.9,0.25,0.95),smoothstep(-6.,6.,vP.x));
        float a=(l*0.55+big*0.9)*fade;
        gl_FragColor=vec4(c*a*1.2,a);
      }`,
  }));
scene.add(floor);

// far glow wall
const wall = new THREE.Mesh(new THREE.PlaneGeometry(120, 50), new THREE.ShaderMaterial({
  depthWrite: false, fog: false,
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 vUv;
    void main(){ vec2 c=vUv-vec2(.5,.38); float d=length(c*vec2(1.,1.6));
      vec3 col=mix(vec3(0.0,0.08,0.16),vec3(0.18,0.0,0.22),smoothstep(.1,.9,vUv.x));
      float g=exp(-d*4.2); gl_FragColor=vec4(col*g*1.15+vec3(0.004,0.008,0.016),1.); }`,
}));
wall.position.set(0, 14, -30); scene.add(wall);

// dust
const DN = 1600; const dpos = new Float32Array(DN * 3), dseed = new Float32Array(DN);
for (let i = 0; i < DN; i++) {
  dpos[i * 3] = (R() - .5) * 40; dpos[i * 3 + 1] = R() * 9; dpos[i * 3 + 2] = (R() - .5) * 26 - 2; dseed[i] = R();
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dseed, 1));
const dustMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uT: { value: 0 } },
  vertexShader: `uniform float uT; attribute float aSeed; varying float vA;
    void main(){ vec3 p=position; float s=aSeed*6.2831;
      p.x+=sin(uT*.17+s)*.8; p.y+=sin(uT*.23+s*1.7)*.6+uT*.05*aSeed; p.y=mod(p.y,9.); p.z+=cos(uT*.13+s)*.8;
      vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
      gl_PointSize=(1.2+aSeed*2.6)*(26./-mv.z); vA=.25+.55*aSeed; }`,
  fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.0,d)*vA;
      gl_FragColor=vec4(vec3(.45,.8,1.)*a,a); }`,
});
scene.add(new THREE.Points(dustGeo, dustMat));

// ───────────────────────── canvas helpers ─────────────────────────
const MONO = '600 22px ui-monospace, Menlo, "SF Mono", monospace';
const CN = '600 26px "PingFang SC", "Hiragino Sans GB", sans-serif';
function mkCanvasTex(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { c, ctx: c.getContext('2d'), tex };
}
function makeQR(text) {
  const q = qrcode(0, 'L'); q.addData(text); q.make();
  const n = q.getModuleCount(); const m = [];
  for (let y = 0; y < n; y++) { const row = []; for (let x = 0; x < n; x++) row.push(q.isDark(y, x)); m.push(row); }
  return m;
}
const QRS = Array.from({ length: 8 }, (_, i) => makeQR(`QR1|${i * 37 + 11}/N|${hex(8)}|${b64(150)}`));
function drawQR(ctx, m, x, y, s, light = '#9fb6cc', dark = '#04060c') {
  const n = m.length, cell = s / (n + 4);
  ctx.fillStyle = light; ctx.fillRect(x, y, s, s);
  ctx.fillStyle = dark;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++)
    if (m[j][i]) ctx.fillRect(x + (i + 2) * cell, y + (j + 2) * cell, Math.ceil(cell), Math.ceil(cell));
}
const qrTex = QRS.map(m => { const o = mkCanvasTex(320, 320); drawQR(o.ctx, m, 0, 0, 320); o.tex.needsUpdate = true; return o.tex; });

function textSprite(lines, w = 420, h = 110, color = '#7fe9ff', scale = 0.0042) {
  const o = mkCanvasTex(w, h); const { ctx } = o;
  ctx.fillStyle = 'rgba(2,10,20,.72)'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.strokeRect(1, 1, w - 2, h - 2);
  ctx.fillStyle = color; ctx.font = '600 21px ui-monospace, Menlo, monospace'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, 16, (h / (lines.length + 1)) * (i + 1)));
  o.tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: o.tex, transparent: true, depthWrite: false, opacity: 0 }));
  sp.scale.set(w * scale, h * scale, 1);
  return sp;
}
function glyphSprite(kind) {
  const o = mkCanvasTex(128, 128); const { ctx } = o;
  const col = kind === 'ok' ? '#2dffa8' : '#ff3d5a';
  ctx.strokeStyle = col; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.arc(64, 64, 50, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  if (kind === 'ok') { ctx.moveTo(38, 66); ctx.lineTo(58, 86); ctx.lineTo(92, 44); }
  else { ctx.moveTo(44, 44); ctx.lineTo(84, 84); ctx.moveTo(84, 44); ctx.lineTo(44, 84); }
  ctx.stroke(); o.tex.needsUpdate = true;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: o.tex, transparent: true, depthWrite: false, opacity: 0 }));
  sp.scale.set(0.5, 0.5, 1); return sp;
}

// ───────────────────────── monitors ─────────────────────────
const SY = 2.35;
function makeMonitor(accent, x, yaw) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x0b0f18, metalness: 0.85, roughness: 0.32 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.8, 0.16), metal));
  g.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(4.5, 2.8, 0.16)), new THREE.LineBasicMaterial({ color: accent })));
  const o = mkCanvasTex(640, 400);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.625), new THREE.MeshBasicMaterial({ map: o.tex }));
  screen.position.z = 0.085; g.add(screen);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.95, 16), metal); neck.position.y = -1.85; g.add(neck);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.08, 40), metal); base.position.y = -2.3; g.add(base);
  g.position.set(x, SY, 0); g.rotation.y = yaw; scene.add(g);
  return { g, ...o };
}
const SND = makeMonitor(0x00e5ff, -4.6, 0.45);
const RCV = makeMonitor(0xff3df2, 4.6, -0.45);

// ───────────────────────── optical link (cubes) ─────────────────────────
const LN = 30, link = [];
const linkCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-3.0, SY + 0.1, 0.6), new THREE.Vector3(0, SY + 1.3, 1.1), new THREE.Vector3(3.0, SY + 0.1, 0.6));
for (let k = 0; k < LN; k++) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0 }));
  m.position.copy(linkCurve.getPoint(k / (LN - 1))); scene.add(m); link.push(m);
}
const brokenMark = glyphSprite('bad'); brokenMark.position.set(0, SY + 1.5, 1.1); brokenMark.scale.set(0.9, 0.9, 1); scene.add(brokenMark);

// ───────────────────────── file block / slabs ─────────────────────────
const BLK = new THREE.Vector3(0, 2.0, 0);
const blockG = new THREE.Group(); blockG.position.copy(BLK); scene.add(blockG);
const blockMat = new THREE.MeshStandardMaterial({ color: 0x072636, emissive: 0x00c8ff, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.25 });
const core = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), blockMat); blockG.add(core);
const coreEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)), new THREE.LineBasicMaterial({ color: 0x9ff6ff }));
blockG.add(coreEdges);
const NS = 16, slabs = [], labels = [];
const slabGeo = new THREE.BoxGeometry(1, 1, 1 / NS * 0.78);
const slabEdgeGeo = new THREE.EdgesGeometry(slabGeo);
for (let i = 0; i < NS; i++) {
  const m = new THREE.Mesh(slabGeo, new THREE.MeshStandardMaterial({ color: 0x072636, emissive: 0x00c8ff, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.25, transparent: true }));
  m.add(new THREE.LineSegments(slabEdgeGeo, new THREE.LineBasicMaterial({ color: 0x9ff6ff, transparent: true })));
  m.visible = false; blockG.add(m); slabs.push(m);
  const sp = textSprite([`#${String(i + 1).padStart(2, '0')} / N`, `crc ${hex(8)}`, b64(18)], 330, 96, i % 2 ? '#ff9af4' : '#7fe9ff', 0.0052);
  scene.add(sp); labels.push(sp);
}
const laser = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), new THREE.MeshBasicMaterial({ color: 0xff3df2, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
laser.rotation.y = Math.PI / 2; blockG.add(laser);
const shock = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 96), new THREE.MeshBasicMaterial({ color: 0x2dffa8, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
scene.add(shock);

// ───────────────────────── QR cards (scene 3) ─────────────────────────
const NC = 44, cards = [];
const cardCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 2.0, 0), new THREE.Vector3(-1.1, 3.5, 0.9),
  new THREE.Vector3(-2.9, 3.1, 1.3), new THREE.Vector3(-4.2, 2.45, 0.6), new THREE.Vector3(-4.52, 2.36, 0.22)]);
for (let j = 0; j < NC; j++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: qrTex[j % 8], transparent: true, side: THREE.DoubleSide, opacity: 0 }));
  m.visible = false; scene.add(m); cards.push(m);
}

// ───────────────────────── camera device + cone ─────────────────────────
const CAMP = new THREE.Vector3(-1.5, 2.3, 2.7);
const SCRC = new THREE.Vector3(-4.55, SY, 0.12);
const camDev = new THREE.Group(); camDev.position.copy(CAMP); scene.add(camDev);
{
  const metal = new THREE.MeshStandardMaterial({ color: 0x1a2030, metalness: 0.9, roughness: 0.25 });
  camDev.add(new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 1.0), metal));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.45, 32).rotateX(Math.PI / 2), metal); lens.position.z = 0.7; camDev.add(lens);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.18, 32), new THREE.MeshBasicMaterial({ color: 0x66e9ff })); glass.position.z = 0.93; camDev.add(glass);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 12, 48), new THREE.MeshBasicMaterial({ color: 0x00e5ff })); ring.position.z = 0.93; camDev.add(ring);
  camDev.userData.led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 16), new THREE.MeshBasicMaterial({ color: 0xff2a3d }));
  camDev.userData.led.position.set(0.3, 0.2, 0.52); camDev.add(camDev.userData.led);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.3, 8), metal); leg.position.set(0, -0.9, 0.1); camDev.add(leg);
  camDev.lookAt(SCRC);
}
const coneLen = CAMP.distanceTo(SCRC);
const cone = new THREE.Mesh(
  new THREE.ConeGeometry(1.55, coneLen, 40, 1, true).translate(0, -coneLen / 2, 0).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
cone.position.copy(CAMP).add(new THREE.Vector3(0, 0, 0)); cone.lookAt(SCRC); scene.add(cone);

// ───────────────────────── decode frames (scene 5) ─────────────────────────
const NF = 40, frames = [];
const flyCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-1.3, 2.3, 2.9), new THREE.Vector3(0.1, 3.2, 2.6),
  new THREE.Vector3(1.7, 2.6, 1.8), new THREE.Vector3(3.2, 2.4, 1.1), new THREE.Vector3(4.3, 2.3, 0.5)]);
const GATE = flyCurve.getPoint(0.5);
const gate = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.03, 12, 64), new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0 }));
gate.position.copy(GATE); gate.rotation.y = Math.PI / 2 - 0.5; scene.add(gate);
const BAD = new Set([4, 13, 22, 31]);
const okTex = glyphSprite('ok'), badTex = glyphSprite('bad');
for (let i = 0; i < NF; i++) {
  const grp = new THREE.Group(); grp.visible = false;
  const mat = new THREE.MeshBasicMaterial({ map: qrTex[i % 8], transparent: true, side: THREE.DoubleSide, opacity: 0 });
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), mat); grp.add(card);
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.035), new THREE.MeshBasicMaterial({ color: 0x2dffa8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  scan.position.z = 0.01; grp.add(scan);
  const mark = (BAD.has(i) ? badTex : okTex).clone();
  mark.material = mark.material.clone(); mark.position.set(0, 0.75, 0.02); mark.scale.set(0.42, 0.42, 1); grp.add(mark);
  scene.add(grp); frames.push({ grp, mat, scan, mark, bad: BAD.has(i), s: 43.2 + i * 0.34 });
}

// ───────────────────────── reassembled block + burst ─────────────────────────
const OUTP = new THREE.Vector3(2.7, 2.1, 1.5);
const outG = new THREE.Group(); scene.add(outG);
outG.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x083a2a, emissive: 0x2dffa8, emissiveIntensity: 1.0, metalness: 0.6, roughness: 0.25 })));
outG.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)), new THREE.LineBasicMaterial({ color: 0xc8ffe8 })));
outG.visible = false;
const BN = 360, bpos = new Float32Array(BN * 3), bdir = [];
for (let i = 0; i < BN; i++) { const a = R() * Math.PI * 2, b = Math.acos(2 * R() - 1), sp = 0.6 + R() * 2.2; bdir.push([Math.sin(b) * Math.cos(a) * sp, Math.sin(b) * Math.sin(a) * sp, Math.cos(b) * sp]); }
const burstGeo = new THREE.BufferGeometry(); burstGeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
const burst = new THREE.Points(burstGeo, new THREE.PointsMaterial({ color: 0x9fffd8, size: 0.05, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
burst.frustumCulled = false; scene.add(burst);

// ───────────────────────── screens ─────────────────────────
const CELLC = 24, CELLR = 12, NCELL = CELLC * CELLR;
const order = Array.from({ length: NCELL }, (_, i) => i);
{ const r = mulberry32(77); for (let i = NCELL - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0;[order[i], order[j]] = [order[j], order[i]]; } }
const rank = new Array(NCELL); order.forEach((c, k) => { rank[c] = k; });
const EXHASH = hex(64, mulberry32(4242));
const termLines = ['$ pack --offline', '> payload sealed', '> network: NONE', '> usb: DISABLED', '> waiting for operator …'];

function drawSender(t) {
  const { ctx } = SND, w = 640, h = 400;
  ctx.fillStyle = '#04080f'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(0,229,255,.25)'; ctx.lineWidth = 2; ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.font = MONO; ctx.textBaseline = 'top';
  if (t < 19.5) {
    ctx.fillStyle = '#ff5a6e'; ctx.fillText('● ISOLATED  (no network)', 28, 24);
    if (t < 9) {
      const n = Math.floor(clamp(t / 6.5) * termLines.length * 1.0);
      ctx.fillStyle = '#7fe9ff';
      for (let i = 0; i < Math.min(n + 1, termLines.length); i++) ctx.fillText(termLines[i], 28, 80 + i * 40);
      if (Math.floor(t * 2) % 2 === 0) { ctx.fillStyle = '#7fe9ff'; ctx.fillRect(28, 80 + Math.min(n + 1, termLines.length) * 40, 14, 24); }
    } else {
      ctx.fillStyle = '#7fe9ff'; ctx.font = CN; ctx.fillText(T.pack, 28, 70); ctx.fillText(T.slice, 28, 150);
      ctx.fillStyle = '#10243a'; ctx.fillRect(120, 78, 480, 22); ctx.fillRect(120, 158, 480, 22);
      ctx.fillStyle = '#00e5ff'; ctx.fillRect(120, 78, 480 * sm(9, 10.8, t), 22);
      ctx.fillStyle = '#ff3df2'; ctx.fillRect(120, 158, 480 * sm(11, 13.5, t), 22);
      const gx = 120, gy = 230, cs = 36;
      for (let i = 0; i < 16; i++) {
        const on = t > 11.2 + i * 0.12;
        ctx.fillStyle = on ? (i % 2 ? '#ff7af0' : '#44eaff') : '#0e1e30';
        ctx.fillRect(gx + (i % 8) * (cs + 8), gy + Math.floor(i / 8) * (cs + 8), cs, cs);
      }
    }
  } else if (t < 22) {
    ctx.fillStyle = '#7fe9ff'; ctx.font = CN; ctx.fillText(T.encoding, 28, 28);
    const k = Math.floor(t * 8) % 8; drawQR(ctx, QRS[k], 200, 80, 250);
  } else if (t < 58.8) {
    drawQR(ctx, QRS[Math.floor(t * 10) % 8], 120, 8, 384, '#9fb6cc');
    ctx.fillStyle = '#7fe9ff'; ctx.font = '600 18px ui-monospace, Menlo, monospace';
    ctx.fillText('PLAY  10 fps  ↻', 520, 20);
  } else {
    ctx.fillStyle = '#2dffa8'; ctx.font = CN; ctx.textAlign = 'center'; ctx.fillText(T.sent, 320, 170); ctx.textAlign = 'left';
  }
  SND.tex.needsUpdate = true;
}

function drawReceiver(t) {
  const { ctx } = RCV, w = 640, h = 400;
  ctx.fillStyle = '#080410'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(255,61,242,.28)'; ctx.lineWidth = 2; ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.textBaseline = 'top';
  if (t < 43.4) {
    ctx.fillStyle = '#ff9af4'; ctx.font = MONO; ctx.fillText(t < 30 ? 'NO SIGNAL' : 'WAITING FOR FRAMES …', 28, 24);
    const y = 60 + ((t * 70) % 300); ctx.fillStyle = 'rgba(255,61,242,.18)'; ctx.fillRect(14, y, w - 28, 6);
    ctx.fillStyle = 'rgba(255,61,242,.08)'; for (let i = 0; i < 9; i++) ctx.fillRect(40, 70 + i * 32, 560 * (0.3 + 0.5 * ((i * 37) % 10) / 10), 4);
  } else if (t < 59.2) {
    const round2 = t >= 55.2;
    const f1 = clamp((t - 44.6) / 9.2), f2 = sm(55.6, 58.6, t);
    const lit1 = Math.floor(f1 * 0.92 * NCELL), litAll = lit1 + Math.floor(f2 * (NCELL - Math.floor(0.92 * NCELL)));
    const pct = Math.round(100 * (round2 ? litAll : lit1) / NCELL);
    ctx.fillStyle = '#ffb3f7'; ctx.font = CN; ctx.fillText(round2 ? T.round2 : T.round1, 28, 18);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 30px ui-monospace, Menlo, monospace'; ctx.fillText(`${pct}%`, 520, 16);
    const gx = 40, gy = 70, cw = 23.5, ch = 24;
    for (let c = 0; c < NCELL; c++) {
      const col = c % CELLC, row = Math.floor(c / CELLC), rk = rank[c];
      const x = gx + col * cw, y = gy + row * ch;
      const missing = rk >= Math.floor(0.92 * NCELL);
      let lit = rk < lit1;
      let fill = lit ? '#2aa9c8' : '#150f24';
      if (missing) {
        const idx = rk - Math.floor(0.92 * NCELL), nmiss = NCELL - Math.floor(0.92 * NCELL);
        const sw = f2 * nmiss;
        if (round2 && idx < sw) fill = idx > sw - 3 ? '#d070c8' : '#2aa9c8';
        else { fill = '#1a0e1e'; }
      }
      ctx.fillStyle = fill; ctx.fillRect(x, y, cw - 3, ch - 3);
      if (missing && fill === '#1a0e1e' && t > 53.6) { ctx.strokeStyle = '#ff3d5a'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.5, y + 0.5, cw - 4, ch - 4); }
    }
    if (t > 53.8 && t < 55.4) { ctx.fillStyle = '#ff7a8c'; ctx.font = '600 20px "PingFang SC", sans-serif'; ctx.fillText(T.gaps, 28, 366); }
  } else {
    const k = sm(59.2, 60.6, t);
    ctx.fillStyle = '#2dffa8'; ctx.font = '700 28px "PingFang SC", sans-serif'; ctx.fillText(T.hashok, 28, 30);
    ctx.font = '600 20px ui-monospace, Menlo, monospace'; ctx.fillStyle = '#9ff6d0';
    const n = Math.floor(k * 64 + sm(60.6, 62, t) * 0);
    const shown = EXHASH.slice(0, n).padEnd(64, '·');
    ctx.fillText(shown.slice(0, 32), 28, 110); ctx.fillText(shown.slice(32), 28, 144);
    ctx.fillStyle = '#7a9fb0'; ctx.font = '600 16px "PingFang SC", sans-serif'; ctx.fillText(T.hashnote, 28, 186);
    ctx.fillStyle = '#2dffa8'; ctx.fillRect(250, 240, 140, 100);
    ctx.fillStyle = '#04120c'; ctx.font = '700 40px ui-monospace, Menlo, monospace'; ctx.fillText('FILE', 276, 276);
  }
  RCV.tex.needsUpdate = true;
}

// ───────────────────────── camera path ─────────────────────────
const KF = [
  [0,   [-1.5, 3.0, 13.0], [0, 2.2, 0]],
  [7,   [0.4, 2.8, 7.5],   [0, 2.1, 0]],
  [11,  [3.2, 3.0, 5.2],   [0, 2.0, 0]],
  [14.5, [-2.4, 2.4, 4.6], [0, 2.0, 0]],
  [18,  [0.2, 2.6, 6.0],   [-1, 2.1, 0]],
  [24,  [-1.0, 2.9, 5.6],  [-3.0, 2.3, 0.6]],
  [30,  [-2.8, 3.0, 6.2],  [-3.0, 2.3, 1.3]],
  [36,  [-3.6, 2.7, 5.0],  [-3.0, 2.3, 1.2]],
  [42,  [0.6, 3.0, 7.6],   [1.5, 2.2, 1.0]],
  [48,  [4.6, 2.6, 7.0],   [3.2, 2.2, 0.8]],
  [55,  [2.2, 3.0, 7.4],   [2.6, 2.2, 0.6]],
  [61,  [0.8, 2.6, 6.0],   [2.4, 2.2, 1.4]],
  [65,  [0.0, 3.0, 10.0],  [0, 2.2, 0.4]],
  [72,  [0.0, 3.4, 13.5],  [0, 2.1, 0]],
];
const posCurve = new THREE.CatmullRomCurve3(KF.map(k => new THREE.Vector3(...k[1])), false, 'catmullrom', 0.5);
const lookCurve = new THREE.CatmullRomCurve3(KF.map(k => new THREE.Vector3(...k[2])), false, 'catmullrom', 0.5);
function camParam(t) {
  let i = 0; while (i < KF.length - 2 && t >= KF[i + 1][0]) i++;
  const u = clamp((t - KF[i][0]) / (KF[i + 1][0] - KF[i][0]));
  const e = u * u * (3 - 2 * u) * 0.5 + u * 0.5; // gentle ease, keeps motion continuous
  return (i + e) / (KF.length - 1);
}

// ───────────────────────── DOM overlay ─────────────────────────
const $ = id => document.getElementById(id);
const CAPS = [[4.3, 7.4], [8.0, 17.6], [19.0, 29.6], [31.0, 41.6], [43.0, 54.4], [56.0, 64.6]].map((w, i) => [...w, T.caps[i]]);
const CHAPS = [4.3, 7.3, 18.3, 30.3, 42.3, 55.3, 65.3].map((a, i) => [a, String(i + 1).padStart(2, '0'), T.chaps[i]]);

document.documentElement.lang = LANG === 'en' ? 'en' : 'zh-CN';
document.querySelector('#hero h1').textContent = T.title;
document.querySelector('#hero p').textContent = T.sub;
$('note').textContent = T.note;
(() => {
  const unit = 'github.com/eust-w/qr-airgap-transfer';
  const row = (unit + ' · ').repeat(11);
  const wm = $('wm');
  for (let i = 0; i < 26; i++) {
    const d = document.createElement('div');
    d.className = 'wmrow';
    d.textContent = row;
    d.style.marginLeft = (i % 2 ? -130 : 0) + 'px'; // brick offset
    wm.appendChild(d);
  }
})();
['e1', 'e2', 'e3'].forEach((id, i) => { $(id).innerHTML = `<i>0${i + 1}</i>${T.end[i]}`; });
if (LANG === 'en') {
  document.querySelector('#hero h1').style.letterSpacing = '.16em';
  document.querySelector('#hero h1').style.paddingLeft = '.16em';
  document.querySelector('#hero p').style.letterSpacing = '.08em';
  $('cap').style.letterSpacing = '.01em'; $('cap').style.fontSize = '40px';
  ['e1', 'e2', 'e3'].forEach(id => { $(id).style.letterSpacing = '.04em'; $(id).style.paddingLeft = '0'; $(id).style.fontSize = '76px'; });
}
function overlay(t) {
  $('hero').style.opacity = win(t, 0.5, 4.3, 0.8);
  let ca = 0, ct = '';
  for (const [a, b, s] of CAPS) { const o = win(t, a, b, 0.5); if (o > ca) { ca = o; ct = s; } }
  $('cap').style.opacity = ca; if (ct) $('capT').textContent = ct;
  let ho = 0;
  CHAPS.forEach(([a, n, s], i) => { const b = a + 3.2; const o = win(t, a, b, 0.5); if (o > ho) { ho = o; $('chapN').textContent = `CHAPTER ${n}`; $('chapT').textContent = s; } });
  $('chap').style.opacity = ho;
  $('note').style.opacity = 0.75 * sm(0.4, 1.2, t);
  $('wm').style.opacity = 0.075 * sm(0.4, 1.3, t);
  const hudv = $('hud'); hudv.style.opacity = 0.7 * sm(0.4, 1.2, t);
  const mm = Math.floor(t / 60), ss = Math.floor(t % 60), ff = Math.floor((t % 1) * 30);
  hudv.textContent = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}:${String(ff).padStart(2, '0')}`;
  $('end').style.opacity = sm(65.6, 66.8, t) * (1 - sm(70.4, 71.4, t));
  [['e1', 66.0], ['e2', 67.5], ['e3', 69.0]].forEach(([id, a]) => {
    const e = $(id); const o = sm(a, a + 0.8, t); e.style.opacity = o; e.style.transform = `translateY(${(1 - o) * 26}px)`;
    e.style.textShadow = `0 0 ${18 + 22 * o}px rgba(0,229,255,${0.4 + 0.4 * o})`;
  });
  $('endcredit').style.opacity = sm(68.4, 69.6, t) * (1 - sm(70.4, 71.4, t));
  $('fade').style.opacity = clamp(1 - sm(0, 1.3, t) + sm(70.7, 72, t));
}

// ───────────────────────── per-frame update ─────────────────────────
const tmp = new THREE.Vector3();
function update(t) {
  dustMat.uniforms.uT.value = t; finalPass.uniforms.uT.value = t;
  // camera + handheld drift
  const pp = camParam(t);
  camera.position.copy(posCurve.getPoint(pp));
  camera.position.x += Math.sin(t * 0.7) * 0.05; camera.position.y += Math.sin(t * 0.53) * 0.04;
  camera.lookAt(lookCurve.getPoint(pp));
  camera.fov = 40 - 3 * sm(24, 30, t) + 3 * sm(60, 66, t); camera.updateProjectionMatrix();

  // lights breathe
  lightS.intensity = 70 + 25 * Math.sin(t * 1.3); lightR.intensity = 55 + 20 * Math.sin(t * 1.1 + 1.2);
  bloom.strength = 0.7 + 0.12 * Math.sin(t * 0.9);

  drawSender(t); drawReceiver(t);

  // optical link
  const linkVis = Math.max(win(t, 0.8, 8.2, 0.9), sm(64.5, 66.5, t));
  link.forEach((m, k) => {
    const u = k / (LN - 1); let o = linkVis;
    if (t < 8.5) {
      const half = u < 0.46 ? 1 : (u > 0.54 ? 0.0 : 0);
      const flick = 0.55 + 0.45 * Math.sin(t * 17 + k * 2.3) * Math.sin(t * 5 + k);
      const spark = u > 0.54 ? (Math.sin(t * 23 + k * 7) > 0.93 ? 0.8 : 0) : 0;
      o *= (half * flick + spark) * sm(0.8, 2.2, t);
    } else {
      const pulse = 0.55 + 0.45 * Math.sin((u * 6 - t * 3.5) * 2);
      o *= pulse;
    }
    m.material.opacity = clamp(o); m.scale.setScalar(0.8 + 0.5 * o);
    m.material.color.setHex(t > 64 ? 0x2dffa8 : 0x00e5ff);
  });
  brokenMark.material.opacity = win(t, 3.4, 7.6, 0.7) * (0.6 + 0.4 * Math.sin(t * 9));

  // block, compress, slice
  const blockVis = win(t, 7.4, 19.4, 0.9);
  blockG.visible = blockVis > 0.01;
  const sc = 1.55 - 0.7 * eo((t - 9.0) / 1.6) + 0.05 * Math.sin(t * 6) * sm(9, 9.5, t) * (1 - sm(10.5, 10.8, t));
  const spin = t * 0.45;
  blockG.rotation.y = spin * (1 - sm(11, 12, t)) + 0.5 * sm(11, 12, t);
  blockG.scale.setScalar(sc * (0.2 + 0.8 * eo((t - 7.4) / 1.0)) * blockVis);
  const sliced = t >= 10.8;
  core.visible = coreEdges.visible = !sliced;
  const sweep = clamp((t - 10.8) / 1.4), gap = eo((t - 11.4) / 2.2);
  const convert = (i) => clamp((t - (17.6 + i * 0.06)) / 0.4);
  slabs.forEach((m, i) => {
    m.visible = sliced;
    const base = (i - (NS - 1) / 2) / NS;
    m.position.z = base * (1 + gap * 2.4);
    m.rotation.y = base * 0.9 * gap;
    const ap = clamp(sweep * 1.2 - i / NS * 0.2);
    const out = convert(i);
    m.material.opacity = ap * (1 - out); m.children[0].material.opacity = ap * (1 - out);
    m.material.emissiveIntensity = 0.4 + 1.0 * Math.exp(-Math.abs(t - (10.9 + i * 0.07)) * 4);
    m.scale.set(1 - 0.35 * out, 1 - 0.35 * out, 1);
  });
  laser.material.opacity = sliced ? 0.55 * (1 - sm(11.2, 12.2, t)) * (0.6 + 0.4 * Math.sin(t * 40)) : 0;
  laser.position.z = lerp(-0.6, 0.6, sweep);
  blockMat.emissiveIntensity = 0.42 + 1.3 * Math.exp(-Math.abs(t - 10.8) * 5) + 0.08 * Math.sin(t * 3);
  labels.forEach((sp, i) => {
    const world = new THREE.Vector3(0, 0, (i - (NS - 1) / 2) / NS * (1 + gap * 2.4)).applyMatrix4(blockG.matrixWorld);
    const side = i % 2 ? 1 : -1;
    sp.position.set(world.x + side * (1.9 + 0.1 * (i % 3)), world.y + 0.5 + ((i * 0.37) % 1) * 0.6, world.z);
    sp.material.opacity = win(t, 12.6 + i * 0.12, 16.9 + i * 0.03, 0.5) * 0.95;
  });

  // QR cards
  cards.forEach((m, j) => {
    const s0 = 18.4 + j * 0.24, u = (t - s0) / 2.4;
    m.visible = u > 0 && u < 1.02;
    if (!m.visible) return;
    const p = cardCurve.getPoint(eo(clamp(u)) * 0.75 + clamp(u) * 0.25);
    const startOff = j < NS ? new THREE.Vector3(0, 0, (j - (NS - 1) / 2) / NS * 3.4) : new THREE.Vector3();
    m.position.copy(p).addScaledVector(startOff, 1 - sm(0, 0.35, u));
    const grow = sm(0, 0.18, u); const size = lerp(0.2, 1.05, grow) * (1 - 0.35 * sm(0.78, 1, u));
    m.scale.set(size, size, 1);
    m.rotation.set(0.15 * Math.sin(u * 5 + j), -0.55 + 0.7 * sm(0.45, 1, u), 0.12 * Math.sin(u * 3 + j));
    m.material.opacity = sm(0, 0.12, u) * (1 - sm(0.9, 1, u));
  });

  // camera device
  const camVis = sm(27.4, 28.8, t);
  camDev.visible = camVis > 0.01; camDev.scale.setScalar(camVis);
  camDev.userData.led.visible = Math.floor(t * 2) % 2 === 0 && t > 31;
  cone.material.opacity = (sm(30, 31.5, t) * (1 - sm(54.5, 56, t))) * (0.07 + 0.03 * Math.sin(t * 31));
  cone.visible = cone.material.opacity > 0.001;

  // decode frames
  const gateO = win(t, 42.6, 58.4, 0.8); gate.material.opacity = 0.9 * gateO; gate.rotation.z = t * 0.8;
  gate.scale.setScalar(1 + 0.04 * Math.sin(t * 8));
  frames.forEach(f => {
    const u = (t - f.s) / 2.3;
    f.grp.visible = u > 0 && u < 1;
    if (!f.grp.visible) return;
    const e = eo(u) * 0.55 + u * 0.45;
    f.grp.position.copy(flyCurve.getPoint(e));
    f.grp.rotation.set(0, -0.3 - 0.3 * u, 0);
    let op = sm(0, 0.08, u), s = 1, tint = new THREE.Color(1, 1, 1);
    const afterGate = sm(0.5, 0.62, u);
    if (f.bad) {
      tint.lerp(new THREE.Color(1, 0.18, 0.28), afterGate);
      f.grp.position.y -= 1.6 * Math.pow(clamp((u - 0.55) / 0.45), 2);
      f.grp.position.x -= 0.7 * clamp((u - 0.55) / 0.45);
      f.grp.rotation.z = 0.9 * clamp((u - 0.55) / 0.45);
      op *= 1 - sm(0.8, 1, u);
    } else {
      tint.lerp(new THREE.Color(0.4, 1, 0.75), afterGate * 0.55);
      s = 1 - 0.7 * sm(0.86, 1, u); op *= 1 - sm(0.95, 1, u);
    }
    f.grp.scale.setScalar(s); f.mat.color.copy(tint); f.mat.opacity = op;
    const scanP = clamp((u - 0.4) / 0.2);
    f.scan.material.opacity = scanP > 0 && scanP < 1 ? 0.9 : 0;
    f.scan.position.y = lerp(0.46, -0.46, scanP);
    f.scan.material.color.setHex(f.bad ? 0xff3d5a : 0x2dffa8);
    f.mark.material.opacity = win(u, 0.5, 0.85, 0.08) * 0.95;
  });

  // reassembled output
  const ot = t - 59.4;
  outG.visible = ot > 0 && t < 66.2;
  if (outG.visible) {
    const up = eo(ot / 2.2);
    outG.position.lerpVectors(new THREE.Vector3(4.2, 2.0, 0.5), OUTP, up);
    outG.scale.setScalar(lerp(0.15, 0.95, up) * (1 - sm(65, 66.2, t)));
    outG.rotation.set(0.2, t * 0.8, 0.1);
  }
  const sh = clamp((t - 59.4) / 2.2); shock.visible = sh > 0 && sh < 1;
  shock.position.copy(OUTP).add(new THREE.Vector3(0, -0.4, 0)); shock.rotation.x = -Math.PI / 2;
  shock.scale.setScalar(0.3 + 5 * eo(sh)); shock.material.opacity = 0.9 * (1 - sh);
  const bt = t - 59.5; burst.visible = bt > 0 && bt < 3;
  if (burst.visible) {
    const arr = burstGeo.attributes.position.array;
    for (let i = 0; i < BN; i++) {
      const k = 1 - Math.exp(-bt * 1.6);
      arr[i * 3] = OUTP.x + bdir[i][0] * k; arr[i * 3 + 1] = OUTP.y + bdir[i][1] * k - 0.15 * bt * bt; arr[i * 3 + 2] = OUTP.z + bdir[i][2] * k;
    }
    burstGeo.attributes.position.needsUpdate = true; burst.material.opacity = 0.9 * (1 - sm(0.4, 3, bt));
  }

  overlay(t);
}

window.renderFrame = t => { update(t); composer.render(); return true; };
window.ready = true;
