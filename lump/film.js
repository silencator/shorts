// "The lump" - 2D code-drawn characters in nine small 3D worlds.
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

// ---------- nine small worlds, all built around the origin; one is visible at a time ----------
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


const flesh = (col, r = 0.32, o = {}) => new THREE.MeshPhysicalMaterial({ color: col, roughness: r, clearcoat: 0.7, clearcoatRoughness: 0.3, ...o });
const add1 = (col, op) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const frame3 = (g, w, h, x, y, z, col, px, draw) => { const f = add(rbox(w + 0.1, h + 0.1, 0.05, 0.02), mat(col, 0.5), x, y, z, g); sign(f, w, h, px, draw, 0, 0, 0.03); return f; };
const plant = (g, x, z, pot = 0xe8a04a) => { cyl(0.15, 0.11, 0.3, mat(pot, 0.6), x, 0.15, z, g); balls(g, Array.from({ length: 36 }, (_, i) => { const a = i * 2.4, r = 0.047 * Math.sqrt(i); return [x + Math.cos(a) * r, 0.5 + 0.62 * hash(i) - r * 0.35, z + Math.sin(a) * r, 0.088, [0x3f8a50, 0x55a45e, 0x2f7042][i % 3], 0.55, 1.6, 0.55]; })); };

// ---------- 1 + 2. two doctor's rooms: a wood-panelled one from the old days, a modern tiled one ----------
const wallScr = dynTex(1100, 700, (c, w, h, k, v) => { c.fillStyle = '#10202c'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(90,200,220,0.14)'; c.lineWidth = 2; for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(i * 100, 0); c.lineTo(i * 100, h); c.moveTo(0, i * 70); c.lineTo(w, i * 70); c.stroke(); }
  if (k === 'age') { txt(c, 'AGE', w / 2, 120, 150, '#ffd21f'); txt(c, String(v), w / 2, 440, 440, '#fff'); }
  if (k === 'years') { txt(c, String(Math.round(v)), w / 2, 270, 440, v >= 35 ? '#ff4a4a' : '#7dffb0'); txt(c, 'YEARS', w / 2, 575, 170, '#fff'); }
  if (k === 'who') { txt(c, '???', w / 2, 330, 480, '#ffd21f'); }
  if (k === 'mumps') { txt(c, 'DIAGNOSIS:', w / 2, 130, 120, '#cfe4ff'); txt(c, 'MUMPS!', w / 2, 400, 220, '#ffd21f'); }
  if (k === 'sum') { txt(c, 'MUMPS', w / 2, 160, 200, '#cfe4ff'); txt(c, 'AGAIN?', w / 2, 360, 200, '#ffd21f'); if (v > 0) { c.save(); c.translate(w / 2, 400); c.rotate(-0.12); c.scale(2 - v, 2 - v); rr(c, -430, -110, 860, 220, 40, '#d8202c'); txt(c, 'NONSENSE', 0, 8, 150, '#fff'); c.restore(); } }
  if (k === 'scan') { c.save(); c.translate(270, 0); c.fillStyle = '#2a5a6c'; c.beginPath(); c.arc(0, 210, 150, 0, 7); c.fill(); c.fillRect(-62, 320, 124, 130); c.beginPath(); c.roundRect(-210, 420, 420, 340, 90); c.fill(); c.fillStyle = '#7ec8dc'; c.fillRect(-22, 300, 44, 400); c.fillStyle = '#ff5a5a'; c.beginPath(); c.arc(-16, 372, 38, 0, 7); c.arc(16, 372, 38, 0, 7); c.fill(); c.fillStyle = '#141110'; for (const d of [-1, 1]) { c.beginPath(); c.arc(d * 15, 366, 7, 0, 7); c.fill(); } c.lineWidth = 9; c.strokeStyle = '#ff5a5a'; c.lineCap = 'round'; c.beginPath(); c.moveTo(46, 372); c.lineTo(92, 330 + 24 * Math.sin(v)); c.stroke(); c.restore(); txt(c, 'RESULT:', 760, 170, 110, '#cfe4ff'); txt(c, 'NOTHING', 760, 330, 106, '#7dffb0'); txt(c, 'HERE :)', 760, 480, 118, '#7dffb0'); }
  if (k === 'anx') { txt(c, "IT'S ALL IN", w / 2, 170, 150, '#cfe4ff'); txt(c, 'YOUR HEAD', w / 2, 340, 148, '#ffd21f'); rr(c, 160, 480, w - 320, 120, 60, '#060a14'); rr(c, 172, 492, Math.max(110, (w - 344) * v), 96, 48, '#ff5a4a'); txt(c, 'ANXIETY', w / 2, 542, 78, '#fff'); }
  if (k === 'shots') { txt(c, 'ALLERGY SHOT', w / 2, 120, 126, '#ffd21f'); txt(c, '#' + Math.round(v), w / 2, 420, 380, '#fff'); }
  if (k === 'best') { txt(c, 'BEST DOCTOR', w / 2, 130, 132, '#cfe4ff'); txt(c, 'A BONE', w / 2, 350, 220, '#ffd21f'); txt(c, '\u2605\u2605\u2605\u2605\u2605', w / 2, 560, 130, '#ffb01e'); } });
const EX = -0.1;      // where the patient sits
function clinic(name, o) {
  const g = indoor(name, o); add(rbox(1.42, 0.94, 0.06, 0.03), mat(o.dark, 0.4), 0.02, 2.1, -3.36, g); add(new THREE.PlaneGeometry(1.32, 0.84), new THREE.MeshBasicMaterial({ map: wallScr.tex, color: new THREE.Color(0.92, 0.92, 0.92) }), 0.02, 2.1, -3.325, g, false);
  frame3(g, 0.5, 1.05, -1.12, 1.9, -3.36, o.trim, 400, (c, w, h) => { c.fillStyle = '#f6f2e6'; c.fillRect(0, 0, w, h); [['N', 230, 150], ['O I', 170, 340], ['D E A', 120, 500], ['S O R R Y', 72, 620], ['A B O U T', 46, 706], ['T H A T', 32, 766]].forEach(([s, z, y]) => txt(c, s, w / 2, y, z, '#1b2430')); });
  frame3(g, 0.56, 0.9, 1.16, 1.95, -3.36, o.trim, 500, (c, w, h) => { c.fillStyle = '#ffe0b8'; c.fillRect(0, 0, w, h); c.fillStyle = '#e88a7a'; c.beginPath(); c.arc(w / 2, 260, 150, 0, 7); c.fill(); c.fillRect(w / 2 - 70, 380, 140, 150); c.beginPath(); c.roundRect(60, 500, w - 120, 400, 90); c.fill(); c.fillStyle = '#b8404a'; c.fillRect(w / 2 - 18, 330, 36, 330); c.lineWidth = 12; c.strokeStyle = '#1b2430'; c.beginPath(); c.moveTo(w / 2 + 24, 430); c.lineTo(400, 380); c.stroke(); txt(c, '?', 430, 370, 110, '#1b2430'); txt(c, 'THE THROAT', w / 2, 750, 62, '#fff'); });
  add(rbox(1.15, 0.13, 0.62, 0.05), new THREE.MeshPhysicalMaterial({ color: o.pad, roughness: 0.45, clearcoat: 0.35 }), EX, 0.6, -2.32, g); add(rbox(1.0, 0.46, 0.5, 0.02), mat(o.cab, 0.55), EX, 0.3, -2.34, g); add(rbox(0.5, 0.008, 0.63, 0.002), mat(0xffffff, 0.9), EX, 0.668, -2.32, g); for (const s of [-1, 1]) add(rbox(0.14, 0.02, 0.02, 0.005), steel, EX + s * 0.25, 0.4, -2.08, g); add(rbox(0.7, 0.09, 0.2, 0.02), mat(o.cab, 0.5), EX, 0.05, -1.98, g);
  add(rbox(1.3, 0.82, 0.5, 0.02), mat(o.cab, 0.5), 2.0, 0.41, -3.1, g); add(rbox(1.4, 0.05, 0.56, 0.015), mat(0xe0dacb, 0.3), 2.0, 0.85, -3.08, g); for (const [x, h, c] of [[1.45, 0.24, 0xe8743a], [1.62, 0.17, 0x5ac0a0], [1.8, 0.26, 0xd85a7a], [1.98, 0.18, 0xffc62e]]) cyl(0.055, 0.055, h, mat(c, 0.35), x, 0.875 + h / 2, -3.05, g);
  plant(g, -1.5, -2.95, o.pot); return g; }
const clinA = clinic('clinA', { rep: 1.5, wall: (c, w, h) => { c.fillStyle = '#c89a4e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 20; i++) for (let k = 0; k < 9; k++) { c.fillStyle = (i + k) % 2 ? '#d8ac5e' : '#b98a40'; c.beginPath(); c.arc(i * 54 + 27, k * 54 + 27, 17, 0, 7); c.fill(); } c.fillStyle = '#7a4a2a'; c.fillRect(0, h * 0.62, w, h * 0.38); for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#84522f' : '#6f4224'; c.fillRect(i * 64, h * 0.64, 61, h); } c.fillStyle = '#e8c890'; c.fillRect(0, h * 0.62 - 6, w, 14); }, floor: (c, w, h) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#d8c8a0' : '#8a6a48'; c.fillRect(i * 128, k * 128, 126, 126); } }, hemi: [0xffeedc, 0xa07858, 0.6], sun: [0xffe0b8, 0.4, [-3, 4, 5]], key: 0xffe8cc, kI: 0.85, ceil: 0xd8c0a4, dark: 0x3a2416, trim: 0x7a4a2a, pad: 0x3f7f5a, cab: 0x8a5a38, pot: 0xc8553d });
const clinB = clinic('clinB', { rep: 1.5, wall: (c, w, h) => { c.fillStyle = '#4f93a8'; c.fillRect(0, 0, w, h); grain(c, w, h, 2400, '20,60,60', 0.08); const y0 = h * 0.58; for (let r = 0; r < 6; r++) for (let k = 0; k < 12; k++) { const q = 0.93 + 0.09 * hash(r * 13 + k); c.fillStyle = `rgb(${190 * q | 0},${214 * q | 0},${216 * q | 0})`; c.fillRect(k * 86 + 3, y0 + r * 58 + 3, 80, 52); } c.fillStyle = '#ff8a5a'; c.fillRect(0, y0 - 14, w, 16); }, floor: (c, w, h) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#c4d4d8' : '#6f9aa8'; c.fillRect(i * 128, k * 128, 126, 126); } }, hemi: [0xeaf6f4, 0x7a9a96, 0.6], sun: [0xffeed8, 0.42, [-3, 5, 4]], key: 0xfff0dc, kI: 0.86, ceil: 0xb8ccc8, dark: 0x22303a, trim: 0xe8eef0, pad: 0xe0704a, cab: 0x3f6f86, pot: 0xffc62e });

// ---------- 3. inside the throat, where somebody lives ----------
const throatG = mkSet('throat', { bg: 0x2a0a12, fog: [4.4, 9.5], hemi: [0xffc8c0, 0x7a2838, 0.6], sun: [0xffa8a0, 0.35, [2, 4, 5]], key: 0xffe0c4, kI: 0.95, env: 0.2 });
{ const g = throatG, ge = new THREE.SphereGeometry(4.2, 96, 64), p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 - 0.03 * Math.sin(x * 5 + 1.5 * Math.sin(y * 2)) - 0.02 * Math.sin(y * 7 + x * 2); p.setXYZ(i, x * k, y * k, z * k); } ge.computeVertexNormals(); const m = add(ge, flesh(0xb84a60, 0.42, { side: THREE.BackSide }), 0, 1.2, 0.35, g); m.castShadow = false; m.scale.set(1, 0.66, 0.95);
  const fl = new THREE.PlaneGeometry(8, 6, 80, 60), q = fl.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, 0.025 * Math.sin(q.getX(i) * 6) * Math.sin(q.getY(i) * 5)); fl.computeVertexNormals(); const f = add(fl, flesh(0xc85a70, 0.35), 0, -0.03, 0, g); f.rotation.x = -Math.PI / 2;
  // the way down: a dark hole ringed with muscle
  const hole = add(new THREE.CircleGeometry(0.78, 48), new THREE.MeshBasicMaterial({ color: 0x1c050a, fog: false }), 0, 1.62, -3.42, g, false); hole.scale.y = 1.05; [[0.86, -3.36, 0xd8667a], [1.08, -3.22, 0xc4566c], [1.36, -3.02, 0xd8667a], [1.72, -2.8, 0xc4566c]].forEach(([r, z, col], i) => { const t = add(new THREE.TorusGeometry(r, 0.13 + 0.02 * i, 18, 72), flesh(col, 0.3), 0, 1.56, z, g); t.scale.y = 1.02; });
  for (const s of [-1, 1]) { const a = add(new THREE.TorusGeometry(0.95, 0.12, 16, 40, 2.2), flesh(0xe0788a, 0.28), s * 1.2, 0.55, -2.72, g); a.rotation.z = s > 0 ? 1.7 : -0.75; } }
const uvula = new THREE.Group(); uvula.position.set(0, 2.98, -2.95); throatG.add(uvula); ball(0.1, flesh(0xe87088, 0.2), 0, -0.14, 0, uvula, 1, 1.6, 1); ball(0.125, flesh(0xf07c92, 0.15), 0, -0.36, 0, uvula, 1, 1.15, 1);
// the tonsils: two quiet neighbours
const tonsils = new THREE.Group(); throatG.add(tonsils); { const cv = canvasTex(256, 256, (c) => { c.fillStyle = '#141110'; for (const d of [-1, 1]) { c.beginPath(); c.ellipse(128 + d * 44, 100, 15, 22, 0, 0, 7); c.fill(); } c.beginPath(); c.arc(128, 128, 46, 0.5, 2.64); c.lineWidth = 13; c.lineCap = 'round'; c.strokeStyle = '#141110'; c.stroke(); }); for (const s of [-1, 1]) { ball(0.27, flesh(0xf08a98, 0.22), s * 0.86, 1.18, -2.66, tonsils, 0.95, 1.2, 0.8); const f = add(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: cv, alphaTest: 0.3 }), s * 0.84, 1.18, -2.42, tonsils, false); f.rotation.y = -s * 0.15; } }
const plaster = new THREE.Group(); throatG.add(plaster); for (const s of [-1, 1]) for (const r of [0.8, -0.8]) { const m = add(rbox(0.42, 0.12, 0.03, 0.03), mat(0xf0c89a, 0.8), s * 0.84, 1.18, -2.62 + (r > 0 ? 0.02 : 0), plaster); m.rotation.z = r; }
// the tenant's furniture
const cozy = new THREE.Group(); throatG.add(cozy); { const g = cozy, sofa = mat(0x2f8f86, 0.75); add(rbox(1.0, 0.95, 0.24, 0.1), sofa, 0, 0.72, -2.5, g); for (const s of [-1, 1]) add(rbox(0.22, 0.52, 0.62, 0.09), sofa, s * 0.52, 0.34, -2.24, g); add(rbox(0.9, 0.28, 0.55, 0.08), sofa, 0, 0.2, -2.25, g); const rug = add(new THREE.CircleGeometry(0.95, 48), mat(0xffffff, 0.95, 0, { map: canvasTex(512, 512, (c) => { ['#e8a63a', '#f6ecd2', '#3f7fa8', '#f6ecd2', '#e8a63a'].forEach((k, i) => { c.fillStyle = k; c.beginPath(); c.arc(256, 256, 256 - i * 48, 0, 7); c.fill(); }); }) }), 0, 0.03, -1.85, g); rug.rotation.x = -Math.PI / 2; rug.castShadow = false;
  cyl(0.018, 0.018, 1.45, steel, -0.78, 0.72, -2.4, g); cyl(0.13, 0.15, 0.03, steel, -0.78, 0.02, -2.4, g); add(new THREE.CylinderGeometry(0.13, 0.22, 0.24, 32, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.15, 0.55), side: THREE.DoubleSide }), -0.78, 1.5, -2.4, g, false);
  add(rbox(0.42, 0.4, 0.34, 0.02), mat(0x9a6a3e, 0.6), 0.86, 0.2, -2.2, g); const tv = add(rbox(0.46, 0.36, 0.3, 0.05), mat(0x3a2c24, 0.5), 0.86, 0.6, -2.2, g); tv.rotation.y = -0.45; add(rbox(0.32, 0.24, 0.02, 0.02), glow(0.55, 0.95, 1.25), -0.04, 0.01, 0.15, tv, false); for (const s of [-1, 1]) cyl(0.006, 0.006, 0.3, steel, s * 0.06, 0.3, 0, tv, 6).rotation.z = -s * 0.45;
  sign(g, 0.98, 0.42, 900, (c, w, h) => { rr(c, 0, 0, w, h, 50, '#fff0d0'); c.lineWidth = 20; c.strokeStyle = '#a8602e'; c.beginPath(); c.roundRect(14, 14, w - 28, h - 28, 40); c.stroke(); txt(c, 'HOME SWEET', w / 2, 130, 100, '#c8402e'); txt(c, 'THROAT', w / 2, 270, 150, '#1b2430'); }, 0, 2.02, -2.62); }
const rent = new THREE.Group(); throatG.add(rent); { sign(rent, 1.02, 0.66, 1000, (c, w, h) => { rr(c, 0, 0, w, h, 50, '#ffd21f'); c.lineWidth = 24; c.strokeStyle = '#141110'; c.beginPath(); c.roundRect(16, 16, w - 32, h - 32, 40); c.stroke(); txt(c, 'FOR RENT', w / 2, 230, 158, '#141110'); txt(c, 'LAST TENANT: 35 YRS', w / 2, 450, 68, '#c8202c'); }, 0, 0, 0.03); add(rbox(0.07, 1.0, 0.05, 0.01), mat(0x9a6a3e, 0.7), 0, -0.45, 0, rent); }
// a wave of hot coffee
const coffee = add(new THREE.PlaneGeometry(9, 6, 110, 70), new THREE.MeshPhysicalMaterial({ color: 0x6a3414, roughness: 0.12, clearcoat: 1, emissive: 0x3a1a08, emissiveIntensity: 0.5 }), 0, 0, 0, throatG); { const p = coffee.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.05 * Math.sin(x * 4 + y * 2) + 0.04 * Math.sin(y * 6 - x * 3)); } coffee.geometry.computeVertexNormals(); coffee.rotation.x = -Math.PI / 2; }
const pour = cyl(0.26, 0.34, 3.4, coffee.material, 0.55, 1.75, -2.75, throatG, 28);
const beamT = canvasTex(64, 256, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#fff'); q.addColorStop(0.75, '#777'); q.addColorStop(1, '#000'); c.fillStyle = q; c.fillRect(0, 0, w, h); });
const beams = [-1, 1].map((s) => { const g = new THREE.Group(); scene.add(g); const m = add(new THREE.ConeGeometry(0.62, 3.6, 40, 1, true), Object.assign(add1(0xffe8b0, 0.075), { map: beamT }), 0, -1.8, 0, g, false); void m; void s; return g; });

// ---------- 4. the road trip ----------
const roadG = outdoor('road', { sky: ['#3f90d0', '#86c4e6', '#f2dcb0'], cloud: 'rgba(255,255,255,0.7)', hills: ['#7aa86a', '#5f9458'], ground: ['#6f9a4e', '#7aa858', '#5f8a42'], bg: 0x86c4e6, hemi: [0xe4f0fa, 0x90a078, 0.5], sun: [0xffe2b8, 0.42, [-3, 5, 4]], kI: 0.7, pano: 0.72 });
const dashes = new THREE.Group(), trees = []; { const g = roadG, r = add(new THREE.PlaneGeometry(3.6, 26), mat(0x4c4e58, 0.9), 0, 0.012, 0, g); r.rotation.x = -Math.PI / 2; r.castShadow = false; for (const s of [-1, 1]) { const l = add(new THREE.PlaneGeometry(0.09, 26), mat(0xf2ead0, 0.8), s * 1.62, 0.018, 0, g); l.rotation.x = -Math.PI / 2; l.castShadow = false; } g.add(dashes); for (let i = 0; i < 14; i++) for (const x of [-1.02, 1.02]) { const d = add(new THREE.PlaneGeometry(0.1, 0.9), mat(0xffd21f, 0.8), x, 0.02, -12 + i * 1.8, dashes); d.rotation.x = -Math.PI / 2; d.castShadow = false; }
  for (let i = 0; i < 8; i++) { const t = new THREE.Group(); g.add(t); tree(t, 0, 0, 1.0 + 0.4 * hash(i)); t.userData = { x: (i % 2 ? 1 : -1) * (2.6 + 0.8 * hash(i * 3)), o: i * 1.7 }; trees.push(t); } }
const car = new THREE.Group(); roadG.add(car); { const g = car, red = new THREE.MeshPhysicalMaterial({ color: 0xd8432f, roughness: 0.3, clearcoat: 1 }), chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.8, roughness: 0.2 }), dark = mat(0x22242c, 0.6);
  add(rbox(1.62, 0.36, 1.25, 0.14), red, 0, 0.56, -0.95, g); add(rbox(1.7, 0.3, 2.9, 0.12), red, 0, 0.44, -1.75, g); for (const s of [-1, 1]) add(rbox(0.12, 0.42, 1.7, 0.06), red, s * 0.79, 0.62, -2.2, g); add(rbox(1.5, 0.12, 0.2, 0.05), dark, 0, 0.77, -1.58, g);
  add(rbox(1.24, 0.17, 0.06, 0.03), dark, 0, 0.5, -0.31, g); for (let i = 0; i < 9; i++) add(rbox(0.03, 0.15, 0.03, 0.008), chrome, -0.52 + i * 0.13, 0.5, -0.28, g); add(rbox(1.72, 0.12, 0.12, 0.05), chrome, 0, 0.3, -0.28, g); for (const s of [-1, 1]) { const b = cyl(0.13, 0.13, 0.08, chrome, s * 0.68, 0.56, -0.33, g, 32); b.rotation.x = Math.PI / 2; const l = add(new THREE.CircleGeometry(0.1, 32), glow(1.5, 1.35, 0.95), s * 0.68, 0.56, -0.285, g, false); void l; const w = cyl(0.27, 0.27, 0.2, dark, s * 0.76, 0.26, -0.85, g, 32); w.rotation.z = Math.PI / 2; }
  sign(g, 0.44, 0.15, 440, (c, w, h) => { rr(c, 0, 0, w, h, 20, '#f6f2e6'); txt(c, 'FAM 1LY', w / 2, h / 2 + 5, 104, '#1b3a8a'); }, 0, 0.31, -0.205);
  for (const s of [-1, 1]) { const m = add(rbox(0.045, 0.2, 0.045, 0.015), chrome, s * 0.74, 0.88, -1.6, g); m.rotation.x = -0.25; } add(rbox(1.52, 0.045, 0.045, 0.015), chrome, 0, 0.98, -1.63, g); const gl = add(new THREE.PlaneGeometry(1.44, 0.18), new THREE.MeshBasicMaterial({ color: 0xcfeaf6, transparent: true, opacity: 0.1, depthWrite: false }), 0, 0.88, -1.6, g, false); gl.rotation.x = -0.25;
  const st = add(new THREE.TorusGeometry(0.17, 0.02, 10, 32), dark, 0.4, 0.86, -1.72, g); st.rotation.x = -0.4; add(rbox(1.5, 0.75, 0.16, 0.07), mat(0xf0dcb8, 0.7), 0, 0.75, -2.72, g); for (const [x, c, h] of [[-0.42, 0x3f8f9f, 0.34], [0.1, 0xe8a63a, 0.42], [0.52, 0x7a5a9a, 0.3]]) add(rbox(0.44, h, 0.26, 0.05), mat(c, 0.6), x, 1.05 + h / 2, -2.98, g); }

// ---------- 5. the stage ----------
const stageG = mkSet('stage', { bg: 0x1a0610, fog: [6, 14], hemi: [0xffc8d0, 0x402028, 0.32], sun: [0xffd0c0, 0.2, [2, 4, 5]], key: 0xfff0d8, kI: 1.1, env: 0.1 });
{ const g = stageG, f = add(new THREE.PlaneGeometry(8, 7), mat(0xffffff, 0.45, 0, { map: canvasTex(1024, 1024, planks([164, 104, 62], '#5a3018'), [2, 2]) }), 0, 0, -0.5, g); f.rotation.x = -Math.PI / 2; f.castShadow = false; const q = []; for (let i = 0; i < 30; i++) q.push(new THREE.CylinderGeometry(0.15, 0.17, 4.2, 12).translate(-3.2 + i * 0.22, 2.05, -3.3 + 0.05 * (i % 2))); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) q.push(new THREE.CylinderGeometry(0.13, 0.17, 4.2, 12).translate(s * (1.3 + i * 0.2), 2.05, -2.7 + 0.08 * i)); add(mergeGeometries(q), mat(0xb01c2e, 0.8), 0, 0, 0, g);
  sign(g, 1.75, 0.78, 1400, (c, w, h) => { rr(c, 0, 0, w, h, 60, '#ffd21f'); rr(c, 40, 40, w - 80, h - 80, 40, '#8a1424'); txt(c, 'LOOK AT ME!', w / 2, h / 2 + 8, 176, '#fff'); }, 0, 2.12, -2.6); const l = []; for (let i = 0; i < 15; i++) for (const s of [-1, 1]) l.push(new THREE.SphereGeometry(0.03, 10, 8).translate(-0.84 + i * 0.12, 2.12 + s * 0.365, -2.58)); for (let i = 1; i < 6; i++) for (const s of [-1, 1]) l.push(new THREE.SphereGeometry(0.03, 10, 8).translate(s * 0.85, 1.755 + i * 0.122, -2.58)); add(mergeGeometries(l), bulbM, 0, 0, 0, g, false); }

// ---------- 6 + 7. the cafe, and the dinner table at home ----------
const TT = 0.74;      // table top
const tableR = (g, col) => { add(new THREE.CylinderGeometry(0.72, 0.72, 0.05, 64), mat(col, 0.42), 0, TT - 0.025, -1.5, g); cyl(0.05, 0.06, 0.7, mat(0x3a2c24, 0.5), 0, 0.35, -1.5, g); cyl(0.3, 0.34, 0.04, mat(0x3a2c24, 0.5), 0, 0.02, -1.5, g, 40); };
const lampP = (g, x, z, col, y = 2.15) => { cyl(0.006, 0.006, 1.0, mat(0x222222, 0.6), x, y + 0.55, z, g, 6); add(new THREE.CylinderGeometry(0.05, 0.22, 0.2, 40, 1, true), mat(col, 0.4, 0, { side: THREE.DoubleSide }), x, y, z, g); ball(0.06, glow(2.4, 1.8, 1.0), x, y - 0.05, z, g); };
const cafeG = indoor('cafe', { rep: 1.5, wall: (c, w, h) => { c.fillStyle = '#3f6a5a'; c.fillRect(0, 0, w, h); for (let r = 0; r < 20; r++) for (let k = 0; k < 10; k++) { const q = 0.9 + 0.2 * hash(r * 7 + k); c.fillStyle = `rgb(${74 * q | 0},${116 * q | 0},${98 * q | 0})`; c.fillRect(k * 104 + (r % 2) * 52 - 50, r * 39 + 2, 100, 35); } }, floor: planks([150, 106, 72], '#5a3820'), hemi: [0xffeedc, 0x907058, 0.55], sun: [0xffe0b8, 0.4, [-3, 4, 5]], key: 0xffe4c4, kI: 0.85, ceil: 0x4a5a50 });
{ const g = cafeG; tableR(g, 0xb8804a); frame3(g, 1.4, 0.85, -0.02, 2.1, -3.36, 0x8a5a38, 1100, (c, w, h) => { c.fillStyle = '#22302c'; c.fillRect(0, 0, w, h); txt(c, 'COFFEE', w / 2, 120, 170, '#ffd21f'); [['HOT', '$2'], ['HOTTER', '$3'], ['LAVA', '$4']].forEach(([a, b], i) => { txt(c, a, 90, 300 + i * 135, 110, i === 2 ? '#ff6a4a' : '#fff', 900, 'left'); txt(c, b, w - 90, 300 + i * 135, 110, '#7dffb0', 900, 'right'); }); });
  add(rbox(3.6, 0.95, 0.5, 0.03), mat(0x8a5a38, 0.55), 0, 0.47, -3.05, g); add(rbox(3.7, 0.06, 0.58, 0.02), mat(0xe8dcc4, 0.3), 0, 0.97, -3.05, g); add(rbox(0.5, 0.46, 0.36, 0.04), new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.6, roughness: 0.28 }), 0.95, 1.23, -3.05, g); for (let i = 0; i < 6; i++) cyl(0.045, 0.036, 0.09, mat([0xf4efe4, 0xe8743a, 0x5ac0a0][i % 3], 0.3), -1.2 + (i % 3) * 0.12, 1.045 + Math.floor(i / 3) * 0.09, -2.95, g); lampP(g, -0.62, -2.5, 0xe8743a); lampP(g, 0.72, -2.5, 0xe8743a); plant(g, 1.7, -2.6, 0xffc62e); }
const homeG = indoor('home', { rep: 1.5, wall: (c, w, h) => { c.fillStyle = '#b8593f'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#c1634a' : '#ad5138'; c.fillRect(i * 64, 0, 64, h); } c.fillStyle = '#5a3424'; c.fillRect(0, h * 0.7, w, h * 0.3); c.fillStyle = '#e8c890'; c.fillRect(0, h * 0.7 - 6, w, 12); }, floor: planks([140, 96, 64], '#4a2c18'), hemi: [0xffe4c8, 0x805040, 0.5], sun: [0xffd8a8, 0.35, [-3, 4, 5]], key: 0xffe0b8, kI: 0.86, ceil: 0xc8a488 });
{ const g = homeG; tableR(g, 0x9a6238); lampP(g, 0, -2.35, 0xffc62e, 2.3);
  const wm = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.1), new THREE.MeshBasicMaterial({ map: canvasTex(400, 460, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#24305e'); s.addColorStop(0.6, '#c8607a'); s.addColorStop(1, '#f6b060'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.fillStyle = '#1c2038'; for (let i = 0; i < 8; i++) { const q = 60 + 130 * hash(i); c.fillRect(i * 52, h - q, 48, q); } c.fillStyle = '#ffd86a'; for (let i = 0; i < 26; i++) c.fillRect(8 + hash(i) * 380, h - 10 - hash(i * 3) * 110, 7, 9); }) })); wm.position.set(-0.86, 1.9, -3.37); g.add(wm); for (const [w, h, x, y] of [[1.09, 0.07, -0.86, 2.48], [1.09, 0.1, -0.86, 1.32], [0.07, 1.2, -1.36, 1.9], [0.07, 1.2, -0.36, 1.9], [0.04, 1.1, -0.86, 1.9]]) add(rbox(w, h, 0.08, 0.015), mat(0xf0e2c8, 0.6), x, y, -3.34, g);
  frame3(g, 0.6, 0.72, 0.8, 1.95, -3.36, 0x5a3424, 500, (c, w, h) => { c.fillStyle = '#f2c14a'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff8ea'; c.beginPath(); c.ellipse(w / 2, 330, 170, 120, 0, Math.PI, 0); c.fill(); c.fillStyle = '#2f7f86'; c.beginPath(); c.arc(w / 2, 330, 180, 0, Math.PI); c.fill(); for (let i = 0; i < 9; i++) { c.fillStyle = ['#8a4a28', '#e8382e', '#5fae48'][i % 3]; c.beginPath(); c.arc(140 + i * 28, 270 - 24 * Math.sin(i * 0.4), 18, 0, 7); c.fill(); } txt(c, 'EAT.', w / 2, 90, 120, '#1b2430'); }); add(rbox(1.1, 0.8, 0.4, 0.02), mat(0x6a4028, 0.5), 1.2, 0.4, -3.1, g); plant(g, -1.5, -2.8, 0x3f8f9f); }

// ---------- 8. the operating room ----------
const orG = indoor('or', { rep: 1.5, wall: (c, w, h) => { for (let r = 0; r < 9; r++) for (let k = 0; k < 12; k++) { const q = 0.9 + 0.12 * hash(r * 13 + k); c.fillStyle = `rgb(${88 * q | 0},${150 * q | 0},${148 * q | 0})`; c.fillRect(k * 86 + 3, r * 86 + 3, 80, 80); } }, floor: (c, w, h) => { c.fillStyle = '#8fb4b4'; c.fillRect(0, 0, w, h); grain(c, w, h, 3000, '30,70,70', 0.12); }, hemi: [0xe4f6f6, 0x6a9090, 0.52], sun: [0xffffff, 0.35, [-3, 5, 4]], key: 0xfff4e4, kI: 0.85, ceil: 0x9cc0c0 });
const monScr = dynTex(600, 400, (c, w, h, v) => { c.fillStyle = '#0a1a16'; c.fillRect(0, 0, w, h); c.beginPath(); for (let x = 0; x <= w; x += 6) { const q = ((x + v * 30) % 220) / 220; const y = 210 - (q > 0.4 && q < 0.6 ? 130 * Math.sin((q - 0.4) * 31.4) : 0); x ? c.lineTo(x, y) : c.moveTo(x, y); } c.lineWidth = 14; c.lineJoin = 'round'; c.strokeStyle = '#7dffb0'; c.stroke(); });
{ const g = orG; add(rbox(0.72, 0.52, 0.14, 0.03), mat(0x22303a, 0.4), -0.72, 1.72, -3.1, g); add(new THREE.PlaneGeometry(0.62, 0.42), new THREE.MeshBasicMaterial({ map: monScr.tex }), -0.72, 1.72, -3.025, g, false); cyl(0.025, 0.025, 1.5, steel, -0.72, 0.75, -3.12, g);
  add(rbox(1.25, 1.0, 0.1, 0.06), mat(0xd8e0e4, 0.4), -0.2, 0.6, -2.55, g); ball(0.3, mat(0xf2f4f6, 0.9), -0.2, 0.8, -2.38, g, 1.35, 0.7, 0.4); add(rbox(1.2, 0.36, 2.0, 0.1), mat(0xe8eef0, 0.9), -0.2, 0.24, -1.5, g); add(rbox(1.24, 0.18, 1.5, 0.08), mat(0x4fa89e, 0.9), -0.2, 0.44, -1.18, g); add(rbox(1.26, 0.34, 0.14, 0.07), mat(0xf2f4f6, 0.9), -0.2, 0.56, -1.88, g);
  cyl(0.03, 0.03, 0.7, steel, 0.1, 2.62, -2.5, g); const l = cyl(0.42, 0.34, 0.12, mat(0xe8ecea, 0.4), 0.1, 2.3, -2.5, g, 48); l.rotation.x = 0.45; for (let i = 0; i < 7; i++) { const a = i / 6 * 6.283, r = i === 6 ? 0 : 0.22; const b = add(new THREE.CircleGeometry(0.075, 24), glow(2.3, 2.2, 1.9), Math.cos(a) * r, -0.064, Math.sin(a) * r, l, false); b.rotation.x = Math.PI / 2; }
  cyl(0.015, 0.015, 1.9, steel, -1.0, 0.95, -2.3, g); add(rbox(0.2, 0.3, 0.06, 0.04), new THREE.MeshPhysicalMaterial({ color: 0xbfe8f0, transparent: true, opacity: 0.7, roughness: 0.1 }), -1.0, 1.75, -2.28, g); add(rbox(0.8, 0.8, 0.4, 0.02), mat(0xd8e0e4, 0.4), 1.3, 0.4, -3.1, g); }
// ---------- 9. bed, 3 a.m. ----------
const nightG = indoor('bednight', { wall: (c, w, h) => { c.fillStyle = '#33406e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#38467a' : '#2f3b66'; c.fillRect(i * 64, 0, 64, h); } c.fillStyle = '#26305a'; c.fillRect(0, h - 60, w, 60); }, floor: planks([80, 66, 84], '#2a2438'), hemi: [0x8a9ae0, 0x3a3458, 0.55], sun: [0x8aa0ff, 0.4, [3, 4, 4]], key: 0xffd8ac, kI: 0.8, ceil: 0x26305a, env: 0.1 });
{ const g = nightG; add(rbox(1.9, 1.25, 0.12, 0.08), mat(0x7a4e34, 0.5), 0, 0.72, -2.55, g); for (const s of [-1, 1]) ball(0.3, mat(0xc8d0e8, 0.9), s * 0.28, 0.78, -2.36, g, 1.15, 0.7, 0.45); add(rbox(1.75, 0.4, 2.0, 0.1), mat(0xb8c0d8, 0.9), 0, 0.22, -1.5, g);
  const q = []; for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) { const b = rbox(0.37, 0.1, 0.32, 0.045); b.translate(-0.74 + i * 0.37, 0.47 + 0.02 * hash(i * 5 + k), -1.72 + k * 0.31); q.push([b, (i + k) % 2]); } for (const v of [0, 1]) add(mergeGeometries(q.filter((b) => b[1] === v).map((b) => b[0])), mat(v ? 0xc8553d : 0xe0a04a, 0.9), 0, 0, 0, g); add(rbox(1.84, 0.36, 0.14, 0.07), mat(0xe8dcc8, 0.9), 0, 0.56, -1.86, g);
  for (const s of [-1, 1]) { add(rbox(0.5, 0.55, 0.4, 0.03), mat(0x6a4630, 0.5), s * 1.28, 0.28, -2.5, g); } cyl(0.03, 0.06, 0.24, steel, 1.28, 0.67, -2.5, g); add(new THREE.CylinderGeometry(0.11, 0.18, 0.2, 32, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.0, 0.5), side: THREE.DoubleSide }), 1.28, 0.88, -2.5, g, false);
  const ck = add(rbox(0.36, 0.18, 0.12, 0.04), mat(0x22242e, 0.4), -1.26, 0.65, -2.45, g); sign(ck, 0.32, 0.14, 320, (c, w, h) => { c.fillStyle = '#0a0c12'; c.fillRect(0, 0, w, h); txt(c, '3:07', w / 2, h / 2 + 4, 120, '#ff4a4a'); }, 0, 0, 0.062);
  const wm = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.1), new THREE.MeshBasicMaterial({ map: canvasTex(400, 440, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#0e1638'); s.addColorStop(1, '#35447e'); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = '#fff'; c.fillRect(hash(i) * w, hash(i * 3) * h, 3, 3); } c.fillStyle = '#fff2c8'; c.beginPath(); c.arc(270, 130, 54, 0, 7); c.fill(); }) })); wm.position.set(-1.0, 1.95, -3.37); g.add(wm); for (const [w, h, x, y] of [[1.12, 0.07, -1.0, 2.52], [1.12, 0.1, -1.0, 1.38], [0.07, 1.2, -1.53, 1.95], [0.07, 1.2, -0.47, 1.95], [0.04, 1.1, -1.0, 1.95]]) add(rbox(w, h, 0.08, 0.015), mat(0x8a92b8, 0.6), x, y, -3.34, g);
  const f = add(rbox(0.7, 0.8, 0.04, 0.02), mat(0x7a4e34, 0.5), 0.85, 1.95, -3.36, g); sign(f, 0.6, 0.7, 420, (c, w, h) => { c.fillStyle = '#e8a04a'; c.fillRect(0, 0, w, h); txt(c, '?', w / 2, 260, 300, '#1b2430'); }, 0, 0, 0.025); }


// ---------- props that act ----------
// taco rice: rice, spiced mince, lettuce, cheese, tomato
const food = new THREE.Group(); homeG.add(food); food.position.set(0, TT, -1.42); { const g = food; const pr = [[0, 0.004], [0.15, 0.004], [0.2, 0.03], [0.235, 0.085], [0.245, 0.09], [0.24, 0.098], [0.2, 0.06], [0.0, 0.045]].map(([x, y]) => new THREE.Vector2(x, y)); add(new THREE.LatheGeometry(pr, 64), new THREE.MeshPhysicalMaterial({ color: 0x2f7f96, roughness: 0.2, clearcoat: 0.9, side: THREE.DoubleSide }), 0, 0, 0, g);
  const l = [], R0 = 0.205; for (let i = 0; i < 420; i++) { const a = i * 2.39996, r = R0 * Math.sqrt(i / 420), hh = 0.075 + 0.085 * (1 - (r / R0) ** 2); l.push([Math.cos(a) * r, hh, Math.sin(a) * r, 0.0105, i % 5 ? 0xfaf4e6 : 0xf0e6d0, 1.7 - (i % 2), 0.75, 0.8 + (i % 2)]); }
  for (let i = 0; i < 150; i++) { const a = i * 2.39996 + 1, r = 0.15 * Math.sqrt(i / 150), hh = 0.105 + 0.09 * (1 - (r / R0) ** 2); l.push([Math.cos(a) * r, hh, Math.sin(a) * r, 0.013 + 0.008 * hash(i), [0x7a3c1e, 0x8f4a26, 0x5f2c14][i % 3], 1.2, 0.9, 1]); }
  balls(g, l, 1, 0.7); const bx = (n, col, sx, sy, sz, rr0, y0, sd, rough = 0.6) => { const q = []; for (let i = 0; i < n; i++) { const a = hash(i * 3 + sd) * 6.283, r = rr0 * Math.sqrt(hash(i * 7 + sd)), b = new THREE.BoxGeometry(sx, sy, sz); b.rotateY(hash(i * 5 + sd) * 6.283); b.rotateX((hash(i * 11 + sd) - 0.5) * 1.3); b.translate(Math.cos(a) * r, y0 + 0.09 * (1 - (r / R0) ** 2) + 0.012 * hash(i), Math.sin(a) * r); q.push(b); } add(mergeGeometries(q), mat(col, rough), 0, 0, 0, g); };
  bx(46, 0x6fbf4a, 0.075, 0.004, 0.013, 0.15, 0.125, 2); bx(24, 0x4f9a38, 0.065, 0.004, 0.012, 0.15, 0.13, 40); bx(44, 0xffb524, 0.055, 0.007, 0.007, 0.13, 0.138, 80); bx(15, 0xe0301e, 0.028, 0.024, 0.028, 0.12, 0.142, 120, 0.25); }
const setT = new THREE.Group(); homeG.add(setT); { const g = setT; const fk = new THREE.Group(); fk.position.set(-0.33, TT + 0.012, -1.3); fk.rotation.y = 0.25; g.add(fk); add(rbox(0.014, 0.008, 0.2, 0.003), steel, 0, 0, 0.05, fk); for (const x of [-0.014, 0, 0.014]) add(rbox(0.006, 0.006, 0.08, 0.002), steel, x, 0, -0.09, fk); add(rbox(0.04, 0.006, 0.02, 0.002), steel, 0, 0, -0.05, fk); cyl(0.05, 0.04, 0.15, glassM, 0.42, TT + 0.075, -1.62, g); cyl(0.044, 0.038, 0.1, mat(0x8fd0e8, 0.1, 0, { transparent: true, opacity: 0.6 }), 0.42, TT + 0.055, -1.62, g); }
const NAP = V(0.29, TT + 0.012, -1.16); const napkin = new THREE.Group(); homeG.add(napkin); { const ge = new THREE.PlaneGeometry(0.34, 0.34, 24, 24), p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, 0.004 * Math.sin(x * 40) * Math.sin(y * 34) + 0.22 * (Math.abs(x) + Math.abs(y)) ** 3); } ge.computeVertexNormals(); const m = add(ge, mat(0xfaf6ee, 0.95, 0, { side: THREE.DoubleSide }), NAP.x, NAP.y, NAP.z, napkin); m.rotation.set(-Math.PI / 2, 0, 0.35); }
// the culprit, and the tonsil stone
const chunk = new THREE.Group(); scene.add(chunk); { const bm = new THREE.MeshPhysicalMaterial({ color: 0xf2e6c8, roughness: 0.45, clearcoat: 0.4 }); const sh = cyl(0.026, 0.024, 0.11, bm, 0, 0, 0, chunk, 28); sh.rotation.z = Math.PI / 2; for (const [x, s] of [[-0.06, 1], [0.06, 0.92]]) for (const d of [-1, 1]) ball(0.031 * s, bm, x, 0, d * 0.022, chunk, 1, 0.95, 1); for (let i = 0; i < 6; i++) ball(0.004, mat(0xb89a68, 0.9), -0.04 + i * 0.016, 0.0235, 0.012 * Math.sin(i * 2), chunk, 1.6, 0.6, 1); }
const stoneM = new THREE.Group(); scene.add(stoneM); { const g0 = new THREE.IcosahedronGeometry(0.05, 4).toNonIndexed(), p = g0.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.12 * Math.sin(x * 90) * Math.cos(y * 80) + 0.09 * Math.sin(z * 120 + 1); p.setXYZ(i, x * k * 1.15, y * k * 0.85, z * k); } g0.computeVertexNormals(); add(g0, mat(0xe8d89a, 0.75), 0, 0, 0, stoneM); }
const saucer = new THREE.Group(); cafeG.add(saucer); { cyl(0.17, 0.11, 0.022, mat(0xf6f2ea, 0.25), 0.2, TT + 0.012, -1.16, saucer, 48); sign(saucer, 0.27, 0.0836, 640, (c, w, h) => { rr(c, 0, 0, w, h, 50, '#ffd21f'); c.lineWidth = 12; c.strokeStyle = '#141110'; c.beginPath(); c.roundRect(8, 8, w - 16, h - 16, 42); c.stroke(); txt(c, 'TONSIL STONE', w / 2, h / 2 + 5, 70, '#141110'); }, 0.2, TT + 0.185, -1.24); }
const mug = new THREE.Group(); cafeG.add(mug); { const m = new THREE.MeshPhysicalMaterial({ color: 0xf0e6d6, roughness: 0.25, clearcoat: 0.8 }); add(new THREE.CylinderGeometry(0.1, 0.085, 0.2, 48, 1, true), Object.assign(m, { side: THREE.DoubleSide }), 0, 0.1, 0, mug); cyl(0.085, 0.085, 0.01, m, 0, 0.005, 0, mug, 48); cyl(0.096, 0.096, 0.006, new THREE.MeshPhysicalMaterial({ color: 0x4a2410, roughness: 0.1, clearcoat: 1 }), 0, 0.172, 0, mug, 48); add(new THREE.TorusGeometry(0.055, 0.014, 12, 32), m, 0.115, 0.1, 0, mug); const b = add(new THREE.CylinderGeometry(0.1008, 0.0935, 0.1, 48, 1, true, -0.9, 1.8), mat(0xffffff, 0.5, 0, { map: canvasTex(620, 340, (c, w, h) => { c.fillStyle = '#d8432f'; c.fillRect(0, 0, w, h); txt(c, 'LAVA', w / 2, h / 2 + 8, 210, '#ffd21f'); }) }), 0, 0.105, 0, mug, false); void b; }
// happy 35th, lump
const cake = new THREE.Group(); homeG.add(cake); cake.position.set(0, TT, -1.42); { const g = cake; cyl(0.29, 0.29, 0.012, whiteM, 0, 0.006, 0, g, 56); cyl(0.24, 0.24, 0.15, mat(0xf4a0b4, 0.5), 0, 0.09, 0, g, 56); cyl(0.245, 0.245, 0.03, mat(0xfff6ee, 0.4), 0, 0.17, 0, g, 56); balls(g, Array.from({ length: 16 }, (_, i) => [Math.cos(i * 0.3927) * 0.215, 0.195, Math.sin(i * 0.3927) * 0.215, 0.026, i % 2 ? 0xe0303e : 0xfff6ee])); add(new THREE.CylinderGeometry(0.242, 0.242, 0.09, 56, 1, true, -1.15, 2.3), mat(0xffffff, 0.5, 0, { map: canvasTex(1200, 200, (c, w, h) => { c.fillStyle = '#f4a0b4'; c.fillRect(0, 0, w, h); txt(c, 'HAPPY 35TH, LUMP', w / 2, h / 2 + 6, 112, '#8a1424'); }) }), 0, 0.09, 0, g, false);
  for (const [s, x] of [['3', -0.065], ['5', 0.065]]) sign(g, 0.14, 0.19, 200, (c, w, h) => { c.font = '900 230px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 34; c.strokeStyle = '#fff'; c.strokeText(s, w / 2, h / 2 + 8); c.fillStyle = '#2f7fd8'; c.fillText(s, w / 2, h / 2 + 8); }, x, 0.27, 0); }
const flames = [-0.065, 0.065].map((x) => ball(0.018, glow(3.0, 1.7, 0.5), x, 0.39, 0, cake, 1, 1.7, 1));
// first prize
const podium = new THREE.Group(); homeG.add(podium); { const gold = new THREE.MeshStandardMaterial({ color: 0xffb81e, metalness: 0.7, roughness: 0.25, emissive: 0x7a4800, emissiveIntensity: 0.4 }); cyl(0.13, 0.15, 0.15, gold, 0, TT + 0.075, -1.36, podium, 48); cyl(0.17, 0.18, 0.04, gold, 0, TT + 0.02, -1.36, podium, 48); add(new THREE.CylinderGeometry(0.1405, 0.1485, 0.09, 48, 1, true, -0.95, 1.9), mat(0xffffff, 0.5, 0, { map: canvasTex(620, 200, (c, w, h) => { c.fillStyle = '#8a1424'; c.fillRect(0, 0, w, h); txt(c, 'BEST DOCTOR', w / 2, h / 2 + 5, 66, '#fff'); }) }), 0, TT + 0.09, -1.36, podium, false); }
// the comic burst
const crunchB = sign(scene, 0.98, 0.56, 900, (c, w, h) => { c.translate(w / 2, h / 2); c.beginPath(); for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283, r = i % 2 ? 0.74 : 1; c.lineTo(Math.cos(a) * w * 0.48 * r, Math.sin(a) * h * 0.47 * r); } c.closePath(); c.fillStyle = '#ffd21f'; c.fill(); c.lineWidth = 16; c.lineJoin = 'round'; c.strokeStyle = '#141110'; c.stroke(); c.rotate(-0.07); c.font = '900 158px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 26; c.strokeText('CRUNCH!', 0, 6); c.fillStyle = '#ff3a2a'; c.fillText('CRUNCH!', 0, 6); }, 0, 0, 0);
// a ring of syringes
const syr = Array.from({ length: 7 }, (_, i) => { const g = new THREE.Group(); scene.add(g); g.visible = false; cyl(0.05, 0.05, 0.3, new THREE.MeshPhysicalMaterial({ color: 0xcfeef4, roughness: 0.1, transparent: true, opacity: 0.55 }), 0, 0, 0, g, 32); cyl(0.044, 0.044, 0.2, mat([0x5ad0b0, 0xff8ab0, 0xffc02e][i % 3], 0.2, 0, { emissive: [0x2a9a7a, 0xa83060, 0xa87010][i % 3], emissiveIntensity: 0.5 }), 0, -0.045, 0, g, 32); cyl(0.022, 0.05, 0.05, whiteM, 0, -0.17, 0, g); cyl(0.004, 0.002, 0.2, steel, 0, -0.29, 0, g, 10); cyl(0.012, 0.012, 0.2, whiteM, 0, 0.22, 0, g); cyl(0.055, 0.055, 0.016, whiteM, 0, 0.32, 0, g); add(rbox(0.19, 0.018, 0.06, 0.008), whiteM, 0, 0.155, 0, g); return g; });
const conf = Array.from({ length: 46 }, (_, i) => { const m = add(new THREE.PlaneGeometry(0.035, 0.055), new THREE.MeshBasicMaterial({ color: [0xff5a6a, 0xffd21f, 0x5ad0c8, 0xf4efe4, 0x8a7aff][i % 5], side: THREE.DoubleSide }), 0, 0, 0, scene, false); m.visible = false; return m; });
// sparkles, smoke, question marks
const starTex = canvasTex(128, 128, (c) => { c.translate(64, 64); c.fillStyle = '#fff6c0'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 13 : 60; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); });
const stars = Array.from({ length: 14 }, () => { const m = add(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshBasicMaterial({ map: starTex, alphaTest: 0.4, color: new THREE.Color(1.5, 1.3, 0.8) }), 0, 0, 0, scene, false); m.visible = false; return m; });
const steamTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
const puffs = Array.from({ length: 12 }, () => { const m = add(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: steamTex, transparent: true, depthWrite: false }), 0, 0, 0, scene, false); m.visible = false; return m; });

const dropM = new THREE.MeshPhysicalMaterial({ color: 0xbfe8ff, roughness: 0.05, transparent: true, opacity: 0.75, clearcoat: 1 }); const drops = Array.from({ length: 14 }, () => { const m = add(new THREE.SphereGeometry(0.011, 12, 10), dropM, 0, 0, 0, scene, false); m.visible = false; return m; });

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
const Z0 = -1.95, ZT = -2.28, HS = 1.16;      // standing line, behind a table, head height behind a table
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
// on the exam table: every age sits at the right height
const SY = { k7: 0.27, k10: 0.21, t19: 0.13, me32: 0.12, me35: 0.12, me: 0.12 }, SH = { k7: 1.14, k10: 1.21, t19: 1.28, me32: 1.3, me35: 1.3, me: 1.3 };
const pat = (id, ps, x = EX) => P(id, x, (tl, t) => ({ sit: true, ...R(ps, tl, t) }), Z0, SY[id]);
const tab = (id, ps, x = 0) => P(id, x, ps, ZT, -0.02);      // behind a table
const AGES = ['k7', 'k10', 't19', 'me32', 'me'];
const ages = (t0, step, back, ps) => AGES.map((id, i) => P(id, 0.02, (tl, t) => { const n = Math.min(4, Math.max(0, Math.floor((t - t0) / step))), k = back ? 4 - n : n, q = t0 + n * step; return { hide: k !== i, pop: t < t0 + 0.02 ? 1 : 0.88 + 0.12 * backOut(seg(t, q, q + 0.16)), ...ps[i] }; }, -1.72));
const lumpAt = (ps, x = 0, z = -1.98, y = 0) => P('lump', x, ps, z, y);
const THR = (o = {}) => ({ cozy: true, ...o });

const SHOTS = [
  // ================= HOOK
  // "When I was seven years old,"
  S(0, 'clinA', null, on(EX, Z0, SH.k7 - 0.03, 1.75, 1.2, 0.06, 36), [pat('k7', (tl, t) => ({ eyes: 'shock', mouth: 'open', arms: 'throat', gaze: 0.5 * Math.sin(t * 5), lump: 1.15 }))], { scr: ['age', () => 7] }),
  // "I developed a painful lump in my throat."  - dive in: somebody lives there
  S(1.3, 'throat', 'zoom', mv([-0.1, 1.42, 1.35], [0.06, 1.3, 0.5], [0, 1.2, -2.1], 48, [0, 1.1, Z0]), [lumpAt((tl, t) => ({ expr: t < 2.2 ? 'full0' : 'sly', pop: 0.4 + 0.6 * pop(t, 1.42, 0.35), gaze: t < 2.2 ? -0.6 : 0, arms: t > 2.25 ? 'wave' : 'down' }))], { stars: [0, 1.15, -1.85, 1.5] }),
  // "For the next THIRTY-FIVE years,"  - he grows up in a second and a half
  S(3.18, 'clinB', 'pull', mv([0.0, 1.46, 1.05], [0.03, 1.5, 1.45], [0.02, 1.16, -2.2], 49, [0, 1.2, -1.8]), ages(3.24, 0.31, false, [{ expr: 'sad', arms: 'throat' }, { expr: 'confused', arms: 'feel' }, { eyes: 'bored', mouth: 'bored', arms: 'feel' }, { expr: 'tired', arms: 'throat' }, { eyes: 'bored', mouth: 'sad', arms: 'feel' }]), { tight: true, scr: ['years', (t) => Math.round(35 * smooth(seg(t, 3.24, 4.5)))] }),
  // "nobody could figure out what was wrong with me."
  S(4.86, 'clinB', 'push', mv([-0.12, 1.42, 1.5], [0.06, 1.36, 1.12], [0, 1.26, -2.1], 48, [0, 1.2, Z0]), [P('d1', -0.55, (tl, t) => ({ expr: 'confused', gaze: 1, arms: t > 5.5 ? 'shrug' : 'down' }), -2.0), pat('me', (tl, t) => ({ eyes: 'bored', mouth: 'sad', gaze: 0.9 * Math.sin(t * 4), arms: 'down' }), 0), P('d2', 0.55, (tl, t) => ({ expr: 'confused', gaze: -1, arms: t > 5.25 ? 'shrug' : 'down' }), -2.0)], { tight: true, scr: ['who', () => 0] }),
  // ================= BUILD
  // "It started during a family road trip."
  S(6.66, 'road', 'pull', mv([-0.45, 1.6, 1.75], [0.08, 1.48, 1.05], [0, 1.08, -1.8], 45, [0, 1.1, -2.0]), [P('mom', -0.4, (tl, t) => ({ expr: 'laugh', gaze: 0.4, arms: 'down', bob: true }), -2.12, -0.02), P('dad', 0.4, (tl, t) => ({ expr: 'grin', gaze: -0.4, arms: 'hold', shades: 1, bob: true }), -2.12, -0.06), P('k7', 0, (tl, t) => ({ expr: 'grin', arms: 'both', bob: true, gone: true }), -2.42, 0.46)], { drive: true, tight: true }),
  // "road trip"  - pop
  S(7.76, 'road', 'push', on(0, -2.42, 1.31, 2.0, 1.45, 0.05, 36), [P('mom', -0.44, { expr: 'laugh', gaze: 0, arms: 'down', bob: true }, -2.12, -0.02), P('dad', 0.44, { expr: 'grin', gaze: 0, arms: 'hold', shades: 1, bob: true }, -2.12, -0.06), P('k7', 0, (tl, t) => ({ expr: t < 7.98 ? 'grin' : 'shock', arms: t < 7.98 ? 'both' : 'throat', lump: 1.25 * pop(t, 7.96, 0.3), gone: t < 7.96 }), -2.42, 0.46)], { drive: true }),
  // "My parents eventually took me to a doctor"
  S(8.34, 'clinA', 'pull', mv([-0.14, 1.36, 1.55], [0.06, 1.3, 1.2], [0, 1.14, -2.1], 48, [0, 1.1, Z0]), [P('mom', -0.52, (tl, t) => ({ expr: 'sad', gaze: 0.8, arms: 'cheeks' }), -2.05), pat('k7', (tl, t) => ({ expr: 'sad', gaze: 0.8, arms: 'throat' }), -0.02), P('dad', 0.54, (tl, t) => ({ expr: 'awkward', gaze: -0.8, arms: 'hips' }), -2.05)], { tight: true, scr: ['age', () => 7] }),
  // "who diagnosed me"
  S(9.72, 'clinA', 'push', mv([0.0, 1.38, 1.0], [0.08, 1.32, 0.72], [0.1, 1.2, Z0], 46, [0.1, 1.2, Z0]), [pat('k7', (tl, t) => ({ eyes: 'full0', mouth: 'open', gaze: 1 }), -0.2), P('d1', 0.42, (tl, t) => ({ expr: t < 10.3 ? 'squint' : 'smug', gaze: -0.9, arms: t < 10.3 ? 'mug' : 'hips', prop: t < 10.3 ? 'torch' : null, talk: t > 10.3 }), -1.98)], { tight: true, scr: ['who', () => 0] }),
  // "with MUMPS."
  S(10.88, 'clinA', 'push', mv([0.0, 1.5, 0.6], [0.02, 1.52, 0.95], [0.0, 1.44, -2.2], 47, [0, 1.2, Z0]), [pat('k7', (tl, t) => ({ eyes: 'full0', mouth: 'full', gaze: 0, arms: 'grip' }), 0)], { tight: true, slam: 11.08, scr: ['mumps', () => 0] }),
  // "But when it happened again at ten,"  - guess who is back
  S(11.58, 'throat', 'pull', mv([0.12, 1.4, 1.15], [-0.04, 1.3, 0.7], [0, 1.2, -2.1], 48, [0, 1.1, Z0]), [lumpAt((tl, t) => ({ expr: t < 12.2 ? 'sly' : 'grin', arms: t < 12.15 ? 'case' : 'up', prop: t < 12.15 ? 'suitcase' : null }), (tl) => 0.75 - 0.75 * easeOut(clamp(tl / 0.55)), -1.98, (tl) => 0.1 * Math.abs(Math.sin(clamp(tl / 0.55) * 9.42)))], {}),
  // "another doctor said that made"
  S(13.08, 'clinB', 'pull', mv([-0.08, 1.42, 0.95], [0.06, 1.36, 0.65], [0.06, 1.22, Z0], 46, [0.1, 1.2, Z0]), [pat('k10', (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'throat' }), -0.24), P('d2', 0.42, (tl, t) => ({ expr: 'squint', gaze: -0.6, talk: true, arms: 'mug', prop: 'clip' }), -1.98)], { tight: true, scr: ['sum', () => 0] }),
  // "absolutely no sense."
  S(14.26, 'clinB', 'push', mv([0.06, 1.54, 0.85], [0.1, 1.5, 0.5], [0.1, 1.42, -2.3], 47, [0.2, 1.3, Z0]), [pat('k10', (tl, t) => ({ eyes: 'full0', mouth: 'full0', gaze: 0 }), -0.24), P('d2', 0.42, (tl, t) => ({ expr: 'angry', gaze: -0.4, talk: true, arms: 'up' }), -1.98)], { tight: true, slam: 14.95, scr: ['sum', (t) => 0.01 + 0.99 * Math.round(12 * easeOut(seg(t, 14.86, 14.98))) / 12 * (t > 14.85 ? 1 : 0) - (t < 14.86 ? 0.01 : 0)] }),
  // "Tests showed nothing,"
  S(15.76, 'clinB', 'push', mv([0.1, 1.86, 0.15], [0.03, 1.92, -0.3], [0.02, 2.02, -3.3], 46, [0, 2.0, -3.2], 0.003), [], { scr: ['scan', (t) => Math.round(t * 24)] }),
  // "...nothing"  - the search lights sweep past a perfectly normal lamp
  S(16.5, 'throat', 'push', mv([-0.06, 1.36, 0.95], [0.06, 1.28, 0.65], [0, 1.18, -2.1], 48, [0, 1.1, Z0]), [lumpAt((tl, t) => ({ eyes: 'full0', mouth: 'full0', hat: 'shade', arms: 'down', gaze: Math.sin(t * 6) }))], { beams: true, dim: 0.55 }),
  // "so doctors started blaming anxiety"
  S(17.04, 'clinB', 'pull', mv([-0.1, 1.52, 1.5], [0.05, 1.48, 1.12], [0, 1.34, -2.2], 48, [0, 1.2, Z0]), [P('d2', -0.55, (tl, t) => ({ expr: 'smug', gaze: 0.9, arms: 'point', talk: true }), -2.0), pat('k10', (tl, t) => ({ expr: t > 18.2 ? 'shock' : 'confused', gaze: t < 17.7 ? -1 : 1, arms: t > 18.2 ? 'cheeks' : 'grip', sweat: t > 18.2 }), 0), P('d3', 0.55, (tl, t) => ({ expr: 'smug', gaze: -0.9, arms: 'hold', talk: t > 17.8 }), -2.0)], { tight: true, scr: ['anx', (t) => Math.round(40 * smooth(seg(t, 17.9, 18.6))) / 40] }),
  // "and even accused me"
  S(18.94, 'clinB', 'push', on(0.32, Z0, 1.26, 1.7, 1.25, 0.05, 36), [P('d2', 0.32, (tl, t) => ({ expr: 'angry', gaze: 0, talk: true, arms: 'point' }), Z0), P('k10', -0.5, { expr: 'shock', gaze: 1, arms: 'grip' }, -2.0, 0.0)], { scr: ['anx', () => 1] }),
  // "of seeking ATTENTION."
  S(19.76, 'stage', 'pull', mv([0.0, 1.42, 0.85], [0.03, 1.5, 1.3], [0, 1.38, -2.2], 48, [0, 1.0, Z0]), [P('k10', 0, (tl, t) => ({ eyes: t < 20.1 ? 'neutral' : 'full0', mouth: t < 20.1 ? 'neutral' : 'full0', gaze: 0.8 * Math.sin(t * 5), arms: 'throat' }), Z0)], { beam: true, stars: [0, 2.1, -2.4, 19.95] }),
  // "For years,"
  S(20.72, 'bednight', 'pull', mv([-0.16, 1.5, 0.55], [0.0, 1.4, 0.2], [0, 1.16, -2.2], 46, [0, 1.1, -2.2]), [P('t19', 0, (tl, t) => ({ eyes: 'bored', mouth: 'bored', gaze: 0, arms: 'hold' }), -2.2, 0.02)]),
  // "I just LIVED with it."  - so did the lump
  S(21.52, 'throat', 'push', mv([0.16, 1.44, 1.1], [-0.02, 1.34, 0.6], [0.04, 1.18, -2.1], 48, [0, 1.1, Z0]), [lumpAt((tl, t) => ({ expr: 'smug', gaze: 1, arms: 'mug', prop: 'mug' }), 0, -2.02, -0.02)], {}),
  // "Then, at nineteen, I was drinking"
  S(22.58, 'cafe', 'pull', mv([-0.2, 1.42, 0.75], [0.04, 1.34, 0.45], [0.02, 1.14, -2.1], 48, [0, 1.0, -2.2]), [tab('t19', (tl, t) => ({ expr: t < 23.7 ? 'grin' : 'smug', gaze: t < 23.7 ? 0 : 0.6, gazeY: 0.4, arms: t < 23.7 ? 'wave' : 'hold' }))], { mug: 1, steamM: true }),
  // "hot coffee"
  S(24.16, 'cafe', 'push', mv([0.1, 1.2, -0.35], [0.05, 1.12, -0.62], [0.0, 0.94, -1.6], 45, [0.0, 0.95, -1.5], 0.008), [tab('t19', (tl, t) => ({ eyes: 'grin', mouth: 'open', gaze: 0, gazeY: 0.7, arms: 'down' }))], { mug: (t) => 1 + smooth(seg(t, 24.35, 24.9)), steamM: true }),
  // "when something suddenly SHIFTED in my throat."  - coffee flood
  S(24.98, 'throat', 'zoom', mv([-0.12, 1.5, 1.2], [0.08, 1.42, 0.7], [0, 1.28, -2.1], 48, [0, 1.2, Z0]), [lumpAt((tl, t) => ({ expr: t < 25.2 ? 'shock' : 'scream', arms: 'up', gaze: 0 }), (tl) => 0.26 * Math.sin(tl * 5.5), -1.95, (tl) => 0.42 * smooth(clamp((tl - 0.15) / 0.7)) + 0.05 * Math.sin(tl * 9))], { coffee: (tl) => 0.68 * smooth(clamp((tl - 0.05) / 0.8)) + 0.03 * Math.sin(tl * 8), shakeS: 0.7 }),
  // "I started coughing"
  S(26.86, 'cafe', 'pull', on(0, ZT, HS, 2.15, 1.7, 0.05, 37), [tab('t19', (tl, t) => ({ expr: 'scream', arms: 'throat', blush: 0.5 + 0.4 * Math.sin(t * 9), lump: 1.3 }), (tl) => 0.03 * Math.sin(tl * 30))], { cough: [0, 1.08, -2.1], shakeS: 0.5 }),
  // "and eventually spat out"
  S(28.0, 'cafe', 'pull', mv([-0.14, 1.36, 0.55], [0.08, 1.24, 0.15], [0.04, 1.0, -2.0], 47, [0.05, 0.95, -1.8]), [tab('t19', (tl, t) => ({ eyes: t < 28.5 ? 'scream' : 'shock', mouth: t < 28.5 ? 'full' : 'open', arms: 'grip', gaze: 0, gazeY: t > 28.7 ? 1 : 0 }))], { fly: ['stone', [0, 1.08, -2.14], [0.2, TT + 0.065, -1.16], 28.5, 28.92, 0.5], drops: [0, 1.08, -2.1, 28.5], saucer: 1 }),
  // "a TONSIL STONE."
  S(29.08, 'cafe', 'push', mv([0.12, 1.2, -0.42], [0.18, 1.06, -0.64], [0.2, 0.86, -1.2], 42, [0.2, 0.81, -1.14], 0.005), [tab('t19', { eyes: 'shock', mouth: 'shock', gaze: 0.6, gazeY: 1, arms: 'grip' })], { fly: ['stone', [0, 0, 0], [0.2, TT + 0.065, -1.16], 0, 0.1, 0], saucer: 2, stars: [0.2, 0.84, -1.2, 29.3, 0.4] }),
  // "Finally, an EXPLANATION!"
  S(29.9, 'cafe', 'pull', mv([0.1, 1.34, 0.05], [0.0, 1.38, 0.5], [0, 1.14, -2.2], 48, [0, 1.0, -2.2]), [tab('t19', (tl, t) => ({ expr: t < 30.4 ? 'grin' : 'laugh', arms: 'up', bob: true }), (tl) => 0.05 * Math.sin(tl * 10))], { conf: 30.0, saucer: 1, fly: ['stone', [0, 0, 0], [0.2, TT + 0.065, -1.16], 0, 0.1, 0] }),
  // "Except,"
  S(31.34, 'cafe', 'push', on(0, ZT, HS, 1.75, 1.35, 0.03, 36), [tab('t19', (tl, t) => ({ expr: t < 31.52 ? 'grin' : 'full0', arms: t < 31.52 ? 'both' : 'feel', gaze: 0, lump: 1 + 0.35 * spring(t, 31.55, 3, 4) }))], { conf: 30.0 }),
  // "the problem never went away."
  S(32.16, 'throat', 'zoom', on(0, -2.0, 1.2, 1.95, 1.5, 0.06, 40), [lumpAt((tl, t) => ({ expr: 'sly', gaze: 0.2, shades: 1, shadesY: -120 * (1 - easeOut(seg(t, 32.45, 32.7))), arms: 'mug', prop: 'juice' }), 0, -2.0)], {}),
  // "At 32, I had my tonsils"
  S(33.46, 'or', 'pull', mv([-0.16, 1.5, 0.95], [0.02, 1.44, 0.6], [0.06, 1.22, -2.1], 48, [0, 1.1, -2.1]), [P('me32', -0.2, (tl, t) => ({ expr: 'awkward', gaze: 1, arms: 'hold' }), -2.2), P('surg', 0.52, (tl, t) => ({ eyes: 'squint', gaze: -0.8, mask: true, glove: true, arms: 'both' }), -1.98)], { tight: true }),
  // "tonsils REMOVED."  - bye
  S(34.74, 'or', 'push', on(0.62, -1.98, 1.26, 2.15, 1.8, 0.05, 38), [P('surg', 0.44, (tl, t) => ({ eyes: 'grin', mask: true, glove: true, gaze: 0.5, arms: 'show', prop: 'jar' }), -1.98)], { stars: [0.86, 1.32, -1.9, 34.95, 0.45] }),
  // "Still NOTHING."
  S(35.58, 'or', 'whip -1', on(-0.2, -2.2, 1.17, 2.0, 1.6, 0.04, 36), [P('me32', -0.2, (tl, t) => ({ eyes: t < 35.85 ? 'grin' : 'bored', mouth: t < 35.85 ? 'grin' : 'bored', gaze: 0, arms: t < 35.85 ? 'cheeks' : 'feel', lump: 1.2 }), -2.2)], {}),
  // "Then I spent another THREE YEARS getting"
  S(36.44, 'clinB', 'pull', mv([-0.1, 1.5, 1.1], [0.05, 1.46, 0.75], [0.05, 1.38, -2.2], 48, [0, 1.2, Z0]), [pat('me', (tl, t) => ({ expr: 'awkward', gaze: 1, arms: 'grip' }), -0.18), P('d4', 0.5, (tl, t) => ({ expr: 'grin', gaze: -0.7, arms: 'wave' }), -1.98)], { tight: true, scr: ['shots', (t) => 1 + 146 * smooth(seg(t, 36.8, 37.9))] }),
  // "allergy treatments."
  S(37.92, 'clinB', 'push', on(EX, Z0, SH.me35 - 0.04, 2.05, 1.75, 0.05, 45), [pat('me35', (tl, t) => ({ eyes: Math.sin(t * 9) > 0 ? 'shock' : 'scream', mouth: 'awkward', gaze: Math.sin(t * 7), arms: 'grip', sweat: true }))], { syr: [EX, SH.me35 - 0.06], scr: ['shots', () => 147] }),
  // "Nothing worked."
  S(39.18, 'throat', 'zoom', mv([-0.75, 0.75, 0.7], [-0.5, 0.95, 0.35], [0.02, 1.2, -2.1], 48, [0, 1.1, Z0]), [lumpAt((tl, t) => ({ expr: 'yawn', arms: 'both', hat: 'party' }), 0, -2.0)], {}),
  // "By this point,"
  S(40.06, 'bednight', 'pull', mv([0.14, 1.5, 0.6], [0.0, 1.38, 0.1], [0, 1.14, -2.2], 46, [0, 1.1, -2.2]), [P('meP', 0, (tl, t) => ({ expr: 'tired', gaze: 0, arms: 'hold' }), -2.2)]),
  // "I'd basically accepted that I'd never get an answer."  - happy 35th, lump
  S(40.94, 'home', 'push', mv([-0.12, 1.42, 0.45], [0.05, 1.3, -0.1], [0, 1.05, -2.0], 47, [0, 0.98, -1.9]), [tab('me', (tl, t) => ({ eyes: t > 42.5 && t < 42.95 ? 'laugh' : 'bored', mouth: t > 42.3 && t < 42.95 ? 'shock' : 'bored', hat: 'party', gaze: 0, gazeY: 0.6, arms: 'hold' }))], { cake: 42.62 }),
  // "Then, YESTERDAY,"
  S(43.18, 'home', 'pull', mv([0.1, 1.36, 0.1], [-0.04, 1.42, 0.65], [0, 1.12, -2.2], 48, [0, 1.0, -2.2]), [tab('me', (tl, t) => ({ expr: t < 43.8 ? 'bored' : 'neutral', gaze: 0, gazeY: t > 43.8 ? 0.9 : 0, arms: 'hold' }))], { food: 43.36 }),
  // "I was eating TACO RICE"
  S(44.36, 'home', 'push', mv([0.16, 1.3, -0.45], [0.02, 1.16, -0.72], [0.0, 0.94, -1.45], 44, [0, 0.86, -1.36], 0.006), [tab('me', (tl, t) => ({ expr: 'grin', gaze: 0, gazeY: 1, arms: 'hold' }))], { food: 1, steamF: true, stars: [0, 0.95, -1.44, 44.8, 0.55] }),
  // "when I bit down"
  S(45.42, 'home', 'pull', mv([-0.08, 1.22, 0.05], [0.03, 1.16, -0.25], [0, 0.99, -2.2], 45, [0, 1.0, -2.2]), [tab('me', (tl, t) => ({ eyes: 'laugh', mouth: t < 45.78 ? 'open' : 'full', arms: 'eat', prop: 'fork', empty: t > 45.78 }))], { food: 1 }),
  // "on something incredibly HARD."
  S(46.42, 'home', 'zoom', on(0, ZT, HS + 0.06, 1.85, 1.6, 0.03, 38), [tab('me', (tl, t) => ({ eyes: t < 46.62 ? 'laugh' : 'shock', mouth: t < 46.62 ? 'full' : 'bite', gaze: 0, arms: 'grip', sweat: t > 46.8 }))], { food: 1, crunch: 46.62, slam: 46.62, shakeS: 0.25 }),
  // "I spat it into a napkin."
  S(47.52, 'home', 'pull', mv([-0.12, 1.36, 0.45], [0.1, 1.24, 0.05], [0.06, 1.0, -2.0], 47, [0.08, 0.95, -1.8]), [tab('me', (tl, t) => ({ eyes: t < 47.86 ? 'scream' : 'full0', mouth: t < 47.82 ? 'full' : t < 48.1 ? 'open' : 'full0', arms: 'grip', gaze: 0.6, gazeY: t > 48.1 ? 1 : 0, gone: t > 47.86 }))], { food: 1, fly: ['bone', [0, 1.08, -2.14], [NAP.x, NAP.y + 0.034, NAP.z], 47.84, 48.3, 0.55], drops: [0, 1.08, -2.1, 47.84] }),
  // "It was a small chunk of BONE."
  S(48.86, 'home', 'push', mv([0.14, 1.2, -0.42], [0.26, 1.04, -0.68], [NAP.x, NAP.y + 0.05, NAP.z - 0.03], 40, [NAP.x, NAP.y + 0.03, NAP.z], 0.005), [tab('me', { eyes: 'shock', mouth: 'shock', gaze: 0.8, gazeY: 1, arms: 'grip', gone: true })], { food: 1, fly: ['bone', [0, 0, 0], [NAP.x, NAP.y + 0.034, NAP.z], 0, 0.1, 0], stars: [NAP.x, NAP.y + 0.06, NAP.z - 0.06, 50.05, 0.42] }),
  // ================= EXPLANATION
  // "But here's the CRAZY part."
  S(50.6, 'home', 'pull', on(0, ZT, HS, 1.95, 1.25, 0.05, 36), [tab('me', (tl, t) => ({ expr: t < 51.2 ? 'full0' : 'shock', talk: true, gaze: 0, arms: t < 51.2 ? 'feel' : 'cheeks', gone: true }))], { food: 1 }),
  // "The MOMENT it came out,"  - off with the blanket
  S(51.92, 'throat', 'zoom', mv([-0.06, 1.42, 1.15], [0.04, 1.34, 0.8], [0, 1.2, -2.1], 48, [0, 1.1, Z0]), [P('bone', (tl) => 0.0 + 0.1 * smooth(clamp((tl - 0.7) / 0.3)), (tl, t) => ({ hide: t < 52.24, expr: t < 52.5 ? 'shock' : 'grin', arms: t < 52.5 ? 'cheeks' : 'wave', gaze: 0 }), (tl) => -1.95 + 1.9 * Math.pow(clamp((tl - 0.78) / 0.42), 2), (tl) => 0.95 * Math.pow(clamp((tl - 0.78) / 0.42), 2)), lumpAt((tl, t) => ({ hide: t > 52.56, expr: 'shock', arms: 'up' }), 0, -1.9, (tl) => (tl < 0.3 ? -0.03 * smooth(clamp(tl / 0.3)) : 2.6 * Math.pow(clamp((tl - 0.3) / 0.32), 2)))], { poof: 52.24 }),
  // "that lump sensation I'd lived with"
  S(53.08, 'home', 'pull', mv([-0.1, 1.24, 0.05], [0.04, 1.18, -0.2], [0, 1.0, -2.2], 45, [0, 1.0, -2.2]), [tab('me', (tl, t) => ({ expr: t < 53.7 ? 'confused' : 'shock', gaze: 0, gazeY: t < 53.7 ? 0.8 : 0, arms: 'throat', gone: true }))], { food: 1, fly: ['bone', [0, 0, 0], [NAP.x, NAP.y + 0.034, NAP.z], 0, 0.1, 0] }),
  // "for THIRTY-FIVE YEARS"  - all the way back
  S(54.3, 'clinB', 'pull', mv([0.03, 1.5, 1.4], [0.0, 1.46, 1.05], [0.02, 1.16, -2.2], 49, [0, 1.2, -1.8]), ages(54.4, 0.24, true, [{ expr: 'grin', arms: 'up', gone: true }, { expr: 'sad', arms: 'feel' }, { expr: 'confused', arms: 'feel' }, { expr: 'tired', arms: 'throat' }, { expr: 'shock', arms: 'throat' }]), { tight: true, scr: ['years', (t) => Math.round(35 * (1 - smooth(seg(t, 54.4, 55.5))))] }),
  // "was completely GONE."
  S(55.72, 'throat', 'push', mv([-0.14, 1.5, 1.2], [0.05, 1.36, 0.6], [0, 1.22, -2.2], 48, [0, 1.2, -2.1]), [], { rent: 56.4, gold: true, stars: [0, 1.35, -1.75, 56.6] }),
  // "No more SWELLING."
  S(57.06, 'home', 'pull', on(0, ZT, HS, 1.85, 1.45, 0.05, 36), [tab('me', (tl, t) => ({ expr: 'grin', gaze: 0, arms: t < 57.6 ? 'throat' : 'both', gone: true }))], { food: 1 }),
  // "No more DISCOMFORT."
  S(58.08, 'home', 'pull', mv([0.1, 1.4, 0.3], [-0.05, 1.46, 0.65], [0, 1.14, -2.2], 48, [0, 1.0, -2.2]), [tab('me', (tl, t) => ({ expr: 'laugh', arms: 'dance', bob: true, gone: true }), (tl) => 0.09 * Math.sin(tl * 9))], { food: 1, conf: 58.1 }),
  // "Nothing."  - silence
  S(59.1, 'home', 'push', on(0, ZT, HS, 1.5, 1.22, 0.02, 34), [tab('me', (tl, t) => ({ eyes: t < 59.62 ? 'full0' : 'grin', mouth: t < 59.62 ? 'full0' : 'grin', gaze: 0, arms: 'hold', gone: true }))], { food: 1 }),
  // ================= PAYOFF
  // "After decades of doctors,"
  S(59.92, 'clinB', 'pull', mv([-0.14, 1.46, 2.5], [0.05, 1.4, 2.2], [0, 1.2, -2.1], 48, [0, 1.2, Z0]), [P('d1', -0.66, (tl, t) => ({ expr: 'confused', gaze: 1, arms: 'shrug' }), -1.9), P('d2', -0.22, (tl, t) => ({ expr: 'squint', gaze: 0.5, arms: 'mug', prop: 'clip' }), -1.8), P('d3', 0.22, (tl, t) => ({ expr: 'awkward', gaze: -0.5, arms: 'hold' }), -1.8), P('d4', 0.66, (tl, t) => ({ expr: 'confused', gaze: -1, arms: 'shrug' }), -1.9)], { tight: true, scr: ['who', () => 0] }),
  // "tests,"
  S(61.42, 'clinB', 'push', mv([-0.04, 1.84, 0.15], [0.02, 1.94, -0.25], [0.02, 2.02, -3.3], 46, [0, 2.0, -3.2], 0.003), [], { scr: ['scan', (t) => Math.round(t * 24)] }),
  // "surgery,"
  S(62.08, 'or', 'pull', on(0.62, -1.98, 1.26, 2.2, 1.95, 0.05, 38), [P('surg', 0.44, { eyes: 'shock', mask: true, glove: true, gaze: 0.5, arms: 'show', prop: 'jar' }, -1.98)], {}),
  // "and treatments,"
  S(62.62, 'clinB', 'whip -1', on(EX, Z0, SH.me35 - 0.04, 2.05, 1.85, 0.04, 45), [pat('me35', (tl, t) => ({ expr: 'scream', arms: 'grip', sweat: true }))], { syr: [EX, SH.me35 - 0.06], scr: ['shots', () => 147] }),
  // "the thing that finally changed EVERYTHING"
  S(63.34, 'home', 'pull', mv([-0.16, 1.28, -0.1], [0.04, 1.2, -0.38], [0, 0.93, -1.5], 44.9, [0, 0.96, -1.36], 0.007), [tab('me', (tl, t) => ({ expr: t < 64.2 ? 'shock' : 'grin', gaze: 0, gazeY: 0.8, arms: t < 64.2 ? 'cheeks' : 'clap', gone: true }))], { podium: 63.5, stars: [0, 1.0, -1.42, 63.75, 0.5] }),
  // "was one unexpected"
  S(65.12, 'home', 'pull', mv([-0.06, 1.34, 0.35], [0.03, 1.26, 0.0], [0, 1.05, -2.2], 47, [0, 1.0, -2.2]), [tab('me', (tl, t) => ({ expr: 'grin', gaze: 0, arms: 'mug', prop: 'fork', gone: true }))], { food: 1, steamF: true }),
  // "BITE of dinner."  - the last move flies on into the open mouth of frame 1
  S(66.12, 'home', 'push', on(0, ZT, HS, 1.7, 1.15, 0.03, 36), [tab('me', (tl, t) => ({ eyes: 'laugh', mouth: 'open', arms: 'eat', prop: 'fork', gone: true }))], { food: 1 }),
];
export const total = 4040 / 60;
for (const s of SHOTS) if ((s.set === 'home' || s.set === 'cafe') && !s.cam.on && s.cam.fov >= 45) for (const k of ['a', 'b', 'look']) s.cam[k].y += 0.1;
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
  const tl = t - s.t0, home = s.set === 'home';
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  if (s.scr) wallScr.set(s.scr[0], Math.round(s.scr[1](t) * 1000) / 1000);
  if (s.set === 'or') monScr.set(Math.round(t * 30) / 5);
  // the throat
  cozy.visible = s.set === 'throat'; tonsils.visible = t < 34; plaster.visible = t > 34 && t < 45; uvula.rotation.z = 0.14 * Math.sin(t * 3.1); uvula.rotation.x = 0.08 * Math.sin(t * 2.3);
  coffee.visible = pour.visible = !!s.coffee; if (s.coffee) { coffee.position.set(0.25 * Math.sin(t * 2.2), s.coffee(tl), 0.12 * Math.sin(t * 3.1)); coffee.rotation.y = 0.06 * Math.sin(t * 4.1); pour.position.x = 0.62 + 0.03 * Math.sin(t * 21); pour.scale.x = 1 + 0.08 * Math.sin(t * 17); }
  rent.visible = s.rent !== undefined && t > s.rent - 0.22; if (rent.visible) { rent.position.set(0, 1.22 + 2.0 * (1 - easeOut(seg(t, s.rent - 0.22, s.rent))) * (t < s.rent ? 1 : 0) + 0.04 * Math.abs(spring(t, s.rent, 4, 8)), -1.72); rent.rotation.z = 0.1 * spring(t, s.rent, 3, 5) - 0.03; }
  beams.forEach((b, i) => { b.visible = !!s.beams || (!!s.beam && i === 0) || (!!s.gold); if (s.beams) { b.position.set(i ? 0.9 : -0.9, 3.1, -1.35); b.rotation.z = (i ? -0.32 : 0.32) + 0.42 * Math.sin(t * 6 + i * 2.4); b.scale.set(0.7, 1, 0.7); } else if (s.beam) { b.position.set(0, 3.5, Z0); b.rotation.z = 0.02 * Math.sin(t * 3); b.scale.set(0.95, 1, 0.95); } else if (s.gold) { b.position.set(i ? 0.35 : -0.35, 3.4, -2.2); b.rotation.z = (i ? 0.14 : -0.14) + 0.05 * Math.sin(t * 1.4 + i); b.scale.set(1.1, 1, 1.1); } });
  // on the road
  if (s.set === 'road') { dashes.position.z = -((t * 9) % 1.8); trees.forEach((m) => { const z = 3 - ((t * 9 + m.userData.o * 1.0) % 13.6); m.position.set(m.userData.x, 0, z); m.scale.setScalar(Math.max(0.01, seg(z, -10.6, -8))); }); car.position.y = 0.012 * Math.sin(t * 23); car.rotation.z = 0.006 * Math.sin(t * 17); }
  // things on tables
  food.visible = home && !!s.food; if (food.visible) { const k = s.food > 2 ? pop(t, s.food, 0.35) : 1; food.scale.setScalar(Math.max(0.01, k)); }
  setT.visible = home; napkin.visible = home && t > 44; podium.visible = s.podium !== undefined; cake.visible = !!s.cake; crunchB.visible = s.crunch !== undefined && t >= s.crunch;
  if (cake.visible) flames.forEach((m, i) => { const k = t > s.cake ? 1 - seg(t, s.cake, s.cake + 0.1) : 1; m.visible = k > 0; m.scale.set(1, 1.7 * k * (1 + 0.15 * Math.sin(t * 27 + i * 2)), 1); });
  if (crunchB.visible) { const k = pop(t, s.crunch, 0.18); crunchB.position.set(0.03, HS + 0.35, -2.0); crunchB.scale.setScalar(0.52 * k * (1 + 0.03 * Math.sin(t * 33))); crunchB.rotation.z = 0.05 * Math.sin(t * 29); }
  { const m = s.mug === undefined ? 0 : R(s.mug, 0, 0) === s.mug ? s.mug : s.mug(t); mug.visible = m > 0; const k = Math.max(0, m - 1); mug.position.set(0.0 + 0.02 * k, TT + 0.25 * k, -1.45 - 0.42 * k); mug.rotation.set(-0.5 * k, -0.15, 0); }
  saucer.visible = !!s.saucer; saucer.children[1].visible = s.saucer === 2;
  // the bone and the stone in flight, then at rest
  chunk.visible = stoneM.visible = false;
  if (s.fly) { const [w, a, b, t0, t1, arc] = s.fly, m = w === 'bone' ? chunk : stoneM; if (t >= t0) { const k = seg(t, t0, t1), h = arc ? 0.05 * Math.abs(spring(t, t1, 3, 9)) : 0; m.visible = true; m.position.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k) + arc * 4 * k * (1 - k) * 0.6 + (k >= 1 ? h : 0), lerp(a[2], b[2], k)); m.rotation.set(w === 'bone' ? 0 : 0.2, 0.5 + 14 * (1 - k), 9 * (1 - k)); m.scale.setScalar(1); } }
  if (s.podium) { chunk.visible = true; const k = easeOut(seg(t, s.podium, s.podium + 0.35)); chunk.position.set(0, TT + 0.2 + 0.14 * (1 - k) + 0.012 * Math.sin(t * 3), -1.36); chunk.rotation.set(0.25, t * 2.2, 0.35); chunk.scale.setScalar(1.35); }
  // needles everywhere
  syr.forEach((g, i) => { g.visible = !!s.syr; if (!s.syr) return; const a = -0.55 + i / 6 * (Math.PI + 1.1), jab = Math.pow(Math.max(0, Math.sin(t * 7 + i * 1.9)), 3), r = 0.56 - 0.12 * jab; g.position.set(s.syr[0] + Math.cos(a) * r, s.syr[1] + Math.sin(a) * r * 1.05, -1.86); g.rotation.set(0, 0, a - Math.PI / 2); g.scale.setScalar(0.52); });
  // confetti, sparkles, drips and smoke
  conf.forEach((m, i) => { const q = s.conf === undefined ? -1 : t - s.conf - 0.12 * hash(i); m.visible = q > 0; if (q <= 0) return; const a = hash(i * 3) * 6.283, v = 0.5 + 0.9 * hash(i * 7), e = 1 - Math.exp(-q * 4); m.position.set(Math.cos(a) * v * 0.62 * e + 0.04 * Math.sin(t * 4 + i), 1.15 + (0.35 + 0.75 * hash(i * 5)) * e - 0.42 * q * q * 0.7, -1.95 + 0.5 * hash(i * 11)); m.rotation.set(t * (3 + 4 * hash(i)), t * (2 + 5 * hash(i * 2)), i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1, z = st?.[4] ?? 1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = (0.28 + 0.34 * easeOut(clamp(q / 0.6))) * z; m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, z * Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  drops.forEach((m, i) => { m.visible = false; if (!s.drops) return; const q = t - s.drops[3]; if (q < 0 || q > 0.5) return; m.visible = true; const a = (hash(i) - 0.5) * 1.6; m.position.set(s.drops[0] + Math.sin(a) * 0.9 * q, s.drops[1] + (0.5 + 0.9 * hash(i * 3)) * q - 2.6 * q * q, s.drops[2] + 1.1 * q); m.scale.setScalar((0.7 + 0.8 * hash(i * 7)) * (1 - seg(q, 0.35, 0.5))); });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.poof) { const q = t - s.poof; if (q > 0 && q < 0.55) { m.visible = true; const k = easeOut(q / 0.55), a = i * 0.5236; m.position.set(Math.cos(a) * 0.55 * k, 0.95 + Math.sin(a) * 0.55 * k, -1.7); m.scale.setScalar(0.5 + 1.0 * k); m.material.opacity = 0.8 * (1 - k); } }
    if (s.cough) { const k = (t * 2.2 + i / 12) % 1; m.visible = true; m.position.set(s.cough[0] + (hash(i) - 0.5) * 0.9 * k, s.cough[1] - 0.02 + (hash(i * 3) - 0.4) * 0.35 * k, s.cough[2] + 0.5 * k); m.scale.setScalar(0.12 + 0.5 * k); m.material.opacity = 0.5 * (1 - k); }
    if ((s.steamM && s.set === 'cafe') || (s.steamF && food.visible)) { const k = (t * 0.6 + i / 12) % 1, bx = s.steamM ? mug.position : food.position; m.visible = true; m.position.set(bx.x + 0.05 * Math.sin(i * 2 + t * 2.4 + k * 4), bx.y + 0.19 + 0.42 * k, bx.z + 0.02); m.scale.setScalar(0.22 + 0.5 * k); m.material.opacity = 0.13 * Math.sin(Math.PI * k); } });
  disL.forEach((l) => { l.intensity = 0; });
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
  const E = SETS[s.set], night = !!s.dim, dim = s.dim ?? 1, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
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
  if (s.slam !== undefined) { const e = 0.035 * spring(t, s.slam, 9, 8); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set(['seven', 'painful', 'lump', 'throat', '35', 'nobody', 'wrong', 'road', 'trip', 'doctor', 'doctors', 'mumps', '10', 'no', 'sense', 'nothing', 'anxiety', 'accused', 'attention', 'lived', '19', 'hot', 'coffee', 'shifted', 'coughing', 'tonsil', 'stone', 'finally', 'explanation', 'except', 'never', '32', 'tonsils', 'removed', 'three', 'allergy', 'accepted', 'answer', 'yesterday', 'taco', 'rice', 'bit', 'hard', 'spat', 'bone', 'crazy', 'moment', 'completely', 'gone', 'swelling', 'discomfort', 'decades', 'surgery', 'everything', 'unexpected', 'bite', 'dinner']);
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
  grade.material.uniforms.exposure.value = (1 + tr.flash); grade.material.uniforms.sepia.value = 0;   // house rule: no fade-in or fade-out
  renderer.setRenderTarget(null); grade.render(renderer);
}
window.renderAt = renderAt; window.total = total; window.__dbg = { camera, scene };
