# python3 rocks/figures.py -> assets/rocks/figures.bin. The raider of Rock Blaster and the crystal: our own design, all formulas. Second surface channel = glow.
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')); from sculpt import *
HERE = os.path.dirname(os.path.abspath(__file__)); pi = np.pi; col = lambda v, c: np.tile(A(*c), (len(v), 1))
def pick(c, d, w): return lerp(c, np.broadcast_to(A(*d), c.shape), np.clip(w, 0, 1)[:, None])
def raider(): # a flat thing with three claws round a dome
    m = Model('raider', None, .8); an = lambda P: np.arctan2(P[..., 2], P[..., 0])
    def hull(P):
        r = np.hypot(P[..., 0], P[..., 2]); a = an(P); o = Us(.35, ell(P, A(0, 0, 0), (2.9, .52, 2.9)), ell(P, A(0, .28, 0), (1.55, .72, 1.55)), ell(P, A(0, -.42, 0), (1.2, .5, 1.2))); o = o + .035 * sm(.955, .985, np.cos(a * 9)) * (r > 1.5) + .05 * sm(.06, .0, np.abs(r - 2.15)) + .04 * sm(.05, .0, np.abs(r - 1.62))
        for k in range(3): t = k * 2 * pi / 3 + .5; d = A(np.cos(t), 0, np.sin(t)); s = A(-np.sin(t), 0, np.cos(t)); o = U(o, cone(P, d * 2.3, d * 3.5 + s * .5 + A(0, -.3, 0), .38, .24), .2); o = U(o, cone(P, d * 3.5 + s * .5 + A(0, -.3, 0), d * 3.6 + s * 1.7 + A(0, -.75, 0), .24, .05), .08)
        return o
    def paint(v, n): r = np.hypot(v[:, 0], v[:, 2]); c = col(v, (.30, .055, .045)); c = pick(c, (.55, .50, .44), (r < 2.12) * 1.); c = pick(c, (.06, .06, .065), (v[:, 1] < -.25) * 1.); c = pick(c, (.07, .065, .06), (r > 3.0) * 1.); return dict(c=c * (1 - .4 * sm(0, .8, fbm(v, 1.6, 3)))[:, None], r=.4, wear=.7, metal=.35)
    m.add(hull, (-4.2, -1.2, -4.2), (4.2, 1.3, 4.2), .055, paint, keep=.16); m.add(lambda P: ell(P, A(0, .72, 0), (.92, .62, .92)), (-1, .2, -1), (1, 1.5, 1), .05, lambda v, n: dict(c=A(.10, .9, .35), cloth=.5, r=.06), ao=False, keep=.25)
    def lights(P): a = an(P); k = np.round(a / (pi / 6)) * (pi / 6); c = np.stack([np.cos(k) * 2.52, k * 0 + .24, np.sin(k) * 2.52], -1); return ln(P - c) - .15
    m.add(lights, (-2.8, 0, -2.8), (2.8, .5, 2.8), .045, lambda v, n: dict(c=A(1., .30, .06), cloth=1.), ao=False, keep=.3); return m.build()
def crystal():
    m = Model('crystal', None, .8); g = np.random.default_rng(4); S = [(A(0, 0, 0), A(0, 1, 0), .62, 2.3)] + [(A(0, -.5, 0), A(np.cos(t) * .7, .8, np.sin(t) * .7), .34, 1.5 + .4 * g.random()) for t in (0.3, 1.9, 3.6, 5.0)]
    def f(P):
        o = 9.
        for c, d, w, h in S:
            d = d / np.sqrt(d @ d); u = np.cross(d, A(.3, .1, 1.)); u /= np.sqrt(u @ u); w2 = np.cross(d, u); Q = P - c; y = Q @ d; x = Q @ u; z = Q @ w2; a = np.maximum.reduce([x * np.cos(k) + z * np.sin(k) for k in np.arange(6) * pi / 3]) - w; o = np.minimum(o, np.maximum.reduce([a, (a + w) * .75 + (np.abs(y) - h) * .62]))
        return o
    m.add(f, (-2.2, -2.5, -2.2), (2.2, 2.5, 2.2), .05, lambda v, n: dict(c=lerp(A(.05, .45, .9), A(.35, .9, 1.), sm(-2, 2, v[:, 1])[:, None]), cloth=.16, r=.06, metal=.1), keep=.12); return m.build()
os.makedirs(HERE + '/../assets/rocks', exist_ok=True); pack(HERE + '/../assets/rocks/figures.bin', [raider(), crystal()])
