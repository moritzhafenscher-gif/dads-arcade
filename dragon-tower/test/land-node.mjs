// node test/land-node.mjs : checks the ground against the path, the view of the sun, and the speed
import * as R from '../js/route.js'; import * as L from '../js/land-height.js';
let t = performance.now(); await L.loadLand(); console.log('load ms', (performance.now() - t).toFixed(0));
let bad = 0, hi = -99, side = [], p = {}; const byPiece = {};
for (let s = 0; s <= R.LENGTH; s += .5) { const hw = R.halfWidth(s), pc = R.pieceAt(s), y = R.rampY(s); let m = byPiece[pc.id] ??= [99, -99, 99, -99];
  for (let q = -hw - .5; q <= hw + .5; q += .5) { R.at(s, q, p); const c = L.landHeight(p.x, p.z) - Math.min(R.height(s, Math.max(-hw, Math.min(hw, q))), y); if (c > -1) { if (bad++ < 5) console.log('too high at', s, q.toFixed(1), c.toFixed(2)); } m[0] = Math.min(m[0], c); m[1] = Math.max(m[1], c); }
  for (const q of [-1, 1]) for (const e of [.6, 1.5, 3]) { R.at(s, q * (hw + e), p); const l = R.locate(p.x, p.z, 8); if (l && l.dist < hw + .4) continue; const c = L.landHeight(p.x, p.z) - y; m[2] = Math.min(m[2], c); m[3] = Math.max(m[3], c); } }
console.log('places under the path less than 1 m below it:', bad); console.log('piece: under min/max | beside min/max, metres from the path'); for (const k in byPiece) console.log(k.padEnd(8), byPiece[k].map(v => v.toFixed(1)).join('  '));
let worst = -90; for (let s = 0; s <= R.LENGTH; s += 25) for (let a = 26; a <= 50; a += 3) { R.at(s, 0, p); const t = a * Math.PI / 180; for (let d = 25; d < 11000; d *= 1.015) worst = Math.max(worst, Math.atan2(L.landHeight(p.x - Math.sin(t) * d, p.z - Math.cos(t) * d) - p.y - 1.6, d) * 57.3); }
console.log('highest skyline within 12 degrees of the sun, degrees (sun 13):', worst.toFixed(1));
for (let k = 0; k < 2; k++) { t = performance.now(); let a = 0; const r = R.rng(5); for (let i = 0; i < 1e6; i++) a += L.landHeight((r() - .5) * 1500, -264 + (r() - .5) * 1500); console.log('1e6 landHeight ms', (performance.now() - t).toFixed(0)); }
