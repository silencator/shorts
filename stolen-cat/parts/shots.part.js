// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const WORDS = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'].map((w) => [...w, 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap, on: true });
const two = (a, b, look, fov, focus, ap = 0.006) => ({ ...mv(a, b, look, fov, focus, ap), on: false });      // two people: the camera steps back until both fit
// the cat at (x, y, z): low camera, the cat in the middle of the frame and clear of the captions
const cat = (x, y, z, da, db, dx = 0.14, fov = 36, up = 0.3) => ({ a: V(x - dx * 1.6, y + 0.44, z + da), b: V(x + dx, y + 0.36, z + db), look: V(x, y + up, z), fov, focus: V(x, y + 0.3, z), ap: 0.009, on: true });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const has = (o = {}) => ({ prop: 'cat', arms: 'carry', cat: { expr: 'happy', ...o } });      // the cat in his arms
const GX = 2.35, STEP = 0.12, CZ = -3.15;      // the cat's spot on the neighbour's step
const MX = -1.75;                              // my own front step
const walkers = (at) => [P('n4', (tl) => 0.9 + tl * 1.35, { expr: 'bored', walk: true, arms: 'hold', prop: 'phone' }, -2.35), P('n1', (tl) => 3.9 - tl * 1.35, { expr: 'smug', walk: true, arms: 'down', gazeY: -1 }, -2.6)];

const SHOTS = [
  // ================= HOOK
  // "I stole my neighbour's cat,"  - tiptoeing off his lawn
  S(0, 'street', null, mv([1.98, 1.16, 0.95], [1.5, 1.14, 0.5], [1.86, 0.97, Z0], 42, [1.7, 1.0, Z0], 0.005, [1.5, 0.99, Z0]), [P('him', (tl) => 1.86 - tl * 0.28, (tl, t) => ({ expr: 'grin', gaze: t < 0.55 ? 1 : -0.7, walk: true, bob: true, sweat: true, ...has({ expr: 'big', gaze: t < 0.6 ? 0 : 1 }) }))], { stars: [1.72, 1.0, -2.0, 0.12] }),
  // "and honestly,"
  S(1.26, 'street', 'push', on(1.5, Z0, HA - 0.12, 2.35, 1.95, 0.1, 37), [P('him', 1.5, (tl, t) => ({ expr: t > 1.75 ? 'smug' : 'neutral', gaze: 0, ...has({ expr: 'happy' }) })), P('gary', 2.02, { expr: 'shock', arms: 'cheeks', gaze: -1 }, -3.1, 0.12)]),
  // "I don't think I did anything wrong."  - she has a different opinion
  S(2.24, 'live', 'pull', two([-0.2, 1.24, 0.9], [0.05, 1.2, 0.55], [0, 0.98, Z0], 43, [0, 1.1, Z0]), [P('him', -0.4, (tl, t) => ({ expr: t > 2.95 ? 'awkward' : 'neutral', gaze: t > 2.95 ? 1 : 0, ...has({ expr: t > 3.1 ? 'judge' : 'happy', gaze: 0 }) })), P('herKnit', 0.42, (tl, t) => ({ expr: t > 2.8 ? 'judge' : 'neutral', arms: 'cross', gaze: -1 }))]),
  // ================= BUILD
  // "It all started when I noticed"
  S(3.72, 'street', 'pull', mv([-0.15, 1.3, 2.0], [0.55, 1.22, 1.55], [0.0, 0.98, Z0], 44, [0.3, 1.0, Z0], 0.005, [0.72, 1.0, Z0]), [P('him', (tl) => -0.25 + 0.75 * smooth(clamp(tl / 0.9)), (tl, t) => ({ expr: t > 4.65 ? 'shock' : 'happy', gaze: t > 4.5 ? 1 : 0, walk: tl < 0.85, bob: true, arms: t > 4.65 ? 'down' : 'mug', prop: 'mug' }))]),
  // "a three-legged cat"  - one, two, three
  S(4.94, 'street', 'whip 1', cat(GX, STEP, CZ, 2.45, 2.0, 0.12, 36, 0.4), [P('cat', GX, (tl, t) => ({ expr: 'sad', dirty: true, gaze: -0.6, talk: t > 5.55 }), CZ, STEP)], { tags: [['1', GX - 0.22, 0.9, -3.05, 5.12, 0.2], ['2', GX, 0.95, -3.05, 5.27, 0.2], ['3', GX + 0.23, 0.92, -3.05, 5.42, 0.25]] }),
  // "constantly sitting outside my neighbour's house."  - day, night, day, night
  S(5.94, 'street', 'pull', mv([1.6, 1.0, 1.7], [1.45, 1.1, 2.25], [1.8, 1.16, -3.4], 50, [2.2, 0.6, -3.2], 0.004), [P('cat', GX, { expr: 'sad', dirty: true, gaze: 0 }, CZ, STEP)], { night: (t) => 0.5 - 0.5 * Math.cos((t - 5.94) * Math.PI * 2 / 0.97), cycle: 5.94 }),
  // "The poor thing looked neglected,"
  S(7.94, 'street', 'push', cat(GX, STEP, CZ, 2.1, 1.6, 0.1, 35, 0.3), [P('cat', GX, (tl, t) => ({ expr: 'sad', dirty: true, tear: true, gaze: 0, gazeY: -0.4, talk: t > 8.75 && t < 9.2 }), CZ, STEP)], { night: 0.8, rain: true }),
  // "and nobody seemed to care about it."
  S(9.36, 'street', 'pull', mv([2.2, 0.95, 1.35], [2.45, 0.88, 0.95], [2.35, 0.66, -2.6], 45, [2.35, 0.6, CZ], 0.004), [P('cat', GX, (tl, t) => ({ expr: 'sad', dirty: true, gaze: Math.sin((t - 9.36) * 3.4) }), CZ, STEP), ...walkers()], { night: 0.2 }),
  // "I started leaving food"
  S(10.94, 'street', 'whip -1', mv([-1.96, 0.72, -1.72], [-1.86, 0.62, -1.98], [-1.86, 0.3, BW.z], 42, [-1.9, 0.25, BW.z], 0.004), [], { bowls: [11.0, 12.02] }),
  // "and water outside,"
  S(11.92, 'street', 'push', mv([-1.68, 0.68, -1.76], [-1.58, 0.58, -1.94], [-1.61, 0.3, BW.z], 42, [-1.6, 0.25, BW.z], 0.004), [], { bowls: [11.0, 12.02] }),
  // "and eventually,"  - hiding, waiting
  S(12.84, 'street', 'pull', on(MX - 0.25, -3.0, HA, 2.3, 1.9, 0.12, 40), [P('him', MX - 0.3, (tl, t) => ({ expr: t > 13.4 ? 'full0' : 'squint', gaze: t > 13.4 ? 1 : Math.sin(t * 7), arms: 'cheeks' }), -3.05, 0)]),
  // "the cat began coming"
  S(13.66, 'street', 'whip 1', mv([-0.55, 0.85, 0.75], [-0.95, 0.8, 0.55], [-0.4, 0.48, -2.5], 42, [-0.6, 0.4, -2.5], 0.004, [-1.0, 0.48, -2.5]), [P('cat', (tl) => 0.1 - tl * 1.15, (tl, t) => ({ pose: 'walk', dir: -1, expr: 'big', dirty: true }), -2.5)]),
  // "to my house"
  S(14.46, 'street', 'push', mv([-1.8, 1.05, 0.55], [-1.7, 0.95, 0.1], [-1.77, 0.6, -3.0], 43, [-1.6, 0.4, -3.0], 0.004), [P('cat', -1.72, { pose: 'eat', dir: -1, expr: 'happy' }, -3.2, 0.12), P('him', -2.0, { expr: 'happy', arms: 'up', bob: true }, -3.5, 0.12)], { bowls: [0, 0] }),
  // "every single day."  - the calendar fills with paws
  S(14.98, 'live', 'push', mv([-0.1, 1.3, 0.55], [0.02, 1.24, 0.12], [0, 1.12, -1.4], 42, [0, 1.2, -1.4], 0.004), [], { easel: (t) => drawCal(seg(t, 15.05, 15.78)), ez: [0, 1.24, -1.4] }),
  // "I got attached to it,"
  S(16.0, 'street', 'pull', on(MX, -2.7, HA - 0.14, 2.6, 2.1, 0.1, 37), [P('him', MX, (tl, t) => ({ expr: 'happy', gaze: 0, bob: true, ...has({ expr: 'love', tilt: 0.14 }) }), -2.7)], { hearts: [MX, 1.05, -2.6, 16.15] }),
  // "and after a while, I decided"
  S(17.0, 'street', 'pull', mv([-0.85, 1.2, 1.2], [-1.4, 1.16, 0.7], [-0.95, 0.92, -2.6], 43, [-1.2, 1, -2.6], 0.005, [-1.6, 0.96, -2.6]), [P('him', (tl) => -0.85 - tl * 0.62, (tl, t) => ({ expr: t > 17.9 ? 'sly' : 'neutral', gaze: t < 17.8 ? Math.sin(t * 5) : -1, walk: true, ...has({ expr: 'big', gaze: -0.5 }) }), -2.65)], { night: 0.35 }),
  // "to take it inside."
  S(18.36, 'live', 'push', two([-0.2, 1.24, 0.9], [0.05, 1.18, 0.5], [0, 0.98, Z0], 43, [0, 1.1, Z0]), [P('him', (tl) => 0.75 - 0.33 * smooth(clamp(tl / 0.45)), (tl, t) => ({ expr: 'grin', gaze: -1, walk: tl < 0.45, ...has({ expr: 'big', gaze: -0.6 }) })), P('herKnit', -0.42, (tl, t) => ({ expr: t > 18.85 ? 'happy' : 'shock', arms: t > 18.85 ? 'up' : 'cheeks', gaze: 1, bob: t > 18.85 }))], { fit: [-0.42, 0.42], stars: [0.42, 0.95, -1.88, 18.85] }),
  // "For the first time,"
  S(19.42, 'live', 'push', cat(0.1, 0, -1.9, 2.1, 1.6, 0.14, 38, 0.36), [P('cat2', 0.1, (tl, t) => ({ expr: 'big', collar: true, gaze: Math.sin((t - 19.4) * 4) * 0.8, gazeY: -0.7, tilt: 0.1 * Math.sin(t * 4) }), -1.9)], { stars: [0.1, 0.55, -1.85, 19.6] }),
  // "it had a warm place to sleep,"
  S(20.46, 'live', 'pull', mv([0.42, 0.72, 0.15], [0.2, 0.62, -0.35], [0.2, 0.42, -2.3], 40, [0.2, 0.3, -2.2], 0.006), [P('cat2', 0.2, { pose: 'sleep', collar: true }, -2.2, 0.1)], { bed: [0.2, -2.25], zz: [0.08, 0.62, -2.05, 20.65], night: 0.25 }),
  // "regular food,"
  S(22.0, 'live', 'push', mv([0.2, 0.74, 0.35], [0.06, 0.62, 0.0], [0.0, 0.2, -1.9], 42, [0.1, 0.35, -1.85], 0.005), [P('cat2', -0.12, { pose: 'eat', dir: 1, expr: 'happy', collar: true }, -1.95)], { nice: [0.2, 0, -1.86] }),
  // "and someone who actually paid attention to it."
  S(22.8, 'live', 'pull', two([0.2, 1.24, 0.95], [-0.05, 1.18, 0.45], [0, 0.98, Z0], 43, [0, 1.1, Z0]), [P('him', -0.4, (tl, t) => ({ expr: 'happy', gaze: 0.4, bob: true, ...has({ expr: 'love', gaze: 0.5 }) })), P('herKnit', 0.4, (tl, t) => ({ expr: 'laugh', arms: t < 23.7 ? 'cheeks' : 'give', gaze: -1, bob: true }))], { hearts: [-0.35, 1.1, -1.85, 23.0] }),
  // "But a few days later,"
  S(24.68, 'live', 'pull', two([-0.25, 1.3, 1.3], [0.0, 1.22, 0.95], [0, 0.98, Z0], 44, [0, 1.1, Z0]), [P('him', -0.4, (tl, t) => ({ expr: t > 25.3 ? 'full0' : 'neutral', gaze: t > 25.3 ? 1 : 0, ...has({ expr: t > 25.35 ? 'shock' : 'happy', gaze: 1 }) })), P('herKnit', 0.4, (tl, t) => ({ expr: t > 25.35 ? 'full0' : 'smug', arms: 'mug', prop: 'mug', gaze: t > 25.35 ? 1 : 0 }))], { night: 0.62, bolt: 25.22 }),
  // "my neighbour knocked on my door."
  S(25.68, 'live', 'whip 1', mv([1.9, 1.36, 0.35], [2.1, 1.28, -0.45], [DX, 1.16, -3.3], 46, [DX, 1.1, -3.2], 0.004), [], { night: 0.62, knock: [25.98, 26.2, 26.42, 26.64], tags: [['bam', 1.88, 1.62, -3.0, 26.0, 0.2], ['bam', 2.42, 1.42, -3.0, 26.24, 0.23]] }),
  // "He was furious."  - punch in
  S(27.1, 'live', 'zoom', on(DX, -3.0, HA + 0.02, 2.0, 1.66, 0.03, 36, 0), [P('gary', DX, (tl, t) => ({ expr: 'angry', talk: true, red: 0.35 + 0.65 * smooth(seg(t, 27.15, 27.7)), arms: 'up', gaze: 0 }), -3.0)], { night: 0.45, open: true, shakeS: 0.8, steam: [DX, 1.42, -2.98] }),
  // "He told me the cat belonged to him,"
  S(28.2, 'live', 'pull', two([1.35, 1.26, 0.6], [1.6, 1.2, 0.2], [1.6, 0.98, -2.5], 44, [1.6, 1.1, -2.5]), [P('him', 1.18, (tl, t) => ({ expr: t > 29.0 ? 'shock' : 'awkward', gaze: 1, ...has({ expr: 'judge', gaze: 1 }) }), -2.45), P('gary', 1.98, (tl, t) => ({ expr: 'angry', talk: true, red: 0.7, arms: t > 29.0 ? 'cheeks' : 'hips', gaze: -1 }), -2.5)], { night: 0.45, open: true }),
  // "and demanded that"
  S(29.84, 'live', 'push', on(1.98, -2.5, HA, 2.05, 1.6, 0.06, 36), [P('gary', 1.98, (tl, t) => ({ expr: 'angry', talk: true, red: 0.85, arms: t > 30.3 ? 'give' : 'point', gaze: -0.8 }), -2.5)], { night: 0.45, open: true, shakeS: 0.4 }),
  // "I give it back immediately."  - no chance
  S(30.62, 'live', 'whip -1', on(1.18, -2.45, HA - 0.14, 2.4, 1.85, 0.08, 37), [P('him', 1.18, (tl, t) => ({ expr: t > 31.1 ? 'squint' : 'shock', gaze: 0.8, ...has({ expr: 'shock', gaze: 1, tilt: 0.05 * Math.sin(t * 40) }) }), -2.45)], { night: 0.45, open: true }),
  // ================= EXPLANATION
  // "I tried explaining why I had taken it,"  - with a presentation
  S(31.82, 'live', 'pull', mv([-0.1, 1.38, 1.6], [0.1, 1.3, 1.3], [0.04, 1.08, -1.9], 46, [0, 1.15, -1.8], 0.004), [P('him', -0.44, (tl, t) => ({ expr: 'happy', talk: true, arms: 'point', gaze: 0.8, bob: true }), -1.9)], { night: 0.45, open: true, easel: (t) => drawWhy([seg(t, 31.95, 32.2), seg(t, 32.45, 32.7), seg(t, 32.9, 33.15)]), ez: [0.4, 1.2, -1.95] }),
  // "but he wasn't interested."
  S(33.42, 'live', 'whip 1', on(1.98, -2.5, HA, 2.2, 1.75, 0.08, 36), [P('gary', 1.98, (tl, t) => ({ expr: t > 33.95 ? 'bored' : 'angry', red: 0.25, arms: t > 33.8 ? 'ears' : 'down', gaze: 0 }), -2.5)], { night: 0.45, open: true }),
  // "He accused me of stealing"
  S(34.6, 'live', 'push', on(1.98, -2.5, HA + 0.02, 1.75, 1.4, -0.05, 37), [P('gary', 1.98, (tl, t) => ({ expr: 'angry', talk: true, red: 1, arms: 'raise', gaze: -0.6 }), -2.5)], { night: 0.45, open: true, shakeS: 0.8, steam: [1.98, 1.42, -2.48] }),
  // "his property"  - the property
  S(35.42, 'live', 'pull', cat(0.1, 0, -1.9, 2.0, 1.6, 0.14, 38, 0.42), [P('cat2', 0.1, (tl, t) => ({ expr: t > 35.75 ? 'judge' : 'shock', gaze: 0 }), -1.9)], { night: 0.4, tags: [['prop', 0.1, 0.82, -1.8, 35.66, 0.24]] }),
  // "and threatened to report me."  - the line-up
  S(36.32, 'lineup', 'pull', mv([-0.14, 1.3, 1.0], [0.06, 1.22, 0.45], [0, 0.84, -2.5], 41, [0, 1.1, -2.5]), [P('him', 0, (tl, t) => ({ expr: t > 36.8 ? 'grin' : 'full0', gaze: 0, ...has({ expr: t > 36.8 ? 'happy' : 'shock' }) }), -2.5)], { board: [0, 0.5, -2.36], flashAt: 36.82 }),
  // "Now the entire neighbourhood knows"
  S(37.56, 'street', 'pull', mv([0.02, 1.16, 0.12], [0.06, 1.14, -0.02], [0.06, 1.035, -0.78], 34, [0.06, 1.08, -0.78], 0.004), [], { phone: [0.06, 1.08, -0.78], chat: [37.68, 38.05, 38.4, 38.72] }),
  // "about the situation,"
  S(38.98, 'street', 'pull', two([-0.1, 1.34, 1.6], [0.1, 1.26, 1.2], [0, 1.0, -2.0], 46, [0, 1.1, -2.0]), [P('n1', -0.72, { expr: 'shock', arms: 'cover', gaze: 1 }, -2.0), P('n2', 0, (tl, t) => ({ expr: 'confused', talk: true, arms: 'shrug', gaze: Math.sin(t * 6) }), -2.05), P('n3', 0.72, { expr: 'shock', arms: 'cheeks', gaze: -1 }, -2.0), P('n6', -0.36, { expr: 'laugh', arms: 'hold', prop: 'phone' }, -2.75), P('n5', 0.36, { expr: 'sly', arms: 'cover', gaze: -1 }, -2.75)]),
  // "and some people think"
  S(39.88, 'street', 'push', two([-0.12, 1.26, 0.6], [0.06, 1.2, 0.25], [0, 1.02, -2.0], 44, [0, 1.1, -2.0]), [P('n4', -0.38, { expr: 'angry', talk: true, arms: 'cross', gaze: 1 }, -2.0), P('n1', 0.38, { expr: 'angry', talk: true, arms: 'point', gaze: 0 }, -2.0)], { tags: [['thief', 0, 1.68, -2.0, 40.05, 0.3]] }),
  // "I crossed a line."  - this line
  S(40.68, 'street', 'pull', mv([0.25, 1.15, 1.9], [0.12, 1.08, 1.55], [0.0, 0.86, -1.9], 46, [0, 0.9, -1.8], 0.004), [P('him', (tl) => -0.5 + 0.86 * smooth(clamp((tl - 0.05) / 0.62)), (tl, t) => ({ expr: t > 41.25 ? 'awkward' : 'neutral', gaze: t > 41.25 ? 0 : 1, gazeY: 0.6, walk: tl < 0.66, ...has({ expr: t > 41.25 ? 'shock' : 'happy' }) }), -1.75)], { line: true }),
  // "Others say I did"
  S(41.72, 'street', 'whip 1', two([-0.12, 1.28, 0.75], [0.08, 1.22, 0.4], [0, 1.02, -2.0], 44, [0, 1.1, -2.0]), [P('n5', -0.38, { expr: 'laugh', arms: 'up', bob: true }, -2.0), P('n2', 0.38, { expr: 'laugh', arms: 'up', bob: true }, -2.0), P('n3', 0, { expr: 'laugh', arms: 'clap', bob: true }, -2.42)], { tags: [['hero', 0, 1.68, -2.0, 41.85, 0.3]], conf: 41.8 }),
  // "what was best for the animal."
  S(42.5, 'live', 'push', cat(0.1, 0, -1.9, 2.05, 1.5, 0.14, 38, 0.4), [P('cat2', 0.1, (tl, t) => ({ expr: 'happy', collar: true, crown: t > 42.72, tilt: 0.08 * Math.sin(t * 5) }), -1.9)], { stars: [0.1, 0.72, -1.85, 42.72] }),
  // "But here's the question:"
  S(43.52, 'live', 'pull', on(0, Z0, HA, 2.4, 1.75, 0.1, 37), [P('him', 0, (tl, t) => ({ expr: 'neutral', talk: t < 44.3, arms: t > 43.9 ? 'idea' : 'down', gaze: 0 }))]),
  // ================= PAYOFF
  // "if you believe an animal"
  S(44.64, 'street', 'pull', mv([2.05, 0.95, 0.6], [2.25, 0.8, -0.2], [2.3, 0.62, CZ], 42, [GX, 0.5, CZ], 0.005), [P('cat', GX, { expr: 'sad', dirty: true, gaze: 0 }, CZ, STEP)], { night: 0.85, rain: true }),
  // "is being neglected,"
  S(45.74, 'street', 'push', cat(GX, STEP, CZ, 1.8, 1.35, 0.06, 35, 0.3), [P('cat', GX, (tl, t) => ({ expr: 'sad', dirty: true, tear: true, gazeY: -0.5 }), CZ, STEP)], { night: 0.85, rain: true }),
  // "how far should you go to protect it?"
  S(46.6, 'street', 'pull', mv([-0.14, 1.36, 1.15], [0.06, 1.3, 0.75], [0, 1.2, Z0], 47, [0, 1.1, Z0]), [P('him', 0, (tl, t) => ({ expr: t > 47.5 ? 'sly' : 'confused', gaze: 0, gazeY: -1, ...has({ expr: t > 47.5 ? 'happy' : 'neutral', gazeY: -1 }) }))], { meter: 46.7 }),
  // "Would you have given the cat back?"  - your call
  S(48.34, 'street', 'push', two([-0.16, 1.3, 1.2], [0.0, 1.24, 0.8], [0, 1.06, -2.0], 46, [0, 1.1, -2.0]), [P('him', -0.42, (tl, t) => ({ expr: 'sad', gaze: 0, ...has({ expr: 'big', gaze: 0 }) }), -2.0), P('gary', 0.45, { expr: 'angry', red: 0.4, arms: 'give', gaze: -1 }, -2.0)], { tags: [['keep', -0.43, 1.74, -2.0, 48.5, 0.19, 1], ['give', 0.45, 1.74, -2.0, 48.72, 0.19, -1]] }),
];
export const total = 50.0;
for (const s of SHOTS) { if (s.cam.on) continue; let xs = s.fit; if (!xs) { const f = s.cast.filter((c) => typeof c[1] === 'number'), zf = Math.max(...f.map((c) => c[2])); xs = f.filter((c) => zf - c[2] < 0.12).map((c) => c[1]); }
  const zf = Math.max(...s.cast.map((c) => c[2])), x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.76) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, ad = D - near; if (ad > 0) { s.cam.a.z += ad; s.cam.b.z += ad; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; });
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
const nightAt = (s, t) => (typeof s.night === 'function' ? s.night(t) : s.night ?? 0);      // 0 day, 1 night


// ---------- props for the shot ----------
const cDay = new THREE.Color(), cNight = new THREE.Color();
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  const N = nightAt(s, t);
  // the sky turns over the neighbour's house
  moon.visible = sunD.visible = s.cycle !== undefined; if (s.cycle !== undefined) { const a = (t - s.cycle) * Math.PI * 2 / 0.97; for (const [m, q] of [[sunD, a + Math.PI / 2], [moon, a - Math.PI / 2]]) { m.position.set(0.75 - 0.95 * Math.cos(q), 1.5 + 2.2 * Math.sin(q), -5.0); m.scale.setScalar(Math.max(0.001, smooth(clamp((m.position.y - 0.6) / 0.8)))); } }
  crossed.visible = !!s.line;
  // bowls: food first, then water
  bowls.visible = !!s.bowls; const kf = s.bowls ? seg(t, s.bowls[0] + 0.1, s.bowls[0] + 0.95) : 0, kw = s.bowls ? (s.bowls[1] ? seg(t, s.bowls[1] + 0.1, s.bowls[1] + 0.8) : 1) : 0;
  const pf = !!s.bowls && s.bowls[0] > 0 && kf < 1, pw = !!s.bowls && s.bowls[1] > 0 && t > s.bowls[1] && kw < 1; kib.position.y = BW.y + 0.012 + 0.05 * (s.bowls && s.bowls[1] === 0 ? 1 : kf); kib.scale.setScalar(s.bowls && s.bowls[1] === 0 ? 1 : 0.35 + 0.65 * kf); kib.position.x = BW.f * (1 - kib.scale.x); kib.position.z = BW.z * (1 - kib.scale.x); kib.visible = kf > 0.02;
  wat.position.y = BW.y + 0.045 + 0.05 * kw; wat.visible = kw > 0.02;
  fall.forEach((m, i) => { const q = ((t * 2.6 + i / 40) % 1); m.visible = pf && t > s.bowls[0] + 0.04; m.position.set(BW.f + 0.05 * (hash(i) - 0.5) + 0.05 * (1 - q), 0.62 - 0.46 * q * q, BW.z + 0.05 * (hash(i * 3) - 0.5)); m.rotation.set(t * 9 + i, i, 0); });
  bagG.visible = !!s.bowls && s.bowls[0] > 0; if (bagG.visible) { const u = smooth(seg(t, s.bowls[0] + 0.85, s.bowls[0] + 1.15)); bagG.position.set(BW.f + 0.1 - 0.2 * u, 0.66 + 0.7 * u + 0.012 * Math.sin(t * 38) * (1 - u), BW.z - 0.02); bagG.rotation.set(0, 0, Math.PI - 0.35); bagG.position.y += 0.02; }
  jug.visible = !!s.bowls && s.bowls[1] > 0; if (jug.visible) { const a = 1.75 * smooth(seg(t, s.bowls[1] - 0.12, s.bowls[1] + 0.12)) - 1.2 * smooth(seg(t, s.bowls[1] + 0.78, s.bowls[1] + 1.0)); jug.position.set(BW.w + 0.3, 0.56 + 0.3 * smooth(seg(t, s.bowls[1] + 0.8, s.bowls[1] + 1.1)), BW.z); jug.rotation.z = a; }
  pourM.visible = pw; if (pw) { pourM.scale.y = 0.34; pourM.position.set(BW.w + 0.004 * Math.sin(t * 50), 0.37, BW.z); }
  // the living room
  leaf.rotation.y = s.open ? 1.75 : 0; if (s.knock) { let e = 0; for (const k of s.knock) e += spring(t, k, 11, 14); leaf.position.z = -3.29 + 0.03 * e; leaf.rotation.y = -0.02 * Math.abs(e); } else leaf.position.z = -3.29;
  win3.material.color.setScalar(lerp(1, 0.16, clamp(N * 1.4))); if (N > 0.3) win3.material.color.b *= 1.6;
  flames.forEach((m, i) => { const q = 0.75 + 0.35 * Math.sin(t * (9 + i) + i * 2); m.position.set(0.2 + (i - 3) * 0.085, 0.24 + 0.07 * q + (i % 2) * 0.03, -3.16); m.scale.set(0.6, 1.1 + 1.2 * q - 0.13 * Math.abs(i - 3), 0.5); });
  disL[0].intensity = s.set === 'live' ? (1.5 + 0.35 * Math.sin(t * 11) + 0.25 * Math.sin(t * 17 + 1)) * (0.7 + 0.8 * N) : 0; disL[0].color.set(0xff8a3a); disL[0].position.set(0.2, 0.5, -2.75); disL[1].intensity = s.set === 'street' && N > 0 ? 3.0 * N : 0; disL[1].color.set(0xffc070); disL[1].position.set(1.2, 1.7, -3.4);
  catBed.visible = !!s.bed; if (s.bed) catBed.position.set(s.bed[0], 0.02, s.bed[1]); nice.visible = !!s.nice; if (s.nice) nice.position.set(...s.nice);
  board.visible = !!s.board; if (s.board) { board.position.set(...s.board); board.rotation.z = 0.025 * Math.sin(t * 3); }
  easel.visible = !!s.easel; if (s.easel) { s.easel(t); easel.position.set(...s.ez); }
  phone.visible = !!s.phone; if (s.phone) { let e = 0; for (const k of s.chat) e += spring(t, k, 14, 13); phone.position.set(s.phone[0] + 0.0025 * e, s.phone[1] + 0.003 * Math.sin(t * 2.1), s.phone[2]); phone.rotation.set(-0.04, 0.05 * Math.sin(t * 1.4), -0.02 + 0.012 * e); drawChat(s.chat.map((k) => seg(t, k, k + 0.22))); }
  meter.visible = s.meter !== undefined; if (meter.visible) { const k = pop(t, s.meter - 0.1, 0.24); meter.scale.setScalar(Math.max(0.001, 0.88 * k)); meter.position.set(0, 1.83, Z0 + 0.06); needle.rotation.z = 1.2 - 1.2 * smooth(seg(t, 47.0, 47.25)) - 1.15 * smooth(seg(t, 47.5, 47.85)) + 0.07 * Math.sin(t * 23); }
  for (const k in TAGS) TAGS[k].m.visible = false; for (const [id, x, y, z, a, h, side] of s.tags ?? []) { const m = TAGS[id].m; if (t < a) continue; m.visible = true; const q = pop(t, a, 0.24) * (side ? 1 + 0.07 * Math.sin((t - a) * 9 + (side > 0 ? 0 : Math.PI)) : 1); m.scale.setScalar(Math.max(0.001, h * q)); m.position.set(x, y + 0.012 * Math.sin(t * 4 + x), z); m.rotation.z = (id === 'prop' ? -0.07 : side ? -0.03 * side : 0.05) + 0.02 * Math.sin(t * 5); }
  hearts.forEach((m, i) => { const h = s.hearts, q = h ? (t - h[3] - i * 0.13) : -1; m.visible = q > 0 && q < 1; if (!m.visible) return; const sd = i % 2 ? 1 : -1; m.position.set(h[0] + sd * (0.27 + 0.06 * hash(i * 3) + 0.05 * Math.sin(q * 7 + i)), h[1] - 0.12 + 0.6 * q, h[2] + 0.02 * (i % 3)); m.scale.setScalar(Math.max(0.01, backOut(clamp(q / 0.25)) * (1 - smooth(seg(q, 0.7, 1))) * (0.7 + 0.6 * hash(i)))); m.rotation.z = 0.25 * Math.sin(q * 6 + i); });
  zeds.forEach((m, i) => { const z = s.zz, q = z ? (t - z[3] - i * 0.3) : -1; m.visible = q > 0 && q < 1.2; if (!m.visible) return; m.position.set(z[0] - 0.12 * q + 0.03 * Math.sin(q * 6), z[1] + 0.42 * q, z[2]); m.scale.setScalar(Math.max(0.01, (0.4 + 0.7 * q) * (1 - smooth(seg(q, 0.95, 1.2))))); m.rotation.z = 0.2 * Math.sin(q * 5); });
  rain.forEach((m, i) => { m.visible = !!s.rain; if (!s.rain) return; const q = (t * (2.6 + hash(i)) + hash(i * 3)) % 1; m.position.set(GX - 1.1 + 2.2 * hash(i * 7) - 0.12 * q, 2.3 - 2.3 * q, -3.5 + 2.4 * hash(i * 11)); m.rotation.z = -0.06; });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.steam) { const k = (t * 1.3 + i / 12) % 1, sd = i % 2 ? 1 : -1; m.visible = true; m.position.set(s.steam[0] + sd * (0.24 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.6 * k); m.material.opacity = 0.8 * (1 - k); }
    if (s.knock) { const n = Math.floor(i / 3), q = (t - (s.knock[n] ?? 99)) / 0.4; if (q > 0 && q < 1) { m.visible = true; m.position.set(DX - 0.1 + (i % 3 - 1) * (0.1 + 0.35 * q), 1.3 + 0.1 * (i % 3) * q, -3.15); m.scale.setScalar(0.25 + 0.5 * q); m.material.opacity = 0.7 * (1 - q); } } });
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
  const E = SETS[s.set], N = nightAt(s, t), inn = s.set === 'live', dim = 1 - (inn ? 0.42 : 0.52) * N, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.copy(cDay.set(E.hemi[0]).lerp(cNight.set(inn ? 0xc8b0c8 : 0x8a98ff), N)); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim;
  scene.background.lerp(cNight.set(0x1a2048), N);
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * (1 - 0.85 * N); sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (1 - (inn ? 0.22 : 0.55) * N);
  SETS.street.g.children[0].material.color.setRGB(lerp(0.85, 0.12, N), lerp(0.85, 0.15, N), lerp(0.85, 0.32, N));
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
  if (s.knock) { let e = 0; for (const q of s.knock) e += 0.012 * spring(t, q, 9, 12); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set(['stole', 'cat', 'honestly', 'anything', 'wrong', 'noticed', 'three-legged', 'constantly', 'house', 'poor', 'neglected', 'nobody', 'food', 'water', 'eventually', 'every', 'attached', 'inside', 'first', 'warm', 'regular', 'attention', 'few', 'knocked', 'furious', 'belonged', 'demanded', 'immediately', 'explaining', "wasn't", 'stealing', 'threatened', 'entire', 'crossed', 'others', 'best', 'question', 'believe', 'far', 'protect', 'given', 'back', 'decided', 'situation', 'some']);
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
      const k = x.w === WORDS[0] ? 1 : seg(t, x.w[1] - 0.04, x.w[1] + 0.1), ww = cg.measureText(x.txt).width;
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

