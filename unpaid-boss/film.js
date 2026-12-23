// "The boss who would not pay" - 2D code-drawn characters in small 3D worlds.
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

// ---------- shared bits ----------
const GRN = '#1fd043', YEL = '#ffc400', WHT = '#ffffff';
const billDraw = (k) => (c, w, h) => { c.fillStyle = ['#fffdf6', '#fff6e0', '#f4f8ff'][k]; c.fillRect(0, 0, w, h); c.fillStyle = ['#d8202a', '#e8862a', '#2f6fb8'][k]; c.fillRect(0, 0, w, h * 0.17); txt(c, ['TIMESHEET', 'INVOICE', 'UNPAID'][k], w / 2, h * 0.09, w * 0.13, '#fff'); for (let i = 0; i < 7; i++) { c.fillStyle = '#b8b0a4'; c.fillRect(w * 0.1, h * (0.25 + i * 0.075), w * (0.4 + 0.3 * hash(i + k * 9)), h * 0.022); c.fillStyle = '#8a8278'; c.fillRect(w * 0.78, h * (0.25 + i * 0.075), w * 0.13, h * 0.022); } if (k === 0) { c.save(); c.translate(w * 0.56, h * 0.83); c.rotate(-0.2); c.strokeStyle = '#d8202a'; c.lineWidth = w * 0.025; c.strokeRect(-w * 0.32, -h * 0.07, w * 0.64, h * 0.14); txt(c, 'PAY NOW', 0, 3, w * 0.125, '#d8202a'); c.restore(); } };
const billT = [0, 1, 2].map((k) => canvasTex(256, 340, billDraw(k))), billM = billT.map((t) => mat(0xffffff, 0.85, 0, { map: t, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.1 }));
const cashSide = mat(0xa8d8a0, 0.9), bandM = mat(0xfff6e4, 0.8);
const cashT = canvasTex(400, 180, (c, w, h) => { c.fillStyle = '#6fbf72'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2f7a42'; c.lineWidth = 12; c.strokeRect(14, 14, w - 28, h - 28); c.fillStyle = '#d4f0c8'; c.beginPath(); c.ellipse(w / 2, h / 2, 62, 56, 0, 0, 7); c.fill(); txt(c, '$', w / 2, h / 2 + 4, 92, '#2f7a42'); }), cashM = mat(0xffffff, 0.8, 0, { map: cashT, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: cashT, emissiveIntensity: 0.12 });
const flat = (g, w, h, m, x, y, z, rz = 0) => { const p = add(new THREE.PlaneGeometry(w, h), m, x, y, z, g); p.rotation.set(-Math.PI / 2, 0, rz); return p; };
function bundle(g, x, y, z, ry = 0, s = 1) { const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = ry; b.scale.setScalar(s); g.add(b); add(new THREE.BoxGeometry(0.2, 0.05, 0.09), [cashSide, cashSide, cashM, cashSide, cashSide, cashSide], 0, 0.025, 0, b); add(new THREE.BoxGeometry(0.045, 0.052, 0.092), bandM, 0, 0.0255, 0, b); return b; }
{ const g = dyn('cash'); let i = 0; for (const [n, d, y] of [[5, 4, 0], [4, 3, 1], [3, 2, 2], [2, 2, 3], [1, 1, 4]]) for (let a = 0; a < n; a++) for (let b = 0; b < d; b++) { bundle(g, (a - (n - 1) / 2) * 0.212, y * 0.052, (b - (d - 1) / 2) * 0.1, (hash(i++) - 0.5) * 0.16); } }
{ const g = dyn('cashS'); for (let i = 0; i < 4; i++) bundle(g, (hash(i) - 0.5) * 0.03, i * 0.052, 0, (hash(i * 3) - 0.5) * 0.3); }
const TY = 0.76;      // table top
{ const g = dyn('mug'); add(new THREE.CylinderGeometry(0.042, 0.036, 0.1, 18), mat(0xf2efe6, 0.35), 0, 0.05, 0, g); add(new THREE.TorusGeometry(0.026, 0.008, 8, 18), mat(0xf2efe6, 0.35), 0.047, 0.05, 0, g); add(new THREE.CylinderGeometry(0.0425, 0.041, 0.028, 18), mat(0xc4622d, 0.5), 0, 0.055, 0, g); }
const cvTex = (w, h) => { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; let k = null; return { t, c, w, h, draw(key, fn) { if (key === k) return; k = key; c.clearRect(0, 0, w, h); fn(c, w, h); t.needsUpdate = true; } }; };
const noteT = cvTex(900, 1100);
{ const g = dyn('note'); add(rbox(0.47, 0.022, 0.57, 0.006), mat(0x2f6e8a, 0.6), 0, 0.011, 0, g); const p = add(new THREE.PlaneGeometry(0.446, 0.545), mat(0xffffff, 0.85, 0, { map: noteT.t }), 0, 0.0235, 0, g, false); p.rotation.x = -Math.PI / 2; p.receiveShadow = true; for (let i = 0; i < 9; i++) add(new THREE.TorusGeometry(0.013, 0.003, 6, 14), mat(0xb8bcc4, 0.3, 0.7), -0.19 + i * 0.0475, 0.024, -0.278, g).rotation.y = Math.PI / 2; }
const pen = dyn('pen'); { add(new THREE.CylinderGeometry(0.009, 0.009, 0.2, 10), mat(0xf2b41e, 0.4), 0, 0.125, 0, pen); add(new THREE.ConeGeometry(0.009, 0.026, 10), mat(0xf4dcb0, 0.6), 0, 0.012, 0, pen).rotation.x = Math.PI; add(new THREE.SphereGeometry(0.046, 20, 14), mat(0xf8f5ef, 0.8), 0.03, 0.1, 0.02, pen); add(new THREE.CapsuleGeometry(0.0095, 0.5, 6, 10), mat(0x141110, 0.9), 0.19, 0.13, 0.22, pen).rotation.set(1.1, 0, -0.75); }
{ const g = dyn('bulb'); add(new THREE.SphereGeometry(0.09, 24, 18), glow(2.4, 2.0, 0.8), 0, 0, 0, g, false); add(new THREE.CylinderGeometry(0.036, 0.03, 0.07, 14), mat(0x8a8f98, 0.3, 0.7), 0, -0.105, 0, g); for (let i = 0; i < 8; i++) { const a = i * 0.785, r = add(rbox(0.012, 0.06, 0.012, 0.004), glow(2.2, 1.7, 0.5), Math.sin(a) * 0.165, Math.cos(a) * 0.165, 0, g, false); r.rotation.z = -a; if (i === 4) r.visible = false; } }
const mug = (id, p, zoom = 0) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); void zoom; return cv; };
const photo = (g, x, y, z, w, h, bg, ids, cap, rz = 0) => { const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.z = rz; g.add(f); add(rbox(w + 0.1, h + 0.1, 0.05, 0.015), mat(0x7a4a2a, 0.4), 0, 0, 0, f); add(new THREE.PlaneGeometry(w, h), mat(0xffffff, 0.6, 0, { map: canvasTex(640, Math.round(640 * h / w), (c, W0, H0) => { const q = c.createLinearGradient(0, 0, 0, H0); q.addColorStop(0, bg[0]); q.addColorStop(1, bg[1]); c.fillStyle = q; c.fillRect(0, 0, W0, H0); for (let i = 0; i < 26; i++) { c.fillStyle = bg[2 + i % (bg.length - 2)]; c.beginPath(); c.arc(hash(i * 3) * W0, hash(i * 7) * H0 * 0.7, 6 + 9 * hash(i), 0, 7); c.fill(); } ids.forEach(([id, p, dx]) => c.drawImage(mug(id, p), 0, 0, 512, 640, W0 / 2 - 235 + dx, H0 * 0.1, 470, 588)); rr(c, 0, H0 - 104, W0, 104, 0, '#fffaf0'); txt(c, cap, W0 / 2, H0 - 48, 78, '#c8402e'); }) }), 0, 0, 0.028, f, false); };
const lampRow = (g, col, em, xs, y = 2.2, z = -2.3) => { for (const x of xs) { add(new THREE.CylinderGeometry(0.006, 0.006, 0.7, 6), mat(0x222222, 0.6), x, y + 0.4, z, g, false); add(new THREE.ConeGeometry(0.19, 0.17, 28, 1, true), mat(col, 0.4, 0.1, { side: THREE.DoubleSide, emissive: em, emissiveIntensity: 0.6 }), x, y, z, g, false); add(new THREE.SphereGeometry(0.05, 12, 10), bulbM, x, y - 0.07, z, g, false); } };
function bubble(name, lines, col = '#fff', ink = '#1a1614', tail = -1) { const g = dyn(name); sign(g, 0.92, 0.46, 920, (c, w, h) => { c.beginPath(); c.roundRect(14, 14, w - 28, h - 110, 90); c.fillStyle = col; c.strokeStyle = '#17110f'; c.lineWidth = 16; c.stroke(); c.beginPath(); c.moveTo(w / 2 + tail * 130 - 44, h - 104); c.lineTo(w / 2 + tail * 190, h - 14); c.lineTo(w / 2 + tail * 130 + 44, h - 104); c.fill(); c.stroke(); c.beginPath(); c.roundRect(14, 14, w - 28, h - 110, 90); c.fill(); lines.forEach(([s, y, z]) => txt(c, s, w / 2, y, z, ink)); }, 0, 0, 0).material = new THREE.MeshBasicMaterial({ map: g.children[0].material.map, alphaTest: 0.4, color: new THREE.Color(0.78, 0.78, 0.78) }); }

// ---------- 1. the boss's office ----------
const cityWin = (night) => canvasTex(400, 500, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); (night ? ['#141c44', '#3a4a8a'] : ['#6ab4e0', '#fbe6c4']).forEach((k, i) => s.addColorStop(i, k)); c.fillStyle = s; c.fillRect(0, 0, w, h);
  if (night) { c.fillStyle = '#fff4cc'; c.beginPath(); c.arc(280, 120, 44, 0, 7); c.fill(); for (let i = 0; i < 40; i++) c.fillRect(hash(i) * w, hash(i * 3) * 300, 3, 3); }
  for (let i = 0; i < 8; i++) { const x = i * 54 - 10, y = 210 + 130 * hash(i * 7 + 2); c.fillStyle = night ? ['#1c2348', '#242c58'][i % 2] : ['#8aa4bc', '#7690aa', '#9cb4c6'][i % 3]; c.fillRect(x, y, 58, h); c.fillStyle = night ? '#ffd98a' : 'rgba(255,255,255,0.55)'; for (let a = 0; a < 7; a++) for (let b = 0; b < 3; b++) if (hash(i * 31 + a * 5 + b) > 0.4) c.fillRect(x + 8 + b * 16, y + 14 + a * 32, 9, 16); } });
function windowAt(g, x, y, w, h, tex, frame, z = -3.38) { add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.85, 0.85, 0.85) }), x, y, z, g, false); M(g, [[bx(w + 0.12, 0.07, 0.08, x, y + h / 2, z + 0.02), frame], [bx(w + 0.2, 0.07, 0.16, x, y - h / 2, z + 0.05), frame], [bx(0.06, h, 0.08, x - w / 2, y, z + 0.02), frame], [bx(0.06, h, 0.08, x + w / 2, y, z + 0.02), frame], [bx(0.035, h, 0.05, x, y, z + 0.02), frame], [bx(w, 0.035, 0.05, x, y + 0.1, z + 0.02), frame]], 0.6); }
const offG = indoor('off', { wall: panel('#2f6a5a', '#5a3420', '#d8a84a'), floor: planks([120, 74, 46], '#3a2010'), hemi: [0xffeed8, 0x7a5a40, 0.62], sun: [0xffd8a8, 0.45, [3, 4, 5]], key: 0xffe2bc, kI: 0.98, ceil: 0xd8ccb0 });
{ const g = offG; windowAt(g, 1.95, 1.75, 1.0, 1.2, cityWin(false), 0xd8a84a);
  photo(g, 0.45, 1.98, -3.35, 0.74, 0.8, ['#f0c86a', '#b8602e', '#fff', '#ffe8b0', '#d8a84a'], [['boss', { expr: 'smug', arms: 'hips' }, 0]], 'THE BEST: ME', 0);
  // the safe, wide open, full of money
  const s = new THREE.Group(); s.position.set(-1.45, 0, -2.95); g.add(s); M(s, [[bx(0.95, 0.06, 0.6, 0, 0.1, 0), 0x3a4652], [bx(0.95, 0.06, 0.6, 0, 1.15, 0), 0x3a4652], [bx(0.06, 1.05, 0.6, -0.45, 0.62, 0), 0x3a4652], [bx(0.06, 1.05, 0.6, 0.45, 0.62, 0), 0x3a4652], [bx(0.95, 1.05, 0.05, 0, 0.62, -0.28), 0x1c2228], [bx(0.84, 0.03, 0.5, 0, 0.6, 0), 0x55626e]], 0.4, 0.35);
  for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) for (let i = 0; i < 6 - (k + r) % 3; i++) bundle(s, -0.27 + k * 0.27, 0.13 + r * 0.49 + i * 0.053, 0.1, (hash(i + k * 5) - 0.5) * 0.2, 1.15);
  const d = new THREE.Group(); d.position.set(-0.48, 0.62, 0.3); d.rotation.y = -0.95; s.add(d); add(rbox(0.92, 1.05, 0.08, 0.02), mat(0x4a5864, 0.35, 0.4), -0.46, 0, 0.0, d); add(new THREE.TorusGeometry(0.14, 0.02, 10, 30), mat(0xffd24a, 0.25, 0.6), -0.46, 0, 0.07, d);
  M(g, [[cy(0.17, 0.12, 0.34, 2.95, 0.17, -2.7), 0xc8783e]]); const l = []; for (let i = 0; i < 26; i++) { const a = i * 2.4; l.push([2.95 + Math.cos(a) * 0.26 * hash(i), 0.55 + 0.5 * hash(i * 3), -2.7 + Math.sin(a) * 0.2, 0.12, [0x3f8a4a, 0x57a058][i % 2], 0.5, 1.4, 0.5]); } balls(g, l);
  const r = add(new THREE.PlaneGeometry(3.0, 1.7), mat(0x8a2436, 0.95), 0, 0.008, -1.8, g, false); r.rotation.x = -Math.PI / 2; r.receiveShadow = true; }
{ const g = dyn('bdesk'); M(g, [[bx(1.3, 0.66, 0.5, 0, 0.33, 0), 0x6a3a20], [bx(0.52, 0.42, 0.02, -0.32, 0.36, 0.255), 0x7f4a2a], [bx(0.52, 0.42, 0.02, 0.32, 0.36, 0.255), 0x7f4a2a], [bx(1.3, 0.05, 0.52, 0, 0.03, 0), 0x3c1f10]], 0.45); add(rbox(1.42, 0.05, 0.6, 0.02), mat(0x8a4e2a, 0.3), 0, 0.685, 0, g); sign(g, 0.42, 0.13, 420, (c, w, h) => { rr(c, 0, 0, w, h, 14, '#3a2414'); rr(c, 8, 8, w - 16, h - 16, 10, '#ffd24a'); txt(c, 'THE BOSS', w / 2, h / 2 + 4, 70, '#3a2414'); }, 0, 0.78, 0.2, 0.3); }
const DY = 0.71;      // desk top
// the money bag, in 3D
const sackPts = [[0, 0], [0.15, 0.005], [0.2, 0.05], [0.205, 0.12], [0.17, 0.2], [0.1, 0.27], [0.06, 0.3], [0.09, 0.34], [0.12, 0.37], [0, 0.355]].map((p) => new THREE.Vector2(...p));
for (const n of ['sack3', 'sack4']) { const g = dyn(n); add(new THREE.LatheGeometry(sackPts, 32), mat(0xd9a860, 0.85, 0, { side: THREE.DoubleSide, emissive: 0xd9a860, emissiveIntensity: 0.1 }), 0, 0, 0, g); add(new THREE.TorusGeometry(0.066, 0.014, 8, 24), mat(0xb8322e, 0.6), 0, 0.3, 0, g).rotation.x = Math.PI / 2; sign(g, 0.22, 0.24, 220, (c, w, h) => txt(c, '$', w / 2, h / 2 + 8, 220, '#2f7a42'), 0, 0.13, 0.207).castShadow = false; }
{ const g = dyn('boots'); const el = (rx, ry, x, y, z, d) => new THREE.CylinderGeometry(1, 1, d, 32).rotateX(Math.PI / 2).scale(rx, ry, 1).translate(x, y, z); for (const s of [-1, 1]) { const x = s * 0.1, q = new THREE.Group(); q.rotation.z = -s * 0.16; g.add(q); M(q, [[el(0.075, 0.1, x, 0.2, 0.1, 0.05), 0x17110f], [el(0.06, 0.07, x, 0.075, 0.1, 0.05), 0x17110f], [bx(0.1, 0.12, 0.05, x, 0.13, 0.1), 0x17110f], [el(0.06, 0.084, x, 0.2, 0.104, 0.05), 0xb88a5a], [el(0.046, 0.055, x, 0.075, 0.104, 0.05), 0x8a5a34], [bx(0.1, 0.1, 0.34, x, 0.06, -0.09), 0x2c2430]], 0.6); } }
// a shredder and the file it wants
{ const g = dyn('shred'); add(rbox(0.5, 0.62, 0.34, 0.04), mat(0x3a4250, 0.4), 0, 0.31, 0, g); add(rbox(0.56, 0.16, 0.4, 0.04), mat(0x20262f, 0.35), 0, 0.68, 0, g); add(new THREE.BoxGeometry(0.4, 0.012, 0.05), glow(0.02, 0.02, 0.02), 0, 0.762, 0, g, false); add(new THREE.SphereGeometry(0.02, 12, 10), glow(3, 0.3, 0.2), 0.2, 0.69, 0.205, g, false); sign(g, 0.34, 0.09, 340, (c, w, h) => txt(c, 'SHREDDER', w / 2, h / 2 + 4, 52, '#fff'), -0.04, 0.68, 0.206).castShadow = false; }
const strips = Array.from({ length: 16 }, (_, i) => { const g = dyn('strip' + i); add(new THREE.PlaneGeometry(0.02, 0.2), mat([0xfffaf0, 0xf0c050][i % 2], 0.8, 0, { side: THREE.DoubleSide }), 0, -0.1, 0, g); return g; });
{ const g = dyn('file3'); add(rbox(0.36, 0.44, 0.02, 0.008), mat(0xf0c050, 0.7, 0, { emissive: 0xf0c050, emissiveIntensity: 0.1 }), 0, 0.22, 0, g); add(rbox(0.14, 0.05, 0.02, 0.008), mat(0xf0c050, 0.7), 0.08, 0.45, 0, g); sign(g, 0.31, 0.36, 310, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); txt(c, 'WHAT', w / 2, 70, 84, '#1a1614'); txt(c, 'YOU', w / 2, 170, 110, '#c8302a'); txt(c, 'OWE US', w / 2, 280, 72, '#1a1614'); }, 0, 0.22, 0.012).castShadow = false; }

// ---------- 2. the place where the work gets done ----------
const wrkG = indoor('wrk', { x: 4.2, h: 3.4, wall: (c, w, h) => { c.fillStyle = '#7f9fb4'; c.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,0.12)' : 'rgba(20,40,60,0.12)'; c.fillRect(i * 32, 0, 16, h); } c.fillStyle = '#f0b429'; c.fillRect(0, h * 0.7, w, 34); }, floor: (c, w, h) => { c.fillStyle = '#a8a49c'; c.fillRect(0, 0, w, h); grain(c, w, h, 6000, '60,60,60', 0.14, 4); }, hemi: [0xf4f4ff, 0x8a8070, 0.62], sun: [0xfff0d8, 0.42, [-3, 5, 4]], key: 0xffeed8, kI: 0.9, ceil: 0xa8b8c4, fr: 0.7 });
const beltT = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#2c3138'; c.fillRect(0, 0, w, h); c.fillStyle = '#4a525c'; for (let i = 0; i < 4; i++) c.fillRect(i * 64, 0, 12, h); }, [9, 1]);
{ const g = wrkG, L = []; for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const x = s * (1.3 + k * 0.95); L.push([bx(0.9, 0.04, 0.5, x, 0.75, -3.05), 0x3f6a9a], [bx(0.9, 0.04, 0.5, x, 1.4, -3.05), 0x3f6a9a], [bx(0.9, 0.04, 0.5, x, 2.05, -3.05), 0x3f6a9a], [bx(0.05, 2.5, 0.05, x - 0.45, 1.25, -2.82), 0xe8862a], [bx(0.05, 2.5, 0.05, x + 0.45, 1.25, -2.82), 0xe8862a]); for (let r = 0; r < 3; r++) for (let q = 0; q < 2; q++) { const h = 0.26 + 0.2 * hash(k * 9 + r * 3 + q + s), w = 0.3 + 0.1 * hash(k + r * 7 + q); L.push([bx(w, h, 0.36, x - 0.21 + q * 0.42, 0.77 + r * 0.65 + h / 2, -3.02), [0xc8925a, 0xd8a468, 0xb8804a][(k + r + q) % 3]]); } } M(g, L, 0.75);
  sign(g, 1.5, 0.36, 1000, (c, w, h) => { rr(c, 0, 0, w, h, 30, '#f0b429'); rr(c, 14, 14, w - 28, h - 28, 22, '#1f2a36'); txt(c, 'SHIPPING', w / 2, h / 2 + 8, 150, '#f0b429'); }, 0, 2.42, -3.34).name = 'ship'; lampRow(g, 0x2f6a8a, 0x3a90b8, [-1.5, 1.5], 2.75, -2.4); }
{ const g = dyn('belt'); M(g, [[bx(7.6, 0.1, 0.06, 0, 0.6, 0.29), 0xe8a020], [bx(7.6, 0.1, 0.06, 0, 0.6, -0.29), 0xe8a020], ...[-3, -1.8, -0.6, 0.6, 1.8, 3].flatMap((x) => [[bx(0.07, 0.56, 0.07, x, 0.28, 0.26), 0x55606c], [bx(0.07, 0.56, 0.07, x, 0.28, -0.26), 0x55606c]])], 0.5, 0.1); const b = add(new THREE.PlaneGeometry(7.6, 0.54), mat(0xffffff, 0.7, 0, { map: beltT }), 0, 0.652, 0, g); b.rotation.x = -Math.PI / 2; }
const BY = 0.655, stampM = [];
{ const tk = canvasTex(256, 256, (c, w, h) => { c.beginPath(); c.arc(128, 128, 112, 0, 7); c.fillStyle = '#22a84a'; c.fill(); c.lineWidth = 14; c.strokeStyle = '#fff'; c.stroke(); c.lineCap = c.lineJoin = 'round'; c.lineWidth = 34; c.beginPath(); c.moveTo(72, 134); c.lineTo(112, 176); c.lineTo(188, 86); c.stroke(); void w; void h; }); for (let i = 0; i < 8; i++) { const g = dyn('tick' + i); add(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ map: tk, alphaTest: 0.4, color: new THREE.Color(0.9, 0.9, 0.9) }), 0, 0, 0, g, false); stampM.push(g); } }
const box = Array.from({ length: 9 }, (_, i) => { const g = dyn('box' + i), w = 0.36 + 0.08 * hash(i * 3), h = 0.28 + 0.08 * hash(i * 5); add(rbox(w, h, 0.36, 0.012), mat([0xc8925a, 0xd8a468, 0xb8804a][i % 3], 0.85), 0, h / 2, 0, g); add(new THREE.BoxGeometry(0.07, h + 0.004, 0.364), mat(0xf4e0b0, 0.6), 0, h / 2, 0, g); g.h = h; return g; });
// boxes ride past; from t0 on each one gets a green tick as it reaches x = 0
function belt(t, v = 0.55, tick = 0, z = -1.3) { show('belt', 0, 0, z); beltT.offset.x = -(t * v / 7.6 * 9) % 1; for (let i = 0; i < 9; i++) { const x = (((i * 0.75 + t * v) % 6.75) + 6.75) % 6.75 - 3.37; show('box' + i, x, BY, z, 1); if (tick && i < 8) { const k = clamp((x + 0.55) / 0.09); if (k > 0) show('tick' + i, x, BY + box[i].h * 0.52, z + 0.19, backOut(k), 0, 0.12 * (i % 3 - 1)); } } }
// a clipboard that fills with ticks
const clipT = cvTex(700, 860); { const g = dyn('clip'); add(rbox(0.62, 0.78, 0.025, 0.012), mat(0x9a6236, 0.6), 0, 0, 0, g); add(new THREE.PlaneGeometry(0.55, 0.676), mat(0xffffff, 0.85, 0, { map: clipT.t, emissive: 0xffffff, emissiveMap: clipT.t, emissiveIntensity: 0.1 }), 0, -0.02, 0.0145, g, false); add(rbox(0.24, 0.08, 0.04, 0.015), mat(0xb8bcc4, 0.3, 0.7), 0, 0.37, 0.02, g); }
const clipDraw = (n) => clipT.draw('k' + Math.round(n * 30), (c, w, h) => { c.fillStyle = '#fffdf4'; c.fillRect(0, 0, w, h); txt(c, 'MY JOB', w / 2, 130, 120, '#22304a'); ['SHOW UP', 'WORK HARD', 'STAY LATE', 'FINISH'].forEach((s, i) => { const y = 290 + i * 145; c.strokeStyle = '#22304a'; c.lineWidth = 10; c.strokeRect(54, y - 44, 88, 88); txt(c, s, 176, y + 6, 74, '#22304a', 900, 'left'); const k = clamp(n - i); if (k > 0) { c.strokeStyle = '#1fa848'; c.lineWidth = 26; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(66, y - 4); c.lineTo(66 + 30 * Math.min(1, k * 2), y - 4 + 34 * Math.min(1, k * 2)); if (k > 0.5) c.lineTo(96 + 70 * (k * 2 - 1), y + 30 - 92 * (k * 2 - 1)); c.stroke(); } }); });
// the calendar
const calT = cvTex(800, 800);
{ const g = dyn('cal'); add(rbox(0.96, 0.96, 0.05, 0.015), mat(0x7a4a2a, 0.5), 0, 0, -0.03, g); add(new THREE.PlaneGeometry(0.9, 0.9), mat(0xffffff, 0.8, 0, { map: calT.t, emissive: 0xffffff, emissiveMap: calT.t, emissiveIntensity: 0.12 }), 0, 0, 0.001, g, false); }
const calDraw = (d) => calT.draw(d, (c, w, h) => { const P0 = d === 'PAYDAY'; c.fillStyle = P0 ? '#ffe27a' : '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = '#c8303a'; c.fillRect(0, 0, w, 190); txt(c, 'THIS MONTH', w / 2, 102, 96, '#fff'); if (P0) { txt(c, 'PAY', w / 2, 370, 270, '#1f8a48'); txt(c, 'DAY!', w / 2, 620, 270, '#1f8a48'); } else txt(c, d, w / 2, 500, 470, '#22304a'); });
{ const g = dyn('calpage'); add(new THREE.PlaneGeometry(0.9, 0.68), mat(0xfffaf0, 0.85, 0, { side: THREE.DoubleSide }), 0, 0, 0, g); }
// a moth: all that was in the pay envelope
{ const g = dyn('moth'); add(new THREE.CapsuleGeometry(0.014, 0.06, 6, 10), mat(0x6a5440, 0.9), 0, 0, 0, g); for (const s of [-1, 1]) { const w = new THREE.Group(); w.name = 'w' + s; g.add(w); const a = add(new THREE.CircleGeometry(0.06, 20), mat(0xb8a080, 0.9, 0, { side: THREE.DoubleSide, emissive: 0xb8a080, emissiveIntensity: 0.25 }), s * 0.055, 0.022, 0, w); a.scale.set(1.1, 0.8, 1); const b = add(new THREE.CircleGeometry(0.036, 16), mat(0x9a8260, 0.9, 0, { side: THREE.DoubleSide, emissive: 0x9a8260, emissiveIntensity: 0.2 }), s * 0.04, -0.03, 0, w); void b; } }
const moth = (t, x, y, z, s = 1.6) => { const g = show('moth', x, y, z, s, 0, 0.3 * Math.sin(t * 5)); for (const d of [-1, 1]) g.getObjectByName('w' + d).rotation.y = d * (0.2 + 0.9 * Math.abs(Math.sin(t * 24))); };

// ---------- 3. the corridor with the pay window ----------
const corG = indoor('cor', { x: 2.7, wall: panel('#d8cfa8', '#6a8a7a', '#f4ecd0'), rep: 1.5, floor: (c, w, h) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#d8d0b8' : '#8aa090'; c.fillRect(i * 128, k * 128, 127, 127); } }, hemi: [0xfff4e0, 0x8a8068, 0.6], sun: [0xffe8c8, 0.4, [-3, 4, 5]], key: 0xffe8c8, kI: 0.92 });
{ const g = corG; M(g, [[bx(1.3, 0.08, 0.12, 0, 1.86, -3.34), 0x6a3a20], [bx(1.3, 0.07, 0.34, 0, 0.92, -3.24), 0x6a3a20], [bx(0.09, 0.95, 0.12, -0.61, 1.4, -3.34), 0x6a3a20], [bx(0.09, 0.95, 0.12, 0.61, 1.4, -3.34), 0x6a3a20], [bx(1.14, 0.9, 0.02, 0, 1.4, -3.385), 0x1a1410]], 0.5); sign(g, 1.3, 0.3, 1000, (c, w, h) => { rr(c, 0, 0, w, h, 30, '#c8302a'); txt(c, 'PAYROLL', w / 2, h / 2 + 8, 170, '#fff6e4'); }, 0, 2.12, -3.33);
  sign(g, 0.5, 0.62, 400, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); txt(c, 'HAPPY', w / 2, 90, 92, '#1f8a48'); txt(c, 'STAFF', w / 2, 190, 92, '#1f8a48'); txt(c, 'WORK', w / 2, 310, 92, '#22304a'); txt(c, 'HARDER', w / 2, 410, 84, '#22304a'); }, -1.55, 1.7, -3.37); windowAt(g, 1.7, 1.7, 0.7, 0.95, cityWin(false), 0xf4ecd0); lampRow(g, 0x4a8a6a, 0x4aa87a, [-0.95, 0.95], 2.5, -2.6); }
{ const g = dyn('counter'); M(g, [[bx(1.5, 0.86, 0.3, 0, 0.43, 0), 0x6a8a7a], [bx(1.6, 0.06, 0.4, 0, 0.89, 0), 0x6a3a20], [bx(0.6, 0.5, 0.02, -0.36, 0.44, 0.155), 0x7c9c8c], [bx(0.6, 0.5, 0.02, 0.36, 0.44, 0.155), 0x7c9c8c]], 0.5); }
{ const g = dyn('shut'); const L = []; for (let i = 0; i < 9; i++) L.push([bx(1.12, 0.085, 0.03, 0, -0.05 - i * 0.1, 0), i % 2 ? 0x9aa4ae : 0xb4bec8]); L.push([bx(1.12, 0.05, 0.05, 0, -0.92, 0.01), 0xe8a020]); M(g, L, 0.4, 0.3); }
const payT = cvTex(900, 300); { const g = dyn('paysign'); add(rbox(1.0, 0.36, 0.04, 0.015), mat(0x3a2414, 0.5), 0, 0, 0, g); add(new THREE.PlaneGeometry(0.94, 0.313), mat(0xffffff, 0.8, 0, { map: payT.t, emissive: 0xffffff, emissiveMap: payT.t, emissiveIntensity: 0.12 }), 0, 0, 0.022, g, false); }
const payDraw = (s) => payT.draw(s, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); txt(c, 'WE PAY', w / 2, 72, 84, '#22304a'); txt(c, s, w / 2, 200, s.length > 7 ? 132 : 168, s === 'TODAY' ? '#1f8a48' : '#d8202a'); });
const webT = canvasTex(400, 400, (c) => { c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 4; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 10; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 390, Math.sin(a) * 390); c.stroke(); } for (let r = 1; r < 6; r++) { c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 10, q = r * 72; if (!i) c.moveTo(q, 0); else { const m = a - Math.PI / 20; c.quadraticCurveTo(Math.cos(m) * q * 0.86, Math.sin(m) * q * 0.86, Math.cos(a) * q, Math.sin(a) * q); } } c.stroke(); } });
for (let i = 0; i < 5; i++) { const g = dyn('web' + i), m = add(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: webT, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.85 }), 0.25, -0.25, 0, g, false); void m; }
// promises are balloons
for (let i = 0; i < 5; i++) { const g = dyn('prom' + i), b = add(new THREE.SphereGeometry(0.21, 28, 20), new THREE.MeshPhysicalMaterial({ color: [0xe8404a, 0x3f8ae0, 0xf0b429, 0x3fb060, 0xb060d8][i], roughness: 0.25, clearcoat: 0.7 }), 0, 0, 0, g); b.scale.y = 1.12; add(new THREE.CylinderGeometry(0.004, 0.004, 0.55, 5), mat(0xffffff, 0.8), 0, -0.5, 0, g, false); sign(g, 0.38, 0.1, 380, (c, w, h) => { c.lineJoin = 'round'; c.font = '900 64px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 12; c.strokeStyle = '#17110f'; c.strokeText('PROMISE', w / 2, h / 2 + 3); txt(c, 'PROMISE', w / 2, h / 2 + 3, 64, '#fff'); }, 0, 0.0, 0.216).castShadow = false; }
{ const g = dyn('rag'); M(g, [[bx(0.1, 0.05, 0.012, 0, 0, 0, 0.3), 0xe8404a], [bx(0.03, 0.05, 0.012, 0.03, -0.03, 0.01), 0xf06a70]], 0.6); }
// going nowhere: the treadmill
const treadT = canvasTex(128, 256, (c, w, h) => { c.fillStyle = '#22262c'; c.fillRect(0, 0, w, h); c.fillStyle = '#5a636e'; for (let i = 0; i < 4; i++) c.fillRect(0, i * 64, w, 14); }, [1, 2]);
{ const g = dyn('tread'); add(rbox(0.86, 0.12, 0.8, 0.04), mat(0x3a4250, 0.4), 0, 0.06, 0, g); const b = add(new THREE.PlaneGeometry(0.66, 0.78), mat(0xffffff, 0.7, 0, { map: treadT }), 0, 0.122, 0, g); b.rotation.x = -Math.PI / 2; M(g, [[bx(0.05, 0.95, 0.05, -0.43, 0.55, 0.3), 0x8a94a0], [bx(0.05, 0.95, 0.05, 0.43, 0.55, 0.3), 0x8a94a0], [bx(0.05, 0.05, 0.5, -0.43, 0.8, 0.1), 0xe8a020], [bx(0.05, 0.05, 0.5, 0.43, 0.8, 0.1), 0xe8a020]], 0.4, 0.2); sign(g, 0.84, 0.17, 840, (c, w, h) => { rr(c, 0, 0, w, h, 30, '#1c2026'); txt(c, 'DISTANCE: 0.0', w / 2, h / 2 + 5, 96, '#ff5a3a'); }, 0, 0.5, 0.34); }

// ---------- 4. his room at night: the evidence, the plan ----------
const roomG = indoor('room', { x: 2.8, wall: (c, w, h) => { c.fillStyle = '#54628e'; c.fillRect(0, 0, w, h); grain(c, w, h, 2600, '20,20,60', 0.09); for (let i = 0; i < 16; i++) { c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(i * 64, 0, 28, h); } c.fillStyle = '#e8dcc0'; c.fillRect(0, h - 50, w, 50); }, floor: planks([150, 98, 62], '#4a2a16'), hemi: [0xd8dcff, 0x7a5a48, 0.5], sun: [0xa8b8ff, 0.35, [4, 4, 3]], key: 0xffd8a0, kI: 1.0, ceil: 0x9aa4cc });
const CB = [0.0, 1.62, -3.36];      // the cork board
{ const g = roomG; add(rbox(2.0, 1.24, 0.05, 0.02), mat(0x7a4a2a, 0.6), CB[0], CB[1], CB[2], g); add(new THREE.PlaneGeometry(1.88, 1.12), mat(0xffffff, 0.95, 0, { map: canvasTex(940, 560, (c, w, h) => { c.fillStyle = '#c89a62'; c.fillRect(0, 0, w, h); grain(c, w, h, 5000, '90,50,20', 0.35, 4); }) }), CB[0], CB[1], CB[2] + 0.027, g); windowAt(g, 1.85, 1.75, 0.8, 1.05, cityWin(true), 0xe8dcc0);
  M(g, [[bx(0.95, 0.05, 0.3, -1.85, 1.25, -3.24), 0x8a5a34], [bx(0.95, 0.05, 0.3, -1.85, 1.8, -3.24), 0x8a5a34], ...Array.from({ length: 16 }, (_, i) => { const h = 0.24 + 0.12 * hash(i * 3); return [bx(0.05, h, 0.2, -2.22 + (i % 8) * 0.075, (i < 8 ? 1.275 : 1.825) + h / 2, -3.24), [0xc8302a, 0x2f7f8a, 0xe8b429, 0x7a45cf, 0xf0e8d8][(i * 7) % 5]]; })], 0.7);
  add(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 10), mat(0x2a2a30, 0.4), -1.3, 0.7, -2.9, g); add(new THREE.CylinderGeometry(0.12, 0.2, 0.24, 28, 1, true), mat(0xffc870, 0.7, 0, { side: THREE.DoubleSide, emissive: 0xffa840, emissiveIntensity: 0.9 }), -1.3, 1.45, -2.9, g, false); const r = add(new THREE.CircleGeometry(1.3, 48), mat(0xc8604a, 0.98), 0, 0.008, -1.9, g, false); r.rotation.x = -Math.PI / 2; r.receiveShadow = true; }
const PAP = [['HOURS', '#2f6fb8'], ['EMAILS', '#c8302a'], ['CONTRACT', '#1f8a48'], ['PAY: 0', '#d8202a'], ['MESSAGES', '#7a45cf'], ['MY WORK', '#e8862a'], ['DATES', '#22304a']];
PAP.forEach(([s, k], i) => { const g = dyn('pap' + i); sign(g, 0.4, 0.44, 400, (c, w, h) => { c.fillStyle = ['#fffdf4', '#fff4c8', '#e8f4ff'][i % 3]; c.fillRect(0, 0, w, h); txt(c, s, w / 2, 84, Math.min(92, 440 / s.length), k); for (let q = 0; q < 6; q++) { c.fillStyle = '#b0a898'; c.fillRect(40, 160 + q * 42, 200 + 110 * hash(i * 7 + q), 12); } }, 0, 0, 0); add(new THREE.SphereGeometry(0.018, 12, 10), mat(0xe02a2a, 0.3), 0, 0.19, 0.015, g); });
const PPOS = [[-0.68, 0.24, 0.06], [-0.24, 0.27, -0.05], [0.24, 0.24, 0.04], [0.7, 0.26, -0.06], [-0.62, -0.27, -0.05], [0.0, -0.26, 0.05], [0.64, -0.26, 0.04]];
function papers(t, t0, dt = 0.12) { PPOS.forEach(([x, y, r], i) => { const k = t0 === null ? 1 : easeOut(seg(t, t0 + i * dt, t0 + i * dt + 0.4)); if (k <= 0) return; const e = 1 - k; show('pap' + i, CB[0] + x * k + (hash(i) - 0.5) * 2.4 * e, CB[1] + y - 1.1 * e + 0.5 * Math.sin(k * Math.PI), CB[2] + 0.05 + 2.0 * e, 1, 3 * e, r + 4 * e * (i % 2 ? 1 : -1)); }); }
{ const g = dyn('strings'), q = PPOS.map(([x, y]) => V(CB[0] + x, CB[1] + y + 0.19, CB[2] + 0.075)); for (const [a, b] of [[0, 1], [1, 2], [2, 3], [4, 1], [5, 2], [6, 3], [4, 5], [5, 6]]) add(new THREE.TubeGeometry(new THREE.LineCurve3(q[a], q[b]), 1, 0.006, 5), mat(0xe02a2a, 0.6, 0, { emissive: 0xe02a2a, emissiveIntensity: 0.3 }), 0, 0, 0, g, false); }
{ const g = dyn('wdesk'); M(g, [[bx(1.5, 0.05, 0.62, 0, TY - 0.025, 0), 0xb8763e], ...[-1, 1].flatMap((s) => [-1, 1].map((d) => [bx(0.06, TY, 0.06, s * 0.68, TY / 2, d * 0.25), 0x8a5230]))], 0.5); }
// the phone with the chat
const phT = cvTex(620, 1180); { const g = dyn('phone'); add(rbox(0.7, 1.3, 0.06, 0.05), mat(0x16181e, 0.3), 0, 0, 0, g); add(new THREE.PlaneGeometry(0.625, 1.19), new THREE.MeshBasicMaterial({ map: phT.t, color: new THREE.Color(0.88, 0.88, 0.88) }), 0, 0, 0.032, g, false); }
const CHAT = [['me', 'WHEN DO I', 'GET PAID?', 25.36], ['b', 'SOON!', '', 25.72], ['me', 'IT IS ALREADY', 'NEXT MONTH', 26.1], ['b', 'SOON-ISH!', '', 26.46], ['b', 'NEW PHONE,', 'WHO IS THIS?', 26.8]];
const chat = (t) => phT.draw('c' + CHAT.map((m) => Math.round(20 * seg(t, m[3], m[3] + 0.18))).join(), (c, w, h) => { c.fillStyle = '#e4ecf2'; c.fillRect(0, 0, w, h); c.fillStyle = '#7a2440'; c.fillRect(0, 0, w, 150); txt(c, 'BOSS', w / 2, 84, 78, '#fff'); let y = 186; for (const [who, a, b, at] of CHAT) { const k = backOut(seg(t, at, at + 0.18)), H0 = b ? 178 : 122, wd = b ? 460 : 370, me = who === 'me', x = me ? w - wd - 26 : 26; if (k > 0) { c.save(); c.translate(me ? w - 26 : 26, y + H0 / 2); c.scale(k, k); c.translate(me ? -(w - 26) : -26, -(y + H0 / 2)); rr(c, x, y, wd, H0, 40, me ? '#2f7df0' : '#fff'); const ink = me ? '#fff' : '#1a1614'; txt(c, a, x + wd / 2, y + (b ? 58 : H0 / 2 + 4), 56, ink); if (b) txt(c, b, x + wd / 2, y + 124, 56, ink); c.restore(); } y += H0 + 24; } });
// the ledger: every line stamped
const ledger = (n) => noteT.draw('l' + Math.round(n * 24), (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = '#22304a'; c.fillRect(0, 0, w, 190); txt(c, 'WHAT I AM OWED', w / 2, 102, 88, '#fff'); ['MONTH 1', 'MONTH 2', 'MONTH 3'].forEach((s, i) => { const y = 350 + i * 255; txt(c, s, 44, y, 80, '#22304a', 900, 'left'); c.fillStyle = '#c8c0b0'; c.fillRect(50, y + 110, w - 100, 6); const k = clamp((n - i) * 3); if (k > 0) { c.save(); c.translate(684, y); c.rotate(-0.12); const z = 1 + 0.7 * (1 - k); c.scale(z, z); c.globalAlpha = k; c.lineWidth = 14; c.strokeStyle = '#d8202a'; c.strokeRect(-178, -66, 356, 132); txt(c, 'NOT PAID', 0, 6, 62, '#d8202a'); c.restore(); } }); });
// the plan, drawn on a board
const planT = cvTex(1100, 1000); { const g = dyn('plan'); add(rbox(1.3, 1.18, 0.05, 0.02), mat(0xd8dce2, 0.4), 0, 0, 0, g); add(new THREE.PlaneGeometry(1.22, 1.109), mat(0xffffff, 0.6, 0, { map: planT.t, emissive: 0xffffff, emissiveMap: planT.t, emissiveIntensity: 0.1 }), 0, 0, 0.027, g, false); }
const faceA = mug('boss', { expr: 'confused', arms: 'down' }), faceB = mug('him', { expr: 'sly', arms: 'down' }), faceC = mug('himSpy', { expr: 'sly', arms: 'down', stache: 1, fedora: 1, mono: 1 });
const planDraw = (k, d) => planT.draw('p' + Math.round(k * 40) + '-' + Math.round(d * 20), (c, w, h) => { c.fillStyle = '#fbfcff'; c.fillRect(0, 0, w, h); txt(c, 'THE PLAN', w / 2, 100, 130, '#1a1614'); const face = (im, x, y, s, a = 1, y0 = 0) => { c.save(); c.globalAlpha = a; c.translate(x, y); c.scale(s, s); c.drawImage(im, 60, y0, 392, 420, -196, -210, 392, 420); c.restore(); };
  face(faceB, 230, 480, 1.0, 1 - d, 128); if (d > 0) face(faceC, 230, 480, 1.0 * (0.7 + 0.3 * backOut(d)), d, 128); txt(c, d > 0.5 ? 'NOT ME' : 'ME', 230, 790, 110, d > 0.5 ? '#1f8a48' : '#2f6fb8'); if (k > 0.15) { const q = clamp((k - 0.15) * 3); face(faceA, 860, 480, 1.0 * backOut(q)); txt(c, 'BOSS', 860, 790, 110 * q, '#7a2440'); }
  const e = clamp((k - 0.5) * 2); if (e > 0) { c.strokeStyle = '#d8202a'; c.lineWidth = 26; c.lineCap = 'round'; c.beginPath(); c.moveTo(420, 450); c.lineTo(420 + 230 * e, 450); c.stroke(); if (e > 0.9) { c.beginPath(); c.moveTo(590, 395); c.lineTo(655, 450); c.lineTo(590, 505); c.stroke(); } txt(c, 'HELLO!', 540, 350, 66 * e, '#d8202a'); } });
{ const g = dyn('plane'); const v = (a) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); q.computeVertexNormals(); return q; }; const m = mat(0xfffaf0, 0.8, 0, { side: THREE.DoubleSide, emissive: 0xfffaf0, emissiveIntensity: 0.15 }), m2 = mat(0xd8d0c0, 0.8, 0, { side: THREE.DoubleSide }); add(v([-0.2, 0.02, 0, 0.12, 0.03, 0.1, 0.12, 0.03, 0.0]), m, 0, 0, 0, g); add(v([-0.2, 0.02, 0, 0.12, 0.03, -0.1, 0.12, 0.03, 0.0]), m, 0, 0, 0, g); add(v([-0.2, 0.02, 0, 0.12, 0.03, 0.0, 0.12, -0.06, 0.0]), m2, 0, 0, 0, g); }

// ---------- 5. the café: Mr. Nobody meets the boss ----------
const cafG = indoor('caf', { wall: (c, w, h) => { c.fillStyle = '#b8644a'; c.fillRect(0, 0, w, h); for (let r = 0; r < 20; r++) for (let i = -1; i < 11; i++) { const q = 0.86 + 0.24 * hash(r * 13 + i); c.fillStyle = `rgb(${184 * q | 0},${96 * q | 0},${72 * q | 0})`; c.fillRect(i * 102 + (r % 2) * 51 + 3, r * 38 + 3, 96, 32); } }, floor: (c, w, h) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#efe6d4' : '#3f7a78'; c.fillRect(i * 128, k * 128, 127, 127); } }, hemi: [0xffeedc, 0x8a5a48, 0.62], sun: [0xffd8a8, 0.42, [-3, 4, 5]], key: 0xffe0b8, kI: 0.98, ceil: 0xc8d4cc });
{ const g = cafG; windowAt(g, -1.9, 1.65, 1.1, 1.3, cityWin(false), 0x2f5a58); sign(g, 1.3, 0.5, 900, (c, w, h) => { rr(c, 0, 0, w, h, 60, '#1f3f3e'); txt(c, 'CAFÉ', w / 2, h / 2 + 14, 240, '#ffd98a'); }, 0.15, 2.15, -3.34); M(g, [[bx(1.7, 0.95, 0.5, 2.1, 0.475, -3.0), 0x2f5a58], [bx(1.8, 0.06, 0.6, 2.1, 0.98, -3.0), 0xd8b48a], [bx(1.5, 0.05, 0.24, 2.1, 1.65, -3.26), 0x6a3a20], ...Array.from({ length: 9 }, (_, i) => [cy(0.05, 0.04, 0.11, 1.5 + i * 0.15, 1.73, -3.24), [0xf4ead6, 0xe8a03a, 0x4a8a88][i % 3]]), [bx(0.42, 0.42, 0.34, 1.75, 1.22, -3.0), 0xb8bcc4]], 0.45); lampRow(g, 0xe8a03a, 0xb8701a, [-1.0, 1.0], 2.45, -2.5); table(g, -2.5, -2.3, 0.4, 0.72, 0x3f7a78); }
{ const g = dyn('ctable'); add(new THREE.CylinderGeometry(0.42, 0.42, 0.035, 44), mat(0xf4ead6, 0.3), 0, 0.72, 0, g); add(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 14), mat(0x2a2a30, 0.4), 0, 0.36, 0, g); add(new THREE.CylinderGeometry(0.2, 0.24, 0.03, 30), mat(0x2a2a30, 0.4), 0, 0.015, 0, g); for (const s of [-1, 1]) { const m = DYN.mug.clone(true); m.visible = true; m.position.set(s * 0.18, 0.738, 0.1); m.rotation.y = s > 0 ? 0 : Math.PI; g.add(m); } }
{ const g = dyn('plant'); M(g, [[cy(0.24, 0.18, 0.42, 0, 0.21, 0, 26), 0xd8703e]]); const l = []; for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 0.34 * Math.sqrt(hash(i * 3)); l.push([Math.cos(a) * r, 0.5 + 0.42 * hash(i * 7), Math.sin(a) * r * 0.6, 0.11 + 0.04 * hash(i), [0x3f8a4a, 0x57a058, 0x2f7040][i % 3], 0.55, 1.5, 0.5]); } balls(g, l); }

// ---------- 6. the town square: everything out in the open ----------
const sqG = outdoor('sq', { sky: ['#4a94d0', '#8cc8ea', '#f8e4c8'], cloud: 'rgba(255,255,255,0.7)', hills: ['#7a9aa8'], woods: ['#5f9a55', '#6fab60', '#4f8a4a'], ground: ['#b8a890', '#c4b49c', '#a89880'], sand: true, bg: 0x9ad0ea, hemi: [0xeaf2ff, 0xa89880, 0.62], sun: [0xffe2b0, 0.4, [3, 5, 4]], kI: 0.78, pano: 0.75 });
{ const g = sqG; [[-3.6, 0xe8a08a, 3.0], [-2.2, 0xf0d090, 3.6], [-0.75, 0x90b8c8, 3.1], [0.75, 0xd89aa8, 3.8], [2.2, 0xa8c890, 3.2], [3.6, 0xe8b46a, 3.5]].forEach(([x, c, h], i) => { add(rbox(1.42, h, 1.0, 0.03), mat(c, 0.85), x, h / 2, -5.4, g); const L = []; for (let r = 0; r < 2; r++) for (const s of [-1, 1]) { L.push([bx(0.36, 0.52, 0.04, x + s * 0.34, 1.55 + r * 0.85, -4.89), 0xfff6e8]); L.push([bx(0.28, 0.44, 0.05, x + s * 0.34, 1.55 + r * 0.85, -4.885), 0x4a6a8a]); } L.push([bx(1.3, 0.62, 0.05, x, 0.55, -4.89), 0x5a7a8a]); L.push([bx(1.5, 0.12, 1.1, x, h, -5.4), 0xfff6e8]); M(g, L, 0.6); for (let k = 0; k < 7; k++) { const a = add(new THREE.BoxGeometry(0.19, 0.03, 0.42), mat(k % 2 ? 0xfff6e8 : [0xc8402e, 0x2f8a78, 0x3f6fb8][i % 3], 0.8), x - 0.57 + k * 0.19, 1.0, -4.72, g); a.rotation.x = 0.5; } }); tree(g, -2.9, -3.9, 1.0); tree(g, 2.95, -3.9, 1.05); for (const x of [-1.9, 1.9]) { add(new THREE.CylinderGeometry(0.03, 0.05, 2.3, 12), mat(0x2a3432, 0.4), x, 1.15, -3.5, g); add(new THREE.SphereGeometry(0.13, 20, 14), glow(1.4, 1.2, 0.8), x, 2.4, -3.5, g, false); } }
{ const g = sqG, L = [[bx(2.7, 0.24, 1.3, 0, 0.12, -2.6), 0x9a6236], [bx(2.7, 0.05, 0.06, 0, 0.22, -1.93), 0xffd24a], [bx(0.12, 2.5, 0.12, -1.3, 1.4, -2.2), 0xc89a2e], [bx(0.12, 2.5, 0.12, 1.3, 1.4, -2.2), 0xc89a2e], [bx(2.7, 2.5, 0.05, 0, 1.4, -3.15), 0x5a1c34]]; M(g, L, 0.5); add(rbox(2.84, 0.5, 0.16, 0.04), mat(0x7a1c30, 0.6), 0, 2.62, -2.18, g); add(rbox(1.36, 0.66, 0.08, 0.04), mat(0x5a1424, 0.6), 0, 2.36, -1.98, g); sign(g, 1.3, 0.62, 1000, (c, w, h) => { txt(c, 'UNPAID', w / 2, h * 0.29, 215, '#ffd24a'); txt(c, 'WAGES', w / 2, h * 0.75, 215, '#fff'); }, 0, 2.36, -1.93).castShadow = false; }
for (const n of ['curL', 'curR']) { const g = dyn(n), ge = new THREE.PlaneGeometry(1.24, 2.16, 60, 1), p = ge.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.045 * Math.sin(p.getX(i) * 34)); ge.computeVertexNormals(); add(ge, mat(0xc8283a, 0.75, 0, { side: THREE.DoubleSide, emissive: 0x801020, emissiveIntensity: 0.25 }), 0, 1.3, 0, g); }
const curtains = (k) => { for (const [n, s] of [['curL', -1], ['curR', 1]]) { const w = lerp(1, 0.2, k), g = show(n, s * (1.24 - 0.62 * w), 0, -2.12, 1); g.scale.set(w, 1, 1); } };
num3d('nwork', [['WORK', 250, WHT], ['=', 190, YEL], ['PAY', 300, GRN]], 0.95, 900); num3d('npaid', [['PAID?', 260, GRN]], 1.1);

// ---------- speech ----------
bubble('bno', [['NO.', 180, 230]], '#ffd21f', '#1a1614', 1); bubble('bx1', [['THE BANK', 128, 118], ['IS SLEEPING', 252, 112]], '#fff', '#1a1614', 1); bubble('bx2', [['MY DOG ATE', 128, 108], ['YOUR MONEY', 252, 108]], '#fff', '#1a1614', 1); bubble('bpr', [['I PROMISE!', 188, 140]], '#8ae0a0', '#1a1614', 1); bubble('bha', [['HA HA HA!', 188, 146]], '#fff', '#c8302a', 1);
bubble('bwho', [['HAVE WE', 128, 124], ['MET?', 252, 150]], '#fff', '#1a1614', 1); bubble('bpay', [['PAY?', 185, 220]], '#fff', '#1a1614', -1); bubble('bmine', [['MINE!', 185, 220]], '#ff8a7a', '#1a1614', 1); bubble('bnev', [['NEVER', 126, 130], ['MET HIM.', 252, 130]], '#fff', '#1a1614', -1); bubble('bzz', [['Z Z Z', 185, 200]], '#cfe4ff', '#22304a', 1);

// ---------- the tools of the last scene ----------
const stachM = mat(0x3a2016, 0.6, 0, { emissive: 0x3a2016, emissiveIntensity: 0.3 });
{ const g = dyn('mst'); for (const s of [-1, 1]) { const b = new THREE.Group(); b.name = 'b' + s; g.add(b); add(new THREE.CylinderGeometry(0.026, 0.044, 1, 14).rotateZ(-s * Math.PI / 2).translate(s * 0.5, 0, 0), stachM, 0, 0, 0, b); const c = new THREE.Group(); c.name = 'c' + s; g.add(c); add(new THREE.TorusGeometry(0.085, 0.026, 12, 30, 4.4), stachM, 0, 0.085, 0, c).rotation.z = -Math.PI / 2; c.scale.x = s; } }
function longStache(x, y, z, len) { const g = show('mst', x, y, z); for (const s of [-1, 1]) { g.getObjectByName('b' + s).scale.set(Math.max(0.01, len), 1, 1); g.getObjectByName('c' + s).position.set(s * len, 0, 0); } }
{ const g = dyn('rod'); add(new THREE.CylinderGeometry(0.008, 0.02, 1.5, 10).translate(0, 0.75, 0), mat(0xb8803e, 0.5), 0, 0, 0, g); add(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 18), mat(0xc8302a, 0.4), 0.03, 0.3, 0, g).rotation.z = Math.PI / 2; }
{ const g = dyn('fline'); add(new THREE.CylinderGeometry(0.004, 0.004, 1, 6).translate(0, -0.5, 0), mat(0xffffff, 0.6, 0, { emissive: 0xffffff, emissiveIntensity: 0.4 }), 0, 0, 0, g, false); }

const glowS = dyn('halo'); add(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.3, blending: THREE.AdditiveBlending, map: canvasTex(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 4, 128, 128, 126); g.addColorStop(0, 'rgba(255,226,150,1)'); g.addColorStop(1, 'rgba(255,200,100,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }) }), 0, 0, 0, glowS, false);
{ const g = dyn('stool'); add(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 36), mat(0xb8743e, 0.45), 0, 0.64, 0, g); add(new THREE.CylinderGeometry(0.03, 0.035, 0.62, 14), mat(0x8a5230, 0.5), 0, 0.32, 0, g); add(new THREE.CylinderGeometry(0.13, 0.15, 0.03, 28), mat(0x8a5230, 0.5), 0, 0.015, 0, g); }

// ---------- paper and money in the air ----------
const air = Array.from({ length: 84 }, (_, i) => { const m = add(new THREE.PlaneGeometry(1, 1), billM[i % 3], 0, 0, 0, scene, false); m.castShadow = true; m.visible = false; return m; });
// kind: 'bill' | 'cash' | 'card'; falls from above round (x, z), started at t0; burst = thrown outward from (x, y, z)
function falling(t, kind, t0, o = {}) { const n = o.n ?? 60, W0 = o.w ?? 2.6, x = o.x ?? 0, z = o.z ?? -2.2, D = o.d ?? 1.6; air.forEach((m, i) => { m.visible = false; if (i >= n) return; m.material = kind === 'cash' ? cashM : kind === 'card' ? cardM[i % 4] : billM[i % 3]; const [w, h] = kind === 'cash' ? [0.2, 0.09] : kind === 'card' ? [0.22, 0.139] : [0.15, 0.2];
    if (o.burst) { const q = t - t0; if (q < 0) return; const a = hash(i) * 6.283, v = 0.6 + 1.3 * hash(i * 3), e = 1 - Math.exp(-q * 2.6), y = o.y + (0.7 + 1.2 * hash(i * 7)) * e - 0.55 * q * q; m.visible = y > 0.01; m.position.set(x + Math.cos(a) * v * e, y, z + Math.sin(a) * v * e * 0.6); }
    else { const v = 0.75 + 0.5 * hash(i * 3), T = 3.0 / v, q = (t - t0) - hash(i * 7) * (o.spread ?? 1.4); if (q < 0) return; const u = o.once ? q / T : (q / T) % 1; if (u > 1) return; m.visible = true; m.position.set(x + (hash(i * 11) - 0.5) * W0 + 0.1 * Math.sin(t * 2.4 + i), 3.0 * (1 - u) + 0.02, z + (hash(i * 13) - 0.5) * D); }
    m.scale.set(w, h, 1); m.rotation.set(t * (1.5 + hash(i)) + i, t * (1.2 + hash(i * 5)) + i * 2, i); }); }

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
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value. act(t) shows the props of the shot.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const SPELL = { realized: 'realised', recognizing: 'recognising', 'simple.': 'simple:', 'People': 'people', 'up,': 'up.' };      // the owner's script spelling
const WORDS = RAW.map((w, i) => [w[0] === 'but' && RAW[i - 1][0] === 'up,' ? 'But' : SPELL[w[0]] ?? w[0], w[0] === 'Would' ? 54.0 : w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => (t < at ? 0 : backOut(seg(t, at, at + d)));
const HA = 1.18, HB = 1.33, Z0 = -1.95;      // head heights (him/her, the boss), and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const num = (name, t, at, x, y, z, s = 1, ry = 0) => show(name, x, y + 0.012 * Math.sin(t * 2.3), z, s * pop(t, at, 0.26), ry + 0.05 * Math.sin(t * 1.6));
const say = (name, t, at, x, y, z, s = 1, off = 99) => show(name, x, y + 0.01 * Math.sin(t * 3), z, s * pop(t, at, 0.2) * (1 - smooth(seg(t, off, off + 0.12))), 0, 0.02 * Math.sin(t * 2.2));
const talk = true, bob = true;
const desk = (x = 0.46, z = -1.45) => show('bdesk', x, 0, z);
const SPY = { stache: 1, fedora: 1, mono: 1 };
const Bz = -1.98;      // the boss stands behind his desk

const SHOTS = [
  // ================= HOOK
  // "My former boss refused to pay"
  S(0, 'off', null, mv([0.1, 1.36, 1.35], [0.0, 1.3, 1.0], [0.02, 1.02, -1.8], 42, [0, 1.1, -1.8]), [P('boss', 0.46, (tl, t) => ({ expr: t < 0.8 ? 'grin' : 'smug', gaze: -0.6, arms: 'hold', prop: 'sack', bob: t < 0.8, tilt: 0 }), Bz), P('him', -0.5, (tl, t) => ({ expr: t < 0.9 ? 'awkward' : 'sad', gaze: 0.7, gazeY: -0.2, arms: 'give' }), -1.6)], { act: (t) => { desk(); say('bpay', t, 0.1, -0.5, 1.76, -1.55, 0.74, 0.95); } }),
  // "the money he owed me,"  - NO.
  S(1.5, 'off', 'push', on(0.42, Bz, HB + 0.1, 2.9, 2.5, 0.1, 40), [P('boss', 0.46, (tl, t) => ({ expr: t < 1.7 ? 'smug' : 'laugh', gaze: -0.4, talk: t > 1.6, arms: 'hold', prop: 'sack', bob }), Bz)], { act: (t) => { desk(); say('bno', t, 1.62, 0.2, 1.88, -1.75, 0.68); } }),
  // "so I decided to approach the situation"
  S(2.5, 'off', 'whip -1', on(-0.5, -1.6, HA, 2.25, 1.75, 0.1, 37), [P('him', -0.5, (tl, t) => ({ expr: t < 3.1 ? 'angry' : t < 3.75 ? 'squint' : 'sly', gaze: t < 3.1 ? 0.8 : 0, arms: t < 3.2 ? 'fists' : 'idea', talk: t > 3.7 }), -1.6)], { act: (t) => { if (t > 3.72) show('bulb', -0.18, 1.92, -1.62, pop(t, 3.76), 0, 0.1 * Math.sin(t * 5)); }, stars: [-0.18, 1.92, -1.6, 3.8], starS: 0.55 }),
  // "from a completely different angle."  - and the camera takes that literally
  S(4.38, 'off', 'zoom', mv([-0.3, 1.0, 0.75], [-0.42, 1.12, 0.35], [-0.5, 1.03, -1.6], 41, [-0.5, 1.1, -1.6]), [P('himSpy', -0.5, (tl, t) => ({ expr: t < 5.2 ? 'sly' : 'smug', gaze: 0, arms: t < 5.2 ? 'hips' : 'cross', stache: pop(t, 4.62), fedora: pop(t, 4.95), feY: -60 * (1 - easeOut(seg(t, 4.95, 5.12))), mono: pop(t, 5.22) }), -1.6)], { roll: (t) => -0.42 * backOut(seg(t, 4.5, 5.3)) + 0.03 * Math.sin(t * 2), stars: [-0.5, 1.25, -1.5, 5.24] }),
  // ================= BUILD
  // "I had worked for this company"
  S(6.3, 'wrk', 'pull', mv([-0.18, 1.4, 0.95], [0.08, 1.34, 0.7], [0, 0.98, -1.9], 43, [0, 1.1, Z0]), [P('himWork', -0.36, (tl, t) => ({ expr: 'grin', gaze: 0.2, talk, arms: 'mug', prop: 'mallet', bob })), P('herWork', 0.36, (tl, t) => ({ expr: 'happy', gaze: -0.3, arms: 'clap', bob }))], { act: (t) => belt(t, 0.7) }),
  // "and fulfilled my responsibilities,"
  S(7.62, 'wrk', 'push', mv([-0.1, 1.3, 1.6], [0.03, 1.26, 1.25], [-0.03, 1.06, -1.5], 42, [0, 1.1, -1.5]), [P('himWork', -0.4, (tl, t) => ({ expr: 'grin', gaze: 0.8, arms: 'point', bob }), -1.7)], { act: (t) => { show('clip', 0.2, 1.16, -1.3, 0.98, -0.08 + 0.05 * Math.sin(t * 2), 0.03); clipDraw((t - 7.7) / 0.27); } }),
  // "expecting to receive"
  S(9.12, 'wrk', 'pull', mv([0.14, 1.34, 0.95], [-0.02, 1.3, 0.65], [0, 1.0, -1.9], 43, [0, 1.1, Z0]), [P('himWork', -0.36, { expr: 'happy', gaze: 0, gazeY: -0.5, arms: 'give', bob }), P('herWork', 0.36, { expr: 'happy', gaze: 0, gazeY: -0.5, arms: 'give', bob })], { act: (t) => belt(t, 0.7) }),
  // "the salary I had earned."  - in his head it is already here
  S(10.16, 'wrk', 'push', mv([0.08, 1.12, 0.85], [-0.03, 1.18, 0.55], [0, 1.2, -1.95], 43, [0, 1.1, Z0]), [P('himWork', -0.34, { expr: 'laugh', gazeY: -1, gaze: 0.4, arms: 'cheeks', bob }), P('herWork', 0.34, { expr: 'laugh', gazeY: -1, gaze: -0.4, arms: 'clap', bob })], { act: (t) => { const s = pop(t, 10.2, 0.3); show('halo', 0, 1.8, -2.35, 0.5 * s, 0, t * 0.3); show('cash', 0, 1.68 + 0.03 * Math.sin(t * 3), -2.1, 0.92 * s, 0.35 * Math.sin(t * 1.6)); falling(t, 'cash', 9.6, { n: 40, z: -2.1 }); }, stars: [0, 1.8, -1.9, 10.35] }),
  // "But when payment time arrived,"
  S(11.14, 'cor', 'pull', mv([0.1, 1.5, 0.85], [-0.02, 1.46, 0.4], [0, 1.36, -2.6], 42, [0, 1.6, -2.6]), [P('him', -0.36, { expr: 'grin', gaze: 0.4, gazeY: -1, arms: 'clap', bob }, -2.15), P('her', 0.36, { expr: 'happy', gaze: -0.4, gazeY: -1, arms: 'clap', bob }, -2.15)], { hideWin: true, act: (t) => { const D = ['29', '30', '31', 'PAYDAY'], q = (t - 11.2) / 0.2, i = Math.min(3, Math.max(0, Math.floor(q))), f = Math.min(1, q - i); calDraw(D[i]); show('cal', 0, 1.95, -2.5, 0.8 + (i === 3 ? 0.08 * pop(t, 11.8) : 0)); if (i > 0 && f < 1 && t < 12.05) { const g = show('calpage', 0.5 * f, 1.86 + 0.75 * f, -2.44 + 0.3 * f, 0.8); g.rotation.set(-1.3 * f, 0, -0.8 * f); } }, conf: 11.84 }),
  // "things became complicated."  - a moth
  S(12.46, 'cor', 'push', on(-0.36, -2.15, HA, 1.95, 1.6, 0.05, 38), [P('him', -0.36, (tl, t) => ({ expr: t < 12.85 ? 'grin' : t < 13.2 ? 'confused' : 'shock', gaze: t < 12.85 ? 0 : 0.5, gazeY: t < 12.85 ? 1 : -0.6, arms: 'hold', prop: 'env' }), -2.15)], { act: (t) => { const q = t - 12.8; if (q > 0) moth(t, -0.36 + 0.34 * easeOut(clamp(q / 0.5)) + 0.05 * Math.sin(q * 9), 0.92 + 0.6 * easeOut(clamp(q / 0.8)), -1.95 + 0.1 * Math.sin(q * 4), 1.0 * pop(t, 12.8)); } }),
  // "My former employer kept delaying the money,"
  S(13.76, 'cor', 'pull', mv([-0.24, 1.44, 0.95], [0.06, 1.4, 0.6], [0.05, 1.24, -2.6], 44, [0, 1.3, -2.6]), [P('boss', 0.06, (tl, t) => ({ expr: 'grin', gaze: -0.4, talk: true, arms: t < 14.9 ? 'wave' : 'shrug', bob }), -3.02, 0.06), P('him', -0.48, (tl, t) => ({ expr: t < 14.6 ? 'confused' : 'judge', gaze: 0.7, gazeY: -0.4, arms: t < 14.9 ? 'down' : 'hips' }), -1.95)], { act: (t) => { const L = [['TODAY', 0], ['TOMORROW', 14.2], ['NEXT WEEK', 14.72], ['NEXT YEAR', 15.24]]; let k = L[0], f = 1; for (const q of L) if (t >= q[1]) { k = q; f = q[1] ? seg(t, q[1], q[1] + 0.16) : 1; } payDraw(k[0]); show('counter', 0.06, 0, -2.78); const g = show('paysign', -0.2, 2.44, -2.7, 0.85); g.rotation.x = -1.5 * (1 - backOut(f)); }, winBoss: true }),
  // "giving excuses,"
  S(15.84, 'cor', 'push', on(0.06, -3.0, HB + 0.16, 3.2, 2.85, 0.08, 42), [P('boss', 0.06, (tl, t) => ({ expr: t < 16.3 ? 'awkward' : 'fake', gaze: t < 16.3 ? -0.5 : 0.5, talk, arms: t < 16.3 ? 'shrug' : 'clap', sweat: true }), -3.02, 0.06)], { act: (t) => { show('counter', 0.06, 0, -2.78); say('bx1', t, 15.92, -0.2, 2.12, -2.7, 0.62); say('bx2', t, 16.3, 0.27, 1.84, -2.6, 0.58); } }),
  // "and making promises"
  S(16.84, 'off', 'pull', mv([0.12, 1.4, 1.4], [0.0, 1.34, 1.05], [0.02, 1.12, -1.8], 43, [0, 1.1, -1.8]), [P('boss', 0.46, (tl, t) => ({ expr: 'grin', gaze: -0.5, talk, arms: 'up', bob }), Bz), P('him', -0.5, (tl, t) => ({ expr: 'neutral', gaze: 0.4, gazeY: -0.9, arms: 'down' }), -1.6)], { act: (t) => { desk(); for (let i = 0; i < 5; i++) { const k = pop(t, 16.9 + i * 0.14, 0.25), u = seg(t, 16.9 + i * 0.14, 18.0); show('prom' + i, [-0.3, 0.12, -0.62, -0.1, 0.5][i], lerp([1.4, 1.75, 1.6, 1.9, 2.0][i], [1.78, 2.06, 2.02, 2.3, 2.18][i], easeOut(u)), -1.75 + 0.05 * i, k); } } }),
  // "that never seemed to turn into actual payments."  - they burst, one by one
  S(18.0, 'off', 'push', on(-0.5, -1.6, HA + 0.2, 2.5, 2.05, 0.06, 40), [P('him', -0.5, (tl, t) => ({ expr: t < 18.3 ? 'neutral' : t < 19.2 ? 'shock' : 'bored', gaze: t < 19.2 ? Math.sin(t * 6) * 0.6 : 0, gazeY: t < 19.2 ? -0.9 : 0, arms: t < 18.3 ? 'down' : t < 19.2 ? 'ears' : 'down' }), -1.6)], { act: (t) => { [18.28, 18.52, 18.76, 19.0, 19.2].forEach((at, i) => { const x = -0.5 + [-0.42, -0.14, 0.14, 0.42, 0][i], y = [1.78, 2.0, 2.0, 1.78, 1.76][i]; if (t < at) show('prom' + i, x, y + 0.02 * Math.sin(t * 3 + i), -1.62, t > at - 0.05 ? 1.14 : 1, 0, 0.06 * Math.sin(t * 2 + i)); else { const q = t - at; if (q < 0.45) show('rag', x + 0.1 * q, y - 0.1 * q - 1.6 * q * q, -1.5, 0.9, q * 5, q * 7); } }); }, burst: [18.28, 18.52, 18.76, 19.0, 19.2].map((at, i) => [-0.5 + [-0.42, -0.14, 0.14, 0.42, 0][i], [1.78, 2.0, 2.0, 1.78, 1.76][i], -1.5, at]) }),
  // "Eventually, I realised that"  - cobwebs
  S(19.84, 'cor', 'pull', mv([-0.16, 1.4, 1.0], [0.04, 1.34, 0.65], [0, 1.08, -2.0], 43, [0, 1.1, Z0]), [P('him', -0.36, (tl, t) => ({ expr: t < 20.6 ? 'tired' : 'full0', gaze: 0, arms: 'down' })), P('her', 0.36, (tl, t) => ({ expr: t < 20.75 ? 'bored' : 'judge', gaze: t < 20.75 ? 0 : -0.5, arms: 'cross' }))], { act: (t) => { show('shut', 0, 1.85, -3.2); payDraw('NEXT YEAR'); show('paysign', 0, 2.42, -2.7, 1.02); show('web0', -0.68, 1.62, -1.9, 1.1); show('web1', 0.7, 1.62, -1.9, 1.05, Math.PI); show('web2', -0.12, 1.0, -1.88, 0.62); show('web3', 0.12, 0.95, -1.88, 0.55, Math.PI); if (t > 19.9) moth(t, 0.02 + 0.2 * Math.sin(t * 2.2), 1.6 + 0.08 * Math.sin(t * 5), -1.8, 0.9); } }),
  // "simply asking again wasn't"  - walking, and getting nowhere
  S(21.18, 'off', 'pull', mv([-0.1, 1.42, 1.5], [0.05, 1.36, 1.1], [0, 1.04, -1.8], 43, [0, 1.1, -1.8]), [P('boss', 0.58, (tl, t) => ({ expr: 'smug', gaze: -0.5, arms: 'hold', prop: 'sack' }), Bz), P('him', -0.48, (tl, t) => ({ expr: t < 21.8 ? 'awkward' : 'squint', gaze: 0.6, talk, arms: t < 21.8 ? 'give' : 'fists', walk: true, sweat: true }), -1.6, 0.12)], { act: (t) => { desk(0.68); treadT.offset.y = (t * 1.6) % 1; show('tread', -0.48, 0, -1.6); say('bpay', t, 21.5, -0.48, 1.9, -1.55, 0.72); } }),
  // "getting me anywhere."
  S(22.42, 'off', 'push', mv([-0.62, 1.16, 0.75], [-0.5, 1.22, 0.4], [-0.48, 1.03, -1.6], 41, [-0.48, 1.2, -1.6]), [P('him', -0.48, (tl, t) => ({ expr: t < 22.95 ? 'yawn' : 'tired', gaze: 0, arms: 'down', walk: t < 23.0, sweat: true }), -1.6, (tl, t) => 0.12 - 0.05 * smooth(seg(t, 22.95, 23.2)))], { act: (t) => { treadT.offset.y = (Math.min(t, 23.05) * 1.6) % 1; show('tread', -0.48, 0, -1.6); } }),
  // "I started gathering the records"
  S(23.38, 'room', 'pull', mv([0.16, 1.56, 1.25], [-0.02, 1.54, 0.9], [0, 1.36, -2.6], 45, [0, 1.4, -2.6]), [P('himKnit', -0.26, (tl, t) => ({ expr: t < 23.9 ? 'squint' : 'grin', gaze: 0.6, gazeY: -0.7, arms: 'up' }), -1.9)], { act: (t) => { papers(t, 23.45, 0.11); } }),
  // "of what I was owed,"
  S(24.56, 'room', 'push', mv([0.1, 1.68, -0.6], [-0.04, 1.62, -0.9], [0, 1.52, -3.3], 43, [0, 1.62, -3.3], 0.004), [], { act: (t) => { papers(t, null); const g = show('strings', 0, 0, 0); g.children.forEach((m, i) => { m.visible = t > 24.62 + i * 0.07; }); } }),
  // "including the relevant conversations"
  S(25.3, 'room', 'push', mv([0.1, 1.3, 1.6], [-0.06, 1.26, 1.25], [-0.06, 1.13, -1.6], 43, [0.1, 1.2, -1.5]), [P('himKnit', -0.42, (tl, t) => ({ expr: t < 25.9 ? 'judge' : t < 26.5 ? 'angry' : 'shock', gaze: 0.8, arms: 'point' }), -1.85)], { act: (t) => { chat(t); show('phone', 0.22, 1.2, -1.45, 0.88, -0.1 + 0.05 * Math.sin(t * 2), 0.02 * Math.sin(t * 3)); papers(t, null); show('strings', 0, 0, 0).children.forEach((m) => { m.visible = true; }); } }),
  // "and payment details."
  S(27.0, 'room', 'push', mv([-0.06, 1.88, -0.62], [0.03, 1.74, -0.8], [0, 0.76, -1.19], 42, [0, 0.79, -1.27], 0.003), [], { act: (t) => { show('wdesk', 0, 0, -1.3); show('note', 0, TY, -1.27, 1.05); ledger((t - 27.05) / 0.27); show('mug', -0.4, TY, -1.42, 1); show('pen', 0.33, TY + 0.01, -1.2, 0.8, 0.4, 0); }, macro: 1 }),
  // "I also began looking for a way"
  S(28.06, 'room', 'pull', mv([-0.18, 1.4, 0.85], [0.1, 1.34, 0.55], [0, 1.1, -2.0], 43, [0, 1.1, -1.9]), [P('himKnit', (tl, t) => 0.2 * Math.sin((t - 28.06) * 3.4), (tl, t) => ({ expr: 'squint', gaze: Math.cos((t - 28.06) * 3.4) > 0 ? 0.8 : -0.8, arms: 'idea', walk: true }), -1.85)], { act: (t) => { papers(t, null); show('strings', 0, 0, 0).children.forEach((m) => { m.visible = true; }); }, q: [0, 1.75, -1.8, 28.2] }),
  // "to get the employer to"  - he is busy
  S(29.36, 'off', 'pull', mv([0.62, 1.42, 1.1], [0.46, 1.36, 0.7], [0.46, 1.16, -1.8], 43, [0.46, 1.25, -1.98]), [P('boss', 0.46, (tl, t) => ({ expr: 'laugh', gaze: 0, talk, arms: t < 30.0 ? 'hold' : 'mug', prop: t < 30.0 ? undefined : 'plane', bob }), Bz)], { act: (t) => { desk(); show('boots', 0.3, DY, -1.3, 1, 0.1 * Math.sin(t * 4)); show('sack3', 0.86, DY, -1.5, 1); say('bha', t, 29.5, 0.32, 1.9, -1.8, 0.7); } }),
  // "take the situation seriously."  - the invoice becomes a paper plane
  S(30.36, 'off', 'pull', mv([-0.1, 1.42, 1.4], [0.02, 1.36, 1.0], [0, 1.08, -1.8], 43, [0, 1.1, -1.8]), [P('boss', 0.5, (tl, t) => ({ expr: 'laugh', gaze: -0.6, arms: t < 30.62 ? 'mug' : 'lead', prop: t < 30.62 ? 'plane' : undefined, bob }), Bz), P('him', -0.5, (tl, t) => ({ expr: t < 31.02 ? 'judge' : 'angry', gaze: t < 31.02 ? 0.7 : 0, arms: 'hips', sway: 0 }), -1.6)], { act: (t) => { desk(0.54); show('boots', 0.22, DY, -1.3, 1); show('sack3', 0.92, DY, -1.5, 1); const k = seg(t, 30.62, 31.04); if (k > 0) { const f = clamp((t - 31.04) / 0.5); show('plane', lerp(0.44, -0.42, k) + 0.12 * f, 1.32 + 0.35 * Math.sin(k * Math.PI) * 0.8 + 0.16 * k - 1.3 * f * f, -1.5 + 0.1 * f, 1.1, 0, -0.35 + 0.9 * k + 1.2 * f); } } }),
  // ================= EXPLANATION
  // "That's when I came up with an unusual plan"
  S(31.62, 'room', 'pull', mv([0.14, 1.36, 0.8], [-0.02, 1.32, 0.45], [0, 1.2, -2.0], 43, [0, 1.1, Z0]), [P('himKnit', -0.36, (tl, t) => ({ expr: t < 32.0 ? 'squint' : 'sly', gaze: t < 32.0 ? 0 : 0.5, talk: t > 32.2, arms: t < 32.0 ? 'hips' : 'idea' })), P('her', 0.36, (tl, t) => ({ expr: t < 32.6 ? 'neutral' : 'judge', gaze: -0.6, arms: t < 32.6 ? 'down' : 'cross' }))], { act: (t) => { show('bulb', -0.36, 1.92, -1.9, pop(t, 32.0), 0, 0.1 * Math.sin(t * 5)); papers(t, null); show('strings', 0, 0, 0).children.forEach((m) => { m.visible = true; }); }, stars: [-0.36, 1.92, -1.85, 32.05], starS: 0.6 }),
  // "involving a false identity."  - piece by piece
  S(33.4, 'room', 'zoom', mv([0.1, 1.2, 0.35], [-0.03, 1.2, -0.05], [0, 1.09, Z0], 40, [0, 1.15, Z0]), [P('himSpy', 0, (tl, t) => ({ expr: t < 34.2 ? 'sly' : 'smug', gaze: 0, arms: t < 34.5 ? 'hips' : 'guns', stache: pop(t, 33.68), stY: 30 * (1 - seg(t, 33.68, 33.8)), fedora: pop(t, 34.0), feY: -90 * (1 - easeOut(seg(t, 34.0, 34.14))), mono: pop(t, 34.32) }))], { stars: [0, 1.25, -1.85, 34.36], act: (t) => { show('halo', 0, 1.25, -2.4, 0.55 * pop(t, 34.3, 0.4), 0, t * 0.4); } }),
  // "The idea was to get my former boss"
  S(35.1, 'room', 'pull', mv([-0.16, 1.44, 2.1], [0.02, 1.4, 1.75], [0, 1.24, -2.3], 44, [0, 1.35, -2.4]), [P('himSpy', -0.6, (tl, t) => ({ expr: 'sly', gaze: 0.7, talk, arms: 'point', ...SPY }), -2.0)], { act: (t) => { show('plan', 0.3, 1.52, -2.35, 0.95, -0.06); planDraw(seg(t, 35.2, 36.75), seg(t, 35.55, 35.8)); } }),
  // "to engage with me"
  S(36.84, 'caf', 'pull', mv([0.14, 1.4, 1.35], [-0.02, 1.36, 1.0], [0, 1.08, -1.9], 43, [0, 1.15, -1.9]), [P('himSpy', -0.5, (tl, t) => ({ expr: 'grin', gaze: 0.6, talk, arms: 'give', bob, ...SPY })), P('boss', 0.46, (tl, t) => ({ expr: 'grin', gaze: -0.6, arms: 'lead', bob }), -2.05)], { act: () => show('ctable', 0, 0, -1.45) }),
  // "without immediately recognising who I was."
  S(37.84, 'caf', 'whip 1', on(0.42, -2.05, HB + 0.14, 3.0, 2.55, 0.08, 40), [P('boss', 0.46, (tl, t) => ({ expr: t < 38.2 ? 'neutral' : t < 39.1 ? 'squint' : 'grin', gaze: -0.6, talk: t > 38.3 && t < 38.9, arms: t < 39.1 ? 'idea' : 'clap' }), -2.05)], { act: (t) => { show('ctable', 0, 0, -1.45); say('bwho', t, 38.3, 0.2, 1.94, -1.85, 0.64, 39.15); } }),
  // "It was a risky"  - the moustache has its own plans
  S(39.74, 'caf', 'whip -1', on(-0.5, -1.95, HA, 2.0, 1.6, 0.08, 38), [P('himSpy', -0.5, (tl, t) => ({ expr: t < 39.95 ? 'grin' : 'awkward', gaze: t < 40.0 ? 0.6 : 0.2, gazeY: t < 40.0 ? 0 : 0.7, arms: t < 40.45 ? 'down' : 'eat', sweat: true, stache: 1, fedora: 1, mono: 1, stR: 0.62 * backOut(seg(t, 39.88, 40.1)) * (1 - smooth(seg(t, 40.42, 40.6))), stX: 22 * seg(t, 39.88, 40.1) * (1 - seg(t, 40.42, 40.6)), stY: 26 * seg(t, 39.88, 40.1) * (1 - seg(t, 40.42, 40.6)) }))], { act: () => {} }),
  // "and unconventional approach,"  - she sees everything
  S(40.6, 'caf', 'pull', mv([0.1, 1.36, 1.3], [0.24, 1.32, 0.95], [0.1, 1.1, -1.9], 44, [0.1, 1.1, -1.9]), [P('her', -0.34, (tl, t) => ({ expr: 'judge', gaze: 0.9, arms: 'cheeks', prop: 'news' }), -1.6, (tl, t) => -0.02), P('himSpy', 0.46, (tl, t) => ({ expr: 'fake', gaze: -0.4, arms: 'shrug', sweat: true, ...SPY }), -2.35)], { act: (t) => { show('plant', -0.8, 0, -1.35, 1.1); show('ctable', 0.95, 0, -1.85); } }),
  // "but I wanted the"
  S(41.76, 'sq', 'pull', mv([-0.1, 1.42, 1.5], [0.04, 1.44, 1.15], [0, 1.4, -2.0], 45, [0, 1.3, -1.7]), [P('himSpy', -0.5, (tl, t) => ({ expr: 'sly', gaze: 0, talk, arms: 'zip', ...SPY }), -1.55), P('her', 0.5, (tl, t) => ({ expr: 'happy', gaze: -0.5, arms: 'hold' }), -1.55)], { act: () => curtains(0) }),
  // "situation brought into the open."
  S(42.56, 'sq', 'pull', mv([0.12, 1.5, 1.75], [-0.02, 1.5, 1.35], [0, 1.36, -2.2], 47, [0, 1.4, -2.3]), [P('boss', 0, (tl, t) => ({ expr: t < 43.25 ? 'neutral' : 'scream', gaze: 0, arms: 'hold', prop: 'sack', sweat: t > 43.3, bob: t > 43.3 }), -2.7, 0.24), P('himSpy', -0.76, (tl, t) => ({ expr: 'grin', gaze: 0.6, arms: 'point', ...SPY }), -1.6), P('her', 0.76, (tl, t) => ({ expr: 'laugh', gaze: -0.6, arms: 'clap', bob }), -1.6)], { act: (t) => { curtains(easeOut(seg(t, 42.9, 43.35))); if (t > 43.0) show('halo', 0, 1.5, -3.0, 1.0 * pop(t, 43.1, 0.4)); }, conf: 43.3 }),
  // ================= PAYOFF
  // "The real issue was simple:"
  S(44.0, 'wrk', 'pull', mv([0.14, 1.36, 1.0], [-0.02, 1.32, 0.65], [0, 1.24, -2.1], 45, [0, 1.3, -2.0]), [P('himWork', -0.5, { expr: 'neutral', gaze: 0, arms: 'point', talk }, -1.75), P('herWork', 0.5, { expr: 'judge', gaze: 0, arms: 'cross' }, -1.75)], { act: (t) => { num('nwork', t, 44.36, 0, 1.72, -2.1, 0.9); } }),
  // "people had worked, completed their jobs,"
  S(45.3, 'wrk', 'pull', mv([-0.4, 1.5, 1.35], [0.3, 1.46, 1.15], [-0.2, 1.05, -2.0], 47, [0, 1.1, Z0], 0.005, [0.2, 1.05, -2.0]), [P('w1', -0.98, { expr: 'happy', arms: 'hold', bob }, -2.2), P('himWork', -0.5, { expr: 'grin', arms: 'mug', prop: 'mallet', bob, gaze: 0.3 }), P('herWork', 0.02, { expr: 'happy', arms: 'clap', bob }), P('w2', 0.52, { expr: 'happy', arms: 'hold', bob }, -2.2), P('w3', 1.0, { expr: 'grin', arms: 'hips', bob }, -2.2)], { noFit: true, act: (t) => belt(t, 0.9, 1) }),
  // "and deserved to be paid."
  S(47.02, 'wrk', 'push', mv([0.1, 1.36, 1.15], [-0.03, 1.32, 0.8], [0, 1.16, -1.95], 46, [0, 1.1, Z0]), [P('w4', -0.74, { expr: 'angry', arms: 'fists', bob }, -2.4, 0.06), P('w1', 0.74, { expr: 'angry', arms: 'fists', bob }, -2.4, 0.06), P('himWork', -0.36, (tl, t) => ({ expr: t < 47.95 ? 'judge' : 'angry', gaze: 0, talk, arms: 'give' }), -1.8), P('herWork', 0.36, (tl, t) => ({ expr: 'angry', gaze: 0, arms: 'give' }), -1.8)], { noFit: true, act: (t) => { num('npaid', t, 47.95, 0, 1.92, -1.9, 0.86); } }),
  // "My former employer had apparently"
  S(48.42, 'off', 'pull', mv([0.62, 1.42, 1.2], [0.44, 1.38, 0.8], [0.44, 1.14, -1.8], 43, [0.46, 1.25, -1.98]), [P('boss', 0.46, (tl, t) => ({ expr: t < 49.4 ? 'smug' : 'yawn', gaze: 0.3, arms: 'hips' }), Bz)], { act: (t) => { desk(); show('boots', 0.3, DY, -1.3, 1, 0.12 * Math.sin(t * 3)); show('sack3', 0.86, DY, -1.5, 1); show('mug', 0.5, DY, -1.3, 1.1); } }),
  // "hoped everyone would eventually"
  S(49.78, 'cor', 'pull', mv([-0.5, 1.46, 1.3], [0.24, 1.42, 1.1], [-0.24, 1.08, -2.1], 46, [0, 1.1, -2.0], 0.005, [0.2, 1.08, -2.1]), [P('w1', -1.0, { expr: 'tired', arms: 'down' }, -2.25), P('w4', -0.52, { expr: 'sad', arms: 'down' }, -2.0), P('w3', 0, { expr: 'yawn', arms: 'down' }, -2.25), P('w2', 0.5, { expr: 'tired', arms: 'down' }, -2.0), P('her', 1.0, { expr: 'bored', arms: 'cross' }, -2.1)], { noFit: true, act: (t) => { show('shut', 0, 1.85, -3.2); payDraw('NEXT YEAR'); show('paysign', 0, 2.42, -2.7, 1.02); show('web0', -0.86, 1.6, -1.9, 0.9); show('web1', 0.34, 1.62, -1.9, 1.0, Math.PI); show('web2', 0.36, 1.02, -1.88, 0.7); show('web3', -0.28, 1.0, -1.85, 0.66, Math.PI); } }),
  // "give up. But"
  S(50.96, 'off', 'pull', mv([-0.16, 1.4, 1.35], [0.02, 1.34, 1.0], [0.0, 1.1, -1.8], 43, [0, 1.15, -1.8]), [P('boss', -0.32, (tl, t) => ({ expr: 'grin', gaze: 0.7, gazeY: 0.6, arms: 'point', bob }), -1.95)], { act: (t) => { show('shred', 0.32, 0, -1.6, 1.05); show('file3', 0.32, lerp(1.2, 0.72, seg(t, 51.0, 51.56)), -1.6, 0.95, 0, 0.03 * Math.sin(t * 50)); } }),
  // "I wasn't prepared to let the matter disappear."  - not this time
  S(51.6, 'off', 'push', mv([0.14, 1.36, 1.95], [0.04, 1.32, 1.55], [0.06, 1.1, -1.7], 44, [0.1, 1.15, -1.7]), [P('boss', 0.56, (tl, t) => ({ expr: t < 52.1 ? 'grin' : 'shock', gaze: -0.7, arms: t < 52.1 ? 'clap' : 'cheeks', bob: t < 52.1 }), -2.15), P('himSpy', (tl, t) => lerp(-1.6, -0.42, backOut(seg(t, 51.72, 52.04), 1.1)), (tl, t) => ({ expr: t < 52.2 ? 'angry' : 'smug', gaze: t < 52.2 ? 0.8 : 0, talk: t > 52.3, arms: t < 52.26 ? 'take' : 'hold', prop: t < 52.26 ? undefined : 'file', ...SPY }), -1.72)], { noFit: true, act: (t) => { show('shred', 0.16, 0, -1.6, 0.9); if (t < 52.26) { const k = easeInOut(seg(t, 52.06, 52.26)); show('file3', lerp(0.16, -0.42, k), lerp(0.56, 0.9, k) + 0.25 * Math.sin(k * Math.PI), lerp(-1.6, -1.5, k), 0.95, 0, 0.03 * Math.sin(t * 50) * (1 - k) - 0.5 * Math.sin(k * Math.PI)); } }, stars: [-0.42, 1.0, -1.55, 52.28] }),
  // "Would you go to unusual lengths"  - unusual lengths
  S(53.62, 'room', 'pull', { a: V(0.05, 1.22, 0.05), b: V(-0.02, 1.26, 1.5), look: V(0, 1.12, Z0), fov: 40, focus: V(0, 1.15, Z0), ap: 0.006 }, [P('himSpy', 0, (tl, t) => ({ expr: t < 54.5 ? 'sly' : t < 55.0 ? 'full0' : 'smug', gaze: t < 54.5 ? 0 : t < 55.0 ? Math.sin(t * 9) * 0.8 : 0, talk: t > 54.0 && t < 54.5, arms: t < 54.5 ? 'point' : t < 55.0 ? 'down' : 'hips', ...SPY }))], { act: (t) => { const k = easeInOut(seg(t, 54.5, 55.25)); if (k > 0) longStache(0, 1.075, -1.925, 0.15 + 0.5 * k + 0.012 * Math.sin(t * 20) * k); } }),
  // "to recover money someone owed you?"  - and the last move flies at the money bag, into frame 1
  S(55.46, 'off', 'pull', mv([-0.04, 1.42, 2.5], [0.04, 1.4, 2.05], [0.03, 1.14, -1.8], 44, [0.1, 1.15, -1.8], 0.006, [0.1, 1.2, -1.8]), [P('boss', 0.62, (tl, t) => ({ expr: 'zz', gaze: 0, arms: 'down', sleep: true }), -2.05, (tl, t) => -0.12 + 0.015 * Math.sin(t * 3)), P('himSpy', -0.62, (tl, t) => ({ expr: t < 56.6 ? 'squint' : 'grin', gaze: 0.8, gazeY: -0.3, arms: 'give', ...SPY }), -1.7), P('her', -0.2, (tl, t) => ({ expr: t < 56.6 ? 'full0' : 'laugh', gaze: 0.8, arms: t < 56.6 ? 'cover' : 'clap' }), -2.3)], { noFit: true, act: (t) => { desk(0.6); const k = easeInOut(seg(t, 55.75, 56.9)), sx = lerp(0.46, 0.16, k) + 0.03 * Math.sin(t * 5) * k, sy = DY + 0.62 * k, tipX = 0.2 + 0.05 * k, tipY = 1.98; show('sack3', sx, sy, -1.4, 1, 0, 0.1 * Math.sin(t * 5 + 0.6) * k); const rx = -0.46, ry = 0.86, len = Math.hypot(tipX - rx, tipY - ry), g = show('rod', rx, ry, -1.5, 1, 0, -Math.atan2(tipX - rx, tipY - ry)); g.scale.y = len / 1.5; const lx = sx - tipX, ly = tipY - (sy + 0.35); const q = show('fline', tipX, tipY, -1.45, 1, 0, Math.atan2(lx, ly)); q.scale.y = Math.hypot(lx, ly); say('bzz', t, 55.6, 0.58, 1.92, -1.95, 0.5); } }),
];
export const total = 57.6;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || s.noFit || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.map((c) => c[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.62) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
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
  SETS.wrk.g.getObjectByName('ship').visible = s.at !== 44.0 && s.at !== 47.02;
  if (s.act) s.act(t);
  confetti.forEach((m, i) => { const at = s.conf, zz = 0, q = at !== undefined ? t - at - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), zz - 2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1, k0 = s.starS ?? 1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = k0 * (0.28 + 0.34 * easeOut(clamp(q / 0.6))); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(k0 * Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false; const B = s.burst; if (!B) return; const b = B[i % B.length], q = t - b[3], lay = Math.floor(i / B.length); if (q < 0 || q > 0.24 || lay > 1) return; m.visible = true; m.position.set(b[0], b[1], b[2] + 0.01 * lay); m.scale.setScalar((0.5 + 4 * q) * (lay ? 0.6 : 1)); m.material.opacity = 1 - q / 0.24; });
  qMarks.forEach((m, i) => { const Q = s.q, q = Q ? t - Q[3] - i * 0.18 : -1; m.visible = q > 0; if (q <= 0) return; m.position.set(Q[0] + (i - 2) * 0.2, Q[1] + 0.12 * Math.cos((i - 2) * 0.8) + 0.03 * Math.sin(t * 3 + i), Q[2]); m.scale.setScalar(Math.max(0.01, backOut(clamp(q / 0.2)))); m.rotation.z = 0.15 * Math.sin(t * 2.4 + i * 2); });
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
  const E = SETS[s.set], red = s.red ? s.red(t) : 0, dark = Math.max(s.dark ?? 0, 0.45 * red), dim = 1 - 0.55 * dark, f = focusV.copy(s.cam.focus), macro = !!s.macro; f.x += s.pan ? s.pan(t) : 0;
  disL.forEach((l, i) => { l.intensity = 5.5 * red; l.color.set(0xff3020); l.position.set((i ? 1 : -1) * 1.5, 0.7, f.z + 0.9); });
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
  camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(lookV); if (tr.yaw) camera.rotateY(-tr.yaw); if (s.roll) camera.rotateZ(s.roll(t));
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
const KEYWORDS = new Set(['refused', 'pay', 'money', 'situation', 'different', 'worked', 'responsibilities', 'salary', 'payment', 'complicated', 'delaying', 'excuses', 'promises', 'never', 'payments', 'realised', 'asking', 'anywhere', 'records', 'owed', 'conversations', 'details', 'employer', 'seriously', 'unusual', 'false', 'identity', 'boss', 'engage', 'recognising', 'risky', 'unconventional', 'open', 'real', 'simple', 'completed', 'jobs', 'deserved', 'paid', 'everyone', 'give', "wasn't", 'disappear', 'lengths', 'recover']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'-]/g, ''); w.hi = !hit && KEYWORDS.has(k); if (w.hi) hit = true; }); });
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
