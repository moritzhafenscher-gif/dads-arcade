// Lays every stone of the path by rules. Pure numbers: no three.js, runs in the worker and in node.
// Nothing is stored: a stone depends only on its row, its cell and a hash, so any 12 m chunk can be laid alone
// and its neighbours always fit. The same call also paints the stones into a small picture for the far surface.
//
// Local axes of a stone: +y is the face you see, x runs along the row, z is the third one.
// Shape ids: 0 1 brick, 2 broken brick, 3 rough lump of brick; 4 5 6 7 the same in granite.
import * as R from './route.js';
export const CHUNK = 12, CHUNKS = Math.ceil(R.LENGTH / CHUNK - 1e-6);
export const FLAG = { floor: 1, parapet: 2, outer: 4, edge: 8, coping: 16, px: 32, nx: 64, pz: 128, nz: 256, rubble: 512 }; // px..nz: this side stands free (no dark joint there)
const PW = R.PARAPET_W, HALF = PW / 2, CW = 0.21;      // CW: half a brick, the grid of all upright faces
const RH = R.PARAPET_H / 9, FULL = 8, SILL = 4;         // brick rows: 9 to the top of the parapet, the last one is the coping
const BRICK_ROWS = 18, GRANITE_ROWS = 12, GH = 0.435;   // outer face below the string course
export const DEEP = RH * (BRICK_ROWS + 1) + GH * GRANITE_ROWS; // 7.44 m: 6 m of wall and the rest under the ground
const BATTER = 0.04, JOINT = 0.011, CORE = 0.05, FCORE = 0.026, WAY = 1.23; // WAY: half width of the granite way through a court
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, f) => a + (b - a) * f, sm = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
export function hash(a, b = 0, c = 0, d = 0) {
  let h = Math.imul(a | 0, 0x9E3779B1) ^ Math.imul(b | 0, 0x85EBCA6B) ^ Math.imul(c | 0, 0xC2B2AE35) ^ Math.imul(d | 0, 0x27D4EB2F);
  h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D); h = Math.imul(h ^ h >>> 12, 0x297A2D39); return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
const noise = (x, k) => { const i = Math.floor(x); return lerp(hash(i, k, 77), hash(i + 1, k, 77), sm(x - i)); };
const noise2 = (x, y, k) => { const i = Math.floor(y); return lerp(noise(x + i * 17.31, k), noise(x + i * 17.31 + 17.31, k), sm(y - i)); };
const GAPS = R.PIECES.filter(p => p.kind === 'gap'), TOWERS = R.PIECES.filter(p => p.kind === 'tower'), KEEP = R.PIECES.find(p => p.kind === 'keep');
/** How ruined the path is at s, 0..1: grows on the way up, worst around the hole. */
export function wild(s) {
  let w = 0.06 + 0.42 * (s / R.LENGTH) ** 1.2 + 0.4 * (noise(s / 13, 1) - 0.35);
  for (const g of GAPS) w += 0.6 * Math.exp(-(((s - (g.s0 + g.s1) / 2) / 9) ** 2));
  return clamp(w, 0.03, 0.95);
}
const hwRaw = s => { const f = clamp(s / R.STEP, 0, R.N - 1.001), i = Math.floor(f); return lerp(R.HW[i], R.HW[i + 1], f - i); };
const turn = s => (R.headingAt(s + 0.25) - R.headingAt(s - 0.25)) / 0.5;
const base = s => { let a = 0; for (let k = -3; k <= 3; k++) a += R.rampY(clamp(s + k * 0.22, 0, R.LENGTH)); return Math.max(a / 7, R.rampY(s)); }; // line the upright rows follow
const calm = s => { let a = 0; for (let k = -4; k <= 4; k++) a += R.rampY(clamp(s + k * 0.55, 0, R.LENGTH)); return a / 9; }, LOW = (BRICK_ROWS + 1) * RH;
/** Height of a row: deep rows of the outer face bend more softly at the ends of the stairs, long blocks could not follow a sharp fold. */
const rowY = (s, h) => { const b = base(s); return h >= 0 ? b + h : b + h + (calm(s) - b) * Math.min(1, -h / LOW); };
const bodyAt = s => TOWERS.find(p => Math.abs(s - (p.s0 + p.s1) / 2) < R.TOWER_BODY / 2);
const holeAt = (s, m = 0) => GAPS.find(p => s > p.s0 + 1 - m && s < p.s1 - 1 + m);

// ---- the middle line of each parapet, walked by its own length w ----
// It keeps half a parapet away from the walkway, also around the sharp corners of the courts.
const DW = 0.1;
function edgeCurve(side) {
  let I = []; const o = {}; // inner edge
  const add = (x, z, s) => { const l = I.at(-1); if (l) { const d = Math.hypot(x - l[0], z - l[1]), n = Math.ceil(d / 0.05); for (let k = 1; k < n; k++) I.push([lerp(l[0], x, k / n), lerp(l[1], z, k / n), lerp(l[2], s, k / n)]); } I.push([x, z, s]); };
  for (let s = 0; s <= R.LENGTH + 1e-6; s += 0.05) { R.at(s, side * hwRaw(s), o); add(o.x, o.z, s); }
  const near = (x, z, i, out) => { let b = 1e9, bi = 0; for (let j = Math.max(0, i - 34); j <= Math.min(I.length - 1, i + 34); j++) { const d = (I[j][0] - x) ** 2 + (I[j][1] - z) ** 2; if (d < b) { b = d; bi = j; } } if (out) out.i = bi; return Math.sqrt(b); };
  let C = [];
  I.forEach((p, i) => { const a = I[Math.max(0, i - 1)], b = I[Math.min(I.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, x = p[0] - dz / l * HALF * side, z = p[1] + dx / l * HALF * side; if (near(x, z, i) > HALF - 0.004) C.push([x, z, p[2], i]); });
  const resample = P => { const Q = [P[0]]; let need = DW; for (let i = 1; i < P.length; i++) { let a = P[i - 1], d = Math.hypot(P[i][0] - a[0], P[i][1] - a[1]), at = 0; while (d - at >= need) { at += need; const f = at / d; Q.push(a.map((v, k) => lerp(v, P[i][k], f))); need = DW; } need -= d - at; } return Q; };
  C = resample(C);
  const n = C.length, tight = new Uint8Array(n);
  for (let i = 1; i < n - 1; i++) { const a = C[i - 1], b = C[i], c = C[i + 1], t = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]))); if (t > 0.012) for (let k = Math.max(0, i - 22); k <= Math.min(n - 1, i + 22); k++) tight[k] = 1; }
  const out = {};
  for (let it = 0; it < 26; it++) { const old = C.map(p => p.slice()); for (let i = 1; i < n - 1; i++) if (tight[i]) {
    const p = C[i]; p[0] = (old[i - 1][0] + 2 * old[i][0] + old[i + 1][0]) / 4; p[1] = (old[i - 1][1] + 2 * old[i][1] + old[i + 1][1]) / 4;
    const d = near(p[0], p[1], Math.round(p[3]), out); if (d < HALF && d > 1e-3) { const q = I[out.i]; p[0] = q[0] + (p[0] - q[0]) / d * HALF; p[1] = q[1] + (p[1] - q[1]) / d * HALF; }
  } }
  return tables(resample(C), side);
}
function tables(C, side) { // points -> place, s, outward normal, bend
  const n = C.length, T = { side, n, len: (n - 1) * DW, x: new Float64Array(n), z: new Float64Array(n), s: new Float64Array(n), nx: new Float64Array(n), nz: new Float64Array(n), k: new Float64Array(n), tight: new Uint8Array(n), bend: new Uint8Array(n) }, h = new Float64Array(n);
  for (let i = 0; i < n; i++) { const a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; T.x[i] = C[i][0]; T.z[i] = C[i][1]; T.s[i] = C[i][2]; T.nx[i] = -dz / l * side; T.nz[i] = dx / l * side; h[i] = Math.atan2(dz, dx); }
  for (let i = 0; i < n; i++) { let d = h[Math.min(n - 1, i + 1)] - h[Math.max(0, i - 1)]; d = Math.atan2(Math.sin(d), Math.cos(d)); T.k[i] = -d / (2 * DW) * side; } // >0: the outside is the longer side
  for (let i = 0; i < n; i++) if (Math.abs(T.k[i]) > 0.35) for (let j = Math.max(0, i - 14); j <= Math.min(n - 1, i + 14); j++) { T.tight[j] = 1; if (Math.abs(j - i) < 4) T.bend[j] = 1; } // bend: only short stones follow the curve
  return T;
}
let curves; // built once: right, left, and the wall that closes the start behind the player
export function getCurves() {
  if (curves) return curves;
  const L = edgeCurve(-1), Rr = edgeCurve(1), B = [];
  const x0 = L.x[0], z0 = L.z[0], x1 = Rr.x[0], z1 = Rr.z[0], n = Math.round(Math.hypot(x1 - x0, z1 - z0) / DW);
  const e = HALF / Math.abs(x1 - x0); for (let i = 0; i <= n; i++) B.push([lerp(x0, x1, lerp(-e, 1 + e, i / n)), z0 + HALF, 0]); // it closes both corners
  return curves = [L, Rr, tables(B, 1)];
}
function onCurve(T, w, o) { const f = clamp(w / DW, 0, T.n - 1.001), i = Math.floor(f), u = f - i; for (const k of ['x', 'z', 's', 'nx', 'nz', 'k']) o[k] = lerp(T[k][i], T[k][i + 1], u); const l = Math.hypot(o.nx, o.nz); o.nx /= l; o.nz /= l; o.tight = T.tight[i];
  if (w < 0 || w > T.len) { const e = w < 0 ? w : w - T.len; o.x += o.nz * e * T.side; o.z -= o.nx * e * T.side; } return o; }
const wOf = (T, s) => { let a = 0, b = T.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (T.s[m] <= s) a = m; else b = m; } return (a + clamp((s - T.s[a]) / Math.max(1e-6, T.s[b] - T.s[a]), 0, 1)) * DW; };
// closest distance from a point to the curve: finds stones that would stand inside the other arm of a corner
function clearance(T, x, z, w) { let b = 1e9; const c = Math.round(w / DW); for (let i = Math.max(0, c - 40); i <= Math.min(T.n - 1, c + 40); i++) b = Math.min(b, (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2); return Math.sqrt(b); }

/** Brick rows standing in column c (0.21 m) of the parapet: 0 none, 4 sill of an opening, 8 full. */
const rowMemo = [new Map(), new Map(), new Map()];
export function rowsAt(ci, c) {
  const M = rowMemo[ci]; let v = M.get(c); if (v !== undefined) return v;
  const T = getCurves()[ci], w = (c + 0.5) * CW, p = onCurve(T, w, {}), s = p.s; v = FULL;
  if (w < 0 || w > T.len) v = 0;
  else {
    const q = ((c % 10) + 10) % 10; if (q > 6 && !p.tight) v = SILL;
    for (const t of TOWERS) if (Math.abs(s - (t.s0 + t.s1) / 2) < R.TOWER_BODY / 2 - 0.25) v = 0; // the gatehouse stands here
    if (KEEP && s > KEEP.s0 + 3.2) v = 0;
    const d = wild(s), cut = sm((noise(w / 2.3, 11 + ci) * 0.8 + noise(w / 0.7, 21 + ci) * 0.2 - (1.02 - d * 0.5)) / 0.3);
    let lim = Math.round(9.4 * (1 - cut * 0.95) + (hash(c, ci, 5) - 0.5) * 1.6 * (cut > 0.05));
    for (const g of GAPS) { const e = Math.max(g.s0 + 1 - s, s - g.s1 + 1); lim = e < 0.12 ? 0 : Math.min(lim, Math.floor((e - 0.12) * 4.2 + hash(c, ci, 6) * 2.2)); }
    if (lim < v) v = Math.max(0, lim);
  }
  M.set(c, v); return v;
}

// ---- where a stone is painted: metres on an unrolled sheet per chunk ----
export const SHEET = { w: 256, h: 512, m: 25.6, pad: 0.25 };
const SIDE_V = DEEP + R.PARAPET_H + PW + R.PARAPET_H + 0.3, FLOOR_V = 2 * SIDE_V, FLOOR_HW = (SHEET.m - FLOOR_V) / 2; // 10.29 m per side, 5 m of floor
const wide = [], wideOf = []; for (let i = 0; i < CHUNKS; i++) { let m = 0; for (let s = i * CHUNK; s <= Math.min(R.LENGTH, i * CHUNK + CHUNK); s += 0.25) m = Math.max(m, hwRaw(s)); wideOf[i] = m > 2.5 ? CHUNKS + wide.push(m + 0.4) - 1 : -1; }
export const LAYERS = CHUNKS + wide.length; // chunks with a wide floor get a second sheet for it
function sheet(i) {
  const s0 = i * CHUNK, s1 = Math.min(R.LENGTH, s0 + CHUNK), P = SHEET.pad, C = getCurves(), w0 = [], w1 = [];
  C.forEach((T, k) => { w0[k] = k === 2 ? 0 : i === 0 ? 0 : wOf(T, s0); w1[k] = k === 2 ? T.len : i === CHUNKS - 1 ? T.len : wOf(T, s1); });
  const wl = wideOf[i], whw = wl >= 0 ? wide[wl - CHUNKS] : FLOOR_HW, vs = wl >= 0 ? SHEET.m / (2 * whw) : 1;
  return { i, s0, s1, w0, w1, floorLayer: wl >= 0 ? wl : i, whw,
    uw: (k, w) => (w - w0[k] + P) / (w1[k] - w0[k] + 2 * P), us: s => (s - s0 + P) / (s1 - s0 + 2 * P),
    vOut: (k, h) => (k === 1 ? SIDE_V : 0) + h + DEEP, vTop: (k, o) => (k === 1 ? SIDE_V : 0) + DEEP + R.PARAPET_H + (HALF - o), vIn: (k, h) => (k === 1 ? SIDE_V : 0) + DEEP + 2 * R.PARAPET_H + PW - h,
    vFloor: t => wl >= 0 ? (t + whw) * vs : FLOOR_V + t + FLOOR_HW };
}

// ---- the mason ----
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
function quat(x, y, z) { // from three right-handed axes
  const m = x[0] + y[1] + z[2]; let q;
  if (m > 0) { const k = 0.5 / Math.sqrt(m + 1); q = [(y[2] - z[1]) * k, (z[0] - x[2]) * k, (x[1] - y[0]) * k, 0.25 / k]; }
  else if (x[0] > y[1] && x[0] > z[2]) { const k = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); q = [k / 4, (y[0] + x[1]) / k, (z[0] + x[2]) / k, (y[2] - z[1]) / k]; }
  else if (y[1] > z[2]) { const k = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); q = [(y[0] + x[1]) / k, k / 4, (z[1] + y[2]) / k, (z[0] - x[2]) / k]; }
  else { const k = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); q = [(z[0] + x[2]) / k, (z[1] + y[2]) / k, k / 4, (x[1] - y[0]) / k]; }
  return q;
}
function mason(i, paint) {
  const S = sheet(i), C = getCurves(), G = [[], [], [], [], [], []], gaps = [], o = {}, a = {}, b = {}, risky = []; let risk = false; // groups: inside, left outside, right outside; brick, granite
  /** put a stone: centre, face normal y, up-ish z, sizes, small random turn (radians) */
  const put = (own, group, granite, x, y, z, Y, Zup, sx, sy, sz, shape, tint, seed, flags, jig) => {
    if (!own && !risk) return;
    const X = norm(cross(Y, Zup)), Z = cross(X, Y), j1 = (hash(seed * 1e6, 1) - 0.5) * 2 * jig, j2 = (hash(seed * 1e6, 2) - 0.5) * 2 * jig, j3 = (hash(seed * 1e6, 3) - 0.5) * 2 * jig;
    const q = quat(X, Y, Z), h = [q[0] + (q[3] * j1 + q[1] * j3 - q[2] * j2) / 2, q[1] + (q[3] * j2 + q[2] * j1 - q[0] * j3) / 2, q[2] + (q[3] * j3 + q[0] * j2 - q[1] * j1) / 2, q[3] - (q[0] * j1 + q[1] * j2 + q[2] * j3) / 2], l = Math.hypot(...h);
    const row = [x, y, z, h[0] / l, h[1] / l, h[2] / l, h[3] / l, sx, sy, sz, shape + (granite ? 4 : 0), tint[0], tint[1], tint[2], seed, flags], g = group * 2 + (granite ? 1 : 0);
    if (risk) risky.push({ row, g, own }); else G[g].push(...row);
  };
  const tintOf = (s, r1, r2, r3, wet, v = 0) => { // brightness, warmth, age: a soft drift over metres plus chance per stone
    const d = noise2(s / 5, v / 3, 31), e = noise2(s / 1.7, v / 1.2, 32), w = wild(s); let br = 0.8 + r1 * 0.34 + (e - 0.5) * 0.1; if (r2 > 0.93) br -= 0.13; else if (r2 < 0.05) br += 0.12;
    return [clamp(br, 0.7, 1.22), clamp((d - 0.5) * 1.2 + (r2 - 0.5) * 1.7 - 0.12, -1, 1), clamp(0.08 + w * 0.42 + wet * 0.5 + (e - 0.5) * 0.6 + (r3 - 0.5) * 0.35, 0, 1)];
  };
  const mine = s => s >= S.s0 && (s < S.s1 || i === CHUNKS - 1);

  // -- upright rows: bricks lie on a grid of half bricks, every second row is shifted by one column --
  /** one stone from column c0 to c1 in the row h0..h1; face: +1 outside, -1 inside */
  const upright = (k, c0, c1, h0, h1, face, off, depth, granite, flags, r, prob) => {
    const T = C[k], id = (r + 40) * 8 + k * 2 + (face > 0 ? 1 : 0), jit = c => (hash(id, c, 3) - 0.5) * (granite ? 0.05 : 0.024) * (T.bend[clamp(Math.round(c * CW / DW), 0, T.n - 1)] ? 0 : 1);
    const wa = c0 * CW + jit(c0), wb = c1 * CW + jit(c1), wm = (wa + wb) / 2, p = onCurve(T, wm, o), s = p.s, own = k === 2 ? i === 0 : mine(s);
    if (wm < S.w0[k] - 0.6 || wm > S.w1[k] + 0.6) return;
    const r1 = hash(id, c0 * 16, 4), r2 = hash(id, c0 * 16, 5), r3 = hash(id, c0 * 16, 6), rm = hash(id, c0 * 16, 7), w = wild(s), hm = (h0 + h1) / 2;
    const u0 = S.uw(k, wa), u1 = S.uw(k, wb), vf = face > 0 ? S.vOut : S.vIn;
    if (rm < prob * w || wm < 0 || wm > T.len) return; // fallen out
    if (p.tight && !(flags & FLAG.coping)) { const d = Math.max(0.07, depth * 0.38); off += face * (depth - d) / 2; depth = d; } // thin stones leave no open wedges on a tight bend
    const scale = Math.min(1 + p.k * (off + depth / 2), 1 + p.k * (off - depth / 2), 1 + p.k * off); const bat = face > 0 && h1 <= 0 ? BATTER : 0; let len = (wb - wa) * scale - JOINT;
    if (p.tight) { onCurve(T, wa, a); onCurve(T, wb, b); const ch = q => { q -= bat * hm; const dx = b.x + b.nx * q - a.x - a.nx * q, dz = b.z + b.nz * q - a.z - a.nz * q; return dx * p.nz * T.side - dz * p.nx * T.side; }; len = Math.min(ch(off + depth / 2), ch(off - depth / 2)) - JOINT; } // true width between the two joints
    if (len < 0.045) return;
    const x = p.x + p.nx * (off - bat * hm), z = p.z + p.nz * (off - bat * hm);
    if (p.tight && clearance(T, x, z, wm) < Math.abs(off - bat * hm) - 0.03) return;
    const e = 0.12, sa = onCurve(T, wm - e, a).s, sb = onCurve(T, wm + e, b).s, dy = (rowY(sb, hm) - rowY(sa, hm)) / Math.hypot(b.x - a.x, b.z - a.z), cs = 1 / Math.sqrt(1 + dy * dy);
    risk = p.tight || k === 2 || s < 1 || Math.abs(base(s + 0.9) - 2 * base(s) + base(s - 0.9)) > 0.025;
    const X = norm([p.nz * T.side, dy, -p.nx * T.side]), N0 = [p.nx * face, bat, p.nz * face], Zu = norm(cross(X, N0)); if (Zu[1] < 0) { Zu[0] *= -1; Zu[1] *= -1; Zu[2] *= -1; }
    const Xr = cross(norm(N0), Zu), Y = norm(cross(Zu, Xr)), out = (r3 - 0.5) * 0.006 + (r1 > 0.96 ? 0.006 : 0) - (r1 < 0.05 ? 0.012 : 0); // a few stand out or sit back
    const broken = hash(id, c0 * 16, 8) < (0.03 + 0.16 * w) * (granite ? 0.25 : 1) ? 2 : r2 < 0.5 ? 0 : 1, wet = clamp(face > 0 ? (h1 <= 0 ? 0.12 - hm * 0.07 : 0.15) : 0.7 - hm * 0.9, 0, 1), tint = tintOf(s + k * 40, r1, r2, r3, wet, hm + face * 9);
    // a side that stands free must not get the dark of a joint. X of the stone against the direction of w:
    const Xs = cross(Y, Zu), dir = Xs[0] * X[0] + Xs[2] * X[2] > 0; let fl = flags; if (flags & 0x10000) fl |= dir ? FLAG.nx : FLAG.px; if (flags & 0x20000) fl |= dir ? FLAG.px : FLAG.nx; fl &= 0xffff;
    put(own, k === 2 ? (face > 0 ? 1 : 0) : face > 0 ? 1 + k : 0, granite, x + Y[0] * (out - 0), rowY(s, hm) + Y[1] * out, z + Y[2] * out, Y, Zu, len / cs * (granite ? 0.996 : 1), depth, (rowY(s, h1) - rowY(s, h0)) * cs - JOINT * (0.85 + r2 * 0.3), broken, tint, hash(id, c0 * 16, 9), fl, granite ? 0.003 : 0.007);
    if (paint && k < 2 && !(flags & FLAG.coping)) paint.rect(i, u0, u1, vf(k, h0), vf(k, h1), JOINT / 2 / (S.w1[k] - S.w0[k] + 0.5), JOINT / 2, broken === 2 ? 0.8 : 1, tint);
    risk = false;
  };
  for (let k = 0; k < (i === 0 ? 3 : 2); k++) {
    const T = C[k], ca = Math.floor(S.w0[k] / CW) - 3, cb = Math.ceil(S.w1[k] / CW) + 3, rows = c => rowsAt(k, c);
    const tightAt = c => T.bend[clamp(Math.round((c + 0.5) * CW / DW), 0, T.n - 1)];
    // parapet: two skins of brick, then the coping
    for (let r = -1; r < FULL; r++) for (const face of [1, -1]) {
      if (face > 0 && r < 0) continue;
      const sh = r & 1, cell = (c0, c1, more) => { let x0 = c0, x1 = c1; while (x0 < x1 && rows(x0) <= Math.max(r, 0)) x0++; while (x1 > x0 && rows(x1 - 1) <= Math.max(r, 0)) x1--; if (x1 <= x0) return;
        if (r < 0) { onCurve(T, (x0 + x1) / 2 * CW, o); const p = R.pieceAt(o.s); if (k === 2 || p.kind !== 'stairs' || o.tight) return; } // only stairs show the foot of the parapet
        upright(k, x0, x1, r * RH, (r + 1) * RH, face, face * (HALF - 0.1085), 0.215, false, FLAG.parapet | (rows(x0 - 1) <= r ? 0x10000 : 0) | (rows(x1) <= r ? 0x20000 : 0) | (r + 1 >= Math.min(rows(x0), rows(x1 - 1)) ? FLAG.pz : 0) | (more || 0), r, r > 0 ? 0.03 : 0.012); };
      for (let c = (ca & ~1) + sh; c < cb; c += 2) if (tightAt(c) || tightAt(c + 1)) { cell(c, c + 1); cell(c + 1, c + 2); } else cell(c, c + 2);
    }
    for (let c = ca - ((ca % 10) + 10) % 10; c < cb; c += 10) for (const [p, n, need] of [[0, 3, FULL], [3, 2, FULL], [5, 2, FULL], [7, 3, SILL]]) { // coping stones and sills
      const parts = []; if (tightAt(c + p) || tightAt(c + p + n - 1)) for (let q = 0; q < n; q++) parts.push([c + p + q, 1]); else parts.push([c + p, n]);
      for (const [c0, m] of parts) { const w = (c0 + m / 2) * CW, q = onCurve(T, w, o); let lev = need; if (q.tight) lev = FULL; let ok = true; for (let e = 0; e < m; e++) if (rows(c0 + e) !== lev) ok = false; if (!ok || hash(c0, k, 41) < wild(q.s) * 0.22) continue; coping(k, c0, m, lev, rows); }
    }
    // outer face: string course, brick, then granite down into the ground
    const solid = (c, h) => { onCurve(T, (c + 0.5) * CW, o); const s = o.s; if (bodyAt(s + 0.4) && bodyAt(s - 0.4)) return false; const lean = 0.14 * -h; for (const g of GAPS) if (s > g.s0 + 0.98 + lean && s < g.s1 - 0.98 - lean) return false; return true; };
    for (let r = -1; r >= -(1 + BRICK_ROWS + GRANITE_ROWS); r--) {
      const gr = r < -1 - BRICK_ROWS, h1 = gr ? -(BRICK_ROWS + 1) * RH - (-r - 2 - BRICK_ROWS) * GH : (r + 1) * RH, h0 = h1 - (gr ? GH : RH), L = r === -1 ? 3 : gr ? 4 : 2, sh = r === -1 ? 0 : gr ? (r & 1) * 2 : r & 1, stone = gr || r === -1;
      const cell = (c0, c1) => { let x0 = c0, x1 = c1; const hm = (h0 + h1) / 2; while (x0 < x1 && !solid(x0, hm)) x0++; while (x1 > x0 && !solid(x1 - 1, hm)) x1--; if (x1 - x0 < 0.4) return; if (x1 <= x0) return; upright(k, x0, x1, h0, h1, 1, r === -1 ? HALF - 0.075 : HALF - (gr ? 0.15 : 0.1085), r === -1 ? 0.25 : gr ? 0.3 : 0.215, stone, FLAG.outer | (solid(x0 - 1, hm) ? 0 : 0x10000) | (solid(x1, hm) ? 0 : 0x20000) | (r === -1 ? FLAG.nz | FLAG.pz : 0), r, r === -1 ? 0.05 : gr ? 0.006 : 0.05); };
      for (let c = Math.floor((ca - sh) / L) * L + sh; c < cb; c += L) { let t = false; for (let e = 0; e < L; e++) t ||= tightAt(c + e); if (t) { const u = gr ? 1.5 : 1, a = Math.round(L / u), f = L / a, hf = (r & 1) * f / 2, pl = tightAt(c - 1) || tightAt(c - L), pr = tightAt(c + L) || tightAt(c + 2 * L - 1); if (hf && !pl) cell(c, c + hf); for (let e = 0; e < a; e++) cell(c + e * f + hf, e === a - 1 && !pr ? c + L : c + (e + 1) * f + hf); } else if (gr && hash(c, r, k, 12) < 0.35) { const m = hash(c, r, k, 13) < 0.5 ? 1 : 3; cell(c, c + m); cell(c + m, c + 4); } else cell(c, c + L); }
    }
    // water spouts: a long granite stone through the foot of the parapet every 6 m
    if (k < 2) for (let c = Math.ceil(ca / 30) * 30 + 5; c < cb; c += 30) { const p = onCurve(T, c * CW, o); if (!mine(p.s) || p.tight || rows(c) < 3 || hash(c, k, 44) < 0.2) continue; const off = HALF + 0.262, x = p.x + p.nx * off, z = p.z + p.nz * off; const e = onCurve(T, c * CW + 0.1, a), dy = (base(e.s) - base(p.s)) / 0.1; put(true, 1 + k, true, x, base(p.s) + 0.0625, z, norm([-dy * p.nz * T.side, 1, dy * p.nx * T.side]), [p.nx, 0, p.nz], 0.2, 0.095, 0.5, 0, tintOf(p.s, 0.5, hash(c, 1), 0.7, 0.8), hash(c, k, 45), FLAG.outer | 480, 0.006); }
    // the dirty corner between floor and parapet is the best place for plants
    if (k < 2) for (let c = ca; c < cb; c++) { const p = onCurve(T, (c + hash(c, k, 51)) * CW, o); if (!mine(p.s) || rows(c) === 0 || holeAt(p.s, 0.1)) continue; const w = wild(p.s); if (hash(c, k, 52) > 0.45 + w * 0.5) continue; const x = p.x - p.nx * (HALF + 0.012), z = p.z - p.nz * (HALF + 0.012); gaps.push(x, R.height(p.s, 0), z, -p.nx, -p.nz, 0.02 + 0.03 * hash(c, k, 53), clamp(0.35 + w * 0.5 + hash(c, k, 54) * 0.25, 0, 1), 0); }
  }
  function coping(k, c0, m, lev, rows) {
    const T = C[k], r = 60 + lev, over = lev === FULL ? 0.03 : -0.004, wm = (c0 + m / 2) * CW, p = onCurve(T, wm, o), s = p.s, own = k === 2 ? i === 0 : mine(s); if (wm < S.w0[k] - 0.6 || wm > S.w1[k] + 0.6) return;
    const D = PW + 2 * over, scale = Math.min(1 + p.k * D / 2, 1 - p.k * D / 2, 1), len = m * CW * scale - JOINT; if (len < 0.05) return;
    const e = 0.12, sa = onCurve(T, wm - e, a).s, sb = onCurve(T, wm + e, b).s, dy = (base(sb) - base(sa)) / Math.hypot(b.x - a.x, b.z - a.z), cs = 1 / Math.sqrt(1 + dy * dy), Xd = norm([p.nz * T.side, dy, -p.nx * T.side]), Z = [p.nx, 0, p.nz]; let Y = norm(cross(Z, Xd)); if (Y[1] < 0) Y = Y.map(v => -v);
    const q1 = hash(c0, k, r), q2 = hash(c0, k, r, 1), q3 = hash(c0, k, r, 2), tint = tintOf(s + k * 40, q1, q2, q3, 0.55), th = RH - 0.006, hm = lev * RH + th / 2;
    risk = p.tight || k === 2 || s < 1 || Math.abs(base(s + 0.9) - 2 * base(s) + base(s - 0.9)) > 0.025;
    put(own, 0, true, p.x, base(s) + hm, p.z, Y, Z, len / cs, th * cs, D, q3 < 0.06 + wild(s) * 0.12 ? 2 : q2 < 0.5 ? 0 : 1, tint, hash(c0, k, r, 3), FLAG.parapet | FLAG.coping | FLAG.pz | FLAG.nz | (rows(c0 - 1) < lev || rows(c0 + m) < lev ? FLAG.px | FLAG.nx : 0), 0.005); risk = false;
    if (paint && k < 2) { const u0 = S.uw(k, c0 * CW), u1 = S.uw(k, (c0 + m) * CW), ju = JOINT / 2 / (S.w1[k] - S.w0[k] + 0.5); paint.rect(i, u0, u1, S.vOut(k, lev * RH), S.vIn(k, lev * RH), ju, 0, 1, tint); if (lev === SILL) paint.rect(i, u0, u1, S.vTop(k, HALF), S.vTop(k, -HALF), ju, 0, 1, tint); }
  }

  // -- the floor: rows across the path --
  const floorStone = (p, s0, s1, t0, t1, y, th, granite, id, flags, front) => {
    // cut stones into smaller ones where the edge runs askew (mouths of the courts)
    const inside = (s, t) => { const h = hwRaw(s), d = (hwRaw(s + 0.06) - hwRaw(s - 0.06)) / 0.12; return (Math.abs(t) - h) / Math.sqrt(1 + d * d) < 0.14; };
    if (p.kind === 'court' || p.kind === 'arena') { const q = [inside(s0, t0), inside(s1, t0), inside(s0, t1), inside(s1, t1)]; if (!q[0] || !q[1] || !q[2] || !q[3]) {
      if (Math.max(s1 - s0, t1 - t0) < 0.15) { if (!inside((s0 + s1) / 2, (t0 + t1) / 2)) return; }
      else { if (!q[0] && !q[1] && !q[2] && !q[3] && !inside((s0 + s1) / 2, (t0 + t1) / 2)) return; const cut = s1 - s0 > t1 - t0 ? 0 : 1, m = cut ? (t0 + t1) / 2 : (s0 + s1) / 2; if (cut) { floorStone(p, s0, s1, t0, m, y, th, granite, id * 2 + 1, flags); floorStone(p, s0, s1, m, t1, y, th, granite, id * 2 + 2, flags); } else { floorStone(p, s0, m, t0, t1, y, th, granite, id * 2 + 1, flags); floorStone(p, m, s1, t0, t1, y, th, granite, id * 2 + 2, flags); } return; }
    } }
    const sc = (s0 + s1) / 2, tc = (t0 + t1) / 2; if (sc < S.s0 - 0.6 || sc > S.s1 + 0.6) return;
    const own = mine(sc), c = Math.round(tc * 50), h = n => hash(id, c, n, p.index), w = wild(sc), k = turn(sc), g = JOINT * (0.8 + h(1) * 0.5), hw = hwRaw(sc), rim = clamp(1 - (hw - Math.abs(tc)) / 1.1, 0, 1);
    const out = R.at(sc, tc, o), slope = front === undefined && p.kind !== 'stairs' ? (R.rampY(sc + 0.1) - R.rampY(sc - 0.1)) / 0.2 / (1 + tc * k) : 0; if (y === undefined) y = R.rampY(sc);
    const lost = front === undefined && !granite && h(2) < 0.006 + 0.05 * w * w + rim * 0.03 * w, broken = h(3) < 0.02 + 0.13 * w ? 2 : h(4) < 0.5 ? 0 : 1, tint = tintOf(sc, h(5), h(6), h(7), 0.15 + rim * 0.6, tc);
    const worn = 0.06 * (1 - Math.min(1, Math.abs(tc) / 1.2)); tint[0] = Math.min(1.22, tint[0] + worn); tint[2] *= 1 - worn * 6; // feet keep the middle clean
    const sx = t1 - t0 - g, sz = Math.min((s1 - s0) * (1 + t0 * k), (s1 - s0) * (1 + t1 * k)) - g, sink = granite ? 0.0025 + h(8) * 0.003 : 0.002 + h(8) * 0.005, N = norm([-out.fx * slope, 1, -out.fz * slope]);
    risk = (p.kind === 'court' || p.kind === 'arena') && Math.abs(tc) > 2 && Math.abs(hwRaw(sc + 0.4) - hwRaw(sc - 0.4)) > 0.02;
    if ((own || risk) && !lost) put(own, 0, granite, out.x - N[0] * th / 2, y - sink - N[1] * th / 2, out.z - N[2] * th / 2, N, [-out.fx, slope, -out.fz], sx, th, sz * Math.sqrt(1 + slope * slope), broken, tint, h(9), flags, granite ? 0.0022 : 0.0045); risk = false;
    if (own) { // joints for the plants
      const ex = Math.max(0, hw - Math.abs(tc)), gp = (s, t, nx, nz, wd, ag) => { const q = R.at(s, t, a); gaps.push(q.x, y, q.z, nx, nz, wd, clamp(ag, 0, 1), ex); };
      if (lost) for (let e = 0; e < 5; e++) gp(lerp(s0, s1, 0.2 + 0.6 * h(20 + e)), lerp(t0, t1, 0.1 + 0.2 * e), e & 1 ? out.fx : -out.fx, e & 1 ? out.fz : -out.fz, 0.09, 0.6 + tint[2] * 0.4);
      else if (h(10) < 0.1 + tint[2] * 0.35 + rim * 0.25) { if (h(11) < 0.6) gp(s1, lerp(t0, t1, h(12)), out.fx, out.fz, g, tint[2]); else gp(lerp(s0, s1, h(12)), t1, out.rx, out.rz, g, tint[2]); }
    }
    if (paint && !lost) { const f = SHEET.m / (S.floorLayer === i ? SHEET.m : 2 * S.whw); paint.rect(S.floorLayer, S.us(s0), S.us(s1), S.vFloor(t0), S.vFloor(t1), g / 2 / (S.s1 - S.s0 + 0.5), g / 2 * f, broken === 2 ? 0.85 : 1, tint); }
  };
  /** one row from t0 to t1 with joints on the grid L, shifted by half */
  const row = (p, s0, s1, tA, tB, L, shift, y, th, granite, id, flags, front, wobble = 0.03) => {
    const T = [tA]; for (let j = Math.floor(tA / L) - 1; ; j++) { const t = (j + shift) * L + (hash(id, j, 61, p.index) - 0.5) * wobble; if (t > tB - 0.11) break; if (t > tA + 0.11) T.push(t); } T.push(tB);
    for (let j = 0; j + 1 < T.length; j++) floorStone(p, s0, s1, T[j], T[j + 1], y, th, granite, id, flags | (front === true ? FLAG.pz : 0), front);
  };
  for (const p of R.PIECES) {
    if (p.s1 < S.s0 - 1 || p.s0 > S.s1 + 1) continue;
    const F = FLAG.floor;
    if (p.kind === 'stairs') {
      const st = p.steps; let y0 = p.y0; for (let e = 0; e < 2; e++) row(p, p.s0 + e * 0.25, p.s0 + e * 0.25 + 0.25, -p.hw, p.hw, 0.41, e & 1 ? 0.5 : 0, p.y0, 0.09, false, 5000 + e, F);
      st.forEach((q, n) => { if (q.s1 > S.s0 - 1 && q.s0 < S.s1 + 1) { const d = 0.31 + 0.07 * hash(n, p.index, 62), rs = Math.max(1, Math.round((q.s1 - q.s0 - d) / 0.21));
        row(p, q.s0, q.s0 + d, -p.hw, p.hw, 1.02, hash(n, p.index, 63), q.y, q.y - y0 + 0.095, true, 6000 + n, F | FLAG.edge, true, 0.3);
        for (let e = 0; e < rs; e++) row(p, lerp(q.s0 + d, q.s1, e / rs), lerp(q.s0 + d, q.s1, (e + 1) / rs), -p.hw, p.hw, 0.41, (n + e) & 1 ? 0.5 : 0, q.y, 0.09, false, 7000 + n * 8 + e, F); }
        y0 = q.y; });
      continue;
    }
    const court = p.kind === 'court', arena = p.kind === 'arena', n = court || arena ? 3 * Math.round(p.len / 0.615) : Math.round(p.len / 0.205), d = p.len / n;
    const r0 = Math.max(0, Math.floor((S.s0 - 1 - p.s0) / d)), r1 = Math.min(n, Math.ceil((S.s1 + 1 - p.s0) / d));
    for (let r = r0; r < r1; r++) {
      const s0 = p.s0 + r * d, s1 = s0 + d, sc = (s0 + s1) / 2, sh = r & 1 ? 0.5 : 0; let y;
      if (p.kind === 'gap') { if (holeAt(sc)) continue; }
      let e = p.hw; if (bodyAt(sc)) e = R.PASSAGE_HW + 0.35; else if (court || arena) e = Math.max(hwRaw(s0 - 0.3), hwRaw(s1 + 0.3), hwRaw(sc)) + 0.2;
      if (arena) { const m = Math.floor(r / 3); if (m % 6 === 5) row(p, s0, s1, -e, e, 0.41, sh, y, 0.09, false, r, F); else if (r % 3 === 0) { const E = Math.max(e, hwRaw(s0 + 3 * d) + 0.2); row(p, s0, s0 + 3 * d, -E, E, 0.92, hash(m, 64), y, 0.12, true, r, F, undefined, 0.24); } }
      else if (court) { row(p, s0, s1, -e, -WAY, 0.41, sh, y, 0.09, false, r, F); row(p, s0, s1, WAY, e, 0.41, sh, y, 0.09, false, r + 3000, F); if (r % 3 === 0) row(p, s0, s0 + 3 * d, -WAY, WAY, 0.82, (r / 3) & 1 ? 0.5 : 0, y, 0.12, true, r + 6000, F, undefined, 0.12); }
      else row(p, s0, s1, -e, e, 0.41, sh, y, 0.09, false, r, F);
    }
  }
  // -- the hole: broken ends of the wall and what fell down --
  for (const g of GAPS) if (g.s1 > S.s0 - 2 && g.s0 < S.s1 + 2) for (const end of [0, 1]) {
    const cut = end ? g.s1 - 1 : g.s0 + 1, dir = end ? -1 : 1, y = g.y0; // dir: from the end into the hole
    if (!mine(cut)) continue; risk = true;
    for (let r = 0; r < 34; r++) { const h1 = -0.11 - r * 0.215, h0 = h1 - 0.215, hm = (h0 + h1) / 2, W = R.HW[0] && 2.62 - BATTER * hm, L = 0.4; // rough filling in rows
      for (let j = Math.floor(-W / L); j < W / L; j++) { const q = (r * 97 + j * 13 + end * 7001) | 0, t = (j + (r & 1 ? 0.75 : 0.25)) * L; if (Math.abs(t) > W - 0.2 || hash(q, 70) < 0.06) continue; const s = cut + dir * (0.14 * -hm - 0.05 + (hash(q, 71) - 0.45) * 0.13), p = R.at(s, t, o), gr = hash(q, 72) < 0.45 + r * 0.012;
        put(true, 0, gr, p.x, y + hm, p.z, norm([p.fx * dir, 0.14, p.fz * dir]), [0, 1, 0], L * (0.86 + 0.1 * hash(q, 73)), 0.24, 0.185 + 0.02 * hash(q, 74), hash(q, 79) < 0.35 ? 3 : hash(q, 79) < 0.5 ? 2 : 0, tintOf(s, hash(q, 75), hash(q, 76), hash(q, 77), 0.7), hash(q, 78), 480 | FLAG.outer, 0.03); } }
    for (let j = 0; j < 120; j++) { // rubble: one lump per cell of a grid, so none cuts another
      const cx = j % 12, cz = Math.floor(j / 12), q = j + end * 500, t = (cx - 5.5) * 0.62 + (hash(q, 80) - 0.5) * 0.1, dd = 1.22 + (cz + 0.5) * 0.37; if (dd > 1.95 || cz > 4 || hash(q, 81) < 0.12) continue;
      const s = cut + dir * (dd - 0.02), p = R.at(s, t, o), size = 0.2 + 0.19 * hash(q, 82) ** 2, yy = y - R.GAP_DEPTH - 0.04 + talus(Math.min(dd, 4 - dd)) * Math.exp(-Math.max(0, Math.abs(t) - 2.6)), A = hash(q, 83) * 6.28, tilt = (hash(q, 84) - 0.5) * 0.35, gr = hash(q, 85) < 0.5;
      put(true, 0, gr, p.x, yy + size * 0.27, p.z, norm([Math.cos(A) * tilt, 1, Math.sin(A) * tilt]), [-Math.sin(A), 0, Math.cos(A)], size * 1.45, size * 0.8, size, 3, tintOf(s, hash(q, 86), hash(q, 87), hash(q, 88), 0.8), hash(q, 89), 480 | FLAG.rubble, 0.02); }
    risk = false;
  }
  fit(risky); for (const c of risky) if (c.own && !c.out) G[c.g].push(...c.row);
  // one array, sorted by group
  const total = G.reduce((n, l) => n + l.length, 0), data = new Float32Array(total), ranges = []; let at = 0; for (const l of G) { data.set(l, at); ranges.push(at / 16, l.length / 16); at += l.length; }
  return { count: total / 16, data, gaps: new Float32Array(gaps), ranges };
}
/** Where rows meet at a corner or a bend of the slope, stones would cut each other: trim both to the middle, or leave one out. */
function fit(list) {
  const cell = 0.7, grid = new Map(), key = (a, b, c) => (a + 2000) * 4e6 + (b + 500) * 4000 + c + 2000, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const c of list) { const r = c.row, [x, y, z, w] = r.slice(3, 7); c.ax = [[1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]]; c.h = [r[7] / 2, r[8] / 2, r[9] / 2]; c.rad = Math.hypot(...c.h); c.lo = [0, 0, 0]; c.hi = [0, 0, 0]; }
  list.sort((a, b) => a.row[14] - b.row[14]); // the same order in both chunks that share a border
  list.forEach((c, i) => { c.id = i; const k = key(Math.floor(c.row[0] / cell), Math.floor(c.row[1] / cell), Math.floor(c.row[2] / cell)); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(c); });
  const reach = (c, n) => c.h[0] * Math.abs(dot(c.ax[0], n)) + c.h[1] * Math.abs(dot(c.ax[1], n)) + c.h[2] * Math.abs(dot(c.ax[2], n));
  for (const a of list) { if (a.out) continue; const g = [0, 1, 2].map(k => Math.floor(a.row[k] / cell));
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (const b of grid.get(key(g[0] + x, g[1] + y, g[2] + z)) || []) { if (b.id <= a.id || b.out || a.out) continue;
      const v = [b.row[0] - a.row[0], b.row[1] - a.row[1], b.row[2] - a.row[2]]; if (dot(v, v) > (a.rad + b.rad) ** 2) continue; let m = 1e9;
      const test = n => { const d = reach(a, n) + reach(b, n) - Math.abs(dot(v, n)); if (d < m) m = d; return d > 0; };
      if (!a.ax.every(test) || !b.ax.every(test)) continue; let apart = false; for (const p of a.ax) for (const q of b.ax) { if (apart) break; const n = cross(p, q), l = Math.hypot(...n); if (l > 1e-3 && !test([n[0] / l, n[1] / l, n[2] / l])) apart = true; } if (apart || m < 0.003) continue;
      if (m > 0.06) { if ((b.row[15] & 1) && !(a.row[15] & 1)) a.out = true; else b.out = true; continue; }
      for (const [c, sg] of [[a, 1], [b, -1]]) { let k = 0, best = 1e9; for (let e = 0; e < 3; e++) { const n = c.ax[e], d = reach(a, n) + reach(b, n) - Math.abs(dot(v, n)); if (d < best) { best = d; k = e; } } if (k === 1 && (c.row[15] & 1)) continue; const cut = Math.min(best, 0.07) / 2 + 0.002; if (dot(v, c.ax[k]) * sg > 0) c.hi[k] = Math.max(c.hi[k], cut); else c.lo[k] = Math.max(c.lo[k], cut); } } }
  for (const c of list) for (let k = 0; k < 3; k++) { const t = c.lo[k] + c.hi[k]; if (!t) continue; const mv = (c.lo[k] - c.hi[k]) / 2; for (let e = 0; e < 3; e++) c.row[e] += c.ax[k][e] * mv; c.row[7 + k] -= t; if (c.row[7 + k] < 0.04) c.out = true; }
}
const talus = d => 1.5 * Math.exp(-Math.max(0, d - 0.9) * 1.5); // heap at the foot of each broken end

/** All stones of 12 m. ranges: [start, count] for inside, left, right face, each brick then granite. */
export function layoutChunk(i) { return mason(i, null); }

/** The far surface: paints every stone (brightness, warmth, age, cover) with exact coverage per texel. */
export function paintSheets(i, res = 1) {
  const W = SHEET.w * res, H = SHEET.h * res, L = new Map(), pv = H / SHEET.m;
  const get = l => { let b = L.get(l); if (!b) L.set(l, b = new Float32Array(W * H * 4)); return b; };
  const rect = (l, u0, u1, v0, v1, ju, jv, part, tint) => {
    if (u0 > u1) [u0, u1] = [u1, u0]; if (v0 > v1) [v0, v1] = [v1, v0]; const x0 = Math.max(0, (u0 + ju) * W), x1 = Math.min(W, (u1 - ju) * W), y0 = Math.max(0, (v0 + jv) * pv), y1 = Math.min(H, (v1 - jv) * pv), B = get(l);
    for (let y = Math.floor(y0); y < y1; y++) { const cy = Math.min(y1, y + 1) - Math.max(y0, y); for (let x = Math.floor(x0); x < x1; x++) { const c = cy * (Math.min(x1, x + 1) - Math.max(x0, x)) * part, k = (y * W + x) * 4; if (c <= 0) continue; B[k] += tint[0] * c; B[k + 1] += tint[1] * c; B[k + 2] += tint[2] * c; B[k + 3] += c; } }
  };
  get(i); const lay = mason(i, { rect }), sheets = [];
  for (const [layer, B] of L) { const D = new Uint8Array(W * H * 4); for (let k = 0; k < B.length; k += 4) { const c = B[k + 3]; if (c > 1e-4) { D[k] = clamp(B[k] / c / 1.5 * 255 + 0.5, 0, 255); D[k + 1] = clamp((B[k + 1] / c * 0.5 + 0.5) * 255 + 0.5, 0, 255); D[k + 2] = clamp(B[k + 2] / c * 255 + 0.5, 0, 255); } else { D[k] = 160; D[k + 1] = 128; D[k + 2] = 110; } D[k + 3] = clamp(c * 255 + 0.5, 0, 255); } sheets.push({ layer, data: D }); }
  return { ...lay, sheets };
}

/** The dark core behind the stones: closes every joint, throws the shadows, and is the far surface.
 *  Returns two sets of quads (brick, granite): pos3, normal3, out3 (way to the face of the stones), uv2, layer. */
export const SKIN_STRIDE = 12;
export function skinChunk(i) {
  const S = sheet(i), C = getCurves(), Q = [[], []], o = {}, q = {};
  const quad = (m, A, B, Cc, D, layer) => { // corners [pos, out, u, v] in turn; the normal follows from the corners
    const f = e => [e[0][0] + e[1][0], e[0][1] + e[1][1], e[0][2] + e[1][2]], p = f(A), P = f(B), P2 = f(Cc), n = norm(cross([P[0] - p[0], P[1] - p[1], P[2] - p[2]], [P2[0] - p[0], P2[1] - p[1], P2[2] - p[2]])); if (!(n[0] === n[0])) return;
    for (const c of [A, B, Cc, D]) Q[m].push(c[0][0], c[0][1], c[0][2], n[0], n[1], n[2], c[1][0], c[1][1], c[1][2], c[2], c[3] / SHEET.m, layer);
  };
  const face = (m, A, B, Cc, D, layer, nx, ny, nz) => { const d = (P, k) => P[0][k] + P[1][k] - A[0][k] - A[1][k], u = [d(B, 0), d(B, 1), d(B, 2)], v = [d(Cc, 0), d(Cc, 1), d(Cc, 2)], n = cross(u, v); if (n[0] * nx + n[1] * ny + n[2] * nz >= 0) quad(m, A, B, Cc, D, layer); else quad(m, A, D, Cc, B, layer); };
  const node = (T, k, w, off, h, out, up, u, v) => { onCurve(T, w, o); return [[o.x + o.nx * off, rowY(o.s, h), o.z + o.nz * off], [o.nx * out, up, o.nz * out], u, v]; };
  for (let k = 0; k < (i === 0 ? 3 : 2); k++) {
    const T = C[k], uk = k === 2 ? 0 : k, U = w => clamp(S.uw(k, w), 0, 1), ca = Math.ceil(S.w0[k] / CW - 0.5), cb = Math.ceil(S.w1[k] / CW - 0.5) + (k === 2 || i === CHUNKS - 1 ? 1 : 0), IN = HALF - CORE;
    const height = c => { const r = rowsAt(k, c); return r <= 0 ? -1 : r * RH - 0.03; }, top = r => r === FULL || r === SILL ? (r + 1) * RH : r * RH, /* the core ends under the last brick; painted, it reaches the top of the coping */ kap = c => Math.abs(T.k[clamp(Math.round((c + 0.5) * CW / DW), 0, T.n - 1)]);
    for (let c = ca; c < cb;) { // parapet: neighbours of the same height become one box
      const h = height(c); let e = c + 1; while (e < cb && e - c < 7 && height(e) === h && kap(e) < 0.2 && kap(c) < 0.2) e++;
      if (h > 0) { const w0 = c * CW, w1 = e * CW, l0 = height(c - 1) < h, l1 = height(e) < h, lev = rowsAt(k, c), up = top(lev) - h, e0 = l0 ? 0.02 : 0, e1 = l1 ? 0.02 : 0, nd = (w, f, hh, u, uu, v) => node(T, k, w, f * IN, hh, f * CORE, u, uu, v), u0 = U(w0), u1 = U(w1), a = w0 + e0, b = w1 - e1; onCurve(T, (w0 + w1) / 2, q);
        const nx = q.nx, nz = q.nz; let lo = -0.3; if (k < 2 && holeAt(q.s, 0.3)) lo = -0.03;
        const cap = lev * RH, bands = top(lev) > cap ? [[0, lo, h, 0, cap - h, lo, cap], [1, h, h, cap - h, up, cap, cap + RH]] : [[0, lo, h, 0, up, lo, cap]]; // the last row is granite
        for (const [m, y0, y1, o0, o1, v0, v1] of bands) {
          face(m, nd(a, 1, y0, o0, u0, S.vOut(uk, v0)), nd(b, 1, y0, o0, u1, S.vOut(uk, v0)), nd(b, 1, y1, o1, u1, S.vOut(uk, v1)), nd(a, 1, y1, o1, u0, S.vOut(uk, v1)), i, nx, 0, nz);
          face(m, nd(a, -1, y0, o0, u0, S.vIn(uk, v0)), nd(b, -1, y0, o0, u1, S.vIn(uk, v0)), nd(b, -1, y1, o1, u1, S.vIn(uk, v1)), nd(a, -1, y1, o1, u0, S.vIn(uk, v1)), i, -nx, 0, -nz); }
        face(top(lev) > cap ? 1 : 0, nd(a, 1, h, up, u0, S.vTop(uk, HALF)), nd(b, 1, h, up, u1, S.vTop(uk, HALF)), nd(b, -1, h, up, u1, S.vTop(uk, -HALF)), nd(a, -1, h, up, u0, S.vTop(uk, -HALF)), i, 0, 1, 0);
        for (const [on, w, sg] of [[l0, a, -1], [l1, b, 1]]) if (on) { const uu = sg < 0 ? u0 : u1, t = [-q.nz * T.side * sg, 0, q.nx * T.side * sg], A = [nd(w, 1, -0.05, 0, uu, S.vOut(uk, 0)), nd(w, 1, h, up, uu, S.vOut(uk, h)), nd(w, -1, h, up, uu + (sg < 0 ? 0.02 : -0.02), S.vOut(uk, h)), nd(w, -1, -0.05, 0, uu + (sg < 0 ? 0.02 : -0.02), S.vOut(uk, 0))]; for (const x of A) { x[1][0] += t[0] * 0.02; x[1][2] += t[2] * 0.02; } face(0, ...A, i, t[0], 0, t[2]); } }
      c = e;
    }
    if (k === 2) for (const [w, d] of [[0, -1], [T.len, 1]]) { onCurve(T, w, q); face(0, node(T, k, w, IN, 0, 0, 0, 0.2, 5), node(T, k, w, -HALF - 0.05, 0, 0, 0, 0.23, 5), node(T, k, w, -HALF - 0.05, -DEEP, 0, 0, 0.23, 0), node(T, k, w, HALF + 0.25, -DEEP, 0, 0, 0.2, 0), i, q.nz * T.side * d, 0, -q.nx * T.side * d); }
    // outer face
    const ws = []; for (let w = S.w0[k]; w < S.w1[k] - 0.05;) { ws.push(w); w += T.tight[clamp(Math.round(w / DW), 0, T.n - 1)] || T.tight[clamp(Math.round(w / DW) + 8, 0, T.n - 1)] ? 0.1 : R.pieceAt(onCurve(T, w, q).s).kind === 'stairs' ? 0.75 : 1; } ws.push(S.w1[k]);
    const hs = [0, -RH, -(BRICK_ROWS + 1) * RH, -DEEP], kinds = [1, 0, 1]; const nd = (w, h) => node(T, k, w, HALF - CORE - BATTER * h, h, CORE, 0, U(w), S.vOut(uk, h));
    for (let n = 0; n + 1 < ws.length; n++) { let a = ws[n], b = ws[n + 1]; const sa = onCurve(T, a, q).s, sb = onCurve(T, b, q).s, sm_ = (sa + sb) / 2; if (k < 2 && bodyAt(sm_ + 0.6) && bodyAt(sm_ - 0.6)) continue;
      const g = k < 2 && holeAt(sm_, 1); onCurve(T, (a + b) / 2, q); const nx = q.nx, nz = q.nz;
      if (g) { // the broken end leans into the hole
        const lim = (w, h) => { const s = onCurve(T, w, q).s; const l = g.s0 + 0.9 + 0.14 * -h, r = g.s1 - 0.9 - 0.14 * -h, m = (g.s0 + g.s1) / 2; return s <= m ? (s > l ? wOf(T, l) : w) : s < r ? wOf(T, r) : w; };
        for (let d = 0; d < 3; d++) { const A = nd(lim(a, hs[d]), hs[d]), B = nd(lim(b, hs[d]), hs[d]), Cc = nd(lim(b, hs[d + 1]), hs[d + 1]), D = nd(lim(a, hs[d + 1]), hs[d + 1]); if ((onCurve(T, a, q).s < (g.s0 + g.s1) / 2) === (onCurve(T, b, q).s <= (g.s0 + g.s1) / 2)) face(kinds[d], A, B, Cc, D, i, nx, 0, nz); }
        continue; }
      for (let d = 0; d < 3; d++) face(kinds[d], nd(a, hs[d]), nd(b, hs[d]), nd(b, hs[d + 1]), nd(a, hs[d + 1]), i + (T.bend[clamp(Math.round((a + b) / 2 / DW), 0, T.n - 1)] ? 0.25 : 0), nx, 0, nz); // .25: show the painted stones also from near, wedges between short stones stay unseen
    }
  }
  // floor: flat strips a little under the tops of the stones
  const FL = S.floorLayer, fn = (s, t, y, up, uu = s, vt = t) => { const p = R.at(clamp(s, 0, R.LENGTH), t, o); return [[p.x, y, p.z], [0, up, 0], S.us(uu), S.vFloor(clamp(vt, -S.whw, S.whw))]; };
  const strip = (m, s0, s1, tl0, tr0, tl1, tr1, y0, y1) => face(m, fn(s0, tl0, y0, FCORE), fn(s0, tr0, y0, FCORE), fn(s1, tr1, y1, FCORE), fn(s1, tl1, y1, FCORE), FL, 0, 1, 0);
  for (const p of R.PIECES) { const A = Math.max(p.s0, S.s0), B = Math.min(p.s1, S.s1); if (B - A < 1e-6) continue;
    if (p.kind === 'stairs') { const e = p.hw + 0.3; let y0 = p.y0; if (A < p.s0 + 0.5) strip(0, A, Math.min(B, p.s0 + 0.53), -e, e, -e, e, y0 - FCORE, y0 - FCORE);
      p.steps.forEach((q, n) => { const d = 0.31 + 0.07 * hash(n, p.index, 62), s0 = Math.max(A, q.s0), s1 = Math.min(B, q.s1), F = q.s0 + 0.04, back = 0.04;
        if (q.s0 >= A && q.s0 < B) { const lo = y0 - 0.09, hi = q.y - FCORE, V = (t, y, u) => { const v = fn(F, t, y, y === hi ? FCORE : 0, q.s0 + u, t); v[1][0] -= o.fx * 0.036; v[1][2] -= o.fz * 0.036; return v; }; face(1, V(-e, lo, 0.03), V(e, lo, 0.03), V(e, hi, d * 0.5), V(-e, hi, d * 0.5), FL, -o.fx, 0, -o.fz); }
        if (s1 > s0) { const m = clamp(q.s0 + d, s0, s1), a = Math.max(s0, F), y = q.y - FCORE; if (m > a) strip(1, a, m, -e, e, -e, e, y, y); const b = q.s1 === s1 ? s1 + back : s1; if (b > Math.max(m, a)) strip(0, Math.max(m, a), b, -e, e, -e, e, y, y); } y0 = q.y; });
      continue; }
    const court = p.kind === 'court' || p.kind === 'arena', ext = s => bodyAt(s) ? R.PASSAGE_HW + 0.5 : hwRaw(s) + 0.3; let s = A;
    while (s < B - 1e-6) { const v = court && (s < p.s0 + 3.2 || s > p.s1 - 3.5); let e = Math.min(B, s + (v ? 0.125 : 1)); const sc = (s + e) / 2; let s0 = s, s1 = e; s = e;
      const bs = bodyAt(s0 + 1e-4), be = bodyAt(s1 - 1e-4); if (bs !== be) { const b = bs || be, c = (b.s0 + b.s1) / 2 + (bs ? 0.5 : -0.5) * R.TOWER_BODY; s = s1 = clamp(c, s0 + 1e-3, s1); }
      if (p.kind === 'gap') { const l = p.s0 + 0.97, r = p.s1 - 0.97; if (s0 >= l && s1 <= r) continue; if (s0 < l) s1 = Math.min(s1, l); else s0 = Math.max(s0, r); if (s1 <= s0) continue; }
      const e0 = ext(s0 + 1e-3), e1 = ext(s1 - 1e-3), ya = R.rampY(s0) - FCORE, yb = R.rampY(s1) - FCORE; void sc;
      if (p.kind === 'court') { strip(0, s0, s1, -e0, -WAY, -e1, -WAY, ya, yb); strip(1, s0, s1, -WAY, WAY, -WAY, WAY, ya, yb); strip(0, s0, s1, WAY, e0, WAY, e1, ya, yb); }
      else strip(p.kind === 'arena' ? 1 : 0, s0, s1, -e0, e0, -e1, e1, ya, yb); }
  }
  for (const g of GAPS) { // ends of the hole and its ground
    const gn = (s, t, h, u, v, outS = 0) => { const p = R.at(s, t, o); return [[p.x, g.y0 + h, p.z], [p.fx * outS, 0, p.fz * outS], u, v]; };
    for (const end of [0, 1]) { const cut = end ? g.s1 - 0.96 : g.s0 + 0.96, dir = end ? -1 : 1; if (cut < S.s0 || cut >= S.s1) continue; const W0 = 2.6, W1 = 2.95, H = -R.GAP_DEPTH - 0.2; R.at(cut, 0, o); const fx = o.fx * dir, fz = o.fz * dir;
      face(0, gn(cut - dir * 0.05, -W0, -FCORE, 0.1, S.vOut(0, 0)), gn(cut - dir * 0.05, W0, -FCORE, 0.55, S.vOut(0, 0)), gn(cut + dir * (0.14 * -H - 0.05), W1, H, 0.55, S.vOut(0, H)), gn(cut + dir * (0.14 * -H - 0.05), -W1, H, 0.1, S.vOut(0, H)), i, fx, 0, fz); }
    for (let e = 0; e < 10; e++) { const s0 = g.s0 + 1 + e * 0.4, s1 = s0 + 0.4, m = (s0 + s1) / 2; if (m < S.s0 || m >= S.s1) continue; const y = s => { const d = Math.min(s - g.s0 - 1, g.s1 - 1 - s); return -R.GAP_DEPTH - 0.04 + talus(d); };
      for (let t = -4; t < 4; t += 1) { const yy = (s, t) => -Math.max(0, Math.abs(t) - 2.9) * 0.9 -R.GAP_DEPTH - 0.04 + (y(s) + R.GAP_DEPTH + 0.04) * Math.exp(-Math.max(0, Math.abs(t) - 2.6)); face(0, gn(s0, t, yy(s0, t), 0.2, 1), gn(s0, t + 1, yy(s0, t + 1), 0.2, 1), gn(s1, t + 1, yy(s1, t + 1), 0.2, 1), gn(s1, t, yy(s1, t), 0.2, 1), i, 0, 1, 0); } }
  }
  if (i === CHUNKS - 1) { const h = p => [[p.x, 0, p.z], [0, 0, 0]], y = R.rampY(R.LENGTH), mk = (t, yy, u, v) => { const p = R.at(R.LENGTH, t, o), n = h(p); n[0][1] = yy; return [...n, u, v]; }; face(1, mk(-2.9, y, 0.1, DEEP), mk(2.9, y, 0.6, DEEP), mk(2.9, y - DEEP, 0.6, 0), mk(-2.9, y - DEEP, 0.1, 0), i, o.fx, 0, o.fz); } // close the far end
  return Q.map(l => new Float32Array(l));
}

/** Boards over each hole: { s, t, y, len (across), wide (along), thick, turn, seed } and two beams below. */
export function planks() {
  return GAPS.map(g => { const list = [], a = g.s0 + 1.005, b = g.s1 - 1.005, n = 17, d = (b - a) / n;
    for (let j = 0; j < n; j++) list.push({ s: a + (j + 0.5) * d, t: (hash(j, 90) - 0.5) * 0.05, y: g.y0 - 0.002 - hash(j, 96) * 0.006, len: R.PLANK_HW * 2 + (hash(j, 91) - 0.2) * 0.12, wide: d - 0.008 - hash(j, 92) * 0.012, thick: 0.05, turn: (hash(j, 93) - 0.5) * 0.02, seed: hash(j, 94) });
    for (const t of [-0.52, 0.52]) list.push({ s: (a + b) / 2, t, y: g.y0 - 0.064, len: 0.17, wide: b - a + 0.5, thick: 0.2, turn: 0, seed: hash(t * 100, 95) });
    return { piece: g, list }; });
}
