// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value. act(t) shows the props of the shot.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = [];      // "$81" + ",000", "take" + "-home", "debt" + "-free" become one word again
for (const w of RAW) { if (/^(,\d|-)/.test(w[0])) { const p = WORDS.at(-1); p[0] += w[0]; p[2] = w[2]; } else WORDS.push([w[0], w[1], w[2], 'n']); }
const pop = (t, at, d = 0.22) => (t < at ? 0 : backOut(seg(t, at, at + d)));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const K = (id, x, ps, y = -0.13) => [id, x, -1.95, ps, y];      // sitting at the kitchen table
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const num = (name, t, at, x, y, z, s = 1, ry = 0) => show(name, x, y + 0.012 * Math.sin(t * 2.3), z, s * pop(t, at, 0.26), ry + 0.05 * Math.sin(t * 1.6));
const desk = (o = {}) => { if (o.lap !== false) show('laptop', o.lx ?? 0, TY, -1.5, 1); show('mug', 0.74, TY, -1.12, 1, 0.5); show('calc', o.cx ?? 0.44, TY, -1.16, 0.8, -0.12); if (o.piles !== false) { show('pileA', -0.66, TY, -1.2, 1, 0.2); show('pileB', -0.4, TY, -1.1, 0.9, -0.3); show('pileA2', 0.72, TY, -1.5, 1, 0.5); } };
const step = (t, pts) => { let v = pts[0][1]; for (let i = 1; i < pts.length; i++) v = lerp(v, pts[i][1], easeInOut(seg(t, pts[i][0], pts[i][0] + 0.36))); return v; };
const talk = true, bob = true;

const SHOTS = [
  // ================= HOOK
  // "My wife and I make over $100,000 a year,"
  S(0, 'kit', null, mv([0.06, 1.3, 1.0], [-0.03, 1.25, 0.62], [0, 1.1, Z0], 43, [0, 1.1, Z0]), [K('hub', -0.34, (tl, t) => ({ expr: t < 1 ? 'grin' : 'laugh', gaze: 0.4, talk, arms: t > 1.0 ? 'up' : 'hips', bob })), K('wife', 0.34, (tl, t) => ({ expr: 'laugh', gaze: -0.4, arms: 'mug', prop: 'cash', bob }))], { act: (t) => { desk({ lap: false, piles: false }); show('cash', -0.02, TY, -1.34, 0.62 + 0.38 * pop(t, 0.98, 0.3)); num('n100', t, 0.8, 0, 1.79, -1.98, 0.92); } }),
  // "but when we finally sat down"
  S(2.56, 'kit', 'pull', mv([-0.2, 1.5, 1.35], [0.05, 1.42, 0.95], [0, 0.98, -1.8], 44, [0, 1.1, Z0]), [K('hub', -0.36, (tl, t) => ({ expr: 'grin', gaze: 0.5, arms: 'hold', prop: 'bill', bob: t < 3.5 }), (tl, t) => 0.05 - 0.18 * smooth(seg(t, 3.35, 3.6))), K('wife', 0.36, (tl, t) => ({ expr: 'grin', gaze: -0.5, arms: 'hold', prop: 'bill' }), (tl, t) => 0.05 - 0.18 * smooth(seg(t, 3.45, 3.7)))], { act: () => desk({ piles: false }) }),
  // "to combine our finances,"  - his pile and her pile become one
  S(3.78, 'kit', 'push', mv([-0.14, 1.52, -0.12], [0.06, 1.42, -0.36], [0, 0.82, -1.3], 42, [0, 0.8, -1.3], 0.004), [K('hub', -0.36, { expr: 'neutral', gazeY: 1, gaze: 0.6, arms: 'give' }), K('wife', 0.36, { expr: 'neutral', gazeY: 1, gaze: -0.6, arms: 'take' })], { act: (t) => { const k = 0.46 * (1 - smooth(seg(t, 4.0, 4.5))); show('pileA', -0.02 - k, TY, -1.2, 1.25, 0.3 * k); show('pileB', 0.02 + k, TY + (k < 0.12 ? 0.1 * (1 - k / 0.12) : 0), -1.2, 1.25, 0.5 - k); show('mug', 0.8, TY, -1.5, 1, 0.5); } }),
  // "we discovered something absolutely"
  S(4.92, 'kit', 'pull', mv([0.08, 1.26, 0.66], [-0.03, 1.2, 0.3], [0, 1.0, Z0], 40, [0, 1.1, Z0]), [K('hub', -0.33, (tl, t) => ({ expr: t < 5.6 ? 'confused' : 'full0', gaze: 0.5, gazeY: 0.8, arms: 'hold', prop: 'bill' })), K('wife', 0.33, (tl, t) => ({ expr: t < 5.9 ? 'neutral' : 'full0', gaze: -0.5, gazeY: 0.8, arms: t > 5.9 ? 'cover' : 'down' }))], { act: () => desk({ lap: false }), red: (t) => smooth(seg(t, 5.3, 6.3)) }),
  // "terrifying."
  S(6.26, 'kit', 'push', mv([0.0, 1.16, 0.05], [0.02, 1.14, -0.35], [0, 1.02, Z0], 42, [0, 1.05, Z0]), [K('hub', -0.31, { expr: 'scream', arms: 'cheeks', sweat: true }), K('wife', 0.31, { expr: 'scream', arms: 'cheeks' })], { act: () => desk({ lap: false }), red: () => 1, shakeS: 0.5 }),
  // "We were $81,000"  - the debt stands up behind them
  S(7.4, 'liv', 'zoom', mv([0.0, 1.0, 1.9], [0.05, 1.12, 1.55], [0, 1.22, -2.4], 50, [0, 1.2, -2.3]), [P('hub', -0.52, (tl, t) => ({ expr: 'shock', arms: 'cheeks', gazeY: -1, gaze: 0.6, sweat: true }), -1.25), P('wife', 0.52, (tl, t) => ({ expr: 'shock', arms: 'cheeks', gazeY: -1, gaze: -0.6 }), -1.25)], { act: (t) => { monster(t, 0, -1.7 * (1 - easeOut(seg(t, 7.42, 7.95))), -2.5, 1.12, { open: seg(t, 7.7, 8.0), look: [0, -0.7] }); num('n81', t, 7.76, 0, 2.02, -1.95, 0.86); falling(t, 'bill', 7.0, { n: 44, z: -2.2 }); }, dark: 1, red: () => 1, shakeS: 0.7, noSofa: true, noPics: true }),
  // "in debt."
  S(9.1, 'liv', 'pull', mv([-0.1, 1.5, 2.2], [0.1, 1.72, 3.0], [0, 1.12, -2.3], 50, [0, 1.0, -2.2]), [P('hub', -0.55, { expr: 'scream', arms: 'up' }, -1.2), P('wife', 0.55, { expr: 'scream', arms: 'up' }, -1.2)], { act: (t) => { monster(t, 0, 0, -2.5, 1.12 + 0.1 * pop(t, 9.2, 0.3), { open: 1, look: [0, -0.5] }); show('n81d', 0, 2.3, -2.0, 0.86 + 0.14 * pop(t, 9.2, 0.3), 0.04 * Math.sin(t * 3)); falling(t, 'bill', 7.0, { n: 84, z: -1.8, d: 2.6 }); }, dark: 1, red: () => 1, shakeS: 0.5, noSofa: true, noPics: true }),
  // ================= BUILD
  // "We've been married for two years,"  - the photos on the wall
  S(9.98, 'liv', 'push', mv([-0.44, 1.56, -0.95], [0.38, 1.6, -1.15], [-0.36, 1.5, -3.35], 43, [-0.1, 1.62, -3.35], 0.004, [0.42, 1.52, -3.35]), [], {}),
  // "and until recently, we had mostly kept our"
  S(11.3, 'spl', 'pull', mv([0.12, 1.42, 1.7], [-0.04, 1.32, 1.2], [0, 1.12, -2.1], 47, [0, 1.1, -1.95]), [P('hubL', -0.52, { expr: 'grin', gaze: -0.6, arms: 'glass', prop: 'cash', bob }), P('wifeL', 0.52, { expr: 'grin', gaze: 0.6, arms: 'glass', prop: 'cash', bob })], { act: (t) => { show('pigA', -1.0, 0.63, -2.35, 1.2, 0.3); show('pigB', 1.0, 0.63, -2.35, 1.2, -0.3); show('brick', 0, -1.85, 0, 1); } }),
  // "finances separate."  - the wall goes up
  S(12.96, 'spl', 'pull', mv([-0.1, 1.72, 1.5], [0.05, 1.86, 2.0], [0, 0.98, -2.0], 47, [0, 1.1, -1.95]), [P('hubL', -0.55, (tl, t) => ({ expr: t > 13.3 ? 'smug' : 'neutral', gaze: 0, arms: t > 13.3 ? 'cross' : 'down' })), P('wifeL', 0.55, (tl, t) => ({ expr: t > 13.3 ? 'smug' : 'neutral', gaze: 0, arms: t > 13.3 ? 'cross' : 'down' }))], { act: (t) => { show('pigA', -1.0, 0.63, -2.35, 1.2, 0.3); show('pigB', 1.0, 0.63, -2.35, 1.2, -0.3); show('brick', 0, -1.85 * (1 - backOut(seg(t, 13.05, 13.4), 1.1)), 0, 1); } }),
  // "I knew we both had expenses,"
  S(13.86, 'spl', 'whip -1', on(-0.95, -1.8, HA, 2.3, 1.85, 0.1, 37), [P('hubL', -0.95, (tl, t) => ({ expr: 'smug', gaze: 0.4, talk, arms: 'shrug' }), -1.8)], { act: (t) => { show('brick', 0, 0, 0, 1); show('pigA', -1.5, 0.0, -2.2, 1.3, 0.4); } }),
  // "but I had no idea how much"  - he doesn't look behind him
  S(15.06, 'spl', 'pull', mv([-1.02, 1.32, 0.5], [-0.98, 1.4, 0.95], [-0.95, 1.12, -1.9], 44, [-0.95, 1.1, -1.7]), [P('hubL', -0.95, (tl, t) => ({ expr: t < 16.1 ? 'grin' : 'awkward', gaze: t < 16.1 ? 0 : 0.8, talk, arms: 'hips' }), -1.55)], { act: (t) => { show('brick', 0, 0, 0, 1); cardTower(-0.95, -2.45, 0.1 + 0.4 * seg(t, 15.2, 16.6)); } }),
  // "credit card debt had accumulated,"
  S(16.56, 'spl', 'pull', mv([-0.62, 1.12, 1.25], [-0.75, 1.3, 1.65], [-0.9, 1.22, -2.1], 49, [-0.95, 1.2, -2.1]), [P('hubL', -1.0, (tl, t) => ({ expr: t < 17.2 ? 'full0' : 'shock', gaze: 0.9, gazeY: -1, arms: t < 17.2 ? 'down' : 'cheeks', sweat: true }), -1.5)], { act: (t) => { show('brick', 0, 0, 0, 1); cardTower(-0.95, -2.5, 0.5 + 0.5 * seg(t, 16.6, 17.4), 1.08); falling(t, 'card', 16.4, { n: 40, x: -0.95, w: 1.7, z: -2.0, d: 1.0, spread: 1.0 }); }, shakeS: 0.25 }),
  // "so I finally convinced my wife"
  S(18.0, 'kit', 'pull', mv([-0.14, 1.32, 0.95], [0.04, 1.24, 0.58], [0.02, 1.05, Z0], 42, [0, 1.1, Z0]), [K('hub', -0.36, (tl, t) => ({ expr: 'awkward', gaze: 0.9, talk, arms: 'clap', sweat: true })), K('wife', 0.36, (tl, t) => ({ expr: t < 19.0 ? 'bored' : 'squint', gaze: -0.5, arms: 'cross' }), 0.05)], { act: () => desk({}) }),
  // "to sit down"
  S(19.3, 'kit', 'push', on(0.36, Z0, HA - 0.02, 2.0, 1.55, 0.06, 36), [K('wife', 0.36, (tl, t) => ({ expr: t < 19.72 ? 'bored' : 'tired', gaze: -0.3, arms: 'cross' }), (tl, t) => 0.05 - 0.2 * backOut(seg(t, 19.5, 19.74)))], { act: () => desk({ lap: false }) }),
  // "and create a proper budget."  - pencil on paper
  S(19.9, 'kit', 'push', mv([-0.06, 1.86, -0.66], [0.03, 1.74, -0.8], [0, 0.76, -1.17], 40, [0, 0.79, -1.25], 0.003), [], { act: (t) => { show('note', 0, TY, -1.25, 1); noteBudget(seg(t, 19.95, 21.2)); const k = seg(t, 19.95, 21.2), r = Math.min(5, Math.floor(k * 6)), u = k * 6 - r; show('pen', -0.12 + 0.24 * u, TY + 0.026 + 0.004 * Math.abs(Math.sin(t * 40)), -1.37 + r * 0.056, 1).rotation.set(0.35, 0, -0.35); show('calc', 0.42, TY, -1.2, 0.8, -0.15); show('mug', -0.42, TY, -1.42, 1); }, macro: 1 }),
  // "Our combined monthly take-home income was"  - two pay packets meet
  S(21.24, 'kit', 'pull', mv([0.12, 1.34, 0.85], [-0.02, 1.24, 0.45], [0, 1.0, Z0], 43, [0, 1.1, Z0]), [K('hub', -0.35, (tl, t) => ({ expr: 'grin', gaze: 0.6, gazeY: 0.6, talk: t > 21.4, arms: 'clap' })), K('wife', 0.35, (tl, t) => ({ expr: 'grin', gaze: -0.6, gazeY: 0.6, arms: 'clap' }))], { act: (t) => { desk({ lap: false, piles: false }); const k = easeOut(seg(t, 21.45, 21.95)); show('cashS', -0.62 + 0.46 * k, TY, -1.24, 1.0, 0.3); show('cashS2', 0.62 - 0.46 * k, TY, -1.24, 1.0, -0.25); } }),
  // "$9,283."  - the calculator says it
  S(22.7, 'kit', 'push', mv([0.05, 1.68, -0.62], [-0.01, 1.54, -0.8], [0, 0.78, -1.22], 40, [0, 0.79, -1.28], 0.003), [], { act: (t) => { show('calc', 0, TY, -1.25, 1.25, 0); const D = [['9', 22.86], ['2', 23.2], ['8', 23.48], ['3', 23.76]], n = D.filter((d) => t >= d[1]).length; calcShow(['$0', '$9', '$92', '$928', '$9,283'][n]); press(t, D); show('cashS', -0.34, TY, -1.25, 1.2, 1.2); show('cashS2', 0.34, TY, -1.3, 1.2, -1.2); }, macro: 1 }),
  // "That sounds like a pretty comfortable amount of money,"
  S(24.66, 'liv', 'pull', mv([0.14, 1.22, 0.9], [-0.04, 1.2, 0.55], [0, 1.12, -2.1], 45, [0, 1.1, -2.0]), [P('hubL', -0.34, (tl, t) => ({ expr: 'grin', gaze: 0, talk, arms: 'glass', prop: 'cash', shades: t > 25.3 ? Math.max(0.01, backOut(seg(t, 25.3, 25.55))) : 0 }), -2.0), P('wifeL', 0.34, (tl, t) => ({ expr: 'laugh', arms: 'up', bob, shades: t > 25.45 ? Math.max(0.01, backOut(seg(t, 25.45, 25.7))) : 0 }), -2.0)], { act: (t) => { show('cash', 0, 0, -1.45, 1.9); num('n9283', t, 24.75, 0, 1.92, -2.05, 0.88); falling(t, 'cash', 23.2, { n: 60, z: -2.2 }); }, noPics: true }),
  // "right?"  - and the look to camera
  S(26.16, 'liv', 'push', on(-0.05, -2.0, HA + 0.02, 1.85, 1.35, 0.05, 35, 0.0), [P('hubL', -0.05, (tl, t) => ({ expr: t < 26.55 ? 'grin' : 'awkward', gaze: t < 26.55 ? 0 : 0.6, talk: t < 26.6, arms: 'glass', prop: 'cash', shades: 1, shadesY: 66 * smooth(seg(t, 26.3, 26.5)) }), -2.0)], { act: (t) => falling(t, 'cash', 23.2, { n: 24, z: -2.7, d: 0.8 }) }),
  // "Well, apparently, we had managed to turn"
  S(26.84, 'liv', 'pull', mv([-0.12, 1.42, 1.75], [0.05, 1.32, 1.3], [0, 0.98, -1.9], 46, [0, 1.0, -1.9]), [P('hubL', -0.62, (tl, t) => ({ expr: 'awkward', gaze: 0.6, gazeY: 0.6, talk, arms: 'point' }), -1.9), P('wifeL', 0.62, (tl, t) => ({ expr: 'confused', gaze: -0.6, gazeY: 0.6, arms: 'hips' }), -1.9)], { act: (t) => { show('cash', 0, 0, -1.9, 2.3 * (1 + 0.05 * Math.sin(t * 9) * seg(t, 27.3, 28.4))); num('n9283', t, 26.5, 0, 1.72, -2.2, 0.68); }, noSofa: true, noPics: true }),
  // "that income into a"  - the pile starts to shake
  S(28.7, 'liv', 'push', mv([0.06, 0.95, 0.15], [-0.02, 0.8, -0.15], [0, 0.42, -1.9], 46, [0, 0.4, -1.9]), [], { act: (t) => { const k = seg(t, 28.8, 29.66); show('cash', 0.03 * k * Math.sin(t * 60), 0, -1.9, 2.3 * (1 + 0.12 * k * Math.sin(t * 34)), 0.05 * k * Math.sin(t * 47)); }, red: (t) => seg(t, 28.9, 29.66), noSofa: true, shakeS: 0.4 }),
  // "financial disaster."  - it was the debt all along
  S(29.66, 'liv', 'zoom', mv([0.0, 0.98, 1.0], [0.04, 1.16, 1.5], [0, 1.0, -2.0], 48, [0, 1.0, -1.9]), [P('hubL', -0.86, { expr: 'scream', arms: 'up' }, -2.2), P('wifeL', 0.86, { expr: 'scream', arms: 'up' }, -2.2)], { act: (t) => { monster(t, 0, 0, -1.95, 1.0 * (0.5 + 0.5 * pop(t, 29.66, 0.3)), { open: 1, look: [0, 0] }); falling(t, 'cash', 29.66, { burst: true, y: 0.5, z: -1.7, n: 70 }); }, dark: 0.6, red: () => 0.8, noSofa: true, shakeS: 0.8 }),
  // ---- "We owed money on"  "credit cards, student loans, a car loan, and even taxes."  - one move along the four of them
  S(30.96, 'hal', 'pull', mv([0, 1.36, 0.45], [0.04, 1.3, 0.05], [0, 1.12, -2.2], 44, [0, 1.1, -2.2], 0.005), [P('hubL', -1.36, (tl, t) => ({ expr: 'awkward', gaze: 0.8, talk, arms: 'point', sweat: true }), -2.1), P('wifeL', -1.98, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'cover' }), -2.2)], { pan: (t) => step(t, [[0, -1.67], [31.4, HX4[0]], [32.3, HX4[1]], [33.02, HX4[2]], [33.86, HX4[3]]]), act: (t) => { [31.62, 32.48, 33.2, 34.06].forEach((a, i) => { const k = pop(t, a, 0.28); show('d' + i, HX4[i], 0.75, -2.2, 1.12 * k, 0.5 * Math.sin(t * 1.3 + i) * 0.5); show('p' + i, HX4[i], 1.76, -2.05, 0.82 * k); }); } }),
  // "Our minimum monthly debt payments alone"  - feeding time
  S(34.94, 'liv', 'pull', mv([-0.14, 1.34, 2.15], [0.0, 1.28, 1.8], [-0.04, 0.98, -2.1], 46, [0.1, 1.0, -2.0]), [P('hubL', -0.66, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'give' }), -1.85)], { act: (t) => { const c = [35.35, 35.95], op = Math.max(...c.map((a) => clamp(1 - Math.abs(t - a + 0.12) / 0.22))); monster(t, 0.36, 0, -2.2, 0.96, { open: 0.25 + 0.75 * op, look: [-0.6, -0.3], sq: 0.05 * Math.max(...c.map((a) => spring(t, a, 5, 9))), arm: 0.35 }); c.forEach((a, i) => { const q = seg(t, a - 0.45, a); if (q > 0 && q < 1) show(i ? 'cashS2' : 'cashS', lerp(-0.42, 0.34, q), 0.85 + 0.5 * Math.sin(q * Math.PI) - 0.28 * q, lerp(-1.7, -1.72, q), 1.1, q * 4, q * 3); }); }, noSofa: true }),
  // "were almost $2,000."
  S(36.5, 'liv', 'push', mv([0.1, 1.3, 1.65], [-0.02, 1.24, 1.25], [0, 1.16, -2.0], 45, [0, 1.1, -2.0]), [], { act: (t) => { monster(t, 0, 0, -2.2, 1.0, { open: t > 37.2 ? 0.9 : 0.4, look: [0, t > 37.0 ? -0.7 : 0], sq: 0.06 * spring(t, 37.2, 4, 6), arm: 0.9 }); num('n2000', t, 36.98, 0, 1.9, -1.8, 0.86); falling(t, 'cash', 37.2, { burst: true, y: 0.9, z: -1.9, n: 34 }); }, noSofa: true, noPics: true }),
  // "But the biggest shock came"
  S(38.32, 'kit', 'pull', on(-0.05, Z0, HA - 0.1, 2.25, 1.7, 0.1, 36), [K('hub', -0.05, (tl, t) => ({ expr: t < 38.95 ? 'confused' : 'shock', gazeY: 0.9, gaze: 0, arms: t < 38.95 ? 'hold' : 'cheeks', prop: t < 38.95 ? 'bill' : null }))], { act: () => desk({ lap: false }) }),
  // "when we looked at our everyday spending."  - the receipt rolls out to our feet
  S(39.4, 'kit', 'pull', mv([-0.16, 1.62, 1.5], [0.04, 1.5, 1.9], [0, 0.8, -1.3], 48, [0, 0.9, -1.6]), [K('hub', -0.4, { expr: 'shock', gazeY: 1, gaze: 0.5, arms: 'cheeks', sweat: true }), K('wife', 0.4, { expr: 'shock', gazeY: 1, gaze: -0.5, arms: 'cover' })], { act: (t) => { desk({ lap: false, piles: false }); receipt(0.12 + 0.88 * easeInOut(seg(t, 39.6, 40.7))); } }),
  // "We were spending around $1,200"
  S(41.0, 'mkt', 'pull', mv([0.14, 1.4, 1.25], [-0.03, 1.32, 0.9], [0, 1.1, -1.9], 46, [0, 1.1, -1.8]), [P('hubM', -0.4, (tl, t) => ({ expr: 'laugh', gaze: 0.4, gazeY: 0.5, arms: 'up', bob })), P('wifeM', 0.4, (tl, t) => ({ expr: 'grin', gaze: -0.4, gazeY: 0.5, arms: 'up', bob }))], { act: (t) => { show('cart', 0, 0, -1.4, 1); fillCart(t, 40.7, 0.1, 0, -1.4); num('n1200', t, 41.66, 0, 1.94, -2.0, 0.84); } }),
  // "a month on food,"
  S(42.76, 'mkt', 'push', mv([-0.3, 1.5, 0.2], [-0.06, 1.38, -0.05], [0, 0.82, -1.45], 45, [0, 0.8, -1.4], 0.004), [P('hubM', -0.42, { expr: 'grin', gaze: 0.6, gazeY: 1, arms: 'clap' }), P('wifeM', 0.42, { expr: 'laugh', gaze: -0.6, gazeY: 1, arms: 'clap' })], { act: (t) => { show('cart', 0, 0, -1.4, 1, 0, 0.02 * Math.sin(t * 13)); fillCart(t, 40.7, 0.1, 0, -1.4); } }),
  // "had hundreds in personal expenses,"  - parcels, for both of them
  S(43.92, 'liv', 'pull', mv([-0.14, 1.42, 1.5], [0.05, 1.32, 1.1], [0, 1.02, -1.9], 46, [0, 1.05, -1.9]), [P('hubL', -0.4, (tl, t) => ({ expr: t < 45.1 ? 'laugh' : 'awkward', gaze: 0.4, arms: t < 45.1 ? 'up' : 'shrug', bob: t < 45.1 })), P('wifeL', 0.4, (tl, t) => ({ expr: t < 45.2 ? 'laugh' : 'awkward', gaze: -0.4, arms: t < 45.2 ? 'up' : 'shrug', bob: t < 45.2 }))], { act: (t) => { const Q = [[-0.78, 0, -1.5], [0.8, 0, -1.55], [-0.2, 0, -1.3], [0.36, 0, -1.28], [-0.76, 1, -1.5], [0.8, 1, -1.55], [0.08, 1, -1.32], [-0.8, 2, -1.5], [0.8, 2, -1.55]], b = [0, 1, 2, 3, 4, 5, 6, 7, 8]; b.forEach((i) => { const [x, lv, z] = Q[i], q = clamp((t - 43.95 - i * 0.14) / 0.26); if (q <= 0) return; let y = 0; for (let j = 0; j < i; j++) if (Q[j][0] === x || (i === 6 && j === 3)) y += boxes[j].h0; show('box' + i, x, y + 2.4 * (1 - q * q), z, 1, 0.3 * (hash(i) - 0.5)); void lv; }); }, noSofa: true }),
  // "and had already spent more than $1,000"
  S(45.66, 'rest', 'pull', mv([0.14, 1.38, 1.05], [-0.03, 1.3, 0.7], [0, 1.1, Z0], 44, [0, 1.1, Z0]), [K('hubR', -0.35, (tl, t) => ({ expr: t < 46.7 ? 'grin' : 'full', gaze: 0.4, arms: 'mug', prop: 'fork', bob })), K('wifeR', 0.35, (tl, t) => ({ expr: 'laugh', gaze: -0.4, arms: 'glass', prop: 'juice', bob }))], { act: (t) => { feast(t, 45.5, 0.12); num('n1000', t, 46.6, 0, 1.86, -2.0, 0.84); } }),
  // "eating at restaurants"
  S(47.36, 'din', 'push', mv([-0.1, 1.24, 0.35], [0.05, 1.2, 0.05], [0, 0.99, Z0], 44, [0, 1.1, Z0]), [K('hubM', -0.34, { expr: 'full', gaze: 0.4, arms: 'mug', prop: 'burger', bob }), K('wifeM', 0.34, { expr: 'full', gaze: -0.4, arms: 'mug', prop: 'burger', bob })], { act: (t) => { feast(t, 45, 0.02); } }),
  // "in less than three weeks."
  S(48.36, 'din', 'pull', mv([-0.14, 1.46, 0.75], [0.05, 1.4, 0.4], [0, 1.3, -1.6], 44, [0, 1.42, -1.6], 0.004), [], { act: (t) => { show('cal', 0, 1.5, -1.6, 0.86, 0.05 * Math.sin(t * 2)); drawCal(Math.min(19, Math.max(3, Math.floor((t - 48.36) / 0.055)))); } }),
  // "We also had savings and investments,"  - very small, very proud
  S(49.68, 'spl', 'pull', mv([-0.12, 1.32, 1.0], [0.04, 1.24, 0.62], [0, 1.02, Z0], 43, [0, 1.1, Z0]), [P('hubL', -0.36, (tl, t) => ({ expr: 'grin', gaze: 0.6, gazeY: 0.5, arms: 'serve', talk })), P('wifeL', 0.36, (tl, t) => ({ expr: 'grin', gaze: -0.6, gazeY: 0.5, arms: 'serve' }))], { act: (t) => { const j = Math.abs(Math.sin(t * 7)) * 0.03; show('pigA', -0.36, 0.77 + j, -1.66, 0.8, 0.3); show('pigB', 0.36, 0.77 + 0.03 - j, -1.66, 0.8, -0.3); [50.2, 50.5, 50.8, 51.05].forEach((a, i) => { const q = seg(t, a - 0.35, a); if (q > 0 && q < 1) { const g = i ? (i === 1 ? 'coin2' : i === 2 ? 'coin3' : 'coin4') : 'coin'; show(g, i % 2 ? 0.36 : -0.36, 1.65 - 0.62 * q * q, -1.6, 1, t * 9); } }); } }),
  // "but clearly, we weren't managing"  - the debt sits between them, eating the savings
  S(51.36, 'liv', 'push', mv([0.14, 1.3, 1.35], [-0.03, 1.22, 0.95], [0, 1.0, -2.3], 46, [0, 1.0, -2.3]), [P('hubL', -0.7, (tl, t) => ({ expr: 'tired', gaze: 0.7, arms: 'hold' }), -1.95, -0.1), P('wifeL', 0.7, (tl, t) => ({ expr: 'bored', gaze: -0.7, arms: 'cross' }), -1.95, -0.1)], { act: (t) => { monster(t, 0, 0.3, -2.4, 0.74, { open: 0.4 + 0.5 * Math.abs(Math.sin(t * 8)), look: [0.4 * Math.sin(t * 2), 0.3], arm: 0.45 }); show('pigA', -0.36, 1.0, -2.1, 0.62, 0.3, 0.2 * Math.sin(t * 16)); show('pigB', 0.36, 1.0, -2.1, 0.62, -0.3, -0.2 * Math.sin(t * 16 + 1)); } }),
  // "our money properly."
  S(52.5, 'liv', 'push', mv([0.05, 1.12, -0.4], [-0.02, 1.08, -0.75], [0, 0.94, -2.4], 42, [0, 0.95, -2.3]), [P('hubL', -0.7, { expr: 'tired', gaze: 0.7, arms: 'hold' }, -1.95, -0.1), P('wifeL', 0.7, { expr: 'bored', gaze: -0.7, arms: 'cross' }, -1.95, -0.1)], { act: (t) => { monster(t, 0, 0.3, -2.4, 0.74, { open: 0.5 + 0.5 * Math.abs(Math.sin(t * 11)), look: [0, 0.5], arm: 0.45, sq: 0.05 * spring(t, 52.7, 5, 6) }); falling(t, 'cash', 52.5, { burst: true, y: 1.0, z: -2.0, n: 22 }); } }),
  // "People couldn't understand"
  S(53.36, 'sq', 'pull', mv([-0.3, 1.42, 1.55], [0.1, 1.36, 1.2], [0, 1.2, -2.0], 47, [0, 1.15, -2.0]), [P('c1', -0.66, { expr: 'shock', gaze: 0.5, arms: 'cover' }, -1.9), P('c3', 0.0, { expr: 'confused', gaze: 0, arms: 'shrug', bob }, -2.1), P('c6', 0.66, { expr: 'squint', gaze: -0.5, arms: 'cross' }, -1.9), P('c2', -1.05, { expr: 'shock', gaze: 0.5, arms: 'cheeks' }, -2.7), P('c4', 0.36, { expr: 'shock', gaze: 0, arms: 'cover' }, -2.8), P('c5', 1.1, { expr: 'confused', gaze: -0.5, arms: 'shrug' }, -2.7)], { act: (t) => { num('b0', t, 53.7, -0.44, 1.98, -1.75, 0.76); num('b1', t, 54.0, 0.52, 1.88, -1.7, 0.62); } }),
  // "how two adults earning that much money"
  S(54.52, 'sq', 'whip 1', mv([-0.12, 1.32, 1.05], [0.04, 1.26, 0.7], [0, 1.06, Z0], 43, [0, 1.1, Z0]), [P('hubL', -0.35, (tl, t) => ({ expr: 'awkward', gaze: t % 0.9 < 0.45 ? 0.8 : -0.8, arms: 'shrug', sweat: true })), P('wifeL', 0.35, (tl, t) => ({ expr: 'awkward', gaze: t % 1.1 < 0.5 ? -0.8 : 0.8, arms: 'hold' }))], { act: (t) => num('b2', t, 55.1, 0.0, 1.92, -1.85, 0.98) }),
  // "had managed to accumulate so much debt"  - look up
  S(56.02, 'sq', 'pull', mv([0.1, 1.05, 1.75], [-0.04, 1.2, 2.2], [0, 1.24, -2.3], 49, [0, 1.2, -2.2]), [P('hubL', -0.52, (tl, t) => ({ expr: 'awkward', gaze: 0.5, gazeY: -1, arms: 'cover', sweat: true }), -1.3), P('wifeL', 0.52, (tl, t) => ({ expr: 'awkward', gaze: -0.5, gazeY: -1, arms: 'cover' }), -1.3), P('c2', -1.3, { expr: 'shock', arms: 'cheeks', gaze: 1 }, -2.0), P('c6', 1.3, { expr: 'shock', arms: 'cheeks', gaze: -1 }, -2.0)], { act: (t) => { monster(t, 0, -1.8 * (1 - easeOut(seg(t, 56.1, 56.8))), -2.6, 1.15 + 0.1 * seg(t, 56.8, 57.9), { open: 0.9, look: [0.5 * Math.sin(t * 3), -0.6] }); num('b4', t, 57.3, 0.42, 2.12, -1.9, 0.8); }, shakeS: 0.25 }),
  // "while still spending hundreds"
  S(57.96, 'liv', 'pull', mv([-0.16, 1.42, 2.4], [0.05, 1.36, 2.0], [0, 1.0, -2.0], 48, [0, 1.05, -2.0]), [P('hubL', -0.34, (tl, t) => ({ expr: 'laugh', gaze: -0.4, arms: 'dance', bob, hat: 1 }), -1.75), P('wifeL', 0.36, (tl, t) => ({ expr: 'laugh', gaze: 0.4, arms: 'up', bob, shades: 1 }), -1.75)], { act: (t) => { show('junk', 0, 0, 0, 1); }, noSofa: true, conf: 58.0 }),
  // "on unnecessary things."
  S(59.16, 'liv', 'push', on(-0.2, -1.75, HA + 0.02, 2.5, 2.05, 0.08, 38), [P('hubL', -0.32, (tl, t) => ({ expr: t < 59.75 ? 'laugh' : 'full0', gaze: 0, arms: t < 59.75 ? 'dance' : 'down', bob: t < 59.75, hat: 1 }), -1.75), P('wifeL', 0.38, (tl, t) => ({ expr: t < 59.75 ? 'laugh' : 'neutral', arms: t < 59.75 ? 'up' : 'down', shades: 1, shadesY: 60 * smooth(seg(t, 59.8, 60.0)) }), -2.05)], { act: () => show('junk', 0, 0, 0, 1), noSofa: true, conf: 58.0 }),
  // ================= EXPLANATION
  // "But one detail"  - quiet; one light comes on
  S(60.52, 'kit', 'push', on(0, Z0, HA - 0.12, 2.3, 1.75, 0.08, 36), [K('hub', 0, (tl, t) => ({ expr: t < 61.35 ? 'squint' : 'shock', gazeY: t < 61.35 ? 1 : -0.6, arms: t < 61.35 ? 'eat' : 'raise', prop: t < 61.35 ? null : 'pencil' }))], { act: (t) => { desk({ lap: false }); num('bulb', t, 61.32, 0.23, 1.46, -1.9, 0.85); } }),
  // "actually did the math."
  S(61.72, 'kit', 'push', mv([-0.06, 1.66, -0.64], [0.02, 1.52, -0.8], [0, 0.78, -1.22], 40, [0, 0.79, -1.28], 0.003), [], { act: (t) => { show('calc', 0, TY, -1.25, 1.25, 0); const D = [['8', 61.8], ['1', 61.92], ['−', 62.04], ['=', 62.2]]; (t < 62.2 ? calcShow('$81,000') : calcShow('IT WORKS!', '#0a7a30', 102)); press(t, D); show('note', -0.46, TY, -1.3, 0.8, 0.2); noteCut(0); show('mug', 0.38, TY, -1.42, 1); }, macro: 1, stars: [0, 0.95, -1.36, 62.2], starS: 0.4 }),
  // "We noticed that if we changed our"
  S(62.74, 'kit', 'pull', mv([0.1, 1.28, 0.8], [-0.03, 1.22, 0.4], [0, 1.02, Z0], 42, [0, 1.1, Z0]), [K('hub', -0.34, (tl, t) => ({ expr: 'grin', gaze: 0.7, talk, arms: 'raise', prop: 'pencil' })), K('wife', 0.34, (tl, t) => ({ expr: t < 63.4 ? 'confused' : 'grin', gaze: -0.6, arms: t < 63.4 ? 'eat' : 'clap' }))], { act: () => desk({ lap: false }) }),
  // "spending habits,"
  S(63.7, 'kit', 'push', mv([-0.05, 1.86, -0.66], [0.03, 1.76, -0.8], [0, 0.76, -1.17], 40, [0, 0.79, -1.25], 0.003), [], { act: (t) => { show('note', 0, TY, -1.25, 1); const k = seg(t, 63.76, 64.62); noteCut(k); const r = Math.min(2, Math.floor(k * 3.6)), u = clamp(k * 3.6 - r); show('pen', -0.15 + 0.33 * u, TY + 0.026, -1.36 + r * 0.075, 1).rotation.set(0.35, 0, -0.35); show('mug', -0.42, TY, -1.42, 1); show('calc', 0.42, TY, -1.2, 0.8, -0.15); }, macro: 1 }),
  // "we could potentially become completely debt-free"  - the road
  S(64.8, 'rd', 'pull', mv([-0.16, 1.3, 1.9], [0.06, 1.42, 1.5], [0, 1.02, -1.6], 47, [0, 1.05, -1.2]), [P('hubL', -0.62, (tl, t) => ({ expr: 'grin', gaze: 0.5, talk, arms: t > 65.6 ? 'up' : 'point' }), -0.95), P('wifeL', 0.62, (tl, t) => ({ expr: 'grin', gaze: -0.5, arms: t > 65.6 ? 'up' : 'clap', bob }), -0.95)], { act: (t) => { monster(t, 0, 0, -2.5, 1.0, { open: 0.3, look: [0, -0.6], mad: t > 65.6 ? -1 : 1, arm: t > 65.6 ? 0.1 : 0.9 }); num('nfree', t, 65.6, 0, 1.9, -1.4, 0.8); } }),
  // "in around 23 months,"  - every month it gets smaller
  S(66.5, 'rd', 'push', mv([0.1, 1.25, 0.9], [0.0, 1.15, -7.7], [0, 0.7, -2.2], 50, [0, 0.8, -2.2], 0.004, [0, 0.98, -11.0]), [P('hubL', -0.42, { expr: 'laugh', arms: 'up', bob }, -10.35), P('wifeL', 0.42, { expr: 'laugh', arms: 'up', bob }, -10.35)], { act: (t) => { const k = seg(t, 66.5, 67.66), m = Math.min(21, 1.6 + 20.4 * k), i = Math.floor(m), f = m - i, p = RD(i).lerp(RD(i + 1), f); monster(t, p.x * (1 - k * 0.3), 0.07 + 0.2 * Math.abs(Math.sin(k * 6 * Math.PI)) * (1 - 0.6 * k), p.z, lerp(1.0, 0.13, k), { mad: -1, look: [0, -0.4], arm: 0.6 }); num('n23', t, 66.95, 0, 1.92, -10.2, 1.12); }, conf23: 67.5 }),
  // ================= PAYOFF
  // "and suddenly, our $81,000 disaster"  - it shrinks in front of them
  S(68.0, 'liv', 'pull', mv([0.14, 1.34, 1.45], [-0.03, 1.22, 1.0], [0, 0.98, -1.8], 46, [0, 1.0, -1.8]), [P('hubL', -0.64, (tl, t) => ({ expr: t < 69.6 ? 'squint' : 'grin', gaze: 0.7, gazeY: 0.5, arms: 'hips' }), -1.7), P('wifeL', 0.64, (tl, t) => ({ expr: t < 69.6 ? 'squint' : 'laugh', gaze: -0.7, gazeY: 0.5, arms: t < 69.6 ? 'cross' : 'clap' }), -1.7)], { act: (t) => { const k = smooth(seg(t, 68.95, 70.0)), s = lerp(0.84, 0.24, k) + 0.02 * Math.sin(t * 26) * seg(t, 68.9, 69.1) * (1 - k); monster(t, 0, 0, -1.9, s, { mad: t < 69.0 ? 1 : -1, open: 0.5, look: [0, -0.5 * k], arm: 0.8 - 0.4 * k }); show('n81', 0, lerp(1.86, 0.66, k), -1.75, lerp(0.74, 0.3, k) * pop(t, 68.7, 0.24), 0.05 * Math.sin(t * 2)); }, noSofa: true, noPics: true }),
  // "didn't seem impossible to fix."
  S(70.12, 'liv', 'push', mv([0.12, 1.0, 0.5], [0.0, 1.14, 0.3], [0, 0.84, -1.7], 44, [0, 0.9, -1.7], 0.005, [0, 0.96, -1.8]), [P('hubL', -0.42, (tl, t) => ({ expr: t > 71.1 ? 'grin' : 'laugh', gaze: t > 71.1 ? 0 : 0.6, gazeY: t > 71.1 ? 0 : 1, arms: t > 71.1 ? 'guns' : 'hips' })), P('wifeL', 0.42, (tl, t) => ({ expr: 'laugh', gaze: -0.4, arms: t > 71.1 ? 'up' : 'clap', bob: t > 71.1 }))], { act: (t) => { show('stool', 0, 0, -1.6); monster(t, 0, 0.655 + 0.04 * Math.abs(Math.sin(t * 9)), -1.6, 0.25, { mad: -1, look: [0.6 * Math.sin(t * 5), 0.6], arm: 0.9, wob: 2 }); }, noSofa: true, conf: 70.95, stars: [0, 1.15, -1.7, 71.1] }),
];
export const total = 72.4;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || s.pan || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.58) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'day'; });
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.at) s = x; return s; };

// ---------- transitions: designed into the camera. Whips only where the story turns sideways, punch-ins only on the 3 big beats ----------
// a shot can name its own way in with `tr`; otherwise kindOf picks it from where the camera has to go
// No hard cuts: every cut is a camera move that carries you into the next shot (owner's rule: "every transition sends you somewhere").
//  push  - next shot is closer / same subject: fly forward through the cut and keep going
//  pull  - next shot is wider: fly back through the cut and land in the wide
//  whip  - next shot is the other person / another part of the room: whip toward where it is (the couple left, the bride right)
//  zoom  - the 3 big punch-ins (`tr: ['zoom']` on the shot)
export const T_OUT = 0.2, T_IN = 0.25, W_OUT = 0.12, W_IN = 0.15;
const camDist = (c, p) => c[p].distanceTo(c.look);
function kindOf(s, n) {
  if (n.tr) return n.tr;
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
  if (!next && ts > total - T_OUT) { const f = seg(ts, total - T_OUT, total), e = f * f; o.push = 0.2 * camDist(s.cam, 'b') * e; o.fov = 1 - 0.1 * e; o.zoom = 0.04 * e; }   // the end flies on into frame 1
  const macro = !!s.macro;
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


// ---------- props for the shot ----------
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  for (const k in DYN) DYN[k].visible = false; for (const m of air) m.visible = false;
  sofaG.visible = !s.noSofa; wallG.visible = !s.noPics; SETS.mkt.g.getObjectByName('mktSign').visible = s.at !== 41.0;
  if (s.act) s.act(t);
  confetti.forEach((m, i) => { const at = s.conf ?? s.conf23, zz = s.conf23 !== undefined ? -8.2 : 0, q = at !== undefined ? t - at - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), zz - 2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1, k0 = s.starS ?? 1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = k0 * (0.28 + 0.34 * easeOut(clamp(q / 0.6))); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(k0 * Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  for (const m of puffs) m.visible = false; for (const m of qMarks) m.visible = false;
}

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0), keyP = V(0, 0, 0);
const focusV = V(0, 0, 0);
const posed = {};
function pose(t, s) {
  const tl = t - s.t0, u = clamp(tl / s.dur);
  for (const p of Object.values(people)) p.g.visible = false;
  for (const k in posed) delete posed[k];
  for (const [id, x, z, ps, y = 0] of s.cast) {
    const p = people[id], st = R(ps, tl, t) || {}; if (st.hide) continue;
    p.g.visible = true; p.g.position.set(R(x, tl, t), R(y, tl, t), R(z, tl, t)); p.g.scale.setScalar(st.pop ?? 1);
    p.shadow.visible = !p.ghost && p.g.position.y < 0.1; posed[id] = st;
  }
  dress(s, t);
  const E = SETS[s.set], red = s.red ? s.red(t) : 0, dark = Math.max(s.dark ?? 0, 0.45 * red), dim = 1 - 0.55 * dark, f = focusV.copy(s.cam.focus), macro = !!s.macro; f.x += s.pan ? s.pan(t) : 0; if (s.set === 'rd') f.z = lerp(f.z, s.cam.lookB ? -10.3 : f.z, u);
  disL.forEach((l, i) => { l.intensity = 5.5 * red; l.color.set(0xff3020); l.position.set((i ? 1 : -1) * 1.5, 0.7, f.z + 0.9); }); livWin.forEach((m) => m.color.setRGB(...(s.dark ? [0.16, 0.14, 0.3] : [0.9, 0.9, 0.9])));
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim;
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * dim; sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (1 - 0.3 * dark);
  return u;
}
function drawPeople(t, s) {
  for (const id in posed) { const p = people[id]; drawChar(p.ctx, CAST[id], { t, blinkSeed: hash(id.length * 3.3 + id.charCodeAt(id.length - 1)) * 5, ...posed[id] }); p.tex.needsUpdate = true; }
}
function shoot(t, s, u, k, n) {
  const p = easeInOut(u) * 0.55 + u * 0.45, c = s.cam;      // never fully at rest at the ends: the cut takes over a moving camera
  eye.copy(c.a).lerp(c.b, p); lookV.copy(c.look); if (c.lookB) lookV.lerp(c.lookB, p);
  if (s.pan) { const px = s.pan(t); eye.x += px; lookV.x += px; }
  const near = s.macro ? 0.25 : eye.distanceTo(c.focus) < 1.0 ? 0.25 : 1; eye.x += 0.004 * Math.sin(t * 1.3) * near; eye.y += 0.003 * Math.sin(t * 1.7 + 1) * near;
  if (s.shakeS) { const e = 0.012 * s.shakeS; eye.x += e * Math.sin(t * 47); eye.y += e * Math.sin(t * 61 + 1); lookV.y += e * 0.7 * Math.sin(t * 53 + 2); }
  const tr = transAt(s, t); camera.fov = c.fov * tr.fov;
  if (tr.push) { const fw = lookV.clone().sub(eye).normalize(); eye.addScaledVector(fw, tr.push); lookV.addScaledVector(fw, tr.push); }
  camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(lookV); if (tr.yaw) camera.rotateY(-tr.yaw);
  camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  if (n === 1) return;
  const F = eye.distanceTo(focusV), a = Math.sqrt(halton(k + 1, 2)) * c.ap, b = halton(k + 1, 3) * Math.PI * 2, lx = Math.cos(b) * a, ly = Math.sin(b) * a;
  right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
  camera.position.addScaledVector(right, lx).addScaledVector(up, ly); camera.updateMatrixWorld();
  const e = camera.projectionMatrix.elements, jx = halton(k + 1, 5) - 0.5, jy = halton(k + 1, 7) - 0.5;
  e[8] += -e[0] * lx / F + 2 * jx / W; e[9] += -e[5] * ly / F + 2 * jy / H;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
function jitterKey(s, k, n) { const j = n > 1 ? 0.3 : 0; key.position.set(keyP.x + (halton(k + 1, 11) - 0.5) * j, keyP.y, keyP.z + (halton(k + 1, 13) - 0.5) * j); }

// ---------- captions: 1-3 words at a time from the real word timings, each word pops in as it is spoken ----------
const KEYWORDS = new Set(['make', 'wife', 'finally', 'combine', 'finances', 'absolutely', 'terrifying', 'debt', 'married', 'years', 'separate', 'expenses', 'idea', 'credit', 'accumulated', 'convinced', 'budget', 'proper', 'combined', 'income', 'comfortable', 'money', 'right', 'apparently', 'managed', 'disaster', 'owed', 'cards', 'student', 'loans', 'car', 'taxes', 'minimum', 'payments', 'biggest', 'shock', 'everyday', 'spending', 'month', 'food', 'hundreds', 'personal', 'restaurants', 'weeks', 'savings', 'investments', 'clearly', 'properly', 'people', 'understand', 'adults', 'earning', 'accumulate', 'unnecessary', 'things', 'detail', 'math', 'noticed', 'changed', 'habits', 'potentially', 'completely', 'debt-free', 'months', 'suddenly', 'impossible', 'fix', 'take-home']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'-]/g, ''); w.hi = w[0][0] === '$' || w[0] === '23' || (!hit && !c.some((q) => q[0][0] === '$' || q[0] === '23') && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
}
const capCanvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), cg = capCanvas.getContext('2d');
const capTex = new THREE.CanvasTexture(capCanvas); capTex.colorSpace = THREE.NoColorSpace;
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

