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
