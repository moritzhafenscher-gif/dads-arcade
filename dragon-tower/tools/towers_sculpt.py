"""Dragon carvings, made in Blender: rough volumes are fused (voxel remesh), smoothed and reduced. Original design."""
import bpy, numpy as np, math
from towers_kit import V, unit, UP, Group
def tube(pts, rad, m=10):
    """closed tapered tube as (verts, faces) for the voxel pass"""
    pts = np.asarray(pts, float); rad = np.asarray(rad, float); n = len(pts); d = unit(np.gradient(pts, axis=0)); a = np.linspace(0, 2 * math.pi, m, endpoint=False)
    s = np.cross(V(0, 1, .013), d); bad = np.linalg.norm(s, axis=1) < .05; s[bad] = np.cross(V(1, 0, .1), d[bad]); s = unit(s); u = np.cross(d, s)
    P = (pts[:, None] + (s[:, None] * np.cos(a)[None, :, None] + u[:, None] * np.sin(a)[None, :, None]) * rad[:, None, None]).reshape(-1, 3); F = []
    for i in range(n - 1):
        for j in range(m): k = (j + 1) % m; F.append((i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j))
    return P, F + [tuple(range(m))[::-1], tuple(range((n - 1) * m, n * m))]
def curve(ctrl, n):
    """smooth line through control points (Catmull-Rom)"""
    c = np.asarray(ctrl, float); c = np.concatenate([[2 * c[0] - c[1]], c, [2 * c[-1] - c[-2]]]); u = np.linspace(0, len(c) - 3 - 1e-9, n); i = u.astype(int); t = (u - i)[:, None]; a, b, d, e = c[i], c[i + 1], c[i + 2], c[i + 3]
    return .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t ** 2 + (3 * b - a - 3 * d + e) * t ** 3)
def ball(c, r, m=12):
    a = np.linspace(-1, 1, 9); r = np.broadcast_to(np.asarray(r, float), 3); P, F = tube(np.stack([0 * a, 0 * a, a], 1), np.sqrt(1 - a * a * .998), m); return P * r + c, F
def fuse(parts, voxel, faces, smooth=4):
    vs, fs, o = [], [], 0
    for P, F in parts: vs.append(P); fs += [tuple(i + o for i in f) for f in F]; o += len(P)
    me = bpy.data.meshes.new('d'); me.from_pydata(np.concatenate(vs).tolist(), [], fs); me.update(); ob = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    m = ob.modifiers.new('n', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m = ob.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = smooth
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); nf = sum(len(p.vertices) - 2 for p in e.polygons)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, faces / nf); m.use_collapse_triangulate = True
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); e = ev.to_mesh(); e.calc_loop_triangles()
    P = np.array([v.co for v in e.vertices]); N = np.array([v.normal for v in e.vertices]); I = np.array([t.vertices for t in e.loop_triangles]); ev.to_mesh_clear(); bpy.data.objects.remove(ob); return P, N, I
def cones(L):
    """thin parts the voxels would swallow: teeth, spines, whiskers, fins. each: base, tip, width vector, thickness vector"""
    P, N, I = [], [], []; o = 0
    for b, t, w, k in L:
        b, t, w, k = map(lambda q: np.asarray(q, float), (b, t, w, k)); q = [b + w, b + k, b - w, b - k]
        for i in range(4):
            tri = np.array([q[i], q[(i + 1) % 4], t]); n = unit(tri.mean(0) - (b * .8 + t * .2)); n = unit(n - unit(t - b) * (n @ unit(t - b))); P += list(tri); N += [n] * 3; I.append((o, o + 1, o + 2)); o += 3
    return np.array(P), np.array(N), np.array(I)
def join(*M):
    P, N, I, o = [], [], [], 0
    for p, n, i in M: P.append(p); N.append(n); I.append(i + o); o += len(p)
    return np.concatenate(P), np.concatenate(N), np.concatenate(I)
def head(level):
    """Dragon head looking along +z, neck at the origin, about 1.5 long"""
    H = [tube(curve([(0, -.25, -.55), (0, -.02, -.25), (0, .1, .05)], 6), [.27, .28, .27, .27, .28, .26]), ball((0, .16, .12), (.27, .24, .32)), ball((0, .13, .42), (.2, .15, .3)), ball((0, .13, .72), (.165, .12, .2)), ball((0, .2, .86), (.13, .075, .09))]
    H.append(tube(curve([(0, -.05, .1), (0, -.13, .35), (0, -.2, .62), (0, -.19, .78)], 7), [.17, .16, .15, .135, .12, .1, .06]))     # lower jaw, open
    for s in (-1, 1):
        H += [ball((s * .075, .235, .89), .05), ball((s * .17, .27, .28), (.085, .07, .15)), ball((s * .23, .02, .1), (.09, .16, .15))]                                     # nostril, brow, jaw muscle
        H.append(tube(curve([(s * .13, .33, .05), (s * .2, .52, -.18), (s * .3, .63, -.5), (s * .3, .8, -.78)], 9), np.linspace(.075, .02, 9)))                             # horn
        H.append(tube(curve([(s * .21, .5, -.2), (s * .33, .6, -.2), (s * .42, .74, -.32)], 5), np.linspace(.045, .018, 5)))                                                # its branch
        H.append(tube(curve([(s * .18, .3, .42), (s * .15, .245, .6), (s * .1, .25, .78)], 5), [.04, .045, .045, .04, .03]))                                              # nose ridge
    M = fuse(H, .028 if level == 0 else .045, [3000, 460, 130][level], 3 if level == 0 else 2)
    if level == 2: return M
    C = []; few = level > 0
    for s in (-1, 1):
        for i in range(0, 7, 2 if few else 1): z = .48 + i * .062; C.append(((s * (.155 - i * .009), .05, z), (s * (.15 - i * .009), -.055 - (.05 if i in (1, 5) else 0), z + .02), (0, 0, .022), (.016, 0, 0)))     # upper teeth
        for i in range(0, 6, 2 if few else 1): z = .46 + i * .058; C.append(((s * (.12 - i * .009), -.09, z), (s * (.125 - i * .009), .0 + (.05 if i == 4 else 0), z + .02), (0, 0, .02), (.015, 0, 0)))
        for i in range(0, 6, 2 if few else 1): a = -.7 + i * .42; C.append(((s * .22, .02 + .16 * math.sin(a), -.08), (s * (.42 + .1 * math.cos(a)), .02 + .42 * math.sin(a) + .05, -.48 - .12 * (i % 2)), (0, .075 * math.cos(a), .075 * abs(math.sin(a)) + .02), (.02, 0, .03)))   # mane
        C.append(((s * .15, .16, .84), (s * .55, .3, .95), (0, .02, 0), (0, 0, .02)))                                                                                       # whisker
    for i in range(5): z = .02 - i * .13; C.append(((0, .37 - i * .035 - i * i * .012, z), (0, .62 - i * .05 - i * i * .012, z - .2), (0, 0, .09), (.025, 0, 0)))                  # crest
    for i in range(5): x = (i - 2) * .07; C.append(((x, -.24, .6), (x * 1.3, -.5 - .1 * (i % 2), .52), (.03, 0, 0), (0, 0, .025)))                                                 # beard
    return join(M, cones(C))
def eyes():
    P, F = ball((0, 0, 0), .05, 8); return P
def body(path, rad, spine=.55, m=14, legs=(), ups=None, scales=True):
    """scaled snake body along a path, with spines on its back; returns one mesh. ups = direction of the back"""
    path = np.asarray(path, float); n = len(path); rad = np.asarray(rad, float); d = unit(np.gradient(path, axis=0)); up = np.broadcast_to(UP if ups is None else np.asarray(ups, float), path.shape); s = unit(np.cross(up, d)); u = unit(np.cross(d, s))
    a = np.linspace(0, 2 * math.pi, m, endpoint=False); i, j = np.meshgrid(np.arange(n), np.arange(m), indexing='ij')
    k = 1 + (.07 * ((i + j) % 2) * (np.sin(a)[None] > -.35) if scales else 0); r = rad[:, None] * k * np.where(np.sin(a) < -.5, .92, 1)[None]
    Dv = s[:, None] * np.cos(a)[None, :, None] + u[:, None] * np.sin(a)[None, :, None]; P = path[:, None] + Dv * r[..., None]
    du, dv = np.gradient(P, axis=0), np.roll(P, -1, 1) - np.roll(P, 1, 1); N = unit(np.cross(dv, du)); N *= np.where(np.sum(N * Dv, -1, keepdims=True) < 0, -1, 1)
    q = np.arange((n - 1) * m).reshape(n - 1, m); q2 = np.roll(q, -1, 1); I = np.concatenate([np.stack([q, q2, q2 + m], -1).reshape(-1, 3), np.stack([q, q2 + m, q + m], -1).reshape(-1, 3)])
    C = []; L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); x = 0
    while x < L[-1]:
        k = min(n - 1, int(np.searchsorted(L, x))); w = rad[k]; C.append((path[k] + u[k] * w * .9, path[k] + u[k] * w * (1 + 2.4 * spine) - d[k] * w * .9, d[k] * w * .5, s[k] * w * .12)); x += max(w * .95, .1)
    M = [(P.reshape(-1, 3), N.reshape(-1, 3), I), cones(C)]
    for c, si, sc in legs: M.append(claw(c, si, sc))
    return join(*M)
def claw(c, side, sc):
    """a leg that holds on: thigh, shin, three talons. c = shoulder, side = unit vector away from the body"""
    c, side = np.asarray(c, float), np.asarray(side, float); f = unit(np.cross(side, UP)); k = c + side * .55 * sc + UP * .3 * sc; h = c + side * .85 * sc - UP * .45 * sc + f * .15 * sc
    P, F = tube(curve([c, k, h], 7), np.array([.3, .27, .22, .17, .14, .12, .13]) * sc, 8); I = np.array([t for q in F for t in [(q[0], q[a], q[a + 1]) for a in range(1, len(q) - 1)]]); cen = np.repeat(curve([c, k, h], 7), 8, 0); N = unit(P - cen)
    T = [(h, h + (side * math.cos(a) + f * math.sin(a)) * .5 * sc - UP * .22 * sc, UP * .09 * sc, unit(np.cross(UP, side * math.cos(a) + f * math.sin(a))) * .07 * sc) for a in (-.7, 0, .7, 2.6)]
    return join((P, N, I), cones(T))
def ridge_dragon(level):
    """Sits on the end of a ridge, looks out along +z, tail curled up behind. Base at y=0, about 2.6 high"""
    n = [64, 26, 12][level]; p = curve([(0, 2.15, -1.05), (.1, 2.5, -1.45), (-.05, 2.2, -1.85), (0, 1.4, -1.75), (0, .62, -1.3), (.0, .42, -.6), (0, .5, 0), (0, 1.05, .22), (0, 1.6, .05), (0, 1.95, .2)], n)
    u = np.linspace(0, 1, n); r = np.interp(u, [0, .15, .45, .65, .85, 1], [.05, .15, .33, .4, .32, .27]); d = unit(np.gradient(p, axis=0)); ups = np.cross(d, V(1, 0, 0)); ups = np.where((np.arange(n) > 0)[:, None], ups, ups)
    legs = [] if level == 2 else [((s * .3, .55, z), (s, 0, 0), .55) for s in (-1, 1) for z in (-.95, .05)]
    P, N, I = body(p, r, .8, [14, 9, 6][level], legs, ups, level == 0); h = head(level); M = join((P, N, I), (h[0] * .95 + V(0, 2.02, .55), h[1], h[2])) 
    if level == 2: return M
    t = p[0]; F = [(t, t + V(x, y, z), V(.02, .0, .1), V(.03, 0, 0)) for x, y, z in ((0, .5, .35), (0, .62, .0), (0, .3, .55), (.25, .45, .2), (-.25, .45, .2))]; return join(M, cones(F))   # tail tuft
