// Lays and paints the chunks one after the other, nearest to the start first, and hands them over without copying.
import { CHUNKS, paintSheets, skinChunk } from './masonry-layout.js';
onmessage = e => {
  const { from = 0, step = 1, res = 1 } = e.data;
  for (let i = from; i < CHUNKS; i += step) {
    const t0 = performance.now(), l = paintSheets(i, res), skin = skinChunk(i);
    postMessage({ i, count: l.count, data: l.data, ranges: l.ranges, sheets: l.sheets, skin, ms: performance.now() - t0 }, [l.data.buffer, ...l.sheets.map(s => s.data.buffer), ...skin.map(a => a.buffer)]);
  }
};
