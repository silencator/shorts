// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value. act(t) shows the props of the shot.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = [];      // "100" + "pounds" is shown as "£100"
for (const w of RAW) { if (/^pounds/.test(w[0]) && WORDS.at(-1)?.[0] === '100') { const p = WORDS.at(-1); p[0] = '\u00a3100'; p[2] = w[2]; } else WORDS.push([w[0], w[1], w[2], 'n']); }
const pop = (t, at, d = 0.22) => (t < at ? 0 : backOut(seg(t, at, at + d)));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const D = (id, x, ps, z = -2.75, y = -0.12) => [id, x, z, ps, y];      // sitting at the family table
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const num = (name, t, at, x, y, z, s = 1, ry = 0) => show(name, x, y + 0.012 * Math.sin(t * 2.3), z, s * pop(t, at, 0.26), ry + 0.05 * Math.sin(t * 1.6));
const mix2 = (A, B, k) => A.map((r, i) => r.map((v, j) => lerp(v, B[i][j], k)));      // blend two arm poses
const DN = [14, 5], talk = true, bob = true;
// the £100 note in someone's hand
const heldNote = (x, z, arms, side, s = 1, rz = 0, dx = 0, dy = 0.03, y = 0) => { const [hx, hy] = duoHand(arms, side); show('note', x + hx + dx * s, y + hy + dy, z + 0.07, s, 0, rz); };
const jump = (t, a, h = 0.16, d = 0.36) => { const q = seg(t, a, a + d); return 4 * h * q * (1 - q); };
const HOLD = [[60, 97], DN], REACH = [DN, [56, 100]], TUG = [[98, 168], DN];      // her offer, his reach, her "no"

const SHOTS = [
  // ================= HOOK
  // "My family refused to invest"  - she has it, he wants it, she takes it back
  S(0, 'home', null, mv([0, 1.13, 1.95], [0.03, 1.2, 2.35], [0, 1.02, -1.2], 42, [0, 0.95, -1.15]), [P('him', -0.46, (tl, t) => ({ expr: t < 0.6 ? 'grin' : 'shock', gaze: 0.8, gazeY: t < 0.6 ? 0.4 : -0.3, arms: t < 0.7 ? REACH : mix2(REACH, [DN, [40, 60]], smooth(seg(t, 0.7, 0.95))) }), -1.2), P('her', 0.46, (tl, t) => ({ expr: t < 0.5 ? 'grin' : 'judge', gaze: -0.7, gazeY: 0.2, arms: mix2(HOLD, TUG, easeOut(seg(t, 0.46, 0.72))) }), -1.2), D('unc', -0.92, { expr: 'bored', gaze: 0.6, arms: 'cross' }), D('gra', 0.98, { expr: 'squint', gaze: -0.6, arms: 'cross' })], { free: true, act: (t) => { const k = easeOut(seg(t, 0.46, 0.72)); heldNote(0.46, -1.2, mix2(HOLD, TUG, k), -1, 1.45 - 0.35 * k, -0.06 + 0.3 * k + 0.05 * Math.sin(t * 9), -0.13 * (1 - k) - 0.1 * k, 0.03 + 0.09 * k); } }),
  // "just £100 in my business."
  S(1.5, 'home', 'pull', mv([-0.12, 1.4, 1.95], [0.06, 1.34, 1.6], [0, 1.18, -1.9], 48, [0, 1.1, -1.6]), [P('him', -0.44, (tl, t) => ({ expr: t < 2.7 ? 'awkward' : 'sad', gaze: 0.5, arms: 'give', talk: t < 2.7 }), -1.15), D('aun', 0.1, { expr: 'bored', gaze: -0.4, arms: 'cross' }), D('unc', 0.6, (tl, t) => ({ expr: 'smug', gaze: -0.5, arms: 'cross' })), D('gra', 1.1, { expr: 'squint', gaze: -0.6, arms: 'cross' })], { act: (t) => { num('n100', t, 1.66, 0.3, 1.66, -2.0, 0.95); } }),
  // "Years later, they suddenly"  - look at it now
  S(3.4, 'st', 'zoom', mv([0.0, 0.75, 1.9], [0.1, 1.15, 3.4], [0, 2.0, -2.6], 56, [0, 1.2, -1.8], 0.004, [0, 2.2, -2.6]), [P('himBoss', 0, (tl, t) => ({ expr: 'grin', arms: 'hips', bob }), -1.5)], { act: (t) => { biz(t, 'hq'); falling(t, 2.2, { n: 40, w: 5, h: 5, z: -1.6 }); } }),
  // "wanted a piece"  - in they run
  S(4.86, 'off', 'whip 1', mv([0.16, 1.32, 2.2], [-0.03, 1.26, 1.85], [0, 1.12, -1.9], 48, [0, 1.1, -1.7]), [P('herCoat', (tl, t) => 0.56 + 1.5 * (1 - easeOut(seg(t, 4.72, 5.16))), (tl, t) => ({ expr: 'happy', gaze: -0.7, arms: t < 5.3 ? 'up' : 'take', walk: t < 5.12, bob: t > 5.12 }), -1.5), P('uncR', (tl, t) => -0.6 - 1.5 * (1 - easeOut(seg(t, 4.8, 5.26))), (tl, t) => ({ expr: 'grin', gaze: 0.7, arms: t < 5.3 ? 'up' : 'give', walk: t < 5.2, bob: t > 5.2 }), -1.55), P('aunR', (tl, t) => 1.02 + 1.6 * (1 - easeOut(seg(t, 4.9, 5.36))), { expr: 'laugh', gaze: -0.7, arms: 'up' }, -2.3), P('graR', (tl, t) => -1.06 - 1.6 * (1 - easeOut(seg(t, 4.95, 5.4))), { expr: 'grin', gaze: 0.7, arms: 'up' }, -2.3)], { free: true, act: (t) => pie(t, 0, 1.16, -1.95, 0.72) }),
  // "of my success."  - slice by slice
  S(5.56, 'off', 'push', mv([0.05, 1.24, 1.8], [-0.03, 1.22, 1.45], [0, 1.14, -1.95], 46, [0, 1.15, -1.8]), [P('herCoat', 0.74, { expr: 'sly', gaze: -0.8, arms: 'take', bob }, -2.1), P('uncR', -0.76, { expr: 'laugh', gaze: 0.8, arms: 'give', bob }, -2.1)], { free: true, act: (t) => pie(t, 0, 1.1, -1.75, 0.74, [0.1 * easeOut(seg(t, 6.14, 6.36)), 0.4 * easeOut(seg(t, 5.72, 5.95)), 0.4 * easeOut(seg(t, 5.92, 6.15)), 0.1 * easeOut(seg(t, 6.3, 6.5)), 0, 0, 0, 0]) }),
  // ================= BUILD
  // "When I first started building my business,"
  S(6.72, 'gar', 'pull', mv([-0.3, 1.25, 1.35], [0.06, 1.3, 1.0], [0.0, 1.04, -1.7], 45, [0, 1.1, -1.6]), [P('him', -0.36, (tl, t) => { const q = Math.abs(Math.sin((t - 6.72) * 7.2)); return { expr: 'grin', gaze: 0.8, gazeY: 0.6, arms: [DN, [40 + 46 * q, 70 + 74 * q]], prop: 'hammer' }; }, -1.45)], { act: (t) => { stall(t, 0.52, -2.2, [1, 1, 0, 0, 0]); show('plan', -1.0, 1.72, -3.2, 0.9, 0.12); } }),
  // "I wasn't asking anyone"
  S(8.36, 'gar', 'push', on(-0.05, -1.5, HA - 0.02, 2.3, 1.85, 0.1, 37), [P('him', -0.05, (tl, t) => ({ expr: 'awkward', gaze: 0, talk, arms: t < 8.8 ? 'shrug' : [[50, 150 + 12 * Math.sin(t * 13)], [50, 150 - 12 * Math.sin(t * 13)]] }), -1.5)], { act: (t) => stall(t, 0.75, -2.55, [1, 1, 0, 0, 0]) }),
  // "for thousands of pounds."  - not this much
  S(9.4, 'gar', 'pull', mv([0.14, 1.36, 1.8], [-0.04, 1.28, 1.4], [0, 1.06, -1.8], 47, [0, 1.0, -1.6]), [P('him', -0.4, (tl, t) => ({ expr: t < 10.0 ? 'shock' : 'squint', gaze: 0.7, gazeY: 0.5, arms: t < 10.0 ? 'cheeks' : 'cross' }), -1.75)], { act: (t) => { show('cash', 0.36, 0, -1.6, 2.1 * pop(t, 9.36, 0.3)); num('nthou', t, 9.62, 0, 1.88, -1.7, 0.86); if (t > 10.08) num('nx', t, 10.08, 0.36, 0.72, -1.05, 0.9); } }),
  // "I approached my relatives"  - with a plan under his arm
  S(10.58, 'home', 'pull', mv([-0.2, 1.36, 2.3], [0.05, 1.34, 2.0], [0.02, 1.08, -1.9], 48, [0, 1.1, -1.7]), [P('him', (tl, t) => lerp(-1.4, -0.52, easeOut(seg(t, 10.5, 11.2))), (tl, t) => ({ expr: 'grin', gaze: 0.7, arms: t < 11.3 ? 'wave' : 'give', walk: t < 11.15, talk: t > 11.3 }), -1.2), D('her', 0.1, (tl, t) => ({ expr: t < 11.4 ? 'neutral' : 'judge', gaze: -0.6, arms: 'cross' })), D('unc', 0.6, { expr: 'confused', gaze: -0.6, arms: 'hold' }), D('gra', 1.04, { expr: 'squint', gaze: -0.6, arms: 'down' })], { free: true }),
  // "and asked whether they would be willing"  - the pitch
  S(11.92, 'home', 'push', mv([0.12, 1.3, 2.1], [-0.03, 1.26, 1.8], [0.02, 1.08, -1.2], 44, [0, 1.1, -1.2]), [P('him', -0.38, (tl, t) => ({ expr: 'happy', gaze: t % 1 < 0.6 ? 0.6 : 0, talk, arms: 'point', bob }), -1.15)], { free: true, act: () => show('easel', 0.33, 0, -1.25, 0.8, -0.12) }),
  // "to invest a small amount to help me get started."  - the empty jar
  S(12.84, 'home', 'push', mv([-0.16, 1.3, 0.45], [0.1, 1.2, 0.05], [0.02, 1.05, -1.95], 40, [0, 0.92, -1.9], 0.004), [], { act: (t) => { show('jar', -0.13, 0.755, -1.92, 1); const h = 1.42 + 0.03 * Math.sin(t * 4), k = seg(t, 13.6, 14.6); show('note', 0.16 - 0.27 * easeInOut(k), h - 0.17 * easeInOut(k), -1.9, 0.8 * pop(t, 13.05), 0.35 * Math.sin(t * 2.2), 0.1 * Math.sin(t * 3)); show('plan', 0.24, 0.98, -2.2, 0.62, -0.1).rotation.x = -0.16; } }),
  // "The response was disappointing."
  S(14.86, 'home', 'pull', on(-0.02, -1.2, HA - 0.02, 2.5, 1.7, 0.06, 36), [P('him', -0.02, (tl, t) => ({ expr: t < 15.3 ? 'grin' : t < 15.75 ? 'awkward' : 'sad', gazeY: t > 15.75 ? 0.6 : 0, arms: t < 15.75 ? 'cheeks' : 'down' }), -1.2), D('aun', -0.72, { expr: 'bored', gaze: 0.5, arms: 'cross' }), D('unc', 0.72, { expr: 'smug', gaze: -0.5, arms: 'cross' })]),
  // "Some laughed at the idea,"
  S(16.44, 'home', 'whip 1', mv([0.2, 1.3, 0.75], [0.38, 1.24, 0.4], [0.3, 1.12, -2.75], 44, [0.3, 1.1, -2.7]), [D('unc', 0.0, (tl, t) => ({ expr: 'laugh', arms: 'point', bob }), -2.75, (tl, t) => -0.12 + 0.03 * Math.abs(Math.sin(t * 15))), D('gra', 0.62, (tl, t) => ({ expr: 'laugh', arms: 'cheeks', bob }), -2.75, (tl, t) => -0.12 + 0.03 * Math.abs(Math.sin(t * 14 + 1)))], { act: (t) => num('nha', t, 16.7, 0.34, 1.6, -2.4, 0.92) }),
  // "others said it was too risky,"
  S(17.72, 'home', 'whip -1', mv([-0.62, 1.32, 0.2], [-0.5, 1.26, -0.15], [-0.52, 1.22, -2.75], 44, [-0.55, 1.1, -2.7]), [D('aun', -0.56, (tl, t) => ({ expr: t < 18.3 ? 'confused' : 'shock', gaze: 0.2, talk: true, arms: t < 18.3 ? 'cover' : 'cheeks' }))], { act: (t) => num('bRisk', t, 18.26, -0.5, 1.7, -2.5, 0.86) }),
  // "and a few basically told me"  - her glasses slide down
  S(19.02, 'home', 'pull', on(0.02, -1.25, HA + 0.05, 2.7, 1.75, 0.06, 38, 0.02), [P('her', 0.02, (tl, t) => ({ expr: t < 19.5 ? 'squint' : 'judge', gaze: 0, talk: t > 19.8, arms: 'hips' }), -1.25), D('gra', 0.86, { expr: 'smug', gaze: -0.5, arms: 'cross' }), D('unc', -0.86, { expr: 'smug', gaze: 0.5, arms: 'cross' })]),
  // "I was wasting my time."
  S(20.2, 'home', 'pull', mv([0.12, 1.36, 2.0], [-0.03, 1.28, 1.65], [0, 1.16, -1.3], 47, [0, 1.1, -1.2]), [P('him', -0.5, (tl, t) => ({ expr: 'sad', gaze: 0.6, gazeY: 0.3, arms: 'down' }), -1.2), P('her', 0.42, { expr: 'bored', gaze: -0.6, talk, arms: 'point' }, -1.2)], { free: true, act: (t) => { clock(t, -0.42, 1.93, -1.45, 0.52, 9); num('bTime', t, 20.5, 0.36, 1.93, -1.25, 0.66); } }),
  // "Eventually, I stopped asking,"
  S(21.5, 'home', 'push', mv([-0.06, 1.24, 1.75], [0.02, 1.2, 1.55], [0, 1.06, -1.2], 42, [0, 1.1, -0.9]), [P('him', 0, (tl, t) => ({ expr: t < 22.0 ? 'sad' : 'squint', gaze: 0, gazeY: t < 22.0 ? 0.5 : 0, arms: t < 22.0 ? 'down' : 'fists', walk: t > 22.0 }), (tl, t) => -1.3 + 0.55 * smooth(seg(t, 22.0, 22.95))), D('unc', -0.62, { expr: 'laugh', arms: 'point', bob }), D('her', 0.06, { expr: 'judge', arms: 'cross' }), D('gra', 0.72, { expr: 'laugh', arms: 'cross', bob })], { free: true }),
  // "and decided to build everything myself."  - the stall flies together round him
  S(22.94, 'gar', 'zoom', mv([-0.1, 1.5, 1.9], [0.1, 1.46, 2.4], [0, 1.32, -2.0], 52, [0, 1.1, -2.0]), [P('himApron', 0, (tl, t) => ({ expr: t < 23.9 ? 'squint' : 'happy', arms: t < 23.9 ? [DN, [60 + 40 * Math.sin(t * 20), 120 + 40 * Math.sin(t * 20)]] : 'up', prop: t < 23.9 ? 'hammer' : null }), -2.05)], { act: (t) => stall(t, 0, -2.1, [0, 1, 2, 3, 4].map((i) => i === 4 ? pop(t, 24.1, 0.25) > 0 ? 1 : 0 : easeOut(seg(t, 22.86 + i * 0.27, 23.2 + i * 0.27))), { fly: true, noBig: true }), stars: [0, 1.5, -1.5, 24.1] }),
  // "It wasn't easy."
  S(24.68, 'stN', 'pull', mv([0.2, 1.3, 1.7], [-0.02, 1.42, 2.3], [0, 1.28, -2.0], 50, [0, 1.1, -1.9]), [P('himApron', 0, (tl, t) => ({ expr: t < 25.3 ? 'awkward' : 'tired', arms: t < 25.3 ? 'shrug' : 'down', gaze: 0.7 * Math.sin(t * 3), gazeY: -0.4 }), -2.1)], { act: (t) => { stall(t, 0, -2.1, 1, { hang: 0.05 * Math.sin(t * 6) }); rain(t); splash(t); }, wet: true }),
  // "There were periods when I had no idea"  - the till
  S(25.52, 'stN', 'push', mv([-0.12, 1.42, -0.55], [0.04, 1.32, -0.75], [0, 0.96, -1.8], 44, [0, 0.95, -1.75], 0.004), [P('himApron', 0.0, (tl, t) => ({ expr: t < 26.3 ? 'awkward' : 'full0', gazeY: 1, arms: 'cheeks' }), -2.35)], { act: (t) => { stall(t, 0, -2.1, 1); show('till', 0, 0.735, -1.78, 0.9); drawer.position.z = 0.24 * easeOut(seg(t, 25.75, 26.0)) + 0.02; tillShow(t < 26.0 ? '\u00a30.00' : '\u00a31.00', '#ff8a7a'); rain(t); splash(t); }, wet: true }),
  // "whether the business would survive,"  - the sign lets go
  S(27.0, 'stN', 'pull', mv([-0.2, 1.3, 1.4], [0.05, 1.46, 1.9], [0, 1.5, -2.0], 50, [0, 1.5, -1.9]), [P('himApron', 0, (tl, t) => ({ expr: t < 27.6 ? 'confused' : 'scream', gazeY: -1, arms: t < 27.6 ? 'hold' : 'up' }), -2.1)], { act: (t) => { stall(t, 0, -2.1, 1, { hang: t < 27.55 ? 0.1 * Math.sin(t * 8) * seg(t, 27, 27.5) : -0.62 * (1 - Math.exp(-(t - 27.55) * 9) * Math.cos((t - 27.55) * 15)) }); rain(t); splash(t); }, wet: true, bolt: 27.5 }),
  // "but I kept working on it."
  S(28.28, 'stN', 'push', mv([0.16, 1.34, 0.75], [-0.02, 1.28, 0.45], [0.1, 1.2, -1.7], 46, [0, 1.2, -1.6]), [P('himApron', -0.12, (tl, t) => { const q = Math.abs(Math.sin((t - 28.28) * 7.2)); return { expr: 'squint', gaze: 0.6, gazeY: -0.5, arms: [DN, [100 + 30 * q, 130 + 45 * q]], prop: 'hammer' }; }, -1.55)], { act: (t) => { stall(t, 0.1, -2.35, 1, { hang: -0.62 * (1 - easeOut(seg(t, 28.5, 29.0))) }); rain(t); splash(t); }, wet: true }),
  // ================= EXPLANATION
  // "Years passed,"
  S(29.86, 'st', 'pull', mv([-0.14, 1.42, 0.6], [0.05, 1.36, 0.3], [0, 1.26, -1.6], 44, [0, 1.3, -1.6]), [], { act: (t) => { const q = 1 + 4.99 * seg(t, 29.95, 30.75), n = Math.floor(q); show('cal', 0, 1.36, -1.6, 1.0, 0.04 * Math.sin(t * 3)); cal(n, n < 5 ? q - n : 0); stall(t, 0, -2.7, 1); } }),
  // "and things finally started changing."  - the first queue
  S(30.94, 'st', 'pull', mv([0.24, 1.36, 1.9], [0.0, 1.4, 2.4], [0.1, 1.22, -2.0], 50, [0, 1.1, -1.9]), [P('himApron', -0.1, (tl, t) => ({ expr: t < 31.5 ? 'shock' : 'happy', gaze: 0.5, arms: t < 31.5 ? 'cheeks' : 'up' }), -2.1), P('c1', (tl, t) => 0.62 + 1.4 * (1 - easeOut(seg(t, 30.7, 31.3))), (tl, t) => ({ expr: 'laugh', gaze: -0.4, arms: 'glass', prop: 'donut', bob }), -1.35), P('c4', (tl, t) => 1.12 + 1.6 * (1 - easeOut(seg(t, 30.8, 31.5))), { expr: 'grin', gaze: -0.6, arms: 'down', bob }, -1.95), P('c3', (tl, t) => -0.82 - 1.4 * (1 - easeOut(seg(t, 31.2, 31.9))), { expr: 'grin', gaze: 0.5, arms: 'glass', prop: 'donut', bob }, -1.4)], { free: true, act: (t) => stall(t, -0.1, -2.15, 1) }),
  // "The business grew,"  - out of the ground
  S(32.36, 'st', 'zoom', mv([0.1, 1.35, 2.3], [-0.05, 1.6, 3.5], [0, 1.5, -2.6], 53, [0, 1.3, -2.0], 0.005, [0, 1.75, -2.6]), [P('himApron', 0, (tl, t) => ({ expr: 'laugh', arms: 'up' }), -1.5, (tl, t) => jump(t, 32.72, 0.3))], { act: (t) => { const k = seg(t, 32.6, 32.74); if (k < 1) { stall(t, 0, -2.6, 1); DYN.stall.scale.set(1 + 0.3 * k, 1 - 0.96 * k, 1); } biz(t, 'shop', pop(t, 32.72, 0.36), 0, -2.6); }, stars: [0, 1.6, -1.6, 32.74], starS: 2.0 }),
  // "customers increased,"
  S(33.34, 'st', 'push', mv([-0.4, 1.34, 1.35], [0.32, 1.3, 1.15], [-0.2, 1.12, -1.8], 49, [0, 1.1, -1.7], 0.005, [0.2, 1.12, -1.8]), [P('c5', -0.98, { expr: 'laugh', gaze: 0.5, arms: 'up', bob }, -1.7), P('c2', -0.34, { expr: 'laugh', gaze: 0.3, arms: 'glass', prop: 'donut', bob }, -1.55), P('c6', 0.3, { expr: 'grin', gaze: -0.4, arms: 'glass', prop: 'donut', bob }, -1.65), P('c1', 0.94, { expr: 'laugh', gaze: -0.4, arms: 'up', bob }, -1.55), P('c3', -0.66, { expr: 'grin', gaze: 0.4, arms: 'wave' }, -2.25), P('c4', 0.64, { expr: 'laugh', arms: 'up', bob }, -2.25)], { free: true, act: (t) => biz(t, 'shop', 1, 0, -2.9) }),
  // "and eventually, it was generating"  - bigger
  S(34.42, 'st', 'pull', mv([0.12, 1.1, 2.6], [-0.1, 1.5, 4.0], [0, 2.1, -2.6], 57, [0, 1.6, -2.2], 0.004, [0, 2.25, -2.6]), [P('himBoss', 0, (tl, t) => ({ expr: t < 34.8 ? 'grin' : 'happy', arms: t < 34.8 ? 'hips' : 'up', bob }), -1.2)], { act: (t) => { const k = seg(t, 34.62, 34.76); if (k < 1) { biz(t, 'shop', 1, 0, -2.6); DYN.shop.scale.set(1 + 0.2 * k, 1 - 0.95 * k, 1); } biz(t, 'hq', pop(t, 34.74, 0.45), 0, -2.6); }, stars: [0, 2.4, -1.4, 34.76], starS: 2.6 }),
  // "nearly seven figures annually."
  S(35.66, 'off', 'zoom', mv([-0.12, 1.28, 1.35], [0.05, 1.22, 0.95], [0, 1.18, -1.8], 47, [0, 1.2, -1.7]), [P('himBoss', 0, (tl, t) => ({ expr: 'grin', gaze: 0, arms: 'guns', bob, shades: t > 36.7 ? Math.max(0.01, backOut(seg(t, 36.7, 36.95))) : 0 }), -1.95)], { act: (t) => { show('desk', 0, 0, -1.35); show('cash', -0.62, TY, -1.35, 0.8, 0.2); show('cash', 0.62, TY, -1.35, 0.8, -0.2); num('n7', t, 35.9, 0, 1.98, -1.75, 0.86); falling(t, 34.8, { n: 70, z: -2.2, w: 2.8 }); } }),
  // "Suddenly,"  - the family chat wakes up
  S(37.56, 'off', 'push', mv([0.1, 1.3, 1.15], [-0.04, 1.26, 0.8], [0, 1.18, -1.35], 45, [0, 1.16, -1.3], 0.005), [P('himBoss', -0.42, (tl, t) => ({ expr: 'confused', gaze: 0.9, arms: 'down' }), -2.3)], { free: true, act: (t) => { const z = Math.max(0, ...[37.68, 37.98, 38.28, 38.54].map((a) => (t > a ? Math.exp(-(t - a) * 10) : 0))); show('desk', 0, 0, -1.35); PLATE.visible = false; phone([37.68, 37.98, 38.28, 38.54].map((a) => clamp(pop(t, a, 0.2), 0, 1.2))); show('phone', 0.22 + 0.012 * z * Math.sin(t * 150), 1.22, -1.3, 0.8, -0.06, 0.03 * z * Math.sin(t * 130)); } }),
  // "the same relatives who couldn't risk £100"  - look who it is
  S(38.72, 'off', 'pull', mv([-0.14, 1.4, 2.0], [0.05, 1.32, 1.55], [0, 1.08, -1.8], 49, [0, 1.1, -1.6]), [P('herCoat', 0.0, (tl, t) => ({ expr: t < 39.4 ? 'grin' : 'awkward', gaze: 0, arms: t < 39.4 ? 'wave' : 'hold' }), (tl, t) => -1.45 - 0.9 * (1 - easeOut(seg(t, 38.6, 39.1)))), P('uncR', -0.62, (tl, t) => ({ expr: t < 39.5 ? 'grin' : 'awkward', arms: t < 39.5 ? 'up' : 'shrug', gaze: 0.3 }), (tl, t) => -1.6 - 0.9 * (1 - easeOut(seg(t, 38.65, 39.15)))), P('aunR', 0.66, (tl, t) => ({ expr: t < 39.6 ? 'laugh' : 'awkward', arms: t < 39.6 ? 'up' : 'cover', gaze: -0.3 }), (tl, t) => -1.6 - 0.9 * (1 - easeOut(seg(t, 38.7, 39.2)))), P('graR', 0.33, (tl, t) => ({ expr: t < 39.6 ? 'grin' : 'bored', arms: 'down' }), -2.5)], { free: true, act: (t) => { num('n100', t, 39.5, 0, 1.96, -1.4, 0.8); } }),
  // "wanted to know how they could get involved."
  S(40.26, 'off', 'push', mv([0.12, 1.34, 1.75], [-0.03, 1.28, 1.4], [0, 1.2, -1.6], 46, [0, 1.1, -1.5]), [P('herCoat', 0.42, (tl, t) => ({ expr: 'happy', gaze: -0.8, talk: true, arms: 'clap', bob }), -1.5), P('uncR', -0.98, { expr: 'grin', gaze: 0.7, arms: 'up', bob }, -2.0), P('himBoss', -0.36, (tl, t) => ({ expr: t < 41.2 ? 'confused' : 'judge', gaze: 0.8, arms: t < 41.2 ? 'down' : 'cross' }), -1.5)], { free: true, act: (t) => { num('bIn', t, 40.75, -0.36, 1.86, -1.75, 0.66); num('bPart', t, 41.3, 0.36, 2.02, -1.55, 0.66); } }),
  // "Some even started asking for financial help."
  S(42.2, 'off', 'whip -1', mv([-0.14, 1.32, 1.5], [0.04, 1.24, 1.15], [0, 1.16, -1.7], 46, [0, 1.1, -1.6]), [P('uncR', -0.36, (tl, t) => ({ expr: 'sad', gaze: 0, talk: t < 43.2, arms: 'glass', prop: 'hat' }), -1.6), P('graR', 0.38, (tl, t) => ({ expr: 'sad', gaze: -0.2, talk: t > 43.2, arms: 'serve' }), -1.65)], { act: (t) => { num('bLoan', t, 42.85, -0.34, 1.76, -1.6, 0.7); num('bBills', t, 43.4, 0.36, 1.76, -1.6, 0.66); } }),
  // "I couldn't help remembering"  - the jar, still empty
  S(44.08, 'off', 'pull', mv([-0.1, 1.3, 1.35], [0.04, 1.24, 1.0], [0, 1.1, -1.9], 42, [0, 1.1, -1.7]), [P('himBoss', -0.24, (tl, t) => ({ expr: t < 44.7 ? 'neutral' : 'sad', gaze: 0.7, gazeY: 0.8, arms: 'down' }), -1.95)], { act: (t) => { show('desk', 0, 0, -1.35); PLATE.visible = false; show('jar', 0.26, TY, -1.3, 1.05, 0.1 * Math.sin(t)); } }),
  // "how little support I had received when I actually needed it."  - back then
  S(45.0, 'home', 'push', mv([0.05, 1.36, 2.0], [-0.02, 1.26, 1.2], [0, 1.06, -1.8], 46, [0, 1.1, -1.4]), [P('him', 0, (tl, t) => ({ expr: 'sad', gazeY: 0.5, arms: t < 46.4 ? 'give' : 'down' }), -1.15), D('unc', -0.98, { expr: 'laugh', arms: 'point', bob }), D('aun', -0.52, { expr: 'bored', gaze: 0.4, arms: 'cross' }), D('her', 0.52, { expr: 'judge', gaze: -0.4, arms: 'cross' }), D('gra', 1.02, { expr: 'laugh', arms: 'cross', bob })], { free: true, mood: 'flash' }),
  S(46.42, 'home', 'push', mv([-0.1, 1.24, -0.1], [0.03, 1.14, -0.45], [0, 0.97, -1.95], 41, [0, 0.93, -1.92], 0.004), [], { mood: 'flash', act: (t) => { show('jar', 0, 0.755, -1.92, 1.05); const q = seg(t, 46.6, 46.95); if (q > 0 && q < 1) show('coin', 0.5 * (1 - q), 1.32 - 0.3 * q * q, -1.9, 1, t * 12); } }),
  // ================= PAYOFF
  // "I hadn't forgotten their opinions."  - he framed them
  S(47.56, 'off', 'pull', mv([-0.3, 1.34, 1.3], [0.12, 1.3, 1.0], [0, 1.24, -2.0], 46, [0, 1.2, -1.9]), [P('himBoss', 0, (tl, t) => ({ expr: 'smug', gaze: t < 48.2 ? -0.9 : t < 48.7 ? 0.9 : 0, arms: 'cross' }), -1.8)], { act: (t) => { show('q0', -0.45, 1.82, -2.5, pop(t, 47.6) * 0.95, 0.12, 0.03 + 0.12 * spring(t, 47.6, 2, 5)); show('q1', 0.45, 1.82, -2.5, pop(t, 48.0) * 0.95, -0.12, -0.03 + 0.12 * spring(t, 48.0, 2, 5)); show('q2', 0, 2.24, -2.6, pop(t, 48.4) * 0.95, 0, 0.12 * spring(t, 48.4, 2, 5)); } }),
  // "I just wasn't interested in holding a grudge."  - and he puts it down
  S(49.0, 'off', 'pull', mv([0.14, 1.2, 1.55], [-0.03, 1.1, 1.25], [0, 0.8, -1.5], 47, [0, 0.9, -1.35]), [P('himBoss', 0, (tl, t) => ({ expr: t < 50.1 ? 'angry' : t < 50.35 ? 'shock' : 'happy', gazeY: t < 50.1 ? 0.6 : 0, arms: t < 50.1 ? 'serve' : 'shrug', sweat: t < 50.1 }), -1.55, (tl, t) => -0.03 * seg(t, 49, 50) * (t < 50.1 ? 1 : 0) + jump(t, 50.32, 0.1, 0.3))], { act: (t) => { const q = seg(t, 50.08, 50.32), wob = t < 50.08 ? 0.012 * Math.sin(t * 38) : 0; show('grudge', wob, 0.32 * (1 - q * q), -1.28 + 0.05 * q, 0.84, 0, 0.05 * Math.sin(t * 9) * (1 - q)); }, thud: 50.32 }),
  // "But I also wasn't going to pretend"
  S(50.78, 'off', 'push', on(-0.02, -1.55, HA, 2.15, 1.65, 0.1, 37), [P('himBoss', -0.02, (tl, t) => ({ expr: t < 51.5 ? 'neutral' : 'judge', gaze: 0, talk, arms: [DN, [66, 172 + 16 * Math.sin(t * 12)]] }), -1.55)]),
  // "they had supported me from the beginning."  - cut-out faces on day one
  S(52.0, 'off', 'pull', mv([0.12, 1.4, 1.0], [-0.04, 1.34, 0.65], [0, 1.28, -1.7], 44, [0, 1.3, -1.7], 0.004), [], { act: (t) => { show('photo', 0, 1.34, -1.7, 1, 0.03 * Math.sin(t * 2)); [[-0.4, 1.32, 52.12, 0.12], [0.4, 1.34, 52.38, -0.1], [0.36, 1.68, 52.62, 0.16]].forEach(([x, y, a, r], i) => { const f = Math.max(0, t - 53.08 - i * 0.09); if (y - 4.6 * f * f > -0.3) show('st' + i, x + 0.12 * f * (x > 0 ? 1 : -1), y - 4.6 * f * f, -1.62 + 0.02 * i + 0.4 * f, pop(t, a, 0.18), 0, r + f * (i % 2 ? 3 : -3)); }); } }),
  // "Should family get a share of your success"
  S(53.6, 'off', 'pull', mv([-0.1, 1.36, 2.3], [0.03, 1.28, 1.95], [0, 1.18, -1.8], 48, [0, 1.15, -1.6]), [P('herCoat', 0.66, { expr: 'grin', gaze: -0.7, arms: 'take', bob }, -1.6), P('himBoss', -0.66, { expr: 'confused', gaze: 0.7, arms: 'cross' }, -1.6), P('aunR', 1.04, { expr: 'grin', gaze: -0.6, arms: 'clap', bob }, -2.4), P('uncR', -1.04, { expr: 'grin', gaze: 0.6, arms: 'clap', bob }, -2.4)], { free: true, act: (t) => { pie(t, 0, 1.0, -1.75, 0.74, [0.36 * easeInOut(seg(t, 54.5, 54.9))]); num('nshare', t, 54.6, 0, 1.96, -1.6, 0.86); } }),
  // "if they never believed in you?"  - the same note, the other way round; it flies on into frame 1
  S(55.3, 'off', 'push', mv([0.06, 1.2, 2.4], [0, 1.13, 1.98], [0, 1.02, -1.2], 42, [0, 0.95, -1.15]), [P('himBoss', -0.46, (tl, t) => ({ expr: t < 56.3 ? 'squint' : 'smug', gaze: t < 56.3 ? 0.8 : 0, gazeY: t < 56.3 ? 0.4 : 0, arms: 'cross' }), -1.2), P('herCoat', 0.46, (tl, t) => ({ expr: 'grin', gaze: -0.7, gazeY: 0.1, arms: HOLD })  , -1.2), P('uncR', -0.98, { expr: 'grin', gaze: 0.6, arms: 'clap', bob }, -2.5), P('graR', 1.02, { expr: 'grin', gaze: -0.6, arms: 'clap', bob }, -2.5)], { free: true, act: (t) => heldNote(0.46, -1.2, HOLD, -1, 1.45, -0.06 + 0.05 * Math.sin(t * 9), -0.13) }),
];
export const total = 57.2;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.free || s.cam.on || s.pan || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('him'))).map((c) => c[1]); if (xs.length < 2) continue;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.66) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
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
  if (i === 0 && ts < 0.34) { const e = (1 - ts / 0.34) ** 3; o.push = -0.16 * camDist(s.cam, 'a') * e; }      // ...and frame 1 catches that move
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
  for (const k in DYN) DYN[k].visible = false; PLATE.visible = true; for (const m of air) m.visible = false;
  if (s.act) s.act(t);
  confetti.forEach((m, i) => { const at = s.conf, zz = 0, q = at !== undefined ? t - at - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), zz - 2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1, k0 = s.starS ?? 1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = k0 * (0.28 + 0.34 * easeOut(clamp(q / 0.6))); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(k0 * Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  for (const m of puffs) m.visible = false; for (const m of qMarks) m.visible = false;
}

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0), keyP = V(0, 0, 0);
const focusV = V(0, 0, 0);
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
  const E = SETS[s.set], red = s.red ? s.red(t) : 0, dark = Math.max(s.dark ?? 0, 0.45 * red), dim = 1 - 0.55 * dark, f = focusV.copy(s.cam.focus), macro = !!s.macro; f.x += s.pan ? s.pan(t) : 0;
  disL.forEach((l, i) => { l.intensity = 5.5 * red; l.color.set(0xff3020); l.position.set((i ? 1 : -1) * 1.5, 0.7, f.z + 0.9); });
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim;
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * dim; sun.position.set(...E.sun[2]);
  if (s.bolt) { const q = t - s.bolt, b = q < 0 ? 0 : Math.exp(-q * 7) * (0.7 + 0.3 * Math.sin(q * 40)); hemi.intensity += 1.5 * b; sun.intensity += 1.2 * b; }      // lightning: one soft swell, no strobe
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (1 - 0.3 * dark);
  return u;
}
function drawPeople(t, s) {
  for (const id in posed) { const p = people[id]; drawChar(p.ctx, CAST[id], { t, blinkSeed: hash(id.length * 3.3 + id.charCodeAt(id.length - 1)) * 5, ...posed[id] }); p.tex.needsUpdate = true; }
}
function shoot(t, s, u, k, n) {
  const p = easeInOut(u) * 0.55 + u * 0.45, c = s.cam;      // never fully at rest at the ends: the cut takes over a moving camera
  eye.copy(c.a).lerp(c.b, p); lookV.copy(c.look); if (c.lookB) lookV.lerp(c.lookB, p);
  if (s.pan) { const px = s.pan(t); eye.x += px; lookV.x += px; }
  const near = s.macro ? 0.25 : eye.distanceTo(c.focus) < 1.0 ? 0.25 : 1; eye.x += 0.004 * Math.sin(t * 1.3) * near; eye.y += 0.003 * Math.sin(t * 1.7 + 1) * near;
  if (s.shakeS) { const e = 0.012 * s.shakeS; eye.x += e * Math.sin(t * 47); eye.y += e * Math.sin(t * 61 + 1); lookV.y += e * 0.7 * Math.sin(t * 53 + 2); }
  if (s.thud && t > s.thud) eye.y += 0.035 * Math.sin((t - s.thud) * 50) * Math.exp(-(t - s.thud) * 9);
  const tr = transAt(s, t); camera.fov = c.fov * tr.fov;
  if (tr.push) { const fw = lookV.clone().sub(eye).normalize(); eye.addScaledVector(fw, tr.push); lookV.addScaledVector(fw, tr.push); }
  camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(lookV); if (tr.yaw) camera.rotateY(-tr.yaw);
  camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  if (n === 1) return;
  const F = eye.distanceTo(focusV), a = Math.sqrt(halton(k + 1, 2)) * c.ap, b = halton(k + 1, 3) * Math.PI * 2, lx = Math.cos(b) * a, ly = Math.sin(b) * a;
  right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
  camera.position.addScaledVector(right, lx).addScaledVector(up, ly); camera.updateMatrixWorld();
  const e = camera.projectionMatrix.elements, jx = halton(k + 1, 5) - 0.5, jy = halton(k + 1, 7) - 0.5;
  e[8] += -e[0] * lx / F + 2 * jx / W; e[9] += -e[5] * ly / F + 2 * jy / H;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
function jitterKey(s, k, n) { const j = n > 1 ? 0.3 : 0; key.position.set(keyP.x + (halton(k + 1, 11) - 0.5) * j, keyP.y, keyP.z + (halton(k + 1, 13) - 0.5) * j); }

// ---------- captions: 1-3 words at a time from the real word timings, each word pops in as it is spoken ----------
const KEYWORDS = new Set(['family', 'refused', 'years', 'suddenly', 'success', 'started', 'thousands', 'relatives', 'willing', 'small', 'amount', 'disappointing', 'laughed', 'risky', 'basically', 'wasting', 'stopped', 'everything', 'myself', 'easy', 'idea', 'survive', 'working', 'passed', 'changing', 'grew', 'customers', 'seven', 'figures', 'annually', 'same', 'involved', 'financial', 'help', 'remembering', 'support', 'needed', 'forgotten', 'opinions', 'holding', 'grudge', 'pretend', 'supported', 'beginning', 'share', 'never', 'believed']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); const nx = WORDS[WORDS.indexOf(w) + 1]?.[0]; if (cur.length >= 3 || /[.,!?:…]$/.test(w[0]) || w[0] === '\u00a3100' || nx === 'just' || nx === 'seven' || nx === '\u00a3100' && cur.length > 1) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'-]/g, ''); w.hi = w[0][0] === '\u00a3' || w[0] === 'seven' || w[0] === 'figures' || (!hit && !c.some((q) => q[0][0] === '\u00a3') && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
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

