"""Shape kit for the gatehouses and Dragon Tower. Coordinates while building: x = metres right of the path (t),
y = up, z = metres AHEAD along the path. The export mirrors z (three.js walks towards -z).
Every shape gives outward normals; the winding of triangles is fixed from them at the end, so it can't be wrong."""
import numpy as np, math
UP = np.array([0., 1, 0])
V = lambda *a: np.array(a, float)
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def _h(ix, iy, iz):
    n = (ix * 374761393 + iy * 668265263 + iz * 2147483647) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535.
def noise(p, f=1., seed=0):
    """smooth value noise 0..1 at points (n,3)"""
    p = np.asarray(p, float) * f + seed * 17.31; i = np.floor(p).astype(np.int64); u = p - i; u = u * u * (3 - 2 * u); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (u[..., 0] if a else 1 - u[..., 0]) * (u[..., 1] if b else 1 - u[..., 1]) * (u[..., 2] if c else 1 - u[..., 2])
                r = r + w * _h(i[..., 0] + a, i[..., 1] + b, i[..., 2] + c)
    return r
def fbm(p, f=1., seed=0): return .55 * noise(p, f, seed) + .3 * noise(p, f * 2.1, seed + 1) + .15 * noise(p, f * 4.3, seed + 2)

class Group:
    """One tower at one level of detail. slot -> triangles. mask(points)->bool says what is still standing."""
    def __init__(s, name, lod=0, seed=1, mask=None):
        s.name, s.lod, s.r, s.slots, s.hx, s.mask = name, lod, np.random.default_rng(seed), {}, {}, mask
        s.life = dict(lanterns=[], flags=[], bowls=[], openings=[]); s.obst = []; s.proxy = []; s.big = False   # big: seen from afar only, so cheaper parts and a plain back
    def add(s, slot, P, N, T, I):
        P = np.asarray(P, float).reshape(-1, 3); n = len(P); I = np.asarray(I, int).reshape(-1, 3)
        if not n or not len(I): return
        T = np.broadcast_to(np.asarray(T, float), (n, 4)); s.slots.setdefault(slot, []).append((P, np.asarray(N, float).reshape(-1, 3), T, I))
    def tint(s, b=1., w=0., a=.3, db=.12, dw=.25, da=.15):
        r = s.r; return V(b * (1 + r.uniform(-db, db)), np.clip(w + r.uniform(-dw, dw), -1, 1), np.clip(a + r.uniform(-da, da), 0, 1), r.random())
    def ok(s, p): return True if s.mask is None else bool(s.mask(np.asarray(p, float).reshape(1, 3))[0])
    # --- six-sided blocks with rounded edges (24 corners; the bevel is shaded round) ---
    def hexa(s, slot, C, ch=.02, t=None, free=False):
        C = np.asarray(C, float)
        if not free and not s.ok(C.mean(0)): return
        s.hx.setdefault((slot, ch > 0 and s.lod == 0), []).append((C, ch, s.tint() if t is None else t))
    def box(s, slot, c, size, ax=None, ch=.02, t=None, jit=0, free=False):
        ax = np.eye(3) if ax is None else np.asarray(ax, float); h = np.asarray(size, float) / 2
        C = np.array([np.asarray(c, float) + sum(ax[k] * h[k] * (1 if (i >> (2 - k)) & 1 else -1) for k in range(3)) for i in range(8)])
        if jit: C += s.r.uniform(-jit, jit, (8, 3))
        s.hexa(slot, C, ch, t, free)
    def slab(s, slot, x0, x1, y0, y1, z0, z1, **k): s.box(slot, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), **k)
    def flush(s):
        for key in [k for k in s.hx if k[0] == 'wood']:   # upright timber has upright grain
            up = [l for l in s.hx[key] if (lambda e: e[1] > 1.15 * max(e[0], e[2]))(np.ptp(l[0], axis=0))]; ids = {id(l) for l in up}
            if up: s.hx[key] = [l for l in s.hx[key] if id(l) not in ids]; s.hx.setdefault(('woodv', key[1]), []).extend(up)
        s.hx = {k: v for k, v in s.hx.items() if v}
        for (slot, bev), L in s.hx.items():
            C = np.array([l[0] for l in L]); ch = np.array([l[1] for l in L]); T = np.array([l[2] for l in L]); n = len(L); ctr = C.mean(1, keepdims=True)
            bit = lambda i, k: (i >> (2 - k)) & 1
            E = np.zeros((n, 8, 3, 3))
            for i in range(8):
                for k in range(3): E[:, i, k] = C[:, i ^ (4 >> k)] - C[:, i]
            ln = np.linalg.norm(E, axis=-1, keepdims=True); E = E / np.maximum(ln, 1e-9)
            c = np.minimum(ch[:, None, None, None], ln * .4) if bev else 0 * ln
            P = np.zeros((n, 8, 3, 3)); N = np.zeros((n, 8, 3, 3))
            for i in range(8):
                for k in range(3):
                    a, b = [q for q in range(3) if q != k]
                    P[:, i, k] = C[:, i] + E[:, i, a] * c[:, i, a] + E[:, i, b] * c[:, i, b]
                    N[:, i, k] = unit(np.cross(E[:, i, a], E[:, i, b]))
                    N[:, i, k] *= np.sign(np.sum(N[:, i, k] * (C[:, i] - ctr[:, 0]), -1, keepdims=True))
            Q = []; vid = lambda i, k: i * 3 + k
            for k in range(3):
                a, b = [q for q in range(3) if q != k]
                for sd in (0, 1):
                    f = [i for i in range(8) if bit(i, k) == sd]; o = [f[0], f[1], f[3], f[2]]
                    Q += [(vid(o[0], k), vid(o[1], k), vid(o[2], k)), (vid(o[0], k), vid(o[2], k), vid(o[3], k))]
                if bev:
                    for i in range(8):       # edges along axis k join the faces a and b
                        if bit(i, k) == 0: j = i | (4 >> k); Q += [(vid(i, a), vid(j, a), vid(j, b)), (vid(i, a), vid(j, b), vid(i, b))]
            if bev: Q += [(vid(i, 0), vid(i, 1), vid(i, 2)) for i in range(8)]
            Q = np.array(Q); I = (Q[None] + np.arange(n)[:, None, None] * 24).reshape(-1, 3)
            s.add(slot, P.reshape(-1, 3), N.reshape(-1, 3), np.repeat(T, 24, 0), I)
        s.hx = {}
    # --- a profile drawn along a line: timbers, ridges, ropes, dragon bodies ---
    def sweep(s, slot, path, prof, pn, t, up=UP, caps=True, scale=None, closed=True, free=False):
        path = np.asarray(path, float); n = len(path); prof = np.asarray(prof, float); pn = np.asarray(pn, float); m = len(prof)
        if s.mask is not None and not free:   # a broken timber ends where the damage starts
            k = s.mask(path); run = []; best = (0, 0)
            for i in range(n):
                if k[i]: run.append(i)
                else: run = []
                if len(run) > best[1] - best[0]: best = (run[0], run[-1] + 1)
            if best[1] - best[0] < 2: return
            path = path[best[0]:best[1]]; scale = None if scale is None else np.asarray(scale)[best[0]:best[1]]; n = len(path)
        d = unit(np.gradient(path, axis=0)); up = np.broadcast_to(np.asarray(up, float), path.shape); sd = np.cross(up, d); bad = np.linalg.norm(sd, axis=1) < 1e-3
        if bad.any(): sd[bad] = np.cross(V(1, 0, .01), d[bad])
        sd = unit(sd); u2 = unit(np.cross(d, sd)); sc = np.ones(n) if scale is None else np.asarray(scale, float)
        P = path[:, None] + (sd[:, None] * prof[None, :, :1] + u2[:, None] * prof[None, :, 1:]) * sc[:, None, None]
        N = sd[:, None] * pn[None, :, :1] + u2[:, None] * pn[None, :, 1:]
        I = []; mm = m if closed else m - 1
        for j in range(mm):
            k = (j + 1) % m; a = np.arange(n - 1) * m
            I += [np.stack([a + j, a + k, a + m + k], 1), np.stack([a + j, a + m + k, a + m + j], 1)]
        s.add(slot, P.reshape(-1, 3), N.reshape(-1, 3), t, np.concatenate(I))
        if caps:
            for e, sg in ((0, -1), (n - 1, 1)):
                if sc[e] > .05: s.add(slot, P[e], np.broadcast_to(d[e] * sg, (m, 3)), t, [(0, i, i + 1) for i in range(1, m - 1)])
    @staticmethod
    def rect(w, h, ch=.015):
        a, b = w / 2, h / 2
        if ch <= 0: return ([(-a, -b), (a, -b), (a, -b), (a, b), (a, b), (-a, b), (-a, b), (-a, -b)], [(0, -1), (0, -1), (1, 0), (1, 0), (0, 1), (0, 1), (-1, 0), (-1, 0)])
        return ([(-a + ch, -b), (a - ch, -b), (a, -b + ch), (a, b - ch), (a - ch, b), (-a + ch, b), (-a, b - ch), (-a, -b + ch)], [(0, -1), (0, -1), (1, 0), (1, 0), (0, 1), (0, 1), (-1, 0), (-1, 0)])
    @staticmethod
    def circ(r, m=8, a0=0., a1=2 * math.pi, ry=None):
        full = a1 - a0 > 6.28; a = np.linspace(a0, a1, m, endpoint=not full); q = np.stack([np.cos(a), np.sin(a)], 1); return q * [r, ry or r], q
    def beam(s, slot, a, b, w, h, t=None, ch=.018, seg=1.1, warp=.0, up=UP, caps=True, free=False):
        a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); lo = s.lod > 0
        if slot == 'wood' and abs(b[1] - a[1]) > .75 * L: slot = 'woodv'
        n = 2 if lo and s.mask is None else max(2, int(L / (seg if s.mask is None else min(seg, .5))) + 1); u = np.linspace(0, 1, n)[:, None]; path = a + (b - a) * u
        if warp and not lo: path = path + np.sin(u * math.pi) * (s.r.uniform(-1, 1, 3) * warp)[None]
        p, q = s.rect(w, h, 0 if lo else ch); s.sweep(slot, path, p, q, s.tint(1, 0, .3) if t is None else t, up, caps, free=free)
    def log(s, slot, pts, r, t=None, m=9, caps=True, scale=None, free=False):
        p, q = s.circ(r, m if s.lod == 0 else 5); s.sweep(slot, pts, p, q, s.tint() if t is None else t, UP, caps, scale, free=free)
    # --- open sheets ---
    def grid(s, slot, P, ref, t, keep=None, smooth=True, both=False):
        """P (nu,nv,3) points; ref = direction the sheet looks at; keep (nu-1,nv-1) cells"""
        P = np.asarray(P, float); nu, nv = P.shape[:2]; du = np.gradient(P, axis=0) if nu > 2 else np.broadcast_to(P[-1:] - P[:1], P.shape); dv = np.gradient(P, axis=1) if nv > 2 else np.broadcast_to(P[:, -1:] - P[:, :1], P.shape)
        N = unit(np.cross(du, dv)); N = N * np.where(np.sum(N * np.asarray(ref, float), -1, keepdims=True) < 0, -1, 1)
        if s.mask is not None:
            c = (P[:-1, :-1] + P[1:, 1:]) / 2; m = s.mask(c.reshape(-1, 3)).reshape(nu - 1, nv - 1); keep = m if keep is None else keep & m
        i, j = np.nonzero(np.ones((nu - 1, nv - 1), bool) if keep is None else keep); a = i * nv + j
        I = np.concatenate([np.stack([a, a + nv, a + nv + 1], 1), np.stack([a, a + nv + 1, a + 1], 1)])
        T = np.asarray(t, float); T = T.reshape(-1, 4) if T.ndim > 1 else T
        s.add(slot, P.reshape(-1, 3), N.reshape(-1, 3), T, I)
        if both: s.add(slot, P.reshape(-1, 3) - N.reshape(-1, 3) * .004, -N.reshape(-1, 3), T, I)
    def lathe(s, slot, c, prof, m=16, t=None, flat=False, ax=None, a0=0., tilt=None):
        """prof: (radius, height) from bottom to top, outward shading; flat = facets like a cut stone"""
        prof = np.asarray(prof, float); c = np.asarray(c, float); t = s.tint() if t is None else t; m = max(5, m // 2) if s.lod and not flat else m
        R = np.eye(3) if tilt is None else tilt
        a = np.linspace(0, 2 * math.pi, m + 1) + a0; ca, sa = np.cos(a), np.sin(a)
        for i in range(len(prof) - 1):   # each band has its own hard edge
            (r0, y0), (r1, y1) = prof[i], prof[i + 1]; n2 = unit(V(y1 - y0, r0 - r1))
            if abs(r0 - r1) + abs(y0 - y1) < 1e-6: continue
            if flat:
                for j in range(m):
                    P = np.array([(r0 * ca[j], y0, r0 * sa[j]), (r0 * ca[j + 1], y0, r0 * sa[j + 1]), (r1 * ca[j + 1], y1, r1 * sa[j + 1]), (r1 * ca[j], y1, r1 * sa[j])]); am = (a[j] + a[j + 1]) / 2
                    N = np.broadcast_to(V(n2[0] * math.cos(am), n2[1], n2[0] * math.sin(am)), (4, 3)); s.add(slot, P @ R + c, N @ R, t, [(0, 1, 2), (0, 2, 3)])
            else:
                P = np.concatenate([np.stack([r * ca, np.full(m + 1, y), r * sa], 1) for r, y in ((r0, y0), (r1, y1))]); N = np.concatenate([np.stack([n2[0] * ca, np.full(m + 1, n2[1]), n2[0] * sa], 1)] * 2)
                k = np.arange(m); s.add(slot, P @ R + c, N @ R, t, np.concatenate([np.stack([k, k + 1, k + m + 2], 1), np.stack([k, k + m + 2, k + m + 1], 1)]))
    # --- walls out of single stones ---
    def stones(s, slot, Pf, Nf, u0, u1, v0, v1, ch, ln, blocks=(), snaps=(), rim=.05, sub=1, wav=.03, col=(1., 0., .3), bulge=.02, slant=.05, bev=.05, top=None):
        """Pf(u,v)->points, Nf(u,v)->outward normal. blocks: f(vlo,vhi)->[(ua,ub)] free of stones. snaps: heights that must be a joint."""
        r = s.r; U0 = u0 if callable(u0) else (lambda v: u0); U1 = u1 if callable(u1) else (lambda v: u1)
        if s.lod:   # far copy: one sheet, cut where the openings are
            us = np.linspace(0, 1, max(2, int((U1((v0 + v1) / 2) - U0((v0 + v1) / 2)) / 2.2) + 2)); vs = np.unique(np.concatenate([np.linspace(v0, v1, max(2, int((v1 - v0) / 2.2) + 2)), snaps]))
            vs = vs[(vs >= v0) & (vs <= v1)]
            extra = [e for f in blocks for a, b in zip(vs[:-1], vs[1:]) for iv in f(a, b) for e in iv]
            um = np.unique(np.round(np.concatenate([U0(v0) + us * (U1(v0) - U0(v0)), extra]), 3)) if extra else None
            uu = np.array([[(um if um is not None else U0(v) + us * (U1(v) - U0(v)))] for v in vs])[:, 0].T; vv = np.broadcast_to(vs, uu.shape)
            if um is not None: uu = np.array([np.clip(um, U0(v), U1(v)) for v in vs]).T
            keep = np.ones((uu.shape[0] - 1, len(vs) - 1), bool)
            for j in range(len(vs) - 1):
                for f in blocks:
                    for a, b in f(vs[j], vs[j + 1]): c = (uu[:-1, j] + uu[1:, j]) / 2; keep[(c > a) & (c < b), j] = False
            P = Pf(uu.ravel(), vv.ravel()); N = Nf(uu.ravel(), vv.ravel()); s.grid(slot, (P - N * .01).reshape(*uu.shape, 3), N[0], (col[0] * .93, col[1], col[2], .5), keep); return
        vs = [v0]
        while vs[-1] < v1 - ch[0] * .6: vs.append(vs[-1] + r.uniform(*ch))
        vs = np.array(vs); vs = v0 + (vs - v0) * (v1 - v0) / (vs[-1] - v0); w = np.ones(len(vs)); w[0] = w[-1] = 0
        for sn in snaps:
            if v0 < sn < v1: k = 1 + np.argmin(abs(vs[1:-1] - sn)); vs[k] = sn; w[k] = 0
        order = np.argsort(vs); vs, w = vs[order], w[order]; ph = r.uniform(0, 100, len(vs))
        line = lambda j, u: vs[j] + w[j] * wav * (np.sin(u * 2.1 + ph[j]) + .6 * np.sin(u * 4.7 + ph[j] * 2))
        Q = []
        for j in range(len(vs) - 1):
            a, b = vs[j], vs[j + 1]; vm = (a + b) / 2; cuts = sorted([c for f in blocks for c in f(a, b)]); free = []; x = U0(vm)
            for ca, cb in cuts:
                if ca > x + .02: free.append((x, ca))
                x = max(x, cb)
            if U1(vm) > x + .02: free.append((x, U1(vm)))
            for fa, fb in free:
                xs = [fa]
                while xs[-1] < fb: xs.append(xs[-1] + r.uniform(*ln) * (1 if len(xs) > 1 else r.uniform(.5, 1)))
                xs[-1] = fb
                if len(xs) > 2 and xs[-1] - xs[-2] < ln[0] * .5: xs.pop(-2)
                xs = np.array(xs); sl = r.uniform(-slant, slant, len(xs)); sl[0] = sl[-1] = 0
                e0 = [(U0(b) - U0(a)) / 2 if fa == U0(vm) else 0, (U1(b) - U1(a)) / 2 if fb == U1(vm) else 0]; sl[0] = e0[0]; sl[-1] = e0[1]
                for i in range(len(xs) - 1):
                    q = [(xs[i] - sl[i], 0), (xs[i + 1] - sl[i + 1], 0), (xs[i + 1] + sl[i + 1], 1), (xs[i] + sl[i], 1)]
                    Q.append([(u, line(j + k, u)) for u, k in q])
        if not Q: return
        Q = np.array(Q); n = len(Q); cen = Q.mean(1); keep = np.ones(n, bool)
        if s.mask is not None: keep = s.mask(Pf(cen[:, 0], cen[:, 1]))
        if top is not None: keep &= top(cen[:, 0], cen[:, 1])
        Q = Q[keep]; n = len(Q); k = sub + 3; wl = np.linalg.norm(Q[:, 1] - Q[:, 0], axis=1); hl = np.linalg.norm(Q[:, 3] - Q[:, 0], axis=1); g = .008
        def par(L): e = np.minimum(bev, L * .3) / L; return np.stack([g / L] + [e + (1 - 2 * e) * (i / (k - 3) if k > 3 else .5) for i in range(k - 2)] + [1 - g / L], 1)
        a, b = par(wl), par(hl); A = np.repeat(a[:, :, None], k, 2); B = np.repeat(b[:, None, :], k, 1)
        edge = np.zeros((k, k), bool); edge[[0, -1]] = True; edge[:, [0, -1]] = True; cor = np.zeros((k, k)); cor[[0, 0, -1, -1], [0, -1, 0, -1]] = 1
        A = A + cor * (.5 - A) * .06; B = B + cor * (.5 - B) * .06
        W = (Q[:, None, None, 0] * ((1 - A) * (1 - B))[..., None] + Q[:, None, None, 1] * (A * (1 - B))[..., None] + Q[:, None, None, 2] * (A * B)[..., None] + Q[:, None, None, 3] * ((1 - A) * B)[..., None])
        D = np.where(edge, -rim, r.uniform(-bulge, bulge, (n, k, k)) * .6 + r.uniform(-bulge, bulge, (n, 1, 1)))
        fu, fv = W[..., 0].ravel(), W[..., 1].ravel(); P = Pf(fu, fv).reshape(n, k, k, 3); Nn = Nf(fu, fv).reshape(n, k, k, 3); P = P + Nn * D[..., None]
        du, dv = np.gradient(P, axis=1), np.gradient(P, axis=2); N = unit(np.cross(du, dv)); N *= np.where(np.sum(N * Nn, -1, keepdims=True) < 0, -1, 1)
        N = unit(np.where(edge[None, ..., None], N * .8 + Nn * .4, N * .5 + Nn * .6))
        T = np.stack([col[0] * r.uniform(.8, 1.16, n), np.clip(col[1] + r.normal(0, .3, n), -1, 1), np.clip(col[2] + r.normal(0, .14, n), 0, 1), r.random(n)], 1)
        i, j = np.meshgrid(np.arange(k - 1), np.arange(k - 1), indexing='ij'); c = (i * k + j).ravel(); I = np.concatenate([np.stack([c, c + k, c + k + 1], 1), np.stack([c, c + k + 1, c + 1], 1)])
        I = (I[None] + np.arange(n)[:, None, None] * k * k).reshape(-1, 3); s.add(slot, P.reshape(-1, 3), N.reshape(-1, 3), np.repeat(T, k * k, 0), I)
    # --- tiled roofs ---
    def roof(s, C, ex, en, R0, h0, dmax, prof, lift, pitch=.3, tile=.33, r=.075, seg=4, steps=True, wall=None, under=True, hole=None, caps=True, rafters=True, col=(1., 0., .35), eave=True):
        """One slope. C = point under the middle of the ridge at eave height, ex along the eave, en outward, R0 = eave distance from C,
        dmax(x) = how far in from the eave a row runs (metres), prof(d) height, lift(x,d) upturn of the corners, wall = distance eave to wall."""
        C, ex, en = (np.asarray(a, float) for a in (C, ex, en)); rn = s.r
        if s.big and s.lod == 0 and en[2] > .9: s.lod = 1; q = s.roof(C, ex, en, R0, h0, dmax, prof, lift, wall=wall, under=under, hole=hole, col=col, eave=eave); s.lod = 0; return q
        pos = lambda x, d: C + ex * np.asarray(x)[..., None] + en * (R0 - np.asarray(d))[..., None] + UP * (prof(np.asarray(d)) + lift(np.asarray(x), np.asarray(d)))[..., None]
        def nor(x, d): e = .05; return unit(np.cross(pos(x + e, d) - pos(x - e, d), pos(x, d + e) - pos(x, d - e))) * np.sign(np.dot(np.cross(ex, -en), UP))
        full = float(np.max(dmax(np.linspace(-h0, h0, 41)))); alive = lambda P: (np.ones(len(P), bool) if s.mask is None else s.mask(P)) & (np.ones(len(P), bool) if hole is None else ~hole(P))
        hs = np.linspace(-1, 1, 13 if s.lod == 0 else 7)
        def sheet(slot, off, ref, t, nd):     # whole surface, for the boards below and for the far copy
            ds = np.linspace(0, full, nd); q = np.linspace(0, h0, 200); reach = dmax(q)
            lim = np.array([np.max(q[reach >= d - 1e-6], initial=0.) for d in ds]); xs = hs[None] * lim[:, None]; dd = np.broadcast_to(ds[:, None], xs.shape)
            P = pos(xs, dd) + nor(xs, dd) * off; k = alive((((P[:-1, :-1] + P[1:, 1:]) / 2)).reshape(-1, 3)).reshape(nd - 1, len(hs) - 1); m, s.mask = s.mask, None; s.grid(slot, P, ref, t, k); s.mask = m
        nd = max(3, int(full / 1.1) + 2)
        if s.lod: sheet('rooftile', .03, UP, (col[0] * .92, col[1], col[2], .5), nd)
        if under: sheet('wood', -.12, -UP, (.8, 0, .3, .5), nd if s.lod == 0 else 3)
        if eave:
            x = np.linspace(-h0, h0, max(2, int(h0 / .5)) if s.lod == 0 else 7); p, q = s.rect(.05, .13 if s.lod == 0 else .2, 0); s.sweep('wood', pos(x, 0 * x) - UP * .07, p, q, s.tint(.8, 0, .3))
        if s.lod: return pos
        n = int(2 * h0 / pitch); xk = (np.arange(n) - (n - 1) / 2) * pitch
        # cover tiles: half pipes, each one a little narrower at its upper end so the rows look laid by hand
        X, Dd, R, S, Tt, J = [], [], [], [], [], []; sl = math.sqrt(1 + (prof(np.array([full]))[0] / full) ** 2)
        for i, x in enumerate(xk):
            L = float(dmax(np.array([x]))[0])
            if L < .12: continue
            nt = max(1, round(L * sl / tile)); e = np.linspace(0, L, nt + 1); wob = np.cumsum(rn.normal(0, .003, nt + 1))
            for j in range(nt):
                t = (col[0] * rn.uniform(.78, 1.2), np.clip(col[1] + rn.normal(0, .3), -1, 1), np.clip(col[2] + rn.normal(0, .15), 0, 1), rn.random()); a = rn.uniform(-.006, .008)
                if steps: X += [x + wob[j]] * 2; Dd += [e[j], e[j + 1]]; R += [r, r * .84]; J += [a, a - .008]; S += [(i, j, 0), (i, j, 1)]; Tt += [t, t]
                else:
                    if j == 0: X.append(x); Dd.append(0.); R.append(r); J.append(a); S.append((i, 0, 0)); Tt.append(t)
                    X.append(x + wob[j]); Dd.append(e[j + 1]); R.append(r); J.append(a); S.append((i, j + 1, 0)); Tt.append(t)
        if X:
            X, Dd, R, J, S, Tt = map(np.array, (X, Dd, R, J, S, Tt)); c = pos(X, Dd); N = nor(X, Dd); k = alive(c); a = np.linspace(0, math.pi, seg + 1)
            P = c[:, None] + ex * (np.cos(a)[None] * R[:, None])[..., None] + N[:, None] * (np.sin(a)[None] * R[:, None] * 1.1 + J[:, None])[..., None]; Nn = ex * np.cos(a)[None, :, None] + N[:, None] * np.sin(a)[None, :, None]
            same = (S[1:, 0] == S[:-1, 0]) & k[1:] & k[:-1]; q = np.nonzero(same)[0] * (seg + 1); m = np.arange(seg); A = (q[:, None] + m).ravel(); w = seg + 1
            s.add('rooftile', P.reshape(-1, 3), Nn.reshape(-1, 3), np.repeat(Tt, w, 0), np.concatenate([np.stack([A, A + 1, A + w + 1], 1), np.stack([A, A + w + 1, A + w], 1)]))
            if caps:                          # round end tiles with a raised rim
                for i in np.nonzero((S[:, 1] == 0) & (S[:, 2] == 0) & k)[0]:
                    m = 7; an = np.linspace(0, 2 * math.pi, m, endpoint=False) + .39; o = unit(en - UP * .15); u = unit(np.cross(ex, o)); u = u * np.sign(u @ UP); ring = lambda q: ex * (np.cos(an) * q)[:, None] + u * (np.sin(an) * q)[:, None]
                    c0 = c[i] + N[i] * r * .15; P = np.concatenate([c0 + o * .035 + ring(r * 1.12), c0 + o * .035 + ring(r * .8), c0 + o * .018 + ring(r * .72), [c0 + o * .03]]); a_ = np.arange(m); b_ = (a_ + 1) % m
                    if s.big: s.add('rooftile', P[[*range(m), -1]] * 1., np.broadcast_to(o, (m + 1, 3)), Tt[i], np.stack([a_, b_, np.full(m, m)], 1)); continue
                    I = np.concatenate([np.stack([a_, b_, b_ + m], 1), np.stack([a_, b_ + m, a_ + m], 1), np.stack([a_ + m, b_ + m, b_ + 2 * m], 1), np.stack([a_ + m, b_ + 2 * m, a_ + 2 * m], 1), np.stack([a_ + 2 * m, b_ + 2 * m, np.full(m, 3 * m)], 1)])
                    s.add('rooftile', P, np.broadcast_to(o, P.shape), Tt[i], I)
        # pan tiles between the rows
        P, N, T, I = [], [], [], []; nb = 0; hp = pitch / 2
        for i in range(n + 1):
            x = (i - n / 2) * pitch; L = float(dmax(np.array([x]))[0])
            if L < .1: continue
            nt = max(1, round(L * sl / (tile if steps else tile * 1.5))); e = np.linspace(0, L, nt + 1); a, b = e[:-1], e[1:]; o = np.ones(nt)
            k = alive(pos(x * o, (a + b) / 2)); lo = rn.uniform(-.004, .004, nt); st = .02 if steps else 0
            q = [pos((x + sx * hp) * o, d) + nor(x * o, d) * (h + lo)[:, None] for sx, d, h in ((-1, a, st), (1, a, st), (1, b, 0), (-1, b, 0))]; nn = nor(x * o, (a + b) / 2)
            f = pos(x * o, a) - UP * .02 if steps else None
            P.append(np.stack(q, 1)[k].reshape(-1, 3)); N.append(np.stack([unit(nn - ex * sx * .5) for sx in (-1, 1, 1, -1)], 1)[k].reshape(-1, 3))
            t = np.stack([col[0] * rn.uniform(.7, 1.1, nt), np.clip(col[1] + rn.normal(0, .3, nt), -1, 1), np.clip(col[2] + .12 + rn.normal(0, .15, nt), 0, 1), rn.random(nt)], 1); T.append(np.repeat(t[k], 4, 0))
            m = int(k.sum()); z = nb + np.arange(m) * 4; I += [np.stack([z, z + 1, z + 2], 1), np.stack([z, z + 2, z + 3], 1)]; nb += m * 4
            if caps and k[0] and L > .3 and not s.big:      # hanging lip of the lowest pan tile
                p0, p1 = pos(np.array([x - hp + r * .6]), np.zeros(1))[0], pos(np.array([x + hp - r * .6]), np.zeros(1))[0]; pm = (p0 + p1) / 2 - UP * .085; o = en
                s.add('rooftile', [p0 + o * .02 + UP * .02, p1 + o * .02 + UP * .02, p1 + o * .02 - UP * .04, pm + o * .02, p0 + o * .02 - UP * .04], np.broadcast_to(o, (5, 3)), t[0], [(0, 1, 2), (0, 2, 3), (0, 3, 4)])
        if P: s.add('rooftile', np.concatenate(P), np.concatenate(N), np.concatenate(T), np.concatenate(I))
        if rafters and wall:                  # rafters under the eave, seen from the path below; they outlast the tiles
            m = s.mask; s.mask = None if m is None else (lambda p, m=m: m(p + V(0, -.5, 0)) )
            for x in np.arange(-h0 + .2, h0 - .1, .44 if not s.big else .6):
                L = min(float(dmax(np.array([x]))[0]), wall + .15)
                if L < .25: continue
                d = np.linspace(.05, L, (3 if m is None else 7) if not s.big else 2); p, q = s.rect(.075, .1, .0); s.sweep('wood', pos(np.full(len(d), x), d) - UP * .2, p, q, s.tint(.9, .1, .25))
            s.mask = m
        return pos
    def hip(s, pos, h0, d1, sgn, r=.13, d0=0., head=None, n=7, off=0.):
        """Ridge down a corner between two slopes, with a dragon head at its foot"""
        d = np.linspace(d0, d1, n if s.lod == 0 else 4); p = pos(sgn * (h0 - d - off), d) + UP * r * .75; t = s.tint(.9, 0, .45)
        w = r * 1.9; prof = [(-w, -r * 1.3), (-w, r * .2), (-w * .8, r * .2), (-w * .8, r * .75), (-w * .45, r * 1.25), (0, r * 1.45), (w * .45, r * 1.25), (w * .8, r * .75), (w * .8, r * .2), (w, r * .2), (w, -r * 1.3)] if s.lod == 0 else [(-w, -r), (-w * .7, r), (w * .7, r), (w, -r)]
        q = np.array(prof); nn = unit(q + V(0, .02)); s.sweep('rooftile', p, prof, nn, t, closed=False)
        return p
    def ridge(s, a, b, r=.2, rise=.25, t=None):
        a, b = np.asarray(a, float), np.asarray(b, float); n = 15 if s.lod == 0 else 6; u = np.linspace(-1, 1, n); p = (a + b) / 2 + (b - a) / 2 * u[:, None] + UP * (rise * abs(u) ** 3)[:, None]; t = s.tint(.9, 0, .4) if t is None else t
        if s.lod: q, m = s.rect(r * 2, r * 3.4, 0); s.sweep('rooftile', p, q, m, t); return p
        for k, (w, h, y) in enumerate(((2.5, .9, -1.2), (2.15, .28, -.6), (1.75, .7, -.1), (2.1, .25, .38), (1.7, .5, .75))):   # stacked flat tiles, then the round cap
            q, m = s.rect(r * w, r * h, .012); s.sweep('rooftile', p + UP * r * y, q, m, s.tint(.9, 0, .4))
        q, m = s.circ(r * .62, 9); s.sweep('rooftile', p + UP * r * 1.25, q, m, t); return p
    def mesh(s, slot, M, pos, R=None, sc=1., t=None, free=False):
        """a ready sculpture (P,N,I) set at a place; R rows = its x,y,z axes"""
        P, N, I = M; R = np.eye(3) if R is None else np.asarray(R, float); pos = np.asarray(pos, float)
        if not free and not s.ok(pos): return
        s.add(slot, P * sc @ R + pos, N @ R, s.tint() if t is None else t, I)

# --- finishing ---
def finish(g):
    """-> slot: (P,N,T,I) with weathering in the age channel, winding fixed, mirrored to three.js axes"""
    g.flush(); out = {}
    if 'iron' in g.slots: g.slots.setdefault('metal', []).extend(g.slots.pop('iron'))
    for slot, L in g.slots.items():
        o = 0; P, N, T, I = [], [], [], []
        for p, n, t, i in L: P.append(p); N.append(n); T.append(t); I.append(i + o); o += len(p)
        P, N, T, I = np.concatenate(P), np.concatenate(N), np.concatenate(T).copy(), np.concatenate(I)
        fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); ar = np.linalg.norm(fn, axis=1); I, fn = I[ar > 1e-7], fn[ar > 1e-7]
        flip = np.sum(fn * N[I].sum(1), 1) > 0   # z is mirrored below, which turns every triangle round once
        I[flip] = I[flip][:, [0, 2, 1]]
        n1 = fbm(P, .55, 3); n2 = fbm(P, 2.4, 9)
        T[:, 2] = np.clip(T[:, 2] + (n1 - .5) * .7 + np.clip(N[:, 1], 0, 1) * .18 * (n2 > .45) + np.clip(.5 - P[:, 1] * .5, 0, 1) * .22, 0, 1); T[:, 0] *= .9 + .2 * n2
        P, N = P * [1, 1, -1], unit(N) * [1, 1, -1]; out[slot] = [P, N, T, I]
    return out
