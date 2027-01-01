// Works out for the whole land, once: the way the ground faces, the shade that mountains throw (the sun stands still),
// how much sky every place sees, and the lowest and highest ground per 80 m block.
import { DATA, MAPS, CX, CZ, LAKE_Y } from './land-height.js';
const post = (m, t) => self.postMessage(m, t), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
self.onmessage = ({ data }) => shade(data);

function shade({ maps, bases, sun }) {
  const H = maps.map((q, m) => { const h = new Float32Array(q.length), s = MAPS[m].step, b = bases[m]; for (let i = 0; i < h.length; i++) h[i] = b + s * q[i]; return h; });
  const tops = []; // height below which a point lies in shade
  const bil = (a, n, f, g) => { f = clamp(f, 0, n - 1.001); g = clamp(g, 0, n - 1.001); const i = f | 0, j = g | 0, u = f - i, v = g - j, k = j * n + i; return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + n] * (1 - u) + a[k + n + 1] * u) * v; };
  for (let m = 2; m >= 0; m--) {
    const { n, cell } = MAPS[m], h = H[m], S = tops[m] = new Float32Array(n * n).fill(-1e4), kx = sun[0] / sun[2], fall = cell / Math.abs(sun[2]) * sun[1]; // one row towards the sun: -1 in z, -kx in x
    const big = m < 2 ? MAPS[m + 1] : null, outer = (i, j) => big ? bil(tops[m + 1], big.n, (i - n / 2) * cell / big.cell + big.n / 2, (j - n / 2) * cell / big.cell + big.n / 2) : -1e4;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const f = i - kx, k = j * n + i; if (!j || f < 0) { S[k] = outer(i, j); continue; }
      const a = f | 0, u = f - a, p = k - n - i + a, q = u > 0 && a < n - 1 ? p + 1 : p, x = S[p] > h[p] ? S[p] : h[p], y = S[q] > h[q] ? S[q] : h[q]; S[k] = x * (1 - u) + y * u - fall;
    }
    // sky: how much higher the ground around is, on five scales
    const occ = new Float32Array(n * n); let L = h, ln = n;
    for (let l = 1; l <= 5; l++) { const nn = ln >> 1, N = new Float32Array(nn * nn); for (let j = 0; j < nn; j++) for (let i = 0; i < nn; i++) { const k = 2 * j * ln + 2 * i; N[j * nn + i] = (L[k] + L[k + 1] + L[k + ln] + L[k + ln + 1]) / 4; } L = N; ln = nn;
      const s = 1 / (1 << l), w = .9 / (cell * (1 << l)); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const d = bil(L, ln, (i + .5) * s - .5, (j + .5) * s - .5) - h[j * n + i]; if (d > 0) occ[j * n + i] += d * w; } }
    const out = new Uint8Array(n * n * 4), soft = m ? cell * .35 : 1.1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, i0 = i ? k - 1 : k, i1 = i < n - 1 ? k + 1 : k, j0 = j ? k - n : k, j1 = j < n - 1 ? k + n : k, gx = (h[i1] - h[i0]) / ((i1 - i0) * cell), gz = (h[j1] - h[j0]) / ((j1 - j0) / n * cell), l = 1 / Math.sqrt(gx * gx + gz * gz + 1);
      const v = clamp((h[k] - S[k]) / (2 * soft) + .62, 0, 1), o = 4 * k; out[o] = 127.5 - gx * l * 127.5; out[o + 1] = 127.5 - gz * l * 127.5; out[o + 2] = v * v * (3 - 2 * v) * 255; out[o + 3] = 255 / (1 + .75 * occ[k]);
    }
    post({ shade: m, data: out }, [out.buffer]);
  }
  // lowest and highest ground per 80 m block of the drawn square, 320 x 320
  const B = 320, lo = new Float32Array(B * B).fill(1e9), hi = new Float32Array(B * B).fill(-1e9);
  for (let m = 2; m >= 0; m--) { const { n, cell } = MAPS[m], h = H[m], half = [1840, 5500, 1e9][m]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i - n / 2) * cell, z = (j - n / 2) * cell; if (m < 2 && (Math.abs(x) > half + 200 || Math.abs(z) > half + 200)) continue; const v = h[j * n + i];
    for (let q = 0; q < 4; q++) { const a = clamp((x + 12800 + (q & 1 ? cell : -cell)) / 80 | 0, 0, B - 1), b = clamp((z + 12800 + (q & 2 ? cell : -cell)) / 80 | 0, 0, B - 1), k = b * B + a; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } } }
  for (let k = 0; k < lo.length; k++) if (lo[k] > hi[k]) { lo[k] = -120; hi[k] = 1300; } // outside the far map
  const n = 512, low = new Float32Array(n * n), h = H[0], box = [1e9, 1e9, -1e9, -1e9]; // small height picture for reflections in the lake
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let v = -1e9; for (let q = 0; q < 16; q++) v = Math.max(v, h[(4 * j + (q >> 2)) * 2048 + 4 * i + (q & 3)]); low[j * n + i] = v; }
  for (let j = 0; j < 2048; j++) for (let i = 0; i < 2048; i++) if (h[j * 2048 + i] < LAKE_Y) { const x = CX + (i - 1024) * 2, z = CZ + (j - 1024) * 2; if (x < box[0]) box[0] = x; if (z < box[1]) box[1] = z; if (x > box[2]) box[2] = x; if (z > box[3]) box[3] = z; }
  post({ done: true, lo, hi, low, box }, [lo.buffer, hi.buffer, low.buffer]);
}
