// LAND=real takes js/land-height.js, else a plain hillside.
// lets node find 'three' as the page does. Use: node --import ./test/falls-node.mjs test/falls-throws.mjs
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, next) => process.env.LAND !== 'real' && s.endsWith('/land-height.js') ? { url: new URL('./falls-land.js', import.meta.url).href, shortCircuit: true } : s === 'three' ? { url: new URL('../vendor/three/three.module.js', import.meta.url).href, shortCircuit: true } : s.startsWith('three/addons/') ? { url: new URL('../vendor/three/addons/' + s.slice(13), import.meta.url).href, shortCircuit: true } : next(s, c) });
