// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
// p: props in the shot, { name: [x, y, z, scale, ry, rz] } or a function (t, tl) => that array. fx(t, tl): canvases and moving parts.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const P = (id, x, ps, z = ZT, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 36, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.12, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const HD = 1.34, HA = 1.28, HM = 1.17, ZT = -2.2, ZS = -1.9;      // head centres (him/her, dad, mum); the line behind the table; the line people stand on
const PW = [0, 2.42, -3.33, 1], TK = [0.05, 0.75, -1.5, 1];       // where the portrait hangs; where the turkey stands
const slam = (x, y, z, at, s = 1, ry = 0) => (t) => [x, y + 0.012 * Math.sin(t * 2.4), z, t < at ? 0 : s * Math.max(0.01, pop(t, at, 0.26)), ry + 0.05 * Math.sin(t * 1.7), -0.03];
const docAt = [0, 1.46, -1.6, 1], docCam = (d = 0.03) => mv([-0.12, 1.5, 1.02], [d, 1.42, 0.68], [0, 1.3, -1.6], 47, [0, 1.46, -1.6], 0.003);
const FALL = 46.22;      // he drops out of the portrait

const SHOTS = [
  // ================= HOOK
  // "My father offered me and my mother"
  S(0, 'study', null, mv([-0.12, 1.42, 1.7], [0.03, 1.36, 1.25], [0, 1.16, -2.1], 45, [0, 1.2, -2.0]), [P('dad', 0, { expr: 'neutral', gaze: 0.4, arms: 'give', talk: true }, -2.68), P('him', -0.6, (tl, t) => ({ expr: t < 0.7 ? 'neutral' : 'shock', gaze: 1, arms: 'down' }), -1.62), P('mum', 0.62, (tl, t) => ({ expr: t < 0.95 ? 'neutral' : 'shock', gaze: -1, arms: t < 0.95 ? 'down' : 'cheeks' }), -1.62)], { p: { hoard: (t) => [0, 0.78, -2.02 + 0.14 * easeOut(seg(t, 0.05, 0.6)), 1] } }),
  // "$30 million"
  S(1.28, 'study', 'zoom', mv([0.1, 1.5, 0.95], [-0.02, 1.46, 0.6], [0, 1.3, -2.1], 46, [0, 1.6, -1.9]), [P('dad', 0, { expr: 'smug', gaze: 0, arms: 'hips' }, -2.75)], { rain: 1.3, p: { hoard: [0, 0.78, -1.9, 1.25], n30: slam(0, 1.94, -1.75, 1.32, 0.88) } }),
  // "to disappear from his life forever,"
  S(2.5, 'dining', 'push', mv([-0.16, 2.3, 0.0], [0.05, 2.28, -0.4], [0, 2.14, -3.3], 47, [0, 2.4, -3.3], 0.004), [], { p: { port: PW, sci: (t) => { const u = seg(t, 2.6, 3.72); return [lerp(-0.36, -0.3, u) + 0.03 * Math.sin(t * 9), 2.92 - 0.98 * u, -3.2, 0.85, 0, 2.95 + 0.12 * Math.sin(t * 9)]; } }, fx: (t) => { snip(t, 13); drawPort(t < 3.76 ? 1 : 0, t < 3.86 ? 1 : 0, seg(t, 2.6, 3.7)); } }),
  // "and the worst part is,"
  S(4.3, 'dining', 'pull', on(0, ZT, HD, 2.3, 1.95, 0.08, 40, 0.03), [P('him', 0, (tl, t) => ({ expr: 'sad', gaze: t < 4.7 ? -0.5 : 0, arms: 'down', talk: true }))], { p: { port: PW }, fx: () => drawPort(1, 1), mood: 'night' }),
  // "I thought we had a perfect family."
  S(5.32, 'dining', 'pull', mv([0.16, 1.66, 1.75], [-0.03, 1.62, 1.4], [0, 1.5, -2.3], 47, [0, 1.3, ZT]), [P('dad', 0, { expr: 'laugh', gaze: 0, arms: 'up', bob: true }, -2.42), P('him', -0.62, { expr: 'laugh', gaze: 1, arms: 'up', bob: true }), P('mum', 0.62, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true })], { p: { port: PW, turkey: TK }, fx: () => drawPort(1, 1), snap: 6.05 }),
  // ================= BUILD
  // "I'm 26 years old,"
  S(6.84, 'dining', 'push', mv([-0.14, 1.62, 0.9], [0.03, 1.56, 0.55], [0, 1.24, -2.0], 46, [0, 1.4, -2.0]), [P('him', 0, (tl, t) => ({ expr: t < 7.5 ? 'grin' : 'happy', gaze: 0, arms: 'up', hat: true, bob: true }), ZT, 0.24)], { p: { port: PW, cake: [0, 0.76, -1.45, 0.78], n26: slam(0, 1.06, -1.45, 6.98, 0.85) }, fx: () => drawPort(1, 1), confetti: 7.0 }),
  // "and I always believed I had a great"
  S(7.94, 'park', 'pull', mv([-0.2, 1.4, 1.35], [0.04, 1.36, 0.95], [0, 1.2, ZS], 46, [0, 1.2, ZS]), [P('him', -0.44, (tl, t) => ({ expr: t < 8.7 ? 'grin' : 'laugh', gaze: 1, arms: 'clap', bob: true }), ZS), P('dadCas', 0.44, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: t < 8.7 ? 'wave' : 'up', bob: true }), ZS)]),
  // "relationship with my dad,"  - the mug
  S(9.36, 'dining', 'push', mv([-0.24, 1.16, 0.3], [0.05, 1.1, 0.02], [0, 0.86, -1.3], 42, [0, 0.95, -1.2], 0.004), [], { p: { mug: [0, 0.755, -1.28, 1, 0.0] }, fx: () => mugArt(0) }),
  // "but during a Thanksgiving visit,"
  S(10.48, 'dining', 'pull', mv([0.24, 1.5, 0.7], [0.0, 1.72, 1.5], [0, 1.2, -1.9], 48, [0, 1.0, -1.6], 0.006, [0, 1.44, -2.1]), [P('dad', 0, (tl, t) => ({ expr: 'neutral', gaze: -0.6, arms: 'down' }), -2.42), P('him', -0.62, { expr: 'grin', gaze: 1, arms: 'clap', bob: true }), P('mum', 0.62, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true })], { p: { port: PW, turkey: TK }, fx: () => drawPort(1, 1) }),
  // "he decided to tell us the truth."
  S(11.76, 'dining', 'push', on(0, -2.3, HA, 2.0, 1.45, 0.07, 40, 0.04), [P('dad', 0, (tl, t) => ({ expr: t < 12.3 ? 'full0' : 'squint', gaze: t < 12.3 ? -0.6 : 0, arms: t < 12.3 ? 'glass' : 'down', prop: 'glass', talk: t > 12.1 && t < 13.0, sweat: true }), -2.3)], { p: { port: PW }, fx: () => drawPort(1, 1) }),
  // "He admitted that he had been having an affair"
  S(13.34, 'home2', 'whip 1', mv([-0.18, 1.42, 1.3], [0.04, 1.36, 0.85], [0, 1.18, ZS], 46, [0, 1.2, ZS]), [P('dadCas', -0.38, (tl, t) => ({ expr: 'grin', gaze: 1, arms: t < 14.4 ? 'give' : 'heart', bob: true }), ZS), P('lady', 0.38, (tl, t) => ({ expr: t < 14.4 ? 'neutral' : 'laugh', gaze: -1, arms: 'clap', bob: true }), ZS)], { hearts: [0, 1.75, ZS + 0.1] }),
  // "for eight years,"
  S(14.88, 'study', 'push', mv([-0.05, 1.3, 0.38], [0.03, 1.24, 0.06], [0, 1.12, -1.7], 47, [0, 1.2, -1.7], 0.004), [], { cal: [14.92, 0.09, 8] }),
  // "and he had a six-year-old daughter with the other woman."
  S(16.1, 'home2', 'pull', mv([0.16, 1.06, 0.45], [-0.02, 1.44, 1.75], [0, 0.86, -1.6], 47, [0, 0.8, -1.55], 0.006, [0, 1.16, -1.8]), [P('kid', 0, (tl, t) => ({ expr: 'laugh', gaze: 0, arms: 'up', bob: true }), -1.55, (tl) => 0.09 * Math.abs(Math.sin(tl * 7))), P('lady', 0.56, (tl, t) => ({ expr: 'neutral', gaze: -0.8, arms: 'wave' }), -2.05), P('dadCas', -0.56, { expr: 'grin', gaze: 0.8, arms: 'clap', bob: true }, -2.05)], { p: { ball6: (t) => [0.3, 0.02 + 0.04 * Math.sin(t * 5), -1.5, 0.74, 0, -0.06] } }),
  // "Then he told us something that completely"
  S(18.1, 'dining', 'whip -1', mv([-0.16, 1.58, 1.25], [0.03, 1.5, 0.8], [0, 1.24, ZT], 46, [0, 1.2, ZT]), [P('him', -0.44, (tl, t) => ({ expr: t < 19.0 ? 'confused' : 'shock', gaze: t < 19.0 ? 1 : 0, arms: 'down' })), P('mum', 0.46, (tl, t) => ({ expr: t < 19.0 ? 'sad' : 'shock', gaze: 0, arms: t < 19.0 ? 'down' : 'cheeks' }))], { p: { port: PW, turkey: TK }, fx: () => drawPort(1, 1) }),
  // "changed how I saw him."
  S(19.48, 'dining', 'push', mv([0.2, 1.14, 0.1], [-0.02, 1.08, -0.1], [0, 0.88, -1.3], 42, [0, 0.95, -1.2], 0.004), [], { mood: 'night', p: { mug: (t) => [0, 0.755, -1.28, 1, 0.012 * Math.sin(t * 60) * (t < 20.35 ? 1 : 0)] }, fx: (t) => mugArt(seg(t, 19.6, 20.3)) }),
  // "He said he loved his other family more than us,"
  S(20.76, 'stage', 'pull', mv([-0.24, 1.42, 1.7], [0.02, 1.36, 1.38], [0, 1.02, -2.0], 48, [0, 1.3, -2.0]), [], { p: { scale: [0, 0.02, -2.0, 0.84] }, fx: (t) => { drawPort(1, 1); scale(0.02 * Math.sin(t * 3) + 0.36 * backOut(seg(t, 21.75, 22.25)) + 0.02 * spring(t, 22.25, 3, 4)); pans[0].it.new.visible = pans[1].it.old.visible = true; } }),
  // "and that he had no emotional attachment"  - snip
  S(22.92, 'stage', 'push', mv([0.18, 1.46, 1.5], [-0.03, 1.4, 1.15], [0, 1.16, -2.0], 47, [0, 1.1, -2.0]), [P('dad', 0, (tl, t) => ({ expr: t < 23.6 ? 'squint' : 'smug', gaze: 0, arms: 'down' }), -2.05), P('him', -0.7, (tl, t) => ({ expr: t < 24.0 ? 'sad' : 'shock', gaze: 1, arms: 'down' }), -2.05), P('mum', 0.7, (tl, t) => ({ expr: t < 24.1 ? 'sad' : 'shock', gaze: -1, arms: 'down' }), -2.05)], { p: { rope: [0, 0, -1.9, 1], sci: (t) => { const u = easeInOut(seg(t, 23.1, 23.9)), v = seg(t, 24.02, 24.3); return [lerp(-0.7, -0.33, u) + 0.66 * v * 0, lerp(1.7, 0.96, u) + 0.5 * v, -1.8, 1.0, 0, 3.14 + 0.1 * Math.sin(t * 9)]; } }, fx: (t) => { snip(t, 8); cutRopes(t, 23.98); } }),
  // "to my mother or me anymore,"
  S(24.46, 'stage', 'whip 1', mv([-0.2, 1.4, 1.1], [0.03, 1.34, 0.75], [0, 1.16, -2.0], 46, [0, 1.2, -2.0]), [P('mum', -0.42, (tl, t) => ({ expr: 'sad', gaze: t < 25.0 ? 0 : 1, arms: t < 25.0 ? 'cover' : 'down' }), -2.0), P('him', 0.42, (tl, t) => ({ expr: 'sad', gaze: t < 25.1 ? -1 : 0, arms: 'down' }), -2.0)], { mood: 'night' }),
  // "but he wasn't finished."
  S(25.74, 'dining', 'zoom', on(0, -2.3, HA, 1.75, 1.42, 0.05, 40, 0.02), [P('dad', 0, (tl, t) => ({ expr: t < 26.1 ? 'smug' : 'sly', gaze: 0, arms: 'hips' }), -2.3)], { p: { port: PW }, fx: () => drawPort(1, 1) }),
  // ================= EXPLANATION
  // "He wanted an immediate divorce"
  S(26.8, 'study', 'push', docCam(), [], { p: { doc: docAt }, fx: (t) => doc('divorce', seg(t, 27.36, 27.5), seg(t, 27.7, 28.1)), stamp: 27.5 }),
  // "and offered us a deal."
  S(28.28, 'study', 'pull', mv([0.14, 1.46, 0.75], [-0.03, 1.4, 0.4], [0, 1.2, -2.6], 45, [0, 1.25, -2.65]), [P('dad', 0, { expr: 'smug', gaze: 0, arms: 'give', talk: true }, -2.68)], { p: { sheet: [0, 0.782, -1.95, 1], pen: [0.3, 0.79, -1.95, 0.8] } }),
  // "My mother could keep our current house"
  S(29.1, 'study', 'whip 1', mv([-0.16, 1.4, 0.7], [0.03, 1.34, 0.35], [0, 1.1, -2.4], 45, [0, 1.1, -2.2]), [P('mum', -0.16, (tl, t) => ({ expr: t < 29.9 ? 'sad' : 'neutral', gaze: 0.8, gazeY: 0.8, arms: 'hold' }), -2.68)], { p: { house: (t) => [0.32, 0.78, -1.98, 0.95 * pop(t, 29.56, 0.3), -0.35 + 0.12 * (t - 29.1)] } }),
  // "and receive $15 million in cash."
  S(30.54, 'study', 'pull', mv([0.16, 1.56, 0.95], [-0.02, 1.5, 0.6], [0, 1.34, -2.3], 46, [0, 1.5, -2.1]), [P('mum', 0, (tl, t) => ({ expr: t < 31.0 ? 'confused' : 'shock', gaze: 0, gazeY: t < 31.0 ? 0 : -1, arms: t < 31.0 ? 'down' : 'cheeks' }), -2.75)], { rain: 31.75, p: { house: [-0.62, 0.78, -2.0, 0.9, 0.3], hoard: (t) => [0.1, 0.78 + 1.4 * (1 - easeOut(seg(t, 30.95, 31.25))) ** 2, -1.95, t < 30.95 ? 0 : 0.95], n15m: slam(0, 2.05, -1.8, 31.0, 0.94) } }),
  // "I would receive another $15 million."
  S(32.78, 'study', 'whip -1', mv([-0.14, 1.52, 0.9], [0.03, 1.48, 0.55], [0, 1.36, -2.3], 46, [0, 1.5, -2.1]), [P('him', 0, (tl, t) => ({ expr: t < 33.5 ? 'confused' : 'sad', gaze: 0, gazeY: t < 33.5 ? -0.4 : 0, arms: t < 33.5 ? 'shrug' : 'down' }), -2.75)], { p: { tower: (t) => [-0.5, 0.78 - 0.66 * (1 - easeOut(seg(t, 33.2, 33.6))), -2.0, 0.82], n15h: slam(0, 2.08, -1.8, 33.54, 0.94) } }),
  // "That's $30 million combined."
  S(34.38, 'study', 'pull', mv([0.2, 1.62, 1.5], [-0.02, 1.56, 1.95], [0, 1.34, -2.1], 47, [0, 1.5, -1.9]), [P('him', -0.66, { expr: 'sad', gaze: 0.6, arms: 'down' }, -1.48), P('mum', 0.66, { expr: 'sad', gaze: -0.6, arms: 'down' }, -1.48), P('dad', 0, (tl, t) => ({ expr: 'grin', gaze: 0, arms: 'up' }), -2.75)], { rain: 34.5, p: { hoard: [0, 0.78, -1.95, 1.05], n30: slam(0, 2.12, -1.9, 34.64, 1.0) } }),
  // "In exchange, we had to accept that he was"
  S(36.24, 'study', 'push', docCam(-0.02), [], { p: { doc: docAt }, fx: (t) => doc('terms', seg(t, 36.35, 36.55), seg(t, 37.3, 37.5)) }),
  // "starting a new life,"  - the new family picture goes up
  S(37.76, 'home2', 'pull', mv([-0.16, 1.62, 1.5], [0.03, 1.58, 1.15], [0, 1.5, -2.2], 47, [0, 1.3, ZS]), [P('dadCas', -0.52, { expr: 'laugh', gaze: 0.6, arms: 'up', bob: true }, -2.05), P('lady', 0.52, { expr: 'laugh', gaze: -0.6, arms: 'clap', bob: true }, -2.05), P('kid', 0, { expr: 'laugh', gaze: 0, arms: 'up', bob: true }, -2.62, (tl) => 0.62 + 0.07 * Math.abs(Math.sin(tl * 8)))], { p: { newport: (t) => [0, 2.5, -3.32, 0.86, 0, 0.1 * (1 - seg(t, 37.9, 38.3)) + 0.03 * spring(t, 38.3, 2.5, 4)] } }),
  // "and we would never be part of it again."  - outside, in the snow
  S(38.9, 'porch', 'pull', mv([0.2, 1.56, 0.5], [-0.02, 1.68, 1.35], [0, 1.6, -2.4], 48, [0, 1.3, ZS]), [P('him', -0.5, (tl, t) => ({ expr: 'sad', gaze: 0.7, arms: 'down' }), ZS), P('mum', 0.5, { expr: 'sad', gaze: -0.7, arms: 'hold' }, ZS)], { fx: snowAt }),
  // "I asked him what that meant for the future."
  S(40.44, 'study', 'whip 1', mv([-0.18, 1.46, 1.2], [0.04, 1.4, 0.8], [0, 1.2, -1.75], 46, [0, 1.25, -1.65]), [P('him', -0.44, (tl, t) => ({ expr: 'sad', gaze: 1, arms: t < 41.2 ? 'point' : 'give', talk: t < 41.7 }), -1.6), P('dad', 0.44, (tl, t) => ({ expr: 'bored', gaze: t < 41.3 ? -1 : 0.6, arms: 'cross' }), -1.6)]),
  // "Would he come to my wedding?"
  S(41.92, 'wed', 'pull', mv([-0.14, 1.48, 2.0], [0.06, 1.44, 1.75], [0.06, 1.16, -2.0], 47, [0, 1.2, -2.0]), [P('himWed', -0.55, (tl, t) => ({ expr: t < 42.3 ? 'grin' : 'sad', gaze: t < 42.3 ? 0 : 1, arms: 'down' }), -2.05), P('herWed', 0.02, (tl, t) => ({ expr: t < 42.3 ? 'grin' : 'sad', gaze: t < 42.3 ? 0 : 1, arms: 'hold', prop: 'bouquet' }), -2.05)], { p: { seat: [0.55, 0, -1.9, 1.12, -0.2] }, fix: 1 }),
  // "Would we still celebrate holidays together?"
  S(42.84, 'dining', 'push', mv([0.18, 1.6, 1.4], [-0.02, 1.54, 1.05], [0, 1.34, -2.2], 47, [0, 1.2, ZT]), [P('him', -0.62, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'down', hat: true })), P('mum', 0.62, { expr: 'sad', gaze: -1, arms: 'down' })], { p: { xtree: [0, 0, -3.0, 1.08], seat: [0, 0.32, -2.1, 1.0], turkey: TK } }),
  // "His answer was simple."
  S(44.6, 'study', 'push', on(0, -2.4, HA, 2.0, 1.3, 0.05, 38, 0.02), [P('dad', 0, (tl, t) => ({ expr: 'bored', gaze: 0, arms: 'cross' }), -2.55)], { mood: 'night' }),
  // "He told me he wasn't my father anymore."  - he falls out of the picture. Silence.
  S(45.66, 'dining', 'push', mv([-0.12, 2.28, -0.05], [0.0, 2.26, -0.5], [-0.06, 2.06, -3.3], 47, [0, 2.4, -3.3], 0.004), [], { mood: 'night', p: { port: PW, cutHim: (t) => { const q = t - FALL; if (q < 0) return [0, 0, 0, 0]; const u = clamp(q / 1.15), e = u * u; return [PW[0] + HIMP[0] - 0.12 * Math.sin(q * 5) * u, PW[1] + HIMP[1] - 1.75 * e, PW[2] + 0.06 + 0.35 * smooth(clamp(q / 0.35)), u >= 1 ? 0 : 1, 0.5 * Math.sin(q * 4.2) * u, 0.75 * u * Math.sin(q * 3.1 + 0.4)]; } }, fx: (t) => drawPort(t < FALL ? 1 : 0, 1, seg(t, 45.8, FALL - 0.04) * (t < FALL ? 1 : 0), 0, 0) }),
  // "I couldn't understand how someone"
  S(47.74, 'dining', 'pull', mv([0.12, 1.6, 1.15], [-0.03, 1.58, 1.45], [0, 1.4, -2.6], 47, [0, 1.35, ZS]), [P('him', 0, (tl, t) => ({ expr: 'sad', gaze: 0, arms: 'down', gazeY: t < 48.3 ? 1 : 0 }), -2.2)], { mood: 'night', p: { port: PW }, fx: () => drawPort(0, 1) }),
  // "who had been such a big part of my childhood"
  S(48.84, 'park', 'pull', mv([-0.2, 1.3, 1.35], [0.04, 1.34, 1.05], [0, 1.24, ZS], 47, [0, 1.1, ZS]), [P('himKid', -0.36, { expr: 'laugh', gaze: 1, arms: 'up', bob: true }, ZS, (tl) => 0.07 * Math.abs(Math.sin(tl * 6))), P('dadCas', 0.36, { expr: 'laugh', gaze: -1, arms: 'wave', bob: true }, ZS)], { mood: 'flash', p: { kite: (t) => [-0.5 + 0.12 * Math.sin(t * 1.9), 2.2 + 0.08 * Math.sin(t * 2.7), -2.6, 0.95, 0.3, 0.3 + 0.16 * Math.sin(t * 2.2)] } }),
  // "could suddenly decide that we meant nothing to him."  - he just walks off
  S(50.88, 'park', 'push', mv([0.12, 1.22, 1.0], [-0.06, 1.16, 0.7], [0.06, 1.06, -2.0], 46, [-0.2, 0.95, ZS], 0.006, [0.0, 1.0, -2.0]), [P('himKid', -0.28, (tl, t) => ({ expr: t < 51.4 ? 'full0' : 'sad', gaze: t < 52.2 ? 1 : 0, arms: 'down' }), ZS), P('dadCas', (tl) => 0.34 + 0.42 * tl, { expr: 'bored', gaze: 1, arms: 'down', walk: true }, (tl) => ZS - 1.15 * tl)], { mood: 'flash' }),
  // "When I shared the story on Reddit,"
  S(52.86, 'room', 'whip 1', mv([-0.18, 1.5, 1.3], [0.03, 1.44, 0.9], [0, 1.24, ZS], 46, [0, 1.2, ZS]), [P('him', -0.44, (tl, t) => ({ expr: 'sad', gaze: 0, gazeY: 1, arms: 'hold', prop: 'phone' }), ZS), P('herHood', 0.44, { expr: 'sad', gaze: -1, arms: 'hold' }, ZS)]),
  // "people told me to take the money and walk away,"
  S(54.16, 'room', 'push', mv([-0.14, 1.58, 0.62], [0.03, 1.5, 0.3], [0, 1.34, -1.7], 47, [0, 1.5, -1.7], 0.003), [], { p: { phone: [0, 1.5, -1.7, 1, 0.0] }, fx: (t) => phone([seg(t, 54.3, 54.5), seg(t, 54.84, 55.04), seg(t, 55.3, 55.5)]) }),
  // "but I didn't see it that way."
  S(55.9, 'room', 'pull', mv([0.16, 1.5, 1.25], [-0.03, 1.44, 0.9], [0, 1.24, ZS], 46, [0, 1.2, ZS]), [P('him', -0.44, (tl, t) => ({ expr: 'squint', gaze: Math.sin(t * 11) * 0.8, arms: 'cross' }), ZS), P('herHood', 0.44, { expr: 'sad', gaze: -1, arms: 'down' }, ZS)]),
  // "My mother was considering the offer because it would secure her future."
  S(56.96, 'dining', 'whip 1', mv([-0.3, 1.48, 0.7], [0.08, 1.4, 0.3], [-0.02, 1.16, -2.0], 46, [0, 1.15, -2.0]), [P('mum', 0, (tl, t) => ({ expr: t < 58.5 ? 'confused' : 'sad', gaze: t < 57.8 ? -0.7 : t < 58.7 ? 0.7 : 0, gazeY: 1, arms: 'hold' }))], { p: { port: PW, sheet: [-0.42, 0.755, -1.42, 1.0, 0.2], pen: [-0.2, 0.77, -1.4, 0.8], hoard: (t) => [0.42, 0.755, -1.45, 0.62 * pop(t, 58.62, 0.3)], house: (t) => [0.45, 0.755 + 0.16 * pop(t, 59.0, 0.25), -1.45, 0.8 * pop(t, 59.0, 0.25), -0.3] }, fx: () => drawPort(0, 1) }),
  // "I felt like accepting it meant putting a price"  - the tag drops round his neck
  S(59.76, 'stage', 'whip -1', mv([-0.14, 1.3, 0.8], [0.03, 1.22, 0.5], [0, 0.93, -2.0], 45, [0, 1.2, -2.0]), [P('him', 0, (tl, t) => ({ expr: t < 61.05 ? 'sad' : 'full0', gaze: 0, gazeY: t < 61.05 ? 0 : 1, arms: 'down' }), -2.0)], { p: { tagH: (t) => { const q = seg(t, 60.86, 61.14); return [0, 0.8 + 1.6 * (1 - q * q), -1.86, t < 60.86 ? 0 : 0.78, 0, 0.32 * spring(t, 61.14, 1.6, 2.4)]; } } }),
  // "on the relationship I thought I had with my father,"
  S(61.42, 'stage', 'push', mv([0.16, 1.7, 0.4], [-0.03, 1.62, 0.0], [0, 1.44, -2.4], 47, [0, 1.6, -2.4], 0.005), [], { p: { port: [0, 1.7, -2.45, 1.05], tagR: (t) => { const q = seg(t, 61.56, 61.8); return [0.04, 1.22 + 1.3 * (1 - q * q), -2.28, 1.25, 0, 0.26 * spring(t, 61.8, 1.4, 1.7) - 0.05]; } }, fx: () => drawPort(1, 1) }),
  // "and there was another concern."
  S(63.4, 'study', 'pull', mv([-0.16, 1.46, 1.2], [0.03, 1.42, 0.85], [0, 1.24, -1.75], 46, [0, 1.25, -1.65]), [P('him', -0.44, (tl, t) => ({ expr: t < 63.8 ? 'squint' : 'smug', gaze: 1, arms: t < 63.8 ? 'down' : 'idea', talk: true }), -1.6), P('herSuit', 0.44, (tl, t) => ({ expr: 'judge', gaze: -1, arms: 'cross' }), -1.6)]),
  // "His company was privately owned,"
  S(64.54, 'ice', 'pull', mv([-0.2, 2.24, 0.2], [0.03, 2.16, 0.0], [0, 2.04, -2.5], 47, [0, 2.1, -2.5]), [], { p: { private: (t) => [0.1, 1.82, -2.2, t < 65.1 ? 0 : pop(t, 65.1, 0.2), 0, -0.12] }, fx: bubAt }),
  // "so we didn't actually know its full value."  - and down we go
  S(65.92, 'ice', 'push', mv([0.03, 2.1, 0.25], [-0.03, 0.95, 0.55], [0, 1.96, -2.5], 48, [0, 1.0, -2.4], 0.005, [0, 0.72, -2.5]), [], { p: { private: [0.1, 1.82, -2.2, 1, 0, -0.12], qq: slam(0, 0.98, -1.85, 66.78) }, fx: bubAt }),
  // "I even said we should get everything properly evaluated"
  S(67.6, 'dining', 'pull', mv([-0.18, 1.54, 1.2], [0.03, 1.48, 0.8], [0, 1.24, ZT], 46, [0, 1.2, ZT]), [P('him', -0.44, (tl, t) => ({ expr: t < 68.3 ? 'grin' : 'squint', gaze: t < 68.3 ? 1 : 0.5, arms: t < 68.3 ? 'point' : 'give', gazeY: t < 68.3 ? 0 : 1, talk: true })), P('mum', 0.46, (tl, t) => ({ expr: t < 68.8 ? 'confused' : 'neutral', gaze: -1, arms: 'hold' }))], { p: { port: PW, sheet: [0.0, 0.755, -1.42, 1.1, 0], mag: (t) => [-0.12 + 0.18 * Math.sin((t - 68.3) * 2.6), 0.98, -1.3, pop(t, 68.35, 0.25) * 0.9, 0, 0.1 * Math.sin(t * 3)] }, fx: () => drawPort(0, 1) }),
  // "before my mother signed anything."
  S(69.56, 'study', 'push', docCam(-0.02), [], { p: { doc: docAt, pen: (t) => { const u = easeInOut(seg(t, 69.6, 70.2)), h = seg(t, 70.22, 70.34); return [-0.3 + 0.01 * Math.sin(t * 30) * (1 - h), 1.46 + lerp(0.12, -0.13, u) + 0.16 * h, -1.5, 1.15]; } }, fx: (t) => doc('sign', seg(t, 70.2, 70.34)), stamp: 70.34 }),
  // ================= PAYOFF
  // "$30 million sounds like a dream,"
  S(71.2, 'stage', 'pull', mv([0.2, 1.62, 0.85], [-0.03, 1.58, 1.25], [0, 1.42, -2.0], 47, [0, 1.5, -1.9]), [P('him', 0, (tl, t) => ({ expr: t < 72.3 ? 'grin' : 'happy', gaze: 0, gazeY: -0.5, arms: 'up', bob: true }), -2.3, 0.3)], { rain: 71.0, p: { hoard: [0, 0.02, -1.95, 2.3], n30: slam(0, 2.24, -1.9, 71.34, 0.92) } }),
  // "but imagine finding out that your own father"
  S(73.24, 'dining', 'push', mv([-0.18, 1.6, 1.25], [0.03, 1.56, 0.85], [0, 1.36, -2.6], 47, [0, 1.35, -2.2]), [P('him', 0, (tl, t) => ({ expr: 'sad', gaze: t < 74.2 ? -0.5 : 0, arms: 'down' }), -2.2)], { mood: 'night', p: { port: PW }, fx: () => drawPort(1, 1) }),
  // "thinks that's all it takes to erase you from his life."
  S(75.0, 'dining', 'push', mv([0.1, 2.3, -0.1], [-0.2, 2.28, -0.75], [0, 2.1, -3.3], 47, [0, 2.4, -3.3], 0.004, [-0.24, 2.14, -3.3]), [], { p: { port: PW, eraser: (t) => { const e = seg(t, 75.3, 76.75), [x, y] = erAt(e), k = smooth(seg(t, 75.0, 75.3)), o = seg(t, 76.8, 77.05); return [PW[0] + (SP.him[0] + x * 0.9 - 500) * 0.0015 + 0.5 * (1 - k), PW[1] + (400 - SP.him[1] - y * 0.9) * 0.0015 - 0.4 * (1 - k) - 1.2 * o * o, PW[2] + 0.12, 0.95, 0, 0.25 + 0.15 * Math.sin(t * 13)]; } }, fx: (t) => drawPort(1, 1, 0, seg(t, 75.3, 76.75)) }),
  // "Would you accept the money,"
  S(77.44, 'stage', 'pull', mv([-0.18, 1.5, 1.35], [0.03, 1.44, 1.05], [0, 1.22, -2.0], 46, [0, 1.25, -1.95]), [P('him', -0.44, (tl, t) => ({ expr: 'neutral', gaze: 0, arms: 'give', talk: true }), -1.95), P('her', 0.44, (tl, t) => ({ expr: 'judge', gaze: 0, arms: 'cross' }), -1.95)], { p: { hoard: [0, 0.02, -1.5, 1.2] } }),
  // "or would you refuse it?"  - the pen waits
  S(78.4, 'study', 'push', docCam(0.02), [], { p: { doc: docAt, pen: (t) => { const u = easeInOut(seg(t, 78.5, 78.72)) , v = easeInOut(seg(t, 78.8, 79.08)); return [-0.29 + 0.012 * Math.sin(t * 5), 1.46 + lerp(0.34, 0.24, u) - 0.23 * v + 0.012 * Math.sin(t * 6), -1.5, 1.1]; } }, fx: (t) => doc('choice', seg(t, 78.5, 78.75), seg(t, 78.95, 79.2)) }),
];
export const total = 79.8;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.fix || s.cam.on || s.cast.length > 3 || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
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
const NOTE_K = [[-0.5, 0.0], [0.48, 0.1], [-0.2, 0.28], [0.22, 0.3], [0, 0.12]];
function dress(s, t) {
  const tl = t - s.at;
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  for (const k in DYN) DYN[k].visible = false;
  disL.forEach((l) => { l.intensity = 0; });
  for (const k in s.p || {}) { if (!s.p[k]) continue; const v = typeof s.p[k] === 'function' ? s.p[k](t, tl) : s.p[k]; show(k, ...v); }
  if (s.fx) s.fx(t, tl);
  if (s.cal) { const [a, d, n] = s.cal, i = flip(t, a, d, n), q = clamp((t - a - i * d) / 0.08); drawCal(i); show('cal', 0, 1.22, -1.7, 1); calG.rotation.x = -0.12 * (1 - q); calG.position.y = 1.22 + 0.014 * Math.sin(q * Math.PI); }
  cashRain.forEach((m, i) => { const q = s.rain !== undefined ? t - s.rain - 0.5 * hash(i * 3) : -1; m.visible = q > 0; if (q <= 0) return; const p = (q * (0.5 + 0.25 * hash(i))) % 1.15; m.position.set((hash(i * 7) - 0.5) * 2.4 + 0.08 * Math.sin(q * 5 + i), 3.2 - p * 2.75, -2.95 + 1.35 * hash(i * 11)); m.rotation.set(q * 4 + i, q * 3 + i * 2, i); });
  confetti.forEach((m, i) => { const q = s.confetti ? t - s.confetti - 0.1 * hash(i) : -1; m.visible = q > 0; if (q <= 0) return; m.position.set((hash(i * 3) - 0.5) * 2.2 * (0.4 + 0.6 * easeOut(clamp(q / 0.5))), 1.5 + 1.2 * easeOut(clamp(q / 0.45)) * (0.4 + 0.6 * hash(i * 5)) - 0.75 * q * q, -2.4 + 1.0 * hash(i * 7)); m.rotation.set(q * 7 + i, q * 5, i); });
  stars.forEach((m) => { m.visible = false; });
  heartM.forEach((m, i) => { m.visible = !!s.hearts; if (!s.hearts) return; const q = (tl * 0.7 + i / heartM.length) % 1, [hx, hy] = NOTE_K[i % 5]; m.position.set(s.hearts[0] + hx * 0.75 + 0.05 * Math.sin(t * 3 + i), s.hearts[1] + hy + 0.55 * q, s.hearts[2]); m.scale.setScalar(Math.max(0.01, 0.9 * Math.sin(Math.PI * q))); m.rotation.z = 0.25 * Math.sin(t * 2.4 + i * 2); });
  puffs.forEach((m) => { m.visible = false; });
}
const heartM = (() => { const s = new THREE.Shape(); s.moveTo(0, -0.1); s.bezierCurveTo(-0.16, 0.02, -0.1, 0.12, 0, 0.05); s.bezierCurveTo(0.1, 0.12, 0.16, 0.02, 0, -0.1); const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 2 }); return Array.from({ length: 7 }, () => { const m = add(g, mat(0xf0406a, 0.35, 0, { emissive: 0x601024 }), 0, 0, 0, scene, false); m.visible = false; return m; }); })();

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
  const E = SETS[s.set], night = s.mood === 'night', dim = night ? 0.42 : 1, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim; if (night) hemi.color.set(0x8a90ff);
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * (night ? 0.12 : 1); sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (night ? 0.8 : 1);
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
  if (s.stamp !== undefined) { const e = 0.02 * spring(t, s.stamp, 9, 11); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set("30 15 father disappear forever worst perfect 26 great dad thanksgiving truth affair eight six-year-old daughter woman completely loved more emotional attachment finished divorce deal house cash combined exchange new never future wedding holidays simple anymore understand childhood nothing reddit money away didn't considering secure accepting price relationship concern privately value evaluated signed dream imagine own erase accept refuse".split(' '));
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { if (cur.length && (/^\$/.test(w[0]) || [...cur, w].map((x) => x[0]).join(' ').length > 17)) { CHUNKS.push(cur); cur = []; } cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'-]/g, ''); w.hi = w[3] === 'b' || (!hit && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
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

