// How a fighter moves: rules, no recorded clips and no three.js, so the same code runs in node tests.
// Works in "figure units" (a man of 1.78 m, sole at y 0, looks to -z, right hand +x); K scales the result.
// Order in a picture: goals from the state -> exact springs -> feet on the real ground -> spine -> legs -> weapon -> arms.
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'uarmL', 'farmL', 'handL', 'clavR', 'uarmR', 'farmR', 'handR', 'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR'];
export const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 15, 0, 17, 18, 19];
// joints and closed fists measured on the body (see assets/characters/SOURCES.md)
const half = { clav: [0.0275, 1.3827, -0.0719], uarm: [0.1736, 1.3883, -0.0151], farm: [0.3239, 1.2069, -0.0137], hand: [0.4667, 1.0745, -0.1816], thigh: [0.1142, 0.8957, -0.0127], shin: [0.1636, 0.4629, -0.0331], foot: [0.2273, 0.0745, 0.0009], toe: [0.2273, 0.018, -0.1433] };
export const JOINTS = BONES.map(b => ({ hips: [0, 0.9257, -0.0127], spine: [0, 0.9682, 0], chest: [0, 1.1648, -0.0269], neck: [0, 1.455, -0.007], head: [0, 1.5673, -0.0166] })[b] || (p => b.endsWith('L') ? [-p[0], p[1], p[2]] : p)(half[b.slice(0, -1)]));
const GRIP = { c: [0.4897, 1.008, -0.2545], axis: [-0.4134, 0.4009, -0.8175], f: [0.3873, -0.6135, -0.6882] };
export const HILT = { katana: 0.165, nodachi: 0.21, yari: 0.52, stars: 0 }; // second hand this far below (yari: above) the first
export const LEN = { katana: [0.06, 0.80], nodachi: [0.08, 1.12], yari: [1.25, 1.72], stars: [0, 0.06] }; // edge from, to, seen from the first hand
const B = Object.fromEntries(BONES.map((b, i) => [b, i]));

// ---- small maths on plain arrays; every function writes into its first argument
const V = () => [0, 0, 0], Q = () => [0, 0, 0, 1], clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, u) => a + (b - a) * u, sat = v => clamp(v, 0, 1);
const smooth = u => { u = sat(u); return u * u * (3 - 2 * u); }, wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const set = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; return o; }, cp = (o, a) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; return o; };
const sub = (o, a, b) => set(o, a[0] - b[0], a[1] - b[1], a[2] - b[2]), mad = (o, a, b, s) => set(o, a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]);
const cross = (o, a, b) => set(o, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
const norm = o => { const l = len(o) || 1e-9; o[0] /= l; o[1] /= l; o[2] /= l; return o; };
const qset = (o, a) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; o[3] = a[3]; return o; };
export function qmul(o, a, b) { const [x, y, z, w] = a, X = b[0], Y = b[1], Z = b[2], U = b[3]; o[0] = w * X + x * U + y * Z - z * Y; o[1] = w * Y - x * Z + y * U + z * X; o[2] = w * Z + x * Y - y * X + z * U; o[3] = w * U - x * X - y * Y - z * Z; return o; }
export const qinv = (o, a) => { o[0] = -a[0]; o[1] = -a[1]; o[2] = -a[2]; o[3] = a[3]; return o; };
export function rot(o, q, v) { const x = q[0], y = q[1], z = q[2], w = q[3], a = v[0], b = v[1], c = v[2], tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return set(o, a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx); }
const axq = (o, x, y, z, a) => { const s = Math.sin(a / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(a / 2); return o; };
const qnorm = q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l; return q; };
function slerp(o, a, b, u) { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = d < 0 ? -1 : 1; d *= s; let p = 1 - u, r = u; if (d < 0.9995) { const t = Math.acos(d), n = Math.sin(t); p = Math.sin(p * t) / n; r = Math.sin(r * t) / n; } r *= s; for (let i = 0; i < 4; i++) o[i] = a[i] * p + b[i] * r; return qnorm(o); }
/** Rotation whose columns are x, y, z. */
function basis(o, x, y, z) { const a = x[0], b = y[0], c = z[0], d = x[1], e = y[1], f = z[1], g = x[2], h = y[2], i = z[2], t = a + e + i; let s;
  if (t > 0) { s = Math.sqrt(t + 1) * 2; o[3] = s / 4; o[0] = (h - f) / s; o[1] = (c - g) / s; o[2] = (d - b) / s; }
  else if (a > e && a > i) { s = Math.sqrt(1 + a - e - i) * 2; o[3] = (h - f) / s; o[0] = s / 4; o[1] = (b + d) / s; o[2] = (c + g) / s; }
  else if (e > i) { s = Math.sqrt(1 + e - a - i) * 2; o[3] = (c - g) / s; o[0] = (b + d) / s; o[1] = s / 4; o[2] = (f + h) / s; }
  else { s = Math.sqrt(1 + i - a - e) * 2; o[3] = (d - b) / s; o[0] = (c + g) / s; o[1] = (f + h) / s; o[2] = s / 4; } return o; }
const _x = V(), _y = V(), _z = V();
/** Frame with y along d and x along the part of n square to d. */
function frame(o, d, n) { cp(_y, d); norm(_y); mad(_x, n, _y, -dot(n, _y)); norm(_x); cross(_z, _x, _y); return basis(o, _x, _y, _z); }
const weaponQ = (d, e) => { const z = [-e[0], -e[1], -e[2]], y = norm([...d]); mad(z, z, y, -dot(z, y)); norm(z); return basis(Q(), cross(V(), y, z), y, z); }; // blade along +y, edge to -z
// yaw to the left, lean forward, lean to the right side
const _q1 = Q(), _q2 = Q(), _q3 = Q();
const euler = (o, yaw, lean, side) => { axq(_q1, 0, 1, 0, yaw); axq(_q2, 1, 0, 0, -lean); axq(_q3, 0, 0, 1, -side); qmul(o, _q1, _q2); return qmul(o, o, _q3); };

// ---- guards: where the first hand is (from the middle of the shoulders), where the blade and its edge point,
// body = [hip yaw, chest yaw, lean, side, drop of the hips, hips forward], feet = left x z, right x z (z < 0 is forward)
const key = (P, d, e, b, x) => ({ t: 0, P, q: weaponQ(d, e), b, ease: 'io', ...x });
const GUARD = {
  katana: key([0.03, -0.35, -0.37], [-0.03, 0.40, -0.92], [0, -0.92, -0.4], [0.12, 0.05, 0.06, 0, 0.075, 0]),
  low: key([0.07, -0.42, -0.31], [-0.10, -0.12, -1], [0, -1, 0.1], [0.16, 0.08, 0.16, 0.03, 0.1, 0]),
  yari: key([0.23, -0.37, 0.02], [-0.20, 0.09, -0.97], [0, -1, 0], [-0.45, -0.7, 0.1, 0, 0.1, 0]),
  stars: key([0.2, -0.24, -0.26], [-0.25, 0.75, -0.6], [0, -0.6, -0.7], [-0.4, -0.45, 0.24, 0, 0.17, 0]),
  nodachi: key([0.10, -0.42, -0.30], [0.10, -0.20, -0.97], [0, -0.97, 0.2], [0.18, 0.1, 0.1, 0, 0.08, 0]),
};
const FEET = { katana: [-0.13, 0.26, 0.12, -0.2], yari: [-0.1, -0.24, 0.16, 0.3], stars: [-0.13, -0.2, 0.15, 0.26], nodachi: [-0.17, 0.27, 0.17, -0.22] };
const mir = v => [-v[0], v[1], v[2]], mb = b => [-b[0], -b[1], b[2], -b[3], b[4], b[5]];
// ---- arcs: [wind, coil, entry, middle, exit, follow]. Each: P, blade, edge, body
const ARC = {
  slashR: [[[0.23, 0.03, -0.13], [0.22, 0.80, 0.56], [0.1, 0.55, -0.8], [-0.28, -0.62, -0.02, 0.05, 0.08, 0.02]], [[0.25, 0.05, -0.08], [0.10, 0.62, 0.78], [0.3, 0.75, -0.6], [-0.30, -0.70, -0.04, 0.08, 0.1, 0.03]],
    [[0.23, -0.05, -0.34], [0.72, 0.50, -0.48], [-0.6, -0.1, -0.8], [0.12, -0.25, 0.08, 0.02, 0.12, -0.06]], [[0.03, -0.24, -0.50], [0.0, -0.02, -1], [-0.9, -0.45, 0], [0.30, 0.18, 0.16, -0.02, 0.15, -0.12]],
    [[-0.20, -0.37, -0.36], [-0.80, -0.36, -0.48], [-0.4, -0.4, 0.8], [0.38, 0.55, 0.2, -0.04, 0.15, -0.12]], [[-0.27, -0.42, -0.22], [-0.86, -0.36, 0.36], [0.35, -0.3, 0.9], [0.38, 0.68, 0.18, -0.04, 0.13, -0.09]]],
  over: [[[0.02, 0.20, -0.20], [0.03, 0.72, 0.69], [0, 0.69, -0.72], [0.02, -0.08, -0.05, 0, 0.05, 0.02]], [[0.02, 0.26, -0.12], [0.03, 0.42, 0.9], [0, 0.9, -0.42], [-0.02, -0.12, -0.12, 0, 0.09, 0.05]],
    [[0.02, 0.12, -0.38], [0, 0.85, -0.52], [0, -0.5, -0.85], [0.08, 0.02, 0.08, 0, 0.1, -0.06]], [[0.01, -0.14, -0.51], [0, 0.10, -1], [0, -1, -0.1], [0.12, 0.05, 0.24, 0, 0.16, -0.12]],
    [[0, -0.36, -0.44], [0, -0.50, -0.86], [0, -0.86, 0.5], [0.14, 0.06, 0.34, 0, 0.2, -0.13]], [[0, -0.44, -0.36], [-0.05, -0.66, -0.75], [0, -0.75, 0.66], [0.14, 0.08, 0.36, 0, 0.2, -0.11]]],
  thrust: [[[0.16, -0.24, -0.06], [-0.14, 0.05, -1], [0.3, -0.95, 0], [-0.35, -0.55, 0.02, 0.03, 0.12, 0.06]], [[0.19, -0.24, 0.0], [-0.15, 0.05, -1], [0.3, -0.95, 0], [-0.42, -0.66, 0, 0.05, 0.15, 0.09]],
    [[0.12, -0.2, -0.24], [-0.08, 0.04, -1], [0.3, -0.95, 0], [0.0, -0.3, 0.14, 0, 0.16, -0.08]], [[0.03, -0.12, -0.54], [0, 0.02, -1], [0.3, -0.95, 0], [0.3, 0.2, 0.24, 0, 0.2, -0.17]],
    [[0.02, -0.12, -0.55], [0, 0, -1], [0.3, -0.95, 0], [0.34, 0.25, 0.26, 0, 0.21, -0.18]], [[0.05, -0.2, -0.44], [-0.03, 0.05, -1], [0.2, -0.95, 0], [0.26, 0.12, 0.2, 0, 0.18, -0.12]]],
  rise: [[[0.17, -0.45, -0.14], [0.35, -0.55, 0.72], [0.1, -0.75, -0.6], [-0.3, -0.5, 0.26, 0.06, 0.18, 0]], [[0.19, -0.46, -0.08], [0.3, -0.45, 0.82], [0.1, -0.85, -0.5], [-0.34, -0.56, 0.28, 0.08, 0.2, 0]],
    [[0.17, -0.46, -0.28], [0.4, -0.85, -0.3], [-0.2, 0.4, -0.9], [0, -0.2, 0.2, 0, 0.17, -0.06]], [[0.04, -0.28, -0.48], [0.05, -0.05, -1], [-0.4, 0.9, 0], [0.24, 0.15, 0.08, 0, 0.12, -0.12]],
    [[-0.10, -0.02, -0.42], [-0.35, 0.80, -0.45], [-0.3, 0.4, 0.85], [0.34, 0.4, -0.04, -0.03, 0.08, -0.12]], [[-0.13, 0.05, -0.32], [-0.4, 0.87, 0.2], [-0.3, 0, 0.95], [0.34, 0.45, -0.06, -0.04, 0.07, -0.1]]],
  sweep: [[[0.27, -0.30, -0.12], [0.75, 0.10, 0.65], [0.6, 0, -0.75], [-0.5, -0.85, 0.16, 0.1, 0.24, 0.04]], [[0.28, -0.30, -0.04], [0.55, 0.06, 0.84], [0.85, 0, -0.55], [-0.6, -1.0, 0.18, 0.12, 0.27, 0.05]],
    [[0.27, -0.34, -0.28], [0.98, -0.08, -0.1], [-0.1, 0, -1], [-0.1, -0.5, 0.24, 0.05, 0.28, -0.04]], [[0.04, -0.38, -0.48], [0.05, -0.16, -1], [-1, 0, 0], [0.35, 0.15, 0.3, 0, 0.3, -0.1]],
    [[-0.23, -0.36, -0.32], [-0.95, -0.12, -0.2], [-0.2, 0, 1], [0.55, 0.75, 0.24, -0.05, 0.26, -0.1]], [[-0.27, -0.33, -0.14], [-0.72, 0.05, 0.7], [0.7, 0, 0.7], [0.6, 1.0, 0.2, -0.06, 0.22, -0.06]]],
};
ARC.slashL = ARC.slashR.map(k => [mir(k[0]), mir(k[1]), mir(k[2]), mb(k[3])]); // the right hand stays the upper one
ARC.slashL[0][0] = [-0.13, 0.02, -0.24]; ARC.slashL[1][0] = [-0.15, 0.03, -0.20]; ARC.slashL[4][0] = [0.24, -0.38, -0.33]; ARC.slashL[5][0] = [0.29, -0.42, -0.2];
ARC.slam = ARC.over.map(k => [[...k[0]], [...k[1]], [...k[2]], [...k[3]]]);
ARC.slam[0][3] = [0, 0, -0.14, 0, 0.0, 0.03]; ARC.slam[1][0] = [0.02, 0.3, -0.1]; ARC.slam[1][3] = [0, 0, -0.22, 0, 0.06, 0.06]; ARC.slam[4] = [[0, -0.5, -0.4], [0, -0.80, -0.6], [0, -0.6, 0.8], [0.1, 0.05, 0.5, 0, 0.36, -0.1]]; ARC.slam[5] = [[0, -0.52, -0.38], [0, -0.84, -0.55], [0, -0.55, 0.84], [0.1, 0.05, 0.54, 0, 0.4, -0.08]];
// spear: the first hand is the rear one, the front hand lets the shaft slide
const SPEAR = {
  thrust: [[[0.27, -0.28, 0.14], [-0.16, 0.10, -1], [0, -1, 0], [-0.7, -1.0, -0.02, 0.04, 0.16, 0.1]], [[0.28, -0.27, 0.22], [-0.16, 0.09, -1], [0, -1, 0], [-0.78, -1.1, -0.05, 0.06, 0.2, 0.14]],
    [[0.22, -0.26, -0.06], [-0.14, 0.03, -1], [0, -1, 0], [-0.2, -0.5, 0.14, 0, 0.18, -0.08]], [[0.07, -0.2, -0.42], [-0.02, 0.0, -1], [0, -1, 0], [0.2, 0.1, 0.26, 0, 0.21, -0.18]],
    [[0.05, -0.2, -0.45], [0, -0.01, -1], [0, -1, 0], [0.25, 0.2, 0.28, 0, 0.22, -0.2]], [[0.14, -0.27, -0.24], [-0.08, 0.05, -1], [0, -1, 0], [0.05, -0.15, 0.2, 0, 0.18, -0.12]]],
  sweep: [[[0.26, -0.3, 0.02], [0.72, 0.16, 0.0], [0, 0, -1], [-0.6, -0.95, 0.1, 0.06, 0.2, 0.04]], [[0.24, -0.28, 0.1], [0.92, 0.14, 0.35], [0.3, 0, -0.9], [-0.75, -1.2, 0.1, 0.08, 0.24, 0.06]],
    [[0.26, -0.34, 0.0], [0.90, -0.10, -0.42], [-0.4, 0, -0.9], [-0.3, -0.6, 0.18, 0.04, 0.26, -0.03]], [[0.16, -0.38, -0.18], [0.0, -0.16, -1], [-1, 0, 0], [0.15, -0.05, 0.24, 0, 0.28, -0.08]],
    [[0.10, -0.36, -0.22], [-0.86, -0.10, -0.5], [-0.5, 0, 0.86], [0.42, 0.55, 0.2, -0.03, 0.24, -0.08]], [[0.08, -0.34, -0.2], [-0.99, -0.03, -0.08], [0, 0, 1], [0.5, 0.75, 0.16, -0.04, 0.2, -0.05]]],
};
const NINJA = {
  throw: [[[0.27, 0.12, 0.08], [0.1, 0.8, 0.5], [0, 0.5, -0.8], [-0.55, -0.85, -0.02, 0.05, 0.16, 0.05]], [[0.28, 0.14, 0.16], [0.1, 0.6, 0.8], [0, 0.8, -0.6], [-0.65, -1.0, -0.06, 0.08, 0.18, 0.08]],
    [[0.22, 0.10, -0.24], [0, 0.95, -0.2], [0, 0, -1], [0, -0.2, 0.12, 0, 0.18, -0.08]], [[0.08, -0.08, -0.54], [-0.2, 0.1, -1], [0, -1, 0], [0.25, 0.3, 0.26, 0, 0.2, -0.14]],
    [[-0.05, -0.22, -0.48], [-0.4, -0.4, -0.8], [0, -1, 0.3], [0.32, 0.5, 0.32, 0, 0.2, -0.14]], [[-0.12, -0.34, -0.34], [-0.5, -0.6, -0.5], [0, -0.8, 0.5], [0.32, 0.55, 0.3, 0, 0.2, -0.1]]],
  kick: [[[0.2, -0.2, -0.24], [-0.2, 0.8, -0.5], [0, -0.5, -0.8], [0.2, -0.1, 0.12, 0, 0.12, 0.04]], [[0.2, -0.18, -0.22], [-0.2, 0.8, -0.5], [0, -0.5, -0.8], [0.25, -0.15, 0.1, 0, 0.1, 0.03]],
    [[0.24, -0.24, -0.16], [0, 0.8, -0.5], [0, -0.5, -0.8], [0.5, 0.1, -0.12, 0, 0.06, -0.04]], [[0.3, -0.3, 0.0], [0.2, 0.7, -0.5], [0, -0.5, -0.8], [0.7, 0.3, -0.34, 0, 0.05, -0.1]],
    [[0.3, -0.3, 0.0], [0.2, 0.7, -0.5], [0, -0.5, -0.8], [0.7, 0.3, -0.34, 0, 0.05, -0.1]], [[0.24, -0.26, -0.12], [0, 0.8, -0.5], [0, -0.5, -0.8], [0.3, 0, 0, 0, 0.1, -0.04]]],
};
const tracks = new Map();
/** Keys of an attack with their exact times. Slot 0 is filled with the pose at the start of the attack. */
function trackOf(m, weapon, guard) {
  const id = m.name + weapon; let T = tracks.get(id); if (T) return T;
  const src = weapon === 'yari' ? SPEAR[m.arc] || SPEAR.thrust : weapon === 'stars' ? NINJA[m.arc] || NINJA.throw : ARC[m.arc] || ARC.slashR, { wind: W, active: A, recover: R } = m, dash = Math.min(0.09, W * 0.3);
  const time = [W * 0.6, W - dash, W, W + A / 2, W + A, W + A + Math.min(0.12, R * 0.3)], ease = ['io', 'lin', 'in', 'lin', 'lin', 'out'], big = m.name === 'heavy' || m.dmg >= 24 ? 1.15 : 1;
  const turn = m.arc === 'thrust' || m.arc === 'kick' ? 1 : W < 0.3 ? 1.65 : 1.25; // a quick cut has no time to wind up: the springs eat a third of the turn, so it is asked for more
  T = src.map((k, i) => key(k[0], k[1], k[2], k[3].map((v, j) => j < 2 ? v * big * turn : j < 4 ? v * big * (W < 0.3 ? 1.3 : 1) : v), { t: time[i], ease: ease[i] }));
  T.push({ ...T[5], t: W + A + R * 0.5, ease: 'io' }, { ...guard, t: W + A + R, ease: 'io' }); T.unshift({ ...guard, t: 0 });
  for (let i = 2; i < T.length; i++) { const a = T[i - 1].q, b = T[i].q = [...T[i].q]; if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0) for (let j = 0; j < 4; j++) b[j] = -b[j]; }
  tracks.set(id, T); return T;
}
const EASE = { io: smooth, lin: u => u, in: u => u * u, out: u => 1 - (1 - u) * (1 - u) };
const find = (T, t) => { let i = 1; while (i < T.length - 1 && T[i].t < t) i++; return i; };

// ---- channels: values that springs chase
const HX = 0, HY = 1, HZ = 2, HYAW = 3, HLEAN = 4, HSIDE = 5, CYAW = 6, CLEAN = 7, CSIDE = 8, LYAW = 9, LPITCH = 10, PX = 11, WQ = 14, TWO = 18, LX = 19, LA = 22, NCH = 25; // LX left hand when free, LA its fist axis
const TOE = 0.2, HEEL = 0.075, BALL = -0.1433, SOLE = 0; // foot measures from the ankle
const LEG = Math.hypot(0.0494, 0.4328, 0.0204) + Math.hypot(0.0637, 0.3884, 0.034);
const seg = (a, b) => len(sub(V(), JOINTS[b], JOINTS[a]));

export class Poser {
  /** ground(x, z, y) -> height of the floor near y. K = size against 1.78 m. */
  constructor(kind, weapon, K, seed = 1, ground = (x, z, y) => y) {
    Object.assign(this, { kind, weapon, K, ground, seed: (seed * 7.31) % 6.28, fresh: true });
    this.guard = weapon === 'katana' ? (kind === 'ronin' ? GUARD.low : GUARD.katana) : GUARD[weapon]; this.feetGuard = FEET[weapon];
    this.x = new Float64Array(NCH); this.v = new Float64Array(NCH); this.g = new Float64Array(NCH); this.w = new Float64Array(NCH);
    this.P = BONES.map((_, i) => [...JOINTS[i]]); this.Q = BONES.map(Q); // result: joints and rotations in the figure's root space, in figure units
    this.wp = V(); this.wq = Q(); this.root = { x: 0, y: 0, z: 0, yaw: 0, vyaw: 0 }; this.start = { t: 0, P: V(), q: Q(), b: [0, 0, 0, 0, 0, 0], ease: 'io' };
    this.feet = [-1, 1].map(side => ({ side, plant: true, x: 0, y: 0, z: 0, yaw: 0, fx: 0, fy: 0, fz: 0, fyaw: 0, tx: 0, ty: 0, tz: 0, rx: 0, rz: 0, u: 0, dur: 0.2, pitch: 0, wx: 0, wy: 0, wz: 0, wyaw: 0, free: 0, lifted: 0 }));
    this.phase = 0; this.gait = false; this.time = seed % 7; this.tumble = Q(); this.spin = 0; this.roll = [0, 0, -1]; this.effort = 0; this.hipG = 0; this.vhipG = 0; this.ax = 0; this.az = 0; this.lvx = 0; this.lvz = 0; this.elb = [V(), V()];
    this.hits = 0; this.gap = [0, 0]; this.strideR = 0; this.release = 1; this.last = ''; this.lastT = 0; this.lift = 0; this.legFree = 0; this.kick = 0; this.lie = 0; this.sink = 0; this.sayaK = 0;
  }
  /** Move without sweat: put everything at its goal (spawn, teleport). */
  reset(a) { this.fresh = true; this.gait = false; }

  update(dt, a) {
    dt = Math.min(dt, 0.1); this.time += dt; const { root, x, v, g, w, K } = this;
    const far = Math.hypot(a.x - root.x, a.z - root.z) > 3; if (far) this.fresh = true;
    const snap = this.fresh; if (snap) { root.yaw = a.yaw; root.vyaw = 0; this.hipG = a.y; this.vhipG = 0; }
    // the body turns after the rules' yaw with an exact spring, never in one jump
    { const o = a.state === 'attack' ? 26 : 18, d = wrap(root.yaw - a.yaw), c = root.vyaw + o * d, e = Math.exp(-o * dt); root.yaw = a.yaw + (d + c * dt) * e; root.vyaw = (root.vyaw - o * c * dt) * e; }
    root.x = a.x; root.y = a.y; root.z = a.z;
    const cy = Math.cos(root.yaw), sy = Math.sin(root.yaw), speed = Math.hypot(a.vx, a.vz), fwd = -(a.vx * sy + a.vz * cy), side = a.vx * cy - a.vz * sy; // yaw 0 looks to -z
    this.fwd = fwd; this.side = side; this.speed = speed; this.cy = cy; this.sy = sy;
    { const k = 1 - Math.exp(-dt * 8); if (dt > 1e-4 && !snap) { this.ax += ((fwd - this.lvx) / dt - this.ax) * k; this.az += ((side - this.lvz) / dt - this.az) * k; } this.lvx = fwd; this.lvz = side; }
    const name = a.state + (a.move ? a.move.name : ''), begin = name !== this.last || a.t < this.lastT - 1e-6; if (begin) this.begin(a, name); this.last = name; this.lastT = a.t;
    this.effort += ((a.state === 'attack' || a.state === 'dodge' || speed > 3 ? 1 : 0) - this.effort) * (1 - Math.exp(-dt * 0.35));
    this.goals(a, dt);
    if ((a.hits || 0) !== this.hits) { this.hits = a.hits || 0; if (!snap && a.state !== 'dodge') this.jolt(a); }
    if (snap) { for (let i = 0; i < NCH; i++) { x[i] = g[i]; v[i] = 0; } }
    else {
      if (x[WQ] * g[WQ] + x[WQ + 1] * g[WQ + 1] + x[WQ + 2] * g[WQ + 2] + x[WQ + 3] * g[WQ + 3] < 0) for (let i = WQ; i < WQ + 4; i++) { x[i] = -x[i]; v[i] = -v[i]; } // the short way round
      for (let i = 0; i < NCH; i++) { const o = w[i], d = x[i] - g[i], c = v[i] + o * d, e = Math.exp(-o * dt); x[i] = g[i] + (d + c * dt) * e; v[i] = (v[i] - o * c * dt) * e; } // critically damped, exact for any dt
    }
    this.steps(a, dt, snap); this.fresh = false;
    this.sayaK = snap ? this.saya : this.sayaK + (this.saya - this.sayaK) * (1 - Math.exp(-dt * 11));
    this.solve(a, dt);
  }

  begin(a, name) {
    const s = this.start, x = this.x; for (let i = 0; i < 3; i++) s.P[i] = x[PX + i]; for (let i = 0; i < 4; i++) s.q[i] = x[WQ + i]; qnorm(s.q);
    s.b[0] = x[HYAW]; s.b[1] = x[CYAW]; s.b[2] = x[CLEAN]; s.b[3] = x[CSIDE]; s.b[4] = -x[HY]; s.b[5] = x[HZ];
    if (a.state === 'dodge') { const l = Math.max(this.speed, 0.01), f = this.fwd / l, r = this.side / l; this.rolls = f > -0.5 && this.kind !== 'boss' && this.weapon !== 'yari'; this.roll[0] = r; this.roll[2] = -f; }
    if (a.state === 'hurt') { const c = this.cy, s2 = this.sy, hx = a.hurtX || 0, hz = a.hurtZ || 0; this.hF = -(hx * s2 + hz * c); this.hR = hx * c - hz * s2; const l = Math.hypot(this.hF, this.hR); if (l > 1e-3) { this.hF /= l; this.hR /= l; } else this.hF = -1; }
  }

  /** A blow is a push on the springs, so it shows in every state, also in the middle of an attack. Peak turn of a spring = push / (e * omega). */
  jolt(a) {
    const { v, w, cy, sy } = this, hx = a.hurtX || 0, hz = a.hurtZ || 0, F = -(hx * sy + hz * cy), S = hx * cy - hz * sy, f = (0.3 + 0.7 * (a.hurtF ?? 0.6)) * (this.kind === 'boss' ? 0.5 : 1), arc = a.hurtArc, turn = arc === 'slashR' || arc === 'sweep' ? -1 : arc === 'slashL' ? 1 : S > 0 ? -0.5 : 0.5;
    const p = (i, peak) => { v[i] += peak * f * w[i] * Math.E; };
    p(CLEAN, F * 0.34 + (arc === 'over' ? 0.5 : 0)); p(CYAW, turn * 0.5); p(HYAW, turn * 0.16); p(CSIDE, S * 0.3 - turn * 0.16); p(LPITCH, arc === 'rise' ? 0.6 : -0.45); p(LYAW, turn * 0.6); p(HY, -0.05); p(HZ, -F * 0.06); p(HX, S * 0.05); p(PX, S * 0.05 - turn * 0.07); p(PX + 1, -0.09); p(PX + 2, 0.06);
  }

  // all goals of a picture; nothing here jumps the pose, the springs carry it over
  goals(a, dt) {
    const { g, w, guard, weapon, kind } = this, t = a.t, st = a.state, sp = this.speed / this.K, time = this.time + this.seed, boss = kind === 'boss';
    const run = smooth((sp - 1.9) / 2.2), walk = smooth(sp / 0.8), fight = a.combat || st !== 'move', breath = Math.sin(time * lerp(1.7, 3.6, this.effort)) * lerp(0.6, 1.3, this.effort);
    w.fill(13); for (let i = PX; i < TWO; i++) w[i] = 16; w[LYAW] = w[LPITCH] = 12; w[HY] = 15; w[TWO] = 16;
    this.spin = 0; this.lift = 0; this.legFree = 0; this.kick = 0; this.lie = 0; this.footSpeed = 1; this.stance = null; this.release = 1; this.wide = 0;
    let P = guard.P, q = guard.q, b = guard.b, two = weapon === 'stars' ? 0 : 1; const o = _o; cp(o.P, P); qset(o.q, q); for (let i = 0; i < 6; i++) o.b[i] = b[i];
    if (!fight) { // on the way: weapon low in one hand
      two = 0; const c = CARRY[weapon], r = c.length > 1 ? run : 0; for (let i = 0; i < 3; i++) o.P[i] = lerp(c[0].P[i], c[r ? 1 : 0].P[i], r); slerp(o.q, c[0].q, c[r ? 1 : 0].q, r); o.b.fill(0); o.b[4] = 0.012;
    } else if (st === 'move' || st === 'block' || st === 'parry') {
      if (st === 'move' && sp > 2.6) { const c = RUNFIGHT[weapon]; if (c) { const r = smooth((sp - 2.4) / 1.6); for (let i = 0; i < 3; i++) o.P[i] = lerp(P[i], c.P[i], r); slerp(o.q, q, c.q, r); for (let i = 0; i < 4; i++) o.b[i] = lerp(b[i], c.b[i], r); } }
      else if (st === 'move') { o.P[1] += Math.sin(time * 1.1) * 0.006; o.P[0] += Math.sin(time * 0.73) * 0.006; o.b[3] += Math.sin(time * 0.61) * 0.012; }
      if (st === 'block') { const c = BLOCK[weapon] || BLOCK.katana, k = 0.8 + 0.2 * (a.guard ?? 1); for (let i = 0; i < 3; i++) o.P[i] = c.P[i]; o.P[1] -= (1 - k) * 0.3; qset(o.q, c.q); for (let i = 0; i < 6; i++) o.b[i] = c.b[i]; for (let i = PX; i < TWO; i++) w[i] = 30; }
      if (st === 'parry') { const c = PARRY[weapon] || PARRY.katana; cp(o.P, c.P); qset(o.q, c.q); for (let i = 0; i < 6; i++) o.b[i] = c.b[i]; for (let i = 0; i < TWO; i++) w[i] = 48; }
    } else if (st === 'attack' && a.move) this.attack(a, o);
    // legs drive the trunk: sway over the standing foot, hips turn with the stride, chest against it
    const f = this.phase * 2 * Math.PI, m = st === 'move' ? walk : 0, beta = this.beta || 0.5, mid = Math.cos(2 * (f - Math.PI * beta)) * m, stride = Math.cos(f - 0.4) * m, back = this.fwd < -0.2 ? -1 : 1;
    const slope = a.slope || 0, dirn = clamp(this.fwd / 1.5, -1, 1), climb = slope * dirn;
    g[HX] = -Math.cos(f - Math.PI * beta) * -0.022 * m * (1 - run * 0.6); g[HY] = -o.b[4] - run * 0.055 - m * 0.012 + mid * lerp(0.013, -0.028, run) - Math.abs(climb) * 0.05 - Math.max(0, -climb) * run * 0.3 + breath * 0.002; g[HZ] = o.b[5] - run * 0.03;
    const accel = clamp(this.ax * 0.018, -0.12, 0.14), bank = clamp(this.root.vyaw * this.speed * -0.012, -0.12, 0.12);
    g[HYAW] = o.b[0] + stride * lerp(0.07, 0.15, run) * back; g[HLEAN] = o.b[2] * 0.4 + run * 0.12 + accel * 0.5; g[HSIDE] = o.b[3] * 0.4 + Math.cos(f - Math.PI * beta) * 0.035 * m + bank * 0.6;
    g[CYAW] = o.b[1] - stride * lerp(0.06, 0.13, run) * back; g[CLEAN] = o.b[2] + run * 0.13 + walk * 0.03 * dirn + accel + clamp(climb, -0.2, 0.45) * 0.3 - breath * 0.007; g[CSIDE] = o.b[3] + bank + this.side / 5 * 0.08 * m;
    for (let i = 0; i < 3; i++) g[PX + i] = o.P[i]; for (let i = 0; i < 4; i++) g[WQ + i] = o.q[i]; g[PX + 1] += breath * 0.004 + mid * run * 0.012; g[PX] += stride * 0.012 * run;
    if (!fight) { g[PX + 2] += stride * lerp(0.05, 0.16, run) * -back; g[PX + 1] += Math.abs(stride) * run * 0.05; }
    // left hand when it is not on the weapon
    const armed = weapon === 'katana'; set(_l, -0.2, -0.5 + run * 0.2, -0.1 - run * 0.16); _l[2] += stride * lerp(0.13, 0.26, run) * back; _l[1] += -stride * back * run * 0.06; set(_la, -0.1, 0.25 + run * 0.4, -0.95);
    this.saya = armed && !fight ? 1 : 0; if (weapon === 'stars' && fight && st !== 'attack') { set(_l, -0.12, -0.17, -0.40); set(_la, 0.3, 0.8, -0.3); if (run) { _l[1] -= 0.2 * run; _l[2] += 0.3 * run + stride * 0.12; } }
    if (weapon === 'stars' && st === 'attack') { set(_l, -0.2, -0.16, -0.3); if (t > a.move.wind) set(_l, -0.28, -0.34, 0.05); }
    // look: at the point the rules give, level head
    { const dx = (a.lookX ?? a.x) - a.x, dz = (a.lookZ ?? a.z) - a.z, dy = (a.lookY ?? a.y) - (a.y + 1.55 * this.K), d = Math.hypot(dx, dz); let yaw = 0, pit = 0; if (d > 0.4) { yaw = clamp(wrap(Math.atan2(-dx, -dz) - this.root.yaw), -1.25, 1.25); pit = clamp(Math.atan2(dy, d), -0.6, 0.6); } if (st === 'move' && !a.combat && sp < 0.3) yaw += Math.sin(time * 0.31) * Math.max(0, Math.sin(time * 0.17)) * 0.25;
      g[LYAW] = yaw; g[LPITCH] = pit; if (st === 'move') { g[CYAW] += yaw * 0.22; if (sp < 0.5) g[HYAW] += yaw * 0.1; } }
    switch (st) {
      case 'dodge': { const u = sat(t / 0.5); w[HY] = 22;
        if (this.rolls) { const r = smooth((u - 0.06) / 0.80); this.spin = r * 2 * Math.PI; this.lift = -0.50 * Math.sin(Math.PI * sat(u * 1.08)) ** 0.7; this.legFree = smooth(u / 0.16) * (1 - smooth((u - 0.80) / 0.2)); g[HLEAN] += 0.5 * (1 - u); g[CLEAN] += 0.95 * (1 - smooth((u - 0.6) / 0.3)); g[LPITCH] = -0.6; set(_l, -0.12, -0.25, -0.34); two = 0; g[PX] = 0.22; g[PX + 1] = -0.28; g[PX + 2] = -0.26; const c = CARRY[weapon]; qset(_t, (c[2] || c[0]).q); for (let i = 0; i < 4; i++) g[WQ + i] = _t[i]; }
        else { const h = Math.sin(Math.PI * sat(u / 0.7)); this.lift = h * 0.05 - (1 - h) * 0.05; g[CLEAN] += 0.12; g[HY] -= 0.05; g[CSIDE] += this.roll[0] * 0.12; this.footSpeed = 1.6; } break; }
      case 'hurt': { const u = sat(t / 0.35), k = (0.55 + 0.45 * (a.hurtF ?? 0.6)) * (1 - u * u * u); // thrown by the blow: chest and head go with the blade, the weapon leaves its line
        const arc = a.hurtArc, turn = arc === 'slashR' || arc === 'sweep' ? -1 : arc === 'slashL' ? 1 : this.hR > 0 ? -0.5 : 0.5, low = arc === 'over'; for (let i = 0; i < 11; i++) w[i] = 25; for (let i = PX; i < TWO; i++) w[i] = 22; w[HY] = 18;
        g[CLEAN] += (low ? 0.8 : this.hF * 0.78) * k; g[HLEAN] += this.hF * 0.26 * k; g[CSIDE] += (this.hR * 0.5 - turn * 0.42) * k; g[CYAW] += turn * 1.05 * k; g[HYAW] += turn * 0.35 * k; g[LYAW] = lerp(g[LYAW], turn * 0.9, k); g[LPITCH] += (low ? -0.7 : 0.35) * k; g[HZ] -= this.hF * 0.13 * k; g[HX] += this.hR * 0.06 * k; g[HY] -= (low ? 0.17 : 0.09) * k;
        g[PX] -= turn * 0.16 * k; g[PX + 1] += (low ? -0.2 : 0.05) * k; g[PX + 2] += 0.13 * k; axq(_q1, 0, 1, 0, turn * 0.9 * k); axq(_q2, 1, 0, 0, (low ? -0.75 : 0.55) * k); for (let i = 0; i < 4; i++) _t[i] = g[WQ + i]; qmul(_t, _q2, _t); qmul(_t, _q1, _t); for (let i = 0; i < 4; i++) g[WQ + i] = _t[i];
        if (k > 0.5 && weapon === 'katana' && (a.hurtF ?? 0.6) > 0.3) { two = 0; set(_l, -0.36, -0.28, -0.22); } this.wide = 0.05 * k; this.footSpeed = 1.5; break; }
      case 'stagger': { const u = sat(t / 1.4), k = smooth(u * 6) * (1 - smooth((u - 0.78) / 0.22)), s = Math.sin(t * 5.2) * Math.exp(-t * 1.2); w[HY] = 10; g[HY] -= 0.17 * k; g[CLEAN] += (u < 0.12 ? -0.35 : 0.42) * k; g[HLEAN] += 0.12 * k; g[CSIDE] += s * 0.22; g[HSIDE] += s * 0.1; g[CYAW] += s * 0.2 + 0.18 * k; g[LPITCH] = lerp(g[LPITCH], -0.75, k); g[LYAW] *= 1 - k; two = k > 0.3 ? 0 : two; g[PX] = lerp(g[PX], 0.24, k); g[PX + 1] = lerp(g[PX + 1], -0.52, k); g[PX + 2] = lerp(g[PX + 2], -0.2, k); if (k > 0.3) { const c = (CARRY[weapon][3] || CARRY[weapon][0]).q; for (let i = 0; i < 4; i++) g[WQ + i] = c[i]; } set(_l, -0.12, -0.4, -0.2); this.wide = 0.06 * k; break; }
      case 'down': case 'dead': { const u = smooth(t / 0.55); this.lie = u; this.lift = -0.74 * u; g[HLEAN] = -0.3 * u; g[CLEAN] = -0.35 * u; two = 0; set(_l, -0.4, -0.3, -0.05); g[PX] = 0.42; g[PX + 1] = -0.3; g[PX + 2] = -0.05; g[LPITCH] = 0; this.legFree = u * 0.6; break; }
      case 'getup': { const u = sat(t / 0.9), k = 1 - smooth((u - 0.1) / 0.85); w[HY] = 12; g[HY] -= 0.52 * k; g[CLEAN] += 0.65 * k; g[HLEAN] += 0.3 * k; g[LPITCH] = lerp(-0.4, g[LPITCH], u); if (u < 0.55) { two = 0; set(_l, -0.22, -0.55, -0.3); g[PX + 1] = -0.5; g[PX] = 0.2; } this.wide = 0.05 * k; break; }
      case 'drink': { const u = sat(t / 1.1), k = smooth(u / 0.25) * (1 - smooth((u - 0.75) / 0.25)); two = 0; g[PX] = 0.26; g[PX + 1] = -0.48; g[PX + 2] = -0.12; { const c = CARRY[weapon][0].q; for (let i = 0; i < 4; i++) g[WQ + i] = c[i]; } g[LYAW] = 0; g[LPITCH] = 0.4 * k; g[CLEAN] -= 0.12 * k; set(_l, lerp(-0.2, -0.03, k), lerp(-0.5, 0.10, k), lerp(-0.1, -0.2, k)); set(_la, lerp(0, 0.75, k), lerp(0.2, 0.35, k), lerp(-1, -0.4, k)); break; }
      case 'kneel': { w[HY] = 7; g[HY] = -0.47; g[HZ] = 0.05; g[HLEAN] = 0.05; g[CLEAN] = 0.24 + breath * 0.012; g[HYAW] = g[CYAW] = 0; g[LPITCH] = -0.35; this.stance = KNEEL; this.kneels = 1; const c = PLANTED[weapon]; if (c) { set(o.P, ...c.P); for (let i = 0; i < 3; i++) g[PX + i] = c.P[i]; for (let i = 0; i < 4; i++) g[WQ + i] = c.q[i]; } break; }
      case 'intro': { const c = PLANTED[weapon] || PLANTED.katana, up = smooth((t - 1.25) / 0.7), end = smooth((t - 2.7) / 0.7); w[HY] = 9; // stands over the planted sword, looks up, lifts it, takes his guard
        const r = INTRO; for (let i = 0; i < 3; i++) g[PX + i] = lerp(lerp(c.P[i], r.P[i], up), guard.P[i], end); slerp(_t, c.q, r.q, up); slerp(_t, _t, guard.q, end); for (let i = 0; i < 4; i++) g[WQ + i] = _t[i];
        const k = 1 - smooth((t - 0.5) / 0.7); g[LPITCH] = lerp(g[LPITCH], -0.55, k); g[CLEAN] = lerp(0.08 + 0.12 * k, -0.16, up * (1 - end)) + breath * 0.012; g[HYAW] = lerp(0, guard.b[0], end); g[CYAW] = lerp(-0.25 * up, guard.b[1], end); g[HY] = lerp(-0.02, -guard.b[4], end); break; }
    }
    if (!a.ground && st !== 'dodge' && st !== 'down' && st !== 'dead') { const up = clamp(a.vy / 4, -1, 1); if (!(st === 'attack')) { g[CLEAN] += 0.12; g[PX + 1] += 0.05; } this.legFree = Math.max(this.legFree, 0.75); this.airUp = up; }
    g[TWO] = two; if (st !== 'attack' && !g[TWO] && this.saya && st === 'move') { set(_la, 0.12, 0.30, -0.94); }
    for (let i = 0; i < 3; i++) { g[LX + i] = _l[i]; g[LA + i] = _la[i]; } if (st === 'hurt' || st === 'dodge') w[LX] = w[LX + 1] = w[LX + 2] = 24;
  }

  // An attack is one curve in time. Springs lag 2/omega behind a steady goal, so each part reads the curve that much
  // earlier; the hips read it earlier still: they lead, the chest follows, the blade comes last and exactly on time.
  attack(a, o) {
    const { w, start: s } = this, m = a.move, T = trackOf(m, this.weapon, this.guard), t = a.t, wb = 62, wc = 30, wh = 26;
    for (let i = PX; i < TWO; i++) w[i] = wb; w[HYAW] = w[HLEAN] = w[HSIDE] = w[HX] = w[HZ] = wh; w[HY] = 22; w[CYAW] = w[CLEAN] = w[CSIDE] = wc;
    let i = find(T, t + 2 / wb), A = i === 1 ? s : T[i - 1], B2 = T[i], u = EASE[B2.ease](sat((t + 2 / wb - A.t) / (B2.t - A.t))); for (let j = 0; j < 3; j++) o.P[j] = lerp(A.P[j], B2.P[j], u); slerp(o.q, A.q, B2.q, u);
    const part = (T2, from, to, lead) => { const n = find(T, T2 + lead), a0 = n === 1 ? s : T[n - 1], b0 = T[n], k = EASE[b0.ease](sat((T2 + lead - a0.t) / (b0.t - a0.t))); for (let j = from; j < to; j++) o.b[j] = lerp(a0.b[j], b0.b[j], k); };
    part(t, 1, 4, 2 / wc + 0.02); part(t, 0, 1, 2 / wh + 0.05); part(t, 4, 6, 2 / wh + 0.04);
    const go = t > m.wind * 0.45 && t < m.wind + m.active + m.recover * 0.55; this.footSpeed = 1.7;
    this.stance = go ? (m.arc === 'slashL' ? LUNGE_L : m.arc === 'kick' ? null : this.weapon === 'yari' || this.weapon === 'stars' ? LUNGE_L : LUNGE_R) : null;
    if (m.arc === 'kick') this.kick = smooth((t - m.wind * 0.35) / (m.wind * 0.5)) * (1 - smooth((t - m.wind - m.active) / (m.recover * 0.5))), this.kickOut = smooth((t - m.wind + 0.06) / 0.1);
    if (m.arc === 'throw') this.release = t > m.wind + m.active * 0.4 && t < m.wind + m.active + m.recover * 0.7 ? 0 : 1;
    if (m.leap && !a.ground) { this.legFree = 0.8; this.airUp = 0; }
  }

  // ---- feet: a planted foot keeps its place in the world until it lifts. No sliding by construction.
  steps(a, dt, snap) {
    const { feet, K, cy, sy, speed } = this, st = a.state, sp = speed / K, G = this.ground, base = this.stance || (a.combat || st !== 'move' ? this.feetGuard : REST);
    const goal = (f, x, z, vx, vz, ahead) => { _gx = a.x + (x * cy + z * sy) * K + vx * ahead; _gz = a.z + (-x * sy + z * cy) * K + vz * ahead; };
    const S = lerp(0.62, 1.0, sat(sp)) + 0.40 * sp - Math.min(0.5, Math.abs(a.slope || 0) * sp * 0.35), T = S / Math.max(sp, 0.4), beta = clamp(0.66 - 0.062 * sp, 0.34, 0.64); this.beta = beta; // stride (two steps), its time, share on the ground
    const gait = st === 'move' && sp > 0.35 && a.ground;
    if (gait && !this.gait) { let best = 0, bd = -9; for (let i = 0; i < 2; i++) { const f = feet[i], d = -((f.x - a.x) * a.vx + (f.z - a.z) * a.vz); if (d > bd) { bd = d; best = i; } } this.phase = best === 1 ? beta : beta + 0.5; this.phase %= 1; } // the foot that is furthest behind goes first
    this.gait = gait; if (gait) this.phase = (this.phase + dt / T) % 1;
    for (let i = 0; i < 2; i++) {
      const f = feet[i], o = feet[1 - i], s = f.side, x0 = base[i * 2], z0 = base[i * 2 + 1], air = !a.ground || this.legFree > 0.55 || (this.kick > 0.05 && i === 1);
      const yawG = this.root.yaw + (gait ? -s * 0.06 : base === FEET.yari || base === FEET.stars ? (i ? -0.9 : -0.12) : base === KNEEL ? 0 : base === REST ? -s * 0.18 : (i ? -0.05 : 0.45));
      if (snap) { goal(f, x0, z0, 0, 0, 0); f.x = _gx; f.z = _gz; f.y = G(_gx, _gz, a.y); f.yaw = yawG; f.plant = true; f.rx = f.rz = 0; f.pitch = 0; }
      else if (air) { f.air = 1; f.plant = false; f.u = 0; f.dur = 0.1; }
      else {
        if (f.air) { f.air = 0; const old = this.wpos(f); f.fx = f.x = old[0]; f.fy = f.y = old[1]; f.fz = f.z = old[2]; f.fyaw = f.yaw; f.plant = false; f.u = 0; f.dur = 0.09 + i * 0.03; f.tx = f.x; f.tz = f.z; f.rx = f.rz = 0; f.phase = 0; }
        const ph = (this.phase + (i ? 0 : 0.5)) % 1;
        if (f.plant) {
          let go = false;
          if (gait) { go = ph > beta && ph < beta + 0.45 * (1 - beta); f.phase = 1; }
          else { goal(f, x0 + s * this.wide, z0, a.vx, a.vz, 0.12); const e = Math.hypot(_gx - f.x, _gz - f.z) / K, lim = st === 'attack' ? 0.07 : 0.1, oe = o.plant ? 0 : 1; go = (e > lim || Math.abs(wrap(f.yaw - yawG)) > 0.45) && (!oe || e > 0.55) && (o.plant || o.u > 0.5); if (go) { goal(o, base[2 - i * 2], base[3 - i * 2], a.vx, a.vz, 0.12); if (o.plant && Math.hypot(_gx - o.x, _gz - o.z) / K > e + 0.03 && !snap) go = false; } f.phase = 0; f.dur = 0.27 / this.footSpeed / (1 + sp * 0.12); }
          if (f.need > 0.13) { if (!go && gait) f.phase = 0, f.dur = 0.14; go = true; } // out of reach: never drag a foot
          if (go) { f.plant = false; f.u = 0; f.fx = f.x; f.fy = f.y; f.fz = f.z; f.fyaw = f.yaw; f.tx = f.x; f.tz = f.z; f.ty = f.y; f.rx = f.rz = 0; f.p0 = f.pitch; f.first = 1; f.ph0 = ph; }
        }
        if (!f.plant) {
          const u0 = f.u, dur = f.phase && gait ? (1 - beta) * T : f.dur;
          if (f.phase && gait) { f.u = ph >= f.ph0 ? (ph - f.ph0) / (1 - f.ph0) : 1; if (f.u < u0) f.u = u0 > 0.6 ? 1 : u0; } else { f.phase = 0; f.u = Math.min(1, f.u + dt / f.dur); }
          const rest = (1 - f.u) * dur;
          if (f.phase) goal(f, s * lerp(0.1, 0.055, smooth((sp - 1.5) / 3)), 0, a.vx, a.vz, rest + beta * T * 0.46); else goal(f, x0 + s * this.wide, z0, a.vx, a.vz, rest);
          this.fit(_gx, _gz, yawG, a.y + (a.slope || 0) * 0.3); // whole sole on one tread
          const ox = f.tx, oz = f.tz; if (!f.first && Math.hypot(_gx - ox, _gz - oz) > 0.02 * K + speed * dt * 1.5) { const e = SWING(f.u); f.rx += (ox - _gx) * e; f.rz += (oz - _gz) * e; } f.first = 0; // the target may hop to the next tread; the foot does not
          f.tx = _gx; f.tz = _gz; f.ty = G(_gx, _gz, a.y); const k = u0 < 1 ? (1 - f.u) / (1 - u0) : 0; f.rx *= k; f.rz *= k;
          const e = SWING(f.u), r = smooth((sp - 1.9) / 2.5) * (f.phase ? 1 : 0), dy = f.ty - f.fy, rise = dy > 0 ? smooth(f.u * 1.9) : smooth((f.u - 0.4) / 0.6);
          f.x = lerp(f.fx, f.tx, e) + f.rx; f.z = lerp(f.fz, f.tz, e) + f.rz; const h = f.phase ? lerp(0.055, 0.16, r) : 0.045; f.y = f.fy + dy * rise + h * K * Math.sin(Math.PI * Math.pow(f.u, lerp(0.9, 0.72, r))) ** 1.3; f.yaw = f.fyaw + wrap(yawG - f.fyaw) * smooth(f.u);
          const back = this.fwd < -0.2; f.pitch = f.phase && !back ? lerp(f.p0 || 0, -lerp(0.22, 0.08, r), smooth((f.u - 0.2) / 0.75)) + Math.sin(Math.PI * Math.min(1, f.u * 1.7)) * lerp(0.15, 0.75, r) : Math.sin(Math.PI * f.u) * 0.25;
          if (f.u >= 1) { f.plant = true; f.y = f.ty; f.x = f.tx; f.z = f.tz; f.land = f.pitch; }
        }
        if (f.plant) { // roll over the foot: heel first, flat, then up on the ball
          const p = f.phase && gait ? ph / beta : 0.4, r = smooth((sp - 1.9) / 2.5); let want = f.phase && this.fwd > 0.2 ? (p < 0.5 ? 0 : smooth((p - 0.5) / 0.6) * lerp(0.5, 0.75, r)) : this.kneels && i === 0 && st === 'kneel' ? 1.15 : !f.phase && i === 0 && base === FEET.katana ? 0.14 : 0;
          f.pitch += (want - f.pitch) * (1 - Math.exp(-dt * (want < f.pitch ? 20 : 28)));
        }
      }
    }
    if (st !== 'kneel') this.kneels = 0;
    // height of the hips follows the ground under both feet, softly; in the air the rules' height
    const l = feet[0], r = feet[1], gl = l.plant ? l.y : l.ty, gr = r.plant ? r.y : r.ty, lo = Math.min(gl, gr), ref = a.ground && this.legFree < 0.5 ? lo + (Math.max(gl, gr) - lo) * (gait ? ((a.slope || 0) * this.fwd < -0.1 ? 0.0 : 0.42) : 0.2) : a.y;
    const o = a.ground ? 15 : 40, d = this.hipG - ref, c = this.vhipG + o * d, e = Math.exp(-o * dt); if (snap) { this.hipG = ref; this.vhipG = 0; } else { this.hipG = ref + (d + c * dt) * e; this.vhipG = (this.vhipG - o * c * dt) * e; }
    if (Math.abs(this.hipG - a.y) > 0.7 * K) { this.hipG = clamp(this.hipG, a.y - 0.7 * K, a.y + 0.7 * K); this.vhipG = 0; }
  }
  /** Shift a landing place so that heel and toe stand on the same tread. */
  fit(x, z, yaw, y) {
    const G = this.ground, K = this.K, dx = -Math.sin(yaw) * K, dz = -Math.cos(yaw) * K; let best = 0;
    for (let k = 0; k < 7; k++) { const o = (k + 1 >> 1) * (k & 1 ? 1 : -1) * 0.055, h = G(x + dx * (o - HEEL - 0.02), z + dz * (o - HEEL - 0.02), y), t = G(x + dx * (o + TOE + 0.02), z + dz * (o + TOE + 0.02), y); if (Math.abs(h - t) < 0.05 * K) { best = o; break; } }
    _gx = x + dx * best; _gz = z + dz * best;
  }
  wpos(f) { return [f.wx, f.wy, f.wz]; }

  solve(a, dt) {
    const { x, P, Q: R, K, feet, root, cy, sy } = this; const hip = P[0];
    // hips; tumble = whole body turned round the hips (roll, lying down)
    if (this.spin) axq(this.tumble, -this.roll[2] * -1, 0, -this.roll[0], this.spin * 1); else if (this.lie) axq(this.tumble, 1, 0, 0, this.lie * 1.35); else set(this.tumble, 0, 0, 0), this.tumble[3] = 1;
    const tq = this.tumble; set(hip, x[HX], 0.9257 + x[HY] + this.lift + (this.hipG - root.y) / K, x[HZ] - 0.0127);
    if (this.spin) hip[1] = Math.max(hip[1], 0.3);
    euler(R[0], x[HYAW], x[HLEAN], x[HSIDE]); qmul(R[0], tq, R[0]);
    euler(R[2], x[CYAW], x[CLEAN], x[CSIDE]); qmul(R[2], tq, R[2]); slerp(R[1], R[0], R[2], 0.5);
    // ankles in root space
    for (let i = 0; i < 2; i++) {
      const f = feet[i], an = P[i ? 19 : 15], fq = R[i ? 19 : 15], tqx = R[i ? 20 : 16], yaw = f.yaw - root.yaw; let pitch = f.pitch;
      const free = (!a.ground || this.legFree > 0.55 || (this.kick > 0.05 && i === 1)) && !this.fresh; let kx = 0;
      if (free) { // legs carried by the body
        const kk = this.kick; if (kk > 0.05 && i) { set(_a, 0.06, lerp(-0.42, 0.10, this.kickOut), lerp(-0.32, -0.84, this.kickOut)); for (let j = 0; j < 3; j++) _a[j] *= kk; _a[1] -= 0.85 * (1 - kk); axq(_t, 0, 1, 0, x[HYAW] * 0.2); rot(_a, _t, _a); mad(an, hip, _a, 1); an[0] += 0.08; pitch = -0.7 * kk; }
        else { const l = this.legFree, tuck = this.spin ? 1 : 0, up = this.airUp || 0; set(_a, f.side * lerp(0.13, 0.11, tuck), tuck ? -0.30 : lerp(-0.80, -0.62, sat(l)) + (i ? 0.16 : 0) + up * 0.05, tuck ? -0.20 + i * 0.06 : i ? -0.16 : 0.2); if (this.lie) set(_a, f.side * 0.2, -0.74 + i * 0.08, -0.1 - i * 0.1); rot(_a, tq, _a); mad(an, hip, _a, 1); pitch = tuck ? 0.5 : 0.35; }
        axq(fq, 0, 1, 0, f.side * -0.1); axq(_q1, 1, 0, 0, -pitch); qmul(fq, fq, _q1); qmul(fq, tq, fq); qset(tqx, fq);
        if (f.air0 === undefined || !f.free) { f.free = 1; f.bx = f.lx ?? an[0]; f.by = f.ly ?? an[1]; f.bz = f.lz ?? an[2]; f.bt = 0; } f.air0 = 1; f.bt = Math.min(1, f.bt + dt / 0.12); const e = smooth(f.bt); for (let j = 0; j < 3; j++) an[j] = lerp(j === 0 ? f.bx : j === 1 ? f.by : f.bz, an[j], e);
        f.wx = root.x + (an[0] * cy + an[2] * sy) * K; f.wz = root.z + (-an[0] * sy + an[2] * cy) * K; f.wy = root.y + (an[1] - 0.0745) * K;
      } else {
        f.free = 0; const wx = f.x - root.x, wz = f.z - root.z; set(_f, (wx * cy - wz * sy) / K, (f.y - root.y) / K, (wx * sy + wz * cy) / K); f.wx = f.x; f.wy = f.y; f.wz = f.z;
        const place = p => { axq(_t, 0, 1, 0, yaw); axq(_q1, 1, 0, 0, -p); const pz = p > 0 ? BALL : HEEL; set(_a, 0, 0.0745, -pz); rot(_a, _q1, _a); _a[2] += pz; rot(_a, _t, _a); mad(an, _f, _a, 1); qmul(fq, _t, _q1); };
        // p > 0 lifts the heel: a leg that is too short for its planted foot rolls onto the ball instead of sliding
        let p = pitch; place(p); rot(_h, R[0], sub(_h, JOINTS[i ? 17 : 13], JOINTS[0])); mad(_h, hip, _h, 1);
        for (let n = 0; n < 7 && f.plant && p < 1.15 && Math.hypot(an[0] - _h[0], an[1] - _h[1], an[2] - _h[2]) > LEG * 0.996; n++) { p += 0.16; place(p); }
        f.shown = p; if (p > 0) qset(tqx, _t); else qset(tqx, fq);
      }
      f.lx = an[0]; f.ly = an[1]; f.lz = an[2]; f.isFree = free;
    }
    // hips sink until planted feet are in reach; a foot that would pull them down far is let go in the next picture
    let sink = 0; for (let i = 0; i < 2; i++) { const f = feet[i]; f.need = 0; if (f.isFree) continue; const an = P[i ? 19 : 15]; rot(_h, R[0], sub(_h, JOINTS[i ? 17 : 13], JOINTS[0])); mad(_h, hip, _h, 1); const dx = an[0] - _h[0], dz = an[2] - _h[2], L = LEG * 0.997, y = an[1] + Math.sqrt(Math.max(L * L - dx * dx - dz * dz, 0)); f.need = Math.max(0, _h[1] - y); sink = Math.max(sink, f.plant ? f.need : Math.min(f.need, 0.3) * smooth((f.u - 0.35) / 0.6)); }
    sink = Math.min(sink, 0.3); this.sink = sink > this.sink ? Math.min(sink, this.sink + dt * 3.5) : sink + (this.sink - sink) * Math.exp(-dt * 12); hip[1] -= this.sink;
    for (let i = 0; i < 2; i++) { const b0 = i ? 17 : 13, an = P[b0 + 2], f = feet[i], s = f.side; rot(_h, R[0], sub(_h, JOINTS[b0], JOINTS[0])); mad(P[b0], hip, _h, 1);
      // knee forward and a little out, between the foot's and the hips' direction
      if (f.isFree) { set(_p, s * 0.18, 0.1, -1); rot(_p, R[0], _p); } else { const ky = (f.yaw - root.yaw) * 0.6 + x[HYAW] * 0.4 - s * (0.14 + this.wide); set(_p, -Math.sin(ky), 0.15, -Math.cos(ky)); }
      limb(P[b0], P[b0 + 1], an, _p, BL[i], R[b0], R[b0 + 1]); rot(_a, R[b0 + 2], sub(_a, JOINTS[b0 + 3], JOINTS[b0 + 2])); mad(P[b0 + 3], an, _a, 1); }
    // trunk
    const link = (c, p) => { rot(_a, R[p], sub(_a, JOINTS[c], JOINTS[p])); mad(P[c], P[p], _a, 1); };
    link(1, 0); link(2, 1); link(3, 2);
    { const d = clamp(x[LYAW] - x[CYAW], -1.15, 1.15), yaw = x[CYAW] + d; euler(R[4], yaw, -x[LPITCH] + 0.05, x[CSIDE] * 0.15); qmul(R[4], tq, R[4]); if (this.lie || this.spin) slerp(R[4], R[4], R[2], 0.5); slerp(R[3], R[2], R[4], 0.45); link(4, 3); }
    // weapon: first hand from the middle of the shoulders, turned with the tumble only
    rot(_c, R[2], sub(_c, MIDS, JOINTS[2])); mad(_c, P[2], _c, 1); set(this.wp, x[PX], x[PX + 1], x[PX + 2]); rot(this.wp, tq, this.wp); mad(this.wp, _c, this.wp, 1);
    for (let i = 0; i < 4; i++) this.wq[i] = x[WQ + i]; qnorm(this.wq); if (this.spin || this.lie) qmul(this.wq, tq, this.wq);
    const two = x[TWO] > 0.5 ? smooth((x[TWO] - 0.5) * 2.08) : 0, yari = this.weapon === 'yari'; this.two = two; rot(_d, this.wq, UP); let slide = yari ? HILT.yari : -HILT[this.weapon]; if (yari) slide += 0.0;
    for (let i = 0; i < 2; i++) { const b0 = i ? 9 : 5; rot(_a, R[2], sub(_a, JOINTS[b0], JOINTS[2])); mad(P[b0], P[2], _a, 1); rot(_a, R[2], sub(_a, JOINTS[b0 + 1], JOINTS[b0])); // collar bone goes a little with the hand
      if (i) cp(_b, this.wp); else { mad(_b, this.wp, _d, slide); this.freeHand(_a2, tq); for (let j = 0; j < 3; j++) _b[j] = lerp(_a2[j], _b[j], two); }
      const l0 = len(_a); norm(_a); sub(_b, _b, P[b0]); mad(_b, _a, _b, 0.32); norm(_b); rot(_a2, R[2], CLAV0[i]); arc(_t, norm(_a2), _b, 0.62); qmul(R[b0], _t, R[2]); rot(_a, R[b0], sub(_a, JOINTS[b0 + 1], JOINTS[b0])); mad(P[b0 + 1], P[b0], _a, 1); }
    // keep the weapon where both hands can hold it
    for (let n = 0; n < 3; n++) {
      this.hand(1, this.wp, _d, tq); let e = this.over(1); if (e > 0) mad(this.wp, this.wp, _dir, -e);
      if (two > 0) { mad(_b, this.wp, _d, slide); this.hand(0, _b, _d, tq); e = this.over(0); if (e > 0) { const s0 = slide; if (yari) slide = clamp(slide - e * 1.4, 0.2, 0.7); if (!yari || slide === s0 || n === 2) mad(this.wp, this.wp, _dir, -e * two); } }
    }
    this.hand(1, this.wp, _d, tq); this.arm(1, tq);
    mad(_b, this.wp, _d, slide); this.freeHand(_a2, tq); set(_e, x[LA], x[LA + 1], x[LA + 2]); norm(_e); rot(_e, tq, _e);
    if (this.sayaK > 0.001) { rot(_m, R[0], SAYA_D); for (let j = 0; j < 3; j++) _e[j] = lerp(_e[j], _m[j], this.sayaK); } // left fist holds the mouth of the scabbard
    for (let j = 0; j < 3; j++) { _b[j] = lerp(_a2[j], _b[j], two); _e[j] = lerp(_e[j], _d[j], two); } norm(_e); this.hand(0, _b, _e, tq); { const e = this.over(0); if (e > 0 && two < 1) { mad(_b, _b, _dir, -e); this.hand(0, _b, _e, tq); } } this.arm(0, tq);
    // measured, not assumed: distance of each fist's middle from the hilt
    for (let i = 0; i < 2; i++) { rot(_a, R[i ? 12 : 8], FIST[i]); mad(_a, P[i ? 12 : 8], _a, 1); sub(_a, _a, this.wp); mad(_a, _a, _d, -dot(_a, _d) * (i ? 0 : 1)); this.gap[i] = i || two === 1 ? len(_a) * K : 0; }
    this.slide = slide;
    if (this.spin || this.lie) { // rolling or lying: the lowest part of the body touches the floor, whatever it is
      let lo = 9; for (let i = 0; i < P.length; i++) lo = Math.min(lo, P[i][1] - (i === 0 ? 0.13 : i === 2 || i === 1 ? 0.15 : i === 4 ? 0.13 : 0.06)); const dy = ((this.hipG - root.y) / K - lo) * smooth(Math.max(this.lie, this.legFree) * 3); for (let i = 0; i < P.length; i++) P[i][1] += dy; this.wp[1] += dy; }
  }
  freeHand(o, tq) { const x = this.x, k = this.sayaK; set(o, x[LX], x[LX + 1], x[LX + 2]); rot(o, tq, o); mad(o, _c, o, 1); if (k > 0.001) { rot(_m, this.Q[0], SAYA_P); mad(_m, this.P[0], _m, 1); for (let j = 0; j < 3; j++) o[j] = lerp(o[j], _m[j], k); } return o; }
  /** Rotation of a fist round an axis, back of the hand following the forearm; gives the wrist. */
  hand(i, at, axis) {
    const h = i ? 12 : 8, sh = this.P[h - 2], el = this.elb[i], q = this.Q[h]; sub(_u, at, len(el) ? el : sh); norm(_u); // forearm direction from the last elbow
    frame(_q1, axis, _u); qmul(q, _q1, FQ[i]); rot(_n, q, FD[i]); const c = clamp(dot(_n, _u), -1, 1), ang = Math.acos(c), tilt = clamp(ang - 0.42, 0, 0.8); // the hilt lies across the palm
    if (tilt > 0.001) { cross(_m, _n, _u); norm(_m); axq(_q2, _m[0], _m[1], _m[2], tilt); qmul(q, _q2, q); }
    rot(_m, q, FIST[i]); mad(this.P[h], at, _m, -1);
  }
  over(i) { const h = i ? 12 : 8; sub(_dir, this.P[h], this.P[h - 2]); const l = len(_dir); norm(_dir); return l - ARM * 0.985; }
  arm(i) {
    const b0 = i ? 10 : 6, s = i ? 1 : -1, sh = this.P[b0], h = this.P[b0 + 2], up = smooth((h[1] - sh[1] + 0.1) / 0.35), R = this.Q; set(_p, s * lerp(0.62, 0.95, up), lerp(-0.8, -0.25, up), lerp(0.35, -0.25, up)); rot(_p, R[2], _p);
    limb(sh, this.P[b0 + 1], h, _p, BA[i], R[b0], R[b0 + 1]); cp(this.elb[i], this.P[b0 + 1]);
    // half of the turn of the hand happens in the forearm
    const q = R[b0 + 1]; sub(_a, h, this.P[b0 + 1]); norm(_a); qinv(_q1, q); qmul(_q1, R[b0 + 2], _q1); const d = _q1[0] * _a[0] + _q1[1] * _a[1] + _q1[2] * _a[2]; let tw = 2 * Math.atan2(d, _q1[3]); tw = wrap(tw); axq(_q2, _a[0], _a[1], _a[2], clamp(tw, -2.2, 2.2) * 0.5); qmul(q, _q2, q);
  }
}
const SWING = u => lerp(u, smooth(u), 0.65);
let _gx = 0, _gz = 0;
const _o = { P: V(), q: Q(), b: [0, 0, 0, 0, 0, 0] }, _l = V(), _la = V(), _t = Q(), _a = V(), _a2 = V(), _b = V(), _c = V(), _d = V(), _e = V(), _f = V(), _h = V(), _p = V(), _u = V(), _n = V(), _m = V(), _dir = V(), UP = [0, 1, 0];
const MIDS = [0, 1.3883, -0.0151], REST = [-0.1, 0.03, 0.11, -0.04], KNEEL = [-0.12, 0.34, 0.13, -0.3], LUNGE_R = [-0.13, 0.38, 0.12, -0.36], LUNGE_L = [-0.13, -0.36, 0.14, 0.38];
const SAYA_P = [-0.185, 0.02, -0.17], SAYA_D = norm([0.10, 0.30, -0.94]);
const CARRY = {
  katana: [key([0.27, -0.50, -0.09], [0.10, -0.62, -0.78], [0, -0.78, 0.62], []), key([0.29, -0.47, 0.02], [0.22, -0.52, 0.80], [0.1, -0.8, -0.5], []), key([0.2, -0.3, -0.2], [0.75, 0.2, 0.55], [0.5, -0.5, -0.6], []), key([0.2, -0.5, -0.2], [0.35, -0.72, -0.6], [0, -0.6, 0.7], [])],
  yari: [key([0.25, -0.30, -0.16], [0.10, 0.96, -0.22], [0, 0, -1], []), key([0.27, -0.42, -0.02], [0.02, 0.42, -0.9], [0, -1, 0], [])],
  stars: [key([0.23, -0.5, -0.06], [0, 0.1, -1], [0, -1, 0], []), key([0.24, -0.38, 0.16], [0.05, 0, -1], [0, -1, 0], [])],
  nodachi: [key([0.21, -0.26, -0.25], [0.06, 0.50, 0.86], [0, 0.86, -0.5], []), key([0.21, -0.26, -0.25], [0.06, 0.50, 0.86], [0, 0.86, -0.5], [])],
};
const RUNFIGHT = { katana: key([0.21, -0.24, -0.2], [0.18, 0.80, 0.55], [0, 0.3, -1], [-0.05, -0.25, 0.1, 0, 0, 0]), nodachi: key([0.22, -0.3, -0.18], [0.42, 0.25, 0.87], [0.3, -0.8, 0], [-0.1, -0.35, 0.16, 0, 0, 0]) };
const BLOCK = { katana: key([0.17, -0.06, -0.36], [-0.80, 0.46, -0.38], [0, 0.3, -1], [0.05, -0.12, 0.02, 0, 0.13, 0.03]), yari: key([0.27, -0.28, -0.22], [-0.70, 0.70, -0.14], [0, 0, -1], [-0.2, -0.3, 0.05, 0, 0.14, 0.02]), stars: key([0.12, -0.05, -0.27], [-0.5, 0.85, 0], [0, 0, -1], [-0.2, -0.2, 0.25, 0, 0.2, 0.02]), nodachi: key([0.18, -0.08, -0.34], [-0.72, 0.60, -0.34], [0, 0.2, -1], [0.05, -0.1, 0.03, 0, 0.1, 0.03]) };
const PARRY = { katana: key([0.06, -0.05, -0.46], [-0.42, 0.70, -0.58], [-0.6, 0.2, -0.75], [0.2, 0.22, 0.12, -0.02, 0.12, -0.07]) };
PARRY.nodachi = PARRY.katana;
const PLANTED = { nodachi: key([0.06, -0.21, -0.34], [0, -1, -0.04], [0, 0, -1], []), katana: key([0.10, -0.12, -0.3], [0, -1, -0.12], [0, -0.1, -1], []) };
const INTRO = key([0.24, 0.10, -0.26], [0.25, 0.92, -0.3], [0, 0.2, -1], []);
const FIST = [0, 1].map(i => sub(V(), i ? GRIP.c : mir(GRIP.c), JOINTS[i ? 12 : 8])), FD = [0, 1].map(i => norm(i ? [...GRIP.f] : mir(GRIP.f))), FQ = [0, 1].map(i => qinv(Q(), frame(Q(), i ? GRIP.axis : mir(GRIP.axis), FD[i])));
const CLAV0 = [0, 1].map(i => { const b = i ? 9 : 5, a = norm(sub(V(), JOINTS[b + 1], JOINTS[b])), h = sub(V(), [(i ? 1 : -1) * 0.16, 1.05, -0.28], JOINTS[b]); return norm(mad(V(), a, h, 0.32)); }); // where the shoulder points at rest
const lengths = (a, b, c, pole) => { const n = cross(V(), pole, sub(V(), JOINTS[c], JOINTS[a])); norm(n); return { l1: seg(a, b), l2: seg(b, c), q1: qinv(Q(), frame(Q(), sub(V(), JOINTS[b], JOINTS[a]), n)), q2: qinv(Q(), frame(Q(), sub(V(), JOINTS[c], JOINTS[b]), n)) }; };
const elbowPole = i => { const b = i ? 10 : 6, m = V(); for (let j = 0; j < 3; j++) m[j] = JOINTS[b + 1][j] - (JOINTS[b][j] + JOINTS[b + 2][j]) / 2; return m; };
const BL = [lengths(13, 14, 15, [0, 0, -1]), lengths(17, 18, 19, [0, 0, -1])], BA = [lengths(6, 7, 8, elbowPole(0)), lengths(10, 11, 12, elbowPole(1))], ARM = BA[0].l1 + BA[0].l2;
/** Shortest turn from a to b, a share of it. */
function arc(o, a, b, share) { cross(_m, a, b); const s = len(_m), an = Math.atan2(s, dot(a, b)); if (s < 1e-6) return qset(o, [0, 0, 0, 1]); norm(_m); return axq(o, _m[0], _m[1], _m[2], an * share); }
const _la1 = V(), _lb = V(), _lc = V(), _ln = V();
/** Two bones by the law of cosines: middle joint towards the pole, rotations of both bones. */
function limb(A, M, E, pole, L, q1, q2) {
  sub(_la1, E, A); let d = len(_la1); norm(_la1); d = clamp(d, Math.abs(L.l1 - L.l2) + 1e-3, L.l1 + L.l2 - 1e-5); mad(E, A, _la1, d); // the end is where the bones really reach
  const c = clamp((L.l1 * L.l1 + d * d - L.l2 * L.l2) / (2 * L.l1 * d), -1, 1), s = Math.sqrt(1 - c * c);
  mad(_lb, pole, _la1, -dot(pole, _la1)); norm(_lb); mad(M, A, _la1, L.l1 * c); mad(M, M, _lb, L.l1 * s); cross(_ln, _lb, _la1);
  sub(_lc, M, A); frame(q1, _lc, _ln); qmul(q1, q1, L.q1); sub(_lc, E, M); frame(q2, _lc, _ln); qmul(q2, q2, L.q2);
}
