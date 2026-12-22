// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const within = (t, spans) => spans.some(([a, b]) => t > a && t < b);
const WORDS = RAW.map((w) => [w[0], w[1], w[2], within(w[1], [[4.3, 5.4], [6.65, 7.3], [8.95, 9.65]]) ? 'b' : within(w[1], [[43.35, 44.75]]) ? 'c' : 'n']);      // b = her words (pink), c = the teacher's (mint)
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95, ZD = -2.32;      // head height, the line most people stand on, and the spot behind her desk
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const kids = (f, z = -1.78) => ['s1', 's2', 's3', 's4'].map((id, i) => P(id, [-0.72, -0.24, 0.24, 0.72][i], f(i), z));
const crew = (f, xs = [-0.86, -0.46, 0.46, 0.86], zs = [-2.3, -2.62, -2.62, -2.3]) => ['c1', 'c2', 'c3', 'c4'].map((id, i) => P(id, xs[i], f(i), zs[i]));

const SHOTS = [
  // ================= HOOK
  // "There was a woman at this school"  - she is playing cards while the queue waits
  S(0, 'office', null, mv([0.02, 1.3, 1.15], [0.1, 1.26, 0.72], [0.0, 1.0, -2.0], 41, [0, 1.1, ZD]), [P('wom', 0, (tl, t) => ({ expr: 'smug', gaze: 0.9, gazeY: 0.5, arms: 'sip', prop: 'cup', bob: true }), ZD), P('c2', -0.74, { expr: 'confused', gaze: 1, arms: 'mug', prop: 'paper' }, -1.36), P('tea', 0.8, (tl, t) => ({ expr: 'awkward', gaze: -1, arms: 'box', prop: 'box' }), -1.36)]),
  // "who had one favorite excuse"
  S(1.44, 'office', 'push', on(0, ZD, HA, 1.9, 1.4, 0.1, 35), [P('wom', 0, (tl, t) => ({ expr: t < 2.2 ? 'smug' : 'sly', gaze: t < 2.1 ? 0.8 : 0, arms: t < 2.1 ? 'down' : 'sip', prop: t < 2.1 ? null : 'nail' }), ZD)]),
  // "for absolutely everything."  - the request tray only grows
  S(2.78, 'office', 'whip -1', mv([-0.56, 1.24, -0.72], [-0.48, 1.18, -0.92], [-0.47, 0.72, -1.66], 46, [-0.47, 0.9, -1.6], 0.004, [-0.47, 0.8, -1.66]), [P('wom', 0.06, { expr: 'smug', gaze: 0.8, arms: 'sip', prop: 'nail' }, ZD)], { inbox: 2.84 }),
  // "I'm too busy."  - straight to camera
  S(4.24, 'office', 'zoom', on(0, ZD, HA + 0.02, 1.72, 1.32, 0.03, 36, 0.0), [P('wom', 0, (tl, t) => ({ expr: t < 5.2 ? 'bored' : 'smug', gaze: 0, talk: t > 4.36 && t < 5.1, arms: 'stop' }), ZD)]),
  // "Need classroom supplies?"  - the cupboard is empty
  S(5.46, 'class', 'whip -1', mv([-1.5, 1.28, 0.85], [-1.36, 1.22, 0.45], [-1.42, 1.0, -2.4], 45, [-1.1, 1.1, -2.3]), [P('tea', -1.08, (tl, t) => ({ expr: 'sad', gaze: t > 6.0 ? 0 : -1, arms: 'box', prop: 'box' }), -2.2)], { stock: 0, chalk: ['empty'] }),
  // "Too busy."  - the card game
  S(6.6, 'office', 'push', mv([0.24, 1.16, 0.12], [0.3, 1.12, -0.1], [0.3, 1.02, -1.7], 47, [0.44, 1.07, -1.7], 0.004), [P('wom', 0.06, (tl, t) => ({ expr: 'grin', gaze: 1, gazeY: 0.5, talk: t > 6.72 && t < 7.2, arms: 'stopL' }), -2.24)]),
  // "Need an answer to an important question?"
  S(7.34, 'hall', 'pull', mv([-0.3, 1.36, 1.0], [-0.02, 1.26, 0.45], [0, 1.08, Z0], 43, [0, 1.1, Z0]), [P('c2', -0.32, (tl, t) => ({ expr: 'confused', gaze: 0.8, arms: 'mug', prop: 'paper', talk: true })), P('c4', 0.4, { expr: 'shock', gaze: -1, arms: 'shrug' }), P('s1', 1.35, (tl) => ({ expr: 'neutral', gaze: -1, walk: true }), -2.6), P('s4', (tl) => -1.7 + tl * 0.35, { expr: 'grin', gaze: 1, walk: true }, -2.7)], { qs: 7.5, qx: -0.32, fit: [-0.34, 0.42, -1.95] }),
  // "Too busy."  - nails
  S(8.88, 'office', 'push', on(0, ZD, HA, 1.75, 1.42, 0.06, 36), [P('wom', 0, (tl, t) => ({ expr: 'bored', gaze: 0.5, gazeY: 0.9, headset: true, talk: t > 9.0 && t < 9.5, arms: 'sip', prop: 'nail' }), ZD)]),
  // "Need something for work?"
  S(9.68, 'office', 'pull', mv([-0.42, 1.3, 0.75], [-0.28, 1.24, 0.35], [-0.42, 1.05, -2.0], 43, [-0.4, 1.1, -2.1]), [P('wom', 0, { expr: 'bored', gaze: -1, arms: 'down' }, ZD), P('c3', -0.92, { expr: 'laugh', gaze: 1, talk: true, arms: 'mug', prop: 'paper' }, -1.8)], { fit: [-0.92, 0.0, -1.9] }),
  // "She'd tell you to wait,"
  S(10.68, 'office', 'push', on(0.02, ZD, HA + 0.02, 1.8, 1.42, 0.06, 36), [P('wom', 0.02, (tl, t) => ({ expr: 'fake', gaze: -0.7, talk: true, arms: 'finger' }), ZD)]),
  // "then never get back to you."  - on the bench, for a very long time
  S(11.62, 'hall', 'pull', mv([-0.42, 1.42, 0.85], [-0.24, 1.42, 0.5], [-0.2, 1.24, -2.4], 46, [-0.4, 1.1, -2.2]), [P('c3', -0.42, (tl, t) => ({ expr: t < 12.05 ? 'neutral' : 'tired', gaze: 0, arms: 'mug', prop: 'paper', web: t > 12.05 }), -2.2)], { hallc: [11.7, 12.75], bench: true, dust: 12.05 }),
  // "And the worst part was that if you eventually"
  S(12.85, 'class', 'pull', mv([-0.55, 1.34, 0.95], [-1.3, 1.26, 0.6], [-0.4, 1.06, -2.4], 45, [-1.0, 1.1, -2.2], 0.006, [-1.38, 1.02, -2.4]), [P('tea', (tl) => 0.1 - 1.0 * smooth(clamp(tl / 1.35)), (tl, t) => ({ expr: 'grin', gaze: -1, walk: tl < 1.35, arms: 'box', prop: 'boxfull', bob: true }), -2.15)], { stock: 0, chalk: ['empty'] }),
  // "solved the problem yourself,"  - shelf after shelf
  S(14.4, 'class', 'push', mv([-1.42, 1.24, 0.42], [-1.34, 1.18, 0.12], [-1.38, 0.98, -2.6], 46, [-1.4, 1.0, -2.6]), [P('tea', -1.1, (tl, t) => ({ expr: t > 15.1 ? 'laugh' : 'grin', gaze: -0.6, arms: t > 15.1 ? 'up' : 'give' }), -2.35)], { stock: 14.42, stars: [-1.1, 1.15, -2.3, 15.12], chalk: ['lesson'] }),
  // "she'd complain that you hadn't"
  S(15.84, 'class', 'whip 1', mv([-0.3, 1.26, 0.35], [-0.12, 1.2, 0.0], [-0.1, 1.05, Z0], 43, [0, 1.1, Z0]), [P('wom', (tl) => 0.95 - 0.57 * smooth(clamp(tl / 0.42)), (tl, t) => ({ expr: 'angry', gaze: -1, talk: true, walk: tl < 0.42, arms: 'accuseL' })), P('tea', -0.42, (tl, t) => ({ expr: 'shock', gaze: 1, arms: 'down' }))], { shakeS: 0.4, fit: [-0.42, 0.4, -1.95] }),
  // "waited for her."
  S(16.96, 'class', 'push', on(-0.42, Z0, HA, 1.7, 1.35, 0.06, 36), [P('tea', -0.42, (tl, t) => ({ expr: 'twitch', gaze: 0.5, arms: 'down' })), P('wom', 0.36, { expr: 'angry', gaze: -1, talk: true, arms: 'accuseL' })]),
  // "One teacher finally"  - walking at us
  S(17.7, 'hall', 'pull', mv([-0.14, 1.34, 1.0], [0.05, 1.28, 0.75], [0, 1.04, -2.0], 42, [0, 1.1, -2.0]), [P('tea', 0, (tl, t) => ({ expr: 'squint', gaze: 0, walk: true }), (tl) => -2.75 + 0.62 * tl), P('s3', -1.25, { expr: 'shock', gaze: 1, arms: 'hold' }, -2.75), P('s2', 1.2, { expr: 'shock', gaze: -1, arms: 'cover' }, -2.75)]),
  // "decided he'd had enough."
  S(18.52, 'hall', 'push', on(0, -2.0, HA + 0.02, 1.7, 1.2, 0.05, 35, 0.0), [P('tea', 0, (tl, t) => ({ expr: t < 19.3 ? 'angry' : 'squint', gaze: 0, arms: t > 19.3 ? 'cross' : 'down' }), -2.0)]),
  // ================= BUILD: the Monday coffee run
  // "Every Monday, the staff ordered"
  S(20.04, 'staff', 'pull', mv([0.42, 1.52, 0.75], [0.18, 1.46, 1.05], [0.12, 1.3, -2.6], 51, [0, 1.2, -2.3]), [P('tea', -0.27, { expr: 'laugh', gaze: 1, arms: 'wave', bob: true }, -2.3), P('c1', -0.74, { expr: 'laugh', gaze: 1, arms: 'clap', bob: true }, -2.5), P('c2', 0.3, { expr: 'grin', gaze: -1, arms: 'guns', bob: true }, -2.3), P('c3', 0.78, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true }, -2.5)], { sclock: [8, 40, 0], fit: [-0.78, 0.8, -2.45] }),
  // "Starbucks together."  - the cups line up
  S(21.46, 'cafe', 'push', mv([-0.12, 1.56, 0.5], [0.03, 1.48, 0.2], [-0.06, 1.24, -1.85], 47, [0, 1.15, -1.82], 0.004, [0.0, 1.2, -1.85]), [], { cupsAt: 21.5, steamC: true }),
  // "Everyone submitted their drinks,"
  S(22.46, 'staff', 'push', mv([0.02, 1.25, 0.1], [0.08, 1.23, -0.14], [0.1, 1.15, -0.78], 40, [0.1, 1.18, -0.78], 0.008), [P('c1', -0.55, { expr: 'laugh', gaze: 1, arms: 'hold', prop: 'phone', bob: true }, -2.3), P('c4', 0.8, { expr: 'grin', gaze: -1, arms: 'hold', prop: 'phone', bob: true }, -2.3)], { phone: [0.1, 1.2, -0.78], ph: (t) => ['chat', seg(t, 22.5, 23.5)] }),
  // "and their boss paid for the order."
  S(23.72, 'staff', 'pull', mv([-0.2, 1.4, 0.75], [0.02, 1.32, 0.35], [0, 1.12, -2.1], 47, [0, 1.1, Z0]), [P('boss', 0, (tl, t) => ({ expr: 'grin', gaze: 0, arms: 'raise', prop: 'cardpay', bob: true })), ...crew((i) => ({ expr: 'laugh', gaze: i < 2 ? 1 : -1, arms: ['clap', 'up', 'clap', 'up'][i], bob: true }))], { conf: 24.1, stars: [0.3, 1.25, -1.9, 24.0], fit: [-0.84, 0.84, -2.3] }),
  // "But this woman always waited"
  S(24.92, 'staff', 'push', on(0.3, Z0, HA, 2.0, 1.55, 0.12, 36), [P('wom', 0.3, (tl, t) => ({ expr: 'smug', gaze: -0.2, gazeY: 0.8, arms: 'hold', prop: 'phone', headset: true, bob: true })), P('c2', -0.42, { expr: 'bored', gaze: 1, arms: 'cross' }, -2.6)], { sclock: [8, 55, 0] }),
  // "until the last second"  - 8:59:5x
  S(26.24, 'staff', 'whip -1', mv([-0.5, 2.0, -2.2], [-0.42, 1.98, -2.5], [-0.42, 1.99, -3.34], 46, [-0.42, 2.05, -3.34], 0.003), [], { sclockF: (t) => [8, 59, 51 + 9 * clamp(Math.floor((t - 26.2) * 7.7) / 9)] }),
  // "to place hers, holding everyone up."
  S(27.42, 'staff', 'pull', mv([0.26, 1.38, 0.85], [0.02, 1.3, 0.45], [0.02, 1.1, -2.1], 48, [0, 1.1, Z0]), [P('wom', 0.05, (tl, t) => ({ expr: 'sly', gaze: Math.sin(t * 4) * 0.8, gazeY: 0.3, arms: 'eat' }), -1.8), ...crew((i) => ({ expr: ['tired', 'yawn', 'bored', 'angry'][i], gaze: i < 2 ? 0.8 : -0.8, arms: ['cheeks', 'cover', 'cross', 'hips'][i] }))], { sclock: [9, 12, 0], qs: 28.2, qx: 0.05, qz: -1.78, fit: [-0.84, 0.84, -2.3] }),
  // "So one Monday, the teacher gave her"
  S(29.18, 'staff', 'push', mv([-0.16, 1.26, 0.4], [0.06, 1.2, 0.0], [0, 1.05, Z0], 42, [0, 1.1, Z0]), [P('tea', -0.38, (tl, t) => ({ expr: 'grin', gaze: 1, talk: true, arms: t > 30.2 ? 'finger' : 'give' })), P('wom', 0.38, (tl, t) => ({ expr: 'bored', gaze: t < 30.3 ? 0.8 : -0.8, arms: 'down' }))], { sclock: [8, 50, 0] }),
  // "10 minutes to submit her order."  - the countdown
  S(30.92, 'staff', 'push', mv([0.03, 1.25, 0.08], [0.09, 1.23, -0.18], [0.1, 1.15, -0.78], 40, [0.1, 1.18, -0.78], 0.008), [P('wom', 0.72, { expr: 'smug', gaze: 0.8, arms: 'sip', prop: 'nail' }, -2.4)], { phone: [0.1, 1.2, -0.78], ph: (t) => ['timer', smooth(seg(t, 31.35, 32.4))] }),
  // "She ignored him."
  S(32.44, 'staff', 'pull', on(0.3, Z0, HA, 1.75, 1.45, 0.08, 36), [P('wom', 0.3, (tl, t) => ({ expr: t < 33.0 ? 'smug' : 'sly', gaze: 0.9, headset: true, arms: 'dance', bob: true })), P('tea', -0.42, { expr: 'full0', gaze: 1, arms: 'down' }, -2.35)], { sclock: [9, 0, 0] }),
  // "He placed the order without her."
  S(33.38, 'staff', 'push', mv([0.03, 1.24, 0.06], [0.08, 1.22, -0.2], [0.1, 1.15, -0.78], 40, [0.1, 1.18, -0.78], 0.008), [P('tea', -0.5, { expr: 'sly', gaze: 0.6, arms: 'cross' }, -2.3)], { phone: [0.1, 1.2, -0.78], ph: (t) => ['place', seg(t, 33.45, 34.5)], tap: 33.92 }),
  // "She was furious."  - everybody has a cup
  S(34.66, 'staff', 'zoom', on(0, Z0, HA + 0.04, 1.95, 1.5, 0.04, 39, 0.0), [P('wom', 0, (tl, t) => ({ expr: 'scream', gaze: 0, arms: 'both' })), P('c1', -0.72, { expr: 'smug', gaze: 1, arms: 'sip', prop: 'cup' }, -2.5), P('c4', 0.74, { expr: 'shock', gaze: -1, arms: 'glass', prop: 'cup' }, -2.5)], { shakeS: 0.8, steam: [0, 1.38, -1.97], sclock: [9, 20, 0] }),
  // ================= EXPLANATION: the taste of her own medicine
  // "But instead of arguing,"
  S(36.14, 'staff', 'pull', mv([-0.22, 1.26, 0.5], [-0.04, 1.2, 0.15], [0, 1.05, Z0], 42, [0, 1.1, Z0]), [P('tea', -0.38, (tl, t) => ({ expr: 'smug', gaze: 0, arms: 'sip', prop: 'cup' })), P('wom', 0.4, { expr: 'scream', gaze: -1, arms: 'accuseL' })], { shakeS: 0.2, sclock: [9, 21, 0] }),
  // "he decided to give her exactly"
  S(37.28, 'staff', 'push', on(-0.38, Z0, HA + 0.02, 1.7, 1.22, 0.05, 35, 0.0), [P('tea', -0.38, (tl, t) => ({ expr: t < 37.7 ? 'smug' : 'sly', gaze: t < 37.7 ? 0 : 0.5, arms: 'clap' }))]),
  // "what she'd been giving everyone else."  - return to sender
  S(38.5, 'class', 'pull', mv([-0.14, 1.6, 0.5], [0.05, 1.56, 0.1], [0, 1.46, -3.36], 50, [0, 1.6, -3.36], 0.003), [], { chalk: ['flip', (t) => seg(t, 38.55, 40.05)] }),
  // "For the entire week,"
  S(40.16, 'hall', 'push', mv([-0.14, 1.26, 1.0], [0.04, 1.2, 0.7], [0, 1.1, -1.2], 42, [0, 1.2, -1.2], 0.004), [], { cal: (t) => seg(t, 40.25, 41.1) }),
  // "whenever she approached him,"
  S(41.24, 'hall', 'pull', mv([0.3, 1.32, 0.85], [0.02, 1.24, 0.35], [0.02, 1.05, Z0], 43, [0, 1.1, Z0]), [P('tea', -0.38, { expr: 'neutral', gaze: 0.2, gazeY: 0.8, arms: 'sip', prop: 'cup' }), P('wom', (tl) => 1.25 - 0.85 * smooth(clamp(tl / 0.75)), (tl, t) => ({ expr: 'fake', gaze: -1, walk: tl < 0.75, talk: t > 41.9, arms: 'mug', prop: 'paper' })), P('s3', -1.4, { expr: 'neutral', gaze: 1 }, -2.75)], { fit: [-0.38, 0.42, -1.95] }),
  // "he responded with,"
  S(42.3, 'hall', 'push', on(-0.38, Z0, HA, 1.95, 1.6, 0.08, 36), [P('tea', -0.38, (tl, t) => ({ expr: t < 42.85 ? 'neutral' : 'smug', gaze: t < 42.6 ? 0 : 0.8, gazeY: t < 42.6 ? 0.8 : 0, arms: 'down' })), P('wom', 0.38, { expr: 'fake', gaze: -1, arms: 'mug', prop: 'paper' })]),
  // "I'm busy. Give me a moment."  - her own shot, his turn
  S(43.3, 'hall', 'zoom', on(-0.38, Z0, HA + 0.02, 1.72, 1.3, 0.03, 36, 0.0), [P('tea', -0.38, (tl, t) => ({ expr: t < 44.5 ? 'bored' : 'smug', gaze: 0, talk: (t > 43.4 && t < 43.9) || (t > 43.98 && t < 44.6), arms: t < 43.95 ? 'stop' : 'finger' }))]),
  // "Then, something unexpected happened."
  S(44.8, 'hall', 'whip 1', on(0.38, Z0, HA + 0.02, 1.95, 1.4, 0.06, 36), [P('wom', 0.38, (tl, t) => ({ expr: t < 45.35 ? 'full0' : t < 46.05 ? 'twitch' : 'confused', gaze: t < 45.4 ? 0 : Math.sin(t * 7) * 0.9, arms: 'mug', prop: 'paper' }))]),
  // "His co-workers started doing it too."
  S(46.66, 'staff', 'pull', mv([0.3, 1.44, 0.75], [0.0, 1.36, 0.35], [0, 1.16, -2.1], 49, [0, 1.1, Z0]), [P('wom', 0, (tl, t) => ({ expr: 'shock', gaze: [-1, -0.7, 0.7, 1][flip(t, 46.85, 0.3, 4)], arms: t < 47.4 ? 'accuseL' : 'cheeks' }), -1.85), ...crew((i) => (tl, t) => ({ expr: 'bored', gaze: 0, arms: t > 46.8 + i * 0.3 ? (i < 2 ? 'stopL' : 'stop') : 'down', talk: t > 46.8 + i * 0.3 }))], { bubs: [46.82, 0.3, [[-0.82, 1.74, -2.2], [-0.36, 2.02, -2.52], [0.46, 2.02, -2.52], [0.92, 1.74, -2.2]]], sclock: [10, 5, 0], fit: [-0.84, 0.84, -2.3] }),
  // "Eventually, even"
  S(48.42, 'class', 'pull', mv([0.2, 1.4, 1.0], [0.04, 1.3, 0.62], [0, 0.98, -1.9], 47, [0, 0.9, -1.8]), [...kids((i) => ({ expr: 'neutral', gaze: [0.8, 0.4, -0.4, -0.8][i], arms: 'down' })), P('wom', 0, { expr: 'laugh', gaze: 0, talk: true, arms: 'wave' }, -2.65)], { desks: true, chalk: ['lesson'], fit: [-0.68, 0.68, -1.78] }),
  // "the students joined in."
  S(49.24, 'class', 'push', mv([-0.42, 1.12, 0.72], [0.3, 1.06, 0.55], [-0.36, 0.86, -1.8], 47, [0, 0.9, -1.8], 0.006, [0.3, 0.86, -1.8]), [...kids((i) => (tl, t) => ({ expr: t > 49.32 + i * 0.13 ? 'laugh' : 'grin', gaze: 0, prop: t > 49.32 + i * 0.13 ? 'busy' : null, bob: true })), P('wom', 0, (tl, t) => ({ expr: 'shock', gaze: 0, arms: 'cheeks' }), -2.65)], { desks: true, chalk: ['lesson'], shakeS: 0.15, nofit: true }),
  // "After an entire week of being ignored,"
  S(50.42, 'hall', 'pull', mv([-0.3, 1.42, 0.7], [0.08, 1.36, 1.15], [0, 1.12, -2.1], 48, [0, 1.1, -2.1]), [P('wom', 0, (tl, t) => ({ expr: 'sad', gaze: Math.sin(t * 3.4), arms: 'shrug', talk: t > 50.8 }), -2.0), P('c2', (tl) => -1.35 + tl * 0.22, { expr: 'bored', gaze: -1, arms: 'hold', prop: 'phone', walk: true }, -2.55), P('c1', (tl) => 0.72 + tl * 0.3, { expr: 'smug', gaze: 1, arms: 'glass', prop: 'cup' }, -2.5), P('s1', (tl) => 1.55 - tl * 0.12, { expr: 'laugh', gaze: 1, walk: true }, -2.7), P('s4', (tl) => -0.72 - tl * 0.22, { expr: 'grin', gaze: -1, walk: true }, -2.75)]),
  // "the woman broke down crying."
  S(52.48, 'hall', 'push', on(0, -2.0, HA + 0.03, 1.75, 1.3, 0.05, 36, 0.0), [P('wom', 0, (tl, t) => ({ expr: t < 53.0 ? 'sad' : 'cry', gaze: 0, talk: t < 53.0, arms: t < 53.0 ? 'down' : 'cheeks', bob: t > 53 }), -2.0)], { shakeS: 0.25 }),
  // ================= PAYOFF: the meeting
  // "She complained to the management,"
  S(54.02, 'meet', 'pull', mv([0.28, 1.36, 0.95], [0.02, 1.28, 0.5], [0, 1.08, -2.3], 43, [0, 1.1, -2.35]), [P('boss', -0.44, (tl, t) => ({ expr: 'full0', gaze: 1, arms: 'hold' }), -2.35), P('wom', 0.44, { expr: 'cry', gaze: -1, arms: 'mug', prop: 'tissue', bob: true }, -2.35)], { scr: ['meet'] }),
  // "expecting everyone to be punished."  - in her dreams
  S(55.24, 'class', 'pull', mv([0.3, 1.42, 0.95], [0.02, 1.34, 0.55], [0, 1.14, -2.1], 49, [0, 1.1, Z0]), [P('tea', -0.94, { expr: 'sad', gaze: 0.5, arms: 'down' }, -1.85), P('c1', -0.36, { expr: 'cry', arms: 'down' }, -2.0), P('c2', 0.3, { expr: 'sad', gaze: -0.4, arms: 'down' }, -2.0), P('wom', 0.98, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: 'accuseL', bob: true }), -1.85)], { chalk: ['detention', (t) => seg(t, 55.3, 56.6)], mood: 'flash' }),
  // "But during the meeting,"
  S(56.78, 'meet', 'pull', mv([-0.26, 1.5, 0.75], [0.04, 1.44, 1.1], [0, 1.2, -2.3], 50, [0, 1.1, -2.35]), [P('boss', 0, { expr: 'squint', gaze: 0.4, arms: 'read', prop: 'folder' }, -2.35), P('wom', 0.72, { expr: 'smug', gaze: -1, arms: 'cross' }, -2.4), P('tea', -0.72, { expr: 'neutral', gaze: 1, arms: 'down' }, -2.4), P('c1', -1.3, { expr: 'awkward', gaze: 1, arms: 'hold' }, -2.6), P('c3', 1.32, { expr: 'bored', gaze: -1, arms: 'cross' }, -2.6)], { scr: ['meet'] }),
  // "the boss revealed"
  S(57.72, 'meet', 'push', on(0, -2.35, HA + 0.02, 1.95, 1.55, 0.08, 36), [P('boss', 0, (tl, t) => ({ expr: 'squint', gaze: 0.7, talk: true, arms: 'mug', prop: 'glassm' }), -2.35)], { scr: ['meet'] }),
  // "he'd investigated her work."  - 212 requests, 3 answers
  S(58.5, 'meet', 'push', mv([-0.12, 1.86, 0.6], [0.05, 1.84, 0.28], [0, 1.68, -3.36], 50, [0, 1.82, -3.36], 0.003), [], { scr: ['work', (t) => seg(t, 58.6, 59.55)] }),
  // "He had receipts from teachers"
  S(59.78, 'meet', 'zoom', mv([-0.1, 2.36, -0.44], [0.01, 2.24, -0.58], [0, 0.72, -1.62], 47, [0, 0.8, -1.62], 0.003), [], { rcp: 59.98, scr: ['work', () => 1] }),
  // "showing that she repeatedly failed"  - stamped, one by one
  S(61.24, 'meet', 'push', mv([-0.24, 1.78, -0.9], [0.2, 1.74, -0.92], [-0.2, 0.76, -1.56], 46, [0, 0.8, -1.56], 0.003, [0.19, 0.76, -1.56]), [], { rcp: 59.98, stampAt: [61.52, 0.19], scr: ['work', () => 1] }),
  // "to do the job she was responsible for."
  S(62.5, 'meet', 'pull', on(0.3, -2.35, HA + 0.02, 1.95, 1.4, 0.08, 37), [P('wom', 0.3, (tl, t) => ({ expr: t < 63.2 ? 'shock' : 'awkward', gaze: t < 63.2 ? 0 : Math.sin(t * 8), sweat: true, arms: t < 63.2 ? 'down' : 'cheeks' }), -2.35)], { rcpHeld: true, scr: ['job', (t) => seg(t, 62.6, 64.0)] }),
  // "Suddenly, the conversation"
  S(64.34, 'meet', 'pull', mv([0.24, 1.44, 0.7], [0.0, 1.38, 0.95], [0, 1.14, -2.3], 50, [0, 1.1, -2.35]), [P('wom', 0, (tl, t) => ({ expr: 'awkward', gaze: Math.sin(t * 6), sweat: true, arms: 'hold' }), -2.3), ...[['tea', -0.6, 1], ['c1', -1.16, 1], ['boss', 0.6, -1], ['c3', 1.18, -1]].map(([id, x, g], i) => P(id, x, (tl, t) => ({ expr: t > 64.75 + i * 0.09 ? 'squint' : 'neutral', gaze: t > 64.75 + i * 0.09 ? g : -g, arms: 'down' }), i % 2 ? -2.6 : -2.4))], { scr: ['job', () => 1] }),
  // "wasn't about the teacher's revenge anymore."
  S(65.74, 'meet', 'push', on(-0.6, -2.4, HA, 1.85, 1.42, 0.08, 36), [P('tea', -0.6, (tl, t) => ({ expr: t < 66.5 ? 'neutral' : 'smug', gaze: t < 66.5 ? 0.8 : 0, arms: 'sip', prop: 'cup' }), -2.4)], { scr: ['job', () => 1] }),
  // "It was about why she hadn't been"
  S(67.38, 'meet', 'whip 1', mv([0.28, 1.4, 0.2], [0.08, 1.32, -0.2], [0.02, 1.14, -2.3], 45, [0, 1.1, -2.3]), [P('wom', 0, (tl, t) => ({ expr: 'full', gaze: 0, sweat: true, arms: 'hold' }), -2.3)], { beam: [0, -2.96], scr: ['job', () => 1] }),
  // "doing her job,"
  S(68.6, 'meet', 'push', on(0, -2.3, HA + 0.03, 1.6, 1.3, 0.03, 36, 0.0), [P('wom', 0, (tl, t) => ({ expr: 'twitch', gaze: 0, sweat: true, arms: 'cheeks' }), -2.3)], { dim: true, scr: ['job', () => 1] }),
  // "and the teacher didn't even have"
  S(69.46, 'staff', 'pull', mv([-0.2, 1.34, 0.9], [0.03, 1.26, 0.45], [0, 1.06, Z0], 42, [0, 1.1, Z0]), [P('tea', 0, (tl, t) => ({ expr: 'smug', gaze: 0, arms: 'sip', prop: 'cup', bob: true })), P('c1', -0.74, { expr: 'laugh', gaze: 1, arms: 'clap', bob: true }, -2.45), P('c2', 0.76, { expr: 'laugh', gaze: -1, arms: 'glass', prop: 'cup', bob: true }, -2.45)], { sclock: [8, 45, 0] }),
  // "to make another move."
  S(70.6, 'staff', 'push', on(0, Z0, HA, 1.75, 1.28, 0.05, 35), [P('tea', 0, (tl, t) => ({ expr: 'grin', gaze: 0, arms: t > 71.2 ? 'guns' : 'cross', shades: t > 70.85 ? Math.max(0.01, backOut(seg(t, 70.85, 71.1))) : 0 }))], { stars: [0, 1.2, -1.9, 71.1], sclock: [8, 45, 0] }),
  // "Was this deserved karma,"
  S(71.88, 'class', 'pull', mv([-0.32, 1.52, 0.75], [-0.16, 1.44, 0.35], [-0.1, 1.28, -2.6], 48, [-0.4, 1.1, -2.3]), [P('wom', -0.62, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'mug', prop: 'tissue' }), -2.3), P('tea', 0.62, { expr: 'neutral', gaze: -1, arms: 'down' }, -2.3)], { chalk: ['verdict', (t) => 0.6 * seg(t, 72.0, 73.2)] }),
  // "or did the teacher take the joke too far?"
  S(73.26, 'class', 'push', mv([0.3, 1.38, 0.3], [0.05, 1.3, 0.12], [0.04, 1.14, -2.3], 45, [0, 1.1, -2.3]), [P('wom', -0.42, (tl, t) => ({ expr: t < 74.4 ? 'squint' : 'angry', gaze: 1, arms: 'hips' }), -2.3), P('tea', 0.42, (tl, t) => ({ expr: t < 74.3 ? 'awkward' : 'grin', gaze: t < 74.3 ? -0.8 : 0, arms: 'shrug' }), -2.3)], { chalk: ['verdict', (t) => 0.6 + 0.4 * seg(t, 73.4, 74.6)] }),
];
export const total = 75.6;
for (const s of SHOTS) {   // step the camera back until everyone in front is fully in frame
  let x0, x1, zf; if (s.fit) [x0, x1, zf] = s.fit; else { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.nofit || s.phone || s.cam.on || front.length < 2 || s.cast.length !== front.length) continue; zf = Math.max(...front.map((c) => c[2])); const xs = front.filter((c) => zf - c[2] < 0.12).map((c) => c[1]); if (xs.length < 2) continue; x0 = Math.min(...xs); x1 = Math.max(...xs); }
  const D = (x1 - x0 + (s.fit && x1 - x0 > 1.2 ? 0.46 : 0.58)) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'day'; });
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.at) s = x; return s; };

// ---------- transitions: designed into the camera. Whips only where the story turns sideways, punch-ins only on the 3 big beats ----------
// a shot can name its own way in with `tr`; otherwise kindOf picks it from where the camera has to go
// No hard cuts: every cut is a camera move that carries you into the next shot (owner's rule: "every transition sends you somewhere").
//  push  - next shot is closer / same subject: fly forward through the cut and keep going
//  pull  - next shot is wider: fly back through the cut and land in the wide
//  whip  - next shot is the other person / another part of the room: whip toward where it is (the teacher left, the woman right)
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
  // office
  if (s.set === 'office') { drawMon(t); const a = s.inbox; reqs.forEach((m, i) => { const st = a !== undefined ? a + i * 0.062 : -9, q = clamp((t - st) / 0.24), base = i < 5 || a === undefined ? (i < 9 ? 1 : 0) : 1; m.visible = (i < 5 && a !== undefined) || (base > 0 && (a === undefined || q > 0)); const e = i < 5 && a !== undefined ? 1 : a === undefined ? 1 : q * q; m.position.set(0.014 * (hash(i) - 0.5) + 0.05 * (1 - e) * (i % 2 ? 1 : -1), 0.016 + i * 0.0125 + 0.42 * (1 - e), 0.012 * (hash(i * 5) - 0.5)); m.rotation.x = 0.5 * (1 - e); }); }
  // classroom
  desksG.visible = !!s.desks; if (s.set === 'class') { const b = s.chalk || ['lesson']; setChalk(b[0], b[1] ? b[1](t) : 0); }   // always set: a frame must not depend on the one before
  stock.forEach((m, i) => { const a = s.stock, k = a === undefined || a === 0 ? (a === 0 ? 0 : 1) : pop(t, a + 0.05 + i * 0.045, 0.2); m.visible = k > 0.01; const [x, y, z] = m.userData.p; m.position.set(x, y + 0.1 * (1 - Math.min(1, k)), z); m.scale.setScalar(Math.max(0.01, k)); });
  // clocks
  if (s.set === 'staff') { staffClock.set(...(s.sclockF ? s.sclockF(t) : s.sclock || [8, 50, 0])); tableG.visible = false; }
  if (s.set === 'hall') { const c = s.hallc; if (c) { const k = easeInOut(seg(t, c[0], c[1])) * 9 * 60; hallClock.set(8 + Math.floor(k / 60), k % 60, 0); } else hallClock.set(9, 20, 0); benchG.visible = !!s.bench; }
  // coffee
  orderCups.forEach((m, i) => { const a = s.cupsAt ?? 0, k = pop(t, a + i * 0.1, 0.24); m.visible = k > 0.01; m.scale.setScalar(Math.max(0.01, 1.75 * k)); });
  // meeting room
  if (s.set === 'meet') { const b = s.scr || ['meet']; setScr(b[0], b[1] ? b[1](t) : 0); }
  fold.visible = s.rcp !== undefined; if (fold.visible) { const k = clamp((t - s.rcp + 0.14) / 0.14), e = k * k; fold.position.set(-0.02, RCM.y + 0.5 * (1 - e), RCM.z - 0.29); fold.rotation.set(0.3 * (1 - e), 0.1, 0); }
  rcps.forEach((g, i) => { const on = s.rcp !== undefined; g.visible = on; if (!on) return; const st = s.rcp + 0.16 + i * 0.16, k = clamp((t - st) / 0.26), e = easeOut(k); g.visible = k > 0; g.position.set(lerp(0, -0.29 + i * 0.145, e), RCM.y + 0.026 + i * 0.002 + 0.16 * Math.sin(Math.PI * e) * (1 - e), RCM.z + 0.07 + 0.02 * (i % 2)); g.rotation.y = lerp(0.6, 0.16 - i * 0.08, e); const sa = s.stampAt, hit = sa && t >= sa[0] + i * sa[1]; g.userData.st[0].visible = !hit; g.userData.st[1].visible = !!hit; const z = hit ? 1 + 0.16 * (1 - clamp((t - sa[0] - i * sa[1]) / 0.12)) : 1; g.scale.setScalar(z); });
  beam.visible = !!s.beam; if (s.beam) { beam.position.set(s.beam[0], 1.5, s.beam[1]); beam.material.opacity = 0.06 * smooth(seg(t, 67.4, 67.7)); }
  // macro props
  cal.visible = !!s.cal; if (s.cal) { drawCal(s.cal(t)); cal.position.y = CAL.y; }
  phone.visible = !!s.phone; if (s.phone) { const [x, y, z] = s.phone; phone.position.set(x, y + 0.004 * Math.sin(t * 2.1), z); phone.rotation.set(-0.06, 0.05 * Math.sin(t * 1.4), -0.03); setPhone(...s.ph(t)); const a = s.tap, k = a ? smooth(seg(t, a - 0.32, a)) - smooth(seg(t, a + 0.08, a + 0.32)) : 0; thumb.position.set(lerp(0.088, 0.034, k), lerp(-0.142, -0.084, k), 0.014 + 0.012 * Math.sin(Math.PI * clamp(k))); }
  bubs.forEach((m, i) => { const b = s.bubs, a = b ? b[0] + i * b[1] : 99, k = t >= a ? pop(t, a, 0.24) : 0; m.visible = k > 0.01; if (m.visible) { m.position.set(...b[2][i]); m.scale.setScalar(Math.max(0.01, 0.86 * k)); m.rotation.z = 0.05 * Math.sin(t * 5 + i * 2); } });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.3 + 0.7 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.steam) { const k = (t * 1.3 + i / 12) % 1, sd = i % 2 ? 1 : -1; m.visible = true; m.position.set(s.steam[0] + sd * (0.24 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.6 * k); m.material.opacity = 0.8 * (1 - k); }
    if (s.dust !== undefined) { const q = t - s.dust - i * 0.01; if (q > 0 && q < 0.5) { const a = i * 0.524, k = easeOut(q / 0.5); m.visible = true; m.position.set(-0.42 + Math.cos(a) * 0.5 * k, 1.05 + Math.sin(a) * 0.45 * k, -2.16); m.scale.setScalar(0.4 + 0.7 * k); m.material.opacity = 0.55 * (1 - k); } }
    if (s.steamC && i < 10) { const k = (t * 0.7 + i * 0.37) % 1; m.visible = true; m.position.set(-0.38 + (i % 5) * 0.19 + 0.03 * Math.sin(t * 3 + i), 1.3 + k * 0.34, -1.84); m.scale.setScalar(0.2 + 0.4 * k); m.material.opacity = 0.34 * Math.sin(Math.PI * k) * seg(t, 21.6, 22.0); } });
  qMarks.forEach((m, i) => { const st = (s.qs ?? 0) + i * 0.12; m.visible = s.qs !== undefined && t >= st; if (!m.visible) return; const a = Math.PI * (0.1 + 0.2 * i), k = pop(t, st, 0.28); m.position.set((s.qx ?? 0) - Math.cos(a) * 0.36, HA + 0.14 + Math.sin(a) * 0.3 + 0.012 * Math.sin(t * 5 + i), (s.qz ?? Z0) + 0.02); m.scale.setScalar(Math.max(0.001, k * 0.7)); m.rotation.z = 0.35 * Math.cos(a) + 0.12 * Math.sin(t * 6 + i * 2); });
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
  const E = SETS[s.set], night = !!(s.beam || s.dim), dim = night ? 1 - 0.5 * smooth(seg(t, 67.4, 67.7)) : 1, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim;
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * dim; sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI;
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
  for (const h of [s.rcp !== undefined && !s.stampAt ? s.rcp : 99, ...(s.stampAt ? [0, 1, 2, 3, 4].map((i) => s.stampAt[0] + i * s.stampAt[1]) : [])]) { const e = (s.stampAt ? 0.006 : 0.018) * spring(t, h, 9, 11); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set(['woman', 'school', 'favorite', 'excuse', 'absolutely', 'everything', 'supplies', 'answer', 'important', 'something', 'wait', 'never', 'worst', 'solved', 'problem', 'yourself', 'complain', 'waited', 'teacher', 'enough', 'monday', 'starbucks', 'everyone', 'boss', 'paid', 'always', 'last', 'second', 'holding', '10', 'minutes', 'ignored', 'without', 'furious', 'arguing', 'exactly', 'giving', 'entire', 'approached', 'responded', 'unexpected', 'co-workers', 'even', 'students', 'week', 'broke', 'crying', 'complained', 'management', 'punished', 'meeting', 'investigated', 'receipts', 'repeatedly', 'failed', 'job', 'responsible', 'suddenly', 'conversation', 'revenge', 'why', 'move', 'karma', 'joke', 'far']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'-]/g, ''); w.hi = w[3] !== 'n' || (!hit && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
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
        cg.fillStyle = x.w.hi ? (x.w[3] === 'b' ? '#ff8fc8' : x.w[3] === 'c' ? '#7ff0dc' : '#ffd21f') : '#ffffff'; cg.fillText(x.txt, -ww / 2, 0); cg.restore();
      }
      x0 += ww + space;
    }
  });
  capTex.needsUpdate = true;
}

