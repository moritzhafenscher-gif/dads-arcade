"""Shared by materials_make.py and materials_from_scans.py: tileable maths (all by FFT, so everything wraps) and the packing.
Packing, per kind K, S = 1024:
  K.c.webp  S x S      colour, sRGB
  K.n.webp  2S x 2S    four grey pictures: [normal x | normal y] over [roughness | height]
The page puts the four together as R G B A. Grey in webp keeps the full resolution (colour is halved in both directions)
and height needs no lossless alpha, so this is sharper and smaller than one RGBA webp.
  small.c.webp / small.n.webp  all kinds at S/4 in a 3 x 3 sheet, for the first view.
Normal x = -dh/dcolumn, normal y = -dh/drow (row 0 is the top of the picture)."""
import numpy as np, os
from PIL import Image
S = 1024
KINDS = ['brick', 'granite', 'plaster', 'wood', 'rooftile', 'earth', 'rock', 'leaves', 'metal']
_fy = np.fft.fftfreq(S)[:, None]; _fx = np.fft.rfftfreq(S)[None, :]; _r = np.sqrt(_fx**2 + _fy**2)
F, IF = np.fft.rfft2, lambda a: np.fft.irfft2(a, s=(S, S))
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055)**2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None)**(1 / 2.4) - .055)
sat = lambda x: np.clip(x, 0, 1)
def ss(a, b, x): t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t)
def mix(a, b, t):
    if np.ndim(t) == 2 and (np.ndim(a) == 3 or np.ndim(b) == 3 or np.ndim(a) == 1 or np.ndim(b) == 1): t = t[..., None]
    return a * (1 - t) + b * t
def each(f, a): return f(a) if a.ndim == 2 else np.stack([f(a[..., i]) for i in range(a.shape[2])], -1)
def blur(a, px): k = np.exp(-2 * (np.pi * _r * px)**2); return each(lambda x: IF(F(x) * k), a)
def blur2(a, px, py): return each(lambda x: IF(F(x) * np.exp(-2 * np.pi**2 * ((_fx * px)**2 + (_fy * py)**2))), a)
def norm(a): return (a - a.mean()) / (a.std() + 1e-9)
def unit(a, lo=1, hi=99): p, q = np.percentile(a[::3, ::3], [lo, hi]); return sat((a - p) / (q - p + 1e-9))
def noise(seed, lam, power=2.0, sx=1, sy=1):
    """tileable noise of mean 0, deviation 1; lam = largest feature in pixels, amplitude falls as f^-power above it;
    sx = .1 stretches the features tenfold along x"""
    r = np.random.default_rng(seed); q = np.sqrt((_fx / sx)**2 + (_fy / sy)**2); f0 = 1 / lam
    return norm(IF(F(r.standard_normal((S, S))) * (q / f0)**1 / (1 + (q / f0)**2)**((power + 1) / 2)))
def cells(seed, n, k=2):
    """tileable Worley: distances (in pixels) to the k nearest of n points, and the id of the nearest"""
    r = np.random.default_rng(seed); p = r.random((n, 2)) * S; g = max(1, int((n / 3)**.5)); c = S / g
    b = {}
    for i, q in enumerate(p): b.setdefault((int(q[0] // c), int(q[1] // c)), []).append(i)
    D = np.full((S, S, k), 1e9); I = np.zeros((S, S), int); e = np.linspace(0, S, g + 1).astype(int)
    for gy in range(g):
        for gx in range(g):
            ys, xs = np.mgrid[e[gy]:e[gy + 1], e[gx]:e[gx + 1]] + .5; dd, ii = [], []
            for oy in (-2, -1, 0, 1, 2) if n > 40 else (-1, 0, 1):
                for ox in (-2, -1, 0, 1, 2) if n > 40 else (-1, 0, 1):
                    wy, wx = (gy + oy) // g, (gx + ox) // g
                    for i in b.get(((gy + oy) % g, (gx + ox) % g), []): dd.append(np.hypot(ys - p[i, 0] - wy * S, xs - p[i, 1] - wx * S)); ii.append(i)
            if not dd: continue
            dd = np.array(dd); o = np.argsort(dd, 0)[:k]; m = np.take_along_axis(dd, o, 0)
            D[e[gy]:e[gy + 1], e[gx]:e[gx + 1], :m.shape[0]] = np.moveaxis(m, 0, -1); I[e[gy]:e[gy + 1], e[gx]:e[gx + 1]] = np.array(ii)[o[0]]
    return D, I
def warp(a, dx, dy):
    """bend a picture by pixels (bilinear, wraps)"""
    y, x = np.mgrid[0:S, 0:S]; X = x + dx; Y = y + dy; x0 = np.floor(X).astype(int); y0 = np.floor(Y).astype(int); u = X - x0; v = Y - y0
    if a.ndim == 3: u = u[..., None]; v = v[..., None]
    g = lambda j, i: a[j % S, i % S]
    return (g(y0, x0) * (1 - u) + g(y0, x0 + 1) * u) * (1 - v) + (g(y0 + 1, x0) * (1 - u) + g(y0 + 1, x0 + 1) * u) * v
def cracks(seed, n, wpx, wob=18):
    """0..1 crack mask along cell borders, broken up"""
    D, _ = cells(seed, n); e = warp(D[..., 1] - D[..., 0], wob * noise(seed + 1, 90) + 3 * noise(seed + 2, 14), wob * noise(seed + 3, 90) + 3 * noise(seed + 4, 14))
    return (1 - ss(0, wpx * 2, np.maximum(e, 0))) * ss(-.2, .9, noise(seed + 5, 260))
def integrate(nx, ny, nz):
    """height in pixels from slopes (Frankot-Chellappa); nx, ny in OUR sense"""
    z = np.maximum(nz, .15); gx, gy = F(-nx / z), F(-ny / z); ix, iy = 2j * np.pi * _fx, 2j * np.pi * _fy; d = (_r * 2 * np.pi)**2; d[0, 0] = 1
    h = (-ix * gx - iy * gy) / d; h[0, 0] = 0; return IF(h)
def normals(h):
    gx = IF(F(h) * 2j * np.pi * _fx * (np.abs(_fx) < .499)); gy = IF(F(h) * 2j * np.pi * _fy * (np.abs(_fy) < .499))
    l = 1 / np.sqrt(1 + gx**2 + gy**2); return -gx * l, -gy * l
def scan(col, nor, rough, gl=True, disp=None, rot=0):
    """a scan at S: linear colour, height in pixels, roughness"""
    im = lambda f, m: np.rot90(np.asarray(Image.open(f).convert(m).resize((S, S), Image.BOX if Image.open(f).width >= S else Image.BICUBIC)).astype(np.float64) / 255, rot)
    c = lin(im(col, 'RGB')); n = np.asarray(Image.open(nor).convert('RGB').resize((S, S), Image.BOX if Image.open(nor).width >= S else Image.BICUBIC)).astype(np.float64) / 127.5 - 1
    h = np.rot90(integrate(n[..., 0], -n[..., 1] if gl else n[..., 1], n[..., 2]), rot)
    if disp:  # normals know the fine relief, the displacement picture the broad one
        d = norm(im(disp, 'L')); h = h - blur(h, 40) + blur(d, 40) * blur(h, 12).std() * 1.2
    return c, h, im(rough, 'L')
lum = lambda c: c @ np.array([.2126, .7152, .0722])
def grade(c, target, keep=1.0, chroma=1.0):
    """move the mean of a colour picture to `target` (linear), keep the contrast (power) and part of its own colour differences"""
    l = lum(c); r = (l / l.mean())**keep; own = c / np.maximum(l, 1e-4)[..., None]; own = (own / own.reshape(-1, 3).mean(0))**chroma
    o = r[..., None] * own * np.array(target); return o * (np.array(target) / o.reshape(-1, 3).mean(0))
def pack(out, kind, albedo, h, rough, qc=80, qn=74, relief=1):
    h = blur(h * relief, .55); rough = blur(rough, 1.6)  # what is finer than two pixels the shader adds; smooth roughness costs nothing
    nx, ny = normals(h); e = lambda a: (sat(a) * 255 + .5).astype(np.uint8)
    c = Image.fromarray(e(srgb(np.clip(albedo, .004, .8)))); H = .04 + .96 * unit(h - .6 * blur(h, 160), .5, 99.5)
    n = Image.fromarray(np.block([[e(nx * .5 + .5), e(ny * .5 + .5)], [e(rough), e(blur(H, .9))]]))
    c.save(f'{out}/{kind}.c.webp', quality=qc, method=6); n.convert('RGB').save(f'{out}/{kind}.n.webp', quality=qn, method=6)
    print(kind, 'albedo', albedo.reshape(-1, 3).mean(0).round(3), 'rough %.2f' % rough.mean(), 'slope %.2f' % np.hypot(nx, ny).mean(), 'KB', *(os.path.getsize(f'{out}/{kind}.{x}.webp') // 1024 for x in 'cn'))
def sheets(out):
    q = S // 4; C = Image.new('RGB', (3 * q, 3 * q)); N = Image.new('RGB', (6 * q, 6 * q))
    for i, k in enumerate(KINDS):
        if not os.path.exists(f'{out}/{k}.c.webp'): continue
        x, y = i % 3, i // 3; C.paste(Image.open(f'{out}/{k}.c.webp').resize((q, q), Image.BOX), (x * q, y * q)); N.paste(Image.open(f'{out}/{k}.n.webp').resize((2 * q, 2 * q), Image.BOX), (2 * x * q, 2 * y * q))
    C.save(f'{out}/small.c.webp', quality=78, method=6); N.save(f'{out}/small.n.webp', quality=74, method=6)
def preview(out, kind, f):
    """relit by a 13 degree sun, 2 x 2 tiles at half size beside a 1:1 crop"""
    c = lin(np.asarray(Image.open(f'{out}/{kind}.c.webp').convert('RGB')) / 255.); n = np.asarray(Image.open(f'{out}/{kind}.n.webp').convert('L')) / 255.
    nx, ny = n[:S, :S] * 2 - 1, n[:S, S:] * 2 - 1; nz = np.sqrt(np.maximum(0, 1 - nx**2 - ny**2)); L = np.array([-.75, -.45, .48]); L /= np.linalg.norm(L)
    d = np.maximum(0, nx * L[0] + ny * L[1] + nz * L[2]); ao = .4 + .6 * ss(0, .5, n[S:, S:]); im = c * (d[..., None] * np.array([1, .8, .6]) * 2.6 + ao[..., None] * np.array([.4, .5, .65]) * .7)
    im = (srgb(np.clip(im, 0, 1)) * 255).astype(np.uint8); a = Image.fromarray(im); o = Image.new('RGB', (1840, 920)); h = a.resize((460, 460), Image.BOX)
    for i in range(4): o.paste(h, (i % 2 * 460, i // 2 * 460))
    o.paste(a.crop((0, 0, 920, 920)), (920, 0)); o.save(f)
