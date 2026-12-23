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
const HD = 1.36, ZS = -1.9, ZT = -2.1;      // the duo's head centre; the line people stand on in a room; outside

const SHOTS = [
  // ================= HOOK
  // "A guy found what he thought was a"
  S(0, 'site', null, mv([-0.14, 1.4, 0.72], [0.04, 1.34, 0.25], [0, 1.1, -1.9], 45, [0, 1.15, -1.8]), [P('jerk', 0, (tl, t) => ({ expr: t < 0.75 ? 'shock' : 'laugh', gaze: 0, gazeY: 1, arms: 'hold', bob: t > 0.75 }), -1.9)], { hole: 1, box: [0, 0.62, -1.62, 0.95, { jig: 1, lid: 1.5 }], glint: [0, 0.9, -1.5, 0.34], gold: [0, 0.95, -1.0, 0.5] }),
  // "fortune hidden inside"
  S(1.34, 'bench', 'push', mv([-0.2, 1.62, -0.05], [0.1, 1.5, -0.42], [0, 0.97, -1.6], 44, [0, 0.98, -1.55], 0.005), [], { box: [0, 0.76, -1.6, 1.05, {}], glint: [0, 1.06, -1.45, 0.3, 0.6], gold: [0.1, 1.45, -1.0, 0.7] }),
  // "a wall at work,"
  S(2.38, 'cav', 'pull', mv([0.12, 1.4, 0.75], [-0.04, 1.36, 0.4], [0, 1.16, CZ], 45, [0, 1.2, -1.6]), [P('jerk', 0, (tl, t) => ({ expr: 'grin', gaze: 0, gazeY: 1, arms: 'cheeks', rich: t > 2.75 }), -2.2)], { box: [0, 0.75, -1.42, 0.8, { lid: 1.5 }], glint: [0, 1.0, -1.3, 0.28, 0.8], gold: [0, 1.0, -0.9, 0.5] }),
  // "and he was so excited that"
  S(3.3, 'site', 'pull', mv([0.2, 1.42, 1.3], [-0.05, 1.34, 0.8], [0, 1.2, ZS], 45, [0, 1.1, ZS]), [P('jerk', 0, (tl, t) => ({ expr: 'laugh', arms: Math.floor(t * 3.4) % 2 ? 'dance' : 'up', rich: true, bob: true }), ZS, (tl) => 0.12 * Math.abs(Math.sin(tl * 9)))], { hole: 1, rain: [2.6, 0, -2.0] }),
  // "he quit his job immediately."  - the letter slaps down
  S(4.54, 'trailer', 'whip 1', mv([-0.12, 1.5, 0.55], [0.04, 1.42, 0.15], [0, 1.2, -2.2], 46, [0, 1.2, -2.3]), [P('boss', 0.27, (tl, t) => ({ expr: t < 4.82 ? 'full0' : 'shock', gaze: -1, gazeY: 0, arms: t < 4.82 ? 'down' : 'up' }), -2.68)], { pap: ['quit', -0.27, 1.16, -1.9, 0.62, 4.84], bang: 4.84 }),
  // "But there was just one problem."
  S(5.86, 'site', 'whip -1', on(0, ZS, HD, 2.6, 2.0, 0.06, 38), [P('herWork', 0, (tl, t) => ({ expr: t < 6.55 ? 'neutral' : 'judge', gaze: t < 6.55 ? 0.5 : 0, arms: t < 6.55 ? 'cross' : 'idea' }), ZS)], { hole: 1 }),
  // "The gold was fake."  - big beat
  S(7.5, 'bench', 'zoom', mv([-0.1, 1.42, 0.25], [0.03, 1.38, 0.0], [0, 1.24, -1.6], 45, [0, 1.3, -1.55], 0.004), [], { big: [0, 1.36, -1.55, 0.78, 7.72, 8.75] }),
  // ================= BUILD
  // "The original poster worked for a construction company"
  S(9.24, 'house', 'pull', mv([-0.22, 1.5, 1.1], [0.02, 1.42, 0.7], [0, 1.24, ZT], 47, [0, 1.2, ZT]), [P('himWork', -0.42, (tl, t) => ({ expr: 'grin', gaze: 0.2, arms: t < 10.3 ? 'wave' : 'hips', bob: true }), ZT), P('herWork', 0.44, (tl, t) => ({ expr: t < 10.3 ? 'happy' : 'neutral', gaze: -0.6, arms: 'hips' }), ZT)], { old: 1, van: [1.3, -2.95] }),
  // "that renovated houses."  - wreck to new
  S(11.2, 'house', 'pull', mv([-0.1, 1.75, 1.7], [0.06, 1.8, 2.3], [0, 1.22, -3.2], 50, [0, 1.6, -3.0], undefined, [0, 1.5, -3.2]), [P('himWork', -0.42, { expr: 'laugh', gaze: 0.4, arms: 'up', bob: true }, ZT), P('herWork', 0.44, { expr: 'grin', gaze: -0.4, arms: 'clap', bob: true }, ZT)], { reno: 11.42, stars: [0, 1.7, -2.6, 11.55, 2.4], van: [1.6, -2.95] }),
  // "Their rule was simple."
  S(12.4, 'trailer', 'push', mv([-0.18, 1.52, 0.6], [0.02, 1.46, 0.2], [0, 1.28, -2.2], 46, [0.2, 1.3, -2.2]), [P('boss', -0.3, (tl, t) => ({ expr: 'grin', gaze: 0.8, arms: 'point', talk: true }), -2.68)], { pap: ['rule', 0.24, 1.27, -2.1, 0.7, 12.5] }),
  // "If workers found money or valuables hidden inside the walls,"
  S(13.46, 'cav', 'whip 1', mv([-0.16, 1.42, 0.75], [0.08, 1.36, 0.35], [0, 1.16, CZ], 45, [0, 1.2, -1.6]), [P('c1', 0, (tl, t) => ({ expr: t < 14.05 ? 'full0' : t < 14.6 ? 'grin' : 'shock', gaze: t < 14.6 ? -0.6 : 0.6, gazeY: 1, arms: t < 14.6 ? 'down' : 'cheeks' }), -2.2)], { loot: [0.02, 0.75, -1.38, 1.05, 14.08, 14.5], stars: [0, 1.0, -1.3, 14.55, 0.7] }),
  // "they were allowed to keep them."
  S(16.0, 'site', 'pull', mv([0.18, 1.45, 1.6], [-0.04, 1.4, 1.2], [0, 1.2, ZS], 46, [0, 1.1, ZS]), [P('c1', -0.4, (tl, t) => ({ expr: 'laugh', arms: 'up', bob: true }), ZS), P('c2', 0.4, (tl, t) => ({ expr: 'laugh', arms: 'clap', gaze: -1, bob: true }), ZS)], { hole: 1, cash: 16.05, conf: 16.3 }),
  // "One of his coworkers, however,"
  S(17.12, 'site', 'whip -1', mv([-0.35, 1.36, 1.0], [-0.02, 1.3, 0.55], [-0.05, 1.12, ZS], 45, [0, 1.1, ZS]), [P('jerk', (tl) => 0.35 - 0.35 * easeOut(clamp(tl / 0.7)), (tl, t) => ({ expr: 'smug', gaze: -0.5, arms: 'hips', walk: tl < 0.7 }), ZS)], {}),
  // "was an absolute nightmare."  - big beat
  S(18.4, 'site', 'zoom', on(0, ZS, HA + 0.02, 1.85, 1.35, 0.06, 40, -0.02), [P('jerk', 0, (tl, t) => ({ expr: 'sly', gaze: 0.5 * Math.sin(t * 2.4), arms: 'fists' }), ZS)], { mood: 'night', red: 1 }),
  // "He constantly made fun of the poster's clothes"
  S(19.96, 'site', 'pull', mv([0.16, 1.5, 1.5], [-0.04, 1.46, 1.1], [0, 1.26, ZS], 46, [0, 1.2, ZS]), [P('jerk', -0.46, (tl, t) => ({ expr: 'laugh', gaze: 1, arms: 'point', bob: true, talk: true }), ZS), P('himWork', 0.44, (tl, t) => ({ expr: t < 20.9 ? 'confused' : 'sad', gaze: -1, gazeY: t < 20.9 ? 1 : 0, arms: t < 20.9 ? 'give' : 'down' }), ZS)], { say: ['bNice', -0.16, 1.95, -1.85, 20.3] }),
  // "and accent."
  S(21.8, 'site', 'whip 1', mv([0.06, 1.48, 0.85], [0.0, 1.44, 0.6], [0, 1.4, ZS], 45, [0, 1.3, ZS]), [P('himWork', 0.0, (tl, t) => ({ expr: 'awkward', gaze: -0.8, arms: 'shrug', talk: true }), ZS)], { say: ['bBlah', -0.05, 2.02, -1.95, 21.88] }),
  // "But one day, he went even further."
  S(22.66, 'site', 'whip -1', mv([-0.3, 1.3, 0.9], [0.12, 1.24, 0.45], [-0.08, 1.1, ZS], 45, [0, 1.1, ZS], 0.006, [0.08, 1.12, ZS]), [P('jerk', (tl) => -0.32 + 0.24 * tl, (tl, t) => ({ expr: 'sly', gaze: Math.sin(t * 5) > 0 ? 1 : -1, arms: 'hold', prop: 'phone', walk: true }), ZS)], { mood: 'night', glowP: 1 }),
  // "He went through the poster's private Instagram account"
  S(24.5, 'site', 'push', mv([-0.1, 1.3, 0.4], [0.04, 1.26, 0.12], [0, 1.17, -1.6], 47, [0, 1.2, -1.5], 0.004), [], { mood: 'night', phone: [0, 1.22, -1.5, 0.96, 25.4, 24.9, 26.15] }),
  // "and showed pictures to their boss, hoping to get him in trouble."
  S(26.6, 'trailer', 'pull', mv([-0.2, 1.5, 1.5], [0.04, 1.42, 1.0], [0, 1.2, -2.2], 46, [0, 1.2, -2.2]), [P('jerk', -0.34, (tl, t) => ({ expr: t < 28.05 ? 'grin' : 'sly', gaze: 1, arms: t < 28.05 ? 'give' : 'clap', talk: t < 28.05 }), -1.6), P('boss', 0.4, (tl, t) => ({ expr: t < 27.6 ? 'neutral' : 'squint', gaze: t < 27.6 ? -1 : 0, gazeY: 1, arms: 'hold', prop: 'phone' }), -2.68)], {}),
  // "Unfortunately for him,"
  S(28.92, 'trailer', 'push', on(0.4, -2.68, HA + 0.04, 2.3, 1.75, 0.06, 38), [P('boss', 0.4, (tl, t) => ({ expr: t < 29.42 ? 'squint' : 'laugh', gaze: 0, gazeY: 1, arms: 'hold', prop: 'phone', bob: t > 29.42 }), -2.68)], {}),
  // "the boss and the poster had known each other for years."
  S(30.2, 'trailer', 'push', mv([-0.5, 2.0, -1.35], [0.44, 2.04, -1.65], [-0.42, 1.9, -3.33], 47, [0, 1.98, -3.33], 0.003, [0.4, 1.9, -3.33]), [], {}),
  // "So instead of getting the poster fired,"
  S(32.34, 'trailer', 'pull', mv([0.2, 1.52, 1.5], [-0.02, 1.46, 1.05], [0, 1.24, -2.0], 46, [0, 1.2, -2.0]), [P('himWork', -0.27, (tl, t) => ({ expr: t < 33.7 ? 'awkward' : 'confused', gaze: 1, arms: t < 33.7 ? 'down' : 'shrug' }), -1.62), P('boss', 0.42, (tl, t) => ({ expr: t < 33.5 ? 'neutral' : 'grin', gaze: -1, arms: t < 33.5 ? 'hold' : 'hips', talk: true }), -2.68)], {}),
  // "he gave him an idea."
  S(34.2, 'trailer', 'push', on(0.4, -2.68, HA + 0.12, 2.35, 1.95, 0.05, 40), [P('boss', 0.4, (tl, t) => ({ expr: t < 34.6 ? 'grin' : 'sly', gaze: -0.6, arms: 'raise' }), -2.68)], { bulb: [0.4, 1.7, -2.5, 34.66] }),
  // ================= EXPLANATION
  // "The coworker had once joked that if he ever won"
  S(35.34, 'site', 'pull', mv([-0.18, 1.45, 1.2], [0.03, 1.4, 0.75], [0, 1.22, ZS], 46, [0, 1.1, ZS]), [P('jerk', -0.36, (tl, t) => ({ expr: 'grin', gaze: 0.7, arms: 'wave', talk: true, bob: true }), ZS), P('c1', 0.42, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true }, ZS)], { mood: 'flash', ticket: [-0.03, 1.42, -1.72] }),
  // "the lottery, he would quit immediately."
  S(37.0, 'lotto', 'push', mv([0.14, 1.52, 1.05], [-0.04, 1.42, 0.3], [0, 1.4, -2.0], 47, [0, 1.2, -2.0]), [P('jerkRich', 0, (tl, t) => (t < 37.98 ? { expr: 'laugh', arms: 'up', rich: true, bob: true } : { expr: t < 38.3 ? 'smug' : 'laugh', arms: t < 38.3 ? 'cross' : 'wave', bob: true }), -2.0, 0.06)], { big3: [(t) => (t < 38.05 ? 'jackpot' : 'iquit'), 0, 1.98, -1.9, 37.18, 38.05], rain: [36.6, 0, -2.0], mild: 1 }),
  // "So the poster decided to make him believe that"
  S(39.08, 'home', 'pull', mv([-0.25, 1.5, 0.75], [0.03, 1.42, 0.25], [0, 1.2, -2.2], 45, [0, 1.25, -2.3]), [P('himWork', -0.14, (tl, t) => ({ expr: t < 39.9 ? 'neutral' : 'sly', gaze: t < 39.9 ? 0.4 : 0, gazeY: t < 39.9 ? 0 : 1, arms: t < 39.9 ? 'idea' : 'clap' }), -2.3)], { lapB: [0.34, 0.755, -1.68], lapK: 0.72 }),
  // "his lottery moment had finally arrived."
  S(40.9, 'home', 'push', mv([-0.14, 1.86, -0.55], [0.05, 1.88, -0.85], [0, 1.74, -3.33], 47, [0, 1.86, -3.33], 0.003), [], { plan: [40.86, 42.5] }),
  // "He bought fake gold coins online for just $40,"
  S(42.98, 'home', 'pull', mv([-0.1, 1.14, -0.36], [0.03, 1.08, -0.58], [0, 0.93, -1.85], 44, [0, 0.98, -1.85], 0.002), [], { lap: [0, 0.755, -1.72], shop: [43.3, 44.6, 44.82] }),
  // "placed them inside an old metal box,"
  S(45.5, 'bench', 'push', mv([0.2, 1.5, 0.0], [-0.06, 1.42, -0.32], [0, 1.0, -1.6], 45, [0, 1.0, -1.5], 0.005), [], { box: [0, 0.76, -1.6, 1.0, { fall: 45.46 }], shut: 46.95 }),
  // "and hid the box inside a wall."
  S(47.3, 'cav', 'pull', mv([0.14, 1.42, 0.75], [-0.03, 1.38, 0.35], [0, 1.18, CZ], 45, [0, 1.2, -1.6]), [P('himWork', 0, (tl, t) => ({ expr: t < 48.15 ? 'grin' : 'smug', gaze: t < 48.15 ? 0 : 0.8 * Math.sin(t * 9), gazeY: t < 48.15 ? 1 : 0, arms: t < 48.15 ? 'give' : 'down' }), -2.2)], { boxIn: 47.3 }),
  // "Eventually, the coworker"
  S(48.92, 'site', 'pull', mv([-0.26, 1.42, 1.1], [0.0, 1.36, 0.65], [0.03, 1.16, -2.4], 45, [0, 1.1, -2.2]), [P('jerk', -0.2, (tl, t) => ({ expr: t < 49.75 ? 'squint' : 'angry', gaze: 0.7, arms: 'raise' }), -2.2)], { hammer: [49.72] }),
  // "discovered it."
  S(49.9, 'cav', 'push', mv([-0.12, 1.4, 0.7], [0.04, 1.37, 0.35], [0, 1.18, CZ], 45, [0, 1.2, -1.6]), [P('jerk', 0, (tl, t) => ({ expr: t < 50.35 ? 'full0' : 'shock', gaze: 0, gazeY: 1, arms: 'down' }), -2.2)], { box: [0, 0.75, -1.42, 0.86, { lid: 0 }], wall: 49.99, chunks: [49.99, 0, 1.3, CZ + 0.06, 1.0, 0.7, 0.62], shakeS: 0.0, bang: 49.99 }),
  // "The moment he opened the box,"
  S(50.62, 'bench', 'push', mv([-0.16, 1.55, 0.35], [0.05, 1.48, 0.0], [0, 1.1, -1.75], 45, [0, 1.1, -1.7]), [P('jerk', 0, (tl, t) => ({ expr: t < 51.45 ? 'full0' : 'shock', gaze: 0, gazeY: 1, arms: t < 51.45 ? 'down' : 'cheeks' }), -2.3, 0.13)], { box: [0, 0.76, -1.55, 0.95, {}], open: [51.3, 51.62], openTo: 1.5, gold: [0, 1.05, -0.8, 0.35], glint: [0, 0.98, -1.35, 0.36, 0.6] }),
  // "he thought he was rich."  - big beat
  S(51.94, 'site', 'zoom', mv([0.1, 1.36, 0.6], [-0.03, 1.3, 0.2], [0, 1.2, ZS], 44, [0, 1.15, ZS]), [P('jerk', 0, (tl, t) => ({ expr: 'laugh', arms: 'up', rich: true, bob: true }), ZS)], { hole: 1, rain: [51.0, 0, -2.0], big3: ['rich', 0, 1.8, -2.1, 52.5] }),
  // "He immediately insulted the boss, called him a loser,"
  S(53.18, 'site', 'pull', mv([-0.18, 1.5, 1.2], [0.03, 1.44, 0.75], [0, 1.26, ZS], 46, [0, 1.15, ZS]), [P('jerk', -0.42, (tl, t) => ({ expr: t < 54.85 ? 'scream' : 'laugh', gaze: 1, arms: 'point', talk: true, bob: true }), ZS), P('boss', 0.44, (tl, t) => ({ expr: t < 53.7 ? 'full0' : 'shock', gaze: -1, arms: t < 53.7 ? 'hips' : 'down' }), ZS)], { hole: 1, say: [(t) => (t < 54.94 ? 'bDumb' : 'bLoser'), 0.0, 1.96, -1.8, 53.75, 55.05] }),
  // "and quit on the spot."  - through the wall
  S(55.6, 'site', 'pull', mv([0.16, 1.55, 2.4], [-0.02, 1.48, 2.0], [0.03, 1.2, -2.4], 46, [0, 1.1, -2.6]), [P('jerk', 0.05, (tl, t) => (t < 55.92 ? { expr: 'laugh', arms: 'up', gaze: 0 } : { back: true, arms: 'up', walk: true }), (tl, t) => -1.9 - 1.5 * easeOut(seg(t, 55.92, 56.14)) - 3.6 * seg(t, 56.14, 57.05)), P('himWork', -0.47, (tl, t) => ({ expr: t < 56.12 ? 'neutral' : 'shock', gaze: 0.8, arms: 'down' }), -1.75), P('herWork', 0.54, (tl, t) => ({ expr: t < 56.12 ? 'judge' : 'shock', gaze: -0.8, arms: t < 56.12 ? 'cross' : 'cheeks' }), -1.75)], { man: 56.12, hole: 1, chunks: [56.12, 0.05, 0.95, -3.35, 1.5, 1], bang: 56.12, steam: [0.05, 0.9, -3.2, 56.12] }),
  // "He even shouted that he was rich and didn't need the job anymore,"
  S(56.98, 'house', 'push', mv([-0.2, 1.42, 1.0], [0.06, 1.34, 0.35], [0, 1.2, ZT], 46, [0, 1.1, ZT]), [P('jerk', (tl) => 0.1 * Math.sin(tl * 5), (tl, t) => ({ expr: 'laugh', arms: 'up', rich: true, talk: true, bob: true }), ZT, (tl) => 0.1 * Math.abs(Math.sin(tl * 8)))], { manF: 1, burst: [56.8, 0, 0.9, -1.95], say: [(t) => (t < 58.19 ? 'bRich' : 'bNeed'), -0.02, 1.86, -1.85, 57.5, 58.3] }),
  // "but what he didn't know was that"
  S(59.26, 'site', 'pull', mv([0.2, 1.55, 1.4], [-0.02, 1.48, 0.9], [0, 1.3, -1.9], 47, [0, 1.25, -1.9]), [P('himWork', -0.5, (tl, t) => ({ expr: 'smug', gaze: 0.6, arms: 'cross' }), -1.9), P('herWork', 0.5, (tl, t) => ({ expr: t < 60.0 ? 'judge' : 'grin', gaze: -0.6, arms: 'cross' }), -1.9)], { man: -1, hole: 1, steam: [0.05, 0.6, -3.2, 56.6] }),
  // "the coins were completely fake."
  S(60.6, 'bench', 'push', mv([-0.12, 1.42, 0.7], [0.03, 1.38, 0.42], [0, 1.2, -1.6], 46, [0, 1.25, -1.55], 0.004), [], { big: [-0.24, 1.42, -1.7, 0.56, 60.75, 61.75], pap: ['receipt', 0.23, 1.3, -1.5, 0.56, 61.15], tinbox: 1 }),
  // ================= PAYOFF
  // "And after he left,"
  S(62.24, 'site', 'pull', mv([-0.24, 1.55, 1.3], [0.02, 1.5, 0.95], [0, 1.3, -1.9], 47, [0, 1.25, -1.9]), [P('boss', 0.42, (tl, t) => ({ expr: 'grin', gaze: -1, arms: 'hips' }), -1.85), P('himWork', -0.44, (tl, t) => ({ expr: 'laugh', gaze: 1, arms: 'clap', bob: true }), -1.85)], { man: -1, hole: 1 }),
  // "the boss revealed something even better."
  S(63.22, 'trailer', 'whip 1', mv([0.18, 1.52, 0.7], [-0.03, 1.44, 0.2], [0, 1.22, -2.2], 45, [0, 1.2, -2.4]), [P('boss', -0.2, (tl, t) => ({ expr: t < 64.1 ? 'sly' : 'grin', gaze: t < 64.1 ? 0.7 : 0, arms: t < 64.1 ? 'cross' : 'serve', talk: true }), -2.68)], { pap: ['back', 0.3, 1.2, -2.0, 0.56, 64.15] }),
  // "He had already been planning to fire that coworker"
  S(65.04, 'trailer', 'push', mv([-0.1, 1.34, 0.05], [0.03, 1.3, -0.15], [0, 1.2, -1.8], 47, [0, 1.2, -1.8], 0.003), [], { pap: ['fire', 0, 1.36, -1.8, 1.0, -1, 66.24], bang: 66.32 }),
  // "because he was constantly showing up late."
  S(67.0, 'trailer', 'push', mv([0.1, 1.34, 0.05], [-0.03, 1.3, -0.15], [0, 1.2, -1.8], 47, [0, 1.2, -1.8], 0.003), [], { pap: ['late', 0, 1.36, -1.8, 1.0, -1, 67.2, 68.45] }),
  // "The poster ended his story by saying"
  S(68.8, 'home', 'pull', mv([-0.22, 1.52, 0.9], [0.03, 1.46, 0.4], [0, 1.24, -2.1], 46, [0, 1.25, -2.2]), [P('himWork', -0.42, (tl, t) => ({ expr: 'grin', gaze: 0.3, arms: 'give', talk: true }), -2.3), P('herWork', 0.44, (tl, t) => ({ expr: 'smug', gaze: -1, arms: 'cross' }), -2.3)], { }),
  // "those fake coins were the best $40"
  S(70.34, 'home', 'push', mv([-0.1, 1.78, -0.75], [0.04, 1.82, -1.05], [0, 1.72, -3.2], 46, [0, 1.85, -3.2], 0.003), [], { frame: [0, 1.86, -3.27, 1.15], stars: [0, 1.86, -3.1, 71.7, 1.6] }),
  // "he had ever spent."
  S(72.02, 'home', 'pull', mv([0.16, 1.55, 1.1], [-0.02, 1.5, 0.7], [0, 1.3, -2.1], 46, [0, 1.25, -2.1]), [P('himWork', -0.44, (tl, t) => ({ expr: 'laugh', gaze: 0.5, arms: 'up', bob: true }), -2.3), P('herWork', 0.44, (tl, t) => ({ expr: 'laugh', gaze: -0.5, arms: 'clap', bob: true }), -2.3)], { frame: [0, 1.95, -3.27, 0.9], conf: 72.1 }),
  // "Imagine quitting your job over a treasure"
  S(73.42, 'house', 'whip 1', mv([-0.2, 1.4, 0.9], [0.04, 1.32, 0.35], [0, 1.1, -2.0], 45, [0, 1.1, -2.0]), [P('jerk', 0, (tl, t) => ({ expr: t < 74.45 ? 'smug' : 'confused', gaze: 0, gazeY: t < 74.45 ? 0 : 1, arms: 'hold' }), ZT)], { manF: 1, box: [0, 0.62, -1.82, 0.95, { lid: 1.5 }], turn: [74.3, 75.1], glint: [0, 0.9, -1.7, 0.34], glintEnd: 74.4 }),
  // "that wasn't even real."
  S(75.0, 'house', 'push', on(0, ZT, HA - 0.03, 2.2, 1.7, 0.05, 42), [P('jerk', 0, (tl, t) => ({ expr: t < 75.35 ? 'full0' : 'scream', gaze: 0, gazeY: 1, arms: 'hold' }), ZT)], { manF: 1, box: [0, 0.62, -1.82, 0.95, { tin: 1, lid: 1.5 }], turn: [74.3, 75.1], fall: [74.6, 0, 0.86, -1.62] }),
];
export const total = 76.2;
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
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  for (const k in DYN) DYN[k].visible = false;
  disL.forEach((l) => { l.intensity = 0; }); chunkM.visible = false; rainC.visible = false; flakes.forEach((m) => { m.visible = false; });
  if (s.set === 'site') setTex(siteWall, wallTex[s.man !== undefined && t >= s.man ? 2 : s.hole ? 1 : 0]);
  if (s.set === 'cav') { cavWall.material.map = cvT[s.wall && t < s.wall ? 0 : 1]; }
  if (s.set === 'lotto') lotto(t);
  if (s.set === 'house') { const k = s.old ? 0 : s.reno ? seg(t, s.reno, s.reno + 0.42) : 1; oldH.visible = k < 0.55; newH.visible = k > 0; newH.scale.y = Math.max(0.001, backOut(k, 1.1)); setTex(facade, facT[s.manF ? 1 : 0]); exDoor.visible = !s.manF; if (s.van) show('van', s.van[0], 0, s.van[1], 0.95); }
  if (s.set === 'home') planBoard(s.plan ? seg(t, s.plan[0], s.plan[1]) : t > 42 ? 1 : 0);
  hoBoard(s.set === 'home' && !s.frame);
  if (s.box) { const [x, y, z, k, o] = s.box, q = { ...o }; if (s.open) q.lid = (s.openTo ?? 1) * easeInOut(seg(t, s.open[0], s.open[1])); if (s.turn) q.tin = smooth(seg(t, ...s.turn)); if (s.shut) q.lid = 1 - easeInOut(seg(t, s.shut - 0.22, s.shut)); gbox(t, x, y + (s.shut ? 0.03 * spring(t, s.shut, 7, 12) : 0), z, k, q); }
  if (s.boxIn) { const k = easeOut(seg(t, s.boxIn, s.boxIn + 0.5)); gbox(t, 0, 0.75 + 0.1 * Math.sin(Math.PI * k), lerp(-1.98, -1.42, k), 0.84, { lid: 0, ry: 0.5 * (1 - k) }); }
  if (s.tinbox) gbox(t, -0.2, 0.76, -1.95, 0.8, { tin: smooth(seg(t, 60.8, 61.7)), ry: 0.2 });
  if (s.rain) coinRain(t, s.rain); if (s.burst) coinBurst(t, s.burst); if (s.chunks) chunks(t, s.chunks);
  if (s.big) { const [x, y, z, k, a, b] = s.big; bigCoin(t, x, y, z, k, a, b, 0.22 * Math.sin(t * 2.1) - 5 * (1 - easeOut(seg(t, s.t0 - 0.1, s.t0 + 0.55))) ** 2 * 0.5); }
  if (s.fall) { const [a, x, y, z] = s.fall; flakes.forEach((m, i) => { const q = t - a - hash(i) * 1.1; m.visible = q > 0 && q < 1.0; m.position.set(x + (hash(i * 3) - 0.5) * 0.5, y + 0.15 * q - 1.3 * q * q, z + 0.15 * hash(i * 7)); m.rotation.set(q * 9 + i, q * 7, i); }); }
  if (s.gold) { const [x, y, z, k] = s.gold, o = s.open ? seg(t, s.open[0], s.open[1]) : 1; disL[0].color.set(0xffb030); disL[0].intensity = k * o * (1 + 0.12 * Math.sin(t * 13)); disL[0].position.set(x, y, z); }
  if (s.red) { disL[0].color.set(0xff2a18); disL[0].intensity = 5; disL[0].position.set(-0.9, 1.2, -1.3); disL[1].color.set(0xff5a20); disL[1].intensity = 3; disL[1].position.set(0.9, 0.7, -1.4); }
  if (s.glowP) { const x = R(s.cast[0][1], t - s.t0, t); disL[1].color.set(0x7ad0ff); disL[1].intensity = 0.45; disL[1].position.set(x, 0.8, -1.35); }
  if (s.phone) { const [x, y, z, k, a, l, zz] = s.phone, tl = t - s.t0; show('phone', x, y + 0.01 * Math.sin(t * 3), z, k, 0.06 * Math.sin(t * 1.7), 0.02 * Math.sin(t * 2.3)); phoneApp(easeInOut(seg(t, a - 0.2, zz)) * 1.7 , seg(t, l, l + 0.28), seg(t, zz, zz + 0.25)); void tl; }
  ppG.sheet.material.color.setScalar(s.set === 'bench' ? 0.72 : 1);
  if (s.pap) { const [m, x, y, z, k, a, b, e] = s.pap, q = a < 0 ? 1 : easeOut(seg(t, a - 0.16, a + 0.02)); if (t >= (a < 0 ? 0 : a - 0.16)) { paper(m === 'back' ? 'fire' : m, e ? seg(t, b, e) : b ? seg(t, b, b + 0.12) : 0); const j = a < 0 ? 0 : spring(t, a + 0.02, 6, 9); show('paper', x, y + (m === 'quit' ? 0.5 : -0.55) * (1 - q), z + (m === 'quit' ? 0.35 * (1 - q) : 0), k, m === 'back' ? 0 : 0.05 * Math.sin(t * 2), -0.05 + 0.08 * j + 0.3 * (1 - q)); if (m === 'quit') DYN.paper.rotation.x = -0.25; } }
  if (s.lapB) show('lapBack', ...s.lapB, s.lapK, -0.25); if (s.lap) { show('lap', ...s.lap, 1); shopPage(seg(t, s.shop[0], s.shop[1]), seg(t, s.shop[2], s.shop[2] + 0.1)); }
  if (s.loot) { const [x, y, z, k, a, b] = s.loot, p = pop(t, a, 0.26), q = pop(t, b, 0.26); if (t >= a) show('loot', x, y + 0.25 * (1 - easeOut(seg(t, a, a + 0.2))), z, k * Math.max(0.01, p)); if (t >= b) show('gems', x, y + 0.25 * (1 - easeOut(seg(t, b, b + 0.2))), z + 0.04, k * Math.max(0.01, q)); disL[0].color.set(0xffd070); disL[0].intensity = 1.1 * seg(t, a, a + 0.2); disL[0].position.set(0, 1.1, -1.1); }
  if (s.hammer) { const a = s.hammer[0], w = easeInOut(seg(t, a - 0.55, a - 0.2)), h = seg(t, a - 0.12, a) ** 2; show('hammer', 0.16 + 0.05 * h, 0.95 - 0.02 * h, -2.25 - 0.2 * h, 1.1, 0, -0.1 + 0.5 * w - 0.75 * h); DYN.hammer.rotation.x = -0.75 * h; }
  if (s.bulb) { const [x, y, z, a] = s.bulb; if (t >= a) { show('bulb', x, y + 0.015 * Math.sin(t * 4), z, Math.max(0.01, pop(t, a, 0.26)) * 0.8, 0, 0.06 * Math.sin(t * 5)); disL[0].color.set(0xffe08a); disL[0].intensity = 0.5; disL[0].position.set(x, y, z + 0.35); } }
  if (s.ticket) show('ticket', s.ticket[0], s.ticket[1] + 0.05 * Math.sin(t * 7), s.ticket[2], 1.15, 0, 0.12 * Math.sin(t * 9));
  if (s.frame) show('frame', ...s.frame);
  if (s.big3) { const [n, x, y, z, a, b] = s.big3, at = b && t >= b ? b : a; if (t >= at) show(R(n, t, t), x, y + 0.012 * Math.sin(t * 5), z, Math.max(0.01, pop(t, at, 0.28)), 0.07 * Math.sin(t * 3), -0.05); }
  if (s.say) { const [n, x, y, z, a, b] = s.say, at = b && t >= b - 0.1 ? b - 0.1 : a; if (t >= at) show(R(n, t, t), x, y + 0.012 * Math.sin(t * 4), z, Math.max(0.01, pop(t, at, 0.24)), 0, -0.04 + 0.03 * Math.sin(t * 6)); }
  cashRain.forEach((m, i) => { const q = s.cash !== undefined ? t - s.cash + 0.4 - 0.5 * hash(i * 3) : -1; m.visible = q > 0; if (q <= 0) return; const p = (q * (0.5 + 0.25 * hash(i)) + 0.0) % 1.15; m.position.set((hash(i * 7) - 0.5) * 2.4 + 0.08 * Math.sin(q * 5 + i), 2.75 - p * 2.3, -2.6 + 1.2 * hash(i * 11)); m.rotation.set(q * 4 + i, q * 3 + i * 2, i); });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.12 * hash(i) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 0.5 + 0.9 * hash(i * 3); m.position.set(sd * 1.0 - sd * v * Math.min(q, 1.2) * 1.1 + 0.05 * Math.sin(q * 8 + i), 1.0 + (2.6 + hash(i * 5)) * q * Math.exp(-q * 1.1) - 0.35 * q * q, -2.2 + 0.9 * hash(i * 7)); m.rotation.set(q * 7 + i, q * 5, i); m.scale.setScalar(1.2); });
  stars.forEach((m, i) => { m.visible = false; if (s.stars && t > s.stars[3]) { const st = s.stars, q = t - st[3] - 0.03 * (i % 4), w = st[4] ?? 1; if (q > 0 && q < 0.7) { m.visible = true; const a = i / 14 * 6.283 + 0.3, r = (0.28 + 0.34 * easeOut(clamp(q / 0.6))) * w; m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)) * (0.7 + 0.4 * w))); m.rotation.z = q * 3 + i; } }
    else if (s.glint && (!s.glintEnd || t < s.glintEnd) && (!s.open || t > s.open[0] + 0.1)) { const [x, y, z, w] = s.glint, c = t * 1.5 + i / 14 * 3, n = Math.floor(c), f = c - n, k = Math.sin(Math.PI * clamp(f / 0.45)); if (f < 0.45) { m.visible = true; m.position.set(x + (hash(n * 7 + i * 3) - 0.5) * 2 * w, y + (hash(n * 5 + i) - 0.4) * 0.34, z + 0.1 * hash(i)); m.scale.setScalar(Math.max(0.01, k * (0.5 + 0.7 * hash(n + i)) * (s.glint[4] ?? 1))); m.rotation.z = f * 1.5; } } });
  puffs.forEach((m, i) => { m.visible = false; if (s.steam) { const q = t - s.steam[3] - 0.02 * i, sd = i % 2 ? 1 : -1, life = 1.6 + hash(i); if (q > 0 && q < life) { const k = q / life, a = i / 12 * 6.283; m.visible = true; m.position.set(s.steam[0] + Math.cos(a) * (0.25 + 0.75 * easeOut(k)), s.steam[1] + Math.sin(a) * (0.35 + 0.5 * easeOut(k)), s.steam[2] + 0.3 * k); m.scale.setScalar(0.7 + 2.0 * k); m.material.opacity = 0.6 * (1 - k); } void sd; } });
}
const hoBoard = (v) => { bdG.visible = v; };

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
  if (s.bang !== undefined) { const e = 0.024 * spring(t, s.bang, 9, 10); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set('fortune hidden excited quit immediately problem fake original construction renovated rule simple money valuables keep nightmare fun clothes accent further private instagram pictures boss trouble unfortunately known years fired idea joked won lottery believe moment arrived gold $40 metal box wall discovered opened rich insulted loser spot shouted anymore know completely left better planning fire constantly late best imagine treasure real'.split(' '));
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'$-]/g, ''); w.hi = w[3] === 'b' || (!hit && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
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

