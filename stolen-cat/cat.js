// Tripod, the three-legged cat: flat 2D, code-drawn like the duo. Two hind legs, one front leg, a notch in one ear.
// drawCat(ctx, pose) paints on a 640x640 canvas (ground at y 610). drawHeld paints the cat hanging in someone's arms.
import { hash } from './lib.js';
const INK = '#17110f', LW = 9, O = '#f0862e', OD = '#c75f16', CR = '#fff0d8', PK = '#ff9fae';
const fs = (c, d, fill, lw = LW, st = INK) => { const p = typeof d === 'string' ? new Path2D(d) : d; if (fill) { c.fillStyle = fill; c.fill(p); } if (lw) { c.lineWidth = lw; c.strokeStyle = st; c.lineJoin = c.lineCap = 'round'; c.stroke(p); } };
const ell = (c, x, y, a, b, fill, lw = LW, r = 0) => { const p = new Path2D(); p.ellipse(x, y, a, b, r, 0, 7); fs(c, p, fill, lw); return p; };
const inside = (c, p, fn) => { c.save(); c.clip(typeof p === 'string' ? new Path2D(p) : p); fn(); c.restore(); };
const alpha = (c, a, fn) => { c.save(); c.globalAlpha *= a; fn(); c.restore(); };
const tube = (c, d, w, col = O) => { fs(c, d, null, w + 17); fs(c, d, null, w, col); };

function head(c, x, y, o, rot = 0) {
  const t = o.t || 0, e = o.expr || 'neutral', gx = (o.gaze || 0) * 9, gy = (o.gazeY || 0) * 8, tw = Math.max(0, Math.sin(t * 2.3) - 0.93) * 60;
  c.save(); c.translate(x, y); c.rotate(rot);
  const flat = ['sad', 'shock'].includes(e) ? 16 : 0;
  fs(c, `M -98 -18 L ${-100 - flat} ${-122 + flat - tw * 0.4} Q ${-92 - flat} ${-138 + flat} ${-76 - flat * 0.5} ${-128 + flat} L -14 -78 Z`, O); fs(c, `M -84 -48 L ${-86 - flat} ${-102 + flat} L -48 -76 Z`, PK, 0);
  fs(c, `M 98 -18 L ${106 + flat} ${-84 + flat} L ${84 + flat} ${-90 + flat} L ${98 + flat} ${-118 + flat} Q ${90 + flat} ${-136 + flat} ${74 + flat * 0.5} ${-126 + flat} L 14 -78 Z`, O); fs(c, `M 82 -48 L ${78 + flat} ${-98 + flat} L 48 -76 Z`, PK, 0);
  const H = ell(c, 0, 0, 116, 94, O, 0);
  inside(c, H, () => { alpha(c, 0.5, () => fs(c, 'M 130 -60 Q 100 60 0 78 Q -60 90 -120 60 L -100 130 L 140 130 Z', OD, 0)); ell(c, 0, 52, 66, 46, CR, 0);
    for (const [px, l] of [[-28, 34], [0, 44], [28, 34]]) fs(c, `M ${px} -96 L ${px * 0.8} ${-96 + l}`, null, 13, OD); for (const d of [-1, 1]) for (const k of [0, 1]) fs(c, `M ${d * 122} ${-4 + k * 24} L ${d * 88} ${0 + k * 18}`, null, 11, OD);
    if (o.dirty) alpha(c, 0.55, () => { ell(c, -70, -48, 26, 15, '#6b4a30', 0, 0.4); ell(c, 82, 30, 22, 14, '#6b4a30', 0, -0.5); ell(c, 30, 74, 20, 10, '#6b4a30', 0); }); });
  fs(c, H, null);
  if (o.dirty) fs(c, 'M -8 -92 L -22 -116 M 4 -94 L 6 -122 M 14 -92 L 30 -112', null, 8);
  for (const d of [-1, 1]) for (const k of [0, 1]) fs(c, `M ${d * 74} ${38 + k * 16} L ${d * 142} ${26 + k * 28}`, null, 4);
  if (['happy', 'love', 'big'].includes(e)) alpha(c, 0.55, () => { ell(c, -78, 34, 17, 11, '#ff6a78', 0); ell(c, 78, 34, 17, 11, '#ff6a78', 0); });
  const blink = !['shock', 'happy', 'sleep'].includes(e) && Math.floor((t + 1.7) * 10) % 41 === 0;
  for (const d of [-1, 1]) { const x0 = d * 49, y0 = -4;
    if (e === 'happy') { fs(c, `M ${x0 - 24} ${y0 + 12} Q ${x0} ${y0 - 26} ${x0 + 24} ${y0 + 12}`, null, 10); continue; }
    if (e === 'sleep' || blink) { fs(c, `M ${x0 - 24} ${y0} Q ${x0} ${y0 + 22} ${x0 + 24} ${y0}`, null, 10); continue; }
    const wide = e === 'shock', big = ['sad', 'big', 'love'].includes(e), p = new Path2D(); p.ellipse(x0, y0, wide ? 32 : 29, wide ? 37 : 33, 0, 0, 7);
    fs(c, p, wide ? '#fff' : '#9fd84a', 0); inside(c, p, () => {
      if (wide) ell(c, x0 + gx * 0.6, y0 + gy * 0.6, 7, 9, INK, 0);
      else { ell(c, x0 + gx, y0 + gy + (big ? 2 : 0), big ? 23 : 12, big ? 27 : 24, INK, 0); ell(c, x0 + gx + 8, y0 + gy - 11, big ? 8 : 5, big ? 9 : 6, '#fff', 0); if (big) ell(c, x0 + gx - 8, y0 + gy + 11, 4.5, 5, '#fff', 0); }
      if (e === 'judge') fs(c, `M ${x0 - 40} ${y0 - 50} H ${x0 + 40} V ${y0 - 4 + d * 0} H ${x0 - 40} Z`, OD, 7);
      if (e === 'sad') fs(c, `M ${x0 - 40} ${y0 - 50} H ${x0 + 40} V ${y0 - 16 + d * 9} L ${x0 - 40} ${y0 - 16 - d * 9} Z`, OD, 6); });
    fs(c, p, null, 7); if (e === 'sad') fs(c, `M ${x0 - d * 20} ${y0 - 56} L ${x0 + d * 18} ${y0 - 44}`, null, 8, OD); }
  if (e === 'sad' && o.tear) { const k = (t * 0.9) % 1; alpha(c, 1 - k * k, () => fs(c, `M 64 ${32 + 50 * k} q -12 20 0 26 q 12 -6 0 -26 Z`, '#8fd0ff', 5)); }
  fs(c, 'M -13 24 Q 0 18 13 24 L 0 38 Z', '#e8586e', 6);
  const op = o.talk ? Math.abs(Math.sin(t * 9)) : 0;
  if (op > 0.08) { ell(c, 0, 58, 19, 8 + 17 * op, '#5a1620', 7); }
  else if (e === 'sad' || e === 'judge') fs(c, 'M -20 62 Q 0 44 20 62 M 0 38 V 50', null, 7);
  else if (e === 'shock') ell(c, 0, 58, 10, 12, '#5a1620', 7);
  else fs(c, 'M -26 44 Q -14 62 0 46 Q 14 62 26 44', null, 7);
  if (o.crown) { fs(c, 'M -50 -84 L -62 -146 L -28 -118 L 0 -160 L 28 -118 L 62 -146 L 50 -84 Q 0 -100 -50 -84 Z', '#ffd21f', 8); for (const q of [-28, 0, 28]) ell(c, q, -104, 7, 8, q ? '#3fb0e8' : '#e8303a', 4); }
  c.restore();
}
const collar = (c, x, y, w) => { fs(c, `M ${x - w} ${y} Q ${x} ${y + 26} ${x + w} ${y}`, null, 27); fs(c, `M ${x - w} ${y} Q ${x} ${y + 26} ${x + w} ${y}`, null, 13, '#e8303a'); ell(c, x, y + 26, 14, 14, '#ffd21f', 6); };
const stripes = (c, l) => { for (const d of l) fs(c, d, null, 14, OD); };
const nub = (c, x, y, r) => { ell(c, x, y, 27, 25, O, 8, r); fs(c, `M ${x - 9} ${y + 7} l 18 6 M ${x - 5} ${y + 1} l -3 14 M ${x + 6} ${y + 4} l -3 14`, null, 4); };      // the leg that isn't there

function sit(c, o) {
  const t = o.t || 0, sw = Math.sin(t * 2.6), br = Math.sin(t * 3) * 3;
  tube(c, `M 78 -34 Q 170 -20 ${176 + sw * 10} -104 Q ${178 + sw * 22} -160 ${142 + sw * 30} -176`, 30); ell(c, 142 + sw * 30, -176, 13, 13, CR, 0);
  for (const d of [-1, 1]) { ell(c, d * 78, -58, 56, 60, O); fs(c, `M ${d * 40} -8 Q ${d * 40} -40 ${d * 84} -38 Q ${d * 122} -36 ${d * 122} -8 Z`, CR, 8); }
  const b = `M -66 -${230 + br} Q -104 -120 -84 -14 Q 0 4 84 -14 Q 104 -120 66 -${230 + br} Z`; fs(c, b, O); inside(c, b, () => { ell(c, 0, -120, 50, 86, CR, 0); stripes(c, ['M -110 -150 L -66 -140', 'M -110 -106 L -70 -100', 'M 110 -150 L 66 -140', 'M 110 -106 L 70 -100']); alpha(c, 0.4, () => fs(c, 'M 60 -240 Q 60 -100 40 0 L 120 0 L 120 -240 Z', OD, 0)); if (o.dirty) alpha(c, 0.5, () => { ell(c, -40, -70, 28, 18, '#6b4a30', 0); ell(c, 50, -170, 24, 16, '#6b4a30', 0); }); });
  tube(c, 'M -30 -132 L -34 -26', 38); fs(c, 'M -64 -2 Q -66 -36 -34 -36 Q -4 -36 -6 -2 Z', CR, 8);
  nub(c, 40, -128, -0.3);
  if (o.collar) collar(c, 0, -218, 58);
  head(c, 0, -290 - br, o, (o.tilt || 0) + 0.03 * Math.sin(t * 1.7));
}
function side(c, o, eat) {      // walks to the right; mirrored with dir -1. One front leg, so it hops
  const t = o.t || 0, w = eat ? 0 : t * 11, hop = eat ? 0 : Math.abs(Math.sin(w)) * 20, s = eat ? 0 : Math.sin(w) * 30, sw = Math.sin(t * (eat ? 5 : 3));
  c.save(); c.scale(o.dir || 1, 1); c.translate(-20, -hop);
  tube(c, `M -120 -150 Q -186 -160 ${-184 + sw * 14} -226 Q ${-184 + sw * 24} -270 ${-150 + sw * 26} -280`, 28);
  const leg = (x, q, col) => { tube(c, `M ${x} -100 L ${x + q} ${-20 + hop * 0.5}`, 36, col); fs(c, `M ${x + q - 28} ${hop * 0.6} Q ${x + q - 28} ${-32 + hop * 0.6} ${x + q + 6} ${-32 + hop * 0.6} Q ${x + q + 38} ${-30 + hop * 0.6} ${x + q + 36} ${hop * 0.6} Z`, CR, 8); };
  leg(-104, -s, OD); leg(-70, s, O);
  const b = eat ? 'M -140 -110 Q -146 -204 -50 -198 Q 40 -190 96 -120 Q 104 -60 40 -62 Q -60 -56 -110 -64 Q -138 -74 -140 -110 Z' : 'M -140 -120 Q -146 -206 -50 -202 Q 60 -212 104 -180 Q 124 -110 70 -72 Q -40 -56 -110 -66 Q -138 -80 -140 -120 Z';
  fs(c, b, O); inside(c, b, () => { ell(c, -20, -52, 100, 34, CR, 0); stripes(c, ['M -100 -214 L -92 -150', 'M -58 -214 L -52 -146', 'M -16 -214 L -14 -150']); if (o.dirty) alpha(c, 0.5, () => { ell(c, -70, -100, 30, 18, '#6b4a30', 0); ell(c, 30, -150, 24, 14, '#6b4a30', 0); }); });
  leg(56, s * 0.9, O); nub(c, 92, -104, 0.4);
  if (o.collar && !eat) collar(c, 96, -196, 46);
  if (eat) head(c, 134, -92 + 10 * Math.abs(Math.sin(t * 8)), { ...o, talk: false }, 0.12); else head(c, 122, -252, o, 0.05 * Math.sin(w));
  c.restore();
}
function sleep(c, o) {
  const t = o.t || 0, b = 5 * Math.sin(t * 2.4), d = `M -170 -60 Q -176 ${-170 - b} -10 ${-176 - b} Q 176 ${-170 - b} 172 -56 Q 160 -4 0 -4 Q -160 -4 -170 -60 Z`;
  fs(c, d, O); inside(c, d, () => { stripes(c, ['M 10 -190 L 16 -130', 'M 56 -186 L 60 -122', 'M 102 -176 L 104 -112']); alpha(c, 0.4, () => fs(c, 'M -170 -30 Q 0 10 180 -80 L 180 10 H -170 Z', OD, 0)); });
  tube(c, `M 150 -50 Q 120 -14 10 -20 Q -40 -22 -70 -14`, 34); ell(c, -72, -15, 15, 15, CR, 0);
  if (o.collar) collar(c, -78, -44, 48);
  head(c, -80, -98 - b * 0.6, { ...o, expr: 'sleep' }, -0.14);
}
export function drawHeld(c, x, y, k, o) {   // head centre at x, y
  const t = o.t || 0, sw = Math.sin(t * 3) * 0.08; c.save(); c.translate(x, y); c.scale(k, k);
  c.save(); c.translate(0, 230); c.rotate(sw); c.translate(0, -230); tube(c, `M 20 220 Q 60 330 ${20 + 90 * sw * 4} 372`, 28); for (const d of [-1, 1]) { tube(c, `M ${d * 46} 220 L ${d * 56} 290`, 38); fs(c, `M ${d * 56 - 32} 322 Q ${d * 56 - 34} 280 ${d * 56} 280 Q ${d * 56 + 34} 280 ${d * 56 + 32} 322 Z`, CR, 8); } c.restore();
  const b = 'M -64 60 Q -98 160 -80 246 Q 0 276 80 246 Q 98 160 64 60 Z'; fs(c, b, O); inside(c, b, () => { ell(c, 0, 170, 48, 86, CR, 0); stripes(c, ['M -110 130 L -64 138', 'M -110 180 L -70 184', 'M 110 130 L 64 138', 'M 110 180 L 70 184']); });
  tube(c, `M -44 112 L ${-62 - 60 * sw} 168`, 34); ell(c, -63 - 60 * sw, 178, 22, 19, CR, 8); nub(c, 50, 118, 0.3);
  if (o.collar) collar(c, 0, 76, 56); head(c, 0, 0, o, (o.tilt || 0) + sw * 0.4); c.restore();
}
export function drawCat(c, p) {
  c.clearRect(0, 0, 640, 640); c.save(); c.translate(320, 610); const k = p.pose || 'sit';
  if (k === 'sit') sit(c, p); else if (k === 'sleep') sleep(c, p); else side(c, p, k === 'eat');
  c.restore(); void hash;
}
