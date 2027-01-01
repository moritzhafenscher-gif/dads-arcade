# Sculpting with distance functions: shapes are formulas (metres), a mesh comes out with colour, surface, ambient shade and bone weights.
# A Part = (name, sdf(P) -> distance, lo, hi, cell, paint(P, N) -> dict, bones). pack() writes one .bin that shared/figure.js reads.
import numpy as np, json, struct, sys
from skimage.measure import marching_cubes
import fast_simplification as fs
A = lambda *v: np.array(v, float)
def sm(a, b, v): u = np.clip((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u)
def lerp(a, b, u): return a + (b - a) * u
# ---- noise
def _h(i): i = (i * 1597334673) & 0xFFFFFFFF; i ^= i >> 15; i = (i * 2246822519) & 0xFFFFFFFF; i ^= i >> 13; return i.astype(np.float64) / 2147483647.5 - 1
def noise(P, f=1., seed=0):
    Q = P * f + seed * 17.13; I = np.floor(Q).astype(np.int64); F = Q - I; U = F * F * (3 - 2 * F); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                k = ((I[..., 0] + a) * 73856093 ^ (I[..., 1] + b) * 19349663 ^ (I[..., 2] + c) * 83492791) & 0xFFFFFFFF
                o = o + _h(k) * (U[..., 0] if a else 1 - U[..., 0]) * (U[..., 1] if b else 1 - U[..., 1]) * (U[..., 2] if c else 1 - U[..., 2])
    return o
def fbm(P, f=1., n=3, seed=0): return sum(noise(P, f * 2 ** i, seed + i) * .5 ** i for i in range(n))
# ---- shapes
ln = lambda v: np.sqrt((v * v).sum(-1))
def sphere(P, c, r): return ln(P - c) - r
def ell(P, c, r): r = np.asarray(r, float); Q = (P - c) / r; k0 = ln(Q); k1 = ln(Q / r); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
def cone(P, a, b, r0, r1): # round cone as a tapered capsule
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; u = np.clip(((P - a) @ d) / (d @ d), 0, 1); return ln(P - a - u[..., None] * d) - lerp(r0, r1, u)
def box(P, c, h, r=0., R=None):
    Q = P - np.asarray(c, float); Q = Q @ R if R is not None else Q; q = np.abs(Q) - (np.asarray(h, float) - r); return ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def cyl(P, a, b, r, e=0.):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; L = np.sqrt(d @ d); d = d / L; Q = P - a; y = Q @ d; x = ln(Q - y[..., None] * d) - (r - e); y = np.abs(y - L / 2) - (L / 2 - e); return np.minimum(np.maximum(x, y), 0) + np.sqrt(np.maximum(x, 0) ** 2 + np.maximum(y, 0) ** 2) - e
def torus(P, c, n, R, r): n = np.asarray(n, float); Q = P - np.asarray(c, float); y = Q @ n; x = ln(Q - y[..., None] * n) - R; return np.sqrt(x * x + y * y) - r
def U(a, b, k=0.):
    if k <= 0: return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def Us(k, *a):
    o = a[0]
    for b in a[1:]: o = U(o, b, k)
    return o
def I(a, b, k=0.): return -U(-a, -b, k)
def cut(a, b, k=0.): return I(a, -b, k)
def rot(ax, ang): x, y, z = np.asarray(ax, float) / np.linalg.norm(ax); c, s = np.cos(ang), np.sin(ang); C = 1 - c; return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
mx = lambda P: np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1) # mirror left to right

def mesh(f, lo, hi, cell, keep=.5, block=70):
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); n = np.ceil((hi - lo) / cell).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * cell for i in range(3)]; V = np.empty(n, np.float32)
    for i in range(0, n[0], block):
        G = np.stack(np.meshgrid(ax[0][i:i + block], ax[1], ax[2], indexing='ij'), -1); V[i:i + block] = f(G)
    v, t, _, _ = marching_cubes(V, 0., spacing=(cell,) * 3); v = v + lo; t = t[:, ::-1]
    if keep < 1: v, t = fs.simplify(v.astype(np.float32), t.astype(np.int32), target_reduction=1 - keep, agg=3)
    v = np.asarray(v, float)
    for _ in range(3): e = cell * .25; d = f(v); g = grad(f, v, e); v = v - g * np.clip(d, -cell * .4, cell * .4)[:, None] # back onto the true surface
    t = np.asarray(t, np.int64); n = grad(f, v, cell * .5); k = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); return v, t if (k * n[t[:, 0]]).sum() > 0 else t[:, ::-1] # front sides look outwards
def grad(f, v, e): g = np.stack([f(v + e * np.eye(3)[i]) - f(v - e * np.eye(3)[i]) for i in range(3)], -1); return g / np.maximum(ln(g), 1e-9)[:, None]
def seg_dist(P, a, b): d = b - a; u = np.clip(((P - a) @ d) / max(d @ d, 1e-12), 0, 1); return ln(P - a - u[:, None] * d)
def weights(v, segs, allowed, soft):
    """segs {bone: (i, a, b)}; weight falls off with the distance to the bone's line compared with the nearest one"""
    names = [b for b in segs if b in allowed]; D = np.stack([seg_dist(v, np.asarray(segs[b][1], float), np.asarray(segs[b][2], float)) for b in names], 1); m = D.min(1, keepdims=True); w = np.exp(-((D - m) / soft) ** 2 * 1.5) * (D - m < soft * 1.8); o = np.argsort(-w, 1)[:, :4]; W = np.take_along_axis(w, o, 1); W /= W.sum(1, keepdims=True); ids = np.array([segs[b][0] for b in names]); ix = ids[o]
    if ix.shape[1] < 4: p = 4 - ix.shape[1]; ix = np.pad(ix, ((0, 0), (0, p))); W = np.pad(W, ((0, 0), (0, p)))
    return ix, W
def shade(whole, v, n, size):
    o = np.zeros(len(v))
    for d, w in ((.12, .3), (.35, .35), (1., .35)): d = d * size; o += w * np.clip(whole(v + n * d) / d, 0, 1)
    return np.clip(.15 + .85 * o, 0, 1)

class Model:
    def __init__(s, name, segs=None, size=.25): s.name, s.segs, s.size, s.parts = name, segs, size, []
    def add(s, sdf, lo, hi, cell, paint, bones=None, soft=.05, keep=.3, ao=True): s.parts.append((sdf, lo, hi, cell, paint, bones, soft, keep, ao)); return s
    def build(s):
        whole = lambda P: np.minimum.reduce([p[0](P) for p in s.parts if p[8]] or [s.parts[0][0](P) * 0 + 9]); out = {k: [] for k in ('p', 'n', 'c', 's', 'i', 'w')}; T = []; o = 0
        for sdf, lo, hi, cell, paint, bones, soft, keep, ao in s.parts:
            v, t = mesh(sdf, lo, hi, cell, keep); n = grad(sdf, v, cell * .5); q = paint(v, n); k = len(v); full = lambda x, m: np.broadcast_to(np.asarray(x, float), (k, m) if m > 1 else (k,))
            a = shade(whole, v, n, s.size); out['p'].append(v); out['n'].append(n); out['c'].append(np.concatenate([full(q['c'], 3) if np.ndim(q['c']) < 2 else q['c'], full(q.get('r', .8), 1)[:, None]], 1)); out['s'].append(np.stack([full(q.get('metal', 0), 1), full(q.get('cloth', 0), 1), full(q.get('wear', 0), 1), a], 1))
            if s.segs: i, w = weights(v, s.segs, bones or list(s.segs), soft)
            else: i, w = np.zeros((k, 4), int), np.tile([1., 0, 0, 0], (k, 1))
            out['i'].append(i); out['w'].append(w); T.append(t + o); o += k
        s.out = {k: np.concatenate(v) for k, v in out.items()}; s.t = np.concatenate(T); print(s.name, 'vertices', o, 'triangles', len(s.t)); return s
def pack(path, models, extra=None):
    head = {'models': [], 'extra': extra or {}}; blob = bytearray()
    def put(a): 
        while len(blob) % 4: blob.append(0)
        o = len(blob); blob.extend(a.tobytes()); return o
    for m in models:
        O = m.out; lo, hi = O['p'].min(0), O['p'].max(0); sc = float((hi - lo).max()) / 65535; q = np.round((O['p'] - lo) / sc).astype(np.uint16); h = {'name': m.name, 'n': len(q), 't': len(m.t) * 3, 'lo': lo.tolist(), 'sc': sc, 'skin': bool(m.segs)}
        h['p'] = put(np.pad(q, ((0, 0), (0, 1)))); h['nn'] = put(np.pad(np.round(O['n'] * 127).astype(np.int8), ((0, 0), (0, 1)))); col = O['c'].copy(); col[:, :3] = np.sqrt(np.clip(col[:, :3], 0, 1)); h['c'] = put(np.round(np.clip(col, 0, 1) * 255).astype(np.uint8)); h['s'] = put(np.round(np.clip(O['s'], 0, 1) * 255).astype(np.uint8)) # colour as square root: finer in the dark
        if m.segs: w = np.round(O['w'] * 255).astype(int); w[:, 0] += 255 - w.sum(1); h['i'] = put(O['i'].astype(np.uint8)); h['w'] = put(w.astype(np.uint8))
        big = len(q) > 65535; h['big'] = big; h['x'] = put(m.t.astype(np.uint32 if big else np.uint16)); head['models'].append(h)
    j = json.dumps(head, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(path, 'wb').write(struct.pack('<I', len(j)) + j + bytes(blob)); print(path, round((len(j) + len(blob)) / 1e6, 2), 'MB')
