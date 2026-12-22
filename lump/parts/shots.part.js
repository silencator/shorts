// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const Z0 = -1.95, ZT = -2.28, HS = 1.16;      // standing line, behind a table, head height behind a table
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
// on the exam table: every age sits at the right height
const SY = { k7: 0.27, k10: 0.21, t19: 0.13, me32: 0.12, me35: 0.12, me: 0.12 }, SH = { k7: 1.14, k10: 1.21, t19: 1.28, me32: 1.3, me35: 1.3, me: 1.3 };
const pat = (id, ps, x = EX) => P(id, x, (tl, t) => ({ sit: true, ...R(ps, tl, t) }), Z0, SY[id]);
const tab = (id, ps, x = 0) => P(id, x, ps, ZT, -0.02);      // behind a table
const AGES = ['k7', 'k10', 't19', 'me32', 'me'];
const ages = (t0, step, back, ps) => AGES.map((id, i) => P(id, 0.02, (tl, t) => { const n = Math.min(4, Math.max(0, Math.floor((t - t0) / step))), k = back ? 4 - n : n, q = t0 + n * step; return { hide: k !== i, pop: t < t0 + 0.02 ? 1 : 0.88 + 0.12 * backOut(seg(t, q, q + 0.16)), ...ps[i] }; }, -1.72));
const lumpAt = (ps, x = 0, z = -1.98, y = 0) => P('lump', x, ps, z, y);
const THR = (o = {}) => ({ cozy: true, ...o });

const SHOTS = [
  // ================= HOOK
  // "When I was seven years old,"
  S(0, 'clinA', null, on(EX, Z0, SH.k7 - 0.03, 1.75, 1.2, 0.06, 36), [pat('k7', (tl, t) => ({ eyes: 'shock', mouth: 'open', arms: 'throat', gaze: 0.5 * Math.sin(t * 5), lump: 1.15 }))], { scr: ['age', () => 7] }),
  // "I developed a painful lump in my throat."  - dive in: somebody lives there
  S(1.3, 'throat', 'zoom', mv([-0.1, 1.42, 1.35], [0.06, 1.3, 0.5], [0, 1.2, -2.1], 48, [0, 1.1, Z0]), [lumpAt((tl, t) => ({ expr: t < 2.2 ? 'full0' : 'sly', pop: 0.4 + 0.6 * pop(t, 1.42, 0.35), gaze: t < 2.2 ? -0.6 : 0, arms: t > 2.25 ? 'wave' : 'down' }))], { stars: [0, 1.15, -1.85, 1.5] }),
  // "For the next THIRTY-FIVE years,"  - he grows up in a second and a half
  S(3.18, 'clinB', 'pull', mv([0.0, 1.46, 1.05], [0.03, 1.5, 1.45], [0.02, 1.16, -2.2], 49, [0, 1.2, -1.8]), ages(3.24, 0.31, false, [{ expr: 'sad', arms: 'throat' }, { expr: 'confused', arms: 'feel' }, { eyes: 'bored', mouth: 'bored', arms: 'feel' }, { expr: 'tired', arms: 'throat' }, { eyes: 'bored', mouth: 'sad', arms: 'feel' }]), { tight: true, scr: ['years', (t) => Math.round(35 * smooth(seg(t, 3.24, 4.5)))] }),
  // "nobody could figure out what was wrong with me."
  S(4.86, 'clinB', 'push', mv([-0.12, 1.42, 1.5], [0.06, 1.36, 1.12], [0, 1.26, -2.1], 48, [0, 1.2, Z0]), [P('d1', -0.55, (tl, t) => ({ expr: 'confused', gaze: 1, arms: t > 5.5 ? 'shrug' : 'down' }), -2.0), pat('me', (tl, t) => ({ eyes: 'bored', mouth: 'sad', gaze: 0.9 * Math.sin(t * 4), arms: 'down' }), 0), P('d2', 0.55, (tl, t) => ({ expr: 'confused', gaze: -1, arms: t > 5.25 ? 'shrug' : 'down' }), -2.0)], { tight: true, scr: ['who', () => 0] }),
  // ================= BUILD
  // "It started during a family road trip."
  S(6.66, 'road', 'pull', mv([-0.45, 1.6, 1.75], [0.08, 1.48, 1.05], [0, 1.08, -1.8], 45, [0, 1.1, -2.0]), [P('mom', -0.4, (tl, t) => ({ expr: 'laugh', gaze: 0.4, arms: 'down', bob: true }), -2.12, -0.02), P('dad', 0.4, (tl, t) => ({ expr: 'grin', gaze: -0.4, arms: 'hold', shades: 1, bob: true }), -2.12, -0.06), P('k7', 0, (tl, t) => ({ expr: 'grin', arms: 'both', bob: true, gone: true }), -2.42, 0.46)], { drive: true, tight: true }),
  // "road trip"  - pop
  S(7.76, 'road', 'push', on(0, -2.42, 1.31, 2.0, 1.45, 0.05, 36), [P('mom', -0.44, { expr: 'laugh', gaze: 0, arms: 'down', bob: true }, -2.12, -0.02), P('dad', 0.44, { expr: 'grin', gaze: 0, arms: 'hold', shades: 1, bob: true }, -2.12, -0.06), P('k7', 0, (tl, t) => ({ expr: t < 7.98 ? 'grin' : 'shock', arms: t < 7.98 ? 'both' : 'throat', lump: 1.25 * pop(t, 7.96, 0.3), gone: t < 7.96 }), -2.42, 0.46)], { drive: true }),
  // "My parents eventually took me to a doctor"
  S(8.34, 'clinA', 'pull', mv([-0.14, 1.36, 1.55], [0.06, 1.3, 1.2], [0, 1.14, -2.1], 48, [0, 1.1, Z0]), [P('mom', -0.52, (tl, t) => ({ expr: 'sad', gaze: 0.8, arms: 'cheeks' }), -2.05), pat('k7', (tl, t) => ({ expr: 'sad', gaze: 0.8, arms: 'throat' }), -0.02), P('dad', 0.54, (tl, t) => ({ expr: 'awkward', gaze: -0.8, arms: 'hips' }), -2.05)], { tight: true, scr: ['age', () => 7] }),
  // "who diagnosed me"
  S(9.72, 'clinA', 'push', mv([0.0, 1.38, 1.0], [0.08, 1.32, 0.72], [0.1, 1.2, Z0], 46, [0.1, 1.2, Z0]), [pat('k7', (tl, t) => ({ eyes: 'full0', mouth: 'open', gaze: 1 }), -0.2), P('d1', 0.42, (tl, t) => ({ expr: t < 10.3 ? 'squint' : 'smug', gaze: -0.9, arms: t < 10.3 ? 'mug' : 'hips', prop: t < 10.3 ? 'torch' : null, talk: t > 10.3 }), -1.98)], { tight: true, scr: ['who', () => 0] }),
  // "with MUMPS."
  S(10.88, 'clinA', 'push', mv([0.0, 1.5, 0.6], [0.02, 1.52, 0.95], [0.0, 1.44, -2.2], 47, [0, 1.2, Z0]), [pat('k7', (tl, t) => ({ eyes: 'full0', mouth: 'full', gaze: 0, arms: 'grip' }), 0)], { tight: true, slam: 11.08, scr: ['mumps', () => 0] }),
  // "But when it happened again at ten,"  - guess who is back
  S(11.58, 'throat', 'pull', mv([0.12, 1.4, 1.15], [-0.04, 1.3, 0.7], [0, 1.2, -2.1], 48, [0, 1.1, Z0]), [lumpAt((tl, t) => ({ expr: t < 12.2 ? 'sly' : 'grin', arms: t < 12.15 ? 'case' : 'up', prop: t < 12.15 ? 'suitcase' : null }), (tl) => 0.75 - 0.75 * easeOut(clamp(tl / 0.55)), -1.98, (tl) => 0.1 * Math.abs(Math.sin(clamp(tl / 0.55) * 9.42)))], {}),
  // "another doctor said that made"
  S(13.08, 'clinB', 'pull', mv([-0.08, 1.42, 0.95], [0.06, 1.36, 0.65], [0.06, 1.22, Z0], 46, [0.1, 1.2, Z0]), [pat('k10', (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'throat' }), -0.24), P('d2', 0.42, (tl, t) => ({ expr: 'squint', gaze: -0.6, talk: true, arms: 'mug', prop: 'clip' }), -1.98)], { tight: true, scr: ['sum', () => 0] }),
  // "absolutely no sense."
  S(14.26, 'clinB', 'push', mv([0.06, 1.54, 0.85], [0.1, 1.5, 0.5], [0.1, 1.42, -2.3], 47, [0.2, 1.3, Z0]), [pat('k10', (tl, t) => ({ eyes: 'full0', mouth: 'full0', gaze: 0 }), -0.24), P('d2', 0.42, (tl, t) => ({ expr: 'angry', gaze: -0.4, talk: true, arms: 'up' }), -1.98)], { tight: true, slam: 14.95, scr: ['sum', (t) => 0.01 + 0.99 * Math.round(12 * easeOut(seg(t, 14.86, 14.98))) / 12 * (t > 14.85 ? 1 : 0) - (t < 14.86 ? 0.01 : 0)] }),
  // "Tests showed nothing,"
  S(15.76, 'clinB', 'push', mv([0.1, 1.86, 0.15], [0.03, 1.92, -0.3], [0.02, 2.02, -3.3], 46, [0, 2.0, -3.2], 0.003), [], { scr: ['scan', (t) => Math.round(t * 24)] }),
  // "...nothing"  - the search lights sweep past a perfectly normal lamp
  S(16.5, 'throat', 'push', mv([-0.06, 1.36, 0.95], [0.06, 1.28, 0.65], [0, 1.18, -2.1], 48, [0, 1.1, Z0]), [lumpAt((tl, t) => ({ eyes: 'full0', mouth: 'full0', hat: 'shade', arms: 'down', gaze: Math.sin(t * 6) }))], { beams: true, dim: 0.55 }),
  // "so doctors started blaming anxiety"
  S(17.04, 'clinB', 'pull', mv([-0.1, 1.52, 1.5], [0.05, 1.48, 1.12], [0, 1.34, -2.2], 48, [0, 1.2, Z0]), [P('d2', -0.55, (tl, t) => ({ expr: 'smug', gaze: 0.9, arms: 'point', talk: true }), -2.0), pat('k10', (tl, t) => ({ expr: t > 18.2 ? 'shock' : 'confused', gaze: t < 17.7 ? -1 : 1, arms: t > 18.2 ? 'cheeks' : 'grip', sweat: t > 18.2 }), 0), P('d3', 0.55, (tl, t) => ({ expr: 'smug', gaze: -0.9, arms: 'hold', talk: t > 17.8 }), -2.0)], { tight: true, scr: ['anx', (t) => Math.round(40 * smooth(seg(t, 17.9, 18.6))) / 40] }),
  // "and even accused me"
  S(18.94, 'clinB', 'push', on(0.32, Z0, 1.26, 1.7, 1.25, 0.05, 36), [P('d2', 0.32, (tl, t) => ({ expr: 'angry', gaze: 0, talk: true, arms: 'point' }), Z0), P('k10', -0.5, { expr: 'shock', gaze: 1, arms: 'grip' }, -2.0, 0.0)], { scr: ['anx', () => 1] }),
  // "of seeking ATTENTION."
  S(19.76, 'stage', 'pull', mv([0.0, 1.42, 0.85], [0.03, 1.5, 1.3], [0, 1.38, -2.2], 48, [0, 1.0, Z0]), [P('k10', 0, (tl, t) => ({ eyes: t < 20.1 ? 'neutral' : 'full0', mouth: t < 20.1 ? 'neutral' : 'full0', gaze: 0.8 * Math.sin(t * 5), arms: 'throat' }), Z0)], { beam: true, stars: [0, 2.1, -2.4, 19.95] }),
  // "For years,"
  S(20.72, 'bednight', 'pull', mv([-0.16, 1.5, 0.55], [0.0, 1.4, 0.2], [0, 1.16, -2.2], 46, [0, 1.1, -2.2]), [P('t19', 0, (tl, t) => ({ eyes: 'bored', mouth: 'bored', gaze: 0, arms: 'hold' }), -2.2, 0.02)]),
  // "I just LIVED with it."  - so did the lump
  S(21.52, 'throat', 'push', mv([0.16, 1.44, 1.1], [-0.02, 1.34, 0.6], [0.04, 1.18, -2.1], 48, [0, 1.1, Z0]), [lumpAt((tl, t) => ({ expr: 'smug', gaze: 1, arms: 'mug', prop: 'mug' }), 0, -2.02, -0.02)], {}),
  // "Then, at nineteen, I was drinking"
  S(22.58, 'cafe', 'pull', mv([-0.2, 1.42, 0.75], [0.04, 1.34, 0.45], [0.02, 1.14, -2.1], 48, [0, 1.0, -2.2]), [tab('t19', (tl, t) => ({ expr: t < 23.7 ? 'grin' : 'smug', gaze: t < 23.7 ? 0 : 0.6, gazeY: 0.4, arms: t < 23.7 ? 'wave' : 'hold' }))], { mug: 1, steamM: true }),
  // "hot coffee"
  S(24.16, 'cafe', 'push', mv([0.1, 1.2, -0.35], [0.05, 1.12, -0.62], [0.0, 0.94, -1.6], 45, [0.0, 0.95, -1.5], 0.008), [tab('t19', (tl, t) => ({ eyes: 'grin', mouth: 'open', gaze: 0, gazeY: 0.7, arms: 'down' }))], { mug: (t) => 1 + smooth(seg(t, 24.35, 24.9)), steamM: true }),
  // "when something suddenly SHIFTED in my throat."  - coffee flood
  S(24.98, 'throat', 'zoom', mv([-0.12, 1.5, 1.2], [0.08, 1.42, 0.7], [0, 1.28, -2.1], 48, [0, 1.2, Z0]), [lumpAt((tl, t) => ({ expr: t < 25.2 ? 'shock' : 'scream', arms: 'up', gaze: 0 }), (tl) => 0.26 * Math.sin(tl * 5.5), -1.95, (tl) => 0.42 * smooth(clamp((tl - 0.15) / 0.7)) + 0.05 * Math.sin(tl * 9))], { coffee: (tl) => 0.68 * smooth(clamp((tl - 0.05) / 0.8)) + 0.03 * Math.sin(tl * 8), shakeS: 0.7 }),
  // "I started coughing"
  S(26.86, 'cafe', 'pull', on(0, ZT, HS, 2.15, 1.7, 0.05, 37), [tab('t19', (tl, t) => ({ expr: 'scream', arms: 'throat', blush: 0.5 + 0.4 * Math.sin(t * 9), lump: 1.3 }), (tl) => 0.03 * Math.sin(tl * 30))], { cough: [0, 1.08, -2.1], shakeS: 0.5 }),
  // "and eventually spat out"
  S(28.0, 'cafe', 'pull', mv([-0.14, 1.36, 0.55], [0.08, 1.24, 0.15], [0.04, 1.0, -2.0], 47, [0.05, 0.95, -1.8]), [tab('t19', (tl, t) => ({ eyes: t < 28.5 ? 'scream' : 'shock', mouth: t < 28.5 ? 'full' : 'open', arms: 'grip', gaze: 0, gazeY: t > 28.7 ? 1 : 0 }))], { fly: ['stone', [0, 1.08, -2.14], [0.2, TT + 0.065, -1.16], 28.5, 28.92, 0.5], drops: [0, 1.08, -2.1, 28.5], saucer: 1 }),
  // "a TONSIL STONE."
  S(29.08, 'cafe', 'push', mv([0.12, 1.2, -0.42], [0.18, 1.06, -0.64], [0.2, 0.86, -1.2], 42, [0.2, 0.81, -1.14], 0.005), [tab('t19', { eyes: 'shock', mouth: 'shock', gaze: 0.6, gazeY: 1, arms: 'grip' })], { fly: ['stone', [0, 0, 0], [0.2, TT + 0.065, -1.16], 0, 0.1, 0], saucer: 2, stars: [0.2, 0.84, -1.2, 29.3, 0.4] }),
  // "Finally, an EXPLANATION!"
  S(29.9, 'cafe', 'pull', mv([0.1, 1.34, 0.05], [0.0, 1.38, 0.5], [0, 1.14, -2.2], 48, [0, 1.0, -2.2]), [tab('t19', (tl, t) => ({ expr: t < 30.4 ? 'grin' : 'laugh', arms: 'up', bob: true }), (tl) => 0.05 * Math.sin(tl * 10))], { conf: 30.0, saucer: 1, fly: ['stone', [0, 0, 0], [0.2, TT + 0.065, -1.16], 0, 0.1, 0] }),
  // "Except,"
  S(31.34, 'cafe', 'push', on(0, ZT, HS, 1.75, 1.35, 0.03, 36), [tab('t19', (tl, t) => ({ expr: t < 31.52 ? 'grin' : 'full0', arms: t < 31.52 ? 'both' : 'feel', gaze: 0, lump: 1 + 0.35 * spring(t, 31.55, 3, 4) }))], { conf: 30.0 }),
  // "the problem never went away."
  S(32.16, 'throat', 'zoom', on(0, -2.0, 1.2, 1.95, 1.5, 0.06, 40), [lumpAt((tl, t) => ({ expr: 'sly', gaze: 0.2, shades: 1, shadesY: -120 * (1 - easeOut(seg(t, 32.45, 32.7))), arms: 'mug', prop: 'juice' }), 0, -2.0)], {}),
  // "At 32, I had my tonsils"
  S(33.46, 'or', 'pull', mv([-0.16, 1.5, 0.95], [0.02, 1.44, 0.6], [0.06, 1.22, -2.1], 48, [0, 1.1, -2.1]), [P('me32', -0.2, (tl, t) => ({ expr: 'awkward', gaze: 1, arms: 'hold' }), -2.2), P('surg', 0.52, (tl, t) => ({ eyes: 'squint', gaze: -0.8, mask: true, glove: true, arms: 'both' }), -1.98)], { tight: true }),
  // "tonsils REMOVED."  - bye
  S(34.74, 'or', 'push', on(0.62, -1.98, 1.26, 2.15, 1.8, 0.05, 38), [P('surg', 0.44, (tl, t) => ({ eyes: 'grin', mask: true, glove: true, gaze: 0.5, arms: 'show', prop: 'jar' }), -1.98)], { stars: [0.86, 1.32, -1.9, 34.95, 0.45] }),
  // "Still NOTHING."
  S(35.58, 'or', 'whip -1', on(-0.2, -2.2, 1.17, 2.0, 1.6, 0.04, 36), [P('me32', -0.2, (tl, t) => ({ eyes: t < 35.85 ? 'grin' : 'bored', mouth: t < 35.85 ? 'grin' : 'bored', gaze: 0, arms: t < 35.85 ? 'cheeks' : 'feel', lump: 1.2 }), -2.2)], {}),
  // "Then I spent another THREE YEARS getting"
  S(36.44, 'clinB', 'pull', mv([-0.1, 1.5, 1.1], [0.05, 1.46, 0.75], [0.05, 1.38, -2.2], 48, [0, 1.2, Z0]), [pat('me', (tl, t) => ({ expr: 'awkward', gaze: 1, arms: 'grip' }), -0.18), P('d4', 0.5, (tl, t) => ({ expr: 'grin', gaze: -0.7, arms: 'wave' }), -1.98)], { tight: true, scr: ['shots', (t) => 1 + 146 * smooth(seg(t, 36.8, 37.9))] }),
  // "allergy treatments."
  S(37.92, 'clinB', 'push', on(EX, Z0, SH.me35 - 0.04, 2.05, 1.75, 0.05, 45), [pat('me35', (tl, t) => ({ eyes: Math.sin(t * 9) > 0 ? 'shock' : 'scream', mouth: 'awkward', gaze: Math.sin(t * 7), arms: 'grip', sweat: true }))], { syr: [EX, SH.me35 - 0.06], scr: ['shots', () => 147] }),
  // "Nothing worked."
  S(39.18, 'throat', 'zoom', mv([-0.75, 0.75, 0.7], [-0.5, 0.95, 0.35], [0.02, 1.2, -2.1], 48, [0, 1.1, Z0]), [lumpAt((tl, t) => ({ expr: 'yawn', arms: 'both', hat: 'party' }), 0, -2.0)], {}),
  // "By this point,"
  S(40.06, 'bednight', 'pull', mv([0.14, 1.5, 0.6], [0.0, 1.38, 0.1], [0, 1.14, -2.2], 46, [0, 1.1, -2.2]), [P('meP', 0, (tl, t) => ({ expr: 'tired', gaze: 0, arms: 'hold' }), -2.2)]),
  // "I'd basically accepted that I'd never get an answer."  - happy 35th, lump
  S(40.94, 'home', 'push', mv([-0.12, 1.42, 0.45], [0.05, 1.3, -0.1], [0, 1.05, -2.0], 47, [0, 0.98, -1.9]), [tab('me', (tl, t) => ({ eyes: t > 42.5 && t < 42.95 ? 'laugh' : 'bored', mouth: t > 42.3 && t < 42.95 ? 'shock' : 'bored', hat: 'party', gaze: 0, gazeY: 0.6, arms: 'hold' }))], { cake: 42.62 }),
  // "Then, YESTERDAY,"
  S(43.18, 'home', 'pull', mv([0.1, 1.36, 0.1], [-0.04, 1.42, 0.65], [0, 1.12, -2.2], 48, [0, 1.0, -2.2]), [tab('me', (tl, t) => ({ expr: t < 43.8 ? 'bored' : 'neutral', gaze: 0, gazeY: t > 43.8 ? 0.9 : 0, arms: 'hold' }))], { food: 43.36 }),
  // "I was eating TACO RICE"
  S(44.36, 'home', 'push', mv([0.16, 1.3, -0.45], [0.02, 1.16, -0.72], [0.0, 0.94, -1.45], 44, [0, 0.86, -1.36], 0.006), [tab('me', (tl, t) => ({ expr: 'grin', gaze: 0, gazeY: 1, arms: 'hold' }))], { food: 1, steamF: true, stars: [0, 0.95, -1.44, 44.8, 0.55] }),
  // "when I bit down"
  S(45.42, 'home', 'pull', mv([-0.08, 1.22, 0.05], [0.03, 1.16, -0.25], [0, 0.99, -2.2], 45, [0, 1.0, -2.2]), [tab('me', (tl, t) => ({ eyes: 'laugh', mouth: t < 45.78 ? 'open' : 'full', arms: 'eat', prop: 'fork', empty: t > 45.78 }))], { food: 1 }),
  // "on something incredibly HARD."
  S(46.42, 'home', 'zoom', on(0, ZT, HS + 0.06, 1.85, 1.6, 0.03, 38), [tab('me', (tl, t) => ({ eyes: t < 46.62 ? 'laugh' : 'shock', mouth: t < 46.62 ? 'full' : 'bite', gaze: 0, arms: 'grip', sweat: t > 46.8 }))], { food: 1, crunch: 46.62, slam: 46.62, shakeS: 0.25 }),
  // "I spat it into a napkin."
  S(47.52, 'home', 'pull', mv([-0.12, 1.36, 0.45], [0.1, 1.24, 0.05], [0.06, 1.0, -2.0], 47, [0.08, 0.95, -1.8]), [tab('me', (tl, t) => ({ eyes: t < 47.86 ? 'scream' : 'full0', mouth: t < 47.82 ? 'full' : t < 48.1 ? 'open' : 'full0', arms: 'grip', gaze: 0.6, gazeY: t > 48.1 ? 1 : 0, gone: t > 47.86 }))], { food: 1, fly: ['bone', [0, 1.08, -2.14], [NAP.x, NAP.y + 0.034, NAP.z], 47.84, 48.3, 0.55], drops: [0, 1.08, -2.1, 47.84] }),
  // "It was a small chunk of BONE."
  S(48.86, 'home', 'push', mv([0.14, 1.2, -0.42], [0.26, 1.04, -0.68], [NAP.x, NAP.y + 0.05, NAP.z - 0.03], 40, [NAP.x, NAP.y + 0.03, NAP.z], 0.005), [tab('me', { eyes: 'shock', mouth: 'shock', gaze: 0.8, gazeY: 1, arms: 'grip', gone: true })], { food: 1, fly: ['bone', [0, 0, 0], [NAP.x, NAP.y + 0.034, NAP.z], 0, 0.1, 0], stars: [NAP.x, NAP.y + 0.06, NAP.z - 0.06, 50.05, 0.42] }),
  // ================= EXPLANATION
  // "But here's the CRAZY part."
  S(50.6, 'home', 'pull', on(0, ZT, HS, 1.95, 1.25, 0.05, 36), [tab('me', (tl, t) => ({ expr: t < 51.2 ? 'full0' : 'shock', talk: true, gaze: 0, arms: t < 51.2 ? 'feel' : 'cheeks', gone: true }))], { food: 1 }),
  // "The MOMENT it came out,"  - off with the blanket
  S(51.92, 'throat', 'zoom', mv([-0.06, 1.42, 1.15], [0.04, 1.34, 0.8], [0, 1.2, -2.1], 48, [0, 1.1, Z0]), [P('bone', (tl) => 0.0 + 0.1 * smooth(clamp((tl - 0.7) / 0.3)), (tl, t) => ({ hide: t < 52.24, expr: t < 52.5 ? 'shock' : 'grin', arms: t < 52.5 ? 'cheeks' : 'wave', gaze: 0 }), (tl) => -1.95 + 1.9 * Math.pow(clamp((tl - 0.78) / 0.42), 2), (tl) => 0.95 * Math.pow(clamp((tl - 0.78) / 0.42), 2)), lumpAt((tl, t) => ({ hide: t > 52.56, expr: 'shock', arms: 'up' }), 0, -1.9, (tl) => (tl < 0.3 ? -0.03 * smooth(clamp(tl / 0.3)) : 2.6 * Math.pow(clamp((tl - 0.3) / 0.32), 2)))], { poof: 52.24 }),
  // "that lump sensation I'd lived with"
  S(53.08, 'home', 'pull', mv([-0.1, 1.24, 0.05], [0.04, 1.18, -0.2], [0, 1.0, -2.2], 45, [0, 1.0, -2.2]), [tab('me', (tl, t) => ({ expr: t < 53.7 ? 'confused' : 'shock', gaze: 0, gazeY: t < 53.7 ? 0.8 : 0, arms: 'throat', gone: true }))], { food: 1, fly: ['bone', [0, 0, 0], [NAP.x, NAP.y + 0.034, NAP.z], 0, 0.1, 0] }),
  // "for THIRTY-FIVE YEARS"  - all the way back
  S(54.3, 'clinB', 'pull', mv([0.03, 1.5, 1.4], [0.0, 1.46, 1.05], [0.02, 1.16, -2.2], 49, [0, 1.2, -1.8]), ages(54.4, 0.24, true, [{ expr: 'grin', arms: 'up', gone: true }, { expr: 'sad', arms: 'feel' }, { expr: 'confused', arms: 'feel' }, { expr: 'tired', arms: 'throat' }, { expr: 'shock', arms: 'throat' }]), { tight: true, scr: ['years', (t) => Math.round(35 * (1 - smooth(seg(t, 54.4, 55.5))))] }),
  // "was completely GONE."
  S(55.72, 'throat', 'push', mv([-0.14, 1.5, 1.2], [0.05, 1.36, 0.6], [0, 1.22, -2.2], 48, [0, 1.2, -2.1]), [], { rent: 56.4, gold: true, stars: [0, 1.35, -1.75, 56.6] }),
  // "No more SWELLING."
  S(57.06, 'home', 'pull', on(0, ZT, HS, 1.85, 1.45, 0.05, 36), [tab('me', (tl, t) => ({ expr: 'grin', gaze: 0, arms: t < 57.6 ? 'throat' : 'both', gone: true }))], { food: 1 }),
  // "No more DISCOMFORT."
  S(58.08, 'home', 'pull', mv([0.1, 1.4, 0.3], [-0.05, 1.46, 0.65], [0, 1.14, -2.2], 48, [0, 1.0, -2.2]), [tab('me', (tl, t) => ({ expr: 'laugh', arms: 'dance', bob: true, gone: true }), (tl) => 0.09 * Math.sin(tl * 9))], { food: 1, conf: 58.1 }),
  // "Nothing."  - silence
  S(59.1, 'home', 'push', on(0, ZT, HS, 1.5, 1.22, 0.02, 34), [tab('me', (tl, t) => ({ eyes: t < 59.62 ? 'full0' : 'grin', mouth: t < 59.62 ? 'full0' : 'grin', gaze: 0, arms: 'hold', gone: true }))], { food: 1 }),
  // ================= PAYOFF
  // "After decades of doctors,"
  S(59.92, 'clinB', 'pull', mv([-0.14, 1.46, 2.5], [0.05, 1.4, 2.2], [0, 1.2, -2.1], 48, [0, 1.2, Z0]), [P('d1', -0.66, (tl, t) => ({ expr: 'confused', gaze: 1, arms: 'shrug' }), -1.9), P('d2', -0.22, (tl, t) => ({ expr: 'squint', gaze: 0.5, arms: 'mug', prop: 'clip' }), -1.8), P('d3', 0.22, (tl, t) => ({ expr: 'awkward', gaze: -0.5, arms: 'hold' }), -1.8), P('d4', 0.66, (tl, t) => ({ expr: 'confused', gaze: -1, arms: 'shrug' }), -1.9)], { tight: true, scr: ['who', () => 0] }),
  // "tests,"
  S(61.42, 'clinB', 'push', mv([-0.04, 1.84, 0.15], [0.02, 1.94, -0.25], [0.02, 2.02, -3.3], 46, [0, 2.0, -3.2], 0.003), [], { scr: ['scan', (t) => Math.round(t * 24)] }),
  // "surgery,"
  S(62.08, 'or', 'pull', on(0.62, -1.98, 1.26, 2.2, 1.95, 0.05, 38), [P('surg', 0.44, { eyes: 'shock', mask: true, glove: true, gaze: 0.5, arms: 'show', prop: 'jar' }, -1.98)], {}),
  // "and treatments,"
  S(62.62, 'clinB', 'whip -1', on(EX, Z0, SH.me35 - 0.04, 2.05, 1.85, 0.04, 45), [pat('me35', (tl, t) => ({ expr: 'scream', arms: 'grip', sweat: true }))], { syr: [EX, SH.me35 - 0.06], scr: ['shots', () => 147] }),
  // "the thing that finally changed EVERYTHING"
  S(63.34, 'home', 'pull', mv([-0.16, 1.28, -0.1], [0.04, 1.2, -0.38], [0, 0.93, -1.5], 44.9, [0, 0.96, -1.36], 0.007), [tab('me', (tl, t) => ({ expr: t < 64.2 ? 'shock' : 'grin', gaze: 0, gazeY: 0.8, arms: t < 64.2 ? 'cheeks' : 'clap', gone: true }))], { podium: 63.5, stars: [0, 1.0, -1.42, 63.75, 0.5] }),
  // "was one unexpected"
  S(65.12, 'home', 'pull', mv([-0.06, 1.34, 0.35], [0.03, 1.26, 0.0], [0, 1.05, -2.2], 47, [0, 1.0, -2.2]), [tab('me', (tl, t) => ({ expr: 'grin', gaze: 0, arms: 'mug', prop: 'fork', gone: true }))], { food: 1, steamF: true }),
  // "BITE of dinner."  - the last move flies on into the open mouth of frame 1
  S(66.12, 'home', 'push', on(0, ZT, HS, 1.7, 1.15, 0.03, 36), [tab('me', (tl, t) => ({ eyes: 'laugh', mouth: 'open', arms: 'eat', prop: 'fork', gone: true }))], { food: 1 }),
];
export const total = 4040 / 60;
for (const s of SHOTS) if ((s.set === 'home' || s.set === 'cafe') && !s.cam.on && s.cam.fov >= 45) for (const k of ['a', 'b', 'look']) s.cam[k].y += 0.1;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || s.tight || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.58) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'day'; });
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.at) s = x; return s; };

// ---------- transitions: designed into the camera. Whips only where the story turns sideways, punch-ins only on the 3 big beats ----------
// a shot can name its own way in with `tr`; otherwise kindOf picks it from where the camera has to go
// No hard cuts: every cut is a camera move that carries you into the next shot (owner's rule: "every transition sends you somewhere").
//  push  - next shot is closer / same subject: fly forward through the cut and keep going
//  pull  - next shot is wider: fly back through the cut and land in the wide
//  whip  - next shot is the other person / another part of the room: whip toward where it is (patient left, dentist right)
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
  const tl = t - s.t0, home = s.set === 'home';
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  if (s.scr) wallScr.set(s.scr[0], Math.round(s.scr[1](t) * 1000) / 1000);
  if (s.set === 'or') monScr.set(Math.round(t * 30) / 5);
  // the throat
  cozy.visible = s.set === 'throat'; tonsils.visible = t < 34; plaster.visible = t > 34 && t < 45; uvula.rotation.z = 0.14 * Math.sin(t * 3.1); uvula.rotation.x = 0.08 * Math.sin(t * 2.3);
  coffee.visible = pour.visible = !!s.coffee; if (s.coffee) { coffee.position.set(0.25 * Math.sin(t * 2.2), s.coffee(tl), 0.12 * Math.sin(t * 3.1)); coffee.rotation.y = 0.06 * Math.sin(t * 4.1); pour.position.x = 0.62 + 0.03 * Math.sin(t * 21); pour.scale.x = 1 + 0.08 * Math.sin(t * 17); }
  rent.visible = s.rent !== undefined && t > s.rent - 0.22; if (rent.visible) { rent.position.set(0, 1.22 + 2.0 * (1 - easeOut(seg(t, s.rent - 0.22, s.rent))) * (t < s.rent ? 1 : 0) + 0.04 * Math.abs(spring(t, s.rent, 4, 8)), -1.72); rent.rotation.z = 0.1 * spring(t, s.rent, 3, 5) - 0.03; }
  beams.forEach((b, i) => { b.visible = !!s.beams || (!!s.beam && i === 0) || (!!s.gold); if (s.beams) { b.position.set(i ? 0.9 : -0.9, 3.1, -1.35); b.rotation.z = (i ? -0.32 : 0.32) + 0.42 * Math.sin(t * 6 + i * 2.4); b.scale.set(0.7, 1, 0.7); } else if (s.beam) { b.position.set(0, 3.5, Z0); b.rotation.z = 0.02 * Math.sin(t * 3); b.scale.set(0.95, 1, 0.95); } else if (s.gold) { b.position.set(i ? 0.35 : -0.35, 3.4, -2.2); b.rotation.z = (i ? 0.14 : -0.14) + 0.05 * Math.sin(t * 1.4 + i); b.scale.set(1.1, 1, 1.1); } });
  // on the road
  if (s.set === 'road') { dashes.position.z = -((t * 9) % 1.8); trees.forEach((m) => { const z = 3 - ((t * 9 + m.userData.o * 1.0) % 13.6); m.position.set(m.userData.x, 0, z); m.scale.setScalar(Math.max(0.01, seg(z, -10.6, -8))); }); car.position.y = 0.012 * Math.sin(t * 23); car.rotation.z = 0.006 * Math.sin(t * 17); }
  // things on tables
  food.visible = home && !!s.food; if (food.visible) { const k = s.food > 2 ? pop(t, s.food, 0.35) : 1; food.scale.setScalar(Math.max(0.01, k)); }
  setT.visible = home; napkin.visible = home && t > 44; podium.visible = s.podium !== undefined; cake.visible = !!s.cake; crunchB.visible = s.crunch !== undefined && t >= s.crunch;
  if (cake.visible) flames.forEach((m, i) => { const k = t > s.cake ? 1 - seg(t, s.cake, s.cake + 0.1) : 1; m.visible = k > 0; m.scale.set(1, 1.7 * k * (1 + 0.15 * Math.sin(t * 27 + i * 2)), 1); });
  if (crunchB.visible) { const k = pop(t, s.crunch, 0.18); crunchB.position.set(0.03, HS + 0.35, -2.0); crunchB.scale.setScalar(0.52 * k * (1 + 0.03 * Math.sin(t * 33))); crunchB.rotation.z = 0.05 * Math.sin(t * 29); }
  { const m = s.mug === undefined ? 0 : R(s.mug, 0, 0) === s.mug ? s.mug : s.mug(t); mug.visible = m > 0; const k = Math.max(0, m - 1); mug.position.set(0.0 + 0.02 * k, TT + 0.25 * k, -1.45 - 0.42 * k); mug.rotation.set(-0.5 * k, -0.15, 0); }
  saucer.visible = !!s.saucer; saucer.children[1].visible = s.saucer === 2;
  // the bone and the stone in flight, then at rest
  chunk.visible = stoneM.visible = false;
  if (s.fly) { const [w, a, b, t0, t1, arc] = s.fly, m = w === 'bone' ? chunk : stoneM; if (t >= t0) { const k = seg(t, t0, t1), h = arc ? 0.05 * Math.abs(spring(t, t1, 3, 9)) : 0; m.visible = true; m.position.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k) + arc * 4 * k * (1 - k) * 0.6 + (k >= 1 ? h : 0), lerp(a[2], b[2], k)); m.rotation.set(w === 'bone' ? 0 : 0.2, 0.5 + 14 * (1 - k), 9 * (1 - k)); m.scale.setScalar(1); } }
  if (s.podium) { chunk.visible = true; const k = easeOut(seg(t, s.podium, s.podium + 0.35)); chunk.position.set(0, TT + 0.2 + 0.14 * (1 - k) + 0.012 * Math.sin(t * 3), -1.36); chunk.rotation.set(0.25, t * 2.2, 0.35); chunk.scale.setScalar(1.35); }
  // needles everywhere
  syr.forEach((g, i) => { g.visible = !!s.syr; if (!s.syr) return; const a = -0.55 + i / 6 * (Math.PI + 1.1), jab = Math.pow(Math.max(0, Math.sin(t * 7 + i * 1.9)), 3), r = 0.56 - 0.12 * jab; g.position.set(s.syr[0] + Math.cos(a) * r, s.syr[1] + Math.sin(a) * r * 1.05, -1.86); g.rotation.set(0, 0, a - Math.PI / 2); g.scale.setScalar(0.52); });
  // confetti, sparkles, drips and smoke
  conf.forEach((m, i) => { const q = s.conf === undefined ? -1 : t - s.conf - 0.12 * hash(i); m.visible = q > 0; if (q <= 0) return; const a = hash(i * 3) * 6.283, v = 0.5 + 0.9 * hash(i * 7), e = 1 - Math.exp(-q * 4); m.position.set(Math.cos(a) * v * 0.62 * e + 0.04 * Math.sin(t * 4 + i), 1.15 + (0.35 + 0.75 * hash(i * 5)) * e - 0.42 * q * q * 0.7, -1.95 + 0.5 * hash(i * 11)); m.rotation.set(t * (3 + 4 * hash(i)), t * (2 + 5 * hash(i * 2)), i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1, z = st?.[4] ?? 1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = (0.28 + 0.34 * easeOut(clamp(q / 0.6))) * z; m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, z * Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  drops.forEach((m, i) => { m.visible = false; if (!s.drops) return; const q = t - s.drops[3]; if (q < 0 || q > 0.5) return; m.visible = true; const a = (hash(i) - 0.5) * 1.6; m.position.set(s.drops[0] + Math.sin(a) * 0.9 * q, s.drops[1] + (0.5 + 0.9 * hash(i * 3)) * q - 2.6 * q * q, s.drops[2] + 1.1 * q); m.scale.setScalar((0.7 + 0.8 * hash(i * 7)) * (1 - seg(q, 0.35, 0.5))); });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.poof) { const q = t - s.poof; if (q > 0 && q < 0.55) { m.visible = true; const k = easeOut(q / 0.55), a = i * 0.5236; m.position.set(Math.cos(a) * 0.55 * k, 0.95 + Math.sin(a) * 0.55 * k, -1.7); m.scale.setScalar(0.5 + 1.0 * k); m.material.opacity = 0.8 * (1 - k); } }
    if (s.cough) { const k = (t * 2.2 + i / 12) % 1; m.visible = true; m.position.set(s.cough[0] + (hash(i) - 0.5) * 0.9 * k, s.cough[1] - 0.02 + (hash(i * 3) - 0.4) * 0.35 * k, s.cough[2] + 0.5 * k); m.scale.setScalar(0.12 + 0.5 * k); m.material.opacity = 0.5 * (1 - k); }
    if ((s.steamM && s.set === 'cafe') || (s.steamF && food.visible)) { const k = (t * 0.6 + i / 12) % 1, bx = s.steamM ? mug.position : food.position; m.visible = true; m.position.set(bx.x + 0.05 * Math.sin(i * 2 + t * 2.4 + k * 4), bx.y + 0.19 + 0.42 * k, bx.z + 0.02); m.scale.setScalar(0.22 + 0.5 * k); m.material.opacity = 0.13 * Math.sin(Math.PI * k); } });
  disL.forEach((l) => { l.intensity = 0; });
}

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0), keyP = V(0, 0, 0);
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
  const E = SETS[s.set], night = !!s.dim, dim = s.dim ?? 1, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim; 
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * (night ? 0.12 : 1); sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (night ? 0.7 : 1);
  return u;
}
function drawPeople(t, s) {
  for (const id in posed) { const p = people[id]; drawChar(p.ctx, CAST[id], { t, blinkSeed: hash(id.length * 3.3 + id.charCodeAt(id.length - 1)) * 5, ...posed[id] }); p.tex.needsUpdate = true; }
}
function shoot(t, s, u, k, n) {
  const p = easeInOut(u) * 0.55 + u * 0.45, c = s.cam;      // never fully at rest at the ends: the cut takes over a moving camera
  eye.copy(c.a).lerp(c.b, p); lookV.copy(c.look); if (c.lookB) lookV.lerp(c.lookB, p);
  const near = eye.distanceTo(c.focus) < 1.0 ? 0.25 : 1; eye.x += 0.004 * Math.sin(t * 1.3) * near; eye.y += 0.003 * Math.sin(t * 1.7 + 1) * near;
  if (s.shakeS) { const e = 0.012 * s.shakeS; eye.x += e * Math.sin(t * 47); eye.y += e * Math.sin(t * 61 + 1); lookV.y += e * 0.7 * Math.sin(t * 53 + 2); }
  if (s.slam !== undefined) { const e = 0.035 * spring(t, s.slam, 9, 8); eye.y += e; lookV.y += e; }
  const tr = transAt(s, t); camera.fov = c.fov * tr.fov;
  if (tr.push) { const fw = lookV.clone().sub(eye).normalize(); eye.addScaledVector(fw, tr.push); lookV.addScaledVector(fw, tr.push); }
  camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(lookV); if (tr.yaw) camera.rotateY(-tr.yaw);
  camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  if (n === 1) return;
  const F = eye.distanceTo(c.focus), a = Math.sqrt(halton(k + 1, 2)) * c.ap, b = halton(k + 1, 3) * Math.PI * 2, lx = Math.cos(b) * a, ly = Math.sin(b) * a;
  right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
  camera.position.addScaledVector(right, lx).addScaledVector(up, ly); camera.updateMatrixWorld();
  const e = camera.projectionMatrix.elements, jx = halton(k + 1, 5) - 0.5, jy = halton(k + 1, 7) - 0.5;
  e[8] += -e[0] * lx / F + 2 * jx / W; e[9] += -e[5] * ly / F + 2 * jy / H;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
function jitterKey(s, k, n) { const j = n > 1 ? 0.3 : 0; key.position.set(keyP.x + (halton(k + 1, 11) - 0.5) * j, keyP.y, keyP.z + (halton(k + 1, 13) - 0.5) * j); }

// ---------- captions: 1-3 words at a time from the real word timings, each word pops in as it is spoken ----------
const KEYWORDS = new Set(['seven', 'painful', 'lump', 'throat', '35', 'nobody', 'wrong', 'road', 'trip', 'doctor', 'doctors', 'mumps', '10', 'no', 'sense', 'nothing', 'anxiety', 'accused', 'attention', 'lived', '19', 'hot', 'coffee', 'shifted', 'coughing', 'tonsil', 'stone', 'finally', 'explanation', 'except', 'never', '32', 'tonsils', 'removed', 'three', 'allergy', 'accepted', 'answer', 'yesterday', 'taco', 'rice', 'bit', 'hard', 'spat', 'bone', 'crazy', 'moment', 'completely', 'gone', 'swelling', 'discomfort', 'decades', 'surgery', 'everything', 'unexpected', 'bite', 'dinner']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/\u2019/g, "'").replace(/[^a-z0-9*'-]/g, ''); w.hi = KEYWORDS.has(k); void hit; }); });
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

