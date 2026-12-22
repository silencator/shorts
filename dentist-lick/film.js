// "The three-minute lick" - 2D code-drawn characters in seven small 3D worlds.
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

// ---------- seven small worlds, all built around the origin; one is visible at a time ----------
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


const ball = (r, m, x, y, z, g, sx = 1, sy = 1, sz = 1) => { const b = add(new THREE.SphereGeometry(r, 28, 20), m, x, y, z, g); b.scale.set(sx, sy, sz); return b; };
const cyl = (r1, r2, h, m, x, y, z, g, n = 24) => add(new THREE.CylinderGeometry(r1, r2, h, n), m, x, y, z, g);
const glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
const steel = mat(0xb8c0c8, 0.28, 0.6), whiteM = mat(0xe8ecea, 0.45), toothM = new THREE.MeshPhysicalMaterial({ color: 0xf3ead6, roughness: 0.22, clearcoat: 0.8 });
function dynTex(w, h, draw) { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; let last = null; return { tex, set(k, ...a) { const id = [k, ...a].join('|'); if (id === last) return; last = id; draw(c, w, h, k, ...a); tex.needsUpdate = true; } }; }
function tooth2d(c, x, y, k, fill = '#fff', crown = false) { c.save(); c.translate(x, y); c.scale(k, k); c.beginPath(); c.moveTo(-60, -50); c.bezierCurveTo(-60, -92, -18, -84, 0, -70); c.bezierCurveTo(18, -84, 60, -92, 60, -50); c.bezierCurveTo(64, 0, 42, 20, 38, 70); c.bezierCurveTo(34, 104, 14, 98, 10, 60); c.bezierCurveTo(6, 30, -6, 30, -10, 60); c.bezierCurveTo(-14, 98, -34, 104, -38, 70); c.bezierCurveTo(-42, 20, -64, 0, -60, -50); c.fillStyle = fill; c.fill(); c.lineWidth = 9; c.strokeStyle = '#1b2430'; c.lineJoin = 'round'; c.stroke();
  if (crown) { c.beginPath(); c.moveTo(-56, -72); c.lineTo(-66, -132); c.lineTo(-32, -104); c.lineTo(0, -146); c.lineTo(32, -104); c.lineTo(66, -132); c.lineTo(56, -72); c.closePath(); c.fillStyle = '#ffc62e'; c.fill(); c.stroke(); } c.restore(); }
function hand2d(c, x, y, k, fill = '#4a86e0') { c.save(); c.translate(x, y); c.scale(k, k); c.lineJoin = c.lineCap = 'round'; for (const pass of [0, 1]) { c.strokeStyle = pass ? fill : '#10203a'; const w = pass ? 0 : 16; for (const [ax, ay, bx, by, lw] of [[-34, 0, -52, -96, 28], [-11, -8, -16, -122, 28], [13, -8, 20, -116, 28], [34, 0, 52, -84, 26], [40, 40, 92, 0, 30], [0, 60, 0, 120, 66]]) { c.lineWidth = lw + w; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); } c.fillStyle = pass ? fill : '#10203a'; c.beginPath(); c.roundRect(-52 - w / 2, -24 - w / 2, 104 + w, 104 + w, 36); c.fill(); } c.restore(); }

// ---------- 1. the dentist's room ----------
const CHX = -0.32, DX = 0.44;      // where the patient sits, where the dentist stands
const opG = indoor('op', { rep: 1.5, wall: (c, w, h) => { c.fillStyle = '#5fa3a2'; c.fillRect(0, 0, w, h); grain(c, w, h, 2400, '20,60,60', 0.08); const y0 = h * 0.56; for (let r = 0; r < 6; r++) for (let k = 0; k < 12; k++) { const q = 0.93 + 0.09 * hash(r * 13 + k); c.fillStyle = `rgb(${196 * q | 0},${218 * q | 0},${212 * q | 0})`; c.fillRect(k * 86 + 3, y0 + r * 58 + 3, 80, 52); } c.fillStyle = '#e8a04a'; c.fillRect(0, y0 - 14, w, 16); }, floor: (c, w, h) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#c4d4cf' : '#7fa9a8'; c.fillRect(i * 128, k * 128, 126, 126); } }, hemi: [0xeaf6f4, 0x7a9a96, 0.6], sun: [0xffeed8, 0.42, [-3, 5, 4]], key: 0xfff0dc, kI: 0.86, ceil: 0xb8ccc8 });
const wallScr = dynTex(1100, 700, (c, w, h, k, v) => { c.fillStyle = '#10202c'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(90,200,220,0.14)'; c.lineWidth = 2; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(i * 100, 0); c.lineTo(i * 100, h); c.moveTo(0, i * 70); c.lineTo(w, i * 70); c.stroke(); }
  if (k === 'xray') { txt(c, 'TODAY: 1 CROWN', w / 2, 96, 92, '#ffd21f'); for (let i = 0; i < 5; i++) tooth2d(c, 170 + i * 190, 410, 1.45, i === 2 ? '#fff' : '#8fb8c8', i === 2); }
  if (k === 'timer') { txt(c, 'LICK TIMER', w / 2, 120, 118, '#ff8fa8'); const s = Math.round(v); txt(c, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, w / 2, 410, 350, s >= 180 ? '#ff4a4a' : '#7dffb0'); }
  if (k === 'bites') { txt(c, 'BITES THIS MONTH', w / 2, 110, 96, '#ffd21f'); txt(c, String(v), w / 2, 430, 440, '#ff5a4a'); }
  if (k === 'coon') { txt(c, 'NEW PATIENT:', w / 2, 110, 105, '#7dffb0'); txt(c, 'RACCOON', w / 2, 270, 170, '#fff'); txt(c, 'DOES NOT BITE', w / 2, 420, 88, '#ffd21f', 800); }
  if (k === 'rank') { txt(c, 'PATIENT RANKING', w / 2, 88, 88, '#ffd21f'); const row = (y, a, col, s, ok) => { rr(c, 50, y, w - 100, 210, 40, col); txt(c, a, 110, y + 110, 116, '#fff', 900, 'left'); txt(c, s, 940, y + 112, 150, '#fff'); }; if (v > 0) row(180, '1. LICKS', '#2fa85a', '\u2713'); if (v > 1) row(430, '2. BITES', '#c8303a', '\u2717'); } });
{ const g = opG; add(rbox(1.42, 0.94, 0.06, 0.03), mat(0x22303a, 0.4), 0.12, 2.08, -3.36, g); add(new THREE.PlaneGeometry(1.32, 0.84), new THREE.MeshBasicMaterial({ map: wallScr.tex, color: new THREE.Color(0.95, 0.95, 0.95) }), 0.12, 2.08, -3.325, g, false);
  // the window with blinds
  const wm = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.25), new THREE.MeshBasicMaterial({ map: canvasTex(460, 500, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#7ab8e0'); s.addColorStop(1, '#f0dcb8'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = '#6a9a70'; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(i * 80, h - 20, 70 + 20 * hash(i), 0, 7); c.fill(); } for (let i = 0; i < 10; i++) { c.fillStyle = 'rgba(236,232,220,0.9)'; c.fillRect(0, i * 26, w, 15); } }) })); wm.position.set(-1.85, 1.95, -3.37); g.add(wm); for (const [w, h, x, y] of [[1.29, 0.08, -1.85, 2.6], [1.29, 0.1, -1.85, 1.3], [0.08, 1.35, -2.46, 1.95], [0.08, 1.35, -1.24, 1.95]]) add(rbox(w, h, 0.09, 0.015), whiteM, x, y, -3.34, g);
  // poster
  sign(g, 0.78, 1.05, 600, (c, w, h) => { rr(c, 0, 0, w, h, 20, '#f2c14a'); tooth2d(c, w / 2, 330, 2.1); c.fillStyle = '#1b2430'; for (const d of [-1, 1]) { c.beginPath(); c.arc(w / 2 + d * 46, 300, 13, 0, 7); c.fill(); } c.beginPath(); c.arc(w / 2, 320, 34, 0.2, 2.9); c.lineWidth = 10; c.strokeStyle = '#1b2430'; c.stroke(); txt(c, 'PLEASE', w / 2, 622, 84, '#1b2430'); txt(c, "DON'T BITE", w / 2, 720, 92, '#c8303a'); }, 1.62, 1.95, -3.37);
  // cabinets and sink
  add(rbox(2.0, 0.82, 0.55, 0.02), mat(0x3f7f86, 0.5), 2.2, 0.41, -3.08, g); add(rbox(2.1, 0.05, 0.62, 0.015), mat(0xd8d2c4, 0.3), 2.2, 0.85, -3.06, g); for (let i = 0; i < 4; i++) add(rbox(0.16, 0.022, 0.02, 0.006), steel, 1.45 + i * 0.5, 0.62, -2.79, g); for (const [x, h, c] of [[1.5, 0.22, 0xe8743a], [1.66, 0.16, 0x5ac0a0], [2.1, 0.26, 0xd85a7a], [2.26, 0.18, 0xffc62e]]) cyl(0.05, 0.05, h, mat(c, 0.35), x, 0.875 + h / 2, -3.05, g);
  // the chair
  const pad = new THREE.MeshPhysicalMaterial({ color: 0xc8553d, roughness: 0.45, clearcoat: 0.35 }), pt = add(rbox(0.74, 1.0, 0.13, 0.06), pad, CHX, 0.92, -2.13, g); pt.rotation.x = -0.1; add(rbox(0.46, 0.34, 0.12, 0.06), pad, CHX, 1.5, -2.2, g); add(rbox(0.76, 0.13, 0.3, 0.06), pad, CHX, 0.4, -2.17, g); cyl(0.12, 0.16, 0.34, steel, CHX, 0.2, -2.2, g); cyl(0.36, 0.4, 0.06, steel, CHX, 0.03, -2.15, g, 36); add(rbox(0.5, 0.05, 0.26, 0.02), steel, CHX, 0.05, -1.85, g);
  for (const s of [-1, 1]) { add(rbox(0.1, 0.07, 0.42, 0.03), pad, CHX + s * 0.42, 0.62, -2.05, g); cyl(0.02, 0.02, 0.24, steel, CHX + s * 0.42, 0.48, -2.1, g); }
  // the tray with its tools, on an arm
  add(rbox(0.6, 0.03, 0.36, 0.015), steel, -1.18, 0.86, -2.05, g); cyl(0.02, 0.02, 0.86, steel, -1.4, 0.43, -2.15, g); cyl(0.17, 0.2, 0.03, steel, -1.4, 0.02, -2.15, g); for (let i = 0; i < 4; i++) { const m = cyl(0.007, 0.005, 0.2, steel, -1.36 + i * 0.07, 0.888, -2.03, g); m.rotation.x = 1.45; } cyl(0.035, 0.028, 0.09, mat(0x8fd0e8, 0.3), -0.98, 0.92, -2.1, g);
  // the lamp
  cyl(0.025, 0.025, 0.75, whiteM, CHX - 0.62, 2.55, -2.55, g).rotation.z = 0.25; const l = add(rbox(0.52, 0.13, 0.28, 0.06), whiteM, CHX - 0.5, 2.14, -2.45, g); l.rotation.set(0.5, 0, -0.18); const lb = add(new THREE.CircleGeometry(0.1, 28), glow(2.2, 2.0, 1.5), -0.1, -0.07, 0.03, l, false); lb.rotation.x = Math.PI / 2; const l2 = lb.clone(); l2.position.x = 0.12; l.add(l2);
  // a plant
  cyl(0.16, 0.12, 0.28, mat(0xe8a04a, 0.6), -2.6, 0.14, -2.7, g); balls(g, Array.from({ length: 34 }, (_, i) => { const a = i * 2.4, r = 0.05 * Math.sqrt(i); return [-2.6 + Math.cos(a) * r, 0.5 + 0.55 * hash(i) - r * 0.3, -2.7 + Math.sin(a) * r, 0.09, [0x3f8a50, 0x55a45e, 0x2f7042][i % 3], 0.6, 1.5, 0.6]; })); }
// the syringe (macro, floating by the tray)
const syringe = new THREE.Group(); scene.add(syringe); syringe.visible = false;
{ const g = syringe; cyl(0.05, 0.05, 0.3, new THREE.MeshPhysicalMaterial({ color: 0xcfeef4, roughness: 0.1, transparent: true, opacity: 0.5 }), 0, 0, 0, g, 32); cyl(0.044, 0.044, 0.2, mat(0x5ad0b0, 0.2, 0, { emissive: 0x2a9a7a, emissiveIntensity: 0.5 }), 0, -0.045, 0, g, 32); cyl(0.022, 0.05, 0.05, whiteM, 0, -0.17, 0, g); cyl(0.004, 0.002, 0.2, steel, 0, -0.29, 0, g, 10); cyl(0.012, 0.012, 0.2, whiteM, 0, 0.22, 0, g); cyl(0.055, 0.055, 0.016, whiteM, 0, 0.32, 0, g); add(rbox(0.19, 0.018, 0.06, 0.008), whiteM, 0, 0.155, 0, g); add(new THREE.CylinderGeometry(0.052, 0.052, 0.13, 40, 1, true, -1.35, 2.7), mat(0xffffff, 0.6, 0, { side: THREE.DoubleSide, map: canvasTex(600, 290, (c, w, h) => { c.fillStyle = '#ffd21f'; c.fillRect(0, 0, w, h); txt(c, 'NOVOCAINE', w / 2, h / 2 + 4, 92, '#1b2430'); }) }), 0, 0.0, 0, g, false); }

// ---------- 2. inside the mouth: a pink cave with teeth ----------
const mouthG = mkSet('mouth', { bg: 0x2a0a12, fog: [4, 9], hemi: [0xffc8c0, 0x7a2838, 0.62], sun: [0xffa8a0, 0.35, [2, 4, 5]], key: 0xffe0c4, kI: 1.0, env: 0.22 });
const flesh = (col, r = 0.32, o = {}) => new THREE.MeshPhysicalMaterial({ color: col, roughness: r, clearcoat: 0.7, clearcoatRoughness: 0.3, ...o });
{ const g = mouthG; const ge = new THREE.SphereGeometry(4.2, 96, 64), p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 - 0.03 * Math.sin(x * 5 + 1.5 * Math.sin(y * 2)) - 0.02 * Math.sin(y * 7 + x * 2); p.setXYZ(i, x * k, y * k, z * k); } ge.computeVertexNormals(); const m = add(ge, flesh(0xc4566a, 0.42, { side: THREE.BackSide }), 0, 1.2, 0.35, g); m.castShadow = false; m.scale.set(1, 0.62, 0.9);
  const fl = new THREE.PlaneGeometry(8, 6, 80, 60), q = fl.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, 0.025 * Math.sin(q.getX(i) * 6) * Math.sin(q.getY(i) * 5)); fl.computeVertexNormals(); const f = add(fl, flesh(0xd86a7c, 0.35), 0, -0.03, 0, g); f.rotation.x = -Math.PI / 2;
  // gums and teeth, above and below
  for (const [y, s] of [[0.1, 1], [2.52, -1]]) { const n = []; for (let i = 0; i < 17; i++) { const b = new THREE.SphereGeometry(0.31, 20, 14); b.scale(1, 0.72, 0.8); b.translate(-3.68 + i * 0.46, y, -2.75); n.push(b); } add(mergeGeometries(n), flesh(0xe0707e, 0.3), 0, 0, 0, g);
    const t = []; for (let i = 0; i < 16; i++) { const x = -3.45 + i * 0.46, hh = 0.36 + 0.05 * hash(i + s); if (s > 0 && i === 3) continue; const b = rbox(0.42, hh, 0.36, 0.1).toNonIndexed(); b.translate(x, y + s * 0.32, -2.72); t.push(b); for (const [a, d] of [[-0.1, -0.08], [0.1, -0.08], [-0.1, 0.08], [0.1, 0.08]]) { const c = new THREE.SphereGeometry(0.1, 12, 10).toNonIndexed(); c.translate(x + a, y + s * (0.32 + hh / 2 - 0.045), -2.72 + d); t.push(c); } } add(mergeGeometries(t), toothM, 0, 0, 0, g); }
  for (let i = 0; i < 7; i++) { const x = -2.6 + i * 0.9 + 0.3 * hash(i), h = 0.24 + 0.3 * hash(i * 3); const d = cyl(0.012, 0.004, h, new THREE.MeshPhysicalMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.5, roughness: 0.05 }), x, 2.05 - h / 2, -2.5, g, 8); ball(0.03, d.material, 0, -h / 2, 0, d, 1, 1.3, 1); d.castShadow = false; } }
const CRX = -2.07;      // the royal tooth: the crown that needs fixing
const royal = new THREE.Group(); royal.position.set(CRX, 0.62, -2.72); mouthG.add(royal);
{ const t = new THREE.Group(); t.position.copy(royal.position); mouthG.add(t); add(rbox(0.44, 0.44, 0.38, 0.11), toothM, 0, -0.22, 0, t); const cv = canvasTex(256, 256, (c) => { c.fillStyle = '#141110'; for (const d of [-1, 1]) { c.beginPath(); c.ellipse(128 + d * 44, 90, 14, 20, 0, 0, 7); c.fill(); } c.beginPath(); c.arc(128, 170, 30, Math.PI * 1.15, Math.PI * 1.85); c.lineWidth = 12; c.lineCap = 'round'; c.strokeStyle = '#141110'; c.stroke(); }); add(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: cv, alphaTest: 0.3 }), 0, -0.23, 0.196, t, false);
  const gold = new THREE.MeshStandardMaterial({ color: 0xffb81e, metalness: 0.75, roughness: 0.24, emissive: 0x8a5200, emissiveIntensity: 0.45, side: THREE.DoubleSide }); cyl(0.19, 0.17, 0.09, gold, 0, 0.04, 0, royal, 40); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + 0.22, c = add(new THREE.ConeGeometry(0.07, 0.17, 4), gold, Math.sin(a) * 0.17, 0.16, Math.cos(a) * 0.17, royal); c.rotation.y = a; c.scale.z = 0.4; ball(0.026, mat([0xe8304a, 0x3a9ae8, 0x3ac07a][i % 3], 0.15), Math.sin(a) * 0.19, 0.265, Math.cos(a) * 0.19, royal); } }
// the lump: four fleshy knuckles pushing through the cheek
const LP = V(0.52, 1.22, -2.35);
const lump = new THREE.Group(); lump.position.copy(LP); mouthG.add(lump); const lumpM = flesh(0xe8808c, 0.25, { emissive: 0xa82a40, emissiveIntensity: 0.25 });
for (const [x, y, z, r] of [[0, 0, -0.1, 0.36], [-0.2, 0.17, 0.08, 0.19], [-0.26, -0.02, 0.1, 0.19], [-0.2, -0.2, 0.08, 0.18], [0.1, 0.24, 0.02, 0.17], [0.12, -0.12, 0.12, 0.22]]) ball(r, lumpM, x, y, z, lump);
for (const [x, y] of [[0.1, 0.02], [-0.04, 0.27], [0.2, 0.16]]) { const v = add(new THREE.TorusGeometry(0.09, 0.008, 8, 20, 2.4), mat(0x9a3a6a, 0.5), x, y, 0.26, lump, false); v.rotation.z = x * 9; }
// evidence markers and tape
const clues = new THREE.Group(); mouthG.add(clues); [[-0.02, -1.62], [0.62, -1.7], [1.02, -1.95]].forEach(([x, z], i) => { const m = sign(clues, 0.2, 0.24, 200, (c, w, h) => { rr(c, 0, 0, w, h, 24, '#ffd21f'); c.lineWidth = 12; c.strokeStyle = '#141110'; c.beginPath(); c.roundRect(6, 6, w - 12, h - 12, 20); c.stroke(); txt(c, String(i + 1), w / 2, h / 2 + 6, 170, '#141110'); }, x, 0.13, z); m.rotation.x = -0.2; });
const tape = new THREE.Group(); mouthG.add(tape); for (const [y, r] of [[1.1, 0.09], [1.52, -0.1]]) { const m = add(new THREE.PlaneGeometry(2.2, 0.13), mat(0xffffff, 0.6, 0, { side: THREE.DoubleSide, map: canvasTex(1400, 83, (c, w, h) => { c.fillStyle = '#ffd21f'; c.fillRect(0, 0, w, h); for (let i = 0; i < 3; i++) txt(c, 'WEIRD LUMP', 240 + i * 470, h / 2 + 4, 62, '#141110'); }) }), 0.55, y, -1.95, tape, false); m.rotation.z = r; }

// the red cross over the wrong theory
const crossM = sign(mouthG, 0.95, 0.95, 400, (c, w, h) => { c.lineCap = 'round'; for (const [lw, col] of [[86, '#fff'], [58, '#e01828']]) { c.lineWidth = lw; c.strokeStyle = col; c.beginPath(); c.moveTo(60, 60); c.lineTo(w - 60, h - 60); c.moveTo(w - 60, 60); c.lineTo(60, h - 60); c.stroke(); } }, LP.x - 0.04, LP.y, -1.8);

// ---------- 3. the brain's control room ----------
const brainG = indoor('brain', { x: 3.0, wall: (c, w, h) => { c.fillStyle = '#4a3f7a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#524788' : '#443a70'; c.fillRect(i * 128, 0, 126, h); c.fillStyle = 'rgba(255,255,255,0.12)'; for (const y of [30, h - 40]) { c.beginPath(); c.arc(i * 128 + 16, y, 6, 0, 7); c.arc(i * 128 + 110, y, 6, 0, 7); c.fill(); } } c.fillStyle = '#e06a8a'; c.fillRect(0, h * 0.72, w, 14); }, floor: (c, w, h) => { c.fillStyle = '#3a3462'; c.fillRect(0, 0, w, h); c.fillStyle = '#4a4378'; for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) c.fillRect(i * 128 + 4, k * 128 + 4, 120, 120); }, hemi: [0xc0b8f0, 0x3a3060, 0.5], sun: [0xb0b0ff, 0.25, [3, 4, 4]], key: 0xffe4d0, kI: 0.95, ceil: 0x342c58, env: 0.14 });
const bigScr = dynTex(1280, 720, (c, w, h, k, v = 0) => { const bg = { alarm: v ? '#c81e2c' : '#5a0c16', calm: '#123a30', serious: '#3a3212', aware: '#12203a', off: '#0b0c12', scan: '#12203a', emerg: v ? '#d81e2c' : '#7a0f1a', not: '#12203a' }[k]; c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 3; for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo(i * 107, 0); c.lineTo(i * 107, h); c.moveTo(0, i * 72); c.lineTo(w, i * 72); c.stroke(); }
  if (k === 'alarm') { txt(c, 'LUMP', w / 2, 230, 290, '#fff'); txt(c, 'DETECTED!', w / 2, 500, 200, '#ffd21f'); }
  if (k === 'calm') { txt(c, 'PROBABLY', w / 2, 170, 190, '#7dffb0'); txt(c, 'NOTHING :)', w / 2, 370, 190, '#7dffb0'); c.beginPath(); c.moveTo(0, 580); for (let x = 0; x <= w; x += 10) { const q = ((x + v * 40) % 320) / 320; c.lineTo(x, 580 - (q > 0.4 && q < 0.6 ? 90 * Math.sin((q - 0.4) * 31.4) : 0)); } c.lineWidth = 12; c.strokeStyle = '#7dffb0'; c.stroke(); }
  if (k === 'serious') { txt(c, 'SERIOUS?', w / 2, 150, 180, '#ffd21f'); rr(c, 120, 330, w - 240, 150, 75, '#1c1a10'); rr(c, 132, 342, Math.max(130, (w - 264) * v), 126, 63, v > 0.7 ? '#ff4a3a' : v > 0.4 ? '#ffb02e' : '#7dffb0'); txt(c, v > 0.7 ? 'NO! ...YES?' : 'NO.', w / 2, 600, 130, '#fff'); }
  if (k === 'aware') { txt(c, 'SITUATIONAL', w / 2, 110, 130, '#cfe4ff'); txt(c, 'AWARENESS', w / 2, 240, 130, '#cfe4ff'); rr(c, 120, 330, w - 240, 110, 55, '#060a14'); if (v > 0.02) rr(c, 130, 340, (w - 260) * v, 90, 45, v > 0.5 ? '#7dffb0' : v > 0.25 ? '#ffb02e' : '#ff4a3a'); txt(c, Math.round(v * 100) + '%', w / 2, 580, 220, v > 0.25 ? '#fff' : '#ff4a3a'); }
  if (k === 'off') { txt(c, 'NOBODY', w / 2, 260, 210, '#4a5064'); txt(c, 'HOME', w / 2, 470, 210, '#4a5064'); }
  if (k === 'scan') { hand2d(c, 340, 380, 2.3); txt(c, 'UNKNOWN', 880, 210, 116, '#fff'); txt(c, 'OBJECT', 880, 330, 116, '#fff'); txt(c, 'HAND? NO.', 880, 520, 92, '#7dffb0'); c.fillStyle = 'rgba(125,255,176,0.5)'; c.fillRect(0, h * v, w, 12); }
  if (k === 'emerg') { txt(c, 'MEDICAL', w / 2, 240, 205, '#fff'); txt(c, 'EMERGENCY', w / 2, 470, 168, '#fff'); } });
{ const g = brainG; add(rbox(2.16, 1.27, 0.08, 0.04), mat(0x1c1a2c, 0.4), 0, 1.97, -3.35, g); add(new THREE.PlaneGeometry(2.03, 1.14), new THREE.MeshBasicMaterial({ map: bigScr.tex }), 0, 1.97, -3.3, g, false);
  const con = add(rbox(3.4, 0.7, 0.5, 0.04), mat(0x6a5aa8, 0.45), 0, 0.35, -2.85, g); void con; const top = add(rbox(3.4, 0.06, 0.62, 0.02), mat(0x352e58, 0.4), 0, 0.76, -2.8, g); top.rotation.x = 0.28; for (let i = 0; i < 26; i++) { const x = -1.55 + (i % 13) * 0.258, r = Math.floor(i / 13); add(rbox(0.13, 0.04, 0.1, 0.02), mat([0xff5a6a, 0xffd21f, 0x5ad0c8, 0xf4efe4, 0x8a7aff][(i * 3 + r) % 5], 0.3, 0, { emissive: [0xff5a6a, 0xffd21f, 0x5ad0c8, 0xf4efe4, 0x8a7aff][(i * 3 + r) % 5], emissiveIntensity: 0.35 }), x, 0.815 - r * 0.05, -2.92 + r * 0.19, g).rotation.x = 0.28; }
  for (const s of [-1, 1]) { add(rbox(0.6, 1.9, 0.5, 0.03), mat(0x5a4c94, 0.5), s * 2.4, 0.95, -3.0, g); for (let r = 0; r < 7; r++) for (let i = 0; i < 4; i++) add(rbox(0.09, 0.07, 0.02, 0.01), glow(...[[0.3, 1.2, 0.7], [1.4, 0.9, 0.2], [1.4, 0.3, 0.4]][(r * 3 + i * 7 + (s > 0 ? 1 : 0)) % 3]), s * 2.4 - 0.18 + i * 0.12, 0.5 + r * 0.19, -2.74, g, false); } }
const beacons = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * 1.24, 2.35, -3.2); brainG.add(g); cyl(0.12, 0.13, 0.06, mat(0x1c1a2c, 0.4), 0, -0.1, 0, g); const b = add(new THREE.SphereGeometry(0.11, 24, 16), new THREE.MeshBasicMaterial({ color: 0x5a1018 }), 0, 0, 0, g, false); return b; });
const BTN = V(0.62, 0.86, -1.9); const btnCap = (() => { const g = new THREE.Group(); g.position.set(BTN.x, 0, BTN.z); brainG.add(g); cyl(0.17, 0.2, 0.72, mat(0xe8b82e, 0.45), 0, 0.36, 0, g, 36); cyl(0.2, 0.2, 0.06, mat(0x22202e, 0.4), 0, 0.75, 0, g, 36); const s = add(new THREE.CylinderGeometry(0.186, 0.196, 0.24, 40, 1, true, -0.9, 1.8), mat(0xffffff, 0.6, 0, { map: canvasTex(520, 340, (c, w, h) => { c.fillStyle = '#22202e'; c.fillRect(0, 0, w, h); txt(c, 'BIG RED', w / 2, 105, 104, '#ffd21f'); txt(c, 'BUTTON', w / 2, 235, 110, '#fff'); }) }), 0, 0.42, 0.006, g, false); void s; return add(new THREE.CylinderGeometry(0.135, 0.145, 0.12, 40), new THREE.MeshPhysicalMaterial({ color: 0xe01828, roughness: 0.2, clearcoat: 1, emissive: 0x7a0410, emissiveIntensity: 0.6 }), 0, 0.84, 0, g); })();

// ---------- 4. reception ----------
const deskG = indoor('desk', { rep: 1.5, wall: (c, w, h) => { c.fillStyle = '#d08a5a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 24; i++) { c.fillStyle = i % 2 ? '#d89464' : '#c47e50'; c.fillRect(i * 43, 0, 43, h * 0.7); } c.fillStyle = '#7a4a34'; c.fillRect(0, h * 0.7, w, h * 0.3); c.fillStyle = '#e8c890'; c.fillRect(0, h * 0.7 - 8, w, 14); }, floor: planks([150, 106, 72], '#5a3820'), hemi: [0xffeedc, 0xa07858, 0.62], sun: [0xffe0b8, 0.4, [-3, 4, 5]], key: 0xffe8cc, kI: 0.85, ceil: 0xd8c0a4 });
{ const g = deskG; add(rbox(2.6, 0.82, 0.5, 0.03), mat(0x2f7f86, 0.5), 1.35, 0.41, -2.25, g); add(rbox(2.72, 0.06, 0.6, 0.02), mat(0xe0c8a0, 0.35), 1.35, 0.85, -2.25, g); for (let i = 0; i < 6; i++) add(rbox(0.03, 0.7, 0.02, 0.005), mat(0x246469, 0.5), 0.3 + i * 0.42, 0.41, -1.995, g); sign(g, 0.62, 0.3, 620, (c, w, h) => { rr(c, 0, 0, w, h, 40, '#ffd21f'); txt(c, 'CHECKOUT', w / 2, h / 2 + 6, 104, '#1b2430'); }, 0.95, 0.5, -1.98);
  sign(g, 1.5, 0.75, 1000, (c, w, h) => { rr(c, 0, 0, w, h, 60, '#fff4e0'); c.lineWidth = 18; c.strokeStyle = '#2f7f86'; c.beginPath(); c.roundRect(14, 14, w - 28, h - 28, 50); c.stroke(); tooth2d(c, 170, 250, 1.6); txt(c, 'SMILE', 620, 180, 176, '#c8553d'); txt(c, 'DENTAL', 620, 340, 136, '#2f7f86'); }, 0.25, 2.12, -3.37);
  add(rbox(0.42, 0.3, 0.03, 0.01), mat(0x22282e, 0.4), 1.95, 1.08, -2.3, g).rotation.y = -0.3; cyl(0.03, 0.05, 0.1, steel, 1.95, 0.91, -2.32, g); cyl(0.09, 0.07, 0.12, mat(0xd85a7a, 0.3), 0.22, 0.94, -2.2, g); balls(g, Array.from({ length: 9 }, (_, i) => [0.22 + 0.055 * Math.cos(i * 2.4) * Math.sqrt(i) * 0.5, 1.05 + 0.03 * hash(i), -2.2 + 0.05 * Math.sin(i * 2.4) * Math.sqrt(i) * 0.5, 0.03, [0xff5a6a, 0xffd21f, 0x5ad0c8][i % 3]])); const bell = ball(0.055, new THREE.MeshStandardMaterial({ color: 0xffc040, metalness: 0.7, roughness: 0.25 }), 1.5, 0.89, -2.1, g, 1, 0.8, 1); void bell;
  for (let i = 0; i < 3; i++) chair(g, -2.55 + i * 0.6, -2.95, 0, [0x5aa0a0, 0xe8a04a, 0x5aa0a0][i]); const f = add(rbox(0.72, 0.86, 0.04, 0.02), mat(0x7a4a34, 0.5), -1.75, 1.85, -3.37, g); sign(f, 0.62, 0.76, 500, (c, w, h) => { c.fillStyle = '#8fc8d8'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8743a'; c.beginPath(); c.arc(w / 2, 240, 120, 0, 7); c.fill(); c.fillStyle = '#2f7f86'; c.fillRect(0, 380, w, h); txt(c, 'FLOSS', w / 2, 480, 120, '#fff'); }, 0, 0, 0.025);
  cyl(0.15, 0.11, 0.3, mat(0xc8553d, 0.6), -0.9, 0.15, -3.0, g); balls(g, Array.from({ length: 40 }, (_, i) => { const a = i * 2.4, r = 0.045 * Math.sqrt(i); return [-0.9 + Math.cos(a) * r, 0.5 + 0.7 * hash(i) - r * 0.4, -3.0 + Math.sin(a) * r, 0.085, [0x3f8a50, 0x55a45e, 0x2f7042][i % 3], 0.5, 1.7, 0.5]; })); }

// ---------- 5. the street ----------
const streetG = outdoor('street', { sky: ['#4a9ad8', '#8fcbea', '#f0dcb8'], cloud: 'rgba(255,255,255,0.7)', woods: ['#5a8f55', '#4f8048', '#6a9f5e'], ground: ['#a8a49a', '#b4b0a6', '#9a968c'], sand: true, bg: 0x8fcbea, hemi: [0xe4f0fa, 0xa09a88, 0.5], sun: [0xffe2b8, 0.4, [-3, 5, 4]], kI: 0.72, pano: 0.75 });
{ const g = streetG; add(rbox(6.4, 3.6, 0.5, 0.03), mat(0xc87a5a, 0.9), 0.3, 1.8, -3.7, g); const br = []; for (let r = 0; r < 20; r++) for (let i = 0; i < 16; i++) if (hash(r * 17 + i) > 0.72) br.push(new THREE.BoxGeometry(0.3, 0.12, 0.02).translate(-2.7 + i * 0.4 + (r % 2) * 0.2, 0.12 + r * 0.175, -3.44)); add(mergeGeometries(br), mat(0xb0664a, 0.9), 0, 0, 0, g);
  add(rbox(1.16, 2.0, 0.08, 0.02), whiteM, 0.75, 1.0, -3.43, g); add(rbox(0.98, 1.88, 0.06, 0.02), mat(0x2f8f94, 0.4), 0.75, 0.95, -3.4, g); add(new THREE.PlaneGeometry(0.62, 0.8), new THREE.MeshBasicMaterial({ color: 0xffe2a0 }), 0.75, 1.35, -3.365, g, false); ball(0.04, new THREE.MeshStandardMaterial({ color: 0xffc040, metalness: 0.7, roughness: 0.3 }), 1.12, 0.92, -3.34, g);
  sign(g, 2.0, 0.46, 1300, (c, w, h) => { rr(c, 0, 0, w, h, 50, '#1f5f66'); c.lineWidth = 14; c.strokeStyle = '#ffd21f'; c.beginPath(); c.roundRect(16, 16, w - 32, h - 32, 40); c.stroke(); txt(c, 'DENTIST', w / 2 + 90, h / 2 + 8, 210, '#fff'); tooth2d(c, 200, h / 2, 1.15); }, 0.35, 2.42, -3.42);
  for (const x of [-1.1, 2.5]) { add(rbox(1.2, 1.1, 0.06, 0.02), whiteM, x, 1.3, -3.43, g); add(new THREE.PlaneGeometry(1.05, 0.95), new THREE.MeshBasicMaterial({ map: canvasTex(420, 380, (c, w, h) => { c.fillStyle = '#7fb0c4'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.moveTo(60, h); c.lineTo(200, 0); c.lineTo(280, 0); c.lineTo(140, h); c.fill(); }) }), x, 1.3, -3.39, g, false); add(rbox(1.2, 0.22, 0.22, 0.02), mat(0x8a5a38, 0.7), x, 0.66, -3.32, g); posy(g, x - 0.3, 0.82, -3.3, 1.4, x + 3); posy(g, x + 0.3, 0.82, -3.3, 1.4, x + 5); }
  for (let i = 0; i < 6; i++) { const m = add(new THREE.BoxGeometry(0.24, 0.03, 0.6), mat(i % 2 ? 0xf2e6d0 : 0xd84a4a, 0.7), 0.15 + i * 0.24, 2.0, -3.18, g); m.rotation.x = 0.5; } tree(g, -2.9, -2.6, 1.3); hedge(g, 3.2, -2.9, 1.0, 0.7); }

// ---------- 6. the bathroom ----------
const bathG = indoor('bath', { rep: 1.5, wall: (c, w, h) => { for (let r = 0; r < 9; r++) for (let k = 0; k < 12; k++) { const q = 0.9 + 0.12 * hash(r * 13 + k); c.fillStyle = r > 5 ? `rgb(${70 * q | 0},${120 * q | 0},${150 * q | 0})` : `rgb(${150 * q | 0},${190 * q | 0},${204 * q | 0})`; c.fillRect(k * 86 + 3, r * 86 + 3, 80, 80); } }, floor: (c, w, h) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#d8d2c4' : '#4a6a80'; c.fillRect(i * 128, k * 128, 126, 126); } }, hemi: [0xeaf4fa, 0x7a90a0, 0.58], sun: [0xffeed8, 0.4, [3, 4, 5]], kI: 0.85, ceil: 0xb8c8d0 });
{ const g = bathG; add(rbox(1.5, 1.2, 0.16, 0.03), mat(0x8a5a38, 0.5), 0, 1.72, -3.32, g); add(rbox(1.36, 1.06, 0.1, 0.01), mat(0x5a3a24, 0.7), 0, 1.72, -3.27, g); for (const y of [1.22, 1.55, 1.88]) { add(rbox(1.36, 0.03, 0.14, 0.005), mat(0xb07a48, 0.5), 0, y, -3.19, g); for (let i = 0; i < 9; i++) { const h = 0.12 + 0.12 * hash(i * 3 + y), x = -0.58 + i * 0.145; cyl(0.045, 0.045, h, mat([0xe8743a, 0xffc62e, 0xd85a7a, 0x5ac0a0, 0x8a7aff][(i * 3 + (y * 10 | 0)) % 5], 0.3), x, y + 0.015 + h / 2, -3.17, g); cyl(0.036, 0.036, 0.04, whiteM, x, y + 0.035 + h, -3.17, g); } }
  add(rbox(1.3, 0.14, 0.5, 0.06), whiteM, 0, 0.8, -3.05, g); add(rbox(1.1, 0.72, 0.4, 0.03), mat(0x8a5a38, 0.5), 0, 0.37, -3.1, g); for (const s of [-1, 1]) ball(0.09, glow(1.7, 1.45, 1.05), s * 0.95, 2.0, -3.26, g); add(rbox(0.6, 0.9, 0.06, 0.02), mat(0xe8a04a, 0.9), 2.0, 1.3, -3.34, g); add(rbox(0.7, 0.04, 0.06, 0.01), steel, 2.0, 1.76, -3.33, g); }
const pills = ['ASPIRIN', 'COUGH SYRUP', 'VITAMIN C'].map((s, i) => sign(bathG, 0.95, 0.333, 1024, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 90, ['#3f8a50', '#6a4a9a', '#d8562e'][i]); c.lineWidth = 16; c.strokeStyle = '#fff'; c.beginPath(); c.roundRect(24, 24, w - 48, h - 48, 76); c.stroke(); txt(c, 'SIDE EFFECTS OF', w / 2, 100, 74, '#fff', 800); txt(c, s, w / 2, 232, i === 1 ? 118 : 146, '#ffd21f'); }, 0, 1.98, -1.8));

// ---------- 7. bed, 3 a.m. ----------
const nightG = indoor('bednight', { wall: (c, w, h) => { c.fillStyle = '#33406e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#38467a' : '#2f3b66'; c.fillRect(i * 64, 0, 64, h); } c.fillStyle = '#26305a'; c.fillRect(0, h - 60, w, 60); }, floor: planks([80, 66, 84], '#2a2438'), hemi: [0x8a9ae0, 0x3a3458, 0.55], sun: [0x8aa0ff, 0.4, [3, 4, 4]], key: 0xffd8ac, kI: 0.8, ceil: 0x26305a, env: 0.1 });
{ const g = nightG; add(rbox(1.9, 1.25, 0.12, 0.08), mat(0x7a4e34, 0.5), 0, 0.72, -2.55, g); for (const s of [-1, 1]) ball(0.3, mat(0xc8d0e8, 0.9), s * 0.28, 0.78, -2.36, g, 1.15, 0.7, 0.45); add(rbox(1.75, 0.4, 2.0, 0.1), mat(0xb8c0d8, 0.9), 0, 0.22, -1.5, g);
  const q = []; for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) { const b = rbox(0.37, 0.1, 0.32, 0.045); b.translate(-0.74 + i * 0.37, 0.47 + 0.02 * hash(i * 5 + k), -1.72 + k * 0.31); q.push([b, (i + k) % 2]); } for (const v of [0, 1]) add(mergeGeometries(q.filter((b) => b[1] === v).map((b) => b[0])), mat(v ? 0xc8553d : 0xe0a04a, 0.9), 0, 0, 0, g); add(rbox(1.84, 0.36, 0.14, 0.07), mat(0xe8dcc8, 0.9), 0, 0.56, -1.86, g);
  for (const s of [-1, 1]) { add(rbox(0.5, 0.55, 0.4, 0.03), mat(0x6a4630, 0.5), s * 1.28, 0.28, -2.5, g); } cyl(0.03, 0.06, 0.24, steel, 1.28, 0.67, -2.5, g); add(new THREE.CylinderGeometry(0.11, 0.18, 0.2, 32, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.0, 0.5), side: THREE.DoubleSide }), 1.28, 0.88, -2.5, g, false);
  const ck = add(rbox(0.36, 0.18, 0.12, 0.04), mat(0x22242e, 0.4), -1.26, 0.65, -2.45, g); sign(ck, 0.32, 0.14, 320, (c, w, h) => { c.fillStyle = '#0a0c12'; c.fillRect(0, 0, w, h); txt(c, '3:07', w / 2, h / 2 + 4, 120, '#ff4a4a'); }, 0, 0, 0.062);
  const wm = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.1), new THREE.MeshBasicMaterial({ map: canvasTex(400, 440, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#0e1638'); s.addColorStop(1, '#35447e'); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = '#fff'; c.fillRect(hash(i) * w, hash(i * 3) * h, 3, 3); } c.fillStyle = '#fff2c8'; c.beginPath(); c.arc(270, 130, 54, 0, 7); c.fill(); }) })); wm.position.set(-1.0, 1.95, -3.37); g.add(wm); for (const [w, h, x, y] of [[1.12, 0.07, -1.0, 2.52], [1.12, 0.1, -1.0, 1.38], [0.07, 1.2, -1.53, 1.95], [0.07, 1.2, -0.47, 1.95], [0.04, 1.1, -1.0, 1.95]]) add(rbox(w, h, 0.08, 0.015), mat(0x8a92b8, 0.6), x, y, -3.34, g);
  const f = add(rbox(0.7, 0.8, 0.04, 0.02), mat(0x7a4e34, 0.5), 0.85, 1.95, -3.36, g); sign(f, 0.6, 0.7, 420, (c, w, h) => { c.fillStyle = '#e8a04a'; c.fillRect(0, 0, w, h); tooth2d(c, w / 2, 250, 1.8); }, 0, 0, 0.025); }

// ---------- props that act ----------
// the dentist's arm and its blue glove (points toward -x), and the tongue that finds it
const inkM = mat(0x141110, 0.9), gloveM = new THREE.MeshPhysicalMaterial({ color: 0x2f6fd8, roughness: 0.32, clearcoat: 0.6 });
function mkHand(m) { const g = new THREE.Group(); ball(0.05, m, 0.02, 0, 0, g, 1.05, 0.95, 0.62); for (const [y, l, a] of [[0.036, 0.075, 0.2], [0.012, 0.09, 0.06], [-0.013, 0.085, -0.06], [-0.036, 0.065, -0.22]]) { const f = add(new THREE.CapsuleGeometry(0.0145, l, 8, 16), m, -0.03 - l * 0.45, y + Math.sin(a) * l * 0.5, 0, g); f.rotation.z = Math.PI / 2 - a; } const t = add(new THREE.CapsuleGeometry(0.0155, 0.05, 8, 16), m, -0.012, 0.062, 0.02, g); t.rotation.z = 0.75; const c = add(new THREE.CylinderGeometry(0.036, 0.043, 0.05, 24), m, 0.075, 0, 0, g); c.rotation.z = Math.PI / 2; const r = add(new THREE.TorusGeometry(0.042, 0.007, 10, 28), m, 0.1, 0, 0, g); r.rotation.y = Math.PI / 2; return g; }
const glove = mkHand(gloveM); scene.add(glove);
const armSeg = [0, 1].map(() => add(new THREE.CylinderGeometry(0.0085, 0.0085, 1, 12), inkM, 0, 0, 0, scene)); const elbow = ball(0.0095, inkM, 0, 0, 0, scene);
const UPV = V(0, 1, 0), tmpA = V(0, 0, 0), tmpB = V(0, 0, 0);
function bone(m, a, b) { tmpA.copy(b).sub(a); const l = tmpA.length(); m.position.copy(a).lerp(b, 0.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(UPV, tmpA.divideScalar(l)); }
const tongueM = new THREE.MeshPhysicalMaterial({ color: 0xe8606f, roughness: 0.22, clearcoat: 1 });
const tng = new THREE.Group(); scene.add(tng); { const s = new THREE.Shape(); s.moveTo(0, -0.028); s.bezierCurveTo(0.06, -0.034, 0.1, -0.04, 0.135, -0.032); s.bezierCurveTo(0.175, -0.02, 0.175, 0.02, 0.135, 0.032); s.bezierCurveTo(0.1, 0.04, 0.06, 0.034, 0, 0.028); add(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.009, bevelSegments: 5, curveSegments: 20 }), tongueM, 0, 0, -0.006, tng); const l = add(new THREE.CapsuleGeometry(0.003, 0.085, 6, 8), mat(0xa83348, 0.5), 0.066, 0, 0.0165, tng, false); l.rotation.z = Math.PI / 2; }
const dropM = new THREE.MeshPhysicalMaterial({ color: 0xbfe8ff, roughness: 0.05, transparent: true, opacity: 0.75, clearcoat: 1 }); const drops = Array.from({ length: 12 }, () => { const m = add(new THREE.SphereGeometry(0.009, 12, 10), dropM, 0, 0, 0, scene, false); m.visible = false; return m; });
const bigHand = mkHand(gloveM); mouthG.add(bigHand);
// the bitten hand: a bare cartoon hand with a bandaged, glowing finger
const skinM = mat(0xf0ebe0, 0.75), sore = new THREE.Group(); scene.add(sore); sore.visible = false; let soreTip; { const h = mkHand(skinM); h.scale.setScalar(2.0); h.rotation.z = -Math.PI / 2; h.traverse((m) => { if (m.isMesh && m.geometry.type !== 'SphereGeometry' && m.position.y > 0.005 && m.position.y < 0.02 && m.position.x < -0.03) m.visible = false; }); sore.add(h); soreTip = new THREE.Group(); soreTip.position.set(0.024, 0.09, 0); sore.add(soreTip); const red = new THREE.MeshPhysicalMaterial({ color: 0xe8382e, roughness: 0.3, clearcoat: 0.6, emissive: 0xc01810, emissiveIntensity: 0.35 }); add(new THREE.CapsuleGeometry(0.05, 0.13, 12, 24), red, 0, 0.1, 0, soreTip); const bd = mat(0xf4e6c8, 0.9); for (let i = 0; i < 4; i++) { const r = add(new THREE.TorusGeometry(0.047, 0.013, 12, 32), bd, 0, 0.03 + i * 0.022, 0, soreTip); r.rotation.x = Math.PI / 2 + 0.12 * (i % 2 ? 1 : -1); } cyl(0.018, 0.018, 0.5, inkM, 0, -0.42, 0, sore); for (const [x, y] of [[-0.028, 0.17], [0.005, 0.185], [0.034, 0.165], [-0.02, 0.135], [0.026, 0.13]]) ball(0.0085, mat(0x5a0c08, 0.6), x, y, 0.045, soreTip); }
// the phone
const phScr = dynTex(540, 1080, (c, w, h, a, b) => { c.fillStyle = '#e8edf4'; c.fillRect(0, 0, w, h); rr(c, 0, 0, w, 190, 0, '#2f7f86'); txt(c, '3:07', 74, 40, 30, '#fff', 800); tooth2d(c, 84, 126, 0.5); txt(c, 'DENTIST', 320, 126, 78, '#fff'); const bub = (y, hh, k, lines) => { if (k <= 0) return; c.save(); c.translate(40, y + hh); const z = backOut(k); c.scale(z, z); c.translate(-40, -y - hh); rr(c, 24, y, 492, hh, 44, '#fff'); lines.forEach(([s, yy, sz, col]) => txt(c, s, 270, y + yy, sz, col)); c.restore(); }; bub(240, 270, a, [['SEE YOU IN', 82, 70, '#22303a'], ['2 WEEKS!', 184, 92, '#2f7f86']]); bub(536, 360, b, [['P.S. I BOUGHT', 76, 60, '#22303a'], ['THICKER', 176, 98, '#c8303a'], ['GLOVES', 280, 104, '#c8303a']]); });
const phone = new THREE.Group(); scene.add(phone); phone.visible = false; add(rbox(0.158, 0.31, 0.014, 0.007), mat(0x1c1d24, 0.3, 0.5), 0, 0, 0, phone); add(new THREE.PlaneGeometry(0.146, 0.292), new THREE.MeshBasicMaterial({ map: phScr.tex, color: new THREE.Color(0.8, 0.8, 0.84) }), 0, 0, 0.0075, phone, false);
{ ball(0.052, skinM, 0.045, -0.165, -0.035, phone); add(new THREE.CapsuleGeometry(0.0085, 0.4, 6, 12), inkM, 0.13, -0.37, -0.05, phone).rotation.z = 0.36; add(new THREE.CapsuleGeometry(0.017, 0.055, 8, 14), skinM, 0.078, -0.142, 0.012, phone).rotation.z = 0.75; for (let i = 0; i < 3; i++) add(new THREE.CapsuleGeometry(0.014, 0.03, 8, 12), skinM, -0.082, -0.05 - i * 0.034, 0.002, phone).rotation.z = Math.PI / 2; }
// sparkles, smoke, question marks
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
const disL = [0xff3040, 0xff3040].map((c) => { const l = new THREE.PointLight(c, 0, 6, 1.4); scene.add(l); return l; });
// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95, HM = 1.1, HD = 1.28;      // head heights: standing, in the chair, the dentist
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const popIn = (t, a, step) => { const k = ((t - a) % step) / 0.2; return t < a ? 1 : 0.82 + 0.18 * backOut(clamp(k)); };
const MED = [19.5, 0.62];      // the side effects flip every 0.62 s
// the patient in the chair, and the dentist whose right arm is the 3D one
const me = (ps, id = 'me') => P(id, CHX, (tl, t) => ({ sit: true, arms: 'grip', ...R(ps, tl, t) }), Z0, -0.08);
const doc = (ps) => P('doc', DX, (tl, t) => ({ noL: true, glove: true, mask: true, arms: 'work', prop: 'dmirror', gaze: -0.8, gazeY: 0.5, ...R(ps, tl, t) }), -2.0);
const HOLD = { x: CHX + 0.135, y: 1.0, z: -1.875, ry: -0.5, rz: 0.05 };      // fingers in his mouth
const work = (o = {}) => (t) => ({ ...HOLD, x: HOLD.x + 0.006 * Math.sin(t * 5), y: HOLD.y + 0.006 * Math.sin(t * 7.3), ...R(o, 0, t) });
const LICK = 8.4;      // tongue strokes: radians per second
const tongueAt = (ps, x = -0.3, z = Z0) => P('tongue', x, ps, z);
const swells = (t) => 0.16 + 0.12 * Math.max(0, Math.sin(t * 9));

const SHOTS = [
  // ================= HOOK
  // "I accidentally licked my dentist's hand"
  S(0, 'op', null, mv([0.02, 1.26, 1.02], [0.06, 1.2, 0.8], [0.06, 1.08, Z0], 42, [0, 1.1, Z0]), [me({ eyes: 'bored', mouth: 'open', gaze: -0.3 }), doc((tl, t) => ({ expr: 'shock', gaze: t < 0.9 ? -0.9 : 0, gazeY: t < 0.9 ? 0.5 : 0 }))], { tight: true, hand: work(), lick: 1, scr: ['timer', () => 0] }),
  // "for THREE MINUTES…"  - the timer over their heads
  S(1.82, 'op', 'pull', mv([0.02, 1.42, 0.85], [0.07, 1.52, 1.2], [0.07, 1.42, -2.2], 47, [0.05, 1.2, Z0]), [me({ eyes: 'bored', mouth: 'open', gaze: -0.3 }), doc({ eyes: 'full0', gaze: 0, gazeY: 0 })], { tight: true, hand: work(), lick: 1, scr: ['timer', (t) => 180 * easeInOut(seg(t, 1.86, 2.62))] }),
  // "and didn't even realize it."
  S(3.2, 'op', 'push', on(CHX + 0.03, Z0, HM, 1.75, 1.25, 0.06, 36), [me((tl, t) => ({ eyes: t > 3.7 ? 'smug' : 'bored', mouth: 'open', gaze: 0 })), doc({ expr: 'shock' })], { hand: work(), lick: 1 }),
  // ================= BUILD
  // "So, today I went to the dentist"
  S(4.5, 'street', 'pull', mv([-0.5, 1.36, 1.6], [0.05, 1.5, 1.2], [-0.12, 1.4, -2.6], 51, [-0.3, 1.2, Z0], 0.004, [0.22, 1.42, -2.6]), [P('meW', (tl) => -1.05 + tl * 0.72, (tl, t) => ({ expr: 'grin', gaze: 0.8, walk: true, arms: 'down', bob: true }), Z0)]),
  // "to get a crown fixed."  - the royal tooth
  S(5.86, 'mouth', 'push', mv([CRX - 0.16, 0.95, -0.62], [CRX + 0.06, 0.78, -1.3], [CRX, 0.47, -2.72], 42, [CRX, 0.65, -2.55], 0.004), [], { crown: 5.95, stars: [CRX, 0.82, -2.45, 6.12] }),
  // "My mouth was completely numb,"
  S(6.76, 'op', 'pull', on(CHX, Z0, HM, 1.95, 1.4, 0.1, 36), [me((tl, t) => ({ eyes: t < 7.3 ? 'neutral' : 'bored', mouth: 'numb', gaze: 0.2 * Math.sin(t * 3), arms: t > 7.3 ? 'show' : 'grip', swell: 0.18 }))], { scr: ['xray', () => 0] }),
  // "and everything seemed normal."
  S(8.2, 'op', 'pull', mv([-0.08, 1.34, 1.05], [0.08, 1.26, 0.75], [0.06, 1.16, -2.0], 45, [0, 1.1, Z0]), [me({ eyes: 'neutral', mouth: 'open', arms: 'grip', gaze: -0.2 }), doc((tl, t) => ({ expr: 'laugh', gaze: -0.8 }))], { tight: true, hand: work(), scr: ['xray', () => 0] }),
  // "Until I noticed something weird."
  S(9.3, 'op', 'push', on(CHX + 0.02, Z0, HM, 1.7, 1.18, 0.05, 36), [me((tl, t) => ({ eyes: t < 9.95 ? 'full0' : 'confused', mouth: 'open', gaze: t < 9.95 ? -0.4 : 1.1, gazeY: t < 9.95 ? 0 : 0.8, sweat: t > 10.2 })), doc({ expr: 'neutral' })], { hand: work(), scr: ['xray', () => 0] }),
  // "There was this warm, meaty lump"
  S(10.84, 'mouth', 'push', mv([-0.02, 1.42, 1.25], [0.08, 1.3, 0.8], [0.06, 1.12, -2.1], 47, [0.1, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: t < 11.5 ? 'confused' : 'shock', gaze: 1, arms: 'mug', prop: 'torch' }), -0.34)], { lump: 1 }),
  // "against the inside of my cheek."
  S(12.56, 'mouth', 'push', mv([0.12, 1.32, 0.1], [0.3, 1.28, -0.4], [0.32, 1.2, -2.35], 45, [0.6, 1.2, -2.1], 0.004), [tongueAt((tl, t) => ({ expr: 'shock', gaze: 1, arms: 'poke' }), -0.06, -2.0)], { lump: 1.15 }),
  // "I had never felt anything like it before,"
  S(13.96, 'mouth', 'pull', mv([-0.1, 1.28, 0.75], [0.06, 1.22, 0.5], [0.05, 1.1, Z0], 44, [-0.2, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: 'confused', gaze: 1, gazeY: 0.2, arms: 'poke' }), (tl) => -0.24 + 0.12 * Math.max(0, Math.sin(tl * 7)))], { lump: 1, poke: (t) => Math.max(0, Math.sin((t - 13.96) * 7)) }),
  // "so naturally,"
  S(15.68, 'op', 'pull', on(CHX + 0.02, Z0, HM, 1.75, 1.35, 0.05, 36), [me((tl, t) => ({ eyes: 'shock', mouth: 'open', gaze: 0.8, sweat: true })), doc({ expr: 'neutral' })], { hand: work(), scr: ['xray', () => 0] }),
  // "I started panicking."  - all the alarms
  S(16.5, 'brain', 'zoom', mv([-0.1, 1.5, 1.2], [0.06, 1.42, 0.75], [0, 1.42, -2.2], 49, [0, 1.2, Z0]), [P('brain', (tl) => 0.05 + 0.34 * Math.sin(tl * 7), (tl, t) => ({ expr: 'scream', arms: 'up', walk: true, sweat: true }))], { alarm: true, shakeS: 0.8, scr: ['alarm', (t) => Math.floor(t * 7) % 2] }),
  // "I thought my cheek was swelling"
  S(17.6, 'op', 'pull', on(CHX + 0.06, Z0, HM, 1.95, 1.7, 0.06, 38), [me((tl, t) => ({ eyes: t > 18.3 ? 'shock' : 'confused', mouth: 'numb', gaze: 1, gazeY: 0.6, arms: 'grip', swell: 0.1 + 0.9 * smooth(seg(t, 18.0, 18.75)) }))], { scr: ['xray', () => 0] }),
  // "from the Novocaine."
  S(18.8, 'op', 'push', mv([-0.16, 1.2, 0.0], [-0.08, 1.16, -0.22], [-0.1, 1.08, -1.6], 42, [0.0, 1.12, -1.5], 0.006), [me((tl, t) => ({ eyes: 'shock', mouth: 'numb', gaze: 1, swell: 1, sweat: true }))], { syringe: 18.8 }),
  // "I've always had weird reactions to medication,"  - three small disasters
  S(19.5, 'bath', 'pull', mv([-0.1, 1.42, 0.62], [0.04, 1.38, 0.35], [0, 1.34, Z0], 45, [0, 1.2, Z0]), [0, 1, 2].map((k) => P('me' + (k + 1), 0, (tl, t) => ({ hide: flip(t, MED[0], MED[1], 3) !== k, pop: popIn(t, MED[0], MED[1]), expr: ['yuck', 'shock', 'awkward'][k], arms: ['down', 'shrug', 'cheeks'][k], gaze: 0, swell: 0 }), Z0)), { pills: true }),
  // "so I started poking it with my tongue,"
  S(21.34, 'mouth', 'push', mv([-0.04, 1.3, 0.95], [0.08, 1.24, 0.65], [0.06, 1.14, -2.1], 45, [0.1, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: 'squint', gaze: 1, arms: 'poke' }), (tl) => -0.24 + 0.2 * Math.max(0, Math.sin(tl * 9.5)))], { lump: 1, poke: (t) => Math.max(0, Math.sin((t - 21.34) * 9.5)) }),
  // "trying to figure out what was happening."  - meanwhile, outside
  S(23.08, 'op', 'pull', on(DX - 0.06, -2.0, HD, 2.1, 1.45, 0.08, 36), [me((tl, t) => ({ eyes: 'squint', mouth: 'open', gaze: 0.6 })), doc((tl, t) => ({ eyes: t < 23.75 ? 'full0' : 'shock', gaze: t < 23.75 ? -0.9 : 0, gazeY: t < 23.75 ? 0.9 : 0 }))], { hand: work(), lick: 1 }),
  // "I kept telling myself it couldn't possibly"
  S(24.44, 'brain', 'pull', mv([0.14, 1.52, 1.1], [-0.04, 1.46, 0.75], [0, 1.44, -2.2], 49, [0, 1.2, Z0]), [P('brain', 0, (tl, t) => ({ expr: 'laugh', arms: 'mug', prop: 'mug', gaze: 0 }))], { scr: ['calm', (t) => Math.round(t * 12) / 2] }),
  // "be something serious."
  S(26.04, 'brain', 'push', mv([-0.06, 1.44, 0.3], [0.02, 1.4, 0.0], [0, 1.4, -2.2], 46, [0, 1.2, Z0]), [P('brain', 0, (tl, t) => ({ expr: 'awkward', arms: 'mug', prop: 'mug', gaze: 0.9 * Math.sin(t * 8), sweat: true }))], { scr: ['serious', (t) => Math.round(30 * smooth(seg(t, 26.2, 26.9))) / 30] }),
  // "But no matter how much I investigated,"  - Detective Tongue
  S(27.0, 'mouth', 'pull', mv([-0.12, 1.4, 1.2], [0.08, 1.28, 0.85], [0.04, 1.14, -2.0], 47, [0, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: 'squint', gaze: 0.9, arms: 'mug', prop: 'mag', hat: 'det', badge: true }), (tl) => -0.44 + 0.12 * smooth(clamp(tl / 1.2)))], { lump: 1, clues: true }),
  // "that weird lump wasn't going away."
  S(28.8, 'mouth', 'push', mv([0.12, 1.34, 0.5], [0.22, 1.26, 0.2], [0.2, 1.18, -2.2], 45, [0.55, 1.2, -2.0], 0.005), [tongueAt((tl, t) => ({ expr: 'angry', gaze: 1, arms: 'cross', hat: 'det', badge: true }), -0.16, -1.84)], { lump: 1.1, tape: true, wiggle: true }),
  // "Then, suddenly,"
  S(30.72, 'mouth', 'pull', on(-0.22, Z0, HA, 1.95, 1.4, 0.08, 36), [tongueAt((tl, t) => ({ expr: t < 31.3 ? 'full0' : 'shock', gaze: 0.9, arms: 'down', hat: 'det', badge: true }), -0.22)], { lump: 1 }),
  // "it disappeared."
  S(31.8, 'mouth', 'zoom', mv([0.06, 1.32, 0.95], [0.08, 1.28, 0.72], [0.06, 1.14, -2.1], 46, [0.1, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: t < 32.1 ? 'shock' : 'confused', gaze: t < 32.5 ? 1 : 0, arms: t > 32.3 ? 'shrug' : 'poke', hat: 'det', badge: true }), -0.34)], { lump: (tl, t) => 1 - smooth(seg(t, 31.9, 32.06)), poof: 32.0 }),
  // "And that's when I realized"
  S(32.84, 'op', 'pull', mv([0.0, 1.3, 1.05], [0.06, 1.24, 0.85], [0.06, 1.12, Z0], 43, [0, 1.1, Z0]), [me((tl, t) => ({ eyes: t < 33.4 ? 'neutral' : 'full0', mouth: 'numb', gaze: 1, gazeY: 0 })), doc({ eyes: 'full0', gaze: 0, gazeY: 0 })], { tight: true, drip: true, hand: (t) => { const k = smooth(seg(t, 32.86, 33.35)); return { x: lerp(HOLD.x, 0.08, k), y: lerp(1.0, 1.2, k), z: lerp(HOLD.z, -1.8, k), ry: lerp(-0.5, 0, k), rz: lerp(0.05, -1.35, k) }; }, scr: ['xray', () => 0] }),
  // "what I'd been doing."
  S(33.8, 'op', 'push', on(CHX, Z0, HM + 0.02, 1.6, 1.12, 0.04, 36), [me((tl, t) => ({ eyes: 'shock', mouth: 'numb', gaze: 1.4 * (1 - seg(t, 34.1, 34.2)), blush: smooth(seg(t, 33.9, 34.5)), sweat: true }))]),
  // "I hadn't been touching a lump in my cheek."
  S(34.62, 'mouth', 'pull', mv([-0.02, 1.38, 1.0], [0.08, 1.3, 0.7], [0.06, 1.14, -2.1], 46, [0.1, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: t < 35.5 ? 'squint' : 'confused', gaze: 1, arms: 'poke' }), (tl) => -0.24 + 0.2 * Math.max(0, Math.sin(tl * 9.5)))], { lump: 1, poke: (t) => Math.max(0, Math.sin((t - 34.62) * 9.5)), mood: 'flash', cross: 35.55 }),
  // "I'd been gently licking and stroking"  - the lights come on
  S(36.44, 'mouth', 'push', mv([-0.02, 1.32, 0.8], [0.12, 1.24, 0.45], [0.12, 1.14, -2.1], 45, [0.15, 1.15, Z0]), [tongueAt((tl, t) => ({ expr: t < 36.75 ? 'squint' : 'laugh', gaze: 1, arms: 'poke' }), (tl) => -0.16 + 0.07 * Math.sin(tl * 8), Z0 + 0.02)], { big: 1, stars: [0.62, 1.22, -1.75, 36.5] }),
  // "my DENTIST'S HAND"
  S(38.22, 'op', 'zoom', mv([0.03, 1.22, 0.42], [0.06, 1.2, 0.2], [0.06, 1.12, -1.75], 43, [0.06, 1.15, -1.75], 0.009), [me({ eyes: 'shock', mouth: 'numb', gaze: 1, blush: 0.6 }), doc({ expr: 'shock', gaze: -0.7 })], { tight: true, drip: true, hand: (t) => ({ x: 0.06, y: 1.13 + 0.006 * Math.sin(t * 9), z: -1.3, ry: 0, rz: -1.45 + 0.05 * Math.sin(t * 11) }) }),
  // "with my tongue for the last three minutes."
  S(39.14, 'op', 'pull', mv([0.04, 1.42, 0.9], [0.07, 1.5, 1.2], [0.07, 1.42, -2.2], 47, [0.05, 1.2, Z0]), [me((tl, t) => ({ eyes: 'full0', mouth: 'numb', gaze: 0, blush: 0.7 })), doc({ eyes: 'full0', gaze: 0, gazeY: 0 })], { tight: true, drip: true, hand: () => ({ x: 0.08, y: 1.2, z: -1.8, ry: 0, rz: -1.35 }), scr: ['timer', () => 180] }),
  // "Apparently, my numb mouth"
  S(40.86, 'brain', 'push', mv([-0.14, 1.5, 1.15], [0.04, 1.44, 0.75], [0, 1.44, -2.2], 49, [0, 1.2, Z0]), [P('brain', -0.05, (tl, t) => ({ expr: t < 41.6 ? 'tired' : 'yawn', arms: 'mug', prop: 'mug', gaze: 0 }))], { scr: ['aware', (t) => 1 - 0.3 * seg(t, 41.0, 42.1)] }),
  // "had completely destroyed my"
  S(42.2, 'brain', 'push', mv([0.1, 1.56, 0.1], [0.02, 1.62, -0.5], [0, 1.66, -3.3], 47, [0, 1.8, -3.2], 0.004), [P('brain', 0.95, { expr: 'shock', arms: 'cheeks', gaze: -1 }, -2.35)], { alarm: true, shakeS: 0.4, scr: ['aware', (t) => Math.round(100 * (0.7 * (1 - smooth(seg(t, 42.3, 43.2))))) / 100] }),
  // "situational awareness."
  S(43.36, 'brain', 'pull', mv([-0.04, 1.46, 0.5], [0.03, 1.5, 0.95], [0, 1.44, -2.2], 48, [0, 1.2, Z0]), [P('brain', 0, (tl, t) => ({ eyes: 'bored', mouth: 'numb', arms: 'shrug', gaze: 0 }))], { dead: true, smoke: true, scr: ['off', () => 0] }),
  // "The dentist didn't say a word,"  - silence
  S(44.46, 'op', 'pull', on(DX, -2.0, HD, 1.95, 1.35, 0.06, 36), [me({ eyes: 'full0', mouth: 'numb', gaze: 1, blush: 0.5 }), doc((tl, t) => ({ eyes: 'full0', gaze: 0, gazeY: 0, glove: true, prop: null }))], { drip: true, hand: (t) => ({ x: 0.1, y: 1.08, z: -1.82, ry: 0, rz: -1.35 }) }),
  // "so I only realized how embarrassing"
  S(45.72, 'desk', 'pull', mv([-1.3, 1.3, 1.25], [-0.85, 1.22, 0.85], [-1.15, 1.04, Z0], 46, [-1.0, 1.1, Z0], 0.005, [-0.75, 1.06, Z0]), [P('meW', (tl) => -1.5 + 0.75 * smooth(clamp(tl / 1.0)), (tl, t) => ({ eyes: t < 46.65 ? 'neutral' : 'full0', mouth: 'numb', walk: t < 46.7, arms: 'down', gaze: t < 46.65 ? 0.8 : 0, blush: 0.9 * smooth(seg(t, 46.7, 47.2)), swell: 0.1 }))]),
  // "it was afterward."
  S(47.12, 'desk', 'push', on(-0.75, Z0, HA, 1.7, 1.2, 0.05, 36), [P('meW', -0.75, (tl, t) => ({ expr: 'scream', arms: 'cheeks', blush: 1, sweat: true }))], { steam: [-0.75, 1.42, -1.96] }),
  // "When I saw her at checkout,"
  S(48.02, 'desk', 'pull', mv([0.06, 1.36, 1.2], [0.0, 1.28, 0.95], [0.02, 1.14, -2.1], 47, [0, 1.1, Z0]), [P('meW', (tl) => -0.62 + 0.2 * smooth(clamp(tl / 0.7)), (tl, t) => ({ expr: 'awkward', gaze: 1, arms: tl < 0.7 ? 'down' : 'wave', walk: tl < 0.7, blush: 0.55 })), P('doc', 0.6, { expr: 'neutral', gaze: -1, arms: 'hold' }, -2.72)]),
  // "I apologized"
  S(49.14, 'desk', 'push', on(-0.42, Z0, HA, 1.75, 1.35, 0.06, 36), [P('meW', -0.42, (tl, t) => ({ expr: 'sad', talk: true, gaze: 1, arms: 'clap', blush: 0.6, sweat: true }))]),
  // "and told her my brain had apparently mistaken her hand"
  S(50.02, 'brain', 'pull', mv([0.12, 1.56, 0.95], [-0.02, 1.52, 0.5], [0, 1.54, -2.4], 49, [0, 1.3, -2.2]), [P('brain', -0.35, (tl, t) => ({ expr: t < 51.0 ? 'squint' : 'shock', arms: 'point', gaze: 0.6, gazeY: -0.8 }))], { scr: ['scan', (t) => Math.round(30 * (0.5 + 0.5 * Math.sin(t * 5))) / 30] }),
  // "for a medical emergency."  - the big red button
  S(51.86, 'brain', 'zoom', mv([0.04, 1.42, 1.0], [0.1, 1.36, 0.7], [0.08, 1.3, -2.1], 48, [0.2, 1.1, Z0]), [P('brain', 0.05, (tl, t) => ({ expr: 'scream', arms: t < 52.02 ? 'raise' : 'slam', sweat: true }))], { alarm: true, slam: 52.06, scr: ['emerg', (t) => Math.floor(t * 7) % 2] }),
  // "But her response"
  S(53.0, 'desk', 'pull', mv([-0.02, 1.32, 1.2], [0.05, 1.26, 0.95], [0.04, 1.14, -2.1], 46, [0, 1.1, Z0]), [P('meW', -0.42, { expr: 'awkward', gaze: 1, arms: 'clap', blush: 0.5 }), P('doc', 0.6, (tl, t) => ({ expr: 'sly', gaze: -1, arms: 'hold', talk: false }), -2.72)]),
  // "somehow made everything even funnier."
  S(53.82, 'desk', 'push', on(0.6, -2.72, HD, 2.1, 1.55, 0.06, 36), [P('doc', 0.6, (tl, t) => ({ expr: t < 54.35 ? 'sly' : 'laugh', gaze: -0.5, arms: t < 54.35 ? 'hold' : 'cover', bob: t > 54.35 }), -2.72)]),
  // ================= EXPLANATION
  // "She told me she'd actually been bitten"
  S(55.3, 'desk', 'push', on(0.7, -2.72, HD + 0.02, 2.0, 1.72, -0.04, 38), [P('doc', 0.6, (tl, t) => ({ expr: 'awkward', gaze: 0.3, talk: true, arms: 'wave', band: 1 }), -2.72)], { fingers: 55.95 }),
  // "by three patients in the past few weeks,"
  S(56.6, 'op', 'pull', mv([-0.06, 1.5, 1.6], [0.06, 1.44, 1.3], [0.04, 1.4, -2.2], 49, [0, 1.2, -1.7]), [P('p1', -0.45, (tl, t) => ({ hide: t < 56.66, pop: 0.6 + 0.4 * pop(t, 56.66), eyes: 'angry', mouth: 'bite', arms: 'ears' }), -1.62), P('p2', 0.05, (tl, t) => ({ hide: t < 56.86, pop: 0.6 + 0.4 * pop(t, 56.86), eyes: 'squint', mouth: 'bite', arms: 'hold' }), -1.6), P('p3', 0.54, (tl, t) => ({ hide: t < 57.1, pop: 0.6 + 0.4 * pop(t, 57.1), eyes: 'grin', mouth: 'bite', arms: 'up' }), -1.62)], { tight: true, scr: ['bites', (t) => (t < 56.7 ? 0 : t < 56.9 ? 1 : t < 57.14 ? 2 : 3)] }),
  // "and one bite had even gotten infected."
  S(58.36, 'desk', 'push', mv([0.46, 1.38, 0.0], [0.56, 1.32, -0.4], [0.55, 1.2, -1.75], 44, [0.55, 1.24, -1.7], 0.01), [P('doc', 0.9, { expr: 'sad', gaze: -1, gazeY: 0.2, noL: true, arms: 'down' }, -2.72)], { sore: [0.4, 1.12, -1.7] }),
  // ================= PAYOFF
  // "So apparently,"
  S(60.18, 'desk', 'pull', mv([0.08, 1.34, 1.2], [0.03, 1.28, 0.95], [0.04, 1.14, -2.1], 46, [0, 1.1, Z0]), [P('meW', -0.42, (tl, t) => ({ expr: 'confused', gaze: 1, arms: 'eat', blush: 0.3 })), P('doc', 0.6, { expr: 'smug', gaze: -1, arms: 'shrug' }, -2.72)]),
  // "being licked by a confused raccoon"
  S(61.06, 'op', 'zoom', mv([-0.04, 1.24, 0.95], [0.05, 1.18, 0.7], [0.04, 1.1, Z0], 41, [-0.1, 1.1, Z0]), [me((tl, t) => ({ eyes: 'confused', mouth: 'open', gaze: Math.sin(t * 4) }), 'coon'), doc((tl, t) => ({ expr: 'laugh' }))], { tight: true, hand: work(), lick: 1, scr: ['coon', () => 0] }),
  // "was the better option."
  S(62.56, 'op', 'pull', mv([0.02, 1.48, 0.9], [0.07, 1.54, 1.2], [0.07, 1.46, -2.2], 47, [0.05, 1.2, Z0]), [me((tl, t) => ({ expr: 'grin', arms: 'grip' }), 'coon'), doc({ expr: 'smug', gaze: 0, gazeY: 0, mask: false, noL: false, prop: null, arms: 'guns' })], { tight: true, scr: ['rank', (t) => (t < 62.66 ? 0 : t < 62.95 ? 1 : 2)] }),
  // "Honestly, I don't think"
  S(63.6, 'bednight', 'pull', mv([-0.14, 1.46, 0.65], [0.04, 1.36, 0.1], [0, 1.1, -2.2], 45, [0, 1.1, -2.2]), [P('meP', 0, (tl, t) => ({ eyes: 'full0', mouth: 'full0', gaze: 0, arms: 'hold', blush: 0.35 }), -2.2)]),
  // "I'll ever recover from this appointment."  - one new message; the last move flies on into frame 1
  S(64.56, 'bednight', 'push', mv([0.0, 1.24, 0.1], [-0.02, 1.2, -0.2], [-0.03, 1.12, -1.2], 43, [0.05, 1.12, -1.1], 0.008), [P('meP', -0.21, (tl, t) => ({ expr: t < 65.7 ? 'awkward' : 'scream', gaze: 1, gazeY: 0.6, arms: 'down', blush: 0.7 }), -2.2)], { phone: [0.07, 1.15, -1.1, 64.72, 65.3] }),
];
export const total = 4000 / 60;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || s.tight || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.58) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'day'; });
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.at) s = x; return s; };

// ---------- transitions: designed into the camera. Whips only where the story turns sideways, punch-ins only on the 3 big beats ----------
// a shot can name its own way in with `tr`; otherwise kindOf picks it from where the camera has to go
// No hard cuts: every cut is a camera move that carries you into the next shot (owner's rule: "every transition sends you somewhere").
//  push  - next shot is closer / same subject: fly forward through the cut and keep going
//  pull  - next shot is wider: fly back through the cut and land in the wide
//  whip  - next shot is the other person / another part of the room: whip toward where it is (patient left, dentist right)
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
  pills.forEach((m, i) => { const on = !!s.pills && flip(t, MED[0], MED[1], 3) === i; m.visible = on; if (on) m.scale.set(1, Math.max(0.02, backOut(seg(t, MED[0] + i * MED[1], MED[0] + i * MED[1] + 0.2))), 1); });
  if (s.scr) (s.set === 'brain' ? bigScr : wallScr).set(s.scr[0], Math.round(s.scr[1](t) * 1000) / 1000); else if (s.set === 'op') wallScr.set('xray', 0);
  // the alarm lamps
  { const k = s.alarm ? 0.5 + 0.5 * Math.sin(t * 22) : 0; beacons.forEach((m) => m.material.color.setRGB(0.35 + 3.2 * k, 0.05 + 0.1 * k, 0.08 + 0.1 * k)); disL.forEach((l, i) => { l.intensity = s.alarm ? 5 * k : 0; l.position.set(i ? 1.5 : -1.5, 2.1, -1.9); }); }
  btnCap.position.y = 0.84 - (s.slam && t > s.slam ? 0.075 * Math.exp(-(t - s.slam) * 2.5) + 0.015 : 0);
  // the dentist's arm
  { const h = s.hand && s.hand(t), v = !!h; glove.visible = elbow.visible = v; armSeg.forEach((m) => { m.visible = v; });
    if (v) { glove.position.set(h.x, h.y, h.z); glove.rotation.set(0, h.ry, h.rz); glove.updateMatrixWorld(); const sh = V(DX - 0.15, 0.985, -1.97), wr = glove.localToWorld(V(0.1, 0, 0)), el = sh.clone().lerp(wr, 0.5); el.y -= 0.16; el.x += 0.06; elbow.position.copy(el); bone(armSeg[0], sh, el); bone(armSeg[1], el, wr); }
    tng.visible = !!s.lick; if (s.lick) { const k = Math.sin(t * LICK); tng.position.set(CHX + 0.005, 0.985 + 0.012 * k, -1.93); tng.rotation.set(0.0, -0.62, 0.12 + 0.5 * k); tng.scale.set(1.12 + 0.12 * Math.cos(t * LICK), 1, 1); }
    drops.forEach((m, i) => { const on = v && (s.drip || s.lick); m.visible = false; if (!on) return; const q = (t * 1.1 + i / drops.length + hash(i)) % 1; m.visible = q < 0.85; const k = Math.max(0, q - 0.3); m.position.set(h.x + 0.09 * (hash(i * 3) - 0.6), h.y - 0.045 - 1.5 * k * k, h.z + 0.035 + 0.02 * hash(i * 5)); const z = Math.min(1, q / 0.25) * (0.7 + 0.8 * hash(i * 7)); m.scale.set(z, z * (1.2 + 2 * k), z); }); }
  // the lump, the glove it really was, and the detective's kit
  { const L = R(s.lump ?? 0, 0, t), pk = s.poke ? s.poke(t) : 0, w = s.wiggle ? 0.09 * Math.sin(t * 11) * Math.max(0, Math.sin(t * 2.6)) : 0; lump.visible = L > 0.01; const b = L * (1 + 0.035 * Math.sin(t * 5.2)); lump.scale.set(Math.max(0.01, b * (1 - 0.16 * pk)), Math.max(0.01, b * (1 + 0.1 * pk)), Math.max(0.01, b)); lump.position.set(LP.x + 0.07 * pk, LP.y, LP.z); lump.rotation.z = w + 0.05 * Math.sin(t * 23) * pk;
    bigHand.visible = !!s.big; if (s.big) { bigHand.scale.setScalar(4.9 * (0.9 + 0.1 * pop(t, s.at, 0.3))); bigHand.position.set(0.66, 1.2 + 0.015 * Math.sin(t * 8), -1.98); bigHand.rotation.set(0, -0.25, 0.06 * Math.sin(t * 8)); }
    clues.visible = !!s.clues; tape.visible = !!s.tape; crossM.visible = s.cross !== undefined && t >= s.cross; if (crossM.visible) crossM.scale.setScalar(1.7 - 0.7 * easeOut(seg(t, s.cross, s.cross + 0.14))); }
  royal.rotation.z = s.crown ? 0.2 * Math.sin((t - s.crown) * 12) * Math.exp(-(t - s.crown) * 0.8) - 0.12 : -0.12; royal.position.y = 0.62 + (s.crown ? 0.05 * Math.abs(Math.sin((t - s.crown) * 6)) : 0);
  syringe.visible = !!s.syringe; if (s.syringe) { const k = easeOut(seg(t, s.syringe, s.syringe + 0.3)); syringe.position.set(0.055, 1.13 + 0.35 * (1 - k), -1.32); syringe.rotation.set(0.12, -0.42 + 0.08 * Math.sin(t * 3), 0.42 + 0.03 * Math.sin(t * 9)); syringe.scale.setScalar(0.72); }
  sore.visible = !!s.sore; if (s.sore) { sore.position.set(...s.sore); sore.rotation.set(0, 0.12 * Math.sin(t * 1.8), 0.05 * Math.sin(t * 3)); soreTip.scale.setScalar(1 + 0.11 * Math.pow(Math.max(0, Math.sin(t * 9)), 2)); }
  phone.visible = !!s.phone; if (s.phone) { const [x, y, z, a, b] = s.phone; phone.position.set(x, y + 0.004 * Math.sin(t * 2.1) + 0.012 * spring(t, a, 9, 9), z); phone.rotation.set(-0.06, -0.1 + 0.04 * Math.sin(t * 1.4), -0.04); phScr.set(Math.round(30 * seg(t, a, a + 0.24)) / 30, Math.round(30 * seg(t, b, b + 0.24)) / 30); }
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.poof) { const q = t - s.poof; if (q > 0 && q < 0.55) { m.visible = true; const k = easeOut(q / 0.55), a = i * 0.5236; m.position.set(LP.x + Math.cos(a) * 0.5 * k, LP.y + Math.sin(a) * 0.45 * k, LP.z + 0.35); m.scale.setScalar(0.5 + 1.0 * k); m.material.opacity = 0.85 * (1 - k); } }
    if (s.steam) { const k = (t * 1.3 + i / 12) % 1, sd = i % 2 ? 1 : -1; m.visible = true; m.position.set(s.steam[0] + sd * (0.2 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.6 * k); m.material.opacity = 0.8 * (1 - k); }
    if (s.smoke) { const k = (t * 0.55 + i / 12) % 1; m.visible = true; m.position.set(-0.9 + (i % 4) * 0.6 + 0.06 * Math.sin(i * 2 + t * 2), 0.95 + k * 1.2, -2.7); m.scale.setScalar(0.5 + 1.1 * k); m.material.opacity = 0.17 * Math.sin(Math.PI * k); } });
  qMarks.forEach((m, i) => { const z = s.zzz !== undefined, st = (s.qs ?? s.zzz ?? 0) + i * 0.16; m.visible = s.qs !== undefined && t >= st; if (!m.visible) return; const a = Math.PI * (0.1 + 0.2 * i), k = pop(t, st, 0.28); m.position.set(-Math.cos(a) * 0.36, HA + 0.14 + Math.sin(a) * 0.27 + 0.012 * Math.sin(t * 5 + i), Z0 + 0.02); m.scale.setScalar(Math.max(0.001, k * 0.7)); m.rotation.z = 0.35 * Math.cos(a) + 0.12 * Math.sin(t * 6 + i * 2); void z; });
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
  const E = SETS[s.set], night = !!s.dead, dim = night ? 0.45 : 1, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim; 
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * (night ? 0.12 : 1); sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (night ? 0.7 : 1);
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
  if (s.slam !== undefined) { const e = 0.03 * spring(t, s.slam, 9, 9); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set(['accidentally', 'licked', 'three', 'minutes', 'realize', 'dentist', 'crown', 'numb', 'normal', 'weird', 'warm', 'meaty', 'lump', 'cheek', 'never', 'naturally', 'panicking', 'swelling', 'novocaine', 'reactions', 'poking', 'tongue', 'happening', 'myself', 'possibly', 'serious', 'investigated', 'away', 'suddenly', 'disappeared', 'realized', 'gently', 'licking', 'stroking', "dentist's", 'hand', 'destroyed', 'situational', 'awareness', 'word', 'embarrassing', 'checkout', 'apologized', 'brain', 'mistaken', 'medical', 'emergency', 'response', 'funnier', 'bitten', 'patients', 'weeks', 'bite', 'infected', 'confused', 'raccoon', 'better', 'honestly', 'recover', 'appointment']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/\u2019/g, "'").replace(/[^a-z0-9*'-]/g, ''); w.hi = KEYWORDS.has(k); void hit; }); });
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
