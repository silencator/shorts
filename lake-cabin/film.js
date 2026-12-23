// "The hijacked holiday" - 2D code-drawn characters in seven small 3D worlds.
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
const him2d = (id, p) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); return cv; };
// ---------- shared small things ----------
num3d('ours', [['OUR', 210, '#ffd21f'], ['HOLIDAY', 210, '#ffffff']], 1.5);
num3d('theirs', [['THEIR', 210, '#ff4a5a'], ['HOLIDAY', 210, '#ffffff']], 1.6);
num3d('onestar', [['\u2605', 330, '#ffc400'], ['1 STAR', 170, '#ff4a5a']], 0.62);
num3d('selfish', [['SELFISH!', 200, '#ff4a5a']], 1.05);
// a drawn board that repaints only when its state changes
function mkBoard(parent, w, h, px, draw, glowing) { const cv = Object.assign(document.createElement('canvas'), { width: px, height: Math.round(px * h / w) }), c = cv.getContext('2d'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = add(new THREE.PlaneGeometry(w, h), glowing ? new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(0.9, 0.9, 0.9) }) : mat(0xffffff, 0.85, 0, { map: t }), 0, 0, 0, parent); m.castShadow = false; let k = null; const set = (...a) => { const q = a.map((v) => (typeof v === 'number' ? Math.round(v * 40) : v)).join(); if (q === k) return; k = q; c.save(); c.lineCap = c.lineJoin = 'round'; draw(c, cv.width, cv.height, ...a); c.restore(); t.needsUpdate = true; }; return { m, set }; }
const stampOn = (c, x, y, s, size, col, z, r = -0.16) => { if (z <= 0) return; const q = 1 + 1.2 * (1 - clamp(z)); c.save(); c.translate(x, y); c.rotate(r); c.scale(q, q); c.font = `900 ${size}px Montserrat`; const w = c.measureText(s).width / 2 + size * 0.32; c.lineWidth = size * 0.13; c.strokeStyle = col; rr(c, -w, -size * 0.72, w * 2, size * 1.44, size * 0.2, 'rgba(255,248,240,0.94)'); c.stroke(); txt(c, s, 0, size * 0.05, size, col); c.restore(); };
const heart2 = (c, x, y, s, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x, y + s * 0.9); c.bezierCurveTo(x - s * 1.5, y - s * 0.2, x - s * 0.8, y - s * 1.2, x, y - s * 0.4); c.bezierCurveTo(x + s * 0.8, y - s * 1.2, x + s * 1.5, y - s * 0.2, x, y + s * 0.9); c.fill(); };
const face2 = (c, id, x, y, s, p) => { const k = CAST[id].duo; c.drawImage(him2d(id, p), k ? 50 : 60, k ? 20 : 30, k ? 412 : 392, k ? 430 : 400, x - s / 2, y - s / 2, s, s); };

// ---------- 1. the lake ----------
const lakeO = { cloud: 'rgba(255,255,255,0.7)', hills: ['#8fb0b8', '#6f9a92'], woods: ['#3f7a52', '#4a8a5a', '#336a48'], ground: ['#6f9f4c', '#86b45c', '#5f8f42', '#7aa852'], hemi: [0xe8f2ff, 0x7a8a5a, 0.55], sun: [0xffe2b0, 0.45, [-4, 5, 4]], key: 0xffe8c8, kI: 0.82 };
const pine = (g, x, z, s) => { M(g, [[cy(0.07 * s, 0.1 * s, 0.6 * s, x, 0.3 * s, z, 8), 0x6b4a30], ...[0, 1, 2, 3].map((i) => [new THREE.ConeGeometry((0.72 - i * 0.15) * s, 0.95 * s, 9).translate(x, (0.95 + i * 0.52) * s, z), [0x2f6b45, 0x377a4e, 0x3f8857, 0x479560][i]])], 0.9); };
const logs = (c, w, h) => { for (let i = 0; i < 9; i++) { const y = i * h / 9, s = c.createLinearGradient(0, y, 0, y + h / 9); s.addColorStop(0, '#8a5530'); s.addColorStop(0.35, '#c98a52'); s.addColorStop(1, '#6a3d20'); c.fillStyle = s; c.fillRect(0, y, w, h / 9 - 4); c.fillStyle = '#3a2010'; c.fillRect(0, y + h / 9 - 5, w, 6); } grain(c, w, h, 1500, '50,25,8', 0.25, 4); };
const waters = [];
function lakeWorld(name, o) { const g = outdoor(name, { ...lakeO, ...o });
  const wt = canvasTex(1024, 512, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, o.wa ?? '#5fb4d4'); s.addColorStop(1, o.wb ?? '#2f86b0'); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 130; i++) { c.fillStyle = `rgba(255,255,255,${0.12 + 0.4 * hash(i)})`; c.beginPath(); c.roundRect(hash(i * 3) * w, hash(i * 7) * h, 20 + 90 * hash(i * 5), 4, 2); c.fill(); } }, [2, 2]);
  const lk = add(new THREE.PlaneGeometry(24, 7.4), mat(0xffffff, 0.25, 0, { map: wt }), 0, 0.03, -8.3, g); lk.rotation.x = -Math.PI / 2; lk.castShadow = false; waters.push(wt);
  // the cabin
  const lt = canvasTex(1024, 640, logs), b = add(new THREE.BoxGeometry(2.7, 1.9, 1.7), mat(0xffffff, 0.8, 0, { map: lt }), -1.75, 0.98, -4.6, g); void b;
  const gs = new THREE.Shape(); gs.moveTo(-1.35, 0); gs.lineTo(1.35, 0); gs.lineTo(0, 1.02); gs.closePath(); add(new THREE.ExtrudeGeometry(gs, { depth: 1.7, bevelEnabled: false }), mat(0xa86c3c, 0.85), -1.75, 1.92, -5.45, g);
  for (const s of [-1, 1]) { const r = add(rbox(1.95, 0.1, 2.3, 0.02), mat(0xb8453a, 0.7), -1.75 + s * 0.74, 2.42, -4.5, g); r.rotation.z = -s * 0.647; }
  const lit = o.night ? glow(2.0, 1.35, 0.6) : glow(1.0, 0.82, 0.5);
  M(g, [[bx(0.62, 1.3, 0.08, -1.75, 0.68, -3.73), 0x2f6b62], [bx(0.76, 1.42, 0.05, -1.75, 0.73, -3.75), 0xf2e2c4], [bx(0.62, 0.66, 0.05, -2.62, 1.12, -3.75), 0xf2e2c4], [bx(0.62, 0.66, 0.05, -0.88, 1.12, -3.75), 0xf2e2c4], [bx(2.9, 0.12, 0.8, -1.75, 0.06, -3.45), 0x9a6a40], [bx(0.3, 1.1, 0.3, -0.85, 2.75, -5.0), 0x8a8078], [cy(0.035, 0.035, 0.05, -1.55, 0.7, -3.68), 0xf0c040]], 0.7);
  for (const x of [-2.62, -0.88]) { add(new THREE.PlaneGeometry(0.5, 0.54), lit, x, 1.12, -3.72, g, false); M(g, [[bx(0.03, 0.56, 0.02, x, 1.12, -3.71), 0xf2e2c4], [bx(0.52, 0.03, 0.02, x, 1.12, -3.71), 0xf2e2c4]], 0.7); }
  sign(g, 0.62, 0.62, 400, (c, w) => { heart2(c, w / 2, w * 0.46, 130, '#f2e2c4'); }, -1.75, 2.36, -3.73);
  // the dock
  const dk = []; for (let i = 0; i < 13; i++) dk.push([bx(0.95, 0.06, 0.2, 1.25, 0.22, -4.3 - i * 0.24), i % 2 ? 0xb08050 : 0xa07044]); for (const z of [-4.4, -5.8, -7.1]) for (const s of [-1, 1]) dk.push([cy(0.05, 0.05, 0.6, 1.25 + s * 0.5, 0.28, z, 8), 0x7a5434]); M(g, dk, 0.85);
  for (const [x, z, s] of [[-3.9, -4.8, 1.15], [-4.9, -3.4, 1.35], [3.3, -4.9, 1.1], [4.3, -3.8, 1.4], [2.7, -5.6, 0.8], [-3.3, -6.2, 1.2], [5.4, -2.2, 1.3], [-5.6, -1.6, 1.4]]) pine(g, x, z, s);
  balls(g, Array.from({ length: 60 }, (_, i) => { const x = (hash(i) - 0.5) * 8; return [x, 0.07, -3.0 + (hash(i * 3) - 0.5) * 1.1, 0.03 + 0.02 * hash(i), [0xffffff, 0xffd84a, 0xff9fc0, 0xa878d8][i % 4]]; }), 0);
  return g; }
lakeWorld('lake', { sky: ['#4f9fdc', '#9fd4f0', '#fdf0d4'] });
lakeWorld('dusk', { sky: ['#4a4f9a', '#d87a90', '#ffc48a'], cloud: 'rgba(255,190,170,0.6)', disc: [1020, 700, 44, 'rgba(255,236,170,0.95)'], hills: ['#7a6a94', '#5a5a80'], woods: ['#3f5264', '#465a6c', '#36485a'], ground: ['#6f8048', '#7f9052', '#5f7040'], wa: '#f0a088', wb: '#7a6aa8', hemi: [0xffd8d0, 0x6a6070, 0.52], sun: [0xffb070, 0.5, [4, 3, -2]], key: 0xffd0a0, kI: 0.85 });
lakeWorld('night', { night: 1, sky: ['#141a44', '#2a3570', '#5a5a9a'], stars: true, cloud: 'rgba(90,100,160,0.35)', disc: [1100, 520, 40, 'rgba(255,250,225,0.95)'], hills: ['#2a3564', '#222c54'], woods: ['#1c3044', '#22384c', '#182a3c'], ground: ['#33503f', '#3d5c48', '#2b4536'], wa: '#5a70b0', wb: '#263470', hemi: [0x98a8f0, 0x33445a, 0.5], sun: [0xa8b8ff, 0.35, [3, 5, 2]], key: 0xc8d0ff, kI: 0.72 });

// ---------- 2. inside the cabin ----------
const cabG = indoor('cabin', { h: 3.2, rep: 1.4, wall: logs, floor: planks([150, 98, 58], '#4a2a14'), hemi: [0xffe8cc, 0x7a5030, 0.55], sun: [0xffdca8, 0.35, [3, 4, 5]], key: 0xffe0b8, kI: 0.92, ceil: 0x9a683c });
const flames = [];
{ const g = cabG; const st = []; for (let r = 0; r < 9; r++) for (let k = 0; k < 5; k++) { const w = 0.3, x = 1.95 + (k - 2) * w + (r % 2) * 0.1 - 0.05, y = 0.16 + r * 0.31; if (Math.abs(x - 1.95) < 0.36 && y < 0.75) continue; st.push([bx(w * 0.94, 0.28, 0.42 + 0.06 * hash(r * 5 + k), x, y, -3.2), [0x9a948c, 0x858078, 0xaaa49a][(r * 3 + k) % 3]]); } M(g, st, 0.9);
  add(rbox(1.75, 0.12, 0.6, 0.03), mat(0x7a4a28, 0.6), 1.95, 1.12, -3.12, g); add(new THREE.PlaneGeometry(0.8, 0.8), mat(0x1a100c, 1), 1.95, 0.42, -3.16, g, false);
  M(g, [[cy(0.06, 0.06, 0.6, 0, 0, 0, 8).rotateZ(1.4).translate(1.95, 0.12, -3.0), 0x5a3a20], [cy(0.06, 0.06, 0.6, 0, 0, 0, 8).rotateZ(1.75).translate(1.95, 0.2, -2.98), 0x6b4626]], 0.9);
  for (let i = 0; i < 5; i++) { const m = add(new THREE.ConeGeometry(0.1, 0.42, 9), glow(2.4, 1.1 - 0.12 * i, 0.25), 1.7 + i * 0.125, 0.4, -3.0, g, false); flames.push(m); }
  for (const x of [-0.6, 0.55]) M(g, [[cy(0.05, 0.04, 0.16, 1.95 + x, 1.26, -3.08), 0xf4e6d0]], 0.5);
  // window onto the lake
  sign(g, 1.3, 1.05, 700, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#6fb8e8'); s.addColorStop(0.55, '#d8f0f4'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = '#4a8a5a'; for (let i = 0; i < 16; i++) { const x = i * 48; c.beginPath(); c.moveTo(x - 40, h * 0.62); c.lineTo(x, h * (0.3 + 0.12 * hash(i))); c.lineTo(x + 40, h * 0.62); c.fill(); } c.fillStyle = '#4fa8cc'; c.fillRect(0, h * 0.6, w, h * 0.4); }, -0.35, 1.78, -3.37).material = new THREE.MeshBasicMaterial({ map: g.children.at(-1).material.map, color: new THREE.Color(0.86, 0.86, 0.86) });
  M(g, [[bx(1.46, 0.09, 0.09, -0.35, 2.33, -3.34), 0xf2e2c4], [bx(1.52, 0.1, 0.16, -0.35, 1.22, -3.32), 0xf2e2c4], [bx(0.09, 1.2, 0.09, -1.03, 1.78, -3.34), 0xf2e2c4], [bx(0.09, 1.2, 0.09, 0.33, 1.78, -3.34), 0xf2e2c4], [bx(0.05, 1.1, 0.05, -0.35, 1.78, -3.35), 0xf2e2c4]], 0.6);
  for (const s of [-1, 1]) add(rbox(0.3, 1.35, 0.08, 0.04), mat(0xc8453a, 0.9), -0.35 + s * 0.8, 1.76, -3.28, g);
  // sofa under the window
  add(rbox(2.0, 0.34, 0.7, 0.1), mat(0x3f7f86, 0.85), -0.45, 0.32, -2.85, g); add(rbox(2.0, 0.62, 0.24, 0.1), mat(0x37727a, 0.85), -0.45, 0.66, -3.1, g); for (const s of [-1, 1]) add(rbox(0.24, 0.5, 0.74, 0.09), mat(0x37727a, 0.85), -0.45 + s * 1.05, 0.42, -2.83, g);
  for (const [x, c] of [[-1.1, 0xf0b23a], [0.2, 0xe86a5a]]) { const p = add(rbox(0.36, 0.36, 0.14, 0.06), mat(c, 0.9), x, 0.66, -2.82, g); p.rotation.set(-0.25, 0, 0.2); }
  add(new THREE.CylinderGeometry(1.35, 1.35, 0.02, 48), mat(0xb8453a, 0.95), 0, 0.012, -1.5, g); add(new THREE.CylinderGeometry(1.1, 1.1, 0.024, 48), mat(0xf0dcb8, 0.95), 0, 0.013, -1.5, g); add(new THREE.CylinderGeometry(0.85, 0.85, 0.028, 48), mat(0x3f7f86, 0.95), 0, 0.014, -1.5, g);
  add(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 10), mat(0x5a3a20, 0.6), -2.2, 0.75, -2.9, g); add(new THREE.CylinderGeometry(0.17, 0.28, 0.32, 24, 1, true), mat(0xffd9a0, 0.7, 0, { side: THREE.DoubleSide, emissive: 0xffb050, emissiveIntensity: 0.8 }), -2.2, 1.6, -2.9, g, false);
  sign(g, 0.6, 0.6, 400, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 30, '#6a3d20'); rr(c, 34, 34, w - 68, h - 68, 10, '#bfe0ea'); c.fillStyle = '#6f9a92'; c.beginPath(); c.moveTo(34, 280); c.lineTo(150, 130); c.lineTo(230, 240); c.lineTo(290, 170); c.lineTo(366, 280); c.fill(); c.fillStyle = '#4fa8cc'; c.fillRect(34, 278, w - 68, 88); }, -2.2, 2.35, -3.36); }

// ---------- 3. home, a year earlier ----------
const homeG = indoor('home', { h: 3.2, wall: panel('#8fc0b4', '#f4e8d4', '#ffffff'), floor: planks([196, 150, 104], '#7a5434'), hemi: [0xfff4e4, 0x9a8468, 0.55], sun: [0xffe4b8, 0.4, [3, 5, 5]], key: 0xffe8cc, kI: 0.85 });
{ const g = homeG; M(g, [[bx(1.7, 0.07, 0.62, 0, 0.72, -1.62), 0xd89a5a], [bx(0.08, 0.7, 0.5, -0.76, 0.35, -1.62), 0xb87a40], [bx(0.08, 0.7, 0.5, 0.76, 0.35, -1.62), 0xb87a40], [bx(1.5, 0.12, 0.03, 0, 0.62, -1.36), 0xb87a40]], 0.5);
  add(rbox(1.2, 0.05, 0.28, 0.01), mat(0xd89a5a, 0.6), 1.9, 1.45, -3.22, g); for (let i = 0; i < 8; i++) add(rbox(0.08, 0.26 + 0.08 * hash(i), 0.18, 0.01), mat([0xe86a5a, 0x3f7f86, 0xf0b23a, 0xf4e6d0][i % 4], 0.7), 1.45 + i * 0.1, 1.62, -3.22, g); posy(g, 2.35, 1.5, -3.2, 1.2);
  M(g, [[cy(0.16, 0.12, 0.3, -2.1, 0.15, -2.9, 20), 0xe8785a]], 0.6); balls(g, Array.from({ length: 30 }, (_, i) => { const a = i * 2.4, r = 0.1 + 0.2 * hash(i); return [-2.1 + Math.cos(a) * r, 0.55 + 0.9 * hash(i * 3), -2.9 + Math.sin(a) * r, 0.1, [0x3f8a4a, 0x54a35a, 0x2f7040][i % 3], 0.7, 1.5, 0.7]; }), 1); }
const MON = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
add(rbox(1.02, 0.98, 0.05, 0.02), mat(0x8a5a34, 0.6), 0, 2.02, -3.37, homeG);
const yearB = mkBoard(homeG, 0.92, 0.88, 900, (c, w, h, n) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 210, 0, '#e8503e'); txt(c, 'SAVING', w / 2, 112, 140, '#fff'); for (let i = 0; i < 12; i++) { const x = 120 + (i % 4) * 220, y = 330 + Math.floor(i / 4) * 200; txt(c, MON[i], x, y, 78, '#33404a'); if (i < n) { c.strokeStyle = '#1fae4a'; c.lineWidth = 22; c.beginPath(); c.moveTo(x - 60, y); c.lineTo(x - 14, y + 46); c.lineTo(x + 70, y - 52); c.stroke(); } } }); yearB.m.position.set(0, 2.02, -3.33);
// the jar
const coinM = mat(0xf0b428, 0.28, 0.4), coinG = new THREE.CylinderGeometry(0.045, 0.045, 0.012, 18); const jarCoins = [];
{ const g = dyn('jar'); add(new THREE.CylinderGeometry(0.2, 0.2, 0.44, 32, 1, true), new THREE.MeshPhysicalMaterial({ color: 0xdff4ff, roughness: 0.05, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }), 0, 0.24, 0, g, false); add(new THREE.TorusGeometry(0.19, 0.018, 10, 36), mat(0xdff4ff, 0.1, 0, { transparent: true, opacity: 0.7 }), 0, 0.46, 0, g, false).rotation.x = Math.PI / 2;
  for (let i = 0; i < 120; i++) { const a = hash(i * 3) * 6.28, r = Math.sqrt(hash(i * 7)) * 0.145, m = add(coinG, coinM, Math.cos(a) * r, 0.03 + i / 120 * 0.36, Math.sin(a) * r, g); m.rotation.set((hash(i) - 0.5) * 1.4, 0, (hash(i * 5) - 0.5) * 1.4); m.userData.y = m.position.y; jarCoins.push(m); }
  sign(g, 0.3, 0.15, 600, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 30, '#fffaf0'); c.lineWidth = 12; c.strokeStyle = '#33404a'; c.stroke(); txt(c, 'HOLIDAY', w / 2, h / 2 + 6, 122, '#e8503e'); }, 0, 0.23, 0.215); }
function jar(t, x, y, z, s, k) { show('jar', x, y, z, s); const n = k * 120; jarCoins.forEach((m, i) => { const q = clamp(n - i + 1); m.visible = q > 0; m.position.y = m.userData.y + 0.5 * (1 - q); }); }

// ---------- 4. the road ----------
const roadG = outdoor('road', { ...lakeO, sky: ['#4f9fdc', '#9fd4f0', '#fdf0d4'] }), stripes = [], passers = [];
{ const g = roadG; const r = add(new THREE.PlaneGeometry(3.6, 26), mat(0x5a5d68, 0.9), 0, 0.012, 0, g); r.rotation.x = -Math.PI / 2; r.castShadow = false; for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.09, 0.02, 26), mat(0xf4f0e4, 0.8), s * 1.6, 0.02, 0, g, false); for (let i = 0; i < 12; i++) stripes.push(add(new THREE.BoxGeometry(0.12, 0.02, 0.9), mat(0xffd84a, 0.8), 0, 0.022, 0, g, false)); for (let i = 0; i < 14; i++) { const p = new THREE.Group(); g.add(p); pine(p, 0, 0, 0.9 + 0.5 * hash(i)); p.position.x = (i % 2 ? 1 : -1) * (2.7 + 1.5 * hash(i * 3)); passers.push(p); } }
function drive(t) { const v = 5; stripes.forEach((m, i) => { m.position.z = 5 - ((i * 1.6 + t * v) % 17); }); passers.forEach((p, i) => { p.position.z = 3 - ((i * 1.1 + t * v) % 14.5); }); }
{ const g = dyn('van'), red = mat(0xe0533c, 0.3, 0.1), cream = mat(0xfff0d8, 0.4); add(rbox(2.0, 0.52, 0.5, 0.14), red, 0, 0.62, 0, g); add(rbox(1.96, 0.2, 0.42, 0.08), cream, 0, 0.86, -0.02, g); add(rbox(2.06, 0.16, 0.2, 0.06), mat(0xc8ccd6, 0.25, 0.4), 0, 0.36, 0.2, g);
  add(rbox(2.0, 0.16, 2.4, 0.07), cream, 0, 1.98, -1.25, g); for (const s of [-1, 1]) { const p = add(rbox(0.09, 1.1, 0.1, 0.03), red, s * 0.94, 1.45, -0.12, g); p.rotation.x = -0.06; add(rbox(0.09, 1.1, 0.1, 0.03), red, s * 0.94, 1.45, -2.3, g); add(new THREE.SphereGeometry(0.13, 24, 16), glow(1.7, 1.5, 1.0), s * 0.74, 0.64, 0.2, g, false).scale.z = 0.5; add(new THREE.TorusGeometry(0.135, 0.02, 10, 30), mat(0xc8ccd6, 0.25, 0.4), s * 0.74, 0.64, 0.25, g); add(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 26), mat(0x22242c, 0.8), s * 0.8, 0.27, -0.05, g).rotation.z = Math.PI / 2; add(rbox(0.08, 0.5, 2.3, 0.03), red, s * 0.97, 0.75, -1.2, g); }
  M(g, [[bx(0.9, 0.04, 0.03, 0, 0.7, 0.25), 0x3a2024], [bx(0.9, 0.04, 0.03, 0, 0.62, 0.25), 0x3a2024], [bx(0.9, 0.04, 0.03, 0, 0.54, 0.25), 0x3a2024], [bx(1.9, 1.2, 0.05, 0, 1.3, -2.36), 0x8a3a30]], 0.6); sign(g, 0.5, 0.15, 600, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 26, '#fffaf0'); txt(c, 'TAXI ME', w / 2, h / 2 + 6, 118, '#2a3a6a'); }, 0, 0.36, 0.31);
  for (let i = 0; i < 6; i++) { const m = add(rbox(0.3 + 0.2 * hash(i), 0.24 + 0.1 * hash(i * 3), 0.35, 0.04), mat([0x7a4ac8, 0xf0b23a, 0x3fa89a, 0xe86a9a][i % 4], 0.6), -0.72 + i * 0.29, 2.2, -0.8, g); m.rotation.z = (hash(i * 7) - 0.5) * 0.2; }
  add(new THREE.TorusGeometry(0.2, 0.025, 10, 34), mat(0x22242c, 0.6), -0.42, 0.98, -0.22, g).rotation.x = -0.4; }

// ---------- 5. the hotel ----------
const hotG = indoor('hotel', { h: 3.2, wall: panel('#4a5a94', '#38447a', '#c8a858'), floor: (c, w, h) => { c.fillStyle = '#7a3a4a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 64; i++) { c.fillStyle = i % 2 ? '#8a4656' : '#c8a050'; c.beginPath(); c.arc((i % 8) * 128 + 64, Math.floor(i / 8) * 128 + 64, i % 2 ? 40 : 14, 0, 7); c.fill(); } }, fr: 0.95, hemi: [0xb8c4ff, 0x5a4a60, 0.55], sun: [0x98a8ff, 0.25, [-3, 4, 4]], key: 0xffe0b8, kI: 0.95, ceil: 0x38447a });
{ const g = hotG; add(rbox(1.7, 1.15, 0.12, 0.08), mat(0xb88a3a, 0.5, 0.1), 0, 0.85, -3.3, g); add(rbox(1.5, 0.95, 0.1, 0.1), mat(0x8a3a4e, 0.85), 0, 0.86, -3.24, g); add(rbox(1.55, 0.42, 2.0, 0.1), mat(0xfaf6ee, 0.9), 0, 0.3, -2.3, g); add(rbox(1.62, 0.2, 1.4, 0.09), mat(0x3f7f9a, 0.9), 0, 0.5, -1.95, g); add(rbox(1.62, 0.1, 0.3, 0.05), mat(0xfaf6ee, 0.9), 0, 0.6, -2.58, g); for (const s of [-1, 1]) add(rbox(0.6, 0.34, 0.18, 0.08), mat(0xfffdf6, 0.9), s * 0.38, 0.72, -3.1, g).rotation.x = -0.3;
  for (const s of [-1, 1]) { add(rbox(0.42, 0.52, 0.4, 0.03), mat(0x7a4a28, 0.5), s * 1.2, 0.26, -3.1, g); add(new THREE.CylinderGeometry(0.03, 0.05, 0.24, 14), mat(0xd8a848, 0.3, 0.4), s * 1.2, 0.64, -3.1, g); add(new THREE.CylinderGeometry(0.1, 0.17, 0.2, 24, 1, true), mat(0xffe0a8, 0.7, 0, { side: THREE.DoubleSide, emissive: 0xffb858, emissiveIntensity: 1.0 }), s * 1.2, 0.85, -3.1, g, false); }
  sign(g, 1.15, 0.85, 700, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#1a2050'); s.addColorStop(1, '#5a4a8a'); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = '#fff'; c.fillRect(hash(i) * w, hash(i * 3) * h * 0.7, 3, 3); } c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(w * 0.75, h * 0.28, 46, 0, 7); c.fill(); c.fillStyle = '#182a3c'; for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(i * 56 - 50, h); c.lineTo(i * 56, h * (0.55 + 0.2 * hash(i))); c.lineTo(i * 56 + 50, h); c.fill(); } }, 1.85, 1.95, -3.36).material = new THREE.MeshBasicMaterial({ map: g.children.at(-1).material.map });
  M(g, [[bx(1.3, 0.08, 0.08, 1.85, 2.42, -3.33), 0xc8a858], [bx(1.3, 0.08, 0.1, 1.85, 1.5, -3.33), 0xc8a858], [bx(0.08, 1.0, 0.08, 1.24, 1.95, -3.33), 0xc8a858], [bx(0.08, 1.0, 0.08, 2.46, 1.95, -3.33), 0xc8a858]], 0.5);
  const n = sign(g, 1.25, 0.34, 1000, (c, w, h) => { c.lineJoin = 'round'; c.font = '900 150px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 32; c.strokeStyle = '#7a1840'; c.strokeText('ROOM FOR 1', w / 2, h / 2 + 6); c.fillStyle = '#ffe0ec'; c.fillText('ROOM FOR 1', w / 2, h / 2 + 6); }, 0, 2.2, -3.34); n.material = new THREE.MeshBasicMaterial({ map: n.material.map, alphaTest: 0.4, color: new THREE.Color(1.3, 1.0, 1.1) }); }

// ---------- things that come and go ----------
const caseG = (name, col, dk) => { const g = dyn(name); add(rbox(0.46, 0.58, 0.2, 0.06), mat(col, 0.5), 0, 0.35, 0, g); for (const x of [-0.12, 0.12]) add(rbox(0.035, 0.59, 0.21, 0.01), mat(dk, 0.6), x, 0.35, 0, g); add(new THREE.TorusGeometry(0.08, 0.015, 8, 20, Math.PI), mat(0x2a2a30, 0.5), 0, 0.64, 0, g); for (const x of [-0.16, 0.16]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 14), mat(0x2a2a30, 0.5), x, 0.035, 0, g).rotation.x = Math.PI / 2; };
caseG('caseA', 0x2f6fe0, 0x1f4fae); caseG('caseB', 0xd9207c, 0x961458);
{ const g = dyn('pile'); [[-0.35, 0, 0.5, 0.62, 0xf0b23a], [0.2, 0, 0.62, 0.42, 0x7a4ac8], [-0.3, 0.62, 0.62, 0.34, 0x3fa89a], [0.28, 0.42, 0.5, 0.5, 0xe86a5a], [0, 0.96, 0.52, 0.32, 0x5a86c8]].forEach(([x, y, w, h, c], i) => { const m = add(rbox(w, h, 0.3, 0.05), mat(c, 0.55), x, y + h / 2, (i % 2) * 0.05, g); m.rotation.z = (hash(i * 3) - 0.5) * 0.12; add(rbox(0.05, h * 1.01, 0.31, 0.01), mat(0x2a2430, 0.6), x, y + h / 2, (i % 2) * 0.05, g); }); }
{ const g = dyn('lap'); add(rbox(0.44, 0.02, 0.28, 0.008), mat(0x8a92a4, 0.35, 0.3), 0, 0.01, 0, g); const s = new THREE.Group(); s.position.set(0, 0.02, -0.13); s.rotation.x = -0.28; g.add(s); add(rbox(0.44, 0.29, 0.014, 0.006), mat(0x9aa2b4, 0.35, 0.3), 0, 0.145, 0, s); add(new THREE.PlaneGeometry(0.4, 0.25), new THREE.MeshBasicMaterial({ map: canvasTex(400, 250, (c, w, h) => { c.fillStyle = '#e9eef6'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 52, 0, '#d8303e'); txt(c, 'WORK', w / 2, 150, 110, '#33404a'); }) }), 0, 0.145, 0.009, s, false); }
const splashes = Array.from({ length: 18 }, (_, i) => { const m = add(new THREE.SphereGeometry(0.05 + 0.04 * hash(i), 10, 8), mat(0xd8f2ff, 0.2, 0, { emissive: 0x9ad4f0, emissiveIntensity: 0.4 }), 0, 0, 0, scene, false); m.visible = false; return m; });
const hearts = Array.from({ length: 9 }, () => { const m = add(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (c) => { heart2(c, 64, 62, 46, '#fff'); heart2(c, 64, 62, 38, '#ff4f86'); }), alphaTest: 0.4 }), 0, 0, 0, scene, false); m.visible = false; return m; });
// macro boards
const bd = (name, w, h, px, draw, frame, glowing, back = 0x23242c) => { const g = dyn(name); add(rbox(w + frame, h + frame, 0.05, Math.min(0.06, frame)), mat(back, 0.5), 0, 0, -0.03, g); return mkBoard(g, w, h, px, draw, glowing); };
const planB = bd('plan', 0.8, 0.84, 900, (c, w, h, a) => { c.fillStyle = '#cfe8b8'; c.fillRect(0, 0, w, h); c.fillStyle = '#5fb4d4'; c.beginPath(); c.ellipse(640, 640, 240, 170, 0.2, 0, 7); c.fill(); for (let i = 0; i < 22; i++) { const x = hash(i) * w, y = 240 + hash(i * 3) * 660; if (Math.hypot(x - 640, y - 640) < 270 || x < 330 && y > 500) continue; c.fillStyle = '#4a8a5a'; c.beginPath(); c.moveTo(x - 30, y + 30); c.lineTo(x, y - 40); c.lineTo(x + 30, y + 30); c.fill(); } rr(c, 0, 0, w, 190, 0, '#e8503e'); txt(c, 'OUR WEEK', w / 2, 100, 148, '#fff');
  c.lineWidth = 26; c.strokeStyle = '#fff'; const P0 = [[130, 800], [330, 720], [250, 500], [430, 380], [590, 420]]; c.setLineDash([1100 * a, 9999]); c.beginPath(); c.moveTo(...P0[0]); for (let i = 1; i < 5; i++) c.lineTo(...P0[i]); c.stroke(); c.setLineDash([]); c.fillStyle = '#e8503e'; c.beginPath(); c.arc(130, 800, 34, 0, 7); c.fill(); if (a > 0.92) { c.fillStyle = '#8a5530'; c.fillRect(570, 370, 150, 110); c.fillStyle = '#b8453a'; c.beginPath(); c.moveTo(540, 376); c.lineTo(645, 280); c.lineTo(750, 376); c.fill(); heart2(c, 645, 424, 34, '#ffe0c0'); } }, 0.05, false, 0x8a5a34);
const bookB = bd('book', 0.8, 0.9, 900, (c, w, h, a, n) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 190, 0, '#3f7f86'); txt(c, 'BOOKING', w / 2, 102, 150, '#fff'); [['LAKE CABIN', '7 NIGHTS'], ['GUESTS', n > 1 ? '6' : '2'], ['PAID BY', 'ME']].forEach(([x, y], i) => { txt(c, x, 60, 310 + i * 150, 58, '#33404a', 900, 'left'); txt(c, y, 840, 310 + i * 150, i === 1 ? 150 : 58, i === 1 && n > 1 ? '#e0142a' : '#3f7f86', 900, 'right'); }); for (let i = 0; i < 2; i++) { c.fillStyle = '#d8d0c0'; c.fillRect(60, 760 + i * 70, 420 + 200 * hash(i), 24); } stampOn(c, w / 2, n > 1 ? 820 : 720, n > 1 ? 'NOT THIS!' : 'PAID', n > 1 ? 130 : 210, n > 1 ? '#e0142a' : '#1f9a44', a); }, 0.05, false, 0x8a5a34);
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const weekB = bd('week', 0.84, 0.84, 900, (c, w, h, mode, a) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 170, 0, '#e8503e'); txt(c, mode === 'one' ? 'US TIME' : 'DAY 3', w / 2, 92, 136, '#fff'); for (let i = 0; i < 7; i++) { const x = i < 4 ? 30 + i * 213 : 137 + (i - 4) * 213, y = i < 4 ? 200 : 540; rr(c, x, y, 200, 310, 22, '#e4f0ea'); txt(c, DAYS[i], x + 100, y + 58, 72, '#33404a'); if (mode === 'one') { heart2(c, x + 100, y + 190, 52, '#ff6a94'); if (i === 2 && a > 0) { const z = backOut(clamp(a)); c.save(); c.translate(x + 100, y + 200); c.scale(z, z); rr(c, -104, -84, 208, 168, 18, '#ffd21f'); c.lineWidth = 9; c.strokeStyle = '#33404a'; c.stroke(); txt(c, 'PARENTS', 0, -30, 42, '#33404a'); txt(c, '1 PM-5 PM', 0, 28, 36, '#33404a'); c.restore(); } } else { if (i < 3) { face2(c, ['mom', 'dad', 'bro'][i], x + 100, y + 190, 190, { expr: 'laugh' }); const k = clamp(a * 3 - i); if (k > 0) { c.strokeStyle = '#e0142a'; c.lineWidth = 26; c.beginPath(); c.moveTo(x + 24, y + 100); c.lineTo(x + 24 + 152 * k, y + 100 + 190 * k); c.moveTo(x + 176, y + 100); c.lineTo(x + 176 - 152 * k, y + 100 + 190 * k); c.stroke(); } } else heart2(c, x + 100, y + 190, 44, '#e8c8cc'); } } }, 0.05, false, 0x8a5a34);
const PL = [['HIKE', '#1f9a44'], ['SPA', '#c8408a'], ['MUSEUM', '#7a4ac8'], ['BINGO', '#e8803a'], ['HIKE?', '#1f9a44']];
const momB = bd('momplan', 0.86, 0.7, 900, (c, w, h, n) => { c.fillStyle = '#2f4a40'; c.fillRect(0, 0, w, h); grain(c, w, h, 900, '255,255,255', 0.1, 4); txt(c, "TODAY'S PLAN", w / 2, 110, 104, '#fff'); for (let i = 0; i < n; i++) { const x = 170 + (i % 2) * 500, y = 260 + Math.floor(i / 2) * 90; txt(c, PL[i][0], x, y, 60, 'rgba(255,255,255,0.4)'); c.strokeStyle = '#ff6a5a'; c.lineWidth = 12; c.beginPath(); c.moveTo(x - 130, y + 8); c.lineTo(x + 130, y - 10); c.stroke(); } txt(c, PL[n][0], w / 2, 560, 190, '#ffe27a'); }, 0.06, false, 0x9a6a40);
const usB = bd('usplan', 0.8, 0.84, 900, (c, w, h, a) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 190, 0, '#e8503e'); txt(c, 'THE PLAN', w / 2, 102, 148, '#fff'); face2(c, 'him', 260, 460, 400, { expr: 'grin' }); face2(c, 'her', 640, 460, 400, { expr: 'happy' }); heart2(c, 450, 420, 60, '#ff4f86'); stampOn(c, w / 2, 780, 'JUST US TWO', 104, '#e0142a', a, -0.06); }, 0.05, false, 0x8a5a34);
const phB = bd('phone', 0.56, 1.0, 620, (c, w, h, mode, a) => { c.fillStyle = '#dfe8f4'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 150, 0, '#3f7f86'); txt(c, 'FAMILY CHAT', w / 2, 86, 66, '#fff'); const B = mode === 'inv' ? [['me', 'COME WITH US!', 0], ['mom', 'ALL WEEK?', 1], ['me', 'SURE! \u2665', 2], ['bro', 'FREE HOLIDAY!', 3]] : [['me', 'HE ABANDONED', 0], ['me', 'ME ON VACATION', 0.6], ['mom', 'WHAT?!', 1.6], ['bro', 'CONTROLLING.', 2.4], ['dad', 'UNGRATEFUL!', 3.2]]; let y = 190; B.forEach(([who, s, o]) => { const k = clamp((a * 4 - o) / 0.35), me = who === 'me'; if (k > 0) { const z = backOut(k), bw = 420, x = me ? w - bw - 20 : 110; c.save(); c.translate(x + bw / 2, y + 55); c.scale(z, z); rr(c, -bw / 2, -55, bw, 110, 40, me ? '#ff8fc0' : '#fff'); c.font = '900 50px Montserrat'; const f = Math.min(50, 50 * 380 / c.measureText(s).width); txt(c, s, 0, 4, f, me ? '#fff' : '#22304a'); c.restore(); if (!me) face2(c, who, 58, y + 55, 100, { expr: mode === 'inv' ? 'laugh' : 'angry' }); } y += mode === 'inv' ? 190 : 165; }); }, 0.05, true);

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
const HD = 1.36, ZL = -1.95;      // the duo's head centre; the line people stand on
const C = (x, y, z, d0, d1, dx = 0.12, fov = 45, up = 0.24) => ({ a: V(x - dx * 1.6, y + up, z + d0), b: V(x + dx * 0.7, y + up * 0.7, z + d1), look: V(x, y, z), fov, focus: V(x, y + 0.08, z), ap: 0.006 });      // look at a point, drift from d0 to d1 away
const D = (x, y) => typeof x === 'function' ? x : () => x; void D;
const FAM = (f, x = [-0.84, -0.3, 0.3, 0.84], z = [-2.3, -2.05, -2.05, -2.3], y) => ['bro', 'dad', 'mom', 'gf'].map((id, i) => P(id, x[i], f(i, id), z[i], y ? y(i) : 0));
const party = (i) => ({ expr: 'laugh', arms: ['up', 'dance', 'clap', 'wave'][i], gaze: [1, 0, 0, -1][i], bob: true });
const hop = (a, h = 0.9) => (tl, t) => -h * (1 - backOut(seg(t, a, a + 0.26)));      // comes up from below the frame edge
const TOTAL = 64.2;

const SHOTS = [
  // ================= HOOK
  // "I saved money for an entire year"
  S(0, 'home', null, C(-0.02, 1.34, -2.1, 3.15, 2.8, 0.14, 46, 0.2), [P('himKnit', -0.41, (tl, t) => ({ expr: t < 0.8 ? 'grin' : 'happy', gaze: 1, gazeY: 0.5, arms: 'give', bob: true }), -2.15)], { fx: (t) => { yearB.set(Math.min(12, Math.floor(seg(t, 0.1, 1.55) * 12.6))); jar(t, 0.3, 0.755, -1.62, 1.35, 0.12 + 0.88 * seg(t, 0, 1.6)); } }),
  // "to take my wife on vacation,"
  S(1.64, 'lake', 'push', C(0, 1.3, ZL, 2.9, 2.35, -0.14), [P('himShirt', -0.41, { expr: 'happy', gaze: 1, arms: 'up', bob: true }, ZL), P('herFloral', 0.41, { expr: 'happy', gaze: -1, arms: 'clap', bob: true }, ZL)], { fx: (t) => { show('caseA', -0.95, 0, -2.2, 1); show('caseB', 0.98, 0, -2.2, 1); love(t, 1.75, 0, 1.75, -2.0); } }),
  // "but her family somehow managed"  - the van rolls in
  S(3.0, 'lake', 'whip 1', C(0.02, 1.2, -1.9, 3.6, 3.1, 0.12, 48, 0.3), [P('himShirt', -0.38, (tl, t) => ({ expr: t < 3.5 ? 'confused' : 'shock', gaze: 1, arms: t < 3.5 ? 'down' : 'cheeks' }), -1.55), P('bro', 0.3, (tl, t) => ({ expr: 'laugh', arms: 'up', gaze: -1, bob: true }), -2.95, (tl) => 0.35), P('mom', 0.85, { expr: 'grin', arms: 'wave', gaze: -1 }, -2.95, () => 0.35)], { fx: (t) => { const k = easeOut(seg(t, 2.9, 3.6)); show('van', 0.62 + 2.4 * (1 - k), 0, -2.55, 0.98, 0, 0.03 * spring(t, 3.55, 5, 7)); } }),
  // "to turn it into their own holiday."  - big beat
  S(4.42, 'lake', 'zoom', C(0, 1.42, -2.0, 4.8, 4.25, 0.16, 48, 0.24), [...FAM(party, [-0.76, -0.31, 0.31, 0.76], [-1.9, -1.75, -1.75, -1.9]), P('himShirt', 0, (tl, t) => ({ expr: 'full0', arms: 'down', gaze: 0 }), -2.35, 0.34)], { confetti: [4.9, 0, 1.6, -1.9], fx: (t) => { const k = seg(t, 4.84, 4.92), a = 0.06 * Math.sin(t * 2); if (t < 4.88) show('ours', 0, 2.22, -2.2, 1 - 0.3 * k, a); else show('theirs', 0, 2.22, -2.2, pop(t, 4.86), a, -0.04); show('pile', -1.35, 0, -2.5, 1.1); } }),
  // ================= BUILD
  // "My wife and I had planned"
  S(6.03, 'home', 'pull', C(0, 1.3, -2.1, 2.9, 2.4), [P('himKnit', -0.41, { expr: 'grin', gaze: 1, gazeY: 1, arms: 'point', bob: true }, -2.15), P('her', 0.41, { expr: 'happy', gaze: -1, gazeY: 1, arms: 'clap', bob: true }, -2.15)], { fx: () => { yearB.set(12); planB.set(0); show('plan', 0, 0.95, -1.6, 0.52); jar(9, -0.55, 0.755, -1.55, 0.7, 1); } }),
  // "a peaceful week away at a cabin near a lake."
  S(7.02, 'home', 'push', C(0, 1.24, -1.5, 2.15, 1.88, 0.05, 46, 0.12), [], { fx: (t) => { planB.set(seg(t, 7.15, 8.5)); show('plan', 0, 1.36, -1.5, 1, 0.05 * Math.sin(t)); } }),
  // "No work,"  - straight into the lake
  S(9.02, 'lake', 'pull', C(-0.05, 1.3, ZL, 2.5, 2.1, 0.1), [P('himShirt', -0.18, (tl, t) => ({ expr: t < 9.3 ? 'smug' : 'happy', gaze: 0.8, arms: t < 9.28 ? 'give' : 'up', shades: 1 }), ZL)], { fx: (t) => { const q = clamp((t - 9.2) / 0.5); show('lap', lerp(0.22, 0.75, q), lerp(1.05, 0.1, q) + 1.3 * q * (1 - q) * 2, lerp(-1.85, -5.6, q), q < 1 ? 1.15 : 0, q * 9, q * 5); splash(t, 9.7, 0.75, 0.1, -5.6); } }),
  // "no responsibilities,"
  S(9.76, 'lake', 'whip 1', C(0.05, 1.32, ZL, 2.5, 2.1, 0.1), [P('herFloral', 0.12, (tl, t) => ({ expr: 'laugh', gaze: 0, arms: 'dance', shades: 1, bob: true }), ZL)], { stars: [0.12, 1.5, -2.05, 9.95] }),
  // "just the two of us."
  S(10.84, 'dusk', 'push', C(0, 1.34, ZL, 2.7, 2.2, 0.1, 43), [P('himShirt', -0.3, { expr: 'smug', gaze: 1, arms: 'down' }, ZL), P('herFloral', 0.3, { expr: 'neutral', gaze: -1, arms: 'down' }, ZL - 0.02)], { fx: (t) => love(t, 10.95, 0, 1.75, -2.1) }),
  // "Everything was booked and paid for"
  S(11.92, 'home', 'push', C(0, 1.2, -1.5, 2.15, 1.88, 0.05, 46, 0.12), [], { stampT: 12.92, fx: (t) => { bookB.set(seg(t, 12.88, 12.98), 1); show('book', 0, 1.34, -1.5, 1, 0.04 * Math.sin(t)); } }),
  // "when my wife mentioned that her parents might want"
  S(13.26, 'home', 'pull', C(0, 1.3, -2.0, 2.85, 2.35, -0.12), [P('himKnit', -0.41, (tl, t) => ({ expr: t < 14.2 ? 'grin' : 'full0', gaze: 1, arms: 'hold' }), -2.15), P('her', 0.41, (tl, t) => ({ expr: t < 14.2 ? 'neutral' : 'awkward', gaze: t < 14.2 ? -1 : 0.6, arms: 'point', talk: true }), -2.15)], { fx: () => yearB.set(12) }),
  // "to visit for one afternoon."
  S(14.86, 'home', 'push', C(0, 1.24, -1.5, 2.15, 1.88, -0.05, 46, 0.12), [], { stampT: 15.42, fx: (t) => { weekB.set('one', seg(t, 15.38, 15.6)); show('week', 0, 1.34, -1.5, 1, -0.04 * Math.sin(t)); } }),
  // "I said that was fine,"
  S(16.06, 'home', 'pull', C(-0.1, 1.34, -2.1, 2.4, 2.1, 0.08, 44, 0.14), [P('himKnit', -0.1, (tl, t) => ({ expr: 'grin', gaze: 0.7, arms: 'idea', talk: t < 16.9 }), -2.15)], { fx: () => yearB.set(12) }),
  // "but when we arrived, I discovered"
  S(17.0, 'lake', 'pull', C(0, 1.28, ZL, 3.4, 3.1, 0.1), [P('himShirt', (tl) => -0.6 + 0.18 * Math.min(1, tl), (tl, t) => ({ expr: t < 17.9 ? 'happy' : 'confused', gaze: t < 17.9 ? 0.4 : 1, walk: tl < 1, arms: 'down' }), ZL), P('herFloral', (tl) => 0.24 + 0.17 * Math.min(1, tl), (tl, t) => ({ expr: t < 17.9 ? 'happy' : 'awkward', gaze: t < 17.9 ? 0 : 1, walk: tl < 1, arms: 'down' }), ZL)], { fx: (t) => { const k = Math.min(1, t - 17.0); show('caseA', -0.2 + 0.18 * k, 0.02 * Math.abs(Math.sin(t * 11)) * (k < 1), -2.15, 1); } }),
  // "that her parents,"
  S(18.42, 'lake', 'push', C(-1.5, 1.24, -2.75, 2.4, 2.0, 0.1), [P('dad', -1.8, (tl, t) => ({ expr: 'laugh', gaze: 0.5, arms: 'up', bob: true }), -2.8, hop(18.44, 0.35)), P('mom', -1.18, (tl, t) => ({ expr: 'grin', gaze: 0.5, arms: 'wave' }), -2.8, hop(18.56, 0.35))], { }),
  // "her brother and his girlfriend"
  S(19.2, 'lake', 'whip 1', C(0.9, 1.22, -2.5, 2.4, 2.0, 0.1), [P('bro', 0.6, (tl, t) => ({ expr: 'grin', gaze: -0.6, arms: 'guns', bob: true }), -2.55, hop(19.24, 0.35)), P('gf', 1.2, (tl, t) => ({ expr: 'laugh', gaze: -0.6, arms: 'wave' }), -2.55, hop(19.86, 0.35))], { }),
  // "were all coming."  - big beat
  S(20.24, 'lake', 'zoom', C(0, 1.22, -2.0, 4.9, 4.4, -0.14, 48, 0.36), [...FAM(party, [-0.9, -0.48, 0.48, 0.9]), P('himShirt', 0, (tl, t) => ({ expr: 'scream', gaze: 0, arms: 'cheeks' }), -1.35)], { fx: () => { show('van', 0.9, 0, -3.1, 0.95, -0.12); show('pile', -1.15, 0, -2.75, 1.5); } }),
  // "Apparently, my wife had invited them"
  S(21.5, 'cabin', 'pull', C(0, 1.2, -1.5, 1.6, 1.32, 0.05, 46, 0.1), [], { fx: (t) => { phB.set('inv', seg(t, 21.6, 22.75)); show('phone', 0, 1.3, -1.5, 1.02, 0.06 * Math.sin(t * 1.4)); } }),
  // "without asking me."
  S(22.92, 'cabin', 'pull', C(0, 1.32, -1.8, 2.7, 2.35, 0.08, 44), [P('himShirt', -0.41, (tl, t) => ({ expr: t < 23.5 ? 'full0' : 'bored', gaze: t < 23.5 ? 0 : 1, arms: 'down' }), -1.85), P('herFloral', 0.41, (tl, t) => ({ expr: 'awkward', gaze: t < 23.4 ? 0.8 : -0.6, arms: 'shrug' }), -1.85)]),
  // "I tried to stay positive,"
  S(24.06, 'cabin', 'push', C(0, 1.38, -1.8, 2.35, 2.05, 0.06, 43, 0.1), [P('himShirt', 0, (tl, t) => ({ expr: t < 24.6 ? 'fake' : 'twitch', gaze: 0, arms: 'idea' }), -1.85), P('mom', -0.62, { expr: 'laugh', gaze: 1, arms: 'dance', bob: true }, -2.4), P('bro', 0.62, { expr: 'laugh', gaze: -1, arms: 'up', bob: true }, -2.4)]),
  // "but things got worse."
  S(25.2, 'cabin', 'pull', C(0, 1.2, -1.9, 4.3, 3.85, 0.14, 50, 0.4), [P('bro', -0.78, { expr: 'laugh', gaze: 1, arms: 'dance', bob: true }, -2.0, (tl) => 0.1 * Math.abs(Math.sin(tl * 9))), P('mom', -0.36, { expr: 'scream', gaze: 1, arms: 'fists' }, -1.75), P('dad', 0.36, { expr: 'angry', gaze: -1, arms: 'fists' }, -1.75), P('gf', 0.78, { expr: 'laugh', gaze: 0, arms: 'up', bob: true }, -2.0), P('himShirt', 0, { expr: 'tired', gaze: 0, arms: 'down' }, -2.35, 0.1)], { shakeS: 0.5, rainP: 25.25, fx: () => show('pile', -1.35, 0, -2.5, 1.2) }),
  // "Her brother started complaining about the cabin,"
  S(26.36, 'cabin', 'push', C(0.05, 1.24, -1.75, 2.8, 2.45, -0.08, 45), [P('bro', 0.14, (tl, t) => ({ expr: t < 27.7 ? 'yuck' : 'angry', gaze: t < 27.1 ? 1 : -1, arms: t < 27.0 ? 'point' : 'shrug', talk: true }), -1.8), P('himShirt', -0.46, { expr: 'bored', gaze: 1, arms: 'cross' }, -2.3)], { fx: (t) => show('onestar', 0.5, 1.72, -1.75, pop(t, 27.7), 0.1 * Math.sin(t * 2), 0.08) }),
  // "her mother wanted us to change our plans"
  S(28.22, 'cabin', 'whip -1', C(0, 1.24, -1.8, 3.1, 2.75, 0.1, 46), [P('mom', 0, (tl, t) => ({ expr: 'grin', gaze: Math.sin(t * 4), arms: 'up', talk: true }), -1.7), P('himShirt', -0.5, { expr: 'tired', gaze: 1, arms: 'down' }, -2.1), P('herFloral', 0.5, { expr: 'grin', gaze: -1, arms: 'clap', bob: true }, -2.1)]),
  // "every morning,"
  S(29.48, 'cabin', 'push', C(0, 1.22, -1.5, 2.15, 1.88, 0.05, 46, 0.1), [], { fx: (t) => { const n = flip(t, 29.55, 0.24, 5); momB.set(n); show('momplan', 0, 1.34 + 0.02 * spring(t, 29.55 + n * 0.24, 6, 14), -1.5, 1, 0.04 * Math.sin(t * 2)); } }),
  // "and her father expected me"
  S(30.66, 'lake', 'pull', C(0, 1.22, ZL, 2.8, 2.4, -0.12), [P('dad', 0.42, { expr: 'grin', gaze: -1, arms: 'point', talk: true }, ZL), P('himShirt', -0.41, (tl, t) => ({ expr: 'full0', gaze: 1, arms: 'shrug' }), ZL)], { fx: () => show('van', 0.1, 0, -3.0, 0.9) }),
  // "to drive everyone around."
  S(31.56, 'road', 'push', C(0, 1.24, -0.6, 4.3, 3.7, 0.16, 46, 0.3), [P('himShirt', -0.42, (tl, t) => ({ expr: t < 32.2 ? 'bored' : 'twitch', gaze: 0, arms: 'down' }), -1.05, (tl, t) => 0.02 + 0.015 * Math.sin(t * 23)), P('dad', 0.42, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: 'point' }), -1.05, (tl, t) => 0.2 + 0.015 * Math.sin(t * 23)), P('mom', -0.68, { expr: 'laugh', arms: 'up', gaze: 1 }, -1.8, (tl, t) => 0.36 + 0.03 * Math.sin(t * 9)), P('bro', 0.02, { expr: 'scream', arms: 'up' }, -1.85, (tl, t) => 0.4 + 0.03 * Math.sin(t * 9 + 2)), P('gf', 0.68, { expr: 'laugh', arms: 'wave', gaze: -1 }, -1.8, (tl, t) => 0.36 + 0.03 * Math.sin(t * 9 + 4))], { fx: (t) => { drive(t); show('van', 0, 0.012 * Math.sin(t * 23), -0.6, 1, 0, 0.008 * Math.sin(t * 7)); } }),
  // "By the third day,"
  S(32.84, 'cabin', 'push', C(0, 1.24, -1.5, 2.15, 1.88, 0.05, 46, 0.12), [], { fx: (t) => { weekB.set('three', seg(t, 32.95, 33.6)); show('week', 0, 1.34, -1.5, 1, 0.04 * Math.sin(t)); } }),
  // "I hadn't spent a single afternoon"  - five on a dock
  S(33.76, 'dusk', 'pull', C(0, 1.16, -1.9, 5.3, 4.9, 0.16, 46, 0.3), [P('himShirt', -0.9, { expr: 'sad', gaze: 1, arms: 'down' }, -1.9), ...['mom', 'dad', 'bro', 'gf'].map((id, i) => P(id, -0.46 + i * 0.31, { expr: 'laugh', gaze: [-1, 1, -1, 1][i], arms: ['clap', 'up', 'guns', 'clap'][i], bob: true }, i % 2 ? -2.15 : -1.95)), P('herFloral', 0.92, { expr: 'happy', gaze: -1, arms: 'clap', bob: true }, -1.9)]),
  // "alone with my wife."
  S(35.14, 'dusk', 'push', C(0, 1.34, ZL, 2.65, 2.3, 0.08, 43), [P('himShirt', -0.41, (tl, t) => ({ expr: t < 35.62 ? 'smug' : 'shock', gaze: 1, arms: 'down' }), ZL), P('herFloral', 0.41, (tl, t) => ({ expr: 'neutral', gaze: -1, arms: 'down' }), ZL), P('mom', 0, { expr: 'laugh', gaze: 0, arms: 'up', bob: true }, -2.2, hop(35.56, 2.0))], { fx: (t) => { if (t < 35.58) love(t, 35.0, 0, 1.75, -2.05); } }),
  // ================= EXPLANATION
  // "I finally told her"
  S(36.16, 'cabin', 'push', C(0, 1.32, -1.8, 2.75, 2.35, 0.1, 44), [P('himShirt', -0.41, (tl, t) => ({ expr: 'squint', gaze: 1, arms: 'give', talk: true }), -1.85), P('herFloral', 0.41, { expr: 'neutral', gaze: -1, arms: 'down' }, -1.85)]),
  // "that this wasn't the vacation I had paid for."
  S(36.98, 'cabin', 'push', C(0, 1.2, -1.5, 2.15, 1.88, -0.05, 46, 0.12), [], { stampT: 38.24, fx: (t) => { bookB.set(seg(t, 38.2, 38.3), t < 37.5 ? 1 : 2); show('book', 0, 1.34, -1.5, 1, 0.04 * Math.sin(t)); } }),
  // "She got defensive and said"
  S(38.8, 'cabin', 'pull', C(0.1, 1.34, -1.8, 2.6, 2.1, -0.1, 43), [P('herFloral', 0.36, (tl, t) => ({ expr: t < 39.3 ? 'shock' : 'angry', gaze: -1, arms: t < 39.3 ? 'down' : 'hips', talk: t > 39.6 }), -1.8), P('himShirt', -0.5, { expr: 'full0', gaze: 1, arms: 'down' }, -1.9)]),
  // "I was being selfish"
  S(39.84, 'cabin', 'push', C(0.2, 1.36, -1.8, 2.3, 2.05, 0.05, 44, 0.12), [P('herFloral', 0.2, { expr: 'angry', gaze: -0.7, arms: 'point', talk: true }, -1.8)], { fx: (t) => show('selfish', 0.2, 1.93, -1.75, pop(t, 40.2) * 0.62, 0.06 * Math.sin(t * 3), 0.06) }),
  // "because her family simply wanted to spend time together."
  S(40.9, 'cabin', 'pull', C(0, 1.18, -1.9, 4.7, 4.3, 0.14, 47, 0.32), FAM((i) => ({ expr: i % 2 ? 'grin' : 'laugh', gaze: 0, arms: ['guns', 'hips', 'clap', 'wave'][i] }), [-0.8, -0.29, 0.29, 0.8], [-1.95, -1.8, -1.8, -1.95]), { flashT: 42.12 }),
  // "I reminded her that we had"
  S(42.62, 'cabin', 'whip -1', C(0, 1.32, -1.8, 2.75, 2.35, 0.1, 44), [P('himShirt', -0.41, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'read', talk: true }), -1.8), P('herFloral', 0.41, { expr: 'judge', gaze: -1, arms: 'cross' }, -1.85)], { fx: () => { usB.set(0); show('usplan', -0.42, 0.82, -1.62, 0.4); } }),
  // "specifically planned this trip for ourselves."
  S(43.86, 'cabin', 'push', C(0, 1.24, -1.5, 2.15, 1.88, 0.05, 46, 0.12), [], { stampT: 45.3, fx: (t) => { usB.set(seg(t, 45.26, 45.36)); show('usplan', 0, 1.34, -1.5, 1, 0.04 * Math.sin(t)); } }),
  // "She went quiet,"  - silence
  S(46.1, 'cabin', 'pull', C(0.05, 1.38, -1.8, 2.4, 2.1, 0.04, 42, 0.08), [P('herFloral', 0.05, (tl, t) => ({ expr: t < 46.6 ? 'full0' : 'sad', gaze: t < 46.6 ? 0 : 0.8, gazeY: t < 46.6 ? 0 : 0.6, arms: 'down' }), -1.8)]),
  // "then told me that I should have expected her family"
  S(47.02, 'cabin', 'pull', C(0, 1.32, -1.8, 2.75, 2.35, -0.1, 44), [P('himShirt', -0.41, (tl, t) => ({ expr: 'full0', gaze: 1, arms: 'down' }), -1.85), P('herFloral', 0.41, (tl, t) => ({ expr: 'judge', gaze: -1, arms: t < 48.2 ? 'cross' : 'shrug', talk: true }), -1.85)]),
  // "to come because they were always part of our lives."  - they rise from behind the sofa
  S(48.6, 'cabin', 'push', C(-0.42, 1.12, -2.7, 4.1, 3.7, 0.12, 46, 0.3), [P('mom', -1.12, { expr: 'laugh', gaze: 1, arms: 'wave' }, -3.0, (tl, t) => -1.9 + 1.9 * backOut(seg(t, 48.95, 49.2)) - 0.02), P('dad', -0.66, { expr: 'grin', gaze: 0, arms: 'down' }, -3.0, (tl, t) => -1.9 + 1.9 * backOut(seg(t, 49.3, 49.55)) - 0.02), P('bro', -0.18, { expr: 'laugh', gaze: 0, arms: 'down' }, -3.0, (tl, t) => -1.9 + 1.9 * backOut(seg(t, 49.62, 49.87)) - 0.02), P('gf', 0.28, { expr: 'grin', gaze: -1, arms: 'wave' }, -3.0, (tl, t) => -1.9 + 1.9 * backOut(seg(t, 49.95, 50.2)) - 0.02)]),
  // "That evening, I booked myself"
  S(50.76, 'night', 'pull', mv([-0.2, 1.5, 1.4], [0.35, 1.44, 1.1], [-0.05, 1.24, ZL], 46, [0.2, 1.24, ZL], 0.006, [0.4, 1.24, ZL]), [P('himShirt', (tl) => -0.2 + tl * 0.45, { expr: 'sad', gaze: 1, walk: true, arms: 'down' }, ZL)], { fx: (t) => show('caseA', -0.62 + (t - 50.76) * 0.45, 0.02 * Math.abs(Math.sin(t * 11)), -1.9, 1) }),
  // "a separate hotel room"
  S(51.86, 'hotel', 'push', C(0, 1.26, -1.15, 3.2, 2.9, 0.12, 47, 0.26), [P('himShirt', 0, (tl, t) => ({ expr: t < 52.3 ? 'tired' : 'neutral', gaze: 0, arms: 'down' }), -1.15)], { fx: () => show('caseA', 0.48, 0, -1.1, 1) }),
  // "and told her I needed some space."
  S(52.82, 'hotel', 'push', C(0, 1.16, -2.75, 2.7, 2.2, 0.1, 45, 0.24), [P('himPj', 0, (tl, t) => ({ expr: t < 53.5 ? 'sad' : 'tired', gaze: 0, arms: 'cross', talk: t < 53.9 }), -2.72, -0.12)]),
  // ================= PAYOFF
  // "Now she's telling everyone"
  S(54.26, 'cabin', 'whip -1', C(0, 1.2, -1.8, 3.9, 3.5, 0.14, 47, 0.3), [P('herFloral', 0, (tl, t) => ({ expr: 'scream', gaze: Math.sin(t * 5), arms: 'up', talk: true }), -1.55), P('mom', -0.62, { expr: 'shock', gaze: 1, arms: 'cheeks' }, -2.0), P('dad', 0.62, { expr: 'shock', gaze: -1, arms: 'cheeks' }, -2.0)]),
  // "that I abandoned her on vacation."
  S(55.1, 'cabin', 'push', C(0, 1.2, -1.5, 1.6, 1.32, -0.05, 46, 0.1), [], { fx: (t) => { phB.set('left', seg(t, 55.15, 56.25)); show('phone', 0, 1.3, -1.5, 1.02, -0.06 * Math.sin(t * 1.4)); } }),
  // "Her parents think I'm ungrateful,"
  S(56.4, 'cabin', 'pull', C(0, 1.18, -1.8, 2.55, 2.15, 0.1, 44, 0.2), [P('dad', -0.36, (tl, t) => ({ expr: 'angry', gaze: 0.4, arms: 'fists' }), -1.85), P('mom', 0.36, (tl, t) => ({ expr: 'angry', gaze: -0.3, arms: 'hips', talk: true }), -1.85)]),
  // "and her brother says I'm controlling."
  S(57.98, 'cabin', 'whip 1', C(0.05, 1.18, -1.8, 2.55, 2.15, 0.1, 44, 0.2), [P('bro', -0.28, (tl, t) => ({ expr: 'sly', gaze: 0, arms: 'point', talk: true }), -1.8), P('gf', 0.4, (tl, t) => ({ expr: 'squint', gaze: -1, arms: 'cross' }), -1.9)]),
  // "But I have one question."
  S(59.46, 'hotel', 'whip -1', C(0, 1.2, -2.75, 2.7, 2.4, 0.08, 44, 0.2), [P('himPj', 0, (tl, t) => ({ expr: t < 60.0 ? 'tired' : 'neutral', gaze: 0, arms: t < 60.0 ? 'down' : 'idea', talk: t < 60.45 }), -2.72, -0.12)]),
  // "Was I really wrong for wanting"
  S(60.84, 'hotel', 'push', C(0, 1.26, -2.75, 2.4, 2.15, 0.05, 42, 0.1), [P('himPj', 0, (tl, t) => ({ expr: 'sad', gaze: 0, arms: 'shrug', talk: true }), -2.72, -0.12)]),
  // "one holiday with just my wife?"  - and they are back
  S(61.96, 'dusk', 'pull', C(0, 1.3, ZL, 3.5, 3.3, 0.08, 45), [P('himShirt', -0.36, (tl, t) => ({ expr: t < 63.3 ? 'smug' : 'full0', gaze: t < 63.3 ? 1 : 0, arms: 'down' }), ZL), P('herFloral', 0.36, (tl, t) => ({ expr: 'happy', gaze: -1, arms: 'down' }), ZL), P('dad', -0.74, { expr: 'laugh', gaze: 1, arms: 'up' }, -2.3, (tl, t) => hop(63.34, 2.0)(tl, t) + (t > 63.34 ? 0.5 * Math.abs(Math.sin((t - 63.34) * 6.5)) : 0)), P('mom', 0.0, { expr: 'laugh', gaze: 0, arms: 'up' }, -2.4, hop(63.44, 2.0)), P('bro', 0.76, { expr: 'laugh', gaze: -1, arms: 'up' }, -2.3, (tl, t) => hop(63.54, 2.0)(tl, t) + (t > 63.54 ? 0.5 * Math.abs(Math.sin((t - 63.54) * 6.5)) : 0))], { fx: (t) => { if (t < 63.3) love(t, 62.1, 0, 1.75, -2.1); } }),
];
export const total = TOTAL;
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
function love(t, t0, x, y, z) { hearts.forEach((m, i) => { const q = t - t0 - i * 0.13, k = clamp(q / 1.3); m.visible = q > 0 && k < 1; if (!m.visible) return; m.position.set(x + (hash(i * 3) - 0.5) * 0.9 + 0.05 * Math.sin(q * 5 + i), y - 0.25 + 0.75 * k, z); m.scale.setScalar(Math.max(0.01, backOut(clamp(q / 0.25)) * (1 - seg(k, 0.75, 1)) * (0.6 + 0.5 * hash(i)))); }); }
function splash(t, t0, x, y, z) { splashes.forEach((m, i) => { const q = t - t0; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i * 0.7, r = q * (0.6 + 0.8 * hash(i)); m.position.set(x + Math.cos(a) * r, y + q * (3 + 2 * hash(i * 3)) - 6.5 * q * q, z + Math.sin(a) * r * 0.5); m.scale.setScalar(2.2); }); }
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  for (const k in DYN) DYN[k].visible = false;
  disL.forEach((l) => { l.intensity = 0; });
  for (const l of [hearts, splashes, stars, puffs, confetti]) l.forEach((m) => { m.visible = false; });
  waters.forEach((w) => { w.offset.set(0.012 * t, 0.02 * Math.sin(t * 0.7)); });
  if (s.set === 'cabin') { flames.forEach((m, i) => { m.scale.set(1, 0.75 + 0.35 * Math.abs(Math.sin(t * 7 + i * 1.9)), 1); m.rotation.z = 0.12 * Math.sin(t * 9 + i * 2); }); disL[0].color.set(0xff8a3a); disL[0].intensity = 1.6 + 0.5 * Math.sin(t * 11) * Math.sin(t * 7); disL[0].position.set(1.95, 0.6, -2.6); }
  if (s.set === 'home') yearB.set(12);
  if (s.fx) s.fx(t, t - s.t0);
  if (s.confetti) { const [a, x, y, z] = s.confetti; confetti.forEach((m, i) => { const q = t - a - 0.12 * hash(i * 3); m.visible = q > 0; if (q <= 0) return; m.position.set(x + (hash(i) - 0.5) * 2.6 + 0.1 * Math.sin(q * 4 + i), y + 0.4 + 1.6 * q * (1.1 + hash(i * 7)) - 2.1 * q * q, z + (hash(i * 5) - 0.5) * 1.2); m.rotation.set(q * 7 + i, q * 5 + i * 2, i); }); }
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.34 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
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
  if (s.stampT !== undefined) { const e = 0.02 * spring(t, s.stampT, 9, 11); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set('saved entire year wife vacation family holiday planned peaceful cabin lake work responsibilities two booked paid parents afternoon fine arrived brother girlfriend coming invited asking positive worse complaining mother plans morning father drive third single alone finally defensive selfish together reminded specifically ourselves quiet expected always lives evening hotel space telling everyone abandoned ungrateful controlling question wrong wanting just'.split(' '));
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
  grade.material.uniforms.exposure.value = (1 + tr.flash + (s.flashT ? 0.9 * (t >= s.flashT ? Math.exp(-(t - s.flashT) * 9) : 0) : 0)); grade.material.uniforms.sepia.value = mood === 'flash' ? 1 : 0;   // house rule: no fade-in or fade-out
  renderer.setRenderTarget(null); grade.render(renderer);
}
window.renderAt = renderAt; window.total = total; window.__dbg = { camera, scene };
