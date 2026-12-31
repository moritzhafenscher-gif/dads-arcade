// node tools/towers_pack.mjs  - packs /tmp/towers_raw into assets/towers/*.bin with meshopt (npm i meshoptimizer, MIT; path in MESHOPT)
// File: u32 length of the JSON head, head, streams (4 byte aligned). Vertex = 20 bytes: position i16x4, normal i8x4, tint u8x4, bake u8x4.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), raw = '/tmp/towers_raw/', out = path.join(root, 'assets/towers/');
const { MeshoptEncoder: E } = await import(pathToFileURL((process.env.MESHOPT || '/tmp/tw/node_modules/meshoptimizer') + '/meshopt_encoder.js').href); await E.ready;
const J = n => JSON.parse(fs.readFileSync(raw + n + '.json')), towers = ['tower1', 'tower2', 'tower3', 'tower4', 'tower5'], courts = ['court1', 'court2', 'court3', 'court4'];
const files = { first: [...towers.map(t => t + '_1'), 'keep_1', 'door0_0', 'door1_0', 'dress_start_0'] };          // enough for the first view
towers.forEach((t, i) => files[t] = [t + '_0', i < 4 ? 'dress_' + courts[i] + '_0' : 'dress_arena_0']); files.keep = ['keep_0'];
let total = 0;
const meta = {}; for (const n of [...towers, 'keep', 'dress_start', ...courts.map(c => 'dress_' + c), 'dress_arena']) { const j = J(n + '_0'); meta[n] = { origin: j.origin, life: j.life, obstacles: j.obstacles }; } // small, needed at once by the game rules
for (const [f, parts] of Object.entries(files)) {
  const head = f === 'first' ? { parts: [], meta } : { parts: [] }, bufs = []; let at = 0; const put = b => { const o = at; bufs.push(b); at += b.length; const p = (4 - at % 4) % 4; if (p) { bufs.push(Buffer.alloc(p)); at += p; } return [o, b.length]; };
  for (const n of parts) {
    if (!fs.existsSync(raw + n + '.json')) { console.log('missing', n); continue; }
    const j = J(n), slots = {};
    for (const s in j.slots) {
      const v = new Uint8Array(fs.readFileSync(`${raw}${n}_${s}.v`)), i = new Uint32Array(new Uint8Array(fs.readFileSync(`${raw}${n}_${s}.i`)).buffer); if (!i.length) continue;
      const [remap, unique] = E.reorderMesh(i, true, true), w = new Uint8Array(unique * 20);
      for (let k = 0; k < remap.length; k++) if (remap[k] !== 0xffffffff) w.set(v.subarray(k * 20, k * 20 + 20), remap[k] * 20);
      const wide = unique > 65535, idx = wide ? i : Uint16Array.from(i); slots[s] = { n: unique, m: i.length, v: put(Buffer.from(E.encodeVertexBuffer(w, unique, 20))), i: put(Buffer.from(E.encodeIndexBuffer(new Uint8Array(idx.buffer, idx.byteOffset, idx.byteLength), i.length, wide ? 4 : 2))) };
    }
    head.parts.push({ name: j.name, lod: j.lod, origin: j.origin, q: j.q, off: j.off, min: j.min, max: j.max, slots });
  }
  let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]); const l = Buffer.alloc(4); l.writeUInt32LE(h.length);
  const b = Buffer.concat([l, h, ...bufs]); fs.writeFileSync(out + f + '.bin', b); total += b.length; console.log(f, (b.length / 1e6).toFixed(2), 'MB', head.parts.map(p => p.name + ':' + Object.values(p.slots).reduce((a, s) => a + s.m / 3, 0)).join(' '));
}
console.log('total', (total / 1e6).toFixed(2), 'MB');
