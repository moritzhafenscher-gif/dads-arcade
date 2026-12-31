// Decides where every small plant stands. Runs in a worker (and in node for the test); no three.js.
// It walks along the real gaps between the stones and the ground beside the wall and asks at each place:
// how far is the edge, how old, is there sun, do feet walk here? Seeded, so every visit is the same.
//
// One plant = 16 bytes = 4 unsigned ints (one RGBA32UI pixel):
//   x: X 20 bit | Z low 12     y: Z high 8 | Y 18 | kind 4 | 2 free     z: turn, size, hue, light (8 each)     w: normal x, normal z, chance, openness (8 each)
import * as R from './route.js';
export const K = { GRASS: 0, TALL: 1, MOSS: 2, FERN: 3, FLOWER: 4, CREEPER: 5, LITTER: 6, LEAF: 7 }, KINDS = 8;
export const SIZE = [0.3, 1.1, 0.16, 0.8, 0.7, 0.12, 0.5, 0.16];     // metres at size = 255
export const CAP = [104e3, 72e3, 58e3, 8e3, 5e3, 47e3, 68e3, 38e3];  // together 400,000
export const CELL = 2, CELLS = Math.ceil(R.LENGTH / CELL), TEX_W = 1024;
const { min, max, abs, floor, hypot, PI } = Math, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
export const BOX = (() => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < R.N; i++) { x0 = min(x0, R.X[i]); x1 = max(x1, R.X[i]); z0 = min(z0, R.Z[i]); z1 = max(z1, R.Z[i]); } return { x: x0 - 40, z: z0 - 40, y: -30, w: max(x1 - x0, z1 - z0) + 80, h: 90 }; })();
const hash = (a, b, c) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const noise = (x, z, c) => { const i = floor(x), j = floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hash(i, j, c) * (1 - a) + hash(i + 1, j, c) * a) * (1 - b) + (hash(i, j + 1, c) * (1 - a) + hash(i + 1, j + 1, c) * a) * b; };
const patch = (x, z, size, c) => noise(x / size, z / size, c) * .65 + noise(x / size * 2.3, z / size * 2.3, c + 9) * .35;
const open = p => p.kind === 'court' || p.kind === 'arena';
/** How far from the edge something that stands up may grow: never where feet walk or where people fight. */
export const tallLimit = (p, hw) => p.kind === 'court' ? min(1.25, hw * .4) : p.kind === 'arena' ? min(2, hw * .4) : hw * .4;

export function layPlants({ sun, layoutChunk, chunkLen = 12, chunks, land, onProgress }) {
  const buf = CAP.map(c => new Uint32Array(c * 4)), cel = CAP.map(c => new Uint16Array(c)), n = new Uint32Array(KINDS), lost = new Uint32Array(KINDS), P = {}, G = {}, L = {}, A = {};
  const sh = hypot(sun[0], sun[2]);
  function put(k, x, y, z, s, turn, size, hue, light, nx, nz, chance, openness) {
    const i = n[k]; if (i >= CAP[k]) { lost[k]++; return; } n[k]++;
    const X = clamp((x - BOX.x) / BOX.w) * 1048575 + .5 | 0, Z = clamp((z - BOX.z) / BOX.w) * 1048575 + .5 | 0, Y = clamp((y - BOX.y) / BOX.h) * 262143 + .5 | 0, b = v => clamp(v) * 255 + .5 | 0, a = buf[k], o = i * 4;
    a[o] = (X | (Z & 4095) << 20) >>> 0; a[o + 1] = (Z >>> 12 | Y << 8 | k << 26) >>> 0; a[o + 2] = (b(((turn / (2 * PI)) % 1 + 1) % 1 * 255 / 256) | b(size / SIZE[k]) << 8 | b(hue) << 16 | b(light) << 24) >>> 0; a[o + 3] = (b(nx * .5 + .5) | b(nz * .5 + .5) << 8 | b(chance) << 16 | b(openness) << 24) >>> 0;
    cel[k][i] = clamp(floor(s / CELL), 0, CELLS - 1);
  }
  /** 1 in the sun, 0 in the shade of the parapet (the sun stands only 13 degrees high) */
  function sunny(s, t, up) { R.at(s, t, P); const r = sun[0] * P.rx + sun[2] * P.rz, d = R.halfWidth(s) - t * Math.sign(r); return ss(.75, 1.25, up + d / max(.02, abs(r)) * sun[1]); }
  const blocked = (p, s, t) => p.kind === 'gap' && s > p.s0 + .8 && s < p.s1 - .8 || p.kind === 'keep' && s > p.s0 + 3;
  const leafHue = (x, z, r) => clamp(patch(x, z, 5, 77) * 1.15 - .1 + (r() - .5) * .55);  // 0 dark red, .5 orange, .75 gold, 1 brown: neighbours come from the same tree
  const drift = (p, s, t, side, x, z) => {             // height of the heap of leaves against the parapet
    if (blocked(p, s, t)) return 0; const w = side * (0.834 * P.rx + 0.552 * P.rz);          // the lee of the wind collects more
    let h = ss(.40, .68, patch(s + side * 300, side * 7, 3.2, 5)) * (.10 + .04 * w); if (open(p)) h = h * 1.25 + .13 * ss(3.6, .8, min(s - p.s0, p.s1 - s)) * ss(.3, .6, patch(s, side * 9, 2, 6));
    if (p.kind === 'tower') { const e = abs(s - (p.s0 + p.s1) / 2) - R.TOWER_BODY / 2; h = e < 0 ? h * ss(-3, 0, e) * .5 : h + .12 * ss(1.2, .2, e); } return h;
  };

  // 1. read the real stones: how high is the floor at each place (4 cm grid), how high the parapet stands
  const GR = .04, maps = [], BIN = .1, BINS = Math.ceil(R.LENGTH / BIN) + 1, top = [new Float32Array(BINS).fill(-1e3), new Float32Array(BINS).fill(-1e3)], cope = [new Uint8Array(BINS), new Uint8Array(BINS)], edges = [];
  for (let c = 0; c < chunks; c++) {
    const { count, data: d, gaps } = layoutChunk(c), e = []; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < count; i++) if (d[i * 16 + 15] & 1) { const o = i * 16; x0 = min(x0, d[o]); x1 = max(x1, d[o]); z0 = min(z0, d[o + 2]); z1 = max(z1, d[o + 2]); }
    x0 -= .8; z0 -= .8; const W = max(1, Math.ceil((x1 + .8 - x0) / GR)), H = max(1, Math.ceil((z1 + .8 - z0) / GR)), m = new Float32Array(count ? W * H : 1).fill(-1e3); maps.push({ x0, z0, W, H, m, any: count > 0 });
    for (let i = 0; i < count; i++) {
      const o = i * 16, x = d[o], y = d[o + 1], z = d[o + 2], qx = d[o + 3], qy = d[o + 4], qz = d[o + 5], qw = d[o + 6], sx = d[o + 7] / 2, sy = d[o + 8] / 2, sz = d[o + 9] / 2, fl = d[o + 15];
      const ux = 1 - 2 * (qy * qy + qz * qz), uy = 2 * (qx * qy + qw * qz), uz = 2 * (qx * qz - qw * qy), wx = 2 * (qx * qz + qw * qy), wy = 2 * (qy * qz - qw * qx), wz = 1 - 2 * (qx * qx + qy * qy), vx = 2 * (qx * qy - qw * qz), vy = 1 - 2 * (qx * qx + qz * qz), vz = 2 * (qy * qz + qw * qx);
      if (fl & 1) {
        const ex = abs(ux) * sx + abs(wx) * sz, ez = abs(uz) * sx + abs(wz) * sz, i0 = max(0, floor((x - ex - x0) / GR)), i1 = min(W - 1, Math.ceil((x + ex - x0) / GR)), j0 = max(0, floor((z - ez - z0) / GR)), j1 = min(H - 1, Math.ceil((z + ez - z0) / GR));
        for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const px = x0 + k * GR - x, pz = z0 + j * GR - z; if (abs(px * ux + pz * uz) <= sx + .012 && abs(px * wx + pz * wz) <= sz + .012) { const Y = y + (vy > .5 ? sy / vy - (px * vx + pz * vz) / vy : sy), a = j * W + k; if (Y > m[a]) m[a] = Y; } }
        const g = .006; e.push(x + ux * (sx + g), y + sy, z + uz * (sx + g), wx, wz, sz * 2, d[o + 12], ux, uz, x + wx * (sz + g), y + sy, z + wz * (sz + g), ux, uz, sx * 2, d[o + 12], wx, wz);   // two joints of each stone: middle, direction, length, age, outwards
      } else if (fl & 2) { if (!R.locate(x, z, 24, G)) continue; const sd = G.t > 0 ? 1 : 0, Y0 = y + max(abs(uy) * sx, abs(vy) * sy, abs(wy) * sz), rise = (R.rampY(G.s + .15) - R.rampY(G.s - .15)) / .3, b0 = max(0, Math.round((G.s - sx) / BIN)), b1 = min(BINS - 1, Math.round((G.s + sx) / BIN)); for (let q = b0; q <= b1; q++) { const Y = Y0 + rise * (q * BIN - G.s); if (Y > top[sd][q]) { top[sd][q] = Y; cope[sd][q] = fl & 16 ? 1 : 0; } } }
    }
    edges.push({ e, gaps }); if (onProgress && c % 6 === 5) onProgress(c / chunks * .5);
  }
  const topAt = (sd, s) => { const q = clamp(s / BIN, 0, BINS - 1.001), i = floor(q), a = top[sd][i], b = top[sd][i + 1]; return abs(a - b) > .06 ? top[sd][Math.round(q)] : a + (b - a) * (q - i); };
  const lean = (sd, s) => { const q = clamp(s / BIN | 0, 1, BINS - 3), d = top[sd][q + 1] - top[sd][q]; return abs(d) > .06 ? 0 : clamp(d / BIN, -.5, .5); };   // slope of the top
  const bin = s => clamp(Math.round(s / BIN), 0, BINS - 1);
  /** top of the stone under a point; `y` is what the route says, a missing stone is a shallow hole */
  function ground(x, z, s, y) { const c = min(chunks - 1, floor(s / chunkLen)); let v = -1e3, any = false; for (let q = max(0, c - 1); q <= min(chunks - 1, c + 1); q++) { const g = maps[q], i = Math.round((x - g.x0) / GR), j = Math.round((z - g.z0) / GR); if (g.any && i >= 0 && j >= 0 && i < g.W && j < g.H) { any = true; const h = g.m[j * g.W + i]; if (h < y + .06 && h > v) v = h; } } return v > y - .045 ? v : any ? y - .024 : y; }

  // 2. what grows in the joints
  for (let c = 0; c < chunks; c++) {
    const r = R.rng(7000 + c), { e: E, gaps: g } = edges[c];
    /** one joint: middle, direction along it, length, width, age; deep = a place the mason marked as dirty */
    const joint = (gx, gy, gz, ax, az, len, w, age, deep) => {
      if (!R.locate(gx, gz, 24, G) || abs(gy - G.y) > .06) return; const p = G.piece, s = G.s, d = G.hw - abs(G.t), t = G.t; if (d < -.03 || blocked(p, s, t)) return;
      const lim = tallLimit(p, G.hw), stand = d < lim, e = clamp(1 - d / lim), lit = sunny(s, t, .05), wet = patch(gx, gz, 2.6, 1), rich = patch(gx + 50, gz, 1.7, 2), along = Math.atan2(-az, ax), inTower = p.kind === 'tower' && abs(s - (p.s0 + p.s1) / 2) < R.TOWER_BODY / 2 - .8, edge = d < .3 ? 1 : 0, stairs = p.kind === 'stairs';
      const spot = (tall, reach) => { const a = (r() - .5) * reach; A.x = gx + ax * a; A.z = gz + az * a; A.s = s; if (stairs || tall) { if (!R.locate(A.x, A.z, 24, L) || abs(L.y - gy) > .03 || tall && L.hw - abs(L.t) > tallLimit(L.piece, L.hw)) return false; } const h = ground(A.x, A.z, s, gy); A.y = min(gy, h > gy - .03 ? h : gy - .024); return true; };
      const pm = (wet * 2.1 - .62) * (.35 + age) * (1.2 - .5 * lit) * (stand ? 1.3 : .62) + (edge ? .22 : 0) + (deep ? .12 : 0);
      for (let q = pm * (len / .11); r() < q; q -= 1) if (spot(0, len)) { const v = (.03 + .06 * r()) * (.75 + .5 * e) + w * .4; put(K.MOSS, A.x, A.y - .001, A.z, s, along + (r() - .5) * .2, v, clamp(.3 + lit * .35 + (r() - .5) * .55), .35 + r() * .5, 0, 0, r(), stand ? .3 + .6 * e * r() : .1); }   // openness = how high the cushion stands
      if (!inTower && stand) {
        const pg = (.16 + 2.3 * e ** 1.5) * ss(.28, .62, rich) * (.6 + .7 * lit) * (.4 + age * .9) + edge * .5 + (deep ? .25 * e : 0);
        for (let q = pg * (len / .13); r() < q; q -= 1) if (spot(1, len)) put(K.GRASS, A.x, A.y - .008, A.z, s, along + (r() - .5) * .3, (.045 + .16 * r() ** 1.6) * (.6 + .8 * e), clamp(.16 + .4 * lit + (r() - .5) * .7), .35 + r() * .45, 0, 0, r(), .6 + .4 * lit);
        const f = deep ? 2.2 : .5;
        if (d < .45 && r() < .06 * f * rich * (.4 + lit) && spot(0, .1)) put(K.FLOWER, A.x, A.y - .008, A.z, s, r() * 7, .17 + .2 * r(), r(), .4 + r() * .4, 0, 0, r(), 1);
        if (d < .3 && r() < .09 * f * ss(.46, .68, wet) * (1.3 - lit) && spot(0, .1)) put(K.FERN, A.x, A.y - .008, A.z, s, r() * 7, .15 + .22 * r(), clamp(r() * .75), .4 + r() * .4, 0, 0, r(), .8);
        if (d < .24 && r() < .07 * f * ss(.42, .66, rich) * (.3 + lit) && spot(0, .1)) put(K.TALL, A.x, A.y - .015, A.z, s, r() * 7, .2 + .3 * r(), clamp(.35 + r() * .65), .4 + r() * .4, 0, 0, r(), .9);
      }
      if (r() < (.03 + .07 * e) * (deep ? 3 : 1) && spot(0, .1)) put(K.LEAF, A.x, A.y + .008, A.z, s, r() * 7, .055 + r() * .035, leafHue(gx, gz, r), .4 + r() * .4, (r() - .5) * .7, (r() - .5) * .7, r(), .75);
    };
    for (let i = 0; i < E.length; i += 9) joint(E[i], E[i + 1], E[i + 2], E[i + 3], E[i + 4], E[i + 5], .011, E[i + 6], false);
    for (let i = 0; i < g.length; i += 8) joint(g[i], g[i + 1], g[i + 2], g[i + 4], -g[i + 3], .22, g[i + 5], g[i + 6], true);
    if (onProgress && c % 8 === 7) onProgress(.5 + c / chunks * .2);
  }

  // 3. leaves: scattered, in drifts along the parapets, in the inner corner of every stair
  for (let c = 0; c < CELLS; c++) {
    const r = R.rng(21000 + c), s0 = c * CELL, p = R.pieceAt(s0 + 1), hw = R.halfWidth(s0 + 1), tower = p.kind === 'tower', loose = floor((p.kind === 'arena' ? 300 : 16 * 2 * hw * CELL * .72) * (.5 + patch(s0, 3, 9, 3)));
    for (let i = 0; i < loose; i++) {
      const s = s0 + r() * CELL, q = R.pieceAt(s), h = R.halfWidth(s); let t = (r() * 2 - 1); t = (r() < .35 ? Math.sign(t) * abs(t) ** .3 : t) * (h - .04); if (blocked(q, s, t)) continue; if (tower && abs(s - (q.s0 + q.s1) / 2) < R.TOWER_BODY / 2 - 1.5 && r() < .8) continue;
      R.at(s, t, P); if (r() > ss(.25, .62, patch(P.x, P.z, 1.5, 8)) + .12) continue;
      if (q.kind === 'stairs' && (R.height(s - .045, t) !== P.y || R.height(s + .03, t) !== P.y)) continue;        // no leaf hangs over the edge of a step
      put(K.LEAF, P.x, ground(P.x, P.z, s, P.y) + .003, P.z, s, r() * 7, .05 + r() * .045, leafHue(P.x, P.z, r), .35 + r() * .5, (r() - .5) * .45, (r() - .5) * .45, r(), 1);
    }
    for (const side of [-1, 1]) for (let i = 0; i < 230; i++) {
      const s = s0 + r() * CELL, q = R.pieceAt(s), h = R.halfWidth(s), w = open(q) ? .75 : .5, d = r() ** 1.35 * w, t = side * (h - d); R.at(s, t, P);
      let H = drift(q, s, t, side, P.x, P.z), k = K.LITTER, room = 1; if (H < .006) continue;
      if (q.kind === 'stairs') { const st = q.steps.find(v => s < v.s1) || q.steps.at(-1); if (s < st.s0) continue; const f = st.s1 - s, b = s - st.s0; H *= .55 + .9 * ss(.4, .05, f); room = ss(.08, .36, b); if (b < .13) continue; }
      const u = d / w, y = H * (1 - u) ** 1.25 * room; if (r() > ss(.0, .035, H * (1 - u * .85))) continue;
      const lay = 1 - r() ** 2 * (y > .03 ? 1 : .3), tilt = clamp(H / w * 1.6, 0, .5) * -side, size = min(.34, .17 + r() * .12 + y * .5) * (q.kind === 'stairs' ? .75 : 1);
      put(k, P.x, ground(P.x, P.z, s, P.y) + y * lay + .003, P.z, s, r() * 7, size, leafHue(P.x, P.z, r), .35 + r() * .45, P.rx * tilt + (r() - .5) * .22, P.rz * tilt + (r() - .5) * .22, r(), clamp(.25 + .75 * lay ** 1.5));
    }
  }
  if (onProgress) onProgress(.8);

  // 4. creepers over the coping and down the inner face of the parapet
  for (let c = 0; c < CELLS * 2; c++) for (const side of [-1, 1]) {
    const r = R.rng(52000 + c * 2 + (side > 0)), sc = c * CELL / 2, q = R.pieceAt(sc), sd = side > 0 ? 1 : 0, m = ss(.54, .74, patch(sc + side * 500, 1, 7, 12)); if (tower(q, sc) || blocked(q, sc, 9)) continue;
    // on top of the wall: a few leaves, and tufts where the coping is gone
    for (let i = 0; i < 5; i++) { const s = min(R.LENGTH - .1, sc + r() * CELL / 2), b = bin(s), y = topAt(sd, s), bare = !cope[sd][b]; if (y < -900 || abs(top[sd][max(0, b - 1)] - y) > .045 || abs(top[sd][min(BINS - 1, b + 1)] - y) > .045) continue; const h = R.halfWidth(s), tl = lean(sd, s), flat = abs(tl) < .1; R.at(s, side * (h + .06 + r() * .3), P);
      if (r() < .28) put(K.LEAF, P.x, y + .004, P.z, s, r() * 7, .05 + r() * .04, leafHue(P.x, P.z, r), .4 + r() * .4, -P.fx * tl + (r() - .5) * .3, -P.fz * tl + (r() - .5) * .3, r(), 1);
      if (!flat) continue; if (r() < (bare ? .55 : .10)) put(bare && r() < .3 ? K.TALL : K.GRASS, P.x, y - .012, P.z, s, r() * 7, .06 + r() * .16, clamp(.4 + r() * .6), .4 + r() * .4, 0, 0, r(), 1); else if (r() < (bare ? .6 : .25)) put(K.MOSS, P.x, y - .002, P.z, s, r() * 7, .04 + r() * .07, clamp(.4 + r() * .4), .4 + r() * .4, 0, 0, r(), .5 + r() * .4); }
    const strands = floor(m * 9 + r() * .8); let hueS = patch(sc, side, 6, 13);
    for (let k = 0; k < strands; k++) {
      let s = sc + r() * CELL / 2, up = r() < .3, v = -.42 + r() * .2, dir = (up ? -PI / 2 : PI / 2) + (r() - .5) * 1.1, len = 12 + r() * 24 | 0, hue = clamp(hueS + (r() - .5) * .4), T0 = -1e3;   // v: metres from the top edge down the face; below 0 = on the coping
      for (let i = 0; i < len; i++) {
        const st = .042 + r() * .012; dir += (r() - .5) * .95; dir += ((up ? -PI / 2 : PI / 2) - dir) * .07; let ds = Math.cos(dir) * st, dv = Math.sin(dir) * st; s += ds; v += dv; if (s < .2 || s > R.LENGTH - .2) break;
        const pc = R.pieceAt(s); if (tower(pc, s) || blocked(pc, s, 9)) break; const b = bin(s), T = topAt(sd, s), h = R.halfWidth(s), fl = R.height(s, side * (h - .05)); if (T < fl + .2) break;
        if (i === 0 && up) v = T - fl - .02; else if (T0 > -900 && abs(T - T0) > .06) { v = max(v, v + T - T0); if (v < -.01) v = -.01; } T0 = T; const y = T - v; if (y < fl + .015 && !up) break; if (v < -.44) break;   // crossing an opening: slide with the edge
        const size = (.055 + .04 * r()) * (1 - .45 * i / len), li = .4 + r() * .45, lip = cope[sd][b] ? .03 : 0;
        if (v < 0) { R.at(s, side * (h - lip - v), P); const a = Math.atan2(P.rz * side * -dv + P.fz * ds, P.rx * side * -dv + P.fx * ds); const tl = lean(sd, s); put(K.CREEPER, P.x, T + .002, P.z, s, -a, size, hue, li, -P.fx * tl, -P.fz * tl, r(), 1); }
        else { R.at(s, side * (h - (v < .115 ? lip : 0) - .002), P); const nx = -side * P.rx, nz = -side * P.rz, f = P.fx * nz - P.fz * nx; put(K.CREEPER, P.x, y, P.z, s, Math.atan2(-dv, ds * f), size, hue, li, nx, nz, r(), 1); }
      }
    }
  }
  function tower(p, s) { return p.kind === 'tower' && abs(s - (p.s0 + p.s1) / 2) < R.TOWER_BODY / 2 + .8; }
  if (onProgress) onProgress(.9);

  // 5. the ground beside the wall: dense at its foot, thinner outwards
  for (let c = 0; c < CELLS; c++) for (const side of [-1, 1]) {
    const r = R.rng(83000 + c * 2 + (side > 0)), sc = (c + .5) * CELL, q = R.pieceAt(sc); if (q.kind === 'keep' && sc > q.s0 + 6) continue;
    const from = (q.kind === 'tower' ? 5.5 : R.halfWidth(sc)) + R.PARAPET_W + .15;
    for (let i = 0; i < 400; i++) {
      const s = (c + r()) * CELL, o = r() ** 1.7 * 11, t = side * (from + o); if (s >= R.LENGTH) continue; R.at(s, t, P); if (R.locate(P.x, P.z, 24, G) && abs(G.t) < G.hw + R.PARAPET_W + .05 && !(G.s < .01)) continue;
      const y = land.height(P.x, P.z); if (y > P.y + .3 || y < P.y - 14) continue; const sl = land.slope(P.x, P.z); if (sl > 1.15) continue;
      const rich = patch(P.x, P.z, 3.4, 20), wet = patch(P.x, P.z, 5, 21), near = ss(4, 0, o), a = r(), pt = ss(.3, .62, rich), li = .35 + r() * .45, by = q.kind === 'stairs' ? P.y - y : 9;
      if (a < .40) { if (r() < .35 + pt) put(K.TALL, P.x, y - .03, P.z, s, r() * 7, (.22 + .45 * r() ** 1.5) * (.7 + .5 * near), clamp(.25 + r() * .5 + (rich - .5) * .8), li, 0, 0, r(), .8); }
      else if (a < .72) { if (r() < .1 + pt * .75) put(K.GRASS, P.x, y - .02, P.z, s, r() * 7, .12 + .16 * r(), clamp(.3 + r() * .6), li, 0, 0, r(), .8); }
      else if (a < .78) { if (r() < ss(.42, .66, wet)) put(K.FERN, P.x, y - .02, P.z, s, r() * 7, .25 + .42 * r(), r(), li, 0, 0, r(), .9); }
      else if (a < .80) { if (rich > .5) put(K.FLOWER, P.x, y - .02, P.z, s, r() * 7, .28 + .3 * r(), r(), li, 0, 0, r(), 1); }
      else if (r() < .06 + .5 * ss(.35, .6, patch(P.x, P.z, 2.2, 22))) put(K.LITTER, P.x, y + .012, P.z, s, r() * 7, .3 + .2 * r(), leafHue(P.x, P.z, r), li, 0, 0, r(), .9);
    }
  }

  // sort by kind, then by metre of the path: whatever is seen of a kind is one unbroken run in the texture
  const total = n.reduce((a, b) => a + b), rows = Math.ceil(total / TEX_W), data = new Uint32Array(rows * TEX_W * 4), start = new Uint32Array(KINDS * (CELLS + 1)); let base = 0;
  for (let k = 0; k < KINDS; k++) {
    const cnt = new Uint32Array(CELLS + 1); for (let i = 0; i < n[k]; i++) cnt[cel[k][i] + 1]++; for (let c = 0; c < CELLS; c++) cnt[c + 1] += cnt[c];
    for (let c = 0; c <= CELLS; c++) start[k * (CELLS + 1) + c] = base + cnt[c];
    for (let i = 0; i < n[k]; i++) { const o = (base + cnt[cel[k][i]]++) * 4, a = buf[k]; data[o] = a[i * 4]; data[o + 1] = a[i * 4 + 1]; data[o + 2] = a[i * 4 + 2]; data[o + 3] = a[i * 4 + 3]; }
    base += n[k];
  }
  return { data, rows, start, count: Array.from(n), lost: Array.from(lost), total };
}
/** Stands in for the real stones when masonry-layout.js cannot be loaded: a running bond of 45 x 30 cm. */
export function standInChunk(i) {
  const g = [], r = R.rng(i + 1), P = {};
  for (let s = i * 12; s < min(R.LENGTH, i * 12 + 12); s += .3) { const hw = R.halfWidth(s), o = (Math.round(s / .3) % 2) * .22; for (let t = -hw; t < hw; t += .45) { R.at(s, t, P); const age = r(); g.push(P.x, P.y, P.z, P.fx, P.fz, .01 + r() * .015, age, hw - abs(t)); R.at(s + .15, t + o, P); g.push(P.x, P.y, P.z, P.rx, P.rz, .01 + r() * .012, age, hw - abs(t + o)); } }
  return { count: 0, data: new Float32Array(0), gaps: new Float32Array(g) };
}
export async function build(sun, onProgress) {
  const t0 = performance.now(); let layoutChunk = standInChunk, chunks = Math.ceil(R.LENGTH / 12), real = false, land = { height: (x, z) => -99, slope: () => 0 };
  try { const m = await import('./masonry-layout.js'); if (m.ready) await m.ready; layoutChunk = m.layoutChunk; chunks = m.CHUNKS; real = true; } catch (e) { console.warn('plants: stand-in stones,', e.message); }
  try { const m = await import('./land-height.js'); await m.loadLand(); land = { height: m.landHeight, slope: m.landSlope }; } catch (e) { console.warn('plants: no ground,', e.message); }
  const t1 = performance.now(), out = layPlants({ sun, layoutChunk, chunks, land, onProgress }); return { ...out, real, ms: performance.now() - t1, loadMs: t1 - t0 };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) onmessage = async e => { try { const o = await build(e.data.sun, f => postMessage({ progress: f })); postMessage(o, [o.data.buffer, o.start.buffer]); } catch (x) { postMessage({ error: String(x.stack || x) }); } };
