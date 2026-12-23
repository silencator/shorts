// The channel's own recurring pair, "him" and "her": flat 2D, code-drawn, always the same head, hair and signature item.
// drawDuo(ctx, spec, pose) paints one of them on a 512x1024 canvas. Pure function of its inputs.
import { ARMS, drawProp } from './characters.js';      // same pose names and props as the side characters
import { hash } from './lib.js';
const INK = '#17110f', X = 256, Y = 178, LW = 9, SH = 340;
const HIM = { duo: 'him', style: 'mop', skin: '#eab38a', skinD: '#cf8f63', hair: '#e8a72e', hairL: '#ffd36b', hairD: '#b87716', col: '#2f6fe0', colD: '#1f4fae', pants: '#3a3f4a', shoe: '#fff4e2', k: 1.205 };
const HER = { duo: 'her', skin: '#b06f3f', skinD: '#8e5229', hair: '#d9207c', hairL: '#ff6fb1', hairD: '#961458', col: '#7a45cf', colD: '#56299e', pants: '#33305a', shoe: '#ffc91f', frame: '#ffc91f', k: 1.205 };
// Head, hair and signature item never change. Clothes do: `fit` is the cut, col/colD the colour and its shade.
export const DUO = {
  him: { ...HIM, fit: 'hoodie' },
  himKnit: { ...HIM, fit: 'knit', col: '#e06a3a', colD: '#b34a20' },
  himShirt: { ...HIM, fit: 'plaid', col: '#c23b33', colD: '#8c2420' },
  himSuit: { ...HIM, fit: 'suit', col: '#2f4378', colD: '#1f2d55', pants: '#2f4378', tie: '#e8b030', shoe: '#2a1d18' },
  himWork: { ...HIM, fit: 'hoodie', vest: '#ff8420' },                                                       // at work: high-visibility vest
  himSpy: { ...HIM, fit: 'trench', col: '#c49a5c', colD: '#94703a', pants: '#3a3f4a', shoe: '#2a1d18', badge: ['MR.', 'NOBODY'] },   // the silly disguise (pose: stache, fedora, mono)
  himWed: { ...HIM, fit: 'suit', col: '#2a2d3a', colD: '#191b25', pants: '#2a2d3a', tie: '#191b25', bow: true, flower: true, shoe: '#191414' },
  himPj: { ...HIM, fit: 'pj', col: '#8fc3e8', colD: '#6a9fca', pants: '#8fc3e8', shoe: '#e8604a' },
  her: { ...HER, fit: 'dress' },
  herKnit: { ...HER, fit: 'knit' },
  herHood: { ...HER, fit: 'hoodie', col: '#2a9d8f', colD: '#1b736a' },
  herWork: { ...HER, fit: 'hoodie', col: '#7a45cf', colD: '#56299e', vest: '#ff8420' },
  herFloral: { ...HER, fit: 'dress', floral: true, col: '#3f8fd6', colD: '#2a6bab' },
  herGown: { ...HER, fit: 'dress', sparkle: true, col: '#1f7a63', colD: '#125443' },
  herSuit: { ...HER, fit: 'suit', col: '#4b2f8a', colD: '#331d63', pants: '#4b2f8a', tie: null },
  herWed: { ...HER, fit: 'bride', col: '#fbf7f0', colD: '#cfc9da', shoe: '#fbf7f0' },
  herPj: { ...HER, fit: 'pj', col: '#f7a9c4', colD: '#d9809f', pants: '#f7a9c4', shoe: '#fff4e2' },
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
const A = { down: [[14, 5], [14, 5]], hips: [[48, -42], [48, -42]], hipR: [[14, 5], [50, -44]], up: [[122, 166], [122, 166]], wave: [[14, 5], [82, 160]], point: [[14, 5], [48, 84]], cheeks: [[80, 205], [80, 205]], idea: [[46, -42], [72, 172]], cross: [[24, -84], [24, -84]], ears: [[84, 200], [84, 200]], shrug: [[36, 118], [36, 118]], fists: [[30, 8], [30, 8]] };
const L1 = 112, L2 = 104;
function joints(side, a) { const u = a[0] * Math.PI / 180, f = a[1] * Math.PI / 180, s0 = [X + side * 74, SH + 34], e = [s0[0] + side * L1 * Math.sin(u), s0[1] + L1 * Math.cos(u)]; return [s0, e, [e[0] + side * L2 * Math.sin(f), e[1] + L2 * Math.cos(f)]]; }
function angles(p) {   // the pose, plus the moving ones: wave, up, clap, dance
  const t = p.t || 0, n = p.arms || 'down', a = (A[n] || ARMS[n] || A.down).map((v) => [...v]);
  if (n === 'wave') a[1][1] += 18 * Math.sin(t * 12); if (n === 'up') { a[0][1] += 14 * Math.sin(t * 11); a[1][1] -= 14 * Math.sin(t * 11); }
  if (n === 'clap') { const w = 12 * Math.abs(Math.sin(t * 13)); a[0][1] += w; a[1][1] += w; } if (n === 'dance') { a[1][1] += 28 * Math.sin(t * 9); a[0][1] += 18 * Math.sin(t * 9); }
  return a;
}
function arm(c, s, side, a, finger) {
  const [s0, e, h] = joints(side, a);
  const seg = (p, q, w, col) => { const g = new Path2D(); g.moveTo(...p); g.lineTo(...q); c.lineCap = c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = col; c.stroke(g); };
  const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const long = s.fit !== 'dress', cuff = long ? mix(e, h, 0.72) : mix(s0, e, 0.62);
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
const BLOOM = (c, x, y, k, col) => { for (let i = 0; i < 5; i++) circ(c, x + Math.cos(i * 1.257) * 10 * k, y + Math.sin(i * 1.257) * 10 * k, 7.5 * k, col, 0); circ(c, x, y, 5 * k, '#d8702a', 0); };
function trousers(c, s, p, H) {
  const st = p.walk ? Math.sin((p.t || 0) * 11) * 26 : 0, up = p.walk ? Math.cos((p.t || 0) * 11) * 16 : 0;
  for (const d of [-1, 1]) { const x = (v) => X + d * v, l = -Math.max(0, d * up), q = (v) => x(v) - st, hip = `M ${x(4)} ${H - 14} L ${x(92)} ${H - 14} L ${q(84)} ${944 + l} L ${q(20)} ${944 + l} Z`; P(c, hip, s.pants); if (s.fit === 'pj') clip(c, hip, () => { for (let i = 0; i < 6; i++) circ(c, x(24 + 44 * (i % 2)), H + 30 + i * 48, 7, '#fff', 0); });
    P(c, `M ${q(20)} ${922 + l} L ${q(85)} ${922 + l}`, null, 6); P(c, `M ${q(14)} ${984 + l} L ${q(14)} ${948 + l} Q ${q(40)} ${930 + l} ${q(76)} ${942 + l} Q ${q(122)} ${954 + l} ${q(122)} ${984 + l} Z`, s.shoe, 8); if (s.fit !== 'suit') P(c, `M ${q(14)} ${976 + l} L ${q(120)} ${976 + l}`, null, 10, s.hair); P(c, `M ${q(14)} ${985 + l} L ${q(122)} ${985 + l}`, null, 7); }
}
function topBody(c, s, p) {      // hoodie, knit, plaid shirt, pyjamas, suit: one cut, different details
  const T = SH - 4, H = s.fit === 'suit' ? 668 : s.fit === 'trench' ? 806 : 640, f = s.fit; trousers(c, s, p, H);
  const b = `M ${X - 58} ${T} Q ${X - 108} ${T + 8} ${X - 108} ${T + 62} L ${X - 104} ${H} Q ${X} ${H + 14} ${X + 104} ${H} L ${X + 108} ${T + 62} Q ${X + 108} ${T + 8} ${X + 58} ${T} Z`;
  P(c, b, s.col); clip(c, b, () => {
    if (f === 'plaid') { for (const v of [-78, -30, 30, 78]) alpha(c, 0.45, () => P(c, `M ${X + v} ${T} V ${H + 20}`, null, 15, s.colD)); for (let y = T + 50; y < H; y += 56) alpha(c, 0.45, () => P(c, `M ${X - 120} ${y} H ${X + 120}`, null, 15, s.colD)); }
    if (f === 'pj') for (let i = 0; i < 18; i++) circ(c, X - 88 + (i % 4) * 58 + (Math.floor(i / 4) % 2) * 28, T + 50 + Math.floor(i / 4) * 54, 7, '#fff', 0);
    if (f === 'knit') for (const y of [T + 118, T + 160]) { let z = `M ${X - 120} ${y}`; for (let i = 0; i < 12; i++) z += ` l 10 ${i % 2 ? 18 : -18} l 10 0`; P(c, z, null, 11, y > T + 130 ? s.colD : '#fff0dc'); }
    alpha(c, 0.55, () => P(c, `M ${X + 62} ${T - 10} Q ${X + 44} 500 ${X + 78} ${H + 20} L ${X + 130} ${H + 20} L ${X + 130} ${T} Z`, s.colD, 0)); if (f !== 'suit' && f !== 'trench') P(c, `M ${X - 120} ${H - 26} Q ${X} ${H - 12} ${X + 120} ${H - 26}`, null, 6); });
  if (f === 'hoodie') { P(c, `M ${X - 62} 560 L ${X - 44} 510 L ${X + 44} 510 L ${X + 62} 560 L ${X + 62} 606 L ${X - 62} 606 Z`, s.colD, 6);
    P(c, `M ${X - 84} ${T + 22} Q ${X} ${T - 40} ${X + 84} ${T + 22} Q ${X + 44} ${T + 66} ${X} ${T + 72} Q ${X - 44} ${T + 66} ${X - 84} ${T + 22} Z`, s.colD, 8);
    for (const d of [-1, 1]) { P(c, `M ${X + d * 24} ${T + 66} L ${X + d * 28} ${T + 126}`, null, 13); P(c, `M ${X + d * 24} ${T + 66} L ${X + d * 28} ${T + 126}`, null, 6, '#fff4e2'); } }
  if (f === 'knit') P(c, `M ${X - 50} ${T - 6} Q ${X} ${T + 16} ${X + 50} ${T - 6} L ${X + 46} ${T + 26} Q ${X} ${T + 50} ${X - 46} ${T + 26} Z`, s.colD, 8);
  if (f === 'plaid' || f === 'pj') { P(c, `M ${X} ${T + 40} V ${H + 4}`, null, 6); for (let i = 0; i < 4; i++) circ(c, X + 11, T + 84 + i * 56, 6, '#fff', 4); P(c, `M ${X - 34} ${T} L ${X} ${T + 46} L ${X + 34} ${T} Z`, s.skin, 7); for (const d of [-1, 1]) P(c, `M ${X + d * 34} ${T - 8} L ${X + d * 62} ${T + 6} L ${X + d * 44} ${T + 52} L ${X} ${T + 44} Z`, f === 'pj' ? '#fff' : s.col, 7); }
  if (s.vest) { for (const d of [-1, 1]) { const v = `M ${X + d * 44} ${T + 4} L ${X + d * 74} ${T} Q ${X + d * 106} ${T + 14} ${X + d * 107} ${T + 66} L ${X + d * 103} ${H - 2} L ${X + d * 22} ${H + 4} L ${X + d * 30} ${T + 150} Z`; P(c, v, s.vest, 8); for (const y of [T + 130, T + 214]) P(c, `M ${X + d * 28} ${y} L ${X + d * 104} ${y} L ${X + d * 104} ${y + 30} L ${X + d * 26} ${y + 30} Z`, '#fff36a', 5); } }
  if (f === 'trench') {      // long coat, collar up, belt, two rows of buttons, a name badge
    P(c, `M ${X} ${T + 120} V ${H + 6}`, null, 7); for (let i = 0; i < 4; i++) for (const d of [-1, 1]) if (i !== 1) circ(c, X + d * 34, T + 150 + i * 74, 9, '#5a3a1e', 5);
    P(c, `M ${X - 106} 588 Q ${X} 602 ${X + 106} 588 L ${X + 106} 622 Q ${X} 636 ${X - 106} 622 Z`, s.colD, 7); P(c, `M ${X - 22} 584 H ${X + 22} V 634 H ${X - 22} Z`, '#ffd24a', 7);
    for (const d of [-1, 1]) { P(c, `M ${X + d * 30} ${T + 6} L ${X + d * 96} ${T + 18} L ${X + d * 78} ${T + 120} L ${X} ${T + 136} Z`, s.colD, 7); P(c, `M ${X + d * 14} ${T + 40} L ${X + d * 40} ${T - 34} L ${X + d * 112} ${T - 40} L ${X + d * 96} ${T + 34} Z`, s.col, 8); }
    if (s.badge) { c.save(); c.translate(X + 60, T + 176); c.rotate(-0.06); P(c, 'M -52 -40 H 52 V 40 H -52 Z', '#fff', 6); P(c, 'M -52 -40 H 52 V -14 H -52 Z', '#d8302a', 5); c.fillStyle = '#fff'; c.font = '900 19px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HELLO!', 0, -26); c.fillStyle = INK; c.font = '900 24px Montserrat'; c.fillText(s.badge[0], 0, 0); c.font = '900 21px Montserrat'; c.fillText(s.badge[1], 0, 24); c.restore(); } }
  if (f === 'suit') { P(c, `M ${X - 46} ${T} L ${X + 46} ${T} L ${X} ${T + 176} Z`, '#fdfaf4', 7); P(c, `M ${X} ${T + 176} V ${H + 6}`, null, 7); circ(c, X + 15, T + 224, 7, INK, 0);
    if (s.bow) { for (const d of [-1, 1]) P(c, `M ${X} ${T + 26} L ${X + d * 36} ${T + 6} L ${X + d * 36} ${T + 46} Z`, s.tie, 6); circ(c, X, T + 26, 9, s.tie, 5); }
    else if (s.tie) P(c, `M ${X - 14} ${T + 6} L ${X + 14} ${T + 6} L ${X + 8} ${T + 32} L ${X + 19} ${T + 132} L ${X} ${T + 158} L ${X - 19} ${T + 132} L ${X - 8} ${T + 32} Z`, s.tie, 6);
    for (const d of [-1, 1]) P(c, `M ${X + d * 42} ${T - 4} L ${X + d * 74} ${T + 8} L ${X + d * 62} ${T + 84} L ${X + d * 44} ${T + 92} L ${X} ${T + 178} Z`, s.colD, 7); if (s.flower) BLOOM(c, X + 74, T + 92, 1.5, '#fff'); }
}
function dressBody(c, s, p) {
  const T = SH - 2, st = p.walk ? Math.sin((p.t || 0) * 11) * 20 : 0, br = s.fit === 'bride', Hm = br ? 966 : 780, W2 = br ? 196 : 142;
  if (!br) for (const d of [-1, 1]) { const x = (v) => X + d * v - st, l = p.walk ? -Math.max(0, d * Math.cos((p.t || 0) * 11) * 14) : 0; P(c, `M ${X + d * 38} 740 L ${x(36)} ${950 + l}`, null, 40); P(c, `M ${X + d * 38} 740 L ${x(36)} ${950 + l}`, null, 24, s.skin);
    P(c, `M ${x(12)} ${985 + l} L ${x(14)} ${946 + l} Q ${x(36)} ${960 + l} ${x(58)} ${944 + l} Q ${x(96)} ${956 + l} ${x(98)} ${985 + l} Z`, s.shoe, 8); }
  const b = `M ${X - 52} ${T} Q ${X - 92} ${T + 6} ${X - 88} ${T + 60} Q ${X - 84} 450 ${X - 66} 510 Q ${X - 110} 640 ${X - W2} ${Hm} Q ${X} ${Hm + (br ? 24 : 42)} ${X + W2} ${Hm} Q ${X + 110} 640 ${X + 66} 510 Q ${X + 84} 450 ${X + 88} ${T + 60} Q ${X + 92} ${T + 6} ${X + 52} ${T} Z`;
  P(c, b, s.col); clip(c, b, () => { if (s.floral) for (let i = 0; i < 34; i++) BLOOM(c, X - 130 + 260 * hash(i * 3.7), T + 24 + (i + hash(i)) * 13.6, 0.9 + 0.4 * hash(i * 9), ['#fff4e0', '#ffd23f', '#ff9fc0'][i % 3]);
    if (s.sparkle) for (let i = 0; i < 70; i++) circ(c, X - 130 + 260 * hash(i * 5.3), T + 20 + 440 * hash(i * 2.9), 2 + 3 * hash(i), i % 2 ? '#fff' : '#ffe08a', 0);
    alpha(c, 0.6, () => P(c, `M ${X + 52} ${T - 10} Q ${X + 36} 480 ${X + 34} 520 Q ${X + W2 * 0.56} 660 ${X + W2 * 0.6} ${Hm + 50} L ${X + W2 + 30} ${Hm + 50} L ${X + W2 + 30} ${T} Z`, s.colD, 0)); for (const v of [-52, 4, 58]) P(c, `M ${X + v * 0.6} 560 Q ${X + v} 660 ${X + v * W2 / 105} ${Hm + 20}`, null, 5, s.colD); });
  P(c, `M ${X - 67} 510 Q ${X} 526 ${X + 67} 510`, null, 25); P(c, `M ${X - 64} 510 Q ${X} 525 ${X + 64} 510`, null, 11, s.frame);
  P(c, `M ${X - 46} ${T + 2} Q ${X} ${T + 66} ${X + 46} ${T + 2} Z`, s.skin, 7);
}
// ---------- faces ----------
const E = {   // brow: [left, right, middle] of his one eyebrow. lid: how closed. slide: her glasses drop. m: mouth, eye: eye shape
  neutral: { m: 'smile' }, happy: { m: 'laugh', brow: [-14, -14, -24] }, laugh: { m: 'laugh', eye: 'arc', brow: [-14, -14, -24] }, grin: { m: 'grin', brow: [-6, -26, -16] }, fake: { m: 'grin', lid: 0.36, brow: [-34, -34, -40] },
  smug: { m: 'smirk', brow: [6, -46, 0], lid: 0.42 }, sly: { m: 'smirk', brow: [16, -44, 6], lid: 0.46, mad: 0.6 }, judge: { m: 'flat', lid: 0.32, slide: 1, brow: [8, 8, 8] }, bored: { m: 'flat', lid: 0.5, slide: 1, brow: [8, 8, 8] },
  shock: { m: 'o', eye: 'wide', brow: [-40, -40, -52] }, full0: { m: 'tiny', eye: 'wide', brow: [-30, -30, -38] }, scream: { m: 'scream', eye: 'cross', brow: [-14, -14, -46] },
  angry: { m: 'teeth', brow: [-12, -12, 26], lid: 0.2, mad: 1 }, squint: { m: 'flat', lid: 0.56, mad: 0.4, brow: [14, -16, 8] }, twitch: { m: 'grin', lid: 0.3, tw: 1, brow: [2, -40, 0] },
  sad: { m: 'frown', lid: 0.18, mad: -1, brow: [14, 14, -30] }, awkward: { m: 'wavy', brow: [2, 2, -22] }, confused: { m: 'wavy', brow: [14, -44, -4], odd: 1 }, yuck: { m: 'tongue', eye: 'cross', brow: [6, 6, 16] },
  tired: { m: 'flat', lid: 0.58, bags: 1, brow: [16, 16, 0] }, yawn: { m: 'o', eye: 'shut', bags: 1, brow: [-4, -4, -26] }, full: { m: 'stuffed', eye: 'wide', brow: [-16, -16, -24] },
};
function mouth(c, s, m, x, y, w, open = 0) {
  if (open > 0.04 && ['smile', 'smirk', 'flat', 'frown', 'wavy', 'tiny'].includes(m)) {   // talking: a soft open shape that keeps the mood
    const k = { smile: -8, smirk: -4, frown: 9, wavy: 2, flat: 0, tiny: 0 }[m], q = w * (0.44 + 0.12 * open), hh = 12 + 30 * open, tilt = m === 'smirk' ? -8 : 0, d = `M ${x - q} ${y + k - tilt} Q ${x} ${y - 2 - k * 0.6} ${x + q} ${y + k + tilt} Q ${x + q * 0.8} ${y + hh} ${x} ${y + hh} Q ${x - q * 0.8} ${y + hh} ${x - q} ${y + k - tilt} Z`;
    P(c, d, '#4a1218', 0); clip(c, d, () => { ell(c, x, y + hh, q * 0.6, 11, '#f0686e', 0); if (open > 0.4) P(c, `M ${x - q} ${y - 14} H ${x + q} V ${y + 5} H ${x - q} Z`, '#fff', 0); }); P(c, d, null, 8, s.duo === 'her' ? '#8f1742' : INK); return; }

  const dark = '#4a1218', her = s.duo === 'her', lip = her ? '#8f1742' : INK;
  if (m === 'laugh') { const d = `M ${x - w} ${y - 14} Q ${x} ${y + 2} ${x + w} ${y - 14} Q ${x + w * 0.86} ${y + 52} ${x} ${y + 54} Q ${x - w * 0.86} ${y + 52} ${x - w} ${y - 14} Z`; P(c, d, dark, 0); clip(c, d, () => { circ(c, x, y + 56, 30, '#f0686e', 0); P(c, `M ${x - w} ${y - 24} L ${x + w} ${y - 24} L ${x + w} ${y + 4} Q ${x} ${y + 18} ${x - w} ${y + 4} Z`, '#fff', 0); if (!her) P(c, `M ${x - 4} ${y - 14} L ${x + 5} ${y - 14} L ${x + 5} ${y + 20} L ${x - 4} ${y + 20} Z`, dark, 0); }); P(c, d, null, 8, lip); }
  if (m === 'smile') P(c, `M ${x - w * 0.7} ${y} Q ${x} ${y + 30} ${x + w * 0.7} ${y}`, null, 9, lip);
  if (m === 'grin') { const d = `M ${x - w} ${y - 10} Q ${x} ${y + 8} ${x + w} ${y - 16} Q ${x + w * 0.8} ${y + 36} ${x} ${y + 38} Q ${x - w * 0.8} ${y + 36} ${x - w} ${y - 10} Z`; P(c, d, '#fff', 0); clip(c, d, () => { if (open > 0.04) ell(c, x, y + 18, w * 0.55, 15 * open, dark, 0); else P(c, `M ${x - w} ${y + 12} Q ${x} ${y + 24} ${x + w} ${y + 8}`, null, 5); if (!her) P(c, `M ${x} ${y - 10} V ${y + 14}`, null, 8, dark); }); P(c, d, null, 8, lip); }
  if (m === 'frown') P(c, `M ${x - w * 0.6} ${y + 20} Q ${x} ${y - 14} ${x + w * 0.6} ${y + 20}`, null, 9, lip);
  if (m === 'tiny') P(c, `M ${x - 13} ${y + 8} H ${x + 13}`, null, 10, lip);
  if (m === 'wavy') P(c, `M ${x - w * 0.7} ${y + 8} q ${w * 0.18} -16 ${w * 0.35} 0 t ${w * 0.35} 0 t ${w * 0.35} 0 t ${w * 0.35} -4`, null, 9, lip);
  if (m === 'scream') { const d = `M ${x - w * 0.8} ${y - 22} Q ${x} ${y - 34} ${x + w * 0.8} ${y - 22} Q ${x + w} ${y + 40} ${x} ${y + 44} Q ${x - w} ${y + 40} ${x - w * 0.8} ${y - 22} Z`; P(c, d, dark, 0); clip(c, d, () => { circ(c, x, y + 46, 27, '#f0686e', 0); P(c, `M ${x - w} ${y - 40} H ${x + w} V ${y - 13} H ${x - w} Z`, '#fff', 0); }); P(c, d, null, 8, lip); }
  if (m === 'tongue') { P(c, `M ${x - 4} ${y + 6} L ${x + 26} ${y + 4} V ${y + 32} Q ${x + 11} ${y + 50} ${x - 4} ${y + 32} Z`, '#f0686e', 7); P(c, `M ${x - w * 0.7} ${y + 12} q ${w * 0.35} -18 ${w * 0.7} -4 t ${w * 0.7} -4`, null, 9, lip); }
  if (m === 'stuffed') { for (const d of [-1, 1]) { ell(c, x + d * (her ? 70 : 74), y - (her ? 14 : 2), her ? 31 : 36, her ? 28 : 32, s.skin, 8); } P(c, `M ${x - 15} ${y + 8} Q ${x} ${y} ${x + 15} ${y + 8}`, null, 9, lip); }
  if (m === 'smirk') { P(c, `M ${x - w * 0.6} ${y + 10} Q ${x + 10} ${y + 26} ${x + w * 0.85} ${y - 14}`, null, 9, lip); P(c, `M ${x + w * 0.78} ${y - 24} L ${x + w} ${y - 6}`, null, 7); }
  if (m === 'flat') P(c, `M ${x - w * 0.5} ${y + 12} Q ${x} ${y + 2} ${x + w * 0.5} ${y + 8}`, null, 10, lip);
  if (m === 'o') { ell(c, x, y + 18, 25, 34, dark, 8); clip(c, `M ${x - 30} ${y + 26} h 60 v 40 h -60 Z`, () => ell(c, x, y + 42, 16, 12, '#f0686e', 0)); }
  if (m === 'teeth') { const d = `M ${x - w * 0.9} ${y + 26} Q ${x - w} ${y - 8} ${x} ${y - 10} Q ${x + w} ${y - 8} ${x + w * 0.9} ${y + 26} Q ${x} ${y + 12} ${x - w * 0.9} ${y + 26} Z`; P(c, d, '#fff', 0); clip(c, d, () => { for (let i = -2; i <= 2; i++) P(c, `M ${x + i * w * 0.36} ${y - 14} v 44`, null, 5); }); P(c, d, null, 8, lip); }
}
function eyes(c, s, e, p, ex, ey, rx, ry) {
  const gx = (p.gaze || 0) * rx * 0.42, gy = (p.gazeY || 0) * ry * 0.4, wide = e.eye === 'wide', K = wide ? 1.14 : 1, t = p.t || 0, blink = !wide && Math.floor((t + (p.blinkSeed || 0)) * 10) % 37 === 0;
  for (const d of [-1, 1]) { const x = X + d * ex, lp = new Path2D();
    if (e.eye === 'arc') { P(c, `M ${x - rx * 0.8} ${ey + 14} Q ${x} ${ey - 30} ${x + rx * 0.8} ${ey + 14}`, null, 11); continue; }
    if (e.eye === 'cross') { P(c, `M ${x + d * 22} ${ey - 20} L ${x - d * 16} ${ey} L ${x + d * 22} ${ey + 20}`, null, 11); continue; }
    if (e.bags) alpha(c, 0.6, () => ell(c, x, ey + 14, rx * 0.95, ry * 0.95, '#8a5a86', 0));
    const sm = e.odd && d > 0 ? 0.76 : 1; lp.ellipse(x, ey, rx * K * sm, ry * K * sm, 0, 0, 7); fs(c, lp, '#fff', 0); c.save(); c.clip(lp);
    const lid = blink || e.eye === 'shut' ? 1.1 : (e.lid || 0) + (e.tw && d > 0 ? 0.24 + 0.14 * Math.sin(t * 38) : 0), px = x + gx - (wide ? 0 : d * 3), py = ey + gy + (e.lid ? 5 : 0);
    circ(c, px, py, wide ? 7 : 12, INK, 0); if (!wide) circ(c, px + 4, py - 5, 4, '#fff', 0);
    if (lid) { const yl = ey - ry + 2 * ry * lid, k = (e.mad || 0) * 11 * d; P(c, `M ${x - rx - 6} ${ey - ry - 12} L ${x + rx + 6} ${ey - ry - 12} L ${x + rx + 6} ${yl - k} L ${x - rx - 6} ${yl + k} Z`, s.skinD, lid > 1 ? 0 : 7); }
    c.restore(); fs(c, lp, null, 7); if (lid > 1) P(c, `M ${x - rx} ${ey + 6} Q ${x} ${ey + 24} ${x + rx} ${ey + 6}`, null, 8); }
}
// ---------- his hair, one function per style ----------
const HAIR = {
  mop(c, s) {        // messy, falls over the forehead in chunky locks
    const q = `M ${X - 134} ${Y + 26} Q ${X - 158} ${Y - 20} ${X - 156} ${Y - 72} Q ${X - 184} ${Y - 78} ${X - 192} ${Y - 98} Q ${X - 164} ${Y - 104} ${X - 154} ${Y - 124} Q ${X - 146} ${Y - 172} ${X - 100} ${Y - 188} Q ${X - 112} ${Y - 212} ${X - 100} ${Y - 232} Q ${X - 74} ${Y - 210} ${X - 44} ${Y - 212} Q ${X - 14} ${Y - 218} ${X + 6} ${Y - 246} Q ${X + 16} ${Y - 220} ${X + 40} ${Y - 212} Q ${X + 104} ${Y - 206} ${X + 132} ${Y - 164} Q ${X + 158} ${Y - 172} ${X + 178} ${Y - 156} Q ${X + 154} ${Y - 136} ${X + 156} ${Y - 98} Q ${X + 160} ${Y - 30} ${X + 134} ${Y + 26} L ${X + 118} ${Y - 28} Q ${X + 112} ${Y - 62} ${X + 92} ${Y - 80} L ${X + 84} ${Y - 52} Q ${X + 58} ${Y - 74} ${X + 40} ${Y - 92} L ${X + 24} ${Y - 58} Q ${X - 6} ${Y - 76} ${X - 22} ${Y - 98} Q ${X - 32} ${Y - 74} ${X - 58} ${Y - 56} L ${X - 62} ${Y - 86} Q ${X - 88} ${Y - 70} ${X - 104} ${Y - 40} Q ${X - 112} ${Y - 10} ${X - 134} ${Y + 26} Z`;
    P(c, q, s.hair); clip(c, q, () => { alpha(c, 0.7, () => P(c, `M ${X + 60} ${Y - 214} Q ${X + 126} ${Y - 150} ${X + 104} ${Y - 60} L ${X + 170} ${Y + 40} L ${X + 190} ${Y - 200} Z`, s.hairD, 0)); for (const [a, b, d, w] of [[-126, -70, -178, 12], [-70, -20, -196, 14], [-10, 24, -200, 12]]) P(c, `M ${X + a} ${Y - 92} Q ${X + a} ${Y - 154} ${X + b} ${Y + d}`, null, w, s.hairL); P(c, `M ${X - 22} ${Y - 98} Q ${X - 26} ${Y - 146} ${X + 12} ${Y - 176}`, null, 7); P(c, `M ${X + 40} ${Y - 92} Q ${X + 38} ${Y - 130} ${X + 70} ${Y - 154}`, null, 7); }); P(c, q, null, LW);
  },
};
// ---------- heads ----------
const talkOf = (p) => (p.talk ? 0.12 + 0.88 * Math.abs(Math.sin((p.t || 0) * 17 + (p.blinkSeed || 0))) : 0);
function him(c, s, p, e) {
  // short sides behind the head, ears, then the soft square head
  for (const d of [-1, 1]) { ell(c, X + d * 130, Y + 22, 24, 31, s.skin, 8); P(c, `M ${X + d * 126} ${Y + 10} Q ${X + d * 142} ${Y + 18} ${X + d * 130} ${Y + 34}`, null, 5, s.skinD); }
  const h = `M ${X - 72} ${Y - 122} L ${X + 72} ${Y - 122} Q ${X + 126} ${Y - 122} ${X + 126} ${Y - 64} L ${X + 130} ${Y + 74} Q ${X + 130} ${Y + 138} ${X + 66} ${Y + 138} L ${X - 66} ${Y + 138} Q ${X - 130} ${Y + 138} ${X - 130} ${Y + 74} L ${X - 126} ${Y - 64} Q ${X - 126} ${Y - 122} ${X - 72} ${Y - 122} Z`;
  P(c, h, s.skin); clip(c, h, () => alpha(c, 0.45, () => P(c, `M ${X + 140} ${Y - 130} L ${X + 104} ${Y - 130} Q ${X + 112} ${Y + 98} ${X + 30} ${Y + 122} Q ${X - 60} ${Y + 132} ${X - 140} ${Y + 104} L ${X - 140} ${Y + 150} L ${X + 140} ${Y + 150} Z`, s.skinD, 0)));
  HAIR[s.style](c, s);
  const ey = Y + 6; eyes(c, s, e, p, 45, ey, 34, 37);
  // THE eyebrow: one thick bar over both eyes, it jumps with what he feels
  const [l, r, m] = e.brow || [0, 0, 0], by = ey - 54;
  const B = `M ${X - 86} ${by + l + 8} Q ${X - 42} ${by + l - 16} ${X} ${by + m} Q ${X + 42} ${by + r - 16} ${X + 86} ${by + r + 8}`; P(c, B, null, 35); P(c, B, null, 20, s.hairD);
  P(c, `M ${X - 6} ${Y + 34} Q ${X + 26} ${Y + 50} ${X + 4} ${Y + 62} Q ${X - 6} ${Y + 66} ${X - 14} ${Y + 60}`, null, 8);
  mouth(c, s, e.m, X + 2, Y + 92, 54, talkOf(p));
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
  for (const d of [-1, 1]) { const x = X + d * 54; for (const k of [0, 1]) P(c, `M ${x + d * (24 + k * 5)} ${ey - 21 + k * 13} l ${d * 17} ${-12 + k * 6}`, null, 7); const a = e.brow ? e.brow[0] * 0.42 : 0, i = (e.mad || 0) * 20; P(c, `M ${x - d * 26} ${ey - 58 + a + i} Q ${x + d * 4} ${ey - 74 + a} ${x + d * 30} ${ey - 58 + a}`, null, 10, s.hairD); }
  P(c, `M ${X - 9} ${Y + 58} Q ${X} ${Y + 67} ${X + 10} ${Y + 57}`, null, 7);
  // THE glasses: they slide down when she is judging you
  const gy = ey + 6 + (e.slide ? 74 : e.eye === 'wide' ? -8 : 0), r = 51, sl = e.slide ? 0.05 : 0; c.save(); c.translate(X, gy); c.rotate(sl);
  for (const d of [-1, 1]) { circ(c, d * 57, 0, r, 'rgba(255,250,225,0.14)', 0); P(c, `M ${d * 107} -8 L ${d * 134} -18`, null, 17); P(c, `M ${d * 107} -8 L ${d * 134} -18`, null, 7, s.frame); circ(c, d * 57, 0, r, null, 21); circ(c, d * 57, 0, r, null, 10, s.frame); P(c, `M ${d * 57 - 30} -14 Q ${d * 57 - 24} -30 ${d * 57 - 8} -33`, null, 6, 'rgba(255,255,255,0.9)'); }
  P(c, 'M -9 -8 Q 0 -16 9 -8', null, 19); P(c, 'M -9 -8 Q 0 -16 9 -8', null, 8, s.frame); c.restore();
  mouth(c, s, e.m, X, Y + 98 + (e.slide ? 28 : 0), e.slide ? 34 : 40, talkOf(p));
}
function extras(c, s, p) {   // things worn on the head for a joke: sunglasses, party hat, sweat
  if (p.shades > 0) { const k = p.shades, y = Y + 4 + (p.shadesY || 0) - 90 * Math.max(0, 1 - k); c.save(); c.translate(X + (p.shadesX || 0), y); c.rotate(p.shadesR || 0); c.scale(k, k);
    for (const d of [-1, 1]) { P(c, `M ${d * 8} -34 L ${d * 104} -38 L ${d * 98} 14 Q ${d * 60} 50 ${d * 20} 26 Z`, '#17171d', 6); P(c, `M ${d * 46} -20 L ${d * 30} 8`, null, 8, 'rgba(255,255,255,0.75)'); P(c, `M ${d * 100} -30 L ${d * 130} -20`, null, 10); } P(c, 'M -14 -26 H 14', null, 11); c.restore(); }
  if (p.stache > 0) { c.save(); c.translate(X + (p.stX || 0), Y + 76 + (p.stY || 0)); c.rotate(p.stR || 0); c.scale(p.stache, p.stache); const q = (d) => `M 0 -10 Q ${d * 30} -30 ${d * 66} -8 Q ${d * 98} 12 ${d * 122} -8 Q ${d * 134} -22 ${d * 120} -34 Q ${d * 150} -36 ${d * 146} -4 Q ${d * 136} 34 ${d * 84} 30 Q ${d * 30} 28 0 8 Z`; for (const d of [-1, 1]) P(c, q(d), '#3a2016', 8); for (const d of [-1, 1]) P(c, `M ${d * 22} -8 Q ${d * 56} -2 ${d * 84} 14`, null, 6, '#7a4a30'); c.restore(); }      // the fake moustache
  if (p.mono > 0) { c.save(); c.translate(X + 45, Y + 6); c.scale(p.mono, p.mono); circ(c, 0, 0, 47, 'rgba(210,235,255,0.22)', 17); circ(c, 0, 0, 47, null, 8, '#ffd24a'); P(c, 'M 44 20 Q 84 90 66 190', null, 9); P(c, 'M 44 20 Q 84 90 66 190', null, 4, '#ffd24a'); c.restore(); }
  if (p.fedora > 0) { c.save(); c.translate(X + 4, Y - 168 + (p.feY || 0)); c.rotate(p.feR ?? -0.08); c.scale(p.fedora, p.fedora); P(c, 'M -98 4 Q -92 -84 -58 -88 Q -20 -66 0 -72 Q 30 -92 62 -86 Q 94 -74 98 4 Z', '#6b4327', 9); P(c, 'M -99 4 Q -98 -22 -94 -32 Q 0 -12 94 -32 Q 98 -20 99 4 Z', '#c8302a', 7); P(c, 'M -158 6 Q -100 -14 0 -8 Q 100 -14 158 6 Q 90 38 0 34 Q -90 38 -158 6 Z', '#7d5030', 9); c.restore(); }
  if (p.hat) { c.save(); c.translate(X + 30, Y - (s.duo === 'him' ? 196 : 276)); c.rotate(0.16); P(c, 'M -62 20 Q 0 38 62 20 L 6 -112 Z', '#3fb0c8', 8); for (let i = 0; i < 5; i++) circ(c, -30 + i * 15, 4 - 26 * (i % 2), 8, '#ffd21f', 0); circ(c, 6, -114, 15, '#ff7fb0', 6); c.restore(); }
  if (p.sweat || p.expr === 'awkward') P(c, `M ${X - 158} ${Y - 60} Q ${X - 178} ${Y - 26} ${X - 158} ${Y - 18} Q ${X - 138} ${Y - 26} ${X - 158} ${Y - 60} Z`, '#8fd0ff', 6);
}
export function drawDuo(c, s, p = {}) {
  c.clearRect(0, 0, 512, 1024); const e = E[p.expr || 'neutral'] || E.neutral, bob = p.bob ? Math.sin((p.t || 0) * 6) * 5 : 0, a = angles(p), K = 0.78, front = p.prop === 'news' || ['cheeks', 'ears', 'eat', 'cover', 'zip'].includes(p.arms), MID = ['card', 'bill', 'phone', 'gift', 'sack', 'env', 'file', 'news'], hL = joints(-1, a[0])[2], hR = joints(1, a[1])[2], mid = [X, (hL[1] + hR[1]) / 2];
  c.save(); c.translate(256 * (1 - K), 975 - 988 * K + bob); c.scale(K, K);
  const arms = () => { if (MID.includes(p.prop)) drawProp(c, p.prop, p.prop === 'gift' ? [X, mid[1] + 26] : mid); arm(c, s, -1, a[0], p.arms === 'guns'); arm(c, s, 1, a[1], ['idea', 'point', 'guns'].includes(p.arms)); if (p.prop && !MID.includes(p.prop)) drawProp(c, p.prop, hR); };
  if (s.fit === 'bride') alpha(c, 0.8, () => P(c, `M ${X - 70} ${Y - 130} Q ${X - 210} 300 ${X - 190} 800 Q ${X} 850 ${X + 190} 800 Q ${X + 210} 300 ${X + 70} ${Y - 130} Z`, '#dfe9f2', 7));
  P(c, `M ${X} ${Y + 120} L ${X} ${SH + 20}`, null, 62); P(c, `M ${X} ${Y + 120} L ${X} ${SH + 20}`, null, 45, s.skinD);
  if (s.fit === 'dress' || s.fit === 'bride') dressBody(c, s, p); else { c.save(); if (s.duo === 'her') { c.translate(X, 0); c.scale(0.86, 1); c.translate(-X, 0); } topBody(c, s, p); c.restore(); }
  if (!front) arms();
  s.duo === 'him' ? him(c, s, p, e) : her(c, s, p, e); extras(c, s, p); if (front) arms();
  c.restore();
}
