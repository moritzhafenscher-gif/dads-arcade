// The solid ground under falling bodies, built in small slices ahead of time. Everything here is a thick convex
// block with the exact top of route.height (one per stair tread), so nothing can slip through a thin surface.
import * as R from './route.js';
import { landHeight } from './land-height.js';
export const CHUNK = 20, TILE = 12;                 // metres of path / metres of land in one piece
const E = 1e-4, WALL = R.PARAPET_W, SOLID = 1.5;    // floor blocks go down this far
const DEEP = R.PARAPET_H + 14;                    // the wall itself goes on far below the land, nobody can crawl under it
const _a = {}, _l = {};

/** Top of whatever is solid at a place: walkway, parapet or land. y (optional) tells above or below the planks of a gap. */
export function groundAt(x, z, y = 1e9) {
  const l = R.locate(x, z, 24, _l), land = landHeight(x, z);
  if (!l) return land;
  const a = Math.abs(l.t);
  if (l.dist > a + 0.5) return land;                // before the start or behind the end
  if (a <= l.hw + 1.4 && inHole(l.s, l.piece)) return a <= R.PLANK_HW && y > l.piece.y0 - 0.06 ? l.piece.y0 : l.piece.y0 - R.GAP_DEPTH;
  if (a <= l.hw) return l.y;
  if (a <= l.hw + WALL && l.piece.kind !== 'tower' && !inHole(l.s, l.piece)) return R.rampY(l.s) + R.PARAPET_H;
  return a <= l.hw + WALL ? l.y : land;
}
export const inHole = (s, p) => p.kind === 'gap' && s > p.s0 + 1 && s < p.s1 - 1;

/** Cuts of the path between two places: every tread, every edge, at most 2 m long, 0.5 m where the width changes. */
function cuts(sa, sb) {
  const c = new Set([sa, sb]), add = s => { if (s > sa + 1e-3 && s < sb - 1e-3) c.add(s); };
  for (const p of R.PIECES) {
    if (p.s1 <= sa || p.s0 >= sb) continue; add(p.s0); add(p.s1);
    if (p.kind === 'stairs') for (const q of p.steps) add(q.s0);
    else if (p.kind === 'gap') { add(p.s0 + 1); add(p.s1 - 1); }
    else if (p.kind === 'tower') { const m = (p.s0 + p.s1) / 2; add(m - R.TOWER_BODY / 2); add(m + R.TOWER_BODY / 2); }
    else if (p.kind === 'court' || p.kind === 'arena') for (let i = 1; i <= R.RAMP * 2; i++) { add(p.s0 + i / 2); add(p.s1 - i / 2); }
    if (p.turn || (p.rise && p.kind === 'paved')) for (let s = p.s0 + 2; s < p.s1; s += 2) add(s); else for (let s = p.s0 + 6; s < p.s1; s += 6) add(s);
  }
  return [...c].sort((a, b) => a - b);
}
/** Calls block(corner points) for every solid of the path from sa to sb. A block is 8 points {x,y,z}. */
export function* pathBlocks(sa, sb, block) {
  const pt = (s, t, y, back = 0) => { R.at(s, t, _a); return { x: _a.x + _a.fx * back, y, z: _a.z + _a.fz * back }; };
  // a..b along the path, t0/t1 at the start and u0/u1 at the end, tops ya..yb, bottom ybot below
  const prism = (a, b, t0, t1, u0, u1, ya, yb, bot, back0 = 0, back1 = 0) => block([
    pt(a, t0, ya, back0), pt(a, t1, ya, back0), pt(b, u0, yb, back1), pt(b, u1, yb, back1),
    pt(a, t0, ya - bot, back0), pt(a, t1, ya - bot, back0), pt(b, u0, yb - bot, back1), pt(b, u1, yb - bot, back1)]);
  const c = cuts(sa, sb);
  for (let i = 0; i < c.length - 1; i++) {
    const a = c[i], b = c[i + 1], m = (a + b) / 2, p = R.pieceAt(m), w0 = R.halfWidth(a + E), w1 = R.halfWidth(b - E), y0 = R.height(a + E), y1 = R.height(b - E);
    if (inHole(m, p)) {
      prism(a, b, -R.PLANK_HW, R.PLANK_HW, -R.PLANK_HW, R.PLANK_HW, y0, y1, 0.12);
      prism(a, b, -w0 - 1.5, w0 + 1.5, -w1 - 1.5, w1 + 1.5, y0 - R.GAP_DEPTH, y1 - R.GAP_DEPTH, SOLID);
      yield; continue;
    }
    prism(a, b, -w0 - 0.02, w0 + 0.02, -w1 - 0.02, w1 + 0.02, y0, y1, p.kind === 'gap' ? R.GAP_DEPTH + SOLID : SOLID); yield;
    if (w0 === R.PASSAGE_HW) { // inside a gatehouse: thick walls and the vault
      for (const q of [-1, 1]) { prism(a, b, q * w0, q * 6, q * w1, q * 6, y0 + 6, y1 + 6, 12); yield; }
      prism(a, b, -w0 - 0.1, w0 + 0.1, -w1 - 0.1, w1 + 0.1, y0 + 6, y1 + 6, 6 - R.PASSAGE_TOP); yield;
    } else for (const q of [-1, 1]) {
      const r0 = R.rampY(a + E), r1 = R.rampY(b - E);
      prism(a, b, q * w0, q * (w0 + WALL), q * w1, q * (w1 + WALL), r0 + R.PARAPET_H, r1 + R.PARAPET_H, DEEP); yield;
    }
    // where the path gets narrower at once (stairs of 3.6 m to the arena gate) the shoulder is closed with a piece of wall
    for (const [s, dir, w] of [[a, -1, w0], [b, 1, w1]]) {
      if (s <= 0.01 || s >= R.LENGTH - 0.01) continue; const v = R.halfWidth(s + dir * E * 2); if (v <= w + 0.05 || v === R.PASSAGE_HW || w === R.PASSAGE_HW) continue;
      for (const q of [-1, 1]) prism(s, s, q * w, q * (v + WALL), q * w, q * (v + WALL), R.rampY(s) + R.PARAPET_H, R.rampY(s) + R.PARAPET_H, DEEP, 0, -dir * WALL);
    }
  }
  if (sa <= 0) { const w = R.halfWidth(E) + WALL; prism(0, 0, -w, w, -w, w, R.PARAPET_H, R.PARAPET_H, DEEP, 0, -WALL); }
  if (sb >= R.LENGTH - 1e-3) { const w = R.halfWidth(R.LENGTH) + WALL, y = R.height(R.LENGTH); prism(R.LENGTH, R.LENGTH, -w, w, -w, w, y + 6, y + 6, 12, 0, 1); }
}
/** One tile of land as solid wedges with a triangle on top, CELL apart: a thin height field lets hands and feet through.
 *  Kept below the masonry so that it never sticks through a floor. */
export const CELL = 1, CELLS = 12;
function corner(x, z) {
  const h = landHeight(x, z), l = R.locate(x, z, 18, _l); if (!l || Math.abs(l.t) - l.hw > 2.4 || l.dist > Math.abs(l.t) + 1) return h;
  return Math.min(h, inHole(Math.min(l.piece.s1 - 1.01, Math.max(l.piece.s0 + 1.01, l.s)), l.piece) ? l.piece.y0 - R.GAP_DEPTH - 0.3 : R.rampY(l.s) - 0.6);
}
/** Height of the land as it is built: triangles between the corners. For the tests. */
export function builtLand(x, z) {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL), u = x / CELL - i, v = z / CELL - j, c = (a, b) => corner((i + a) * CELL, (j + b) * CELL);
  return u + v <= 1 ? c(0, 0) * (1 - u - v) + c(1, 0) * u + c(0, 1) * v : c(1, 1) * (u + v - 1) + c(0, 1) * (1 - u) + c(1, 0) * (1 - v);
}
const hs = new Float32Array((CELLS + 1) ** 2);
export function* landBlocks(tx, tz, block) {
  const n = CELLS + 1, x0 = tx * TILE, z0 = tz * TILE;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      hs[j * n + i] = corner(x0 + i * CELL, z0 + j * CELL);
    }
    if (j % 4 === 3) yield;
  }
  const p = (i, j) => ({ x: x0 + i * CELL, y: hs[j * n + i], z: z0 + j * CELL });
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    const a = p(i, j), b = p(i + 1, j), c = p(i, j + 1), d = p(i + 1, j + 1);
    for (const t of [[a, b, c], [b, d, c]]) { const y = Math.min(t[0].y, t[1].y, t[2].y) - 1.6; block([...t, ...t.map(q => ({ x: q.x, y, z: q.z }))]); }
    if (i % 3 === 2) yield;
  }
}
