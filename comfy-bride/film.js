// "You look… COMFY!" - 2D code-drawn characters in ten small 3D worlds.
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

// ---------- 1. the garden: the final brunch (and, at night, the party) ----------
const gardenG = outdoor('garden', { sky: ['#5fb0e8', '#a8dcf4', '#fdf0d8'], cloud: 'rgba(255,255,255,0.75)', hills: ['#a8c8a0', '#86b67a'], woods: ['#5f9a55', '#6fab60', '#4f8a4a'], ground: ['#79b04c', '#8cc45a', '#649a3e', '#9ad068'], bg: 0xa8dcf4, hemi: [0xeaf4ff, 0x9ab070, 0.62], sun: [0xffe2b0, 0.42, [3, 5, 4]], kI: 0.84 });
hedge(gardenG, -3.1, -4.3, 3.4, 1.3); hedge(gardenG, 3.1, -4.3, 3.4, 1.3); tree(gardenG, -4.2, -5.6, 1.5); tree(gardenG, 4.6, -5.4, 1.6); tree(gardenG, 1.7, -7.2, 1.3); tree(gardenG, -1.4, -7.6, 1.4);
arch(gardenG, 0, -3.7, 1.0, 1.35, 1);
const sign3 = sign(gardenG, 1.5, 0.52, 1024, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 50, '#fffaf0'); c.strokeStyle = '#d8a84a'; c.lineWidth = 12; c.beginPath(); c.roundRect(24, 24, w - 48, h - 48, 40); c.stroke(); txt(c, 'DAY 3', w / 2, 128, 150, '#d8507a'); txt(c, 'THE FINAL BRUNCH', w / 2, 258, 76, '#5a4030'); }, 0, 1.86, -3.62);
const sign2 = sign(gardenG, 1.5, 0.52, 1024, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 50, '#2a2350'); c.strokeStyle = '#ff7fb0'; c.lineWidth = 12; c.beginPath(); c.roundRect(24, 24, w - 48, h - 48, 40); c.stroke(); txt(c, 'DAY 2', w / 2, 128, 150, '#ffd21f'); txt(c, 'PARTY TILL 4 A.M.', w / 2, 258, 76, '#fff'); }, 0, 1.86, -3.62);
for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.03, 0.03, 2.9, 10), mat(0xf4ead6, 0.6), s * 2.6, 1.45, -3.2, gardenG); add(new THREE.CylinderGeometry(0.03, 0.03, 2.9, 10), mat(0xf4ead6, 0.6), s * 3.0, 1.45, 0.6, gardenG); }
bulbs(gardenG, [[-3.0, 2.85, 0.6], [-2.6, 2.85, -3.2], [2.6, 2.85, -3.2], [3.0, 2.85, 0.6]], 0.4, 15); bulbs(gardenG, [[-3, 2.85, 0.6], [2.6, 2.85, -3.2]], 0.45, 18); bulbs(gardenG, [[3, 2.85, 0.6], [-2.6, 2.85, -3.2]], 0.45, 18);
for (const [x, z, k] of [[-1.95, -2.75, 1], [1.95, -2.75, 2]]) { table(gardenG, x, z); posy(gardenG, x, 0.86, z, 1.5, k); add(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 16), glassM, x, 0.8, z, gardenG, false); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.6; plate(gardenG, x + Math.cos(a) * 0.36, 0.72, z + Math.sin(a) * 0.36, 0.1); flute(gardenG, x + Math.cos(a + 0.4) * 0.4, 0.72, z + Math.sin(a + 0.4) * 0.4); } for (const [a] of [[0.4], [2.7], [4.7]]) chair(gardenG, x + Math.cos(a) * 0.95, z - Math.abs(Math.sin(a)) * 0.6, -a); }
for (const [x, y, c, s] of [[-2.75, 2.0, 0xf6a5bd, 1], [-2.55, 2.3, 0xfff4ee, 1.1], [-2.95, 2.35, 0xe8c26a, 0.9], [2.75, 2.05, 0xe8c26a, 1], [2.55, 2.35, 0xf6a5bd, 1.1], [2.98, 2.4, 0xfff4ee, 0.9]]) balloon(gardenG, x, y, -3.3, c, s);
{ const p = []; for (let i = 0; i < 130; i++) p.push([(hash(i) - 0.5) * 1.5, 0.012, -3.3 + 4 * hash(i * 3), 0.024, PINKS[i % 5], 1, 0.25, 0.8]); balls(gardenG, p, 0); }
// ---------- 1b. the buffet: every meal of the weekend on one table (its own spot, far from the lawn's cameras) ----------
const BUF = { x: 0, y: 0.78, z: 3.6 };
const bufG = new THREE.Group(); gardenG.add(bufG); bufG.visible = false;
{ const g = bufG, y = BUF.y, z = -1.7; add(rbox(5.4, 0.04, 0.95, 0.015), clothM, 0, y - 0.02, z, g); add(new THREE.PlaneGeometry(5.4, 0.76), mat(0xfff4ea, 0.92, 0, { side: THREE.DoubleSide }), 0, y - 0.4, z + 0.47, g); add(rbox(5.38, 0.004, 0.3, 0.002), mat(0xf6a5bd, 0.95), 0, y + 0.001, z + 0.2, g);
  const tag = (s, x) => sign(g, 0.44, 0.15, 512, (c, w, h) => { rr(c, 4, 4, w - 8, h - 8, 26, '#fffaf0'); c.lineWidth = 9; c.strokeStyle = '#d8507a'; c.beginPath(); c.roundRect(8, 8, w - 16, h - 16, 24); c.stroke(); txt(c, s, w / 2, h / 2 + 4, 66, '#5a2a3a'); }, x, y + 0.1, z + 0.42).rotation.x = -0.12;
  // breakfast: croissants. lunch: lobster. dinner: roast. midnight: burgers. and the cake
  const cro = mat(0xd89238, 0.5); for (let i = 0; i < 7; i++) { const cx = -2.05 + (i % 4) * 0.13 - (i > 3 ? -0.06 : 0), cy = y + 0.05 + (i > 3 ? 0.07 : 0); for (let k = -2; k <= 2; k++) { const b = add(new THREE.SphereGeometry(0.036 - Math.abs(k) * 0.006, 12, 8), cro, cx + k * 0.024, cy, z + 0.1 + Math.abs(k) * 0.013, g); b.scale.set(0.7, 0.9, 1.2); } } add(rbox(0.66, 0.018, 0.3, 0.008), mat(0x9a6a3e, 0.6), -1.88, y + 0.01, z + 0.1, g); tag('BREAKFAST', -1.88);
  const lob = mat(0xd8301e, 0.3); const L = (geo, x, yy, zz, sx = 1, sy = 1, sz = 1, rz = 0, ry = 0) => { const m = add(geo, lob, x, yy, zz, g); m.scale.set(sx, sy, sz); m.rotation.set(0, ry, rz); return m; }; const sp = new THREE.SphereGeometry(0.06, 18, 12); plate(g, -0.95, y, z + 0.06, 0.27); for (let i = 0; i < 6; i++) L(sp, -1.12 + i * 0.055, y + 0.06, z + 0.06, 0.8, 0.9 - i * 0.05, 1.15 - i * 0.06); L(sp, -0.78, y + 0.06, z + 0.06, 1.4, 1, 1.2); for (const s of [-1, 1]) { L(sp, -0.72, y + 0.06, z + 0.06 + s * 0.13, 1.5, 0.5, 0.6, 0, -s * 0.5); L(sp, -0.72 + 0.08, y + 0.07, z + 0.06 + s * 0.17, 0.8, 0.5, 0.45, 0, s * 0.4); L(new THREE.CylinderGeometry(0.004, 0.003, 0.3, 6), -0.6, y + 0.17, z + 0.06 + s * 0.05, 1, 1, 1, -0.9); } tag('LUNCH', -0.95);
  plate(g, 0.0, y, z + 0.04, 0.3); add(new THREE.SphereGeometry(0.17, 28, 18), new THREE.MeshPhysicalMaterial({ color: 0xb05a1c, roughness: 0.3, clearcoat: 0.8 }), 0, y + 0.13, z + 0.04, g).scale.set(1.2, 0.8, 0.95); for (const s of [-1, 1]) { const d = add(new THREE.CapsuleGeometry(0.05, 0.12, 6, 14), mat(0xb8641e, 0.35), s * 0.17, y + 0.12, z + 0.14, g); d.rotation.z = s * 1.0; add(new THREE.SphereGeometry(0.026, 10, 8), mat(0xf4ead2, 0.5), s * 0.27, y + 0.18, z + 0.16, g); } balls(g, Array.from({ length: 24 }, (_, i) => [Math.cos(i * 0.262) * 0.27, y + 0.035, z + 0.04 + Math.sin(i * 0.262) * 0.25, 0.032, i % 3 ? 0x5a9a3c : 0xd8302a])); tag('DINNER', 0);
  for (let i = 0; i < 3; i++) { const x = 0.74 + i * 0.21, zz = z + 0.1 - (i % 2) * 0.1; add(new THREE.CylinderGeometry(0.08, 0.075, 0.03, 24), mat(0xd8963c, 0.6), x, y + 0.03, zz, g); add(new THREE.CylinderGeometry(0.086, 0.086, 0.024, 24), mat(0x5a2e18, 0.8), x, y + 0.058, zz, g); add(new THREE.CylinderGeometry(0.095, 0.095, 0.008, 10), mat(0x6ab04a, 0.7), x, y + 0.075, zz, g); add(rbox(0.15, 0.008, 0.15, 0.003), mat(0xffc02e, 0.5), x, y + 0.084, zz, g).rotation.y = 0.5; const b = add(new THREE.SphereGeometry(0.083, 24, 14, 0, 6.3, 0, 1.57), mat(0xd8963c, 0.4), x, y + 0.09, zz, g); b.scale.y = 0.75; } add(rbox(0.75, 0.02, 0.34, 0.008), mat(0x9a6a3e, 0.6), 0.95, y + 0.006, z + 0.05, g); tag('MIDNIGHT', 0.95);
  for (let i = 0; i < 4; i++) { const r = 0.27 - i * 0.055, yy = y + 0.09 + i * 0.16; add(new THREE.CylinderGeometry(r, r, 0.16, 40), mat(0xfffaf4, 0.5), 1.9, yy, z, g); balls(g, Array.from({ length: 22 }, (_, k) => [1.9 + Math.cos(k * 0.2856) * r, yy - 0.07, z + Math.sin(k * 0.2856) * r, 0.022, k % 2 ? 0xf6a5bd : 0xfff4ee])); } posy(g, 1.9, y + 0.68, z, 0.8, 5); tag('CAKE  #2', 1.9);
  for (let i = 0; i < 9; i++) flute(g, -2.4 + i * 0.6 + 0.02, y, z - 0.28); for (const x of [-1.4, -0.46, 0.46, 1.42]) { posy(g, x, y + 0.14, z - 0.16, 1.2, x * 9); add(new THREE.CylinderGeometry(0.05, 0.04, 0.12, 14), plateM, x, y + 0.06, z - 0.16, g); } }

// ---------- 2. the church, ceremony one ----------
const churchG = indoor('church', { h: 3.8, rep: 1.5, wall: (c, w, h) => { c.fillStyle = '#e9dfcc'; c.fillRect(0, 0, w, h); for (let r = 0; r < 12; r++) for (let k = 0; k < 7; k++) { const q = 0.92 + 0.1 * hash(r * 9 + k); c.fillStyle = `rgb(${232 * q | 0},${220 * q | 0},${198 * q | 0})`; c.fillRect(k * 170 - (r % 2) * 85 + 3, r * 64 + 3, 164, 58); } }, floor: planks([150, 96, 60], '#4a2a16'), hemi: [0xfff0dc, 0x9a7050, 0.75], sun: [0xffd8a0, 0.7, [2, 4, 5]], key: 0xffe2b8, ceil: 0x8a6240 });
for (const x of [-1.9, 0, 1.9]) { const big = x === 0; const m = new THREE.Mesh(new THREE.PlaneGeometry(big ? 1.1 : 0.72, big ? 2.0 : 1.5), new THREE.MeshBasicMaterial({ alphaTest: 0.5, map: canvasTex(384, 704, (c, w, h) => { const P = () => { c.beginPath(); c.moveTo(10, h - 8); c.lineTo(10, w * 0.6); c.quadraticCurveTo(14, w * 0.15, w / 2, 8); c.quadraticCurveTo(w - 14, w * 0.15, w - 10, w * 0.6); c.lineTo(w - 10, h - 8); c.closePath(); }; P(); c.save(); c.clip(); const pal = ['#e85a7a', '#ffc84a', '#4aa8e0', '#6ac08a', '#a878d8', '#ff9a5a', '#8ad0f0']; for (let i = 0; i < 11; i++) for (let k = 0; k < 7; k++) { c.fillStyle = pal[(i * 3 + k * 5 + (big ? 0 : 2)) % 7]; c.beginPath(); c.moveTo(k * 64 - 10, i * 68); c.lineTo(k * 64 + 60, i * 68 + 20 * hash(i + k)); c.lineTo(k * 64 + 50, i * 68 + 70); c.lineTo(k * 64 - 14, i * 68 + 60); c.fill(); c.strokeStyle = '#2a2228'; c.lineWidth = 6; c.stroke(); } c.fillStyle = '#fff2c0'; c.beginPath(); c.arc(w / 2, 220, 74, 0, 7); c.fill(); c.stroke(); txt(c, '\u2665', w / 2, 228, 110, '#e8406a'); c.restore(); P(); c.strokeStyle = '#4a3a30'; c.lineWidth = 18; c.stroke(); }), color: new THREE.Color(1.15, 1.1, 1.05), fog: false })); m.position.set(x, big ? 2.35 : 2.15, -3.37); churchG.add(m); }
arch(churchG, 0, -2.95, 0.95, 1.3, 4, [0xfff8f0, 0xfff8f0, 0xf7d8c0, 0xf0e2c4]);
add(rbox(7, 0.14, 1.6, 0.02), mat(0x9a6a44, 0.6), 0, 0.0, -2.7, churchG); { const a = add(new THREE.PlaneGeometry(1.1, 6), mat(0xb8283e, 0.95), 0, 0.075, 1.0, churchG, false); a.rotation.x = -Math.PI / 2; a.position.y = 0.012; a.receiveShadow = true; }
for (let r = 0; r < 3; r++) for (const s of [-1, 1]) { const z = -0.9 + r * 0.95; add(rbox(1.9, 0.06, 0.4, 0.02), mat(0x7a4a2a, 0.5), s * 1.75, 0.44, z, churchG); add(rbox(1.9, 0.55, 0.06, 0.02), mat(0x7a4a2a, 0.5), s * 1.75, 0.68, z + 0.2, churchG); add(rbox(0.07, 0.98, 0.5, 0.02), mat(0x6a3e22, 0.5), s * 0.8, 0.49, z, churchG); posy(churchG, s * 0.74, 0.88, z + 0.1, 1.1, r + s, [0xfff8f0, 0xf7d8c0]); }
for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s * (1.35 + i * 0.2), hh = 1.1 + 0.18 * i; add(new THREE.CylinderGeometry(0.012, 0.02, hh, 10), mat(0xd8a84a, 0.35, 0.5), x, hh / 2 + 0.07, -3.0, churchG); add(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 12), mat(0xfff6e4, 0.6), x, hh + 0.15, -3.0, churchG); const f = add(new THREE.SphereGeometry(0.016, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.7) }), x, hh + 0.26, -3.0, churchG, false); f.scale.y = 2; }

// ---------- 3. the beach, ceremony two ----------
const beachG = outdoor('beach', { sky: ['#3f9fe0', '#8fd4f4', '#ffe8c8'], cloud: 'rgba(255,255,255,0.8)', sea: true, sand: true, ground: ['#f0d8a4', '#fbe8bc', '#dcc088'], bg: 0x8fd4f4, hemi: [0xeaf8ff, 0xe8cf9a, 0.6], sun: [0xfff0c8, 0.45, [-3, 5, 4]], kI: 0.68 });
arch(beachG, 0, -3.3, 0.95, 1.3, 7, [0xff7fb0, 0xffd21f, 0xff9a4a, 0xffffff, 0x5ad0c8]);
for (const [x, z, s, l] of [[-2.5, -4.6, 1, 0.2], [2.7, -4.2, 1.15, -0.25], [4.4, -5.8, 1.3, -0.1]]) { const t = add(new THREE.CylinderGeometry(0.06 * s, 0.11 * s, 3 * s, 10), mat(0x9a7448, 0.9), x, 1.45 * s, z, beachG); t.rotation.z = l * 0.5; const tx = x - Math.sin(l * 0.5) * 1.5 * s, ty = 2.92 * s; for (let i = 0; i < 9; i++) { const a = i * 0.698, lf = add(new THREE.SphereGeometry(0.5 * s, 10, 6), mat(i % 2 ? 0x3f9a4a : 0x57b058, 0.7), tx + Math.cos(a) * 0.5 * s, ty - 0.12 * s, z + Math.sin(a) * 0.5 * s, beachG); lf.scale.set(1.1, 0.07, 0.24); lf.rotation.set(0, -a, 0); lf.rotateZ(-0.35); } }
for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -2.6 + i * 0.7; add(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 8), mat(0xb08a5a, 0.8), s * 1.35, 0.6, z, beachG); const f = add(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.3, 0.3) }), s * 1.35, 1.26, z, beachG, false); f.scale.y = 1.7; }

// ---------- 4. the bedroom: hair, make-up and yet another outfit ----------
const bedG = indoor('bed', { wall: (c, w, h) => { c.fillStyle = '#f3cfc6'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#f8dcd4' : '#eec0b6'; c.fillRect(i * 64, 0, 64, h); } for (let i = 0; i < 60; i++) { const x = (i % 8) * 128 + 32 + (Math.floor(i / 8) % 2) * 64, y = Math.floor(i / 8) * 96 + 40; c.fillStyle = 'rgba(216,80,122,0.35)'; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + 9 * Math.cos(k * 1.257), y + 9 * Math.sin(k * 1.257), 7, 0, 7); c.fill(); } } c.fillStyle = '#fff8f2'; c.fillRect(0, h - 60, w, 60); }, floor: planks([206, 164, 120], '#8a6240'), kI: 0.85, hemi: [0xfff0ec, 0xc09080, 0.68], sun: [0xffe0d0, 0.5, [3, 4, 5]], key: 0xffeadc });
{ const g = bedG, m = mat(0xfff8f2, 0.5); add(rbox(1.5, 0.06, 0.5, 0.02), m, -1.0, 0.7, -3.05, g); for (const s of [-1, 1]) add(rbox(0.4, 0.66, 0.46, 0.02), m, -1.0 + s * 0.52, 0.35, -3.05, g); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.018, 10, 8), mat(0xd8a84a, 0.3, 0.6), -1.0 + s * 0.52, 0.16 + i * 0.2, -2.81, g);
  add(rbox(1.3, 1.25, 0.06, 0.03), m, -1.0, 1.45, -3.33, g);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.042, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.5) }), -1.0 + s * 0.58, 1.0 + i * 0.225, -3.27, g, false);
  for (const [x, h, c] of [[-1.5, 0.16, 0xe85a7a], [-1.4, 0.1, 0xffd21f], [-1.31, 0.2, 0x6fc0d8], [-0.62, 0.13, 0xa878d8], [-0.52, 0.2, 0xff9a5a], [-0.42, 0.1, 0x6ac08a]]) { add(new THREE.CylinderGeometry(0.032, 0.036, h, 14), mat(c, 0.25), x, 0.73 + h / 2, -3.0 + 0.1 * hash(x * 9), g); add(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 12), mat(0xf4ead6, 0.3), x, 0.75 + h, -3.0 + 0.1 * hash(x * 9), g); }
  // the rail: every outfit of the weekend
  for (const x of [0.75, 2.55]) add(new THREE.CylinderGeometry(0.022, 0.022, 1.75, 10), mat(0xd8a84a, 0.3, 0.6), x, 0.87, -3.0, g); const rail = add(new THREE.CylinderGeometry(0.02, 0.02, 1.84, 10), mat(0xd8a84a, 0.3, 0.6), 1.65, 1.74, -3.0, g); rail.rotation.z = Math.PI / 2;
  [0x8a1f3a, 0x2f9fb0, 0xe0a52e, 0x6fae8c, 0x20222c, 0xe8743a, 0xf6a5bd, 0x7a3fa8, 0x3f8fb0].forEach((c, i) => { const s = new THREE.Shape(), L = 0.75 + 0.35 * hash(i * 3); s.moveTo(-0.09, 0); s.lineTo(0.09, 0); s.lineTo(0.08, -0.32); s.lineTo(0.2, -L); s.lineTo(-0.2, -L); s.lineTo(-0.08, -0.32); const d = add(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), mat(c, 0.8), 0.88 + i * 0.195, 1.64, -3.02, g); d.rotation.y = 0.9; });
  add(new THREE.CircleGeometry(1.3, 48), mat(0xfff2ea, 0.98), 0.1, 0.008, -1.7, g).rotation.x = -Math.PI / 2;
  const pile = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.09 * Math.sqrt(i); pile.push([1.75 + Math.cos(a) * r * 1.2, 0.05 + 0.3 * Math.exp(-r * r * 9) + 0.03 * hash(i), -1.95 + Math.sin(a) * r * 0.7, 0.11, [0x8a1f3a, 0x2f9fb0, 0xe0a52e, 0xf6a5bd, 0x7a3fa8, 0xe8743a][i % 6], 1.5, 0.55, 1.1]); } balls(g, pile, 2, 0.9); }
const mirrorCv = canvasTex(768, 736, (c, w, h) => { const q = c.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#dff0f6'); q.addColorStop(0.5, '#b8d4e0'); q.addColorStop(1, '#e6f2f6'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.moveTo(60, h); c.lineTo(300, 0); c.lineTo(400, 0); c.lineTo(160, h); c.fill(); });
add(new THREE.PlaneGeometry(1.0, 1.0), mat(0xffffff, 0.2, 0.1, { map: mirrorCv, emissive: 0xffffff, emissiveMap: mirrorCv, emissiveIntensity: 0.25 }), -1.0, 1.45, -3.295, bedG, false);
const lip = [0, 1, 2, 3].map((i) => add(new THREE.PlaneGeometry(0.075, 0.36), mat(0xffffff, 0.4, 0, { transparent: true, map: canvasTex(96, 460, (c) => { c.lineCap = 'round'; c.lineWidth = 40; c.strokeStyle = '#d81f50'; c.beginPath(); c.moveTo(50 + 8 * hash(i), 40); c.quadraticCurveTo(44 - 9 * hash(i * 3), 230, 52, 420); c.stroke(); }) }), -1.27 + i * 0.15, 1.42, -3.285, bedG, false));
const lipTxt = sign(bedG, 0.8, 0.16, 768, (c, w, h) => { c.lineJoin = 'round'; txt(c, 'TIMES GLAM', w / 2, h / 2, 104, '#d81f50'); }, -1.0, 1.1, -3.28);
// the dress-code plate that flips
const codes = ['BLACK TIE', 'BEACH FORMAL', 'COCKTAIL', 'GARDEN CHIC'].map((s, i) => { const m = sign(bedG, 1.25, 0.4, 1024, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 44, ['#20222c', '#2f9fb0', '#e0a52e', '#6fae8c'][i]); c.strokeStyle = '#fff6e4'; c.lineWidth = 12; c.beginPath(); c.roundRect(26, 26, w - 52, h - 52, 34); c.stroke(); txt(c, 'DRESS CODE', w / 2, 90, 58, '#fff6e4', 800); txt(c, s, w / 2, 208, i === 1 ? 106 : 118, '#ffffff'); }, 0, 1.86, -1.75); return m; });

// ---------- 5. the den: the theory ----------
const denG = indoor('den', { wall: panel('#3a4650', '#2a323a', '#46535e'), floor: planks([92, 62, 44], '#2a1810'), hemi: [0x90a8c8, 0x3a2a20, 0.38], sun: [0x88a8e0, 0.25, [-3, 4, 4]], key: 0xffd09a, kI: 1.25, ceil: 0x2a323a, env: 0.1 });
const BD = V(0, 1.5, -3.3);
const bdCv = Object.assign(document.createElement('canvas'), { width: 1400, height: 1000 }), bd = bdCv.getContext('2d'), bdTex = new THREE.CanvasTexture(bdCv); bdTex.colorSpace = THREE.SRGBColorSpace; bdTex.anisotropy = 8;
const mug = (id, p) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); return cv; };
const phBride = mug('brideB', { expr: 'fake' }), phWife = mug('wife', { expr: 'neutral' });
function drawBoard(st) { const c = bd; c.fillStyle = '#c08a50'; c.fillRect(0, 0, 1400, 1000); grain(c, 1400, 1000, 7000, '70,35,10', 0.3, 5);
  const note = (x, y, w, h, r, col, fn) => { c.save(); c.translate(x, y); c.rotate(r); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(-w / 2 + 8, -h / 2 + 10, w, h); c.fillStyle = col; c.fillRect(-w / 2, -h / 2, w, h); fn(); c.restore(); };
  note(700, 500, 440, 560, 0.02, '#fffaf0', () => { c.fillStyle = '#f2b8cc'; c.fillRect(-195, -255, 390, 420); c.drawImage(phBride, 40, 0, 432, 465, -195, -255, 390, 420); txt(c, 'THE BRIDE', 0, 222, 62, '#2a1c18'); });
  note(225, 250, 300, 230, -0.08, '#fff2a0', () => { txt(c, '"You look…', 0, -40, 46, '#3a2a1a', 800); txt(c, 'COMFY!"', 0, 26, 62, '#c8202a'); }); note(1180, 240, 320, 230, 0.07, '#bfe4f4', () => { txt(c, 'DAY 1: smirk', 0, -52, 38, '#1a2a3a', 800); txt(c, 'DAY 2: side-eye', 0, 0, 36, '#1a2a3a', 800); txt(c, 'DAY 3: COMFY', 0, 54, 40, '#c8202a'); });
  note(215, 740, 280, 330, 0.06, '#fffaf0', () => { c.fillStyle = '#cfe8d4'; c.fillRect(-120, -145, 240, 230); c.drawImage(phWife, 40, 0, 432, 420, -120, -145, 240, 230); txt(c, 'innocent', 0, 126, 46, '#2a5a3a'); }); note(1190, 740, 320, 280, -0.05, '#ffd0dc', () => { txt(c, 'STRESSED?', 0, -60, 50, '#5a1a2a'); c.strokeStyle = '#c8202a'; c.lineWidth = 12; c.beginPath(); c.moveTo(-140, -52); c.lineTo(140, -70); c.stroke(); txt(c, 'RUDE.', 0, 40, 86, '#c8202a'); });
  c.strokeStyle = '#d81f2a'; c.lineWidth = 9; c.beginPath(); for (const [a, b, x, y] of [[225, 160, 560, 260], [1180, 150, 840, 260], [215, 600, 560, 700], [1190, 625, 850, 690], [225, 160, 215, 600]]) { c.moveTo(a, b); c.lineTo(x, y); } c.stroke(); for (const [x, y] of [[225, 160], [1180, 150], [215, 600], [1190, 625], [560, 260], [840, 260], [560, 700], [850, 690]]) { c.beginPath(); c.arc(x, y, 17, 0, 7); c.fillStyle = '#e8303a'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#5a0a10'; c.stroke(); }
  if (st) { c.save(); c.translate(700, 480); c.rotate(-0.2); c.strokeStyle = c.fillStyle = 'rgba(214,16,28,0.96)'; c.lineWidth = 20; rr(c, -330, -90, 660, 180, 24, 'rgba(255,240,230,0.88)'); c.stroke(); txt(c, 'A**HOLE', 0, 8, 138, '#d6101c'); c.restore(); } bdTex.needsUpdate = true; }
let bdSt = -1; const setBoard = (k) => { if (k !== bdSt) { bdSt = k; drawBoard(k); } }; setBoard(0);
add(rbox(2.2, 1.6, 0.05, 0.02), mat(0x5a3a22, 0.6), BD.x, BD.y, BD.z - 0.02, denG); add(new THREE.PlaneGeometry(2.1, 1.5), mat(0xffffff, 0.9, 0, { map: bdTex }), BD.x, BD.y, BD.z + 0.01, denG).castShadow = false;
{ const g = denG; add(rbox(1.6, 0.05, 0.6, 0.015), mat(0x6b4429, 0.5), 2.3, 0.72, -2.7, g); for (const s of [-1, 1]) add(rbox(0.06, 0.7, 0.5, 0.01), mat(0x5a3a22, 0.5), 2.3 + s * 0.7, 0.35, -2.7, g); add(new THREE.ConeGeometry(0.17, 0.16, 28, 1, true), mat(0x2f7a5a, 0.4, 0.2, { side: THREE.DoubleSide, emissive: 0x1f5a3a, emissiveIntensity: 0.5 }), 1.95, 1.2, -2.75, g); add(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), mat(0xd8a84a, 0.3, 0.6), 1.95, 0.95, -2.75, g); add(new THREE.CylinderGeometry(0.09, 0.1, 0.02, 20), mat(0xd8a84a, 0.3, 0.6), 1.95, 0.755, -2.75, g);
  for (let i = 0; i < 7; i++) add(rbox(0.05 + 0.03 * hash(i), 0.24 + 0.06 * hash(i * 3), 0.18, 0.005), mat([0x8a2f2f, 0x2f5a7a, 0xd8a84a, 0x3f7a5a, 0x6a4a8a][i % 5], 0.7), 2.45 + i * 0.075, 0.87, -2.8, g); add(rbox(1.0, 1.9, 0.35, 0.02), mat(0x4a3020, 0.6), -2.6, 0.95, -3.2, g); for (let r = 0; r < 4; r++) for (let i = 0; i < 10; i++) add(rbox(0.06 + 0.02 * hash(i + r), 0.26 + 0.08 * hash(i * 3 + r), 0.2, 0.005), mat([0x8a3a2f, 0x2f4a6a, 0xb8904a, 0x3f6a4a, 0x5a3a6a][(i * 3 + r) % 5], 0.7), -3.0 + i * 0.088, 0.28 + r * 0.44, -3.0, g); }
// the notebook of compliments (macro, on the den's desk)
const NB = V(2.3, 0.75, -2.55);
const nbCv = Object.assign(document.createElement('canvas'), { width: 900, height: 1100 }), nb = nbCv.getContext('2d'), nbTex = new THREE.CanvasTexture(nbCv); nbTex.colorSpace = THREE.SRGBColorSpace; nbTex.anisotropy = 8; let nbK = -1;
function drawNote(k) { const q = Math.round(k * 60); if (q === nbK) return; nbK = q; const c = nb; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 900, 1100); c.strokeStyle = '#b8d0e4'; c.lineWidth = 3; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(0, 290 + i * 96); c.lineTo(900, 290 + i * 96); c.stroke(); } c.strokeStyle = '#f0a0a8'; c.beginPath(); c.moveTo(110, 0); c.lineTo(110, 1100); c.stroke(); txt(c, 'COMPLIMENTS', 500, 108, 88, '#c8204a'); txt(c, '(wonderful ones)', 500, 194, 46, '#7a6a5a', 800);
  ['1. Natural look', '2. SO comfy', '3. Your timing!'].forEach((s, i) => { const n = Math.round(clamp(k * 3 - i) * s.length); txt(c, s.slice(0, n), 140, 338 + i * 192 - 96 * 0, 68, '#22304a', 800, 'left'); }); nbTex.needsUpdate = true; }
{ const p = add(rbox(0.3, 0.016, 0.365, 0.005), mat(0xb8323a, 0.6), NB.x, NB.y + 0.004, NB.z, denG); const f = add(new THREE.PlaneGeometry(0.285, 0.348), mat(0xffffff, 0.85, 0, { map: nbTex }), 0, 0.0085, 0, p, false); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; }
const pen = new THREE.Group(); denG.add(pen); { const a = add(new THREE.CylinderGeometry(0.007, 0.007, 0.17, 10), mat(0xf2b41e, 0.4), 0, 0.1, 0, pen); add(new THREE.ConeGeometry(0.007, 0.02, 10), mat(0xf4dcb0, 0.6), 0, 0.005, 0, pen).rotation.x = Math.PI; add(new THREE.SphereGeometry(0.04, 20, 14), mat(0xf8f5ef, 0.8), 0.025, 0.085, 0.02, pen); add(new THREE.CapsuleGeometry(0.0085, 0.36, 6, 10), mat(0x141110, 0.9), 0.14, 0.11, 0.17, pen).rotation.set(1.1, 0, -0.75); void a; pen.rotation.set(0.35, 0, -0.35); }

// ---------- 6. the cafe ----------
const cafeG = indoor('cafe', { wall: (c, w, h) => { c.fillStyle = '#d8a878'; c.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let k = 0; k < 9; k++) { const q = 0.84 + 0.24 * hash(r * 9 + k); c.fillStyle = `rgb(${206 * q | 0},${120 * q | 0},${84 * q | 0})`; c.fillRect(k * 128 - (r % 2) * 64 + 4, r * 48 + 4, 120, 40); } }, floor: (c, w, h) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#f4ead8' : '#5a8a80'; c.fillRect(i * 128, k * 128, 126, 126); } }, hemi: [0xfff0dc, 0xb08060, 0.8], sun: [0xffe0b0, 0.6, [3, 4, 5]] });
{ const g = cafeG; const wm = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.35), new THREE.MeshBasicMaterial({ fog: false, map: canvasTex(768, 546, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#a8dcf4'); s.addColorStop(1, '#fdf0d8'); c.fillStyle = s; c.fillRect(0, 0, w, h); [['#e8a08a', 0], ['#f0d090', 190], ['#90b8c8', 380], ['#d89aa8', 570]].forEach(([col, x], i) => { c.fillStyle = col; c.fillRect(x, 130 + 40 * (i % 2), 196, h); c.fillStyle = '#5a6a7a'; for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) c.fillRect(x + 22 + k * 58, 180 + r * 96, 36, 56); }); c.fillStyle = '#6fab60'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(i * 96 + 20, h - 20, 58, 0, 7); c.fill(); } }) })); wm.position.set(-1.7, 1.62, -3.38); g.add(wm); for (const [w, h, x, y] of [[2.0, 0.08, -1.7, 2.3], [2.0, 0.12, -1.7, 0.92], [0.08, 1.45, -2.68, 1.6], [0.08, 1.45, -0.72, 1.6], [0.05, 1.35, -1.7, 1.62]]) add(rbox(w, h, 0.09, 0.015), mat(0x2f5a50, 0.5), x, y, -3.33, g);
  sign(g, 1.35, 0.95, 1024, (c, w, h) => { c.fillStyle = '#6b4429'; c.fillRect(0, 0, w, h); c.fillStyle = '#26302c'; c.fillRect(26, 26, w - 52, h - 52); txt(c, 'CAFÉ', w / 2, 120, 130, '#fff6e4'); ['LATTE ........ 4', 'MATCHA ..... 5', 'COMFY TEA .. 3'].forEach((s, i) => txt(c, s, 90, 280 + i * 130, 84, ['#ffd98a', '#a8e0b0', '#ffa8c0'][i], 800, 'left')); }, 1.35, 1.95, -3.36);
  add(rbox(2.6, 1.0, 0.6, 0.03), mat(0x2f5a50, 0.55), 1.9, 0.5, -3.0, g); add(rbox(2.7, 0.06, 0.7, 0.02), mat(0xe8d6b8, 0.35), 1.9, 1.02, -3.0, g); add(rbox(0.5, 0.42, 0.36, 0.05), mat(0xc8ccd4, 0.25, 0.6), 2.5, 1.26, -3.05, g); for (let i = 0; i < 4; i++) { add(new THREE.CylinderGeometry(0.05, 0.04, 0.08, 16), plateM, 1.75 + i * 0.12, 1.09, -2.85, g); }
  for (const [x, z] of [[-1.9, -2.5], [2.3, -1.6]]) { add(new THREE.CylinderGeometry(0.4, 0.4, 0.035, 40), mat(0x9a6a3e, 0.45), x, 0.74, z, g); add(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 10), mat(0x2a2a2e, 0.4), x, 0.37, z, g); add(new THREE.CylinderGeometry(0.2, 0.22, 0.02, 24), mat(0x2a2a2e, 0.4), x, 0.012, z, g); posy(g, x, 0.86, z, 0.9, x); add(new THREE.CylinderGeometry(0.035, 0.03, 0.11, 14), plateM, x, 0.81, z, g); add(new THREE.CylinderGeometry(0.045, 0.035, 0.07, 16), mat(0xe85a7a, 0.3), x + 0.2, 0.79, z + 0.1, g); chair(g, x - 0.55, z - 0.1, 1.2, 0x7a4a2a); }
  for (const x of [-1.6, 0, 1.6]) { add(new THREE.CylinderGeometry(0.006, 0.006, 0.7, 6), mat(0x222222, 0.6), x, 2.55, -2.2, g, false); add(new THREE.ConeGeometry(0.2, 0.18, 28, 1, true), mat(0xe8b04a, 0.4, 0.1, { side: THREE.DoubleSide, emissive: 0xa86a1a, emissiveIntensity: 0.5 }), x, 2.2, -2.2, g, false); add(new THREE.SphereGeometry(0.05, 12, 10), bulbM, x, 2.13, -2.2, g, false); } }

// ---------- 7. the backyard barbecue ----------
const bbqG = outdoor('bbq', { sky: ['#4fa8e4', '#a0daf4', '#fdf4e0'], cloud: 'rgba(255,255,255,0.8)', woods: ['#4f8f45', '#5f9f50', '#3f7d3a'], ground: ['#6fa844', '#84bf54', '#5a9238', '#96cc64'], bg: 0xa0daf4, hemi: [0xeaf4ff, 0x90a860, 0.62], sun: [0xffe6b8, 0.45, [-3, 5, 4]], kI: 0.72 });
{ const g = bbqG, f = []; for (let i = 0; i < 46; i++) { f.push(new THREE.BoxGeometry(0.18, 1.35, 0.03).translate(-4.6 + i * 0.205, 0.7, -3.9)); f.push(new THREE.ConeGeometry(0.125, 0.14, 4).rotateY(0.785).scale(1, 1, 0.15).translate(-4.6 + i * 0.205, 1.44, -3.9)); } add(mergeGeometries(f.map((q) => q.toNonIndexed())), mat(0xf4ead6, 0.8), 0, 0, 0, g); for (const y of [0.35, 1.05]) add(new THREE.BoxGeometry(9.4, 0.08, 0.03), mat(0xe4d6ba, 0.8), 0, y, -3.93, g); tree(g, -3.4, -5.2, 1.5); tree(g, 3.0, -5.4, 1.6); tree(g, 0.2, -6.2, 1.3);
  // the grill
  const gx = -1.75, gz = -2.3; add(new THREE.SphereGeometry(0.34, 32, 16, 0, 6.3, Math.PI / 2, Math.PI / 2), mat(0xc8202a, 0.3, 0.2, { side: THREE.DoubleSide }), gx, 0.82, gz, g); add(new THREE.CylinderGeometry(0.33, 0.33, 0.02, 32), mat(0x2a2a2e, 0.5), gx, 0.82, gz, g); for (const a of [0.5, 2.6, 4.7]) { const l = add(new THREE.CylinderGeometry(0.015, 0.015, 0.75, 8), mat(0x3a3a40, 0.4), gx + Math.cos(a) * 0.22, 0.33, gz + Math.sin(a) * 0.2, g); void l; } for (let i = 0; i < 6; i++) add(new THREE.CapsuleGeometry(0.022, 0.12, 6, 12), mat(0x9a3f22, 0.4), gx - 0.18 + (i % 3) * 0.17, 0.85, gz - 0.09 + Math.floor(i / 3) * 0.16, g).rotation.z = Math.PI / 2;
  // picnic table
  const t = mat(0xb07a48, 0.7); for (let i = 0; i < 4; i++) add(rbox(1.7, 0.045, 0.17, 0.01), t, 1.9, 0.72, -3.1 + i * 0.18, g); add(rbox(1.7, 0.045, 0.24, 0.01), t, 1.9, 0.43, -2.3, g); for (const s of [-1, 1]) add(rbox(0.07, 0.72, 0.7, 0.01), t, 1.9 + s * 0.65, 0.36, -2.83, g); for (const x of [1.4, 1.95, 2.4]) { plate(g, x, 0.745, -2.75, 0.12); add(new THREE.SphereGeometry(0.06, 16, 10), mat(0xd8963c, 0.5), x, 0.79, -2.75, g); } add(new THREE.CylinderGeometry(0.03, 0.03, 0.17, 14), mat(0xd8202a, 0.3), 1.65, 0.83, -2.9, g); add(new THREE.CylinderGeometry(0.03, 0.03, 0.17, 14), mat(0xffc02e, 0.3), 1.74, 0.83, -2.9, g);
  bulbs(g, [[-4.4, 2.4, -3.8], [-1.5, 2.5, -3.8], [1.5, 2.5, -3.8], [4.4, 2.4, -3.8]], 0.3, 10); }

// ---------- 8. the restaurant: arriving whenever you want ----------
const restG = indoor('rest', { wall: panel('#5a2436', '#3a1622', '#c89a4a'), floor: planks([120, 72, 48], '#3a1c10'), hemi: [0xffe0c8, 0x6a3030, 0.62], sun: [0xffd0a0, 0.4, [3, 4, 5]], key: 0xffdcb0, kI: 1.15, ceil: 0x4a1c2a });
const CLK = V(1.15, 2.12, -3.34);
{ const g = restG; add(rbox(1.15, 2.25, 0.08, 0.02), mat(0xc89a4a, 0.4, 0.3), 2.15, 1.12, -3.38, g); add(rbox(0.98, 2.1, 0.06, 0.02), mat(0x2a3a34, 0.5), 2.15, 1.05, -3.34, g); const n = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.1), new THREE.MeshBasicMaterial({ map: canvasTex(256, 420, (c, w, h) => { c.fillStyle = '#16203c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = '#fff'; c.fillRect(hash(i) * w, hash(i * 3) * h * 0.5, 2, 2); } c.fillStyle = '#2a3050'; c.fillRect(0, 260, 110, 200); c.fillRect(140, 220, 116, 220); c.fillStyle = '#ffd98a'; for (let i = 0; i < 14; i++) c.fillRect(12 + hash(i) * 220, 270 + hash(i * 7) * 130, 14, 18); }) })); n.position.set(2.15, 1.42, -3.305); g.add(n); add(new THREE.SphereGeometry(0.035, 14, 10), mat(0xe8c26a, 0.2, 0.7), 1.78, 1.0, -3.28, g);
  add(new THREE.CircleGeometry(0.27, 48), mat(0xffffff, 0.5, 0, { emissive: 0xffffff, emissiveIntensity: 0.12, map: canvasTex(512, 512, (c) => { c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(256, 256, 254, 0, 7); c.fill(); for (let i = 1; i <= 12; i++) { const a = i / 12 * 6.283; txt(c, String(i), 256 + Math.sin(a) * 194, 256 - Math.cos(a) * 194, 62, '#2a1c12'); } }) }), CLK.x, CLK.y, CLK.z, g, false); add(new THREE.TorusGeometry(0.275, 0.028, 14, 56), mat(0xd8a84a, 0.3, 0.6), CLK.x, CLK.y, CLK.z, g);
  // a long table, the candle burnt right down
  add(rbox(2.5, 0.04, 0.75, 0.015), clothM, -1.0, 0.75, -2.0, g); add(new THREE.PlaneGeometry(2.5, 0.72), mat(0xffffff, 0.9, 0, { map: canvasTex(1024, 295, (c, w, h) => { c.fillStyle = '#23504a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const q = c.createLinearGradient(i * 40, 0, i * 40 + 40, 0); q.addColorStop(0, 'rgba(0,0,0,0.28)'); q.addColorStop(0.5, 'rgba(255,255,255,0.1)'); q.addColorStop(1, 'rgba(0,0,0,0.28)'); c.fillStyle = q; c.fillRect(i * 40, 0, 40, h); } c.fillStyle = '#d8a84a'; c.fillRect(0, 24, w, 10); c.fillRect(0, h - 40, w, 12); }) }), -1.0, 0.37, -1.626, g); for (const x of [-1.9, -1.35, -0.75, -0.15]) { plate(g, x, 0.77, -1.85, 0.13); flute(g, x + 0.19, 0.77, -1.95, 0xb0203a); } for (const x of [-1.6, -0.45]) { add(new THREE.CylinderGeometry(0.018, 0.02, 0.1, 12), mat(0xfff6e4, 0.6), x, 0.82, -2.1, g); const f = add(new THREE.SphereGeometry(0.014, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.7) }), x, 0.892, -2.1, g, false); f.scale.y = 2; } posy(g, -0.7, 0.86, -2.1, 0.75, 3, [0xc8203c, 0xe85a6a, 0xfff4ee]); add(new THREE.CylinderGeometry(0.045, 0.035, 0.12, 14), glassM, -0.7, 0.82, -2.1, g, false);
  for (const x of [-1.8, -0.2]) { const p = add(rbox(0.8, 1.0, 0.05, 0.02), mat(0xc89a4a, 0.35, 0.4), x, 1.95, -3.36, g); const q = add(new THREE.PlaneGeometry(0.68, 0.88), mat(0xffffff, 0.7, 0, { map: canvasTex(340, 440, (c, w, h) => { const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, x < -1 ? '#e8a04a' : '#4a7a9a'); s.addColorStop(1, x < -1 ? '#8a3a2a' : '#1f3a4a'); c.fillStyle = s; c.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { c.fillStyle = `rgba(255,240,200,${0.12 + 0.1 * hash(i)})`; c.beginPath(); c.ellipse(hash(i * 3) * w, 120 + hash(i * 5) * 260, 90, 26, 0.3, 0, 7); c.fill(); } }) }), 0, 0, 0.03, p, false); void q; }
  for (const x of [-1.6, 0.4]) { add(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), mat(0xc89a4a, 0.4), x, 2.6, -2.0, g, false); add(new THREE.SphereGeometry(0.11, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.2, 0.7) }), x, 2.26, -2.0, g, false); } }
const chand = (w, l, col) => { const g = new THREE.Group(); g.position.set(CLK.x, CLK.y, CLK.z + 0.012); restG.add(g); add(new THREE.BoxGeometry(w, l, 0.006), mat(col, 0.5), 0, l / 2 - 0.02, 0, g); return g; }; const hHour = chand(0.022, 0.14, 0x2a1c12), hMin = chand(0.015, 0.21, 0xc8202a);

// ---------- 9. the park, forty years later ----------
const parkG = outdoor('park', { sky: ['#e88a5a', '#f8b878', '#fde8b8'], cloud: 'rgba(255,236,210,0.6)', disc: [560, 640, 46, 'rgba(255,240,190,0.9)'], hills: ['#c89a6a', '#b0804a'], woods: ['#c8602a', '#e0902e', '#b0482a'], ground: ['#a8a04a', '#bcb45a', '#8f8a3c', '#d08a3a'], bg: 0xf8b878, hemi: [0xffe8c8, 0xa08048, 0.9], sun: [0xffc880, 0.6, [-4, 3, 3]], key: 0xffdcae, kI: 0.85 });
tree(parkG, -2.7, -3.9, 1.5, [0xd8702a, 0xe8a03a, 0xc04f28]); tree(parkG, 2.9, -4.4, 1.6, [0xe8a03a, 0xd8702a, 0xd8b84a]); tree(parkG, 0.6, -6.5, 1.5, [0xc04f28, 0xe0902e, 0xd8702a]);
{ const g = parkG, w = mat(0x8a5a34, 0.65); for (let i = 0; i < 3; i++) add(rbox(2.3, 0.04, 0.11, 0.01), w, 0, 0.44, -2.62 + i * 0.13, g); for (let i = 0; i < 3; i++) add(rbox(2.3, 0.1, 0.03, 0.01), w, 0, 0.6 + i * 0.14, -2.7, g); for (const s of [-1, 1]) { add(rbox(0.05, 0.9, 0.05, 0.01), mat(0x2a2e30, 0.4), s * 1.0, 0.45, -2.72, g); add(rbox(0.05, 0.44, 0.05, 0.01), mat(0x2a2e30, 0.4), s * 1.0, 0.22, -2.32, g); } add(new THREE.CylinderGeometry(0.03, 0.045, 2.5, 12), mat(0x2a3432, 0.4), 1.75, 1.25, -2.9, g); add(new THREE.SphereGeometry(0.14, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.5, 0.9) }), 1.75, 2.6, -2.9, g, false); balls(g, Array.from({ length: 150 }, (_, i) => [(hash(i) - 0.5) * 7, 0.012, -4 + 5.5 * hash(i * 3), 0.035, [0xd8702a, 0xe8a03a, 0xb03f22][i % 3], 1, 0.2, 0.7]), 0); }
// ---------- 10. the graveyard: whichever comes first ----------
const graveG = outdoor('grave', { sky: ['#2a2f5a', '#6a5a9a', '#f0a088'], cloud: 'rgba(90,80,140,0.45)', stars: true, disc: [560, 540, 52, 'rgba(255,246,220,0.95)'], hills: ['#4a4a7a', '#3a4468'], woods: ['#2f3f52', '#38485a', '#28384a'], ground: ['#5a8a5a', '#6a9a66', '#4a764c'], bg: 0x6a5a9a, hemi: [0xc8c0f0, 0x4a6050, 0.85], sun: [0xb0a8f0, 0.7, [3, 5, 3]], key: 0xffdcc0 });
const GR = { l: -0.44, r: 0.44, z: -2.5 };
function stone(x, z, s, col, lines, big) { const sh = new THREE.Shape(); sh.moveTo(-0.36, 0); sh.lineTo(-0.36, 0.62); sh.absarc(0, 0.62, 0.36, Math.PI, 0, true); sh.lineTo(0.36, 0); const m = add(new THREE.ExtrudeGeometry(sh, { depth: 0.13, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 24 }), mat(col, 0.85), x, 0, z, graveG); m.scale.setScalar(s); add(rbox(0.92, 0.09, 0.32, 0.02), mat(col, 0.9), 0, 0.03, 0.06, m); if (lines) sign(m, 0.7, 0.9, 700, (c, w) => { lines.forEach(([t, y, sz, cl]) => txt(c, t, w / 2, y, sz, cl || '#2a2832')); }, 0, 0.5, 0.155); return m; }
stone(GR.l, GR.z, 1, 0xb8b4c4, [['R.I.P.', 230, 120], ['A HUSBAND', 370, 78], ['"No intention', 510, 70, '#5a3a6a'], ['of stopping."', 600, 70, '#5a3a6a']]); stone(GR.r, GR.z, 1, 0xd8c8cc, [['R.I.P.', 230, 120], ['A BRIDE', 370, 90], ['She looks', 500, 74, '#a8285a'], ['so COMFY.', 600, 92, '#a8285a']]);
for (const [x, z, s] of [[-2.2, -3.6, 0.8], [2.3, -3.9, 0.85], [-3.4, -4.8, 0.9], [1.2, -5.0, 0.7], [3.7, -5.4, 0.8], [-1.1, -5.2, 0.7]]) stone(x, z, s, 0x8a8a9e); tree(graveG, -3.2, -6.3, 1.5, [0x3a5a50, 0x466a58, 0x2f4a48]); tree(graveG, 3.4, -6.8, 1.6, [0x3a5a50, 0x466a58, 0x2f4a48]);
for (const x of [GR.l, GR.r]) { posy(graveG, x + 0.2, 0.1, GR.z + 0.42, 1.3, x, x > 0 ? PINKS : [0xffd21f, 0xfff4ee, 0x8ac0f0]); add(rbox(0.8, 0.07, 1.0, 0.03), mat(0x6a5444, 0.98), x, 0.0, GR.z + 0.75, graveG); }
for (let i = 0; i < 12; i++) add(rbox(0.05, 0.9, 0.05, 0.01), mat(0x22262e, 0.4), -5.5 + i, 0.45, -6.0, graveG); for (const y of [0.3, 0.78]) add(rbox(11.4, 0.04, 0.03, 0.01), mat(0x22262e, 0.4), 0, y, -6.0, graveG);

// ---------- 11. the itinerary and the calendar (macro easel, in the church) ----------
const ezCv = Object.assign(document.createElement('canvas'), { width: 1000, height: 1300 }), ez = ezCv.getContext('2d'), ezTex = new THREE.CanvasTexture(ezCv); ezTex.colorSpace = THREE.SRGBColorSpace; ezTex.anisotropy = 8; let ezK = '';
const EZ = V(0, 1.22, -1.2), easel = new THREE.Group(); easel.position.copy(EZ); scene.add(easel); easel.visible = false;
add(rbox(0.86, 1.1, 0.03, 0.01), mat(0xd8a84a, 0.35, 0.4), 0, 0, -0.02, easel); add(new THREE.PlaneGeometry(0.8, 1.04), mat(0xffffff, 0.8, 0, { map: ezTex }), 0, 0, 0.001, easel).castShadow = false; for (const s of [-1, 1]) { const l = add(rbox(0.05, 1.9, 0.04, 0.01), mat(0x9a6a3e, 0.6), s * 0.3, -0.3, -0.07, easel); l.rotation.z = -s * 0.06; } posy(easel, -0.4, 0.5, 0.03, 1.5, 3); posy(easel, 0.4, -0.52, 0.03, 1.5, 4);
function drawEasel(a, b, d) { const k = [a, b, d].map((v) => Math.round(v * 30)).join(); if (k === ezK) return; ezK = k; const c = ez; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 1000, 1300); c.strokeStyle = '#e8b0c0'; c.lineWidth = 10; c.strokeRect(36, 36, 928, 1228); txt(c, 'THE WEDDING', 500, 150, 104, '#c8406a'); txt(c, '(all of it)', 500, 240, 50, '#8a6a5a', 800);
  [[a, 'DAY 1', 'ceremony + dinner', '#f6a5bd'], [b, 'DAY 2', 'ceremony, AGAIN', '#8fd0d8'], [d, 'DAY 3', 'the final brunch', '#ffd27a']].forEach(([q, h, s, col], i) => { if (q <= 0) return; const z = backOut(q); c.save(); c.translate(500, 385 + i * 238); c.scale(z, z); rr(c, -400, -104, 800, 214, 40, col); c.lineWidth = 9; c.strokeStyle = '#3a2a24'; c.stroke(); txt(c, h, 0, -34, 108, '#3a2024'); txt(c, s, 0, 58, 58, '#5a3a34', 800); c.restore(); }); ezTex.needsUpdate = true; }
function drawYears(n) { const k = 'y' + n; if (k === ezK) return; ezK = k; const c = ez; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 1000, 1300); c.fillStyle = '#c8303a'; c.fillRect(0, 0, 1000, 330); txt(c, 'YEAR', 500, 175, 190, '#fff'); txt(c, String(n), 500, 610, 500, '#2a2024'); txt(c, 'of compliments', 500, 905, 84, '#c8303a'); c.lineWidth = 9; c.strokeStyle = '#d8ccba'; c.strokeRect(20, 20, 960, 1260); ezTex.needsUpdate = true; }

// ---------- props that act ----------
// the translator phone
const phCv = Object.assign(document.createElement('canvas'), { width: 540, height: 1080 }), ph = phCv.getContext('2d'), phTex = new THREE.CanvasTexture(phCv); phTex.colorSpace = THREE.SRGBColorSpace; phTex.anisotropy = 8;
const phone = new THREE.Group(); scene.add(phone); phone.visible = false; add(rbox(0.158, 0.31, 0.014, 0.007), mat(0x1c1d24, 0.3, 0.5), 0, 0, 0, phone); add(new THREE.PlaneGeometry(0.146, 0.292), new THREE.MeshBasicMaterial({ map: phTex, color: new THREE.Color(0.86, 0.86, 0.88) }), 0, 0, 0.0075, phone, false);
{ const skin = mat(0xf8f5ef, 0.8), ink = mat(0x141110, 0.9); add(new THREE.SphereGeometry(0.052, 24, 18), skin, 0.045, -0.165, -0.035, phone); add(new THREE.CapsuleGeometry(0.0085, 0.4, 6, 12), ink, 0.13, -0.37, -0.05, phone).rotation.z = 0.36; add(new THREE.CapsuleGeometry(0.017, 0.055, 8, 14), skin, 0.074, -0.12, 0.012, phone).rotation.z = 0.5; for (let i = 0; i < 3; i++) add(new THREE.CapsuleGeometry(0.014, 0.03, 8, 12), skin, -0.082, -0.05 - i * 0.034, 0.002, phone).rotation.z = Math.PI / 2; }
let phKey = ''; const Q = 'you look… COMFY!';
function drawPhone(chars, res) { const k = [chars, Math.round(res * 40)].join(); if (k === phKey) return; phKey = k; const c = ph; c.fillStyle = '#f2f5fa'; c.fillRect(0, 0, 540, 1080); txt(c, '11:42', 78, 40, 26, '#20222a', 800); rr(c, 200, 22, 140, 34, 17, '#111'); rr(c, 0, 84, 540, 110, 0, '#4a6ae0'); txt(c, 'TRANSLATE', 270, 140, 56, '#fff');
  rr(c, 28, 222, 220, 78, 39, '#ffd0e0'); txt(c, 'BRIDE', 138, 262, 42, '#a8204a'); txt(c, '\u2192', 270, 260, 50, '#4a5264'); rr(c, 292, 222, 220, 78, 39, '#d0e4ff'); txt(c, 'ENGLISH', 402, 262, 40, '#2a4a9a');
  rr(c, 28, 328, 484, 220, 30, '#fff'); const s = Q.slice(0, chars); txt(c, '\u201C' + s.slice(0, 9), 60, 396, 58, '#22242c', 800, 'left'); txt(c, s.slice(10), 60, 480, 70, '#c8204a', 900, 'left');
  if (res > 0) { const z = backOut(res); c.save(); c.translate(270, 770); c.scale(z, z); rr(c, -242, -190, 484, 390, 34, '#ffe0dc'); c.lineWidth = 12; c.strokeStyle = '#d8202a'; c.stroke(); txt(c, 'MEANING:', 0, -118, 48, '#7a2a2a', 800); txt(c, '\u201Cyou look', 0, -36, 62, '#22242c'); txt(c, 'TERRIBLE\u201D', 0, 46, 70, '#d8101c'); txt(c, 'insult: 100%', 0, 138, 50, '#7a2a2a', 800); c.restore(); } else for (let i = 0; i < 3; i++) { c.fillStyle = '#b8c0d0'; c.beginPath(); c.arc(210 + i * 60, 740, 16, 0, 7); c.fill(); } phTex.needsUpdate = true; }
drawPhone(0, 0);
// the meter
const meter = new THREE.Group(); scene.add(meter); meter.visible = false;
add(new THREE.PlaneGeometry(1.0, 0.56), new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.05, map: canvasTex(1000, 560, (c) => { c.beginPath(); c.arc(500, 480, 400, Math.PI, 0); c.lineTo(960, 540); c.lineTo(40, 540); c.closePath(); rr(c, 14, 14, 972, 536, 60, '#fffaf0'); c.lineWidth = 16; c.strokeStyle = '#1a1614'; c.stroke(); [['#3ac05a', 0, 0.4], ['#ffd21f', 0.4, 0.6], ['#e8303a', 0.6, 1]].forEach(([k, a, b]) => { c.beginPath(); c.arc(500, 470, 290, Math.PI * (1 + a), Math.PI * (1 + b)); c.lineWidth = 120; c.strokeStyle = k; c.stroke(); }); txt(c, 'COMPLIMENT', 235, 515, 52, '#1f7a38'); txt(c, 'INSULT', 800, 515, 58, '#c01824'); txt(c, '?', 500, 92, 110, '#1a1614'); }) }), 0, 0, 0, meter, false);
const needle = new THREE.Group(); needle.position.set(0, -0.19, 0.012); meter.add(needle); { const s = new THREE.Shape(); s.moveTo(-0.02, 0); s.lineTo(0, 0.33); s.lineTo(0.02, 0); add(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0x141110 }), 0, 0, 0, needle, false); add(new THREE.CircleGeometry(0.036, 24), new THREE.MeshBasicMaterial({ color: 0x141110 }), 0, 0, 0.002, needle, false); }
// confetti / sparkles / hairspray / question marks
const CONF = [0xff7fb0, 0xffd21f, 0x5ad0c8, 0xffffff, 0xa878d8];
const confetti = Array.from({ length: 90 }, (_, i) => { const m = add(new THREE.PlaneGeometry(0.035, 0.05), mat(CONF[i % 5], 0.6, 0, { side: THREE.DoubleSide, emissive: CONF[i % 5], emissiveIntensity: 0.25 }), 0, 0, 0, scene, false); m.visible = false; return m; });
const starTex = canvasTex(128, 128, (c) => { c.translate(64, 64); c.fillStyle = '#fff6c0'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 13 : 60; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); });
const stars = Array.from({ length: 14 }, () => { const m = add(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshBasicMaterial({ map: starTex, alphaTest: 0.4, color: new THREE.Color(1.5, 1.3, 0.8) }), 0, 0, 0, scene, false); m.visible = false; return m; });
const steamTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
const puffs = Array.from({ length: 12 }, () => { const m = add(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: steamTex, transparent: true, depthWrite: false }), 0, 0, 0, scene, false); m.visible = false; return m; });
const qTex = canvasTex(128, 160, (c) => { c.font = '900 150px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 20; c.strokeStyle = '#141110'; c.strokeText('?', 64, 86); c.fillStyle = '#ffd21f'; c.fillText('?', 64, 86); });
const qMarks = Array.from({ length: 5 }, () => { const m = add(new THREE.PlaneGeometry(0.2, 0.25), new THREE.MeshBasicMaterial({ map: qTex, alphaTest: 0.4 }), 0, 0, 0, scene, false); m.visible = false; return m; });
// the disco ball for the night party
const disco = add(new THREE.IcosahedronGeometry(0.2, 3), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9, roughness: 0.15, flatShading: true, emissive: 0x8a7ac0, emissiveIntensity: 0.35 }), 0, 2.45, -2.6, scene, false); disco.visible = false;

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
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], w[1] > 27.95 && w[1] < 31.4 ? 'b' : 'n']);      // b = the bride's words (pink)
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const guests = (f) => [P('g1', -1.55, f(0), -2.5), P('g2', -1.0, f(1), -2.95), P('g3', 1.02, f(2), -2.95), P('g4', 1.6, f(3), -2.5)];
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const popIn = (t, a, step) => { const k = ((t - a) % step) / 0.2; return t < a ? 1 : 0.82 + 0.18 * backOut(clamp(k)); };
const DC = [12.42, 0.52];      // the dress code flips every 0.52 s

const SHOTS = [
  // ================= HOOK
  // "My wife's friend made one comment"
  S(0, 'garden', null, mv([0.02, 1.2, 0.62], [0.2, 1.17, 0.3], [0.17, 1.02, Z0], 40, [0.2, 1.1, Z0]), [P('brideB', 0.46, (tl, t) => ({ expr: 'fake', gaze: -1, gazeY: 0.2 + 0.8 * Math.sin(t * 3.2), arms: 'hips', scan: 1, talk: t > 0.7 })), P('wife', -0.24, { expr: 'neutral', gaze: 1, arms: 'down' }), P('groom', 1.3, { expr: 'grin', gaze: -1, arms: 'glass', prop: 'juice' }, -2.75), P('g2', -1.2, { expr: 'laugh', arms: 'glass', prop: 'juice', bob: true }, -2.8)]),
  // "about her outfit at her wedding,"  - down the dress and back up
  S(1.56, 'garden', 'push', mv([-0.36, 0.62, -0.5], [-0.24, 1.12, -0.42], [-0.24, 0.5, Z0], 42, [-0.24, 0.9, Z0], 0.006, [-0.24, 1.08, Z0]), [P('wife', -0.24, (tl, t) => ({ expr: t > 2.3 ? 'confused' : 'neutral', gaze: t > 2.3 ? 1 : 0.4, arms: 'down', gazeY: t < 2.3 ? 0.9 : 0 })), P('brideB', 0.52, { expr: 'fake', gaze: -1, gazeY: 1, arms: 'hips' })]),
  // "so I've been giving her backhanded"
  S(2.9, 'cafe', 'pull', mv([-0.12, 1.28, 0.75], [0.05, 1.2, 0.45], [0.02, 0.98, Z0], 42, [0, 1.1, Z0]), [P('hubC', -0.36, { expr: 'sly', gaze: 1, arms: 'hold', prop: 'gift', talk: true }), P('brideR', 0.38, { expr: 'fake', gaze: -1, arms: 'clap' })]),
  // "compliments for years."
  S(4.3, 'cafe', 'push', on(0.55, Z0, HA, 1.75, 1.35, 0.08, 34), [P('brideR', 0.55, (tl, t) => ({ expr: t > 4.8 ? 'twitch' : 'fake', gaze: -0.6, arms: 'hold', prop: null })), P('hubC', -0.3, { expr: 'sly', gaze: 1, arms: 'guns' })]),
  // ================= BUILD: the three-day wedding
  // "A couple of years ago, my wife's friend"
  S(5.6, 'church', 'pull', mv([-0.2, 1.35, 1.15], [0.12, 1.5, 1.75], [0, 1.22, -2.4], 50, [0, 1.1, -2.4]), [P('bride', 0.32, { expr: 'laugh', gaze: -1, arms: 'hold', prop: null, bouq: 1 }, -2.4, 0.07), P('groom', -0.36, { expr: 'grin', gaze: 1, arms: 'hold' }, -2.4, 0.07), P('priest', 0, { expr: 'neutral', arms: 'read' }, -2.85, 0.3)], { bells: 1 }),
  // "got married"
  S(7.02, 'church', 'push', mv([-0.14, 1.22, 0.05], [0.08, 1.2, -0.3], [0, 1.06, -2.4], 42, [0, 1.1, -2.4]), [P('bride', 0.32, { expr: 'laugh', arms: 'up', gaze: -1, bob: true }, -2.4, 0.07), P('groom', -0.36, { expr: 'laugh', arms: 'up', gaze: 1, bob: true }, -2.4, 0.07)], { conf: 7.1 }),
  // "and somehow turned it into a three-day event."
  S(7.8, 'church', 'push', mv([-0.16, 1.24, 0.95], [0.06, 1.22, 0.42], [0, 1.16, -1.2], 42, [0, 1.2, -1.2], 0.004), [], { easel: (t) => drawEasel(seg(t, 8.42, 8.68), seg(t, 8.84, 9.1), seg(t, 9.3, 9.56)) }),
  // "There were multiple meals,"  - along the buffet
  S(10.02, 'garden', 'pull', mv([-1.95, 1.5, -0.1], [1.5, 1.6, 0.1], [-1.75, 0.76, -1.7], 47, [0, 0.9, -1.6], 0.004, [1.65, 0.9, -1.7]), [], { buffet: true }),
  // "two"
  S(11.36, 'church', 'push', mv([-0.12, 1.24, 0.3], [0.05, 1.2, 0.0], [0, 1.08, -2.4], 46, [0, 1.1, -2.4]), [P('bride', 0.32, { expr: 'laugh', gaze: -1, arms: 'up' }, -2.4, 0.07), P('groom', -0.36, { expr: 'grin', gaze: 1, arms: 'hold' }, -2.4, 0.07)]),
  // "ceremonies,"  - the same thing again, on a beach
  S(11.8, 'beach', 'whip 1', mv([-0.12, 1.24, 0.35], [0.06, 1.2, 0.05], [0, 1.08, -2.4], 46, [0, 1.1, -2.4]), [P('brideL', 0.32, { expr: 'laugh', gaze: -1, arms: 'up', bob: true }, -2.4), P('groomL', -0.36, { expr: 'tired', gaze: 1, arms: 'hold' }, -2.4)], { conf: 11.85 }),
  // "and a different dress code for practically everything."  - four codes, four outfits
  S(12.42, 'bed', 'pull', mv([-0.22, 1.32, 1.15], [0.1, 1.24, 0.6], [0, 1.12, -1.8], 47, [0, 1.1, -1.7]), [['T', 'black tie'], ['H', 'beach'], ['K', 'cocktail'], ['', 'garden']].flatMap(([k], i) => { const show = (t) => flip(t, DC[0], DC[1], 4) === i; const last = (t) => t > 14.05; return [
      P('hub' + k, -0.36, (tl, t) => ({ hide: !show(t), pop: popIn(t, DC[0], DC[1] * (t > 14 ? 9 : 1)), expr: ['grin', 'grin', 'confused', 'tired'][i], arms: ['hips', 'shrug', 'down', 'down'][i], gaze: 1 }), -1.7),
      P('wife' + k, 0.36, (tl, t) => ({ hide: !show(t), pop: popIn(t, DC[0], DC[1] * (t > 14 ? 9 : 1)), expr: ['neutral', 'laugh', 'grin', 'tired'][i], arms: ['hold', 'up', 'hips', last(t) ? 'cheeks' : 'down'][i], gaze: -1 }), -1.7)]; }), { code: true }),
  // "By the third day,"
  S(14.5, 'garden', 'pull', mv([0.24, 1.6, 0.5], [0.02, 1.5, 1.05], [0, 1.36, -2.6], 52, [0, 1.2, -2.2]), [P('hub', -0.38, (tl, t) => ({ expr: 'tired', arms: 'down', gaze: 0.5 }), -2.2), P('wife', 0.32, { expr: 'yawn', arms: 'cover' }, -2.2), ...guests((i) => ({ expr: 'laugh', arms: ['up', 'glass', 'clap', 'glass'][i], prop: [null, 'juice', null, 'juice'][i], bob: true }))]),
  // "we were exhausted."
  S(15.5, 'garden', 'push', mv([-0.14, 1.2, -0.25], [0.05, 1.16, -0.5], [-0.03, 1.06, -2.2], 40, [-0.03, 1.1, -2.2]), [P('hub', -0.36, (tl, t) => ({ expr: t > 15.95 ? 'yawn' : 'tired', arms: 'down', gaze: 0 }), -2.2), P('wife', 0.3, (tl, t) => ({ expr: 'tired', arms: 'cheeks', gaze: -0.4 }), -2.2)], { zzz: 15.6 }),
  // "We weren't exactly party people,"  - the night before
  S(16.46, 'garden', 'pull', mv([-0.2, 1.42, 1.3], [0.12, 1.36, 0.8], [0, 1.2, -2.3], 50, [0, 1.1, -2.2]), [P('hubK', -0.32, { expr: 'awkward', arms: 'hold', prop: null, gaze: -0.6 }, -2.1), P('wifeK', 0.32, { expr: 'awkward', arms: 'cross', gaze: 0.6 }, -2.1), ...guests((i) => ({ expr: ['laugh', 'scream', 'laugh', 'laugh'][i], arms: ['up', 'dance', 'up', 'dance'][i], bob: true }))], { mood: 'night', shakeS: 0.4 }),
  // "but we'd made an effort to attend everything."
  S(17.92, 'garden', 'push', mv([-0.12, 1.22, -0.1], [0.06, 1.18, -0.45], [0, 1.1, -2.1], 43, [0, 1.1, -2.1]), [P('hubK', -0.36, (tl, t) => ({ expr: 'grin', arms: 'up', hat: true, sweat: true, bob: true })), P('wifeK', 0.36, { expr: 'fake', arms: 'dance', hat: true, bob: true })].map((c) => { c[2] = -2.1; return c; }), { mood: 'night', conf: 17.95 }),
  // "My wife had done her hair and makeup"
  S(19.86, 'bed', 'pull', mv([-1.3, 1.28, 0.1], [-1.02, 1.22, -0.3], [-0.95, 1.08, -2.35], 43, [-0.9, 1.1, -2.35]), [P('wifeV', -0.92, (tl, t) => ({ expr: t > 20.6 ? 'squint' : 'tired', arms: 'cheeks', gaze: 0 }), -2.35)], { spray: [20.35, 21.4] }),
  // "for the fourth time,"
  S(21.16, 'bed', 'push', mv([-1.14, 1.32, -1.25], [-1.02, 1.31, -1.5], [-1.03, 1.24, -3.28], 47, [-1, 1.4, -3.28], 0.003), [], { lip: [21.2, 21.36, 21.52, 21.68] }),
  // "put on yet another outfit,"
  S(22.36, 'bed', 'pull', mv([0.0, 1.2, 0.85], [0.18, 1.14, 0.4], [0.2, 0.98, -1.75], 43, [0.1, 1.1, -1.7]), [P('wifeV', 0.1, (tl, t) => ({ hide: t > 23.0, expr: 'tired', arms: 'down' }), -1.7), P('wife', 0.1, (tl, t) => ({ hide: t <= 23.0, pop: 0.8 + 0.2 * pop(t, 23.0, 0.26), expr: 'laugh', arms: t > 23.3 ? 'hips' : 'up', bob: true }), -1.7)], { stars: [0.1, 0.95, -1.65, 23.0] }),
  // "and we headed to the final brunch."
  S(23.84, 'garden', 'pull', mv([-1.4, 1.28, 1.3], [-0.4, 1.22, 1.1], [-1.2, 1.0, Z0], 47, [-0.5, 1.1, Z0], 0.005, [-0.25, 1.02, Z0]), [P('hub', (tl) => -1.55 + tl * 0.62, (tl, t) => ({ expr: 'grin', gaze: 1, walk: true, arms: 'down', bob: true })), P('wife', (tl) => -0.95 + tl * 0.62, (tl, t) => ({ expr: 'grin', gaze: 1, arms: 'down', bob: true })), P('g4', 1.6, { expr: 'laugh', arms: 'glass', prop: 'juice' }, -2.7), P('g3', -1.9, { expr: 'laugh', arms: 'mug', prop: 'mug', gaze: 1 }, -2.9)]),
  // "That's when her friend greeted us,"
  S(25.32, 'garden', 'whip 1', on(0.6, Z0, HA, 2.35, 1.8, 0.12, 37), [P('brideB', 0.6, (tl, t) => ({ expr: 'laugh', arms: 'up', gaze: -1, bob: true })), P('groom', 1.25, { expr: 'tired', gaze: -1, arms: 'mug', prop: 'mug' }, -2.6)], { stars: [0.6, 1.1, -1.9, 25.4] }),
  // "looked at my wife,"  - the once-over
  S(26.74, 'garden', 'push', on(0.6, Z0, HA + 0.05, 1.75, 1.42, 0.05, 32, 0.0), [P('brideB', 0.6, (tl, t) => ({ expr: 'fake', scan: 1, gaze: -1, gazeY: lerp(-0.6, 1.6, smooth(seg(t, 26.9, 27.45))) - 1.6 * smooth(seg(t, 27.5, 27.7)), arms: 'hips' }))]),
  // "and said, Oh, hi babe!"
  S(27.76, 'garden', 'pull', mv([0.0, 1.26, 0.6], [0.2, 1.2, 0.25], [0.17, 1.03, Z0], 41, [0.2, 1.1, Z0]), [P('brideB', 0.46, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: 'wave', talk: true })), P('wife', -0.24, { expr: 'laugh', gaze: 1, arms: 'wave' }), P('hub', -0.86, { expr: 'neutral', gaze: 1, arms: 'down' }, -2.15)]),
  // "Wow… you look…"
  S(29.44, 'garden', 'push', on(0.46, Z0, HA, 1.9, 1.35, 0.05, 34, 0.0), [P('brideB', 0.46, (tl, t) => ({ expr: 'fake', gaze: -0.8, gazeY: t < 29.95 ? 1 : 0, scan: 1, talk: t > 29.5 && t < 30.3, arms: t > 30.0 ? 'cover' : 'hips' }))]),
  // "COMFY!"
  S(30.72, 'garden', 'zoom', on(0.46, Z0, HA + 0.03, 1.42, 1.24, 0.02, 36, 0.0), [P('brideB', 0.46, (tl, t) => ({ expr: 'fake', gaze: -0.5, talk: t < 31.3, arms: 'cheeks' }))]),
  // (silence) "She said it in that particular tone"
  S(31.44, 'garden', 'pull', mv([-0.62, 1.22, 0.15], [-0.42, 1.16, -0.3], [-0.52, 1.04, Z0], 40, [-0.5, 1.1, Z0]), [P('wife', -0.24, (tl, t) => ({ expr: t < 32.4 ? 'full0' : 'awkward', gaze: 0, arms: 'down' })), P('hub', -0.9, (tl, t) => ({ expr: t < 32.2 ? 'full0' : 'squint', gaze: smooth(seg(t, 32.1, 32.4)), arms: 'down' }), -2.05), P('g2', -1.5, { expr: 'shock', arms: 'cheeks', gaze: 1 }, -2.9), P('g1', 0.4, { expr: 'shock', arms: 'cover', gaze: -1 }, -2.9)]),
  // "where you know it's supposed to be an insult."  - the translation
  S(33.16, 'garden', 'push', mv([0.02, 1.13, 0.1], [0.08, 1.115, -0.16], [0.1, 1.05, -0.78], 40, [0.1, 1.08, -0.78], 0.008), [P('brideB', 0.75, { expr: 'fake', gaze: -1, arms: 'hips' }, -2.3)], { phone: [0.1, 1.1, -0.78, 33.2, 34.05, 34.2] }),
  // "My wife brushed it off,"
  S(35.16, 'garden', 'pull', on(-0.24, Z0, HA, 2.0, 1.6, 0.1, 36), [P('wife', -0.24, (tl, t) => ({ expr: 'laugh', arms: t < 35.9 ? 'shrug' : 'wave', gaze: 0 })), P('hub', -0.86, { expr: 'squint', gaze: 1, arms: 'cross' }, -2.2)]),
  // "assuming her friend was just stressed from the wedding."
  S(36.24, 'garden', 'whip 1', on(0.6, Z0, HA, 2.2, 1.55, 0.1, 38), [P('brideB', 0.6, (tl, t) => ({ expr: 'scream', arms: 'cheeks', gaze: 0, sweat: true })), P('groom', 1.28, { expr: 'awkward', gaze: -1, arms: 'shrug' }, -2.5), P('g3', -0.1, { expr: 'shock', gaze: 1, arms: 'cover' }, -2.8)], { shakeS: 0.5, steam: [0.6, 1.42, -1.96], mood: 'flash' }),
  // ================= EXPLANATION: the theory and the revenge
  // "I had a different theory."
  S(38.14, 'den', 'pull', mv([-0.5, 1.5, 0.35], [-0.12, 1.46, -0.15], [-0.05, 1.34, -3.2], 50, [-0.55, 1.2, -2.3]), [P('hubD', -0.62, (tl, t) => ({ expr: 'sly', arms: 'point', gaze: 1 }), -2.45)]),
  // "I decided this woman was an"
  S(39.42, 'den', 'push', mv([-0.2, 1.54, -0.7], [0.0, 1.53, -1.5], [0, 1.47, -3.3], 46, [0, 1.5, -3.3], 0.003), []),
  // "a**hole,"  - the stamp
  S(40.6, 'den', 'zoom', mv([0.03, 1.46, -1.05], [0, 1.45, -1.2], [0, 1.4, -3.3], 46, [0, 1.5, -3.3], 0.003), [], { stamp: 40.72 }),
  // "and I was going to repay her…"
  S(41.42, 'den', 'pull', on(0, -2.2, HA, 2.1, 1.6, 0.1, 36), [P('hubD', 0, (tl, t) => ({ expr: 'sly', arms: 'clap', gaze: -0.3 + 0.6 * seg(t, 41.6, 42.6) }), -2.2)]),
  // "slowly."  - the slowest push of the film
  S(43.02, 'den', 'push', on(0, -2.2, HA + 0.02, 1.7, 1.24, 0.0, 34, -0.02), [P('hubD', 0, (tl, t) => ({ expr: t > 43.55 ? 'smug' : 'sly', arms: 'clap', gaze: 0 }), -2.2)]),
  // "So ever since then,"  - the years go by
  S(43.98, 'cafe', 'pull', mv([-0.14, 1.26, 0.55], [0.04, 1.22, 0.1], [0, 1.18, -1.2], 43, [0, 1.2, -1.2], 0.004), [], { easel: (t) => drawYears(1 + flip(t, 44.15, 0.17, 6)), flipY: [44.15, 0.17, 6] }),
  // "whenever we see her,"
  S(45.26, 'cafe', 'pull', mv([-0.32, 1.34, 2.1], [-0.02, 1.24, 1.7], [-0.13, 1.02, Z0], 47, [0, 1.1, Z0]), [P('hubC', -0.78, { expr: 'sly', gaze: 1, arms: 'hips' }), P('wifeC', -0.16, { expr: 'laugh', gaze: 1, arms: 'wave' }), P('brideG', (tl) => 1.1 - 0.6 * smooth(clamp(tl / 0.7)), (tl) => ({ expr: 'fake', gaze: -1, arms: 'wave', walk: tl < 0.7 }))]),
  // "I give her these wonderful little compliments."  - his notebook
  S(46.24, 'den', 'push', mv([2.2, 1.36, -2.04], [2.32, 1.3, -2.13], [2.3, 0.75, -2.5], 42, [2.3, 0.76, -2.55], 0.003), [], { note: [46.4, 47.95] }),
  // "I love how you don't care about vanity."
  S(48.26, 'cafe', 'pull', mv([-0.2, 1.24, 0.5], [0.05, 1.2, 0.15], [0.05, 1.03, Z0], 42, [0, 1.1, Z0]), [P('hubC', -0.36, (tl, t) => ({ expr: 'grin', gaze: 0.8, talk: true, arms: t > 49.3 ? 'shrug' : 'heart' })), P('brideG', 0.4, (tl, t) => ({ expr: t > 49.7 ? 'confused' : 'fake', gaze: -1, arms: 'down', sweat: true }))]),
  // "Just embrace that natural look!"
  S(50.22, 'cafe', 'push', on(0.5, Z0, HA + 0.03, 1.75, 1.3, 0.08, 36), [P('brideG', 0.5, (tl, t) => ({ expr: t > 51.1 ? 'twitch' : 'fake', gaze: -0.6, arms: t > 50.6 && t < 51.3 ? 'cheeks' : 'down', sweat: true })), P('hubC', -0.34, { expr: 'grin', gaze: 1, talk: true, arms: 'guns' })], { stars: [0.5, 1.2, -1.9, 51.05] }),
  // "Or you look super comfy today."
  S(51.88, 'bbq', 'pull', mv([-0.22, 1.24, 0.75], [0.04, 1.18, 0.3], [0.05, 1.0, Z0], 43, [0, 1.1, Z0]), [P('hubB', -0.36, { expr: 'grin', gaze: 1, talk: true, arms: 'mug', prop: 'spatula' }), P('brideF', 0.42, (tl, t) => ({ expr: 'fake', gaze: -1, arms: 'hips' })), P('wifeB', 1.35, { expr: 'laugh', gaze: -1, arms: 'glass', prop: 'juice' }, -2.7)], { grill: true }),
  S(53.0, 'bbq', 'push', on(0.5, Z0, HA, 1.6, 1.2, 0.06, 35), [P('brideF', 0.5, (tl, t) => ({ expr: t > 53.25 ? 'twitch' : 'fake', gaze: -0.5, arms: 'hips' }))]),
  // "And my personal favourite:"
  S(53.94, 'rest', 'pull', on(-1.05, -2.45, HA, 2.25, 1.75, 0.1, 37), [P('hubR', -1.05, (tl, t) => ({ expr: 'sly', arms: 'zip', gaze: 0, talk: false }), -2.45), P('wifeR', -0.38, { expr: 'laugh', gaze: -1, arms: 'cover' }, -2.5)]),
  // "I wish I had your attitude"
  S(55.04, 'rest', 'push', mv([-0.95, 1.26, -0.55], [-0.78, 1.22, -0.8], [-0.74, 1.08, -2.45], 42, [-0.8, 1.1, -2.45]), [P('hubR', -1.05, (tl, t) => ({ expr: 'grin', arms: t > 55.7 ? 'heart' : 'give', gaze: 1, talk: true }), -2.45), P('wifeR', -0.38, { expr: 'smug', gaze: 1, arms: 'hold' }, -2.5)]),
  // "about arriving whenever you want."  - one hour late
  S(56.26, 'rest', 'whip 1', mv([1.45, 1.44, -0.05], [1.62, 1.4, -0.4], [1.62, 1.36, -2.8], 46, [1.7, 1.2, -2.6]), [P('brideR', (tl) => 2.15 - 0.45 * smooth(clamp(tl / 0.8)), (tl, t) => ({ expr: 'fake', gaze: -1, arms: 'wave', walk: tl < 0.8 }), -2.6)], { clock: [56.3, 57.3] }),
  // "I always feel like I have to be on time!"
  S(57.5, 'rest', 'whip -1', mv([-1.0, 1.22, -0.65], [-0.84, 1.19, -0.95], [-0.8, 1.08, -2.45], 42, [-0.9, 1.1, -2.45]), [P('hubR', -1.05, (tl, t) => ({ expr: 'awkward', arms: 'mug', prop: 'watch', gaze: 0.8, talk: true }), -2.45), P('wifeR', -0.38, { expr: 'squint', gaze: -0.5, arms: 'cover', bob: true }, -2.5)]),
  S(58.66, 'rest', 'whip 1', on(1.7, -2.6, HA, 1.7, 1.3, 0.06, 35), [P('brideR', 1.7, (tl, t) => ({ expr: 'twitch', gaze: -0.7, arms: 'down' }), -2.6)]),
  // ================= PAYOFF
  // "The best part is watching her face."
  S(59.56, 'garden', 'push', on(0, Z0, HA + 0.03, 1.8, 1.36, 0.04, 34, 0.0), [P('brideR', 0, (tl, t) => ({ expr: ['fake', 'confused', 'fake', 'twitch'][flip(t, 59.75, 0.45, 4)], gaze: Math.sin(t * 4) * 0.8, arms: 'down' }))]),
  // "You can literally see her trying to figure out"
  S(61.5, 'garden', 'pull', on(0, Z0, HA + 0.12, 2.0, 2.3, 0.08, 38), [P('brideR', 0, (tl, t) => ({ expr: 'confused', gaze: Math.sin(t * 5), gazeY: -0.8, arms: 'eat' }))], { qs: 61.75 }),
  // "whether I've just complimented her or insulted her,"  - the needle can't decide
  S(63.36, 'garden', 'push', mv([-0.06, 1.42, 0.15], [0.04, 1.38, -0.1], [0, 1.34, Z0], 44, [0, 1.3, Z0]), [P('brideR', 0, (tl, t) => ({ expr: t < 64.6 ? 'laugh' : 'twitch', gaze: 0, gazeY: -1, arms: t < 64.6 ? 'heart' : 'cheeks' }))], { meter: 63.44 }),
  // "and I have absolutely"
  S(65.5, 'bbq', 'pull', mv([-0.3, 1.26, 0.7], [-0.02, 1.2, 0.35], [-0.02, 1.03, Z0], 42, [0, 1.1, Z0]), [P('hubB', -0.36, (tl, t) => ({ expr: 'grin', arms: 'cross', gaze: 0 })), P('wifeB', 0.34, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true })]),
  // "no intention of stopping."
  S(66.52, 'bbq', 'push', on(-0.36, Z0, HA, 1.75, 1.3, 0.06, 35), [P('hubB', -0.36, (tl, t) => ({ expr: 'grin', arms: t > 67.0 ? 'guns' : 'cross', shades: t > 66.7 ? Math.max(0.01, backOut(seg(t, 66.7, 66.95))) : 0 }))], { stars: [-0.36, 1.2, -1.9, 66.95] }),
  // "I'll keep doing this until one of us"
  S(68.06, 'park', 'pull', mv([-0.25, 1.35, 0.7], [0.05, 1.28, 0.3], [0, 1.06, -2.1], 46, [0, 1.1, -2.1]), [P('hubO', -0.42, { expr: 'grin', gaze: 1, talk: true, arms: 'glass', prop: 'cane' }, -2.1), P('brideO', 0.45, { expr: 'fake', gaze: -1, arms: 'hold' }, -2.1), P('wifeO', -1.0, { expr: 'laugh', gaze: 1, arms: 'clap' }, -2.85)]),
  // "is no longer in the other's life."
  S(69.5, 'park', 'push', on(0.45, -2.1, HA, 1.7, 1.25, 0.06, 35), [P('brideO', 0.45, (tl, t) => ({ expr: t > 69.8 ? 'twitch' : 'fake', gaze: -0.6, arms: 'hold' }), -2.1), P('hubO', -0.36, { expr: 'grin', gaze: 1, talk: true, arms: 'glass', prop: 'cane' }, -2.1)]),
  // "Or until one of us dies."
  S(71.08, 'grave', 'pull', mv([-0.12, 1.0, 0.75], [0.04, 1.04, 1.1], [0, 0.78, -2.45], 46, [0, 0.6, -2.4]), []),
  // "Whichever comes first."  - still at it
  S(72.46, 'grave', 'push', mv([0.08, 1.4, 1.45], [0, 1.42, 1.0], [0, 1.16, -2.45], 47, [0, 1.1, -2.3]), [P('ghostH', -0.44, (tl, t) => ({ expr: 'grin', arms: 'guns', gaze: 1, bob: true }), -2.22, (tl) => 0.95 * backOut(clamp(tl / 0.42)) - 0.4 + 0.02 * Math.sin(tl * 5)), P('ghostB', 0.44, (tl, t) => ({ expr: 'twitch', arms: 'hips', gaze: -1 }), -2.22, (tl) => 0.95 * backOut(clamp((tl - 0.12) / 0.42)) - 0.4 + 0.02 * Math.sin(tl * 5 + 2))]),
];
export const total = 74.0;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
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
  const night = s.mood === 'night';
  sign3.visible = !night && s.at < 40 && !s.buffet; sign2.visible = night; bufG.visible = !!s.buffet; disco.visible = night; if (night) { disco.rotation.y = t * 1.2; disL.forEach((l, i) => { l.intensity = 3.2 + 1.6 * Math.sin(t * 7 + i * 3); l.position.set(Math.sin(t * 2.4 + i * 3.1) * 1.8, 1.9, -1.2); }); } else disL.forEach((l) => { l.intensity = 0; });
  codes.forEach((m, i) => { const on = !!s.code && flip(t, DC[0], DC[1], 4) === i; m.visible = on; if (on) { const q = seg(t, DC[0] + i * DC[1], DC[0] + i * DC[1] + 0.2); m.scale.set(1, Math.max(0.02, backOut(q)), 1); } });
  lip.forEach((m, i) => { const a = s.lip ? s.lip[i] : 99; m.visible = t >= a; m.scale.setScalar(t >= a ? 0.6 + 0.4 * pop(t, a, 0.14) : 1); }); lipTxt.visible = !!s.lip && t > 21.82;
  setBoard(s.stamp !== undefined && t >= s.stamp ? 1 : 0);
  if (s.note) { const k = seg(t, s.note[0], s.note[1]), r = Math.min(2, Math.floor(k * 3)), u = k * 3 - r; drawNote(k); pen.position.set(NB.x - 0.09 + 0.17 * Math.min(1, u) * (k < 1 ? 1 : 0.9), NB.y + 0.016 + (k < 1 ? 0.004 * Math.abs(Math.sin(t * 40)) : 0.02), NB.z - 0.06 + r * 0.061 + (k < 1 ? 0.004 * Math.sin(t * 33) : 0.02)); }
  easel.visible = !!s.easel; if (s.easel) { s.easel(t); const f = s.flipY, q = f && t > f[0] && t < f[0] + f[1] * f[2] ? ((t - f[0]) % f[1]) / f[1] : 1; easel.rotation.x = f ? -0.12 * (1 - q) : 0; easel.position.y = EZ.y + (f ? 0.02 * Math.sin(q * Math.PI) : 0); }
  phone.visible = !!s.phone; if (s.phone) { const [x, y, z, a, b, r] = s.phone; phone.position.set(x, y + 0.004 * Math.sin(t * 2.1), z); phone.rotation.set(-0.06, 0.05 * Math.sin(t * 1.4), -0.03); drawPhone(Math.round(Q.length * seg(t, a, b)), seg(t, r, r + 0.24)); }
  meter.visible = s.meter !== undefined; if (meter.visible) { const k = pop(t, s.meter - 0.1, 0.24); meter.scale.setScalar(Math.max(0.001, 0.76 * k)); meter.position.set(0, 1.68, Z0 + 0.06); const a = lerp(0, 1, smooth(seg(t, 63.75, 64.0))) - 1.9 * smooth(seg(t, 64.68, 64.95)) + 0.75 * smooth(seg(t, 65.2, 65.35)); needle.rotation.z = a * 1.15 + 0.09 * Math.sin(t * 23); }
  { const k = s.clock ? easeInOut(seg(t, s.clock[0], s.clock[1])) : 1, m = 60 * k; hMin.rotation.z = -(m / 60) * Math.PI * 2; hHour.rotation.z = -(7 + m / 60) / 12 * Math.PI * 2; }
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.spray) { const q = t - s.spray[0] - i * 0.075; if (q > 0 && q < 0.8 && t < s.spray[1] + 0.8) { m.visible = true; const sd = i % 2 ? 1 : -1, k = easeOut(q / 0.8); m.position.set(-0.92 + sd * (0.62 - 0.38 * k), 1.42 + 0.14 * k + 0.1 * hash(i), -2.28); m.scale.setScalar(0.35 + 0.9 * k); m.material.opacity = 0.75 * (1 - k); } }
    if (s.steam) { const k = (t * 1.3 + i / 12) % 1, sd = i % 2 ? 1 : -1; m.visible = true; m.position.set(s.steam[0] + sd * (0.2 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.6 * k); m.material.opacity = 0.8 * (1 - k); }
    if (s.grill && i < 7) { const k = (t * 0.5 + i / 7) % 1; m.visible = true; m.position.set(-1.3 + 0.1 * Math.sin(i * 2.3 + t), 0.95 + k * 0.9, -2.35); m.scale.setScalar(0.5 + k); m.material.opacity = 0.28 * Math.sin(Math.PI * k); } });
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
  const E = SETS[s.set], night = s.mood === 'night', dim = night ? 0.42 : 1, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim; if (night) hemi.color.set(0x8a90ff);
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * (night ? 0.12 : 1); sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (night ? 0.8 : 1);
  const pano = SETS.garden.g.children[0]; pano.material.color.setScalar(night ? 0.13 : 0.85);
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
const KEYWORDS = new Set(['friend', 'comment', 'outfit', 'wedding', 'backhanded', 'compliments', 'years', 'married', 'somehow', 'three-day', 'multiple', 'meals', 'two', 'ceremonies', 'different', 'everything', 'third', 'exhausted', 'party', 'effort', 'hair', 'makeup', 'fourth', 'another', 'final', 'brunch', 'greeted', 'wife', 'hi', 'wow', 'comfy', 'tone', 'insult', 'brushed', 'stressed', 'theory', 'decided', 'a**hole', 'repay', 'slowly', 'whenever', 'wonderful', 'love', 'vanity', 'natural', 'super', 'favourite', 'attitude', 'whenever', 'always', 'time', 'best', 'face', 'literally', 'figure', 'complimented', 'insulted', 'absolutely', 'no', 'intention', 'stopping', 'keep', 'longer', 'life', 'dies', 'first']);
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
