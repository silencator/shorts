// "Would you have given the cat back?" - 2D code-drawn characters in three small 3D worlds.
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

// ---------- three small worlds: the street, my living room, the line-up; one is visible at a time ----------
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

// ---------- 1. the street: my house on the left, the neighbour's on the right ----------
const streetG = outdoor('street', { sky: ['#4fa8e4', '#a0daf4', '#fdf0d8'], cloud: 'rgba(255,255,255,0.8)', hills: ['#a8c8a0', '#86b67a'], woods: ['#5f9a55', '#6fab60', '#4f8a4a'], ground: ['#6fa844', '#84bf54', '#5a9238', '#96cc64'], bg: 0xa0daf4, hemi: [0xeaf4ff, 0x90a860, 0.6], sun: [0xffe6b8, 0.42, [-3, 5, 4]], kI: 0.72 });
const siding = (a, b) => canvasTex(1024, 768, (c, w, h) => { c.fillStyle = a; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 48) { c.fillStyle = b; c.fillRect(0, y, w, 7); c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(0, y + 7, w, 5); } grain(c, w, h, 3000, '40,30,20', 0.1, 4); });
const paneT = (lit) => canvasTex(256, 256, (c, w, h) => { const q = c.createLinearGradient(0, 0, w, h); (lit ? ['#ffe9a8', '#ffc860'] : ['#5a7a8a', '#2f4450']).forEach((k, i) => q.addColorStop(i, k)); c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.moveTo(20, h); c.lineTo(120, 0); c.lineTo(170, 0); c.lineTo(70, h); c.fill(); });
const FZ = -3.9;      // the front walls
function house(x, o) { const g = streetG, tr = mat(o.trim, 0.6), wall = mat(0xffffff, 0.9, 0, { map: siding(o.a, o.b) });
  add(new THREE.BoxGeometry(3.6, 2.7, 1.8), wall, x, 1.35, FZ - 0.9, g); const s = new THREE.Shape(); s.moveTo(-2.1, 0); s.lineTo(0, 1.35); s.lineTo(2.1, 0); const r = add(new THREE.ExtrudeGeometry(s, { depth: 2.3, bevelEnabled: false }), mat(o.roof, 0.85), x, 2.66, FZ - 2.05, g); void r; const s2 = new THREE.Shape(); s2.moveTo(-1.7, 0); s2.lineTo(0, 1.08); s2.lineTo(1.7, 0); add(new THREE.ExtrudeGeometry(s2, { depth: 0.02, bevelEnabled: false }), wall, x, 2.74, FZ + 0.26, g);
  for (const d of [-1, 1]) add(rbox(0.1, 2.7, 0.1, 0.02), tr, x + d * 1.78, 1.35, FZ, g);
  add(rbox(1.0, 1.95, 0.08, 0.02), tr, o.door, 0.97 + 0.12, FZ + 0.02, g); add(rbox(0.8, 1.8, 0.08, 0.02), mat(o.dcol, 0.45), o.door, 0.9 + 0.12, FZ + 0.05, g); for (const y of [0.62, 1.4]) add(rbox(0.54, y > 1 ? 0.6 : 0.5, 0.03, 0.02), mat(o.dcol2, 0.5), o.door, y + 0.08, FZ + 0.09, g); add(new THREE.SphereGeometry(0.035, 14, 10), mat(0xe8c26a, 0.2, 0.7), o.door + 0.31, 1.0, FZ + 0.12, g);
  add(rbox(1.7, 0.12, 1.1, 0.03), mat(o.step, 0.9), o.door, 0.06, FZ + 0.55, g); add(rbox(0.8, 0.02, 0.4, 0.01), mat(o.matc, 1), o.door, 0.13, FZ + 0.42, g);
  const win = (wx, wy, w, h) => { add(rbox(w + 0.14, h + 0.14, 0.08, 0.02), tr, wx, wy, FZ + 0.01, g); add(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: paneT(o.lit), emissive: 0xffffff, emissiveMap: paneT(o.lit), emissiveIntensity: o.lit ? 0.35 : 0.1, roughness: 0.3 }), wx, wy, FZ + 0.056, g, false); add(rbox(0.04, h, 0.03, 0.01), tr, wx, wy, FZ + 0.06, g); add(rbox(w, 0.04, 0.03, 0.01), tr, wx, wy, FZ + 0.06, g); };
  win(o.win, 1.45, 0.95, 0.9); win(x, 3.15, 0.5, 0.42); add(new THREE.CylinderGeometry(0.05, 0.07, 0.16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.4, 0.8) }), o.door - 0.68, 1.75, FZ + 0.12, g, false); }
house(-2.45, { a: '#f0dcb8', b: '#d0b488', trim: 0xfffaf0, roof: 0xb0503a, door: -1.75, win: -3.2, dcol: 0x2f8f8a, dcol2: 0x257570, step: 0xd8ccb8, matc: 0xc8603a, lit: true });
house(2.45, { a: '#8a94a0', b: '#66707c', trim: 0x4a525c, roof: 0x3a3f4a, door: 1.75, win: 3.2, dcol: 0x6a2f2a, dcol2: 0x54231f, step: 0x9a968e, matc: 0x5a5248, lit: false });
{ const g = streetG; add(new THREE.PlaneGeometry(26, 1.5), mat(0xffffff, 0.95, 0, { map: canvasTex(2048, 128, (c, w, h) => { c.fillStyle = '#d0c8ba'; c.fillRect(0, 0, w, h); grain(c, w, h, 4000, '80,70,60', 0.2, 3); c.fillStyle = '#a49c8e'; for (let i = 0; i < 16; i++) c.fillRect(i * 128, 0, 5, h); c.fillRect(0, 0, w, 5); }) }), 0, 0.012, -1.75, g).rotation.x = -Math.PI / 2;
  add(rbox(26, 0.05, 0.12, 0.02), mat(0xb8b0a2, 0.9), 0, 0.015, -0.95, g); add(new THREE.PlaneGeometry(26, 5), mat(0x565a62, 0.95), 0, 0.008, 1.6, g).rotation.x = -Math.PI / 2;
  for (const x of [-1.75, 1.75]) add(new THREE.PlaneGeometry(0.9, 0.4), mat(0xd0c8ba, 0.95), x, 0.013, -2.6, g).rotation.x = -Math.PI / 2;
  // the fence between us
  const f = []; for (let i = 0; i < 9; i++) f.push(new THREE.BoxGeometry(0.03, 0.8, 0.15).translate(0, 0.42, -4.4 + i * 0.22)); for (const y of [0.25, 0.62]) f.push(new THREE.BoxGeometry(0.025, 0.06, 1.95).translate(-0.02, y, -3.5)); add(mergeGeometries(f), mat(0xfffaf0, 0.8), 0, 0, 0, g);
  // my side: flowers and a hedge. His side: weeds, a bin, a sign
  hedge(g, -3.45, -3.6, 1.3, 0.45, 0.4); const l = []; for (let i = 0; i < 46; i++) l.push([-0.95 + 0.75 * hash(i), 0.1 + 0.14 * hash(i * 3), -3.7 + 0.5 * hash(i * 7), 0.05, [0xff7fb0, 0xffd21f, 0xffffff, 0x4f8f45, 0x4f8f45][i % 5]]); balls(g, l);
  const wd = []; for (let i = 0; i < 40; i++) { const x = i % 2 ? 0.25 + 0.7 * hash(i) : 2.75 + 1.3 * hash(i); wd.push(new THREE.ConeGeometry(0.02, 0.22 + 0.3 * hash(i * 3), 4).rotateZ(0.5 * (hash(i * 5) - 0.5)).translate(x, 0.13, -3.6 + 0.6 * hash(i * 9))); } add(mergeGeometries(wd), mat(0x8a8a3a, 0.95), 0, 0, 0, g);
  add(new THREE.CylinderGeometry(0.24, 0.2, 0.62, 20), mat(0x5a6470, 0.5, 0.4), 3.0, 0.32, -3.35, g); add(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 20), mat(0x6a7480, 0.5, 0.4), 3.03, 0.66, -3.35, g).rotation.z = 0.12;
  add(rbox(0.05, 0.75, 0.05, 0.01), mat(0x6b4a30, 0.9), 0.62, 0.37, -3.05, g); const sg = sign(g, 0.62, 0.36, 620, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 20, '#f4ead0'); c.lineWidth = 14; c.strokeStyle = '#b8202a'; c.strokeRect(20, 20, w - 40, h - 40); txt(c, 'KEEP OUT', w / 2, 130, 98, '#b8202a'); txt(c, '(yes, you)', w / 2, 255, 62, '#3a2a24', 800); }, 0.62, 0.78, -3.02); sg.rotation.z = -0.07;
  tree(g, -4.9, -5.2, 1.6); tree(g, 0.0, -6.6, 1.7); tree(g, 4.9, -5.4, 1.5, [0x7a8a4a, 0x8a9a52, 0x6a7a3e]); tree(g, 7.2, -4.4, 1.5); tree(g, -7.2, -4.6, 1.5);
  // mailboxes
  for (const [x, col] of [[-0.62, 0x2f8f8a], [1.02, 0x6a2f2a]]) { if (x > 0) continue; add(rbox(0.05, 0.8, 0.05, 0.01), mat(0xfffaf0, 0.8), x, 0.4, -2.75, g); add(rbox(0.2, 0.2, 0.36, 0.08), mat(col, 0.4), x, 0.88, -2.75, g); } }
const moon = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.25, 1.05), fog: false })), sunD = new THREE.Mesh(new THREE.CircleGeometry(0.46, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.35, 0.5), fog: false })); streetG.add(moon, sunD);
const crossed = new THREE.Group(); streetG.add(crossed); { const m = add(new THREE.PlaneGeometry(0.15, 2.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.05, 0.07) }), 0, 0.028, -1.75, crossed, false); m.rotation.x = -Math.PI / 2; const t = sign(crossed, 0.95, 0.24, 760, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 30, '#e8202c'); txt(c, 'THE LINE', w / 2, h / 2 + 6, 128, '#fff'); }, 0, 1.94, -2.35); void t; for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.018, 0.018, 1.95, 8), mat(0x6b4a30, 0.8), s * 0.42, 0.95, -2.38, crossed); }

// the two bowls on my step
const bowlM = (g, x, y, z, col, label, r = 0.15) => { const b = add(new THREE.CylinderGeometry(r * 0.86, r * 1.1, 0.11, 40, 1, true), mat(col, 0.35, 0, { side: THREE.DoubleSide }), x, y + 0.055, z, g); void b; add(new THREE.TorusGeometry(r * 0.88, 0.012, 10, 40), mat(col, 0.3), x, y + 0.11, z, g).rotation.x = Math.PI / 2; add(new THREE.CylinderGeometry(r * 0.86, r * 0.9, 0.02, 36), mat(col, 0.5), x, y + 0.03, z, g);
  add(new THREE.CylinderGeometry(r * 0.99, r * 1.09, 0.072, 40, 1, true, -0.85, 1.7), mat(0xffffff, 0.6, 0, { transparent: true, alphaTest: 0.3, map: canvasTex(512, 150, (c, w, h) => txt(c, label, w / 2, h / 2, label.length > 5 ? 98 : 122, '#fff')) }), x, y + 0.052, z + 0.004, g, false); };
const BW = { y: 0.12, z: -3.05, f: -1.93, w: -1.55 };
const bowls = new THREE.Group(); streetG.add(bowls); bowlM(bowls, BW.f, BW.y, BW.z, 0xe8503a, 'FOOD'); bowlM(bowls, BW.w, BW.y, BW.z, 0x3a8fd0, 'WATER');
const heap = (g, x, y, z, r, n) => { const l = []; for (let i = 0; i < n; i++) { const a = i * 2.4, q = r * Math.sqrt(i / n); l.push([x + Math.cos(a) * q, y + 0.05 * (1 - (q / r) ** 2) + 0.012 * hash(i), z + Math.sin(a) * q, 0.017, [0x9a5a2a, 0xb87038, 0x7a4420][i % 3], 1, 0.7, 1]); } const o = new THREE.Group(); g.add(o); balls(o, l, 1); return o; };
const kib = heap(bowls, BW.f, 0, BW.z, 0.115, 90), wat = add(new THREE.CylinderGeometry(0.125, 0.125, 0.01, 36), new THREE.MeshPhysicalMaterial({ color: 0x7ad0f4, roughness: 0.05, clearcoat: 1 }), BW.w, 0.2, BW.z, bowls, false);
const fall = Array.from({ length: 40 }, (_, i) => add(new THREE.IcosahedronGeometry(0.017, 0), mat([0x9a5a2a, 0xb87038, 0x7a4420][i % 3], 0.8), 0, 0, 0, streetG)), pourM = add(new THREE.CylinderGeometry(0.016, 0.022, 1, 12), new THREE.MeshPhysicalMaterial({ color: 0x9adcf8, roughness: 0.05, transparent: true, opacity: 0.8 }), 0, 0, 0, streetG, false);
const bagG = new THREE.Group(); streetG.add(bagG); { add(rbox(0.26, 0.4, 0.13, 0.04), mat(0xf2b41e, 0.6), 0, 0.2, 0, bagG); add(new THREE.PlaneGeometry(0.22, 0.3), mat(0xffffff, 0.6, 0, { map: canvasTex(330, 450, (c, w, h) => { c.fillStyle = '#f2b41e'; c.fillRect(0, 0, w, h); c.save(); c.translate(w, h); c.rotate(Math.PI); txt(c, 'CAT', w / 2, 110, 130, '#7a2a10'); txt(c, 'FOOD', w / 2, 230, 112, '#7a2a10'); c.beginPath(); c.ellipse(w / 2, 365, 46, 36, 0, 0, 7); c.fillStyle = '#7a2a10'; c.fill(); for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(w / 2 - 57 + i * 38, 320 - 14 * (i % 3 ? 1 : 0), 17, 0, 7); c.fill(); } c.restore(); }) }), 0, 0.21, 0.067, bagG, false); }
const jug = new THREE.Group(); streetG.add(jug); add(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 24), new THREE.MeshPhysicalMaterial({ color: 0xa8e0f8, roughness: 0.1, transparent: true, opacity: 0.75 }), 0, 0.15, 0, jug); add(new THREE.TorusGeometry(0.075, 0.016, 10, 24), mat(0x3a8fd0, 0.4), 0.13, 0.16, 0, jug);

// ---------- 2. my living room: sofa, fireplace, front door ----------
const DX = 2.15;
const liveG = indoor('live', { wall: panel('#e8a95c', '#fff0d8', '#fffaf0'), floor: planks([176, 116, 70], '#5a3418'), hemi: [0xfff0dc, 0xb08060, 0.66], sun: [0xffe0b0, 0.42, [3, 4, 5]], key: 0xffe0b4, kI: 0.92 });
{ const g = liveG, t = mat(0x2f8f8a, 0.85), t2 = mat(0x38a29c, 0.85); add(rbox(2.0, 0.45, 0.8, 0.1), t, -1.75, 0.27, -2.85, g); add(rbox(2.0, 0.75, 0.26, 0.12), t, -1.75, 0.68, -3.15, g); for (const d of [-1, 1]) { add(rbox(0.26, 0.66, 0.84, 0.12), t, -1.75 + d * 1.02, 0.4, -2.84, g); add(rbox(0.88, 0.2, 0.66, 0.08), t2, -1.75 + d * 0.45, 0.54, -2.76, g); } for (const [x, c] of [[-2.45, 0xffc83a], [-1.05, 0xe8603a]]) { const p = add(rbox(0.42, 0.4, 0.16, 0.08), mat(c, 0.9), x, 0.8, -2.86, g); p.rotation.set(-0.2, 0, x < -2 ? 0.2 : -0.2); }
  // the fireplace
  const br = mat(0xffffff, 0.9, 0, { map: canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#e0c8b0'; c.fillRect(0, 0, w, h); for (let r = 0; r < 10; r++) for (let k = 0; k < 6; k++) { const q = 0.8 + 0.3 * hash(r * 9 + k); c.fillStyle = `rgb(${176 * q | 0},${84 * q | 0},${62 * q | 0})`; c.fillRect(k * 104 - (r % 2) * 52 + 4, r * 52 + 4, 96, 44); } }) });
  for (const d of [-1, 1]) add(rbox(0.3, 1.15, 0.4, 0.02), br, 0.2 + d * 0.62, 0.57, -3.2, g); add(rbox(1.54, 0.35, 0.4, 0.02), br, 0.2, 1.15, -3.2, g); add(rbox(1.75, 0.09, 0.52, 0.03), mat(0x8a5230, 0.5), 0.2, 1.36, -3.17, g); add(new THREE.BoxGeometry(0.96, 1.0, 0.04), mat(0x1a100c, 0.95), 0.2, 0.5, -3.37, g); add(rbox(1.7, 0.05, 0.7, 0.02), mat(0x9a8a7a, 0.8), 0.2, 0.025, -3.0, g); for (let i = 0; i < 3; i++) { const l = add(new THREE.CylinderGeometry(0.05, 0.055, 0.6, 12), mat(0x5a3420, 0.9), 0.2 + (i - 1) * 0.06, 0.11 + (i === 1 ? 0.09 : 0), -3.2 + (i % 2) * 0.05, g); l.rotation.set(0, 0.3 * (i - 1), Math.PI / 2); }
  sign(g, 0.92, 0.72, 920, (c, w, h) => { rr(c, 0, 0, w, h, 24, '#8a5230'); c.fillStyle = '#fff6e4'; c.fillRect(44, 44, w - 88, h - 88); txt(c, 'HOME', w / 2, 210, 170, '#c8503a'); txt(c, 'SWEET', w / 2, 370, 150, '#2f7a74'); txt(c, 'HOME', w / 2, 530, 170, '#c8503a'); }, 0.2, 1.95, -3.37); posy(g, -0.45, 1.5, -3.15, 1, 3); add(new THREE.CylinderGeometry(0.05, 0.04, 0.12, 14), plateM, -0.45, 1.45, -3.15, g); for (const [x, h] of [[0.72, 0.2], [0.86, 0.13]]) add(new THREE.CylinderGeometry(0.03, 0.03, h, 14), mat(0xfff6e4, 0.6), x, 1.4 + h / 2, -3.12, g);
  add(new THREE.CircleGeometry(1.25, 48), mat(0xd8604a, 0.98), 0.1, 0.008, -1.9, g).rotation.x = -Math.PI / 2; add(new THREE.CircleGeometry(1.05, 48), mat(0xfff0d8, 0.98), 0.1, 0.012, -1.9, g).rotation.x = -Math.PI / 2; add(new THREE.CircleGeometry(0.7, 48), mat(0x2f8f8a, 0.98), 0.1, 0.016, -1.9, g).rotation.x = -Math.PI / 2;
  // lamp
  add(new THREE.CylinderGeometry(0.014, 0.014, 1.35, 10), mat(0xd8a84a, 0.3, 0.6), -3.1, 0.68, -2.9, g); add(new THREE.CylinderGeometry(0.17, 0.27, 0.32, 28, 1, true), mat(0xffe2a8, 0.8, 0, { side: THREE.DoubleSide, emissive: 0xffb850, emissiveIntensity: 0.8 }), -3.1, 1.48, -2.9, g, false);
  // the front door
  add(rbox(1.18, 2.3, 0.1, 0.02), mat(0xfffaf0, 0.6), DX, 1.15, -3.38, g); }
const win3 = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.95), new THREE.MeshBasicMaterial({ fog: false, map: canvasTex(512, 440, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#7ac4f0'); s.addColorStop(1, '#fdf0d8'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = '#66707c'; c.fillRect(230, 190, 220, 260); c.fillStyle = '#3a3f4a'; c.beginPath(); c.moveTo(200, 195); c.lineTo(340, 90); c.lineTo(480, 195); c.fill(); c.fillStyle = '#6fab60'; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(i * 90, h, 60, 0, 7); c.fill(); } }) })); win3.position.set(-1.75, 1.78, -3.385); liveG.add(win3); for (const [w, h, x, y] of [[1.26, 0.08, -1.75, 2.28], [1.26, 0.1, -1.75, 1.28], [0.08, 1.05, -2.34, 1.78], [0.08, 1.05, -1.16, 1.78], [0.04, 0.95, -1.75, 1.78], [1.1, 0.04, -1.75, 1.8]]) add(rbox(w, h, 0.07, 0.01), mat(0xfffaf0, 0.6), x, y, -3.35, liveG); for (const d of [-1, 1]) add(rbox(0.26, 1.25, 0.08, 0.04), mat(0xc8503a, 0.9), -1.75 + d * 0.76, 1.75, -3.3, liveG);
const dusk = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 2.1), new THREE.MeshBasicMaterial({ fog: false, map: canvasTex(400, 858, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); ['#1c2450', '#5a4a8a', '#e88a6a', '#3a4a4a', '#2a3a34'].forEach((k, i) => s.addColorStop([0, 0.35, 0.6, 0.63, 1][i], k)); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { c.fillStyle = '#fff'; c.fillRect(hash(i) * w, hash(i * 3) * h * 0.35, 3, 3); } c.fillStyle = '#232838'; c.fillRect(40, 380, 210, 180); c.beginPath(); c.moveTo(10, 385); c.lineTo(145, 270); c.lineTo(280, 385); c.fill(); c.fillStyle = '#ffd070'; c.fillRect(80, 430, 50, 50); }) })); dusk.position.set(DX, 1.07, -3.325); liveG.add(dusk);
const leaf = new THREE.Group(); leaf.position.set(DX - 0.47, 0, -3.29); liveG.add(leaf); add(rbox(0.94, 2.08, 0.07, 0.02), mat(0x2f8f8a, 0.45), 0.47, 1.05, 0, leaf); for (const y of [0.6, 1.5]) add(rbox(0.64, y > 1 ? 0.78 : 0.6, 0.03, 0.02), mat(0x257570, 0.5), 0.47, y, 0.035, leaf); add(new THREE.SphereGeometry(0.04, 14, 10), mat(0xe8c26a, 0.2, 0.7), 0.84, 1.02, 0.08, leaf);
const flames = Array.from({ length: 7 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), new THREE.MeshBasicMaterial({ color: i % 2 ? new THREE.Color(1.25, 0.36, 0.05) : new THREE.Color(1.5, 0.72, 0.1) })); liveG.add(m); return m; });
// the bed by the fire, and the good bowl
const catBed = new THREE.Group(); liveG.add(catBed); { const m = add(new THREE.TorusGeometry(0.34, 0.1, 18, 48), mat(0xe8603a, 0.95), 0, 0.1, 0, catBed); m.rotation.x = Math.PI / 2; m.scale.z = 1.1; add(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 40), mat(0xfff0d8, 0.98), 0, 0.06, 0, catBed); }
const nice = new THREE.Group(); liveG.add(nice); bowlM(nice, 0, 0, 0, 0xe8503a, 'TRIPOD', 0.19); heap(nice, 0, 0.09, 0, 0.145, 120);

// ---------- 3. the police line-up (what he threatened) ----------
const lineG = indoor('lineup', { rep: 1, wall: (c, w, h) => { c.fillStyle = '#b8c0c8'; c.fillRect(0, 0, w, h); for (let i = 0; i < 14; i++) { const y = 20 + i * 54; c.fillStyle = i % 2 ? '#6a7480' : '#2f3640'; c.fillRect(0, y, w, i % 2 ? 4 : 9); } grain(c, w, h, 2000, '20,30,40', 0.1); }, floor: planks([110, 112, 118], '#4a4c52'), hemi: [0xe4ecff, 0x707884, 0.6], sun: [0xffffff, 0.35, [1, 4, 5]], key: 0xf4f6ff, kI: 1.0, ceil: 0x8a929c });
for (let i = 0; i < 5; i++) for (const s of [-1, 1]) sign(lineG, 0.2, 0.12, 200, (c, w, h) => txt(c, `${3 + i}'0"`, w / 2, h / 2, 86, '#20262e'), s * 0.56, 0.5 + i * 0.4, -3.38);
const board = new THREE.Group(); lineG.add(board); add(rbox(0.86, 0.34, 0.03, 0.01), mat(0x20242c, 0.6), 0, 0, 0, board); sign(board, 0.82, 0.3, 1024, (c, w, h) => { c.fillStyle = '#20242c'; c.fillRect(0, 0, w, h); txt(c, 'CAT THIEF', w / 2, 135, 158, '#fff'); txt(c, 'No. 000003 (legs)', w / 2, 290, 78, '#ffd21f', 800); }, 0, 0, 0.018);

// ---------- 4. the flip chart: calendar and "why I took it" ----------
const ezCv = Object.assign(document.createElement('canvas'), { width: 1000, height: 1300 }), ez = ezCv.getContext('2d'), ezTex = new THREE.CanvasTexture(ezCv); ezTex.colorSpace = THREE.SRGBColorSpace; ezTex.anisotropy = 8; let ezK = '';
const easel = new THREE.Group(); scene.add(easel); easel.visible = false;
add(rbox(0.86, 1.1, 0.03, 0.01), mat(0x8a5230, 0.5), 0, 0, -0.02, easel); add(new THREE.PlaneGeometry(0.8, 1.04), mat(0xffffff, 0.8, 0, { map: ezTex }), 0, 0, 0.001, easel).castShadow = false; for (const s of [-1, 1]) { const l = add(rbox(0.05, 1.9, 0.04, 0.01), mat(0x9a6a3e, 0.6), s * 0.3, -0.3, -0.07, easel); l.rotation.z = -s * 0.06; }
const paw = (c, x, y, k, col) => { c.save(); c.translate(x, y); c.scale(k, k); c.fillStyle = col; c.beginPath(); c.ellipse(0, 22, 40, 32, 0, 0, 7); c.fill(); for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(-48 + i * 32, i % 3 ? -36 : -14, 15, 19, 0, 0, 7); c.fill(); } c.restore(); };
function drawCal(k) { const q = Math.round(k * 100), id = 'c' + q; if (id === ezK) return; ezK = id; const c = ez, n = k * 28; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 1000, 1300); c.fillStyle = '#e8503a'; c.fillRect(0, 0, 1000, 280); txt(c, 'CAT VISITS', 500, 150, 138, '#fff'); for (let i = 0; i < 28; i++) { const x = 60 + (i % 7) * 126, y = 330 + Math.floor(i / 7) * 232; rr(c, x, y, 116, 216, 14, '#f0e4cc'); txt(c, String(i + 1), x + 30, y + 34, 38, '#9a8a70', 800); if (n > i) paw(c, x + 58, y + 122, 0.85 * backOut(clamp(n - i)), '#c75f16'); } ezTex.needsUpdate = true; }
function drawWhy(a) { const id = 'w' + a.map((v) => Math.round(v * 30)).join(); if (id === ezK) return; ezK = id; const c = ez; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 1000, 1300); txt(c, 'WHY I TOOK HIM', 500, 130, 104, '#2f7a74'); [['HUNGRY', '#e8503a'], ['ALONE', '#3a8fd0'], ['3 LEGS!!', '#f0a020']].forEach(([s, col], i) => { const z = backOut(a[i]); if (a[i] <= 0) return; c.save(); c.translate(500, 390 + i * 320); c.scale(z, z); rr(c, -420, -125, 840, 250, 44, col); c.lineWidth = 11; c.strokeStyle = '#2a1c14'; c.stroke(); txt(c, s, 0, 8, 150, '#fff'); c.restore(); }); ezTex.needsUpdate = true; }

// ---------- props that act ----------
// the phone: the neighbourhood group chat
const phCv = Object.assign(document.createElement('canvas'), { width: 540, height: 1080 }), ph = phCv.getContext('2d'), phTex = new THREE.CanvasTexture(phCv); phTex.colorSpace = THREE.SRGBColorSpace; phTex.anisotropy = 8;
const phone = new THREE.Group(); scene.add(phone); phone.visible = false; add(rbox(0.158, 0.31, 0.014, 0.007), mat(0x1c1d24, 0.3, 0.5), 0, 0, 0, phone); add(new THREE.PlaneGeometry(0.146, 0.292), new THREE.MeshBasicMaterial({ map: phTex, color: new THREE.Color(0.86, 0.86, 0.88) }), 0, 0, 0.0075, phone, false);
let phKey = ''; const MSG = [['GARY', 'HE STOLE', 'MY CAT!!!', '#ffd8d2', '#c01824'], ['LINDA', 'the one with', '3 legs??', '#fff', '#8a4ab0'], ['TOM', 'you had', 'a cat?', '#fff', '#2a6ab0'], ['LINDA', 'omg. finally', 'someone did', '#d8f4d8', '#8a4ab0']];
function drawChat(a) { const k = a.map((v) => Math.round(v * 24)).join(); if (k === phKey) return; phKey = k; const c = ph; c.fillStyle = '#e8e0d2'; c.fillRect(0, 0, 540, 1080); rr(c, 0, 0, 540, 176, 0, '#2f7a74'); txt(c, 'NEIGHBOURS', 270, 84, 66, '#fff'); txt(c, '214 members, all awake', 270, 142, 32, '#c8f0ea', 800);
  MSG.forEach(([n, s1, s2, bg, col], i) => { if (a[i] <= 0) return; const z = backOut(a[i]); c.save(); c.translate(26, 196 + i * 214); c.scale(z, z); rr(c, 0, 0, 470, 198, 28, bg); txt(c, n, 26, 38, 36, col, 900, 'left'); txt(c, s1, 26, 92, 54, '#22242c', 800, 'left'); txt(c, s2, 26, 152, 60, i ? '#22242c' : '#c01824', 900, 'left'); c.restore(); }); phTex.needsUpdate = true; }
// the meter: how far should you go?
const meter = new THREE.Group(); scene.add(meter); meter.visible = false;
add(new THREE.PlaneGeometry(1.0, 0.62), new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.05, map: canvasTex(1000, 620, (c) => { rr(c, 14, 14, 972, 592, 60, '#fffaf0'); c.lineWidth = 16; c.strokeStyle = '#1a1614'; c.stroke(); txt(c, 'HOW FAR?', 500, 86, 100, '#1a1614'); [['#3ac05a', 0, 0.34], ['#ffd21f', 0.34, 0.66], ['#e8303a', 0.66, 1]].forEach(([k, a, b]) => { c.beginPath(); c.arc(500, 530, 290, Math.PI * (1 + a), Math.PI * (1 + b)); c.lineWidth = 120; c.strokeStyle = k; c.stroke(); }); txt(c, 'FEED IT', 210, 568, 58, '#1f7a38'); txt(c, 'STEAL IT', 800, 568, 58, '#c01824'); }) }), 0, 0, 0, meter, false);
const needle = new THREE.Group(); needle.position.set(0, -0.2, 0.012); meter.add(needle); { const s = new THREE.Shape(); s.moveTo(-0.02, 0); s.lineTo(0, 0.31); s.lineTo(0.02, 0); add(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0x141110 }), 0, 0, 0, needle, false); add(new THREE.CircleGeometry(0.036, 24), new THREE.MeshBasicMaterial({ color: 0x141110 }), 0, 0, 0.002, needle, false); }
// flat signs and numbers that pop up: a shot lists them as tags
const card = (s, bg, fg, w = 720, h = 220, sz = 118) => ({ a: w / h, t: canvasTex(w, h, (c) => { rr(c, 8, 8, w - 16, h - 16, 44, bg); c.lineWidth = 14; c.strokeStyle = '#17110f'; c.stroke(); txt(c, s, w / 2, h / 2 + 6, sz, fg); }) });
const glyph = (s, col) => ({ a: 0.8, t: canvasTex(200, 250, (c) => { c.font = '900 220px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 30; c.strokeStyle = '#17110f'; c.strokeText(s, 100, 135); c.fillStyle = col; c.fillText(s, 100, 135); }) });
const TAGS = { 1: glyph('1', '#ffd21f'), 2: glyph('2', '#ffd21f'), 3: glyph('3', '#ff5a4a'), give: card('GIVE BACK', '#e8303a', '#fff', 720, 220, 104), keep: card('KEEP HIM', '#2fae5a', '#fff'), bam: card('BAM!', '#ffd21f', '#17110f', 520), prop: { a: 2.1, t: canvasTex(840, 400, (c, w, h) => { rr(c, 8, 8, w - 16, h - 16, 50, '#fff2a0'); c.lineWidth = 14; c.strokeStyle = '#17110f'; c.stroke(); txt(c, 'PROPERTY', w / 2, 130, 134, '#b8202a'); txt(c, 'OF GARY', w / 2, 278, 134, '#17110f'); }) }, thief: card('THIEF!', '#e8303a', '#fff', 560), hero: card('HERO!', '#2fae5a', '#fff', 560) };
for (const k in TAGS) { const T = TAGS[k]; T.m = add(new THREE.PlaneGeometry(T.a, 1), new THREE.MeshBasicMaterial({ map: T.t, alphaTest: 0.4, color: new THREE.Color(0.95, 0.95, 0.95) }), 0, 0, 0, scene, false); T.m.visible = false; }
const heartTex = canvasTex(128, 128, (c) => { c.beginPath(); c.moveTo(64, 112); c.bezierCurveTo(-10, 60, 14, 8, 48, 18); c.quadraticCurveTo(60, 22, 64, 36); c.quadraticCurveTo(68, 22, 80, 18); c.bezierCurveTo(114, 8, 138, 60, 64, 112); c.fillStyle = '#ff4a6a'; c.fill(); c.lineWidth = 9; c.strokeStyle = '#17110f'; c.lineJoin = 'round'; c.stroke(); });
const hearts = Array.from({ length: 9 }, () => { const m = add(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshBasicMaterial({ map: heartTex, alphaTest: 0.4 }), 0, 0, 0, scene, false); m.visible = false; return m; });
const zTex = canvasTex(128, 128, (c) => { c.font = '900 120px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 20; c.strokeStyle = '#17110f'; c.strokeText('Z', 64, 70); c.fillStyle = '#fff'; c.fillText('Z', 64, 70); });
const zeds = Array.from({ length: 4 }, () => { const m = add(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshBasicMaterial({ map: zTex, alphaTest: 0.4 }), 0, 0, 0, scene, false); m.visible = false; return m; });
const rain = Array.from({ length: 110 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.2), new THREE.MeshBasicMaterial({ color: 0xc8e4ff, transparent: true, opacity: 0.7, depthWrite: false })); m.visible = false; scene.add(m); return m; });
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
  const S = CAST[id], k = S.k ?? 1, cv = Object.assign(document.createElement('canvas'), S.cat ? { width: 640, height: 640 } : { width: CW, height: CH }), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const h = 1.55 * k;
  const m = S.ghost ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, color: new THREE.Color(0.85, 0.95, 1.15), depthWrite: false, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16, side: THREE.DoubleSide });
  if (S.duo) { m.color.setRGB(0.62, 0.47, 0.5); m.emissiveIntensity = 0.12; }      // the set lights wash the skin tones out otherwise
  if (S.cat) { m.color.setRGB(0.72, 0.62, 0.6); m.emissiveIntensity = 0.12; }
  const g = new THREE.Group(); g.visible = false; scene.add(g); const plane = S.cat ? add(new THREE.PlaneGeometry(0.86, 0.86), m, 0, 0.43 - 0.03, 0, g) : add(new THREE.PlaneGeometry(h / 2, h), m, 0, h / 2 - 0.045 * k, 0, g); plane.receiveShadow = false; plane.castShadow = !S.ghost;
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
const WORDS = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'].map((w) => [...w, 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap, on: true });
const two = (a, b, look, fov, focus, ap = 0.006) => ({ ...mv(a, b, look, fov, focus, ap), on: false });      // two people: the camera steps back until both fit
// the cat at (x, y, z): low camera, the cat in the middle of the frame and clear of the captions
const cat = (x, y, z, da, db, dx = 0.14, fov = 36, up = 0.3) => ({ a: V(x - dx * 1.6, y + 0.44, z + da), b: V(x + dx, y + 0.36, z + db), look: V(x, y + up, z), fov, focus: V(x, y + 0.3, z), ap: 0.009, on: true });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const has = (o = {}) => ({ prop: 'cat', arms: 'carry', cat: { expr: 'happy', ...o } });      // the cat in his arms
const GX = 2.35, STEP = 0.12, CZ = -3.15;      // the cat's spot on the neighbour's step
const MX = -1.75;                              // my own front step
const walkers = (at) => [P('n4', (tl) => 0.9 + tl * 1.35, { expr: 'bored', walk: true, arms: 'hold', prop: 'phone' }, -2.35), P('n1', (tl) => 3.9 - tl * 1.35, { expr: 'smug', walk: true, arms: 'down', gazeY: -1 }, -2.6)];

const SHOTS = [
  // ================= HOOK
  // "I stole my neighbour's cat,"  - tiptoeing off his lawn
  S(0, 'street', null, mv([1.98, 1.16, 0.95], [1.5, 1.14, 0.5], [1.86, 0.97, Z0], 42, [1.7, 1.0, Z0], 0.005, [1.5, 0.99, Z0]), [P('him', (tl) => 1.86 - tl * 0.28, (tl, t) => ({ expr: 'grin', gaze: t < 0.55 ? 1 : -0.7, walk: true, bob: true, sweat: true, ...has({ expr: 'big', gaze: t < 0.6 ? 0 : 1 }) }))], { stars: [1.72, 1.0, -2.0, 0.12] }),
  // "and honestly,"
  S(1.26, 'street', 'push', on(1.5, Z0, HA - 0.12, 2.35, 1.95, 0.1, 37), [P('him', 1.5, (tl, t) => ({ expr: t > 1.75 ? 'smug' : 'neutral', gaze: 0, ...has({ expr: 'happy' }) })), P('gary', 2.02, { expr: 'shock', arms: 'cheeks', gaze: -1 }, -3.1, 0.12)]),
  // "I don't think I did anything wrong."  - she has a different opinion
  S(2.24, 'live', 'pull', two([-0.2, 1.24, 0.9], [0.05, 1.2, 0.55], [0, 0.98, Z0], 43, [0, 1.1, Z0]), [P('him', -0.4, (tl, t) => ({ expr: t > 2.95 ? 'awkward' : 'neutral', gaze: t > 2.95 ? 1 : 0, ...has({ expr: t > 3.1 ? 'judge' : 'happy', gaze: 0 }) })), P('herKnit', 0.42, (tl, t) => ({ expr: t > 2.8 ? 'judge' : 'neutral', arms: 'cross', gaze: -1 }))]),
  // ================= BUILD
  // "It all started when I noticed"
  S(3.72, 'street', 'pull', mv([-0.15, 1.3, 2.0], [0.55, 1.22, 1.55], [0.0, 0.98, Z0], 44, [0.3, 1.0, Z0], 0.005, [0.72, 1.0, Z0]), [P('him', (tl) => -0.25 + 0.75 * smooth(clamp(tl / 0.9)), (tl, t) => ({ expr: t > 4.65 ? 'shock' : 'happy', gaze: t > 4.5 ? 1 : 0, walk: tl < 0.85, bob: true, arms: t > 4.65 ? 'down' : 'mug', prop: 'mug' }))]),
  // "a three-legged cat"  - one, two, three
  S(4.94, 'street', 'whip 1', cat(GX, STEP, CZ, 2.45, 2.0, 0.12, 36, 0.4), [P('cat', GX, (tl, t) => ({ expr: 'sad', dirty: true, gaze: -0.6, talk: t > 5.55 }), CZ, STEP)], { tags: [['1', GX - 0.22, 0.9, -3.05, 5.12, 0.2], ['2', GX, 0.95, -3.05, 5.27, 0.2], ['3', GX + 0.23, 0.92, -3.05, 5.42, 0.25]] }),
  // "constantly sitting outside my neighbour's house."  - day, night, day, night
  S(5.94, 'street', 'pull', mv([1.6, 1.0, 1.7], [1.45, 1.1, 2.25], [1.8, 1.16, -3.4], 50, [2.2, 0.6, -3.2], 0.004), [P('cat', GX, { expr: 'sad', dirty: true, gaze: 0 }, CZ, STEP)], { night: (t) => 0.5 - 0.5 * Math.cos((t - 5.94) * Math.PI * 2 / 0.97), cycle: 5.94 }),
  // "The poor thing looked neglected,"
  S(7.94, 'street', 'push', cat(GX, STEP, CZ, 2.1, 1.6, 0.1, 35, 0.3), [P('cat', GX, (tl, t) => ({ expr: 'sad', dirty: true, tear: true, gaze: 0, gazeY: -0.4, talk: t > 8.75 && t < 9.2 }), CZ, STEP)], { night: 0.8, rain: true }),
  // "and nobody seemed to care about it."
  S(9.36, 'street', 'pull', mv([2.2, 0.95, 1.35], [2.45, 0.88, 0.95], [2.35, 0.66, -2.6], 45, [2.35, 0.6, CZ], 0.004), [P('cat', GX, (tl, t) => ({ expr: 'sad', dirty: true, gaze: Math.sin((t - 9.36) * 3.4) }), CZ, STEP), ...walkers()], { night: 0.2 }),
  // "I started leaving food"
  S(10.94, 'street', 'whip -1', mv([-1.96, 0.72, -1.72], [-1.86, 0.62, -1.98], [-1.86, 0.3, BW.z], 42, [-1.9, 0.25, BW.z], 0.004), [], { bowls: [11.0, 12.02] }),
  // "and water outside,"
  S(11.92, 'street', 'push', mv([-1.68, 0.68, -1.76], [-1.58, 0.58, -1.94], [-1.61, 0.3, BW.z], 42, [-1.6, 0.25, BW.z], 0.004), [], { bowls: [11.0, 12.02] }),
  // "and eventually,"  - hiding, waiting
  S(12.84, 'street', 'pull', on(MX - 0.25, -3.0, HA, 2.3, 1.9, 0.12, 40), [P('him', MX - 0.3, (tl, t) => ({ expr: t > 13.4 ? 'full0' : 'squint', gaze: t > 13.4 ? 1 : Math.sin(t * 7), arms: 'cheeks' }), -3.05, 0)]),
  // "the cat began coming"
  S(13.66, 'street', 'whip 1', mv([-0.55, 0.85, 0.75], [-0.95, 0.8, 0.55], [-0.4, 0.48, -2.5], 42, [-0.6, 0.4, -2.5], 0.004, [-1.0, 0.48, -2.5]), [P('cat', (tl) => 0.1 - tl * 1.15, (tl, t) => ({ pose: 'walk', dir: -1, expr: 'big', dirty: true }), -2.5)]),
  // "to my house"
  S(14.46, 'street', 'push', mv([-1.8, 1.05, 0.55], [-1.7, 0.95, 0.1], [-1.77, 0.6, -3.0], 43, [-1.6, 0.4, -3.0], 0.004), [P('cat', -1.72, { pose: 'eat', dir: -1, expr: 'happy' }, -3.2, 0.12), P('him', -2.0, { expr: 'happy', arms: 'up', bob: true }, -3.5, 0.12)], { bowls: [0, 0] }),
  // "every single day."  - the calendar fills with paws
  S(14.98, 'live', 'push', mv([-0.1, 1.3, 0.55], [0.02, 1.24, 0.12], [0, 1.12, -1.4], 42, [0, 1.2, -1.4], 0.004), [], { easel: (t) => drawCal(seg(t, 15.05, 15.78)), ez: [0, 1.24, -1.4] }),
  // "I got attached to it,"
  S(16.0, 'street', 'pull', on(MX, -2.7, HA - 0.14, 2.6, 2.1, 0.1, 37), [P('him', MX, (tl, t) => ({ expr: 'happy', gaze: 0, bob: true, ...has({ expr: 'love', tilt: 0.14 }) }), -2.7)], { hearts: [MX, 1.05, -2.6, 16.15] }),
  // "and after a while, I decided"
  S(17.0, 'street', 'pull', mv([-0.85, 1.2, 1.2], [-1.4, 1.16, 0.7], [-0.95, 0.92, -2.6], 43, [-1.2, 1, -2.6], 0.005, [-1.6, 0.96, -2.6]), [P('him', (tl) => -0.85 - tl * 0.62, (tl, t) => ({ expr: t > 17.9 ? 'sly' : 'neutral', gaze: t < 17.8 ? Math.sin(t * 5) : -1, walk: true, ...has({ expr: 'big', gaze: -0.5 }) }), -2.65)], { night: 0.35 }),
  // "to take it inside."
  S(18.36, 'live', 'push', two([-0.2, 1.24, 0.9], [0.05, 1.18, 0.5], [0, 0.98, Z0], 43, [0, 1.1, Z0]), [P('him', (tl) => 0.75 - 0.33 * smooth(clamp(tl / 0.45)), (tl, t) => ({ expr: 'grin', gaze: -1, walk: tl < 0.45, ...has({ expr: 'big', gaze: -0.6 }) })), P('herKnit', -0.42, (tl, t) => ({ expr: t > 18.85 ? 'happy' : 'shock', arms: t > 18.85 ? 'up' : 'cheeks', gaze: 1, bob: t > 18.85 }))], { fit: [-0.42, 0.42], stars: [0.42, 0.95, -1.88, 18.85] }),
  // "For the first time,"
  S(19.42, 'live', 'push', cat(0.1, 0, -1.9, 2.1, 1.6, 0.14, 38, 0.36), [P('cat2', 0.1, (tl, t) => ({ expr: 'big', collar: true, gaze: Math.sin((t - 19.4) * 4) * 0.8, gazeY: -0.7, tilt: 0.1 * Math.sin(t * 4) }), -1.9)], { stars: [0.1, 0.55, -1.85, 19.6] }),
  // "it had a warm place to sleep,"
  S(20.46, 'live', 'pull', mv([0.42, 0.72, 0.15], [0.2, 0.62, -0.35], [0.2, 0.42, -2.3], 40, [0.2, 0.3, -2.2], 0.006), [P('cat2', 0.2, { pose: 'sleep', collar: true }, -2.2, 0.1)], { bed: [0.2, -2.25], zz: [0.08, 0.62, -2.05, 20.65], night: 0.25 }),
  // "regular food,"
  S(22.0, 'live', 'push', mv([0.2, 0.74, 0.35], [0.06, 0.62, 0.0], [0.0, 0.2, -1.9], 42, [0.1, 0.35, -1.85], 0.005), [P('cat2', -0.12, { pose: 'eat', dir: 1, expr: 'happy', collar: true }, -1.95)], { nice: [0.2, 0, -1.86] }),
  // "and someone who actually paid attention to it."
  S(22.8, 'live', 'pull', two([0.2, 1.24, 0.95], [-0.05, 1.18, 0.45], [0, 0.98, Z0], 43, [0, 1.1, Z0]), [P('him', -0.4, (tl, t) => ({ expr: 'happy', gaze: 0.4, bob: true, ...has({ expr: 'love', gaze: 0.5 }) })), P('herKnit', 0.4, (tl, t) => ({ expr: 'laugh', arms: t < 23.7 ? 'cheeks' : 'give', gaze: -1, bob: true }))], { hearts: [-0.35, 1.1, -1.85, 23.0] }),
  // "But a few days later,"
  S(24.68, 'live', 'pull', two([-0.25, 1.3, 1.3], [0.0, 1.22, 0.95], [0, 0.98, Z0], 44, [0, 1.1, Z0]), [P('him', -0.4, (tl, t) => ({ expr: t > 25.3 ? 'full0' : 'neutral', gaze: t > 25.3 ? 1 : 0, ...has({ expr: t > 25.35 ? 'shock' : 'happy', gaze: 1 }) })), P('herKnit', 0.4, (tl, t) => ({ expr: t > 25.35 ? 'full0' : 'smug', arms: 'mug', prop: 'mug', gaze: t > 25.35 ? 1 : 0 }))], { night: 0.62, bolt: 25.22 }),
  // "my neighbour knocked on my door."
  S(25.68, 'live', 'whip 1', mv([1.9, 1.36, 0.35], [2.1, 1.28, -0.45], [DX, 1.16, -3.3], 46, [DX, 1.1, -3.2], 0.004), [], { night: 0.62, knock: [25.98, 26.2, 26.42, 26.64], tags: [['bam', 1.88, 1.62, -3.0, 26.0, 0.2], ['bam', 2.42, 1.42, -3.0, 26.24, 0.23]] }),
  // "He was furious."  - punch in
  S(27.1, 'live', 'zoom', on(DX, -3.0, HA + 0.02, 2.0, 1.66, 0.03, 36, 0), [P('gary', DX, (tl, t) => ({ expr: 'angry', talk: true, red: 0.35 + 0.65 * smooth(seg(t, 27.15, 27.7)), arms: 'up', gaze: 0 }), -3.0)], { night: 0.45, open: true, shakeS: 0.8, steam: [DX, 1.42, -2.98] }),
  // "He told me the cat belonged to him,"
  S(28.2, 'live', 'pull', two([1.35, 1.26, 0.6], [1.6, 1.2, 0.2], [1.6, 0.98, -2.5], 44, [1.6, 1.1, -2.5]), [P('him', 1.18, (tl, t) => ({ expr: t > 29.0 ? 'shock' : 'awkward', gaze: 1, ...has({ expr: 'judge', gaze: 1 }) }), -2.45), P('gary', 1.98, (tl, t) => ({ expr: 'angry', talk: true, red: 0.7, arms: t > 29.0 ? 'cheeks' : 'hips', gaze: -1 }), -2.5)], { night: 0.45, open: true }),
  // "and demanded that"
  S(29.84, 'live', 'push', on(1.98, -2.5, HA, 2.05, 1.6, 0.06, 36), [P('gary', 1.98, (tl, t) => ({ expr: 'angry', talk: true, red: 0.85, arms: t > 30.3 ? 'give' : 'point', gaze: -0.8 }), -2.5)], { night: 0.45, open: true, shakeS: 0.4 }),
  // "I give it back immediately."  - no chance
  S(30.62, 'live', 'whip -1', on(1.18, -2.45, HA - 0.14, 2.4, 1.85, 0.08, 37), [P('him', 1.18, (tl, t) => ({ expr: t > 31.1 ? 'squint' : 'shock', gaze: 0.8, ...has({ expr: 'shock', gaze: 1, tilt: 0.05 * Math.sin(t * 40) }) }), -2.45)], { night: 0.45, open: true }),
  // ================= EXPLANATION
  // "I tried explaining why I had taken it,"  - with a presentation
  S(31.82, 'live', 'pull', mv([-0.1, 1.38, 1.6], [0.1, 1.3, 1.3], [0.04, 1.08, -1.9], 46, [0, 1.15, -1.8], 0.004), [P('him', -0.44, (tl, t) => ({ expr: 'happy', talk: true, arms: 'point', gaze: 0.8, bob: true }), -1.9)], { night: 0.45, open: true, easel: (t) => drawWhy([seg(t, 31.95, 32.2), seg(t, 32.45, 32.7), seg(t, 32.9, 33.15)]), ez: [0.4, 1.2, -1.95] }),
  // "but he wasn't interested."
  S(33.42, 'live', 'whip 1', on(1.98, -2.5, HA, 2.2, 1.75, 0.08, 36), [P('gary', 1.98, (tl, t) => ({ expr: t > 33.95 ? 'bored' : 'angry', red: 0.25, arms: t > 33.8 ? 'ears' : 'down', gaze: 0 }), -2.5)], { night: 0.45, open: true }),
  // "He accused me of stealing"
  S(34.6, 'live', 'push', on(1.98, -2.5, HA + 0.02, 1.75, 1.4, -0.05, 37), [P('gary', 1.98, (tl, t) => ({ expr: 'angry', talk: true, red: 1, arms: 'raise', gaze: -0.6 }), -2.5)], { night: 0.45, open: true, shakeS: 0.8, steam: [1.98, 1.42, -2.48] }),
  // "his property"  - the property
  S(35.42, 'live', 'pull', cat(0.1, 0, -1.9, 2.0, 1.6, 0.14, 38, 0.42), [P('cat2', 0.1, (tl, t) => ({ expr: t > 35.75 ? 'judge' : 'shock', gaze: 0 }), -1.9)], { night: 0.4, tags: [['prop', 0.1, 0.82, -1.8, 35.66, 0.24]] }),
  // "and threatened to report me."  - the line-up
  S(36.32, 'lineup', 'pull', mv([-0.14, 1.3, 1.0], [0.06, 1.22, 0.45], [0, 0.84, -2.5], 41, [0, 1.1, -2.5]), [P('him', 0, (tl, t) => ({ expr: t > 36.8 ? 'grin' : 'full0', gaze: 0, ...has({ expr: t > 36.8 ? 'happy' : 'shock' }) }), -2.5)], { board: [0, 0.5, -2.36], flashAt: 36.82 }),
  // "Now the entire neighbourhood knows"
  S(37.56, 'street', 'pull', mv([0.02, 1.16, 0.12], [0.06, 1.14, -0.02], [0.06, 1.035, -0.78], 34, [0.06, 1.08, -0.78], 0.004), [], { phone: [0.06, 1.08, -0.78], chat: [37.68, 38.05, 38.4, 38.72] }),
  // "about the situation,"
  S(38.98, 'street', 'pull', two([-0.1, 1.34, 1.6], [0.1, 1.26, 1.2], [0, 1.0, -2.0], 46, [0, 1.1, -2.0]), [P('n1', -0.72, { expr: 'shock', arms: 'cover', gaze: 1 }, -2.0), P('n2', 0, (tl, t) => ({ expr: 'confused', talk: true, arms: 'shrug', gaze: Math.sin(t * 6) }), -2.05), P('n3', 0.72, { expr: 'shock', arms: 'cheeks', gaze: -1 }, -2.0), P('n6', -0.36, { expr: 'laugh', arms: 'hold', prop: 'phone' }, -2.75), P('n5', 0.36, { expr: 'sly', arms: 'cover', gaze: -1 }, -2.75)]),
  // "and some people think"
  S(39.88, 'street', 'push', two([-0.12, 1.26, 0.6], [0.06, 1.2, 0.25], [0, 1.02, -2.0], 44, [0, 1.1, -2.0]), [P('n4', -0.38, { expr: 'angry', talk: true, arms: 'cross', gaze: 1 }, -2.0), P('n1', 0.38, { expr: 'angry', talk: true, arms: 'point', gaze: 0 }, -2.0)], { tags: [['thief', 0, 1.68, -2.0, 40.05, 0.3]] }),
  // "I crossed a line."  - this line
  S(40.68, 'street', 'pull', mv([0.25, 1.15, 1.9], [0.12, 1.08, 1.55], [0.0, 0.86, -1.9], 46, [0, 0.9, -1.8], 0.004), [P('him', (tl) => -0.5 + 0.86 * smooth(clamp((tl - 0.05) / 0.62)), (tl, t) => ({ expr: t > 41.25 ? 'awkward' : 'neutral', gaze: t > 41.25 ? 0 : 1, gazeY: 0.6, walk: tl < 0.66, ...has({ expr: t > 41.25 ? 'shock' : 'happy' }) }), -1.75)], { line: true }),
  // "Others say I did"
  S(41.72, 'street', 'whip 1', two([-0.12, 1.28, 0.75], [0.08, 1.22, 0.4], [0, 1.02, -2.0], 44, [0, 1.1, -2.0]), [P('n5', -0.38, { expr: 'laugh', arms: 'up', bob: true }, -2.0), P('n2', 0.38, { expr: 'laugh', arms: 'up', bob: true }, -2.0), P('n3', 0, { expr: 'laugh', arms: 'clap', bob: true }, -2.42)], { tags: [['hero', 0, 1.68, -2.0, 41.85, 0.3]], conf: 41.8 }),
  // "what was best for the animal."
  S(42.5, 'live', 'push', cat(0.1, 0, -1.9, 2.05, 1.5, 0.14, 38, 0.4), [P('cat2', 0.1, (tl, t) => ({ expr: 'happy', collar: true, crown: t > 42.72, tilt: 0.08 * Math.sin(t * 5) }), -1.9)], { stars: [0.1, 0.72, -1.85, 42.72] }),
  // "But here's the question:"
  S(43.52, 'live', 'pull', on(0, Z0, HA, 2.4, 1.75, 0.1, 37), [P('him', 0, (tl, t) => ({ expr: 'neutral', talk: t < 44.3, arms: t > 43.9 ? 'idea' : 'down', gaze: 0 }))]),
  // ================= PAYOFF
  // "if you believe an animal"
  S(44.64, 'street', 'pull', mv([2.05, 0.95, 0.6], [2.25, 0.8, -0.2], [2.3, 0.62, CZ], 42, [GX, 0.5, CZ], 0.005), [P('cat', GX, { expr: 'sad', dirty: true, gaze: 0 }, CZ, STEP)], { night: 0.85, rain: true }),
  // "is being neglected,"
  S(45.74, 'street', 'push', cat(GX, STEP, CZ, 1.8, 1.35, 0.06, 35, 0.3), [P('cat', GX, (tl, t) => ({ expr: 'sad', dirty: true, tear: true, gazeY: -0.5 }), CZ, STEP)], { night: 0.85, rain: true }),
  // "how far should you go to protect it?"
  S(46.6, 'street', 'pull', mv([-0.14, 1.36, 1.15], [0.06, 1.3, 0.75], [0, 1.2, Z0], 47, [0, 1.1, Z0]), [P('him', 0, (tl, t) => ({ expr: t > 47.5 ? 'sly' : 'confused', gaze: 0, gazeY: -1, ...has({ expr: t > 47.5 ? 'happy' : 'neutral', gazeY: -1 }) }))], { meter: 46.7 }),
  // "Would you have given the cat back?"  - your call
  S(48.34, 'street', 'push', two([-0.16, 1.3, 1.2], [0.0, 1.24, 0.8], [0, 1.06, -2.0], 46, [0, 1.1, -2.0]), [P('him', -0.42, (tl, t) => ({ expr: 'sad', gaze: 0, ...has({ expr: 'big', gaze: 0 }) }), -2.0), P('gary', 0.45, { expr: 'angry', red: 0.4, arms: 'give', gaze: -1 }, -2.0)], { tags: [['keep', -0.43, 1.74, -2.0, 48.5, 0.19, 1], ['give', 0.45, 1.74, -2.0, 48.72, 0.19, -1]] }),
];
export const total = 50.0;
for (const s of SHOTS) { if (s.cam.on) continue; let xs = s.fit; if (!xs) { const f = s.cast.filter((c) => typeof c[1] === 'number'), zf = Math.max(...f.map((c) => c[2])); xs = f.filter((c) => zf - c[2] < 0.12).map((c) => c[1]); }
  const zf = Math.max(...s.cast.map((c) => c[2])), x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.76) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, ad = D - near; if (ad > 0) { s.cam.a.z += ad; s.cam.b.z += ad; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; });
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
const nightAt = (s, t) => (typeof s.night === 'function' ? s.night(t) : s.night ?? 0);      // 0 day, 1 night


// ---------- props for the shot ----------
const cDay = new THREE.Color(), cNight = new THREE.Color();
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  const N = nightAt(s, t);
  // the sky turns over the neighbour's house
  moon.visible = sunD.visible = s.cycle !== undefined; if (s.cycle !== undefined) { const a = (t - s.cycle) * Math.PI * 2 / 0.97; for (const [m, q] of [[sunD, a + Math.PI / 2], [moon, a - Math.PI / 2]]) { m.position.set(0.75 - 0.95 * Math.cos(q), 1.5 + 2.2 * Math.sin(q), -5.0); m.scale.setScalar(Math.max(0.001, smooth(clamp((m.position.y - 0.6) / 0.8)))); } }
  crossed.visible = !!s.line;
  // bowls: food first, then water
  bowls.visible = !!s.bowls; const kf = s.bowls ? seg(t, s.bowls[0] + 0.1, s.bowls[0] + 0.95) : 0, kw = s.bowls ? (s.bowls[1] ? seg(t, s.bowls[1] + 0.1, s.bowls[1] + 0.8) : 1) : 0;
  const pf = !!s.bowls && s.bowls[0] > 0 && kf < 1, pw = !!s.bowls && s.bowls[1] > 0 && t > s.bowls[1] && kw < 1; kib.position.y = BW.y + 0.012 + 0.05 * (s.bowls && s.bowls[1] === 0 ? 1 : kf); kib.scale.setScalar(s.bowls && s.bowls[1] === 0 ? 1 : 0.35 + 0.65 * kf); kib.position.x = BW.f * (1 - kib.scale.x); kib.position.z = BW.z * (1 - kib.scale.x); kib.visible = kf > 0.02;
  wat.position.y = BW.y + 0.045 + 0.05 * kw; wat.visible = kw > 0.02;
  fall.forEach((m, i) => { const q = ((t * 2.6 + i / 40) % 1); m.visible = pf && t > s.bowls[0] + 0.04; m.position.set(BW.f + 0.05 * (hash(i) - 0.5) + 0.05 * (1 - q), 0.62 - 0.46 * q * q, BW.z + 0.05 * (hash(i * 3) - 0.5)); m.rotation.set(t * 9 + i, i, 0); });
  bagG.visible = !!s.bowls && s.bowls[0] > 0; if (bagG.visible) { const u = smooth(seg(t, s.bowls[0] + 0.85, s.bowls[0] + 1.15)); bagG.position.set(BW.f + 0.1 - 0.2 * u, 0.66 + 0.7 * u + 0.012 * Math.sin(t * 38) * (1 - u), BW.z - 0.02); bagG.rotation.set(0, 0, Math.PI - 0.35); bagG.position.y += 0.02; }
  jug.visible = !!s.bowls && s.bowls[1] > 0; if (jug.visible) { const a = 1.75 * smooth(seg(t, s.bowls[1] - 0.12, s.bowls[1] + 0.12)) - 1.2 * smooth(seg(t, s.bowls[1] + 0.78, s.bowls[1] + 1.0)); jug.position.set(BW.w + 0.3, 0.56 + 0.3 * smooth(seg(t, s.bowls[1] + 0.8, s.bowls[1] + 1.1)), BW.z); jug.rotation.z = a; }
  pourM.visible = pw; if (pw) { pourM.scale.y = 0.34; pourM.position.set(BW.w + 0.004 * Math.sin(t * 50), 0.37, BW.z); }
  // the living room
  leaf.rotation.y = s.open ? 1.75 : 0; if (s.knock) { let e = 0; for (const k of s.knock) e += spring(t, k, 11, 14); leaf.position.z = -3.29 + 0.03 * e; leaf.rotation.y = -0.02 * Math.abs(e); } else leaf.position.z = -3.29;
  win3.material.color.setScalar(lerp(1, 0.16, clamp(N * 1.4))); if (N > 0.3) win3.material.color.b *= 1.6;
  flames.forEach((m, i) => { const q = 0.75 + 0.35 * Math.sin(t * (9 + i) + i * 2); m.position.set(0.2 + (i - 3) * 0.085, 0.24 + 0.07 * q + (i % 2) * 0.03, -3.16); m.scale.set(0.6, 1.1 + 1.2 * q - 0.13 * Math.abs(i - 3), 0.5); });
  disL[0].intensity = s.set === 'live' ? (1.5 + 0.35 * Math.sin(t * 11) + 0.25 * Math.sin(t * 17 + 1)) * (0.7 + 0.8 * N) : 0; disL[0].color.set(0xff8a3a); disL[0].position.set(0.2, 0.5, -2.75); disL[1].intensity = s.set === 'street' && N > 0 ? 3.0 * N : 0; disL[1].color.set(0xffc070); disL[1].position.set(1.2, 1.7, -3.4);
  catBed.visible = !!s.bed; if (s.bed) catBed.position.set(s.bed[0], 0.02, s.bed[1]); nice.visible = !!s.nice; if (s.nice) nice.position.set(...s.nice);
  board.visible = !!s.board; if (s.board) { board.position.set(...s.board); board.rotation.z = 0.025 * Math.sin(t * 3); }
  easel.visible = !!s.easel; if (s.easel) { s.easel(t); easel.position.set(...s.ez); }
  phone.visible = !!s.phone; if (s.phone) { let e = 0; for (const k of s.chat) e += spring(t, k, 14, 13); phone.position.set(s.phone[0] + 0.0025 * e, s.phone[1] + 0.003 * Math.sin(t * 2.1), s.phone[2]); phone.rotation.set(-0.04, 0.05 * Math.sin(t * 1.4), -0.02 + 0.012 * e); drawChat(s.chat.map((k) => seg(t, k, k + 0.22))); }
  meter.visible = s.meter !== undefined; if (meter.visible) { const k = pop(t, s.meter - 0.1, 0.24); meter.scale.setScalar(Math.max(0.001, 0.88 * k)); meter.position.set(0, 1.83, Z0 + 0.06); needle.rotation.z = 1.2 - 1.2 * smooth(seg(t, 47.0, 47.25)) - 1.15 * smooth(seg(t, 47.5, 47.85)) + 0.07 * Math.sin(t * 23); }
  for (const k in TAGS) TAGS[k].m.visible = false; for (const [id, x, y, z, a, h, side] of s.tags ?? []) { const m = TAGS[id].m; if (t < a) continue; m.visible = true; const q = pop(t, a, 0.24) * (side ? 1 + 0.07 * Math.sin((t - a) * 9 + (side > 0 ? 0 : Math.PI)) : 1); m.scale.setScalar(Math.max(0.001, h * q)); m.position.set(x, y + 0.012 * Math.sin(t * 4 + x), z); m.rotation.z = (id === 'prop' ? -0.07 : side ? -0.03 * side : 0.05) + 0.02 * Math.sin(t * 5); }
  hearts.forEach((m, i) => { const h = s.hearts, q = h ? (t - h[3] - i * 0.13) : -1; m.visible = q > 0 && q < 1; if (!m.visible) return; const sd = i % 2 ? 1 : -1; m.position.set(h[0] + sd * (0.27 + 0.06 * hash(i * 3) + 0.05 * Math.sin(q * 7 + i)), h[1] - 0.12 + 0.6 * q, h[2] + 0.02 * (i % 3)); m.scale.setScalar(Math.max(0.01, backOut(clamp(q / 0.25)) * (1 - smooth(seg(q, 0.7, 1))) * (0.7 + 0.6 * hash(i)))); m.rotation.z = 0.25 * Math.sin(q * 6 + i); });
  zeds.forEach((m, i) => { const z = s.zz, q = z ? (t - z[3] - i * 0.3) : -1; m.visible = q > 0 && q < 1.2; if (!m.visible) return; m.position.set(z[0] - 0.12 * q + 0.03 * Math.sin(q * 6), z[1] + 0.42 * q, z[2]); m.scale.setScalar(Math.max(0.01, (0.4 + 0.7 * q) * (1 - smooth(seg(q, 0.95, 1.2))))); m.rotation.z = 0.2 * Math.sin(q * 5); });
  rain.forEach((m, i) => { m.visible = !!s.rain; if (!s.rain) return; const q = (t * (2.6 + hash(i)) + hash(i * 3)) % 1; m.position.set(GX - 1.1 + 2.2 * hash(i * 7) - 0.12 * q, 2.3 - 2.3 * q, -3.5 + 2.4 * hash(i * 11)); m.rotation.z = -0.06; });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.steam) { const k = (t * 1.3 + i / 12) % 1, sd = i % 2 ? 1 : -1; m.visible = true; m.position.set(s.steam[0] + sd * (0.24 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.6 * k); m.material.opacity = 0.8 * (1 - k); }
    if (s.knock) { const n = Math.floor(i / 3), q = (t - (s.knock[n] ?? 99)) / 0.4; if (q > 0 && q < 1) { m.visible = true; m.position.set(DX - 0.1 + (i % 3 - 1) * (0.1 + 0.35 * q), 1.3 + 0.1 * (i % 3) * q, -3.15); m.scale.setScalar(0.25 + 0.5 * q); m.material.opacity = 0.7 * (1 - q); } } });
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
  const E = SETS[s.set], N = nightAt(s, t), inn = s.set === 'live', dim = 1 - (inn ? 0.42 : 0.52) * N, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.copy(cDay.set(E.hemi[0]).lerp(cNight.set(inn ? 0xc8b0c8 : 0x8a98ff), N)); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim;
  scene.background.lerp(cNight.set(0x1a2048), N);
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * (1 - 0.85 * N); sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (1 - (inn ? 0.22 : 0.55) * N);
  SETS.street.g.children[0].material.color.setRGB(lerp(0.85, 0.12, N), lerp(0.85, 0.15, N), lerp(0.85, 0.32, N));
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
  if (s.knock) { let e = 0; for (const q of s.knock) e += 0.012 * spring(t, q, 9, 12); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set(['stole', 'cat', 'honestly', 'anything', 'wrong', 'noticed', 'three-legged', 'constantly', 'house', 'poor', 'neglected', 'nobody', 'food', 'water', 'eventually', 'every', 'attached', 'inside', 'first', 'warm', 'regular', 'attention', 'few', 'knocked', 'furious', 'belonged', 'demanded', 'immediately', 'explaining', "wasn't", 'stealing', 'threatened', 'entire', 'crossed', 'others', 'best', 'question', 'believe', 'far', 'protect', 'given', 'back', 'decided', 'situation', 'some']);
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
      const k = x.w === WORDS[0] ? 1 : seg(t, x.w[1] - 0.04, x.w[1] + 0.1), ww = cg.measureText(x.txt).width;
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
  const s = shotAt(t);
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
  const fl = s.flashAt !== undefined && t >= s.flashAt ? 0.7 * Math.exp(-(t - s.flashAt) * 9) : 0, bo = s.bolt !== undefined && t >= s.bolt ? 0.35 * Math.exp(-(t - s.bolt) * 7) : 0;
  grade.material.uniforms.exposure.value = 1 + tr.flash + fl + bo; grade.material.uniforms.sepia.value = 0;   // house rule: no fade-in or fade-out
  renderer.setRenderTarget(null); grade.render(renderer);
}
window.renderAt = renderAt; window.total = total; window.__dbg = { camera, scene };
