"""python3 tools/towers_flags.py  - draws the four banner cloths (own design) into assets/towers/flags.webp: colour + holes in alpha"""
import os, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
S = 2; W, H = 256 * S, 1024 * S; out = Image.new('RGBA', (W * 4, H)); r = np.random.default_rng(3)
def nz(w, h, f, s):
    """soft noise 0..1"""
    q = np.random.default_rng(s); a = 0; k = 1.
    for o in range(4): g = Image.fromarray((q.random((max(2, int(h / f * 2 ** o)) + 1, max(2, int(w / f * 2 ** o)) + 1)) * 255).astype('uint8')).resize((w, h), Image.BICUBIC); a = a + np.asarray(g, float) / 255 * k; k *= .5
    return a / 1.875
def dragon(d, cx, cy, R, col, w):
    """a dragon curled into a ring, brush strokes that swell and thin out"""
    P = []; n = 260
    for i in range(n):
        u = i / (n - 1); a = -1.2 + u * 5.7; q = R * (1 + .04 * math.sin(u * 44)) * (1 - .10 * u); t = w * (.12 + .95 * math.sin(min(1, u * 1.12) * math.pi * .86) ** .8); x, y = cx + math.cos(a) * q, cy + math.sin(a) * q; P.append((x, y, t, a)); d.ellipse([x - t, y - t, x + t, y + t], fill=col)
        if i % 9 == 0 and 12 < i < 235: o = q + t * 2.1; b = a - .1; d.polygon([(cx + math.cos(a + .05) * (q + t * .6), cy + math.sin(a + .05) * (q + t * .6)), (cx + math.cos(b) * o, cy + math.sin(b) * o), (cx + math.cos(a - .06) * (q + t * .6), cy + math.sin(a - .06) * (q + t * .6))], fill=col)
    for k in (70, 120, 170):          # claws
        x, y, t, a = P[k]
        for s in (-.5, 0, .5): b = a + math.pi + s; d.line([(x, y), (x + math.cos(b) * R * .42, y + math.sin(b) * R * .42)], fill=col, width=int(w * .42))
    x, y, t, a = P[-1]; h = a + math.pi / 2      # head turned inwards, jaws open, horns and whiskers
    pt = lambda f, s: (x + math.cos(h) * f * R + math.cos(h + math.pi / 2) * s * R, y + math.sin(h) * f * R + math.sin(h + math.pi / 2) * s * R)
    d.polygon([pt(-.08, -.12), pt(.12, -.17), pt(.44, -.09), pt(.47, -.02), pt(.2, .0), pt(.4, .10), pt(.36, .16), pt(.06, .15), pt(-.1, .1)], fill=col)
    for s in (-.1, -.03): d.line([pt(.05, s), pt(-.18, s - .16), pt(-.42, s - .2)], fill=col, width=int(w * .4), joint='curve')
    d.line([pt(.42, -.06), pt(.56, -.18), pt(.7, -.12)], fill=col, width=int(w * .2)); 
base = [(34, 47, 82), (126, 34, 24), (196, 180, 148), (30, 27, 27)]; ink = [(214, 205, 184), (30, 18, 16), (34, 28, 27), (190, 146, 62)]
for k in range(4):
    im = Image.new('RGB', (W, H), base[k]); d = ImageDraw.Draw(im); c = ink[k]
    if k == 0: dragon(d, W * .5, H * .23, W * .3, c, W * .034); [d.rectangle([0, H * y, W, H * (y + h)], fill=c) for y, h in ((.44, .012), (.465, .03), (.88, .05))]
    if k == 1: d.rectangle([W * .07, H * .02, W * .93, H * .975], outline=c, width=int(W * .025)); dragon(d, W * .5, H * .30, W * .31, c, W * .038); d.ellipse([W * .33, H * .60, W * .67, H * .685], fill=c); d.ellipse([W * .38, H * .6125, W * .62, H * .6725], fill=base[k]); [d.polygon([(W * (.2 + .2 * j), H * .82), (W * (.3 + .2 * j), H * .775), (W * (.4 + .2 * j), H * .82)], fill=c) for j in range(3)]
    if k == 2:
        for j in range(500): a = j / 500 * 5.6 - 1; q = W * .3; t = W * .036 * (1 - j / 560); x, y = W * .5 + math.cos(a) * q, H * .2 + math.sin(a) * q; d.ellipse([x - t, y - t, x + t, y + t], fill=c)
        d.polygon([(W * .2, H * .62), (W * .42, H * .46), (W * .52, H * .53), (W * .64, H * .42), (W * .86, H * .62)], fill=c); d.rectangle([W * .62, H * .7, W * .82, H * .75], fill=(140, 34, 24))
    if k == 3: dragon(d, W * .5, H * .5, W * .32, c, W * .036)
    a = np.asarray(im, float) / 255; yy = np.linspace(0, 1, H)[:, None]; xx = np.linspace(0, 1, W)[None]
    weave = 1 + .05 * np.sin(np.arange(W)[None] * math.pi / 2) * np.sin(np.arange(H)[:, None] * math.pi / 2); st = nz(W, H, 420, k); fade = nz(W, H, 1100, 9 + k)
    a = a * (weave * (.72 + .5 * st))[..., None]; a = a * (1 - .25 * fade[..., None]) + np.array([.42, .38, .32]) * .25 * fade[..., None]; a *= (1 - .35 * np.clip(yy * 1.5 - .7, 0, 1) * (.4 + st))[..., None]
    a *= (1 - .3 * ((xx < .035) | (xx > .965) | (yy < .012)))[..., None]                                                     # sewn hems
    n1, n2 = nz(W, H, 130, 30 + k), nz(W, H, 380, 50 + k); edge = np.minimum((1 - yy) * 4.2 * (.5 + .9 * nz(W, H, 90, 70 + k)), (1 - xx) * .55 + .05 + (1 - yy) * .6)
    strip = np.abs(((xx * 5 + n1 * 1.1) % 1) - .5) * 2; keep = (edge + strip * .12 > .17 + .42 * (1 - n2) * np.clip(yy * 1.7 - .5, 0, 1)) & ((n1 * .6 + n2 * .4) > .235 + .07 * np.clip(yy * 1.6 - .6, 0, 1)); keep |= yy < .04      # torn from the bottom up
    al = Image.fromarray((keep * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.2)); im = Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).convert('RGBA'); im.putalpha(al); out.paste(im, (k * W, 0))
out = out.resize((1024, 1024), Image.LANCZOS); p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../assets/towers/flags.webp'); out.save(p, quality=82, method=6); print(os.path.getsize(p))
bg = Image.new('RGBA', out.size, (120, 140, 160, 255)); bg.alpha_composite(out); bg.save('/tmp/tw/flags.png')
