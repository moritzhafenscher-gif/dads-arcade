// node test/sound.mjs  - the bank: finite, no jump at start, end or loop seam; the score: minutes of it without a page
import { BANK, make, KOTO } from '../js/sound-dsp.js'; import { createMusic } from '../js/sound-music.js'; import { MOVES } from '../js/moves.js';
let bad = 0; const fail = m => { bad++; console.error('FAIL', m); }, LOOPS = ['wind', 'ear', 'leaves', 'cloth', 'howl', 'drone'];
for (const rate of [44100, 48000]) BANK.forEach(([n, c], i) => { for (let k = 0; k < c; k++) for (const x of make(i, k, rate)) {
  let p = 0, d = 0; for (let j = 0; j < x.length; j++) { if (!Number.isFinite(x[j])) return fail(n + ' not finite'); p = Math.max(p, Math.abs(x[j])); if (j) d = Math.max(d, Math.abs(x[j] - x[j - 1])); }
  if (n.startsWith('rm')) continue; if (LOOPS.includes(n)) { if (Math.abs(x[0] - x[x.length - 1]) > d) fail(n + ' seam'); } else if (Math.abs(x[0]) > .003 || Math.abs(x[x.length - 1]) > .003 || p > .901) fail(`${n} ${k} start ${x[0]} end ${x[x.length - 1]} peak ${p}`);
} });
const run = (sec, combat, boss, seed) => { const ev = [], m = createMusic((n, k, t, g, pan, o) => ev.push({ n, k, t, g, o }), seed); for (let t = 0; t < sec; t += 1 / 60) m.tick(t, .3, combat(t), boss(t)); return ev.sort((a, b) => a.t - b.t); };
const dawn = run(600, () => 0, () => false, 7); let sound = 0, end = 0; for (const e of dawn) { const l = e.n === 'flute' ? 9 : 2.2; sound += Math.max(0, e.t + l - Math.max(end, e.t)); end = Math.max(end, e.t + l); }
const names = 'd g a bes d\' es\' g\' a\' bes\' d\'\' es\'\''.split(' '); console.log('dawn 10 min:', dawn.filter(e => e.n === 'koto').length, 'plucks,', dawn.filter(e => e.n === 'flute').length, 'flute phrases,', Math.round(100 - sound / 6), '% silence'); console.log(' first plucks:', dawn.filter(e => e.n === 'koto').slice(0, 22).map(e => e.t.toFixed(1) + ' ' + names[e.k] + (e.o.bend ? '^' : '')).join(' | '));
const fight = run(180, t => t < 5 ? 0 : Math.min(1, .15 + t / 60), t => t > 90, 7), bars = {}; for (const e of fight) { if (!Number.isFinite(e.t + e.g)) fail('note'); (bars[e.n] ??= 0); bars[e.n]++; } console.log('fight 3 min:', bars); const late = fight.filter((e, i) => i && e.t < 0).length; if (late) fail('late');
// what a boss bar pair looks like, and that long fights do not repeat: compare all bars of 2.6 s
const sig = new Map(); for (let b = 0; b < 32; b++) { const a = 95 + b * 60 / 92 * 4, s = fight.filter(e => e.t >= a - .02 && e.t < a + 60 / 92 * 4 - .02 && e.n !== 'koto').map(e => e.n[0] + Math.round((e.t - a) / (15 / 92))).join(''); sig.set(s, (sig.get(s) || 0) + 1); } console.log('32 boss bars,', sig.size, 'different, most repeated', Math.max(...sig.values()));
process.exit(bad ? 1 : 0);
