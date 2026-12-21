// "My ex invited me to her wedding" - 2D code-drawn characters inside a 3D wedding hall.
// Contract for render.mjs: window.total, window.renderAt(t, n). Every frame is a pure function of t.
// PREVIEW MODE: four key shots, one per second (shot i lives in [i, i+1)). The real timeline replaces SHOTS once the voice is in.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { W, H, clamp, lerp, seg, smooth, easeInOut, halton, hash } from './lib.js';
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
const SHUTTER = 0.5 / 30;

// ---------- renderer ----------
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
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

// ---------- the hall: 14 m wide (x -7..7), z -9.5 (stage end) .. 6 (entrance), 4.6 m high ----------
const HALL = { x: 7, zb: -9.5, zf: 6, h: 4.6 };

// parquet floor
const floorTex = canvasTex(1024, 1024, (c, w, h) => {
  for (let r = 0; r < 16; r++) for (let k = 0; k < 4; k++) {
    const off = (r % 2) * 128, x = k * 256 - off, y = r * 64, tone = 0.75 + 0.35 * hash(r * 7 + k);
    c.fillStyle = `rgb(${Math.round(118 * tone)},${Math.round(76 * tone)},${Math.round(46 * tone)})`;
    for (const xx of [x, x + 1024]) { c.fillRect(xx, y, 256, 64); }
    c.globalAlpha = 0.12; c.strokeStyle = '#2a170c';
    for (let g = 0; g < 6; g++) { c.beginPath(); const gy = y + 8 + g * 9 + 3 * hash(r + g); c.moveTo(x, gy); c.bezierCurveTo(x + 80, gy + 4, x + 170, gy - 4, x + 256, gy + 2); c.lineWidth = 1.5; c.stroke(); }
    c.globalAlpha = 1; c.fillStyle = '#20120a'; c.fillRect(x, y, 256, 2); c.fillRect(x, y, 2, 64); c.fillRect(x + 1024, y, 2, 64);
  }
}, [7, 8]);
add(new THREE.PlaneGeometry(14, 15.5), mat(0xffffff, 0.42, 0, { map: floorTex }), 0, 0, -1.75).rotation.x = -Math.PI / 2;

// dance floor: dark glossy panel in front of the stage
const danceMat = mat(0x1b1410, 0.16, 0.25);
add(new THREE.BoxGeometry(5.4, 0.02, 3.6), danceMat, 0, 0.01, -4.3);

// walls: cream panels above dark wainscot, drawn into one texture per 3.5 m bay
const wallTex = canvasTex(1024, 1344, (c, w, h) => {
  c.fillStyle = '#e8dcc6'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) { c.fillStyle = `rgba(${hash(i) > 0.5 ? '255,255,255' : '120,90,60'},0.04)`; c.fillRect(hash(i * 3) * w, hash(i * 5) * h, 3, 3); }
  const wy = h - 1.15 / 4.6 * h;                                  // wainscot top
  c.fillStyle = '#4a2c1a'; c.fillRect(0, wy, w, h - wy);
  c.strokeStyle = '#2b190e'; c.lineWidth = 6; c.strokeRect(80, wy + 40, w - 160, h - wy - 90);
  c.fillStyle = '#6b4329'; c.fillRect(0, wy - 18, w, 26);           // chair rail
  c.strokeStyle = 'rgba(120,90,55,0.55)'; c.lineWidth = 8; c.strokeRect(110, 200, w - 220, wy - 300);
  c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 3; c.strokeRect(118, 208, w - 236, wy - 316);
  c.fillStyle = '#d9c9ad'; c.fillRect(0, 0, w, 70); c.fillStyle = '#c5b292'; c.fillRect(0, 70, w, 12);   // crown moulding
});
const wallMat = (bays) => { const t = wallTex.clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.set(bays, 1); return mat(0xffffff, 0.9, 0, { map: t }); };
add(new THREE.PlaneGeometry(14, 4.6), wallMat(4), 0, 2.3, HALL.zb);
add(new THREE.PlaneGeometry(14, 4.6), wallMat(4), 0, 2.3, HALL.zf).rotation.y = Math.PI;
add(new THREE.PlaneGeometry(15.5, 4.6), wallMat(4.4), -HALL.x, 2.3, -1.75).rotation.y = Math.PI / 2;
add(new THREE.PlaneGeometry(15.5, 4.6), wallMat(4.4), HALL.x, 2.3, -1.75).rotation.y = -Math.PI / 2;

// ceiling + beams
add(new THREE.PlaneGeometry(14, 15.5), mat(0x2a1f18, 0.95), 0, HALL.h, -1.75).rotation.x = Math.PI / 2;
for (let z = -8.5; z < 6; z += 2.5) add(new THREE.BoxGeometry(14, 0.28, 0.32), mat(0x3a2a1e, 0.8), 0, HALL.h - 0.14, z);

// arched night windows on the side walls, with velvet drapes
const winTex = canvasTex(256, 640, (c, w, h) => {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0b1430'); g.addColorStop(0.7, '#1d2c55'); g.addColorStop(1, '#3a3350'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(255,${200 + 40 * hash(i)},140,${0.4 + 0.6 * hash(i + 9)})`; c.beginPath(); c.arc(hash(i * 3) * w, 380 + hash(i * 7) * 220, 2 + 3 * hash(i * 2), 0, 7); c.fill(); }   // far town lights
  c.strokeStyle = '#efe6d4'; c.lineWidth = 14; c.strokeRect(7, 128, w - 14, h - 135);
  c.beginPath(); c.arc(w / 2, 128, w / 2 - 7, Math.PI, 0); c.stroke();
  c.lineWidth = 8; c.beginPath(); c.moveTo(w / 2, 10); c.lineTo(w / 2, h); c.moveTo(0, 330); c.lineTo(w, 330); c.moveTo(0, 500); c.lineTo(w, 500); c.stroke();
  c.globalCompositeOperation = 'destination-in'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, 128); c.arc(w / 2, 128, w / 2, Math.PI, 0); c.lineTo(w, h); c.closePath(); c.fill();
});
const winMat = new THREE.MeshBasicMaterial({ map: winTex, transparent: true, color: new THREE.Color(1.15, 1.15, 1.25), fog: false });
const drapeGeo = new THREE.PlaneGeometry(0.75, 3.7, 48, 1); { const p = drapeGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.07 * Math.sin(p.getX(i) * 36)); drapeGeo.computeVertexNormals(); }
const drapeMat = mat(0x7a2234, 0.85, 0, { side: THREE.DoubleSide });
for (const side of [-1, 1]) for (const z of [-7, -4, 3]) {
  if (side < 0 && z === -4) continue;            // the exit door sits there
  const g = new THREE.Group(); g.position.set(side * (HALL.x - 0.02), 0, z); g.rotation.y = -side * Math.PI / 2; scene.add(g);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.5), winMat); win.position.set(0, 2.15, 0); g.add(win);
  for (const dx of [-1.02, 1.02]) add(drapeGeo, drapeMat, dx, 2.3, 0.08, g);
}

// exit door on the left wall with a green sign
const doorTex = canvasTex(512, 640, (c, w, h) => {
  c.fillStyle = '#4b2d1b'; c.fillRect(0, 0, w, h);
  for (const x of [0, w / 2]) { c.strokeStyle = '#2b180d'; c.lineWidth = 10; c.strokeRect(x + 30, 40, w / 2 - 60, 250); c.strokeRect(x + 30, 330, w / 2 - 60, 270); }
  c.fillStyle = '#1e1008'; c.fillRect(w / 2 - 4, 0, 8, h); c.fillStyle = '#d6b25a'; c.fillRect(w / 2 - 40, 330, 18, 60); c.fillRect(w / 2 + 22, 330, 18, 60);
  c.strokeStyle = '#c9b48a'; c.lineWidth = 24; c.strokeRect(0, 0, w, h);
});
const exitDoor = add(new THREE.PlaneGeometry(1.9, 2.5), mat(0xffffff, 0.6, 0, { map: doorTex }), -HALL.x + 0.02, 1.25, -4);
exitDoor.rotation.y = Math.PI / 2;
const exitTex = canvasTex(256, 96, (c, w, h) => { c.fillStyle = '#0c3a1c'; c.fillRect(0, 0, w, h); c.fillStyle = '#7dffb0'; c.font = '900 64px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('EXIT', w / 2, h / 2 + 4); });
const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.22), new THREE.MeshBasicMaterial({ map: exitTex, color: new THREE.Color(2.2, 2.2, 2.2) }));
exitSign.position.set(-HALL.x + 0.04, 2.75, -4); exitSign.rotation.y = Math.PI / 2; scene.add(exitSign);

// entrance doors on the front wall
const entDoor = add(new THREE.PlaneGeometry(2.2, 2.9), mat(0xffffff, 0.6, 0, { map: doorTex }), 0, 1.45, HALL.zf - 0.02); entDoor.rotation.y = Math.PI;

// string lights: catenaries across the hall, bulbs bloom
const bulbs = []; const wireMat = new THREE.LineBasicMaterial({ color: 0x0a0806 });
for (const z of [-8, -5.6, -3.2, -0.8, 1.6, 4]) {
  const pts = []; for (let i = 0; i <= 40; i++) { const x = -HALL.x + 14 * i / 40, y = HALL.h - 0.32 - 0.75 * (1 - (x / HALL.x) ** 2); pts.push(V(x, y, z)); if (i % 1 === 0 && i > 0 && i < 40) bulbs.push(V(x, y - 0.05, z)); }
  scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
}
const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.2, 1.6) });
const bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 10, 8), bulbMat, bulbs.length);
{ const m = new THREE.Matrix4(); bulbs.forEach((p, i) => { m.makeTranslation(p.x, p.y, p.z); bulbMesh.setMatrixAt(i, m); }); } scene.add(bulbMesh);

// chandeliers
const gold = mat(0xc9a04a, 0.32, 0.85);
const chandeliers = []; const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3.8, 1.8) });
for (const [x, z] of [[-3.6, -2.4], [3.6, -2.4], [0, 2.6]]) {
  const g = new THREE.Group(); g.position.set(x, 3.75, z); scene.add(g);
  add(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 6), gold, 0, 0.43, 0, g, false);
  add(new THREE.TorusGeometry(0.48, 0.022, 8, 40), gold, 0, 0, 0, g, false).rotation.x = Math.PI / 2;
  add(new THREE.TorusGeometry(0.26, 0.018, 8, 32), gold, 0, -0.18, 0, g, false).rotation.x = Math.PI / 2;
  const flame = flameMat;
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; add(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 8), mat(0xf4ecd8, 0.6), Math.cos(a) * 0.48, 0.06, Math.sin(a) * 0.48, g, false); add(new THREE.SphereGeometry(0.022, 8, 6), flame, Math.cos(a) * 0.48, 0.13, Math.sin(a) * 0.48, g, false); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; add(new THREE.OctahedronGeometry(0.03), mat(0xffffff, 0.05, 0.9), Math.cos(a) * 0.4, -0.12 - 0.08 * hash(i), Math.sin(a) * 0.4, g, false); }
  const L = new THREE.PointLight(0xffb565, 9, 10, 1.6); L.position.set(x, 3.6, z); scene.add(L); chandeliers.push(L);
}

// furniture: chiavari chairs (one merged geometry, instanced), round tables with draped cloths and centrepieces
const chairGeo = (() => {
  const parts = [], put = (g, x, y, z) => { g.translate(x, y, z); parts.push(g); };
  put(new THREE.BoxGeometry(0.42, 0.04, 0.42), 0, 0.46, 0);
  for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) put(new THREE.CylinderGeometry(0.014, 0.014, 0.46, 6), x, 0.23, z);
  for (const x of [-0.18, 0.18]) put(new THREE.CylinderGeometry(0.014, 0.014, 0.52, 6), x, 0.72, 0.19);
  for (const y of [0.62, 0.74, 0.86, 0.97]) { const r = new THREE.CylinderGeometry(0.01, 0.01, 0.36, 6); r.rotateZ(Math.PI / 2); put(r, 0, y, 0.19); }
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
})();
const tables = [];
function table(x, z, seats = 8, skipFront = 0) { tables.push({ x, z, seats, skipFront }); }
table(-4.4, -6.2); table(4.4, -6.2); table(-4.6, -1.6); table(3.6, -1.7, 8, 3); tables.at(-1).bare = true; table(-4.2, 2.6); table(4.3, 2.6); table(-1.9, 1.2);
const chairM = []; const cushionM = [];
const clothGeo = new THREE.CylinderGeometry(0.92, 1.0, 0.76, 64, 1); { const p = clothGeo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const a = Math.atan2(p.getZ(i), p.getX(i)), r = 1 + 0.022 * Math.sin(a * 22); p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r); } clothGeo.computeVertexNormals(); }
const clothMat = mat(0xf3eee6, 0.88), plateMat = mat(0xffffff, 0.3), glassMat = mat(0xdfeaf2, 0.05, 0.1, { transparent: true, opacity: 0.35 });
const flowerCols = [0xf2c4ce, 0xffffff, 0xe79aa8, 0xf5e3c8, 0x6f8f55, 0xc9576f];
const flowers = []; const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 4, 1.8) });
for (const [ti, T] of tables.entries()) {
  add(clothGeo, clothMat, T.x, 0.38, T.z);
  add(new THREE.CylinderGeometry(0.09, 0.07, 0.22, 20), glassMat, T.x, 0.87, T.z, scene, false);
  if (!T.bare) for (let i = 0; i < 26; i++) { const a = hash(ti * 50 + i) * 6.283, r = 0.05 + 0.18 * hash(ti * 50 + i + 7), y = 1.02 + 0.14 * hash(ti * 50 + i + 3); flowers.push([T.x + Math.cos(a) * r, y, T.z + Math.sin(a) * r, 0.05 + 0.03 * hash(i + ti), flowerCols[Math.floor(hash(ti * 9 + i) * 6)]]); }
  for (const [dx, dz] of [[0.32, 0.12], [-0.28, 0.2], [0.05, -0.33]]) { add(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 10), mat(0xf4ecd8, 0.6), T.x + dx, 0.82, T.z + dz, scene, false); add(new THREE.SphereGeometry(0.014, 8, 6), flame, T.x + dx, 0.895, T.z + dz, scene, false); }
  for (let s = 0; s < T.seats; s++) {
    const a = (s / T.seats) * Math.PI * 2 + Math.PI / T.seats; const fx = Math.sin(a), fz = Math.cos(a);
    if (T.skipFront && fz > 0.2) continue;
    add(new THREE.CylinderGeometry(0.13, 0.13, 0.012, 24), plateMat, T.x + fx * 0.68, 0.766, T.z + fz * 0.68, scene, false);
    add(new THREE.CylinderGeometry(0.03, 0.025, 0.14, 12), glassMat, T.x + fx * 0.6 + fz * 0.14, 0.83, T.z + fz * 0.6 - fx * 0.14, scene, false);
    const m = new THREE.Matrix4().makeRotationY(a).setPosition(T.x + fx * 1.25, 0, T.z + fz * 1.25); chairM.push(m);
  }
}
const chairs = new THREE.InstancedMesh(chairGeo, gold, chairM.length); chairM.forEach((m, i) => chairs.setMatrixAt(i, m)); chairs.castShadow = chairs.receiveShadow = true; scene.add(chairs);
const cushions = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.05, 0.4), mat(0xf3eee6, 0.9), chairM.length);
chairM.forEach((m, i) => { const c = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.5, 0)); cushions.setMatrixAt(i, c); }); cushions.castShadow = cushions.receiveShadow = true; scene.add(cushions);

// stage: platform, head table, floral arch, sheer drapes and a neon sign
add(new THREE.BoxGeometry(9, 0.28, 2.6), mat(0x3b2416, 0.5), 0, 0.14, -8.2);
add(new THREE.BoxGeometry(5.6, 0.76, 0.85), clothMat, 0, 0.66, -7.6);
for (let i = 0; i < 46; i++) { const x = -2.8 + 5.6 * i / 45; flowers.push([x, 0.98 + 0.06 * Math.sin(i), -7.17, 0.07 + 0.03 * hash(i + 300), flowerCols[Math.floor(hash(i + 400) * 6)]]); }
for (let i = 0; i < 160; i++) { const a = Math.PI * i / 159, r = 1.75 + 0.12 * (hash(i + 500) - 0.5); flowers.push([Math.cos(a) * r, 0.3 + Math.sin(a) * r * 1.15, -8.95 + 0.1 * hash(i + 600), 0.09 + 0.05 * hash(i + 700), flowerCols[Math.floor(hash(i + 800) * 6)]]); }
const sheerGeo = new THREE.PlaneGeometry(9, 4.3, 120, 1); { const p = sheerGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.09 * Math.sin(p.getX(i) * 9)); sheerGeo.computeVertexNormals(); }
add(sheerGeo, mat(0xf6efe6, 0.9, 0, { emissive: new THREE.Color(0.10, 0.07, 0.04) }), 0, 2.3, -9.35, scene, false);
const neonTex = canvasTex(1024, 256, (c, w, h) => { c.font = 'italic 700 130px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = '#ff6fb0'; c.shadowBlur = 30; c.fillStyle = '#ffd6ea'; c.fillText('Happily Ever After', w / 2, h / 2); });
const neon = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: neonTex, transparent: true, color: new THREE.Color(2.4, 2.0, 2.2), depthWrite: false })); neon.position.set(0, 3.55, -9.25); scene.add(neon);
const flowerMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, 0.8), flowers.length);
{ const m = new THREE.Matrix4(), c = new THREE.Color(); flowers.forEach(([x, y, z, r, col], i) => { m.makeScale(r, r, r).setPosition(x, y, z); flowerMesh.setMatrixAt(i, m); flowerMesh.setColorAt(i, c.set(col)); }); }
flowerMesh.castShadow = flowerMesh.receiveShadow = true; scene.add(flowerMesh);
// microphone stand at the head table

// DJ booth
const djTex = canvasTex(512, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#5b1d8f'); g.addColorStop(0.5, '#d1358e'); g.addColorStop(1, '#2a4fd1'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,0.9)'; c.font = '900 110px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('DJ', w / 2, h / 2 + 6); });
add(new THREE.BoxGeometry(1.7, 1.05, 0.7), mat(0x141418, 0.5), 5.3, 0.53, -7.9);
const djFront = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshBasicMaterial({ map: djTex, color: new THREE.Color(1.6, 1.6, 1.6) })); djFront.position.set(5.3, 0.55, -7.54); scene.add(djFront);
for (const x of [4.15, 6.45]) add(new THREE.BoxGeometry(0.5, 1.4, 0.45), mat(0x0f0f12, 0.6), x, 0.7, -8.0);

// disco ball
const disco = add(new THREE.IcosahedronGeometry(0.32, 3), mat(0xdfe6ee, 0.12, 1, { flatShading: true }), 0, 3.55, -4.3, scene, false);
scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 3.87, -4.3), V(0, HALL.h, -4.3)]), wireMat));

// disco dots: deterministic rays from the ball onto the room box, only in the disco shot
const DOTS = 1600, dotGeo = new THREE.CircleGeometry(0.04, 12), dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const dots = new THREE.InstancedMesh(dotGeo, dotMat, DOTS); dots.visible = false; dots.frustumCulled = false; scene.add(dots);
const DOT_COLS = [new THREE.Color(5, 5, 5.4), new THREE.Color(5.4, 1.2, 4), new THREE.Color(1.1, 4, 5.4), new THREE.Color(5, 3.6, 1.2)];
function placeDots(t) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), o = disco.position, rot = t * 0.35;
  for (let i = 0; i < DOTS; i++) {
    const u = 2 * hash(i + 11) - 1, a = hash(i + 23) * 6.283 + rot, r = Math.sqrt(1 - u * u), d = V(r * Math.cos(a), u, r * Math.sin(a));
    let best = 1e9, n = null;
    for (const [axis, val, nn] of [['x', -HALL.x, V(1, 0, 0)], ['x', HALL.x, V(-1, 0, 0)], ['y', 0.02, V(0, 1, 0)], ['y', HALL.h, V(0, -1, 0)], ['z', HALL.zb + 0.05, V(0, 0, 1)], ['z', HALL.zf, V(0, 0, -1)]]) {
      const k = (val - o[axis]) / d[axis]; if (k > 0 && k < best) { best = k; n = nn; }
    }
    const p = o.clone().addScaledVector(d, best).addScaledVector(n, 0.01);
    q.setFromUnitVectors(V(0, 0, 1), n); s.setScalar(0.6 + best * 0.14);
    m.compose(p, q, s); dots.setMatrixAt(i, m); dots.setColorAt(i, DOT_COLS[i % 4]);
  }
  dots.instanceMatrix.needsUpdate = true; dots.instanceColor.needsUpdate = true;
}

// ---------- characters: one canvas-textured billboard each ----------
const people = {};
const contactTex = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
for (const id of Object.keys(CAST)) {
  const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const k = CAST[id].tall || 1, h = 1.55 * k;
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22, side: THREE.DoubleSide });
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const plane = add(new THREE.PlaneGeometry(h / 2, h), m, 0, h / 2 - 0.045 * k, 0, g); plane.receiveShadow = false;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.32), new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.006; g.add(shadow);
  people[id] = { cv, ctx: cv.getContext('2d'), tex, g, plane, shadow };
}

// ---------- lights ----------
const hemi = new THREE.HemisphereLight(0xffd9b0, 0x2a1a10, 0.3); scene.add(hemi);
const key = new THREE.SpotLight(0xffd2a0, 60, 30, 0.6, 0.55, 1.4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.camera.near = 1; scene.add(key, key.target);
const discoA = new THREE.SpotLight(0xff3fb4, 0, 18, 0.35, 0.6, 1.2), discoB = new THREE.SpotLight(0x3fb8ff, 0, 18, 0.35, 0.6, 1.2); scene.add(discoA, discoA.target, discoB, discoB.target);

// ---------- shots ----------
// Each shot: camera rail (a -> b), look, fov, focus point, aperture (lens radius in metres), key light, cast, caption.
const exT = tables[3];
const seatAt = (T, ang, r = 1.22) => [T.x + Math.sin(ang * Math.PI / 180) * r, T.z - Math.cos(ang * Math.PI / 180) * r];
const SHOTS = [
  { name: 'hook', dur: 1, cam: { a: V(0.55, 1.4, 5.75), b: V(0.42, 1.37, 5.4), look: V(0.05, 1.12, 0), fov: 44, focus: V(0.3, 1.2, 3.05), ap: 0.016 },
    key: { pos: V(2.5, 4.3, 5.4), at: V(0.2, 0.8, 3.0), I: 12 }, mood: 'warm',
    cast: [['mc', 0.25, 3.05, { expr: 'awkward', arms: 'hold', prop: 'card', gaze: -0.6 }],
      ['g1', -0.9, 2.55, { expr: 'laugh', arms: 'glass', prop: 'glass' }], ['g2', 1.7, 1.2, { expr: 'neutral', gaze: -1 }],
      ['g3', 2.6, -0.4, { expr: 'laugh', arms: 'down' }], ['g4', 3.3, -0.5, { expr: 'smug', arms: 'glass', prop: 'glass', gaze: -1 }],
      ['g5', -2.6, -2.8, { expr: 'neutral' }], ['g6', -1.9, -3.0, { expr: 'laugh', arms: 'down' }],
      ['bride', 0.15, -7.55, { expr: 'smug', arms: 'down' }, 0.28], ['groom', -0.75, -7.55, { expr: 'neutral' }, 0.28]],
    caption: [['MY', 0], ['EX', 0, 1], ['INVITED', 0], ['ME', 0], ['TO', 0], ['HER', 0], ['WEDDING.', 0, 1]] },
  { name: 'exes', dur: 1, cam: { a: V(exT.x + 0.2, 1.36, exT.z + 3.2), b: V(exT.x + 0.05, 1.33, exT.z + 2.9), look: V(exT.x, 1.12, exT.z - 0.6), fov: 46, focus: V(exT.x, 1.1, exT.z - 1.1), ap: 0.018 },
    key: { pos: V(exT.x - 1.5, 4.3, exT.z + 2.5), at: V(exT.x, 0.8, exT.z - 0.8), I: 12 }, mood: 'warm',
    cast: [['ex1', ...seatAt(exT, -44), { expr: 'confused', gaze: 1 }, -0.24], ['ex2', ...seatAt(exT, -22), { expr: 'laugh', arms: 'clap' }, -0.24],
      ['mc', ...seatAt(exT, 0), { expr: 'awkward', gaze: 0.8, sweat: true }, -0.24], ['ex3', ...seatAt(exT, 22), { expr: 'awkward', arms: 'shrug', gaze: -1 }, -0.24],
      ['ex4', ...seatAt(exT, 44), { expr: 'shock', gaze: -1 }, -0.24], ['g5', exT.x - 2.6, exT.z - 3.0, { expr: 'neutral' }], ['dj', 5.3, -8.25, { expr: 'laugh', arms: 'dance' }, 0.0]],
    caption: [["WE'D", 0], ['ALL', 0], ['DATED', 0], ['THE', 0, 1], ['BRIDE.', 0, 1]] },
  { name: 'speech', dur: 1, cam: { a: V(3.0, 2.15, 0.6), b: V(2.8, 2.1, 0.2), look: V(0.55, 1.15, -7.4), fov: 44, focus: V(0.4, 1.7, -7.5), ap: 0.01 },
    key: { pos: V(1.5, 4.4, -4.6), at: V(0.2, 1.0, -7.4), I: 16 }, mood: 'warm',
    cast: [['bride', 0.4, -7.55, { expr: 'smug', arms: 'mic', prop: 'mic', gaze: 1 }, 0.28], ['groom', -0.55, -7.55, { expr: 'confused', gaze: 1 }, 0.28],
      ['mc', 1.3, -4.3, { expr: 'awkward', arms: 'wave', gaze: -1, sweat: true }], ['ex1', 0.4, -4.75, { expr: 'confused', gaze: 1 }], ['ex2', 2.2, -4.45, { expr: 'shock', gaze: -1 }],
      ['ex3', -0.45, -5.15, { expr: 'shock', gaze: 1 }], ['ex4', 2.95, -4.95, { expr: 'awkward', gaze: -1 }], ['g1', -2.2, -5.6, { expr: 'shock' }], ['g3', -3.1, -5.0, { expr: 'shock', gaze: 1 }], ['g6', -1.4, -6.2, { expr: 'laugh' }]],
    caption: [['BECAUSE', 0], ['I', 0], ['ONCE', 0], ['PEED', 0, 1], ['ON', 0, 1], ['HER.', 0, 1]] },
  { name: 'disco', dur: 1, cam: { a: V(1.45, 1.75, -1.0), b: V(1.15, 1.7, -1.25), look: V(-6.4, 1.15, -4.55), fov: 44, focus: V(-5.85, 1.2, -4.3), ap: 0.022 },
    key: { pos: V(-4.6, 4.3, -2.6), at: V(-6.2, 0.9, -4.2), I: 6 }, mood: 'disco',
    cast: [['mc', -5.85, -4.3, { expr: 'awkward', arms: 'sneak', gaze: 1, walk: true }], ['g1', -0.93, -2.98, { expr: 'laugh', arms: 'dance' }], ['g2', -2.71, -3.92, { expr: 'laugh', arms: 'dance' }],
      ['g3', -4.19, -2.76, { expr: 'laugh', arms: 'dance' }], ['g4', -2.29, -1.88, { expr: 'smug', arms: 'dance' }], ['ex2', -3.97, -4.52, { expr: 'laugh', arms: 'dance' }]],
    caption: [['I', 0], ['WAS', 0], ['GONE.', 0, 1]] },
];
let acc = 0; for (const s of SHOTS) { s.t0 = acc; acc += s.dur; }
export const total = acc;
const shotAt = (t) => SHOTS.find((s) => t < s.t0 + s.dur) || SHOTS[SHOTS.length - 1];

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 60);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0);
function pose(t, s) {
  const u = clamp((t - s.t0) / s.dur);
  for (const p of Object.values(people)) p.g.visible = false;
  for (const [id, x, z, ps, y = 0] of s.cast) {
    const P = people[id]; P.g.visible = true; P.g.position.set(x, y, z);
    P.shadow.visible = y >= 0;
    const dx = camera.position.x - x, dz = camera.position.z - z; P.plane.rotation.y = Math.atan2(dx, dz);
  }
  const disco_ = s.mood === 'disco';
  dots.visible = disco_; if (disco_) placeDots(t);
  hemi.intensity = disco_ ? 0.05 : 0.3; for (const L of chandeliers) L.intensity = disco_ ? 0.3 : 4;
  bulbMat.color.setRGB(...(disco_ ? [1.6, 1.0, 0.6] : [5, 3.2, 1.6]));
  danceMat.emissive.setRGB(disco_ ? 0.05 : 0, 0, disco_ ? 0.08 : 0);
  discoA.intensity = discoB.intensity = disco_ ? 25 : 0;
  discoA.position.set(-1.0, 4.3, -1.5); discoA.target.position.set(-1.5 + Math.sin(t * 1.3) * 1.2, 0, -4.4);
  discoB.position.set(-3.5, 4.3, -6.5); discoB.target.position.set(-0.8 + Math.cos(t * 1.1) * 1.2, 0, -3.8);
  scene.fog.color.set(disco_ ? 0x0d0614 : 0x1a120c); scene.fog.near = disco_ ? 3 : 9;
  scene.environmentIntensity = disco_ ? 0.025 : 0.12; flameMat.color.setRGB(...(disco_ ? [2.4, 1.5, 0.7] : [6, 3.8, 1.8]));
  key.position.copy(s.key.pos); key.target.position.copy(s.key.at); key.intensity = s.key.I;
  return u;
}
function drawPeople(t, s) {
  for (const [id, , , ps] of s.cast) { const P = people[id]; drawChar(P.ctx, CAST[id], { t, blinkSeed: hash(id.length * 3.3) * 5, ...ps }); P.tex.needsUpdate = true; }
}
function shoot(t, s, u, k, n) {
  const p = easeInOut(u), c = s.cam;
  eye.copy(c.a).lerp(c.b, p); camera.fov = c.fov;
  camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(c.look); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  if (n === 1) return;
  const F = eye.distanceTo(c.focus), a = Math.sqrt(halton(k + 1, 2)) * c.ap, b = halton(k + 1, 3) * Math.PI * 2, lx = Math.cos(b) * a, ly = Math.sin(b) * a;
  right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
  camera.position.addScaledVector(right, lx).addScaledVector(up, ly); camera.updateMatrixWorld();
  const e = camera.projectionMatrix.elements, jx = halton(k + 1, 5) - 0.5, jy = halton(k + 1, 7) - 0.5;
  e[8] += -e[0] * lx / F + 2 * jx / W; e[9] += -e[5] * ly / F + 2 * jy / H;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
function jitterKey(s, k, n) { const j = n > 1 ? 0.35 : 0; key.position.set(s.key.pos.x + (halton(k + 1, 11) - 0.5) * j, s.key.pos.y, s.key.pos.z + (halton(k + 1, 13) - 0.5) * j); }

// ---------- captions: bold uppercase, black outline, keywords in yellow ----------
const capCanvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), cg = capCanvas.getContext('2d');
const capTex = new THREE.CanvasTexture(capCanvas); capTex.colorSpace = THREE.SRGBColorSpace;
function drawCaption(t, s) {
  cg.clearRect(0, 0, W, H);
  const words = s.caption || []; if (!words.length) { capTex.needsUpdate = true; return; }
  cg.font = `${CAP[1]} ${CAP[2]}px "${CAP[0]}"`; cg.textBaseline = 'middle'; cg.lineJoin = 'round';
  const lines = [[]]; let wl = 0; const space = cg.measureText(' ').width;
  for (const w of words) { const ww = cg.measureText(w[0]).width; if (wl + ww > W - 160 && lines.at(-1).length) { lines.push([]); wl = 0; } lines.at(-1).push(w); wl += ww + space; }
  lines.forEach((ln, li) => {
    const lw = ln.reduce((a, w) => a + cg.measureText(w[0]).width, 0) + space * (ln.length - 1); let x = W / 2 - lw / 2; const y = 1440 + li * CAP[3];
    for (const w of ln) { cg.lineWidth = CAP[4]; cg.strokeStyle = '#000'; cg.strokeText(w[0], x, y); cg.fillStyle = w[2] ? '#ffd21f' : '#ffffff'; cg.fillText(w[0], x, y); x += cg.measureText(w[0]).width + space; }
  });
  capTex.needsUpdate = true;
}

// ---------- post ----------
const vert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const addPass = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tex: { value: null }, w: { value: 1 } }, vertexShader: vert,
  fragmentShader: 'uniform sampler2D tex; uniform float w; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tex, vUv).rgb * w, 1.0); }',
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, depthTest: false, depthWrite: false, transparent: true }));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.5, 1.6);
const grade = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tex: { value: accum.texture }, cap: { value: capTex }, seed: { value: 0 }, exposure: { value: 1 } }, vertexShader: vert,
  fragmentShader: `uniform sampler2D tex, cap; uniform float seed, exposure; varying vec2 vUv;
    float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
    vec3 aces(vec3 x) { return clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    void main() {
      vec2 d = vUv - 0.5; float ca = dot(d, d) * 0.01;
      vec3 c = vec3(texture2D(tex, vUv + d * ca).r, texture2D(tex, vUv).g, texture2D(tex, vUv - d * ca).b) * exposure;
      c = aces(c);
      c *= mix(1.0, 0.55, smoothstep(0.3, 0.95, length(d * vec2(1.25, 0.8)) * 1.4));
      c = srgb(c);
      c += (h(vUv * 1000.0) - 0.5) * 0.028;
      vec4 k = texture2D(cap, vUv); c = c * (1.0 - k.a) + k.rgb;
      gl_FragColor = vec4(c, 1.0); }`, depthTest: false, depthWrite: false }));

export function renderAt(t, n = 1) {
  const s = shotAt(t);
  drawCaption(t, s); pose(t, s); shoot(t, s, clamp((t - s.t0) / s.dur), 0, 1);
  drawPeople(t, s);
  for (const P of Object.values(people)) if (P.g.visible) { const dx = camera.position.x - P.g.position.x, dz = camera.position.z - P.g.position.z; P.plane.rotation.y = Math.atan2(dx, dz); }
  renderer.setRenderTarget(accum); renderer.setClearColor(0x000000, 1); renderer.clear();
  for (let k = 0; k < n; k++) {
    const ts = n === 1 ? t : t + ((k + 0.5) / n - 0.5) * SHUTTER, u = clamp((ts - s.t0) / s.dur);
    pose(ts, s); shoot(ts, s, u, k, n); jitterKey(s, k, n);
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    addPass.material.uniforms.tex.value = rt.texture; addPass.material.uniforms.w.value = 1 / n;
    renderer.setRenderTarget(accum); renderer.autoClear = false; addPass.render(renderer); renderer.autoClear = true;
  }
  bloom.render(renderer, accum, accum, 0, false);
  grade.material.uniforms.seed.value = (t * 30) % 97;
  grade.material.uniforms.exposure.value = s.mood === 'disco' ? 1.1 : 1.0;
  renderer.setRenderTarget(null); grade.render(renderer);
}
window.renderAt = renderAt; window.total = total; window.__dbg = { dots, camera, scene };
