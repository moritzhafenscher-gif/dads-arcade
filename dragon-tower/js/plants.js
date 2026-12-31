// Everything small that grows or lies close to the hero: grass, moss, ferns, dry flowers, creepers, maple leaves.
// 16 bytes per plant in one texture (made by plants-worker.js, sorted by kind and by metre of the path);
// the vertex shader reads it with the instance number, so a kind costs one draw per level of detail and no buffers.
import * as THREE from 'three';
import * as R from './route.js';
import { SUN_DIR } from './env.js';
import { gust, WIND_DIR, WIND_GLSL } from './wind.js';
import { K, KINDS, SIZE, CELL, CELLS, BOX, TEX_W } from './plants-worker.js';

const TRAIL = 6, LOOSE = 300;
const f = n => { const s = String(n); return /[.e]/.test(s) ? s : s + '.0'; };
const VERT = /* glsl */`
uniform highp usampler2D uPlants; uniform highp int uBase, uEvery; uniform vec4 uReach; /* near start, near end, far end, 1 = last level */
uniform vec3 uEye; uniform float uPx, uLod, uKeep, uTime, uFootY; uniform vec4 uTrail[${TRAIL}]; /* x, z, push, kick */
varying vec3 vA, vB; varying vec4 vLeaf; /* uv, 1 = has a picture, light through */ varying vec2 vShade; varying vec3 vMoss;
#ifdef LOOSE
attribute vec4 aPos, aRot, aCol;
#endif
${WIND_GLSL}
vec3 pP, pN; vec3 gRoot, gN, gT, gB; float gTurn, gSize, gHue, gLight, gRnd, gOpen, gSeed, gDist;
float h1(float n) { return fract(sin(n * 12.9898 + gSeed * 78.233 + gRnd * 37.719) * 43758.5453); }
vec3 ramp4(float h, vec3 a, vec3 b, vec3 c, vec3 d) { h = clamp(h, 0., 1.) * 3.; return h < 1. ? mix(a, b, h) : h < 2. ? mix(b, c, h - 1.) : mix(c, d, h - 2.); }
vec3 maple(float h) { return ramp4(h, vec3(.27, .022, .014), vec3(.46, .085, .018), vec3(.60, .30, .045), vec3(.27, .145, .06)); }
vec2 cell(float cx, float cy, vec2 q) { q = clamp(q, .012, .988); return vec2((cx + q.x) * .25, 1. - (cy + 1. - q.y) * .25); }
/* how strongly the hero has pushed here; dir = away from the hero */
float pushed(vec2 p, float reach, out vec2 dir, out float kick) {
  float best = 0.; dir = vec2(1., 0.); kick = 0.;
  for (int i = 0; i < ${TRAIL}; i++) { vec2 d = p - uTrail[i].xy; float l = length(d), w = smoothstep(reach, reach * .25, l); if (w * uTrail[i].z > best) { best = w * uTrail[i].z; dir = d / max(l, .01); } kick = max(kick, w * uTrail[i].w); }
  return best * step(abs(gRoot.y - uFootY), .7);
}
void frame(vec3 n) { gN = n; gT = n.y > .5 ? normalize(vec3(n.y, -n.x, 0.)) : normalize(vec3(n.z, 0., -n.x)); gB = cross(n, gT); }
bool fetchPlant() {
#ifdef LOOSE
  gRoot = aPos.xyz; gSize = aPos.w; gHue = aCol.x; gLight = aCol.y; gRnd = aCol.z; gSeed = aCol.w; gOpen = 1.; gTurn = 0.; gDist = distance(gRoot, uEye); frame(vec3(0., 1., 0.)); return gSize > 0.;
#else
  int i = (uBase + gl_InstanceID) * uEvery; uvec4 d = texelFetch(uPlants, ivec2(i & ${TEX_W - 1}, i / ${TEX_W}), 0);
  gRoot = vec3(${f(BOX.x)} + float(d.x & 1048575u) * ${f(BOX.w / 1048575)}, ${f(BOX.y)} + float((d.y >> 8) & 262143u) * ${f(BOX.h / 262143)}, ${f(BOX.z)} + float((d.x >> 20) | ((d.y & 255u) << 12)) * ${f(BOX.w / 1048575)});
  gTurn = float(d.z & 255u) * ${f(Math.PI * 2 / 256)}; gSize = float((d.z >> 8) & 255u) * SIZE / 255.; gHue = float((d.z >> 16) & 255u) / 255.; gLight = .62 + .76 * float(d.z >> 24) / 255.;
  vec2 n = vec2(float(d.w & 255u), float((d.w >> 8) & 255u)) / 127.5 - 1.; n *= step(.012, abs(n)); gRnd = float((d.w >> 16) & 255u) / 255.; gOpen = float(d.w >> 24) / 255.;
  frame(normalize(vec3(n.x, sqrt(max(0., 1. - dot(n, n))) + 1e-4, n.y))); gSeed = fract(float(i) * .6180339887);
  if (fract(gSeed * 7.31 + gRnd) > uKeep) return false;
  gDist = distance(gRoot, uEye); float e = gDist / uLod, j = .84 + .16 * gSeed;
  if (e < uReach.x * j || e > uReach.y * j) return false;                                   /* each plant changes its level at its own distance */
  float grow = 1. - smoothstep(uReach.z * .72, uReach.z * (.86 + .14 * gSeed), e);         /* grows out of the ground */
  gSize *= grow; return grow > .02;
#endif
}
/* one blade: q = (side, along). root and lean are chosen from the number of the blade */
void blade(vec2 q, float k, float len, float wide, vec2 spread, float stiff) {
  float a = h1(k + 1.) * 6.2832, bend = (.12 + .75 * h1(k + 2.)) * (1.2 - stiff), c = cos(gTurn), s = -sin(gTurn), u = q.y; vec2 L = vec2(cos(a), sin(a));
  vec2 o = (h1(k + 3.) - .5) * spread.x * vec2(c, s) + (h1(k + 4.) - .5) * spread.y * vec2(-s, c); L = normalize(L + o * 2.5 / max(spread.x, .02));
  float far = smoothstep(3., 11., gDist), keep = 1. - .55 * far; if (h1(k + 9.) > keep) { pP = gRoot; pN = vec3(0., 1., 0.); return; }
  len *= .5 + .5 * h1(k + 5.); vec3 p = vec3(o.x, 0., o.y), tip = vec3(L.x * bend, 1. - .38 * bend * bend, L.y * bend);
  p += len * vec3(tip.x * u * u + L.x * .10 * u, u * (1. - .30 * bend * u * u), tip.z * u * u + L.y * .10 * u);
  float g = gust(gRoot.xz, uTime), ph = h1(k + 6.) * 6.28; vec2 sway = WIND_DIR * g * .30 + vec2(sin(uTime * (6. + 4. * h1(k + 7.)) + ph), cos(uTime * 7.3 + ph)) * .035 * (.4 + g);
  p.xz += sway * len * u * u * (1.15 - stiff * .6); p.y -= dot(sway, sway) * len * u * u * .5;
  vec2 dir; float kick, w = pushed(gRoot.xz + o, .55, dir, kick); p.xz += dir * w * len * u * .95; p.y *= 1. - .72 * w * u;
  vec3 T = normalize(vec3(L.x * (.1 + 2. * bend * u), 1. - .9 * bend * u * u, L.y * (.1 + 2. * bend * u))); vec2 view = normalize(uEye.xz - gRoot.xz + 1e-4);
  vec2 S = normalize(vec2(-L.y, L.x) + (h1(k + 8.) - .5) * .9 * L), F = vec2(-view.y, view.x); S = normalize(S + F * sign(dot(S, F) + 1e-4) * (.35 + .8 * far));    /* never quite edge-on */
  float px = gDist * uPx, w0 = wide * (.7 + .6 * h1(k + 10.)) / keep * (1. - .15 * u) * (1. - pow(u, 2.5)) ; w0 = max(w0, px * (u > .99 ? .12 : .55));   /* never thinner than a pixel */
  pP = gRoot + p + vec3(S.x, 0., S.y) * q.x * w0; pN = normalize(cross(vec3(S.x, 0., S.y), T)); if (dot(pN.xz, view) < 0.) pN = -pN;
  pN = normalize(pN + vec3(S.x, 0., S.y) * q.x * .55 + vec3(0., .55, 0.)); vShade = vec2(mix(.26, 1.08, pow(u, .7)), u);
}
/* a leaf: q in -1..1, flat in the plane of X (across), Y (base to tip), Z (up); dried leaves are cups and rolls */
void leaf(vec2 q, vec3 c, vec3 X, vec3 Y, vec3 Z, float r, float curl, float k) {
  float a = curl * (.35 + h1(k + 21.)), b = curl * (h1(k + 22.) * 1.3 - .25), t = curl * (h1(k + 23.) - .5) * 1.4, z = a * q.x * q.x + b * q.y * q.y + t * q.x * q.y; vec2 dz = vec2(2. * a * q.x + t * q.y, 2. * b * q.y + t * q.x);
  float fold = .16 * curl; z += fold * abs(q.x); dz.x += fold * sign(q.x);
  vec2 sq = q * (1. - .22 * abs(vec2(a, b)) * q * q); pP = c + r * (X * sq.x + Y * sq.y + Z * z); pN = normalize(Z - X * dz.x - Y * dz.y);
}
void plant() {
  pP = vec3(0.); pN = vec3(0., 1., 0.); vA = vB = vec3(.2); vLeaf = vec4(0.); vShade = vec2(1.); vMoss = vec3(0.);
  if (!fetchPlant()) return; vec2 q = position.xy; float k = position.z;
#if KIND == ${K.GRASS} || KIND == ${K.TALL}
  bool tall = KIND == ${K.TALL}; vec3 c = ramp4(gHue + (h1(k + 30.) - .5) * .5, vec3(.075, .115, .022), vec3(.16, .175, .045), vec3(.38, .29, .12), vec3(.50, .41, .23)) * gLight;
  vA = c; vB = mix(c * vec3(1.15, .95, .7), vec3(.52, .40, .22) * gLight, .55); 
  if (k < 50.) { blade(vec2(q.x, q.y), k, gSize * (tall ? 1.05 : 1.), tall ? .0024 : .0019, tall ? vec2(.17, .13) : vec2(.13, .035), tall ? .45 : .2); vLeaf = vec4(0., 0., 0., .85); vA = mix(vA, vB, .5 * q.y * q.y); }
  else { /* card */
    float a = gTurn + (k - 50.) * 1.9 + .4; vec2 D = vec2(cos(a), sin(a)); float wd = gSize * (tall ? .62 : .8), ht = gSize * 1.12, n = floor(gSeed * 3.999), g = gust(gRoot.xz, uTime); vec2 cc = tall ? (n < 1. ? vec2(3., 2.) : n < 2. ? vec2(2., 3.) : vec2(n - 2., 3.)) : vec2(n > 1.5 ? 3. : n, 3.);
    if (uReach.x < .5) cc = vec2(gSeed < .5 ? 3. : 2., gSeed < .5 ? 2. : 3.);
    vec2 dir; float kick, w = pushed(gRoot.xz, .6, dir, kick); vec2 sway = (WIND_DIR * g * .26 + .02 * sin(uTime * 6. + gSeed * 40.)) * ht * q.y * q.y + dir * w * ht * q.y * .9;
    pP = gRoot + vec3(D.x * q.x * wd + sway.x, ht * q.y * (1. - .6 * w) - .01, D.y * q.x * wd + sway.y); pN = normalize(vec3(-D.y * .5 + D.x * q.x * .5, .8, D.x * .5 + D.y * q.x * .5));
    vB = mix(c, vB, .7); vLeaf = vec4(cell(cc.x, cc.y, vec2(q.x * .5 + .5, q.y)), 1., .42); vShade = vec2(mix(.42, 1.02, q.y), q.y); }
#elif KIND == ${K.MOSS}
  float r2 = min(1., dot(q, q)), H = gSize * (.06 + .34 * gOpen * gOpen), dome = sqrt(max(0., 1. - r2 * .97)); vec3 D = gT * cos(gTurn) + gB * sin(gTurn), E = cross(gN, D); float across = mix(.42, .7, h1(1.));
  float bump = .75 + .5 * h1(floor(atan(q.y, q.x) * 1.3 + 9.)); pP = gRoot + gN * (H * dome * bump - .004 + k * (.0014 + .0022 * gOpen)) + D * q.x * gSize + E * q.y * gSize * across;
  pN = normalize(gN * (.35 + dome) + (D * q.x + E * q.y / across) * (H / gSize) * 2.2); vMoss = vec3(vec2(q.x, q.y * across) * gSize, k + step(1., uReach.x) * 10.); vShade = vec2(.55 + .12 * k, r2);
  vA = ramp4(gHue, vec3(.040, .062, .016), vec3(.078, .105, .026), vec3(.135, .150, .040), vec3(.18, .155, .055)) * gLight; vB = vA * vec3(1.8, 1.6, 1.2); vLeaf = vec4(q, 2., .25);
#elif KIND == ${K.FERN}
  float a = gTurn + k * 2.399 + h1(k) * .5, len = gSize * (.6 + .4 * h1(k + 1.)), u = q.y, ar = .55 + .5 * h1(k + 2.), g = gust(gRoot.xz, uTime); vec2 L = vec2(cos(a), sin(a)); vec3 S = vec3(-L.y, 0., L.x);
  float rise = 1.25 - .35 * ar; vec3 T = normalize(vec3(L.x * (.45 + ar * u), rise - 2.1 * ar * u, L.y * (.45 + ar * u)));
  pP = gRoot + len * vec3(L.x * (.45 * u + .5 * ar * u * u), rise * u - 1.05 * ar * u * u, L.y * (.45 * u + .5 * ar * u * u)); vec3 N = normalize(cross(S, T)); N *= sign(N.y + 1e-4);
  pP += S * q.x * len * .245 - N * abs(q.x) * len * .055 * u; pP.xz += (WIND_DIR * g * .10 + .02 * sin(uTime * 5. + a * 3.)) * len * u * u; vec2 dir; float kick, w = pushed(gRoot.xz, .6, dir, kick); pP.xz += dir * w * len * u * .6; pP.y -= w * len * u * .5;
  pN = normalize(N + S * q.x * .35); float old = clamp(gHue + (h1(k + 3.) - .5) * .7, 0., 1.); vA = ramp4(old, vec3(.050, .095, .018), vec3(.10, .135, .025), vec3(.34, .24, .05), vec3(.30, .155, .055)) * gLight; vB = mix(vA, vec3(.40, .22, .07) * gLight, .55);
  vLeaf = vec4(clamp(u, .004, .996) * .5, 1. - (2. + clamp(q.x * .5 + .5, .004, .996)) * .25, 1., .8); vShade = vec2(mix(.4, 1.1, u), u);
#elif KIND == ${K.FLOWER}
  float s = mod(k, 10.); bool aster = gHue < .58; float len = gSize * (.62 + .38 * h1(s + 5.)), stiff = .75;
  if (k < 10.) { blade(q, s, len, .0011, vec2(.10, .08), stiff); vA = vB = (aster ? vec3(.10, .12, .035) : vec3(.20, .13, .065)) * gLight; vLeaf = vec4(0., 0., 0., .4); }
  else { blade(vec2(0., 1.), s, len, .001, vec2(.10, .08), stiff); vec3 c = pP; if (gDist > 1e4 || pP == gRoot) { pP = gRoot; return; }
    if (aster) { float a = h1(s + 40.) * 6.28, r = (.011 + .008 * h1(s + 41.)) * max(1., gDist * uPx / .004); vec3 Z = normalize(vec3(cos(a) * .7, 1., sin(a) * .7)), X = normalize(cross(Z, vec3(.3, 0., .95))), Y = cross(Z, X); pP = c + r * (X * q.x + Y * q.y - Z * .25 * (1. - dot(q, q))); pN = Z;
      vA = mix(vec3(.58, .50, .66), vec3(.70, .66, .64), h1(s + 42.)) * min(gLight, 1.); vB = vec3(.50, .27, .03); vLeaf = vec4(cell(3., 1., q * .5 + .5), 1., .6); }
    else { vec2 v = normalize(uEye.xz - gRoot.xz); float r = .024 + .026 * h1(s + 41.); pP = c + r * vec3(-v.y * q.x, q.y + .3, v.x * q.x); pN = normalize(vec3(v.x, .8, v.y)); vA = vec3(.21, .13, .06) * gLight; vB = vec3(.36, .25, .13) * gLight; vLeaf = vec4(cell(2., 2., q * .5 + .5), 1., .5); }
    vShade = vec2(1.1, 1.); }
#elif KIND == ${K.CREEPER}
  vec3 D = gT * cos(gTurn) + gB * sin(gTurn), E = cross(gN, D); bool wall = gN.y < .5;
  if (k < .5) { float w = max(.0016 + .0012 * h1(3.), gDist * uPx * .5); pP = gRoot + D * (q.y - .1) * .062 + E * (q.x * w + sin(q.y * 3.14) * .006 * (h1(2.) - .5)) + gN * .004; pN = normalize(gN + E * q.x * .8); vA = vB = vec3(.12, .065, .035) * gLight; vShade = vec2(.8, 0.); }
  else { float side = mod(k, 2.) * 2. - 1.; vec3 dn = wall ? vec3(0., -1., 0.) : D, Y = normalize(dn * (1. + .5 * gRnd) + (h1(k + 1.) - .5) * 1.9 * (wall ? cross(gN, dn) : E) + E * side * .35), c = gRoot + D * (h1(k + 2.) * .06) + E * side * (.012 + .03 * h1(k + 3.)) + gN * (wall ? .012 + .026 * h1(k + 4.) : .002 + .009 * h1(k + 4.));
    float g = gust(gRoot.xz, uTime), r = gSize * (.38 + .3 * h1(k + 5.)) * (uReach.x > 0. ? 1.35 : 1.), fl = (.12 + .10 * h1(k + 6.)) + g * .16 * sin(uTime * (7. + 5. * h1(k + 7.)) + h1(k + 8.) * 6.28); if (!wall) fl *= .25; vec3 Z = normalize(gN + Y * fl * 1.6 + (wall ? 1. : .4) * E * (h1(k + 9.) - .5) * .7), X = normalize(cross(Y, Z)); Y = cross(Z, X);
    leaf(q, c + Y * r * .8, X, Y, Z, r, wall ? .28 : .07, k); float hue = gHue + (h1(k + 10.) - .5) * .45; vA = ramp4(hue, vec3(.085, .115, .022), vec3(.42, .17, .025), vec3(.44, .055, .018), vec3(.21, .018, .016)) * gLight; vB = mix(vA, vec3(.24, .025, .015), .6);
    vLeaf = vec4(cell(step(.5, h1(k + 11.)), 1., q * .5 + .5), 1., .8); vShade = vec2(.55 + .5 * h1(k + 4.), 1.); }
#else /* fallen leaves: one (LEAF) or a handful (LITTER) */
  float cs, sn, r, hue = gHue, curl = .16 + .55 * h1(k + 50.) * h1(k + 51.); vec3 c = gRoot, Z = gN, X, Y;
  #if KIND == ${K.LITTER}
    float a = k * 2.399 + gTurn, d = sqrt((k + .35) / 7.) * gSize * .52; r = mix(.036, .052, smoothstep(.2, .5, gSize)) * (.7 + .5 * h1(k + 1.)) * (uReach.x > 0. ? 1.45 : 1.) * min(1., gSize * 12.); hue += (h1(k + 2.) - .5) * .5;
    c += gT * cos(a) * d + gB * sin(a) * d + gN * (h1(k + 3.) * .012); Z = normalize(gN + gT * (h1(k + 4.) - .5) * .9 + gB * (h1(k + 5.) - .5) * .9); a = h1(k + 6.) * 6.28; cs = cos(a); sn = sin(a); gRnd = h1(k + 7.);
  #else
    r = gSize * .5; cs = cos(gTurn); sn = sin(gTurn);
  #endif
  #ifdef LOOSE
    Y = vec3(0., 0., -1.); X = vec3(1., 0., 0.); X += 2. * cross(aRot.xyz, cross(aRot.xyz, X) + aRot.w * X); Y += 2. * cross(aRot.xyz, cross(aRot.xyz, Y) + aRot.w * Y); Z = cross(X, Y); curl = .25 + .4 * gRnd;
  #else
    vec2 dir; float kick, w = pushed(c.xz, .75, dir, kick); kick *= step(abs(gRoot.y - uFootY), .5) * step(h1(k + 60.), .55); float ph = h1(k + 61.) * 6.28, wob = sin(uTime * 13. + ph);
    c.xz += dir * kick * .10; c.y += kick * (.03 + .12 * abs(wob) * h1(k + 62.)); Z = normalize(Z + vec3(dir.x, 0., dir.y) * kick * wob * 1.2 + vec3(WIND_DIR.x, 0., WIND_DIR.y) * .10 * smoothstep(.6, 1., gust(c.xz, uTime)) * sin(uTime * 17. + ph)); frame(Z);
    Y = gT * cs + gB * sn; X = cross(Y, Z);
  #endif
  c += vec3(0., 1., 0.) * r * (.10 + .5 * (1. - Z.y)); leaf(q, c, X, Y, Z, r, curl, k + 3.); bool oval = gRnd > .9; float n = floor(fract(gRnd * 17.3 + gSeed) * 3.999);
  vA = maple(hue) * gLight; vB = mix(vA * vec3(.75, .45, .5), vec3(.20, .10, .045) * gLight, .35 + .5 * h1(k + 8.)); if (h1(k + 9.) > .72) { vA = mix(vA, vec3(.45, .30, .17) * gLight, .45); vB = mix(vB, vA, .5); } /* pale underside */
  if (oval) { vA = vec3(.46, .30, .06) * gLight; vB = vec3(.27, .15, .05) * gLight; }
  vLeaf = vec4(oval ? cell(2., 1., q * .5 + .5) : cell(n, 0., q * .5 + .5), 1., .8); vShade = vec2(mix(.30, 1.08, gOpen), 1.);
  #if KIND == 6
    vShade.x *= .58 + .55 * h1(k + 3.); /* the lower ones of a handful are darker */
  #endif
#endif
}
void main() { plant();`;

const PICTURE = /* glsl */`
uniform sampler2D uAtlas; varying vec3 vA, vB; varying vec4 vLeaf; varying vec2 vShade; varying vec3 vMoss;
float mh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mn(vec2 p) { vec2 i = floor(p), u = p - i; u = u * u * (3. - 2. * u); return mix(mix(mh(i), mh(i + vec2(1, 0)), u.x), mix(mh(i + vec2(0, 1)), mh(i + 1.), u.x), u.y); }
vec4 picture() {
#if KIND == ${K.MOSS}
  /* tiny upright shoots in shells: each layer keeps fewer and thinner points; the rim is ragged */
  float layer = mod(vMoss.z, 10.); vec2 p = vMoss.xy; float far = step(9.5, vMoss.z), rim = length(vLeaf.xy) + (mn(p * 260.) - .5) * .42 + (mn(p * 90.) - .5) * .3; if (rim > .93) discard;
  float t = layer / 4., cut = .30 + .52 * t; vec2 g = p * 700.; float fine = clamp(1.6 - length(fwidth(g)) * 1.5, 0., 1.);
  if (far < .5 && layer > .5) { vec2 c = floor(g); float star = 1. - length(fract(g) - .5 - (vec2(mh(c), mh(c + 7.)) - .5) * .7) * (1.25 + .7 * t) - .25 * mh(c + 3.), soft = mn(p * 330.) * .65 + mn(p * 800.) * .35; if (mix(soft, star, fine * .7) < cut * (.72 + .5 * rim)) discard; }
  float tone = mn(p * 130.) * .6 + mn(p * 45.) * .5; return vec4(mix(.45, 1.25, max(t, far * .6)) * (.6 + .75 * tone), clamp(t * t * .8 + tone * .35 - .2, 0., 1.), .5, 1.);
#else
  if (vLeaf.z < .5) return vec4(1., 0., .5, 1.);
  vec4 c = texture2D(uAtlas, vLeaf.xy); vec2 dx = dFdx(vLeaf.xy) * 1024., dy = dFdy(vLeaf.xy) * 1024.; float mip = max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy))));
  float cut = .5;
#if KIND == 3
  cut = mix(.5, fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), clamp(mip - .8, 0., 1.)) + .02;   /* far fronds stay lacy instead of closing to a slab */
#else
  c.a *= 1. + mip * .32;
#endif
  if (c.a < cut) discard; return c;       /* small mips would lose their cover without the factor */
#endif
}`;
const LIGHT = /* glsl */`
vec3 gThrough;
void RE_Direct_Plant(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight r) {
  RE_Direct_Physical(l, p, n, v, cn, m, r);          /* plus the sun that comes through from behind */
  float back = max(0., -dot(n, l.direction)), look = pow(max(0., dot(-v, l.direction)), 5.); r.directDiffuse += l.color * RECIPROCAL_PI * gThrough * (.25 + back * .75) * (.75 + 1.1 * look);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Plant
`;
function patch(m, uniforms, depth) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('void main() {', VERT).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = pN;').replace('#include <begin_vertex>', 'vec3 transformed = pP;');
    if (depth) { s.fragmentShader = s.fragmentShader.replace('void main() {', PICTURE + '\nvoid main() { picture();'); return; }
    s.fragmentShader = s.fragmentShader.replace('void main() {', PICTURE + '\nvoid main() {').replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LIGHT)
      .replace('#include <map_fragment>', `vec4 pic = picture(); diffuseColor.rgb = mix(vA, vB, pic.g) * pic.r * 1.18 * vShade.x;`)
      .replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal); vec3 vv = normalize(vViewPosition); if (dot(normal, vv) < 0.) normal = -normal;
        #if KIND == ${K.LEAF} || KIND == ${K.LITTER} || KIND == ${K.CREEPER} || KIND == ${K.FERN}
        if (vLeaf.z > .5) { vec3 dp = dFdx(-vViewPosition), dq = dFdy(-vViewPosition); vec3 r1 = cross(dq, normal), r2 = cross(normal, dp); float det = dot(dp, r1), fade = clamp(1.4 - length(fwidth(vLeaf.xy)) * 260., 0., 1.); normal = normalize(abs(det) * normal - sign(det) * (dFdx(pic.b) * r1 + dFdy(pic.b) * r2) * .0035 * fade + 1e-12); }
        #endif
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\ngThrough = diffuseColor.rgb * vLeaf.w * vec3(1.25, 1.12, .75);`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= mix(.55, 1., clamp(vShade.x, 0., 1.)); reflectedLight.indirectSpecular *= .5 * clamp(vShade.x, 0., 1.);`);
  };
  return m;
}
// soft dark places under leaves and tufts: things this small are lost in the shadow maps, and without it they float
const SHADE_V = VERT.replace('void main() { plant();', `varying float vDark;
void main() { vec3 p = vec3(0.); vDark = 0.; vLeaf = vec4(0.); if (fetchPlant()) { vec2 q = position.xy; vDark = smoothstep(uReach.y * .8, uReach.y * .55, gDist / uLod); vec2 away = -uSun;
#if KIND == ${K.LEAF}
  float c = cos(gTurn), s = sin(gTurn), r = gSize * .56; frame(gN); p = gRoot + r * (cross(gT * c + gB * s, gN) * q.x + (gT * c + gB * s) * q.y) + vec3(away.x, 0., away.y) * gSize * .16; p.y = gRoot.y + .0015; float n = floor(fract(gRnd * 17.3 + gSeed) * 3.999); vLeaf = vec4(gRnd > .9 ? cell(2., 1., q * .5 + .5) : cell(n, 0., q * .5 + .5), 1., 0.); vDark *= .62;
#else
  float c = cos(gTurn), s = -sin(gTurn); vec2 sz = KIND == ${K.MOSS} ? vec2(1.25, .85) * gSize : vec2(.11, .05) + gSize * .12; p = gRoot + vec3(vec2(c, s) * q.x * sz.x + vec2(-s, c) * q.y * sz.y, 0.).xzy + vec3(away.x, 0., away.y) * .02; p.y = gRoot.y + ${'(KIND == ' + K.MOSS + ' ? .002 : .014)'}; vLeaf = vec4(q, 0., 0.); vDark *= .5;
#endif
  } gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`).replace('uniform vec3 uEye;', 'uniform vec3 uEye; uniform vec2 uSun;');
const SHADE_F = `uniform sampler2D uAtlas; varying vec4 vLeaf; varying float vDark;
void main() { float a = vLeaf.z > .5 ? smoothstep(.02, .75, textureBias(uAtlas, vLeaf.xy)) : smoothstep(1., .15, length(vLeaf.xy)); gl_FragColor = vec4(vec3(1. - a * vDark), 1.); }`.replace('textureBias(uAtlas, vLeaf.xy)', 'texture2D(uAtlas, vLeaf.xy, 3.2).a');

// --- shapes: position = (across, along, number of the part) -------------------------------------------------
function shape(parts) {
  const p = [], ix = []; for (const { cols, rows, k, x0 = -1, y0 = 0, tip } of parts) { const b = p.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { if (tip && j === rows) { if (!i) p.push(0, 1, k); } else p.push(x0 + (1 - x0) * i / cols, y0 + (1 - y0) * j / rows, k); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = b + j * (cols + 1) + i, c = a + cols + 1; if (tip && j === rows - 1) ix.push(a, a + 1, c); else ix.push(a, a + 1, c, a + 1, c + 1, c); } }
  return geo(p, ix);
}
function geo(p, ix) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length), 3)); /* unused, but three shades flat without it */ g.setIndex(ix); g.instanceCount = 0; return g; }
const many = (n, o, from = 0) => Array.from({ length: n }, (_, i) => ({ ...o, k: from + i }));
function discs(rings, seg, shells) { const p = [], ix = []; for (let l = 0; l < shells; l++) { const b = p.length / 3; p.push(0, 0, l); for (let j = 1; j <= rings; j++) for (let i = 0; i < seg; i++) { const a = i / seg * 6.28318, r = (j / rings) ** .8; p.push(Math.cos(a) * r, Math.sin(a) * r, l); }
  for (let i = 0; i < seg; i++) { const n = (i + 1) % seg; ix.push(b, b + 1 + i, b + 1 + n); for (let j = 1; j < rings; j++) { const u = b + 1 + (j - 1) * seg, v = u + seg; ix.push(u + i, v + i, v + n, u + i, v + n, u + n); } } } return geo(p, ix); }
const card = { cols: 1, rows: 2 }, LEVELS = [ // kind, shape, from metre, to metre, casts a shadow
  [K.GRASS, () => shape(many(9, { cols: 1, rows: 3, tip: 1 })), 0, 9, 1], [K.GRASS, () => shape(many(2, card, 50)), 9, 34, 0],
  [K.TALL, () => shape([...many(16, { cols: 1, rows: 3, tip: 1 }), { ...card, k: 50 }]), 0, 12, 1], [K.TALL, () => shape(many(2, card, 50)), 12, 75, 0],
  [K.MOSS, () => discs(2, 9, 5), 0, 5.5, 0], [K.MOSS, () => discs(1, 8, 1), 5.5, 26, 0],
  [K.FERN, () => shape(many(8, { cols: 2, rows: 5 })), 0, 12, 1], [K.FERN, () => shape(many(6, { cols: 1, rows: 3 })), 12, 48, 0],
  [K.FLOWER, () => shape([...many(6, { cols: 1, rows: 3, tip: 1 }), ...many(6, { cols: 1, rows: 1, y0: -1 }, 10)]), 0, 26, 0],
  [K.CREEPER, () => shape([{ cols: 1, rows: 2, k: 0 }, ...many(3, { cols: 2, rows: 2, y0: -1 }, 1)]), 0, 9, 1], [K.CREEPER, () => shape(many(2, { cols: 1, rows: 1, y0: -1 }, 1)), 9, 50, 0],
  [K.LITTER, () => shape(many(7, { cols: 2, rows: 2, y0: -1 })), 0, 9, 0], [K.LITTER, () => shape(many(5, { cols: 1, rows: 1, y0: -1 })), 9, 60, 0],
  [K.LEAF, () => shape([{ cols: 4, rows: 4, y0: -1, k: 0 }]), 0, 8, 0], [K.LEAF, () => shape([{ cols: 1, rows: 1, y0: -1, k: 0 }]), 8, 36, 0] ];
const SHADES = [[K.LEAF, 9], [K.GRASS, 9], [K.MOSS, 6]];

export async function createPlants(ctx) {
  const object3D = new THREE.Group(); object3D.name = 'plants'; const say = v => ctx.progress && ctx.progress('plants', v);
  // --- data ---
  const worker = new Worker(new URL('./plants-worker.js', import.meta.url), { type: 'module' });
  const made = new Promise((ok, no) => { worker.onmessage = e => { if (e.data.progress) return say(e.data.progress * .9); worker.terminate(); e.data.error ? no(new Error('plants: ' + e.data.error)) : ok(e.data); }; worker.onerror = e => no(new Error('plants worker: ' + e.message)); });
  worker.postMessage({ sun: SUN_DIR.toArray() });
  const [data, atlas] = await Promise.all([made, new THREE.TextureLoader().loadAsync(new URL('../assets/plants/atlas.webp', import.meta.url).href)]);
  atlas.anisotropy = 4; atlas.colorSpace = THREE.NoColorSpace; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter;
  const tex = new THREE.DataTexture(data.data, TEX_W, data.rows, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); tex.internalFormat = 'RGBA32UI'; tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; tex.onUpdate = () => { tex.image.data = null; }; // the card has it now
  const trail = Array.from({ length: TRAIL }, () => new THREE.Vector4(0, 1e6, 0, 0)), U = { uPlants: { value: tex }, uAtlas: { value: atlas }, uEye: { value: new THREE.Vector3() }, uPx: { value: .001 }, uLod: { value: 1 }, uKeep: { value: 1 }, uEvery: { value: 1 }, uTime: { value: 0 }, uFootY: { value: 0 }, uTrail: { value: trail }, uSun: { value: new THREE.Vector2(SUN_DIR.x, SUN_DIR.z).normalize() } };
  // --- one mesh per kind and level ---
  const rough = [.62, .66, .96, .7, .8, .58, .66, .62], levels = [];
  function add(kind, g, from, to, mat, extra) { const u = { ...U, uBase: { value: 0 }, uReach: { value: new THREE.Vector4(from, to, LEVELS.reduce((a, l) => l[0] === kind ? Math.max(a, l[3]) : a, 0), 0) } }, m = new THREE.Mesh(g, mat(u)); m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.name = 'plants-' + Object.keys(K)[kind].toLowerCase() + (extra || (from ? '-far' : '-near')); object3D.add(m); levels.push({ kind, from, to, u, m, shade: extra === '-shade', tri: g.index.count / 3 }); return m; }
  const defs = (k, more) => ({ KIND: k, SIZE: f(SIZE[k]), ...more }), standard = (k, more) => u => patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: rough[k], defines: { STANDARD: '', ...defs(k, more) } }), u), depth = (k, u) => { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.defines = defs(k); return patch(m, u, true); };
  for (const [k, make, from, to, cast] of LEVELS) { const m = add(k, make(), from, to, standard(k)); if (cast) { m.castShadow = true; m.frustumCulled = true; m.intersectsFrustum = fr => !(fr.sunCascade >= (k === K.TALL ? 2 : 1)); /* only in the near shadow maps, see limitShadow in env.js */ m.customDepthMaterial = depth(k, levels.at(-1).u); } }
  for (const [k, to] of SHADES) { const m = add(k, shape([{ cols: 1, rows: 1, y0: -1, k: 0 }]), 0, to, u => new THREE.ShaderMaterial({ vertexShader: SHADE_V, fragmentShader: SHADE_F, uniforms: u, defines: defs(k), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), '-shade'); m.receiveShadow = false; m.renderOrder = -1; }

  // --- loose leaves: a small simulation around the hero -------------------------------------------------------
  const N = LOOSE, px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N), vx = new Float32Array(N), vy = new Float32Array(N), vz = new Float32Array(N), floor = new Float32Array(N), wx = new Float32Array(N), wy = new Float32Array(N), wz = new Float32Array(N), age = new Float32Array(N), rest = new Uint8Array(N), size = new Float32Array(N), Q = new Float32Array(N * 4), rnd = R.rng(4242), L = {}, A = {};
  const lg = shape([{ cols: 3, rows: 3, y0: -1, k: 0 }]), dyn = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); if (n !== 'aCol') a.setUsage(THREE.DynamicDrawUsage); lg.setAttribute(n, a); return a; }, aPos = dyn('aPos'), aRot = dyn('aRot'), aCol = dyn('aCol'); lg.instanceCount = N;
  for (let i = 0; i < N; i++) { px[i] = 1e6; size[i] = .05 + rnd() * .035; aCol.setXYZW(i, rnd() * .85, .75 + rnd() * .5, rnd(), rnd()); const a = rnd() * 6.283; Q[i * 4 + 1] = Math.sin(a / 2); Q[i * 4 + 3] = Math.cos(a / 2); }
  const loose = new THREE.Mesh(lg, standard(K.LEAF, { LOOSE: 1 })({ ...U, uBase: { value: 0 }, uReach: { value: new THREE.Vector4(0, 1e3, 1e3, 0) } })); loose.frustumCulled = false; loose.matrixAutoUpdate = false; loose.receiveShadow = true; loose.name = 'plants-loose'; object3D.add(loose);
  const old = new THREE.Vector3(1e6, 0, 0), hv = new THREE.Vector3(), eye = U.uEye.value, sphere = new THREE.Sphere(), frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), view = new THREE.Vector2(), puff = { x: 0, y: 0, z: 0, f: 0 };
  let head = 1, tick = 0, lod = 1, cpu = 0;
  function settle(i) { const p = R.locate(px[i], pz[i], 24, L); floor[i] = p ? L.y : -1e3; return p; }
  function spawn(i, P, s, first) { // out of the air or lying on the path ahead
    const air = rnd() < .16, ss = Math.min(R.LENGTH - 1, Math.max(.3, s + (first ? rnd() * 16 - 7 : 3.5 + rnd() * 5) * (rnd() < .2 ? -1 : 1))), hw = R.halfWidth(ss), t = (rnd() < .5 ? Math.sign(rnd() - .5) * (1 - rnd() ** 2 * .5) : rnd() * 2 - 1) * (Math.min(hw, 5.5) - .08); R.at(ss, t, A);
    const inside = A.y < P.y - 5 || R.pieceAt(ss).kind === 'tower'; px[i] = A.x; pz[i] = A.z; floor[i] = A.y; py[i] = A.y + (air && !inside ? 2.5 + rnd() * 3 : .006); rest[i] = air && !inside ? 0 : 1; vx[i] = vy[i] = vz[i] = age[i] = 0; wx[i] = rnd() * 6 - 3; wy[i] = rnd() * 4 - 2; wz[i] = rnd() * 6 - 3;
  }
  function turn(i, x, y, z, a) { const o = i * 4, l = Math.hypot(x, y, z) || 1, s = Math.sin(a / 2) / l, c = Math.cos(a / 2), ax = x * s, ay = y * s, az = z * s, bx = Q[o], by = Q[o + 1], bz = Q[o + 2], bw = Q[o + 3]; Q[o] = c * bx + ax * bw + ay * bz - az * by; Q[o + 1] = c * by - ax * bz + ay * bw + az * bx; Q[o + 2] = c * bz + ax * by - ay * bx + az * bw; Q[o + 3] = c * bw - ax * bx - ay * by - az * bz; const n = 1 / Math.hypot(Q[o], Q[o + 1], Q[o + 2], Q[o + 3]); Q[o] *= n; Q[o + 1] *= n; Q[o + 2] *= n; Q[o + 3] *= n; }
  let next = 0, lx = 1e6, lz = 0;
  /** n leaves leave the ground at a place: they are taken from those that lie farthest away */
  function kick(n, x, z, y, r, s, up) {
    for (let tries = 0; n > 0 && tries < 60; tries++) { const i = next = (next + 1) % N; if (!rest[i] || Math.hypot(px[i] - x, pz[i] - z) < 3.2) continue;
      const a = rnd() * 6.283, d = r * Math.sqrt(rnd()); px[i] = x + Math.cos(a) * d; pz[i] = z + Math.sin(a) * d; if (!settle(i) || !L.on || Math.abs(floor[i] - y) > .8) { px[i] = 1e6; continue; }
      py[i] = floor[i] + .01; rest[i] = 0; age[i] = .35; vx[i] = hv.x * .3 + Math.cos(a) * up * .8; vz[i] = hv.z * .3 + Math.sin(a) * up * .8; vy[i] = up * (.7 + rnd()); wx[i] = rnd() * 12 - 6; wy[i] = rnd() * 6 - 3; wz[i] = rnd() * 12 - 6; n--; }
  }
  function blow(dt, P, s, time) {
    const sp = Math.hypot(hv.x, hv.z); if (sp > 1.9 && Math.hypot(P.x - lx, P.z - lz) > .4) { lx = P.x; lz = P.z; const e = R.locate(P.x, P.z, 24, L) ? L.hw - Math.abs(L.t) : 9; if (e < 9 && L.y > P.y - .3) kick(e < 1 ? 5 : 1 + (rnd() < .5), P.x, P.z, P.y, .45, s, Math.min(1.7, sp * .34)); }
    const pos = aPos.array, G = gust(P.x, P.z, time), first = !(tick & 0x7ffffffe);
    for (let i = 0; i < N; i++) {
      let dx = px[i] - P.x, dy = py[i] - P.y, dz = pz[i] - P.z, d = Math.hypot(dx, dz); if (d > 9.5 || dy < -6 || first) { spawn(i, P, s, first || d > 60); dx = px[i] - P.x; dz = pz[i] - P.z; dy = py[i] - P.y; d = Math.hypot(dx, dz); }
      age[i] += dt; const over = py[i] - floor[i];
      // the air at this leaf: gust, wake of the hero (drags along, spins behind the heels, lifts), blast of a blow
      const low = Math.min(1, .25 + over * .6), g = G * 1.7 * low; let ax = WIND_DIR[0] * g, az = WIND_DIR[1] * g, ay = Math.sin(time * 1.3 + i) * .25 * G;
      const near = Math.max(0, 1 - d / 1.25) * (dy < 2 ? 1 : 0); if (near > 0 && sp > .6) { const k = near * Math.min(1.3, sp / 3.6); ax += hv.x * .62 * k - dz / (d + .1) * k * 2.2 * (i & 1 ? 1 : -1) + dx / (d + .1) * k; az += hv.z * .62 * k + dx / (d + .1) * k * 2.2 * (i & 1 ? 1 : -1) + dz / (d + .1) * k; ay += k * (2.6 - over * 1.5); }
      if (puff.f > .01) { const bx = px[i] - puff.x, bz = pz[i] - puff.z, l = Math.hypot(bx, bz), k = puff.f * Math.max(0, 1 - l / 2.4) * 5; if (k > 0 && Math.abs(py[i] - puff.y) < 2.5) { ax += bx / (l + .1) * k - bz / (l + .1) * k * .5; az += bz / (l + .1) * k + bx / (l + .1) * k * .5; ay += k * .8; } }
      const a = Math.hypot(ax, ay, az);
      if (rest[i]) { if (a > 1.15 + (i % 7) * .16 && (near > 0 || puff.f > .01 || G > .8 && (i & 3) === 0)) { rest[i] = 0; vy[i] += .5 + .8 * near; wx[i] = (i % 5 - 2) * 3; wz[i] = (i % 3 - 1) * 5; wy[i] = 3; } }
      else {
        const k = 1 - Math.exp(-dt * 4.2), fl = Math.sin(time * (3 + i % 5 * .5) + i * 1.7); vx[i] += (ax + fl * .45 - vx[i]) * k; vz[i] += (az + Math.cos(time * 2.7 + i * 2.1) * .45 - vz[i]) * k; vy[i] += (ay - 1.05 - .35 * fl - vy[i]) * k;
        px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt; if ((i + tick & 3) === 0 && settle(i) && !L.on && Math.abs(L.t) < L.hw + R.PARAPET_W && py[i] < R.rampY(L.s) + R.PARAPET_H) { vx[i] *= -.3; vz[i] *= -.3; px[i] += vx[i] * dt * 5; pz[i] += vz[i] * dt * 5; } // the parapet stops it
        turn(i, wx[i], wy[i], wz[i], Math.hypot(wx[i], wy[i], wz[i]) * dt * (.6 + a * .35));
        if (py[i] < floor[i] + .006) { py[i] = floor[i] + .006; if (a < 1.3) { rest[i] = 1; vx[i] = vy[i] = vz[i] = 0; } else vy[i] = .35 * a * rnd(); }
        if (rest[i] || over < .06) { const o = i * 4; Q[o] *= .5; Q[o + 2] *= .5; turn(i, 0, 1, 0, .0001); } // lies down flat
      }
      const o = i * 4; pos[o] = px[i]; pos[o + 1] = py[i]; pos[o + 2] = pz[i]; pos[o + 3] = size[i] * Math.min(1, age[i] * 1.6) * Math.min(1, Math.max(0, (9.5 - d) * .8));
    }
    aRot.array.set(Q); aPos.needsUpdate = aRot.needsUpdate = true; puff.f *= Math.exp(-dt * 5);
  }

  function update(dt, c = ctx) {
    const t0 = performance.now(), P = c.player, cam = c.camera; dt = Math.min(dt, .1); U.uTime.value = c.time; eye.setFromMatrixPosition(cam.matrixWorld);
    c.renderer.getDrawingBufferSize(view); U.uPx.value = 2 / (cam.projectionMatrix.elements[5] * view.y); U.uFootY.value = P.y;
    // the trail: the newest place is the hero, older ones fade, so that the grass comes back slowly
    if (old.distanceToSquared(P) > 9) { old.copy(P); hv.set(0, 0, 0); } if (dt > 0) { const k = Math.min(1, dt * 12); hv.x += ((P.x - old.x) / dt - hv.x) * k; hv.y = 0; hv.z += ((P.z - old.z) / dt - hv.z) * k; } old.copy(P);
    const sp = Math.hypot(hv.x, hv.z), fade = Math.exp(-dt / 1.1), last = trail[head]; for (let i = 1; i < TRAIL; i++) { trail[i].z *= fade; trail[i].w *= Math.exp(-dt * 2.2); }
    if (Math.hypot(P.x - last.x, P.z - last.y) > .28) { head = head % (TRAIL - 1) + 1; trail[head].set(P.x, P.z, .95, Math.min(1, sp / 4)); } trail[0].set(P.x, P.z, 1, 0); trail[head].w = Math.max(trail[head].w, Math.min(1, sp / 4) * .9);
    blow(dt, P, c.playerS ?? 0, c.time); tick++;
    // which run of the path is seen
    const at = R.locate(eye.x, eye.z, 40, L) ? L.s : c.playerS ?? 0; pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
    let a0 = CELLS, a1 = -1, n0 = Math.max(0, Math.floor((at - 80) / CELL)), n1 = Math.min(CELLS - 1, Math.floor((at + 80) / CELL)); for (let k = n0; k <= n1; k++) { R.at((k + .5) * CELL, 0, A); sphere.center.set(A.x, A.y - 1, A.z); sphere.radius = R.halfWidth((k + .5) * CELL) + 10; if (frustum.intersectsSphere(sphere)) { a0 = Math.min(a0, k); a1 = k; } }
    for (const l of levels) {
      const far = l.to * lod * 1.15 + 2, near = l.m.castShadow ? 3 : 0, k0 = Math.max(0, a0 - near, Math.floor((at - far) / CELL)), k1 = Math.min(CELLS - 1, a1 + near, Math.floor((at + far) / CELL)), o = l.kind * (CELLS + 1), b = data.start[o + Math.max(0, k0)], e = k1 >= k0 ? data.start[o + k1 + 1] : b;
      const n = U.uEvery.value, b1 = Math.ceil(b / n); l.u.uBase.value = b1; l.m.geometry.instanceCount = Math.max(0, Math.ceil(e / n) - b1); l.m.visible = e > b && !l.off;
    }
    cpu += (performance.now() - t0 - cpu) * .1;
  }
  function setDetail(d) { lod = U.uLod.value = .4 + .6 * d; U.uEvery.value = d > .85 ? 1 : d > .4 ? 2 : 3; U.uKeep.value = 1; /* only every 2nd or 3rd plant is sent to the card at all */ levels.forEach(l => { l.off = l.shade && d < .25; l.m.castShadow = !!l.m.customDepthMaterial && d > .7; }); loose.visible = d > .1; }
  setDetail(ctx.detail ?? 1); say(1);
  return { object3D, update, setDetail,
    /** Call for a blow, a landing or a fall: leaves fly up around the place. force 0..1 */
    stir(x, y, z, force = .6) { puff.x = x; puff.y = y; puff.z = z; puff.f = Math.max(puff.f, force); kick(Math.round(4 + 14 * force), x, z, y, .9, 0, .8 + 1.4 * force); },
    stats: () => { const on = levels.filter(l => l.m.visible); return { plants: data.total, MB: +(data.rows * TEX_W * 16 / 1e6).toFixed(2), placedMs: Math.round(data.ms), realStones: data.real, draws: on.length + 1, triangles: Math.round(on.reduce((a, l) => a + l.tri * l.m.geometry.instanceCount, N * 18)), instances: Object.fromEntries(on.map(l => [l.m.name.slice(7), l.m.geometry.instanceCount])), cpuMs: +cpu.toFixed(2), count: data.count, lost: data.lost }; } };
}
