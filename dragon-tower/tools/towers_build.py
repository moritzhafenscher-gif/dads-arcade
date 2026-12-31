"""python3 tools/towers_build.py [group ...]   builds five gatehouses, the Dragon Tower, courts and arena dressing,
bakes the light into the corners and writes raw parts to /tmp/towers_raw; then: node tools/towers_pack.mjs
Needs: bpy (Blender as a module), numpy, embreex. Everything is generated here, no outside asset."""
import sys, os, json, math, subprocess, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy
from towers_kit import *
import towers_sculpt as D
OUT = '/tmp/towers_raw'; os.makedirs(OUT, exist_ok=True)
ROUTE = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"""import * as R from '{HERE}/../js/route.js'; const o={{}};
for (const p of R.PIECES) {{ const a=R.at((p.s0+p.s1)/2); o[p.id]={{s:(p.s0+p.s1)/2,s0:p.s0,s1:p.s1,hw:p.hw,h:a.heading,y:a.y}}; }} console.log(JSON.stringify(o))"""]))
SUNAZ, SUNEL = math.radians(38), math.radians(13)
def sun_local(h): a = SUNAZ - h; return V(-math.sin(a) * math.cos(SUNEL), math.sin(SUNEL), math.cos(a) * math.cos(SUNEL))   # x right, y up, z ahead
bpy.ops.wm.read_factory_settings(use_empty=True)
HEAD = [D.head(i) for i in range(3)]; RDRAGON = [D.ridge_dragon(i) for i in range(3)]; EYE = D.ball((0, 0, 0), .05, 8)
Q = lambda f, *a, **k: f(*a, **k)
AX = lambda yaw: np.array([(math.cos(yaw), 0, -math.sin(yaw)), (0, 1, 0), (math.sin(yaw), 0, math.cos(yaw))])   # yaw 0 looks along +z
def look(dir, up=UP): f = unit(dir); s = unit(np.cross(up, f)); return np.array([s, np.cross(f, s), f])

# ---------------------------------------------------------------- walls
def core(g, axis, c0, c1, rect, holes, t=(.55, .1, .5, .5), slot='granite'):
    """solid slab between two planes, cut round rectangular holes: closes the wall behind the stones so no light leaks.
    axis 'z': rect=(x0,x1,y0,y1) at z c0..c1; axis 'x': rect=(z0,z1,y0,y1)"""
    x0, x1, y0, y1 = rect; xs = sorted({x0, x1, *[h[0] for h in holes], *[h[1] for h in holes]}); ys = sorted({y0, y1, *[h[2] for h in holes], *[h[3] for h in holes]})
    for a, b in zip(xs[:-1], xs[1:]):
        run = None; spans = []
        for c, d in zip(ys[:-1], ys[1:]):
            solid = not any(h[0] < (a + b) / 2 < h[1] and h[2] < (c + d) / 2 < h[3] for h in holes) and a >= x0 and b <= x1 and c >= y0 and d <= y1
            if solid: spans.append([c, d]) if not spans or spans[-1][1] != c else spans[-1].__setitem__(1, d)
        for c, d in spans:
            n = max(1, int((d - c) / 1.1)) if g.mask is not None else 1
            for k in range(n):
                p, q = c + (d - c) * k / n, c + (d - c) * (k + 1) / n
                g.slab(slot, *((a, b, p, q, c0, c1) if axis == 'z' else (c0, c1, p, q, a, b)), ch=0, t=t)
def arch(g, z0, z1, spring=2.2, r=1.5, depth=.5, proud=.05, box=(2.0, 4.2), n=15, col=(1.02, .05, .3)):
    """round arch of single stones over the passage, with its side stones and the solid corners above it"""
    zc = (z0 + z1) / 2; zs = [(z0 - proud, zc + .12), (zc + .12, z1 + proud)] if g.lod == 0 else [(z0 - proud, z1 + proud)]; r_ = g.r
    n = n if g.lod == 0 else 7
    for q, (a, b) in enumerate(zs):
        e = np.linspace(0, math.pi, n + 1); e[1:-1] += r_.uniform(-.018, .018, n - 1)
        for i in range(n):
            ro = r + depth * (1 + (.1 if i == n // 2 else r_.uniform(-.05, .05))); g_ = .004; ri = r + (0 if g.lod else r_.uniform(.0, .012)) + (0 if g.lod == 0 else r * .02)
            C = [(rr * math.cos(t), spring + rr * math.sin(t), z) for rr in (ri, ro) for t in (e[i] + g_, e[i + 1] - g_) for z in (a + r_.uniform(-.015, .015) * (q == 0), b + r_.uniform(-.015, .015) * (q == 1))]
            g.hexa('granite', C, .03, g.tint(*col), free=True)
        y = 0; rows = 5 if g.lod == 0 else 1
        for i in range(rows):
            h = spring / rows
            for s in (-1, 1): w = depth * r_.uniform(.9, 1.25); g.slab('granite', s * (r + r_.uniform(0, .008)), s * (r + w), y + .004, y + h - .004, a, b, ch=.03, t=g.tint(*col), free=True)
            y += h
    e = np.linspace(0, math.pi, 13)          # what fills the corners between ring and square hole
    lim = lambda t: min(box[0] / max(abs(math.cos(t)), 1e-6), (box[1] - spring) / max(math.sin(t), 1e-6))
    for a, b in zip(e[:-1], e[1:]):
        g.hexa('granite', [(rr * math.cos(t), spring + rr * math.sin(t), z) for k in (0, 1) for t in (a, b) for rr in [r + .1 if k == 0 else lim(t) + .02] for z in (z0 + .06, z1 - .06)], 0, (.6, .1, .5, .5), free=True)
def arch_blocks(spring=2.2, r=1.5, depth=.5):
    def f(a, b):
        if a >= spring + r + depth * .9: return []
        x = r + depth * .8 if b <= spring else math.sqrt(max(0, (r + depth) ** 2 - (b - spring) ** 2)) - .06
        return [(-max(x, .0), max(x, .0))] if x > .02 else []
    return f
rect_block = lambda x0, x1, y0, y1: (lambda a, b: [(x0, x1)] if min(b, y1) - max(a, y0) > .03 else [])
def wall_z(g, z, sgn, xf, v0, v1, blocks=(), snaps=(), **k):   # stones on a face that looks along z
    n = V(0, 0, sgn); g.stones('granite', lambda u, v: np.stack([u, v, np.full(np.shape(u), z)], -1), lambda u, v: np.broadcast_to(n, (*np.shape(u), 3)), (lambda v: -xf(v)) if callable(xf) else xf[0], xf if callable(xf) else xf[1], v0, v1, k.pop('ch', (.3, .5)), k.pop('ln', (.45, 1.05)), blocks, snaps, **k)
def wall_x(g, sgn, xf, z0, z1, v0, v1, blocks=(), snaps=(), out=1, **k):   # stones on a face that looks along x, leaning with xf(v)
    e = .01; nn = lambda u, v: unit(np.stack([np.full(np.shape(u), sgn * out * 1.), -out * (xf(v + e) - xf(v - e)) / (2 * e), 0 * u], -1))
    g.stones('granite', lambda u, v: np.stack([sgn * xf(v), v, u], -1), nn, z0, z1, v0, v1, k.pop('ch', (.3, .5)), k.pop('ln', (.45, 1.05)), blocks, snaps, **k)
def window_frame(g, axis, c, half, y0, y1, a, b, bars=4, slot='wood'):
    """timber frame and bars in a wall hole. axis 'x': wall looks along x at x=c.. (a,b = in/out planes), half = (z0,z1)"""
    u0, u1 = half; f = .11; B = lambda p, q, r, s, d0, d1, t: g.slab(slot, *((d0, d1, r, s, p, q) if axis == 'x' else (p, q, r, s, d0, d1)), ch=.012, t=t)
    for q in ((u0, u1, y0, y0 + f), (u0, u1, y1 - f, y1), (u0, u0 + f, y0 + f, y1 - f), (u1 - f, u1, y0 + f, y1 - f)): B(*q, a, b, g.tint(.85, 0, .3))
    m = (a + b) / 2
    for i in range(bars if g.lod == 0 else 0): u = u0 + f + (u1 - u0 - 2 * f) * (i + .5) / bars; B(u - .03, u + .03, y0 + f, y1 - f, m - .03, m + .03, g.tint(.8, 0, .3))

# ---------------------------------------------------------------- timber floors
def storey(g, cx, cz, y0, hx, hz, h, bays=(4, 4), wood=.38, win=(), slot='wood', damage=0., inner=False, back=True, plaster=1., post=.2, shutters=False, lod_posts=True, colw=1.):
    """One floor: posts, sill, rail and head beams, dark boards below, plaster above. win: set of (side, bay). sides 0 back(-z) 1 right 2 front(+z) 3 left"""
    lo0 = g.lod; r = g.r; big = g.big
    for sd in range(4):
        lo = g.lod = 1 if big and sd == 2 else lo0
        ax, en, half, off = [(V(1, 0, 0), V(0, 0, -1), hx, hz), (V(0, 0, 1), V(1, 0, 0), hz, hx), (V(1, 0, 0), V(0, 0, 1), hx, hz), (V(0, 0, 1), V(-1, 0, 0), hz, hx)][sd]
        n = bays[sd % 2]; o = V(cx, y0, cz) + en * off; W = lambda u, y, d=0.: o + ax * u + UP * y + en * d; edge = np.linspace(-half, half, n + 1); R3 = np.array([ax, UP, en]); yb = h * wood
        for i, u in enumerate(edge):
            if lo and not lod_posts and 0 < i < n: continue
            if i == n and sd % 2 == 0 or 0 <= i < n or True: g.beam(slot, W(u, .0, -.04), W(u, h * (1 if g.mask is None else 1.15), -.04), post, post, g.tint(.95 * colw, .1, .25), up=ax, warp=.012, caps=g.mask is not None)
        for y, w, d in ((.09, .2, .05), (yb, .15, .035), (h * .80, .13, .03), (h - .1, .22, .06)):
            if lo and y == h * .8: continue
            g.beam(slot, W(-half - .1, y, d - .04), W(half + .1, y, d - .04), w, .17, g.tint(.92 * colw, .1, .25), caps=not lo, warp=.01)
        for i in range(n):
            a, b = edge[i] + post / 2, edge[i + 1] - post / 2; open_ = (sd, i) in win
            if lo == 0:         # boards laid over each other, with cover strips
                k = max(2, int((yb - .2) / (.2 if not big else .3))); ys = np.linspace(.17, yb - .05, k + 1)
                for y, y2 in zip(ys[:-1], ys[1:]):
                    if r.random() < damage * .35: continue
                    g.box('wood', W((a + b) / 2, (y + y2) / 2, -.035), (b - a, y2 - y + .025, .025), ax=R3, ch=.006 if not big else 0, t=g.tint(.62, -.1, .3, .16))
                for u in (a + (b - a) / 3, a + (b - a) * 2 / 3) if not big else (): g.beam('wood', W(u, .17, -.01), W(u, yb - .05, -.01), .05, .03, g.tint(.6, 0, .3), up=ax, ch=0, caps=False)
            else: g.box('wood', W((a + b) / 2, yb / 2, -.05), (b - a, yb, .04), ax=R3, ch=0, t=(.6, -.1, .4, .5))
            t0, t1 = yb + .06, h - .2
            if open_:
                wa, wb = (a + .12, b - .12); ph = h * .8 - .06
                if lo: g.box('wood', W((wa + wb) / 2, (t0 + ph) / 2, -.09), (wb - wa, ph - t0, .02), ax=R3, ch=0, t=(.16, 0, .3, .5))
                else:
                    nb = max(3, int((wb - wa) / .17))
                    for k in range(nb + 1):
                        if r.random() < damage * .3: continue
                        u = wa + (wb - wa) * k / nb; g.beam(slot, W(u, t0, -.04), W(u, ph, -.04), .065, .065, g.tint(.8 * colw, 0, .3), up=ax, ch=.0, caps=False)
                    for u, u2 in ((a, wa - .03), (wb + .03, b)): g.box('plaster', W((u + u2) / 2, (t0 + ph) / 2, -.07), (u2 - u, ph - t0, .08), ax=R3, ch=0, t=g.tint(plaster, .1, .35))
                    if back: g.box('wood', W((wa + wb) / 2, (t0 + ph) / 2, -.45), (wb - wa + .3, ph - t0 + .3, .04), ax=R3, ch=0, t=(.1, 0, .2, .5))      # black room behind
                    if shutters and r.random() < .75:
                        an = r.uniform(.5, .95); d = en * math.sin(an) - UP * math.cos(an); L = ph - t0; g.box('wood', W((wa + wb) / 2, ph + .02, .06) + d * L / 2, (wb - wa, L, .035), ax=np.array([ax, d, unit(np.cross(ax, d))]), ch=.01, t=g.tint(.75, 0, .3))
                        for u in (wa + .1, wb - .1): g.beam('wood', W(u, t0, .0), W(u, ph, .06) + d * L * .85, .025, .025, ch=0, caps=False)
                    if not back: g.life['openings'].append([W(u, y, 0).tolist() for u, y in ((wa, t0), (wb, t0), (wb, ph), (wa, ph))])
                t0b = ph
            else: t0b = t0
            # plaster in small cells; where it has come off, the earth and lath behind it show
            c = (.28 if not big else .5) if lo == 0 else 3; nu, nv = max(2, int((b - a) / c) + 2), max(2, int((t1 - t0b) / c) + 2); U, Vv = np.meshgrid(np.linspace(a, b, nu), np.linspace(t0b, t1, nv), indexing='ij'); P = o + ax * U[..., None] + UP * Vv[..., None] - en * .05
            if lo == 0:
                q = P + r.normal(0, .035, P.shape) * (ax + UP); P[1:-1, 1:-1] = q[1:-1, 1:-1]; cen = (P[:-1, :-1] + P[1:, 1:]) / 2; ns = fbm(cen.reshape(-1, 3), .9, 21).reshape(cen.shape[:2]); low = 1 - (Vv[:-1, :-1] - t0b) / max(t1 - t0b, .1); keep = ns + low * .12 < 1.0 - damage * .62
                P += en * (.012 * (noise(P.reshape(-1, 3), 1.3, 4).reshape(P.shape[:2]) - .5))[..., None]
                tt = np.tile(g.tint(plaster, .15, .22), (nu * nv, 1)); d_ = fbm(P.reshape(-1, 3) * [1, .25, 1], 1.6, 8); tt[:, 0] *= .9 + .18 * d_; tt[:, 2] = np.clip(tt[:, 2] + (d_ - .5) * .6, 0, 1)
                g.grid('plaster', P, en, tt, keep)
                if not keep.all():
                    g.grid('earth', P - en * .03, en, (1.25, .5, .2, r.random()))
                    for y in np.arange(t0b + .1, t1, .13): g.beam('wood', W(a, y, -.066), W(b, y, -.066), .02, .02, ch=0, caps=False, t=(1.1, .4, .2, .5))
                if inner: g.grid('plaster', P - en * .1, -en, g.tint(plaster * .85, .2, .4))
            else: g.grid('plaster', P, en, (plaster * .95, .1, .35, .5))
    g.lod = lo0

# ---------------------------------------------------------------- roofs
def lifter(h0, up, reach=2.2, run=3.): return lambda x, d: up * np.clip(1 - d / run, 0, 1) ** 2 * np.clip(1 - (h0 - d - abs(x)) / reach, 0, 1.3) ** 2
def skirt(g, cx, cz, ye, ax, az, run, rise, up=.35, wall=1.3, heads=1, hr=.12, **k):
    """hipped roof running round a building. eave half sizes ax, az"""
    prof = lambda d: rise * (.62 * d / run + .38 * (d / run) ** 2); out = []
    for ex, en, h0, R0 in ((V(1, 0, 0), V(0, 0, 1), ax, az), (V(0, 0, 1), V(1, 0, 0), az, ax), (V(1, 0, 0), V(0, 0, -1), ax, az), (V(0, 0, 1), V(-1, 0, 0), az, ax)):
        out.append(g.roof(V(cx, ye, cz), ex, en, R0, h0, lambda x, h0=h0: np.minimum(run, h0 - np.abs(x)), prof, lifter(h0, up, 2.2, run), wall=wall, **k))
    for i, s in ((0, 1), (0, -1), (2, 1), (2, -1)):
        h0 = ax; p = g.hip(out[i], h0, run, s, hr); d = unit((p[0] - p[1]) * [1, 0, 1]); 
        if heads: ornament(g, p[0] + UP * hr * .9 + d * .1, d, heads)
    return out
def ornament(g, p, d, size, lv=None):
    lv = (1 if size > (.55 if not g.big else .84) else 2) if lv is None else lv
    if g.lod: lv = 2
    if g.lod and size < .4: return
    g.mesh('metal', HEAD[lv], p, look(unit(np.asarray(d, float) * [1, 0, 1] + UP * .25)), size, g.tint(.8, -.2, .55))
def irimoya(g, cx, cz, ye, aL, aS, H, axis='x', up=.4, wall=1.3, rg=.46, dragon=0., gov=.4, heads=.5, hr=.13, plaster=1., **k):
    """hip-and-gable roof; axis = direction of the ridge. aL half eave length along the ridge, aS across. Returns ridge height"""
    L, S = (V(1, 0, 0), V(0, 0, 1)) if axis == 'x' else (V(0, 0, 1), V(1, 0, 0)); C = V(cx, ye, cz); run = aS * rg; gl = aL - run + gov
    prof = lambda d: H * (.62 * d / aS + .38 * (d / aS) ** 2); out = []
    for en in (S, -S): out.append(g.roof(C, L, en, aS, aL, lambda x: np.where(np.abs(x) <= gl, aS, np.minimum(run, aL - np.abs(x))), prof, lifter(aL, up, 2.4, run), wall=wall, **k))
    for en in (L, -L): out.append(g.roof(C, S, en, aL, aS, lambda x: np.minimum(run, aS - np.abs(x)), prof, lifter(aS, up, 2.4, run), wall=wall, **k))
    for i in (0, 1):
        for s in (1, -1):
            p = g.hip(out[i], aL, run, s, hr); d = unit((p[0] - p[1]) * [1, 0, 1])
            if heads: ornament(g, p[0] + UP * hr * .9 + d * .1, d, heads)
            d = np.linspace(run * .95, aS * .97, 6); q = out[i](np.full(6, s * (gl - .28)), d) + UP * hr * .7; pr, nn = g.rect(hr * 2.6, hr * 2.2, .02); g.sweep('rooftile', q, pr, nn, g.tint(.9, 0, .45))      # ridge along the gable edge
            if heads and g.lod == 0: ornament(g, q[0] + UP * hr, S * (1 if i == 0 else -1), heads * .8, 2)
    yr = ye + H; e = gl + .02; g.ridge(C + UP * (H + .16) - L * e, C + UP * (H + .16) + L * e, hr * 1.5, .22)
    for s in (1, -1):      # gable ends: plaster, barge boards along the roof line, a carved pendant
        d = np.linspace(run * .9, aS, 9 if g.lod == 0 else 4); xg = s * (aL - run - .12); base = ye + prof(np.array([run]))[0] - .1
        for sg in (1, -1):
            zz = (aS - d) * sg; top = ye + prof(d) - .1; P = np.stack([C + L * xg + S * z + UP * (np.linspace(base, t, 4) - ye)[:, None] for z, t in zip(zz, top)]); g.grid('plaster', P, L * s, g.tint(plaster, .1, .35))
            b = np.array([C + L * s * (gl - .03) + S * z + UP * (t - ye - .1) for z, t in zip(zz, top)]); pr, nn = g.rect(.09, .3, .015 if g.lod == 0 else 0); g.sweep('wood', b, pr, nn, g.tint(.75, 0, .3))
        if g.lod == 0:
            for t in np.arange(-aS * .4, aS * .41, .28):       # upright bars in front of the plaster
                hh = ye + float(prof(np.array([aS - abs(t)]))[0]) - .3
                if hh > base + .1: g.beam('wood', V(0, base, 0) + (C + L * (xg + s * .05) + S * t) * [1, 0, 1], V(0, hh, 0) + (C + L * (xg + s * .05) + S * t) * [1, 0, 1], .07, .05, ch=0, caps=False, up=S)
            g.box('wood', C + L * s * (gl + .03) + UP * (H - .62), (.07, .42, .34) if axis == 'x' else (.34, .42, .07), ch=.03, t=g.tint(.7, 0, .3))
        if dragon: g.mesh('gilt', RDRAGON[1 if g.lod == 0 and dragon < 1.2 else 2 if g.lod else 0], C + L * s * (gl - .55 * dragon) + UP * (H + .3 + hr * 2.2), look(L * s), dragon, g.tint(1, 0, .4))
        else: ornament(g, C + L * s * (gl + .1) + UP * (H + .42), L * s, .62)
    return yr
def pyramid(g, cx, cz, ye, a, H, up=.4, wall=1.2, hr=.13, **k):
    skirt(g, cx, cz, ye, a, a, a - .12, H, up, wall, .5, hr, **k); g.lathe('gilt', (cx, ye + H - .1, cz), [(.42, 0), (.42, .22), (.3, .28), (.3, .4), (.16, .5), (.22, .62), (.24, .78), (.14, .95), (.07, 1.05), (.05, 1.6), (0, 1.9)], 14, g.tint(1, 0, .4))
def dormer(g, c, en, w, h, depth, pitch=.3, hr=.1, curved=False, plaster=1., r=.075, **k):
    """small gable on a roof (curved: the soft wave shape over a great door). c = middle of its front edge at the foot"""
    c, en = np.asarray(c, float), np.asarray(en, float); ex = unit(np.cross(UP, en)); lo = g.lod
    if curved:
        q = np.linspace(-1, 1, 61); y = h * (np.exp(-(q / .42) ** 2) * .95 + .10 * abs(q) ** 3); pts = np.stack([q * w, y], 1); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); n = int(L[-1] / pitch) if lo == 0 else 12; sN = lambda s: np.stack([np.interp(s, L, pts[:, 0]), np.interp(s, L, pts[:, 1])], 1)
        s_ = np.linspace(0, L[-1], n + 1); e = sN(s_); m = sN((s_[1:] + s_[:-1]) / 2)
        for i in range(n):
            t = g.tint(1, 0, .35); a, b = c + ex * e[i, 0] + UP * e[i, 1], c + ex * e[i + 1, 0] + UP * e[i + 1, 1]; nn = np.cross(b - a, en); nn = unit(nn * np.sign(nn @ UP)); g.grid('rooftile', np.array([[a, a - en * depth], [b, b - en * depth]]), nn, t)
            g.grid('wood', np.array([[a, a - en * depth], [b, b - en * depth]]) - UP * .12, -nn, (.8, 0, .3, .5))
            if lo == 0:
                p = c + ex * m[i, 0] + UP * m[i, 1]; pr, nr = g.circ(r, 5, 0, math.pi); K = max(2, int(depth / .33)); path = p - en * np.linspace(0, depth, K)[:, None]; g.sweep('rooftile', path, pr, nr, t, up=nn, closed=False); g.lathe('rooftile', p + nn * .01, [(r * 1.15, 0), (r * 1.1, .03), (.0, .035)], 8, t, tilt=np.array([ex, en, UP]))
        bp = np.array([c + ex * x + UP * (yy - .16) + en * .02 for x, yy in pts[::3 if lo == 0 else 6]]); pr, nn = g.rect(.12, .3, .02 if lo == 0 else 0); g.sweep('lacquer', bp, pr, nn, g.tint(.9, 0, .3))
        P = np.stack([np.stack([c + ex * x - en * .25 + UP * v for v in np.linspace(-.1, max(yy - .15, -.1), 4)]) for x, yy in pts[::4]]); g.grid('plaster', P, en, g.tint(plaster, .1, .3))
        g.ridge(c + UP * (h * .95 + .12) + en * .05, c + UP * (h * .95 + .12) - en * depth, hr * 1.4, .05); ornament(g, c + UP * (h * .95 + .3) + en * .15, en, .9, 1)
        return
    prof = lambda d: h * (.7 * d / w + .3 * (d / w) ** 2)
    for s in (1, -1): g.roof(c - en * depth / 2, en, ex * s, w, depth / 2, lambda x: np.full(np.shape(x), w), prof, lambda x, d: 0 * x * d, pitch=pitch, r=r, under=lo == 0, rafters=False, caps=False, eave=False, **k)
    d = np.linspace(0, w, 7 if lo == 0 else 3)
    for s in (1, -1):
        zz = (w - d) * s; P = np.stack([np.stack([c + ex * z - en * .5 + UP * v for v in np.linspace(-.15, t - .08, 3)]) for z, t in zip(zz, prof(d))]); g.grid('plaster', P, en, g.tint(plaster, .1, .3))
        b = np.array([c + ex * z - en * .02 + UP * (t - .12) for z, t in zip(zz, prof(d))]); pr, nn = g.rect(.09, .26, .012 if lo == 0 else 0); g.sweep('wood', b, pr, nn, g.tint(.7, 0, .3))
    g.ridge(c + UP * (h + .1) + en * .03, c + UP * (h + .1) - en * depth, hr * 1.3, .06); ornament(g, c + UP * (h + .25) + en * .1, en, .5)

# ---------------------------------------------------------------- things
def stone_lantern(g, x, z, y=0., k=1., yaw=0., broken=False, light=True):
    t = lambda: g.tint(1, .0, .55, .08); c = lambda h: (x, y + h * k, z); S = lambda p: [(a * k, b * k) for a, b in p]; a = yaw
    g.lathe('granite', c(0), S([(.40, 0), (.40, .1), (.36, .14), (.34, .14), (.28, .26), (.17, .3)]), 6, t(), True, a0=a)
    g.lathe('granite', c(.3), S([(.145, 0), (.125, .28), (.15, .3), (.15, .37), (.125, .39), (.14, .72)]), 12, t(), False)
    if broken:   # the upper half lies beside it
        T = look(V(.5, -.2, .8), V(1, .4, 0)); g.lathe('granite', (x + .1, y + .2 * k, z + .42), S([(.5, 0), (.52, .07), (.33, .2), (.14, .33), (0, .35)]), 6, t(), True, a0=a, tilt=T); return
    g.lathe('granite', c(1.02), S([(.14, 0), (.33, .1), (.35, .12), (.35, .19), (.26, .2)]), 6, t(), True, a0=a)
    for j in range(6): b = a + j * math.pi / 3; g.box('granite', (x + .2 * k * math.cos(b), y + 1.36 * k, z + .2 * k * math.sin(b)), (.075 * k, .3 * k, .075 * k), ax=[(math.cos(b), 0, math.sin(b)), UP, (-math.sin(b), 0, math.cos(b))], ch=.008, t=t())
    g.lathe('granite', c(1.49), S([(.24, 0), (.5, .015), (.52, .075), (.34, .17), (.2, .28), (.1, .34), (.1, .38), (.15, .4), (.13, .48), (.05, .56), (0, .6)]), 6, t(), True, a0=a)
    for j in range(6): b = a + j * math.pi / 3; g.mesh('granite', HEAD[2], (x + .5 * k * math.cos(b), y + 1.54 * k, z + .5 * k * math.sin(b)), look(V(math.cos(b), .5, math.sin(b))), .13 * k, t()) if k > 1.2 else None
    if light: g.life['lanterns'].append(dict(p=[x, y + 1.36 * k, z], kind='stone', k=k))
def bowl(g, x, z, y=0., k=1., stand=True):
    t = g.tint(.35, .3, .5); R = .42 * k; h = .95 * k if stand else .12
    if stand:
        for j in range(3):
            a = j * 2.094 + .5; ca, sa = math.cos(a), math.sin(a); g.log('iron', D.curve([(x + ca * .5 * k, y, z + sa * .5 * k), (x + ca * .3 * k, y + .45 * k, z + sa * .3 * k), (x + ca * .43 * k, y + 1.05 * k, z + sa * .43 * k)], 7), .032 * k, t, 6)
        g.lathe('iron', (x, y + .42 * k, z), [(.3 * k, 0), (.33 * k, 0), (.33 * k, .04), (.3 * k, .04), (.3 * k, 0)], 14, t)
    g.lathe('iron', (x, y + h - .12 * k, z), [(.08 * k, 0), (.3 * k, .08 * k), (R, .28 * k), (R * 1.08, .3 * k), (R * 1.08, .34 * k), (R * .96, .34 * k)], 16, t)
    P, F = D.ball((0, 0, 0), 1, 14); g.lathe('iron', (x, y + h + .17 * k, z), [(R * .97, .04), (R * .6, .09), (0, .13)], 14, (.25, .2, .2, .5))
    for j in range(7): a = g.r.uniform(0, 6.28); l = g.r.uniform(.2, .36) * k; b = a + g.r.uniform(-1, 1); q = V(x + math.cos(a) * .12, y + h + .3 * k, z + math.sin(a) * .12); g.log('iron', [q - V(math.cos(b), .25, math.sin(b)) * l * .5, q + V(math.cos(b), .25, math.sin(b)) * l * .5], .035 * k, (.3, .3, .2, .5), 5)
    g.life['bowls'].append(dict(p=[x, y + h + .22 * k, z], k=k))
def banner(g, x, z, y=0., side=1, yaw=0., h=4.2, kind=0, torn=.5, w=.72, tilt=0.):
    """tall narrow war banner on a pole with a cross arm"""
    f = unit(V(math.sin(yaw), 0, math.cos(yaw))) * side; top = V(x + tilt * h, y + h, z); g.log('wood', [(x, y, z), (x + tilt * h / 2, y + h / 2, z), top], .035, g.tint(.8, .1, .3), 7); a = top - UP * .18
    g.log('wood', [a - f * .06, a + f * (w + .08)], .018, g.tint(.8, 0, .3), 6); g.life['flags'].append(dict(p=(a + f * .03 - UP * .03).tolist(), d=f.tolist(), w=w, h=min(2.9, h - 1), kind=kind, torn=torn, hang=0)); g.box('granite', (x, y + .11, z), (.34, .24, .34), ch=.04, jit=.02)
def crate(g, x, z, y, k=.6, yaw=0.):
    A = AX(yaw); c = V(x, y + k / 2, z); g.box('wood', c, (k * .94,) * 3, A, ch=.01, t=g.tint(.9, .1, .3))
    for s1 in (-1, 1):
        for s2 in (-1, 1):
            g.box('wood', c + A[0] * s1 * k * .45 + A[2] * s2 * k * .45, (k * .13, k, k * .13), A, ch=.01, t=g.tint(.75)); g.box('wood', c + UP * s1 * k * .44 + A[2] * s2 * k * .47, (k, k * .12, k * .06), A, ch=.008, t=g.tint(.75)); g.box('wood', c + UP * s1 * k * .44 + A[0] * s2 * k * .47, (k * .06, k * .12, k), A, ch=.008, t=g.tint(.75))
def barrel(g, x, z, y, k=1., lying=None):
    pr = [(.24, 0), (.27, .12), (.29, .3), (.29, .42), (.27, .6), (.24, .72)]; T = None if lying is None else np.array([V(0, 1, 0), unit(V(math.cos(lying), 0, math.sin(lying))), unit(V(-math.sin(lying), 0, math.cos(lying)))]); c = (x, y + (.28 * k if lying is not None else 0), z)
    g.lathe('wood', c, [(a * k, b * k) for a, b in pr], 14, g.tint(.95, .2, .3), tilt=T); g.lathe('wood', c, [(.22 * k, .69 * k), (0, .69 * k)], 14, g.tint(.8, .1, .3), tilt=T)
    for h, rr in ((.1, .272), (.2, .287), (.52, .287), (.62, .272)): g.lathe('wood', c, [(rr * k, (h - .02) * k), ((rr + .012) * k, (h - .015) * k), ((rr + .012) * k, (h + .015) * k), (rr * k, (h + .02) * k)], 14, (1.2, .5, .1, .5), tilt=T)
def rack(g, x, z, y, yaw):
    A = AX(yaw); c = V(x, y, z)
    for s in (-1, 1): g.beam('wood', c + A[0] * s * .6, c + A[0] * s * .6 + UP * 1.15, .08, .08, up=A[2]); g.beam('wood', c + A[0] * s * .6 - A[2] * .2, c + A[0] * s * .6 + A[2] * .25, .09, .08)
    for h in (.45, 1.05): g.beam('wood', c - A[0] * .72 + UP * h, c + A[0] * .72 + UP * h, .06, .05)
    for i in range(4):
        u = -.45 + i * .3; q = c + A[0] * u; g.log('wood', [q + A[2] * .24, q - A[2] * .12 + UP * 2.], .018, g.tint(.7, .5, .1), 6); tip = q - A[2] * .12 + UP * 2.; g.mesh('iron', D.cones([(tip, tip + UP * .3 - A[2] * .05, A[0] * .028, A[2] * .009)]), (0, 0, 0), t=(1.6, -.4, .1, .5))
def rubble(g, pts, size=(.2, .55), slot='granite', col=(1, 0, .4)):
    r = g.r
    for x, y, z in pts:
        k = r.uniform(*size); q = unit(r.normal(0, 1, 3)); A = look(q, unit(r.normal(0, 1, 3))); g.box(slot, (x, y + k * .28, z), (k * r.uniform(.7, 1.3), k * r.uniform(.5, .9), k), A, ch=.05, t=g.tint(*col), jit=k * .08, free=True)

# ---------------------------------------------------------------- gatehouses
W0 = lambda H: (lambda v: 4.05 + .32 * np.clip((H - v) / H, 0, 3) ** 1.35)   # half width of the stone base at height v
def gatehouse(i, lod):
    r = np.random.default_rng(40 + i); H = 5.0; Bz = 5.5; low = -7.5; wf = W0(H); mask = None; ruin, half = i == 2, i == 4
    if ruin:
        def mask(p):   # walls end in a broken line, a few posts stand
            n = fbm(p * [1, 0, 1], .42, 5); lim = 4.35 + 3.4 * np.clip(n - .42, 0, 1) * 2 * (1 + 1.2 * (p[:, 0] < -1.) * (p[:, 2] < 1)); return (p[:, 1] < lim) | ((np.abs(p[:, 0]) < 2.2) & (p[:, 1] < 4.32))
    if half:
        def mask(p):   # the right side has fallen into the valley
            n = fbm(p, .8, 7) - .5; cut = 1.1 + 1.5 * n - .28 * (p[:, 1] - 5) - .12 * p[:, 2]; return (p[:, 0] < cut) | (p[:, 1] < 4.5 + 1.3 * n - np.clip(p[:, 0] - 2.4, 0, 9) * .45) | ((p[:, 1] < 4.35) & (np.abs(p[:, 0]) < 2.3))
    g = Group(f'tower{i}', lod, 100 + i, mask); warm = {1: 0., 2: .3, 3: -.25, 4: .15, 5: .1}[i]; col = (1.0, warm, .35 if i != 2 else .5); lo = lod > 0
    # window holes in the long walls, seen from inside above the side platforms
    win = [(-3.55, -2.65), (-1.35, -.45), (1.05, 1.95)]; wy = (2.15, 3.35)
    if i in (1, 5): win = win[:2]
    P_H = 3.9                                     # square porch at the way out
    # --- outer faces
    capk = dict(col=col)
    wall_z(g, -Bz, -1, wf, low, 0, (rect_block(-2.95, 2.95, -9, -.02),), ch=(.45, .7), ln=(.6, 1.3), sub=0, **capk) if not lo else wall_z(g, -Bz, -1, wf, low, 0, col=col)
    wall_z(g, Bz, 1, wf, low, 0, (rect_block(-2.95, 2.95, -9, -.02),), ch=(.45, .7), ln=(.6, 1.3), sub=0, **capk) if not lo else wall_z(g, Bz, 1, wf, low, 0, col=col)
    wall_z(g, -Bz, -1, wf, 0, H, (arch_blocks(),), (2.2,), sub=2, **capk)
    pw = 1.95
    wall_z(g, Bz, 1, wf, 0, H, (rect_block(-pw, pw, 0, P_H + .32),), (P_H + .32,), sub=2, **capk)
    for s in (-1, 1):
        B = [rect_block(a - .1, b + .1, wy[0] - .14, wy[1] + .16) for a, b in win]; sn = (0, wy[0] - .14, wy[1] + .16)
        wall_x(g, s, wf, -Bz, Bz, 0, H, B, sn[1:], sub=1, **capk); wall_x(g, s, wf, -Bz, Bz, low, 0, ch=(.45, .7), ln=(.6, 1.3), sub=0, **capk)
    # --- solid middle, 5 cm behind the faces, in steps that follow the lean
    ys = [low, -4.5, -2, 0, 2.0, 3.6, H - .02]
    for a, b in zip(ys[:-1], ys[1:]):
        for s in (-1, 1):
            o0, o1 = wf(a) - .07, wf(b) - .07; inn = 3.45 if a >= 0 else 1.
            hs = [(p, q) for p, q in win] if a >= 0 else []; zs = sorted({-Bz + .06, Bz - .06, *[e for h in hs for e in h]})
            for z0, z1 in zip(zs[:-1], zs[1:]):
                seg = [(a, b)] if not any(h[0] < (z0 + z1) / 2 < h[1] for h in hs) else [(p, q) for p, q in ((a, min(b, wy[0])), (max(a, wy[1]), b)) if q - p > .01]
                for p, q in seg:
                    x = lambda v: o0 + (o1 - o0) * (v - a) / (b - a); g.hexa('granite', [(s * xx, y, z) for y, xo in ((p, x(p)), (q, x(q))) for xx in (inn, xo) for z in (z0, z1)], 0, (.55, warm, .5, .5))
    if low < 0: g.slab('granite', -2.9, 2.9, low, -.35, -Bz + .1, Bz - .1, ch=0, t=(.5, 0, .5, .5), free=True)
    core(g, 'z', -Bz + .06, -4.42, (-4.0, 4.0, 0, H - .05), [(-2., 2., 0, 4.2)]); arch(g, -Bz, -4.4, col=col)
    core(g, 'z', 2.92, 3.68, (-3.5, 3.5, 0, H - .05), [(-2., 2., 0, 4.2)]); arch(g, 2.9, 3.68, proud=.03, col=col, n=13)
    core(g, 'z', 3.68, Bz - .06, (-4.0, 4.0, 0, H - .05), [(-1.7, 1.7, 0, P_H)])
    for s in (-1, 1):                              # stones on the sides of the porch, timber posts and the great lintel
        if not lo: wall_x(g, s, lambda v: np.full(np.shape(v), 1.67), 3.72, Bz - .28, 0, P_H, out=-1, sub=0, ch=(.35, .5), col=(.9, warm, .4), rim=.03, bulge=.006)
        g.slab('wood', s * 1.72, s * 2.06, 0, P_H + .02, Bz - .3, Bz + .06, ch=.03, t=g.tint(.9, .1, .3), free=True)
    g.box('wood', (0, P_H + .17, Bz - .1), (4.7, .36, .42), ch=.035, t=g.tint(.85, .1, .3), free=True); g.slab('wood', -1.68, 1.68, P_H - .02, P_H + .05, 3.7, Bz - .3, ch=0, t=(.6, 0, .3, .5), free=True)
    if not lo:
        for x in (-1.2, -.4, .4, 1.2): g.box('metal', (x * 1.55, P_H + .17, Bz + .125), (.13, .13, .05), AX(0), ch=.04, t=g.tint(.45, .2, .5), free=True)
        for s in (-1, 1): g.slab('granite', s * 1.62, s * 2.3, -.05, .1, Bz - .4, Bz + .35, ch=.03, t=g.tint(.95, 0, .4), free=True)
    # --- the hall between the arches: raised guard floors at both sides, posts, beams, stairs
    if not lo:
        for s in (-1, 1):
            B = [rect_block(a - .1, b + .1, wy[0] - .12, wy[1] + .14) for a, b in win]; wall_x(g, s, lambda v: np.full(np.shape(v), 3.4), -4.35, 2.9, 1.05, 4.95, B, (wy[0] - .12, wy[1] + .14), out=-1, sub=1, col=(.95, warm, .3), rim=.035, bulge=.015)
            for a, b in win:
                for z, d in ((a - .1, 1), (b + .1, -1)): g.slab('granite', s * 3.36, s * (wf(3) + .02), wy[0] - .13, wy[1] + .14, z, z + d * .2, ch=.03, t=g.tint(.95, warm, .3))
                g.slab('granite', s * 3.34, s * (wf(2.1) + .07), wy[0] - .13, wy[0] + .05, a - .12, b + .12, ch=.035, t=g.tint(1, warm, .35)); g.slab('granite', s * 3.36, s * (wf(3.4) + .03), wy[1] - .04, wy[1] + .15, a - .12, b + .12, ch=.035, t=g.tint(1, warm, .3))
                window_frame(g, 'x', 0, (a + .1, b - .1), wy[0] + .05, wy[1] - .04, s * 3.82, s * 3.95)
                g.life['openings'].append([[s * 3.4, y, z] for y, z in ((wy[0] + .1, a + .15), (wy[0] + .1, b - .15), (wy[1] - .1, b - .15), (wy[1] - .1, a + .15))])
            # platform
            for k in range(12): z0 = -4.38 + k * 7.26 / 12; g.slab('wood', s * 1.56, s * 3.42, 1.06, 1.12, z0 + .006, z0 + 7.26 / 12 - .006, ch=.008, t=g.tint(.95, .1, .25, .16))
            for k in range(18): z0 = -4.38 + k * 7.26 / 18; g.slab('wood', s * 1.585, s * 1.62, .16, 1.06, z0 + .004, z0 + 7.26 / 18 - .004, ch=.006, t=g.tint(.72, .0, .4, .18))
            g.slab('wood', s * 1.55, s * 1.74, 0, .17, -4.38, 2.88, ch=.02, t=g.tint(.8, 0, .5)); g.slab('wood', s * 1.545, s * 1.7, .97, 1.075, -4.38, 2.88, ch=.02, t=g.tint(.85, .1, .3))
            g.slab('granite', s * 1.7, s * 3.45, -.05, 1.0, -4.4, 2.92, ch=0, t=(.4, 0, .5, .5))
            for z in (-4.2, -1.85, .5, 2.72):
                x = s * 1.7; g.beam('wood', (x, 1.1, z), (x, 4.35, z), .21, .21, g.tint(.9, .15, .2), ch=.025, warp=.012, up=V(1, 0, 0))
                g.beam('wood', (s * 1.66, 3.88 + .05, z), (s * 2.5, 3.35, z), .1, .13, g.tint(.8, .1, .25)) if z in (-1.85, .5) else None
        for z in (-4.2, -1.85, .5, 2.72): g.log('wood', D.curve([(-3.5, 4.08, z), (-1.2, 4.12 + r.uniform(0, .05), z + .04), (1.2, 4.12 + r.uniform(0, .05), z - .04), (3.5, 4.08, z)], 11), .155, g.tint(.8, .2, .25), 10)
        for x in np.arange(-3.1, 3.2, .62): g.beam('wood', (x, 4.3, -4.45), (x, 4.3, 2.95), .1, .13, g.tint(.8, .1, .25), warp=.02)
        miss = {1: .06, 2: .75, 3: .1, 4: .35, 5: .0}[i]
        for k in range(34):                        # boards of the upper floor; missing ones let light and dust fall in
            z = -4.45 + (k + .5) * 7.42 / 34; hatch = (-3.2, -1.95) if -3.2 < z < -1.9 and i != 2 else None; x = -3.5
            while x < 3.45:
                x1 = min(3.5, x + r.uniform(1.6, 3.4)); parts = [(x, x1)] if not hatch else [(x, min(x1, hatch[0])), (max(x, hatch[1]), x1)]
                for a, b in parts:
                    if b - a > .15 and r.random() > miss: g.slab('wood', a + .004, b - .004, 4.365, 4.41, z - .105, z + .105, ch=.006, t=g.tint(.85, .1, .3, .18))
                x = x1
        # steep stair on the left platform
        a, b = V(-2.55, 1.12, -.75), V(-2.55, 4.4, -2.85); 
        if i != 2:
            for dx in (-.34, .34): g.beam('wood', a + V(dx, 0, 0), b + V(dx, 0, 0), .06, .22, g.tint(.85, .1, .25))
            for k in range(1, 12): q = a + (b - a) * k / 12; g.slab('wood', q[0] - .32, q[0] + .32, q[1] - .02, q[1] + .02, q[2] - .11, q[2] + .11, ch=.008, t=g.tint(1, .15, .15))
        # what the guards left behind
        rack(g, 3.02, -1.0 if i != 4 else -3.2, 1.12, math.pi / 2); barrel(g, 2.95, 2.3, 1.12); barrel(g, 2.35, 2.45, 1.12, .9) if i % 2 else barrel(g, 2.5, 2.2, 1.12, 1, .6); crate(g, -2.95, 2.3, 1.12, .7, .15); crate(g, -2.9, 2.32, 1.82, .5, -.3) if i in (1, 3, 5) else None; crate(g, 2.9, -3.75, 1.12, .62, .1)
        ls = [(-1.05, -2.9), (1.05, -.6), (-1.05, 1.6)] if i != 2 else [(1.05, -.6)]
        for x, z in ls: g.life['lanterns'].append(dict(p=[x * 1.95, 3.55, z], kind='paper', k=1., hang=.5)); g.beam('iron', (x * 1.95, 3.56, z), (x * 1.95, 4.3, z), .012, .012, (.5, 0, .3, .5), ch=0)
        for s in (-1, 1): g.life['lanterns'].append(dict(p=[s * 2.42, 2.78, -Bz - .42], kind='paper', k=1.15, hang=.35)); g.beam('wood', (s * 2.42, 3.2, -Bz + .05), (s * 2.42, 3.2, -Bz - .55), .07, .08, g.tint(.8)); g.beam('iron', (s * 2.42, 2.8, -Bz - .42), (s * 2.42, 3.17, -Bz - .42), .012, .012, (.5, 0, .3, .5), ch=0)
        g.life['openings'].append([[x, y, 3.7] for x, y in ((-1.3, .1), (1.3, .1), (1.15, 3.1), (-1.15, 3.1))])
    # --- top of the stone base
    for s in (-1, 1):
        for z0 in np.arange(-Bz - .08, Bz, .92 if not lo else 11.1): L = .91 if not lo else 11.1; g.slab('granite', s * (wf(H) - .55), s * (wf(H) + .09), H - .03, H + .16, z0, min(z0 + L, Bz + .08), ch=.03, t=g.tint(1.02, warm, .45))
        for x0 in np.arange(-4.1, 4.1, .92 if not lo else 8.2): L = .91 if not lo else 8.2; g.slab('granite', x0, min(x0 + L, 4.14), H - .03, H + .16, s * (Bz - .55), s * (Bz + .09), ch=.03, t=g.tint(1.02, warm, .45))
    if lo: g.slab('wood', -3.5, 3.5, 4.35, 4.42, -4.45, 2.95, ch=0, t=(.7, 0, .3, .5)) if i != 2 else None
    if not lo: core(g, 'z', 2.95, 3.0, (-3.5, 3.5, 4.36, H), []); 
    # --- upper floors
    y = H + .14; K = dict(pitch=.31, tile=.42, r=.085, seg=3); hz = 5.1
    if i == 1:
        storey(g, 0, 0, y, 3.75, hz, 2.75, (4, 5), win={(0, 1), (0, 2), (2, 1), (2, 2), (1, 1), (1, 3), (3, 1), (3, 3)}, damage=.28, inner=True, back=False, shutters=True)
        irimoya(g, 0, 0, y + 2.55, 5.25, 6.6, 3.5, 'x', .5, 1.45, .4, **K) if False else irimoya(g, 0, 0, y + 2.5, 6.6, 5.25, 3.3, 'z', .5, 1.45, .44, **K)
    elif i == 2:
        storey(g, 0, 0, y, 3.75, hz, 2.6, (4, 5), win={(3, 1), (0, 1)}, damage=.75, inner=True, back=False)
        for a, b in (((-3.6, 5.2, -3.), (-1.7, 7.9, -4.6)), ((3.4, 5.2, 1.0), (.3, 5.3, 3.9)), ((-3.5, 5.1, 2.), (2.6, 4.6, 1.2))): g.beam('wood', a, b, .2, .2, g.tint(.45, 0, .5), warp=.05, free=True) if not lo else None
        rubble(g, [(r.choice([-1, 1]) * r.uniform(1.95, 3.2), 1.12, r.uniform(-4, 2.6)) for _ in range(26)], (.12, .4)) if not lo else None
    elif i == 3:
        storey(g, 0, 0, y, 3.75, hz, 2.7, (4, 5), win={(0, 0), (0, 3), (2, 0), (2, 3), (1, 0), (1, 4), (3, 0), (3, 4)}, damage=.38, inner=True, back=False, shutters=True)
        skirt(g, 0, 0, y + 2.45, 5.05, 6.4, 2.15, 1.35, .42, 1.35, .5, **K)
        storey(g, 0, 0, y + 3.65, 2.85, 4.2 - 1.2, 2.7, (3, 3), win={(a, 1) for a in range(4)}, damage=.3, back=True, wood=.34); pyramid(g, 0, 0, y + 6.1, 4.35, 3.1, .5, 1.35, **K)
    elif i == 4:
        storey(g, 0, 0, y, 3.75, hz, 2.75, (4, 5), win={(0, 0), (0, 1), (2, 1), (3, 1), (3, 3)}, damage=.6, inner=True, back=False, shutters=True)
        irimoya(g, 0, 0, y + 2.5, 6.6, 5.25, 3.3, 'z', .5, 1.45, .44, **K)
        if not lo:
            for z in np.arange(-5.5, 5.6, 1.2):    # bare rafters reach out over the break
                L = r.uniform(.6, 2.2); g.beam('wood', (.9, y + 5.2, z), (.9 + L, y + 5.2 - L * .62, z + r.uniform(-.1, .1)), .11, .13, g.tint(.7, .1, .4), warp=.03, free=True)
            for q in (((1.0, y + 5.4, -5.), (1.2, y + 5.3, 2.4)), ((2., y, -4.9), (2.2, y + 1.9, -4.7)), ((3.6, y - .3, 1.5), (1.6, y + 2.2, 2.4))): g.beam('wood', *q, .2, .2, g.tint(.65, 0, .4), warp=.05, free=True)
            rubble(g, [(r.uniform(2.6, 3.9), 4.55 + r.uniform(-.2, .1), r.uniform(-4.8, 4.8)) for _ in range(30)], (.15, .5)); rubble(g, [(4.6 + abs(r.normal(0, .8)), -.4 - r.random() * 1.5, r.uniform(-5, 5)) for _ in range(46)], (.25, .8))
    else:
        storey(g, 0, 0, y, 3.75, hz, 2.9, (4, 5), win={(0, 1), (0, 2), (2, 1), (2, 2), (1, 1), (1, 3), (3, 1), (3, 3)}, slot='lacquer', damage=.18, inner=True, back=False, wood=.3)
        irimoya(g, 0, 0, y + 2.65, 6.75, 5.4, 3.7, 'z', .65, 1.5, .44, dragon=.62, **K)
        for s in (-1, 1): dormer(g, V(0, y + 2.75, s * 6.62), V(0, 0, s), 2.1, 1.25, 2.4, .29, curved=True)
    return g
def door(w, h, leafs, lod, keep=False):
    """door leaves in their own space: hinge line at x=0, leaf towards +x, outside looks along +z"""
    g = Group('door', lod, 9); n = 6 if not keep else 7; f = w / n
    for k in range(n): g.slab('wood', k * f + .004, (k + 1) * f - .004, .03, h, -.045, .045, ch=.012, t=g.tint(.78, .1, .35, .16))
    for y in ((.35, 1.35, 2.45, h - .3) if not keep else (.45, 1.6, 2.9, 4.1, h - .35)): g.slab('wood', .02, w - .02, y - .11, y + .11, -.075, -.04, ch=.015, t=g.tint(.7, 0, .35))
    R = .032 if not keep else .045
    for y in ((.35, 1.35, 2.45, h - .3) if not keep else (.45, 1.6, 2.9, 4.1, h - .35)):
        g.slab('metal', 0, w * .93, y - .075, y + .075, .044, .056, ch=.004, t=g.tint(.4, .1, .55))
        for k in range(n): g.lathe('metal', ((k + .5) * f, y, .052), [(R * 1.25, 0), (R * 1.15, .015), (R * .7, .035), (0, .045)], 8, g.tint(.55, .1, .5), tilt=np.array([(1, 0, 0), (0, 0, 1), (0, 1, 0)]))
    g.slab('metal', w - .1, w - .005, .03, h, .044, .054, ch=.003, t=g.tint(.4, .1, .55)); g.slab('metal', 0, w, .03, .2, .043, .053, ch=.003, t=g.tint(.4, .1, .55))
    if keep: g.mesh('gilt', HEAD[1], (w - .32, 2.25, .1), look(V(0, 0, 1)), .42, g.tint(1, 0, .4))
    a = np.linspace(-math.pi, 0, 10) if True else 0; k = .1 if not keep else .17; yy = 1.35 - .12 if not keep else 2.05; g.log('metal', [(w - .32 + math.cos(q) * k, yy + math.sin(q) * k * 1.2, .09) for q in np.linspace(math.pi * .95, 2.05 * math.pi, 11)], .014 if not keep else .022, g.tint(.8, .1, .4), 6)
    return g

# ---------------------------------------------------------------- the great Dragon Tower
KZ = 12.6                                          # its middle lies this far into the keep piece
BASE_Y = 12.
FL = [(9.8, 8.6, 12.0, 4.0), (8.3, 7.1, 17.4, 3.7), (6.9, 5.7, 22.4, 3.6), (5.6, 4.4, 27.2, 3.4), (4.5, 3.3, 31.7, 4.4)]      # half sizes, foot, wall height
def flare(v): return 3.3 * np.clip((BASE_Y - v) / BASE_Y, 0, 3) ** 1.7
def keep(lod):
    g = Group('keep', lod, 77); g.big = True; lo = lod > 0; r = g.r; hx, hz = 10.2, 9.0; col = (.98, .08, .36); low = -12.
    fx, fz = (lambda v: hx + flare(v)), (lambda v: hz + flare(v)); GW, GT, GX, GH = 2.2, 5.3, 4.3, 7.2      # gate: half width, top, portal half width, portal height
    front = -13.05                                 # face of the portal, 0.45 m behind the end of the arena
    e = .01
    def face(sd):                                  # four fanned faces, steep above, wide at the foot
        ax, en, L, O = [(V(1, 0, 0), V(0, 0, -1), fx, fz), (V(0, 0, 1), V(1, 0, 0), fz, fx), (V(1, 0, 0), V(0, 0, 1), fx, fz), (V(0, 0, 1), V(-1, 0, 0), fz, fx)][sd]
        Pf = lambda u, v: ax * np.asarray(u)[..., None] + en * O(v)[..., None] + UP * np.asarray(v)[..., None]
        Nf = lambda u, v: unit(en * np.ones(np.shape(u))[..., None] - UP * ((O(v + e) - O(v - e)) / (2 * e))[..., None])
        B = [rect_block(-GX + .3, GX - .3, 0, GH - .3)] if sd == 0 else []
        g.stones('granite', Pf, Nf, lambda v: -L(v), L, 0, BASE_Y, (.42, .8), (.6, 1.6), B, (GH - .3,) if sd == 0 else (), rim=.08, sub=1 if sd != 2 else 0, wav=.07, col=col, bulge=.045, slant=.12, bev=.08)
        g.stones('granite', Pf, Nf, lambda v: -L(v), L, low, 0, (.9, 1.3), (1.2, 2.4), [], rim=.09, sub=0, wav=.08, col=(col[0], col[1], .5), bulge=.05, slant=.15, bev=.1)
    for sd in range(4): g.lod = 1 if sd == 2 else lod; face(sd)
    g.lod = lod
    ys = np.concatenate([np.linspace(low, 0, 5), np.linspace(0, BASE_Y - .05, 9)[1:]])
    for a, b in zip(ys[:-1], ys[1:]):              # solid heart with the passage left free
        A0, A1, B0, B1 = fx(a) - .1, fx(b) - .1, fz(a) - .1, fz(b) - .1
        if b <= 0 or a >= 6: g.hexa('granite', [(sx * x, y, sz * z) for y, x, z in ((a, A0, B0), (b, A1, B1)) for sx in (-1, 1) for sz in (-1, 1)], 0, (.5, .1, .5, .5))
        else:
            for s in (-1, 1): g.hexa('granite', [(xx, y, sz * z) for y, x, z in ((a, A0, B0), (b, A1, B1)) for xx in (s * 2.35, s * x) for sz in (-1, 1)], 0, (.5, .1, .5, .5))
            g.hexa('granite', [(sx * 2.4, y, z) for y, z1 in ((a, B0), (b, B1)) for sx in (-1, 1) for z in (-1.0, z1)], 0, (.5, .1, .5, .5))
    g.slab('granite', -2.4, 2.4, GT + .02, 6.6, -9.5, -.9, ch=0, t=(.5, .1, .5, .5))
    if not lo:                                     # corner stones laid long and short in turn
        for sx in (-1, 1):
            for sz in (-1, 1):
                y = -.4; k = 0
                while y < BASE_Y - .3:
                    h = min(r.uniform(.55, .8), BASE_Y - y); a, b = (1.7, .8) if k % 2 else (.8, 1.7); C = []
                    for yy in (y + .01, y + h - .01):
                        X, Z = fx(yy) + .05, fz(yy) + .05; C += [(sx * xx, yy, sz * zz) for xx in (X - a, X) for zz in (Z - b, Z)]
                    g.hexa('granite', C, .06, g.tint(1.03, .1, .35)); y += h; k += 1
    # --- portal of cut stone in front of the leaning wall
    P = lambda x0, x1, y0, y1, z0, z1, **k: g.slab('granite', x0, x1, y0, y1, z0, z1, ch=.04 if not lo else 0, t=g.tint(1.0, .12, .3), **k)
    n = 9 if not lo else 1; hh = GT / n
    for k in range(n):
        for s in (-1, 1):
            cut = 3.1 if k % 2 else 3.5; P(s * GW, s * cut, k * hh + .004, (k + 1) * hh - .004, front, front + 1.2); P(s * cut, s * GX, k * hh + .004, (k + 1) * hh - .004, front + .06, front + 5.5) if lo == 0 else P(s * cut, s * GX, k * hh, (k + 1) * hh, front, front + 5.5)
            P(s * (GW + .02), s * 3.3, k * hh + .004, (k + 1) * hh - .004, front + 1.2, front + 3.6) if not lo else None
    P(-3.7, 3.7, GT, GT + .95, front - .1, front + 1.1); 
    for s in (-1, 1): P(s * 3.7, s * GX, GT, GT + .95, front, front + 5.); P(s * GX, 0, GT + .95, GH, front + .05, front + 5.)
    P(-3.7, 3.7, GT, GT + .95, front + 1.1, front + 5.)
    if not lo:
        g.mesh('gilt', HEAD[0], (0, GT + .42, front - .05), look(V(0, -.12, -1)), .8, g.tint(1, 0, .35))
        for s in (-1, 1):
            C = D.curve([(s * .35, GT + .45, front - .16), (s * .9, GT + .7, front - .2), (s * 1.5, GT + .35, front - .2), (s * 2.1, GT + .68, front - .2), (s * 2.7, GT + .38, front - .2), (s * 3.3, GT + .6, front - .16)], 40)
            g.mesh('gilt', D.body(C, np.interp(np.linspace(0, 1, 40), [0, .3, 1], [.2, .19, .04]), .5, 8), (0, 0, 0), t=g.tint(1, 0, .35))
        # tunnel lining, ceiling timbers, stair into the dark
        for s in (-1, 1): wall_x(g, s, lambda v: np.full(np.shape(v), 2.24), front + 3.6, -3., 0, GT, out=-1, sub=1, col=(.85, .1, .35), ch=(.5, .8), ln=(.7, 1.5), rim=.05)
        g.slab('wood', -2.4, 2.4, GT - .05, GT + .03, front + 1.1, -1, ch=0, t=(.6, 0, .3, .5))
        for z in np.arange(front + 2.6, -2, 1.3): g.beam('wood', (-2.4, GT - .2, z), (2.4, GT - .2, z), .26, .3, g.tint(.75, .1, .3), ch=.03)
        for k in range(8): g.slab('granite', -2.3, 2.3, k * .3, (k + 1) * .3 - .004, -3.2 + k * .3, -.9, ch=.03, t=g.tint(.9, .1, .3), free=True)
        for s in (-1, 1):
            for z in (-7.6, -4.6): g.life['lanterns'].append(dict(p=[s * 1.72, 3.1, z], kind='paper', k=1.2, hang=.4)); g.beam('wood', (s * 2.3, 3.55, z), (s * 1.62, 3.55, z), .08, .09, g.tint(.8)); g.beam('iron', (s * 1.72, 3.1, z), (s * 1.72, 3.55, z), .014, .014, (.5, 0, .3, .5), ch=0)
            g.life['lanterns'].append(dict(p=[s * 3.35, 3.55, front - .62], kind='paper', k=1.9, hang=.5)); g.beam('iron', (s * 3.35, 4.1, front + .05), (s * 3.35, 4.1, front - .75), .06, .07, (.5, 0, .3, .5)); g.beam('iron', (s * 3.35, 3.6, front - .62), (s * 3.35, 4.1, front - .62), .016, .016, (.5, 0, .3, .5), ch=0)
            g.life['flags'].append(dict(p=[s * 7.1 - 1.05, 15.0, -10.42], d=[1, 0, 0], w=2.1, h=8.4, kind=1, torn=.6, hang=1)); g.log('wood', [(s * 7.1 - 1.25, 15.04, -10.42), (s * 7.1 + 1.25, 15.04, -10.42)], .06, g.tint(.7), 7)      # great war banners from the first eave
    dormer(g, V(0, GH + .25, front - 1.1), V(0, 0, -1), 5.4, 2.3, 4.6, .36, .14, curved=True, r=.095)
    for s in (-1, 1): g.beam('lacquer', (s * 4.0, 5.2, front - .1), (s * 4.6, GH + .2, front - .9), .22, .26, g.tint(.95, .1, .3)); g.beam('lacquer', (s * 5.2, GH + .12, front - .8), (s * 5.2, GH + .12, front + 3), .3, .32, g.tint(.95, .1, .3))
    g.beam('lacquer', (-5.5, GH + .1, front - .75), (5.5, GH + .1, front - .75), .3, .34, g.tint(.95, .1, .3), ch=.03)
    # --- five floors
    K1, K2 = dict(pitch=.38, tile=.6, r=.105, seg=3), dict(pitch=.38, tile=1.3, r=.105, seg=3, steps=False); ov = [2.0, 1.9, 1.8, 1.7]; wins = [{0, 2, 4, 6}, {1, 3, 5}, {0, 2, 4}, {1, 3}, {0, 1, 2}]
    for q, (a, b, y, h) in enumerate(FL):
        nb = [(8, 7), (7, 6), (5, 5), (5, 4), (3, 3)][q]; W = {(sd, j) for sd in range(4) for j in range(nb[sd % 2]) if j in wins[q]}
        storey(g, 0, 0, y, a, b, h, nb, wood=.42 if q < 4 else .3, win=W, damage=[.22, .2, .34, .24, .1][q], shutters=q in (0, 2), post=.24, slot='lacquer' if q == 4 else 'wood', lod_posts=q > 2)
        core(g, 'z', -b + .5, b - .5, (-a + .5, a - .5, y - .3, y + h), [], t=(.12, 0, .3, .5), slot='wood')
        if q < 4:
            c = FL[q + 1]; run = a + ov[q] - c[0]; hole = None
            if q == 2:                              # an old wound in the third roof: tiles gone, rafters bare
                hole = lambda p: (np.linalg.norm((p - V(6.6, 26.2, -5.6)) * [1, .6, 1], axis=1) + .9 * (fbm(p, 1.1, 3) - .5)) < 1.5
            skirt(g, 0, 0, y + h - .5, a + ov[q], b + ov[q], run, 2.15 - .08 * q, .6, ov[q], .9 - .08 * q, .17, hole=hole, **(K1 if q < 1 else K2))
    for s in (-1, 1):                               # gables: a pair in front, one at each side, one high in the middle
        dormer(g, V(s * 4.6, 16.1, -9.9), V(0, 0, -1), 2.5, 2.3, 3.6, .38, .12, r=.105, tile=1.4, seg=3, steps=False)
        dormer(g, V(s * 9.6, 21.1, 0), V(s, 0, 0), 2.9, 2.6, 3.6, .38, .12, r=.105, tile=1.4, seg=3, steps=False)
        dormer(g, V(0, 16.1, 0) + V(s * 11.1, 0, 0), V(s, 0, 0), 2.4, 2.1, 3.4, .38, .12, r=.105, tile=1.4, seg=3, steps=False)
    dormer(g, V(0, 25.9, -6.9), V(0, 0, -1), 2.7, 2.3, 3.0, .38, .12, r=.105, tile=1.4, seg=3, steps=False); dormer(g, V(0, 21.05, 8.3), V(0, 0, 1), 3., 2.5, 3.4, .38, .12, r=.105, tile=1.4, seg=3, steps=False)
    # --- balcony round the top floor
    a, b, y, h = FL[4]; A, B_ = a + 1.0, b + 1.0; yb = y + 1.0
    for z0, z1, x0, x1 in ((-B_, -b, -A, A), (b, B_, -A, A), (-b, b, -A, -a), (-b, b, a, A)): g.slab('wood', x0, x1, yb - .12, yb, z0, z1, ch=.02, t=g.tint(.8, .1, .3))
    for h_, w in ((.95, .11), (.55, .07), (.2, .07)):
        if lo and h_ == .2: continue
        for s in (-1, 1): g.beam('lacquer', (-A - .3, yb + h_, s * (B_ - .1)), (A + .3, yb + h_, s * (B_ - .1)), w, w); g.beam('lacquer', (s * (A - .1), yb + h_, -B_ - .3), (s * (A - .1), yb + h_, B_ + .3), w, w)
    for x in np.linspace(-A + .1, A - .1, 9 if not lo else 3):
        for s in (-1, 1): g.beam('lacquer', (x, yb, s * (B_ - .1)), (x, yb + 1.05, s * (B_ - .1)), .11, .11, up=V(1, 0, 0)); g.beam('wood', (x * .8, yb - .8, s * b), (x, yb - .15, s * (B_ - .15)), .12, .14) if not lo else None
    for z in np.linspace(-B_ + .1, B_ - .1, 7 if not lo else 3):
        for s in (-1, 1): g.beam('lacquer', (s * (A - .1), yb, z), (s * (A - .1), yb + 1.05, z), .11, .11, up=V(1, 0, 0))
    yr = irimoya(g, 0, 0, 35.6, a + 2.1, b + 2.1, 5.2, 'x', .75, 2.1, .42, dragon=1.25, gov=.55, heads=.95, hr=.19, **K2)
    # --- the bronze dragon that winds round the tower and looks down on the arena
    ax4, az4, y4 = 5.6 + .25, 4.4 + .25, 30.1; n = 220 if not lo else 60; ctr = []
    sf = lambda x, z: 30.1 + 1.82 * np.clip(1 - (max(abs(x) - 4.5, abs(z) - 3.3)) / 2.8, 0, 1) ** 1.15
    for x, z, dy in [(8.6, 3.0, -4.35), (7.9, 4.9, -3.6), (6.9, 5.9, -1.0), (4.8, 5.3, .5), (2.4, 5.0, 1.0), (0, 5.1, .45), (-2.4, 5.0, 1.0), (-4.9, 4.7, .5), (-6.2, 3., .75), (-6.1, .8, .45), (-6.2, -1.4, 1.0), (-6.0, -3.4, .5), (-4.6, -4.9, .7), (-2.9, -5.2, .55), (-1.5, -5.5, .6)]: ctr.append((x, sf(x, z) + dy, z))
    ctr[0] = (9.0, 25.9, 2.2); ctr[1] = (8.3, 26.6, 4.3); ctr[2] = (7.0, 29.6, 5.6)
    ctr += [(-.2, 32.6, -6.2), (.55, 34.0, -6.5), (.35, 35.0, -7.2), (0, 35.1, -8.0)]
    C = D.curve(ctr, n); u = np.linspace(0, 1, n); R = np.interp(u, [0, .08, .3, .75, .92, 1], [.06, .22, .46, .5, .42, .36])
    legs = [(C[int(n * q)] + V(0, .1, 0), unit(o), 1.35) for q, o in ((.42, V(-.2, 0, 1)), (.60, V(-1, 0, 0)), (.835, V(.3, 0, -1)), (.72, V(-1, 0, -.3)))] if not lo else []
    M = D.body(C, R, .8, 16 if not lo else 6, legs, None, not lo); g.mesh('gilt', M, (0, 0, 0), t=g.tint(1, 0, .5)); g.mesh('gilt', HEAD[0 if not lo else 2], C[-1] + V(0, .1, .25), look(V(-.05, -.32, -1)), 1.75, g.tint(1.05, 0, .45))
    g.life['eyes'] = [(C[-1] + V(0, .1, .25) + V(s * .235, .26, .37) @ (look(V(-.05, -.32, -1))) * 1.75).tolist() for s in (-1, 1)]
    t0 = C[0]; g.mesh('gilt', D.cones([(t0, t0 + V(x, yy, z), V(.0, .1, .12), V(.05, 0, 0)) for x, yy, z in ((.7, .5, -.5), (.9, .1, -.6), (.5, .8, -.2), (.6, -.1, -.9))]), (0, 0, 0), t=g.tint(1, 0, .5))
    # --- small side tower on its own foot, so that the outline is not even
    cx, cz, tb = 13.2, 5.6, 7.4; sx = lambda v: 3.5 + 1.5 * np.clip((tb - v) / tb, 0, 3) ** 1.6
    for ax, en, O in ((V(1, 0, 0), V(0, 0, -1), 0), (V(0, 0, 1), V(1, 0, 0), 0), (V(1, 0, 0), V(0, 0, 1), 0)):
        g.stones('granite', lambda u, v, ax=ax, en=en: V(cx, 0, cz) + ax * np.asarray(u)[..., None] + en * sx(v)[..., None] + UP * np.asarray(v)[..., None], lambda u, v, en=en: np.broadcast_to(unit(en + UP * .25), (*np.shape(u), 3)), lambda v: -sx(v), sx, low, tb, (.5, .9), (.7, 1.6), rim=.08, sub=0, wav=.06, col=col, bulge=.04, slant=.1, bev=.08)
    for a, b in zip([low, -6, -2, 1, 4], [-6, -2, 1, 4, tb]): g.hexa('granite', [(cx + p * (sx(y) - .1), y, cz + q * (sx(y) - .1)) for y in (a, b) for p in (-1, 1) for q in (-1, 1)], 0, (.5, .1, .5, .5))
    storey(g, cx, cz, tb, 3.2, 3.2, 3.2, (3, 3), win={(0, 1), (1, 1), (2, 1)}, damage=.35, shutters=True); core(g, 'z', cz - 2.8, cz + 2.8, (cx - 2.8, cx + 2.8, tb - .2, tb + 6), [], t=(.12, 0, .3, .5), slot='wood')
    skirt(g, cx, cz, tb + 2.9, 4.8, 4.8, 2.2, 1.35, .45, 1.6, .6, .14, **K2); storey(g, cx, cz, tb + 4.1, 2.55, 2.55, 2.6, (3, 3), win={(0, 1), (1, 1), (2, 1)}, damage=.25); pyramid(g, cx, cz, tb + 6.4, 4.1, 2.7, .5, 1.5, .14, **K2)
    for s in (-1, 1): g.life['flags'].append(dict(p=[s * 5.2, 33.7 + .9, -4.35], d=[s, 0, 0], w=2.4, h=.8, kind=0, torn=.4, hang=0)) if False else None
    return g

# ---------------------------------------------------------------- courts and arena
def dressing(name, lod):
    g = Group('dress_' + name, lod, sum(map(ord, name))); P = ROUTE[name]; hw = P['hw']; L = (P['s1'] - P['s0']) / 2; r = g.r; e = hw - .32; O = lambda x, z, q: g.obst.append([x, z, q]); idx = {'start': 0, 'court1': 1, 'court2': 2, 'court3': 3, 'court4': 4}.get(name, 9)
    if name == 'arena':                             # nothing inside 12 m of the middle
        for s in (-1, 1):
            for z in (-14.2, 14.2): stone_lantern(g, s * 13.45, z * .72, 0, 1.45, .2); O(s * 13.45, z * .72, .6)
            for z in (-5.4, 5.4): g.lathe('granite', (s * 13.45, 0, z), [(.52, 0), (.52, .22), (.46, .26), (.4, .3), (.4, .62), (.5, .72), (.5, .8), (.2, .8)], 8, g.tint(1, .1, .4), True, a0=.39); bowl(g, s * 13.45, z, .72, 1.25, False); O(s * 13.45, z, .6)
            for k, z in enumerate((-13.3, -7.8, -2.4, 2.4, 7.8, 13.3)): banner(g, s * 13.62, z, 0, 1 if k % 2 else -1, .12 * s, 5.4, (k + (s > 0)) % 3, .7, .95, tilt=s * .015); O(s * 13.62, z, .24)
            for z0 in np.arange(-14.6, 14.4, 1.2):   # one low step along the parapet
                g.slab('granite', s * 13.42, s * 14.05, -.02, .15 + r.uniform(-.01, .01), z0 + .01, z0 + 1.19, ch=.035, t=g.tint(1, .05, .4))
            stone_lantern(g, s * 4.3, 17.1, 0, 1.6, .5); O(s * 4.3, 17.1, .7) if False else None
        g.life['lanterns'] = g.life['lanterns']
        rubble(g, [(r.choice([-1, 1]) * r.uniform(12.9, 13.35), 0, r.uniform(-14, 14)) for _ in range(26)], (.08, .26)); return g
    zs = L - 3.6
    if name == 'start':
        for s in (-1, 1): stone_lantern(g, s * (hw - .42), -2.2, 0, 1.15, .3); O(s * (hw - .42), -2.2, .42)
        banner(g, -hw + .2, 1.6, 0, 1, .1, 4.4, 0, .5); O(-hw + .2, 1.6, .2); crate(g, hw - .38, 1.2, 0, .6, .1); O(hw - .38, 1.2, .42); barrel(g, hw - .34, .35, 0); O(hw - .34, .35, .32); return g
    for s in (-1, 1):
        stone_lantern(g, s * (hw - .42), -zs + .4, 0, 1.15, .3, broken=(idx + (s > 0)) % 4 == 0, light=True); O(s * (hw - .42), -zs + .4, .45)
        banner(g, s * (hw - .2), -zs + 3.4, 0, -1, .1 * s, 4.4, (idx + (s > 0)) % 3, .4 + .1 * idx, tilt=r.uniform(-.03, .03)); O(s * (hw - .2), -zs + 3.4, .2)
        banner(g, s * (hw - .2), zs - 1.4, 0, 1, -.1 * s, 4.4, (idx + 1 + (s > 0)) % 3, .5 + .1 * idx, tilt=r.uniform(-.04, .04)); O(s * (hw - .2), zs - 1.4, .2)
    s = 1 if idx % 2 else -1; bowl(g, s * (hw - .46), 1.2); O(s * (hw - .46), 1.2, .5); stone_lantern(g, -s * (hw - .42), 3.2, 0, 1.15, .1, broken=idx == 2); O(-s * (hw - .42), 3.2, .45)
    crate(g, -s * (hw - .36), -1.2, 0, .62, .1); O(-s * (hw - .36), -1.2, .42); barrel(g, -s * (hw - .32), -2.0, 0); O(-s * (hw - .32), -2.0, .32); barrel(g, -s * (hw - .36), -2.9, 0, 1, 1.4); O(-s * (hw - .36), -2.6, .34)
    # a broken wheel against the parapet and fallen stones
    c = V(s * (hw - .16), .62, -2.6); 
    for k in range(12):
        a = k * math.pi / 6; q = c + V(0, math.sin(a), math.cos(a)) * .55
        if k not in (4, 5): g.box('wood', q, (.08, .1, .31), [(1, 0, 0), (0, math.sin(a), math.cos(a)), (0, math.cos(a), -math.sin(a))], ch=.012, t=g.tint(.8)); g.beam('wood', c, q, .05, .05, g.tint(.8), up=V(1, 0, 0)) if k % 2 else None
    g.lathe('wood', c - V(.09, 0, 0), [(.0, 0), (.1, 0), (.11, .09), (.1, .18), (0, .18)], 10, tilt=np.array([(0, 1, 0), (1, 0, 0), (0, 0, 1)])); O(c[0], c[2], .3)
    rubble(g, [(r.choice([-1, 1]) * (hw - abs(r.normal(0, .18)) - .08), 0, r.uniform(-zs, zs)) for _ in range(22)], (.07, .24)); return g

# ---------------------------------------------------------------- light baked into the corners
import embreex.rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh
def bake(g, F, sun, rays=80, extra=()):
    """per corner: share of the sky it sees (with one bounce) and the sunlight that comes off other surfaces"""
    tris, o = [], 0
    for P, N, T, I in list(F.values()) + list(extra): tris.append(P[I])
    ground = []
    for x0, x1, z0, z1, y in g.proxy: ground += [[(x0, y, z0), (x1, y, z0), (x1, y, z1)], [(x0, y, z0), (x1, y, z1), (x0, y, z1)]]
    T = np.concatenate(tris + ([np.array(ground, float)] if ground else [])).astype(np.float32); sc = rs.EmbreeScene(); TriangleMesh(sc, T); FN = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); FN = unit(FN)
    rng_ = np.random.default_rng(5); n = rays; k = (np.arange(n) + .5) / n; ph = np.arange(n) * 2.399963; rad = np.sqrt(k); H = np.stack([rad * np.cos(ph), rad * np.sin(ph), np.sqrt(1 - k)], 1); H2 = H[rng_.permutation(n)]
    lan = np.array([l['p'] for l in g.life['lanterns']] or [[0, -999, 0]], float) * [1, 1, -1]
    def hit(o, d, far=None):
        o = o.astype(np.float32); d = d.astype(np.float32); return sc.run(o, d, query='INTERSECT', output=1)
    def frame(N): a = np.where(abs(N[:, 1:2]) < .9, [[0, 1., 0]], [[1., 0, 0]]); s = unit(np.cross(a, N)); return s, np.cross(N, s)
    for slot, M in F.items():
        P, N, T_, I = M; nv = len(P); B = np.zeros((nv, 2)); B1 = np.zeros((nv, 2))
        for c in range(0, nv, 6000):
            p, nn = P[c:c + 6000], N[c:c + 6000]; m = len(p); s, t = frame(nn); O = p + nn * .035; d = (s[:, None] * H[None, :, :1] + t[:, None] * H[None, :, 1:2] + nn[:, None] * H[None, :, 2:]).reshape(-1, 3); oo = np.repeat(O, n, 0)
            q = hit(oo, d); pid = q['primID']; mis = pid < 0; sky = mis.astype(float); bou = np.zeros(len(d)); h = np.nonzero(~mis)[0]
            if len(h):
                fn = FN[pid[h]]; fn = fn * -np.sign(np.sum(fn * d[h], 1, keepdims=True)); hp = oo[h] + d[h] * q['tfar'][h][:, None] + fn * .02; cs = fn @ sun; lit = np.nonzero(cs > .02)[0]
                if len(lit): v = hit(hp[lit], np.broadcast_to(sun, (len(lit), 3)).copy())['primID'] < 0; bou[h[lit]] += v * cs[lit]
                s2, t2 = frame(fn); w = H2[h % n]; d2 = s2 * w[:, :1] + t2 * w[:, 1:2] + fn * w[:, 2:]; q2 = hit(hp, d2); m2 = q2['primID'] < 0; sky[h] += .3 * m2; h2 = np.nonzero(~m2)[0]
                f2 = FN[q2['primID'][h2]]; f2 = f2 * -np.sign(np.sum(f2 * d2[h2], 1, keepdims=True)); c2 = f2 @ sun; l2 = np.nonzero(c2 > .02)[0]
                if len(l2): x = hp[h2[l2]] + d2[h2[l2]] * q2['tfar'][h2[l2]][:, None] + f2[l2] * .02; bou[h[h2[l2]]] += .3 * c2[l2] * (hit(x, np.broadcast_to(sun, (len(l2), 3)).copy())['primID'] < 0)
            B[c:c + m, 0] = np.clip(sky.reshape(m, n).mean(1), 0, 1); y = 2.0 * bou.reshape(m, n).mean(1)
            dl = lan[None] - O[:, None]; D2 = np.sum(dl * dl, -1); y += .16 * np.sum(np.clip(np.sum(dl * nn[:, None], -1) / np.sqrt(D2) * .8 + .2, 0, 1) / (D2 + .35) * (D2 < 25), 1); B[c:c + m, 1] = np.clip(y, 0, 1)
        M.append(B)
        dead = (B[I].max(1).sum(1) <= .004)     # triangles no light ever reaches lie inside other shapes
        I = I[~dead]; u, inv = np.unique(I, return_inverse=True); F[slot] = [P[u], N[u], T_[u], inv.reshape(-1, 3), B[u]]
def save(g, F, lod, origin):
    out = dict(name=g.name, lod=lod, origin=origin, slots={}); allP = np.concatenate([m[0] for m in F.values()]); lo, hi = allP.min(0), allP.max(0); q = float(max(hi - lo)) / 65534; out.update(q=q, off=((lo + hi) / 2).tolist(), min=lo.tolist(), max=hi.tolist())
    for slot, (P, N, T, I, B) in F.items():
        a = np.zeros(len(P), dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('t', 'u1', 4), ('b', 'u1', 4)]); a['p'][:, :3] = np.round((P - (lo + hi) / 2) / q); a['n'][:, :3] = np.round(N * 127)
        a['t'] = np.clip(np.round(np.stack([T[:, 0] / 2, T[:, 1] * .5 + .5, T[:, 2], T[:, 3]], 1) * 255), 0, 255); a['b'][:, :2] = np.round(np.sqrt(B) * 255)     # root: more steps in the dark
        u, inv = np.unique(a, return_inverse=True); I = inv[I]; I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]; fn = f'{g.name}_{lod}_{slot}'; u.tofile(f'{OUT}/{fn}.v'); I.astype('<u4').tofile(f'{OUT}/{fn}.i'); out['slots'][slot] = [len(u), len(I)]
    L = g.life; M = lambda p: [round(p[0], 3), round(p[1], 3), round(-p[2], 3)]
    if lod == 0:
        out['life'] = dict(lanterns=[dict(l, p=M(l['p'])) for l in L['lanterns']], flags=[dict(f, p=M(f['p']), d=M(f['d'])) for f in L['flags']], bowls=[dict(b, p=M(b['p'])) for b in L['bowls']], beams=L.get('beams', []), eyes=[M(e) for e in L.get('eyes', [])]); out['obstacles'] = [[x, -z, q] for x, z, q in g.obst]
    json.dump(out, open(f'{OUT}/{g.name}_{lod}.json', 'w')); print(g.name, lod, {k: v[1] for k, v in out['slots'].items()}, 'tris', sum(v[1] for v in out['slots'].values()), 'verts', sum(v[0] for v in out['slots'].values()), flush=True)
def beams(g, F, sun):
    """which openings throw a beam of sun into a room, and how long it is"""
    T = np.concatenate([m[0][m[3]] for m in F.values()] + [np.array([[(-9, 0, -30), (9, 0, -30), (0, 0, 60)]], float)]).astype(np.float32); sc = rs.EmbreeScene(); TriangleMesh(sc, T); out = []
    for q in g.life['openings']:
        q = np.array(q) * [1, 1, -1]; u, v = np.meshgrid(np.linspace(.1, .9, 8), np.linspace(.1, .9, 8)); u, v = u.ravel()[:, None], v.ravel()[:, None]; p = (q[0] * (1 - u) + q[1] * u) * (1 - v) + (q[3] * (1 - u) + q[2] * u) * v
        f = lambda d: sc.run((p + d * .02).astype(np.float32), np.broadcast_to(d, p.shape).astype(np.float32), query='INTERSECT', output=1)
        vis = (f(sun)['primID'] < 0).mean(); L = np.median(np.minimum(f(-sun)['tfar'], 14))
        if vis > .2 and L > 1.2: out.append(dict(q=np.round(q, 3).tolist(), L=round(float(L), 2), a=round(float(vis), 2), gate=bool(abs(q[0][2] + 3.7) < .01)))
    g.life['beams'] = out
def run(name):
    if name.startswith('tower'): i = int(name[5]); mk = lambda l: gatehouse(i, l); R = ROUTE[name]; org = dict(s=R['s']); proxy = [(-2.9, 2.9, -30, 30, 0)]
    elif name == 'keep': mk = keep; R = ROUTE['keep']; org = dict(s=R['s0'] + KZ); proxy = [(-14, 14, KZ + .4, KZ + 36, 0), (-2.4, 2.4, 0, 14, 0)]
    elif name.startswith('door'): k = name == 'door1'; mk = (lambda l: door(2.24, 5.2, 2, l, True)) if k else (lambda l: door(1.64, 3.84, 2, l)); R = dict(h=0); org = None; proxy = []
    else: n = name[6:]; mk = lambda l: dressing(n, l); R = ROUTE[n]; org = dict(s=R['s']); w = R['hw']; proxy = [(-w, w, -30, 30, 0)]
    sun = sun_local(R['h']) * [1, 1, -1]
    for l in ((0, 1) if name[:4] in ('towe', 'keep') else (0,)):
        g = mk(l); g.name = name; g.proxy = proxy; F = finish(g)
        if name.startswith('door'):
            for m in F.values(): z = m[1][:, 2]; m.append(np.stack([np.where(z < -.3, .5, .16), np.full(len(z), .12)], 1))     # -z is outside
        else: bake(g, F, sun, 96 if l == 0 else 64)
        if l == 0 and name.startswith('tower'): beams(g, F, sun)
        save(g, F, l, org)
if __name__ == '__main__':
    ALL = ['tower1', 'tower2', 'tower3', 'tower4', 'tower5', 'keep', 'door0', 'door1', 'dress_start', 'dress_court1', 'dress_court2', 'dress_court3', 'dress_court4', 'dress_arena']
    for n in sys.argv[1:] or ALL: run(n)
