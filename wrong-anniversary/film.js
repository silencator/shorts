// "The wrong anniversary" - 2D code-drawn characters in five small 3D worlds.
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

// ---------- five small worlds, all built around the origin; one is visible at a time ----------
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
function tree(g, x, z, s = 1, pal = [0x4f8f45, 0x62a552, 0x3f7d3a]) { add(new THREE.CylinderGeometry(0.09 * s, 0.14 * s, 1.5 * s, 10), mat(0x6b4a30, 0.9), x, 0.75 * s, z, g); const l = []; for (let i = 0; i < 46; i++) { const a = hash(i + x) * 6.283, b = hash(i * 3 + z) * 2 - 1, q = Math.sqrt(1 - b * b); l.push([x + Math.cos(a) * q * 0.75 * s, (2.0 + b * 0.62) * s, z + Math.sin(a) * q * 0.6 * s, (0.24 + 0.14 * hash(i * 7)) * s, pal[i % pal.length]]); } balls(g, l, pal.d ?? 1); }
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

// ---------- shared pieces ----------
const glowM = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), fog: false });
const mug = (id, p) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); return cv; };
const cv2 = (w, h) => { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, t, w, h, k: '' }; };
const heartP = (c, x, y, r, fill, stroke, lw) => { c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.8, y - r * 1.25, x, y - r * 0.35); c.bezierCurveTo(x + r * 0.8, y - r * 1.25, x + r * 1.7, y - r * 0.1, x, y + r); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } };
const brick = (r0, g0, b0, mort, low) => (c, w, h) => { c.fillStyle = mort; c.fillRect(0, 0, w, h); for (let r = 0; r < 20; r++) for (let k = 0; k < 9; k++) { const q = 0.72 + 0.42 * hash(r * 9.7 + k * 3.1); c.fillStyle = `rgb(${r0 * q | 0},${g0 * q | 0},${b0 * q | 0})`; for (const o of [0, w]) c.fillRect(k * 128 - (r % 2) * 64 + 4 + (k ? 0 : o), r * 38.4 + 3, 120, 32); } grain(c, w, h, 3000, '0,0,0', 0.2, 4);
  if (low) { const y0 = h * 0.62; c.fillStyle = low; c.fillRect(0, y0, w, h - y0); for (let i = 0; i < 16; i++) { const q = 0.8 + 0.4 * hash(i * 5); c.fillStyle = `rgba(${q > 1 ? '255,220,170' : '0,0,0'},${Math.abs(q - 1) * 0.6})`; c.fillRect(i * 64, y0, 60, h); c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(i * 64 + 60, y0, 4, h); } c.fillStyle = '#8a5a30'; c.fillRect(0, y0 - 10, w, 20); c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(0, y0 + 10, w, 5); } };
const ember = [0xffa04a, 3.2];

// neon text: bright core, soft halo, on a transparent plane
function neon(g, w, h, px, draw, x, y, z, col = [1.9, 1.5, 1.2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, color: new THREE.Color(...col), map: canvasTex(px, Math.round(px * h / w), (c, W0, H0) => { c.lineJoin = c.lineCap = 'round'; draw(c, W0, H0); }) })); m.position.set(x, y, z); g.add(m); return m; }
const neonTxt = (c, s, x, y, size, col, core = '#fff6e8') => { c.font = `900 ${size}px Montserrat`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = col; c.shadowBlur = size * 0.35; c.strokeStyle = col; c.lineWidth = size * 0.13; c.strokeText(s, x, y); c.shadowBlur = size * 0.15; c.strokeText(s, x, y); c.shadowBlur = 0; c.fillStyle = core; c.fillText(s, x, y); };
const bullPath = (c, x, y, k) => { c.beginPath(); c.moveTo(x - 34 * k, y - 20 * k); c.bezierCurveTo(x - 90 * k, y - 20 * k, x - 112 * k, y - 60 * k, x - 96 * k, y - 98 * k); c.moveTo(x + 34 * k, y - 20 * k); c.bezierCurveTo(x + 90 * k, y - 20 * k, x + 112 * k, y - 60 * k, x + 96 * k, y - 98 * k); c.moveTo(x - 34 * k, y - 20 * k); c.lineTo(x + 34 * k, y - 20 * k); c.lineTo(x + 44 * k, y + 12 * k); c.lineTo(x + 26 * k, y + 78 * k); c.lineTo(x - 26 * k, y + 78 * k); c.lineTo(x - 44 * k, y + 12 * k); c.closePath(); c.moveTo(x - 24 * k, y + 14 * k); c.lineTo(x - 10 * k, y + 20 * k); c.moveTo(x + 24 * k, y + 14 * k); c.lineTo(x + 10 * k, y + 20 * k); c.moveTo(x - 10 * k, y + 58 * k); c.arc(x, y + 60 * k, 10 * k, Math.PI, 0); };
const neonBull = (c, x, y, k, col) => { for (const [lw, b, s] of [[15, 34, col], [15, 12, col], [6, 0, '#fff0e0']]) { bullPath(c, x, y, k); c.shadowColor = col; c.shadowBlur = b; c.strokeStyle = s; c.lineWidth = lw; c.stroke(); } c.shadowBlur = 0; };

// ---------- 1. the steakhouse: one table, two women, five years ----------
const restG = indoor('rest', { x: 3.3, h: 3.0, wall: brick(96, 44, 34, '#180c0a', '#3a1e12'), floor: planks([92, 52, 32], '#1e0e08'), fr: 0.35, hemi: [0xffd0a0, 0x4a1c18, 0.5], sun: [0xffb070, 0.3, [3, 4, 5]], key: 0xffd9a8, kI: 1.12, ceil: 0x24120e, env: 0.16, bg: 0x1a0c08, pl: [[0xff7a2a, 3.4, 2.3, 1.5, -2.5], [0xff3a4a, 1.5, -1.7, 2.1, -2.7]] });
const TB = { y: 0.62, z: -1.68, zf: -1.34 };
{ const g = restG, oak = mat(0x6a3a1e, 0.35), brass = mat(0xd8a04a, 0.3, 0.7), lth = new THREE.MeshPhysicalMaterial({ color: 0x8a1c24, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.5 });
  // the booth: channel-tufted oxblood leather
  add(rbox(2.5, 0.14, 0.62, 0.05), lth, 0, 0.42, -2.42, g); add(rbox(2.5, 0.38, 0.56, 0.02), oak, 0, 0.19, -2.42, g); add(rbox(2.56, 0.72, 0.1, 0.03), oak, 0, 0.78, -2.82, g); { const q = []; for (let i = 0; i < 17; i++) { const c = new THREE.CapsuleGeometry(0.075, 0.5, 6, 14); c.scale(1, 1, 0.75); c.translate(-1.18 + i * 0.1475, 0.8, -2.74); q.push(c); } add(mergeGeometries(q), lth, 0, 0, 0, g); } add(rbox(2.6, 0.05, 0.16, 0.02), brass, 0, 1.15, -2.8, g); for (const s of [-1, 1]) add(rbox(0.09, 1.16, 0.66, 0.03), oak, s * 1.3, 0.58, -2.5, g);
  // the table
  add(rbox(1.7, 0.055, 0.72, 0.025), new THREE.MeshPhysicalMaterial({ color: 0x7a4422, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25 }), 0, TB.y - 0.028, TB.z, g); add(rbox(1.72, 0.03, 0.02, 0.008), brass, 0, TB.y - 0.03, TB.zf + 0.02, g); add(rbox(1.45, TB.y - 0.06, 0.05, 0.015), mat(0x4a2614, 0.5), 0, (TB.y - 0.06) / 2, TB.zf - 0.14, g); for (let i = 0; i < 6; i++) add(rbox(0.2, 0.42, 0.02, 0.012), mat(0x5a3018, 0.45), -0.6 + i * 0.24, 0.29, TB.zf - 0.11, g);
  // lamps over the table
  for (const x of [-0.6, 0.6]) { add(new THREE.CylinderGeometry(0.006, 0.006, 0.7, 6), mat(0x1a1210, 0.6), x, 2.78, -2.5, g, false); add(new THREE.CylinderGeometry(0.05, 0.2, 0.17, 32, 1, true), mat(0xb8762e, 0.3, 0.6, { side: THREE.DoubleSide, emissive: 0x7a3a0a, emissiveIntensity: 0.7 }), x, 2.42, -2.5, g, false); add(new THREE.SphereGeometry(0.06, 14, 10), bulbM, x, 2.34, -2.5, g, false); }
  // the bar on the left: bottles against a glowing shelf
  add(new THREE.PlaneGeometry(1.35, 1.15), glowM(0.62, 0.3, 0.1), -2.42, 1.72, -3.38, g, false); for (const y of [1.2, 1.66, 2.12]) add(rbox(1.45, 0.045, 0.24, 0.01), oak, -2.42, y, -3.28, g); for (let r = 0; r < 2; r++) for (let i = 0; i < 11; i++) { const h = 0.2 + 0.1 * hash(i * 3 + r * 7), x = -3.0 + i * 0.116, y = 1.225 + r * 0.46, m = mat([0x2f6a3a, 0x8a4a1a, 0xb8862e, 0x4a1a22, 0x2a5a6a, 0xc8b89a][(i * 5 + r * 2) % 6], 0.15, 0, { emissive: [0x0f2a12, 0x3a1a04, 0x4a300a, 0x1a0408, 0x0a1f28, 0x3a2f1a][(i * 5 + r * 2) % 6] }); add(new THREE.CylinderGeometry(0.036, 0.038, h, 12), m, x, y + h / 2, -3.26, g, false); add(new THREE.CylinderGeometry(0.012, 0.018, 0.09, 8), m, x, y + h + 0.04, -3.26, g, false); } add(rbox(1.5, 1.0, 0.5, 0.03), oak, -2.45, 0.5, -3.05, g); add(rbox(1.6, 0.05, 0.6, 0.02), mat(0x2a1610, 0.2), -2.45, 1.02, -3.02, g);
  // the open grill on the right
  add(rbox(1.35, 0.92, 0.6, 0.03), mat(0x3a3438, 0.4, 0.4), 2.42, 0.46, -3.0, g); add(rbox(1.42, 0.05, 0.66, 0.015), mat(0x5a5458, 0.3, 0.6), 2.42, 0.94, -3.0, g); add(rbox(1.5, 0.5, 0.6, 0.03), mat(0xa85a2a, 0.35, 0.5), 2.42, 2.45, -3.1, g); add(rbox(1.56, 0.06, 0.66, 0.02), brass, 2.42, 2.18, -3.1, g); add(new THREE.PlaneGeometry(1.2, 0.3), glowM(1.6, 0.5, 0.1), 2.42, 0.975, -2.95, g, false).rotation.x = -Math.PI / 2; for (let i = 0; i < 13; i++) add(rbox(0.018, 0.018, 0.5, 0.005), mat(0x1a1618, 0.5), 1.85 + i * 0.095, 1.0, -2.95, g); }
const flames = Array.from({ length: 7 }, (_, i) => { const m = add(new THREE.ConeGeometry(0.06, 0.26, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.95, 0.2), transparent: true, opacity: 0.8 }), 1.95 + i * 0.16, 1.1, -3.05, restG, false); return m; });
// wall over the booth: neon bull left, the photo, the clock
neon(restG, 0.66, 0.9, 440, (c, w, h) => { neonBull(c, w / 2, 190, 1.45, '#ff4a2a'); neonTxt(c, 'STEAKS', w / 2, 430, 92, '#ffb03a'); neonTxt(c, 'SINCE 1974', w / 2, 525, 44, '#ff4a2a'); }, -1.28, 2.0, -3.35, [1.5, 1.2, 1.05]);
neon(restG, 1.0, 0.3, 1000, (c, w, h) => { neonBull(c, 130, 160, 1.05, '#ff4a2a'); neonTxt(c, 'STEAKS', 600, 158, 170, '#ff9a2a'); }, 0.06, 2.46, -3.35, [1.5, 1.2, 1.05]);
bulbs(restG, [[-3.2, 2.9, -3.2], [-1.1, 2.78, -3.2], [1.1, 2.78, -3.2], [3.2, 2.9, -3.2]], 0.12, 12);
const photoCv = canvasTex(760, 620, (c, w, h) => { const q = c.createRadialGradient(w / 2, 260, 30, w / 2, 260, 480); q.addColorStop(0, '#ffcf8a'); q.addColorStop(1, '#a8482a'); c.fillStyle = q; c.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(255,240,200,${0.15 + 0.2 * hash(i)})`; c.beginPath(); c.arc(hash(i * 3) * w, hash(i * 7) * 300, 10 + 22 * hash(i * 5), 0, 7); c.fill(); }
  c.drawImage(mug('hub1', { expr: 'grin', gaze: 1, arms: 'hold' }), 20, 0, 472, 500, 70, 34, 340, 360); c.drawImage(mug('wife1', { expr: 'laugh', gaze: -1, arms: 'hold' }), 20, 0, 472, 500, 350, 34, 340, 360); heartP(c, 380, 82, 34, '#e8304a', '#fff', 7);
  c.fillStyle = '#fffaf0'; c.fillRect(0, 398, w, h); txt(c, 'HAPPY ANNIVERSARY', w / 2, 456, 62, '#b8262e'); txt(c, 'our table 7 lovebirds', w / 2, 524, 46, '#5a3a28', 800); for (let i = 0; i < 5; i++) { c.save(); c.translate(w / 2 - 88 + i * 44, 584); c.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, r = k % 2 ? 8 : 18; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fillStyle = '#f0b02a'; c.fill(); c.restore(); } });
const PH = V(-0.3, 1.86, -3.36), photo = new THREE.Group(); photo.position.copy(PH); restG.add(photo); add(rbox(0.7, 0.58, 0.04, 0.015), mat(0xd8a04a, 0.3, 0.6), 0, 0, 0, photo); add(new THREE.PlaneGeometry(0.62, 0.506), mat(0xc8c0b8, 1, 0, { map: photoCv, emissive: 0xffffff, emissiveMap: photoCv, emissiveIntensity: 0.22 }), 0, 0, 0.022, photo, false); add(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 12), mat(0xd8a04a, 0.3, 0.7), 0, 0.36, 0.09, photo, false).rotation.z = Math.PI / 2; add(new THREE.PlaneGeometry(0.4, 0.02), glowM(2.6, 1.9, 1.0), 0, 0.342, 0.09, photo, false).rotation.x = Math.PI / 2;
// a wall clock (two copies: the steakhouse and home)
const clocks = [];
function clock(g, x, y, z, r, rim, face = '#fffaf0', ink = '#2a1c12') { const o = new THREE.Group(); o.position.set(x, y, z); g.add(o); add(new THREE.CircleGeometry(r, 48), mat(0xffffff, 0.5, 0, { emissive: 0xffffff, emissiveIntensity: 0.12, map: canvasTex(512, 512, (c) => { c.fillStyle = face; c.fillRect(0, 0, 512, 512); for (let i = 1; i <= 12; i++) { const a = i / 12 * 6.283; txt(c, String(i), 256 + Math.sin(a) * 194, 256 - Math.cos(a) * 194, 66, ink); } }) }), 0, 0, 0, o, false); add(new THREE.TorusGeometry(r * 1.02, r * 0.1, 14, 56), mat(rim, 0.3, 0.6), 0, 0, 0, o);
  const hand = (w, l, col) => { const q = new THREE.Group(); q.position.z = 0.014; o.add(q); add(new THREE.BoxGeometry(w, l, 0.006), mat(col, 0.5), 0, l / 2 - 0.02, 0, q, false); return q; }; const h = { o, hh: hand(r * 0.085, r * 0.55, ink), mm: hand(r * 0.06, r * 0.82, 0xc8202a) }; h.set = (hrs) => { h.hh.rotation.z = -hrs / 12 * 6.28319; h.mm.rotation.z = -(hrs % 1) * 6.28319; }; clocks.push(h); return h; }
const clkR = clock(restG, 0.52, 1.92, -3.35, 0.2, 0xd8a04a);
// the food: steaks on hot iron
function steak(g, x, y, z, s = 1, rot = 0) { const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = rot; o.scale.setScalar(s); g.add(o);
  add(rbox(0.36, 0.022, 0.25, 0.01), mat(0x7a4a26, 0.6), 0, 0.011, 0, o); const pan = add(new THREE.CylinderGeometry(0.15, 0.135, 0.02, 36), mat(0x1c1a1e, 0.4, 0.4), 0, 0.032, 0, o); pan.scale.x = 1.12;
  const sh = new THREE.Shape(); sh.moveTo(-0.11, -0.02); sh.bezierCurveTo(-0.12, 0.07, -0.03, 0.09, 0.03, 0.075); sh.bezierCurveTo(0.1, 0.07, 0.13, 0.03, 0.1, -0.02); sh.bezierCurveTo(0.08, -0.07, 0.0, -0.05, -0.04, -0.075); sh.bezierCurveTo(-0.08, -0.09, -0.11, -0.06, -0.11, -0.02);
  const ex = (d, b) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 18 }); const f = add(ex(0.018, 0.012), mat(0xe8c890, 0.5), 0, 0.054, 0, o); f.rotation.x = -Math.PI / 2; f.scale.set(1.03, 1.03, 1); const m = add(ex(0.024, 0.011), new THREE.MeshPhysicalMaterial({ color: 0x6a2c16, roughness: 0.35, clearcoat: 0.7 }), 0, 0.056, 0, o); m.rotation.x = -Math.PI / 2; m.scale.set(0.95, 0.95, 1); for (let i = 0; i < 4; i++) add(rbox(0.012, 0.004, 0.11 - 0.012 * Math.abs(i - 1.5), 0.002), mat(0x1c0c08, 0.7), -0.06 + i * 0.04, 0.093, 0, o).rotation.y = 0.5; add(rbox(0.032, 0.014, 0.028, 0.004), mat(0xffe07a, 0.3), 0.01, 0.1, 0.005, o).rotation.y = 0.4;
  for (let i = 0; i < 9; i++) { const q = add(rbox(0.012, 0.012, 0.09, 0.003), mat(0xf0b840, 0.5), 0.1 + 0.03 * hash(i), 0.05 + 0.012 * (i % 3), 0.07 + 0.02 * hash(i * 3), o); q.rotation.y = i * 0.9; } balls(o, [[-0.12, 0.06, 0.07, 0.018, 0x4f8f3a], [-0.1, 0.065, 0.085, 0.016, 0x5fa34a], [-0.13, 0.055, 0.09, 0.015, 0x4f8f3a]]); return o; }
const steaks = [steak(restG, -0.42, TB.y, -1.55, 1.1, 0.15), steak(restG, 0.42, TB.y, -1.55, 1.1, -0.15)];
function wineG(g, x, y, z) { const o = new THREE.Group(); o.position.set(x, y, z); g.add(o); const pr = [[0.001, 0], [0.034, 0.002], [0.034, 0.005], [0.005, 0.009], [0.004, 0.08], [0.02, 0.095], [0.036, 0.125], [0.034, 0.165], [0.028, 0.185]].map(([a, b]) => new THREE.Vector2(a, b)); add(new THREE.LatheGeometry(pr, 24), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.22, side: THREE.DoubleSide }), 0, 0, 0, o, false); add(new THREE.LatheGeometry([[0.001, 0.092], [0.019, 0.097], [0.033, 0.125], [0.033, 0.14], [0.001, 0.14]].map(([a, b]) => new THREE.Vector2(a, b)), 20), mat(0x8a1026, 0.15, 0, { emissive: 0x7a0a22 }), 0, 0, 0, o, false); return o; }
const wines = [wineG(restG, -0.16, TB.y, -1.72), wineG(restG, 0.17, TB.y, -1.74)];
{ const g = restG; add(new THREE.CylinderGeometry(0.04, 0.035, 0.07, 20), new THREE.MeshPhysicalMaterial({ color: 0xc8302a, roughness: 0.1, transparent: true, opacity: 0.7, emissive: 0xa0200a, emissiveIntensity: 0.9 }), 0, TB.y + 0.035, -1.56, g, false); const f = add(new THREE.SphereGeometry(0.012, 8, 8), glowM(4, 2.2, 0.7), 0, TB.y + 0.085, -1.56, g, false); f.scale.y = 2; sign(g, 0.12, 0.12, 200, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 30, '#2a1610'); c.lineWidth = 8; c.strokeStyle = '#e8b04a'; c.beginPath(); c.roundRect(12, 12, w - 24, h - 24, 24); c.stroke(); txt(c, 'TABLE', w / 2, 56, 40, '#ffe0a0'); txt(c, '7', w / 2, 128, 104, '#ffe0a0'); }, 0.0, TB.y + 0.065, -1.4).rotation.x = -0.15;
  for (const s of [-1, 1]) { const x = s * 1.95, z = -2.3; add(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 40), mat(0x6a3a1e, 0.35), x, 0.62, z + 0.5, g); add(new THREE.CylinderGeometry(0.035, 0.05, 0.6, 12), mat(0x1c1614, 0.4, 0.5), x, 0.3, z + 0.5, g); steak(g, x, 0.64, z + 0.55, 0.8, s); wineG(g, x - 0.2 * s, 0.64, z + 0.4); } }
// only then: roses, bunting and balloons for the anniversary
const thenG = new THREE.Group(); restG.add(thenG); { const g = thenG; add(new THREE.CylinderGeometry(0.03, 0.04, 0.13, 16), glassM, 0.0, TB.y + 0.065, -1.86, g, false); posy(g, 0, TB.y + 0.17, -1.86, 0.95, 3, [0xd8203a, 0xe83a4a, 0xb81830]); for (const [x, y, c, s] of [[-0.98, 1.62, 0xe8304a, 1], [-1.1, 1.92, 0xffc0c8, 0.9], [1.0, 1.66, 0xffc85a, 1], [1.13, 1.95, 0xe8304a, 0.9]]) balloon(g, x, y, -2.9, c, s); }
const bunting = [1, 2, 3, 4, 5].map((n) => { const m = sign(restG, 1.16, 0.5, 1100, (c, w, h) => { rr(c, 8, 8, w - 16, h - 16, 60, '#fff6e4'); c.lineWidth = 14; c.strokeStyle = '#d62f3e'; c.beginPath(); c.roundRect(26, 26, w - 52, h - 52, 48); c.stroke(); txt(c, n === 5 ? 'HAPPY' : ['1st', '2nd', '3rd', '4th'][n - 1], w / 2, 150, n === 5 ? 150 : 210, '#d62f3e'); txt(c, 'ANNIVERSARY', w / 2, 345, 124, '#5a2a1c'); for (const x of [120, w - 120]) heartP(c, x, 140, 46, '#d62f3e'); }, 0, 1.94, -3.3); return m; });
const cake = new THREE.Group(); restG.add(cake); { const g = cake; g.position.set(0, TB.y, -1.6); add(new THREE.CylinderGeometry(0.17, 0.17, 0.014, 36), plateM, 0, 0.007, 0, g); add(new THREE.CylinderGeometry(0.13, 0.13, 0.13, 36), mat(0xfff2e4, 0.5), 0, 0.08, 0, g); balls(g, Array.from({ length: 16 }, (_, k) => [Math.cos(k * 0.3927) * 0.115, 0.152, Math.sin(k * 0.3927) * 0.115, 0.02, k % 2 ? 0xd62f3e : 0xffc0c8])); add(rbox(0.035, 0.13, 0.02, 0.006), mat(0xd62f3e, 0.4, 0, { emissive: 0x5a0a14 }), 0, 0.21, 0, g); const f = add(new THREE.SphereGeometry(0.014, 8, 8), glowM(4, 2.4, 0.8), 0, 0.305, 0, g, false); f.scale.y = 2.1; }

// ---------- 2. the street outside ----------
const streetG = mkSet('street', { bg: 0x141a34, fog: [9, 26], hemi: [0x8a9ae0, 0x3a2430, 0.62], sun: [0x8aa0ff, 0.35, [-3, 5, 4]], key: 0xffd2a0, kI: 1.0, env: 0.25, pl: [[0xff5a2a, 5, 0, 2.2, -2.7], [0xffb060, 4, 1.5, 2.2, -1.2]] });
{ const g = streetG; { const pano = canvasTex(1536, 768, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#0e1432'); s.addColorStop(0.6, '#33306a'); s.addColorStop(1, '#8a4a6a'); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 120; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + 0.6 * hash(i)})`; c.fillRect(hash(i * 3) * w, hash(i * 7) * 400, 2.5, 2.5); } for (let i = 0; i < 16; i++) { const x = i * 100, y = 330 + 200 * hash(i * 5); c.fillStyle = ['#1a1c3a', '#22224a', '#181a34'][i % 3]; c.fillRect(x, y, 104, h); c.fillStyle = '#ffc86a'; for (let r = 0; r < 12; r++) for (let k = 0; k < 4; k++) if (hash(i * 31 + r * 7 + k) > 0.55) c.fillRect(x + 12 + k * 22, y + 16 + r * 30, 11, 16); } }); const m = new THREE.Mesh(new THREE.PlaneGeometry(22, 11), new THREE.MeshBasicMaterial({ map: pano, fog: false })); m.position.set(0, 4.2, -8); g.add(m); for (const s of [-1, 1]) { const q = m.clone(); q.position.set(s * 9, 4.2, -1); q.rotation.y = -s * 1.4; g.add(q); } }
  const wt = canvasTex(1024, 768, brick(84, 56, 70, '#1a141e')); wt.wrapS = THREE.RepeatWrapping; wt.repeat.set(2, 1); add(new THREE.PlaneGeometry(6.4, 4.4), mat(0xffffff, 0.9, 0, { map: wt }), 0, 2.2, -3.4, g).castShadow = false; add(rbox(6.6, 0.18, 0.3, 0.02), mat(0x2a2024, 0.6), 0, 4.4, -3.35, g);
  const win = canvasTex(700, 520, (c, w, h) => { const s = c.createRadialGradient(w / 2, h * 0.4, 20, w / 2, h * 0.4, 480); s.addColorStop(0, '#ffd890'); s.addColorStop(1, '#b85a1c'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(80,28,10,0.75)'; for (const x of [130, 330, 540]) { c.beginPath(); c.arc(x, 260, 44, 0, 7); c.fill(); c.beginPath(); c.roundRect(x - 62, 310, 124, 260, 40); c.fill(); } c.fillRect(0, 410, w, 24); c.fillStyle = '#fff0c0'; for (const x of [90, 350, 610]) { c.beginPath(); c.moveTo(x - 34, 90); c.lineTo(x + 34, 90); c.lineTo(x + 14, 48); c.lineTo(x - 14, 48); c.fill(); c.fillStyle = '#fff0c0'; } });
  for (const x of [-1.62, 1.62]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.12), new THREE.MeshBasicMaterial({ map: win, color: new THREE.Color(1.05, 1.0, 0.95), fog: false })); m.position.set(x, 1.22, -3.37); g.add(m); const fr = mat(0x1f3a34, 0.4); for (const [w, h, px, py] of [[1.62, 0.08, 0, 0.58], [1.7, 0.12, 0, -0.6], [0.08, 1.2, -0.78, 0], [0.08, 1.2, 0.78, 0], [0.04, 1.12, 0, 0]]) add(rbox(w, h, 0.1, 0.015), fr, x + px, 1.22 + py, -3.33, g);
    // striped awning
    const aw = canvasTex(512, 128, (c, w, h) => { for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#fff2dc' : '#b8262e'; c.fillRect(i * 51.2, 0, 52, h); } }); const a = add(new THREE.PlaneGeometry(1.75, 0.55), mat(0xffffff, 0.85, 0, { map: aw, side: THREE.DoubleSide }), x, 1.98, -3.1, g); a.rotation.x = -0.95; add(new THREE.PlaneGeometry(1.75, 0.12), mat(0xffffff, 0.85, 0, { map: aw, side: THREE.DoubleSide }), x, 1.78, -2.87, g); posy(g, x - 0.4, 0.5, -3.1, 1.3, x); posy(g, x + 0.35, 0.5, -3.1, 1.3, x * 3); add(rbox(1.5, 0.24, 0.26, 0.02), mat(0x3a2418, 0.7), x, 0.34, -3.12, g); }
  add(rbox(1.02, 2.1, 0.12, 0.02), mat(0x1f3a34, 0.4), 0, 1.05, -3.34, g); add(rbox(0.84, 1.92, 0.08, 0.02), mat(0x7a2420, 0.4), 0, 0.98, -3.29, g); { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.9), glowM(1.05, 0.62, 0.24)); m.position.set(0, 1.42, -3.245); g.add(m); } add(new THREE.SphereGeometry(0.035, 14, 10), mat(0xe8c26a, 0.2, 0.7), 0.33, 0.95, -3.22, g);
  add(rbox(1.62, 1.62, 0.1, 0.06), mat(0x1c1214, 0.5), 0, 3.0, -3.28, g); neon(g, 1.56, 1.56, 1100, (c, w, h) => { neonBull(c, w / 2, 290, 1.75, '#ff4a2a'); neonTxt(c, 'STEAK', w / 2, 640, 255, '#ff5a2a'); neonTxt(c, 'HOUSE', w / 2, 900, 225, '#ffb03a'); }, 0, 3.0, -3.215, [1.7, 1.35, 1.15]);
  const pt = canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = '#4a4a58'; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { const q = 0.8 + 0.35 * hash(i * 9 + k); c.fillStyle = `rgb(${84 * q | 0},${84 * q | 0},${102 * q | 0})`; c.fillRect(i * 128 + 3, k * 128 + 3, 122, 122); } grain(c, w, h, 4000, '0,0,0', 0.2, 4); }, [5, 3]); const f = add(new THREE.PlaneGeometry(14, 8), mat(0xffffff, 0.28, 0.1, { map: pt }), 0, 0, 0.2, g); f.rotation.x = -Math.PI / 2; f.castShadow = false;
  // glow of the sign on the wet stones
  for (const [x, w, k] of [[0, 1.5, '255,90,40'], [-1.62, 1.4, '255,180,90'], [1.62, 1.4, '255,180,90']]) { const m = add(new THREE.PlaneGeometry(w, 2.2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: canvasTex(128, 256, (c) => { const q = c.createRadialGradient(64, 60, 4, 64, 100, 140); q.addColorStop(0, `rgba(${k},0.5)`); q.addColorStop(1, `rgba(${k},0)`); c.fillStyle = q; c.fillRect(0, 0, 128, 256); }) }), x, 0.006, -2.2, g, false); m.rotation.x = -Math.PI / 2; }
  for (const s of [-1, 1]) { const x = s * 2.75; add(new THREE.CylinderGeometry(0.035, 0.06, 2.6, 12), mat(0x1c1f26, 0.4, 0.4), x, 1.3, -1.9, g); add(new THREE.CylinderGeometry(0.12, 0.08, 0.26, 6), glowM(2.2, 1.6, 0.8), x, 2.72, -1.9, g, false); add(new THREE.ConeGeometry(0.17, 0.12, 6), mat(0x1c1f26, 0.4), x, 2.91, -1.9, g); } bulbs(g, [[-2.75, 2.5, -1.9], [0, 2.36, -3.1], [2.75, 2.5, -1.9]], 0.18, 12); }
const RAIN = 240, rain = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.006, 0.22), new THREE.MeshBasicMaterial({ color: 0xbfd0ff, transparent: true, opacity: 0.5, depthWrite: false }), RAIN); rain.frustumCulled = false; streetG.add(rain); const rM = new THREE.Matrix4();
const brolly = new THREE.Group(); streetG.add(brolly); { const g = brolly; for (let i = 0; i < 8; i++) { const c = new THREE.SphereGeometry(0.62, 6, 10, i * Math.PI / 4, Math.PI / 4, 0, 1.15); add(c, mat(i % 2 ? 0xf0b83a : 0xf7d27a, 0.6, 0, { side: THREE.DoubleSide, emissive: 0x3a2408 }), 0, -0.3, 0, g); } add(new THREE.CylinderGeometry(0.012, 0.012, 0.95, 8), mat(0x3a2418, 0.5), 0, -0.2, 0, g); }

// ---------- 3. home: a teal room, a mustard sofa, one wall calendar ----------
const homeG = indoor('home', { x: 3.2, wall: (c, w, h) => { c.fillStyle = '#2f6a74'; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const x = (i % 10) * 102.4 + (Math.floor(i / 10) % 2) * 51.2, y = Math.floor(i / 10) * 90 + 30; c.strokeStyle = 'rgba(160,220,215,0.28)'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y + 26); c.quadraticCurveTo(x + 4, y - 12, x + 26, y - 20); c.moveTo(x, y + 26); c.quadraticCurveTo(x - 4, y - 6, x - 24, y - 12); c.stroke(); } c.fillStyle = '#f0e6d2'; c.fillRect(0, h - 54, w, 54); }, floor: planks([190, 138, 92], '#7a5232'), hemi: [0xf0f4ff, 0x9a7a60, 0.62], sun: [0xffe4c0, 0.4, [-3, 4, 5]], key: 0xffe6c4, kI: 0.95, ceil: 0xe8e2d4, pl: [[0xffa850, 1.2, 1.15, 1.35, -2.6], [0x5a80ff, 0.0, -1.8, 1.7, -2.6]], plN: [4.2, 3.0] });
{ const g = homeG, sf = mat(0xdc9a2e, 0.85), wd = mat(0x6a4226, 0.5); add(rbox(1.9, 0.26, 0.75, 0.09), sf, -0.1, 0.36, -2.85, g); add(rbox(1.9, 0.62, 0.22, 0.09), sf, -0.1, 0.66, -3.16, g); for (const s of [-1, 1]) { add(rbox(0.24, 0.5, 0.78, 0.1), sf, -0.1 + s * 1.0, 0.42, -2.85, g); add(rbox(0.84, 0.16, 0.6, 0.07), mat(0xe8aa40, 0.85), -0.1 + s * 0.44, 0.52, -2.8, g); for (const z of [-3.1, -2.6]) add(new THREE.CylinderGeometry(0.025, 0.018, 0.22, 10), wd, -0.1 + s * 0.9, 0.11, z, g); } for (const [x, c, r] of [[-0.75, 0xe8604a, 0.2], [0.55, 0x3f8a90, -0.2]]) { const p = add(rbox(0.36, 0.36, 0.13, 0.06), mat(c, 0.9), x, 0.76, -2.95, g); p.rotation.set(-0.2, 0, r); }
  add(rbox(0.4, 0.5, 0.4, 0.02), wd, 1.3, 0.25, -2.95, g); add(new THREE.CylinderGeometry(0.07, 0.09, 0.28, 20), mat(0xf0e6d2, 0.4), 1.3, 0.64, -2.95, g); add(new THREE.CylinderGeometry(0.13, 0.2, 0.24, 30, 1, true), mat(0xffe0a8, 0.8, 0, { side: THREE.DoubleSide, emissive: 0xffa040, emissiveIntensity: 0.9 }), 1.3, 0.9, -2.95, g, false);
  // window with moon or sun
  for (const [w, h, x, y] of [[1.02, 0.07, 0, 0.62], [1.1, 0.1, 0, -0.64], [0.07, 1.26, -0.5, 0], [0.07, 1.26, 0.5, 0], [0.04, 1.2, 0, 0], [0.96, 0.04, 0, 0.05]]) add(rbox(w, h, 0.09, 0.015), mat(0xf7f0e0, 0.5), -1.75 + x, 1.62 + y, -3.34, g); for (const s of [-1, 1]) { const q = []; for (let i = 0; i < 5; i++) q.push(new THREE.CylinderGeometry(0.045, 0.055, 1.75, 10).translate(-1.75 + s * (0.56 + i * 0.075), 1.5, -3.24)); add(mergeGeometries(q), mat(0xe8604a, 0.9), 0, 0, 0, g); }
  add(rbox(1.0, 2.1, 0.09, 0.02), mat(0xf7f0e0, 0.5), 2.35, 1.05, -3.37, g); add(rbox(0.86, 1.98, 0.08, 0.02), mat(0x9a4a34, 0.5), 2.35, 0.99, -3.33, g); add(new THREE.SphereGeometry(0.035, 14, 10), mat(0xe8c26a, 0.2, 0.7), 2.02, 1.0, -3.26, g); add(new THREE.CircleGeometry(1.35, 48), mat(0xc8503e, 0.98), 0.1, 0.008, -1.8, g).rotation.x = -Math.PI / 2; add(new THREE.CircleGeometry(1.15, 48), mat(0xf0dcc0, 0.98), 0.1, 0.01, -1.8, g).rotation.x = -Math.PI / 2;
  add(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 24), mat(0xf0e6d2, 0.6), -2.6, 0.15, -2.9, g); for (let i = 0; i < 11; i++) { const a = i * 0.9, l = add(new THREE.SphereGeometry(0.3, 10, 6), mat(i % 2 ? 0x3f8a4a : 0x58a45a, 0.7), -2.6 + Math.cos(a) * 0.2, 0.62 + 0.09 * (i % 4), -2.9 + Math.sin(a) * 0.18, g); l.scale.set(0.26, 1.1, 0.1); l.rotation.set(Math.sin(a) * 0.5, -a, -Math.cos(a) * 0.55); } }
const winDay = canvasTex(400, 500, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#8ad0f4'); s.addColorStop(1, '#fdeccc'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = '#fff2b0'; c.beginPath(); c.arc(290, 130, 52, 0, 7); c.fill(); c.fillStyle = '#7ab86a'; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(i * 70, 480, 74, 0, 7); c.fill(); } });
const winNight = canvasTex(400, 500, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#0c1438'); s.addColorStop(1, '#33408a'); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 50; i++) { c.fillStyle = '#fff'; c.fillRect(hash(i) * w, hash(i * 3) * h * 0.8, 3, 3); } c.fillStyle = '#fff4d0'; c.beginPath(); c.arc(280, 140, 58, 0, 7); c.fill(); c.fillStyle = '#122048'; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(i * 70, 500, 74, 0, 7); c.fill(); } });
const winM = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 1.22), new THREE.MeshBasicMaterial({ map: winDay, fog: false })); winM.position.set(-1.75, 1.62, -3.375); homeG.add(winM);
const clkH = clock(homeG, -0.62, 1.95, -3.35, 0.22, 0xe8b04a);
// the wall calendar with the heart
const wcal = new THREE.Group(), WC = V(0.72, 1.66, -3.36); wcal.position.copy(WC); homeG.add(wcal); const wcv = cv2(800, 1000);
function drawWcal(ring, cross) { const k = [ring, cross].map((v) => Math.round(v * 40)).join(); if (k === wcv.k) return; wcv.k = k; const c = wcv.c; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 800, 1000); c.fillStyle = '#d62f3e'; c.fillRect(0, 0, 800, 220); txt(c, 'MARCH', 400, 118, 150, '#fff'); for (let i = 0; i < 31; i++) { const x = 78 + (i % 7) * 107, y = 292 + Math.floor(i / 7) * 118; if (i !== 13) txt(c, String(i + 1), x, y, 58, i < 15 ? '#b0a698' : '#3a302a', 800); } const x = 78 + 6 * 107, y = 412; heartP(c, x, y, 56, '#ffb8c0', '#d62f3e', 12); txt(c, '14', x, y - 5, 58, '#a81a2c');
  txt(c, 'OUR ANNIVERSARY', 400, 905, 70, '#d62f3e'); if (ring > 0) { c.lineCap = 'round'; c.strokeStyle = '#1f3a8a'; c.lineWidth = 17; c.beginPath(); c.ellipse(x - 6, y, 78, 72, -0.2, -1.4, -1.4 + 6.6 * ring); c.stroke(); } if (cross > 0) { const z = backOut(cross); c.save(); c.translate(392, 640); c.rotate(-0.16); c.scale(z, z); rr(c, -340, -100, 680, 200, 26, 'rgba(255,240,230,0.93)'); c.lineWidth = 20; c.strokeStyle = '#1f3a8a'; c.stroke(); txt(c, 'MISSED', 0, 8, 154, '#1f3a8a'); c.restore(); } wcv.t.needsUpdate = true; }
drawWcal(0, 0); add(rbox(0.54, 0.67, 0.02, 0.008), mat(0x5a3a26, 0.6), 0, 0, -0.012, wcal); add(new THREE.PlaneGeometry(0.52, 0.65), mat(0xc4c0b8, 1, 0, { map: wcv.t }), 0, 0, 0.001, wcal, false); for (let i = 0; i < 9; i++) add(new THREE.TorusGeometry(0.014, 0.004, 8, 16), mat(0x9aa0aa, 0.3, 0.7), -0.2 + i * 0.05, 0.33, 0.004, wcal, false);

// ---------- 4. inside his head ----------
const brainG = indoor('brain', { x: 3.2, h: 3.2, wall: (c, w, h) => { c.fillStyle = '#7a3a7a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 54; i++) { const x = hash(i * 3) * w, y = hash(i * 7) * h; for (const o of [-w, 0, w]) { c.lineCap = 'round'; for (const [lw, k] of [[56, '#5a2560'], [40, '#a85a98'], [16, '#c47ab0']]) { c.strokeStyle = k; c.lineWidth = lw; c.beginPath(); c.moveTo(x + o, y); c.bezierCurveTo(x + o + 120, y - 90, x + o + 60, y + 110, x + o + 200, y + 40); c.stroke(); } } } }, floor: (c, w, h) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#e8c8e0' : '#4a2058'; c.fillRect(i * 128, k * 128, 128, 128); } }, fr: 0.3, hemi: [0xf0d0ff, 0x6a3a7a, 0.62], sun: [0xffc8f0, 0.35, [3, 4, 5]], key: 0xfff0e0, kI: 0.95, ceil: 0x4a2058, bg: 0x3a1848, pl: [[0xff70d0, 2.4, -1.8, 2.3, -2.4], [0x60d0ff, 2.2, 1.8, 2.2, -2.4]] });
// the memory cabinet
const CAB = V(-1.75, 0, -2.85), drawers = [];
{ const g = brainG; add(rbox(1.0, 2.06, 0.6, 0.03), mat(0x8a98a8, 0.4, 0.4), CAB.x, 1.03, CAB.z, g); [['FOOTBALL STATS', '#3f9a5a'], ['MOVIE QUOTES', '#e0902e'], ['BURGER PLACES', '#c8402e'], ['DATES', '#3a68c8']].forEach(([s, col], i) => { const d = new THREE.Group(); d.position.set(CAB.x, 1.78 - i * 0.47, CAB.z + 0.3); g.add(d); add(rbox(0.9, 0.42, 0.04, 0.015), mat(0xa8b4c2, 0.35, 0.4), 0, 0, 0.01, d); const L = sign(d, 0.62, 0.15, 620, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 20, '#fffaf0'); c.lineWidth = 9; c.strokeStyle = col; c.stroke(); txt(c, s, w / 2, h / 2 + 4, s.length > 6 ? 62 : 100, col); }, 0, 0.08, 0.036); void L; add(rbox(0.26, 0.03, 0.04, 0.01), mat(0xe8ecf0, 0.25, 0.7), 0, -0.09, 0.05, d); for (const x of [-1, 1]) add(rbox(0.012, 0.3, 0.5, 0.004), mat(0x6a7684, 0.5, 0.3), x * 0.42, -0.03, -0.25, d); add(rbox(0.84, 0.012, 0.5, 0.004), mat(0x5a6674, 0.6), 0, -0.17, -0.25, d);
    if (i < 3) for (let k = 0; k < 9; k++) add(rbox(0.76, 0.26 + 0.05 * hash(k + i), 0.012, 0.003), mat([0xf7e0a0, 0xfff6e4, 0xf0c8a0][k % 3], 0.8), 0.02 * hash(k), 0.0, -0.05 - k * 0.045, d); drawers.push(d); });
  for (const [x, y] of [[1.9, 0], [2.35, 0.0], [2.1, 0.42]]) { add(rbox(0.44, 0.4, 0.4, 0.02), mat(0xc89a62, 0.85), x, y + 0.2, -2.9 + 0.1 * y, g); } sign(g, 0.36, 0.14, 400, (c, w, h) => { txt(c, 'KEYS??', w / 2, h / 2, 92, '#3a2418'); }, 2.1, 0.62, -2.63); }
sign(drawers[3], 0.44, 0.3, 700, (c, w, h) => { c.fillStyle = '#ffe98a'; c.fillRect(8, 8, w - 16, h - 16); txt(c, 'MARCH??', w / 2, 150, 128, '#c8202a'); txt(c, 'or MAY??', w / 2, 320, 118, '#2a4a9a'); }, 0.12, -0.155, -0.2).rotation.set(-Math.PI / 2, 0, 0.12);
const moth = new THREE.Group(); moth.scale.setScalar(0.6); brainG.add(moth); const wings = [-1, 1].map((s) => { const q = new THREE.Group(); moth.add(q); const sh = new THREE.Shape(); sh.moveTo(0, -0.03); sh.quadraticCurveTo(s * 0.13, -0.09, s * 0.12, 0.03); sh.quadraticCurveTo(s * 0.1, 0.12, 0, 0.03); add(new THREE.ShapeGeometry(sh), mat(0xd8c8a8, 0.9, 0, { side: THREE.DoubleSide, emissive: 0x3a3020 }), 0, 0, 0, q, false); return q; }); add(new THREE.CapsuleGeometry(0.012, 0.05, 6, 8), mat(0x5a4a38, 0.8), 0, 0, 0, moth, false);
const web = sign(brainG, 0.8, 0.3, 600, (c, w, h) => { c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 3; for (let i = 0; i <= 6; i++) { const a = i / 6 * 1.57; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 330, Math.sin(a) * 220); c.stroke(); } for (let r = 1; r < 6; r++) { c.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * 1.57; c.lineTo(Math.cos(a) * 56 * r, Math.sin(a) * 38 * r); } c.stroke(); } }, CAB.x, 0.34, CAB.z + 0.36);
// the two months
const CALS = [['MARCH', '#d62f3e'], ['MAY', '#3f9a5a']].map(([mo, col], i) => { const g = new THREE.Group(), v = cv2(700, 860); brainG.add(g); g.position.set(i ? 0.33 : -0.33, 1.74, -2.5); add(rbox(0.6, 0.74, 0.035, 0.012), mat(0xf7f0e0, 0.6), 0, 0, -0.022, g); add(new THREE.PlaneGeometry(0.57, 0.7), mat(0xc0b8c0, 1, 0, { map: v.t, emissive: 0xffffff, emissiveMap: v.t, emissiveIntensity: 0.12 }), 0, 0, 0.001, g, false); for (let k = 0; k < 7; k++) add(new THREE.TorusGeometry(0.018, 0.005, 8, 16), mat(0xd8dce4, 0.3, 0.7), -0.21 + k * 0.07, 0.365, 0.004, g, false);
  const draw = (ring) => { const k = String(Math.round(ring * 40)); if (k === v.k) return; v.k = k; const c = v.c; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 700, 860); c.fillStyle = col; c.fillRect(0, 0, 700, 210); txt(c, mo, 350, 112, 160, '#fff'); for (let d = 0; d < 28; d++) { const x = 74 + (d % 7) * 92, y = 285 + Math.floor(d / 7) * 150; if (d < 8 || d > 19 || true) { if (Math.floor(d / 7) === 1 || Math.floor(d / 7) === 2) continue; txt(c, String(d + 1), x, y, 50, '#b8ac9c', 800); } } txt(c, '14', 350, 515, 250, '#2a201c'); if (ring > 0) { c.lineCap = 'round'; c.lineWidth = 24; c.strokeStyle = '#e8304a'; c.beginPath(); c.ellipse(350, 505, 238, 158, -0.08, -1.7, -1.7 + 6.7 * ring); c.stroke(); } v.t.needsUpdate = true; }; draw(0); return { g, draw }; });
const tagM = (s, col, w = 0.62, fs = 96, icon) => { const g = sign(brainG, w, 0.19, 760, (c, W0, h) => { rr(c, 6, 6, W0 - 12, h - 12, h * 0.45, col); c.lineWidth = 12; c.strokeStyle = '#fff'; c.stroke(); txt(c, s, W0 / 2 + (icon ? 30 : 0), h / 2 + 6, fs, '#fff'); if (icon) heartP(c, 74, h / 2 + 4, 34, '#fff'); }, 0, 0, 0); return g; };
const tags = [tagM('WEDDING', '#e8304a', 0.62, 104, 1), tagM('FIRST DATE', '#2f7ad8')], span2 = tagM('2 MONTHS', '#e08a1c', 0.6, 118);
const arrow2 = sign(brainG, 0.66, 0.15, 660, (c, w, h) => { c.strokeStyle = '#fff'; c.lineCap = c.lineJoin = 'round'; for (const [lw, k] of [[46, '#7a4208'], [26, '#ffd21f']]) { c.lineWidth = lw; c.strokeStyle = k; c.beginPath(); c.moveTo(60, h / 2); c.lineTo(w - 60, h / 2); c.moveTo(110, 34); c.lineTo(60, h / 2); c.lineTo(110, h - 34); c.moveTo(w - 110, 34); c.lineTo(w - 60, h / 2); c.lineTo(w - 110, h - 34); c.stroke(); } }, 0, 1.28, -2.42);

// ---------- 5. back then: the campus in spring ----------
const campG = outdoor('camp', { sky: ['#6a7ad8', '#e8a0c0', '#ffe0b0'], cloud: 'rgba(255,240,240,0.7)', hills: ['#c89ac0', '#a8a0b0'], woods: ['#f0a8c0', '#e890b0', '#f7c0d0'], ground: ['#6fa85a', '#84bc68', '#5a944a', '#f0b8c8'], bg: 0xe8a0c0, hemi: [0xffe8f0, 0xc8a0a8, 0.95], sun: [0xffd0a0, 0.6, [3, 4, 4]], key: 0xffe6c8, kI: 0.78, pl: null });
{ const P3 = [0xffa8c8, 0xffc8dc, 0xff8ab4]; P3.d = 3; tree(campG, -1.75, -3.7, 1.25, P3); tree(campG, 1.9, -3.9, 1.35, P3); tree(campG, 0.4, -6.4, 1.6, P3); tree(campG, -3.8, -5.6, 1.6, P3); tree(campG, 4.2, -5.8, 1.6, P3); const g = campG, w = mat(0x9a6a3e, 0.65); for (let i = 0; i < 3; i++) add(rbox(1.5, 0.04, 0.11, 0.01), w, 1.0, 0.44, -3.0 + i * 0.13, g); for (let i = 0; i < 2; i++) add(rbox(1.5, 0.12, 0.03, 0.01), w, 1.0, 0.62 + i * 0.16, -3.08, g); for (const s of [-1, 1]) add(rbox(0.05, 0.84, 0.05, 0.01), mat(0x2a2e30, 0.4), 1.0 + s * 0.65, 0.42, -3.1, g); balls(g, Array.from({ length: 170 }, (_, i) => [(hash(i) - 0.5) * 6, 0.012, -4 + 5 * hash(i * 3), 0.028, P3[i % 3], 1, 0.2, 0.7]), 0);
  // the college building far behind
  add(rbox(3.6, 1.7, 0.5, 0.02), mat(0xc87a5a, 0.85), 0, 0.85, -8.4, g); for (let i = 0; i < 8; i++) for (const y of [0.55, 1.15]) add(rbox(0.22, 0.34, 0.04, 0.01), mat(0xfff0c8, 0.4, 0, { emissive: 0xffd080, emissiveIntensity: 0.5 }), -1.5 + i * 0.43, y, -8.13, g); add(rbox(0.7, 2.6, 0.6, 0.02), mat(0xb86a4c, 0.85), 0, 1.3, -8.35, g); add(new THREE.ConeGeometry(0.55, 0.7, 4), mat(0x4a5a7a, 0.6), 0, 2.95, -8.35, g).rotation.y = 0.785; }
const petals = Array.from({ length: 46 }, (_, i) => { const m = add(new THREE.CircleGeometry(0.022, 6), mat([0xf7a8c4, 0xfcd8e2][i % 2], 0.8, 0, { side: THREE.DoubleSide, emissive: 0xf7a8c4, emissiveIntensity: 0.2 }), 0, 0, 0, campG, false); m.scale.x = 0.65; return m; });

// ---------- props that act ----------
// a tag that pops over someone's head, and thought bubbles
const label = (w, h, px, draw) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.05, fog: false, color: new THREE.Color(0.95, 0.95, 0.95), map: canvasTex(px, Math.round(px * h / w), draw) })); m.visible = false; scene.add(m); return m; };
const bubble = (c, w, h, dir = -1) => { const b = (k, lw) => { c.fillStyle = k; for (const [x, y, rx, ry] of [[0.5, 0.42, 0.42, 0.32], [0.24, 0.45, 0.2, 0.26], [0.76, 0.45, 0.2, 0.26], [0.36, 0.24, 0.2, 0.18], [0.64, 0.24, 0.2, 0.18], [0.5 + dir * 0.18, 0.84, 0.055, 0.05], [0.5 + dir * 0.25, 0.94, 0.032, 0.03]]) { c.beginPath(); c.ellipse(x * w, y * h, rx * w + lw, ry * h + lw, 0, 0, 7); c.fill(); } }; b('#1a1614', 10); b('#fffdf6', 0); };
const LAB = {
  notwife: label(0.6, 0.21, 860, (c, w, h) => { rr(c, 10, 10, w - 20, 220, 60, '#ff5a8a'); c.lineWidth = 14; c.strokeStyle = '#fff'; c.stroke(); c.beginPath(); c.moveTo(w / 2 - 44, 226); c.lineTo(w / 2 + 44, 226); c.lineTo(w / 2, 292); c.closePath(); c.fillStyle = '#fff'; c.fill(); txt(c, 'NOT HIS WIFE', w / 2, 126, 100, '#fff'); }),
  steakQ: label(0.66, 0.6, 660, (c, w, h) => { bubble(c, w, h, 0.1); c.save(); c.translate(w / 2, 240); c.scale(1.5, 1.5); c.beginPath(); c.moveTo(-90, -10); c.bezierCurveTo(-96, 58, -30, 74, 24, 58); c.bezierCurveTo(84, 54, 104, 20, 80, -20); c.bezierCurveTo(60, -62, 0, -40, -36, -60); c.bezierCurveTo(-70, -72, -90, -50, -90, -10); c.closePath(); c.fillStyle = '#e8c890'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#1a1614'; c.stroke(); c.scale(0.78, 0.74); c.beginPath(); c.moveTo(-90, -10); c.bezierCurveTo(-96, 58, -30, 74, 24, 58); c.bezierCurveTo(84, 54, 104, 20, 80, -20); c.bezierCurveTo(60, -62, 0, -40, -36, -60); c.bezierCurveTo(-70, -72, -90, -50, -90, -10); c.closePath(); c.fillStyle = '#8a3a20'; c.fill(); c.lineWidth = 10; c.strokeStyle = '#3a140c'; for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(i * 44 - 14, 34); c.lineTo(i * 44 + 18, -30); c.stroke(); } c.restore(); }),
  nextmonth: label(0.92, 0.76, 920, (c, w, h) => { bubble(c, w, h, -0.6); rr(c, 250, 120, 420, 330, 26, '#fff'); c.lineWidth = 12; c.strokeStyle = '#3f9a5a'; c.stroke(); rr(c, 250, 120, 420, 96, 26, '#3f9a5a'); txt(c, 'NEXT MONTH', 460, 172, 56, '#fff'); heartP(c, 460, 300, 66, '#e8304a'); txt(c, 'ANNIVERSARY', 460, 410, 50, '#5a2a1c'); }),
  today: label(0.27, 0.129, 520, (c, w, h) => { rr(c, 8, 8, w - 16, 176, 50, '#ffd21f'); c.lineWidth = 12; c.strokeStyle = '#1a1614'; c.stroke(); c.beginPath(); c.moveTo(w / 2 - 34, 184); c.lineTo(w / 2 + 34, 184); c.lineTo(w / 2, 240); c.closePath(); c.fillStyle = '#1a1614'; c.fill(); txt(c, 'TODAY', w / 2, 102, 118, '#1a1614'); }),
  crush: label(0.62, 0.24, 700, (c, w, h) => { rr(c, 8, 8, w - 16, 200, 60, '#8a4ad8'); c.lineWidth = 12; c.strokeStyle = '#fff'; c.stroke(); txt(c, 'YEARS AGO', w / 2, 114, 100, '#fff'); }),
};
// the phone: a made-up question app
const Q = 'I accidentally spent my anniversary with ANOTHER WOMAN. What do I do??', phv = cv2(620, 1240), phone = new THREE.Group(); scene.add(phone); phone.visible = false; add(rbox(0.17, 0.335, 0.014, 0.007), mat(0x1c1d24, 0.3, 0.5), 0, 0, 0, phone); add(new THREE.PlaneGeometry(0.158, 0.316), new THREE.MeshBasicMaterial({ map: phv.t, color: new THREE.Color(0.86, 0.86, 0.88), fog: false }), 0, 0, 0.0075, phone, false);
{ const skin = mat(0xf8f5ef, 0.8), ink = mat(0x141110, 0.9); add(new THREE.SphereGeometry(0.052, 24, 18), skin, 0.05, -0.175, -0.035, phone); add(new THREE.CapsuleGeometry(0.0085, 0.4, 6, 12), ink, 0.135, -0.38, -0.05, phone).rotation.z = 0.36; add(new THREE.CapsuleGeometry(0.017, 0.055, 8, 14), skin, 0.08, -0.13, 0.012, phone).rotation.z = 0.5; for (let i = 0; i < 3; i++) add(new THREE.CapsuleGeometry(0.014, 0.03, 8, 12), skin, -0.088, -0.05 - i * 0.034, 0.002, phone).rotation.z = Math.PI / 2; }
function wrap(c, s, x, y, mw, lh) { let ln = ''; for (const w of s.split(' ')) { const q = ln ? ln + ' ' + w : w; if (c.measureText(q).width > mw && ln) { c.fillText(ln, x, y); y += lh; ln = w; } else ln = q; } c.fillText(ln, x, y); return y; }
function drawPhone(n, votes, reps) { const k = [n, votes, reps.map((r) => Math.round(r * 30))].join(); if (k === phv.k) return; phv.k = k; const c = phv.c; c.fillStyle = '#eef0f6'; c.fillRect(0, 0, 620, 1240); txt(c, '00:47', 86, 42, 30, '#20222a', 800); rr(c, 236, 24, 148, 36, 18, '#111'); rr(c, 0, 84, 620, 118, 0, '#5a3ad8'); txt(c, 'ASK STRANGERS', 310, 145, 58, '#fff');
  rr(c, 24, 226, 572, 470, 34, '#fff'); c.fillStyle = '#5a86b8'; c.beginPath(); c.arc(78, 284, 28, 0, 7); c.fill(); txt(c, 'panicking_husband', 122, 284, 34, '#7a8090', 800, 'left'); c.font = '900 52px Montserrat'; c.fillStyle = '#1c1e26'; c.textAlign = 'left'; wrap(c, Q.slice(0, n), 52, 358, 530, 63);
  rr(c, 24, 716, 280, 82, 41, '#ffe2d4'); c.fillStyle = '#e8502a'; c.beginPath(); c.moveTo(72, 730); c.lineTo(100, 762); c.lineTo(84, 762); c.lineTo(84, 784); c.lineTo(60, 784); c.lineTo(60, 762); c.lineTo(44, 762); c.fill(); txt(c, votes > 999 ? (votes / 1000).toFixed(1) + 'k' : String(votes), 196, 758, 50, '#e8502a'); rr(c, 324, 716, 272, 82, 41, '#e0e4f0'); txt(c, 'REPLIES', 460, 758, 44, '#4a5268');
  [['Dude.', '#fff'], ['Flowers. NOW.', '#fff'], ['Tell her the truth!', '#dff4e2']].forEach(([s, col], i) => { const r = reps[i]; if (r <= 0) return; const z = backOut(r); c.save(); c.translate(310, 880 + i * 124); c.scale(z, z); rr(c, -286, -52, 572, 106, 30, col); c.fillStyle = ['#e8902e', '#d8508a', '#3f9a5a'][i]; c.beginPath(); c.arc(-234, 0, 30, 0, 7); c.fill(); txt(c, s, -184, 4, 41, '#22242c', 800, 'left'); c.restore(); }); phv.t.needsUpdate = true; }
drawPhone(0, 0, [0, 0, 0]);
// hearts that float up
const hTex = canvasTex(128, 128, (c) => { heartP(c, 64, 62, 44, '#ff4a6a', '#fff', 8); });
const hearts = Array.from({ length: 14 }, () => { const m = add(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshBasicMaterial({ map: hTex, alphaTest: 0.4, color: new THREE.Color(1.05, 0.95, 0.95) }), 0, 0, 0, scene, false); m.visible = false; return m; });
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
const disL = [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 6, 1.4); scene.add(l); return l; });      // two practical lights per set (`pl`)
// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95, HS = 1.08, ZS = -2.2;      // head height and line for people standing / sitting at table 7
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const T = (id, x, ps) => [id, x, ZS, ps, -0.1];         // seated at the table
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const popIn = (t, a, step) => { const k = ((t - a) % step) / 0.2; return t < a ? 1 : 0.86 + 0.14 * backOut(clamp(k)); };
const YR = [28.12, 0.44];      // the anniversaries flip every 0.44 s
const diners = [P('g1', -1.95, { expr: 'laugh', gaze: 1, arms: 'glass', prop: 'wine', bob: true }, -2.55, -0.1), P('g2', 1.95, { expr: 'grin', gaze: -1, arms: 'eat', prop: 'fork' }, -2.55, -0.1)];
const cook = P('chef', 2.55, { expr: 'grin', gaze: -1, arms: 'mug', prop: 'spatula' }, -3.3);
const tbl = (a, b, look, fov = 44, lookB) => ({ ...mv(a, b, look, fov, [0, 1.05, ZS], 0.006, lookB), two: true });

const SHOTS = [
  // ================= HOOK
  // "A husband accidentally spent"
  S(0.0, 'rest', null, tbl([-0.2, 1.3, 0.6], [0.05, 1.22, 0.2], [0, 1.16, ZS]), [T('hub', -0.4, (tl, t) => ({ expr: 'grin', gaze: 1, arms: 'cheersR', bob: true })), T('friend', 0.4, { expr: 'laugh', gaze: -1, arms: 'cheersL', bob: true }), ...diners], { stars: [0, 1.14, ZS + 0.05, 0.25] }),
  // "his wedding anniversary"  - the wall calendar at home
  S(1.42, 'home', 'push', mv([0.6, 1.62, -1.72], [0.74, 1.58, -2.0], [0.72, 1.53, WC.z], 45, [WC.x, WC.y, WC.z], 0.003), [], { ring: [1.6, 2.05] }),
  // "with another woman,"
  S(2.24, 'rest', 'pull', on(0.4, ZS, HS + 0.17, 2.0, 1.7, 0.1, 40), [T('friend', 0.4, (tl, t) => ({ expr: 'laugh', gaze: -0.5, arms: 'wave' })), T('hub', -0.4, { expr: 'grin', gaze: 1, arms: 'hold' })], { tag: ['notwife', 0.4, 1.6, ZS + 0.08, 2.5] }),
  // "and he didn't even realize it"
  S(3.38, 'rest', 'whip -1', on(-0.4, ZS, HS + 0.02, 1.75, 1.35, 0.1, 38), [T('hub', -0.4, { expr: 'chew', gaze: 0, arms: 'eat', prop: 'fork', bob: true }), T('friend', 0.4, { expr: 'laugh', gaze: -1, arms: 'cover' })], { steam: [-0.42, 0.72, -1.6] }),
  // "until afterward."
  S(4.6, 'home', 'zoom', on(0.0, Z0, HA, 1.75, 1.3, 0.04, 36), [P('hub', 0.0, (tl, t) => ({ expr: 'shock', gaze: 0, arms: 'cheeks', sweat: true }))], { mood: 'night', hour: 12.6 }),
  // "Here's how it happened."  - down from the neon to the street
  S(5.5, 'street', 'pull', mv([0.1, 1.9, 0.5], [-0.06, 1.7, 0.95], [0, 2.75, -3.2], 50, [0, 2.4, -3.2], 0.004, [0, 1.75, -3.0]), []),
  // ================= BUILD
  // "He had recently met up with"
  S(6.38, 'street', 'push', mv([-0.25, 1.36, 1.75], [0.0, 1.28, 1.3], [0, 1.26, Z0], 47, [0, 1.1, Z0]), [P('hub', (tl) => -1.2 + 0.78 * smooth(clamp(tl / 0.85)), (tl) => ({ expr: 'grin', gaze: 1, arms: 'wave', walk: tl < 0.85 })), P('friend', (tl) => 1.2 - 0.78 * smooth(clamp(tl / 0.85)), (tl) => ({ expr: 'laugh', gaze: -1, arms: 'waveL', walk: tl < 0.85, bob: true }))]),
  // "an old female friend"
  S(7.44, 'street', 'push', on(0.42, Z0, HA, 1.95, 1.5, 0.1, 37), [P('friend', 0.42, { expr: 'laugh', gaze: -0.7, arms: 'up', bob: true }), P('hub', -0.42, { expr: 'grin', gaze: 1, arms: 'shrug' })], { stars: [0.42, 1.2, -1.9, 7.55] }),
  // "he hadn't seen in years."
  S(8.44, 'street', 'pull', mv([0.2, 1.34, 0.9], [-0.05, 1.24, 0.45], [0, 1.16, Z0], 44, [0, 1.1, Z0]), [P('hub', -0.27, { expr: 'laugh', gaze: 1, arms: 'hug', bob: true }), P('friend', 0.27, { expr: 'laugh', gaze: -1, arms: 'hugL', bob: true }, Z0 - 0.04)]),
  // "They were both hungry,"
  S(9.82, 'street', 'push', mv([-0.14, 1.34, 0.6], [0.06, 1.3, 0.3], [0, 1.3, Z0], 46, [0, 1.1, Z0]), [P('hub', -0.4, { expr: 'sad', gaze: 1, gazeY: -0.8, arms: 'belly', bob: true }), P('friend', 0.4, { expr: 'sad', gaze: -1, gazeY: -0.8, arms: 'belly', bob: true })], { tag: ['steakQ', 0, 1.8, Z0 + 0.05, 10.12], shakeS: 0.25 }),
  // "so he suggested a steakhouse"
  S(10.72, 'street', 'pull', mv([-0.5, 1.2, 1.4], [-0.12, 1.1, 1.9], [-0.2, 1.22, Z0], 48, [-0.2, 1.2, Z0], 0.005, [0, 1.5, -2.6]), [P('hub', -0.42, { expr: 'grin', gaze: 0.6, talk: true, arms: 'pointUp' }), P('friend', 0.4, (tl, t) => ({ expr: t > 11.6 ? 'laugh' : 'neutral', gaze: -0.4, gazeY: -1, arms: t > 11.6 ? 'clap' : 'down' }))]),
  // "he knew nearby."
  S(12.08, 'street', 'push', mv([0.16, 1.72, 0.3], [-0.04, 2.0, -0.35], [0, 2.66, -3.2], 48, [0, 2.9, -3.2], 0.004), []),
  // "They ordered food,"  - two steaks land
  S(12.92, 'rest', 'push', tbl([0.18, 1.62, 0.35], [-0.04, 1.5, 0.1], [0, 0.98, -1.9], 47), [T('hub', -0.4, (tl, t) => ({ expr: t > 13.15 ? 'shock' : 'grin', gaze: 0.3, gazeY: 1, arms: 'up' })), T('friend', 0.4, (tl, t) => ({ expr: t > 13.3 ? 'love' : 'grin', gaze: -0.3, gazeY: 1, arms: 'cheeks' })), ...diners], { drop: [13.0, 13.2], steam: [0, 0.78, -1.5] }),
  // "talked for hours,"  - the clock races
  S(13.8, 'rest', 'pull', tbl([-0.2, 1.42, 0.95], [0.1, 1.36, 0.65], [0.02, 1.3, ZS], 46), [T('hub', -0.4, { expr: 'grin', gaze: 1, talk: true, arms: 'give' }), T('friend', 0.4, { expr: 'grin', gaze: -1, talk: true, arms: 'shrug' }), ...diners], { hour: (t) => 19.2 + 3.4 * easeInOut(seg(t, 13.85, 14.75)) }),
  // "and had such a great time"
  S(14.82, 'rest', 'push', tbl([0.16, 1.26, 0.5], [-0.05, 1.2, 0.1], [0, 1.1, ZS], 41), [T('hub', -0.4, { expr: 'lol', gaze: 1, arms: 'belly', bob: true }), T('friend', 0.4, { expr: 'lol', gaze: -1, arms: 'cover', bob: true }), ...diners], { hour: 22.6 }),
  // "that they didn't get home"
  S(15.98, 'street', 'pull', mv([0.24, 1.4, 1.2], [0.06, 1.34, 1.75], [0.05, 1.28, Z0], 48, [0, 1.1, Z0]), [P('hub', (tl) => -0.42 - 0.16 * tl, (tl) => ({ expr: 'grin', gaze: 1, arms: 'wave' })), P('friend', (tl) => 0.42 + 0.3 * tl, (tl) => ({ expr: 'laugh', gaze: -1, arms: 'waveL', walk: true }))]),
  // "until after midnight."  - tiptoe
  S(16.9, 'home', 'push', mv([0.35, 1.5, 1.05], [0.0, 1.46, 0.6], [-0.1, 1.38, -2.4], 47, [0, 1.2, Z0]), [P('hub', (tl) => 0.5 - 0.42 * tl, (tl) => ({ expr: 'awkward', gaze: -1, arms: 'zip', walk: true }))], { mood: 'night', hour: 12.42 }),
  // "Nothing unusual, right?"
  S(17.96, 'home', 'push', on(0.1, Z0, HA + 0.02, 1.85, 1.3, 0.06, 37), [P('hub', 0.1, (tl, t) => ({ expr: t < 18.66 ? 'smug' : 'awkward', gaze: 0, arms: 'shrug', sweat: t > 18.8 }))], { mood: 'night', hour: 12.45 }),
  // "Except, this restaurant had"  - past them, to the photo on the wall
  S(19.24, 'rest', 'pull', mv([0.12, 1.32, 0.75], [-0.22, 1.72, -1.45], [0, 1.2, ZS], 45, [PH.x, PH.y, PH.z], 0.004, [PH.x, PH.y - 0.06, PH.z]), [T('hub', -0.42, (tl) => ({ expr: 'grin', gaze: 1, arms: 'hold' })), T('friend', 0.42, { expr: 'laugh', gaze: -1, arms: 'hold' })], { hour: 20.4 }),
  // "a special meaning."
  S(20.66, 'rest', 'push', mv([-0.22, 1.82, -1.62], [-0.32, 1.8, -1.86], [PH.x, PH.y - 0.11, PH.z], 45, [PH.x, PH.y, PH.z], 0.003), [], { hour: 20.4 }),
  // "A few years earlier,"  - out of the photo, into the same table
  S(21.54, 'rest', 'pull', tbl([-0.02, 1.26, 0.0], [0.08, 1.3, 0.45], [0, 1.18, ZS]), [T('hub1', -0.4, { expr: 'grin', gaze: 1, arms: 'hold' }), T('wife1', 0.4, { expr: 'laugh', gaze: -1, arms: 'hold', bob: true }), ...diners], { then: 1 }),
  // "he and his wife had accidentally"  - caught in the rain
  S(22.6, 'street', 'pull', mv([-0.75, 1.4, 1.2], [-0.05, 1.32, 1.05], [-0.7, 1.24, Z0], 47, [-0.4, 1.1, Z0], 0.005, [0.0, 1.24, Z0]), [P('hub1', (tl) => -1.05 + 0.78 * smooth(clamp(tl / 1.2)), { expr: 'scream', gaze: 1, arms: 'mug', walk: true, bob: true }), P('wife1', (tl) => -0.5 + 0.78 * smooth(clamp(tl / 1.2)), { expr: 'laugh', gaze: 1, arms: 'cover', walk: true, bob: true }, Z0 - 0.03)], { rain: true, brolly: (tl) => [-0.77 + 0.78 * smooth(clamp(tl / 1.2)), 1.62, Z0 - 0.12] }),
  // "discovered the same steakhouse"  - they look up
  S(23.84, 'street', 'push', mv([0.3, 1.1, 1.0], [0.06, 1.0, 1.7], [0, 1.2, Z0], 49, [0, 1.3, -2.2], 0.005, [0, 1.55, -2.9]), [P('hub1', -0.32, (tl) => ({ expr: 'shock', gaze: 0.4, gazeY: -1.4, arms: 'down' })), P('wife1', 0.32, (tl, t) => ({ expr: t > 24.5 ? 'love' : 'shock', gaze: -0.4, gazeY: -1.4, arms: 'cheeks' }))], { rain: true }),
  // "on their first wedding anniversary."
  S(25.34, 'rest', 'push', tbl([-0.2, 1.42, 0.65], [0.04, 1.32, 0.2], [0, 1.2, ZS], 45), [T('hub1', -0.4, (tl, t) => ({ expr: 'laugh', gaze: 0.6, arms: 'clap', bob: true })), T('wife1', 0.4, { expr: 'love', gaze: -0.6, arms: 'clap', bob: true }), ...diners], { then: 1, cake: true, conf: 25.5 }),
  // "They loved it so much"
  S(26.68, 'rest', 'push', on(0.4, ZS, HS + 0.04, 1.8, 1.4, 0.1, 38), [T('wife1', 0.4, { expr: 'chew', gaze: 0, arms: 'eat', prop: 'fork', bob: true }), T('hub1', -0.4, { expr: 'love', gaze: 1, arms: 'heart' })], { then: 1, hearts: [0.4, 1.3, ZS + 0.05, 26.7], steam: [0.42, 0.75, -1.5] }),
  // "that they'd returned every year to celebrate."  - four anniversaries, one table
  S(28.04, 'rest', 'pull', tbl([0.2, 1.36, 0.75], [-0.05, 1.28, 0.3], [0, 1.22, ZS], 45), [1, 2, 3, 4].flatMap((n) => { const st = (t, o) => ({ hide: flip(t, YR[0], YR[1], 4) !== n - 1, pop: popIn(t, YR[0], YR[1]), ...o }); return [
      T('hub' + n, -0.4, (tl, t) => st(t, { expr: ['grin', 'laugh', 'grin', 'laugh'][n - 1], gaze: 1, arms: ['up', 'cheersR', 'heart', 'cheersR'][n - 1], prop: null })),
      T('wife' + n, 0.4, (tl, t) => st(t, { expr: ['laugh', 'laugh', 'love', 'laugh'][n - 1], gaze: -1, arms: ['up', 'cheersL', 'cheeks', 'cheersL'][n - 1], prop: null }))]; }), { then: (t) => 1 + flip(t, YR[0], YR[1], 4), conf: 28.15 }),
  // ================= EXPLANATION: the two months
  // "But this husband had one"
  S(29.92, 'rest', 'push', on(-0.4, ZS, HS + 0.02, 1.9, 1.42, 0.08, 38), [T('hub4', -0.4, { expr: 'smug', gaze: 0, arms: 'hips' }), T('wife4', 0.4, { expr: 'laugh', gaze: -1, arms: 'hold' })], { then: 4 }),
  // "serious problem."  - into his head
  S(31.06, 'brain', 'zoom', mv([-0.95, 1.42, 1.0], [-1.22, 1.36, 0.6], [-1.25, 1.2, -2.3], 47, [-1.2, 1.1, -2.2]), [P('hub', -0.86, { expr: 'confused', gaze: -1, arms: 'shrug' }, -2.0)], {}),
  // "He was terrible at"  - the drawer called DATES
  S(32.18, 'brain', 'push', mv([-1.55, 1.3, -0.5], [-1.72, 1.05, -0.75], [-1.75, 1.05, -2.6], 46, [CAB.x, 0.9, -2.5], 0.004, [-1.75, 0.38, -2.6]), [], { drawer: 32.75 }),
  // "remembering dates."
  S(33.12, 'brain', 'push', mv([-1.6, 1.72, -1.3], [-1.76, 1.66, -1.42], [-1.72, 0.16, -2.32], 48, [CAB.x, 0.4, -2.3], 0.004, [-1.7, 0.2, -2.35]), [], { drawer: 32.75, moth: 33.3 }),
  // "His first date and wedding had happened"
  S(34.2, 'brain', 'whip 1', mv([-0.16, 1.7, 0.45], [0.06, 1.66, 0.2], [0, 1.6, -2.5], 47, [0, 1.7, -2.5], 0.004), [], { cal: { m: 34.98, f: 34.36 } }),
  // "on the same day of the month,"  - along both 14s
  S(35.96, 'brain', 'push', mv([-0.33, 1.7, -0.78], [0.33, 1.68, -0.78], [-0.33, 1.6, -2.5], 47, [0, 1.72, -2.5], 0.003, [0.33, 1.6, -2.5]), [], { cal: { m: 0, f: 0, ring: [36.0, 36.46] } }),
  // "just two months apart,"
  S(37.1, 'brain', 'pull', mv([0.14, 1.64, 0.1], [-0.05, 1.62, 0.5], [0, 1.55, -2.5], 47, [0, 1.6, -2.5], 0.004), [], { cal: { m: 0, f: 0, ring: [0, 0], span: 37.16 } }),
  // "and somehow, he'd"
  S(38.1, 'brain', 'pull', mv([-0.2, 1.5, 1.15], [0.0, 1.46, 0.95], [0, 1.27, Z0], 47, [0, 1.25, Z0]), [P('hub', 0, (tl, t) => ({ expr: 'confused', gaze: Math.sin(t * 6), gazeY: -1, arms: 'eat' }), -1.85)], { cal: { m: 0, f: 0, ring: [0, 0] } }),
  // "confused the months."  - the labels trade places
  S(39.08, 'brain', 'pull', mv([0.12, 1.62, 0.6], [-0.03, 1.6, 0.35], [0, 1.58, -2.4], 47, [0, 1.6, -2.4]), [P('hub', 0, (tl, t) => ({ expr: t > 39.7 ? 'grin' : 'confused', gaze: 0, gazeY: -1, arms: t > 39.7 ? 'guns' : 'eat' }), -1.95, -0.3)], { cal: { m: 0, f: 0, ring: [0, 0], swap: 39.16 } }),
  // "So, while he thought his anniversary"
  S(40.24, 'home', 'push', mv([-0.26, 1.5, 0.75], [0.02, 1.46, 0.45], [0.0, 1.42, Z0], 46, [-0.08, 1.2, Z0]), [P('hubH', -0.16, { expr: 'smug', gaze: 0.4, gazeY: -0.6, arms: 'mug', prop: 'mug' })], { tag: ['nextmonth', -0.04, 1.86, Z0 + 0.05, 40.85], hour: 10.2 }),
  // "was still a month away,"  - the calendar behind him disagrees
  S(41.72, 'home', 'whip 1', mv([0.84, 1.6, -1.72], [0.75, 1.58, -1.95], [0.72, 1.53, WC.z], 45, [WC.x, WC.y, WC.z], 0.003), [], { tag: ['today', 0.856, 1.81, WC.z + 0.05, 42.05], hour: 10.2, today: true }),
  // "he had actually taken another woman"
  S(42.92, 'rest', 'pull', tbl([-0.16, 1.28, 0.3], [0.06, 1.32, 0.75], [0, 1.18, ZS]), [T('hub', -0.4, { expr: 'grin', gaze: 1, arms: 'cheersR', bob: true }), T('friend', 0.4, { expr: 'laugh', gaze: -1, arms: 'cheersL', bob: true }), ...diners], { hour: 20.4 }),
  // "to the exact restaurant"  - the waiter remembers
  S(44.54, 'rest', 'whip 1', on(1.66, -2.12, HA, 1.95, 1.5, 0.08, 39), [P('waiter', 1.66, (tl, t) => ({ expr: 'shock', gaze: -1.6, arms: 'tray', prop: 'tray' }), -2.12), cook], { shakeS: 0.2 }),
  // "where he and his wife"
  S(45.7, 'rest', 'whip -1', tbl([-0.1, 1.28, 0.5], [0.05, 1.24, 0.2], [0, 1.18, ZS]), [T('hub4', -0.4, { expr: 'grin', gaze: 1, arms: 'cheersR', bob: true }), T('wife4', 0.4, { expr: 'laugh', gaze: -1, arms: 'cheersL', bob: true }), ...diners], { then: 4 }),
  // "celebrated their marriage."
  S(46.6, 'rest', 'push', tbl([0.12, 1.22, 0.2], [-0.03, 1.18, -0.1], [0, 1.12, ZS], 40), [T('hub4', -0.34, { expr: 'love', gaze: 1, arms: 'hug' }), T('wife4', 0.34, { expr: 'love', gaze: -1, arms: 'heart', bob: true })], { then: 4, hearts: [0, 1.35, ZS + 0.05, 46.6] }),
  // "And to make things even more awkward,"
  S(47.84, 'rest', 'pull', tbl([0.2, 1.34, 0.5], [-0.1, 1.24, 0.1], [0, 1.16, ZS], 43), [T('hub', -0.4, (tl, t) => ({ expr: t > 48.6 ? 'awkward' : 'neutral', gaze: t > 48.6 ? 0 : 1, arms: 'belly', sweat: t > 48.7 })), T('friend', 0.4, (tl, t) => ({ expr: 'grin', gaze: -1, arms: 'cheeks' })), ...diners], { hour: 21.5 }),
  // "this friend was someone he'd once"
  S(49.42, 'camp', 'pull', on(0.42, Z0, HA + 0.12, 1.9, 2.15, 0.1, 40), [P('friendY', 0.42, { expr: 'laugh', gaze: 0.4, arms: 'waveL', bob: true })], { tag: ['crush', 0.42, 1.62, Z0 + 0.06, 49.55] }),
  // "had romantic feelings for."
  S(50.7, 'camp', 'whip -1', on(-0.5, Z0, HA + 0.02, 1.95, 1.4, 0.1, 37), [P('hubY', -0.5, (tl, t) => ({ expr: 'love', gaze: 1, arms: 'mug', prop: 'bouquet', bob: true }))], { hearts: [-0.5, 1.4, Z0 + 0.05, 50.75] }),
  // "When his wife eventually mentioned"
  S(52.2, 'home', 'pull', mv([-0.2, 1.5, 0.55], [0.12, 1.42, 0.2], [0, 1.32, Z0], 46, [0, 1.1, Z0]), [P('hubH', -0.36, (tl, t) => ({ expr: t > 53.3 ? 'full0' : 'neutral', gaze: 1, arms: 'mug', prop: 'mug' })), P('wifeH', 0.36, { expr: 'neutral', gaze: -1, talk: true, arms: 'pointUp' })], { hour: 9.1, ring: [0, 0] }),
  // "that they'd missed their anniversary,"
  S(53.74, 'home', 'push', mv([0.56, 1.62, -1.7], [0.74, 1.58, -2.0], [0.72, 1.53, WC.z], 45, [WC.x, WC.y, WC.z], 0.003), [], { ring: [0, 0], cross: 54.04, hour: 9.1 }),
  // "he realized what he'd done."
  S(54.98, 'home', 'zoom', on(-0.1, Z0, HA + 0.02, 1.7, 1.05, 0.02, 37), [P('hubH', -0.1, (tl, t) => ({ expr: 'shock', gaze: 0, arms: t > 55.95 ? 'cheeks' : 'down', sweat: true }))], { hour: 9.1 }),
  // "He panicked"
  S(56.54, 'home', 'pull', on(-0.1, Z0, HA + 0.06, 1.7, 2.05, 0.06, 39), [P('hubH', -0.1, { expr: 'scream', gaze: 0, arms: 'up', sweat: true })], { shakeS: 1.1, steam: [-0.1, 1.42, Z0 - 0.02], hour: 9.1 }),
  // "and asked Reddit what he should do,"
  S(57.3, 'home', 'push', mv([0.04, 1.23, -0.03], [0.09, 1.2, -0.17], [0.1, 1.13, -0.8], 41, [0.1, 1.2, -0.8], 0.005), [], { mood: 'night', phone: [0.1, 1.2, -0.8, 57.2, 57.85], hour: 12.8 }),
  // "but the best part came"
  S(58.56, 'home', 'pull', mv([-0.12, 1.4, 1.5], [0.04, 1.32, 1.15], [0.05, 1.18, Z0], 46, [0, 1.1, Z0]), [P('hubH', -0.42, { expr: 'awkward', gaze: 1, arms: 'belly', prop: 'pillow', sweat: true }), P('wifeH', (tl) => 1.15 - 0.7 * smooth(clamp(tl / 0.85)), (tl) => ({ expr: 'neutral', gaze: -0.4, gazeY: 1, arms: 'read', prop: 'phone', walk: tl < 0.85 }))], { hour: 18.3 }),
  // "when his wife found out."
  S(59.64, 'home', 'push', on(0.42, Z0, HA + 0.02, 1.8, 1.2, 0.06, 36), [P('wifeH', 0.42, (tl, t) => ({ expr: t > 60.35 ? 'angry' : 'full0', gaze: 0, gazeY: t > 60.4 ? 0 : 1, arms: 'read', prop: 'phone' }))], { hour: 18.3 }),
  // "She wasn't"  - he braces
  S(60.8, 'home', 'whip -1', on(-0.42, Z0, HA, 1.75, 1.5, 0.05, 37), [P('hubH', -0.42, (tl) => ({ expr: 'scream', gaze: 1, arms: 'shield', prop: 'pillow', sweat: true }))], { shakeS: 0.5, hour: 18.3 }),
  // "angry at all."
  S(61.36, 'home', 'whip 1', on(0.42, Z0, HA + 0.02, 1.8, 1.4, 0.06, 37), [P('wifeH', 0.42, { expr: 'lol', gaze: 0, arms: 'belly', bob: true })], { hour: 18.3 }),
  // "She thought the whole situation"
  S(62.2, 'home', 'pull', mv([0.2, 1.36, 0.5], [0.0, 1.28, 0.25], [0, 1.18, Z0], 44, [0, 1.1, Z0]), [P('hubH', -0.38, (tl, t) => ({ expr: t < 62.9 ? 'full0' : 'awkward', gaze: 1, arms: t < 62.9 ? 'down' : 'shrug' })), P('wifeH', 0.38, { expr: 'lol', gaze: -1, arms: 'pointL', bob: true })], { hour: 18.3 }),
  // "was funny"
  S(63.14, 'home', 'push', on(0.38, Z0, HA + 0.03, 1.55, 1.25, 0.05, 36), [P('wifeH', 0.38, { expr: 'lol', gaze: 0, arms: 'cheeks', bob: true })], { hour: 18.3 }),
  // "and said she trusted him"
  S(63.8, 'home', 'pull', mv([-0.14, 1.32, 0.35], [0.05, 1.26, 0.1], [0, 1.2, Z0], 42, [0, 1.1, Z0]), [P('hubH', -0.27, { expr: 'laugh', gaze: 1, arms: 'hug' }), P('wifeH', 0.27, { expr: 'laugh', gaze: -1, arms: 'hugL', bob: true }, Z0 - 0.03)], { hearts: [0, 1.42, Z0 + 0.05, 63.85], hour: 18.3 }),
  // "completely."  - table 7, the right woman, and round again
  S(64.92, 'rest', 'pull', tbl([0.12, 1.26, 0.2], [-0.12, 1.32, 0.62], [0, 1.18, ZS]), [T('hub2', -0.4, { expr: 'laugh', gaze: 1, arms: 'cheersR', bob: true }), T('wife3', 0.4, { expr: 'laugh', gaze: -1, arms: 'cheersL', bob: true }), ...diners], { then: 5, conf: 65.0, stars: [0, 1.14, ZS + 0.05, 65.2] }),
];
export const total = 66.4;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number' && !diners.includes(c)); if (s.cam.on || s.cam.lookB || front.length < 2 || s.cast.filter((c) => !diners.includes(c)).length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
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
const hot = { steaks: steaks.map((m) => m.position.y) };
function dress(s, t) {
  const tl = t - s.t0, night = s.mood === 'night'; for (const k in SETS) SETS[k].g.visible = k === s.set;
  const show = (m, x, y, z, k) => { m.visible = k > 0.001; if (m.visible) { m.position.set(x, y, z); m.scale.setScalar(Math.max(0.001, k)); } };
  if (s.set === 'rest') {
    const n = R(s.then, t, t) ?? 0; photo.visible = clkR.o.visible = !n; thenG.visible = n > 0; bunting.forEach((m, i) => { m.visible = n === i + 1; if (m.visible) { const q = s.at === 28.04 ? popIn(t, YR[0], YR[1]) : 1; m.scale.setScalar(q); m.rotation.z = 0.012 * Math.sin(t * 3); } });
    clkR.set(R(s.hour, t, t) ?? 20.4); cake.visible = !!s.cake; steaks.forEach((m, i) => { m.visible = !s.cake; const a = s.drop && s.drop[i], q = a ? seg(t, a, a + 0.16) : 1; m.position.y = hot.steaks[i] + (a ? 0.7 * (1 - q * q) + 0.05 * Math.abs(Math.sin(Math.max(0, t - a - 0.16) * 18)) * Math.exp(-Math.max(0, t - a - 0.16) * 9) : 0); });
    const held = s.cast.some((c) => { const p = R(c[3], tl, t); return p && !p.hide && p.arms === 'cheersR'; }), ck = held ? 0.045 * Math.exp(-((tl - 0.3) ** 2) * 60) + 0.012 * Math.sin(t * 5) : 0; wines.forEach((m, i) => { const sd = i ? 1 : -1; if (held) { m.position.set(sd * (0.085 - ck), TB.y + 0.1 + 0.02 * Math.sin(t * 6) * 0.4, ZS + 0.06); m.rotation.z = sd * (0.12 + ck * 2); } else { m.position.set(sd * 0.165, TB.y, -1.73); m.rotation.z = 0; } });
    flames.forEach((m, i) => { m.scale.set(1, 0.8 + 0.35 * Math.sin(t * 11 + i * 2.1) + 0.2 * Math.sin(t * 17 + i), 1); m.position.y = 1.0 + 0.13 * m.scale.y; });
  }
  if (s.set === 'street') { rain.visible = !!s.rain; if (s.rain) { for (let i = 0; i < RAIN; i++) { const y = 3.6 - ((t * (5.5 + 1.5 * hash(i * 5)) + hash(i) * 3.8) % 3.8); rM.makeRotationZ(0.1); rM.setPosition(-2.4 + 4.8 * hash(i * 3) - y * 0.1, y, -3.0 + 3.0 * hash(i * 7)); rain.setMatrixAt(i, rM); } rain.instanceMatrix.needsUpdate = true; }
    brolly.visible = !!s.brolly; if (s.brolly) { const [x, y, z] = s.brolly(tl); brolly.position.set(x, y + 0.02 * Math.sin(t * 11), z); brolly.rotation.set(0.12, t * 0.3, -0.1 + 0.04 * Math.sin(t * 9)); } }
  if (s.set === 'home') { winM.material.map = night ? winNight : winDay; clkH.set(s.hour ?? 10); const r = s.ring; drawWcal(r ? (r[1] ? easeInOut(seg(t, r[0], r[1])) : 1) : 0, s.cross ? seg(t, s.cross, s.cross + 0.22) : 0); }
  if (s.set === 'brain') {
    const k = s.drawer ? easeOut(seg(t, s.drawer, s.drawer + 0.4)) : 0; drawers.forEach((d, i) => { d.position.z = CAB.z + 0.3 + (i === 3 ? 0.42 * k : 0); }); web.visible = k > 0.3; web.position.set(CAB.x, 0.42, CAB.z + 0.36 + 0.2 * k); web.rotation.x = -1.1;
    moth.visible = !!s.moth && t > s.moth; if (moth.visible) { const q = t - s.moth; moth.position.set(CAB.x + 0.26 * Math.sin(q * 5.2) * Math.min(1, q * 2), 0.4 + 0.42 * easeOut(clamp(q / 1.1)), CAB.z + 0.6 + 0.1 * q); moth.rotation.set(-0.5, 0, 0.5 * Math.sin(q * 7)); wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * 1.1 * Math.sin(t * 38); }); }
    const c = s.cal; CALS.forEach(({ g, draw }, i) => { g.visible = !!c || s.at === 31.06; if (!g.visible) return; const a = c ? [c.m, c.f][i] : 0, q = a ? pop(t, a, 0.26) : 1; g.scale.setScalar(Math.max(0.001, q)); g.rotation.z = 0.02 * Math.sin(t * 2 + i * 2) + (a ? 0.5 * (1 - clamp(q)) : 0); draw(c && c.ring ? (c.ring[i] ? easeInOut(seg(t, c.ring[i], c.ring[i] + 0.42)) : 1) : 0); });
    tags.forEach((m, i) => { const a = c ? [c.m, c.f][i] : -1; if (!c) { m.visible = false; return; } const w = c.swap ? easeInOut(seg(t, c.swap, c.swap + 0.5)) : 0, x0 = i ? 0.33 : -0.33, up = Math.sin(Math.PI * w); show(m, lerp(x0, -x0, w), 2.2 + (i ? 0.2 : -0.24) * up, -2.42 + (i ? 0.02 : 0.1) * up, a ? pop(t, a + 0.12, 0.24) : 1); m.rotation.z = (i ? 1 : -1) * 0.35 * up; });
    const q = c && c.span ? pop(t, c.span, 0.26) : 0; show(arrow2, 0, 1.27, -2.4, q); arrow2.scale.set(Math.max(0.001, q * 1.25), Math.max(0.001, q), 1); show(span2, 0, 1.27, -2.36, c && c.span ? pop(t, c.span + 0.14, 0.26) : 0);
  }
  if (s.set === 'camp') petals.forEach((m, i) => { const y = 2.7 - ((t * (0.45 + 0.3 * hash(i)) + 2.7 * hash(i * 3)) % 2.7); m.position.set(-1.7 + 3.4 * hash(i * 5) + 0.18 * Math.sin(t * 1.5 + i), y, -3.0 + 2.2 * hash(i * 7)); m.rotation.set(t * 2 + i, t * 1.6 + i * 2, 0); });
  for (const k in LAB) LAB[k].visible = false; if (s.tag) { const [k, x, y, z, a] = s.tag, m = LAB[k]; show(m, x, y + 0.012 * Math.sin(t * 3.4), z, pop(t, a, 0.26)); m.rotation.z = 0.03 * Math.sin(t * 2.6) ; }
  phone.visible = !!s.phone; if (s.phone) { const [x, y, z, a, b] = s.phone; phone.position.set(x, y + 0.003 * Math.sin(t * 2.1), z); phone.rotation.set(-0.05, 0.05 * Math.sin(t * 1.4), -0.02); drawPhone(Math.round(Q.length * seg(t, a, b)), Math.round(12400 * easeOut(seg(t, b, b + 0.7))), [0.02, 0.18, 0.34].map((d) => seg(t, b + d, b + d + 0.2))); }
  hearts.forEach((m, i) => { const h = s.hearts, a = h ? h[3] + i * 0.13 : 0, q = h ? (t - a) / 1.15 : -1; m.visible = q > 0 && q < 1; if (!m.visible) return; const sd = i % 2 ? 1 : -1; m.position.set(h[0] + sd * (0.2 + 0.26 * hash(i * 3)) + 0.05 * Math.sin(t * 4 + i), h[1] - 0.12 + 0.55 * q, h[2] + 0.02 * i * 0.2); m.scale.setScalar(Math.max(0.01, (0.6 + 0.6 * hash(i)) * backOut(clamp(q * 4)) * (1 - clamp((q - 0.75) * 4)))); m.rotation.z = 0.25 * Math.sin(t * 3 + i); });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.5 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, w = st[0] === 0 ? 0.45 : 1, r = (0.28 + 0.34 * easeOut(clamp(q / 0.6))) * w; m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, w * Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = !!s.steam && !(s.drop && t < s.drop[0] + 0.16); if (!m.visible) return; const fast = s.steam[1] > 1.2, k = (t * (fast ? 1.3 : 0.7) + i / 12) % 1, sd = i % 2 ? 1 : -1; if (fast) { m.position.set(s.steam[0] + sd * (0.2 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.6 * k); m.material.opacity = 0.8 * (1 - k); } else { m.position.set(s.steam[0] + (s.steam[0] === 0 ? sd * 0.42 : 0) + 0.12 * (hash(i) - 0.5) + 0.04 * Math.sin(t * 3 + i), s.steam[1] + 0.3 * k, s.steam[2]); m.scale.setScalar(0.35 + 0.6 * k); m.scale.multiplyScalar(0.6); m.material.opacity = 0.12 * Math.sin(Math.PI * k); } });
  qMarks.forEach((m) => { m.visible = false; });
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
  const E = SETS[s.set], night = s.mood === 'night', dim = night ? 0.42 : 1, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim; if (night) hemi.color.set(0x8a90ff);
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * (night ? 0.12 : 1); sun.position.set(...E.sun[2]);
  key.color.set(s.then ? 0xffc886 : E.key); if (s.then) hemi.intensity *= 1.3; key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (night ? 0.8 : 1);
  const pl = (night && E.plN) || null; disL.forEach((l, i) => { const p = E.pl && E.pl[i]; l.intensity = p ? (pl ? pl[i] : p[1]) * (i === 0 && s.set === 'rest' ? 1 + 0.12 * Math.sin(t * 13) * Math.sin(t * 7.3) : 1) : 0; if (p) { l.color.set(p[0]); l.position.set(p[2], p[3], p[4]); } });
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
  if (s.cross) { const e = 0.012 * spring(t, s.cross + 0.06, 9, 11); eye.y += e; lookV.y += e; } if (s.drop) for (const d of s.drop) { const e = 0.014 * spring(t, d + 0.16, 9, 11); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set(['husband', 'accidentally', 'anniversary', 'another', 'woman', 'realize', 'afterward', 'happened', 'recently', 'friend', 'years', 'hungry', 'steakhouse', 'nearby', 'food', 'hours', 'great', 'home', 'midnight', 'unusual', 'right', 'except', 'restaurant', 'special', 'meaning', 'earlier', 'wife', 'discovered', 'first', 'loved', 'returned', 'every', 'serious', 'problem', 'terrible', 'dates', 'date', 'wedding', 'same', 'two', 'months', 'confused', 'thought', 'still', 'month', 'actually', 'exact', 'celebrated', 'marriage', 'awkward', 'romantic', 'feelings', 'eventually', 'missed', 'realized', 'done', 'panicked', 'reddit', 'best', 'found', 'angry', 'funny', 'trusted', 'completely']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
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
  grade.material.uniforms.exposure.value = (1 + tr.flash); grade.material.uniforms.sepia.value = mood === 'flash' ? 1 : 0;   // house rule: no fade-in or fade-out
  renderer.setRenderTarget(null); grade.render(renderer);
}
window.renderAt = renderAt; window.total = total; window.__dbg = { camera, scene };
