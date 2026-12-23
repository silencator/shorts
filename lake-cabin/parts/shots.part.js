// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const HD = 1.36, ZL = -1.95;      // the duo's head centre; the line people stand on
const C = (x, y, z, d0, d1, dx = 0.12, fov = 45, up = 0.24) => ({ a: V(x - dx * 1.6, y + up, z + d0), b: V(x + dx * 0.7, y + up * 0.7, z + d1), look: V(x, y, z), fov, focus: V(x, y + 0.08, z), ap: 0.006 });      // look at a point, drift from d0 to d1 away
const D = (x, y) => typeof x === 'function' ? x : () => x; void D;
const FAM = (f, x = [-0.84, -0.3, 0.3, 0.84], z = [-2.3, -2.05, -2.05, -2.3], y) => ['bro', 'dad', 'mom', 'gf'].map((id, i) => P(id, x[i], f(i, id), z[i], y ? y(i) : 0));
const party = (i) => ({ expr: 'laugh', arms: ['up', 'dance', 'clap', 'wave'][i], gaze: [1, 0, 0, -1][i], bob: true });
const hop = (a, h = 0.9) => (tl, t) => -h * (1 - backOut(seg(t, a, a + 0.26)));      // comes up from below the frame edge
const TOTAL = 64.2;

const SHOTS = [
  // ================= HOOK
  // "I saved money for an entire year"
  S(0, 'home', null, C(-0.02, 1.34, -2.1, 3.15, 2.8, 0.14, 46, 0.2), [P('himKnit', -0.41, (tl, t) => ({ expr: t < 0.8 ? 'grin' : 'happy', gaze: 1, gazeY: 0.5, arms: 'give', bob: true }), -2.15)], { fx: (t) => { yearB.set(Math.min(12, Math.floor(seg(t, 0.1, 1.55) * 12.6))); jar(t, 0.3, 0.755, -1.62, 1.35, 0.12 + 0.88 * seg(t, 0, 1.6)); } }),
  // "to take my wife on vacation,"
  S(1.64, 'lake', 'push', C(0, 1.3, ZL, 2.9, 2.35, -0.14), [P('himShirt', -0.41, { expr: 'happy', gaze: 1, arms: 'up', bob: true }, ZL), P('herFloral', 0.41, { expr: 'happy', gaze: -1, arms: 'clap', bob: true }, ZL)], { fx: (t) => { show('caseA', -0.95, 0, -2.2, 1); show('caseB', 0.98, 0, -2.2, 1); love(t, 1.75, 0, 1.75, -2.0); } }),
  // "but her family somehow managed"  - the van rolls in
  S(3.0, 'lake', 'whip 1', C(0.02, 1.2, -1.9, 3.6, 3.1, 0.12, 48, 0.3), [P('himShirt', -0.38, (tl, t) => ({ expr: t < 3.5 ? 'confused' : 'shock', gaze: 1, arms: t < 3.5 ? 'down' : 'cheeks' }), -1.55), P('bro', 0.3, (tl, t) => ({ expr: 'laugh', arms: 'up', gaze: -1, bob: true }), -2.95, (tl) => 0.35), P('mom', 0.85, { expr: 'grin', arms: 'wave', gaze: -1 }, -2.95, () => 0.35)], { fx: (t) => { const k = easeOut(seg(t, 2.9, 3.6)); show('van', 0.62 + 2.4 * (1 - k), 0, -2.55, 0.98, 0, 0.03 * spring(t, 3.55, 5, 7)); } }),
  // "to turn it into their own holiday."  - big beat
  S(4.42, 'lake', 'zoom', C(0, 1.42, -2.0, 4.8, 4.25, 0.16, 48, 0.24), [...FAM(party, [-0.76, -0.31, 0.31, 0.76], [-1.9, -1.75, -1.75, -1.9]), P('himShirt', 0, (tl, t) => ({ expr: 'full0', arms: 'down', gaze: 0 }), -2.35, 0.34)], { confetti: [4.9, 0, 1.6, -1.9], fx: (t) => { const k = seg(t, 4.84, 4.92), a = 0.06 * Math.sin(t * 2); if (t < 4.88) show('ours', 0, 2.22, -2.2, 1 - 0.3 * k, a); else show('theirs', 0, 2.22, -2.2, pop(t, 4.86), a, -0.04); show('pile', -1.35, 0, -2.5, 1.1); } }),
  // ================= BUILD
  // "My wife and I had planned"
  S(6.03, 'home', 'pull', C(0, 1.3, -2.1, 2.9, 2.4), [P('himKnit', -0.41, { expr: 'grin', gaze: 1, gazeY: 1, arms: 'point', bob: true }, -2.15), P('her', 0.41, { expr: 'happy', gaze: -1, gazeY: 1, arms: 'clap', bob: true }, -2.15)], { fx: () => { yearB.set(12); planB.set(0); show('plan', 0, 0.95, -1.6, 0.52); jar(9, -0.55, 0.755, -1.55, 0.7, 1); } }),
  // "a peaceful week away at a cabin near a lake."
  S(7.02, 'home', 'push', C(0, 1.24, -1.5, 2.15, 1.88, 0.05, 46, 0.12), [], { fx: (t) => { planB.set(seg(t, 7.15, 8.5)); show('plan', 0, 1.36, -1.5, 1, 0.05 * Math.sin(t)); } }),
  // "No work,"  - straight into the lake
  S(9.02, 'lake', 'pull', C(-0.05, 1.3, ZL, 2.5, 2.1, 0.1), [P('himShirt', -0.18, (tl, t) => ({ expr: t < 9.3 ? 'smug' : 'happy', gaze: 0.8, arms: t < 9.28 ? 'give' : 'up', shades: 1 }), ZL)], { fx: (t) => { const q = clamp((t - 9.2) / 0.5); show('lap', lerp(0.22, 0.75, q), lerp(1.05, 0.1, q) + 1.3 * q * (1 - q) * 2, lerp(-1.85, -5.6, q), q < 1 ? 1.15 : 0, q * 9, q * 5); splash(t, 9.7, 0.75, 0.1, -5.6); } }),
  // "no responsibilities,"
  S(9.76, 'lake', 'whip 1', C(0.05, 1.32, ZL, 2.5, 2.1, 0.1), [P('herFloral', 0.12, (tl, t) => ({ expr: 'laugh', gaze: 0, arms: 'dance', shades: 1, bob: true }), ZL)], { stars: [0.12, 1.5, -2.05, 9.95] }),
  // "just the two of us."
  S(10.84, 'dusk', 'push', C(0, 1.34, ZL, 2.7, 2.2, 0.1, 43), [P('himShirt', -0.3, { expr: 'smug', gaze: 1, arms: 'down' }, ZL), P('herFloral', 0.3, { expr: 'neutral', gaze: -1, arms: 'down' }, ZL - 0.02)], { fx: (t) => love(t, 10.95, 0, 1.75, -2.1) }),
  // "Everything was booked and paid for"
  S(11.92, 'home', 'push', C(0, 1.2, -1.5, 2.15, 1.88, 0.05, 46, 0.12), [], { stampT: 12.92, fx: (t) => { bookB.set(seg(t, 12.88, 12.98), 1); show('book', 0, 1.34, -1.5, 1, 0.04 * Math.sin(t)); } }),
  // "when my wife mentioned that her parents might want"
  S(13.26, 'home', 'pull', C(0, 1.3, -2.0, 2.85, 2.35, -0.12), [P('himKnit', -0.41, (tl, t) => ({ expr: t < 14.2 ? 'grin' : 'full0', gaze: 1, arms: 'hold' }), -2.15), P('her', 0.41, (tl, t) => ({ expr: t < 14.2 ? 'neutral' : 'awkward', gaze: t < 14.2 ? -1 : 0.6, arms: 'point', talk: true }), -2.15)], { fx: () => yearB.set(12) }),
  // "to visit for one afternoon."
  S(14.86, 'home', 'push', C(0, 1.24, -1.5, 2.15, 1.88, -0.05, 46, 0.12), [], { stampT: 15.42, fx: (t) => { weekB.set('one', seg(t, 15.38, 15.6)); show('week', 0, 1.34, -1.5, 1, -0.04 * Math.sin(t)); } }),
  // "I said that was fine,"
  S(16.06, 'home', 'pull', C(-0.1, 1.34, -2.1, 2.4, 2.1, 0.08, 44, 0.14), [P('himKnit', -0.1, (tl, t) => ({ expr: 'grin', gaze: 0.7, arms: 'idea', talk: t < 16.9 }), -2.15)], { fx: () => yearB.set(12) }),
  // "but when we arrived, I discovered"
  S(17.0, 'lake', 'pull', C(0, 1.28, ZL, 3.4, 3.1, 0.1), [P('himShirt', (tl) => -0.6 + 0.18 * Math.min(1, tl), (tl, t) => ({ expr: t < 17.9 ? 'happy' : 'confused', gaze: t < 17.9 ? 0.4 : 1, walk: tl < 1, arms: 'down' }), ZL), P('herFloral', (tl) => 0.24 + 0.17 * Math.min(1, tl), (tl, t) => ({ expr: t < 17.9 ? 'happy' : 'awkward', gaze: t < 17.9 ? 0 : 1, walk: tl < 1, arms: 'down' }), ZL)], { fx: (t) => { const k = Math.min(1, t - 17.0); show('caseA', -0.2 + 0.18 * k, 0.02 * Math.abs(Math.sin(t * 11)) * (k < 1), -2.15, 1); } }),
  // "that her parents,"
  S(18.42, 'lake', 'push', C(-1.5, 1.24, -2.75, 2.4, 2.0, 0.1), [P('dad', -1.8, (tl, t) => ({ expr: 'laugh', gaze: 0.5, arms: 'up', bob: true }), -2.8, hop(18.44, 0.35)), P('mom', -1.18, (tl, t) => ({ expr: 'grin', gaze: 0.5, arms: 'wave' }), -2.8, hop(18.56, 0.35))], { }),
  // "her brother and his girlfriend"
  S(19.2, 'lake', 'whip 1', C(0.9, 1.22, -2.5, 2.4, 2.0, 0.1), [P('bro', 0.6, (tl, t) => ({ expr: 'grin', gaze: -0.6, arms: 'guns', bob: true }), -2.55, hop(19.24, 0.35)), P('gf', 1.2, (tl, t) => ({ expr: 'laugh', gaze: -0.6, arms: 'wave' }), -2.55, hop(19.86, 0.35))], { }),
  // "were all coming."  - big beat
  S(20.24, 'lake', 'zoom', C(0, 1.22, -2.0, 4.9, 4.4, -0.14, 48, 0.36), [...FAM(party, [-0.9, -0.48, 0.48, 0.9]), P('himShirt', 0, (tl, t) => ({ expr: 'scream', gaze: 0, arms: 'cheeks' }), -1.35)], { fx: () => { show('van', 0.9, 0, -3.1, 0.95, -0.12); show('pile', -1.15, 0, -2.75, 1.5); } }),
  // "Apparently, my wife had invited them"
  S(21.5, 'cabin', 'pull', C(0, 1.2, -1.5, 1.6, 1.32, 0.05, 46, 0.1), [], { fx: (t) => { phB.set('inv', seg(t, 21.6, 22.75)); show('phone', 0, 1.3, -1.5, 1.02, 0.06 * Math.sin(t * 1.4)); } }),
  // "without asking me."
  S(22.92, 'cabin', 'pull', C(0, 1.32, -1.8, 2.7, 2.35, 0.08, 44), [P('himShirt', -0.41, (tl, t) => ({ expr: t < 23.5 ? 'full0' : 'bored', gaze: t < 23.5 ? 0 : 1, arms: 'down' }), -1.85), P('herFloral', 0.41, (tl, t) => ({ expr: 'awkward', gaze: t < 23.4 ? 0.8 : -0.6, arms: 'shrug' }), -1.85)]),
  // "I tried to stay positive,"
  S(24.06, 'cabin', 'push', C(0, 1.38, -1.8, 2.35, 2.05, 0.06, 43, 0.1), [P('himShirt', 0, (tl, t) => ({ expr: t < 24.6 ? 'fake' : 'twitch', gaze: 0, arms: 'idea' }), -1.85), P('mom', -0.62, { expr: 'laugh', gaze: 1, arms: 'dance', bob: true }, -2.4), P('bro', 0.62, { expr: 'laugh', gaze: -1, arms: 'up', bob: true }, -2.4)]),
  // "but things got worse."
  S(25.2, 'cabin', 'pull', C(0, 1.2, -1.9, 4.3, 3.85, 0.14, 50, 0.4), [P('bro', -0.78, { expr: 'laugh', gaze: 1, arms: 'dance', bob: true }, -2.0, (tl) => 0.1 * Math.abs(Math.sin(tl * 9))), P('mom', -0.36, { expr: 'scream', gaze: 1, arms: 'fists' }, -1.75), P('dad', 0.36, { expr: 'angry', gaze: -1, arms: 'fists' }, -1.75), P('gf', 0.78, { expr: 'laugh', gaze: 0, arms: 'up', bob: true }, -2.0), P('himShirt', 0, { expr: 'tired', gaze: 0, arms: 'down' }, -2.35, 0.1)], { shakeS: 0.5, rainP: 25.25, fx: () => show('pile', -1.35, 0, -2.5, 1.2) }),
  // "Her brother started complaining about the cabin,"
  S(26.36, 'cabin', 'push', C(0.05, 1.24, -1.75, 2.8, 2.45, -0.08, 45), [P('bro', 0.14, (tl, t) => ({ expr: t < 27.7 ? 'yuck' : 'angry', gaze: t < 27.1 ? 1 : -1, arms: t < 27.0 ? 'point' : 'shrug', talk: true }), -1.8), P('himShirt', -0.46, { expr: 'bored', gaze: 1, arms: 'cross' }, -2.3)], { fx: (t) => show('onestar', 0.5, 1.72, -1.75, pop(t, 27.7), 0.1 * Math.sin(t * 2), 0.08) }),
  // "her mother wanted us to change our plans"
  S(28.22, 'cabin', 'whip -1', C(0, 1.24, -1.8, 3.1, 2.75, 0.1, 46), [P('mom', 0, (tl, t) => ({ expr: 'grin', gaze: Math.sin(t * 4), arms: 'up', talk: true }), -1.7), P('himShirt', -0.5, { expr: 'tired', gaze: 1, arms: 'down' }, -2.1), P('herFloral', 0.5, { expr: 'grin', gaze: -1, arms: 'clap', bob: true }, -2.1)]),
  // "every morning,"
  S(29.48, 'cabin', 'push', C(0, 1.22, -1.5, 2.15, 1.88, 0.05, 46, 0.1), [], { fx: (t) => { const n = flip(t, 29.55, 0.24, 5); momB.set(n); show('momplan', 0, 1.34 + 0.02 * spring(t, 29.55 + n * 0.24, 6, 14), -1.5, 1, 0.04 * Math.sin(t * 2)); } }),
  // "and her father expected me"
  S(30.66, 'lake', 'pull', C(0, 1.22, ZL, 2.8, 2.4, -0.12), [P('dad', 0.42, { expr: 'grin', gaze: -1, arms: 'point', talk: true }, ZL), P('himShirt', -0.41, (tl, t) => ({ expr: 'full0', gaze: 1, arms: 'shrug' }), ZL)], { fx: () => show('van', 0.1, 0, -3.0, 0.9) }),
  // "to drive everyone around."
  S(31.56, 'road', 'push', C(0, 1.24, -0.6, 4.3, 3.7, 0.16, 46, 0.3), [P('himShirt', -0.42, (tl, t) => ({ expr: t < 32.2 ? 'bored' : 'twitch', gaze: 0, arms: 'down' }), -1.05, (tl, t) => 0.02 + 0.015 * Math.sin(t * 23)), P('dad', 0.42, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: 'point' }), -1.05, (tl, t) => 0.2 + 0.015 * Math.sin(t * 23)), P('mom', -0.68, { expr: 'laugh', arms: 'up', gaze: 1 }, -1.8, (tl, t) => 0.36 + 0.03 * Math.sin(t * 9)), P('bro', 0.02, { expr: 'scream', arms: 'up' }, -1.85, (tl, t) => 0.4 + 0.03 * Math.sin(t * 9 + 2)), P('gf', 0.68, { expr: 'laugh', arms: 'wave', gaze: -1 }, -1.8, (tl, t) => 0.36 + 0.03 * Math.sin(t * 9 + 4))], { fx: (t) => { drive(t); show('van', 0, 0.012 * Math.sin(t * 23), -0.6, 1, 0, 0.008 * Math.sin(t * 7)); } }),
  // "By the third day,"
  S(32.84, 'cabin', 'push', C(0, 1.24, -1.5, 2.15, 1.88, 0.05, 46, 0.12), [], { fx: (t) => { weekB.set('three', seg(t, 32.95, 33.6)); show('week', 0, 1.34, -1.5, 1, 0.04 * Math.sin(t)); } }),
  // "I hadn't spent a single afternoon"  - five on a dock
  S(33.76, 'dusk', 'pull', C(0, 1.16, -1.9, 5.3, 4.9, 0.16, 46, 0.3), [P('himShirt', -0.9, { expr: 'sad', gaze: 1, arms: 'down' }, -1.9), ...['mom', 'dad', 'bro', 'gf'].map((id, i) => P(id, -0.46 + i * 0.31, { expr: 'laugh', gaze: [-1, 1, -1, 1][i], arms: ['clap', 'up', 'guns', 'clap'][i], bob: true }, i % 2 ? -2.15 : -1.95)), P('herFloral', 0.92, { expr: 'happy', gaze: -1, arms: 'clap', bob: true }, -1.9)]),
  // "alone with my wife."
  S(35.14, 'dusk', 'push', C(0, 1.34, ZL, 2.65, 2.3, 0.08, 43), [P('himShirt', -0.41, (tl, t) => ({ expr: t < 35.62 ? 'smug' : 'shock', gaze: 1, arms: 'down' }), ZL), P('herFloral', 0.41, (tl, t) => ({ expr: 'neutral', gaze: -1, arms: 'down' }), ZL), P('mom', 0, { expr: 'laugh', gaze: 0, arms: 'up', bob: true }, -2.2, hop(35.56, 2.0))], { fx: (t) => { if (t < 35.58) love(t, 35.0, 0, 1.75, -2.05); } }),
  // ================= EXPLANATION
  // "I finally told her"
  S(36.16, 'cabin', 'push', C(0, 1.32, -1.8, 2.75, 2.35, 0.1, 44), [P('himShirt', -0.41, (tl, t) => ({ expr: 'squint', gaze: 1, arms: 'give', talk: true }), -1.85), P('herFloral', 0.41, { expr: 'neutral', gaze: -1, arms: 'down' }, -1.85)]),
  // "that this wasn't the vacation I had paid for."
  S(36.98, 'cabin', 'push', C(0, 1.2, -1.5, 2.15, 1.88, -0.05, 46, 0.12), [], { stampT: 38.24, fx: (t) => { bookB.set(seg(t, 38.2, 38.3), t < 37.5 ? 1 : 2); show('book', 0, 1.34, -1.5, 1, 0.04 * Math.sin(t)); } }),
  // "She got defensive and said"
  S(38.8, 'cabin', 'pull', C(0.1, 1.34, -1.8, 2.6, 2.1, -0.1, 43), [P('herFloral', 0.36, (tl, t) => ({ expr: t < 39.3 ? 'shock' : 'angry', gaze: -1, arms: t < 39.3 ? 'down' : 'hips', talk: t > 39.6 }), -1.8), P('himShirt', -0.5, { expr: 'full0', gaze: 1, arms: 'down' }, -1.9)]),
  // "I was being selfish"
  S(39.84, 'cabin', 'push', C(0.2, 1.36, -1.8, 2.3, 2.05, 0.05, 44, 0.12), [P('herFloral', 0.2, { expr: 'angry', gaze: -0.7, arms: 'point', talk: true }, -1.8)], { fx: (t) => show('selfish', 0.2, 1.93, -1.75, pop(t, 40.2) * 0.62, 0.06 * Math.sin(t * 3), 0.06) }),
  // "because her family simply wanted to spend time together."
  S(40.9, 'cabin', 'pull', C(0, 1.18, -1.9, 4.7, 4.3, 0.14, 47, 0.32), FAM((i) => ({ expr: i % 2 ? 'grin' : 'laugh', gaze: 0, arms: ['guns', 'hips', 'clap', 'wave'][i] }), [-0.8, -0.29, 0.29, 0.8], [-1.95, -1.8, -1.8, -1.95]), { flashT: 42.12 }),
  // "I reminded her that we had"
  S(42.62, 'cabin', 'whip -1', C(0, 1.32, -1.8, 2.75, 2.35, 0.1, 44), [P('himShirt', -0.41, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'read', talk: true }), -1.8), P('herFloral', 0.41, { expr: 'judge', gaze: -1, arms: 'cross' }, -1.85)], { fx: () => { usB.set(0); show('usplan', -0.42, 0.82, -1.62, 0.4); } }),
  // "specifically planned this trip for ourselves."
  S(43.86, 'cabin', 'push', C(0, 1.24, -1.5, 2.15, 1.88, 0.05, 46, 0.12), [], { stampT: 45.3, fx: (t) => { usB.set(seg(t, 45.26, 45.36)); show('usplan', 0, 1.34, -1.5, 1, 0.04 * Math.sin(t)); } }),
  // "She went quiet,"  - silence
  S(46.1, 'cabin', 'pull', C(0.05, 1.38, -1.8, 2.4, 2.1, 0.04, 42, 0.08), [P('herFloral', 0.05, (tl, t) => ({ expr: t < 46.6 ? 'full0' : 'sad', gaze: t < 46.6 ? 0 : 0.8, gazeY: t < 46.6 ? 0 : 0.6, arms: 'down' }), -1.8)]),
  // "then told me that I should have expected her family"
  S(47.02, 'cabin', 'pull', C(0, 1.32, -1.8, 2.75, 2.35, -0.1, 44), [P('himShirt', -0.41, (tl, t) => ({ expr: 'full0', gaze: 1, arms: 'down' }), -1.85), P('herFloral', 0.41, (tl, t) => ({ expr: 'judge', gaze: -1, arms: t < 48.2 ? 'cross' : 'shrug', talk: true }), -1.85)]),
  // "to come because they were always part of our lives."  - they rise from behind the sofa
  S(48.6, 'cabin', 'push', C(-0.42, 1.12, -2.7, 4.1, 3.7, 0.12, 46, 0.3), [P('mom', -1.12, { expr: 'laugh', gaze: 1, arms: 'wave' }, -3.0, (tl, t) => -1.9 + 1.9 * backOut(seg(t, 48.95, 49.2)) - 0.02), P('dad', -0.66, { expr: 'grin', gaze: 0, arms: 'down' }, -3.0, (tl, t) => -1.9 + 1.9 * backOut(seg(t, 49.3, 49.55)) - 0.02), P('bro', -0.18, { expr: 'laugh', gaze: 0, arms: 'down' }, -3.0, (tl, t) => -1.9 + 1.9 * backOut(seg(t, 49.62, 49.87)) - 0.02), P('gf', 0.28, { expr: 'grin', gaze: -1, arms: 'wave' }, -3.0, (tl, t) => -1.9 + 1.9 * backOut(seg(t, 49.95, 50.2)) - 0.02)]),
  // "That evening, I booked myself"
  S(50.76, 'night', 'pull', mv([-0.2, 1.5, 1.4], [0.35, 1.44, 1.1], [-0.05, 1.24, ZL], 46, [0.2, 1.24, ZL], 0.006, [0.4, 1.24, ZL]), [P('himShirt', (tl) => -0.2 + tl * 0.45, { expr: 'sad', gaze: 1, walk: true, arms: 'down' }, ZL)], { fx: (t) => show('caseA', -0.62 + (t - 50.76) * 0.45, 0.02 * Math.abs(Math.sin(t * 11)), -1.9, 1) }),
  // "a separate hotel room"
  S(51.86, 'hotel', 'push', C(0, 1.26, -1.15, 3.2, 2.9, 0.12, 47, 0.26), [P('himShirt', 0, (tl, t) => ({ expr: t < 52.3 ? 'tired' : 'neutral', gaze: 0, arms: 'down' }), -1.15)], { fx: () => show('caseA', 0.48, 0, -1.1, 1) }),
  // "and told her I needed some space."
  S(52.82, 'hotel', 'push', C(0, 1.16, -2.75, 2.7, 2.2, 0.1, 45, 0.24), [P('himPj', 0, (tl, t) => ({ expr: t < 53.5 ? 'sad' : 'tired', gaze: 0, arms: 'cross', talk: t < 53.9 }), -2.72, -0.12)]),
  // ================= PAYOFF
  // "Now she's telling everyone"
  S(54.26, 'cabin', 'whip -1', C(0, 1.2, -1.8, 3.9, 3.5, 0.14, 47, 0.3), [P('herFloral', 0, (tl, t) => ({ expr: 'scream', gaze: Math.sin(t * 5), arms: 'up', talk: true }), -1.55), P('mom', -0.62, { expr: 'shock', gaze: 1, arms: 'cheeks' }, -2.0), P('dad', 0.62, { expr: 'shock', gaze: -1, arms: 'cheeks' }, -2.0)]),
  // "that I abandoned her on vacation."
  S(55.1, 'cabin', 'push', C(0, 1.2, -1.5, 1.6, 1.32, -0.05, 46, 0.1), [], { fx: (t) => { phB.set('left', seg(t, 55.15, 56.25)); show('phone', 0, 1.3, -1.5, 1.02, -0.06 * Math.sin(t * 1.4)); } }),
  // "Her parents think I'm ungrateful,"
  S(56.4, 'cabin', 'pull', C(0, 1.18, -1.8, 2.55, 2.15, 0.1, 44, 0.2), [P('dad', -0.36, (tl, t) => ({ expr: 'angry', gaze: 0.4, arms: 'fists' }), -1.85), P('mom', 0.36, (tl, t) => ({ expr: 'angry', gaze: -0.3, arms: 'hips', talk: true }), -1.85)]),
  // "and her brother says I'm controlling."
  S(57.98, 'cabin', 'whip 1', C(0.05, 1.18, -1.8, 2.55, 2.15, 0.1, 44, 0.2), [P('bro', -0.28, (tl, t) => ({ expr: 'sly', gaze: 0, arms: 'point', talk: true }), -1.8), P('gf', 0.4, (tl, t) => ({ expr: 'squint', gaze: -1, arms: 'cross' }), -1.9)]),
  // "But I have one question."
  S(59.46, 'hotel', 'whip -1', C(0, 1.2, -2.75, 2.7, 2.4, 0.08, 44, 0.2), [P('himPj', 0, (tl, t) => ({ expr: t < 60.0 ? 'tired' : 'neutral', gaze: 0, arms: t < 60.0 ? 'down' : 'idea', talk: t < 60.45 }), -2.72, -0.12)]),
  // "Was I really wrong for wanting"
  S(60.84, 'hotel', 'push', C(0, 1.26, -2.75, 2.4, 2.15, 0.05, 42, 0.1), [P('himPj', 0, (tl, t) => ({ expr: 'sad', gaze: 0, arms: 'shrug', talk: true }), -2.72, -0.12)]),
  // "one holiday with just my wife?"  - and they are back
  S(61.96, 'dusk', 'pull', C(0, 1.3, ZL, 3.5, 3.3, 0.08, 45), [P('himShirt', -0.36, (tl, t) => ({ expr: t < 63.3 ? 'smug' : 'full0', gaze: t < 63.3 ? 1 : 0, arms: 'down' }), ZL), P('herFloral', 0.36, (tl, t) => ({ expr: 'happy', gaze: -1, arms: 'down' }), ZL), P('dad', -0.74, { expr: 'laugh', gaze: 1, arms: 'up' }, -2.3, (tl, t) => hop(63.34, 2.0)(tl, t) + (t > 63.34 ? 0.5 * Math.abs(Math.sin((t - 63.34) * 6.5)) : 0)), P('mom', 0.0, { expr: 'laugh', gaze: 0, arms: 'up' }, -2.4, hop(63.44, 2.0)), P('bro', 0.76, { expr: 'laugh', gaze: -1, arms: 'up' }, -2.3, (tl, t) => hop(63.54, 2.0)(tl, t) + (t > 63.54 ? 0.5 * Math.abs(Math.sin((t - 63.54) * 6.5)) : 0))], { fx: (t) => { if (t < 63.3) love(t, 62.1, 0, 1.75, -2.1); } }),
];
export const total = TOTAL;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || s.cast.length > 3 || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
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
function love(t, t0, x, y, z) { hearts.forEach((m, i) => { const q = t - t0 - i * 0.13, k = clamp(q / 1.3); m.visible = q > 0 && k < 1; if (!m.visible) return; m.position.set(x + (hash(i * 3) - 0.5) * 0.9 + 0.05 * Math.sin(q * 5 + i), y - 0.25 + 0.75 * k, z); m.scale.setScalar(Math.max(0.01, backOut(clamp(q / 0.25)) * (1 - seg(k, 0.75, 1)) * (0.6 + 0.5 * hash(i)))); }); }
function splash(t, t0, x, y, z) { splashes.forEach((m, i) => { const q = t - t0; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i * 0.7, r = q * (0.6 + 0.8 * hash(i)); m.position.set(x + Math.cos(a) * r, y + q * (3 + 2 * hash(i * 3)) - 6.5 * q * q, z + Math.sin(a) * r * 0.5); m.scale.setScalar(2.2); }); }
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  for (const k in DYN) DYN[k].visible = false;
  disL.forEach((l) => { l.intensity = 0; });
  for (const l of [hearts, splashes, stars, puffs, confetti]) l.forEach((m) => { m.visible = false; });
  waters.forEach((w) => { w.offset.set(0.012 * t, 0.02 * Math.sin(t * 0.7)); });
  if (s.set === 'cabin') { flames.forEach((m, i) => { m.scale.set(1, 0.75 + 0.35 * Math.abs(Math.sin(t * 7 + i * 1.9)), 1); m.rotation.z = 0.12 * Math.sin(t * 9 + i * 2); }); disL[0].color.set(0xff8a3a); disL[0].intensity = 1.6 + 0.5 * Math.sin(t * 11) * Math.sin(t * 7); disL[0].position.set(1.95, 0.6, -2.6); }
  if (s.set === 'home') yearB.set(12);
  if (s.fx) s.fx(t, t - s.t0);
  if (s.confetti) { const [a, x, y, z] = s.confetti; confetti.forEach((m, i) => { const q = t - a - 0.12 * hash(i * 3); m.visible = q > 0; if (q <= 0) return; m.position.set(x + (hash(i) - 0.5) * 2.6 + 0.1 * Math.sin(q * 4 + i), y + 0.4 + 1.6 * q * (1.1 + hash(i * 7)) - 2.1 * q * q, z + (hash(i * 5) - 0.5) * 1.2); m.rotation.set(q * 7 + i, q * 5 + i * 2, i); }); }
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.34 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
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
  if (s.stampT !== undefined) { const e = 0.02 * spring(t, s.stampT, 9, 11); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set('saved entire year wife vacation family holiday planned peaceful cabin lake work responsibilities two booked paid parents afternoon fine arrived brother girlfriend coming invited asking positive worse complaining mother plans morning father drive third single alone finally defensive selfish together reminded specifically ourselves quiet expected always lives evening hotel space telling everyone abandoned ungrateful controlling question wrong wanting just'.split(' '));
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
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

