// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value. act(t) shows the props of the shot.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const SPELL = { realized: 'realised', recognizing: 'recognising', 'simple.': 'simple:', 'People': 'people', 'up,': 'up.' };      // the owner's script spelling
const WORDS = RAW.map((w, i) => [w[0] === 'but' && RAW[i - 1][0] === 'up,' ? 'But' : SPELL[w[0]] ?? w[0], w[0] === 'Would' ? 54.0 : w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => (t < at ? 0 : backOut(seg(t, at, at + d)));
const HA = 1.18, HB = 1.33, Z0 = -1.95;      // head heights (him/her, the boss), and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const num = (name, t, at, x, y, z, s = 1, ry = 0) => show(name, x, y + 0.012 * Math.sin(t * 2.3), z, s * pop(t, at, 0.26), ry + 0.05 * Math.sin(t * 1.6));
const say = (name, t, at, x, y, z, s = 1, off = 99) => show(name, x, y + 0.01 * Math.sin(t * 3), z, s * pop(t, at, 0.2) * (1 - smooth(seg(t, off, off + 0.12))), 0, 0.02 * Math.sin(t * 2.2));
const talk = true, bob = true;
const desk = (x = 0.46, z = -1.45) => show('bdesk', x, 0, z);
const SPY = { stache: 1, fedora: 1, mono: 1 };
const Bz = -1.98;      // the boss stands behind his desk

const SHOTS = [
  // ================= HOOK
  // "My former boss refused to pay"
  S(0, 'off', null, mv([0.1, 1.36, 1.35], [0.0, 1.3, 1.0], [0.02, 1.02, -1.8], 42, [0, 1.1, -1.8]), [P('boss', 0.46, (tl, t) => ({ expr: t < 0.8 ? 'grin' : 'smug', gaze: -0.6, arms: 'hold', prop: 'sack', bob: t < 0.8, tilt: 0 }), Bz), P('him', -0.5, (tl, t) => ({ expr: t < 0.9 ? 'awkward' : 'sad', gaze: 0.7, gazeY: -0.2, arms: 'give' }), -1.6)], { act: (t) => { desk(); say('bpay', t, 0.1, -0.5, 1.76, -1.55, 0.74, 0.95); } }),
  // "the money he owed me,"  - NO.
  S(1.5, 'off', 'push', on(0.42, Bz, HB + 0.1, 2.9, 2.5, 0.1, 40), [P('boss', 0.46, (tl, t) => ({ expr: t < 1.7 ? 'smug' : 'laugh', gaze: -0.4, talk: t > 1.6, arms: 'hold', prop: 'sack', bob }), Bz)], { act: (t) => { desk(); say('bno', t, 1.62, 0.2, 1.88, -1.75, 0.68); } }),
  // "so I decided to approach the situation"
  S(2.5, 'off', 'whip -1', on(-0.5, -1.6, HA, 2.25, 1.75, 0.1, 37), [P('him', -0.5, (tl, t) => ({ expr: t < 3.1 ? 'angry' : t < 3.75 ? 'squint' : 'sly', gaze: t < 3.1 ? 0.8 : 0, arms: t < 3.2 ? 'fists' : 'idea', talk: t > 3.7 }), -1.6)], { act: (t) => { if (t > 3.72) show('bulb', -0.18, 1.92, -1.62, pop(t, 3.76), 0, 0.1 * Math.sin(t * 5)); }, stars: [-0.18, 1.92, -1.6, 3.8], starS: 0.55 }),
  // "from a completely different angle."  - and the camera takes that literally
  S(4.38, 'off', 'zoom', mv([-0.3, 1.0, 0.75], [-0.42, 1.12, 0.35], [-0.5, 1.03, -1.6], 41, [-0.5, 1.1, -1.6]), [P('himSpy', -0.5, (tl, t) => ({ expr: t < 5.2 ? 'sly' : 'smug', gaze: 0, arms: t < 5.2 ? 'hips' : 'cross', stache: pop(t, 4.62), fedora: pop(t, 4.95), feY: -60 * (1 - easeOut(seg(t, 4.95, 5.12))), mono: pop(t, 5.22) }), -1.6)], { roll: (t) => -0.42 * backOut(seg(t, 4.5, 5.3)) + 0.03 * Math.sin(t * 2), stars: [-0.5, 1.25, -1.5, 5.24] }),
  // ================= BUILD
  // "I had worked for this company"
  S(6.3, 'wrk', 'pull', mv([-0.18, 1.4, 0.95], [0.08, 1.34, 0.7], [0, 0.98, -1.9], 43, [0, 1.1, Z0]), [P('himWork', -0.36, (tl, t) => ({ expr: 'grin', gaze: 0.2, talk, arms: 'mug', prop: 'mallet', bob })), P('herWork', 0.36, (tl, t) => ({ expr: 'happy', gaze: -0.3, arms: 'clap', bob }))], { act: (t) => belt(t, 0.7) }),
  // "and fulfilled my responsibilities,"
  S(7.62, 'wrk', 'push', mv([-0.1, 1.3, 1.6], [0.03, 1.26, 1.25], [-0.03, 1.06, -1.5], 42, [0, 1.1, -1.5]), [P('himWork', -0.4, (tl, t) => ({ expr: 'grin', gaze: 0.8, arms: 'point', bob }), -1.7)], { act: (t) => { show('clip', 0.2, 1.16, -1.3, 0.98, -0.08 + 0.05 * Math.sin(t * 2), 0.03); clipDraw((t - 7.7) / 0.27); } }),
  // "expecting to receive"
  S(9.12, 'wrk', 'pull', mv([0.14, 1.34, 0.95], [-0.02, 1.3, 0.65], [0, 1.0, -1.9], 43, [0, 1.1, Z0]), [P('himWork', -0.36, { expr: 'happy', gaze: 0, gazeY: -0.5, arms: 'give', bob }), P('herWork', 0.36, { expr: 'happy', gaze: 0, gazeY: -0.5, arms: 'give', bob })], { act: (t) => belt(t, 0.7) }),
  // "the salary I had earned."  - in his head it is already here
  S(10.16, 'wrk', 'push', mv([0.08, 1.12, 0.85], [-0.03, 1.18, 0.55], [0, 1.2, -1.95], 43, [0, 1.1, Z0]), [P('himWork', -0.34, { expr: 'laugh', gazeY: -1, gaze: 0.4, arms: 'cheeks', bob }), P('herWork', 0.34, { expr: 'laugh', gazeY: -1, gaze: -0.4, arms: 'clap', bob })], { act: (t) => { const s = pop(t, 10.2, 0.3); show('halo', 0, 1.8, -2.35, 0.5 * s, 0, t * 0.3); show('cash', 0, 1.68 + 0.03 * Math.sin(t * 3), -2.1, 0.92 * s, 0.35 * Math.sin(t * 1.6)); falling(t, 'cash', 9.6, { n: 40, z: -2.1 }); }, stars: [0, 1.8, -1.9, 10.35] }),
  // "But when payment time arrived,"
  S(11.14, 'cor', 'pull', mv([0.1, 1.5, 0.85], [-0.02, 1.46, 0.4], [0, 1.36, -2.6], 42, [0, 1.6, -2.6]), [P('him', -0.36, { expr: 'grin', gaze: 0.4, gazeY: -1, arms: 'clap', bob }, -2.15), P('her', 0.36, { expr: 'happy', gaze: -0.4, gazeY: -1, arms: 'clap', bob }, -2.15)], { hideWin: true, act: (t) => { const D = ['29', '30', '31', 'PAYDAY'], q = (t - 11.2) / 0.2, i = Math.min(3, Math.max(0, Math.floor(q))), f = Math.min(1, q - i); calDraw(D[i]); show('cal', 0, 1.95, -2.5, 0.8 + (i === 3 ? 0.08 * pop(t, 11.8) : 0)); if (i > 0 && f < 1 && t < 12.05) { const g = show('calpage', 0.5 * f, 1.86 + 0.75 * f, -2.44 + 0.3 * f, 0.8); g.rotation.set(-1.3 * f, 0, -0.8 * f); } }, conf: 11.84 }),
  // "things became complicated."  - a moth
  S(12.46, 'cor', 'push', on(-0.36, -2.15, HA, 1.95, 1.6, 0.05, 38), [P('him', -0.36, (tl, t) => ({ expr: t < 12.85 ? 'grin' : t < 13.2 ? 'confused' : 'shock', gaze: t < 12.85 ? 0 : 0.5, gazeY: t < 12.85 ? 1 : -0.6, arms: 'hold', prop: 'env' }), -2.15)], { act: (t) => { const q = t - 12.8; if (q > 0) moth(t, -0.36 + 0.34 * easeOut(clamp(q / 0.5)) + 0.05 * Math.sin(q * 9), 0.92 + 0.6 * easeOut(clamp(q / 0.8)), -1.95 + 0.1 * Math.sin(q * 4), 1.0 * pop(t, 12.8)); } }),
  // "My former employer kept delaying the money,"
  S(13.76, 'cor', 'pull', mv([-0.24, 1.44, 0.95], [0.06, 1.4, 0.6], [0.05, 1.24, -2.6], 44, [0, 1.3, -2.6]), [P('boss', 0.06, (tl, t) => ({ expr: 'grin', gaze: -0.4, talk: true, arms: t < 14.9 ? 'wave' : 'shrug', bob }), -3.02, 0.06), P('him', -0.48, (tl, t) => ({ expr: t < 14.6 ? 'confused' : 'judge', gaze: 0.7, gazeY: -0.4, arms: t < 14.9 ? 'down' : 'hips' }), -1.95)], { act: (t) => { const L = [['TODAY', 0], ['TOMORROW', 14.2], ['NEXT WEEK', 14.72], ['NEXT YEAR', 15.24]]; let k = L[0], f = 1; for (const q of L) if (t >= q[1]) { k = q; f = q[1] ? seg(t, q[1], q[1] + 0.16) : 1; } payDraw(k[0]); show('counter', 0.06, 0, -2.78); const g = show('paysign', -0.2, 2.44, -2.7, 0.85); g.rotation.x = -1.5 * (1 - backOut(f)); }, winBoss: true }),
  // "giving excuses,"
  S(15.84, 'cor', 'push', on(0.06, -3.0, HB + 0.16, 3.2, 2.85, 0.08, 42), [P('boss', 0.06, (tl, t) => ({ expr: t < 16.3 ? 'awkward' : 'fake', gaze: t < 16.3 ? -0.5 : 0.5, talk, arms: t < 16.3 ? 'shrug' : 'clap', sweat: true }), -3.02, 0.06)], { act: (t) => { show('counter', 0.06, 0, -2.78); say('bx1', t, 15.92, -0.2, 2.12, -2.7, 0.62); say('bx2', t, 16.3, 0.27, 1.84, -2.6, 0.58); } }),
  // "and making promises"
  S(16.84, 'off', 'pull', mv([0.12, 1.4, 1.4], [0.0, 1.34, 1.05], [0.02, 1.12, -1.8], 43, [0, 1.1, -1.8]), [P('boss', 0.46, (tl, t) => ({ expr: 'grin', gaze: -0.5, talk, arms: 'up', bob }), Bz), P('him', -0.5, (tl, t) => ({ expr: 'neutral', gaze: 0.4, gazeY: -0.9, arms: 'down' }), -1.6)], { act: (t) => { desk(); for (let i = 0; i < 5; i++) { const k = pop(t, 16.9 + i * 0.14, 0.25), u = seg(t, 16.9 + i * 0.14, 18.0); show('prom' + i, [-0.3, 0.12, -0.62, -0.1, 0.5][i], lerp([1.4, 1.75, 1.6, 1.9, 2.0][i], [1.78, 2.06, 2.02, 2.3, 2.18][i], easeOut(u)), -1.75 + 0.05 * i, k); } } }),
  // "that never seemed to turn into actual payments."  - they burst, one by one
  S(18.0, 'off', 'push', on(-0.5, -1.6, HA + 0.2, 2.5, 2.05, 0.06, 40), [P('him', -0.5, (tl, t) => ({ expr: t < 18.3 ? 'neutral' : t < 19.2 ? 'shock' : 'bored', gaze: t < 19.2 ? Math.sin(t * 6) * 0.6 : 0, gazeY: t < 19.2 ? -0.9 : 0, arms: t < 18.3 ? 'down' : t < 19.2 ? 'ears' : 'down' }), -1.6)], { act: (t) => { [18.28, 18.52, 18.76, 19.0, 19.2].forEach((at, i) => { const x = -0.5 + [-0.42, -0.14, 0.14, 0.42, 0][i], y = [1.78, 2.0, 2.0, 1.78, 1.76][i]; if (t < at) show('prom' + i, x, y + 0.02 * Math.sin(t * 3 + i), -1.62, t > at - 0.05 ? 1.14 : 1, 0, 0.06 * Math.sin(t * 2 + i)); else { const q = t - at; if (q < 0.45) show('rag', x + 0.1 * q, y - 0.1 * q - 1.6 * q * q, -1.5, 0.9, q * 5, q * 7); } }); }, burst: [18.28, 18.52, 18.76, 19.0, 19.2].map((at, i) => [-0.5 + [-0.42, -0.14, 0.14, 0.42, 0][i], [1.78, 2.0, 2.0, 1.78, 1.76][i], -1.5, at]) }),
  // "Eventually, I realised that"  - cobwebs
  S(19.84, 'cor', 'pull', mv([-0.16, 1.4, 1.0], [0.04, 1.34, 0.65], [0, 1.08, -2.0], 43, [0, 1.1, Z0]), [P('him', -0.36, (tl, t) => ({ expr: t < 20.6 ? 'tired' : 'full0', gaze: 0, arms: 'down' })), P('her', 0.36, (tl, t) => ({ expr: t < 20.75 ? 'bored' : 'judge', gaze: t < 20.75 ? 0 : -0.5, arms: 'cross' }))], { act: (t) => { show('shut', 0, 1.85, -3.2); payDraw('NEXT YEAR'); show('paysign', 0, 2.42, -2.7, 1.02); show('web0', -0.68, 1.62, -1.9, 1.1); show('web1', 0.7, 1.62, -1.9, 1.05, Math.PI); show('web2', -0.12, 1.0, -1.88, 0.62); show('web3', 0.12, 0.95, -1.88, 0.55, Math.PI); if (t > 19.9) moth(t, 0.02 + 0.2 * Math.sin(t * 2.2), 1.6 + 0.08 * Math.sin(t * 5), -1.8, 0.9); } }),
  // "simply asking again wasn't"  - walking, and getting nowhere
  S(21.18, 'off', 'pull', mv([-0.1, 1.42, 1.5], [0.05, 1.36, 1.1], [0, 1.04, -1.8], 43, [0, 1.1, -1.8]), [P('boss', 0.58, (tl, t) => ({ expr: 'smug', gaze: -0.5, arms: 'hold', prop: 'sack' }), Bz), P('him', -0.48, (tl, t) => ({ expr: t < 21.8 ? 'awkward' : 'squint', gaze: 0.6, talk, arms: t < 21.8 ? 'give' : 'fists', walk: true, sweat: true }), -1.6, 0.12)], { act: (t) => { desk(0.68); treadT.offset.y = (t * 1.6) % 1; show('tread', -0.48, 0, -1.6); say('bpay', t, 21.5, -0.48, 1.9, -1.55, 0.72); } }),
  // "getting me anywhere."
  S(22.42, 'off', 'push', mv([-0.62, 1.16, 0.75], [-0.5, 1.22, 0.4], [-0.48, 1.03, -1.6], 41, [-0.48, 1.2, -1.6]), [P('him', -0.48, (tl, t) => ({ expr: t < 22.95 ? 'yawn' : 'tired', gaze: 0, arms: 'down', walk: t < 23.0, sweat: true }), -1.6, (tl, t) => 0.12 - 0.05 * smooth(seg(t, 22.95, 23.2)))], { act: (t) => { treadT.offset.y = (Math.min(t, 23.05) * 1.6) % 1; show('tread', -0.48, 0, -1.6); } }),
  // "I started gathering the records"
  S(23.38, 'room', 'pull', mv([0.16, 1.56, 1.25], [-0.02, 1.54, 0.9], [0, 1.36, -2.6], 45, [0, 1.4, -2.6]), [P('himKnit', -0.26, (tl, t) => ({ expr: t < 23.9 ? 'squint' : 'grin', gaze: 0.6, gazeY: -0.7, arms: 'up' }), -1.9)], { act: (t) => { papers(t, 23.45, 0.11); } }),
  // "of what I was owed,"
  S(24.56, 'room', 'push', mv([0.1, 1.68, -0.6], [-0.04, 1.62, -0.9], [0, 1.52, -3.3], 43, [0, 1.62, -3.3], 0.004), [], { act: (t) => { papers(t, null); const g = show('strings', 0, 0, 0); g.children.forEach((m, i) => { m.visible = t > 24.62 + i * 0.07; }); } }),
  // "including the relevant conversations"
  S(25.3, 'room', 'push', mv([0.1, 1.3, 1.6], [-0.06, 1.26, 1.25], [-0.06, 1.13, -1.6], 43, [0.1, 1.2, -1.5]), [P('himKnit', -0.42, (tl, t) => ({ expr: t < 25.9 ? 'judge' : t < 26.5 ? 'angry' : 'shock', gaze: 0.8, arms: 'point' }), -1.85)], { act: (t) => { chat(t); show('phone', 0.22, 1.2, -1.45, 0.88, -0.1 + 0.05 * Math.sin(t * 2), 0.02 * Math.sin(t * 3)); papers(t, null); show('strings', 0, 0, 0).children.forEach((m) => { m.visible = true; }); } }),
  // "and payment details."
  S(27.0, 'room', 'push', mv([-0.06, 1.88, -0.62], [0.03, 1.74, -0.8], [0, 0.76, -1.19], 42, [0, 0.79, -1.27], 0.003), [], { act: (t) => { show('wdesk', 0, 0, -1.3); show('note', 0, TY, -1.27, 1.05); ledger((t - 27.05) / 0.27); show('mug', -0.4, TY, -1.42, 1); show('pen', 0.33, TY + 0.01, -1.2, 0.8, 0.4, 0); }, macro: 1 }),
  // "I also began looking for a way"
  S(28.06, 'room', 'pull', mv([-0.18, 1.4, 0.85], [0.1, 1.34, 0.55], [0, 1.1, -2.0], 43, [0, 1.1, -1.9]), [P('himKnit', (tl, t) => 0.2 * Math.sin((t - 28.06) * 3.4), (tl, t) => ({ expr: 'squint', gaze: Math.cos((t - 28.06) * 3.4) > 0 ? 0.8 : -0.8, arms: 'idea', walk: true }), -1.85)], { act: (t) => { papers(t, null); show('strings', 0, 0, 0).children.forEach((m) => { m.visible = true; }); }, q: [0, 1.75, -1.8, 28.2] }),
  // "to get the employer to"  - he is busy
  S(29.36, 'off', 'pull', mv([0.62, 1.42, 1.1], [0.46, 1.36, 0.7], [0.46, 1.16, -1.8], 43, [0.46, 1.25, -1.98]), [P('boss', 0.46, (tl, t) => ({ expr: 'laugh', gaze: 0, talk, arms: t < 30.0 ? 'hold' : 'mug', prop: t < 30.0 ? undefined : 'plane', bob }), Bz)], { act: (t) => { desk(); show('boots', 0.3, DY, -1.3, 1, 0.1 * Math.sin(t * 4)); show('sack3', 0.86, DY, -1.5, 1); say('bha', t, 29.5, 0.32, 1.9, -1.8, 0.7); } }),
  // "take the situation seriously."  - the invoice becomes a paper plane
  S(30.36, 'off', 'pull', mv([-0.1, 1.42, 1.4], [0.02, 1.36, 1.0], [0, 1.08, -1.8], 43, [0, 1.1, -1.8]), [P('boss', 0.5, (tl, t) => ({ expr: 'laugh', gaze: -0.6, arms: t < 30.62 ? 'mug' : 'lead', prop: t < 30.62 ? 'plane' : undefined, bob }), Bz), P('him', -0.5, (tl, t) => ({ expr: t < 31.02 ? 'judge' : 'angry', gaze: t < 31.02 ? 0.7 : 0, arms: 'hips', sway: 0 }), -1.6)], { act: (t) => { desk(0.54); show('boots', 0.22, DY, -1.3, 1); show('sack3', 0.92, DY, -1.5, 1); const k = seg(t, 30.62, 31.04); if (k > 0) { const f = clamp((t - 31.04) / 0.5); show('plane', lerp(0.44, -0.42, k) + 0.12 * f, 1.32 + 0.35 * Math.sin(k * Math.PI) * 0.8 + 0.16 * k - 1.3 * f * f, -1.5 + 0.1 * f, 1.1, 0, -0.35 + 0.9 * k + 1.2 * f); } } }),
  // ================= EXPLANATION
  // "That's when I came up with an unusual plan"
  S(31.62, 'room', 'pull', mv([0.14, 1.36, 0.8], [-0.02, 1.32, 0.45], [0, 1.2, -2.0], 43, [0, 1.1, Z0]), [P('himKnit', -0.36, (tl, t) => ({ expr: t < 32.0 ? 'squint' : 'sly', gaze: t < 32.0 ? 0 : 0.5, talk: t > 32.2, arms: t < 32.0 ? 'hips' : 'idea' })), P('her', 0.36, (tl, t) => ({ expr: t < 32.6 ? 'neutral' : 'judge', gaze: -0.6, arms: t < 32.6 ? 'down' : 'cross' }))], { act: (t) => { show('bulb', -0.36, 1.92, -1.9, pop(t, 32.0), 0, 0.1 * Math.sin(t * 5)); papers(t, null); show('strings', 0, 0, 0).children.forEach((m) => { m.visible = true; }); }, stars: [-0.36, 1.92, -1.85, 32.05], starS: 0.6 }),
  // "involving a false identity."  - piece by piece
  S(33.4, 'room', 'zoom', mv([0.1, 1.2, 0.35], [-0.03, 1.2, -0.05], [0, 1.09, Z0], 40, [0, 1.15, Z0]), [P('himSpy', 0, (tl, t) => ({ expr: t < 34.2 ? 'sly' : 'smug', gaze: 0, arms: t < 34.5 ? 'hips' : 'guns', stache: pop(t, 33.68), stY: 30 * (1 - seg(t, 33.68, 33.8)), fedora: pop(t, 34.0), feY: -90 * (1 - easeOut(seg(t, 34.0, 34.14))), mono: pop(t, 34.32) }))], { stars: [0, 1.25, -1.85, 34.36], act: (t) => { show('halo', 0, 1.25, -2.4, 0.55 * pop(t, 34.3, 0.4), 0, t * 0.4); } }),
  // "The idea was to get my former boss"
  S(35.1, 'room', 'pull', mv([-0.16, 1.44, 2.1], [0.02, 1.4, 1.75], [0, 1.24, -2.3], 44, [0, 1.35, -2.4]), [P('himSpy', -0.6, (tl, t) => ({ expr: 'sly', gaze: 0.7, talk, arms: 'point', ...SPY }), -2.0)], { act: (t) => { show('plan', 0.3, 1.52, -2.35, 0.95, -0.06); planDraw(seg(t, 35.2, 36.75), seg(t, 35.55, 35.8)); } }),
  // "to engage with me"
  S(36.84, 'caf', 'pull', mv([0.14, 1.4, 1.35], [-0.02, 1.36, 1.0], [0, 1.08, -1.9], 43, [0, 1.15, -1.9]), [P('himSpy', -0.5, (tl, t) => ({ expr: 'grin', gaze: 0.6, talk, arms: 'give', bob, ...SPY })), P('boss', 0.46, (tl, t) => ({ expr: 'grin', gaze: -0.6, arms: 'lead', bob }), -2.05)], { act: () => show('ctable', 0, 0, -1.45) }),
  // "without immediately recognising who I was."
  S(37.84, 'caf', 'whip 1', on(0.42, -2.05, HB + 0.14, 3.0, 2.55, 0.08, 40), [P('boss', 0.46, (tl, t) => ({ expr: t < 38.2 ? 'neutral' : t < 39.1 ? 'squint' : 'grin', gaze: -0.6, talk: t > 38.3 && t < 38.9, arms: t < 39.1 ? 'idea' : 'clap' }), -2.05)], { act: (t) => { show('ctable', 0, 0, -1.45); say('bwho', t, 38.3, 0.2, 1.94, -1.85, 0.64, 39.15); } }),
  // "It was a risky"  - the moustache has its own plans
  S(39.74, 'caf', 'whip -1', on(-0.5, -1.95, HA, 2.0, 1.6, 0.08, 38), [P('himSpy', -0.5, (tl, t) => ({ expr: t < 39.95 ? 'grin' : 'awkward', gaze: t < 40.0 ? 0.6 : 0.2, gazeY: t < 40.0 ? 0 : 0.7, arms: t < 40.45 ? 'down' : 'eat', sweat: true, stache: 1, fedora: 1, mono: 1, stR: 0.62 * backOut(seg(t, 39.88, 40.1)) * (1 - smooth(seg(t, 40.42, 40.6))), stX: 22 * seg(t, 39.88, 40.1) * (1 - seg(t, 40.42, 40.6)), stY: 26 * seg(t, 39.88, 40.1) * (1 - seg(t, 40.42, 40.6)) }))], { act: () => {} }),
  // "and unconventional approach,"  - she sees everything
  S(40.6, 'caf', 'pull', mv([0.1, 1.36, 1.3], [0.24, 1.32, 0.95], [0.1, 1.1, -1.9], 44, [0.1, 1.1, -1.9]), [P('her', -0.34, (tl, t) => ({ expr: 'judge', gaze: 0.9, arms: 'cheeks', prop: 'news' }), -1.6, (tl, t) => -0.02), P('himSpy', 0.46, (tl, t) => ({ expr: 'fake', gaze: -0.4, arms: 'shrug', sweat: true, ...SPY }), -2.35)], { act: (t) => { show('plant', -0.8, 0, -1.35, 1.1); show('ctable', 0.95, 0, -1.85); } }),
  // "but I wanted the"
  S(41.76, 'sq', 'pull', mv([-0.1, 1.42, 1.5], [0.04, 1.44, 1.15], [0, 1.4, -2.0], 45, [0, 1.3, -1.7]), [P('himSpy', -0.5, (tl, t) => ({ expr: 'sly', gaze: 0, talk, arms: 'zip', ...SPY }), -1.55), P('her', 0.5, (tl, t) => ({ expr: 'happy', gaze: -0.5, arms: 'hold' }), -1.55)], { act: () => curtains(0) }),
  // "situation brought into the open."
  S(42.56, 'sq', 'pull', mv([0.12, 1.5, 1.75], [-0.02, 1.5, 1.35], [0, 1.36, -2.2], 47, [0, 1.4, -2.3]), [P('boss', 0, (tl, t) => ({ expr: t < 43.25 ? 'neutral' : 'scream', gaze: 0, arms: 'hold', prop: 'sack', sweat: t > 43.3, bob: t > 43.3 }), -2.7, 0.24), P('himSpy', -0.76, (tl, t) => ({ expr: 'grin', gaze: 0.6, arms: 'point', ...SPY }), -1.6), P('her', 0.76, (tl, t) => ({ expr: 'laugh', gaze: -0.6, arms: 'clap', bob }), -1.6)], { act: (t) => { curtains(easeOut(seg(t, 42.9, 43.35))); if (t > 43.0) show('halo', 0, 1.5, -3.0, 1.0 * pop(t, 43.1, 0.4)); }, conf: 43.3 }),
  // ================= PAYOFF
  // "The real issue was simple:"
  S(44.0, 'wrk', 'pull', mv([0.14, 1.36, 1.0], [-0.02, 1.32, 0.65], [0, 1.24, -2.1], 45, [0, 1.3, -2.0]), [P('himWork', -0.5, { expr: 'neutral', gaze: 0, arms: 'point', talk }, -1.75), P('herWork', 0.5, { expr: 'judge', gaze: 0, arms: 'cross' }, -1.75)], { act: (t) => { num('nwork', t, 44.36, 0, 1.72, -2.1, 0.9); } }),
  // "people had worked, completed their jobs,"
  S(45.3, 'wrk', 'pull', mv([-0.4, 1.5, 1.35], [0.3, 1.46, 1.15], [-0.2, 1.05, -2.0], 47, [0, 1.1, Z0], 0.005, [0.2, 1.05, -2.0]), [P('w1', -0.98, { expr: 'happy', arms: 'hold', bob }, -2.2), P('himWork', -0.5, { expr: 'grin', arms: 'mug', prop: 'mallet', bob, gaze: 0.3 }), P('herWork', 0.02, { expr: 'happy', arms: 'clap', bob }), P('w2', 0.52, { expr: 'happy', arms: 'hold', bob }, -2.2), P('w3', 1.0, { expr: 'grin', arms: 'hips', bob }, -2.2)], { noFit: true, act: (t) => belt(t, 0.9, 1) }),
  // "and deserved to be paid."
  S(47.02, 'wrk', 'push', mv([0.1, 1.36, 1.15], [-0.03, 1.32, 0.8], [0, 1.16, -1.95], 46, [0, 1.1, Z0]), [P('w4', -0.74, { expr: 'angry', arms: 'fists', bob }, -2.4, 0.06), P('w1', 0.74, { expr: 'angry', arms: 'fists', bob }, -2.4, 0.06), P('himWork', -0.36, (tl, t) => ({ expr: t < 47.95 ? 'judge' : 'angry', gaze: 0, talk, arms: 'give' }), -1.8), P('herWork', 0.36, (tl, t) => ({ expr: 'angry', gaze: 0, arms: 'give' }), -1.8)], { noFit: true, act: (t) => { num('npaid', t, 47.95, 0, 1.92, -1.9, 0.86); } }),
  // "My former employer had apparently"
  S(48.42, 'off', 'pull', mv([0.62, 1.42, 1.2], [0.44, 1.38, 0.8], [0.44, 1.14, -1.8], 43, [0.46, 1.25, -1.98]), [P('boss', 0.46, (tl, t) => ({ expr: t < 49.4 ? 'smug' : 'yawn', gaze: 0.3, arms: 'hips' }), Bz)], { act: (t) => { desk(); show('boots', 0.3, DY, -1.3, 1, 0.12 * Math.sin(t * 3)); show('sack3', 0.86, DY, -1.5, 1); show('mug', 0.5, DY, -1.3, 1.1); } }),
  // "hoped everyone would eventually"
  S(49.78, 'cor', 'pull', mv([-0.5, 1.46, 1.3], [0.24, 1.42, 1.1], [-0.24, 1.08, -2.1], 46, [0, 1.1, -2.0], 0.005, [0.2, 1.08, -2.1]), [P('w1', -1.0, { expr: 'tired', arms: 'down' }, -2.25), P('w4', -0.52, { expr: 'sad', arms: 'down' }, -2.0), P('w3', 0, { expr: 'yawn', arms: 'down' }, -2.25), P('w2', 0.5, { expr: 'tired', arms: 'down' }, -2.0), P('her', 1.0, { expr: 'bored', arms: 'cross' }, -2.1)], { noFit: true, act: (t) => { show('shut', 0, 1.85, -3.2); payDraw('NEXT YEAR'); show('paysign', 0, 2.42, -2.7, 1.02); show('web0', -0.86, 1.6, -1.9, 0.9); show('web1', 0.34, 1.62, -1.9, 1.0, Math.PI); show('web2', 0.36, 1.02, -1.88, 0.7); show('web3', -0.28, 1.0, -1.85, 0.66, Math.PI); } }),
  // "give up. But"
  S(50.96, 'off', 'pull', mv([-0.16, 1.4, 1.35], [0.02, 1.34, 1.0], [0.0, 1.1, -1.8], 43, [0, 1.15, -1.8]), [P('boss', -0.32, (tl, t) => ({ expr: 'grin', gaze: 0.7, gazeY: 0.6, arms: 'point', bob }), -1.95)], { act: (t) => { show('shred', 0.32, 0, -1.6, 1.05); show('file3', 0.32, lerp(1.2, 0.72, seg(t, 51.0, 51.56)), -1.6, 0.95, 0, 0.03 * Math.sin(t * 50)); } }),
  // "I wasn't prepared to let the matter disappear."  - not this time
  S(51.6, 'off', 'push', mv([0.14, 1.36, 1.95], [0.04, 1.32, 1.55], [0.06, 1.1, -1.7], 44, [0.1, 1.15, -1.7]), [P('boss', 0.56, (tl, t) => ({ expr: t < 52.1 ? 'grin' : 'shock', gaze: -0.7, arms: t < 52.1 ? 'clap' : 'cheeks', bob: t < 52.1 }), -2.15), P('himSpy', (tl, t) => lerp(-1.6, -0.42, backOut(seg(t, 51.72, 52.04), 1.1)), (tl, t) => ({ expr: t < 52.2 ? 'angry' : 'smug', gaze: t < 52.2 ? 0.8 : 0, talk: t > 52.3, arms: t < 52.26 ? 'take' : 'hold', prop: t < 52.26 ? undefined : 'file', ...SPY }), -1.72)], { noFit: true, act: (t) => { show('shred', 0.16, 0, -1.6, 0.9); if (t < 52.26) { const k = easeInOut(seg(t, 52.06, 52.26)); show('file3', lerp(0.16, -0.42, k), lerp(0.56, 0.9, k) + 0.25 * Math.sin(k * Math.PI), lerp(-1.6, -1.5, k), 0.95, 0, 0.03 * Math.sin(t * 50) * (1 - k) - 0.5 * Math.sin(k * Math.PI)); } }, stars: [-0.42, 1.0, -1.55, 52.28] }),
  // "Would you go to unusual lengths"  - unusual lengths
  S(53.62, 'room', 'pull', { a: V(0.05, 1.22, 0.05), b: V(-0.02, 1.26, 1.5), look: V(0, 1.12, Z0), fov: 40, focus: V(0, 1.15, Z0), ap: 0.006 }, [P('himSpy', 0, (tl, t) => ({ expr: t < 54.5 ? 'sly' : t < 55.0 ? 'full0' : 'smug', gaze: t < 54.5 ? 0 : t < 55.0 ? Math.sin(t * 9) * 0.8 : 0, talk: t > 54.0 && t < 54.5, arms: t < 54.5 ? 'point' : t < 55.0 ? 'down' : 'hips', ...SPY }))], { act: (t) => { const k = easeInOut(seg(t, 54.5, 55.25)); if (k > 0) longStache(0, 1.075, -1.925, 0.15 + 0.5 * k + 0.012 * Math.sin(t * 20) * k); } }),
  // "to recover money someone owed you?"  - and the last move flies at the money bag, into frame 1
  S(55.46, 'off', 'pull', mv([-0.04, 1.42, 2.5], [0.04, 1.4, 2.05], [0.03, 1.14, -1.8], 44, [0.1, 1.15, -1.8], 0.006, [0.1, 1.2, -1.8]), [P('boss', 0.62, (tl, t) => ({ expr: 'zz', gaze: 0, arms: 'down', sleep: true }), -2.05, (tl, t) => -0.12 + 0.015 * Math.sin(t * 3)), P('himSpy', -0.62, (tl, t) => ({ expr: t < 56.6 ? 'squint' : 'grin', gaze: 0.8, gazeY: -0.3, arms: 'give', ...SPY }), -1.7), P('her', -0.2, (tl, t) => ({ expr: t < 56.6 ? 'full0' : 'laugh', gaze: 0.8, arms: t < 56.6 ? 'cover' : 'clap' }), -2.3)], { noFit: true, act: (t) => { desk(0.6); const k = easeInOut(seg(t, 55.75, 56.9)), sx = lerp(0.46, 0.16, k) + 0.03 * Math.sin(t * 5) * k, sy = DY + 0.62 * k, tipX = 0.2 + 0.05 * k, tipY = 1.98; show('sack3', sx, sy, -1.4, 1, 0, 0.1 * Math.sin(t * 5 + 0.6) * k); const rx = -0.46, ry = 0.86, len = Math.hypot(tipX - rx, tipY - ry), g = show('rod', rx, ry, -1.5, 1, 0, -Math.atan2(tipX - rx, tipY - ry)); g.scale.y = len / 1.5; const lx = sx - tipX, ly = tipY - (sy + 0.35); const q = show('fline', tipX, tipY, -1.45, 1, 0, Math.atan2(lx, ly)); q.scale.y = Math.hypot(lx, ly); say('bzz', t, 55.6, 0.58, 1.92, -1.95, 0.5); } }),
];
export const total = 57.6;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || s.noFit || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.map((c) => c[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.62) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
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
  for (const k in DYN) DYN[k].visible = false; for (const m of air) m.visible = false;
  SETS.wrk.g.getObjectByName('ship').visible = s.at !== 44.0 && s.at !== 47.02;
  if (s.act) s.act(t);
  confetti.forEach((m, i) => { const at = s.conf, zz = 0, q = at !== undefined ? t - at - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), zz - 2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1, k0 = s.starS ?? 1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = k0 * (0.28 + 0.34 * easeOut(clamp(q / 0.6))); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(k0 * Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false; const B = s.burst; if (!B) return; const b = B[i % B.length], q = t - b[3], lay = Math.floor(i / B.length); if (q < 0 || q > 0.24 || lay > 1) return; m.visible = true; m.position.set(b[0], b[1], b[2] + 0.01 * lay); m.scale.setScalar((0.5 + 4 * q) * (lay ? 0.6 : 1)); m.material.opacity = 1 - q / 0.24; });
  qMarks.forEach((m, i) => { const Q = s.q, q = Q ? t - Q[3] - i * 0.18 : -1; m.visible = q > 0; if (q <= 0) return; m.position.set(Q[0] + (i - 2) * 0.2, Q[1] + 0.12 * Math.cos((i - 2) * 0.8) + 0.03 * Math.sin(t * 3 + i), Q[2]); m.scale.setScalar(Math.max(0.01, backOut(clamp(q / 0.2)))); m.rotation.z = 0.15 * Math.sin(t * 2.4 + i * 2); });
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
  const tr = transAt(s, t); camera.fov = c.fov * tr.fov;
  if (tr.push) { const fw = lookV.clone().sub(eye).normalize(); eye.addScaledVector(fw, tr.push); lookV.addScaledVector(fw, tr.push); }
  camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(lookV); if (tr.yaw) camera.rotateY(-tr.yaw); if (s.roll) camera.rotateZ(s.roll(t));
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
const KEYWORDS = new Set(['refused', 'pay', 'money', 'situation', 'different', 'worked', 'responsibilities', 'salary', 'payment', 'complicated', 'delaying', 'excuses', 'promises', 'never', 'payments', 'realised', 'asking', 'anywhere', 'records', 'owed', 'conversations', 'details', 'employer', 'seriously', 'unusual', 'false', 'identity', 'boss', 'engage', 'recognising', 'risky', 'unconventional', 'open', 'real', 'simple', 'completed', 'jobs', 'deserved', 'paid', 'everyone', 'give', "wasn't", 'disappear', 'lengths', 'recover']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'-]/g, ''); w.hi = !hit && KEYWORDS.has(k); if (w.hi) hit = true; }); });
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

