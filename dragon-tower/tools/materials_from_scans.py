"""Replace one kind by a real scan, with the packing the game expects.
  python3 tools/materials_from_scans.py <kind> <folder with the downloaded pictures> [--dx] [--rot 90] [--keep] [--relief 1.0] [--chroma .9] [--stone]
The folder holds one Poly Haven or ambientCG download (2K jpg or png); the files are found by name:
  colour diff|color|albedo|basecolor   normal nor_gl|nor_dx|normalgl|normaldx|normal   roughness rough   height disp|height (optional)
Normals without gl/dx in their name count as OpenGL; --dx says otherwise. The mean colour is moved to the game's albedo for the kind, --keep leaves it.
--stone adds the crystals of our granite. Afterwards set K.<kind>.size in js/materials.js to the scan's true size in metres
(1024 pixels: stay under 2 m for 500 pixels a metre) and K.<kind>.mean/rough to the printed numbers, and add a line to assets/materials/SOURCES.md.

Poly Haven names that should fit (CC0). TO VERIFY: this machine cannot open polyhaven.com; names marked * were seen as Poly Haven links in npm packages, the others are from memory.
  brick     red_brick*, large_red_bricks* : both have mortar in the picture. Use them on plain walls without `courses`, or cut single bricks out; not on our separate bricks.
  granite   rock_boulder_dry*, rock_face_03*, medieval_blocks_03* (with joints)
  plaster   white_plaster_02*, plastered_wall*, clay_plaster*
  wood      weathered_brown_planks*, dark_wood*, brown_planks_04*
  rooftile  clay_roof_tiles_02* (whole roof with relief), roof_slates_02*
  earth     dirt_floor*, brown_mud_dry*, forrest_ground_01*
  rock      mossy_rock* (in use), rock_face_03*
  leaves    forest_leaves_03*, forest_leaves_02
  metal     ambientCG Metal022* (rusty), Metal060C* (bronze)
"""
import sys, os, re, argparse; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from materials_lib import *
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'materials')
MEAN = dict(brick=(.296, .162, .111), granite=(.292, .279, .249), plaster=(.549, .492, .403), wood=(.181, .127, .089), rooftile=(.142, .15, .161), earth=(.141, .10, .066), rock=(.252, .239, .206), leaves=(.169, .084, .042), metal=(.258, .229, .205))
def find(d, *pats):
    fs = [os.path.join(r, f) for r, _, x in os.walk(d) for f in sorted(x) if f.lower().endswith(('.jpg', '.jpeg', '.png', '.webp'))]
    for p in pats:
        for f in fs:
            if re.search(p, os.path.basename(f).lower()): return f
if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('kind', choices=KINDS); a.add_argument('folder'); a.add_argument('--dx', action='store_true'); a.add_argument('--keep', action='store_true'); a.add_argument('--stone', action='store_true')
    a.add_argument('--rot', type=int, default=0); a.add_argument('--relief', type=float, default=1); a.add_argument('--chroma', type=float, default=.9); a.add_argument('--out', default=OUT); o = a.parse_args()
    c, n, r = find(o.folder, 'diff', 'albedo', 'basecolor', 'color', '_col'), find(o.folder, 'nor_gl', 'normalgl', 'nor_dx', 'normaldx', 'normal', '_nor'), find(o.folder, 'rough')
    if not (c and n and r): sys.exit(f'colour {c}, normal {n}, roughness {r}: something is missing')
    dx = o.dx or bool(re.search('nor_dx|normaldx', n.lower())); print('colour', c, '| normal', n, 'DirectX' if dx else 'OpenGL', '| roughness', r)
    col, h, rough = scan(c, n, r, gl=not dx, disp=find(o.folder, 'disp', 'height'), rot=o.rot // 90)
    if not o.keep: col = grade(col, MEAN[o.kind], 1, o.chroma)
    if o.stone: g = noise(12, 2.4, 3); col = col * (1 + .16 * g)[..., None]; h = h + g * .2
    os.makedirs(o.out, exist_ok=True); pack(o.out, o.kind, np.clip(col, .004, .8), h, rough, relief=o.relief)
    if all(os.path.exists(f'{o.out}/{k}.c.webp') for k in KINDS): sheets(o.out)
    preview(o.out, o.kind, f'/tmp/mat-{o.kind}.png'); print('look at', f'/tmp/mat-{o.kind}.png')
