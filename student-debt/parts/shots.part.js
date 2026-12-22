// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW0 = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'], RAW = [];
for (const w of RAW0) { if (/^[,-]/.test(w[0]) && RAW.length) { const p = RAW.at(-1); p[0] += w[0]; p[2] = w[2]; } else RAW.push([...w]); }      // "$68" + ",000", "Harley" + "-Davidson"
const FIX = { 'off,': 'off.', 'future,': 'future.', 'working,': 'working.' };      // sentence ends, as in the script
const WORDS = RAW.map((w) => [FIX[w[0]] ?? w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const PZ = -1.2, macro = (y0, z0, y1, z1, ly, fov = 42, lyB) => mv([-0.1, y0, z0], [0.05, y1, z1], [0, ly, PZ], fov, [0, ly, PZ], 0.004, lyB !== undefined ? [0, lyB, PZ] : undefined);
// the bike: [x, z, turn]; the rider sits on the saddle
const BZ = -1.75, saddle = (x, z, r) => [x - 0.22 * Math.cos(r), z + 0.22 * Math.sin(r) - 0.02];
const rider = (id, x, z, r, ps) => { const X = typeof x === 'function' ? (tl, t) => saddle(x(tl, t), z, r)[0] : saddle(x, z, r)[0]; return [id, X, saddle(0, z, r)[1], (tl, t) => ({ arms: 'ride', sit: true, ...R(ps, tl, t) }), 0.075]; };
const BUILD = ['frame', 'wheels', 'engine', 'pipes', 'fenders', 'tank', 'seat', 'bars'];
const cheer = [P('g2', -1.35, { expr: 'laugh', arms: 'up', bob: true }, -2.9), P('g4', 1.4, { expr: 'laugh', arms: 'up', bob: true }, -2.9)];

const SHOTS = [
  // ================= HOOK
  // "I thought someone had made a mistake"
  S(0, 'apt', null, mv([-0.12, 1.24, 0.35], [0.1, 1.17, -0.1], [0, 1.02, Z0], 40, [0, 1.1, Z0]), [P('kid', 0, (tl, t) => ({ expr: t < 0.55 ? 'confused' : 'shock', gazeY: t < 0.95 ? 0.9 : 0, gaze: 0, arms: 'hold', prop: 'letter', talk: true }))]),
  // "when I received a letter saying my entire"
  S(1.34, 'apt', 'push', macro(1.34, 0.95, 1.28, 0.62, 1.16, 43, 1.18), [], { paper: (t) => ({ hi: 0 }), pIn: 1.34 }),
  // "$68,000 student loan balance"
  S(3.22, 'apt', 'zoom', macro(1.24, 0.62, 1.21, 0.42, 1.12, 43), [], { paper: (t) => ({ hi: easeOut(seg(t, 3.4, 3.95)) }) }),
  // "had been paid off."  - the stamp
  S(5.44, 'apt', 'pull', macro(1.14, 0.75, 1.12, 0.55, 1.02, 43), [], { paper: (t) => ({ hi: 1, stamp: seg(t, 5.9, 6.02) }), stampAt: 6.02 }),
  // "But when I called the loan company,"
  S(6.46, 'apt', 'pull', on(-0.1, Z0, HA, 2.3, 1.75, 0.12, 36), [P('kid', -0.1, (tl, t) => ({ expr: 'confused', arms: 'call', gaze: 0.8, talk: t > 6.9 }))]),
  // "they confirmed that a family member"
  S(7.84, 'office', 'whip 1', mv([-0.28, 1.4, 0.3], [0.02, 1.32, -0.15], [0.02, 1.2, -2.7], 46, [0, 1.15, -2.7]), [P('agent', 0, (tl, t) => ({ expr: t > 8.6 ? 'laugh' : 'grin', talk: true, arms: t > 8.55 ? 'heart' : 'down', gaze: -0.3 }), -2.75), P('agent2', () => -1.75, { expr: 'neutral', talk: true, arms: 'down', gaze: 1 }, -2.85)]),
  // "had paid every single dollar."
  S(9.2, 'office', 'push', macro(1.3, 1.25, 1.24, 1.0, 1.14, 43), [], { mon: (t) => [Math.round(68000 * easeOut(seg(t, 9.3, 10.4)) / 10) * 10, seg(t, 10.46, 10.72)] }),
  // "I immediately knew"
  S(10.98, 'apt', 'pull', on(0, Z0, HA, 2.05, 1.5, 0.1, 34), [P('kid', 0, (tl, t) => ({ expr: t < 11.5 ? 'full0' : 'cry', arms: 'call', gaze: t < 11.5 ? 0.6 : 0 }))]),
  // "it was my dad."
  S(11.94, 'home', 'zoom', on(0, Z0, HA, 1.85, 1.5, 0.05, 36), [P('dad', 0, (tl, t) => ({ expr: 'content', arms: t > 12.2 ? 'wave' : 'down', bob: true }))], { stars: [0, 1.15, -2.0, 12.3] }),
  // ================= BUILD: who dad is
  // "He's always been supportive,"
  S(12.76, 'grad', 'pull', mv([-0.3, 1.4, 1.0], [0.08, 1.34, 0.6], [0, 1.18, -2.1], 48, [0, 1.1, -2.1]), [P('kidG', 0.42, { expr: 'laugh', arms: 'up', gaze: -1, bob: true }, -2.15), P('dadG', -0.4, { expr: 'laugh', arms: 'hold', gaze: 1, bob: true }, -2.05), ...cheer], { conf: 12.8, kidS: [-0.4, 0.74, -1.98] }),
  // "but he never had much money."
  S(13.9, 'home', 'push', on(0, Z0, HA, 2.05, 1.6, 0.1, 37), [P('dad', 0, (tl, t) => ({ expr: t < 14.5 ? 'neutral' : 'awkward', gazeY: t < 14.6 ? 1 : 0, arms: 'hold', prop: 'wallet' }))], { moth: [0, 0.86, -1.8, 14.3] }),
  // "He's 61, works maintenance"
  S(15.28, 'fac', 'pull', mv([-0.35, 1.45, 1.3], [0.05, 1.36, 0.75], [0, 1.22, -2.2], 48, [0, 1.1, -2.1]), [P('dadW', 0.3, (tl, t) => ({ expr: 'grin', arms: 'mug', prop: 'wrench', gaze: -0.4, bob: true }), -2.05)]),
  // "at a factory,"
  S(16.62, 'fac', 'push', mv([-0.55, 1.36, -0.35], [-0.42, 1.3, -0.6], [-0.5, 1.2, -2.3], 46, [-0.5, 1.2, -2.3]), [P('dadW', -0.42, (tl, t) => ({ expr: 'squint', arms: 'side', gaze: -1, gazeY: 0, sweat: true, bob: true }), -2.3)], { spark: [-0.86, 1.15, -2.5] }),
  // "and has spent most of his life working hard"  - young, middle, old, same machine
  S(17.52, 'fac', 'pull', mv([-0.2, 1.3, 0.55], [0.1, 1.24, 0.1], [0, 1.1, -2.0], 43, [0, 1.1, -2.0]), ['dadYW', 'dadMW', 'dadW'].map((id, i) => P(id, 0, (tl, t) => { const k = flip(t, 17.52, 0.52, 3); return { hide: k !== i, pop: i ? 0.9 + 0.1 * backOut(seg(t, 17.52 + i * 0.52, 17.72 + i * 0.52)) : 1, expr: ['grin', 'squint', 'tired'][i], arms: 'mug', prop: 'wrench', work: 13, bob: true, sweat: i > 0 }; }, -2.0)), { ages: 1 }),
  // "just to get by."
  S(19.12, 'home', 'push', mv([-0.1, 1.2, -0.3], [0.06, 1.15, -0.55], [0, 1.02, Z0], 45, [0, 1.0, Z0]), [P('dad', 0, (tl, t) => ({ expr: 'tired', gazeY: 1, arms: 'hold' }))], { jar: [0, 0.78, -1.72, 19.5] }),
  // "When I called him crying"
  S(20.08, 'apt', 'pull', on(-0.05, Z0, HA, 2.15, 1.65, 0.12, 36), [P('kid', -0.05, (tl, t) => ({ expr: 'cry', tears: true, arms: 'call', talk: true, gaze: 0.3 }))], { mood: 'night' }),
  // "and asked if he had really paid off my loans,"
  S(21.1, 'apt', 'push', on(0, Z0, HA + 0.01, 1.6, 1.22, 0.05, 34, 0.0), [P('kid', 0, (tl, t) => ({ expr: 'cry', tears: true, arms: 'call', talk: t < 22.95, gaze: 0 }))], { mood: 'night' }),
  // "he acted like it was nothing."
  S(23.16, 'home', 'whip 1', on(0.1, Z0, HA, 2.25, 1.75, 0.12, 37), [P('dad', 0.1, (tl, t) => ({ expr: t < 23.8 ? 'neutral' : 'content', arms: t > 23.7 ? 'shrug' : 'call', gaze: -0.6 }))]),
  // "He simply told me not to worry"
  S(24.4, 'home', 'push', on(0, Z0, HA, 1.75, 1.35, 0.06, 35, 0.0), [P('dad', 0, (tl, t) => ({ expr: 'content', arms: 'call', talk: true, gaze: -0.3 }))]),
  // "and to focus on building my future."
  S(25.66, 'hill', 'pull', mv([-0.35, 1.5, 1.7], [0.1, 1.42, 1.25], [0.12, 1.16, Z0], 49, [0, 1.1, Z0]), [P('kid', (tl) => -0.68 + 0.26 * tl, (tl, t) => ({ expr: 'grin', gaze: 1, walk: true, arms: 'down', bob: true }))], { post: [0.5, -2.3] }),
  // "But a few weeks later,"
  S(27.36, 'drv', 'pull', mv([-0.6, 1.4, 1.4], [-0.1, 1.32, 1.0], [-0.35, 1.12, Z0], 47, [-0.3, 1.1, Z0]), [P('kidJ', (tl) => -1.0 + 0.62 * tl, (tl, t) => ({ expr: 'grin', gaze: 1, walk: true, arms: 'wave', bob: true }))]),
  // "I discovered"  - the garage is wrong
  S(28.5, 'gar', 'push', mv([0.5, 1.5, 1.25], [0.12, 1.42, 0.85], [0.1, 1.02, -2.1], 50, [0, 1.0, -2.2]), [P('kidJ', 0.55, (tl, t) => ({ expr: 'confused', gaze: -1, gazeY: 0.7, arms: 'down' }), -2.45)], { gone: 1 }),
  // "how he actually got the money."  - down to the empty outline
  S(29.3, 'gar', 'push', mv([0.25, 1.95, 1.35], [0.0, 1.85, 0.75], [0.05, 0.3, -1.9], 52, [0, 0.0, -1.75], 0.004, [0, 0.12, -1.8]), [], { gone: 1 }),
  // ================= EXPLANATION: what he sold
  // "My dad had secretly sold"
  S(30.88, 'drv', 'pull', mv([-0.2, 1.38, 1.3], [0.08, 1.3, 0.9], [-0.05, 1.06, -2.0], 48, [0, 1.1, -2.0]), [P('dad', -0.48, (tl, t) => ({ expr: 'content', gaze: 1, arms: 'shake' }), -1.95), P('buyer', 0.5, (tl, t) => ({ expr: 'grin', gaze: -1, arms: 'shakeL', talk: true }), -1.95)], { bike: [0.05, -2.95, -0.12], cashAt: 31.5 }),
  // "his Harley-Davidson motorcycle."
  S(32.24, 'gar', 'zoom', mv([1.5, 0.95, 1.3], [1.1, 0.88, 1.0], [0.2, 0.54, BZ], 49, [0.2, 0.6, BZ + 0.3]), [], { bike: [0, BZ, -0.62], stars: [0.35, 0.75, -1.2, 32.6], stars2: 33.4 }),
  // "Not just any motorcycle,"  - close along the chrome
  S(34.02, 'gar', 'push', mv([-0.75, 0.62, -0.25], [0.5, 0.74, -0.22], [-0.6, 0.4, BZ], 46, [0, 0.45, BZ + 0.15], 0.004, [0.42, 0.6, BZ]), [], { bike: [0, BZ, 0] }),
  // "but the one he'd spent years restoring"  - part by part
  S(35.28, 'gar', 'pull', mv([-0.35, 1.2, 2.35], [0.2, 1.1, 1.95], [0.0, 0.72, BZ], 53, [0, 0.7, BZ]), [P('dadY', -0.18, (tl, t) => ({ expr: 'grin', gazeY: 1, arms: 'mug', prop: 'wrench', work: 15, bob: true }), -2.35)], { bike: [0, BZ, -0.42], build: [35.34, 0.185] }),
  // "even before I was born."
  S(36.98, 'gar', 'push', mv([-0.2, 1.4, 1.75], [0.05, 1.3, 1.3], [0.02, 0.98, -2.2], 48, [0, 1.1, -2.2]), [P('dadY', -0.42, { expr: 'laugh', gaze: 1, arms: 'hold', prop: 'rag' }, -2.25), P('mom', () => 0.5, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: 'hold', bob: true }), -2.25)], { bike: [-0.22, -1.6, -0.35], heart: [0.5, 0.98, -2.1, 37.7] }),
  // "He always called it his"
  S(38.42, 'road', 'pull', mv([-0.5, 1.08, 2.3], [0.1, 1.0, 2.0], [0.02, 0.8, BZ], 53, [0, 0.9, BZ]), [rider('dadR', 0, BZ, -0.4, (tl, t) => ({ expr: 'laugh', gaze: 0.8, bob: false }))], { bike: [0, BZ, -0.4], ride: 1 }),
  // "retirement ride."  - the plate
  S(39.26, 'road', 'push', mv([-1.72, 0.56, -1.25], [-1.5, 0.45, -1.52], [-0.9, 0.34, BZ], 46, [-0.93, 0.32, BZ], 0.003), [rider('dadR', 0, BZ, 0, { expr: 'laugh', gaze: 1 })], { bike: [0, BZ, 0], ride: 1 }),
  // "It was the one thing he'd been saving for himself"
  S(40.26, 'gar', 'pull', mv([-0.4, 1.28, 2.3], [0.1, 1.2, 1.85], [0, 0.82, -1.9], 52, [0, 1.0, -2.1]), [P('dad', -0.1, (tl, t) => ({ expr: 'content', gazeY: 1, gaze: 0.5 * Math.sin(t * 3), arms: 'mug', prop: 'rag', work: 9 }), -2.25)], { bike: [0, -1.65, -0.42], stars: [0.3, 0.75, -1.4, 41.2] }),
  // "after decades of working."
  S(42.12, 'fac', 'push', macro(1.34, 1.05, 1.27, 0.72, 1.14, 43), [], { years: (t) => Math.round(1 + 41 * easeInOut(seg(t, 42.2, 43.3))) }),
  // "And he sold it"  - it rides away
  S(43.88, 'drv', 'whip 1', mv([-0.35, 1.3, 1.6], [-0.1, 1.24, 1.35], [-0.1, 0.98, -2.0], 49, [-0.4, 1.1, -2.0], 0.006, [-0.62, 1.0, -2.0]), [P('dad', -0.72, (tl, t) => ({ expr: 'sad', gaze: 1, arms: t > 44.4 ? 'wave' : 'down' }), -2.0), rider('buyerH', (tl) => 0.35 + 2.1 * tl * tl, -2.5, 0, { expr: 'grin', gaze: 1 })], { bike: [(tl) => 0.35 + 2.1 * tl * tl, -2.5, 0], ride: 0.4 }),
  // "to erase my student debt."
  S(44.94, 'apt', 'push', macro(1.3, 0.75, 1.26, 0.45, 1.16, 43), [], { paper: (t) => ({ hi: 1, wipe: easeInOut(seg(t, 45.0, 45.75)), zero: seg(t, 45.8, 46.05) }), erase: [45.0, 45.75] }),
  // "The bike was apparently"
  S(46.62, 'gar', 'pull', mv([0.75, 1.5, 0.35], [0.6, 1.46, -0.2], [0.42, 1.36, -2.9], 48, [0.4, 1.3, -2.8]), [P('dad', 0.1, (tl, t) => ({ expr: 'content', gaze: 1, gazeY: -0.9, arms: 'down' }), -2.55)], { gone: 1 }),
  // "his biggest personal dream,"  - into the map, onto the road
  S(47.5, 'road', 'push', mv([2.75, 0.98, -0.75], [2.15, 0.94, -1.0], [0.1, 0.86, BZ], 47, [0.3, 0.9, BZ]), [rider('dadR', 0, BZ, 0, (tl, t) => ({ expr: 'laugh', gaze: 0, arms: 'hold' }))], { bike: [0, BZ, 0], ride: 1 }),
  // "and now it was gone"
  S(48.98, 'gar', 'pull', mv([-0.15, 1.3, 2.2], [0.08, 1.22, 1.8], [0, 0.84, -1.95], 52, [0, 1.0, -2.1]), [P('dad', -0.05, (tl, t) => ({ expr: t < 49.82 ? 'content' : 'sad', gazeY: 0.9, arms: 'down' }), -2.3)], { bike: [0, -1.65, -0.42], vanish: 49.84, gone: 49.84 }),
  // "because he wanted me to have"
  S(50.12, 'home', 'push', on(0, Z0, HA, 1.95, 1.5, 0.1, 36), [P('dad', 0, (tl, t) => ({ expr: 'content', gazeY: 1, arms: 'hold', prop: 'photo' }))]),
  // "a better financial future."
  S(51.2, 'hill', 'pull', mv([-0.3, 1.4, 1.2], [0.1, 1.34, 0.75], [0.12, 1.2, Z0], 46, [0, 1.1, Z0]), [P('kidF', -0.2, (tl, t) => ({ expr: 'laugh', arms: t > 51.5 ? 'raise' : 'down', prop: 'keys', gaze: 0.5, bob: true }))], { post: [0.5, -2.3], stars: [0.25, 1.2, -1.95, 51.6] }),
  // "I felt incredibly guilty."
  S(52.54, 'apt', 'push', on(0, Z0, HA, 1.85, 1.3, 0.05, 35, 0.0), [P('kid', 0, (tl, t) => ({ expr: 'cry', tears: t > 53.4, gazeY: 1, arms: t > 53.3 ? 'cheeks' : 'down' }))], { mood: 'night' }),
  // "I was finally free from"  - the chain snaps
  S(54.22, 'hill', 'pull', mv([-0.05, 1.24, 2.3], [0.15, 1.16, 1.95], [0.14, 0.8, Z0], 52, [0, 0.9, Z0]), [P('kid', -0.48, (tl, t) => ({ expr: t > 54.95 ? 'laugh' : 'tired', arms: t > 54.95 ? 'up' : 'down', gaze: t > 54.95 ? 0 : 0.8, bob: t > 54.95 }))], { rock: [() => 0.5, -1.95], snap: 54.95, stars: [-0.1, 0.45, -1.8, 54.95] }),
  // "$68,000 of debt,"  - and rolls out of his life
  S(55.52, 'hill', 'zoom', mv([0.3, 0.95, 0.8], [0.46, 0.92, 1.05], [0.46, 0.58, Z0], 47, [0.5, 0.6, -1.5], 0.005, [0.6, 0.8, Z0]), [P('kid', () => 0.45, { expr: 'laugh', arms: 'up', bob: true }, -2.9, (tl, t) => -0.85 * (1 - easeOut(seg(t, 56.42, 56.75))))], { rock: [(t) => 0.5 + 2.6 * Math.max(0, t - 56.35) ** 2, -1.95], cut: 1 }),
  // "but my dad had given up"
  S(57.26, 'gar', 'pull', mv([-0.3, 1.36, 1.85], [0.05, 1.28, 1.35], [0, 0.98, -1.8], 48, [0, 1.0, -1.8]), [P('dad', 0, (tl, t) => ({ expr: 'sad', gazeY: 0.9, arms: 'down', sit: true }), -1.8, 0.04)], { gone: 1, stool: [0, -1.8] }),
  // "something he'd dreamed about for years."  - hands on bars that aren't there
  S(58.42, 'gar', 'push', mv([-0.18, 1.22, 0.15], [0.06, 1.18, -0.2], [0.03, 1.05, -1.8], 45, [0, 1.1, -1.8]), [P('dad', 0, (tl, t) => ({ expr: t < 59.75 ? 'content' : 'sad', arms: t < 59.9 ? 'clap' : 'down', gaze: 0, gazeY: t < 59.75 ? 0 : 1, sit: true }), -1.8, (tl, t) => 0.04 + (t < 59.75 ? 0.006 * Math.sin(t * 24) : 0))], { gone: 1, stool: [0, -1.8] }),
  // ================= PAYOFF
  // "My dad might not want the motorcycle back."
  S(60.68, 'drv', 'pull', mv([-0.2, 1.36, 2.0], [0.0, 1.3, 1.65], [-0.05, 0.94, -2.0], 51, [0, 1.1, -2.0]), [P('kidJ', () => 0.6, { expr: 'grin', gaze: -1, arms: 'side', talk: false, bob: true }, -2.3), P('dad', () => -0.6, (tl, t) => ({ expr: 'full0', gaze: 1, arms: 'down' }), -2.3)], { bike: [-0.18, -1.7, -0.42], bow: 1, stars: [0.1, 0.9, -1.4, 60.9] }),
  S(61.76, 'drv', 'push', on(-0.4, -2.0, HA, 1.8, 1.4, 0.06, 36), [P('dad', -0.4, (tl, t) => ({ expr: 'content', gaze: 0.9 * Math.sin((t - 61.7) * 9) * (t < 62.5 ? 1 : 0) + (t < 62.5 ? 0 : 0.8), arms: t > 61.9 ? 'wave' : 'down' }), -2.0)]),
  // "He might simply want to see his child succeed"
  S(62.94, 'grad', 'pull', mv([-0.28, 1.4, 1.05], [0.06, 1.33, 0.6], [0, 1.16, -2.1], 47, [0, 1.1, -2.1]), [P('dadG', -0.36, (tl, t) => ({ expr: 'content', tears: t > 64.0, gaze: 1, arms: 'side', bob: true }), -2.1), P('kidG', 0.36, { expr: 'laugh', gaze: -1, arms: 'up', bob: true }, -2.12), ...cheer], { conf: 64.2 }),
  // "without carrying that financial burden."  - they push it away together
  S(64.7, 'hill', 'push', mv([-0.1, 1.4, 2.3], [-0.3, 1.32, 1.25], [0.0, 0.98, Z0], 51, [-0.2, 1.1, Z0], 0.006, [-0.42, 1.06, Z0]), [P('dad', (tl) => -0.86 + 0.2 * Math.min(tl, 0.85), (tl, t) => ({ expr: t < 65.5 ? 'squint' : 'content', gaze: 1, arms: t < 65.5 ? 'push' : 'side', walk: t < 65.5 }), -2.02), P('kid', (tl) => -0.3 + 0.2 * Math.min(tl, 0.85), (tl, t) => ({ expr: t < 65.5 ? 'squint' : 'laugh', gaze: t < 65.5 ? 1 : -0.6, arms: t < 65.5 ? 'push' : 'up', walk: t < 65.5 }), -1.98)], { rock: [(t) => 0.56 + 0.2 * Math.min(t - 64.7, 0.8) + 2.4 * Math.max(0, t - 65.5) ** 2, -1.95], cut: 1, stars: [-0.4, 1.3, -1.9, 65.7] }),
];
export const total = 4016 / 60;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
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
const heartTex = canvasTex(128, 128, (c) => { txt(c, '\u2665', 64, 70, 120, '#ff4a6a'); });
const hearts = Array.from({ length: 5 }, () => { const m = add(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshBasicMaterial({ map: heartTex, alphaTest: 0.4 }), 0, 0, 0, scene, false); m.visible = false; return m; });
const moth = new THREE.Group(); scene.add(moth); moth.visible = false; const wingM = new THREE.MeshBasicMaterial({ color: 0xd8c8a8, side: THREE.DoubleSide }), wings = [-1, 1].map((s) => { const g = new THREE.Group(); moth.add(g); const w = add(new THREE.CircleGeometry(0.045, 16), wingM, s * 0.04, 0.01, 0, g, false); w.scale.set(1, 0.75, 1); return g; }); add(new THREE.CapsuleGeometry(0.008, 0.045, 6, 8), mat(0x6a5a44, 0.8), 0, 0, 0, moth, false);
const sparks = Array.from({ length: 16 }, () => { const m = add(new THREE.BoxGeometry(0.03, 0.007, 0.007), glow(4, 2.2, 0.6), 0, 0, 0, scene, false); m.visible = false; return m; });
const bills = Array.from({ length: 6 }, () => { const m = add(new THREE.PlaneGeometry(0.2, 0.095), mat(0xffffff, 0.8, 0, { side: THREE.DoubleSide, map: canvasTex(256, 120, (c, w, h) => { c.fillStyle = '#8ac07a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3f7a45'; c.lineWidth = 9; c.strokeRect(9, 9, w - 18, h - 18); txt(c, '$', w / 2, h / 2 + 4, 80, '#2f6a38'); }) }), 0, 0, 0, scene, false); m.visible = false; return m; });
const ageT = ['20', '40', '61'].map((s) => { const m = sign(facG, 0.62, 0.3, 620, (c, w, h) => { rr(c, 6, 6, w - 12, h - 12, 60, '#ffc02e'); c.lineWidth = 16; c.strokeStyle = '#23262e'; c.stroke(); txt(c, 'AGE ' + s, w / 2, h / 2 + 6, 150, '#23262e'); }, 0, 1.76, -2.05); m.visible = false; return m; });
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  const night = s.mood === 'night', tl = t - s.t0;
  aptW.d.visible = !night; aptW.n.visible = night; homeW.d.visible = true; homeW.n.visible = false;
  gearG.forEach(([m, v]) => { m.rotation.z = t * v * 1.4; });
  paper.visible = !!s.paper; if (s.paper) { const o = s.paper(t); drawLetter(o); const q = s.pIn !== undefined ? 1 - easeOut(seg(t, s.pIn, s.pIn + 0.45)) : 0, h = s.stampAt ? spring(t, s.stampAt, 8, 10) : 0; paper.position.set(0.012 * Math.sin(t * 1.9), EZ.y - 0.35 * q + 0.008 * Math.sin(t * 2.3), EZ.z - 0.05 * h); paper.rotation.set(-0.05 - 0.05 * h, 0.05 * Math.sin(t * 1.4), 0.02 * Math.sin(t * 1.1) + 0.25 * q); }
  eraser.visible = !!s.erase && t < s.erase[1] + 0.35; if (eraser.visible) { const k = easeInOut(seg(t, ...s.erase)), o = easeOut(seg(t, s.erase[1], s.erase[1] + 0.35)); eraser.position.set(-0.32 + 0.66 * k + 0.35 * o, -0.02 + 0.055 * Math.sin(k * 26) - 0.5 * o, 0.085); }
  moni.visible = !!s.mon; if (s.mon) drawMon(...s.mon(t)); clockC.visible = !!s.years; if (s.years) drawYears(s.years(t));
  ageT.forEach((m, i) => { m.visible = !!s.ages && flip(t, 17.52, 0.52, 3) === i; if (m.visible) { const k = i ? backOut(seg(t, 17.52 + i * 0.52, 17.72 + i * 0.52)) : 1; m.scale.set(1, Math.max(0.02, k), 1); } });
  jar.visible = !!s.jar; coin.visible = false; if (s.jar) { const [x, y, z, a] = s.jar; jar.position.set(x, y, z); jar.rotation.y = 0.06 * Math.sin(t * 2); const q = t - a + 0.32; if (q > 0 && q < 0.34) { coin.visible = true; const u = q / 0.34; coin.position.set(x + 0.36 * (1 - u), y + 0.17 + 0.22 * (1 - u) + 0.3 * u * (1 - u), z + 0.06); coin.rotation.z = q * 9; } }
  // the bike
  const B = s.bike, gone0 = s.vanish !== undefined && t >= s.vanish; bike.visible = !!B && !(gone0 && t > s.vanish + 0.16);
  if (bike.visible) { const x = R(B[0], tl, t); bike.position.set(x, s.ride ? 0.005 * Math.abs(Math.sin(t * 19)) : 0, B[1]); bike.rotation.set(0, B[2], 0); bike.scale.setScalar(gone0 ? Math.max(0.01, 1 - easeOut(seg(t, s.vanish, s.vanish + 0.16))) : 1); legR.visible = !!s.ride; bow.visible = !!s.bow;
    BUILD.forEach((k, i) => { const g = BP[k]; if (!s.build) { g.visible = true; g.scale.setScalar(1); g.position.y = 0; return; } const a = s.build[0] + i * s.build[1], q = seg(t, a, a + 0.2); g.visible = i === 0 || q > 0; g.scale.setScalar(1); g.position.y = i === 0 ? 0 : 0.42 * (1 - easeOut(q)); });
    const roll = s.ride ? (s.ride === 1 ? 7 * t : x - 0.35) : 0; wheels.forEach(([w, r]) => { w.rotation.z = -roll / r; }); }
  scroll.forEach((g) => { const sp = g.userData.sp; g.position.x = -((7 * t) % sp); });
  gone.visible = s.gone !== undefined && t >= s.gone; stool.visible = seatL.visible = !!s.stool; if (s.stool) { stool.position.set(s.stool[0], 0, s.stool[1]); seatL.position.set(s.stool[0], 0, s.stool[1]); }
  saleS.visible = s.cashAt !== undefined; if (saleS.visible) saleS.position.set(-0.02, 1.62, -3.5);
  kidSgn.visible = !!s.kidS; if (s.kidS) { kidSgn.position.set(s.kidS[0], s.kidS[1] + 0.02 * Math.abs(Math.sin(t * 7)), s.kidS[2]); kidSgn.rotation.z = 0.05 * Math.sin(t * 7); }
  post.visible = !!s.post; if (s.post) { post.position.set(s.post[0], 0, s.post[1]); post.rotation.y = -0.1; post.scale.setScalar(0.78); }
  boulder.visible = !!s.rock; if (s.rock) { const x = s.rock[0](t), x0 = s.rock[0](s.t0); boulder.position.set(x, 0.55, s.rock[1]); boulder.rotation.set(0, 0, -(x - x0) / 0.56); }
  links.forEach((m, i) => { m.visible = !!s.rock && !s.cut; if (!m.visible) return; const u = (i + 0.5) / 9, q = Math.max(0, t - s.snap), sd = i < 5 ? -1 : 1; const x = lerp(-0.4, 0.06, u) + sd * q * (0.5 + 0.5 * hash(i)), y = 0.09 - 0.05 * Math.sin(Math.PI * u) + 0.03 + q * (2.2 + hash(i * 3)) - 5 * q * q; m.position.set(x, Math.max(0.03, y), -1.72); m.rotation.set(i % 2 ? 1.2 : 0.2, 0, q * (6 + i)); });
  // little actors
  moth.visible = !!s.moth && t > s.moth[3]; if (moth.visible) { const q = t - s.moth[3]; moth.position.set(s.moth[0] + 0.16 * Math.sin(q * 5) + 0.22 * q, s.moth[1] + 0.62 * easeOut(clamp(q / 0.9)) + 0.03 * Math.sin(q * 13), s.moth[2] + 0.12); wings.forEach((g, i) => { g.rotation.y = (i ? -1 : 1) * (0.2 + 1.0 * Math.abs(Math.sin(q * 30))); }); }
  sparks.forEach((m, i) => { m.visible = !!s.spark; if (!s.spark) return; const k = (t * 2.6 + hash(i)) % 1, a = 2.0 + 2.4 * hash(i * 3), v = 0.5 + 0.5 * hash(i * 7); m.position.set(s.spark[0] + Math.cos(a) * v * k, s.spark[1] + Math.sin(a) * v * k - 0.7 * k * k, s.spark[2] + 0.2 * k); m.rotation.z = a; m.scale.setScalar(Math.max(0.01, 1.3 * (1 - k))); });
  bills.forEach((m, i) => { const q = s.cashAt !== undefined ? t - s.cashAt - i * 0.07 : -1; m.visible = q > 0; if (q <= 0) return; const k = easeInOut(clamp(q / 0.5)); m.position.set(lerp(0.24, -0.22, k), 0.86 + 0.2 * Math.sin(Math.PI * k) + 0.012 * i, -1.78 + 0.004 * i); m.rotation.set(0.1, 0, 0.5 * Math.sin(k * 5 + i)); });
  hearts.forEach((m, i) => { const h = s.heart, q = h ? t - h[3] - i * 0.09 : -1; m.visible = q > 0 && q < 0.95; if (!m.visible) return; m.position.set(h[0] + 0.3 * (hash(i * 3) - 0.5) + 0.03 * Math.sin(q * 9 + i), h[1] - 0.2 + 0.75 * easeOut(clamp(q)), h[2] + 0.05); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.95)))); });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, t1 = st && s.stars2 && t >= s.stars2 ? s.stars2 : st?.[3], q = st ? t - t1 - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.vanish !== undefined) { const q = t - s.vanish; if (q > 0 && q < 0.6) { const k = easeOut(q / 0.6), a = i / 12 * 6.283; m.visible = true; m.position.set(Math.cos(a) * (0.35 + 0.5 * k), 0.5 + Math.sin(a) * (0.2 + 0.25 * k), -1.35); m.scale.setScalar(0.9 + 0.9 * k); m.material.opacity = 0.85 * (1 - k); } }
    if (s.ride === 0.4) { const k = (t * 1.8 + i / 12) % 1, x = R(B[0], tl, t); m.visible = true; m.position.set(x - 0.9 - 0.5 * k, 0.16 + 0.3 * k, -2.3); m.scale.setScalar(0.25 + 0.7 * k); m.material.opacity = 0.4 * (1 - k); } });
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
const KEYWORDS = new Set(['mistake', 'letter', '$68,000', 'paid', 'called', 'company', 'confirmed', 'family', 'every', 'single', 'dad', 'supportive', 'never', 'money', '61', 'factory', 'life', 'hard', 'get', 'crying', 'really', 'loans', 'nothing', 'worry', 'future', 'weeks', 'discovered', 'actually', 'secretly', 'harley-davidson', 'motorcycle', 'any', 'years', 'born', 'retirement', 'himself', 'decades', 'sold', 'erase', 'debt', 'biggest', 'dream', 'gone', 'better', 'guilty', 'free', 'given', 'dreamed', 'not', 'back', 'child', 'succeed', 'without', 'burden']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'$,-]/g, '').replace(/,$/, ''); w.hi = w[3] === 'b' || (!hit && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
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

