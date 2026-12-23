// The channel's own recurring pair, "him" and "her": flat 2D, code-drawn, always the same head, hair and signature item.
// drawDuo(ctx, spec, pose) paints one of them on a 512x1024 canvas. Pure function of its inputs.
const INK = '#17110f', X = 256, Y = 178, LW = 9, SH = 340;
export const DUO = {
  him: { duo: 'him', skin: '#e3a36c', skinD: '#c9824c', hair: '#13a79f', hairL: '#4fd6c8', hairD: '#0b6f74', col: '#f27a1a', colD: '#c9560c', pants: '#27365e', shoe: '#fff4e2', k: 1.205 },
  himA: { duo: 'him', style: 'curls', skin: '#d99a66', skinD: '#b97845', hair: '#4a2a1c', hairL: '#8a5634', hairD: '#2c1710', col: '#1f9d6b', colD: '#13734c', pants: '#2b3350', shoe: '#fff4e2', k: 1.205 },
  himB: { duo: 'him', style: 'mop', skin: '#eab38a', skinD: '#cf8f63', hair: '#e8a72e', hairL: '#ffd36b', hairD: '#b87716', col: '#2f6fe0', colD: '#1f4fae', pants: '#3a3f4a', shoe: '#fff4e2', k: 1.205 },
  himC: { duo: 'him', style: 'pomp', skin: '#d99a66', skinD: '#b97845', hair: '#23233a', hairL: '#5a63a8', hairD: '#141424', col: '#d8322f', colD: '#a31f22', pants: '#262b3d', shoe: '#fff4e2', k: 1.205 },
  himD: { duo: 'him', style: 'beanie', beard: true, skin: '#e8ad80', skinD: '#c98a5a', hair: '#8f3d1b', hairL: '#c4622d', hairD: '#5f240d', cap: '#e4572e', capD: '#b03c18', col: '#2c8c93', colD: '#1c666c', pants: '#3b3a4a', shoe: '#fff4e2', k: 1.205 },
  her: { duo: 'her', skin: '#b06f3f', skinD: '#8e5229', hair: '#d9207c', hairL: '#ff6fb1', hairD: '#961458', col: '#7a45cf', colD: '#56299e', shoe: '#ffc91f', frame: '#ffc91f', k: 1.205 },
};
// ---------- helpers ----------
const path = (c, d) => new Path2D(d);
const fs = (c, p, fill, lw = LW, st = INK) => { if (fill) { c.fillStyle = fill; c.fill(p); } if (lw) { c.lineWidth = lw; c.strokeStyle = st; c.lineJoin = c.lineCap = 'round'; c.stroke(p); } };
const P = (c, d, fill, lw, st) => fs(c, path(c, d), fill, lw, st);
const circ = (c, x, y, r, fill, lw = LW, st = INK) => { const p = new Path2D(); p.arc(x, y, r, 0, 7); fs(c, p, fill, lw, st); };
const ell = (c, x, y, a, b, fill, lw = LW) => { const p = new Path2D(); p.ellipse(x, y, a, b, 0, 0, 7); fs(c, p, fill, lw); };
const clip = (c, d, fn) => { c.save(); c.clip(new Path2D(d)); fn(); c.restore(); };
const alpha = (c, a, fn) => { c.save(); c.globalAlpha = a; fn(); c.restore(); };
// ---------- limbs: thicker than sticks, flat, with a sleeve and a simple hand ----------
const A = { down: [[14, 5], [14, 5]], hips: [[48, -42], [48, -42]], hipR: [[14, 5], [50, -44]], up: [[138, 168], [138, 168]], point: [[14, 5], [62, 100]], cheeks: [[80, 205], [80, 205]], idea: [[46, -42], [72, 172]], cross: [[24, -84], [24, -84]], shrug: [[36, 118], [36, 118]], fists: [[30, 8], [30, 8]] };
const L1 = 112, L2 = 104;
function arm(c, s, side, a, finger) {
  const u = a[0] * Math.PI / 180, f = a[1] * Math.PI / 180, s0 = [X + side * 74, SH + 34], e = [s0[0] + side * L1 * Math.sin(u), s0[1] + L1 * Math.cos(u)], h = [e[0] + side * L2 * Math.sin(f), e[1] + L2 * Math.cos(f)];
  const seg = (p, q, w, col) => { const g = new Path2D(); g.moveTo(...p); g.lineTo(...q); c.lineCap = c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = col; c.stroke(g); };
  const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const long = s.duo === 'him', cuff = long ? mix(e, h, 0.72) : mix(s0, e, 0.62);
  const all = new Path2D(); all.moveTo(...s0); all.lineTo(...e); all.lineTo(...h); c.lineCap = c.lineJoin = 'round'; c.lineWidth = 38; c.strokeStyle = INK; c.stroke(all); c.lineWidth = 23; c.strokeStyle = s.skin; c.stroke(all);
  if (long) { const g = new Path2D(); g.moveTo(...s0); g.lineTo(...e); g.lineTo(...cuff); c.lineWidth = 50; c.strokeStyle = INK; c.stroke(g); c.lineWidth = 34; c.strokeStyle = s.col; c.stroke(g); }
  else { seg(s0, cuff, 56, INK); seg(s0, cuff, 40, s.col); }
  const d = Math.atan2(h[1] - e[1], h[0] - e[0]);
  c.save(); c.translate(...h); c.rotate(d);
  if (finger) { P(c, 'M 6 0 L 46 0', null, 28); P(c, 'M 6 0 L 46 0', null, 13, s.skin); }
  P(c, `M 0 ${side * -8} L 16 ${side * -27}`, null, 27); circ(c, 6, 0, 24, s.skin, 8); P(c, `M 2 ${side * -8} L 16 ${side * -26}`, null, 12, s.skin);
  c.restore();
}
// ---------- bodies ----------
function himBody(c, s) {
  const T = SH - 4, H = 640;
  for (const d of [-1, 1]) { const x = (v) => X + d * v; P(c, `M ${x(4)} ${H - 14} L ${x(92)} ${H - 14} L ${x(84)} 944 L ${x(20)} 944 Z`, s.pants); P(c, `M ${x(20)} 922 L ${x(85)} 922`, null, 6);
    P(c, `M ${x(14)} 984 L ${x(14)} 948 Q ${x(40)} 930 ${x(76)} 942 Q ${x(122)} 954 ${x(122)} 984 Z`, s.shoe, 8); P(c, `M ${x(14)} 976 L ${x(120)} 976`, null, 10, s.hair); P(c, `M ${x(14)} 985 L ${x(122)} 985`, null, 7); }
  const b = `M ${X - 58} ${T} Q ${X - 108} ${T + 8} ${X - 108} ${T + 62} L ${X - 104} ${H} Q ${X} ${H + 14} ${X + 104} ${H} L ${X + 108} ${T + 62} Q ${X + 108} ${T + 8} ${X + 58} ${T} Z`;
  P(c, b, s.col); clip(c, b, () => { alpha(c, 0.55, () => P(c, `M ${X + 62} ${T - 10} Q ${X + 44} 500 ${X + 78} ${H + 20} L ${X + 130} ${H + 20} L ${X + 130} ${T} Z`, s.colD, 0)); P(c, `M ${X - 120} ${H - 26} Q ${X} ${H - 12} ${X + 120} ${H - 26}`, null, 6); });
  P(c, `M ${X - 62} 560 L ${X - 44} 510 L ${X + 44} 510 L ${X + 62} 560 L ${X + 62} 606 L ${X - 62} 606 Z`, s.colD, 6);
  P(c, `M ${X - 84} ${T + 22} Q ${X} ${T - 40} ${X + 84} ${T + 22} Q ${X + 44} ${T + 66} ${X} ${T + 72} Q ${X - 44} ${T + 66} ${X - 84} ${T + 22} Z`, s.colD, 8);
  for (const d of [-1, 1]) { P(c, `M ${X + d * 24} ${T + 66} L ${X + d * 28} ${T + 126}`, null, 13); P(c, `M ${X + d * 24} ${T + 66} L ${X + d * 28} ${T + 126}`, null, 6, '#fff4e2'); }
}
function herBody(c, s) {
  const T = SH - 2;
  for (const d of [-1, 1]) { const x = (v) => X + d * v; P(c, `M ${x(38)} 740 L ${x(36)} 950`, null, 40); P(c, `M ${x(38)} 740 L ${x(36)} 950`, null, 24, s.skin);
    P(c, `M ${x(12)} 985 L ${x(14)} 946 Q ${x(36)} 960 ${x(58)} 944 Q ${x(96)} 956 ${x(98)} 985 Z`, s.shoe, 8); }
  const b = `M ${X - 52} ${T} Q ${X - 92} ${T + 6} ${X - 88} ${T + 60} Q ${X - 84} 450 ${X - 66} 510 Q ${X - 110} 640 ${X - 142} 780 Q ${X} 822 ${X + 142} 780 Q ${X + 110} 640 ${X + 66} 510 Q ${X + 84} 450 ${X + 88} ${T + 60} Q ${X + 92} ${T + 6} ${X + 52} ${T} Z`;
  P(c, b, s.col); clip(c, b, () => { alpha(c, 0.6, () => P(c, `M ${X + 52} ${T - 10} Q ${X + 36} 480 ${X + 34} 520 Q ${X + 80} 660 ${X + 86} 830 L ${X + 170} 830 L ${X + 170} ${T} Z`, s.colD, 0)); for (const v of [-52, 4, 58]) P(c, `M ${X + v * 0.6} 560 Q ${X + v} 660 ${X + v * 1.35} 800`, null, 5, s.colD); });
  P(c, `M ${X - 67} 510 Q ${X} 526 ${X + 67} 510`, null, 25); P(c, `M ${X - 64} 510 Q ${X} 525 ${X + 64} 510`, null, 11, s.shoe);
  P(c, `M ${X - 46} ${T + 2} Q ${X} ${T + 66} ${X + 46} ${T + 2} Z`, s.skin, 7);
}
// ---------- faces ----------
const E = {   // brow: [left dy, right dy, inner dy] of his one eyebrow; lid: how far her glasses slide; m: mouth
  neutral: { m: 'smile' }, happy: { m: 'laugh', brow: [-16, -16, -26], eye: 'open' }, smug: { m: 'smirk', brow: [6, -46, 0], lid: 0.42 }, judge: { m: 'flat', lid: 0.32, slide: 1, brow: [0, 0, 6] },
  shock: { m: 'o', eye: 'wide', brow: [-52, -52, -66] }, angry: { m: 'teeth', brow: [-12, -12, 26], lid: 0.2, mad: 1 },
};
function mouth(c, s, m, x, y, w) {
  const dark = '#4a1218', her = s.duo === 'her', lip = her ? '#8f1742' : INK;
  if (m === 'laugh') { const d = `M ${x - w} ${y - 14} Q ${x} ${y + 2} ${x + w} ${y - 14} Q ${x + w * 0.86} ${y + 52} ${x} ${y + 54} Q ${x - w * 0.86} ${y + 52} ${x - w} ${y - 14} Z`; P(c, d, dark, 0); clip(c, d, () => { circ(c, x, y + 56, 30, '#f0686e', 0); P(c, `M ${x - w} ${y - 24} L ${x + w} ${y - 24} L ${x + w} ${y + 4} Q ${x} ${y + 18} ${x - w} ${y + 4} Z`, '#fff', 0); if (!her) P(c, `M ${x - 4} ${y - 14} L ${x + 5} ${y - 14} L ${x + 5} ${y + 20} L ${x - 4} ${y + 20} Z`, dark, 0); }); P(c, d, null, 8, lip); }
  if (m === 'smile') P(c, `M ${x - w * 0.7} ${y} Q ${x} ${y + 30} ${x + w * 0.7} ${y}`, null, 9, lip);
  if (m === 'smirk') { P(c, `M ${x - w * 0.6} ${y + 10} Q ${x + 10} ${y + 26} ${x + w * 0.85} ${y - 14}`, null, 9, lip); P(c, `M ${x + w * 0.78} ${y - 24} L ${x + w} ${y - 6}`, null, 7); }
  if (m === 'flat') P(c, `M ${x - w * 0.5} ${y + 12} Q ${x} ${y + 2} ${x + w * 0.5} ${y + 8}`, null, 10, lip);
  if (m === 'o') { ell(c, x, y + 18, 25, 34, dark, 8); clip(c, `M ${x - 30} ${y + 26} h 60 v 40 h -60 Z`, () => ell(c, x, y + 42, 16, 12, '#f0686e', 0)); }
  if (m === 'teeth') { const d = `M ${x - w * 0.9} ${y + 26} Q ${x - w} ${y - 8} ${x} ${y - 10} Q ${x + w} ${y - 8} ${x + w * 0.9} ${y + 26} Q ${x} ${y + 12} ${x - w * 0.9} ${y + 26} Z`; P(c, d, '#fff', 0); clip(c, d, () => { for (let i = -2; i <= 2; i++) P(c, `M ${x + i * w * 0.36} ${y - 14} v 44`, null, 5); }); P(c, d, null, 8, lip); }
}
function eyes(c, s, e, p, ex, ey, rx, ry) {
  const gx = (p.gaze || 0) * rx * 0.42, gy = (p.gazeY || 0) * ry * 0.4, wide = e.eye === 'wide' ? 1.16 : 1;
  for (const d of [-1, 1]) { const x = X + d * ex; ell(c, x, ey, rx * wide, ry * wide, '#fff', 7); circ(c, x + gx - (wide > 1 ? 0 : d * 3), ey + gy, wide > 1 ? 7 : 12, INK, 0); if (wide === 1) circ(c, x + gx - d * 3 + 4, ey + gy - 5, 4, '#fff', 0);
    if (e.lid) { const p2 = new Path2D(); p2.ellipse(x, ey, rx, ry, 0, 0, 7); c.save(); c.clip(p2); const yl = ey - ry + 2 * ry * e.lid, k = e.mad ? 11 * d : 0; P(c, `M ${x - rx - 6} ${ey - ry - 8} L ${x + rx + 6} ${ey - ry - 8} L ${x + rx + 6} ${yl - k} L ${x - rx - 6} ${yl + k} Z`, s.skinD, 7); c.restore(); fs(c, p2, null, 7); } }
}
// ---------- his hair, one function per style ----------
const cloud = (c, L, col, lw = 9) => { for (const [x, y, r] of L) circ(c, X + x, Y + y, r, INK, 2 * lw); for (const [x, y, r] of L) circ(c, X + x, Y + y, r, col, 0); };
const HAIR = {
  tall(c, s) {
  // tall hair, leaning to one side
  const q = `M ${X - 134} ${Y - 26} L ${X - 138} ${Y - 92} Q ${X - 152} ${Y - 178} ${X - 92} ${Y - 236} Q ${X - 84} ${Y - 206} ${X - 66} ${Y - 196} Q ${X - 44} ${Y - 270} ${X + 38} ${Y - 306} Q ${X + 34} ${Y - 272} ${X + 48} ${Y - 256} Q ${X + 104} ${Y - 306} ${X + 190} ${Y - 292} Q ${X + 160} ${Y - 262} ${X + 164} ${Y - 236} Q ${X + 196} ${Y - 232} ${X + 214} ${Y - 212} Q ${X + 166} ${Y - 190} ${X + 150} ${Y - 142} Q ${X + 142} ${Y - 104} ${X + 134} ${Y - 26} L ${X + 114} ${Y - 30} Q ${X + 116} ${Y - 74} ${X + 96} ${Y - 88} Q ${X + 20} ${Y - 66} ${X - 60} ${Y - 90} Q ${X - 108} ${Y - 92} ${X - 114} ${Y - 30} Z`;
  P(c, q, s.hair); clip(c, q, () => { alpha(c, 0.75, () => P(c, `M ${X + 230} ${Y - 230} Q ${X + 120} ${Y - 190} ${X + 84} ${Y - 60} L ${X + 170} ${Y} Z`, s.hairD, 0)); for (const [a, b, w] of [[-104, -52, 12], [-46, 22, 15], [18, 116, 12]]) P(c, `M ${X + a} ${Y - 122} Q ${X + a + 6} ${Y - 196} ${X + b} ${Y - 236}`, null, w, s.hairL); });
  P(c, q, null, LW);
  },
  curls(c, s) {      // a big soft cloud of curls
    const L = [[-128, -58, 34], [-140, -112, 42], [-108, -172, 48], [-46, -212, 52], [24, -222, 54], [90, -190, 50], [136, -130, 44], [130, -66, 34], [-60, -130, 60], [10, -140, 66], [76, -124, 56], [-84, -96, 32], [-34, -88, 32], [18, -92, 33], [68, -86, 31], [104, -92, 28]];
    cloud(c, L, s.hair); alpha(c, 0.5, () => { for (const [x, y, r] of [[136, -124, 34], [96, -172, 36], [124, -72, 24]]) circ(c, X + x + 6, Y + y + 6, r, s.hairD, 0); });
    for (const [x, y, r, a] of [[-112, -166, 25, 2.6], [-46, -206, 28, 3.1], [30, -214, 28, 3.3], [88, -180, 25, 3.8], [-70, -136, 25, 2.8], [6, -146, 28, 3.3], [68, -124, 24, 3.6], [-128, -104, 20, 2.6]]) { const g = new Path2D(); g.arc(X + x, Y + y, r, a, a + 2.5); fs(c, g, null, 10, s.hairL); const q = new Path2D(); q.arc(X + x + 4, Y + y + 7, r * 0.52, a + 0.4, a + 3.6); fs(c, q, null, 6); }
  },
  mop(c, s) {        // messy, falls over the forehead in chunky locks
    const q = `M ${X - 134} ${Y + 26} Q ${X - 158} ${Y - 20} ${X - 156} ${Y - 72} Q ${X - 184} ${Y - 78} ${X - 192} ${Y - 98} Q ${X - 164} ${Y - 104} ${X - 154} ${Y - 124} Q ${X - 146} ${Y - 172} ${X - 100} ${Y - 188} Q ${X - 112} ${Y - 212} ${X - 100} ${Y - 232} Q ${X - 74} ${Y - 210} ${X - 44} ${Y - 212} Q ${X - 14} ${Y - 218} ${X + 6} ${Y - 246} Q ${X + 16} ${Y - 220} ${X + 40} ${Y - 212} Q ${X + 104} ${Y - 206} ${X + 132} ${Y - 164} Q ${X + 158} ${Y - 172} ${X + 178} ${Y - 156} Q ${X + 154} ${Y - 136} ${X + 156} ${Y - 98} Q ${X + 160} ${Y - 30} ${X + 134} ${Y + 26} L ${X + 118} ${Y - 28} Q ${X + 112} ${Y - 62} ${X + 92} ${Y - 80} L ${X + 84} ${Y - 52} Q ${X + 58} ${Y - 74} ${X + 40} ${Y - 92} L ${X + 24} ${Y - 58} Q ${X - 6} ${Y - 76} ${X - 22} ${Y - 98} Q ${X - 32} ${Y - 74} ${X - 58} ${Y - 56} L ${X - 62} ${Y - 86} Q ${X - 88} ${Y - 70} ${X - 104} ${Y - 40} Q ${X - 112} ${Y - 10} ${X - 134} ${Y + 26} Z`;
    P(c, q, s.hair); clip(c, q, () => { alpha(c, 0.7, () => P(c, `M ${X + 60} ${Y - 214} Q ${X + 126} ${Y - 150} ${X + 104} ${Y - 60} L ${X + 170} ${Y + 40} L ${X + 190} ${Y - 200} Z`, s.hairD, 0)); for (const [a, b, d, w] of [[-126, -70, -178, 12], [-70, -20, -196, 14], [-10, 24, -200, 12]]) P(c, `M ${X + a} ${Y - 92} Q ${X + a} ${Y - 154} ${X + b} ${Y + d}`, null, w, s.hairL); P(c, `M ${X - 22} ${Y - 98} Q ${X - 26} ${Y - 146} ${X + 12} ${Y - 176}`, null, 7); P(c, `M ${X + 40} ${Y - 92} Q ${X + 38} ${Y - 130} ${X + 70} ${Y - 154}`, null, 7); }); P(c, q, null, LW);
  },
  pomp(c, s) {       // faded sides and one big rolled quiff
    for (const d of [-1, 1]) P(c, `M ${X + d * 133} ${Y - 14} L ${X + d * 134} ${Y - 90} Q ${X + d * 130} ${Y - 132} ${X + d * 90} ${Y - 134} L ${X + d * 102} ${Y - 84} Q ${X + d * 116} ${Y - 60} ${X + d * 114} ${Y - 16} Z`, s.hairD, 8);
    const q = `M ${X - 112} ${Y - 92} Q ${X - 184} ${Y - 128} ${X - 158} ${Y - 196} Q ${X - 122} ${Y - 268} ${X - 10} ${Y - 262} Q ${X + 112} ${Y - 254} ${X + 146} ${Y - 172} Q ${X + 158} ${Y - 128} ${X + 122} ${Y - 88} Q ${X + 60} ${Y - 112} ${X - 4} ${Y - 98} Q ${X - 60} ${Y - 84} ${X - 112} ${Y - 92} Z`;
    P(c, q, s.hair); clip(c, q, () => { alpha(c, 0.8, () => P(c, `M ${X + 60} ${Y - 270} Q ${X + 112} ${Y - 170} ${X + 40} ${Y - 90} L ${X + 170} ${Y - 80} L ${X + 170} ${Y - 270} Z`, s.hairD, 0)); P(c, `M ${X - 130} ${Y - 164} Q ${X - 104} ${Y - 232} ${X - 6} ${Y - 232}`, null, 16, s.hairL); P(c, `M ${X - 84} ${Y - 138} Q ${X - 50} ${Y - 192} ${X + 42} ${Y - 190}`, null, 10, s.hairL); });
    P(c, `M ${X - 112} ${Y - 92} Q ${X - 58} ${Y - 112} ${X - 72} ${Y - 146} Q ${X - 88} ${Y - 172} ${X - 114} ${Y - 150}`, null, 8); P(c, q, null, LW);
  },
  beanie(c, s) {     // a beanie that never comes off, hair peeking out
    const f = `M ${X - 136} ${Y + 6} L ${X - 134} ${Y - 90} L ${X + 134} ${Y - 90} L ${X + 136} ${Y + 6} L ${X + 116} ${Y - 28} L ${X + 104} ${Y - 62} L ${X + 74} ${Y - 78} L ${X - 8} ${Y - 78} L ${X - 34} ${Y - 54} L ${X - 48} ${Y - 78} L ${X - 78} ${Y - 50} L ${X - 92} ${Y - 74} L ${X - 114} ${Y - 26} Z`; P(c, f, s.hair, 8);
    const q = `M ${X - 134} ${Y - 118} Q ${X - 146} ${Y - 232} ${X - 34} ${Y - 252} Q ${X + 40} ${Y - 272} ${X + 104} ${Y - 252} Q ${X + 166} ${Y - 226} ${X + 134} ${Y - 118} Z`; P(c, q, s.cap); clip(c, q, () => { for (const v of [-86, -30, 28, 84]) P(c, `M ${X + v} ${Y - 110} Q ${X + v * 0.9} ${Y - 200} ${X + v * 0.5 + 34} ${Y - 262}`, null, 6, s.capD); alpha(c, 0.55, () => P(c, `M ${X + 90} ${Y - 270} Q ${X + 104} ${Y - 180} ${X + 84} ${Y - 100} L ${X + 170} ${Y - 100} L ${X + 170} ${Y - 270} Z`, s.capD, 0)); }); P(c, q, null, LW);
    const b = `M ${X - 134} ${Y - 134} Q ${X} ${Y - 152} ${X + 134} ${Y - 134} Q ${X + 152} ${Y - 130} ${X + 150} ${Y - 104} Q ${X + 148} ${Y - 80} ${X + 130} ${Y - 80} Q ${X} ${Y - 98} ${X - 130} ${Y - 80} Q ${X - 148} ${Y - 80} ${X - 150} ${Y - 104} Q ${X - 152} ${Y - 130} ${X - 134} ${Y - 134} Z`; P(c, b, s.cap); for (let i = -5; i <= 5; i++) P(c, `M ${X + i * 24} ${Y - 134 + i * i * 0.3} v 30`, null, 6, s.capD); P(c, b, null, LW);
  },
};
function beard(c, s, h) { clip(c, h, () => P(c, `M ${X - 140} ${Y + 8} L ${X - 112} ${Y + 14} Q ${X - 108} ${Y + 62} ${X - 66} ${Y + 66} Q ${X} ${Y + 52} ${X + 66} ${Y + 66} Q ${X + 108} ${Y + 62} ${X + 112} ${Y + 14} L ${X + 140} ${Y + 8} L ${X + 140} ${Y + 150} L ${X - 140} ${Y + 150} Z`, s.hair, 7)); P(c, h, null); }
// ---------- heads ----------
function him(c, s, p, e) {
  // short sides behind the head, ears, then the soft square head
  for (const d of [-1, 1]) { ell(c, X + d * 130, Y + 22, 24, 31, s.skin, 8); P(c, `M ${X + d * 126} ${Y + 10} Q ${X + d * 142} ${Y + 18} ${X + d * 130} ${Y + 34}`, null, 5, s.skinD); }
  const h = `M ${X - 72} ${Y - 122} L ${X + 72} ${Y - 122} Q ${X + 126} ${Y - 122} ${X + 126} ${Y - 64} L ${X + 130} ${Y + 74} Q ${X + 130} ${Y + 138} ${X + 66} ${Y + 138} L ${X - 66} ${Y + 138} Q ${X - 130} ${Y + 138} ${X - 130} ${Y + 74} L ${X - 126} ${Y - 64} Q ${X - 126} ${Y - 122} ${X - 72} ${Y - 122} Z`;
  P(c, h, s.skin); clip(c, h, () => alpha(c, 0.45, () => P(c, `M ${X + 140} ${Y - 130} L ${X + 104} ${Y - 130} Q ${X + 112} ${Y + 98} ${X + 30} ${Y + 122} Q ${X - 60} ${Y + 132} ${X - 140} ${Y + 104} L ${X - 140} ${Y + 150} L ${X + 140} ${Y + 150} Z`, s.skinD, 0)));
  if (s.beard) beard(c, s, h);
  (HAIR[s.style] || HAIR.tall)(c, s);
  const ey = Y + 6; eyes(c, s, e, p, 45, ey, 34, 37);
  // THE eyebrow: one thick bar over both eyes, it jumps with what he feels
  const [l, r, m] = e.brow || [0, 0, 0], by = ey - 54;
  const B = `M ${X - 86} ${by + l + 8} Q ${X - 42} ${by + l - 16} ${X} ${by + m} Q ${X + 42} ${by + r - 16} ${X + 86} ${by + r + 8}`; P(c, B, null, 35); P(c, B, null, 20, s.hairD);
  P(c, `M ${X - 6} ${Y + 34} Q ${X + 26} ${Y + 50} ${X + 4} ${Y + 62} Q ${X - 6} ${Y + 66} ${X - 14} ${Y + 60}`, null, 8);
  mouth(c, s, e.m, X + 2, Y + 92, 54);
}
function her(c, s, p, e) {
  // bun and hair behind the face
  const by = Y - 208; circ(c, X + 8, by, 92, s.hair); c.save(); { const q = new Path2D(); q.arc(X + 8, by, 88, 0, 7); c.clip(q); alpha(c, 0.8, () => P(c, `M ${X + 110} ${by - 70} Q ${X + 80} ${by + 60} ${X - 60} ${by + 76} L ${X + 120} ${by + 110} Z`, s.hairD, 0)); P(c, `M ${X - 58} ${by + 24} Q ${X - 66} ${by - 52} ${X + 14} ${by - 62}`, null, 15, s.hairL); P(c, `M ${X - 20} ${by + 34} Q ${X - 26} ${by - 14} ${X + 22} ${by - 20} Q ${X + 56} ${by - 14} ${X + 46} ${by + 20}`, null, 8); } c.restore();
  P(c, `M ${X - 152} ${Y + 34} Q ${X - 172} ${Y - 128} ${X} ${Y - 146} Q ${X + 172} ${Y - 128} ${X + 152} ${Y + 34} Q ${X + 120} ${Y + 62} ${X} ${Y + 40} Q ${X - 120} ${Y + 62} ${X - 152} ${Y + 34} Z`, s.hairD);
  for (const d of [-1, 1]) { circ(c, X + d * 128, Y + 84, 19, null, 15); circ(c, X + d * 128, Y + 84, 19, null, 6, s.frame); }
  // heart-shaped face
  const h = `M ${X} ${Y - 104} Q ${X + 60} ${Y - 140} ${X + 116} ${Y - 100} Q ${X + 164} ${Y - 40} ${X + 128} ${Y + 40} Q ${X + 96} ${Y + 106} ${X + 26} ${Y + 146} Q ${X} ${Y + 158} ${X - 26} ${Y + 146} Q ${X - 96} ${Y + 106} ${X - 128} ${Y + 40} Q ${X - 164} ${Y - 40} ${X - 116} ${Y - 100} Q ${X - 60} ${Y - 140} ${X} ${Y - 104} Z`;
  P(c, h, s.skin); clip(c, h, () => alpha(c, 0.45, () => P(c, `M ${X + 170} ${Y - 80} Q ${X + 124} ${Y + 40} ${X + 40} ${Y + 104} Q ${X} ${Y + 130} ${X - 50} ${Y + 126} L ${X} ${Y + 180} L ${X + 180} ${Y + 80} Z`, s.skinD, 0)));
  // hairline: swept from one side, and the loose curl
  const f = `M ${X - 146} ${Y + 4} Q ${X - 176} ${Y - 142} ${X} ${Y - 150} Q ${X + 176} ${Y - 142} ${X + 146} ${Y + 4} Q ${X + 132} ${Y - 62} ${X + 66} ${Y - 88} Q ${X + 26} ${Y - 98} ${X - 14} ${Y - 106} Q ${X - 34} ${Y - 72} ${X - 98} ${Y - 58} Q ${X - 134} ${Y - 44} ${X - 146} ${Y + 4} Z`;
  P(c, f, s.hair); clip(c, f, () => { P(c, `M ${X - 122} ${Y - 60} Q ${X - 104} ${Y - 122} ${X - 34} ${Y - 134}`, null, 12, s.hairL); P(c, `M ${X + 30} ${Y - 132} Q ${X + 104} ${Y - 118} ${X + 128} ${Y - 50}`, null, 9, s.hairD); }); P(c, f, null, LW);
  const cu = `M ${X + 122} ${Y - 52} Q ${X + 178} ${Y - 10} ${X + 148} ${Y + 44} Q ${X + 126} ${Y + 82} ${X + 158} ${Y + 108} Q ${X + 186} ${Y + 122} ${X + 184} ${Y + 92}`; P(c, cu, null, 29); P(c, cu, null, 14, s.hair);
  const ey = Y + 2 - (e.slide ? 20 : 0); alpha(c, 0.4, () => { for (const d of [-1, 1]) ell(c, X + d * 88, Y + 66, 20, 13, '#ff5a78', 0); });
  eyes(c, s, e, p, 54, ey, 29, 33);
  for (const d of [-1, 1]) { const x = X + d * 54; for (const k of [0, 1]) P(c, `M ${x + d * (24 + k * 5)} ${ey - 21 + k * 13} l ${d * 17} ${-12 + k * 6}`, null, 7); const a = e.brow ? e.brow[0] * 0.42 : 0, i = e.mad ? 20 : 0; P(c, `M ${x - d * 26} ${ey - 58 + a + i} Q ${x + d * 4} ${ey - 74 + a} ${x + d * 30} ${ey - 58 + a}`, null, 10, s.hairD); }
  P(c, `M ${X - 9} ${Y + 58} Q ${X} ${Y + 67} ${X + 10} ${Y + 57}`, null, 7);
  // THE glasses: they slide down when she is judging you
  const gy = ey + 6 + (e.slide ? 74 : e.eye === 'wide' ? -8 : 0), r = 51, sl = e.slide ? 0.05 : 0; c.save(); c.translate(X, gy); c.rotate(sl);
  for (const d of [-1, 1]) { circ(c, d * 57, 0, r, 'rgba(255,250,225,0.14)', 0); P(c, `M ${d * 107} -8 L ${d * 134} -18`, null, 17); P(c, `M ${d * 107} -8 L ${d * 134} -18`, null, 7, s.frame); circ(c, d * 57, 0, r, null, 21); circ(c, d * 57, 0, r, null, 10, s.frame); P(c, `M ${d * 57 - 30} -14 Q ${d * 57 - 24} -30 ${d * 57 - 8} -33`, null, 6, 'rgba(255,255,255,0.9)'); }
  P(c, 'M -9 -8 Q 0 -16 9 -8', null, 19); P(c, 'M -9 -8 Q 0 -16 9 -8', null, 8, s.frame); c.restore();
  mouth(c, s, e.m, X, Y + 98 + (e.slide ? 28 : 0), e.slide ? 34 : 40);
}
export function drawDuo(c, s, p = {}) {
  c.clearRect(0, 0, 512, 1024); const e = E[p.expr || 'neutral'] || E.neutral, bob = p.bob ? Math.sin((p.t || 0) * 6) * 5 : 0, a = A[p.arms || 'down'], K = 0.78, front = ['cheeks', 'cross'].includes(p.arms);
  c.save(); c.translate(256 * (1 - K), 975 - 988 * K + bob); c.scale(K, K);
  const arms = () => { arm(c, s, -1, a[0]); arm(c, s, 1, a[1], ['idea', 'point'].includes(p.arms)); };
  P(c, `M ${X} ${Y + 120} L ${X} ${SH + 20}`, null, 62); P(c, `M ${X} ${Y + 120} L ${X} ${SH + 20}`, null, 45, s.skinD);
  s.duo === 'him' ? himBody(c, s) : herBody(c, s); if (!front) arms();
  s.duo === 'him' ? him(c, s, p, e) : her(c, s, p, e); if (front) arms();
  if (p.sweat) P(c, `M ${X - 158} ${Y - 60} Q ${X - 178} ${Y - 26} ${X - 158} ${Y - 18} Q ${X - 138} ${Y - 26} ${X - 158} ${Y - 60} Z`, '#8fd0ff', 6);
  c.restore();
}
