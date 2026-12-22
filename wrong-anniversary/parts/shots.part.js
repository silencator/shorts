// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95, HS = 1.08, ZS = -2.2;      // head height and line for people standing / sitting at table 7
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const T = (id, x, ps) => [id, x, ZS, ps, -0.1];         // seated at the table
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const popIn = (t, a, step) => { const k = ((t - a) % step) / 0.2; return t < a ? 1 : 0.86 + 0.14 * backOut(clamp(k)); };
const YR = [28.12, 0.44];      // the anniversaries flip every 0.44 s
const diners = [P('g1', -1.95, { expr: 'laugh', gaze: 1, arms: 'glass', prop: 'wine', bob: true }, -2.55, -0.1), P('g2', 1.95, { expr: 'grin', gaze: -1, arms: 'eat', prop: 'fork' }, -2.55, -0.1)];
const cook = P('chef', 2.55, { expr: 'grin', gaze: -1, arms: 'mug', prop: 'spatula' }, -3.3);
const tbl = (a, b, look, fov = 44, lookB) => ({ ...mv(a, b, look, fov, [0, 1.05, ZS], 0.006, lookB), two: true });

const SHOTS = [
  // ================= HOOK
  // "A husband accidentally spent"
  S(0.0, 'rest', null, tbl([-0.2, 1.3, 0.6], [0.05, 1.22, 0.2], [0, 1.16, ZS]), [T('hub', -0.4, (tl, t) => ({ expr: 'grin', gaze: 1, arms: 'cheersR', bob: true })), T('friend', 0.4, { expr: 'laugh', gaze: -1, arms: 'cheersL', bob: true }), ...diners], { stars: [0, 1.14, ZS + 0.05, 0.25] }),
  // "his wedding anniversary"  - the wall calendar at home
  S(1.42, 'home', 'push', mv([0.6, 1.62, -1.72], [0.74, 1.58, -2.0], [0.72, 1.53, WC.z], 45, [WC.x, WC.y, WC.z], 0.003), [], { ring: [1.6, 2.05] }),
  // "with another woman,"
  S(2.24, 'rest', 'pull', on(0.4, ZS, HS + 0.17, 2.0, 1.7, 0.1, 40), [T('friend', 0.4, (tl, t) => ({ expr: 'laugh', gaze: -0.5, arms: 'wave' })), T('hub', -0.4, { expr: 'grin', gaze: 1, arms: 'hold' })], { tag: ['notwife', 0.4, 1.6, ZS + 0.08, 2.5] }),
  // "and he didn't even realize it"
  S(3.38, 'rest', 'whip -1', on(-0.4, ZS, HS + 0.02, 1.75, 1.35, 0.1, 38), [T('hub', -0.4, { expr: 'chew', gaze: 0, arms: 'eat', prop: 'fork', bob: true }), T('friend', 0.4, { expr: 'laugh', gaze: -1, arms: 'cover' })], { steam: [-0.42, 0.72, -1.6] }),
  // "until afterward."
  S(4.6, 'home', 'zoom', on(0.0, Z0, HA, 1.75, 1.3, 0.04, 36), [P('hub', 0.0, (tl, t) => ({ expr: 'shock', gaze: 0, arms: 'cheeks', sweat: true }))], { mood: 'night', hour: 12.6 }),
  // "Here's how it happened."  - down from the neon to the street
  S(5.5, 'street', 'pull', mv([0.1, 1.9, 0.5], [-0.06, 1.7, 0.95], [0, 2.75, -3.2], 50, [0, 2.4, -3.2], 0.004, [0, 1.75, -3.0]), []),
  // ================= BUILD
  // "He had recently met up with"
  S(6.38, 'street', 'push', mv([-0.25, 1.36, 1.75], [0.0, 1.28, 1.3], [0, 1.26, Z0], 47, [0, 1.1, Z0]), [P('hub', (tl) => -1.2 + 0.78 * smooth(clamp(tl / 0.85)), (tl) => ({ expr: 'grin', gaze: 1, arms: 'wave', walk: tl < 0.85 })), P('friend', (tl) => 1.2 - 0.78 * smooth(clamp(tl / 0.85)), (tl) => ({ expr: 'laugh', gaze: -1, arms: 'waveL', walk: tl < 0.85, bob: true }))]),
  // "an old female friend"
  S(7.44, 'street', 'push', on(0.42, Z0, HA, 1.95, 1.5, 0.1, 37), [P('friend', 0.42, { expr: 'laugh', gaze: -0.7, arms: 'up', bob: true }), P('hub', -0.42, { expr: 'grin', gaze: 1, arms: 'shrug' })], { stars: [0.42, 1.2, -1.9, 7.55] }),
  // "he hadn't seen in years."
  S(8.44, 'street', 'pull', mv([0.2, 1.34, 0.9], [-0.05, 1.24, 0.45], [0, 1.16, Z0], 44, [0, 1.1, Z0]), [P('hub', -0.27, { expr: 'laugh', gaze: 1, arms: 'hug', bob: true }), P('friend', 0.27, { expr: 'laugh', gaze: -1, arms: 'hugL', bob: true }, Z0 - 0.04)]),
  // "They were both hungry,"
  S(9.82, 'street', 'push', mv([-0.14, 1.34, 0.6], [0.06, 1.3, 0.3], [0, 1.3, Z0], 46, [0, 1.1, Z0]), [P('hub', -0.4, { expr: 'sad', gaze: 1, gazeY: -0.8, arms: 'belly', bob: true }), P('friend', 0.4, { expr: 'sad', gaze: -1, gazeY: -0.8, arms: 'belly', bob: true })], { tag: ['steakQ', 0, 1.8, Z0 + 0.05, 10.12], shakeS: 0.25 }),
  // "so he suggested a steakhouse"
  S(10.72, 'street', 'pull', mv([-0.5, 1.2, 1.4], [-0.12, 1.1, 1.9], [-0.2, 1.22, Z0], 48, [-0.2, 1.2, Z0], 0.005, [0, 1.5, -2.6]), [P('hub', -0.42, { expr: 'grin', gaze: 0.6, talk: true, arms: 'pointUp' }), P('friend', 0.4, (tl, t) => ({ expr: t > 11.6 ? 'laugh' : 'neutral', gaze: -0.4, gazeY: -1, arms: t > 11.6 ? 'clap' : 'down' }))]),
  // "he knew nearby."
  S(12.08, 'street', 'push', mv([0.16, 1.72, 0.3], [-0.04, 2.0, -0.35], [0, 2.66, -3.2], 48, [0, 2.9, -3.2], 0.004), []),
  // "They ordered food,"  - two steaks land
  S(12.92, 'rest', 'push', tbl([0.18, 1.62, 0.35], [-0.04, 1.5, 0.1], [0, 0.98, -1.9], 47), [T('hub', -0.4, (tl, t) => ({ expr: t > 13.15 ? 'shock' : 'grin', gaze: 0.3, gazeY: 1, arms: 'up' })), T('friend', 0.4, (tl, t) => ({ expr: t > 13.3 ? 'love' : 'grin', gaze: -0.3, gazeY: 1, arms: 'cheeks' })), ...diners], { drop: [13.0, 13.2], steam: [0, 0.78, -1.5] }),
  // "talked for hours,"  - the clock races
  S(13.8, 'rest', 'pull', tbl([-0.2, 1.42, 0.95], [0.1, 1.36, 0.65], [0.02, 1.3, ZS], 46), [T('hub', -0.4, { expr: 'grin', gaze: 1, talk: true, arms: 'give' }), T('friend', 0.4, { expr: 'grin', gaze: -1, talk: true, arms: 'shrug' }), ...diners], { hour: (t) => 19.2 + 3.4 * easeInOut(seg(t, 13.85, 14.75)) }),
  // "and had such a great time"
  S(14.82, 'rest', 'push', tbl([0.16, 1.26, 0.5], [-0.05, 1.2, 0.1], [0, 1.1, ZS], 41), [T('hub', -0.4, { expr: 'lol', gaze: 1, arms: 'belly', bob: true }), T('friend', 0.4, { expr: 'lol', gaze: -1, arms: 'cover', bob: true }), ...diners], { hour: 22.6 }),
  // "that they didn't get home"
  S(15.98, 'street', 'pull', mv([0.24, 1.4, 1.2], [0.06, 1.34, 1.75], [0.05, 1.28, Z0], 48, [0, 1.1, Z0]), [P('hub', (tl) => -0.42 - 0.16 * tl, (tl) => ({ expr: 'grin', gaze: 1, arms: 'wave' })), P('friend', (tl) => 0.42 + 0.3 * tl, (tl) => ({ expr: 'laugh', gaze: -1, arms: 'waveL', walk: true }))]),
  // "until after midnight."  - tiptoe
  S(16.9, 'home', 'push', mv([0.35, 1.5, 1.05], [0.0, 1.46, 0.6], [-0.1, 1.38, -2.4], 47, [0, 1.2, Z0]), [P('hub', (tl) => 0.5 - 0.42 * tl, (tl) => ({ expr: 'awkward', gaze: -1, arms: 'zip', walk: true }))], { mood: 'night', hour: 12.42 }),
  // "Nothing unusual, right?"
  S(17.96, 'home', 'push', on(0.1, Z0, HA + 0.02, 1.85, 1.3, 0.06, 37), [P('hub', 0.1, (tl, t) => ({ expr: t < 18.66 ? 'smug' : 'awkward', gaze: 0, arms: 'shrug', sweat: t > 18.8 }))], { mood: 'night', hour: 12.45 }),
  // "Except, this restaurant had"  - past them, to the photo on the wall
  S(19.24, 'rest', 'pull', mv([0.12, 1.32, 0.75], [-0.22, 1.72, -1.45], [0, 1.2, ZS], 45, [PH.x, PH.y, PH.z], 0.004, [PH.x, PH.y - 0.06, PH.z]), [T('hub', -0.42, (tl) => ({ expr: 'grin', gaze: 1, arms: 'hold' })), T('friend', 0.42, { expr: 'laugh', gaze: -1, arms: 'hold' })], { hour: 20.4 }),
  // "a special meaning."
  S(20.66, 'rest', 'push', mv([-0.22, 1.82, -1.62], [-0.32, 1.8, -1.86], [PH.x, PH.y - 0.11, PH.z], 45, [PH.x, PH.y, PH.z], 0.003), [], { hour: 20.4 }),
  // "A few years earlier,"  - out of the photo, into the same table
  S(21.54, 'rest', 'pull', tbl([-0.02, 1.26, 0.0], [0.08, 1.3, 0.45], [0, 1.18, ZS]), [T('hub1', -0.4, { expr: 'grin', gaze: 1, arms: 'hold' }), T('wife1', 0.4, { expr: 'laugh', gaze: -1, arms: 'hold', bob: true }), ...diners], { then: 1 }),
  // "he and his wife had accidentally"  - caught in the rain
  S(22.6, 'street', 'pull', mv([-0.75, 1.4, 1.2], [-0.05, 1.32, 1.05], [-0.7, 1.24, Z0], 47, [-0.4, 1.1, Z0], 0.005, [0.0, 1.24, Z0]), [P('hub1', (tl) => -1.05 + 0.78 * smooth(clamp(tl / 1.2)), { expr: 'scream', gaze: 1, arms: 'mug', walk: true, bob: true }), P('wife1', (tl) => -0.5 + 0.78 * smooth(clamp(tl / 1.2)), { expr: 'laugh', gaze: 1, arms: 'cover', walk: true, bob: true }, Z0 - 0.03)], { rain: true, brolly: (tl) => [-0.77 + 0.78 * smooth(clamp(tl / 1.2)), 1.62, Z0 - 0.12] }),
  // "discovered the same steakhouse"  - they look up
  S(23.84, 'street', 'push', mv([0.3, 1.1, 1.0], [0.06, 1.0, 1.7], [0, 1.2, Z0], 49, [0, 1.3, -2.2], 0.005, [0, 1.55, -2.9]), [P('hub1', -0.32, (tl) => ({ expr: 'shock', gaze: 0.4, gazeY: -1.4, arms: 'down' })), P('wife1', 0.32, (tl, t) => ({ expr: t > 24.5 ? 'love' : 'shock', gaze: -0.4, gazeY: -1.4, arms: 'cheeks' }))], { rain: true }),
  // "on their first wedding anniversary."
  S(25.34, 'rest', 'push', tbl([-0.2, 1.42, 0.65], [0.04, 1.32, 0.2], [0, 1.2, ZS], 45), [T('hub1', -0.4, (tl, t) => ({ expr: 'laugh', gaze: 0.6, arms: 'clap', bob: true })), T('wife1', 0.4, { expr: 'love', gaze: -0.6, arms: 'clap', bob: true }), ...diners], { then: 1, cake: true, conf: 25.5 }),
  // "They loved it so much"
  S(26.68, 'rest', 'push', on(0.4, ZS, HS + 0.04, 1.8, 1.4, 0.1, 38), [T('wife1', 0.4, { expr: 'chew', gaze: 0, arms: 'eat', prop: 'fork', bob: true }), T('hub1', -0.4, { expr: 'love', gaze: 1, arms: 'heart' })], { then: 1, hearts: [0.4, 1.3, ZS + 0.05, 26.7], steam: [0.42, 0.75, -1.5] }),
  // "that they'd returned every year to celebrate."  - four anniversaries, one table
  S(28.04, 'rest', 'pull', tbl([0.2, 1.36, 0.75], [-0.05, 1.28, 0.3], [0, 1.22, ZS], 45), [1, 2, 3, 4].flatMap((n) => { const st = (t, o) => ({ hide: flip(t, YR[0], YR[1], 4) !== n - 1, pop: popIn(t, YR[0], YR[1]), ...o }); return [
      T('hub' + n, -0.4, (tl, t) => st(t, { expr: ['grin', 'laugh', 'grin', 'laugh'][n - 1], gaze: 1, arms: ['up', 'cheersR', 'heart', 'cheersR'][n - 1], prop: null })),
      T('wife' + n, 0.4, (tl, t) => st(t, { expr: ['laugh', 'laugh', 'love', 'laugh'][n - 1], gaze: -1, arms: ['up', 'cheersL', 'cheeks', 'cheersL'][n - 1], prop: null }))]; }), { then: (t) => 1 + flip(t, YR[0], YR[1], 4), conf: 28.15 }),
  // ================= EXPLANATION: the two months
  // "But this husband had one"
  S(29.92, 'rest', 'push', on(-0.4, ZS, HS + 0.02, 1.9, 1.42, 0.08, 38), [T('hub4', -0.4, { expr: 'smug', gaze: 0, arms: 'hips' }), T('wife4', 0.4, { expr: 'laugh', gaze: -1, arms: 'hold' })], { then: 4 }),
  // "serious problem."  - into his head
  S(31.06, 'brain', 'zoom', mv([-0.95, 1.42, 1.0], [-1.22, 1.36, 0.6], [-1.25, 1.2, -2.3], 47, [-1.2, 1.1, -2.2]), [P('hub', -0.86, { expr: 'confused', gaze: -1, arms: 'shrug' }, -2.0)], {}),
  // "He was terrible at"  - the drawer called DATES
  S(32.18, 'brain', 'push', mv([-1.55, 1.3, -0.5], [-1.72, 1.05, -0.75], [-1.75, 1.05, -2.6], 46, [CAB.x, 0.9, -2.5], 0.004, [-1.75, 0.38, -2.6]), [], { drawer: 32.75 }),
  // "remembering dates."
  S(33.12, 'brain', 'push', mv([-1.6, 1.72, -1.3], [-1.76, 1.66, -1.42], [-1.72, 0.16, -2.32], 48, [CAB.x, 0.4, -2.3], 0.004, [-1.7, 0.2, -2.35]), [], { drawer: 32.75, moth: 33.3 }),
  // "His first date and wedding had happened"
  S(34.2, 'brain', 'whip 1', mv([-0.16, 1.7, 0.45], [0.06, 1.66, 0.2], [0, 1.6, -2.5], 47, [0, 1.7, -2.5], 0.004), [], { cal: { m: 34.98, f: 34.36 } }),
  // "on the same day of the month,"  - along both 14s
  S(35.96, 'brain', 'push', mv([-0.33, 1.7, -0.78], [0.33, 1.68, -0.78], [-0.33, 1.6, -2.5], 47, [0, 1.72, -2.5], 0.003, [0.33, 1.6, -2.5]), [], { cal: { m: 0, f: 0, ring: [36.0, 36.46] } }),
  // "just two months apart,"
  S(37.1, 'brain', 'pull', mv([0.14, 1.64, 0.1], [-0.05, 1.62, 0.5], [0, 1.55, -2.5], 47, [0, 1.6, -2.5], 0.004), [], { cal: { m: 0, f: 0, ring: [0, 0], span: 37.16 } }),
  // "and somehow, he'd"
  S(38.1, 'brain', 'pull', mv([-0.2, 1.5, 1.15], [0.0, 1.46, 0.95], [0, 1.27, Z0], 47, [0, 1.25, Z0]), [P('hub', 0, (tl, t) => ({ expr: 'confused', gaze: Math.sin(t * 6), gazeY: -1, arms: 'eat' }), -1.85)], { cal: { m: 0, f: 0, ring: [0, 0] } }),
  // "confused the months."  - the labels trade places
  S(39.08, 'brain', 'pull', mv([0.12, 1.62, 0.6], [-0.03, 1.6, 0.35], [0, 1.58, -2.4], 47, [0, 1.6, -2.4]), [P('hub', 0, (tl, t) => ({ expr: t > 39.7 ? 'grin' : 'confused', gaze: 0, gazeY: -1, arms: t > 39.7 ? 'guns' : 'eat' }), -1.95, -0.3)], { cal: { m: 0, f: 0, ring: [0, 0], swap: 39.16 } }),
  // "So, while he thought his anniversary"
  S(40.24, 'home', 'push', mv([-0.26, 1.5, 0.75], [0.02, 1.46, 0.45], [0.0, 1.42, Z0], 46, [-0.08, 1.2, Z0]), [P('hubH', -0.16, { expr: 'smug', gaze: 0.4, gazeY: -0.6, arms: 'mug', prop: 'mug' })], { tag: ['nextmonth', -0.04, 1.86, Z0 + 0.05, 40.85], hour: 10.2 }),
  // "was still a month away,"  - the calendar behind him disagrees
  S(41.72, 'home', 'whip 1', mv([0.84, 1.6, -1.72], [0.75, 1.58, -1.95], [0.72, 1.53, WC.z], 45, [WC.x, WC.y, WC.z], 0.003), [], { tag: ['today', 0.856, 1.81, WC.z + 0.05, 42.05], hour: 10.2, today: true }),
  // "he had actually taken another woman"
  S(42.92, 'rest', 'pull', tbl([-0.16, 1.28, 0.3], [0.06, 1.32, 0.75], [0, 1.18, ZS]), [T('hub', -0.4, { expr: 'grin', gaze: 1, arms: 'cheersR', bob: true }), T('friend', 0.4, { expr: 'laugh', gaze: -1, arms: 'cheersL', bob: true }), ...diners], { hour: 20.4 }),
  // "to the exact restaurant"  - the waiter remembers
  S(44.54, 'rest', 'whip 1', on(1.66, -2.12, HA, 1.95, 1.5, 0.08, 39), [P('waiter', 1.66, (tl, t) => ({ expr: 'shock', gaze: -1.6, arms: 'tray', prop: 'tray' }), -2.12), cook], { shakeS: 0.2 }),
  // "where he and his wife"
  S(45.7, 'rest', 'whip -1', tbl([-0.1, 1.28, 0.5], [0.05, 1.24, 0.2], [0, 1.18, ZS]), [T('hub4', -0.4, { expr: 'grin', gaze: 1, arms: 'cheersR', bob: true }), T('wife4', 0.4, { expr: 'laugh', gaze: -1, arms: 'cheersL', bob: true }), ...diners], { then: 4 }),
  // "celebrated their marriage."
  S(46.6, 'rest', 'push', tbl([0.12, 1.22, 0.2], [-0.03, 1.18, -0.1], [0, 1.12, ZS], 40), [T('hub4', -0.34, { expr: 'love', gaze: 1, arms: 'hug' }), T('wife4', 0.34, { expr: 'love', gaze: -1, arms: 'heart', bob: true })], { then: 4, hearts: [0, 1.35, ZS + 0.05, 46.6] }),
  // "And to make things even more awkward,"
  S(47.84, 'rest', 'pull', tbl([0.2, 1.34, 0.5], [-0.1, 1.24, 0.1], [0, 1.16, ZS], 43), [T('hub', -0.4, (tl, t) => ({ expr: t > 48.6 ? 'awkward' : 'neutral', gaze: t > 48.6 ? 0 : 1, arms: 'belly', sweat: t > 48.7 })), T('friend', 0.4, (tl, t) => ({ expr: 'grin', gaze: -1, arms: 'cheeks' })), ...diners], { hour: 21.5 }),
  // "this friend was someone he'd once"
  S(49.42, 'camp', 'pull', on(0.42, Z0, HA + 0.12, 1.9, 2.15, 0.1, 40), [P('friendY', 0.42, { expr: 'laugh', gaze: 0.4, arms: 'waveL', bob: true })], { tag: ['crush', 0.42, 1.62, Z0 + 0.06, 49.55] }),
  // "had romantic feelings for."
  S(50.7, 'camp', 'whip -1', on(-0.5, Z0, HA + 0.02, 1.95, 1.4, 0.1, 37), [P('hubY', -0.5, (tl, t) => ({ expr: 'love', gaze: 1, arms: 'mug', prop: 'bouquet', bob: true }))], { hearts: [-0.5, 1.4, Z0 + 0.05, 50.75] }),
  // "When his wife eventually mentioned"
  S(52.2, 'home', 'pull', mv([-0.2, 1.5, 0.55], [0.12, 1.42, 0.2], [0, 1.32, Z0], 46, [0, 1.1, Z0]), [P('hubH', -0.36, (tl, t) => ({ expr: t > 53.3 ? 'full0' : 'neutral', gaze: 1, arms: 'mug', prop: 'mug' })), P('wifeH', 0.36, { expr: 'neutral', gaze: -1, talk: true, arms: 'pointUp' })], { hour: 9.1, ring: [0, 0] }),
  // "that they'd missed their anniversary,"
  S(53.74, 'home', 'push', mv([0.56, 1.62, -1.7], [0.74, 1.58, -2.0], [0.72, 1.53, WC.z], 45, [WC.x, WC.y, WC.z], 0.003), [], { ring: [0, 0], cross: 54.04, hour: 9.1 }),
  // "he realized what he'd done."
  S(54.98, 'home', 'zoom', on(-0.1, Z0, HA + 0.02, 1.7, 1.05, 0.02, 37), [P('hubH', -0.1, (tl, t) => ({ expr: 'shock', gaze: 0, arms: t > 55.95 ? 'cheeks' : 'down', sweat: true }))], { hour: 9.1 }),
  // "He panicked"
  S(56.54, 'home', 'pull', on(-0.1, Z0, HA + 0.06, 1.7, 2.05, 0.06, 39), [P('hubH', -0.1, { expr: 'scream', gaze: 0, arms: 'up', sweat: true })], { shakeS: 1.1, steam: [-0.1, 1.42, Z0 - 0.02], hour: 9.1 }),
  // "and asked Reddit what he should do,"
  S(57.3, 'home', 'push', mv([0.04, 1.23, -0.03], [0.09, 1.2, -0.17], [0.1, 1.13, -0.8], 41, [0.1, 1.2, -0.8], 0.005), [], { mood: 'night', phone: [0.1, 1.2, -0.8, 57.2, 57.85], hour: 12.8 }),
  // "but the best part came"
  S(58.56, 'home', 'pull', mv([-0.12, 1.4, 1.5], [0.04, 1.32, 1.15], [0.05, 1.18, Z0], 46, [0, 1.1, Z0]), [P('hubH', -0.42, { expr: 'awkward', gaze: 1, arms: 'belly', prop: 'pillow', sweat: true }), P('wifeH', (tl) => 1.15 - 0.7 * smooth(clamp(tl / 0.85)), (tl) => ({ expr: 'neutral', gaze: -0.4, gazeY: 1, arms: 'read', prop: 'phone', walk: tl < 0.85 }))], { hour: 18.3 }),
  // "when his wife found out."
  S(59.64, 'home', 'push', on(0.42, Z0, HA + 0.02, 1.8, 1.2, 0.06, 36), [P('wifeH', 0.42, (tl, t) => ({ expr: t > 60.35 ? 'angry' : 'full0', gaze: 0, gazeY: t > 60.4 ? 0 : 1, arms: 'read', prop: 'phone' }))], { hour: 18.3 }),
  // "She wasn't"  - he braces
  S(60.8, 'home', 'whip -1', on(-0.42, Z0, HA, 1.75, 1.5, 0.05, 37), [P('hubH', -0.42, (tl) => ({ expr: 'scream', gaze: 1, arms: 'shield', prop: 'pillow', sweat: true }))], { shakeS: 0.5, hour: 18.3 }),
  // "angry at all."
  S(61.36, 'home', 'whip 1', on(0.42, Z0, HA + 0.02, 1.8, 1.4, 0.06, 37), [P('wifeH', 0.42, { expr: 'lol', gaze: 0, arms: 'belly', bob: true })], { hour: 18.3 }),
  // "She thought the whole situation"
  S(62.2, 'home', 'pull', mv([0.2, 1.36, 0.5], [0.0, 1.28, 0.25], [0, 1.18, Z0], 44, [0, 1.1, Z0]), [P('hubH', -0.38, (tl, t) => ({ expr: t < 62.9 ? 'full0' : 'awkward', gaze: 1, arms: t < 62.9 ? 'down' : 'shrug' })), P('wifeH', 0.38, { expr: 'lol', gaze: -1, arms: 'pointL', bob: true })], { hour: 18.3 }),
  // "was funny"
  S(63.14, 'home', 'push', on(0.38, Z0, HA + 0.03, 1.55, 1.25, 0.05, 36), [P('wifeH', 0.38, { expr: 'lol', gaze: 0, arms: 'cheeks', bob: true })], { hour: 18.3 }),
  // "and said she trusted him"
  S(63.8, 'home', 'pull', mv([-0.14, 1.32, 0.35], [0.05, 1.26, 0.1], [0, 1.2, Z0], 42, [0, 1.1, Z0]), [P('hubH', -0.27, { expr: 'laugh', gaze: 1, arms: 'hug' }), P('wifeH', 0.27, { expr: 'laugh', gaze: -1, arms: 'hugL', bob: true }, Z0 - 0.03)], { hearts: [0, 1.42, Z0 + 0.05, 63.85], hour: 18.3 }),
  // "completely."  - table 7, the right woman, and round again
  S(64.92, 'rest', 'pull', tbl([0.12, 1.26, 0.2], [-0.12, 1.32, 0.62], [0, 1.18, ZS]), [T('hub2', -0.4, { expr: 'laugh', gaze: 1, arms: 'cheersR', bob: true }), T('wife3', 0.4, { expr: 'laugh', gaze: -1, arms: 'cheersL', bob: true }), ...diners], { then: 5, conf: 65.0, stars: [0, 1.14, ZS + 0.05, 65.2] }),
];
export const total = 66.4;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number' && !diners.includes(c)); if (s.cam.on || s.cam.lookB || front.length < 2 || s.cast.filter((c) => !diners.includes(c)).length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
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
const hot = { steaks: steaks.map((m) => m.position.y) };
function dress(s, t) {
  const tl = t - s.t0, night = s.mood === 'night'; for (const k in SETS) SETS[k].g.visible = k === s.set;
  const show = (m, x, y, z, k) => { m.visible = k > 0.001; if (m.visible) { m.position.set(x, y, z); m.scale.setScalar(Math.max(0.001, k)); } };
  if (s.set === 'rest') {
    const n = R(s.then, t, t) ?? 0; photo.visible = clkR.o.visible = !n; thenG.visible = n > 0; bunting.forEach((m, i) => { m.visible = n === i + 1; if (m.visible) { const q = s.at === 28.04 ? popIn(t, YR[0], YR[1]) : 1; m.scale.setScalar(q); m.rotation.z = 0.012 * Math.sin(t * 3); } });
    clkR.set(R(s.hour, t, t) ?? 20.4); cake.visible = !!s.cake; steaks.forEach((m, i) => { m.visible = !s.cake; const a = s.drop && s.drop[i], q = a ? seg(t, a, a + 0.16) : 1; m.position.y = hot.steaks[i] + (a ? 0.7 * (1 - q * q) + 0.05 * Math.abs(Math.sin(Math.max(0, t - a - 0.16) * 18)) * Math.exp(-Math.max(0, t - a - 0.16) * 9) : 0); });
    const held = s.cast.some((c) => { const p = R(c[3], tl, t); return p && !p.hide && p.arms === 'cheersR'; }), ck = held ? 0.045 * Math.exp(-((tl - 0.3) ** 2) * 60) + 0.012 * Math.sin(t * 5) : 0; wines.forEach((m, i) => { const sd = i ? 1 : -1; if (held) { m.position.set(sd * (0.085 - ck), TB.y + 0.1 + 0.02 * Math.sin(t * 6) * 0.4, ZS + 0.06); m.rotation.z = sd * (0.12 + ck * 2); } else { m.position.set(sd * 0.165, TB.y, -1.73); m.rotation.z = 0; } });
    flames.forEach((m, i) => { m.scale.set(1, 0.8 + 0.35 * Math.sin(t * 11 + i * 2.1) + 0.2 * Math.sin(t * 17 + i), 1); m.position.y = 1.0 + 0.13 * m.scale.y; });
  }
  if (s.set === 'street') { rain.visible = !!s.rain; if (s.rain) { for (let i = 0; i < RAIN; i++) { const y = 3.6 - ((t * (5.5 + 1.5 * hash(i * 5)) + hash(i) * 3.8) % 3.8); rM.makeRotationZ(0.1); rM.setPosition(-2.4 + 4.8 * hash(i * 3) - y * 0.1, y, -3.0 + 3.0 * hash(i * 7)); rain.setMatrixAt(i, rM); } rain.instanceMatrix.needsUpdate = true; }
    brolly.visible = !!s.brolly; if (s.brolly) { const [x, y, z] = s.brolly(tl); brolly.position.set(x, y + 0.02 * Math.sin(t * 11), z); brolly.rotation.set(0.12, t * 0.3, -0.1 + 0.04 * Math.sin(t * 9)); } }
  if (s.set === 'home') { winM.material.map = night ? winNight : winDay; clkH.set(s.hour ?? 10); const r = s.ring; drawWcal(r ? (r[1] ? easeInOut(seg(t, r[0], r[1])) : 1) : 0, s.cross ? seg(t, s.cross, s.cross + 0.22) : 0); }
  if (s.set === 'brain') {
    const k = s.drawer ? easeOut(seg(t, s.drawer, s.drawer + 0.4)) : 0; drawers.forEach((d, i) => { d.position.z = CAB.z + 0.3 + (i === 3 ? 0.42 * k : 0); }); web.visible = k > 0.3; web.position.set(CAB.x, 0.42, CAB.z + 0.36 + 0.2 * k); web.rotation.x = -1.1;
    moth.visible = !!s.moth && t > s.moth; if (moth.visible) { const q = t - s.moth; moth.position.set(CAB.x + 0.26 * Math.sin(q * 5.2) * Math.min(1, q * 2), 0.4 + 0.42 * easeOut(clamp(q / 1.1)), CAB.z + 0.6 + 0.1 * q); moth.rotation.set(-0.5, 0, 0.5 * Math.sin(q * 7)); wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * 1.1 * Math.sin(t * 38); }); }
    const c = s.cal; CALS.forEach(({ g, draw }, i) => { g.visible = !!c || s.at === 31.06; if (!g.visible) return; const a = c ? [c.m, c.f][i] : 0, q = a ? pop(t, a, 0.26) : 1; g.scale.setScalar(Math.max(0.001, q)); g.rotation.z = 0.02 * Math.sin(t * 2 + i * 2) + (a ? 0.5 * (1 - clamp(q)) : 0); draw(c && c.ring ? (c.ring[i] ? easeInOut(seg(t, c.ring[i], c.ring[i] + 0.42)) : 1) : 0); });
    tags.forEach((m, i) => { const a = c ? [c.m, c.f][i] : -1; if (!c) { m.visible = false; return; } const w = c.swap ? easeInOut(seg(t, c.swap, c.swap + 0.5)) : 0, x0 = i ? 0.33 : -0.33, up = Math.sin(Math.PI * w); show(m, lerp(x0, -x0, w), 2.2 + (i ? 0.2 : -0.24) * up, -2.42 + (i ? 0.02 : 0.1) * up, a ? pop(t, a + 0.12, 0.24) : 1); m.rotation.z = (i ? 1 : -1) * 0.35 * up; });
    const q = c && c.span ? pop(t, c.span, 0.26) : 0; show(arrow2, 0, 1.27, -2.4, q); arrow2.scale.set(Math.max(0.001, q * 1.25), Math.max(0.001, q), 1); show(span2, 0, 1.27, -2.36, c && c.span ? pop(t, c.span + 0.14, 0.26) : 0);
  }
  if (s.set === 'camp') petals.forEach((m, i) => { const y = 2.7 - ((t * (0.45 + 0.3 * hash(i)) + 2.7 * hash(i * 3)) % 2.7); m.position.set(-1.7 + 3.4 * hash(i * 5) + 0.18 * Math.sin(t * 1.5 + i), y, -3.0 + 2.2 * hash(i * 7)); m.rotation.set(t * 2 + i, t * 1.6 + i * 2, 0); });
  for (const k in LAB) LAB[k].visible = false; if (s.tag) { const [k, x, y, z, a] = s.tag, m = LAB[k]; show(m, x, y + 0.012 * Math.sin(t * 3.4), z, pop(t, a, 0.26)); m.rotation.z = 0.03 * Math.sin(t * 2.6) ; }
  phone.visible = !!s.phone; if (s.phone) { const [x, y, z, a, b] = s.phone; phone.position.set(x, y + 0.003 * Math.sin(t * 2.1), z); phone.rotation.set(-0.05, 0.05 * Math.sin(t * 1.4), -0.02); drawPhone(Math.round(Q.length * seg(t, a, b)), Math.round(12400 * easeOut(seg(t, b, b + 0.7))), [0.02, 0.18, 0.34].map((d) => seg(t, b + d, b + d + 0.2))); }
  hearts.forEach((m, i) => { const h = s.hearts, a = h ? h[3] + i * 0.13 : 0, q = h ? (t - a) / 1.15 : -1; m.visible = q > 0 && q < 1; if (!m.visible) return; const sd = i % 2 ? 1 : -1; m.position.set(h[0] + sd * (0.2 + 0.26 * hash(i * 3)) + 0.05 * Math.sin(t * 4 + i), h[1] - 0.12 + 0.55 * q, h[2] + 0.02 * i * 0.2); m.scale.setScalar(Math.max(0.01, (0.6 + 0.6 * hash(i)) * backOut(clamp(q * 4)) * (1 - clamp((q - 0.75) * 4)))); m.rotation.z = 0.25 * Math.sin(t * 3 + i); });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.5 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, w = st[0] === 0 ? 0.45 : 1, r = (0.28 + 0.34 * easeOut(clamp(q / 0.6))) * w; m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, w * Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = !!s.steam && !(s.drop && t < s.drop[0] + 0.16); if (!m.visible) return; const fast = s.steam[1] > 1.2, k = (t * (fast ? 1.3 : 0.7) + i / 12) % 1, sd = i % 2 ? 1 : -1; if (fast) { m.position.set(s.steam[0] + sd * (0.2 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.6 * k); m.material.opacity = 0.8 * (1 - k); } else { m.position.set(s.steam[0] + (s.steam[0] === 0 ? sd * 0.42 : 0) + 0.12 * (hash(i) - 0.5) + 0.04 * Math.sin(t * 3 + i), s.steam[1] + 0.3 * k, s.steam[2]); m.scale.setScalar(0.35 + 0.6 * k); m.scale.multiplyScalar(0.6); m.material.opacity = 0.12 * Math.sin(Math.PI * k); } });
  qMarks.forEach((m) => { m.visible = false; });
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
  key.color.set(s.then ? 0xffc886 : E.key); if (s.then) hemi.intensity *= 1.3; key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (night ? 0.8 : 1);
  const pl = (night && E.plN) || null; disL.forEach((l, i) => { const p = E.pl && E.pl[i]; l.intensity = p ? (pl ? pl[i] : p[1]) * (i === 0 && s.set === 'rest' ? 1 + 0.12 * Math.sin(t * 13) * Math.sin(t * 7.3) : 1) : 0; if (p) { l.color.set(p[0]); l.position.set(p[2], p[3], p[4]); } });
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
  if (s.cross) { const e = 0.012 * spring(t, s.cross + 0.06, 9, 11); eye.y += e; lookV.y += e; } if (s.drop) for (const d of s.drop) { const e = 0.014 * spring(t, d + 0.16, 9, 11); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set(['husband', 'accidentally', 'anniversary', 'another', 'woman', 'realize', 'afterward', 'happened', 'recently', 'friend', 'years', 'hungry', 'steakhouse', 'nearby', 'food', 'hours', 'great', 'home', 'midnight', 'unusual', 'right', 'except', 'restaurant', 'special', 'meaning', 'earlier', 'wife', 'discovered', 'first', 'loved', 'returned', 'every', 'serious', 'problem', 'terrible', 'dates', 'date', 'wedding', 'same', 'two', 'months', 'confused', 'thought', 'still', 'month', 'actually', 'exact', 'celebrated', 'marriage', 'awkward', 'romantic', 'feelings', 'eventually', 'missed', 'realized', 'done', 'panicked', 'reddit', 'best', 'found', 'angry', 'funny', 'trusted', 'completely']);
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

