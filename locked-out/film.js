// "Locked out" - 2D code-drawn characters in six small 3D worlds.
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
num3d('hired', [['HIRED!', 230, '#1fd043']], 1.1);
num3d('running', [['24 / 7', 230, '#ffc400']], 0.78);

// ---------- 1. the donut shop, and THE SYSTEM: one machine that runs everything ----------
const checks = (a, b) => (c) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? a : b; c.fillRect(i * 128, k * 128, 127, 127); } };
const shopG = indoor('shop', { h: 3.7, wall: (c, w, h) => { c.fillStyle = '#d98aa0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i += 2) { c.fillStyle = '#e39db0'; c.fillRect(i * 64, 0, 64, h); } c.fillStyle = '#7a3a4e'; c.fillRect(0, h * 0.7, w, h * 0.3); c.fillStyle = '#f7e3cf'; c.fillRect(0, h * 0.7 - 12, w, 20); c.fillRect(0, h - 30, w, 30); }, floor: checks('#f2e2d0', '#6b4450'), hemi: [0xfff0e4, 0x9a6070, 0.6], sun: [0xffe0c0, 0.4, [3, 5, 5]], key: 0xffe4c4, kI: 1.0, ceil: 0xf3dcd2, env: 0.18 });
const MZ = -2.95, brass = 0xd89a3a, teal = 0x258f8a, tealD = 0x176460;
{ const g = shopG; add(rbox(1.5, 2.05, 0.8, 0.12), mat(teal, 0.38, 0.1), 0, 1.16, MZ, g); add(rbox(1.72, 0.18, 0.98, 0.05), mat(0x3a2a34, 0.6), 0, 0.09, MZ, g); add(rbox(1.62, 0.12, 0.9, 0.05), mat(tealD, 0.45, 0.1), 0, 2.2, MZ, g);
  const L = [[cy(0.44, 0.2, 0.42, 0, 2.47, MZ, 36), brass], [cy(0.47, 0.47, 0.05, 0, 2.69, MZ, 36), 0xf4cf86], [cy(0.4, 0.4, 0.02, 0, 2.715, MZ, 36), 0xf28ab0]];
  for (const s of [-1, 1]) { for (const y of [0.45, 1.5, 2.0]) L.push([cy(0.085, 0.085, 0.05, s * 0.93, y, MZ + 0.1), brass]); L.push([cy(0.1, 0.1, 0.16, s * 0.93, 0.22, MZ + 0.1), 0x3a2a34]); }
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) L.push([new THREE.SphereGeometry(0.02, 8, 6).translate(s * 0.68, 0.36 + i * 0.24, MZ + 0.41), 0xf4cf86]);
  L.push([bx(0.36, 0.26, 0.42, -0.42, 0.98, -2.42), 0xd8604a], [bx(0.28, 0.04, 0.44, -0.42, 0.86, -2.4), 0x2a1c22]); M(g, L, 0.35, 0.25);
  for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(s * 0.93, 0.15, MZ + 0.1), V(s * 0.93, 1.1, MZ + 0.1), V(s * 0.93, 2.2, MZ + 0.1), V(s * 0.86, 2.52, MZ + 0.1), V(s * 0.58, 2.6, MZ + 0.05), V(s * 0.3, 2.5, MZ)]); add(new THREE.TubeGeometry(c, 50, 0.062, 14), mat(0xe08a3a, 0.3, 0.35), 0, 0, 0, g); }
  add(rbox(1.14, 0.9, 0.12, 0.05), mat(0x2a2030, 0.4, 0.1), 0, 1.68, -2.55, g);
  // belt, counter, shelves
  M(g, [[bx(4.2, 0.09, 0.42, 1.25, 0.62, -2.12), 0x33303c], [bx(4.24, 0.12, 0.04, 1.25, 0.63, -1.9), 0xf0a13a], [bx(4.24, 0.12, 0.04, 1.25, 0.63, -2.34), 0xf0a13a], ...[-0.7, 0.4, 1.5, 2.6].map((x) => [bx(0.09, 0.58, 0.36, x, 0.29, -2.12), 0x7a7888])], 0.5);
  for (let r = 0; r < 3; r++) { add(rbox(1.35, 0.05, 0.3, 0.01), mat(0xf7e3cf, 0.5), -2.3, 1.05 + r * 0.55, -3.22, g); add(rbox(1.2, 0.05, 0.3, 0.01), mat(0xf7e3cf, 0.5), 2.3, 1.35 + r * 0.55, -3.22, g); }
  const neon = sign(g, 1.9, 0.36, 1400, (c, w, h) => { c.lineJoin = 'round'; c.font = '900 200px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 34; c.strokeStyle = '#5a1838'; c.strokeText('THE SYSTEM', w / 2, h / 2); c.fillStyle = '#ffd9e6'; c.fillText('THE SYSTEM', w / 2, h / 2); }, 0, 3.12, -3.3); neon.material = new THREE.MeshBasicMaterial({ map: neon.material.map, alphaTest: 0.4, color: new THREE.Color(1.15, 0.95, 1.0) });
  for (const x of [-1.5, 1.5]) { add(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 6), mat(0x333333), x, 3.25, -1.9, g, false); add(new THREE.ConeGeometry(0.24, 0.2, 30, 1, true), mat(0x2fa39a, 0.4, 0.1, { side: THREE.DoubleSide, emissive: 0x0f4a48, emissiveIntensity: 0.6 }), x, 2.82, -1.9, g, false); add(new THREE.SphereGeometry(0.06, 12, 10), bulbM, x, 2.74, -1.9, g, false); } }
// gears
function gearGeo(r, n, d = 0.07) { const s = new THREE.Shape(); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * Math.PI * 2, q = i % 4 < 2 ? r : r * 0.8; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } s.closePath(); const h = new THREE.Path(); h.absarc(0, 0, r * 0.28, 0, 7, true); s.holes.push(h); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }); }
const gears = [[0.02, 1.0, 0.15, 10, 0xf0b23a, 1], [0.27, 1.05, 0.12, 8, 0xe2556a, -1.25], [0.5, 0.98, 0.14, 9, 0xf4e2c8, 1.1]].map(([x, y, r, n, c, v]) => { const m = add(gearGeo(r, n), mat(c, 0.35, 0.2), x, y, -2.52, shopG); m.userData.v = v; return m; });
const lampM = [0, 1, 2, 3, 4].map((i) => { const m = new THREE.MeshBasicMaterial({ color: 0x33ff66 }); add(new THREE.SphereGeometry(0.035, 14, 10), m, -0.3 + i * 0.15, 2.05 + 0.02, -2.5, shopG, false).position.y = 2.17; return m; });
const beacon = add(new THREE.SphereGeometry(0.09, 20, 14), new THREE.MeshBasicMaterial({ color: 0x551010 }), 0.6, 2.33, -2.75, shopG, false);
// the screen: its face, and every message
const him2d = (id, p) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); return cv; };
const phHim = him2d('himWork', { expr: 'grin' }), phHimSad = him2d('himWork', { expr: 'sad' }), phBoss = him2d('boss', { expr: 'smug' }), phBossScream = him2d('boss', { expr: 'scream' });
const scCv = Object.assign(document.createElement('canvas'), { width: 1000, height: 780 }), sc = scCv.getContext('2d'), scTex = new THREE.CanvasTexture(scCv); scTex.colorSpace = THREE.SRGBColorSpace; scTex.anisotropy = 8;
add(new THREE.PlaneGeometry(1.0, 0.78), new THREE.MeshBasicMaterial({ map: scTex, color: new THREE.Color(0.88, 0.88, 0.88) }), 0, 1.68, -2.485, shopG, false);
let scK = '';
function screen(mode, a = 0, b = 0) { const k = [mode, Math.round(a * 40), Math.round(b * 40)].join(); if (k === scK) return; scK = k; const c = sc, W0 = 1000, H0 = 780; c.save();
  const bg = { happy: '#123a4a', work: '#123a4a', worry: '#3f3514', alarm: '#7a0f1c', access: '#e9eef6', pwd: '#151a36', sad: '#26304a' }[mode]; c.fillStyle = bg; c.fillRect(0, 0, W0, H0); c.lineCap = 'round'; c.lineJoin = 'round';
  const col = { happy: '#7dffc8', work: '#7dffc8', worry: '#ffd24a', sad: '#9ac0ff', alarm: '#fff' }[mode];
  if (col && mode !== 'alarm') { c.strokeStyle = c.fillStyle = col; c.lineWidth = 44; for (const s of [-1, 1]) { if (mode === 'happy') { c.beginPath(); c.arc(500 + s * 200, 330, 78, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); } else { c.beginPath(); c.ellipse(500 + s * 200, 300, 52, 74, 0, 0, 7); c.fill(); } if (mode === 'worry' || mode === 'sad') { c.beginPath(); c.moveTo(500 + s * 130, 170); c.lineTo(500 + s * 270, 210); c.stroke(); } }
    c.beginPath(); if (mode === 'worry') { c.moveTo(330, 560); for (let i = 1; i < 6; i++) c.lineTo(330 + i * 68, 560 + (i % 2 ? -46 : 20)); } else if (mode === 'sad') c.arc(500, 680, 150, Math.PI * 1.2, Math.PI * 1.8); else c.arc(500, 430, 190, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); }
  if (mode === 'alarm') { c.fillStyle = a > 0.5 ? '#d8142a' : '#7a0f1c'; c.fillRect(0, 0, W0, H0); txt(c, 'ERROR!', 500, 190, 200, '#fff'); txt(c, 'WHO FIXES', 500, 440, 150, '#ffd21f'); txt(c, 'ME NOW?!', 500, 610, 160, '#ffd21f'); }
  if (mode === 'access') { rr(c, 0, 0, W0, 130, 0, '#2f4a9a'); txt(c, 'ACCESS CONTROL', 500, 70, 84, '#fff'); rr(c, 60, 180, 340, 400, 30, '#8fd0e8'); c.save(); c.beginPath(); c.roundRect(60, 180, 340, 400, 30); c.clip(); c.drawImage(b > 0 ? phHimSad : phHim, 50, 120, 412, 484, 60, 180, 340, 400); c.restore(); c.lineWidth = 10; c.strokeStyle = '#1a2038'; c.beginPath(); c.roundRect(60, 180, 340, 400, 30); c.stroke();
    txt(c, 'THE BUILDER', 440, 235, 72, '#1a2038', 900, 'left'); txt(c, 'Built: everything', 440, 320, 54, '#4a5470', 800, 'left'); const p = a > 0.75; rr(c, 440, 420, 500, 150, 40, p ? '#8a0f1c' : '#e0263a'); txt(c, 'REMOVE', 690, 498, 100, '#fff');
    if (b > 0) { const z = 1 + 0.9 * (1 - Math.min(1, b)) ; c.save(); c.translate(500, 420); c.rotate(-0.17); c.scale(z, z); c.lineWidth = 24; c.strokeStyle = '#e0142a'; rr(c, -430, -130, 860, 260, 34, 'rgba(255,244,240,0.94)'); c.stroke(); txt(c, 'REMOVED', 0, 10, 178, '#e0142a'); c.restore(); }
    const u = Math.min(1, a / 0.7), x = lerp(960, 700, u), y = lerp(740, 520, u); if (b <= 0) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 120); c.lineTo(x + 30, y + 92); c.lineTo(x + 54, y + 142); c.lineTo(x + 78, y + 130); c.lineTo(x + 54, y + 82); c.lineTo(x + 94, y + 82); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 9; c.strokeStyle = '#111'; c.stroke(); } }
  if (mode === 'pwd') { txt(c, 'NEW PASSWORD', 500, 150, 104, '#8fb0ff'); rr(c, 70, 260, 860, 200, 44, '#fff'); const n = Math.round(a * 9); for (let i = 0; i < n; i++) { c.fillStyle = '#151a36'; c.beginPath(); c.arc(150 + i * 88, 360, 30, 0, 7); c.fill(); } if (b > 0) { const z = backOut(Math.min(1, b)); c.save(); c.translate(500, 610); c.scale(z, z); rr(c, -330, -84, 660, 168, 60, '#1fb84a'); txt(c, 'CHANGED', 0, 6, 116, '#fff'); c.restore(); } }
  c.restore(); scTex.needsUpdate = true; }

// donuts: dough + icing, instanced. Belt, shelves and flood are all functions of t
const doughG = new THREE.TorusGeometry(0.085, 0.048, 12, 24).rotateX(Math.PI / 2), iceG = new THREE.TorusGeometry(0.085, 0.045, 10, 24).rotateX(Math.PI / 2).scale(1, 0.86, 1).translate(0, 0.015, 0), ICE = [0xf0648f, 0x7a4326, 0xfff0dc, 0x58c4c0, 0xffb52e].map((c) => new THREE.Color(c));
const sprG = mergeGeometries(Array.from({ length: 9 }, (_, i) => { const a = i * 0.7 + 0.2, r = 0.085 + 0.022 * ((i % 3) - 1); return new THREE.BoxGeometry(0.02, 0.006, 0.007).rotateY(i * 1.9).translate(Math.cos(a) * r, 0.053, Math.sin(a) * r); }));
function donuts(parent, n) { const a = new THREE.InstancedMesh(doughG, mat(0xd8954a, 0.65), n), b = new THREE.InstancedMesh(iceG, mat(0xffffff, 0.3), n), d = new THREE.InstancedMesh(sprG, mat(0xfff6a0, 0.5), n); for (let i = 0; i < n; i++) b.setColorAt(i, ICE[Math.floor(hash(i * 3.7) * 5)]); for (const m of [a, b, d]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m); } return { n, ms: [a, b, d], set(i, o) { o.updateMatrix(); a.setMatrixAt(i, o.matrix); b.setMatrixAt(i, o.matrix); d.setMatrixAt(i, o.matrix); }, done() { for (const m of [a, b, d]) m.instanceMatrix.needsUpdate = true; }, vis(v) { for (const m of [a, b, d]) m.visible = v; } }; }
const O3 = new THREE.Object3D(), beltD = donuts(shopG, 14), floodD = donuts(scene, 420);
{ const s = donuts(shopG, 36); for (let i = 0; i < 36; i++) { const left = i < 18, r = Math.floor((i % 18) / 6), k = i % 6; O3.position.set(left ? -2.85 + k * 0.22 : 1.82 + k * 0.2, (left ? 1.2 : 1.5) + r * 0.55, -3.18); O3.rotation.set(1.25, 0, hash(i) * 6); O3.scale.setScalar(1); s.set(i, O3); } s.done(); }
function belt(t, v = 0.55) { for (let i = 0; i < 14; i++) { const x = -0.42 + ((i * 0.27 + t * v) % 3.78), q = clamp((x + 0.42) / 0.12); O3.position.set(x, 0.7 + 0.2 * (1 - q) ** 2, -2.12); O3.rotation.set(0, i * 2, 0); O3.scale.setScalar(1.05); beltD.set(i, O3); } beltD.done(); }
const mound = add(new THREE.SphereGeometry(1, 32, 20), mat(0xc87f3a, 0.8), 0, 0, 0, scene); mound.visible = false;
// heap of height hh around (x, z), falling in from t0 on
function flood(t, t0, x, z, hh, sx = 1.0, sz = 0.62, rate = 0.0035, gap = 0) { floodD.vis(true); for (let i = 0; i < floodD.n; i++) { const a = hash(i * 1.7) * 6.283, r = Math.sqrt(hash(i * 5.3)) * 1.5, dx0 = Math.cos(a) * r * sx, dx = dx0, rise = Math.sin(a) * sz * r > -0.1 && Math.abs(dx0) < gap, dz = Math.sin(a) * r * sz, h = hh * Math.exp(-r * r * 0.95), layer = i / floodD.n, y = Math.max(0.05, h * (0.45 + 0.6 * layer)), q = t - t0 - i * rate, f = Math.max(0, 0.52 - q), yy = (rise ? y * 0.82 - 1.6 * f : y + 5 * f * f * 2.2) + (q > 0.52 && q < 0.75 ? 0.05 * Math.sin((q - 0.52) / 0.23 * Math.PI) : 0); O3.position.set(x + dx, yy, z + dz); O3.rotation.set((hash(i * 9) - 0.5) * 2.2 + f * 9, i, (hash(i * 11) - 0.5) * 2.2 + f * 7); O3.scale.setScalar(q > -0.3 ? 1.12 : 0.0001); floodD.set(i, O3); } floodD.done(); const k = smooth(seg(t, t0 + 0.4, t0 + 1.5)); mound.visible = k > 0.01; mound.position.set(x, -0.12, z); mound.scale.set(0.95 * sx, Math.max(0.01, hh * 0.82 * k), 0.95 * sz); }
// the wheelie bin he ends up in
{ const g = dyn('bin'); M(g, [[bx(0.72, 0.66, 0.5, 0, 0.36, 0), 0x3a8a4a], [bx(0.8, 0.07, 0.58, 0, 0.7, 0), 0x2a6a38], [cy(0.07, 0.07, 0.05, -0.3, 0.07, 0.2).rotateX(0), 0x222222], [bx(0.76, 0.5, 0.06, 0, 0.98, -0.3), 0x2a6a38]], 0.5); sign(g, 0.5, 0.15, 600, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 40, '#f7f2e6'); txt(c, 'TRASH', w / 2, h / 2 + 5, 128, '#2a6a38'); }, 0, 0.56, 0.256); }

// ---------- 2. the street in front of the shop ----------
const stG = outdoor('street', { sky: ['#4a5fb8', '#c98ac0', '#ffc49a', '#ffe2b8'], cloud: 'rgba(255,226,220,0.6)', woods: ['#4a4a78', '#5a5288', '#43406c'], sand: true, ground: ['#8d8593', '#9a92a0', '#7e7786', '#948b99'], bg: 0xc98ac0, hemi: [0xf0dcf4, 0x8a7a8a, 0.62], sun: [0xffc890, 0.45, [-4, 4, 4]], key: 0xffdfc0, kI: 0.9 });
{ const g = stG, br = canvasTex(1024, 768, (c, w, h) => { c.fillStyle = '#6a3a44'; c.fillRect(0, 0, w, h); for (let r = 0; r < 20; r++) for (let k = 0; k < 11; k++) { const q = 0.86 + 0.2 * hash(r * 13 + k); c.fillStyle = `rgb(${186 * q | 0},${96 * q | 0},${100 * q | 0})`; c.fillRect(k * 100 - (r % 2) * 50 + 3, r * 38.4 + 3, 94, 33); } });
  add(new THREE.BoxGeometry(4.6, 4.3, 0.3), mat(0xffffff, 0.9, 0, { map: br }), 0, 2.15, -3.35, g); for (const [x, c, h] of [[-3.7, 0x6a86a8, 3.6], [3.7, 0xd8a860, 3.9]]) { add(new THREE.BoxGeometry(2.7, h, 0.3), mat(c, 0.9), x, h / 2, -3.4, g); for (const y of [1.6, 2.7]) for (const d of [-0.6, 0.6]) add(rbox(0.6, 0.7, 0.05, 0.01), mat(0x33304a, 0.3, 0, { emissive: 0xffc870, emissiveIntensity: d * (x) > 0 ? 0.7 : 0.05 }), x + d, y, -3.23, g); }
  add(rbox(8, 0.1, 1.5, 0.02), mat(0xb8afb8, 0.85), 0, -0.04, -2.6, g);
  // door
  M(g, [[bx(1.24, 2.3, 0.12, 0, 1.15, -3.18), 0xf4e6d0], [bx(1.02, 2.14, 0.1, 0, 1.07, -3.13), 0x1f8a86], [bx(0.72, 0.6, 0.03, 0, 0.42, -3.07), 0x17706c], [bx(0.1, 0.34, 0.06, 0.4, 1.12, -3.05), 0xe8b23a], [bx(4.7, 0.2, 0.34, 0, 0.1, -3.12), 0x5a3440]], 0.5);
  add(new THREE.PlaneGeometry(0.72, 1.0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.74, 0.42) }), 0, 1.5, -3.075, g, false);
  M(g, [[bx(0.8, 0.05, 0.03, 0, 2.02, -3.06), 0xf4e6d0], [bx(0.8, 0.05, 0.03, 0, 0.98, -3.06), 0xf4e6d0], [bx(0.05, 1.08, 0.03, -0.38, 1.5, -3.06), 0xf4e6d0], [bx(0.05, 1.08, 0.03, 0.38, 1.5, -3.06), 0xf4e6d0]], 0.5);
  // awning and sign
  for (let i = 0; i < 14; i++) { const m = add(new THREE.BoxGeometry(4.4 / 14, 0.03, 0.72), mat(i % 2 ? 0xfff2e2 : 0xe0506e, 0.8), -2.2 + (i + 0.5) * 4.4 / 14, 2.62, -2.88, g); m.rotation.x = 0.42; const e = add(new THREE.CylinderGeometry(2.2 / 14, 2.2 / 14, 0.03, 18, 1, false, 0, Math.PI), mat(i % 2 ? 0xfff2e2 : 0xe0506e, 0.8), -2.2 + (i + 0.5) * 4.4 / 14, 2.475, -2.55, g); e.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'YXZ'); e.rotation.set(-Math.PI / 2, 0, 0); e.rotateY(-Math.PI / 2); }
  sign(g, 2.15, 0.5, 1500, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 90, '#4a1f3a'); c.lineWidth = 16; c.strokeStyle = '#ffc94a'; c.beginPath(); c.roundRect(22, 22, w - 44, h - 44, 76); c.stroke(); txt(c, "GRUMP'S DONUTS", w / 2, h / 2 + 8, 148, '#ffe9c8'); }, 0, 3.22, -3.14);
  const d = add(new THREE.TorusGeometry(0.3, 0.15, 18, 40), mat(0xd8954a, 0.6), 0, 3.95, -3.1, g); add(new THREE.TorusGeometry(0.3, 0.145, 18, 40), mat(0xf0648f, 0.3), 0, 3.95, -3.05, g); void d;
  add(new THREE.CylinderGeometry(0.035, 0.05, 2.9, 12), mat(0x2a2a3a, 0.4), -2.2, 1.45, -2.1, g); add(new THREE.SphereGeometry(0.15, 20, 14), glow(1.8, 1.4, 0.8), -2.2, 2.95, -2.1, g, false); }
// two shop windows: normal, and full of donuts with somebody inside
const winDraw = (full) => (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#ffcf80'); s.addColorStop(1, '#f09a5a'); c.fillStyle = s; c.fillRect(0, 0, w, h); const D = (x, y, r, i) => { c.lineWidth = r * 0.72; c.strokeStyle = '#8a4f22'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.lineWidth = r * 0.62; c.strokeStyle = '#d8954a'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.lineWidth = r * 0.42; c.strokeStyle = ['#f0648f', '#7a4326', '#fff0dc', '#58c4c0', '#ffb52e'][i % 5]; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); };
  if (!full) { for (let r = 0; r < 3; r++) { c.fillStyle = '#7a3f2a'; c.fillRect(30, 330 + r * 190, w - 60, 18); for (let i = 0; i < 5; i++) D(90 + i * 118, 280 + r * 190, 36, i + r); } } else { for (let i = 0; i < 90; i++) D(hash(i) * w, h - 20 - hash(i * 3) * (h * 0.72), 40, i); c.drawImage(phBossScream, 30, 20, 452, 350, w / 2 - 215, 30, 430, 333); for (let i = 0; i < 34; i++) D(hash(i * 7) * w, 420 + hash(i * 5) * 420, 42, i); } };
const winT = [0, 1].map((k) => canvasTex(640, 860, winDraw(k))), winM = [-1, 1].map((s) => { const m = add(new THREE.PlaneGeometry(1.2, 1.62), new THREE.MeshBasicMaterial({ map: winT[0], color: new THREE.Color(0.95, 0.9, 0.85) }), s * 1.42, 1.6, -3.17, stG, false); M(stG, [[bx(1.34, 0.09, 0.1, s * 1.42, 2.44, -3.15), 0xf4e6d0], [bx(1.4, 0.1, 0.18, s * 1.42, 0.76, -3.12), 0xf4e6d0], [bx(0.08, 1.7, 0.1, s * 1.42 - 0.63, 1.6, -3.15), 0xf4e6d0], [bx(0.08, 1.7, 0.1, s * 1.42 + 0.63, 1.6, -3.15), 0xf4e6d0]], 0.5); return m; });
const doorIn = add(new THREE.PlaneGeometry(0.72, 1.0), new THREE.MeshBasicMaterial({ map: canvasTex(720, 1000, (c, w, h) => { winDraw(0)(c, w, h); c.fillStyle = '#ffc070'; c.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { const x = hash(i) * w, y = h - hash(i * 3) * h * 0.8, k = i % 5; c.lineWidth = 30; for (const [lw, q] of [[34, '#8a4f22'], [29, '#d8954a'], [19, ['#f0648f', '#7a4326', '#fff0dc', '#58c4c0', '#ffb52e'][k]]]) { c.lineWidth = lw; c.strokeStyle = q; c.beginPath(); c.arc(x, y, 46, 0, 7); c.stroke(); } } c.drawImage(phBossScream, 90, 20, 332, 330, w / 2 - 260, 60, 520, 517); for (let i = 0; i < 40; i++) { const x = hash(i * 7) * w, y = 600 + hash(i * 5) * 400; for (const [lw, q] of [[34, '#8a4f22'], [29, '#d8954a'], [19, ['#f0648f', '#7a4326', '#fff0dc', '#58c4c0', '#ffb52e'][i % 5]]]) { c.lineWidth = lw; c.strokeStyle = q; c.beginPath(); c.arc(x, y, 46, 0, 7); c.stroke(); } } }), color: new THREE.Color(0.95, 0.9, 0.85) }), 0, 1.5, -3.07, stG, false);
// the padlock and its chain
const lockG = dyn('lock'), shackle = new THREE.Group(); { const gold = mat(0xf0b428, 0.28, 0.45); add(rbox(0.44, 0.38, 0.16, 0.06), gold, 0, 0, 0, lockG); lockG.add(shackle); shackle.position.set(-0.13, 0.17, 0); const c = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 0.15, 0), V(0.05, 0.25, 0), V(0.13, 0.285, 0), V(0.21, 0.25, 0), V(0.26, 0.15, 0), V(0.26, 0, 0)]); add(new THREE.TubeGeometry(c, 40, 0.036, 14), mat(0xc4c8d4, 0.25, 0.6), 0, 0, 0, shackle); add(new THREE.CircleGeometry(0.052, 24), mat(0x2a1c10, 0.8), 0, 0.02, 0.082, lockG, false); add(new THREE.PlaneGeometry(0.045, 0.13), mat(0x2a1c10, 0.8), 0, -0.05, 0.082, lockG, false); }
const chainG = dyn('chain'); { const q = []; for (const [dy, r] of [[0.62, 1], [-0.62, -1]]) for (let i = 0; i < 17; i++) { const u = i / 16 - 0.5; q.push(new THREE.TorusGeometry(0.052, 0.017, 8, 18).scale(1.35, 0.9, 1).rotateX(i % 2 ? 1.3 : 0.2).rotateZ(Math.atan2(dy * 0.62 * r, 1.25) * r).translate(u * 1.3, u * dy * 0.95, 0.0)); } add(mergeGeometries(q), mat(0xb4b9c8, 0.3, 0.55), 0, 0, 0, chainG); }
// lk: 0 open .. 1 shut
function padlock(k, x = 0, y = 1.12, z = -2.98, s = 1) { show('lock', x, y, z, s); shackle.position.y = 0.17 + 0.13 * (1 - k); shackle.rotation.y = -0.9 * (1 - k); show('chain', x, y + 0.1, z - 0.06, 1); }

// ---------- 3. the boss's office ----------
const ofG = indoor('office', { h: 3.3, wall: panel('#3f6a52', '#5a3524', '#d8a848'), floor: planks([120, 70, 44], '#34190e'), hemi: [0xffecd0, 0x6a4434, 0.62], sun: [0xffd8a0, 0.35, [3, 4, 5]], key: 0xffe0b4, kI: 1.05, ceil: 0xd8c8a8 });
const billT = canvasTex(400, 180, (c, w, h) => { c.fillStyle = '#6fbf72'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2f7a42'; c.lineWidth = 12; c.strokeRect(14, 14, w - 28, h - 28); c.fillStyle = '#d4f0c8'; c.beginPath(); c.ellipse(w / 2, h / 2, 62, 56, 0, 0, 7); c.fill(); txt(c, '\u2605', w / 2, h / 2 + 4, 92, '#2f7a42'); for (const x of [56, w - 56]) txt(c, '100', x, h / 2, 40, '#2f7a42'); }), billM = mat(0xffffff, 0.8, 0, { map: billT, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: billT, emissiveIntensity: 0.12 }), sideM = mat(0xa8d8a0, 0.9), bandM = mat(0xfff6e4, 0.8);
function bundle(g, x, y, z, ry = 0, s = 1) { const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = ry; b.scale.setScalar(s); g.add(b); add(new THREE.BoxGeometry(0.2, 0.05, 0.09), [sideM, sideM, billM, sideM, sideM, sideM], 0, 0.025, 0, b); add(new THREE.BoxGeometry(0.045, 0.052, 0.092), bandM, 0, 0.0255, 0, b); }
{ const g = ofG; M(g, [[bx(1.9, 0.08, 0.8, 0, 0.74, -2.1), 0x7a4424], [bx(1.8, 0.7, 0.7, 0, 0.35, -2.12), 0x5a2f1a], [bx(0.5, 0.5, 0.02, -0.58, 0.38, -1.765), 0x7a4424], [bx(0.5, 0.5, 0.02, 0, 0.38, -1.765), 0x7a4424], [bx(0.5, 0.5, 0.02, 0.58, 0.38, -1.765), 0x7a4424], [bx(0.16, 0.03, 0.03, -0.58, 0.38, -1.74), 0xe8b848], [bx(0.16, 0.03, 0.03, 0.58, 0.38, -1.74), 0xe8b848]], 0.42).position.x = 0;
  add(rbox(1.05, 1.25, 0.07, 0.03), mat(0xe0a838, 0.3, 0.4), 0, 2.25, -3.36, g); sign(g, 0.88, 1.08, 600, (c, w, h) => { const s = c.createRadialGradient(w / 2, h * 0.4, 40, w / 2, h / 2, w); s.addColorStop(0, '#c88a5a'); s.addColorStop(1, '#4a1f24'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.drawImage(phBoss, 0, 20, 512, 590, 20, 70, 560, 645); }, 0, 2.25, -3.315);
  // the safe
  add(rbox(0.95, 1.15, 0.6, 0.05), mat(0x4a5262, 0.35, 0.35), 1.75, 0.6, -2.95, g); add(rbox(0.78, 0.96, 0.05, 0.03), mat(0x5e6880, 0.3, 0.35), 1.75, 0.6, -2.64, g); add(new THREE.TorusGeometry(0.13, 0.025, 12, 30), mat(0xe8b848, 0.3, 0.5), 1.75, 0.66, -2.59, g); add(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 20), mat(0xe8b848, 0.3, 0.5), 1.75, 0.66, -2.59, g).rotation.x = Math.PI / 2;
  for (let i = 0; i < 9; i++) bundle(g, 1.5 + (i % 3) * 0.24, 1.18 + Math.floor(i / 3) * 0.052, -2.9 + 0.05 * hash(i), hash(i) - 0.5);
  M(g, [[cy(0.17, 0.13, 0.32, -1.75, 0.16, -2.9, 24), 0xc8643a]], 0.6); balls(g, Array.from({ length: 34 }, (_, i) => { const a = i * 2.4, r = 0.1 + 0.2 * hash(i); return [-1.75 + Math.cos(a) * r, 0.6 + 0.9 * hash(i * 3), -2.9 + Math.sin(a) * r, 0.1, [0x3f8a4a, 0x54a35a, 0x2f7040][i % 3], 0.7, 1.5, 0.7]; }), 1);
  for (const x of [-1.15, 1.15]) { add(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 12), mat(0xe0a838, 0.3, 0.4), x, 2.1, -3.3, g); add(new THREE.ConeGeometry(0.15, 0.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.15, 0.7), side: THREE.DoubleSide }), x, 2.28, -3.26, g, false); } }
{ const g = dyn('hoard'); let i = 0; for (const [n, d, y] of [[7, 4, 0], [6, 3, 1], [5, 3, 2], [4, 2, 3], [2, 2, 4]]) for (let a = 0; a < n; a++) for (let b = 0; b < d; b++) bundle(g, (a - (n - 1) / 2) * 0.212, y * 0.052, (b - (d - 1) / 2) * 0.1, (hash(i++) - 0.5) * 0.2); }
const cashRain = Array.from({ length: 46 }, () => { const m = add(new THREE.PlaneGeometry(0.2, 0.09), billM, 0, 0, 0, scene, false); m.visible = false; return m; });
{ const g = dyn('inv'); sign(g, 0.3, 0.4, 600, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.lineWidth = 14; c.strokeStyle = '#141110'; c.strokeRect(7, 7, w - 14, h - 14); rr(c, 7, 7, w - 14, 180, 0, '#2f4a9a'); txt(c, 'INVOICE', w / 2, 100, 112, '#fff'); for (let i = 0; i < 4; i++) { c.fillStyle = '#c8c2b8'; c.fillRect(60, 250 + i * 72, 250 + 60 * hash(i), 24); c.fillRect(420, 250 + i * 72, 110, 24); } txt(c, 'PLEASE PAY', w / 2, 660, 84, '#d8202a'); }, 0, 0, 0); }
// the pay-day calendar (macro, on his desk)
const calCv = Object.assign(document.createElement('canvas'), { width: 900, height: 860 }), cl = calCv.getContext('2d'), calTex = new THREE.CanvasTexture(calCv); calTex.colorSpace = THREE.SRGBColorSpace; calTex.anisotropy = 8; const calG = dyn('cal'); add(rbox(0.86, 0.82, 0.05, 0.02), mat(0x8a2030, 0.5), 0, 0, -0.03, calG); const calP = add(new THREE.PlaneGeometry(0.8, 0.765), mat(0xffffff, 0.8, 0, { map: calTex }), 0, 0, 0.001, calG); calP.castShadow = false; let calK = -1;
function drawCal(n) { if (n === calK) return; calK = n; const c = cl; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 900, 860); rr(c, 0, 0, 900, 230, 0, '#d8303e'); txt(c, 'PAY DAY', 450, 122, 160, '#fff'); [['TODAY', 200, '#1f9a44'], ['TOMORROW', 116, '#2a2024'], ['NEXT WEEK', 112, '#2a2024'], ['NEXT MONTH', 104, '#2a2024'], ['SOON-ISH', 158, '#d8303e']].slice(n, n + 1).forEach(([s, z, k]) => txt(c, s, 450, 520, z, k)); c.lineWidth = 8; c.strokeStyle = '#d8ccba'; c.strokeRect(20, 20, 860, 820); calTex.needsUpdate = true; }

// ---------- 4. his workshop at night ----------
const wkG = indoor('work', { h: 4.0, wall: panel('#3b4a7a', '#2b3358', '#5a6aa8'), floor: planks([110, 84, 76], '#2a1c1c'), hemi: [0x9ab0f0, 0x4a3a4a, 0.5], sun: [0x8aa8f0, 0.25, [-3, 4, 4]], key: 0xffd6a0, kI: 1.2, ceil: 0x2b3358, env: 0.12 });
const BD = V(0, 1.86, -3.3), bdCv = Object.assign(document.createElement('canvas'), { width: 1400, height: 1120 }), bd = bdCv.getContext('2d'), bdTex = new THREE.CanvasTexture(bdCv); bdTex.colorSpace = THREE.SRGBColorSpace; bdTex.anisotropy = 8; let bdK = '';
add(rbox(1.86, 1.5, 0.05, 0.02), mat(0x8a5a34, 0.6), BD.x, BD.y, BD.z - 0.02, wkG); add(new THREE.PlaneGeometry(1.75, 1.4), mat(0xffffff, 0.9, 0, { map: bdTex }), BD.x, BD.y, BD.z + 0.012, wkG).castShadow = false;
function board(mode, a = 0, b = 0, d = 0) { const k = [mode, ...[a, b, d].map((v) => Math.round(v * 50))].join(); if (k === bdK) return; bdK = k; const c = bd; c.save(); c.lineCap = c.lineJoin = 'round';
  if (mode === 'plan') { c.fillStyle = '#1f56a8'; c.fillRect(0, 0, 1400, 1120); c.strokeStyle = 'rgba(255,255,255,0.14)'; c.lineWidth = 3; for (let i = 0; i < 28; i++) { c.beginPath(); c.moveTo(i * 50, 0); c.lineTo(i * 50, 1120); c.moveTo(0, i * 50); c.lineTo(1400, i * 50); c.stroke(); } c.strokeStyle = '#fff'; c.lineWidth = 12;
    const P = [() => c.roundRect(430, 330, 540, 640, 40), () => c.roundRect(500, 400, 400, 300, 24), () => { c.moveTo(560, 330); c.lineTo(510, 190); c.lineTo(890, 190); c.lineTo(840, 330); }, () => { c.arc(610, 520, 34, Math.PI, 0); c.moveTo(824, 520); c.arc(790, 520, 34, Math.PI, 0, false); }, () => c.arc(700, 550, 90, 0.4, Math.PI - 0.4), () => c.arc(570, 830, 62, 0, 7), () => c.arc(690, 850, 44, 0, 7), () => c.arc(810, 830, 58, 0, 7), () => { c.moveTo(430, 960); c.lineTo(330, 960); c.lineTo(330, 260); c.lineTo(510, 260); }, () => { c.moveTo(970, 900); c.lineTo(1290, 900); c.moveTo(970, 960); c.lineTo(1290, 960); }];
    P.forEach((f, i) => { const u = clamp(a * P.length - i); if (u <= 0) return; c.setLineDash([2600 * u, 9999]); c.beginPath(); f(); c.stroke(); }); c.setLineDash([]); for (const x of [1050, 1150, 1250]) if (a > 0.9) { c.lineWidth = 16; c.strokeStyle = '#ffb0c8'; c.beginPath(); c.arc(x, 872, 26, 0, 7); c.stroke(); } txt(c, 'THE SYSTEM', 700, 92, 108, '#ffe27a'); }
  else { c.fillStyle = '#b98550'; c.fillRect(0, 0, 1400, 1120); grain(c, 1400, 1120, 6000, '70,35,10', 0.3, 5); const note = (x, y, w, h, r, z, fn) => { if (z <= 0) return; c.save(); c.translate(x, y); c.rotate(r); const q = backOut(clamp(z)); c.scale(q, q); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(-w / 2 + 9, -h / 2 + 12, w, h); c.fillStyle = '#fffaf0'; c.fillRect(-w / 2, -h / 2, w, h); fn(); c.beginPath(); c.arc(0, -h / 2 + 26, 18, 0, 7); c.fillStyle = '#e8303a'; c.fill(); c.restore(); };
    if (mode === 'done') { ['BUILT IT', 'FIXED IT', 'RAN IT', 'SAVED IT'].forEach((s, i) => note([375, 1030, 385, 1020][i], [310, 290, 820, 830][i], 580, 430, [-0.04, 0.05, 0.03, -0.05][i], a * 4 - i, () => { txt(c, s, 0, -70, 106, '#22304a'); c.strokeStyle = '#1fae4a'; c.lineWidth = 34; c.beginPath(); c.moveTo(-80, 90); c.lineTo(-20, 145); c.lineTo(100, 25); c.stroke(); })); }
    if (mode === 'owed') { [a, b, d].forEach((z, i) => { const x = 250 + i * 450; note(x, 560, 420, 820, (i - 1) * 0.035, 1, () => { rr(c, -210, -410, 420, 130, 0, '#2f4a9a'); txt(c, 'INVOICE ' + (i + 1), 0, -338, 66, '#fff'); for (let k = 0; k < 6; k++) { c.fillStyle = '#c8c2b8'; c.fillRect(-160, -215 + k * 66, 180 + 60 * hash(k + i), 20); c.fillRect(100, -215 + k * 66, 60, 20); } if (z > 0) { const q = 1 + 1.2 * (1 - clamp(z)); c.save(); c.translate(0, 120); c.rotate(-0.28); c.scale(q, q); c.lineWidth = 16; c.strokeStyle = '#e0142a'; rr(c, -196, -76, 392, 152, 22, 'rgba(255,244,240,0.92)'); c.stroke(); txt(c, 'UNPAID', 0, 6, 98, '#e0142a'); c.restore(); } }); }); } }
  c.restore(); bdTex.needsUpdate = true; }
{ const g = wkG; M(g, [[bx(1.7, 0.07, 0.66, 0, 0.7, -1.62), 0xa8683a], [bx(0.08, 0.68, 0.56, -0.76, 0.34, -1.62), 0x7a4826], [bx(0.08, 0.68, 0.56, 0.76, 0.34, -1.62), 0x7a4826], [bx(1.5, 0.3, 0.03, 0, 0.5, -1.36), 0x8a5230]], 0.5); add(new THREE.CylinderGeometry(0.09, 0.11, 0.025, 24), mat(0xe0506e, 0.4), -0.66, 0.75, -1.72, g); add(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 8), mat(0xe0506e, 0.4), -0.66, 0.94, -1.72, g); const sh = add(new THREE.ConeGeometry(0.13, 0.15, 26, 1, true), mat(0xe0506e, 0.4, 0, { side: THREE.DoubleSide, emissive: 0x7a2030, emissiveIntensity: 0.6 }), -0.6, 1.14, -1.7, g); sh.rotation.z = 0.4; add(new THREE.SphereGeometry(0.045, 12, 10), bulbM, -0.585, 1.1, -1.7, g, false);
  for (let r = 0; r < 3; r++) { add(rbox(0.95, 0.045, 0.28, 0.01), mat(0x8a5a34, 0.6), -1.95, 1.1 + r * 0.5, -3.2, g); for (let i = 0; i < 7; i++) add(rbox(0.07 + 0.04 * hash(i + r), 0.2 + 0.14 * hash(i * 3 + r), 0.18, 0.01), mat([0xe0506e, 0x58c4c0, 0xffb52e, 0xf4e6d0, 0x7a5ac8][(i + r) % 5], 0.6), -2.32 + i * 0.125, 1.25 + r * 0.5, -3.2, g); } }
const CLK = V(1.32, 2.28, -3.34); add(new THREE.CircleGeometry(0.32, 48), mat(0xffffff, 0.5, 0, { emissive: 0xffffff, emissiveIntensity: 0.12, map: canvasTex(512, 512, (c) => { c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(256, 256, 254, 0, 7); c.fill(); for (let i = 1; i <= 12; i++) { const a = i / 12 * 6.283; txt(c, String(i), 256 + Math.sin(a) * 194, 256 - Math.cos(a) * 194, 62, '#2a1c12'); } }) }), CLK.x, CLK.y, CLK.z, wkG, false); add(new THREE.TorusGeometry(0.325, 0.03, 14, 56), mat(0xffb52e, 0.3, 0.4), CLK.x, CLK.y, CLK.z, wkG);
const chand = (w, l, col) => { const g = new THREE.Group(); g.position.set(CLK.x, CLK.y, CLK.z + 0.012); wkG.add(g); add(new THREE.BoxGeometry(w, l, 0.006), mat(col, 0.5), 0, l / 2 - 0.02, 0, g); return g; }; const hHour = chand(0.026, 0.17, 0x2a1c12), hMin = chand(0.018, 0.25, 0xc8202a);
{ const g = dyn('mugs'); for (let i = 0; i < 5; i++) { add(new THREE.CylinderGeometry(0.045, 0.038, 0.09, 18), mat([0xf4e6d0, 0x58c4c0, 0xffb52e, 0xe0506e, 0xf4e6d0][i], 0.35), (i % 3) * 0.12, 0.045 + (i > 2 ? 0.092 : 0), (i % 2) * 0.07, g); } }
{ const g = dyn('lap'); add(rbox(0.44, 0.02, 0.28, 0.008), mat(0x8a92a4, 0.35, 0.3), 0, 0.01, 0, g); const s = new THREE.Group(); s.position.set(0, 0.02, 0.13); s.rotation.x = 0.28; g.add(s); add(rbox(0.44, 0.29, 0.014, 0.006), mat(0x9aa2b4, 0.35, 0.3), 0, 0.145, 0, s); add(new THREE.CircleGeometry(0.04, 24), mat(0xffb52e, 0.4), 0, 0.15, 0.009, s, false); }

// ---------- 5. the dispute office: the proper channels ----------
const lwG = indoor('law', { h: 3.3, wall: panel('#c9b48c', '#6a4630', '#f2e4c4'), floor: planks([146, 100, 66], '#4a2c1a'), hemi: [0xfff2dc, 0x8a6a4c, 0.55], sun: [0xffe2b4, 0.35, [-3, 4, 5]], key: 0xffe6c0, kI: 0.9, ceil: 0xe8dcc0 });
{ const g = lwG; sign(g, 1.9, 0.66, 1300, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 50, '#1f4a6a'); c.lineWidth = 14; c.strokeStyle = '#f0c860'; c.beginPath(); c.roundRect(24, 24, w - 48, h - 48, 38); c.stroke(); txt(c, 'PROPER', w / 2, 142, 150, '#fff'); txt(c, 'CHANNELS', w / 2, 306, 150, '#ffd24a'); }, 0, 2.5, -3.36);
  for (const s of [-1, 1]) { add(rbox(0.95, 2.3, 0.4, 0.02), mat(0x5a3824, 0.5), s * 1.75, 1.15, -3.2, g); for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) add(rbox(0.07 + 0.02 * hash(i + r), 0.34 + 0.08 * hash(i * 3 + r), 0.2, 0.006), mat([0x8a2f3a, 0x2f5a7a, 0xc89a4a, 0x3f6a4a, 0x5a3a6a][(i * 3 + r) % 5], 0.65), s * 1.75 - 0.36 + i * 0.09, 0.4 + r * 0.53, -2.98, g); }
  M(g, [[bx(1.95, 0.08, 0.74, 0.0, 0.7, -1.5), 0x8a5432], [bx(1.85, 0.66, 0.62, 0.0, 0.33, -1.52), 0x6a3c24], [bx(0.76, 0.44, 0.02, -0.45, 0.36, -1.2), 0x8a5432], [bx(0.76, 0.44, 0.02, 0.45, 0.36, -1.2), 0x8a5432]], 0.45);
  // scales
  const b = mat(0xe8b848, 0.28, 0.5), x = 0.82, z = -1.68; add(new THREE.CylinderGeometry(0.07, 0.085, 0.03, 24), b, x, 0.755, z, g); add(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 10), b, x, 0.93, z, g); add(rbox(0.3, 0.018, 0.018, 0.005), b, x, 1.1, z, g); for (const s of [-1, 1]) { add(new THREE.ConeGeometry(0.055, 0.12, 4, 1, true), mat(0xe8b848, 0.4, 0.4, { wireframe: true }), x + s * 0.14, 1.03, z, g, false); add(new THREE.CylinderGeometry(0.06, 0.035, 0.025, 20), b, x + s * 0.14, 0.965, z, g); } }
// the claim form on her desk (macro) and the stamp
const CF = V(-0.05, 0.745, -1.46), cfT = [0, 1].map((k) => canvasTex(800, 1000, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 190, 0, '#1f4a6a'); txt(c, 'CLAIM', w / 2, 102, 150, '#fff'); [['WORK DONE:', 'YES', '#1f9a44'], ['PAID:', 'NO', '#d8202a']].forEach(([a, b, q], i) => { txt(c, a, 60, 300 + i * 130, 68, '#2a2024', 900, 'left'); txt(c, b, 740, 300 + i * 130, 96, q, 900, 'right'); }); for (let i = 0; i < 5; i++) { c.fillStyle = '#c8c2b8'; c.fillRect(60, 560 + i * 74, 420 + 240 * hash(i), 22); } if (k) { c.save(); c.translate(w / 2, 700); c.rotate(-0.16); c.lineWidth = 26; c.strokeStyle = '#1f8a3e'; rr(c, -330, -125, 660, 250, 34, 'rgba(240,255,240,0.9)'); c.stroke(); txt(c, 'FILED', 0, 8, 210, '#1f8a3e'); c.restore(); } }));
const cfM = add(new THREE.PlaneGeometry(0.34, 0.425), mat(0xffffff, 0.85, 0, { map: cfT[0] }), CF.x, CF.y, CF.z, lwG); cfM.rotation.x = -Math.PI / 2; cfM.castShadow = false;
{ const g = dyn('stamp'); add(rbox(0.3, 0.05, 0.14, 0.012), mat(0x3a2a24, 0.5), 0, 0.025, 0, g); add(new THREE.CylinderGeometry(0.03, 0.045, 0.13, 20), mat(0xb8323e, 0.35), 0, 0.11, 0, g); add(new THREE.SphereGeometry(0.055, 22, 16), mat(0xb8323e, 0.3), 0, 0.2, 0, g); }
{ const g = dyn('files'); for (let i = 0; i < 9; i++) { const y = 0.02 + i * 0.043, m = add(rbox(0.34, 0.04, 0.26, 0.006), mat([0xffb52e, 0xf08a5a, 0x58c4c0, 0xf4d98a][i % 4], 0.7), (hash(i) - 0.5) * 0.05, y, (hash(i * 3) - 0.5) * 0.04, g); m.rotation.y = (hash(i * 7) - 0.5) * 0.3; m.name = 'f' + i; } }

// ---------- 6. the map: everything that hangs on the system ----------
const mpG = indoor('map', { h: 3.6, wall: (c, w, h) => { c.fillStyle = '#1c3f86'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(160,200,255,0.22)'; c.lineWidth = 3; for (let i = 0; i < 22; i++) { c.beginPath(); c.moveTo(i * 51.2, 0); c.lineTo(i * 51.2, h); c.moveTo(0, i * 51.2); c.lineTo(w, i * 51.2); c.stroke(); } }, floor: (c, w, h) => { c.fillStyle = '#16326c'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(160,200,255,0.2)'; c.lineWidth = 3; for (let i = 0; i < 20; i++) { c.beginPath(); c.moveTo(i * 51.2, 0); c.lineTo(i * 51.2, h); c.moveTo(0, i * 51.2); c.lineTo(w, i * 51.2); c.stroke(); } }, hemi: [0xc8dcff, 0x3a5a9a, 0.6], sun: [0xffffff, 0.4, [3, 5, 5]], key: 0xfff0dc, kI: 1.15, ceil: 0x1c3f86 });
const MC = V(0, 1.55, -2.6), nodes = []; { const g = new THREE.Group(); g.position.copy(MC); mpG.add(g); add(rbox(0.66, 0.78, 0.3, 0.07), mat(teal, 0.35, 0.1), 0, 0, 0, g); add(new THREE.CylinderGeometry(0.2, 0.1, 0.16, 28), mat(brass, 0.35, 0.3), 0, 0.46, 0, g); add(rbox(0.52, 0.4, 0.06, 0.03), mat(0x2a2030, 0.4), 0, 0.12, 0.15, g); add(new THREE.PlaneGeometry(0.46, 0.34), new THREE.MeshBasicMaterial({ map: canvasTex(460, 340, (c, w, h) => { c.fillStyle = '#123a4a'; c.fillRect(0, 0, w, h); c.lineCap = 'round'; c.lineWidth = 22; c.strokeStyle = '#7dffc8'; for (const s of [-1, 1]) { c.beginPath(); c.arc(w / 2 + s * 90, 140, 36, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); } c.beginPath(); c.arc(w / 2, 170, 86, 0.5, Math.PI - 0.5); c.stroke(); }) }), 0, 0.12, 0.182, g, false); add(rbox(0.56, 0.17, 0.03, 0.02), mat(0xfff2dc, 0.5), 0, -0.24, 0.155, g); sign(g, 0.52, 0.14, 700, (c, w, h) => txt(c, 'THE SYSTEM', w / 2, h / 2 + 4, 104, '#2a2030'), 0, -0.24, 0.174);
  const icon = { OVENS: (q) => { add(rbox(0.3, 0.26, 0.2, 0.03), mat(0xd8604a, 0.4), 0, 0, 0, q); add(rbox(0.2, 0.12, 0.02, 0.01), glow(1.6, 0.8, 0.2), 0, -0.02, 0.1, q, false); for (const x of [-0.08, 0, 0.08]) add(new THREE.SphereGeometry(0.018, 10, 8), mat(0xfff2dc), x, 0.09, 0.1, q); },
    TILL: (q) => { add(rbox(0.3, 0.12, 0.22, 0.02), mat(0x7a5ac8, 0.4), 0, -0.06, 0, q); const s = add(rbox(0.24, 0.14, 0.05, 0.015), mat(0x5a3aa8, 0.4), 0, 0.07, -0.03, q); s.rotation.x = -0.2; add(new THREE.PlaneGeometry(0.19, 0.09), glow(0.5, 1.2, 0.7), 0, 0.075, 0.002, q, false).rotation.x = -0.2; for (let i = 0; i < 6; i++) add(rbox(0.04, 0.03, 0.02, 0.005), mat(0xfff2dc), -0.08 + (i % 3) * 0.08, -0.03 - Math.floor(i / 3) * 0.045, 0.11, q); },
    LIGHTS: (q) => { add(new THREE.SphereGeometry(0.12, 24, 18), glow(1.7, 1.3, 0.4), 0, 0.04, 0, q, false); add(new THREE.CylinderGeometry(0.055, 0.045, 0.09, 18), mat(0xb8bcc8, 0.3, 0.5), 0, -0.11, 0, q); },
    ORDERS: (q) => { add(rbox(0.2, 0.32, 0.04, 0.02), mat(0x23242c, 0.3), 0, 0, 0, q); add(new THREE.PlaneGeometry(0.17, 0.27), new THREE.MeshBasicMaterial({ map: canvasTex(170, 270, (c, w, h) => { c.fillStyle = '#f4f8ff'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 50, 0, '#f0648f'); for (let i = 0; i < 3; i++) { rr(c, 14, 70 + i * 62, w - 28, 46, 12, '#d4e4ff'); c.fillStyle = '#1fae4a'; c.beginPath(); c.arc(136, 93 + i * 62, 13, 0, 7); c.fill(); } }) }), 0, 0, 0.022, q, false); },
    STOCK: (q) => { for (const [x, y] of [[-0.08, -0.08], [0.09, -0.08], [0, 0.08]]) { add(rbox(0.16, 0.15, 0.15, 0.01), mat(0xc88a4a, 0.8), x, y, 0, q); add(rbox(0.03, 0.152, 0.152, 0.002), mat(0xf4d98a, 0.7), x, y, 0.002, q); } },
    DOOR: (q) => { add(rbox(0.22, 0.34, 0.05, 0.015), mat(0x1f8a86, 0.4), 0, 0, 0, q); add(rbox(0.14, 0.14, 0.02, 0.01), glow(1.1, 0.8, 0.45), 0, 0.06, 0.022, q, false); add(new THREE.SphereGeometry(0.018, 10, 8), mat(0xe8b848, 0.3, 0.5), 0.075, -0.05, 0.035, q); } };
  [['OVENS', -0.55, 0.74], ['ORDERS', 0.55, 0.76], ['TILL', -0.62, 0.04], ['LIGHTS', 0.62, 0.08], ['STOCK', -0.52, -0.66], ['DOOR', 0.52, -0.66]].forEach(([n, x, y], i) => { const q = new THREE.Group(); q.position.set(MC.x + x, MC.y + y, MC.z + 0.12); mpG.add(q); icon[n](q); q.scale.setScalar(1); sign(q, 0.42, 0.13, 520, (c, w, h) => { rr(c, 3, 3, w - 6, h - 6, 60, '#fff2dc'); c.lineWidth = 9; c.strokeStyle = '#2a2030'; c.beginPath(); c.roundRect(8, 8, w - 16, h - 16, 56); c.stroke(); txt(c, n, w / 2, h / 2 + 5, 96, '#2a2030'); }, 0, -0.25, 0.08);
    const cv = new THREE.CatmullRomCurve3([V(0, 0, 0), V(x * 0.45, y * 0.25, -0.02), V(x * 0.75, y * 0.8, 0), V(x, y, 0.05)]), tb = add(new THREE.TubeGeometry(cv, 40, 0.024, 10), glow(1.5, 1.05, 0.2), MC.x, MC.y, MC.z - 0.04, mpG, false), bead = add(new THREE.SphereGeometry(0.045, 14, 10), glow(2.2, 2.0, 1.2), 0, 0, 0, mpG, false); nodes.push({ q, tb, bead, cv }); }); }
function mapNodes(t, times) { nodes.forEach((n, i) => { const k = seg(t, times[i], times[i] + 0.24); n.q.visible = k > 0; n.q.scale.setScalar(Math.max(0.001, backOut(k))); n.q.rotation.y = 0.14 * Math.sin(t * 2 + i); n.tb.visible = k > 0; n.tb.geometry.setDrawRange(0, Math.floor(40 * seg(t, times[i] - 0.08, times[i] + 0.14)) * 60); n.bead.visible = k >= 1; const p = n.cv.getPoint((t * 1.3 + i * 0.3) % 1); n.bead.position.set(MC.x + p.x, MC.y + p.y, MC.z - 0.04 + p.z); }); }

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
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const HD = 1.36, ZS = -1.5, ZT = -2.1;      // the duo's head centre; the line people stand on in the shop; on the street
const queue = (f) => [P('c1', 0.52, f(0), -2.62), P('c2', 0.94, f(1), -2.35), P('c3', -0.7, f(2), -2.5)];

const SHOTS = [
  // ================= HOOK
  // "My client locked me out"
  S(0, 'street', null, mv([-0.12, 1.34, 0.55], [0.03, 1.26, 0.12], [0, 1.12, ZT], 44, [0, 1.2, ZT]), [P('himWork', -0.6, (tl, t) => ({ expr: t < 0.55 ? 'shock' : 'scream', gaze: 1, arms: t < 0.55 ? 'give' : 'cheeks' }), ZT), P('boss', 0.6, (tl, t) => ({ expr: 'smug', gaze: -1, arms: 'hips' }), ZT)], { lock: 0.5 }),
  // "of the entire system"  - straight through the door
  S(0.94, 'shop', 'push', mv([-0.2, 1.6, 1.2], [0.06, 1.6, 0.5], [0.04, 1.62, -2.7], 50, [0, 1.5, -2.6]), [], { scr: 'happy' }),
  // "I had spent months building,"
  S(2.12, 'work', 'pull', mv([-0.18, 1.62, 1.6], [0.04, 1.62, 1.0], [0, 1.5, -2.6], 47, [0, 1.6, -2.6]), [P('himWork', -0.44, (tl, t) => ({ expr: 'grin', gaze: 1, arms: 'point', bob: true }), -2.4)], { board: (t) => board('plan', seg(t, 2.1, 3.15)) }),
  // "and he thought he had just"
  S(3.42, 'office', 'whip 1', mv([-0.16, 1.4, 0.6], [0.04, 1.32, 0.1], [0, 1.16, -2.4], 45, [0, 1.2, -2.6]), [P('boss', 0, (tl, t) => ({ expr: 'sly', gaze: 0.6 * Math.sin(t * 3), arms: 'clap' }), -2.68)], { hoard: [0, 0.78, -1.98, 1.2] }),
  // "saved himself a fortune."
  S(4.24, 'office', 'push', on(0, -2.68, HA + 0.04, 2.5, 1.85, 0.05, 38), [P('boss', 0, (tl, t) => ({ expr: 'laugh', gaze: 0, arms: 'up', bob: true }), -2.68)], { hoard: [0, 0.78, -1.98, 1.2], rain: 4.3 }),
  // ================= BUILD
  // "I had been hired to create"
  S(5.7, 'shop', 'pull', mv([-0.2, 1.5, 1.35], [0.05, 1.46, 0.9], [0, 1.34, ZS], 46, [0, 1.2, ZS]), [P('himWork', -0.5, { expr: 'grin', gaze: 1, arms: 'give', bob: true }, ZS), P('boss', 0.52, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true }, ZS)], { scr: 'happy', hired: [0, 1.98, -1.75, 6.2] }),
  // "and maintain a system"  - hands on the gears
  S(6.86, 'shop', 'push', mv([0.2, 1.3, 0.75], [0.08, 1.26, 0.25], [0.06, 1.2, -2.0], 46, [0, 1.15, -1.8]), [P('himWork', -0.28, (tl, t) => ({ expr: t < 7.5 ? 'happy' : 'grin', gaze: 1, arms: 'point', bob: true }), -1.72)], { scr: 'happy', fast: 1 }),
  // "for his business."
  S(7.86, 'street', 'pull', mv([-0.2, 1.75, 1.7], [0.04, 1.88, 2.15], [0, 1.86, -2.6], 50, [0, 1.5, -2.5]), [P('boss', 0, { expr: 'grin', gaze: 0, arms: 'up', bob: true }, -2.45), ...queue((i) => ({ expr: 'laugh', arms: ['up', 'clap', 'wave'][i], gaze: [-1, -1, 1][i], bob: true }))]),
  // "I put in countless hours"  - the clock spins, the mugs pile up
  S(8.64, 'work', 'whip -1', mv([1.15, 1.72, 1.15], [0.92, 1.7, 0.75], [0.92, 1.56, -2.4], 47, [0.7, 1.4, -2.3]), [P('himWork', 0.62, (tl, t) => ({ expr: t < 9.4 ? 'neutral' : 'tired', gaze: 0, gazeY: 1, arms: 'hold' }), -2.2)], { board: () => board('plan', 1), lap: [0.62, 0.74, -1.7], mugs: [0.18, 0.74, -1.6, 8.75], clock: [8.7, 10.2] }),
  // "making sure everything worked properly,"  - along the belt
  S(9.92, 'shop', 'push', mv([-0.3, 1.2, -0.35], [1.5, 1.3, 0.05], [0.05, 0.92, -2.12], 50, [0.8, 0.9, -2.12], 0.005, [1.6, 1.08, -2.12]), [P('himWork', (tl) => 0.75 + tl * 0.6, { expr: 'grin', gaze: -0.6, gazeY: 1, arms: 'read' }, -2.6)], { scr: 'happy', fast: 1 }),
  // "fixing problems,"
  S(11.64, 'shop', 'whip -1', mv([-0.3, 1.5, 1.15], [-0.06, 1.46, 0.75], [-0.02, 1.4, -2.4], 46, [0, 1.4, -2.4]), [P('himWork', -0.34, (tl, t) => ({ expr: 'full0', gaze: 1, arms: Math.sin(t * 22) > 0 ? 'point' : 'give', sweat: true }), -1.75)], { scr: 'worry', steam: [0.62, 2.2, -2.3], shakeS: 0.5, alarm: 1 }),
  // "and keeping things running."
  S(12.5, 'shop', 'push', mv([-0.1, 1.5, 1.75], [0.06, 1.46, 1.3], [0, 1.4, -1.7], 45, [0, 1.3, ZS]), [P('himWork', -0.36, (tl, t) => ({ expr: 'laugh', gaze: 0.4, arms: 'guns', bob: true }), ZS)], { scr: 'happy', fast: 1, running: [0.33, 1.2, -1.6, 12.98], stars: [0.36, 1.22, -1.7, 13.0] }),
  // "But when it came time to settle things,"
  S(13.46, 'office', 'pull', mv([-0.35, 1.48, 1.85], [-0.05, 1.42, 1.45], [-0.06, 1.2, -2.2], 46, [0, 1.2, -2.3]), [P('himWork', -0.5, (tl, t) => ({ expr: 'grin', gaze: 1, arms: 'give' }), -1.6), P('boss', 0.36, (tl, t) => ({ expr: t < 14.3 ? 'neutral' : 'full0', gaze: -1, arms: 'hold' }), -2.68)], { hoard: [0.55, 0.78, -2.05, 0.8], inv: [-0.09, 1.0, -1.56] }),
  // "the client suddenly became difficult."  - big beat
  S(15.2, 'office', 'zoom', on(0.3, -2.68, HA + 0.02, 1.95, 1.5, 0.05, 36, 0), [P('boss', 0.3, (tl, t) => ({ expr: t < 15.55 ? 'full0' : 'squint', gaze: -0.6, arms: t < 15.55 ? 'hold' : 'cross' }), -2.68)], { hoard: [0.55, 0.78, -2.05, 0.8] }),
  // "He started questioning my work,"
  S(16.82, 'shop', 'pull', mv([0.12, 1.46, 1.3], [-0.06, 1.42, 0.8], [0, 1.26, ZS], 45, [0, 1.2, ZS]), [P('boss', 0.5, (tl, t) => ({ expr: 'angry', gaze: -1, arms: Math.sin(t * 9) > -0.2 ? 'point' : 'hips', talk: true }), ZS), P('himWork', -0.5, (tl, t) => ({ expr: 'confused', gaze: 1, arms: 'shrug' }), ZS)], { scr: 'sad', qs: 17.2 }),
  // "delaying payments,"  - pay day keeps moving
  S(18.22, 'office', 'push', mv([-0.05, 1.3, 0.3], [0.03, 1.24, 0.02], [0, 1.17, -1.95], 47, [0, 1.17, -1.95], 0.004), [], { cal: [18.3, 0.24, 5] }),
  // "and acting as though I was no longer needed."
  S(19.24, 'street', 'pull', mv([0.2, 1.42, 1.5], [-0.03, 1.36, 1.1], [0, 1.14, ZT], 46, [0, 1.1, ZT]), [P('himWork', -0.4, (tl, t) => ({ expr: t < 20.2 ? 'full0' : 'sad', gaze: t < 20.2 ? 0 : 0.6, arms: 'down' }), -2.18, (tl) => 0.2 + 1.1 * Math.max(0, 1 - tl / 0.4) ** 2), P('boss', 0.55, (tl, t) => ({ expr: 'smug', gaze: t < 20.2 ? -1 : 0.4, arms: 'clap' }), ZT)], { bin: [-0.4, 0, -1.98, 19.66] }),
  // "Eventually, he removed my access."
  S(21.02, 'shop', 'push', mv([-0.12, 1.74, 0.1], [0.02, 1.69, -0.22], [0, 1.6, -2.48], 47, [0, 1.68, -2.48], 0.003), [], { access: [21.1, 22.0, 22.32] }),
  // "He clearly believed that once he changed"
  S(23.08, 'office', 'pull', mv([-0.2, 1.45, 0.45], [0.05, 1.36, 0.0], [0, 1.16, -2.3], 44, [0, 1.2, -2.6]), [P('boss', 0, (tl, t) => ({ expr: t < 23.9 ? 'smug' : 'sly', gaze: 0, gazeY: 1, arms: 'hold', bob: true }), -2.68)], { lap: [0, 0.78, -2.2], hoard: [0.62, 0.78, -2.05, 0.7] }),
  // "the passwords,"
  S(24.6, 'shop', 'push', mv([0.1, 1.74, 0.05], [-0.02, 1.69, -0.22], [0, 1.6, -2.48], 47, [0, 1.68, -2.48], 0.003), [], { pwd: [24.55, 25.0, 25.02] }),
  // "I would have no choice but to walk away."
  S(25.44, 'street', 'pull', mv([-0.35, 1.4, 1.2], [-0.95, 1.34, 0.85], [-0.3, 1.14, ZT], 46, [-0.6, 1.1, ZT], 0.006, [-1.0, 1.14, ZT]), [P('himWork', (tl) => -0.15 - tl * 0.55, { expr: 'sad', gaze: -1, walk: true, arms: 'down' }, ZT)], { lock: -1 }),
  // "What he didn't seem to understand"
  S(27.1, 'shop', 'whip 1', mv([0.2, 1.52, 1.5], [0.02, 1.5, 1.0], [0.04, 1.4, -1.9], 46, [0.1, 1.2, ZS]), [P('boss', 0.36, (tl, t) => ({ expr: t < 28.3 ? 'smug' : 'confused', gaze: t < 28.3 ? 0 : -1, arms: t < 28.3 ? 'cross' : 'eat' }), ZS)], { scr: 'worry', sparks: 1 }),
  // "was how much of his business depended"
  S(28.94, 'map', 'pull', mv([-0.22, 1.6, 0.35], [0.03, 1.56, 0.95], [0, 1.27, -2.6], 47, [0, 1.5, -2.5]), [], { nodes: [29.3, 29.5, 29.72, 29.92, 30.1, 30.28] }),
  // "on the system I had built."
  S(30.84, 'map', 'push', mv([0.16, 1.44, 0.85], [-0.02, 1.4, 0.45], [0, 1.24, -2.0], 47, [0, 1.3, -1.7]), [P('himWork', 0, (tl, t) => ({ expr: 'smug', gaze: 0, arms: 'cross' }), -1.9, -0.3)], { nodes: [0, 0, 0, 0, 0, 0] }),
  // "I decided not to get into a pointless argument."
  S(31.78, 'street', 'pull', mv([0.15, 1.42, 1.1], [-0.05, 1.36, 0.6], [0, 1.18, ZT], 45, [0, 1.2, ZT]), [P('boss', 0.52, (tl, t) => ({ expr: 'scream', gaze: -1, arms: t % 0.5 < 0.25 ? 'fists' : 'up', talk: true }), ZT), P('himWork', -0.52, (tl, t) => ({ expr: t < 33.0 ? 'bored' : 'smug', gaze: t < 33.0 ? 1 : -0.3, arms: t < 33.0 ? 'down' : 'wave' }), ZT)], { lock: -1, steam: [0.52, 1.4, ZT - 0.02] }),
  // ================= EXPLANATION
  // "Instead, I kept records of the work I had completed"
  S(33.84, 'work', 'push', mv([-0.25, 1.7, 1.3], [0.0, 1.68, 0.65], [0.0, 1.54, -3.3], 47, [0, 1.8, -3.2]), [P('himWork', -0.5, (tl, t) => ({ expr: 'sly', gaze: 1, arms: 'point' }), -2.6)], { board: (t) => board('done', seg(t, 34.3, 35.7)) }),
  // "and the payments that were still outstanding."
  S(35.98, 'work', 'push', mv([-0.06, 1.78, 0.6], [0.02, 1.8, 0.2], [0, 1.74, -3.3], 47, [0, 1.86, -3.3], 0.003), [], { board: (t) => board('owed', seg(t, 36.24, 36.4), seg(t, 36.52, 36.68), seg(t, 36.88, 37.04)) }),
  // "I pursued the dispute"  - she takes the case
  S(37.84, 'law', 'pull', mv([-0.3, 1.62, 1.35], [0.0, 1.56, 0.9], [0, 1.36, -2.0], 47, [0, 1.3, -2.1]), [P('herSuit', 0.42, (tl, t) => ({ expr: t < 38.5 ? 'neutral' : 'smug', gaze: -1, arms: 'read' }), -2.15), P('himWork', -0.44, { expr: 'grin', gaze: 1, arms: 'give' }, -2.15)], { files: [0.0, 0.74, -1.78, 37.9] }),
  // "through the proper channels"  - stamped
  S(38.98, 'law', 'push', mv([-0.02, 1.42, -0.88], [-0.04, 1.36, -1.0], [-0.05, 0.76, -1.45], 44, [-0.05, 0.76, -1.45], 0.003), [], { stamp: 39.42 }),
  // "rather than risking damage to his business."
  S(39.98, 'law', 'pull', on(0.42, -2.15, HD, 2.15, 1.65, 0.08, 38), [P('herSuit', 0.42, (tl, t) => ({ expr: t < 40.7 ? 'judge' : 'grin', gaze: -0.4, arms: t < 40.7 ? 'cross' : 'idea' }), -2.15), P('himWork', -0.44, { expr: 'smug', gaze: 1, arms: 'clap' }, -2.3)]),
  // ================= PAYOFF
  // "The client had wanted to get rid of me without paying."
  S(41.5, 'office', 'whip 1', mv([-0.2, 1.42, 0.7], [0.05, 1.34, 0.1], [0, 1.14, -2.4], 46, [0, 1.2, -2.6]), [P('boss', 0, (tl, t) => ({ expr: 'laugh', gaze: 0, arms: Math.floor(t * 3.4) % 2 ? 'dance' : 'up', bob: true }), -2.68, (tl) => 0.05 * Math.abs(Math.sin(tl * 9)))], { hoard: [0, 0.78, -1.98, 1.35], rain: 41.6 }),
  // "Instead, he created"
  S(43.62, 'shop', 'push', mv([-0.15, 1.52, 1.4], [0.04, 1.5, 0.95], [0.04, 1.42, -2.0], 46, [0, 1.3, ZS]), [P('boss', 0.36, (tl, t) => ({ expr: 'shock', gaze: -1, arms: 'cheeks', sweat: true }), ZS)], { scr: 'alarm', alarm: 1, steam: [0.0, 2.6, -2.4], shakeS: 0.8, fast: 2 }),
  // "a much bigger problem"  - big beat
  S(44.62, 'shop', 'zoom', mv([0.1, 1.5, 1.2], [-0.02, 1.42, 0.85], [0, 1.18, ZS], 47, [0, 1.1, ZS]), [P('boss', 0, (tl, t) => ({ expr: 'scream', gaze: 0, arms: 'up', sweat: true }), ZS - 0.1)], { scr: 'alarm', alarm: 1, steam: [0.0, 2.6, -2.4], shakeS: 0.6, fast: 3, flood: [44.5, 0, ZS - 0.32, 0.92, 1.0, 0.5, 0.0035, 0.36] }),
  // "for himself."
  S(45.54, 'street', 'pull', mv([0.15, 1.6, 1.1], [-0.02, 1.62, 1.6], [0, 1.56, -2.5], 50, [0, 1.5, -2.5]), [P('himWork', -0.44, (tl, t) => ({ expr: 'shock', gaze: -1, arms: 'down' }), ZT), P('herSuit', 0.44, (tl, t) => ({ expr: 'judge', gaze: 1, arms: 'cross' }), ZT)], { lock: -1, full: 1, flood: [43.4, 0, -2.75, 0.5, 1.0, 0.25] }),
  // "Would you have handled the situation differently?"
  S(46.5, 'street', 'push', mv([-0.12, 1.5, 0.75], [0.03, 1.4, 0.2], [0, 1.3, ZT], 45, [0, 1.3, ZT]), [P('himWork', -0.44, (tl, t) => ({ expr: t < 47.3 ? 'grin' : 'smug', gaze: 0, arms: t < 47.3 ? 'give' : 'shrug', talk: t < 47.98 })), P('herSuit', 0.44, (tl, t) => ({ expr: t < 47.3 ? 'neutral' : 'smug', gaze: 0, arms: 'cross' }))].map((c) => { c[2] = ZT; return c; }), { lock: -1, full: 1, flood: [43.4, 0, -2.75, 0.5, 1.0, 0.25] }),
];
export const total = 48.8;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || s.cast.length > 3 || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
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
  for (const k in DYN) DYN[k].visible = false;
  disL.forEach((l) => { l.intensity = 0; });
  if (s.set === 'shop') {
    const fast = s.fast ?? 0.6; belt(t, 0.45 + 0.35 * fast); gears.forEach((g) => { g.rotation.z = g.userData.v * t * (1.2 + 1.6 * fast) + (s.scr === 'worry' ? 0.12 * Math.sin(t * 40) : 0); });
    if (s.access) screen('access', seg(t, s.access[0], s.access[1]), t >= s.access[2] ? Math.max(0.03, seg(t, s.access[2], s.access[2] + 0.12)) : 0);
    else if (s.pwd) screen('pwd', seg(t, s.pwd[0], s.pwd[1]), seg(t, s.pwd[2], s.pwd[2] + 0.16));
    else screen(s.scr, s.scr === 'alarm' ? (Math.sin(t * 16) > 0 ? 1 : 0) : 0);
    const red = s.scr === 'alarm' || s.alarm, b = 0.5 + 0.5 * Math.sin(t * 16); lampM.forEach((m, i) => { const on = Math.sin(t * 6 - i * 1.1) > -0.2; if (red) m.color.setRGB(on ? 2 : 0.5, 0.1, 0.08); else if (s.scr === 'worry' || s.scr === 'sad') m.color.setRGB(on ? 1.7 : 0.4, on ? 1.1 : 0.25, 0.1); else m.color.setRGB(0.1, on ? 1.5 : 0.4, 0.3); });
    beacon.material.color.setRGB(red ? 0.6 + 2 * b : 0.35, 0.06, 0.06); if (red) { disL[0].color.set(0xff3020); disL[0].intensity = 1.0 + 3.2 * b; disL[0].position.set(0.6, 2.4, -1.9); }
  }
  winM.forEach((m) => { m.material.map = winT[s.full ? 1 : 0]; }); doorIn.visible = !!s.full;
  if (s.lock !== undefined) { const k = s.lock < 0 ? 1 : smooth(seg(t, s.lock - 0.1, s.lock)), j = s.lock > 0 ? spring(t, s.lock, 9, 10) : 0; padlock(k, 0, (s.full ? 0.98 : 1.14) + 0.03 * j, -2.96, s.full ? 0.9 : 1.25); lockG.rotation.z = 0.12 * j; }
  if (s.board) s.board(t);
  if (s.hoard) { const [x, y, z, k] = s.hoard; show('hoard', x, y, z, k); }
  if (s.cal) { const [a, d, n] = s.cal, i = flip(t, a, d, n), q = clamp((t - a - i * d) / 0.14); drawCal(i); show('cal', 0, 1.17, -1.95, 1); calG.rotation.x = -0.14 * (1 - q); calG.position.y = 1.17 + 0.02 * Math.sin(q * Math.PI); }
  if (s.inv) show('inv', s.inv[0], s.inv[1] + 0.02 * Math.sin(t * 5), s.inv[2], 1, -0.12, 0.08 * Math.sin(t * 4) - 0.06);
  if (s.lap) show('lap', ...s.lap, 1);
  if (s.mugs) { const [x, y, z, a] = s.mugs; show('mugs', x, y, z, 1); DYN.mugs.children.forEach((m, i) => { const k = seg(t, a + i * 0.26, a + i * 0.26 + 0.18); m.visible = k > 0; m.scale.setScalar(Math.max(0.01, backOut(k))); }); }
  { const k = s.clock ? easeInOut(seg(t, s.clock[0], s.clock[1])) : 0.3, m = 7 * k; hMin.rotation.z = -m * Math.PI * 2; hHour.rotation.z = -(8 + m) / 12 * Math.PI * 2; }
  for (const n of ['hired', 'running']) if (s[n]) { const [x, y, z, a] = s[n], k = pop(t, a, 0.26); if (t >= a) show(n, x, y + 0.012 * Math.sin(t * 3), z, Math.max(0.01, k), 0.06 * Math.sin(t * 2), -0.05); }
  if (s.bin) { const [x, y, z, a] = s.bin, j = spring(t, a, 9, 12); show('bin', x, y, z, 1); DYN.bin.scale.set(1.35 * (1 + 0.06 * j), 1.2 * (1 - 0.1 * j), 1.1); }
  if (s.files) { const [x, y, z, a] = s.files; show('files', x, y, z, 1); DYN.files.children.forEach((m, i) => { const q = clamp((t - a - i * 0.075) / 0.2); m.visible = q > 0; m.position.y = 0.02 + i * 0.043 + 0.7 * (1 - q) ** 2; }); }
  { const k = s.stamp; cfM.material.map = cfT[k !== undefined ? (t >= k ? 1 : 0) : (t > 39.4 ? 1 : 0)]; if (k !== undefined) { const h = t < k ? 0.34 * (1 - easeOut(seg(t, k - 0.32, k)) ** 3) : 0.55 * smooth(seg(t, k + 0.1, k + 0.4)); show('stamp', CF.x, CF.y + 0.003 + h, CF.z + 0.065 - 0.06 * smooth(seg(t, k + 0.1, k + 0.4)), 1.0, 0.16); } }
  if (s.set === 'map') mapNodes(t, s.nodes);
  floodD.vis(false); mound.visible = false; if (s.flood) flood(t, ...s.flood);
  cashRain.forEach((m, i) => { const q = s.rain !== undefined ? t - s.rain - 0.5 * hash(i * 3) : -1; m.visible = q > 0; if (q <= 0) return; const p = (q * (0.5 + 0.25 * hash(i)) + 0.0) % 1.15; m.position.set((hash(i * 7) - 0.5) * 2.4 + 0.08 * Math.sin(q * 5 + i), 2.75 - p * 2.3, -2.95 + 1.35 * hash(i * 11)); m.rotation.set(q * 4 + i, q * 3 + i * 2, i); });
  confetti.forEach((m) => { m.visible = false; });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false; if (s.steam) { const k = (t * 1.3 + i / 12) % 1, sd = i % 2 ? 1 : -1; m.visible = true; m.position.set(s.steam[0] + sd * (0.2 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.7 * k); m.material.opacity = 0.8 * (1 - k); } });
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
const KEYWORDS = new Set('client locked system months building thought fortune hired maintain business countless hours everything worked fixing problems running settle suddenly difficult questioning delaying payments acting needed removed access believed passwords choice walk understand depended built argument records completed outstanding dispute proper channels damage paying bigger problem handled differently'.split(' '));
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
