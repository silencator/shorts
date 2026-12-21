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
