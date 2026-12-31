# Dragon Tower 3D: the shared plan

A PC browser game. A lone samurai climbs a ruined mountain path of brick and granite to Dragon Tower at sunrise in late October, fighting through five courtyards, and meets the Dragon Lord in front of the tower. Look: photo-real, natural, imagined old Japan, no plastic, no toy look. Third person, camera 3.6 m behind the shoulder. Original design only: copy no existing game, film or brand.

**Tech.** three.js 0.188 WebGL2 (`vendor/three`), plain ES modules, **no build step**, no CDN. HTML pages use this import map (paths relative to the page):
`{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/three/addons/"}}` (test pages: `../vendor/...`).
Workers have no import map: worker code must not import `three`; import our own files by relative path (`new Worker(new URL('./x-worker.js', import.meta.url), {type:'module'})`).
Files are served as plain statics from any sub-folder (relative URLs only). No service worker, no SharedArrayBuffer. Images: webp / png / jpg only (**no AVIF**, the host can't review it). Binary data: `.bin`, `.glb`. Whole game < 40 MB, first view < 7 MB, < 200 files in total, so pack assets.

**World.** Metres, +y up, `js/route.js` is the only truth about the path: `PIECES`, `at(s,t)`, `locate(x,z)`, `height(s,t)`, `rampY(s)`, `halfWidth(s)`, consts. s = metres along, t = metres to the right. It starts at (0,0,0) towards -z and climbs 42 m over 551 m. Read it first. Never change it (ask me in your report).
`js/env.js`: sun direction/colours/haze/exposure; `setupEnvironment()` in test pages. `js/wind.js`: the one gust function. `js/moves.js`: attacks and kinds of fighter.
Albedo in linear light: brick .25-.35, granite ~.3, earth .1-.2, nothing above .8.

**Who owns what.** Write only your own files (plus `test/<you>*`, `tools/<you>*`, `assets/<you>/`).
| part | files | exports |
|---|---|---|
| lead | route, wind, moves, sim, input, hud, main, index.html | |
| light | env.js, post.js, sky.js | `setupEnvironment` (same signature, same exported names), `createPost({renderer,scene,camera,quality})` -> `{render(dt), setSize(w,h,pixelRatio), setQuality(q)}`, `createSky(ctx)` |
| materials | materials.js, assets/materials | `loadMaterials({renderer,detail})` async, `surface(kind, opts)` |
| wall | masonry-layout.js, masonry-worker.js, wall.js | `createWall(ctx)`; `masonry-layout.js` (pure): `CHUNK=12`, `CHUNKS`, `layoutChunk(i)` |
| towers | towers.js, tower-life.js, assets/towers | `createTowers(ctx)` incl. the great Dragon Tower and arena dressing |
| land | land.js, land-height.js, assets/land | `createLand(ctx)`; `land-height.js` (pure, worker+node): `loadLand(baseUrl)`, `landHeight(x,z)`, `landSlope(x,z)` |
| forest | forest.js, forest-worker.js, assets/forest | `createForest(ctx)` |
| plants | plants.js, plants-worker.js, assets/plants | `createPlants(ctx)` |
| characters | characters.js, pose.js, assets/characters | see below |
| falls | falls.js, assets/falls | see below |
| sound | sound.js, sound-*.js, assets/sound | see below |

**Module shape.** `export async function createX(ctx)` returns `{ object3D, update(dt, ctx), setDetail(d /*0..1*/), stats() }`. Do not add to the scene yourself; I add `object3D`.
`ctx = { renderer, scene, camera, detail, time /*s, <3600*/, player /*THREE.Vector3 feet*/, playerS /*metres along route*/, sun, progress(name, 0..1), materials /*the materials.js module, loaded*/ }`.
No work over 30 ms in one go on the page (yield, or use a worker). `update` allocates nothing. Randomness is always seeded (`rng` in route.js).

**surface(kind, opts)** returns a MeshStandardMaterial that maps itself in world space (no uv needed). kinds: `brick granite plaster wood rooftile earth rock leaves metal`. opts: `{ space:'world'|'object', tint:'attr'|'glsl'|null, tintGLSL, bake:bool, moss:0..1, side, map scale }`. `aTint` vec4 = (brightness factor ~.8-1.2, warmth -1..1, age 0..1 = moss/lichen/dirt, seed 0..1), as a vertex or instanced attribute; or with `tint:'glsl'` your string defines `vec4 surfaceTint()` for the vertex shader (for BatchedMesh). `bake:true` reads vertex attribute `aBake` vec2 = (sky visibility 0..1, bounced sun 0..1), which scales ambient light. Until materials.js exists, code against this with a tiny fallback in your TEST page, not in your module.

**layoutChunk(i)** -> `{ count, data: Float32Array(count*16), gaps: Float32Array(m*8) }`. Stone row: x y z, qx qy qz qw, sx sy sz (full size in m), shape id, brightness, warmth, age, seed, flags (1 floor, 2 parapet, 4 outer wall, 8 step edge, 16 coping). Gap row: x y z, nx nz (away from the stone edge), width, age 0..1, distance from the edge of the walkway. Top of floor stones = `route.height` within 1 cm.

**Fighters.** The rules live in `sim.js` (mine, no three.js). Each fighter is a plain object, which figures, falls and sound read:
`actor = { id, kind /*KINDS*/, x,y,z, yaw /*0 faces -z, positive = left*/, vx,vy,vz, ground:bool, state, t /*s in state*/, move /*MOVES entry or null*/, combat:bool, guard 0..1, lookX,lookY,lookZ, hp, maxHp, hurtX,hurtZ /*push direction*/, hurtF 0..1, slope /*rise per metre ahead*/, stairs:bool, seed }`
states: `move` (idle, walk, run, strafe from velocity), `attack` (t against move.wind/active/recover), `block`, `parry` (0.18 s flash of the blade), `dodge` (0.5 s roll or quick step in the direction of v), `hurt` (0.35), `stagger` (1.4, open to a riposte), `down` (falls lead), `getup` (0.9), `dead` (falls lead), `drink` (1.1), `intro` (boss, 3.5), `kneel`.
characters.js: `createCharacters(ctx)` -> `{ spawn(kind, seed) -> view, warm(renderer) }`; `view = { object3D, update(dt, actor), blade(outA, outB) /*world points of the edge, for trails*/, segments /*16 capsules: {name, bone, a, b, radius, mass}, a/b in bone space*/, ragdoll:bool /*true: falls.js writes the bones, only secondary motion runs*/, dispose() }`.
falls.js: `createFalls(ctx)` async -> `{ start(view, actor, impulse /*Vector3 m/s*/), stop(view), update(dt), prepare(s) /*build ground ahead*/, looseThing(mesh, velocity) }`.
sound.js: `createSound()` -> `{ unlock() async, update(dt, { listener:{x,y,z,yaw}, s, piece, speed, ground, combat 0..1, boss:bool, hp 0..1, time }), event(name, {x,y,z, force 0..1, surface, arc, kind}), setVolume(master, music) }`. events: `step land swing hit flesh armour clang(parry) block break(guard) hurt grunt die roar gong shoot whoosh gate drink heal victory death ui`.

**Testing.** No graphics card here: Chrome draws in software, slowly. `node tools/shot.mjs test/<you>.html /tmp/<you> 960x540 "js for view 1" "js for view 2"` (see its header; two browsers at most run at once, it queues). The page sets `window.READY = true`. Render single frames, look at the pictures with Read, and judge them like a harsh art director: would this pass on Steam? Improve until yes or until you hit the limit of the medium. You cannot measure GPU milliseconds here: report draws, triangles, texture reads, and CPU ms instead, and never claim a frame rate.
Blender 5.3.1 is available as a Python module (`python3 script.py` with `import bpy`), numpy and Pillow too. Network: npm and PyPI packages, no other asset sites. Every outside asset needs a real, checked licence (CC0 or MIT and similar) recorded in `assets/<you>/SOURCES.md`; everything you generate is original, say so there.
Do not run git. Do not start other agents. Kill what you start. Write compact, readable code with short comments on why.

**Report back** in under 200 words: what works, measured numbers, what is weak or missing, anything another part must know. No code, no file listings.
