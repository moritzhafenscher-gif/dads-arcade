// The slow work of the forest, away from the page. Jobs: 'trees' = grow the models, then plant them; 'leaves' = unpack the leaf pictures.
import { growTree, MODELS } from './forest-trees.js';
import { plant } from './forest-places.js';
async function pixels(url) { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); return g.getImageData(0, 0, b.width, b.height); }
/** Mip levels that keep, in each of the 16 tiles, the share of texels that pass the alpha test. Otherwise trees get thin with distance. */
function mips(rgb, mask) {
  let n = mask.width, px = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { px[4 * i] = rgb.data[4 * i]; px[4 * i + 1] = rgb.data[4 * i + 1]; px[4 * i + 2] = rgb.data[4 * i + 2]; px[4 * i + 3] = mask.data[4 * i + 1]; }
  const share = (p, n, T, s) => { const t = n / 4, x0 = T % 4 * t, y0 = (T >> 2) * t; let c = 0; for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) if (p[((y0 + y) * n + x0 + x) * 4 + 3] * s > 127) c++; return c / (t * t); };
  const goal = Array.from({ length: 16 }, (_, T) => share(px, n, T, 1)), out = [{ data: px, width: n, height: n }]; let soft = Float32Array.from({ length: n * n }, (_, i) => px[4 * i + 3]);
  while (n > 1) {
    const m = n >> 1, q = new Uint8Array(m * m * 4), sa = new Float32Array(m * m);
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) {
      const a = (2 * y * n + 2 * x), I = [a, a + 1, a + n, a + n + 1]; let w = 0, r = 0, g = 0, b = 0, al = 0; for (const i of I) { const k = soft[i] + 1; al += soft[i]; w += k; r += px[4 * i] ** 2 * k; g += px[4 * i + 1] ** 2 * k; b += px[4 * i + 2] ** 2 * k; }
      const o = (y * m + x) * 4; q[o] = Math.sqrt(r / w); q[o + 1] = Math.sqrt(g / w); q[o + 2] = Math.sqrt(b / w); sa[y * m + x] = al / 4; q[o + 3] = al / 4;
    }
    if (m >= 16) for (let T = 0; T < 16; T++) { let lo = .5, hi = 4; for (let k = 0; k < 8; k++) { const s = (lo + hi) / 2; if (share(q, m, T, s) < goal[T]) lo = s; else hi = s; } const t = m / 4, s = (lo + hi) / 2; for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) { const o = (((T >> 2) * t + y) * m + T % 4 * t + x) * 4 + 3; q[o] = Math.min(255, q[o] * s); } }
    out.push({ data: q, width: m, height: m }); px = q; soft = sa; n = m;
  }
  return out;
}
self.onmessage = async e => {
  try {
    if (e.data.job === 'leaves') {
      const u = f => new URL('../assets/forest/' + f, import.meta.url), [c, m, n] = await Promise.all([pixels(u('leaf.webp')), pixels(u('leaf-mask.webp')), pixels(u('leaf-normal.webp'))]); let L = mips(c, m); if (e.data.small) L = L.slice(1);
      const N = new Uint8Array(n.data.buffer); postMessage({ leaves: L, normal: { data: N, width: n.width, height: n.height } }, [...L.map(l => l.data.buffer), N.buffer]);
    } else {
      const meta = []; for (let i = 0; i < MODELS; i++) { const t = growTree(i); meta.push({ radius: t.radius, top: t.top, bottom: t.bottom }); postMessage({ tree: i, ...t }, t.lods.flatMap(l => Object.values(l).map(a => a.buffer))); }
      const p = await plant(meta, e.data.want); postMessage({ places: p }, [p.A.buffer, p.B.buffer, p.start.buffer, p.yr.buffer]);
    }
  } catch (err) { postMessage({ error: String(err && err.stack || err) }); }
};
