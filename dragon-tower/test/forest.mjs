// node test/forest.mjs : grows all models, plants the forest and checks the rules
import { growTree, MODELS } from '../js/forest-trees.js';
let sum = [0, 0], t0 = performance.now(), B = 0;
for (let m = 0; m < MODELS; m++) { const t = performance.now(), g = growTree(m); g.lods.forEach((l, i) => { sum[i] += l.idx.length / 3; for (const k in l) B += l[k].byteLength; }); console.log(m, g.kind, 'tris', g.lods.map(l => l.idx.length / 3).join(' / '), 'r', g.radius.toFixed(1), 'top', g.top.toFixed(1), 'crown from', g.bottom.toFixed(1), (performance.now() - t).toFixed(0) + ' ms'); }
console.log('mean tris', sum.map(s => Math.round(s / MODELS)), 'MB', (B / 1e6).toFixed(1), 'ms', Math.round(performance.now() - t0));
if (process.argv[2] !== 'trees') await import('./forest-places.mjs');
