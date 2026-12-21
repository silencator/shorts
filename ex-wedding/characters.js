// Code-drawn 2D characters: round heads, stick limbs, flat painted outfits.
// drawChar(ctx, spec, pose) paints one character onto a 512x1024 canvas. Pure function of its inputs.
import { hash } from './lib.js';

export const CW = 512, CH = 1024;
const INK = '#141110', LW = 8;
const HX = 256, HY = 178, HR = 138;      // head centre and radius
const SH_Y = 352;                         // shoulder line

// ---------- people ----------
export const CAST = {
  mc:     { hair: 'messy', hairCol: '#5b3a24', outfit: 'suit', col: '#2b3a5c', tie: '#b3262e', tieLoose: true },
  buddy:  { hair: 'bald', glasses: true, outfit: 'suit', col: '#6d7178', tie: '#2f5d73', tall: 1.06 },
  ex1:    { hair: 'curly', hairCol: '#1c1a1a', outfit: 'suit', col: '#2f5a3e', tie: '#e0c36a' },
  ex2:    { hair: 'quiff', hairCol: '#d9b25c', outfit: 'suit', col: '#6e1f33', tie: '#111', bow: true },
  ex3:    { hair: 'pony', hairCol: '#3a2a1e', stache: true, outfit: 'suit', col: '#b8915e', tie: '#5a3b22' },
  ex4:    { hair: 'side', hairCol: '#9a9a9a', beard: '#9a9a9a', outfit: 'suit', col: '#3d3d46', tie: '#8a5fb0' },
  bride:  { hair: 'bun', hairCol: '#2a1b14', outfit: 'bride', col: '#fbf8f2', lips: true },
  groom:  { hair: 'side', hairCol: '#2b2018', outfit: 'suit', col: '#16161a', tie: '#16161a', bow: true, flower: true },
  dj:     { hair: 'cap', hairCol: '#222', headphones: true, outfit: 'suit', col: '#1f1f24', tie: '#d14bd6', tall: 0.98 },
  g1:     { hair: 'long', hairCol: '#7a3b1e', outfit: 'gown', col: '#c96a8a', lips: true },
  g2:     { hair: 'short', hairCol: '#2b2018', outfit: 'suit', col: '#43566e', tie: '#c9a04a' },
  g3:     { hair: 'long', hairCol: '#e0c07a', outfit: 'gown', col: '#3b7f8c', lips: true },
  g4:     { hair: 'curly', hairCol: '#4a3426', outfit: 'suit', col: '#5c4636', tie: '#ddd' },
  g5:     { hair: 'bob', hairCol: '#1d1d1d', outfit: 'gown', col: '#8c6bb8', lips: true },
  g6:     { hair: 'bald', beard: '#5a4a3a', outfit: 'suit', col: '#2a2a30', tie: '#a83232' },
  g7:     { hair: 'bun', hairCol: '#b5652e', outfit: 'gown', col: '#d9a441', lips: true },
  g8:     { hair: 'quiff', hairCol: '#2a2a2a', outfit: 'suit', col: '#7a2f2f', tie: '#f0e0c0' },
  g9:     { hair: 'long', hairCol: '#1f1f1f', outfit: 'gown', col: '#2f6e4f', lips: true },
  g10:    { hair: 'side', hairCol: '#c9c9c9', glasses: true, outfit: 'suit', col: '#545a66', tie: '#6a8fd0' },
  g11:    { hair: 'bob', hairCol: '#c94a3a', outfit: 'gown', col: '#e7d3b0', lips: true },
  g12:    { hair: 'curly', hairCol: '#d8b26a', outfit: 'suit', col: '#2e4a6e', tie: '#d46a8a', bow: true },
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
  down: [[12, 6], [12, 6]], hold: [[30, -100], [30, -100]], mic: [[12, 6], [25, -140]], wave: [[12, 6], [140, 172]],
  point: [[12, 6], [78, 86]], hips: [[40, -40], [40, -40]], shrug: [[50, 150], [50, 150]], cover: [[12, 6], [30, -128]],
  glass: [[12, 6], [20, -95]], sneak: [[30, 70], [-10, -30]], clap: [[10, -80], [10, -80]], dance: [[120, 160], [60, 10]],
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
    case 'curly': for (let i = 0; i <= 10; i++) { const a = Math.PI * (1.02 + 0.96 * i / 10); circle(c, HX + Math.cos(a) * (R - 6), HY + Math.sin(a) * (R - 6) - 6, 40, col, 6); }
      blob(c, [[HX - R + 10, HY - 40], [HX, HY - R + 6], [HX + R - 10, HY - 40], [HX, HY - 70]], col, false); break;
    case 'quiff': poly(c, [[HX - R + 8, HY - 20], [HX - R + 20, HY - 90], [HX - 60, HY - R - 10], [HX + 40, HY - R - 70], [HX + 130, HY - R - 30], [HX + R - 6, HY - 50], [HX + R - 4, HY - 10], [HX + 60, HY - 70], [HX - 40, HY - 60]], col); break;
    case 'side': case 'short': poly(c, [[HX - R + 2, HY - 6], [HX - R + 14, HY - 82], [HX - 50, HY - R - 4], [HX + 60, HY - R - 6], [HX + R - 10, HY - 80], [HX + R - 2, HY - 10], [HX + 98, HY - 62], [HX - 30, HY - 76], [HX - 46, HY - 60], [HX - 108, HY - 46]], col); break;
    case 'pony': poly(c, [[HX - R + 2, HY - 10], [HX - R + 16, HY - 86], [HX - 40, HY - R - 4], [HX + 70, HY - R], [HX + R - 6, HY - 70], [HX + R, HY - 6], [HX + 70, HY - 76], [HX - 100, HY - 60]], col); break;
    case 'bun': circle(c, HX, HY - R - 30, 52, col); poly(c, [[HX - R, HY - 4], [HX - R + 14, HY - 84], [HX - 40, HY - R - 2], [HX + 50, HY - R - 2], [HX + R - 12, HY - 84], [HX + R, HY - 4], [HX + 80, HY - 80], [HX - 10, HY - 92], [HX - 90, HY - 60]], col);
      poly(c, [[HX - 70, HY - R + 4], [HX - 40, HY - R - 30], [HX - 10, HY - R + 2], [HX + 20, HY - R - 34], [HX + 50, HY - R + 2], [HX + 76, HY - R - 26], [HX + 80, HY - R + 14]], '#f0d27a', true, 5); break;   // tiara
    case 'long': case 'bob': poly(c, [[HX - R + 2, HY + 20], [HX - R + 12, HY - 80], [HX - 40, HY - R - 6], [HX + 60, HY - R - 4], [HX + R - 8, HY - 80], [HX + R - 2, HY + 20], [HX + 92, HY - 40], [HX + 10, HY - 90], [HX - 80, HY - 50]], col); break;
    case 'cap': poly(c, [[HX - R + 4, HY - 34], [HX - 100, HY - R + 8], [HX, HY - R - 26], [HX + 100, HY - R + 8], [HX + R - 4, HY - 34]], '#c0392b'); poly(c, [[HX - R + 4, HY - 34], [HX + R - 4, HY - 34], [HX + R + 70, HY - 18], [HX + R - 4, HY - 14], [HX - R + 4, HY - 14]], '#a02e24'); break;
  }
  if (s.headphones) { c.beginPath(); c.arc(HX, HY, R + 14, Math.PI * 1.05, Math.PI * 1.95); c.lineWidth = 16; c.strokeStyle = INK; c.stroke(); circle(c, HX - R - 6, HY + 14, 34, '#2b2b33'); circle(c, HX + R + 6, HY + 14, 34, '#2b2b33'); }
}

// ---------- faces ----------
function drawFace(c, s, p) {
  const gx = (p.gaze || 0) * 14, gy = (p.gazeY || 0) * 10, ey = HY + 4, ex = 46, expr = p.expr || 'neutral', t = p.t || 0;
  const blink = (Math.floor((t + (p.blinkSeed || 0)) * 10) % 37) === 0;
  const brow = (x, y, a, side) => line(c, [[x - 20 * side, y + a], [x + 20 * side, y - a]], 7);
  if (s.glasses) { circle(c, HX - ex, ey, 34, 'rgba(210,230,255,0.25)', 6); circle(c, HX + ex, ey, 34, 'rgba(210,230,255,0.25)', 6); line(c, [[HX - 12, ey - 4], [HX + 12, ey - 4]], 6); }
  for (const side of [-1, 1]) {
    const x = HX + side * ex;
    if (blink && expr !== 'laugh') { line(c, [[x - 16, ey], [x + 16, ey]], 7); continue; }
    switch (expr) {
      case 'smug': circle(c, x + gx, ey + 4 + gy, 15, '#fff', 6); circle(c, x + gx + 3, ey + 8 + gy, 8, INK, 0);
        c.fillStyle = '#f6f2ea'; c.fillRect(x - 24, ey - 30, 48, 30); line(c, [[x - 22, ey], [x + 22, ey]], 7); break;     // heavy lids
      case 'shock': circle(c, x, ey - 4, 26, '#fff', 6); circle(c, x + gx * 0.6, ey - 4 + gy, 6, INK, 0); brow(x, ey - 46, -4, side); break;
      case 'laugh': c.beginPath(); c.arc(x, ey + 8, 16, Math.PI * 1.1, Math.PI * 1.9); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); break;
      case 'awkward': circle(c, x + gx, ey + gy, 17, '#fff', 6); circle(c, x + gx * 1.4, ey + gy, 8, INK, 0); brow(x, ey - 36, side * 6, side); break;
      case 'confused': circle(c, x + gx, ey + gy, side < 0 ? 18 : 13, '#fff', 6); circle(c, x + gx, ey + gy, 7, INK, 0); brow(x, ey - (side < 0 ? 44 : 30), side < 0 ? -6 : 6, side); break;
      case 'angry': circle(c, x + gx, ey + gy, 16, '#fff', 6); circle(c, x + gx, ey + 4 + gy, 8, INK, 0); brow(x, ey - 30, -side * 9, side); break;
      default: c.beginPath(); c.ellipse(x + gx, ey + gy, 10, 14, 0, 0, Math.PI * 2); c.fillStyle = INK; c.fill();
    }
  }
  const my = HY + 70, open = p.talk ? 0.5 + 0.5 * Math.abs(Math.sin(t * 17 + (p.blinkSeed || 0))) : 0;
  c.lineCap = 'round';
  switch (expr) {
    case 'smug': c.beginPath(); c.moveTo(HX - 34, my); c.quadraticCurveTo(HX + 4, my + 16, HX + 40, my - 14); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); break;
    case 'shock': blob(c, [[HX - 18, my - 14], [HX + 18, my - 14], [HX + 20, my + 22], [HX - 20, my + 22]], '#3a1414', true, 6); break;
    case 'laugh': c.beginPath(); c.moveTo(HX - 46, my - 10); c.quadraticCurveTo(HX, my + 70, HX + 46, my - 10); c.closePath(); c.fillStyle = '#3a1414'; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke();
      c.save(); c.clip(); circle(c, HX, my + 40, 22, '#e86a6a', 0); c.restore(); break;
    case 'awkward': line(c, [[HX - 32, my], [HX - 16, my - 8], [HX, my], [HX + 16, my - 8], [HX + 32, my]], 6); break;
    case 'confused': line(c, [[HX - 26, my + 4], [HX - 6, my - 6], [HX + 14, my + 6], [HX + 30, my - 2]], 6); break;
    case 'angry': c.beginPath(); c.arc(HX, my + 18, 26, Math.PI * 1.15, Math.PI * 1.85); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); break;
    default:
      if (open > 0.05) blob(c, [[HX - 22, my - 6], [HX + 22, my - 6], [HX + 16, my + 8 + 22 * open], [HX - 16, my + 8 + 22 * open]], '#3a1414', true, 6);
      else { c.beginPath(); c.moveTo(HX - 30, my - 4); c.quadraticCurveTo(HX, my + 18, HX + 30, my - 4); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); }
  }
  if (s.lips && expr !== 'laugh' && expr !== 'shock') { c.save(); c.globalAlpha = 0.5; circle(c, HX - 78, HY + 44, 16, '#f0a0a8', 0); circle(c, HX + 78, HY + 44, 16, '#f0a0a8', 0); c.restore(); }
  if (s.stache) blob(c, [[HX - 44, my - 14], [HX, my - 28], [HX + 44, my - 14], [HX + 30, my - 4], [HX, my - 12], [HX - 30, my - 4]], s.hairCol, true, 5);
  if (s.beard) { c.save(); c.beginPath(); c.arc(HX, HY, HR, 0.05 * Math.PI, 0.95 * Math.PI); c.lineTo(HX - 80, HY + 40); c.quadraticCurveTo(HX, HY + 100, HX + 80, HY + 40); c.closePath(); c.fillStyle = s.beard; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); c.restore(); }
  if (expr === 'awkward' || p.sweat) { c.beginPath(); c.moveTo(HX + 120, HY - 60); c.quadraticCurveTo(HX + 104, HY - 26, HX + 120, HY - 18); c.quadraticCurveTo(HX + 136, HY - 26, HX + 120, HY - 60); c.fillStyle = '#9fd3ff'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); }
}

// ---------- props held in the hand ----------
function drawProp(c, prop, hand) {
  const [x, y] = hand;
  if (prop === 'card') { c.save(); c.translate(HX, y - 20); c.rotate(-0.06); poly(c, [[-112, -80], [112, -80], [112, 70], [-112, 70]], '#f6eedb', true, 6); c.strokeStyle = '#c9a04a'; c.lineWidth = 4; c.strokeRect(-98, -66, 196, 122);
    c.fillStyle = '#8a6a2a'; c.font = 'italic 700 26px Georgia, serif'; c.textAlign = 'center'; c.fillText('You\u2019re', 0, -34); c.fillText('invited', 0, -4); c.restore(); }
  if (prop === 'mic') { line(c, [[x, y], [x - 6, y - 70]], 14); circle(c, x - 8, y - 84, 20, '#3a3a40', 6); }
  if (prop === 'glass') { poly(c, [[x - 18, y - 70], [x + 18, y - 70], [x + 10, y - 10], [x - 10, y - 10]], 'rgba(240,220,150,0.85)', true, 5); line(c, [[x, y - 10], [x, y + 20]], 5); }
}

// ---------- the whole character ----------
export function drawChar(c, s, p) {
  c.clearRect(0, 0, CW, CH);
  const t = p.t || 0, seed = (s.col || '').length * 13.7;
  const bob = p.bob ? Math.sin(t * 6) * 6 : 0;
  c.save(); c.translate(16, 46 + bob); c.scale(0.94, 0.94);   // margin so tall hair and tiaras are never clipped
  if (s.outfit === 'bride') { c.save(); c.globalAlpha = 0.55; blob(c, [[HX - 60, HY - R0()], [HX + 60, HY - R0()], [HX + 190, 560], [HX + 150, 760], [HX - 150, 760], [HX - 190, 560]], '#ffffff', true, 4); c.restore(); }
  hairBack(c, s);
  const arms = ARMS[p.arms || 'down'];
  const L = armPts(-1, arms[0]), R = armPts(1, arms[1]);
  if (p.arms === 'wave') { const w = Math.sin(t * 14) * 16 * Math.PI / 180; R[2] = [R[1][0] + 118 * Math.sin(arms[1][1] * Math.PI / 180 + w), R[1][1] + 118 * Math.cos(arms[1][1] * Math.PI / 180 + w)]; }
  if (p.arms === 'dance') { const w = Math.sin(t * 9) * 0.5; R[2] = [R[1][0] + 118 * Math.sin(1.2 + w), R[1][1] + 118 * Math.cos(1.2 + w)]; }
  if (s.outfit !== 'bride') {                            // stick legs + shoes
    const legTop = s.outfit === 'gown' ? 860 : 755, step = p.walk ? Math.sin(t * 9) * 26 : 0;
    line(c, [[HX - 40, legTop], [HX - 44 - step, 968]], 9); line(c, [[HX + 40, legTop], [HX + 44 + step, 968]], 9);
    blob(c, [[HX - 78 - step, 960], [HX - 30 - step, 958], [HX - 26 - step, 986], [HX - 82 - step, 988]], s.outfit === 'gown' ? s.col : '#1a1414', true, 6);
    blob(c, [[HX + 30 + step, 958], [HX + 78 + step, 960], [HX + 82 + step, 988], [HX + 26 + step, 986]], s.outfit === 'gown' ? s.col : '#1a1414', true, 6);
  }
  if (s.outfit === 'suit') drawSuit(c, s, seed); else if (s.outfit === 'bride') drawBride(c, s, seed); else drawGown(c, s, seed);
  line(c, L, 9); line(c, R, 9);
  if (p.prop === 'card') drawProp(c, 'card', [HX, (L[2][1] + R[2][1]) / 2]);
  circle(c, L[2][0], L[2][1], 17, '#f8f5ef', 6); circle(c, R[2][0], R[2][1], 17, '#f8f5ef', 6);
  if (p.prop === 'mic' || p.prop === 'glass') drawProp(c, p.prop, R[2]);
  // head
  const g = c.createRadialGradient(HX - 46, HY - 56, 20, HX, HY, HR); g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f4f0e8'); g.addColorStop(1, '#ddd6ca');
  circle(c, HX, HY, HR, g, 9);
  hairFront(c, s);
  drawFace(c, s, p);
  if (p.arms === 'cover') circle(c, R[2][0], R[2][1], 17, '#f8f5ef', 6);   // hand over the mic stays on top
  c.restore();
}
function R0() { return HR; }
