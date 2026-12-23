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
const HD = 1.36, ZS = -1.5, ZT = -2.1;      // the duo's head centre; the line people stand on in the shop; on the street
const queue = (f) => [P('c1', 0.52, f(0), -2.62), P('c2', 0.94, f(1), -2.35), P('c3', -0.7, f(2), -2.5)];

const SHOTS = [
  // ================= HOOK
  // "My client locked me out"
  S(0, 'street', null, mv([-0.12, 1.34, 0.55], [0.03, 1.26, 0.12], [0, 1.12, ZT], 44, [0, 1.2, ZT]), [P('himWork', -0.6, (tl, t) => ({ expr: t < 0.55 ? 'shock' : 'scream', gaze: 1, arms: t < 0.55 ? 'give' : 'cheeks' }), ZT), P('boss', 0.6, (tl, t) => ({ expr: 'smug', gaze: -1, arms: 'hips' }), ZT)], { lock: 0.5 }),
  // "of the entire system"  - straight through the door
  S(0.94, 'shop', 'push', mv([-0.2, 1.6, 1.2], [0.06, 1.6, 0.5], [0.04, 1.62, -2.7], 50, [0, 1.5, -2.6]), [], { scr: 'happy' }),
  // "I had spent months building,"
  S(2.12, 'work', 'pull', mv([-0.18, 1.62, 1.6], [0.04, 1.62, 1.0], [0, 1.5, -2.6], 47, [0, 1.6, -2.6]), [P('himWork', -0.44, (tl, t) => ({ expr: 'grin', gaze: 1, arms: 'point', bob: true }), -2.4)], { board: (t) => board('plan', seg(t, 2.1, 3.15)) }),
  // "and he thought he had just"
  S(3.42, 'office', 'whip 1', mv([-0.16, 1.4, 0.6], [0.04, 1.32, 0.1], [0, 1.16, -2.4], 45, [0, 1.2, -2.6]), [P('boss', 0, (tl, t) => ({ expr: 'sly', gaze: 0.6 * Math.sin(t * 3), arms: 'clap' }), -2.68)], { hoard: [0, 0.78, -1.98, 1.2] }),
  // "saved himself a fortune."
  S(4.24, 'office', 'push', on(0, -2.68, HA + 0.04, 2.5, 1.85, 0.05, 38), [P('boss', 0, (tl, t) => ({ expr: 'laugh', gaze: 0, arms: 'up', bob: true }), -2.68)], { hoard: [0, 0.78, -1.98, 1.2], rain: 4.3 }),
  // ================= BUILD
  // "I had been hired to create"
  S(5.7, 'shop', 'pull', mv([-0.2, 1.5, 1.35], [0.05, 1.46, 0.9], [0, 1.34, ZS], 46, [0, 1.2, ZS]), [P('himWork', -0.5, { expr: 'grin', gaze: 1, arms: 'give', bob: true }, ZS), P('boss', 0.52, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true }, ZS)], { scr: 'happy', hired: [0, 1.98, -1.75, 6.2] }),
  // "and maintain a system"  - hands on the gears
  S(6.86, 'shop', 'push', mv([0.2, 1.3, 0.75], [0.08, 1.26, 0.25], [0.06, 1.2, -2.0], 46, [0, 1.15, -1.8]), [P('himWork', -0.28, (tl, t) => ({ expr: t < 7.5 ? 'happy' : 'grin', gaze: 1, arms: 'point', bob: true }), -1.72)], { scr: 'happy', fast: 1 }),
  // "for his business."
  S(7.86, 'street', 'pull', mv([-0.2, 1.75, 1.7], [0.04, 1.88, 2.15], [0, 1.86, -2.6], 50, [0, 1.5, -2.5]), [P('boss', 0, { expr: 'grin', gaze: 0, arms: 'up', bob: true }, -2.45), ...queue((i) => ({ expr: 'laugh', arms: ['up', 'clap', 'wave'][i], gaze: [-1, -1, 1][i], bob: true }))]),
  // "I put in countless hours"  - the clock spins, the mugs pile up
  S(8.64, 'work', 'whip -1', mv([1.15, 1.72, 1.15], [0.92, 1.7, 0.75], [0.92, 1.56, -2.4], 47, [0.7, 1.4, -2.3]), [P('himWork', 0.62, (tl, t) => ({ expr: t < 9.4 ? 'neutral' : 'tired', gaze: 0, gazeY: 1, arms: 'hold' }), -2.2)], { board: () => board('plan', 1), lap: [0.62, 0.74, -1.7], mugs: [0.18, 0.74, -1.6, 8.75], clock: [8.7, 10.2] }),
  // "making sure everything worked properly,"  - along the belt
  S(9.92, 'shop', 'push', mv([-0.3, 1.2, -0.35], [1.5, 1.3, 0.05], [0.05, 0.92, -2.12], 50, [0.8, 0.9, -2.12], 0.005, [1.6, 1.08, -2.12]), [P('himWork', (tl) => 0.75 + tl * 0.6, { expr: 'grin', gaze: -0.6, gazeY: 1, arms: 'read' }, -2.6)], { scr: 'happy', fast: 1 }),
  // "fixing problems,"
  S(11.64, 'shop', 'whip -1', mv([-0.3, 1.5, 1.15], [-0.06, 1.46, 0.75], [-0.02, 1.4, -2.4], 46, [0, 1.4, -2.4]), [P('himWork', -0.34, (tl, t) => ({ expr: 'full0', gaze: 1, arms: Math.sin(t * 22) > 0 ? 'point' : 'give', sweat: true }), -1.75)], { scr: 'worry', steam: [0.62, 2.2, -2.3], shakeS: 0.5, alarm: 1 }),
  // "and keeping things running."
  S(12.5, 'shop', 'push', mv([-0.1, 1.5, 1.75], [0.06, 1.46, 1.3], [0, 1.4, -1.7], 45, [0, 1.3, ZS]), [P('himWork', -0.36, (tl, t) => ({ expr: 'laugh', gaze: 0.4, arms: 'guns', bob: true }), ZS)], { scr: 'happy', fast: 1, running: [0.33, 1.2, -1.6, 12.98], stars: [0.36, 1.22, -1.7, 13.0] }),
  // "But when it came time to settle things,"
  S(13.46, 'office', 'pull', mv([-0.35, 1.48, 1.85], [-0.05, 1.42, 1.45], [-0.06, 1.2, -2.2], 46, [0, 1.2, -2.3]), [P('himWork', -0.5, (tl, t) => ({ expr: 'grin', gaze: 1, arms: 'give' }), -1.6), P('boss', 0.36, (tl, t) => ({ expr: t < 14.3 ? 'neutral' : 'full0', gaze: -1, arms: 'hold' }), -2.68)], { hoard: [0.55, 0.78, -2.05, 0.8], inv: [-0.09, 1.0, -1.56] }),
  // "the client suddenly became difficult."  - big beat
  S(15.2, 'office', 'zoom', on(0.3, -2.68, HA + 0.02, 1.95, 1.5, 0.05, 36, 0), [P('boss', 0.3, (tl, t) => ({ expr: t < 15.55 ? 'full0' : 'squint', gaze: -0.6, arms: t < 15.55 ? 'hold' : 'cross' }), -2.68)], { hoard: [0.55, 0.78, -2.05, 0.8] }),
  // "He started questioning my work,"
  S(16.82, 'shop', 'pull', mv([0.12, 1.46, 1.3], [-0.06, 1.42, 0.8], [0, 1.26, ZS], 45, [0, 1.2, ZS]), [P('boss', 0.5, (tl, t) => ({ expr: 'angry', gaze: -1, arms: Math.sin(t * 9) > -0.2 ? 'point' : 'hips', talk: true }), ZS), P('himWork', -0.5, (tl, t) => ({ expr: 'confused', gaze: 1, arms: 'shrug' }), ZS)], { scr: 'sad', qs: 17.2 }),
  // "delaying payments,"  - pay day keeps moving
  S(18.22, 'office', 'push', mv([-0.05, 1.3, 0.3], [0.03, 1.24, 0.02], [0, 1.17, -1.95], 47, [0, 1.17, -1.95], 0.004), [], { cal: [18.3, 0.24, 5] }),
  // "and acting as though I was no longer needed."
  S(19.24, 'street', 'pull', mv([0.2, 1.42, 1.5], [-0.03, 1.36, 1.1], [0, 1.14, ZT], 46, [0, 1.1, ZT]), [P('himWork', -0.4, (tl, t) => ({ expr: t < 20.2 ? 'full0' : 'sad', gaze: t < 20.2 ? 0 : 0.6, arms: 'down' }), -2.18, (tl) => 0.2 + 1.1 * Math.max(0, 1 - tl / 0.4) ** 2), P('boss', 0.55, (tl, t) => ({ expr: 'smug', gaze: t < 20.2 ? -1 : 0.4, arms: 'clap' }), ZT)], { bin: [-0.4, 0, -1.98, 19.66] }),
  // "Eventually, he removed my access."
  S(21.02, 'shop', 'push', mv([-0.12, 1.74, 0.1], [0.02, 1.69, -0.22], [0, 1.6, -2.48], 47, [0, 1.68, -2.48], 0.003), [], { access: [21.1, 22.0, 22.32] }),
  // "He clearly believed that once he changed"
  S(23.08, 'office', 'pull', mv([-0.2, 1.45, 0.45], [0.05, 1.36, 0.0], [0, 1.16, -2.3], 44, [0, 1.2, -2.6]), [P('boss', 0, (tl, t) => ({ expr: t < 23.9 ? 'smug' : 'sly', gaze: 0, gazeY: 1, arms: 'hold', bob: true }), -2.68)], { lap: [0, 0.78, -2.2], hoard: [0.62, 0.78, -2.05, 0.7] }),
  // "the passwords,"
  S(24.6, 'shop', 'push', mv([0.1, 1.74, 0.05], [-0.02, 1.69, -0.22], [0, 1.6, -2.48], 47, [0, 1.68, -2.48], 0.003), [], { pwd: [24.55, 25.0, 25.02] }),
  // "I would have no choice but to walk away."
  S(25.44, 'street', 'pull', mv([-0.35, 1.4, 1.2], [-0.95, 1.34, 0.85], [-0.3, 1.14, ZT], 46, [-0.6, 1.1, ZT], 0.006, [-1.0, 1.14, ZT]), [P('himWork', (tl) => -0.15 - tl * 0.55, { expr: 'sad', gaze: -1, walk: true, arms: 'down' }, ZT)], { lock: -1 }),
  // "What he didn't seem to understand"
  S(27.1, 'shop', 'whip 1', mv([0.2, 1.52, 1.5], [0.02, 1.5, 1.0], [0.04, 1.4, -1.9], 46, [0.1, 1.2, ZS]), [P('boss', 0.36, (tl, t) => ({ expr: t < 28.3 ? 'smug' : 'confused', gaze: t < 28.3 ? 0 : -1, arms: t < 28.3 ? 'cross' : 'eat' }), ZS)], { scr: 'worry', sparks: 1 }),
  // "was how much of his business depended"
  S(28.94, 'map', 'pull', mv([-0.22, 1.6, 0.35], [0.03, 1.56, 0.95], [0, 1.27, -2.6], 47, [0, 1.5, -2.5]), [], { nodes: [29.3, 29.5, 29.72, 29.92, 30.1, 30.28] }),
  // "on the system I had built."
  S(30.84, 'map', 'push', mv([0.16, 1.44, 0.85], [-0.02, 1.4, 0.45], [0, 1.24, -2.0], 47, [0, 1.3, -1.7]), [P('himWork', 0, (tl, t) => ({ expr: 'smug', gaze: 0, arms: 'cross' }), -1.9, -0.3)], { nodes: [0, 0, 0, 0, 0, 0] }),
  // "I decided not to get into a pointless argument."
  S(31.78, 'street', 'pull', mv([0.15, 1.42, 1.1], [-0.05, 1.36, 0.6], [0, 1.18, ZT], 45, [0, 1.2, ZT]), [P('boss', 0.52, (tl, t) => ({ expr: 'scream', gaze: -1, arms: t % 0.5 < 0.25 ? 'fists' : 'up', talk: true }), ZT), P('himWork', -0.52, (tl, t) => ({ expr: t < 33.0 ? 'bored' : 'smug', gaze: t < 33.0 ? 1 : -0.3, arms: t < 33.0 ? 'down' : 'wave' }), ZT)], { lock: -1, steam: [0.52, 1.4, ZT - 0.02] }),
  // ================= EXPLANATION
  // "Instead, I kept records of the work I had completed"
  S(33.84, 'work', 'push', mv([-0.25, 1.7, 1.3], [0.0, 1.68, 0.65], [0.0, 1.54, -3.3], 47, [0, 1.8, -3.2]), [P('himWork', -0.5, (tl, t) => ({ expr: 'sly', gaze: 1, arms: 'point' }), -2.6)], { board: (t) => board('done', seg(t, 34.3, 35.7)) }),
  // "and the payments that were still outstanding."
  S(35.98, 'work', 'push', mv([-0.06, 1.78, 0.6], [0.02, 1.8, 0.2], [0, 1.74, -3.3], 47, [0, 1.86, -3.3], 0.003), [], { board: (t) => board('owed', seg(t, 36.24, 36.4), seg(t, 36.52, 36.68), seg(t, 36.88, 37.04)) }),
  // "I pursued the dispute"  - she takes the case
  S(37.84, 'law', 'pull', mv([-0.3, 1.62, 1.35], [0.0, 1.56, 0.9], [0, 1.36, -2.0], 47, [0, 1.3, -2.1]), [P('herSuit', 0.42, (tl, t) => ({ expr: t < 38.5 ? 'neutral' : 'smug', gaze: -1, arms: 'read' }), -2.15), P('himWork', -0.44, { expr: 'grin', gaze: 1, arms: 'give' }, -2.15)], { files: [0.0, 0.74, -1.78, 37.9] }),
  // "through the proper channels"  - stamped
  S(38.98, 'law', 'push', mv([-0.02, 1.42, -0.88], [-0.04, 1.36, -1.0], [-0.05, 0.76, -1.45], 44, [-0.05, 0.76, -1.45], 0.003), [], { stamp: 39.42 }),
  // "rather than risking damage to his business."
  S(39.98, 'law', 'pull', on(0.42, -2.15, HD, 2.15, 1.65, 0.08, 38), [P('herSuit', 0.42, (tl, t) => ({ expr: t < 40.7 ? 'judge' : 'grin', gaze: -0.4, arms: t < 40.7 ? 'cross' : 'idea' }), -2.15), P('himWork', -0.44, { expr: 'smug', gaze: 1, arms: 'clap' }, -2.3)]),
  // ================= PAYOFF
  // "The client had wanted to get rid of me without paying."
  S(41.5, 'office', 'whip 1', mv([-0.2, 1.42, 0.7], [0.05, 1.34, 0.1], [0, 1.14, -2.4], 46, [0, 1.2, -2.6]), [P('boss', 0, (tl, t) => ({ expr: 'laugh', gaze: 0, arms: Math.floor(t * 3.4) % 2 ? 'dance' : 'up', bob: true }), -2.68, (tl) => 0.05 * Math.abs(Math.sin(tl * 9)))], { hoard: [0, 0.78, -1.98, 1.35], rain: 41.6 }),
  // "Instead, he created"
  S(43.62, 'shop', 'push', mv([-0.15, 1.52, 1.4], [0.04, 1.5, 0.95], [0.04, 1.42, -2.0], 46, [0, 1.3, ZS]), [P('boss', 0.36, (tl, t) => ({ expr: 'shock', gaze: -1, arms: 'cheeks', sweat: true }), ZS)], { scr: 'alarm', alarm: 1, steam: [0.0, 2.6, -2.4], shakeS: 0.8, fast: 2 }),
  // "a much bigger problem"  - big beat
  S(44.62, 'shop', 'zoom', mv([0.1, 1.5, 1.2], [-0.02, 1.42, 0.85], [0, 1.18, ZS], 47, [0, 1.1, ZS]), [P('boss', 0, (tl, t) => ({ expr: 'scream', gaze: 0, arms: 'up', sweat: true }), ZS - 0.1)], { scr: 'alarm', alarm: 1, steam: [0.0, 2.6, -2.4], shakeS: 0.6, fast: 3, flood: [44.5, 0, ZS - 0.32, 0.92, 1.0, 0.5, 0.0035, 0.36] }),
  // "for himself."
  S(45.54, 'street', 'pull', mv([0.15, 1.6, 1.1], [-0.02, 1.62, 1.6], [0, 1.56, -2.5], 50, [0, 1.5, -2.5]), [P('himWork', -0.44, (tl, t) => ({ expr: 'shock', gaze: -1, arms: 'down' }), ZT), P('herSuit', 0.44, (tl, t) => ({ expr: 'judge', gaze: 1, arms: 'cross' }), ZT)], { lock: -1, full: 1, flood: [43.4, 0, -2.75, 0.5, 1.0, 0.25] }),
  // "Would you have handled the situation differently?"
  S(46.5, 'street', 'push', mv([-0.12, 1.5, 0.75], [0.03, 1.4, 0.2], [0, 1.3, ZT], 45, [0, 1.3, ZT]), [P('himWork', -0.44, (tl, t) => ({ expr: t < 47.3 ? 'grin' : 'smug', gaze: 0, arms: t < 47.3 ? 'give' : 'shrug', talk: t < 47.98 })), P('herSuit', 0.44, (tl, t) => ({ expr: t < 47.3 ? 'neutral' : 'smug', gaze: 0, arms: 'cross' }))].map((c) => { c[2] = ZT; return c; }), { lock: -1, full: 1, flood: [43.4, 0, -2.75, 0.5, 1.0, 0.25] }),
];
export const total = 48.8;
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
  disL.forEach((l) => { l.intensity = 0; });
  if (s.set === 'shop') {
    const fast = s.fast ?? 0.6; belt(t, 0.45 + 0.35 * fast); gears.forEach((g) => { g.rotation.z = g.userData.v * t * (1.2 + 1.6 * fast) + (s.scr === 'worry' ? 0.12 * Math.sin(t * 40) : 0); });
    if (s.access) screen('access', seg(t, s.access[0], s.access[1]), t >= s.access[2] ? Math.max(0.03, seg(t, s.access[2], s.access[2] + 0.12)) : 0);
    else if (s.pwd) screen('pwd', seg(t, s.pwd[0], s.pwd[1]), seg(t, s.pwd[2], s.pwd[2] + 0.16));
    else screen(s.scr, s.scr === 'alarm' ? (Math.sin(t * 16) > 0 ? 1 : 0) : 0);
    const red = s.scr === 'alarm' || s.alarm, b = 0.5 + 0.5 * Math.sin(t * 16); lampM.forEach((m, i) => { const on = Math.sin(t * 6 - i * 1.1) > -0.2; if (red) m.color.setRGB(on ? 2 : 0.5, 0.1, 0.08); else if (s.scr === 'worry' || s.scr === 'sad') m.color.setRGB(on ? 1.7 : 0.4, on ? 1.1 : 0.25, 0.1); else m.color.setRGB(0.1, on ? 1.5 : 0.4, 0.3); });
    beacon.material.color.setRGB(red ? 0.6 + 2 * b : 0.35, 0.06, 0.06); if (red) { disL[0].color.set(0xff3020); disL[0].intensity = 1.0 + 3.2 * b; disL[0].position.set(0.6, 2.4, -1.9); }
  }
  winM.forEach((m) => { m.material.map = winT[s.full ? 1 : 0]; }); doorIn.visible = !!s.full;
  if (s.lock !== undefined) { const k = s.lock < 0 ? 1 : smooth(seg(t, s.lock - 0.1, s.lock)), j = s.lock > 0 ? spring(t, s.lock, 9, 10) : 0; padlock(k, 0, (s.full ? 0.98 : 1.14) + 0.03 * j, -2.96, s.full ? 0.9 : 1.25); lockG.rotation.z = 0.12 * j; }
  if (s.board) s.board(t);
  if (s.hoard) { const [x, y, z, k] = s.hoard; show('hoard', x, y, z, k); }
  if (s.cal) { const [a, d, n] = s.cal, i = flip(t, a, d, n), q = clamp((t - a - i * d) / 0.14); drawCal(i); show('cal', 0, 1.17, -1.95, 1); calG.rotation.x = -0.14 * (1 - q); calG.position.y = 1.17 + 0.02 * Math.sin(q * Math.PI); }
  if (s.inv) show('inv', s.inv[0], s.inv[1] + 0.02 * Math.sin(t * 5), s.inv[2], 1, -0.12, 0.08 * Math.sin(t * 4) - 0.06);
  if (s.lap) show('lap', ...s.lap, 1);
  if (s.mugs) { const [x, y, z, a] = s.mugs; show('mugs', x, y, z, 1); DYN.mugs.children.forEach((m, i) => { const k = seg(t, a + i * 0.26, a + i * 0.26 + 0.18); m.visible = k > 0; m.scale.setScalar(Math.max(0.01, backOut(k))); }); }
  { const k = s.clock ? easeInOut(seg(t, s.clock[0], s.clock[1])) : 0.3, m = 7 * k; hMin.rotation.z = -m * Math.PI * 2; hHour.rotation.z = -(8 + m) / 12 * Math.PI * 2; }
  for (const n of ['hired', 'running']) if (s[n]) { const [x, y, z, a] = s[n], k = pop(t, a, 0.26); if (t >= a) show(n, x, y + 0.012 * Math.sin(t * 3), z, Math.max(0.01, k), 0.06 * Math.sin(t * 2), -0.05); }
  if (s.bin) { const [x, y, z, a] = s.bin, j = spring(t, a, 9, 12); show('bin', x, y, z, 1); DYN.bin.scale.set(1.35 * (1 + 0.06 * j), 1.2 * (1 - 0.1 * j), 1.1); }
  if (s.files) { const [x, y, z, a] = s.files; show('files', x, y, z, 1); DYN.files.children.forEach((m, i) => { const q = clamp((t - a - i * 0.075) / 0.2); m.visible = q > 0; m.position.y = 0.02 + i * 0.043 + 0.7 * (1 - q) ** 2; }); }
  { const k = s.stamp; cfM.material.map = cfT[k !== undefined ? (t >= k ? 1 : 0) : (t > 39.4 ? 1 : 0)]; if (k !== undefined) { const h = t < k ? 0.34 * (1 - easeOut(seg(t, k - 0.32, k)) ** 3) : 0.55 * smooth(seg(t, k + 0.1, k + 0.4)); show('stamp', CF.x, CF.y + 0.003 + h, CF.z + 0.065 - 0.06 * smooth(seg(t, k + 0.1, k + 0.4)), 1.0, 0.16); } }
  if (s.set === 'map') mapNodes(t, s.nodes);
  floodD.vis(false); mound.visible = false; if (s.flood) flood(t, ...s.flood);
  cashRain.forEach((m, i) => { const q = s.rain !== undefined ? t - s.rain - 0.5 * hash(i * 3) : -1; m.visible = q > 0; if (q <= 0) return; const p = (q * (0.5 + 0.25 * hash(i)) + 0.0) % 1.15; m.position.set((hash(i * 7) - 0.5) * 2.4 + 0.08 * Math.sin(q * 5 + i), 2.75 - p * 2.3, -2.95 + 1.35 * hash(i * 11)); m.rotation.set(q * 4 + i, q * 3 + i * 2, i); });
  confetti.forEach((m) => { m.visible = false; });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false; if (s.steam) { const k = (t * 1.3 + i / 12) % 1, sd = i % 2 ? 1 : -1; m.visible = true; m.position.set(s.steam[0] + sd * (0.2 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.7 * k); m.material.opacity = 0.8 * (1 - k); } });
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
const KEYWORDS = new Set('client locked system months building thought fortune hired maintain business countless hours everything worked fixing problems running settle suddenly difficult questioning delaying payments acting needed removed access believed passwords choice walk understand depended built argument records completed outstanding dispute proper channels damage paying bigger problem handled differently'.split(' '));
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

