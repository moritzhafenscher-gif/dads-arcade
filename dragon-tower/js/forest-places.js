// Where the trees stand. Pure code: runs in the forest worker and in node. Kinds stand in groups, by slope, height and noise.
// Result: 12 bytes a tree, sorted into cells: A = Uint16 [x, z, y, yaw<<8 | size], B = Uint8 [model + 32 if it stands alone, tint, sun over the mountains, rank in its cell].
import { rng, at, locate, height, LENGTH, PIECES, PARAPET_W, STEP } from './route.js';
import { loadLand, landHeight, landSlope, LAKE_Y } from './land-height.js';
export const CELL = 48, REACH = 2000, OX = -REACH, OZ = -264 - REACH, CELLS = Math.ceil(2 * REACH / CELL), QXZ = 2 * REACH / 65535, QY = 0.02, Y0 = -400, SMIN = .45, SQ = .007; // size = SMIN + byte * SQ
const SUN = [-.5999, .22495, -.76781], SH = Math.hypot(SUN[0], SUN[2]), SX = SUN[0] / SH, SZ = SUN[2] / SH, TAN = SUN[1] / SH; // same sun as env.js (13 degrees, 38 to the left)
const ss = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
const h2 = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const vn = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (h2(i, j, s) * (1 - u) + h2(i + 1, j, s) * u) * (1 - v) + (h2(i, j + 1, s) * (1 - u) + h2(i + 1, j + 1, s) * u) * v; };
const fb = (x, y, s) => vn(x, y, s) * .55 + vn(x * 2.1 + 7, y * 2.1 + 3, s + 1) * .3 + vn(x * 4.7, y * 4.7, s + 2) * .15;

/** models: [{ radius, top, bottom }] by model number. want: how many trees. */
export async function plant(models, want = 200000) {
  await loadLand(); const t0 = Date.now(), G = 8, W = Math.ceil(2 * REACH / G) + 1, H = new Float32Array(W * W), S = new Float32Array(W * W), dens = new Float32Array(W * W), sunny = new Uint8Array(W * W), dp = new Float32Array(W * W).fill(1e9);
  for (let j = 0, k = 0; j < W; j++) for (let i = 0; i < W; i++, k++) { const x = OX + i * G, z = OZ + j * G; H[k] = landHeight(x, z); S[k] = landSlope(x, z); }
  const hg = (x, z) => { const a = Math.min(W - 1.001, Math.max(0, (x - OX) / G)), b = Math.min(W - 1.001, Math.max(0, (z - OZ) / G)), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * W + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + W] * (1 - u) + H[k + W + 1] * u) * v; };
  const far = (x, z) => Math.abs(x) < REACH - 1 && Math.abs(z + 264) < REACH - 1 ? hg(x, z) : landHeight(x, z);
  // distance to the path for every grid point (coarse), sun over the mountains, density
  const path = []; for (let s = 0; s <= LENGTH; s += 4) path.push(at(s, 0));
  let sum = 0, sumFar = 0;
  for (let j = 0, k = 0; j < W; j++) for (let i = 0; i < W; i++, k++) {
    const x = OX + i * G, z = OZ + j * G, y = H[k]; let d = 1e9; for (const p of path) d = Math.min(d, (p.x - x) ** 2 + (p.z - z) ** 2); d = dp[k] = Math.sqrt(d);
    if (y < LAKE_Y + 1.5) continue;
    let m = 1; for (let t = 24; t < 2600; t *= 1.12) { m = Math.min(m, (y + 7 + t * TAN - far(x + SX * t, z + SZ * t)) / t); if (m < -.03) break; } sunny[k] = 255 * ss(-.012, .016, m);
    const clear = fb(x / 70, z / 70, 90), rock = 1 - ss(1.05, 1.75, S[k] + (vn(x / 23, z / 23, 95) - .5) * .5); // glades and bare rock
    dens[k] = (1 - .85 * ss(.60, .70, clear) * ss(50, 120, d)) * rock * ss(LAKE_Y + 1.5, LAKE_Y + 6, y) * (1 - .72 * ss(350, 1700, d)) * (1 - ss(REACH - 260, REACH - 20, Math.hypot(x, z + 264))); sum += dens[k]; if (d >= 175) sumFar += dens[k];
  }
  const T = [], hash = new Map(), hk = (x, z) => (Math.floor(x / 4) + 2048) * 4096 + Math.floor(z / 4) + 2048;
  const free = (x, z, r) => { const a = Math.floor(x / 4), b = Math.floor(z / 4), n = Math.ceil(r / 4); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const t of hash.get((a + i + 2048) * 4096 + b + j + 2048) ?? []) if ((t.x - x) ** 2 + (t.z - z) ** 2 < Math.max(r, t.keep) ** 2) return false; return true; };
  const add = t => { T.push(t); const k = hk(t.x, t.z), l = hash.get(k); if (l) l.push(t); else hash.set(k, [t]); };

  // ---- rules beside the path. sun: seen from the eye every 2 m, trees may cover it at most 40 % of any 24 m. View: nothing in the line to the great tower.
  const EY = [], WIN = 6, keep = PIECES.find(p => p.kind === 'keep'), K = at((keep.s0 + keep.s1) / 2, 0), dark = [];
  for (let s = 0; s <= LENGTH; s += 2) { const p = at(s, 0); EY.push({ x: p.x, y: p.y + 1.65, z: p.z, s }); dark.push(0); }
  /** Largest size at which the tree breaks no rule (0 = none). lone: a chosen single tree. */
  function allowed(x, z, y, m, size, lone) {
    const M = models[m]; let L = locate(x, z, 60); const R = () => M.radius * size;
    if (L) {
      const edge = L.dist - (L.hw + PARAPET_W + .7); if (edge < 3) return 0; // 3 m from the foot of the wall
      const py = L.y; // crowns stay out of the walkway: low ones may touch the wall, high ones keep their distance
      if (y + M.top * size > py + .3) { const most = (edge - (lone ? -2.0 : .6)) / (M.radius * .92); if (size > most) size = most; }
      if (!lone) { const cap = py + 1.0 + Math.max(0, edge - 4) * .55; if (y + M.top * size > cap) size = (cap - y) / M.top; }
      if (size < SMIN) return 0;
    }
    // line to the tower
    for (let i = 0; i < EY.length; i += 3) { const e = EY[i]; if (e.s > keep.s0 - 20) break; const dx = K.x - e.x, dz = K.z - e.z, D = Math.hypot(dx, dz), a = ((x - e.x) * dx + (z - e.z) * dz) / D; if (a < 2 || a > D - 8) continue; const p = Math.abs((x - e.x) * dz - (z - e.z) * dx) / D; if (p > R() * .9 + 1 + a * .02) continue;
      const line = e.y + (K.y + 3 - e.y) * a / D; if (y + M.top * size > line) { size = (line - y) / M.top; if (size < SMIN) return 0; } }
    // the sun
    const hit = []; let low = 1e9;
    for (let i = 0; i < EY.length; i++) { const e = EY[i], a = (x - e.x) * SX + (z - e.z) * SZ; if (a < 1 || a > 220) continue; const p = Math.abs((x - e.x) * SZ - (z - e.z) * SX); if (p > R() * .85) continue; const ray = e.y + a * TAN; if (y + M.top * size * .97 < ray || y + M.bottom * size > ray) continue; hit.push(i); low = Math.min(low, (ray - y) / (M.top * .97)); }
    if (hit.length) {
      let ok = true; for (const i of hit) if (!dark[i]) { let c = 1; for (let k = Math.max(0, i - WIN); k <= Math.min(EY.length - 1, i + WIN); k++) if (k !== i && (dark[k] || hit.includes(k))) c++; if (c > (WIN * 2 + 1) * .4) { ok = false; break; } }
      if (!ok) { size = low * .99; return size < SMIN ? 0 : size; }
      for (const i of hit) dark[i] = 1;
    }
    return size;
  }
  // ---- 1: single trees that make the pictures, beside courts and now and then along the way
  const r = rng(20261), pick = (k, n) => k * 3 + Math.floor(n * 3) % 3; let lone = 0;
  const single = (s, side, kind, above, off, tint) => {
    for (let tr = 0; tr < 14; tr++) {
      const s1 = s + (r() - .5) * tr * .7, q = at(Math.min(LENGTH, Math.max(0, s1)), 0), hw = locate(q.x, q.z).hw, o = hw + PARAPET_W + .7 + 3.05 + off + tr * .22, p = at(Math.min(LENGTH, Math.max(0, s1)), side * o), y = landHeight(p.x, p.z), m = pick(kind, r()), M = models[m];
      if (landSlope(p.x, p.z) > 1.8 || y < LAKE_Y + 2 || !free(p.x, p.z, 4)) continue;
      const size = allowed(p.x, p.z, y, m, Math.min(1.75, Math.max(.8, (q.y + above - y) / M.top)), true); if (!size || y + M.top * size < q.y + 1.6) continue;
      add({ x: p.x, z: p.z, y: y - .15, m, size, yaw: r(), tint, lone: 1, keep: 4.5 * size }); lone++; return;
    }
  };
  for (const p of PIECES) {
    if (p.kind === 'court') { const c = (p.s0 + p.s1) / 2, g = p.index % 3; single(c - 5 + r() * 2, 1, 0, 5.4, .5, 60 + r() * 60); single(c + 6.5, 1, g === 1 ? 2 : 3, 6, 2.2, r() * 255); single(c + 3 + r() * 2, -1, 0, 5.4, .5, 30 + r() * 110); single(c - 7, -1, 3, 5.2, 1.8, r() * 255); single(c - 1, 1, 0, 4.6, 3.4, 150 + r() * 90); }
    if (p.kind === 'arena') for (const [u, side, k, a] of [[.12, 1, 0, 6], [.32, 1, 3, 7], [.55, 1, 0, 5.5], [.84, 1, 0, 6.5], [.14, -1, 3, 6], [.42, -1, 0, 6], [.7, -1, 3, 7], [.9, -1, 0, 6]]) single(p.s0 + p.len * u, side, k, a, .8 + r(), 40 + r() * 100);
    if (p.kind === 'paved') for (let s = p.s0 + 4; s < p.s1 - 2; s += 7.5 + r() * 4) single(s, r() < .5 ? 1 : -1, [0, 0, 3, 1][Math.floor(r() * 4)], 2.0 + r() * 2.6, .3 + r() * 1.6, r() * 200);
    if (p.kind === 'stairs') single(p.s0 + p.len * (.3 + .4 * r()), r() < .5 ? 1 : -1, r() < .6 ? 0 : 3, 3 + r() * 2, .4 + r(), r() * 160);
  }
  // ---- 2: the forest
  const scale = (want - T.length) / sum * 1.0, Q = new Float32Array(6); let cut = 0;
  const fill = (pass, factor) => {
    for (let j = 0; j < W - 1; j++) for (let i = 0; i < W - 1; i++) {
      const k = j * W + i, near = dp[k] < 175; if (near !== !pass || !dens[k]) continue;
      const w = dens[k] * scale * factor, n = Math.floor(w + h2(i, j, 5)); if (!n) continue; const o = Math.floor(h2(i, j, 6) * 4);
      for (let c = 0; c < n; c++) {
        const q = (c + o) % 4, x = OX + (i + ((q & 1) + .08 + .84 * h2(i, j, 10 + c * 9)) * .5) * G, z = OZ + (j + ((q >> 1) + .08 + .84 * h2(i, j, 11 + c * 9)) * .5) * G, y = near ? landHeight(x, z) : hg(x, z), sl = S[k]; if (y < LAKE_Y + 1.6) continue;
        const hollow = (hg(x + 40, z) + hg(x - 40, z) + hg(x, z + 40) + hg(x, z - 40)) / 4 - y, F = 95, d = dp[k], jit = s => (h2(i * 4 + c, j, s) - .5) * .10; // jitter only frays the edge of a group
        Q[0] = fb(x / F, z / F, 20) + .10 * ss(160, 30, d) - .01; Q[1] = fb(x / F, z / F, 30) + .015; Q[2] = fb(x / 80, z / 80, 40) - .05; Q[3] = fb(x / F, z / F, 50) + .13 * ss(.5, 1.3, sl) - .010 * Math.max(-9, Math.min(4, hollow)); Q[4] = fb(x / F, z / F, 60) + .012 * Math.max(-6, Math.min(9, hollow)) - .02 - .08 * ss(.9, 1.4, sl); Q[5] = fb(x / F, z / F, 70) + .035;
        let b = 0; for (let e = 0; e < 6; e++) { Q[e] += jit(100 + e); if (Q[e] > Q[b]) b = e; }
        const m = b * 3 + Math.floor(h2(i * 4 + c, j, 7) * 3); let size = (.72 + .5 * h2(i * 4 + c, j, 8) ** .8) * (1 - .22 * ss(1, 1.6, sl)) * (1 + .12 * ss(500, 1500, d));
        if (near) { if (!free(x, z, d < 60 ? 3.6 : 3)) { cut++; continue; } size = allowed(x, z, y, m, size, false); if (!size) { cut++; continue; } }
        const t = { x, z, y: y - .1 - .35 * Math.min(1.5, sl), m, size, yaw: h2(i * 4 + c, j, 12), tint: 255 * Math.min(1, Math.max(0, fb(x / 60, z / 60, 80) * 1.5 - .45 + h2(i * 4 + c, j, 13) * .45)), lone: 0, keep: 3 }; if (near) add(t); else T.push(t);
      }
    }
  };
  fill(0, 1); const nearN = T.length; fill(1, (want - nearN) / (sumFar * scale)); // the near part first: its rules cost trees
  // ---- sort into cells, inside a cell by a shuffled rank: the first part of a cell is an even thinning
  const n = T.length, key = new Uint32Array(n), start = new Uint32Array(CELLS * CELLS + 1), yr = new Float32Array(CELLS * CELLS * 2); for (let c = 0; c < CELLS * CELLS; c++) { yr[2 * c] = 1e9; yr[2 * c + 1] = -1e9; }
  for (let i = 0; i < n; i++) { const t = T[i], c = Math.floor((t.z - OZ) / CELL) * CELLS + Math.floor((t.x - OX) / CELL); key[i] = c; start[c + 1]++; t.rank = t.lone ? 0 : r(); yr[2 * c] = Math.min(yr[2 * c], t.y); yr[2 * c + 1] = Math.max(yr[2 * c + 1], t.y + models[t.m].top * t.size); }
  for (let c = 0; c < CELLS * CELLS; c++) start[c + 1] += start[c];
  const ord = [...Array(n).keys()].sort((a, b) => key[a] - key[b] || T[a].rank - T[b].rank), A = new Uint16Array(n * 4), B = new Uint8Array(n * 4);
  ord.forEach((o, i) => { const t = T[o], c = key[o], rk = (i - start[c]) / (start[c + 1] - start[c]); A[4 * i] = Math.round((t.x - OX) / QXZ); A[4 * i + 1] = Math.round((t.z - OZ) / QXZ); A[4 * i + 2] = Math.round((t.y - Y0) / QY); A[4 * i + 3] = Math.floor(t.yaw * 256) % 256 * 256 + Math.min(255, Math.max(0, Math.round((t.size - SMIN) / SQ)));
    const g = Math.round((t.z - OZ) / G) * W + Math.round((t.x - OX) / G); B[4 * i] = t.m + 32 * t.lone; B[4 * i + 1] = t.tint; B[4 * i + 2] = sunny[g]; B[4 * i + 3] = t.lone ? 0 : Math.floor(rk * 256); });
  let best = 0, run = 0, all = 0; for (const d of dark) { all += d; run = d ? run + 2 : 0; best = Math.max(best, run); }
  return { n, A, B, start, yr, info: { trees: n, lone, near: nearN, cut, sunHidden: all / dark.length, longestShade: best, ms: Date.now() - t0 } };
}
