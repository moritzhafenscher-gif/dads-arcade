# python3 maze/figures.py [names] -> assets/maze/figures.bin. Mouse with a red scarf, cat, cheese, cake: our own design, all formulas, no outside models.
# Animals look to -z. Bones: shared/beast.js moves them.
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools')); from sculpt import *
HERE = os.path.dirname(os.path.abspath(__file__)); pi = np.pi; only = sys.argv[1:]
col = lambda v, c: np.tile(A(*c), (len(v), 1))
def pick(c, d, w): return lerp(c, np.broadcast_to(A(*d) if not isinstance(d, np.ndarray) else d, c.shape), np.clip(w, 0, 1)[:, None])
BN = ['hips', 'spine', 'chest', 'head', 'tail0', 'tail1', 'tail2', 'tail3', 'uFL', 'lFL', 'pFL', 'uFR', 'lFR', 'pFR', 'uBL', 'lBL', 'pBL', 'uBR', 'lBR', 'pBR']
def rig(J): # J: joints of the right side; left is the mirror
    m = lambda p: [-p[0], p[1], p[2]]; o = {**{k: J[k] for k in BN[:8]}}
    for a in 'FB':
        for i, k in enumerate('ulp'): o[k + a + 'R'] = J[k + a]; o[k + a + 'L'] = m(J[k + a])
    e = {'hips': J['spine'], 'spine': J['chest'], 'chest': J['neck'], 'head': J['nose'], 'tail0': J['tail1'], 'tail1': J['tail2'], 'tail2': J['tail3'], 'tail3': J['tip']}
    for a in 'FB':
        for s, f in (('R', lambda p: p), ('L', m)): e['u' + a + s] = f(J['l' + a]); e['l' + a + s] = f(J['p' + a]); e['p' + a + s] = f(J['t' + a])
    return {b: (i, o[b], e[b]) for i, b in enumerate(BN)}, {'bones': BN, 'joints': [list(map(float, o[b])) for b in BN], 'ends': [list(map(float, e[b])) for b in BN]}
SPINE = ['hips', 'spine', 'chest']; TAIL = ['hips', 'tail0', 'tail1', 'tail2', 'tail3']; LEG = lambda a: ['chest' if a == 'F' else 'hips'] + [k + a + s for k in 'ulp' for s in 'LR']
def toes(Q, c, w, l, h, n=4): # a paw with toes
    o = ell(Q, A(*c), (w, h, l)); k = np.arange(n) - (n - 1) / 2
    for i in k: o = U(o, ell(Q, A(c[0] + i * w * .46, c[1] - h * .25, c[2] - l * .72 + abs(i) * l * .10), (w * .27, h * .62, l * .42)), w * .10)
    return np.maximum(o, .004 - Q[..., 1])
# ---------------------------------------------------------------- the cat: a metre long, 55 cm at the shoulder
CJ = dict(hips=[0, .47, .27], spine=[0, .49, .05], chest=[0, .47, -.20], neck=[0, .56, -.34], head=[0, .63, -.38], nose=[0, .64, -.60], tail0=[0, .50, .40], tail1=[0, .52, .57], tail2=[0, .54, .74], tail3=[0, .58, .91], tip=[0, .63, 1.07],
  uF=[.085, .42, -.25], lF=[.098, .245, -.185], pF=[.100, .065, -.225], tF=[.100, .03, -.30], uB=[.080, .44, .28], lB=[.110, .28, .175], pB=[.100, .135, .345], tB=[.100, .03, .27])
CB, CX = rig(CJ); CH = A(0, .655, -.45)
def cat():
    m = Model('cat', CB, .22)
    def body(P):
        Q = mx(P); o = Us(.10, ell(P, A(0, .465, .25), (.125, .145, .19)), ell(P, A(0, .455, .03), (.125, .140, .22)), ell(P, A(0, .445, -.19), (.125, .158, .165)), cone(P, A(0, .50, -.27), A(0, .60, -.40), .100, .082))
        return U(o, ell(Q, A(.075, .44, -.20), (.055, .11, .085)), .04) + .0035 * noise(P, 26, 2)
    def coat(v, n):
        Q = mx(v); w = noise(v, 7, 3); s = .5 + .5 * np.sin(v[:, 2] * 46 + 5 * Q[:, 0] + 2.2 * w); s = sm(.45, .85, s) * sm(.34, .48, v[:, 1]); s = np.maximum(s, sm(.03, .012, Q[:, 0]) * sm(.5, .54, v[:, 1]) * (v[:, 2] > -.25)); c = lerp(A(.62, .60, .56), A(.20, .185, .17), s[:, None]); return dict(c=pick(c, (.86, .84, .80), sm(.38, .30, v[:, 1] + .3 * np.clip(-.18 - v[:, 2], 0, 1) * -1)), r=.92)
    m.add(body, (-.2, .25, -.55), (.2, .75, .50), .010, coat, SPINE + ['head', 'tail0', 'uFL', 'uFR', 'uBL', 'uBR'], .11, .24)
    def legF(P): Q = mx(P); J = CJ; o = Us(.03, cone(Q, A(*J['uF']), A(*J['lF']), .070, .044), cone(Q, A(*J['lF']), A(*J['pF']), .042, .029)); return U(o, toes(Q, (.100, .028, -.265), .044, .062, .030), .025)
    def legB(P): Q = mx(P); J = CJ; o = Us(.05, ell(Q, A(.088, .40, .25), (.062, .13, .12)), cone(Q, A(.100, .37, .22), A(*J['lB']), .075, .050)); o = U(o, cone(Q, A(*J['lB']), A(*J['pB']), .046, .026), .03); o = U(o, cone(Q, A(*J['pB']), A(.100, .035, .305), .026, .026), .015); return U(o, toes(Q, (.100, .027, .265), .042, .066, .029), .02)
    def sock(v, n): s = sm(.5, .9, .5 + .5 * np.sin(v[:, 1] * 62 + 2 * noise(v, 9, 1))) * sm(.10, .16, v[:, 1]); c = lerp(A(.62, .60, .56), A(.22, .205, .19), s[:, None]); return dict(c=pick(c, (.87, .85, .82), sm(.13, .08, v[:, 1])), r=.92)
    m.add(legF, (-.2, 0, -.40), (.2, .52, -.05), .0085, sock, LEG('F'), .05, .26); m.add(legB, (-.2, 0, .12), (.2, .56, .45), .0085, sock, LEG('B'), .05, .26)
    def tail(P): J = CJ; o = 9; pts = [A(0, .49, .36)] + [A(*J[k]) for k in ('tail0', 'tail1', 'tail2', 'tail3', 'tip')]; r = [.045, .040, .038, .038, .036, .026]; return Us(.01, *[cone(P, pts[i], pts[i + 1], r[i], r[i + 1]) for i in range(5)])
    m.add(tail, (-.07, .40, .30), (.07, .70, 1.12), .0095, lambda v, n: dict(c=lerp(A(.60, .58, .54), A(.17, .16, .15), np.maximum(sm(.3, .7, np.sin(v[:, 2] * 44)), sm(.98, 1.02, v[:, 2]))[:, None]), r=.92), TAIL, .06, .3)
    def head(P):
        Q = mx(P); H = CH; o = Us(.03, ell(P, H + A(0, .010, .01), (.118, .102, .108)), ell(Q, H + A(.052, -.040, -.040), (.056, .046, .056)), ell(Q, H + A(.026, -.034, -.098), (.034, .027, .030)), ell(P, H + A(0, -.060, -.082), (.030, .020, .032))); o = U(o, cone(P, H + A(0, .03, -.07), H + A(0, -.008, -.118), .026, .016), .02)
        tip = H + A(.112, .175, .035); ear = cone(Q, H + A(.066, .060, .020), tip, .052, .009); ear = np.maximum(ear, np.abs((Q - (H + A(.066, .06, .02))) @ (A(.25, -.05, 1.) / 1.032)) - .030); ear = cut(ear, cone(Q, H + A(.068, .068, -.016), tip + A(-.008, -.022, -.018), .034, .004), .008); o = U(o, ear, .016); return cut(o, ell(Q, H + A(.045, .012, -.092), (.0235, .022, .018)), .006) + .0022 * noise(P, 40, 4)
    def face(v, n):
        Q = mx(v); H = CH; d = v - H; q = np.abs(d[:, 0]); s = sm(.35, .7, np.sin(q * 130 + 1.2)) * sm(.035, .065, d[:, 1]) * sm(.06, .0, d[:, 2]); s = np.maximum(s, sm(.3, .7, np.sin((d[:, 1] + .35 * d[:, 2]) * 105)) * sm(.07, .09, q) * sm(.05, .02, d[:, 1])); c = lerp(A(.62, .60, .56), A(.20, .185, .17), s[:, None]); c = pick(c, (.88, .86, .83), sm(.062, .046, ln((Q - (H + A(.026, -.042, -.105))) * A(1, 1.1, .8)))); c = pick(c, (.88, .86, .83), sm(-.05, -.07, d[:, 1]))
        c = pick(c, (.50, .26, .22), sm(.040, .028, ln((Q - (H + A(.088, .110, .0))) * A(1, .6, 1.))) * sm(.1, -.3, n[:, 2])); c = pick(c, (.46, .17, .15), sm(.014, .010, ln((v - (H + A(0, -.014, -.128))) * A(.9, 1.2, .8)))); c = pick(c, (.05, .035, .03), sm(.0035, .0015, q) * sm(-.022, -.026, d[:, 1]) * sm(-.055, -.05, d[:, 1]) * (d[:, 2] < -.09)); c = pick(c, (.04, .03, .03), sm(.032, .026, ln((Q - (H + A(.045, .012, -.096))) * A(1, 1.05, 1)))); return dict(c=c, r=.9 - .5 * sm(.014, .010, ln(v - (H + A(0, -.014, -.128)))))
    m.add(head, (-.15, .53, -.62), (.15, .86, -.30), .0060, face, ['head'], .05, .34)
    def wh(P): Q = mx(P); return np.minimum.reduce([cone(Q, CH + A(.040, -.036 + .010 * i, -.112), CH + A(.19, -.060 + .032 * i, -.075), .0022, .0008) for i in range(4)])
    m.add(wh, (-.2, .55, -.58), (.2, .74, -.50), .0032, lambda v, n: dict(c=A(.9, .9, .88), r=.5), ['head'], .05, .6, ao=False); return m.build()
def eyes(name, H, e, r, pup): # separate: they shine in the dark
    m = Model(name, None, .1); c = A(*H) + A(*e); f = lambda P: ell(mx(P), c, r)
    def look(v, n): Q = mx(v); dx = np.abs(Q[:, 0] - c[0] - .15 * r[0]); dy = np.abs(v[:, 1] - c[1]); p = (dx / (r[0] * pup[0])) ** 2 + (dy / (r[1] * pup[1])) ** 2 < 1; hi = ln((v - (c * A(0, 1, 1) + A(0, r[1] * .42, -r[2] * .8) + np.stack([np.sign(v[:, 0]) * c[0] - .3 * r[0], dy * 0, dy * 0], -1))) * A(1, 1, .4)) < r[0] * .22; k = np.hypot(dx, dy) / r[0]; i = lerp(A(.75, .72, .20), A(.22, .42, .06), np.clip(k, 0, 1)[:, None]); i = np.where(p[:, None], A(.006, .006, .007), i); return dict(c=np.where(hi[:, None], A(1, 1, 1), i), r=.04)
    lo = A(-(c[0] + r[0]) - .01, c[1] - r[1] - .01, c[2] - r[2] - .01); hi = A(c[0] + r[0] + .01, c[1] + r[1] + .01, c[2] + r[2] + .01); m.add(f, lo, hi, r[0] / 9, look, keep=.5, ao=False); return m.build()
# ---------------------------------------------------------------- the mouse: 55 cm, big ears, red scarf
MJ = dict(hips=[0, .190, .115], spine=[0, .205, .02], chest=[0, .195, -.085], neck=[0, .235, -.13], head=[0, .255, -.145], nose=[0, .24, -.30], tail0=[0, .150, .205], tail1=[0, .125, .32], tail2=[0, .115, .44], tail3=[0, .13, .56], tip=[0, .16, .68],
  uF=[.055, .150, -.105], lF=[.066, .088, -.070], pF=[.066, .030, -.100], tF=[.066, .012, -.140], uB=[.062, .165, .115], lB=[.088, .100, .050], pB=[.076, .048, .135], tB=[.076, .012, .075])
MB, MX = rig(MJ); MH = A(0, .262, -.190)
def mouse():
    m = Model('mouse', MB, .12)
    def body(P): Q = mx(P); o = Us(.06, ell(P, A(0, .168, .085), (.112, .118, .135)), ell(P, A(0, .175, -.045), (.092, .100, .125)), cone(P, A(0, .195, -.10), A(0, .245, -.165), .078, .070)); return U(o, ell(Q, A(.078, .135, .085), (.048, .080, .085)), .035) + .002 * noise(P, 50, 2)
    fur = lambda v, n: pick(lerp(A(.30, .175, .085), A(.46, .28, .14), (.5 + .5 * noise(v, 18, 3))[:, None]), (.78, .72, .64), sm(.135, .100, v[:, 1] + .02 * noise(v, 20, 5) - .25 * np.clip(-.08 - v[:, 2], 0, 1)))
    m.add(body, (-.16, .02, -.27), (.16, .34, .25), .0062, lambda v, n: dict(c=fur(v, n), r=.92), SPINE + ['head', 'uFL', 'uFR', 'uBL', 'uBR'], .06, .26); pink = (.62, .33, .28)
    def legs(P): Q = mx(P); J = MJ; a = Us(.015, cone(Q, A(*J['uF']), A(*J['lF']), .038, .024), cone(Q, A(*J['lF']), A(*J['pF']), .022, .014)); a = U(a, toes(Q, (.066, .012, -.122), .020, .030, .011), .008); return a
    def legb(P): Q = mx(P); J = MJ; a = Us(.015, cone(Q, A(.078, .13, .09), A(*J['lB']), .050, .030), cone(Q, A(*J['lB']), A(*J['pB']), .026, .016)); a = U(a, cone(Q, A(*J['pB']), A(.076, .016, .10), .015, .013), .01); return U(a, toes(Q, (.076, .013, .065), .022, .046, .012), .008)
    lp_ = lambda v, n: dict(c=pick(fur(v, n), pink, sm(.040, .024, v[:, 1])), r=.85); m.add(legs, (-.12, 0, -.18), (.12, .2, -.02), .0042, lp_, LEG('F'), .03, .3); m.add(legb, (-.14, 0, 0), (.14, .2, .18), .0042, lp_, LEG('B'), .03, .3)
    def tail(P): J = MJ; pts = [A(0, .155, .18)] + [A(*J[k]) for k in ('tail0', 'tail1', 'tail2', 'tail3', 'tip')]; r = [.022, .017, .014, .011, .0085, .005]; return Us(.006, *[cone(P, pts[i], pts[i + 1], r[i], r[i + 1]) for i in range(5)]) + .0009 * np.abs(np.sin(P[..., 2] * 260))
    m.add(tail, (-.04, .08, .15), (.04, .20, .70), .0042, lambda v, n: dict(c=pick(col(v, pink), (.42, .24, .17), .5 + .5 * np.sin(v[:, 2] * 260)), r=.6), TAIL, .03, .4)
    def head(P):
        Q = mx(P); H = MH; o = Us(.035, ell(P, H, (.090, .082, .090)), ell(Q, H + A(.040, -.022, -.040), (.044, .038, .046)), cone(P, H + A(0, -.014, -.055), H + A(0, -.024, -.118), .046, .020)); o = U(o, ell(P, H + A(0, -.020, -.136), (.0125, .0105, .010)), .004)
        e = H + A(.094, .088, .030); N = A(-.28, -.10, -.95); N = N / np.sqrt(N @ N); R = Q - e; h = R @ N; rr = ln(R - h[..., None] * N); ear = np.maximum(np.hypot(np.maximum(rr - .062, 0), h - .30 * (rr / .07) ** 2 * .03) - .0085, -9); ear = U(ear, cone(Q, H + A(.055, .045, .020), e + A(-.02, -.03, 0), .022, .016), .02); o = U(o, ear, .012)
        return cut(o, ell(Q, H + A(.052, .018, -.064), (.021, .022, .018)), .004) + .0012 * noise(P, 70, 4)
    def face(v, n):
        Q = mx(v); H = MH; c = fur(v + A(0, .06, 0), n); c = pick(c, (.80, .74, .66), sm(-.026, -.044, (v - H)[:, 1])); c = pick(c, (.66, .34, .29), sm(.055, .046, ln(Q - (H + A(.094, .088, .026)))) * sm(0, -.3, n[:, 2])); c = pick(c, (.60, .24, .22), sm(.017, .013, ln(v - (H + A(0, -.020, -.139))))); c = pick(c, (.05, .035, .03), sm(.029, .0235, ln(Q - (H + A(.052, .018, -.066))))); return dict(c=c, r=.9 - .55 * sm(.017, .013, ln(v - (H + A(0, -.020, -.139)))))
    m.add(head, (-.18, .15, -.36), (.18, .44, -.08), .0045, face, ['head'], .05, .34)
    wh = lambda P: np.minimum.reduce([cone(mx(P), MH + A(.018, -.022 + .006 * i, -.112), MH + A(.120, -.044 + .030 * i, -.085), .0016, .0006) for i in range(4)]); m.add(wh, (-.13, .20, -.32), (.13, .33, -.26), .0023, lambda v, n: dict(c=A(.85, .82, .78), r=.5), ['head'], .05, .6, ao=False)
    def scarf(P): # wound twice, one end flies
        a = torus(P, A(0, .222, -.120), A(0, .62, .785), .078, .024); b = torus(P, A(0, .206, -.100), A(.05, .70, .71), .084, .022); o = U(a, b, .006) + .004 * np.sin(np.arctan2(P[..., 0], P[..., 1] - .22) * 13); e = box(P, A(.045, .288, -.005), (.030, .007, .085), .006, rot((1, 0, 0), .28)) + .003 * np.sin(P[..., 2] * 70); return U(o, e, .015)
    m.add(scarf, (-.13, .08, -.24), (.13, .34, .10), .0048, lambda v, n: dict(c=pick(lerp(A(.55, .030, .022), A(.36, .014, .014), (.5 + .5 * noise(v, 40, 2))[:, None]), (.80, .70, .50), sm(.060, .064, v[:, 2]) * sm(.080, .076, v[:, 2]) * (v[:, 1] > .24)), cloth=1., r=.9), ['chest'], .05, .35); return m.build()
# ---------------------------------------------------------------- food
def holes(P, seed, n, lo, hi, r): g = np.random.default_rng(seed); return np.minimum.reduce([sphere(P, lo + g.random(3) * (hi - lo), r * (.6 + .8 * g.random())) for _ in range(n)])
def crumb():
    m = Model('crumb', None, .08)
    def f(P): o = box(P, A(0, .07, 0), (.085, .055, .095), .008); o = np.maximum(o, (P[..., 0] * .80 + P[..., 2] * .40 - .035)); o = np.maximum(o, (-P[..., 0] * .80 + P[..., 2] * .40 - .035)); return cut(o, holes(P, 3, 14, A(-.09, .02, -.1), A(.09, .13, .1), .019), .004)
    m.add(f, (-.1, 0, -.11), (.1, .14, .11), .007, lambda v, n: dict(c=lerp(A(.80, .47, .075), A(.90, .64, .20), (.5 + .5 * noise(v, 30, 2))[:, None]) * np.where((v[:, 1] > .1215)[:, None], A(.9, .72, .5), A(1, 1, 1)), r=.42), keep=.11); return m.build()
def wheel():
    m = Model('wheel', None, .2)
    def f(P): o = cyl(P, A(0, .03, 0), A(0, .21, 0), .27, .03); a = np.arctan2(P[..., 2], P[..., 0]); w = np.maximum(np.abs(a - 1.1) - .42, 0) * ln(P * A(1, 0, 1)); o = np.maximum(o, .012 - w); return cut(o, holes(P, 8, 26, A(-.2, .05, -.2), A(.2, .19, .2), .026), .005)
    def p(v, n): r = ln(v * A(1, 0, 1)); rind = np.maximum(sm(.262, .268, r), (np.abs(v[:, 1] - .12) > .088) * 1.); c = lerp(A(.84, .55, .13), A(.92, .68, .24), (.5 + .5 * noise(v, 22, 2))[:, None]); return dict(c=pick(c, (.66, .11, .030), rind), r=np.where(rind > .5, .28, .45))
    m.add(f, (-.29, 0, -.29), (.29, .24, .29), .0095, p, keep=.3); return m.build()
def cake():
    m = Model('cake', None, .2); wedge = lambda P, g=0.: np.maximum(np.maximum(P[..., 0] * .93 + P[..., 2] * .37 - .13 - g, -P[..., 0] * .93 + P[..., 2] * .37 - .13 - g), -P[..., 2] - .25 - g)
    lay = lambda v, n: dict(c=lerp(A(.42, .20, .07), A(.60, .36, .15), (.5 + .5 * noise(v, 60, 3))[:, None]) * (1 - .5 * (holes(v, 5, 30, A(-.2, 0, -.25), A(.2, .25, .3), .012) < 0))[:, None], r=.95)
    m.add(lambda P: np.maximum(wedge(P), np.minimum(np.abs(P[..., 1] - .07) - .05, np.abs(P[..., 1] - .20) - .05)) + .002 * noise(P, 70, 1), (-.25, 0, -.27), (.25, .27, .36), .009, lay, keep=.3)
    def cream(P): o = np.maximum(wedge(P, .012), np.abs(P[..., 1] - .135) - .018); o = np.minimum(o, np.maximum(wedge(P, .012), np.abs(P[..., 1] - .272) - .026)); return np.minimum(o, np.maximum(np.abs(P[..., 2] + .245) - .02, np.maximum(wedge(P, .012), np.abs(P[..., 1] - .14) - .135))) + .003 * noise(P, 24, 4) - .003
    m.add(cream, (-.27, 0, -.29), (.27, .32, .38), .009, lambda v, n: dict(c=A(.88, .82, .74), r=.4), keep=.25)
    berry = lambda P: np.minimum(ell(P, A(0, .345, -.10), (.055, .062, .055)), ell(P, A(.02, .325, .08), (.038, .042, .038))); m.add(berry, (-.07, .27, -.17), (.08, .42, .13), .006, lambda v, n: dict(c=pick(col(v, (.60, .018, .020)), (.75, .5, .2), (noise(v, 90, 2) > .55) * 1.), r=.22), keep=.3); return m.build()
F = {'cat': cat, 'cateyes': lambda: eyes('cateyes', CH, (.045, .012, -.088), (.0225, .021, .017), (.24, .80)), 'mouse': mouse, 'mouseeyes': lambda: eyes('mouseeyes', MH, (.052, .018, -.061), (.0205, .0215, .0175), (.95, .95)), 'crumb': crumb, 'wheel': wheel, 'cake': cake}
if __name__ == '__main__':
    os.makedirs(HERE + '/../assets/maze', exist_ok=True); pack(HERE + '/../assets/maze/figures.bin', [f() for k, f in F.items() if not only or k in only], {'cat': {**CX, 'head': CH.tolist()}, 'mouse': {**MX, 'head': MH.tolist()}})
