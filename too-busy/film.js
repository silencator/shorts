// "I'm too busy." - 2D code-drawn characters in six small 3D school sets.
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

// ---------- six small worlds, all built around the origin; one is visible at a time ----------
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
const bulbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 1.0) });
const clothM = mat(0xfffaf2, 0.9);
const glassM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.08, transparent: true, opacity: 0.35 });
const plateM = mat(0xfbf8f2, 0.22);
function plate(g, x, y, z, r = 0.12) { add(new THREE.CylinderGeometry(r, r * 0.75, 0.014, 32), plateM, x, y + 0.008, z, g); }
function chair(g, x, z, rot = 0, col = 0xf4ead6) { const q = [], b = (w, h, d, px, py, pz) => q.push(new THREE.BoxGeometry(w, h, d).translate(px, py, pz)); for (const s of [-1, 1]) { b(0.03, 0.95, 0.03, s * 0.18, 0.475, -0.18); b(0.03, 0.45, 0.03, s * 0.18, 0.225, 0.18); } b(0.42, 0.04, 0.42, 0, 0.45, 0); for (const y of [0.62, 0.78, 0.92]) b(0.36, 0.035, 0.025, 0, y, -0.18); const m = add(mergeGeometries(q), mat(col, 0.55), x, 0, z, g); m.rotation.y = rot; return m; }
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

// ---------- shared pieces ----------
const dyn = (w, h) => { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const d = { cv, c: cv.getContext('2d'), tex, w, h, k: null, draw(k, fn) { if (k === d.k) return; d.k = k; d.c.setTransform(1, 0, 0, 1, 0, 0); d.c.lineCap = d.c.lineJoin = 'round'; d.c.globalAlpha = 1; d.c.clearRect(0, 0, w, h); fn(d.c, w, h); tex.needsUpdate = true; } }; return d; };
const box = (g, w, h, d, x, y, z, col, rough = 0.6, r = 0.015) => add(rbox(w, h, d, Math.min(r, w * 0.45, h * 0.45, d * 0.45)), typeof col === 'number' ? mat(col, rough) : col, x, y, z, g);
// an autumn morning behind a painted frame
const sky = canvasTex(768, 640, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#8ecbe6'); s.addColorStop(0.75, '#fbe9c4'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,0.75)'; for (const [x, y] of [[180, 120], [560, 190]]) for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(x + (k - 2) * 36, y - 12 * Math.sin(k * 0.8), 42, 25, 0, 0, 7); c.fill(); }
  c.fillStyle = '#c8b070'; c.beginPath(); c.moveTo(0, 470); c.quadraticCurveTo(380, 400, 768, 480); c.lineTo(768, 640); c.lineTo(0, 640); c.fill(); for (let i = 0; i < 6; i++) { const x = 60 + i * 134, y = 440 + 30 * hash(i); c.fillStyle = '#6b4a30'; c.fillRect(x - 7, y, 14, 90); for (let k = 0; k < 11; k++) { c.fillStyle = ['#e0702a', '#f0a83a', '#c84a28'][(i + k) % 3]; c.beginPath(); c.arc(x + 58 * Math.cos(k * 2.4) * Math.sqrt(k / 11), y - 40 + 56 * Math.sin(k * 2.4) * Math.sqrt(k / 11), 30, 0, 7); c.fill(); } } });
function windowW(g, x, y, z, w, h, ry = 0, frame = 0xfff6e4) { const q = new THREE.Group(); q.position.set(x, y, z); q.rotation.y = ry; g.add(q); q.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: sky, fog: false, color: new THREE.Color(0.86, 0.86, 0.86) }))); for (const s of [-1, 1]) { box(q, 0.07, h + 0.12, 0.07, s * w / 2, 0, 0.02, frame); box(q, w + 0.12, 0.07, 0.07, 0, s * h / 2, 0.02, frame); } box(q, 0.04, h, 0.05, 0, 0, 0.02, frame); box(q, w, 0.04, 0.05, 0, 0, 0.02, frame); box(q, w + 0.24, 0.05, 0.16, 0, -h / 2 - 0.05, 0.07, frame); return q; }
function plant(g, x, y, z, s = 1) { add(new THREE.CylinderGeometry(0.13 * s, 0.1 * s, 0.24 * s, 20), mat(0xd9803a, 0.7), x, y + 0.12 * s, z, g); for (let i = 0; i < 11; i++) { const a = i * 2.4, l = add(new THREE.SphereGeometry(0.2 * s, 10, 6), mat(i % 2 ? 0x3f8a54 : 0x57a866, 0.75), x + Math.cos(a) * 0.13 * s, y + (0.42 + 0.025 * i) * s, z + Math.sin(a) * 0.12 * s, g); l.scale.set(0.34, 1.05, 0.12); l.rotation.set(0.5 * Math.sin(a), -a, -0.55 * Math.cos(a)); } }
function lamp(g, x, z, col = 0xe0a02c, y = 2.35) { add(new THREE.CylinderGeometry(0.006, 0.006, 2.9 - y, 6), mat(0x2a2a2a, 0.6), x, y + (2.9 - y) / 2, z, g, false); add(new THREE.SphereGeometry(0.22, 28, 12, 0, 6.3, 0, 1.57), mat(col, 0.4, 0.1, { side: THREE.DoubleSide, emissive: col, emissiveIntensity: 0.25 }), x, y - 0.08, z, g, false); add(new THREE.SphereGeometry(0.06, 14, 10), bulbM, x, y - 0.06, z, g, false); }
const cupW = mat(0xfffaf2, 0.45), cupS = mat(0xc98a52, 0.85), cupL = mat(0x3f2a4a, 0.4);
function cup(g, x, y, z, s = 1, label) { const q = new THREE.Group(); q.position.set(x, y, z); q.scale.setScalar(s); g.add(q); add(new THREE.CylinderGeometry(0.044, 0.032, 0.125, 28), cupW, 0, 0.063, 0, q); add(new THREE.CylinderGeometry(0.0425, 0.0375, 0.056, 28), cupS, 0, 0.066, 0, q); add(new THREE.CylinderGeometry(0.041, 0.048, 0.014, 28), cupL, 0, 0.132, 0, q); if (label) sign(q, 0.066, 0.034, 256, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 26, '#fffaf0'); txt(c, label, w / 2, h / 2 + 4, 76, '#4a2350'); }, 0, 0.066, 0.0455); return q; }
function clock(g, x, y, z, r = 0.24, rim = 0x2f6f6c) { const q = new THREE.Group(); q.position.set(x, y, z); g.add(q); add(new THREE.CircleGeometry(r, 48), mat(0xffffff, 0.5, 0, { emissive: 0xffffff, emissiveIntensity: 0.1, map: canvasTex(512, 512, (c) => { c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(256, 256, 254, 0, 7); c.fill(); for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283, l = i % 5 ? 14 : 30; c.lineWidth = i % 5 ? 5 : 11; c.strokeStyle = '#2a2430'; c.beginPath(); c.moveTo(256 + Math.sin(a) * 238, 256 - Math.cos(a) * 238); c.lineTo(256 + Math.sin(a) * (238 - l), 256 - Math.cos(a) * (238 - l)); c.stroke(); } for (let i = 1; i <= 12; i++) { const a = i / 12 * 6.283; txt(c, String(i), 256 + Math.sin(a) * 172, 258 - Math.cos(a) * 172, 58, '#2a2430'); } }) }), 0, 0, 0, q, false); add(new THREE.TorusGeometry(r * 1.03, r * 0.1, 14, 56), mat(rim, 0.35, 0.2), 0, 0, 0, q);
  const hand = (w, l, col, k) => { const p = new THREE.Group(); p.position.z = 0.01 + k * 0.004; q.add(p); add(new THREE.BoxGeometry(w, l, 0.004), mat(col, 0.5), 0, l / 2 - 0.02, 0, p, false); return p; }; q.h = hand(r * 0.08, r * 0.52, 0x2a2430, 0); q.m = hand(r * 0.06, r * 0.78, 0x2a2430, 1); q.s = hand(r * 0.025, r * 0.9, 0xd8302a, 2); q.set = (h, m, s) => { q.h.rotation.z = -(h + m / 60) / 12 * 6.28319; q.m.rotation.z = -(m + s / 60) / 60 * 6.28319; q.s.rotation.z = -s / 60 * 6.28319; }; q.set(8, 50, 20); return q; }
const poster = (g, x, y, z, w, h, bg, lines, ry = 0) => { const m = sign(g, w, h, 512, (c, W0, H1) => { rr(c, 0, 0, W0, H1, 14, '#fffaf0'); rr(c, 18, 18, W0 - 36, H1 - 36, 8, bg); lines.forEach(([t, fy, sz, col]) => txt(c, t, W0 / 2, H1 * fy, sz, col || '#fff')); }, x, y, z); m.rotation.y = ry; return m; };

// ---------- 1. her office: the help desk that never helps ----------
const officeG = indoor('office', { wall: panel('#ecdcb8', '#2f7874', '#d8a03a'), floor: planks([176, 122, 78], '#6a4424'), hemi: [0xfff2dc, 0x8a7a60, 0.66], sun: [0xffdca8, 0.5, [3, 4, 5]], key: 0xffe6c4, kI: 0.92 });
{ const g = officeG;
  windowW(g, -1.95, 1.72, -3.36, 1.25, 1.1);
  // shelves full of the supplies nobody ever gets
  for (let r = 0; r < 4; r++) box(g, 1.5, 0.045, 0.34, 1.95, 0.5 + r * 0.46, -3.2, 0xb07a48); for (const s of [-1, 1]) box(g, 0.05, 1.95, 0.34, 1.95 + s * 0.75, 0.97, -3.2, 0x8a5a34);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const k = hash(r * 9 + i), x = 1.3 + i * 0.163, y = 0.525 + r * 0.46, col = [0xe8503a, 0xffc83a, 0x3aa0b8, 0x5ab86a, 0xd0407f, 0xf2efe6][Math.floor(k * 6)]; if (r % 2) box(g, 0.12, 0.2 + 0.1 * k, 0.2, x, y + 0.1 + 0.05 * k, -3.16, col, 0.7, 0.008); else { add(new THREE.CylinderGeometry(0.055, 0.055, 0.15 + 0.08 * k, 18), mat(col, 0.5), x, y + 0.075 + 0.04 * k, -3.16, g); } }
  sign(g, 1.3, 0.26, 1024, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 36, '#d0407f'); txt(c, 'SCHOOL SUPPLIES', w / 2, h / 2 + 6, 98, '#fff6e4'); }, 1.95, 2.26, -3.3);
  // the desk
  box(g, 1.5, 0.05, 0.62, 0, 0.75, -1.72, 0xc98a4c, 0.4); box(g, 1.42, 0.72, 0.5, 0, 0.37, -1.74, 0x2f7874, 0.6); box(g, 1.5, 0.07, 0.54, 0, 0.035, -1.72, 0x245a58);
  sign(g, 0.98, 0.3, 1024, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 40, '#fff6e4'); c.lineWidth = 12; c.strokeStyle = '#d8a03a'; c.beginPath(); c.roundRect(20, 20, w - 40, h - 40, 30); c.stroke(); txt(c, 'HELP DESK', w / 2, h / 2 + 6, 150, '#245a58'); }, 0, 0.47, -1.482);
  add(new THREE.SphereGeometry(0.055, 24, 12, 0, 6.3, 0, 1.57), mat(0xe8c050, 0.2, 0.7), 0.08, 0.785, -1.5, g); add(new THREE.SphereGeometry(0.012, 10, 8), mat(0xe8c050, 0.2, 0.7), 0.08, 0.848, -1.5, g); add(new THREE.CylinderGeometry(0.065, 0.07, 0.014, 24), mat(0x3a3030, 0.4), 0.08, 0.782, -1.5, g);
  cup(g, -0.13, 0.775, -1.62, 1.1); plant(g, 3.0, 0, -2.6, 1.7); plant(g, -3.05, 0, -2.9, 1.6);
  poster(g, -0.62, 1.95, -3.37, 0.62, 0.8, '#e0a02c', [['PLEASE', 0.24, 92, '#4a2350'], ['WAIT', 0.46, 140, '#4a2350'], ['(forever)', 0.74, 68, '#4a2350']]);
  sign(g, 0.72, 0.42, 720, (c, w, h) => { rr(c, 0, 0, w, h, 40, '#20242c'); txt(c, 'NOW SERVING', w / 2, 98, 76, '#ffd98a'); txt(c, '001', w / 2, 270, 220, '#ff5a4a'); }, 0.36, 2.16, -3.36); box(g, 0.78, 0.48, 0.05, 0.36, 2.16, -3.4, 0x3a3a44);
  for (const x of [-0.9, 0.9]) lamp(g, x, -2.3, 0xe0a02c, 2.5); }
// her monitor, turned to us: what "busy" looks like
const mon = new THREE.Group(); mon.position.set(0.46, 0.775, -1.7); mon.rotation.y = -0.16; officeG.add(mon); box(mon, 0.46, 0.34, 0.035, 0, 0.29, 0, 0x2a2d36, 0.4); box(mon, 0.05, 0.14, 0.03, 0, 0.09, -0.01, 0x2a2d36); box(mon, 0.2, 0.014, 0.13, 0, 0.007, 0, 0x2a2d36);
const monD = dyn(880, 640); add(new THREE.PlaneGeometry(0.43, 0.31), new THREE.MeshBasicMaterial({ map: monD.tex, color: new THREE.Color(0.85, 0.85, 0.85) }), 0, 0.29, 0.019, mon, false);
function drawMon(t) { const n = Math.floor(t * 3.2), f = clamp((t * 3.2 - n) * 1.7); monD.draw(Math.round((n + f) * 12), (c, w, h) => { c.fillStyle = '#1f8a5a'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 66, 0, '#17323a'); txt(c, 'CARD GAME', 24, 36, 42, '#ffd98a', 900, 'left'); txt(c, 'GAMES TODAY: ' + (41 + Math.floor(n / 6)), w - 24, 36, 38, '#fff', 800, 'right');
  const card = (x, y, v, red, back) => { rr(c, x, y, 104, 144, 12, back ? '#d0407f' : '#fffdf6'); c.lineWidth = 5; c.strokeStyle = back ? '#fff' : '#20242c'; c.beginPath(); c.roundRect(x + (back ? 9 : 0), y + (back ? 9 : 0), back ? 86 : 104, back ? 126 : 144, 10); c.stroke(); if (!back) { txt(c, v, x + 27, y + 32, 42, red ? '#d8202a' : '#20242c'); txt(c, red ? '\u2665' : '\u2660', x + 60, y + 92, 74, red ? '#d8202a' : '#20242c'); } };
  for (let i = 0; i < 7; i++) { const k = 1 + (i + n) % 4; for (let j = 0; j < k; j++) card(26 + i * 120, 256 + j * 44, 'KQJ9876'[(i * 2 + j + n) % 7], (i + j) % 2, j < k - 1 && j < 1); } card(26, 88, '', 0, true); for (let i = 3; i < 7; i++) card(26 + i * 120, 88, 'A234'[(i + n) % 4], i % 2);
  const a = 26 + ((n * 3) % 7) * 120, q = easeOut(f); card(lerp(146, a, q), lerp(88, 330, q), 'QJ98'[n % 4], n % 2); }); }
// the tray of requests that only ever grows
const inbox = new THREE.Group(); inbox.position.set(-0.47, 0.778, -1.66); officeG.add(inbox); for (const s of [-1, 1]) { box(inbox, 0.012, 0.07, 0.24, s * 0.17, 0.035, 0, 0x3a3f4a); box(inbox, 0.34, 0.07, 0.012, 0, 0.035, s * 0.12, 0x3a3f4a); } box(inbox, 0.34, 0.01, 0.24, 0, 0.005, 0, 0x3a3f4a);
sign(inbox, 0.27, 0.066, 512, (c, w, h) => { rr(c, 2, 2, w - 4, h - 4, 20, '#ffd21f'); txt(c, 'REQUESTS', w / 2, h / 2 + 4, 84, '#3a2030'); }, 0, 0.036, 0.1275);
const reqTex = ['CHALK?', 'KEYS?', 'PAPER?', 'HELLO??', 'URGENT!', 'PLEASE?'].map((s, i) => canvasTex(384, 288, (c, w, h) => { c.fillStyle = ['#fffdf6', '#fff2a0', '#d8f0ff', '#ffd8e4', '#ffc8b8', '#dff4d8'][i]; c.fillRect(0, 0, w, h); txt(c, s, w / 2, 96, 82, i > 2 ? '#c8202a' : '#2a2430'); c.fillStyle = '#a8b0bc'; for (let k = 0; k < 3; k++) c.fillRect(40, 168 + k * 34, 304 - k * 60, 11); }));
const reqs = Array.from({ length: 22 }, (_, i) => { const m = add(new THREE.BoxGeometry(0.28, 0.007, 0.195), [0, 1, 2, 3, 4, 5].map((f) => mat(0xffffff, 0.9, 0, f === 2 ? { map: reqTex[i % 6] } : {})), 0, 0, 0, inbox); m.rotation.y = (hash(i * 3) - 0.5) * 0.22; return m; });

// ---------- 2. the staff room ----------
const staffG = indoor('staff', { wall: (c, w, h) => { c.fillStyle = '#e8b85a'; c.fillRect(0, 0, w, h); grain(c, w, h, 2200, '120,70,20', 0.07); const y0 = h * 0.6; for (let r = 0; r < 6; r++) for (let k = 0; k < 16; k++) { c.fillStyle = (r + k) % 2 ? '#f6efe0' : '#eae0cc'; c.fillRect(k * 64 + 2, y0 + r * 52 + 2, 60, 48); } c.fillStyle = '#2f7874'; c.fillRect(0, y0 - 14, w, 16); }, floor: (c, w, h) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#efe4cc' : '#7aa8a0'; c.fillRect(i * 128, k * 128, 127, 127); } }, hemi: [0xfff2dc, 0x9a8060, 0.68], sun: [0xffe0b0, 0.5, [3, 4, 5]], kI: 0.86 });
const boardD = dyn(1100, 760);
{ const g = staffG; box(g, 2.5, 0.86, 0.55, -2.2, 0.43, -3.1, 0x2f7874, 0.55); box(g, 2.6, 0.05, 0.62, -2.2, 0.885, -3.08, 0xf2e4c8, 0.35); for (let i = 0; i < 4; i++) { box(g, 0.56, 0.7, 0.02, -3.12 + i * 0.61, 0.42, -2.82, 0x3a8a84, 0.5); add(new THREE.SphereGeometry(0.02, 10, 8), mat(0xe8c050, 0.25, 0.6), -2.92 + i * 0.61, 0.62, -2.8, g); }
  box(g, 1.8, 0.62, 0.34, -2.45, 2.1, -3.2, 0x3a8a84, 0.5); for (let i = 0; i < 3; i++) box(g, 0.56, 0.54, 0.02, -3.05 + i * 0.6, 2.1, -3.02, 0x2f7874, 0.5);
  box(g, 0.36, 0.44, 0.34, -1.45, 1.13, -3.1, 0xd8502a, 0.3, 0.04); box(g, 0.26, 0.05, 0.12, -1.45, 1.2, -2.9, 0x2a2a30); cup(g, -1.45, 0.94, -2.89, 0.9); for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.045, 0.038, 0.09, 18), mat([0xd0407f, 0xffc83a, 0x3aa0b8, 0xf2efe6][i], 0.35), -2.85 + i * 0.14, 0.955, -2.98, g);
  box(g, 0.78, 1.8, 0.62, 2.95, 0.9, -3.05, 0xf4efe4, 0.3, 0.05); box(g, 0.03, 0.4, 0.03, 2.62, 1.3, -2.71, 0xb8bcc4, 0.3); poster(g, 2.98, 1.35, -2.735, 0.3, 0.22, '#d0407f', [['MINE!', 0.52, 150]]);
  box(g, 1.62, 1.14, 0.04, 0.95, 1.78, -3.38, 0xb07a48); add(new THREE.PlaneGeometry(1.54, 1.064), mat(0xffffff, 0.55, 0, { map: boardD.tex }), 0.95, 1.78, -3.352, g, false);
  plant(g, 2.2, 0, -3.0, 1.3); for (const x of [-1.2, 1.2]) lamp(g, x, -2.2, 0xd8502a, 2.45); }
const staffClock = clock(staffG, -0.42, 2.05, -3.34, 0.27);
function drawCoffee(mode, k = 1) { boardD.draw(mode + Math.round(k * 20), (c, w, h) => { c.fillStyle = '#fbfaf4'; c.fillRect(0, 0, w, h); if (mode === 'run') { txt(c, 'MONDAY', w / 2, 120, 150, '#d0407f'); txt(c, 'COFFEE RUN', w / 2, 270, 128, '#245a58'); [['Languages', 1], ['Maths', 1], ['Science', 1], ['Help desk', 0]].forEach(([s, ok], i) => { txt(c, s, 120, 410 + i * 88, 74, '#2a2430', 800, 'left'); txt(c, ok ? '\u2713' : '...', 930, 410 + i * 88, 90, ok ? '#2f9a54' : '#d8302a'); }); } }); }
drawCoffee('run');
// the table that carries the cups
const tableG = new THREE.Group(); staffG.add(tableG); box(tableG, 1.5, 0.05, 0.6, 0, 0.7, -1.45, 0xc98a4c, 0.4); for (const s of [-1, 1]) for (const d of [-1, 1]) box(tableG, 0.05, 0.68, 0.05, s * 0.66, 0.34, -1.45 + d * 0.22, 0x8a5a34); box(tableG, 1.42, 0.12, 0.03, 0, 0.62, -1.17, 0xa06a3a);

// ---------- 3. the coffee shop counter (no brand, just coffee) ----------
const cafeG = indoor('cafe', { wall: (c, w, h) => { c.fillStyle = '#7a4030'; c.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let k = 0; k < 9; k++) { const q = 0.82 + 0.26 * hash(r * 9 + k); c.fillStyle = `rgb(${188 * q | 0},${98 * q | 0},${68 * q | 0})`; c.fillRect(k * 128 - (r % 2) * 64 + 4, r * 48 + 4, 120, 40); } }, floor: planks([120, 76, 48], '#3a2014'), hemi: [0xfff0dc, 0xb08060, 0.75], sun: [0xffe0b0, 0.5, [3, 4, 5]] });
{ const g = cafeG; box(g, 3.4, 0.98, 0.6, 0, 0.49, -2.0, 0x5a2f4a, 0.55); box(g, 3.5, 0.06, 0.72, 0, 1.0, -2.0, 0xe8d0a8, 0.35); sign(g, 1.9, 0.7, 1200, (c, w, h) => { rr(c, 0, 0, w, h, 60, '#3f2a4a'); c.lineWidth = 14; c.strokeStyle = '#ffd98a'; c.beginPath(); c.roundRect(24, 24, w - 48, h - 48, 44); c.stroke(); txt(c, 'COFFEE', w / 2, h / 2 + 8, 240, '#ffd98a'); }, 0, 1.95, -3.34); for (const x of [-1.1, 0, 1.1]) lamp(g, x, -2.3, 0xe0a02c, 2.4); for (const x of [-1.45, 1.45]) { box(g, 0.8, 0.04, 0.24, x, 1.6, -3.26, 0x9a6a3e); for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 16), mat([0xe0a02c, 0x2f7874, 0xd0407f][i % 3], 0.5), x - 0.3 + i * 0.15, 1.7, -3.26, g); } }
const orderCups = ['ANNA', 'BEN', 'IRIS', 'COACH', 'SAM'].map((s, i) => cup(cafeG, -0.38 + i * 0.19, 1.03, -1.82 + (i % 2) * 0.05, 1.75, s));

// ---------- 4. the classroom ----------
const classG = indoor('class', { wall: panel('#cfe0cc', '#c98f4a', '#8a5a34'), floor: planks([200, 150, 98], '#7a5430'), hemi: [0xfff4e0, 0x9a8a60, 0.68], sun: [0xffe2b0, 0.5, [-3, 4, 5]], kI: 0.88 });
const chalkD = dyn(1500, 800);
{ const g = classG; box(g, 2.56, 1.42, 0.05, 0, 1.62, -3.39, 0xa06a3a); add(new THREE.PlaneGeometry(2.44, 1.301), mat(0xffffff, 0.95, 0, { map: chalkD.tex }), 0, 1.62, -3.36, g, false); box(g, 2.4, 0.04, 0.09, 0, 0.92, -3.33, 0x8a5a34); for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.012, 0.012, 0.08, 8), mat([0xffffff, 0xffd21f, 0xff9ab8][i % 3], 0.9), -0.6 + i * 0.17, 0.952, -3.32, g).rotation.z = 1.57;
  sign(g, 2.5, 0.2, 2048, (c, w, h) => { [...'ABCDEFGHIJKLM'].forEach((s, i) => { rr(c, i * 157 + 6, 8, 145, h - 16, 20, ['#e8503a', '#ffc83a', '#3aa0b8', '#5ab86a'][i % 4]); txt(c, s, i * 157 + 78, h / 2 + 5, 118, '#fffaf0'); }); }, 0, 2.5, -3.36);
  windowW(g, 2.42, 1.7, -3.36, 1.1, 1.15); windowW(g, -3.57, 1.6, -1.6, 1.5, 1.2, Math.PI / 2);
  const s = add(new THREE.SphereGeometry(0.17, 28, 20), mat(0xffffff, 0.45, 0, { map: canvasTex(512, 256, (c, w, h) => { c.fillStyle = '#3f9ac8'; c.fillRect(0, 0, w, h); c.fillStyle = '#6ab86a'; for (let i = 0; i < 11; i++) { c.beginPath(); c.ellipse(hash(i) * w, 50 + hash(i * 3) * 150, 30 + 34 * hash(i * 5), 18 + 24 * hash(i * 7), hash(i) * 3, 0, 7); c.fill(); } }) }), 1.62, 1.03, -2.95, g); s.rotation.z = 0.4; add(new THREE.CylinderGeometry(0.07, 0.09, 0.05, 20), mat(0x8a5a34, 0.5), 1.62, 0.84, -2.95, g); box(g, 0.8, 0.05, 0.45, 1.75, 0.79, -2.95, 0xb07a48); for (const d of [-1, 1]) box(g, 0.05, 0.78, 0.4, 1.75 + d * 0.36, 0.39, -2.95, 0x8a5a34); lamp(g, -1.1, -2.0, 0x2f7874, 2.55); lamp(g, 1.1, -2.0, 0x2f7874, 2.55); }
// the supply cupboard: empty, then filled by the teacher himself
const cupb = new THREE.Group(); cupb.position.set(-1.95, 0, -3.05); classG.add(cupb); for (let r = 0; r < 4; r++) box(cupb, 0.92, 0.04, 0.4, 0, 0.12 + r * 0.46, 0, 0xc98a4c); for (const s of [-1, 1]) box(cupb, 0.04, 1.55, 0.4, s * 0.46, 0.76, 0, 0xa06a3a); box(cupb, 0.92, 1.5, 0.02, 0, 0.76, -0.19, 0x6a4424);
const stock = []; for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { const k = hash(r * 5 + i * 3), col = [0xe8503a, 0xffc83a, 0x3aa0b8, 0x5ab86a, 0xd0407f][(r * 2 + i) % 5], m = i % 2 ? add(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 18), mat(col, 0.5), 0, 0, 0, cupb) : box(cupb, 0.13, 0.26 + 0.06 * k, 0.2, 0, 0, 0, col, 0.6, 0.01); m.userData.p = [-0.34 + i * 0.17, 0.145 + r * 0.46 + 0.13, 0.06]; stock.push(m); }
const desksG = new THREE.Group(); classG.add(desksG); for (const x of [-0.72, -0.24, 0.24, 0.72]) { box(desksG, 0.43, 0.035, 0.34, x, 0.4, -1.42, 0xe0b070, 0.4); for (const s of [-1, 1]) box(desksG, 0.03, 0.38, 0.28, x + s * 0.185, 0.2, -1.44, 0x2f7874, 0.4); box(desksG, 0.15, 0.022, 0.2, x - 0.06, 0.428, -1.4, [0xe8503a, 0x3aa0b8, 0xffc83a, 0x5ab86a][Math.round((x + 0.72) / 0.48)], 0.7, 0.006); }
const CK = '#f4f6ee', chalkT = (c, s, x, y, sz, col = CK, al = 'center') => { txt(c, s, x, y, sz, col, 800, al); };
function chalkBase(c, w, h) { c.fillStyle = '#275c50'; c.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { c.strokeStyle = `rgba(255,255,255,${0.02 + 0.03 * hash(i)})`; c.lineWidth = 20 + 40 * hash(i * 3); c.beginPath(); const x = hash(i * 7) * w, y = hash(i * 5) * h; c.moveTo(x, y); c.lineTo(x + 240, y - 40 + 80 * hash(i)); c.stroke(); } }
const chalkLine = (c, pts, k, col = CK, lw = 13) => { c.strokeStyle = col; c.lineWidth = lw; c.lineCap = c.lineJoin = 'round'; let L = 0; const d = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), tot = d.reduce((a, b) => a + b, 0) * k; c.beginPath(); c.moveTo(...pts[0]); for (let i = 0; i < d.length && L < tot; i++) { const q = Math.min(1, (tot - L) / d[i]); c.lineTo(lerp(pts[i][0], pts[i + 1][0], q), lerp(pts[i][1], pts[i + 1][1], q)); L += d[i]; } c.stroke(); };
const face2 = (c, x, y, r, col, sad) => { c.lineWidth = 11; c.strokeStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.fillStyle = col; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * 0.36, y - r * 0.12, r * 0.1, 0, 7); c.fill(); } c.beginPath(); if (sad) c.arc(x, y + r * 0.66, r * 0.34, Math.PI * 1.15, Math.PI * 1.85); else c.arc(x, y + r * 0.16, r * 0.38, 0.4, Math.PI - 0.4); c.stroke(); };
const DRAW = {
  lesson: (c) => { chalkT(c, 'GOOD MORNING!', 750, 190, 150, '#ffe27a'); chalkT(c, '2 + 2 = 4', 420, 430, 130); chalkT(c, 'Be kind.', 1080, 430, 120, '#ffb0c8'); chalkT(c, 'Answer people.', 750, 640, 120); },
  empty: (c) => { chalkT(c, 'NO CHALK', 340, 300, 100, 'rgba(244,246,238,0.55)'); chalkT(c, 'since fall', 340, 430, 80, 'rgba(244,246,238,0.5)'); },
  // her excuse, sent straight back
  flip: (c, k) => { face2(c, 395, 330, 100, '#ff9ac0'); chalkT(c, 'HER', 395, 520, 96, '#ff9ac0'); face2(c, 1105, 330, 100, CK, k < 0.5); chalkT(c, 'STAFF', 1105, 520, 88); const a = clamp(k / 0.3), b = clamp((k - 0.5) / 0.3); if (k < 0.5) { chalkLine(c, [[530, 340], [970, 340], [905, 285], [970, 340], [905, 395]], a, '#ffe27a', 18); chalkT(c, 'TOO BUSY', 750, 235, 92, '#ffe27a'); } else { chalkLine(c, [[970, 340], [530, 340], [595, 285], [530, 340], [595, 395]], b, '#7fe8d8', 18); chalkT(c, 'TOO BUSY', 750, 235, 92, '#7fe8d8'); } if (b > 0) chalkT(c, 'RETURN TO SENDER', 750, 690, 88, '#7fe8d8'); },
  detention: (c, k) => { chalkT(c, 'DETENTION', 750, 170, 190, '#ff8a8a'); for (let i = 0; i < 4; i++) { const s = 'I will answer her emails.', n = Math.round(clamp(k * 4 - i) * s.length); chalkT(c, s.slice(0, n), 150, 350 + i * 112, 88, CK, 'left'); } },
  verdict: (c, k) => { chalkT(c, 'KARMA?', 495, 130, 88, '#ffe27a'); chalkT(c, 'TOO FAR?', 1022, 130, 88, '#ff9ac0'); chalkLine(c, [[750, 60], [750, 760]], 1, 'rgba(244,246,238,0.6)', 9); const n = Math.round(k * 24); for (let i = 0; i < n; i++) { const sd = i % 2, q = Math.floor(i / 2), g = Math.floor(q / 5), j = q % 5, x = (sd ? 810 : 340) + g * 145 + j * 26, y = 235; if (j < 4) chalkLine(c, [[x, y], [x - 6, y + 120]], 1, CK, 11); else chalkLine(c, [[x - 122, y + 95], [x - 8, y + 25]], 1, CK, 11); } },
};
const setChalk = (mode, k = 0) => chalkD.draw(mode + Math.round(k * 60), (c, w, h) => { chalkBase(c, w, h); DRAW[mode](c, k); });
setChalk('lesson');

// ---------- 5. the corridor ----------
const hallG = indoor('hall', { wall: panel('#f0e2c0', '#e6d2a4', '#d8803a'), floor: (c, w, h) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#f0e6d0' : '#d8b880'; c.fillRect(i * 128, k * 128, 127, 127); } }, fr: 0.32, hemi: [0xfff2dc, 0x9a8060, 0.68], sun: [0xffe0b0, 0.5, [2, 4, 5]], kI: 0.88 });
{ const g = hallG, by = { 0: [], 1: [] }, vents = [], knobs = []; let n = 0; for (let i = 0; i < 19; i++) { const x = -3.42 + i * 0.38; if (x > 0.62 && x < 1.75) continue; const q = new THREE.BoxGeometry(0.36, 1.82, 0.34); q.translate(x, 0.99, -3.2); by[n++ % 2].push(q); for (let v = 0; v < 4; v++) vents.push(new THREE.BoxGeometry(0.2, 0.018, 0.01).translate(x, 1.68 - v * 0.05, -3.026)); knobs.push(new THREE.BoxGeometry(0.03, 0.11, 0.03).translate(x + 0.12, 1.02, -3.02)); }
  add(mergeGeometries(by[0]), mat(0x2f8a84, 0.4, 0.15), 0, 0, 0, g); add(mergeGeometries(by[1]), mat(0xe0a02c, 0.4, 0.15), 0, 0, 0, g); add(mergeGeometries(vents), mat(0x2a2430, 0.7), 0, 0, 0, g); add(mergeGeometries(knobs), mat(0xd8dce4, 0.25, 0.6), 0, 0, 0, g);
  box(g, 1.02, 2.12, 0.08, 1.2, 1.06, -3.37, 0x8a5a34); box(g, 0.88, 2.02, 0.05, 1.2, 1.01, -3.33, 0xd8502a, 0.5); const w = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.56), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05, 0.96, 0.72) })); w.position.set(1.2, 1.5, -3.3); g.add(w); box(g, 0.46, 0.03, 0.02, 1.2, 1.5, -3.295, 0x8a5a34); sign(g, 0.34, 0.17, 256, (c, W0, H1) => { rr(c, 0, 0, W0, H1, 20, '#fffaf0'); txt(c, '2B', W0 / 2, H1 / 2 + 4, 100, '#245a58'); }, 1.2, 1.06, -3.3); add(new THREE.SphereGeometry(0.035, 12, 10), mat(0xe8c050, 0.2, 0.7), 1.54, 0.96, -3.28, g);
  sign(g, 2.6, 0.44, 1600, (c, W0, H1) => { rr(c, 0, 0, W0, H1, 30, '#d0407f'); txt(c, 'EVERY QUESTION MATTERS!', W0 / 2, H1 / 2 + 6, 104, '#fff6e4'); }, -1.35, 2.28, -3.33); poster(g, 2.35, 2.2, -3.02, 0.5, 0.36, '#3aa0b8', [['FALL', 0.34, 130], ['FAIR', 0.7, 130]]);
  for (const z of [-2.6, -0.8]) for (const x of [-1.5, 1.5]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.24), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.4, 1.15) })); l.position.set(x, 2.87, z); g.add(l); } plant(g, 3.05, 0, -2.4, 1.6); }
const hallClock = clock(hallG, 0.12, 2.36, -3.33, 0.22, 0xd8502a);
// the bench where you wait for her
const benchG = new THREE.Group(); hallG.add(benchG); box(benchG, 1.3, 0.05, 0.36, -0.55, 0.42, -2.5, 0xb07a48); for (const s of [-1, 1]) box(benchG, 0.05, 0.42, 0.32, -0.55 + s * 0.55, 0.21, -2.5, 0x3a3f4a);

// ---------- 6. the meeting room ----------
const meetG = indoor('meet', { wall: panel('#466a70', '#2f4a50', '#d8a83a'), floor: planks([132, 84, 54], '#3f2414'), hemi: [0xfff0dc, 0x6a6050, 0.66], sun: [0xffe0b0, 0.45, [3, 4, 5]], key: 0xffe4c0, kI: 1.0, ceil: 0xd8d2c0 });
const scrD = dyn(1200, 800);
{ const g = meetG; box(g, 1.96, 1.34, 0.05, 0, 1.82, -3.39, 0x2a2d36); add(new THREE.PlaneGeometry(1.86, 1.24), new THREE.MeshBasicMaterial({ map: scrD.tex, color: new THREE.Color(0.84, 0.84, 0.84) }), 0, 1.82, -3.36, g, false);
  windowW(g, -2.35, 1.75, -3.36, 1.3, 1.3, 0, 0xd8b070); windowW(g, 2.35, 1.75, -3.36, 1.3, 1.3, 0, 0xd8b070);
  box(g, 3.1, 0.06, 0.8, 0, 0.75, -1.7, 0xa8683a, 0.3); box(g, 2.7, 0.7, 0.08, 0, 0.37, -1.6, 0x7a4424, 0.5); for (const s of [-1, 1]) box(g, 0.1, 0.72, 0.6, s * 1.4, 0.36, -1.7, 0x5a3018); plant(g, -3.05, 0, -2.5, 1.7); plant(g, 3.05, 0, -2.5, 1.7); for (const x of [-1, 1]) lamp(g, x, -1.9, 0xd8a83a, 2.5); for (const [x, z] of [[-0.98, -1.62], [0.96, -1.66], [1.3, -1.6]]) cup(g, x, 0.78, z, 1.05); for (const [x, r] of [[-1.25, 0.2], [1.1, -0.15], [-0.72, -0.1]]) for (let k = 0; k < 3; k++) box(g, 0.2, 0.004, 0.27, x, 0.783 + k * 0.004, -1.5, [0xfffdf6, 0xf4e8cc, 0xffffff][k], 0.9, 0.001).rotation.y = r + k * 0.09; }
const SCR = {
  meet: (c, w) => { c.fillStyle = '#f4ecd8'; c.fillRect(0, 0, w, 800); rr(c, 0, 0, w, 190, 0, '#2f7874'); txt(c, 'STAFF MEETING', w / 2, 102, 118, '#fff6e4'); txt(c, 'Topic: "They are', w / 2, 370, 92, '#2a2430', 800); txt(c, 'ignoring me!"', w / 2, 490, 92, '#d0407f'); txt(c, '(filed by: Help Desk)', w / 2, 660, 64, '#7a7060', 800); },
  work: (c, w, k) => { c.fillStyle = '#f4ecd8'; c.fillRect(0, 0, w, 800); rr(c, 0, 0, w, 170, 0, '#d0407f'); txt(c, 'HER WORK, CHECKED', w / 2, 92, 96, '#fff6e4'); const a = easeOut(clamp(k / 0.6)); txt(c, 'Requests', 60, 290, 72, '#2a2430', 800, 'left'); rr(c, 60, 340, 860 * a + 20, 100, 20, '#2f9a90'); txt(c, String(Math.round(212 * a)), 1070, 392, 110, '#245a58'); txt(c, 'Answered', 60, 540, 72, '#2a2430', 800, 'left'); rr(c, 60, 590, 26, 100, 12, '#d8302a'); if (k > 0.62) { const z = backOut(clamp((k - 0.62) / 0.2)); c.save(); c.translate(1070, 642); c.scale(z, z); txt(c, '3', 0, 0, 170, '#d8302a'); c.restore(); } },
  job: (c, w, k) => { c.fillStyle = '#f4ecd8'; c.fillRect(0, 0, w, 800); rr(c, 0, 0, w, 170, 0, '#d8302a'); txt(c, 'HER ACTUAL JOB', w / 2, 92, 110, '#fff6e4'); ['Order supplies', 'Answer questions', 'Help people'].forEach((s, i) => { txt(c, s, 200, 290 + i * 180, 84, '#2a2430', 800, 'left'); c.lineWidth = 9; c.strokeStyle = '#2a2430'; c.strokeRect(70, 245 + i * 180, 90, 90); const q = clamp(k * 3 - i); if (q > 0) { chalkLine(c, [[80, 255 + i * 180], [150, 325 + i * 180]], clamp(q * 2), '#d8302a', 20); chalkLine(c, [[150, 255 + i * 180], [80, 325 + i * 180]], clamp(q * 2 - 1), '#d8302a', 20); } }); },
};
const setScr = (m, k = 0) => scrD.draw(m + Math.round(k * 60), (c, w) => SCR[m](c, w, k)); setScr('meet');
// the receipts: long paper strips that land on the table, then get stamped
const rcpT = (i, st) => canvasTex(420, 900, (c, w, h) => { c.fillStyle = '#fffdf4'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; txt(c, 'RECEIPT', w / 2, 66, 72, '#2a2430'); txt(c, ['Languages', 'Maths', 'Science', 'Sports', 'Art'][i], w / 2, 138, 50, '#7a7060', 800); c.setLineDash([14, 10]); c.lineWidth = 5; c.strokeStyle = '#8a8478'; for (const y of [184, 700]) { c.beginPath(); c.moveTo(24, y); c.lineTo(w - 24, y); c.stroke(); } c.setLineDash([]); [['chalk', 'emails', 'markers', 'keys', 'paint'][i], 'asked 9x', 'waited', '6 weeks', 'got: 0'].forEach((s, k) => txt(c, s, 40, 250 + k * 92, 62, k === 4 ? '#d8302a' : '#2a2430', 800, 'left')); for (let k = 0; k < 24; k++) { c.fillStyle = '#2a2430'; c.fillRect(40 + k * 14.5, 740, 4 + 7 * hash(k + i), 110); } if (st) { c.save(); c.translate(w / 2, 440); c.rotate(-0.42); c.lineWidth = 16; c.strokeStyle = '#d8101c'; rr(c, -215, -66, 430, 132, 18, 'rgba(255,236,230,0.92)'); c.stroke(); txt(c, 'IGNORED', 0, 6, 88, '#d8101c'); c.restore(); } });
const RCM = V(0, 0.79, -1.62), rcps = [0, 1, 2, 3, 4].map((i) => { const g = new THREE.Group(); meetG.add(g); g.userData.st = [0, 1].map((st) => add(new THREE.PlaneGeometry(0.2, 0.43), mat(0xffffff, 0.85, 0, { map: rcpT(i, st), side: THREE.DoubleSide }), 0, 0, 0, g)); g.children.forEach((m) => { m.rotation.x = -Math.PI / 2; }); return g; });
const fold = new THREE.Group(); meetG.add(fold); box(fold, 0.42, 0.02, 0.32, 0, 0.01, 0, 0xe8b84a, 0.7); { const m = add(new THREE.PlaneGeometry(0.34, 0.14), mat(0xffffff, 0.8, 0, { map: canvasTex(680, 280, (c, w, h) => { rr(c, 0, 0, w, h, 20, '#fffaf0'); txt(c, 'EVIDENCE', w / 2, h / 2 + 6, 124, '#c8202a'); }) }), 0, 0.022, 0, fold, false); m.rotation.x = -Math.PI / 2; }

// ---------- macro props ----------
// the week, on a big flip calendar
const calD = dyn(1000, 1300), CAL = V(0, 1.22, -1.2), cal = new THREE.Group(); cal.position.copy(CAL); scene.add(cal); cal.visible = false; box(cal, 0.86, 1.1, 0.03, 0, 0, -0.02, 0xb07a48); add(new THREE.PlaneGeometry(0.8, 1.04), mat(0xffffff, 0.8, 0, { map: calD.tex }), 0, 0, 0.001, cal).castShadow = false; for (let i = 0; i < 7; i++) add(new THREE.TorusGeometry(0.022, 0.006, 8, 20), mat(0xd8dce4, 0.25, 0.7), -0.33 + i * 0.11, 0.53, 0.004, cal).rotation.y = 1.57;
function drawCal(k) { calD.draw(Math.round(k * 80), (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 220, 0, '#2f7874'); txt(c, 'THIS WEEK', w / 2, 128, 142, '#fff6e4'); ['MON', 'TUE', 'WED', 'THU', 'FRI'].forEach((d, i) => { const y = 330 + i * 200; rr(c, 40, y - 84, 920, 172, 30, i % 2 ? '#f6e6c4' : '#fbf0da'); txt(c, d, 80, y + 6, 112, '#4a2350', 900, 'left'); const q = clamp(k * 5 - i); if (q > 0) { const z = backOut(clamp(q * 1.6)); c.save(); c.translate(660, y); c.rotate(-0.05 + 0.1 * hash(i)); c.scale(z, z); rr(c, -262, -64, 524, 128, 26, '#d0407f'); txt(c, "I'M BUSY", 0, 6, 98, '#fff'); c.restore(); } }); }); }
// the phone: the group order, the countdown, the send button
const phD = dyn(540, 1080), phone = new THREE.Group(); scene.add(phone); phone.visible = false; box(phone, 0.158, 0.31, 0.014, 0, 0, 0, 0x1c1d24, 0.3, 0.007); add(new THREE.PlaneGeometry(0.146, 0.292), new THREE.MeshBasicMaterial({ map: phD.tex, color: new THREE.Color(0.86, 0.86, 0.88) }), 0, 0, 0.0075, phone, false);
{ const skin = mat(0xf8f5ef, 0.8), ink = mat(0x141110, 0.9); add(new THREE.SphereGeometry(0.052, 24, 18), skin, 0.045, -0.165, -0.035, phone); add(new THREE.CapsuleGeometry(0.0085, 0.4, 6, 12), ink, 0.13, -0.37, -0.05, phone).rotation.z = 0.36; for (let i = 0; i < 3; i++) add(new THREE.CapsuleGeometry(0.014, 0.03, 8, 12), skin, -0.082, -0.05 - i * 0.034, 0.002, phone).rotation.z = Math.PI / 2; }
const thumb = new THREE.Group(); phone.add(thumb); add(new THREE.CapsuleGeometry(0.017, 0.055, 8, 14), mat(0xf8f5ef, 0.8), 0, 0, 0, thumb).rotation.z = 0.5;
const phTop = (c, s, sub) => { c.fillStyle = '#f4efe4'; c.fillRect(0, 0, 540, 1080); txt(c, '8:50', 74, 40, 28, '#20222a', 800); rr(c, 200, 22, 140, 34, 17, '#111'); rr(c, 0, 80, 540, 130, 0, '#4a2350'); txt(c, s, 270, 128, 48, '#ffd98a'); txt(c, sub, 270, 180, 32, '#e8d8f0', 800); };
const PH = {
  chat: (c, k) => { phTop(c, 'COFFEE ORDER', 'Monday, staff room'); [['Anna', 'Oat latte', '#3f9a90'], ['Ben', 'Double espresso', '#d9682e'], ['Iris', 'Green tea', '#5a8ab0'], ['Coach', 'Large black', '#3a6fa8']].forEach(([n, o, col], i) => { const q = clamp(k * 4 - i); if (q <= 0) return; const z = backOut(clamp(q * 1.8)); c.save(); c.translate(270, 318 + i * 178); c.scale(z, z); rr(c, -246, -78, 492, 156, 34, '#fff'); c.fillStyle = col; c.beginPath(); c.arc(-184, 0, 48, 0, 7); c.fill(); txt(c, n[0], -184, 4, 58, '#fff'); txt(c, n, -118, -30, 46, '#2a2430', 900, 'left'); txt(c, o, -118, 28, 36, '#6a6070', 800, 'left'); c.restore(); }); },
  timer: (c, k) => { phTop(c, 'YOUR ORDER?', 'closing soon'); const s = Math.max(0, Math.round(600 * (1 - k))), m = Math.floor(s / 60), q = String(s % 60).padStart(2, '0'); c.lineWidth = 44; c.strokeStyle = '#e4dccb'; c.beginPath(); c.arc(270, 520, 196, 0, 7); c.stroke(); c.strokeStyle = k > 0.75 ? '#d8302a' : '#e0a02c'; c.beginPath(); c.arc(270, 520, 196, -1.571, -1.571 + 6.283 * (1 - k)); c.stroke(); txt(c, `${m}:${q}`, 270, 526, m > 9 ? 116 : 136, k > 0.75 ? '#d8302a' : '#2a2430'); rr(c, 40, 800, 460, 170, 34, '#ffd8e6'); txt(c, 'HELP DESK', 270, 852, 48, '#a82060'); txt(c, 'no answer yet', 270, 916, 42, '#a82060', 800); },
  place: (c, k) => { phTop(c, 'COFFEE ORDER', '4 of 5 answered'); ['Anna  \u2713', 'Ben  \u2713', 'Iris  \u2713', 'Coach  \u2713'].forEach((s, i) => txt(c, s, 60, 280 + i * 84, 52, '#2f8a54', 900, 'left')); txt(c, 'Help desk  ...', 60, 616, 50, '#d8302a', 900, 'left'); const dn = k > 0.45, z = dn ? 0.92 + 0.08 * backOut(clamp((k - 0.45) / 0.2)) : 1; c.save(); c.translate(305, 830); c.scale(z, z); rr(c, -196, -84, 392, 168, 46, dn ? '#2f9a54' : '#e0a02c'); txt(c, dn ? 'ORDERED!' : 'PLACE ORDER', 0, 6, dn ? 64 : 48, '#fff'); c.restore(); },
};
const setPhone = (m, k) => phD.draw(m + Math.round(k * 90), (c) => PH[m](c, k)); setPhone('chat', 0);
// speech bubbles that pop over people's heads
const bubT = ['BUSY!', "I'M BUSY!", 'BUSY!', 'BUSY!'].map((s, i) => canvasTex(560, 330, (c) => { const col = ['#2f9a90', '#d9682e', '#5a8ab0', '#d8502a'][i]; c.beginPath(); c.roundRect(20, 20, 520, 210, 80); c.fillStyle = '#fffdf6'; c.fill(); c.lineWidth = 16; c.strokeStyle = '#141110'; c.stroke(); c.beginPath(); c.moveTo(215, 224); c.lineTo(250, 306); c.lineTo(315, 224); c.fill(); c.beginPath(); c.moveTo(215, 230); c.lineTo(250, 306); c.lineTo(315, 230); c.lineJoin = 'round'; c.stroke(); txt(c, s, 280, 130, i === 1 ? 92 : 128, col); }));
const bubs = bubT.map((m) => { const q = add(new THREE.PlaneGeometry(0.5, 0.295), new THREE.MeshBasicMaterial({ map: m, alphaTest: 0.4, side: THREE.DoubleSide }), 0, 0, 0, scene, false); q.visible = false; return q; });
// a soft pool of light for the moment everybody looks at her
const beam = add(new THREE.ConeGeometry(0.62, 2.7, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 1.5, 0, scene, false); beam.visible = false;
// confetti / sparkles / hairspray / question marks
const CONF = [0xff7fb0, 0xffd21f, 0x5ad0c8, 0xffffff, 0xa878d8];
const confetti = Array.from({ length: 90 }, (_, i) => { const m = add(new THREE.PlaneGeometry(0.035, 0.05), mat(CONF[i % 5], 0.6, 0, { side: THREE.DoubleSide, emissive: CONF[i % 5], emissiveIntensity: 0.25 }), 0, 0, 0, scene, false); m.visible = false; return m; });
const starTex = canvasTex(128, 128, (c) => { c.translate(64, 64); c.fillStyle = '#fff6c0'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 13 : 60; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); });
const stars = Array.from({ length: 14 }, () => { const m = add(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshBasicMaterial({ map: starTex, alphaTest: 0.4, color: new THREE.Color(1.5, 1.3, 0.8) }), 0, 0, 0, scene, false); m.visible = false; return m; });
const steamTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
const puffs = Array.from({ length: 12 }, () => { const m = add(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: steamTex, transparent: true, depthWrite: false }), 0, 0, 0, scene, false); m.visible = false; return m; });
const qTex = canvasTex(128, 160, (c) => { c.font = '900 150px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 20; c.strokeStyle = '#141110'; c.strokeText('?', 64, 86); c.fillStyle = '#ffd21f'; c.fillText('?', 64, 86); });
const qMarks = Array.from({ length: 5 }, () => { const m = add(new THREE.PlaneGeometry(0.2, 0.25), new THREE.MeshBasicMaterial({ map: qTex, alphaTest: 0.4 }), 0, 0, 0, scene, false); m.visible = false; return m; });
// ---------- characters: one canvas-textured billboard each ----------
const people = {};
const contactTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
for (const id of Object.keys(CAST)) {
  const S = CAST[id], k = S.k ?? 1, cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const h = 1.55 * k;
  const m = S.ghost ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, color: new THREE.Color(0.85, 0.95, 1.15), depthWrite: false, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16, side: THREE.DoubleSide });
  const g = new THREE.Group(); g.visible = false; scene.add(g); const plane = add(new THREE.PlaneGeometry(h / 2, h), m, 0, h / 2 - 0.045 * k, 0, g); plane.receiveShadow = false; plane.castShadow = !S.ghost;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.7 * k, 0.32 * k), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; g.add(shadow);
  people[id] = { cv, ctx: cv.getContext('2d'), tex, g, plane, shadow, ghost: !!S.ghost };
}

// ---------- lights ----------
const hemi = new THREE.HemisphereLight(0xffffff, 0x887766, 0.6); scene.add(hemi);
const key = new THREE.SpotLight(0xffe2b4, 30, 18, 0.95, 0.7, 1.3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.camera.near = 0.3; scene.add(key, key.target);
const sun = new THREE.DirectionalLight(0xffc880, 0.5); scene.add(sun, sun.target);
// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const within = (t, spans) => spans.some(([a, b]) => t > a && t < b);
const WORDS = RAW.map((w) => [w[0], w[1], w[2], within(w[1], [[4.3, 5.4], [6.65, 7.3], [8.95, 9.65]]) ? 'b' : within(w[1], [[43.35, 44.75]]) ? 'c' : 'n']);      // b = her words (pink), c = the teacher's (mint)
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95, ZD = -2.32;      // head height, the line most people stand on, and the spot behind her desk
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const kids = (f, z = -1.78) => ['s1', 's2', 's3', 's4'].map((id, i) => P(id, [-0.72, -0.24, 0.24, 0.72][i], f(i), z));
const crew = (f, xs = [-0.86, -0.46, 0.46, 0.86], zs = [-2.3, -2.62, -2.62, -2.3]) => ['c1', 'c2', 'c3', 'c4'].map((id, i) => P(id, xs[i], f(i), zs[i]));

const SHOTS = [
  // ================= HOOK
  // "There was a woman at this school"  - she is playing cards while the queue waits
  S(0, 'office', null, mv([0.02, 1.3, 1.15], [0.1, 1.26, 0.72], [0.0, 1.0, -2.0], 41, [0, 1.1, ZD]), [P('wom', 0, (tl, t) => ({ expr: 'smug', gaze: 0.9, gazeY: 0.5, arms: 'sip', prop: 'cup', bob: true }), ZD), P('c2', -0.74, { expr: 'confused', gaze: 1, arms: 'mug', prop: 'paper' }, -1.36), P('tea', 0.8, (tl, t) => ({ expr: 'awkward', gaze: -1, arms: 'box', prop: 'box' }), -1.36)]),
  // "who had one favorite excuse"
  S(1.44, 'office', 'push', on(0, ZD, HA, 1.9, 1.4, 0.1, 35), [P('wom', 0, (tl, t) => ({ expr: t < 2.2 ? 'smug' : 'sly', gaze: t < 2.1 ? 0.8 : 0, arms: t < 2.1 ? 'down' : 'sip', prop: t < 2.1 ? null : 'nail' }), ZD)]),
  // "for absolutely everything."  - the request tray only grows
  S(2.78, 'office', 'whip -1', mv([-0.56, 1.24, -0.72], [-0.48, 1.18, -0.92], [-0.47, 0.72, -1.66], 46, [-0.47, 0.9, -1.6], 0.004, [-0.47, 0.8, -1.66]), [P('wom', 0.06, { expr: 'smug', gaze: 0.8, arms: 'sip', prop: 'nail' }, ZD)], { inbox: 2.84 }),
  // "I'm too busy."  - straight to camera
  S(4.24, 'office', 'zoom', on(0, ZD, HA + 0.02, 1.72, 1.32, 0.03, 36, 0.0), [P('wom', 0, (tl, t) => ({ expr: t < 5.2 ? 'bored' : 'smug', gaze: 0, talk: t > 4.36 && t < 5.1, arms: 'stop' }), ZD)]),
  // "Need classroom supplies?"  - the cupboard is empty
  S(5.46, 'class', 'whip -1', mv([-1.5, 1.28, 0.85], [-1.36, 1.22, 0.45], [-1.42, 1.0, -2.4], 45, [-1.1, 1.1, -2.3]), [P('tea', -1.08, (tl, t) => ({ expr: 'sad', gaze: t > 6.0 ? 0 : -1, arms: 'box', prop: 'box' }), -2.2)], { stock: 0, chalk: ['empty'] }),
  // "Too busy."  - the card game
  S(6.6, 'office', 'push', mv([0.24, 1.16, 0.12], [0.3, 1.12, -0.1], [0.3, 1.02, -1.7], 47, [0.44, 1.07, -1.7], 0.004), [P('wom', 0.06, (tl, t) => ({ expr: 'grin', gaze: 1, gazeY: 0.5, talk: t > 6.72 && t < 7.2, arms: 'stopL' }), -2.24)]),
  // "Need an answer to an important question?"
  S(7.34, 'hall', 'pull', mv([-0.3, 1.36, 1.0], [-0.02, 1.26, 0.45], [0, 1.08, Z0], 43, [0, 1.1, Z0]), [P('c2', -0.32, (tl, t) => ({ expr: 'confused', gaze: 0.8, arms: 'mug', prop: 'paper', talk: true })), P('c4', 0.4, { expr: 'shock', gaze: -1, arms: 'shrug' }), P('s1', 1.35, (tl) => ({ expr: 'neutral', gaze: -1, walk: true }), -2.6), P('s4', (tl) => -1.7 + tl * 0.35, { expr: 'grin', gaze: 1, walk: true }, -2.7)], { qs: 7.5, qx: -0.32, fit: [-0.34, 0.42, -1.95] }),
  // "Too busy."  - nails
  S(8.88, 'office', 'push', on(0, ZD, HA, 1.75, 1.42, 0.06, 36), [P('wom', 0, (tl, t) => ({ expr: 'bored', gaze: 0.5, gazeY: 0.9, headset: true, talk: t > 9.0 && t < 9.5, arms: 'sip', prop: 'nail' }), ZD)]),
  // "Need something for work?"
  S(9.68, 'office', 'pull', mv([-0.42, 1.3, 0.75], [-0.28, 1.24, 0.35], [-0.42, 1.05, -2.0], 43, [-0.4, 1.1, -2.1]), [P('wom', 0, { expr: 'bored', gaze: -1, arms: 'down' }, ZD), P('c3', -0.92, { expr: 'laugh', gaze: 1, talk: true, arms: 'mug', prop: 'paper' }, -1.8)], { fit: [-0.92, 0.0, -1.9] }),
  // "She'd tell you to wait,"
  S(10.68, 'office', 'push', on(0.02, ZD, HA + 0.02, 1.8, 1.42, 0.06, 36), [P('wom', 0.02, (tl, t) => ({ expr: 'fake', gaze: -0.7, talk: true, arms: 'finger' }), ZD)]),
  // "then never get back to you."  - on the bench, for a very long time
  S(11.62, 'hall', 'pull', mv([-0.42, 1.42, 0.85], [-0.24, 1.42, 0.5], [-0.2, 1.24, -2.4], 46, [-0.4, 1.1, -2.2]), [P('c3', -0.42, (tl, t) => ({ expr: t < 12.05 ? 'neutral' : 'tired', gaze: 0, arms: 'mug', prop: 'paper', web: t > 12.05 }), -2.2)], { hallc: [11.7, 12.75], bench: true, dust: 12.05 }),
  // "And the worst part was that if you eventually"
  S(12.85, 'class', 'pull', mv([-0.55, 1.34, 0.95], [-1.3, 1.26, 0.6], [-0.4, 1.06, -2.4], 45, [-1.0, 1.1, -2.2], 0.006, [-1.38, 1.02, -2.4]), [P('tea', (tl) => 0.1 - 1.0 * smooth(clamp(tl / 1.35)), (tl, t) => ({ expr: 'grin', gaze: -1, walk: tl < 1.35, arms: 'box', prop: 'boxfull', bob: true }), -2.15)], { stock: 0, chalk: ['empty'] }),
  // "solved the problem yourself,"  - shelf after shelf
  S(14.4, 'class', 'push', mv([-1.42, 1.24, 0.42], [-1.34, 1.18, 0.12], [-1.38, 0.98, -2.6], 46, [-1.4, 1.0, -2.6]), [P('tea', -1.1, (tl, t) => ({ expr: t > 15.1 ? 'laugh' : 'grin', gaze: -0.6, arms: t > 15.1 ? 'up' : 'give' }), -2.35)], { stock: 14.42, stars: [-1.1, 1.15, -2.3, 15.12], chalk: ['lesson'] }),
  // "she'd complain that you hadn't"
  S(15.84, 'class', 'whip 1', mv([-0.3, 1.26, 0.35], [-0.12, 1.2, 0.0], [-0.1, 1.05, Z0], 43, [0, 1.1, Z0]), [P('wom', (tl) => 0.95 - 0.57 * smooth(clamp(tl / 0.42)), (tl, t) => ({ expr: 'angry', gaze: -1, talk: true, walk: tl < 0.42, arms: 'accuseL' })), P('tea', -0.42, (tl, t) => ({ expr: 'shock', gaze: 1, arms: 'down' }))], { shakeS: 0.4, fit: [-0.42, 0.4, -1.95] }),
  // "waited for her."
  S(16.96, 'class', 'push', on(-0.42, Z0, HA, 1.7, 1.35, 0.06, 36), [P('tea', -0.42, (tl, t) => ({ expr: 'twitch', gaze: 0.5, arms: 'down' })), P('wom', 0.36, { expr: 'angry', gaze: -1, talk: true, arms: 'accuseL' })]),
  // "One teacher finally"  - walking at us
  S(17.7, 'hall', 'pull', mv([-0.14, 1.34, 1.0], [0.05, 1.28, 0.75], [0, 1.04, -2.0], 42, [0, 1.1, -2.0]), [P('tea', 0, (tl, t) => ({ expr: 'squint', gaze: 0, walk: true }), (tl) => -2.75 + 0.62 * tl), P('s3', -1.25, { expr: 'shock', gaze: 1, arms: 'hold' }, -2.75), P('s2', 1.2, { expr: 'shock', gaze: -1, arms: 'cover' }, -2.75)]),
  // "decided he'd had enough."
  S(18.52, 'hall', 'push', on(0, -2.0, HA + 0.02, 1.7, 1.2, 0.05, 35, 0.0), [P('tea', 0, (tl, t) => ({ expr: t < 19.3 ? 'angry' : 'squint', gaze: 0, arms: t > 19.3 ? 'cross' : 'down' }), -2.0)]),
  // ================= BUILD: the Monday coffee run
  // "Every Monday, the staff ordered"
  S(20.04, 'staff', 'pull', mv([0.42, 1.52, 0.75], [0.18, 1.46, 1.05], [0.12, 1.3, -2.6], 51, [0, 1.2, -2.3]), [P('tea', -0.27, { expr: 'laugh', gaze: 1, arms: 'wave', bob: true }, -2.3), P('c1', -0.74, { expr: 'laugh', gaze: 1, arms: 'clap', bob: true }, -2.5), P('c2', 0.3, { expr: 'grin', gaze: -1, arms: 'guns', bob: true }, -2.3), P('c3', 0.78, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true }, -2.5)], { sclock: [8, 40, 0], fit: [-0.78, 0.8, -2.45] }),
  // "Starbucks together."  - the cups line up
  S(21.46, 'cafe', 'push', mv([-0.12, 1.56, 0.5], [0.03, 1.48, 0.2], [-0.06, 1.24, -1.85], 47, [0, 1.15, -1.82], 0.004, [0.0, 1.2, -1.85]), [], { cupsAt: 21.5, steamC: true }),
  // "Everyone submitted their drinks,"
  S(22.46, 'staff', 'push', mv([0.02, 1.25, 0.1], [0.08, 1.23, -0.14], [0.1, 1.15, -0.78], 40, [0.1, 1.18, -0.78], 0.008), [P('c1', -0.55, { expr: 'laugh', gaze: 1, arms: 'hold', prop: 'phone', bob: true }, -2.3), P('c4', 0.8, { expr: 'grin', gaze: -1, arms: 'hold', prop: 'phone', bob: true }, -2.3)], { phone: [0.1, 1.2, -0.78], ph: (t) => ['chat', seg(t, 22.5, 23.5)] }),
  // "and their boss paid for the order."
  S(23.72, 'staff', 'pull', mv([-0.2, 1.4, 0.75], [0.02, 1.32, 0.35], [0, 1.12, -2.1], 47, [0, 1.1, Z0]), [P('boss', 0, (tl, t) => ({ expr: 'grin', gaze: 0, arms: 'raise', prop: 'cardpay', bob: true })), ...crew((i) => ({ expr: 'laugh', gaze: i < 2 ? 1 : -1, arms: ['clap', 'up', 'clap', 'up'][i], bob: true }))], { conf: 24.1, stars: [0.3, 1.25, -1.9, 24.0], fit: [-0.84, 0.84, -2.3] }),
  // "But this woman always waited"
  S(24.92, 'staff', 'push', on(0.3, Z0, HA, 2.0, 1.55, 0.12, 36), [P('wom', 0.3, (tl, t) => ({ expr: 'smug', gaze: -0.2, gazeY: 0.8, arms: 'hold', prop: 'phone', headset: true, bob: true })), P('c2', -0.42, { expr: 'bored', gaze: 1, arms: 'cross' }, -2.6)], { sclock: [8, 55, 0] }),
  // "until the last second"  - 8:59:5x
  S(26.24, 'staff', 'whip -1', mv([-0.5, 2.0, -2.2], [-0.42, 1.98, -2.5], [-0.42, 1.99, -3.34], 46, [-0.42, 2.05, -3.34], 0.003), [], { sclockF: (t) => [8, 59, 51 + 9 * clamp(Math.floor((t - 26.2) * 7.7) / 9)] }),
  // "to place hers, holding everyone up."
  S(27.42, 'staff', 'pull', mv([0.26, 1.38, 0.85], [0.02, 1.3, 0.45], [0.02, 1.1, -2.1], 48, [0, 1.1, Z0]), [P('wom', 0.05, (tl, t) => ({ expr: 'sly', gaze: Math.sin(t * 4) * 0.8, gazeY: 0.3, arms: 'eat' }), -1.8), ...crew((i) => ({ expr: ['tired', 'yawn', 'bored', 'angry'][i], gaze: i < 2 ? 0.8 : -0.8, arms: ['cheeks', 'cover', 'cross', 'hips'][i] }))], { sclock: [9, 12, 0], qs: 28.2, qx: 0.05, qz: -1.78, fit: [-0.84, 0.84, -2.3] }),
  // "So one Monday, the teacher gave her"
  S(29.18, 'staff', 'push', mv([-0.16, 1.26, 0.4], [0.06, 1.2, 0.0], [0, 1.05, Z0], 42, [0, 1.1, Z0]), [P('tea', -0.38, (tl, t) => ({ expr: 'grin', gaze: 1, talk: true, arms: t > 30.2 ? 'finger' : 'give' })), P('wom', 0.38, (tl, t) => ({ expr: 'bored', gaze: t < 30.3 ? 0.8 : -0.8, arms: 'down' }))], { sclock: [8, 50, 0] }),
  // "10 minutes to submit her order."  - the countdown
  S(30.92, 'staff', 'push', mv([0.03, 1.25, 0.08], [0.09, 1.23, -0.18], [0.1, 1.15, -0.78], 40, [0.1, 1.18, -0.78], 0.008), [P('wom', 0.72, { expr: 'smug', gaze: 0.8, arms: 'sip', prop: 'nail' }, -2.4)], { phone: [0.1, 1.2, -0.78], ph: (t) => ['timer', smooth(seg(t, 31.35, 32.4))] }),
  // "She ignored him."
  S(32.44, 'staff', 'pull', on(0.3, Z0, HA, 1.75, 1.45, 0.08, 36), [P('wom', 0.3, (tl, t) => ({ expr: t < 33.0 ? 'smug' : 'sly', gaze: 0.9, headset: true, arms: 'dance', bob: true })), P('tea', -0.42, { expr: 'full0', gaze: 1, arms: 'down' }, -2.35)], { sclock: [9, 0, 0] }),
  // "He placed the order without her."
  S(33.38, 'staff', 'push', mv([0.03, 1.24, 0.06], [0.08, 1.22, -0.2], [0.1, 1.15, -0.78], 40, [0.1, 1.18, -0.78], 0.008), [P('tea', -0.5, { expr: 'sly', gaze: 0.6, arms: 'cross' }, -2.3)], { phone: [0.1, 1.2, -0.78], ph: (t) => ['place', seg(t, 33.45, 34.5)], tap: 33.92 }),
  // "She was furious."  - everybody has a cup
  S(34.66, 'staff', 'zoom', on(0, Z0, HA + 0.04, 1.95, 1.5, 0.04, 39, 0.0), [P('wom', 0, (tl, t) => ({ expr: 'scream', gaze: 0, arms: 'both' })), P('c1', -0.72, { expr: 'smug', gaze: 1, arms: 'sip', prop: 'cup' }, -2.5), P('c4', 0.74, { expr: 'shock', gaze: -1, arms: 'glass', prop: 'cup' }, -2.5)], { shakeS: 0.8, steam: [0, 1.38, -1.97], sclock: [9, 20, 0] }),
  // ================= EXPLANATION: the taste of her own medicine
  // "But instead of arguing,"
  S(36.14, 'staff', 'pull', mv([-0.22, 1.26, 0.5], [-0.04, 1.2, 0.15], [0, 1.05, Z0], 42, [0, 1.1, Z0]), [P('tea', -0.38, (tl, t) => ({ expr: 'smug', gaze: 0, arms: 'sip', prop: 'cup' })), P('wom', 0.4, { expr: 'scream', gaze: -1, arms: 'accuseL' })], { shakeS: 0.2, sclock: [9, 21, 0] }),
  // "he decided to give her exactly"
  S(37.28, 'staff', 'push', on(-0.38, Z0, HA + 0.02, 1.7, 1.22, 0.05, 35, 0.0), [P('tea', -0.38, (tl, t) => ({ expr: t < 37.7 ? 'smug' : 'sly', gaze: t < 37.7 ? 0 : 0.5, arms: 'clap' }))]),
  // "what she'd been giving everyone else."  - return to sender
  S(38.5, 'class', 'pull', mv([-0.14, 1.6, 0.5], [0.05, 1.56, 0.1], [0, 1.46, -3.36], 50, [0, 1.6, -3.36], 0.003), [], { chalk: ['flip', (t) => seg(t, 38.55, 40.05)] }),
  // "For the entire week,"
  S(40.16, 'hall', 'push', mv([-0.14, 1.26, 1.0], [0.04, 1.2, 0.7], [0, 1.1, -1.2], 42, [0, 1.2, -1.2], 0.004), [], { cal: (t) => seg(t, 40.25, 41.1) }),
  // "whenever she approached him,"
  S(41.24, 'hall', 'pull', mv([0.3, 1.32, 0.85], [0.02, 1.24, 0.35], [0.02, 1.05, Z0], 43, [0, 1.1, Z0]), [P('tea', -0.38, { expr: 'neutral', gaze: 0.2, gazeY: 0.8, arms: 'sip', prop: 'cup' }), P('wom', (tl) => 1.25 - 0.85 * smooth(clamp(tl / 0.75)), (tl, t) => ({ expr: 'fake', gaze: -1, walk: tl < 0.75, talk: t > 41.9, arms: 'mug', prop: 'paper' })), P('s3', -1.4, { expr: 'neutral', gaze: 1 }, -2.75)], { fit: [-0.38, 0.42, -1.95] }),
  // "he responded with,"
  S(42.3, 'hall', 'push', on(-0.38, Z0, HA, 1.95, 1.6, 0.08, 36), [P('tea', -0.38, (tl, t) => ({ expr: t < 42.85 ? 'neutral' : 'smug', gaze: t < 42.6 ? 0 : 0.8, gazeY: t < 42.6 ? 0.8 : 0, arms: 'down' })), P('wom', 0.38, { expr: 'fake', gaze: -1, arms: 'mug', prop: 'paper' })]),
  // "I'm busy. Give me a moment."  - her own shot, his turn
  S(43.3, 'hall', 'zoom', on(-0.38, Z0, HA + 0.02, 1.72, 1.3, 0.03, 36, 0.0), [P('tea', -0.38, (tl, t) => ({ expr: t < 44.5 ? 'bored' : 'smug', gaze: 0, talk: (t > 43.4 && t < 43.9) || (t > 43.98 && t < 44.6), arms: t < 43.95 ? 'stop' : 'finger' }))]),
  // "Then, something unexpected happened."
  S(44.8, 'hall', 'whip 1', on(0.38, Z0, HA + 0.02, 1.95, 1.4, 0.06, 36), [P('wom', 0.38, (tl, t) => ({ expr: t < 45.35 ? 'full0' : t < 46.05 ? 'twitch' : 'confused', gaze: t < 45.4 ? 0 : Math.sin(t * 7) * 0.9, arms: 'mug', prop: 'paper' }))]),
  // "His co-workers started doing it too."
  S(46.66, 'staff', 'pull', mv([0.3, 1.44, 0.75], [0.0, 1.36, 0.35], [0, 1.16, -2.1], 49, [0, 1.1, Z0]), [P('wom', 0, (tl, t) => ({ expr: 'shock', gaze: [-1, -0.7, 0.7, 1][flip(t, 46.85, 0.3, 4)], arms: t < 47.4 ? 'accuseL' : 'cheeks' }), -1.85), ...crew((i) => (tl, t) => ({ expr: 'bored', gaze: 0, arms: t > 46.8 + i * 0.3 ? (i < 2 ? 'stopL' : 'stop') : 'down', talk: t > 46.8 + i * 0.3 }))], { bubs: [46.82, 0.3, [[-0.82, 1.74, -2.2], [-0.36, 2.02, -2.52], [0.46, 2.02, -2.52], [0.92, 1.74, -2.2]]], sclock: [10, 5, 0], fit: [-0.84, 0.84, -2.3] }),
  // "Eventually, even"
  S(48.42, 'class', 'pull', mv([0.2, 1.4, 1.0], [0.04, 1.3, 0.62], [0, 0.98, -1.9], 47, [0, 0.9, -1.8]), [...kids((i) => ({ expr: 'neutral', gaze: [0.8, 0.4, -0.4, -0.8][i], arms: 'down' })), P('wom', 0, { expr: 'laugh', gaze: 0, talk: true, arms: 'wave' }, -2.65)], { desks: true, chalk: ['lesson'], fit: [-0.68, 0.68, -1.78] }),
  // "the students joined in."
  S(49.24, 'class', 'push', mv([-0.42, 1.12, 0.72], [0.3, 1.06, 0.55], [-0.36, 0.86, -1.8], 47, [0, 0.9, -1.8], 0.006, [0.3, 0.86, -1.8]), [...kids((i) => (tl, t) => ({ expr: t > 49.32 + i * 0.13 ? 'laugh' : 'grin', gaze: 0, prop: t > 49.32 + i * 0.13 ? 'busy' : null, bob: true })), P('wom', 0, (tl, t) => ({ expr: 'shock', gaze: 0, arms: 'cheeks' }), -2.65)], { desks: true, chalk: ['lesson'], shakeS: 0.15, nofit: true }),
  // "After an entire week of being ignored,"
  S(50.42, 'hall', 'pull', mv([-0.3, 1.42, 0.7], [0.08, 1.36, 1.15], [0, 1.12, -2.1], 48, [0, 1.1, -2.1]), [P('wom', 0, (tl, t) => ({ expr: 'sad', gaze: Math.sin(t * 3.4), arms: 'shrug', talk: t > 50.8 }), -2.0), P('c2', (tl) => -1.35 + tl * 0.22, { expr: 'bored', gaze: -1, arms: 'hold', prop: 'phone', walk: true }, -2.55), P('c1', (tl) => 0.72 + tl * 0.3, { expr: 'smug', gaze: 1, arms: 'glass', prop: 'cup' }, -2.5), P('s1', (tl) => 1.55 - tl * 0.12, { expr: 'laugh', gaze: 1, walk: true }, -2.7), P('s4', (tl) => -0.72 - tl * 0.22, { expr: 'grin', gaze: -1, walk: true }, -2.75)]),
  // "the woman broke down crying."
  S(52.48, 'hall', 'push', on(0, -2.0, HA + 0.03, 1.75, 1.3, 0.05, 36, 0.0), [P('wom', 0, (tl, t) => ({ expr: t < 53.0 ? 'sad' : 'cry', gaze: 0, talk: t < 53.0, arms: t < 53.0 ? 'down' : 'cheeks', bob: t > 53 }), -2.0)], { shakeS: 0.25 }),
  // ================= PAYOFF: the meeting
  // "She complained to the management,"
  S(54.02, 'meet', 'pull', mv([0.28, 1.36, 0.95], [0.02, 1.28, 0.5], [0, 1.08, -2.3], 43, [0, 1.1, -2.35]), [P('boss', -0.44, (tl, t) => ({ expr: 'full0', gaze: 1, arms: 'hold' }), -2.35), P('wom', 0.44, { expr: 'cry', gaze: -1, arms: 'mug', prop: 'tissue', bob: true }, -2.35)], { scr: ['meet'] }),
  // "expecting everyone to be punished."  - in her dreams
  S(55.24, 'class', 'pull', mv([0.3, 1.42, 0.95], [0.02, 1.34, 0.55], [0, 1.14, -2.1], 49, [0, 1.1, Z0]), [P('tea', -0.94, { expr: 'sad', gaze: 0.5, arms: 'down' }, -1.85), P('c1', -0.36, { expr: 'cry', arms: 'down' }, -2.0), P('c2', 0.3, { expr: 'sad', gaze: -0.4, arms: 'down' }, -2.0), P('wom', 0.98, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: 'accuseL', bob: true }), -1.85)], { chalk: ['detention', (t) => seg(t, 55.3, 56.6)], mood: 'flash' }),
  // "But during the meeting,"
  S(56.78, 'meet', 'pull', mv([-0.26, 1.5, 0.75], [0.04, 1.44, 1.1], [0, 1.2, -2.3], 50, [0, 1.1, -2.35]), [P('boss', 0, { expr: 'squint', gaze: 0.4, arms: 'read', prop: 'folder' }, -2.35), P('wom', 0.72, { expr: 'smug', gaze: -1, arms: 'cross' }, -2.4), P('tea', -0.72, { expr: 'neutral', gaze: 1, arms: 'down' }, -2.4), P('c1', -1.3, { expr: 'awkward', gaze: 1, arms: 'hold' }, -2.6), P('c3', 1.32, { expr: 'bored', gaze: -1, arms: 'cross' }, -2.6)], { scr: ['meet'] }),
  // "the boss revealed"
  S(57.72, 'meet', 'push', on(0, -2.35, HA + 0.02, 1.95, 1.55, 0.08, 36), [P('boss', 0, (tl, t) => ({ expr: 'squint', gaze: 0.7, talk: true, arms: 'mug', prop: 'glassm' }), -2.35)], { scr: ['meet'] }),
  // "he'd investigated her work."  - 212 requests, 3 answers
  S(58.5, 'meet', 'push', mv([-0.12, 1.86, 0.6], [0.05, 1.84, 0.28], [0, 1.68, -3.36], 50, [0, 1.82, -3.36], 0.003), [], { scr: ['work', (t) => seg(t, 58.6, 59.55)] }),
  // "He had receipts from teachers"
  S(59.78, 'meet', 'zoom', mv([-0.1, 2.36, -0.44], [0.01, 2.24, -0.58], [0, 0.72, -1.62], 47, [0, 0.8, -1.62], 0.003), [], { rcp: 59.98, scr: ['work', () => 1] }),
  // "showing that she repeatedly failed"  - stamped, one by one
  S(61.24, 'meet', 'push', mv([-0.24, 1.78, -0.9], [0.2, 1.74, -0.92], [-0.2, 0.76, -1.56], 46, [0, 0.8, -1.56], 0.003, [0.19, 0.76, -1.56]), [], { rcp: 59.98, stampAt: [61.52, 0.19], scr: ['work', () => 1] }),
  // "to do the job she was responsible for."
  S(62.5, 'meet', 'pull', on(0.3, -2.35, HA + 0.02, 1.95, 1.4, 0.08, 37), [P('wom', 0.3, (tl, t) => ({ expr: t < 63.2 ? 'shock' : 'awkward', gaze: t < 63.2 ? 0 : Math.sin(t * 8), sweat: true, arms: t < 63.2 ? 'down' : 'cheeks' }), -2.35)], { rcpHeld: true, scr: ['job', (t) => seg(t, 62.6, 64.0)] }),
  // "Suddenly, the conversation"
  S(64.34, 'meet', 'pull', mv([0.24, 1.44, 0.7], [0.0, 1.38, 0.95], [0, 1.14, -2.3], 50, [0, 1.1, -2.35]), [P('wom', 0, (tl, t) => ({ expr: 'awkward', gaze: Math.sin(t * 6), sweat: true, arms: 'hold' }), -2.3), ...[['tea', -0.6, 1], ['c1', -1.16, 1], ['boss', 0.6, -1], ['c3', 1.18, -1]].map(([id, x, g], i) => P(id, x, (tl, t) => ({ expr: t > 64.75 + i * 0.09 ? 'squint' : 'neutral', gaze: t > 64.75 + i * 0.09 ? g : -g, arms: 'down' }), i % 2 ? -2.6 : -2.4))], { scr: ['job', () => 1] }),
  // "wasn't about the teacher's revenge anymore."
  S(65.74, 'meet', 'push', on(-0.6, -2.4, HA, 1.85, 1.42, 0.08, 36), [P('tea', -0.6, (tl, t) => ({ expr: t < 66.5 ? 'neutral' : 'smug', gaze: t < 66.5 ? 0.8 : 0, arms: 'sip', prop: 'cup' }), -2.4)], { scr: ['job', () => 1] }),
  // "It was about why she hadn't been"
  S(67.38, 'meet', 'whip 1', mv([0.28, 1.4, 0.2], [0.08, 1.32, -0.2], [0.02, 1.14, -2.3], 45, [0, 1.1, -2.3]), [P('wom', 0, (tl, t) => ({ expr: 'full', gaze: 0, sweat: true, arms: 'hold' }), -2.3)], { beam: [0, -2.96], scr: ['job', () => 1] }),
  // "doing her job,"
  S(68.6, 'meet', 'push', on(0, -2.3, HA + 0.03, 1.6, 1.3, 0.03, 36, 0.0), [P('wom', 0, (tl, t) => ({ expr: 'twitch', gaze: 0, sweat: true, arms: 'cheeks' }), -2.3)], { dim: true, scr: ['job', () => 1] }),
  // "and the teacher didn't even have"
  S(69.46, 'staff', 'pull', mv([-0.2, 1.34, 0.9], [0.03, 1.26, 0.45], [0, 1.06, Z0], 42, [0, 1.1, Z0]), [P('tea', 0, (tl, t) => ({ expr: 'smug', gaze: 0, arms: 'sip', prop: 'cup', bob: true })), P('c1', -0.74, { expr: 'laugh', gaze: 1, arms: 'clap', bob: true }, -2.45), P('c2', 0.76, { expr: 'laugh', gaze: -1, arms: 'glass', prop: 'cup', bob: true }, -2.45)], { sclock: [8, 45, 0] }),
  // "to make another move."
  S(70.6, 'staff', 'push', on(0, Z0, HA, 1.75, 1.28, 0.05, 35), [P('tea', 0, (tl, t) => ({ expr: 'grin', gaze: 0, arms: t > 71.2 ? 'guns' : 'cross', shades: t > 70.85 ? Math.max(0.01, backOut(seg(t, 70.85, 71.1))) : 0 }))], { stars: [0, 1.2, -1.9, 71.1], sclock: [8, 45, 0] }),
  // "Was this deserved karma,"
  S(71.88, 'class', 'pull', mv([-0.32, 1.52, 0.75], [-0.16, 1.44, 0.35], [-0.1, 1.28, -2.6], 48, [-0.4, 1.1, -2.3]), [P('wom', -0.62, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'mug', prop: 'tissue' }), -2.3), P('tea', 0.62, { expr: 'neutral', gaze: -1, arms: 'down' }, -2.3)], { chalk: ['verdict', (t) => 0.6 * seg(t, 72.0, 73.2)] }),
  // "or did the teacher take the joke too far?"
  S(73.26, 'class', 'push', mv([0.3, 1.38, 0.3], [0.05, 1.3, 0.12], [0.04, 1.14, -2.3], 45, [0, 1.1, -2.3]), [P('wom', -0.42, (tl, t) => ({ expr: t < 74.4 ? 'squint' : 'angry', gaze: 1, arms: 'hips' }), -2.3), P('tea', 0.42, (tl, t) => ({ expr: t < 74.3 ? 'awkward' : 'grin', gaze: t < 74.3 ? -0.8 : 0, arms: 'shrug' }), -2.3)], { chalk: ['verdict', (t) => 0.6 + 0.4 * seg(t, 73.4, 74.6)] }),
];
export const total = 75.6;
for (const s of SHOTS) {   // step the camera back until everyone in front is fully in frame
  let x0, x1, zf; if (s.fit) [x0, x1, zf] = s.fit; else { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.nofit || s.phone || s.cam.on || front.length < 2 || s.cast.length !== front.length) continue; zf = Math.max(...front.map((c) => c[2])); const xs = front.filter((c) => zf - c[2] < 0.12).map((c) => c[1]); if (xs.length < 2) continue; x0 = Math.min(...xs); x1 = Math.max(...xs); }
  const D = (x1 - x0 + (s.fit && x1 - x0 > 1.2 ? 0.46 : 0.58)) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'day'; });
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.at) s = x; return s; };

// ---------- transitions: designed into the camera. Whips only where the story turns sideways, punch-ins only on the 3 big beats ----------
// a shot can name its own way in with `tr`; otherwise kindOf picks it from where the camera has to go
// No hard cuts: every cut is a camera move that carries you into the next shot (owner's rule: "every transition sends you somewhere").
//  push  - next shot is closer / same subject: fly forward through the cut and keep going
//  pull  - next shot is wider: fly back through the cut and land in the wide
//  whip  - next shot is the other person / another part of the room: whip toward where it is (the teacher left, the woman right)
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
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  // office
  if (s.set === 'office') { drawMon(t); const a = s.inbox; reqs.forEach((m, i) => { const st = a !== undefined ? a + i * 0.062 : -9, q = clamp((t - st) / 0.24), base = i < 5 || a === undefined ? (i < 9 ? 1 : 0) : 1; m.visible = (i < 5 && a !== undefined) || (base > 0 && (a === undefined || q > 0)); const e = i < 5 && a !== undefined ? 1 : a === undefined ? 1 : q * q; m.position.set(0.014 * (hash(i) - 0.5) + 0.05 * (1 - e) * (i % 2 ? 1 : -1), 0.016 + i * 0.0125 + 0.42 * (1 - e), 0.012 * (hash(i * 5) - 0.5)); m.rotation.x = 0.5 * (1 - e); }); }
  // classroom
  desksG.visible = !!s.desks; if (s.set === 'class') { const b = s.chalk || ['lesson']; setChalk(b[0], b[1] ? b[1](t) : 0); }   // always set: a frame must not depend on the one before
  stock.forEach((m, i) => { const a = s.stock, k = a === undefined || a === 0 ? (a === 0 ? 0 : 1) : pop(t, a + 0.05 + i * 0.045, 0.2); m.visible = k > 0.01; const [x, y, z] = m.userData.p; m.position.set(x, y + 0.1 * (1 - Math.min(1, k)), z); m.scale.setScalar(Math.max(0.01, k)); });
  // clocks
  if (s.set === 'staff') { staffClock.set(...(s.sclockF ? s.sclockF(t) : s.sclock || [8, 50, 0])); tableG.visible = false; }
  if (s.set === 'hall') { const c = s.hallc; if (c) { const k = easeInOut(seg(t, c[0], c[1])) * 9 * 60; hallClock.set(8 + Math.floor(k / 60), k % 60, 0); } else hallClock.set(9, 20, 0); benchG.visible = !!s.bench; }
  // coffee
  orderCups.forEach((m, i) => { const a = s.cupsAt ?? 0, k = pop(t, a + i * 0.1, 0.24); m.visible = k > 0.01; m.scale.setScalar(Math.max(0.01, 1.75 * k)); });
  // meeting room
  if (s.set === 'meet') { const b = s.scr || ['meet']; setScr(b[0], b[1] ? b[1](t) : 0); }
  fold.visible = s.rcp !== undefined; if (fold.visible) { const k = clamp((t - s.rcp + 0.14) / 0.14), e = k * k; fold.position.set(-0.02, RCM.y + 0.5 * (1 - e), RCM.z - 0.29); fold.rotation.set(0.3 * (1 - e), 0.1, 0); }
  rcps.forEach((g, i) => { const on = s.rcp !== undefined; g.visible = on; if (!on) return; const st = s.rcp + 0.16 + i * 0.16, k = clamp((t - st) / 0.26), e = easeOut(k); g.visible = k > 0; g.position.set(lerp(0, -0.29 + i * 0.145, e), RCM.y + 0.026 + i * 0.002 + 0.16 * Math.sin(Math.PI * e) * (1 - e), RCM.z + 0.07 + 0.02 * (i % 2)); g.rotation.y = lerp(0.6, 0.16 - i * 0.08, e); const sa = s.stampAt, hit = sa && t >= sa[0] + i * sa[1]; g.userData.st[0].visible = !hit; g.userData.st[1].visible = !!hit; const z = hit ? 1 + 0.16 * (1 - clamp((t - sa[0] - i * sa[1]) / 0.12)) : 1; g.scale.setScalar(z); });
  beam.visible = !!s.beam; if (s.beam) { beam.position.set(s.beam[0], 1.5, s.beam[1]); beam.material.opacity = 0.06 * smooth(seg(t, 67.4, 67.7)); }
  // macro props
  cal.visible = !!s.cal; if (s.cal) { drawCal(s.cal(t)); cal.position.y = CAL.y; }
  phone.visible = !!s.phone; if (s.phone) { const [x, y, z] = s.phone; phone.position.set(x, y + 0.004 * Math.sin(t * 2.1), z); phone.rotation.set(-0.06, 0.05 * Math.sin(t * 1.4), -0.03); setPhone(...s.ph(t)); const a = s.tap, k = a ? smooth(seg(t, a - 0.32, a)) - smooth(seg(t, a + 0.08, a + 0.32)) : 0; thumb.position.set(lerp(0.088, 0.034, k), lerp(-0.142, -0.084, k), 0.014 + 0.012 * Math.sin(Math.PI * clamp(k))); }
  bubs.forEach((m, i) => { const b = s.bubs, a = b ? b[0] + i * b[1] : 99, k = t >= a ? pop(t, a, 0.24) : 0; m.visible = k > 0.01; if (m.visible) { m.position.set(...b[2][i]); m.scale.setScalar(Math.max(0.01, 0.86 * k)); m.rotation.z = 0.05 * Math.sin(t * 5 + i * 2); } });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.3 + 0.7 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.steam) { const k = (t * 1.3 + i / 12) % 1, sd = i % 2 ? 1 : -1; m.visible = true; m.position.set(s.steam[0] + sd * (0.24 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.6 * k); m.material.opacity = 0.8 * (1 - k); }
    if (s.dust !== undefined) { const q = t - s.dust - i * 0.01; if (q > 0 && q < 0.5) { const a = i * 0.524, k = easeOut(q / 0.5); m.visible = true; m.position.set(-0.42 + Math.cos(a) * 0.5 * k, 1.05 + Math.sin(a) * 0.45 * k, -2.16); m.scale.setScalar(0.4 + 0.7 * k); m.material.opacity = 0.55 * (1 - k); } }
    if (s.steamC && i < 10) { const k = (t * 0.7 + i * 0.37) % 1; m.visible = true; m.position.set(-0.38 + (i % 5) * 0.19 + 0.03 * Math.sin(t * 3 + i), 1.3 + k * 0.34, -1.84); m.scale.setScalar(0.2 + 0.4 * k); m.material.opacity = 0.34 * Math.sin(Math.PI * k) * seg(t, 21.6, 22.0); } });
  qMarks.forEach((m, i) => { const st = (s.qs ?? 0) + i * 0.12; m.visible = s.qs !== undefined && t >= st; if (!m.visible) return; const a = Math.PI * (0.1 + 0.2 * i), k = pop(t, st, 0.28); m.position.set((s.qx ?? 0) - Math.cos(a) * 0.36, HA + 0.14 + Math.sin(a) * 0.3 + 0.012 * Math.sin(t * 5 + i), (s.qz ?? Z0) + 0.02); m.scale.setScalar(Math.max(0.001, k * 0.7)); m.rotation.z = 0.35 * Math.cos(a) + 0.12 * Math.sin(t * 6 + i * 2); });
}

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
  const E = SETS[s.set], night = !!(s.beam || s.dim), dim = night ? 1 - 0.5 * smooth(seg(t, 67.4, 67.7)) : 1, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim;
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * dim; sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI;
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
  for (const h of [s.rcp !== undefined && !s.stampAt ? s.rcp : 99, ...(s.stampAt ? [0, 1, 2, 3, 4].map((i) => s.stampAt[0] + i * s.stampAt[1]) : [])]) { const e = (s.stampAt ? 0.006 : 0.018) * spring(t, h, 9, 11); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set(['woman', 'school', 'favorite', 'excuse', 'absolutely', 'everything', 'supplies', 'answer', 'important', 'something', 'wait', 'never', 'worst', 'solved', 'problem', 'yourself', 'complain', 'waited', 'teacher', 'enough', 'monday', 'starbucks', 'everyone', 'boss', 'paid', 'always', 'last', 'second', 'holding', '10', 'minutes', 'ignored', 'without', 'furious', 'arguing', 'exactly', 'giving', 'entire', 'approached', 'responded', 'unexpected', 'co-workers', 'even', 'students', 'week', 'broke', 'crying', 'complained', 'management', 'punished', 'meeting', 'investigated', 'receipts', 'repeatedly', 'failed', 'job', 'responsible', 'suddenly', 'conversation', 'revenge', 'why', 'move', 'karma', 'joke', 'far']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'-]/g, ''); w.hi = w[3] !== 'n' || (!hit && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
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
        cg.fillStyle = x.w.hi ? (x.w[3] === 'b' ? '#ff8fc8' : x.w[3] === 'c' ? '#7ff0dc' : '#ffd21f') : '#ffffff'; cg.fillText(x.txt, -ww / 2, 0); cg.restore();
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
  grade.material.uniforms.exposure.value = (1 + tr.flash); grade.material.uniforms.sepia.value = mood === 'flash' ? 1 : 0;   // house rule: no fade-in or fade-out
  renderer.setRenderTarget(null); grade.render(renderer);
}
window.renderAt = renderAt; window.total = total; window.__dbg = { camera, scene };
