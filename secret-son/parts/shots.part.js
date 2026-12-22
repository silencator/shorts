// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const WORDS = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'].map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const PH = [0.0, 1.12, -0.72], phCam = (za, zb, dx = 0.03, dy = 0.02) => mv([-dx * 1.5, 1.1 + dy, PH[2] + za], [dx, 1.09, PH[2] + zb], [0, 1.065, PH[2]], 40, PH, 0.006);
const SIT = -0.13, KZ = -2.2;      // seated behind the kitchen table
const kit2 = (a, b, dx = 0.1, y = 1.2) => mv([-dx, y + 0.06, a], [dx * 0.6, y, b], [0, 0.86, KZ + 0.2], 42, [0, 1.0, KZ]);
const GONE = [39.62, 39.86, 40.1, 40.34, 40.58, 40.82];
const swX = (amp, ph = 0) => ({ z: (tl, t) => SW.z + SW.L * Math.sin(swA(t, amp, ph)) + 0.03, y: (tl, t) => SW.y - SW.L * Math.cos(swA(t, amp, ph)) - 0.31 });
const SA = swX(0.36, 0.3);

const SHOTS = [
  // ================= HOOK
  // "I was shopping for an engagement ring"
  S(0, 'shop', null, mv([0.12, 1.12, -0.42], [-0.02, 1.2, 0.0], [0.07, 1.07, Z0], 44, [0.1, 1.0, -1.9], 0.006, [0.0, 1.05, Z0]), [P('him', -0.12, (tl, t) => ({ expr: 'grin', gaze: 0.7, gazeY: 0.5, arms: 'show' })), P('jewel', 0.8, { expr: 'soft', gaze: -1, arms: 'clap' }, -2.65)], { held: [0.24, 0.99, Z0 + 0.06, 1.7], glint: [0.24, 1.13, Z0 + 0.1, -0.2] }),
  // "when a stranger messaged me"
  S(1.54, 'shop', 'push', phCam(0.86, 0.62), [P('jewel', 0.75, { expr: 'neutral', gaze: -1 }, -2.65)], { phone: { mode: 'lock', items: [[2.12, 'L', '']] }, buzz: 2.12 }),
  // "and revealed that my girlfriend had been"
  S(2.86, 'shop', 'pull', on(-0.05, Z0, HA, 1.85, 1.35, 0.1, 36), [P('him', -0.05, (tl, t) => ({ expr: t < 3.3 ? 'confused' : 'shock', gaze: 0, gazeY: 1, arms: 'hold', prop: 'phone' })), P('jewel', 0.85, { expr: 'awkward', gaze: -1, arms: 'cover' }, -2.65)]),
  // "hiding an entire family from me."
  S(4.42, 'home', 'zoom', mv([-0.1, 1.3, 1.05], [0.05, 1.24, 0.72], [0, 1.12, -1.2], 44, [0, 1.2, -1.2], 0.004), [], { easel: (t) => drawFamily(seg(t, 4.92, 5.16), seg(t, 5.3, 5.54), 0), dim: 0.72 }),
  // ================= BUILD: the life he thought he had
  // "We had been dating for a year and a half,"
  S(6.42, 'park', 'pull', mv([-1.0, 1.3, 1.0], [-0.1, 1.24, 0.75], [-0.75, 1.02, Z0], 46, [-0.3, 1.1, Z0], 0.005, [0.02, 1.02, Z0]), [P('himH', (tl) => -0.95 + tl * 0.44, (tl) => ({ expr: 'laugh', gaze: 1, walk: true, arms: 'reachR', bob: true })), P('her', (tl) => -0.4 + tl * 0.44, () => ({ expr: 'laugh', gaze: -1, arms: 'reachL', bob: true, walk: true }))], { hearts: [6.7, 0.0, 1.5, -1.9, 6.7] }),
  // "and I genuinely thought she was the woman"
  S(8.2, 'park', 'push', on(0.3, Z0, HA, 1.9, 1.4, 0.1, 34), [P('her', 0.3, (tl, t) => ({ expr: 'laugh', gaze: -0.8, arms: t > 9.2 ? 'heart2' : 'hold' })), P('himH', -0.62, { expr: 'peace', gaze: 1, arms: 'heart' })], { leaf: 1 }),
  // "I wanted to spend the rest of my life with."
  S(9.76, 'park', 'pull', mv([0.24, 1.22, 0.25], [-0.02, 1.17, -0.1], [-0.02, 1.04, Z0], 42, [0, 1.1, Z0]), [P('himH', -0.21, (tl, t) => ({ expr: 'peace', gaze: 1, arms: 'hugR' })), P('her', 0.2, { expr: 'peace', gaze: -1, arms: 'hugL' }, Z0 + 0.03)], { hearts: [10.3, 0.0, 1.35, -1.9, 10.3], leaf: 1 }),
  // "We talked about our future constantly."
  S(11.68, 'home', 'pull', mv([-0.24, 1.36, 0.75], [0.1, 1.26, 0.35], [0, 1.04, Z0], 45, [0, 1.1, Z0]), [P('himH', -0.38, (tl, t) => ({ expr: 'grin', gaze: 1, talk: true, arms: t > 12.4 ? 'up' : 'give' })), P('her', 0.38, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: 'clap', bob: true }))]),
  // "We even discussed baby names,"  - and for a second her smile slips
  S(13.48, 'home', 'push', mv([-0.16, 1.4, 0.35], [0.06, 1.36, 0.1], [0, 1.28, Z0], 46, [0, 1.2, Z0]), [P('himH', -0.4, (tl, t) => ({ expr: 'grin', gaze: 0.6, gazeY: -1, arms: 'mug' })), P('her', 0.38, (tl, t) => ({ expr: t < 14.2 ? 'soft' : 'sad', gaze: -0.5, gazeY: t < 14.2 ? -0.8 : 0.9, arms: t < 14.2 ? 'hold' : 'heart' }))], { names: 13.62 }),
  // "getting a house"
  S(14.9, 'house', 'whip 1', mv([0.3, 1.3, 1.3], [0.12, 1.3, 1.0], [0.1, 1.22, -2.6], 48, [0, 1.1, -2.0]), [P('himH', -0.34, { expr: 'laugh', gaze: 1, arms: 'up', bob: true }), P('her', 0.36, { expr: 'laugh', gaze: -1, arms: 'up', bob: true })]),
  // "and eventually building a family together."  - chalk outlines of the children they imagine
  S(15.74, 'house', 'pull', mv([-0.18, 1.3, 1.1], [0.1, 1.2, 1.35], [0, 1.0, -2.0], 48, [0, 1.0, -1.9]), [P('himH', -0.21, { expr: 'peace', gaze: 1, arms: 'hugR' }), P('her', 0.2, (tl, t) => ({ expr: t > 17.0 ? 'soft' : 'peace', gaze: t > 16.8 ? 1 : -1, gazeY: t > 16.8 ? 1 : 0, arms: 'hugL' }), Z0 + 0.03)], { kids: [16.2, 16.6] }),
  // "Then, one day,"
  S(17.56, 'shop', 'whip -1', mv([-0.2, 1.36, 0.45], [0.03, 1.26, 0.05], [0.12, 1.04, Z0], 45, [0, 1.1, Z0]), [P('him', -0.1, (tl, t) => ({ expr: t > 18.3 ? 'full0' : 'grin', gaze: t > 18.3 ? 0 : 0.5, gazeY: 0.6, arms: 'show' })), P('jewel', 0.8, { expr: 'soft', gaze: -1, arms: 'give' }, -2.65)], { held: [0.26, 0.99, Z0 + 0.06, 1.7], glint: [0.26, 1.13, Z0 + 0.1, 17.6] }),
  // "I received a Facebook message"
  S(18.64, 'shop', 'push', phCam(0.8, 0.64), [], { phone: { mode: 'lock', items: [[18.95, 'L', '']] }, buzz: 18.95 }),
  // "from a man claiming to be her brother-in-law."
  S(20.02, 'shop', 'push', phCam(0.62, 0.52, 0.035), [], { phone: { mode: 'chat', items: [[20.2, 'L', 'Hi. You don\u2019t know me.'], [21.0, 'L', 'I\u2019m her brother-in-law.']] } }),
  // "He asked me to pass along a wedding invitation"
  S(21.94, 'shop', 'pull', mv([-0.12, 1.34, 1.1], [0.05, 1.28, 0.8], [0, 1.16, -1.2], 44, [0, 1.2, -1.2], 0.004), [], { env: [22.3, 23.1] }),
  // "because my girlfriend had apparently blocked him."
  S(23.66, 'shop', 'push', phCam(0.74, 0.54, 0.03), [], { phone: { mode: 'chat', stamp: 25.4, items: [[0, 'L', '#card'], [24.1, 'L', 'She blocked me.']] }, shakeAt: 25.44 }),
  // "I asked who he was talking about,"
  S(26.12, 'shop', 'pull', on(-0.05, Z0, HA + 0.06, 2.5, 2.05, 0.1, 36), [P('him', -0.05, (tl, t) => ({ expr: 'confused', gaze: 0, gazeY: 0.9, arms: 'hold', prop: 'phone', sweat: t > 26.9 })), P('jewel', 0.85, { expr: 'awkward', gaze: -1, arms: 'shrug' }, -2.65)], { qs: 26.5 }),
  // "and that's when everything came out."
  S(27.52, 'shop', 'push', phCam(0.7, 0.5, 0.03), [], { phone: { mode: 'chat', room: 590, items: [[0, 'R', 'Who are you talking about?'], [27.6, 'L', '#dots', 28.14], [28.16, 'L', '#bars'], [28.52, 'L', '#bars'], [28.84, 'L', '#bars'], [29.08, 'L', '#bars']] } }),
  // ================= EXPLANATION: who she was before
  // "My girlfriend had actually been married before."
  S(29.42, 'home', 'soft push', mv([-0.14, 1.32, 1.05], [0.05, 1.25, 0.72], [0, 1.12, -1.2], 44, [0, 1.2, -1.2], 0.004), [], { tear: 0, dim: 0.8 }),
  // "She also had a little boy"
  S(31.7, 'park', 'soft pull', mv([-0.62, 1.1, -0.62], [-0.2, 1.06, -0.4], [0.1, 0.98, -2.7], 47, [0, 0.9, -2.5]), [['sam', 0, SA.z, { expr: 'laugh', arms: 'up', sit: true }, SA.y], P('herM', 0.42, (tl, t) => ({ expr: 'laugh', gaze: -0.8, gazeY: 0.6, arms: 'reachL', bob: true }), -3.3)], { swing: [0.36, 0.3], mood: 'memory', leaf: 1 }),
  // "named Sam,"
  S(32.88, 'park', 'soft push', mv([-0.12, 0.84, -0.45], [0.03, 0.82, -0.78], [0, 0.76, -2.0], 38, [0, 0.75, -2.0]), [P('sam', 0, (tl, t) => ({ expr: t > 33.3 ? 'grin' : 'laugh', arms: 'wave', gaze: 0 }), -2.0)], { mood: 'memory', leaf: 1, noSwing: true }),
  // "but her son had died in a traffic accident years earlier."  - only the swing is left
  S(33.78, 'park', 'soft pull', mv([-0.42, 1.02, -0.3], [0.1, 1.1, 0.35], [0, 0.95, -2.7], 44, [0, 0.7, -2.7]), [], { swing: [0, 0], swingFade: [33.78, 0.3], mood: 'dusk', leaf: 1 }),
  // (quiet)  - his shoes, by the door
  S(36.02, 'hall', 'soft push', mv([0.42, 0.86, -0.75], [0.58, 0.6, -1.65], [SH.x + 0.04, 0.34, SH.z - 0.2], 47, [SH.x, 0.1, SH.z], 0.006, [SH.x, 0.04, SH.z]), [], { rain: 1 }),
  // "After that, her marriage collapsed,"
  S(37.62, 'home', 'soft pull', mv([0.1, 1.26, 0.75], [-0.04, 1.3, 1.0], [0, 1.12, -1.2], 45, [0, 1.2, -1.2], 0.004), [], { tear: 38.62, dim: 0.62 }),
  // "and she cut contact with almost everyone"
  S(39.42, 'hall', 'soft push', phCam(0.72, 0.6, 0.03), [], { phone: { mode: 'people', gone: GONE, names: [['Grandma Jo', '#c8708a'], ['Daniel', '#5f8fa8'], ['Aunt Rose', '#b8803a'], ['Lisa', '#7a6aa8'], ['Mark', '#5f8f6a'], ['The Millers', '#a8604a'], ['Mum', '#2f7f78']] }, rain: 1 }),
  // "from that part of her life."  - alone
  S(41.02, 'hall', 'soft pull', mv([-0.1, 1.2, -0.75], [-0.02, 1.24, 0.35], [-0.3, 1.04, -2.6], 45, [-0.4, 1.1, -2.6]), [P('herM', -0.42, { expr: 'weep', arms: 'cross', gaze: -0.6, tear: 1 }, -2.6)], { rain: 1 }),
  // "I felt completely blindsided."  - the floor drops away
  S(42.32, 'shop', 'whip 1', { ...mv([0.0, 1.2, 0.75], [0.0, 1.19, -0.62], [0, 1.08, Z0], 26, [0, 1.15, Z0]), fovB: 56 }, [P('him', 0, (tl, t) => ({ expr: t > 43.2 ? 'shock' : 'full0', gaze: 0, arms: t > 43.2 ? 'cheeks' : 'down', sweat: true }))], {}),
  // "How could I have dated someone for eighteen months"
  S(44.16, 'home', 'pull', mv([-0.14, 1.3, 1.05], [0.04, 1.25, 0.7], [0, 1.1, -1.2], 43, [0, 1.2, -1.2], 0.004), [], { easel: (t) => drawMonth(1 + flip(t, 44.4, 0.072, 18)), flipY: [44.4, 0.072, 18] }),
  // "without knowing something this important?"  - the ring box snaps shut
  S(46.2, 'shop', 'push', mv([-0.16, 1.2, 0.0], [0.02, 1.06, -0.45], [0, 0.98, -1.7], 42, [0, 0.83, -1.36], 0.004), [P('him', 0, { expr: 'sad', gaze: 0, gazeY: 1, arms: 'down' }, -2.05)], { rbox: [0, 0.76, -1.36, 1.35, (t) => 1.75 * (1 - easeInOut(seg(t, 47.28, 47.46)))] }),
  // "The next day,"
  S(48.14, 'home', 'pull', mv([0.3, 1.36, 1.0], [0.02, 1.28, 0.6], [0, 1.04, Z0], 46, [0, 1.1, Z0]), [P('himK', -0.44, (tl, t) => ({ expr: 'sad', gaze: 1, arms: 'hold', prop: 'phone' })), P('herK', 0.46, (tl, t) => ({ expr: t > 48.9 ? 'full0' : 'soft', gaze: -1, arms: 'down' }))]),
  // "I finally confronted her."
  S(49.2, 'home', 'push', on(0.46, Z0, HA, 1.85, 1.4, 0.08, 34), [P('herK', 0.46, (tl, t) => ({ expr: t > 49.62 ? 'teary' : 'full0', gaze: t > 49.8 ? 0 : -0.8, gazeY: t > 49.8 ? 1 : 0, arms: t > 49.62 ? 'heart' : 'down' })), P('himK', -0.42, { expr: 'sad', gaze: 1, arms: 'hold', prop: 'phone' })]),
  // "She brought out a shoebox"
  S(50.36, 'kit', 'soft pull', mv([-0.2, 1.4, 0.35], [0.06, 1.28, 0.0], [0, 0.95, KZ + 0.2], 44, [0, 1.0, KZ]), [P('himK', -0.45, (tl, t) => ({ expr: 'full0', gaze: 0.8, gazeY: 0.8, arms: 'down' }), KZ, SIT), P('herK', 0.42, (tl, t) => ({ expr: 'teary', gaze: -0.3, gazeY: 0.9, arms: 'serve' }), KZ, (tl, t) => SIT * smooth(seg(t, 50.8, 51.3)))], { box: [50.5, 51.05], lid: 99, mood: 'grey' }),
  // "filled with old photographs"
  S(51.38, 'kit', 'soft push', mv([-0.1, 1.2, -0.62], [0.05, 1.12, -0.82], [BX.x, 0.68, BX.z - 0.02], 45, [BX.x, 0.76, BX.z], 0.004), [], { box: [0, 0.1], lid: 51.42, rise: 51.7, mood: 'grey' }),
  // "and explained everything."
  S(52.66, 'kit', 'soft pull', kit2(0.05, -0.2), [P('himK', -0.42, (tl, t) => ({ expr: 'full0', gaze: 0.9, gazeY: 0.4, arms: 'down' }), KZ, SIT), P('herK', 0.42, (tl, t) => ({ expr: 'teary', gaze: -0.8, talk: true, arms: 'heart', tear: 0.9 }), KZ, SIT)], { box: [0, 0.1], lid: 0, rise: 0, mood: 'grey' }),
  // "She told me how much"  - into the photograph
  S(54.0, 'kit', 'soft push', mv([-0.05, 1.12, -0.98], [0.0, 0.95, -1.16], [0, 0.6, -1.42], 42, [0, 0.61, -1.43], 0.003), [], { spread: true, mood: 'grey' }),
  // "she loved her son"
  S(54.86, 'park', 'soft push', mv([0.2, 1.16, 0.5], [0.04, 1.08, -0.02], [0.08, 0.86, -2.0], 43, [0, 0.9, -2.0]), [P('herM', 0.24, (tl, t) => ({ expr: 'peace', gaze: -1, gazeY: 1, arms: 'hugL' }), -2.02), P('sam', -0.1, (tl, t) => ({ expr: 'laugh', gaze: 0.6, gazeY: -0.6, arms: 'up', bob: true }), -1.9)], { mood: 'memory', leaf: 1, noSwing: true, hearts: [55.1, 0.1, 1.2, -1.95, 55.1] }),
  // "and how difficult it had been to talk"
  S(55.98, 'kit', 'soft pull', { ...on(0.42, KZ, HA + SIT, 1.95, 1.55, 0.08, 34) }, [P('herK', 0.42, (tl, t) => ({ expr: 'weep', gaze: 0, arms: 'heart2', tear: 1 }), KZ, SIT), P('himK', -0.42, { expr: 'sad', gaze: 1, arms: 'down' }, KZ, SIT)], { box: [0, 0.1], lid: 0, rise: 0, mood: 'grey' }),
  // "about what happened."
  S(57.24, 'kit', 'soft push', { ...mv([-0.36, 1.14, -0.25], [-0.42, 1.09, -0.62], [-0.42, 0.98, KZ], 37, [-0.42, 1.05, KZ]), on: true }, [P('himK', -0.42, (tl, t) => ({ expr: 'teary', gaze: 0.8, gazeY: 0.2, arms: 'heartL' }), KZ, SIT), P('herK', 0.42, { expr: 'weep', gaze: 0, arms: 'heart2', tear: 1 }, KZ, SIT)], { box: [0, 0.1], lid: 0, rise: 0, mood: 'grey' }),
  // "She admitted that she had wanted to tell me"  - an ordinary evening; the words won't come
  S(58.24, 'home', 'soft pull', mv([-0.16, 1.4, 0.4], [0.08, 1.34, 0.15], [0, 1.2, Z0], 45, [0, 1.15, Z0]), [P('himH', -0.42, (tl, t) => ({ expr: 'grin', gaze: t < 59.3 ? 0.4 : -0.6, arms: 'mug', prop: 'mug' })), P('her', 0.36, (tl, t) => ({ expr: 'teary', gaze: -1, talk: t > 58.7 && t < 59.2, arms: t < 59.5 ? 'reachL' : 'heart' }))], { bub: [58.8, 0.24, 1.66, Z0 + 0.03, 60.0], mood: 'evening' }),
  // "but never knew how to start."  - typed, and deleted
  S(60.14, 'home', 'soft push', phCam(0.72, 0.56, 0.02), [], { phone: { mode: 'draft', text: 'There\u2019s something I need to tell you', in: [60.2, 60.95], out: [61.15, 61.75], items: [] }, mood: 'evening' }),
  // "After hours of talking,"
  S(62.0, 'kit', 'soft pull', mv([-0.14, 1.5, 0.55], [0.06, 1.4, 0.25], [0, 1.2, KZ], 48, [0, 1.0, KZ]), [P('himK', -0.42, (tl, t) => ({ expr: 'soft', gaze: 1, talk: t > 62.8, arms: 'hold' }), KZ, SIT), P('herK', 0.42, (tl, t) => ({ expr: 'soft', gaze: -1, talk: t < 62.7, arms: 'hold' }), KZ, SIT)], { box: [0, 0.1], lid: 0, rise: 0, spreadLite: true, mood: 'night', clock: [62.0, 63.2] }),
  // "I realized something."
  S(63.32, 'kit', 'soft push', mv([-0.52, 1.14, -0.3], [-0.42, 1.08, -0.68], [-0.42, 0.98, KZ], 36, [-0.42, 1.05, KZ]), [P('himK', -0.42, (tl, t) => ({ expr: t < 63.9 ? 'sad' : 'soft', gaze: 0.1, gazeY: t < 63.9 ? 0.9 : 0, arms: 'down' }), KZ, SIT)], { mood: 'night' }),
  // ================= PAYOFF
  // "I was still hurt that she had hidden"
  S(64.6, 'kit', 'soft pull', kit2(0.12, -0.12, -0.1), [P('himK', -0.42, (tl, t) => ({ expr: 'sad', gaze: -0.5, gazeY: 0.9, arms: 'heart' }), KZ, SIT), P('herK', 0.42, (tl, t) => ({ expr: 'teary', gaze: -0.8, arms: 'down', gazeY: 0.3 }), KZ, SIT)], { box: [0, 0.1], lid: 0, rise: 0, mood: 'night' }),
  // "such a huge part of her life,"  - the photographs again
  S(66.02, 'kit', 'soft push', mv([0.16, 1.14, -0.94], [0.0, 1.02, -1.1], [0.04, 0.6, -1.4], 46, [0, 0.61, -1.43], 0.003), [], { spread: true, mood: 'night' }),
  // "but I also understood why"  - he reaches across
  S(67.52, 'kit', 'soft pull', kit2(0.0, -0.3, 0.1), [P('himK', -0.4, (tl, t) => ({ expr: 'soft', gaze: 1, arms: 'reachR' }), KZ, SIT), P('herK', 0.4, (tl, t) => ({ expr: t > 68.3 ? 'soft' : 'teary', gaze: -1, arms: t > 68.1 ? 'reachL' : 'down', tear: 0.8 }), KZ, SIT)], { spreadLite: true, mood: 'night' }),
  // "she struggled to share it."
  S(69.0, 'kit', 'soft push', on(0.42, KZ, HA + SIT, 1.85, 1.45, 0.06, 34), [P('herK', 0.42, (tl, t) => ({ expr: t > 69.7 ? 'peace' : 'teary', gaze: -0.8, arms: 'heart', tear: 1 }), KZ, SIT), P('himK', -0.4, { expr: 'soft', gaze: 1, arms: 'reachR' }, KZ, SIT)], { spreadLite: true, mood: 'night' }),
  // "And instead of ending the relationship,"  - the box opens again
  S(70.4, 'home', 'push', mv([0.16, 1.16, -0.3], [-0.02, 1.08, -0.82], [0, 1.0, -1.85], 42, [0, 0.89, -1.8], 0.004), [P('himP', 0, { expr: 'soft', gaze: 0, gazeY: 1, arms: 'hold' }, Z0)], { rbox: [0, 0.8, -1.8, 1.15, (t) => 1.75 * easeOut(seg(t, 71.0, 71.5))], glint: [0, 0.97, -1.7, 71.5], mood: 'evening', fairy: true }),
  // "I decided I still wanted"  - on one knee
  S(72.38, 'home', 'pull', mv([-0.22, 1.32, 1.0], [0.05, 1.18, 0.55], [0.02, 0.98, Z0], 46, [0, 1.0, Z0]), [P('himP', -0.42, (tl, t) => ({ expr: 'soft', gaze: 1, gazeY: -0.7, arms: 'offer', kneel: true, talk: t > 73.2 && t < 74.2 }), Z0, -0.26), P('herP', 0.38, (tl, t) => ({ expr: t > 73.3 ? 'teary' : 'full0', gaze: -1, gazeY: 0.7, arms: t > 73.0 ? 'cheeks' : 'down' }))], { rbox: [-0.07, 0.6, -1.88, 0.95, () => 1.75], glint: [-0.07, 0.755, -1.8, 72.9], mood: 'evening', fairy: true }),
  // "to marry her."
  S(73.72, 'home', 'push', on(0.38, Z0, HA, 1.8, 1.45, 0.05, 34), [P('herP', 0.38, (tl, t) => ({ expr: 'laugh', gaze: -0.5, arms: 'heart2', tear: 1, bob: true }))], { mood: 'evening', fairy: true, hearts: [73.95, 0.38, 1.35, -1.9, 73.95] }),
  // (music)  - home; Sam's picture on the shelf, the ring on her hand. The move flies on into frame 1's ring
  S(74.66, 'home', 'pull', mv([-0.1, 1.3, 0.35], [-0.02, 1.16, -0.42], [0.0, 1.2, Z0], 43, [0, 1.1, Z0], 0.005, [-0.01, 1.06, Z0]), [P('himP', -0.21, (tl, t) => ({ expr: 'peace', gaze: 1, arms: 'hugR' })), P('herP', 0.2, (tl, t) => ({ expr: 'peace', gaze: -1, arms: 'hugL' }), Z0 + 0.07)], { mood: 'evening', fairy: true, ringOn: true, glint: [-0.135, 0.98, Z0 + 0.14, 75.1], hearts: [74.8, 0.0, 1.45, -1.9, 74.8] }),
];
export const total = 76.4;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('him'))).map((c) => c[1]); if (xs.length < 2) continue;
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
//  soft push / soft pull - the same, slower and lighter, for the sad part of the film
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
  if (!next && ts > total - T_OUT) { const f = seg(ts, total - T_OUT, total), e = f * f; o.push = 0.07 * camDist(s.cam, 'b') * e; o.fov = 1 - 0.04 * e; o.zoom = 0.012 * e; }   // the end flies on into frame 1
  const macro = !!s.macro;
  if (tout) {
    const fast = tout[0] === 'whip' || tout[0] === 'zoom', w = tout[0] === 'soft' ? 0.3 : fast ? W_OUT : T_OUT;
    if (ts > next.at - w) {
      const f = seg(ts, next.at - w, next.at), e = f * f, d = camDist(s.cam, 'b');
      if (tout[0] === 'soft') { const f2 = seg(ts, next.at - 0.3, next.at), e2 = f2 * f2; o.push = (tout[1] === 'push' ? 0.13 : -0.12) * d * e2; o.fov = 1 + (tout[1] === 'push' ? -0.05 : 0.05) * e2; o.zoom = 0.022 * e2; }
      else if (tout[0] === 'whip') { o.yaw = tout[1] * 0.5 * e; o.blur = 0.12 * f * f; }
      else if (tout[0] === 'zoom') { o.push = (macro ? 0.04 : 0.35) * e; o.fov = 1 - 0.22 * e; o.zoom = 0.14 * e; o.flash = 0.25 * e; }
      else if (tout[0] === 'push') { o.push = 0.22 * d * e; o.fov = 1 - 0.12 * e; o.zoom = 0.05 * e; }
      else { o.push = -0.2 * d * e; o.fov = 1 + 0.1 * e; o.zoom = 0.04 * e; }
    }
  }
  if (tin) {
    const fast = tin[0] === 'whip' || tin[0] === 'zoom', w = tin[0] === 'soft' ? 0.4 : fast ? W_IN : T_IN;
    if (ts < s.at + w) {
      const x = seg(ts, s.at, s.at + w), g = (1 - x) ** 3, d = camDist(s.cam, 'a');
      if (tin[0] === 'soft') { o.push = (tin[1] === 'push' ? -0.11 : 0.1) * d * g; o.fov = 1 + (tin[1] === 'push' ? 0.05 : -0.05) * g; o.zoom = 0.022 * (1 - x) ** 2; }
      else if (tin[0] === 'whip') { o.yaw = -tin[1] * 0.5 * g; o.blur = 0.12 * (1 - x) ** 2; }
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
  fairy.visible = samFrame.visible = !!s.fairy; swG.visible = !s.noSwing && (s.swing !== undefined);
  held.visible = !!s.held; if (s.held) { const [x, y, z, k] = s.held; held.position.set(x, y + 0.006 * Math.sin(t * 2.3), z); held.scale.setScalar(k); held.rotation.set(0.1, 0.55 * Math.sin(t * 1.9 + 0.3), 0.05); }
  rb.visible = !!s.rbox; if (s.rbox) { const [x, y, z, k, f] = s.rbox; rb.position.set(x, y, z); rb.scale.setScalar(k); rb.rotation.set(0.12, 0.06 * Math.sin(t * 1.1), 0); const o = f(t); rbLid.rotation.x = -o; const q = clamp(o / 1.1); rb.userData.ring.visible = q > 0.06; rb.userData.ring.rotation.x = -1.35 * (1 - q); rb.userData.ring.position.y = 0.075 + 0.015 * q; }
  glint.visible = false; if (s.glint) { const [x, y, z, a] = s.glint, q = ((t - a) % 1.15) / 0.62; if (t > a && q > 0 && q < 1) { glint.visible = true; glint.position.set(x + 0.02, y, z); glint.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * q) * 0.7)); glint.rotation.z = q * 1.1; } }
  if (s.ringOn) { held.visible = true; held.position.set(-0.135, 0.9, Z0 + 0.1); held.scale.setScalar(0.62); held.rotation.set(0.1, 0.35, 0); }
  phone.visible = !!s.phone; if (s.phone) { const j = s.buzz && t > s.buzz && t < s.buzz + 0.5 ? 1 : 0; phone.position.set(PH[0] + 0.0016 * j * Math.sin(t * 90), PH[1] + 0.004 * Math.sin(t * 2.1), PH[2]); phone.rotation.set(-0.06, 0.05 * Math.sin(t * 1.4), -0.03 + 0.007 * j * Math.sin(t * 100)); drawPhone(t, s.phone); }
  easel.visible = !!s.easel; if (s.easel) { s.easel(t); const f = s.flipY, q = f && t > f[0] && t < f[0] + f[1] * f[2] ? ((t - f[0]) % f[1]) / f[1] : 1; easel.rotation.x = f ? -0.09 * (1 - q) : 0; easel.position.y = EZ.y; }
  tear.forEach((g, i) => { g.visible = s.tear !== undefined; if (!g.visible) return; const sd = i ? 1 : -1, q = s.tear ? t - s.tear : -1, k = q > 0 ? easeOut(clamp(q / 0.5)) : 0, fall = q > 0.15 ? (q - 0.15) ** 2 : 0; g.position.set(sd * (0.03 * k + 0.2 * k * clamp(q)), EZ.y - 0.52 - 0.5 * fall * (i ? 1.25 : 0.95), EZ.z + 0.0006 * i); g.rotation.z = -sd * (0.05 * k + 0.22 * clamp(q / 1.1) ** 2); });
  env.visible = !!s.env; if (s.env) { const k = easeOut(seg(t, s.env[0], s.env[1])); invCard.position.set(0, lerp(-0.17, 0.27, k), lerp(0, 0.03, seg(k, 0.95, 1)) * 0); invCard.scale.set(1, lerp(0.56, 1, k), 1); env.position.set(EZ.x, EZ.y - 0.1 * k, EZ.z); env.rotation.z = 0.02 * Math.sin(t * 1.6); }
  kids.forEach((m, i) => { m.visible = !!s.kids && t > s.kids[i]; if (m.visible) { const k = pop(t, s.kids[i], 0.3); m.scale.set(k, k, 1); m.position.y = 0.44 * k + 0.05 * Math.abs(Math.sin(t * 5 + i * 1.3)); } });
  { const v = s.names !== undefined && t > s.names, k = v ? pop(t, s.names, 0.24) : 1; names.visible = v; names.position.set(0, 1.74, Z0 - 0.06); names.scale.setScalar(Math.max(0.001, k)); nameT.forEach((m, i) => { const a = s.names + 0.24 + i * 0.22; m.visible = v && t > a; m.position.set(0, 1.765 - i * 0.125, Z0 - 0.05); m.scale.setScalar(Math.max(0.001, pop(t, a, 0.2))); }); }
  { const q = s.bub, v = !!q && t > q[0] && t < q[4], k = v ? pop(t, q[0], 0.24) * (1 - smooth(seg(t, q[4] - 0.35, q[4]))) : 1; bub.visible = v; if (v) { bub.position.set(q[1], q[2], q[3]); bub.scale.setScalar(Math.max(0.001, k)); } bubD.forEach((m, i) => { m.visible = v; if (v) { m.position.set(q[1] + (i - 1) * 0.1 * k, q[2] + 0.03 * k + 0.014 * k * Math.sin(t * 8 - i * 0.9), q[3] + 0.004); m.scale.setScalar(Math.max(0.001, k)); } }); }
  // the swing: with him on it, and after
  if (s.swing) { const [amp, ph] = s.swingFade ? [0.3 * Math.exp(-(t - s.swingFade[0]) * 0.28), 0.3] : s.swing; swing.rotation.x = -swA(t, amp, ph); }
  // the shoebox and its photographs
  box.visible = !!s.box && s.set === 'kit'; lid.visible = box.visible;
  if (box.visible) { const k = smooth(seg(t, s.box[0], s.box[1])), y = lerp(TB.y + 0.2, TB.y, k), z = lerp(BX.z - 0.35, BX.z, k); box.position.set(BX.x + 0.2 * (1 - k), y, z); const o = easeInOut(seg(t, s.lid, s.lid + 0.42)); lid.position.set(box.position.x + 0.42 * o, y + BX.h + 0.004 + 0.16 * Math.sin(Math.PI * o) - (BX.h - 0.02) * smooth(seg(o, 0.6, 1)), z - 0.1 * o); lid.rotation.z = -0.35 * Math.sin(Math.PI * o);
    inBox.forEach((p, i) => { p.visible = s.rise !== undefined; const r = s.rise ? s.rise + i * 0.1 : -9, q = easeOut(seg(t, r, r + 0.4)); p.position.set(-0.13 + 0.26 * ((i * 3) % 7) / 6, 0.055 + 0.075 * q * (0.6 + 0.4 * hash(i * 5)), -0.09 + i * 0.03); p.rotation.set(-0.22, 0.05 * Math.sin(i * 2.1), 0.14 * Math.sin(i * 1.7) * q); }); }
  onTable.forEach((p, i) => { p.visible = !!s.spread || (!!s.spreadLite && i !== 0 && i < 6); });
  drops.forEach((m, i) => { m.visible = !!s.rain; if (!s.rain) return; const v = 0.5 + 0.5 * hash(i * 3), k = (t * v + hash(i * 7)) % 1; m.position.set(-0.95 + (hash(i * 11 + Math.floor(t * v + hash(i * 7))) - 0.5) * 0.88, 2.2 - 1.2 * k, -3.335); });
  { const k = s.clock ? easeInOut(seg(t, s.clock[0], s.clock[1])) : s.mood === 'night' ? 1 : 0.1, h = 5 * k + 5.6; hMin.rotation.z = -(h % 1) * Math.PI * 2; hHour.rotation.z = -h / 12 * Math.PI * 2; }
  hearts.forEach((m, i) => { const st = s.hearts, q = st ? t - st[4] - i * 0.13 : -1; m.visible = q > 0 && q < 1.3; if (!m.visible) return; const k = q / 1.3; m.position.set(st[1] + (hash(i * 3) - 0.5) * 1.25 + 0.05 * Math.sin(q * 5 + i), st[2] - 0.1 + 0.62 * k + 0.1 * hash(i), st[3] + (Math.abs(hash(i * 3) - 0.5) < 0.22 ? -0.14 : 0)); m.scale.setScalar(Math.max(0.01, 0.75 * Math.sin(Math.PI * Math.min(1, k * 1.05)))); m.rotation.z = 0.25 * Math.sin(q * 4 + i); });
  stars.forEach((m) => { m.visible = false; }); puffs.forEach((m) => { m.visible = false; });
  qMarks.forEach((m, i) => { const st = (s.qs ?? 0) + i * 0.13; m.visible = s.qs !== undefined && t >= st; if (!m.visible) return; const a = Math.PI * (0.1 + 0.2 * i), k = pop(t, st, 0.28); m.position.set(-0.05 - Math.cos(a) * 0.36, HA + 0.14 + Math.sin(a) * 0.27 + 0.012 * Math.sin(t * 5 + i), Z0 + 0.02); m.scale.setScalar(Math.max(0.001, k * 0.7)); m.rotation.z = 0.35 * Math.cos(a) + 0.12 * Math.sin(t * 6 + i * 2); });
  leaves.forEach((m, i) => { m.visible = !!s.leaf; if (!s.leaf) return; const v = 0.12 + 0.1 * hash(i), k = (t * v + hash(i * 7)) % 1; m.position.set(-1.9 + 3.8 * hash(i * 3) + 0.25 * Math.sin(t * 1.3 + i), 2.7 * (1 - k), -3.6 + 2.0 * hash(i * 5)); m.rotation.set(t * 1.7 + i, t * 1.1 + i * 2, i); });
}

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0), keyP = V(0, 0, 0);
const posed = {};
const MOOD = { day: { dim: 1, kI: 1 }, memory: { dim: 0.98, kI: 1, hemi: 0xffe6c0, sun: 0xffb860, key: 0xffd29a, pano: 0xe8d4b0 },
  dusk: { dim: 0.55, kI: 0.42, hemi: 0x98a4d8, sun: 0x8898d8, key: 0xc8c8f0, pano: 0x6a6a92 }, grey: { dim: 0.8, kI: 0.9, hemi: 0xdce4f0, key: 0xffe8d0, win: 0xd0d4d8 },
  evening: { dim: 0.62, kI: 0.86, hemi: 0xffd8b0, sun: 0xffb070, key: 0xffd2a0, win: 0x4a4a7a, lamp: 2.2 }, night: { dim: 0.5, kI: 0.82, hemi: 0xffd0a8, sun: 0x8090d0, key: 0xffcc98, win: 0x26305a, lamp: 2.0 } };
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
  const E = SETS[s.set], L = MOOD[s.mood] || MOOD.day, dim = L.dim * (s.dim ?? 1), f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(L.hemi || E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim;
  sun.color.set(L.sun || E.sun[0]); sun.intensity = E.sun[1] * dim; sun.position.set(...E.sun[2]);
  key.color.set(L.key || E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * L.kI * (macro ? 1 : 0.5 + 0.5 * (s.dim ?? 1));
  for (const n of ['park', 'house']) SETS[n].pano.color.set(L.pano || 0xd9d9d9); winMats.forEach((m, i) => { const g = i === 2 || s.mood === 'grey'; m.map = g ? greyTex : skyTex; m.color.set(i === 2 ? 0x9aa8bc : L.win || 0xffffff); });
  lamp.intensity = L.lamp || 0; if (s.set === 'home') lamp.position.set(2.0, 1.7, -2.4); else lamp.position.set(0, 1.95, -1.9);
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
  if (s.shakeAt !== undefined) { const e = 0.008 * spring(t, s.shakeAt, 9, 11); eye.y += e; lookV.y += e; }
  const tr = transAt(s, t); camera.fov = (c.fovB ? 2 * Math.atan(Math.tan(c.fov * Math.PI / 360) * c.a.distanceTo(c.look) / eye.distanceTo(lookV)) * 180 / Math.PI : c.fov) * tr.fov;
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
const KEYWORDS = new Set(['engagement', 'ring', 'stranger', 'girlfriend', 'hiding', 'entire', 'family', 'year', 'half', 'woman', 'life', 'future', 'baby', 'house', 'message', 'brother-in-law', 'wedding', 'invitation', 'blocked', 'who', 'everything', 'married', 'boy', 'sam', 'son', 'died', 'accident', 'collapsed', 'cut', 'everyone', 'blindsided', 'eighteen', 'important', 'confronted', 'shoebox', 'photographs', 'loved', 'difficult', 'tell', 'never', 'start', 'hours', 'realized', 'hurt', 'hidden', 'huge', 'understood', 'struggled', 'instead', 'still', 'marry']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  for (let i = 1; i < CHUNKS.length; i++) if (CHUNKS[i].length === 1 && CHUNKS[i - 1].length === 3 && !/[.,!?:…]$/.test(CHUNKS[i - 1][2][0])) CHUNKS[i].unshift(CHUNKS[i - 1].pop());      // no orphan words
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

