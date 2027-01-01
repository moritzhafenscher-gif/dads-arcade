// Computes the sounds of a game away from the page and hands them over one by one.
import { at } from './sound-dsp.js';
onmessage = async e => { const { url, rate, have } = e.data, { BANK } = await import(url); for (const [name, takes, f] of BANK) { if (have.includes(name)) continue; for (let k = 0; k < takes; k++) { const ch = at(rate, name, k, f); postMessage({ name, k, ch }, ch.map(c => c.buffer)); } } postMessage({ done: true }); close(); };
