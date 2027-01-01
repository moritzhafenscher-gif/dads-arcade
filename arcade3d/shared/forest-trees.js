// Grows the 18 tree models (6 kinds, 3 shapes each) with a script. Pure code, no three.js: runs in the forest worker and in node.
// Method: a crown is a cloud of points that pull on the nearest branch until a branch reaches them (space colonisation),
// which gives forks and bends like real wood. Radii follow the pipe rule. Twig cards hang on the thin ends.
import { rng } from './route.js';
export const KINDS = ['maple', 'birch', 'ginkgo', 'pine', 'cedar', 'oak'], SHAPES = 3, MODELS = 18;
// atlas tiles, card size m, cards near / mid, thinnest branch drawn, trunk radius
const K = {
  maple:  { tiles: [0, 1, 2, 14], size: .92, cards: 900, r0: .17, lie: .62, droop: .10 },
  birch:  { tiles: [3, 4],        size: .92, cards: 1000, r0: .14, lie: .15, droop: .55 },
  ginkgo: { tiles: [5, 6],        size: .95, cards: 980, r0: .24, lie: .25, droop: .05 },
  pine:   { tiles: [7, 8, 9],     size: .92, cards: 900, r0: .24, lie: .45, droop: -.55 },
  cedar:  { tiles: [10, 11],      size: 1.45, cards: 960, r0: .34, lie: .35, droop: .45 },
  oak:    { tiles: [12, 13],      size: 1.10, cards: 1080, r0: .25, lie: .40, droop: .15 },
};
const len = Math.hypot, TAU = Math.PI * 2;
const ball = (r, o) => { let x, y, z; do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; } while (x * x + y * y + z * z > 1); o[0] = x; o[1] = y; o[2] = z; return o; };

function skeleton(kind, shape, r) {
  const nx = [], ny = [], nz = [], par = [], P = [], v = [0, 0, 0]; let step = .32, kill = .55, lift = 0;
  const node = (x, y, z, p) => { nx.push(x); ny.push(y); nz.push(z); par.push(p); return nx.length - 1; };
  const line = (from, x, y, z, bend) => { // a crooked limb from a node to a place
    const x0 = nx[from], y0 = ny[from], z0 = nz[from], L = len(x - x0, y - y0, z - z0), n = Math.max(2, Math.round(L / step)), a = r() * TAU, b = r() * TAU, c = r() * TAU, d = r() * TAU; let k = from;
    for (let i = 1; i <= n; i++) { const u = i / n, w = Math.sin(u * Math.PI) * bend; k = node(x0 + (x - x0) * u + w * (Math.sin(u * 5 + a) + .5 * Math.sin(u * 11 + b)), y0 + (y - y0) * u + w * .3 * Math.sin(u * 6 + c), z0 + (z - z0) * u + w * (Math.sin(u * 5.5 + c) + .5 * Math.sin(u * 10 + d)), k); }
    return k;
  };
  const pad = (x, y, z, R, h, n) => { for (let i = 0; i < n; i++) { ball(r, v); P.push(x + v[0] * R, y + v[1] * h, z + v[2] * R); } };
  const root = node(0, 0, 0, -1);
  if (kind === 'maple') { // short trunk, three or four leaning limbs, flat layers one over the other
    const f = line(root, (r() - .5) * .5, 1.0 + shape * .25, (r() - .5) * .5, .10), n = 3 + (shape & 1), a0 = r() * TAU;
    for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n + (r() - .5) * .5, R = 1.0 + r() * .7; line(f, Math.cos(a) * R, 3.4 + r() * 1.3, Math.sin(a) * R, .16); }
    for (let i = 0; i < 17; i++) { const u = (i + .5) / 17, a = i * 2.4 + r() * .5, R = 3.35 * Math.sqrt(1 - u * .93) * (.5 + .5 * r()); pad(Math.cos(a) * R, 2.7 + u * 5.2 + (r() - .5) * .5, Math.sin(a) * R, 1.2, .28, 58); }
    kill = .42; step = .26;
  } else if (kind === 'birch') { // one to three white slender stems, branches rise and tips hang
    const n = [1, 2, 3][shape], H = 12.6;
    for (let i = 0; i < n; i++) { const a = i * TAU / n + r(), R = n > 1 ? 1.0 + r() * .5 : .25, h = H * (1 - i * .10); line(root, Math.cos(a) * R, h, Math.sin(a) * R, .22);
      for (let k = 0; k < 760 / n; k++) { ball(r, v); const y = v[1] * .5 + .5, w = 2.1 * (n > 1 ? .82 : 1) * Math.sin(Math.PI * Math.min(1, .12 + y * .84)) ** .7; P.push(Math.cos(a) * R * y + v[0] * w * 1.2, h * (.26 + .78 * y), Math.sin(a) * R * y + v[2] * w * 1.2); } }
    kill = .5; lift = .35;
  } else if (kind === 'ginkgo') { // straight, limbs go up steeply, narrow to egg shaped
    const H = 14.2, w = [2.6, 3.3, 2.9][shape]; line(root, .3, H, .2, .14);
    for (let k = 0; k < 1000; k++) { ball(r, v); const y = v[1] * .5 + .5, R = w * Math.sin(Math.PI * Math.min(1, .2 + y * .77)) ** .8 * (.82 + .3 * Math.sin(Math.atan2(v[2], v[0]) * 3 + y * 9)); P.push(v[0] * R * 1.25, H * (.19 + .84 * y), v[2] * R * 1.25); }
    kill = .55; lift = .5;
  } else if (kind === 'pine') { // crooked trunk, needle clouds with air between them
    const H = [8.6, 9.8, 7.8][shape], lean = [1.1, -.5, 1.9][shape], a = r() * TAU, top = line(root, Math.cos(a) * lean, H * .93, Math.sin(a) * lean, .55), T = [...Array(top + 1).keys()];
    pad(nx[top], H * .97, nz[top], 1.25, .34, 110);
    for (let i = 0; i < 9; i++) { const u = .40 + .50 * i / 8, n = T[Math.floor(u * top)], b = i * 2.4 + r() * .7, R = (2.9 - 2.1 * (u - .4) / .5) * (.75 + .4 * r()), y = ny[n] + .25 + r() * .5; line(n, nx[n] + Math.cos(b) * R * .8, y - .25, nz[n] + Math.sin(b) * R * .8, .22); pad(nx[n] + Math.cos(b) * R, y, nz[n] + Math.sin(b) * R, 1.15 + r() * .45, .27, 88); }
    kill = .34; step = .24; lift = .2;
  } else if (kind === 'cedar') { // a spire: whorls of limbs that sag and turn up again
    const H = [19, 21.5, 17][shape], top = line(root, .15, H, .1, .06); let a = r() * TAU;
    for (let i = Math.round(top * .13); i < top; i++) { const u = i / top, n = u < .85 ? 2 : 3; for (let k = 0; k < n; k++) { a += 2.4 + (r() - .5) * .5; const L = (2.75 * (1 - u) ** .72 * (.7 + .5 * r()) + .25) * (u < .24 ? .55 + r() * .5 : 1), m = Math.max(1, Math.round(L / .5)); let q = i;
      for (let j = 1; j <= m; j++) { const w = j / m; q = node(nx[i] + Math.cos(a) * L * w, ny[i] + L * (-.42 * Math.sin(w * 2.2) + .22 * w * w), nz[i] + Math.sin(a) * L * w, q); } } }
  } else { // oak: strong forked trunk, wide lumpy dome
    const f = line(root, .2, 2.5, .1, .14), n = 4, a0 = r() * TAU; for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n + (r() - .5) * .6, R = 1.4 + r(); line(f, Math.cos(a) * R, 5 + r() * 2, Math.sin(a) * R, .3); }
    for (let i = 0; i < 20; i++) { const a = i * 2.4, u = (i + .5) / 20, R = 3.5 * Math.sqrt(1 - u * .94); pad(Math.cos(a) * R, 3.6 + u * 6.6, Math.sin(a) * R, 1.55, 1.15, 56); }
    kill = .55; step = .34; lift = .1;
  }
  // colonise
  const M = P.length / 3, near = new Int32Array(M), nd = new Float32Array(M).fill(1e9), alive = new Uint8Array(M).fill(1);
  const see = a => { for (let i = a; i < nx.length; i++) for (let k = 0; k < M; k++) if (alive[k]) { const d = (P[k * 3] - nx[i]) ** 2 + (P[k * 3 + 1] - ny[i]) ** 2 + (P[k * 3 + 2] - nz[i]) ** 2; if (d < nd[k]) { nd[k] = d; near[k] = i; if (d < kill * kill) alive[k] = 0; } } };
  see(0);
  for (let it = 0; it < 60 && M; it++) {
    const g = new Map(); for (let k = 0; k < M; k++) if (alive[k]) { const n = near[k], d = Math.sqrt(nd[k]); let q = g.get(n); if (!q) g.set(n, q = [0, 0, 0]); q[0] += (P[k * 3] - nx[n]) / d; q[1] += (P[k * 3 + 1] - ny[n]) / d; q[2] += (P[k * 3 + 2] - nz[n]) / d; }
    if (!g.size) break; const a = nx.length;
    for (const [n, q] of g) { const l = len(q[0], q[1], q[2]) || 1, j = .28; let x = q[0] / l + (r() - .5) * j, y = q[1] / l + (r() - .5) * j + lift * .4, z = q[2] / l + (r() - .5) * j; const p = par[n]; if (p >= 0) { x += (nx[n] - nx[p]) / step * .45; y += (ny[n] - ny[p]) / step * .45; z += (nz[n] - nz[p]) / step * .45; } const m = len(x, y, z); node(nx[n] + x / m * step, ny[n] + y / m * step, nz[n] + z / m * step, n); }
    see(a); if (nx.length > 5200) break;
  }
  return { nx, ny, nz, par };
}

export function growTree(model) {
  const kind = KINDS[Math.floor(model / SHAPES)], shape = model % SHAPES, c = K[kind], r = rng(4100 + model * 77), { nx, ny, nz, par } = skeleton(kind, shape, r), n = nx.length;
  // radii: r^2.25 of the children add up; distance to the tip tells where twigs hang
  const rad = new Float32Array(n), tip = new Float32Array(n), big = new Int32Array(n).fill(-1), kids = new Uint8Array(n), flex = new Float32Array(n), E = 2.25, L = i => len(nx[i] - nx[par[i]], ny[i] - ny[par[i]], nz[i] - nz[par[i]]);
  for (let i = n - 1; i >= 0; i--) { rad[i] = kids[i] ? rad[i] : 1; const p = par[i]; if (p >= 0) { if (!kids[p]) rad[p] = 0; kids[p]++; if (big[p] < 0 || rad[i] > rad[big[p]]) big[p] = i; rad[p] += rad[i]; tip[p] = Math.max(tip[p], tip[i] + L(i)); } }
  { const R = rad[0], tr = c.r0; for (let i = 0; i < n; i++) rad[i] = Math.max(.0065, tr * (rad[i] / R) ** (1 / E)); }
  for (let i = 1; i < n; i++) { const p = par[i]; flex[i] = big[p] === i && rad[i] > c.r0 * .5 ? flex[p] : flex[p] + L(i) / (1 + rad[i] * 22); }
  // ---- twig cards on the thin ends, evenly over all of them
  const ends = []; for (let i = 1; i < n; i++) if (tip[i] < (kind === 'cedar' ? 2.6 : kind === 'ginkgo' ? 1.5 : .8) && rad[i] < c.r0 * .32 && ny[i] > .9) ends.push(i);
  let cx = 0, cy = 0, cz = 0, y0 = 1e9, y1 = 0; for (const i of ends) { cx += nx[i]; cy += ny[i]; cz += nz[i]; y0 = Math.min(y0, ny[i]); y1 = Math.max(y1, ny[i]); } cx /= ends.length; cy /= ends.length; cz /= ends.length;
  const cards = [], tall = kind === 'cedar' || kind === 'ginkgo' || kind === 'birch';
  for (let k = 0; k < c.cards; k++) {
    const i = ends[Math.floor((k + r()) / c.cards * ends.length)], p = par[i], u = r(), x = nx[p] + (nx[i] - nx[p]) * u, y = ny[p] + (ny[i] - ny[p]) * u, z = nz[p] + (nz[i] - nz[p]) * u;
    let dx = nx[i] - nx[p], dy = ny[i] - ny[p], dz = nz[i] - nz[p], l = len(dx, dy, dz) || 1; const ox = x - cx, oz = z - cz, ol = len(ox, oz) || 1;
    dx = dx / l * .7 + ox / ol * .5 + (r() - .5) * 1.5; dy = dy / l * .7 + (r() - .5) * (kind === 'maple' ? .5 : 1.0) - c.droop * .9; dz = dz / l * .7 + oz / ol * .5 + (r() - .5) * 1.5; l = len(dx, dy, dz); dx /= l; dy /= l; dz /= l;
    // face of the card: mostly up for layered crowns, any way round for the others
    const a = r() * TAU, lie = r() < c.lie; let ux = lie ? (r() - .5) * 1.0 : Math.cos(a), uy = lie ? 1 : (r() - .3) * .9, uz = lie ? (r() - .5) * 1.0 : Math.sin(a); const dt = ux * dx + uy * dy + uz * dz; ux -= dt * dx; uy -= dt * dy; uz -= dt * dz; l = len(ux, uy, uz) || 1;
    cards.push({ x, y, z, d: [dx, dy, dz], n: [ux / l, uy / l, uz / l], s: c.size * (.78 + r() * .42), tile: c.tiles[Math.floor(r() * c.tiles.length)], flip: r() < .5, ph: r(), flex: Math.min(1, (flex[i] + .3) / 4), ao: 1 });
  }
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; } // shuffled: any first part of the list is an even thinning
  // ---- how much sky reaches a leaf: march through a grid of leaf mass
  const G = .5, W = 30, Hh = 50, vox = new Float32Array(W * W * Hh), at = (x, y, z) => { const a = Math.floor(x / G) + 15, b = Math.floor(y / G), e = Math.floor(z / G) + 15; return a < 0 || b < 0 || e < 0 || a >= W || e >= W || b >= Hh ? -1 : (b * W + e) * W + a; };
  for (const q of cards) { const v = at(q.x + q.d[0] * q.s * .5, q.y + q.d[1] * q.s * .5, q.z + q.d[2] * q.s * .5); if (v >= 0) vox[v] += q.s * q.s * .40; }
  const D = []; for (let i = 0; i < 12; i++) { const y = -.35 + 1.3 * (i + .5) / 12, q = Math.sqrt(1 - Math.min(1, y * y)), a = i * 2.4; D.push([Math.cos(a) * q, y, Math.sin(a) * q]); }
  const sky = (x, y, z) => { let s = 0, w = 0; for (const d of D) { let m = 0; for (let t = .5; t < 5; t += .5) { const v = at(x + d[0] * t, y + d[1] * t, z + d[2] * t); if (v < 0) break; m += vox[v]; } const e = .6 + d[1]; s += Math.exp(-m * .62) * e; w += e; } return s / w; };
  for (const q of cards) q.ao = sky(q.x + q.d[0] * q.s * .5, q.y + q.d[1] * q.s * .5, q.z + q.d[2] * q.s * .5);
  { const s = cards.map(q => q.ao).sort((a, b) => a - b), hi = s[Math.floor(s.length * .93)]; for (const q of cards) q.ao = Math.min(1, .10 + .9 * (q.ao / hi)); }

  const height = y1 + c.size * .5, hy = y1 - y0;
  function mesh(lod) {
    const pos = [], nor = [], uv = [], wind = [], idx = [], minR = [.011, .035][lod], byt = v => Math.max(0, Math.min(255, Math.round(v * 255)));
    const vert = (x, y, z, a, b, e, u, v, fl, ph, flut, ao) => { pos.push(x, y, z); nor.push(a * 127, b * 127, e * 127, 0); uv.push(u, v); wind.push(byt(fl), byt(ph), byt(flut), byt(ao)); return pos.length / 3 - 1; };
    // wood: follow the thickest child from every fork
    const strip = Math.floor(model / SHAPES);
    for (let i = 0; i < n; i++) {
      const p = par[i]; if (p >= 0 && big[p] === i || rad[i] < minR && p >= 0) continue;
      let ch = p >= 0 ? [p] : []; for (let k = i; k >= 0 && (rad[k] >= minR || ch.length < 2); k = big[k]) ch.push(k);
      if (lod) ch = ch.filter((k, j) => j === 0 || j === ch.length - 1 || j % 3 === 1);
      if (ch.length < 2) continue;
      const R0 = p >= 0 ? rad[i] : c.r0, seg = lod ? (R0 > .09 ? 6 : 4) : R0 > .13 ? 12 : R0 > .05 ? 6 : 4, half = seg === 12 ? 3 : seg / 2; let ax = 1, ay = 0, az = 0, vv = r(), prev = -1; const ph = r(), skySum = sky(nx[ch[ch.length >> 1]], ny[ch[ch.length >> 1]], nz[ch[ch.length >> 1]]);
      const ring = (x, y, z, tx, ty, tz, R, fl) => { // the ring's own axes are carried along so that it does not twist
        let d = ax * tx + ay * ty + az * tz; ax -= d * tx; ay -= d * ty; az -= d * tz; let l = len(ax, ay, az); if (l < .05) { ax = ty; ay = -tx; az = .1; l = len(ax, ay, az); } ax /= l; ay /= l; az /= l; const bx = ty * az - tz * ay, by = tz * ax - tx * az, bz = tx * ay - ty * ax, f = pos.length / 3;
        for (let s = 0; s <= seg; s++) { const a = s / seg * TAU, co = Math.cos(a), si = Math.sin(a), X = ax * co + bx * si, Y = ay * co + by * si, Z = az * co + bz * si, base = p < 0 ? 1 + .95 * Math.exp(-Math.max(0, y) / .30) * (.62 + .38 * Math.sin(a * 4 + ph * 9) + .2 * Math.sin(a * 7)) : 1, m = Math.abs(((s / half) % 2) - 1); vert(x + X * R * base, y + Y * R, z + Z * R * base, X, Y, Z, 4 + (strip + .05 + .9 * m) / 8, vv, fl, ph, 0, Math.min(1, .25 + .75 * skySum)); }
        if (prev >= 0) for (let s = 0; s < seg; s++) idx.push(prev + s, prev + s + 1, f + s, f + s, prev + s + 1, f + s + 1); prev = f; };
      if (p < 0) ring(0, -1.6, 0, 0, 1, 0, c.r0 * 1.1, 0);
      for (let j = 0; j < ch.length; j++) {
        const k = ch[j], a = ch[Math.max(0, j - 1)], b = ch[Math.min(ch.length - 1, j + 1)]; let tx = nx[b] - nx[a], ty = ny[b] - ny[a], tz = nz[b] - nz[a]; const l = len(tx, ty, tz) || 1; if (p < 0 && j === 0) { tx = 0; ty = 1; tz = 0; } else { tx /= l; ty /= l; tz /= l; }
        if (j) vv += len(nx[k] - nx[a], ny[k] - ny[a], nz[k] - nz[a]) / 1.4;
        ring(nx[k], ny[k], nz[k], tx, ty, tz, j === 0 && p >= 0 ? Math.min(rad[p] * .8, rad[i] * 1.25) : j === ch.length - 1 ? rad[k] * .5 : rad[k], Math.min(1, flex[k] / 4));
      }
    }
    // leaves
    const N = lod ? Math.round(cards.length * .36) : cards.length, grow = lod ? 1.52 : 1;
    for (let q = 0; q < N; q++) {
      const k = cards[q], s = k.s * grow, [dx, dy, dz] = k.d, [ux, uy, uz] = k.n, sx = (dy * uz - dz * uy) * (k.flip ? -1 : 1), sy = (dz * ux - dx * uz) * (k.flip ? -1 : 1), sz = (dx * uy - dy * ux) * (k.flip ? -1 : 1), tu = k.tile % 4, tv = k.tile >> 2, cols = lod ? 2 : 3, f = pos.length / 3, back = lod ? .2 : .06;
      for (let b = 0; b < 2; b++) for (let a = 0; a < cols; a++) {
        const w = a / (cols - 1) - .5, fold = (lod ? 0 : a === 1 ? .10 : -.05) - b * .10, h = b - back, x = k.x + (sx * w + dx * h + ux * fold) * s, y = k.y + (sy * w + dy * h + uy * fold) * s - b * .06 * s, z = k.z + (sz * w + dz * h + uz * fold) * s;
        // normal: out of the crown, bent a little towards the card's own face
        const yy = tall ? Math.max(-.9, Math.min(1.3, (y - (y0 + hy * .30)) / (hy * .7) * 1.1 - .1)) * 2.2 : (y - (y0 + hy * .15)) * (kind === 'maple' || kind === 'pine' ? 1.5 : 1.1); let X = x - cx, Y = yy, Z = z - cz, l = len(X, Y, Z) || 1; X /= l; Y /= l; Z /= l; const g = Math.sign(X * ux + Y * uy + Z * uz) * .55; X += ux * g; Y += uy * g + .12; Z += uz * g; l = len(X, Y, Z) || 1;
        vert(x, y, z, X / l, Y / l, Z / l, (tu + .004 + .992 * (w + .5)) / 4, (tv + .996 - .992 * b) / 4, k.flex, k.ph, .25 + .75 * b, k.ao);
      }
      for (let a = 0; a < cols - 1; a++) idx.push(f + a, f + a + 1, f + cols + a, f + cols + a, f + a + 1, f + cols + a + 1);
    }
    const V = pos.length / 3; return { pos: new Float32Array(pos), nor: new Int8Array(nor), uv: new Float32Array(uv), wind: new Uint8Array(wind), idx: V > 65535 ? new Uint32Array(idx) : new Uint16Array(idx) };
  }
  const lods = [mesh(0), mesh(1)]; let R = 0, top = 0; { const p = lods[0].pos; for (let i = 0; i < p.length; i += 3) { if (p[i + 1] < 0) continue; R = Math.max(R, len(p[i], p[i + 2])); top = Math.max(top, p[i + 1]); } }
  return { kind, lods, radius: R, top, bottom: y0, height };
}
