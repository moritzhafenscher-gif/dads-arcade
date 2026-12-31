// node tools/falls-vendor.mjs <unpacked jolt-physics package>  - builds vendor/jolt from the npm package.
// The .js glue gets one change: it takes the bytes we hand over (Module.wasmBinary), so that the game itself decides
// where the wasm comes from: the .wasm file, or the packed copy in jolt-embedded.js when that file can't be fetched.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
const src = process.argv[2], out = path.join(path.dirname(fileURLToPath(import.meta.url)), '../vendor/jolt'), v = JSON.parse(fs.readFileSync(src + '/package.json')).version;
fs.mkdirSync(out, { recursive: true });
let js = fs.readFileSync(src + '/dist/jolt-physics.wasm.js', 'utf8'); const n = js.length;
js = js.replace(/async function (\w+)\((\w+)\)\{var (\w+)=(\w+);if\(!(\w+)\)try\{/, (m, f, a) => m.replace('{', `{if(Module.wasmBinary)return await WebAssembly.instantiate(Module.wasmBinary,${a});`));
if (js.length === n) throw Error('the glue looks different in this version, look at the patch');
js = js.replace('// This is Web Assembly', `// jolt-physics ${v} from npm, changed by tools/falls-vendor.mjs: takes the wasm bytes from Module.wasmBinary.\n// This is Web Assembly`);
fs.writeFileSync(out + '/jolt.js', js);
const wasm = fs.readFileSync(src + '/dist/jolt-physics.wasm.wasm'); fs.writeFileSync(out + '/jolt.wasm', wasm);
fs.writeFileSync(out + '/jolt-embedded.js', `// jolt.wasm of jolt-physics ${v} (MIT, see LICENSE), deflated, base64\nexport default '${zlib.deflateSync(wasm, { level: 9 }).toString('base64')}';\n`);
fs.copyFileSync(src + '/LICENSE', out + '/LICENSE');
