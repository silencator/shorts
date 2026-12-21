// "13 years of green gummy bears" - 2D code-drawn characters inside a 3D living room.
// Contract for render.mjs: window.total, window.renderAt(t, n). Every frame is a pure function of t.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { W, H, clamp, lerp, seg, smooth, easeInOut, backOut, halton, hash } from './lib.js';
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

// ---------- the living room: x -4.5..4.5, z -3.6 (back wall) .. 4.5, 2.8 m high. Couch against the back wall, coffee table in front ----------
const ROOM = { x: 4.5, zb: -3.6, zf: 4.5, h: 2.8 };
scene.fog.color.set(0x120d0a); scene.fog.near = 7; scene.fog.far = 18;

// oak floor
const floorTex = canvasTex(1024, 1024, (c) => {
  for (let r = 0; r < 8; r++) for (let k = 0; k < 3; k++) {
    const off = (r % 2) * 170, x = k * 341 - off, y = r * 128, tone = 0.8 + 0.3 * hash(r * 7 + k);
    c.fillStyle = `rgb(${Math.round(150 * tone)},${Math.round(104 * tone)},${Math.round(66 * tone)})`;
    for (const xx of [x, x + 1024]) c.fillRect(xx, y, 341, 128);
    c.globalAlpha = 0.1; c.strokeStyle = '#3a2410';
    for (let g = 0; g < 9; g++) { c.beginPath(); const gy = y + 8 + g * 13 + 4 * hash(r + g); c.moveTo(x, gy); c.bezierCurveTo(x + 110, gy + 5, x + 230, gy - 5, x + 341, gy + 2); c.lineWidth = 2; c.stroke(); }
    c.globalAlpha = 1; c.fillStyle = '#2a1a0c'; c.fillRect(x, y, 341, 3); c.fillRect(x, y, 3, 128); c.fillRect(x + 1024, y, 3, 128);
  }
}, [4, 4]);
add(new THREE.PlaneGeometry(9, 8.1), mat(0xffffff, 0.5, 0, { map: floorTex }), 0, 0, 0.45).rotation.x = -Math.PI / 2;

// walls: soft sage paint with a skirting board
const wallTex = canvasTex(1024, 640, (c, w, h) => {
  c.fillStyle = '#7d907c'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${hash(i) > 0.5 ? '255,255,255' : '40,50,40'},0.035)`; c.fillRect(hash(i * 3) * w, hash(i * 5) * h, 3, 3); }
  c.fillStyle = '#efe9dc'; c.fillRect(0, h - 36, w, 36); c.fillStyle = '#d8d0bf'; c.fillRect(0, h - 40, w, 5);
});
const wallMat = (rep) => { const t = wallTex.clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.set(rep, 1); return mat(0xffffff, 0.92, 0, { map: t }); };
add(new THREE.PlaneGeometry(9, ROOM.h), wallMat(3), 0, ROOM.h / 2, ROOM.zb);
add(new THREE.PlaneGeometry(9, ROOM.h), wallMat(3), 0, ROOM.h / 2, ROOM.zf).rotation.y = Math.PI;
add(new THREE.PlaneGeometry(8.1, ROOM.h), wallMat(2.7), -ROOM.x, ROOM.h / 2, 0.45).rotation.y = Math.PI / 2;
add(new THREE.PlaneGeometry(8.1, ROOM.h), wallMat(2.7), ROOM.x, ROOM.h / 2, 0.45).rotation.y = -Math.PI / 2;
add(new THREE.PlaneGeometry(9, 8.1), mat(0xe9e2d4, 0.95), 0, ROOM.h, 0.45).rotation.x = Math.PI / 2;

// big window on the back wall, right of the couch: night city
const winTex = canvasTex(512, 640, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a1230'); g.addColorStop(0.65, '#1c2b58'); g.addColorStop(1, '#3b3456'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { const bx = hash(i * 3) * w, bw = 30 + 50 * hash(i * 5), bh = 120 + 260 * hash(i * 7); c.fillStyle = '#0d1226'; c.fillRect(bx, h - bh, bw, bh);
    for (let k = 0; k < 18; k++) if (hash(i * 31 + k) > 0.55) { c.fillStyle = `rgba(255,${200 + 40 * hash(k + i)},130,0.85)`; c.fillRect(bx + 4 + (k % 3) * (bw / 3.4), h - bh + 10 + Math.floor(k / 3) * 22, 6, 9); } }
  c.fillStyle = 'rgba(255,250,230,0.9)'; c.beginPath(); c.arc(w * 0.78, 90, 26, 0, 7); c.fill();
  c.strokeStyle = '#efe9dc'; c.lineWidth = 22; c.strokeRect(0, 0, w, h); c.lineWidth = 12; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.moveTo(0, h * 0.42); c.lineTo(w, h * 0.42); c.stroke();
});
const win = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.75), new THREE.MeshBasicMaterial({ map: winTex, color: new THREE.Color(1.1, 1.1, 1.2), fog: false })); win.position.set(2.55, 1.55, ROOM.zb + 0.01); scene.add(win);
const drapeGeo = new THREE.PlaneGeometry(0.55, 2.5, 40, 1); { const p = drapeGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.05 * Math.sin(p.getX(i) * 40)); drapeGeo.computeVertexNormals(); }
for (const dx of [-1.0, 1.0]) add(drapeGeo, mat(0xc7b08a, 0.9, 0, { side: THREE.DoubleSide }), 2.55 + dx, 1.4, ROOM.zb + 0.07);

// rug
const rugTex = canvasTex(1024, 640, (c, w, h) => {
  c.fillStyle = '#a8483a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#e8d6b0'; c.lineWidth = 18; c.strokeRect(40, 40, w - 80, h - 80); c.lineWidth = 6; c.strokeRect(80, 80, w - 160, h - 160);
  for (let i = 0; i < 9; i++) { c.save(); c.translate(150 + i * 92, h / 2); c.rotate(Math.PI / 4); c.strokeStyle = i % 2 ? '#e8d6b0' : '#2d4a5c'; c.lineWidth = 10; c.strokeRect(-30, -30, 60, 60); c.restore(); }
  for (let i = 0; i < 5000; i++) { c.fillStyle = `rgba(0,0,0,${0.05 * hash(i)})`; c.fillRect(hash(i * 3) * w, hash(i * 7) * h, 2, 2); }
});
add(new THREE.PlaneGeometry(3.4, 2.2), mat(0xffffff, 0.98, 0, { map: rugTex }), 0, 0.006, -1.45).rotation.x = -Math.PI / 2;

// couch
const fabTex = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { c.fillStyle = `rgba(0,0,0,${0.08 * hash(i)})`; c.fillRect(hash(i * 3) * w, hash(i * 5) * h, 2, 2); } }, [4, 4]);
const couchMat = mat(0x3f6f73, 0.95, 0, { map: fabTex }), cushMat = mat(0x4a7e82, 0.95, 0, { map: fabTex });
const rbox = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, r);
add(rbox(2.5, 0.3, 0.95, 0.05), couchMat, 0, 0.2, -2.72);
for (const x of [-0.58, 0.58]) { add(rbox(1.14, 0.17, 0.86, 0.07), cushMat, x, 0.42, -2.66); add(rbox(1.12, 0.52, 0.24, 0.09), cushMat, x, 0.74, -3.06); }
add(rbox(2.5, 0.62, 0.2, 0.05), couchMat, 0, 0.56, -3.2);
for (const x of [-1.33, 1.33]) add(rbox(0.24, 0.62, 0.95, 0.08), couchMat, x, 0.36, -2.72);
for (const [x, z] of [[-1.15, -2.35], [1.15, -2.35], [-1.15, -3.1], [1.15, -3.1]]) add(new THREE.CylinderGeometry(0.025, 0.018, 0.06, 10), mat(0x2a1a10, 0.5), x, 0.03, z);
// throw pillows
add(rbox(0.36, 0.34, 0.12, 0.06), mat(0xd9a441, 0.95), -1.0, 0.68, -2.92).rotation.z = 0.2;
add(rbox(0.36, 0.34, 0.12, 0.06), mat(0xe8d6b0, 0.95), 1.0, 0.68, -2.92).rotation.z = -0.15;
// knitted blanket over the right arm
add(rbox(0.5, 0.04, 0.8, 0.02), mat(0xc96a5a, 0.98), 1.28, 0.69, -2.7);

// coffee table (wood top, black legs)
const TBL = { x: 0, z: -1.25, y: 0.44 };
add(rbox(1.3, 0.05, 0.7, 0.02), mat(0x8a5a34, 0.45), TBL.x, TBL.y - 0.025, TBL.z);
for (const [x, z] of [[-0.58, -0.28], [0.58, -0.28], [-0.58, 0.28], [0.58, 0.28]]) add(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), mat(0x1a1612, 0.4, 0.4), TBL.x + x, 0.21, TBL.z + z);
add(rbox(1.2, 0.02, 0.6, 0.01), mat(0x6b4429, 0.6), TBL.x, 0.12, TBL.z);
// mug + remote
add(new THREE.CylinderGeometry(0.04, 0.036, 0.09, 20), mat(0xf2efe6, 0.35), TBL.x - 0.5, TBL.y + 0.045, TBL.z + 0.18);
add(rbox(0.16, 0.02, 0.05, 0.008), mat(0x18181c, 0.4), TBL.x + 0.48, TBL.y + 0.01, TBL.z + 0.2).rotation.y = 0.4;

// floor lamp (left of the couch) and a side table with a small lamp + wedding photo (right)
add(new THREE.CylinderGeometry(0.13, 0.15, 0.03, 24), mat(0x1a1612, 0.4, 0.5), -1.75, 0.015, -2.9);
add(new THREE.CylinderGeometry(0.012, 0.012, 1.55, 8), mat(0x1a1612, 0.4, 0.5), -1.75, 0.78, -2.9);
const shadeMat = mat(0xf3e6c8, 0.9, 0, { emissive: new THREE.Color(1.0, 0.72, 0.4), emissiveIntensity: 0.9, side: THREE.DoubleSide });
add(new THREE.CylinderGeometry(0.17, 0.25, 0.3, 32, 1, true), shadeMat, -1.75, 1.62, -2.9, scene, false);
add(rbox(0.5, 0.5, 0.45, 0.03), mat(0x6b4429, 0.55), 1.78, 0.25, -2.85);
add(new THREE.SphereGeometry(0.09, 20, 14), mat(0xffffff, 0.3, 0, { emissive: new THREE.Color(1.0, 0.7, 0.4), emissiveIntensity: 1.2 }), 1.92, 0.62, -2.95, scene, false);
add(new THREE.CylinderGeometry(0.03, 0.05, 0.12, 12), mat(0x1a1612, 0.4), 1.92, 0.56, -2.95);
// wedding photo in a frame: drawn once from the bride and groom
const photoCv = Object.assign(document.createElement('canvas'), { width: 512, height: 640 }), pc = photoCv.getContext('2d');
{ const g = pc.createLinearGradient(0, 0, 0, 640); g.addColorStop(0, '#f6dcc0'); g.addColorStop(1, '#e8b9a0'); pc.fillStyle = g; pc.fillRect(0, 0, 512, 640);
  for (let i = 0; i < 40; i++) { pc.fillStyle = `rgba(255,255,255,${0.3 * hash(i)})`; pc.beginPath(); pc.arc(hash(i * 3) * 512, hash(i * 7) * 300, 6 + 18 * hash(i * 9), 0, 7); pc.fill(); }
  const tmp = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), tc = tmp.getContext('2d');
  drawChar(tc, CAST.groom, { t: 0.3, expr: 'laugh' }); pc.drawImage(tmp, 10, 70, 260, 520);
  drawChar(tc, CAST.bride, { t: 0.3, expr: 'laugh' }); pc.drawImage(tmp, 220, 70, 260, 520);
  pc.strokeStyle = '#c9a04a'; pc.lineWidth = 34; pc.strokeRect(0, 0, 512, 640); pc.strokeStyle = '#8a6a2a'; pc.lineWidth = 6; pc.strokeRect(18, 18, 476, 604); }
const photoTex = new THREE.CanvasTexture(photoCv); photoTex.colorSpace = THREE.SRGBColorSpace;
const photo = add(new THREE.BoxGeometry(0.2, 0.25, 0.015), [mat(0xc9a04a, 0.4, 0.6), mat(0xc9a04a, 0.4, 0.6), mat(0xc9a04a, 0.4, 0.6), mat(0xc9a04a, 0.4, 0.6), mat(0xffffff, 0.35, 0, { map: photoTex }), mat(0x6b4429, 0.6)], 1.66, 0.625, -2.78);
photo.rotation.set(-0.12, -0.35, 0);
// framed art above the couch
const artTex = canvasTex(640, 400, (c, w, h) => { c.fillStyle = '#efe4cc'; c.fillRect(0, 0, w, h); const cols = ['#d9a441', '#c96a5a', '#3f6f73', '#2d4a5c']; for (let i = 0; i < 7; i++) { c.fillStyle = cols[i % 4]; c.beginPath(); c.arc(80 + i * 80, 200 + 60 * Math.sin(i * 1.7), 40 + 30 * hash(i), 0, 7); c.fill(); } c.strokeStyle = '#1a1612'; c.lineWidth = 26; c.strokeRect(0, 0, w, h); });
add(new THREE.PlaneGeometry(1.3, 0.8), mat(0xffffff, 0.7, 0, { map: artTex }), -0.1, 1.72, ROOM.zb + 0.02, scene, false);
// wall calendar (left), redrawn when it flips through the years
const calCv = Object.assign(document.createElement('canvas'), { width: 384, height: 512 }), calc = calCv.getContext('2d');
const calTex = new THREE.CanvasTexture(calCv); calTex.colorSpace = THREE.SRGBColorSpace; let calShown = -1;
function drawCal(n) {
  if (n === calShown) return; calShown = n; const c = calc;
  c.fillStyle = '#fbf8f0'; c.fillRect(0, 0, 384, 512); c.fillStyle = '#c0392b'; c.fillRect(0, 0, 384, 150);
  c.fillStyle = '#fff'; c.font = '900 54px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('YEAR', 192, 52); c.font = '900 92px Montserrat'; c.fillText(String(n), 192, 112);
  c.fillStyle = '#c9c2b2'; for (let r = 0; r < 5; r++) for (let k = 0; k < 7; k++) c.fillRect(24 + k * 50, 180 + r * 62, 40, 46);
  c.fillStyle = '#46c23a'; for (let i = 0; i < 6; i++) { const k = Math.floor(hash(n * 11 + i) * 35); c.beginPath(); c.arc(44 + (k % 7) * 50, 203 + Math.floor(k / 7) * 62, 13, 0, 7); c.fill(); }   // green "bear days"
  c.fillStyle = '#555'; c.beginPath(); c.arc(192, 10, 8, 0, 7); c.fill(); calTex.needsUpdate = true;
}
drawCal(1);
const cal = add(new THREE.PlaneGeometry(0.42, 0.56), mat(0xffffff, 0.8, 0, { map: calTex }), -2.6, 1.55, ROOM.zb + 0.02, scene, false);
// bookshelf + plants
add(rbox(0.9, 1.9, 0.32, 0.02), mat(0x5a3a22, 0.6), -3.6, 0.95, -3.4);
const bookCols = [0xc0392b, 0x2d4a5c, 0xd9a441, 0x3f6f73, 0xe8d6b0, 0x6e1f33];
for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { if (hash(r * 20 + i) < 0.15) continue; const hgt = 0.2 + 0.1 * hash(r * 9 + i); add(new THREE.BoxGeometry(0.07, hgt, 0.22), mat(bookCols[Math.floor(hash(r * 5 + i * 3) * 6)], 0.8), -3.95 + i * 0.085, 0.2 + r * 0.45 + hgt / 2, -3.3); }
function plant(x, z, s = 1) {
  add(new THREE.CylinderGeometry(0.16 * s, 0.12 * s, 0.3 * s, 20), mat(0xe8d6b0, 0.6), x, 0.15 * s, z);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, l = add(new THREE.SphereGeometry(0.16 * s, 12, 8), mat(i % 2 ? 0x3e7d3a : 0x4f9446, 0.7), x + Math.cos(a) * 0.14 * s, (0.45 + 0.35 * hash(i + x)) * s, z + Math.sin(a) * 0.14 * s); l.scale.set(0.55, 1.4, 0.25); l.rotation.set(0.3 * Math.cos(a), a, 0.4 * Math.sin(a)); }
}
plant(-2.3, -3.2, 1.2); plant(3.7, -3.1, 1.4);
// TV stand on the front wall (behind the camera): only its blue glow is seen, plus in the wide shots
add(rbox(1.8, 0.5, 0.4, 0.03), mat(0x2a1f18, 0.5), 0, 0.25, ROOM.zf - 0.3);
const tvScreen = add(new THREE.PlaneGeometry(1.5, 0.85), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.75, 1.3) }), 0, 1.1, ROOM.zf - 0.35, scene, false); tvScreen.rotation.y = Math.PI;
// moving boxes, only in the newlywed flashback
const boxes = new THREE.Group(); scene.add(boxes); boxes.visible = false;
const boxTex = canvasTex(256, 256, (c) => { c.fillStyle = '#c19a6b'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#a07a4e'; c.fillRect(0, 110, 256, 36); c.fillStyle = '#3a2a1a'; c.font = '900 30px Montserrat'; c.textAlign = 'center'; c.fillText('KITCHEN', 128, 200); });
for (const [x, y, z, s, r] of [[-1.85, 0.22, -2.1, 0.44, 0.3], [-1.85, 0.62, -2.15, 0.36, -0.2], [1.9, 0.22, -1.9, 0.44, -0.4], [2.4, 0.2, -2.6, 0.4, 0.1], [-0.95, 0.18, -0.3, 0.36, 0.6]]) {
  const b = add(new THREE.BoxGeometry(s, s, s), mat(0xffffff, 0.85, 0, { map: boxTex }), x, y, z, boxes); b.rotation.y = r; }

// ---------- candy: gummy bears (merged spheres), lentil candies, wrapped chews, a lime and a strawberry ----------
const bearGeo = (() => {
  const parts = [], put = (r, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 32, 24); g.scale(sx, sy, sz); g.translate(x, y, z); parts.push(g); };
  put(0.5, 0, 0.95, 0, 1, 0.92, 0.8); put(0.2, -0.36, 1.33, 0, 1, 1, 0.7); put(0.2, 0.36, 1.33, 0, 1, 1, 0.7); put(0.16, 0, 0.84, 0.36, 1.3, 0.9, 0.7);
  put(0.62, 0, 0.18, 0, 0.95, 1.1, 0.78); put(0.24, -0.6, 0.45, 0.06, 1, 0.8, 0.8); put(0.24, 0.6, 0.45, 0.06, 1, 0.8, 0.8);
  put(0.28, -0.34, -0.48, 0.1, 1, 0.75, 0.9); put(0.28, 0.34, -0.48, 0.1, 1, 0.75, 0.9);
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed())); g.computeVertexNormals(); g.translate(0, 0.78, 0); g.scale(0.011, 0.011, 0.011); return g;   // ~2.4 cm tall, sits on y = 0
})();
const BEARC = { green: 0x3cc22e, orange: 0xff7a10, red: 0xe81830, yellow: 0xffc80a, white: 0xf2ead8 };
const gummyMat = {}; for (const [k, v] of Object.entries(BEARC)) gummyMat[k] = new THREE.MeshPhysicalMaterial({ color: v, roughness: 0.18, clearcoat: 0.8, clearcoatRoughness: 0.15, emissive: new THREE.Color(v), emissiveIntensity: 0.28, sheen: 0.4 });
function makeBear(col, x, y, z, s = 1, ry = 0) { const m = new THREE.Mesh(bearGeo, gummyMat[col]); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; scene.add(m); return m; }
const lentilGeo = new THREE.SphereGeometry(0.008, 16, 10); lentilGeo.scale(1, 0.55, 1);
const lentilCols = [0xe81830, 0xff7a10, 0xffc80a, 0x3cc22e, 0x7b2fbf].map((c) => mat(c, 0.25, 0, { emissive: new THREE.Color(c), emissiveIntensity: 0.12 }));
const chewTex = canvasTex(128, 128, (c) => { c.fillStyle = '#ff8a1c'; c.fillRect(0, 0, 128, 128); c.fillStyle = 'rgba(255,255,255,0.85)'; c.font = '900 34px Montserrat'; c.textAlign = 'center'; c.fillText('CHEW', 64, 76); c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(8, 8, 112, 112); });
const chewMat = mat(0xffffff, 0.35, 0, { map: chewTex });
const chewGeo = new RoundedBoxGeometry(0.026, 0.012, 0.026, 2, 0.003);
// the candy on the coffee table, in named groups so each shot can dress the table
const candy = { bowl: new THREE.Group(), piles: new THREE.Group(), sort: [], fly: [], hero: null, lime: null, berry: null };
scene.add(candy.bowl, candy.piles);
// glass bowl with a mix
add(new THREE.CylinderGeometry(0.11, 0.07, 0.06, 32, 1, true), mat(0xdfeaf2, 0.05, 0.1, { transparent: true, opacity: 0.35, side: THREE.DoubleSide }), 0, TBL.y + 0.03, 0, candy.bowl, false);
candy.bowl.position.set(TBL.x - 0.22, 0, TBL.z - 0.08);
{ const cols = ['green', 'orange', 'red', 'yellow', 'white']; for (let i = 0; i < 26; i++) { const a = hash(i + 3) * 6.283, r = 0.08 * Math.sqrt(hash(i + 9)); const b = new THREE.Mesh(bearGeo, gummyMat[cols[i % 5]]); b.position.set(Math.cos(a) * r, TBL.y + 0.01 + 0.012 * hash(i), Math.sin(a) * r); b.rotation.set(1.2 * hash(i + 1) - 0.6, a * 3, 1.4 * hash(i + 2) - 0.7); b.castShadow = true; candy.bowl.add(b); } }
// three piles for the "Orange chews, lentils, gummy bears" dolly
const pileAt = [[-0.19, 'chew'], [0.0, 'lentil'], [0.19, 'bear']];   // piles run front-to-back so the tall frame sees all three
for (const [px, kind] of pileAt) {
  const g = new THREE.Group(); g.position.set(TBL.x, TBL.y, TBL.z + 0.04 + px); g.userData.kind = kind; candy.piles.add(g);
  for (let i = 0; i < (kind === 'lentil' ? 60 : 18); i++) {
    const a = hash(i * 7 + px * 10) * 6.283, r = (kind === 'lentil' ? 0.07 : 0.075) * Math.sqrt(hash(i * 3 + px * 5)), y = 0.006 + (kind === 'lentil' ? 0.022 : 0.03) * (1 - r / 0.08) * hash(i + 4);
    const m = kind === 'chew' ? new THREE.Mesh(chewGeo, chewMat) : kind === 'lentil' ? new THREE.Mesh(lentilGeo, lentilCols[i % 5]) : new THREE.Mesh(bearGeo, gummyMat[['green', 'orange', 'red', 'yellow', 'white'][i % 5]]);
    m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); m.rotation.set(0.6 * hash(i + 1) - 0.3 + (kind === 'bear' ? -1.3 : 0), a * 2, 0.5 * hash(i + 2) - 0.25); m.castShadow = m.receiveShadow = true; m.userData.d = hash(i * 13 + px);
    g.add(m);
  }
}
// sorting: her pile (left) and his pile (right); orange and green bears slide over to him
const SORT = [];
for (let i = 0; i < 22; i++) { const col = ['green', 'orange', 'red', 'yellow', 'white', 'green', 'orange'][i % 7]; const toHim = col === 'green' || col === 'orange';
  const a = hash(i + 50) * 6.283, r = 0.04 * Math.sqrt(hash(i + 60)); const from = V(TBL.x - 0.065 + Math.cos(a) * r, TBL.y + 0.007, TBL.z + 0.05 + Math.sin(a) * r);
  const to = toHim ? V(TBL.x + 0.065 + Math.cos(a * 1.7) * r, TBL.y + 0.007, TBL.z + 0.05 + Math.sin(a * 1.7) * r) : from.clone();
  const m = makeBear(col, from.x, from.y, from.z, 1.5, a); m.rotation.x = -1.45; m.visible = false; SORT.push({ m, from, to, toHim, col, d: hash(i + 70) }); }
// hero bear for the macro shots + a lime and a strawberry that pop in beside it
const HERO = V(TBL.x + 0.12, TBL.y, TBL.z + 0.2);
candy.hero = makeBear('green', HERO.x, HERO.y, HERO.z, 2.2, -0.25); candy.hero.visible = false;
candy.lime = new THREE.Group(); scene.add(candy.lime); candy.lime.visible = false;
{ const lg = new THREE.SphereGeometry(0.035, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2); const half = add(lg, mat(0x5fae2e, 0.45), 0, 0, 0, candy.lime); half.rotation.x = -Math.PI / 2;
  const face = canvasTex(256, 256, (c) => { c.fillStyle = '#5fae2e'; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill(); c.fillStyle = '#e8f5b8'; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.fill(); c.fillStyle = '#b7dd5a';
    for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(128, 128); c.arc(128, 128, 100, i * 0.698 + 0.06, (i + 1) * 0.698 - 0.06); c.closePath(); c.fill(); } });
  add(new THREE.CircleGeometry(0.035, 40), mat(0xffffff, 0.3, 0, { map: face }), 0, 0, 0.0005, candy.lime, false); candy.lime.rotation.x = -0.25; }
candy.berry = new THREE.Group(); scene.add(candy.berry); candy.berry.visible = false;
{ const pts = []; for (let i = 0; i <= 20; i++) { const k = i / 20; pts.push(new THREE.Vector2(0.034 * Math.sin(Math.PI * Math.pow(k, 0.8)) * (1 - 0.25 * k), -0.04 + 0.075 * k)); }
  const seeds = canvasTex(256, 256, (c) => { c.fillStyle = '#e0222f'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 90; i++) { c.fillStyle = '#ffe07a'; c.beginPath(); c.ellipse((i % 10) * 26 + 13 * (Math.floor(i / 10) % 2), Math.floor(i / 10) * 29 + 10, 3, 5, 0, 0, 7); c.fill(); } }, [1, 1]);
  add(new THREE.LatheGeometry(pts, 40), mat(0xffffff, 0.3, 0, { map: seeds, emissive: new THREE.Color(0.25, 0.02, 0.03) }), 0, 0, 0, candy.berry);
  for (let i = 0; i < 6; i++) { const l = add(new THREE.ConeGeometry(0.012, 0.035, 6), mat(0x2f8a2a, 0.6), Math.cos(i * 1.05) * 0.012, 0.037, Math.sin(i * 1.05) * 0.012, candy.berry); l.rotation.set(Math.sin(i * 1.05) * 1.3, 0, -Math.cos(i * 1.05) * 1.3); } }

// ---------- the gummy bag: front and a readable back with the flavour list ----------
const bagFront = canvasTex(512, 704, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#e2303a'); g.addColorStop(1, '#a8141e'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(255,255,255,0.12)'; for (let i = 0; i < 12; i++) c.fillRect(0, 10 + i * 6, w, 2);
  c.textAlign = 'center'; c.lineJoin = 'round'; c.font = '900 104px Montserrat'; c.lineWidth = 16; c.strokeStyle = '#5a0a10'; c.strokeText('GUMMY', w / 2, 210); c.fillStyle = '#ffd21f'; c.fillText('GUMMY', w / 2, 210);
  c.strokeText('BEARS', w / 2, 320); c.fillText('BEARS', w / 2, 320);
  const tmp = { green: '#46c23a', orange: '#ff8a1c', yellow: '#ffd21f', red: '#ff5a6a', white: '#f4efe4' };
  Object.values(tmp).forEach((col, i) => { const x = 90 + i * 83, y = 500 + (i % 2) * 40; c.fillStyle = col; c.strokeStyle = '#3a0a0a'; c.lineWidth = 6;
    for (const [bx, by, r] of [[-15, -38, 9], [15, -38, 9], [0, -24, 19], [0, 10, 24], [-21, -2, 8], [21, -2, 8], [-13, 32, 10], [13, 32, 10]]) { c.beginPath(); c.arc(x + bx, y + by, r, 0, 7); c.fill(); c.stroke(); } });
  c.fillStyle = '#fff'; c.font = '800 30px Montserrat'; c.fillText('FRUIT FLAVOURS', w / 2, 650);
});
const backCv = Object.assign(document.createElement('canvas'), { width: 512, height: 704 }), bc = backCv.getContext('2d');
const bagBack = new THREE.CanvasTexture(backCv); bagBack.colorSpace = THREE.SRGBColorSpace; bagBack.anisotropy = 8; let backHi = -1;
const FLAVOURS = [['RED', 'RASPBERRY', '#e8263a'], ['ORANGE', 'ORANGE', '#ff8a1c'], ['YELLOW', 'LEMON', '#ffd21f'], ['GREEN', 'STRAWBERRY', '#3cc22e'], ['WHITE', 'PINEAPPLE', '#f4efe4']];
function drawBack(hi) {   // hi 0..1: the ring drawn around the green row
  hi = Math.round(hi * 20) / 20; if (hi === backHi) return; backHi = hi; const c = bc, w = 512, h = 704;
  c.fillStyle = '#f7f1e3'; c.fillRect(0, 0, w, h); c.fillStyle = '#d6262e'; c.fillRect(0, 0, w, 120);
  c.fillStyle = '#fff'; c.font = '900 64px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FLAVOURS', w / 2, 64);
  FLAVOURS.forEach(([cn, fl, col], i) => { const y = 190 + i * 104;
    c.fillStyle = col; c.strokeStyle = '#222'; c.lineWidth = 5; c.beginPath(); c.arc(70, y, 30, 0, 7); c.fill(); c.stroke();
    c.textAlign = 'left'; c.fillStyle = '#5a5248'; c.font = '700 30px Montserrat'; c.fillText(cn + ' =', 120, y - 18); c.fillStyle = '#1a1612'; c.font = '900 46px Montserrat'; c.fillText(fl, 120, y + 22); });
  if (hi > 0) { const y = 190 + 3 * 104; c.save(); c.strokeStyle = '#ff2d55'; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.ellipse(w / 2 + 10, y + 4, 240, 64, -0.03, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hi); c.stroke(); c.restore(); }
  c.fillStyle = '#8a8070'; c.font = '600 22px Montserrat'; c.textAlign = 'center'; c.fillText('Ingredients: glucose syrup, sugar, gelatine, fruit juice...', w / 2, 690);
  bagBack.needsUpdate = true;
}
drawBack(0);
const bagSide = mat(0xb81c26, 0.35, 0.15);
const bagGeo = new RoundedBoxGeometry(0.16, 0.22, 0.035, 3, 0.012);
const bagMats = [bagSide, bagSide, bagSide, bagSide, mat(0xffffff, 0.28, 0.08, { map: bagFront }), mat(0xffffff, 0.35, 0.02, { map: bagBack })];
function makeBag() { const m = new THREE.Mesh(bagGeo, bagMats); m.castShadow = m.receiveShadow = true; scene.add(m); m.visible = false; return m; }
const heroBag = makeBag();
const pileBags = Array.from({ length: 13 }, () => makeBag());

// ---------- characters: one canvas-textured billboard each ----------
const people = {};
const contactTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
for (const id of Object.keys(CAST)) {
  const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const h = 1.55;
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16, side: THREE.DoubleSide });
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const plane = add(new THREE.PlaneGeometry(h / 2, h), m, 0, h / 2 - 0.045, 0, g); plane.receiveShadow = false;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.32), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.006; g.add(shadow);
  people[id] = { cv, ctx: cv.getContext('2d'), tex, g, plane, shadow };
}

// ---------- lights: floor lamp + side lamp (warm), TV (cool, flickers), moon through the window, a shadow-casting key per setup ----------
const hemi = new THREE.HemisphereLight(0xffe2c0, 0x2a1d14, 0.35); scene.add(hemi);
const key = new THREE.SpotLight(0xffd6a8, 30, 14, 0.7, 0.6, 1.4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.camera.near = 0.3; scene.add(key, key.target);
const lampL = new THREE.PointLight(0xffb062, 5, 6, 1.6); lampL.position.set(-1.75, 1.55, -2.9); scene.add(lampL);
const lampR = new THREE.PointLight(0xffa452, 1.6, 3, 1.6); lampR.position.set(1.92, 0.75, -2.85); scene.add(lampR);
const tv = new THREE.SpotLight(0x8fb8ff, 9, 9, 0.75, 0.8, 1.2); tv.position.set(0, 1.1, ROOM.zf - 0.5); tv.target.position.set(0, 0.8, -2.6); scene.add(tv, tv.target);
const moon = new THREE.DirectionalLight(0x6f86c8, 0.35); moon.position.set(3, 3, -6); scene.add(moon);
const tableGlow = new THREE.PointLight(0xffc890, 0, 1.4, 1.6); tableGlow.position.set(TBL.x, TBL.y + 0.5, TBL.z + 0.35); scene.add(tableGlow);

// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const QUOTE = [RAW.findIndex((w) => /^wait/i.test(w[0]))]; while (QUOTE.length < 6) QUOTE.push(QUOTE[0] + QUOTE.length);   // "wait, have these always been strawberry?" is her line
const WORDS = RAW.map((w, i) => [w[0], w[1], w[2], QUOTE.includes(i) ? 'b' : 'n']);
const speaking = (t) => WORDS.some((w) => t >= w[1] - 0.02 && t <= w[2] + 0.04);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const SEAT = -0.08, SZ = -2.62, WX = -0.42, HX_ = 0.42, HEAD = 1.1;
const KEY = {
  couch: { pos: V(1.4, 2.6, 0.3), at: V(0, 0.8, -2.6), I: 16 }, couchL: { pos: V(-1.3, 2.6, 0.2), at: V(0, 0.8, -2.6), I: 16 },
  table: { pos: V(-0.7, 1.7, -0.2), at: V(TBL.x, TBL.y, TBL.z), I: 8 }, wall: { pos: V(-1.0, 2.5, -0.6), at: V(-2.6, 1.5, -3.5), I: 10 },
  room: { pos: V(1.6, 2.7, 1.5), at: V(0, 0.6, -2.0), I: 20 }, photo: { pos: V(0.6, 1.8, -1.2), at: V(1.66, 0.62, -2.78), I: 6 },
};
// camera helpers: every move drifts the same way (screen right) and pushes in, so cuts carry the momentum
const close = (x, za, zb, dx = 0.1, y = 1.13, fov = 34) => ({ a: V(x - dx * 1.9, y, SZ + za * 1.9), b: V(x + dx * 0.76, y - 0.02, SZ + zb * 1.9), look: V(x, HEAD - 0.06, SZ), fov, focus: V(x, HEAD, SZ), ap: 0.012 });
const two = (za, zb, y = 1.18, fov = 42) => ({ a: V(-0.3, y + 0.05, SZ + za * 1.7), b: V(0.08, y, SZ + zb * 1.7), look: V(0, 0.9, SZ), fov, focus: V(0, 1.0, SZ), ap: 0.01 });
const T0 = V(TBL.x, TBL.y, TBL.z + 0.05);
const WF = (ps) => ['wife', WX, SZ, ps, SEAT], Hb = (ps) => ['hub', HX_, SZ, ps, SEAT];
const happy = { expr: 'neutral' };

const SHOTS = [
  // 1  "My wife spent 13 years giving me candy"  - she hands him a green bear
  { at: 0.0, key: KEY.couch, cam: two(2.15, 1.75, 1.16, 40), table: 'bowl',
    cast: [WF((tl, t) => ({ expr: 'laugh', arms: t < 1.2 ? 'give' : 'down', bearR: t < 1.2 ? 'green' : null, gaze: 1 })), Hb((tl, t) => ({ expr: 'smug', arms: t > 1.05 ? 'take' : 'down', bearL: t > 1.05 ? 'green' : null, gaze: -1 }))] },
  // 2  "she thought I hated."  - he holds it up to us
  { at: 1.55, key: KEY.couch, cam: close(HX_, 1.25, 1.0), table: 'bowl',
    cast: [WF({ expr: 'neutral', gaze: 1 }), Hb((tl, t) => ({ expr: t > 2.6 ? 'smug' : 'neutral', arms: 'take', bearL: 'green', gaze: t > 2.6 ? 0 : -1 }))] },
  // 3  "The problem? I knew she was wrong,"
  { at: 3.45, key: KEY.couch, cam: close(HX_, 0.92, 0.74, 0.08, 1.12, 32), table: 'bowl',
    cast: [Hb((tl, t) => ({ expr: 'smug', arms: 'eat', bearR: t < 4.5 ? 'green' : null, talk: t > 4.5, gaze: 0 }))] },
  // 4  "and I never corrected her."  - she doesn't notice
  { at: 5.25, key: KEY.couch, cam: two(1.6, 1.35, 1.14, 40), table: 'bowl',
    cast: [WF({ expr: 'neutral', gaze: -1, arms: 'eat', bearR: 'red' }), Hb((tl, t) => ({ expr: 'smug', gaze: -1, talk: true }))] },
  // 5  "She hates orange and lime flavoured sweets,"
  { at: 6.5, key: KEY.couchL, cam: close(WX, 1.05, 0.82), table: 'bowl',
    cast: [WF((tl, t) => ({ expr: t > 7.0 ? 'yuck' : 'neutral', arms: 'give', bearR: t < 7.55 ? 'orange' : 'green', gaze: 1 }))] },
  // 6  "but I love orange and don't mind lime."  (whip right)
  { at: 8.65, key: KEY.couch, cam: close(HX_, 1.0, 0.8), table: 'bowl',
    cast: [Hb((tl, t) => ({ expr: 'laugh', arms: 'take', bearL: t < 9.6 ? 'orange' : 'green', bob: true }))] },
  // 7  "So whenever we shared candy,"  - over the bowl, turning
  { at: 10.85, key: KEY.table, cam: { a: V(TBL.x - 0.45, TBL.y + 0.55, TBL.z + 0.18), b: V(TBL.x - 0.15, TBL.y + 0.5, TBL.z + 0.32), look: V(TBL.x - 0.22, TBL.y, TBL.z - 0.08), fov: 38, focus: V(TBL.x - 0.22, TBL.y + 0.03, TBL.z - 0.08), ap: 0.006 }, table: 'bowl', cast: [] },
  // 8  "she'd pick out the orange and green ones and pass them straight to me."
  { at: 12.35, key: KEY.table, cam: { a: V(TBL.x - 0.12, TBL.y + 0.42, TBL.z + 0.62), b: V(TBL.x + 0.06, TBL.y + 0.36, TBL.z + 0.52), look: V(TBL.x, TBL.y, TBL.z + 0.0), fov: 36, focus: V(TBL.x, TBL.y + 0.02, TBL.z + 0.05), ap: 0.004 }, table: 'sort', sortAt: [12.9, 14.9], cast: [] },
  // 9  "Orange chews, lentils, gummy bears,"  - one dolly along the table, each pile pops on its word
  { at: 15.2, key: KEY.table, cam: { a: V(TBL.x - 0.08, TBL.y + 0.6, TBL.z + 0.78), b: V(TBL.x + 0.05, TBL.y + 0.5, TBL.z + 0.64), look: V(TBL.x, TBL.y, TBL.z + 0.08), fov: 38, focus: V(TBL.x, TBL.y + 0.02, TBL.z + 0.05), ap: 0.003 },
    table: 'piles', pileAt: [15.28, 16.4, 17.1], cast: [] },
  // 10 "it became our little routine."  - wide, both content
  { at: 17.75, key: KEY.room, cam: two(3.3, 2.75, 1.35, 46), table: 'bowl',
    cast: [WF((tl, t) => ({ expr: 'laugh', arms: t > 18.3 ? 'give' : 'down', bearR: t > 18.3 ? 'green' : null, gaze: 1 })), Hb((tl, t) => ({ expr: 'laugh', arms: 'take', bearL: 'orange', bob: true }))] },
  // 11 "But there was one thing she didn't know."  - push in on her, eating happily
  { at: 19.1, key: KEY.couchL, cam: close(WX, 1.3, 0.85, 0.12, 1.14, 36), table: 'bowl',
    cast: [WF({ expr: 'neutral', arms: 'eat', bearR: 'red', talk: true, gaze: 0.3 }), Hb({ expr: 'smug', gaze: -1 })] },
  // 12 "The green Haribo gummy bears weren't lime,"  - macro on one green bear; a lime pops in beside it
  { at: 21.05, key: KEY.table, cam: { a: V(HERO.x - 0.1, HERO.y + 0.07, HERO.z + 0.19), b: V(HERO.x - 0.02, HERO.y + 0.07, HERO.z + 0.25), look: V(HERO.x + 0.025, HERO.y + 0.028, HERO.z - 0.01), fov: 34, focus: V(HERO.x, HERO.y + 0.03, HERO.z), ap: 0.0025 }, table: 'hero', limeAt: 22.7, cast: [] },
  // 13 "they were strawberry."  (punch-in)  - the lime is gone, a strawberry pops in
  { at: 23.3, key: KEY.table, cam: { a: V(HERO.x + 0.0, HERO.y + 0.06, HERO.z + 0.2), b: V(HERO.x + 0.01, HERO.y + 0.055, HERO.z + 0.17), look: V(HERO.x + 0.025, HERO.y + 0.028, HERO.z - 0.01), fov: 34, focus: V(HERO.x, HERO.y + 0.03, HERO.z), ap: 0.002 }, table: 'hero', berryAt: 23.6, cast: [] },
  // 14 "I discovered this shortly after we got married"  - the newlyweds among moving boxes (warm old-photo look)
  { at: 24.3, key: KEY.room, mood: 'flash', cam: two(2.9, 2.35, 1.3, 46), table: 'none',
    cast: [['bride', WX, SZ, { expr: 'laugh', gaze: 1 }, SEAT], ['groom', HX_, SZ, (tl, t) => ({ expr: 'neutral', arms: 'read', gaze: 0, gazeY: 1 }), SEAT]] },
  // 15 "when I read the back of the package,"  - the label, the green row circled
  { at: 26.15, key: KEY.couch, mood: 'flash', cam: { a: V(HX_ - 0.06, 0.92, SZ + 1.2), b: V(HX_ + 0.0, 0.9, SZ + 1.02), look: V(HX_, 0.93, SZ + 0.32), fov: 32, focus: V(HX_, 0.86, SZ + 0.32), ap: 0.004 }, table: 'none', bag: { x: HX_, y: 0.86, z: SZ + 0.32, back: true, ringAt: [26.75, 27.35] },
    cast: [['groom', HX_, SZ, { expr: 'shock', arms: 'read', gazeY: 1 }, SEAT]] },
  // 16 "and for some reason, I decided not to tell her."
  { at: 27.55, key: KEY.couch, mood: 'flash', cam: close(HX_ - 0.12, 1.15, 0.85, 0.12, 1.14, 38), table: 'none',
    cast: [['bride', WX, SZ, { expr: 'laugh', gaze: 1 }, SEAT], ['groom', HX_, SZ, (tl, t) => ({ expr: 'smug', arms: t > 28.9 ? 'zip' : 'read', gaze: t > 28.9 ? 0 : -1 }), SEAT]] },
  // 17 "So for the next 13 years,"  - the calendar flips
  { at: 30.3, key: KEY.wall, cam: { a: V(-2.35, 1.52, -2.25), b: V(-2.5, 1.54, -2.75), look: V(-2.6, 1.55, ROOM.zb), fov: 40, focus: V(-2.6, 1.55, ROOM.zb), ap: 0.004 }, table: 'bowl', calAt: [30.55, 31.95], cast: [] },
  // 18 "every time she bought gummy bears,"  - bags pile up on the table
  { at: 32.2, key: KEY.table, cam: { a: V(TBL.x - 0.15, TBL.y + 0.75, TBL.z + 0.85), b: V(TBL.x + 0.05, TBL.y + 0.85, TBL.z + 0.7), look: V(TBL.x, TBL.y + 0.04, TBL.z + 0.02), fov: 40, focus: V(TBL.x, TBL.y + 0.1, TBL.z), ap: 0.004 }, table: 'bags', bagsAt: 32.3, cast: [] },
  // 19 "she'd pick out the green ones, hand them to me,"
  { at: 33.75, key: KEY.couch, cam: two(1.75, 1.45, 1.15, 40), table: 'bags',
    cast: [WF((tl, t) => ({ expr: 'neutral', arms: t < 35.2 ? 'give' : 'down', bearR: t < 35.2 ? 'green' : null, gaze: 1 })), Hb((tl, t) => ({ expr: 'laugh', arms: 'take', bearL: t > 35.05 ? 'green' : null, gaze: -1 }))] },
  // 20 "and I'd happily eat them."
  { at: 35.7, key: KEY.couch, cam: close(HX_, 1.0, 0.8), table: 'bags',
    cast: [Hb((tl, t) => ({ expr: 'laugh', arms: 'eat', bearR: t < 36.4 ? 'green' : null, talk: t > 36.4, bob: true }))] },
  // 21 "I never corrected her."
  { at: 36.95, key: KEY.couch, cam: close(HX_, 0.95, 0.78, 0.08, 1.13, 34), table: 'bags', cast: [WF({ expr: 'neutral', gaze: 1 }), Hb({ expr: 'smug', gaze: 0 })] },
  // 22 "Not once."
  { at: 38.25, key: KEY.couch, cam: close(HX_, 0.7, 0.6, 0.05, 1.12, 30), table: 'bags', cast: [Hb({ expr: 'smug', gaze: 0 })] },
  // 23 "Then, last night, everything changed."  (whip)  - the whole room
  { at: 39.1, key: KEY.room, mood: 'night', cam: { a: V(-0.6, 1.75, 2.4), b: V(-0.1, 1.55, 1.45), look: V(0, 0.75, -2.4), fov: 46, focus: V(0, 0.9, -2.6), ap: 0.004 }, table: 'bag',
    cast: [WF({ expr: 'neutral', gaze: 1 }), Hb({ expr: 'neutral', gaze: -1 })] },
  // 24 "We were sharing another bag when she started handing me the orange and green bears,"
  { at: 41.4, key: KEY.couch, mood: 'night', cam: two(1.8, 1.4, 1.15, 40), table: 'bag',
    cast: [WF((tl, t) => ({ expr: 'neutral', arms: 'give', bearR: t < 43.9 ? 'orange' : 'green', gaze: 1 })), Hb((tl, t) => ({ expr: 'laugh', arms: t > 43.4 ? 'take' : 'down', bearL: t > 43.4 ? 'orange' : null, gaze: -1 }))] },
  // 25 "just like she always did."  - the pile slides over to him
  { at: 44.7, key: KEY.table, mood: 'night', cam: { a: V(TBL.x - 0.06, TBL.y + 0.38, TBL.z + 0.56), b: V(TBL.x + 0.1, TBL.y + 0.33, TBL.z + 0.48), look: V(TBL.x + 0.02, TBL.y, TBL.z + 0.0), fov: 36, focus: V(TBL.x, TBL.y + 0.02, TBL.z + 0.05), ap: 0.004 }, table: 'sort', sortAt: [44.75, 45.65], cast: [] },
  // 26 "But this time, she turned the package around"
  { at: 45.7, key: KEY.couchL, mood: 'night', cam: close(WX, 1.1, 0.9, 0.1, 1.08, 38), table: 'none', bag: { x: WX + 0.02, y: 0.8, z: SZ + 0.36, turn: [46.8, 47.45] },
    cast: [WF((tl, t) => ({ expr: t > 47.4 ? 'squint' : 'neutral', arms: 'read', gazeY: 1 }))] },
  // 27 "and started reading the flavours."  - down the list to the green row
  { at: 47.75, key: KEY.couchL, mood: 'night', cam: { a: V(WX - 0.03, 0.86, SZ + 0.98), b: V(WX + 0.03, 0.84, SZ + 0.84), look: V(WX + 0.02, 0.86, SZ + 0.36), fov: 30, focus: V(WX + 0.02, 0.8, SZ + 0.36), ap: 0.003 }, table: 'none', bag: { x: WX + 0.02, y: 0.8, z: SZ + 0.36, back: true, ringAt: [48.55, 49.2] },
    cast: [WF({ expr: 'squint', arms: 'read', gazeY: 1 })] },
  // 28 "I watched her face change."
  { at: 49.4, key: KEY.couchL, mood: 'night', cam: close(WX, 0.95, 0.68, 0.06, 1.12, 32), table: 'none',
    cast: [WF((tl, t) => ({ expr: t > 50.3 ? 'shock' : 'squint', arms: 'read', prop: 'bagBack', gazeY: t > 50.3 ? 0 : 1 }))] },
  // 29 "She looked at the bag,"
  { at: 51.05, key: KEY.couchL, mood: 'night', cam: close(WX, 0.85, 0.75, 0.05, 1.1, 34), table: 'none',
    cast: [WF({ expr: 'confused', arms: 'read', prop: 'bagBack', gazeY: 1 })] },
  // 30 "then at me,"  (whip right)
  { at: 52.1, key: KEY.couch, mood: 'night', cam: close(HX_, 0.85, 0.7, 0.06, 1.12, 32), table: 'none', cast: [Hb({ expr: 'awkward', sweat: true, gaze: -1 })] },
  // 31 "and asked,"
  { at: 52.9, key: KEY.couchL, mood: 'night', cam: close(WX, 1.0, 0.85, 0.06, 1.12, 34), table: 'none', cast: [WF({ expr: 'squint', arms: 'read', prop: 'bagBack', gaze: 1 })] },
  // 32 "wait, have these always been strawberry?"  (punch-in)
  { at: 53.55, key: KEY.couchL, mood: 'night', cam: close(WX, 0.72, 0.6, 0.05, 1.12, 30), table: 'none', cast: [WF((tl, t) => ({ expr: 'squint', arms: 'read', prop: 'bagBack', talk: speaking(t), gaze: 1 }))] },
  // 33 "I knew exactly where this was going."
  { at: 55.6, key: KEY.couch, mood: 'night', cam: close(HX_, 0.95, 0.75), table: 'none', cast: [Hb({ expr: 'awkward', sweat: true, gaze: -1 })] },
  // 34 "She asked if I'd known, and I admitted I had."
  { at: 57.35, key: KEY.couch, mood: 'night', cam: two(1.55, 1.35, 1.14, 40), table: 'none',
    cast: [WF((tl, t) => ({ expr: 'squint', arms: 'read', prop: 'bagBack', gaze: 1, talk: t < 58.8 })), Hb((tl, t) => ({ expr: 'awkward', sweat: true, gaze: -1, bob: t > 59.3 }))] },
  // 35 "Then she asked how long?"
  { at: 60.25, key: KEY.couchL, mood: 'night', cam: close(WX, 0.9, 0.72), table: 'none', cast: [WF({ expr: 'angry', arms: 'down', gaze: 1, talk: true })] },
  // 36 "Thirteen years."  (punch-in)
  { at: 61.95, key: KEY.couch, mood: 'night', cam: close(HX_, 0.72, 0.62, 0.04, 1.12, 30), table: 'none', cast: [Hb({ expr: 'awkward', arms: 'shrug', sweat: true, gaze: -1 })] },
  // 37 "She couldn't believe I'd let her give me her favourite flavour"  - she jumps up
  { at: 63.15, key: KEY.room, mood: 'night', cam: two(2.4, 2.0, 1.12, 44), table: 'bag',
    cast: [['wife', (tl, t) => lerp(WX, -0.6, smooth(seg(t, 63.35, 63.75))), (tl, t) => lerp(SZ, -1.98, smooth(seg(t, 63.35, 63.75))), { expr: 'angry', arms: 'hips', gaze: 1, talk: true }, (tl, t) => lerp(SEAT, 0, pop(t, 63.35, 0.35))],
      Hb({ expr: 'awkward', sweat: true, gaze: -1 })] },
  // 38 "for our entire marriage"  - the wedding photo
  { at: 65.95, key: KEY.photo, mood: 'night', cam: { a: V(1.76, 0.8, -2.15), b: V(1.7, 0.72, -2.38), look: V(1.66, 0.63, -2.78), fov: 36, focus: V(1.66, 0.63, -2.78), ap: 0.006 }, table: 'bag', cast: [] },
  // 39 "without saying a word."
  { at: 67.0, key: KEY.couch, mood: 'night', cam: close(HX_, 0.95, 0.78), table: 'bag', cast: [Hb({ expr: 'awkward', arms: 'zip', sweat: true, gaze: -1 })] },
  // 40 "And her revenge?"
  { at: 68.25, key: KEY.couchL, mood: 'night', cam: close(WX, 0.95, 0.72), table: 'bag', cast: [WF({ expr: 'smug', arms: 'give', bearR: 'orange', gaze: 1 })] },
  // 41 "She started eating the orange ones herself,"
  { at: 69.1, key: KEY.couch, mood: 'night', cam: two(1.6, 1.35, 1.14, 40), table: 'bag',
    cast: [WF((tl, t) => ({ expr: 'smug', arms: 'eat', bearR: t < 69.9 ? 'orange' : null, talk: t > 69.9, gaze: 1 })), Hb({ expr: 'shock', arms: 'take', gaze: -1 })] },
  // 42 "just to make sure I couldn't have them either."
  { at: 71.2, key: KEY.couch, mood: 'night', cam: close(HX_, 0.95, 0.76), table: 'bag', cast: [Hb({ expr: 'awkward', arms: 'take', gaze: -1 })] },
  // 43 "After 13 years, my little secret finally came out."  - pull back, the room, the calendar at 13
  { at: 73.1, key: KEY.room, mood: 'night', cam: { a: V(-0.2, 1.3, 0.0), b: V(0.15, 1.6, 1.0), look: V(-0.3, 0.95, -2.8), fov: 46, focus: V(0, 1.0, -2.6), ap: 0.004 }, table: 'bag',
    cast: [WF((tl, t) => ({ expr: 'smug', arms: 'eat', bearR: (t % 1.6) < 0.8 ? 'orange' : null, talk: (t % 1.6) > 0.8, gaze: 1 })), Hb({ expr: 'awkward', gaze: -1 })] },
  // 44 "And apparently, the one thing more powerful than a husband's love for gummy bears"
  { at: 76.35, key: KEY.couch, mood: 'night', cam: close(HX_, 1.05, 0.74, 0.1, 1.12, 34), table: 'bag', cast: [Hb((tl, t) => ({ expr: t > 79.0 ? 'neutral' : 'awkward', gaze: -0.6, gazeY: 0.8 }))] },
  // 45 "is a wife's desire for revenge."  - she eats the last orange one, right at us
  { at: 79.7, key: KEY.couchL, mood: 'night', cam: close(WX, 0.92, 0.66, 0.06, 1.12, 32), table: 'bag', cast: [WF((tl, t) => ({ expr: t > 81.25 ? 'laugh' : 'smug', arms: 'eat', bearR: t < 80.9 ? 'orange' : null, talk: t > 80.9 && t < 81.25, gaze: 0 }))] },
];
export const total = 82.5;
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'warm'; });
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.at) s = x; return s; };

// ---------- transitions: designed into the camera. Whips only where the story turns sideways, punch-ins only on the 3 big beats ----------
export const TRANS = { 8.65: ['whip', 1], 23.3: ['zoom'], 24.3: ['whip', 1], 39.1: ['whip', 1], 52.1: ['whip', 1], 53.55: ['zoom'], 61.95: ['zoom'] };
// No hard cuts: every cut is a camera move that carries you into the next shot (owner's rule: "every transition sends you somewhere").
//  push  - next shot is closer / same subject: fly forward through the cut and keep going
//  pull  - next shot is wider: fly back through the cut and land in the wide
//  whip  - next shot is the other person / another part of the room: whip toward where it is (wife left, husband right)
//  zoom  - the 3 big punch-ins (in TRANS above)
export const T_OUT = 0.2, T_IN = 0.25, W_OUT = 0.12, W_IN = 0.15;
const camDist = (c, p) => c[p].distanceTo(c.look);
function kindOf(s, n) {
  if (TRANS[n.at]) return TRANS[n.at];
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
  const macro = s.key === KEY.table;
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

// ---------- dress the table for the shot ----------
const pileState = (g, k) => g.children.forEach((m) => { const p = clamp(k * 1.6 - m.userData.d * 0.6); m.scale.setScalar(backOut(p)); m.visible = p > 0; });
function dress(s, t) {
  const tb = s.table;
  candy.bowl.visible = tb === 'bowl' || tb === 'bag' || tb === 'bags';
  candy.piles.visible = tb === 'piles';
  if (tb === 'piles') candy.piles.children.forEach((g, i) => pileState(g, seg(t, s.pileAt[i] - 0.05, s.pileAt[i] + 0.45)));
  for (const S of SORT) {
    S.m.visible = tb === 'sort';
    if (tb === 'sort') { const [a, b] = s.sortAt, st = a + S.d * (b - a - 0.4), k = S.toHim ? smooth(seg(t, st, st + 0.4)) : 0;
      S.m.position.lerpVectors(S.from, S.to, k); S.m.position.y = S.from.y + 0.05 * Math.sin(Math.PI * k); }
  }
  candy.hero.visible = tb === 'hero';
  candy.lime.visible = tb === 'hero' && s.limeAt !== undefined && t >= s.limeAt;
  if (candy.lime.visible) { const k = pop(t, s.limeAt, 0.3); candy.lime.position.set(HERO.x + 0.05, HERO.y + 0.022, HERO.z - 0.035); candy.lime.scale.setScalar(Math.max(0.001, k * 0.6)); }
  candy.berry.visible = tb === 'hero' && s.berryAt !== undefined && t >= s.berryAt;
  if (candy.berry.visible) { const k = pop(t, s.berryAt, 0.3); candy.berry.position.set(HERO.x + 0.05, HERO.y + 0.024, HERO.z - 0.035); candy.berry.scale.setScalar(Math.max(0.001, k * 0.6)); candy.berry.rotation.y = t * 0.8; }
  if (tb === 'hero') candy.hero.rotation.y = -0.25 + 0.35 * Math.sin((t - 21) * 0.9);
  // the bag: on the table, held in front of someone, or a whole pile of them
  heroBag.visible = tb === 'bag' || !!s.bag;
  if (s.bag) { const b = s.bag; heroBag.position.set(b.x, b.y, b.z); heroBag.rotation.set(-0.08, b.turn ? Math.PI * smooth(seg(t, b.turn[0], b.turn[1])) : b.back ? Math.PI : 0, 0.03);
    drawBack(b.ringAt ? easeInOut(seg(t, b.ringAt[0], b.ringAt[1])) : 0); }
  else if (tb === 'bag') { heroBag.position.set(TBL.x + 0.18, TBL.y + 0.018, TBL.z - 0.02); heroBag.rotation.set(-Math.PI / 2, 0, 0.5); drawBack(0); }
  pileBags.forEach((b, i) => { const st = (s.bagsAt ?? 0) + i * 0.1, show = tb === 'bags' && (s.bagsAt === undefined || t >= st);
    b.visible = show; if (!show) return; const k = s.bagsAt === undefined ? 1 : backOut(seg(t, st, st + 0.25));
    b.position.set(TBL.x + 0.3 * (hash(i + 1) - 0.5), TBL.y + 0.018 + i * 0.012 + (1 - k) * 0.25, TBL.z + 0.22 * (hash(i + 4) - 0.5));
    b.rotation.set(-Math.PI / 2, 0, 1.2 * hash(i + 9) - 0.6); b.scale.setScalar(Math.max(0.001, k)); });
  boxes.visible = moodAt(s, t) === 'flash';
  if (s.calAt) drawCal(1 + Math.floor(12 * seg(t, s.calAt[0], s.calAt[1]))); else drawCal(s.at > 32 ? 13 : 1);
  photo.visible = moodAt(s, t) !== 'flash';
}

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0);
const posed = {};
function pose(t, s) {
  const tl = t - s.t0, u = clamp(tl / s.dur);
  for (const p of Object.values(people)) p.g.visible = false;
  for (const k in posed) delete posed[k];
  for (const [id, x, z, ps, y = 0] of s.cast) {
    const P = people[id], st = R(ps, tl, t) || {}; if (st.hide) continue;
    P.g.visible = true; P.g.position.set(R(x, tl, t), R(y, tl, t), R(z, tl, t)); P.g.scale.setScalar(st.pop ?? 1);
    P.shadow.visible = P.g.position.y >= -0.03; posed[id] = st;
  }
  dress(s, t);
  const mood = moodAt(s, t), night = mood === 'night';
  const flick = 1 + 0.12 * Math.sin(t * 7.3) + 0.08 * Math.sin(t * 13.1) + 0.05 * Math.sin(t * 2.1);
  tv.intensity = (night ? 14 : 7) * flick; tvScreen.material.color.setRGB(0.5 * flick, 0.75 * flick, 1.3 * flick);
  lampL.intensity = night ? 3.2 : 5; hemi.intensity = night ? 0.22 : 0.35;
  tableGlow.intensity = s.key === KEY.table ? 0.6 : 0;
  key.position.copy(s.key.pos); key.target.position.copy(s.key.at); key.intensity = s.key.I * (night ? 0.8 : 1);
  return u;
}
function drawPeople(t, s) {
  for (const id in posed) { const P = people[id]; drawChar(P.ctx, CAST[id], { t, blinkSeed: hash(id.length * 3.3 + id.charCodeAt(id.length - 1)) * 5, ...posed[id] }); P.tex.needsUpdate = true; }
}
function shoot(t, s, u, k, n) {
  const p = easeInOut(u), c = s.cam;
  eye.copy(c.a).lerp(c.b, p); lookV.copy(c.look); if (c.lookB) lookV.lerp(c.lookB, p);
  // a slow handheld breath so the camera never sits dead still
  eye.x += 0.004 * Math.sin(t * 1.3) * (s.key === KEY.table ? 0.2 : 1); eye.y += 0.003 * Math.sin(t * 1.7 + 1) * (s.key === KEY.table ? 0.2 : 1);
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
const KEYWORDS = new Set(['13', 'candy', 'hated', 'problem', 'wrong', 'never', 'hates', 'orange', 'love', 'lime', 'shared', 'green', 'straight', 'starbursts', 'skittles', 'gummy', 'routine', 'one', 'haribo', 'strawberry', 'married', 'back', 'reason', 'not', 'years', 'bought', 'hand', 'happily', 'once', 'night', 'changed', 'another', 'always', 'turned', 'flavors', 'face', 'bag', 'me', 'wait', 'exactly', 'admitted', 'long', 'believe', 'favorite', 'marriage', 'word', 'revenge', 'herself', 'either', 'secret', 'powerful', "husband's", 'desire']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9']/g, ''); w.hi = !hit && KEYWORDS.has(k); if (w.hi) hit = true; }); });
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
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.5, 1.6);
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
