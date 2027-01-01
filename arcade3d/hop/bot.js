// Plays Hop Home by itself: looks a few seconds ahead through all steps it could take and takes the first one of a way that stays dry.
import { HOP, WX, ROWS, NESTS, wet } from './sim.js';
export function createBot(S) {
  const Q = .18, N = 26, MOVES = [[0, 1], [1, 0], [-1, 0], [0, 0], [0, -1]]; let wait = 0;
  function plan() { const h = S.hero, free = NESTS.filter((n, i) => !S.nests[i]); let best = null, bs = -1e9, layer = [{ r: h.r, x: h.x, f: null, d: 0 }]; const seen = new Set();
    for (let k = 0; k < N && layer.length; k++) { const next = [], t = k * Q; for (const s of layer) for (let m = 0; m < 5; m++) { const [dx, dy] = MOVES[m], r = s.r + dy, l = S.lanes[r]; if (!l) continue; const here = S.look(s.r, s.x, t); if (!here.ok) continue; let x = s.x + dx; if (dx || dy) { if (l.k !== 'log' && l.k !== 'pad') x = Math.round(x); if (Math.abs(x) > WX + .5 || !S.can(r, x)) continue; if (r === s.r && here.v) x += here.v * HOP; } else x += here.v * Q; const fell = S.stones.some(q => q.r === r && Math.abs(q.x - x) < 1 && q.t > t - .1 && q.t < t + Q + .35); if (fell) continue;
      let ok = true, v = 0; if (dx || dy) { const a = S.look(r, x, t + HOP + .01), b = S.look(r, x + (a.v || 0) * (Q - HOP), t + Q + .1); if (!a.ok || !b.ok) ok = false; if (dx && !S.look(r, x, t).ok && !wet(l.k)) ok = false; v = a.v || 0; x += v * (Q - HOP); } else if (!S.look(r, x, t + Q + .1).ok) ok = false; if (!ok || Math.abs(x) > WX + 1) continue;
      const key = r + ',' + Math.round(x * 3) + ',' + k; if (seen.has(key)) continue; seen.add(key); const f = s.f || [dx, dy], score = r * 10 - Math.min(...free.map(n => Math.abs(n - x))) * (r > 6 ? 1.4 : .4) - k * .35 - (Math.abs(x) > 5.4 ? 2 : 0) - (wet(l.k) ? .5 : 0) + (r === ROWS ? 60 : 0); if (score > bs) { bs = score; best = f; } if (r < ROWS) next.push({ r, x, f }); } layer = next; }
    return best || [0, 0]; }
  return () => { if (S.hero.hop || !S.hero.alive || S.state !== 'play') return { dx: 0, dy: 0 }; if (--wait > 0) return { dx: 0, dy: 0 }; wait = 9; const [dx, dy] = plan(); return { dx, dy }; };
}
