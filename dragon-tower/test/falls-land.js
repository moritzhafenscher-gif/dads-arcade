// A plain hillside for the tests of falls.js, so that they do not depend on the real land (same interface as js/land-height.js).
import { N, X, Z, Y, HW } from '../js/route.js';
const Z0 = -526, M = 600, tx = new Float32Array(M), ty = new Float32Array(M), tw = new Float32Array(M);
for (let i = 0, k = N - 1; i < M; i++) { const z = Z0 + i; while (k > 0 && Z[k - 1] <= z) k--; tx[i] = X[k]; ty[i] = Y[k]; tw[i] = HW[k]; }
export async function loadLand() {}
export function landHeight(x, z) {
  const f = Math.min(M - 1.001, Math.max(0, z - Z0)), i = f | 0, u = f - i, end = Math.max(0, z, Z0 - 16 - z), cx = tx[i] + (tx[i + 1] - tx[i]) * u, y = ty[i] + (ty[i + 1] - ty[i]) * u, w = Math.max(tw[i], tw[i + 1]) + 3;
  const e = Math.hypot(Math.max(0, Math.abs(x - cx) - w), Math.max(0, end - 12)), d = e * e / (e + 4);
  return y - 5 - d * 0.42 + Math.sin(x * 0.045 + z * 0.02) * Math.sin(z * 0.038) * Math.min(9, d * 0.12);
}
