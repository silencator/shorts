// Code-drawn 2D characters: round heads, stick limbs, flat painted outfits.
// drawChar(ctx, spec, pose) paints one character onto a 512x1024 canvas. Pure function of its inputs.
import { hash } from './lib.js';

export const CW = 512, CH = 1024;
const INK = '#141110', LW = 8;
const HX = 256, HY = 178, HR = 138;      // head centre and radius
const SH_Y = 352;                         // shoulder line

// ---------- people ----------
const HUB = { hair: 'messy', hairCol: '#4b3020', stubble: true }, WIFE = { hair: 'wavy', hairCol: '#cf5a24', lips: true, lash: true, lipCol: '#c8283c' }, FR = { hair: 'fringe', hairCol: '#241d33', lips: true, lash: true, hoops: '#f2c14a' };
export const CAST = {
  // the husband: blue is his colour
  hub:   { ...HUB, outfit: 'casual', col: '#f3ead8', pants: '#4a3b34', blazer: '#2b4a80' },            // the night with the friend
  hubH:  { ...HUB, outfit: 'casual', col: '#5f8ac8', pants: '#2e3448', knit: true },                    // at home
  hub1:  { ...HUB, outfit: 'casual', col: '#5a86b8', pants: '#33415c', plaid: true },                   // anniversary no. 1 (caught in the rain)
  hub2:  { ...HUB, outfit: 'suit', col: '#2f4a78', tie: '#e8b84a' },
  hub3:  { ...HUB, outfit: 'casual', col: '#e9f0f8', pants: '#33415c', floral: ['#5a86b8', '#8fb4d8', '#2f4a78'] },
  hub4:  { ...HUB, outfit: 'suit', col: '#20222c', tie: '#20222c', bow: true },
  hubY:  { ...HUB, stubble: false, outfit: 'casual', col: '#4a78b8', pants: '#5a4a3a', hood: true },    // back then
  // the wife: long copper waves, always red
  wife1: { ...WIFE, outfit: 'dress', col: '#d62f3e' },
  wife2: { ...WIFE, outfit: 'gown', col: '#a81a34', sparkle: true, pearls: true },
  wife3: { ...WIFE, outfit: 'dress', col: '#ee5a52', floral: ['#fff4e0', '#ffd27a', '#fff4e0'] },
  wife4: { ...WIFE, outfit: 'gown', col: '#d62f3e', pearls: true },
  wifeH: { ...WIFE, outfit: 'casual', col: '#dc4238', pants: '#f0e2cc', knit: true },
  // the friend: short black fringe, gold hoops, always teal
  friend: { ...FR, outfit: 'dress', col: '#17a39c' },
  friendY:{ ...FR, outfit: 'casual', col: '#2fb8ac', pants: '#3a4668', hood: true },
  // the steakhouse
  waiter: { hair: 'side', hairCol: '#2b2018', stache: true, outfit: 'casual', col: '#f7f3ea', pants: '#1f1c22', apron: true, apronC: '#33211c', bow: true, tie: '#b8262e' },
  chef:   { hair: 'bald', beard: '#6a3a20', outfit: 'casual', col: '#f7f3ea', pants: '#3a3a44', chefhat: true },
  g1: { hair: 'bun', hairCol: '#8a5a34', outfit: 'dress', col: '#8a5a9a', lips: true, lash: true }, g2: { hair: 'bald', outfit: 'suit', col: '#6a4a34', tie: '#f0c04a', glasses: true, beard: '#7a6a5a' },
};

// ---------- helpers ----------
const tex = (c, x0, y0, x1, y1, seed, alpha = 0.06) => {     // painted fabric grain, deterministic
  c.save(); c.globalAlpha = alpha;
  for (let i = 0; i < 90; i++) {
    const x = x0 + hash(seed + i) * (x1 - x0), y = y0 + hash(seed + i * 3.1) * (y1 - y0), l = 10 + 30 * hash(seed + i * 7.7);
    c.strokeStyle = hash(seed + i * 1.3) > 0.5 ? '#fff' : '#000'; c.lineWidth = 2 + 3 * hash(seed + i * 5.1);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + l * 0.15, y + l); c.stroke();
  }
  c.restore();
};
function shade(c, col, x0, y0, x1, y1) {                    // soft top-left light on a flat fill
  const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.22)');
  return g;
}
function poly(c, pts, fill, stroke = true, lw = LW) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
}
function blob(c, pts, fill, stroke = true, lw = LW) {        // smooth closed curve through points
  const n = pts.length; c.beginPath();
  for (let i = 0; i < n; i++) {
    const p0 = pts[i], p1 = pts[(i + 1) % n], m = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
    if (i === 0) { const pl = pts[n - 1]; c.moveTo((pl[0] + p0[0]) / 2, (pl[1] + p0[1]) / 2); }
    c.quadraticCurveTo(p0[0], p0[1], m[0], m[1]);
  }
  c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); }
}
const circle = (c, x, y, r, fill, lw = LW) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); if (fill) { c.fillStyle = fill; c.fill(); } if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); } };
const line = (c, pts, lw = LW, col = INK) => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) c.lineTo(p[0], p[1]); c.lineWidth = lw; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); };

// arm angles: [upper, fore] in degrees from straight down, positive = away from the body
export const ARMS = {
  down: [[12, 6], [12, 6]], hold: [[30, -100], [30, -100]], mic: [[12, 6], [25, -140]], wave: [[12, 6], [140, 172]], waveL: [[140, 172], [12, 6]],
  point: [[12, 6], [30, 64]], hips: [[40, -40], [40, -40]], shrug: [[50, 150], [50, 150]], cover: [[12, 6], [30, -128]],
  glass: [[12, 6], [20, -95]], give: [[12, 6], [26, 58]], take: [[70, 80], [12, 6]], eat: [[12, 6], [20, -142]], read: [[34, -118], [34, -118]], zip: [[12, 6], [22, -150]], sneak: [[30, 70], [-10, -30]], guns: [[14, 122], [14, 122]], cheeks: [[116, 229], [116, 229]], up: [[135, 170], [135, 170]], heart: [[12, 6], [28, -112]], cross: [[26, -82], [26, -82]], ears: [[122, 222], [122, 222]], mug: [[12, 6], [24, -118]], raise: [[12, 6], [96, 160]], serve: [[26, -70], [26, -70]], clap: [[10, -80], [10, -80]], cheersR: [[26, -98], [26, 135]], cheersL: [[26, 135], [26, -98]], shield: [[30, -150], [30, -150]], belly: [[24, -76], [24, -76]], pointL: [[24, 112], [12, 6]], pointUp: [[12, 6], [50, 150]], eatL: [[24, -138], [26, -98]], hug: [[24, -60], [54, 150]], hugL: [[54, 150], [24, -60]], tray: [[12, 6], [12, 172]], umb: [[12, 6], [24, -150]], dance: [[120, 160], [20, 60]],
};
function armPts(side, a) {   // side -1 = character's right (screen left)
  const s = [HX + side * 92, SH_Y + 14], u = a[0] * Math.PI / 180, f = a[1] * Math.PI / 180;
  const e = [s[0] + side * 128 * Math.sin(u), s[1] + 128 * Math.cos(u)], h = [e[0] + side * 118 * Math.sin(f), e[1] + 118 * Math.cos(f)];
  return [s, e, h];
}

// ---------- outfits ----------
function drawSuit(c, s, seed) {
  const top = SH_Y - 12, hem = 760;
  const body = [[HX - 100, top + 18], [HX - 70, top], [HX + 70, top], [HX + 100, top + 18], [HX + 104, hem], [HX - 104, hem]];
  poly(c, body, s.col); poly(c, body, shade(c, s.col, HX - 100, top, HX + 100, hem), false); tex(c, HX - 100, top, HX + 100, hem, seed);
  poly(c, [[HX - 42, top], [HX + 42, top], [HX, top + 170]], '#f7f4ee', true, 6);                 // shirt
  if (s.bow) { poly(c, [[HX, top + 26], [HX - 34, top + 8], [HX - 34, top + 46]], s.tie, true, 5); poly(c, [[HX, top + 26], [HX + 34, top + 8], [HX + 34, top + 46]], s.tie, true, 5); circle(c, HX, top + 26, 9, s.tie, 5); }
  else {
    const o = s.tieLoose ? 10 : 0;
    poly(c, [[HX - 13 + o, top + 6 + o], [HX + 13 + o, top + 6 + o], [HX + 8 + o * 0.6, top + 34 + o], [HX + 18 + o * 0.3, top + 150], [HX + o * 0.2, top + 176], [HX - 18 + o * 0.3, top + 150], [HX - 8 + o * 0.6, top + 34 + o]], s.tie, true, 5);
  }
  const lap = 'rgba(0,0,0,0.28)';
  poly(c, [[HX - 42, top], [HX - 66, top + 6], [HX - 46, top + 92], [HX, top + 172]], lap, true, 5);
  poly(c, [[HX + 42, top], [HX + 66, top + 6], [HX + 46, top + 92], [HX, top + 172]], lap, true, 5);
  line(c, [[HX, top + 172], [HX, hem]], 5);
  circle(c, HX + 14, top + 230, 7, '#222', 3); circle(c, HX + 14, top + 300, 7, '#222', 3);
  if (s.flower) { circle(c, HX - 62, top + 70, 14, '#f4f0f2', 4); circle(c, HX - 62, top + 70, 5, '#e9c04a', 0); }
  else poly(c, [[HX - 84, top + 92], [HX - 50, top + 92], [HX - 56, top + 78], [HX - 78, top + 76]], '#f2efe6', true, 4);  // pocket square
}
function drawBride(c, s, seed) {
  const top = SH_Y - 14;
  const skirt = [[HX - 70, 470], [HX + 70, 470], [HX + 150, 700], [HX + 208, 985], [HX - 208, 985], [HX - 150, 700]];
  blob(c, [[HX - 72, 465], [HX + 72, 465], [HX + 160, 720], [HX + 214, 990], [HX, 1000], [HX - 214, 990], [HX - 160, 720]], s.col);
  c.save(); c.globalAlpha = 0.18; for (let i = -4; i <= 4; i++) line(c, [[HX + i * 14, 500], [HX + i * 46, 975]], 4, '#8a8a99'); c.restore();
  for (let i = 0; i < 13; i++) { const x = HX - 200 + i * 33.3; c.beginPath(); c.arc(x, 992, 15, 0, Math.PI); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); }
  poly(c, [[HX - 78, top + 18], [HX - 52, top], [HX + 52, top], [HX + 78, top + 18], [HX + 72, 476], [HX - 72, 476]], s.col);
  c.save(); c.globalAlpha = 0.5; for (let i = 0; i < 26; i++) circle(c, HX - 60 + hash(seed + i) * 120, top + 40 + hash(seed + i * 2) * 110, 3, '#cfd2e0', 0); c.restore();
  line(c, [[HX - 74, 476], [HX + 74, 476]], 10, '#e4cf8f');                                      // waist sash
  void skirt;
}
function drawGown(c, s, seed) {
  const top = SH_Y - 12;
  blob(c, [[HX - 70, top + 4], [HX + 70, top + 4], [HX + 90, 520], [HX + 150, 880], [HX - 150, 880], [HX - 90, 520]], s.col);
  blob(c, [[HX - 70, top + 4], [HX + 70, top + 4], [HX + 90, 520], [HX + 150, 880], [HX - 150, 880], [HX - 90, 520]], shade(c, s.col, HX - 150, top, HX + 150, 880), false);
  tex(c, HX - 140, top, HX + 140, 880, seed, 0.05);
  c.save(); c.globalAlpha = 0.22; for (let i = -2; i <= 2; i++) line(c, [[HX + i * 18, 560], [HX + i * 50, 860]], 4, '#000'); c.restore();
}

function drawCasual(c, s, seed, p = {}) {
  const stp = p.walk ? Math.sin(p.t * 11) * 30 : 0, lift = p.walk ? Math.cos(p.t * 11) * 16 : 0;
  const top = SH_Y - 14, hem = 640;
  if (s.hood) blob(c, [[HX - 96, top + 10], [HX, top - 26], [HX + 96, top + 10], [HX + 70, top + 40], [HX - 70, top + 40]], s.col, true, 7);
  const body = [[HX - 104, top + 22], [HX - 66, top], [HX + 66, top], [HX + 104, top + 22], [HX + 112, hem - 20], [HX + 100, hem], [HX - 100, hem], [HX - 112, hem - 20]];
  poly(c, body, s.col); poly(c, body, shade(c, s.col, HX - 100, top, HX + 100, hem), false); tex(c, HX - 100, top, HX + 100, hem, seed);
  if (s.knit) { c.save(); c.globalAlpha = 0.22; for (let i = -3; i <= 3; i++) line(c, [[HX + i * 26, top + 40], [HX + i * 27, hem - 10]], 4, '#7a5418'); c.restore();
    line(c, [[HX - 100, hem - 24], [HX + 100, hem - 24]], 5); poly(c, [[HX - 46, top + 2], [HX + 46, top + 2], [HX + 34, top + 26], [HX - 34, top + 26]], s.col, true, 6); }
  if (s.hood) { line(c, [[HX - 26, top + 30], [HX - 30, top + 120]], 5, '#f2efe6'); line(c, [[HX + 26, top + 30], [HX + 30, top + 118]], 5, '#f2efe6');
    poly(c, [[HX - 70, top + 190], [HX + 70, top + 190], [HX + 80, top + 260], [HX - 80, top + 260]], 'rgba(0,0,0,0.18)', true, 5); }
  if (s.plaid) { c.save(); c.globalAlpha = 0.35; for (let i = -3; i <= 3; i++) line(c, [[HX + i * 30, top + 16], [HX + i * 31, hem - 6]], i % 2 ? 12 : 5, '#1a0c0c'); for (let i = 0; i < 6; i++) line(c, [[HX - 98, top + 40 + i * 44], [HX + 98, top + 40 + i * 44]], i % 2 ? 12 : 5, '#1a0c0c'); c.restore();
    line(c, [[HX, top + 10], [HX, hem - 4]], 5); for (let i = 0; i < 5; i++) circle(c, HX, top + 50 + i * 52, 5, '#f2efe6', 2); poly(c, [[HX - 44, top - 2], [HX, top + 34], [HX + 44, top - 2], [HX + 30, top - 8], [HX - 30, top - 8]], s.col, true, 6); }
  if (s.zig) for (const [y, col] of [[top + 96, s.zig], [top + 128, '#7c2f16']]) { const z = []; for (let i = 0; i <= 12; i++) z.push([HX - 100 + i * 16.7, y + (i % 2 ? 18 : 0)]); line(c, z, 9, col); }
  if (s.pearls) for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.12 + 0.76 * i / 8); circle(c, HX + Math.cos(a) * 52, top + 2 + Math.sin(a) * 36, 7, '#fbf6ea', 3); }
  // trousers: two legs with a little gap, then shoes
  const P = s.pants || '#333';
  poly(c, [[HX - 100, hem - 4], [HX - 4, hem - 4], [HX - 12 - stp, 950 - Math.max(0, lift)], [HX - 92 - stp, 950 - Math.max(0, lift)]], P, true, 7);
  poly(c, [[HX + 4, hem - 4], [HX + 100, hem - 4], [HX + 92 - stp, 950 - Math.max(0, -lift)], [HX + 12 - stp, 950 - Math.max(0, -lift)]], P, true, 7);
  if (!p.walk) poly(c, [[HX - 100, hem - 4], [HX + 100, hem - 4], [HX + 92, 950], [HX - 92, 950]], shade(c, P, HX - 100, hem, HX + 100, 950), false);
  c.save(); c.translate(-stp, -Math.max(0, lift));
  blob(c, [[HX - 100, 944], [HX - 8, 944], [HX - 6, 984], [HX - 108, 988]], '#f2efe6', true, 6); c.restore(); c.save(); c.translate(-stp, -Math.max(0, -lift));
  blob(c, [[HX + 8, 944], [HX + 100, 944], [HX + 108, 988], [HX + 6, 984]], '#f2efe6', true, 6); c.restore();
}

function flowers2d(c, pal, seed, x0, y0, x1, y1, n = 26) { c.save(); c.clip(); for (let i = 0; i < n; i++) { const x = x0 + hash(seed + i * 3.3) * (x1 - x0), y = y0 + (i + hash(seed + i * 7.1)) / n * (y1 - y0), r = 9 + 6 * hash(i + seed); c.fillStyle = pal[i % pal.length]; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + Math.cos(k * 1.257 + i) * r, y + Math.sin(k * 1.257 + i) * r, r * 0.72, 0, 7); c.fill(); } c.fillStyle = '#c86a2a'; c.beginPath(); c.arc(x, y, r * 0.5, 0, 7); c.fill(); } c.restore(); }
function drawDress(c, s, seed) {       // fitted top, swinging skirt to the knee
  const top = SH_Y - 12, P = [[HX - 74, top + 6], [HX + 74, top + 6], [HX + 78, 500], [HX + 128, 640], [HX + 156, 790], [HX - 156, 790], [HX - 128, 640], [HX - 78, 500]];
  blob(c, P, s.col); if (s.floral) { blob(c, P, null, false); flowers2d(c, s.floral, seed, HX - 150, top + 10, HX + 150, 780, 30); }
  blob(c, P, shade(c, s.col, HX - 150, top, HX + 150, 790), false); tex(c, HX - 120, top, HX + 120, 770, seed, 0.05);
  c.save(); c.globalAlpha = 0.2; for (let i = -2; i <= 2; i++) line(c, [[HX + i * 20, 530], [HX + i * 50, 765]], 4, '#000'); c.restore();
  if (s.sparkle) sparkle2d(c, seed, HX - 120, top + 30, HX + 120, 770);
  line(c, [[HX - 80, 506], [HX + 80, 506]], 11, s.cardi ? '#b8804a' : 'rgba(0,0,0,0.35)');
  if (s.cardi) for (const d of [-1, 1]) { blob(c, [[HX + d * 34, top - 4], [HX + d * 84, top - 2], [HX + d * 116, top + 40], [HX + d * 122, 560], [HX + d * 70, 580], [HX + d * 58, 470]], s.cardi, true, 7); c.save(); c.globalAlpha = 0.3; for (let i = 0; i < 3; i++) line(c, [[HX + d * (78 + i * 13), top + 40], [HX + d * (82 + i * 13), 556]], 4, '#a07a4a'); c.restore(); }
}
function sparkle2d(c, seed, x0, y0, x1, y1) { c.save(); c.globalAlpha = 0.8; for (let i = 0; i < 44; i++) { const x = x0 + hash(seed + i) * (x1 - x0), y = y0 + hash(seed + i * 2.7) * (y1 - y0); if (Math.abs(x - HX) > 60 + (y - y0) * 0.14) continue; circle(c, x, y, 2 + 3 * hash(i), i % 2 ? '#fff' : '#e8cf8a', 0); } c.restore(); }
function overlays(c, s, seed) {
  const top = SH_Y - 12;
  if (s.outfit === 'casual' && s.floral) { c.beginPath(); c.rect(HX - 96, top + 8, 192, 280); flowers2d(c, s.floral, seed, HX - 96, top + 10, HX + 96, top + 280, 18); line(c, [[HX, top + 20], [HX, 632]], 5); }
  if (s.blazer) for (const d of [-1, 1]) { poly(c, [[HX + d * 30, top - 2], [HX + d * 70, top - 2], [HX + d * 108, top + 22], [HX + d * 118, 676], [HX + d * 30, 676], [HX + d * 44, 520]], s.blazer, true, 7); poly(c, [[HX + d * 30, top], [HX + d * 62, top + 4], [HX + d * 66, top + 92], [HX + d * 42, top + 170]], 'rgba(255,255,255,0.13)', true, 5); }
  if (s.robe) { poly(c, [[HX - 34, top], [HX + 34, top], [HX, top + 150]], '#fff6f0', true, 6); line(c, [[HX - 106, 560], [HX + 106, 560]], 16, '#d8708a'); }
  if (s.apron) { poly(c, [[HX - 52, top + 50], [HX + 52, top + 50], [HX + 86, 520], [HX + 90, 760], [HX - 90, 760], [HX - 86, 520]], s.apronC || '#f7f2e6', true, 7); if (s.bow) { poly(c, [[HX, top + 22], [HX - 36, top + 4], [HX - 36, top + 42]], s.tie, true, 5); poly(c, [[HX, top + 22], [HX + 36, top + 4], [HX + 36, top + 42]], s.tie, true, 5); } }
  if (s.stole) for (const d of [-1, 1]) poly(c, [[HX + d * 22, top], [HX + d * 52, top], [HX + d * 50, 690], [HX + d * 22, 690]], s.stole, true, 5);
  if (s.sash) { c.save(); c.translate(HX, top + 100); c.rotate(0.62); poly(c, [[-138, -25], [138, -25], [138, 25], [-138, 25]], '#ff7fb0', true, 6); c.fillStyle = '#fff'; c.font = '900 38px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s.sash, 0, 2); c.restore(); }
  if (s.fur) for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; circle(c, HX + Math.cos(a) * 112, top + 8 + Math.sin(a) * 66, 30 + 6 * hash(i), s.fur, 5); }
  if (s.fur) for (let i = 0; i <= 11; i++) { const a = Math.PI * i / 11; circle(c, HX + Math.cos(a) * 108, top + 4 + Math.sin(a) * 58, 25, s.fur, 0); }
  if (s.lei) for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; circle(c, HX + Math.cos(a) * 66, top + 4 + Math.sin(a) * 104, 17, ['#ff7fb0', '#ffd21f', '#ff9a4a', '#fff'][i % 4], 4); }
  if (s.pearls && s.outfit !== 'casual') for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.12 + 0.76 * i / 8); circle(c, HX + Math.cos(a) * 52, top + 6 + Math.sin(a) * 36, 7, '#fbf6ea', 3); }
}

// ---------- hair, back layer (behind the head) and front layer ----------
function hairBack(c, s) {
  const col = s.hairCol;
  if (s.hair === 'long') blob(c, [[HX - 150, 150], [HX, 20], [HX + 150, 150], [HX + 160, 380], [HX + 110, 420], [HX - 110, 420], [HX - 160, 380]], col);
  if (s.hair === 'bob') blob(c, [[HX - 155, 160], [HX, 22], [HX + 155, 160], [HX + 158, 300], [HX + 120, 320], [HX - 120, 320], [HX - 158, 300]], col);
  if (s.hair === 'wavy') blob(c, [[HX - 158, 150], [HX, 14], [HX + 158, 150], [HX + 186, 250], [HX + 166, 330], [HX + 190, 410], [HX + 168, 500], [HX + 112, 520], [HX + 92, 440], [HX - 92, 440], [HX - 112, 520], [HX - 168, 500], [HX - 190, 410], [HX - 166, 330], [HX - 186, 250]], col);
  if (s.hair === 'fringe') blob(c, [[HX - 150, 130], [HX, 14], [HX + 150, 130], [HX + 170, 262], [HX + 150, 310], [HX + 96, 300], [HX - 96, 300], [HX - 150, 310], [HX - 170, 262]], col);
  if (s.hair === 'pony') blob(c, [[HX + 110, 200], [HX + 190, 260], [HX + 175, 360], [HX + 140, 300]], col);
}
function hairFront(c, s) {
  const col = s.hairCol, R = HR;
  switch (s.hair) {
    case 'messy': {   // swept, spiky tufts
      const pts = [[HX - R - 6, HY + 10], [HX - R + 4, HY - 60]];
      for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.05 + 0.9 * i / 8), r = R + (i % 2 ? 46 : 14); pts.push([HX + Math.cos(a) * r + (i % 2 ? 14 : 0), HY + Math.sin(a) * r]); }
      pts.push([HX + R + 8, HY - 20], [HX + R - 12, HY - 6], [HX + 40, HY - 92], [HX + 20, HY - 60], [HX - 30, HY - 96], [HX - 70, HY - 50], [HX - 112, HY - 30]);
      poly(c, pts, col); break;
    }
    case 'curly': for (let i = 0; i <= 10; i++) { const a = Math.PI * (1.02 + 0.96 * i / 10); circle(c, HX + Math.cos(a) * (R - 6), HY + Math.sin(a) * (R - 6) - 6, 40, col, 6); }
      blob(c, [[HX - R + 10, HY - 40], [HX, HY - R + 6], [HX + R - 10, HY - 40], [HX, HY - 70]], col, false); break;
    case 'quiff': poly(c, [[HX - R + 8, HY - 20], [HX - R + 20, HY - 90], [HX - 60, HY - R - 10], [HX + 40, HY - R - 70], [HX + 130, HY - R - 30], [HX + R - 6, HY - 50], [HX + R - 4, HY - 10], [HX + 60, HY - 70], [HX - 40, HY - 60]], col); break;
    case 'side': case 'short': poly(c, [[HX - R + 2, HY - 6], [HX - R + 14, HY - 82], [HX - 50, HY - R - 4], [HX + 60, HY - R - 6], [HX + R - 10, HY - 80], [HX + R - 2, HY - 10], [HX + 98, HY - 62], [HX - 30, HY - 76], [HX - 46, HY - 60], [HX - 108, HY - 46]], col); break;
    case 'pony': poly(c, [[HX - R + 2, HY - 10], [HX - R + 16, HY - 86], [HX - 40, HY - R - 4], [HX + 70, HY - R], [HX + R - 6, HY - 70], [HX + R, HY - 6], [HX + 70, HY - 76], [HX - 100, HY - 60]], col); break;
    case 'bun': case 'bunmess': circle(c, HX, HY - R - 30, 52, col); if (s.hair === 'bunmess') for (let i = 0; i < 9; i++) { const a = i * 0.7 + 3.0; line(c, [[HX + Math.cos(a) * 44, HY - R - 30 + Math.sin(a) * 44], [HX + Math.cos(a + 0.3) * (74 + 16 * hash(i)), HY - R - 26 + Math.sin(a + 0.3) * 62]], 7, i % 2 ? INK : col); } poly(c, [[HX - R, HY - 4], [HX - R + 14, HY - 84], [HX - 40, HY - R - 2], [HX + 50, HY - R - 2], [HX + R - 12, HY - 84], [HX + R, HY - 4], [HX + 80, HY - 80], [HX - 10, HY - 92], [HX - 90, HY - 60]], col);
      if (s.band) line(c, [[HX - R + 8, HY - 62], [HX - 60, HY - 96], [HX + 60, HY - 96], [HX + R - 8, HY - 62]], 26, s.band); if (s.tiara) poly(c, [[HX - 70, HY - R + 4], [HX - 40, HY - R - 30], [HX - 10, HY - R + 2], [HX + 20, HY - R - 34], [HX + 50, HY - R + 2], [HX + 76, HY - R - 26], [HX + 80, HY - R + 14]], '#f0d27a', true, 5); break;   // tiara
    case 'long': case 'bob': poly(c, [[HX - R + 2, HY + 20], [HX - R + 12, HY - 80], [HX - 40, HY - R - 6], [HX + 60, HY - R - 4], [HX + R - 8, HY - 80], [HX + R - 2, HY + 20], [HX + 92, HY - 40], [HX + 10, HY - 90], [HX - 80, HY - 50]], col); break;
    case 'wavy': poly(c, [[HX - R - 2, HY + 44], [HX - R + 6, HY - 74], [HX - 60, HY - R - 6], [HX + 50, HY - R - 8], [HX + R - 6, HY - 78], [HX + R + 2, HY + 44], [HX + 112, HY - 10], [HX + 78, HY - 66], [HX - 34, HY - 104], [HX - 80, HY - 58], [HX - 116, HY - 8]], col); line(c, [[HX - 34, HY - 104], [HX - 26, HY - R - 2]], 5, 'rgba(0,0,0,0.35)'); break;
    case 'fringe': poly(c, [[HX - R - 2, HY + 50], [HX - R + 2, HY - 74], [HX - 60, HY - R - 6], [HX + 60, HY - R - 6], [HX + R - 2, HY - 74], [HX + R + 2, HY + 50], [HX + 112, HY + 16], [HX + 106, HY - 46], [HX + 40, HY - 52], [HX - 40, HY - 52], [HX - 106, HY - 46], [HX - 112, HY + 16]], col); c.save(); c.globalAlpha = 0.35; for (let i = -2; i <= 2; i++) line(c, [[HX + i * 34, HY - 58], [HX + i * 28, HY - 104]], 5, '#7a6aa8'); c.restore(); break;
    case 'granbun': circle(c, HX, HY - R - 26, 54, col); for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.04 + 0.92 * i / 8); circle(c, HX + Math.cos(a) * (R - 4), HY + Math.sin(a) * (R - 4) - 4, 36, col, 6); }
      blob(c, [[HX - R + 12, HY - 44], [HX, HY - R + 8], [HX + R - 12, HY - 44], [HX, HY - 74]], col, false); break;
    case 'oldman': for (const d of [-1, 1]) for (let i = 0; i < 4; i++) circle(c, HX + d * (R - 2 + 8 * (i % 2)), HY - 44 + i * 26, 25, col, 6); for (const d of [-1, 1]) for (let i = 0; i < 4; i++) circle(c, HX + d * (R - 2 + 6 * (i % 2)), HY - 44 + i * 26, 20, col, 0); line(c, [[HX - 20, HY - R + 4], [HX - 6, HY - R - 26], [HX + 22, HY - R - 32]], 6); break;
    case 'bald': c.save(); c.globalAlpha = 0.5; circle(c, HX - 40, HY - 92, 20, '#fff', 0); c.restore(); break;
    case 'cap': poly(c, [[HX - R + 4, HY - 34], [HX - 100, HY - R + 8], [HX, HY - R - 26], [HX + 100, HY - R + 8], [HX + R - 4, HY - 34]], '#c0392b'); poly(c, [[HX - R + 4, HY - 34], [HX + R - 4, HY - 34], [HX + R + 70, HY - 18], [HX + R - 4, HY - 14], [HX - R + 4, HY - 14]], '#a02e24'); break;
  }
  if (s.hoops) for (const d of [-1, 1]) { c.beginPath(); c.arc(HX + d * (R + 2), HY + 84, 22, 0, 7); c.lineWidth = 12; c.strokeStyle = INK; c.stroke(); c.lineWidth = 6; c.strokeStyle = s.hoops; c.stroke(); }
  if (s.chefhat) { blob(c, [[HX - 90, HY - 100], [HX - 130, HY - R - 40], [HX - 60, HY - R - 66], [HX, HY - R - 58], [HX + 60, HY - R - 66], [HX + 130, HY - R - 40], [HX + 90, HY - 100]], '#fffaf2'); poly(c, [[HX - 96, HY - 104], [HX + 96, HY - 104], [HX + 92, HY - 62], [HX - 92, HY - 62]], '#fffaf2'); }
  if (s.curlers) for (let i = 0; i < 5; i++) { const a = Math.PI * (1.14 + 0.18 * i); c.save(); c.translate(HX + Math.cos(a) * (R + 6), HY + Math.sin(a) * (R + 6)); c.rotate(a + Math.PI / 2); poly(c, [[-32, -20], [32, -20], [32, 20], [-32, 20]], '#ff9fc0', true, 6); line(c, [[-12, -18], [-12, 18]], 4); line(c, [[10, -18], [10, 18]], 4); c.restore(); }
  if (s.headphones) { c.beginPath(); c.arc(HX, HY, R + 14, Math.PI * 1.05, Math.PI * 1.95); c.lineWidth = 16; c.strokeStyle = INK; c.stroke(); circle(c, HX - R - 6, HY + 14, 34, '#2b2b33'); circle(c, HX + R + 6, HY + 14, 34, '#2b2b33'); }
}

// ---------- faces ----------
const heart2d = (c, x, y, r, fill, lw = 6) => { c.beginPath(); c.moveTo(x, y + r); c.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.8, y - r * 1.25, x, y - r * 0.35); c.bezierCurveTo(x + r * 0.8, y - r * 1.25, x + r * 1.7, y - r * 0.1, x, y + r); c.closePath(); c.fillStyle = fill; c.fill(); if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); } };
function drawFace(c, s, p) {
  const gx = (p.gaze || 0) * 14, gy = (p.gazeY || 0) * 10, ey = HY + 4, ex = 46, expr = p.expr || 'neutral', t = p.t || 0;
  const blink = (Math.floor((t + (p.blinkSeed || 0)) * 10) % 37) === 0;
  const brow = (x, y, a, side) => line(c, [[x - 20 * side, y + a], [x + 20 * side, y - a]], 7);
  if (s.glasses) { circle(c, HX - ex, ey, 34, 'rgba(210,230,255,0.25)', 6); circle(c, HX + ex, ey, 34, 'rgba(210,230,255,0.25)', 6); line(c, [[HX - 12, ey - 4], [HX + 12, ey - 4]], 6); }
  for (const side of [-1, 1]) {
    const x = HX + side * ex;
    if (blink && !['laugh', 'lol', 'chew', 'love', 'scream'].includes(expr)) { line(c, [[x - 16, ey], [x + 16, ey]], 7); continue; }
    switch (expr) {
      case 'fake': { const q = p.scan ? 6 : 0; circle(c, x + gx, ey + 2, 19, '#fff', 6); circle(c, x + gx * 1.5, ey + 5 + gy, 9, INK, 0); c.save(); c.beginPath(); c.arc(x + gx, ey + 2, 22, Math.PI, 0); c.closePath(); c.fillStyle = '#e8b8d0'; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); c.restore(); brow(x, ey - 40 - q, -5, side); break; }
      case 'twitch': { const j = Math.sin(t * 38) * 3 * (side > 0 ? 1 : 0.2); if (side > 0) { line(c, [[x - 20, ey - 8 + j], [x + 18, ey - 2 - j]], 7); line(c, [[x - 18, ey + 8 - j], [x + 18, ey + 4]], 5); brow(x, ey - 24 + j, 8, side); } else { circle(c, x, ey, 21, '#fff', 6); circle(c, x + gx, ey + gy, 7, INK, 0); brow(x, ey - 46, -4, side); } break; }
      case 'sly': circle(c, x + gx, ey + 4, 18, '#fff', 6); circle(c, x + gx * 1.4, ey + 7 + gy, 8, INK, 0); c.fillStyle = '#efe9de'; poly(c, [[x - 25, ey - 24], [x + 25, ey - 24], [x + 25, ey + (side > 0 ? -8 : 2)], [x - 25, ey + (side > 0 ? 2 : -8)]], '#efe9de', false); line(c, [[x - 24, ey + (side > 0 ? 2 : -8)], [x + 24, ey + (side > 0 ? -8 : 2)]], 8); brow(x, ey - 28, 10, side); break;
      case 'tired': case 'yawn': c.save(); c.globalAlpha = 0.5; blob(c, [[x - 20, ey + 16], [x + 20, ey + 16], [x + 15, ey + 36], [x - 15, ey + 36]], '#a48ab8', false); c.restore(); if (expr === 'yawn') { line(c, [[x - 18, ey + 2], [x, ey + 8], [x + 18, ey + 2]], 7); brow(x, ey - 40, -7, side); } else { circle(c, x + gx, ey + 4, 17, '#fff', 6); circle(c, x + gx, ey + 10, 7, INK, 0); c.fillStyle = '#e4dbe0'; c.fillRect(x - 25, ey - 24, 50, 29); line(c, [[x - 22, ey + 5], [x + 22, ey + 5]], 7); brow(x, ey - 26, -6, side); } break;
      case 'smug': circle(c, x + gx, ey + 4 + gy, 15, '#fff', 6); circle(c, x + gx + 3, ey + 8 + gy, 8, INK, 0);
        c.fillStyle = '#f6f2ea'; c.fillRect(x - 24, ey - 30, 48, 30); line(c, [[x - 22, ey], [x + 22, ey]], 7); break;     // heavy lids
      case 'shock': circle(c, x, ey - 4, 26, '#fff', 6); circle(c, x + gx * 0.6, ey - 4 + gy, 6, INK, 0); brow(x, ey - 46, -4, side); break;
      case 'grin': c.beginPath(); c.ellipse(x + gx, ey + gy, 11, 15, 0, 0, Math.PI * 2); c.fillStyle = INK; c.fill(); brow(x, ey - 40 - (side > 0 ? 10 : 0), side * -3, side); break;
      case 'bored': circle(c, x + gx, ey + 2 + gy, 16, '#fff', 6); circle(c, x + gx, ey + 8 + gy, 7, INK, 0); c.fillStyle = '#efe9de'; c.fillRect(x - 25, ey - 26, 50, 28); line(c, [[x - 22, ey + 2], [x + 22, ey + 2]], 7); brow(x, ey - 30, 0, side); break;
      case 'sad': c.beginPath(); c.ellipse(x + gx, ey + 2 + gy, 10, 13, 0, 0, Math.PI * 2); c.fillStyle = INK; c.fill(); brow(x, ey - 36, -9, side); break;
      case 'scream': line(c, [[x - 16 * side, ey - 14], [x + 14 * side, ey], [x - 16 * side, ey + 14]].map(([a, b]) => [2 * x - a, b]), 8); brow(x, ey - 38, -8, side); break;
      case 'full0': circle(c, x + gx * 0.4, ey - 2, 19, '#fff', 6); circle(c, x + gx * 1.0, ey - 2, 7, INK, 0); break;
      case 'full': circle(c, x, ey - 6, 22, '#fff', 6); circle(c, x + gx * 0.6, ey - 6 + gy, 7, INK, 0); brow(x, ey - 44, -2, side); break;
      case 'love': heart2d(c, x + gx * 0.4, ey, 27 + 3 * Math.sin(t * 9), '#e8304a'); break;
      case 'lol': c.beginPath(); c.arc(x, ey + 8, 19, Math.PI * 1.08, Math.PI * 1.92); c.lineWidth = 8; c.strokeStyle = INK; c.stroke(); { const q = (t * 1.6 + (side > 0 ? 0.5 : 0)) % 1; c.save(); c.globalAlpha = 1 - q * q; blob(c, [[x + side * (30 + q * 30), ey - 2 + q * 34], [x + side * (44 + q * 34), ey + 22 + q * 44], [x + side * (26 + q * 30), ey + 26 + q * 40]], '#9fd3ff', true, 4); c.restore(); } break;
      case 'chew': c.beginPath(); c.arc(x, ey + 8, 17, Math.PI * 1.1, Math.PI * 1.9); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); brow(x, ey - 34 - 3 * Math.sin(t * 13), -4, side); break;
      case 'laugh': c.beginPath(); c.arc(x, ey + 8, 16, Math.PI * 1.1, Math.PI * 1.9); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); break;
      case 'awkward': circle(c, x + gx, ey + gy, 17, '#fff', 6); circle(c, x + gx * 1.4, ey + gy, 8, INK, 0); brow(x, ey - 36, side * 6, side); break;
      case 'confused': circle(c, x + gx, ey + gy, side < 0 ? 18 : 13, '#fff', 6); circle(c, x + gx, ey + gy, 7, INK, 0); brow(x, ey - (side < 0 ? 44 : 30), side < 0 ? -6 : 6, side); break;
      case 'angry': circle(c, x + gx, ey + gy, 16, '#fff', 6); circle(c, x + gx, ey + 4 + gy, 8, INK, 0); brow(x, ey - 30, 10, side); break;
      case 'yuck': line(c, [[x - 16 * side, ey - 14], [x + 14 * side, ey], [x - 16 * side, ey + 14]], 7); brow(x, ey - 36, side * 6, side); break;
      case 'squint': c.fillStyle = INK; c.fillRect(x - 18 + gx, ey - 3 + gy, 36, 8); brow(x, ey - 26, -side * 8, side); break;
      default: c.beginPath(); c.ellipse(x + gx, ey + gy, 10, 14, 0, 0, Math.PI * 2); c.fillStyle = INK; c.fill();
    }
  }
  if (s.lash && !['scream', 'yuck'].includes(expr)) for (const d of [-1, 1]) { const x = HX + d * (ex + 18) + (expr === 'shock' ? d * 6 : 0), y = ey - 8; line(c, [[x, y], [x + d * 15, y - 9]], 5); line(c, [[x + d * 2, y + 8], [x + d * 17, y + 5]], 5); }
  const my = HY + 70, open = p.talk ? 0.5 + 0.5 * Math.abs(Math.sin(t * 17 + (p.blinkSeed || 0))) : 0;
  c.lineCap = 'round';
  switch (expr) {
    case 'fake': case 'twitch': { const j = expr === 'twitch' ? Math.sin(t * 38) * 5 : 0, o = 20 * open; c.beginPath(); c.moveTo(HX - 50, my - 14 + j); c.quadraticCurveTo(HX, my + 44 + o, HX + 50, my - 14 - j); c.quadraticCurveTo(HX, my + 2, HX - 50, my - 14 + j); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 11; c.strokeStyle = s.lipCol || INK; c.stroke(); c.lineWidth = 3; c.strokeStyle = INK; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(HX + i * 14, my + 2); c.lineTo(HX + i * 13, my + 14 - Math.abs(i) * 3 + o * 0.4); c.stroke(); } break; }
    case 'sly': c.beginPath(); c.moveTo(HX - 40, my - 2); c.quadraticCurveTo(HX + 8, my + 26, HX + 50, my - 24); c.lineWidth = 8; c.strokeStyle = INK; c.stroke(); line(c, [[HX + 44, my - 30], [HX + 58, my - 18]], 6); break;
    case 'tired': line(c, [[HX - 24, my + 8], [HX, my + 2], [HX + 24, my + 8]], 7); break;
    case 'yawn': c.beginPath(); c.ellipse(HX, my + 10, 28, 36 + 4 * Math.sin(t * 5), 0, 0, 7); c.fillStyle = '#3a1414'; c.fill(); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); break;
    case 'love': c.beginPath(); c.moveTo(HX - 44, my - 8); c.quadraticCurveTo(HX, my + 50, HX + 44, my - 8); c.closePath(); c.fillStyle = '#3a1414'; c.fill(); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); break;
    case 'lol': { const o = 62 + 14 * Math.sin(t * 21); c.beginPath(); c.moveTo(HX - 60, my - 18); c.quadraticCurveTo(HX, my - 6, HX + 60, my - 18); c.quadraticCurveTo(HX + 40, my + o, HX, my + o); c.quadraticCurveTo(HX - 40, my + o, HX - 60, my - 18); c.closePath(); c.fillStyle = '#3a1414'; c.fill(); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); c.save(); c.clip(); circle(c, HX, my + 54, 30, '#e86a6a', 0); c.fillStyle = '#fff'; c.fillRect(HX - 44, my - 20, 88, 15); c.restore(); break; }
    case 'chew': { const j = Math.sin(t * 13) * 6; blob(c, [[HX + 34, my - 26], [HX + 104, my - 30 + j], [HX + 96, my + 26 + j], [HX + 40, my + 22]], '#f8e4d8', true, 6); c.beginPath(); c.moveTo(HX - 34, my - 2 + j * 0.4); c.quadraticCurveTo(HX, my + 22 - j, HX + 36, my - 6 + j * 0.4); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); break; }
    case 'smug': c.beginPath(); c.moveTo(HX - 34, my); c.quadraticCurveTo(HX + 4, my + 16, HX + 40, my - 14); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); break;
    case 'shock': blob(c, [[HX - 18, my - 14], [HX + 18, my - 14], [HX + 20, my + 22], [HX - 20, my + 22]], '#3a1414', true, 6); break;
    case 'grin': c.beginPath(); c.moveTo(HX - 52, my - 14); c.quadraticCurveTo(HX, my + 50 + 14 * open, HX + 52, my - 18); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); if (open > 0.05) { c.save(); c.clip(); c.fillStyle = '#3a1414'; c.beginPath(); c.ellipse(HX, my + 16, 34, 18 * open, 0, 0, 7); c.fill(); c.restore(); } else { line(c, [[HX - 34, my + 4], [HX + 34, my + 2]], 4); } break;
    case 'full0': line(c, [[HX - 16, my + 4], [HX + 16, my + 4]], 7); break;
    case 'bored': line(c, [[HX - 24, my + 6], [HX + 24, my + 4]], 7); break;
    case 'sad': if (open > 0.05) blob(c, [[HX - 18, my], [HX + 18, my], [HX + 14, my + 8 + 16 * open], [HX - 14, my + 8 + 16 * open]], '#3a1414', true, 6); else { c.beginPath(); c.arc(HX, my + 26, 28, Math.PI * 1.2, Math.PI * 1.8); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); } break;
    case 'scream': { const o = 1 + 0.12 * Math.sin(t * 31 + (p.blinkSeed || 0) * 9); blob(c, [[HX - 42, my - 26], [HX + 42, my - 26], [HX + 46 * o, my + 40], [HX, my + 58 * o], [HX - 46 * o, my + 40]], '#3a1414', true, 7); c.save(); c.clip(); circle(c, HX, my + 48, 28, '#e86a6a', 0); c.restore(); break; }
    case 'full': { const j = Math.sin(t * 40) * 3; blob(c, [[HX - 146, my - 40], [HX - 62, my - 40], [HX - 34, my + 8], [HX - 70, my + 44], [HX - 158, my + 26]], '#f8e4d8', true, 7); blob(c, [[HX + 146, my - 40 + j], [HX + 62, my - 40], [HX + 34, my + 8], [HX + 70, my + 44 + j], [HX + 158, my + 26]], '#f8e4d8', true, 7); line(c, [[HX - 14, my], [HX, my - 5], [HX + 14, my]], 7); break; }
    case 'laugh': c.beginPath(); c.moveTo(HX - 46, my - 10); c.quadraticCurveTo(HX, my + 70, HX + 46, my - 10); c.closePath(); c.fillStyle = '#3a1414'; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke();
      c.save(); c.clip(); circle(c, HX, my + 40, 22, '#e86a6a', 0); c.restore(); break;
    case 'awkward': line(c, [[HX - 32, my], [HX - 16, my - 8], [HX, my], [HX + 16, my - 8], [HX + 32, my]], 6); break;
    case 'confused': line(c, [[HX - 26, my + 4], [HX - 6, my - 6], [HX + 14, my + 6], [HX + 30, my - 2]], 6); break;
    case 'angry': c.beginPath(); c.arc(HX, my + 18, 26, Math.PI * 1.15, Math.PI * 1.85); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); break;
    case 'yuck': line(c, [[HX - 34, my + 6], [HX - 12, my - 4], [HX + 12, my + 6], [HX + 34, my - 4]], 7); blob(c, [[HX - 4, my + 2], [HX + 22, my + 2], [HX + 20, my + 30], [HX + 2, my + 28]], '#e86a6a', true, 5); break;
    case 'squint': if (open > 0.05) blob(c, [[HX - 18, my - 4], [HX + 18, my - 4], [HX + 12, my + 6 + 18 * open], [HX - 12, my + 6 + 18 * open]], '#3a1414', true, 6); else line(c, [[HX - 26, my + 2], [HX + 26, my + 2]], 7); break;
    default:
      if (open > 0.05) blob(c, [[HX - 22, my - 6], [HX + 22, my - 6], [HX + 16, my + 8 + 22 * open], [HX - 16, my + 8 + 22 * open]], '#3a1414', true, 6);
      else { c.beginPath(); c.moveTo(HX - 30, my - 4); c.quadraticCurveTo(HX, my + 18, HX + 30, my - 4); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); }
  }
  if (s.lips && !['shock', 'chew'].includes(expr)) { c.save(); c.globalAlpha = 0.5; circle(c, HX - 78, HY + 44, 16, '#f0a0a8', 0); circle(c, HX + 78, HY + 44, 16, '#f0a0a8', 0); c.restore(); }
  if (s.stache) blob(c, [[HX - 44, my - 14], [HX, my - 28], [HX + 44, my - 14], [HX + 30, my - 4], [HX, my - 12], [HX - 30, my - 4]], s.hairCol, true, 5);
  if (s.beard) { c.save(); c.beginPath(); c.arc(HX, HY, HR, 0.05 * Math.PI, 0.95 * Math.PI); c.lineTo(HX - 80, HY + 40); c.quadraticCurveTo(HX, HY + 100, HX + 80, HY + 40); c.closePath(); c.fillStyle = s.beard; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); c.restore(); }
  if (s.stubble) { c.save(); c.globalAlpha = 0.5; for (let i = 0; i < 46; i++) { const a = Math.PI * (0.14 + 0.72 * hash(i + 5)), r = HR * (0.76 + 0.18 * hash(i * 3 + 1)); circle(c, HX + Math.cos(a) * r, HY + Math.sin(a) * r, 2.6, '#5a4636', 0); } c.restore(); }
  if (p.capOn > 0) { const k = p.capOn; c.save(); c.translate(HX, HY - 60 - 26 * Math.max(0, 1 - k)); c.scale(k, k); c.translate(-HX, -(HY - 60)); c.beginPath(); c.moveTo(HX - HR - 6, HY - 44); c.bezierCurveTo(HX - HR, HY - HR - 70, HX + HR, HY - HR - 70, HX + HR + 6, HY - 44); c.quadraticCurveTo(HX, HY - 88, HX - HR - 6, HY - 44); c.closePath(); c.fillStyle = '#d8342c'; c.fill(); c.lineWidth = 8; c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.ellipse(HX, HY - 82, 40, 26, 0, Math.PI, 0); c.fillStyle = '#f4f0e8'; c.fill(); c.lineWidth = 6; c.stroke(); line(c, [[HX - 44, HY - 74], [HX + 44, HY - 74]], 12, '#f2efe6'); circle(c, HX, HY - HR - 26, 9, '#f2efe6', 5); c.restore(); }
  if (p.shades > 0) { const k = p.shades; c.save(); c.translate(p.shadesX || 0, -90 * Math.max(0, 1 - k) + (p.shadesY || 0)); c.translate(HX, ey); c.rotate(p.shadesR || 0); c.scale(k, k); c.translate(-HX, -ey);
    for (const sd of [-1, 1]) { poly(c, [[HX + sd * 8, ey - 26], [HX + sd * 92, ey - 30], [HX + sd * 86, ey + 14], [HX + sd * 58, ey + 32], [HX + sd * 22, ey + 24]], '#17171d', true, 6); line(c, [[HX + sd * 40, ey - 14], [HX + sd * 26, ey + 8]], 7, 'rgba(255,255,255,0.75)'); line(c, [[HX + sd * 92, ey - 24], [HX + sd * (HR - 4), ey - 18]], 9); }
    line(c, [[HX - 12, ey - 20], [HX + 12, ey - 20]], 10); c.restore(); }
  if (expr === 'awkward' || p.sweat) { c.beginPath(); c.moveTo(HX + 120, HY - 60); c.quadraticCurveTo(HX + 104, HY - 26, HX + 120, HY - 18); c.quadraticCurveTo(HX + 136, HY - 26, HX + 120, HY - 60); c.fillStyle = '#9fd3ff'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); }
}

// ---------- props held in the hand ----------
function drawProp(c, prop, hand) {
  const [x, y] = hand;
  if (prop === 'card') { c.save(); c.translate(HX, y - 20); c.rotate(-0.06); poly(c, [[-112, -80], [112, -80], [112, 70], [-112, 70]], '#f6eedb', true, 6); c.strokeStyle = '#c9a04a'; c.lineWidth = 4; c.strokeRect(-98, -66, 196, 122);
    c.fillStyle = '#8a6a2a'; c.font = 'italic 700 26px Georgia, serif'; c.textAlign = 'center'; c.fillText('You\u2019re', 0, -34); c.fillText('invited', 0, -4); c.restore(); }
  if (prop === 'gift') { c.save(); c.translate(x, y - 34); poly(c, [[-46, -36], [46, -36], [46, 44], [-46, 44]], '#ff7fb0', true, 7); poly(c, [[-10, -36], [10, -36], [10, 44], [-10, 44]], '#ffd21f', true, 4); for (const d of [-1, 1]) blob(c, [[0, -38], [d * 34, -72], [d * 46, -44]], '#ffd21f', true, 6); c.restore(); }
  if (prop === 'cane') { line(c, [[x, y], [x, 975]], 15); line(c, [[x, y], [x, 975]], 8, '#9a6a3e'); }
  if (prop === 'bouquet') { poly(c, [[x - 16, y - 10], [x + 16, y - 10], [x, y + 60]], '#5a9a4a', true, 5); for (let i = 0; i < 7; i++) circle(c, x + Math.cos(i * 0.9) * (i ? 30 : 0), y - 34 + Math.sin(i * 0.9) * (i ? 24 : 0), 19, ['#ff9fc0', '#fff', '#ffd98a'][i % 3], 5); }
  if (prop === 'spatula') { line(c, [[x, y + 10], [x + 8, y - 80]], 10); poly(c, [[x - 20, y - 140], [x + 36, y - 140], [x + 32, y - 78], [x - 14, y - 78]], '#c8ccd4', true, 6); }
  if (prop === 'watch') { circle(c, x - 26, y + 6, 24, '#f7f2e6', 7); line(c, [[x - 26, y + 6], [x - 26, y - 8]], 4); line(c, [[x - 26, y + 6], [x - 14, y + 8]], 4); }
  if (prop === 'mug') { poly(c, [[x - 30, y - 62], [x + 26, y - 62], [x + 22, y + 6], [x - 26, y + 6]], '#f2efe6', true, 6); c.beginPath(); c.arc(x + 32, y - 28, 16, -1.4, 1.4); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); line(c, [[x - 28, y - 34], [x + 24, y - 34]], 9, '#c4622d'); }
  if (prop === 'juice') { poly(c, [[x - 20, y - 96], [x + 20, y - 96], [x + 12, y - 26], [x - 12, y - 26]], 'rgba(255,255,255,0.85)', true, 5); poly(c, [[x - 17, y - 76], [x + 17, y - 76], [x + 11, y - 29], [x - 11, y - 29]], '#ffa51f', false); line(c, [[x, y - 26], [x, y + 6]], 6); }
  if (prop === 'wine') { line(c, [[x, y - 34], [x, y + 16]], 8); blob(c, [[x - 27, y - 104], [x + 27, y - 104], [x + 30, y - 66], [x, y - 28], [x - 30, y - 66]], 'rgba(255,255,255,0.75)', true, 6); blob(c, [[x - 22, y - 76], [x + 22, y - 76], [x + 24, y - 62], [x, y - 34], [x - 24, y - 62]], '#a01830', false); line(c, [[x - 22, y + 18], [x + 22, y + 18]], 8); }
  if (prop === 'fork') { line(c, [[x, y + 26], [x, y - 62]], 9); line(c, [[x, y + 24], [x, y - 60]], 4, '#d8dce4'); blob(c, [[x - 26, y - 98], [x + 22, y - 104], [x + 30, y - 72], [x - 20, y - 64]], '#7a3420', true, 6); line(c, [[x - 12, y - 90], [x + 2, y - 74]], 4, '#3a140c'); }
  if (prop === 'pad') { poly(c, [[x - 34, y - 60], [x + 30, y - 66], [x + 36, y + 22], [x - 28, y + 28]], '#fffaf0', true, 6); for (let i = 0; i < 4; i++) line(c, [[x - 22, y - 42 + i * 16], [x + 20, y - 46 + i * 16]], 4, '#b8a890'); }
  if (prop === 'tray') { blob(c, [[x - 96, y - 26], [x + 96, y - 26], [x + 84, y - 8], [x - 84, y - 8]], '#c8ccd4', true, 7); blob(c, [[x - 60, y - 30], [x - 44, y - 92], [x + 44, y - 92], [x + 60, y - 30]], '#e8ebf0', true, 7); circle(c, x, y - 98, 10, '#e8ebf0', 6); }
  if (prop === 'umbrella') { line(c, [[x, y + 30], [x, y - 210]], 11); c.beginPath(); c.moveTo(x - 200, y - 200); c.quadraticCurveTo(x, y - 420, x + 200, y - 200); c.quadraticCurveTo(x, y - 236, x - 200, y - 200); c.closePath(); c.fillStyle = '#f0b83a'; c.fill(); c.lineWidth = 8; c.strokeStyle = INK; c.stroke(); }
  if (prop === 'pillow') { blob(c, [[x - 130, y - 70], [x, y - 58], [x + 130, y - 70], [x + 122, y + 10], [x + 132, y + 84], [x, y + 74], [x - 132, y + 84], [x - 122, y + 10]], '#fff4e0', true, 8); for (let i = -2; i <= 2; i++) line(c, [[x + i * 44, y - 52], [x + i * 44, y + 66]], 7, '#3f9a9a'); }
  if (prop === 'gown') void 0;
  if (prop === 'phone') { c.save(); c.translate(x, y - 36); c.rotate(-0.08); poly(c, [[-36, -62], [36, -62], [36, 62], [-36, 62]], '#23242c', true, 7); circle(c, -18, -42, 8, '#5b6172', 4); circle(c, 2, -42, 8, '#5b6172', 4); c.restore(); }
  if (prop === 'mic') { line(c, [[x, y], [x - 6, y - 70]], 14); circle(c, x - 8, y - 84, 20, '#3a3a40', 6); }
  if (prop === 'glass') { poly(c, [[x - 18, y - 70], [x + 18, y - 70], [x + 10, y - 10], [x - 10, y - 10]], 'rgba(240,220,150,0.85)', true, 5); line(c, [[x, y - 10], [x, y + 20]], 5); }
}

export const BEAR_COL = { green: '#46c23a', orange: '#ff8a1c', red: '#e8263a', yellow: '#ffd21f', white: '#f4efe4' };
function bear2d(c, x, y, col, k = 1) {
  c.save(); c.translate(x, y); c.scale(k, k);
  for (const [bx, by, r] of [[-16, -40, 9], [16, -40, 9], [0, -26, 20], [0, 8, 24], [-22, -4, 8], [22, -4, 8], [-14, 30, 10], [14, 30, 10]]) circle(c, bx, by, r, col, 4);
  c.globalAlpha = 0.55; circle(c, -6, -32, 5, '#fff', 0); circle(c, -8, 0, 6, '#fff', 0); c.restore();
}
export function drawBag(c, x, y, k = 1, back = false) {
  c.save(); c.translate(x, y); c.scale(k, k);
  poly(c, [[-92, -110], [92, -110], [100, 116], [-100, 116]], back ? '#f6f0e2' : '#d6262e', true, 7);
  for (let i = 0; i < 9; i++) line(c, [[-90 + i * 22.5, -110], [-90 + i * 22.5, -96]], 3, back ? '#bbb' : '#8a1018');
  if (!back) { c.fillStyle = '#ffd21f'; c.font = '900 34px Montserrat'; c.textAlign = 'center'; c.fillText('GUMMY', 0, -50); c.fillText('BEARS', 0, -16); bear2d(c, -40, 58, '#46c23a', 0.9); bear2d(c, 0, 62, '#ff8a1c', 0.9); bear2d(c, 40, 58, '#ffd21f', 0.9); }
  else { for (let i = 0; i < 5; i++) { line(c, [[-60, -60 + i * 36], [70, -60 + i * 36]], 8, i === 3 ? '#46c23a' : '#c9c2b2'); circle(c, -76, -60 + i * 36, 9, Object.values(BEAR_COL)[i], 3); } }
  c.restore();
}

// ---------- the whole character ----------
export function drawChar(c, s, p) {
  c.clearRect(0, 0, CW, CH);
  const t = p.t || 0, seed = (s.col || '').length * 13.7;
  const bob = p.bob ? Math.sin(t * 6) * 6 : 0;
  c.save(); c.translate(16, 46 + bob); c.scale(0.94, 0.94);   // margin so tall hair and tiaras are never clipped
  if (s.veil) { c.save(); c.globalAlpha = 0.85; blob(c, [[HX - 60, HY - R0()], [HX + 60, HY - R0()], [HX + 190, 560], [HX + 150, 760], [HX - 150, 760], [HX - 190, 560]], '#d4e2ee', true, 5); c.restore(); }
  hairBack(c, s);
  const arms = ARMS[p.arms || 'down'];
  const L = armPts(-1, arms[0]), R = armPts(1, arms[1]);
  if (p.arms === 'wave') { const w = Math.sin(t * 14) * 16 * Math.PI / 180; R[2] = [R[1][0] + 118 * Math.sin(arms[1][1] * Math.PI / 180 + w), R[1][1] + 118 * Math.cos(arms[1][1] * Math.PI / 180 + w)]; }
  if (p.arms === 'up') { const w = Math.sin(t * 17 + (p.blinkSeed || 0) * 5) * 0.35, a = 2.97 + w, b = 2.97 - w; L[2] = [L[1][0] - 118 * Math.sin(a), L[1][1] + 118 * Math.cos(a)]; R[2] = [R[1][0] + 118 * Math.sin(b), R[1][1] + 118 * Math.cos(b)]; }
  if (p.arms === 'waveL') { const w = Math.sin(t * 14) * 0.28; L[2] = [L[1][0] - 118 * Math.sin(3.0 + w), L[1][1] + 118 * Math.cos(3.0 + w)]; }
  if (p.arms === 'dance') { const w = Math.sin(t * 9) * 0.5; R[2] = [R[1][0] + 118 * Math.sin(1.2 + w), R[1][1] + 118 * Math.cos(1.2 + w)]; }
  if (s.outfit !== 'bride' && s.outfit !== 'casual') {   // stick legs + shoes
    const legTop = s.outfit === 'gown' ? 860 : s.outfit === 'dress' ? 770 : 755, step = p.walk ? Math.sin(t * 9) * 26 : 0;
    line(c, [[HX - 40, legTop], [HX - 44 - step, 968]], 9); line(c, [[HX + 40, legTop], [HX + 44 + step, 968]], 9);
    blob(c, [[HX - 78 - step, 960], [HX - 30 - step, 958], [HX - 26 - step, 986], [HX - 82 - step, 988]], s.outfit === 'suit' ? '#1a1414' : s.col, true, 6);
    blob(c, [[HX + 30 + step, 958], [HX + 78 + step, 960], [HX + 82 + step, 988], [HX + 26 + step, 986]], s.outfit === 'suit' ? '#1a1414' : s.col, true, 6);
  }
  if (s.outfit === 'suit') drawSuit(c, s, seed); else if (s.outfit === 'bride') drawBride(c, s, seed); else if (s.outfit === 'casual') drawCasual(c, s, seed, p); else if (s.outfit === 'dress') drawDress(c, s, seed); else { drawGown(c, s, seed); if (s.sparkle) sparkle2d(c, seed, HX - 120, SH_Y + 30, HX + 120, 850); }
  overlays(c, s, seed);
  line(c, L, 9); line(c, R, 9);
  if (p.prop === 'gift') drawProp(c, 'gift', [HX, (L[2][1] + R[2][1]) / 2 + 26]);
  if (p.prop === 'card') drawProp(c, 'card', [HX, (L[2][1] + R[2][1]) / 2]);
  circle(c, L[2][0], L[2][1], 17, '#f8f5ef', 6); circle(c, R[2][0], R[2][1], 17, '#f8f5ef', 6);
  if (['mic', 'glass', 'mug', 'juice', 'bouquet', 'wine', 'fork', 'pad', 'tray'].includes(p.prop)) drawProp(c, p.prop, p.left ? L[2] : R[2]);
  if (p.prop === 'phone') { drawProp(c, 'phone', [HX, (L[2][1] + R[2][1]) / 2]); }
  if (p.arms === 'guns') { line(c, [L[2], [L[2][0] - 34, L[2][1] - 4]], 12); line(c, [L[2], [L[2][0] - 2, L[2][1] - 30]], 11); line(c, [R[2], [R[2][0] + 34, R[2][1] - 4]], 12); line(c, [R[2], [R[2][0] + 2, R[2][1] - 30]], 11); }
  if (p.bearR) bear2d(c, R[2][0], R[2][1] - 30, BEAR_COL[p.bearR], 0.95);
  if (p.bearL) bear2d(c, L[2][0], L[2][1] - 30, BEAR_COL[p.bearL], 0.95);
  if (p.prop === 'bag' || p.prop === 'bagBack') drawBag(c, HX, (L[2][1] + R[2][1]) / 2 - 20, 0.9, p.prop === 'bagBack');
  // head
  const g = c.createRadialGradient(HX - 46, HY - 56, 20, HX, HY, HR); g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f4f0e8'); g.addColorStop(1, '#ddd6ca');
  circle(c, HX, HY, HR, g, 9);
  hairFront(c, s);
  drawFace(c, s, p);
  if (p.hat) { poly(c, [[HX - 66, HY - HR + 22], [HX + 66, HY - HR + 22], [HX + 14, HY - HR - 88]], '#3fb0c8', true, 7); for (let i = 0; i < 5; i++) circle(c, HX - 34 + i * 17, HY - HR - 4 - 18 * (i % 2), 7, '#ffd21f', 0); circle(c, HX + 14, HY - HR - 92, 14, '#ff7fb0', 5); }
  if (p.arms === 'cheeks' || p.arms === 'ears') for (const h of [L[2], R[2]]) { line(c, [h[0] < HX ? L[1] : R[1], h], 9); circle(c, h[0], h[1], 19, '#f8f5ef', 6); }
  if (p.prop === 'pillow') { drawProp(c, 'pillow', [HX, (L[2][1] + R[2][1]) / 2 - 6]); for (const h of [L[2], R[2]]) circle(c, h[0], h[1], 17, '#f8f5ef', 6); }
  if (p.arms === 'cover') circle(c, R[2][0], R[2][1], 17, '#f8f5ef', 6);   // hand over the mic stays on top
  c.restore();
  if (s.ghost) { c.save(); c.globalCompositeOperation = 'destination-out'; const f = c.createLinearGradient(0, 560, 0, 800); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, '#000'); c.fillStyle = f; c.fillRect(0, 560, CW, CH - 560); c.restore(); c.beginPath(); c.ellipse(HX, 40, 74, 15, 0, 0, 7); c.lineWidth = 11; c.strokeStyle = '#ffe27a'; c.stroke(); }
}
function R0() { return HR; }

// seated legs: knees and shins (front view), and the thighs seen from above. Drawn once per character.
export function drawShins(c, s) {   // 256 x 256
  c.clearRect(0, 0, 256, 256); const P = s.pants || '#333';
  for (const d of [-1, 1]) { const x = 128 + d * 50;
    blob(c, [[x - 38, 14], [x + 38, 14], [x + 36, 120], [x + 30, 218], [x - 30, 218], [x - 36, 120]], P, true, 7);
    c.save(); c.globalAlpha = 0.18; circle(c, x - 6, 36, 20, '#fff', 0); c.restore();
    blob(c, [[x - 34, 206], [x + 34, 206], [x + 44, 248], [x - 44, 248]], '#f2efe6', true, 6); }
}
export function drawThighs(c, s) {   // 256 x 256, top = hip, bottom = knee
  c.clearRect(0, 0, 256, 256); const P = s.pants || '#333';
  for (const d of [-1, 1]) { const x = 128 + d * 50; poly(c, [[x - 44, 0], [x + 44, 0], [x + 38, 256], [x - 38, 256]], P, true, 7); }
}
