// Plays Night Siege by itself: steps out of the way of what flies, aims ahead of the nearest creature. Looks often enough, but not faster than a person.
import { BALE } from './sim.js';
export function createBot(S) {
  let t = 0, o = { x: 0, aim: 0, fire: false }; const { abs, atan2, hypot, min, max } = Math, old = new Map();
  return () => {
    if (--t > 0) return o; t = 7; const h = S.hero, risk = x => { let q = abs(x) * .004; for (const b of S.bombs) { const u = b.d / b.v; if (u > -.05 && u < 1.1) { const d = abs(b.x + b.vx * u - x); if (d < 1.5) q += (1.5 - d) * 2 / (u + .25); } } for (const f of S.foes) { const o = old.get(f.id), v = o ? (o.d - f.d) * 120 / 7 : 0, vx = o ? (f.x - o.x) * 120 / 7 : 0; if (v > 1 && f.d < 16) { const u = f.d / v, d = abs(f.x + vx * min(u, .5) - x) - f.r; if (d < 1.3) q += (1.3 - d) * 2 / (u + .3); } } return q; };
    let best = null, bs = 1e9; for (const f of S.foes) { if (f.ghost || abs(f.x) > 18) continue; const p = old.get(f.id), u = f.d / 44, vx = p ? max(-9, min(9, (f.x - p.x) * 120 / 7)) : 0, tx = f.x + vx * u, s = f.d * (f.kind > 2 ? .5 : 1) + abs(tx - h.x) * .8; if (s < bs) { bs = s; best = { x: tx, d: f.d }; } }
    const want = S.gifts.length && S.gifts[0].d < 14 ? S.gifts[0].x : best ? best.x * .8 : 0; let bx = h.x, bq = 1e9; for (let k = -6; k <= 6; k++) { const x = h.x + k * .6; if (abs(x) > 16.2) continue; const q = risk(x) + abs(x - want) * .05 + abs(k) * .004; if (q < bq) { bq = q; bx = x; } }
    const aim = best ? atan2(best.x - h.x, best.d - .5) : 0; let clear = true; for (const b of S.bales) { const x = h.x + Math.tan(aim) * (BALE.d + .8); if (abs(x - b.x) < BALE.nx * BALE.s / 2 && b.hp.some((v, i) => v && abs((i % BALE.nx + .5 - BALE.nx / 2) * BALE.s + b.x - x) < .4)) clear = false; } if (!clear && bq < .4) { let m = 99; for (const b of S.bales) for (const s of [-1, 1]) { const x = b.x + s * 2.5; if (abs(x - h.x) < abs(m - h.x)) m = x; } bx = m; }
    old.clear(); for (const f of S.foes) old.set(f.id, { x: f.x, d: f.d }); o = { x: abs(bx - h.x) < .15 ? 0 : max(-1, min(1, (bx - h.x) * 1.6)), aim, fire: !!best && clear }; return o;
  };
}
