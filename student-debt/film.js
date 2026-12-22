// "He sold it" - Dad sells his motorcycle to clear a student loan. 2D code-drawn characters in nine small 3D worlds.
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

// ---------- ten small worlds, all built around the origin; one is visible at a time ----------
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

const W0 = 0xffffff, wood = (c, r = 0.6) => mat(c, r), glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
const cyl = (g, m, r1, r2, h, x, y, z, rx = 0, rz = 0, n = 16) => { const o = add(new THREE.CylinderGeometry(r1, r2, h, n), m, x, y, z, g); o.rotation.set(rx, 0, rz); return o; };
const live = (w, h) => { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c: cv.getContext('2d'), t, k: '' }; };
const mug = (id, p) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); return cv; };
function framed(g, w, h, x, y, z, draw, col = 0xc89a4a, ry = 0) { const p = add(rbox(w + 0.08, h + 0.08, 0.04, 0.012), mat(col, 0.45, 0.2), x, y, z, g); add(new THREE.PlaneGeometry(w, h), mat(W0, 0.7, 0, { map: canvasTex(Math.round(w * 640), Math.round(h * 640), draw) }), 0, 0, 0.022, p, false); p.rotation.y = ry; return p; }
const head2 = (cv, bg) => (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); const k = w / 440; c.drawImage(cv, 36, 10, 440, h / k, 0, h * 0.06, w, h); };
function windowDN(g, x, y, z, w, h, fr = 0xfff6e8) {   // a window with a day view and a night view
  const V2 = (night) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ fog: false, map: canvasTex(640, Math.round(640 * h / w), (c, W1, H1) => { const s = c.createLinearGradient(0, 0, 0, H1); (night ? ['#10183a', '#26305e'] : ['#8fcdf0', '#fdeccc']).forEach((k, i) => s.addColorStop(i, k)); c.fillStyle = s; c.fillRect(0, 0, W1, H1); if (night) { for (let i = 0; i < 40; i++) { c.fillStyle = '#fff'; c.fillRect(hash(i) * W1, hash(i * 3) * H1 * 0.5, 3, 3); } c.fillStyle = '#fff4d0'; c.beginPath(); c.arc(W1 * 0.76, H1 * 0.2, 34, 0, 7); c.fill(); }
    for (let i = 0; i < 7; i++) { const bw = W1 / 7, bh = H1 * (0.3 + 0.32 * hash(i * 5 + 2)); c.fillStyle = night ? ['#1a2246', '#222c56'][i % 2] : ['#d8a08a', '#e0c090', '#9ab8c8'][i % 3]; c.fillRect(i * bw, H1 - bh, bw - 4, bh); for (let r = 0; r < 6; r++) for (let q = 0; q < 3; q++) { c.fillStyle = night ? (hash(i * 31 + r * 7 + q) > 0.5 ? '#ffd98a' : '#2c3866') : '#6a7a8a'; const yy = H1 - bh + 20 + r * 52; if (yy < H1 - 20) c.fillRect(i * bw + 14 + q * 26, yy, 14, 24); } } }) })); m.position.set(x, y, z); g.add(m); return m; };
  const d = V2(false), n = V2(true), fm = mat(fr, 0.5); for (const [a, b, px, py] of [[w + 0.16, 0.09, 0, h / 2], [w + 0.24, 0.12, 0, -h / 2], [0.09, h + 0.1, -w / 2, 0], [0.09, h + 0.1, w / 2, 0], [0.045, h, 0, 0], [w, 0.045, 0, 0.1]]) add(rbox(a, b, 0.09, 0.015), fm, x + px, y + py, z + 0.05, g); return { d, n };
}
const lampM = new THREE.MeshStandardMaterial({ color: 0xffe2a8, roughness: 0.7, emissive: 0xffb050, emissiveIntensity: 0.75, side: THREE.DoubleSide });
function lamp(g, x, y, z, s = 1) { cyl(g, mat(0x3a2c22, 0.4), 0.09 * s, 0.11 * s, 0.03, x, y + 0.015, z); cyl(g, mat(0xc89a4a, 0.3, 0.5), 0.014, 0.014, 0.34 * s, x, y + 0.18 * s, z); add(new THREE.CylinderGeometry(0.1 * s, 0.17 * s, 0.2 * s, 28, 1, true), lampM, x, y + 0.42 * s, z, g, false); }
function plant(g, x, z, s = 1) { cyl(g, mat(0xc8704a, 0.8), 0.15 * s, 0.11 * s, 0.26 * s, x, 0.13 * s, z); const l = []; for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 0.05 + 0.2 * hash(i), y = 0.36 + 0.62 * hash(i * 3); l.push([x + Math.cos(a) * r * s, y * s, z + Math.sin(a) * r * s, 0.085 * s, [0x3f8a4a, 0x57a85a, 0x2f7040][i % 3], 1.2, 0.5, 0.9]); } balls(g, l, 1); }

// ---------- 1. the narrator's flat ----------
const aptG = indoor('apt', { wall: (c, w, h) => { c.fillStyle = '#5f9a98'; c.fillRect(0, 0, w, h); grain(c, w, h, 2600, '20,50,50', 0.08); c.fillStyle = '#4a8280'; c.fillRect(0, h * 0.7, w, h); c.fillStyle = '#f2ead8'; c.fillRect(0, h * 0.7 - 8, w, 14); c.fillRect(0, h - 40, w, 40); }, floor: planks([190, 140, 96], '#7a5030'), hemi: [0xfff2e0, 0xa08060, 0.7], sun: [0xffe6c0, 0.5, [3, 4, 5]], key: 0xffe8c8, kI: 0.92 });
const aptW = windowDN(aptG, -1.15, 1.72, -3.38, 1.35, 1.25);
{ const g = aptG, w = wood(0xb07a48), k = mat(0xf2ead8, 0.5);
  add(rbox(2.3, 0.86, 0.6, 0.02), k, 1.75, 0.43, -3.05, g); add(rbox(2.4, 0.05, 0.66, 0.015), wood(0x8a5a34, 0.4), 1.75, 0.89, -3.04, g); for (let i = 0; i < 4; i++) add(rbox(0.12, 0.02, 0.02, 0.008), mat(0x8a8a90, 0.3, 0.6), 0.92 + i * 0.56, 0.7, -2.73, g);
  add(rbox(1.9, 0.06, 0.28, 0.01), w, 1.75, 1.78, -3.24, g); for (let i = 0; i < 9; i++) cyl(g, mat([0xe8c26a, 0xc8503a, 0xf4efe2, 0x4a8a6a][i % 4], 0.4), 0.05, 0.045, 0.12 + 0.08 * hash(i), 0.98 + i * 0.19, 1.88, -3.22); add(rbox(0.36, 0.26, 0.26, 0.04), mat(0xc8ccd4, 0.25, 0.5), 2.45, 1.05, -3.1, g); cyl(g, mat(0x2a2a30, 0.4), 0.07, 0.08, 0.2, 2.0, 1.02, -3.05);
  framed(g, 0.5, 0.62, 0.22, 1.72, -3.37, (c, W1, H1) => { c.fillStyle = '#fff6e0'; c.fillRect(0, 0, W1, H1); c.strokeStyle = '#c8a04a'; c.lineWidth = 10; c.strokeRect(18, 18, W1 - 36, H1 - 36); txt(c, 'DIPLOMA', W1 / 2, 90, 46, '#23366e'); for (let i = 0; i < 4; i++) { c.fillStyle = '#b8b0a4'; c.fillRect(60, 150 + i * 36, W1 - 120, 9); } c.fillStyle = '#c8302a'; c.beginPath(); c.arc(W1 / 2, 330, 28, 0, 7); c.fill(); }, 0x5a3a22);
  // the table of bills
  add(rbox(1.15, 0.05, 0.7, 0.015), w, 1.12, 0.72, -1.85, g); for (const a of [-1, 1]) for (const b of [-1, 1]) add(rbox(0.06, 0.7, 0.06, 0.01), w, 1.12 + a * 0.5, 0.35, -1.85 + b * 0.28, g); for (let i = 0; i < 12; i++) { const m = sign(g, 0.22, 0.3, 160, (c, W1, H1) => { c.fillStyle = ['#fffaf0', '#fff2c8', '#ffe0dc'][i % 3]; c.fillRect(0, 0, W1, H1); c.fillStyle = '#c8302a'; c.fillRect(14, 14, 80, 18); c.fillStyle = '#a8a094'; for (let r = 0; r < 6; r++) c.fillRect(14, 52 + r * 24, 130 - 40 * (r % 2), 8); }, 0.75 + 0.75 * hash(i * 3), 0.748 + i * 0.002, -1.98 + 0.34 * hash(i * 7)); m.rotation.set(-Math.PI / 2, 0, 2 * hash(i) - 1); } lamp(g, 1.55, 0.745, -2.05, 0.9);
  plant(g, -2.35, -2.8, 1.25); add(new THREE.CircleGeometry(1.35, 48), mat(0xe8c890, 0.98), 0, 0.008, -1.7, g).rotation.x = -Math.PI / 2;
  add(rbox(1.5, 0.36, 0.7, 0.1), mat(0xd8824a, 0.9), -2.2, 0.3, -2.05, g).rotation.y = 0.5; add(rbox(1.5, 0.55, 0.22, 0.09), mat(0xc8743e, 0.9), -2.38, 0.66, -2.33, g).rotation.y = 0.5; }

// ---------- 2. the loan company ----------
const officeG = indoor('office', { wall: (c, w, h) => { c.fillStyle = '#dfe6ee'; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#d2dce8' : '#e6ecf2'; c.fillRect(i * 128, 0, 128, h); } c.fillStyle = '#2f5a9a'; c.fillRect(0, h * 0.72, w, 26); }, floor: (c, w, h) => { c.fillStyle = '#6a7a90'; c.fillRect(0, 0, w, h); grain(c, w, h, 9000, '20,30,50', 0.25, 5); }, hemi: [0xf0f6ff, 0x7080a0, 0.7], sun: [0xffffff, 0.4, [2, 4, 5]], key: 0xfff4e4, kI: 0.85, ceil: 0xe8eef4 });
{ const g = officeG; sign(g, 1.75, 0.34, 1300, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 40, '#2f5a9a'); txt(c, 'STUDENT LOAN CO.', w / 2, h / 2 + 4, 116, '#fff'); }, 0, 2.28, -3.36);
  for (const x of [-1.75, 0, 1.75]) { add(rbox(1.4, 0.05, 0.62, 0.015), wood(0xd8c4a0, 0.5), x, 0.72, -2.5, g); add(rbox(1.4, 0.5, 0.04, 0.01), mat(0x4a78b8, 0.9), x, 0.46, -2.2, g); add(rbox(0.05, 1.25, 0.7, 0.01), mat(0x7a94b8, 0.9), x + 0.8, 0.62, -2.5, g); add(rbox(0.4, 0.28, 0.03, 0.01), mat(0x23262e, 0.4), x + 0.42, 0.96, -2.55, g); add(rbox(0.05, 0.1, 0.05, 0.01), mat(0x23262e, 0.4), x + 0.42, 0.78, -2.55, g); cyl(g, mat(0xe8743a, 0.4), 0.04, 0.035, 0.09, x - 0.5, 0.79, -2.4); }
  for (const x of [-1.6, 0, 1.6]) add(rbox(1.1, 0.04, 0.3, 0.01), glow(1.5, 1.55, 1.6), x, 2.87, -1.8, g, false); plant(g, 2.9, -2.9, 1.3); plant(g, -2.9, -2.9, 1.2); }

// ---------- 3. the factory ----------
const facG = indoor('fac', { h: 3.6, rep: 1.5, wall: (c, w, h) => { c.fillStyle = '#7a8288'; c.fillRect(0, 0, w, h); for (let r = 0; r < 12; r++) for (let k = 0; k < 7; k++) { const q = 0.86 + 0.2 * hash(r * 9 + k); c.fillStyle = `rgb(${128 * q | 0},${136 * q | 0},${142 * q | 0})`; c.fillRect(k * 170 - (r % 2) * 85 + 3, r * 64 + 3, 164, 58); } c.fillStyle = '#e8b02a'; c.fillRect(0, h * 0.74, w, 34); c.fillStyle = '#23262e'; for (let i = 0; i < 20; i++) { c.beginPath(); c.moveTo(i * 54, h * 0.74 + 34); c.lineTo(i * 54 + 27, h * 0.74 + 34); c.lineTo(i * 54 + 50, h * 0.74); c.lineTo(i * 54 + 23, h * 0.74); c.fill(); } }, floor: (c, w, h) => { c.fillStyle = '#8a8c88'; c.fillRect(0, 0, w, h); grain(c, w, h, 9000, '40,40,36', 0.25, 5); }, hemi: [0xdce8f4, 0x6a6258, 0.62], sun: [0xffd8a0, 0.4, [-3, 4, 4]], key: 0xffdcaa, kI: 1.05, ceil: 0x4a5058 });
const gearG = [];
function gear(x, y, z, r, n, col, dir) { const s = new THREE.Shape(); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * 6.2832, q = (i % 4 < 2) ? r : r * 0.82; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } const ho = new THREE.Path(); ho.absarc(0, 0, r * 0.2, 0, 6.2832, true); s.holes.push(ho); for (let i = 0; i < 5; i++) { const a = i * 1.2566, p = new THREE.Path(); p.absarc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.15, 0, 6.2832, true); s.holes.push(p); } const m = add(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 10 }), mat(col, 0.4, 0.35), x, y, z, facG); gearG.push([m, dir * 0.55 / r]); }
{ const g = facG, st = mat(0x4a6a80, 0.5, 0.2), dk = mat(0x33404a, 0.5, 0.2); add(rbox(3.0, 2.0, 0.5, 0.04), st, -0.9, 1.0, -3.12, g); gear(-1.55, 1.45, -2.86, 0.5, 12, 0xe8902e, 1); gear(-0.78, 1.12, -2.86, 0.36, 9, 0xc8ccd4, -1); gear(-1.0, 1.78, -2.86, 0.26, 7, 0xd8502e, -1);
  for (const [x, c] of [[0.25, 0xd8302a], [0.42, 0x3ac05a], [0.08, 0xffc02e]]) add(new THREE.SphereGeometry(0.045, 14, 10), mat(c, 0.3, 0, { emissive: c, emissiveIntensity: 0.7 }), x, 1.72, -2.86, g, false); for (let i = 0; i < 2; i++) { add(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 28), mat(0xf4efe2, 0.4), 0.1 + i * 0.3, 1.4, -2.86, g).rotation.x = Math.PI / 2; }
  for (const [y, c] of [[2.75, 0xc8743a], [2.95, 0x8a98a4], [3.15, 0x5a8a6a]]) { const p = cyl(g, mat(c, 0.35, 0.4), 0.07, 0.07, 7.2, 0, y, -3.15); p.rotation.z = Math.PI / 2; } for (const x of [1.4, 3.0]) cyl(g, mat(0xc8743a, 0.35, 0.4), 0.09, 0.09, 3.6, x, 1.8, -3.2);
  for (let i = 0; i < 5; i++) { cyl(g, mat([0x2f5a8a, 0xc8502e][i % 2], 0.5, 0.2), 0.24, 0.24, 0.7, 1.75 + (i % 3) * 0.52, 0.35 + (i > 2 ? 0.72 : 0), -2.75 + (i % 2) * 0.12, 0, 0, 28); } for (const x of [-1.6, 0.3, 2.0]) { cyl(g, dk, 0.008, 0.008, 0.9, x, 3.15, -1.9, 0, 0, 6); add(new THREE.ConeGeometry(0.26, 0.2, 28, 1, true), mat(0x2f7a5a, 0.4, 0.2, { side: THREE.DoubleSide }), x, 2.66, -1.9, g, false); add(new THREE.SphereGeometry(0.06, 12, 10), bulbM, x, 2.6, -1.9, g, false); }
  sign(g, 1.0, 0.5, 800, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 26, '#ffc02e'); c.lineWidth = 14; c.strokeStyle = '#23262e'; c.stroke(); txt(c, 'MAINTENANCE', w / 2, h * 0.36, 88, '#23262e'); txt(c, 'SHIFT: 6 AM', w / 2, h * 0.7, 80, '#c8302a'); }, 2.1, 1.98, -3.36); }

// ---------- 4. dad's living room ----------
const homeG = indoor('home', { wall: (c, w, h) => { c.fillStyle = '#c8a878'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#d2b488' : '#c09c6a'; c.fillRect(i * 64, 0, 64, h); } for (let i = 0; i < 48; i++) { const x = (i % 8) * 128 + 32, y = Math.floor(i / 8) * 120 + 50; c.fillStyle = 'rgba(150,80,50,0.35)'; c.beginPath(); c.ellipse(x, y, 11, 20, 0, 0, 7); c.fill(); } c.fillStyle = '#7a4e30'; c.fillRect(0, h * 0.74, w, h); for (let i = 0; i < 9; i++) { c.fillStyle = '#6a4228'; c.fillRect(i * 128, h * 0.74, 6, h); } c.fillStyle = '#8f6040'; c.fillRect(0, h * 0.74 - 8, w, 16); }, floor: planks([140, 94, 60], '#4a2a16'), hemi: [0xffe8cc, 0x9a7050, 0.66], sun: [0xffd8a0, 0.45, [3, 4, 5]], key: 0xffddb0, kI: 0.98, ceil: 0xe8dcc4 });
const homeW = windowDN(homeG, 1.55, 1.72, -3.38, 1.1, 1.1, 0x8a5a34), KIDPH = mug('kidG', { expr: 'laugh' }), KIDP2 = mug('kid', { expr: 'grin' }), DADPH = mug('dadY', { expr: 'grin' });
{ const g = homeG; const a = mat(0x4a7a6a, 0.95); add(rbox(0.95, 0.4, 0.8, 0.1), a, -1.45, 0.3, -2.6, g); add(rbox(0.95, 0.95, 0.24, 0.1), a, -1.45, 0.75, -2.98, g); for (const s of [-1, 1]) add(rbox(0.2, 0.62, 0.8, 0.08), a, -1.45 + s * 0.48, 0.36, -2.6, g);
  add(rbox(0.5, 0.05, 0.5, 0.015), wood(0x7a4a2a), -0.55, 0.62, -2.8, g); cyl(g, wood(0x7a4a2a), 0.03, 0.04, 0.6, -0.55, 0.3, -2.8); lamp(g, -0.55, 0.65, -2.8, 1.15);
  framed(g, 0.46, 0.56, -1.7, 1.86, -3.37, head2(KIDPH, '#9ad0ec')); framed(g, 0.36, 0.44, -1.12, 1.74, -3.37, head2(KIDP2, '#f4d08a'), 0x5a3a22); framed(g, 0.34, 0.42, -0.66, 1.98, -3.37, head2(DADPH, '#d8e4c0'), 0x8a5a34);
  add(rbox(1.5, 0.75, 0.42, 0.02), wood(0x6a4228), 1.55, 0.37, -3.12, g); add(rbox(0.62, 0.46, 0.34, 0.05), mat(0x3a2a20, 0.5), 1.35, 0.99, -3.1, g); add(new THREE.PlaneGeometry(0.44, 0.34), mat(0x6a8a94, 0.15, 0.2), 1.29, 1.0, -2.925, g, false); for (let i = 0; i < 5; i++) add(rbox(0.05, 0.22, 0.16, 0.005), mat([0x8a2f2f, 0x2f5a7a, 0xd8a84a][i % 3], 0.7), 1.85 + i * 0.062, 0.86, -3.1, g); plant(g, 2.75, -2.75, 1.1);
  const r = add(new THREE.CircleGeometry(1.4, 48), mat(0xa8443a, 0.98), 0, 0.008, -1.8, g); r.rotation.x = -Math.PI / 2; const r2 = add(new THREE.RingGeometry(1.05, 1.15, 48), mat(0xf0d8a8, 0.98), 0, 0.011, -1.8, g, false); r2.rotation.x = -Math.PI / 2; }
// the jar of coins (in dad's hands)
const jar = new THREE.Group(); scene.add(jar); jar.visible = false; { add(new THREE.CylinderGeometry(0.12, 0.12, 0.26, 32), new THREE.MeshPhysicalMaterial({ color: 0xe8f4fa, roughness: 0.06, transparent: true, opacity: 0.3 }), 0, 0, 0, jar, false); cyl(jar, mat(0xc89a4a, 0.4, 0.4), 0.125, 0.125, 0.03, 0, 0.14, 0, 0, 0, 32); for (let i = 0; i < 22; i++) { const q = i * 2.4, m = cyl(jar, mat([0xe8b84a, 0xc8ccd4, 0xc87a3a][i % 3], 0.3, 0.6), 0.03, 0.03, 0.008, Math.cos(q) * 0.018 * Math.sqrt(i), -0.115 + 0.005 * i * 0.7, Math.sin(q) * 0.018 * Math.sqrt(i), 0.5 * hash(i), 0.6 * hash(i * 3)); void m; } sign(jar, 0.19, 0.1, 380, (c, w, h) => { rr(c, 2, 2, w - 4, h - 4, 14, '#fff6d8'); txt(c, 'BILLS', w / 2, h / 2 + 4, 104, '#c8302a'); }, 0, 0.02, 0.123); }
const coin = cyl(scene, mat(0xffc84a, 0.25, 0.5, { emissive: 0xa86a10, emissiveIntensity: 0.4 }), 0.035, 0.035, 0.009, 0, 0, 0, Math.PI / 2, 0, 28); coin.visible = false;

// ---------- the motorcycle: a hand-built cruiser, no badges. Faces +x, stands on y = 0. Every part can be switched on one at a time ----------
const chromeM = new THREE.MeshStandardMaterial({ color: 0x7e828c, metalness: 1, roughness: 0.3, envMap: scene.environment, envMapIntensity: 1.9 });
const pipeM = chromeM.clone(); pipeM.color.set(0x5c6068); pipeM.roughness = 0.46; pipeM.envMapIntensity = 2.6;
const paintM = new THREE.MeshPhysicalMaterial({ color: 0xa81a1e, roughness: 0.22, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08, envMap: scene.environment, envMapIntensity: 0.55 });
const bike = new THREE.Group(); scene.add(bike); bike.visible = false; const BP = {}, wheels = []; const bp = (k) => BP[k] ??= (() => { const g = new THREE.Group(); bike.add(g); return g; })();
const tube = (g, m, pts, r, n = 24) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, 10), m, 0, 0, 0, g);
{ const blk = mat(0x1c1c20, 0.45, 0.3), rub = mat(0x17171a, 0.85), lea = mat(0x3a2418, 0.6);
  { const g = bp('frame'); for (const z of [-0.07, 0.07]) { tube(g, blk, [[0.46, 0.74, z * 0.4], [0.36, 0.42, z], [0.22, 0.2, z], [-0.2, 0.2, z], [-0.34, 0.34, z], [-0.62, 0.28, z * 1.3]], 0.019); } tube(g, blk, [[0.46, 0.76, 0], [0.1, 0.62, 0], [-0.25, 0.5, 0], [-0.62, 0.42, 0]], 0.024); cyl(g, chromeM, 0.012, 0.012, 0.3, -0.05, 0.13, 0.13, 0, 0.5); }
  { const g = bp('wheels'); for (const [x, r] of [[-0.62, 0.27], [0.76, 0.28]]) { const w = new THREE.Group(); w.position.set(x, r, 0); g.add(w); wheels.push([w, r]); add(new THREE.TorusGeometry(r - 0.055, 0.055, 14, 48), rub, 0, 0, 0, w); add(new THREE.TorusGeometry(r - 0.075, 0.033, 10, 48), mat(0xf4efe2, 0.6), 0, 0, 0, w).scale.set(0.98, 0.98, 1.72); add(new THREE.TorusGeometry(r - 0.105, 0.016, 8, 48), chromeM, 0, 0, 0, w).scale.z = 2; const sp = []; for (let i = 0; i < 20; i++) sp.push(new THREE.CylinderGeometry(0.0035, 0.0035, r - 0.11, 5).translate(0, (r - 0.11) / 2, 0).rotateX(i % 2 ? 0.09 : -0.09).rotateZ(i * 0.31416)); add(mergeGeometries(sp), chromeM, 0, 0, 0, w); cyl(w, chromeM, 0.042, 0.042, 0.12, 0, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.1, 0.1, 0.008, 28), chromeM, 0, 0, 0.05, w).rotation.x = Math.PI / 2; } }
  { const g = bp('engine'); add(rbox(0.36, 0.17, 0.2, 0.05), chromeM, 0.02, 0.27, 0, g); cyl(g, chromeM, 0.095, 0.095, 0.24, 0.12, 0.27, 0, Math.PI / 2, 0, 30); cyl(g, mat(0x23232a, 0.4, 0.4), 0.06, 0.06, 0.25, 0.12, 0.27, 0, Math.PI / 2, 0, 24); cyl(g, chromeM, 0.07, 0.07, 0.24, -0.1, 0.27, 0, Math.PI / 2, 0, 30); for (const s of [-1, 1]) { const c = new THREE.Group(); c.position.set(0.02 + s * 0.055, 0.35, 0); c.rotation.z = -s * 0.4; g.add(c); const f = []; for (let i = 0; i < 8; i++) f.push(new THREE.CylinderGeometry(0.082, 0.082, 0.009, 24).translate(0, 0.02 + i * 0.02, 0)); add(mergeGeometries(f), mat(0xb8bcc4, 0.35, 0.7), 0, 0, 0, c); cyl(c, blk, 0.06, 0.06, 0.17, 0, 0.09, 0); add(rbox(0.16, 0.055, 0.13, 0.025), chromeM, 0, 0.2, 0, c); } cyl(g, chromeM, 0.075, 0.075, 0.05, 0.03, 0.44, 0.115, Math.PI / 2, 0, 30); cyl(g, paintM, 0.045, 0.045, 0.056, 0.03, 0.44, 0.116, Math.PI / 2, 0, 24); }
  { const g = bp('pipes'); tube(g, pipeM, [[0.12, 0.45, 0.09], [0.27, 0.4, 0.13], [0.26, 0.2, 0.15], [0.05, 0.14, 0.16], [-0.3, 0.15, 0.165]], 0.021, 40); tube(g, pipeM, [[-0.09, 0.45, 0.09], [0.06, 0.36, 0.15], [0.04, 0.24, 0.16], [-0.14, 0.215, 0.165], [-0.32, 0.215, 0.165]], 0.021, 40); for (const y of [0.15, 0.215]) { cyl(g, pipeM, 0.03, 0.037, 0.52, -0.56, y + 0.01, 0.165, 0, Math.PI / 2 - 0.03, 22); cyl(g, blk, 0.028, 0.028, 0.006, -0.822, y + 0.018, 0.165, 0, Math.PI / 2, 20); } }
  { const g = bp('fenders'); for (const [x, r, a0, a1, w] of [[-0.62, 0.27, 0.42, 2.45, 2.0], [0.76, 0.28, 0.75, 2.75, 1.55]]) { const m = add(new THREE.TorusGeometry(r + 0.022, 0.05, 12, 36, a1), paintM, x, r, 0, g); m.rotation.z = a0; m.scale.set(1, 1, w * 0.8); } add(rbox(0.05, 0.06, 0.09, 0.02), mat(0xff3a2a, 0.3, 0, { emissive: 0xff2010, emissiveIntensity: 1.2 }), -0.91, 0.42, 0, g); const pl = add(rbox(0.012, 0.115, 0.2, 0.005), chromeM, -0.935, 0.3, 0, g); const f = sign(g, 0.19, 0.105, 760, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 40, '#fff8e4'); c.lineWidth = 16; c.strokeStyle = '#23366e'; c.stroke(); txt(c, 'RETIRE', w / 2, h / 2 + 10, 190, '#23366e'); }, -0.943, 0.3, 0); f.rotation.y = -Math.PI / 2; void pl; }
  { const g = bp('tank'); const m = add(new THREE.SphereGeometry(0.15, 40, 26), paintM, 0.2, 0.68, 0, g); m.scale.set(1.75, 0.82, 0.86); m.rotation.z = 0.16; for (const s of [-1, 1]) { const fl = new THREE.Shape(); fl.moveTo(0.2, 0.0); fl.bezierCurveTo(0.12, 0.09, 0, 0.055, -0.06, 0.04); fl.lineTo(0.02, 0.02); fl.lineTo(-0.12, 0.004); fl.lineTo(0.02, -0.014); fl.lineTo(-0.06, -0.045); fl.bezierCurveTo(0.02, -0.05, 0.12, -0.06, 0.2, 0); const e = new THREE.ShapeGeometry(fl, 10), p = e.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, s * 0.132 * Math.sqrt(Math.max(0.02, 1 - (x / 0.266) ** 2 - (y / 0.126) ** 2)) + s * 0.0015); } e.computeVertexNormals(); const q = add(e, mat(0xffd89a, 0.3, 0, { side: THREE.DoubleSide }), 0.2, 0.68, 0, g, false); q.rotation.z = 0.16; } cyl(g, chromeM, 0.026, 0.03, 0.025, 0.21, 0.812, 0, 0, 0.16, 20); }
  { const g = bp('seat'); const m = add(new THREE.SphereGeometry(0.16, 30, 18), lea, -0.17, 0.555, 0, g); m.scale.set(1.35, 0.42, 0.95); const n = add(new THREE.SphereGeometry(0.12, 26, 16), lea, -0.42, 0.61, 0, g); n.scale.set(1.2, 0.42, 0.9); for (const s of [-1, 1]) { add(rbox(0.32, 0.2, 0.09, 0.035), lea, -0.6, 0.47, s * 0.155, g); add(rbox(0.33, 0.07, 0.096, 0.02), mat(0x4a2e1e, 0.55), -0.6, 0.545, s * 0.156, g); for (const x of [-0.68, -0.52]) cyl(g, chromeM, 0.012, 0.012, 0.012, x, 0.52, s * 0.208, Math.PI / 2); } }
  { const g = bp('bars'); for (const z of [-0.075, 0.075]) { const L = Math.hypot(0.27, 0.6), c = cyl(g, chromeM, 0.02, 0.017, L, 0.625, 0.57, z); c.rotation.z = Math.atan2(0.27, 0.6); } add(rbox(0.09, 0.03, 0.2, 0.012), chromeM, 0.49, 0.85, 0, g).rotation.z = 0.4; tube(g, chromeM, [[0.24, 0.98, 0.33], [0.36, 1.0, 0.27], [0.46, 0.93, 0.1], [0.47, 0.9, 0], [0.46, 0.93, -0.1], [0.36, 1.0, -0.27], [0.24, 0.98, -0.33]], 0.013, 40); for (const s of [-1, 1]) { const q = cyl(g, rub, 0.021, 0.021, 0.12, 0.275, 0.985, s * 0.315); q.rotation.set(Math.PI / 2, 0, s * 0.5); cyl(g, chromeM, 0.004, 0.004, 0.17, 0.36, 1.06, s * 0.22); add(new THREE.SphereGeometry(0.045, 18, 12), chromeM, 0.34, 1.15, s * 0.24, g).scale.x = 0.4; } const hl = add(new THREE.SphereGeometry(0.085, 28, 18), chromeM, 0.6, 0.77, 0, g); hl.scale.x = 1.15; const L = add(new THREE.CircleGeometry(0.073, 28), glow(1.35, 1.25, 1.0), 0.683, 0.77, 0, g, false); L.rotation.y = Math.PI / 2; add(new THREE.TorusGeometry(0.075, 0.01, 8, 30), chromeM, 0.68, 0.77, 0, g).rotation.y = Math.PI / 2; } }
// the rider's near leg (the 2D body sits behind the bike)
const legR = new THREE.Group(); bike.add(legR); { const j = mat(0x3d5478, 0.9), b = mat(0x2a1a12, 0.6), limb = (a, c, r1, r2, m) => { const p = V(...a), q = V(...c), d = q.clone().sub(p), o = add(new THREE.CylinderGeometry(r2, r1, d.length(), 16), m, 0, 0, 0, legR); o.position.copy(p).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; }; limb([-0.2, 0.6, 0.15], [0.2, 0.56, 0.2], 0.07, 0.058, j); add(new THREE.SphereGeometry(0.06, 16, 12), j, 0.2, 0.56, 0.2, legR); limb([0.2, 0.56, 0.2], [0.13, 0.24, 0.21], 0.056, 0.05, j); limb([0.14, 0.3, 0.21], [0.12, 0.17, 0.21], 0.056, 0.056, b); add(rbox(0.2, 0.065, 0.1, 0.03), b, 0.17, 0.15, 0.21, legR); add(new THREE.SphereGeometry(0.075, 16, 12), j, -0.2, 0.6, 0.13, legR); }
// a gift ribbon for the bike
const bow = new THREE.Group(); bike.add(bow); { const r = mat(0xffd21f, 0.45, 0, { emissive: 0xa87808, emissiveIntensity: 0.3 }); for (const s of [-1, 1]) { const t = add(new THREE.TorusGeometry(0.085, 0.032, 10, 28), r, 0.16 + s * 0.1, 0.94, 0.02, bow); t.scale.set(1.15, 0.75, 1.3); t.rotation.z = s * 0.35; const e = add(rbox(0.05, 0.2, 0.02, 0.008), r, 0.16 + s * 0.05, 0.8, 0.14, bow); e.rotation.z = s * 0.3; } add(new THREE.SphereGeometry(0.05, 16, 12), r, 0.16, 0.92, 0.04, bow); }

// ---------- 5. the garage ----------
const garG = indoor('gar', { h: 3.0, wall: (c, w, h) => { c.fillStyle = '#b89468'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { const q = 0.9 + 0.16 * hash(i * 5); c.fillStyle = `rgb(${184 * q | 0},${146 * q | 0},${100 * q | 0})`; c.fillRect(0, i * 86 + 3, w, 80); } grain(c, w, h, 3500, '80,45,15', 0.16, 5); }, floor: (c, w, h) => { c.fillStyle = '#94908a'; c.fillRect(0, 0, w, h); grain(c, w, h, 9000, '50,46,40', 0.22, 5); c.strokeStyle = 'rgba(60,56,50,0.5)'; c.lineWidth = 5; c.strokeRect(0, 0, w, h); }, hemi: [0xffe8cc, 0x8a7058, 0.62], sun: [0xffd090, 0.6, [4, 3.5, 4]], key: 0xffdca8, kI: 1.0, ceil: 0x7a5a3a });
{ const g = garG; // pegboard and tools
  sign(g, 2.0, 0.95, 1024, (c, w, h) => { c.fillStyle = '#4f7a86'; c.fillRect(0, 0, w, h); c.fillStyle = '#35565f'; for (let i = 0; i < 30; i++) for (let k = 0; k < 14; k++) { c.beginPath(); c.arc(20 + i * 34, 18 + k * 34, 4, 0, 7); c.fill(); } }, -1.35, 1.78, -3.36);
  const T = [mat(0xc8ccd4, 0.25, 0.7), mat(0xd8302a, 0.4), mat(0xffc02e, 0.4)]; for (let i = 0; i < 6; i++) { const L = 0.2 + i * 0.045, x = -2.2 + i * 0.12; add(rbox(0.026, L, 0.014, 0.006), T[0], x, 2.0 - L / 2, -3.33, g); for (const y of [2.0, 2.0 - L]) add(new THREE.TorusGeometry(0.026, 0.011, 8, 18), T[0], x, y, -3.33, g); } for (let i = 0; i < 4; i++) { const x = -1.35 + i * 0.13; cyl(g, T[1 + i % 2], 0.022, 0.018, 0.12, x, 2.0, -3.33); cyl(g, T[0], 0.007, 0.007, 0.2, x, 1.86, -3.33); } { cyl(g, wood(0xb07a48), 0.018, 0.018, 0.36, -0.72, 1.85, -3.33); add(rbox(0.2, 0.08, 0.06, 0.015), T[0], -0.72, 2.03, -3.33, g); } for (let i = 0; i < 3; i++) add(new THREE.TorusGeometry(0.07 + 0.02 * i, 0.012, 8, 28), mat([0xe8743a, 0x23262e, 0x3f7a5a][i], 0.6), -2.0 + i * 0.32, 1.5, -3.33, g);
  // bench
  add(rbox(2.2, 0.08, 0.6, 0.02), wood(0x9a6a3e), -1.35, 0.86, -3.05, g); for (const x of [-2.35, -0.35]) add(rbox(0.1, 0.84, 0.5, 0.015), wood(0x7a5030), x, 0.42, -3.05, g); add(rbox(0.62, 0.62, 0.45, 0.03), mat(0xc8202a, 0.35, 0.2), -1.7, 0.33, -3.05, g); for (let i = 0; i < 4; i++) add(rbox(0.5, 0.02, 0.03, 0.008), T[0], -1.7, 0.14 + i * 0.13, -2.81, g); for (let i = 0; i < 5; i++) cyl(g, mat([0x3f7a5a, 0xe8b23a, 0x4a78b8, 0xf4efe2, 0xc8502e][i], 0.4, 0.1), 0.05, 0.05, 0.14, -2.2 + i * 0.13, 0.97, -3.1); lamp(g, -0.5, 0.9, -3.05, 0.95);
  // the dream on the wall: a map with one long red line
  framed(g, 1.0, 0.72, 0.62, 1.86, -3.37, (c, w, h) => { c.fillStyle = '#f2e4bc'; c.fillRect(0, 0, w, h); c.fillStyle = '#a8d0dc'; c.fillRect(0, 0, 70, h); c.fillStyle = '#d8c48a'; for (let i = 0; i < 16; i++) { c.beginPath(); const x = 120 + hash(i) * 480, y = 90 + hash(i * 3) * 330; c.moveTo(x - 24, y + 14); c.lineTo(x, y - 18); c.lineTo(x + 24, y + 14); c.fill(); } c.strokeStyle = '#d8202a'; c.lineWidth = 11; c.setLineDash([26, 13]); c.beginPath(); c.moveTo(580, 340); c.bezierCurveTo(440, 180, 330, 420, 230, 260); c.bezierCurveTo(180, 180, 130, 250, 84, 200); c.stroke(); c.setLineDash([]); c.fillStyle = '#d8202a'; c.beginPath(); c.arc(580, 340, 16, 0, 7); c.fill(); txt(c, '\u2605', 88, 196, 60, '#d8202a'); txt(c, 'RETIREMENT RIDE', w / 2 + 24, 48, 50, '#5a3a1a'); }, 0x5a3a22);
  // roller door on the right wall side, shelves
  { const m = canvasTex(512, 512, (c, w, h) => { for (let i = 0; i < 12; i++) { const q = c.createLinearGradient(0, i * 43, 0, i * 43 + 43); q.addColorStop(0, '#f2ece0'); q.addColorStop(0.8, '#d2c8b6'); q.addColorStop(1, '#8a8070'); c.fillStyle = q; c.fillRect(0, i * 43, w, 43); } }); add(new THREE.PlaneGeometry(1.7, 2.3), mat(W0, 0.6, 0, { map: m }), 2.35, 1.15, -3.36, g); add(rbox(1.9, 0.12, 0.1, 0.02), wood(0x6a4a30), 2.35, 2.36, -3.34, g); }
  for (const x of [1.42]) for (let r = 0; r < 3; r++) { add(rbox(0.5, 0.03, 0.3, 0.008), wood(0x8a5a34), x - 0.14, 0.5 + r * 0.32, -3.2, g); for (let i = 0; i < 3; i++) add(rbox(0.12, 0.16 + 0.05 * hash(i + r), 0.16, 0.01), mat([0xd8a060, 0x4a78b8, 0xc8502e, 0x5a8a5a][(i + r) % 4], 0.8), x - 0.3 + i * 0.15, 0.61 + r * 0.32, -3.2, g); }
  for (const x of [-0.9, 0.9]) { cyl(g, mat(0x222222, 0.6), 0.006, 0.006, 0.5, x, 2.75, -1.9, 0, 0, 6); add(new THREE.ConeGeometry(0.22, 0.16, 28, 1, true), mat(0x2f7a5a, 0.4, 0.2, { side: THREE.DoubleSide }), x, 2.46, -1.9, g, false); add(new THREE.SphereGeometry(0.055, 12, 10), bulbM, x, 2.4, -1.9, g, false); }
  for (const [x, z] of [[-2.7, -2.2], [-2.68, -1.95]]) for (let i = 0; i < 2; i++) { const m = add(new THREE.TorusGeometry(0.2, 0.075, 12, 30), mat(0x1c1c20, 0.85), x, 0.08 + i * 0.15, z - 0.2, g); m.rotation.x = Math.PI / 2; } }
const rugM = add(new THREE.PlaneGeometry(2.3, 0.95), mat(W0, 0.95, 0, { map: canvasTex(1150, 475, (c, w, h) => { c.fillStyle = '#7a3a34'; c.fillRect(0, 0, w, h); c.strokeStyle = '#e8c890'; c.lineWidth = 14; c.strokeRect(24, 24, w - 48, h - 48); grain(c, w, h, 4000, '30,10,10', 0.25, 5); }) }), 0, 0.007, -1.75, garG, false); rugM.rotation.x = -Math.PI / 2; rugM.receiveShadow = true;
// what is left when the bike is gone: two tyre marks, an oil stain, the empty outline
const gone = add(new THREE.PlaneGeometry(2.2, 0.86), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(1100, 430, (c, w, h) => { c.fillStyle = 'rgba(20,10,8,0.6)'; c.beginPath(); c.ellipse(560, 230, 110, 46, 0.1, 0, 7); c.ellipse(690, 270, 34, 16, 0, 0, 7); c.fill(); c.strokeStyle = '#fff6d8'; c.lineWidth = 9; c.setLineDash([30, 18]); c.beginPath(); c.arc(240, 215, 128, 0, 7); c.stroke(); c.beginPath(); c.arc(870, 215, 128, 0, 7); c.stroke(); c.beginPath(); c.moveTo(330, 120); c.bezierCurveTo(480, 60, 660, 60, 780, 120); c.moveTo(330, 312); c.lineTo(780, 312); c.stroke(); }) }), 0, 0.011, -1.75, garG, false); gone.rotation.x = -Math.PI / 2;
const stool = new THREE.Group(); garG.add(stool); { cyl(stool, mat(0xc8202a, 0.4), 0.17, 0.17, 0.06, 0, 0.5, 0, 0, 0, 28); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78, l = cyl(stool, chromeM, 0.013, 0.013, 0.5, Math.cos(a) * 0.12, 0.25, Math.sin(a) * 0.12, Math.sin(a) * 0.12, -Math.cos(a) * 0.12); void l; } }
// seated legs for the stool
const seatL = new THREE.Group(); garG.add(seatL); { const j = mat(0x3d5478, 0.9), b = mat(0xf2efe6, 0.6); for (const s of [-1, 1]) { const th = add(new THREE.CapsuleGeometry(0.065, 0.2, 8, 14), j, s * 0.09, 0.545, 0.13, seatL); th.rotation.x = Math.PI / 2; add(new THREE.CapsuleGeometry(0.056, 0.3, 8, 14), j, s * 0.1, 0.33, 0.27, seatL); add(rbox(0.11, 0.075, 0.2, 0.03), b, s * 0.105, 0.05, 0.31, seatL); } }

// ---------- 6. the open road ----------
const roadG = outdoor('road', { sky: ['#4a5aa8', '#e8807a', '#ffc27a', '#ffe6b0'], cloud: 'rgba(255,200,180,0.55)', disc: [512, 700, 66, 'rgba(255,244,200,0.95)'], hills: ['#c87a6a', '#a8564a', '#8a4238'], ground: ['#d89a5e', '#e8b070', '#c4844c'], sand: true, bg: 0xf0a878, hemi: [0xffdcc0, 0xb07048, 0.75], sun: [0xffb870, 0.9, [-4, 2.4, 2]], key: 0xffd8a8, kI: 0.8 });
{ const f = add(new THREE.PlaneGeometry(26, 2.5), mat(0x3f4048, 0.85), 0, 0.012, -1.75, roadG); f.rotation.x = -Math.PI / 2; f.castShadow = false; for (const z of [-0.6, -2.9]) add(new THREE.PlaneGeometry(26, 0.05), mat(0xf4efe2, 0.7), 0, 0.016, z, roadG, false).rotation.x = -Math.PI / 2; }
const scroll = [2, 4, 8].map((sp) => { const g = new THREE.Group(); roadG.add(g); g.userData.sp = sp; return g; });
{ const d = []; for (let i = -7; i <= 7; i++) d.push(new THREE.PlaneGeometry(0.8, 0.06).rotateX(-Math.PI / 2).translate(i * 2, 0.018, -1.38)); add(mergeGeometries(d), mat(0xffc84a, 0.7), 0, 0, 0, scroll[0], false);
  const p = [], c = []; for (let i = -3; i <= 3; i++) { p.push(new THREE.BoxGeometry(0.06, 0.55, 0.05).translate(i * 4, 0.27, -3.35), new THREE.BoxGeometry(0.06, 0.55, 0.05).translate(i * 4 + 2, 0.27, -3.35)); } add(mergeGeometries(p), mat(0xf4efe2, 0.7), 0, 0, 0, scroll[1]);
  for (let i = -2; i <= 2; i++) { const X = i * 8; for (const [x, z, s] of [[X + 1.2, -5.2, 1.5], [X + 5.4, -6.4, 1.9]]) { c.push(new THREE.CapsuleGeometry(0.13 * s, 1.1 * s, 6, 12).translate(x, 0.6 * s, z)); for (const q of [-1, 1]) { c.push(new THREE.CapsuleGeometry(0.075 * s, 0.35 * s, 6, 10).translate(x + q * 0.34 * s, (0.8 + q * 0.12) * s, z)); c.push(new THREE.CapsuleGeometry(0.07 * s, 0.24 * s, 6, 10).rotateZ(Math.PI / 2).translate(x + q * 0.2 * s, (0.62 + q * 0.12) * s, z)); } } } add(mergeGeometries(c), mat(0x4a7a4a, 0.85), 0, 0, 0, scroll[2]); }

// ---------- 7. dad's driveway ----------
const drvG = outdoor('drv', { sky: ['#5aa8e0', '#a8daf2', '#fdeccc'], cloud: 'rgba(255,255,255,0.75)', woods: ['#5f9a55', '#6fab60', '#4f8a4a'], ground: ['#6fa448', '#82b856', '#5c923c', '#90c464'], bg: 0xa8daf2, hemi: [0xeaf4ff, 0x9ab070, 0.6], sun: [0xffe2b0, 0.45, [3, 5, 4]], kI: 0.78 });
{ const g = drvG, wl = mat(0xe8d2a0, 0.85); add(rbox(6.6, 3.1, 0.4, 0.02), mat(W0, 0.85, 0, { map: canvasTex(1024, 400, (c, w, h) => { for (let i = 0; i < 12; i++) { const q = c.createLinearGradient(0, i * 34, 0, i * 34 + 34); q.addColorStop(0, '#f0dcae'); q.addColorStop(0.85, '#e0c890'); q.addColorStop(1, '#a88e5c'); c.fillStyle = q; c.fillRect(0, i * 34, w, 34); } }) }), 0.4, 1.55, -4.2, g); void wl; const rf = mat(0x7a4038, 0.85); const r = add(new THREE.BoxGeometry(7.3, 0.1, 1.7), rf, 0.4, 2.85, -4.0, g); r.rotation.x = 0.5;
  sign(g, 2.1, 1.9, 800, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); for (let r1 = 0; r1 < 4; r1++) for (let k = 0; k < 4; k++) { c.fillStyle = '#e8dfcc'; c.fillRect(24 + k * 194, 24 + r1 * 178, 170, 150); c.strokeStyle = '#b8ac94'; c.lineWidth = 5; c.strokeRect(24 + k * 194, 24 + r1 * 178, 170, 150); } }, -0.9, 0.97, -3.98); add(rbox(0.75, 1.75, 0.08, 0.02), mat(0x3f7a5a, 0.5), 1.5, 0.87, -3.97, g); add(new THREE.SphereGeometry(0.035, 12, 10), mat(0xe8c26a, 0.2, 0.7), 1.76, 0.85, -3.91, g); for (const x of [2.7]) { add(rbox(1.0, 0.95, 0.06, 0.02), mat(0xfffaf0, 0.5), x, 1.4, -3.98, g); add(new THREE.PlaneGeometry(0.84, 0.8), mat(0x8ac0dc, 0.15, 0.1), x, 1.4, -3.94, g, false); add(rbox(0.04, 0.8, 0.03, 0.005), mat(0xfffaf0, 0.5), x, 1.4, -3.93, g); }
  const d = add(new THREE.PlaneGeometry(2.7, 8), mat(0xb8b2a8, 0.9), -0.6, 0.012, -0.1, g); d.rotation.x = -Math.PI / 2; d.castShadow = false; for (let i = 0; i < 4; i++) add(new THREE.PlaneGeometry(2.7, 0.025), mat(0x8a847a, 0.9), -0.6, 0.015, -3 + i * 1.6, g, false).rotation.x = -Math.PI / 2;
  hedge(g, 2.6, -3.6, 1.6, 0.6, 0.4); tree(g, -3.7, -4.6, 1.5); tree(g, 4.6, -5.2, 1.7); { const b = add(rbox(0.22, 0.2, 0.4, 0.07), mat(0x2f5a9a, 0.4, 0.2), 1.75, 1.0, -2.6, g); void b; cyl(g, wood(0x8a5a34), 0.035, 0.035, 0.95, 1.75, 0.47, -2.6); add(rbox(0.015, 0.13, 0.07, 0.004), mat(0xd8302a, 0.4), 1.87, 1.1, -2.6, g); } }
const saleS = sign(drvG, 0.72, 0.5, 700, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 24, '#fff6d8'); c.lineWidth = 16; c.strokeStyle = '#c8302a'; c.stroke(); txt(c, 'FOR', w / 2, h * 0.28, 130, '#23262e'); txt(c, 'SALE', w / 2, h * 0.68, 200, '#c8302a'); }, 0, 0, 0);

// ---------- 8. graduation day ----------
const gradG = outdoor('grad', { sky: ['#5aa8e4', '#a8daf4', '#fdf0d8'], cloud: 'rgba(255,255,255,0.8)', woods: ['#5f9a55', '#6fab60', '#4f8a4a'], ground: ['#74aa4a', '#88be58', '#60963c', '#96ca66'], bg: 0xa8daf4, hemi: [0xeaf4ff, 0x9ab070, 0.6], sun: [0xffe2b0, 0.42, [3, 5, 4]], kI: 0.76 });
{ const g = gradG, b = mat(0xb8604a, 0.85), w = mat(0xf4eee0, 0.6); add(rbox(8.5, 2.7, 0.5, 0.02), b, 0, 1.35, -4.6, g); for (let i = 0; i < 6; i++) { cyl(g, w, 0.13, 0.15, 2.6, -2.75 + i * 1.1, 1.3, -4.1, 0, 0, 22); add(rbox(0.38, 0.1, 0.38, 0.02), w, -2.75 + i * 1.1, 2.6, -4.1, g); } add(rbox(6.3, 0.26, 0.6, 0.02), w, 0, 2.78, -4.1, g); { const s = new THREE.Shape(); s.moveTo(-3.2, 0); s.lineTo(3.2, 0); s.lineTo(0, 1.05); add(new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false }), w, 0, 2.9, -4.35, g); }
  sign(g, 2.0, 0.36, 1500, (c, W1, H1) => { rr(c, 4, 4, W1 - 8, H1 - 8, 26, '#23366e'); c.lineWidth = 12; c.strokeStyle = '#e8c24a'; c.stroke(); txt(c, 'CONGRATS, GRADS!', W1 / 2, H1 / 2 + 6, 132, '#ffd98a'); }, 0, 2.2, -3.9); add(rbox(7, 0.12, 1.3, 0.02), mat(0xd8ccb0, 0.8), 0, 0.02, -3.6, g); hedge(g, -3.3, -3.5, 1.5, 0.7, 0.4); hedge(g, 3.3, -3.5, 1.5, 0.7, 0.4);
  for (const [x, c] of [[-2.2, 0xe8c24a], [-2.42, 0x4a78c8], [2.2, 0x4a78c8], [2.42, 0xe8c24a]]) balloon(g, x, 1.75 + 0.2 * hash(x), -3.0, c, 1); }

const kidSgn = sign(gradG, 0.56, 0.34, 700, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 26, '#fff6d8'); c.lineWidth = 16; c.strokeStyle = '#1a1414'; c.stroke(); txt(c, "THAT'S", w / 2, h * 0.31, 140, '#c8302a'); txt(c, 'MY KID!', w / 2, h * 0.7, 140, '#c8302a'); }, 0, 0, 0);
// ---------- 9. the hill at sunrise: the debt itself ----------
const hillG = outdoor('hill', { sky: ['#5a7ac8', '#f0a08a', '#ffd89a', '#fff0c8'], cloud: 'rgba(255,224,200,0.65)', disc: [1536, 690, 60, 'rgba(255,248,214,0.95)'], hills: ['#c8a0a0', '#9a9ab0', '#7a9a80'], turn: 0, ground: ['#7aa04e', '#90b65c', '#64883e', '#b0b860'], bg: 0xffd89a, hemi: [0xffe8d0, 0x8a9058, 0.72], sun: [0xffc888, 0.7, [4, 3, 2]], key: 0xffdcb0, kI: 0.8 });
{ const g = hillG, p = add(new THREE.PlaneGeometry(12, 1.35), mat(0xc8a070, 0.95), 0, 0.012, -1.9, g); p.rotation.x = -Math.PI / 2; const l = []; for (let i = 0; i < 90; i++) { const q = hash(i * 3) > 0.5 ? -1 : 1; l.push([(hash(i) - 0.5) * 9, 0.03, -1.9 + q * (0.75 + 1.8 * hash(i * 7)), 0.035, [0xfff4ee, 0xffd21f, 0xe8809c][i % 3]]); } balls(g, l, 0); tree(g, -3.2, -5.2, 1.4); tree(g, 3.6, -5.8, 1.5); }
const post = new THREE.Group(); hillG.add(post); { cyl(post, wood(0x8a5a34), 0.045, 0.05, 1.9, 0, 0.95, 0); const s = new THREE.Shape(); s.moveTo(-0.5, -0.17); s.lineTo(0.42, -0.17); s.lineTo(0.64, 0); s.lineTo(0.42, 0.17); s.lineTo(-0.5, 0.17); add(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }), wood(0xd8a468), 0.08, 1.62, 0.03, post); sign(post, 0.86, 0.26, 860, (c, w, h) => txt(c, 'FUTURE', w / 2, h / 2 + 6, 190, '#4a2a16'), 0.08, 1.62, 0.096); }
const boulder = new THREE.Group(); hillG.add(boulder); { const e = new THREE.SphereGeometry(0.56, 56, 40), p = e.attributes.position; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), q = 1 + 0.045 * Math.sin(v.x * 11 + 1) * Math.sin(v.y * 9) + 0.035 * Math.sin(v.z * 13 + v.y * 7); p.setXYZ(i, v.x * q, v.y * q, v.z * q); } e.computeVertexNormals();
  add(e, mat(W0, 0.92, 0, { map: canvasTex(2048, 1024, (c, w, h) => { c.fillStyle = '#6a6870'; c.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${hash(i) > 0.5 ? '255,255,255' : '20,18,26'},${0.05 + 0.09 * hash(i * 3)})`; c.beginPath(); c.ellipse(hash(i * 7) * w, hash(i * 11) * h, 20 + 70 * hash(i * 5), 14 + 40 * hash(i * 13), hash(i) * 3, 0, 7); c.fill(); } for (const x of [512, 1536]) { c.lineJoin = 'round'; c.lineWidth = 26; c.strokeStyle = '#1a1418'; c.font = '900 176px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeText('$68,000', x, 470); txt(c, '$68,000', x, 470, 176, '#ff5a4a'); c.lineWidth = 16; c.font = '900 84px Montserrat'; c.strokeText('STUDENT DEBT', x, 620); txt(c, 'STUDENT DEBT', x, 620, 84, '#fff2e0'); } }) }), 0, 0, 0, boulder); }
const links = Array.from({ length: 9 }, () => { const m = add(new THREE.TorusGeometry(0.045, 0.014, 8, 18), mat(0x4a4a54, 0.35, 0.6), 0, 0, 0, hillG); m.scale.x = 1.35; return m; });

// ---------- macro props: the letter, the monitor ----------
const EZ = V(0, 1.22, -1.2), pa = live(1000, 1300), paper = new THREE.Group(); paper.position.copy(EZ); scene.add(paper); paper.visible = false;
{ const m = add(new THREE.PlaneGeometry(0.8, 1.04, 12, 16), mat(0xd4d4d4, 0.95, 0, { map: pa.t, side: THREE.DoubleSide, emissive: W0, emissiveMap: pa.t, emissiveIntensity: 0.12 }), 0, 0, 0, paper); const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 * (p.getX(i) / 0.4) ** 2 + 0.008 * Math.sin(p.getY(i) * 12)); m.geometry.computeVertexNormals();
  for (const s of [-1, 1]) { const sk = mat(0xf8f5ef, 0.8), ink = mat(0x141110, 0.9); add(new THREE.SphereGeometry(0.062, 24, 18), sk, s * 0.4, -0.3, 0.02, paper); add(new THREE.CapsuleGeometry(0.02, 0.07, 8, 14), sk, s * 0.352, -0.262, 0.075, paper).rotation.z = s * 1.1; add(new THREE.CapsuleGeometry(0.011, 0.6, 6, 12), ink, s * 0.5, -0.62, 0.02, paper).rotation.z = s * 0.3; } }
const stampR = { v: 0 };
function drawLetter({ hi = 0, stamp = 0, wipe = 0, zero = 0 }) { const k = [hi, stamp, wipe, zero].map((v) => Math.round(v * 40)).join(); if (k === pa.k) return; pa.k = k; const c = pa.c; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 1000, 1300); rr(c, 0, 0, 1000, 190, 0, '#2f5a9a'); txt(c, 'STUDENT LOAN CO.', 500, 100, 82, '#fff'); txt(c, 'Dear borrower,', 90, 270, 54, '#3a3430', 800, 'left'); c.fillStyle = '#c2baac'; for (const [y, w] of [[340, 800], [384, 690]]) c.fillRect(90, y, w, 16);
  txt(c, 'YOUR ENTIRE BALANCE', 500, 490, 62, '#5a5048', 800); if (hi > 0) { c.fillStyle = 'rgba(255,214,40,0.75)'; c.fillRect(110, 560, 780 * hi, 210); }
  txt(c, '$68,000', 500, 670, 196, '#c8202a'); if (wipe > 0) { c.fillStyle = '#fffaf0'; c.fillRect(80, 550, 860 * wipe, 236); if (zero > 0) { const z = backOut(clamp(zero)); c.save(); c.translate(500, 670); c.scale(z, z); txt(c, '$0', 0, 0, 230, '#1f9a48'); c.restore(); } }
  c.fillStyle = '#c2baac'; for (const [y, w] of [[850, 800], [894, 740], [938, 800], [982, 420]]) c.fillRect(90, y, w, 16); txt(c, 'Loan Services', 90, 1190, 50, '#5a5048', 800, 'left');
  if (stamp > 0) { const q = 1 + 1.4 * (1 - stamp); c.save(); c.globalAlpha = Math.min(1, stamp * 1.6); c.translate(520, 1000); c.rotate(-0.16); c.scale(q, q); rr(c, -400, -130, 800, 260, 34, 'rgba(232,255,236,0.94)'); c.lineWidth = 24; c.strokeStyle = '#1f9a48'; c.stroke(); txt(c, 'PAID IN FULL', 0, 10, 112, '#1f9a48'); c.restore(); } pa.t.needsUpdate = true; }
const eraser = add(rbox(0.13, 0.24, 0.07, 0.02), mat(0xff8fae, 0.7), 0, 0, 0.09, paper); add(rbox(0.134, 0.1, 0.074, 0.02), mat(0x3f7fb8, 0.6), 0, -0.08, 0, eraser); add(new THREE.SphereGeometry(0.075, 22, 16), mat(0xf8f5ef, 0.8), 0.04, -0.15, 0.02, eraser); add(new THREE.CapsuleGeometry(0.012, 0.7, 6, 12), mat(0x141110, 0.9), 0.2, -0.47, 0.03, eraser).rotation.z = 0.4;
const mo = live(1200, 900), moni = new THREE.Group(); moni.position.copy(EZ); officeG.add(moni); add(rbox(1.0, 0.78, 0.05, 0.02), mat(0x23262e, 0.35, 0.3), 0, 0, -0.03, moni); add(new THREE.PlaneGeometry(0.92, 0.69), new THREE.MeshBasicMaterial({ map: mo.t, color: new THREE.Color(0.88, 0.88, 0.9) }), 0, 0, 0.001, moni, false); add(rbox(0.12, 0.3, 0.05, 0.01), mat(0x23262e, 0.4), 0, -0.52, -0.04, moni);
function drawMon(n, who) { const k = [n, Math.round(who * 30)].join(); if (k === mo.k) return; mo.k = k; const c = mo.c; c.fillStyle = '#eef3fa'; c.fillRect(0, 0, 1200, 900); rr(c, 0, 0, 1200, 130, 0, '#2f5a9a'); txt(c, 'PAYMENT RECEIVED', 600, 70, 82, '#fff'); rr(c, 60, 180, 1080, 290, 34, '#fff'); txt(c, 'AMOUNT PAID', 600, 245, 54, '#6a7488', 800); txt(c, '$' + n.toLocaleString('en-US'), 600, 370, 176, '#1f9a48'); if (who > 0) { const z = backOut(who); c.save(); c.translate(600, 670); c.scale(z, z); rr(c, -540, -140, 1080, 280, 34, '#ffe9a8'); c.lineWidth = 14; c.strokeStyle = '#e8a01e'; c.stroke(); txt(c, 'PAID BY:', 0, -66, 62, '#7a5a1a', 800); txt(c, 'FAMILY MEMBER', 0, 40, 112, '#3a2a10'); c.restore(); } mo.t.needsUpdate = true; }
// the shift clock: years fly by
const yr = live(900, 1000), clockC = new THREE.Group(); clockC.position.copy(EZ); facG.add(clockC); add(rbox(0.8, 0.88, 0.07, 0.03), mat(0x4a6a80, 0.4, 0.3), 0, 0, -0.04, clockC); add(new THREE.PlaneGeometry(0.72, 0.8), mat(0xdcdcdc, 0.9, 0, { map: yr.t, emissive: W0, emissiveMap: yr.t, emissiveIntensity: 0.12 }), 0, 0, 0.001, clockC, false);
function drawYears(n) { const k = String(n); if (k === yr.k) return; yr.k = k; const c = yr.c; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 900, 1000); rr(c, 0, 0, 900, 200, 0, '#c8302a'); txt(c, 'YEARS WORKED', 450, 106, 92, '#fff'); txt(c, String(n), 450, 510, 460, '#23262e'); c.strokeStyle = '#3a4a5a'; c.lineWidth = 14; for (let i = 0; i < Math.floor(n / 5); i++) { const x = 90 + (i % 8) * 96, y = 800; for (let q = 0; q < 4; q++) { c.beginPath(); c.moveTo(x + q * 16, y); c.lineTo(x + q * 16, y + 110); c.stroke(); } c.beginPath(); c.moveTo(x - 12, y + 92); c.lineTo(x + 60, y + 16); c.stroke(); } yr.t.needsUpdate = true; }

// ---------- props that act ----------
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
const RAW0 = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'], RAW = [];
for (const w of RAW0) { if (/^[,-]/.test(w[0]) && RAW.length) { const p = RAW.at(-1); p[0] += w[0]; p[2] = w[2]; } else RAW.push([...w]); }      // "$68" + ",000", "Harley" + "-Davidson"
const FIX = { 'off,': 'off.', 'future,': 'future.', 'working,': 'working.' };      // sentence ends, as in the script
const WORDS = RAW.map((w) => [FIX[w[0]] ?? w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const PZ = -1.2, macro = (y0, z0, y1, z1, ly, fov = 42, lyB) => mv([-0.1, y0, z0], [0.05, y1, z1], [0, ly, PZ], fov, [0, ly, PZ], 0.004, lyB !== undefined ? [0, lyB, PZ] : undefined);
// the bike: [x, z, turn]; the rider sits on the saddle
const BZ = -1.75, saddle = (x, z, r) => [x - 0.22 * Math.cos(r), z + 0.22 * Math.sin(r) - 0.02];
const rider = (id, x, z, r, ps) => { const X = typeof x === 'function' ? (tl, t) => saddle(x(tl, t), z, r)[0] : saddle(x, z, r)[0]; return [id, X, saddle(0, z, r)[1], (tl, t) => ({ arms: 'ride', sit: true, ...R(ps, tl, t) }), 0.075]; };
const BUILD = ['frame', 'wheels', 'engine', 'pipes', 'fenders', 'tank', 'seat', 'bars'];
const cheer = [P('g2', -1.35, { expr: 'laugh', arms: 'up', bob: true }, -2.9), P('g4', 1.4, { expr: 'laugh', arms: 'up', bob: true }, -2.9)];

const SHOTS = [
  // ================= HOOK
  // "I thought someone had made a mistake"
  S(0, 'apt', null, mv([-0.12, 1.24, 0.35], [0.1, 1.17, -0.1], [0, 1.02, Z0], 40, [0, 1.1, Z0]), [P('kid', 0, (tl, t) => ({ expr: t < 0.55 ? 'confused' : 'shock', gazeY: t < 0.95 ? 0.9 : 0, gaze: 0, arms: 'hold', prop: 'letter', talk: true }))]),
  // "when I received a letter saying my entire"
  S(1.34, 'apt', 'push', macro(1.34, 0.95, 1.28, 0.62, 1.16, 43, 1.18), [], { paper: (t) => ({ hi: 0 }), pIn: 1.34 }),
  // "$68,000 student loan balance"
  S(3.22, 'apt', 'zoom', macro(1.24, 0.62, 1.21, 0.42, 1.12, 43), [], { paper: (t) => ({ hi: easeOut(seg(t, 3.4, 3.95)) }) }),
  // "had been paid off."  - the stamp
  S(5.44, 'apt', 'pull', macro(1.14, 0.75, 1.12, 0.55, 1.02, 43), [], { paper: (t) => ({ hi: 1, stamp: seg(t, 5.9, 6.02) }), stampAt: 6.02 }),
  // "But when I called the loan company,"
  S(6.46, 'apt', 'pull', on(-0.1, Z0, HA, 2.3, 1.75, 0.12, 36), [P('kid', -0.1, (tl, t) => ({ expr: 'confused', arms: 'call', gaze: 0.8, talk: t > 6.9 }))]),
  // "they confirmed that a family member"
  S(7.84, 'office', 'whip 1', mv([-0.28, 1.4, 0.3], [0.02, 1.32, -0.15], [0.02, 1.2, -2.7], 46, [0, 1.15, -2.7]), [P('agent', 0, (tl, t) => ({ expr: t > 8.6 ? 'laugh' : 'grin', talk: true, arms: t > 8.55 ? 'heart' : 'down', gaze: -0.3 }), -2.75), P('agent2', () => -1.75, { expr: 'neutral', talk: true, arms: 'down', gaze: 1 }, -2.85)]),
  // "had paid every single dollar."
  S(9.2, 'office', 'push', macro(1.3, 1.25, 1.24, 1.0, 1.14, 43), [], { mon: (t) => [Math.round(68000 * easeOut(seg(t, 9.3, 10.4)) / 10) * 10, seg(t, 10.46, 10.72)] }),
  // "I immediately knew"
  S(10.98, 'apt', 'pull', on(0, Z0, HA, 2.05, 1.5, 0.1, 34), [P('kid', 0, (tl, t) => ({ expr: t < 11.5 ? 'full0' : 'cry', arms: 'call', gaze: t < 11.5 ? 0.6 : 0 }))]),
  // "it was my dad."
  S(11.94, 'home', 'zoom', on(0, Z0, HA, 1.85, 1.5, 0.05, 36), [P('dad', 0, (tl, t) => ({ expr: 'content', arms: t > 12.2 ? 'wave' : 'down', bob: true }))], { stars: [0, 1.15, -2.0, 12.3] }),
  // ================= BUILD: who dad is
  // "He's always been supportive,"
  S(12.76, 'grad', 'pull', mv([-0.3, 1.4, 1.0], [0.08, 1.34, 0.6], [0, 1.18, -2.1], 48, [0, 1.1, -2.1]), [P('kidG', 0.42, { expr: 'laugh', arms: 'up', gaze: -1, bob: true }, -2.15), P('dadG', -0.4, { expr: 'laugh', arms: 'hold', gaze: 1, bob: true }, -2.05), ...cheer], { conf: 12.8, kidS: [-0.4, 0.74, -1.98] }),
  // "but he never had much money."
  S(13.9, 'home', 'push', on(0, Z0, HA, 2.05, 1.6, 0.1, 37), [P('dad', 0, (tl, t) => ({ expr: t < 14.5 ? 'neutral' : 'awkward', gazeY: t < 14.6 ? 1 : 0, arms: 'hold', prop: 'wallet' }))], { moth: [0, 0.86, -1.8, 14.3] }),
  // "He's 61, works maintenance"
  S(15.28, 'fac', 'pull', mv([-0.35, 1.45, 1.3], [0.05, 1.36, 0.75], [0, 1.22, -2.2], 48, [0, 1.1, -2.1]), [P('dadW', 0.3, (tl, t) => ({ expr: 'grin', arms: 'mug', prop: 'wrench', gaze: -0.4, bob: true }), -2.05)]),
  // "at a factory,"
  S(16.62, 'fac', 'push', mv([-0.55, 1.36, -0.35], [-0.42, 1.3, -0.6], [-0.5, 1.2, -2.3], 46, [-0.5, 1.2, -2.3]), [P('dadW', -0.42, (tl, t) => ({ expr: 'squint', arms: 'side', gaze: -1, gazeY: 0, sweat: true, bob: true }), -2.3)], { spark: [-0.86, 1.15, -2.5] }),
  // "and has spent most of his life working hard"  - young, middle, old, same machine
  S(17.52, 'fac', 'pull', mv([-0.2, 1.3, 0.55], [0.1, 1.24, 0.1], [0, 1.1, -2.0], 43, [0, 1.1, -2.0]), ['dadYW', 'dadMW', 'dadW'].map((id, i) => P(id, 0, (tl, t) => { const k = flip(t, 17.52, 0.52, 3); return { hide: k !== i, pop: i ? 0.9 + 0.1 * backOut(seg(t, 17.52 + i * 0.52, 17.72 + i * 0.52)) : 1, expr: ['grin', 'squint', 'tired'][i], arms: 'mug', prop: 'wrench', work: 13, bob: true, sweat: i > 0 }; }, -2.0)), { ages: 1 }),
  // "just to get by."
  S(19.12, 'home', 'push', mv([-0.1, 1.2, -0.3], [0.06, 1.15, -0.55], [0, 1.02, Z0], 45, [0, 1.0, Z0]), [P('dad', 0, (tl, t) => ({ expr: 'tired', gazeY: 1, arms: 'hold' }))], { jar: [0, 0.78, -1.72, 19.5] }),
  // "When I called him crying"
  S(20.08, 'apt', 'pull', on(-0.05, Z0, HA, 2.15, 1.65, 0.12, 36), [P('kid', -0.05, (tl, t) => ({ expr: 'cry', tears: true, arms: 'call', talk: true, gaze: 0.3 }))], { mood: 'night' }),
  // "and asked if he had really paid off my loans,"
  S(21.1, 'apt', 'push', on(0, Z0, HA + 0.01, 1.6, 1.22, 0.05, 34, 0.0), [P('kid', 0, (tl, t) => ({ expr: 'cry', tears: true, arms: 'call', talk: t < 22.95, gaze: 0 }))], { mood: 'night' }),
  // "he acted like it was nothing."
  S(23.16, 'home', 'whip 1', on(0.1, Z0, HA, 2.25, 1.75, 0.12, 37), [P('dad', 0.1, (tl, t) => ({ expr: t < 23.8 ? 'neutral' : 'content', arms: t > 23.7 ? 'shrug' : 'call', gaze: -0.6 }))]),
  // "He simply told me not to worry"
  S(24.4, 'home', 'push', on(0, Z0, HA, 1.75, 1.35, 0.06, 35, 0.0), [P('dad', 0, (tl, t) => ({ expr: 'content', arms: 'call', talk: true, gaze: -0.3 }))]),
  // "and to focus on building my future."
  S(25.66, 'hill', 'pull', mv([-0.35, 1.5, 1.7], [0.1, 1.42, 1.25], [0.12, 1.16, Z0], 49, [0, 1.1, Z0]), [P('kid', (tl) => -0.68 + 0.26 * tl, (tl, t) => ({ expr: 'grin', gaze: 1, walk: true, arms: 'down', bob: true }))], { post: [0.5, -2.3] }),
  // "But a few weeks later,"
  S(27.36, 'drv', 'pull', mv([-0.6, 1.4, 1.4], [-0.1, 1.32, 1.0], [-0.35, 1.12, Z0], 47, [-0.3, 1.1, Z0]), [P('kidJ', (tl) => -1.0 + 0.62 * tl, (tl, t) => ({ expr: 'grin', gaze: 1, walk: true, arms: 'wave', bob: true }))]),
  // "I discovered"  - the garage is wrong
  S(28.5, 'gar', 'push', mv([0.5, 1.5, 1.25], [0.12, 1.42, 0.85], [0.1, 1.02, -2.1], 50, [0, 1.0, -2.2]), [P('kidJ', 0.55, (tl, t) => ({ expr: 'confused', gaze: -1, gazeY: 0.7, arms: 'down' }), -2.45)], { gone: 1 }),
  // "how he actually got the money."  - down to the empty outline
  S(29.3, 'gar', 'push', mv([0.25, 1.95, 1.35], [0.0, 1.85, 0.75], [0.05, 0.3, -1.9], 52, [0, 0.0, -1.75], 0.004, [0, 0.12, -1.8]), [], { gone: 1 }),
  // ================= EXPLANATION: what he sold
  // "My dad had secretly sold"
  S(30.88, 'drv', 'pull', mv([-0.2, 1.38, 1.3], [0.08, 1.3, 0.9], [-0.05, 1.06, -2.0], 48, [0, 1.1, -2.0]), [P('dad', -0.48, (tl, t) => ({ expr: 'content', gaze: 1, arms: 'shake' }), -1.95), P('buyer', 0.5, (tl, t) => ({ expr: 'grin', gaze: -1, arms: 'shakeL', talk: true }), -1.95)], { bike: [0.05, -2.95, -0.12], cashAt: 31.5 }),
  // "his Harley-Davidson motorcycle."
  S(32.24, 'gar', 'zoom', mv([1.5, 0.95, 1.3], [1.1, 0.88, 1.0], [0.2, 0.54, BZ], 49, [0.2, 0.6, BZ + 0.3]), [], { bike: [0, BZ, -0.62], stars: [0.35, 0.75, -1.2, 32.6], stars2: 33.4 }),
  // "Not just any motorcycle,"  - close along the chrome
  S(34.02, 'gar', 'push', mv([-0.75, 0.62, -0.25], [0.5, 0.74, -0.22], [-0.6, 0.4, BZ], 46, [0, 0.45, BZ + 0.15], 0.004, [0.42, 0.6, BZ]), [], { bike: [0, BZ, 0] }),
  // "but the one he'd spent years restoring"  - part by part
  S(35.28, 'gar', 'pull', mv([-0.35, 1.2, 2.35], [0.2, 1.1, 1.95], [0.0, 0.72, BZ], 53, [0, 0.7, BZ]), [P('dadY', -0.18, (tl, t) => ({ expr: 'grin', gazeY: 1, arms: 'mug', prop: 'wrench', work: 15, bob: true }), -2.35)], { bike: [0, BZ, -0.42], build: [35.34, 0.185] }),
  // "even before I was born."
  S(36.98, 'gar', 'push', mv([-0.2, 1.4, 1.75], [0.05, 1.3, 1.3], [0.02, 0.98, -2.2], 48, [0, 1.1, -2.2]), [P('dadY', -0.42, { expr: 'laugh', gaze: 1, arms: 'hold', prop: 'rag' }, -2.25), P('mom', () => 0.5, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: 'hold', bob: true }), -2.25)], { bike: [-0.22, -1.6, -0.35], heart: [0.5, 0.98, -2.1, 37.7] }),
  // "He always called it his"
  S(38.42, 'road', 'pull', mv([-0.5, 1.08, 2.3], [0.1, 1.0, 2.0], [0.02, 0.8, BZ], 53, [0, 0.9, BZ]), [rider('dadR', 0, BZ, -0.4, (tl, t) => ({ expr: 'laugh', gaze: 0.8, bob: false }))], { bike: [0, BZ, -0.4], ride: 1 }),
  // "retirement ride."  - the plate
  S(39.26, 'road', 'push', mv([-1.72, 0.56, -1.25], [-1.5, 0.45, -1.52], [-0.9, 0.34, BZ], 46, [-0.93, 0.32, BZ], 0.003), [rider('dadR', 0, BZ, 0, { expr: 'laugh', gaze: 1 })], { bike: [0, BZ, 0], ride: 1 }),
  // "It was the one thing he'd been saving for himself"
  S(40.26, 'gar', 'pull', mv([-0.4, 1.28, 2.3], [0.1, 1.2, 1.85], [0, 0.82, -1.9], 52, [0, 1.0, -2.1]), [P('dad', -0.1, (tl, t) => ({ expr: 'content', gazeY: 1, gaze: 0.5 * Math.sin(t * 3), arms: 'mug', prop: 'rag', work: 9 }), -2.25)], { bike: [0, -1.65, -0.42], stars: [0.3, 0.75, -1.4, 41.2] }),
  // "after decades of working."
  S(42.12, 'fac', 'push', macro(1.34, 1.05, 1.27, 0.72, 1.14, 43), [], { years: (t) => Math.round(1 + 41 * easeInOut(seg(t, 42.2, 43.3))) }),
  // "And he sold it"  - it rides away
  S(43.88, 'drv', 'whip 1', mv([-0.35, 1.3, 1.6], [-0.1, 1.24, 1.35], [-0.1, 0.98, -2.0], 49, [-0.4, 1.1, -2.0], 0.006, [-0.62, 1.0, -2.0]), [P('dad', -0.72, (tl, t) => ({ expr: 'sad', gaze: 1, arms: t > 44.4 ? 'wave' : 'down' }), -2.0), rider('buyerH', (tl) => 0.35 + 2.1 * tl * tl, -2.5, 0, { expr: 'grin', gaze: 1 })], { bike: [(tl) => 0.35 + 2.1 * tl * tl, -2.5, 0], ride: 0.4 }),
  // "to erase my student debt."
  S(44.94, 'apt', 'push', macro(1.3, 0.75, 1.26, 0.45, 1.16, 43), [], { paper: (t) => ({ hi: 1, wipe: easeInOut(seg(t, 45.0, 45.75)), zero: seg(t, 45.8, 46.05) }), erase: [45.0, 45.75] }),
  // "The bike was apparently"
  S(46.62, 'gar', 'pull', mv([0.75, 1.5, 0.35], [0.6, 1.46, -0.2], [0.42, 1.36, -2.9], 48, [0.4, 1.3, -2.8]), [P('dad', 0.1, (tl, t) => ({ expr: 'content', gaze: 1, gazeY: -0.9, arms: 'down' }), -2.55)], { gone: 1 }),
  // "his biggest personal dream,"  - into the map, onto the road
  S(47.5, 'road', 'push', mv([2.75, 0.98, -0.75], [2.15, 0.94, -1.0], [0.1, 0.86, BZ], 47, [0.3, 0.9, BZ]), [rider('dadR', 0, BZ, 0, (tl, t) => ({ expr: 'laugh', gaze: 0, arms: 'hold' }))], { bike: [0, BZ, 0], ride: 1 }),
  // "and now it was gone"
  S(48.98, 'gar', 'pull', mv([-0.15, 1.3, 2.2], [0.08, 1.22, 1.8], [0, 0.84, -1.95], 52, [0, 1.0, -2.1]), [P('dad', -0.05, (tl, t) => ({ expr: t < 49.82 ? 'content' : 'sad', gazeY: 0.9, arms: 'down' }), -2.3)], { bike: [0, -1.65, -0.42], vanish: 49.84, gone: 49.84 }),
  // "because he wanted me to have"
  S(50.12, 'home', 'push', on(0, Z0, HA, 1.95, 1.5, 0.1, 36), [P('dad', 0, (tl, t) => ({ expr: 'content', gazeY: 1, arms: 'hold', prop: 'photo' }))]),
  // "a better financial future."
  S(51.2, 'hill', 'pull', mv([-0.3, 1.4, 1.2], [0.1, 1.34, 0.75], [0.12, 1.2, Z0], 46, [0, 1.1, Z0]), [P('kidF', -0.2, (tl, t) => ({ expr: 'laugh', arms: t > 51.5 ? 'raise' : 'down', prop: 'keys', gaze: 0.5, bob: true }))], { post: [0.5, -2.3], stars: [0.25, 1.2, -1.95, 51.6] }),
  // "I felt incredibly guilty."
  S(52.54, 'apt', 'push', on(0, Z0, HA, 1.85, 1.3, 0.05, 35, 0.0), [P('kid', 0, (tl, t) => ({ expr: 'cry', tears: t > 53.4, gazeY: 1, arms: t > 53.3 ? 'cheeks' : 'down' }))], { mood: 'night' }),
  // "I was finally free from"  - the chain snaps
  S(54.22, 'hill', 'pull', mv([-0.05, 1.24, 2.3], [0.15, 1.16, 1.95], [0.14, 0.8, Z0], 52, [0, 0.9, Z0]), [P('kid', -0.48, (tl, t) => ({ expr: t > 54.95 ? 'laugh' : 'tired', arms: t > 54.95 ? 'up' : 'down', gaze: t > 54.95 ? 0 : 0.8, bob: t > 54.95 }))], { rock: [() => 0.5, -1.95], snap: 54.95, stars: [-0.1, 0.45, -1.8, 54.95] }),
  // "$68,000 of debt,"  - and rolls out of his life
  S(55.52, 'hill', 'zoom', mv([0.3, 0.95, 0.8], [0.46, 0.92, 1.05], [0.46, 0.58, Z0], 47, [0.5, 0.6, -1.5], 0.005, [0.6, 0.8, Z0]), [P('kid', () => 0.45, { expr: 'laugh', arms: 'up', bob: true }, -2.9, (tl, t) => -0.85 * (1 - easeOut(seg(t, 56.42, 56.75))))], { rock: [(t) => 0.5 + 2.6 * Math.max(0, t - 56.35) ** 2, -1.95], cut: 1 }),
  // "but my dad had given up"
  S(57.26, 'gar', 'pull', mv([-0.3, 1.36, 1.85], [0.05, 1.28, 1.35], [0, 0.98, -1.8], 48, [0, 1.0, -1.8]), [P('dad', 0, (tl, t) => ({ expr: 'sad', gazeY: 0.9, arms: 'down', sit: true }), -1.8, 0.04)], { gone: 1, stool: [0, -1.8] }),
  // "something he'd dreamed about for years."  - hands on bars that aren't there
  S(58.42, 'gar', 'push', mv([-0.18, 1.22, 0.15], [0.06, 1.18, -0.2], [0.03, 1.05, -1.8], 45, [0, 1.1, -1.8]), [P('dad', 0, (tl, t) => ({ expr: t < 59.75 ? 'content' : 'sad', arms: t < 59.9 ? 'clap' : 'down', gaze: 0, gazeY: t < 59.75 ? 0 : 1, sit: true }), -1.8, (tl, t) => 0.04 + (t < 59.75 ? 0.006 * Math.sin(t * 24) : 0))], { gone: 1, stool: [0, -1.8] }),
  // ================= PAYOFF
  // "My dad might not want the motorcycle back."
  S(60.68, 'drv', 'pull', mv([-0.2, 1.36, 2.0], [0.0, 1.3, 1.65], [-0.05, 0.94, -2.0], 51, [0, 1.1, -2.0]), [P('kidJ', () => 0.6, { expr: 'grin', gaze: -1, arms: 'side', talk: false, bob: true }, -2.3), P('dad', () => -0.6, (tl, t) => ({ expr: 'full0', gaze: 1, arms: 'down' }), -2.3)], { bike: [-0.18, -1.7, -0.42], bow: 1, stars: [0.1, 0.9, -1.4, 60.9] }),
  S(61.76, 'drv', 'push', on(-0.4, -2.0, HA, 1.8, 1.4, 0.06, 36), [P('dad', -0.4, (tl, t) => ({ expr: 'content', gaze: 0.9 * Math.sin((t - 61.7) * 9) * (t < 62.5 ? 1 : 0) + (t < 62.5 ? 0 : 0.8), arms: t > 61.9 ? 'wave' : 'down' }), -2.0)]),
  // "He might simply want to see his child succeed"
  S(62.94, 'grad', 'pull', mv([-0.28, 1.4, 1.05], [0.06, 1.33, 0.6], [0, 1.16, -2.1], 47, [0, 1.1, -2.1]), [P('dadG', -0.36, (tl, t) => ({ expr: 'content', tears: t > 64.0, gaze: 1, arms: 'side', bob: true }), -2.1), P('kidG', 0.36, { expr: 'laugh', gaze: -1, arms: 'up', bob: true }, -2.12), ...cheer], { conf: 64.2 }),
  // "without carrying that financial burden."  - they push it away together
  S(64.7, 'hill', 'push', mv([-0.1, 1.4, 2.3], [-0.3, 1.32, 1.25], [0.0, 0.98, Z0], 51, [-0.2, 1.1, Z0], 0.006, [-0.42, 1.06, Z0]), [P('dad', (tl) => -0.86 + 0.2 * Math.min(tl, 0.85), (tl, t) => ({ expr: t < 65.5 ? 'squint' : 'content', gaze: 1, arms: t < 65.5 ? 'push' : 'side', walk: t < 65.5 }), -2.02), P('kid', (tl) => -0.3 + 0.2 * Math.min(tl, 0.85), (tl, t) => ({ expr: t < 65.5 ? 'squint' : 'laugh', gaze: t < 65.5 ? 1 : -0.6, arms: t < 65.5 ? 'push' : 'up', walk: t < 65.5 }), -1.98)], { rock: [(t) => 0.56 + 0.2 * Math.min(t - 64.7, 0.8) + 2.4 * Math.max(0, t - 65.5) ** 2, -1.95], cut: 1, stars: [-0.4, 1.3, -1.9, 65.7] }),
];
export const total = 4016 / 60;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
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
const heartTex = canvasTex(128, 128, (c) => { txt(c, '\u2665', 64, 70, 120, '#ff4a6a'); });
const hearts = Array.from({ length: 5 }, () => { const m = add(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshBasicMaterial({ map: heartTex, alphaTest: 0.4 }), 0, 0, 0, scene, false); m.visible = false; return m; });
const moth = new THREE.Group(); scene.add(moth); moth.visible = false; const wingM = new THREE.MeshBasicMaterial({ color: 0xd8c8a8, side: THREE.DoubleSide }), wings = [-1, 1].map((s) => { const g = new THREE.Group(); moth.add(g); const w = add(new THREE.CircleGeometry(0.045, 16), wingM, s * 0.04, 0.01, 0, g, false); w.scale.set(1, 0.75, 1); return g; }); add(new THREE.CapsuleGeometry(0.008, 0.045, 6, 8), mat(0x6a5a44, 0.8), 0, 0, 0, moth, false);
const sparks = Array.from({ length: 16 }, () => { const m = add(new THREE.BoxGeometry(0.03, 0.007, 0.007), glow(4, 2.2, 0.6), 0, 0, 0, scene, false); m.visible = false; return m; });
const bills = Array.from({ length: 6 }, () => { const m = add(new THREE.PlaneGeometry(0.2, 0.095), mat(0xffffff, 0.8, 0, { side: THREE.DoubleSide, map: canvasTex(256, 120, (c, w, h) => { c.fillStyle = '#8ac07a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3f7a45'; c.lineWidth = 9; c.strokeRect(9, 9, w - 18, h - 18); txt(c, '$', w / 2, h / 2 + 4, 80, '#2f6a38'); }) }), 0, 0, 0, scene, false); m.visible = false; return m; });
const ageT = ['20', '40', '61'].map((s) => { const m = sign(facG, 0.62, 0.3, 620, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 60, '#ffc02e'); c.lineWidth = 16; c.strokeStyle = '#23262e'; c.stroke(); txt(c, 'AGE ' + s, w / 2, h / 2 + 6, 150, '#23262e'); }, 0, 1.76, -2.05); m.visible = false; return m; });
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  const night = s.mood === 'night', tl = t - s.t0;
  aptW.d.visible = !night; aptW.n.visible = night; homeW.d.visible = true; homeW.n.visible = false;
  gearG.forEach(([m, v]) => { m.rotation.z = t * v * 1.4; });
  paper.visible = !!s.paper; if (s.paper) { const o = s.paper(t); drawLetter(o); const q = s.pIn !== undefined ? 1 - easeOut(seg(t, s.pIn, s.pIn + 0.45)) : 0, h = s.stampAt ? spring(t, s.stampAt, 8, 10) : 0; paper.position.set(0.012 * Math.sin(t * 1.9), EZ.y - 0.35 * q + 0.008 * Math.sin(t * 2.3), EZ.z - 0.05 * h); paper.rotation.set(-0.05 - 0.05 * h, 0.05 * Math.sin(t * 1.4), 0.02 * Math.sin(t * 1.1) + 0.25 * q); }
  eraser.visible = !!s.erase && t < s.erase[1] + 0.35; if (eraser.visible) { const k = easeInOut(seg(t, ...s.erase)), o = easeOut(seg(t, s.erase[1], s.erase[1] + 0.35)); eraser.position.set(-0.32 + 0.66 * k + 0.35 * o, -0.02 + 0.055 * Math.sin(k * 26) - 0.5 * o, 0.085); }
  moni.visible = !!s.mon; if (s.mon) drawMon(...s.mon(t)); clockC.visible = !!s.years; if (s.years) drawYears(s.years(t));
  ageT.forEach((m, i) => { m.visible = !!s.ages && flip(t, 17.52, 0.52, 3) === i; if (m.visible) { const k = i ? backOut(seg(t, 17.52 + i * 0.52, 17.72 + i * 0.52)) : 1; m.scale.set(1, Math.max(0.02, k), 1); } });
  jar.visible = !!s.jar; coin.visible = false; if (s.jar) { const [x, y, z, a] = s.jar; jar.position.set(x, y, z); jar.rotation.y = 0.06 * Math.sin(t * 2); const q = t - a + 0.32; if (q > 0 && q < 0.34) { coin.visible = true; const u = q / 0.34; coin.position.set(x + 0.36 * (1 - u), y + 0.17 + 0.22 * (1 - u) + 0.3 * u * (1 - u), z + 0.06); coin.rotation.z = q * 9; } }
  // the bike
  const B = s.bike, gone0 = s.vanish !== undefined && t >= s.vanish; bike.visible = !!B && !(gone0 && t > s.vanish + 0.16);
  if (bike.visible) { const x = R(B[0], tl, t); bike.position.set(x, s.ride ? 0.005 * Math.abs(Math.sin(t * 19)) : 0, B[1]); bike.rotation.set(0, B[2], 0); bike.scale.setScalar(gone0 ? Math.max(0.01, 1 - easeOut(seg(t, s.vanish, s.vanish + 0.16))) : 1); legR.visible = !!s.ride; bow.visible = !!s.bow;
    BUILD.forEach((k, i) => { const g = BP[k]; if (!s.build) { g.visible = true; g.scale.setScalar(1); g.position.y = 0; return; } const a = s.build[0] + i * s.build[1], q = seg(t, a, a + 0.2); g.visible = i === 0 || q > 0; g.scale.setScalar(1); g.position.y = i === 0 ? 0 : 0.42 * (1 - easeOut(q)); });
    const roll = s.ride ? (s.ride === 1 ? 7 * t : x - 0.35) : 0; wheels.forEach(([w, r]) => { w.rotation.z = -roll / r; }); }
  scroll.forEach((g) => { const sp = g.userData.sp; g.position.x = -((7 * t) % sp); });
  gone.visible = s.gone !== undefined && t >= s.gone; stool.visible = seatL.visible = !!s.stool; if (s.stool) { stool.position.set(s.stool[0], 0, s.stool[1]); seatL.position.set(s.stool[0], 0, s.stool[1]); }
  saleS.visible = s.cashAt !== undefined; if (saleS.visible) saleS.position.set(-0.02, 1.62, -3.5);
  kidSgn.visible = !!s.kidS; if (s.kidS) { kidSgn.position.set(s.kidS[0], s.kidS[1] + 0.02 * Math.abs(Math.sin(t * 7)), s.kidS[2]); kidSgn.rotation.z = 0.05 * Math.sin(t * 7); }
  post.visible = !!s.post; if (s.post) { post.position.set(s.post[0], 0, s.post[1]); post.rotation.y = -0.1; post.scale.setScalar(0.78); }
  boulder.visible = !!s.rock; if (s.rock) { const x = s.rock[0](t), x0 = s.rock[0](s.t0); boulder.position.set(x, 0.55, s.rock[1]); boulder.rotation.set(0, 0, -(x - x0) / 0.56); }
  links.forEach((m, i) => { m.visible = !!s.rock && !s.cut; if (!m.visible) return; const u = (i + 0.5) / 9, q = Math.max(0, t - s.snap), sd = i < 5 ? -1 : 1; const x = lerp(-0.4, 0.06, u) + sd * q * (0.5 + 0.5 * hash(i)), y = 0.09 - 0.05 * Math.sin(Math.PI * u) + 0.03 + q * (2.2 + hash(i * 3)) - 5 * q * q; m.position.set(x, Math.max(0.03, y), -1.72); m.rotation.set(i % 2 ? 1.2 : 0.2, 0, q * (6 + i)); });
  // little actors
  moth.visible = !!s.moth && t > s.moth[3]; if (moth.visible) { const q = t - s.moth[3]; moth.position.set(s.moth[0] + 0.16 * Math.sin(q * 5) + 0.22 * q, s.moth[1] + 0.62 * easeOut(clamp(q / 0.9)) + 0.03 * Math.sin(q * 13), s.moth[2] + 0.12); wings.forEach((g, i) => { g.rotation.y = (i ? -1 : 1) * (0.2 + 1.0 * Math.abs(Math.sin(q * 30))); }); }
  sparks.forEach((m, i) => { m.visible = !!s.spark; if (!s.spark) return; const k = (t * 2.6 + hash(i)) % 1, a = 2.0 + 2.4 * hash(i * 3), v = 0.5 + 0.5 * hash(i * 7); m.position.set(s.spark[0] + Math.cos(a) * v * k, s.spark[1] + Math.sin(a) * v * k - 0.7 * k * k, s.spark[2] + 0.2 * k); m.rotation.z = a; m.scale.setScalar(Math.max(0.01, 1.3 * (1 - k))); });
  bills.forEach((m, i) => { const q = s.cashAt !== undefined ? t - s.cashAt - i * 0.07 : -1; m.visible = q > 0; if (q <= 0) return; const k = easeInOut(clamp(q / 0.5)); m.position.set(lerp(0.24, -0.22, k), 0.86 + 0.2 * Math.sin(Math.PI * k) + 0.012 * i, -1.78 + 0.004 * i); m.rotation.set(0.1, 0, 0.5 * Math.sin(k * 5 + i)); });
  hearts.forEach((m, i) => { const h = s.heart, q = h ? t - h[3] - i * 0.09 : -1; m.visible = q > 0 && q < 0.95; if (!m.visible) return; m.position.set(h[0] + 0.3 * (hash(i * 3) - 0.5) + 0.03 * Math.sin(q * 9 + i), h[1] - 0.2 + 0.75 * easeOut(clamp(q)), h[2] + 0.05); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.95)))); });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, t1 = st && s.stars2 && t >= s.stars2 ? s.stars2 : st?.[3], q = st ? t - t1 - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.vanish !== undefined) { const q = t - s.vanish; if (q > 0 && q < 0.6) { const k = easeOut(q / 0.6), a = i / 12 * 6.283; m.visible = true; m.position.set(Math.cos(a) * (0.35 + 0.5 * k), 0.5 + Math.sin(a) * (0.2 + 0.25 * k), -1.35); m.scale.setScalar(0.9 + 0.9 * k); m.material.opacity = 0.85 * (1 - k); } }
    if (s.ride === 0.4) { const k = (t * 1.8 + i / 12) % 1, x = R(B[0], tl, t); m.visible = true; m.position.set(x - 0.9 - 0.5 * k, 0.16 + 0.3 * k, -2.3); m.scale.setScalar(0.25 + 0.7 * k); m.material.opacity = 0.4 * (1 - k); } });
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
const KEYWORDS = new Set(['mistake', 'letter', '$68,000', 'paid', 'called', 'company', 'confirmed', 'family', 'every', 'single', 'dad', 'supportive', 'never', 'money', '61', 'factory', 'life', 'hard', 'get', 'crying', 'really', 'loans', 'nothing', 'worry', 'future', 'weeks', 'discovered', 'actually', 'secretly', 'harley-davidson', 'motorcycle', 'any', 'years', 'born', 'retirement', 'himself', 'decades', 'sold', 'erase', 'debt', 'biggest', 'dream', 'gone', 'better', 'guilty', 'free', 'given', 'dreamed', 'not', 'back', 'child', 'succeed', 'without', 'burden']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'$,-]/g, '').replace(/,$/, ''); w.hi = w[3] === 'b' || (!hit && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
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
