// "$81,000 in debt" - 2D code-drawn characters in eight small 3D worlds.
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
const RED = '#ff2214', GRN = '#1fd043', YEL = '#ffc400', WHT = '#ffffff';
num3d('n100', [['OVER', 100, WHT], ['$100,000', 214, GRN], ['A YEAR', 120, WHT]], 1.12);
num3d('n81', [['$81,000', 250, RED]], 1.5);
num3d('n81d', [['$81,000', 238, RED], ['IN DEBT', 170, WHT]], 1.45);
num3d('n9283', [['$9,283', 280, GRN], ['TAKE-HOME A MONTH', 88, WHT]], 1.15);
num3d('n2000', [['MINIMUM PAYMENTS', 96, WHT], ['ALMOST $2,000', 132, RED], ['A MONTH', 100, WHT]], 1.16);
num3d('n1200', [['AROUND', 90, WHT], ['$1,200', 260, YEL], ['A MONTH ON FOOD', 100, WHT]], 1.05);
num3d('n1000', [['MORE THAN', 100, WHT], ['$1,000', 270, YEL], ['AT RESTAURANTS', 104, WHT]], 1.05);
num3d('n23', [['AROUND', 96, WHT], ['23 MONTHS', 186, GRN]], 1.2);
num3d('nfree', [['DEBT-FREE', 180, GRN]], 1.3);

// paper: bills, letters, credit cards
const billDraw = (k) => (c, w, h) => { c.fillStyle = ['#fffdf6', '#fff6e0', '#f4f8ff'][k]; c.fillRect(0, 0, w, h); c.fillStyle = ['#d8202a', '#e8862a', '#2f6fb8'][k]; c.fillRect(0, 0, w, h * 0.17); txt(c, ['PAST DUE', 'STATEMENT', 'LOAN'][k], w / 2, h * 0.09, w * 0.13, '#fff'); for (let i = 0; i < 7; i++) { c.fillStyle = '#b8b0a4'; c.fillRect(w * 0.1, h * (0.25 + i * 0.075), w * (0.4 + 0.3 * hash(i + k * 9)), h * 0.022); c.fillStyle = '#8a8278'; c.fillRect(w * 0.78, h * (0.25 + i * 0.075), w * 0.13, h * 0.022); } if (k === 0) { c.save(); c.translate(w * 0.56, h * 0.83); c.rotate(-0.2); c.strokeStyle = '#d8202a'; c.lineWidth = w * 0.025; c.strokeRect(-w * 0.32, -h * 0.07, w * 0.64, h * 0.14); txt(c, 'PAY NOW', 0, 3, w * 0.125, '#d8202a'); c.restore(); } };
const billT = [0, 1, 2].map((k) => canvasTex(256, 340, billDraw(k))), billM = billT.map((t) => mat(0xffffff, 0.85, 0, { map: t, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.1 }));
const cardT = [['#2a4fb8', '#5a8af0'], ['#b8283e', '#f0705a'], ['#1f2028', '#5a5c6a'], ['#c89a2e', '#ffdf7a']].map(([a, b]) => canvasTex(400, 252, (c, w, h) => { const q = c.createLinearGradient(0, 0, w, h); q.addColorStop(0, b); q.addColorStop(1, a); rr(c, 0, 0, w, h, 26, q); rr(c, 32, 84, 62, 48, 9, '#f0d27a'); txt(c, 'CREDIT', w - 34, 44, 40, '#fff', 900, 'right'); txt(c, '\u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022', 32, 176, 44, '#fff', 900, 'left'); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(32, 212, 150, 14); }));
const cardM = cardT.map((t) => mat(0xffffff, 0.35, 0.05, { map: t, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.15 }));
const cashT = canvasTex(400, 180, (c, w, h) => { c.fillStyle = '#6fbf72'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2f7a42'; c.lineWidth = 12; c.strokeRect(14, 14, w - 28, h - 28); c.fillStyle = '#d4f0c8'; c.beginPath(); c.ellipse(w / 2, h / 2, 62, 56, 0, 0, 7); c.fill(); txt(c, '$', w / 2, h / 2 + 4, 92, '#2f7a42'); }), cashM = mat(0xffffff, 0.8, 0, { map: cashT, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: cashT, emissiveIntensity: 0.12 });
const flat = (g, w, h, m, x, y, z, rz = 0) => { const p = add(new THREE.PlaneGeometry(w, h), m, x, y, z, g); p.rotation.set(-Math.PI / 2, 0, rz); return p; };
function bundle(g, x, y, z, ry = 0, s = 1) { const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = ry; b.scale.setScalar(s); g.add(b); add(new THREE.BoxGeometry(0.2, 0.05, 0.09), [cashSide, cashSide, cashM, cashSide, cashSide, cashSide], 0, 0.025, 0, b); add(new THREE.BoxGeometry(0.045, 0.052, 0.092), bandM, 0, 0.0255, 0, b); return b; }
const cashSide = mat(0xa8d8a0, 0.9), bandM = mat(0xfff6e4, 0.8);
{ const g = dyn('cash'); let i = 0; for (const [n, d, y] of [[5, 4, 0], [4, 3, 1], [3, 2, 2], [2, 2, 3], [1, 1, 4]]) for (let a = 0; a < n; a++) for (let b = 0; b < d; b++) { bundle(g, (a - (n - 1) / 2) * 0.212, y * 0.052, (b - (d - 1) / 2) * 0.1, (hash(i++) - 0.5) * 0.16); } }
{ const g = dyn('cashS'); for (let i = 0; i < 4; i++) bundle(g, (hash(i) - 0.5) * 0.03, i * 0.052, 0, (hash(i * 3) - 0.5) * 0.3); }
{ const g = dyn('pileA'), h = dyn('pileB'); for (const [q, s] of [[g, 1], [h, 5]]) for (let i = 0; i < 12; i++) { const p = flat(q, 0.2, 0.265, billM[(i + s) % 3], (hash(i * s) - 0.5) * 0.09, 0.004 + i * 0.007, (hash(i * s * 3) - 0.5) * 0.08, (hash(i * s * 7) - 0.5) * 0.9); void p; } }

// ---------- THE DEBT: a monster made of unpaid bills ----------
const mon = dyn('mon'), monB = new THREE.Group(); mon.add(monB);
const monEye = [], monBrow = [], monArm = []; let monMouth, monFrown;
{ const purple = mat(0x6a2f86, 0.75, 0, { emissive: 0x3a1450, emissiveIntensity: 0.35 }); const b = add(new THREE.SphereGeometry(1, 40, 28), purple, 0, 0.7, 0, monB); b.scale.set(0.68, 0.76, 0.46);
  const lists = [[], [], []], o = new THREE.Object3D(); for (let i = 0; i < 420; i++) { const v = 1 - 2 * (i + 0.5) / 420, a = i * 2.39996, q = Math.sqrt(1 - v * v), nx = Math.cos(a) * q, nz = Math.sin(a) * q; if (nz > 0.2 && Math.abs(nx) < 0.62 && v > -0.36 && v < 0.74) continue; const k = 1.03 + 0.07 * hash(i); o.position.set(nx * 0.68 * k, Math.max(0.03, 0.7 + v * 0.76 * k), nz * 0.46 * k); o.lookAt(o.position.x + nx + 0.7 * (hash(i * 3) - 0.5), o.position.y + v * 0.8 + 0.7 * (hash(i * 5) - 0.5), o.position.z + nz * 1.4 + 0.7 * (hash(i * 7) - 0.5)); o.rotateZ((hash(i * 11) - 0.5) * 2.2); o.updateMatrix(); lists[i % 3].push(o.matrix.clone()); }
  lists.forEach((l, k) => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.265), billM[k], l.length); l.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; monB.add(m); });
  for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * 0.2, 0.98, 0.4); monB.add(e); add(new THREE.SphereGeometry(0.155, 28, 20), mat(0xe4e0d6, 0.55, 0, { emissive: 0xffffff, emissiveIntensity: 0.08 }), 0, 0, 0, e); const p = add(new THREE.SphereGeometry(0.066, 20, 14), mat(0x15100f, 0.2), 0, 0, 0.115, e); p.scale.z = 0.7; add(new THREE.SphereGeometry(0.018, 10, 8), glow(1.4, 1.4, 1.4), 0.024, 0.028, 0.045, p, false); monEye.push(p);
    const w = add(rbox(0.32, 0.075, 0.09, 0.03), mat(0x2a1030, 0.8), s * 0.2, 1.17, 0.47, monB); monBrow.push(w);
    const A = new THREE.Group(); A.position.set(s * 0.6, 0.78, 0.12); monB.add(A); const c = new THREE.CatmullRomCurve3([V(0, 0, 0), V(s * 0.2, 0.02, 0.1), V(s * 0.33, 0.16, 0.18), V(s * 0.38, 0.34, 0.2)]); add(new THREE.TubeGeometry(c, 20, 0.062, 12), purple, 0, 0, 0, A); add(new THREE.SphereGeometry(0.105, 20, 14), purple, s * 0.38, 0.38, 0.2, A); for (let i = -1; i <= 1; i++) { const n = add(new THREE.ConeGeometry(0.03, 0.12, 10), mat(0xfff4dc, 0.4), s * 0.38 + i * 0.065, 0.5 - Math.abs(i) * 0.02, 0.22, A); n.rotation.z = -i * 0.4; } monArm.push(A); }
  const mouth = (draw, w, h) => add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ alphaTest: 0.5, map: canvasTex(512, Math.round(512 * h / w), draw) }), 0, 0.62, 0.535, monB, false);
  monMouth = mouth((c, w, h) => { const P = () => { c.beginPath(); c.moveTo(20, h * 0.16); c.quadraticCurveTo(w / 2, h * 0.36, w - 20, h * 0.16); c.quadraticCurveTo(w - 40, h * 0.97, w / 2, h * 0.97); c.quadraticCurveTo(40, h * 0.97, 20, h * 0.16); c.closePath(); }; P(); c.fillStyle = '#2a0812'; c.fill(); c.save(); c.clip(); c.fillStyle = '#e8506a'; c.beginPath(); c.ellipse(w / 2, h * 1.0, w * 0.27, h * 0.3, 0, 0, 7); c.fill(); c.fillStyle = '#fffdf0'; c.strokeStyle = '#15100f'; c.lineWidth = 7; for (let i = 0; i < 7; i++) { const x = 28 + i * 66, y = h * (0.16 + 0.1 * Math.sin((i + 0.5) / 7 * Math.PI)); c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x + 62, y - 14); c.lineTo(x + 31, y + h * 0.27); c.closePath(); c.fill(); c.stroke(); } for (let i = 0; i < 4; i++) { const x = 104 + i * 78; c.beginPath(); c.moveTo(x, h); c.lineTo(x + 64, h); c.lineTo(x + 32, h * 0.72); c.closePath(); c.fill(); c.stroke(); } c.restore(); P(); c.lineWidth = 14; c.strokeStyle = '#15100f'; c.stroke(); }, 0.6, 0.4);
  monFrown = mouth((c, w, h) => { c.lineCap = 'round'; c.lineWidth = 44; c.strokeStyle = '#15100f'; c.beginPath(); c.moveTo(130, h * 0.72); c.quadraticCurveTo(w / 2, h * 0.12, w - 130, h * 0.72); c.stroke(); }, 0.36, 0.2); }
// o: open 0..1, look [-1..1, -1..1], arm 0..1 (up), mad 1 | -1 (sad), wob wobble amount
function monster(t, x, y, z, s, o = {}) { show('mon', x, y, z, s, o.ry || 0); const w = (o.wob ?? 1) * 0.025, sq = o.sq ?? 0; monB.scale.set(1 + w * Math.sin(t * 7) + sq, 1 - w * Math.sin(t * 7) - sq, 1); monB.rotation.z = 0.04 * (o.wob ?? 1) * Math.sin(t * 3.1);
  const [lx, ly] = o.look || [0, 0], mad = o.mad ?? 1; monEye.forEach((p) => p.position.set(lx * 0.07, ly * 0.07, 0.122 - 0.02 * (Math.abs(lx) + Math.abs(ly)))); monBrow.forEach((b, i) => { b.rotation.z = (i ? 1 : -1) * (mad > 0 ? 0.42 : -0.38); b.position.y = mad > 0 ? 1.14 : 1.2; });
  monArm.forEach((A, i) => { const q = i ? 1 : -1; A.rotation.z = q * (-1.5 + 1.5 * (o.arm ?? 1) + 0.18 * Math.sin(t * 8 + i * 2)); }); const sad = mad < 0; monFrown.visible = sad; monMouth.visible = !sad; monMouth.scale.y = 0.35 + 0.85 * (o.open ?? 0.6) + 0.07 * Math.sin(t * 19); }

// ---------- 1. the kitchen at night: where the budget happens ----------
const kitG = indoor('kit', { wall: panel('#5f8a86', '#e8dcc4', '#f4ead6'), floor: planks([150, 104, 70], '#4a2f1c'), hemi: [0xb8c4e8, 0x6a4a34, 0.5], sun: [0x9ab0e8, 0.22, [-3, 4, 4]], key: 0xffd8a4, kI: 1.12, ceil: 0x6a7a78, env: 0.12 });
{ const g = kitG, w = 0xf4ead6, d = 0xd8c4a0; const L = [];
  for (let i = 0; i < 5; i++) { const x = -2.9 + i * 0.62; L.push([bx(0.6, 0.86, 0.55, x, 0.43, -3.1), i % 2 ? w : 0xefe2c8], [bx(0.5, 0.7, 0.02, x, 0.46, -2.82), 0xfff6e4], [bx(0.16, 0.025, 0.03, x, 0.72, -2.8), 0xc89a4a]); } L.push([bx(3.2, 0.05, 0.62, -1.66, 0.88, -3.08), 0x6b4429]);
  for (const x of [-2.75, -2.05]) L.push([bx(0.66, 0.72, 0.36, x, 2.05, -3.2), w], [bx(0.56, 0.6, 0.02, x, 2.05, -3.01), 0xfff6e4], [bx(0.03, 0.14, 0.03, x + 0.2, 1.88, -2.99), 0xc89a4a]);
  L.push([bx(0.95, 2.0, 0.7, 2.35, 1.0, -3.02), 0xdfe8ea], [bx(0.9, 0.02, 0.03, 2.35, 1.3, -2.66), 0x8a98a0], [bx(0.035, 0.42, 0.05, 2.0, 1.58, -2.64), 0x8a98a0], [bx(0.035, 0.5, 0.05, 2.0, 0.98, -2.64), 0x8a98a0]);
  for (const [x, z] of [[-0.86, -1.66], [0.86, -1.66], [-0.86, -1.02], [0.86, -1.02]]) L.push([bx(0.07, 0.72, 0.07, x, 0.36, z), 0x7a4a2a]); L.push([bx(1.84, 0.7, 0.66, 0, 0.36, -1.36), 0x2f6f6a], [bx(1.9, 0.07, 0.72, 0, 0.035, -1.35), 0x7a4a2a]); for (const x of [-0.6, 0, 0.6]) L.push([bx(0.52, 0.5, 0.02, x, 0.38, -1.03), 0x3f8a84], [bx(0.4, 0.38, 0.02, x, 0.38, -1.022), 0x2f6f6a]);
  M(g, L, 0.55); add(rbox(2.0, 0.05, 0.86, 0.02), mat(0xa86a3c, 0.42), 0, 0.735, -1.34, g);
  const n = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.95), new THREE.MeshBasicMaterial({ fog: false, map: canvasTex(512, 424, (c, W0, H0) => { const s = c.createLinearGradient(0, 0, 0, H0); s.addColorStop(0, '#101a3c'); s.addColorStop(1, '#3a3f78'); c.fillStyle = s; c.fillRect(0, 0, W0, H0); for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * hash(i)})`; c.fillRect(hash(i * 3) * W0, hash(i * 7) * 300, 3, 3); } c.fillStyle = '#fff2c8'; c.beginPath(); c.arc(390, 96, 38, 0, 7); c.fill(); c.fillStyle = '#101a3c'; c.beginPath(); c.arc(372, 86, 34, 0, 7); c.fill(); c.fillStyle = '#141a34'; for (let i = 0; i < 6; i++) c.fillRect(i * 90 - 10, 300 + 40 * (i % 2), 76, 200); c.fillStyle = '#ffd98a'; for (let i = 0; i < 16; i++) c.fillRect(hash(i) * W0, 350 + hash(i * 5) * 60, 10, 13); }) })); n.position.set(-0.75, 1.72, -3.385); g.add(n);
  M(g, [[bx(1.3, 0.07, 0.1, -0.75, 2.22, -3.34), w], [bx(1.36, 0.09, 0.16, -0.75, 1.22, -3.32), w], [bx(0.07, 1.0, 0.1, -1.35, 1.72, -3.34), w], [bx(0.07, 1.0, 0.1, -0.15, 1.72, -3.34), w], [bx(0.035, 0.95, 0.06, -0.75, 1.72, -3.35), w], [bx(1.15, 0.035, 0.06, -0.75, 1.72, -3.35), w]], 0.6);
  for (const s of [-1, 1]) { const c = add(new THREE.PlaneGeometry(0.34, 1.15, 12, 1), mat(0xe8a03a, 0.9, 0, { side: THREE.DoubleSide }), -0.75 + s * 0.62, 1.72, -3.26, g); const p = c.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.03 * Math.sin(p.getX(i) * 60)); c.geometry.computeVertexNormals(); }
  sign(g, 0.62, 0.62, 512, (c, w0) => { rr(c, 6, 6, w0 - 12, w0 - 12, 30, '#fff6e4'); c.lineWidth = 16; c.strokeStyle = '#6b4429'; c.beginPath(); c.roundRect(14, 14, w0 - 28, w0 - 28, 26); c.stroke(); txt(c, 'HOME', w0 / 2, 150, 118, '#c8402e'); txt(c, 'SWEET', w0 / 2, 262, 96, '#2f5a50'); txt(c, 'HOME', w0 / 2, 376, 118, '#c8402e'); }, 0.95, 1.72, -3.37);
  add(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), mat(0x222222, 0.6), 0, 2.65, -1.7, g, false); add(new THREE.ConeGeometry(0.27, 0.2, 32, 1, true), mat(0xe8703a, 0.4, 0.1, { side: THREE.DoubleSide, emissive: 0xa84a1a, emissiveIntensity: 0.6 }), 0, 2.32, -1.7, g, false); add(new THREE.SphereGeometry(0.06, 14, 10), bulbM, 0, 2.23, -1.7, g, false);
  add(new THREE.CylinderGeometry(0.09, 0.07, 0.16, 18), mat(0xf4ead6, 0.4), -2.4, 0.98, -3.0, g); posy(g, -2.4, 1.1, -3.0, 1.2, 2, [0xffd27a, 0xfff4ee, 0xe8705a]); for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.05, 0.05, 0.15 + 0.03 * i, 16), mat([0xc8402e, 0xe8a03a, 0x5a8a80, 0xf4ead6][i], 0.4), -1.6 + i * 0.14, 0.99 + 0.015 * i, -3.12, g); }
const TY = 0.76;      // table top
// on the table: laptop (its back to us), calculator, mug, notebook
{ const g = dyn('laptop'); add(rbox(0.36, 0.014, 0.24, 0.006), mat(0x9aa2ae, 0.35, 0.5), 0, 0.008, 0, g); const l = new THREE.Group(); l.position.set(0, 0.014, 0.12); l.rotation.x = 0.24; g.add(l); add(rbox(0.36, 0.24, 0.012, 0.006), mat(0xb4bcc8, 0.3, 0.5), 0, 0.12, 0, l); add(new THREE.CircleGeometry(0.026, 24), glow(1.1, 1.15, 1.2), 0, 0.125, 0.0075, l, false); }
{ const g = dyn('mug'); add(new THREE.CylinderGeometry(0.042, 0.036, 0.1, 18), mat(0xf2efe6, 0.35), 0, 0.05, 0, g); add(new THREE.TorusGeometry(0.026, 0.008, 8, 18), mat(0xf2efe6, 0.35), 0.047, 0.05, 0, g); add(new THREE.CylinderGeometry(0.0425, 0.041, 0.028, 18), mat(0xc4622d, 0.5), 0, 0.055, 0, g); }
const cvTex = (w, h) => { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; let k = null; return { t, c, w, h, draw(key, fn) { if (key === k) return; k = key; c.clearRect(0, 0, w, h); fn(c, w, h); t.needsUpdate = true; } }; };
const calcT = cvTex(700, 190), calcKeys = [];
{ const g = dyn('calc'); add(rbox(0.3, 0.03, 0.4, 0.012), mat(0x2c3340, 0.4), 0, 0.015, 0, g); const s = add(new THREE.PlaneGeometry(0.262, 0.071), new THREE.MeshBasicMaterial({ map: calcT.t }), 0, 0.0315, -0.135, g, false); s.rotation.x = -Math.PI / 2; for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { const lab = ['7', '8', '9', '\u00F7', '4', '5', '6', '\u00D7', '1', '2', '3', '\u2212', '0', '.', '=', '+'][r * 4 + k], op = k === 3 || lab === '='; const b = add(rbox(0.054, 0.018, 0.05, 0.006), mat(op ? 0xf0862a : 0xe8ecf2, 0.5), -0.098 + k * 0.0655, 0.036, -0.058 + r * 0.063, g); const p = add(new THREE.PlaneGeometry(0.044, 0.042), mat(0xffffff, 0.6, 0, { alphaTest: 0.4, map: canvasTex(96, 92, (c) => txt(c, lab, 48, 50, 80, op ? '#fff' : '#20242c')) }), 0, 0.0095, 0, b, false); p.rotation.x = -Math.PI / 2; calcKeys.push([lab, b]); } }
const calcShow = (s, col = '#1c3a24', size = 158) => calcT.draw(s + col, (c, w, h) => { c.fillStyle = '#b8e0a8'; c.fillRect(0, 0, w, h); txt(c, s, w - 26, h / 2 + 8, size, col, 900, 'right'); });
const press = (t, list) => calcKeys.forEach(([lab, b]) => { let q = 0; for (const [k, at] of list) if (k === lab) q = Math.max(q, 1 - Math.abs(t - at) / 0.09); b.position.y = 0.036 - 0.009 * Math.max(0, q); });
const noteT = cvTex(900, 1100);
{ const g = dyn('note'); add(rbox(0.47, 0.022, 0.57, 0.006), mat(0x2f6e8a, 0.6), 0, 0.011, 0, g); const p = add(new THREE.PlaneGeometry(0.446, 0.545), mat(0xffffff, 0.85, 0, { map: noteT.t }), 0, 0.0235, 0, g, false); p.rotation.x = -Math.PI / 2; p.receiveShadow = true; for (let i = 0; i < 9; i++) add(new THREE.TorusGeometry(0.013, 0.003, 6, 14), mat(0xb8bcc4, 0.3, 0.7), -0.19 + i * 0.0475, 0.024, -0.278, g).rotation.y = Math.PI / 2; }
const pen = dyn('pen'); { add(new THREE.CylinderGeometry(0.009, 0.009, 0.2, 10), mat(0xf2b41e, 0.4), 0, 0.125, 0, pen); add(new THREE.ConeGeometry(0.009, 0.026, 10), mat(0xf4dcb0, 0.6), 0, 0.012, 0, pen).rotation.x = Math.PI; add(new THREE.SphereGeometry(0.046, 20, 14), mat(0xf8f5ef, 0.8), 0.03, 0.1, 0.02, pen); add(new THREE.CapsuleGeometry(0.0095, 0.5, 6, 10), mat(0x141110, 0.9), 0.19, 0.13, 0.22, pen).rotation.set(1.1, 0, -0.75); }
const paperBg = (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#b8d0e4'; c.lineWidth = 3; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(0, 270 + i * 96); c.lineTo(w, 270 + i * 96); c.stroke(); } c.strokeStyle = '#f0a0a8'; c.beginPath(); c.moveTo(110, 0); c.lineTo(110, h); c.stroke(); };
// "a proper budget": the empty page fills with headings; later the habits get crossed out
const noteBudget = (k) => noteT.draw('b' + Math.round(k * 60), (c, w, h) => { paperBg(c, w, h); const T = 'OUR BUDGET'; txt(c, T.slice(0, Math.round(clamp(k * 2.2) * T.length)), 140, 160, 100, '#c8302a', 900, 'left'); ['INCOME', 'BILLS', 'DEBT', 'FOOD', 'FUN'].forEach((s, i) => { const n = Math.round(clamp(k * 5.5 - 1.6 - i * 0.75) * s.length); txt(c, s.slice(0, n), 150, 310 + i * 118, 84, '#22304a', 800, 'left'); if (n === s.length) txt(c, '?', 780, 310 + i * 118, 92, '#e8862a'); }); });
const noteCut = (k) => noteT.draw('c' + Math.round(k * 60), (c, w, h) => { paperBg(c, w, h); txt(c, 'NEW HABITS', w / 2 + 30, 150, 112, '#1f8a48'); ['RESTAURANTS', 'IMPULSE BUYS', 'TAKEOUT'].forEach((s, i) => { txt(c, s, 145, 330 + i * 150, 86, '#22304a', 800, 'left'); const q = clamp(k * 3.6 - i); if (q > 0) { c.strokeStyle = '#e02a2a'; c.lineWidth = 20; c.lineCap = 'round'; c.beginPath(); c.moveTo(135, 340 + i * 150); c.lineTo(135 + 680 * q, 324 + i * 150); c.stroke(); } }); const z = clamp(k * 3.6 - 3) / 0.6; if (z > 0) { c.save(); c.translate(w / 2 + 30, 800); c.scale(backOut(clamp(z)), backOut(clamp(z))); rr(c, -330, -72, 660, 144, 40, '#5ec86a'); txt(c, 'PAY DEBT \u2713', 0, 6, 88, '#fff'); c.restore(); } });
// the receipt that never ends: over the table edge, across the floor, toward us
const recT = canvasTex(256, 2048, (c, w, h) => { c.fillStyle = '#fffdf4'; c.fillRect(0, 0, w, h); const I = ['COFFEE', 'SNACKS', 'BURGERS', 'GADGET', 'SHOES', 'PIZZA', 'TACOS', 'SUSHI', 'CANDLES', 'LATTE', 'MOVIE', 'DESSERT', 'APP', 'T-SHIRT']; for (let i = 0; i < 40; i++) { txt(c, I[(i * 5) % I.length], 14, 30 + i * 51, 29, '#2a2624', 800, 'left'); txt(c, '$$$', w - 12, 30 + i * 51, 29, '#c8202a', 900, 'right'); } });
const recPath = new THREE.CatmullRomCurve3([V(0, 1.02, -1.62), V(0, 0.86, -1.4), V(0, 0.79, -1.15), V(0, 0.78, -0.92), V(0, 0.6, -0.85), V(0, 0.25, -0.84), V(0, 0.03, -0.68), V(0.03, 0.02, -0.3), V(-0.04, 0.05, 0.1), V(0.05, 0.02, 0.5), V(0, 0.02, 1.4)]);
const recG = new THREE.PlaneGeometry(0.34, 1, 1, 160); { const p = recG.attributes.position; for (let i = 0; i < p.count; i++) { const q = recPath.getPointAt(1 - p.getY(i) - 0.5 > 1 ? 1 : clamp(0.5 - p.getY(i))); p.setXYZ(i, q.x + p.getX(i), q.y, q.z); } recG.computeVertexNormals(); }
{ const g = dyn('rec'); add(recG, mat(0xffffff, 0.85, 0, { map: recT, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: recT, emissiveIntensity: 0.12 }), 0, 0, 0, g); }
const receipt = (k) => { show('rec', 0, 0, 0); recG.setDrawRange(0, Math.round(160 * clamp(k)) * 6); };
{ const g = dyn('bulb'); add(new THREE.SphereGeometry(0.09, 24, 18), glow(2.4, 2.0, 0.8), 0, 0, 0, g, false); add(new THREE.CylinderGeometry(0.036, 0.03, 0.07, 14), mat(0x8a8f98, 0.3, 0.7), 0, -0.105, 0, g); for (let i = 0; i < 8; i++) { const a = i * 0.785, r = add(rbox(0.012, 0.06, 0.012, 0.004), glow(2.2, 1.7, 0.5), Math.sin(a) * 0.165, Math.cos(a) * 0.165, 0, g, false); r.rotation.z = -a; if (i === 4) r.visible = false; } }

// ---------- 2. the living room, by day ----------
const livWin = [];
const livG = indoor('liv', { wall: (c, w, h) => { c.fillStyle = '#e8b48a'; c.fillRect(0, 0, w, h); grain(c, w, h, 2600, '120,60,30', 0.07); for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(255,240,220,0.13)'; c.fillRect(i * 64, 0, 30, h); } c.fillStyle = '#fff4e4'; c.fillRect(0, h - 64, w, 64); }, floor: planks([184, 132, 88], '#6a4426'), hemi: [0xfff0e0, 0xa07050, 0.7], sun: [0xffe0b8, 0.5, [-3, 4, 5]], key: 0xffe6c4, kI: 0.95 });
{ const g = livG; const r = add(new THREE.CircleGeometry(1.5, 56), mat(0xfff0dc, 0.98), 0, 0.008, -1.7, g, false); r.rotation.x = -Math.PI / 2; r.receiveShadow = true; const r2 = add(new THREE.RingGeometry(1.2, 1.32, 56), mat(0xe8705a, 0.98), 0, 0.011, -1.7, g, false); r2.rotation.x = -Math.PI / 2; r2.receiveShadow = true;
  const wn = (x) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.25), new THREE.MeshBasicMaterial({ fog: false, map: canvasTex(400, 500, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#7cc4ec'); s.addColorStop(1, '#fdf0d8'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,0.85)'; for (const [a, b, q] of [[110, 120, 1], [290, 200, 0.7]]) for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(a + (k - 2) * 28 * q, b - 12 * Math.sin(k * 0.8), 26 * q, 0, 7); c.fill(); } c.fillStyle = '#6fab60'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(i * 80, h - 26, 74, 0, 7); c.fill(); } }), color: new THREE.Color(0.9, 0.9, 0.9) })); m.position.set(x, 1.7, -3.385); g.add(m); livWin.push(m.material); M(g, [[bx(1.14, 0.08, 0.1, x, 2.36, -3.34), 0xfff6e8], [bx(1.2, 0.1, 0.18, x, 1.04, -3.32), 0xfff6e8], [bx(0.08, 1.3, 0.1, x - 0.53, 1.7, -3.34), 0xfff6e8], [bx(0.08, 1.3, 0.1, x + 0.53, 1.7, -3.34), 0xfff6e8], [bx(0.04, 1.25, 0.06, x, 1.7, -3.35), 0xfff6e8], [bx(1.0, 0.04, 0.06, x, 1.75, -3.35), 0xfff6e8]]); }; wn(-2.1); wn(2.1);
  add(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 10), mat(0x8a5a34, 0.5), -2.75, 0.75, -2.6, g); add(new THREE.CylinderGeometry(0.16, 0.17, 0.03, 24), mat(0x8a5a34, 0.5), -2.75, 0.015, -2.6, g); add(new THREE.CylinderGeometry(0.15, 0.24, 0.3, 28, 1, true), mat(0xffe8c0, 0.7, 0, { side: THREE.DoubleSide, emissive: 0xffc070, emissiveIntensity: 0.6 }), -2.75, 1.6, -2.6, g, false);
  add(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 22), mat(0xf4ead6, 0.5), 2.85, 0.15, -2.6, g); for (let i = 0; i < 13; i++) { const a = i * 2.4, lf = add(new THREE.SphereGeometry(0.3, 12, 8), mat(i % 2 ? 0x3f8a4a : 0x57a058, 0.6), 2.85 + Math.cos(a) * 0.2, 0.62 + 0.05 * i, -2.6 + Math.sin(a) * 0.16, g); lf.scale.set(0.3, 1.0, 0.1); lf.rotation.set(0, -a, Math.cos(a) * 0.5); } }
const mug = (id, p, zoom = 0) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); void zoom; return cv; };
const photo = (g, x, y, z, w, h, bg, ids, cap, rz = 0) => { const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.z = rz; g.add(f); add(rbox(w + 0.1, h + 0.1, 0.05, 0.015), mat(0x7a4a2a, 0.4), 0, 0, 0, f); add(new THREE.PlaneGeometry(w, h), mat(0xffffff, 0.6, 0, { map: canvasTex(640, Math.round(640 * h / w), (c, W0, H0) => { const q = c.createLinearGradient(0, 0, 0, H0); q.addColorStop(0, bg[0]); q.addColorStop(1, bg[1]); c.fillStyle = q; c.fillRect(0, 0, W0, H0); for (let i = 0; i < 26; i++) { c.fillStyle = bg[2 + i % (bg.length - 2)]; c.beginPath(); c.arc(hash(i * 3) * W0, hash(i * 7) * H0 * 0.7, 6 + 9 * hash(i), 0, 7); c.fill(); } ids.forEach(([id, p, dx]) => c.drawImage(mug(id, p), 0, 0, 512, 640, W0 / 2 - 235 + dx, H0 * 0.1, 470, 588)); rr(c, 0, H0 - 104, W0, 104, 0, '#fffaf0'); txt(c, cap, W0 / 2, H0 - 48, 78, '#c8402e'); }) }), 0, 0, 0.028, f, false); };
const wallG = new THREE.Group(); livG.add(wallG);
photo(wallG, -0.36, 1.62, -3.35, 0.62, 0.76, ['#cfe8f4', '#f8dcc8', '#fff', '#f6a5bd', '#ffd27a'], [['hubW', { expr: 'grin', arms: 'down', gaze: 0.6 }, -128], ['wifeW', { expr: 'laugh', arms: 'down' }, 128]], 'JUST MARRIED', 0.02);
photo(wallG, 0.42, 1.66, -3.35, 0.62, 0.76, ['#ffd98a', '#f08a6a', '#fff', '#ffe8b0', '#e8705a'], [['hubL', { expr: 'laugh', arms: 'down' }, -122], ['wifeL', { expr: 'laugh', arms: 'down' }, 122]], '2 YEARS!', -0.025);
const sofaG = new THREE.Group(); livG.add(sofaG);
{ const g = sofaG, m = mat(0x4f8f8a, 0.85), k = mat(0x5fa39d, 0.85); add(rbox(2.0, 0.34, 0.8, 0.08), m, 0, 0.27, -2.75, g); add(rbox(2.0, 0.72, 0.26, 0.1), m, 0, 0.62, -3.08, g); for (const s of [-1, 1]) { add(rbox(0.26, 0.62, 0.82, 0.1), m, s * 1.06, 0.36, -2.75, g); add(rbox(0.9, 0.15, 0.66, 0.06), k, s * 0.46, 0.49, -2.68, g); add(rbox(0.36, 0.34, 0.13, 0.06), mat(s > 0 ? 0xe8a03a : 0xe8705a, 0.9), s * 0.76, 0.7, -2.8, g).rotation.z = s * 0.2; for (const z of [-2.45, -3.05]) add(new THREE.CylinderGeometry(0.03, 0.02, 0.12, 8), mat(0x5a3a22, 0.5), s * 0.95, 0.05, z, g); } }
// the unnecessary things
{ const g = dyn('junk'), pk = mat(0xff7fb0, 0.35); // flamingo ring
  const F = new THREE.Group(); F.position.set(-0.86, 0.18, -1.45); F.rotation.y = 0.5; g.add(F); add(new THREE.TorusGeometry(0.3, 0.13, 18, 40), pk, 0, 0, 0, F).rotation.x = Math.PI / 2; add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.05, 0.3), V(0, 0.4, 0.42), V(0, 0.72, 0.3), V(0, 0.74, 0.46), V(0, 0.68, 0.54)]), 30, 0.062, 12), pk, 0, 0, 0, F); add(new THREE.SphereGeometry(0.088, 18, 14), pk, 0, 0.75, 0.45, F); add(new THREE.ConeGeometry(0.05, 0.16, 14), mat(0x1c1714, 0.4), 0, 0.68, 0.58, F).rotation.x = 2.3; for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.018, 8, 8), mat(0x15100f, 0.2), s * 0.078, 0.78, 0.48, F);
  // teddy
  const T = new THREE.Group(); T.position.set(0.98, 0, -2.2); T.rotation.y = -0.3; g.add(T); const br = mat(0xb8784a, 0.95), cr = mat(0xf0d8b0, 0.95), S = (r, x, y, z, m = br, sy = 1) => { add(new THREE.SphereGeometry(r, 22, 16), m, x, y, z, T).scale.y = sy; }; S(0.36, 0, 0.38, 0, br, 1.1); S(0.24, 0, 0.36, 0.18, cr, 1.1); S(0.27, 0, 0.92, 0.02); S(0.11, 0, 0.86, 0.23, cr); S(0.035, 0, 0.9, 0.33, mat(0x15100f, 0.3)); for (const s of [-1, 1]) { S(0.1, s * 0.2, 1.14, 0); S(0.03, s * 0.1, 0.99, 0.25, mat(0x15100f, 0.2)); S(0.13, s * 0.36, 0.5, 0.12); S(0.15, s * 0.22, 0.12, 0.3); S(0.09, s * 0.22, 0.12, 0.42, cr); }
  // lava lamp, arcade, neon
  const La = new THREE.Group(); La.position.set(-0.5, 0, -2.75); g.add(La); add(new THREE.CylinderGeometry(0.05, 0.1, 0.5, 20), mat(0xb05ae8, 0.2, 0, { emissive: 0xb03af0, emissiveIntensity: 0.6 }), 0, 1.1, 0, La); add(new THREE.CylinderGeometry(0.1, 0.14, 0.12, 20), mat(0x8a8f98, 0.6, 0.3), 0, 0.8, 0, La); add(rbox(0.42, 0.74, 0.42, 0.03), mat(0xe8a03a, 0.6), 0, 0.37, 0, La);
  const A = new THREE.Group(); A.position.set(0.42, 0, -2.85); g.add(A); add(rbox(0.56, 1.55, 0.5, 0.04), mat(0x2f3f8a, 0.5), 0, 0.78, 0, A); const sc = add(new THREE.PlaneGeometry(0.44, 0.4), new THREE.MeshBasicMaterial({ map: canvasTex(256, 232, (c, w, h) => { c.fillStyle = '#10142c'; c.fillRect(0, 0, w, h); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { c.fillStyle = ['#ff5aa8', '#ffd21f', '#5ae08a'][r]; c.fillRect(24 + i * 36, 30 + r * 34, 22, 18); } c.fillStyle = '#fff'; c.fillRect(114, 194, 34, 14); }) }), 0, 1.1, 0.26, A, false); void sc; sign(A, 0.5, 0.17, 384, (c, w, h) => { rr(c, 0, 0, w, h, 14, '#ffd21f'); txt(c, 'ARCADE', w / 2, h / 2 + 4, 84, '#c8202a'); }, 0, 1.44, 0.262); add(rbox(0.5, 0.06, 0.2, 0.02), mat(0xc8202a, 0.4), 0, 0.82, 0.32, A); add(new THREE.SphereGeometry(0.035, 12, 10), mat(0xffd21f, 0.3), -0.1, 0.95, 0.34, A); add(new THREE.CylinderGeometry(0.01, 0.01, 0.1, 8), mat(0x222222, 0.3), -0.1, 0.89, 0.34, A); }
const boxes = Array.from({ length: 9 }, (_, i) => { const g = dyn('box' + i), w = 0.34 + 0.16 * hash(i * 3), h = 0.24 + 0.14 * hash(i * 5), d = 0.3 + 0.1 * hash(i); add(rbox(w, h, d, 0.012), mat([0xc8925a, 0xd8a468, 0xb8804a][i % 3], 0.85), 0, h / 2, 0, g); add(new THREE.BoxGeometry(0.06, h + 0.004, d + 0.004), mat(0xf4e0b0, 0.6), 0, h / 2, 0, g); sign(g, 0.13, 0.1, 128, (c, a, b) => { c.fillStyle = '#fff'; c.fillRect(0, 0, a, b); c.fillStyle = '#222'; for (let k = 0; k < 11; k++) c.fillRect(12 + k * 10, 14, 3 + 4 * hash(k + i), 52); c.fillRect(12, 76, 80, 8); }, w * 0.28, h * 0.55, d / 2 + 0.003); g.h0 = h; return g; });

// ---------- 3. separate finances: his side, her side ----------
const splG = indoor('spl', { rep: 1, wall: (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#fff'); q.addColorStop(1, '#e8e4dc'); c.fillStyle = q; c.fillRect(0, 0, w, h); }, floor: (c, w, h) => { c.fillStyle = '#e8dcc8'; c.fillRect(0, 0, w, h); }, hemi: [0xfff4ec, 0x9a8878, 0.62], sun: [0xffe8d0, 0.42, [3, 4, 5]], key: 0xffeeda, kI: 0.85 });
{ const g = splG; for (const [s, wc, fc, tx] of [[-1, 0x2f7f8a, 0x5fa8b0, 'HIS'], [1, 0xd8604a, 0xf09a7a, 'HERS']]) { const m = add(new THREE.PlaneGeometry(3.6, 2.9), mat(wc, 0.95), s * 1.8, 1.45, -3.38, g, false); m.receiveShadow = true; const f = add(new THREE.PlaneGeometry(3.6, 8), mat(fc, 0.9), s * 1.8, 0.006, 0.6, g, false); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; for (let i = 0; i < 24; i++) { const c = add(new THREE.CircleGeometry(0.07, 20), mat(s > 0 ? 0xf0866a : 0x4a9aa4, 0.95), s * (0.35 + (i % 6) * 0.56 + (Math.floor(i / 6) % 2) * 0.28), 0.5 + Math.floor(i / 6) * 0.6, -3.37, g, false); void c; }
    sign(g, 0.95, 0.34, 768, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 60, '#fff8ea'); c.lineWidth = 14; c.strokeStyle = s > 0 ? '#a83a28' : '#1c5560'; c.beginPath(); c.roundRect(18, 18, w - 36, h - 36, 50); c.stroke(); txt(c, tx, w / 2, h / 2 + 8, 190, s > 0 ? '#c8402e' : '#1f6a76'); }, s * 0.56, 2.08, -3.33);
    add(rbox(0.42, 0.62, 0.42, 0.03), mat(0xfff4e4, 0.5), s * 1.0, 0.31, -2.35, g); } }
function pig(name, col, dk) { const g = dyn(name), m = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.3, clearcoat: 0.7 }), S = (r, x, y, z, a = 1, b = 1, c = 1, q = m) => { const o = add(new THREE.SphereGeometry(r, 24, 18), q, x, y, z, g); o.scale.set(a, b, c); return o; }; S(0.17, 0, 0.2, 0, 1.0, 0.9, 1.15); S(0.062, 0, 0.2, 0.2, 1, 0.8, 0.6, mat(dk, 0.4)); for (const s of [-1, 1]) { S(0.012, s * 0.022, 0.2, 0.236, 1, 1, 1, mat(0x3a1a20, 0.5)); S(0.017, s * 0.075, 0.27, 0.165, 1, 1, 1, mat(0x15100f, 0.2)); const e = add(new THREE.ConeGeometry(0.045, 0.09, 12), m, s * 0.09, 0.36, 0.06, g); e.rotation.z = -s * 0.4; for (const z of [-0.1, 0.1]) add(new THREE.CylinderGeometry(0.036, 0.032, 0.09, 12), m, s * 0.09, 0.045, z, g); } add(rbox(0.09, 0.006, 0.02, 0.002), mat(0x2a1014, 0.6), 0, 0.353, 0, g); return g; }
pig('pigA', 0x4fb0c0, 0x2f8090); pig('pigB', 0xff9fb0, 0xe0708a);
{ const g = dyn('brick'), L = []; for (let r = 0; r < 15; r++) for (let k = 0; k < 9; k++) { const q = (r % 2) * 0.12; L.push([bx(0.1, 0.105, 0.225, 0, 0.055 + r * 0.115, -3.25 + k * 0.24 + q), [0xb8523a, 0xc8603f, 0xa84832][Math.floor(3 * hash(r * 9 + k))]]); } M(g, L, 0.9); add(new THREE.BoxGeometry(0.08, 1.7, 1.9), mat(0xe8d8c4, 0.95), 0, 0.85, -2.25, g); }
{ const g = dyn('coin'); add(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 28), mat(0xffc83a, 0.25, 0.6, { emissive: 0xa86a00, emissiveIntensity: 0.4 }), 0, 0, 0, g).rotation.x = Math.PI / 2; }
// the tower of credit cards that grows behind his back
const tower = dyn('tower'), towerM = cardM.map((m, k) => { const q = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.42, 0.265), m, 60); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; tower.add(q); q.k = k; return q; });
{ const o = new THREE.Object3D(); for (let i = 0; i < 240; i++) { const k = i % 4, n = Math.floor(i / 4), lv = i / 240, R0 = 0.72 * (1 - lv * 0.62), a = i * 2.39996; o.position.set(Math.cos(a) * R0 * Math.sqrt(hash(i)), 0.03 + lv * 2.05 + 0.05 * hash(i * 3), Math.sin(a) * R0 * 0.55 * Math.sqrt(hash(i * 5))); o.rotation.set((hash(i * 7) - 0.5) * 1.5 - 0.25, (hash(i * 11) - 0.5) * 1.3, (hash(i * 13) - 0.5) * 1.4); o.updateMatrix(); towerM[k].setMatrixAt(n, o.matrix); } }
const cardTower = (x, z, k, s = 1) => { show('tower', x, 0, z, s); towerM.forEach((m) => { m.count = Math.max(1, Math.round(60 * clamp(k))); }); };

// ---------- 4. the debt museum: four pedestals ----------
const halG = indoor('hal', { x: 6, rep: 4, h: 3.1, wall: panel('#3a3560', '#2a2648', '#d8a84a'), floor: planks([110, 74, 58], '#2a1a14'), hemi: [0xc0b8f0, 0x4a3040, 0.55], sun: [0xc8c0ff, 0.3, [-2, 4, 5]], key: 0xffe4bc, kI: 1.2, ceil: 0x2a2648, env: 0.16 });
const HX4 = [0.2, 1.55, 2.9, 4.25];
{ const g = halG; HX4.forEach((x, i) => { add(rbox(0.62, 0.7, 0.55, 0.03), mat(0xf4ead6, 0.5), x, 0.35, -2.2, g); add(rbox(0.7, 0.05, 0.63, 0.015), mat(0xd8a84a, 0.35, 0.4), x, 0.72, -2.2, g); const c = add(new THREE.ConeGeometry(0.62, 2.5, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.03, depthWrite: false, side: THREE.DoubleSide }), x, 1.95, -2.2, g, false); void c; void i; const p = add(new THREE.CircleGeometry(0.62, 40), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.13, depthWrite: false }), x, 0.012, -2.2, g, false); p.rotation.x = -Math.PI / 2; });
  for (let i = 0; i < 9; i++) { const x = -5 + i * 1.35 + 0.0; add(new THREE.CylinderGeometry(0.075, 0.09, 2.8, 18), mat(0x6a62a0, 0.6), x - 0.5, 1.4, -3.25, g); add(rbox(0.26, 0.12, 0.26, 0.02), mat(0xd8a84a, 0.4, 0.4), x - 0.5, 2.8, -3.25, g); } }
const plq = (name, s, col) => { const g = dyn(name); sign(g, 1.0, 0.24, 1000, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 50, col); c.lineWidth = 14; c.strokeStyle = '#17110f'; c.beginPath(); c.roundRect(12, 12, w - 24, h - 24, 46); c.stroke(); txt(c, s, w / 2, h / 2 + 8, s.length > 10 ? 104 : 124, '#fff'); }, 0, 0, 0); return g; };
plq('p0', 'CREDIT CARDS', '#c8303a'); plq('p1', 'STUDENT LOANS', '#2f6fb8'); plq('p2', 'CAR LOAN', '#e8862a'); plq('p3', 'TAXES', '#7a4ab0');
{ const g = dyn('d0'); [0, 1, 2, 3].forEach((k) => { const c = add(new THREE.PlaneGeometry(0.6, 0.378), cardM[k], (k - 1.5) * 0.07, 0.3 + (k % 2) * 0.03, k * 0.035, g); c.rotation.z = 0.5 - k * 0.28; }); }
{ const g = dyn('d1'), L = []; [[0x8a2f2f, 0], [0x2f5a7a, 1], [0x3f7a5a, 2]].forEach(([c, i]) => { L.push([bx(0.46 - i * 0.03, 0.085, 0.34, 0, 0.045 + i * 0.09, 0, 0.12 * i), c]); L.push([bx(0.43 - i * 0.03, 0.06, 0.345, 0.012, 0.045 + i * 0.09, 0.004, 0.12 * i), 0xfff6e4]); }); M(g, L, 0.7); const cap = new THREE.Group(); cap.position.set(0, 0.4, 0); cap.rotation.set(0.24, 0.6, 0); g.add(cap); add(new THREE.CylinderGeometry(0.15, 0.17, 0.13, 28), mat(0x23262e, 0.6), 0, -0.03, 0, cap); add(rbox(0.46, 0.025, 0.46, 0.008), mat(0x2c303a, 0.55), 0, 0.05, 0, cap); add(new THREE.SphereGeometry(0.022, 10, 8), mat(0xffd21f, 0.4), 0, 0.072, 0, cap); add(new THREE.CylinderGeometry(0.007, 0.007, 0.24, 8), mat(0xffd21f, 0.5), 0.235, -0.07, 0.1, cap); add(new THREE.ConeGeometry(0.026, 0.09, 10), mat(0xffd21f, 0.5), 0.235, -0.2, 0.1, cap); add(rbox(0.24, 0.012, 0.02, 0.004), mat(0xffd21f, 0.5), 0.12, 0.068, 0.05, cap).rotation.y = -0.4; }
{ const g = dyn('d2'), red = new THREE.MeshPhysicalMaterial({ color: 0xf0862a, roughness: 0.25, clearcoat: 1 }), dk = mat(0x1c1d24, 0.5); add(rbox(0.72, 0.17, 0.34, 0.06), red, 0, 0.17, 0, g); add(rbox(0.4, 0.17, 0.3, 0.07), red, -0.03, 0.31, 0, g); add(rbox(0.34, 0.11, 0.305, 0.03), mat(0xbfe4f4, 0.15, 0.1), -0.03, 0.32, 0, g); for (const x of [-0.21, 0.21]) for (const s of [-1, 1]) { const w = add(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 24), dk, x, 0.085, s * 0.16, g); w.rotation.x = Math.PI / 2; const h = add(new THREE.CylinderGeometry(0.042, 0.042, 0.075, 16), mat(0xd8dce4, 0.3, 0.6), x, 0.085, s * 0.16, g); h.rotation.x = Math.PI / 2; } for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.032, 12, 10), glow(1.8, 1.6, 1.0), 0.355, 0.19, s * 0.11, g, false); }
{ const g = dyn('d3'); for (let i = 0; i < 9; i++) flat(g, 0.4, 0.3, billM[2], (hash(i) - 0.5) * 0.05, 0.006 + i * 0.012, (hash(i * 3) - 0.5) * 0.05, (hash(i * 5) - 0.5) * 0.3); const p = add(new THREE.PlaneGeometry(0.44, 0.58), mat(0xffffff, 0.85, 0, { side: THREE.DoubleSide, map: canvasTex(440, 580, (c, w, h) => { c.fillStyle = '#fffdf4'; c.fillRect(0, 0, w, h); txt(c, 'TAX FORM', w / 2, 60, 68, '#4a2a8a'); c.strokeStyle = '#8a82a0'; c.lineWidth = 5; for (let i = 0; i < 6; i++) { c.strokeRect(34, 118 + i * 56, 250, 38); c.strokeRect(300, 118 + i * 56, 106, 38); } c.save(); c.translate(w / 2, 470); c.rotate(-0.16); c.lineWidth = 12; c.strokeStyle = '#d8202a'; c.strokeRect(-150, -52, 300, 104); txt(c, 'YOU OWE', 0, 4, 50, '#d8202a'); c.restore(); }) }), 0, 0.4, 0.02, g); p.rotation.set(-0.1, 0.1, 0.03); }

// ---------- 5. the supermarket ----------
const mktG = indoor('mkt', { x: 3.0, rep: 1, h: 3.0, wall: (c, w, h) => { c.fillStyle = '#f4f0e4'; c.fillRect(0, 0, w, h); c.fillStyle = '#4aa860'; c.fillRect(0, 0, w, 150); }, floor: (c, w, h) => { for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) { c.fillStyle = (i + k) % 2 ? '#f0ece0' : '#dfe6e0'; c.fillRect(i * 171, k * 171, 169, 169); } }, hemi: [0xf4faff, 0xa0a090, 0.66], sun: [0xfff4e0, 0.42, [2, 5, 5]], key: 0xfff0d8, kI: 0.82, ceil: 0xe8ece8, fr: 0.3 });
{ const g = mktG, P = [0xe8402e, 0xffc02e, 0x3f8fd0, 0x5ab84a, 0xf0862a, 0xb05ac8, 0xff8fb0, 0x2fa8a0], L = [], shelf = (x0, z, len, ry) => { const q = []; const push = (w, h, d, a, y, b, c) => q.push([bx(w, h, d, a, y, b), c]); push(len, 2.0, 0.06, 0, 1.0, -0.2, 0xe4e0d4); for (let r = 0; r < 4; r++) { push(len, 0.045, 0.42, 0, 0.12 + r * 0.5, 0, 0xfaf8f0); push(len, 0.07, 0.015, 0, 0.1 + r * 0.5, 0.215, 0xe8402e); let a = -len / 2 + 0.08, i = 0; while (a < len / 2 - 0.08) { const w = 0.1 + 0.08 * hash(a * 9 + r * 3 + x0), h = 0.2 + 0.16 * hash(a * 5 + r * 7), c = P[Math.floor(hash(Math.floor(a * 2.2) * 3 + r * 5 + x0) * 8)]; if (hash(a * 3 + r) > 0.5) q.push([cy(w * 0.42, w * 0.42, h, a, 0.145 + r * 0.5 + h / 2, 0.05, 12), c]); else push(w * 0.86, h, 0.2, a, 0.145 + r * 0.5 + h / 2, 0.04, c); push(w * 0.6, h * 0.3, 0.012, a, 0.145 + r * 0.5 + h * 0.5, 0.146, 0xfffaf0); a += w + 0.01; i++; } } for (const [ge, c] of q) { ge.rotateY(ry); ge.translate(x0, 0, z); L.push([ge, c]); } };
  shelf(0, -3.15, 3.4, 0); shelf(-1.75, -1.2, 3.6, Math.PI / 2); shelf(1.75, -1.2, 3.6, -Math.PI / 2); M(g, L, 0.55);
  sign(g, 2.2, 0.42, 1100, (c, w, h) => { rr(c, 0, 0, w, h, 40, '#2f8a48'); txt(c, 'GROCERIES', w / 2, h / 2 + 8, 150, '#fff'); }, 0, 2.5, -3.0).name = 'mktSign'; for (const x of [-1, 1]) for (const z of [-2.2, -0.4]) add(rbox(0.9, 0.03, 0.16, 0.01), glow(1.5, 1.5, 1.4), x, 2.95, z, g, false); }
{ const g = dyn('cart'), m = mat(0x9aa4b0, 0.3, 0.6), L = []; for (let i = 0; i <= 8; i++) { const x = -0.36 + i * 0.09; L.push([bx(0.01, 0.36, 0.01, x, 0.72, 0.25), 1]); L.push([bx(0.01, 0.36, 0.01, x, 0.72, -0.25), 1]); } for (let r = 0; r < 4; r++) for (const s of [-1, 1]) { L.push([bx(0.76, 0.012, 0.012, 0, 0.55 + r * 0.115, s * 0.25), 1]); L.push([bx(0.012, 0.012, 0.5, s * 0.38, 0.55 + r * 0.115, 0), 1]); } L.push([bx(0.76, 0.012, 0.5, 0, 0.54, 0), 1], [bx(0.7, 0.02, 0.02, 0, 0.2, 0.22), 1], [bx(0.7, 0.02, 0.02, 0, 0.2, -0.22), 1], [bx(0.02, 0.36, 0.02, -0.34, 0.36, 0.22), 1], [bx(0.02, 0.36, 0.02, -0.34, 0.36, -0.22), 1], [bx(0.02, 0.36, 0.02, 0.34, 0.36, 0.22), 1], [bx(0.02, 0.36, 0.02, 0.34, 0.36, -0.22), 1]); add(mergeGeometries(L.map(([q]) => q)), m, 0, 0, 0, g); add(rbox(0.84, 0.05, 0.04, 0.015), mat(0xe8402e, 0.4), 0, 0.93, 0.26, g); add(rbox(0.84, 0.05, 0.04, 0.015), mat(0xe8402e, 0.4), 0, 0.93, -0.26, g); for (const x of [-0.32, 0.32]) for (const z of [-0.2, 0.2]) { const w = add(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 18), mat(0x23242c, 0.5), x, 0.06, z, g); w.rotation.x = Math.PI / 2; } }
// food that flies into the cart
const food = Array.from({ length: 22 }, (_, i) => { const g = dyn('f' + i), k = i % 7, A = (ge, c, x = 0, y = 0, z = 0, r = 0.5) => add(ge, mat(c, r), x, y, z, g); if (k === 0) { A(new THREE.CapsuleGeometry(0.045, 0.3, 8, 14), 0xd89a4a).rotation.z = 0.5; } else if (k === 1) { A(rbox(0.15, 0.22, 0.09, 0.01), 0xffc02e); A(rbox(0.11, 0.09, 0.092, 0.005), 0xc8202a, 0, 0.02, 0.001); } else if (k === 2) { A(new THREE.SphereGeometry(0.075, 18, 14), 0xe8302a, 0, 0, 0, 0.25); A(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 6), 0x5a3a1a, 0, 0.085, 0); } else if (k === 3) { A(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 18), 0xf8f8ff, 0, 0, 0, 0.3); A(new THREE.CylinderGeometry(0.056, 0.056, 0.08, 18), 0x3f8fd0); A(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 14), 0x3f8fd0, 0, 0.13); } else if (k === 4) { A(new THREE.IcosahedronGeometry(0.095, 1), 0x6ab84a); A(new THREE.CylinderGeometry(0.035, 0.045, 0.1, 12), 0xb8d890, 0, -0.1); } else if (k === 5) { A(rbox(0.3, 0.05, 0.3, 0.01), 0xe8d0a0); A(new THREE.CylinderGeometry(0.12, 0.12, 0.054, 28), 0xe8702a, 0, 0.002); } else { A(new THREE.SphereGeometry(0.11, 20, 16), 0x3f8a3a, 0, 0, 0, 0.4); } return g; });
function fillCart(t, t0, dt, x, z, n = 22) { food.forEach((g, i) => { if (i >= n) return; const q = clamp((t - t0 - i * dt) / 0.42); if (q <= 0) return; const lv = Math.floor(i / 6), ex = x - 0.27 + (i % 6 % 3) * 0.27 + 0.05 * (hash(i) - 0.5), ez = z + (i % 6 < 3 ? -0.1 : 0.1), ey = 0.63 + lv * 0.135, s = i % 2 ? 1 : -1; const e = q * q * 0.4 + q * 0.6; show('f' + i, lerp(x + s * 1.1, ex, e), lerp(1.5 + 0.4 * hash(i * 3), ey, e) + 0.55 * Math.sin(q * Math.PI) * (1 - q * 0.5), lerp(z - 0.5, ez, e), 1.15).rotation.set((1 - q) * 5 + hash(i) * 0.5, hash(i * 3) * 3, (1 - q) * 4 * s + (hash(i * 7) - 0.5) * 0.7); }); }

// ---------- 6. the restaurant, and the burger place ----------
const lampRow = (g, col, em, xs, y = 2.2, z = -2.3) => { for (const x of xs) { add(new THREE.CylinderGeometry(0.006, 0.006, 0.7, 6), mat(0x222222, 0.6), x, y + 0.4, z, g, false); add(new THREE.ConeGeometry(0.19, 0.17, 28, 1, true), mat(col, 0.4, 0.1, { side: THREE.DoubleSide, emissive: em, emissiveIntensity: 0.6 }), x, y, z, g, false); add(new THREE.SphereGeometry(0.05, 12, 10), bulbM, x, y - 0.07, z, g, false); } };
const restG = indoor('rest', { wall: panel('#6a2438', '#3f1624', '#d8a84a'), floor: planks([120, 72, 48], '#3a1c10'), hemi: [0xffe0c8, 0x6a3030, 0.62], sun: [0xffd0a0, 0.4, [3, 4, 5]], key: 0xffdcb0, kI: 1.05, ceil: 0x4a1c2a });
const dinG = indoor('din', { wall: (c, w, h) => { c.fillStyle = '#4ab0b8'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff6e4'; c.fillRect(0, h * 0.6, w, h * 0.4); for (let r = 0; r < 3; r++) for (let i = 0; i < 24; i++) if ((r + i) % 2) { c.fillStyle = '#c8302a'; c.fillRect(i * 43, h * 0.6 + r * 36, 43, 36); } }, floor: (c, w, h) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#fff6e8' : '#c8402e'; c.fillRect(i * 128, k * 128, 127, 127); } }, hemi: [0xfff4e4, 0x9a7060, 0.68], sun: [0xffe8c8, 0.45, [3, 4, 5]], key: 0xffeacc, kI: 0.9, fr: 0.25 });
{ const g = restG; for (const [x, a, b] of [[-1.7, '#e8a04a', '#8a3a2a'], [1.7, '#4a7a9a', '#1f3a4a']]) { add(rbox(0.8, 1.0, 0.05, 0.02), mat(0xd8a84a, 0.35, 0.4), x, 1.85, -3.36, g); add(new THREE.PlaneGeometry(0.68, 0.88), mat(0xffffff, 0.7, 0, { map: canvasTex(340, 440, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, a); s.addColorStop(1, b); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { c.fillStyle = `rgba(255,240,200,${0.12 + 0.1 * hash(i)})`; c.beginPath(); c.ellipse(hash(i * 3) * w, 120 + hash(i * 5) * 260, 90, 26, 0.3, 0, 7); c.fill(); } }) }), x, 1.85, -3.33, g, false); }
  for (const x of [-2.4, 2.4]) { table(g, x, -2.5, 0.5, 0.72, 0xc8303a); posy(g, x, 0.84, -2.5, 1.0, 3, [0xc8203c, 0xe85a6a, 0xfff4ee]); plate(g, x - 0.22, 0.725, -2.3, 0.11); plate(g, x + 0.24, 0.725, -2.35, 0.11); } lampRow(g, 0xe8b04a, 0xa86a1a, [-1.2, 1.2], 2.35, -2.8); }
{ const g = dinG; sign(g, 2.1, 0.62, 1100, (c, w, h) => { rr(c, 8, 8, w - 16, h - 16, 90, '#c8302a'); c.lineWidth = 16; c.strokeStyle = '#ffd98a'; c.beginPath(); c.roundRect(24, 24, w - 48, h - 48, 76); c.stroke(); txt(c, 'BURGERS', w / 2, h / 2 + 10, 200, '#fff6e4'); }, 0, 2.05, -3.34); for (const x of [-2.3, 2.3]) { add(rbox(0.95, 0.9, 0.22, 0.08), mat(0xd8382e, 0.35), x, 0.72, -3.1, g); add(rbox(0.95, 0.18, 0.5, 0.06), mat(0xd8382e, 0.35), x, 0.42, -2.85, g); } lampRow(g, 0xd8382e, 0x8a1a10, [-1.6, 1.6]); }
// one long table with the damage on it (used in both places)
{ const g = dyn('feast'), y = 0.76; add(rbox(2.0, 0.05, 0.8, 0.02), clothM, 0, 0.735, -1.34, g); add(new THREE.PlaneGeometry(2.0, 0.7), mat(0xfff2e4, 0.92, 0, { side: THREE.DoubleSide }), 0, 0.38, -0.95, g); for (let i = 0; i < 11; i++) add(new THREE.BoxGeometry(0.09, 0.7, 0.004), mat(0xc8303a, 0.9), -0.9 + i * 0.18, 0.38, -0.946, g); }
const dish = Array.from({ length: 9 }, (_, i) => { const g = dyn('dish' + i), k = i % 5; plate(g, 0, 0, 0, 0.15); const A = (ge, c, x = 0, yy = 0, z = 0, r = 0.5) => add(ge, mat(c, r), x, yy, z, g);
  if (k === 0) { A(new THREE.CylinderGeometry(0.08, 0.075, 0.03, 24), 0xd8963c, 0, 0.035); A(new THREE.CylinderGeometry(0.086, 0.086, 0.026, 24), 0x5a2e18, 0, 0.062); A(new THREE.CylinderGeometry(0.095, 0.095, 0.01, 10), 0x6ab04a, 0, 0.08); A(rbox(0.15, 0.008, 0.15, 0.003), 0xffc02e, 0, 0.09); A(new THREE.SphereGeometry(0.083, 24, 14, 0, 6.3, 0, 1.57), 0xd8963c, 0, 0.095, 0, 0.4); }
  if (k === 1) { A(new THREE.CylinderGeometry(0.135, 0.135, 0.02, 32), 0xe8b060, 0, 0.025); A(new THREE.CylinderGeometry(0.115, 0.115, 0.022, 32), 0xf0c84a, 0, 0.028); for (let q = 0; q < 6; q++) A(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 14), 0xc8302a, Math.cos(q * 1.05) * 0.07, 0.042, Math.sin(q * 1.05) * 0.07); }
  if (k === 2) for (let q = 0; q < 5; q++) { const x = (q % 3 - 1) * 0.075 + (q > 2 ? 0.037 : 0), z = q > 2 ? 0.05 : -0.04; A(rbox(0.055, 0.035, 0.08, 0.015), 0xfffaf0, x, 0.033, z); A(rbox(0.058, 0.016, 0.085, 0.007), 0xf0703a, x, 0.058, z); }
  if (k === 3) { A(new THREE.SphereGeometry(0.1, 20, 14, 0, 6.3, 0, 1.57), 0xf0d070, 0, 0.015).scale.y = 0.7; for (let q = 0; q < 9; q++) A(new THREE.TorusGeometry(0.05 + 0.035 * hash(q), 0.007, 6, 24), 0xf4dc8a, 0, 0.05 + 0.02 * hash(q * 3), 0).rotation.set(1.57 + (hash(q) - 0.5), hash(q * 5), 0); A(new THREE.SphereGeometry(0.04, 14, 10), 0x8a3a1c, 0, 0.09); A(new THREE.SphereGeometry(0.035, 14, 10), 0x8a3a1c, 0.05, 0.075, 0.03); }
  if (k === 4) { A(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 28), 0xfff0e4, 0, 0.065); A(new THREE.CylinderGeometry(0.102, 0.102, 0.03, 28), 0xe8607a, 0, 0.1); A(new THREE.SphereGeometry(0.026, 12, 10), 0xd8202a, 0, 0.14); } return g; });
function feast(t, t0, dt) { show('feast', 0, 0, 0); dish.forEach((_, i) => { const q = clamp((t - t0 - i * dt) / 0.22); if (q <= 0) return; const x = [-0.7, 0.68, -0.05, -0.38, 0.32, 0.86, -0.88, 0.04, 0.5][i], z = [-1.5, -1.48, -1.55, -1.18, -1.2, -1.14, -1.16, -1.1, -1.55][i]; show('dish' + i, x, 0.76 + 0.35 * (1 - backOut(q)), z, 1.15); }); }
// the calendar of eating out: less than three weeks
const calT = cvTex(1000, 1000);
{ const g = dyn('cal'); add(rbox(1.0, 1.0, 0.04, 0.015), mat(0x7a4a2a, 0.5), 0, 0, -0.025, g); add(new THREE.PlaneGeometry(0.94, 0.94), mat(0xffffff, 0.8, 0, { map: calT.t, emissive: 0xffffff, emissiveMap: calT.t, emissiveIntensity: 0.12 }), 0, 0, 0.001, g, false); }
const drawCal = (n) => calT.draw('w' + n, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = '#c8303a'; c.fillRect(0, 0, w, 210); txt(c, 'EATING OUT', w / 2, 112, 128, '#fff'); for (let i = 0; i < 21; i++) { const x = 40 + (i % 7) * 132, y = 250 + Math.floor(i / 7) * 176; rr(c, x, y, 122, 162, 16, i < n ? '#ffe0a8' : '#f0e8da'); if (i < n) { c.save(); c.translate(x + 61, y + 82); c.lineCap = 'round'; c.strokeStyle = '#c8303a'; c.lineWidth = 12; c.beginPath(); c.moveTo(-24, -52); c.lineTo(-24, 54); c.moveTo(-42, -52); c.lineTo(-42, -20); c.quadraticCurveTo(-24, 2, -6, -20); c.lineTo(-6, -52); c.moveTo(26, 54); c.lineTo(26, -52); c.quadraticCurveTo(48, -20, 26, 6); c.stroke(); c.restore(); } } c.save(); txt(c, 'LESS THAN 3 WEEKS', w / 2, 868, 86, '#2a1c18'); c.restore(); });

// ---------- 7. the town square: people couldn't understand ----------
const sqG = outdoor('sq', { sky: ['#4a94d0', '#8cc8ea', '#f8e4c8'], cloud: 'rgba(255,255,255,0.7)', hills: ['#7a9aa8'], woods: ['#5f9a55', '#6fab60', '#4f8a4a'], ground: ['#b8a890', '#c4b49c', '#a89880'], sand: true, bg: 0x9ad0ea, hemi: [0xeaf2ff, 0xa89880, 0.62], sun: [0xffe2b0, 0.4, [3, 5, 4]], kI: 0.78, pano: 0.75 });
{ const g = sqG; [[-3.6, 0xe8a08a, 3.0], [-2.2, 0xf0d090, 3.6], [-0.75, 0x90b8c8, 3.1], [0.75, 0xd89aa8, 3.8], [2.2, 0xa8c890, 3.2], [3.6, 0xe8b46a, 3.5]].forEach(([x, c, h], i) => { add(rbox(1.42, h, 1.0, 0.03), mat(c, 0.85), x, h / 2, -5.4, g); const L = []; for (let r = 0; r < 2; r++) for (const s of [-1, 1]) { L.push([bx(0.36, 0.52, 0.04, x + s * 0.34, 1.55 + r * 0.85, -4.89), 0xfff6e8]); L.push([bx(0.28, 0.44, 0.05, x + s * 0.34, 1.55 + r * 0.85, -4.885), 0x4a6a8a]); } L.push([bx(1.3, 0.62, 0.05, x, 0.55, -4.89), 0x5a7a8a]); L.push([bx(1.5, 0.12, 1.1, x, h, -5.4), 0xfff6e8]); M(g, L, 0.6); for (let k = 0; k < 7; k++) { const a = add(new THREE.BoxGeometry(0.19, 0.03, 0.42), mat(k % 2 ? 0xfff6e8 : [0xc8402e, 0x2f8a78, 0x3f6fb8][i % 3], 0.8), x - 0.57 + k * 0.19, 1.0, -4.72, g); a.rotation.x = 0.5; } }); tree(g, -2.9, -3.9, 1.0); tree(g, 2.95, -3.9, 1.05); for (const x of [-1.9, 1.9]) { add(new THREE.CylinderGeometry(0.03, 0.05, 2.3, 12), mat(0x2a3432, 0.4), x, 1.15, -3.5, g); add(new THREE.SphereGeometry(0.13, 20, 14), glow(1.4, 1.2, 0.8), x, 2.4, -3.5, g, false); } }
function bubble(name, lines, col = '#fff', ink = '#1a1614', tail = -1) { const g = dyn(name); sign(g, 0.92, 0.46, 920, (c, w, h) => { c.beginPath(); c.roundRect(14, 14, w - 28, h - 110, 90); c.fillStyle = col; c.strokeStyle = '#17110f'; c.lineWidth = 16; c.stroke(); c.beginPath(); c.moveTo(w / 2 + tail * 130 - 44, h - 104); c.lineTo(w / 2 + tail * 190, h - 14); c.lineTo(w / 2 + tail * 130 + 44, h - 104); c.fill(); c.stroke(); c.beginPath(); c.roundRect(14, 14, w - 28, h - 110, 90); c.fill(); lines.forEach(([s, y, z]) => txt(c, s, w / 2, y, z, ink)); }, 0, 0, 0).material = new THREE.MeshBasicMaterial({ map: g.children[0].material.map, alphaTest: 0.4, color: new THREE.Color(0.78, 0.78, 0.78) }); }
bubble('b0', [['WAIT… WHAT?!', 188, 96]], '#fff', '#1a1614', -1); bubble('b1', [['HOW?!', 190, 200]], '#ffd21f', '#1a1614', 1); bubble('b2', [['OVER $100,000', 130, 100], ['A YEAR…?', 252, 116]], '#fff', '#1a1614', 1); bubble('b3', [['MAKE IT', 126, 116], ['MAKE SENSE', 254, 116]], '#ff8a7a', '#1a1614', -1); bubble('b4', [['$81,000?!', 190, 158]], '#fff', '#d8202a', 1);

// ---------- 8. the road out: 23 months ----------
const rdG = outdoor('rd', { sky: ['#5a7ac8', '#f0a890', '#ffe4a8'], cloud: 'rgba(255,226,200,0.7)', disc: [512, 700, 58, 'rgba(255,246,200,0.95)'], hills: ['#a890b0', '#7a9a80'], woods: ['#5a8a55', '#6a9a5a', '#4a7a4a'], ground: ['#6fa84c', '#84bf5a', '#5a923e', '#96cc68'], bg: 0xf8c89a, hemi: [0xffeed8, 0x8aa060, 0.72], sun: [0xffd090, 0.5, [-3, 4, 4]], key: 0xffe0b0, kI: 0.82, pano: 0.85, turn: 0 });
const RD = (i) => V(0.42 * Math.sin(i * 0.42), 0, -1.0 - i * 0.42);      // stone i = month i+1
{ const g = rdG, L = []; for (let i = 0; i < 23; i++) { const p = RD(i), last = i === 22; add(new THREE.CylinderGeometry(0.2, 0.22, 0.07, 28), mat(last ? 0x5ed06a : [0xfff0d8, 0xffe0b0][i % 2], 0.7), p.x, 0.035, p.z, g); const n = add(new THREE.PlaneGeometry(0.33, 0.33), mat(0xffffff, 0.7, 0, { alphaTest: 0.4, map: canvasTex(160, 160, (c) => txt(c, String(i + 1), 80, 86, 112, last ? '#fff' : '#c8502e')) }), p.x, 0.074, p.z, g, false); n.rotation.x = -Math.PI / 2; for (const s of [-1, 1]) for (let k = 0; k < 3; k++) L.push([p.x + s * (0.5 + 0.7 * hash(i * 5 + k * 3 + s)), 0.05 + 0.05 * hash(i + k), p.z + 0.4 * hash(i * 3 + k), 0.035 + 0.02 * hash(k + i), [0xffd21f, 0xff8fb0, 0xffffff, 0xf0862a][(i + k) % 4]]); }
  balls(g, L, 0); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) tree(g, s * (2.2 + 0.5 * hash(i * 3 + s)), -1.5 - i * 1.5, 0.85 + 0.35 * hash(i * 7 + s)); const e = RD(22); arch(g, e.x, e.z - 0.35, 0.85, 1.25, 5, [0xffd21f, 0xfff4ee, 0xff9fb8, 0x8fd0e8]); }
const glowS = dyn('halo'); add(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.55, blending: THREE.AdditiveBlending, map: canvasTex(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 4, 128, 128, 126); g.addColorStop(0, 'rgba(255,226,150,1)'); g.addColorStop(1, 'rgba(255,200,100,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }) }), 0, 0, 0, glowS, false);

{ const g = dyn('stool'); add(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 36), mat(0xb8743e, 0.45), 0, 0.64, 0, g); add(new THREE.CylinderGeometry(0.03, 0.035, 0.62, 14), mat(0x8a5230, 0.5), 0, 0.32, 0, g); add(new THREE.CylinderGeometry(0.13, 0.15, 0.03, 28), mat(0x8a5230, 0.5), 0, 0.015, 0, g); }

// ---------- paper and money in the air ----------
const air = Array.from({ length: 84 }, (_, i) => { const m = add(new THREE.PlaneGeometry(1, 1), billM[i % 3], 0, 0, 0, scene, false); m.castShadow = true; m.visible = false; return m; });
// kind: 'bill' | 'cash' | 'card'; falls from above round (x, z), started at t0; burst = thrown outward from (x, y, z)
function falling(t, kind, t0, o = {}) { const n = o.n ?? 60, W0 = o.w ?? 2.6, x = o.x ?? 0, z = o.z ?? -2.2, D = o.d ?? 1.6; air.forEach((m, i) => { m.visible = false; if (i >= n) return; m.material = kind === 'cash' ? cashM : kind === 'card' ? cardM[i % 4] : billM[i % 3]; const [w, h] = kind === 'cash' ? [0.2, 0.09] : kind === 'card' ? [0.22, 0.139] : [0.15, 0.2];
    if (o.burst) { const q = t - t0; if (q < 0) return; const a = hash(i) * 6.283, v = 0.6 + 1.3 * hash(i * 3), e = 1 - Math.exp(-q * 2.6), y = o.y + (0.7 + 1.2 * hash(i * 7)) * e - 0.55 * q * q; m.visible = y > 0.01; m.position.set(x + Math.cos(a) * v * e, y, z + Math.sin(a) * v * e * 0.6); }
    else { const v = 0.75 + 0.5 * hash(i * 3), T = 3.0 / v, q = (t - t0) - hash(i * 7) * (o.spread ?? 1.4); if (q < 0) return; const u = o.once ? q / T : (q / T) % 1; if (u > 1) return; m.visible = true; m.position.set(x + (hash(i * 11) - 0.5) * W0 + 0.1 * Math.sin(t * 2.4 + i), 3.0 * (1 - u) + 0.02, z + (hash(i * 13) - 0.5) * D); }
    m.scale.set(w, h, 1); m.rotation.set(t * (1.5 + hash(i)) + i, t * (1.2 + hash(i * 5)) + i * 2, i); }); }

// second copies, for shots that need two or more
for (const [a, b] of [['pileA2', 'pileA'], ['cashS2', 'cashS'], ['coin2', 'coin'], ['coin3', 'coin'], ['coin4', 'coin']]) { const g = DYN[b].clone(true); g.visible = false; scene.add(g); DYN[a] = g; }

// ---------- effects ----------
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
const disL = [0xff5aa8, 0x5ac8ff].map((c) => { const l = new THREE.PointLight(c, 0, 6, 1.4); scene.add(l); return l; });
// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value. act(t) shows the props of the shot.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = [];      // "$81" + ",000", "take" + "-home", "debt" + "-free" become one word again
for (const w of RAW) { if (/^(,\d|-)/.test(w[0])) { const p = WORDS.at(-1); p[0] += w[0]; p[2] = w[2]; } else WORDS.push([w[0], w[1], w[2], 'n']); }
const pop = (t, at, d = 0.22) => (t < at ? 0 : backOut(seg(t, at, at + d)));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const K = (id, x, ps, y = -0.13) => [id, x, -1.95, ps, y];      // sitting at the kitchen table
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const num = (name, t, at, x, y, z, s = 1, ry = 0) => show(name, x, y + 0.012 * Math.sin(t * 2.3), z, s * pop(t, at, 0.26), ry + 0.05 * Math.sin(t * 1.6));
const desk = (o = {}) => { if (o.lap !== false) show('laptop', o.lx ?? 0, TY, -1.5, 1); show('mug', 0.74, TY, -1.12, 1, 0.5); show('calc', o.cx ?? 0.44, TY, -1.16, 0.8, -0.12); if (o.piles !== false) { show('pileA', -0.66, TY, -1.2, 1, 0.2); show('pileB', -0.4, TY, -1.1, 0.9, -0.3); show('pileA2', 0.72, TY, -1.5, 1, 0.5); } };
const step = (t, pts) => { let v = pts[0][1]; for (let i = 1; i < pts.length; i++) v = lerp(v, pts[i][1], easeInOut(seg(t, pts[i][0], pts[i][0] + 0.36))); return v; };
const talk = true, bob = true;

const SHOTS = [
  // ================= HOOK
  // "My wife and I make over $100,000 a year,"
  S(0, 'kit', null, mv([0.06, 1.3, 1.0], [-0.03, 1.25, 0.62], [0, 1.1, Z0], 43, [0, 1.1, Z0]), [K('hub', -0.34, (tl, t) => ({ expr: t < 1 ? 'grin' : 'laugh', gaze: 0.4, talk, arms: t > 1.0 ? 'up' : 'hips', bob })), K('wife', 0.34, (tl, t) => ({ expr: 'laugh', gaze: -0.4, arms: 'mug', prop: 'cash', bob }))], { act: (t) => { desk({ lap: false, piles: false }); show('cash', -0.02, TY, -1.34, 0.62 + 0.38 * pop(t, 0.98, 0.3)); num('n100', t, 0.8, 0, 1.79, -1.98, 0.92); } }),
  // "but when we finally sat down"
  S(2.56, 'kit', 'pull', mv([-0.2, 1.5, 1.35], [0.05, 1.42, 0.95], [0, 0.98, -1.8], 44, [0, 1.1, Z0]), [K('hub', -0.36, (tl, t) => ({ expr: 'grin', gaze: 0.5, arms: 'hold', prop: 'bill', bob: t < 3.5 }), (tl, t) => 0.05 - 0.18 * smooth(seg(t, 3.35, 3.6))), K('wife', 0.36, (tl, t) => ({ expr: 'grin', gaze: -0.5, arms: 'hold', prop: 'bill' }), (tl, t) => 0.05 - 0.18 * smooth(seg(t, 3.45, 3.7)))], { act: () => desk({ piles: false }) }),
  // "to combine our finances,"  - his pile and her pile become one
  S(3.78, 'kit', 'push', mv([-0.14, 1.52, -0.12], [0.06, 1.42, -0.36], [0, 0.82, -1.3], 42, [0, 0.8, -1.3], 0.004), [K('hub', -0.36, { expr: 'neutral', gazeY: 1, gaze: 0.6, arms: 'give' }), K('wife', 0.36, { expr: 'neutral', gazeY: 1, gaze: -0.6, arms: 'take' })], { act: (t) => { const k = 0.46 * (1 - smooth(seg(t, 4.0, 4.5))); show('pileA', -0.02 - k, TY, -1.2, 1.25, 0.3 * k); show('pileB', 0.02 + k, TY + (k < 0.12 ? 0.1 * (1 - k / 0.12) : 0), -1.2, 1.25, 0.5 - k); show('mug', 0.8, TY, -1.5, 1, 0.5); } }),
  // "we discovered something absolutely"
  S(4.92, 'kit', 'pull', mv([0.08, 1.26, 0.66], [-0.03, 1.2, 0.3], [0, 1.0, Z0], 40, [0, 1.1, Z0]), [K('hub', -0.33, (tl, t) => ({ expr: t < 5.6 ? 'confused' : 'full0', gaze: 0.5, gazeY: 0.8, arms: 'hold', prop: 'bill' })), K('wife', 0.33, (tl, t) => ({ expr: t < 5.9 ? 'neutral' : 'full0', gaze: -0.5, gazeY: 0.8, arms: t > 5.9 ? 'cover' : 'down' }))], { act: () => desk({ lap: false }), red: (t) => smooth(seg(t, 5.3, 6.3)) }),
  // "terrifying."
  S(6.26, 'kit', 'push', mv([0.0, 1.16, 0.05], [0.02, 1.14, -0.35], [0, 1.02, Z0], 42, [0, 1.05, Z0]), [K('hub', -0.31, { expr: 'scream', arms: 'cheeks', sweat: true }), K('wife', 0.31, { expr: 'scream', arms: 'cheeks' })], { act: () => desk({ lap: false }), red: () => 1, shakeS: 0.5 }),
  // "We were $81,000"  - the debt stands up behind them
  S(7.4, 'liv', 'zoom', mv([0.0, 1.0, 1.9], [0.05, 1.12, 1.55], [0, 1.22, -2.4], 50, [0, 1.2, -2.3]), [P('hub', -0.52, (tl, t) => ({ expr: 'shock', arms: 'cheeks', gazeY: -1, gaze: 0.6, sweat: true }), -1.25), P('wife', 0.52, (tl, t) => ({ expr: 'shock', arms: 'cheeks', gazeY: -1, gaze: -0.6 }), -1.25)], { act: (t) => { monster(t, 0, -1.7 * (1 - easeOut(seg(t, 7.42, 7.95))), -2.5, 1.12, { open: seg(t, 7.7, 8.0), look: [0, -0.7] }); num('n81', t, 7.76, 0, 2.02, -1.95, 0.86); falling(t, 'bill', 7.0, { n: 44, z: -2.2 }); }, dark: 1, red: () => 1, shakeS: 0.7, noSofa: true, noPics: true }),
  // "in debt."
  S(9.1, 'liv', 'pull', mv([-0.1, 1.5, 2.2], [0.1, 1.72, 3.0], [0, 1.12, -2.3], 50, [0, 1.0, -2.2]), [P('hub', -0.55, { expr: 'scream', arms: 'up' }, -1.2), P('wife', 0.55, { expr: 'scream', arms: 'up' }, -1.2)], { act: (t) => { monster(t, 0, 0, -2.5, 1.12 + 0.1 * pop(t, 9.2, 0.3), { open: 1, look: [0, -0.5] }); show('n81d', 0, 2.3, -2.0, 0.86 + 0.14 * pop(t, 9.2, 0.3), 0.04 * Math.sin(t * 3)); falling(t, 'bill', 7.0, { n: 84, z: -1.8, d: 2.6 }); }, dark: 1, red: () => 1, shakeS: 0.5, noSofa: true, noPics: true }),
  // ================= BUILD
  // "We've been married for two years,"  - the photos on the wall
  S(9.98, 'liv', 'push', mv([-0.44, 1.56, -0.95], [0.38, 1.6, -1.15], [-0.36, 1.5, -3.35], 43, [-0.1, 1.62, -3.35], 0.004, [0.42, 1.52, -3.35]), [], {}),
  // "and until recently, we had mostly kept our"
  S(11.3, 'spl', 'pull', mv([0.12, 1.42, 1.7], [-0.04, 1.32, 1.2], [0, 1.12, -2.1], 47, [0, 1.1, -1.95]), [P('hubL', -0.52, { expr: 'grin', gaze: -0.6, arms: 'glass', prop: 'cash', bob }), P('wifeL', 0.52, { expr: 'grin', gaze: 0.6, arms: 'glass', prop: 'cash', bob })], { act: (t) => { show('pigA', -1.0, 0.63, -2.35, 1.2, 0.3); show('pigB', 1.0, 0.63, -2.35, 1.2, -0.3); show('brick', 0, -1.85, 0, 1); } }),
  // "finances separate."  - the wall goes up
  S(12.96, 'spl', 'pull', mv([-0.1, 1.72, 1.5], [0.05, 1.86, 2.0], [0, 0.98, -2.0], 47, [0, 1.1, -1.95]), [P('hubL', -0.55, (tl, t) => ({ expr: t > 13.3 ? 'smug' : 'neutral', gaze: 0, arms: t > 13.3 ? 'cross' : 'down' })), P('wifeL', 0.55, (tl, t) => ({ expr: t > 13.3 ? 'smug' : 'neutral', gaze: 0, arms: t > 13.3 ? 'cross' : 'down' }))], { act: (t) => { show('pigA', -1.0, 0.63, -2.35, 1.2, 0.3); show('pigB', 1.0, 0.63, -2.35, 1.2, -0.3); show('brick', 0, -1.85 * (1 - backOut(seg(t, 13.05, 13.4), 1.1)), 0, 1); } }),
  // "I knew we both had expenses,"
  S(13.86, 'spl', 'whip -1', on(-0.95, -1.8, HA, 2.3, 1.85, 0.1, 37), [P('hubL', -0.95, (tl, t) => ({ expr: 'smug', gaze: 0.4, talk, arms: 'shrug' }), -1.8)], { act: (t) => { show('brick', 0, 0, 0, 1); show('pigA', -1.5, 0.0, -2.2, 1.3, 0.4); } }),
  // "but I had no idea how much"  - he doesn't look behind him
  S(15.06, 'spl', 'pull', mv([-1.02, 1.32, 0.5], [-0.98, 1.4, 0.95], [-0.95, 1.12, -1.9], 44, [-0.95, 1.1, -1.7]), [P('hubL', -0.95, (tl, t) => ({ expr: t < 16.1 ? 'grin' : 'awkward', gaze: t < 16.1 ? 0 : 0.8, talk, arms: 'hips' }), -1.55)], { act: (t) => { show('brick', 0, 0, 0, 1); cardTower(-0.95, -2.45, 0.1 + 0.4 * seg(t, 15.2, 16.6)); } }),
  // "credit card debt had accumulated,"
  S(16.56, 'spl', 'pull', mv([-0.62, 1.12, 1.25], [-0.75, 1.3, 1.65], [-0.9, 1.22, -2.1], 49, [-0.95, 1.2, -2.1]), [P('hubL', -1.0, (tl, t) => ({ expr: t < 17.2 ? 'full0' : 'shock', gaze: 0.9, gazeY: -1, arms: t < 17.2 ? 'down' : 'cheeks', sweat: true }), -1.5)], { act: (t) => { show('brick', 0, 0, 0, 1); cardTower(-0.95, -2.5, 0.5 + 0.5 * seg(t, 16.6, 17.4), 1.08); falling(t, 'card', 16.4, { n: 40, x: -0.95, w: 1.7, z: -2.0, d: 1.0, spread: 1.0 }); }, shakeS: 0.25 }),
  // "so I finally convinced my wife"
  S(18.0, 'kit', 'pull', mv([-0.14, 1.32, 0.95], [0.04, 1.24, 0.58], [0.02, 1.05, Z0], 42, [0, 1.1, Z0]), [K('hub', -0.36, (tl, t) => ({ expr: 'awkward', gaze: 0.9, talk, arms: 'clap', sweat: true })), K('wife', 0.36, (tl, t) => ({ expr: t < 19.0 ? 'bored' : 'squint', gaze: -0.5, arms: 'cross' }), 0.05)], { act: () => desk({}) }),
  // "to sit down"
  S(19.3, 'kit', 'push', on(0.36, Z0, HA - 0.02, 2.0, 1.55, 0.06, 36), [K('wife', 0.36, (tl, t) => ({ expr: t < 19.72 ? 'bored' : 'tired', gaze: -0.3, arms: 'cross' }), (tl, t) => 0.05 - 0.2 * backOut(seg(t, 19.5, 19.74)))], { act: () => desk({ lap: false }) }),
  // "and create a proper budget."  - pencil on paper
  S(19.9, 'kit', 'push', mv([-0.06, 1.86, -0.66], [0.03, 1.74, -0.8], [0, 0.76, -1.17], 40, [0, 0.79, -1.25], 0.003), [], { act: (t) => { show('note', 0, TY, -1.25, 1); noteBudget(seg(t, 19.95, 21.2)); const k = seg(t, 19.95, 21.2), r = Math.min(5, Math.floor(k * 6)), u = k * 6 - r; show('pen', -0.12 + 0.24 * u, TY + 0.026 + 0.004 * Math.abs(Math.sin(t * 40)), -1.37 + r * 0.056, 1).rotation.set(0.35, 0, -0.35); show('calc', 0.42, TY, -1.2, 0.8, -0.15); show('mug', -0.42, TY, -1.42, 1); }, macro: 1 }),
  // "Our combined monthly take-home income was"  - two pay packets meet
  S(21.24, 'kit', 'pull', mv([0.12, 1.34, 0.85], [-0.02, 1.24, 0.45], [0, 1.0, Z0], 43, [0, 1.1, Z0]), [K('hub', -0.35, (tl, t) => ({ expr: 'grin', gaze: 0.6, gazeY: 0.6, talk: t > 21.4, arms: 'clap' })), K('wife', 0.35, (tl, t) => ({ expr: 'grin', gaze: -0.6, gazeY: 0.6, arms: 'clap' }))], { act: (t) => { desk({ lap: false, piles: false }); const k = easeOut(seg(t, 21.45, 21.95)); show('cashS', -0.62 + 0.46 * k, TY, -1.24, 1.0, 0.3); show('cashS2', 0.62 - 0.46 * k, TY, -1.24, 1.0, -0.25); } }),
  // "$9,283."  - the calculator says it
  S(22.7, 'kit', 'push', mv([0.05, 1.68, -0.62], [-0.01, 1.54, -0.8], [0, 0.78, -1.22], 40, [0, 0.79, -1.28], 0.003), [], { act: (t) => { show('calc', 0, TY, -1.25, 1.25, 0); const D = [['9', 22.86], ['2', 23.2], ['8', 23.48], ['3', 23.76]], n = D.filter((d) => t >= d[1]).length; calcShow(['$0', '$9', '$92', '$928', '$9,283'][n]); press(t, D); show('cashS', -0.34, TY, -1.25, 1.2, 1.2); show('cashS2', 0.34, TY, -1.3, 1.2, -1.2); }, macro: 1 }),
  // "That sounds like a pretty comfortable amount of money,"
  S(24.66, 'liv', 'pull', mv([0.14, 1.22, 0.9], [-0.04, 1.2, 0.55], [0, 1.12, -2.1], 45, [0, 1.1, -2.0]), [P('hubL', -0.34, (tl, t) => ({ expr: 'grin', gaze: 0, talk, arms: 'glass', prop: 'cash', shades: t > 25.3 ? Math.max(0.01, backOut(seg(t, 25.3, 25.55))) : 0 }), -2.0), P('wifeL', 0.34, (tl, t) => ({ expr: 'laugh', arms: 'up', bob, shades: t > 25.45 ? Math.max(0.01, backOut(seg(t, 25.45, 25.7))) : 0 }), -2.0)], { act: (t) => { show('cash', 0, 0, -1.45, 1.9); num('n9283', t, 24.75, 0, 1.92, -2.05, 0.88); falling(t, 'cash', 23.2, { n: 60, z: -2.2 }); }, noPics: true }),
  // "right?"  - and the look to camera
  S(26.16, 'liv', 'push', on(-0.05, -2.0, HA + 0.02, 1.85, 1.35, 0.05, 35, 0.0), [P('hubL', -0.05, (tl, t) => ({ expr: t < 26.55 ? 'grin' : 'awkward', gaze: t < 26.55 ? 0 : 0.6, talk: t < 26.6, arms: 'glass', prop: 'cash', shades: 1, shadesY: 66 * smooth(seg(t, 26.3, 26.5)) }), -2.0)], { act: (t) => falling(t, 'cash', 23.2, { n: 24, z: -2.7, d: 0.8 }) }),
  // "Well, apparently, we had managed to turn"
  S(26.84, 'liv', 'pull', mv([-0.12, 1.42, 1.75], [0.05, 1.32, 1.3], [0, 0.98, -1.9], 46, [0, 1.0, -1.9]), [P('hubL', -0.62, (tl, t) => ({ expr: 'awkward', gaze: 0.6, gazeY: 0.6, talk, arms: 'point' }), -1.9), P('wifeL', 0.62, (tl, t) => ({ expr: 'confused', gaze: -0.6, gazeY: 0.6, arms: 'hips' }), -1.9)], { act: (t) => { show('cash', 0, 0, -1.9, 2.3 * (1 + 0.05 * Math.sin(t * 9) * seg(t, 27.3, 28.4))); num('n9283', t, 26.5, 0, 1.72, -2.2, 0.68); }, noSofa: true, noPics: true }),
  // "that income into a"  - the pile starts to shake
  S(28.7, 'liv', 'push', mv([0.06, 0.95, 0.15], [-0.02, 0.8, -0.15], [0, 0.42, -1.9], 46, [0, 0.4, -1.9]), [], { act: (t) => { const k = seg(t, 28.8, 29.66); show('cash', 0.03 * k * Math.sin(t * 60), 0, -1.9, 2.3 * (1 + 0.12 * k * Math.sin(t * 34)), 0.05 * k * Math.sin(t * 47)); }, red: (t) => seg(t, 28.9, 29.66), noSofa: true, shakeS: 0.4 }),
  // "financial disaster."  - it was the debt all along
  S(29.66, 'liv', 'zoom', mv([0.0, 0.98, 1.0], [0.04, 1.16, 1.5], [0, 1.0, -2.0], 48, [0, 1.0, -1.9]), [P('hubL', -0.86, { expr: 'scream', arms: 'up' }, -2.2), P('wifeL', 0.86, { expr: 'scream', arms: 'up' }, -2.2)], { act: (t) => { monster(t, 0, 0, -1.95, 1.0 * (0.5 + 0.5 * pop(t, 29.66, 0.3)), { open: 1, look: [0, 0] }); falling(t, 'cash', 29.66, { burst: true, y: 0.5, z: -1.7, n: 70 }); }, dark: 0.6, red: () => 0.8, noSofa: true, shakeS: 0.8 }),
  // ---- "We owed money on"  "credit cards, student loans, a car loan, and even taxes."  - one move along the four of them
  S(30.96, 'hal', 'pull', mv([0, 1.36, 0.45], [0.04, 1.3, 0.05], [0, 1.12, -2.2], 44, [0, 1.1, -2.2], 0.005), [P('hubL', -1.36, (tl, t) => ({ expr: 'awkward', gaze: 0.8, talk, arms: 'point', sweat: true }), -2.1), P('wifeL', -1.98, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'cover' }), -2.2)], { pan: (t) => step(t, [[0, -1.67], [31.4, HX4[0]], [32.3, HX4[1]], [33.02, HX4[2]], [33.86, HX4[3]]]), act: (t) => { [31.62, 32.48, 33.2, 34.06].forEach((a, i) => { const k = pop(t, a, 0.28); show('d' + i, HX4[i], 0.75, -2.2, 1.12 * k, 0.5 * Math.sin(t * 1.3 + i) * 0.5); show('p' + i, HX4[i], 1.76, -2.05, 0.82 * k); }); } }),
  // "Our minimum monthly debt payments alone"  - feeding time
  S(34.94, 'liv', 'pull', mv([-0.14, 1.34, 2.15], [0.0, 1.28, 1.8], [-0.04, 0.98, -2.1], 46, [0.1, 1.0, -2.0]), [P('hubL', -0.66, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'give' }), -1.85)], { act: (t) => { const c = [35.35, 35.95], op = Math.max(...c.map((a) => clamp(1 - Math.abs(t - a + 0.12) / 0.22))); monster(t, 0.36, 0, -2.2, 0.96, { open: 0.25 + 0.75 * op, look: [-0.6, -0.3], sq: 0.05 * Math.max(...c.map((a) => spring(t, a, 5, 9))), arm: 0.35 }); c.forEach((a, i) => { const q = seg(t, a - 0.45, a); if (q > 0 && q < 1) show(i ? 'cashS2' : 'cashS', lerp(-0.42, 0.34, q), 0.85 + 0.5 * Math.sin(q * Math.PI) - 0.28 * q, lerp(-1.7, -1.72, q), 1.1, q * 4, q * 3); }); }, noSofa: true }),
  // "were almost $2,000."
  S(36.5, 'liv', 'push', mv([0.1, 1.3, 1.65], [-0.02, 1.24, 1.25], [0, 1.16, -2.0], 45, [0, 1.1, -2.0]), [], { act: (t) => { monster(t, 0, 0, -2.2, 1.0, { open: t > 37.2 ? 0.9 : 0.4, look: [0, t > 37.0 ? -0.7 : 0], sq: 0.06 * spring(t, 37.2, 4, 6), arm: 0.9 }); num('n2000', t, 36.98, 0, 1.9, -1.8, 0.86); falling(t, 'cash', 37.2, { burst: true, y: 0.9, z: -1.9, n: 34 }); }, noSofa: true, noPics: true }),
  // "But the biggest shock came"
  S(38.32, 'kit', 'pull', on(-0.05, Z0, HA - 0.1, 2.25, 1.7, 0.1, 36), [K('hub', -0.05, (tl, t) => ({ expr: t < 38.95 ? 'confused' : 'shock', gazeY: 0.9, gaze: 0, arms: t < 38.95 ? 'hold' : 'cheeks', prop: t < 38.95 ? 'bill' : null }))], { act: () => desk({ lap: false }) }),
  // "when we looked at our everyday spending."  - the receipt rolls out to our feet
  S(39.4, 'kit', 'pull', mv([-0.16, 1.62, 1.5], [0.04, 1.5, 1.9], [0, 0.8, -1.3], 48, [0, 0.9, -1.6]), [K('hub', -0.4, { expr: 'shock', gazeY: 1, gaze: 0.5, arms: 'cheeks', sweat: true }), K('wife', 0.4, { expr: 'shock', gazeY: 1, gaze: -0.5, arms: 'cover' })], { act: (t) => { desk({ lap: false, piles: false }); receipt(0.12 + 0.88 * easeInOut(seg(t, 39.6, 40.7))); } }),
  // "We were spending around $1,200"
  S(41.0, 'mkt', 'pull', mv([0.14, 1.4, 1.25], [-0.03, 1.32, 0.9], [0, 1.1, -1.9], 46, [0, 1.1, -1.8]), [P('hubM', -0.4, (tl, t) => ({ expr: 'laugh', gaze: 0.4, gazeY: 0.5, arms: 'up', bob })), P('wifeM', 0.4, (tl, t) => ({ expr: 'grin', gaze: -0.4, gazeY: 0.5, arms: 'up', bob }))], { act: (t) => { show('cart', 0, 0, -1.4, 1); fillCart(t, 40.7, 0.1, 0, -1.4); num('n1200', t, 41.66, 0, 1.94, -2.0, 0.84); } }),
  // "a month on food,"
  S(42.76, 'mkt', 'push', mv([-0.3, 1.5, 0.2], [-0.06, 1.38, -0.05], [0, 0.82, -1.45], 45, [0, 0.8, -1.4], 0.004), [P('hubM', -0.42, { expr: 'grin', gaze: 0.6, gazeY: 1, arms: 'clap' }), P('wifeM', 0.42, { expr: 'laugh', gaze: -0.6, gazeY: 1, arms: 'clap' })], { act: (t) => { show('cart', 0, 0, -1.4, 1, 0, 0.02 * Math.sin(t * 13)); fillCart(t, 40.7, 0.1, 0, -1.4); } }),
  // "had hundreds in personal expenses,"  - parcels, for both of them
  S(43.92, 'liv', 'pull', mv([-0.14, 1.42, 1.5], [0.05, 1.32, 1.1], [0, 1.02, -1.9], 46, [0, 1.05, -1.9]), [P('hubL', -0.4, (tl, t) => ({ expr: t < 45.1 ? 'laugh' : 'awkward', gaze: 0.4, arms: t < 45.1 ? 'up' : 'shrug', bob: t < 45.1 })), P('wifeL', 0.4, (tl, t) => ({ expr: t < 45.2 ? 'laugh' : 'awkward', gaze: -0.4, arms: t < 45.2 ? 'up' : 'shrug', bob: t < 45.2 }))], { act: (t) => { const Q = [[-0.78, 0, -1.5], [0.8, 0, -1.55], [-0.2, 0, -1.3], [0.36, 0, -1.28], [-0.76, 1, -1.5], [0.8, 1, -1.55], [0.08, 1, -1.32], [-0.8, 2, -1.5], [0.8, 2, -1.55]], b = [0, 1, 2, 3, 4, 5, 6, 7, 8]; b.forEach((i) => { const [x, lv, z] = Q[i], q = clamp((t - 43.95 - i * 0.14) / 0.26); if (q <= 0) return; let y = 0; for (let j = 0; j < i; j++) if (Q[j][0] === x || (i === 6 && j === 3)) y += boxes[j].h0; show('box' + i, x, y + 2.4 * (1 - q * q), z, 1, 0.3 * (hash(i) - 0.5)); void lv; }); }, noSofa: true }),
  // "and had already spent more than $1,000"
  S(45.66, 'rest', 'pull', mv([0.14, 1.38, 1.05], [-0.03, 1.3, 0.7], [0, 1.1, Z0], 44, [0, 1.1, Z0]), [K('hubR', -0.35, (tl, t) => ({ expr: t < 46.7 ? 'grin' : 'full', gaze: 0.4, arms: 'mug', prop: 'fork', bob })), K('wifeR', 0.35, (tl, t) => ({ expr: 'laugh', gaze: -0.4, arms: 'glass', prop: 'juice', bob }))], { act: (t) => { feast(t, 45.5, 0.12); num('n1000', t, 46.6, 0, 1.86, -2.0, 0.84); } }),
  // "eating at restaurants"
  S(47.36, 'din', 'push', mv([-0.1, 1.24, 0.35], [0.05, 1.2, 0.05], [0, 0.99, Z0], 44, [0, 1.1, Z0]), [K('hubM', -0.34, { expr: 'full', gaze: 0.4, arms: 'mug', prop: 'burger', bob }), K('wifeM', 0.34, { expr: 'full', gaze: -0.4, arms: 'mug', prop: 'burger', bob })], { act: (t) => { feast(t, 45, 0.02); } }),
  // "in less than three weeks."
  S(48.36, 'din', 'pull', mv([-0.14, 1.46, 0.75], [0.05, 1.4, 0.4], [0, 1.3, -1.6], 44, [0, 1.42, -1.6], 0.004), [], { act: (t) => { show('cal', 0, 1.5, -1.6, 0.86, 0.05 * Math.sin(t * 2)); drawCal(Math.min(19, Math.max(3, Math.floor((t - 48.36) / 0.055)))); } }),
  // "We also had savings and investments,"  - very small, very proud
  S(49.68, 'spl', 'pull', mv([-0.12, 1.32, 1.0], [0.04, 1.24, 0.62], [0, 1.02, Z0], 43, [0, 1.1, Z0]), [P('hubL', -0.36, (tl, t) => ({ expr: 'grin', gaze: 0.6, gazeY: 0.5, arms: 'serve', talk })), P('wifeL', 0.36, (tl, t) => ({ expr: 'grin', gaze: -0.6, gazeY: 0.5, arms: 'serve' }))], { act: (t) => { const j = Math.abs(Math.sin(t * 7)) * 0.03; show('pigA', -0.36, 0.77 + j, -1.66, 0.8, 0.3); show('pigB', 0.36, 0.77 + 0.03 - j, -1.66, 0.8, -0.3); [50.2, 50.5, 50.8, 51.05].forEach((a, i) => { const q = seg(t, a - 0.35, a); if (q > 0 && q < 1) { const g = i ? (i === 1 ? 'coin2' : i === 2 ? 'coin3' : 'coin4') : 'coin'; show(g, i % 2 ? 0.36 : -0.36, 1.65 - 0.62 * q * q, -1.6, 1, t * 9); } }); } }),
  // "but clearly, we weren't managing"  - the debt sits between them, eating the savings
  S(51.36, 'liv', 'push', mv([0.14, 1.3, 1.35], [-0.03, 1.22, 0.95], [0, 1.0, -2.3], 46, [0, 1.0, -2.3]), [P('hubL', -0.7, (tl, t) => ({ expr: 'tired', gaze: 0.7, arms: 'hold' }), -1.95, -0.1), P('wifeL', 0.7, (tl, t) => ({ expr: 'bored', gaze: -0.7, arms: 'cross' }), -1.95, -0.1)], { act: (t) => { monster(t, 0, 0.3, -2.4, 0.74, { open: 0.4 + 0.5 * Math.abs(Math.sin(t * 8)), look: [0.4 * Math.sin(t * 2), 0.3], arm: 0.45 }); show('pigA', -0.36, 1.0, -2.1, 0.62, 0.3, 0.2 * Math.sin(t * 16)); show('pigB', 0.36, 1.0, -2.1, 0.62, -0.3, -0.2 * Math.sin(t * 16 + 1)); } }),
  // "our money properly."
  S(52.5, 'liv', 'push', mv([0.05, 1.12, -0.4], [-0.02, 1.08, -0.75], [0, 0.94, -2.4], 42, [0, 0.95, -2.3]), [P('hubL', -0.7, { expr: 'tired', gaze: 0.7, arms: 'hold' }, -1.95, -0.1), P('wifeL', 0.7, { expr: 'bored', gaze: -0.7, arms: 'cross' }, -1.95, -0.1)], { act: (t) => { monster(t, 0, 0.3, -2.4, 0.74, { open: 0.5 + 0.5 * Math.abs(Math.sin(t * 11)), look: [0, 0.5], arm: 0.45, sq: 0.05 * spring(t, 52.7, 5, 6) }); falling(t, 'cash', 52.5, { burst: true, y: 1.0, z: -2.0, n: 22 }); } }),
  // "People couldn't understand"
  S(53.36, 'sq', 'pull', mv([-0.3, 1.42, 1.55], [0.1, 1.36, 1.2], [0, 1.2, -2.0], 47, [0, 1.15, -2.0]), [P('c1', -0.66, { expr: 'shock', gaze: 0.5, arms: 'cover' }, -1.9), P('c3', 0.0, { expr: 'confused', gaze: 0, arms: 'shrug', bob }, -2.1), P('c6', 0.66, { expr: 'squint', gaze: -0.5, arms: 'cross' }, -1.9), P('c2', -1.05, { expr: 'shock', gaze: 0.5, arms: 'cheeks' }, -2.7), P('c4', 0.36, { expr: 'shock', gaze: 0, arms: 'cover' }, -2.8), P('c5', 1.1, { expr: 'confused', gaze: -0.5, arms: 'shrug' }, -2.7)], { act: (t) => { num('b0', t, 53.7, -0.44, 1.98, -1.75, 0.76); num('b1', t, 54.0, 0.52, 1.88, -1.7, 0.62); } }),
  // "how two adults earning that much money"
  S(54.52, 'sq', 'whip 1', mv([-0.12, 1.32, 1.05], [0.04, 1.26, 0.7], [0, 1.06, Z0], 43, [0, 1.1, Z0]), [P('hubL', -0.35, (tl, t) => ({ expr: 'awkward', gaze: t % 0.9 < 0.45 ? 0.8 : -0.8, arms: 'shrug', sweat: true })), P('wifeL', 0.35, (tl, t) => ({ expr: 'awkward', gaze: t % 1.1 < 0.5 ? -0.8 : 0.8, arms: 'hold' }))], { act: (t) => num('b2', t, 55.1, 0.0, 1.92, -1.85, 0.98) }),
  // "had managed to accumulate so much debt"  - look up
  S(56.02, 'sq', 'pull', mv([0.1, 1.05, 1.75], [-0.04, 1.2, 2.2], [0, 1.24, -2.3], 49, [0, 1.2, -2.2]), [P('hubL', -0.52, (tl, t) => ({ expr: 'awkward', gaze: 0.5, gazeY: -1, arms: 'cover', sweat: true }), -1.3), P('wifeL', 0.52, (tl, t) => ({ expr: 'awkward', gaze: -0.5, gazeY: -1, arms: 'cover' }), -1.3), P('c2', -1.3, { expr: 'shock', arms: 'cheeks', gaze: 1 }, -2.0), P('c6', 1.3, { expr: 'shock', arms: 'cheeks', gaze: -1 }, -2.0)], { act: (t) => { monster(t, 0, -1.8 * (1 - easeOut(seg(t, 56.1, 56.8))), -2.6, 1.15 + 0.1 * seg(t, 56.8, 57.9), { open: 0.9, look: [0.5 * Math.sin(t * 3), -0.6] }); num('b4', t, 57.3, 0.42, 2.12, -1.9, 0.8); }, shakeS: 0.25 }),
  // "while still spending hundreds"
  S(57.96, 'liv', 'pull', mv([-0.16, 1.42, 2.4], [0.05, 1.36, 2.0], [0, 1.0, -2.0], 48, [0, 1.05, -2.0]), [P('hubL', -0.34, (tl, t) => ({ expr: 'laugh', gaze: -0.4, arms: 'dance', bob, hat: 1 }), -1.75), P('wifeL', 0.36, (tl, t) => ({ expr: 'laugh', gaze: 0.4, arms: 'up', bob, shades: 1 }), -1.75)], { act: (t) => { show('junk', 0, 0, 0, 1); }, noSofa: true, conf: 58.0 }),
  // "on unnecessary things."
  S(59.16, 'liv', 'push', on(-0.2, -1.75, HA + 0.02, 2.5, 2.05, 0.08, 38), [P('hubL', -0.32, (tl, t) => ({ expr: t < 59.75 ? 'laugh' : 'full0', gaze: 0, arms: t < 59.75 ? 'dance' : 'down', bob: t < 59.75, hat: 1 }), -1.75), P('wifeL', 0.38, (tl, t) => ({ expr: t < 59.75 ? 'laugh' : 'neutral', arms: t < 59.75 ? 'up' : 'down', shades: 1, shadesY: 60 * smooth(seg(t, 59.8, 60.0)) }), -2.05)], { act: () => show('junk', 0, 0, 0, 1), noSofa: true, conf: 58.0 }),
  // ================= EXPLANATION
  // "But one detail"  - quiet; one light comes on
  S(60.52, 'kit', 'push', on(0, Z0, HA - 0.12, 2.3, 1.75, 0.08, 36), [K('hub', 0, (tl, t) => ({ expr: t < 61.35 ? 'squint' : 'shock', gazeY: t < 61.35 ? 1 : -0.6, arms: t < 61.35 ? 'eat' : 'raise', prop: t < 61.35 ? null : 'pencil' }))], { act: (t) => { desk({ lap: false }); num('bulb', t, 61.32, 0.23, 1.46, -1.9, 0.85); } }),
  // "actually did the math."
  S(61.72, 'kit', 'push', mv([-0.06, 1.66, -0.64], [0.02, 1.52, -0.8], [0, 0.78, -1.22], 40, [0, 0.79, -1.28], 0.003), [], { act: (t) => { show('calc', 0, TY, -1.25, 1.25, 0); const D = [['8', 61.8], ['1', 61.92], ['−', 62.04], ['=', 62.2]]; (t < 62.2 ? calcShow('$81,000') : calcShow('IT WORKS!', '#0a7a30', 102)); press(t, D); show('note', -0.46, TY, -1.3, 0.8, 0.2); noteCut(0); show('mug', 0.38, TY, -1.42, 1); }, macro: 1, stars: [0, 0.95, -1.36, 62.2], starS: 0.4 }),
  // "We noticed that if we changed our"
  S(62.74, 'kit', 'pull', mv([0.1, 1.28, 0.8], [-0.03, 1.22, 0.4], [0, 1.02, Z0], 42, [0, 1.1, Z0]), [K('hub', -0.34, (tl, t) => ({ expr: 'grin', gaze: 0.7, talk, arms: 'raise', prop: 'pencil' })), K('wife', 0.34, (tl, t) => ({ expr: t < 63.4 ? 'confused' : 'grin', gaze: -0.6, arms: t < 63.4 ? 'eat' : 'clap' }))], { act: () => desk({ lap: false }) }),
  // "spending habits,"
  S(63.7, 'kit', 'push', mv([-0.05, 1.86, -0.66], [0.03, 1.76, -0.8], [0, 0.76, -1.17], 40, [0, 0.79, -1.25], 0.003), [], { act: (t) => { show('note', 0, TY, -1.25, 1); const k = seg(t, 63.76, 64.62); noteCut(k); const r = Math.min(2, Math.floor(k * 3.6)), u = clamp(k * 3.6 - r); show('pen', -0.15 + 0.33 * u, TY + 0.026, -1.36 + r * 0.075, 1).rotation.set(0.35, 0, -0.35); show('mug', -0.42, TY, -1.42, 1); show('calc', 0.42, TY, -1.2, 0.8, -0.15); }, macro: 1 }),
  // "we could potentially become completely debt-free"  - the road
  S(64.8, 'rd', 'pull', mv([-0.16, 1.3, 1.9], [0.06, 1.42, 1.5], [0, 1.02, -1.6], 47, [0, 1.05, -1.2]), [P('hubL', -0.62, (tl, t) => ({ expr: 'grin', gaze: 0.5, talk, arms: t > 65.6 ? 'up' : 'point' }), -0.95), P('wifeL', 0.62, (tl, t) => ({ expr: 'grin', gaze: -0.5, arms: t > 65.6 ? 'up' : 'clap', bob }), -0.95)], { act: (t) => { monster(t, 0, 0, -2.5, 1.0, { open: 0.3, look: [0, -0.6], mad: t > 65.6 ? -1 : 1, arm: t > 65.6 ? 0.1 : 0.9 }); num('nfree', t, 65.6, 0, 1.9, -1.4, 0.8); } }),
  // "in around 23 months,"  - every month it gets smaller
  S(66.5, 'rd', 'push', mv([0.1, 1.25, 0.9], [0.0, 1.15, -7.7], [0, 0.7, -2.2], 50, [0, 0.8, -2.2], 0.004, [0, 0.98, -11.0]), [P('hubL', -0.42, { expr: 'laugh', arms: 'up', bob }, -10.35), P('wifeL', 0.42, { expr: 'laugh', arms: 'up', bob }, -10.35)], { act: (t) => { const k = seg(t, 66.5, 67.66), m = Math.min(21, 1.6 + 20.4 * k), i = Math.floor(m), f = m - i, p = RD(i).lerp(RD(i + 1), f); monster(t, p.x * (1 - k * 0.3), 0.07 + 0.2 * Math.abs(Math.sin(k * 6 * Math.PI)) * (1 - 0.6 * k), p.z, lerp(1.0, 0.13, k), { mad: -1, look: [0, -0.4], arm: 0.6 }); num('n23', t, 66.95, 0, 1.92, -10.2, 1.12); }, conf23: 67.5 }),
  // ================= PAYOFF
  // "and suddenly, our $81,000 disaster"  - it shrinks in front of them
  S(68.0, 'liv', 'pull', mv([0.14, 1.34, 1.45], [-0.03, 1.22, 1.0], [0, 0.98, -1.8], 46, [0, 1.0, -1.8]), [P('hubL', -0.64, (tl, t) => ({ expr: t < 69.6 ? 'squint' : 'grin', gaze: 0.7, gazeY: 0.5, arms: 'hips' }), -1.7), P('wifeL', 0.64, (tl, t) => ({ expr: t < 69.6 ? 'squint' : 'laugh', gaze: -0.7, gazeY: 0.5, arms: t < 69.6 ? 'cross' : 'clap' }), -1.7)], { act: (t) => { const k = smooth(seg(t, 68.95, 70.0)), s = lerp(0.84, 0.24, k) + 0.02 * Math.sin(t * 26) * seg(t, 68.9, 69.1) * (1 - k); monster(t, 0, 0, -1.9, s, { mad: t < 69.0 ? 1 : -1, open: 0.5, look: [0, -0.5 * k], arm: 0.8 - 0.4 * k }); show('n81', 0, lerp(1.86, 0.66, k), -1.75, lerp(0.74, 0.3, k) * pop(t, 68.7, 0.24), 0.05 * Math.sin(t * 2)); }, noSofa: true, noPics: true }),
  // "didn't seem impossible to fix."
  S(70.12, 'liv', 'push', mv([0.12, 1.0, 0.5], [0.0, 1.14, 0.3], [0, 0.84, -1.7], 44, [0, 0.9, -1.7], 0.005, [0, 0.96, -1.8]), [P('hubL', -0.42, (tl, t) => ({ expr: t > 71.1 ? 'grin' : 'laugh', gaze: t > 71.1 ? 0 : 0.6, gazeY: t > 71.1 ? 0 : 1, arms: t > 71.1 ? 'guns' : 'hips' })), P('wifeL', 0.42, (tl, t) => ({ expr: 'laugh', gaze: -0.4, arms: t > 71.1 ? 'up' : 'clap', bob: t > 71.1 }))], { act: (t) => { show('stool', 0, 0, -1.6); monster(t, 0, 0.655 + 0.04 * Math.abs(Math.sin(t * 9)), -1.6, 0.25, { mad: -1, look: [0.6 * Math.sin(t * 5), 0.6], arm: 0.9, wob: 2 }); }, noSofa: true, conf: 70.95, stars: [0, 1.15, -1.7, 71.1] }),
];
export const total = 72.4;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || s.pan || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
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
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  for (const k in DYN) DYN[k].visible = false; for (const m of air) m.visible = false;
  sofaG.visible = !s.noSofa; wallG.visible = !s.noPics; SETS.mkt.g.getObjectByName('mktSign').visible = s.at !== 41.0;
  if (s.act) s.act(t);
  confetti.forEach((m, i) => { const at = s.conf ?? s.conf23, zz = s.conf23 !== undefined ? -8.2 : 0, q = at !== undefined ? t - at - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), zz - 2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1, k0 = s.starS ?? 1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = k0 * (0.28 + 0.34 * easeOut(clamp(q / 0.6))); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(k0 * Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  for (const m of puffs) m.visible = false; for (const m of qMarks) m.visible = false;
}

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0), keyP = V(0, 0, 0);
const focusV = V(0, 0, 0);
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
  const E = SETS[s.set], red = s.red ? s.red(t) : 0, dark = Math.max(s.dark ?? 0, 0.45 * red), dim = 1 - 0.55 * dark, f = focusV.copy(s.cam.focus), macro = !!s.macro; f.x += s.pan ? s.pan(t) : 0; if (s.set === 'rd') f.z = lerp(f.z, s.cam.lookB ? -10.3 : f.z, u);
  disL.forEach((l, i) => { l.intensity = 5.5 * red; l.color.set(0xff3020); l.position.set((i ? 1 : -1) * 1.5, 0.7, f.z + 0.9); }); livWin.forEach((m) => m.color.setRGB(...(s.dark ? [0.16, 0.14, 0.3] : [0.9, 0.9, 0.9])));
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim;
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * dim; sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (1 - 0.3 * dark);
  return u;
}
function drawPeople(t, s) {
  for (const id in posed) { const p = people[id]; drawChar(p.ctx, CAST[id], { t, blinkSeed: hash(id.length * 3.3 + id.charCodeAt(id.length - 1)) * 5, ...posed[id] }); p.tex.needsUpdate = true; }
}
function shoot(t, s, u, k, n) {
  const p = easeInOut(u) * 0.55 + u * 0.45, c = s.cam;      // never fully at rest at the ends: the cut takes over a moving camera
  eye.copy(c.a).lerp(c.b, p); lookV.copy(c.look); if (c.lookB) lookV.lerp(c.lookB, p);
  if (s.pan) { const px = s.pan(t); eye.x += px; lookV.x += px; }
  const near = s.macro ? 0.25 : eye.distanceTo(c.focus) < 1.0 ? 0.25 : 1; eye.x += 0.004 * Math.sin(t * 1.3) * near; eye.y += 0.003 * Math.sin(t * 1.7 + 1) * near;
  if (s.shakeS) { const e = 0.012 * s.shakeS; eye.x += e * Math.sin(t * 47); eye.y += e * Math.sin(t * 61 + 1); lookV.y += e * 0.7 * Math.sin(t * 53 + 2); }
  const tr = transAt(s, t); camera.fov = c.fov * tr.fov;
  if (tr.push) { const fw = lookV.clone().sub(eye).normalize(); eye.addScaledVector(fw, tr.push); lookV.addScaledVector(fw, tr.push); }
  camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(lookV); if (tr.yaw) camera.rotateY(-tr.yaw);
  camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  if (n === 1) return;
  const F = eye.distanceTo(focusV), a = Math.sqrt(halton(k + 1, 2)) * c.ap, b = halton(k + 1, 3) * Math.PI * 2, lx = Math.cos(b) * a, ly = Math.sin(b) * a;
  right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
  camera.position.addScaledVector(right, lx).addScaledVector(up, ly); camera.updateMatrixWorld();
  const e = camera.projectionMatrix.elements, jx = halton(k + 1, 5) - 0.5, jy = halton(k + 1, 7) - 0.5;
  e[8] += -e[0] * lx / F + 2 * jx / W; e[9] += -e[5] * ly / F + 2 * jy / H;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
function jitterKey(s, k, n) { const j = n > 1 ? 0.3 : 0; key.position.set(keyP.x + (halton(k + 1, 11) - 0.5) * j, keyP.y, keyP.z + (halton(k + 1, 13) - 0.5) * j); }

// ---------- captions: 1-3 words at a time from the real word timings, each word pops in as it is spoken ----------
const KEYWORDS = new Set(['make', 'wife', 'finally', 'combine', 'finances', 'absolutely', 'terrifying', 'debt', 'married', 'years', 'separate', 'expenses', 'idea', 'credit', 'accumulated', 'convinced', 'budget', 'proper', 'combined', 'income', 'comfortable', 'money', 'right', 'apparently', 'managed', 'disaster', 'owed', 'cards', 'student', 'loans', 'car', 'taxes', 'minimum', 'payments', 'biggest', 'shock', 'everyday', 'spending', 'month', 'food', 'hundreds', 'personal', 'restaurants', 'weeks', 'savings', 'investments', 'clearly', 'properly', 'people', 'understand', 'adults', 'earning', 'accumulate', 'unnecessary', 'things', 'detail', 'math', 'noticed', 'changed', 'habits', 'potentially', 'completely', 'debt-free', 'months', 'suddenly', 'impossible', 'fix', 'take-home']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'-]/g, ''); w.hi = w[0][0] === '$' || w[0] === '23' || (!hit && !c.some((q) => q[0][0] === '$' || q[0] === '23') && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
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
