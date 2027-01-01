# python3 girder/figures.py  -> assets/girder/figures.bin. Builder, robot, kitten and tire of Girder Climb: our own design, all formulas, no outside models.
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')); from sculpt import *
only = sys.argv[1:]; HERE = os.path.dirname(os.path.abspath(__file__)); pi = np.pi
# ---------------------------------------------------------------- the builder: 1.80 m, looks to -z, right hand +x
J = {'hips': A(0, .95, 0), 'spine': A(0, 1.08, 0), 'chest': A(0, 1.27, .0), 'head': A(0, 1.535, -.005), 'uarm': A(.190, 1.440, .0), 'farm': A(.352, 1.202, .006), 'hand': A(.497, .990, -.012), 'thigh': A(.095, .930, 0), 'shin': A(.113, .505, -.008), 'foot': A(.122, .085, .012)}
BN = ['hips', 'spine', 'chest', 'head', 'uarmL', 'farmL', 'handL', 'uarmR', 'farmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']
def jp(b): return J[b] if b in J else J[b[:-1]] * (A(-1, 1, 1) if b[-1] == 'L' else 1)
END = {'hips': 'spine', 'spine': 'chest', 'chest': 'head', 'uarm': 'farm', 'farm': 'hand', 'thigh': 'shin', 'shin': 'foot'}
SEG = {}
for i, b in enumerate(BN):
    k = b if b in J else b[:-1]; s = b[len(k):]; a = jp(b); e = jp(END[k] + (s if END[k] not in ('spine', 'chest', 'head') else '')) if k in END else a + {'head': A(0, .2, 0), 'hand': (J['hand'] - J['farm']) * .6 * A(-1 if s == 'L' else 1, 1, 1), 'foot': A(0, -.03, -.16)}[k]; SEG[b] = (i, a, e)
SEG['hips'] = (0, A(0, .90, 0), A(0, 1.06, 0)); SEG['chest'] = (2, A(0, 1.27, 0), A(0, 1.46, 0))
W1 = lambda P, amp, f=9, s=0: amp * (np.abs(fbm(P * A(1, 1.7, 1), f, 2, s)) - .3) # cloth: soft ridges
def along(P, a, b): d = b - a; return ((P - a) @ d) / (d @ d)
def legs(P):
    Q = mx(P); h, k, f = J['thigh'], J['shin'], J['foot'] + A(0, .03, 0); u = along(Q, h, k); v = along(Q, k, f)
    o = Us(.05, ell(P, A(0, .965, .006), (.172, .135, .118)), ell(Q, A(.082, .895, .045), (.098, .12, .105)), cone(Q, h, k + A(0, 0, -.008), .101, .073)); o = U(o, cone(Q, k, f + A(0, -.03, 0), .076, .079), .03)
    fold = .006 * np.sin(Q[..., 1] * 90 + 5 * noise(Q, 9, 3) + Q[..., 2] * 25) * (np.exp(-((u - .97) / .13) ** 2) + np.exp(-((v - .93) / .16) ** 2) * 1.3) + .005 * np.sin((Q[..., 1] * .8 + Q[..., 0]) * 75 + 4 * noise(Q, 8, 5)) * np.exp(-((u - .05) / .14) ** 2)
    return o + fold + W1(P, .011, 7, 1) + .0045 * np.sin(Q[..., 1] * 42 + 6 * noise(Q, 6, 11) + 3 * np.arctan2(Q[..., 2], Q[..., 0] - .1)) * sm(.15, .4, v) * sm(1.05, .8, v)
def torso(P, g=0.): # body under clothes, grown by g
    return Us(.07, ell(P, A(0, 1.335, .004), (.178, .175, .122)), ell(P, A(0, 1.12, .0), (.150, .19, .108)), cone(mx(P), A(.06, 1.455, .008), A(.168, 1.432, .002), .062, .066)) - g
def shirt(P):
    Q = mx(P); a, b, c = J['uarm'], J['farm'], J['hand']; u = along(Q, a, b); v = along(Q, b, c)
    o = U(torso(P, .008), cone(Q, a, b, .071, .056), .045); o = U(o, cone(Q, b, c - (c - b) * .05, .056, .043), .02); o = U(o, cone(P, A(0, 1.45, .005), A(0, 1.50, .0), .066, .060), .03)
    d = (b - a) / np.linalg.norm(b - a); w = (Q @ d) * 95; o = o + .0045 * np.sin(w + 5 * noise(Q, 10, 2)) * (np.exp(-((u - 1) / .2) ** 2) * 1.2 + np.exp(-((v - .9) / .2) ** 2)) + W1(P, .010, 8, 4)
    return o
def vest(P):
    Q = mx(P); o = torso(P, .023) + W1(P, .012, 6, 8) + .004 * np.sin(P[..., 1] * 60 + 4 * noise(P, 6, 9)) * sm(1.15, 1.0, P[..., 1]); arm = cone(Q, J['uarm'] + A(.022, -.005, 0), J['uarm'] + A(.12, -.02, 0), .088, .12)
    neck = ell(P, A(0, 1.50, -.03), (.085, .11, .11)); o = cut(cut(o, arm, .01), neck, .01); o = I(o, .965 + .012 * noise(P, 7, 3) - P[..., 1], .006); slit = np.maximum(np.abs(P[..., 0]) - .004, P[..., 2] + .05); return cut(o, slit, .006)
def band(P): Q = mx(P); y = P[..., 1]; z = P[..., 2]; b = np.minimum(np.minimum(np.abs(y - 1.055), np.abs(y - 1.17)), np.where(y > 1.17, np.abs(Q[..., 0] - .092), 9)) - .024; return I(vest(P) - .0025, b, .002)
def boots(P):
    Q = mx(P); f = J['foot']; o = Us(.03, cone(Q, f + A(0, .06, .004), f + A(0, .0, .008), .058, .055), ell(Q, f + A(.004, -.032, -.055), (.050, .048, .112)), ell(Q, f + A(.006, -.035, -.125), (.053, .046, .062)), ell(Q, f + A(0, -.03, .03), (.046, .05, .05))); o = I(o, .012 - P[..., 1], .004)
    sole = I(ell(Q * A(1, 0, 1), (f + A(.004, 0, -.055)) * A(1, 0, 1), (.058, 1, .158)), np.abs(P[..., 1] - .016) - .016, .004); return U(o + .0025 * np.sin(Q[..., 1] * 130) * sm(.05, .02, np.abs(Q[..., 0] - f[0])) * sm(-.03, -.08, Q[..., 2]), sole, .004)
def gloves(P):
    Q = mx(P); h = J['hand']; d = (h - J['farm']); d = d / np.linalg.norm(d); R = np.stack([np.cross(d, A(0, 0, 1)), d, A(0, 0, 1)], 1); R[:, 2] = np.cross(R[:, 0], R[:, 1]); L_ = (Q - h) @ R
    o = Us(.014, ell(L_, A(0, .055, -.002), (.024, .058, .046)), cone(L_, A(0, -.045, 0), A(0, .02, 0), .049, .036))
    for i in range(4): z = -.034 + i * .0225; l = (.075, .088, .085, .068)[i]; o = U(o, U(cone(L_, A(0, .09, z), A(.010, .09 + l * .45, z), .0125, .0120), cone(L_, A(.010, .09 + l * .45, z), A(.036, .09 + l * .78, z), .0120, .0108), .004), .007)
    return U(o, U(cone(L_, A(.006, .03, -.04), A(.022, .07, -.066), .015, .0135), cone(L_, A(.022, .07, -.066), A(.040, .102, -.060), .0135, .012), .004), .01) + W1(Q, .0025, 30, 2)
def head(P):
    Q = mx(P); c = J['head']; o = Us(.03, ell(P, c + A(0, .125, .008), (.076, .105, .096)), ell(P, c + A(0, .052, -.032), (.054, .058, .064)), cone(P, A(0, 1.44, .012), c + A(0, .05, .012), .058, .056))
    o = Us(.014, o, ell(Q, c + A(.026, .121, -.078), (.030, .010, .014)), ell(Q, c + A(.043, .076, -.060), (.022, .016, .020))); o = cut(o, ell(Q, c + A(.031, .101, -.098), (.019, .0125, .017)), .010)
    lid = cut(sphere(Q, c + A(.031, .101, -.0765), .0158), ell(Q, c + A(.031, .100, -.094), (.0128, .0058, .014)), .002); o = U(o, lid, .005); o = Us(.009, o, cone(P, c + A(0, .110, -.088), c + A(0, .076, -.113), .0075, .0115), ell(Q, c + A(.0105, .071, -.103), (.0085, .0070, .0105)))
    ear = cut(ell(Q, c + A(.082, .092, .012), (.011, .031, .020)), ell(Q, c + A(.094, .095, .008), (.008, .019, .010)), .004); return U(o, ear, .006) + .0009 * noise(P, 70, 3)
def eyes(P): Q = mx(P); return sphere(Q, J['head'] + A(.031, .101, -.0765), .0138)
def hair(P): c = J['head']; Q = mx(P); o = I(head(P) - .006, np.maximum(c[1] + .035 - P[..., 1], -.012 - P[..., 2] + .018 * sm(c[1] + .07, c[1] + .1, P[..., 1])), .004); o = np.maximum(o, P[..., 1] - c[1] - .15); o = cut(o, ell(Q, c + A(.085, .092, .012), (.03, .036, .024)), .004); return U(o, cone(Q, c + A(.013, .124, -.091), c + A(.047, .126, -.076), .0048, .0032) , .002) + .0022 * noise(P * A(1, .35, 1), 190, 5)
def pads(P): Q = mx(P); k = J['shin']; o = ell(Q, k + A(0, .015, -.062), (.062, .088, .036)); o = Us(.006, o, ell(Q, k + A(0, .015, -.082), (.040, .056, .026))); return o + .002 * np.sin(P[..., 1] * 190) * sm(.055, .035, np.abs(Q[..., 0] - k[0]))
def beard(P): c = J['head']; o = U(ell(P, c + A(0, .030, -.030), (.062, .052, .074)), ell(P, c + A(0, .060, -.02), (.074, .045, .066)), .02); o = cut(o, ell(P, c + A(0, .112, -.10), (.046, .046, .07)), .012); o = U(o, ell(mx(P), c + A(.014, .0585, -.098), (.020, .0075, .012)), .005); return o + .0035 * noise(P * A(1, .4, 1), 130, 4) + .002 * noise(P * A(1, .4, 1), 260, 2)
def goggles(P):
    Q = mx(P); c = J['head']; f = Us(.010, ell(Q, c + A(.032, .196, -.114), (.036, .026, .020)), ell(P, c + A(0, .198, -.116), (.03, .012, .014))); strap = I(ell(P, c + A(0, .135, .006), (.109, .124, .132)), np.abs(P[..., 1] - c[1] - .192) - .010, .002); return U(f, strap, .004)
def lens(P): Q = mx(P); c = J['head']; return ell(Q, c + A(.033, .197, -.124), (.028, .019, .013))
def helmet(P):
    c = J['head'] + A(0, .135, .006); Q = mx(P); o = ell(P, c, (.103, .118, .126)); o = np.maximum(o, -(o + .006)); o = I(o, c[1] - .008 - P[..., 1], .004)
    rib = I(ell(P, c, (.103, .118, .126)) - .007, np.minimum(np.abs(P[..., 0]), np.abs(Q[..., 0] - .034)) - .0075, .006); rib = I(rib, c[1] + .03 - P[..., 1], .004); brim = ell(P, c + A(0, -.006, -.016), (.116, .008, .155)); brim = cut(brim, ell(P, c + A(0, -.02, 0), (.096, .08, .118)), .003); return Us(.006, o, rib, brim)
def belt(P):
    Q = mx(P); y = P[..., 1]; o = I(torso(P, .034), np.abs(y - .992) - .024, .005); leg = ell(P, A(0, .965, .006), (.172, .135, .118)) - .016; o = np.minimum(o, I(leg, np.abs(y - .992) - .024, .005)); o = np.minimum(o, box(P, A(0, .992, -.135), (.026, .030, .008), .004))
    for x, z, s in ((.190, .03, 1.), (-.192, .02, .9), (-.12, .125, .8)): o = np.minimum(o, box(P, A(x, .915, z), A(.034 if abs(x) > .15 else .055, .068, .055 if abs(x) > .15 else .030) * s, .014) + .002 * noise(P, 22, 5))
    return o
def tools(P): o = cone(P, A(.205, 1.02, .05), A(.212, .84, .055), .011, .012); o = np.minimum(o, box(P, A(.204, 1.045, .05), (.014, .014, .055), .004)); return np.minimum(np.minimum(o, cone(P, A(.19, 1.03, .0), A(.19, .90, .0), .010, .008)), cone(P, A(-.13, 1.02, .13), A(-.125, .9, .13), .012, .010))
def dirt(c, P, f=7, k=.35, d=(.10, .075, .05), s=0): u = sm(.05, .7, fbm(P, f, 3, 40 + s)) * k; return c * (1 - u)[:, None] + A(*d) * u[:, None]
def man():
    m = Model('worker', SEG, .22); LEG = ['hips', 'thighL', 'shinL', 'thighR', 'shinR']; UP = ['hips', 'spine', 'chest']; ARM = ['uarmL', 'farmL', 'uarmR', 'farmR']
    def canvas(v, n): u = along(mx(v), J['thigh'], J['shin']); f = np.exp(-((u - .55) / .35) ** 2) * sm(.2, -.6, n[:, 2]) * .35 + .22 * noise(v, 14, 7); c = A(.205, .150, .088) * (1 + np.clip(f, -.3, 1))[:, None]; return dict(c=dirt(c, v, 7, .55 * sm(.95, .2, v[:, 1]) + .12), r=.92, cloth=.9)
    m.add(legs, (-.24, .07, -.16), (.24, 1.10, .17), .0066, canvas, LEG, .07, .17)
    m.add(pads, (-.20, .38, -.13), (.20, .62, -.0), .005, lambda v, n: dict(c=dirt(np.tile(A(.030, .030, .032), (len(v), 1)), v, 14, .5, (.16, .13, .10)), r=.62, cloth=.2), ['thighL', 'shinL', 'thighR', 'shinR'], .06, .2)
    m.add(shirt, (-.56, .94, -.17), (.56, 1.57, .17), .0064, lambda v, n: dict(c=dirt(A(.050, .068, .088) * (1 + .35 * noise(v, 9, 6))[:, None], v, 11, .22, (.13, .11, .09)), r=.95, cloth=1.), ['spine', 'chest', 'hips'] + ARM, .05, .17)
    m.add(vest, (-.25, .94, -.19), (.25, 1.54, .19), .0056, lambda v, n: dict(c=dirt(np.tile(A(.84, .185, .020), (len(v), 1)), v, 6, .34 * sm(1.35, .98, v[:, 1]) + .10), r=.78, cloth=.55), UP, .07, .15)
    m.add(band, (-.25, .96, -.19), (.25, 1.54, .19), .0048, lambda v, n: dict(c=dirt(np.tile(A(.60, .62, .58), (len(v), 1)), v, 9, .3), r=.34, metal=.25, cloth=.25), UP, .07, .13)
    m.add(boots, (-.20, .0, -.24), (.20, .26, .12), .0052, lambda v, n: dict(c=np.where((v[:, 1] < .033)[:, None], A(.018, .016, .015), dirt(np.tile(A(.20, .105, .045), (len(v), 1)), v, 14, .5)), r=.72, cloth=.1, wear=.0), ['shinL', 'footL', 'shinR', 'footR'], .035, .17)
    m.add(gloves, (-.66, .78, -.11), (.66, 1.07, .09), .0046, lambda v, n: dict(c=dirt(np.tile(A(.34, .22, .10), (len(v), 1)), v, 24, .45), r=.85, cloth=.25), ['farmL', 'handL', 'farmR', 'handR'], .03, .17)
    def skin(v, n):
        Q = mx(v); c = J['head']; red = np.exp(-(ln((Q - (c + A(.045, .072, -.07))) * A(1, 1.2, 1)) / .022) ** 2) * .8 + np.exp(-(ln(v - (c + A(0, .076, -.112))) / .018) ** 2) + np.exp(-(ln(Q - (c + A(.085, .09, .01))) / .03) ** 2) * .8; dark = np.exp(-(ln((Q - (c + A(.031, .096, -.092))) * A(1, 1.3, 1)) / .018) ** 2)
        k = lerp(A(.43, .245, .165), A(.50, .165, .115), np.clip(red * .7 + .25 * noise(v, 30, 2), 0, 1)[:, None]); k = k * (1 - .35 * dark[:, None]); stub = sm(.085, .06, v[:, 1] - c[1]) * sm(.02, -.03, v[:, 2]); return dict(c=dirt(lerp(k, A(.16, .10, .07), stub[:, None] * .5), v, 16, .16), r=.50)
    def eyec(v, n): d = np.hypot(np.abs(v[:, 0]) - .0300, v[:, 1] - J['head'][1] - .1005); return dict(c=np.where((d < .0030)[:, None], A(.004, .004, .004), np.where((d < .0064)[:, None], A(.11, .055, .020), A(.66, .60, .55))), r=.06)
    m.add(head, (-.11, 1.42, -.14), (.11, 1.80, .13), .0036, skin, ['chest', 'head'], .05, .34); m.add(hair, (-.11, 1.53, -.13), (.11, 1.72, .13), .0036, lambda v, n: dict(c=A(.075, .042, .022) * (1 + .6 * noise(v * A(1, .3, 1), 120, 3))[:, None], r=.7), ['head'], .05, .25)
    m.add(eyes, (-.05, 1.61, -.10), (.05, 1.66, -.055), .0022, eyec, ['head'], .05, .6, ao=False)
    m.add(beard, (-.10, 1.5, -.14), (.10, 1.66, .07), .0036, lambda v, n: dict(c=A(.10, .055, .028) * (1 + .6 * noise(v, 90, 3))[:, None], r=.85), ['head'], .05, .17)
    m.add(goggles, (-.13, 1.68, -.15), (.13, 1.78, .15), .0042, lambda v, n: dict(c=A(.025, .025, .027), r=.55), ['head'], .05, .17); m.add(lens, (-.08, 1.69, -.15), (.08, 1.77, -.08), .004, lambda v, n: dict(c=A(.03, .022, .012), r=.06, metal=.6), ['head'], .05, .17)
    m.add(helmet, (-.14, 1.60, -.20), (.14, 1.83, .15), .0042, lambda v, n: dict(c=dirt(np.tile(A(.80, .50, .035), (len(v), 1)), v, 12, .25), r=.36, wear=.35), ['head'], .05, .17)
    m.add(belt, (-.25, .82, -.17), (.25, 1.04, .19), .0055, lambda v, n: dict(c=dirt(np.tile(A(.17, .085, .035), (len(v), 1)), v, 18, .17), r=.66, cloth=.12), ['hips'], .05, .17); m.add(tools, (-.16, .82, -.03), (.24, 1.08, .16), .0045, lambda v, n: dict(c=np.where((v[:, 1] > 1.02)[:, None] & (v[:, :1] > 0), A(.45, .44, .42), A(.30, .035, .02)), r=.45, metal=np.where(v[:, 1] > 1.02, 1., 0)), ['hips'], .05, .4)
    return m.build()
# ---------------------------------------------------------------- the hammer, held at the middle of its shaft, head up
def sledge():
    m = Model('sledge', None, .1); m.add(lambda P: cone(P, A(0, -.38, 0), A(0, .46, 0), .019, .016) + .0015 * noise(P, 20), (-.03, -.42, -.03), (.03, .5, .03), .006, lambda v, n: dict(c=A(.30, .17, .07) * (1 + .35 * noise(v * A(6, .5, 6), 20))[:, None], r=.6, wear=.1), keep=.4)
    hd = lambda P: I(box(P, A(0, .45, 0), (.042, .042, .115), .008), np.abs(P[..., 0]) + np.abs(P[..., 1] - .45) - .066, .004); m.add(hd, (-.06, .38, -.13), (.06, .52, .13), .005, lambda v, n: dict(c=lerp(A(.34, .33, .31), A(.45, .035, .02), (np.abs(v[:, 2]) < .085)[:, None] * 1.), r=np.where(np.abs(v[:, 2]) < .085, .5, .34), metal=np.where(np.abs(v[:, 2]) < .085, .0, 1.), wear=.9), keep=.4); return m.build()
# ---------------------------------------------------------------- a used truck tire on its rim, axle along x, radius .47
def tire():
    R = .47; HWT = .155; m = Model('tire', None, .12)
    def cyln(P): r = np.hypot(P[..., 1], P[..., 2]); a = np.arctan2(P[..., 2], P[..., 1]); return r, a, P[..., 0]
    def rub(P):
        r, a, x = cyln(P); q = np.stack([np.abs(x) - (HWT - .05), np.abs(r - .365) - .05], -1); o = np.hypot(*np.moveaxis(np.maximum(q, 0), -1, 0)) + np.minimum(q.max(-1), 0) - .052; o = np.maximum(o, r - R + .004 * (x / HWT) ** 2)
        n = 34; g = np.abs(((a / (2 * pi) * n + np.sign(x) * .25 + np.abs(x) * 3.2) % 1) - .5) * 2; g2 = np.minimum(np.abs(np.abs(x) - .052), 9); d = np.maximum(sm(.30, .18, g) * sm(.035, .05, np.abs(x)), sm(.0095, .006, g2)); o = o + .016 * d * sm(.425, .445, r); return o + .0022 * sm(.5, .9, np.sin(a * 60)) * sm(.44, .42, r) * sm(.33, .36, r) + .003 * (np.abs(r - .395) < .006)
    m.add(rub, (-.17, -.48, -.48), (.17, .48, .48), .0085, lambda v, n: (lambda r: dict(c=dirt(np.tile(A(.022, .021, .021), (len(v), 1)), v, 6, .40, (.13, .105, .075)) + .05 * sm(.463, .468, r)[:, None] * A(1, .9, .75), r=.86, wear=0))(np.hypot(v[:, 1], v[:, 2])), keep=.10)
    def rim(P):
        r, a, x = cyln(P); o = np.maximum(np.abs(x) - .115, np.abs(r - .268) - .012); o = U(o, np.maximum(np.abs(x - .035 - .05 * sm(.26, .12, r)) - .008, r - .27), .012)
        for i in range(6): t = i * pi / 3; o = cut(o, cyl(P, A(-.2, np.cos(t) * .18, np.sin(t) * .18), A(.2, np.cos(t) * .18, np.sin(t) * .18), .032), .006)
        for i in range(8): t = i * pi / 4 + .2; o = np.minimum(o, cyl(P, A(.04, np.cos(t) * .09, np.sin(t) * .09), A(.10, np.cos(t) * .09, np.sin(t) * .09), .011, .002))
        return cut(o, cyl(P, A(-.2, 0, 0), A(.2, 0, 0), .05), .004)
    m.add(rim, (-.13, -.29, -.29), (.13, .29, .29), .007, lambda v, n: dict(c=A(.46, .45, .42), r=.6, metal=.0, wear=1.), keep=.14); return m.build()
# ---------------------------------------------------------------- the robot: an old demolition machine. Own design. Pieces in their own space, joints at 0.
RED = A(.235, .046, .024); STEEL = A(.20, .195, .185); DARK = A(.035, .034, .034)
def coat(c, r=.5, wear=.9, metal=0.): return lambda v, n: dict(c=dirt(dirt(np.tile(c, (len(v), 1)) * (1 + .18 * noise(v, 2.2, 6))[:, None], v, 3.0, .8, (.075, .052, .036)), v * A(1, .12, 1), 17, .75 * sm(.5, -.2, n[:, 1]), (.055, .040, .030), 5), r=r + .10 + .14 * noise(v, 6, 2), wear=wear, metal=metal)
def robot():
    out = []
    def M(n): m = Model(n, None, .5); out.append(m); return m
    m = M('r_base'); Y = A(0, 0, 0) # tracks and frame, ground at y 0
    def track(P): Q = mx(P); q = Q - A(.62, .36, 0); z = np.maximum(np.abs(q[..., 2]) - .62, 0); r = np.hypot(q[..., 1], z); o = np.maximum(np.abs(q[..., 0]) - .2, r - .34); th = np.where(z > 0, np.arctan2(q[..., 1], z) * .34, 0) + np.where(np.abs(q[..., 1]) > 0, np.abs(q[..., 2]), 0); g = np.abs(((th / .13) % 1) - .5) * 2; return np.maximum(o + .028 * sm(.5, .35, g) * sm(.27, .30, r), -(np.maximum(.205 - np.abs(q[..., 0]), r - .24)))
    m.add(track, (-.9, -.02, -1.05), (.9, .75, 1.05), .019, coat(DARK, .7, .5, .2), keep=.3)
    def wheels(P): Q = mx(P); return np.minimum.reduce([cyl(Q, A(.45, .30 if abs(z) < .6 else .36, z), A(.80, .30 if abs(z) < .6 else .36, z), .16 if abs(z) < .6 else .22, .02) for z in (-.62, -.31, 0, .31, .62)])
    m.add(wheels, (-.85, .1, -.9), (.85, .62, .9), .02, coat(STEEL, .5, 1., .6), keep=.25); m.add(lambda P: np.minimum(box(P, A(0, .52, 0), (.46, .16, .66), .05), cyl(P, A(0, .6, 0), A(0, .86, 0), .40, .03)), (-.5, .3, -.7), (.5, .9, .7), .02, coat(RED * .55), keep=.2)
    m = M('r_torso') # turns on the base at y .86; here the joint is 0
    def hull(P): # barrel-chested, sloping shoulders
        o = I(box(P, A(0, .62, .02), (.66, .58, .48), .10), P[..., 1] * .55 - P[..., 2] * .9 - .98, .05); o = I(o, np.abs(P[..., 0]) * .8 + (-P[..., 1]) * .55 - .44, .05); o = Us(.03, o, box(P, A(0, .12, 0), (.40, .14, .38), .04)); Q = mx(P); seam = np.minimum.reduce([np.abs(P[..., 1] - .40), np.abs(Q[..., 0] - .47) + 9 * (P[..., 1] < .40), np.abs(P[..., 2] - .12) + 9 * (Q[..., 0] < .6)]); dent = .020 * sm(.45, .9, noise(P, 3.1, 9)) + .010 * sm(.4, .9, noise(P, 7, 4)); return o + dent + .010 * sm(.010, .004, seam)
    def rig(P): # lamps, hoses, bumper, lifting eyes
        Q = mx(P); pts = [A(.30, .30, -.40), A(.52, .22, -.52), A(.74, .44, -.46), A(.86, .74, -.20)]; hose = Us(.02, *[cone(Q, pts[i], pts[i + 1], .030, .030) for i in range(3)]) + .004 * np.sin(Q[..., 1] * 160); lamp = np.minimum(cyl(Q, A(.50, 1.16, -.30), A(.50, 1.16, -.46), .085, .015), box(Q, A(.50, 1.07, -.34), (.03, .06, .03), .01)); eye = np.minimum(torus(Q, A(.30, 1.22, .10), A(0, 0, 1), .05, .016), 9); return np.minimum.reduce([hose, lamp, eye])
    def bumper(P): return box(P, A(0, .16, -.50), (.56, .09, .05), .02)
    def chest(P): w = box(P, A(0, .66, -.47), (.36, .25, .05), .03); vents = np.maximum(box(P, A(0, .66, -.52), (.29, .19, .05), .01), -(np.abs(((P[..., 1] * 13) % 1) - .5) - .24)); return np.maximum(w, -vents)
    m.add(hull, (-.75, -.06, -.55), (.75, 1.25, .58), .02, coat(RED), keep=.2); m.add(chest, (-.4, .36, -.56), (.4, .96, -.38), .012, coat(A(.62, .42, .04), .5), keep=.3)
    m.add(rig, (-.95, .1, -.62), (.95, 1.32, .2), .013, coat(DARK * 1.3, .55, .5, .2), keep=.25)
    m.add(bumper, (-.62, .04, -.58), (.62, .28, -.42), .012, lambda v, n: dict(c=dirt(np.where((((v[:, 0] + v[:, 1]) * 5.5) % 1 < .5)[:, None], A(.62, .42, .04), A(.02, .02, .02)), v, 5, .5), r=.55, wear=.9), keep=.5)
    def tank(P): Q = mx(P); o = np.minimum(cyl(Q, A(.24, .30, .58), A(.24, 1.02, .58), .15, .05), box(P, A(0, .70, .55), (.12, .18, .1), .02)); pipe = Us(0, cyl(Q, A(.42, .95, .42), A(.42, 1.62, .46), .055, .01), cyl(Q, A(.42, 1.40, .45), A(.42, 1.64, .46), .075, .01)); return np.minimum(o, pipe)
    m.add(tank, (-.55, .2, .33), (.55, 1.7, .78), .017, coat(STEEL, .5, 1., .5), keep=.25)
    def bolts(P): Q = mx(P); return np.minimum.reduce([sphere(Q, A(x, y, z), .026) for x, y, z in [(.665, .9, -.3), (.665, .9, .3), (.665, .5, -.35), (.665, .5, .35), (.5, .95, -.47), (.5, .45, -.48), (.44, .7, -.48)]])
    m.add(bolts, (-.75, .4, -.55), (.75, 1., .4), .011, coat(STEEL, .4, .6, 1.), keep=.35)
    m.add(lambda P: np.minimum(cyl(mx(P), A(.60, .92, 0), A(.90, .92, 0), .21, .04), cyl(mx(P), A(.88, .92, 0), A(.96, .92, 0), .12, .02)), (-1., .68, -.25), (1., 1.16, .25), .018, coat(STEEL, .5, 1., .5), keep=.25)
    m = M('r_head') # joint at the neck
    def dome(P): o = Us(.05, I(box(P, A(0, .30, -.04), (.34, .24, .32), .09), -(P[..., 1] - .05), .02), ell(P, A(0, .46, .0), (.30, .18, .28))); visor = box(P, A(0, .30, -.36), (.27, .085, .09), .02); return cut(o, visor, .01)
    m.add(dome, (-.38, .0, -.42), (.38, .68, .34), .013, coat(RED), keep=.22); m.add(lambda P: Us(0, cyl(P, A(0, -.10, 0), A(0, .08, 0), .17, .01) + .012 * np.sin(P[..., 1] * 110), box(P, A(0, .30, -.22), (.27, .09, .05), .01), np.maximum(box(P, A(0, .115, -.34), (.22, .05, .04), .01), -(np.abs(((P[..., 0] * 11) % 1) - .5) - .2))), (-.3, -.12, -.4), (.3, .42, .2), .011, coat(DARK, .5, .6, .5), keep=.3)
    m.add(lambda P: np.minimum(cyl(P, A(.24, .5, .05), A(.24, 1.02, .08), .012, .002), np.minimum(sphere(P, A(.24, 1.03, .08), .034), cyl(mx(P), A(.33, .30, 0), A(.40, .30, 0), .10, .015))), (-.42, .18, -.12), (.42, 1.08, .14), .012, coat(STEEL, .4, .8, .8), keep=.35)
    e = M('r_eye'); e.add(lambda P: np.minimum(cyl(mx(P), A(.13, .30, -.29), A(.13, .30, -.325), .066, .012), cyl(mx(P), A(.13, .30, -.30), A(.13, .30, -.335), .03, .01)), (-.22, .2, -.35), (.22, .4, -.27), .008, lambda v, n: dict(c=A(1., .42, .06), r=.2), keep=.4, ao=False)
    m = M('r_uarm') # right upper arm, hangs down from the shoulder, elbow at y -.72
    m.add(lambda P: Us(.03, cyl(P, A(-.13, 0, 0), A(.13, 0, 0), .20, .03), box(P, A(0, -.36, 0), (.10, .34, .12), .035), cyl(P, A(-.14, -.72, 0), A(.14, -.72, 0), .15, .025)), (-.2, -.9, -.22), (.2, .22, .22), .015, coat(RED), keep=.22)
    m.add(lambda P: np.minimum(cyl(P, A(0, -.10, .19), A(0, -.44, .19), .055, .01), cyl(P, A(0, -.40, .19), A(0, -.66, .15), .03, .005)), (-.07, -.7, .1), (.07, -.05, .27), .011, coat(A(.5, .49, .46), .25, .2, 1.), keep=.3)
    m = M('r_farm') # forearm, hand at y -.70
    m.add(lambda P: np.minimum(Us(.03, cyl(P, A(-.09, 0, 0), A(.09, 0, 0), .145, .02), box(P, A(0, -.33, 0), (.15, .30, .16), .05)), cyl(P, A(0, -.6, 0), A(0, -.72, 0), .13, .02)), (-.2, -.75, -.2), (.2, .18, .2), .015, coat(RED), keep=.22)
    m.add(lambda P: np.minimum.reduce([np.minimum(np.minimum(box(P, A(.155, y, 0), (.012, .03, .12), .005), box(P, A(0, y, -.165), (.11, .03, .012), .005)), 9 + 0 * P[..., 0]) for y in (-.15, -.27, -.39, -.51)]), (-.18, -.56, -.2), (.18, -.1, .2), .009, coat(A(.62, .42, .04), .5, .8), keep=.3)
    m = M('r_claw')
    def claw(P):
        o = cyl(P, A(0, .02, 0), A(0, -.12, 0), .15, .02)
        for t in (0, 2.1, -2.1): d = A(np.sin(t), 0, -np.cos(t)); o = Us(.015, o, cone(P, A(0, -.08, 0) + d * .11, A(0, -.26, 0) + d * .24, .055, .048), cone(P, A(0, -.26, 0) + d * .24, A(0, -.48, 0) + d * .17, .046, .026))
        return o
    m.add(claw, (-.32, -.52, -.32), (.32, .05, .32), .014, coat(STEEL, .42, .7, .9), keep=.28); return [m.build() for m in out]
# ---------------------------------------------------------------- the kitten, sitting, 32 cm tall, ginger with a white bib
def kitten():
    m = Model('kitten', None, .07); H = A(0, .235, -.045)
    def body(P):
        Q = mx(P); o = Us(.05, ell(P, A(0, .085, .035), (.072, .085, .085)), ell(P, A(0, .150, -.005), (.052, .075, .055)), ell(Q, A(.050, .05, .020), (.034, .050, .060))); o = Us(.02, o, ell(Q, A(.055, .016, -.040), (.018, .016, .036)), cone(Q, A(.024, .12, -.045), A(.024, .02, -.070), .020, .015), ell(Q, A(.024, .013, -.080), (.018, .013, .024)))
        t = [A(.03, .03, .11), A(.10, .022, .10), A(.13, .02, .03), A(.115, .022, -.04)]; o = Us(.015, o, *[cone(P, t[i], t[i + 1], .019 - .003 * i, .017 - .003 * i) for i in range(3)])
        h = Us(.02, ell(P, H, (.058, .050, .050)), ell(Q, H + A(.018, -.018, -.042), (.018, .014, .015)), ell(Q, H + A(.030, -.012, -.022), (.026, .022, .022)), ell(P, H + A(0, -.028, -.036), (.016, .010, .014))); o = U(o, h, .02)
        ear = cone(Q, H + A(.036, .030, .004), H + A(.052, .082, .006), .024, .004); ear = cut(ear, cone(Q, H + A(.036, .035, -.018), H + A(.052, .078, -.008), .016, .002), .004); o = U(o, ear, .008); eye = ell(Q, H + A(.023, .002, -.049), (.0125, .0125, .010)); return cut(o, eye, .004) + .0022 * noise(P * A(1, .45, 1), 130, 3) + .0016 * noise(P * A(1, .6, 1), 230, 5)
    def fur(v, n):
        Q = mx(v); st = sm(.1, .6, np.sin(v[:, 1] * 115 + 3.5 * np.sin(v[:, 2] * 24) + 3 * noise(v, 25, 2)) * sm(-.1, .3, n[:, 2] + np.abs(n[:, 0]) * .8)); hd = sm(.03, .07, v[:, 1] - .17) * sm(-.04, -.08, v[:, 2]); c = lerp(A(.62, .25, .065), A(.34, .105, .022), st[:, None] * .8); w = np.maximum.reduce([sm(.035, .02, np.abs(v[:, 0])) * sm(-.03, -.055, v[:, 2]) * sm(.21, .19, v[:, 1]), sm(.040, .024, ln(Q - (H + A(.016, -.022, -.05)))), sm(.03, .015, v[:, 1]) * sm(-.03, -.06, v[:, 2])]); c = lerp(c, A(.74, .69, .62), w[:, None]); nose = sm(.009, .006, ln(v - (H + A(0, -.008, -.060)))); c = lerp(c, A(.50, .16, .14), nose[:, None]); inner = sm(.020, .012, ln(Q - (H + A(.045, .055, -.006)))) * sm(0, -.3, n[:, 2]); return dict(c=lerp(c, A(.52, .24, .18), inner[:, None] * .8) * (1 + .18 * noise(v, 150, 9))[:, None], r=.9, cloth=.0)
    m.add(body, (-.1, -.01, -.13), (.16, .33, .15), .0032, fur, keep=.35)
    m.add(lambda P: ell(mx(P), H + A(.0225, .002, -.0455), (.0115, .0120, .0095)), (-.04, .215, -.11), (.04, .255, -.07), .0016, lambda v, n: (lambda d: dict(c=np.where((d < .0035)[:, None] | ((np.abs(np.abs(v[:, 0]) - .0235) < .0032) & (np.abs(v[:, 1] - H[1] - .002) < .0085))[:, None], A(.006, .006, .006), A(.20, .34, .06)), r=.05))(np.hypot(np.abs(v[:, 0]) - .0235, v[:, 1] - H[1] - .002)), keep=.6, ao=False); return m.build()
def chunk(): # a torn piece of tread, middle at 0
    m = Model('chunk', None, .08); O = A(0, .40, 0)
    def f(P):
        Q = P + O; r = np.hypot(Q[..., 1], Q[..., 2]); a = np.arctan2(Q[..., 2], Q[..., 1]); x = P[..., 0]; o = np.maximum(np.maximum(np.abs(r - .425) - .034 - .010 * noise(P, 20, 2), np.abs(x) - .13 - .035 * noise(P, 16, 3)), (np.abs(a) - .42) * .42 - .05 * noise(P, 13, 5)); g = np.abs((((a * 5.4) + np.sign(x) * .25 + np.abs(x) * 3.2) % 1) - .5) * 2; return o + .016 * sm(.30, .18, g) * sm(.44, .45, r)
    m.add(f, (-.2, -.16, -.26), (.2, .10, .26), .009, lambda v, n: dict(c=dirt(np.tile(A(.022, .021, .021), (len(v), 1)), v, 9, .5, (.13, .105, .075)), r=.9), keep=.16); return m.build()
def hoop(): # the bare rim
    m = Model('hoop', None, .12)
    def f(P):
        r = np.hypot(P[..., 1], P[..., 2]); x = P[..., 0]; o = np.maximum(np.abs(x) - .115, np.abs(r - .268) - .012); o = U(o, np.maximum(np.abs(x - .035) - .008, r - .27), .012)
        for i in range(6): t = i * pi / 3; o = cut(o, cyl(P, A(-.2, np.cos(t) * .18, np.sin(t) * .18), A(.2, np.cos(t) * .18, np.sin(t) * .18), .032), .006)
        return cut(o, cyl(P, A(-.2, 0, 0), A(.2, 0, 0), .05), .004)
    m.add(f, (-.13, -.29, -.29), (.13, .29, .29), .009, lambda v, n: dict(c=A(.46, .45, .42), r=.55, metal=.3, wear=1.), keep=.14); return m.build()
def ball(): # the wrecking ball
    m = Model('ball', None, .3); m.add(lambda P: Us(.05, sphere(P, A(0, 0, 0), .5) + .012 * sm(.2, .9, noise(P, 4, 3)) + .006 * sm(.3, .9, noise(P, 9, 1)), cyl(P, A(0, .4, 0), A(0, .58, 0), .13, .03)), (-.53, -.53, -.53), (.53, .62, .53), .017, lambda v, n: dict(c=dirt(np.tile(A(.085, .080, .078), (len(v), 1)), v, 5, .6, (.16, .075, .035)) + .16 * sm(.35, .7, noise(v, 7, 8))[:, None], r=.50, metal=.75, wear=.55), keep=.3)
    m.add(lambda P: torus(P, A(0, .64, 0), A(1, 0, 0), .075, .024), (-.04, .52, -.12), (.04, .76, .12), .009, lambda v, n: dict(c=A(.2, .19, .18), r=.4, metal=.9), keep=.4); return m.build()
F = {'chunk': chunk, 'hoop': hoop, 'ball': ball, 'worker': man, 'sledge': sledge, 'tire': tire, 'robot': robot, 'kitten': kitten}
if __name__ == '__main__':
    ms = []; 
    for k, f in F.items(): r = f(); ms += r if isinstance(r, list) else [r]
    os.makedirs(HERE + '/../assets/girder', exist_ok=True); pack(HERE + '/../assets/girder/figures.bin', ms, {'bones': BN, 'joints': [jp(b).round(4).tolist() for b in BN], 'parent': [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 0, 10, 11, 0, 13, 14]})
