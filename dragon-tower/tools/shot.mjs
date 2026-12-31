// node tools/shot.mjs <page e.g. test/wall.html> <outPrefix> [WxH] [jsView1 jsView2 ...]
// Starts its own server, opens the page, waits for window.READY === true, then for each view evaluates the JS
// (may return a promise; it should set the camera and render ONE frame) and saves <outPrefix>-<n>.png. Prints console errors.
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const [page, out, size = '1280x720', ...views] = process.argv.slice(2), [width, height] = size.split('x').map(Number), port = 20000 + process.pid % 20000;
// at most two browsers at once on this machine: wait for a free slot
import fs from 'node:fs';
let slot; for (;;) { slot = ['/tmp/shot-slot-0', '/tmp/shot-slot-1'].find(d => { try { fs.mkdirSync(d); return true; } catch { try { if (Date.now() - fs.statSync(d).mtimeMs > 9e5) fs.rmdirSync(d); } catch {} return false; } }); if (slot) break; await new Promise(r => setTimeout(r, 1000)); }
const free = () => { try { fs.rmdirSync(slot); } catch {} }; process.on('exit', free); for (const g of ['SIGINT', 'SIGTERM']) process.on(g, () => process.exit(1));
const srv = spawn(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'serve.mjs'), port], { stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage({ viewport: { width, height } }); p.setDefaultTimeout(400000);
  p.on('console', m => { if (m.type() !== 'debug' && !/GPU stall|swiftshader/i.test(m.text())) console.log('[' + m.type() + ']', m.text().slice(0, 1500)); }); p.on('pageerror', e => console.log('[pageerror]', e.message));
  await p.goto(`http://localhost:${port}/${page}`); await p.waitForFunction('window.READY === true || window.FAILED', null, { timeout: 400000, polling: 300 });
  for (let i = 0; i < Math.max(1, views.length); i++) { if (views[i]) { const r = await p.evaluate(views[i]); if (r !== undefined && r !== null) console.log('view', i, JSON.stringify(r)); } await p.screenshot({ path: `${out}-${i}.png`, timeout: 400000 }); }
} finally { await b.close(); srv.kill(); }
