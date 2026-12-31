// The only file that knows where the path of Dragon Tower runs. No three.js, so it
// works in the page, in workers and in node.
//
// World: metres, y up. Heading 0 walks towards -z. A positive turn bends LEFT.
// s = metres walked along the middle of the path, t = metres to the RIGHT of it.
export const STEP = 0.25;

// One line per piece. len m | turn degrees | rise m | hw = half the walkable width in m
// kinds: paved, stairs, court (fighting place), gap (planks over a hole), tower (gatehouse), arena (boss), keep (Dragon Tower)
export const PIECES = [
  { id: 'start',   kind: 'court',  len: 16, turn: 0,   rise: 0,   hw: 5 },
  { id: 'p1',      kind: 'paved',  len: 26, turn: 18,  rise: 0.6, hw: 2.45 },
  { id: 's1',      kind: 'stairs', len: 14, turn: 0,   rise: 4,   hw: 2.45 },
  { id: 'tower1',  kind: 'tower',  len: 17, turn: 0,   rise: 0,   hw: 2.45 },
  { id: 'court1',  kind: 'court',  len: 22, turn: 0,   rise: 0,   hw: 7 },
  { id: 'p2',      kind: 'paved',  len: 24, turn: -30, rise: 0.8, hw: 2.45 },
  { id: 's2',      kind: 'stairs', len: 18, turn: 0,   rise: 6,   hw: 2.45 },
  { id: 'p3',      kind: 'paved',  len: 16, turn: -20, rise: 0,   hw: 2.45 },
  { id: 'tower2',  kind: 'tower',  len: 17, turn: 0,   rise: 0,   hw: 2.45 },
  { id: 'court2',  kind: 'court',  len: 24, turn: 0,   rise: 0,   hw: 7 },
  { id: 'p4',      kind: 'paved',  len: 20, turn: 35,  rise: -0.6,hw: 2.45 },
  { id: 'gap1',    kind: 'gap',    len: 6,  turn: 0,   rise: 0,   hw: 2.45 },
  { id: 'p5',      kind: 'paved',  len: 14, turn: 10,  rise: 0,   hw: 2.45 },
  { id: 's3',      kind: 'stairs', len: 22, turn: 0,   rise: 7.5, hw: 2.45 },
  { id: 'tower3',  kind: 'tower',  len: 17, turn: 0,   rise: 0,   hw: 2.45 },
  { id: 'court3',  kind: 'court',  len: 22, turn: 0,   rise: 0,   hw: 7 },
  { id: 'p6',      kind: 'paved',  len: 32, turn: -40, rise: 1.4, hw: 2.45 },
  { id: 's4',      kind: 'stairs', len: 16, turn: 0,   rise: 5,   hw: 2.45 },
  { id: 'tower4',  kind: 'tower',  len: 17, turn: 0,   rise: 0,   hw: 2.45 },
  { id: 'court4',  kind: 'court',  len: 24, turn: 0,   rise: 0,   hw: 7 },
  { id: 'p7',      kind: 'paved',  len: 22, turn: 25,  rise: 0.5, hw: 2.45 },
  { id: 's5',      kind: 'stairs', len: 26, turn: 0,   rise: 9,   hw: 2.45 },
  { id: 'p8',      kind: 'paved',  len: 14, turn: 15,  rise: 0,   hw: 2.45 },
  { id: 'tower5',  kind: 'tower',  len: 17, turn: 0,   rise: 0,   hw: 2.45 },
  { id: 's6',      kind: 'stairs', len: 24, turn: 0,   rise: 8,   hw: 3.6 },
  { id: 'arena',   kind: 'arena',  len: 36, turn: 0,   rise: 0,   hw: 14 },
  { id: 'keep',    kind: 'keep',   len: 28, turn: 0,   rise: 0,   hw: 2.45 },
];
export const TOWER_BODY = 11;     // the gatehouse itself: the middle 11 m of its 17 m piece
export const PASSAGE_HW = 1.5;    // half width of the passage through a gatehouse
export const PASSAGE_TOP = 3.7;   // height of the passage at the top of the arch
export const PLANK_HW = 0.8;      // half width of the planks over a gap
export const GAP_DEPTH = 7;       // how far you fall beside the planks
export const RAMP = 3;            // courts open and close to their full width over this many metres
export const PARAPET_H = 1.05, PARAPET_W = 0.45;
export const WALL_H = 6;          // height of the outer wall face below the path

const smooth = u => u * u * (3 - 2 * u);
export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export const LENGTH = PIECES.reduce((a, p) => a + p.len, 0);
export const N = Math.round(LENGTH / STEP) + 1;
export const X = new Float64Array(N), Z = new Float64Array(N), H = new Float64Array(N); // middle line and heading (radians)
export const Y = new Float32Array(N);        // height, stairs as a ramp (for the camera and for soft blending)
export const HW = new Float32Array(N);       // half walkable width
export const PIECE = new Uint8Array(N);      // index into PIECES
export const STEPS = [];                     // every stair step: { s0, s1, y, piece } with its tread height y
{
  let s0 = 0, y0 = 0, h0 = 0;
  PIECES.forEach((p, k) => {
    p.index = k; p.s0 = s0; p.s1 = s0 + p.len; p.y0 = y0; p.y1 = y0 + p.rise; p.h0 = h0; p.h1 = h0 + p.turn * Math.PI / 180;
    if (p.kind === 'stairs') { // uneven steps of 17 to 23 cm; the first riser stands 0.5 m into the piece
      const r = rng(900 + k), n = Math.round(p.rise / 0.2), hs = Array.from({ length: n }, () => 0.176 + r() * 0.048), ds = Array.from({ length: n }, () => 0.9 + r() * 0.2);
      const kh = p.rise / hs.reduce((a, b) => a + b), kd = (p.len - 1) / ds.reduce((a, b) => a + b);
      let s = s0 + 0.5, y = y0; p.steps = [];
      for (let i = 0; i < n; i++) { y += hs[i] * kh; const e = i === n - 1 ? p.s1 : s + ds[i] * kd; const st = { s0: s, s1: e, y, piece: k }; p.steps.push(st); STEPS.push(st); s = e; }
    }
    s0 = p.s1; y0 = p.y1; h0 = p.h1;
  });
  for (let i = 0; i < N; i++) {
    const s = i * STEP; let k = PIECES.findIndex(p => s < p.s1); if (k < 0) k = PIECES.length - 1;
    const p = PIECES[k], u = (s - p.s0) / p.len;
    PIECE[i] = k; H[i] = p.h0 + (p.h1 - p.h0) * smooth(u);
    Y[i] = p.kind === 'stairs' ? p.y0 + p.rise * Math.min(1, Math.max(0, (s - p.s0 - 0.5) / (p.len - 1))) : p.y0 + p.rise * smooth(u);
    let hw = p.hw;
    if (p.kind === 'court' || p.kind === 'arena') { const e = Math.min(k ? s - p.s0 : 99, p.s1 - s) / RAMP; hw = e >= 1 ? p.hw : 2.45 + (p.hw - 2.45) * smooth(Math.max(0, e)); }
    HW[i] = hw;
    if (i) { const m = (H[i] + H[i - 1]) / 2; X[i] = X[i - 1] - Math.sin(m) * STEP; Z[i] = Z[i - 1] - Math.cos(m) * STEP; }
  }
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const mix = (A, s) => { const f = clamp(s / STEP, 0, N - 1.000001), i = Math.floor(f); return A[i] + (A[i + 1] - A[i]) * (f - i); };
export const pieceAt = s => PIECES[PIECE[clamp(Math.floor(s / STEP + 1e-6), 0, N - 1)]];
export const headingAt = s => mix(H, s);
export const rampY = s => mix(Y, s);            // smooth height, stairs as a ramp

/** Half of the free width at s. Inside gatehouses it is the passage. */
export function halfWidth(s) {
  const p = pieceAt(s);
  if (p.kind === 'tower' && Math.abs(s - (p.s0 + p.s1) / 2) < TOWER_BODY / 2) return PASSAGE_HW;
  return mix(HW, s);
}
/** Exact height under a foot at (s, t). Beside the planks of a gap this is the bottom of the hole. */
export function height(s, t = 0) {
  const p = pieceAt(s);
  if (p.kind === 'stairs') {
    const a = p.steps; if (s < a[0].s0) return p.y0;
    let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m].s0 <= s) lo = m; else hi = m - 1; }
    return a[lo].y;
  }
  if (p.kind === 'gap' && s > p.s0 + 1 && s < p.s1 - 1 && Math.abs(t) > PLANK_HW) return p.y0 - GAP_DEPTH;
  return mix(Y, s);
}
/** World place of (s, t). */
export function at(s, t = 0, out = {}) {
  const h = mix(H, s), c = Math.cos(h), n = Math.sin(h);
  out.x = mix(X, s) + c * t; out.z = mix(Z, s) - n * t; out.y = height(s, t); out.heading = h;
  out.fx = -n; out.fz = -c; out.rx = c; out.rz = -n; // forward and right
  return out;
}
const CELL = 8, grid = new Map(), key = (a, b) => (a + 512) * 1024 + b + 512;
for (let i = 0; i < N; i += 2) { const k = key(Math.floor(X[i] / CELL), Math.floor(Z[i] / CELL)); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); }
/** Nearest place on the path for a world point, or null when it is more than `reach` metres away. */
export function locate(x, z, reach = 24, out = {}) {
  let best = -1, bd = reach * reach; const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), R = Math.ceil(reach / CELL);
  for (let ring = 0; ring <= R; ring++) {
    if (best >= 0 && bd < ((ring - 1) * CELL) ** 2) break;
    for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue;
      const l = grid.get(key(cx + a, cz + b)); if (!l) continue;
      for (const i of l) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
    }
  }
  if (best < 0) return null;
  let s = best * STEP;
  for (let k = 0; k < 4; k++) { const h = mix(H, s); s = clamp(s + (x - mix(X, s)) * -Math.sin(h) + (z - mix(Z, s)) * -Math.cos(h), 0, LENGTH); }
  const h = mix(H, s);
  out.s = s; out.t = (x - mix(X, s)) * Math.cos(h) - (z - mix(Z, s)) * Math.sin(h); out.dist = Math.hypot(x - mix(X, s), z - mix(Z, s));
  out.hw = halfWidth(s); out.on = Math.abs(out.t) <= out.hw && out.dist < out.hw + 0.05; out.y = height(s, out.t); out.piece = pieceAt(s);
  return out;
}
