// Code-drawn 2D characters: round heads, stick limbs, flat painted outfits.
// drawChar(ctx, spec, pose) paints one character onto a 512x1024 canvas. Pure function of its inputs.
import { hash } from './lib.js';

export const CW = 512, CH = 1024;
const INK = '#141110', LW = 8;
const HX = 256, HY = 178, HR = 138;      // head centre and radius
const SH_Y = 352;                         // shoulder line

// ---------- people ----------
const ME = { hair: 'messy', hairCol: '#6a4026', neck: true };
export const CAST = {
  k7:   { ...ME, outfit: 'casual', col: '#d8432f', pants: '#33507a', stripe: '#ffd21f', k: 0.74 },          // 7
  k10:  { ...ME, outfit: 'casual', col: '#2f8f5a', pants: '#7a5a3a', stripe: '#f2efe6', k: 0.85 },          // 10
  t19:  { ...ME, hair: 'quiff', outfit: 'casual', col: '#5a4a9a', pants: '#2c2f3c', hood: true, k: 0.98 },  // 19
  me32: { ...ME, stubble: true, outfit: 'casual', col: '#9fcbe0', pants: '#9fcbe0', dots: '#4f86a8' },      // 32, hospital gown
  me35: { ...ME, stubble: true, outfit: 'casual', col: '#3f6f8f', pants: '#33415c', skin: ['#ffe4da', '#ffc4b2', '#e89a86'], spots: '#e0483a' },
  me:   { ...ME, stubble: true, outfit: 'casual', col: '#e0922e', pants: '#3d4f74', hood: true },           // 42
  meP:  { ...ME, stubble: true, outfit: 'casual', col: '#5a78a8', pants: '#5a78a8', robe2: true },
  mom:  { hair: 'bob', hairCol: '#8a4a2a', outfit: 'dress', col: '#e8a63a', lips: true, lash: true, lipCol: '#c8405a' },
  dad:  { hair: 'side', hairCol: '#4a3222', outfit: 'casual', col: '#3f8f9f', pants: '#8a7450', plaid: true, stache: true, k: 1.06 },
  d1:   { hair: 'oldman', hairCol: '#e8e4dc', outfit: 'casual', col: '#7a9ab0', pants: '#4a4a55', coat: true, glasses: true, stache: true, mirror: true, k: 1.06 },
  d2:   { hair: 'bun', hairCol: '#2c2026', outfit: 'casual', col: '#c8486a', pants: '#2f3448', coat: true, glasses: true, lips: true, lash: true, lipCol: '#c8405a', k: 1.05 },
  d3:   { hair: 'curly', hairCol: '#3a2418', outfit: 'casual', col: '#3f8f6a', pants: '#3a3a44', coat: true, skin: ['#c89a74', '#a87850', '#7f5636'], k: 1.05 },
  d4:   { hair: 'long', hairCol: '#c8803a', outfit: 'casual', col: '#6a5ab0', pants: '#33364a', coat: true, lips: true, lash: true, lipCol: '#c8405a', k: 1.02 },
  surg: { hair: 'bald', hairCol: '#333', outfit: 'casual', col: '#3a9a92', pants: '#3a9a92', scrubs: true, scap: true, k: 1.06 },
  lump: { tongue: true, lumpy: true, col: '#e8606f' },
  bone: { tongue: true, bone: true, col: '#f4ecd8', skin: ['#fffaf0', '#f2e8d0', '#d8c8a4'], k: 0.95 },
};
let LID = '#efe9de';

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

const rrect = (c, x, y, w, h, r, fill) => { c.beginPath(); c.roundRect(x, y, w, h, r); if (fill) { c.fillStyle = fill; c.fill(); } };
// arm angles: [upper, fore] in degrees from straight down, positive = away from the body
export const ARMS = {
  down: [[12, 6], [12, 6]], throat: [[8, 205], [8, 205]], feel: [[12, 6], [8, 206]], case: [[12, 6], [30, 14]], both: [[96, 160], [96, 160]], hold: [[30, -100], [30, -100]], mic: [[12, 6], [25, -140]], wave: [[12, 6], [140, 172]],
  point: [[12, 6], [30, 64]], hips: [[40, -40], [40, -40]], shrug: [[50, 150], [50, 150]], none: [[12, 6], [12, 6]], work: [[12, 6], [30, -60]], hug: [[60, 120], [60, 120]], poke: [[20, 40], [70, 100]], lean: [[34, -60], [60, 172]], show: [[12, 6], [70, 176]], slam: [[12, 6], [62, 40]], grip: [[24, 30], [24, 30]], cover: [[12, 6], [30, -128]],
  glass: [[12, 6], [20, -95]], give: [[12, 6], [26, 58]], take: [[70, 80], [12, 6]], eat: [[12, 6], [20, -142]], read: [[34, -118], [34, -118]], zip: [[12, 6], [22, -150]], sneak: [[30, 70], [-10, -30]], guns: [[14, 122], [14, 122]], cheeks: [[116, 229], [116, 229]], up: [[135, 170], [135, 170]], heart: [[12, 6], [28, -112]], cross: [[26, -82], [26, -82]], ears: [[122, 222], [122, 222]], mug: [[12, 6], [24, -118]], raise: [[12, 6], [96, 160]], serve: [[26, -70], [26, -70]], clap: [[10, -80], [10, -80]], dance: [[120, 160], [20, 60]],
};
let SHW = 92;
function armPts(side, a) {   // side -1 = character's right (screen left)
  const s = [HX + side * SHW, SH_Y + (SHW > 100 ? 70 : 14)], u = a[0] * Math.PI / 180, f = a[1] * Math.PI / 180;
  const q = SHW > 140 ? 0.5 : SHW > 100 ? 0.75 : 1, e = [s[0] + side * 128 * q * Math.sin(u), s[1] + 128 * q * Math.cos(u)], h = [e[0] + side * 118 * q * Math.sin(f), e[1] + 118 * q * Math.cos(f)];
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
  if (p.sit) { for (const d of [-1, 1]) { blob(c, [[HX + d * 14, hem - 10], [HX + d * 102, hem - 14], [HX + d * 118, 720], [HX + d * 104, 800], [HX + d * 92, 905], [HX + d * 34, 905], [HX + d * 22, 790]], P, true, 7); c.save(); c.globalAlpha = 0.16; circle(c, HX + d * 64, 700, 30, '#fff', 0); c.restore(); blob(c, [[HX + d * 22, 894], [HX + d * 98, 894], [HX + d * 116, 950], [HX + d * 14, 950]], '#f2efe6', true, 6); } return; }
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
  if (s.scrubs) { poly(c, [[HX - 40, top - 2], [HX + 40, top - 2], [HX, top + 74]], '#f4e8de', true, 6); poly(c, [[HX + 26, top + 100], [HX + 82, top + 100], [HX + 82, top + 158], [HX + 26, top + 158]], 'rgba(0,0,0,0.14)', true, 5); poly(c, [[HX - 86, top + 96], [HX - 28, top + 96], [HX - 28, top + 138], [HX - 86, top + 138]], '#f6f2e8', true, 5); c.fillStyle = '#c8303a'; c.font = '900 22px Montserrat'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('M.D.', HX - 57, top + 125); }
  if (s.stripe) for (let i = 0; i < 4; i++) line(c, [[HX - 101, top + 60 + i * 62], [HX + 101, top + 60 + i * 62]], 22, s.stripe);
  if (s.dots) for (let i = 0; i < 26; i++) circle(c, HX - 88 + (i % 5) * 44 + (Math.floor(i / 5) % 2) * 18 - 8, top + 34 + Math.floor(i / 5) * 48, 6, s.dots, 0);
  if (s.coat) { for (const d of [-1, 1]) { poly(c, [[HX + d * 34, top - 4], [HX + d * 70, top - 4], [HX + d * 110, top + 20], [HX + d * 124, 740], [HX + d * 26, 740], [HX + d * 40, 520]], '#f7f7f3', true, 7); poly(c, [[HX + d * 34, top], [HX + d * 64, top + 4], [HX + d * 70, top + 96], [HX + d * 42, top + 172]], '#e2e4e2', true, 5); line(c, [[HX + d * 54, top + 260], [HX + d * 98, top + 260]], 5, '#a8aeb0'); }
    line(c, [[HX - 46, top], [HX - 50, top + 90], [HX - 14, top + 150], [HX + 4, top + 190]], 8, '#2b3440'); line(c, [[HX + 46, top], [HX + 50, top + 90], [HX + 20, top + 150], [HX + 4, top + 190]], 8, '#2b3440'); circle(c, HX + 4, top + 210, 19, '#c8d0d8', 6); }
  if (s.robe2) { for (let i = 0; i < 5; i++) circle(c, HX, top + 60 + i * 50, 6, '#f2efe6', 3); c.save(); c.globalAlpha = 0.4; for (let i = -3; i <= 3; i++) line(c, [[HX + i * 28, top + 20], [HX + i * 29, 630]], 5, '#dfe8f6'); c.restore(); }
  if (s.bib) { line(c, [[HX - 62, top + 34], [HX - 40, top - 8]], 6, '#b8bcc4'); line(c, [[HX + 62, top + 34], [HX + 40, top - 8]], 6, '#b8bcc4'); poly(c, [[HX - 78, top + 30], [HX + 78, top + 30], [HX + 84, top + 206], [HX - 84, top + 206]], '#a8d4e4', true, 7); line(c, [[HX - 66, top + 46], [HX + 66, top + 46]], 4, '#e8f6fa'); }
  if (s.robe) { poly(c, [[HX - 34, top], [HX + 34, top], [HX, top + 150]], '#fff6f0', true, 6); line(c, [[HX - 106, 560], [HX + 106, 560]], 16, '#d8708a'); }
  if (s.apron) { poly(c, [[HX - 52, top + 50], [HX + 52, top + 50], [HX + 86, 520], [HX + 90, 760], [HX - 90, 760], [HX - 86, 520]], '#f7f2e6', true, 7); c.fillStyle = '#c8402e'; c.font = '900 40px Montserrat'; c.textAlign = 'center'; c.fillText('GRILL', HX, 480); c.fillText('DAD', HX, 524); }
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
    case 'brain': for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.98 + 1.04 * i / 8); circle(c, HX + Math.cos(a) * (R - 2), HY - 14 + Math.sin(a) * (R + 4), 48, col, 7); } blob(c, [[HX - R + 6, HY - 40], [HX - 60, HY - R - 6], [HX + 60, HY - R - 6], [HX + R - 6, HY - 40], [HX + 40, HY - 62], [HX - 40, HY - 62]], col, false); for (const [x, y, q] of [[-86, -96, 0], [-34, -128, 1], [28, -122, 0], [84, -98, 1], [-4, -88, 1], [-120, -48, 1], [118, -50, 0]]) { c.beginPath(); c.arc(HX + x, HY + y, 20, q ? 0.3 : 3.4, q ? 3.4 : 6.4); c.lineWidth = 7; c.strokeStyle = '#b8586e'; c.stroke(); } line(c, [[HX, HY - R - 46], [HX + 5, HY - R - 6], [HX - 3, HY - 100]], 7, '#b8586e'); break;
    case 'coon': for (const d of [-1, 1]) { blob(c, [[HX + d * 62, HY - 112], [HX + d * 84, HY - R - 58], [HX + d * 140, HY - R - 26], [HX + d * 130, HY - 62]], col, true, 8); blob(c, [[HX + d * 80, HY - 108], [HX + d * 94, HY - R - 32], [HX + d * 124, HY - R - 12], [HX + d * 118, HY - 76]], '#d8b0b4', false); } blob(c, [[HX - 26, HY - R + 6], [HX, HY - R - 6], [HX + 26, HY - R + 6], [HX + 10, HY - 30], [HX - 10, HY - 30]], '#4c4a52', false); break;
    case 'zap': { const q = []; for (let i = 0; i <= 18; i++) { const a = Math.PI * (0.98 + 1.04 * i / 18), r = R + (i % 2 ? 62 : 8); q.push([HX + Math.cos(a) * r, HY + Math.sin(a) * r]); } q.push([HX + 60, HY - 78], [HX, HY - 96], [HX - 60, HY - 78]); poly(c, q, col); break; }
    case 'curly': for (let i = 0; i <= 10; i++) { const a = Math.PI * (1.02 + 0.96 * i / 10); circle(c, HX + Math.cos(a) * (R - 6), HY + Math.sin(a) * (R - 6) - 6, 40, col, 6); }
      blob(c, [[HX - R + 10, HY - 40], [HX, HY - R + 6], [HX + R - 10, HY - 40], [HX, HY - 70]], col, false); break;
    case 'quiff': poly(c, [[HX - R + 8, HY - 20], [HX - R + 20, HY - 90], [HX - 60, HY - R - 10], [HX + 40, HY - R - 70], [HX + 130, HY - R - 30], [HX + R - 6, HY - 50], [HX + R - 4, HY - 10], [HX + 60, HY - 70], [HX - 40, HY - 60]], col); break;
    case 'side': case 'short': poly(c, [[HX - R + 2, HY - 6], [HX - R + 14, HY - 82], [HX - 50, HY - R - 4], [HX + 60, HY - R - 6], [HX + R - 10, HY - 80], [HX + R - 2, HY - 10], [HX + 98, HY - 62], [HX - 30, HY - 76], [HX - 46, HY - 60], [HX - 108, HY - 46]], col); break;
    case 'pony': poly(c, [[HX - R + 2, HY - 10], [HX - R + 16, HY - 86], [HX - 40, HY - R - 4], [HX + 70, HY - R], [HX + R - 6, HY - 70], [HX + R, HY - 6], [HX + 70, HY - 76], [HX - 100, HY - 60]], col); break;
    case 'bun': case 'bunmess': circle(c, HX, HY - R - 30, 52, col); if (s.hair === 'bunmess') for (let i = 0; i < 9; i++) { const a = i * 0.7 + 3.0; line(c, [[HX + Math.cos(a) * 44, HY - R - 30 + Math.sin(a) * 44], [HX + Math.cos(a + 0.3) * (74 + 16 * hash(i)), HY - R - 26 + Math.sin(a + 0.3) * 62]], 7, i % 2 ? INK : col); } poly(c, [[HX - R, HY - 4], [HX - R + 14, HY - 84], [HX - 40, HY - R - 2], [HX + 50, HY - R - 2], [HX + R - 12, HY - 84], [HX + R, HY - 4], [HX + 80, HY - 80], [HX - 10, HY - 92], [HX - 90, HY - 60]], col);
      if (s.band) line(c, [[HX - R + 8, HY - 62], [HX - 60, HY - 96], [HX + 60, HY - 96], [HX + R - 8, HY - 62]], 26, s.band); if (s.tiara) poly(c, [[HX - 70, HY - R + 4], [HX - 40, HY - R - 30], [HX - 10, HY - R + 2], [HX + 20, HY - R - 34], [HX + 50, HY - R + 2], [HX + 76, HY - R - 26], [HX + 80, HY - R + 14]], '#f0d27a', true, 5); break;   // tiara
    case 'long': case 'bob': poly(c, [[HX - R + 2, HY + 20], [HX - R + 12, HY - 80], [HX - 40, HY - R - 6], [HX + 60, HY - R - 4], [HX + R - 8, HY - 80], [HX + R - 2, HY + 20], [HX + 92, HY - 40], [HX + 10, HY - 90], [HX - 80, HY - 50]], col); break;
    case 'granbun': circle(c, HX, HY - R - 26, 54, col); for (let i = 0; i <= 8; i++) { const a = Math.PI * (1.04 + 0.92 * i / 8); circle(c, HX + Math.cos(a) * (R - 4), HY + Math.sin(a) * (R - 4) - 4, 36, col, 6); }
      blob(c, [[HX - R + 12, HY - 44], [HX, HY - R + 8], [HX + R - 12, HY - 44], [HX, HY - 74]], col, false); break;
    case 'oldman': for (const d of [-1, 1]) for (let i = 0; i < 4; i++) circle(c, HX + d * (R - 2 + 8 * (i % 2)), HY - 44 + i * 26, 25, col, 6); for (const d of [-1, 1]) for (let i = 0; i < 4; i++) circle(c, HX + d * (R - 2 + 6 * (i % 2)), HY - 44 + i * 26, 20, col, 0); line(c, [[HX - 20, HY - R + 4], [HX - 6, HY - R - 26], [HX + 22, HY - R - 32]], 6); break;
    case 'bald': c.save(); c.globalAlpha = 0.5; circle(c, HX - 40, HY - 92, 20, '#fff', 0); c.restore(); break;
    case 'cap': poly(c, [[HX - R + 4, HY - 34], [HX - 100, HY - R + 8], [HX, HY - R - 26], [HX + 100, HY - R + 8], [HX + R - 4, HY - 34]], '#c0392b'); poly(c, [[HX - R + 4, HY - 34], [HX + R - 4, HY - 34], [HX + R + 70, HY - 18], [HX + R - 4, HY - 14], [HX - R + 4, HY - 14]], '#a02e24'); break;
  }
  if (s.curlers) for (let i = 0; i < 5; i++) { const a = Math.PI * (1.14 + 0.18 * i); c.save(); c.translate(HX + Math.cos(a) * (R + 6), HY + Math.sin(a) * (R + 6)); c.rotate(a + Math.PI / 2); poly(c, [[-32, -20], [32, -20], [32, 20], [-32, 20]], '#ff9fc0', true, 6); line(c, [[-12, -18], [-12, 18]], 4); line(c, [[10, -18], [10, 18]], 4); c.restore(); }
  if (s.headphones) { c.beginPath(); c.arc(HX, HY, R + 14, Math.PI * 1.05, Math.PI * 1.95); c.lineWidth = 16; c.strokeStyle = INK; c.stroke(); circle(c, HX - R - 6, HY + 14, 34, '#2b2b33'); circle(c, HX + R + 6, HY + 14, 34, '#2b2b33'); }
}

// ---------- faces ----------
function drawFace(c, s, p) {
  const gx = (p.gaze || 0) * 14, gy = (p.gazeY || 0) * 10, ey = HY + 4, ex = 46, expr = p.expr || 'neutral', t = p.t || 0;
  const blink = (Math.floor((t + (p.blinkSeed || 0)) * 10) % 37) === 0;
  const EY = p.eyes || expr, MO = p.mouth || expr;
  const brow = (x, y, a, side) => line(c, [[x - 20 * side, y + a], [x + 20 * side, y - a]], 7);
  if (s.spots) for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 40 + 80 * hash(i + 3); circle(c, HX + Math.cos(a) * r, HY + 10 + Math.sin(a) * r * 0.9, 8 + 6 * hash(i), s.spots, 4); }
  if (s.coon) { for (const d of [-1, 1]) { blob(c, [[HX + d * 8, ey - 30], [HX + d * 74, ey - 44], [HX + d * 128, ey + 6], [HX + d * 112, ey + 52], [HX + d * 48, ey + 34]], '#2c2a30', false); blob(c, [[HX + d * 20, ey - 62], [HX + d * 84, ey - 74], [HX + d * 118, ey - 38], [HX + d * 66, ey - 48]], '#e6e3e8', false); circle(c, HX + d * ex, ey, 24, '#fff', 0); } blob(c, [[HX - 62, HY + 40], [HX, HY + 16], [HX + 62, HY + 40], [HX + 56, HY + 116], [HX, HY + 128], [HX - 56, HY + 116]], '#ebe7ea', false); blob(c, [[HX - 20, HY + 32], [HX + 20, HY + 32], [HX, HY + 56]], '#17151a', true, 5); for (const d of [-1, 1]) for (const k of [-10, 4, 18]) line(c, [[HX + d * 56, HY + 64 + k * 0.6], [HX + d * 128, HY + 60 + k * 1.6]], 3, '#2c2a30'); }
  if (s.glasses) { circle(c, HX - ex, ey, 34, 'rgba(210,230,255,0.25)', 6); circle(c, HX + ex, ey, 34, 'rgba(210,230,255,0.25)', 6); line(c, [[HX - 12, ey - 4], [HX + 12, ey - 4]], 6); }
  for (const side of [-1, 1]) {
    const x = HX + side * ex;
    if (blink && expr !== 'laugh') { line(c, [[x - 16, ey], [x + 16, ey]], 7); continue; }
    switch (EY) {
      case 'fake': { const q = p.scan ? 6 : 0; circle(c, x + gx, ey + 2, 19, '#fff', 6); circle(c, x + gx * 1.5, ey + 5 + gy, 9, INK, 0); c.save(); c.beginPath(); c.arc(x + gx, ey + 2, 22, Math.PI, 0); c.closePath(); c.fillStyle = '#e8b8d0'; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); c.restore(); brow(x, ey - 40 - q, -5, side); break; }
      case 'twitch': { const j = Math.sin(t * 38) * 3 * (side > 0 ? 1 : 0.2); if (side > 0) { line(c, [[x - 20, ey - 8 + j], [x + 18, ey - 2 - j]], 7); line(c, [[x - 18, ey + 8 - j], [x + 18, ey + 4]], 5); brow(x, ey - 24 + j, 8, side); } else { circle(c, x, ey, 21, '#fff', 6); circle(c, x + gx, ey + gy, 7, INK, 0); brow(x, ey - 46, -4, side); } break; }
      case 'sly': circle(c, x + gx, ey + 4, 18, '#fff', 6); circle(c, x + gx * 1.4, ey + 7 + gy, 8, INK, 0); c.fillStyle = LID; poly(c, [[x - 25, ey - 24], [x + 25, ey - 24], [x + 25, ey + (side > 0 ? -8 : 2)], [x - 25, ey + (side > 0 ? 2 : -8)]], LID, false); line(c, [[x - 24, ey + (side > 0 ? 2 : -8)], [x + 24, ey + (side > 0 ? -8 : 2)]], 8); brow(x, ey - 28, 10, side); break;
      case 'tired': case 'yawn': c.save(); c.globalAlpha = 0.5; blob(c, [[x - 20, ey + 16], [x + 20, ey + 16], [x + 15, ey + 36], [x - 15, ey + 36]], '#a48ab8', false); c.restore(); if (expr === 'yawn') { line(c, [[x - 18, ey + 2], [x, ey + 8], [x + 18, ey + 2]], 7); brow(x, ey - 40, -7, side); } else { circle(c, x + gx, ey + 4, 17, '#fff', 6); circle(c, x + gx, ey + 10, 7, INK, 0); c.fillStyle = LID; c.fillRect(x - 25, ey - 24, 50, 29); line(c, [[x - 22, ey + 5], [x + 22, ey + 5]], 7); brow(x, ey - 26, -6, side); } break;
      case 'smug': circle(c, x + gx, ey + 4 + gy, 15, '#fff', 6); circle(c, x + gx + 3, ey + 8 + gy, 8, INK, 0);
        c.fillStyle = LID; c.fillRect(x - 24, ey - 30, 48, 30); line(c, [[x - 22, ey], [x + 22, ey]], 7); break;     // heavy lids
      case 'shock': circle(c, x, ey - 4, 26, '#fff', 6); circle(c, x + gx * 0.6, ey - 4 + gy, 6, INK, 0); brow(x, ey - 46, -4, side); break;
      case 'grin': c.beginPath(); c.ellipse(x + gx, ey + gy, 11, 15, 0, 0, Math.PI * 2); c.fillStyle = INK; c.fill(); brow(x, ey - 40 - (side > 0 ? 10 : 0), side * -3, side); break;
      case 'bored': circle(c, x + gx, ey + 2 + gy, 16, '#fff', 6); circle(c, x + gx, ey + 8 + gy, 7, INK, 0); c.fillStyle = LID; c.fillRect(x - 25, ey - 26, 50, 28); line(c, [[x - 22, ey + 2], [x + 22, ey + 2]], 7); brow(x, ey - 30, 0, side); break;
      case 'sad': c.beginPath(); c.ellipse(x + gx, ey + 2 + gy, 10, 13, 0, 0, Math.PI * 2); c.fillStyle = INK; c.fill(); brow(x, ey - 36, -9, side); break;
      case 'scream': line(c, [[x - 16 * side, ey - 14], [x + 14 * side, ey], [x - 16 * side, ey + 14]].map(([a, b]) => [2 * x - a, b]), 8); brow(x, ey - 38, -8, side); break;
      case 'full0': circle(c, x + gx * 0.4, ey - 2, 19, '#fff', 6); circle(c, x + gx * 1.0, ey - 2, 7, INK, 0); break;
      case 'full': circle(c, x, ey - 6, 22, '#fff', 6); circle(c, x + gx * 0.6, ey - 6 + gy, 7, INK, 0); brow(x, ey - 44, -2, side); break;
      case 'laugh': c.beginPath(); c.arc(x, ey + 8, 16, Math.PI * 1.1, Math.PI * 1.9); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); break;
      case 'awkward': circle(c, x + gx, ey + gy, 17, '#fff', 6); circle(c, x + gx * 1.4, ey + gy, 8, INK, 0); brow(x, ey - 36, side * 6, side); break;
      case 'confused': circle(c, x + gx, ey + gy, side < 0 ? 18 : 13, '#fff', 6); circle(c, x + gx, ey + gy, 7, INK, 0); brow(x, ey - (side < 0 ? 44 : 30), side < 0 ? -6 : 6, side); break;
      case 'angry': circle(c, x + gx, ey + gy, 16, '#fff', 6); circle(c, x + gx, ey + 4 + gy, 8, INK, 0); brow(x, ey - 30, 10, side); break;
      case 'yuck': line(c, [[x - 16 * side, ey - 14], [x + 14 * side, ey], [x - 16 * side, ey + 14]], 7); brow(x, ey - 36, side * 6, side); break;
      case 'squint': c.fillStyle = INK; c.fillRect(x - 18 + gx, ey - 3 + gy, 36, 8); brow(x, ey - 26, -side * 8, side); break;
      default: c.beginPath(); c.ellipse(x + gx, ey + gy, 10, 14, 0, 0, Math.PI * 2); c.fillStyle = INK; c.fill();
    }
  }
  if (s.lash && !['scream', 'yuck'].includes(EY)) for (const d of [-1, 1]) { const x = HX + d * (ex + 18) + (expr === 'shock' ? d * 6 : 0), y = ey - 8; line(c, [[x, y], [x + d * 15, y - 9]], 5); line(c, [[x + d * 2, y + 8], [x + d * 17, y + 5]], 5); }
  const my = HY + 70, open = p.talk ? 0.5 + 0.5 * Math.abs(Math.sin(t * 17 + (p.blinkSeed || 0))) : 0;
  c.lineCap = 'round';
  switch (MO) {
    case 'open': { const o = 1 + 0.05 * Math.sin(t * 9); c.beginPath(); c.ellipse(HX, my + 2, 50, 44 * o, 0, 0, 7); c.fillStyle = '#4a1218'; c.fill(); c.save(); c.clip(); circle(c, HX, my + 48, 32, '#e86a7a', 0); c.fillStyle = '#fff'; c.fillRect(HX - 34, my - 48, 68, 16); c.restore(); c.beginPath(); c.ellipse(HX, my + 2, 50, 44 * o, 0, 0, 7); c.lineWidth = 8; c.strokeStyle = INK; c.stroke(); break; }
    case 'numb': { const w = Math.sin(t * 7) * 4, o = 16 * open; c.beginPath(); c.moveTo(HX - 34, my - 10); c.quadraticCurveTo(HX + 2, my - 12, HX + 20, my + 10); c.quadraticCurveTo(HX + 40, my + 34 + w, HX + 58, my + 24 + w); if (o > 1) { c.quadraticCurveTo(HX + 30, my + 44 + o, HX - 34, my - 10); c.fillStyle = '#4a1218'; c.fill(); } c.lineWidth = 9; c.strokeStyle = INK; c.stroke();
      const dl = 26 + 22 * (0.5 + 0.5 * Math.sin(t * 2.6)); c.beginPath(); c.moveTo(HX + 44, my + 32 + w); c.lineTo(HX + 45, my + 32 + dl); c.lineWidth = 8; c.strokeStyle = '#8fd0f0'; c.stroke(); circle(c, HX + 45, my + 36 + dl, 9, '#a8def8', 3); break; }
    case 'bite': { const o = 10 + 22 * Math.abs(Math.sin(t * 13 + (p.blinkSeed || 0))); rrect(c, HX - 60, my - 26, 120, 30 + o, 18, '#3a1414'); c.save(); c.clip(); for (let i = 0; i < 6; i++) { poly(c, [[HX - 60 + i * 20, my - 28], [HX - 40 + i * 20, my - 28], [HX - 42 + i * 20, my - 8], [HX - 58 + i * 20, my - 8]], '#fff', true, 3); poly(c, [[HX - 58 + i * 20, my - 12 + o], [HX - 42 + i * 20, my - 12 + o], [HX - 40 + i * 20, my + 10 + o], [HX - 60 + i * 20, my + 10 + o]], '#fff', true, 3); } c.restore(); rrect(c, HX - 60, my - 26, 120, 30 + o, 18, null); c.lineWidth = 8; c.strokeStyle = INK; c.stroke(); break; }
    case 'fake': case 'twitch': { const j = expr === 'twitch' ? Math.sin(t * 38) * 5 : 0, o = 20 * open; c.beginPath(); c.moveTo(HX - 50, my - 14 + j); c.quadraticCurveTo(HX, my + 44 + o, HX + 50, my - 14 - j); c.quadraticCurveTo(HX, my + 2, HX - 50, my - 14 + j); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 11; c.strokeStyle = s.lipCol || INK; c.stroke(); c.lineWidth = 3; c.strokeStyle = INK; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(HX + i * 14, my + 2); c.lineTo(HX + i * 13, my + 14 - Math.abs(i) * 3 + o * 0.4); c.stroke(); } break; }
    case 'sly': c.beginPath(); c.moveTo(HX - 40, my - 2); c.quadraticCurveTo(HX + 8, my + 26, HX + 50, my - 24); c.lineWidth = 8; c.strokeStyle = INK; c.stroke(); line(c, [[HX + 44, my - 30], [HX + 58, my - 18]], 6); break;
    case 'tired': line(c, [[HX - 24, my + 8], [HX, my + 2], [HX + 24, my + 8]], 7); break;
    case 'yawn': c.beginPath(); c.ellipse(HX, my + 10, 28, 36 + 4 * Math.sin(t * 5), 0, 0, 7); c.fillStyle = '#3a1414'; c.fill(); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); break;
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
  if (s.lips && MO !== 'laugh' && MO !== 'shock') { c.save(); c.globalAlpha = 0.5; circle(c, HX - 78, HY + 44, 16, '#f0a0a8', 0); circle(c, HX + 78, HY + 44, 16, '#f0a0a8', 0); c.restore(); }
  if (s.stache) blob(c, [[HX - 44, my - 14], [HX, my - 28], [HX + 44, my - 14], [HX + 30, my - 4], [HX, my - 12], [HX - 30, my - 4]], s.hairCol, true, 5);
  if (s.beard) { c.save(); c.beginPath(); c.arc(HX, HY, HR, 0.05 * Math.PI, 0.95 * Math.PI); c.lineTo(HX - 80, HY + 40); c.quadraticCurveTo(HX, HY + 100, HX + 80, HY + 40); c.closePath(); c.fillStyle = s.beard; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); c.restore(); }
  if (s.stubble) { c.save(); c.globalAlpha = 0.5; for (let i = 0; i < 46; i++) { const a = Math.PI * (0.14 + 0.72 * hash(i + 5)), r = HR * (0.76 + 0.18 * hash(i * 3 + 1)); circle(c, HX + Math.cos(a) * r, HY + Math.sin(a) * r, 2.6, '#5a4636', 0); } c.restore(); }
  if (p.capOn > 0) { const k = p.capOn; c.save(); c.translate(HX, HY - 60 - 26 * Math.max(0, 1 - k)); c.scale(k, k); c.translate(-HX, -(HY - 60)); c.beginPath(); c.moveTo(HX - HR - 6, HY - 44); c.bezierCurveTo(HX - HR, HY - HR - 70, HX + HR, HY - HR - 70, HX + HR + 6, HY - 44); c.quadraticCurveTo(HX, HY - 88, HX - HR - 6, HY - 44); c.closePath(); c.fillStyle = '#d8342c'; c.fill(); c.lineWidth = 8; c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.ellipse(HX, HY - 82, 40, 26, 0, Math.PI, 0); c.fillStyle = '#f4f0e8'; c.fill(); c.lineWidth = 6; c.stroke(); line(c, [[HX - 44, HY - 74], [HX + 44, HY - 74]], 12, '#f2efe6'); circle(c, HX, HY - HR - 26, 9, '#f2efe6', 5); c.restore(); }
  if (p.shades > 0) { const k = p.shades; c.save(); c.translate(p.shadesX || 0, -90 * Math.max(0, 1 - k) + (p.shadesY || 0)); c.translate(HX, ey); c.rotate(p.shadesR || 0); c.scale(k, k); c.translate(-HX, -ey);
    for (const sd of [-1, 1]) { poly(c, [[HX + sd * 8, ey - 26], [HX + sd * 92, ey - 30], [HX + sd * 86, ey + 14], [HX + sd * 58, ey + 32], [HX + sd * 22, ey + 24]], '#17171d', true, 6); line(c, [[HX + sd * 40, ey - 14], [HX + sd * 26, ey + 8]], 7, 'rgba(255,255,255,0.75)'); line(c, [[HX + sd * 92, ey - 24], [HX + sd * (HR - 4), ey - 18]], 9); }
    line(c, [[HX - 12, ey - 20], [HX + 12, ey - 20]], 10); c.restore(); }
  if (p.mask) { const m0 = HY + 32; for (const d of [-1, 1]) line(c, [[HX + d * 92, m0 + 14], [HX + d * (HR - 4), HY - 6]], 5, '#cfe6ee'); blob(c, [[HX - 98, m0 + 4], [HX, m0 - 14], [HX + 98, m0 + 4], [HX + 88, m0 + 76], [HX, m0 + 106], [HX - 88, m0 + 76]], '#8fc8dc', true, 7); for (const k of [20, 42, 64]) line(c, [[HX - 74, m0 + k], [HX, m0 + k + 7], [HX + 74, m0 + k]], 4, 'rgba(30,80,100,0.45)'); }
  if (expr === 'awkward' || p.sweat) { c.beginPath(); c.moveTo(HX + 120, HY - 60); c.quadraticCurveTo(HX + 104, HY - 26, HX + 120, HY - 18); c.quadraticCurveTo(HX + 136, HY - 26, HX + 120, HY - 60); c.fillStyle = '#9fd3ff'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); }
}

// ---------- props held in the hand ----------
let T0 = 0, p2 = {};
function drawProp(c, prop, hand) {
  const [x, y] = hand;
  if (prop === 'card') { c.save(); c.translate(HX, y - 20); c.rotate(-0.06); poly(c, [[-112, -80], [112, -80], [112, 70], [-112, 70]], '#f6eedb', true, 6); c.strokeStyle = '#c9a04a'; c.lineWidth = 4; c.strokeRect(-98, -66, 196, 122);
    c.fillStyle = '#8a6a2a'; c.font = 'italic 700 26px Georgia, serif'; c.textAlign = 'center'; c.fillText('You\u2019re', 0, -34); c.fillText('invited', 0, -4); c.restore(); }
  if (prop === 'gift') { c.save(); c.translate(x, y - 34); poly(c, [[-46, -36], [46, -36], [46, 44], [-46, 44]], '#ff7fb0', true, 7); poly(c, [[-10, -36], [10, -36], [10, 44], [-10, 44]], '#ffd21f', true, 4); for (const d of [-1, 1]) blob(c, [[0, -38], [d * 34, -72], [d * 46, -44]], '#ffd21f', true, 6); c.restore(); }
  if (prop === 'cane') { line(c, [[x, y], [x, 975]], 15); line(c, [[x, y], [x, 975]], 8, '#9a6a3e'); }
  if (prop === 'bouquet') { poly(c, [[x - 16, y - 10], [x + 16, y - 10], [x, y + 60]], '#5a9a4a', true, 5); for (let i = 0; i < 7; i++) circle(c, x + Math.cos(i * 0.9) * (i ? 30 : 0), y - 34 + Math.sin(i * 0.9) * (i ? 24 : 0), 19, ['#ff9fc0', '#fff', '#ffd98a'][i % 3], 5); }
  if (prop === 'mag') { line(c, [[x, y + 26], [x, y - 44]], 17); line(c, [[x, y + 24], [x, y - 40]], 9, '#8a5a30'); circle(c, x, y - 100, 58, 'rgba(200,232,250,0.45)', 15); circle(c, x, y - 100, 58, null, 6); c.beginPath(); c.arc(x, y - 100, 58, 0, 7); c.lineWidth = 7; c.strokeStyle = '#e0b040'; c.stroke(); line(c, [[x - 30, y - 118], [x - 14, y - 134]], 8, '#fff'); }
  if (prop === 'torch') { c.save(); c.translate(x, y); c.rotate(-0.25); poly(c, [[-15, 22], [15, 22], [15, -34], [28, -70], [-28, -70], [-15, -34]], '#3a4252', true, 7); poly(c, [[-26, -72], [26, -72], [22, -58], [-22, -58]], '#fff2b0', true, 5); c.restore(); }
  if (prop === 'dmirror') { line(c, [[x, y + 20], [x - 10, y - 84]], 8, '#6a7480'); circle(c, x - 13, y - 104, 23, '#d8eef6', 6); }
  if (prop === 'spatula') { line(c, [[x, y + 10], [x + 8, y - 80]], 10); poly(c, [[x - 20, y - 140], [x + 36, y - 140], [x + 32, y - 78], [x - 14, y - 78]], '#c8ccd4', true, 6); }
  if (prop === 'watch') { circle(c, x - 26, y + 6, 24, '#f7f2e6', 7); line(c, [[x - 26, y + 6], [x - 26, y - 8]], 4); line(c, [[x - 26, y + 6], [x - 14, y + 8]], 4); }
  if (prop === 'mug') { poly(c, [[x - 30, y - 62], [x + 26, y - 62], [x + 22, y + 6], [x - 26, y + 6]], '#f2efe6', true, 6); c.beginPath(); c.arc(x + 32, y - 28, 16, -1.4, 1.4); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); line(c, [[x - 28, y - 34], [x + 24, y - 34]], 9, '#c4622d'); }
  if (prop === 'juice') { poly(c, [[x - 20, y - 96], [x + 20, y - 96], [x + 12, y - 26], [x - 12, y - 26]], 'rgba(255,255,255,0.85)', true, 5); poly(c, [[x - 17, y - 76], [x + 17, y - 76], [x + 11, y - 29], [x - 11, y - 29]], '#ffa51f', false); line(c, [[x, y - 26], [x, y + 6]], 6); }
  if (prop === 'phone') { c.save(); c.translate(x, y - 36); c.rotate(-0.08); poly(c, [[-36, -62], [36, -62], [36, 62], [-36, 62]], '#23242c', true, 7); circle(c, -18, -42, 8, '#5b6172', 4); circle(c, 2, -42, 8, '#5b6172', 4); c.restore(); }
  if (prop === 'mic') { line(c, [[x, y], [x - 6, y - 70]], 14); circle(c, x - 8, y - 84, 20, '#3a3a40', 6); }
  if (prop === 'jar') { c.save(); c.translate(x - 21, y); c.scale(0.78, 0.78); c.translate(-x, -y); rrect(c, x - 62, y - 150, 124, 156, 24, 'rgba(200,236,240,0.9)'); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); rrect(c, x - 54, y - 116, 108, 114, 18, 'rgba(120,205,215,0.75)'); for (const d of [-1, 1]) { circle(c, x + d * 25, y - 50 - 8 * Math.abs(Math.sin(T0 * 5 + d)), 25, '#f07a88', 6); for (const e of [-1, 1]) circle(c, x + d * 25 + e * 8, y - 56 - 8 * Math.abs(Math.sin(T0 * 5 + d)), 4, INK, 0); c.beginPath(); c.arc(x + d * 25, y - 38 - 8 * Math.abs(Math.sin(T0 * 5 + d)), 7, 3.5, 5.9); c.lineWidth = 4; c.stroke(); } rrect(c, x - 56, y - 172, 112, 30, 8, '#e8a04a'); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); c.restore(); }
  if (prop === 'fork') { line(c, [[x + 6, y + 40], [x - 10, y - 40]], 13); line(c, [[x + 6, y + 40], [x - 10, y - 40]], 6, '#d8dee4'); for (const d of [-16, 0, 16]) line(c, [[x - 12 + d, y - 48], [x - 16 + d, y - 92]], 8, '#b8c0c8'); if (!p2.empty) { blob(c, [[x - 58, y - 78], [x - 14, y - 122], [x + 32, y - 80], [x + 14, y - 58], [x - 40, y - 56]], '#fffaf0', true, 6); circle(c, x - 28, y - 92, 14, '#8a4a28', 4); circle(c, x + 2, y - 96, 13, '#8a4a28', 4); circle(c, x - 12, y - 110, 9, '#e8382e', 3); line(c, [[x - 40, y - 78], [x - 24, y - 72]], 8, '#5fae48'); line(c, [[x + 6, y - 74], [x + 20, y - 80]], 8, '#ffc02e'); } }
  if (prop === 'suitcase') { c.save(); c.translate(x + 6, y + 70); rrect(c, -66, -44, 132, 96, 14, '#a8602e'); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); line(c, [[-66, -14], [66, -14]], 5); c.beginPath(); c.arc(0, -46, 24, Math.PI, 0); c.lineWidth = 9; c.stroke(); poly(c, [[-44, 2], [-4, -4], [0, 26], [-40, 32]], '#ffd21f', true, 4); circle(c, 34, 16, 14, '#5ac0c8', 4); c.restore(); }
  if (prop === 'clip') { c.save(); c.translate(x - 6, y - 40); c.rotate(-0.1); poly(c, [[-52, -66], [52, -66], [52, 66], [-52, 66]], '#9a6a3e', true, 7); poly(c, [[-42, -50], [42, -50], [42, 56], [-42, 56]], '#fff', true, 4); for (let i = 0; i < 4; i++) line(c, [[-28, -30 + i * 22], [28, -30 + i * 22]], 5, '#9aa4b0'); poly(c, [[-18, -78], [18, -78], [18, -58], [-18, -58]], '#c8d0d8', true, 5); c.restore(); }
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

// the tongue: one pink muscle, two eyes, a detective's hat
function drawLump(c, p, t) {      // whoever it is, it is hiding under a fleshy blanket (two knobs on top: the hint)
  const w = Math.sin(t * 5) * 6, q = 0.5 + 0.5 * Math.sin(t * 9);
  for (const d of [-1, 1]) blob(c, [[HX + d * 40, 936], [HX + d * 104, 936], [HX + d * 114, 984], [HX + d * 32, 984]], '#efe4cc', true, 6);
  const g = c.createLinearGradient(HX - 170, 0, HX + 190, 500); g.addColorStop(0, '#ff9a9c'); g.addColorStop(0.45, '#ee6470'); g.addColorStop(1, '#b8394c');
  blob(c, [[HX, 62], [HX - 48, 8], [HX - 128, 10], [HX - 172, 84], [HX - 158, 200], [HX - 168, 420], [HX - 196 - w, 700], [HX - 214, 930], [HX - 150, 962], [HX - 90, 926], [HX - 30, 962], [HX + 40, 926], [HX + 100, 962], [HX + 160, 928], [HX + 212, 944], [HX + 198 + w, 700], [HX + 168, 420], [HX + 158, 200], [HX + 172, 84], [HX + 128, 10], [HX + 48, 8]], g, true, 9);
  c.save(); c.globalAlpha = 0.45; for (const [a, b] of [[-120, -140], [-52, -62], [34, 40], [112, 132]]) line(c, [[HX + a, 560], [HX + (a + b) / 2 + w, 740], [HX + b, 905]], 9, '#8a2438'); for (const d of [-1, 1]) line(c, [[HX + d * 128, 330], [HX + d * 106, 380], [HX + d * 130, 440]], 6, '#a8283e'); c.restore();
  c.save(); c.globalAlpha = 0.65; line(c, [[HX - 116, 62], [HX - 134, 120], [HX - 130, 190]], 14, '#ffd9d6'); c.restore();
  c.save(); c.globalAlpha = 0.16 + 0.2 * q; blob(c, [[HX - 100, 440], [HX, 400], [HX + 100, 440], [HX + 90, 640], [HX - 90, 640]], '#ff2a1a', false); c.restore();
}
function drawBone(c, p, t) {
  for (const d of [-1, 1]) { line(c, [[HX + d * 50, 900], [HX + d * 54, 968]], 10); blob(c, [[HX + d * 26, 956], [HX + d * 84, 956], [HX + d * 92, 988], [HX + d * 20, 988]], '#4a3a2a', true, 6); }
  const g = c.createLinearGradient(HX - 170, 0, HX + 190, 300); g.addColorStop(0, '#fffcf2'); g.addColorStop(0.5, '#f4ead2'); g.addColorStop(1, '#cdb98e');
  const P = [[HX, 66], [HX - 40, 6], [HX - 124, 4], [HX - 176, 76], [HX - 158, 164], [HX - 118, 250], [HX - 108, 420], [HX - 104, 640], [HX - 150, 720], [HX - 176, 800], [HX - 130, 890], [HX - 50, 896], [HX, 848], [HX + 50, 896], [HX + 130, 890], [HX + 176, 800], [HX + 150, 720], [HX + 104, 640], [HX + 108, 420], [HX + 118, 250], [HX + 158, 164], [HX + 176, 76], [HX + 124, 4], [HX + 40, 6]];
  blob(c, P, g, true, 9); c.save(); c.globalAlpha = 0.5; line(c, [[HX - 124, 50], [HX - 140, 100], [HX - 118, 160]], 13, '#fff'); for (const [x, y] of [[-60, 480], [40, 540], [-30, 620], [60, 700], [-80, 780], [74, 440]]) line(c, [[HX + x, y], [HX + x + 8, y + 26]], 6, '#a8946a'); c.restore();
}
function drawTongue(c, s, p, t) {
  if (s.lumpy) return drawLump(c, p, t); if (s.bone) return drawBone(c, p, t);
  const w = Math.sin(t * 5) * 5, P = [[HX - 118, 60], [HX, 4], [HX + 118, 60], [HX + 156 + w, 240], [HX + 150, 520], [HX + 176 - w, 800], [HX + 150, 925], [HX, 950], [HX - 150, 925], [HX - 176 + w, 800], [HX - 150, 520], [HX - 156 - w, 240]];
  for (const d of [-1, 1]) { line(c, [[HX + d * 60, 900], [HX + d * 62, 962]], 11); blob(c, [[HX + d * 34, 950], [HX + d * 96, 950], [HX + d * 104, 988], [HX + d * 28, 988]], '#7a2f3e', true, 6); }
  const g = c.createLinearGradient(HX - 150, 0, HX + 170, 300); g.addColorStop(0, '#ff9fac'); g.addColorStop(0.5, '#ee7f8e'); g.addColorStop(1, '#cf5b70'); blob(c, P, g, true, 9);
  c.save(); c.globalAlpha = 0.4; for (let i = 0; i < 60; i++) { const y = 60 + 850 * hash(i * 3.3), x = HX + (hash(i * 7.1) - 0.5) * 230; if (y > 90 && y < 300 && Math.abs(x - HX) < 84) continue; circle(c, x, y, 5 + 4 * hash(i), i % 3 ? '#ffc0c8' : '#b8485e', 0); } c.restore();
  line(c, [[HX, 330], [HX + 3, 600], [HX - 2, 880]], 10, 'rgba(150,40,62,0.6)'); c.save(); c.globalAlpha = 0.6; line(c, [[HX - 92, 150], [HX - 104, 250], [HX - 104, 380]], 13, '#ffd4da'); c.restore();
  if (p.badge) { poly(c, [[HX + 62, 420], [HX + 86, 440], [HX + 118, 436], [HX + 108, 470], [HX + 118, 504], [HX + 86, 500], [HX + 62, 520], [HX + 40, 500], [HX + 10, 504], [HX + 18, 470], [HX + 10, 436], [HX + 40, 440]], '#f0c040', true, 6); }
}
function drawHat(c) { blob(c, [[HX - 96, 78], [HX - 86, -14], [HX, -50], [HX + 86, -14], [HX + 96, 78]], '#a8804a', true, 8); c.save(); c.globalAlpha = 0.4; for (let i = -2; i <= 2; i++) line(c, [[HX + i * 34, -20], [HX + i * 38, 66]], 6, '#5a3a1c'); for (const y of [6, 38]) line(c, [[HX - 84, y], [HX + 84, y]], 6, '#5a3a1c'); c.restore(); blob(c, [[HX - 180, 92], [HX - 90, 50], [HX, 64], [HX + 90, 50], [HX + 180, 92], [HX + 80, 100], [HX, 94], [HX - 80, 100]], '#8a6434', true, 8); blob(c, [[HX - 24, -48], [HX, -34], [HX + 24, -48], [HX + 22, -22], [HX, -32], [HX - 22, -22]], '#5a3a1c', true, 5); }

// ---------- the whole character ----------
export function drawChar(c, s, p) {
  c.clearRect(0, 0, CW, CH); SHW = s.bone ? 104 : s.tongue ? 150 : 92; LID = s.skin ? s.skin[1] : s.tongue ? '#ea6a76' : '#efe9de';
  T0 = p.t || 0; p2 = p; const t = p.t || 0, seed = (s.col || '').length * 13.7;
  const bob = p.bob ? Math.sin(t * 6) * 6 : 0;
  c.save(); c.translate(16, 46 + bob); c.scale(0.94, 0.94);   // margin so tall hair and tiaras are never clipped
  if (s.veil) { c.save(); c.globalAlpha = 0.85; blob(c, [[HX - 60, HY - R0()], [HX + 60, HY - R0()], [HX + 190, 560], [HX + 150, 760], [HX - 150, 760], [HX - 190, 560]], '#d4e2ee', true, 5); c.restore(); }
  if (s.coon) { const q = Math.sin(t * 3) * 8; blob(c, [[HX + 90, 600], [HX + 150, 560], [HX + 226 + q, 470], [HX + 232 + q, 380], [HX + 180 + q, 380], [HX + 160, 470], [HX + 80, 540]], '#7d7a84', true, 8); for (const [x, y] of [[132, 540], [172, 490], [196, 430]]) line(c, [[HX + x - 24, y - 26], [HX + x + 24, y + 14]], 20, '#2c2a30'); }
  hairBack(c, s);
  const arms = ARMS[p.arms || 'down'];
  const L = armPts(-1, arms[0]), R = armPts(1, arms[1]);
  if (p.arms === 'wave') { const w = Math.sin(t * 14) * 16 * Math.PI / 180; R[2] = [R[1][0] + 118 * Math.sin(arms[1][1] * Math.PI / 180 + w), R[1][1] + 118 * Math.cos(arms[1][1] * Math.PI / 180 + w)]; }
  if (p.arms === 'up') { const w = Math.sin(t * 17 + (p.blinkSeed || 0) * 5) * 0.35, a = 2.97 + w, b = 2.97 - w; L[2] = [L[1][0] - 118 * Math.sin(a), L[1][1] + 118 * Math.cos(a)]; R[2] = [R[1][0] + 118 * Math.sin(b), R[1][1] + 118 * Math.cos(b)]; }
  if (p.arms === 'dance') { const w = Math.sin(t * 9) * 0.5; R[2] = [R[1][0] + 118 * Math.sin(1.2 + w), R[1][1] + 118 * Math.cos(1.2 + w)]; }
  if (s.outfit !== 'bride' && s.outfit !== 'casual' && !s.tongue) {   // stick legs + shoes
    const legTop = s.outfit === 'gown' ? 860 : s.outfit === 'dress' ? 770 : 755, step = p.walk ? Math.sin(t * 9) * 26 : 0;
    line(c, [[HX - 40, legTop], [HX - 44 - step, 968]], 9); line(c, [[HX + 40, legTop], [HX + 44 + step, 968]], 9);
    blob(c, [[HX - 78 - step, 960], [HX - 30 - step, 958], [HX - 26 - step, 986], [HX - 82 - step, 988]], s.outfit === 'suit' ? '#1a1414' : s.col, true, 6);
    blob(c, [[HX + 30 + step, 958], [HX + 78 + step, 960], [HX + 82 + step, 988], [HX + 26 + step, 986]], s.outfit === 'suit' ? '#1a1414' : s.col, true, 6);
  }
  if (s.tongue) drawTongue(c, s, p, t); else if (s.outfit === 'suit') drawSuit(c, s, seed); else if (s.outfit === 'bride') drawBride(c, s, seed); else if (s.outfit === 'casual') drawCasual(c, s, seed, p); else if (s.outfit === 'dress') drawDress(c, s, seed); else { drawGown(c, s, seed); if (s.sparkle) sparkle2d(c, seed, HX - 120, SH_Y + 30, HX + 120, 850); }
  overlays(c, s, seed);
  const HAND = s.skin ? s.skin[1] : s.tongue ? '#f2a0a4' : '#f8f5ef';
  if (!p.noL) line(c, L, 9); if (!p.noR) line(c, R, 9);
  if (p.prop === 'gift') drawProp(c, 'gift', [HX, (L[2][1] + R[2][1]) / 2 + 26]);
  if (p.prop === 'card') drawProp(c, 'card', [HX, (L[2][1] + R[2][1]) / 2]);
  if (!p.noL) circle(c, L[2][0], L[2][1], s.scrubs && p.glove ? 21 : 17, s.scrubs && p.glove ? '#4a86e0' : HAND, 6); if (!p.noR) circle(c, R[2][0], R[2][1], s.scrubs && p.glove ? 21 : 17, s.scrubs && p.glove ? '#4a86e0' : HAND, 6);
  if (['mic', 'glass', 'mug', 'juice', 'cane', 'bouquet', 'spatula', 'watch', 'mag', 'torch', 'dmirror', 'jar', 'fork', 'suitcase', 'clip'].includes(p.prop)) drawProp(c, p.prop, R[2]);
  if (p.prop === 'phone') { drawProp(c, 'phone', [HX, (L[2][1] + R[2][1]) / 2]); }
  if (p.arms === 'guns') { line(c, [L[2], [L[2][0] - 34, L[2][1] - 4]], 12); line(c, [L[2], [L[2][0] - 2, L[2][1] - 30]], 11); line(c, [R[2], [R[2][0] + 34, R[2][1] - 4]], 12); line(c, [R[2], [R[2][0] + 2, R[2][1] - 30]], 11); }
  if (p.bearR) bear2d(c, R[2][0], R[2][1] - 30, BEAR_COL[p.bearR], 0.95);
  if (p.bearL) bear2d(c, L[2][0], L[2][1] - 30, BEAR_COL[p.bearL], 0.95);
  if (p.prop === 'bag' || p.prop === 'bagBack') drawBag(c, HX, (L[2][1] + R[2][1]) / 2 - 20, 0.9, p.prop === 'bagBack');
  if (p.arms === 'hug') void 0;
  if (p.band) for (const [i, a] of [[0, -0.5], [1, -0.05], [2, 0.4]]) { c.save(); c.translate(R[2][0], R[2][1]); c.rotate(a); line(c, [[0, -10], [0, -48]], 21); line(c, [[0, -10], [0, -48]], 12, '#f8f5ef'); line(c, [[0, -22], [0, -36]], 18, '#e8443a'); c.restore(); }
  // head
  const g = c.createRadialGradient(HX - 46, HY - 56, 20, HX, HY, HR); const SK = s.skin || ['#ffffff', '#f4f0e8', '#ddd6ca']; g.addColorStop(0, SK[0]); g.addColorStop(0.7, SK[1]); g.addColorStop(1, SK[2]);
  if (s.bigEars) for (const d of [-1, 1]) { circle(c, HX + d * (HR + 26), HY + 6, 56 + 3 * Math.sin(t * 9), SK[1], 8); circle(c, HX + d * (HR + 26), HY + 6, 30, SK[2], 0); }
  if (!s.tongue) circle(c, HX, HY, HR, g, 9);
  if (p.swell > 0) { const r = 34 + 92 * p.swell + 4 * Math.sin(t * 13), bx = HX + 92 + 34 * p.swell, by = HY + 56; circle(c, bx, by, r, SK[1], 9); circle(c, bx - r * 0.42 - 6, by - 2, r * 0.86, SK[1], 0); c.save(); c.globalAlpha = 0.4; circle(c, bx + r * 0.2, by + r * 0.1, r * 0.55, '#ff8f8f', 0); c.globalAlpha = 0.85; circle(c, bx + r * 0.38, by - r * 0.42, r * 0.13, '#fff', 0); c.restore(); }
  if (p.blush) { c.save(); c.globalAlpha = 0.75 * p.blush; const q = c.createLinearGradient(0, HY + 130, 0, HY - 120); q.addColorStop(0, '#ff3a3a'); q.addColorStop(0.7, 'rgba(255,90,80,0.65)'); q.addColorStop(1, 'rgba(255,120,110,0)'); circle(c, HX, HY, HR - 5, q, 0); c.restore(); }
  hairFront(c, s);
  drawFace(c, s, p);
  if (s.scap) blob(c, [[HX - HR - 4, HY - 30], [HX - 118, HY - HR - 24], [HX, HY - HR - 52], [HX + 118, HY - HR - 24], [HX + HR + 4, HY - 30], [HX + 70, HY - 66], [HX, HY - 74], [HX - 70, HY - 66]], '#4fb0a8', true, 8);
  if (s.mirror) { line(c, [[HX - HR + 6, HY - 58], [HX - 60, HY - 92], [HX + 60, HY - 92], [HX + HR - 6, HY - 58]], 13, '#2b3440'); circle(c, HX + 6, HY - 96, 33, '#dfeaf0', 7); circle(c, HX + 6, HY - 96, 9, '#2b3440', 0); }
  if (s.neck && !p.gone) { const q = 0.5 + 0.5 * Math.sin(t * 9), r = (25 + 5 * q) * (p.lump ?? 1), ny = HY + HR + 26, gl = c.createRadialGradient(HX, ny, r * 0.6, HX, ny, r * 3.1); gl.addColorStop(0, `rgba(255,40,30,${0.6 + 0.25 * q})`); gl.addColorStop(1, 'rgba(255,40,30,0)'); if (r > 2) { c.save(); c.globalCompositeOperation = 'source-atop'; circle(c, HX, ny, r * 3.1, gl, 0); c.restore(); circle(c, HX, ny, r, '#ff3a2e', 7); circle(c, HX - r * 0.3, ny - r * 0.32, r * 0.24, '#ffd0c8', 0); } }
  if (p.hat === 'det') drawHat(c); else if (p.hat === 'shade') { poly(c, [[HX - 92, -44], [HX + 92, -44], [HX + 176, 128], [HX - 176, 128]], '#ffc62e', true, 9); for (let i = -3; i <= 3; i++) line(c, [[HX + i * 26, -40], [HX + i * 50, 124]], 5, 'rgba(120,70,0,0.35)'); line(c, [[HX + 120, 128], [HX + 122, 214]], 5); circle(c, HX + 122, 222, 9, '#f2efe6', 5); } else if (p.hat) { poly(c, [[HX - 66, HY - HR + 22], [HX + 66, HY - HR + 22], [HX + 14, HY - HR - 88]], '#3fb0c8', true, 7); for (let i = 0; i < 5; i++) circle(c, HX - 34 + i * 17, HY - HR - 4 - 18 * (i % 2), 7, '#ffd21f', 0); circle(c, HX + 14, HY - HR - 92, 14, '#ff7fb0', 5); }
  if (p.arms === 'cheeks' || p.arms === 'ears') for (const h of [L[2], R[2]]) { line(c, [h[0] < HX ? L[1] : R[1], h], 9); circle(c, h[0], h[1], 19, HAND, 6); }
  if (p.arms === 'cover') circle(c, R[2][0], R[2][1], 17, HAND, 6);   // hand over the mic stays on top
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
