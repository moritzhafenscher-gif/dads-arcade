// Girder Climb: the only file that knows where the way runs. No three.js, so it works in node too.
// The way winds to the LEFT around a square steel tower. s = metres walked, t = metres to the right of the middle (t < 0 = towards the tower).
// One side = a straight ramp of 17 m and a flat quarter bend on a corner deck. Four sides = one lap. Places here are relative to the middle of the tower.
export const L = 17, RC = 3.4, ARC = RC * Math.PI / 2, SIDE = L + ARC, LAP = 4 * SIDE, HALF = L / 2 + RC, HW = 1.7, WALK = 1.42, BASE = 0.6;
export const JUMP = 6.5, G = 15, RUN = 5.6;
// what lies on a side. u = metres from the start of its ramp. rise m | gap [u0, u1] | belt [u0, u1, m/s, positive = with you] | lift { u0, u1, travel 's'|'y', secs }
const S = (rise = 2, x = {}) => ({ rise, ...x });
export const STAGES = [
  { name: 'Building Site', tip: 'Jump the tires, or step out of their way', pace: 2.9, speed: 6.0, prize: 6000,
    sides: [S(0.8), S(), S(), S(), S(), S(), S(), S()], ladders: [[2, 12]], hammers: [[5, 5]], sparks: [], balls: [[3, 9], [7, 8]], drop: 11 },
  { name: 'Conveyor Hall', tip: 'Belts push you along, or back', pace: 2.7, speed: 6.4, prize: 6500,
    sides: [S(0.4), S(2, { belt: [2, 15, -2.4] }), S(2, { belt: [3, 14, 2.6] }), S(), S(2, { belt: [2, 15, -2.8] }), S(2, { gap: [7, 9.6] }), S(2, { belt: [2, 15, -2.4] }), S()], ladders: [[3, 4]], hammers: [[3, 12]], sparks: [], balls: [[0, 11], [7, 10]], drop: 10 },
  { name: 'Spark Tower', tip: 'Jump over the sparks. The hammer does not help here', pace: 2.8, speed: 6.6, prize: 7000,
    sides: [S(0.4), S(2, { gap: [7, 9.8] }), S(), S(), S(2, { gap: [4, 6.6] }), S(), S(2, { gap: [9, 12] }), S()], ladders: [[1, 13]], hammers: [[5, 13]], sparks: [[2, 2, 15, 3.4], [3, 2, 15, 4.2], [5, 2, 11, 3.6], [7, 3, 15, 4.4]], balls: [[0, 11], [6, 4.5]], drop: 9 },
  { name: 'The Lifts', tip: 'Wait for the platform, then jump', pace: 3.2, speed: 6.6, prize: 8000,
    sides: [S(0.4), S(2, { lift: { u0: 4, u1: 13, axis: 's', secs: 5.5 } }), S(), S(2, { lift: { u0: 5, u1: 12, axis: 'y', secs: 5 } }), S(2, { gap: [6, 9] }), S(2, { lift: { u0: 3, u1: 14, axis: 's', secs: 6 } }), S(2, { belt: [2, 15, -2.6] }), S()], ladders: [[2, 5]], hammers: [[4, 2]], sparks: [[4, 10.5, 15.5, 3]], balls: [[0, 11], [2, 11], [7, 9]], drop: 9 },
  { name: 'Robot Lair', tip: 'Collect all eight bolts that hold his platform', pace: 2.3, speed: 7.0, prize: 9000,
    sides: [S(0.4), S(2, { belt: [2, 15, -2.8] }), S(2, { gap: [7, 10] }), S(2)], ladders: [], hammers: [[1, 1], [3, 3]], sparks: [[3, 5, 15, 4.4]], balls: [[0, 7], [0, 12.5]], drop: 7, ring: true },
];
export const SIDES = [], LADDERS = [], HAMMERS = [], SPARKS = [], GEMS = [], BALLS = [];
{
  let y = BASE, i = 0;
  const add = (o, stage) => { const q = { ...o, i, stage, s0: i * SIDE, y0: y, y1: y + o.rise }; if (q.belt) q.belt = { s0: q.s0 + q.belt[0], s1: q.s0 + q.belt[1], v: q.belt[2] }; if (q.gap) q.gap = { s0: q.s0 + q.gap[0], s1: q.s0 + q.gap[1] }; if (q.lift) q.gap = { s0: q.s0 + q.lift.u0, s1: q.s0 + q.lift.u1 }; SIDES.push(q); y = q.y1; i++; return q; };
  STAGES.forEach((st, k) => {
    st.index = k; st.i0 = i; st.s0 = i * SIDE; st.sides.forEach(o => add(o, k)); st.i1 = i; st.s1 = i * SIDE;
    for (const [a, u] of st.ladders) { const s = (st.i0 + a) * SIDE + u; LADDERS.push({ s, top: s + LAP, stage: k }); }
    for (const [a, u] of st.hammers) HAMMERS.push({ s: (st.i0 + a) * SIDE + u, t: 0.5, stage: k });
    for (const [a, u0, u1, v] of st.sparks) SPARKS.push({ a: (st.i0 + a) * SIDE + u0, b: (st.i0 + a) * SIDE + u1, v, stage: k });
    for (const [a, u] of st.balls) BALLS.push({ s: (st.i0 + a) * SIDE + u, stage: k, secs: 3.5 - k * .15, ph: BALLS.length * 1.7 });
    if (st.ring) { st.ring0 = i * SIDE; for (let n = 0; n < 4; n++) add(S(0, { ring: true }), k); st.ring1 = i * SIDE; }
    // golden nuts on the long way, in threes: more points than the ladder saves time
    for (let a = 1; a < st.sides.length; a += 1) { const q = SIDES[st.i0 + a], lane = [-.9, 0, .9][(a * 7 + k) % 3]; for (let n = 0; n < 3; n++) { const s = q.s0 + 5 + n * 2.2; if (q.gap && s > q.gap.s0 - 1.2 && s < q.gap.s1 + 1.2) continue; GEMS.push({ s, t: lane, stage: k }); } }
  });
}
export const RING = { s0: STAGES.at(-1).ring0, s1: STAGES.at(-1).ring1 }, LENGTH = SIDES.length * SIDE, TOP = SIDES.at(-1).y1;
export const BOLTS = Array.from({ length: 8 }, (_, n) => ({ s: RING.s0 + (Math.floor(n / 2) + (n % 2 ? .72 : .18)) * SIDE, t: n % 2 ? .7 : -.7 }));
export const sideAt = s => SIDES[Math.max(0, Math.min(SIDES.length - 1, Math.floor(s / SIDE + 1e-9)))];
const lim = (v, a, b) => v < a ? a : v > b ? b : v, smooth = u => u * u * (3 - 2 * u);
/** Height of the deck, gaps ignored. */
export function rampY(s) { const q = sideAt(s), u = lim((s - q.s0) / L, 0, 1); return q.y0 + q.rise * u; }
export const slopeAt = s => { const q = sideAt(s); return s - q.s0 < L ? q.rise / L : 0; };
/** Is there deck at s? */
export function solid(s) { const g = sideAt(s).gap; return !(g && s > g.s0 && s < g.s1); }
/** World frame at s: heading 0 looks to -z, grows to the left. k = curvature (1 / radius) of the middle line. */
export function at(s, t = 0, o = {}) {
  const i = Math.floor(s / SIDE), u = s - i * SIDE, q = ((i % 4) + 4) % 4, turn = Math.max(0, u - L) / RC, h0 = q * Math.PI / 2, h = h0 + turn;
  // in the frame of this side: it starts at (HALF, +L/2) and runs to -z
  let x = HALF, z = L / 2 - Math.min(u, L); if (turn > 0) { x = HALF - RC + RC * Math.cos(turn); z = -L / 2 - RC * Math.sin(turn); }
  const c0 = Math.cos(h0), s0 = Math.sin(h0), c = Math.cos(h), n = Math.sin(h);
  o.x = x * c0 + z * s0 + c * t; o.z = -x * s0 + z * c0 - n * t; o.heading = h % (2 * Math.PI); o.fx = -n; o.fz = -c; o.rx = c; o.rz = -n; o.k = turn > 0 ? 1 / RC : 0; o.y = rampY(s); return o;
}
/** Free height over the deck, up to the steel of the next lap. */
export const over = s => s + LAP < LENGTH ? rampY(s + LAP) - rampY(s) - 1.15 : 9;
for (const b of BALLS) b.chain = Math.min(5.5, over(b.s) - .95);
/** The wrecking ball of a place: t across the way, y of its middle over the deck. */
export const BALL = { r: .5, open: 1.15 }, ballAt = (b, time, o = {}) => { const t = 2.9 * Math.sin(time / b.secs * 2 * Math.PI + b.ph); o.t = t; o.y = .84 + b.chain - Math.sqrt(b.chain ** 2 - t * t); return o; };
/** The moving platform of a side: place along s, height over the deck line, and how fast it moves. */
export function lift(q, time, o = {}) {
  const l = q.lift, len = 2.6, a = time / l.secs * 2 * Math.PI, c = Math.cos(a), w = lim(c * 1.25, -1, 1), dw = Math.abs(c * 1.25) < 1 ? -Math.sin(a) * 1.25 * 2 * Math.PI / l.secs : 0, mid = (q.gap.s0 + q.gap.s1) / 2, reach = (q.gap.s1 - q.gap.s0 - len) / 2 - .35;
  o.len = len; if (l.axis === 's') { o.s = mid + reach * w; o.v = reach * dw; o.y = rampY(o.s); o.vy = 0; } else { o.s = mid; o.v = 0; o.y = rampY(mid) + 1.05 * w; o.vy = 1.05 * dw; } return o;
}
