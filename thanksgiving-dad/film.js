// "Dad learns a new word" (Thanksgiving) - 2D code-drawn characters inside a 3D family home.
// Contract for render.mjs: window.total, window.renderAt(t, n). Every frame is a pure function of t.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { W, H, clamp, lerp, seg, smooth, easeInOut, easeOut, spring, backOut, halton, hash } from './lib.js';
import { drawChar, drawShins, drawThighs, CAST, CW, CH } from './characters.js';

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

// ---------- the house on Thanksgiving morning. x -4.6..4.6, back wall z -3.6, 2.8 m high.
// Dining table on the left (grandma's portrait above it), the kids' corner on the right, a big autumn window between them ----------
const ROOM = { x: 4.6, zb: -3.6, zf: 4.6, h: 2.8 };
scene.background.set(0x2a1d14); scene.fog.color.set(0x3a281a); scene.fog.near = 9; scene.fog.far = 26; scene.environmentIntensity = 0.16;
const rbox = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, r);
const LEAF = ['#c8461e', '#e08a1e', '#d9b02e', '#9a2f1c', '#b8641e'];
function leaf2d(c, x, y, r, rot, col) { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = col; c.beginPath(); c.moveTo(0, -r); c.bezierCurveTo(r * 0.9, -r * 0.5, r * 0.7, r * 0.6, 0, r); c.bezierCurveTo(-r * 0.7, r * 0.6, -r * 0.9, -r * 0.5, 0, -r); c.fill(); c.strokeStyle = 'rgba(60,20,5,0.5)'; c.lineWidth = Math.max(1, r * 0.08); c.beginPath(); c.moveTo(0, -r * 0.8); c.lineTo(0, r * 1.35); c.stroke(); c.restore(); }

// oak floor
const floorTex = canvasTex(1024, 1024, (c) => {
  for (let r = 0; r < 8; r++) for (let k = 0; k < 3; k++) {
    const off = (r % 2) * 170, x = k * 341 - off, y = r * 128, tone = 0.85 + 0.28 * hash(r * 7 + k);
    c.fillStyle = `rgb(${Math.round(176 * tone)},${Math.round(124 * tone)},${Math.round(78 * tone)})`;
    for (const xx of [x, x + 1024]) c.fillRect(xx, y, 341, 128);
    c.globalAlpha = 0.1; c.strokeStyle = '#3a2410';
    for (let g = 0; g < 9; g++) { c.beginPath(); const gy = y + 8 + g * 13 + 4 * hash(r + g); c.moveTo(x, gy); c.bezierCurveTo(x + 110, gy + 5, x + 230, gy - 5, x + 341, gy + 2); c.lineWidth = 2; c.stroke(); }
    c.globalAlpha = 1; c.fillStyle = '#4a2f18'; c.fillRect(x, y, 341, 3); c.fillRect(x, y, 3, 128); c.fillRect(x + 1024, y, 3, 128);
  }
}, [4, 4]);
add(new THREE.PlaneGeometry(9.2, 8.2), mat(0xffffff, 0.5, 0, { map: floorTex }), 0, 0, 0.5).rotation.x = -Math.PI / 2;

// walls: warm cream paint above white wainscot panels
const wallTex = canvasTex(1024, 768, (c, w, h) => {
  c.fillStyle = '#d9b98a'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${hash(i) > 0.5 ? '255,255,255' : '90,60,30'},0.035)`; c.fillRect(hash(i * 3) * w, hash(i * 5) * h, 3, 3); }
  const y0 = h * 0.66; c.fillStyle = '#efe7d6'; c.fillRect(0, y0, w, h - y0); c.fillStyle = '#fbf6ea'; c.fillRect(0, y0 - 6, w, 16); c.fillStyle = 'rgba(80,60,40,0.35)'; c.fillRect(0, y0 + 10, w, 4);
  for (let i = 0; i < 4; i++) { const x = 26 + i * 256; c.strokeStyle = 'rgba(110,90,60,0.4)'; c.lineWidth = 5; c.strokeRect(x, y0 + 40, 204, h - y0 - 96); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 3; c.strokeRect(x + 6, y0 + 46, 204, h - y0 - 96); }
  c.fillStyle = '#fbf6ea'; c.fillRect(0, h - 34, w, 34); c.fillStyle = 'rgba(80,60,40,0.4)'; c.fillRect(0, h - 37, w, 4);
});
const wallMat = (rep) => { const t = wallTex.clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.set(rep, 1); return mat(0xffffff, 0.92, 0, { map: t }); };
add(new THREE.PlaneGeometry(9.2, ROOM.h), wallMat(3), 0, ROOM.h / 2, ROOM.zb);
add(new THREE.PlaneGeometry(9.2, ROOM.h), wallMat(3), 0, ROOM.h / 2, ROOM.zf).rotation.y = Math.PI;
add(new THREE.PlaneGeometry(8.2, ROOM.h), wallMat(2.7), -ROOM.x, ROOM.h / 2, 0.5).rotation.y = Math.PI / 2;
add(new THREE.PlaneGeometry(8.2, ROOM.h), wallMat(2.7), ROOM.x, ROOM.h / 2, 0.5).rotation.y = -Math.PI / 2;
add(new THREE.PlaneGeometry(9.2, 8.2), mat(0xf4ecdc, 0.95), 0, ROOM.h, 0.5, scene, false).rotation.x = Math.PI / 2;
add(new THREE.BoxGeometry(9.2, 0.1, 0.08), mat(0xfbf6ea, 0.7), 0, ROOM.h - 0.05, ROOM.zb + 0.04, scene, false);

// the autumn window (x -0.1)
const WINX = -0.1;
const winTex = canvasTex(768, 896, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9fd0f0'); g.addColorStop(0.6, '#f4e6c0'); g.addColorStop(1, '#e6c880'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(255,255,255,0.8)'; for (const [x, y, r] of [[160, 130, 40], [210, 120, 54], [270, 136, 38], [560, 220, 34], [610, 212, 44]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  c.fillStyle = '#b8a04a'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, 660); c.quadraticCurveTo(w * 0.4, 590, w, 680); c.lineTo(w, h); c.fill();
  for (const [x, y, s, k] of [[120, 520, 1.25, 1], [640, 500, 1.4, 2], [400, 560, 0.8, 3]]) {
    c.fillStyle = '#5a3a22'; c.fillRect(x - 13 * s, y, 26 * s, 200 * s);
    for (let i = 0; i < 80; i++) { const a = hash(i * 3 + k) * 6.283, r = 135 * s * Math.sqrt(hash(i * 7 + k)); c.fillStyle = LEAF[Math.floor(hash(i * 5 + k) * 5)]; c.globalAlpha = 0.92; c.beginPath(); c.arc(x + Math.cos(a) * r, y - 60 * s + Math.sin(a) * r * 0.95, (22 + 18 * hash(i)) * s, 0, 7); c.fill(); }
    c.globalAlpha = 1; }
  for (let i = 0; i < 60; i++) leaf2d(c, hash(i * 3) * w, 690 + hash(i * 7) * 200, 9 + 8 * hash(i), hash(i) * 6, LEAF[i % 5]);
});
const winMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.65), new THREE.MeshBasicMaterial({ map: winTex, color: new THREE.Color(0.86, 0.82, 0.74), fog: false })); winMesh.position.set(WINX, 1.6, ROOM.zb + 0.01); scene.add(winMesh);
const frameM = mat(0xfbf6ea, 0.55);
for (const x of [-0.7, 0, 0.7]) add(new THREE.BoxGeometry(x ? 0.09 : 0.045, 1.7, 0.07), frameM, WINX + x, 1.6, ROOM.zb + 0.04);
for (const y of [0.78, 1.75, 2.43]) add(new THREE.BoxGeometry(1.5, y === 1.75 ? 0.045 : 0.09, y < 1 ? 0.16 : 0.07), frameM, WINX, y, ROOM.zb + (y < 1 ? 0.08 : 0.04));
const drapeGeo = new THREE.PlaneGeometry(0.42, 2.2, 40, 1); { const p = drapeGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.045 * Math.sin(p.getX(i) * 48)); drapeGeo.computeVertexNormals(); }
for (const dx of [-0.92, 0.92]) add(drapeGeo, mat(0xb8502a, 0.9, 0, { side: THREE.DoubleSide }), WINX + dx, 1.45, ROOM.zb + 0.09);
add(new THREE.CylinderGeometry(0.018, 0.018, 2.5, 10), mat(0x5a3a22, 0.5), WINX, 2.57, ROOM.zb + 0.1).rotation.z = Math.PI / 2;

// 3D pumpkins
const pumpGeo = (() => { const parts = []; for (let i = 0; i < 9; i++) { const g = new THREE.SphereGeometry(0.5, 14, 12), a = i / 9 * Math.PI * 2; g.scale(0.62, 0.78, 0.62); g.translate(Math.cos(a) * 0.34, 0.39, Math.sin(a) * 0.34); parts.push(g); } return mergeGeometries(parts); })();
function pumpkin(x, y, z, s, col = 0xe07a1e, parent = scene) { const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); parent.add(g); add(pumpGeo, mat(col, 0.55), 0, 0, 0, g); add(new THREE.CylinderGeometry(0.05, 0.1, 0.28, 8), mat(0x5a6b2a, 0.8), 0.02, 0.84, 0, g).rotation.z = -0.25; g.rotation.y = x * 7; return g; }
pumpkin(-0.72, 0, -3.22, 0.36); pumpkin(-0.36, 0, -3.3, 0.24, 0xf0e2c4); pumpkin(0.5, 0, -3.28, 0.3, 0xd8641a);
for (const [x, s, c] of [[-0.5, 0.11, 0xe07a1e], [-0.36, 0.08, 0xf0e2c4], [0.42, 0.1, 0xd8641a]]) pumpkin(WINX + x, 0.825, ROOM.zb + 0.1, s, c);

// leaf garland along the wall, and a GIVE THANKS bunting over the table
const leafGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, -0.05); s.bezierCurveTo(0.045, -0.025, 0.035, 0.03, 0, 0.05); s.bezierCurveTo(-0.035, 0.03, -0.045, -0.025, 0, -0.05); return new THREE.ShapeGeometry(s, 5); })();
const leafMats = LEAF.map((c) => mat(new THREE.Color(c), 0.8, 0, { side: THREE.DoubleSide }));
{ const byCol = LEAF.map(() => []); const put = (x, y, z, i, sc = 1.3) => { const g = leafGeo.clone(); g.scale(sc, sc, sc); g.rotateX(0.5 * hash(i) - 0.25); g.rotateY(0.9 * hash(i * 3) - 0.45); g.rotateZ(hash(i * 7) * 6.28); g.translate(x, y, z); byCol[Math.floor(hash(i * 5) * 5)].push(g); };
  let n = 0; const swag = (x0, x1, y, dip) => { const m = Math.round((x1 - x0) * 26); for (let i = 0; i <= m; i++) { const k = i / m; put(lerp(x0, x1, k), y - dip * 4 * k * (1 - k) + 0.05 * (hash(n) - 0.5), ROOM.zb + 0.06 + 0.03 * hash(n + 3), n++); } };
  swag(1.05, 2.15, 2.58, 0.18); swag(2.15, 3.3, 2.58, 0.18); swag(3.3, 4.5, 2.58, 0.18);
  for (let i = 0; i < 46; i++) put(-3.5 + 2.6 * hash(i * 13), 0.756 + 0.004 * hash(i), -2.2 + 0.32 * hash(i * 17), 900 + i, 0.6);     // scattered down the middle of the table
  byCol.forEach((gs, i) => { if (gs.length) add(mergeGeometries(gs), leafMats[i], 0, 0, 0, scene, false); }); }
const TX = -2.3;      // table centre
[...'GIVE THANKS'].forEach((ch, i) => { if (ch === ' ') return; const k = i / 10, x = TX - 0.9 + 1.8 * k, y = 2.62 - 0.13 * 4 * k * (1 - k);
  const t = canvasTex(128, 160, (c) => { c.fillStyle = i % 2 ? '#c8461e' : '#f3e3c0'; c.beginPath(); c.moveTo(4, 0); c.lineTo(124, 0); c.lineTo(124, 110); c.lineTo(64, 158); c.lineTo(4, 110); c.fill(); c.fillStyle = i % 2 ? '#f3e3c0' : '#8a2f14'; c.font = '900 84px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 64, 62); });
  add(new THREE.PlaneGeometry(0.165, 0.206), mat(0xffffff, 0.85, 0, { map: t, alphaTest: 0.5, side: THREE.DoubleSide }), x, y - 0.12, ROOM.zb + 0.05, scene, false).rotation.z = (k - 0.5) * 0.35; });

// ---------- grandma's portrait: two paintings of the same frame (she smiles... until the end) ----------
const PORT = V(TX, 1.86, ROOM.zb + 0.05);
function portraitTex(expr, blush) {
  const cv = Object.assign(document.createElement('canvas'), { width: 512, height: 640 }), c = cv.getContext('2d');
  const g = c.createRadialGradient(256, 250, 40, 256, 300, 420); g.addColorStop(0, '#f6e2b8'); g.addColorStop(1, '#a8743e'); c.fillStyle = g; c.fillRect(0, 0, 512, 640);
  for (let i = 0; i < 240; i++) { c.globalAlpha = 0.06; c.strokeStyle = hash(i) > 0.5 ? '#fff' : '#5a3010'; c.lineWidth = 8; const x = hash(i * 3) * 512, y = hash(i * 7) * 640; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 50 * hash(i), y + 30); c.stroke(); } c.globalAlpha = 1;
  const tmp = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), tc = tmp.getContext('2d');
  drawChar(tc, CAST.gran, { t: 0.35, expr, arms: blush ? 'cheeks' : 'down' }); c.drawImage(tmp, 0, 0, CW, 700, 26, 42, 460, 629);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const portHappy = portraitTex('neutral', false), portShock = portraitTex('shock', true);
const goldM = mat(0xc9983a, 0.35, 0.55), portMat = mat(0xffffff, 0.6, 0, { map: portHappy, emissive: 0xffffff, emissiveMap: portHappy, emissiveIntensity: 0.12 });
const portrait = new THREE.Group(); portrait.position.copy(PORT); scene.add(portrait);
add(new THREE.PlaneGeometry(0.56, 0.7), portMat, 0, 0, 0.012, portrait, false);
for (const s of [-1, 1]) { add(rbox(0.07, 0.84, 0.06, 0.02), goldM, s * 0.31, 0, 0, portrait); add(rbox(0.69, 0.07, 0.06, 0.02), goldM, 0, s * 0.385, 0, portrait); }
// plaque + shelf with candles and flowers under her
const plaque = canvasTex(512, 96, (c, w, h) => { c.fillStyle = '#c9983a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6b4a14'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#3a2408'; c.font = '900 42px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('IN LOVING MEMORY', w / 2, h / 2 + 3); });
const plaqueM = add(new THREE.PlaneGeometry(0.44, 0.0825), mat(0xffffff, 0.4, 0.2, { map: plaque }), PORT.x, PORT.y - 0.48, ROOM.zb + 0.03, scene, false);
add(rbox(1.1, 0.035, 0.2, 0.01), mat(0x6b4429, 0.55), PORT.x, 1.27, ROOM.zb + 0.11);
const flames = [];
const flameGeo = new THREE.SphereGeometry(0.012, 10, 10); flameGeo.scale(1, 2.1, 1); flameGeo.translate(0, 0.022, 0);
function candle(x, y, z, h, r = 0.022) { add(new THREE.CylinderGeometry(r, r, h, 16), mat(0xf7eeda, 0.6, 0, { emissive: 0xffb060, emissiveIntensity: 0.12 }), x, y + h / 2, z); add(new THREE.CylinderGeometry(r * 1.7, r * 1.9, 0.012, 16), goldM, x, y + 0.006, z);
  const f = add(flameGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 2.4, 0.7) }), x, y + h + 0.004, z, scene, false); flames.push(f); }
candle(PORT.x - 0.4, 1.288, ROOM.zb + 0.12, 0.16); candle(PORT.x + 0.4, 1.288, ROOM.zb + 0.12, 0.13);
function flower(x, y, z, col, s = 1) { for (let i = 0; i < 6; i++) { const a = i * 1.047, p = add(new THREE.SphereGeometry(0.02 * s, 8, 6), mat(col, 0.7), x + Math.cos(a) * 0.024 * s, y + Math.sin(a) * 0.024 * s, z); p.scale.z = 0.5; } add(new THREE.SphereGeometry(0.014 * s, 8, 6), mat(0xf0c040, 0.6), x, y, z + 0.012); }
for (const [x, y, c] of [[-0.24, 0, 0xf4f0ea], [-0.17, 0.035, 0xe8a0b0], [-0.1, 0, 0xf4f0ea], [0.12, 0, 0xe8a0b0], [0.19, 0.035, 0xf4f0ea], [0.26, 0, 0xe8a0b0]]) flower(PORT.x + x, 1.32 + y, ROOM.zb + 0.16, c);

// ---------- the dining table ----------
const DT = { x: TX, z: -2.05, y: 0.75, w: 2.7, d: 0.95 };
const clothTex = canvasTex(1024, 512, (c, w, h) => { c.fillStyle = '#f6eedc'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4000; i++) { c.fillStyle = `rgba(120,90,50,${0.06 * hash(i)})`; c.fillRect(hash(i * 3) * w, hash(i * 5) * h, 2, 2); } });
const skirtTex = canvasTex(1024, 256, (c, w, h) => { c.fillStyle = '#f6eedc'; c.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const g = c.createLinearGradient(i * 40, 0, i * 40 + 40, 0); g.addColorStop(0, 'rgba(120,90,50,0.22)'); g.addColorStop(0.5, 'rgba(255,255,255,0.15)'); g.addColorStop(1, 'rgba(120,90,50,0.22)'); c.fillStyle = g; c.fillRect(i * 40, 0, 40, h); } c.fillStyle = '#c8461e'; c.fillRect(0, h - 34, w, 12); for (let i = 0; i < 22; i++) leaf2d(c, 24 + i * 47, h - 66, 17, 0.6 * (i % 2 ? 1 : -1), LEAF[i % 5]); });
add(rbox(DT.w, 0.03, DT.d, 0.012), mat(0xffffff, 0.9, 0, { map: clothTex }), DT.x, DT.y - 0.015, DT.z);
const skM = mat(0xffffff, 0.92, 0, { map: skirtTex, side: THREE.DoubleSide });
add(new THREE.PlaneGeometry(DT.w, 0.6), skM, DT.x, DT.y - 0.31, DT.z + DT.d / 2);
for (const s of [-1, 1]) add(new THREE.PlaneGeometry(DT.d, 0.6), skM, DT.x + s * DT.w / 2, DT.y - 0.31, DT.z).rotation.y = s * Math.PI / 2;
// table runner
add(rbox(DT.w - 0.02, 0.004, 0.34, 0.002), mat(0xb8502a, 0.95), DT.x, DT.y + 0.001, DT.z);
// chairs behind it
const chM = mat(0x6b4429, 0.55);
for (const x of [-0.64, 0, 0.64]) { for (const s of [-0.21, 0.21]) add(new THREE.BoxGeometry(0.045, 1.1, 0.045), chM, DT.x + x + s, 0.55, -2.98); for (const y of [0.66, 0.84, 1.04]) add(new THREE.BoxGeometry(0.42, 0.075, 0.03), chM, DT.x + x, y, -2.98); add(new THREE.BoxGeometry(0.46, 0.05, 0.42), chM, DT.x + x, 0.46, -2.8); }

// the turkey
function ell(rx, ry, rz, x, y, z, rot = [0, 0, 0]) { const g = new THREE.SphereGeometry(1, 28, 20); g.scale(rx, ry, rz); g.rotateX(rot[0]); g.rotateZ(rot[2]); g.rotateY(rot[1]); g.translate(x, y, z); return g; }
const turkeyTex = canvasTex(512, 256, (c, w, h) => { c.fillStyle = '#b8641e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { c.fillStyle = ['rgba(120,50,10,0.18)', 'rgba(240,170,70,0.16)', 'rgba(70,25,5,0.14)'][i % 3]; c.beginPath(); c.arc(hash(i * 3) * w, hash(i * 7) * h, 3 + 16 * hash(i * 11), 0, 7); c.fill(); } });
const turkM = new THREE.MeshPhysicalMaterial({ map: turkeyTex, color: 0xffffff, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.3 });
const turkey = new THREE.Group(); turkey.position.set(DT.x, DT.y + 0.005, DT.z + 0.02); scene.add(turkey);
{ add(new THREE.CylinderGeometry(0.3, 0.24, 0.025, 48), mat(0xf4f1ea, 0.25), 0, 0.012, 0, turkey).scale.set(1.15, 1, 0.8);
  add(mergeGeometries([ell(0.2, 0.135, 0.155, 0, 0.15, 0), ell(0.13, 0.1, 0.12, 0, 0.2, 0.035), ell(0.115, 0.06, 0.065, 0.17, 0.12, 0.1, [0, -0.5, 0.35]), ell(0.115, 0.06, 0.065, -0.17, 0.12, 0.1, [0, 0.5, -0.35]), ell(0.09, 0.035, 0.05, 0.16, 0.17, -0.05, [0, 0.3, -0.5]), ell(0.09, 0.035, 0.05, -0.16, 0.17, -0.05, [0, -0.3, 0.5])]), turkM, 0, 0, 0, turkey);
  for (const s of [-1, 1]) { const b = add(new THREE.CylinderGeometry(0.013, 0.013, 0.09, 10), mat(0xf4ead2, 0.5), s * 0.28, 0.185, 0.155, turkey); b.rotation.set(0.35, 0, -s * 0.95); for (const o of [-0.013, 0.013]) add(new THREE.SphereGeometry(0.017, 10, 8), mat(0xf4ead2, 0.5), s * 0.318, 0.212 + o, 0.17, turkey); }
  const gr = []; for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283, g = new THREE.SphereGeometry(0.035, 8, 6); g.scale(1, 0.4, 0.6); g.rotateY(-a); g.rotateZ(0.4 * hash(i) - 0.2); g.translate(Math.cos(a) * 0.29, 0.035 + 0.012 * hash(i), Math.sin(a) * 0.2); gr.push(g); } add(mergeGeometries(gr), mat(0x4f8a36, 0.7), 0, 0, 0, turkey);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + 0.2; add(new THREE.SphereGeometry(0.016, 10, 8), mat(0xc0182a, 0.25), Math.cos(a) * 0.29, 0.06, Math.sin(a) * 0.205, turkey); } }
// pumpkin pies, waffles, rolls, cranberry bowl, plates, juice, candles
const crustM = mat(0xc98a44, 0.7);
function pie(x, z, s = 1) { const g = new THREE.Group(); g.position.set(x, DT.y, z); g.scale.setScalar(s); scene.add(g); add(new THREE.CylinderGeometry(0.15, 0.115, 0.045, 40), mat(0xd8d4cc, 0.3, 0.5), 0, 0.022, 0, g); add(new THREE.CylinderGeometry(0.138, 0.138, 0.012, 40), mat(0xc2621a, 0.35), 0, 0.046, 0, g); const cr = []; for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, b = new THREE.SphereGeometry(0.021, 8, 6); b.translate(Math.cos(a) * 0.145, 0.05, Math.sin(a) * 0.145); cr.push(b); } add(mergeGeometries(cr), crustM, 0, 0, 0, g); const cm = []; for (let i = 0; i < 4; i++) cm.push(new THREE.SphereGeometry(0.036 - i * 0.008, 12, 8).translate(0, 0.062 + i * 0.016, 0)); add(mergeGeometries(cm), mat(0xfffaf0, 0.6), 0, 0, 0, g); return g; }
pie(DT.x + 0.62, DT.z + 0.18); pie(DT.x - 1.02, DT.z - 0.12, 0.9);
const wafTex = canvasTex(256, 256, (c) => { c.fillStyle = '#d99a42'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#b06f22'; for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) c.fillRect(8 + i * 42, 8 + k * 42, 28, 28); });
function waffles(x, y, z, n = 4, s = 1, parent = scene) { const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); parent.add(g); add(new THREE.CylinderGeometry(0.13, 0.1, 0.014, 36), mat(0xf4f1ea, 0.25), 0, 0.007, 0, g); for (let i = 0; i < n; i++) add(new THREE.CylinderGeometry(0.095, 0.095, 0.024, 28), [crustM, mat(0xffffff, 0.6, 0, { map: wafTex }), crustM], 0.008 * (hash(i + x) - 0.5), 0.028 + i * 0.025, 0.008 * (hash(i * 3 + z) - 0.5), g); const t = 0.018 + n * 0.025; add(new THREE.CylinderGeometry(0.06, 0.068, 0.006, 24), new THREE.MeshPhysicalMaterial({ color: 0x7a3208, roughness: 0.1, clearcoat: 1 }), 0.01, t, 0, g); add(rbox(0.035, 0.018, 0.035, 0.005), mat(0xffe27a, 0.4), 0, t + 0.01, 0, g).rotation.y = 0.5; return g; }
waffles(DT.x - 0.55, DT.y, DT.z + 0.24, 5);
add(new THREE.SphereGeometry(0.1, 28, 14, 0, 6.3, Math.PI / 2, Math.PI / 2), mat(0xf4f1ea, 0.25, 0, { side: THREE.DoubleSide }), DT.x + 0.98, DT.y + 0.1, DT.z - 0.14);
{ const cb = []; for (let i = 0; i < 40; i++) { const a = hash(i) * 6.283, r = 0.082 * Math.sqrt(hash(i * 3)); cb.push(new THREE.SphereGeometry(0.014, 8, 6).translate(Math.cos(a) * r, 0.012 * hash(i * 7) + 0.02 * (1 - r / 0.08), Math.sin(a) * r)); } add(mergeGeometries(cb), mat(0xb0142a, 0.2), DT.x + 0.98, DT.y + 0.09, DT.z - 0.14); }
for (const x of [-1.12, -0.85, 0, 0.85, 1.12]) if (Math.abs(x) < 1) { add(new THREE.CylinderGeometry(0.12, 0.09, 0.012, 32), mat(0xfbf8f2, 0.25), DT.x + x, DT.y + 0.006, DT.z - 0.34); }
function juice(x, y, z, parent = scene) { add(new THREE.CylinderGeometry(0.03, 0.025, 0.11, 18, 1, true), mat(0xeaf4fa, 0.05, 0, { transparent: true, opacity: 0.35, side: THREE.DoubleSide }), x, y + 0.055, z, parent, false); add(new THREE.CylinderGeometry(0.027, 0.023, 0.075, 18), mat(0xff9a14, 0.2, 0, { emissive: 0xff7a00, emissiveIntensity: 0.18 }), x, y + 0.042, z, parent); }
for (const [x, z] of [[-1.15, 0.28], [0.3, 0.33], [0.95, 0.3], [-0.3, -0.3]]) juice(DT.x + x, DT.y, DT.z + z);
candle(DT.x - 0.36, DT.y, DT.z - 0.1, 0.2); candle(DT.x + 0.38, DT.y, DT.z - 0.12, 0.24);
pumpkin(DT.x + 1.18, DT.y, DT.z + 0.1, 0.13); pumpkin(DT.x - 1.22, DT.y, DT.z + 0.12, 0.1, 0xf0e2c4);

// ---------- the kids' corner ----------
const KX = 2.2, KZ = -2.72;
const rugTex = canvasTex(1024, 700, (c, w, h) => {
  c.fillStyle = '#3f6f73'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f3e3c0'; c.lineWidth = 16; c.strokeRect(36, 36, w - 72, h - 72); c.lineWidth = 6; c.strokeRect(70, 70, w - 140, h - 140);
  for (let i = 0; i < 9; i++) for (let k = 0; k < 4; k++) { c.save(); c.translate(140 + i * 93, 150 + k * 133); c.rotate(Math.PI / 4); c.strokeStyle = (i + k) % 2 ? '#e08a1e' : '#f3e3c0'; c.lineWidth = 9; c.strokeRect(-22, -22, 44, 44); c.restore(); }
  for (let i = 0; i < 5000; i++) { c.fillStyle = `rgba(0,0,0,${0.06 * hash(i)})`; c.fillRect(hash(i * 3) * w, hash(i * 7) * h, 2, 2); } });
add(new THREE.PlaneGeometry(3.3, 2.3), mat(0xffffff, 0.98, 0, { map: rugTex }), 2.2, 0.006, -1.35).rotation.x = -Math.PI / 2;
const fabTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { c.fillStyle = `rgba(0,0,0,${0.08 * hash(i)})`; c.fillRect(hash(i * 3) * w, hash(i * 5) * h, 2, 2); } }, [4, 4]);
const couchMat = mat(0x5f6f8f, 0.95, 0, { map: fabTex }), cushMat = mat(0x7284a6, 0.95, 0, { map: fabTex });
add(rbox(2.1, 0.3, 0.92, 0.05), couchMat, KX, 0.2, KZ);
for (const x of [-0.6, 0, 0.6]) { add(rbox(0.59, 0.17, 0.84, 0.06), cushMat, KX + x, 0.42, KZ + 0.05); add(rbox(0.58, 0.5, 0.22, 0.09), cushMat, KX + x, 0.73, KZ - 0.33); }
add(rbox(2.1, 0.62, 0.2, 0.05), couchMat, KX, 0.56, KZ - 0.46);
for (const x of [-1.1, 1.1]) add(rbox(0.22, 0.6, 0.94, 0.08), couchMat, KX + x, 0.35, KZ);
// bean bags
const beanGeo = new THREE.SphereGeometry(0.4, 32, 20); { const p = beanGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y < 0 ? y * 0.45 : y * 0.62); const k = 1 + 0.03 * Math.sin(p.getX(i) * 22) * Math.cos(p.getZ(i) * 19); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } beanGeo.computeVertexNormals(); }
const BEAN = { L: [1.05, -1.7], R: [3.35, -1.7] };
add(beanGeo, mat(0xd8582a, 0.95, 0, { map: fabTex }), BEAN.L[0], 0.17, BEAN.L[1]); add(beanGeo, mat(0xd9a52e, 0.95, 0, { map: fabTex }), BEAN.R[0], 0.17, BEAN.R[1]);
// low table with their plates
const CT = { x: 2.2, z: -1.3, y: 0.36 };
add(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 48), mat(0x9a6a3e, 0.45), CT.x, CT.y - 0.02, CT.z).scale.z = 0.75;
for (const [x, z] of [[-0.28, -0.18], [0.28, -0.18], [-0.28, 0.18], [0.28, 0.18]]) add(new THREE.CylinderGeometry(0.022, 0.016, 0.33, 10), mat(0x5a3a22, 0.5), CT.x + x, 0.165, CT.z + z);
waffles(CT.x - 0.2, CT.y, CT.z - 0.04, 3, 0.85); waffles(CT.x + 0.23, CT.y, CT.z + 0.04, 2, 0.8); juice(CT.x, CT.y, CT.z - 0.14); juice(CT.x + 0.05, CT.y, CT.z + 0.16);
// art + clock on the wall
const artTex = canvasTex(640, 400, (c, w, h) => { c.fillStyle = '#f3e3c0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 22; i++) leaf2d(c, 60 + hash(i * 3) * 520, 60 + hash(i * 7) * 280, 26 + 26 * hash(i), hash(i * 11) * 6, LEAF[i % 5]); c.strokeStyle = '#5a3a22'; c.lineWidth = 26; c.strokeRect(0, 0, w, h); });
add(new THREE.PlaneGeometry(1.15, 0.72), mat(0xffffff, 0.7, 0, { map: artTex }), 2.55, 1.78, ROOM.zb + 0.02, scene, false);
const CLK = V(1.42, 1.86, ROOM.zb + 0.05);
const clkTex = canvasTex(512, 512, (c) => { c.fillStyle = '#fbf6ea'; c.beginPath(); c.arc(256, 256, 254, 0, 7); c.fill(); c.fillStyle = '#2a1c12'; c.font = '900 58px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 1; i <= 12; i++) { const a = i / 12 * 6.283; c.fillText(String(i), 256 + Math.sin(a) * 196, 256 - Math.cos(a) * 196); } for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283; c.fillRect(256 + Math.sin(a) * 238 - 2, 256 - Math.cos(a) * 238 - 2, 5, 5); } });
add(new THREE.CircleGeometry(0.25, 48), mat(0xffffff, 0.5, 0, { map: clkTex }), CLK.x, CLK.y, CLK.z, scene, false); add(new THREE.TorusGeometry(0.255, 0.026, 14, 56), mat(0xb8502a, 0.35), CLK.x, CLK.y, CLK.z);
const hand = (w, l, col) => { const g = new THREE.Group(); g.position.set(CLK.x, CLK.y, CLK.z + 0.012); scene.add(g); add(new THREE.BoxGeometry(w, l, 0.006), mat(col, 0.5), 0, l / 2 - 0.02, 0, g); return g; };
const hHour = hand(0.018, 0.13, 0x2a1c12), hMin = hand(0.012, 0.2, 0x2a1c12); add(new THREE.SphereGeometry(0.015, 12, 8), mat(0xb8502a, 0.4), CLK.x, CLK.y, CLK.z + 0.018);
// plant + floor lamp in the right corner, sideboard on the far left
function plant(x, z, s = 1) { add(new THREE.CylinderGeometry(0.16 * s, 0.12 * s, 0.3 * s, 20), mat(0xe8d6b0, 0.6), x, 0.15 * s, z);
  for (let i = 0; i < 11; i++) { const a = i * 2.4, l = add(new THREE.SphereGeometry(0.16 * s, 12, 8), mat(i % 2 ? 0x3e7d3a : 0x5a9a4a, 0.7), x + Math.cos(a) * 0.14 * s, (0.45 + 0.4 * hash(i + x)) * s, z + Math.sin(a) * 0.14 * s); l.scale.set(0.55, 1.4, 0.25); l.rotation.set(0.3 * Math.cos(a), a, 0.4 * Math.sin(a)); } }
plant(4.05, -3.1, 1.45); plant(0.88, -3.3, 0.9);
add(rbox(0.5, 0.85, 1.3, 0.02), mat(0x6b4429, 0.55), -4.3, 0.42, -2.4); pumpkin(-4.28, 0.85, -2.2, 0.22);

// ---------- props that act ----------
// the big phone (the Google moment): a real phone whose screen is redrawn from t
const phCv = Object.assign(document.createElement('canvas'), { width: 540, height: 1080 }), ph = phCv.getContext('2d'), phTex = new THREE.CanvasTexture(phCv); phTex.colorSpace = THREE.SRGBColorSpace; phTex.anisotropy = 8;
const phone = new THREE.Group(); scene.add(phone); phone.visible = false;
add(rbox(0.158, 0.31, 0.014, 0.007), mat(0x1c1d24, 0.3, 0.5), 0, 0, 0, phone);
add(new THREE.PlaneGeometry(0.146, 0.292), new THREE.MeshBasicMaterial({ map: phTex, color: new THREE.Color(0.8, 0.8, 0.82) }), 0, 0, 0.0075, phone, false);
{ const skin = mat(0xf8f5ef, 0.8), ink = mat(0x141110, 0.9);   // his white cartoon hand holding it
  add(new THREE.SphereGeometry(0.052, 24, 18), skin, 0.045, -0.165, -0.035, phone); add(new THREE.CapsuleGeometry(0.0085, 0.4, 6, 12), ink, 0.13, -0.37, -0.05, phone).rotation.z = 0.36;
  const th = add(new THREE.CapsuleGeometry(0.017, 0.055, 8, 14), skin, 0.074, -0.12, 0.012, phone); th.rotation.z = 0.5;
  for (let i = 0; i < 3; i++) { const f = add(new THREE.CapsuleGeometry(0.014, 0.03, 8, 12), skin, -0.082, -0.05 - i * 0.034, 0.002, phone); f.rotation.z = Math.PI / 2; } }
const QUERY = 'what does gooning mean';
let phKey = '';
function rr(c, x, y, w, h, r, fill) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); }
function drawPhone(chars, res, caret) {   // res 0..1 = the results page (every answer is blurred out: this is a family show)
  const key = [chars, Math.round(res * 40), caret].join(); if (key === phKey) return; phKey = key; const c = ph;
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, 540, 1080); c.fillStyle = '#20222a'; c.font = '800 26px Montserrat'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('11:57', 36, 40); rr(c, 446, 28, 54, 24, 6, '#20222a'); rr(c, 450, 32, 38, 16, 3, '#46c23a');
  rr(c, 200, 22, 140, 34, 17, '#111');
  c.textAlign = 'center'; c.font = '900 62px Montserrat'; const cols = ['#e8463a', '#f0a01e', '#3aa856', '#3a7ae0']; [...'search'].forEach((ch, i) => { c.fillStyle = cols[i % 4]; c.fillText(ch, 148 + i * 49, 140); });
  rr(c, 24, 200, 492, 92, 46, '#d5d9e2'); rr(c, 28, 204, 484, 84, 42, '#ffffff');
  c.textAlign = 'left'; c.fillStyle = '#1a1c22'; c.font = '800 33px Montserrat'; const q = QUERY.slice(0, chars); c.fillText(q, 52, 247); if (caret) c.fillRect(56 + c.measureText(q).width, 224, 4, 46);
  if (res <= 0) { rr(c, 0, 640, 540, 440, 0, '#d4d8e0'); ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].forEach((row, r) => { [...row].forEach((ch, i) => { const w = 48, x = 270 - row.length * 26.5 + i * 53, on = chars > 0 && QUERY[chars - 1] === ch && caret; rr(c, x, 662 + r * 92, w, 76, 10, on ? '#8fb4f4' : '#fff'); c.fillStyle = '#1a1c22'; c.font = '700 32px Montserrat'; c.textAlign = 'center'; c.fillText(ch, x + w / 2, 702 + r * 92); }); }); rr(c, 120, 940, 260, 72, 10, '#fff'); rr(c, 394, 940, 132, 72, 10, '#3a7ae0'); c.fillStyle = '#fff'; c.font = '800 28px Montserrat'; c.fillText('go', 460, 978); }
  else { const y0 = 330 + (1 - res) * 500;
    rr(c, 24, y0, 492, 250, 26, '#fde4e0'); c.fillStyle = '#d0281e'; c.font = '900 40px Montserrat'; c.textAlign = 'center'; c.fillText('!  WARNING  !', 270, y0 + 52); c.fillStyle = '#5a1812'; c.font = '900 34px Montserrat'; c.fillText('NOT a word for', 270, y0 + 122); c.fillText('Thanksgiving.', 270, y0 + 166); c.font = '800 25px Montserrat'; c.fillStyle = '#a0564e'; c.fillText('(or any holiday)', 270, y0 + 212);
    for (let b = 0; b < 2; b++) { const y = y0 + 280 + b * 210; c.fillStyle = '#3a7ae0'; c.font = '800 28px Montserrat'; c.textAlign = 'left'; c.fillText(b ? 'Urgent: dads, stop.' : 'Definition:', 36, y + 20); for (let r = 0; r < 4; r++) for (let k = 0; k < 14 - (r === 3 ? 5 : 0); k++) { const g = 120 + Math.floor(110 * hash(b * 90 + r * 17 + k * 3)); c.fillStyle = `rgb(${g + 15},${g - 5},${g - 10})`; c.fillRect(36 + k * 33, y + 48 + r * 33, 33, 33); } } }
  phTex.needsUpdate = true;
}
drawPhone(0, 0, false);
// a kid's phone that slips out of their hand
const dropPhone = add(rbox(0.09, 0.012, 0.17, 0.005), mat(0x23242c, 0.3, 0.4), 0, 0, 0); dropPhone.visible = false;
{ const s = add(new THREE.PlaneGeometry(0.078, 0.155), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.75, 1.2) }), 0, 0.0065, 0, dropPhone, false); s.rotation.x = -Math.PI / 2; }
// the spit take: bits of waffle and juice, thrown from the mouth
const spitBits = Array.from({ length: 60 }, (_, i) => { const m = add(i % 3 ? new THREE.IcosahedronGeometry(0.011 + 0.012 * hash(i), 0) : new THREE.SphereGeometry(0.008 + 0.008 * hash(i), 10, 8), i % 3 ? mat([0xd99a42, 0xb06f22, 0xf0c878][i % 3], 0.7) : mat(0xff9a14, 0.15, 0, { emissive: 0xff7a00, emissiveIntensity: 0.2 }), 0, 0, 0); m.visible = false; return m; });
// question marks around the dad's head
const qTex = canvasTex(128, 160, (c) => { c.font = '900 150px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 20; c.strokeStyle = '#141110'; c.strokeText('?', 64, 86); c.fillStyle = '#ffd21f'; c.fillText('?', 64, 86); });
const qMarks = Array.from({ length: 5 }, () => { const m = add(new THREE.PlaneGeometry(0.2, 0.25), new THREE.MeshBasicMaterial({ map: qTex, alphaTest: 0.4, side: THREE.DoubleSide }), 0, 0, 0, scene, false); m.visible = false; return m; });
// the DAD LICENSE, and the rubber stamp
const licCv = Object.assign(document.createElement('canvas'), { width: 1024, height: 700 }), lc = licCv.getContext('2d'), licTex = new THREE.CanvasTexture(licCv); licTex.colorSpace = THREE.SRGBColorSpace; licTex.anisotropy = 8;
const dadPhoto = Object.assign(document.createElement('canvas'), { width: CW, height: CH }); drawChar(dadPhoto.getContext('2d'), CAST.dad, { t: 0.35, expr: 'grin', shades: 1, capOn: 1 });
let licShown = -1;
function drawLicense(st) { if (st === licShown) return; licShown = st; const c = lc;
  const g = c.createLinearGradient(0, 0, 1024, 700); g.addColorStop(0, '#fdf3dc'); g.addColorStop(1, '#f0cf96'); rr(c, 0, 0, 1024, 700, 0, '#f3dcae'); c.fillStyle = g; c.fillRect(0, 0, 1024, 700);
  c.fillStyle = '#c8461e'; c.fillRect(0, 0, 1024, 150); c.fillStyle = '#fff6e0'; c.font = '900 104px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DAD LICENSE', 512, 82);
  rr(c, 44, 190, 330, 440, 16, '#9fc8dc'); c.save(); c.beginPath(); c.roundRect(44, 190, 330, 440, 16); c.clip(); c.drawImage(dadPhoto, 0, 0, CW, 700, 10, 196, 400, 547); c.restore(); c.strokeStyle = '#2a1c12'; c.lineWidth = 9; c.beginPath(); c.roundRect(44, 190, 330, 440, 16); c.stroke();
  c.textAlign = 'left'; const row = (y, a, b) => { c.fillStyle = '#8a6a44'; c.font = '800 34px Montserrat'; c.fillText(a, 416, y); c.fillStyle = '#2a1c12'; c.font = '900 56px Montserrat'; c.fillText(b, 416, y + 52); };
  row(222, 'CLASS', 'COOL DAD'); row(356, 'PRIVILEGES', 'ALL'); row(490, 'VALID SINCE', '5 MIN AGO');
  if (st) { c.save(); c.translate(540, 400); c.rotate(-0.24); c.strokeStyle = c.fillStyle = 'rgba(206,18,28,0.94)'; c.lineWidth = 20; c.beginPath(); c.roundRect(-440, -110, 880, 220, 26); c.stroke(); c.font = '900 166px Montserrat'; c.textAlign = 'center'; c.fillText('REVOKED', 0, 10); c.restore(); }
  licTex.needsUpdate = true; }
drawLicense(0);
const LIC = V(DT.x + 0.0, DT.y + 0.008, DT.z + 0.368);
const license = add(rbox(0.3, 0.006, 0.205, 0.003), mat(0xf3dcae, 0.4), LIC.x, LIC.y, LIC.z); { const f = add(new THREE.PlaneGeometry(0.296, 0.2025), mat(0xffffff, 0.35, 0, { map: licTex }), 0, 0.0035, 0, license, false); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; } license.visible = false;
const stamp = new THREE.Group(); scene.add(stamp); stamp.visible = false;
add(rbox(0.26, 0.03, 0.085, 0.006), mat(0x6b3a1e, 0.4), 0, 0.02, 0, stamp); add(rbox(0.25, 0.008, 0.078, 0.003), mat(0xb0141e, 0.6), 0, 0.002, 0, stamp); add(new THREE.CylinderGeometry(0.014, 0.02, 0.07, 18), mat(0x8a4a24, 0.35), 0, 0.068, 0, stamp); add(new THREE.SphereGeometry(0.03, 24, 16), mat(0x8a4a24, 0.3), 0, 0.115, 0, stamp);
// steam over the turkey
const steamTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 2, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
const steam = Array.from({ length: 7 }, () => { const m = add(new THREE.PlaneGeometry(0.16, 0.22), new THREE.MeshBasicMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0.3 }), 0, 0, 0, scene, false); return m; });

// ---------- characters: one canvas-textured billboard each, plus seated legs that hang over the couch ----------
const people = {};
const contactTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
const cvTex = (w, h, d) => canvasTex(w, h, d);
for (const id of Object.keys(CAST)) {
  const S = CAST[id], k = S.k ?? 1;
  const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const h = 1.55 * k, bill = (t) => new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 1, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.16, side: THREE.DoubleSide });
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const plane = add(new THREE.PlaneGeometry(h / 2, h), bill(tex), 0, h / 2 - 0.045 * k, 0, g); plane.receiveShadow = false;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.7 * k, 0.32 * k), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; g.add(shadow);
  const legs = new THREE.Group(); g.add(legs);
  const shin = add(new THREE.PlaneGeometry(0.36 * k * 1.2, 1), bill(cvTex(256, 256, (c) => drawShins(c, S))), 0, 0, 0, legs), thigh = add(new THREE.PlaneGeometry(0.36 * k * 1.2, 1), bill(cvTex(256, 256, (c) => drawThighs(c, S))), 0, 0, 0, legs); thigh.rotation.x = -Math.PI / 2; shin.receiveShadow = thigh.receiveShadow = false;
  people[id] = { cv, ctx: cv.getContext('2d'), tex, g, plane, shadow, legs, shin, thigh };
}
// seat: top of the cushion and how far its front edge is from the body
function sitLegs(P, seat, y) { const { top, front } = seat; P.shin.scale.y = top + 0.03; P.shin.position.set(0, (top + 0.03) / 2 - y, front + 0.02); P.thigh.scale.y = front; P.thigh.position.set(0, top + 0.02 - y, front / 2 + 0.01); }

// ---------- lights: low autumn sun through the window, a bright soft fill, candles; one shadow-casting key per setup ----------
const hemi = new THREE.HemisphereLight(0xfff0d8, 0x8a6240, 0.5); scene.add(hemi);
const key = new THREE.SpotLight(0xffe2b4, 30, 16, 0.75, 0.6, 1.3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.camera.near = 0.3; scene.add(key, key.target);
const sun = new THREE.DirectionalLight(0xffc880, 0.5); sun.position.set(-0.6, 3.4, -7); sun.target.position.set(0.6, 0, 0); scene.add(sun, sun.target);
const winGlow = new THREE.PointLight(0xffe0b0, 1.0, 5, 1.5); winGlow.position.set(WINX, 1.6, -3.0); scene.add(winGlow);
const candleL = new THREE.PointLight(0xffa040, 0.8, 2.2, 1.6); candleL.position.set(PORT.x, 1.55, ROOM.zb + 0.35); scene.add(candleL);
const tableL = new THREE.PointLight(0xffb060, 0.5, 1.6, 1.6); tableL.position.set(DT.x, DT.y + 0.38, DT.z + 0.1); scene.add(tableL);
// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const speaking = (t) => WORDS.some((w) => t >= w[1] - 0.02 && t <= w[2] + 0.04);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
// where everyone sits and stands
const COUCH = { top: 0.505, front: 0.43 }, BEANS = { top: 0.43, front: 0.43 };
const HA = 1.18, HT = 1.26, HK = 0.99, HB = 0.93;      // head heights: adult standing, adult at the table, kid on the couch, kid on a bean bag
const at = (id, x, z, y, seat) => (ps) => [id, x, z, ps, y, seat];
const dadT = at('dad', TX, -2.72, 0.08), wifeT = at('wife', TX - 0.64, -2.74, 0.06), bilT = at('bil', TX + 0.64, -2.74, 0.1), granT = at('gran', TX, -2.72, 0.06);
const son = at('son', 1.6, -2.64, 0.07, COUCH), girl = at('girl', 2.2, -2.64, 0.08, COUCH), spitK = at('spit', 2.8, -2.64, 0.07, COUCH);
const cuz = at('cuz', BEAN.L[0], BEAN.L[1], 0.01, BEANS), phk = at('phones', BEAN.R[0], BEAN.R[1], 0.01, BEANS);
const DX = 0.28, DZ = -1.95, dadS = at('dad', DX, DZ, 0), BX = -0.62, bilS = at('bil', BX, -2.15, 0);
const KIDS = (f) => [son(f('son')), girl(f('girl')), spitK(f('spit')), cuz(f('cuz')), phk(f('phones'))];
const cool = { shades: 1, capOn: 1 };
const KEY = {
  table: { pos: V(TX + 1.5, 2.65, 0.4), at: V(TX, 0.9, -2.5), I: 26 }, tableL: { pos: V(TX - 1.0, 2.65, 0.2), at: V(TX, 0.9, -2.6), I: 24 },
  port: { pos: V(TX + 0.9, 2.5, -1.2), at: V(TX, 1.8, -3.5), I: 13 },
  kids: { pos: V(1.0, 2.7, 0.9), at: V(2.2, 0.6, -2.3), I: 27 }, kidsR: { pos: V(3.3, 2.7, 0.7), at: V(2.1, 0.7, -2.4), I: 25 },
  dad: { pos: V(1.3, 2.65, 0.4), at: V(0.2, 0.9, -2.1), I: 22 }, room: { pos: V(0.6, 2.75, 2.2), at: V(0.0, 0.5, -2.2), I: 44 },
  macro: { pos: V(TX - 0.8, 2.0, -0.9), at: V(TX, 0.75, -1.8), I: 7 }, wall: { pos: V(0.6, 2.5, -1.4), at: V(1.4, 1.8, -3.5), I: 11 },
};
// camera helpers: every move drifts the same way (screen right) and pushes in, so cuts carry the momentum
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.07, z), fov, focus: V(x, head, z), ap: 0.01 });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });


const SHOTS = [
  // ---- HOOK / the family table
  // 1  "We were having Thanksgiving brunch"
  { at: 0.0, steam: true, key: KEY.table, cam: mv([TX - 0.35, 1.7, 1.75], [TX + 0.05, 1.5, 0.85], [TX, 0.98, -2.5], 49, [TX, 1.1, -2.6]), 
    cast: [wifeT((tl, t) => ({ expr: 'laugh', arms: 'raise', prop: 'juice', gaze: 1 })), dadT({ expr: 'grin', arms: 'raise', prop: 'juice', bob: true }), bilT({ expr: 'laugh', arms: 'mug', prop: 'mug', gaze: -1 })] },
  // 2  "in honor of my mom,"  - up to her portrait
  { at: 1.36, key: KEY.port, tr: ['push'], cam: mv([TX - 0.16, 1.62, -1.7], [TX + 0.03, 1.8, -2.2], [TX, 1.74, -3.5], 36, [TX, 1.85, -3.55]), cast: [] },
  // 3  "who passed away two years ago."
  { at: 2.44, key: KEY.table, tr: ['pull'], cam: on(TX, -2.72, HT, 2.3, 1.8, 0.12, 38), cast: [dadT((tl, t) => ({ expr: 'sad', arms: 'heart', gazeY: t > 3.1 ? -1 : 0.3, gaze: 0 })), wifeT({ expr: 'sad', gaze: 1 })] },
  // 4  "She used to host it every year,"  - flashback: she carries the show
  { at: 3.98, steam: true, key: KEY.tableL, mood: 'flash', tr: ['push'], cam: mv([TX - 0.3, 1.5, 1.15], [TX + 0.1, 1.38, 0.55], [TX, 1.0, -2.6], 48, [TX, 1.2, -2.7]),
    cast: [granT((tl, t) => ({ expr: 'laugh', arms: 'up', bob: true })), wifeT({ expr: 'laugh', gaze: 1, arms: 'clap' }), bilT({ expr: 'grin', gaze: -1, arms: 'raise', prop: 'juice' })] },
  // 5  "so we're trying to keep her tradition alive."  - along the feast to the turkey
  { at: 5.46, steam: true, key: KEY.macro, tr: ['push'], macro: true, cam: mv([TX - 0.95, 1.3, -0.4], [TX + 0.1, 1.24, -0.62], [TX - 0.42, 0.97, -2.1], 44, [TX, 0.9, -2.0], 0.005, [TX + 0.04, 0.99, -2.15]),
    cast: [dadT({ expr: 'grin', gazeY: 1 }), wifeT({ expr: 'laugh', gaze: 1 }), bilT({ expr: 'neutral', gazeY: 1 })] },
  // ---- the bored cousins
  // 6  "All the cousins were hanging out together,"
  { at: 7.36, key: KEY.kids, cam: mv([1.75, 1.75, 3.5], [2.25, 1.5, 2.3], [2.2, 0.72, -2.2], 48, [2.2, 0.9, -2.5]),
    cast: KIDS((id) => ({ expr: 'bored', arms: id === 'girl' ? 'down' : 'read', prop: id === 'girl' ? null : 'phone', gazeY: 1 })) },
  // 7  "but they looked bored."
  { at: 8.93, key: KEY.kidsR, tr: ['push'], cam: on(2.2, -2.64, HK, 2.1, 1.55, 0.14, 38), cast: [girl((tl, t) => ({ expr: 'bored', arms: 'down', gaze: Math.sin(t * 2.2), gazeY: -0.4 })), son({ expr: 'bored', arms: 'read', prop: 'phone', gazeY: 1 }), spitK({ expr: 'bored', arms: 'read', prop: 'phone', gazeY: 1 })] },
  // 8  "So I decided"
  { at: 10.2, key: KEY.table, cam: on(TX, -2.72, HT, 2.1, 1.65, 0.1, 37), cast: [dadT((tl, t) => ({ expr: 'smug', arms: 'hold', gaze: 1 })), wifeT({ expr: 'confused', gaze: 1 }), bilT({ expr: 'neutral', gaze: -1 })] },
  // 9  "to be the cool dad for once."  - the cap and the shades drop on
  { at: 11.05, key: KEY.tableL, tr: ['push'], cam: mv([TX - 0.12, 1.14, -0.95], [TX + 0.08, 1.18, -1.2], [TX, 1.22, -2.72], 42, [TX, 1.26, -2.72]), cast: [dadT((tl, t) => ({ expr: 'grin', arms: t > 11.7 ? 'guns' : 'down', capOn: t > 11.18 ? Math.max(0.01, backOut(seg(t, 11.18, 11.4))) : 0, shades: t > 11.42 ? Math.max(0.01, backOut(seg(t, 11.42, 11.64))) : 0, bob: t > 11.7 }))] },
  // 10 "I walked over and casually asked,"  - tracking with him
  { at: 12.44, key: KEY.room, tr: ['pull'], cam: mv([-1.25, 1.12, 0.75], [0.35, 1.06, 0.5], [-1.0, 0.78, -1.75], 42, [-0.4, 1.0, -1.6], 0.005, [0.32, 0.78, -1.9]),
    cast: [['dad', (tl, t) => lerp(-1.25, DX, seg(t, 12.44, 13.95)), (tl, t) => lerp(-1.25, DZ, smooth(seg(t, 12.44, 13.95))), (tl, t) => ({ expr: 'smug', walk: t < 13.93, t, ...cool, gaze: 1, arms: 'hips', bob: true }), 0], bilT({ expr: 'confused', gaze: 1, arms: 'mug', prop: 'mug' }), cuz({ expr: 'bored', arms: 'read', prop: 'phone', gazeY: 1 }), son({ expr: 'bored', arms: 'read', prop: 'phone', gazeY: 1 })] },
  // 11 "you guys just sitting around"
  { at: 14.06, key: KEY.kids, tr: ['push'], cam: mv([0.65, 1.55, 2.3], [0.85, 1.4, 1.75], [0.84, 0.78, -2.2], 49, [1.0, 1.0, -2.1]),
    cast: [dadS({ expr: 'grin', arms: 'guns', talk: true, gaze: 1, ...cool }), ...KIDS((id) => ({ expr: id === 'girl' || id === 'son' ? 'neutral' : 'bored', arms: id === 'girl' ? 'down' : 'read', prop: id === 'girl' ? null : 'phone', gaze: -1 }))] },
  // 12 "gooning in here?"  (punch-in)
  { at: 15.15, key: KEY.dad, tr: ['zoom'], cam: on(DX, DZ, HA, 1.75, 1.42, 0.05, 34, -0.06), cast: [dadS((tl, t) => ({ expr: 'grin', arms: 'guns', talk: t < 15.9, ...cool }))] },
  // ---- the reaction
  // 13 (dead silence) "The reaction was"
  { at: 15.98, key: KEY.kids, tr: ['pull'], cam: mv([2.1, 1.3, 1.35], [2.22, 1.18, 0.75], [2.2, 0.76, -2.4], 50, [2.2, 0.95, -2.5]), cast: KIDS((id) => ({ expr: 'full0', arms: id === 'girl' ? 'down' : 'read', prop: id === 'girl' ? null : 'phone', gaze: -1 })) },
  // 14 "immediate."  - a phone slips out of a hand
  { at: 17.38, key: KEY.kids, tr: ['push'], drop: 17.42, cam: mv([1.98, 0.7, 0.05], [2.1, 0.62, -0.25], [2.17, 0.56, -2.0], 50, [2.12, 0.5, -1.2], 0.004), cast: KIDS((id) => ({ expr: 'shock', arms: 'down', gaze: -1 })) },
  // 15 "My kids looked absolutely horrified."
  { at: 18.34, key: KEY.kidsR, tr: ['push'], cam: on(1.9, -2.64, HK, 3.0, 2.3, 0.12, 44), cast: [son((tl, t) => ({ expr: 'shock', arms: t > 18.95 ? 'cheeks' : 'down', gaze: -1 })), girl((tl, t) => ({ expr: 'shock', arms: t > 19.15 ? 'cheeks' : 'down', gaze: -1 }))] },
  // 16 "One cousin literally"  - cheeks full of waffle
  { at: 20.62, key: KEY.kids, tr: ['push'], cam: on(2.8, -2.64, HK, 1.85, 1.45, 0.08, 36), cast: [spitK({ expr: 'full', arms: 'down', gaze: -1 }), girl({ expr: 'shock', arms: 'cheeks', gaze: -1 })] },
  // 17 "spat out his food."
  { at: 21.5, key: KEY.kidsR, tr: ['pull'], spit: 21.56, cam: mv([2.62, 1.06, -0.35], [2.75, 1.0, 0.1], [2.76, 0.88, -2.64], 44, [2.8, 0.95, -2.3], 0.005), cast: [spitK((tl, t) => ({ expr: 'scream', arms: 'up', gaze: 0 })), girl({ expr: 'yuck', arms: 'cheeks', gaze: 1 }), phk({ expr: 'shock', arms: 'cheeks', gaze: -1 })] },
  // 18 "Everyone started screaming,"
  { at: 22.84, key: KEY.kids, tr: ['pull'], shake: 1, cam: mv([0.85, 1.4, 1.9], [1.05, 1.5, 2.5], [1.06, 0.78, -2.3], 50, [1.5, 1.0, -2.4]),
    cast: [['son', 1.6, -2.64, { expr: 'scream', arms: 'up' }, (tl, t) => 0.07 + 0.11 * Math.abs(Math.sin(t * 9)), COUCH], ['girl', 2.2, -2.64, { expr: 'scream', arms: 'cheeks' }, (tl, t) => 0.08 + 0.09 * Math.abs(Math.sin(t * 10 + 1)), COUCH], ['spit', 2.8, -2.64, { expr: 'scream', arms: 'up' }, (tl, t) => 0.07 + 0.11 * Math.abs(Math.sin(t * 9.5 + 2)), COUCH], cuz({ expr: 'scream', arms: 'up' }), phk({ expr: 'scream', arms: 'cheeks' }), dadS({ expr: 'confused', arms: 'shrug', gaze: 1, ...cool, shadesY: 0 })] },
  // 19 "and my brother-in-law clearly knew what I'd said"  - whip left
  { at: 24.12, key: KEY.dad, tr: ['whip', -1], cam: on(BX, -2.15, HA, 2.2, 1.6, 0.12, 36), cast: [bilS((tl, t) => ({ expr: t > 25.15 ? 'awkward' : 'shock', arms: 'mug', prop: 'mug', gaze: t > 25.15 ? -0.9 : 1 }))] },
  // 20 "but refused to explain it"
  { at: 26.06, key: KEY.dad, tr: ['pull'], cam: mv([-0.45, 1.24, 1.15], [-0.18, 1.18, 0.75], [-0.17, 0.92, -2.05], 48, [-0.17, 1.1, -2.05]), cast: [bilS((tl, t) => ({ expr: 'awkward', arms: 'zip', gaze: t > 26.8 ? -1 : 1, bob: true })), dadS((tl, t) => ({ expr: 'confused', arms: 'shrug', gaze: -1, ...cool }))] },
  // 21 "in front of the kids."  - whip right: they are all listening
  { at: 27.44, key: KEY.kids, tr: ['whip', 1], cam: mv([1.8, 1.2, 1.0], [2.15, 1.12, 0.6], [2.2, 0.76, -2.4], 50, [2.2, 0.95, -2.5]), cast: KIDS((id) => ({ expr: id === 'son' || id === 'girl' ? 'shock' : 'laugh', arms: id === 'son' || id === 'girl' ? 'ears' : 'down', gaze: -1, bob: id === 'spit' })) },
  // ---- clueless
  // 22 "Meanwhile, I'm standing there"
  { at: 28.4, key: KEY.room, tr: ['pull'], cam: mv([-0.45, 1.3, 1.0], [0.55, 1.22, 0.75], [0.3, 0.72, -2.0], 45, [DX, 1.0, DZ]), cast: [dadS({ expr: 'confused', arms: 'down', gaze: 0, ...cool }), bilS({ expr: 'awkward', arms: 'zip', gaze: -1 }), cuz({ expr: 'laugh', arms: 'clap', bob: true }), son({ expr: 'shock', arms: 'cheeks', gaze: -1 })] },
  // 23 "completely clueless."
  { at: 29.66, key: KEY.dad, tr: ['push'], qs: 29.72, cam: on(DX, DZ, HA + 0.04, 1.9, 1.6, 0.08, 38), cast: [dadS((tl, t) => ({ expr: 'confused', arms: 'shrug', gaze: Math.sin(t * 5), capOn: 1, shades: 1, shadesY: 0, shadesX: 0, ...(t > 29.8 ? { shades: 1, shadesY: -62 } : {}) }))] },
  // 24 "For the next 10 minutes,"
  { at: 30.94, key: KEY.wall, clock: [31.0, 32.0], cam: mv([1.22, 1.72, -2.05], [1.4, 1.78, -2.45], [1.42, 1.74, -3.55], 38, [CLK.x, CLK.y, CLK.z], 0.004), cast: [] },
  // 25 "I kept asking them what was so funny,"
  { at: 32.0, key: KEY.kids, tr: ['pull'], cam: mv([0.55, 1.45, 2.1], [1.25, 1.36, 1.6], [0.72, 0.8, -2.2], 49, [1.3, 1.0, -2.2], 0.005, [1.2, 0.8, -2.3]),
    cast: [dadS((tl, t) => ({ expr: 'confused', arms: Math.floor(t * 2.4) % 2 ? 'point' : 'shrug', talk: true, gaze: 1, capOn: 1, shades: 1, shadesY: -62 })), ...KIDS((id) => ({ expr: 'laugh', arms: id === 'spit' ? 'up' : id === 'girl' ? 'cheeks' : 'clap', bob: true }))] },
  // 26 "but nobody would tell me."
  { at: 33.6, key: KEY.kidsR, tr: ['push'], cam: on(2.2, -2.64, HK, 3.7, 3.0, 0.14, 46), cast: [son({ expr: 'smug', arms: 'zip', gaze: -1 }), girl({ expr: 'awkward', arms: 'zip', gaze: 1 }), spitK({ expr: 'smug', arms: 'zip', gaze: -1 })] },
  // ---- EXPLANATION / the phone
  // 27 "So I finally Googled it."  - his own point of view
  { at: 34.8, key: KEY.kids, tr: ['pull'], phone: { x: 1.62, y: 1.0, z: -0.62, type: [34.95, 36.0], res: 36.12 }, cam: mv([1.5, 1.04, 0.18], [1.6, 1.02, 0.02], [1.63, 0.965, -0.62], 42, [1.62, 1.0, -0.62], 0.012), cast: KIDS((id) => ({ expr: 'laugh', arms: 'clap', bob: true })) },
  // 28 "And that's when I realized"
  { at: 36.45, key: KEY.dad, screenGlow: true, cam: on(DX, DZ, HA, 1.9, 1.45, 0.08, 35), cast: [dadS((tl, t) => ({ expr: t > 37.15 ? 'shock' : 'squint', arms: 'read', prop: 'phone', gazeY: 1, gaze: t > 37.15 ? 0 : Math.sin(t * 9) * 0.7, capOn: 1, shades: 1, shadesY: -62 }))] },
  // 29 "I'd just asked a room full of kids"  - a slow pan along five staring faces
  { at: 37.66, key: KEY.kids, tr: ['whip', 1], cam: mv([1.2, 1.08, 0.0], [2.75, 1.05, 0.05], [1.25, 0.84, -2.4], 45, [2.0, 0.95, -2.5], 0.004, [2.95, 0.84, -2.4]), cast: KIDS((id) => ({ expr: 'full0', arms: 'down', gaze: -0.5 })) },
  // 30 "if they were doing something"  - the answer (blurred)
  { at: 39.28, key: KEY.kids, tr: ['push'], phone: { x: 1.62, y: 1.0, z: -0.62, type: [30, 31], res: 38 }, cam: mv([1.56, 1.03, 0.1], [1.63, 1.02, -0.14], [1.63, 0.985, -0.62], 40, [1.62, 1.0, -0.62], 0.01), cast: KIDS((id) => ({ expr: 'full0', arms: 'down', gaze: -0.5 })) },
  // 31 "VERY inappropriate."  (punch-in) - the shades fall off
  { at: 40.36, key: KEY.dad, tr: ['zoom'], cam: on(DX, DZ, HA, 1.5, 1.25, 0.04, 35), cast: [dadS((tl, t) => { const k = seg(t, 40.95, 41.5); return { expr: 'shock', arms: 'cheeks', sweat: true, capOn: 1, shades: k < 1 ? 1 : 0, shadesY: -62 + 1100 * k * k, shadesR: 1.6 * k, shadesX: 60 * k }; })] },
  // ---- PAYOFF
  // 32 "At a family Thanksgiving brunch,"  - the whole room is looking at him
  { at: 41.84, key: KEY.room, tr: ['pull'], cam: mv([0.4, 1.5, 2.4], [0.5, 1.8, 4.1], [0.55, 0.86, -2.4], 48, [DX, 1.0, DZ], 0.004), cast: [dadS({ expr: 'awkward', arms: 'down', sweat: true, capOn: 1, gaze: 0 }), wifeT({ expr: 'angry', arms: 'hips', gaze: 1 }), bilS({ expr: 'awkward', arms: 'cover', gaze: 1 }), ...KIDS((id) => ({ expr: 'full0', arms: 'down', gaze: -1 }))] },
  // 33 "in honor of my mother,"  - even grandma heard it
  { at: 43.8, key: KEY.port, tr: ['push'], gasp: 44.42, cam: mv([TX + 0.14, 1.72, -1.6], [TX, 1.82, -2.05], [TX, 1.76, -3.5], 37, [TX, 1.85, -3.55]), cast: [] },
  // 34 "I've officially lost all"  - the licence
  { at: 45.06, key: KEY.macro, tr: ['push'], macro: true, license: 45.72, cam: mv([LIC.x - 0.05, LIC.y + 0.9, LIC.z + 0.5], [LIC.x + 0.02, LIC.y + 0.8, LIC.z + 0.42], [LIC.x, LIC.y, LIC.z + 0.04], 38, [LIC.x, LIC.y, LIC.z], 0.004), cast: [] },
  // 35 "dad privileges."  - back at the table, exactly where we started
  { at: 46.36, key: KEY.table, tr: ['pull'], cam: mv([TX + 0.05, 1.42, 0.45], [TX - 0.12, 1.56, 1.15], [TX, 1.0, -2.6], 49, [TX, 1.1, -2.6]),
    cast: [wifeT({ expr: 'angry', arms: 'cross', gaze: 1 }), dadT((tl, t) => ({ expr: 'awkward', sweat: true, arms: 'down', capOn: 1 - smooth(seg(t, 46.72, 46.9)), gaze: 0 })), bilT({ expr: 'laugh', arms: 'mug', prop: 'mug', gaze: -1, bob: true })] },
];
export const total = 48.0;
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'day'; });
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.at) s = x; return s; };

// ---------- transitions: designed into the camera. Whips only where the story turns sideways, punch-ins only on the 3 big beats ----------
// a shot can name its own way in with `tr`; otherwise kindOf picks it from where the camera has to go
// No hard cuts: every cut is a camera move that carries you into the next shot (owner's rule: "every transition sends you somewhere").
//  push  - next shot is closer / same subject: fly forward through the cut and keep going
//  pull  - next shot is wider: fly back through the cut and land in the wide
//  whip  - next shot is the other person / another part of the room: whip toward where it is (dining table left, kids right)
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
  const flash = moodAt(s, t) === 'flash';
  portrait.visible = plaqueM.visible = !flash;
  const sh = s.gasp !== undefined && t >= s.gasp ? portShock : portHappy; if (portMat.map !== sh) { portMat.map = portMat.emissiveMap = sh; }
  portrait.rotation.z = s.gasp !== undefined ? 0.09 * spring(t, s.gasp, 3.2, 3.5) : 0; portrait.scale.setScalar(s.gasp !== undefined ? 1 + 0.1 * Math.exp(-Math.max(0, t - s.gasp) * 7) * (t >= s.gasp ? 1 : 0) : 1);
  flames.forEach((f, i) => { const k = 1 + 0.18 * Math.sin(t * 11 + i * 2) + 0.1 * Math.sin(t * 23 + i); f.scale.set(1, k, 1); f.rotation.z = 0.12 * Math.sin(t * 5 + i * 1.7); });
  steam.forEach((m, i) => { const k = (t * 0.45 + i / steam.length) % 1; m.position.set(turkey.position.x + 0.1 * Math.sin(i * 2.3) + 0.04 * Math.sin(t * 2 + i), turkey.position.y + 0.25 + k * 0.42, turkey.position.z + 0.02 * i - 0.06); m.scale.setScalar(0.6 + k * 1.1); m.material.opacity = 0.14 * Math.sin(Math.PI * k); m.visible = !!s.steam; });
  // clock: ten to twelve, and ten minutes (and then some) fly by
  { const k = s.clock ? easeInOut(seg(t, s.clock[0], s.clock[1])) : s.at > 31 ? 1 : 0, m = 47 + 10 * k; hMin.rotation.z = -(m / 60 + 2 * k) * Math.PI * 2; hHour.rotation.z = -(11 + m / 60) / 12 * Math.PI * 2; }
  // phone screen
  phone.visible = !!s.phone;
  if (s.phone) { const p = s.phone; phone.position.set(p.x, p.y + 0.004 * Math.sin(t * 2.1), p.z); phone.rotation.set(-0.06, 0.05 * Math.sin(t * 1.4), -0.03);
    const n = Math.round(QUERY.length * seg(t, p.type[0], p.type[1])); drawPhone(n, easeOut(seg(t, p.res, p.res + 0.22)), t < p.res); }
  // dropped phone: falls on the kids' table, bounces once
  dropPhone.visible = s.drop !== undefined && t >= s.drop - 0.1;
  if (dropPhone.visible) { const q = Math.max(0, t - s.drop), y0 = CT.y + 0.007, T1 = 0.3, h = 0.5, y = q < T1 ? h * (1 - (q / T1) ** 2) : q < T1 + 0.22 ? 0.07 * (1 - ((q - T1 - 0.11) / 0.11) ** 2) : 0; const land = seg(q, 0, T1 + 0.22);
    dropPhone.position.set(2.1, y0 + y, -1.12); dropPhone.rotation.set((1 - land) * 2.2, 0.5 + 0.8 * land, (1 - land) * 0.7); }
  spitBits.forEach((m, i) => { const q = s.spit !== undefined ? t - s.spit - 0.3 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return;
    const a = hash(i * 3) - 0.5, v = V(1.5 * a - 0.12, 0.45 + 1.15 * hash(i * 5), 1.3 + 1.7 * hash(i * 7)); m.position.set(2.8 + v.x * q, Math.max(0.02, 0.9 + v.y * q - 2.6 * q * q), -2.6 + v.z * q); m.rotation.set(q * 9, q * 7 + i, 0); });
  qMarks.forEach((m, i) => { const st = (s.qs ?? 0) + i * 0.13; m.visible = s.qs !== undefined && t >= st; if (!m.visible) return; const a = Math.PI * (0.1 + 0.2 * i), k = pop(t, st, 0.28); m.position.set(DX - Math.cos(a) * 0.34, HA + 0.1 + Math.sin(a) * 0.23 + 0.012 * Math.sin(t * 5 + i), DZ + 0.02); m.scale.setScalar(Math.max(0.001, k * 0.62)); m.rotation.z = 0.35 * Math.cos(a) + 0.12 * Math.sin(t * 6 + i * 2); });
  license.visible = stamp.visible = s.license !== undefined;
  if (s.license !== undefined) { const hit = s.license, down = seg(t, hit - 0.2, hit), up = seg(t, hit + 0.1, hit + 0.34); drawLicense(t >= hit ? 1 : 0);
    const y = t < hit ? 0.5 * (1 - down * down) : 0.75 * smooth(up); stamp.position.set(LIC.x + 0.008 + 0.35 * up, LIC.y + 0.006 + y, LIC.z - 0.01 + 0.05 * (1 - down)); stamp.rotation.set(0, 0.24, 0); stamp.visible = t > hit - 0.34 && up < 1; }
}

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0);
const posed = {};
function pose(t, s) {
  const tl = t - s.t0, u = clamp(tl / s.dur);
  for (const p of Object.values(people)) p.g.visible = false;
  for (const k in posed) delete posed[k];
  for (const [id, x, z, ps, y = 0, seat] of s.cast) {
    const P = people[id], st = R(ps, tl, t) || {}; if (st.hide) continue;
    P.g.visible = true; P.g.position.set(R(x, tl, t), R(y, tl, t), R(z, tl, t)); P.g.scale.setScalar(st.pop ?? 1);
    P.shadow.visible = !seat && P.g.position.y < 0.05; P.legs.visible = !!seat; if (seat) sitLegs(P, seat, P.g.position.y); posed[id] = st;
  }
  dress(s, t);
  const mood = moodAt(s, t), flick = 1 + 0.1 * Math.sin(t * 9.3) + 0.07 * Math.sin(t * 17.1);
  candleL.intensity = 0.8 * flick; tableL.intensity = 0.5 * flick;
  key.position.copy(s.key.pos); key.target.position.copy(s.key.at); key.intensity = 0.42 * s.key.I * (mood === 'flash' ? 1.15 : 1);
  return u;
}
function drawPeople(t, s) {
  for (const id in posed) { const P = people[id]; drawChar(P.ctx, CAST[id], { t, blinkSeed: hash(id.length * 3.3 + id.charCodeAt(id.length - 1)) * 5, ...posed[id] }); P.tex.needsUpdate = true; }
}
function shoot(t, s, u, k, n) {
  const p = easeInOut(u), c = s.cam;
  eye.copy(c.a).lerp(c.b, p); lookV.copy(c.look); if (c.lookB) lookV.lerp(c.lookB, p);
  // a slow handheld breath so the camera never sits dead still
  eye.x += 0.004 * Math.sin(t * 1.3) * (s.macro ? 0.2 : 1); eye.y += 0.003 * Math.sin(t * 1.7 + 1) * (s.macro ? 0.2 : 1);
  if (s.shake) { const e = 0.014 * s.shake; eye.x += e * Math.sin(t * 47); eye.y += e * Math.sin(t * 61 + 1); lookV.y += e * 0.7 * Math.sin(t * 53 + 2); }
  if (s.license !== undefined) { const e = 0.02 * spring(t, s.license, 9, 11); eye.y += e; lookV.y += e; }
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
function jitterKey(s, k, n) { const j = n > 1 ? 0.3 : 0; key.position.set(s.key.pos.x + (halton(k + 1, 11) - 0.5) * j, s.key.pos.y, s.key.pos.z + (halton(k + 1, 13) - 0.5) * j); }

// ---------- captions: 1-3 words at a time from the real word timings, each word pops in as it is spoken ----------
const KEYWORDS = new Set(['thanksgiving', 'honor', 'mom', 'away', 'host', 'year', 'tradition', 'cousins', 'bored', 'cool', 'once', 'casually', 'gooning', 'reaction', 'immediate', 'horrified', 'literally', 'food', 'screaming', 'brother-in-law', 'refused', 'kids', 'clueless', '10', 'funny', 'nobody', 'googled', 'realized', 'room', 'something', 'very', 'inappropriate', 'family', 'mother', 'officially', 'lost', 'privileges']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9'-]/g, ''); w.hi = !hit && KEYWORDS.has(k); if (w.hi) hit = true; }); });
}
const capCanvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), cg = capCanvas.getContext('2d');
const capTex = new THREE.CanvasTexture(capCanvas); capTex.colorSpace = THREE.SRGBColorSpace;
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
  drawPeople(t, s);
  renderer.setRenderTarget(accum); renderer.setClearColor(0x000000, 1); renderer.clear();
  for (let k = 0; k < n; k++) {
    const ts = n === 1 ? t : Math.max(s.t0, t + ((k + 0.5) / n - 0.5) * SHUTTER), u = clamp((ts - s.t0) / s.dur);
    pose(ts, s); shoot(ts, s, u, k, n); jitterKey(s, k, n);
    for (const P of Object.values(people)) if (P.g.visible) { const dx = camera.position.x - P.g.position.x, dz = camera.position.z - P.g.position.z; P.plane.rotation.y = Math.atan2(dx, dz); }
    for (const m of steam) m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z);
    for (const m of qMarks) m.rotation.y = 0;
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
