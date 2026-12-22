// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95, HM = 1.1, HD = 1.28;      // head heights: standing, in the chair, the dentist
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const popIn = (t, a, step) => { const k = ((t - a) % step) / 0.2; return t < a ? 1 : 0.82 + 0.18 * backOut(clamp(k)); };
const MED = [19.5, 0.62];      // the side effects flip every 0.62 s
// the patient in the chair, and the dentist whose right arm is the 3D one
const me = (ps, id = 'me') => P(id, CHX, (tl, t) => ({ sit: true, arms: 'grip', ...R(ps, tl, t) }), Z0, -0.08);
const doc = (ps) => P('doc', DX, (tl, t) => ({ noL: true, glove: true, mask: true, arms: 'work', prop: 'dmirror', gaze: -0.8, gazeY: 0.5, ...R(ps, tl, t) }), -2.0);
const HOLD = { x: CHX + 0.135, y: 1.0, z: -1.875, ry: -0.5, rz: 0.05 };      // fingers in his mouth
const work = (o = {}) => (t) => ({ ...HOLD, x: HOLD.x + 0.006 * Math.sin(t * 5), y: HOLD.y + 0.006 * Math.sin(t * 7.3), ...R(o, 0, t) });
const LICK = 8.4;      // tongue strokes: radians per second
const tongueAt = (ps, x = -0.3, z = Z0) => P('tongue', x, ps, z);
const swells = (t) => 0.16 + 0.12 * Math.max(0, Math.sin(t * 9));

const SHOTS = [
  // ================= HOOK
  // "I accidentally licked my dentist's hand"
  S(0, 'op', null, mv([0.02, 1.26, 1.02], [0.06, 1.2, 0.8], [0.06, 1.08, Z0], 42, [0, 1.1, Z0]), [me({ eyes: 'bored', mouth: 'open', gaze: -0.3 }), doc((tl, t) => ({ expr: 'shock', gaze: t < 0.9 ? -0.9 : 0, gazeY: t < 0.9 ? 0.5 : 0 }))], { tight: true, hand: work(), lick: 1, scr: ['timer', () => 0] }),
  // "for THREE MINUTES…"  - the timer over their heads
  S(1.82, 'op', 'pull', mv([0.02, 1.42, 0.85], [0.07, 1.52, 1.2], [0.07, 1.42, -2.2], 47, [0.05, 1.2, Z0]), [me({ eyes: 'bored', mouth: 'open', gaze: -0.3 }), doc({ eyes: 'full0', gaze: 0, gazeY: 0 })], { tight: true, hand: work(), lick: 1, scr: ['timer', (t) => 180 * easeInOut(seg(t, 1.86, 2.62))] }),
  // "and didn't even realize it."
  S(3.2, 'op', 'push', on(CHX + 0.03, Z0, HM, 1.75, 1.25, 0.06, 36), [me((tl, t) => ({ eyes: t > 3.7 ? 'smug' : 'bored', mouth: 'open', gaze: 0 })), doc({ expr: 'shock' })], { hand: work(), lick: 1 }),
  // ================= BUILD
  // "So, today I went to the dentist"
  S(4.5, 'street', 'pull', mv([-0.5, 1.36, 1.6], [0.05, 1.5, 1.2], [-0.12, 1.4, -2.6], 51, [-0.3, 1.2, Z0], 0.004, [0.22, 1.42, -2.6]), [P('meW', (tl) => -1.05 + tl * 0.72, (tl, t) => ({ expr: 'grin', gaze: 0.8, walk: true, arms: 'down', bob: true }), Z0)]),
  // "to get a crown fixed."  - the royal tooth
  S(5.86, 'mouth', 'push', mv([CRX - 0.16, 0.95, -0.62], [CRX + 0.06, 0.78, -1.3], [CRX, 0.47, -2.72], 42, [CRX, 0.65, -2.55], 0.004), [], { crown: 5.95, stars: [CRX, 0.82, -2.45, 6.12] }),
  // "My mouth was completely numb,"
  S(6.76, 'op', 'pull', on(CHX, Z0, HM, 1.95, 1.4, 0.1, 36), [me((tl, t) => ({ eyes: t < 7.3 ? 'neutral' : 'bored', mouth: 'numb', gaze: 0.2 * Math.sin(t * 3), arms: t > 7.3 ? 'show' : 'grip', swell: 0.18 }))], { scr: ['xray', () => 0] }),
  // "and everything seemed normal."
  S(8.2, 'op', 'pull', mv([-0.08, 1.34, 1.05], [0.08, 1.26, 0.75], [0.06, 1.16, -2.0], 45, [0, 1.1, Z0]), [me({ eyes: 'neutral', mouth: 'open', arms: 'grip', gaze: -0.2 }), doc((tl, t) => ({ expr: 'laugh', gaze: -0.8 }))], { tight: true, hand: work(), scr: ['xray', () => 0] }),
  // "Until I noticed something weird."
  S(9.3, 'op', 'push', on(CHX + 0.02, Z0, HM, 1.7, 1.18, 0.05, 36), [me((tl, t) => ({ eyes: t < 9.95 ? 'full0' : 'confused', mouth: 'open', gaze: t < 9.95 ? -0.4 : 1.1, gazeY: t < 9.95 ? 0 : 0.8, sweat: t > 10.2 })), doc({ expr: 'neutral' })], { hand: work(), scr: ['xray', () => 0] }),
  // "There was this warm, meaty lump"
  S(10.84, 'mouth', 'push', mv([-0.02, 1.42, 1.25], [0.08, 1.3, 0.8], [0.06, 1.12, -2.1], 47, [0.1, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: t < 11.5 ? 'confused' : 'shock', gaze: 1, arms: 'mug', prop: 'torch' }), -0.34)], { lump: 1 }),
  // "against the inside of my cheek."
  S(12.56, 'mouth', 'push', mv([0.12, 1.32, 0.1], [0.3, 1.28, -0.4], [0.32, 1.2, -2.35], 45, [0.6, 1.2, -2.1], 0.004), [tongueAt((tl, t) => ({ expr: 'shock', gaze: 1, arms: 'poke' }), -0.06, -2.0)], { lump: 1.15 }),
  // "I had never felt anything like it before,"
  S(13.96, 'mouth', 'pull', mv([-0.1, 1.28, 0.75], [0.06, 1.22, 0.5], [0.05, 1.1, Z0], 44, [-0.2, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: 'confused', gaze: 1, gazeY: 0.2, arms: 'poke' }), (tl) => -0.24 + 0.12 * Math.max(0, Math.sin(tl * 7)))], { lump: 1, poke: (t) => Math.max(0, Math.sin((t - 13.96) * 7)) }),
  // "so naturally,"
  S(15.68, 'op', 'pull', on(CHX + 0.02, Z0, HM, 1.75, 1.35, 0.05, 36), [me((tl, t) => ({ eyes: 'shock', mouth: 'open', gaze: 0.8, sweat: true })), doc({ expr: 'neutral' })], { hand: work(), scr: ['xray', () => 0] }),
  // "I started panicking."  - all the alarms
  S(16.5, 'brain', 'zoom', mv([-0.1, 1.5, 1.2], [0.06, 1.42, 0.75], [0, 1.42, -2.2], 49, [0, 1.2, Z0]), [P('brain', (tl) => 0.05 + 0.34 * Math.sin(tl * 7), (tl, t) => ({ expr: 'scream', arms: 'up', walk: true, sweat: true }))], { alarm: true, shakeS: 0.8, scr: ['alarm', (t) => Math.floor(t * 7) % 2] }),
  // "I thought my cheek was swelling"
  S(17.6, 'op', 'pull', on(CHX + 0.06, Z0, HM, 1.95, 1.7, 0.06, 38), [me((tl, t) => ({ eyes: t > 18.3 ? 'shock' : 'confused', mouth: 'numb', gaze: 1, gazeY: 0.6, arms: 'grip', swell: 0.1 + 0.9 * smooth(seg(t, 18.0, 18.75)) }))], { scr: ['xray', () => 0] }),
  // "from the Novocaine."
  S(18.8, 'op', 'push', mv([-0.16, 1.2, 0.0], [-0.08, 1.16, -0.22], [-0.1, 1.08, -1.6], 42, [0.0, 1.12, -1.5], 0.006), [me((tl, t) => ({ eyes: 'shock', mouth: 'numb', gaze: 1, swell: 1, sweat: true }))], { syringe: 18.8 }),
  // "I've always had weird reactions to medication,"  - three small disasters
  S(19.5, 'bath', 'pull', mv([-0.1, 1.42, 0.62], [0.04, 1.38, 0.35], [0, 1.34, Z0], 45, [0, 1.2, Z0]), [0, 1, 2].map((k) => P('me' + (k + 1), 0, (tl, t) => ({ hide: flip(t, MED[0], MED[1], 3) !== k, pop: popIn(t, MED[0], MED[1]), expr: ['yuck', 'shock', 'awkward'][k], arms: ['down', 'shrug', 'cheeks'][k], gaze: 0, swell: 0 }), Z0)), { pills: true }),
  // "so I started poking it with my tongue,"
  S(21.34, 'mouth', 'push', mv([-0.04, 1.3, 0.95], [0.08, 1.24, 0.65], [0.06, 1.14, -2.1], 45, [0.1, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: 'squint', gaze: 1, arms: 'poke' }), (tl) => -0.24 + 0.2 * Math.max(0, Math.sin(tl * 9.5)))], { lump: 1, poke: (t) => Math.max(0, Math.sin((t - 21.34) * 9.5)) }),
  // "trying to figure out what was happening."  - meanwhile, outside
  S(23.08, 'op', 'pull', on(DX - 0.06, -2.0, HD, 2.1, 1.45, 0.08, 36), [me((tl, t) => ({ eyes: 'squint', mouth: 'open', gaze: 0.6 })), doc((tl, t) => ({ eyes: t < 23.75 ? 'full0' : 'shock', gaze: t < 23.75 ? -0.9 : 0, gazeY: t < 23.75 ? 0.9 : 0 }))], { hand: work(), lick: 1 }),
  // "I kept telling myself it couldn't possibly"
  S(24.44, 'brain', 'pull', mv([0.14, 1.52, 1.1], [-0.04, 1.46, 0.75], [0, 1.44, -2.2], 49, [0, 1.2, Z0]), [P('brain', 0, (tl, t) => ({ expr: 'laugh', arms: 'mug', prop: 'mug', gaze: 0 }))], { scr: ['calm', (t) => Math.round(t * 12) / 2] }),
  // "be something serious."
  S(26.04, 'brain', 'push', mv([-0.06, 1.44, 0.3], [0.02, 1.4, 0.0], [0, 1.4, -2.2], 46, [0, 1.2, Z0]), [P('brain', 0, (tl, t) => ({ expr: 'awkward', arms: 'mug', prop: 'mug', gaze: 0.9 * Math.sin(t * 8), sweat: true }))], { scr: ['serious', (t) => Math.round(30 * smooth(seg(t, 26.2, 26.9))) / 30] }),
  // "But no matter how much I investigated,"  - Detective Tongue
  S(27.0, 'mouth', 'pull', mv([-0.12, 1.4, 1.2], [0.08, 1.28, 0.85], [0.04, 1.14, -2.0], 47, [0, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: 'squint', gaze: 0.9, arms: 'mug', prop: 'mag', hat: 'det', badge: true }), (tl) => -0.44 + 0.12 * smooth(clamp(tl / 1.2)))], { lump: 1, clues: true }),
  // "that weird lump wasn't going away."
  S(28.8, 'mouth', 'push', mv([0.12, 1.34, 0.5], [0.22, 1.26, 0.2], [0.2, 1.18, -2.2], 45, [0.55, 1.2, -2.0], 0.005), [tongueAt((tl, t) => ({ expr: 'angry', gaze: 1, arms: 'cross', hat: 'det', badge: true }), -0.16, -1.84)], { lump: 1.1, tape: true, wiggle: true }),
  // "Then, suddenly,"
  S(30.72, 'mouth', 'pull', on(-0.22, Z0, HA, 1.95, 1.4, 0.08, 36), [tongueAt((tl, t) => ({ expr: t < 31.3 ? 'full0' : 'shock', gaze: 0.9, arms: 'down', hat: 'det', badge: true }), -0.22)], { lump: 1 }),
  // "it disappeared."
  S(31.8, 'mouth', 'zoom', mv([0.06, 1.32, 0.95], [0.08, 1.28, 0.72], [0.06, 1.14, -2.1], 46, [0.1, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: t < 32.1 ? 'shock' : 'confused', gaze: t < 32.5 ? 1 : 0, arms: t > 32.3 ? 'shrug' : 'poke', hat: 'det', badge: true }), -0.34)], { lump: (tl, t) => 1 - smooth(seg(t, 31.9, 32.06)), poof: 32.0 }),
  // "And that's when I realized"
  S(32.84, 'op', 'pull', mv([0.0, 1.3, 1.05], [0.06, 1.24, 0.85], [0.06, 1.12, Z0], 43, [0, 1.1, Z0]), [me((tl, t) => ({ eyes: t < 33.4 ? 'neutral' : 'full0', mouth: 'numb', gaze: 1, gazeY: 0 })), doc({ eyes: 'full0', gaze: 0, gazeY: 0 })], { tight: true, drip: true, hand: (t) => { const k = smooth(seg(t, 32.86, 33.35)); return { x: lerp(HOLD.x, 0.08, k), y: lerp(1.0, 1.2, k), z: lerp(HOLD.z, -1.8, k), ry: lerp(-0.5, 0, k), rz: lerp(0.05, -1.35, k) }; }, scr: ['xray', () => 0] }),
  // "what I'd been doing."
  S(33.8, 'op', 'push', on(CHX, Z0, HM + 0.02, 1.6, 1.12, 0.04, 36), [me((tl, t) => ({ eyes: 'shock', mouth: 'numb', gaze: 1.4 * (1 - seg(t, 34.1, 34.2)), blush: smooth(seg(t, 33.9, 34.5)), sweat: true }))]),
  // "I hadn't been touching a lump in my cheek."
  S(34.62, 'mouth', 'pull', mv([-0.02, 1.38, 1.0], [0.08, 1.3, 0.7], [0.06, 1.14, -2.1], 46, [0.1, 1.1, Z0]), [tongueAt((tl, t) => ({ expr: t < 35.5 ? 'squint' : 'confused', gaze: 1, arms: 'poke' }), (tl) => -0.24 + 0.2 * Math.max(0, Math.sin(tl * 9.5)))], { lump: 1, poke: (t) => Math.max(0, Math.sin((t - 34.62) * 9.5)), mood: 'flash', cross: 35.55 }),
  // "I'd been gently licking and stroking"  - the lights come on
  S(36.44, 'mouth', 'push', mv([-0.02, 1.32, 0.8], [0.12, 1.24, 0.45], [0.12, 1.14, -2.1], 45, [0.15, 1.15, Z0]), [tongueAt((tl, t) => ({ expr: t < 36.75 ? 'squint' : 'laugh', gaze: 1, arms: 'poke' }), (tl) => -0.16 + 0.07 * Math.sin(tl * 8), Z0 + 0.02)], { big: 1, stars: [0.62, 1.22, -1.75, 36.5] }),
  // "my DENTIST'S HAND"
  S(38.22, 'op', 'zoom', mv([0.03, 1.22, 0.42], [0.06, 1.2, 0.2], [0.06, 1.12, -1.75], 43, [0.06, 1.15, -1.75], 0.009), [me({ eyes: 'shock', mouth: 'numb', gaze: 1, blush: 0.6 }), doc({ expr: 'shock', gaze: -0.7 })], { tight: true, drip: true, hand: (t) => ({ x: 0.06, y: 1.13 + 0.006 * Math.sin(t * 9), z: -1.3, ry: 0, rz: -1.45 + 0.05 * Math.sin(t * 11) }) }),
  // "with my tongue for the last three minutes."
  S(39.14, 'op', 'pull', mv([0.04, 1.42, 0.9], [0.07, 1.5, 1.2], [0.07, 1.42, -2.2], 47, [0.05, 1.2, Z0]), [me((tl, t) => ({ eyes: 'full0', mouth: 'numb', gaze: 0, blush: 0.7 })), doc({ eyes: 'full0', gaze: 0, gazeY: 0 })], { tight: true, drip: true, hand: () => ({ x: 0.08, y: 1.2, z: -1.8, ry: 0, rz: -1.35 }), scr: ['timer', () => 180] }),
  // "Apparently, my numb mouth"
  S(40.86, 'brain', 'push', mv([-0.14, 1.5, 1.15], [0.04, 1.44, 0.75], [0, 1.44, -2.2], 49, [0, 1.2, Z0]), [P('brain', -0.05, (tl, t) => ({ expr: t < 41.6 ? 'tired' : 'yawn', arms: 'mug', prop: 'mug', gaze: 0 }))], { scr: ['aware', (t) => 1 - 0.3 * seg(t, 41.0, 42.1)] }),
  // "had completely destroyed my"
  S(42.2, 'brain', 'push', mv([0.1, 1.56, 0.1], [0.02, 1.62, -0.5], [0, 1.66, -3.3], 47, [0, 1.8, -3.2], 0.004), [P('brain', 0.95, { expr: 'shock', arms: 'cheeks', gaze: -1 }, -2.35)], { alarm: true, shakeS: 0.4, scr: ['aware', (t) => Math.round(100 * (0.7 * (1 - smooth(seg(t, 42.3, 43.2))))) / 100] }),
  // "situational awareness."
  S(43.36, 'brain', 'pull', mv([-0.04, 1.46, 0.5], [0.03, 1.5, 0.95], [0, 1.44, -2.2], 48, [0, 1.2, Z0]), [P('brain', 0, (tl, t) => ({ eyes: 'bored', mouth: 'numb', arms: 'shrug', gaze: 0 }))], { dead: true, smoke: true, scr: ['off', () => 0] }),
  // "The dentist didn't say a word,"  - silence
  S(44.46, 'op', 'pull', on(DX, -2.0, HD, 1.95, 1.35, 0.06, 36), [me({ eyes: 'full0', mouth: 'numb', gaze: 1, blush: 0.5 }), doc((tl, t) => ({ eyes: 'full0', gaze: 0, gazeY: 0, glove: true, prop: null }))], { drip: true, hand: (t) => ({ x: 0.1, y: 1.08, z: -1.82, ry: 0, rz: -1.35 }) }),
  // "so I only realized how embarrassing"
  S(45.72, 'desk', 'pull', mv([-1.3, 1.3, 1.25], [-0.85, 1.22, 0.85], [-1.15, 1.04, Z0], 46, [-1.0, 1.1, Z0], 0.005, [-0.75, 1.06, Z0]), [P('meW', (tl) => -1.5 + 0.75 * smooth(clamp(tl / 1.0)), (tl, t) => ({ eyes: t < 46.65 ? 'neutral' : 'full0', mouth: 'numb', walk: t < 46.7, arms: 'down', gaze: t < 46.65 ? 0.8 : 0, blush: 0.9 * smooth(seg(t, 46.7, 47.2)), swell: 0.1 }))]),
  // "it was afterward."
  S(47.12, 'desk', 'push', on(-0.75, Z0, HA, 1.7, 1.2, 0.05, 36), [P('meW', -0.75, (tl, t) => ({ expr: 'scream', arms: 'cheeks', blush: 1, sweat: true }))], { steam: [-0.75, 1.42, -1.96] }),
  // "When I saw her at checkout,"
  S(48.02, 'desk', 'pull', mv([0.06, 1.36, 1.2], [0.0, 1.28, 0.95], [0.02, 1.14, -2.1], 47, [0, 1.1, Z0]), [P('meW', (tl) => -0.62 + 0.2 * smooth(clamp(tl / 0.7)), (tl, t) => ({ expr: 'awkward', gaze: 1, arms: tl < 0.7 ? 'down' : 'wave', walk: tl < 0.7, blush: 0.55 })), P('doc', 0.6, { expr: 'neutral', gaze: -1, arms: 'hold' }, -2.72)]),
  // "I apologized"
  S(49.14, 'desk', 'push', on(-0.42, Z0, HA, 1.75, 1.35, 0.06, 36), [P('meW', -0.42, (tl, t) => ({ expr: 'sad', talk: true, gaze: 1, arms: 'clap', blush: 0.6, sweat: true }))]),
  // "and told her my brain had apparently mistaken her hand"
  S(50.02, 'brain', 'pull', mv([0.12, 1.56, 0.95], [-0.02, 1.52, 0.5], [0, 1.54, -2.4], 49, [0, 1.3, -2.2]), [P('brain', -0.35, (tl, t) => ({ expr: t < 51.0 ? 'squint' : 'shock', arms: 'point', gaze: 0.6, gazeY: -0.8 }))], { scr: ['scan', (t) => Math.round(30 * (0.5 + 0.5 * Math.sin(t * 5))) / 30] }),
  // "for a medical emergency."  - the big red button
  S(51.86, 'brain', 'zoom', mv([0.04, 1.42, 1.0], [0.1, 1.36, 0.7], [0.08, 1.3, -2.1], 48, [0.2, 1.1, Z0]), [P('brain', 0.05, (tl, t) => ({ expr: 'scream', arms: t < 52.02 ? 'raise' : 'slam', sweat: true }))], { alarm: true, slam: 52.06, scr: ['emerg', (t) => Math.floor(t * 7) % 2] }),
  // "But her response"
  S(53.0, 'desk', 'pull', mv([-0.02, 1.32, 1.2], [0.05, 1.26, 0.95], [0.04, 1.14, -2.1], 46, [0, 1.1, Z0]), [P('meW', -0.42, { expr: 'awkward', gaze: 1, arms: 'clap', blush: 0.5 }), P('doc', 0.6, (tl, t) => ({ expr: 'sly', gaze: -1, arms: 'hold', talk: false }), -2.72)]),
  // "somehow made everything even funnier."
  S(53.82, 'desk', 'push', on(0.6, -2.72, HD, 2.1, 1.55, 0.06, 36), [P('doc', 0.6, (tl, t) => ({ expr: t < 54.35 ? 'sly' : 'laugh', gaze: -0.5, arms: t < 54.35 ? 'hold' : 'cover', bob: t > 54.35 }), -2.72)]),
  // ================= EXPLANATION
  // "She told me she'd actually been bitten"
  S(55.3, 'desk', 'push', on(0.7, -2.72, HD + 0.02, 2.0, 1.72, -0.04, 38), [P('doc', 0.6, (tl, t) => ({ expr: 'awkward', gaze: 0.3, talk: true, arms: 'wave', band: 1 }), -2.72)], { fingers: 55.95 }),
  // "by three patients in the past few weeks,"
  S(56.6, 'op', 'pull', mv([-0.06, 1.5, 1.6], [0.06, 1.44, 1.3], [0.04, 1.4, -2.2], 49, [0, 1.2, -1.7]), [P('p1', -0.45, (tl, t) => ({ hide: t < 56.66, pop: 0.6 + 0.4 * pop(t, 56.66), eyes: 'angry', mouth: 'bite', arms: 'ears' }), -1.62), P('p2', 0.05, (tl, t) => ({ hide: t < 56.86, pop: 0.6 + 0.4 * pop(t, 56.86), eyes: 'squint', mouth: 'bite', arms: 'hold' }), -1.6), P('p3', 0.54, (tl, t) => ({ hide: t < 57.1, pop: 0.6 + 0.4 * pop(t, 57.1), eyes: 'grin', mouth: 'bite', arms: 'up' }), -1.62)], { tight: true, scr: ['bites', (t) => (t < 56.7 ? 0 : t < 56.9 ? 1 : t < 57.14 ? 2 : 3)] }),
  // "and one bite had even gotten infected."
  S(58.36, 'desk', 'push', mv([0.46, 1.38, 0.0], [0.56, 1.32, -0.4], [0.55, 1.2, -1.75], 44, [0.55, 1.24, -1.7], 0.01), [P('doc', 0.9, { expr: 'sad', gaze: -1, gazeY: 0.2, noL: true, arms: 'down' }, -2.72)], { sore: [0.4, 1.12, -1.7] }),
  // ================= PAYOFF
  // "So apparently,"
  S(60.18, 'desk', 'pull', mv([0.08, 1.34, 1.2], [0.03, 1.28, 0.95], [0.04, 1.14, -2.1], 46, [0, 1.1, Z0]), [P('meW', -0.42, (tl, t) => ({ expr: 'confused', gaze: 1, arms: 'eat', blush: 0.3 })), P('doc', 0.6, { expr: 'smug', gaze: -1, arms: 'shrug' }, -2.72)]),
  // "being licked by a confused raccoon"
  S(61.06, 'op', 'zoom', mv([-0.04, 1.24, 0.95], [0.05, 1.18, 0.7], [0.04, 1.1, Z0], 41, [-0.1, 1.1, Z0]), [me((tl, t) => ({ eyes: 'confused', mouth: 'open', gaze: Math.sin(t * 4) }), 'coon'), doc((tl, t) => ({ expr: 'laugh' }))], { tight: true, hand: work(), lick: 1, scr: ['coon', () => 0] }),
  // "was the better option."
  S(62.56, 'op', 'pull', mv([0.02, 1.48, 0.9], [0.07, 1.54, 1.2], [0.07, 1.46, -2.2], 47, [0.05, 1.2, Z0]), [me((tl, t) => ({ expr: 'grin', arms: 'grip' }), 'coon'), doc({ expr: 'smug', gaze: 0, gazeY: 0, mask: false, noL: false, prop: null, arms: 'guns' })], { tight: true, scr: ['rank', (t) => (t < 62.66 ? 0 : t < 62.95 ? 1 : 2)] }),
  // "Honestly, I don't think"
  S(63.6, 'bednight', 'pull', mv([-0.14, 1.46, 0.65], [0.04, 1.36, 0.1], [0, 1.1, -2.2], 45, [0, 1.1, -2.2]), [P('meP', 0, (tl, t) => ({ eyes: 'full0', mouth: 'full0', gaze: 0, arms: 'hold', blush: 0.35 }), -2.2)]),
  // "I'll ever recover from this appointment."  - one new message; the last move flies on into frame 1
  S(64.56, 'bednight', 'push', mv([0.0, 1.24, 0.1], [-0.02, 1.2, -0.2], [-0.03, 1.12, -1.2], 43, [0.05, 1.12, -1.1], 0.008), [P('meP', -0.21, (tl, t) => ({ expr: t < 65.7 ? 'awkward' : 'scream', gaze: 1, gazeY: 0.6, arms: 'down', blush: 0.7 }), -2.2)], { phone: [0.07, 1.15, -1.1, 64.72, 65.3] }),
];
export const total = 4000 / 60;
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
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  pills.forEach((m, i) => { const on = !!s.pills && flip(t, MED[0], MED[1], 3) === i; m.visible = on; if (on) m.scale.set(1, Math.max(0.02, backOut(seg(t, MED[0] + i * MED[1], MED[0] + i * MED[1] + 0.2))), 1); });
  if (s.scr) (s.set === 'brain' ? bigScr : wallScr).set(s.scr[0], Math.round(s.scr[1](t) * 1000) / 1000); else if (s.set === 'op') wallScr.set('xray', 0);
  // the alarm lamps
  { const k = s.alarm ? 0.5 + 0.5 * Math.sin(t * 22) : 0; beacons.forEach((m) => m.material.color.setRGB(0.35 + 3.2 * k, 0.05 + 0.1 * k, 0.08 + 0.1 * k)); disL.forEach((l, i) => { l.intensity = s.alarm ? 5 * k : 0; l.position.set(i ? 1.5 : -1.5, 2.1, -1.9); }); }
  btnCap.position.y = 0.84 - (s.slam && t > s.slam ? 0.075 * Math.exp(-(t - s.slam) * 2.5) + 0.015 : 0);
  // the dentist's arm
  { const h = s.hand && s.hand(t), v = !!h; glove.visible = elbow.visible = v; armSeg.forEach((m) => { m.visible = v; });
    if (v) { glove.position.set(h.x, h.y, h.z); glove.rotation.set(0, h.ry, h.rz); glove.updateMatrixWorld(); const sh = V(DX - 0.15, 0.985, -1.97), wr = glove.localToWorld(V(0.1, 0, 0)), el = sh.clone().lerp(wr, 0.5); el.y -= 0.16; el.x += 0.06; elbow.position.copy(el); bone(armSeg[0], sh, el); bone(armSeg[1], el, wr); }
    tng.visible = !!s.lick; if (s.lick) { const k = Math.sin(t * LICK); tng.position.set(CHX + 0.005, 0.985 + 0.012 * k, -1.93); tng.rotation.set(0.0, -0.62, 0.12 + 0.5 * k); tng.scale.set(1.12 + 0.12 * Math.cos(t * LICK), 1, 1); }
    drops.forEach((m, i) => { const on = v && (s.drip || s.lick); m.visible = false; if (!on) return; const q = (t * 1.1 + i / drops.length + hash(i)) % 1; m.visible = q < 0.85; const k = Math.max(0, q - 0.3); m.position.set(h.x + 0.09 * (hash(i * 3) - 0.6), h.y - 0.045 - 1.5 * k * k, h.z + 0.035 + 0.02 * hash(i * 5)); const z = Math.min(1, q / 0.25) * (0.7 + 0.8 * hash(i * 7)); m.scale.set(z, z * (1.2 + 2 * k), z); }); }
  // the lump, the glove it really was, and the detective's kit
  { const L = R(s.lump ?? 0, 0, t), pk = s.poke ? s.poke(t) : 0, w = s.wiggle ? 0.09 * Math.sin(t * 11) * Math.max(0, Math.sin(t * 2.6)) : 0; lump.visible = L > 0.01; const b = L * (1 + 0.035 * Math.sin(t * 5.2)); lump.scale.set(Math.max(0.01, b * (1 - 0.16 * pk)), Math.max(0.01, b * (1 + 0.1 * pk)), Math.max(0.01, b)); lump.position.set(LP.x + 0.07 * pk, LP.y, LP.z); lump.rotation.z = w + 0.05 * Math.sin(t * 23) * pk;
    bigHand.visible = !!s.big; if (s.big) { bigHand.scale.setScalar(4.9 * (0.9 + 0.1 * pop(t, s.at, 0.3))); bigHand.position.set(0.66, 1.2 + 0.015 * Math.sin(t * 8), -1.98); bigHand.rotation.set(0, -0.25, 0.06 * Math.sin(t * 8)); }
    clues.visible = !!s.clues; tape.visible = !!s.tape; crossM.visible = s.cross !== undefined && t >= s.cross; if (crossM.visible) crossM.scale.setScalar(1.7 - 0.7 * easeOut(seg(t, s.cross, s.cross + 0.14))); }
  royal.rotation.z = s.crown ? 0.2 * Math.sin((t - s.crown) * 12) * Math.exp(-(t - s.crown) * 0.8) - 0.12 : -0.12; royal.position.y = 0.62 + (s.crown ? 0.05 * Math.abs(Math.sin((t - s.crown) * 6)) : 0);
  syringe.visible = !!s.syringe; if (s.syringe) { const k = easeOut(seg(t, s.syringe, s.syringe + 0.3)); syringe.position.set(0.055, 1.13 + 0.35 * (1 - k), -1.32); syringe.rotation.set(0.12, -0.42 + 0.08 * Math.sin(t * 3), 0.42 + 0.03 * Math.sin(t * 9)); syringe.scale.setScalar(0.72); }
  sore.visible = !!s.sore; if (s.sore) { sore.position.set(...s.sore); sore.rotation.set(0, 0.12 * Math.sin(t * 1.8), 0.05 * Math.sin(t * 3)); soreTip.scale.setScalar(1 + 0.11 * Math.pow(Math.max(0, Math.sin(t * 9)), 2)); }
  phone.visible = !!s.phone; if (s.phone) { const [x, y, z, a, b] = s.phone; phone.position.set(x, y + 0.004 * Math.sin(t * 2.1) + 0.012 * spring(t, a, 9, 9), z); phone.rotation.set(-0.06, -0.1 + 0.04 * Math.sin(t * 1.4), -0.04); phScr.set(Math.round(30 * seg(t, a, a + 0.24)) / 30, Math.round(30 * seg(t, b, b + 0.24)) / 30); }
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.poof) { const q = t - s.poof; if (q > 0 && q < 0.55) { m.visible = true; const k = easeOut(q / 0.55), a = i * 0.5236; m.position.set(LP.x + Math.cos(a) * 0.5 * k, LP.y + Math.sin(a) * 0.45 * k, LP.z + 0.35); m.scale.setScalar(0.5 + 1.0 * k); m.material.opacity = 0.85 * (1 - k); } }
    if (s.steam) { const k = (t * 1.3 + i / 12) % 1, sd = i % 2 ? 1 : -1; m.visible = true; m.position.set(s.steam[0] + sd * (0.2 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.6 * k); m.material.opacity = 0.8 * (1 - k); }
    if (s.smoke) { const k = (t * 0.55 + i / 12) % 1; m.visible = true; m.position.set(-0.9 + (i % 4) * 0.6 + 0.06 * Math.sin(i * 2 + t * 2), 0.95 + k * 1.2, -2.7); m.scale.setScalar(0.5 + 1.1 * k); m.material.opacity = 0.17 * Math.sin(Math.PI * k); } });
  qMarks.forEach((m, i) => { const z = s.zzz !== undefined, st = (s.qs ?? s.zzz ?? 0) + i * 0.16; m.visible = s.qs !== undefined && t >= st; if (!m.visible) return; const a = Math.PI * (0.1 + 0.2 * i), k = pop(t, st, 0.28); m.position.set(-Math.cos(a) * 0.36, HA + 0.14 + Math.sin(a) * 0.27 + 0.012 * Math.sin(t * 5 + i), Z0 + 0.02); m.scale.setScalar(Math.max(0.001, k * 0.7)); m.rotation.z = 0.35 * Math.cos(a) + 0.12 * Math.sin(t * 6 + i * 2); void z; });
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
  const E = SETS[s.set], night = !!s.dead, dim = night ? 0.45 : 1, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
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
  if (s.slam !== undefined) { const e = 0.03 * spring(t, s.slam, 9, 9); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set(['accidentally', 'licked', 'three', 'minutes', 'realize', 'dentist', 'crown', 'numb', 'normal', 'weird', 'warm', 'meaty', 'lump', 'cheek', 'never', 'naturally', 'panicking', 'swelling', 'novocaine', 'reactions', 'poking', 'tongue', 'happening', 'myself', 'possibly', 'serious', 'investigated', 'away', 'suddenly', 'disappeared', 'realized', 'gently', 'licking', 'stroking', "dentist's", 'hand', 'destroyed', 'situational', 'awareness', 'word', 'embarrassing', 'checkout', 'apologized', 'brain', 'mistaken', 'medical', 'emergency', 'response', 'funnier', 'bitten', 'patients', 'weeks', 'bite', 'infected', 'confused', 'raccoon', 'better', 'honestly', 'recover', 'appointment']);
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

