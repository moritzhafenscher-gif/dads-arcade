import * as R from '../js/route.js';
let worst = 0, wy = 0; const r = R.rng(1);
for (let i = 0; i < 2000; i++) { const s = r() * R.LENGTH, hw = R.halfWidth(s), t = (r() * 2 - 1) * hw * 0.98, a = R.at(s, t), l = R.locate(a.x, a.z); worst = Math.max(worst, Math.abs(l.s - s), Math.abs(l.t - t)); if (Math.abs(l.s - s) < 1e-3) wy = Math.max(wy, Math.abs(l.y - a.y)); }
// no two far parts of the path come close to each other
let near = 1e9; for (let i = 0; i < R.N; i += 4) for (let j = i + 240; j < R.N; j += 4) near = Math.min(near, Math.hypot(R.X[i] - R.X[j], R.Z[i] - R.Z[j]));
const st = R.STEPS.map((q, i) => q.y - (i && R.STEPS[i - 1].piece === q.piece ? R.STEPS[i - 1].y : R.PIECES[q.piece].y0));
console.log({ length: R.LENGTH, top: R.PIECES.at(-1).y1, end: [R.X[R.N - 1], R.Z[R.N - 1]], locateError: worst, heightError: wy, nearest: near, steps: st.length, stepMin: Math.min(...st), stepMax: Math.max(...st) });
if (worst > 0.02 || near < 40 || Math.min(...st) < 0.17 || Math.max(...st) > 0.23) { console.error('FAIL'); process.exit(1); }
