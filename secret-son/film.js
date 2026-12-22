// The shoebox - 2D code-drawn characters in six small 3D worlds.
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

// ---------- six small worlds, all built around the origin; one is visible at a time ----------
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
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 14, 48, 1, true), new THREE.MeshBasicMaterial({ map: pano, side: THREE.BackSide, fog: false, color: new THREE.Color(o.pano ?? 0.85, o.pano ?? 0.85, o.pano ?? 0.85) })); cyl.position.y = 4.2; cyl.rotation.y = o.turn ?? 0; g.add(cyl); SETS[name].pano = cyl.material;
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

// ---------- 1. the jewellery shop ----------
const goldM = new THREE.MeshStandardMaterial({ color: 0xf0b848, metalness: 0.95, roughness: 0.2, envMap: scene.environment, envMapIntensity: 0.5 });
const goldD = new THREE.MeshStandardMaterial({ color: 0xc08a34, metalness: 0.5, roughness: 0.62, envMap: scene.environment, envMapIntensity: 0.4 });   // big gold edges: no glare
const gemM = new THREE.MeshPhysicalMaterial({ color: 0xe8f6ff, metalness: 0.1, roughness: 0.03, flatShading: true, envMap: scene.environment, envMapIntensity: 1.0, emissive: 0xa8d8f8, emissiveIntensity: 0.18, clearcoat: 1 });
function makeRing(R = 0.05) { const g = new THREE.Group(); add(new THREE.TorusGeometry(R, R * 0.13, 16, 56), goldM, 0, 0, 0, g); const top = add(new THREE.CylinderGeometry(R * 0.34, R * 0.52, R * 0.2, 8), gemM, 0, R * 1.62, 0, g), bot = add(new THREE.ConeGeometry(R * 0.52, R * 0.5, 8), gemM, 0, R * 1.27, 0, g); bot.rotation.x = Math.PI; void top; for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785, p = add(new THREE.CylinderGeometry(R * 0.05, R * 0.05, R * 0.55, 6), goldM, Math.cos(a) * R * 0.42, R * 1.34, Math.sin(a) * R * 0.42, g); p.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); } return g; }
const shopG = indoor('shop', { wall: panel('#245058', '#17363e', '#c9a04a'), floor: planks([112, 74, 52], '#3a2216'), hemi: [0xe8f0ff, 0x6a5040, 0.62], sun: [0xffe0b8, 0.4, [3, 4, 5]], key: 0xffe6c4, kI: 0.95, ceil: 0x2a4a50 });
{ const g = shopG;
  for (const x of [-2.2, 0, 2.2]) { add(rbox(1.5, 1.35, 0.1, 0.03), mat(0xc9a04a, 0.4, 0.3), x, 1.62, -3.38, g); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 1.23), new THREE.MeshBasicMaterial({ map: canvasTex(512, 456, (c, w, h) => { const q = c.createRadialGradient(w / 2, 60, 20, w / 2, h / 2, w * 0.75); q.addColorStop(0, '#fff0cc'); q.addColorStop(1, '#c08a50'); c.fillStyle = q; c.fillRect(0, 0, w, h); }), color: new THREE.Color(0.95, 0.9, 0.82) })); m.position.set(x, 1.62, -3.32); g.add(m);
    for (const y of [1.18, 1.62]) add(rbox(1.36, 0.03, 0.26, 0.01), glassM, x, y, -3.2, g, false);
    for (let i = 0; i < 3; i++) { const px = x - 0.42 + i * 0.42; add(new THREE.CylinderGeometry(0.1, 0.14, 0.24, 20), mat(0x3a2038, 0.9), px, 1.32, -3.2, g); add(new THREE.TorusGeometry(0.085, 0.012, 10, 32), goldM, px, 1.4, -3.09, g).scale.y = 1.25; add(new THREE.OctahedronGeometry(0.03), mat([0xd8304a, 0x2f8fd0, 0x3fae6a][i], 0.1, 0.2, { emissive: [0xd8304a, 0x2f8fd0, 0x3fae6a][i], emissiveIntensity: 0.4 }), px, 1.285, -3.07, g); add(rbox(0.16, 0.1, 0.13, 0.02), mat(0x6a2a40, 0.8), px, 1.69, -3.19, g); const r = makeRing(0.036); r.position.set(px, 1.78, -3.19); g.add(r); } }
  sign(g, 1.7, 0.3, 1024, (c, w, h) => { txt(c, 'FOREVER  RINGS', w / 2, h / 2, 112, '#ffd98a'); }, 0, 2.52, -3.34);
  // the counter he leans over (camera on the jeweller's side)
  add(rbox(3.6, 0.72, 0.62, 0.02), mat(0x5a3828, 0.45), 0, 0.33, -1.38, g); add(rbox(3.66, 0.05, 0.68, 0.015), goldD, 0, 0.71, -1.38, g); add(rbox(3.5, 0.02, 0.56, 0.008), mat(0x7a2038, 0.95), 0, 0.745, -1.38, g);
  for (let k = 0; k < 6; k++) { const x = -1.4 + k * 0.56; if (Math.abs(x) < 0.1) continue; add(rbox(0.44, 0.035, 0.3, 0.012), mat(0x20223a, 0.9), x, 0.77, -1.36, g); for (let i = 0; i < 6; i++) { const r = makeRing(0.027); r.position.set(x - 0.14 + (i % 3) * 0.14, 0.82, -1.43 + Math.floor(i / 3) * 0.14); r.rotation.y = 0.3 * (i - 2); g.add(r); } }
  for (const x of [-1.5, 0, 1.5]) { add(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), goldM, x, 2.6, -2.3, g, false); add(new THREE.SphereGeometry(0.1, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.4, 0.9) }), x, 2.26, -2.3, g, false); }
  posy(g, -1.72, 0.98, -1.4, 1.5, 4, [0xfff4ee, 0xf7d8c0, 0xf6a5bd]); add(new THREE.CylinderGeometry(0.06, 0.05, 0.2, 16), glassM, -1.72, 0.86, -1.4, g, false); }

// ---------- 2. home: the living room ----------
const homeG = indoor('home', { wall: (c, w, h) => { c.fillStyle = '#c98f6c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { c.fillStyle = i % 2 ? 'rgba(255,225,190,0.10)' : 'rgba(120,60,30,0.07)'; c.fillRect(i * 32, 0, 32, h); } grain(c, w, h, 2600, '80,40,20', 0.06); c.fillStyle = '#f4e6d0'; c.fillRect(0, h - 52, w, 52); }, floor: planks([176, 126, 84], '#6a4226'), hemi: [0xffeeda, 0x9a6a4a, 0.62], sun: [0xffdcb0, 0.45, [-3, 4, 5]], key: 0xffe4c0, kI: 0.95, ceil: 0xf0e2cc });
const skyTex = canvasTex(512, 512, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#7fc0e8'); q.addColorStop(1, '#fdeccb'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(60 + i * 100, 130 + 50 * (i % 2), 60, 20, 0, 0, 7); c.fill(); } for (let i = 0; i < 16; i++) { c.fillStyle = ['#6fa05a', '#5f9150', '#86b066'][i % 3]; c.beginPath(); c.arc(i * 36, h - 30 - 24 * hash(i), 54, 0, 7); c.fill(); } });
const greyTex = canvasTex(512, 512, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#8a97a8'); q.addColorStop(1, '#c8cdd2'); c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,0.16)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(hash(i) * w, 60 + 240 * hash(i * 3), 120, 34, 0, 0, 7); c.fill(); } for (let i = 0; i < 16; i++) { c.fillStyle = ['#66796c', '#5a6c62', '#74867a'][i % 3]; c.beginPath(); c.arc(i * 36, h - 30 - 24 * hash(i), 54, 0, 7); c.fill(); } });
const winMats = [];
function windowIn(g, x, y, w, h, z = -3.38, trim = 0xfff6e6, curt = 0xe8d0b0) { const m = new THREE.MeshBasicMaterial({ map: skyTex, fog: false }); winMats.push(m); const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); g.add(p); const t = mat(trim, 0.5); for (const s of [-1, 1]) { add(rbox(0.07, h + 0.12, 0.09, 0.015), t, x + s * w / 2, y, z + 0.05, g); add(rbox(w + 0.16, 0.07, 0.1, 0.015), t, x, y + s * h / 2, z + 0.05, g); } add(rbox(0.04, h, 0.06, 0.01), t, x, y, z + 0.04, g); add(rbox(w, 0.04, 0.06, 0.01), t, x, y, z + 0.04, g);
  if (curt) for (const s of [-1, 1]) { const q = []; for (let i = 0; i < 6; i++) q.push(new THREE.CylinderGeometry(0.045, 0.055, h + 0.5, 10).translate(x + s * (w / 2 + 0.02 + i * 0.06), y - 0.12, z + 0.13 + 0.02 * (i % 2))); add(mergeGeometries(q), mat(curt, 0.95), 0, 0, 0, g); } }
windowIn(homeG, -1.75, 1.65, 1.2, 1.3);
{ const g = homeG, so = mat(0x4f7f78, 0.9), so2 = mat(0x5f9088, 0.9); add(rbox(2.3, 0.34, 0.85, 0.08), so, 0.35, 0.28, -2.9, g); add(rbox(2.3, 0.62, 0.24, 0.1), so, 0.35, 0.68, -3.2, g); for (const s of [-1, 1]) { add(rbox(0.24, 0.52, 0.86, 0.09), so, 0.35 + s * 1.15, 0.42, -2.9, g); add(rbox(1.02, 0.16, 0.7, 0.07), so2, 0.35 + s * 0.52, 0.5, -2.84, g); } for (const [x, c, r] of [[-0.45, 0xe8b04a, 0.25], [1.12, 0xd86a50, -0.2]]) { const p = add(rbox(0.38, 0.36, 0.12, 0.06), mat(c, 0.95), x, 0.75, -2.98, g); p.rotation.set(-0.25, 0, r); }
  add(new THREE.CircleGeometry(1.5, 48), mat(0xe9d8bc, 0.98), 0, 0.008, -1.8, g).rotation.x = -Math.PI / 2; add(new THREE.RingGeometry(1.2, 1.3, 48), mat(0xc8705a, 0.98), 0, 0.012, -1.8, g).rotation.x = -Math.PI / 2;
  add(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 10), mat(0x3a2a20, 0.4), 2.2, 0.75, -2.9, g); add(new THREE.CylinderGeometry(0.14, 0.16, 0.03, 24), mat(0x3a2a20, 0.4), 2.2, 0.015, -2.9, g); add(new THREE.CylinderGeometry(0.15, 0.24, 0.3, 28, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.1, 0.68), side: THREE.DoubleSide }), 2.2, 1.6, -2.9, g, false);
  add(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 20), mat(0xc8705a, 0.8), -2.7, 0.15, -2.7, g); const l = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.1 + 0.2 * hash(i); l.push([-2.7 + Math.cos(a) * r, 0.45 + 0.7 * hash(i * 3), -2.7 + Math.sin(a) * r, 0.09, i % 2 ? 0x4f8f55 : 0x3f7a48, 1.5, 0.4, 1]); } balls(g, l);
  add(rbox(1.9, 0.05, 0.22, 0.01), mat(0x7a4a2c, 0.6), 0.5, 1.42, -3.28, g); for (let i = 0; i < 9; i++) add(rbox(0.05 + 0.03 * hash(i), 0.22 + 0.08 * hash(i * 3), 0.15, 0.005), mat([0x8a3a2f, 0x2f5a7a, 0xd8a84a, 0x3f7a5a, 0x6a4a8a][i % 5], 0.7), 0.95 + i * 0.075, 1.57, -3.28, g); posy(g, -0.33, 1.6, -3.27, 0.9, 2); add(new THREE.CylinderGeometry(0.05, 0.04, 0.12, 14), plateM, -0.33, 1.51, -3.27, g); }
const fairy = new THREE.Group(); homeG.add(fairy); bulbs(fairy, [[-3.3, 2.7, -3.25], [-1.1, 2.72, -3.25], [1.1, 2.72, -3.25], [3.3, 2.7, -3.25]], 0.28, 13); bulbs(fairy, [[-3.5, 2.75, -1.6], [0, 2.6, -3.2], [3.5, 2.75, -1.6]], 0.2, 16);

// ---------- 3. the kitchen table ----------
const TB = { y: 0.6, z: -1.5 };
const kitG = indoor('kit', { wall: (c, w, h) => { c.fillStyle = '#8fa890'; c.fillRect(0, 0, w, h); for (let r = 0; r < 5; r++) for (let k = 0; k < 16; k++) { const q = 0.94 + 0.09 * hash(r * 17 + k); c.fillStyle = `rgb(${238 * q | 0},${230 * q | 0},${212 * q | 0})`; c.fillRect(k * 64 + 2, 400 + r * 46, 60, 42); } c.fillStyle = '#6a8570'; c.fillRect(0, 630, w, 140); }, floor: planks([158, 112, 74], '#5a3820'), hemi: [0xfff0dc, 0x8a6a50, 0.55], sun: [0xffe0b8, 0.4, [-3, 4, 5]], key: 0xffdeb4, kI: 0.95, ceil: 0xe8e0cc });
windowIn(kitG, 0, 1.72, 1.35, 1.05, -3.38, 0xfff6e6, 0xd88a70);
{ const g = kitG, w = mat(0x9a6238, 0.5); add(rbox(1.9, 0.05, 0.78, 0.02), w, 0, TB.y - 0.025, TB.z, g); for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(rbox(0.07, TB.y - 0.04, 0.07, 0.01), w, sx * 0.86, (TB.y - 0.04) / 2, TB.z + sz * 0.3, g);
  for (const s of [-1, 1]) { chair(g, s * 0.45, -2.3, 0, 0x7a4a2a); add(new THREE.CylinderGeometry(0.045, 0.036, 0.1, 18), mat(s > 0 ? 0xd8707a : 0x3f7f86, 0.35), s * 0.66, TB.y + 0.05, TB.z + 0.12, g); add(new THREE.CylinderGeometry(0.039, 0.039, 0.004, 18), mat(0x5a3218, 0.3), s * 0.66, TB.y + 0.1, TB.z + 0.12, g, false); }
  add(rbox(7, 0.86, 0.5, 0.02), mat(0x5f7f6a, 0.6), 0, 0.43, -3.15, g); add(rbox(7.05, 0.05, 0.56, 0.015), mat(0xf0e6d2, 0.35), 0, 0.88, -3.13, g); for (let i = 0; i < 9; i++) add(new THREE.SphereGeometry(0.02, 10, 8), goldM, -3 + i * 0.72, 0.66, -2.88, g); for (const s of [-1, 1]) { add(rbox(1.5, 0.75, 0.34, 0.02), mat(0x5f7f6a, 0.6), s * 1.95, 2.1, -3.22, g); add(rbox(0.68, 0.64, 0.02, 0.01), mat(0x6f9079, 0.6), s * 1.95 - 0.36, 2.1, -3.04, g); add(rbox(0.68, 0.64, 0.02, 0.01), mat(0x6f9079, 0.6), s * 1.95 + 0.36, 2.1, -3.04, g); }
  add(new THREE.CylinderGeometry(0.1, 0.09, 0.2, 20), mat(0xd8a03a, 0.35), 1.2, 1.01, -3.1, g); add(new THREE.SphereGeometry(0.12, 24, 16), mat(0xc8483a, 0.3), -1.25, 1.02, -3.1, g).scale.y = 0.9; for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.06 - i * 0.006, 0.06 - i * 0.006, 0.17 - i * 0.03, 18), plateM, 1.5 + i * 0.15, 0.98, -3.1, g); posy(g, 0.55, 1.12, -3.12, 1.1, 6); add(new THREE.CylinderGeometry(0.05, 0.04, 0.14, 14), plateM, 0.55, 0.98, -3.12, g);
  add(new THREE.CylinderGeometry(0.006, 0.006, 0.7, 6), mat(0x2a2a2a, 0.5), 0, 2.6, -1.95, g, false); add(new THREE.ConeGeometry(0.26, 0.2, 32, 1, true), mat(0xd8a03a, 0.4, 0.2, { side: THREE.DoubleSide, emissive: 0x8a5a1a, emissiveIntensity: 0.5 }), 0, 2.18, -1.95, g, false); add(new THREE.SphereGeometry(0.055, 14, 10), bulbM, 0, 2.1, -1.95, g, false); }
const CLK = V(-0.98, 2.2, -3.34);
{ const g = kitG; add(new THREE.CircleGeometry(0.2, 40), mat(0xffffff, 0.5, 0, { map: canvasTex(256, 256, (c) => { c.fillStyle = '#fffaf0'; c.beginPath(); c.arc(128, 128, 127, 0, 7); c.fill(); for (let i = 1; i <= 12; i++) { const a = i / 12 * 6.283; txt(c, String(i), 128 + Math.sin(a) * 97, 128 - Math.cos(a) * 97, 30, '#2a1c12'); } }) }), CLK.x, CLK.y, CLK.z, g, false); add(new THREE.TorusGeometry(0.205, 0.02, 12, 48), mat(0xc8483a, 0.4), CLK.x, CLK.y, CLK.z, g); }
const chand = (w, l, col) => { const g = new THREE.Group(); g.position.set(CLK.x, CLK.y, CLK.z + 0.012); kitG.add(g); add(new THREE.BoxGeometry(w, l, 0.006), mat(col, 0.5), 0, l / 2 - 0.015, 0, g); return g; }; const hHour = chand(0.017, 0.1, 0x2a1c12), hMin = chand(0.012, 0.155, 0xc8202a);

// ---------- 4. the park: their first year, and years ago with Sam ----------
const parkG = outdoor('park', { sky: ['#e89a6a', '#f8c088', '#fdebc0'], cloud: 'rgba(255,240,216,0.65)', disc: [560, 640, 46, 'rgba(255,240,190,0.9)'], hills: ['#c8a870', '#a89450'], woods: ['#b8803a', '#8f9a48', '#c86a3a'], ground: ['#8fa04a', '#a4b45a', '#7a8f3e', '#c8a04a'], bg: 0xf8c088, hemi: [0xffecd0, 0x909048, 0.72], sun: [0xffc880, 0.5, [-4, 3, 3]], key: 0xffdcae, kI: 0.8 });
tree(parkG, -2.6, -4.2, 1.5, [0xd8903a, 0xb8a04a, 0xc86a38]); tree(parkG, 2.8, -4.6, 1.6, [0x98a048, 0xc8a03a, 0xd8803a]); tree(parkG, 0.9, -7.0, 1.5, [0xc86a38, 0xd8a03a, 0x98a048]); balls(parkG, Array.from({ length: 150 }, (_, i) => [(hash(i) - 0.5) * 7, 0.012, -4.4 + 5.5 * hash(i * 3), 0.032, [0xd8803a, 0xe8b04a, 0xb8583a][i % 3], 1, 0.2, 0.7]), 0);
const SW = { x: 0, y: 2.12, z: -2.7, L: 1.62 }, swG = new THREE.Group(); parkG.add(swG);
{ const g = swG, m = mat(0xc8503c, 0.45), rod = (a, b, r) => { const d = b.clone().sub(a), o = add(new THREE.CylinderGeometry(r, r, d.length(), 12), m, 0, 0, 0, g); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); }; for (const s of [-1, 1]) for (const z of [-1, 1]) rod(V(s * 1.18, 0, SW.z + z * 0.62), V(s * 0.95, SW.y + 0.05, SW.z), 0.035); rod(V(-1.08, SW.y + 0.05, SW.z), V(1.08, SW.y + 0.05, SW.z), 0.04); add(new THREE.CircleGeometry(0.75, 32), mat(0xc8a470, 0.98), 0, 0.01, SW.z + 0.1, g).rotation.x = -Math.PI / 2; }
const swing = new THREE.Group(); swing.position.set(SW.x, SW.y, SW.z); swG.add(swing); add(rbox(0.5, 0.04, 0.2, 0.012), mat(0x3f6fa8, 0.5), 0, -SW.L, 0, swing); for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.009, 0.009, SW.L, 8), mat(0x4a4640, 0.5, 0.3), s * 0.22, -SW.L / 2, 0, swing);
const swA = (t, amp, ph = 0) => amp * Math.sin((t + ph) * 2.46);      // a real pendulum of this length

// ---------- 5. the house they dreamed of ----------
const houseG = outdoor('house', { sky: ['#6fb4e4', '#b0dcf2', '#fdf0d8'], cloud: 'rgba(255,255,255,0.8)', hills: ['#a8c8a0', '#86b67a'], woods: ['#5f9a55', '#6fab60', '#4f8a4a'], ground: ['#79b04c', '#8cc45a', '#649a3e', '#9ad068'], bg: 0xb0dcf2, hemi: [0xeaf4ff, 0x9ab070, 0.6], sun: [0xffe2b0, 0.42, [3, 5, 4]], kI: 0.76 });
{ const g = houseG, wh = mat(0xf4e8d4, 0.85), rf = mat(0xb8523c, 0.8); add(new THREE.BoxGeometry(3.3, 1.7, 1.6), wh, 0.2, 0.85, -5.0, g); const s = new THREE.Shape(); s.moveTo(-1.95, 0); s.lineTo(0, 1.25); s.lineTo(1.95, 0); add(new THREE.ExtrudeGeometry(s, { depth: 1.95, bevelEnabled: false }), rf, 0.2, 1.68, -5.95, g); const s2 = new THREE.Shape(); s2.moveTo(-1.5, 0); s2.lineTo(0, 0.96); s2.lineTo(1.5, 0); add(new THREE.ShapeGeometry(s2), wh, 0.2, 1.72, -3.99, g); add(new THREE.CircleGeometry(0.2, 32), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }), 0.2, 2.1, -3.97, g, false); add(rbox(0.3, 0.8, 0.3, 0.02), mat(0x9a4a38, 0.9), 1.15, 2.6, -5.2, g);
  add(rbox(0.56, 1.05, 0.06, 0.02), mat(0x3f7f86, 0.5), 0.2, 0.53, -4.18, g); add(new THREE.SphereGeometry(0.03, 10, 8), goldM, 0.38, 0.5, -4.13, g); for (const x of [-0.85, 1.25]) { add(rbox(0.72, 0.72, 0.06, 0.02), mat(0xffffff, 0.5), x, 1.0, -4.19, g); const m = add(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ color: 0xffdf9a }), x, 1.0, -4.15, g, false); void m; add(rbox(0.03, 0.62, 0.03, 0.005), mat(0xffffff, 0.5), x, 1.0, -4.14, g); add(rbox(0.62, 0.03, 0.03, 0.005), mat(0xffffff, 0.5), x, 1.0, -4.14, g); posy(g, x - 0.18, 0.62, -4.05, 1.3, x); posy(g, x + 0.18, 0.62, -4.05, 1.3, x * 3); }
  const f = []; for (let i = 0; i < 38; i++) { const x = -3.6 + i * 0.2; if (Math.abs(x - 0.2) < 0.45) continue; f.push(new THREE.BoxGeometry(0.12, 0.6, 0.03).translate(x, 0.32, -3.5)); } add(mergeGeometries(f), mat(0xfffaf0, 0.8), 0, 0, 0, g); tree(g, -2.7, -5.4, 1.6); tree(g, 3.3, -5.8, 1.5);
  sign(g, 0.62, 0.34, 512, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 26, '#c8303a'); c.strokeStyle = '#fff'; c.lineWidth = 12; c.beginPath(); c.roundRect(20, 20, w - 40, h - 40, 18); c.stroke(); txt(c, 'SOLD', w / 2, h / 2 + 4, 150, '#fff'); }, 1.42, 1.06, -2.75); add(rbox(0.05, 1.0, 0.05, 0.01), mat(0xfffaf0, 0.8), 1.42, 0.5, -2.78, g); }
// the children they imagined: chalk outlines only
const outKid = (id) => { const src = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(src.getContext('2d'), CAST[id], { t: 0.35, expr: 'laugh', arms: 'up' }); return canvasTex(CW, CH, (c, w, h) => { for (let i = 0; i < 20; i++) c.drawImage(src, Math.cos(i * 0.314) * 13, Math.sin(i * 0.314) * 13); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'destination-out'; c.drawImage(src, 0, 0); c.globalCompositeOperation = 'destination-over'; const f = Object.assign(document.createElement('canvas'), { width: w, height: h }), q = f.getContext('2d'); q.drawImage(src, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = 'rgba(255,255,255,0.28)'; q.fillRect(0, 0, w, h); c.drawImage(f, 0, 0); }); };
const kids = [['sam', -0.98], ['samR', 0.98]].map(([id, x]) => { const m = add(new THREE.PlaneGeometry(0.46, 0.92), new THREE.MeshBasicMaterial({ map: outKid(id), transparent: true, depthWrite: false }), x, 0.44, -1.8, houseG, false); m.visible = false; return m; });

// ---------- 6. the old flat: the hallway, after ----------
const hallG = indoor('hall', { x: 2.2, wall: panel('#6f7f96', '#56657c', '#8c9ab0'), floor: planks([110, 88, 78], '#3a2a24'), hemi: [0xb0c4e8, 0x4a4450, 0.5], sun: [0xa8c0f0, 0.3, [-3, 4, 4]], key: 0xf0dcc8, kI: 0.7, ceil: 0x8a96a8, env: 0.12 });
windowIn(hallG, -0.95, 1.6, 0.95, 1.25, -3.38, 0xdce2ec, 0x7a88a0);
const SH = V(0.62, 0.06, -2.95);
{ const g = hallG; add(rbox(1.3, 0.07, 0.12, 0.02), mat(0x7a5a44, 0.6), 0.85, 1.3, -3.33, g); for (let i = 0; i < 4; i++) add(new THREE.CapsuleGeometry(0.014, 0.07, 6, 10), goldM, 0.4 + i * 0.3, 1.28, -3.25, g).rotation.x = 1.0;
  const coat = new THREE.Shape(); coat.moveTo(-0.09, 0); coat.lineTo(0.09, 0); coat.lineTo(0.26, -0.3); coat.lineTo(0.17, -0.36); coat.lineTo(0.13, -0.22); coat.lineTo(0.18, -0.56); coat.lineTo(-0.18, -0.56); coat.lineTo(-0.13, -0.22); coat.lineTo(-0.17, -0.36); coat.lineTo(-0.26, -0.3); add(new THREE.ExtrudeGeometry(coat, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 }), mat(0xf2c02e, 0.55), 0.7, 1.24, -3.28, g); for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.016, 10, 8), mat(0xc87a1a, 0.4), 0.7, 1.12 - i * 0.12, -3.17, g);
  add(rbox(0.8, 0.02, 0.42, 0.008), mat(0x8a6a58, 0.98), SH.x + 0.05, 0.012, SH.z + 0.05, g);
  for (const s of [-1, 1]) { const x = SH.x + s * 0.085, r = mat(0xd8483a, 0.5), q = new THREE.Group(); q.position.set(x, 0.025, SH.z); q.rotation.y = -s * 0.1; g.add(q); add(rbox(0.105, 0.025, 0.24, 0.012), mat(0xfff6e8, 0.7), 0, 0.012, 0.03, q); add(new THREE.SphereGeometry(0.056, 20, 14), r, 0, 0.045, 0.085, q).scale.set(0.95, 0.8, 1.15); add(new THREE.SphereGeometry(0.057, 20, 14), r, 0, 0.055, -0.02, q).scale.set(0.92, 1.05, 1.2); add(new THREE.TorusGeometry(0.038, 0.012, 10, 24), mat(0xfff6e8, 0.8), 0, 0.105, -0.03, q).rotation.x = Math.PI / 2; for (let i = 0; i < 3; i++) add(new THREE.CapsuleGeometry(0.0055, 0.05, 4, 8), mat(0xffffff, 0.8), 0, 0.1 - i * 0.013, 0.02 + i * 0.026, q).rotation.z = Math.PI / 2; }
  for (const [x, z, s] of [[-1.65, -2.7, 0.5], [-1.6, -2.15, 0.38], [1.75, -2.6, 0.42]]) { add(rbox(s, s * 0.8, s, 0.01), mat(0xb08a5e, 0.9), x, s * 0.4, z, g).rotation.y = 0.2; add(rbox(s * 0.16, s * 0.81, s * 1.01, 0.005), mat(0xd8c49a, 0.7), x, s * 0.4, z, g).rotation.y = 0.2; } }
const drops = Array.from({ length: 26 }, (_, i) => { const m = add(new THREE.PlaneGeometry(0.006, 0.09 + 0.08 * hash(i)), new THREE.MeshBasicMaterial({ color: 0xc8dcf4, transparent: true, opacity: 0.55 }), 0, 0, 0, scene, false); m.visible = false; return m; });

// ---------- pictures ----------
const mug = (id, p) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(cv.getContext('2d'), CAST[id], { t: 0.35, ...p }); return cv; };
const M = { herSam: mug('herM', { expr: 'laugh', arms: 'hold' }), sam: mug('sam', { expr: 'laugh', arms: 'up' }), samG: mug('sam', { expr: 'grin', arms: 'down' }), samR: mug('samR', { expr: 'laugh', arms: 'wave' }), samH: mug('sam', { expr: 'laugh', arms: 'clap', hat: true }), ex: mug('ex', { expr: 'soft', arms: 'down' }), bride: mug('herB', { expr: 'laugh', arms: 'hold' }), bro: mug('bro', { expr: 'neutral' }), her: mug('her', { expr: 'soft', arms: 'down' }), him: mug('him', { expr: 'grin' }) };
const pic = (c, m, x, y, h) => c.drawImage(m, x - h / 4, y, h / 2, h);
const scenery = (c, x, y, w, h, a, b, g) => { const q = c.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, a); q.addColorStop(1, b); c.fillStyle = q; c.fillRect(x, y, w, h); if (g) { c.fillStyle = g; c.fillRect(x, y + h * 0.7, w, h * 0.3); } };
const PIX = [
  (c, w, h) => { scenery(c, 0, 0, w, h, '#f8c888', '#fdeac0', '#93a650'); pic(c, M.herSam, w * 0.36, h * 0.08, h * 1.5); pic(c, M.samG, w * 0.72, h * 0.42, h * 1.05); },
  (c, w, h) => { scenery(c, 0, 0, w, h, '#8cc8ec', '#fdeccb', '#86b45a'); pic(c, M.sam, w * 0.5, h * 0.12, h * 1.35); },
  (c, w, h) => { scenery(c, 0, 0, w, h, '#e8a0a8', '#f8d8c0'); pic(c, M.samH, w * 0.5, h * 0.14, h * 1.35); c.fillStyle = '#fff6ea'; c.fillRect(w * 0.2, h * 0.76, w * 0.6, h * 0.24); c.fillStyle = '#f08a9a'; c.fillRect(w * 0.2, h * 0.76, w * 0.6, h * 0.06); for (let i = 0; i < 4; i++) { c.fillStyle = '#5a9ad0'; c.fillRect(w * (0.3 + i * 0.13), h * 0.64, 8, h * 0.12); c.fillStyle = '#ffd24a'; c.beginPath(); c.ellipse(w * (0.3 + i * 0.13) + 4, h * 0.61, 7, 12, 0, 0, 7); c.fill(); } },
  (c, w, h) => { scenery(c, 0, 0, w, h, '#8fa4c0', '#c8d4e0', '#6f8f9a'); pic(c, M.samR, w * 0.5, h * 0.12, h * 1.35); },
  (c, w, h) => { scenery(c, 0, 0, w, h, '#6fc0dc', '#c8ecec', '#f0dcaa'); pic(c, M.ex, w * 0.24, h * 0.1, h * 1.5); pic(c, M.herSam, w * 0.76, h * 0.12, h * 1.45); pic(c, M.sam, w * 0.5, h * 0.44, h * 1.0); },
];
const polaTex = PIX.map((d) => canvasTex(420, 500, (c, w, h) => { c.fillStyle = '#fdf8ec'; c.fillRect(0, 0, w, h); grain(c, w, h, 300, '120,90,50', 0.08); const o = Object.assign(document.createElement('canvas'), { width: 372, height: 372 }), q = o.getContext('2d'); d(q, 372, 372); c.drawImage(o, 24, 24); c.fillStyle = 'rgba(240,190,110,0.14)'; c.fillRect(24, 24, 372, 372); }));
const pola = (i, s = 0.15, parent = scene) => { const g = new THREE.Group(); parent.add(g); add(new THREE.BoxGeometry(s, s * 1.19, 0.0025), mat(0xfdf8ec, 0.7), 0, 0, 0, g); add(new THREE.PlaneGeometry(s * 0.995, s * 1.185), mat(0xffffff, 0.55, 0, { map: polaTex[i % 5] }), 0, 0, 0.0016, g, false).receiveShadow = true; return g; };
// Sam's picture, framed, on the living-room shelf (only after the talk)
const samFrame = new THREE.Group(); samFrame.position.set(0.12, 1.62, -3.22); homeG.add(samFrame); add(rbox(0.34, 0.36, 0.03, 0.01), mat(0x7a4a2a, 0.6), 0, 0, 0, samFrame); add(new THREE.PlaneGeometry(0.28, 0.3), new THREE.MeshBasicMaterial({ map: canvasTex(372, 398, (c, w, h) => PIX[0](c, w, h)), color: new THREE.Color(0.66, 0.62, 0.56) }), 0, 0, 0.017, samFrame, false);

// ---------- the shoebox ----------
const BX = { x: 0.02, z: TB.z + 0.12, w: 0.42, h: 0.15, d: 0.27 }, box = new THREE.Group(); kitG.add(box);
const cardM = mat(0xc07a4c, 0.9), inM = mat(0xe8cfa8, 0.95);
{ const { w, h, d } = BX; add(rbox(w, 0.01, d, 0.004), inM, 0, 0.005, 0, box); for (const s of [-1, 1]) { add(rbox(0.012, h, d, 0.004), cardM, s * w / 2, h / 2, 0, box); add(rbox(w, h, 0.012, 0.004), cardM, 0, h / 2, s * d / 2, box); }
  sign(box, 0.3, 0.1, 384, (c, ww, hh) => { rr(c, 4, 4, ww - 8, hh - 8, 16, '#fdf4e0'); txt(c, 'Sam', ww / 2, hh / 2 + 4, 84, '#8a4a2a', 800); }, 0, h * 0.5, d / 2 + 0.0075); }
const lid = new THREE.Group(); kitG.add(lid); { const { w, d } = BX; add(rbox(w + 0.03, 0.045, d + 0.03, 0.008), mat(0xa8623a, 0.9), 0, 0, 0, lid); }
const inBox = Array.from({ length: 7 }, (_, i) => pola(i, 0.17, box));
const onTable = [[0, 0.0, 0.02, 0.03, 0.2], [1, -0.21, -0.04, 0.22, 0.15], [2, 0.22, -0.06, -0.2, 0.15], [3, -0.17, 0.17, -0.12, 0.14], [4, 0.2, 0.15, 0.14, 0.15], [1, 0.42, 0.02, 0.5, 0.14], [2, -0.42, 0.06, -0.4, 0.14]].map(([i, x, z, r, s], k) => { const p = pola(i, s, kitG); p.position.set(x, TB.y + 0.003 + (7 - k) * 0.0012, TB.z + 0.05 + z); p.rotation.set(-Math.PI / 2, 0, r); return p; });

// ---------- props that act ----------
const held = makeRing(0.05); scene.add(held);
const rb = new THREE.Group(), rbLid = new THREE.Group(); scene.add(rb); { const v = mat(0x2a2f6a, 0.75), cu = mat(0xf8f0e4, 0.9); add(rbox(0.15, 0.065, 0.13, 0.018), v, 0, 0.0325, 0, rb); add(rbox(0.125, 0.02, 0.105, 0.008), cu, 0, 0.066, 0, rb); rbLid.position.set(0, 0.07, -0.062); rb.add(rbLid); add(rbox(0.15, 0.05, 0.13, 0.018), v, 0, 0.025, 0.062, rbLid); add(rbox(0.12, 0.008, 0.1, 0.004), cu, 0, 0.0, 0.062, rbLid); add(rbox(0.03, 0.012, 0.006, 0.002), goldM, 0, 0.012, 0.128, rbLid); const r = makeRing(0.034); r.position.set(0, 0.09, 0.0); rb.add(r); rb.userData.ring = r; }

// the phone: a plain chat app of our own
const phCv = Object.assign(document.createElement('canvas'), { width: 540, height: 1080 }), ph = phCv.getContext('2d'), phTex = new THREE.CanvasTexture(phCv); phTex.colorSpace = THREE.SRGBColorSpace; phTex.anisotropy = 8;
const phone = new THREE.Group(); scene.add(phone); phone.visible = false; add(rbox(0.158, 0.31, 0.014, 0.007), mat(0x1c1d24, 0.3, 0.5), 0, 0, 0, phone); add(new THREE.PlaneGeometry(0.146, 0.292), new THREE.MeshBasicMaterial({ map: phTex, color: new THREE.Color(0.84, 0.84, 0.86) }), 0, 0, 0.0075, phone, false);
{ const skin = mat(0xf8f5ef, 0.8), ink = mat(0x141110, 0.9); add(new THREE.SphereGeometry(0.052, 24, 18), skin, 0.045, -0.165, -0.035, phone); add(new THREE.CapsuleGeometry(0.0085, 0.4, 6, 12), ink, 0.13, -0.37, -0.05, phone).rotation.z = 0.36; add(new THREE.CapsuleGeometry(0.017, 0.055, 8, 14), skin, 0.074, -0.12, 0.012, phone).rotation.z = 0.5; for (let i = 0; i < 3; i++) add(new THREE.CapsuleGeometry(0.014, 0.03, 8, 12), skin, -0.082, -0.05 - i * 0.034, 0.002, phone).rotation.z = Math.PI / 2; }
let phKey = '';
const face = (c, m, x, y, r, col) => { c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = col; c.fill(); c.clip(); c.drawImage(m, 60, 30, 392, 392, x - r, y - r * 0.92, r * 2, r * 2); c.restore(); };
const inviteArt = (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8b05a'; c.lineWidth = w * 0.012; c.strokeRect(w * 0.05, h * 0.04, w * 0.9, h * 0.92); for (const [x, y] of [[0.1, 0.09], [0.9, 0.09], [0.1, 0.91], [0.9, 0.91]]) for (let i = 0; i < 7; i++) { c.fillStyle = i ? ['#f6a5bd', '#f7c9b0', '#7fae6a'][i % 3] : '#e8809c'; c.beginPath(); c.arc(w * x + Math.cos(i) * w * 0.05 * (i ? 1 : 0), h * y + Math.sin(i) * w * 0.05 * (i ? 1 : 0), w * 0.034, 0, 7); c.fill(); } const f = (s, y, z, col, st = 'italic 700') => { c.font = `${st} ${w * z}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, w / 2, h * y); }; f('You are invited', 0.24, 0.092, '#8a5a3a'); f('to the', 0.33, 0.06, '#a07a5a'); f('Wedding', 0.45, 0.17, '#c8506a'); f('\u2665', 0.6, 0.14, '#e8809c', '700'); f('Bring the family', 0.75, 0.076, '#8a5a3a'); };
const wrap = (c, s, w) => { const o = ['']; for (const x of s.split(' ')) { const q = o.at(-1) ? o.at(-1) + ' ' + x : x; if (c.measureText(q).width > w && o.at(-1)) o.push(x); else o[o.length - 1] = q; } return o; };
// scr = { mode, items: [[time, side, text | '#bars' | '#dots' | '#card', until]], ... }
function drawPhone(t, scr) {
  const c = ph, m = scr.mode, ks = (scr.items || []).map((i) => (t < i[0] || t > (i[3] ?? 99) ? 0 : Math.round(30 * seg(t, i[0], i[0] + 0.2)))), dots = Math.floor(t * 5) % 3;
  const st = scr.stamp ? Math.round(30 * seg(t, scr.stamp, scr.stamp + 0.16)) : 0, dr = m === 'draft' ? Math.round(scr.text.length * (seg(t, scr.in[0], scr.in[1]) - seg(t, scr.out[0], scr.out[1]))) : 0, gone = m === 'people' ? scr.gone.map((g) => Math.round(20 * seg(t, g, g + 0.24))) : [], cur = m === 'draft' ? Math.floor(t * 3) % 2 : 0;
  const k = [m, ks, dots, st, dr, gone, cur, scr.items?.[0]?.[0]].join('|'); if (k === phKey) return; phKey = k;
  if (m === 'lock') { const q = c.createLinearGradient(0, 0, 540, 1080); q.addColorStop(0, '#2f5f68'); q.addColorStop(1, '#d88a6a'); c.fillStyle = q; c.fillRect(0, 0, 540, 1080); txt(c, '3:42', 270, 210, 150, '#fff', 800); txt(c, 'Saturday', 270, 320, 44, 'rgba(255,255,255,0.85)', 800); rr(c, 200, 22, 140, 34, 17, '#111');
    const z = ks[0] / 30; if (z > 0) { c.save(); c.translate(270, 510); c.scale(backOut(z), backOut(z)); rr(c, -250, -125, 500, 250, 40, 'rgba(255,255,255,0.96)'); face(c, M.bro, -180, -50, 50, '#a8c0b0'); txt(c, 'NEW MESSAGE', -112, -76, 36, '#2f7f78', 900, 'left'); txt(c, 'from a stranger', -112, -28, 36, '#5a6070', 800, 'left'); txt(c, 'You don\u2019t know me, but\u2026', 0, 62, 36, '#20222a', 800); c.restore(); } phTex.needsUpdate = true; return; }
  c.fillStyle = '#f4efe6'; c.fillRect(0, 0, 540, 1080); rr(c, 0, 0, 540, 176, 0, '#2f6f72'); rr(c, 200, 18, 140, 30, 15, '#111');
  if (m === 'people') { txt(c, 'CONTACTS', 270, 116, 58, '#fff'); scr.names.forEach(([n, col], i) => { const g = (gone[i] || 0) / 20, y = 246 + i * 104; c.save(); c.globalAlpha = 1 - g; c.translate(-560 * g * g, 0); rr(c, 24, y - 44, 492, 90, 26, '#fff'); c.fillStyle = col; c.beginPath(); c.arc(78, y, 33, 0, 7); c.fill(); txt(c, n[0], 78, y + 2, 38, '#fff'); txt(c, n, 134, y + 2, 42, '#2a2c34', 800, 'left'); c.restore(); }); phTex.needsUpdate = true; return; }
  face(c, m === 'draft' ? M.him : M.bro, 74, 112, 44, '#cfe0d4'); txt(c, m === 'draft' ? 'Him \u2665' : 'Unknown', 138, 94, 42, '#fff', 900, 'left'); txt(c, m === 'draft' ? 'online' : 'not in your contacts', 138, 138, 27, 'rgba(255,255,255,0.8)', 800, 'left');
  if (m === 'draft') { rr(c, 30, 250, 330, 84, 34, '#fff'); txt(c, 'Love you!', 62, 293, 42, '#2a2c34', 800, 'left'); rr(c, 24, 420, 492, 330, 40, '#fff'); c.lineWidth = 6; c.strokeStyle = '#2f6f72'; c.stroke(); c.font = '800 50px Montserrat'; const s = scr.text.slice(0, dr), L = wrap(c, s, 420); L.forEach((l, i) => txt(c, l, 60, 488 + i * 66, 50, '#2a2c34', 800, 'left')); if (cur) { c.font = '800 50px Montserrat'; const lw = c.measureText(L.at(-1)).width; c.fillStyle = '#2f6f72'; c.fillRect(64 + lw, 462 + (L.length - 1) * 66, 6, 54); } if (!s) txt(c, 'Message\u2026', 78, 488, 50, '#b8b2a6', 800, 'left'); phTex.needsUpdate = true; return; }
  let y = 206; c.font = '800 42px Montserrat';
  const H1 = scr.items.map((i) => (i[2] === '#card' ? 330 : i[2] === '#dots' ? 84 : i[2] === '#bars' ? 190 : 42 + wrap(c, i[2], 360).length * 52)); let tot = 0; scr.items.forEach((i, n) => { if (ks[n]) tot += H1[n] + 18; }); y -= Math.max(0, tot - (scr.room ?? 640));
  c.save(); c.beginPath(); c.rect(0, 176, 540, 904); c.clip();
  scr.items.forEach(([, side, s], n) => { const z = ks[n] / 30; if (!z) return; const h = H1[n], me = side === 'R', L = s[0] === '#' ? [] : (c.font = '800 42px Montserrat', wrap(c, s, 360)), w = s === '#card' ? 250 : s === '#dots' ? 160 : s === '#bars' ? 420 : 60 + Math.max(...L.map((l) => c.measureText(l).width)), x = me ? 516 - w : 24;
    c.save(); c.translate(me ? 516 : 24, y + h); c.scale(backOut(z), backOut(z)); c.translate(-(me ? 516 : 24), -(y + h)); if (s === '#card') { c.save(); c.beginPath(); c.roundRect(x, y, w, h, 20); c.clip(); c.translate(x, y); inviteArt(c, w, h); c.restore(); } else { rr(c, x, y, w, h, 34, me ? '#2f8f7f' : '#ffffff'); if (s === '#dots') for (let i = 0; i < 3; i++) { c.fillStyle = i === dots ? '#5a6070' : '#c0c4cc'; c.beginPath(); c.arc(x + 44 + i * 36, y + 42, 12, 0, 7); c.fill(); } else if (s === '#bars') for (let i = 0; i < 4; i++) rr(c, x + 30, y + 26 + i * 38, [350, 310, 356, 190][i], 20, 10, '#b4b9c4'); else L.forEach((l, i) => txt(c, l, x + 30, y + 48 + i * 52, 42, me ? '#fff' : '#22242c', 800, 'left')); } c.restore(); y += h + 18; }); c.restore();
  if (st) { const z = 1 + 1.2 * (1 - st / 30); c.save(); c.translate(270, 560); c.rotate(-0.16); c.scale(z, z); c.globalAlpha = Math.min(1, st / 10); rr(c, -212, -68, 424, 136, 24, 'rgba(255,240,236,0.94)'); c.lineWidth = 14; c.strokeStyle = '#d02a34'; c.stroke(); txt(c, 'BLOCKED', 0, 5, 78, '#d02a34'); c.restore(); } phTex.needsUpdate = true; }

// the big card (macro): the family portrait, the calendar
const ezCv = Object.assign(document.createElement('canvas'), { width: 1000, height: 1300 }), ez = ezCv.getContext('2d'), ezTex = new THREE.CanvasTexture(ezCv); ezTex.colorSpace = THREE.SRGBColorSpace; ezTex.anisotropy = 8; let ezK = '';
const EZ = V(0, 1.22, -1.2), easel = new THREE.Group(); easel.position.copy(EZ); scene.add(easel); easel.visible = false;
add(rbox(0.87, 1.11, 0.03, 0.01), goldD, 0, 0, -0.02, easel); add(new THREE.PlaneGeometry(0.8, 1.04), mat(0xffffff, 0.8, 0, { map: ezTex }), 0, 0, 0.001, easel).castShadow = false;
const shadowOf = (m, col) => { const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), c = cv.getContext('2d'); c.drawImage(m, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = col; c.fillRect(0, 0, CW, CH); return cv; };
const shEx = shadowOf(M.ex, '#33262a'), shSam = shadowOf(M.samG, '#33262a');
function drawFamily(a, b, d) { const k = 'f' + [a, b, d].map((v) => Math.round(v * 30)).join(); if (k === ezK) return; ezK = k; const c = ez; scenery(c, 0, 0, 1000, 1300, '#e8b888', '#f6dcb4', '#a8845a'); pic(c, M.her, 500 + 190 * a, 200, 1500); if (a > 0) { c.globalAlpha = Math.min(1, a * 2); pic(c, shEx, 270, 190 + 160 * (1 - backOut(a)), 1540); c.globalAlpha = 1; txt(c, '?', 270, 470, 210 * backOut(a), '#ffd21f'); } if (b > 0) { c.globalAlpha = Math.min(1, b * 2); pic(c, shSam, 480, 580 + 160 * (1 - backOut(b)), 1000); c.globalAlpha = 1; txt(c, '?', 480, 766, 150 * backOut(b), '#ffd21f'); } void d; ezTex.needsUpdate = true; }
function drawMonth(n) { const k = 'm' + n; if (k === ezK) return; ezK = k; const c = ez; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 1000, 1300); c.fillStyle = '#2f6f72'; c.fillRect(0, 0, 1000, 320); txt(c, 'MONTH', 500, 172, 170, '#fff'); txt(c, String(n), 500, 600, 480, n === 18 ? '#c8303a' : '#2a2024'); c.lineWidth = 5; c.strokeStyle = '#e4d8c4'; for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) c.strokeRect(80 + j * 120, 900 + i * 90, 120, 90); c.fillStyle = '#e8809c'; for (let i = 0; i < 6; i++) txt(c, '\u2665', 140 + 120 * Math.floor(7 * hash(n * 7 + i)), 948 + 90 * Math.floor(4 * hash(n * 3 + i * 5)), 62, '#e8809c'); ezTex.needsUpdate = true; }
// the first wedding's photograph, in two halves
const tear = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.copy(EZ); scene.add(g); g.visible = false; const jag = Array.from({ length: 15 }, (_, i) => [500 + 46 * (hash(i * 3 + 2) - 0.5) * 2, i * 1300 / 14]);
  const m = canvasTex(1000, 1300, (c) => { c.save(); c.beginPath(); c.moveTo(s < 0 ? 0 : 1000, 0); jag.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(s < 0 ? 0 : 1000, 1300); c.closePath(); c.clip(); c.fillStyle = '#fdf8ec'; c.fillRect(0, 0, 1000, 1300); c.save(); c.beginPath(); c.rect(50, 50, 900, 1080); c.clip(); scenery(c, 50, 50, 900, 1080, '#a8c8d8', '#f4e4cc', '#9aae72'); for (let i = 0; i < 40; i++) { const a = Math.PI * i / 39; c.fillStyle = ['#f6a5bd', '#fff4ee', '#7fae6a', '#e8809c'][i % 4]; c.beginPath(); c.arc(500 - Math.cos(a) * 390, 560 - Math.sin(a) * 430, 40 + 16 * hash(i), 0, 7); c.fill(); } pic(c, M.ex, 300, 220, 1420); pic(c, M.bride, 690, 230, 1420); c.restore(); txt(c, 'our wedding day', 500, 1216, 74, '#8a6a4a', 800); c.fillStyle = 'rgba(220,170,100,0.12)'; c.fillRect(0, 0, 1000, 1300); c.restore(); });
  const p = add(new THREE.PlaneGeometry(0.8, 1.04), mat(0xffffff, 0.8, 0, { map: m, alphaTest: 0.5, side: THREE.DoubleSide }), 0, 0.52, 0, g); p.castShadow = p.receiveShadow = false; g.position.y = EZ.y - 0.52; return g; });
// the invitation, sliding out of its envelope
const env = new THREE.Group(); env.position.copy(EZ); scene.add(env); env.visible = false; add(new THREE.PlaneGeometry(0.86, 0.6), mat(0xd8a08a, 0.9), 0, -0.2, -0.02, env); const invCard = add(new THREE.PlaneGeometry(0.74, 0.96), mat(0xffffff, 0.8, 0, { map: canvasTex(1000, 1300, inviteArt) }), 0, 0, 0, env);
{ const m = mat(0xffffff, 0.9, 0, { alphaTest: 0.5, map: canvasTex(1000, 700, (c, w, h) => { c.fillStyle = '#eab8a0'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w / 2, h * 0.56); c.lineTo(w, 0); c.lineTo(w, h); c.lineTo(0, h); c.fill(); c.strokeStyle = '#c88870'; c.lineWidth = 8; c.beginPath(); c.moveTo(0, h); c.lineTo(w * 0.42, h * 0.47); c.moveTo(w, h); c.lineTo(w * 0.58, h * 0.47); c.moveTo(0, 0); c.lineTo(w / 2, h * 0.56); c.lineTo(w, 0); c.stroke(); }) }); add(new THREE.PlaneGeometry(0.86, 0.6), m, 0, -0.2, 0.02, env); }
// thought clouds: baby names, and the words that would not come
const cloud = (w, h, px, draw) => { const m = add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.3, color: new THREE.Color(0.93, 0.92, 0.9), map: canvasTex(px, Math.round(px * h / w), draw) }), 0, 0, 0, scene, false); m.visible = false; return m; };
const names = cloud(0.86, 0.62, 900, (c, w, h) => { rr(c, 12, 12, w - 24, h - 24, 90, '#fffaf0'); c.lineWidth = 14; c.strokeStyle = '#141110'; c.stroke(); txt(c, 'BABY NAMES', w / 2, 106, 92, '#c8506a'); }), nameT = ['Emma', 'Leo', 'Lily'].map((s, i) => cloud(0.6, 0.14, 640, (c, w, h) => { txt(c, s, w / 2, h / 2, 118, ['#d8803a', '#2f7f86', '#8a5aa8'][i]); }));
const bub = cloud(0.5, 0.3, 700, (c, w, h) => { c.beginPath(); c.roundRect(14, 14, w - 28, h - 90, 90); c.fillStyle = '#fffaf0'; c.fill(); c.lineWidth = 16; c.strokeStyle = '#141110'; c.stroke(); c.beginPath(); c.moveTo(w * 0.55, h - 84); c.lineTo(w * 0.62, h - 14); c.lineTo(w * 0.7, h - 84); c.fill(); c.stroke(); c.fillStyle = '#fffaf0'; c.fillRect(w * 0.55, h - 100, w * 0.15, 18); }), bubD = [0, 1, 2].map(() => add(new THREE.CircleGeometry(0.026, 24), new THREE.MeshBasicMaterial({ color: 0x3a3a44 }), 0, 0, 0, scene, false));
// hearts, glints, question marks, leaves, light puffs
const heartTex = canvasTex(128, 128, (c) => { c.font = '900 130px Montserrat, serif'; c.beginPath(); c.moveTo(64, 112); c.bezierCurveTo(-20, 56, 18, 4, 64, 38); c.bezierCurveTo(110, 4, 148, 56, 64, 112); c.fillStyle = '#f0607a'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#141110'; c.stroke(); });
const hearts = Array.from({ length: 12 }, () => { const m = add(new THREE.PlaneGeometry(0.14, 0.14), new THREE.MeshBasicMaterial({ map: heartTex, alphaTest: 0.4 }), 0, 0, 0, scene, false); m.visible = false; return m; });
const starTex = canvasTex(128, 128, (c) => { c.translate(64, 64); c.fillStyle = '#fff6c0'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 9 : 60; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); });
const stars = Array.from({ length: 10 }, () => { const m = add(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshBasicMaterial({ map: starTex, alphaTest: 0.4, color: new THREE.Color(1.7, 1.5, 1.0) }), 0, 0, 0, scene, false); m.visible = false; return m; });
const glint = add(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: starTex, alphaTest: 0.3, color: new THREE.Color(1.5, 1.45, 1.3) }), 0, 0, 0, scene, false); glint.visible = false;
const steamTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
const puffs = Array.from({ length: 6 }, () => { const m = add(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshBasicMaterial({ map: steamTex, transparent: true, depthWrite: false }), 0, 0, 0, scene, false); m.visible = false; return m; });
const qTex = canvasTex(128, 160, (c) => { c.font = '900 150px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 20; c.strokeStyle = '#141110'; c.strokeText('?', 64, 86); c.fillStyle = '#ffd21f'; c.fillText('?', 64, 86); });
const qMarks = Array.from({ length: 5 }, () => { const m = add(new THREE.PlaneGeometry(0.2, 0.25), new THREE.MeshBasicMaterial({ map: qTex, alphaTest: 0.4 }), 0, 0, 0, scene, false); m.visible = false; return m; });
const leaves = Array.from({ length: 26 }, (_, i) => { const m = add(new THREE.CircleGeometry(0.03, 5), mat([0xd8803a, 0xe8b04a, 0xb8583a][i % 3], 0.8, 0, { side: THREE.DoubleSide }), 0, 0, 0, scene, false); m.visible = false; return m; });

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
const lamp = new THREE.PointLight(0xffb060, 0, 7, 1.5); scene.add(lamp);
// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const WORDS = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'].map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const PH = [0.0, 1.12, -0.72], phCam = (za, zb, dx = 0.03, dy = 0.02) => mv([-dx * 1.5, 1.1 + dy, PH[2] + za], [dx, 1.09, PH[2] + zb], [0, 1.065, PH[2]], 40, PH, 0.006);
const SIT = -0.13, KZ = -2.2;      // seated behind the kitchen table
const kit2 = (a, b, dx = 0.1, y = 1.2) => mv([-dx, y + 0.06, a], [dx * 0.6, y, b], [0, 0.86, KZ + 0.2], 42, [0, 1.0, KZ]);
const GONE = [39.62, 39.86, 40.1, 40.34, 40.58, 40.82];
const swX = (amp, ph = 0) => ({ z: (tl, t) => SW.z + SW.L * Math.sin(swA(t, amp, ph)) + 0.03, y: (tl, t) => SW.y - SW.L * Math.cos(swA(t, amp, ph)) - 0.31 });
const SA = swX(0.36, 0.3);

const SHOTS = [
  // ================= HOOK
  // "I was shopping for an engagement ring"
  S(0, 'shop', null, mv([0.12, 1.12, -0.42], [-0.02, 1.2, 0.0], [0.07, 1.07, Z0], 44, [0.1, 1.0, -1.9], 0.006, [0.0, 1.05, Z0]), [P('him', -0.12, (tl, t) => ({ expr: 'grin', gaze: 0.7, gazeY: 0.5, arms: 'show' })), P('jewel', 0.8, { expr: 'soft', gaze: -1, arms: 'clap' }, -2.65)], { held: [0.24, 0.99, Z0 + 0.06, 1.7], glint: [0.24, 1.13, Z0 + 0.1, -0.2] }),
  // "when a stranger messaged me"
  S(1.54, 'shop', 'push', phCam(0.86, 0.62), [P('jewel', 0.75, { expr: 'neutral', gaze: -1 }, -2.65)], { phone: { mode: 'lock', items: [[2.12, 'L', '']] }, buzz: 2.12 }),
  // "and revealed that my girlfriend had been"
  S(2.86, 'shop', 'pull', on(-0.05, Z0, HA, 1.85, 1.35, 0.1, 36), [P('him', -0.05, (tl, t) => ({ expr: t < 3.3 ? 'confused' : 'shock', gaze: 0, gazeY: 1, arms: 'hold', prop: 'phone' })), P('jewel', 0.85, { expr: 'awkward', gaze: -1, arms: 'cover' }, -2.65)]),
  // "hiding an entire family from me."
  S(4.42, 'home', 'zoom', mv([-0.1, 1.3, 1.05], [0.05, 1.24, 0.72], [0, 1.12, -1.2], 44, [0, 1.2, -1.2], 0.004), [], { easel: (t) => drawFamily(seg(t, 4.92, 5.16), seg(t, 5.3, 5.54), 0), dim: 0.72 }),
  // ================= BUILD: the life he thought he had
  // "We had been dating for a year and a half,"
  S(6.42, 'park', 'pull', mv([-1.0, 1.3, 1.0], [-0.1, 1.24, 0.75], [-0.75, 1.02, Z0], 46, [-0.3, 1.1, Z0], 0.005, [0.02, 1.02, Z0]), [P('himH', (tl) => -0.95 + tl * 0.44, (tl) => ({ expr: 'laugh', gaze: 1, walk: true, arms: 'reachR', bob: true })), P('her', (tl) => -0.4 + tl * 0.44, () => ({ expr: 'laugh', gaze: -1, arms: 'reachL', bob: true, walk: true }))], { hearts: [6.7, 0.0, 1.5, -1.9, 6.7] }),
  // "and I genuinely thought she was the woman"
  S(8.2, 'park', 'push', on(0.3, Z0, HA, 1.9, 1.4, 0.1, 34), [P('her', 0.3, (tl, t) => ({ expr: 'laugh', gaze: -0.8, arms: t > 9.2 ? 'heart2' : 'hold' })), P('himH', -0.62, { expr: 'peace', gaze: 1, arms: 'heart' })], { leaf: 1 }),
  // "I wanted to spend the rest of my life with."
  S(9.76, 'park', 'pull', mv([0.24, 1.22, 0.25], [-0.02, 1.17, -0.1], [-0.02, 1.04, Z0], 42, [0, 1.1, Z0]), [P('himH', -0.21, (tl, t) => ({ expr: 'peace', gaze: 1, arms: 'hugR' })), P('her', 0.2, { expr: 'peace', gaze: -1, arms: 'hugL' }, Z0 + 0.03)], { hearts: [10.3, 0.0, 1.35, -1.9, 10.3], leaf: 1 }),
  // "We talked about our future constantly."
  S(11.68, 'home', 'pull', mv([-0.24, 1.36, 0.75], [0.1, 1.26, 0.35], [0, 1.04, Z0], 45, [0, 1.1, Z0]), [P('himH', -0.38, (tl, t) => ({ expr: 'grin', gaze: 1, talk: true, arms: t > 12.4 ? 'up' : 'give' })), P('her', 0.38, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: 'clap', bob: true }))]),
  // "We even discussed baby names,"  - and for a second her smile slips
  S(13.48, 'home', 'push', mv([-0.16, 1.4, 0.35], [0.06, 1.36, 0.1], [0, 1.28, Z0], 46, [0, 1.2, Z0]), [P('himH', -0.4, (tl, t) => ({ expr: 'grin', gaze: 0.6, gazeY: -1, arms: 'mug' })), P('her', 0.38, (tl, t) => ({ expr: t < 14.2 ? 'soft' : 'sad', gaze: -0.5, gazeY: t < 14.2 ? -0.8 : 0.9, arms: t < 14.2 ? 'hold' : 'heart' }))], { names: 13.62 }),
  // "getting a house"
  S(14.9, 'house', 'whip 1', mv([0.3, 1.3, 1.3], [0.12, 1.3, 1.0], [0.1, 1.22, -2.6], 48, [0, 1.1, -2.0]), [P('himH', -0.34, { expr: 'laugh', gaze: 1, arms: 'up', bob: true }), P('her', 0.36, { expr: 'laugh', gaze: -1, arms: 'up', bob: true })]),
  // "and eventually building a family together."  - chalk outlines of the children they imagine
  S(15.74, 'house', 'pull', mv([-0.18, 1.3, 1.1], [0.1, 1.2, 1.35], [0, 1.0, -2.0], 48, [0, 1.0, -1.9]), [P('himH', -0.21, { expr: 'peace', gaze: 1, arms: 'hugR' }), P('her', 0.2, (tl, t) => ({ expr: t > 17.0 ? 'soft' : 'peace', gaze: t > 16.8 ? 1 : -1, gazeY: t > 16.8 ? 1 : 0, arms: 'hugL' }), Z0 + 0.03)], { kids: [16.2, 16.6] }),
  // "Then, one day,"
  S(17.56, 'shop', 'whip -1', mv([-0.2, 1.36, 0.45], [0.03, 1.26, 0.05], [0.12, 1.04, Z0], 45, [0, 1.1, Z0]), [P('him', -0.1, (tl, t) => ({ expr: t > 18.3 ? 'full0' : 'grin', gaze: t > 18.3 ? 0 : 0.5, gazeY: 0.6, arms: 'show' })), P('jewel', 0.8, { expr: 'soft', gaze: -1, arms: 'give' }, -2.65)], { held: [0.26, 0.99, Z0 + 0.06, 1.7], glint: [0.26, 1.13, Z0 + 0.1, 17.6] }),
  // "I received a Facebook message"
  S(18.64, 'shop', 'push', phCam(0.8, 0.64), [], { phone: { mode: 'lock', items: [[18.95, 'L', '']] }, buzz: 18.95 }),
  // "from a man claiming to be her brother-in-law."
  S(20.02, 'shop', 'push', phCam(0.62, 0.52, 0.035), [], { phone: { mode: 'chat', items: [[20.2, 'L', 'Hi. You don\u2019t know me.'], [21.0, 'L', 'I\u2019m her brother-in-law.']] } }),
  // "He asked me to pass along a wedding invitation"
  S(21.94, 'shop', 'pull', mv([-0.12, 1.34, 1.1], [0.05, 1.28, 0.8], [0, 1.16, -1.2], 44, [0, 1.2, -1.2], 0.004), [], { env: [22.3, 23.1] }),
  // "because my girlfriend had apparently blocked him."
  S(23.66, 'shop', 'push', phCam(0.74, 0.54, 0.03), [], { phone: { mode: 'chat', stamp: 25.4, items: [[0, 'L', '#card'], [24.1, 'L', 'She blocked me.']] }, shakeAt: 25.44 }),
  // "I asked who he was talking about,"
  S(26.12, 'shop', 'pull', on(-0.05, Z0, HA + 0.06, 2.5, 2.05, 0.1, 36), [P('him', -0.05, (tl, t) => ({ expr: 'confused', gaze: 0, gazeY: 0.9, arms: 'hold', prop: 'phone', sweat: t > 26.9 })), P('jewel', 0.85, { expr: 'awkward', gaze: -1, arms: 'shrug' }, -2.65)], { qs: 26.5 }),
  // "and that's when everything came out."
  S(27.52, 'shop', 'push', phCam(0.7, 0.5, 0.03), [], { phone: { mode: 'chat', room: 590, items: [[0, 'R', 'Who are you talking about?'], [27.6, 'L', '#dots', 28.14], [28.16, 'L', '#bars'], [28.52, 'L', '#bars'], [28.84, 'L', '#bars'], [29.08, 'L', '#bars']] } }),
  // ================= EXPLANATION: who she was before
  // "My girlfriend had actually been married before."
  S(29.42, 'home', 'soft push', mv([-0.14, 1.32, 1.05], [0.05, 1.25, 0.72], [0, 1.12, -1.2], 44, [0, 1.2, -1.2], 0.004), [], { tear: 0, dim: 0.8 }),
  // "She also had a little boy"
  S(31.7, 'park', 'soft pull', mv([-0.62, 1.1, -0.62], [-0.2, 1.06, -0.4], [0.1, 0.98, -2.7], 47, [0, 0.9, -2.5]), [['sam', 0, SA.z, { expr: 'laugh', arms: 'up', sit: true }, SA.y], P('herM', 0.42, (tl, t) => ({ expr: 'laugh', gaze: -0.8, gazeY: 0.6, arms: 'reachL', bob: true }), -3.3)], { swing: [0.36, 0.3], mood: 'memory', leaf: 1 }),
  // "named Sam,"
  S(32.88, 'park', 'soft push', mv([-0.12, 0.84, -0.45], [0.03, 0.82, -0.78], [0, 0.76, -2.0], 38, [0, 0.75, -2.0]), [P('sam', 0, (tl, t) => ({ expr: t > 33.3 ? 'grin' : 'laugh', arms: 'wave', gaze: 0 }), -2.0)], { mood: 'memory', leaf: 1, noSwing: true }),
  // "but her son had died in a traffic accident years earlier."  - only the swing is left
  S(33.78, 'park', 'soft pull', mv([-0.42, 1.02, -0.3], [0.1, 1.1, 0.35], [0, 0.95, -2.7], 44, [0, 0.7, -2.7]), [], { swing: [0, 0], swingFade: [33.78, 0.3], mood: 'dusk', leaf: 1 }),
  // (quiet)  - his shoes, by the door
  S(36.02, 'hall', 'soft push', mv([0.42, 0.86, -0.75], [0.58, 0.6, -1.65], [SH.x + 0.04, 0.34, SH.z - 0.2], 47, [SH.x, 0.1, SH.z], 0.006, [SH.x, 0.04, SH.z]), [], { rain: 1 }),
  // "After that, her marriage collapsed,"
  S(37.62, 'home', 'soft pull', mv([0.1, 1.26, 0.75], [-0.04, 1.3, 1.0], [0, 1.12, -1.2], 45, [0, 1.2, -1.2], 0.004), [], { tear: 38.62, dim: 0.62 }),
  // "and she cut contact with almost everyone"
  S(39.42, 'hall', 'soft push', phCam(0.72, 0.6, 0.03), [], { phone: { mode: 'people', gone: GONE, names: [['Grandma Jo', '#c8708a'], ['Daniel', '#5f8fa8'], ['Aunt Rose', '#b8803a'], ['Lisa', '#7a6aa8'], ['Mark', '#5f8f6a'], ['The Millers', '#a8604a'], ['Mum', '#2f7f78']] }, rain: 1 }),
  // "from that part of her life."  - alone
  S(41.02, 'hall', 'soft pull', mv([-0.1, 1.2, -0.75], [-0.02, 1.24, 0.35], [-0.3, 1.04, -2.6], 45, [-0.4, 1.1, -2.6]), [P('herM', -0.42, { expr: 'weep', arms: 'cross', gaze: -0.6, tear: 1 }, -2.6)], { rain: 1 }),
  // "I felt completely blindsided."  - the floor drops away
  S(42.32, 'shop', 'whip 1', { ...mv([0.0, 1.2, 0.75], [0.0, 1.19, -0.62], [0, 1.08, Z0], 26, [0, 1.15, Z0]), fovB: 56 }, [P('him', 0, (tl, t) => ({ expr: t > 43.2 ? 'shock' : 'full0', gaze: 0, arms: t > 43.2 ? 'cheeks' : 'down', sweat: true }))], {}),
  // "How could I have dated someone for eighteen months"
  S(44.16, 'home', 'pull', mv([-0.14, 1.3, 1.05], [0.04, 1.25, 0.7], [0, 1.1, -1.2], 43, [0, 1.2, -1.2], 0.004), [], { easel: (t) => drawMonth(1 + flip(t, 44.4, 0.072, 18)), flipY: [44.4, 0.072, 18] }),
  // "without knowing something this important?"  - the ring box snaps shut
  S(46.2, 'shop', 'push', mv([-0.16, 1.2, 0.0], [0.02, 1.06, -0.45], [0, 0.98, -1.7], 42, [0, 0.83, -1.36], 0.004), [P('him', 0, { expr: 'sad', gaze: 0, gazeY: 1, arms: 'down' }, -2.05)], { rbox: [0, 0.76, -1.36, 1.35, (t) => 1.75 * (1 - easeInOut(seg(t, 47.28, 47.46)))] }),
  // "The next day,"
  S(48.14, 'home', 'pull', mv([0.3, 1.36, 1.0], [0.02, 1.28, 0.6], [0, 1.04, Z0], 46, [0, 1.1, Z0]), [P('himK', -0.44, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'hold', prop: 'phone' })), P('herK', 0.46, (tl, t) => ({ expr: t > 48.9 ? 'full0' : 'soft', gaze: -1, arms: 'down' }))]),
  // "I finally confronted her."
  S(49.2, 'home', 'push', on(0.46, Z0, HA, 1.85, 1.4, 0.08, 34), [P('herK', 0.46, (tl, t) => ({ expr: t > 49.62 ? 'teary' : 'full0', gaze: t > 49.8 ? 0 : -0.8, gazeY: t > 49.8 ? 1 : 0, arms: t > 49.62 ? 'heart' : 'down' })), P('himK', -0.42, { expr: 'sad', gaze: 1, arms: 'hold', prop: 'phone' })]),
  // "She brought out a shoebox"
  S(50.36, 'kit', 'soft pull', mv([-0.2, 1.4, 0.35], [0.06, 1.28, 0.0], [0, 0.95, KZ + 0.2], 44, [0, 1.0, KZ]), [P('himK', -0.45, (tl, t) => ({ expr: 'full0', gaze: 0.8, gazeY: 0.8, arms: 'down' }), KZ, SIT), P('herK', 0.42, (tl, t) => ({ expr: 'teary', gaze: -0.3, gazeY: 0.9, arms: 'serve' }), KZ, (tl, t) => SIT * smooth(seg(t, 50.8, 51.3)))], { box: [50.5, 51.05], lid: 99, mood: 'grey' }),
  // "filled with old photographs"
  S(51.38, 'kit', 'soft push', mv([-0.1, 1.2, -0.62], [0.05, 1.12, -0.82], [BX.x, 0.68, BX.z - 0.02], 45, [BX.x, 0.76, BX.z], 0.004), [], { box: [0, 0.1], lid: 51.42, rise: 51.7, mood: 'grey' }),
  // "and explained everything."
  S(52.66, 'kit', 'soft pull', kit2(0.05, -0.2), [P('himK', -0.42, (tl, t) => ({ expr: 'full0', gaze: 0.9, gazeY: 0.4, arms: 'down' }), KZ, SIT), P('herK', 0.42, (tl, t) => ({ expr: 'teary', gaze: -0.8, talk: true, arms: 'heart', tear: 0.9 }), KZ, SIT)], { box: [0, 0.1], lid: 0, rise: 0, mood: 'grey' }),
  // "She told me how much"  - into the photograph
  S(54.0, 'kit', 'soft push', mv([-0.05, 1.12, -0.98], [0.0, 0.95, -1.16], [0, 0.6, -1.42], 42, [0, 0.61, -1.43], 0.003), [], { spread: true, mood: 'grey' }),
  // "she loved her son"
  S(54.86, 'park', 'soft push', mv([0.2, 1.16, 0.5], [0.04, 1.08, -0.02], [0.08, 0.86, -2.0], 43, [0, 0.9, -2.0]), [P('herM', 0.24, (tl, t) => ({ expr: 'peace', gaze: -1, gazeY: 1, arms: 'hugL' }), -2.02), P('sam', -0.1, (tl, t) => ({ expr: 'laugh', gaze: 0.6, gazeY: -0.6, arms: 'up', bob: true }), -1.9)], { mood: 'memory', leaf: 1, noSwing: true, hearts: [55.1, 0.1, 1.2, -1.95, 55.1] }),
  // "and how difficult it had been to talk"
  S(55.98, 'kit', 'soft pull', { ...on(0.42, KZ, HA + SIT, 1.95, 1.55, 0.08, 34) }, [P('herK', 0.42, (tl, t) => ({ expr: 'weep', gaze: 0, arms: 'heart2', tear: 1 }), KZ, SIT), P('himK', -0.42, { expr: 'sad', gaze: 1, arms: 'down' }, KZ, SIT)], { box: [0, 0.1], lid: 0, rise: 0, mood: 'grey' }),
  // "about what happened."
  S(57.24, 'kit', 'soft push', { ...mv([-0.36, 1.14, -0.25], [-0.42, 1.09, -0.62], [-0.42, 0.98, KZ], 37, [-0.42, 1.05, KZ]), on: true }, [P('himK', -0.42, (tl, t) => ({ expr: 'teary', gaze: 0.8, gazeY: 0.2, arms: 'heartL' }), KZ, SIT), P('herK', 0.42, { expr: 'weep', gaze: 0, arms: 'heart2', tear: 1 }, KZ, SIT)], { box: [0, 0.1], lid: 0, rise: 0, mood: 'grey' }),
  // "She admitted that she had wanted to tell me"  - an ordinary evening; the words won't come
  S(58.24, 'home', 'soft pull', mv([-0.16, 1.4, 0.4], [0.08, 1.34, 0.15], [0, 1.2, Z0], 45, [0, 1.15, Z0]), [P('himH', -0.42, (tl, t) => ({ expr: 'grin', gaze: t < 59.3 ? 0.4 : -0.6, arms: 'mug', prop: 'mug' })), P('her', 0.36, (tl, t) => ({ expr: 'teary', gaze: -1, talk: t > 58.7 && t < 59.2, arms: t < 59.5 ? 'reachL' : 'heart' }))], { bub: [58.8, 0.24, 1.66, Z0 + 0.03, 60.0], mood: 'evening' }),
  // "but never knew how to start."  - typed, and deleted
  S(60.14, 'home', 'soft push', phCam(0.72, 0.56, 0.02), [], { phone: { mode: 'draft', text: 'There\u2019s something I need to tell you', in: [60.2, 60.95], out: [61.15, 61.75], items: [] }, mood: 'evening' }),
  // "After hours of talking,"
  S(62.0, 'kit', 'soft pull', mv([-0.14, 1.5, 0.55], [0.06, 1.4, 0.25], [0, 1.2, KZ], 48, [0, 1.0, KZ]), [P('himK', -0.42, (tl, t) => ({ expr: 'soft', gaze: 1, talk: t > 62.8, arms: 'hold' }), KZ, SIT), P('herK', 0.42, (tl, t) => ({ expr: 'soft', gaze: -1, talk: t < 62.7, arms: 'hold' }), KZ, SIT)], { box: [0, 0.1], lid: 0, rise: 0, spreadLite: true, mood: 'night', clock: [62.0, 63.2] }),
  // "I realized something."
  S(63.32, 'kit', 'soft push', mv([-0.52, 1.14, -0.3], [-0.42, 1.08, -0.68], [-0.42, 0.98, KZ], 36, [-0.42, 1.05, KZ]), [P('himK', -0.42, (tl, t) => ({ expr: t < 63.9 ? 'sad' : 'soft', gaze: 0.1, gazeY: t < 63.9 ? 0.9 : 0, arms: 'down' }), KZ, SIT)], { mood: 'night' }),
  // ================= PAYOFF
  // "I was still hurt that she had hidden"
  S(64.6, 'kit', 'soft pull', kit2(0.12, -0.12, -0.1), [P('himK', -0.42, (tl, t) => ({ expr: 'sad', gaze: -0.5, gazeY: 0.9, arms: 'heart' }), KZ, SIT), P('herK', 0.42, (tl, t) => ({ expr: 'teary', gaze: -0.8, arms: 'down', gazeY: 0.3 }), KZ, SIT)], { box: [0, 0.1], lid: 0, rise: 0, mood: 'night' }),
  // "such a huge part of her life,"  - the photographs again
  S(66.02, 'kit', 'soft push', mv([0.16, 1.14, -0.94], [0.0, 1.02, -1.1], [0.04, 0.6, -1.4], 46, [0, 0.61, -1.43], 0.003), [], { spread: true, mood: 'night' }),
  // "but I also understood why"  - he reaches across
  S(67.52, 'kit', 'soft pull', kit2(0.0, -0.3, 0.1), [P('himK', -0.4, (tl, t) => ({ expr: 'soft', gaze: 1, arms: 'reachR' }), KZ, SIT), P('herK', 0.4, (tl, t) => ({ expr: t > 68.3 ? 'soft' : 'teary', gaze: -1, arms: t > 68.1 ? 'reachL' : 'down', tear: 0.8 }), KZ, SIT)], { spreadLite: true, mood: 'night' }),
  // "she struggled to share it."
  S(69.0, 'kit', 'soft push', on(0.42, KZ, HA + SIT, 1.85, 1.45, 0.06, 34), [P('herK', 0.42, (tl, t) => ({ expr: t > 69.7 ? 'peace' : 'teary', gaze: -0.8, arms: 'heart', tear: 1 }), KZ, SIT), P('himK', -0.4, { expr: 'soft', gaze: 1, arms: 'reachR' }, KZ, SIT)], { spreadLite: true, mood: 'night' }),
  // "And instead of ending the relationship,"  - the box opens again
  S(70.4, 'home', 'push', mv([0.16, 1.16, -0.3], [-0.02, 1.08, -0.82], [0, 1.0, -1.85], 42, [0, 0.89, -1.8], 0.004), [P('himP', 0, { expr: 'soft', gaze: 0, gazeY: 1, arms: 'hold' }, Z0)], { rbox: [0, 0.8, -1.8, 1.15, (t) => 1.75 * easeOut(seg(t, 71.0, 71.5))], glint: [0, 0.97, -1.7, 71.5], mood: 'evening', fairy: true }),
  // "I decided I still wanted"  - on one knee
  S(72.38, 'home', 'pull', mv([-0.22, 1.32, 1.0], [0.05, 1.18, 0.55], [0.02, 0.98, Z0], 46, [0, 1.0, Z0]), [P('himP', -0.42, (tl, t) => ({ expr: 'soft', gaze: 1, gazeY: -0.7, arms: 'offer', kneel: true, talk: t > 73.2 && t < 74.2 }), Z0, -0.26), P('herP', 0.38, (tl, t) => ({ expr: t > 73.3 ? 'teary' : 'full0', gaze: -1, gazeY: 0.7, arms: t > 73.0 ? 'cheeks' : 'down' }))], { rbox: [-0.07, 0.6, -1.88, 0.95, () => 1.75], glint: [-0.07, 0.755, -1.8, 72.9], mood: 'evening', fairy: true }),
  // "to marry her."
  S(73.72, 'home', 'push', on(0.38, Z0, HA, 1.8, 1.45, 0.05, 34), [P('herP', 0.38, (tl, t) => ({ expr: 'laugh', gaze: -0.5, arms: 'heart2', tear: 1, bob: true }))], { mood: 'evening', fairy: true, hearts: [73.95, 0.38, 1.35, -1.9, 73.95] }),
  // (music)  - home; Sam's picture on the shelf, the ring on her hand. The move flies on into frame 1's ring
  S(74.66, 'home', 'pull', mv([-0.1, 1.3, 0.35], [-0.02, 1.16, -0.42], [0.0, 1.2, Z0], 43, [0, 1.1, Z0], 0.005, [-0.01, 1.06, Z0]), [P('himP', -0.21, (tl, t) => ({ expr: 'peace', gaze: 1, arms: 'hugR' })), P('herP', 0.2, (tl, t) => ({ expr: 'peace', gaze: -1, arms: 'hugL' }), Z0 + 0.07)], { mood: 'evening', fairy: true, ringOn: true, glint: [-0.135, 0.98, Z0 + 0.14, 75.1], hearts: [74.8, 0.0, 1.45, -1.9, 74.8] }),
];
export const total = 76.4;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('him'))).map((c) => c[1]); if (xs.length < 2) continue;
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
//  soft push / soft pull - the same, slower and lighter, for the sad part of the film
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
  if (!next && ts > total - T_OUT) { const f = seg(ts, total - T_OUT, total), e = f * f; o.push = 0.07 * camDist(s.cam, 'b') * e; o.fov = 1 - 0.04 * e; o.zoom = 0.012 * e; }   // the end flies on into frame 1
  const macro = !!s.macro;
  if (tout) {
    const fast = tout[0] === 'whip' || tout[0] === 'zoom', w = tout[0] === 'soft' ? 0.3 : fast ? W_OUT : T_OUT;
    if (ts > next.at - w) {
      const f = seg(ts, next.at - w, next.at), e = f * f, d = camDist(s.cam, 'b');
      if (tout[0] === 'soft') { const f2 = seg(ts, next.at - 0.3, next.at), e2 = f2 * f2; o.push = (tout[1] === 'push' ? 0.13 : -0.12) * d * e2; o.fov = 1 + (tout[1] === 'push' ? -0.05 : 0.05) * e2; o.zoom = 0.022 * e2; }
      else if (tout[0] === 'whip') { o.yaw = tout[1] * 0.5 * e; o.blur = 0.12 * f * f; }
      else if (tout[0] === 'zoom') { o.push = (macro ? 0.04 : 0.35) * e; o.fov = 1 - 0.22 * e; o.zoom = 0.14 * e; o.flash = 0.25 * e; }
      else if (tout[0] === 'push') { o.push = 0.22 * d * e; o.fov = 1 - 0.12 * e; o.zoom = 0.05 * e; }
      else { o.push = -0.2 * d * e; o.fov = 1 + 0.1 * e; o.zoom = 0.04 * e; }
    }
  }
  if (tin) {
    const fast = tin[0] === 'whip' || tin[0] === 'zoom', w = tin[0] === 'soft' ? 0.4 : fast ? W_IN : T_IN;
    if (ts < s.at + w) {
      const x = seg(ts, s.at, s.at + w), g = (1 - x) ** 3, d = camDist(s.cam, 'a');
      if (tin[0] === 'soft') { o.push = (tin[1] === 'push' ? -0.11 : 0.1) * d * g; o.fov = 1 + (tin[1] === 'push' ? 0.05 : -0.05) * g; o.zoom = 0.022 * (1 - x) ** 2; }
      else if (tin[0] === 'whip') { o.yaw = -tin[1] * 0.5 * g; o.blur = 0.12 * (1 - x) ** 2; }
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
  fairy.visible = samFrame.visible = !!s.fairy; swG.visible = !s.noSwing && (s.swing !== undefined);
  held.visible = !!s.held; if (s.held) { const [x, y, z, k] = s.held; held.position.set(x, y + 0.006 * Math.sin(t * 2.3), z); held.scale.setScalar(k); held.rotation.set(0.1, 0.55 * Math.sin(t * 1.9 + 0.3), 0.05); }
  rb.visible = !!s.rbox; if (s.rbox) { const [x, y, z, k, f] = s.rbox; rb.position.set(x, y, z); rb.scale.setScalar(k); rb.rotation.set(0.12, 0.06 * Math.sin(t * 1.1), 0); const o = f(t); rbLid.rotation.x = -o; const q = clamp(o / 1.1); rb.userData.ring.visible = q > 0.06; rb.userData.ring.rotation.x = -1.35 * (1 - q); rb.userData.ring.position.y = 0.075 + 0.015 * q; }
  glint.visible = false; if (s.glint) { const [x, y, z, a] = s.glint, q = ((t - a) % 1.15) / 0.62; if (t > a && q > 0 && q < 1) { glint.visible = true; glint.position.set(x + 0.02, y, z); glint.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * q) * 0.7)); glint.rotation.z = q * 1.1; } }
  if (s.ringOn) { held.visible = true; held.position.set(-0.135, 0.9, Z0 + 0.1); held.scale.setScalar(0.62); held.rotation.set(0.1, 0.35, 0); }
  phone.visible = !!s.phone; if (s.phone) { const j = s.buzz && t > s.buzz && t < s.buzz + 0.5 ? 1 : 0; phone.position.set(PH[0] + 0.0016 * j * Math.sin(t * 90), PH[1] + 0.004 * Math.sin(t * 2.1), PH[2]); phone.rotation.set(-0.06, 0.05 * Math.sin(t * 1.4), -0.03 + 0.007 * j * Math.sin(t * 100)); drawPhone(t, s.phone); }
  easel.visible = !!s.easel; if (s.easel) { s.easel(t); const f = s.flipY, q = f && t > f[0] && t < f[0] + f[1] * f[2] ? ((t - f[0]) % f[1]) / f[1] : 1; easel.rotation.x = f ? -0.09 * (1 - q) : 0; easel.position.y = EZ.y; }
  tear.forEach((g, i) => { g.visible = s.tear !== undefined; if (!g.visible) return; const sd = i ? 1 : -1, q = s.tear ? t - s.tear : -1, k = q > 0 ? easeOut(clamp(q / 0.5)) : 0, fall = q > 0.15 ? (q - 0.15) ** 2 : 0; g.position.set(sd * (0.03 * k + 0.2 * k * clamp(q)), EZ.y - 0.52 - 0.5 * fall * (i ? 1.25 : 0.95), EZ.z + 0.0006 * i); g.rotation.z = -sd * (0.05 * k + 0.22 * clamp(q / 1.1) ** 2); });
  env.visible = !!s.env; if (s.env) { const k = easeOut(seg(t, s.env[0], s.env[1])); invCard.position.set(0, lerp(-0.17, 0.27, k), lerp(0, 0.03, seg(k, 0.95, 1)) * 0); invCard.scale.set(1, lerp(0.56, 1, k), 1); env.position.set(EZ.x, EZ.y - 0.1 * k, EZ.z); env.rotation.z = 0.02 * Math.sin(t * 1.6); }
  kids.forEach((m, i) => { m.visible = !!s.kids && t > s.kids[i]; if (m.visible) { const k = pop(t, s.kids[i], 0.3); m.scale.set(k, k, 1); m.position.y = 0.44 * k + 0.05 * Math.abs(Math.sin(t * 5 + i * 1.3)); } });
  { const v = s.names !== undefined && t > s.names, k = v ? pop(t, s.names, 0.24) : 1; names.visible = v; names.position.set(0, 1.74, Z0 - 0.06); names.scale.setScalar(Math.max(0.001, k)); nameT.forEach((m, i) => { const a = s.names + 0.24 + i * 0.22; m.visible = v && t > a; m.position.set(0, 1.765 - i * 0.125, Z0 - 0.05); m.scale.setScalar(Math.max(0.001, pop(t, a, 0.2))); }); }
  { const q = s.bub, v = !!q && t > q[0] && t < q[4], k = v ? pop(t, q[0], 0.24) * (1 - smooth(seg(t, q[4] - 0.35, q[4]))) : 1; bub.visible = v; if (v) { bub.position.set(q[1], q[2], q[3]); bub.scale.setScalar(Math.max(0.001, k)); } bubD.forEach((m, i) => { m.visible = v; if (v) { m.position.set(q[1] + (i - 1) * 0.1 * k, q[2] + 0.03 * k + 0.014 * k * Math.sin(t * 8 - i * 0.9), q[3] + 0.004); m.scale.setScalar(Math.max(0.001, k)); } }); }
  // the swing: with him on it, and after
  if (s.swing) { const [amp, ph] = s.swingFade ? [0.3 * Math.exp(-(t - s.swingFade[0]) * 0.28), 0.3] : s.swing; swing.rotation.x = -swA(t, amp, ph); }
  // the shoebox and its photographs
  box.visible = !!s.box && s.set === 'kit'; lid.visible = box.visible;
  if (box.visible) { const k = smooth(seg(t, s.box[0], s.box[1])), y = lerp(TB.y + 0.2, TB.y, k), z = lerp(BX.z - 0.35, BX.z, k); box.position.set(BX.x + 0.2 * (1 - k), y, z); const o = easeInOut(seg(t, s.lid, s.lid + 0.42)); lid.position.set(box.position.x + 0.42 * o, y + BX.h + 0.004 + 0.16 * Math.sin(Math.PI * o) - (BX.h - 0.02) * smooth(seg(o, 0.6, 1)), z - 0.1 * o); lid.rotation.z = -0.35 * Math.sin(Math.PI * o);
    inBox.forEach((p, i) => { p.visible = s.rise !== undefined; const r = s.rise ? s.rise + i * 0.1 : -9, q = easeOut(seg(t, r, r + 0.4)); p.position.set(-0.13 + 0.26 * ((i * 3) % 7) / 6, 0.055 + 0.075 * q * (0.6 + 0.4 * hash(i * 5)), -0.09 + i * 0.03); p.rotation.set(-0.22, 0.05 * Math.sin(i * 2.1), 0.14 * Math.sin(i * 1.7) * q); }); }
  onTable.forEach((p, i) => { p.visible = !!s.spread || (!!s.spreadLite && i !== 0 && i < 6); });
  drops.forEach((m, i) => { m.visible = !!s.rain; if (!s.rain) return; const v = 0.5 + 0.5 * hash(i * 3), k = (t * v + hash(i * 7)) % 1; m.position.set(-0.95 + (hash(i * 11 + Math.floor(t * v + hash(i * 7))) - 0.5) * 0.88, 2.2 - 1.2 * k, -3.335); });
  { const k = s.clock ? easeInOut(seg(t, s.clock[0], s.clock[1])) : s.mood === 'night' ? 1 : 0.1, h = 5 * k + 5.6; hMin.rotation.z = -(h % 1) * Math.PI * 2; hHour.rotation.z = -h / 12 * Math.PI * 2; }
  hearts.forEach((m, i) => { const st = s.hearts, q = st ? t - st[4] - i * 0.13 : -1; m.visible = q > 0 && q < 1.3; if (!m.visible) return; const k = q / 1.3; m.position.set(st[1] + (hash(i * 3) - 0.5) * 1.25 + 0.05 * Math.sin(q * 5 + i), st[2] - 0.1 + 0.62 * k + 0.1 * hash(i), st[3] + (Math.abs(hash(i * 3) - 0.5) < 0.22 ? -0.14 : 0)); m.scale.setScalar(Math.max(0.01, 0.75 * Math.sin(Math.PI * Math.min(1, k * 1.05)))); m.rotation.z = 0.25 * Math.sin(q * 4 + i); });
  stars.forEach((m) => { m.visible = false; }); puffs.forEach((m) => { m.visible = false; });
  qMarks.forEach((m, i) => { const st = (s.qs ?? 0) + i * 0.13; m.visible = s.qs !== undefined && t >= st; if (!m.visible) return; const a = Math.PI * (0.1 + 0.2 * i), k = pop(t, st, 0.28); m.position.set(-0.05 - Math.cos(a) * 0.36, HA + 0.14 + Math.sin(a) * 0.27 + 0.012 * Math.sin(t * 5 + i), Z0 + 0.02); m.scale.setScalar(Math.max(0.001, k * 0.7)); m.rotation.z = 0.35 * Math.cos(a) + 0.12 * Math.sin(t * 6 + i * 2); });
  leaves.forEach((m, i) => { m.visible = !!s.leaf; if (!s.leaf) return; const v = 0.12 + 0.1 * hash(i), k = (t * v + hash(i * 7)) % 1; m.position.set(-1.9 + 3.8 * hash(i * 3) + 0.25 * Math.sin(t * 1.3 + i), 2.7 * (1 - k), -3.6 + 2.0 * hash(i * 5)); m.rotation.set(t * 1.7 + i, t * 1.1 + i * 2, i); });
}

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0), keyP = V(0, 0, 0);
const posed = {};
const MOOD = { day: { dim: 1, kI: 1 }, memory: { dim: 0.98, kI: 1, hemi: 0xffe6c0, sun: 0xffb860, key: 0xffd29a, pano: 0xe8d4b0 },
  dusk: { dim: 0.55, kI: 0.42, hemi: 0x98a4d8, sun: 0x8898d8, key: 0xc8c8f0, pano: 0x6a6a92 }, grey: { dim: 0.8, kI: 0.9, hemi: 0xdce4f0, key: 0xffe8d0, win: 0xd0d4d8 },
  evening: { dim: 0.62, kI: 0.86, hemi: 0xffd8b0, sun: 0xffb070, key: 0xffd2a0, win: 0x4a4a7a, lamp: 2.2 }, night: { dim: 0.5, kI: 0.82, hemi: 0xffd0a8, sun: 0x8090d0, key: 0xffcc98, win: 0x26305a, lamp: 2.0 } };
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
  const E = SETS[s.set], L = MOOD[s.mood] || MOOD.day, dim = L.dim * (s.dim ?? 1), f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(L.hemi || E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim;
  sun.color.set(L.sun || E.sun[0]); sun.intensity = E.sun[1] * dim; sun.position.set(...E.sun[2]);
  key.color.set(L.key || E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * L.kI * (macro ? 1 : 0.5 + 0.5 * (s.dim ?? 1));
  for (const n of ['park', 'house']) SETS[n].pano.color.set(L.pano || 0xd9d9d9); winMats.forEach((m, i) => { const g = i === 2 || s.mood === 'grey'; m.map = g ? greyTex : skyTex; m.color.set(i === 2 ? 0x9aa8bc : L.win || 0xffffff); });
  lamp.intensity = L.lamp || 0; if (s.set === 'home') lamp.position.set(2.0, 1.7, -2.4); else lamp.position.set(0, 1.95, -1.9);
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
  if (s.shakeAt !== undefined) { const e = 0.008 * spring(t, s.shakeAt, 9, 11); eye.y += e; lookV.y += e; }
  const tr = transAt(s, t); camera.fov = (c.fovB ? 2 * Math.atan(Math.tan(c.fov * Math.PI / 360) * c.a.distanceTo(c.look) / eye.distanceTo(lookV)) * 180 / Math.PI : c.fov) * tr.fov;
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
const KEYWORDS = new Set(['engagement', 'ring', 'stranger', 'girlfriend', 'hiding', 'entire', 'family', 'year', 'half', 'woman', 'life', 'future', 'baby', 'house', 'message', 'brother-in-law', 'wedding', 'invitation', 'blocked', 'who', 'everything', 'married', 'boy', 'sam', 'son', 'died', 'accident', 'collapsed', 'cut', 'everyone', 'blindsided', 'eighteen', 'important', 'confronted', 'shoebox', 'photographs', 'loved', 'difficult', 'tell', 'never', 'start', 'hours', 'realized', 'hurt', 'hidden', 'huge', 'understood', 'struggled', 'instead', 'still', 'marry']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  for (let i = 1; i < CHUNKS.length; i++) if (CHUNKS[i].length === 1 && CHUNKS[i - 1].length === 3 && !/[.,!?:…]$/.test(CHUNKS[i - 1][2][0])) CHUNKS[i].unshift(CHUNKS[i - 1].pop());      // no orphan words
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
  const s = shotAt(t), mood = s.mood;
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
  grade.material.uniforms.exposure.value = (1 + tr.flash); grade.material.uniforms.sepia.value = mood === 'memory' ? 0.3 : 0;   // house rule: no fade-in or fade-out
  renderer.setRenderTarget(null); grade.render(renderer);
}
window.renderAt = renderAt; window.total = total; window.__dbg = { camera, scene };
