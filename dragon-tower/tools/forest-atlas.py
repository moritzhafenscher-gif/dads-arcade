# python3 tools/forest-atlas.py : paints leaf pictures with numpy, hangs them on modelled twigs in Blender and
# renders the twigs flat (colour without light, normals, alpha) into one 4x4 atlas. Also paints the bark strips. All original.
import bpy, numpy as np, math, random, os
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'forest'); TMP = '/tmp/fo'; os.makedirs(TMP, exist_ok=True)
rs = np.random.RandomState(7); random.seed(7)
lin = lambda c: np.where(np.asarray(c, float) <= .04045, np.asarray(c, float) / 12.92, ((np.asarray(c, float) + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)

def noise(n, cells, tile=False, seed=0):
    r = np.random.RandomState(seed); cy, cx = cells if isinstance(cells, tuple) else (cells, cells); h, w = n if isinstance(n, tuple) else (n, n)
    g = r.rand(cy + 1, cx + 1)
    if tile: g[-1] = g[0]; g[:, -1] = g[:, 0]
    y = np.linspace(0, cy, h, endpoint=False); x = np.linspace(0, cx, w, endpoint=False); iy = y.astype(int); ix = x.astype(int)
    f = lambda t: t * t * (3 - 2 * t); fy = f(y - iy)[:, None]; fx = f(x - ix)[None]
    return (g[iy][:, ix] * (1 - fx) + g[iy][:, ix + 1] * fx) * (1 - fy) + (g[iy + 1][:, ix] * (1 - fx) + g[iy + 1][:, ix + 1] * fx) * fy
def fbm(n, c, seed=0, tile=False, o=4):
    s = 0; a = .5; t = 0
    for k in range(o): cc = tuple(v * 2 ** k for v in c) if isinstance(c, tuple) else c * 2 ** k; s = s + a * noise(n, cc, tile, seed + k); t += a; a *= .5
    return s / t

# ---- single leaves: x right, y up, stem joint at (0,0), leaf grows to y = 1. Value = (mask, vein, edge distance)
S = 512; yy, xx = np.mgrid[0:S, 0:S]; PX = (xx + .5) / S * 1.3 - .65; PY = 1 - (yy + .5) / S * 1.3 + .12   # window 1.3 wide, y from -.18 to 1.12
def soft(d, w): return np.clip(d / w + .5, 0, 1)
AA = 1.3 / S * 1.5
def lobe(a, L, W, teeth, sharp=.62, x0=0, y0=0):
    x = PX - x0; y = PY - y0; u = (x * math.sin(a) + y * math.cos(a)) / L; v = (x * math.cos(a) - y * math.sin(a)) / L
    uu = np.clip(u, 0, 1); prof = W * np.sin(np.pi * uu ** sharp) ** .9 * (1 - .35 * uu)
    prof = prof * (1 + .20 * (1 - np.abs(((uu * teeth) % 1) * 2 - 1.0) * 1.0 - .5)) # serration
    d = np.where((u > 0) & (u < 1), prof - np.abs(v), -1.) * L
    vein = np.exp(-(np.abs(v) * L / (.007 * (1.25 - uu))) ** 2) * (u > 0) * (u < .97)
    sv = np.abs((((u - np.abs(v) * 1.0) * 11) % 1) - .5) / 11 * L; vein = np.maximum(vein, .55 * np.exp(-(sv / .004) ** 2) * (d > 0) * (u > .08))
    return d, vein
def maple():
    D = np.full((S, S), -1.); V = np.zeros((S, S))
    for a, L in zip((0, 38, -38, 76, -76, 118, -118), (.98, .90, .88, .70, .72, .38, .36)):
        d, v = lobe(math.radians(a), L, .155, 13, .66, 0, .0); V = np.where(d > D, v, V); D = np.maximum(D, d)
    D = np.maximum(D, .10 - np.hypot(PX, PY - .03)); return D, V
def pinnate(W, teeth, sharp): return lobe(0, 1.0, W, teeth, sharp)
def ginkgo():
    y = PY + .02; r = np.hypot(PX, y); a = np.arctan2(PX, y); A = 1.02
    R = .86 + .035 * np.sin(a * 9 + 1) + .02 * np.sin(a * 23) - .30 * np.exp(-(a / .045) ** 2) + .05 * np.cos(a * 1.3)
    d = np.minimum(R - r, (A - np.abs(a) + .10 * np.sin(r * 5)) * r * .9); d = np.where(r < .05, -1, d)
    v = .5 + .5 * np.cos(a * 62 + 1.5 * np.sin(r * 9)); return d, .8 * v ** 3 * (r > .12)
SH = {'maple': maple(), 'birch': pinnate(.36, 16, .60), 'ginkgo': ginkgo(), 'oak': pinnate(.27, 11, .74)}
#          body                edge/tips             veins
COL = {'maple': ((.60, .085, .055), (.70, .19, .06), (.74, .23, .12)), 'birch': ((.80, .56, .10), (.66, .37, .08), (.86, .70, .30)),
       'ginkgo': ((.88, .68, .12), (.80, .52, .09), (.80, .60, .12)), 'oak': ((.66, .32, .10), (.47, .22, .09), (.74, .47, .20))}
IM = {}
for i, (k, (d, v)) in enumerate(SH.items()):
    a = soft(d, AA); body, edge, vein = [lin(c) for c in COL[k]]
    n1 = fbm(S, 4, 10 + i); n2 = fbm(S, 26, 40 + i); e = np.clip(np.exp(-np.clip(d, 0, 1) / .035) * .8 + np.clip((n1 - .52) * 4, 0, 1) * .6, 0, 1)[..., None]
    c = body * (1 - e) + edge * e; c = c * (.78 + .44 * n2[..., None]); c = c * (1 - .7 * np.clip(v, 0, 1)[..., None]) + vein * .7 * np.clip(v, 0, 1)[..., None]
    sp = np.clip((fbm(S, 34, 80 + i, o=2) - .74) * 14, 0, 1)[..., None]; c = c * (1 - .65 * sp)
    # a short stalk
    st = (np.abs(PX) < .010) & (PY < .06) & (PY > -.17); a = np.maximum(a, st); c = np.where(st[..., None], lin((.45, .22, .12)), c)
    rgba = np.concatenate([srgb(np.clip(c, 0, 1)), a[..., None]], -1); p = f'{TMP}/leaf-{k}.png'; Image.fromarray((rgba * 255 + .5).astype('u1')).save(p); IM[k] = p

# ---- the Blender scene: tile i sits at (col, row); camera looks down -z
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 64; sc.render.film_transparent = True
sc.view_settings.view_transform = 'Raw'; sc.render.resolution_x = sc.render.resolution_y = 2048; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '16'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 4; cam.location = (2, 2, 5); sc.collection.objects.link(cam); sc.camera = cam
MODE = []
def mat(name, img=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N = t.nodes.new; Lk = t.links.new
    out = N('ShaderNodeOutputMaterial'); em = N('ShaderNodeEmission'); at = N('ShaderNodeAttribute'); at.attribute_name = 'Col'; mul = N('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
    ao = N('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .09; ao.samples = 4
    Lk(at.outputs['Color'], mul.inputs[6])
    if img: ti = N('ShaderNodeTexImage'); ti.image = bpy.data.images.load(img, check_existing=True); Lk(ti.outputs['Color'], mul.inputs[7])
    else: mul.inputs[7].default_value = (1, 1, 1, 1)
    g = N('ShaderNodeMix'); g.data_type = 'RGBA'; g.blend_type = 'MULTIPLY'; g.inputs[0].default_value = .9; Lk(mul.outputs[2], g.inputs[6]); Lk(ao.outputs['Color'], g.inputs[7])
    ge = N('ShaderNodeNewGeometry'); vm = N('ShaderNodeVectorMath'); vm.operation = 'MULTIPLY_ADD'; vm.inputs[1].default_value = (.5, .5, .5); vm.inputs[2].default_value = (.5, .5, .5); Lk(ge.outputs['Normal'], vm.inputs[0])
    sw = N('ShaderNodeMix'); sw.data_type = 'RGBA'; sw.inputs[0].default_value = 0; Lk(g.outputs[2], sw.inputs[6]); Lk(vm.outputs[0], sw.inputs[7]); MODE.append(sw); Lk(sw.outputs[2], em.inputs[0])
    if img: tr = N('ShaderNodeBsdfTransparent'); mx = N('ShaderNodeMixShader'); Lk(ti.outputs['Alpha'], mx.inputs[0]); Lk(tr.outputs[0], mx.inputs[1]); Lk(em.outputs[0], mx.inputs[2]); Lk(mx.outputs[0], out.inputs[0])
    else: Lk(em.outputs[0], out.inputs[0])
    return m
B = {}  # material -> [verts, faces, uvs, cols]
def put(m, v, f, uv, col): b = B.setdefault(m, [[], [], [], []]); o = len(b[0]); b[0] += v; b[1] += [tuple(i + o for i in q) for q in f]; b[2] += uv; b[3] += [col] * len(v)
def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-9)
def leaf(kind, p, d, up, size, col, curl=.25, G=6):
    d = unit(d); x = unit(np.cross(d, up)); n = np.cross(x, d); v = []; uv = []; f = []; tw = random.uniform(-.25, .25)
    for j in range(G + 1):
        for i in range(G + 1):
            a = (i / G - .5) * 1.3; b = j / G * 1.3 - .18; z = -curl * (a * a * 1.1 + max(b, 0) ** 2 * .55) + tw * a * b
            v.append(tuple(p + (x * a + d * b + n * z) * size)); uv.append((i / G, j / G))
    for j in range(G):
        for i in range(G): q = j * (G + 1) + i; f.append((q, q + 1, q + G + 2, q + G + 1))
    put(kind, v, f, uv, col)
def stick(a, b, r0, r1, col, m='wood'):
    a = np.asarray(a, float); b = np.asarray(b, float); d = unit(b - a); x = unit(np.cross(d, (.3, .2, .9))); y = np.cross(d, x); v = []; k = 5
    for p, r in ((a, r0), (b, r1)): v += [tuple(p + (x * math.cos(t * 2 * math.pi / k) + y * math.sin(t * 2 * math.pi / k)) * r) for t in range(k)]
    put(m, v, [(t, (t + 1) % k, (t + 1) % k + k, t + k) for t in range(k)], [(0, 0)] * (2 * k), col)
def ran(a, b): return random.uniform(a, b)
def inside(o, p, m=.045): return m < p[0] - o[0] < 1 - m and .02 < p[1] - o[1] < 1 - m
def tint(lo=.72, hi=1.18, g=.2, green=0): # brightness, red to yellow shift, some leaves still green
    b = ran(lo, hi); s = ran(-g, g)
    return (b * (1 - .35 * s) * (.42 if random.random() < green else 1), b * (1 + 1.1 * s), b * (1 + .4 * s), 1)

def spray(o, kind, size, col, n_side=7, spread=.42, wood=(.10, .055, .035, 1), pairs=True, ang=48, dens=1., droop=0, tintf=tint, cluster=0):
    """A twig that grows from the bottom middle, side twigs left and right, leaves on both."""
    p = np.array([o[0] + .5, o[1] + .0, 0.]); d = np.array([0., 1, 0]); L = .90; K = 14; pts = [p.copy()]
    for i in range(K): d = unit(d + np.array([ran(-.16, .16), .03, ran(-.05, .05)])); d[0] += (.5 - (p[0] - o[0])) * .25; p = p + unit(d) * L / K; pts.append(p.copy())
    for i in range(K): stick(pts[i], pts[i + 1], .0065 * (1 - .75 * i / K), .0065 * (1 - .75 * (i + 1) / K), wood)
    def leaves(q, dd, lay):
        for sg in ((-1, 1) if pairs else (random.choice((-1, 1)),)):
            for c in range(max(1, cluster)):
                if random.random() > dens: continue
                a = math.radians(ran(25, 80)) * sg if not cluster else ran(-1.5, 1.5); ld = np.array([dd[0] * math.cos(a) + dd[1] * math.sin(a), -dd[0] * math.sin(a) + dd[1] * math.cos(a) - droop * ran(.3, 1), ran(-.45, .30)])
                s = size * ran(.72, 1.15); pp = q + np.array([ran(-.008, .008), ran(-.008, .008), lay + ran(-.02, .02)])
                if inside(o, pp + unit(ld) * s, .015) and inside(o, pp + unit(ld) * s * .5 + np.array([s * .4, 0, 0]), .01) and inside(o, pp + unit(ld) * s * .5 - np.array([s * .4, 0, 0]), .01): leaf(kind, pp, ld, (ran(-.55, .55), ran(-.55, .55), 1), s, tintf(), ran(.1, .55))
    for i in range(2, K + 1):
        q = pts[i]; dd = unit(pts[i] - pts[i - 1]); leaves(q, dd, .01)
        if i >= K - 1: continue
        for sg in ((-1, 1) if random.random() < .75 else (random.choice((-1, 1)),)):
            u = i / K; l = spread * (1.05 * math.sin(math.pi * min(1, .22 + u * .74)) ** .8) * ran(.7, 1.05); a = math.radians(ang * ran(.75, 1.25)) * sg; sd = np.array([math.sin(a), math.cos(a), ran(-.12, .12)]); m = max(2, int(n_side * l / spread)); a0 = q
            for j in range(m):
                sd = unit(sd + np.array([ran(-.18, .18), .05 - droop * .25, 0])); a1 = a0 + sd * l / m
                if not inside(o, a1, .03): break
                stick(a0, a1, .0032 * (1 - .6 * j / m), .0032 * (1 - .6 * (j + 1) / m), wood); leaves(a1, sd, ran(-.03, .03)); a0 = a1
            else: leaves(a1, sd, .0)

def pine(o, seed): # shoots like bottle brushes with long paired needles
    G = [(.050, .085, .030), (.065, .105, .035), (.040, .070, .028), (.085, .11, .035), (.16, .10, .035)]
    def tuft(p, d, l, nl):
        q = p + d * l; stick(p, q, .006, .004, (.15, .075, .04, 1)); n = int(120 * l / .1)
        for i in range(n):
            u = i / n; b = p + d * l * u; ph = i * 2.4; x = unit(np.cross(d, (.2, .3, .9))); y = np.cross(d, x); r = x * math.cos(ph) + y * math.sin(ph); open_ = 1.15 - .75 * u ** 2
            nd = unit(d * ran(.55, .95) + r * open_ * ran(.75, 1.1)); e = b + nd * nl * ran(.75, 1.05)
            if inside(o, e, .008): c = random.choice(G if random.random() < .5 else G[:3]); k = ran(.55, 1.6); stick(b, e, 0.0026, .0014, (c[0] * k, c[1] * k, c[2] * k, 1), 'needle')
    p0 = np.array([o[0] + .5, o[1], 0.]); d = np.array([ran(-.1, .1), 1., 0])
    for i in range(6):
        d = unit(d + np.array([ran(-.25, .25), 0, 0])); p1 = p0 + d * .125; stick(p0, p1, .011 - .0013 * i, .0097 - .0013 * i, (.12, .06, .035, 1))
        if i:
            for sg in (-1, 1):
                a = sg * math.radians(ran(38, 72)); sd = np.array([math.sin(a), math.cos(a), ran(-.2, .2)]); l = ran(.12, .24) * (1.15 - .1 * i); e = p1 + sd * l; stick(p1, e, .006, .004, (.12, .06, .035, 1)); sd2 = unit(sd + np.array([0, .5, 0])); tuft(e, sd2, ran(.09, .13), .10)
                if random.random() < .8: tuft(p1 + sd * l * .5, unit(sd + np.array([-sg * .7, .5, 0])), .08, .09)
        p0 = p1
    tuft(p0, unit(d), .12, .10)
def cedar(o): # sugi: ropes of short curved awl leaves, side ropes hanging
    G = [(.045, .080, .026), (.060, .095, .030), (.035, .062, .024), (.10, .085, .030), (.17, .085, .035)]
    def rope(p, d, l, r, depth):
        n = max(3, int(l / .03)); warm = random.random() < .22
        for i in range(n):
            d = unit(d + np.array([ran(-.10, .10), -.012, ran(-.05, .05)])); q = p + d * l / n
            if not inside(o, q, .02): return
            stick(p, q, r * .28, r * .24, (.06, .065, .028, 1)); u = i / n; x = unit(np.cross(d, (.2, .3, .9))); y = np.cross(d, x)
            for k in range(11):
                ph = k * 2.4 + i; b = p + (q - p) * (k / 11); e = b + unit(d * 1.25 + x * math.cos(ph) + y * math.sin(ph)) * r * 1.9 * (1.1 - .5 * u); c = G[4 if warm and random.random() < .6 else random.randrange(4)]; f = ran(.75, 1.3)
                if inside(o, e, .008): stick(b, e, .0030, .0010, (c[0] * f, c[1] * f, c[2] * f, 1), 'needle')
            if depth and i > 0:
                for sg in (-1, 1):
                    if random.random() < .8: a = sg * math.radians(ran(30, 58)); sd = np.array([d[0] * math.cos(a) + d[1] * math.sin(a), -d[0] * math.sin(a) + d[1] * math.cos(a), ran(-.25, .25)]); rope(q, sd, (.36 if depth == 2 else .13) * ran(.6, 1.1) * (1.1 - .6 * u), r * .85, depth - 1)
            p = q
    rope(np.array([o[0] + .5, o[1], 0.]), np.array([ran(-.08, .08), 1., 0]), .92, .016, 2)

T = lambda i: (i % 4, 3 - i // 4)   # tile 0 is top left
mt = lambda: tint(.50, 1.45, .30)
spray(T(0), 'maple', .115, None, 5, .44, dens=.80, tintf=mt); spray(T(1), 'maple', .105, None, 6, .46, dens=.85, tintf=mt); spray(T(2), 'maple', .125, None, 4, .38, dens=.62, tintf=mt)
bt = lambda: tint(.60, 1.25, .16, .05); spray(T(3), 'birch', .088, None, 7, .42, pairs=False, dens=1, droop=.35, tintf=bt, ang=40); spray(T(4), 'birch', .082, None, 8, .45, pairs=True, dens=.62, droop=.5, tintf=bt, ang=36)
gt = lambda: tint(.62, 1.18, .10, .04); spray(T(5), 'ginkgo', .105, None, 4, .40, dens=.85, cluster=2, tintf=gt, ang=50, wood=(.16, .12, .09, 1)); spray(T(6), 'ginkgo', .098, None, 4, .44, dens=.80, cluster=2, tintf=gt, ang=42, wood=(.16, .12, .09, 1))
for i in (7, 8, 9): pine(T(i), i)
cedar(T(10)); cedar(T(11))
ot = lambda: tint(.5, 1.35, .28, .10); spray(T(12), 'oak', .125, None, 5, .42, dens=.85, tintf=ot); spray(T(13), 'oak', .115, None, 6, .45, dens=.85, tintf=ot, pairs=True)
spray(T(14), 'maple', .10, None, 6, .46, dens=.95, tintf=mt)
o = T(15)
for i, k in enumerate(('maple', 'birch', 'ginkgo', 'oak')): leaf(k, np.array([o[0] + .25 + .5 * (i % 2), o[1] + .55 - .5 * (i // 2), 0]), (0, 1, 0), (.1, 0, 1), .37, (1, 1, 1, 1), .22, 12)

for m, (v, f, uv, col) in B.items():
    me = bpy.data.meshes.new(m); me.from_pydata([tuple(map(float, p)) for p in v], [], f); lay = me.uv_layers.new(); idx = np.array([l.vertex_index for l in me.loops]); lay.data.foreach_set('uv', np.array(uv, 'f')[idx].ravel())
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.array(col, 'f').ravel()); me.polygons.foreach_set('use_smooth', [True] * len(f)); me.materials.append(mat(m, IM.get(m))); ob = bpy.data.objects.new(m, me); sc.collection.objects.link(ob); print(m, len(f))
def render(name, mode):
    for s in MODE: s.inputs[0].default_value = mode
    sc.render.filepath = f'{TMP}/{name}.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(f'{TMP}/{name}.exr'); a = np.empty(2048 * 2048 * 4, 'f'); im.pixels.foreach_get(a); return a.reshape(2048, 2048, 4)[::-1]
col = render('col', 0); nor = render('nor', 1); np.savez(f'{TMP}/r.npz', col=col.astype('f2'), nor=nor.astype('f2'))
