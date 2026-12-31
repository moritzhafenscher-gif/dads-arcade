// node test/plants.mjs - checks the rules of placing: nothing tall where feet walk, nothing floats, same every time
import * as R from '../js/route.js'; import * as W from '../js/plants-worker.js';
const sun = [-0.599875, 0.224951, -0.767809], a = await W.build(sun), names = Object.keys(W.K), B = W.BOX;
console.log({ real: a.real, ms: Math.round(a.ms), loadMs: Math.round(a.loadMs), total: a.total, MB: a.data.byteLength / 1e6, count: Object.fromEntries(names.map((n, k) => [n, a.count[k]])), lost: a.lost });
let walk = 0, floats = 0, empty = 0, worst = 0; const L = {}, bins = new Uint16Array(Math.ceil(R.LENGTH) * 4);
for (let i = 0; i < a.total; i++) {
  const [p, q, r, w] = a.data.subarray(i * 4, i * 4 + 4), k = q >>> 26 & 15, x = B.x + (p & 1048575) / 1048575 * B.w, z = B.z + ((p >>> 20) | (q & 255) << 12) / 1048575 * B.w, y = B.y + (q >>> 8 & 262143) / 262143 * B.h, size = (r >>> 8 & 255) / 255 * W.SIZE[k];
  if (!R.locate(x, z, 24, L) || !L.on) continue; const lim = W.tallLimit(L.piece, L.hw), d = L.hw - Math.abs(L.t);
  if ([0, 1, 3, 4].includes(k)) { if (d > lim + .17) { walk++; console.log('walk', names[k], L.piece.id, L.s.toFixed(2), L.t.toFixed(2), L.hw.toFixed(2)); } worst = Math.max(worst, d / L.hw); }
  if (k !== 5) { let up = y - L.y; if (L.piece.kind === 'stairs' && !(k === 6 && up > -.02 && up < .3) && Math.abs(up) > .016) { const e = y - R.height(L.s - .04, 0), g = y - R.height(L.s + .04, 0); if (Math.abs(e) < Math.abs(up)) up = e; if (Math.abs(g) < Math.abs(up)) up = g; }  // the foot of a riser belongs to the tread below
    if (up > (k === 6 ? .3 : .016) || up < -.05) { floats++; if (floats < 6) console.log('floats', names[k], L.piece.id, L.s.toFixed(2), L.t.toFixed(2), up.toFixed(3)); } }
  bins[Math.min(bins.length - 1, Math.floor(L.s) * 4 + Math.min(3, Math.floor((L.t / L.hw + 1) * 2)))]++;
}
for (let i = 0; i < bins.length - 4; i++) { const p = R.pieceAt((i >> 2) + .5); if (!bins[i] && !['gap', 'keep', 'tower'].includes(p.kind)) empty++; }
const b = await W.build(sun); let same = b.total === a.total; for (let i = 0; same && i < a.data.length; i += 7) same = a.data[i] === b.data[i];
console.log({ tallWhereFeetWalk: walk, floats, emptyQuarterMetres: empty, same }); if (walk || floats || !same || a.total > 4e5) { console.log('FAIL'); process.exit(1); }
