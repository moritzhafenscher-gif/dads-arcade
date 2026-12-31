# python3 tools/forest-pack.py (after forest-atlas.py): fills the colour under the transparent parts, writes the three leaf pictures and the bark strips.
import numpy as np, os, sys
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'forest')
z = np.load('/tmp/fo/r.npz'); c = z['col'].astype('f4'); n = z['nor'].astype('f4'); a = np.clip(c[..., 3], 0, 1)
srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.clip(x, 0, 1) ** (1 / 2.4) - .055)
def fill(p, a): # push-pull on premultiplied colour, tile by tile so that kinds do not mix
    out = np.empty_like(p)
    for i in range(16):
        s = np.s_[i // 4 * 512:i // 4 * 512 + 512, i % 4 * 512:i % 4 * 512 + 512]; P = [p[s]]; A = [a[s][..., None]]
        while P[-1].shape[0] > 1: f = lambda x: (x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2]) / 4; P.append(f(P[-1])); A.append(f(A[-1]))
        r = P[-1] / A[-1]
        for q, w in zip(P[-2::-1], A[-2::-1]): r = r.repeat(2, 0).repeat(2, 1); k = np.clip(w * 1.0, 0, 1); r = np.where(k > .004, q / np.maximum(w, .004) * k + r * (1 - k), r) if w.shape[0] < 512 else np.where(w > .5, q / np.maximum(w, .004), r)
        out[s] = r
    return out
C = fill(c[..., :3], a); save = lambda x, f, **k: Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype('u1')).save(os.path.join(OUT, f), method=6, **k)
save(srgb(C), 'leaf.webp', quality=80); save(a, 'leaf-mask.webp', quality=55)
nn = fill(n[..., :3], a) * 2 - 1; nn *= np.where(nn[..., 2:] < 0, -1, 1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True) + 1e-6; nn = nn.reshape(1024, 2, 1024, 2, 3).mean((1, 3)); save(nn * .5 + .5, 'leaf-normal.webp', quality=62)
# ---- bark: 8 strips of 128 x 512, repeating downwards. maple birch ginkgo pine cedar oak, two spare (mossy)
def noise(h, w, cy, cx, seed):
    r = np.random.RandomState(seed); g = r.rand(cy, cx + 1); y = np.arange(h) / h * cy; x = np.arange(w) / w * cx; iy = y.astype(int); ix = x.astype(int); f = lambda t: t * t * (3 - 2 * t); fy = f(y - iy)[:, None]; fx = f(x - ix)[None]; j = (iy + 1) % cy
    return (g[iy][:, ix] * (1 - fx) + g[iy][:, ix + 1] * fx) * (1 - fy) + (g[j][:, ix] * (1 - fx) + g[j][:, ix + 1] * fx) * fy
def fb(cy, cx, s, o=4): return sum(noise(H, W, cy * 2 ** k, cx * 2 ** k, s + k) * .5 ** k for k in range(o)) / sum(.5 ** k for k in range(o))
W, H = 256, 1024; yy, xx = np.mgrid[0:H, 0:W]; m = lambda a, b, t: np.array(a) * (1 - t[..., None]) + np.array(b) * t[..., None]; st = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
def ridged(cy, cx, s): return 1 - np.abs(fb(cy, cx, s) * 2 - 1) * 2.2
def plates(cy, cx, s): # cracks between plates: distance to the second nearest point minus the nearest
    r = np.random.RandomState(s); P = [((i + r.rand()) / cy * H, (j + r.rand()) / cx * W) for i in range(cy) for j in range(cx)]; wx = xx + (fb(8, 4, s) - .5) * 50; wy = yy + (fb(6, 5, s + 9) - .5) * 60; d1 = np.full((H, W), 1e9); d2 = d1.copy(); idn = np.zeros((H, W))
    for k, (py, px) in enumerate(P):
        dy = np.abs(wy - py); dy = np.minimum(dy, H - dy) * cy / H; d = np.hypot(dy, (wx - px) * cx / W); u = d < d1; d2 = np.where(u, d1, np.minimum(d2, d)); idn = np.where(u, r.rand(), idn); d1 = np.where(u, d, d1)
    return d2 - d1, idn
def strips():
    f = fb(12, 6, 1); g = fb(6, 24, 5); yield m((.30, .25, .20), (.13, .105, .085), st(.45, .7, g)) * (.8 + .5 * f[..., None]) * (1 - .3 * st(.6, .7, fb(5, 3, 60)))[..., None]             # maple: smooth, grey brown
    b = np.ones((H, W, 3)) * (.66, .61, .53) * (.82 + .3 * fb(10, 3, 11))[..., None]; l = st(.66, .72, noise(H, W, 90, 5, 12) * .75 + .3 * fb(5, 3, 13)); b = m(b, (.10, .075, .06), l * .8); k = st(.66, .74, fb(5, 2, 17)); yield m(b, (.055, .045, .04), k * .85) # birch: white, dark dashes
    r = ridged(7, 12, 21); yield m((.075, .06, .05), (.27, .225, .18), st(.15, .8, r)) * (.8 + .4 * fb(20, 12, 25))[..., None]                                                                 # ginkgo: deep furrows
    e, i = plates(11, 4, 31); yield m((.028, .018, .014), (.24, .125, .075), st(.02, .22, e)) * (.6 + .7 * i)[..., None] * (.65 + .7 * fb(34, 10, 33))[..., None]                                # pine: reddish plates
    r = ridged(3, 18, 41); yield m((.06, .034, .022), (.25, .145, .095), st(.1, .85, r)) * (.75 + .5 * fb(5, 28, 44))[..., None]                                                               # cedar: long red strings
    r = ridged(9, 9, 51); q = ridged(16, 6, 55); yield m((.05, .042, .034), (.24, .205, .165), st(.2, .8, r * .7 + q * .3)) * (.8 + .4 * fb(20, 12, 57))[..., None]                              # oak
    yield m((.05, .05, .03), (.10, .13, .045), fb(16, 6, 71)); yield m((.05, .04, .03), (.18, .15, .12), fb(16, 6, 75))
bark = np.concatenate([s.reshape(512, 2, 128, 2, 3).mean((1, 3)) for s in strips()], 1); save(srgb(bark), 'bark.webp', quality=78)
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(os.path.join(OUT, f)))
