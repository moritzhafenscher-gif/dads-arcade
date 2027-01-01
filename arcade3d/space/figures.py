# python3 space/figures.py [names] -> assets/space/figures.bin. Fighter, swarm creatures, mothership, worm, mines and rocks: our own design, all formulas, no outside models.
# The second surface channel ("cloth") means glow here: 1 = shines by itself (figureMaterial({ lit: true })). The fighter looks to -z, creatures to +z.
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')); from sculpt import *
HERE = os.path.dirname(os.path.abspath(__file__)); pi = np.pi; only = sys.argv[1:]
col = lambda v, c: np.tile(A(*c), (len(v), 1))
def grime(c, P, f=2., k=.4, d=(.05, .045, .04), s=0): u = sm(.0, .8, fbm(P, f, 3, 40 + s)) * k; return c * (1 - u)[:, None] + A(*d) * u[:, None]
def pick(c, d, w): return lerp(c, np.broadcast_to(A(*d) if not isinstance(d, np.ndarray) else d, c.shape), np.clip(w, 0, 1)[:, None])
def plane(P, c, h, sweep, taper, thick): # a wing: root at c, h = span to +x, sweep = z shift per metre, taper of depth
    Q = P - A(*c); u = np.clip(Q[..., 0] / h, 0, 1); d = lerp(taper[0], taper[1], u); z = (Q[..., 2] - sweep * Q[..., 0]) / d; t = thick * lerp(1, .45, u) * np.sqrt(np.clip(1 - z * z, 0, 1)) + .008
    e = np.maximum(np.abs(z) - 1, 0) * d; y = np.abs(Q[..., 1]) - t; return np.maximum(np.maximum(np.where(e > 0, np.hypot(e, np.maximum(y, 0)), y * .75), Q[..., 0] - h), -Q[..., 0])
# ---------------------------------------------------------------- the fighter: 5.6 m long, 5.4 m wide
def ship():
    m = Model('ship', None, .6)
    def hull(P):
        Q = mx(P); o = Us(.35, ell(P, A(0, 0, -.2), (.52, .36, 2.5)), ell(P, A(0, .12, .7), (.62, .42, 1.5)), ell(P, A(0, -.10, .9), (.9, .26, 1.3))); o = U(o, ell(Q, A(.78, -.02, .9), (.34, .32, 1.35)), .18) # intakes
        o = cut(o, box(Q, A(.80, .0, -.55), (.17, .15, .42), .07), .03); w = np.abs(((P[..., 2] * 1.35 + .2) % 1) - .5) * 2; o = o + .012 * sm(.965, .99, w) + .010 * sm(.985, .996, np.abs(((Q[..., 0] * 2.3 + .35) % 1) - .5) * 2) * sm(-.6, .2, P[..., 2])
        return cut(o, cyl(Q, A(.72, -.02, 1.75), A(.72, -.02, 2.6), .25), .02)
    def white(v, n):
        Q = mx(v); c = col(v, (.62, .64, .65)); c = pick(c, (.03, .20, .21), sm(.02, .0, np.abs(Q[:, 0] - .34 - .12 * v[:, 2]) - .07) * (n[:, 1] > .2)); c = pick(c, (.03, .20, .21), (v[:, 2] < -2.0) * 1.); c = pick(c, (.70, .20, .025), sm(.0, .02, .08 - np.abs(v[:, 2] - 1.15)) * (n[:, 1] > -.2)); c = pick(c, (.035, .036, .04), (ln((Q - A(.72, -.02, 2.0)) * A(1, 1, 0)) < .30) * (v[:, 2] > 1.74) * 1.); return dict(c=grime(c, v, 2.4, .35), r=.42, wear=.42, metal=.0)
    m.add(hull, (-1.3, -.5, -2.8), (1.3, .65, 2.5), .028, white, keep=.16)
    can = lambda P: ell(P, A(0, .33, -.42), (.27, .25, .86)); m.add(can, (-.32, .1, -1.4), (.32, .62, .5), .022, lambda v, n: dict(c=pick(col(v, (.012, .018, .024)), (.35, .36, .36), (np.minimum(np.abs(v[:, 2] + .25), np.abs(v[:, 2] + .85)) < .022) | (np.abs(v[:, 0]) < .016)), r=.07, metal=.55), keep=.3)
    def wing(P): Q = mx(P); o = plane(Q, (.75, -.06, .95), 1.95, .34, (.82, .30), .085); o = o + .008 * sm(.96, .99, np.abs(((Q[..., 0] * 1.9) % 1) - .5) * 2); return np.minimum(o, plane(np.stack([(Q[..., 1] - .2), Q[..., 0] - .82 - (Q[..., 1] - .2) * .45, Q[..., 2]], -1), (0, 0, 1.55), .95, .55, (.55, .22), .05))
    def wp(v, n): Q = mx(v); c = col(v, (.60, .62, .63)); c = pick(c, (.03, .20, .21), sm(2.05, 2.08, Q[:, 0]) * sm(2.42, 2.38, Q[:, 0])); c = pick(c, (.70, .20, .025), sm(2.45, 2.47, Q[:, 0])); c = pick(c, (.70, .20, .025), (v[:, 1] > .86) * 1.); return dict(c=grime(c, v, 2.2, .35, s=3), r=.42, wear=.5)
    m.add(wing, (-2.75, -.35, -.4), (2.75, 1.25, 2.7), .026, wp, keep=.14)
    def guns(P): Q = mx(P); o = np.minimum(cone(Q, A(2.05, -.16, -.75), A(2.05, -.16, 1.0), .055, .085), cyl(Q, A(2.05, -.16, -1.15), A(2.05, -.16, -.7), .034, .008)); o = np.minimum(o, cyl(Q, A(.80, -.28, -1.5), A(.80, -.28, -.1), .036, .008)); return np.minimum(o, torus(Q, A(.72, -.02, 2.28), (0, 0, 1), .27, .045))
    m.add(guns, (-2.2, -.45, -1.6), (2.2, .35, 2.4), .022, lambda v, n: dict(c=A(.16, .165, .17), r=.36, metal=1., wear=.5), keep=.3)
    glow = lambda P: ell(mx(P), A(.72, -.02, 2.02), (.235, .235, .10)); m.add(glow, (-1.0, -.3, 1.85), (1.0, .28, 2.2), .03, lambda v, n: dict(c=A(.28, .75, 1.), cloth=1., r=.5), ao=False); return m.build()
# ---------------------------------------------------------------- creatures: armour of an insect, light of the deep sea
def eyes(m, at, r, c, cell=.03): f = lambda P: ell(mx(P), A(*at), r); a = A(*at); R = A(*np.broadcast_to(r, 3)); hi = a + R + .05; m.add(f, (-hi[0], a[1] - R[1] - .05, a[2] - R[2] - .05), hi, cell, lambda v, n: dict(c=A(*c), cloth=1., r=.2), ao=False, keep=.35)
def bug():
    m = Model('bug', None, .5)
    def shell(P): o = ell(P, A(0, .12, -.1), (1.12, .74, 1.15)); o = np.maximum(o, -.10 - P[..., 1] + .03 * np.sin(P[..., 0] * 9)); s = np.abs(P[..., 0]); o = o + .05 * sm(.035, .0, s) * (P[..., 1] > 0); z = P[..., 2] + .25 * P[..., 0] ** 2; return o + .035 * sm(.05, .0, np.abs(z - .42)) + .022 * np.abs(np.sin(s * 11 + .6 * np.sin(z * 3))) * sm(.45, .2, z) * .8 + .012 * noise(P, 5)
    def sp(v, n): c = lerp(A(.008, .10, .11), A(.05, .42, .38), sm(-.4, 1.1, n[:, 1] * .7 + .5 * fbm(v, 1.7, 3))[:, None]); c = pick(c, (.55, .75, .55), sm(.55, .62, noise(v * A(1, 0, 1), 2.6, 5)) * .7); return dict(c=c, r=.24 + .1 * noise(v, 6), metal=.45, wear=0)
    m.add(shell, (-1.25, -.25, -1.35), (1.25, 1.0, 1.15), .034, sp, keep=.2)
    def under(P):
        Q = mx(P); o = Us(.16, ell(P, A(0, -.05, .0), (.85, .3, .95)), ell(P, A(0, -.02, .95), (.46, .32, .36)))
        for i in range(3): z = .55 - i * .5; k = A(1.25, -.18 + .05 * i, z + .18 - .18 * i); o = U(o, cone(Q, A(.6, -.12, z), k, .10, .075), .05); o = U(o, cone(Q, k, k + A(.10, -.62, .28 - .3 * i), .075, .018), .03)
        o = U(o, cone(Q, A(.2, -.12, 1.15), A(.12, -.2, 1.62), .07, .016), .04); return o + .012 * np.sin(P[..., 2] * 26) * (np.abs(P[..., 0]) < .8)
    m.add(under, (-1.5, -1.0, -1.1), (1.5, .4, 1.75), .034, lambda v, n: dict(c=grime(col(v, (.028, .045, .055)), v, 3, .4, (.10, .09, .07)), r=.38, metal=.25), keep=.2)
    eyes(m, (.30, .10, 1.14), (.14, .12, .13), (.45, 1., .8)); spot = lambda P: np.minimum(ell(mx(P), A(.62, .28, -1.0), (.10, .07, .14)), ell(mx(P), A(.28, .30, -1.16), (.09, .07, .12))); m.add(spot, (-.8, .15, -1.35), (.8, .45, -.8), .03, lambda v, n: dict(c=A(.1, 1., .75), cloth=1.), ao=False); return m.build()
def wasp():
    m = Model('wasp', None, .5)
    def body(P):
        Q = mx(P); o = Us(.10, ell(P, A(0, .1, .55), (.42, .40, .52)), ell(P, A(0, .06, 1.16), (.34, .30, .27))); ab = ell(P, A(0, -.02, -.72), (.46, .42, .92)); ab = ab + .05 * np.abs(np.sin(P[..., 2] * 7.2)) ** 6 * 1.0; o = U(o, ab, .05); o = U(o, cone(P, A(0, -.1, -1.5), A(0, -.38, -2.05), .13, .012), .10)
        o = U(o, cone(Q, A(.16, -.1, 1.34), A(.05, -.24, 1.68), .075, .02), .04); o = U(o, cone(Q, A(.14, .28, 1.28), A(.42, .62, 1.9), .035, .012), .03)
        for i in range(3): z = .85 - .33 * i; k = A(.72, -.18, z - .05 - .1 * i); o = U(o, cone(Q, A(.25, -.1, z), k, .065, .05), .04); o = U(o, cone(Q, k, k + A(-.05, -.66, -.35), .05, .012), .02)
        return o + .010 * noise(P, 9)
    def bp(v, n): s = sm(.45, .55, .5 + .5 * np.sin(v[:, 2] * 7.2 + .8)) * (v[:, 2] < .0); c = col(v, (.62, .17, .018)); c = pick(c, (.020, .012, .010), s); c = pick(c, (.10, .035, .012), (v[:, 2] > .05) * sm(-.1, .5, noise(v, 3, 2)) * .9); c = pick(c, (.03, .02, .015), sm(-.05, -.25, v[:, 1]) * .9); return dict(c=c, r=.26, metal=.35)
    m.add(body, (-.95, -1.0, -2.15), (.95, .7, 2.0), .030, bp, keep=.2)
    def wg(P): Q = mx(P); w = lambda a, b, R: np.maximum(np.abs(Q[..., 1] - .42 - .10 * Q[..., 0]) - .011 - .010 * (np.abs(np.sin(Q[..., 2] * 8 + Q[..., 0] * 3)) > .93), ell(Q * A(1, 0, 1), A(a[0], 0, a[1]), (b[0], 9, b[1])) ); return np.minimum(w((1.25, .25), (1.15, .30), 0), w((.95, -.35), (.85, .24), 0))
    m.add(wg, (-2.5, .3, -.8), (2.5, .75, .75), .022, lambda v, n: dict(c=lerp(A(.50, .30, .12), A(.07, .05, .04), sm(.4, .9, np.abs(np.sin(v[:, 2] * 8 + np.abs(v[:, 0]) * 3)))[:, None]), r=.16, metal=.5, cloth=.06), keep=.22, ao=False)
    eyes(m, (.23, .17, 1.24), (.15, .20, .14), (1., .28, .05)); tail = lambda P: ell(P, A(0, -.03, -1.45), (.22, .22, .2)); m.add(tail, (-.3, -.3, -1.7), (.3, .25, -1.2), .035, lambda v, n: dict(c=A(1., .30, .05), cloth=.8), ao=False); return m.build()
def ray():
    m = Model('ray', None, .9)
    def body(P):
        Q = mx(P); x = Q[..., 0]; z = P[..., 2] + .16 * x ** 1.5 + .0 * x; d = np.clip(1.45 * (1 - (x / 3.35) ** 1.25), 0.02, 9); u = (z - .25) / d; t = .62 * np.exp(-(x / .95) ** 2) + .10 * np.clip(1 - x / 3.4, 0, 1); y = P[..., 1] - .05 * x ** 2 * .6; o = (np.abs(y) - t * np.sqrt(np.clip(1 - u * u, 0, 1))) * .8; o = np.maximum(o, (np.abs(u) - 1) * d * .6); o = np.maximum(o, x - 3.3)
        o = U(o, cone(P, A(0, .05, -.9), A(0, .2, -3.1), .20, .02), .25); o = U(o, cone(Q, A(.42, -.02, 1.35), A(.34, -.16, 2.25), .17, .03), .15); o = U(o, ell(P, A(0, .32, .55), (.55, .42, .85)), .2); rib = np.abs(np.sin(x * 5.2)); return o + .035 * rib ** 4 * sm(.5, .9, x) + .04 * sm(.05, .0, x) * (y > 0) + .015 * noise(P, 4)
    def pt(v, n): x = np.abs(v[:, 0]); c = lerp(A(.055, .018, .16), A(.24, .11, .48), sm(-.5, .9, n[:, 1] * .5 + .6 * fbm(v, 1.3, 3, 2))[:, None]); c = pick(c, (.62, .50, .70), sm(-.1, -.5, n[:, 1]) * .8); c = pick(c, (.75, .48, .10), sm(.72, .95, np.abs(np.sin(x * 2.6 + v[:, 2] * 1.8))) * (n[:, 1] > .2) * sm(.5, 1., x) * .7); return dict(c=c, r=.30, metal=.35)
    m.add(body, (-3.5, -.8, -3.3), (3.5, 1.1, 2.4), .050, pt, keep=.2); eyes(m, (.40, .42, 1.12), (.13, .12, .17), (1., .85, .25), .03)
    def spots(P): Q = mx(P); return np.minimum.reduce([ell(Q, A(x, .05 * x * x * .6 + .10 * (1 - x / 3.4) + .02, .15 - .16 * x ** 1.5), (.12 - .018 * i, .05, .17 - .025 * i)) for i, x in enumerate((1.0, 1.55, 2.1, 2.6))])
    m.add(spots, (-2.9, .0, -.9), (2.9, .4, .5), .028, lambda v, n: dict(c=A(.75, .25, 1.), cloth=1.), ao=False, keep=.3); return m.build()
# ---------------------------------------------------------------- the mothership: 40 m wide, grown and armoured
def mother():
    m = Model('mother', None, 5.)
    def hull(P):
        Q = mx(P); x = Q[..., 0]; o = Us(3., ell(P, A(0, .5, 0), (11, 5.2, 10)), ell(Q, A(9, .4, -2.), (8.5, 2.4, 5.5)), ell(P, A(0, 1.6, 6.5), (4.6, 3.1, 5.2))); r = np.hypot(P[..., 0], P[..., 2] + .5); o = o + .35 * np.abs(np.sin(r * 1.15 + .25 * np.sin(np.arctan2(P[..., 0], P[..., 2]) * 9))) ** 5 + .18 * fbm(P, .45, 3)
        for i in range(5): a = -.35 + i * .42; b = A(np.cos(a) * 10 + 4, -.4, np.sin(-a) * 7 + 1); e = b + A(4.5 + .5 * i, -1.5 - .5 * (i % 2), 3.8 - 2.2 * i); o = U(o, cone(Q, b, e, 1.05, .5), 1.); o = U(o, cone(Q, e, e + A(.2, -2.6, 2.6), .5, .06), .3)
        o = U(o, cone(Q, A(2.2, .2, 9.5), A(3.6, -1.6, 14.6), 1.0, .10), .7); return cut(o, ell(P, A(0, -.2, 10.8), (2.3, 1.1, 2.6)), .4) + .05 * noise(P, 1.6)
    def hp(v, n): c = lerp(A(.030, .012, .075), A(.19, .075, .30), sm(-.5, 1., n[:, 1] * .5 + .8 * fbm(v, .35, 3))[:, None]); c = pick(c, (.45, .30, .10), sm(.55, .8, noise(v, .8, 9)) * .6); return dict(c=grime(c, v, .9, .35), r=.34, metal=.4, wear=0)
    m.add(hull, (-20, -6, -14), (20, 7, 15.5), .26, hp, keep=.16)
    def lamps(P):
        Q = mx(P); o = ell(P, A(0, -.2, 9.6), (1.9, .8, 1.)); o = np.minimum(o, ell(Q, A(2.05, 3.0, 9.3), (.75, .55, .8)))
        for i in range(7): a = .25 + i * .42; o = np.minimum(o, ell(Q, A(np.sin(a) * 9.2, 2.6, np.cos(a) * 8.0 - .5), (.50, .42, .50)))
        for i in range(4): o = np.minimum(o, ell(Q, A(10.5 + 1.7 * i, 2.1 - .25 * i, .2 - 1.1 * i), (.34, .34, .7)))
        return o
    m.add(lamps, (-17, -1.5, -10), (17, 4, 11), .17, lambda v, n: dict(c=pick(col(v, (1., .22, .55)), (1., .75, .2), (v[:, 1] > 2.4) & (v[:, 2] > 8.6)), cloth=1.), ao=False, keep=.3); return m.build()
def worm():
    h = Model('wormhead', None, .8); s = Model('wormseg', None, .6); C0, C1 = A(.16, .035, .02), A(.55, .24, .05)
    def head(P):
        Q = mx(P); o = U(ell(P, A(0, .1, 0), (1.55, 1.25, 1.9)), ell(P, A(0, .35, 1.2), (1.0, .7, 1.1)), .4); o = cut(o, ell(P, A(0, -.35, 2.1), (.75, .5, 1.3)), .15)
        for a, b in (((.9, -.1, 1.4), (.55, -.35, 3.0)), ((.6, .9, .2), (1.0, 1.9, -1.1)), ((1.2, .4, -.2), (2.2, .9, -1.5))): o = U(o, cone(Q, A(*a), A(*b), .33, .04), .2)
        return o + .05 * np.abs(np.sin(P[..., 2] * 4)) ** 4 + .03 * fbm(P, 2.5, 3)
    pt = lambda v, n: dict(c=pick(lerp(C0, C1, sm(-.4, .9, n[:, 1] * .6 + .6 * fbm(v, 1.4, 3))[:, None]), (.5, .42, .3), sm(-.2, -.7, n[:, 1]) * .7), r=.33, metal=.2)
    h.add(head, (-2.4, -1.5, -2.1), (2.4, 2.1, 3.2), .055, pt, keep=.2); eyes(h, (.72, .72, 1.45), (.2, .17, .22), (.6, 1., .2)); maw = lambda P: ell(P, A(0, -.3, 1.35), (.55, .36, .3)); h.add(maw, (-.7, -.8, .9), (.7, .2, 1.8), .05, lambda v, n: dict(c=A(1., .35, .05), cloth=.9), ao=False)
    def seg(P):
        Q = mx(P); o = ell(P, A(0, 0, 0), (1.2, 1.0, .95)); o = o + .06 * np.abs(np.sin(P[..., 2] * 5)) ** 4; o = U(o, cone(Q, A(.8, .45, .1), A(1.75, 1.0, -.7), .24, .03), .18); return U(o, cone(P, A(0, .8, .1), A(0, 1.6, -.6), .24, .03), .18) + .03 * fbm(P, 2.5, 3)
    s.add(seg, (-1.9, -1.1, -1.1), (1.9, 1.75, 1.1), .05, pt, keep=.2); g = lambda P: ell(mx(P), A(1.08, -.05, .1), (.17, .14, .25)); s.add(g, (-1.35, -.25, -.25), (1.35, .15, .45), .04, lambda v, n: dict(c=A(1., .45, .06), cloth=1.), ao=False); return [h.build(), s.build()]
def rocks():
    out = []
    for k in range(3):
        m = Model('rock%d' % k, None, .35); rng = np.random.default_rng(70 + k); D = rng.normal(size=(15, 3)); D /= ln(D)[:, None]; R = rng.uniform(.14, .42, 15); S = A(*rng.uniform(.78, 1.12, 3))
        def f(P, D=D, R=R, S=S, k=k):
            Q = P / S; r = ln(Q); n = Q / np.maximum(r, 1e-6)[..., None]; h = 1 + .22 * noise(n, 1.1, k * 9 + 1) + .15 * fbm(n, 2.3, 3, k * 9 + 2); h = h - .05 * np.abs(noise(n, 4.5, k + 20))
            for d, q in zip(D, R): a = ln(n - d) / q; h = h - q * .30 * np.where(a < 1, (1 - a * a), 0) + q * .09 * np.exp(-((a - 1.05) / .17) ** 2)
            return (r - h) * .62
        def pt(v, n, k=k): a = fbm(v, 1.5, 4, k); c = lerp(A(.075, .062, .055), A(.24, .195, .155), sm(-.6, .8, a)[:, None]); c = pick(c, (.34, .27, .20), sm(.45, .8, noise(v, 5, k + 4)) * .5); return dict(c=c, r=.95, metal=0)
        out.append(m.add(f, (-1.6,) * 3, (1.6,) * 3, .034, pt, keep=.16).build())
    return out
def mine():
    m = Model('mine', None, .4); D = np.array([[x, y, z] for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) if abs(x) + abs(y) + abs(z) in (1, 3)], float); D /= ln(D)[:, None]
    def f(P): o = sphere(P, 0, 1.0); o = o + .04 * sm(.05, .02, np.abs(P[..., 1])) + .03 * sm(.05, .02, np.abs(P[..., 0])); return np.minimum.reduce([o] + [U(cone(P, d * .9, d * 1.5, .15, .11), sphere(P, d * 1.52, .15), .03) for d in D])
    m.add(f, (-1.75,) * 3, (1.75,) * 3, .045, lambda v, n: dict(c=grime(pick(col(v, (.10, .105, .115)), (.45, .05, .02), (ln(v) > 1.32) * 1.), v, 3, .5, (.16, .08, .04)), r=.5, metal=.6, wear=.8), keep=.2)
    L = np.array([[a, b, c] for a in (-1, 1) for b in (-1, 1) for c in (0,)] + [[0, a, b] for a in (-1, 1) for b in (-1, 1)], float) / 2 ** .5; m.add(lambda P: np.minimum.reduce([sphere(P, d * 1.0, .16) for d in L]), (-1,) * 3, (1,) * 3, .045, lambda v, n: dict(c=A(1., .10, .03), cloth=1.), ao=False, keep=.3); return m.build()
def pod():
    m = Model('pod', None, .3); f = lambda P: np.minimum.reduce([np.maximum(cyl(P, A(-.85, 0, 0), A(.85, 0, 0), .52, .12), -cyl(P, A(-.42, 0, 0), A(.42, 0, 0), .60))] + [cyl(P, A(-.6, np.cos(t) * .5, np.sin(t) * .5), A(.6, np.cos(t) * .5, np.sin(t) * .5), .05, .01) for t in np.arange(6) * pi / 3])
    m.add(f, (-.95, -.65, -.65), (.95, .65, .65), .024, lambda v, n: dict(c=grime(col(v, (.5, .52, .54)), v, 4, .3), r=.35, metal=.7, wear=.5), keep=.2); m.add(lambda P: cyl(P, A(-.46, 0, 0), A(.46, 0, 0), .42, .04), (-.5, -.45, -.45), (.5, .45, .45), .03, lambda v, n: dict(c=A(1, 1, 1), cloth=1.), ao=False, keep=.2)
    b = Model('buddy', None, .3); b.add(lambda P: np.minimum(cut(U(ell(P, A(0, 0, 0), (.42, .3, .62)), torus(P, A(0, 0, .1), (0, 0, 1), .5, .07), .1), sphere(P, A(0, 0, .75), .3), .04), cyl(P, A(0, -.05, -1.05), A(0, -.05, -.4), .05, .01)), (-.65, -.65, -1.1), (.65, .65, .8), .024, lambda v, n: dict(c=grime(pick(col(v, (.6, .62, .63)), (.25, .12, .5), (np.hypot(v[:, 0], v[:, 1]) > .42) * 1.), v, 4, .3), r=.4, wear=.4), keep=.2); b.add(lambda P: ell(P, A(0, 0, .46), (.19, .19, .08)), (-.25, -.25, .3), (.25, .25, .6), .025, lambda v, n: dict(c=A(.6, .35, 1.), cloth=1.), ao=False); return [m.build(), b.build()]
if __name__ == '__main__':
    F = [ship, bug, wasp, ray, mother, worm, rocks, mine, pod]
    if only: F = [f for f in F if f.__name__ in only]
    ms = []
    for f in F: r = f(); ms += r if isinstance(r, list) else [r]
    os.makedirs(HERE + '/../assets/space', exist_ok=True); pack(HERE + '/../assets/space/figures.bin', ms)
