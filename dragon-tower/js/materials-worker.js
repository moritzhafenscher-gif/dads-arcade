// Unpacks one kind of material off the page: two webp files in, two pictures with all their small copies (mips) out.
// c.webp = colour. n.webp = four grey pictures [normal x | normal y] over [roughness | height] -> R G B A.
const dec = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); };
const px = (b, x, y, w, h) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, x, y, w, h, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const SRGB = new Uint8Array(4097).map((_, i) => { const c = i / 4096; return 255 * (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055) + .5; });
// colour is averaged as light; what a normal loses in the average comes back as roughness, so far stone does not glitter
function halve(a, s, normal) {
  const h = s >> 1, o = new Uint8Array(h * h * 4);
  for (let y = 0, q = 0; y < h; y++) for (let x = 0; x < h; x++, q += 4) {
    const i = (y * 2 * s + x * 2) * 4, j = i + 4, k = i + s * 4, l = k + 4;
    if (!normal) { for (let c = 0; c < 3; c++) o[q + c] = SRGB[(LIN[a[i + c]] + LIN[a[j + c]] + LIN[a[k + c]] + LIN[a[l + c]]) * 1024 | 0]; o[q + 3] = 255; continue; }
    let v = 0; for (let c = 0; c < 2; c++) { const m = (a[i + c] + a[j + c] + a[k + c] + a[l + c]) / 4; o[q + c] = m + .5; v += ((a[i + c] - m) ** 2 + (a[j + c] - m) ** 2 + (a[k + c] - m) ** 2 + (a[l + c] - m) ** 2) / 4; }
    const r = (a[i + 2] + a[j + 2] + a[k + 2] + a[l + 2]) / 1020; o[q + 2] = 255 * Math.min(1, (r ** 4 + Math.min(.25, v / 16256)) ** .25) + .5; o[q + 3] = (a[i + 3] + a[j + 3] + a[k + 3] + a[l + 3]) / 4 + .5;
  }
  return o;
}
function chain(a, s, normal, skip) { const m = []; while (true) { if (skip-- <= 0 || s <= 4) m.push({ data: a, width: s, height: s }); if (s === 1) return m; a = halve(a, s, normal); s >>= 1; } }
const merge = (b, x, y, s) => { const d = px(b, x, y, s * 2, s * 2), o = new Uint8Array(s * s * 4), w = s * 2; for (let j = 0, q = 0; j < s; j++) for (let i = 0; i < s; i++, q += 4) { const p = (j * w + i) * 4, r = p + s * w * 4; o[q] = d[p]; o[q + 1] = d[p + s * 4]; o[q + 2] = d[r]; o[q + 3] = d[r + s * 4]; } return o; };
onmessage = async ({ data: { id, c, n, sheet, skip } }) => {
  try {
    const [bc, bn] = await Promise.all([dec(c), dec(n)]), out = [], N = sheet || 1, s = bc.width / N;
    for (let k = 0; k < N * N; k++) { const x = k % N * s, y = (k / N | 0) * s; out.push({ c: chain(new Uint8Array(px(bc, x, y, s, s).buffer), s, false, skip), n: chain(merge(bn, x * 2, y * 2, s), s, true, skip) }); }
    postMessage({ id, out }, out.flatMap(o => [...o.c, ...o.n].map(m => m.data.buffer)));
  } catch (e) { postMessage({ id, error: String(e) }); }
};
