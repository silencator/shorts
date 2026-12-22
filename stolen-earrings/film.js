// The stolen earrings - 2D code-drawn characters in nine small 3D worlds.
// Contract for render.mjs: window.total, window.renderAt(t, n). Every frame is a pure function of t.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { W, H, clamp, lerp, seg, smooth, easeInOut, easeOut, spring, backOut, halton, hash } from './lib.js';
import { drawChar, CAST, CW, CH, earring2d } from './characters.js';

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
const mugEar = earring2d;
const mug = (id, p, w = CW, h = CH) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); return cv; };
const glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
const goldM = mat(0xe2b04a, 0.28, 0.65);
const emerald = new THREE.MeshPhysicalMaterial({ color: 0x0fae7c, roughness: 0.08, clearcoat: 1, emissive: 0x0a8a60, emissiveIntensity: 0.55, flatShading: true });
// the heirloom in 3D: gold hook, pearl, emerald drop. y = top of the hook
function earring(g, x, y, z, s = 1) { const e = new THREE.Group(); e.position.set(x, y, z); e.scale.setScalar(s); g.add(e);
  add(new THREE.TorusGeometry(0.011, 0.0022, 8, 24, 4.4), goldM, 0, -0.008, 0, e).rotation.z = -0.6; add(new THREE.SphereGeometry(0.0115, 20, 14), new THREE.MeshPhysicalMaterial({ color: 0xfff8ea, roughness: 0.2, clearcoat: 1 }), 0, -0.029, 0, e);
  const pts = [[0, 0.036], [0.007, 0.026], [0.016, 0.009], [0.0205, -0.008], [0.017, -0.023], [0.009, -0.03], [0, -0.032]].map(([a, b]) => new THREE.Vector2(a, b)); const d = add(new THREE.LatheGeometry(pts, 9), emerald, 0, -0.077, 0, e); d.scale.z = 0.62;
  const ring = new THREE.CatmullRomCurve3([[0, 0.038], [0.013, 0.018], [0.0235, -0.009], [0.018, -0.028], [0, -0.0365], [-0.018, -0.028], [-0.0235, -0.009], [-0.013, 0.018]].map(([a, b]) => V(a, b, 0)), true); add(new THREE.TubeGeometry(ring, 40, 0.0028, 8, true), goldM, 0, -0.077, 0, e); return e; }

// ---------- 1. the bridal suite ----------
const suiteG = indoor('suite', { wall: panel('#7d9fb4', '#5d7f96', '#f2e6cc'), floor: planks([176, 132, 92], '#6a452a'), kI: 0.82, hemi: [0xfff0e0, 0x7a7068, 0.6], sun: [0xffd6a4, 0.55, [3, 4, 5]], key: 0xffe6cc, ceil: 0xf2ead8 });
const tbl = new THREE.Group(); const JB = V(-1.02, 0.735, -2.93), BG = V(0.95, 0.745, -2.3), DOOR = 2.35;
{ const g = suiteG, m = mat(0xfaf3e4, 0.5);
  add(rbox(1.6, 0.06, 0.52, 0.02), m, -1.0, 0.7, -3.05, g); for (const s of [-1, 1]) { add(rbox(0.42, 0.66, 0.46, 0.02), m, -1.0 + s * 0.55, 0.35, -3.05, g); for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.018, 10, 8), goldM, -1.0 + s * 0.55, 0.16 + i * 0.2, -2.81, g); }
  const o = add(new THREE.TorusGeometry(0.58, 0.05, 14, 60), goldM, -1.0, 1.55, -3.32, g); o.scale.y = 1.12; const mir = add(new THREE.CircleGeometry(0.57, 48), mat(0xffffff, 0.2, 0.1, { map: canvasTex(512, 512, (c, w, h) => { const q = c.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#dcebf0'); q.addColorStop(0.5, '#9fc0cf'); q.addColorStop(1, '#e8f0ee'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.moveTo(40, h); c.lineTo(230, 0); c.lineTo(310, 0); c.lineTo(120, h); c.fill(); }), emissive: 0x9fc0cf, emissiveIntensity: 0.12 }), -1.0, 1.55, -3.315, g, false); mir.scale.y = 1.12;
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + 0.26; add(new THREE.SphereGeometry(0.036, 14, 10), glow(2.3, 1.8, 1.2), -1.0 + Math.cos(a) * 0.58, 1.55 + Math.sin(a) * 0.65, -3.255, g, false); }
  for (const [x, h, c] of [[-1.68, 0.16, 0xe8a0a8], [-1.58, 0.1, 0xf2d27a], [-0.42, 0.18, 0x7fae93], [-0.32, 0.11, 0xe8a0a8]]) { add(new THREE.CylinderGeometry(0.032, 0.036, h, 14), mat(c, 0.2), x, 0.73 + h / 2, -3.05, g); add(new THREE.SphereGeometry(0.022, 12, 8), goldM, x, 0.745 + h, -3.05, g); }
  posy(g, -1.46, 0.9, -3.05, 1.6, 2, [0xfff8f0, 0xf4d9c4, 0xfff8f0, 0xe8c4b4]); add(new THREE.CylinderGeometry(0.055, 0.045, 0.16, 16), glassM, -1.46, 0.81, -3.05, g, false);
  // the tall window, late-afternoon light
  const wx = 0.62; const wm = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.95), new THREE.MeshBasicMaterial({ fog: false, color: new THREE.Color(1.05, 1.0, 0.95), map: canvasTex(440, 780, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#7fb4d8'); s.addColorStop(0.55, '#f8d8a8'); s.addColorStop(1, '#f0b078'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,0.6)'; for (let i = 0; i < 7; i++) { c.beginPath(); c.ellipse(hash(i) * w, 120 + hash(i * 3) * 220, 80, 18, 0, 0, 7); c.fill(); } c.fillStyle = '#7a9a62'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(i * 60, h - 60 + 30 * hash(i), 74, 0, 7); c.fill(); } }) })); wm.position.set(wx, 1.42, -3.385); g.add(wm);
  for (const [w, h, x, y] of [[1.24, 0.08, 0, 2.42], [1.24, 0.1, 0, 0.42], [0.08, 2.05, -0.58, 1.42], [0.08, 2.05, 0.58, 1.42], [0.04, 1.95, 0, 1.42], [1.1, 0.04, 0, 1.6]]) add(rbox(w, h, 0.08, 0.012), m, wx + x, y, -3.34, g);
  for (const s of [-1, 1]) { const q = []; for (let i = 0; i < 5; i++) q.push(new THREE.CylinderGeometry(0.05, 0.065, 2.35, 10).translate(wx + s * (0.56 + i * 0.075), 1.36, -3.22 + 0.03 * (i % 2))); add(mergeGeometries(q), mat(0xd8a08a, 0.85), 0, 0, 0, g); add(new THREE.TorusGeometry(0.17, 0.02, 8, 24), goldM, wx + s * 0.71, 1.0, -3.2, g).rotation.x = Math.PI / 2; } { const r = add(new THREE.CylinderGeometry(0.022, 0.022, 2.1, 10), goldM, wx, 2.56, -3.2, g); r.rotation.z = Math.PI / 2; }
  // door
  add(rbox(1.1, 2.3, 0.06, 0.02), m, DOOR, 1.13, -3.39, g); add(rbox(0.94, 2.14, 0.05, 0.02), mat(0xe6d6b6, 0.5), DOOR, 1.07, -3.36, g); for (const y of [0.6, 1.55]) add(rbox(0.66, 0.74, 0.03, 0.02), mat(0xf4e8cf, 0.5), DOOR, y, -3.335, g); add(new THREE.SphereGeometry(0.038, 14, 10), goldM, DOOR - 0.36, 1.02, -3.29, g);
  // little round table (the bag lands here), rug, chandelier, chaise
  g.add(tbl); add(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 40), m, BG.x, 0.72, BG.z, tbl); add(new THREE.CylinderGeometry(0.03, 0.05, 0.7, 12), goldM, BG.x, 0.36, BG.z, tbl); add(new THREE.CylinderGeometry(0.2, 0.22, 0.025, 28), goldM, BG.x, 0.015, BG.z, tbl);
  const rug = add(new THREE.CircleGeometry(1.7, 56), mat(0xffffff, 0.98, 0, { map: canvasTex(768, 768, (c, w) => { c.fillStyle = '#f0e2c8'; c.fillRect(0, 0, w, w); for (const [r, k, l] of [[350, '#b8606a', 26], [300, '#d8a84a', 8], [210, '#5d7f96', 14]]) { c.beginPath(); c.arc(384, 384, r, 0, 7); c.strokeStyle = k; c.lineWidth = l; c.stroke(); } for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#b8606a' : '#5d7f96'; c.beginPath(); c.arc(384 + Math.cos(i * 0.3927) * 255, 384 + Math.sin(i * 0.3927) * 255, 17, 0, 7); c.fill(); } }) }), 0, 0.008, -1.7, g); rug.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 8; i++) { const a = i * 0.785; add(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), m, Math.cos(a) * 0.3, 2.52, -2.0 + Math.sin(a) * 0.3, g, false); const f = add(new THREE.SphereGeometry(0.022, 10, 8), glow(3, 2.1, 1.1), Math.cos(a) * 0.3, 2.59, -2.0 + Math.sin(a) * 0.3, g, false); f.scale.y = 1.6; } { const r = add(new THREE.TorusGeometry(0.3, 0.014, 8, 40), goldM, 0, 2.47, -2.0, g, false); r.rotation.x = Math.PI / 2; add(new THREE.CylinderGeometry(0.01, 0.01, 0.45, 8), goldM, 0, 2.68, -2.0, g, false); }
  add(rbox(0.5, 0.28, 1.1, 0.1), mat(0xd8a08a, 0.85), -2.85, 0.35, -2.3, g); add(rbox(0.16, 0.6, 1.1, 0.07), mat(0xd8a08a, 0.85), -3.1, 0.62, -2.3, g); }
// the jewellery box on the vanity: a tilted velvet cushion with the shape of the missing pair pressed into it
const jbox = new THREE.Group(); jbox.position.copy(JB); suiteG.add(jbox);
{ add(rbox(0.36, 0.09, 0.24, 0.012), mat(0x24446e, 0.35), 0, 0.045, 0, jbox); add(rbox(0.365, 0.012, 0.245, 0.005), goldM, 0, 0.088, 0, jbox);
  const c = add(new THREE.PlaneGeometry(0.32, 0.225), mat(0xffffff, 0.95, 0, { map: canvasTex(960, 675, (c, w, h) => { c.fillStyle = '#5a1a34'; c.fillRect(0, 0, w, h); grain(c, w, h, 5000, '255,160,190', 0.12, 4); for (const x of [330, 630]) { c.save(); c.translate(x, 110); c.scale(4.6, 4.6); c.beginPath(); c.arc(0, 4, 13, 0, 7); c.moveTo(0, 18); c.bezierCurveTo(14, 38, 25, 48, 25, 64); c.arc(0, 64, 25, 0, Math.PI); c.bezierCurveTo(-25, 48, -14, 38, 0, 18); c.fillStyle = '#2c0818'; c.fill(); c.setLineDash([7, 5]); c.lineWidth = 2.6; c.strokeStyle = '#f0c75a'; c.stroke(); c.restore(); } }) }), 0, 0.175, 0.005, jbox); c.rotation.x = -0.62;
  const lid = add(rbox(0.36, 0.24, 0.03, 0.01), mat(0x24446e, 0.35), 0, 0.27, -0.155, jbox); lid.rotation.x = -0.16; const l2 = add(new THREE.PlaneGeometry(0.32, 0.2), mat(0xffffff, 0.9, 0, { map: canvasTex(640, 400, (c, w, h) => { c.fillStyle = '#f6ead2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8a84a'; c.lineWidth = 8; c.strokeRect(18, 18, w - 36, h - 36); txt(c, 'FAMILY', w / 2, 82, 82, '#7a2a44'); txt(c, 'HEIRLOOM', w / 2, 166, 82, '#7a2a44'); }) }), 0, 0, 0.0165, lid, false); void l2; }
const boxEar = [-0.05, 0.05].map((x) => { const e = earring(jbox, x, 0.262, -0.022, 1.32); e.rotation.x = -0.62; return e; });
// the handbag
const grips = new THREE.Group(), bag = new THREE.Group(); bag.position.copy(BG); suiteG.add(bag);
{ const red = mat(0xb81f34, 0.38), lin = mat(0x4a0f1e, 0.9), w = (a, b, d, x, y, z, m, rx = 0, rz = 0) => { const q = add(rbox(a, b, d, 0.01), m, x, y, z, bag); q.rotation.set(rx, 0, rz); return q; };
  w(0.42, 0.025, 0.21, 0, 0.012, 0, red); w(0.42, 0.27, 0.022, 0, 0.14, 0.1, red, 0.06); w(0.42, 0.27, 0.022, 0, 0.14, -0.1, red, -0.06); for (const s of [-1, 1]) w(0.022, 0.27, 0.21, s * 0.205, 0.14, 0, red, 0, -s * 0.05); w(0.38, 0.03, 0.18, 0, 0.09, 0, lin);
  bag.add(grips); for (const s of [-1, 1]) { const h = add(new THREE.TorusGeometry(0.11, 0.011, 10, 32, Math.PI), red, 0, 0.27, s * 0.112, grips); h.rotation.x = s * 0.5; for (const d of [-1, 1]) add(new THREE.SphereGeometry(0.017, 10, 8), goldM, d * 0.11, 0.262, s * 0.118, bag); } add(new THREE.CylinderGeometry(0.026, 0.026, 0.018, 24), goldM, 0, 0.2, 0.12, bag).rotation.x = Math.PI / 2;
  // what's inside
  add(new THREE.CylinderGeometry(0.014, 0.014, 0.085, 14), mat(0x20222c, 0.3), -0.13, 0.125, 0.04, bag).rotation.set(1.3, 0, 0.7); add(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 14), mat(0xd81f50, 0.3), -0.098, 0.13, 0.055, bag).rotation.set(1.3, 0, 0.7); add(rbox(0.1, 0.035, 0.07, 0.01), mat(0xf6f2ea, 0.8), 0.13, 0.125, -0.035, bag).rotation.y = 0.4; add(rbox(0.09, 0.02, 0.06, 0.008), mat(0xe8b04a, 0.5), -0.1, 0.12, -0.05, bag).rotation.y = -0.5; for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(0.011, 10, 8), mat([0xff7fb0, 0x8fd0d8, 0xffd27a][i % 3], 0.4), 0.09 + 0.022 * i, 0.12, 0.045 + 0.02 * (i % 2), bag); add(rbox(0.15, 0.008, 0.13, 0.004), mat(0x6a2a6e, 0.95), 0.01, 0.112, 0, bag).rotation.y = 0.2; }
const bagEar = [-0.032, 0.04].map((x, i) => { const e = earring(bag, x, 0.16, -0.06 + i * 0.012, 1.4); return e; });
// a cartoon hand for the macro shots (steals the pair, lifts it out of the bag)
const hand3 = new THREE.Group(); scene.add(hand3); { const skin = mat(0xf8f5ef, 0.8), ink = mat(0x141110, 0.9); add(new THREE.SphereGeometry(0.048, 24, 18), skin, 0, 0, 0, hand3); for (const [x, z, r] of [[-0.03, 0.03, 0.5], [0.0, 0.042, 0], [0.03, 0.03, -0.5]]) add(new THREE.CapsuleGeometry(0.0125, 0.042, 8, 12), skin, x, -0.042, z, hand3).rotation.z = r * 0.5; add(new THREE.CapsuleGeometry(0.013, 0.7, 6, 12), ink, 0.26, 0.26, -0.02, hand3).rotation.z = -0.78; }
const cuff = add(new THREE.TorusGeometry(0.03, 0.024, 12, 24), mat(0x6a2a6e, 0.8), 0.045, 0.045, -0.005, hand3); cuff.rotation.set(Math.PI / 2, 0.78, 0); const furC = []; for (let i = 0; i < 9; i++) { const a = i * 0.698; furC.push([0.04 + 0.03 * Math.cos(a) * 0.7, 0.04 - 0.03 * Math.cos(a) * 0.7, 0.036 * Math.sin(a), 0.022, 0xe9dff0]); } balls(hand3, furC, 1, 0.95);

// ---------- 2. her mother's living room (the memory) ----------
const momG = indoor('mom', { wall: panel('#c08a4e', '#7e4f2c', '#e8c890'), floor: planks([132, 84, 52], '#4a2a16'), hemi: [0xffdcae, 0x7a4a2a, 0.58], sun: [0xffb870, 0.5, [-3, 3, 4]], key: 0xffd6a0, kI: 0.95, ceil: 0xe8cfa4 });
const fire = [];
{ const g = momG, st = mat(0x9a8672, 0.9); add(rbox(1.7, 1.2, 0.35, 0.03), st, 0, 0.6, -3.25, g); add(rbox(1.95, 0.09, 0.5, 0.02), mat(0x6b3f22, 0.5), 0, 1.24, -3.2, g); add(rbox(1.0, 0.8, 0.06, 0.02), mat(0x1a0f0a, 0.95), 0, 0.42, -3.09, g); for (let r = 0; r < 5; r++) for (let i = 0; i < 6; i++) if (r > 3 || i < 1 || i > 4) add(rbox(0.27, 0.2, 0.03, 0.01), mat([0xa8927c, 0x8e7a68, 0xb29c86][(i + r) % 3], 0.9), -0.7 + i * 0.28, 0.12 + r * 0.235, -3.07, g);
  for (const [x, r] of [[-0.12, 0.2], [0.12, -0.2]]) { const l = add(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 10), mat(0x4a2c18, 0.9), x, 0.12, -3.0, g); l.rotation.set(0, r, Math.PI / 2); } for (let i = 0; i < 7; i++) { const f = add(new THREE.ConeGeometry(0.075, 0.34, 10), i % 2 ? glow(3.0, 1.2, 0.25) : glow(3.2, 2.0, 0.5), -0.24 + i * 0.08, 0.32, -3.0 + 0.03 * (i % 3), g, false); fire.push(f); }
  for (const [x, w, h, id] of [[-0.55, 0.3, 0.38, 'mom'], [0.0, 0.38, 0.46, 'gen3'], [0.52, 0.28, 0.36, 'dad']]) { const p = add(rbox(w + 0.06, h + 0.06, 0.03, 0.01), goldM, x, 1.32 + h / 2, -3.2, g); p.rotation.x = -0.08; add(new THREE.PlaneGeometry(w, h), mat(0xffffff, 0.8, 0, { map: canvasTex(300, Math.round(300 * h / w), (c, W0, H0) => { c.fillStyle = '#e8cfa4'; c.fillRect(0, 0, W0, H0); c.drawImage(mug(id, { expr: 'grin' }), 40, 0, 432, 432 * H0 / W0, 0, 0, W0, H0); }) }), 0, 0, 0.017, p, false); }
  const ch = mat(0x3a6a6a, 0.9); for (const s of [-1, 1]) { const x = s * 1.75; add(rbox(0.8, 0.4, 0.7, 0.1), ch, x, 0.32, -2.75, g); add(rbox(0.8, 0.8, 0.2, 0.09), ch, x, 0.72, -3.0, g); for (const d of [-1, 1]) add(rbox(0.16, 0.5, 0.7, 0.07), ch, x + d * 0.4, 0.45, -2.75, g); add(rbox(0.36, 0.3, 0.12, 0.06), mat(0xe8b04a, 0.9), x, 0.62, -2.82, g).rotation.x = -0.3; }
  add(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 10), goldM, -2.55, 0.75, -2.9, g); add(new THREE.ConeGeometry(0.27, 0.32, 28, 1, true), mat(0xffe2b0, 0.8, 0, { side: THREE.DoubleSide, emissive: 0xffb050, emissiveIntensity: 0.75 }), -2.55, 1.55, -2.9, g, false); add(new THREE.CircleGeometry(1.6, 48), mat(0xa8483a, 0.98), 0, 0.008, -1.7, g).rotation.x = -Math.PI / 2; add(new THREE.CircleGeometry(1.35, 48), mat(0xe0b878, 0.98), 0, 0.012, -1.7, g).rotation.x = -Math.PI / 2; }
// the hero pair, turning in the firelight
const hero = new THREE.Group(); hero.position.set(0, 1.42, -1.3); momG.add(hero); const heroEar = [-0.062, 0.062].map((x) => earring(hero, x, 0.09, 0, 1.75));

// ---------- 3. the gallery of brides ----------
const galG = indoor('gal', { x: 5.2, rep: 3, wall: panel('#24503f', '#173529', '#c89a4a'), floor: planks([104, 64, 40], '#2a1810'), hemi: [0xfff0d8, 0x3a4a3a, 0.5], sun: [0xffd8a0, 0.3, [2, 4, 5]], key: 0xffe2b4, kI: 1.0, ceil: 0x173529 });
const GAL = [['gen1', '1924', -2.7], ['gen2', '1956', -0.9], ['gen3', '1988', 0.9], [null, 'TODAY', 2.7]];
for (const [id, yr, x] of GAL) { const p = add(rbox(1.28, 1.58, 0.07, 0.03), goldM, x, 1.5, -3.35, galG); add(rbox(1.12, 1.42, 0.05, 0.02), mat(0xa8742a, 0.35, 0.5), 0, 0, 0.02, p);
  add(new THREE.PlaneGeometry(1.02, 1.32), mat(0xffffff, 0.75, 0, { map: canvasTex(612, 792, (c, w, h) => { const q = c.createRadialGradient(w / 2, 300, 40, w / 2, 340, 560); const [a, b] = { gen1: ['#d9bf90', '#6b5030'], gen2: ['#b8c8b0', '#4a5f50'], gen3: ['#e6b8b0', '#8a4a54'] }[id] || ['#a8cfe0', '#3f6a86']; q.addColorStop(0, a); q.addColorStop(1, b); c.fillStyle = q; c.fillRect(0, 0, w, h); c.drawImage(mug(id || 'bride', { expr: id ? 'grin' : 'laugh', ear: true, arms: 'hold' }), 0, 12, 512, 640, -10, 50, 632, 790); if (id === 'gen1') { c.globalCompositeOperation = 'color'; c.fillStyle = 'rgba(150,110,60,0.75)'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over'; const e = mugEar; for (const d of [-1, 1]) e(c, 307 + d * 151, 358, 1.3); } grain(c, w, h, 1200, '40,20,10', 0.12, 3); }) }), 0, 0, 0.05, p, false);
  sign(galG, 0.62, 0.2, 512, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 18, '#e2b04a'); c.strokeStyle = '#6a4414'; c.lineWidth = 8; c.strokeRect(18, 18, w - 36, h - 36); txt(c, yr, w / 2, h / 2 + 4, 104, '#3a2208'); }, x, 0.6, -3.33); const l = add(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 12), goldM, x, 2.45, -3.15, galG); l.rotation.z = Math.PI / 2; add(new THREE.CylinderGeometry(0.018, 0.018, 0.64, 10), glow(3, 2.2, 1.2), x, 2.42, -3.13, galG, false).rotation.z = Math.PI / 2; }
for (const x of [-1.8, 0, 1.8]) { add(new THREE.CylinderGeometry(0.13, 0.17, 0.8, 20), mat(0xe8dcc4, 0.5), x, 0.4, -3.1, galG); posy(galG, x, 0.96, -3.1, 1.9, x + 3, [0xfff8f0, 0xf4d9c4, 0xfff8f0]); }
{ const c = add(new THREE.PlaneGeometry(9.6, 1.3), mat(0x8a2436, 0.96), 0, 0.01, -1.7, galG); c.rotation.x = -Math.PI / 2; for (const z of [-2.3, -1.1]) add(new THREE.PlaneGeometry(9.6, 0.05), mat(0xd8a84a, 0.7), 0, 0.014, z, galG).rotation.x = -Math.PI / 2; }

// ---------- 4. outside the venue, dusk: the police arrive ----------
const strG = outdoor('street', { sky: ['#3a4f8a', '#b8709a', '#ffb27a'], cloud: 'rgba(255,190,170,0.4)', woods: ['#3a5a4a', '#46684f', '#2f4a40'], ground: ['#5a8a4a', '#6a9a56', '#4a763e'], bg: 0xb8709a, hemi: [0xd8c8ff, 0x5a6050, 0.62], sun: [0xffb890, 0.6, [-4, 3, 4]], key: 0xffdcc0, kI: 0.9, pano: 0.8 });
{ const g = strG, w = mat(0xf0e0d0, 0.8); add(rbox(7.6, 3.6, 1.2, 0.04), w, 0, 1.8, -6.4, g); add(rbox(8.0, 0.25, 1.6, 0.04), mat(0xe2cdb8, 0.8), 0, 3.65, -6.3, g); { const s = new THREE.Shape(); s.moveTo(-1.9, 0); s.lineTo(0, 0.9); s.lineTo(1.9, 0); add(new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false }), w, 0, 3.76, -5.9, g); }
  for (const x of [-1.6, -0.75, 0.75, 1.6]) { add(new THREE.CylinderGeometry(0.13, 0.15, 3.3, 20), mat(0xfaf0e4, 0.6), x, 1.75, -5.35, g); for (const y of [0.12, 3.42]) add(rbox(0.42, 0.14, 0.42, 0.03), mat(0xfaf0e4, 0.6), x, y, -5.35, g); } add(rbox(4.2, 0.14, 1.2, 0.03), w, 0, 0.05, -5.3, g);
  add(rbox(1.0, 2.1, 0.08, 0.02), mat(0x6b3a22, 0.5), 0, 1.15, -5.77, g); add(rbox(0.02, 2.0, 0.09, 0.005), goldM, 0, 1.15, -5.76, g); for (const x of [-2.9, -2.3, 2.3, 2.9]) for (const y of [1.1, 2.5]) { add(rbox(0.42, 0.85, 0.04, 0.01), mat(0xffffff, 0.6), x, y, -5.79, g); add(new THREE.PlaneGeometry(0.34, 0.76), glow(1.7, 1.15, 0.6), x, y, -5.76, g, false); }
  sign(g, 2.5, 0.52, 1280, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 40, '#fffaf0'); c.strokeStyle = '#c8607a'; c.lineWidth = 14; c.beginPath(); c.roundRect(24, 24, w - 48, h - 48, 30); c.stroke(); txt(c, '\u2665 WEDDING TODAY \u2665', w / 2, h / 2 + 6, 112, '#a83a58'); }, 0, 2.72, -5.12);
  const road = add(new THREE.PlaneGeometry(24, 2.6), mat(0x4a4a58, 0.85), 0, 0.012, -2.5, g); road.rotation.x = -Math.PI / 2; for (let i = 0; i < 12; i++) { const d = add(new THREE.PlaneGeometry(0.7, 0.07), mat(0xf4ead6, 0.8), -8 + i * 1.5, 0.018, -1.75, g); d.rotation.x = -Math.PI / 2; } add(rbox(24, 0.1, 0.18, 0.02), mat(0xb8b0a8, 0.9), 0, 0.03, -3.86, g); hedge(g, -3.6, -4.6, 2.6, 0.6, 0.4); hedge(g, 3.6, -4.6, 2.6, 0.6, 0.4); bulbs(g, [[-3.8, 3.3, -5.2], [-1.6, 3.2, -5.1], [1.6, 3.2, -5.1], [3.8, 3.3, -5.2]], 0.3, 10); tree(g, -5.4, -6.4, 1.6, [0x3a5a4a, 0x46684f, 0x2f4a40]); tree(g, 5.4, -6.4, 1.6, [0x3a5a4a, 0x46684f, 0x2f4a40]); }
const car = new THREE.Group(); strG.add(car); const wheels = []; const redL = new THREE.MeshBasicMaterial({ color: 0xff2030 }), bluL = new THREE.MeshBasicMaterial({ color: 0x2060ff });
{ const dk = new THREE.MeshPhysicalMaterial({ color: 0x1c2438, roughness: 0.3, clearcoat: 0.8 }), wh = new THREE.MeshPhysicalMaterial({ color: 0xf6f4ee, roughness: 0.3, clearcoat: 0.8 }), gl = new THREE.MeshPhysicalMaterial({ color: 0x34506a, roughness: 0.1, clearcoat: 1 });
  add(rbox(2.5, 0.4, 1.0, 0.12), dk, 0, 0.5, 0, car); add(rbox(1.15, 0.38, 1.02, 0.03), wh, -0.05, 0.51, 0, car); { const s = new THREE.Shape(); s.moveTo(-0.75, 0); s.lineTo(-0.5, 0.42); s.lineTo(0.35, 0.42); s.lineTo(0.72, 0); add(new THREE.ExtrudeGeometry(s, { depth: 0.82, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3 }), gl, -0.05, 0.68, -0.41, car); } add(rbox(0.92, 0.05, 0.9, 0.02), wh, -0.12, 1.14, 0, car); add(rbox(0.05, 0.42, 0.88, 0.01), wh, -0.05, 0.9, 0, car);
  for (const x of [-0.78, 0.8]) for (const z of [-0.46, 0.46]) { const w = new THREE.Group(); w.position.set(x, 0.24, z); car.add(w); add(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 28), mat(0x17171c, 0.8), 0, 0, 0, w).rotation.x = Math.PI / 2; add(new THREE.CylinderGeometry(0.13, 0.13, 0.17, 20), mat(0xd0d4dc, 0.3, 0.6), 0, 0, 0, w).rotation.x = Math.PI / 2; for (let i = 0; i < 2; i++) add(new THREE.BoxGeometry(0.2, 0.03, 0.18), mat(0x5a6070, 0.4), 0, 0, 0, w).rotation.z = i * 1.571; wheels.push(w); }
  add(rbox(0.16, 0.1, 0.62, 0.03), mat(0x20222c, 0.4), -0.1, 1.2, 0, car); add(rbox(0.17, 0.12, 0.27, 0.04), redL, -0.1, 1.24, 0.17, car, false); add(rbox(0.17, 0.12, 0.27, 0.04), bluL, -0.1, 1.24, -0.17, car, false); for (const z of [-0.34, 0.34]) { add(new THREE.SphereGeometry(0.075, 14, 10), glow(3, 2.6, 1.8), 1.22, 0.54, z, car, false); add(rbox(0.03, 0.09, 0.16, 0.01), glow(1.6, 0.15, 0.15), -1.25, 0.56, z, car, false); }
  sign(car, 0.98, 0.26, 784, (c, w, h) => { txt(c, 'POLICE', w / 2, h / 2 + 6, 170, '#1c2c5a'); }, -0.05, 0.53, 0.525); }

// ---------- 5. her place, that night ----------
const homeG = indoor('home', { h: 3.6, wall: panel('#3a4a78', '#2c3860', '#5a6c9c'), floor: planks([84, 70, 84], '#2a2434'), hemi: [0x90a4e0, 0x3a3450, 0.55], sun: [0x8fa8f0, 0.4, [3, 4, 4]], key: 0xffdcb8, kI: 0.85, ceil: 0x2c3860, env: 0.12 });
{ const g = homeG, so = mat(0x6a4a7e, 0.9); add(rbox(2.3, 0.42, 0.8, 0.12), so, 0, 0.32, -2.75, g); add(rbox(2.3, 0.85, 0.24, 0.1), so, 0, 0.72, -3.08, g); for (const s of [-1, 1]) add(rbox(0.24, 0.62, 0.8, 0.1), so, s * 1.15, 0.45, -2.75, g); for (const [x, c, r] of [[-0.75, 0xe8b04a, 0.2], [0.78, 0xd8604a, -0.2]]) add(rbox(0.42, 0.4, 0.14, 0.07), mat(c, 0.9), x, 0.72, -2.86, g).rotation.set(-0.25, 0, r);
  const wm = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.2), new THREE.MeshBasicMaterial({ fog: false, map: canvasTex(520, 480, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#0f1638'); s.addColorStop(1, '#3a3f7a'); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * hash(i)})`; c.fillRect(hash(i) * w, hash(i * 3) * h * 0.7, 3, 3); } c.fillStyle = '#fff4cc'; c.beginPath(); c.arc(370, 130, 48, 0, 7); c.fill(); c.fillStyle = '#1a2048'; for (let i = 0; i < 8; i++) c.fillRect(i * 66, 330 + 70 * hash(i * 5), 62, 200); c.fillStyle = '#ffd27a'; for (let i = 0; i < 22; i++) c.fillRect(hash(i * 7) * w, 400 + hash(i * 3) * 70, 9, 12); }) })); wm.position.set(-1.35, 1.85, -3.385); g.add(wm); for (const [w, h, x, y] of [[1.42, 0.07, 0, 0.62], [1.42, 0.09, 0, -0.63], [0.07, 1.3, -0.67, 0], [0.07, 1.3, 0.67, 0], [0.04, 1.2, 0, 0], [1.3, 0.04, 0, 0]]) add(rbox(w, h, 0.07, 0.01), mat(0xc8cce0, 0.6), -1.35 + x, 1.85 + y, -3.34, g);
  add(new THREE.CylinderGeometry(0.018, 0.018, 1.45, 10), goldM, 1.75, 0.72, -2.95, g); add(new THREE.ConeGeometry(0.26, 0.3, 28, 1, true), mat(0xffe2b0, 0.8, 0, { side: THREE.DoubleSide, emissive: 0xffa040, emissiveIntensity: 0.9 }), 1.75, 1.5, -2.95, g, false); const p = add(rbox(0.9, 0.66, 0.04, 0.01), goldM, 0.55, 1.9, -3.36, g); add(new THREE.PlaneGeometry(0.8, 0.56), mat(0xffffff, 0.8, 0, { map: canvasTex(640, 448, (c, w, h) => { c.fillStyle = '#f4d0b0'; c.fillRect(0, 0, w, h); c.drawImage(mug('groom', { expr: 'grin' }), 40, 0, 432, 560, 10, 30, 340, 441); c.drawImage(mug('bride', { expr: 'laugh', ear: true }), 40, 0, 432, 560, 290, 30, 340, 441); }) }), 0, 0, 0.022, p, false);
  add(new THREE.CircleGeometry(1.5, 48), mat(0x5a4a7a, 0.98), 0, 0.008, -1.7, g).rotation.x = -Math.PI / 2; }

// ---------- 6. his family's dining room ----------
const famG = indoor('fam', { h: 4.2, wall: (c, w, h) => { c.fillStyle = '#8a3040'; c.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 11; x++) { const X = x * 93 + (y % 2) * 46, Y = y * 80 + 20; c.strokeStyle = '#a84a56'; c.lineWidth = 6; c.beginPath(); c.moveTo(X, Y - 34); c.quadraticCurveTo(X + 30, Y, X, Y + 34); c.quadraticCurveTo(X - 30, Y, X, Y - 34); c.stroke(); c.fillStyle = '#a84a56'; c.beginPath(); c.arc(X, Y, 8, 0, 7); c.fill(); } c.fillStyle = '#4a2418'; c.fillRect(0, h * 0.68, w, h); c.fillStyle = '#d8a84a'; c.fillRect(0, h * 0.68 - 10, w, 12); for (let i = 0; i < 4; i++) { c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 6; c.strokeRect(24 + i * 256, h * 0.68 + 40, 208, h * 0.32 - 90); } }, floor: planks([120, 74, 46], '#3a1c10'), hemi: [0xffe0c0, 0x5a3030, 0.55], sun: [0xffc890, 0.4, [3, 4, 5]], key: 0xffdcb0, kI: 0.95, ceil: 0x5a2430 });
{ const g = famG, p = add(rbox(1.36, 1.5, 0.07, 0.03), goldM, 0, 1.92, -3.35, g); add(new THREE.PlaneGeometry(1.14, 1.28), mat(0xffffff, 0.75, 0, { map: canvasTex(684, 768, (c, w, h) => { const q = c.createRadialGradient(w / 2, 300, 40, w / 2, 340, 540); q.addColorStop(0, '#c8a8d0'); q.addColorStop(1, '#3f2050'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.drawImage(mug('mil', { expr: 'smug', arms: 'hold' }), 0, 0, 512, 540, 10, 30, 664, 700); }) }), 0, 0, 0.037, p, false); sign(g, 1.3, 0.24, 1024, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 20, '#e2b04a'); txt(c, 'MOTHER KNOWS BEST', w / 2, h / 2 + 4, 84, '#3a2208'); }, 0, 1.07, -3.28);
  for (const x of [-1.6, 1.6]) { add(new THREE.CylinderGeometry(0.03, 0.05, 0.12, 10), goldM, x, 1.75, -3.3, g); const s = add(new THREE.ConeGeometry(0.13, 0.17, 20, 1, true), mat(0xffe2b0, 0.8, 0, { side: THREE.DoubleSide, emissive: 0xffa040, emissiveIntensity: 0.9 }), x, 1.92, -3.24, g, false); void s; } add(rbox(3.4, 0.05, 0.55, 0.02), mat(0x5a2e18, 0.35), 0, 0.86, -3.08, g); for (const x of [-1.5, 0, 1.5]) add(rbox(0.9, 0.8, 0.46, 0.02), mat(0x6a381e, 0.45), x, 0.43, -3.08, g); for (const x of [-1.3, 1.3]) { posy(g, x, 1.06, -3.05, 1.5, x + 2, [0xc8203c, 0xe8a0a8, 0xfff4ee]); add(new THREE.CylinderGeometry(0.055, 0.045, 0.16, 16), glassM, x, 0.97, -3.05, g, false); } for (const x of [-0.95, 0.95]) for (const d of [-0.1, 0.1]) { add(new THREE.CylinderGeometry(0.013, 0.013, 0.22, 10), mat(0xfff6e4, 0.6), x + d, 1.0, -3.0, g); const f = add(new THREE.SphereGeometry(0.014, 8, 8), glow(4, 2.2, 0.7), x + d, 1.135, -3.0, g, false); f.scale.y = 2; } add(new THREE.CircleGeometry(1.8, 48), mat(0x2f4a5a, 0.98), 0, 0.008, -1.8, g).rotation.x = -Math.PI / 2; }

// ---------- 7. the police line-up ----------
const mugG = indoor('mug', { rep: 1, wall: (c, w, h) => { c.fillStyle = '#c4ccd0'; c.fillRect(0, 0, w, h); grain(c, w, h, 3000, '60,70,80', 0.1, 4); }, floor: (c, w, h) => { c.fillStyle = '#7a848c'; c.fillRect(0, 0, w, h); grain(c, w, h, 5000, '20,30,40', 0.2, 4); }, hemi: [0xe4eeff, 0x6a7078, 0.5], sun: [0xffffff, 0.35, [0, 4, 5]], key: 0xfff4e0, kI: 0.92, ceil: 0x9aa4aa });
sign(mugG, 7.2, 2.9, 2048, (c, w, h) => { const Y = (m) => h - m / 2.9 * h; for (let i = 1; i <= 11; i++) { const m = 0.25 * i, big = i % 2 === 0; c.fillStyle = big ? '#1f2a38' : 'rgba(31,42,56,0.4)'; c.fillRect(0, Y(m) - (big ? 5 : 2), w, big ? 10 : 4); if (big) for (const x of [858, 1190]) { c.fillStyle = '#c4ccd0'; c.fillRect(x - 44, Y(m) - 36, 88, 72); txt(c, `${1 + i / 2}\u2032`, x + 4, Y(m) + 4, 74, '#1f2a38'); } } }, 0, 1.45, -3.385);
for (const x of [-1.5, 1.5]) { add(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 8), mat(0x22262e, 0.4), x, 0.95, -1.2, mugG); add(new THREE.CylinderGeometry(0.16, 0.1, 0.16, 20), mat(0x22262e, 0.4), x, 1.95, -1.25, mugG).rotation.x = 1.1; }

// ---------- 8. the courtroom scales ----------
const courtG = indoor('court', { h: 4.0, wall: (c, w, h) => { c.fillStyle = '#6e4226'; c.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { const x = i * 171; c.fillStyle = i % 2 ? '#7a4a2c' : '#744628'; c.fillRect(x, 0, 171, h); c.strokeStyle = '#4a2814'; c.lineWidth = 7; c.strokeRect(x + 22, 40, 127, h * 0.55); c.strokeRect(x + 22, h * 0.66, 127, h * 0.26); } grain(c, w, h, 3000, '30,14,6', 0.2, 4); }, floor: planks([110, 70, 44], '#2f1a0e'), hemi: [0xffe8cc, 0x4a3020, 0.55], sun: [0xffd8a0, 0.45, [3, 4, 5]], key: 0xffe0b4, kI: 0.95, ceil: 0x5a3820 });
const beam = new THREE.Group(), pans = [];
{ const g = courtG; add(rbox(3.6, 0.9, 0.7, 0.03), mat(0x5a321a, 0.4), 0, 0.45, -3.0, g); add(rbox(3.8, 0.07, 0.85, 0.02), mat(0x7a4826, 0.3), 0, 0.93, -3.0, g); for (const x of [-1.2, 0, 1.2]) add(rbox(0.9, 0.6, 0.04, 0.02), mat(0x6a3c20, 0.4), x, 0.48, -2.64, g);
  const t = canvasTex(512, 512, (c) => { c.fillStyle = '#e2b04a'; c.beginPath(); c.arc(256, 256, 250, 0, 7); c.fill(); c.lineWidth = 16; c.strokeStyle = '#7a4c12'; c.beginPath(); c.arc(256, 256, 205, 0, 7); c.stroke(); txt(c, '\u2665', 256, 215, 200, '#7a4c12'); txt(c, 'FAMILY COURT', 256, 345, 44, '#7a4c12'); }); add(new THREE.CircleGeometry(0.4, 40), mat(0xffffff, 0.4, 0.3, { map: t }), 0, 2.35, -3.36, g, false);
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 8), goldM, s * 1.9, 1.1, -3.2, g); const f = new THREE.Shape(); f.moveTo(0, 0); f.lineTo(0.5, -0.1); f.lineTo(0.42, -1.0); f.lineTo(0, -1.1); add(new THREE.ExtrudeGeometry(f, { depth: 0.03, bevelEnabled: false }), mat(s < 0 ? 0x2f5a8a : 0xa8303a, 0.9), s * 1.9 - (s > 0 ? 0.5 : 0) + (s > 0 ? 0.5 : 0), 2.15, -3.2, g).scale.x = -s * 1; }
  add(new THREE.CylinderGeometry(0.2, 0.24, 0.06, 32), goldM, 0, 0.99, -2.85, g); add(new THREE.CylinderGeometry(0.022, 0.035, 0.8, 16), goldM, 0, 1.4, -2.85, g); add(new THREE.SphereGeometry(0.045, 18, 12), goldM, 0, 1.82, -2.85, g); beam.position.set(0, 1.78, -2.83); g.add(beam); { const b = add(new THREE.CapsuleGeometry(0.017, 1.1, 6, 12), goldM, 0, 0, 0, beam); b.rotation.z = Math.PI / 2; }
  for (const s of [-1, 1]) { const p = new THREE.Group(); g.add(p); pans.push(p); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, A = V(0, 0, 0), B = V(Math.cos(a) * 0.23, -0.46, Math.sin(a) * 0.2), m = add(new THREE.CylinderGeometry(0.005, 0.005, A.distanceTo(B), 6), goldM, B.x / 2, B.y / 2, B.z / 2, p); m.quaternion.setFromUnitVectors(V(0, 1, 0), B.clone().sub(A).normalize()); } const q = add(new THREE.SphereGeometry(0.26, 32, 10, 0, 6.3, Math.PI * 0.68, Math.PI * 0.32), mat(0xe2b04a, 0.28, 0.65, { side: THREE.DoubleSide }), 0, -0.32, 0, p); q.scale.z = 0.9; }
  // left: justice for the heirloom. right: peace in the family (a wedding cake)
  for (const x of [-0.07, 0.07]) earring(pans[0], x, -0.27, 0.04, 2.1); const c = mat(0xfffaf4, 0.5); for (let i = 0; i < 3; i++) { const r = 0.145 - i * 0.04; add(new THREE.CylinderGeometry(r, r, 0.085, 32), c, 0, -0.47 + i * 0.085, 0, pans[1]); balls(pans[1], Array.from({ length: 16 }, (_, k) => [Math.cos(k * 0.3927) * r, -0.505 + i * 0.085, Math.sin(k * 0.3927) * r, 0.014, k % 2 ? 0xe8a0a8 : 0xfff4ee])); } add(new THREE.SphereGeometry(0.02, 12, 8), mat(0xd8203c, 0.3), 0, -0.24, 0, pans[1]); }
const tagS = (s, bg) => { const m = sign(scene, 0.62, 0.17, 768, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 50, bg); c.lineWidth = 10; c.strokeStyle = '#fff6e0'; c.beginPath(); c.roundRect(12, 12, w - 24, h - 24, 44); c.stroke(); txt(c, s, w / 2, h / 2 + 5, s.length > 8 ? 92 : 112, '#fff'); }, 0, 0, 0); m.visible = false; return m; }; const tagL = tagS('JUSTICE', '#0f7a5a'), tagR = tagS('PEACE', '#b83a58');

// ---------- 9. the altar ----------
const altG = outdoor('altar', { sky: ['#6f8fd0', '#e8a8b8', '#ffdcae'], cloud: 'rgba(255,225,215,0.6)', disc: [540, 650, 44, 'rgba(255,240,200,0.9)'], hills: ['#a89ab0', '#8a9a80'], woods: ['#5f8a5a', '#709862', '#4f7a50'], ground: ['#6f9f50', '#82b05e', '#5c8a42', '#92c06a'], bg: 0xe8a8b8, hemi: [0xffe8ec, 0x7a8a60, 0.6], sun: [0xffd0a0, 0.5, [-3, 4, 4]], kI: 0.8 });
arch(altG, 0, -3.3, 1.05, 1.4, 5, [0xfff8f0, 0xfff8f0, 0xf4c8b8, 0xe8a0a8]); hedge(altG, -3.4, -4.5, 3.4, 1.0); hedge(altG, 3.4, -4.5, 3.4, 1.0); tree(altG, -4.4, -5.8, 1.5); tree(altG, 4.5, -5.6, 1.6); { const a = add(new THREE.PlaneGeometry(1.2, 7), mat(0xfff6ea, 0.95), 0, 0.014, -0.2, altG); a.rotation.x = -Math.PI / 2; const p = []; for (let i = 0; i < 120; i++) p.push([(hash(i) - 0.5) * 1.3, 0.024, -3.2 + 4.4 * hash(i * 3), 0.024, PINKS[i % 5], 1, 0.25, 0.8]); balls(altG, p, 0); }
for (const s of [-1, 1]) { for (const z of [-3.3, -1.0]) add(new THREE.CylinderGeometry(0.03, 0.03, 2.9, 10), mat(0xf4ead6, 0.6), s * 2.7, 1.45, z, altG); for (let i = 0; i < 3; i++) { add(new THREE.CylinderGeometry(0.1, 0.13, 0.6, 18), mat(0xf4ead6, 0.6), s * 1.0, 0.3, -2.95 + i * 1.1 - 0.0, altG).visible = i !== 1; if (i !== 1) posy(altG, s * 1.0, 0.72, -2.95 + i * 1.1, 1.7, i + s * 3 + 9, [0xfff8f0, 0xf4c8b8, 0xe8a0a8]); } for (let r = 0; r < 2; r++) for (let k = 0; k < 2; k++) chair(altG, s * (1.7 + k * 0.6), -3.1 + r * 0.0 - r * 0.7, 0, 0xfaf3e4); } bulbs(altG, [[-2.7, 2.85, -1.0], [-2.7, 2.85, -3.3], [2.7, 2.85, -3.3], [2.7, 2.85, -1.0]], 0.4, 14);
// things that fly when two families fall out
const fly = Array.from({ length: 7 }, (_, i) => { const g = new THREE.Group(); altG.add(g); if (i % 3 === 0) posy(g, 0, 0, 0, 1.3, i, [0xfff8f0, 0xe8a0a8, 0xf4c8b8]); else if (i % 3 === 1) { add(rbox(0.13, 0.05, 0.1, 0.01), mat(0xfffaf4, 0.5), 0, 0.03, 0, g); add(rbox(0.13, 0.02, 0.1, 0.005), mat(0xe8607a, 0.5), 0, 0, 0, g); add(rbox(0.13, 0.05, 0.1, 0.01), mat(0xf2cf94, 0.6), 0, -0.03, 0, g); add(new THREE.SphereGeometry(0.02, 10, 8), mat(0xd8203c, 0.3), 0, 0.07, 0, g); } else { add(new THREE.CylinderGeometry(0.11, 0.08, 0.014, 28), plateM, 0, 0, 0, g); } return g; });

// ---------- props that act ----------
// the phone: 911, then the family chat
const phCv = Object.assign(document.createElement('canvas'), { width: 540, height: 1080 }), ph = phCv.getContext('2d'), phTex = new THREE.CanvasTexture(phCv); phTex.colorSpace = THREE.SRGBColorSpace; phTex.anisotropy = 8;
const phone = new THREE.Group(); scene.add(phone); phone.visible = false; add(rbox(0.158, 0.31, 0.014, 0.007), mat(0x1c1d24, 0.3, 0.5), 0, 0, 0, phone); add(new THREE.PlaneGeometry(0.146, 0.292), new THREE.MeshBasicMaterial({ map: phTex, color: new THREE.Color(0.86, 0.86, 0.88) }), 0, 0, 0.0075, phone, false);
{ const skin = mat(0xf8f5ef, 0.8), ink = mat(0x141110, 0.9); add(new THREE.SphereGeometry(0.052, 24, 18), skin, 0.045, -0.165, -0.035, phone); add(new THREE.CapsuleGeometry(0.0085, 0.4, 6, 12), ink, 0.13, -0.37, -0.05, phone).rotation.z = 0.36; add(new THREE.CapsuleGeometry(0.017, 0.055, 8, 14), skin, 0.074, -0.12, 0.012, phone).rotation.z = 0.5; for (let i = 0; i < 3; i++) add(new THREE.CapsuleGeometry(0.014, 0.03, 8, 12), skin, -0.082, -0.05 - i * 0.034, 0.002, phone).rotation.z = Math.PI / 2; }
let phKey = '';
const MSGS = [['Father-in-law', 'You RUINED us!', '#ffd0cc'], ['Sister-in-law', 'Drop it. OR ELSE.', '#ffb8b0'], ['Aunt Carol', 'Apologize to HER!', '#ffd0cc'], ['Brother-in-law', "You'll regret this.", '#ff9a90']];
function drawPhone(mode, q) { const k = mode + q.map((v) => Math.round(v * 30)).join(); if (k === phKey) return; phKey = k; const c = ph;
  if (mode === '911') { const g = c.createLinearGradient(0, 0, 0, 1080); g.addColorStop(0, '#1c2440'); g.addColorStop(1, '#0c1020'); c.fillStyle = g; c.fillRect(0, 0, 540, 1080); rr(c, 200, 22, 140, 34, 17, '#000'); txt(c, 'EMERGENCY', 270, 150, 58, '#ff8a8a'); txt(c, '911'.slice(0, Math.round(q[0] * 3)), 270, 330, 230, '#ffffff'); if (q[1] > 0) { txt(c, 'calling…', 270, 480, 62, '#9fe8b8', 800); }
    for (let i = 0; i < 6; i++) { const x = 110 + (i % 3) * 160, y = 620 + Math.floor(i / 3) * 130; c.fillStyle = '#2c365a'; c.beginPath(); c.arc(x, y, 52, 0, 7); c.fill(); txt(c, '123456'[i], x, y + 3, 52, '#fff'); } const z = 1 + 0.12 * (q[2] || 0); c.fillStyle = q[1] > 0 ? '#e8303a' : '#2fb85a'; c.beginPath(); c.arc(270, 930, 76 * z, 0, 7); c.fill(); c.save(); c.translate(270, 932); c.rotate(q[1] > 0 ? 2.36 : 0); c.beginPath(); c.arc(0, -26, 40, 0.55, 2.6); c.lineWidth = 22; c.strokeStyle = '#fff'; c.lineCap = 'round'; c.stroke(); c.restore(); }
  else { c.fillStyle = '#f2f3f8'; c.fillRect(0, 0, 540, 1080); rr(c, 0, 0, 540, 180, 0, '#8a3040'); rr(c, 200, 22, 140, 34, 17, '#111'); txt(c, "HIS FAMILY", 270, 122, 62, '#fff'); MSGS.forEach(([n, m, col], i) => { const p = q[i]; if (p <= 0) return; const z = backOut(clamp(p)); c.save(); c.translate(30, 300 + i * 212); c.scale(z, z); c.translate(-30, 0); rr(c, 24, -88, 492, 184, 38, col); c.lineWidth = 6; c.strokeStyle = '#c8303a'; c.stroke(); txt(c, n, 74, -44, 38, '#8a3040', 800, 'left'); let fs = 56; c.font = `900 ${fs}px Montserrat`; fs = Math.min(fs, fs * 412 / c.measureText(m).width); txt(c, m, 74, 28, fs, '#2a1014', 900, 'left'); c.restore(); }); }
  phTex.needsUpdate = true; }
drawPhone('911', [0, 0, 0]);
// the police form
const fmCv = Object.assign(document.createElement('canvas'), { width: 900, height: 1100 }), fm = fmCv.getContext('2d'), fmTex = new THREE.CanvasTexture(fmCv); fmTex.colorSpace = THREE.SRGBColorSpace; fmTex.anisotropy = 8;
{ const c = fm; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 900, 1100); c.fillStyle = '#24366a'; c.fillRect(0, 0, 900, 150); txt(c, 'POLICE REPORT', 450, 80, 88, '#fff'); txt(c, 'STOLEN: heirloom earrings', 60, 220, 50, '#4a5264', 800, 'left'); txt(c, 'BY: mother-in-law', 60, 292, 50, '#4a5264', 800, 'left'); c.fillStyle = '#d0c8b8'; c.fillRect(60, 345, 780, 6); txt(c, 'PRESS', 450, 450, 140, '#b01828'); txt(c, 'CHARGES?', 450, 590, 140, '#b01828'); for (const [s, x] of [['YES', 235], ['NO', 665]]) { c.lineWidth = 14; c.strokeStyle = '#20222c'; rr(c, x - 85, 710, 170, 170, 20, '#fff'); c.stroke(); txt(c, s, x, 975, 116, '#20222c'); } fmTex.needsUpdate = true; }
const form = new THREE.Group(); scene.add(form); form.visible = false; add(rbox(0.34, 0.43, 0.014, 0.006), mat(0x7a4a28, 0.6), 0, 0.005, -0.009, form); add(new THREE.PlaneGeometry(0.31, 0.379), mat(0xffffff, 0.85, 0, { map: fmTex }), 0, 0, 0.001, form, false).receiveShadow = true; add(rbox(0.1, 0.035, 0.02, 0.006), mat(0xc8ccd4, 0.3, 0.6), 0, 0.205, 0.004, form).material.color.set(0x5a606c);
const pen = new THREE.Group(); form.add(pen); { add(new THREE.CylinderGeometry(0.008, 0.008, 0.17, 12), mat(0x2450b0, 0.3), 0, 0.105, 0, pen); add(new THREE.ConeGeometry(0.008, 0.022, 12), goldM, 0, 0.011, 0, pen).rotation.x = Math.PI; add(new THREE.SphereGeometry(0.04, 20, 14), mat(0xf8f5ef, 0.8), 0.02, 0.09, 0.015, pen); add(new THREE.CapsuleGeometry(0.0085, 0.36, 6, 10), mat(0x141110, 0.9), 0.15, -0.02, 0.07, pen).rotation.set(0.3, 0, 0.95); pen.rotation.set(0.7, 0, -0.45); }
// confetti / sparkles / hairspray / question marks
const CONF = [0xff7fb0, 0xffd21f, 0x5ad0c8, 0xffffff, 0xa878d8];
const confetti = Array.from({ length: 90 }, (_, i) => { const m = add(new THREE.PlaneGeometry(0.035, 0.05), mat(CONF[i % 5], 0.6, 0, { side: THREE.DoubleSide, emissive: CONF[i % 5], emissiveIntensity: 0.25 }), 0, 0, 0, scene, false); m.visible = false; return m; });
const starTex = canvasTex(128, 128, (c) => { c.translate(64, 64); c.fillStyle = '#fff6c0'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 13 : 60; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); });
const stars = Array.from({ length: 14 }, () => { const m = add(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshBasicMaterial({ map: starTex, alphaTest: 0.4, color: new THREE.Color(1.5, 1.3, 0.8) }), 0, 0, 0, scene, false); m.visible = false; return m; });
const steamTex = canvasTex(128, 128, (c) => { c.beginPath(); c.arc(64, 64, 56, 0, 7); c.fillStyle = '#e3cdf0'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#8a5aa0'; c.stroke(); });
const puffs = Array.from({ length: 20 }, () => { const m = add(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: steamTex, alphaTest: 0.5 }), 0, 0, 0, scene, false); m.visible = false; return m; });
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
const disL = [0xff2a3a, 0x2a6aff].map((c) => { const l = new THREE.PointLight(c, 0, 6, 1.4); scene.add(l); return l; });
// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const PB = { prop: 'purse', arms: 'grip' };
const at3 = (keys) => (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const [a, b] = [keys[i], keys[i + 1]], k = smooth(seg(t, a[0], b[0])); return [1, 2, 3].map((j) => lerp(a[j], b[j], k)); };
const J = [JB.x, JB.y, JB.z];

const SHOTS = [
  // ================= HOOK
  // "A woman was getting ready for her wedding,"
  S(0, 'suite', null, mv([-0.12, 1.3, 1.5], [0.1, 1.22, 1.0], [0.08, 1.02, Z0], 42, [0, 1.1, Z0]), [P('bride', -0.3, (tl, t) => ({ expr: 'laugh', gaze: 0.3, arms: t > 0.9 ? 'clap' : 'cheeks', bob: true })), P('mil', 0.48, (tl, t) => ({ expr: 'sly', gaze: -1, ...PB }), -2.2)]),
  // "when her mother-in-law"
  S(1.62, 'suite', 'push', on(0.5, -2.2, HA, 2.0, 1.55, 0.1, 35), [P('mil', 0.5, (tl, t) => ({ expr: 'sly', gaze: -0.8 + 1.4 * smooth(seg(t, 2.0, 2.2)), ...PB }), -2.2)]),
  // "suddenly disappeared from the room."  - tiptoe, poof
  S(2.38, 'suite', 'pull', mv([0.12, 1.38, 1.8], [0.34, 1.3, 1.45], [0.3, 1.02, -2.1], 45, [0.3, 1.1, -2.1]), [P('bride', -0.3, (tl, t) => ({ expr: t > 3.3 ? 'confused' : 'laugh', gaze: t > 3.15 ? 1 : -0.4, arms: t > 3.3 ? 'down' : 'clap' })), P('mil', (tl, t) => 0.45 + 0.45 * smooth(seg(t, 2.42, 2.95)), (tl, t) => ({ hide: t > 3.0, expr: 'sly', gaze: 1, walk: true, bob: true, ...PB }), -2.25)], { poof: [0.9, 0.78, -2.12, 2.96], free: 1 }),
  // "At first, she didn't think much of it."
  S(4.02, 'suite', 'push', on(-0.3, Z0, HA, 1.95, 1.5, 0.1, 36), [P('bride', -0.3, (tl, t) => ({ expr: t > 4.5 ? 'laugh' : 'neutral', gaze: 0.6, arms: t > 4.5 ? 'shrug' : 'down', bob: t > 4.6 }))]),
  // "But then she noticed something missing."
  S(5.54, 'suite', 'pull', mv([-0.62, 1.3, 0.55], [-0.68, 1.24, -0.05], [-0.62, 1.04, -2.1], 41, [-0.55, 1.1, Z0]), [P('bride', -0.45, (tl, t) => ({ expr: t > 6.4 ? 'shock' : 'confused', gaze: -1, gazeY: 0.7, arms: t > 6.4 ? 'cheeks' : 'down' }))]),
  // "Her wedding earrings."  - the empty box
  S(6.98, 'suite', 'push', mv([JB.x + 0.05, 1.22, -2.15], [JB.x, 1.13, -2.36], [JB.x, 0.9, JB.z], 41, [JB.x, 0.9, JB.z], 0.004), []),
  // ================= BUILD: the heirloom
  // "These weren't ordinary earrings."
  S(8.38, 'mom', 'push', mv([0.05, 1.47, -0.62], [-0.02, 1.43, -0.78], [0, 1.37, -1.3], 40, [0, 1.42, -1.3], 0.003), [], { hero: true, stars: [0, 1.4, -1.32, 8.55], starK: 0.2 }),
  // "Her mother had given them to her as a"
  S(9.72, 'mom', 'pull', mv([-0.22, 1.3, 0.75], [0.04, 1.22, 0.35], [0, 1.02, Z0], 42, [0, 1.1, Z0]), [P('mom', -0.36, (tl, t) => ({ expr: 'laugh', gaze: 1, arms: 'hold', prop: 'jbox', propX: 256 + 30 * smooth(clamp(tl / 0.7)), talk: true })), P('brideY', 0.38, (tl, t) => ({ expr: t > 10.2 ? 'laugh' : 'shock', gaze: -1, arms: t > 10.2 ? 'clap' : 'cheeks', bob: true }))]),
  // "family heirloom,"
  S(11.0, 'mom', 'push', on(0.36, Z0, HA, 1.8, 1.4, 0.08, 35), [P('brideY', 0.36, (tl, t) => ({ expr: 'laugh', ear: true, arms: 'cheeks', bob: true }))], { stars: [0.36, 1.08, -1.9, 11.1] }),
  // "explaining that women in their family"  - 1924
  S(11.94, 'gal', 'pull', mv([-3.3, 1.56, 0.35], [-2.55, 1.5, 0.1], [-2.75, 1.34, -3.3], 42, [-2.7, 1.5, -3.3], 0.004, [-2.35, 1.34, -3.3]), [], { follow: 1 }),
  // "had worn them at their weddings for generations."  - along the wall to today
  S(13.18, 'gal', 'push', mv([-1.6, 1.52, -0.05], [2.72, 1.5, -0.35], [-1.1, 1.34, -3.3], 43, [0, 1.5, -3.3], 0.003, [2.7, 1.36, -3.3]), [], { stars: [2.7, 1.62, -3.2, 14.65], follow: 1 }),
  // "And her mother-in-law knew exactly"
  S(15.26, 'suite', 'pull', mv([-0.2, 1.3, 0.75], [0.04, 1.22, 0.35], [0.02, 1.02, Z0], 42, [0, 1.1, Z0]), [P('bride', -0.36, (tl, t) => ({ expr: 'laugh', gaze: 0.9, ear: true, arms: 'cheeks', talk: true, bob: true })), P('mil', 0.4, (tl, t) => ({ expr: 'fake', gaze: -1, ...PB }))]),
  // "how important they were."  - it's all she sees
  S(16.56, 'suite', 'push', on(0.42, Z0, HA + 0.02, 1.62, 1.18, 0.04, 34, 0.0), [P('mil', 0.42, (tl, t) => ({ expr: 'sly', gaze: -0.5, glint: smooth(seg(t, 16.85, 17.05)), ...PB }))]),
  // "The bride immediately confronted her,"
  S(17.66, 'suite', 'pull', mv([-0.3, 1.32, 0.8], [0.05, 1.22, 0.3], [0, 1.02, Z0], 43, [0, 1.1, Z0]), [P('bride', (tl) => -0.75 + 0.38 * smooth(clamp(tl / 0.45)), (tl, t) => ({ expr: 'angry', gaze: 1, arms: 'accuse', talk: true, bob: true })), P('mil', (tl) => 0.36 + 0.08 * smooth(clamp((tl - 0.3) / 0.4)), (tl, t) => ({ expr: t > 18.0 ? 'shock' : 'neutral', gaze: -1, ...PB }))]),
  // "but the MIL denied"
  S(19.22, 'suite', 'push', on(0.44, Z0, HA, 2.25, 1.95, 0.1, 38), [P('mil', 0.44, (tl, t) => ({ expr: 'fake', gaze: -0.6, arms: 'surrender', talk: true, sweat: true }))]),
  // "taking anything."  - a halo
  S(20.3, 'suite', 'push', on(0.44, Z0, HA + 0.08, 1.72, 1.45, 0.04, 38, 0.0), [P('mil', 0.44, (tl, t) => ({ expr: 'laugh', arms: 'clap', halo: Math.max(0.01, pop(t, 20.42, 0.26)), sweat: true, bob: true }))], { stars: [0.44, 1.32, -1.95, 20.5] }),
  // "So the bride asked to check her bag."
  S(21.2, 'suite', 'pull', mv([-0.24, 1.26, 0.8], [0.04, 1.16, 0.4], [0, 1.0, Z0], 42, [0, 1.1, Z0]), [P('bride', -0.36, (tl, t) => ({ expr: 'squint', gaze: 1, gazeY: 0.6, arms: 'point', talk: true })), P('mil', 0.42, (tl, t) => ({ expr: t > 21.9 ? 'shock' : 'fake', gaze: t > 21.9 ? 0 : -1, sweat: true, ...PB }))]),
  // "her bag."
  S(22.2, 'suite', 'push', mv([0.36, 0.9, -0.55], [0.42, 0.8, -0.85], [0.42, 0.7, Z0], 38, [0.42, 0.7, Z0]), [P('mil', 0.42, (tl, t) => ({ expr: 'shock', gazeY: 1, sweat: true, prop: 'purse', arms: 'grip', propX: 256 + 5 * Math.sin(t * 40) }))]),
  // "Her mother-in-law refused"
  S(22.84, 'suite', 'pull', on(0.42, Z0, HA - 0.06, 2.05, 1.7, 0.1, 37), [P('mil', (tl, t) => 0.42 + 0.03 * Math.sin(t * 15), (tl, t) => ({ expr: 'angry', arms: 'hug', prop: 'purse', propY: -160, gaze: -0.8, talk: true }))]),
  // "and held onto it."  - tug of war
  S(23.78, 'suite', 'pull', mv([-0.16, 1.2, 0.95], [0.08, 1.12, 0.6], [0, 0.98, Z0], 43, [0, 1.0, Z0]), [P('bride', (tl, t) => -0.5 + 0.08 * Math.sin((t - 23.78) * 8.5), (tl, t) => ({ expr: 'angry', gaze: 1, arms: 'pullR', sweat: true })), P('mil', (tl, t) => 0.5 + 0.08 * Math.sin((t - 23.78) * 8.5), (tl, t) => ({ expr: 'scream', gaze: -1, arms: 'pullL', sweat: true }))], { bagAt: (t) => [0.08 * Math.sin((t - 23.78) * 8.5), 0.55 + 0.02 * Math.sin(t * 23), -1.93, 0.1 * Math.sin((t - 23.78) * 17), 1.12], shakeS: 0.5 }),
  // "That's when the bride made a decision"
  S(24.86, 'suite', 'push', on(-0.36, Z0, HA + 0.02, 1.85, 1.25, 0.02, 34, 0.0), [P('bride', -0.36, (tl, t) => ({ expr: t > 25.3 ? 'squint' : 'angry', gaze: t > 25.3 ? 0 : 0.6, arms: 'hips' }))]),
  // "nobody expected."
  S(26.0, 'suite', 'pull', mv([0.3, 1.32, 1.0], [0.1, 1.22, 0.65], [0.05, 1.04, -2.1], 45, [0, 1.1, -2.1]), [P('bm1', -0.78, { expr: 'shock', gaze: 0.6, arms: 'cover' }, -2.15), P('groom', -0.06, (tl, t) => ({ expr: 'awkward', gaze: Math.sin(t * 9), arms: 'shrug' }), -2.1), P('bm2', 0.64, { expr: 'shock', gaze: -0.6, arms: 'cheeks' }, -2.15), P('mil', 1.3, { expr: 'fake', gaze: -1, sweat: true, ...PB }, -2.35)]),
  // "She called the police."
  S(27.22, 'suite', 'zoom', mv([0.03, 1.14, 0.06], [0.09, 1.12, -0.2], [0.1, 1.05, -0.78], 40, [0.1, 1.08, -0.78], 0.003), [], { phone: { m: '911', p: [0.1, 1.1, -0.78], q: (t) => [seg(t, 27.26, 27.66), t > 27.82 ? 1 : 0, Math.max(0, spring(t, 27.82, 3, 4))] } }),
  // (beat) - red and blue on her face
  S(28.12, 'suite', 'push', on(0.42, Z0, HA + 0.02, 1.8, 1.45, 0.03, 35), [P('mil', 0.42, (tl, t) => ({ expr: 'shock', gaze: Math.sin(t * 12), sweat: true, ...PB }))], { cop: [0.42, 1.5, -1.0, 2.6] }),
  // "When officers arrived"
  S(28.6, 'street', 'whip 1', mv([0.7, 1.15, 3.5], [0.2, 1.25, 2.9], [0.0, 1.15, -2.6], 48, [0, 0.8, -2.5]), [], { car: true, shakeS: 0.2, cop: [0, 1.7, -2.0, 5] }),
  // "and searched the bag,"
  S(29.5, 'suite', 'push', mv([0.68, 1.42, 0.3], [0.88, 1.36, -0.05], [0.95, 0.98, BG.z], 44, [0.95, 0.9, BG.z]), [P('cop1', 0.5, (tl, t) => ({ expr: 'squint', gaze: 0.8, gazeY: 1, arms: 'hold', bob: true }), -2.72), P('cop2', 1.4, (tl, t) => ({ expr: 'confused', gaze: -0.8, gazeY: 1, arms: 'hold', bob: true }), -2.76)], { bagAt: (t) => [BG.x + 0.012 * Math.sin(t * 31), BG.y + 0.02 * Math.abs(Math.sin(t * 13)), BG.z, 0.05 * Math.sin(t * 27), 1.0], tbl: 1, free: 1, cop: [0, 2.0, -1.2, 1.4] }),
  // "they found the missing earrings"  - inside, and up into the light
  S(30.5, 'suite', 'zoom', mv([BG.x - 0.03, 1.72, BG.z + 0.2], [BG.x + 0.01, 1.66, BG.z + 0.24], [BG.x, 0.85, BG.z + 0.045], 42, [BG.x, 0.9, BG.z], 0.004), [], { bagAt: () => [BG.x, BG.y, BG.z, 0, 1.25], bagE: true, lift: [30.98, 31.42], stars: [BG.x, 1.06, BG.z + 0.03, 31.2], starK: 0.2, tbl: 1 }),
  // "inside."  - caught
  S(31.5, 'suite', 'pull', mv([0.2, 1.28, 0.75], [0.05, 1.2, 0.4], [0.02, 1.02, Z0], 42, [0, 1.1, Z0]), [P('cop1', -0.38, { expr: 'squint', gaze: 1, arms: 'mug', prop: 'earr' }), P('mil', 0.4, (tl, t) => ({ expr: 'twitch', gaze: -0.6, arms: 'surrender', sweat: true }))], { cop: [0, 1.9, -1.0, 1.8] }),
  // "The earrings were returned,"
  S(32.14, 'suite', 'push', mv([-0.24, 1.28, 0.6], [0.0, 1.2, 0.25], [0, 1.03, Z0], 42, [0, 1.1, Z0]), [P('bride', -0.36, (tl, t) => ({ expr: 'laugh', gaze: 0.8, ear: t > 32.66, arms: t > 32.66 ? 'cheeks' : 'clap', bob: true })), P('cop2', 0.38, (tl, t) => ({ expr: 'grin', gaze: -1, arms: t > 32.66 ? 'hips' : 'take', prop: null }))], { stars: [-0.36, 1.05, -1.9, 32.68] }),
  // "and the police asked the bride whether she"
  S(33.28, 'suite', 'pull', mv([0.24, 1.3, 0.8], [0.0, 1.22, 0.45], [0, 1.02, Z0], 42, [0, 1.1, Z0]), [P('cop1', -0.38, (tl, t) => ({ expr: 'neutral', gaze: 1, talk: true, arms: 'hold', prop: 'clip' })), P('bride', 0.4, (tl, t) => ({ expr: 'neutral', gaze: -1, ear: true, arms: 'eat' }))]),
  // "wanted to press charges."
  S(34.5, 'suite', 'push', mv([0.03, 1.16, 0.16], [0.0, 1.13, 0.04], [0, 1.06, -0.78], 41, [0, 1.1, -0.78], 0.004), [P('mil', 0.36, { expr: 'shock', gaze: -1, arms: 'cheeks', sweat: true }, -2.3)], { form: [0, 1.13, -0.78] }),
  // ================= the twist
  // "But here's where things"
  S(35.76, 'home', 'pull', mv([-0.3, 1.36, 1.0], [-0.05, 1.3, 0.55], [0.02, 1.05, Z0], 45, [0, 1.1, Z0]), [P('brideH', 0, (tl, t) => ({ expr: 'tired', arms: 'hold', prop: 'phone', gazeY: 0.6 }))], { glowP: [0, 0.95, -1.1, 0.25] }),
  // "got even worse."
  S(36.5, 'home', 'push', on(0, Z0, HA, 1.75, 1.3, 0.05, 35), [P('brideH', 0, (tl, t) => ({ expr: t > 36.75 ? 'shock' : 'tired', arms: 'hold', prop: 'phone', gazeY: 0.9 }))], { glowP: [0, 0.95, -1.0, 0.45], buzz: [36.62, 36.9, 37.18] }),
  // "Instead of apologizing,"
  S(37.52, 'fam', 'pull', mv([-0.22, 1.34, 0.9], [0.05, 1.26, 0.6], [0, 1.03, Z0], 44, [0, 1.1, Z0]), [P('fil', 0, (tl, t) => ({ expr: t > 38.1 ? 'angry' : 'fake', arms: 'sign', sign: t > 38.1 ? 'NOPE' : 'SORRY', signBg: t > 38.1 ? '#b01828' : '#2f6e5f', signK: t > 38.1 ? 0.7 + 0.3 * pop(t, 38.1, 0.24) : 1, gaze: 0 })), P('sis', -0.62, { expr: 'angry', gaze: 0.5, arms: 'cross' }, -2.05), P('aunt', 0.62, { expr: 'angry', gaze: -0.5, arms: 'hips' }, -2.05)]),
  // "her new husband's family started sending her"
  S(38.84, 'fam', 'push', mv([-0.95, 1.28, 1.0], [0.85, 1.24, 0.85], [-0.72, 1.03, Z0], 41, [0, 1.1, Z0], 0.004, [0.7, 1.03, Z0]), [P('bro', -1.2, (tl, t) => ({ expr: 'angry', gazeY: 0.8, arms: 'hold', prop: 'phone', bob: true }), -2.05), P('sis', -0.42, (tl, t) => ({ expr: 'squint', gazeY: 0.8, arms: 'hold', prop: 'phone', bob: true })), P('fil', 0.36, (tl, t) => ({ expr: 'angry', gazeY: 0.8, arms: 'hold', prop: 'phone', bob: true })), P('aunt', 1.12, (tl, t) => ({ expr: 'scream', arms: 'hold', prop: 'phone', bob: true }), -2.05)], { free: 1, follow: 1 }),
  // "threatening messages"
  S(40.3, 'home', 'push', mv([0.03, 1.14, 0.02], [0.09, 1.12, -0.18], [0.1, 1.055, -0.78], 40, [0.1, 1.08, -0.78], 0.003), [], { phone: { m: 'chat', p: [0.1, 1.1, -0.78], q: (t) => [40.12, 40.42, 40.7, 40.95].map((a) => seg(t, a, a + 0.2)), buzz: [40.42, 40.7, 40.95] } }),
  // "and blaming her"
  S(41.42, 'fam', 'pull', mv([0.2, 1.3, 0.9], [0, 1.24, 0.3], [0, 1.05, Z0], 44, [0, 1.1, Z0]), [P('sis', -0.62, (tl, t) => ({ expr: 'scream', arms: 'accuse', bob: true })), P('bro', 0.62, (tl, t) => ({ expr: 'angry', arms: 'accuse', talk: true, bob: true })), P('fil', 0, (tl, t) => ({ expr: 'angry', arms: 'accuse', talk: true, bob: true }), -2.3)], { shakeS: 0.4 }),
  // "for embarrassing the mother-in-law."  - the victim
  S(42.08, 'fam', 'push', mv([-0.14, 1.28, 1.35], [0.03, 1.22, 0.95], [0, 1.03, Z0], 42, [0, 1.1, Z0]), [P('mil', 0, (tl, t) => ({ expr: t > 43.05 ? 'sly' : 'sad', tears: t < 43.05, arms: t > 43.05 ? 'clap' : 'cheeks', bob: t < 43.05, gaze: 0 })), P('aunt', -0.52, { expr: 'sad', gaze: 1, arms: 'give' }, -2.2), P('sis', 0.52, { expr: 'sad', gaze: -1, arms: 'take' }, -2.2)]),
  // "Imagine that."
  S(43.6, 'home', 'pull', on(0, Z0, HA, 2.0, 1.6, 0.08, 36), [P('brideH', 0, (tl, t) => ({ expr: 'bored', arms: 'shrug', gaze: 0 }))], { glowP: [0, 1.0, -1.0, 0.2] }),
  // ================= PAYOFF
  // "Someone steals your family heirloom"
  S(44.36, 'suite', 'push', mv([JB.x + 0.12, 1.24, -2.1], [JB.x + 0.02, 1.2, -2.24], [JB.x, 0.93, JB.z], 41, [JB.x, 0.9, JB.z], 0.004), [], { boxE: true, steal: [44.5, 44.95, 45.15, 45.62] }),
  // "on your wedding day,"
  S(45.72, 'altar', 'pull', mv([-0.1, 1.34, 2.1], [0.1, 1.26, 1.7], [0.05, 1.04, -2.1], 44, [0, 1.1, -2.1]), [P('groom', -0.58, { expr: 'laugh', gaze: 1, arms: 'hold' }, -2.1), P('bride', 0.04, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true }, -2.1), P('mil', 0.68, (tl, t) => ({ expr: 'smug', gaze: 0, ear: true, arms: 'cheeks' }), -2.2)], { conf: 45.6, stars: [0.68, 1.08, -2.15, 46.0], free: 1 }),
  // "gets caught,"
  S(46.62, 'mug', 'whip 1', mv([-0.06, 1.24, 0.6], [0.03, 1.2, 0.3], [0, 1.04, -2.6], 40, [0, 1.1, -2.6]), [P('mil', 0, (tl, t) => ({ expr: t > 46.95 ? 'full0' : 'fake', gaze: 0, arms: 'sign', sign: ['THE THIEF', 'earrings, x2'] }), -2.6)], { flashes: [46.92] }),
  // "and somehow"
  S(47.42, 'mug', 'whip -1', mv([0.05, 1.26, 0.72], [0.02, 1.22, 0.5], [0, 1.04, -2.6], 40, [0, 1.1, -2.6]), [P('bride', 0, (tl, t) => ({ expr: 'confused', ear: true, gaze: Math.sin(t * 9), arms: 'shrug' }), -2.6)]),
  // "YOU become the villain."
  S(47.82, 'mug', 'zoom', mv([0.02, 1.22, 0.05], [0, 1.18, -0.25], [0, 1.03, -2.6], 40, [0, 1.1, -2.6]), [P('bride', 0, (tl, t) => ({ expr: t > 48.45 ? 'full0' : 'shock', ear: true, gaze: 0, arms: 'sign', sign: t > 48.35 ? 'VILLAIN' : ['THE BRIDE', '???'], signBg: t > 48.35 ? '#b01828' : '#15161c', signK: t > 48.35 ? 0.75 + 0.25 * pop(t, 48.35, 0.24) : 1 }), -2.6)], { flashes: [48.42], stampAt: 48.38 }),
  // "Would you press charges against your"
  S(49.1, 'court', 'pull', mv([-0.16, 1.62, 1.35], [0.04, 1.58, 1.05], [0, 1.34, -2.85], 45, [0, 1.4, -2.85]), [], { scales: true }),
  // "mother-in-law,"
  S(50.2, 'court', 'push', on(0, Z0, HA, 1.95, 1.6, 0.06, 36), [P('mil', 0, (tl, t) => ({ expr: 'fake', gaze: 0, halo: Math.max(0.01, pop(t, 50.35, 0.24)), arms: 'clap', sweat: true }))]),
  // "even if it meant starting your marriage"
  S(50.88, 'altar', 'pull', mv([-0.16, 1.26, 0.35], [0.03, 1.2, 0.0], [-0.02, 1.05, -2.1], 42, [0, 1.1, -2.1]), [P('groom', -0.36, (tl, t) => ({ expr: 'awkward', gaze: Math.sin(t * 6), arms: 'hold' }), -2.1), P('bride', 0.32, (tl, t) => ({ expr: t > 51.7 ? 'awkward' : 'grin', gaze: t > 51.7 ? 1 : -1, ear: true, arms: 'hold' }), -2.1)]),
  // "with a massive family conflict?"  - everyone, everything
  S(52.2, 'altar', 'pull', mv([0.0, 1.28, 1.2], [0.04, 1.42, 3.0], [0, 1.06, -2.1], 50, [0, 1.1, -2.1]), [P('groom', -0.3, (tl, t) => ({ expr: 'scream', arms: 'cheeks', gaze: 1 }), -2.1), P('bride', 0.3, (tl, t) => ({ expr: t > 53.35 ? 'bored' : 'shock', ear: true, gaze: t > 53.35 ? 0 : -1, arms: t > 53.35 ? 'shrug' : 'down' }), -2.05), P('fil', (tl, t) => -0.98 + 0.05 * Math.sin(t * 9), { expr: 'angry', gaze: 1, talk: true, arms: 'accuse' }, -2.3), P('sis', -1.5, { expr: 'scream', gaze: 1, arms: 'up', bob: true }, -2.7), P('mil', -0.66, { expr: 'scream', gaze: 1, arms: 'up', bob: true }, -2.85), P('mom', (tl, t) => 0.98 + 0.05 * Math.sin(t * 8 + 1), { expr: 'angry', gaze: -1, talk: true, arms: 'take' }, -2.3), P('dad', 1.52, { expr: 'scream', gaze: -1, arms: 'up', bob: true }, -2.7), P('bm1', 0.68, { expr: 'scream', gaze: -1, arms: 'dance', bob: true }, -2.85)], { flyAt: 52.35, shakeS: 0.35, free: 1 }),
];
export const total = 54.4;
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'day'; });
for (const s of SHOTS) { if (s.free || s.cam.on || s.cast.length < 2) continue; const val = (v) => (typeof v === 'function' ? v(s.dur * 0.6, s.at + s.dur * 0.6) : v), all = s.cast.map((c) => [val(c[1]), val(c[2])]); const zf = Math.max(...all.map((c) => c[1])), xs = all.filter((c) => zf - c[1] < 0.12).map((c) => c[0]); if (xs.length < 2) continue;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.62) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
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
const flashAt = (s, t) => (s.flashes || []).reduce((a, f) => a + (t >= f ? 0.55 * Math.exp(-(t - f) * 9) : 0), 0);
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  boxEar.forEach((e, i) => { e.visible = !!s.boxE; e.position.set(i ? 0.05 : -0.05, 0.262, -0.022); }); tbl.visible = !!s.tbl; grips.visible = !s.bagE;
  const B = s.bagAt; bag.visible = !!B; if (B) { const [x, y, z, r, k] = B(t); bag.position.set(x, y, z); bag.rotation.z = r; bag.scale.setScalar(k); }
  bagEar.forEach((e, i) => { e.visible = !!s.bagE; e.position.set(i ? 0.045 : -0.04, 0.155, -0.08 + i * 0.012); e.rotation.set(-1.42, 0, 0.15 - i * 0.3); });
  hand3.visible = false;
  if (s.steal) {     // in from the top right, a pinch, and away with the pair
    const [a, b, c, d] = s.steal, [x, y, z] = at3([[a, 0.55, 0.75, 0.14], [b, 0.0, 0.315, 0.045], [c, 0.0, 0.305, 0.045], [d, 0.6, 0.85, 0.16]])(t); hand3.visible = t > a; hand3.position.set(J[0] + x, J[1] + y, J[2] + z); hand3.rotation.z = 0.1 * Math.sin(t * 9) * (t < b ? 1 : 0.3);
    if (t > c) boxEar.forEach((e, i) => e.position.set(x + (i ? 0.028 : -0.028), y - 0.055 - 0.01 * i, z + 0.02)); }
  if (s.lift) {
    const [a, b] = s.lift, [x, y, z] = at3([[a - 0.42, 0.34, 0.55, -0.12], [a, 0.0, 0.245, -0.115], [b, 0.0, 0.4, -0.1]])(t); hand3.visible = true; hand3.position.set(BG.x + x, BG.y + y, BG.z + z); hand3.rotation.z = 0;
    if (t > a) { const k = smooth(seg(t, a, a + 0.2)); bagEar.forEach((e, i) => { const px = i ? 0.027 : -0.027; e.position.set(lerp(i ? 0.045 : -0.04, px * 1.25, k), lerp(0.155, (y - 0.03) / 1.25, k), lerp(-0.08, (z + 0.045) / 1.25, k)); e.rotation.set(-1.42 + 0.12 * k, 0, 0.14 * Math.sin(t * 11 + i)); }); } }
  furHand(!!s.steal);
  hero.visible = !!s.hero; if (s.hero) { hero.position.y = 1.42 + 0.008 * Math.sin(t * 2.2); heroEar.forEach((e, i) => { e.rotation.y = (i ? -1 : 1) * 0.35 + 1.1 * Math.sin((t - 8.4) * 1.9 + i * 0.4); e.rotation.z = 0.05 * Math.sin(t * 3 + i); }); }
  if (s.set === 'mom') fire.forEach((f, i) => { f.scale.set(1, 0.75 + 0.35 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 5.3 + i), 1); f.position.y = 0.17 + 0.17 * f.scale.y; });
  if (s.car) { const k = seg(t, s.at - 0.02, s.at + 0.62), x = -3.4 + 3.4 * easeOut(k), v = 1 - k; car.position.set(x, 0.0, -2.6); car.rotation.set(0, -0.12 * Math.sin(Math.PI * k), -0.035 * Math.sin(Math.PI * Math.min(1, k * 1.1)) + 0.03 * spring(t, s.at + 0.55, 3, 7)); wheels.forEach((w) => { w.rotation.z = -x / 0.24; }); void v; }
  if (s.cop || s.car) { const w = Math.sin(t * 13.8), r = clamp(0.5 + w), b = clamp(0.5 - w); redL.color.setRGB(0.25 + 3.4 * r, 0.03 + 0.15 * r, 0.05 + 0.2 * r); bluL.color.setRGB(0.03 + 0.2 * b, 0.08 + 0.6 * b, 0.3 + 3.6 * b); const [x, y, z, I] = s.cop || [0, 1.6, -2, 3]; disL[0].color.set(0xff2a3a); disL[1].color.set(0x2a6aff); disL[0].position.set(x - 0.8, y, z); disL[1].position.set(x + 0.8, y, z); disL[0].intensity = I * r; disL[1].intensity = I * b; }
  else { disL.forEach((l) => { l.intensity = 0; }); if (s.glowP) { const [x, y, z, I] = s.glowP; disL[1].color.set(0xa8c8ff); disL[1].position.set(x, y, z); disL[1].intensity = I * (1 + 0.5 * (s.buzz || []).reduce((a, f) => a + (t >= f ? Math.exp(-(t - f) * 8) : 0), 0)); } if (s.set === 'mom') { disL[0].color.set(0xff8a3a); disL[0].position.set(0, 0.6, -2.5); disL[0].intensity = 2.2 + 0.5 * Math.sin(t * 11) * Math.sin(t * 7.3); } }
  phone.visible = !!s.phone; if (s.phone) { const [x, y, z] = s.phone.p, bz = (s.phone.buzz || []).reduce((a, f) => a + (t >= f && t < f + 0.22 ? Math.sin((t - f) * 150) * (1 - (t - f) / 0.22) : 0), 0); phone.position.set(x + 0.0022 * bz, y + 0.004 * Math.sin(t * 2.1), z); phone.rotation.set(-0.06, 0.05 * Math.sin(t * 1.4), -0.03 + 0.012 * bz); drawPhone(s.phone.m, s.phone.q(t)); }
  form.visible = !!s.form; if (s.form) { form.position.set(...s.form); form.rotation.set(-0.08, 0.05 * Math.sin(t * 1.5), 0.015); const k = lerp(-1, 1, 0.5 - 0.5 * Math.cos(Math.max(0, t - s.at - 0.1) * 5.4)); pen.position.set(0.074 * k, -0.088 + 0.008 * Math.abs(Math.sin(t * 5.4)), 0.02); }
  tagL.visible = tagR.visible = !!s.scales; if (s.set === 'court') { const a = 0.24 * Math.sin((t - 49.1) * 4.1 + 0.6); beam.rotation.z = a; pans.forEach((p, i) => { const sd = i ? 1 : -1; p.position.set(sd * 0.55 * Math.cos(a), 1.78 + sd * 0.55 * Math.sin(a), -2.83); p.rotation.z = 0.05 * Math.sin(t * 4.1 + i); }); tagL.position.set(pans[0].position.x, pans[0].position.y - 0.68, -2.5); tagR.position.set(pans[1].position.x, pans[1].position.y - 0.68, -2.5); }
  fly.forEach((g, i) => { g.visible = false; if (s.flyAt === undefined) return; const T = 0.85, q = (t - s.flyAt - i * 0.13); if (q < 0) return; const n = Math.floor(q / T), k = (q % T) / T, sd = (i + n) % 2 ? 1 : -1; g.visible = true; g.position.set(sd * lerp(1.7, -1.7, k), 1.25 + 0.1 * (i % 3) + 1.9 * k * (1 - k) + 0.12 * hash(i + n), -2.2 - 0.5 * hash(i * 3 + n)); g.rotation.set(q * 5 + i, q * 4, q * 6 * sd); g.scale.setScalar(Math.min(1, k * 9, (1 - k) * 9)); });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1, K = s.starK ?? 1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = (0.28 + 0.34 * easeOut(clamp(q / 0.6))) * K; m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, K * Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false; if (s.poof) { const [x, y, z, a] = s.poof, q = t - a + 0.06, D = 0.65; if (q > 0 && q < D) { m.visible = true; const k = easeOut(q / D), an = i * 0.524 * 2.3, r = 0.1 + 0.36 * k * (0.3 + 0.7 * hash(i)); m.position.set(x + Math.cos(an) * r, y + Math.sin(an) * r * 1.25 + 0.15 * k, z + 0.01 * i); m.scale.setScalar(Math.max(0.001, 0.85 * Math.min(1, q * 14) * (1 - (q / D) ** 3) * (0.7 + 0.5 * hash(i * 3)))); } } });
  qMarks.forEach((m, i) => { const st = (s.sparkBox ?? 0) + i * 0.1; m.visible = s.sparkBox !== undefined && t >= st && i < 3; if (!m.visible) return; const k = pop(t, st, 0.26); m.position.set(J[0] + (i - 1) * 0.115, J[1] + 0.47 + (i === 1 ? 0.025 : 0) + 0.006 * Math.sin(t * 5 + i), J[2] + 0.05); m.scale.setScalar(Math.max(0.001, k * 0.52)); m.rotation.z = -0.22 * (i - 1) + 0.1 * Math.sin(t * 6 + i * 2); });
}
const furHand = (on) => { cuff.visible = on; hand3.children.at(-1).visible = hand3.children.at(-2).visible = on; cuff.visible = on; };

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
  const E = SETS[s.set], night = s.mood === 'night', dim = night ? 0.42 : 1, f = s.follow ? s.cam.look.clone().lerp(s.cam.lookB, u) : s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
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
const KEYWORDS = new Set(['ready', 'wedding', 'mother-in-law', 'disappeared', 'first', 'noticed', 'missing', 'earrings', 'ordinary', 'mother', 'heirloom', 'women', 'weddings', 'generations', 'exactly', 'important', 'immediately', 'confronted', 'denied', 'anything', 'check', 'bag', 'refused', 'held', 'decision', 'nobody', 'police', 'officers', 'searched', 'found', 'inside', 'returned', 'asked', 'press', 'charges', 'worse', 'apologizing', "husband's", 'threatening', 'messages', 'blaming', 'embarrassing', 'imagine', 'steals', 'wedding', 'caught', 'you', 'villain', 'against', 'marriage', 'massive', 'conflict']);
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
  grade.material.uniforms.exposure.value = (1 + tr.flash + flashAt(s, t)); grade.material.uniforms.sepia.value = mood === 'flash' ? 1 : 0;   // house rule: no fade-in or fade-out
  renderer.setRenderTarget(null); grade.render(renderer);
}
window.renderAt = renderAt; window.total = total; window.__dbg = { camera, scene };
