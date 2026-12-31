# python3 tools/plants-atlas.py -> assets/plants/atlas.webp. Everything is drawn from formulas here; no outside picture.
# Channels: R = brightness detail, G = mask between the two colours of a plant (edges, veins, centre), B = height for the bump, A = cover.
import numpy as np, sys, os
from PIL import Image, ImageDraw, ImageFilter
S = 4; C = 256; N = C * S          # each cell is painted four times too large
rnd = np.random.default_rng(77)
def noise(n, cells, seed, octaves=4):
    r = np.random.default_rng(seed); out = np.zeros((n, n)); amp = 1; tot = 0
    for o in range(octaves):
        c = cells << o; g = (r.random((c + 3, c + 3)) * 255).astype(np.uint8)
        im = Image.fromarray(g).resize((n + 2 * n // c, n + 2 * n // c), Image.BICUBIC); a = np.asarray(im)[n // c:n // c + n, n // c:n // c + n] / 255
        out += a * amp; tot += amp; amp *= .55
    return np.clip(out / tot, 0, 1)
def blur(a, r): return np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))) / 255.
def ss(a, b, x): u = np.clip((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
yy, xx = np.mgrid[0:N, 0:N]; X = (xx + .5) / N * 2 - 1; Y = 1 - (yy + .5) / N * 2   # -1..1, y up
def leaf(lobes, seed, teeth=.10, ntooth=9, base=(0, -.42), petiole=.5, wide=.5, vein2=9, curl=0.0):
    """lobes: (angle deg, length, half width). Returns brightness, mask, height, cover."""
    r = np.random.default_rng(seed); wx = (noise(N, 3, seed) - .5) * .07; wy = (noise(N, 3, seed + 1) - .5) * .07
    px, py = X + wx - base[0], Y + wy - base[1]
    A = np.zeros((N, N), bool); rib = np.zeros((N, N)); sec = np.zeros((N, N)); edge = np.zeros((N, N)); bulge = np.zeros((N, N))
    for k, (ang, L, W) in enumerate(lobes):
        a = np.radians(ang + r.normal(0, 2.2)); L *= r.uniform(.94, 1.05); d = (np.sin(a), np.cos(a))
        u = (px * d[0] + py * d[1]) / L; v = px * d[1] - py * d[0]; v = v - curl * np.sin(np.clip(u, 0, 1) * np.pi) * L * (1 if k % 2 else -1) * .5
        uu = np.clip(u, 0, 1); prof = np.where(uu < wide, ss(-.35 if len(lobes) > 1 else -.04, wide, uu) ** (.8 if len(lobes) > 1 else .55), (1 - (np.maximum(0, uu - wide) / (1 - wide)) ** 1.35) ** 1.15)
        saw = ((uu * ntooth + .15 * np.sign(v)) % 1); prof = prof * (1 - teeth * (saw) * ss(.15, .4, uu)) ; w = W * prof
        inn = (u > 0) & (u < 1) & (np.abs(v) < w); A |= inn
        rel = np.where(inn, 1 - np.abs(v) / np.maximum(w, 1e-4), 0); edge = np.maximum(edge, rel * np.minimum(1, (1 - uu) * 5))
        rw = .011 * (1 - .75 * uu) + .0015; mid = np.exp(-(v / rw) ** 2) * (u > 0) * (u < .97); rib = np.maximum(rib, mid)
        q = (uu * L - np.abs(v) * .95) * vein2 / L + .5 * (v > 0); f = np.abs(q % 1 - .5); s2 = np.exp(-(f / .085) ** 2) * inn * np.clip(1 - np.abs(v) / np.maximum(w, 1e-4) * .55, 0, 1); 
        near = inn & (rel >= edge - 1e-6); sec = np.where(near, s2, sec); bulge = np.where(near, .5 + .5 * np.cos((q % 1 - 0) * 2 * np.pi) * -1, bulge)
    pet = (np.abs(px + .08 * np.sin((py) * 5)) < .013 + .008 * ss(-petiole * .8, -petiole, py)) & (py < .02) & (py > -petiole); 
    fine = noise(N, 48, seed + 5, 2); mott = noise(N, 6, seed + 9, 5); A2 = A | pet
    hgt = .5 + .22 * bulge * A - .3 * sec - .35 * rib + .12 * (fine - .5)
    bright = .84 + .28 * (mott - .5) + .10 * (fine - .5) + .20 * rib + .12 * sec - .10 * bulge * .4
    mask = np.clip(ss(.62, .0, edge) * .75 + (mott - .5) * 1.1 - rib * .5 - sec * .22, 0, 1)     # 1 = the dry, darker rim
    spots = ss(.70, .78, noise(N, 22, seed + 3, 2)) * ss(.42, .6, mott); bright *= 1 - .45 * spots; mask = np.maximum(mask, spots)
    holes = ss(.87, .88, noise(N, 9, seed + 21, 2)) > .5; A2 &= ~holes
    bright = np.where(pet & ~A, .62, bright); mask = np.where(pet & ~A, .7, mask)
    return bright, mask, hgt, A2.astype(float)
def strokes(w, h, draw):
    ims = [Image.new('L', (w, h), 0) for _ in range(4)]; ds = [ImageDraw.Draw(i) for i in ims]; draw(ds); return [np.asarray(i) / 255. for i in ims]
def blade(ds, pts, w0, br0, br1, mk, hg, tip=.05):
    n = len(pts)                       # tapered, bent, dark at the root
    for i in range(n - 1):
        u = i / (n - 1); u2 = (i + 1) / (n - 1); (x0, y0), (x1, y1) = pts[i], pts[i + 1]; dx, dy = x1 - x0, y1 - y0; l = max(1e-3, np.hypot(dx, dy)); nx, ny = -dy / l, dx / l
        wf = lambda q: w0 * (max(tip, (1 - q ** 2.2)) * (.65 + .35 * min(1, q * 4)))
        a, b = wf(u), wf(u2); m = .12
        L = [(x0 + nx * a, y0 + ny * a), (x1 + nx * b, y1 + ny * b), (x1 + nx * b * m, y1 + ny * b * m), (x0 + nx * a * m, y0 + ny * a * m)]
        R = [(x0 - nx * a, y0 - ny * a), (x1 - nx * b, y1 - ny * b), (x1 + nx * b * m, y1 + ny * b * m), (x0 + nx * a * m, y0 + ny * a * m)]
        br = br0 + (br1 - br0) * u ** .6
        for poly, f, dh in ((L, 1.0, .1), (R, .86, -.1)):
            ds[0].polygon(poly, fill=int(np.clip(br * f, 0, 1) * 255)); ds[1].polygon(poly, fill=int(np.clip(mk + .5 * u * u, 0, 1) * 255)); ds[2].polygon(poly, fill=int(np.clip(hg + dh, 0, 1) * 255)); ds[3].polygon(poly, fill=255)
def clump(w, h, n, hmin, hmax, wid, seed, plume=False):
    r = np.random.default_rng(seed)
    def draw(ds):
        for k in range(n):
            back = k / n; x = w * (.5 + np.clip(r.normal(0, .13), -.28, .28)); H = h * r.uniform(hmin, hmax) * (1 - .35 * abs(x / w - .5) * 2); lean = np.clip(r.normal(0, .15) * h + (x - w / 2) * .5, .04 * w - x, .96 * w - x); bend = r.uniform(.5, 2.4)
            x = min(max(x, w * .1), w * .9); pts = []
            for i in range(15):
                u = i / 14; ex = x + lean * u ** (1 + bend); ey = h - H * (u - .18 * abs(lean) / h * u ** 3); pts.append((min(max(ex, 6), w - 6), ey))
            blade(ds, pts, wid * r.uniform(.7, 1.25), .20 + .18 * back, .66 + .34 * back * r.uniform(.7, 1), r.random() * .75, .3 + .4 * back)
            if plume and k % 3 == 0:
                x1, y1 = pts[-1]; x0, y0 = pts[-5]
                for j in range(150):
                    u = r.random(); bx = x0 + (x1 - x0) * u; by = y0 + (y1 - y0) * u; a = np.arctan2(y1 - y0, x1 - x0) + r.normal(.12 if lean > 0 else -.12, .38); l = h * .07 * r.uniform(.4, 1.1) * (1.15 - u * .6)
                    f = int(255 * r.uniform(.72, 1)); e = (bx + np.cos(a) * l, by + np.sin(a) * l)
                    for d, v in zip(ds, (f, 240, 170, 255)): d.line([(bx, by), e], fill=v, width=3)
    return strokes(w, h, draw)
def fern(seed):
    w, h = 2 * N, N; r = np.random.default_rng(seed); y, x = np.mgrid[0:h, 0:w]; x = x / w; y = (y / h * 2 - 1) # frond along x, root at the left
    y = y - .05 * np.sin(x * 3.1); A = np.zeros((h, w), bool); br = np.full((h, w), .7); mk = np.zeros((h, w)); hg = np.full((h, w), .5); n = 23
    for k in range(n):
        u0 = .10 + .86 * (k / n) ** .93; L = .93 * np.sin(np.pi * min(1, (u0 * .93 + .11)) ** .85) ** .8 * (1 - u0 * .12) * r.uniform(.92, 1.04)
        for sd in (-1, 1):
            vv = y * sd; t = vv / max(L, .02); c = u0 + .008 * sd + .11 * np.clip(t, 0, 1) ** 1.3 * (1 - .4 * u0) + r.normal(0, .0025); dx = (x - c) * 2      # in units of the height
            tt = np.clip(t, 0, 1); W = .050 * (1 - u0 * .45) * (1 - tt) ** .55 * (.9 + .1 * tt); lob = np.abs(((tt * L * 17 + (dx > 0) * .5)) % 1 - .5) * 2; W2 = W * (.42 + .58 * np.sqrt(np.clip(1 - lob ** 2.6, 0, 1)))
            inn = (t > 0) & (t < 1) & (np.abs(dx) < W2); A |= inn; rel = np.clip(np.abs(dx) / np.maximum(W, 1e-4), 0, 1)
            b = .80 - .22 * lob ** 3 + .12 * np.exp(-(dx / .006) ** 2) - .12 * (dx > 0) + r.normal(0, .05); br = np.where(inn, b, br); mk = np.where(inn, np.clip(tt * .75 + rel * .25 + r.normal(0, .12) + (r.random() < .1) * .5, 0, 1), mk); hg = np.where(inn, .75 - .4 * rel - .25 * lob ** 4 - .2 * np.exp(-(dx / .006) ** 2), hg)
    st = (np.abs(y) < .017 * (1.25 - x)) & (x < .97); A |= st; br = np.where(st, .72, br); mk = np.where(st, .85, mk); hg = np.where(st, .9, hg)
    f = np.repeat(noise(N, 40, seed, 2), 2, axis=1); return br + .14 * (f - .5), mk, hg, A.astype(float)
def aster(seed):
    r = np.random.default_rng(seed)
    def draw(ds):
        c = N / 2
        for ring in range(2):
            n = 17
            for k in range(n):
                a = (k + .5 * ring + r.normal(0, .12)) / n * 2 * np.pi; L = N * .46 * r.uniform(.82, 1) * (1 - .1 * ring); b = a + r.normal(0, .09)
                pts = [(c + np.cos(a + (b - a) * i / 8) * L * i / 8, c + np.sin(a + (b - a) * i / 8) * L * i / 8) for i in range(9)]
                blade(ds, pts, N * .044, .62, .72 + .28 * r.random(), 0, .5, .35)
        for k in range(260):
            q = np.sqrt(r.random()) * N * .115; a = r.random() * 6.283; x, y = c + q * np.cos(a), c + q * np.sin(a); s = N * .011
            for d, v in zip(ds, (int(255 * (.55 + .45 * r.random())), 255, 220, 255)): d.ellipse([x - s, y - s, x + s, y + s], fill=v)
    b, m, h, a = strokes(N, N, draw); d = np.hypot(X, Y); return b, np.where(d < .25, 1, m * .25), h, a
def umbel(seed):
    r = np.random.default_rng(seed)
    def draw(ds):
        o = (N * .5, N * .99)
        for k in range(19):
            a = np.radians(-90 + (k - 9) * 4.6 + r.normal(0, 2)); L = N * (.84 - .10 * abs(k - 9) / 9) * r.uniform(.9, 1.04); e = (o[0] + np.cos(a) * L * .8, o[1] + np.sin(a) * L)
            for d, v in zip(ds, (int(255 * r.uniform(.4, .65)), 90, 128, 255)): d.line([o, e], fill=v, width=9)
            for j in range(15):
                b = a + r.normal(0, .8); l = N * .085 * r.uniform(.3, 1); q = (e[0] + np.cos(b) * l, e[1] + np.sin(b) * l * .9); s = N * r.uniform(.007, .015)
                for d, v in zip(ds, (int(255 * r.uniform(.4, .7)), 120, 128, 255)): d.line([e, q], fill=v, width=4)
                for d, v in zip(ds, (int(255 * r.uniform(.45, 1)), 230, 200, 255)): d.ellipse([q[0] - s, q[1] - s, q[0] + s, q[1] + s * 1.3], fill=v)
    return strokes(N, N, draw)
M = lambda a, L, W: [(s * a, L, W) for s in ((-1, 1) if a else (1,))]
def momiji(L0, W, spread, seed, **k): return leaf(M(118 * spread, .36 * L0, W * .55) + M(80 * spread, .82 * L0, W * .85) + M(40 * spread, 1.12 * L0, W) + M(0, 1.26 * L0, W), seed, base=(0, -.36), **k)
cells = {(0, 0): momiji(1, .165, 1, 11), (1, 0): momiji(.98, .195, .95, 12, teeth=.14), (2, 0): momiji(1.03, .135, 1.05, 13, curl=.05), (3, 0): momiji(.95, .175, .9, 14, teeth=.16, curl=.07),
  (0, 1): leaf(M(52, .95, .33) + M(0, 1.2, .36), 21, teeth=.12, ntooth=7, base=(0, -.5), petiole=.42, wide=.45, vein2=6), (1, 1): leaf(M(48, .80, .36) + M(0, 1.12, .42), 22, teeth=.13, ntooth=6, base=(0, -.46), petiole=.45, wide=.4, vein2=6),
  (2, 1): leaf([(0, 1.62, .47)], 23, teeth=.07, ntooth=15, base=(0, -.68), petiole=.28, wide=.42, vein2=13), (3, 1): aster(31)}
out = np.zeros((4 * N, 4 * N, 4)); 
def put(cx, cy, c): h, w = c[0].shape; out[cy * N:cy * N + h, cx * N:cx * N + w] = np.stack(c, -1)
for (cx, cy), c in cells.items(): put(cx, cy, c)
put(0, 2, fern(41)); put(2, 2, umbel(42)); put(3, 2, clump(N, N, 34, .55, .97, N * .0085, 44, plume=True))
put(0, 3, clump(N, N, 62, .35, .97, N * .012, 51)); put(1, 3, clump(N, N, 54, .3, .95, N * .015, 52)); put(2, 3, clump(N, N, 40, .55, .97, N * .008, 53, plume=True)); put(3, 3, clump(N, N, 70, .4, .9, N * .011, 54))
# shrink, then fill the empty pixels with the colours next to them so that small mip levels stay clean
im = [np.asarray(Image.fromarray(np.clip(out[..., k] * (out[..., 3] if k < 3 else 1) * 255, 0, 255).astype(np.uint8)).resize((4 * C, 4 * C), Image.BOX)) / 255. for k in range(4)]
a = im[3]; rgb = [np.where(a > .02, im[k] / np.maximum(a, .02), 0) for k in range(3)]; w = (a > .02).astype(float)
for rad in (1.5, 4, 12, 40):
    bw = np.maximum(blur(w, rad), 1e-3)
    for k in range(3): rgb[k] = np.where(w > 0, rgb[k], np.clip(blur(rgb[k] * w, rad) / bw, 0, 1))
    w = np.where(bw > .02, 1., w)
res = Image.fromarray((np.clip(np.stack(rgb + [a], -1), 0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
o = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../assets/plants/atlas.webp'); res.save(o, quality=88, alpha_quality=95, method=6, exact=True); print(os.path.getsize(o))
bg = Image.new('RGBA', res.size, (120, 120, 120, 255)); v = np.asarray(res) / 255.; ca, cb = np.array([.85, .35, .1]), np.array([.55, .1, .06])
c = (ca + (cb - ca) * v[..., 1:2]) * v[..., :1]; Image.fromarray((np.clip((c * v[..., 3:] + .5 * (1 - v[..., 3:])), 0, 1) * 255).astype(np.uint8)).save('/tmp/plants-atlas.png')
