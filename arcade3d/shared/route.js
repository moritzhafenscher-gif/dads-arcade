// The one place in the shared landscape where a game stands: a round clearing above the lake. Forest, land and sky read it.
// (Dragon Tower has a whole mountain path here; the other games only need a clearing. Same exports, so the same forest code runs.)
export function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const SITE = { x: -180, y: -53, z: -940, r: 25 };
export const STEP = 0.25, LENGTH = 1, PARAPET_W = 0.45;
export const PIECES = [{ id: 'keep', kind: 'keep', index: 0, len: 1, turn: 0, rise: 0, hw: SITE.r, s0: 0, s1: 1, y0: SITE.y, y1: SITE.y }];
export const height = () => SITE.y, rampY = height, headingAt = () => 0, halfWidth = () => SITE.r, pieceAt = () => PIECES[0];
export function at(s, t = 0, out = {}) { out.x = SITE.x + t; out.y = SITE.y; out.z = SITE.z - s; out.heading = 0; out.fx = 0; out.fz = -1; out.rx = 1; out.rz = 0; return out; }
export function locate(x, z, reach = 24, out = {}) {
  const dx = x - SITE.x, dz = z - SITE.z, d = Math.hypot(dx, dz); if (d > reach + SITE.r) return null;
  out.s = 0; out.t = dx; out.dist = d; out.hw = SITE.r; out.on = d <= SITE.r; out.y = SITE.y; out.piece = PIECES[0]; return out;
}
