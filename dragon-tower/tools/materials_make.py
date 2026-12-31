"""python3 tools/materials_make.py <folder of the unpacked aframe-enviropacks package> [kind ...]
Builds assets/materials from CC0 scans that came through npm (see assets/materials/SOURCES.md) and our own relief on top."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from materials_lib import *
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'materials'); A = sys.argv[1] + '/asset/'
ph = lambda n, ao='', **k: scan(f'{A}{n}_2k_jpg/{n}_diff_2k.jpg', f'{A}{n}_2k_jpg/{n}_nor_2k.jpg', f'{A}{n}_2k_jpg/{n}_rough_2k.jpg', **k)
acg = lambda n, **k: scan(f'{A}{n}_2K-JPG/{n}_2K_Color.jpg', f'{A}{n}_2K-JPG/{n}_2K_Normal.jpg', f'{A}{n}_2K-JPG/{n}_2K_Roughness.jpg', gl=False, **k)
col = lambda *c: np.array(c)
def rockscan(n): return ph(n, disp=f'{A}{n}_2k_jpg/{n}_disp_2k.jpg')
def pits(seed, n, r0, r1, share=1.0):
    """round holes: depth 0..1"""
    D, I = cells(seed, n, 1); r = np.random.default_rng(seed + 9); R = (r0 + (r1 - r0) * r.random(n)**3) * (r.random(n) < share); d = D[..., 0] + 1.2 * noise(seed + 2, 9); rr = np.maximum(R[I], 1e-3)
    return sat(1 - (d / rr)**2)

def brick():  # 1.6 m. Old hand-made brick: worn skin, sand grain, burnt patches, pits
    c, h, r = ph('sandstone_cracks'); c2, h2, _ = rockscan('rock_05')
    p = pits(11, 5200, 1.2, 5.5, .8); grog = noise(12, 3.2, 3); burn = ss(.3, 1.6, noise(13, 230)); pale = ss(.5, 1.7, noise(14, 150))
    H = h * .55 + (h2 - blur(h2, 14)) * .8 - p * 2.0 + grog * .16 - cracks(15, 26, 1.1) * 2.6
    a = grade(c, col(.31, .158, .102), 1.15, .55) * (grade(c2, col(1, 1, 1), .5, .35)); a = mix(a, col(.17, .10, .085) * (lum(a) / .2)[..., None], burn * .55); a = mix(a, col(.42, .27, .185), pale * .35 * unit(h2 - blur(h2, 6)))
    a *= (1 + .13 * grog)[..., None]; dirt = sat(1 - ss(.0, .45, unit(H - blur(H, 24)))); a = mix(a, col(.10, .08, .06), dirt * .55 + p * .3)
    salt = ss(1.0, 2.0, noise(16, 70) + .5 * noise(17, 12)); a = mix(a, col(.50, .47, .42), salt * .35)
    return a, H, sat(.86 + .07 * norm(r) * .5 + .08 * dirt - .06 * burn), 82, 74
def granite():  # 1.6 m. Dressed granite: crystals, point-chisel marks, black biotite, lichen crust from the scan
    c, h, r = rockscan('rock_05'); m, hm, _ = rockscan('mossy_rock')
    D, I = cells(21, 90000, 1); g = np.random.default_rng(22).random(90000)[I]; v = np.random.default_rng(23).random(90000)[I]
    xt = np.where(g < .11, .34 + .2 * v, np.where(g < .46, 1.25 + .5 * v, .8 + .35 * v)); xt = mix(xt, blur(xt, .7), .55)  # biotite, feldspar, quartz
    chis = pits(24, 2600, 2, 9, .75); lines = np.sin((np.mgrid[0:S, 0:S][1] * 40 + np.mgrid[0:S, 0:S][0] * 22) * 2 * np.pi / S + 1.6 * noise(25, 120)); lines = ss(.55, 1, lines) * ss(.2, 1.2, noise(26, 170))
    H = (h - .35 * blur(h, 40)) * .8 + (xt - xt.mean()) * .32 - chis * 2.3 - lines * 1.3 - cracks(27, 9, 1.0, 26) * 3 + blur(noise(28, 60), 2) * 1.6
    a = xt[..., None] * col(.285, .272, .25) * grade(c, col(1, 1, 1), .75, .25); warm = noise(29, 190); a *= 1 + .07 * warm[..., None] * col(1, .1, -1.1)
    lich = sat((m[..., 1] - m[..., 2]) / (lum(m) + .02) * 1.4 - .35) * ss(-.1, .9, noise(30, 210)); H = H + blur(lich, 1.2) * 1.3
    a = mix(a, grade(m, col(.34, .345, .25), .8, .5), lich * .8); dark = ss(.4, 1.7, noise(31, 130, 1.6)); a = mix(a, a * col(.5, .48, .46), dark * .7)
    dirt = 1 - ss(0, .4, unit(H - blur(H, 22))); a = mix(a, col(.12, .10, .08), dirt * .5)
    return a, H, sat(.80 + .1 * lich + .1 * dirt + .05 * (1 - v) - .10 * (g < .11)), 80, 74
def rock():  # 2.4 m. The mossy_rock scan nearly as it is, moss toned to October
    c, h, r = rockscan('mossy_rock'); g = sat((c[..., 1] - c[..., 2]) / (lum(c) + .02) * 1.3 - .3); a = grade(c, col(.25, .24, .215), 1.0, .5); a = mix(a, a * col(1.05, .98, .72), g)
    return a, h * 1.1 + noise(41, 5) * .1, sat(r * .5 + .45), 80, 74
def plaster():  # 2 m. Lime plaster: trowel sweeps, hairline cracks, rain streaks (patches that fell off come from the shader; fl = 0 * keeps them out)
    c, h, r = ph('sandstone_cracks'); fine = noise(51, 6, 2.5); trow = noise(52, 90, 2.8, .4, 1) + .5 * noise(53, 40, 3, 1, .45); fl = 0 * ss(1.45, 1.53, noise(55, 420, 2.4) + .10 * norm(h - blur(h, 30))); cr = cracks(56, 14, .9, 30)
    straw = np.zeros((S, S)); r2 = np.random.default_rng(57)
    for _ in range(1500): y, x, t, L = r2.random() * S, r2.random() * S, r2.random() * 6.3, int(6 + 22 * r2.random()); k = np.arange(L); straw[(y + k * np.sin(t)).astype(int) % S, (x + k * np.cos(t)).astype(int) % S] = 1
    straw = blur(straw, .7) * 1.6
    H = mix(h * .10 + trow * .9 + fine * .10 - cr * 2.2, h * .5 + straw * 1.4 + noise(58, 12) * .5 - 5.5, fl); str_ = ss(.2, 2, noise(59, 60, 2, 1, .08)); st2 = ss(.3, 2, noise(60, 300))
    a = col(.60, .55, .465) * (1 + .05 * fine + .05 * trow)[..., None] * grade(c, col(1, 1, 1), .35, .15); a = mix(a, a * col(.62, .57, .48), str_ * .6); a = mix(a, a * col(.82, .72, .55), st2 * .7); a = mix(a, col(.2, .16, .12), cr * .7)
    a = mix(a, mix(grade(c, col(.27, .185, .115), 1, .5), col(.42, .33, .19), sat(straw) * .7), fl)
    return a, H, sat(.88 + .06 * fl + .03 * fine), 80, 74
def wood():  # 1.6 m, grain runs along the columns' direction (u). Weathered cedar beam: raised late wood, checks, silver skin
    c, h, r = acg('Wood027'); y, x = np.mgrid[0:S, 0:S]; w = noise(61, 420, 2.4, .12, 1) * 34 + noise(62, 60, 2.2, .1, 1) * 3
    ph_ = (y + w) * 34 / S * 2 * np.pi; ring = (.5 + .5 * np.sin(ph_ + .9 * np.sin(ph_)))**1.6; fib = noise(63, 14, 1.6, .035, 1); fib2 = noise(64, 4, 1.8, .03, 1)
    q = noise(65, 40, 1.8, .045, 1.0); chk = ss(1.75, 2.5, q + .25 * fib) ; chk2 = ss(2.0, 2.6, noise(66, 12, 1.7, .03, 1))
    kn = np.zeros((S, S)); kr = np.zeros((S, S))
    for (ky, kx, R) in ((260, 700, 21), (760, 180, 15), (610, 880, 11)): d = np.hypot((x - kx + S / 2) % S - S / 2, ((y - ky + S / 2) % S - S / 2) * 1.35) + noise(67, 30) * 1.5; kn = np.maximum(kn, 1 - ss(R * .8, R * 1.15, d)); kr = np.maximum(kr, (.5 + .5 * np.sin(d * 1.1)) * (1 - ss(R, R * 2.4, d)))
    H = ring * 1.5 + fib * .55 + fib2 * .22 - chk * 7 - chk2 * 1.8 + kn * 1.4 + h * .4; silver = ss(-.7, 1.2, noise(68, 330, 2, .3, 1) + .3 * ring)
    a = grade(c, col(.185, .115, .07), .8, .6) * (1.12 - .42 * ring + .13 * fib + .08 * fib2)[..., None]; a = mix(a, col(.255, .225, .19) * (1 - .22 * ring + .16 * fib + .1 * fib2)[..., None], silver * .55)
    a = mix(a, col(.022, .017, .014), sat(chk * .92 + chk2 * .5)); a = mix(a, a * col(.5, .4, .34), sat(kn * .75 + kr * .4)); a = mix(a, a * .62, ss(.7, 2, noise(69, 160, 2, .4, 1)) * .6)
    return np.clip(a, .01, 1), H, sat(.74 + .12 * silver - .08 * ring + .12 * chk), 82, 74
def rooftile():  # 1.6 m. Smoke-fired grey clay: silver sheen, kiln clouds, sediment runs, lichen dots
    c, h, r = rockscan('rock_05'); cl = noise(71, 150); fine = noise(72, 5, 2.4); p = pits(73, 1500, 1, 4, .6); run = ss(.1, 1.9, noise(74, 40, 2, 1, .1)); m, hm, _ = rockscan('mossy_rock')
    lich = sat((m[..., 1] - m[..., 2]) / (lum(m) + .02) * 1.5 - .4) * ss(.5, 1.5, noise(75, 160)); H = h * .16 + fine * .14 - p * 1.4 + blur(noise(76, 40), 3) * .8 + lich * 1.2 - cracks(77, 8, .8) * 1.4
    a = col(.135, .145, .16) * (1 + .20 * cl + .09 * fine)[..., None] * grade(c, col(1, 1, 1), .45, .1); a = mix(a, col(.21, .19, .16), run * .35); a = mix(a, col(.30, .31, .24) * (.7 + .6 * unit(hm))[..., None], lich * .75); a = mix(a, col(.06, .055, .05), p * .6)
    return np.clip(a, .02, 1), H, sat(.52 + .06 * cl + .22 * run + .35 * lich + .15 * p), 80, 74
def earth():  # 1.8 m. The forest floor scan, darker and damp, small stones pressed in
    c, h, r = ph('forrest_ground_03'); D, I = cells(81, 900, 2); q = np.random.default_rng(82); R = (2 + 9 * q.random(900)**4) * (q.random(900) < .5); v = q.random(900); rr = np.maximum(R[I], .01); d = D[..., 0] * (1 + .22 * noise(83, 16)); st = sat(1 - (d / rr)**2)**.5
    lo = noise(84, 260); H = h * .9 + st * R[I] * .55 + blur(noise(85, 80), 3) * 2; a = grade(c, col(.15, .105, .068), 1.1, .7) * (1 + .14 * lo)[..., None]
    a = mix(a, a * col(.5, .47, .45), ss(.3, 1.6, noise(86, 200)) * .8); a = mix(a, col(.24, .22, .19) * (.6 + .7 * v[I])[..., None] * (1 + .12 * noise(87, 4))[..., None], ss(.12, .4, st))
    return a, H, sat(.93 - .1 * ss(.12, .4, st) + 0 * h), 78, 74
def leaves():  # 1.6 m. Fallen leaves of maple, birch and oak on the forest floor scan
    a, H, r, _, _ = earth(); a = a * .75; H = H * .8; rg = np.random.default_rng(91)
    pal = [(.36, .055, .022), (.42, .11, .028), (.46, .20, .04), (.38, .25, .07), (.22, .115, .055), (.16, .085, .05), (.30, .19, .10), (.27, .045, .03)]
    top = np.zeros((S, S)) + blur(H, 6)
    for k in range(1150):
        kind = rg.choice(3, p=[.55, .3, .15]); R = (rg.uniform(26, 40), rg.uniform(15, 23), rg.uniform(26, 38))[kind]; n = int(R * 1.25); ys, xs = np.mgrid[-n:n + 1, -n:n + 1] / R; t = rg.random() * 6.283; u = xs * np.cos(t) + ys * np.sin(t); v = -xs * np.sin(t) + ys * np.cos(t)
        u = u + .06 * np.sin(v * 5 + k); th = np.arctan2(v, u); rad = np.hypot(u, v)
        if kind == 0:  # maple: five or seven pointed lobes, veins from the stalk
            L = 7 if k % 2 else 5; g = 1.0 if L == 7 else 1.15; q = th / (g * .5); near = np.round(np.clip(q, -(L // 2), L // 2)); off = np.abs(q - near) * 2; ln = 1 - .115 * np.abs(near); edge = ln * (1 - .62 * np.clip(off, 0, 1)**.62) * (1 + .05 * np.sin(rad * 38)); edge = np.where(np.abs(th) > 2.75, .18, edge); m = edge - rad
            vein = np.minimum(1, np.abs(np.sin(np.clip(off, 0, 1) * .5 * g * .5)) * rad * 26); stalk = (np.abs(v) < .022) & (u < 0) & (u > -1.1)
        else:
            w = (.52 * np.sqrt(sat(1 - u * u)) * (1 - .35 * u) if kind == 1 else .40 * np.sqrt(sat(1 - u * u)) * (1 + .24 * np.sin(u * 15)) * (1 + .3 * u)); m = w - np.abs(v); vein = np.minimum(1, np.minimum(np.abs(v) * 26, np.abs(np.sin((u - np.abs(v) * .9) * 12)) * 2.2)); stalk = (np.abs(v) < .025) & (u < -.9) & (u > -1.35)
        cov = ss(0, .05, m); cov = np.maximum(cov, stalk * .9); hole = np.sin(u * 9 + k) * np.sin(v * 8 + k * 2.1) > .93; cov = cov * ~hole
        curl = rg.uniform(1, 5.5) * (np.abs(v)**1.6 * 1.4 + .5 * u * u * rg.uniform(-.6, 1)) + .7 * np.sin(u * 5 + k) * v
        cy, cx = rg.integers(0, S, 2); Y = (np.arange(-n, n + 1) + cy) % S; X = (np.arange(-n, n + 1) + cx) % S; ix = np.ix_(Y, X); base = np.percentile(top[ix], 70) + 1.0
        hh = base + curl * 1.1 - .5 * (1 - vein); hh = np.maximum(hh, top[ix] * .4 + hh * .6)
        c = np.array(pal[rg.integers(len(pal))]) * rg.uniform(.65, 1.15); blot = .5 + .5 * np.sin(u * 4.1 + k * 1.7 + 2 * np.sin(v * 5.3)); cc = c * (.78 + .32 * blot)[..., None]; cc = mix(cc, cc * col(.5, .42, .5), ss(.75, 1, blot)); cc = mix(cc * 1.35 + .012, cc, sat(vein)); cc = mix(cc * .6, cc, ss(0, .12, m))
        # shadow first, so that a leaf lifts off the ones below it
        sh = np.roll(cov, (3, 3), (0, 1)); a[ix] = mix(a[ix], a[ix] * .5, sh * .7); a[ix] = mix(a[ix], cc, cov); H[ix] = H[ix] * (1 - cov) + hh * cov; top[ix] = np.maximum(top[ix], hh * cov); r[ix] = r[ix] * (1 - cov) + (.62 + .22 * blot) * cov
    a *= (1 + .07 * noise(92, 3))[..., None]; return np.clip(a, .008, 1), blur(H, .6), sat(r), 80, 74
def metal():  # 1 m. Forged iron and old bronze: hammer marks, scratches from the scan, rust in the hollows
    c, h, r = acg('Metal035'); c2, h2, _ = rockscan('rock_05'); D, I = cells(101, 420, 2); ham = np.minimum(D[..., 0], 26)**2 / 60; y = 0; rust = ss(.2, 2.4, noise(102, 120, 1.7) + .5 * noise(103, 24) + .3 * norm(h2)); scr = norm(h - blur(h, 5))
    H = blur(ham, 2) * .55 + scr * .16 + noise(104, 4) * .10 * (1 + 3 * rust) + rust * (h2 - blur(h2, 10)) * .8 - pits(105, 1600, 1, 4, .5) * 1.4
    a = col(.27, .255, .235) * (1 + .10 * noise(106, 90) + .05 * scr)[..., None]; a = mix(a, col(.17, .075, .035) * (.6 + .8 * unit(h2))[..., None], rust)
    return np.clip(a, .02, .8), H, sat(.40 + .07 * noise(107, 60) - .03 * scr + .45 * rust), 80, 74

RELIEF = dict(brick=.72, granite=.6, wood=.5, rooftile=.8, metal=.6, plaster=.8)  # last word on how deep the relief is
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for k in sys.argv[2:] or KINDS: a, h, r, qc, qn = globals()[k](); pack(OUT, k, a, h, r, qc, qn, RELIEF.get(k, 1)); preview(OUT, k, f'/tmp/mat-{k}.png')
    sheets(OUT); print('MB', sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) / 1e6)
