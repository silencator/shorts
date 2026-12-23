// "£100" - the family that refused to invest: 2D code-drawn characters in six small 3D worlds.
// Contract for render.mjs: window.total, window.renderAt(t, n). Every frame is a pure function of t.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { W, H, clamp, lerp, seg, smooth, easeInOut, easeOut, spring, backOut, halton, hash } from './lib.js';
import { drawChar, CAST, CW, CH } from './characters.js';
import { duoHand } from './duo.js';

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
  for (let i = 1; i < 9; i++) add(geo, side, 0, 0, -0.009 * i, g, false);
  add(geo, new THREE.MeshBasicMaterial({ map: f, alphaTest: 0.5, color: new THREE.Color(0.8, 0.8, 0.8) }), 0, 0, 0, g, false); g.h = h; return g;
}
const RED = '#ff3a2a', GRN = '#2fe070', YEL = '#ffc400', WHT = '#ffffff', PNK = '#ff6fb0';
num3d('n100', [['JUST', 120, WHT], ['\u00a3100', 330, GRN]], 1.0);
num3d('nthou', [['\u00a3THOUSANDS', 190, WHT]], 1.35);
num3d('n7', [['NEARLY', 110, WHT], ['7 FIGURES', 220, YEL], ['A YEAR', 120, WHT]], 1.5);
num3d('nshare', [['A SHARE?', 220, YEL]], 1.25);
num3d('nha', [['HA HA HA!', 220, YEL]], 1.15);
num3d('nx', [['\u2715', 700, RED]], 0.95, 800);

// ---------- money ----------
const noteDraw = (c, w, h) => { const q = c.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#a4f0cb'); q.addColorStop(0.5, '#6fd6a4'); q.addColorStop(1, '#4fbf90'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(15,90,60,0.22)'; c.lineWidth = w * 0.004; for (let i = 0; i < 26; i++) { c.beginPath(); for (let x = 0; x <= w; x += w / 40) c.lineTo(x, h * (i / 25) + h * 0.05 * Math.sin(x / w * 12 + i * 0.5)); c.stroke(); } c.strokeStyle = '#1f7a55'; c.lineWidth = w * 0.014; c.strokeRect(w * 0.025, h * 0.05, w * 0.95, h * 0.9); c.fillStyle = '#eafff4'; c.beginPath(); c.ellipse(w * 0.8, h * 0.5, w * 0.12, h * 0.33, 0, 0, 7); c.fill(); c.lineWidth = w * 0.008; c.stroke(); c.strokeStyle = '#d8963c'; c.lineWidth = w * 0.042; c.beginPath(); c.arc(w * 0.8, h * 0.5, w * 0.055, 0, 7); c.stroke(); c.strokeStyle = '#ff7fb0'; c.lineWidth = w * 0.026; c.beginPath(); c.arc(w * 0.8, h * 0.49, w * 0.055, 0, 7); c.stroke(); txt(c, '\u00a3100', w * 0.37, h * 0.47, h * 0.52, '#0f5a3c'); txt(c, 'ONE HUNDRED POUNDS', w * 0.37, h * 0.82, h * 0.088, '#1f7a55', 800); txt(c, '100', w * 0.92, h * 0.15, h * 0.13, '#0f5a3c'); txt(c, '\u00a3100', w * 0.1, h * 0.15, h * 0.11, '#0f5a3c'); };
const noteT1 = canvasTex(1024, 520, noteDraw), noteM = mat(0xffffff, 0.85, 0, { map: noteT1, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: noteT1, emissiveIntensity: 0.1 });
const noteGeo = new THREE.PlaneGeometry(0.4, 0.203, 20, 1); { const p = noteGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.012 * Math.sin(p.getX(i) * 15)); noteGeo.computeVertexNormals(); }
add(noteGeo, noteM, 0, 0, 0, dyn('note'));
const smallT = canvasTex(400, 200, (c, w, h) => { c.fillStyle = '#7fdcae'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1f7a55'; c.lineWidth = 12; c.strokeRect(14, 14, w - 28, h - 28); txt(c, '\u00a3', w / 2, h / 2 + 6, 140, '#0f5a3c'); }), cashM = mat(0xffffff, 0.8, 0, { map: smallT, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: smallT, emissiveIntensity: 0.12 });
const cashSide = mat(0x9fe0c0, 0.9), bandM = mat(0xfff6e4, 0.8);
function bundle(g, x, y, z, ry = 0) { const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = ry; g.add(b); add(new THREE.BoxGeometry(0.2, 0.05, 0.1), [cashSide, cashSide, cashM, cashSide, cashSide, cashSide], 0, 0.025, 0, b); add(new THREE.BoxGeometry(0.045, 0.052, 0.102), bandM, 0, 0.0255, 0, b); }
{ const g = dyn('cash'); let i = 0; for (const [n, d, y] of [[5, 4, 0], [4, 3, 1], [3, 2, 2], [2, 2, 3], [1, 1, 4]]) for (let a = 0; a < n; a++) for (let b = 0; b < d; b++) bundle(g, (a - (n - 1) / 2) * 0.212, y * 0.052, (b - (d - 1) / 2) * 0.11, (hash(i++) - 0.5) * 0.16); }

// ---------- doughnuts ----------
const cvTex = (w, h) => { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; let k = null; return { t, c, w, h, draw(key, fn) { if (key === k) return; k = key; c.clearRect(0, 0, w, h); fn(c, w, h); t.needsUpdate = true; } }; };
const doughM = mat(0xd8963c, 0.75), iceM = new THREE.MeshPhysicalMaterial({ color: 0xff6fa8, roughness: 0.28, clearcoat: 0.6 }), crumbM = mat(0xffe0a0, 0.95), SPR = [0xffffff, 0xffd21f, 0x5ad0e8, 0x8a5ae0];
// faces +z. a0/arc: only a piece of it
function donut(g, R, r, arc = Math.PI * 2, n = 60, seed = 0) {
  add(new THREE.TorusGeometry(R, r, 22, Math.max(6, Math.round(72 * arc / 6.283)), arc), doughM, 0, 0, 0, g); add(new THREE.TorusGeometry(R, r * 0.93, 22, Math.max(6, Math.round(72 * arc / 6.283)), arc), iceM, 0, 0, r * 0.2, g);
  const by = [[], [], [], []], m = Math.round(n * arc / 6.283); for (let i = 0; i < m; i++) { const a = arc * (i + 0.5) / m, b = (hash(i * 3 + seed) - 0.5) * 1.9, k = r * 0.95, q = new THREE.CapsuleGeometry(r * 0.055, r * 0.2, 3, 6); q.rotateZ(hash(i * 7 + seed) * 6); q.translate(0, 0, 0); const rr0 = R + Math.sin(b) * k; q.translate(Math.cos(a) * rr0, Math.sin(a) * rr0, r * 0.2 + Math.cos(b) * k); by[i % 4].push(q); }
  by.forEach((l, i) => l.length && add(mergeGeometries(l), mat(SPR[i], 0.5), 0, 0, 0, g));
  if (arc < 6.2) for (const a of [0, arc]) { const c = add(new THREE.CircleGeometry(r * 0.985, 24), mat(0xffe0a0, 0.95, 0, { side: THREE.DoubleSide }), Math.cos(a) * R, Math.sin(a) * R, 0, g); c.rotation.set(Math.PI / 2, a, 0, 'ZXY'); c.rotation.order = 'ZXY'; c.rotation.set(Math.PI / 2, 0, a); }
}
// the giant doughnut: eight slices on a stand, each can slide out
const WEDGE = []; { const g = dyn('pie'); for (let i = 0; i < 8; i++) { const w = new THREE.Group(); w.rotation.z = i * Math.PI / 4; g.add(w); donut(w, 0.46, 0.225, Math.PI / 4 - 0.02, 90, i * 40); WEDGE.push(w); } add(new THREE.CylinderGeometry(0.42, 0.5, 0.12, 40), mat(0xfff4e4, 0.4), 0, -0.76, 0, g); add(new THREE.CylinderGeometry(0.12, 0.2, 0.3, 24), mat(0xffd27a, 0.4), 0, -0.68, -0.08, g); }
const pie = (t, x, y, z, s, out = []) => { show('pie', x, y, z, s, 0.1 * Math.sin(t * 1.4)); WEDGE.forEach((w, i) => { const k = out[i] || 0, a = i * Math.PI / 4 + Math.PI / 8; w.visible = k < 0.99; w.position.set(Math.cos(a) * 0.9 * k, Math.sin(a) * 0.9 * k, 0.35 * k); }); };
{ for (let i = 0; i < 4; i++) { const g = dyn('sl' + i), w = new THREE.Group(); g.add(w); donut(w, 0.46, 0.225, Math.PI / 4 - 0.02, 90, i * 40); w.position.set(-0.46 * Math.cos(Math.PI / 8), -0.46 * Math.sin(Math.PI / 8), 0); w.rotation.z = 0; } }
{ donut(dyn('mini'), 0.05, 0.026, Math.PI * 2, 14); }

// ---------- signs, speech, paper ----------
function bubble(name, lines, col = '#fff', ink = '#1a1614', tail = -1) { const g = dyn(name), T = canvasTex(920, 460, (c, w, h) => { const box = () => { c.beginPath(); c.roundRect(14, 14, w - 28, h - 110, 90); }; box(); c.fillStyle = col; c.strokeStyle = '#17110f'; c.lineWidth = 16; c.lineJoin = 'round'; c.fill(); c.stroke(); c.beginPath(); c.moveTo(w / 2 + tail * 130 - 44, h - 104); c.lineTo(w / 2 + tail * 190, h - 14); c.lineTo(w / 2 + tail * 130 + 44, h - 104); c.fill(); c.stroke(); box(); c.fill(); lines.forEach(([s, y, z]) => txt(c, s, w / 2, y, z, ink)); }); add(new THREE.PlaneGeometry(0.92, 0.46), new THREE.MeshBasicMaterial({ map: T, alphaTest: 0.4, color: new THREE.Color(0.78, 0.78, 0.78) }), 0, 0, 0, g, false); }
bubble('bRisk', [['TOO RISKY!', 190, 142]], '#ffd21f', '#1a1614', -1); bubble('bTime', [['WASTE OF', 128, 122], ['TIME.', 254, 128]], '#fff', '#d8202a', 1); bubble('bIn', [['COUNT ME IN!', 190, 120]], '#fff', '#1a1614', -1); bubble('bPart', [['PARTNERS?', 190, 142]], '#ffd21f', '#1a1614', 1); bubble('bLoan', [['A LITTLE', 128, 128], ['LOAN?', 254, 138]], '#fff', '#1a1614', -1); bubble('bBills', [['HELP!', 190, 200]], '#ffd21f', '#1a1614', 1);
const planDraw = (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(80,140,200,0.35)'; c.lineWidth = 3; for (let i = 1; i < 14; i++) { c.beginPath(); c.moveTo(0, i * h / 14); c.lineTo(w, i * h / 14); c.moveTo(i * w / 12, 0); c.lineTo(i * w / 12, h); c.stroke(); } txt(c, 'MY DOUGHNUT STALL', w / 2, h * 0.1, w * 0.078, '#c8307a'); c.lineJoin = 'round'; c.strokeStyle = '#22304a'; c.lineWidth = 11; const X = (v) => w * v, Y = (v) => h * v; c.fillStyle = '#ffd9e8'; c.beginPath(); c.moveTo(X(0.12), Y(0.4)); c.lineTo(X(0.18), Y(0.27)); c.lineTo(X(0.5), Y(0.27)); c.lineTo(X(0.56), Y(0.4)); c.closePath(); c.fill(); c.stroke(); for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(X(0.12 + 0.088 * i), Y(0.4)); c.lineTo(X(0.18 + 0.064 * i), Y(0.27)); c.stroke(); } c.strokeRect(X(0.16), Y(0.58), X(0.36), Y(0.2)); c.beginPath(); c.moveTo(X(0.17), Y(0.4)); c.lineTo(X(0.17), Y(0.58)); c.moveTo(X(0.51), Y(0.4)); c.lineTo(X(0.51), Y(0.58)); c.stroke(); c.strokeStyle = '#ff6fa8'; c.lineWidth = 26; c.beginPath(); c.arc(X(0.34), Y(0.49), w * 0.045, 0, 7); c.stroke(); ['WOOD', 'PAINT', 'FLOUR', 'SUGAR'].forEach((s, i) => { txt(c, '\u2022 ' + s, X(0.6), Y(0.3 + i * 0.105), w * 0.066, '#22304a', 800, 'left'); }); c.strokeStyle = '#22304a'; c.lineWidth = 8; c.beginPath(); c.moveTo(X(0.6), Y(0.7)); c.lineTo(X(0.94), Y(0.7)); c.stroke(); rr(c, X(0.6), Y(0.75), X(0.34), Y(0.16), 24, '#1f9a5c'); txt(c, '\u00a3100', X(0.77), Y(0.835), w * 0.115, '#fff'); };
{ const g = dyn('plan'), T = canvasTex(1000, 760, planDraw); add(new THREE.PlaneGeometry(0.72, 0.547), mat(0xffffff, 0.85, 0, { map: T, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: T, emissiveIntensity: 0.08 }), 0, 0, 0, g); }
{ const g = dyn('easel'), T = canvasTex(1000, 760, planDraw), L = []; for (const s of [-1, 1]) L.push([cy(0.018, 0.018, 1.45, 0, 0, 0, 10).rotateZ(s * 0.13).translate(s * 0.22, 0.7, -0.03), 0x9a6a3e]); L.push([bx(0.8, 0.04, 0.07, 0, 0.72, 0.01), 0x9a6a3e]); M(g, L, 0.6); add(rbox(0.86, 0.67, 0.03, 0.01), mat(0x9a6a3e, 0.6), 0, 1.08, -0.01, g); add(new THREE.PlaneGeometry(0.8, 0.608), mat(0xffffff, 0.85, 0, { map: T, emissive: 0xffffff, emissiveMap: T, emissiveIntensity: 0.08 }), 0, 1.08, 0.008, g); }
// the savings jar
const glassJ = new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false });
{ const g = dyn('jar'); add(new THREE.CylinderGeometry(0.15, 0.15, 0.34, 36), glassJ, 0, 0.17, 0, g, false); add(new THREE.CylinderGeometry(0.152, 0.152, 0.014, 36), mat(0xbfe0ee, 0.2), 0, 0.007, 0, g); add(new THREE.TorusGeometry(0.135, 0.016, 12, 40), mat(0xd8a84a, 0.3, 0.5), 0, 0.345, 0, g).rotation.x = Math.PI / 2; sign(g, 0.25, 0.15, 500, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 26, '#fff8ea'); c.lineWidth = 12; c.strokeStyle = '#c8307a'; c.beginPath(); c.roundRect(12, 12, w - 24, h - 24, 22); c.stroke(); txt(c, 'DOUGH', w / 2, 98, 108, '#c8307a'); txt(c, 'FUND', w / 2, 204, 108, '#c8307a'); }, 0, 0.16, 0.156); const b = add(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 20), mat(0x3f8fd0, 0.5), 0.03, 0.022, 0.03, g); b.rotation.z = 0.12; }
{ const g = dyn('coin'); add(new THREE.CylinderGeometry(0.045, 0.045, 0.011, 28), mat(0xffc83a, 0.25, 0.6, { emissive: 0xa86a00, emissiveIntensity: 0.4 }), 0, 0, 0, g); }
// clock
const hands = []; { const g = dyn('clock'); add(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 56), mat(0xc8307a, 0.4), 0, 0, -0.05, g).rotation.x = Math.PI / 2; sign(g, 0.9, 0.9, 700, (c, w) => { c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(w / 2, w / 2, w / 2 - 6, 0, 7); c.fill(); for (let i = 1; i <= 12; i++) { const a = i * 0.5236; txt(c, String(i), w / 2 + Math.sin(a) * w * 0.38, w / 2 - Math.cos(a) * w * 0.38 + 4, 76, '#22304a'); } }, 0, 0, 0); for (const [l, w, k] of [[0.24, 0.04, 0x22304a], [0.34, 0.028, 0xd8202a]]) { const h = new THREE.Group(); h.position.z = 0.014 + 0.01 * hands.length; g.add(h); add(rbox(w, l, 0.012, 0.005), mat(k, 0.5), 0, l / 2 - 0.03, 0, h); hands.push(h); } }
const clock = (t, x, y, z, s, sp) => { show('clock', x, y, z, s, 0, 0.03 * Math.sin(t * 22)); hands[1].rotation.z = -t * sp; hands[0].rotation.z = -t * sp / 12 - 1; };
// till
const tillT = cvTex(420, 150); let drawer;
{ const g = dyn('till'); add(rbox(0.52, 0.12, 0.42, 0.02), mat(0x3f4a5c, 0.4), 0, 0.06, 0, g); add(rbox(0.46, 0.2, 0.24, 0.03), mat(0xe0508a, 0.35), 0, 0.2, -0.08, g); add(rbox(0.34, 0.14, 0.05, 0.015), mat(0x2c3340, 0.4), 0, 0.38, -0.12, g); add(new THREE.PlaneGeometry(0.29, 0.1), new THREE.MeshBasicMaterial({ map: tillT.t }), 0, 0.38, -0.094, g, false); for (let r = 0; r < 3; r++) for (let k = 0; k < 5; k++) add(rbox(0.05, 0.025, 0.035, 0.006), mat(k === 4 ? 0xffd21f : 0xfff4e4, 0.5), -0.14 + k * 0.07, 0.24 - r * 0.045, 0.045 + r * 0.012, g).rotation.x = 0.4; drawer = new THREE.Group(); g.add(drawer); const L = [[bx(0.48, 0.012, 0.36, 0, 0.02, 0), 0x23262e], [bx(0.48, 0.09, 0.014, 0, 0.055, 0.19), 0x566278], [bx(0.012, 0.07, 0.36, -0.235, 0.05, 0), 0x566278], [bx(0.012, 0.07, 0.36, 0.235, 0.05, 0), 0x566278]]; for (const x of [-0.12, 0, 0.12]) L.push([bx(0.008, 0.055, 0.36, x, 0.045, 0), 0x8a94a6]); M(drawer, L, 0.5); add(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 24), mat(0xffc83a, 0.25, 0.6, { emissive: 0xa86a00, emissiveIntensity: 0.4 }), 0.06, 0.034, 0.06, drawer); }
const tillShow = (s, col = '#9af0b0') => tillT.draw(s + col, (c, w, h) => { c.fillStyle = '#10261a'; c.fillRect(0, 0, w, h); txt(c, s, w - 22, h / 2 + 6, 104, col, 900, 'right'); });
// phone with the family chat
const MSG = [['AUNT SUE', 'HELLO SWEETIE!!'], ['GRANDAD', 'PROUD OF YOU!'], ['UNCLE BOB', 'LONG TIME NO SEE'], ['SIS', 'heyyy partner ;)']], MC = ['#ff8a3c', '#8a6ac0', '#3f9a6a', '#e0407f'], phT = cvTex(560, 1080);
{ const g = dyn('phone'); add(rbox(0.6, 1.14, 0.05, 0.05), mat(0x1c1d26, 0.3), 0, 0, 0, g); add(new THREE.PlaneGeometry(0.55, 1.06), new THREE.MeshBasicMaterial({ map: phT.t, color: new THREE.Color(0.8, 0.8, 0.8), alphaTest: 0.4 }), 0, 0, 0.027, g, false); }
const phone = (ks) => phT.draw(ks.map((k) => k.toFixed(2)).join(), (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#3a2a6a'); q.addColorStop(1, '#c8407a'); rr(c, 0, 0, w, h, 60, q); txt(c, 'FAMILY', w / 2, 90, 76, '#fff'); ks.forEach((k, i) => { if (k <= 0) return; c.save(); c.translate(w / 2, 250 + i * 215); c.scale(k, k); rr(c, -255, -92, 510, 184, 44, '#fff'); c.fillStyle = MC[i]; c.beginPath(); c.arc(-190, 0, 46, 0, 7); c.fill(); txt(c, MSG[i][0][0], -190, 4, 56, '#fff'); txt(c, MSG[i][0], -128, -36, 42, MC[i], 900, 'left'); let z = 40; c.font = `800 ${z}px Montserrat`; z *= Math.min(1, 370 / c.measureText(MSG[i][1]).width); txt(c, MSG[i][1], -128, 28, z, '#22242c', 800, 'left'); c.restore(); }); });
// day one: the photo, and the faces that were never there
const cut = (id, p, y0 = 0, hh = 380) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); return cv; };
{ const g = dyn('photo'); add(rbox(1.24, 1.0, 0.05, 0.02), mat(0xd8a84a, 0.35, 0.3), 0, 0, -0.03, g); const T = canvasTex(1120, 880, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#8cc8ea'); q.addColorStop(1, '#fbe6c8'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = '#c8b49c'; c.fillRect(0, h * 0.72, w, h); c.fillStyle = '#b87a48'; c.fillRect(w * 0.3, h * 0.12, 20, h * 0.6); c.fillRect(w * 0.7 - 20, h * 0.12, 20, h * 0.6); c.drawImage(cut('himApron', { expr: 'grin', arms: 'up' }), 0, 0, 512, 900, w / 2 - 196, h * 0.17, 392, 690); for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#fff' : '#ff7fb0'; c.fillRect(w * 0.26 + i * w * 0.06, h * 0.06, w * 0.06, h * 0.13); } c.fillStyle = '#c88a54'; c.fillRect(w * 0.27, h * 0.6, w * 0.46, h * 0.2); txt(c, 'DOUGH', w / 2, h * 0.7, 120, '#fff'); c.fillStyle = '#fffaf0'; c.fillRect(0, h * 0.84, w, h * 0.16); txt(c, 'DAY ONE', w / 2, h * 0.925, 96, '#c8307a'); }); add(new THREE.PlaneGeometry(1.14, 0.9), mat(0xffffff, 0.7, 0, { map: T, emissive: 0xffffff, emissiveMap: T, emissiveIntensity: 0.06 }), 0, 0, 0.001, g, false); }
['her', 'unc', 'aun'].forEach((id, i) => { const g = dyn('st' + i), hh = id === 'her' ? 420 : 390, y0 = id === 'her' ? 70 : 30, T = canvasTex(512, 480, (c) => { const src = cut(id, { expr: ['grin', 'laugh', 'grin'][i], arms: 'down' }); const o = Object.assign(document.createElement('canvas'), { width: 512, height: 480 }), k = o.getContext('2d'); k.drawImage(src, 76, y0, 360, hh - 40, 70, 40, 372, 390); for (let a = 0; a < 16; a++) c.drawImage(o, Math.cos(a * 0.393) * 13, Math.sin(a * 0.393) * 13); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 480); c.globalCompositeOperation = 'source-over'; c.drawImage(o, 0, 0); c.save(); c.translate(256, 40); c.rotate(-0.1 + i * 0.12); c.fillStyle = 'rgba(255,226,120,0.96)'; c.fillRect(-80, -24, 160, 52); c.restore(); }); add(new THREE.PlaneGeometry(0.42, 0.394), mat(0xffffff, 0.8, 0, { map: T, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: T, emissiveIntensity: 0.1 }), 0, 0, 0, g); });
// the grudge: a very heavy thing to carry
{ const g = dyn('grudge'), m = mat(0x343a48, 0.35, 0.4); add(new THREE.SphereGeometry(0.27, 36, 26), m, 0, 0.25, 0, g).scale.y = 0.93; add(new THREE.TorusGeometry(0.135, 0.042, 14, 32), m, 0, 0.54, 0, g); sign(g, 0.46, 0.16, 640, (c, w, h) => txt(c, 'GRUDGE', w / 2, h / 2 + 6, 140, '#ff4a3a'), 0, 0.25, 0.278); }

// ---------- 1. the family dining room: Sunday lunch ----------
const homeG = indoor('home', { wall: panel('#4f8a8e', '#f0e2c8', '#fff4e0'), floor: planks([158, 108, 72], '#4a2f1c'), hemi: [0xfff0dc, 0x8a6248, 0.64], sun: [0xffe0b8, 0.42, [-3, 4, 5]], key: 0xffe2ba, kI: 1.0, env: 0.16 });
{ const g = homeG, w = 0xfff4e0, L = [], TZ = -2.15; for (const [x, z] of [[-0.95, -0.3], [0.95, -0.3], [-0.95, 0.3], [0.95, 0.3]]) L.push([bx(0.08, 0.7, 0.08, x, 0.35, TZ + z), 0x7a4a2a]);
  for (const x of [-2.6]) { L.push([bx(1.1, 0.85, 0.45, x, 0.43, -3.1), 0x8a5530], [bx(1.16, 0.05, 0.5, x, 0.87, -3.09), 0x6b4022], [bx(1.1, 1.1, 0.24, x, 1.5, -3.25), 0x8a5530]); for (const y of [1.18, 1.55]) L.push([bx(1.0, 0.03, 0.3, x, y, -3.2), 0x6b4022]); for (const s of [-1, 1]) L.push([bx(0.48, 0.7, 0.02, x + s * 0.26, 0.44, -2.865), 0x9c6438], [bx(0.03, 0.09, 0.03, x + s * 0.06, 0.5, -2.85), 0xd8a84a]); for (let i = 0; i < 6; i++) L.push([new THREE.CylinderGeometry(0.11, 0.11, 0.015, 22).rotateX(1.4).translate(x - 0.36 + (i % 3) * 0.34, 1.32 + 0.37 * Math.floor(i / 3), -3.12), i % 2 ? 0x5a8ac0 : 0xfff8ee]); } M(g, L, 0.55);
  add(rbox(2.1, 0.05, 0.86, 0.02), mat(0x9a6238, 0.42), 0, 0.715, TZ, g); add(new THREE.BoxGeometry(2.0, 0.012, 0.5), mat(0xfff8ec, 0.9), 0, 0.746, TZ, g); add(new THREE.PlaneGeometry(2.0, 0.5), mat(0xfff8ec, 0.92, 0, { side: THREE.DoubleSide }), 0, 0.5, TZ + 0.435, g); for (let i = 0; i < 9; i++) add(new THREE.BoxGeometry(0.11, 0.5, 0.004), mat(0xc84a4a, 0.9), -0.9 + i * 0.225, 0.5, TZ + 0.438, g);
  const y = 0.755; for (const x of [-0.78, 0.78]) { plate(g, x, y, TZ + 0.2, 0.13); add(new THREE.SphereGeometry(0.035, 12, 10), mat(0xf0c060, 0.6), x - 0.03, y + 0.035, TZ + 0.2, g); add(new THREE.SphereGeometry(0.035, 12, 10), mat(0xf0c060, 0.6), x + 0.04, y + 0.035, TZ + 0.17, g); add(rbox(0.09, 0.03, 0.06, 0.012), mat(0x8a4a2a, 0.6), x, y + 0.03, TZ + 0.25, g); } add(new THREE.SphereGeometry(0.11, 22, 16), mat(0xf4efe6, 0.3), -0.36, y + 0.085, TZ, g).scale.y = 0.85; add(new THREE.CylinderGeometry(0.012, 0.024, 0.12, 10), mat(0xf4efe6, 0.3), -0.23, y + 0.11, TZ, g).rotation.z = -0.8; add(new THREE.SphereGeometry(0.022, 10, 8), mat(0xc84a4a, 0.4), -0.36, y + 0.19, TZ, g); posy(g, 0.42, y + 0.1, TZ - 0.04, 1.1, 4, [0xffd27a, 0xfff4ee, 0xe8705a]); add(new THREE.CylinderGeometry(0.05, 0.04, 0.12, 16), mat(0x5a8ac0, 0.4), 0.42, y + 0.05, TZ - 0.04, g);
  // window and the lamp
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ fog: false, color: new THREE.Color(0.85, 0.85, 0.85), map: canvasTex(400, 400, (c, W0, H0) => { const s = c.createLinearGradient(0, 0, 0, H0); s.addColorStop(0, '#7cc4ec'); s.addColorStop(1, '#fdf0d8'); c.fillStyle = s; c.fillRect(0, 0, W0, H0); c.fillStyle = '#c87a5a'; for (let i = 0; i < 4; i++) { c.fillRect(i * 105 - 10, 230 + 14 * (i % 2), 92, 200); c.beginPath(); c.moveTo(i * 105 - 18, 236 + 14 * (i % 2)); c.lineTo(i * 105 + 36, 180); c.lineTo(i * 105 + 90, 236 + 14 * (i % 2)); c.fill(); } c.fillStyle = '#6fab60'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(i * 80, H0 - 6, 60, 0, 7); c.fill(); } }) })); win.position.set(1.95, 1.75, -3.385); g.add(win);
  M(g, [[bx(1.26, 0.08, 0.1, 1.95, 2.33, -3.34), w], [bx(1.32, 0.1, 0.18, 1.95, 1.17, -3.32), w], [bx(0.08, 1.16, 0.1, 1.38, 1.75, -3.34), w], [bx(0.08, 1.16, 0.1, 2.52, 1.75, -3.34), w], [bx(0.04, 1.1, 0.06, 1.95, 1.75, -3.35), w], [bx(1.1, 0.04, 0.06, 1.95, 1.75, -3.35), w]]);
  sign(g, 0.95, 0.56, 700, (c, W0, H0) => { rr(c, 6, 6, W0 - 12, H0 - 12, 30, '#fff6e4'); c.lineWidth = 18; c.strokeStyle = '#6b4022'; c.beginPath(); c.roundRect(14, 14, W0 - 28, H0 - 28, 26); c.stroke(); txt(c, 'FAMILY', W0 / 2, 142, 146, '#c84a4a'); txt(c, 'COMES FIRST', W0 / 2, 288, 82, '#2f6a6e'); }, -0.35, 2.12, -3.37);
  for (const x of [0.1]) { add(new THREE.CylinderGeometry(0.006, 0.006, 0.45, 6), mat(0x222222, 0.6), x, 2.7, TZ, g, false); add(new THREE.ConeGeometry(0.3, 0.2, 32, 1, true), mat(0xe8a03a, 0.4, 0.1, { side: THREE.DoubleSide, emissive: 0xa86a1a, emissiveIntensity: 0.6 }), x, 2.42, TZ, g, false); add(new THREE.SphereGeometry(0.06, 14, 10), bulbM, x, 2.33, TZ, g, false); } }

// ---------- 2. his garage ----------
const garG = indoor('gar', { rep: 2, wall: (c, w, h) => { c.fillStyle = '#7a4a3c'; c.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let k = -1; k < 9; k++) { const q = hash(r * 17 + k * 3 + (k === -1 || k === 8 ? 5 : 0)); c.fillStyle = `rgb(${160 + 34 * q},${92 + 24 * q},${70 + 18 * q})`; c.fillRect(k * 128 + (r % 2) * 64 + 3, r * 48 + 3, 122, 42); } }, floor: (c, w, h) => { c.fillStyle = '#8a8a90'; c.fillRect(0, 0, w, h); grain(c, w, h, 5000, '30,30,40', 0.18, 5); }, hemi: [0xffe8d0, 0x5a4a50, 0.55], sun: [0xffd0a0, 0.35, [3, 4, 4]], key: 0xffdcaa, kI: 1.12, ceil: 0xc8a898, env: 0.14 });
{ const g = garG, L = []; for (const [x, w0] of [[-2.35, 1.5], [2.35, 1.5]]) { for (let r = 0; r < 4; r++) L.push([bx(w0, 0.04, 0.4, x, 0.3 + r * 0.6, -3.15), 0x9a6a3e]); for (const s of [-1, 1]) L.push([bx(0.05, 2.3, 0.4, x + s * w0 / 2, 1.15, -3.15), 0x7a5230]); let k = 0; for (let r = 0; r < 4; r++) for (let a = -0.6; a < 0.65; a += 0.21) { const q = hash(k++ + x), hh = 0.16 + 0.2 * q, cc = [0xd8382e, 0xffc02e, 0x3f8fd0, 0x5ab84a, 0xf4ead6, 0xff8fb0][Math.floor(q * 6)]; L.push(q > 0.45 ? [bx(0.17, hh, 0.22, x + a, 0.32 + r * 0.6 + hh / 2, -3.12), cc] : [cy(0.08, 0.08, hh, x + a, 0.32 + r * 0.6 + hh / 2, -3.12), cc]); } } M(g, L, 0.6);
  add(rbox(1.7, 1.0, 0.04, 0.01), mat(0xc89a68, 0.8), 0, 1.75, -3.36, g); const T = []; for (let i = 0; i < 6; i++) { const x = -0.68 + i * 0.27; T.push([bx(0.035, 0.5, 0.03, x, 1.68, -3.3), [0xd8382e, 0xffc02e, 0x3f8fd0][i % 3]]); T.push([i % 2 ? bx(0.16, 0.08, 0.04, x, 1.96, -3.3) : cy(0.06, 0.06, 0.04, x, 1.96, -3.3).toNonIndexed(), 0xaab4c0]); } M(g, T, 0.4, 0.2);
  for (const [x, z, s] of [[-1.75, -2.35, 1], [-1.4, -2.65, 0.9], [1.7, -2.4, 1.05]]) { const b = add(rbox(0.42 * s, 0.6 * s, 0.3 * s, 0.09), mat(0xfff0dc, 0.95), x, 0.3 * s, z, g); b.rotation.y = 0.3 * x; const f = sign(b, 0.32 * s, 0.17 * s, 320, (c, w, h) => txt(c, 'FLOUR', w / 2, h / 2, 88, '#c8307a'), 0, 0.02, 0.151 * s); void f; }
  add(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 6), mat(0x222222, 0.6), -1.1, 2.68, -1.7, g, false); add(new THREE.SphereGeometry(0.075, 16, 12), bulbM, -1.1, 2.4, -1.7, g, false); }

// ---------- 3. the street, by day and on a bad night ----------
function street(name, o, night) { const g = outdoor(name, o); [[-4.6, 0xb86a4e, 3.4], [-3.1, 0xe8d0a8, 3.0], [-1.55, 0xc87a5a, 3.5], [0, 0x9ab8c0, 3.1], [1.55, 0xd8948a, 3.6], [3.1, 0xb8744e, 3.1], [4.6, 0xe0c498, 3.5]].forEach(([x, c, h], i) => { const L = [[bx(1.5, h, 1.0, x, h / 2, -6.2), c], [bx(1.58, 0.12, 1.1, x, h, -6.2), 0xfff6e8]]; L.push([new THREE.CylinderGeometry(0.02, 0.95, 0.75, 4).rotateY(Math.PI / 4).scale(1.1, 1, 0.8).translate(x, h + 0.42, -6.2), 0x6a4a4a], [bx(0.24, 0.6, 0.24, x + 0.45, h + 0.55, -6.2), 0xa8583e]); for (let r = 0; r < 2; r++) for (const s of [-1, 1]) L.push([bx(0.44, 0.6, 0.04, x + s * 0.36, 1.62 + r * 0.92, -5.69), 0xfff6e8]); L.push([bx(0.42, 0.95, 0.05, x - 0.38, 0.48, -5.69), [0xc8402e, 0x2f7a6a, 0x3f5fa8, 0xd8a030][i % 4]], [bx(0.56, 0.62, 0.05, x + 0.34, 0.72, -5.69), 0xfff6e8]); M(g, L, 0.8); const W0 = []; for (let r = 0; r < 2; r++) for (const s of [-1, 1]) if (!night || hash(i * 7 + r * 3 + s) > 0.45) W0.push(bx(0.34, 0.5, 0.05, x + s * 0.36, 1.62 + r * 0.92, -5.685)); W0.push(bx(0.46, 0.52, 0.06, x + 0.34, 0.72, -5.685)); add(mergeGeometries(W0), night ? glow(1.5, 0.95, 0.4) : mat(0x5a7f98, 0.2), 0, 0, 0, g, false); });
  for (const x of [-2.6, 2.6]) { add(new THREE.CylinderGeometry(0.035, 0.06, 2.5, 12), mat(0x2a3432, 0.4), x, 1.25, -4.4, g); add(rbox(0.2, 0.28, 0.2, 0.03), night ? glow(2.6, 1.9, 0.9) : glow(1.0, 0.95, 0.8), x, 2.62, -4.4, g, false); add(new THREE.ConeGeometry(0.17, 0.14, 4), mat(0x2a3432, 0.4), x, 2.83, -4.4, g); }
  if (!night) { tree(g, -3.7, -4.6, 1.0); tree(g, 3.75, -4.6, 1.05); const l = []; for (let i = 0; i < 26; i++) l.push([(hash(i) - 0.5) * 11, 3.9 + 0.35 * hash(i), 0, 0]); for (const z of [-4.3]) { const f = []; for (let i = 0; i < 30; i++) { const x = -4.4 + i * 0.3, y = 3.15 - 0.35 * Math.cos((x / 4.4) * 1.2) + 0.25; const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([x - 0.1, y, z, x + 0.1, y, z, x, y - 0.22, z], 3)); tri.computeVertexNormals(); f.push([tri, i % 3]); } for (let k = 0; k < 3; k++) add(mergeGeometries(f.filter((q) => q[1] === k).map((q) => q[0])), mat([0xff7fb0, 0xffd21f, 0x5ad0e8][k], 0.8, 0, { side: THREE.DoubleSide }), 0, 0, 0, g); } } return g; }
street('st', { sky: ['#4a94d0', '#8cc8ea', '#f8e4c8'], cloud: 'rgba(255,255,255,0.75)', hills: ['#7a9aa8'], woods: ['#5f9a55', '#6fab60', '#4f8a4a'], ground: ['#a89c94', '#b4a89e', '#988c84'], sand: true, bg: 0x9ad0ea, hemi: [0xeaf2ff, 0xa89880, 0.62], sun: [0xffe2b0, 0.42, [3, 5, 4]], kI: 0.8, pano: 0.75 }, false);
street('stN', { sky: ['#0e1430', '#28325c', '#4a4a70'], stars: false, hills: ['#1c2440'], woods: ['#1a2c34', '#20343a'], ground: ['#3c4458', '#4a546a', '#343c50'], sand: true, bg: 0x1a2040, fog: [7, 20], hemi: [0x8a9cd8, 0x2a2a40, 0.5], sun: [0x8098e0, 0.3, [-3, 5, 3]], key: 0xffd0a0, kI: 0.85, pano: 0.6, env: 0.12 }, true);
const rainM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.006, 0.24, 0.006), new THREE.MeshBasicMaterial({ color: 0xa8c4f0, transparent: true, opacity: 0.42, depthWrite: false }), 420); rainM.frustumCulled = false; dyn('rain').add(rainM); const rainO = new THREE.Object3D();
const rain = (t) => { show('rain', 0, 0, 0); for (let i = 0; i < 420; i++) { const v = 6.5 + 2 * hash(i), u = (t * v / 4.6 + hash(i * 3)) % 1; rainO.position.set((hash(i * 7) - 0.5) * 7 + 0.5 * u, 4.6 * (1 - u), -4.6 + 4.3 * hash(i * 11)); rainO.rotation.z = 0.11; rainO.updateMatrix(); rainM.setMatrixAt(i, rainO.matrix); } rainM.instanceMatrix.needsUpdate = true; };
const spl = new THREE.InstancedMesh(new THREE.RingGeometry(0.03, 0.042, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xb8d0f8, transparent: true, opacity: 0.4, depthWrite: false }), 60); spl.frustumCulled = false; DYN.rain.add(spl);
const splash = (t) => { for (let i = 0; i < 60; i++) { const q = t * 2.4 + hash(i), n = Math.floor(q), u = q - n, k = i * 13 + n * 7; rainO.position.set((hash(k) - 0.5) * 5, 0.02, -3.4 + 4 * hash(k * 3)); rainO.rotation.z = 0; rainO.scale.setScalar(0.3 + 2.4 * u * (1 - 0.3 * u)); if (u > 0.85) rainO.scale.setScalar(0.001); rainO.updateMatrix(); spl.setMatrixAt(i, rainO.matrix); } rainO.scale.setScalar(1); spl.instanceMatrix.needsUpdate = true; };

// ---------- the business, three sizes ----------
const DOUGH = (g, w, h, x, y, z, col = '#ff6fa8') => sign(g, w, h, 900, (c, W0, H0) => { rr(c, 8, 8, W0 - 16, H0 - 16, 60, col); c.lineWidth = 18; c.strokeStyle = '#fff4e4'; c.beginPath(); c.roundRect(24, 24, W0 - 48, H0 - 48, 48); c.stroke(); txt(c, 'DOUGH', W0 / 2, H0 / 2 + 8, Math.min(H0 * 0.62, 230), '#fff'); }, x, y, z);
// a stall in five parts, so it can be built in front of us: posts, counter, awning, sign, doughnuts
const SP = []; { const g = dyn('stall'); for (let i = 0; i < 5; i++) { const q = new THREE.Group(); g.add(q); SP.push(q); } const wd = 0xb87a48, L0 = [], L1 = []; for (const x of [-0.82, 0.82]) for (const z of [-0.4, 0.4]) L0.push([bx(0.07, 1.98, 0.07, x, 0.99, z), wd]); M(SP[0], L0, 0.7); for (let i = 0; i < 8; i++) L1.push([bx(0.205, 0.68, 0.05, -0.735 + i * 0.21, 0.35, 0.42), i % 2 ? 0xc88a54 : 0xb87a48]); L1.push([bx(1.86, 0.05, 0.42, 0, 0.71, 0.34), 0xe0a86a]); M(SP[1], L1, 0.65); DOUGH(SP[1], 0.8, 0.3, 0, 0.38, 0.452, '#e0407f');
  for (let i = 0; i < 9; i++) { const a = add(new THREE.BoxGeometry(0.222, 0.03, 1.05), mat(i % 2 ? 0xfff6ee : 0xff6fa8, 0.8), -0.888 + i * 0.222, 2.0, 0.1, SP[2]); a.rotation.x = 0.22; const f = add(new THREE.CylinderGeometry(0.111, 0.111, 0.03, 18, 1, false, 0, Math.PI), mat(i % 2 ? 0xfff6ee : 0xff6fa8, 0.8), -0.888 + i * 0.222, 1.88, 0.61, SP[2]); f.rotation.set(Math.PI / 2, 0, 0); f.rotation.order = 'YXZ'; f.rotation.set(Math.PI / 2, Math.PI / 2 * 0, Math.PI / 2 * 3); }
  const sg = new THREE.Group(); sg.position.set(-0.55, 2.42, 0.3); SP[3].add(sg); add(rbox(1.16, 0.36, 0.04, 0.02), mat(0x9a6238, 0.6), 0.55, -0.02, -0.025, sg); DOUGH(sg, 1.1, 0.32, 0.55, -0.02, 0.0); SP[3].sg = sg; for (const x of [-0.5, 0.5]) add(new THREE.CylinderGeometry(0.014, 0.014, 0.3, 8), mat(0x3a3a3e, 0.4), x, 2.2, 0.26, SP[3]);
  for (let i = 0; i < 6; i++) { const d = new THREE.Group(); d.position.set(-0.7 + (i % 3) * 0.17, 0.77 + 0.0 * i, 0.3 + 0.16 * Math.floor(i / 3)); d.rotation.x = -Math.PI / 2; SP[4].add(d); donut(d, 0.052, 0.028, Math.PI * 2, 12, i); } add(new THREE.BoxGeometry(0.56, 0.015, 0.36), mat(0xfff8ee, 0.5), -0.53, 0.742, 0.38, SP[4]); const B = new THREE.Group(); B.position.set(0, 2.86, 0.3); SP[4].add(B); donut(B, 0.2, 0.1, Math.PI * 2, 44, 9); SP[4].big = B; }
const stall = (t, x, z, k = 1, o = {}) => { show('stall', x, 0, z, 1); SP.forEach((q, i) => { const e = Array.isArray(k) ? k[i] : k; q.visible = e > 0.001; q.position.set(0, 0, 0); q.rotation.set(0, 0, 0); if (o.fly && e < 1) { const u = 1 - e; q.position.set([-1.6, 0, 1.5, -1.4, 0][i] * u, [0.4, -0.2, 1.6, 1.8, 1.8][i] * u, [0, 1.4, 0, 0, 0][i] * u); q.rotation.z = [1.0, 0, -1.2, 1.4, 0][i] * u; } }); SP[3].sg.rotation.z = o.hang ?? 0.012 * Math.sin(t * 2); SP[4].big.rotation.y = 0.5 * Math.sin(t * 1.5); SP[4].big.visible = !o.noBig; };
{ const g = dyn('shop'), L = [[bx(3.3, 3.0, 1.6, 0, 1.5, -0.8), 0xfff0e0], [bx(3.46, 0.14, 1.75, 0, 3.0, -0.8), 0xff6fa8], [bx(3.4, 0.24, 0.1, 0, 0.12, 0.02), 0xc8307a]]; for (const x of [-1.6, -0.45, 0.45, 1.6]) L.push([bx(0.1, 1.9, 0.08, x, 1.0, 0.03), 0xc8307a]); L.push([bx(3.3, 0.1, 0.1, 0, 1.93, 0.03), 0xc8307a]); for (const x of [-1.02, 1.02]) L.push([bx(1.0, 0.05, 0.3, x, 0.55, 0.12), 0xe0a86a]); M(g, L, 0.6);
  for (const x of [-1.02, 1.02]) add(new THREE.PlaneGeometry(1.05, 1.4), glow(1.15, 0.85, 0.5), x, 1.2, 0.012, g, false); add(new THREE.PlaneGeometry(0.8, 1.75), mat(0x7a2a50, 0.5), 0, 1.0, 0.014, g); add(new THREE.CircleGeometry(0.16, 28), glow(1.1, 0.9, 0.6), 0, 1.45, 0.02, g, false); add(new THREE.SphereGeometry(0.03, 12, 10), mat(0xffd27a, 0.3, 0.6), 0.3, 0.95, 0.04, g);
  for (const x of [-1.02, 1.02]) for (let i = 0; i < 4; i++) { const d = new THREE.Group(); d.position.set(x - 0.36 + i * 0.24, 0.72, 0.12); g.add(d); donut(d, 0.08, 0.04, Math.PI * 2, 14, i); }
  for (let i = 0; i < 15; i++) { const a = add(new THREE.BoxGeometry(0.227, 0.03, 0.62), mat(i % 2 ? 0xfff6ee : 0xff6fa8, 0.8), -1.59 + i * 0.227, 2.07, 0.28, g); a.rotation.x = 0.4; } DOUGH(g, 1.9, 0.52, 0, 2.58, 0.03, '#e0407f'); const B = new THREE.Group(); B.position.set(0, 3.62, -0.3); g.add(B); donut(B, 0.42, 0.2, Math.PI * 2, 80, 3); g.big = B; }
{ const g = dyn('hq'), L = [[bx(4.6, 5.2, 2.0, 0, 2.6, -1.0), 0xfff0e6], [bx(4.8, 0.18, 2.15, 0, 5.2, -1.0), 0xff6fa8], [bx(4.7, 0.24, 0.12, 0, 0.12, 0.02), 0xc8307a]]; for (let i = 0; i <= 5; i++) L.push([bx(0.12, 5.1, 0.1, -2.24 + i * 0.896, 2.6, 0.03), i % 5 ? 0xffd9e8 : 0xe0407f]); for (const y of [2.05, 3.0, 4.35]) L.push([bx(4.6, 0.12, 0.12, 0, y, 0.03), 0xe0407f]); M(g, L, 0.5); const W0 = [], W1 = []; for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) (hash(r * 5 + i) > 0.5 ? W0 : W1).push(new THREE.PlaneGeometry(0.76, r ? 1.2 : 0.82).translate(-1.79 + i * 0.896, r ? 3.68 : 2.53, 0.012)); for (let i = 0; i < 5; i++) if (i !== 2) W0.push(new THREE.PlaneGeometry(0.76, 1.6).translate(-1.79 + i * 0.896, 1.15, 0.012)); add(mergeGeometries(W0), glow(1.2, 0.9, 0.55), 0, 0, 0, g, false); add(mergeGeometries(W1), mat(0x7fb4d0, 0.15), 0, 0, 0, g, false); add(new THREE.PlaneGeometry(0.76, 1.85), mat(0x7a2a50, 0.4), 0, 1.0, 0.014, g); add(rbox(1.3, 0.1, 0.7, 0.03), mat(0xe0407f, 0.4), 0, 2.05, 0.32, g);
  DOUGH(g, 2.6, 0.7, 0, 4.78, 0.09, '#e0407f'); const B = new THREE.Group(); B.position.set(0, 6.25, -0.7); g.add(B); donut(B, 0.75, 0.36, Math.PI * 2, 150, 5); g.big = B; }
function biz(t, name, k = 1, x = 0, z = -2.9) { const g = show(name, x, 0, z, 1); g.scale.set(0.6 + 0.4 * k, Math.max(0.001, k), 0.6 + 0.4 * k); g.visible = k > 0.01; g.big.rotation.y = t * 1.1; }

// ---------- 4. the boss's office ----------
const offG = indoor('off', { wall: panel('#f2a8c0', '#fff0e4', '#ffffff'), floor: planks([196, 150, 108], '#7a5232'), hemi: [0xfff4ee, 0xa87868, 0.66], sun: [0xffe6c8, 0.45, [3, 4, 5]], key: 0xffe8cc, kI: 0.92, env: 0.2 });
{ const g = offG, sky = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.45), new THREE.MeshBasicMaterial({ fog: false, color: new THREE.Color(0.85, 0.85, 0.85), map: canvasTex(900, 522, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#5aa8e0'); s.addColorStop(1, '#fdeed4'); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let k = 0; k < 2; k++) for (let i = 0; i < 13; i++) { const hh = 90 + 230 * hash(i * 3 + k * 40) * (k ? 0.7 : 1); c.fillStyle = k ? ['#7a90b8', '#8aa0c4', '#6a80aa'][i % 3] : '#b0c4dc'; c.fillRect(i * 74 - 20, h - hh, 66, hh); c.fillStyle = 'rgba(255,240,190,0.75)'; if (k) for (let q = 0; q < 12; q++) if (hash(q + i * 9) > 0.4) c.fillRect(i * 74 - 10 + (q % 3) * 18, h - hh + 14 + Math.floor(q / 3) * 26, 10, 14); } }) })); sky.position.set(0, 1.72, -3.385); g.add(sky); const w = 0xffffff; M(g, [[bx(2.66, 0.08, 0.1, 0, 2.47, -3.34), w], [bx(2.7, 0.1, 0.2, 0, 0.96, -3.32), w], [bx(0.08, 1.5, 0.1, -1.29, 1.72, -3.34), w], [bx(0.08, 1.5, 0.1, 1.29, 1.72, -3.34), w], [bx(0.05, 1.45, 0.06, -0.43, 1.72, -3.35), w], [bx(0.05, 1.45, 0.06, 0.43, 1.72, -3.35), w]]);
  add(new THREE.CylinderGeometry(0.19, 0.15, 0.32, 22), mat(0xe0407f, 0.5), 2.55, 0.16, -2.7, g); for (let i = 0; i < 13; i++) { const a = i * 2.4, lf = add(new THREE.SphereGeometry(0.3, 12, 8), mat(i % 2 ? 0x3f8a4a : 0x57a058, 0.6), 2.55 + Math.cos(a) * 0.2, 0.66 + 0.05 * i, -2.7 + Math.sin(a) * 0.16, g); lf.scale.set(0.3, 1.0, 0.1); lf.rotation.set(0, -a, Math.cos(a) * 0.5); }
  add(rbox(0.5, 1.0, 0.5, 0.03), mat(0xfff4e4, 0.4), -2.3, 0.5, -2.75, g); const T = new THREE.Group(); T.position.set(-2.3, 1.36, -2.75); g.add(T); donut(T, 0.23, 0.11, Math.PI * 2, 50, 2); const r = add(new THREE.CircleGeometry(1.7, 56), mat(0xffe0ea, 0.98), 0, 0.008, -1.5, g, false); r.rotation.x = -Math.PI / 2; r.receiveShadow = true; }
const TY = 0.76; { const g = dyn('desk'); add(rbox(2.0, 0.05, 0.8, 0.02), mat(0xb8743e, 0.35), 0, 0.735, 0, g); add(rbox(1.84, 0.68, 0.6, 0.02), mat(0xfff4e8, 0.5), 0, 0.36, -0.02, g); add(new THREE.BoxGeometry(1.86, 0.07, 0.62), mat(0xe0407f, 0.4), 0, 0.06, -0.02, g); const pl = globalThis.PLATE = sign(g, 0.6, 0.15, 720, (c, w, h) => { rr(c, 0, 0, w, h, 20, '#2a2432'); txt(c, 'THE FOUNDER', w / 2, h / 2 + 5, 86, '#ffd27a'); }, 0, 0.835, 0.3); pl.rotation.x = -0.12; }
// their opinions, framed
[['q0', 'TOO RISKY', '#ffd21f', '#1a1614'], ['q1', 'WASTE OF TIME', '#fff8ec', '#d8202a'], ['q2', 'HA HA HA!', '#ff9fc4', '#1a1614']].forEach(([n, s, bg, ink]) => { const g = dyn(n); add(rbox(0.7, 0.42, 0.04, 0.012), mat(0x6b4022, 0.45), 0, 0, -0.025, g); sign(g, 0.62, 0.34, 640, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); txt(c, '\u201c' + s + '\u201d', w / 2, h * 0.5, s.length > 10 ? 62 : 84, ink); }, 0, 0, 0); });
// years on the calendar
const calT = cvTex(700, 700), pageT = cvTex(700, 700); { const g = dyn('cal'); add(rbox(0.86, 0.86, 0.04, 0.02), mat(0x7a4a2a, 0.5), 0, 0, -0.03, g); add(new THREE.PlaneGeometry(0.8, 0.8), mat(0xffffff, 0.8, 0, { map: calT.t, emissive: 0xffffff, emissiveMap: calT.t, emissiveIntensity: 0.12 }), 0, 0, 0.001, g, false); const p = new THREE.Group(); p.position.set(0, 0.27, 0.01); g.add(p); const pgG = new THREE.PlaneGeometry(0.8, 0.62), uv = pgG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 0.0625 + 0.775 * uv.getY(i)); add(pgG, mat(0xffffff, 0.8, 0, { map: pageT.t, emissive: 0xffffff, emissiveMap: pageT.t, emissiveIntensity: 0.12 }), 0, -0.31, 0, p, false); add(new THREE.PlaneGeometry(0.8, 0.62), mat(0xe8e0d0, 0.8, 0, { side: THREE.BackSide }), 0, -0.31, 0, p, false); g.pg = p; }
const cal = (n, f) => {      // the old year is on the page that lifts, the next one is already under it
  const face = (T, y) => T.draw('y' + y, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = '#e0407f'; c.fillRect(0, 0, w, 170); txt(c, 'YEAR', w / 2, 90, 130, '#fff'); txt(c, String(y), w / 2, 440, 420, '#22304a'); });
  const fl = f > 0, p = DYN.cal.pg; face(calT, fl ? n + 1 : n); if (fl) face(pageT, n);
  p.visible = fl; p.rotation.x = -f * f * 2.5; p.scale.y = Math.max(0.001, 1 - seg(f, 0.65, 1)); };

// ---------- money in the air ----------
const air = Array.from({ length: 84 }, () => { const m = add(new THREE.PlaneGeometry(0.2, 0.1), cashM, 0, 0, 0, scene, false); m.castShadow = true; m.visible = false; return m; });
function falling(t, t0, o = {}) { const n = o.n ?? 60, W0 = o.w ?? 3.2, z = o.z ?? -2.2, D = o.d ?? 1.6, H0 = o.h ?? 3; air.forEach((m, i) => { m.visible = false; if (i >= n) return; const v = 0.75 + 0.5 * hash(i * 3), q = (t - t0) - hash(i * 7) * (o.spread ?? 1.2); if (q < 0) return; const u = (q * v / H0) % 1; m.visible = true; m.position.set((o.x ?? 0) + (hash(i * 11) - 0.5) * W0 + 0.1 * Math.sin(t * 2.4 + i), H0 * (1 - u) + 0.02, z + (hash(i * 13) - 0.5) * D); m.rotation.set(t * (1.5 + hash(i)) + i, t * (1.2 + hash(i * 5)) + i * 2, i); }); }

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
const WORDS = [];      // "100" + "pounds" is shown as "£100"
for (const w of RAW) { if (/^pounds/.test(w[0]) && WORDS.at(-1)?.[0] === '100') { const p = WORDS.at(-1); p[0] = '\u00a3100'; p[2] = w[2]; } else WORDS.push([w[0], w[1], w[2], 'n']); }
const pop = (t, at, d = 0.22) => (t < at ? 0 : backOut(seg(t, at, at + d)));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const D = (id, x, ps, z = -2.75, y = -0.12) => [id, x, z, ps, y];      // sitting at the family table
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const num = (name, t, at, x, y, z, s = 1, ry = 0) => show(name, x, y + 0.012 * Math.sin(t * 2.3), z, s * pop(t, at, 0.26), ry + 0.05 * Math.sin(t * 1.6));
const mix2 = (A, B, k) => A.map((r, i) => r.map((v, j) => lerp(v, B[i][j], k)));      // blend two arm poses
const DN = [14, 5], talk = true, bob = true;
// the £100 note in someone's hand
const heldNote = (x, z, arms, side, s = 1, rz = 0, dx = 0, dy = 0.03, y = 0) => { const [hx, hy] = duoHand(arms, side); show('note', x + hx + dx * s, y + hy + dy, z + 0.07, s, 0, rz); };
const jump = (t, a, h = 0.16, d = 0.36) => { const q = seg(t, a, a + d); return 4 * h * q * (1 - q); };
const HOLD = [[60, 97], DN], REACH = [DN, [56, 100]], TUG = [[98, 168], DN];      // her offer, his reach, her "no"

const SHOTS = [
  // ================= HOOK
  // "My family refused to invest"  - she has it, he wants it, she takes it back
  S(0, 'home', null, mv([0, 1.13, 1.95], [0.03, 1.2, 2.35], [0, 1.02, -1.2], 42, [0, 0.95, -1.15]), [P('him', -0.46, (tl, t) => ({ expr: t < 0.6 ? 'grin' : 'shock', gaze: 0.8, gazeY: t < 0.6 ? 0.4 : -0.3, arms: t < 0.7 ? REACH : mix2(REACH, [DN, [40, 60]], smooth(seg(t, 0.7, 0.95))) }), -1.2), P('her', 0.46, (tl, t) => ({ expr: t < 0.5 ? 'grin' : 'judge', gaze: -0.7, gazeY: 0.2, arms: mix2(HOLD, TUG, easeOut(seg(t, 0.46, 0.72))) }), -1.2), D('unc', -0.92, { expr: 'bored', gaze: 0.6, arms: 'cross' }), D('gra', 0.98, { expr: 'squint', gaze: -0.6, arms: 'cross' })], { free: true, act: (t) => { const k = easeOut(seg(t, 0.46, 0.72)); heldNote(0.46, -1.2, mix2(HOLD, TUG, k), -1, 1.45 - 0.35 * k, -0.06 + 0.3 * k + 0.05 * Math.sin(t * 9), -0.13 * (1 - k) - 0.1 * k, 0.03 + 0.09 * k); } }),
  // "just £100 in my business."
  S(1.5, 'home', 'pull', mv([-0.12, 1.4, 1.95], [0.06, 1.34, 1.6], [0, 1.18, -1.9], 48, [0, 1.1, -1.6]), [P('him', -0.44, (tl, t) => ({ expr: t < 2.7 ? 'awkward' : 'sad', gaze: 0.5, arms: 'give', talk: t < 2.7 }), -1.15), D('aun', 0.1, { expr: 'bored', gaze: -0.4, arms: 'cross' }), D('unc', 0.6, (tl, t) => ({ expr: 'smug', gaze: -0.5, arms: 'cross' })), D('gra', 1.1, { expr: 'squint', gaze: -0.6, arms: 'cross' })], { act: (t) => { num('n100', t, 1.66, 0.3, 1.66, -2.0, 0.95); } }),
  // "Years later, they suddenly"  - look at it now
  S(3.4, 'st', 'zoom', mv([0.0, 0.75, 1.9], [0.1, 1.15, 3.4], [0, 2.0, -2.6], 56, [0, 1.2, -1.8], 0.004, [0, 2.2, -2.6]), [P('himBoss', 0, (tl, t) => ({ expr: 'grin', arms: 'hips', bob }), -1.5)], { act: (t) => { biz(t, 'hq'); falling(t, 2.2, { n: 40, w: 5, h: 5, z: -1.6 }); } }),
  // "wanted a piece"  - in they run
  S(4.86, 'off', 'whip 1', mv([0.16, 1.32, 2.2], [-0.03, 1.26, 1.85], [0, 1.12, -1.9], 48, [0, 1.1, -1.7]), [P('herCoat', (tl, t) => 0.56 + 1.5 * (1 - easeOut(seg(t, 4.72, 5.16))), (tl, t) => ({ expr: 'happy', gaze: -0.7, arms: t < 5.3 ? 'up' : 'take', walk: t < 5.12, bob: t > 5.12 }), -1.5), P('uncR', (tl, t) => -0.6 - 1.5 * (1 - easeOut(seg(t, 4.8, 5.26))), (tl, t) => ({ expr: 'grin', gaze: 0.7, arms: t < 5.3 ? 'up' : 'give', walk: t < 5.2, bob: t > 5.2 }), -1.55), P('aunR', (tl, t) => 1.02 + 1.6 * (1 - easeOut(seg(t, 4.9, 5.36))), { expr: 'laugh', gaze: -0.7, arms: 'up' }, -2.3), P('graR', (tl, t) => -1.06 - 1.6 * (1 - easeOut(seg(t, 4.95, 5.4))), { expr: 'grin', gaze: 0.7, arms: 'up' }, -2.3)], { free: true, act: (t) => pie(t, 0, 1.16, -1.95, 0.72) }),
  // "of my success."  - slice by slice
  S(5.56, 'off', 'push', mv([0.05, 1.24, 1.8], [-0.03, 1.22, 1.45], [0, 1.14, -1.95], 46, [0, 1.15, -1.8]), [P('herCoat', 0.74, { expr: 'sly', gaze: -0.8, arms: 'take', bob }, -2.1), P('uncR', -0.76, { expr: 'laugh', gaze: 0.8, arms: 'give', bob }, -2.1)], { free: true, act: (t) => pie(t, 0, 1.1, -1.75, 0.74, [0.1 * easeOut(seg(t, 6.14, 6.36)), 0.4 * easeOut(seg(t, 5.72, 5.95)), 0.4 * easeOut(seg(t, 5.92, 6.15)), 0.1 * easeOut(seg(t, 6.3, 6.5)), 0, 0, 0, 0]) }),
  // ================= BUILD
  // "When I first started building my business,"
  S(6.72, 'gar', 'pull', mv([-0.3, 1.25, 1.35], [0.06, 1.3, 1.0], [0.0, 1.04, -1.7], 45, [0, 1.1, -1.6]), [P('him', -0.36, (tl, t) => { const q = Math.abs(Math.sin((t - 6.72) * 7.2)); return { expr: 'grin', gaze: 0.8, gazeY: 0.6, arms: [DN, [40 + 46 * q, 70 + 74 * q]], prop: 'hammer' }; }, -1.45)], { act: (t) => { stall(t, 0.52, -2.2, [1, 1, 0, 0, 0]); show('plan', -1.0, 1.72, -3.2, 0.9, 0.12); } }),
  // "I wasn't asking anyone"
  S(8.36, 'gar', 'push', on(-0.05, -1.5, HA - 0.02, 2.3, 1.85, 0.1, 37), [P('him', -0.05, (tl, t) => ({ expr: 'awkward', gaze: 0, talk, arms: t < 8.8 ? 'shrug' : [[50, 150 + 12 * Math.sin(t * 13)], [50, 150 - 12 * Math.sin(t * 13)]] }), -1.5)], { act: (t) => stall(t, 0.75, -2.55, [1, 1, 0, 0, 0]) }),
  // "for thousands of pounds."  - not this much
  S(9.4, 'gar', 'pull', mv([0.14, 1.36, 1.8], [-0.04, 1.28, 1.4], [0, 1.06, -1.8], 47, [0, 1.0, -1.6]), [P('him', -0.4, (tl, t) => ({ expr: t < 10.0 ? 'shock' : 'squint', gaze: 0.7, gazeY: 0.5, arms: t < 10.0 ? 'cheeks' : 'cross' }), -1.75)], { act: (t) => { show('cash', 0.36, 0, -1.6, 2.1 * pop(t, 9.36, 0.3)); num('nthou', t, 9.62, 0, 1.88, -1.7, 0.86); if (t > 10.08) num('nx', t, 10.08, 0.36, 0.72, -1.05, 0.9); } }),
  // "I approached my relatives"  - with a plan under his arm
  S(10.58, 'home', 'pull', mv([-0.2, 1.36, 2.3], [0.05, 1.34, 2.0], [0.02, 1.08, -1.9], 48, [0, 1.1, -1.7]), [P('him', (tl, t) => lerp(-1.4, -0.52, easeOut(seg(t, 10.5, 11.2))), (tl, t) => ({ expr: 'grin', gaze: 0.7, arms: t < 11.3 ? 'wave' : 'give', walk: t < 11.15, talk: t > 11.3 }), -1.2), D('her', 0.1, (tl, t) => ({ expr: t < 11.4 ? 'neutral' : 'judge', gaze: -0.6, arms: 'cross' })), D('unc', 0.6, { expr: 'confused', gaze: -0.6, arms: 'hold' }), D('gra', 1.04, { expr: 'squint', gaze: -0.6, arms: 'down' })], { free: true }),
  // "and asked whether they would be willing"  - the pitch
  S(11.92, 'home', 'push', mv([0.12, 1.3, 2.1], [-0.03, 1.26, 1.8], [0.02, 1.08, -1.2], 44, [0, 1.1, -1.2]), [P('him', -0.38, (tl, t) => ({ expr: 'happy', gaze: t % 1 < 0.6 ? 0.6 : 0, talk, arms: 'point', bob }), -1.15)], { free: true, act: () => show('easel', 0.33, 0, -1.25, 0.8, -0.12) }),
  // "to invest a small amount to help me get started."  - the empty jar
  S(12.84, 'home', 'push', mv([-0.16, 1.3, 0.45], [0.1, 1.2, 0.05], [0.02, 1.05, -1.95], 40, [0, 0.92, -1.9], 0.004), [], { act: (t) => { show('jar', -0.13, 0.755, -1.92, 1); const h = 1.42 + 0.03 * Math.sin(t * 4), k = seg(t, 13.6, 14.6); show('note', 0.16 - 0.27 * easeInOut(k), h - 0.17 * easeInOut(k), -1.9, 0.8 * pop(t, 13.05), 0.35 * Math.sin(t * 2.2), 0.1 * Math.sin(t * 3)); show('plan', 0.24, 0.98, -2.2, 0.62, -0.1).rotation.x = -0.16; } }),
  // "The response was disappointing."
  S(14.86, 'home', 'pull', on(-0.02, -1.2, HA - 0.02, 2.5, 1.7, 0.06, 36), [P('him', -0.02, (tl, t) => ({ expr: t < 15.3 ? 'grin' : t < 15.75 ? 'awkward' : 'sad', gazeY: t > 15.75 ? 0.6 : 0, arms: t < 15.75 ? 'cheeks' : 'down' }), -1.2), D('aun', -0.72, { expr: 'bored', gaze: 0.5, arms: 'cross' }), D('unc', 0.72, { expr: 'smug', gaze: -0.5, arms: 'cross' })]),
  // "Some laughed at the idea,"
  S(16.44, 'home', 'whip 1', mv([0.2, 1.3, 0.75], [0.38, 1.24, 0.4], [0.3, 1.12, -2.75], 44, [0.3, 1.1, -2.7]), [D('unc', 0.0, (tl, t) => ({ expr: 'laugh', arms: 'point', bob }), -2.75, (tl, t) => -0.12 + 0.03 * Math.abs(Math.sin(t * 15))), D('gra', 0.62, (tl, t) => ({ expr: 'laugh', arms: 'cheeks', bob }), -2.75, (tl, t) => -0.12 + 0.03 * Math.abs(Math.sin(t * 14 + 1)))], { act: (t) => num('nha', t, 16.7, 0.34, 1.6, -2.4, 0.92) }),
  // "others said it was too risky,"
  S(17.72, 'home', 'whip -1', mv([-0.62, 1.32, 0.2], [-0.5, 1.26, -0.15], [-0.52, 1.22, -2.75], 44, [-0.55, 1.1, -2.7]), [D('aun', -0.56, (tl, t) => ({ expr: t < 18.3 ? 'confused' : 'shock', gaze: 0.2, talk: true, arms: t < 18.3 ? 'cover' : 'cheeks' }))], { act: (t) => num('bRisk', t, 18.26, -0.5, 1.7, -2.5, 0.86) }),
  // "and a few basically told me"  - her glasses slide down
  S(19.02, 'home', 'pull', on(0.02, -1.25, HA + 0.05, 2.7, 1.75, 0.06, 38, 0.02), [P('her', 0.02, (tl, t) => ({ expr: t < 19.5 ? 'squint' : 'judge', gaze: 0, talk: t > 19.8, arms: 'hips' }), -1.25), D('gra', 0.86, { expr: 'smug', gaze: -0.5, arms: 'cross' }), D('unc', -0.86, { expr: 'smug', gaze: 0.5, arms: 'cross' })]),
  // "I was wasting my time."
  S(20.2, 'home', 'pull', mv([0.12, 1.36, 2.0], [-0.03, 1.28, 1.65], [0, 1.16, -1.3], 47, [0, 1.1, -1.2]), [P('him', -0.5, (tl, t) => ({ expr: 'sad', gaze: 0.6, gazeY: 0.3, arms: 'down' }), -1.2), P('her', 0.42, { expr: 'bored', gaze: -0.6, talk, arms: 'point' }, -1.2)], { free: true, act: (t) => { clock(t, -0.42, 1.93, -1.45, 0.52, 9); num('bTime', t, 20.5, 0.36, 1.93, -1.25, 0.66); } }),
  // "Eventually, I stopped asking,"
  S(21.5, 'home', 'push', mv([-0.06, 1.24, 1.75], [0.02, 1.2, 1.55], [0, 1.06, -1.2], 42, [0, 1.1, -0.9]), [P('him', 0, (tl, t) => ({ expr: t < 22.0 ? 'sad' : 'squint', gaze: 0, gazeY: t < 22.0 ? 0.5 : 0, arms: t < 22.0 ? 'down' : 'fists', walk: t > 22.0 }), (tl, t) => -1.3 + 0.55 * smooth(seg(t, 22.0, 22.95))), D('unc', -0.62, { expr: 'laugh', arms: 'point', bob }), D('her', 0.06, { expr: 'judge', arms: 'cross' }), D('gra', 0.72, { expr: 'laugh', arms: 'cross', bob })], { free: true }),
  // "and decided to build everything myself."  - the stall flies together round him
  S(22.94, 'gar', 'zoom', mv([-0.1, 1.5, 1.9], [0.1, 1.46, 2.4], [0, 1.32, -2.0], 52, [0, 1.1, -2.0]), [P('himApron', 0, (tl, t) => ({ expr: t < 23.9 ? 'squint' : 'happy', arms: t < 23.9 ? [DN, [60 + 40 * Math.sin(t * 20), 120 + 40 * Math.sin(t * 20)]] : 'up', prop: t < 23.9 ? 'hammer' : null }), -2.05)], { act: (t) => stall(t, 0, -2.1, [0, 1, 2, 3, 4].map((i) => i === 4 ? pop(t, 24.1, 0.25) > 0 ? 1 : 0 : easeOut(seg(t, 22.86 + i * 0.27, 23.2 + i * 0.27))), { fly: true, noBig: true }), stars: [0, 1.5, -1.5, 24.1] }),
  // "It wasn't easy."
  S(24.68, 'stN', 'pull', mv([0.2, 1.3, 1.7], [-0.02, 1.42, 2.3], [0, 1.28, -2.0], 50, [0, 1.1, -1.9]), [P('himApron', 0, (tl, t) => ({ expr: t < 25.3 ? 'awkward' : 'tired', arms: t < 25.3 ? 'shrug' : 'down', gaze: 0.7 * Math.sin(t * 3), gazeY: -0.4 }), -2.1)], { act: (t) => { stall(t, 0, -2.1, 1, { hang: 0.05 * Math.sin(t * 6) }); rain(t); splash(t); }, wet: true }),
  // "There were periods when I had no idea"  - the till
  S(25.52, 'stN', 'push', mv([-0.12, 1.42, -0.55], [0.04, 1.32, -0.75], [0, 0.96, -1.8], 44, [0, 0.95, -1.75], 0.004), [P('himApron', 0.0, (tl, t) => ({ expr: t < 26.3 ? 'awkward' : 'full0', gazeY: 1, arms: 'cheeks' }), -2.35)], { act: (t) => { stall(t, 0, -2.1, 1); show('till', 0, 0.735, -1.78, 0.9); drawer.position.z = 0.24 * easeOut(seg(t, 25.75, 26.0)) + 0.02; tillShow(t < 26.0 ? '\u00a30.00' : '\u00a31.00', '#ff8a7a'); rain(t); splash(t); }, wet: true }),
  // "whether the business would survive,"  - the sign lets go
  S(27.0, 'stN', 'pull', mv([-0.2, 1.3, 1.4], [0.05, 1.46, 1.9], [0, 1.5, -2.0], 50, [0, 1.5, -1.9]), [P('himApron', 0, (tl, t) => ({ expr: t < 27.6 ? 'confused' : 'scream', gazeY: -1, arms: t < 27.6 ? 'hold' : 'up' }), -2.1)], { act: (t) => { stall(t, 0, -2.1, 1, { hang: t < 27.55 ? 0.1 * Math.sin(t * 8) * seg(t, 27, 27.5) : -0.62 * (1 - Math.exp(-(t - 27.55) * 9) * Math.cos((t - 27.55) * 15)) }); rain(t); splash(t); }, wet: true, bolt: 27.5 }),
  // "but I kept working on it."
  S(28.28, 'stN', 'push', mv([0.16, 1.34, 0.75], [-0.02, 1.28, 0.45], [0.1, 1.2, -1.7], 46, [0, 1.2, -1.6]), [P('himApron', -0.12, (tl, t) => { const q = Math.abs(Math.sin((t - 28.28) * 7.2)); return { expr: 'squint', gaze: 0.6, gazeY: -0.5, arms: [DN, [100 + 30 * q, 130 + 45 * q]], prop: 'hammer' }; }, -1.55)], { act: (t) => { stall(t, 0.1, -2.35, 1, { hang: -0.62 * (1 - easeOut(seg(t, 28.5, 29.0))) }); rain(t); splash(t); }, wet: true }),
  // ================= EXPLANATION
  // "Years passed,"
  S(29.86, 'st', 'pull', mv([-0.14, 1.42, 0.6], [0.05, 1.36, 0.3], [0, 1.26, -1.6], 44, [0, 1.3, -1.6]), [], { act: (t) => { const q = 1 + 4.99 * seg(t, 29.95, 30.75), n = Math.floor(q); show('cal', 0, 1.36, -1.6, 1.0, 0.04 * Math.sin(t * 3)); cal(n, n < 5 ? q - n : 0); stall(t, 0, -2.7, 1); } }),
  // "and things finally started changing."  - the first queue
  S(30.94, 'st', 'pull', mv([0.24, 1.36, 1.9], [0.0, 1.4, 2.4], [0.1, 1.22, -2.0], 50, [0, 1.1, -1.9]), [P('himApron', -0.1, (tl, t) => ({ expr: t < 31.5 ? 'shock' : 'happy', gaze: 0.5, arms: t < 31.5 ? 'cheeks' : 'up' }), -2.1), P('c1', (tl, t) => 0.62 + 1.4 * (1 - easeOut(seg(t, 30.7, 31.3))), (tl, t) => ({ expr: 'laugh', gaze: -0.4, arms: 'glass', prop: 'donut', bob }), -1.35), P('c4', (tl, t) => 1.12 + 1.6 * (1 - easeOut(seg(t, 30.8, 31.5))), { expr: 'grin', gaze: -0.6, arms: 'down', bob }, -1.95), P('c3', (tl, t) => -0.82 - 1.4 * (1 - easeOut(seg(t, 31.2, 31.9))), { expr: 'grin', gaze: 0.5, arms: 'glass', prop: 'donut', bob }, -1.4)], { free: true, act: (t) => stall(t, -0.1, -2.15, 1) }),
  // "The business grew,"  - out of the ground
  S(32.36, 'st', 'zoom', mv([0.1, 1.35, 2.3], [-0.05, 1.6, 3.5], [0, 1.5, -2.6], 53, [0, 1.3, -2.0], 0.005, [0, 1.75, -2.6]), [P('himApron', 0, (tl, t) => ({ expr: 'laugh', arms: 'up' }), -1.5, (tl, t) => jump(t, 32.72, 0.3))], { act: (t) => { const k = seg(t, 32.6, 32.74); if (k < 1) { stall(t, 0, -2.6, 1); DYN.stall.scale.set(1 + 0.3 * k, 1 - 0.96 * k, 1); } biz(t, 'shop', pop(t, 32.72, 0.36), 0, -2.6); }, stars: [0, 1.6, -1.6, 32.74], starS: 2.0 }),
  // "customers increased,"
  S(33.34, 'st', 'push', mv([-0.4, 1.34, 1.35], [0.32, 1.3, 1.15], [-0.2, 1.12, -1.8], 49, [0, 1.1, -1.7], 0.005, [0.2, 1.12, -1.8]), [P('c5', -0.98, { expr: 'laugh', gaze: 0.5, arms: 'up', bob }, -1.7), P('c2', -0.34, { expr: 'laugh', gaze: 0.3, arms: 'glass', prop: 'donut', bob }, -1.55), P('c6', 0.3, { expr: 'grin', gaze: -0.4, arms: 'glass', prop: 'donut', bob }, -1.65), P('c1', 0.94, { expr: 'laugh', gaze: -0.4, arms: 'up', bob }, -1.55), P('c3', -0.66, { expr: 'grin', gaze: 0.4, arms: 'wave' }, -2.25), P('c4', 0.64, { expr: 'laugh', arms: 'up', bob }, -2.25)], { free: true, act: (t) => biz(t, 'shop', 1, 0, -2.9) }),
  // "and eventually, it was generating"  - bigger
  S(34.42, 'st', 'pull', mv([0.12, 1.1, 2.6], [-0.1, 1.5, 4.0], [0, 2.1, -2.6], 57, [0, 1.6, -2.2], 0.004, [0, 2.25, -2.6]), [P('himBoss', 0, (tl, t) => ({ expr: t < 34.8 ? 'grin' : 'happy', arms: t < 34.8 ? 'hips' : 'up', bob }), -1.2)], { act: (t) => { const k = seg(t, 34.62, 34.76); if (k < 1) { biz(t, 'shop', 1, 0, -2.6); DYN.shop.scale.set(1 + 0.2 * k, 1 - 0.95 * k, 1); } biz(t, 'hq', pop(t, 34.74, 0.45), 0, -2.6); }, stars: [0, 2.4, -1.4, 34.76], starS: 2.6 }),
  // "nearly seven figures annually."
  S(35.66, 'off', 'zoom', mv([-0.12, 1.28, 1.35], [0.05, 1.22, 0.95], [0, 1.18, -1.8], 47, [0, 1.2, -1.7]), [P('himBoss', 0, (tl, t) => ({ expr: 'grin', gaze: 0, arms: 'guns', bob, shades: t > 36.7 ? Math.max(0.01, backOut(seg(t, 36.7, 36.95))) : 0 }), -1.95)], { act: (t) => { show('desk', 0, 0, -1.35); show('cash', -0.62, TY, -1.35, 0.8, 0.2); show('cash', 0.62, TY, -1.35, 0.8, -0.2); num('n7', t, 35.9, 0, 1.98, -1.75, 0.86); falling(t, 34.8, { n: 70, z: -2.2, w: 2.8 }); } }),
  // "Suddenly,"  - the family chat wakes up
  S(37.56, 'off', 'push', mv([0.1, 1.3, 1.15], [-0.04, 1.26, 0.8], [0, 1.18, -1.35], 45, [0, 1.16, -1.3], 0.005), [P('himBoss', -0.42, (tl, t) => ({ expr: 'confused', gaze: 0.9, arms: 'down' }), -2.3)], { free: true, act: (t) => { const z = Math.max(0, ...[37.68, 37.98, 38.28, 38.54].map((a) => (t > a ? Math.exp(-(t - a) * 10) : 0))); show('desk', 0, 0, -1.35); PLATE.visible = false; phone([37.68, 37.98, 38.28, 38.54].map((a) => clamp(pop(t, a, 0.2), 0, 1.2))); show('phone', 0.22 + 0.012 * z * Math.sin(t * 150), 1.22, -1.3, 0.8, -0.06, 0.03 * z * Math.sin(t * 130)); } }),
  // "the same relatives who couldn't risk £100"  - look who it is
  S(38.72, 'off', 'pull', mv([-0.14, 1.4, 2.0], [0.05, 1.32, 1.55], [0, 1.08, -1.8], 49, [0, 1.1, -1.6]), [P('herCoat', 0.0, (tl, t) => ({ expr: t < 39.4 ? 'grin' : 'awkward', gaze: 0, arms: t < 39.4 ? 'wave' : 'hold' }), (tl, t) => -1.45 - 0.9 * (1 - easeOut(seg(t, 38.6, 39.1)))), P('uncR', -0.62, (tl, t) => ({ expr: t < 39.5 ? 'grin' : 'awkward', arms: t < 39.5 ? 'up' : 'shrug', gaze: 0.3 }), (tl, t) => -1.6 - 0.9 * (1 - easeOut(seg(t, 38.65, 39.15)))), P('aunR', 0.66, (tl, t) => ({ expr: t < 39.6 ? 'laugh' : 'awkward', arms: t < 39.6 ? 'up' : 'cover', gaze: -0.3 }), (tl, t) => -1.6 - 0.9 * (1 - easeOut(seg(t, 38.7, 39.2)))), P('graR', 0.33, (tl, t) => ({ expr: t < 39.6 ? 'grin' : 'bored', arms: 'down' }), -2.5)], { free: true, act: (t) => { num('n100', t, 39.5, 0, 1.96, -1.4, 0.8); } }),
  // "wanted to know how they could get involved."
  S(40.26, 'off', 'push', mv([0.12, 1.34, 1.75], [-0.03, 1.28, 1.4], [0, 1.2, -1.6], 46, [0, 1.1, -1.5]), [P('herCoat', 0.42, (tl, t) => ({ expr: 'happy', gaze: -0.8, talk: true, arms: 'clap', bob }), -1.5), P('uncR', -0.98, { expr: 'grin', gaze: 0.7, arms: 'up', bob }, -2.0), P('himBoss', -0.36, (tl, t) => ({ expr: t < 41.2 ? 'confused' : 'judge', gaze: 0.8, arms: t < 41.2 ? 'down' : 'cross' }), -1.5)], { free: true, act: (t) => { num('bIn', t, 40.75, -0.36, 1.86, -1.75, 0.66); num('bPart', t, 41.3, 0.36, 2.02, -1.55, 0.66); } }),
  // "Some even started asking for financial help."
  S(42.2, 'off', 'whip -1', mv([-0.14, 1.32, 1.5], [0.04, 1.24, 1.15], [0, 1.16, -1.7], 46, [0, 1.1, -1.6]), [P('uncR', -0.36, (tl, t) => ({ expr: 'sad', gaze: 0, talk: t < 43.2, arms: 'glass', prop: 'hat' }), -1.6), P('graR', 0.38, (tl, t) => ({ expr: 'sad', gaze: -0.2, talk: t > 43.2, arms: 'serve' }), -1.65)], { act: (t) => { num('bLoan', t, 42.85, -0.34, 1.76, -1.6, 0.7); num('bBills', t, 43.4, 0.36, 1.76, -1.6, 0.66); } }),
  // "I couldn't help remembering"  - the jar, still empty
  S(44.08, 'off', 'pull', mv([-0.1, 1.3, 1.35], [0.04, 1.24, 1.0], [0, 1.1, -1.9], 42, [0, 1.1, -1.7]), [P('himBoss', -0.24, (tl, t) => ({ expr: t < 44.7 ? 'neutral' : 'sad', gaze: 0.7, gazeY: 0.8, arms: 'down' }), -1.95)], { act: (t) => { show('desk', 0, 0, -1.35); PLATE.visible = false; show('jar', 0.26, TY, -1.3, 1.05, 0.1 * Math.sin(t)); } }),
  // "how little support I had received when I actually needed it."  - back then
  S(45.0, 'home', 'push', mv([0.05, 1.36, 2.0], [-0.02, 1.26, 1.2], [0, 1.06, -1.8], 46, [0, 1.1, -1.4]), [P('him', 0, (tl, t) => ({ expr: 'sad', gazeY: 0.5, arms: t < 46.4 ? 'give' : 'down' }), -1.15), D('unc', -0.98, { expr: 'laugh', arms: 'point', bob }), D('aun', -0.52, { expr: 'bored', gaze: 0.4, arms: 'cross' }), D('her', 0.52, { expr: 'judge', gaze: -0.4, arms: 'cross' }), D('gra', 1.02, { expr: 'laugh', arms: 'cross', bob })], { free: true, mood: 'flash' }),
  S(46.42, 'home', 'push', mv([-0.1, 1.24, -0.1], [0.03, 1.14, -0.45], [0, 0.97, -1.95], 41, [0, 0.93, -1.92], 0.004), [], { mood: 'flash', act: (t) => { show('jar', 0, 0.755, -1.92, 1.05); const q = seg(t, 46.6, 46.95); if (q > 0 && q < 1) show('coin', 0.5 * (1 - q), 1.32 - 0.3 * q * q, -1.9, 1, t * 12); } }),
  // ================= PAYOFF
  // "I hadn't forgotten their opinions."  - he framed them
  S(47.56, 'off', 'pull', mv([-0.3, 1.34, 1.3], [0.12, 1.3, 1.0], [0, 1.24, -2.0], 46, [0, 1.2, -1.9]), [P('himBoss', 0, (tl, t) => ({ expr: 'smug', gaze: t < 48.2 ? -0.9 : t < 48.7 ? 0.9 : 0, arms: 'cross' }), -1.8)], { act: (t) => { show('q0', -0.45, 1.82, -2.5, pop(t, 47.6) * 0.95, 0.12, 0.03 + 0.12 * spring(t, 47.6, 2, 5)); show('q1', 0.45, 1.82, -2.5, pop(t, 48.0) * 0.95, -0.12, -0.03 + 0.12 * spring(t, 48.0, 2, 5)); show('q2', 0, 2.24, -2.6, pop(t, 48.4) * 0.95, 0, 0.12 * spring(t, 48.4, 2, 5)); } }),
  // "I just wasn't interested in holding a grudge."  - and he puts it down
  S(49.0, 'off', 'pull', mv([0.14, 1.2, 1.55], [-0.03, 1.1, 1.25], [0, 0.8, -1.5], 47, [0, 0.9, -1.35]), [P('himBoss', 0, (tl, t) => ({ expr: t < 50.1 ? 'angry' : t < 50.35 ? 'shock' : 'happy', gazeY: t < 50.1 ? 0.6 : 0, arms: t < 50.1 ? 'serve' : 'shrug', sweat: t < 50.1 }), -1.55, (tl, t) => -0.03 * seg(t, 49, 50) * (t < 50.1 ? 1 : 0) + jump(t, 50.32, 0.1, 0.3))], { act: (t) => { const q = seg(t, 50.08, 50.32), wob = t < 50.08 ? 0.012 * Math.sin(t * 38) : 0; show('grudge', wob, 0.32 * (1 - q * q), -1.28 + 0.05 * q, 0.84, 0, 0.05 * Math.sin(t * 9) * (1 - q)); }, thud: 50.32 }),
  // "But I also wasn't going to pretend"
  S(50.78, 'off', 'push', on(-0.02, -1.55, HA, 2.15, 1.65, 0.1, 37), [P('himBoss', -0.02, (tl, t) => ({ expr: t < 51.5 ? 'neutral' : 'judge', gaze: 0, talk, arms: [DN, [66, 172 + 16 * Math.sin(t * 12)]] }), -1.55)]),
  // "they had supported me from the beginning."  - cut-out faces on day one
  S(52.0, 'off', 'pull', mv([0.12, 1.4, 1.0], [-0.04, 1.34, 0.65], [0, 1.28, -1.7], 44, [0, 1.3, -1.7], 0.004), [], { act: (t) => { show('photo', 0, 1.34, -1.7, 1, 0.03 * Math.sin(t * 2)); [[-0.4, 1.32, 52.12, 0.12], [0.4, 1.34, 52.38, -0.1], [0.36, 1.68, 52.62, 0.16]].forEach(([x, y, a, r], i) => { const f = Math.max(0, t - 53.08 - i * 0.09); if (y - 4.6 * f * f > -0.3) show('st' + i, x + 0.12 * f * (x > 0 ? 1 : -1), y - 4.6 * f * f, -1.62 + 0.02 * i + 0.4 * f, pop(t, a, 0.18), 0, r + f * (i % 2 ? 3 : -3)); }); } }),
  // "Should family get a share of your success"
  S(53.6, 'off', 'pull', mv([-0.1, 1.36, 2.3], [0.03, 1.28, 1.95], [0, 1.18, -1.8], 48, [0, 1.15, -1.6]), [P('herCoat', 0.66, { expr: 'grin', gaze: -0.7, arms: 'take', bob }, -1.6), P('himBoss', -0.66, { expr: 'confused', gaze: 0.7, arms: 'cross' }, -1.6), P('aunR', 1.04, { expr: 'grin', gaze: -0.6, arms: 'clap', bob }, -2.4), P('uncR', -1.04, { expr: 'grin', gaze: 0.6, arms: 'clap', bob }, -2.4)], { free: true, act: (t) => { pie(t, 0, 1.0, -1.75, 0.74, [0.36 * easeInOut(seg(t, 54.5, 54.9))]); num('nshare', t, 54.6, 0, 1.96, -1.6, 0.86); } }),
  // "if they never believed in you?"  - the same note, the other way round; it flies on into frame 1
  S(55.3, 'off', 'push', mv([0.06, 1.2, 2.4], [0, 1.13, 1.98], [0, 1.02, -1.2], 42, [0, 0.95, -1.15]), [P('himBoss', -0.46, (tl, t) => ({ expr: t < 56.3 ? 'squint' : 'smug', gaze: t < 56.3 ? 0.8 : 0, gazeY: t < 56.3 ? 0.4 : 0, arms: 'cross' }), -1.2), P('herCoat', 0.46, (tl, t) => ({ expr: 'grin', gaze: -0.7, gazeY: 0.1, arms: HOLD })  , -1.2), P('uncR', -0.98, { expr: 'grin', gaze: 0.6, arms: 'clap', bob }, -2.5), P('graR', 1.02, { expr: 'grin', gaze: -0.6, arms: 'clap', bob }, -2.5)], { free: true, act: (t) => heldNote(0.46, -1.2, HOLD, -1, 1.45, -0.06 + 0.05 * Math.sin(t * 9), -0.13) }),
];
export const total = 57.2;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.free || s.cam.on || s.pan || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('him'))).map((c) => c[1]); if (xs.length < 2) continue;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.66) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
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
  if (i === 0 && ts < 0.34) { const e = (1 - ts / 0.34) ** 3; o.push = -0.16 * camDist(s.cam, 'a') * e; }      // ...and frame 1 catches that move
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
  for (const k in DYN) DYN[k].visible = false; PLATE.visible = true; for (const m of air) m.visible = false;
  if (s.act) s.act(t);
  confetti.forEach((m, i) => { const at = s.conf, zz = 0, q = at !== undefined ? t - at - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), zz - 2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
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
  const E = SETS[s.set], red = s.red ? s.red(t) : 0, dark = Math.max(s.dark ?? 0, 0.45 * red), dim = 1 - 0.55 * dark, f = focusV.copy(s.cam.focus), macro = !!s.macro; f.x += s.pan ? s.pan(t) : 0;
  disL.forEach((l, i) => { l.intensity = 5.5 * red; l.color.set(0xff3020); l.position.set((i ? 1 : -1) * 1.5, 0.7, f.z + 0.9); });
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim;
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * dim; sun.position.set(...E.sun[2]);
  if (s.bolt) { const q = t - s.bolt, b = q < 0 ? 0 : Math.exp(-q * 7) * (0.7 + 0.3 * Math.sin(q * 40)); hemi.intensity += 1.5 * b; sun.intensity += 1.2 * b; }      // lightning: one soft swell, no strobe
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
  if (s.thud && t > s.thud) eye.y += 0.035 * Math.sin((t - s.thud) * 50) * Math.exp(-(t - s.thud) * 9);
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
const KEYWORDS = new Set(['family', 'refused', 'years', 'suddenly', 'success', 'started', 'thousands', 'relatives', 'willing', 'small', 'amount', 'disappointing', 'laughed', 'risky', 'basically', 'wasting', 'stopped', 'everything', 'myself', 'easy', 'idea', 'survive', 'working', 'passed', 'changing', 'grew', 'customers', 'seven', 'figures', 'annually', 'same', 'involved', 'financial', 'help', 'remembering', 'support', 'needed', 'forgotten', 'opinions', 'holding', 'grudge', 'pretend', 'supported', 'beginning', 'share', 'never', 'believed']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); const nx = WORDS[WORDS.indexOf(w) + 1]?.[0]; if (cur.length >= 3 || /[.,!?:…]$/.test(w[0]) || w[0] === '\u00a3100' || nx === 'just' || nx === 'seven' || nx === '\u00a3100' && cur.length > 1) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'-]/g, ''); w.hi = w[0][0] === '\u00a3' || w[0] === 'seven' || w[0] === 'figures' || (!hit && !c.some((q) => q[0][0] === '\u00a3') && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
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
