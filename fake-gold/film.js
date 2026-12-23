// "Fool's gold" - 2D code-drawn characters in eight small 3D worlds.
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
  if (!o.open) add(new THREE.PlaneGeometry(X * 2, H0), wm(o.rep ?? 2), 0, H0 / 2, Z, g).castShadow = false;      // open: the story builds its own back wall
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
const billT = canvasTex(400, 180, (c, w, h) => { c.fillStyle = '#6fbf72'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2f7a42'; c.lineWidth = 12; c.strokeRect(14, 14, w - 28, h - 28); c.fillStyle = '#d4f0c8'; c.beginPath(); c.ellipse(w / 2, h / 2, 62, 56, 0, 0, 7); c.fill(); txt(c, '\u2605', w / 2, h / 2 + 4, 92, '#2f7a42'); for (const x of [56, w - 56]) txt(c, '100', x, h / 2, 40, '#2f7a42'); }), billM = mat(0xffffff, 0.8, 0, { map: billT, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: billT, emissiveIntensity: 0.12 }), sideM = mat(0xa8d8a0, 0.9), bandM = mat(0xfff6e4, 0.8);
function bundle(g, x, y, z, ry = 0, s = 1) { const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = ry; b.scale.setScalar(s); g.add(b); add(new THREE.BoxGeometry(0.2, 0.05, 0.09), [sideM, sideM, billM, sideM, sideM, sideM], 0, 0.025, 0, b); add(new THREE.BoxGeometry(0.045, 0.052, 0.092), bandM, 0, 0.0255, 0, b); }
const cashRain = Array.from({ length: 46 }, () => { const m = add(new THREE.PlaneGeometry(0.2, 0.09), billM, 0, 0, 0, scene, false); m.visible = false; return m; });

num3d('jackpot', [['JACKPOT!', 230, '#ffc400']], 1.15);
num3d('iquit', [['I QUIT!', 230, '#ff4a3a']], 1.0);
num3d('forty', [['$40', 230, '#1fd043']], 0.62);
num3d('rich', [['RICH!', 230, '#ffc400']], 1.0);

const him2d = (id, p) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); return cv; };
// a drawing that changes with time: only redrawn when its key changes
function live(w, h) { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; let K = ''; return { tex, c, w, h, draw(key, fn) { if (key === K) return; K = key; c.save(); c.lineCap = c.lineJoin = 'round'; fn(c, w, h); c.restore(); tex.needsUpdate = true; } }; }
const lit = (tex, k = 0.12, r = 0.85) => mat(0xffffff, r, 0, { map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: k });

// ---------- walls with holes in them ----------
const rag = (c, x, y, rx, ry, seed = 1, n = 26, j = 0.22) => { c.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.283, k = 1 + j * (hash(i * 3.3 + seed) - 0.5) * 2; c.lineTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k); } c.closePath(); };
const SIL = him2d('jerk', { back: true, arms: 'up' });
// cuts the man-shaped hole: white broken edge first, then the hole
function cutMan(c, x, base, ppm, k = 1.12) { const w = 0.775 * ppm * k, h = 1.55 * ppm * k, t = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), q = t.getContext('2d'); q.drawImage(SIL, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#efe8da'; q.fillRect(0, 0, CW, CH);
  for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, r = (0.02 + 0.014 * hash(i)) * ppm; c.drawImage(t, x - w / 2 + Math.cos(a) * r, base - h + Math.sin(a) * r, w, h); } c.globalCompositeOperation = 'destination-out'; c.drawImage(SIL, x - w / 2, base - h, w, h); c.drawImage(SIL, x - w / 2, base - h, w, h); c.globalCompositeOperation = 'source-over'; }
function wallPlane(g, w, h, tex, x, y, z) { const geo = new THREE.PlaneGeometry(w, h), ms = [0, 1, 2].map((i) => { const m = add(geo, i ? mat(0x8d8474, 0.95, 0, { map: tex, alphaTest: 0.5 }) : mat(0xffffff, 0.92, 0, { map: tex, alphaTest: 0.5 }), x, y, z - i * 0.03, g); m.castShadow = false; return m; }); return ms; }
const setTex = (ms, t) => ms.forEach((m) => { m.material.map = t; });

// ---------- 1. the job site: a room with half a wall ----------
const teal = '#2d7f80';
const plaster = (c, w, h, ppm, x0) => { c.fillStyle = '#b9ac98'; c.fillRect(0, 0, w, h); grain(c, w, h, 2600, '70,50,30', 0.1, 4);
  c.fillStyle = 'rgba(232,224,208,0.75)'; for (let x = 0; x < w; x += 1.2 * ppm) c.fillRect(x - 0.05 * ppm, 0, 0.1 * ppm, h); c.fillRect(0, h * 0.42, w, 0.09 * ppm); for (let i = 0; i < 60; i++) { c.beginPath(); c.arc((Math.floor(i / 12) * 0.4 + 0.18) * ppm + x0, (i % 12) / 12 * h + 20, 0.017 * ppm, 0, 7); c.fill(); }
  // half-rolled paint
  c.fillStyle = teal; for (let i = 0; i < 26; i++) { const x = (0.98 + i * 0.13) * ppm + x0, y0 = (0.22 + 0.34 * hash(i)) * ppm, y1 = h - (0.18 + 0.4 * hash(i * 3)) * ppm; c.beginPath(); c.roundRect(x, y0, 0.15 * ppm, y1 - y0, 8); c.fill(); } };
const siG = indoor('site', { h: 3.1, open: true, wall: (c, w, h) => { plaster(c, w, h, 280, 0); }, floor: planks([118, 86, 62], '#3a2518'), hemi: [0xe8ecf4, 0x8a7460, 0.55], sun: [0xffe2b8, 0.4, [-3, 4, 4]], key: 0xffe2bc, kI: 0.95, ceil: 0xb8ac98, env: 0.18 });
const WZ = -3.4, PPM = 560, wallTex = [0, 1, 2].map((k) => canvasTex(1344, 1736, (c, w, h) => { plaster(c, w, h, PPM, 0); if (k === 1) { rag(c, 0.62 * PPM, h - 1.3 * PPM, 0.36 * PPM, 0.31 * PPM, 4); c.fillStyle = '#efe8da'; c.fill(); c.globalCompositeOperation = 'destination-out'; rag(c, 0.62 * PPM, h - 1.3 * PPM, 0.32 * PPM, 0.27 * PPM, 4); c.fill(); c.globalCompositeOperation = 'source-over'; } if (k === 2) cutMan(c, 0.62 * PPM, h + 0.045 * PPM, PPM); }));
const siteWall = wallPlane(siG, 2.4, 3.1, wallTex[0], 0.62, 1.55, WZ);
{ const g = siG; const side = add(new THREE.PlaneGeometry(1.8, 3.1), mat(0xffffff, 0.92, 0, { map: canvasTex(1008, 1736, (c, w, h) => { c.fillStyle = teal; c.fillRect(0, 0, w, h); grain(c, w, h, 900, '20,60,60', 0.14, 5); }) }), 2.72, 1.55, WZ, g); side.castShadow = false;
  // the open half: studs, insulation, cables
  const L = []; for (const x of [-0.63, -1.05, -1.47, -1.89, -2.31, -2.73, -3.15]) L.push([bx(0.075, 3.1, 0.14, x, 1.55, WZ - 0.05), 0xc99a62]); L.push([bx(3.0, 0.08, 0.15, -2.1, 0.04, WZ - 0.05), 0xb88850], [bx(3.0, 0.08, 0.15, -2.1, 3.06, WZ - 0.05), 0xb88850], [bx(3.0, 0.07, 0.13, -2.1, 1.62, WZ - 0.06), 0xbf9058], [bx(3.0, 3.1, 0.05, -2.1, 1.55, WZ - 0.24), 0x7a5a42]); M(g, L, 0.8);
  for (let i = 0; i < 6; i++) for (const [y, h] of [[0.84, 1.42], [2.34, 1.32]]) if (!(i === 1 && y > 2) && !(i === 0 && y < 1)) { const m = add(rbox(0.31, h, 0.12, 0.05), mat(0xe88aa0, 0.95), -0.84 - i * 0.42, y, WZ - 0.08, g); m.rotation.z = 0.01 * (hash(i) - 0.5); }
  const cb = (p, col) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => V(...q))), 30, 0.012, 6), mat(col, 0.5), 0, 0, 0, g); cb([[-0.84, 3.1, WZ + 0.02], [-0.8, 2.2, WZ + 0.05], [-0.88, 1.2, WZ + 0.04], [-0.82, 0.55, WZ]], 0xe8b820); cb([[-0.76, 0.0, WZ], [-0.92, 0.5, WZ + 0.04], [-0.84, 0.9, WZ + 0.02]], 0xd8392e); add(rbox(0.12, 0.17, 0.06, 0.01), mat(0x3a78c8, 0.5), -0.83, 1.0, WZ + 0.02, g);
  // outside, seen through the holes
  const sky = add(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 570, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#5fb4ee'); s.addColorStop(0.62, '#d6eefa'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; for (let i = 0; i < 18; i++) { c.beginPath(); c.ellipse(200 + (i % 3) * 290 + 40 * hash(i), 120 + (i % 3) * 50, 60, 24, 0, 0, 7); c.fill(); } c.fillStyle = '#5f9e55'; for (let i = 0; i < 40; i++) { c.beginPath(); c.arc(i * 27, 380, 34 + 20 * hash(i), 0, 7); c.fill(); } c.fillStyle = '#79b862'; c.fillRect(0, 380, w, h); }) }), 0, 1.6, -8.5, g, false); void sky; const lw = add(new THREE.PlaneGeometry(9, 5.2), mat(0x6fae58, 0.95), 0, -0.01, -6.05, g); lw.rotation.x = -Math.PI / 2;
  // tools and mess
  const y1 = 0xf0b020; M(g, [...[-1, 1].flatMap((s) => [[bx(0.05, 1.95, 0.05, 1.12 + s * 0.2, 0.96, -2.98), y1], [bx(0.05, 1.9, 0.05, 1.12 + s * 0.2, 0.94, -3.22), 0xb87c10]]), ...[0.35, 0.72, 1.09, 1.46, 1.83].map((y) => [bx(0.44, 0.04, 0.12, 1.12, y, -2.97), 0xe8e0d0])], 0.5);
  M(g, [[cy(0.12, 0.12, 0.2, 0.78, 0.1, -2.75, 26), 0xd8dce4], [cy(0.115, 0.115, 0.01, 0.78, 0.201, -2.75, 26), 0x2d9a98], [cy(0.12, 0.12, 0.2, 1.45, 0.1, -2.6, 26), 0xd8dce4], [cy(0.115, 0.115, 0.01, 1.45, 0.201, -2.6, 26), 0xf0a030], [cy(0.13, 0.1, 0.22, -0.72, 0.11, -2.85, 24), 0x3a78c8]], 0.35, 0.1);
  M(g, [[bx(1.3, 0.05, 0.3, -1.42, 0.82, -2.75), 0xd8a868], [bx(1.3, 0.05, 0.3, -1.38, 0.87, -2.77, 0.05), 0xc9955a], ...[-1.9, -0.98].flatMap((x) => [[bx(0.05, 0.82, 0.05, x - 0.1, 0.4, -2.65), 0xf0b020], [bx(0.05, 0.82, 0.05, x + 0.1, 0.4, -2.88), 0xf0b020]]), [bx(0.3, 0.16, 0.24, -1.3, 0.98, -2.76), 0xd8392e], [bx(0.1, 0.05, 0.05, -1.3, 1.09, -2.76), 0x222222]], 0.65);
  for (let i = 0; i < 14; i++) add(new THREE.DodecahedronGeometry(0.035 + 0.05 * hash(i), 0), mat(i % 3 ? 0xd8cfbe : 0xb0a490, 0.95), 0.05 + (hash(i * 3) - 0.5) * 1.1, 0.03, -3.2 + 0.25 * hash(i * 7), g);
  // practical lights: a hanging bulb and a work lamp
  add(new THREE.CylinderGeometry(0.007, 0.007, 0.55, 6), mat(0x222222), -0.35, 2.85, -2.7, g, false); add(new THREE.SphereGeometry(0.075, 18, 14), bulbM, -0.35, 2.52, -2.7, g, false);
  M(g, [[cy(0.02, 0.02, 1.5, -1.05, 0.75, -3.05), 0x33333a], [bx(0.32, 0.22, 0.1, -1.05, 1.58, -3.05), 0xf0b020]], 0.4); add(new THREE.PlaneGeometry(0.26, 0.16), glow(2.6, 2.3, 1.6), -1.05, 1.58, -2.995, g, false); }

// chunks of plaster that fly out when the wall breaks. One mesh, a function of t
const chunkM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mat(0xe4dccb, 0.95), 60); chunkM.castShadow = true; chunkM.frustumCulled = false; scene.add(chunkM);
const O3 = new THREE.Object3D();
function chunks(t, [t0, x, y, z, k = 1, toCam = 1, sz = 1]) { const q = t - t0; chunkM.visible = q > 0 && q < 1.6; if (!chunkM.visible) return; for (let i = 0; i < 60; i++) { const a = hash(i * 3.7) * 6.283, v = (0.5 + 1.6 * hash(i * 5.1)) * k; O3.position.set(x + Math.cos(a) * (0.12 + v * q), Math.max(0.03, y + Math.sin(a) * (0.12 + v * q) + 0.7 * q - 4.4 * q * q), z + toCam * (0.05 + (0.4 + 1.4 * hash(i * 7.3)) * q * k)); O3.rotation.set(q * 9 * hash(i), q * 7 + i, i); O3.scale.setScalar((0.014 + 0.05 * hash(i * 9.1) ** 2) * (0.7 + 0.5 * k) * sz); O3.updateMatrix(); chunkM.setMatrixAt(i, O3.matrix); } chunkM.instanceMatrix.needsUpdate = true; }

// ---------- 2. inside the wall, looking out through the hole ----------
const cvG = mkSet('cav', { bg: 0x2a1c14, hemi: [0xffe8cc, 0x5a4030, 0.45], sun: [0xffe2b8, 0.4, [-2, 4, 2]], key: 0xffe0b4, kI: 0.95, env: 0.2 });
const CZ = -1.72, cvT = [0, 1].map((k) => canvasTex(1400, 1500, (c, w, h) => { const p = 500, X = w / 2, Y = h - 1.33 * p, cut = (rx, ry) => rag(c, X, Y, rx * p, ry * p, 9, 30, 0.14); c.fillStyle = '#a08a6c'; c.fillRect(0, 0, w, h); grain(c, w, h, 3000, '60,40,20', 0.14, 4); c.fillStyle = 'rgba(80,60,40,0.35)'; for (let i = 0; i < 5; i++) txt(c, 'DRYWALL 12 mm', 220 + (i % 2) * 760, 160 + i * 290, 44, 'rgba(70,50,34,0.45)'); if (k) { c.strokeStyle = '#efe8da'; c.lineWidth = 46; cut(0.5, 0.57); c.stroke(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; cut(0.48, 0.55); c.fill(); c.globalCompositeOperation = 'source-over'; } else { c.strokeStyle = 'rgba(40,26,16,0.6)'; c.lineWidth = 6; for (let i = 0; i < 9; i++) { const a = i * 0.7; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(a) * 130, Y + Math.sin(a + 0.3) * 120); c.lineTo(X + Math.cos(a + 0.12) * 280, Y + Math.sin(a) * 260); c.stroke(); } } }));
const cavWall = add(new THREE.PlaneGeometry(2.8, 3.0), mat(0xffffff, 0.95, 0, { map: cvT[1], alphaTest: 0.5 }), 0, 1.5, CZ, cvG);
{ const g = cvG; M(g, [[bx(0.13, 3, 0.16, -0.6, 1.5, CZ + 0.14), 0xc99a62], [bx(0.13, 3, 0.16, 0.6, 1.5, CZ + 0.14), 0xc99a62], [bx(1.1, 0.1, 0.42, 0, 0.7, CZ + 0.26), 0xb88850], [bx(1.1, 0.02, 0.02, 0, 0.66, CZ + 0.475), 0x7a5430], [bx(3, 0.08, 0.5, 0, -0.02, CZ + 0.3), 0x6a4a30]], 0.8);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) add(rbox(0.34, 0.46, 0.16, 0.07), mat(i % 2 ? 0xe88aa0 : 0xdf7f97, 0.95), s * 0.86, 0.3 + i * 0.45, CZ + 0.13, g);
  const cb = (p, col) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => V(...q))), 30, 0.014, 6), mat(col, 0.5), 0, 0, 0, g); cb([[0.48, 2.8, CZ + 0.2], [0.46, 2.1, CZ + 0.26], [0.5, 1.4, CZ + 0.24], [0.47, 0.75, CZ + 0.2]], 0xe8b820); cb([[-0.5, 2.8, CZ + 0.2], [-0.46, 1.9, CZ + 0.24], [-0.49, 0.75, CZ + 0.2]], 0xd8392e);
  // the room beyond
  const bk = add(new THREE.PlaneGeometry(6, 3.4), mat(0xffffff, 0.92, 0, { map: canvasTex(1400, 800, (c, w, h) => { c.fillStyle = '#4a93a0'; c.fillRect(0, 0, w, h); c.fillStyle = '#cbbda4'; c.fillRect(0, h * 0.72, w, h * 0.28); c.fillStyle = '#f4ead4'; c.fillRect(0, h * 0.71, w, 14); }) }), 0, 1.7, -4.4, g, false); void bk;
  for (const x of [-0.75, 0.8]) { add(rbox(0.72, 0.95, 0.05, 0.02), mat(0xf4ead4, 0.6), x, 1.95, -4.36, g, false); add(new THREE.PlaneGeometry(0.6, 0.83), glow(0.75, 1.0, 1.2), x, 1.95, -4.32, g, false); } add(new THREE.PlaneGeometry(6, 3), mat(0x9a7a5a, 0.8), 0, 0, -3, g, false).rotation.x = -Math.PI / 2; add(new THREE.SphereGeometry(0.07, 18, 14), bulbM, 0.3, 2.35, -3.4, g, false); }

// ---------- the coins and the old metal box ----------
const goldC = new THREE.Color(0xffb41e), tinC = new THREE.Color(0x8b9098);
const coinFace = canvasTex(256, 256, (c) => { c.fillStyle = '#ffd45a'; c.fillRect(0, 0, 256, 256); c.lineWidth = 16; c.strokeStyle = '#d08a10'; c.beginPath(); c.arc(128, 128, 104, 0, 7); c.stroke(); c.fillStyle = '#d08a10'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 30 : 70; c.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } c.fill(); });
const coinMats = () => [mat(0xffb41e, 0.3, 0.5, { emissive: 0x6a3c00, emissiveIntensity: 0.5 }), mat(0xffffff, 0.28, 0.4, { map: coinFace, emissive: 0x7a4800, emissiveIntensity: 0.4 })];
const coinG = new THREE.CylinderGeometry(0.044, 0.044, 0.011, 22);
function coinSet(parent, n) { const [a, b] = coinMats(), m = new THREE.InstancedMesh(coinG, [a, b, b], n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m; }
const boxG = dyn('gbox'), lidG = new THREE.Group(), NB = 190, boxCoins = coinSet(boxG, NB); { const g = boxG, m = mat(0x5a6f5c, 0.55, 0.35), e = mat(0x465848, 0.5, 0.4), rust = mat(0x9a5a34, 0.8, 0.1), br = mat(0xc8963a, 0.35, 0.5);
  for (const [w, h, d, x, y, z] of [[0.58, 0.02, 0.36, 0, 0.01, 0], [0.58, 0.24, 0.02, 0, 0.12, 0.17], [0.58, 0.24, 0.02, 0, 0.12, -0.17], [0.02, 0.24, 0.36, -0.28, 0.12, 0], [0.02, 0.24, 0.36, 0.28, 0.12, 0]]) add(new THREE.BoxGeometry(w, h, d), m, x, y, z, g);
  for (const y of [0.012, 0.228]) add(new THREE.BoxGeometry(0.6, 0.024, 0.016), e, 0, y, 0.182, g); for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.24, 0.016), e, s * 0.285, 0.12, 0.182, g);
  for (const [x, y, r] of [[-0.2, 0.06, 0.03], [0.18, 0.16, 0.04], [0.08, 0.05, 0.022]]) add(new THREE.CircleGeometry(r, 9), rust, x, y, 0.1815, g, false); add(rbox(0.09, 0.08, 0.02, 0.006), br, 0, 0.185, 0.186, g);
  g.add(lidG); lidG.position.set(0, 0.24, -0.18); add(rbox(0.6, 0.07, 0.38, 0.012), m, 0, 0.035, 0.18, lidG); add(new THREE.BoxGeometry(0.61, 0.018, 0.39), e, 0, 0.008, 0.18, lidG); add(rbox(0.05, 0.09, 0.016, 0.005), br, 0, -0.01, 0.378, lidG); const h = add(new THREE.TorusGeometry(0.07, 0.012, 8, 20, Math.PI), br, 0, 0.07, 0.18, lidG); void h; }
// lid 0 shut .. 1 open. fall: the coins rain in from that second. tin 0 gold .. 1 grey
const tintCoins = (m, k) => { m.material[0].color.copy(goldC).lerp(tinC, k); m.material[1].color.setRGB(1, 1, 1).lerp(tinC, k); for (const q of [m.material[0], m.material[1]]) q.emissiveIntensity = 0.45 * (1 - k); };
function gbox(t, x, y, z, s = 1, { lid = 1, ry = 0, fall, tin = 0, jig = 0 } = {}) { show('gbox', x, y, z, s, ry, 0.03 * jig * Math.sin(t * 19)); lidG.rotation.x = -1.95 * lid; boxCoins.visible = lid > 0.02; tintCoins(boxCoins, tin);
  for (let i = 0; i < NB; i++) { const u = (hash(i * 1.7) - 0.5) * 2, v = (hash(i * 5.3) - 0.5) * 2, top = 0.17 + 0.13 * (1 - u * u * 0.9) * (1 - v * v * 0.7), layer = i / NB, q = fall === undefined ? 9 : t - fall - i * 0.0052, f = Math.max(0, 0.34 - q); O3.position.set(u * 0.245, top * (0.3 + 0.7 * layer) + 9 * f * f + (q > 0.34 ? 0.02 * Math.exp(-(q - 0.34) * 14) : 0), v * 0.145); O3.rotation.set((hash(i * 9) - 0.5) * 1.3 + f * 20, i, (hash(i * 11) - 0.5) * 1.3 + f * 14); O3.scale.setScalar(q > 0 ? 1.05 : 0.0001); O3.updateMatrix(); boxCoins.setMatrixAt(i, O3.matrix); } boxCoins.instanceMatrix.needsUpdate = true; }
const NR = 80, rainC = coinSet(scene, NR);      // gold raining through the air
function coinRain(t, [t0, x, z, w = 2.2, d = 1.2, top = 2.9]) { rainC.visible = t > t0; for (let i = 0; i < NR; i++) { const q = t - t0 - 0.9 * hash(i * 3.1), sp = 1.5 + 0.9 * hash(i * 7), p = q * sp % (top + 0.3); const dz = (hash(i * 11.3) - 0.5) * d; let dx = (hash(i * 7.7) - 0.5) * w; if (dz > -0.06 && Math.abs(dx) < 0.5) dx += (dx < 0 ? -1 : 1) * 0.5;      /* never in front of his face */ O3.position.set(x + dx, q > 0 ? top - p : -5, z + dz); O3.rotation.set(q * 8 + i, q * 5, i * 2); O3.scale.setScalar(1.25); O3.updateMatrix(); rainC.setMatrixAt(i, O3.matrix); } rainC.instanceMatrix.needsUpdate = true; }
// coins that burst up out of a point (he throws them)
function coinBurst(t, [t0, x, y, z]) { rainC.visible = t > t0; for (let i = 0; i < NR; i++) { const lp = 0.95, q0 = t - t0 - hash(i * 3.1) * 0.8, q = q0 > 0 ? q0 % lp : -1, a = hash(i * 7.7) * 6.283, v = 0.25 + 0.7 * hash(i * 5); O3.position.set(x + (i % 2 ? 1 : -1) * 0.5 + (i % 2 ? 1 : -1) * Math.abs(Math.cos(a)) * v * q * 0.6, q > 0 ? Math.max(0.02, y + (2.1 + 1.2 * hash(i * 9)) * q - 4.4 * q * q) : -5, z + Math.sin(a) * v * q * 0.7); O3.rotation.set(q * 12 + i, q * 7, i * 2); O3.scale.setScalar(1.1); O3.updateMatrix(); rainC.setMatrixAt(i, O3.matrix); } rainC.instanceMatrix.needsUpdate = true; }

// THE coin, huge: gold paint over grey tin. k = how much has peeled off
const CN = live(1000, 1000), cnGold = document.createElement('canvas'); cnGold.width = cnGold.height = 1000;
const cnBlobs = Array.from({ length: 95 }, (_, i) => { const a = i * 2.4, r = 47 * Math.sqrt(i); return [500 + Math.cos(a) * r, 500 + Math.sin(a) * r, 62 + 26 * hash(i * 3), clamp((0.5 + 0.55 * (Math.cos(a - 0.9) * r / 460)) * 0.8 + 0.25 * hash(i * 7) - 0.05, 0.02, 0.98)]; });
const cnStar = (c, col, dy, r) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.44 : r; c.lineTo(500 + Math.cos(a) * q, dy + Math.sin(a) * q); } c.fill(); };
function peel(k) { CN.draw('p' + Math.round(k * 120), (c) => { const g0 = c.createLinearGradient(200, 100, 800, 900); g0.addColorStop(0, '#b4bac4'); g0.addColorStop(0.5, '#868d98'); g0.addColorStop(1, '#a4abb6'); c.fillStyle = g0; c.fillRect(0, 0, 1000, 1000); grain(c, 1000, 1000, 1400, '40,45,55', 0.25, 5); c.lineWidth = 26; c.strokeStyle = '#626a76'; c.beginPath(); c.arc(500, 500, 420, 0, 7); c.stroke(); txt(c, 'FAKE', 500, 470, 270, '#2f3540'); txt(c, 'PAINTED TIN', 500, 650, 88, '#3f4652');
  const q = cnGold.getContext('2d'); q.globalCompositeOperation = 'source-over'; const g1 = q.createLinearGradient(150, 60, 850, 940); g1.addColorStop(0, '#ffe58a'); g1.addColorStop(0.35, '#ffc22e'); g1.addColorStop(0.6, '#f0a010'); g1.addColorStop(1, '#ffcf4a'); q.fillStyle = g1; q.fillRect(0, 0, 1000, 1000); q.lineWidth = 26; q.strokeStyle = '#c07c08'; q.beginPath(); q.arc(500, 500, 420, 0, 7); q.stroke(); for (let i = 0; i < 48; i++) { q.fillStyle = '#c07c08'; q.beginPath(); q.arc(500 + Math.cos(i * 0.1309) * 458, 500 + Math.sin(i * 0.1309) * 458, 9, 0, 7); q.fill(); } cnStar(q, '#c07c08', 400, 210); cnStar(q, '#ffe9a0', 392, 176); txt(q, 'PURE GOLD', 500, 706, 104, '#a86604');
  q.globalCompositeOperation = 'destination-out'; for (const [x, y, r, th] of cnBlobs) { const z = clamp((k * 1.08 - th) / 0.08); if (z > 0) { rag(q, x, y, r * z, r * z, x, 11, 0.3); q.fill(); } } c.save(); c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 14; c.shadowOffsetX = 6; c.shadowOffsetY = 10; c.drawImage(cnGold, 0, 0); c.restore(); }); }
const bigG = dyn('big'); { const m = lit(CN.tex, 0.1, 0.35); m.metalness = 0.15; const side = mat(0xd8940e, 0.35, 0.4), c = add(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 72), [side, m, m], 0, 0, 0, bigG); c.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'YXZ'); c.rotation.set(Math.PI / 2, 0, 0); c.rotation.y = 0; c.geometry.rotateY(Math.PI / 2); add(new THREE.TorusGeometry(0.4, 0.028, 14, 80), side, 0, 0, 0, bigG); }
const flakes = Array.from({ length: 40 }, (_, i) => { const m = add(new THREE.CircleGeometry(0.03 + 0.03 * hash(i), 6), mat(0xffbe28, 0.35, 0.3, { side: THREE.DoubleSide, emissive: 0x7a4800, emissiveIntensity: 0.5 }), 0, 0, 0, scene); m.visible = false; return m; });
function bigCoin(t, x, y, z, s, a, b, ry = 0) { const k = seg(t, a, b); peel(k); show('big', x, y, z, s, ry); flakes.forEach((m, i) => { const [bx0, by0, , th] = cnBlobs[(i * 7) % 95], q = t - lerp(a, b, th / 1.08); m.visible = q > 0 && q < 0.9; m.position.set(x + (bx0 - 500) / 1000 * 0.8 * s + 0.12 * (hash(i) - 0.5) * q, y - (by0 - 500) / 1000 * 0.8 * s + 0.25 * q - 2.6 * q * q, z + 0.05 + 0.35 * q * hash(i * 3)); m.rotation.set(q * 9 + i, q * 7, i); }); }

// ---------- 3. the boss's site trailer ----------
const trG = indoor('trailer', { h: 2.9, wall: panel('#c08a4a', '#7a4a34', '#ecd6a8'), floor: planks([112, 88, 74], '#2e2018'), hemi: [0xffecd4, 0x7a5a48, 0.55], sun: [0xffdcb0, 0.35, [3, 4, 5]], key: 0xffe0b8, kI: 0.95, ceil: 0xd8c8a8, env: 0.18 });
{ const g = trG; M(g, [[bx(1.9, 0.07, 0.78, 0, 0.74, -2.1), 0xb87a44], [bx(1.75, 0.68, 0.04, 0, 0.36, -1.76), 0x3f5f74], [bx(0.06, 0.7, 0.7, -0.87, 0.35, -2.1), 0x34505f], [bx(0.06, 0.7, 0.7, 0.87, 0.35, -2.1), 0x34505f]], 0.5);
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 16), mat(0x3f78c8, 0.8), -0.62, 0.81, -2.0, g).rotation.z = Math.PI / 2 - 0.1; add(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 16), mat(0xe8eef6, 0.8), -0.6, 0.81, -2.12, g).rotation.z = Math.PI / 2 + 0.12; M(g, [[cy(0.045, 0.04, 0.1, 0.72, 0.83, -1.95, 20), 0xd8392e], [cy(0.04, 0.04, 0.005, 0.72, 0.881, -1.95, 20), 0x3a2014]], 0.4);
  // window to the site, plans on the wall, helmets on hooks, clock
  add(rbox(0.95, 0.85, 0.05, 0.02), mat(0xf0e2c4, 0.6), 1.28, 1.75, -3.37, g); add(new THREE.PlaneGeometry(0.82, 0.72), new THREE.MeshBasicMaterial({ map: canvasTex(600, 520, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#6fb8ea'); s.addColorStop(1, '#e8f2f0'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = '#c98f4a'; c.fillRect(120, 230, 300, 290); c.fillStyle = '#8a4a34'; c.beginPath(); c.moveTo(90, 240); c.lineTo(270, 110); c.lineTo(450, 240); c.fill(); c.strokeStyle = '#f0b020'; c.lineWidth = 14; c.beginPath(); c.moveTo(500, 520); c.lineTo(500, 60); c.lineTo(260, 60); c.stroke(); }) }), 1.28, 1.75, -3.34, g, false); M(g, [[bx(0.03, 0.74, 0.02, 1.28, 1.75, -3.33), 0xf0e2c4], [bx(0.84, 0.03, 0.02, 1.28, 1.75, -3.33), 0xf0e2c4]]);
  sign(g, 0.95, 0.75, 760, (c, w, h) => { c.fillStyle = '#2a62b0'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = 2; for (let i = 0; i < 20; i++) { c.strokeRect(i * 40, -5, 40, h + 10); c.strokeRect(-5, i * 40, w + 10, 40); } c.strokeStyle = '#fff'; c.lineWidth = 7; c.strokeRect(180, 260, 400, 260); c.beginPath(); c.moveTo(140, 270); c.lineTo(380, 90); c.lineTo(620, 270); c.stroke(); c.strokeRect(330, 380, 100, 140); c.strokeRect(220, 310, 80, 80); c.strokeRect(470, 310, 80, 80); }, -1.3, 1.75, -3.36);
  for (const [x, col] of [[-0.62, 0xf0b020], [-0.36, 0xf07a1e], [0.42, 0x3a78c8]]) { const m = add(new THREE.SphereGeometry(0.13, 24, 14, 0, 7, 0, Math.PI / 2), mat(col, 0.35), x, 1.32, -3.28, g); m.scale.z = 0.8; add(rbox(0.29, 0.02, 0.24, 0.008), mat(col, 0.35), x, 1.32, -3.26, g); }
  for (const x of [-0.75, 0.75]) { add(new THREE.CylinderGeometry(0.008, 0.008, 0.4, 6), mat(0x333333), x, 2.7, -2.3, g, false); add(new THREE.ConeGeometry(0.2, 0.17, 28, 1, true), mat(0x2f7a80, 0.4, 0.1, { side: THREE.DoubleSide }), x, 2.45, -2.3, g, false); add(new THREE.SphereGeometry(0.055, 12, 10), bulbM, x, 2.38, -2.3, g, false); } }
// three framed photos: the boss and him, years apart
const phb = [him2d('him', { expr: 'laugh', arms: 'up' }), him2d('boss', { expr: 'laugh', arms: 'up' }), him2d('himShirt', { expr: 'grin', arms: 'guns' }), him2d('boss', { expr: 'grin', arms: 'wave' }), him2d('himWork', { expr: 'laugh', arms: 'wave' }), him2d('boss', { expr: 'laugh', arms: 'hips' })];
[['2009', -0.52, '#8fc8e8', '#5f9a4c'], ['2015', 0, '#f0b878', '#d89a4a'], ['2024', 0.52, '#9fd8c0', '#5a8a7a']].forEach(([yr, x, sk, gr], i) => { add(rbox(0.46, 0.6, 0.04, 0.012), mat(0x5a3424, 0.45), x, 2.02, -3.36, trG); sign(trG, 0.4, 0.54, 640, (c, w, h) => { c.fillStyle = sk; c.fillRect(0, 0, w, h); c.fillStyle = gr; c.fillRect(0, h * 0.62, w, h); c.drawImage(phb[i * 2], -30, 60, 430, 860); c.drawImage(phb[i * 2 + 1], 250, 60, 430, 860); rr(c, 0, h - 170, w, 170, 0, '#fff6e2'); txt(c, yr, w / 2, h - 82, 130, '#8a2f1a'); }, x, 2.02, -3.335).material.alphaTest = 0; });

// papers held up to the camera: one sheet, many texts
const PP = live(900, 1150), ppG = dyn('paper'); add(rbox(0.72, 0.92, 0.012, 0.004), mat(0xe8dcc4, 0.8), 0, 0, -0.008, ppG); { const m = add(new THREE.PlaneGeometry(0.72, 0.92), lit(PP.tex, 0.05), 0, 0, 0, ppG); m.castShadow = false; ppG.sheet = m; }
const stampTxt = (c, s, x, y, z, col, r = -0.16, k = 1) => { c.save(); c.translate(x, y); c.rotate(r); c.scale(k, k); c.font = `900 ${z}px Montserrat`; const w = c.measureText(s).width + z * 0.6; c.lineWidth = z * 0.12; c.strokeStyle = col; rr(c, -w / 2, -z * 0.75, w, z * 1.5, 26, 'rgba(255,250,240,0.92)'); c.stroke(); txt(c, s, 0, z * 0.04, z, col); c.restore(); };
const phJ = him2d('jerk', { expr: 'smug' }), rows = (c, y, n, w0 = 520) => { for (let i = 0; i < n; i++) { c.fillStyle = '#c9bfae'; c.fillRect(80, y + i * 58, w0 + 200 * hash(i), 20); } };
function paper(mode, k = 0) { PP.draw(mode + Math.round(k * 30), (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h);
  if (mode === 'quit') { rows(c, 90, 4); txt(c, 'I QUIT!', w / 2, 560, 210, '#d8202a'); txt(c, "(I'M RICH NOW)", w / 2, 740, 92, '#2a2024'); rows(c, 900, 3, 300); }
  if (mode === 'fire') { rr(c, 0, 0, w, 210, 0, '#8a2f3a'); txt(c, 'TERMINATION', w / 2, 112, 112, '#fff'); rr(c, 70, 260, 330, 390, 20, '#9fc4e0'); c.save(); c.beginPath(); c.roundRect(70, 260, 330, 390, 20); c.clip(); c.drawImage(phJ, 60, 0, 400, 480, 70, 260, 330, 396); c.restore(); c.lineWidth = 9; c.strokeStyle = '#2a2024'; c.beginPath(); c.roundRect(70, 260, 330, 390, 20); c.stroke(); txt(c, 'DATE:', 440, 330, 60, '#2a2024', 900, 'left'); txt(c, 'THIS', 440, 430, 92, '#d8202a', 900, 'left'); txt(c, 'FRIDAY', 440, 530, 92, '#d8202a', 900, 'left'); rows(c, 730, 5); if (k > 0) stampTxt(c, "YOU'RE FIRED", w / 2, 820, 104, '#d8202a', -0.1, 1 + 0.9 * (1 - Math.min(1, k))); }
  if (mode === 'late') { rr(c, 0, 0, w, 190, 0, '#2f5a7a'); txt(c, 'TIME SHEET', w / 2, 102, 124, '#fff'); ['MON', 'TUE', 'WED', 'THU', 'FRI'].forEach((d, i) => { const y = 290 + i * 178; c.fillStyle = i % 2 ? '#f4ead6' : '#fffaf0'; c.fillRect(0, y - 88, w, 176); txt(c, d, 60, y, 84, '#2a2024', 900, 'left'); txt(c, ['9:47', '10:20', '11:05', '10:58', 'NOON'][i], 335, y, 66, '#5a5048', 800, 'left'); const q = clamp(k * 5 - i); if (q > 0) stampTxt(c, 'LATE', 745, y, 70, '#d8202a', -0.12 + 0.05 * i, 1 + 0.8 * (1 - q)); }); }
  if (mode === 'rule') { rr(c, 0, 0, w, 250, 0, '#e8a81f'); txt(c, 'SITE RULE', w / 2, 132, 140, '#2a2024'); txt(c, 'FINDERS', w / 2, 460, 168, '#1f7a4a'); txt(c, 'KEEPERS', w / 2, 650, 168, '#1f7a4a'); txt(c, 'found it in a wall?', w / 2, 850, 74, '#5a5048', 800); txt(c, "it's yours!", w / 2, 940, 74, '#5a5048', 800); }
  if (mode === 'receipt') { txt(c, 'RECEIPT', w / 2, 130, 140, '#2a2024'); c.setLineDash([22, 16]); c.lineWidth = 6; c.strokeStyle = '#8a8072'; c.beginPath(); c.moveTo(60, 230); c.lineTo(w - 60, 230); c.moveTo(60, 760); c.lineTo(w - 60, 760); c.stroke(); c.setLineDash([]); txt(c, '200 x GOLD COIN', 70, 350, 78, '#2a2024', 900, 'left'); txt(c, '(FAKE)', 70, 460, 110, '#d8202a', 900, 'left'); txt(c, '1 x OLD BOX', 70, 590, 70, '#5a5048', 800, 'left'); txt(c, 'free', w - 70, 590, 70, '#5a5048', 800, 'right'); txt(c, 'TOTAL', 70, 900, 92, '#2a2024', 900, 'left'); txt(c, '$40', w - 70, 900, 170, '#1f9a44', 900, 'right'); } }); }

// ---------- 4. his place, at night, and the shop on the laptop ----------
const hoG = indoor('home', { h: 2.9, wall: panel('#3a5488', '#2a3358', '#7a92c8'), floor: planks([112, 84, 72], '#2a1c1c'), hemi: [0xb8c4f0, 0x5a4a4a, 0.5], sun: [0x9ab0f0, 0.25, [-3, 4, 4]], key: 0xffd8a8, kI: 1.0, ceil: 0x2b3358, env: 0.15 });
{ const g = hoG; M(g, [[bx(1.8, 0.07, 0.75, 0, 0.72, -1.75), 0xa8683a], [bx(1.6, 0.12, 0.05, 0, 0.63, -1.42), 0x8a5230], ...[-0.8, 0.8].map((x) => [bx(0.08, 0.7, 0.08, x, 0.35, -1.5), 0x8a5230])], 0.5);
  add(new THREE.CylinderGeometry(0.09, 0.11, 0.03, 24), mat(0xe8b848, 0.35, 0.4), -0.68, 0.77, -1.85, g); add(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 10), mat(0xe8b848, 0.35, 0.4), -0.68, 0.95, -1.85, g); add(new THREE.ConeGeometry(0.16, 0.2, 28, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.1, 0.55), side: THREE.DoubleSide }), -0.68, 1.2, -1.85, g, false);
  M(g, [[cy(0.045, 0.04, 0.1, 0.62, 0.81, -1.62, 20), 0x2fa39a]], 0.4); add(rbox(0.78, 0.95, 0.05, 0.02), mat(0xf0e6d0, 0.6), 1.25, 1.75, -3.37, g); add(new THREE.PlaneGeometry(0.66, 0.83), new THREE.MeshBasicMaterial({ map: canvasTex(400, 500, (c, w, h) => { c.fillStyle = '#141a4a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = '#fff'; c.fillRect(hash(i) * w, hash(i * 3) * h, 4, 4); } c.fillStyle = '#ffe9b0'; c.beginPath(); c.arc(270, 150, 60, 0, 7); c.fill(); }) }), 1.25, 1.75, -3.34, g, false); M(g, [[bx(0.03, 0.84, 0.02, 1.25, 1.75, -3.33), 0xf0e6d0], [bx(0.68, 0.03, 0.02, 1.25, 1.75, -3.33), 0xf0e6d0]]); }
// the plan, drawn on his board stroke by stroke
const BD = live(1400, 1180), bdG = new THREE.Group(); hoG.add(bdG); bdG.position.set(0, 0.42, 0); bdG.scale.set(0.76, 0.76, 1); add(rbox(1.72, 1.46, 0.05, 0.02), mat(0x8a5a34, 0.6), 0, 1.86, -3.36, bdG); { const m = add(new THREE.PlaneGeometry(1.6, 1.35), lit(BD.tex, 0.1), 0, 1.86, -3.325, bdG); m.castShadow = false; }
const jShout = him2d('jerk', { expr: 'laugh', rich: true, arms: 'up' });
function planBoard(a) { BD.draw('b' + Math.round(a * 60), (c, w, h) => { c.fillStyle = '#f4efe2'; c.fillRect(0, 0, w, h); grain(c, w, h, 900, '120,100,70', 0.08, 4); txt(c, 'THE PLAN', w / 2, 120, 150, '#2a2024'); c.lineWidth = 12; c.strokeStyle = '#d8202a'; c.beginPath(); c.moveTo(330, 210); c.lineTo(330 + 740 * clamp(a * 5), 214); c.stroke(); const I = [(x, y) => { rr(c, x - 110, y - 40, 220, 130, 12, '#5a7a5c'); for (let i = 0; i < 7; i++) { c.fillStyle = '#ffc022'; c.strokeStyle = '#8a5a08'; c.lineWidth = 6; c.beginPath(); c.arc(x - 80 + i * 27, y - 44 - 22 * (i % 2), 28, 0, 7); c.fill(); c.stroke(); } }, (x, y) => { for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) rr(c, x - 125 + k * 88 - (r % 2) * 20, y - 110 + r * 46, 80, 38, 6, '#c8704a'); rr(c, x - 60, y - 40, 120, 84, 8, '#5a7a5c'); }, (x, y) => c.drawImage(jShout, 20, 10, 470, 560, x - 135, y - 165, 270, 322), (x, y) => { txt(c, 'BYE!', x, y - 10, 130, '#d8202a'); c.lineWidth = 16; c.strokeStyle = '#1f7a4a'; c.beginPath(); c.moveTo(x - 110, y + 96); c.lineTo(x + 90, y + 96); c.moveTo(x + 50, y + 60); c.lineTo(x + 94, y + 96); c.lineTo(x + 50, y + 132); c.stroke(); }];
  [[360, 440, '1. FAKE GOLD'], [1040, 440, '2. IN THE WALL'], [360, 860, '3. HE "WINS"'], [1040, 860, '4.']].forEach(([x, y, s], i) => { const q = clamp((a - 0.08 - i * 0.2) / 0.12); if (q <= 0) return; c.save(); c.translate(x, y); const z = backOut(q); c.scale(z, z); c.translate(-x, -y); I[i](x, y + 10); txt(c, s, x, y + 205, 66, '#2a2024'); c.restore(); }); }); }
const LP = live(1200, 800), lpG = dyn('lap'), lpB = dyn('lapBack'); for (const [g, back] of [[lpG, 0], [lpB, 1]]) { const m = mat(0xb8bcc8, 0.35, 0.4); add(rbox(0.6, 0.02, 0.38, 0.006), m, 0, 0.01, 0, g); if (!back) M(g, [[bx(0.52, 0.004, 0.2, 0, 0.022, -0.04), 0x2a2c36], [bx(0.16, 0.004, 0.09, 0, 0.022, 0.12), 0x9a9eac]], 0.6); const s = new THREE.Group(); s.position.set(0, 0.02, back ? 0.19 : -0.19); s.rotation.x = back ? 0.2 : -0.2; g.add(s); add(rbox(0.6, 0.41, 0.014, 0.006), m, 0, 0.205, 0, s); if (back) add(new THREE.PlaneGeometry(0.2, 0.05), lit(canvasTex(400, 100, (c) => { c.fillStyle = '#ffd23f'; c.fillRect(0, 0, 400, 100); txt(c, 'TOP SECRET', 200, 54, 56, '#2a2024'); }), 0.1), 0, 0.21, 0.009, s, false); else { const q = add(new THREE.PlaneGeometry(0.57, 0.38), new THREE.MeshBasicMaterial({ map: LP.tex, color: new THREE.Color(0.86, 0.86, 0.86) }), 0, 0.205, 0.0085, s, false); void q; } }
function shopPage(a, clicked) { LP.draw([Math.round(a * 60), Math.round(clicked * 20)].join(), (c, w, h) => { c.fillStyle = '#eef2f8'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 116, 0, '#6a35b8'); txt(c, 'PRANKMART', 50, 62, 74, '#fff', 900, 'left'); rr(c, 760, 28, 390, 62, 30, '#fff'); txt(c, 'fake gold', 790, 60, 44, '#6a6478', 800, 'left');
  rr(c, 50, 160, 500, 590, 30, '#fff'); for (let i = 0; i < 34; i++) { const x = 300 + (hash(i * 3) - 0.5) * 330 * (1 - i / 60), y = 640 - i * 9 - 20 * hash(i); c.fillStyle = '#ffc22e'; c.strokeStyle = '#9a6208'; c.lineWidth = 7; c.beginPath(); c.ellipse(x, y, 62, 40, 0, 0, 7); c.fill(); c.stroke(); cnStar2(c, x, y, 22); }
  txt(c, 'GOLD COINS*', 600, 220, 82, '#1f1a2a', 900, 'left'); txt(c, '*NOT gold', 600, 306, 60, '#d8202a', 900, 'left'); txt(c, '200 pieces', 600, 382, 52, '#6a6478', 800, 'left'); txt(c, '$40', 600, 505, 170, '#1f9a44', 900, 'left'); rr(c, 600, 618, 540, 130, 60, clicked > 0 ? '#1f9a44' : '#ff8a1c'); txt(c, clicked > 0 ? 'ORDERED!' : 'BUY NOW', 870, 686, 82, '#fff');
  const u = smooth(clamp(a)), x = lerp(1120, 900, u), y = lerp(330, 690, u); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 96); c.lineTo(x + 24, y + 74); c.lineTo(x + 44, y + 114); c.lineTo(x + 64, y + 104); c.lineTo(x + 44, y + 66); c.lineTo(x + 76, y + 66); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#111'; c.stroke(); }); }
function cnStar2(c, x, y, r) { c.fillStyle = '#b87808'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.44 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.7); } c.fill(); }

// the made-up photo app on the coworker's phone
const PH = live(640, 1240), phG = dyn('phone'); add(rbox(0.68, 1.28, 0.05, 0.05), mat(0x1c1c24, 0.3, 0.2), 0, 0, -0.03, phG); add(new THREE.PlaneGeometry(0.62, 1.2), new THREE.MeshBasicMaterial({ map: PH.tex, color: new THREE.Color(0.84, 0.84, 0.84) }), 0, 0, 0.001, phG, false);
const PICS = [['him', 'laugh', 'dance', '#7a4fd0'], ['himPj', 'yawn', 'wave', '#3f6ab8'], ['himKnit', 'grin', 'guns', '#2f9a8a'], ['himSuit', 'smug', 'hips', '#c8742e'], ['himShirt', 'happy', 'up', '#d8507a'], ['himPj', 'full', 'eat', '#5a8a3a'], ['himKnit', 'scream', 'cheeks', '#b83a3a'], ['him', 'grin', 'clap', '#d8a020']].map(([id, e, a, bg], i) => [him2d(id, { expr: e, arms: a, hat: i === 0 || i === 6 }), bg]);
function phoneApp(sc, lock, zoom) { PH.draw([Math.round(sc * 300), Math.round(lock * 24), Math.round(zoom * 24)].join(), (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); const y0 = 430 - sc * 330; c.save(); c.beginPath(); c.rect(0, 150, w, h); c.clip();
  c.fillStyle = '#ffd8b0'; c.beginPath(); c.arc(120, y0 - 170, 82, 0, 7); c.fill(); c.save(); c.beginPath(); c.arc(120, y0 - 170, 76, 0, 7); c.clip(); c.drawImage(PICS[2][0], 60, 0, 400, 400, 40, y0 - 256, 160, 160); c.restore(); txt(c, 'his_page', 230, y0 - 205, 58, '#1f1a2a', 900, 'left'); txt(c, 'private account', 230, y0 - 138, 42, '#8a8494', 800, 'left');
  PICS.concat(PICS).forEach(([p, bg], i) => { const x = (i % 2) * 322, y = y0 - 50 + Math.floor(i / 2) * 322; c.fillStyle = bg; c.fillRect(x, y, 314, 314); c.save(); c.beginPath(); c.rect(x, y, 314, 314); c.clip(); c.drawImage(p, 0, 0, 512, 512, x + 7, y + 14, 300, 300); c.restore(); }); c.restore();
  const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#12b5a6'); g.addColorStop(1, '#2f6fe0'); c.fillStyle = g; c.fillRect(0, 0, w, 150); txt(c, 'PicPal', 40, 84, 92, '#fff', 900, 'left'); c.strokeStyle = '#fff'; c.lineWidth = 10; c.strokeRect(520, 44, 76, 62); c.beginPath(); c.arc(558, 76, 16, 0, 7); c.stroke();
  if (lock < 1) { c.save(); c.globalAlpha = 1 - lock; c.fillStyle = 'rgba(20,16,30,0.8)'; c.fillRect(0, 150, w, h); c.translate(w / 2, 600); c.rotate(0.5 * lock); c.scale(1 + lock, 1 + lock); c.lineWidth = 40; c.strokeStyle = '#e8ecf4'; c.beginPath(); c.arc(0, -90, 74, Math.PI, 0); c.stroke(); rr(c, -120, -90, 240, 190, 30, '#ffc22e'); c.fillStyle = '#2a2024'; c.beginPath(); c.arc(0, -8, 26, 0, 7); c.fill(); c.fillRect(-11, 0, 22, 54); txt(c, 'PRIVATE', 0, 190, 100, '#fff'); c.restore(); }
  if (zoom > 0) { const z = backOut(zoom), s = 560 * z; c.save(); c.translate(w / 2, 700); c.rotate(-0.05); c.fillStyle = '#fff'; c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 40; c.fillRect(-s / 2 - 16, -s / 2 - 16, s + 32, s + 110); c.shadowBlur = 0; c.fillStyle = PICS[0][1]; c.fillRect(-s / 2, -s / 2, s, s); c.drawImage(PICS[0][0], 0, 0, 512, 512, -s / 2, -s / 2, s, s); if (z > 0.8) txt(c, 'HAHAHA!', 0, s / 2 + 44, 72, '#d8202a'); c.restore(); } }); }

// ---------- 5. the house from outside: wreck, then new ----------
const exG = outdoor('house', { sky: ['#4f9fe0', '#8cc8f0', '#d4ecf6'], cloud: 'rgba(255,255,255,0.8)', woods: ['#4f8a4a', '#5f9a54', '#447a42'], hills: ['#8fbf8a'], ground: ['#6a9a50', '#7aac5c', '#5f8e48', '#86b868'], pano: 0.72, bg: 0x8cc8f0, hemi: [0xdce8f4, 0x7a8a68, 0.5], sun: [0xffe4bc, 0.4, [-4, 4, 4]], key: 0xffe4c8, kI: 0.75, env: 0.16 });
const clap = (col, dark, old) => (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 50) { c.fillStyle = dark; c.fillRect(0, y, w, 6); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(0, y + 6, w, 6); } if (old) { for (let i = 0; i < 70; i++) { rag(c, hash(i) * w, hash(i * 3) * h, 20 + 50 * hash(i * 5), 10 + 22 * hash(i * 7), i, 10, 0.4); c.fillStyle = i % 2 ? '#6a6458' : '#a49a86'; c.fill(); } c.strokeStyle = '#4a443a'; c.lineWidth = 6; for (let i = 0; i < 5; i++) { let x = hash(i * 9) * w, y = hash(i * 4) * h; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += 40 * (hash(i * 7 + k) - 0.4); y += 36; c.lineTo(x, y); } c.stroke(); } } };
const FW = 4.2, FH = 2.7, FP = 420, newDraw = clap('#d9983a', '#a86c1c', false), facT = [canvasTex(1764, 1134, newDraw), canvasTex(1764, 1134, (c, w, h) => { newDraw(c, w, h); cutMan(c, w / 2, h + 0.045 * FP, FP); })];
const roof = (g, col, tr) => { const s = new THREE.Shape(); s.moveTo(-2.4, 0); s.lineTo(0, 1.35); s.lineTo(2.4, 0); s.closePath(); add(new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false }), mat(col, 0.85), 0, FH - 0.02, -3.75, g); for (const d of [-1, 1]) { const m = add(new THREE.BoxGeometry(2.85, 0.12, 0.7), mat(tr, 0.7), d * 1.2, FH + 0.68, -3.5, g); m.rotation.z = -d * 0.512; } };
const win = (g, x, y, fr, gl, old) => { M(g, [[bx(0.78, 0.98, 0.07, x, y, -3.33), fr]], 0.6); add(new THREE.PlaneGeometry(0.64, 0.84), old ? mat(0x20242c, 0.3) : glow(0.62, 0.8, 0.95), x, y, -3.29, g, false); if (!old) M(g, [[bx(0.035, 0.84, 0.02, x, y, -3.28), fr], [bx(0.64, 0.035, 0.02, x, y, -3.28), fr], [bx(0.84, 0.16, 0.16, x, y - 0.57, -3.22), 0x8a4a34]], 0.6); else for (const [dy, r] of [[0.2, 0.22], [-0.18, -0.17]]) { const m = add(new THREE.BoxGeometry(0.95, 0.13, 0.03), mat(0xa8845a, 0.9), x, y + dy, -3.26, g); m.rotation.z = r; } };
const oldH = new THREE.Group(), newH = new THREE.Group(); exG.add(oldH, newH); const facade = [];
{ add(new THREE.PlaneGeometry(FW, FH), mat(0xffffff, 0.95, 0, { map: canvasTex(1764, 1134, clap('#8c8576', '#5f594c', true)) }), 0, FH / 2, -3.42, oldH); roof(oldH, 0x7d7666, 0x4a443c); win(oldH, -0.95, 1.5, 0x9a927e, 0, true); win(oldH, 0.95, 1.5, 0x9a927e, 0, true); M(oldH, [[bx(0.86, 1.9, 0.06, 0, 0.95, -3.38), 0x6a6050], [bx(0.72, 1.8, 0.04, 0.03, 0.9, -3.35), 0x5a4030]], 0.9);
  facade.push(...wallPlane(newH, FW, FH, facT[0], 0, FH / 2, -3.38)); roof(newH, 0xe0a850, 0xb8432e); win(newH, -1.25, 1.55, 0xfdf4e0, 0); win(newH, 1.25, 1.55, 0xfdf4e0, 0); posy(newH, -1.25, 1.1, -3.16, 1.3, 2); posy(newH, 1.25, 1.1, -3.16, 1.3, 5); posy(newH, -1.45, 1.1, -3.16, 1.1, 7); posy(newH, 1.45, 1.1, -3.16, 1.1, 9); M(newH, [[bx(0.09, FH, 0.08, -2.05, FH / 2, -3.33), 0xfdf4e0], [bx(0.09, FH, 0.08, 2.05, FH / 2, -3.33), 0xfdf4e0], [bx(FW, 0.13, 0.08, 0, FH - 0.03, -3.33), 0xfdf4e0], [bx(FW, 0.2, 0.09, 0, 0.1, -3.34), 0x8a7a6c]], 0.6); }
const exDoor = new THREE.Group(); newH.add(exDoor); M(exDoor, [[bx(0.92, 1.98, 0.06, 0, 0.99, -3.32), 0xfdf4e0], [bx(0.76, 1.88, 0.05, 0, 0.94, -3.28), 0x2d7f80], [bx(0.3, 0.55, 0.03, -0.17, 1.3, -3.255), 0x3f9a9a], [bx(0.3, 0.55, 0.03, 0.17, 1.3, -3.255), 0x3f9a9a], [bx(0.3, 0.5, 0.03, -0.17, 0.5, -3.255), 0x3f9a9a], [bx(0.3, 0.5, 0.03, 0.17, 0.5, -3.255), 0x3f9a9a], [bx(0.05, 0.05, 0.06, 0.32, 0.92, -3.23), 0xf0b83a]], 0.45);
{ const dark = add(new THREE.PlaneGeometry(3.4, 2.5), mat(0x4a3a30, 0.95), 0, 1.25, -4.1, exG, false); void dark; hedge(exG, -1.75, -3.1, 0.8, 0.5, 0.35); hedge(exG, 1.75, -3.1, 0.8, 0.5, 0.35); tree(exG, -3.1, -4.2, 1.35); tree(exG, 3.2, -4.4, 1.5); const p = add(rbox(1.0, 0.03, 3.2, 0.01), mat(0xb8ac9c, 0.9), 0, 0.0, -1.8, exG); p.castShadow = false; }
const vanG = dyn('van'); { const g = vanG; add(rbox(1.5, 0.85, 0.7, 0.09), mat(0xe9e2d2, 0.35), 0, 0.68, 0, g); add(rbox(0.6, 0.55, 0.68, 0.1), mat(0xe9e2d2, 0.35), 0.92, 0.53, 0, g); add(rbox(0.3, 0.26, 0.69, 0.05), mat(0x2a3a4a, 0.15), 1.0, 0.66, 0.005, g); add(rbox(2.05, 0.1, 0.73, 0.03), mat(0xf07a1e, 0.4), 0.18, 0.4, 0, g); for (const x of [-0.45, 0.85]) { const w = add(new THREE.CylinderGeometry(0.17, 0.17, 0.78, 26), mat(0x1c1c20, 0.7), x, 0.17, 0, g); w.rotation.x = Math.PI / 2; const h = add(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 20), mat(0xc8ccd4, 0.3, 0.4), x, 0.17, 0, g); h.rotation.x = Math.PI / 2; } sign(g, 1.3, 0.42, 1000, (c, w, h) => { txt(c, 'OLD & NEW', w / 2, 110, 160, '#2d5a80'); txt(c, 'HOME RENOVATIONS', w / 2, 240, 88, '#e0601a'); }, -0.05, 0.8, 0.355); M(g, [[bx(1.5, 0.05, 0.1, -0.05, 1.17, -0.2), 0xf0b020], [bx(1.5, 0.05, 0.1, -0.05, 1.17, 0.1), 0xf0b020]]); }

// ---------- 6. the lottery of his dreams ----------
const loG = indoor('lotto', { h: 3.2, wall: (c, w, h) => { for (let i = 0; i < 32; i++) { const s = c.createLinearGradient(i * 32, 0, i * 32 + 32, 0); s.addColorStop(0, '#3f1468'); s.addColorStop(0.5, '#8a3ac0'); s.addColorStop(1, '#3f1468'); c.fillStyle = s; c.fillRect(i * 32, 0, 33, h); } }, floor: (c, w, h) => { for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { c.fillStyle = (i + k) % 2 ? '#d8a030' : '#3a1458'; c.fillRect(i * 256, k * 256, 256, 256); } }, fr: 0.25, hemi: [0xf4dcff, 0x6a3a7a, 0.55], sun: [0xffe0b0, 0.35, [3, 4, 5]], key: 0xffe4c0, kI: 1.0, ceil: 0x3f1468, env: 0.25 });
const ballCol = [0xe0355a, 0xffc22e, 0x2fa3e0, 0x3fb86a, 0xf07a1e], lotBalls = Array.from({ length: 26 }, (_, i) => add(new THREE.SphereGeometry(0.085, 20, 14), mat(ballCol[i % 5], 0.25), 0, 0, 0, loG));
{ const g = loG; add(new THREE.SphereGeometry(0.62, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false }), 0, 1.72, -2.95, g, false); add(new THREE.TorusGeometry(0.63, 0.03, 12, 60), mat(0xffc22e, 0.3, 0.5), 0, 1.72, -2.95, g); add(new THREE.CylinderGeometry(0.3, 0.45, 1.1, 36), mat(0xffb41e, 0.3, 0.5), 0, 0.55, -2.95, g); const l = []; for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283; const s = new THREE.SphereGeometry(0.035, 10, 8); s.translate(Math.cos(a) * 0.74, 1.72 + Math.sin(a) * 0.74, -2.98); l.push(s); } add(mergeGeometries(l), bulbM, 0, 0, 0, g, false); add(new THREE.CylinderGeometry(1.0, 1.1, 0.14, 48), mat(0xd8a030, 0.35, 0.3), 0, 0.0, -2.0, g); }
function lotto(t) { lotBalls.forEach((m, i) => { const a = t * (3 + 2 * hash(i)) + i, r = 0.46 * Math.sqrt(hash(i * 3)), b = t * (2 + 3 * hash(i * 7)) + i * 2; m.position.set(Math.cos(a) * r, 1.72 + Math.sin(b) * 0.42 * Math.sqrt(Math.max(0, 1 - r * r / 0.24)), -2.95 + Math.sin(a) * r * 0.7); }); }

// ---------- 7. a workbench: close-ups ----------
const beG = indoor('bench', { h: 3.1, open: false, wall: (c, w, h) => { plaster(c, w, h, 280, 0); }, floor: planks([118, 86, 62], '#3a2518'), hemi: [0xffecd4, 0x7a5a40, 0.5], sun: [0xffe2b8, 0.4, [-3, 4, 4]], key: 0xffe0b4, kI: 0.9, ceil: 0xb8ac98, env: 0.32 });
{ const g = beG; for (let i = 0; i < 5; i++) add(rbox(2.6, 0.07, 0.19, 0.012), mat([0xb87f48, 0xa8703c, 0xc08850][i % 3], 0.7), 0, 0.72, -2.0 + i * 0.195, g); M(g, [[bx(2.5, 0.14, 0.05, 0, 0.62, -1.15), 0x8a5a30]], 0.7); add(new THREE.SphereGeometry(0.09, 18, 14), bulbM, 0.55, 2.3, -3.0, g, false); M(g, [[bx(0.06, 3, 0.12, -1.0, 1.5, -3.3), 0xc99a62], [bx(0.06, 3, 0.12, -1.6, 1.5, -3.3), 0xc99a62]], 0.8); }

// what the finders found
{ const g = dyn('loot'); add(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 28), new THREE.MeshPhysicalMaterial({ color: 0xd8f0f0, roughness: 0.08, transparent: true, opacity: 0.35, depthWrite: false }), -0.17, 0.15, 0, g, false); add(new THREE.CylinderGeometry(0.125, 0.125, 0.04, 28), mat(0xc8963a, 0.35, 0.5), -0.17, 0.32, 0, g); for (let i = 0; i < 5; i++) { bundle(g, -0.17 + 0.02 * (hash(i) - 0.5), 0.015 + i * 0.052, 0, hash(i * 3) * 3, 0.85); } }
{ const g = dyn('gems'), pts = []; add(new THREE.CylinderGeometry(0.09, 0.04, 0.12, 24, 1, true), mat(0xffc22e, 0.25, 0.5, { side: THREE.DoubleSide }), 0.19, 0.2, 0, g); add(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 10), mat(0xffc22e, 0.25, 0.5), 0.19, 0.09, 0, g); add(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 24), mat(0xffc22e, 0.25, 0.5), 0.19, 0.01, 0, g); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; const s = new THREE.SphereGeometry(0.018, 12, 8); s.translate(0.19 + Math.cos(a) * 0.105, 0.24 - 0.07 * (0.5 + 0.5 * Math.sin(a)) * (Math.sin(a) > 0 ? 1.8 : 0.6), Math.sin(a) * 0.1); pts.push(s); } add(mergeGeometries(pts), mat(0xfff4e8, 0.15), 0, 0, 0, g); for (const [x, c] of [[0.05, 0xe0355a], [0.33, 0x2fa3e0]]) add(new THREE.OctahedronGeometry(0.045, 0), mat(c, 0.1, 0.1, { emissive: c, emissiveIntensity: 0.3 }), x, 0.05, 0.08, g); }
// a sledgehammer
{ const g = dyn('hammer'); add(new THREE.CylinderGeometry(0.018, 0.02, 0.85, 12), mat(0xc99a5a, 0.6), 0, 0.42, 0, g); add(rbox(0.3, 0.13, 0.13, 0.02), mat(0x5a6270, 0.35, 0.5), 0, 0.86, 0, g); add(new THREE.BoxGeometry(0.03, 0.135, 0.135), mat(0xd8392e, 0.5), -0.09, 0.86, 0, g); }
// a lightbulb for the idea
{ const g = dyn('bulb'); add(new THREE.SphereGeometry(0.12, 26, 20), glow(1.35, 1.05, 0.35), 0, 0.05, 0, g, false); add(new THREE.CylinderGeometry(0.055, 0.045, 0.1, 18), mat(0xb8bcc8, 0.3, 0.5), 0, -0.11, 0, g); }
// a framed receipt with one coin
{ const g = dyn('frame'); add(rbox(0.86, 0.9, 0.06, 0.02), mat(0xc8923a, 0.35, 0.4), 0, 0, 0, g); sign(g, 0.74, 0.78, 760, (c, w, h) => { c.fillStyle = '#fff6e2'; c.fillRect(0, 0, w, h); txt(c, 'BEST', w / 2, 100, 130, '#8a2f1a'); txt(c, '$40', w / 2, 300, 260, '#1f9a44'); txt(c, 'EVER SPENT', w / 2, 480, 96, '#8a2f1a'); }, 0, 0, 0.034).material.alphaTest = 0; const m = add(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 40), [mat(0xffb41e, 0.3, 0.5), ...[0, 1].map(() => mat(0xffffff, 0.3, 0.3, { map: coinFace }))], 0, -0.27, 0.05, g); m.rotation.x = Math.PI / 2; }
// speech bubbles
function bubble(name, lines, w, col = '#2a2024', tail = 1, bg = '#fff') { const g = dyn(name), pw = 900, ph = 120 + lines.length * 170, t = canvasTex(pw, ph + 90, (c) => { c.lineJoin = 'round'; c.lineWidth = 18; c.strokeStyle = '#17110f'; c.fillStyle = bg; c.beginPath(); c.roundRect(14, 14, pw - 28, ph - 20, 90); c.stroke(); c.fill(); const x = pw / 2 + tail * 210; c.beginPath(); c.moveTo(x - 60, ph - 22); c.lineTo(x + tail * 60, ph + 74); c.lineTo(x + 50, ph - 22); c.stroke(); c.fill(); c.fillRect(x - 58, ph - 50, 106, 40); lines.forEach((s, i) => { let z = 160; c.font = `900 ${z}px Montserrat`; z = Math.min(z, z * (pw - 120) / c.measureText(s).width); txt(c, s, pw / 2, 140 + i * 165, z, col); }); }); add(new THREE.PlaneGeometry(w, w * (ph + 90) / pw), new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, color: new THREE.Color(0.88, 0.88, 0.88) }), 0, 0, 0, g, false); }
bubble('bNice', ['NICE', 'OVERALLS!'], 0.72, '#d8202a', -1); bubble('bBlah', ['BL\u00c4H BL\u00d8H', 'BL\u00c5H?'], 0.72, '#6a35b8', 1); bubble('bDumb', ['YOU ***!'], 0.74, '#d8202a', -1); bubble('bLoser', ['LOSER!'], 0.74, '#d8202a', -1); bubble('bRich', ["I'M RICH!"], 0.9, '#b87808', 1); bubble('bNeed', ["DON'T NEED", 'THIS JOB!'], 0.9, '#d8202a', 1);
const ticket = dyn('ticket'); sign(ticket, 0.34, 0.2, 680, (c, w, h) => { rr(c, 0, 0, w, h, 30, '#ffd21f'); txt(c, 'LOTTERY', w / 2, 100, 120, '#8a2f1a'); for (let i = 0; i < 6; i++) { c.fillStyle = '#fff'; c.beginPath(); c.arc(80 + i * 104, 270, 44, 0, 7); c.fill(); txt(c, String([7, 13, 21, 4, 40, 9][i]), 80 + i * 104, 274, 48, '#2a2024'); } }, 0, 0, 0);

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
const HD = 1.36, ZS = -1.9, ZT = -2.1;      // the duo's head centre; the line people stand on in a room; outside

const SHOTS = [
  // ================= HOOK
  // "A guy found what he thought was a"
  S(0, 'site', null, mv([-0.14, 1.4, 0.72], [0.04, 1.34, 0.25], [0, 1.1, -1.9], 45, [0, 1.15, -1.8]), [P('jerk', 0, (tl, t) => ({ expr: t < 0.75 ? 'shock' : 'laugh', gaze: 0, gazeY: 1, arms: 'hold', bob: t > 0.75 }), -1.9)], { hole: 1, box: [0, 0.62, -1.62, 0.95, { jig: 1, lid: 1.5 }], glint: [0, 0.9, -1.5, 0.34], gold: [0, 0.95, -1.0, 0.5] }),
  // "fortune hidden inside"
  S(1.34, 'bench', 'push', mv([-0.2, 1.62, -0.05], [0.1, 1.5, -0.42], [0, 0.97, -1.6], 44, [0, 0.98, -1.55], 0.005), [], { box: [0, 0.76, -1.6, 1.05, {}], glint: [0, 1.06, -1.45, 0.3, 0.6], gold: [0.1, 1.45, -1.0, 0.7] }),
  // "a wall at work,"
  S(2.38, 'cav', 'pull', mv([0.12, 1.4, 0.75], [-0.04, 1.36, 0.4], [0, 1.16, CZ], 45, [0, 1.2, -1.6]), [P('jerk', 0, (tl, t) => ({ expr: 'grin', gaze: 0, gazeY: 1, arms: 'cheeks', rich: t > 2.75 }), -2.2)], { box: [0, 0.75, -1.42, 0.8, { lid: 1.5 }], glint: [0, 1.0, -1.3, 0.28, 0.8], gold: [0, 1.0, -0.9, 0.5] }),
  // "and he was so excited that"
  S(3.3, 'site', 'pull', mv([0.2, 1.42, 1.3], [-0.05, 1.34, 0.8], [0, 1.2, ZS], 45, [0, 1.1, ZS]), [P('jerk', 0, (tl, t) => ({ expr: 'laugh', arms: Math.floor(t * 3.4) % 2 ? 'dance' : 'up', rich: true, bob: true }), ZS, (tl) => 0.12 * Math.abs(Math.sin(tl * 9)))], { hole: 1, rain: [2.6, 0, -2.0] }),
  // "he quit his job immediately."  - the letter slaps down
  S(4.54, 'trailer', 'whip 1', mv([-0.12, 1.5, 0.55], [0.04, 1.42, 0.15], [0, 1.2, -2.2], 46, [0, 1.2, -2.3]), [P('boss', 0.27, (tl, t) => ({ expr: t < 4.82 ? 'full0' : 'shock', gaze: -1, gazeY: 0, arms: t < 4.82 ? 'down' : 'up' }), -2.68)], { pap: ['quit', -0.27, 1.16, -1.9, 0.62, 4.84], bang: 4.84 }),
  // "But there was just one problem."
  S(5.86, 'site', 'whip -1', on(0, ZS, HD, 2.6, 2.0, 0.06, 38), [P('herWork', 0, (tl, t) => ({ expr: t < 6.55 ? 'neutral' : 'judge', gaze: t < 6.55 ? 0.5 : 0, arms: t < 6.55 ? 'cross' : 'idea' }), ZS)], { hole: 1 }),
  // "The gold was fake."  - big beat
  S(7.5, 'bench', 'zoom', mv([-0.1, 1.42, 0.25], [0.03, 1.38, 0.0], [0, 1.24, -1.6], 45, [0, 1.3, -1.55], 0.004), [], { big: [0, 1.36, -1.55, 0.78, 7.72, 8.75] }),
  // ================= BUILD
  // "The original poster worked for a construction company"
  S(9.24, 'house', 'pull', mv([-0.22, 1.5, 1.1], [0.02, 1.42, 0.7], [0, 1.24, ZT], 47, [0, 1.2, ZT]), [P('himWork', -0.42, (tl, t) => ({ expr: 'grin', gaze: 0.2, arms: t < 10.3 ? 'wave' : 'hips', bob: true }), ZT), P('herWork', 0.44, (tl, t) => ({ expr: t < 10.3 ? 'happy' : 'neutral', gaze: -0.6, arms: 'hips' }), ZT)], { old: 1, van: [1.3, -2.95] }),
  // "that renovated houses."  - wreck to new
  S(11.2, 'house', 'pull', mv([-0.1, 1.75, 1.7], [0.06, 1.8, 2.3], [0, 1.22, -3.2], 50, [0, 1.6, -3.0], undefined, [0, 1.5, -3.2]), [P('himWork', -0.42, { expr: 'laugh', gaze: 0.4, arms: 'up', bob: true }, ZT), P('herWork', 0.44, { expr: 'grin', gaze: -0.4, arms: 'clap', bob: true }, ZT)], { reno: 11.42, stars: [0, 1.7, -2.6, 11.55, 2.4], van: [1.6, -2.95] }),
  // "Their rule was simple."
  S(12.4, 'trailer', 'push', mv([-0.18, 1.52, 0.6], [0.02, 1.46, 0.2], [0, 1.28, -2.2], 46, [0.2, 1.3, -2.2]), [P('boss', -0.3, (tl, t) => ({ expr: 'grin', gaze: 0.8, arms: 'point', talk: true }), -2.68)], { pap: ['rule', 0.24, 1.27, -2.1, 0.7, 12.5] }),
  // "If workers found money or valuables hidden inside the walls,"
  S(13.46, 'cav', 'whip 1', mv([-0.16, 1.42, 0.75], [0.08, 1.36, 0.35], [0, 1.16, CZ], 45, [0, 1.2, -1.6]), [P('c1', 0, (tl, t) => ({ expr: t < 14.05 ? 'full0' : t < 14.6 ? 'grin' : 'shock', gaze: t < 14.6 ? -0.6 : 0.6, gazeY: 1, arms: t < 14.6 ? 'down' : 'cheeks' }), -2.2)], { loot: [0.02, 0.75, -1.38, 1.05, 14.08, 14.5], stars: [0, 1.0, -1.3, 14.55, 0.7] }),
  // "they were allowed to keep them."
  S(16.0, 'site', 'pull', mv([0.18, 1.45, 1.6], [-0.04, 1.4, 1.2], [0, 1.2, ZS], 46, [0, 1.1, ZS]), [P('c1', -0.4, (tl, t) => ({ expr: 'laugh', arms: 'up', bob: true }), ZS), P('c2', 0.4, (tl, t) => ({ expr: 'laugh', arms: 'clap', gaze: -1, bob: true }), ZS)], { hole: 1, cash: 16.05, conf: 16.3 }),
  // "One of his coworkers, however,"
  S(17.12, 'site', 'whip -1', mv([-0.35, 1.36, 1.0], [-0.02, 1.3, 0.55], [-0.05, 1.12, ZS], 45, [0, 1.1, ZS]), [P('jerk', (tl) => 0.35 - 0.35 * easeOut(clamp(tl / 0.7)), (tl, t) => ({ expr: 'smug', gaze: -0.5, arms: 'hips', walk: tl < 0.7 }), ZS)], {}),
  // "was an absolute nightmare."  - big beat
  S(18.4, 'site', 'zoom', on(0, ZS, HA + 0.02, 1.85, 1.35, 0.06, 40, -0.02), [P('jerk', 0, (tl, t) => ({ expr: 'sly', gaze: 0.5 * Math.sin(t * 2.4), arms: 'fists' }), ZS)], { mood: 'night', red: 1 }),
  // "He constantly made fun of the poster's clothes"
  S(19.96, 'site', 'pull', mv([0.16, 1.5, 1.5], [-0.04, 1.46, 1.1], [0, 1.26, ZS], 46, [0, 1.2, ZS]), [P('jerk', -0.46, (tl, t) => ({ expr: 'laugh', gaze: 1, arms: 'point', bob: true, talk: true }), ZS), P('himWork', 0.44, (tl, t) => ({ expr: t < 20.9 ? 'confused' : 'sad', gaze: -1, gazeY: t < 20.9 ? 1 : 0, arms: t < 20.9 ? 'give' : 'down' }), ZS)], { say: ['bNice', -0.16, 1.95, -1.85, 20.3] }),
  // "and accent."
  S(21.8, 'site', 'whip 1', mv([0.06, 1.48, 0.85], [0.0, 1.44, 0.6], [0, 1.4, ZS], 45, [0, 1.3, ZS]), [P('himWork', 0.0, (tl, t) => ({ expr: 'awkward', gaze: -0.8, arms: 'shrug', talk: true }), ZS)], { say: ['bBlah', -0.05, 2.02, -1.95, 21.88] }),
  // "But one day, he went even further."
  S(22.66, 'site', 'whip -1', mv([-0.3, 1.3, 0.9], [0.12, 1.24, 0.45], [-0.08, 1.1, ZS], 45, [0, 1.1, ZS], 0.006, [0.08, 1.12, ZS]), [P('jerk', (tl) => -0.32 + 0.24 * tl, (tl, t) => ({ expr: 'sly', gaze: Math.sin(t * 5) > 0 ? 1 : -1, arms: 'hold', prop: 'phone', walk: true }), ZS)], { mood: 'night', glowP: 1 }),
  // "He went through the poster's private Instagram account"
  S(24.5, 'site', 'push', mv([-0.1, 1.3, 0.4], [0.04, 1.26, 0.12], [0, 1.17, -1.6], 47, [0, 1.2, -1.5], 0.004), [], { mood: 'night', phone: [0, 1.22, -1.5, 0.96, 25.4, 24.9, 26.15] }),
  // "and showed pictures to their boss, hoping to get him in trouble."
  S(26.6, 'trailer', 'pull', mv([-0.2, 1.5, 1.5], [0.04, 1.42, 1.0], [0, 1.2, -2.2], 46, [0, 1.2, -2.2]), [P('jerk', -0.34, (tl, t) => ({ expr: t < 28.05 ? 'grin' : 'sly', gaze: 1, arms: t < 28.05 ? 'give' : 'clap', talk: t < 28.05 }), -1.6), P('boss', 0.4, (tl, t) => ({ expr: t < 27.6 ? 'neutral' : 'squint', gaze: t < 27.6 ? -1 : 0, gazeY: 1, arms: 'hold', prop: 'phone' }), -2.68)], {}),
  // "Unfortunately for him,"
  S(28.92, 'trailer', 'push', on(0.4, -2.68, HA + 0.04, 2.3, 1.75, 0.06, 38), [P('boss', 0.4, (tl, t) => ({ expr: t < 29.42 ? 'squint' : 'laugh', gaze: 0, gazeY: 1, arms: 'hold', prop: 'phone', bob: t > 29.42 }), -2.68)], {}),
  // "the boss and the poster had known each other for years."
  S(30.2, 'trailer', 'push', mv([-0.5, 2.0, -1.35], [0.44, 2.04, -1.65], [-0.42, 1.9, -3.33], 47, [0, 1.98, -3.33], 0.003, [0.4, 1.9, -3.33]), [], {}),
  // "So instead of getting the poster fired,"
  S(32.34, 'trailer', 'pull', mv([0.2, 1.52, 1.5], [-0.02, 1.46, 1.05], [0, 1.24, -2.0], 46, [0, 1.2, -2.0]), [P('himWork', -0.27, (tl, t) => ({ expr: t < 33.7 ? 'awkward' : 'confused', gaze: 1, arms: t < 33.7 ? 'down' : 'shrug' }), -1.62), P('boss', 0.42, (tl, t) => ({ expr: t < 33.5 ? 'neutral' : 'grin', gaze: -1, arms: t < 33.5 ? 'hold' : 'hips', talk: true }), -2.68)], {}),
  // "he gave him an idea."
  S(34.2, 'trailer', 'push', on(0.4, -2.68, HA + 0.12, 2.35, 1.95, 0.05, 40), [P('boss', 0.4, (tl, t) => ({ expr: t < 34.6 ? 'grin' : 'sly', gaze: -0.6, arms: 'raise' }), -2.68)], { bulb: [0.4, 1.7, -2.5, 34.66] }),
  // ================= EXPLANATION
  // "The coworker had once joked that if he ever won"
  S(35.34, 'site', 'pull', mv([-0.18, 1.45, 1.2], [0.03, 1.4, 0.75], [0, 1.22, ZS], 46, [0, 1.1, ZS]), [P('jerk', -0.36, (tl, t) => ({ expr: 'grin', gaze: 0.7, arms: 'wave', talk: true, bob: true }), ZS), P('c1', 0.42, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true }, ZS)], { mood: 'flash', ticket: [-0.03, 1.42, -1.72] }),
  // "the lottery, he would quit immediately."
  S(37.0, 'lotto', 'push', mv([0.14, 1.52, 1.05], [-0.04, 1.42, 0.3], [0, 1.4, -2.0], 47, [0, 1.2, -2.0]), [P('jerkRich', 0, (tl, t) => (t < 37.98 ? { expr: 'laugh', arms: 'up', rich: true, bob: true } : { expr: t < 38.3 ? 'smug' : 'laugh', arms: t < 38.3 ? 'cross' : 'wave', bob: true }), -2.0, 0.06)], { big3: [(t) => (t < 38.05 ? 'jackpot' : 'iquit'), 0, 1.98, -1.9, 37.18, 38.05], rain: [36.6, 0, -2.0], mild: 1 }),
  // "So the poster decided to make him believe that"
  S(39.08, 'home', 'pull', mv([-0.25, 1.5, 0.75], [0.03, 1.42, 0.25], [0, 1.2, -2.2], 45, [0, 1.25, -2.3]), [P('himWork', -0.14, (tl, t) => ({ expr: t < 39.9 ? 'neutral' : 'sly', gaze: t < 39.9 ? 0.4 : 0, gazeY: t < 39.9 ? 0 : 1, arms: t < 39.9 ? 'idea' : 'clap' }), -2.3)], { lapB: [0.34, 0.755, -1.68], lapK: 0.72 }),
  // "his lottery moment had finally arrived."
  S(40.9, 'home', 'push', mv([-0.14, 1.86, -0.55], [0.05, 1.88, -0.85], [0, 1.74, -3.33], 47, [0, 1.86, -3.33], 0.003), [], { plan: [40.86, 42.5] }),
  // "He bought fake gold coins online for just $40,"
  S(42.98, 'home', 'pull', mv([-0.1, 1.14, -0.36], [0.03, 1.08, -0.58], [0, 0.93, -1.85], 44, [0, 0.98, -1.85], 0.002), [], { lap: [0, 0.755, -1.72], shop: [43.3, 44.6, 44.82] }),
  // "placed them inside an old metal box,"
  S(45.5, 'bench', 'push', mv([0.2, 1.5, 0.0], [-0.06, 1.42, -0.32], [0, 1.0, -1.6], 45, [0, 1.0, -1.5], 0.005), [], { box: [0, 0.76, -1.6, 1.0, { fall: 45.46 }], shut: 46.95 }),
  // "and hid the box inside a wall."
  S(47.3, 'cav', 'pull', mv([0.14, 1.42, 0.75], [-0.03, 1.38, 0.35], [0, 1.18, CZ], 45, [0, 1.2, -1.6]), [P('himWork', 0, (tl, t) => ({ expr: t < 48.15 ? 'grin' : 'smug', gaze: t < 48.15 ? 0 : 0.8 * Math.sin(t * 9), gazeY: t < 48.15 ? 1 : 0, arms: t < 48.15 ? 'give' : 'down' }), -2.2)], { boxIn: 47.3 }),
  // "Eventually, the coworker"
  S(48.92, 'site', 'pull', mv([-0.26, 1.42, 1.1], [0.0, 1.36, 0.65], [0.03, 1.16, -2.4], 45, [0, 1.1, -2.2]), [P('jerk', -0.2, (tl, t) => ({ expr: t < 49.75 ? 'squint' : 'angry', gaze: 0.7, arms: 'raise' }), -2.2)], { hammer: [49.72] }),
  // "discovered it."
  S(49.9, 'cav', 'push', mv([-0.12, 1.4, 0.7], [0.04, 1.37, 0.35], [0, 1.18, CZ], 45, [0, 1.2, -1.6]), [P('jerk', 0, (tl, t) => ({ expr: t < 50.35 ? 'full0' : 'shock', gaze: 0, gazeY: 1, arms: 'down' }), -2.2)], { box: [0, 0.75, -1.42, 0.86, { lid: 0 }], wall: 49.99, chunks: [49.99, 0, 1.3, CZ + 0.06, 1.0, 0.7, 0.62], shakeS: 0.0, bang: 49.99 }),
  // "The moment he opened the box,"
  S(50.62, 'bench', 'push', mv([-0.16, 1.55, 0.35], [0.05, 1.48, 0.0], [0, 1.1, -1.75], 45, [0, 1.1, -1.7]), [P('jerk', 0, (tl, t) => ({ expr: t < 51.45 ? 'full0' : 'shock', gaze: 0, gazeY: 1, arms: t < 51.45 ? 'down' : 'cheeks' }), -2.3, 0.13)], { box: [0, 0.76, -1.55, 0.95, {}], open: [51.3, 51.62], openTo: 1.5, gold: [0, 1.05, -0.8, 0.35], glint: [0, 0.98, -1.35, 0.36, 0.6] }),
  // "he thought he was rich."  - big beat
  S(51.94, 'site', 'zoom', mv([0.1, 1.36, 0.6], [-0.03, 1.3, 0.2], [0, 1.2, ZS], 44, [0, 1.15, ZS]), [P('jerk', 0, (tl, t) => ({ expr: 'laugh', arms: 'up', rich: true, bob: true }), ZS)], { hole: 1, rain: [51.0, 0, -2.0], big3: ['rich', 0, 1.8, -2.1, 52.5] }),
  // "He immediately insulted the boss, called him a loser,"
  S(53.18, 'site', 'pull', mv([-0.18, 1.5, 1.2], [0.03, 1.44, 0.75], [0, 1.26, ZS], 46, [0, 1.15, ZS]), [P('jerk', -0.42, (tl, t) => ({ expr: t < 54.85 ? 'scream' : 'laugh', gaze: 1, arms: 'point', talk: true, bob: true }), ZS), P('boss', 0.44, (tl, t) => ({ expr: t < 53.7 ? 'full0' : 'shock', gaze: -1, arms: t < 53.7 ? 'hips' : 'down' }), ZS)], { hole: 1, say: [(t) => (t < 54.94 ? 'bDumb' : 'bLoser'), 0.0, 1.96, -1.8, 53.75, 55.05] }),
  // "and quit on the spot."  - through the wall
  S(55.6, 'site', 'pull', mv([0.16, 1.55, 2.4], [-0.02, 1.48, 2.0], [0.03, 1.2, -2.4], 46, [0, 1.1, -2.6]), [P('jerk', 0.05, (tl, t) => (t < 55.92 ? { expr: 'laugh', arms: 'up', gaze: 0 } : { back: true, arms: 'up', walk: true }), (tl, t) => -1.9 - 1.5 * easeOut(seg(t, 55.92, 56.14)) - 3.6 * seg(t, 56.14, 57.05)), P('himWork', -0.47, (tl, t) => ({ expr: t < 56.12 ? 'neutral' : 'shock', gaze: 0.8, arms: 'down' }), -1.75), P('herWork', 0.54, (tl, t) => ({ expr: t < 56.12 ? 'judge' : 'shock', gaze: -0.8, arms: t < 56.12 ? 'cross' : 'cheeks' }), -1.75)], { man: 56.12, hole: 1, chunks: [56.12, 0.05, 0.95, -3.35, 1.5, 1], bang: 56.12, steam: [0.05, 0.9, -3.2, 56.12] }),
  // "He even shouted that he was rich and didn't need the job anymore,"
  S(56.98, 'house', 'push', mv([-0.2, 1.42, 1.0], [0.06, 1.34, 0.35], [0, 1.2, ZT], 46, [0, 1.1, ZT]), [P('jerk', (tl) => 0.1 * Math.sin(tl * 5), (tl, t) => ({ expr: 'laugh', arms: 'up', rich: true, talk: true, bob: true }), ZT, (tl) => 0.1 * Math.abs(Math.sin(tl * 8)))], { manF: 1, burst: [56.8, 0, 0.9, -1.95], say: [(t) => (t < 58.19 ? 'bRich' : 'bNeed'), -0.02, 1.86, -1.85, 57.5, 58.3] }),
  // "but what he didn't know was that"
  S(59.26, 'site', 'pull', mv([0.2, 1.55, 1.4], [-0.02, 1.48, 0.9], [0, 1.3, -1.9], 47, [0, 1.25, -1.9]), [P('himWork', -0.5, (tl, t) => ({ expr: 'smug', gaze: 0.6, arms: 'cross' }), -1.9), P('herWork', 0.5, (tl, t) => ({ expr: t < 60.0 ? 'judge' : 'grin', gaze: -0.6, arms: 'cross' }), -1.9)], { man: -1, hole: 1, steam: [0.05, 0.6, -3.2, 56.6] }),
  // "the coins were completely fake."
  S(60.6, 'bench', 'push', mv([-0.12, 1.42, 0.7], [0.03, 1.38, 0.42], [0, 1.2, -1.6], 46, [0, 1.25, -1.55], 0.004), [], { big: [-0.24, 1.42, -1.7, 0.56, 60.75, 61.75], pap: ['receipt', 0.23, 1.3, -1.5, 0.56, 61.15], tinbox: 1 }),
  // ================= PAYOFF
  // "And after he left,"
  S(62.24, 'site', 'pull', mv([-0.24, 1.55, 1.3], [0.02, 1.5, 0.95], [0, 1.3, -1.9], 47, [0, 1.25, -1.9]), [P('boss', 0.42, (tl, t) => ({ expr: 'grin', gaze: -1, arms: 'hips' }), -1.85), P('himWork', -0.44, (tl, t) => ({ expr: 'laugh', gaze: 1, arms: 'clap', bob: true }), -1.85)], { man: -1, hole: 1 }),
  // "the boss revealed something even better."
  S(63.22, 'trailer', 'whip 1', mv([0.18, 1.52, 0.7], [-0.03, 1.44, 0.2], [0, 1.22, -2.2], 45, [0, 1.2, -2.4]), [P('boss', -0.2, (tl, t) => ({ expr: t < 64.1 ? 'sly' : 'grin', gaze: t < 64.1 ? 0.7 : 0, arms: t < 64.1 ? 'cross' : 'serve', talk: true }), -2.68)], { pap: ['back', 0.3, 1.2, -2.0, 0.56, 64.15] }),
  // "He had already been planning to fire that coworker"
  S(65.04, 'trailer', 'push', mv([-0.1, 1.34, 0.05], [0.03, 1.3, -0.15], [0, 1.2, -1.8], 47, [0, 1.2, -1.8], 0.003), [], { pap: ['fire', 0, 1.36, -1.8, 1.0, -1, 66.24], bang: 66.32 }),
  // "because he was constantly showing up late."
  S(67.0, 'trailer', 'push', mv([0.1, 1.34, 0.05], [-0.03, 1.3, -0.15], [0, 1.2, -1.8], 47, [0, 1.2, -1.8], 0.003), [], { pap: ['late', 0, 1.36, -1.8, 1.0, -1, 67.2, 68.45] }),
  // "The poster ended his story by saying"
  S(68.8, 'home', 'pull', mv([-0.22, 1.52, 0.9], [0.03, 1.46, 0.4], [0, 1.24, -2.1], 46, [0, 1.25, -2.2]), [P('himWork', -0.42, (tl, t) => ({ expr: 'grin', gaze: 0.3, arms: 'give', talk: true }), -2.3), P('herWork', 0.44, (tl, t) => ({ expr: 'smug', gaze: -1, arms: 'cross' }), -2.3)], { }),
  // "those fake coins were the best $40"
  S(70.34, 'home', 'push', mv([-0.1, 1.78, -0.75], [0.04, 1.82, -1.05], [0, 1.72, -3.2], 46, [0, 1.85, -3.2], 0.003), [], { frame: [0, 1.86, -3.27, 1.15], stars: [0, 1.86, -3.1, 71.7, 1.6] }),
  // "he had ever spent."
  S(72.02, 'home', 'pull', mv([0.16, 1.55, 1.1], [-0.02, 1.5, 0.7], [0, 1.3, -2.1], 46, [0, 1.25, -2.1]), [P('himWork', -0.44, (tl, t) => ({ expr: 'laugh', gaze: 0.5, arms: 'up', bob: true }), -2.3), P('herWork', 0.44, (tl, t) => ({ expr: 'laugh', gaze: -0.5, arms: 'clap', bob: true }), -2.3)], { frame: [0, 1.95, -3.27, 0.9], conf: 72.1 }),
  // "Imagine quitting your job over a treasure"
  S(73.42, 'house', 'whip 1', mv([-0.2, 1.4, 0.9], [0.04, 1.32, 0.35], [0, 1.1, -2.0], 45, [0, 1.1, -2.0]), [P('jerk', 0, (tl, t) => ({ expr: t < 74.45 ? 'smug' : 'confused', gaze: 0, gazeY: t < 74.45 ? 0 : 1, arms: 'hold' }), ZT)], { manF: 1, box: [0, 0.62, -1.82, 0.95, { lid: 1.5 }], turn: [74.3, 75.1], glint: [0, 0.9, -1.7, 0.34], glintEnd: 74.4 }),
  // "that wasn't even real."
  S(75.0, 'house', 'push', on(0, ZT, HA - 0.03, 2.2, 1.7, 0.05, 42), [P('jerk', 0, (tl, t) => ({ expr: t < 75.35 ? 'full0' : 'scream', gaze: 0, gazeY: 1, arms: 'hold' }), ZT)], { manF: 1, box: [0, 0.62, -1.82, 0.95, { tin: 1, lid: 1.5 }], turn: [74.3, 75.1], fall: [74.6, 0, 0.86, -1.62] }),
];
export const total = 76.2;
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
  disL.forEach((l) => { l.intensity = 0; }); chunkM.visible = false; rainC.visible = false; flakes.forEach((m) => { m.visible = false; });
  if (s.set === 'site') setTex(siteWall, wallTex[s.man !== undefined && t >= s.man ? 2 : s.hole ? 1 : 0]);
  if (s.set === 'cav') { cavWall.material.map = cvT[s.wall && t < s.wall ? 0 : 1]; }
  if (s.set === 'lotto') lotto(t);
  if (s.set === 'house') { const k = s.old ? 0 : s.reno ? seg(t, s.reno, s.reno + 0.42) : 1; oldH.visible = k < 0.55; newH.visible = k > 0; newH.scale.y = Math.max(0.001, backOut(k, 1.1)); setTex(facade, facT[s.manF ? 1 : 0]); exDoor.visible = !s.manF; if (s.van) show('van', s.van[0], 0, s.van[1], 0.95); }
  if (s.set === 'home') planBoard(s.plan ? seg(t, s.plan[0], s.plan[1]) : t > 42 ? 1 : 0);
  hoBoard(s.set === 'home' && !s.frame);
  if (s.box) { const [x, y, z, k, o] = s.box, q = { ...o }; if (s.open) q.lid = (s.openTo ?? 1) * easeInOut(seg(t, s.open[0], s.open[1])); if (s.turn) q.tin = smooth(seg(t, ...s.turn)); if (s.shut) q.lid = 1 - easeInOut(seg(t, s.shut - 0.22, s.shut)); gbox(t, x, y + (s.shut ? 0.03 * spring(t, s.shut, 7, 12) : 0), z, k, q); }
  if (s.boxIn) { const k = easeOut(seg(t, s.boxIn, s.boxIn + 0.5)); gbox(t, 0, 0.75 + 0.1 * Math.sin(Math.PI * k), lerp(-1.98, -1.42, k), 0.84, { lid: 0, ry: 0.5 * (1 - k) }); }
  if (s.tinbox) gbox(t, -0.2, 0.76, -1.95, 0.8, { tin: smooth(seg(t, 60.8, 61.7)), ry: 0.2 });
  if (s.rain) coinRain(t, s.rain); if (s.burst) coinBurst(t, s.burst); if (s.chunks) chunks(t, s.chunks);
  if (s.big) { const [x, y, z, k, a, b] = s.big; bigCoin(t, x, y, z, k, a, b, 0.22 * Math.sin(t * 2.1) - 5 * (1 - easeOut(seg(t, s.t0 - 0.1, s.t0 + 0.55))) ** 2 * 0.5); }
  if (s.fall) { const [a, x, y, z] = s.fall; flakes.forEach((m, i) => { const q = t - a - hash(i) * 1.1; m.visible = q > 0 && q < 1.0; m.position.set(x + (hash(i * 3) - 0.5) * 0.5, y + 0.15 * q - 1.3 * q * q, z + 0.15 * hash(i * 7)); m.rotation.set(q * 9 + i, q * 7, i); }); }
  if (s.gold) { const [x, y, z, k] = s.gold, o = s.open ? seg(t, s.open[0], s.open[1]) : 1; disL[0].color.set(0xffb030); disL[0].intensity = k * o * (1 + 0.12 * Math.sin(t * 13)); disL[0].position.set(x, y, z); }
  if (s.red) { disL[0].color.set(0xff2a18); disL[0].intensity = 5; disL[0].position.set(-0.9, 1.2, -1.3); disL[1].color.set(0xff5a20); disL[1].intensity = 3; disL[1].position.set(0.9, 0.7, -1.4); }
  if (s.glowP) { const x = R(s.cast[0][1], t - s.t0, t); disL[1].color.set(0x7ad0ff); disL[1].intensity = 0.45; disL[1].position.set(x, 0.8, -1.35); }
  if (s.phone) { const [x, y, z, k, a, l, zz] = s.phone, tl = t - s.t0; show('phone', x, y + 0.01 * Math.sin(t * 3), z, k, 0.06 * Math.sin(t * 1.7), 0.02 * Math.sin(t * 2.3)); phoneApp(easeInOut(seg(t, a - 0.2, zz)) * 1.7 , seg(t, l, l + 0.28), seg(t, zz, zz + 0.25)); void tl; }
  ppG.sheet.material.color.setScalar(s.set === 'bench' ? 0.72 : 1);
  if (s.pap) { const [m, x, y, z, k, a, b, e] = s.pap, q = a < 0 ? 1 : easeOut(seg(t, a - 0.16, a + 0.02)); if (t >= (a < 0 ? 0 : a - 0.16)) { paper(m === 'back' ? 'fire' : m, e ? seg(t, b, e) : b ? seg(t, b, b + 0.12) : 0); const j = a < 0 ? 0 : spring(t, a + 0.02, 6, 9); show('paper', x, y + (m === 'quit' ? 0.5 : -0.55) * (1 - q), z + (m === 'quit' ? 0.35 * (1 - q) : 0), k, m === 'back' ? 0 : 0.05 * Math.sin(t * 2), -0.05 + 0.08 * j + 0.3 * (1 - q)); if (m === 'quit') DYN.paper.rotation.x = -0.25; } }
  if (s.lapB) show('lapBack', ...s.lapB, s.lapK, -0.25); if (s.lap) { show('lap', ...s.lap, 1); shopPage(seg(t, s.shop[0], s.shop[1]), seg(t, s.shop[2], s.shop[2] + 0.1)); }
  if (s.loot) { const [x, y, z, k, a, b] = s.loot, p = pop(t, a, 0.26), q = pop(t, b, 0.26); if (t >= a) show('loot', x, y + 0.25 * (1 - easeOut(seg(t, a, a + 0.2))), z, k * Math.max(0.01, p)); if (t >= b) show('gems', x, y + 0.25 * (1 - easeOut(seg(t, b, b + 0.2))), z + 0.04, k * Math.max(0.01, q)); disL[0].color.set(0xffd070); disL[0].intensity = 1.1 * seg(t, a, a + 0.2); disL[0].position.set(0, 1.1, -1.1); }
  if (s.hammer) { const a = s.hammer[0], w = easeInOut(seg(t, a - 0.55, a - 0.2)), h = seg(t, a - 0.12, a) ** 2; show('hammer', 0.16 + 0.05 * h, 0.95 - 0.02 * h, -2.25 - 0.2 * h, 1.1, 0, -0.1 + 0.5 * w - 0.75 * h); DYN.hammer.rotation.x = -0.75 * h; }
  if (s.bulb) { const [x, y, z, a] = s.bulb; if (t >= a) { show('bulb', x, y + 0.015 * Math.sin(t * 4), z, Math.max(0.01, pop(t, a, 0.26)) * 0.8, 0, 0.06 * Math.sin(t * 5)); disL[0].color.set(0xffe08a); disL[0].intensity = 0.5; disL[0].position.set(x, y, z + 0.35); } }
  if (s.ticket) show('ticket', s.ticket[0], s.ticket[1] + 0.05 * Math.sin(t * 7), s.ticket[2], 1.15, 0, 0.12 * Math.sin(t * 9));
  if (s.frame) show('frame', ...s.frame);
  if (s.big3) { const [n, x, y, z, a, b] = s.big3, at = b && t >= b ? b : a; if (t >= at) show(R(n, t, t), x, y + 0.012 * Math.sin(t * 5), z, Math.max(0.01, pop(t, at, 0.28)), 0.07 * Math.sin(t * 3), -0.05); }
  if (s.say) { const [n, x, y, z, a, b] = s.say, at = b && t >= b - 0.1 ? b - 0.1 : a; if (t >= at) show(R(n, t, t), x, y + 0.012 * Math.sin(t * 4), z, Math.max(0.01, pop(t, at, 0.24)), 0, -0.04 + 0.03 * Math.sin(t * 6)); }
  cashRain.forEach((m, i) => { const q = s.cash !== undefined ? t - s.cash + 0.4 - 0.5 * hash(i * 3) : -1; m.visible = q > 0; if (q <= 0) return; const p = (q * (0.5 + 0.25 * hash(i)) + 0.0) % 1.15; m.position.set((hash(i * 7) - 0.5) * 2.4 + 0.08 * Math.sin(q * 5 + i), 2.75 - p * 2.3, -2.6 + 1.2 * hash(i * 11)); m.rotation.set(q * 4 + i, q * 3 + i * 2, i); });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.12 * hash(i) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 0.5 + 0.9 * hash(i * 3); m.position.set(sd * 1.0 - sd * v * Math.min(q, 1.2) * 1.1 + 0.05 * Math.sin(q * 8 + i), 1.0 + (2.6 + hash(i * 5)) * q * Math.exp(-q * 1.1) - 0.35 * q * q, -2.2 + 0.9 * hash(i * 7)); m.rotation.set(q * 7 + i, q * 5, i); m.scale.setScalar(1.2); });
  stars.forEach((m, i) => { m.visible = false; if (s.stars && t > s.stars[3]) { const st = s.stars, q = t - st[3] - 0.03 * (i % 4), w = st[4] ?? 1; if (q > 0 && q < 0.7) { m.visible = true; const a = i / 14 * 6.283 + 0.3, r = (0.28 + 0.34 * easeOut(clamp(q / 0.6))) * w; m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)) * (0.7 + 0.4 * w))); m.rotation.z = q * 3 + i; } }
    else if (s.glint && (!s.glintEnd || t < s.glintEnd) && (!s.open || t > s.open[0] + 0.1)) { const [x, y, z, w] = s.glint, c = t * 1.5 + i / 14 * 3, n = Math.floor(c), f = c - n, k = Math.sin(Math.PI * clamp(f / 0.45)); if (f < 0.45) { m.visible = true; m.position.set(x + (hash(n * 7 + i * 3) - 0.5) * 2 * w, y + (hash(n * 5 + i) - 0.4) * 0.34, z + 0.1 * hash(i)); m.scale.setScalar(Math.max(0.01, k * (0.5 + 0.7 * hash(n + i)) * (s.glint[4] ?? 1))); m.rotation.z = f * 1.5; } } });
  puffs.forEach((m, i) => { m.visible = false; if (s.steam) { const q = t - s.steam[3] - 0.02 * i, sd = i % 2 ? 1 : -1, life = 1.6 + hash(i); if (q > 0 && q < life) { const k = q / life, a = i / 12 * 6.283; m.visible = true; m.position.set(s.steam[0] + Math.cos(a) * (0.25 + 0.75 * easeOut(k)), s.steam[1] + Math.sin(a) * (0.35 + 0.5 * easeOut(k)), s.steam[2] + 0.3 * k); m.scale.setScalar(0.7 + 2.0 * k); m.material.opacity = 0.6 * (1 - k); } void sd; } });
}
const hoBoard = (v) => { bdG.visible = v; };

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
  if (s.bang !== undefined) { const e = 0.024 * spring(t, s.bang, 9, 10); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set('fortune hidden excited quit immediately problem fake original construction renovated rule simple money valuables keep nightmare fun clothes accent further private instagram pictures boss trouble unfortunately known years fired idea joked won lottery believe moment arrived gold $40 metal box wall discovered opened rich insulted loser spot shouted anymore know completely left better planning fire constantly late best imagine treasure real'.split(' '));
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'$-]/g, ''); w.hi = w[3] === 'b' || (!hit && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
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
