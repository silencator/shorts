// "The 30 million dollar goodbye" - 2D code-drawn characters in nine small 3D worlds.
// Contract for render.mjs: window.total, window.renderAt(t, n). Every frame is a pure function of t.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { W, H, clamp, lerp, seg, smooth, easeInOut, easeOut, spring, backOut, halton, hash } from './lib.js';
import { drawChar, CAST, CW, CH } from './characters.js';

// fonts for captions
// caption font: ?font=montserrat | luckiest | bangers | bebas | anton  (render.mjs --font=...)
const FONTS = { montserrat: ['Montserrat', 900, 82, 98, 16], luckiest: ['Luckiest Guy', 400, 84, 100, 16], bangers: ['Bangers', 400, 104, 104, 14], bebas: ['Bebas Neue', 400, 120, 112, 14], anton: ['Anton', 400, 96, 108, 14] };
const CAP = FONTS[new URLSearchParams(location.search).get('font') || 'montserrat'];
for (const [fam, w, file] of [['Montserrat', 900, 'montserrat/files/montserrat-latin-900-normal.woff2'], ['Montserrat', 800, 'montserrat/files/montserrat-latin-800-normal.woff2'],
  ['Luckiest Guy', 400, 'luckiest-guy/files/luckiest-guy-latin-400-normal.woff2'], ['Bangers', 400, 'bangers/files/bangers-latin-400-normal.woff2'],
  ['Bebas Neue', 400, 'bebas-neue/files/bebas-neue-latin-400-normal.woff2'], ['Anton', 400, 'anton/files/anton-latin-400-normal.woff2']]) {
  const f = new FontFace(fam, `url(./node_modules/@fontsource/${file})`, { weight: String(w) }); await f.load(); document.fonts.add(f);
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SHUTTER = 0.5 / 60;   // 180-degree shutter at 60 fps

// ---------- renderer ----------
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: +(new URLSearchParams(location.search).get("msaa") ?? 4) });
const accum = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0907);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.12;
scene.fog = new THREE.Fog(0x1a120c, 9, 26);

const mat = (color, roughness = 0.7, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
function add(geo, material, x = 0, y = 0, z = 0, parent = scene, shadow = true) { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = shadow; parent.add(m); return m; }
function canvasTex(w, h, draw, repeat = [1, 1]) {
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = cv.getContext('2d'); draw(c, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat[0] !== 1 || repeat[1] !== 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

// ---------- the worlds of the film, all built around the origin; one is visible at a time ----------
const rbox = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, r);
const rr = (c, x, y, w, h, r, fill) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); };
const SETS = {};
const mkSet = (name, o) => { const g = new THREE.Group(); g.visible = false; scene.add(g); SETS[name] = { g, bg: 0x000000, fog: [30, 60], hemi: [0xffffff, 0x887766, 0.6], sun: [0xffe6c0, 0.5, [-3, 5, 4]], key: 0xffe8c8, kI: 1, env: 0.2, ...o }; return g; };
const txt = (c, s, x, y, size, col, w = 900, al = 'center') => { c.font = `${w} ${size}px Montserrat`; c.textAlign = al; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y); };
const sign = (g, w, h, px, draw, x, y, z, rough = 0.7) => add(new THREE.PlaneGeometry(w, h), mat(0xffffff, rough, 0, { map: canvasTex(px, Math.round(px * h / w), draw), alphaTest: 0.4, side: THREE.DoubleSide }), x, y, z, g, false);
const grain = (c, w, h, n, col, a, s = 3) => { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${col},${a * hash(i)})`; c.fillRect(hash(i * 3.1) * w, hash(i * 5.7) * h, s, s); } };

// merged little balls, one mesh per colour: flowers, leaves, petals
function balls(g, list, det = 1, rough = 0.75) { const by = {}; for (const [x, y, z, r, col, sx = 1, sy = 1, sz = 1] of list) { const b = new THREE.IcosahedronGeometry(r, det); b.scale(sx, sy, sz); b.translate(x, y, z); (by[col] ??= []).push(b); } for (const col in by) add(mergeGeometries(by[col]), mat(+col, rough), 0, 0, 0, g); }
const PINKS = [0xf6a5bd, 0xfff4ee, 0xf7c9b0, 0xe8809c, 0xfff4ee];
function posy(g, x, y, z, s = 1, seed = 1, pal = PINKS) { const l = []; for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.026 * Math.sqrt(i) * s; l.push([x + Math.cos(a) * r, y + 0.05 * s - 0.004 * i * s, z + Math.sin(a) * r, 0.03 * s * (0.8 + 0.5 * hash(i + seed)), pal[i % pal.length]]); } for (let i = 0; i < 7; i++) { const a = i * 0.9; l.push([x + Math.cos(a) * 0.1 * s, y + 0.0, z + Math.sin(a) * 0.1 * s, 0.032 * s, 0x5f9a4c, 1.3, 0.6, 1]); } balls(g, l); }
function arch(g, x, z, R, H0, seed = 1, pal = PINKS) { const l = [], put = (px, py, i) => { for (let k = 0; k < 3; k++) { const q = i * 3 + k + seed * 31; l.push([px + 0.2 * (hash(q) - 0.5), py + 0.2 * (hash(q * 3) - 0.5), z + 0.2 * (hash(q * 7) - 0.5), 0.05 + 0.05 * hash(q * 11), k === 2 ? 0x5f9a4c : pal[q % pal.length]]); } };
  for (let i = 0; i <= 46; i++) { const a = Math.PI * i / 46; put(x + Math.cos(a) * R, H0 + Math.sin(a) * R, i); } for (let i = 0; i < 18; i++) for (const s of [-1, 1]) put(x + s * R, H0 * i / 18, 100 + i * 2 + s);
  balls(g, l); }
function hedge(g, x, z, w, h, d = 0.5) { const l = []; const n = Math.round(w * h * 34); for (let i = 0; i < n; i++) l.push([x + (hash(i + x) - 0.5) * w, hash(i * 3 + x) * h, z + d / 2 + 0.05 * hash(i * 7), 0.09 + 0.06 * hash(i * 5), [0x3f7d3a, 0x4f8f45, 0x356b33][i % 3], 1, 1, 0.6]); balls(g, l, 0); add(rbox(w, h, d, 0.05), mat(0x3a7036, 0.95), x, h / 2, z, g); }
function tree(g, x, z, s = 1, pal = [0x4f8f45, 0x62a552, 0x3f7d3a]) { add(new THREE.CylinderGeometry(0.09 * s, 0.14 * s, 1.5 * s, 10), mat(0x6b4a30, 0.9), x, 0.75 * s, z, g); const l = []; for (let i = 0; i < 46; i++) { const a = hash(i + x) * 6.283, b = hash(i * 3 + z) * 2 - 1, q = Math.sqrt(1 - b * b); l.push([x + Math.cos(a) * q * 0.75 * s, (2.0 + b * 0.62) * s, z + Math.sin(a) * q * 0.6 * s, (0.24 + 0.14 * hash(i * 7)) * s, pal[i % pal.length]]); } balls(g, l, 1); }
const bulbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 1.0) });
function bulbs(g, pts, dip = 0.35, n = 11) { const l = []; for (let k = 0; k + 1 < pts.length; k++) { const [a, b] = [pts[k], pts[k + 1]], cur = []; for (let i = 0; i <= n; i++) { const u = i / n, p = V(lerp(a[0], b[0], u), lerp(a[1], b[1], u) - dip * 4 * u * (1 - u), lerp(a[2], b[2], u)); cur.push(p); const s = new THREE.SphereGeometry(0.032, 10, 8); s.translate(p.x, p.y - 0.045, p.z); l.push(s); } add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cur), 24, 0.006, 5), mat(0x2a2a2a, 0.8), 0, 0, 0, g, false); } add(mergeGeometries(l), bulbM, 0, 0, 0, g, false); }
const clothM = mat(0xfffaf2, 0.9);
function table(g, x, z, r = 0.55, y = 0.72, runner = 0xf6a5bd) { const ge = new THREE.CylinderGeometry(r, r * 1.12, y, 48, 1); { const p = ge.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.05 * Math.sin(a * 12); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } ge.computeVertexNormals(); } add(ge, clothM, x, y / 2, z, g); add(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.006, 40), mat(runner, 0.9), x, y + 0.003, z, g); }
const glassM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.08, transparent: true, opacity: 0.35 });
function flute(g, x, y, z, col = 0xffb03a) { add(new THREE.CylinderGeometry(0.026, 0.012, 0.11, 14), glassM, x, y + 0.15, z, g, false); add(new THREE.CylinderGeometry(0.021, 0.011, 0.075, 14), mat(col, 0.2, 0, { emissive: col, emissiveIntensity: 0.25 }), x, y + 0.14, z, g, false); add(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 6), glassM, x, y + 0.05, z, g, false); add(new THREE.CylinderGeometry(0.028, 0.028, 0.005, 16), glassM, x, y + 0.004, z, g, false); }
const plateM = mat(0xfbf8f2, 0.22);
function plate(g, x, y, z, r = 0.12) { add(new THREE.CylinderGeometry(r, r * 0.75, 0.014, 32), plateM, x, y + 0.008, z, g); }
function chair(g, x, z, rot = 0, col = 0xf4ead6) { const q = [], b = (w, h, d, px, py, pz) => q.push(new THREE.BoxGeometry(w, h, d).translate(px, py, pz)); for (const s of [-1, 1]) { b(0.03, 0.95, 0.03, s * 0.18, 0.475, -0.18); b(0.03, 0.45, 0.03, s * 0.18, 0.225, 0.18); } b(0.42, 0.04, 0.42, 0, 0.45, 0); for (const y of [0.62, 0.78, 0.92]) b(0.36, 0.035, 0.025, 0, y, -0.18); const m = add(mergeGeometries(q), mat(col, 0.55), x, 0, z, g); m.rotation.y = rot; return m; }
function balloon(g, x, y, z, col, s = 1) { const m = add(new THREE.SphereGeometry(0.17 * s, 24, 18), new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.25, clearcoat: 0.7 }), x, y, z, g); m.scale.y = 1.18; add(new THREE.CylinderGeometry(0.003, 0.003, y, 5), mat(0xffffff, 0.8), x, y / 2, z, g, false); return m; }

// the world outside: a painted panorama all the way round, and a lawn
function outdoor(name, o) {
  const g = mkSet(name, o), pano = canvasTex(2048, 1024, (c, w, h) => {
    const s = c.createLinearGradient(0, 250, 0, 830); o.sky.forEach((k, i) => s.addColorStop(i / (o.sky.length - 1), k)); c.fillStyle = s; c.fillRect(0, 0, w, h);
    if (o.stars) for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + 0.7 * hash(i)})`; c.beginPath(); c.arc(hash(i * 3) * w, 250 + hash(i * 7) * 460, 1 + 1.6 * hash(i * 5), 0, 7); c.fill(); }
    if (o.disc) { const [x, y, r, k] = o.disc, gl = c.createRadialGradient(x, y, r * 0.5, x, y, r * 5); gl.addColorStop(0, k); gl.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gl; c.fillRect(0, 0, w, h); c.fillStyle = k; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    if (o.cloud) { c.fillStyle = o.cloud; for (let i = 0; i < 13; i++) { const x = hash(i * 3 + 1) * w, y = 420 + 260 * hash(i * 7), q = 0.6 + hash(i); for (const dx of [-w, 0, w]) { c.beginPath(); for (let k = 0; k < 6; k++) { const ex = x + dx + (k - 2.5) * 34 * q, ey = y - 14 * q * Math.sin(k * 0.62); c.moveTo(ex + 36 * q, ey); c.ellipse(ex, ey, 36 * q, 24 * q, 0, 0, 6.2832); } c.fill('nonzero'); } } }
    (o.hills || []).forEach((col, k) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 16) c.lineTo(x, 740 + k * 34 - 34 * Math.sin(x / w * 6.283 * (3 + k) + k * 2) - 14 * Math.sin(x / w * 6.283 * (9 + k * 2))); c.lineTo(w, h); c.fill(); });
    if (o.woods) for (let i = 0; i < 150; i++) { c.fillStyle = o.woods[i % o.woods.length]; const x = hash(i * 3) * w, y = 800 - 20 * hash(i * 7), r = 22 + 26 * hash(i); for (const dx of [-w, 0, w]) { c.beginPath(); c.arc(x + dx, y, r, 0, 7); c.fill(); } }
    if (o.sea) { const q = c.createLinearGradient(0, 770, 0, 880); q.addColorStop(0, '#2f8fb8'); q.addColorStop(1, '#6fd0d0'); c.fillStyle = q; c.fillRect(0, 770, w, 254); c.fillStyle = 'rgba(255,255,255,0.7)'; for (let i = 0; i < 90; i++) c.fillRect(hash(i) * w, 775 + 80 * hash(i * 3), 20 + 50 * hash(i * 5), 2.5); }
  });
  pano.wrapS = THREE.RepeatWrapping; pano.repeat.set(2, 1);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 14, 48, 1, true), new THREE.MeshBasicMaterial({ map: pano, side: THREE.BackSide, fog: false, color: new THREE.Color(o.pano ?? 0.85, o.pano ?? 0.85, o.pano ?? 0.85) })); cyl.position.y = 4.2; cyl.rotation.y = o.turn ?? 0; g.add(cyl);
  const gt = canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = o.ground[0]; c.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const x = hash(i * 3.3) * w, y = hash(i * 7.7) * h; c.strokeStyle = o.ground[1 + i % (o.ground.length - 1)]; c.globalAlpha = 0.5; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 6 * (hash(i) - 0.5), y - (o.sand ? 2 : 13)); c.stroke(); } }, [9, 9]);
  const f = add(new THREE.CircleGeometry(13.2, 48), mat(0xffffff, 0.95, 0, { map: gt }), 0, 0, 0, g); f.rotation.x = -Math.PI / 2; f.castShadow = false; return g;
}
// the world inside: back wall z -3.4, walls x +-3.6
function indoor(name, o) {
  const g = mkSet(name, o), X = o.x ?? 3.6, H0 = o.h ?? 2.9, Z = -3.4;
  const wt = canvasTex(1024, 768, o.wall), ft = canvasTex(1024, 1024, o.floor, [3, 3]); ft.wrapS = ft.wrapT = wt.wrapS = THREE.RepeatWrapping;
  const wm = (r) => { const t = wt.clone(); t.needsUpdate = true; t.repeat.set(r, 1); return mat(0xffffff, 0.92, 0, { map: t }); };
  add(new THREE.PlaneGeometry(X * 2, H0), wm(o.rep ?? 2), 0, H0 / 2, Z, g).castShadow = false;
  for (const s of [-1, 1]) { const m = add(new THREE.PlaneGeometry(8, H0), wm(o.rep ?? 2), s * X, H0 / 2, 0.6, g); m.rotation.y = -s * Math.PI / 2; m.castShadow = false; }
  const f = add(new THREE.PlaneGeometry(X * 2, 8), mat(0xffffff, o.fr ?? 0.5, 0, { map: ft }), 0, 0, 0.6, g); f.rotation.x = -Math.PI / 2; f.castShadow = false;
  add(new THREE.PlaneGeometry(X * 2, 8), mat(o.ceil ?? 0xf6efe2, 0.95), 0, H0, 0.6, g, false).rotation.x = Math.PI / 2; return g;
}
const planks = (a, b) => (c, w, h) => { for (let r = 0; r < 8; r++) for (let k = 0; k < 3; k++) { const off = (r % 2) * 170, x = k * 341 - off, y = r * 128, q = 0.86 + 0.26 * hash(r * 7 + k); c.fillStyle = `rgb(${a.map((v) => Math.round(v * q)).join()})`; for (const xx of [x, x + 1024]) c.fillRect(xx, y, 341, 128); c.fillStyle = b; c.fillRect(x, y, 341, 3); c.fillRect(x, y, 3, 128); c.fillRect(x + 1024, y, 3, 128); } grain(c, w, h, 2500, '60,30,10', 0.12, 4); };
const panel = (top, low, trim) => (c, w, h) => { c.fillStyle = top; c.fillRect(0, 0, w, h); grain(c, w, h, 2600, '80,60,40', 0.07); const y0 = h * 0.64; c.fillStyle = low; c.fillRect(0, y0, w, h); c.fillStyle = trim; c.fillRect(0, y0 - 8, w, 18); c.fillRect(0, h - 36, w, 36); for (let i = 0; i < 4; i++) { c.strokeStyle = 'rgba(60,40,20,0.3)'; c.lineWidth = 5; c.strokeRect(26 + i * 256, y0 + 40, 204, h - y0 - 100); } };

// merged parts, one mesh per colour: M(g, [[geometry, colour], ...])
function M(g, list, rough = 0.6, metal = 0) { const by = {}; for (const [ge, col] of list) (by[col] ??= []).push(ge.index ? ge.toNonIndexed() : ge); for (const col in by) { by[col].forEach((q) => { for (const k in q.attributes) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); }); add(mergeGeometries(by[col]), mat(+col, rough, metal), 0, 0, 0, g); } return g; }
const bx = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
const cy = (r1, r2, h, x, y, z, n = 18) => new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z);
const glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });

// ---------- things that come and go: hidden every frame, a shot shows what it needs with show() ----------
const DYN = {};
const dyn = (name) => { const g = new THREE.Group(); g.visible = false; scene.add(g); DYN[name] = g; return g; };
const show = (name, x, y, z, s = 1, ry = 0, rz = 0) => { const g = DYN[name]; g.visible = s > 0.002; g.position.set(x, y, z); if (typeof s === 'number') g.scale.setScalar(Math.max(0.002, s)); g.rotation.set(0, ry, rz); return g; };

// big solid 3D numbers: the text is a stack of cut-out layers, bright in front, dark behind
function num3d(name, lines, w, px = 1024) {
  const g = dyn(name), H0 = lines.reduce((a, l) => a + l[1] * 1.08, 0) + 30, h = w * H0 / px;
  { const c = document.createElement('canvas').getContext('2d'); lines = lines.map(([t, z, k]) => { c.font = `900 ${z}px Montserrat`; const f = Math.min(1, px * 0.93 / (c.measureText(t).width + z * 0.13)); return [t, z * f, k]; }); }
  const draw = (front) => (c) => { let y = 15; c.lineJoin = 'round'; for (const [s, size, col] of lines) { y += size * 0.54; c.font = `900 ${size}px Montserrat`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = size * 0.13; c.strokeStyle = front ? '#17110f' : '#fff'; c.strokeText(s, px / 2, y); c.fillStyle = front ? col : '#fff'; c.fillText(s, px / 2, y); if (front) { c.save(); c.globalCompositeOperation = 'source-atop'; const q = c.createLinearGradient(0, y - size / 2, 0, y + size / 2); q.addColorStop(0, 'rgba(255,255,255,0.22)'); q.addColorStop(0.5, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(0,0,0,0.18)'); c.fillStyle = q; c.fillRect(0, y - size / 2, px, size); c.restore(); } y += size * 0.54; } };
  const f = canvasTex(px, Math.round(H0), draw(true)), b = canvasTex(px, Math.round(H0), draw(false)), geo = new THREE.PlaneGeometry(w, h), side = mat(0x2a1712, 0.6, 0, { map: b, alphaTest: 0.5, side: THREE.DoubleSide });
  for (let i = 1; i < 9; i++) add(geo, side, 0, 0, -0.009 * i, g).castShadow = i === 8;
  add(geo, new THREE.MeshBasicMaterial({ map: f, alphaTest: 0.5, color: new THREE.Color(0.8, 0.8, 0.8) }), 0, 0, 0, g, false); g.h = h; return g;
}
num3d('n30', [['$30', 330, '#ffc61a'], ['MILLION', 200, '#fff4dc']], 1.2);
num3d('n15m', [['$15', 330, '#ffc61a'], ['MILLION', 200, '#fff4dc']], 0.95);
num3d('n15h', [['$15', 330, '#ffc61a'], ['MILLION', 200, '#fff4dc']], 0.95);
num3d('n26', [['26', 420, '#ff7a5a']], 0.34, 560);
num3d('qq', [['$ ???', 300, '#ffc61a']], 1.05);
const him2d = (id, p) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); return cv; };
const cvTex = (w, h) => { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return [c, t]; };

// ---------- THE FAMILY PORTRAIT: the picture he gets cut out of ----------
const phF = { dad: him2d('dad', { expr: 'neutral' }), him: him2d('him', { expr: 'grin' }), mum: him2d('mum', { expr: 'neutral' }), dadN: him2d('dadCas', { expr: 'laugh' }), lady: him2d('lady', { expr: 'neutral' }), kid: him2d('kid', { expr: 'laugh' }) };
const tint = (src, col) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), c = cv.getContext('2d'); c.drawImage(src, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(0, 0, CW, CH); return cv; };
const sil = { him: tint(phF.him, '#1c1210'), mum: tint(phF.mum, '#1c1210'), himW: tint(phF.him, '#ffffff'), mumW: tint(phF.mum, '#ffffff') };
const SP = { dad: [262, 86, 0.93], him: [6, 150, 0.9], mum: [545, 158, 0.86] };      // x, y, scale in the 1000 x 800 picture
const photoBg = (c, a, b) => { const g = c.createRadialGradient(500, 330, 60, 500, 400, 720); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, 1000, 800); };
const fig = (c, im, [x, y, k]) => c.drawImage(im, x, y, CW * k, CH * k);
const [pt, ptTex] = cvTex(1000, 800); let ptK = '';
const erCv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), er = erCv.getContext('2d');
// him/mum: 1 in the picture, 0 only a hole left. line: white cut-out outline drawn so far. erase: how much of him is rubbed out
const ERZ = Array.from({ length: 13 }, (_, i) => [i % 2 ? 470 : 40, 20 + i * 56]);
const erAt = (e) => { const u = clamp(e) * 12, i = Math.min(11, Math.floor(u)); return [lerp(ERZ[i][0], ERZ[i + 1][0], u - i), lerp(ERZ[i][1], ERZ[i + 1][1], u - i)]; };
function drawPort(him = 1, mum = 1, line = 0, erase = 0, lineM = line) { const k = [him, mum, Math.round(line * 80), Math.round(erase * 160), lineM ? 1 : 0].join(); if (k === ptK) return; ptK = k; const c = pt; photoBg(c, '#f0c98a', '#8a5238');
  fig(c, phF.dad, SP.dad);
  for (const [n, on] of [['him', him], ['mum', mum]]) { if (!on) { fig(c, sil[n], SP[n]); continue; }
    if ((n === 'him' ? line : lineM) > 0) { c.save(); c.beginPath(); c.rect(0, 0, 1000, 130 + 680 * line); c.clip(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; fig(c, sil[n + 'W'], [SP[n][0] + Math.cos(a) * 13, SP[n][1] + Math.sin(a) * 13, SP[n][2]]); } c.restore(); }
    if (n === 'him' && erase > 0) { er.globalCompositeOperation = 'source-over'; er.clearRect(0, 0, CW, CH); er.drawImage(phF.him, 0, 0); er.globalCompositeOperation = 'destination-out'; er.lineWidth = 104; er.lineCap = er.lineJoin = 'round'; er.beginPath(); er.moveTo(...ERZ[0]); const u = erase * 12; for (let i = 1; i <= Math.floor(u); i++) er.lineTo(...ERZ[i]); er.lineTo(...erAt(erase)); er.stroke(); fig(c, erCv, SP.him); }
    else fig(c, phF[n], SP[n]); }
  ptTex.needsUpdate = true; }
function frameBox(g, w, h, col = 0xc8963c) { for (const [a, b, x, y] of [[w + 0.16, 0.09, 0, h / 2 + 0.035], [w + 0.16, 0.09, 0, -h / 2 - 0.035], [0.09, h + 0.1, -w / 2 - 0.035, 0], [0.09, h + 0.1, w / 2 + 0.035, 0]]) add(rbox(a, b, 0.07, 0.02), mat(col, 0.35, 0.35), x, y, 0.02, g); }
{ const g = dyn('port'); add(new THREE.PlaneGeometry(1.5, 1.2), mat(0xffffff, 0.75, 0, { map: ptTex }), 0, 0, 0.012, g).castShadow = false; frameBox(g, 1.5, 1.2); }
const newT = canvasTex(1000, 800, (c) => { photoBg(c, '#ffe6b8', '#e08a7a'); fig(c, phF.dadN, [30, 90, 0.92]); fig(c, phF.lady, [500, 96, 0.92]); fig(c, phF.kid, [276, 300, 0.92]); });
{ const g = dyn('newport'); add(new THREE.PlaneGeometry(1.5, 1.2), mat(0xffffff, 0.75, 0, { map: newT }), 0, 0, 0.012, g).castShadow = false; frameBox(g, 1.5, 1.2, 0xf4d06a); }
{ const g = dyn('cutHim'), t = canvasTex(CW, 720, (c) => { for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; c.drawImage(sil.himW, Math.cos(a) * 12, Math.sin(a) * 12); } c.drawImage(phF.him, 0, 0); }); add(new THREE.PlaneGeometry(CW * 0.9 * 0.0015, 720 * 0.9 * 0.0015), mat(0xffffff, 0.8, 0, { map: t, alphaTest: 0.5, side: THREE.DoubleSide }), 0, 0, 0, g); }
const HIMP = [(SP.him[0] + CW * 0.45 - 500) * 0.0015, (400 - SP.him[1] - 720 * 0.45) * 0.0015];     // where he stands inside the frame
// scissors, eraser, pen, magnifier
const blade = [-1, 1].map((d) => { const p = new THREE.Group(); (DYN.sci ?? dyn('sci')).add(p); const s = new THREE.Shape(); s.moveTo(-0.018 * d, -0.02); s.lineTo(0.022 * d, 0.0); s.lineTo(0.004 * d, 0.34); s.lineTo(-0.018 * d, 0.05); add(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), mat(0xd4d8e2, 0.25, 0.6, { side: THREE.DoubleSide }), 0, 0, d * 0.007, p); add(new THREE.TorusGeometry(0.06, 0.018, 12, 28), mat(0xd8323e, 0.4), -d * 0.055, -0.15, 0.005, p); add(new THREE.CylinderGeometry(0.013, 0.013, 0.12, 8), mat(0xd8323e, 0.4), -d * 0.02, -0.06, 0.005, p).rotation.z = -d * 0.35; return p; });
const snip = (t, v = 5) => { const a = 0.08 + 0.26 * Math.abs(Math.sin(t * v)); blade.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * a; }); };
{ const g = dyn('eraser'); add(rbox(0.3, 0.16, 0.12, 0.03), mat(0xf07a94, 0.7), -0.06, 0, 0, g); add(rbox(0.2, 0.17, 0.13, 0.012), mat(0x2f5aa8, 0.5), 0.12, 0, 0, g); }
{ const g = dyn('pen'), G = new THREE.Group(); g.add(G); add(new THREE.ConeGeometry(0.02, 0.07, 18), mat(0xe8c050, 0.3, 0.6), 0, 0.035, 0, G).rotation.x = Math.PI; add(new THREE.CylinderGeometry(0.026, 0.02, 0.42, 18), mat(0x1f2436, 0.25, 0.2), 0, 0.28, 0, G); add(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 18), mat(0xe8c050, 0.3, 0.6), 0, 0.3, 0, G); G.rotation.set(0.5, 0, -0.62); }
{ const g = dyn('mag'); add(new THREE.TorusGeometry(0.16, 0.022, 14, 40), mat(0xe0a838, 0.3, 0.5), 0, 0, 0, g); add(new THREE.CylinderGeometry(0.02, 0.026, 0.26, 14), mat(0x7a3a24, 0.5), 0.2, -0.22, 0, g).rotation.z = 0.72; add(new THREE.CircleGeometry(0.155, 36), glassM, 0, 0, 0, g, false); }

// ---------- THE CONTRACT ----------
const [dc, dcTex] = cvTex(900, 1200); let dcK = '';
const stampOn = (c, s, x, y, r, w, col, z) => { if (z <= 0) return; const q = 1 + 1.3 * (1 - clamp(z)); c.save(); c.translate(x, y); c.rotate(r); c.scale(q, q); c.lineWidth = 20; c.strokeStyle = col; rr(c, -w / 2, -84, w, 168, 26, 'rgba(255,248,240,0.93)'); c.stroke(); c.font = '900 120px Montserrat'; txt(c, s, 0, 7, Math.min(120, 120 * (w - 60) / c.measureText(s).width), col); c.restore(); };
function doc(mode, a = 0, b = 0, d = 0) { const k = [mode, ...[a, b, d].map((v) => Math.round(v * 60))].join(); if (k === dcK) return; dcK = k; const c = dc; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 900, 1200); grain(c, 900, 1200, 900, '120,90,50', 0.08, 3); c.lineWidth = 7; c.strokeStyle = '#c8a45a'; c.strokeRect(26, 26, 848, 1148); c.lineCap = c.lineJoin = 'round';
  const lines = (y, n, w = 740) => { for (let i = 0; i < n; i++) { c.fillStyle = '#cfc8ba'; c.fillRect(80, y + i * 44, w - 180 * hash(i + y), 18); } }, tick = (x, y) => { c.strokeStyle = '#1f9a44'; c.lineWidth = 20; c.beginPath(); c.moveTo(x - 30, y); c.lineTo(x - 6, y + 28); c.lineTo(x + 40, y - 36); c.stroke(); };
  if (mode === 'divorce') { txt(c, 'DIVORCE', 450, 160, 150, '#1f2a4a'); c.fillStyle = '#c8a45a'; c.fillRect(120, 250, 660, 8); for (const [x, u] of [[-1, 0], [1, 0]]) { c.lineWidth = 30; c.strokeStyle = '#e0b040'; c.beginPath(); c.arc(450 + x * (70 + 70 * b), 440 + 20 * b * x, 100, 0, 7); c.stroke(); void u; } lines(610, 12); stampOn(c, 'IMMEDIATE', 450, 660, -0.14, 780, '#d8202e', a); }
  if (mode === 'terms') { txt(c, 'THE DEAL', 450, 140, 136, '#1f2a4a'); c.fillStyle = '#c8a45a'; c.fillRect(120, 226, 660, 8); [['YOU GET:', '$30 MILLION', '#1f8a3e', a], ['HE GETS:', 'A NEW LIFE', '#c8281e', b]].forEach(([p, q, col, z], i) => { const y = 340 + i * 270; txt(c, p, 80, y, 66, '#7a7264', 800, 'left'); if (z > 0) { const e = 0.7 + 0.3 * backOut(clamp(z)); c.save(); c.translate(80, y + 98); c.scale(e, e); txt(c, q, 0, 0, 106, col, 900, 'left'); c.restore(); } }); lines(880, 6); }
  if (mode === 'sign') { txt(c, 'CONTRACT', 450, 140, 136, '#1f2a4a'); c.fillStyle = '#c8a45a'; c.fillRect(120, 226, 660, 8); lines(290, 6); txt(c, 'SIGN HERE:', 80, 620, 60, '#7a7264', 800, 'left'); c.fillStyle = '#1f2a4a'; c.fillRect(80, 760, 740, 9); txt(c, 'X', 116, 712, 84, '#d8202e'); lines(850, 6); stampOn(c, 'WAIT!', 450, 430, -0.12, 560, '#d8202e', a); }
  if (mode === 'choice') { txt(c, '$30 MILLION?', 450, 150, 112, '#1f2a4a'); c.fillStyle = '#c8a45a'; c.fillRect(120, 226, 660, 8); [['ACCEPT', '#1f8a3e', a], ['REFUSE', '#c8281e', b]].forEach(([s, col, z], i) => { const y = 390 + i * 230, e = 1 + 0.12 * Math.sin(Math.PI * clamp(z)); c.save(); c.translate(80, y); c.scale(e, e); c.lineWidth = 16; c.strokeStyle = '#1f2a4a'; c.strokeRect(0, -62, 124, 124); txt(c, s, 170, 6, 128, z > 0 ? col : '#b4ac9c', 900, 'left'); c.restore(); }); lines(790, 8); }
  dcTex.needsUpdate = true; }
{ const g = dyn('doc'); add(rbox(0.98, 1.3, 0.03, 0.01), mat(0x7a4424, 0.5), 0, 0, -0.02, g); add(new THREE.PlaneGeometry(0.9, 1.2), mat(0xffffff, 0.85, 0, { map: dcTex }), 0, 0, 0.002, g).castShadow = false; add(rbox(0.3, 0.07, 0.04, 0.015), mat(0x8a909c, 0.75), 0, 0.63, 0.01, g); }
{ const g = dyn('sheet'); add(new THREE.BoxGeometry(0.3, 0.006, 0.4), mat(0xfffaf0, 0.85), 0, 0.003, 0, g); const m = add(new THREE.PlaneGeometry(0.28, 0.38), mat(0xffffff, 0.85, 0, { map: canvasTex(560, 760, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); txt(c, 'CONTRACT', w / 2, 90, 86, '#1f2a4a'); for (let i = 0; i < 9; i++) { c.fillStyle = '#c8c2b4'; c.fillRect(50, 180 + i * 48, 460 - 120 * hash(i), 18); } }) }), 0, 0.008, 0, g); m.rotation.x = -Math.PI / 2; m.castShadow = false; }

// money
const billT = canvasTex(400, 180, (c, w, h) => { c.fillStyle = '#6fbf72'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2f7a42'; c.lineWidth = 12; c.strokeRect(14, 14, w - 28, h - 28); c.fillStyle = '#d4f0c8'; c.beginPath(); c.ellipse(w / 2, h / 2, 62, 56, 0, 0, 7); c.fill(); txt(c, '\u2605', w / 2, h / 2 + 4, 92, '#2f7a42'); for (const x of [56, w - 56]) txt(c, '100', x, h / 2, 40, '#2f7a42'); }), billM = mat(0xffffff, 0.8, 0, { map: billT, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: billT, emissiveIntensity: 0.12 }), sideM = mat(0xa8d8a0, 0.9), bandM = mat(0xf4e6c0, 0.8);
const stackM = mat(0xffffff, 0.9, 0, { map: canvasTex(256, 64, (c) => { c.fillStyle = '#a8d8a0'; c.fillRect(0, 0, 256, 64); for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#8fc48a' : '#c4e8ba'; c.fillRect(0, i * 5.4, 256, 2); } c.fillStyle = '#f4e6c0'; c.fillRect(98, 0, 60, 64); }) });
for (const [name, rows] of [['hoard', [[7, 4], [6, 3], [5, 3], [4, 2], [2, 2]]], ['tower', [[3, 3], [3, 3], [3, 3], [3, 3], [3, 3], [3, 3], [3, 3], [3, 3], [3, 3], [3, 3], [3, 3], [3, 3]]]]) { const g = dyn(name), A = [], B = [], C = []; let i = 0; rows.forEach(([n, d], y) => { for (let a = 0; a < n; a++) for (let b = 0; b < d; b++) { const r = (hash(i++) - 0.5) * 0.2, x = (a - (n - 1) / 2) * 0.212, z = (b - (d - 1) / 2) * 0.1, Y = y * 0.052; A.push(new THREE.BoxGeometry(0.2, 0.05, 0.09).rotateY(r).translate(x, Y + 0.025, z)); C.push(new THREE.PlaneGeometry(0.2, 0.09).rotateX(-Math.PI / 2).rotateY(r).translate(x, Y + 0.0512, z)); } }); add(mergeGeometries(A), stackM, 0, 0, 0, g); add(mergeGeometries(C), billM, 0, 0, 0, g); void B; }
void sideM; void bandM;
const cashRain = Array.from({ length: 46 }, () => { const m = add(new THREE.PlaneGeometry(0.2, 0.09), billM, 0, 0, 0, scene, false); m.visible = false; return m; });
// price tags: on a string, round a neck
for (const [name, a, b] of [['tagH', 'ONE SON', '$15,000,000'], ['tagM', 'ONE WIFE', '$15,000,000'], ['tagR', 'FATHER & SON', '$15,000,000']]) { const g = dyn(name), w = 0.62, s = new THREE.Shape(); s.moveTo(-w / 2, -0.17); s.lineTo(w / 2, -0.17); s.lineTo(w / 2, 0.1); s.lineTo(0.12, 0.23); s.lineTo(-0.12, 0.23); s.lineTo(-w / 2, 0.1); const h = new THREE.Path(); h.absarc(0, 0.16, 0.026, 0, 7, true); s.holes.push(h); add(new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 1 }), mat(0xffcf3a, 0.6), 0, 0, 0, g); sign(g, 0.58, 0.25, 1000, (c, W0, H0) => { txt(c, a, W0 / 2, 100, 108, '#3a2408', 800); c.font = '900 150px Montserrat'; txt(c, b, W0 / 2, 278, Math.min(180, 150 * 940 / c.measureText(b).width), '#c8182a'); }, 0, -0.045, 0.024);
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.16, 0.01), V(-0.1, 0.27, 0.0), V(-0.17, 0.42, -0.02)]), 20, 0.008, 6), mat(0xf4ead6, 0.8), 0, 0, 0, g); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.16, 0.01), V(0.1, 0.27, 0.0), V(0.17, 0.42, -0.02)]), 20, 0.008, 6), mat(0xf4ead6, 0.8), 0, 0, 0, g); }
// the mug
const [mg, mgTex] = cvTex(1320, 420); let mgK = -1; function mugArt(k) { if (k === mgK) return; mgK = k; const c = mg; c.fillStyle = '#f6efe0'; c.fillRect(0, 0, 1320, 420); c.save(); c.translate(148, 0); txt(c, '#1 DAD', 512, 212, 104, '#d8323e'); c.fillStyle = '#d8323e'; c.fillRect(-148, 0, 1320, 26); c.fillRect(-148, 394, 1320, 26); if (k > 0) { c.lineCap = c.lineJoin = 'round'; const P = [[505, 0], [470, 70], [530, 130], [482, 205], [545, 275], [500, 350], [520, 420]], n = Math.max(2, Math.round(k * 7)); for (const [lw, col] of [[13, '#3a1c14'], [6, '#0c0605']]) { c.lineWidth = lw; c.strokeStyle = col; c.beginPath(); P.slice(0, n).forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...q)); if (n > 3) { c.moveTo(530, 130); c.lineTo(640, 160); c.lineTo(690, 120); } if (n > 4) { c.moveTo(482, 205); c.lineTo(380, 240); c.lineTo(330, 210); } if (n > 5) { c.moveTo(545, 275); c.lineTo(650, 310); } c.stroke(); } } c.restore(); mgTex.needsUpdate = true; }
{ const g = dyn('mug'), m = add(new THREE.CylinderGeometry(0.2, 0.18, 0.4, 48, 1, false, Math.PI), mat(0xffffff, 0.3, 0, { map: mgTex }), 0, 0.2, 0, g); m.material = [m.material, mat(0x4a2414, 0.4), mat(0xf6efe0, 0.4)]; add(new THREE.TorusGeometry(0.11, 0.028, 14, 30, Math.PI), mat(0xf6efe0, 0.3), 0.18, 0.2, 0, g).rotation.z = -Math.PI / 2; }
// the calendar: eight years go by
const [cl, calTex] = cvTex(900, 860), calG = dyn('cal'); add(rbox(0.86, 0.82, 0.05, 0.02), mat(0x8a2030, 0.5), 0, 0, -0.03, calG); add(new THREE.PlaneGeometry(0.8, 0.765), mat(0xffffff, 0.8, 0, { map: calTex }), 0, 0, 0.001, calG).castShadow = false; let calK = -1;
function drawCal(n) { if (n === calK) return; calK = n; const c = cl; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 900, 860); rr(c, 0, 0, 900, 230, 0, '#d8303e'); txt(c, 'AFFAIR', 450, 122, 160, '#fff'); txt(c, 'YEAR', 450, 340, 120, '#2a2024'); txt(c, String(n + 1), 450, 600, 400, n === 7 ? '#d8303e' : '#2a2024'); c.lineWidth = 8; c.strokeStyle = '#d8ccba'; c.strokeRect(20, 20, 860, 820); calTex.needsUpdate = true; }
// little house, cake, christmas tree, balloons, kite, key
{ const g = dyn('house'); M(g, [[bx(0.42, 0.26, 0.3, 0, 0.13, 0), 0xf4e2c0], [bx(0.09, 0.15, 0.02, 0, 0.075, 0.155), 0x8a3a2a], [bx(0.06, 0.14, 0.06, 0.13, 0.42, -0.04), 0x9a5a44], [bx(0.52, 0.02, 0.4, 0, 0.005, 0), 0x5f9a4c]], 0.7); const s = new THREE.Shape(); s.moveTo(-0.27, 0); s.lineTo(0.27, 0); s.lineTo(0, 0.2); add(new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false }), mat(0xb8402e, 0.7), 0, 0.26, -0.18, g); for (const x of [-0.13, 0.13]) add(new THREE.PlaneGeometry(0.08, 0.08), glow(1.5, 1.1, 0.5), x, 0.15, 0.153, g, false); }
{ const g = dyn('cake'); M(g, [[cy(0.26, 0.26, 0.14, 0, 0.07, 0, 40), 0xf7c4d0], [cy(0.19, 0.19, 0.11, 0, 0.19, 0, 40), 0xfff4e6], [cy(0.32, 0.3, 0.02, 0, 0.0, 0, 40), 0xe8d8b8]], 0.6); balls(g, Array.from({ length: 16 }, (_, i) => [Math.cos(i * 0.3927) * 0.25, 0.145, Math.sin(i * 0.3927) * 0.25, 0.025, i % 2 ? 0xd8303e : 0xfff4e6])); }
{ const g = dyn('xtree'); add(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 12), mat(0x6b4a30, 0.9), 0, 0.15, 0, g); for (let i = 0; i < 4; i++) add(new THREE.ConeGeometry(0.62 - i * 0.13, 0.7 - i * 0.06, 24), mat(i % 2 ? 0x2f7040 : 0x3a8048, 0.9), 0, 0.58 + i * 0.4, 0, g); const q = []; for (let i = 0; i < 54; i++) { const u = i / 54, a = i * 2.4, r = 0.58 * (1 - u) + 0.05; q.push([Math.cos(a) * r, 0.38 + u * 1.65, Math.sin(a) * r, 0.035, [0xe8303e, 0xffc61a, 0x5ab8e8, 0xf4e6d0][i % 4]]); } balls(g, q, 1, 0.3); add(new THREE.OctahedronGeometry(0.1), glow(2.2, 1.7, 0.6), 0, 2.2, 0, g, false); }
{ const g = dyn('ball6'); balloon(g, 0, 0.95, 0, 0xff6fa8, 1.15); sign(g, 0.2, 0.24, 300, (c, w, h) => txt(c, '6', w / 2, h / 2 + 10, 320, '#fff'), 0, 0.96, 0.2); }
{ const g = dyn('kite'), s = new THREE.Shape(); s.moveTo(0, 0.28); s.lineTo(0.2, 0); s.lineTo(0, -0.34); s.lineTo(-0.2, 0); add(new THREE.ShapeGeometry(s), mat(0xe8503a, 0.7, 0, { side: THREE.DoubleSide, emissive: 0x401008 }), 0, 0, 0, g); M(g, [[bx(0.4, 0.014, 0.012, 0, 0, 0.008), 0xfff0d0], [bx(0.014, 0.62, 0.012, 0, -0.03, 0.008), 0xfff0d0], ...[0, 1, 2].map((i) => [bx(0.1, 0.035, 0.01, 0.03 * (i % 2 ? 1 : -1), -0.42 - i * 0.1, 0), [0xffc61a, 0x5ab8e8, 0xffc61a][i]])]); }
// the red strings between him and his family: whole, then cut
const ropes = [-1, 1].map((s) => { const g = DYN.rope ?? dyn('rope'), half = (x0, x1, y0, y1) => { const p = new THREE.Group(); p.position.set(x0, y0, 0); g.add(p); const c = new THREE.CatmullRomCurve3([V(0, 0, 0), V((x1 - x0) * 0.5, (y1 - y0) * 0.5 - 0.015, 0), V(x1 - x0, y1 - y0, 0)]); add(new THREE.TubeGeometry(c, 24, 0.02, 10), mat(0xe0263a, 0.6, 0, { emissive: 0x500810 }), 0, 0, 0, p); return p; }; const a = half(s * 0.1, s * 0.33, 0.96, 0.89), b = half(s * 0.6, s * 0.33, 0.93, 0.89); add(new THREE.SphereGeometry(0.05, 16, 12), mat(0xe0263a, 0.5), s * 0.1, 0.96, 0, g); add(new THREE.SphereGeometry(0.05, 16, 12), mat(0xe0263a, 0.5), s * 0.6, 0.93, 0, g); return { s, a, b }; });
function cutRopes(t, at) { ropes.forEach(({ s, a, b }, i) => { const q = t - at - i * 0.12, k = q > 0 ? easeOut(clamp(q / 0.28)) : 0, w = q > 0 ? 0.35 * Math.sin(q * 11) * Math.exp(-q * 3.5) : 0; a.rotation.z = -s * (1.25 * k + w); b.rotation.z = s * (1.35 * k + w); }); }
// the scale: what he loves more
const scG = dyn('scale'), beam = new THREE.Group(), pans = []; { const b = mat(0xe0ac40, 0.28, 0.5); add(new THREE.CylinderGeometry(0.3, 0.36, 0.08, 40), b, 0, 0.04, 0, scG); add(new THREE.CylinderGeometry(0.035, 0.05, 1.7, 18), b, 0, 0.9, 0, scG); add(new THREE.SphereGeometry(0.08, 24, 18), b, 0, 1.78, 0, scG); beam.position.set(0, 1.7, 0.04); scG.add(beam); add(rbox(1.36, 0.05, 0.05, 0.02), b, 0, 0, 0, beam); for (const s of [-1, 1]) { const p = new THREE.Group(); scG.add(p); add(new THREE.CylinderGeometry(0.33, 0.2, 0.07, 40), b, 0, -0.62, 0, p); for (const [x, z] of [[-0.3, 0], [0.3, 0], [0, -0.28]]) { const c = new THREE.CatmullRomCurve3([V(0, 0, 0), V(x, -0.6, z)]); add(new THREE.TubeGeometry(c, 2, 0.007, 6), b, 0, 0, 0, p, false); } pans.push({ s, p, it: {} }); }
  const pic = (p, tx) => { const g = new THREE.Group(); p.p.add(g); g.position.set(0, -0.3, 0.05); g.scale.setScalar(1.25); add(new THREE.PlaneGeometry(0.5, 0.4), mat(0xffffff, 0.7, 0, { map: tx }), 0, 0, 0.02, g); for (const [w, h, x, y] of [[0.56, 0.04, 0, 0.21], [0.56, 0.04, 0, -0.21], [0.04, 0.44, -0.26, 0], [0.04, 0.44, 0.26, 0]]) add(rbox(w, h, 0.05, 0.01), mat(0xb8842e, 0.4, 0.3), x, y, 0.01, g); return g; };
  pans[0].it.new = pic(pans[0], newT); pans[1].it.old = pic(pans[1], ptTex); }
function scale(ang) { beam.rotation.z = ang; for (const { s, p } of pans) p.position.set(s * 0.66 * Math.cos(ang), 1.7 + s * 0.66 * Math.sin(ang), 0.04); }
// the phone with his post
const [ph, phTex] = cvTex(620, 1240); let phK = '';
const COMM = [['TAKE THE', 'MONEY!', '2.4k'], ['15 MILLION?', 'SIGN IT!', '1.9k'], ['WALK AWAY', 'AND LIVE.', '3.1k']];
function phone(z) { const k = z.map((v) => Math.round(v * 40)).join(); if (k === phK) return; phK = k; const c = ph; c.fillStyle = '#e4e9f0'; c.fillRect(0, 0, 620, 1240); rr(c, 0, 0, 620, 110, 0, '#ff5a1f'); txt(c, 'r/family', 40, 58, 64, '#fff', 900, 'left'); rr(c, 22, 132, 576, 250, 26, '#fff'); txt(c, 'My father offered', 50, 190, 50, '#1a1c22', 900, 'left'); txt(c, 'me $15M to', 50, 250, 50, '#1a1c22', 900, 'left'); txt(c, 'disappear.', 50, 310, 50, '#c8182a', 900, 'left');
  COMM.forEach(([a, b, n], i) => { const q = z[i]; if (q <= 0) return; const e = backOut(clamp(q)); c.save(); c.translate(310, 490 + i * 196); c.scale(e, e); rr(c, -288, -86, 576, 172, 26, '#fff'); c.fillStyle = ['#5ab8e8', '#e8a72e', '#7ac05a'][i]; c.beginPath(); c.arc(-228, 0, 38, 0, 7); c.fill(); txt(c, a, -168, -34, 58, '#1a1c22', 900, 'left'); txt(c, b, -168, 32, 58, '#1a1c22', 900, 'left'); txt(c, '\u25B2 ' + n, 268, 56, 32, '#ff5a1f', 900, 'right'); c.restore(); }); phTex.needsUpdate = true; }
{ const g = dyn('phone'); add(rbox(0.7, 1.36, 0.06, 0.05), mat(0x1a1c24, 0.3, 0.2), 0, 0, -0.035, g); add(new THREE.PlaneGeometry(0.62, 1.24), new THREE.MeshBasicMaterial({ map: phTex, color: new THREE.Color(0.82, 0.82, 0.84) }), 0, 0, 0.002, g, false); }
phone([0, 0, 0]);

// ---------- 1. the dining room, Thanksgiving ----------
const cityN = (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#16204a'); s.addColorStop(1, '#5a4a7a'); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = '#fff'; c.fillRect(hash(i) * w, hash(i * 3) * h * 0.6, 3, 3); } for (let i = 0; i < 12; i++) { const x = i * w / 11 - 20, H0 = h * (0.25 + 0.35 * hash(i * 5)); c.fillStyle = '#0e1430'; c.fillRect(x, h - H0, w / 12, H0); for (let k = 0; k < 14; k++) if (hash(i * 7 + k) > 0.45) { c.fillStyle = '#ffd27a'; c.fillRect(x + 8 + (k % 3) * 16, h - H0 + 12 + Math.floor(k / 3) * 26, 8, 13); } } };
const window3 = (g, x, y, w, h, tex, trim = 0xf4e6d0, z = -3.36) => { add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.9, 0.9, 0.9) }), x, y, z + 0.01, g, false); M(g, [[bx(w + 0.14, 0.08, 0.08, x, y + h / 2 + 0.02, z + 0.04), trim], [bx(w + 0.22, 0.07, 0.16, x, y - h / 2 - 0.03, z + 0.07), trim], [bx(0.08, h, 0.08, x - w / 2 - 0.02, y, z + 0.04), trim], [bx(0.08, h, 0.08, x + w / 2 + 0.02, y, z + 0.04), trim], [bx(0.035, h, 0.04, x, y, z + 0.03), trim], [bx(w, 0.035, 0.04, x, y + h * 0.1, z + 0.03), trim]], 0.6); };
const curtain = (g, x, y, h, col, w = 0.34, z = -3.2) => { const ge = new THREE.PlaneGeometry(w, h, 24, 1), p = ge.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.045 * Math.sin((p.getX(i) / w) * 24)); ge.computeVertexNormals(); add(ge, mat(col, 0.9, 0, { side: THREE.DoubleSide }), x, y, z, g); };
const dnG = indoor('dining', { h: 3.6, wall: panel('#7d4a3c', '#54302a', '#d8a860'), floor: planks([126, 82, 54], '#38200f'), hemi: [0xffe4c4, 0x6a3a2c, 0.55], sun: [0xffc890, 0.3, [3, 4, 5]], key: 0xffdcae, kI: 0.9, ceil: 0xd8bfa0, env: 0.16 });
{ const g = dnG; window3(g, -2.15, 2.1, 1.1, 1.5, canvasTex(500, 680, cityN)); window3(g, 2.15, 2.1, 1.1, 1.5, canvasTex(500, 680, cityN)); for (const s of [-1, 1]) for (const d of [-1, 1]) curtain(g, s * 2.15 + d * 0.68, 1.95, 2.1, 0xc87a34);
  add(rbox(2.7, 0.07, 0.94, 0.02), mat(0x8a5430, 0.45), 0, 0.7, -1.5, g); add(rbox(2.74, 0.02, 0.5, 0.008), mat(0xf4e6cc, 0.9), 0, 0.742, -1.5, g); for (const x of [-1.2, 1.2]) for (const z of [-1.85, -1.15]) add(rbox(0.09, 0.68, 0.09, 0.01), mat(0x6a3c20, 0.5), x, 0.34, z, g);
  for (const x of [-0.95, -0.32, 0.95]) plate(g, x, 0.75, -1.24, 0.14); plate(g, 0.45, 0.75, -1.24, 0.14);
  // candles, pumpkin, leaves, pie
  for (const [x, h] of [[-0.62, 0.2], [0.66, 0.24], [-0.76, 0.14]]) { add(new THREE.CylinderGeometry(0.03, 0.03, h, 16), mat(0xfff0d8, 0.6), x, 0.75 + h / 2, -1.55, g); add(new THREE.SphereGeometry(0.022, 10, 8), glow(2.6, 1.7, 0.6), x, 0.785 + h, -1.55, g, false).scale.y = 1.8; add(new THREE.CylinderGeometry(0.05, 0.06, 0.02, 18), mat(0xd8a848, 0.3, 0.5), x, 0.76, -1.55, g); }
  for (const [px, r] of [[0.95, 0.12], [-1.1, 0.13], [1.16, 0.08]]) { const l = []; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; l.push([px + Math.cos(a) * r * 0.45, 0.75 + r * 0.75, -1.62 + Math.sin(a) * r * 0.45, r * 0.72, 0xe07a26, 1, 1.05, 1]); } balls(g, l, 2, 0.6); add(new THREE.CylinderGeometry(0.014, 0.022, 0.07, 8), mat(0x5a7a34, 0.8), px, 0.77 + r * 1.55, -1.62, g); }
  balls(g, Array.from({ length: 40 }, (_, i) => [(hash(i) - 0.5) * 2.3, 0.757, -1.5 + (hash(i * 3) - 0.5) * 0.36, 0.035, [0xc8502a, 0xe0a030, 0x8a3a24, 0x9a8a34][i % 4], 1.2, 0.15, 0.8]), 1);
  for (const x of [-0.75, 0.75]) add(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 6), mat(0x333333), x, 3.3, -1.7, g, false), add(new THREE.ConeGeometry(0.22, 0.2, 30, 1, true), mat(0xd8923a, 0.4, 0.2, { side: THREE.DoubleSide, emissive: 0x7a3a10, emissiveIntensity: 0.5 }), x, 2.96, -1.7, g, false), add(new THREE.SphereGeometry(0.055, 12, 10), bulbM, x, 2.88, -1.7, g, false); }
{ const g = dyn('turkey'); add(new THREE.CylinderGeometry(0.3, 0.24, 0.025, 40), mat(0xd4d8e2, 0.3, 0.5), 0, 0.015, 0, g).scale.x = 1.25; balls(g, [[0, 0.16, 0, 0.17, 0xb8682a, 1.25, 0.85, 1], [-0.02, 0.2, 0.06, 0.12, 0xc4742e, 1.2, 0.85, 1], [-0.19, 0.14, 0.1, 0.075, 0xa85a22, 1.5, 0.9, 1], [0.19, 0.14, 0.1, 0.075, 0xa85a22, 1.5, 0.9, 1]], 3, 0.32); for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10), mat(0xfff2dc, 0.6), s * 0.31, 0.17, 0.13, g).rotation.z = -s * 1.1; } balls(g, Array.from({ length: 22 }, (_, i) => { const a = i * 0.2856; return [Math.cos(a) * 0.32, 0.04, Math.sin(a) * 0.25, 0.04, i % 3 ? 0x5f9a4c : 0xd8323e, 1, 0.6, 1]; })); }

// ---------- 2. his father's study: where the deal is made ----------
const stG = indoor('study', { h: 3.5, wall: panel('#2f4258', '#3f2a22', '#c8984a'), floor: planks([98, 66, 48], '#24140c'), hemi: [0xdfe8ff, 0x5a4034, 0.55], sun: [0xbcd0ff, 0.3, [-3, 4, 5]], key: 0xffe4c0, kI: 1.0, ceil: 0x39465a, env: 0.18 });
{ const g = stG; window3(g, 0, 2.2, 1.9, 1.5, canvasTex(900, 700, cityN), 0x5a3a28); for (const s of [-1, 1]) curtain(g, s * 1.12, 2.0, 2.2, 0x6a2430);
  M(g, [[bx(2.0, 0.08, 0.8, 0, 0.74, -2.1), 0x7a4424], [bx(1.9, 0.7, 0.7, 0, 0.35, -2.12), 0x54301c], [bx(0.56, 0.5, 0.02, -0.62, 0.38, -1.765), 0x7a4424], [bx(0.56, 0.5, 0.02, 0, 0.38, -1.765), 0x7a4424], [bx(0.56, 0.5, 0.02, 0.62, 0.38, -1.765), 0x7a4424], [bx(0.16, 0.03, 0.03, -0.62, 0.38, -1.74), 0xe8b848], [bx(0.16, 0.03, 0.03, 0.62, 0.38, -1.74), 0xe8b848]], 0.42);
  for (const s of [-1, 1]) { add(rbox(0.95, 2.5, 0.4, 0.02), mat(0x4a2c1c, 0.5), s * 2.15, 1.25, -3.18, g); for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) add(rbox(0.07 + 0.02 * hash(i + r), 0.34 + 0.08 * hash(i * 3 + r), 0.2, 0.006), mat([0x8a2f3a, 0x2f5a7a, 0xc89a4a, 0x3f6a4a, 0x5a3a6a][(i * 3 + r) % 5], 0.65), s * 2.15 - 0.36 + i * 0.09, 0.42 + r * 0.56, -2.96, g); }
  add(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 10), mat(0xe8b848, 0.3, 0.5), 0.82, 0.93, -2.3, g); add(new THREE.CylinderGeometry(0.09, 0.1, 0.02, 20), mat(0xe8b848, 0.3, 0.5), 0.82, 0.79, -2.3, g); const sh = add(new THREE.CylinderGeometry(0.1, 0.17, 0.09, 24, 1, true), mat(0x1f7a52, 0.3, 0, { side: THREE.DoubleSide, emissive: 0x1f7a52, emissiveIntensity: 0.7 }), 0.82, 1.1, -2.3, g, false); sh.scale.x = 1.4; }

// ---------- 3. the other home ----------
const sunny = (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#7ec4ea'); s.addColorStop(1, '#d8f0d8'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = '#7fbf6a'; c.beginPath(); c.ellipse(w * 0.3, h * 1.05, w * 0.7, h * 0.35, 0, 0, 7); c.fill(); c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(w * 0.72, h * 0.25, 52, 0, 7); c.fill(); };
const hmG = indoor('home2', { h: 3.5, wall: (c, w, h) => { c.fillStyle = '#d99a72'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i += 2) { c.fillStyle = '#e0a680'; c.fillRect(i * 64, 0, 64, h); } c.fillStyle = '#f4e6d0'; c.fillRect(0, h - 40, w, 40); }, floor: planks([176, 128, 84], '#6a4326'), hemi: [0xfff0dc, 0x9a7050, 0.55], sun: [0xffe0b0, 0.4, [-3, 5, 5]], key: 0xffe6c4, kI: 0.85, ceil: 0xf0dcc0, env: 0.18 });
{ const g = hmG, T = mat(0x4a8ab0, 0.8); add(rbox(2.1, 0.42, 0.75, 0.1), T, 0, 0.27, -2.85, g); add(rbox(2.1, 0.62, 0.24, 0.1), T, 0, 0.72, -3.14, g); for (const s of [-1, 1]) { add(rbox(0.24, 0.6, 0.78, 0.1), T, s * 1.1, 0.36, -2.84, g); add(rbox(0.94, 0.16, 0.66, 0.06), mat(0x5a9ac0, 0.8), s * 0.48, 0.54, -2.78, g); } add(rbox(0.34, 0.34, 0.14, 0.06), mat(0xffc84a, 0.8), -0.78, 0.76, -2.88, g).rotation.z = 0.2; add(rbox(0.34, 0.34, 0.14, 0.06), mat(0xf07a94, 0.8), 0.78, 0.76, -2.88, g).rotation.z = -0.2;
  window3(g, -2.2, 1.95, 1.1, 1.4, canvasTex(500, 640, sunny)); window3(g, 2.2, 1.95, 1.1, 1.4, canvasTex(500, 640, sunny)); const rg = add(new THREE.CircleGeometry(1.5, 48), mat(0xf4e2cc, 0.95), 0, 0.006, -1.6, g); rg.rotation.x = -Math.PI / 2; const r2 = add(new THREE.RingGeometry(1.2, 1.32, 48), mat(0xe0705a, 0.95), 0, 0.01, -1.6, g); r2.rotation.x = -Math.PI / 2;
  for (const [x, z, c, s] of [[-1.25, -2.0, 0xffc84a, 0.14], [-1.12, -1.8, 0xe0503a, 0.12], [1.25, -1.9, 0x5ab8a8, 0.14], [1.2, -1.72, 0xffc84a, 0.1]]) add(rbox(s, s, s, 0.015), mat(c, 0.6), x, s / 2, z, g).rotation.y = x * 2; add(new THREE.SphereGeometry(0.13, 24, 18), mat(0xf07a94, 0.35), 1.42, 0.13, -1.75, g); for (const [x, c] of [[-1.55, 0xffc84a], [-1.38, 0xf07a94], [1.55, 0x5ab8e8]]) balloon(g, x, 1.75 + 0.2 * hash(x), -2.7, c, 1.1); }

// ---------- 4. outside that home, looking in ----------
const winFam = canvasTex(1100, 800, (c, w, h) => { const s = c.createRadialGradient(w / 2, h * 0.4, 50, w / 2, h / 2, w * 0.7); s.addColorStop(0, '#ffe6a8'); s.addColorStop(1, '#e8924a'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.drawImage(phF.dadN, 120, 100, 486, 972); c.drawImage(phF.lady, 530, 120, 470, 940); c.drawImage(phF.kid, 330, 370, 440, 880); });
const poG = outdoor('porch', { sky: ['#0e1638', '#22305e', '#4a4a7e', '#6a5a86'], stars: true, disc: [1500, 420, 34, 'rgba(255,250,225,0.95)'], woods: ['#1c2444', '#232c50', '#182040'], sand: true, ground: ['#b8c4dc', '#c8d2e6', '#a8b4d0', '#d4dcec'], bg: 0x22305e, hemi: [0x9ab0f0, 0x5a6890, 0.6], sun: [0x9ab4ff, 0.35, [-4, 5, 4]], key: 0xffd8a8, kI: 0.75, env: 0.14 });
{ const g = poG, sd = canvasTex(512, 768, (c, w, h) => { for (let i = 0; i < 24; i++) { c.fillStyle = i % 2 ? '#3f6078' : '#456a84'; c.fillRect(0, i * 32, w, 32); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, i * 32, w, 4); } }); add(new THREE.BoxGeometry(5.2, 3.6, 0.3), mat(0xffffff, 0.9, 0, { map: sd }), 0, 1.8, -3.4, g);
  add(new THREE.PlaneGeometry(1.75, 1.27), new THREE.MeshBasicMaterial({ map: winFam, color: new THREE.Color(1.02, 0.98, 0.94) }), 0, 2.2, -3.23, g, false); M(g, [[bx(1.95, 0.1, 0.1, 0, 2.88, -3.2), 0xf4ead6], [bx(2.05, 0.1, 0.2, 0, 1.52, -3.16), 0xf4ead6], [bx(0.1, 1.36, 0.1, -0.92, 2.2, -3.2), 0xf4ead6], [bx(0.1, 1.36, 0.1, 0.92, 2.2, -3.2), 0xf4ead6], [bx(0.04, 1.3, 0.05, 0, 2.2, -3.2), 0xf4ead6], [bx(2.1, 0.06, 0.24, 0, 1.6, -3.14), 0xf2f6ff], [bx(5.4, 0.14, 0.8, 0, 3.5, -3.1), 0xe8eefc], [bx(0.95, 2.1, 0.08, 1.85, 1.05, -3.22), 0xa8322e], [bx(0.06, 0.06, 0.06, 1.5, 1.05, -3.16), 0xe8b848], [bx(0.95, 2.1, 0.08, -1.85, 1.05, -3.22), 0x2c4458]], 0.6);
  balls(g, Array.from({ length: 34 }, (_, i) => [(hash(i) - 0.5) * 4.6, 0.06, -3.05 + 0.2 * hash(i * 3), 0.16 + 0.12 * hash(i * 7), 0xe8eefc, 1.4, 0.6, 0.8]), 2, 0.95); }
const snow = Array.from({ length: 90 }, () => add(new THREE.CircleGeometry(0.012, 8), new THREE.MeshBasicMaterial({ color: 0xf4f8ff }), 0, 0, 0, poG, false));
const snowAt = (t) => snow.forEach((m, i) => { const q = (hash(i * 3) + t * (0.12 + 0.08 * hash(i))) % 1; m.position.set((hash(i * 7) - 0.5) * 3 + 0.08 * Math.sin(t * 1.5 + i), 3.4 - q * 3.4, -3 + 3.2 * hash(i * 11)); });

// ---------- 5. the wedding he may not come to ----------
const wdG = outdoor('wed', { sky: ['#5a8fc8', '#a8c4dc', '#f0d8c0', '#f8e4cc'], cloud: 'rgba(255,245,235,0.7)', hills: ['#7fa884', '#6a9870'], woods: ['#4f8455', '#5a9060'], ground: ['#5f8f4c', '#6fa058', '#548044', '#7aa862'], pano: 0.75, bg: 0xa8c4dc, hemi: [0xeaf0ff, 0x6a8058, 0.5], sun: [0xffe0b0, 0.4, [4, 5, 4]], key: 0xffe6c8, kI: 0.8 });
{ const g = wdG; arch(g, 0, -2.95, 0.95, 1.35, 1); tree(g, -2.6, -4.2, 1.3); tree(g, 2.7, -4.4, 1.4); const r = add(new THREE.PlaneGeometry(0.8, 6), mat(0xf4e8dc, 0.95), 0, 0.012, 0, g); r.rotation.x = -Math.PI / 2; for (const s of [-1, 1]) for (const z of [-2.3, -1.6]) posy(g, s * 1.35, 0.5, z, 1.4, z), add(new THREE.CylinderGeometry(0.05, 0.09, 0.5, 16), mat(0xf4ead6, 0.7), s * 1.35, 0.25, z, g); }
{ const g = dyn('seat'); chair(g, 0, 0, 0.0, 0xf4ead6); sign(g, 0.44, 0.24, 700, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 40, '#fffaf0'); c.lineWidth = 14; c.strokeStyle = '#c8963c'; c.beginPath(); c.roundRect(18, 18, w - 36, h - 36, 32); c.stroke(); txt(c, 'RESERVED', w / 2, 120, 92, '#7a6a50', 800); txt(c, 'DAD', w / 2, 258, 168, '#c8182a'); }, 0, 0.8, 0.02); }

// ---------- 6. the park of his childhood ----------
const pkG = outdoor('park', { sky: ['#5a9ad0', '#a0c8e0', '#f4dcb4', '#fbe6c0'], disc: [1040, 560, 40, 'rgba(255,240,200,0.95)'], cloud: 'rgba(255,246,232,0.75)', hills: ['#8fae72', '#7a9e60'], woods: ['#5f8a4c', '#6f9a56'], ground: ['#6f9a50', '#7fa85c', '#648c48', '#8cb468'], pano: 0.75, bg: 0xa0c8e0, hemi: [0xfff4e0, 0x708050, 0.5], sun: [0xffd8a0, 0.4, [-4, 4, 4]], key: 0xffe2b8, kI: 0.8 });
{ const g = pkG; tree(g, -1.9, -3.6, 1.25); tree(g, 2.3, -4.0, 1.5); hedge(g, 1.5, -5.2, 3, 0.7); hedge(g, -2, -5.4, 3, 0.8); M(g, [[bx(0.07, 2.0, 0.07, 1.5, 1.0, -4.2), 0xd8503a], [bx(0.07, 2.0, 0.07, 2.6, 1.0, -4.2), 0xd8503a], [bx(1.2, 0.07, 0.07, 2.05, 2.0, -4.2), 0xd8503a], [bx(0.014, 1.3, 0.014, 1.9, 1.35, -4.2), 0x555555], [bx(0.014, 1.3, 0.014, 2.2, 1.35, -4.2), 0x555555], [bx(0.36, 0.04, 0.16, 2.05, 0.7, -4.2), 0xffc84a]], 0.6); }

// ---------- 7. his room at night ----------
const rmG = indoor('room', { h: 3.4, wall: panel('#3a4672', '#2a3258', '#56669c'), floor: planks([104, 82, 78], '#261a1c'), hemi: [0x9ab0f0, 0x4a3a4a, 0.52], sun: [0x8aa8f0, 0.25, [-3, 4, 4]], key: 0xffd8a8, kI: 1.05, ceil: 0x2a3258, env: 0.13 });
{ const g = rmG; window3(g, 0.75, 2.15, 1.1, 1.3, canvasTex(500, 600, cityN)); add(rbox(2.3, 0.34, 1.0, 0.08), mat(0x7a5238, 0.6), 0, 0.22, -2.8, g); add(rbox(2.2, 0.26, 0.98, 0.1), mat(0xe0705a, 0.9), 0, 0.46, -2.78, g); add(rbox(2.3, 0.7, 0.1, 0.04), mat(0x7a5238, 0.6), 0, 0.72, -3.32, g); for (const x of [-0.7, 0.7]) add(rbox(0.6, 0.3, 0.2, 0.09), mat(0xf4ead6, 0.9), x, 0.72, -3.12, g).rotation.x = -0.3;
  for (const [x, y, w, h, c, s] of [[-0.95, 2.25, 0.6, 0.8, '#e8a030', 'GO!'], [-1.75, 2.1, 0.5, 0.64, '#58a8a0', '\u266B']]) { add(rbox(w + 0.06, h + 0.06, 0.03, 0.01), mat(0xf4ead6, 0.6), x, y, -3.37, g); sign(g, w, h, 400, (q, W0, H0) => { q.fillStyle = c; q.fillRect(0, 0, W0, H0); txt(q, s, W0 / 2, H0 / 2, 170, '#fff4dc'); }, x, y, -3.345); }
  add(rbox(0.5, 0.55, 0.42, 0.03), mat(0x8a5a3c, 0.6), 1.6, 0.28, -3.1, g); add(new THREE.CylinderGeometry(0.03, 0.05, 0.26, 12), mat(0xe8b848, 0.4), 1.6, 0.68, -3.1, g); add(new THREE.CylinderGeometry(0.11, 0.17, 0.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.15, 0.65), side: THREE.DoubleSide }), 1.6, 0.9, -3.1, g, false); }

// ---------- 8. the stage in his head: strings, scales, price tags ----------
const sgG = indoor('stage', { h: 3.9, wall: (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#241a3a'); s.addColorStop(1, '#4a2f5c'); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { const q = c.createLinearGradient(i * 32, 0, i * 32 + 32, 0); q.addColorStop(0, 'rgba(0,0,0,0.35)'); q.addColorStop(0.5, 'rgba(255,190,255,0.09)'); q.addColorStop(1, 'rgba(0,0,0,0.35)'); c.fillStyle = q; c.fillRect(i * 32, 0, 32, h); } }, floor: planks([92, 62, 84], '#221428'), hemi: [0xb8a8e8, 0x4a3450, 0.5], sun: [0xa8a0f0, 0.25, [-3, 5, 4]], key: 0xffe2b8, kI: 1.25, ceil: 0x1c142c, env: 0.14 });
{ const g = sgG; add(new THREE.CylinderGeometry(1.5, 1.58, 0.05, 64), mat(0x6a3f74, 0.5), 0, -0.012, -2.0, g); const r = add(new THREE.TorusGeometry(1.5, 0.018, 8, 80), glow(1.7, 1.2, 0.5), 0, 0.016, -2.0, g, false); r.rotation.x = Math.PI / 2; for (const x of [-1.2, 0, 1.2]) { add(new THREE.CylinderGeometry(0.1, 0.13, 0.24, 20), mat(0x2a2a34, 0.4, 0.3), x, 3.5, -1.8, g, false); add(new THREE.CircleGeometry(0.1, 24), glow(2.4, 2.0, 1.3), x, 3.375, -1.8, g, false).rotation.x = Math.PI / 2; } }

// ---------- 9. the company: what you can see of it, and what you can't ----------
const icG = mkSet('ice', { bg: 0x1a4a7a, fog: [30, 60], hemi: [0xdcecff, 0x2a5a8a, 0.75], sun: [0xffe8c8, 0.6, [4, 6, 4]], key: 0xfff0dc, kI: 0.75, env: 0.2 });
const WL = 1.55; { const g = icG; add(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 1024, (c, w, h) => { const y = h * (0.5 - (WL + 0.05) / 12 + 0.0) ; let s = c.createLinearGradient(0, y - 260, 0, y); s.addColorStop(0, '#5a86bc'); s.addColorStop(1, '#f0c8a4'); c.fillStyle = s; c.fillRect(0, 0, w, y + 1); s = c.createLinearGradient(0, y, 0, y + 330); s.addColorStop(0, '#2a86b0'); s.addColorStop(0.5, '#124a80'); s.addColorStop(1, '#081c40'); c.fillStyle = s; c.fillRect(0, y, w, h); for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(255,240,230,0.35)'; c.beginPath(); c.ellipse(hash(i) * w, y - 60 - 130 * hash(i * 3), 40 + 40 * hash(i * 5), 7, 0, 0, 7); c.fill(); } }) }), 0, 0, -4.6, g, false);
  const berg = (list, col, r) => { const q = list.map(([x, y, z, R, sx, sy, sz], k) => { const b = new THREE.IcosahedronGeometry(R, 2), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const n = 0.86 + 0.26 * hash(Math.round(p.getX(i) * 40) + Math.round(p.getY(i) * 40) * 3.7 + Math.round(p.getZ(i) * 40) * 7.3 + k); p.setXYZ(i, p.getX(i) * n * sx, p.getY(i) * n * sy, p.getZ(i) * n * sz); } b.translate(x, y, z); return b.toNonIndexed ? (b.index ? b.toNonIndexed() : b) : b; }); const m = mergeGeometries(q); m.computeVertexNormals(); return add(m, mat(col, r, 0, { flatShading: true }), 0, 0, 0, g); };
  berg([[0, WL + 0.02, -2.6, 0.42, 1.15, 0.52, 0.9], [-0.3, WL, -2.55, 0.22, 1, 0.7, 1], [0.34, WL, -2.6, 0.2, 1, 0.6, 1]], 0xf2f8ff, 0.5); berg([[0, 0.72, -2.7, 0.9, 1.02, 0.94, 0.75], [-0.45, 0.35, -2.6, 0.5, 1, 1.2, 0.8], [0.5, 0.45, -2.65, 0.5, 1, 1.1, 0.8], [0, -0.3, -2.7, 0.65, 1, 1.3, 0.8]], 0x4aa0d8, 0.55);
  add(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ color: 0x1a6aa0, transparent: true, opacity: 0.2, depthWrite: false }), 0, WL - 2.5, -1.75, g, false); const s = add(new THREE.PlaneGeometry(9, 2.8), new THREE.MeshPhysicalMaterial({ color: 0x3a9ac0, roughness: 0.2, transparent: true, opacity: 0.55 }), 0, WL, -3.15, g, false); s.rotation.x = -Math.PI / 2;
  // the firm on top
  M(g, [[bx(0.34, 0.62, 0.26, 0, WL + 0.5, -2.55), 0x4a5a78], [bx(0.4, 0.05, 0.32, 0, WL + 0.83, -2.55), 0xe0ac40], [bx(0.2, 0.36, 0.22, -0.26, WL + 0.36, -2.58), 0x5a6c8c], [bx(0.09, 0.15, 0.02, 0, WL + 0.27, -2.415), 0x2a1c18]], 0.45); const w = []; for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) if (r || k !== 1) w.push(new THREE.PlaneGeometry(0.055, 0.07).translate(-0.1 + k * 0.1, WL + 0.36 + r * 0.115, -2.418)); add(mergeGeometries(w), glow(1.5, 1.15, 0.6), 0, 0, 0, g, false);
  sign(g, 0.62, 0.17, 1000, (c, W0, H0) => { rr(c, 6, 6, W0 - 12, H0 - 12, 46, '#1f2a4a'); c.lineWidth = 14; c.strokeStyle = '#e0ac40'; c.beginPath(); c.roundRect(18, 18, W0 - 36, H0 - 36, 36); c.stroke(); txt(c, "DAD'S COMPANY", W0 / 2, H0 / 2 + 6, 92, '#ffe9b8'); }, 0, WL + 1.0, -2.4); }
{ const g = dyn('private'); sign(g, 0.66, 0.24, 900, (c, w, h) => { rr(c, 8, 8, w - 16, h - 16, 44, '#d8202e'); c.lineWidth = 16; c.strokeStyle = '#fff'; c.beginPath(); c.roundRect(24, 24, w - 48, h - 48, 32); c.stroke(); txt(c, 'PRIVATE', w / 2, h / 2 + 8, 168, '#fff'); }, 0, 0, 0); }
const bubs = Array.from({ length: 26 }, (_, i) => add(new THREE.SphereGeometry(0.012 + 0.02 * hash(i), 10, 8), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.6 }), 0, 0, 0, icG, false));
const bubAt = (t) => bubs.forEach((m, i) => { const q = (hash(i * 3) + t * (0.2 + 0.2 * hash(i))) % 1; m.position.set((hash(i * 7) - 0.5) * 2 + 0.04 * Math.sin(t * 4 + i), -0.7 + q * (WL + 0.6), -1.9 - 0.3 * hash(i)); });

// confetti / sparkles / hairspray / question marks
const CONF = [0xff7fb0, 0xffd21f, 0x5ad0c8, 0xffffff, 0xa878d8];
const confetti = Array.from({ length: 90 }, (_, i) => { const m = add(new THREE.PlaneGeometry(0.035, 0.05), mat(CONF[i % 5], 0.6, 0, { side: THREE.DoubleSide, emissive: CONF[i % 5], emissiveIntensity: 0.25 }), 0, 0, 0, scene, false); m.visible = false; return m; });
const starTex = canvasTex(128, 128, (c) => { c.translate(64, 64); c.fillStyle = '#fff6c0'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 13 : 60; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); });
const stars = Array.from({ length: 14 }, () => { const m = add(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshBasicMaterial({ map: starTex, alphaTest: 0.4, color: new THREE.Color(1.5, 1.3, 0.8) }), 0, 0, 0, scene, false); m.visible = false; return m; });
const steamTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
const puffs = Array.from({ length: 12 }, () => { const m = add(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: steamTex, transparent: true, depthWrite: false }), 0, 0, 0, scene, false); m.visible = false; return m; });

// ---------- characters: one canvas-textured billboard each ----------
const people = {};
const contactTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
for (const id of Object.keys(CAST)) {
  const S = CAST[id], k = S.k ?? 1, cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const h = 1.55 * k;
  const m = S.ghost ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, color: new THREE.Color(0.85, 0.95, 1.15), depthWrite: false, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16, side: THREE.DoubleSide });
  if (S.duo) { m.color.setRGB(0.62, 0.47, 0.5); m.emissiveIntensity = 0.12; }      // the set lights wash the skin tones out otherwise
  const g = new THREE.Group(); g.visible = false; scene.add(g); const plane = add(new THREE.PlaneGeometry(h / 2, h), m, 0, h / 2 - 0.045 * k, 0, g); plane.receiveShadow = false; plane.castShadow = !S.ghost;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.7 * k, 0.32 * k), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; g.add(shadow);
  people[id] = { cv, ctx: cv.getContext('2d'), tex, g, plane, shadow, ghost: !!S.ghost };
}

// ---------- lights ----------
const hemi = new THREE.HemisphereLight(0xffffff, 0x887766, 0.6); scene.add(hemi);
const key = new THREE.SpotLight(0xffe2b4, 30, 18, 0.95, 0.7, 1.3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.camera.near = 0.3; scene.add(key, key.target);
const sun = new THREE.DirectionalLight(0xffc880, 0.5); scene.add(sun, sun.target);
const disL = [0xff5aa8, 0x5ac8ff].map((c) => { const l = new THREE.PointLight(c, 0, 6, 1.4); scene.add(l); return l; });
// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
// p: props in the shot, { name: [x, y, z, scale, ry, rz] } or a function (t, tl) => that array. fx(t, tl): canvases and moving parts.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const P = (id, x, ps, z = ZT, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 36, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.12, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const HD = 1.34, HA = 1.28, HM = 1.17, ZT = -2.2, ZS = -1.9;      // head centres (him/her, dad, mum); the line behind the table; the line people stand on
const PW = [0, 2.42, -3.33, 1], TK = [0.05, 0.75, -1.5, 1];       // where the portrait hangs; where the turkey stands
const slam = (x, y, z, at, s = 1, ry = 0) => (t) => [x, y + 0.012 * Math.sin(t * 2.4), z, t < at ? 0 : s * Math.max(0.01, pop(t, at, 0.26)), ry + 0.05 * Math.sin(t * 1.7), -0.03];
const docAt = [0, 1.46, -1.6, 1], docCam = (d = 0.03) => mv([-0.12, 1.5, 1.02], [d, 1.42, 0.68], [0, 1.3, -1.6], 47, [0, 1.46, -1.6], 0.003);
const FALL = 46.22;      // he drops out of the portrait

const SHOTS = [
  // ================= HOOK
  // "My father offered me and my mother"
  S(0, 'study', null, mv([-0.12, 1.42, 1.7], [0.03, 1.36, 1.25], [0, 1.16, -2.1], 45, [0, 1.2, -2.0]), [P('dad', 0, { expr: 'neutral', gaze: 0.4, arms: 'give', talk: true }, -2.68), P('him', -0.6, (tl, t) => ({ expr: t < 0.7 ? 'neutral' : 'shock', gaze: 1, arms: 'down' }), -1.62), P('mum', 0.62, (tl, t) => ({ expr: t < 0.95 ? 'neutral' : 'shock', gaze: -1, arms: t < 0.95 ? 'down' : 'cheeks' }), -1.62)], { p: { hoard: (t) => [0, 0.78, -2.02 + 0.14 * easeOut(seg(t, 0.05, 0.6)), 1] } }),
  // "$30 million"
  S(1.28, 'study', 'zoom', mv([0.1, 1.5, 0.95], [-0.02, 1.46, 0.6], [0, 1.3, -2.1], 46, [0, 1.6, -1.9]), [P('dad', 0, { expr: 'smug', gaze: 0, arms: 'hips' }, -2.75)], { rain: 1.3, p: { hoard: [0, 0.78, -1.9, 1.25], n30: slam(0, 1.94, -1.75, 1.32, 0.88) } }),
  // "to disappear from his life forever,"
  S(2.5, 'dining', 'push', mv([-0.16, 2.3, 0.0], [0.05, 2.28, -0.4], [0, 2.14, -3.3], 47, [0, 2.4, -3.3], 0.004), [], { p: { port: PW, sci: (t) => { const u = seg(t, 2.6, 3.72); return [lerp(-0.36, -0.3, u) + 0.03 * Math.sin(t * 9), 2.92 - 0.98 * u, -3.2, 0.85, 0, 2.95 + 0.12 * Math.sin(t * 9)]; } }, fx: (t) => { snip(t, 13); drawPort(t < 3.76 ? 1 : 0, t < 3.86 ? 1 : 0, seg(t, 2.6, 3.7)); } }),
  // "and the worst part is,"
  S(4.3, 'dining', 'pull', on(0, ZT, HD, 2.3, 1.95, 0.08, 40, 0.03), [P('him', 0, (tl, t) => ({ expr: 'sad', gaze: t < 4.7 ? -0.5 : 0, arms: 'down', talk: true }))], { p: { port: PW }, fx: () => drawPort(1, 1), mood: 'night' }),
  // "I thought we had a perfect family."
  S(5.32, 'dining', 'pull', mv([0.16, 1.66, 1.75], [-0.03, 1.62, 1.4], [0, 1.5, -2.3], 47, [0, 1.3, ZT]), [P('dad', 0, { expr: 'laugh', gaze: 0, arms: 'up', bob: true }, -2.42), P('him', -0.62, { expr: 'laugh', gaze: 1, arms: 'up', bob: true }), P('mum', 0.62, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true })], { p: { port: PW, turkey: TK }, fx: () => drawPort(1, 1), snap: 6.05 }),
  // ================= BUILD
  // "I'm 26 years old,"
  S(6.84, 'dining', 'push', mv([-0.14, 1.62, 0.9], [0.03, 1.56, 0.55], [0, 1.24, -2.0], 46, [0, 1.4, -2.0]), [P('him', 0, (tl, t) => ({ expr: t < 7.5 ? 'grin' : 'happy', gaze: 0, arms: 'up', hat: true, bob: true }), ZT, 0.24)], { p: { port: PW, cake: [0, 0.76, -1.45, 0.78], n26: slam(0, 1.06, -1.45, 6.98, 0.85) }, fx: () => drawPort(1, 1), confetti: 7.0 }),
  // "and I always believed I had a great"
  S(7.94, 'park', 'pull', mv([-0.2, 1.4, 1.35], [0.04, 1.36, 0.95], [0, 1.2, ZS], 46, [0, 1.2, ZS]), [P('him', -0.44, (tl, t) => ({ expr: t < 8.7 ? 'grin' : 'laugh', gaze: 1, arms: 'clap', bob: true }), ZS), P('dadCas', 0.44, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: t < 8.7 ? 'wave' : 'up', bob: true }), ZS)]),
  // "relationship with my dad,"  - the mug
  S(9.36, 'dining', 'push', mv([-0.24, 1.16, 0.3], [0.05, 1.1, 0.02], [0, 0.86, -1.3], 42, [0, 0.95, -1.2], 0.004), [], { p: { mug: [0, 0.755, -1.28, 1, 0.0] }, fx: () => mugArt(0) }),
  // "but during a Thanksgiving visit,"
  S(10.48, 'dining', 'pull', mv([0.24, 1.5, 0.7], [0.0, 1.72, 1.5], [0, 1.2, -1.9], 48, [0, 1.0, -1.6], 0.006, [0, 1.44, -2.1]), [P('dad', 0, (tl, t) => ({ expr: 'neutral', gaze: -0.6, arms: 'down' }), -2.42), P('him', -0.62, { expr: 'grin', gaze: 1, arms: 'clap', bob: true }), P('mum', 0.62, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true })], { p: { port: PW, turkey: TK }, fx: () => drawPort(1, 1) }),
  // "he decided to tell us the truth."
  S(11.76, 'dining', 'push', on(0, -2.3, HA, 2.0, 1.45, 0.07, 40, 0.04), [P('dad', 0, (tl, t) => ({ expr: t < 12.3 ? 'full0' : 'squint', gaze: t < 12.3 ? -0.6 : 0, arms: t < 12.3 ? 'glass' : 'down', prop: 'glass', talk: t > 12.1 && t < 13.0, sweat: true }), -2.3)], { p: { port: PW }, fx: () => drawPort(1, 1) }),
  // "He admitted that he had been having an affair"
  S(13.34, 'home2', 'whip 1', mv([-0.18, 1.42, 1.3], [0.04, 1.36, 0.85], [0, 1.18, ZS], 46, [0, 1.2, ZS]), [P('dadCas', -0.38, (tl, t) => ({ expr: 'grin', gaze: 1, arms: t < 14.4 ? 'give' : 'heart', bob: true }), ZS), P('lady', 0.38, (tl, t) => ({ expr: t < 14.4 ? 'neutral' : 'laugh', gaze: -1, arms: 'clap', bob: true }), ZS)], { hearts: [0, 1.75, ZS + 0.1] }),
  // "for eight years,"
  S(14.88, 'study', 'push', mv([-0.05, 1.3, 0.38], [0.03, 1.24, 0.06], [0, 1.12, -1.7], 47, [0, 1.2, -1.7], 0.004), [], { cal: [14.92, 0.09, 8] }),
  // "and he had a six-year-old daughter with the other woman."
  S(16.1, 'home2', 'pull', mv([0.16, 1.06, 0.45], [-0.02, 1.44, 1.75], [0, 0.86, -1.6], 47, [0, 0.8, -1.55], 0.006, [0, 1.16, -1.8]), [P('kid', 0, (tl, t) => ({ expr: 'laugh', gaze: 0, arms: 'up', bob: true }), -1.55, (tl) => 0.09 * Math.abs(Math.sin(tl * 7))), P('lady', 0.56, (tl, t) => ({ expr: 'neutral', gaze: -0.8, arms: 'wave' }), -2.05), P('dadCas', -0.56, { expr: 'grin', gaze: 0.8, arms: 'clap', bob: true }, -2.05)], { p: { ball6: (t) => [0.3, 0.02 + 0.04 * Math.sin(t * 5), -1.5, 0.74, 0, -0.06] } }),
  // "Then he told us something that completely"
  S(18.1, 'dining', 'whip -1', mv([-0.16, 1.58, 1.25], [0.03, 1.5, 0.8], [0, 1.24, ZT], 46, [0, 1.2, ZT]), [P('him', -0.44, (tl, t) => ({ expr: t < 19.0 ? 'confused' : 'shock', gaze: t < 19.0 ? 1 : 0, arms: 'down' })), P('mum', 0.46, (tl, t) => ({ expr: t < 19.0 ? 'sad' : 'shock', gaze: 0, arms: t < 19.0 ? 'down' : 'cheeks' }))], { p: { port: PW, turkey: TK }, fx: () => drawPort(1, 1) }),
  // "changed how I saw him."
  S(19.48, 'dining', 'push', mv([0.2, 1.14, 0.1], [-0.02, 1.08, -0.1], [0, 0.88, -1.3], 42, [0, 0.95, -1.2], 0.004), [], { mood: 'night', p: { mug: (t) => [0, 0.755, -1.28, 1, 0.012 * Math.sin(t * 60) * (t < 20.35 ? 1 : 0)] }, fx: (t) => mugArt(seg(t, 19.6, 20.3)) }),
  // "He said he loved his other family more than us,"
  S(20.76, 'stage', 'pull', mv([-0.24, 1.42, 1.7], [0.02, 1.36, 1.38], [0, 1.02, -2.0], 48, [0, 1.3, -2.0]), [], { p: { scale: [0, 0.02, -2.0, 0.84] }, fx: (t) => { drawPort(1, 1); scale(0.02 * Math.sin(t * 3) + 0.36 * backOut(seg(t, 21.75, 22.25)) + 0.02 * spring(t, 22.25, 3, 4)); pans[0].it.new.visible = pans[1].it.old.visible = true; } }),
  // "and that he had no emotional attachment"  - snip
  S(22.92, 'stage', 'push', mv([0.18, 1.46, 1.5], [-0.03, 1.4, 1.15], [0, 1.16, -2.0], 47, [0, 1.1, -2.0]), [P('dad', 0, (tl, t) => ({ expr: t < 23.6 ? 'squint' : 'smug', gaze: 0, arms: 'down' }), -2.05), P('him', -0.7, (tl, t) => ({ expr: t < 24.0 ? 'sad' : 'shock', gaze: 1, arms: 'down' }), -2.05), P('mum', 0.7, (tl, t) => ({ expr: t < 24.1 ? 'sad' : 'shock', gaze: -1, arms: 'down' }), -2.05)], { p: { rope: [0, 0, -1.9, 1], sci: (t) => { const u = easeInOut(seg(t, 23.1, 23.9)), v = seg(t, 24.02, 24.3); return [lerp(-0.7, -0.33, u) + 0.66 * v * 0, lerp(1.7, 0.96, u) + 0.5 * v, -1.8, 1.0, 0, 3.14 + 0.1 * Math.sin(t * 9)]; } }, fx: (t) => { snip(t, 8); cutRopes(t, 23.98); } }),
  // "to my mother or me anymore,"
  S(24.46, 'stage', 'whip 1', mv([-0.2, 1.4, 1.1], [0.03, 1.34, 0.75], [0, 1.16, -2.0], 46, [0, 1.2, -2.0]), [P('mum', -0.42, (tl, t) => ({ expr: 'sad', gaze: t < 25.0 ? 0 : 1, arms: t < 25.0 ? 'cover' : 'down' }), -2.0), P('him', 0.42, (tl, t) => ({ expr: 'sad', gaze: t < 25.1 ? -1 : 0, arms: 'down' }), -2.0)], { mood: 'night' }),
  // "but he wasn't finished."
  S(25.74, 'dining', 'zoom', on(0, -2.3, HA, 1.75, 1.42, 0.05, 40, 0.02), [P('dad', 0, (tl, t) => ({ expr: t < 26.1 ? 'smug' : 'sly', gaze: 0, arms: 'hips' }), -2.3)], { p: { port: PW }, fx: () => drawPort(1, 1) }),
  // ================= EXPLANATION
  // "He wanted an immediate divorce"
  S(26.8, 'study', 'push', docCam(), [], { p: { doc: docAt }, fx: (t) => doc('divorce', seg(t, 27.36, 27.5), seg(t, 27.7, 28.1)), stamp: 27.5 }),
  // "and offered us a deal."
  S(28.28, 'study', 'pull', mv([0.14, 1.46, 0.75], [-0.03, 1.4, 0.4], [0, 1.2, -2.6], 45, [0, 1.25, -2.65]), [P('dad', 0, { expr: 'smug', gaze: 0, arms: 'give', talk: true }, -2.68)], { p: { sheet: [0, 0.782, -1.95, 1], pen: [0.3, 0.79, -1.95, 0.8] } }),
  // "My mother could keep our current house"
  S(29.1, 'study', 'whip 1', mv([-0.16, 1.4, 0.7], [0.03, 1.34, 0.35], [0, 1.1, -2.4], 45, [0, 1.1, -2.2]), [P('mum', -0.16, (tl, t) => ({ expr: t < 29.9 ? 'sad' : 'neutral', gaze: 0.8, gazeY: 0.8, arms: 'hold' }), -2.68)], { p: { house: (t) => [0.32, 0.78, -1.98, 0.95 * pop(t, 29.56, 0.3), -0.35 + 0.12 * (t - 29.1)] } }),
  // "and receive $15 million in cash."
  S(30.54, 'study', 'pull', mv([0.16, 1.56, 0.95], [-0.02, 1.5, 0.6], [0, 1.34, -2.3], 46, [0, 1.5, -2.1]), [P('mum', 0, (tl, t) => ({ expr: t < 31.0 ? 'confused' : 'shock', gaze: 0, gazeY: t < 31.0 ? 0 : -1, arms: t < 31.0 ? 'down' : 'cheeks' }), -2.75)], { rain: 31.75, p: { house: [-0.62, 0.78, -2.0, 0.9, 0.3], hoard: (t) => [0.1, 0.78 + 1.4 * (1 - easeOut(seg(t, 30.95, 31.25))) ** 2, -1.95, t < 30.95 ? 0 : 0.95], n15m: slam(0, 2.05, -1.8, 31.0, 0.94) } }),
  // "I would receive another $15 million."
  S(32.78, 'study', 'whip -1', mv([-0.14, 1.52, 0.9], [0.03, 1.48, 0.55], [0, 1.36, -2.3], 46, [0, 1.5, -2.1]), [P('him', 0, (tl, t) => ({ expr: t < 33.5 ? 'confused' : 'sad', gaze: 0, gazeY: t < 33.5 ? -0.4 : 0, arms: t < 33.5 ? 'shrug' : 'down' }), -2.75)], { p: { tower: (t) => [-0.5, 0.78 - 0.66 * (1 - easeOut(seg(t, 33.2, 33.6))), -2.0, 0.82], n15h: slam(0, 2.08, -1.8, 33.54, 0.94) } }),
  // "That's $30 million combined."
  S(34.38, 'study', 'pull', mv([0.2, 1.62, 1.5], [-0.02, 1.56, 1.95], [0, 1.34, -2.1], 47, [0, 1.5, -1.9]), [P('him', -0.66, { expr: 'sad', gaze: 0.6, arms: 'down' }, -1.48), P('mum', 0.66, { expr: 'sad', gaze: -0.6, arms: 'down' }, -1.48), P('dad', 0, (tl, t) => ({ expr: 'grin', gaze: 0, arms: 'up' }), -2.75)], { rain: 34.5, p: { hoard: [0, 0.78, -1.95, 1.05], n30: slam(0, 2.12, -1.9, 34.64, 1.0) } }),
  // "In exchange, we had to accept that he was"
  S(36.24, 'study', 'push', docCam(-0.02), [], { p: { doc: docAt }, fx: (t) => doc('terms', seg(t, 36.35, 36.55), seg(t, 37.3, 37.5)) }),
  // "starting a new life,"  - the new family picture goes up
  S(37.76, 'home2', 'pull', mv([-0.16, 1.62, 1.5], [0.03, 1.58, 1.15], [0, 1.5, -2.2], 47, [0, 1.3, ZS]), [P('dadCas', -0.52, { expr: 'laugh', gaze: 0.6, arms: 'up', bob: true }, -2.05), P('lady', 0.52, { expr: 'laugh', gaze: -0.6, arms: 'clap', bob: true }, -2.05), P('kid', 0, { expr: 'laugh', gaze: 0, arms: 'up', bob: true }, -2.62, (tl) => 0.62 + 0.07 * Math.abs(Math.sin(tl * 8)))], { p: { newport: (t) => [0, 2.5, -3.32, 0.86, 0, 0.1 * (1 - seg(t, 37.9, 38.3)) + 0.03 * spring(t, 38.3, 2.5, 4)] } }),
  // "and we would never be part of it again."  - outside, in the snow
  S(38.9, 'porch', 'pull', mv([0.2, 1.56, 0.5], [-0.02, 1.68, 1.35], [0, 1.6, -2.4], 48, [0, 1.3, ZS]), [P('him', -0.5, (tl, t) => ({ expr: 'sad', gaze: 0.7, arms: 'down' }), ZS), P('mum', 0.5, { expr: 'sad', gaze: -0.7, arms: 'hold' }, ZS)], { fx: snowAt }),
  // "I asked him what that meant for the future."
  S(40.44, 'study', 'whip 1', mv([-0.18, 1.46, 1.2], [0.04, 1.4, 0.8], [0, 1.2, -1.75], 46, [0, 1.25, -1.65]), [P('him', -0.44, (tl, t) => ({ expr: 'sad', gaze: 1, arms: t < 41.2 ? 'point' : 'give', talk: t < 41.7 }), -1.6), P('dad', 0.44, (tl, t) => ({ expr: 'bored', gaze: t < 41.3 ? -1 : 0.6, arms: 'cross' }), -1.6)]),
  // "Would he come to my wedding?"
  S(41.92, 'wed', 'pull', mv([-0.14, 1.48, 2.0], [0.06, 1.44, 1.75], [0.06, 1.16, -2.0], 47, [0, 1.2, -2.0]), [P('himWed', -0.55, (tl, t) => ({ expr: t < 42.3 ? 'grin' : 'sad', gaze: t < 42.3 ? 0 : 1, arms: 'down' }), -2.05), P('herWed', 0.02, (tl, t) => ({ expr: t < 42.3 ? 'grin' : 'sad', gaze: t < 42.3 ? 0 : 1, arms: 'hold', prop: 'bouquet' }), -2.05)], { p: { seat: [0.55, 0, -1.9, 1.12, -0.2] }, fix: 1 }),
  // "Would we still celebrate holidays together?"
  S(42.84, 'dining', 'push', mv([0.18, 1.6, 1.4], [-0.02, 1.54, 1.05], [0, 1.34, -2.2], 47, [0, 1.2, ZT]), [P('him', -0.62, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'down', hat: true })), P('mum', 0.62, { expr: 'sad', gaze: -1, arms: 'down' })], { p: { xtree: [0, 0, -3.0, 1.08], seat: [0, 0.32, -2.1, 1.0], turkey: TK } }),
  // "His answer was simple."
  S(44.6, 'study', 'push', on(0, -2.4, HA, 2.0, 1.3, 0.05, 38, 0.02), [P('dad', 0, (tl, t) => ({ expr: 'bored', gaze: 0, arms: 'cross' }), -2.55)], { mood: 'night' }),
  // "He told me he wasn't my father anymore."  - he falls out of the picture. Silence.
  S(45.66, 'dining', 'push', mv([-0.12, 2.28, -0.05], [0.0, 2.26, -0.5], [-0.06, 2.06, -3.3], 47, [0, 2.4, -3.3], 0.004), [], { mood: 'night', p: { port: PW, cutHim: (t) => { const q = t - FALL; if (q < 0) return [0, 0, 0, 0]; const u = clamp(q / 1.15), e = u * u; return [PW[0] + HIMP[0] - 0.12 * Math.sin(q * 5) * u, PW[1] + HIMP[1] - 1.75 * e, PW[2] + 0.06 + 0.35 * smooth(clamp(q / 0.35)), u >= 1 ? 0 : 1, 0.5 * Math.sin(q * 4.2) * u, 0.75 * u * Math.sin(q * 3.1 + 0.4)]; } }, fx: (t) => drawPort(t < FALL ? 1 : 0, 1, seg(t, 45.8, FALL - 0.04) * (t < FALL ? 1 : 0), 0, 0) }),
  // "I couldn't understand how someone"
  S(47.74, 'dining', 'pull', mv([0.12, 1.6, 1.15], [-0.03, 1.58, 1.45], [0, 1.4, -2.6], 47, [0, 1.35, ZS]), [P('him', 0, (tl, t) => ({ expr: 'sad', gaze: 0, arms: 'down', gazeY: t < 48.3 ? 1 : 0 }), -2.2)], { mood: 'night', p: { port: PW }, fx: () => drawPort(0, 1) }),
  // "who had been such a big part of my childhood"
  S(48.84, 'park', 'pull', mv([-0.2, 1.3, 1.35], [0.04, 1.34, 1.05], [0, 1.24, ZS], 47, [0, 1.1, ZS]), [P('himKid', -0.36, { expr: 'laugh', gaze: 1, arms: 'up', bob: true }, ZS, (tl) => 0.07 * Math.abs(Math.sin(tl * 6))), P('dadCas', 0.36, { expr: 'laugh', gaze: -1, arms: 'wave', bob: true }, ZS)], { mood: 'flash', p: { kite: (t) => [-0.5 + 0.12 * Math.sin(t * 1.9), 2.2 + 0.08 * Math.sin(t * 2.7), -2.6, 0.95, 0.3, 0.3 + 0.16 * Math.sin(t * 2.2)] } }),
  // "could suddenly decide that we meant nothing to him."  - he just walks off
  S(50.88, 'park', 'push', mv([0.12, 1.22, 1.0], [-0.06, 1.16, 0.7], [0.06, 1.06, -2.0], 46, [-0.2, 0.95, ZS], 0.006, [0.0, 1.0, -2.0]), [P('himKid', -0.28, (tl, t) => ({ expr: t < 51.4 ? 'full0' : 'sad', gaze: t < 52.2 ? 1 : 0, arms: 'down' }), ZS), P('dadCas', (tl) => 0.34 + 0.42 * tl, { expr: 'bored', gaze: 1, arms: 'down', walk: true }, (tl) => ZS - 1.15 * tl)], { mood: 'flash' }),
  // "When I shared the story on Reddit,"
  S(52.86, 'room', 'whip 1', mv([-0.18, 1.5, 1.3], [0.03, 1.44, 0.9], [0, 1.24, ZS], 46, [0, 1.2, ZS]), [P('him', -0.44, (tl, t) => ({ expr: 'sad', gaze: 0, gazeY: 1, arms: 'hold', prop: 'phone' }), ZS), P('herHood', 0.44, { expr: 'sad', gaze: -1, arms: 'hold' }, ZS)]),
  // "people told me to take the money and walk away,"
  S(54.16, 'room', 'push', mv([-0.14, 1.58, 0.62], [0.03, 1.5, 0.3], [0, 1.34, -1.7], 47, [0, 1.5, -1.7], 0.003), [], { p: { phone: [0, 1.5, -1.7, 1, 0.0] }, fx: (t) => phone([seg(t, 54.3, 54.5), seg(t, 54.84, 55.04), seg(t, 55.3, 55.5)]) }),
  // "but I didn't see it that way."
  S(55.9, 'room', 'pull', mv([0.16, 1.5, 1.25], [-0.03, 1.44, 0.9], [0, 1.24, ZS], 46, [0, 1.2, ZS]), [P('him', -0.44, (tl, t) => ({ expr: 'squint', gaze: Math.sin(t * 11) * 0.8, arms: 'cross' }), ZS), P('herHood', 0.44, { expr: 'sad', gaze: -1, arms: 'down' }, ZS)]),
  // "My mother was considering the offer because it would secure her future."
  S(56.96, 'dining', 'whip 1', mv([-0.3, 1.48, 0.7], [0.08, 1.4, 0.3], [-0.02, 1.16, -2.0], 46, [0, 1.15, -2.0]), [P('mum', 0, (tl, t) => ({ expr: t < 58.5 ? 'confused' : 'sad', gaze: t < 57.8 ? -0.7 : t < 58.7 ? 0.7 : 0, gazeY: 1, arms: 'hold' }))], { p: { port: PW, sheet: [-0.42, 0.755, -1.42, 1.0, 0.2], pen: [-0.2, 0.77, -1.4, 0.8], hoard: (t) => [0.42, 0.755, -1.45, 0.62 * pop(t, 58.62, 0.3)], house: (t) => [0.45, 0.755 + 0.16 * pop(t, 59.0, 0.25), -1.45, 0.8 * pop(t, 59.0, 0.25), -0.3] }, fx: () => drawPort(0, 1) }),
  // "I felt like accepting it meant putting a price"  - the tag drops round his neck
  S(59.76, 'stage', 'whip -1', mv([-0.14, 1.3, 0.8], [0.03, 1.22, 0.5], [0, 0.93, -2.0], 45, [0, 1.2, -2.0]), [P('him', 0, (tl, t) => ({ expr: t < 61.05 ? 'sad' : 'full0', gaze: 0, gazeY: t < 61.05 ? 0 : 1, arms: 'down' }), -2.0)], { p: { tagH: (t) => { const q = seg(t, 60.86, 61.14); return [0, 0.8 + 1.6 * (1 - q * q), -1.86, t < 60.86 ? 0 : 0.78, 0, 0.32 * spring(t, 61.14, 1.6, 2.4)]; } } }),
  // "on the relationship I thought I had with my father,"
  S(61.42, 'stage', 'push', mv([0.16, 1.7, 0.4], [-0.03, 1.62, 0.0], [0, 1.44, -2.4], 47, [0, 1.6, -2.4], 0.005), [], { p: { port: [0, 1.7, -2.45, 1.05], tagR: (t) => { const q = seg(t, 61.56, 61.8); return [0.04, 1.22 + 1.3 * (1 - q * q), -2.28, 1.25, 0, 0.26 * spring(t, 61.8, 1.4, 1.7) - 0.05]; } }, fx: () => drawPort(1, 1) }),
  // "and there was another concern."
  S(63.4, 'study', 'pull', mv([-0.16, 1.46, 1.2], [0.03, 1.42, 0.85], [0, 1.24, -1.75], 46, [0, 1.25, -1.65]), [P('him', -0.44, (tl, t) => ({ expr: t < 63.8 ? 'squint' : 'smug', gaze: 1, arms: t < 63.8 ? 'down' : 'idea', talk: true }), -1.6), P('herSuit', 0.44, (tl, t) => ({ expr: 'judge', gaze: -1, arms: 'cross' }), -1.6)]),
  // "His company was privately owned,"
  S(64.54, 'ice', 'pull', mv([-0.2, 2.24, 0.2], [0.03, 2.16, 0.0], [0, 2.04, -2.5], 47, [0, 2.1, -2.5]), [], { p: { private: (t) => [0.1, 1.82, -2.2, t < 65.1 ? 0 : pop(t, 65.1, 0.2), 0, -0.12] }, fx: bubAt }),
  // "so we didn't actually know its full value."  - and down we go
  S(65.92, 'ice', 'push', mv([0.03, 2.1, 0.25], [-0.03, 0.95, 0.55], [0, 1.96, -2.5], 48, [0, 1.0, -2.4], 0.005, [0, 0.72, -2.5]), [], { p: { private: [0.1, 1.82, -2.2, 1, 0, -0.12], qq: slam(0, 0.98, -1.85, 66.78) }, fx: bubAt }),
  // "I even said we should get everything properly evaluated"
  S(67.6, 'dining', 'pull', mv([-0.18, 1.54, 1.2], [0.03, 1.48, 0.8], [0, 1.24, ZT], 46, [0, 1.2, ZT]), [P('him', -0.44, (tl, t) => ({ expr: t < 68.3 ? 'grin' : 'squint', gaze: t < 68.3 ? 1 : 0.5, arms: t < 68.3 ? 'point' : 'give', gazeY: t < 68.3 ? 0 : 1, talk: true })), P('mum', 0.46, (tl, t) => ({ expr: t < 68.8 ? 'confused' : 'neutral', gaze: -1, arms: 'hold' }))], { p: { port: PW, sheet: [0.0, 0.755, -1.42, 1.1, 0], mag: (t) => [-0.12 + 0.18 * Math.sin((t - 68.3) * 2.6), 0.98, -1.3, pop(t, 68.35, 0.25) * 0.9, 0, 0.1 * Math.sin(t * 3)] }, fx: () => drawPort(0, 1) }),
  // "before my mother signed anything."
  S(69.56, 'study', 'push', docCam(-0.02), [], { p: { doc: docAt, pen: (t) => { const u = easeInOut(seg(t, 69.6, 70.2)), h = seg(t, 70.22, 70.34); return [-0.3 + 0.01 * Math.sin(t * 30) * (1 - h), 1.46 + lerp(0.12, -0.13, u) + 0.16 * h, -1.5, 1.15]; } }, fx: (t) => doc('sign', seg(t, 70.2, 70.34)), stamp: 70.34 }),
  // ================= PAYOFF
  // "$30 million sounds like a dream,"
  S(71.2, 'stage', 'pull', mv([0.2, 1.62, 0.85], [-0.03, 1.58, 1.25], [0, 1.42, -2.0], 47, [0, 1.5, -1.9]), [P('him', 0, (tl, t) => ({ expr: t < 72.3 ? 'grin' : 'happy', gaze: 0, gazeY: -0.5, arms: 'up', bob: true }), -2.3, 0.3)], { rain: 71.0, p: { hoard: [0, 0.02, -1.95, 2.3], n30: slam(0, 2.24, -1.9, 71.34, 0.92) } }),
  // "but imagine finding out that your own father"
  S(73.24, 'dining', 'push', mv([-0.18, 1.6, 1.25], [0.03, 1.56, 0.85], [0, 1.36, -2.6], 47, [0, 1.35, -2.2]), [P('him', 0, (tl, t) => ({ expr: 'sad', gaze: t < 74.2 ? -0.5 : 0, arms: 'down' }), -2.2)], { mood: 'night', p: { port: PW }, fx: () => drawPort(1, 1) }),
  // "thinks that's all it takes to erase you from his life."
  S(75.0, 'dining', 'push', mv([0.1, 2.3, -0.1], [-0.2, 2.28, -0.75], [0, 2.1, -3.3], 47, [0, 2.4, -3.3], 0.004, [-0.24, 2.14, -3.3]), [], { p: { port: PW, eraser: (t) => { const e = seg(t, 75.3, 76.75), [x, y] = erAt(e), k = smooth(seg(t, 75.0, 75.3)), o = seg(t, 76.8, 77.05); return [PW[0] + (SP.him[0] + x * 0.9 - 500) * 0.0015 + 0.5 * (1 - k), PW[1] + (400 - SP.him[1] - y * 0.9) * 0.0015 - 0.4 * (1 - k) - 1.2 * o * o, PW[2] + 0.12, 0.95, 0, 0.25 + 0.15 * Math.sin(t * 13)]; } }, fx: (t) => drawPort(1, 1, 0, seg(t, 75.3, 76.75)) }),
  // "Would you accept the money,"
  S(77.44, 'stage', 'pull', mv([-0.18, 1.5, 1.35], [0.03, 1.44, 1.05], [0, 1.22, -2.0], 46, [0, 1.25, -1.95]), [P('him', -0.44, (tl, t) => ({ expr: 'neutral', gaze: 0, arms: 'give', talk: true }), -1.95), P('her', 0.44, (tl, t) => ({ expr: 'judge', gaze: 0, arms: 'cross' }), -1.95)], { p: { hoard: [0, 0.02, -1.5, 1.2] } }),
  // "or would you refuse it?"  - the pen waits
  S(78.4, 'study', 'push', docCam(0.02), [], { p: { doc: docAt, pen: (t) => { const u = easeInOut(seg(t, 78.5, 78.72)) , v = easeInOut(seg(t, 78.8, 79.08)); return [-0.29 + 0.012 * Math.sin(t * 5), 1.46 + lerp(0.34, 0.24, u) - 0.23 * v + 0.012 * Math.sin(t * 6), -1.5, 1.1]; } }, fx: (t) => doc('choice', seg(t, 78.5, 78.75), seg(t, 78.95, 79.2)) }),
];
export const total = 79.8;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.fix || s.cam.on || s.cast.length > 3 || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.58) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'day'; });
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.at) s = x; return s; };

// ---------- transitions: designed into the camera. Whips only where the story turns sideways, punch-ins only on the 3 big beats ----------
// a shot can name its own way in with `tr`; otherwise kindOf picks it from where the camera has to go
// No hard cuts: every cut is a camera move that carries you into the next shot (owner's rule: "every transition sends you somewhere").
//  push  - next shot is closer / same subject: fly forward through the cut and keep going
//  pull  - next shot is wider: fly back through the cut and land in the wide
//  whip  - next shot is the other person / another part of the room: whip toward where it is (the couple left, the bride right)
//  zoom  - the 3 big punch-ins (`tr: ['zoom']` on the shot)
export const T_OUT = 0.2, T_IN = 0.25, W_OUT = 0.12, W_IN = 0.15;
const camDist = (c, p) => c[p].distanceTo(c.look);
function kindOf(s, n) {
  if (n.tr) return n.tr;
  const dx = n.cam.look.x - s.cam.look.x;
  if (Math.abs(dx) > 0.6) return ['whip', Math.sign(dx)];
  const ds = camDist(s.cam, 'b'), dn = camDist(n.cam, 'a');
  return dn > ds * 1.15 ? ['pull'] : ['push'];
}
SHOTS.forEach((s, i) => { if (SHOTS[i + 1]) SHOTS[i + 1].tin = kindOf(s, SHOTS[i + 1]); });
const NONE = { yaw: 0, push: 0, fov: 1, blur: 0, zoom: 0, flash: 0 };
function transAt(s, ts) {
  const i = SHOTS.indexOf(s), next = SHOTS[i + 1], o = { ...NONE };
  const tin = s.tin, tout = next && next.tin;
  if (!next && ts > total - T_OUT) { const f = seg(ts, total - T_OUT, total), e = f * f; o.push = 0.2 * camDist(s.cam, 'b') * e; o.fov = 1 - 0.1 * e; o.zoom = 0.04 * e; }   // the end flies on into frame 1
  const macro = !!s.macro;
  if (tout) {
    const fast = tout[0] === 'whip' || tout[0] === 'zoom', w = fast ? W_OUT : T_OUT;
    if (ts > next.at - w) {
      const f = seg(ts, next.at - w, next.at), e = f * f, d = camDist(s.cam, 'b');
      if (tout[0] === 'whip') { o.yaw = tout[1] * 0.5 * e; o.blur = 0.12 * f * f; }
      else if (tout[0] === 'zoom') { o.push = (macro ? 0.04 : 0.35) * e; o.fov = 1 - 0.22 * e; o.zoom = 0.14 * e; o.flash = 0.25 * e; }
      else if (tout[0] === 'push') { o.push = 0.22 * d * e; o.fov = 1 - 0.12 * e; o.zoom = 0.05 * e; }
      else { o.push = -0.2 * d * e; o.fov = 1 + 0.1 * e; o.zoom = 0.04 * e; }
    }
  }
  if (tin) {
    const fast = tin[0] === 'whip' || tin[0] === 'zoom', w = fast ? W_IN : T_IN;
    if (ts < s.at + w) {
      const x = seg(ts, s.at, s.at + w), g = (1 - x) ** 3, d = camDist(s.cam, 'a');
      if (tin[0] === 'whip') { o.yaw = -tin[1] * 0.5 * g; o.blur = 0.12 * (1 - x) ** 2; }
      else if (tin[0] === 'zoom') { o.push = -(macro ? 0.02 : 0.2) * g; o.fov = 1 + 0.16 * g; o.zoom = 0.14 * (1 - x) ** 2; o.flash = 0.25 * (1 - x) ** 2; }
      else if (tin[0] === 'push') { o.push = -0.18 * d * g; o.fov = 1 + 0.1 * g; o.zoom = 0.05 * (1 - x) ** 2; }
      else { o.push = 0.16 * d * g; o.fov = 1 - 0.08 * g; o.zoom = 0.04 * (1 - x) ** 2; }
    }
  }
  return o;
}
window.__cuts = SHOTS.slice(1).map((s) => [s.at, s.tin.join(' ')]);
const R = (v, tl, t) => (typeof v === 'function' ? v(tl, t) : v);
const moodAt = (s, t) => R(s.mood, t - s.t0, t);


// ---------- props for the shot ----------
const NOTE_K = [[-0.5, 0.0], [0.48, 0.1], [-0.2, 0.28], [0.22, 0.3], [0, 0.12]];
function dress(s, t) {
  const tl = t - s.at;
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  for (const k in DYN) DYN[k].visible = false;
  disL.forEach((l) => { l.intensity = 0; });
  for (const k in s.p || {}) { if (!s.p[k]) continue; const v = typeof s.p[k] === 'function' ? s.p[k](t, tl) : s.p[k]; show(k, ...v); }
  if (s.fx) s.fx(t, tl);
  if (s.cal) { const [a, d, n] = s.cal, i = flip(t, a, d, n), q = clamp((t - a - i * d) / 0.08); drawCal(i); show('cal', 0, 1.22, -1.7, 1); calG.rotation.x = -0.12 * (1 - q); calG.position.y = 1.22 + 0.014 * Math.sin(q * Math.PI); }
  cashRain.forEach((m, i) => { const q = s.rain !== undefined ? t - s.rain - 0.5 * hash(i * 3) : -1; m.visible = q > 0; if (q <= 0) return; const p = (q * (0.5 + 0.25 * hash(i))) % 1.15; m.position.set((hash(i * 7) - 0.5) * 2.4 + 0.08 * Math.sin(q * 5 + i), 3.2 - p * 2.75, -2.95 + 1.35 * hash(i * 11)); m.rotation.set(q * 4 + i, q * 3 + i * 2, i); });
  confetti.forEach((m, i) => { const q = s.confetti ? t - s.confetti - 0.1 * hash(i) : -1; m.visible = q > 0; if (q <= 0) return; m.position.set((hash(i * 3) - 0.5) * 2.2 * (0.4 + 0.6 * easeOut(clamp(q / 0.5))), 1.5 + 1.2 * easeOut(clamp(q / 0.45)) * (0.4 + 0.6 * hash(i * 5)) - 0.75 * q * q, -2.4 + 1.0 * hash(i * 7)); m.rotation.set(q * 7 + i, q * 5, i); });
  stars.forEach((m) => { m.visible = false; });
  heartM.forEach((m, i) => { m.visible = !!s.hearts; if (!s.hearts) return; const q = (tl * 0.7 + i / heartM.length) % 1, [hx, hy] = NOTE_K[i % 5]; m.position.set(s.hearts[0] + hx * 0.75 + 0.05 * Math.sin(t * 3 + i), s.hearts[1] + hy + 0.55 * q, s.hearts[2]); m.scale.setScalar(Math.max(0.01, 0.9 * Math.sin(Math.PI * q))); m.rotation.z = 0.25 * Math.sin(t * 2.4 + i * 2); });
  puffs.forEach((m) => { m.visible = false; });
}
const heartM = (() => { const s = new THREE.Shape(); s.moveTo(0, -0.1); s.bezierCurveTo(-0.16, 0.02, -0.1, 0.12, 0, 0.05); s.bezierCurveTo(0.1, 0.12, 0.16, 0.02, 0, -0.1); const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2 }); return Array.from({ length: 7 }, () => { const m = add(g, mat(0xf0406a, 0.35, 0, { emissive: 0x601024 }), 0, 0, 0, scene, false); m.visible = false; return m; }); })();

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0), keyP = V(0, 0, 0);
const posed = {};
function pose(t, s) {
  const tl = t - s.t0, u = clamp(tl / s.dur);
  for (const p of Object.values(people)) p.g.visible = false;
  for (const k in posed) delete posed[k];
  for (const [id, x, z, ps, y = 0] of s.cast) {
    const p = people[id], st = R(ps, tl, t) || {}; if (st.hide) continue;
    p.g.visible = true; p.g.position.set(R(x, tl, t), R(y, tl, t), R(z, tl, t)); p.g.scale.setScalar(st.pop ?? 1);
    p.shadow.visible = !p.ghost && p.g.position.y < 0.1; posed[id] = st;
  }
  dress(s, t);
  const E = SETS[s.set], night = s.mood === 'night', dim = night ? 0.42 : 1, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim; if (night) hemi.color.set(0x8a90ff);
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * (night ? 0.12 : 1); sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (night ? 0.8 : 1);
  return u;
}
function drawPeople(t, s) {
  for (const id in posed) { const p = people[id]; drawChar(p.ctx, CAST[id], { t, blinkSeed: hash(id.length * 3.3 + id.charCodeAt(id.length - 1)) * 5, ...posed[id] }); p.tex.needsUpdate = true; }
}
function shoot(t, s, u, k, n) {
  const p = easeInOut(u) * 0.55 + u * 0.45, c = s.cam;      // never fully at rest at the ends: the cut takes over a moving camera
  eye.copy(c.a).lerp(c.b, p); lookV.copy(c.look); if (c.lookB) lookV.lerp(c.lookB, p);
  const near = eye.distanceTo(c.focus) < 1.0 ? 0.25 : 1; eye.x += 0.004 * Math.sin(t * 1.3) * near; eye.y += 0.003 * Math.sin(t * 1.7 + 1) * near;
  if (s.shakeS) { const e = 0.012 * s.shakeS; eye.x += e * Math.sin(t * 47); eye.y += e * Math.sin(t * 61 + 1); lookV.y += e * 0.7 * Math.sin(t * 53 + 2); }
  if (s.stamp !== undefined) { const e = 0.02 * spring(t, s.stamp, 9, 11); eye.y += e; lookV.y += e; }
  const tr = transAt(s, t); camera.fov = c.fov * tr.fov;
  if (tr.push) { const fw = lookV.clone().sub(eye).normalize(); eye.addScaledVector(fw, tr.push); lookV.addScaledVector(fw, tr.push); }
  camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(lookV); if (tr.yaw) camera.rotateY(-tr.yaw);
  camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  if (n === 1) return;
  const F = eye.distanceTo(c.focus), a = Math.sqrt(halton(k + 1, 2)) * c.ap, b = halton(k + 1, 3) * Math.PI * 2, lx = Math.cos(b) * a, ly = Math.sin(b) * a;
  right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
  camera.position.addScaledVector(right, lx).addScaledVector(up, ly); camera.updateMatrixWorld();
  const e = camera.projectionMatrix.elements, jx = halton(k + 1, 5) - 0.5, jy = halton(k + 1, 7) - 0.5;
  e[8] += -e[0] * lx / F + 2 * jx / W; e[9] += -e[5] * ly / F + 2 * jy / H;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
function jitterKey(s, k, n) { const j = n > 1 ? 0.3 : 0; key.position.set(keyP.x + (halton(k + 1, 11) - 0.5) * j, keyP.y, keyP.z + (halton(k + 1, 13) - 0.5) * j); }

// ---------- captions: 1-3 words at a time from the real word timings, each word pops in as it is spoken ----------
const KEYWORDS = new Set("30 15 father disappear forever worst perfect 26 great dad thanksgiving truth affair eight six-year-old daughter woman completely loved more emotional attachment finished divorce deal house cash combined exchange new never future wedding holidays simple anymore understand childhood nothing reddit money away didn't considering secure accepting price relationship concern privately value evaluated signed dream imagine own erase accept refuse".split(' '));
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { if (cur.length && (/^\$/.test(w[0]) || [...cur, w].map((x) => x[0]).join(' ').length > 17)) { CHUNKS.push(cur); cur = []; } cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'-]/g, ''); w.hi = w[3] === 'b' || (!hit && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
}
const capCanvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), cg = capCanvas.getContext('2d');
const capTex = new THREE.CanvasTexture(capCanvas); capTex.colorSpace = THREE.NoColorSpace;
function drawCaption(t) {
  cg.clearRect(0, 0, W, H);
  const c = CHUNKS.find((c) => t >= c.start && t < c.end); if (!c) { capTex.needsUpdate = true; return; }
  cg.font = `${CAP[1]} ${CAP[2]}px "${CAP[0]}"`; cg.textBaseline = 'middle'; cg.lineJoin = 'round';
  const words = c.map((w) => ({ txt: w[0].toUpperCase(), w })), space = cg.measureText(' ').width;
  const lines = [[]]; let wl = 0;
  for (const x of words) { const ww = cg.measureText(x.txt).width; if (wl + ww > W - 160 && lines.at(-1).length) { lines.push([]); wl = 0; } lines.at(-1).push(x); wl += ww + space; }
  lines.forEach((ln, li) => {
    const lw = ln.reduce((a, x) => a + cg.measureText(x.txt).width, 0) + space * (ln.length - 1); let x0 = W / 2 - lw / 2; const y = 1440 + li * CAP[3];
    for (const x of ln) {
      const k = seg(t, x.w[1] - 0.04, x.w[1] + 0.1), ww = cg.measureText(x.txt).width;
      if (k > 0) {
        const sc = 0.6 + 0.4 * backOut(k); cg.save(); cg.translate(x0 + ww / 2, y); cg.scale(sc, sc); cg.globalAlpha = Math.min(1, k * 2);
        cg.lineWidth = CAP[4]; cg.strokeStyle = '#000'; cg.strokeText(x.txt, -ww / 2, 0);
        cg.fillStyle = x.w.hi ? (x.w[3] === 'b' ? '#ff8fc8' : '#ffd21f') : '#ffffff'; cg.fillText(x.txt, -ww / 2, 0); cg.restore();
      }
      x0 += ww + space;
    }
  });
  capTex.needsUpdate = true;
}

// ---------- post ----------
const vert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const addPass = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tex: { value: null }, w: { value: 1 } }, vertexShader: vert,
  fragmentShader: 'uniform sampler2D tex; uniform float w; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tex, vUv).rgb * w, 1.0); }',
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, depthTest: false, depthWrite: false, transparent: true }));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.28, 0.45, 1.35);
const grade = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tex: { value: accum.texture }, cap: { value: capTex }, seed: { value: 0 }, exposure: { value: 1 }, blur: { value: 0 }, zoomB: { value: 0 }, sepia: { value: 0 } }, vertexShader: vert,
  fragmentShader: `uniform sampler2D tex, cap; uniform float seed, exposure, blur, zoomB, sepia; varying vec2 vUv;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
    vec3 aces(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    void main() {
      vec2 d = vUv - 0.5; float ca = dot(d, d) * 0.01;
      vec3 c;
      if (blur + zoomB > 0.0005) {   // transition smear: 32 taps along x (whip) and toward the centre (zoom), with a little colour split
        c = vec3(0.0);
        for (int i = 0; i < 32; i++) { float o = (float(i) + h(vUv * 300.0 + float(i)) ) / 32.0;
          vec2 q = vUv + vec2((o - 0.5) * blur, 0.0) - d * zoomB * o;
          c += vec3(texture2D(tex, q + d * ca * 3.0).r, texture2D(tex, q).g, texture2D(tex, q - d * ca * 3.0).b); }
        c *= exposure / 32.0;
      } else c = vec3(texture2D(tex, vUv + d * ca).r, texture2D(tex, vUv).g, texture2D(tex, vUv - d * ca).b) * exposure;
      c = aces(c);
      { float l = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(c, vec3(l * 1.12, l * 0.95, l * 0.72) + vec3(0.03, 0.015, 0.0), sepia * 0.8); }
      c *= mix(1.0, 0.55, smoothstep(0.3, 0.95, length(d * vec2(1.25, 0.8)) * 1.4));
      c = srgb(c);
      c += (h(vUv * 1000.0) - 0.5) * 0.028;
      vec4 k = texture2D(cap, vUv); c = c * (1.0 - k.a) + k.rgb;
      gl_FragColor = vec4(c, 1.0); }`, depthTest: false, depthWrite: false }));

export function renderAt(t, n = 1) {
  const s = shotAt(t), mood = moodAt(s, t);
  drawCaption(t); pose(t, s); shoot(t, s, clamp((t - s.t0) / s.dur), 0, 1);
  drawPeople(t, s); const drawn = new Set(Object.keys(posed));
  renderer.setRenderTarget(accum); renderer.setClearColor(0x000000, 1); renderer.clear();
  for (let k = 0; k < n; k++) {
    const ts = n === 1 ? t : Math.max(s.t0, t + ((k + 0.5) / n - 0.5) * SHUTTER), u = clamp((ts - s.t0) / s.dur);
    pose(ts, s); for (const id in people) if (!drawn.has(id)) people[id].g.visible = false;
    shoot(ts, s, u, k, n); jitterKey(s, k, n);
    for (const P of Object.values(people)) if (P.g.visible) { const dx = camera.position.x - P.g.position.x, dz = camera.position.z - P.g.position.z; P.plane.rotation.y = Math.atan2(dx, dz); }
    for (const m of puffs) if (m.visible) m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z);
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    addPass.material.uniforms.tex.value = rt.texture; addPass.material.uniforms.w.value = 1 / n;
    renderer.setRenderTarget(accum); renderer.autoClear = false; addPass.render(renderer); renderer.autoClear = true;
  }
  bloom.render(renderer, accum, accum, 0, false);
  grade.material.uniforms.seed.value = (t * 60) % 97;
  const tr = transAt(s, t); grade.material.uniforms.blur.value = tr.blur; grade.material.uniforms.zoomB.value = tr.zoom;
  grade.material.uniforms.exposure.value = (1 + tr.flash + (s.snap && t >= s.snap ? 0.45 * Math.exp(-(t - s.snap) * 9) : 0)); grade.material.uniforms.sepia.value = mood === 'flash' ? 0.4 : 0;   // house rule: no fade-in or fade-out
  renderer.setRenderTarget(null); grade.render(renderer);
}
window.renderAt = renderAt; window.total = total; window.__dbg = { camera, scene };
