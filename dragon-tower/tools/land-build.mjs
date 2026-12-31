// Makes assets/land/land.bin: node --max-old-space-size=6000 tools/land-build.mjs [previewFolder]
// Large shapes (spine under the path, valleys, lake, ranges) -> ridged noise -> river erosion (water carves
// downhill, slopes slide) -> rain drops -> smoothing. Three square maps with one centre: 2, 12 and 24 m between points.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
import * as R from '../js/route.js';
import { LAKE_Y, MAPS, CX, CZ } from '../js/land-height.js';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets/land/'), preview = process.argv[2];
const T0 = Date.now(), log = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1) + 's', ...a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, u) => a + (b - a) * u, ss = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const RAND = R.rng(20261031);

// gradient noise, -1..1
const P = new Uint8Array(512), G = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8 + .2), Math.sin(i * Math.PI / 8 + .2)]);
{ const a = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = RAND() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = i & 255, b = j & 255;
  const g = (p, q, du, dv) => { const w = G[P[P[p & 255] + (q & 255)] & 15]; return w[0] * du + w[1] * dv; };
  const fu = u * u * u * (u * (u * 6 - 15) + 10), fv = v * v * v * (v * (v * 6 - 15) + 10);
  return 1.5 * lerp(lerp(g(a, b, u, v), g(a + 1, b, u - 1, v), fu), lerp(g(a, b + 1, u, v - 1), g(a + 1, b + 1, u - 1, v - 1), fu), fv);
}
const fbm = (x, y, o) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x + i * 17.3, y - i * 9.1); a *= .5; x *= 2.03; y *= 2.03; } return s; };
function ridged(x, y, o) { // 0..1, sharp crests; small ridges only grow on high ground
  let a = .5, s = 0, w = 1, n = 0; for (let i = 0; i < o; i++) { let r = 1 - Math.min(1, Math.abs(noise(x + i * 31.7, y + i * 11.3)) * 1.25); r *= r * w; w = clamp(r * 1.9, 0, 1); s += r * a; n += a; a *= .52; x *= 2.07; y *= 2.07; } return s / n;
}

// ---------- the spine: the path, and how the ridge goes on behind the start and drops away behind the great tower
const spine = [[330, 1500, 330], [260, 1080, 270], [190, 760, 95], [120, 480, -18], [50, 230, -34], [14, 90, -14], [2, 24, -4]];
for (let s = 0; s <= R.LENGTH; s += 8) { const p = R.at(s); spine.push([p.x, p.z, R.rampY(s) - 5]); }
spine.push([2, -556, 36], [-8, -585, 14], [-14, -640, -26], [10, -760, -62], [60, -900, -84]);
function spineAt(x, z, o) { let bd = 1e18; for (let i = 0; i < spine.length - 1; i++) { const a = spine[i], b = spine[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1), d = (a[0] + dx * u - x) ** 2 + (a[1] + dz * u - z) ** 2; if (d < bd) { bd = d; o.y = lerp(a[2], b[2], u); o.side = dx * (z - a[1]) - dz * (x - a[0]); } } o.d = Math.sqrt(bd); return o; }
// how high mountains may stand, as rise per metre seen from the path: low behind the great tower and under the sun
const LIM = [[-180, .30], [-120, .27], [-75, .25], [-45, .17], [-26, .10], [-12, .06], [12, .06], [26, .08], [38, .085], [52, .105], [72, .19], [110, .27], [180, .30]];
const limit = az => { for (let i = 1; i < LIM.length; i++) if (az <= LIM[i][0]) { const a = LIM[i - 1], b = LIM[i]; return lerp(a[1], b[1], ss(a[0], b[0], az)); } return .3; };
const o = {};
function macro(x, z, oct) {
  const wx = x + 260 * fbm(x / 1500 + 3, z / 1500, 3), wz = z + 260 * fbm(x / 1500 - 8, z / 1500 + 5, 3);
  const dx = x - CX, dz = z - CZ, r = Math.hypot(dx, dz), az = Math.atan2(-dx, -dz) * 180 / Math.PI;
  // ranges
  const cap = r * limit(az) * (1 + .1 * noise(x / 900, z / 900)), grow = ss(520, 2300, r);
  const amp = Math.min(cap * 1.12 + 40, 90 + 640 * grow + 420 * ss(3000, 9000, r)) + 80;
  let h = -68 + 9 * noise(x / 310, z / 310) + 62 * ridged(wx / 820 + 6, wz / 820, Math.min(oct, 6)) * ss(560, 1300, r) + amp * (.10 + 1.02 * ridged(wx / 2700 + 1.7, wz / 2700 + .4, oct)) * ss(330, 1250, r + 120 * noise(x / 420, z / 420));
  // right valley: a river that runs to the right and out
  const rv = Math.abs(x - (400 + 130 * Math.sin(z / 520) + 60 * noise(z / 260, 4.2))), rvw = ss(520, 60, rv) * ss(2600, 1500, Math.abs(z + 300));
  h = lerp(h, -66 - 13 * ss(700, -1100, z) + rv * .14 + 5 * noise(x / 120, z / 120), rvw);
  // lake basin, long, ahead and to the left
  const lx = x + 500 + 60 * Math.sin(z / 230), lz = z + 700, c = Math.cos(.22), n = Math.sin(.22), la = (lx * c - lz * n) / 255, lb = (lx * n + lz * c) / 700;
  const lr = Math.sqrt(la * la + lb * lb) + .24 * fbm(x / 210, z / 210, 4), lw = ss(1.6, 1, lr);
  h = lerp(h, LAKE_Y + 34 * (lr - 1), lw);
  // the spine: steep near the top, longer feet, with spurs
  const q = spineAt(x + 14 * fbm(x / 90, z / 90, 3) * 1, z, o), d = q.d;
  const spur = ridged(x / 240 + 5, z / 240, 4) - .35, foot = 150 + 30 * noise(x / 200, z / 200);
  const drop = Math.max(0, d - 7) * .60 - 26 * ss(160, 420, d) - spur * Math.min(34, d * .30);
  const sp = q.y - drop, k = 26, u = clamp(.5 + .5 * (sp - h) / k, 0, 1);
  return lerp(h, sp, u) + k * u * (1 - u);
}

// ---------- maps
const make = m => ({ ...m, h: new Float32Array(m.n * m.n), px: i => CX + (i - m.n / 2) * m.cell, pz: j => CZ + (j - m.n / 2) * m.cell });
function sample(m, x, z) { // cubic B-spline, as in the game
  const f = (x - CX) / m.cell + m.n / 2, g = (z - CZ) / m.cell + m.n / 2, i = clamp(Math.floor(f), 1, m.n - 3), j = clamp(Math.floor(g), 1, m.n - 3), u = clamp(f - i, 0, 1), v = clamp(g - j, 0, 1);
  const w = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], a = w(u), b = w(v); let s = 0;
  for (let q = 0; q < 4; q++) { const k = (j - 1 + q) * m.n + i - 1; s += b[q] * (a[0] * m.h[k] + a[1] * m.h[k + 1] + a[2] * m.h[k + 2] + a[3] * m.h[k + 3]); } return s;
}
/** Water runs down the steepest way, carves by (area above)^.5, and slopes over the angle of rest slide. */
function rivers(m, { iters, K, talus, keep, mask }) {
  const n = m.n, N = n * n, h = m.h, h0 = keep ? h.slice() : null, order = new Int32Array(N), rec = new Int32Array(N), area = new Float32Array(N), done = new Uint8Array(N), lev = new Float32Array(N);
  const heap = new Int32Array(N + 1), D = [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1]; let hn = 0;
  const push = i => { let c = hn++; const v = lev[i]; while (c > 0) { const p = (c - 1) >> 1; if (lev[heap[p]] <= v) break; heap[c] = heap[p]; c = p; } heap[c] = i; };
  const pop = () => { const r = heap[0], i = heap[--hn], v = lev[i]; let c = 0; for (;;) { let k = 2 * c + 1; if (k >= hn) break; if (k + 1 < hn && lev[heap[k + 1]] < lev[heap[k]]) k++; if (lev[heap[k]] >= v) break; heap[c] = heap[k]; c = k; } heap[c] = i; return r; };
  for (let it = 0; it < iters; it++) {
    done.fill(0); area.fill(m.cell * m.cell); hn = 0; let c = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (i === 0 || j === 0 || i === n - 1 || j === n - 1 || h[k] < LAKE_Y) { done[k] = 1; lev[k] = h[k]; rec[k] = k; push(k); } }
    while (hn) { const k = pop(); order[c++] = k; const x = k % n, z = (k / n) | 0, y = lev[k];
      if (rec[k] !== k) { let b = 0, br = rec[k]; for (let q = 0; q < 8; q++) { const e = k + D[q]; if (done[e] !== 2) continue; const s = (y - lev[e]) * (q < 4 ? 1 : .7071) * (.7 + .6 * RAND()); if (s > b) { b = s; br = e; } } rec[k] = br; }
      done[k] = 2;
      if (x > 0 && z > 0 && x < n - 1 && z < n - 1) for (let q = 0; q < 8; q++) { const e = k + D[q]; if (!done[e]) { done[e] = 1; rec[e] = k; lev[e] = Math.max(h[e], y); push(e); } }
      else for (let q = 0; q < 4; q++) { const ex = x + (q === 0 ? -1 : q === 1 ? 1 : 0), ez = z + (q === 2 ? -1 : q === 3 ? 1 : 0); if (ex < 0 || ez < 0 || ex >= n || ez >= n) continue; const e = ez * n + ex; if (!done[e]) { done[e] = 1; rec[e] = k; lev[e] = Math.max(h[e], y); push(e); } }
    }
    for (let q = c - 1; q >= 0; q--) { const k = order[q]; if (rec[k] !== k) area[rec[k]] += area[k]; }
    for (let q = 0; q < c; q++) { const k = order[q], r = rec[k]; if (r === k) continue; const dg = Math.abs(k - r), dist = m.cell * (dg === 1 || dg === n ? 1 : 1.4142), mk = mask ? mask[k] : 1;
      const F = K * Math.sqrt(area[k]) / dist * mk; let y = h[r] < h[k] ? (h[k] + F * h[r]) / (1 + F) : h[k] + (h[r] - h[k]) * .5 * mk;
      const mx = h[r] + talus(k) * dist; if (y > mx) y = lerp(y, mx, .6 * mk); if (keep) y += (h0[k] - y) * keep; h[k] = y; }
  }
  m.area = area; return m;
}
function blur(m, amt, mask) { const n = m.n, a = m.h.slice(); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; m.h[k] = lerp(a[k], (a[k - 1] + a[k + 1] + a[k - n] + a[k + n]) / 4, amt * (mask ? mask[k] : 1)); } }
/** Rain: every drop runs downhill, takes earth where it is fast and leaves it where it is slow. */
function rain(m, count, mask, reach) {
  const n = m.n, h = m.h, c = m.cell, B = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const w = Math.max(0, 2.6 - Math.hypot(a, b)); if (w) B.push([a + b * n, w]); } const bs = B.reduce((s, b) => s + b[1], 0); B.forEach(b => b[1] /= bs);
  for (let q = 0; q < count; q++) {
    const near = q % 3 ? 1 : .35; let x = n / 2 + (RAND() - .5) * reach * near, z = n / 2 + (RAND() - .5) * reach * near, dx = 0, dz = 0, v = 1, w = 1, s = 0;
    for (let t = 0; t < 90; t++) {
      const i = x | 0, j = z | 0; if (i < 4 || j < 4 || i > n - 6 || j > n - 6) break; const k = j * n + i, u = x - i, f = z - j;
      const a = h[k], b = h[k + 1], d = h[k + n], e = h[k + n + 1], gx = ((b - a) * (1 - f) + (e - d) * f) / c, gz = ((d - a) * (1 - u) + (e - b) * u) / c, y = lerp(lerp(a, b, u), lerp(d, e, u), f);
      dx = dx * .25 - gx * .75; dz = dz * .25 - gz * .75; const l = Math.hypot(dx, dz); if (l < 1e-5) break; dx /= l; dz /= l; x += dx; z += dz;
      const i2 = x | 0, j2 = z | 0; if (i2 < 4 || j2 < 4 || i2 > n - 6 || j2 > n - 6) break; const k2 = j2 * n + i2, u2 = x - i2, f2 = z - j2, y2 = lerp(lerp(h[k2], h[k2 + 1], u2), lerp(h[k2 + n], h[k2 + n + 1], u2), f2), dy = y2 - y;
      const cap = Math.max(-dy / c, .02) * v * w * 1.6; const mk = mask[k];
      if (dy > 0 || s > cap) { const dep = (dy > 0 ? Math.min(dy, s) : (s - cap) * .12) * mk; s -= dep; h[k] += dep * (1 - u) * (1 - f); h[k + 1] += dep * u * (1 - f); h[k + n] += dep * (1 - u) * f; h[k + n + 1] += dep * u * f; }
      else { const er = Math.min((cap - s) * .16, -dy) * mk; s += er; for (const [bo, bw] of B) h[k + bo] -= er * bw; }
      v = Math.sqrt(Math.max(.05, v * v * .92 - dy / c * 1.2)); w *= .985; if (y2 < LAKE_Y - 1) break;
    }
  }
}

// ---------- far, middle, near
const [NEAR, MID, FAR] = MAPS.map(make);
const hard = (m, lo, hi, f) => { const t = new Float32Array(m.n * m.n); for (let j = 0; j < m.n; j++) for (let i = 0; i < m.n; i++) { const x = m.px(i), z = m.pz(j); t[j * m.n + i] = lerp(lo, hi, ss(-.35, .45, fbm(x / f, z / f, 3))); } return k => t[k]; };
for (let j = 0; j < FAR.n; j++) for (let i = 0; i < FAR.n; i++) FAR.h[j * FAR.n + i] = macro(FAR.px(i), FAR.pz(j), 6);
log('far shape'); rivers(FAR, { iters: 26, K: .0065, talus: hard(FAR, .75, 1.35, 1100), keep: .035 }); blur(FAR, .25); log('far eroded');
for (let j = 0; j < MID.n; j++) for (let i = 0; i < MID.n; i++) { // the same shapes with finer noise, held to the eroded far map
  const x = MID.px(i), z = MID.pz(j), a = sample(FAR, x, z), near = ss(1500, 700, Math.hypot(x - CX, z - CZ));
  const det = (ridged(x / 330 + 2, z / 330 + 7, 4) - .33) * 46 * ss(-80, 60, a);
  MID.h[j * MID.n + i] = lerp(a + det, macro(x, z, 8), near); }
log('mid shape'); rivers(MID, { iters: 22, K: .007, talus: hard(MID, .8, 1.5, 700), keep: .045 }); blur(MID, .15);
const edge = (m, big, w) => { for (let j = 0; j < m.n; j++) for (let i = 0; i < m.n; i++) { const e = Math.min(i, j, m.n - 1 - i, m.n - 1 - j) / w; if (e < 1) { const k = j * m.n + i; m.h[k] = lerp(sample(big, m.px(i), m.pz(j)), m.h[k], ss(.25, 1, e)); } } };
edge(MID, FAR, 80); log('mid eroded');
// the ground under and beside the path
const HWS = s => { let w = 0; for (let e = -4; e <= 4; e += 1) w = Math.max(w, R.halfWidth(clamp(s + e, 0, R.LENGTH))); return w; }, L = {};
const gapP = R.PIECES.find(p => p.kind === 'gap'), keepP = R.PIECES.find(p => p.kind === 'keep'), end = R.at(R.LENGTH);
function floor(s, t) {
  const wild = noise(s / 37 + 3.3, t > 0 ? 8.1 : 2.7); let D = 4.95 - .8 * wild; D = clamp(D, 4.1, 5.7);
  D = lerp(1.42, D, ss(9, 24, s)); D = lerp(D, 1.35, ss(keepP.s0 + 1, keepP.s0 + 9, s)); // start and summit plateau lie high
  const g = 1 - ss(gapP.len / 2 + .2, gapP.len / 2 + 5, Math.abs(s - gapP.s0 - gapP.len / 2)); // the gap is a gully across the ridge
  return R.rampY(s) - lerp(D, 10.6 + Math.abs(t) * .12, g);
}
const PATH = new Float32Array(NEAR.n * NEAR.n), PW = new Float32Array(NEAR.n * NEAR.n), MASK = new Float32Array(NEAR.n * NEAR.n).fill(1);
for (let j = 0; j < NEAR.n; j++) for (let i = 0; i < NEAR.n; i++) {
  const x = NEAR.px(i), z = NEAR.pz(j), k = j * NEAR.n + i, b = sample(MID, x, z); NEAR.h[k] = b + (ridged(x / 95 + 4, z / 95 + 1, 4) - .33) * 9 * ss(LAKE_Y - 2, LAKE_Y + 40, b) + (2.2 * fbm(x / 30, z / 30, 4) + (ridged(x / 44 + 9, z / 44, 3) - .33) * 4.5) * ss(LAKE_Y - 1, LAKE_Y + 14, b);
  if (Math.abs(x) > 130 || z > 80 || z < -640) continue; const l = R.locate(x, z, 70, L); if (!l) continue;
  const over = l.s >= R.LENGTH - .01 ? (x - end.x) * end.fx + (z - end.z) * end.fz : l.s <= .01 ? z : 0; // metres past an end of the path
  let w = HWS(l.s) + 1.6, d = l.dist - w; if (l.s >= keepP.s0) w = lerp(w, 21, ss(keepP.s0, keepP.s0 + 7, l.s)), d = l.dist - w;
  if (over > 0) d = Math.max(0, Math.abs(l.t) - w) + Math.max(0, over - (l.s > 1 ? 9 : 10));
  const wob = 15 + 7 * noise(x / 22, z / 22); PATH[k] = floor(l.s, l.t) - Math.max(0, d) * .30; PW[k] = 1 - ss(0, wob, d); MASK[k] = ss(2, wob + 14, d);
}
const lay = () => { for (let k = 0; k < PW.length; k++) if (PW[k] > 0) NEAR.h[k] = lerp(NEAR.h[k], PATH[k], PW[k]); };
lay(); edge(NEAR, MID, 120); log('near shape');
{ const n = NEAR.n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) MASK[j * n + i] *= ss(20, 130, Math.min(i, j, n - 1 - i, n - 1 - j)); }
rivers(NEAR, { iters: 7, K: .010, talus: hard(NEAR, .85, 1.7, 160), keep: .05, mask: MASK }); log('near rivers');
rain(NEAR, 1500000, MASK, NEAR.n - 60); log('near rain'); blur(NEAR, .3, MASK); lay(); edge(NEAR, MID, 60);

// ---------- save: whole numbers of `step` metres, minus a guess from the neighbours, low and high bytes apart, deflate
const parts = [], head = [];
for (const m of [NEAR, MID, FAR]) {
  const n = m.n, q = new Int32Array(n * n); let lo = 1e9, hi = -1e9; for (const v of m.h) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const base = Math.floor(lo); for (let k = 0; k < q.length; k++) q[k] = Math.round((m.h[k] - base) / m.step); if ((hi - base) / m.step > 65535) throw 'step too small';
  const b = Buffer.alloc(n * n * 2); let c = 0;
  for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) { const k = j * n + i, g = j && i ? q[k - 1] + q[k - n] - q[k - n - 1] : i ? q[k - 1] : j ? q[k - n] : 0; let e = q[k] - g; e = ((e << 1) ^ (e >> 31)) & 0x1ffff; if (e > 65535) throw 'jump'; b[c + i] = e & 255; b[c + n + i] = e >> 8; } c += 2 * n; }
  const z = zlib.deflateRawSync(b, { level: 9, memLevel: 9 }); parts.push(z); head.push(base, z.length); log('map', n, m.cell, 'from', lo.toFixed(0), 'to', hi.toFixed(0), (z.length / 1e6).toFixed(2) + ' MB');
  if (preview) fs.writeFileSync(path.join(preview, `land-${m.cell}.f32`), Buffer.from(m.h.buffer));
}
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(out + 'land.bin', Buffer.concat([Buffer.from(new Int32Array(head).buffer), ...parts])); log('written');
