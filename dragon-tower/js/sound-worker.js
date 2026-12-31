// Computes the sounds away from the page and hands them over one by one.
import { BANK, make } from './sound-dsp.js';
onmessage = e => { BANK.forEach(([name, takes], i) => { for (let k = 0; k < takes; k++) { const ch = make(i, k, e.data.rate); postMessage({ name, k, ch }, ch.map(c => c.buffer)); } }); postMessage({ done: true }); close(); };
