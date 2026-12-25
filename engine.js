/* Dad's Arcade — shared engine: menu, screen scaling, touch controls, sound, high scores. */
(function () {
  'use strict';
  const games = [];
  const $ = (id) => document.getElementById(id);

  // ---------------- storage (never required to work) ----------------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };

  // ---------------- sound (tiny synth, no files) ----------------
  let ac = null, master = null, room = null, hiss = null, soundOn = store.get('sound', true);
  function audio() {
    if (!soundOn) return null;
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        const squash = ac.createDynamicsCompressor(); // keeps things clean when many sounds hit at once
        squash.threshold.value = -14; squash.ratio.value = 6; squash.connect(ac.destination);
        master = ac.createGain(); master.gain.value = 0.9; master.connect(squash);
        // echo for the "big room" sounds
        room = ac.createDelay(1); room.delayTime.value = 0.13;
        const back = ac.createGain(), wet = ac.createGain(), damp = ac.createBiquadFilter();
        back.gain.value = 0.3; wet.gain.value = 0.4; damp.type = 'lowpass'; damp.frequency.value = 2600;
        room.connect(damp); damp.connect(back); back.connect(room); damp.connect(wet); wet.connect(master);
        hiss = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { return null; }
    return ac;
  }
  function envelope(a, t, dur, vol, attack, echo) {
    const g = a.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    g.connect(master); if (echo) g.connect(room);
    return g;
  }
  // one oscillator: pitch slide (f -> to), optional wobble (wob Hz, depth) and echo
  function osc({ f, to, dur = 0.1, type = 'square', vol = 0.12, at = 0, wob, depth, echo, attack = 0.004 }) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + at, o = a.createOscillator();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    if (wob) { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = wob; lg.gain.value = depth; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
    o.connect(envelope(a, t, dur, vol, attack, echo)); o.start(t); o.stop(t + dur + 0.02);
  }
  // filtered noise (dur up to 1 s): explosions, water, wind, hits
  function rush({ dur = 0.2, vol = 0.2, cut = 1800, to, kind = 'lowpass', q = 1, at = 0, echo, attack = 0.003 }) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + at, s = a.createBufferSource(), f = a.createBiquadFilter();
    s.buffer = hiss; f.type = kind; f.Q.value = q; f.frequency.setValueAtTime(cut, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    s.connect(f); f.connect(envelope(a, t, dur, vol, attack, echo)); s.start(t, Math.random() * 0.9); s.stop(t + dur + 0.02);
  }
  // a shouted syllable: a buzzy tone through two "mouth" filters that glide from one vowel to another
  function voice({ f, to, dur = 0.18, vol = 0.5, at = 0, from, into }) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + at, o = a.createOscillator(), env = envelope(a, t, dur, vol, 0.02);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    from.forEach((hz, i) => {
      const band = a.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = 6;
      band.frequency.setValueAtTime(hz, t); band.frequency.exponentialRampToValueAtTime(into[i], t + dur);
      o.connect(band); band.connect(env);
    });
    o.start(t); o.stop(t + dur + 0.02);
  }
  // notes played one after another (0 = rest)
  function tune(notes, step, opts = {}, at = 0) { notes.forEach((f, i) => f && osc(Object.assign({ f, dur: step * 1.3, at: at + i * step }, opts))); }

  const sfx = {
    tone(freq, dur = 0.1, type = 'square', vol = 0.15, freq2 = null, delay = 0) { osc({ f: freq, to: freq2, dur, type, vol, at: delay }); },
    noise(dur = 0.2, vol = 0.2, cutoff = 1800, delay = 0) { rush({ dur, vol, cut: cutoff, at: delay }); },
    seq(notes, step = 0.1, type = 'square', vol = 0.12) { tune(notes, step, { type, vol }); },
    // menus
    blip() { osc({ f: 660, to: 990, dur: 0.07, vol: 0.09 }); },
    click() { osc({ f: 1200, dur: 0.03, vol: 0.07 }); osc({ f: 1800, dur: 0.05, vol: 0.05, at: 0.03 }); },
    pause() { tune([784, 523], 0.07, { vol: 0.09 }); },
    resume() { tune([523, 784], 0.07, { vol: 0.09 }); },
    start() { tune([523, 659, 784, 1047], 0.09, { vol: 0.1, echo: true }); osc({ f: 131, dur: 0.42, type: 'triangle', vol: 0.2 }); },
    over() { tune([392, 330, 262, 0, 196], 0.18, { type: 'triangle', vol: 0.22, echo: true }, 0.25); },
    record() { tune([523, 523, 523, 698, 880, 0, 784, 1047], 0.11, { vol: 0.11, echo: true }, 0.25); },
    // moving
    jump() { osc({ f: 220, to: 880, dur: 0.18, vol: 0.09 }); osc({ f: 330, to: 1320, dur: 0.14, type: 'triangle', vol: 0.08, at: 0.02 }); },
    hop() { osc({ f: 380, to: 900, dur: 0.08, vol: 0.08 }); rush({ dur: 0.04, vol: 0.05, cut: 3000, kind: 'highpass' }); },
    step(up) { osc({ f: up ? 330 : 190, to: up ? 420 : 140, dur: 0.04, type: 'triangle', vol: 0.11 }); },
    swoosh() { rush({ dur: 0.13, vol: 0.14, cut: 600, to: 4000, kind: 'bandpass', q: 2, attack: 0.05 }); },
    warp() { osc({ f: 150, to: 2400, dur: 0.4, type: 'sawtooth', vol: 0.09, wob: 30, depth: 80, echo: true }); },
    thrust() { rush({ dur: 0.11, vol: 0.22, cut: 600 }); },
    // weapons
    shoot() { osc({ f: 1600, to: 220, dur: 0.13, vol: 0.08, echo: true }); rush({ dur: 0.04, vol: 0.06, cut: 5000, kind: 'highpass' }); },
    zap() { osc({ f: 2200, to: 400, dur: 0.11, type: 'sawtooth', vol: 0.07 }); },
    pew() { osc({ f: 1800, to: 600, dur: 0.07, vol: 0.055 }); },
    rocket() { rush({ dur: 0.45, vol: 0.12, cut: 500, to: 3500, kind: 'bandpass', q: 3, attack: 0.05 }); osc({ f: 300, to: 1500, dur: 0.4, type: 'sine', vol: 0.06 }); },
    firework() {
      rush({ dur: 0.6, vol: 0.22, cut: 2500, to: 200, echo: true });
      for (let i = 0; i < 7; i++) rush({ dur: 0.035, vol: 0.09, cut: 3500 + Math.random() * 3500, kind: 'highpass', at: 0.09 + Math.random() * 0.35 });
    },
    // hits
    small() { rush({ dur: 0.14, vol: 0.2, cut: 4000, to: 500 }); osc({ f: 420, to: 90, dur: 0.12, vol: 0.09 }); },
    boom() { rush({ dur: 0.65, vol: 0.34, cut: 1800, to: 90, echo: true }); osc({ f: 130, to: 30, dur: 0.5, type: 'sine', vol: 0.35 }); },
    rock(size) { rush({ dur: 0.15 + size * 0.13, vol: 0.14 + size * 0.06, cut: 3200 - size * 700, to: 80, echo: size > 2 }); osc({ f: 260 - size * 60, to: 35, dur: 0.14 + size * 0.09, type: 'triangle', vol: 0.22 }); },
    punch() { rush({ dur: 0.07, vol: 0.26, cut: 1500 }); osc({ f: 210, to: 60, dur: 0.1, type: 'sine', vol: 0.3 }); },
    kick() { rush({ dur: 0.11, vol: 0.26, cut: 900 }); osc({ f: 150, to: 40, dur: 0.16, type: 'sine', vol: 0.36 }); },
    clang() { for (const f of [1750, 2320, 3150]) osc({ f, dur: 0.2, type: 'triangle', vol: 0.07, echo: true }); },
    thud() { osc({ f: 120, to: 45, dur: 0.13, type: 'sine', vol: 0.26 }); rush({ dur: 0.05, vol: 0.1, cut: 600 }); },
    hurt() { osc({ f: 330, to: 80, dur: 0.24, type: 'sawtooth', vol: 0.15, wob: 35, depth: 40 }); rush({ dur: 0.08, vol: 0.16, cut: 1200 }); },
    bounce(f = 330) { osc({ f, to: f * 1.6, dur: 0.06, vol: 0.075 }); },
    ding(f = 660) { osc({ f, dur: 0.09, vol: 0.08 }); osc({ f: f * 2, dur: 0.18, type: 'triangle', vol: 0.09, at: 0.02, echo: true }); rush({ dur: 0.035, vol: 0.07, cut: 3500, kind: 'highpass' }); },
    splash() {
      rush({ dur: 0.55, vol: 0.3, cut: 3800, to: 250, echo: true });
      [0.1, 0.19, 0.3].forEach((at, i) => osc({ f: 300 + i * 130, to: 900 + i * 220, dur: 0.07, type: 'sine', vol: 0.1, at }));
    },
    squash() { rush({ dur: 0.2, vol: 0.3, cut: 900, to: 120 }); osc({ f: 250, to: 45, dur: 0.26, type: 'sawtooth', vol: 0.14 }); },
    die() {
      tune([784, 740, 659, 587, 523, 494, 440, 392], 0.065, { vol: 0.1 });
      osc({ f: 370, to: 45, dur: 0.55, type: 'sawtooth', vol: 0.12, at: 0.5, wob: 14, depth: 30, echo: true });
    },
    // fighting
    yah() { voice({ f: 240, to: 170, dur: 0.15, vol: 0.7, from: [850, 1300], into: [700, 1100] }); },
    hiyah() { voice({ f: 230, to: 330, dur: 0.1, vol: 0.55, from: [320, 2300], into: [420, 2100] }); voice({ f: 340, to: 160, dur: 0.26, vol: 0.8, at: 0.09, from: [900, 1500], into: [650, 1050] }); },
    oof() { voice({ f: 150, to: 80, dur: 0.2, vol: 0.7, from: [500, 900], into: [320, 650] }); },
    smack() { rush({ dur: 0.05, vol: 0.45, cut: 2200, kind: 'bandpass', q: 0.8 }); rush({ dur: 0.12, vol: 0.22, cut: 700 }); osc({ f: 190, to: 50, dur: 0.11, type: 'sine', vol: 0.34 }); },
    gong() { [98, 147, 233, 311].forEach((f, i) => osc({ f, to: f * 0.98, dur: 1.4 - i * 0.2, type: i ? 'triangle' : 'sine', vol: 0.2 - i * 0.035, echo: true })); rush({ dur: 0.08, vol: 0.15, cut: 1500 }); },
    // voices
    chirp() { [0, 0.09, 0.18].forEach((at, i) => osc({ f: 1800 + i * 260, to: 2800 + i * 260, dur: 0.065, type: 'sine', vol: 0.12, at })); },
    meow() {
      osc({ f: 520, to: 900, dur: 0.2, type: 'triangle', vol: 0.18, wob: 8, depth: 20, attack: 0.05 });
      osc({ f: 900, to: 440, dur: 0.36, type: 'triangle', vol: 0.18, at: 0.18, wob: 8, depth: 25, echo: true });
    },
    roar() { osc({ f: 95, to: 55, dur: 0.75, type: 'sawtooth', vol: 0.2, wob: 24, depth: 28, attack: 0.08, echo: true }); rush({ dur: 0.75, vol: 0.14, cut: 450, attack: 0.1 }); },
    buzz() { osc({ f: 190, to: 230, dur: 0.16, type: 'sawtooth', vol: 0.07, wob: 40, depth: 45 }); },
    chomp(alt) { osc({ f: alt ? 640 : 470, to: alt ? 470 : 640, dur: 0.055, type: 'triangle', vol: 0.1 }); },
    gulp(n = 0) { const f = 300 * (1 + n * 0.25); osc({ f, to: f * 4, dur: 0.22, vol: 0.11 }); tune([f * 4, f * 5, f * 6], 0.055, { vol: 0.09, echo: true }, 0.2); },
    // rewards
    coin() { osc({ f: 988, dur: 0.07, vol: 0.1 }); osc({ f: 1319, dur: 0.24, vol: 0.1, at: 0.07, echo: true }); osc({ f: 2637, dur: 0.16, type: 'sine', vol: 0.06, at: 0.07 }); },
    power() { tune([262, 330, 392, 523, 659, 784, 1047, 1319], 0.045, { vol: 0.09, echo: true }); },
    life() { tune([659, 784, 1319, 1047, 1175, 1568], 0.085, { vol: 0.1, echo: true }); },
    win() {
      tune([523, 659, 784, 1047, 0, 784, 1047, 1319], 0.1, { vol: 0.1, echo: true });
      tune([262, 0, 330, 0, 392, 0, 523], 0.1, { type: 'triangle', vol: 0.16 });
    },
    combo(n = 0) { const f = 523 * Math.pow(2, n / 6); tune([f, f * 1.26, f * 1.5, f * 2], 0.05, { vol: 0.1, echo: true }); },
    // warnings
    tick() { osc({ f: 1568, dur: 0.05, vol: 0.085 }); },
    bell(high) { osc({ f: high ? 1320 : 1100, dur: 0.14, type: 'triangle', vol: 0.11 }); },
    horn() { for (const f of [311, 370]) osc({ f, dur: 0.5, type: 'sawtooth', vol: 0.085, attack: 0.03, echo: true }); },
    whistle() { osc({ f: 1900, to: 600, dur: 0.8, type: 'sine', vol: 0.045 }); },
  };
  function vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } }

  // ---------------- drawing helpers ----------------
  function sprite(rows, pal) {
    const h = rows.length, w = Math.max(...rows.map(r => r.length));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const col = pal[r[i]]; if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); } } });
    return c;
  }
  function drawSpr(ctx, spr, x, y, flip = false, flipV = false) {
    if (!flip && !flipV) { ctx.drawImage(spr, Math.round(x), Math.round(y)); return; }
    ctx.save(); ctx.translate(Math.round(x) + (flip ? spr.width : 0), Math.round(y) + (flipV ? spr.height : 0));
    ctx.scale(flip ? -1 : 1, flipV ? -1 : 1); ctx.drawImage(spr, 0, 0); ctx.restore();
  }
  // ---- 5x7 arcade bitmap font (original glyphs) ----
  const GLYPHS = {
    A: '.###.#...##...#######...##...##...#', B: '####.#...##...#####.#...##...#####.', C: '.###.#...##....#....#....#...#.###.',
    D: '####.#...##...##...##...##...#####.', E: '######....#....####.#....#....#####', F: '######....#....####.#....#....#....',
    G: '.###.#...##....#.####...##...#.####', H: '#...##...##...#######...##...##...#', I: '.###...#....#....#....#....#...###.',
    J: '..###...#....#....#.#..#.#..#..##..', K: '#...##..#.#.#..##...#.#..#..#.#...#', L: '#....#....#....#....#....#....#####',
    M: '#...###.###.#.##.#.##...##...##...#', N: '#...###..##.#.##..###...##...##...#', O: '.###.#...##...##...##...##...#.###.',
    P: '####.#...##...#####.#....#....#....', Q: '.###.#...##...##...##.#.##..#..##.#', R: '####.#...##...#####.#.#..#..#.#...#',
    S: '.###.#...##.....###.....##...#.###.', T: '#####..#....#....#....#....#....#..', U: '#...##...##...##...##...##...#.###.',
    V: '#...##...##...##...##...#.#.#...#..', W: '#...##...##...##.#.##.#.###.###...#', X: '#...##...#.#.#...#...#.#.#...##...#',
    Y: '#...##...#.#.#...#....#....#....#..', Z: '#####....#...#...#...#...#....#####',
    0: '.###.#..###.#.##.#.##.#.###..#.###.', 1: '..#...##....#....#....#....#...###.', 2: '.###.#...#....#..##..#...#....#####',
    3: '#####...#...#.....#.....##...#.###.', 4: '...#...##..#.#.#..#.#####...#....#.', 5: '######....####.....#....##...#.###.',
    6: '..##..#...#....####.#...##...#.###.', 7: '#####....#...#...#...#....#....#...', 8: '.###.#...##...#.###.#...##...#.###.',
    9: '.###.#...##...#.####....#...#..##..', '!': '..#....#....#....#....#.........#..', '+': '.......#....#..#####..#....#.......',
    '-': '...............#####...............', '.': '..............................##...', ':': '......##....##.........##....##....',
    '/': '....#....#...#...#...#...#....#....', '?': '.###.#...#....#..##...#.........#..', "'": '..#....#...#.......................',
    '=': '..........#####.....#####..........', ',': '.....................##....#...#...', '%': '##..###..#...#...#...#...#..###..##',
    '◀': '...#...##..###.####..###...##....#.', '▶': '.#....##...###..####.###..##...#...', '★': '..#....#..#####.###..###..#.#.#...#',
    '(': '...#...#...#....#....#.....#.....#.', ')': '.#.....#.....#....#....#...#...#...', '#': '.#.#.#####.#.#..#.#.#####.#.#......',
  };
  const fontCache = new Map();
  function fontSheet(color) { // one row of glyphs per colour, cached
    let c = fontCache.get(color); if (c) return c;
    const keys = Object.keys(GLYPHS); c = document.createElement('canvas'); c.width = keys.length * 6; c.height = 7;
    const x = c.getContext('2d'); x.fillStyle = color;
    keys.forEach((k, i) => { const g = GLYPHS[k]; for (let j = 0; j < 35; j++) if (g[j] === '#') x.fillRect(i * 6 + (j % 5), Math.floor(j / 5), 1, 1); });
    c.index = Object.fromEntries(keys.map((k, i) => [k, i])); fontCache.set(color, c); return c;
  }
  const textWidth = (s, size = 8) => { const k = size >= 12 ? 2 : 1; return Math.max(0, String(s).length * 6 - 1) * k; };
  function text(ctx, s, x, y, color = '#fff', size = 8, align = 'left') {
    s = String(s).toUpperCase(); const k = size >= 12 ? 2 : 1, sheet = fontSheet(color), w = textWidth(s, size);
    let px = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x); const py = Math.round(y);
    for (const ch of s) { const i = sheet.index[ch]; if (i !== undefined) ctx.drawImage(sheet, i * 6, 0, 5, 7, px, py, 5 * k, 7 * k); px += 6 * k; }
  }
  // crisp pixel shapes (no anti-aliasing)
  function disc(ctx, cx, cy, r, color) {
    ctx.fillStyle = color; cx = Math.round(cx); cy = Math.round(cy);
    for (let dy = -r; dy <= r; dy++) { const w = Math.floor(Math.sqrt(r * r - dy * dy) + 0.5); ctx.fillRect(cx - w, cy + dy, w * 2 + 1, 1); }
  }
  function line(ctx, x0, y0, x1, y1, color) {
    ctx.fillStyle = color; x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (let n = 0; n < 2000; n++) { ctx.fillRect(x0, y0, 1, 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  // shaded box: outline, fill, light top-left edge, dark bottom-right edge
  function box(ctx, x, y, w, h, fill, light, dark, outline) {
    x = Math.round(x); y = Math.round(y);
    if (outline) { ctx.fillStyle = outline; ctx.fillRect(x - 1, y - 1, w + 2, h + 2); }
    ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
    if (light) { ctx.fillStyle = light; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y, 1, h); }
    if (dark) { ctx.fillStyle = dark; ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x + w - 1, y, 1, h); }
  }
  // offscreen canvas painted once by fn(ctx)
  function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; fn(x, c); return c; }
  function poly(ctx, pts, color) { for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; line(ctx, a[0], a[1], b[0], b[1], color); } }
  // big pixel-font label as its own canvas (menu title, card names)
  function label(s, k, color, shadow) {
    const c = document.createElement('canvas'), w = textWidth(s, 8) + (shadow ? 1 : 0); c.width = w * k; c.height = 8 * k;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.scale(k, k);
    if (shadow) text(x, s, 1, 1, shadow, 8); text(x, s, 0, 0, color, 8); return c;
  }
  const pad = (n, w = 6) => String(Math.max(0, Math.floor(n))).padStart(w, '0');

  // ---------------- input ----------------
  const KEYS = ['left', 'right', 'up', 'down', 'a', 'b'];
  const input = { held: {}, pressed: {}, prev: {}, slider: null, taps: [] };
  const touchHeld = {}, keyHeld = {};
  KEYS.forEach(k => { input.held[k] = input.pressed[k] = input.prev[k] = touchHeld[k] = keyHeld[k] = false; });
  const keyMap = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', KeyZ: 'a', Space: 'a', KeyX: 'b', ShiftLeft: 'b' };
  addEventListener('keydown', e => { const k = keyMap[e.code]; if (k) { keyHeld[k] = true; e.preventDefault(); audio(); } if (e.code === 'KeyP') togglePause(); });
  addEventListener('keyup', e => { const k = keyMap[e.code]; if (k) keyHeld[k] = false; });

  const pointers = new Map();
  let padMode = 'four', diagonals = false;
  function recomputeTouch() {
    KEYS.forEach(k => { touchHeld[k] = false; });
    let slider = null;
    const padEl = $('pad'), pr = padEl.getBoundingClientRect();
    for (const p of pointers.values()) {
      const el = document.elementFromPoint(p.x, p.y), btn = el && el.closest && el.closest('.btn');
      if (btn && !btn.hidden) { touchHeld[btn.dataset.k] = true; continue; } // a thumb on a button always means the button
      const m = padMode === 'slider' ? 10 : 30;
      if (padMode !== 'none' && p.x > pr.left - m && p.x < pr.right + m && p.y > pr.top - m && p.y < pr.bottom + m) {
        if (padMode === 'slider') { slider = Math.min(1, Math.max(0, (p.x - pr.left - pr.width * 0.11) / (pr.width * 0.78))); continue; }
        const cx = pr.left + pr.width / 2, cy = pr.top + pr.height / 2, dx = p.x - cx, dy = p.y - cy;
        if (padMode === 'horiz') { if (dx < 0) touchHeld.left = true; else touchHeld.right = true; continue; }
        if (padEl.classList.contains('named')) { // three rows: button on top, left/right, button below
          if (dy < -pr.height * 0.17) touchHeld.up = true; else if (dy > pr.height * 0.17) touchHeld.down = true; else if (dx < 0) touchHeld.left = true; else touchHeld.right = true;
          continue;
        }
        const dist = Math.hypot(dx, dy); if (dist < pr.width * 0.12) continue;
        const ang = Math.atan2(dy, dx) * 180 / Math.PI;
        if (!diagonals) { // one direction only: the arrow your thumb is closest to
          if (Math.abs(dx) > Math.abs(dy)) touchHeld[dx < 0 ? 'left' : 'right'] = true; else touchHeld[dy < 0 ? 'up' : 'down'] = true;
          continue;
        }
        // 8-way with generous diagonals, for games that move freely or turn and thrust at once
        if (ang > -67.5 && ang < 67.5) touchHeld.right = true;
        if (ang > 112.5 || ang < -112.5) touchHeld.left = true;
        if (ang > 22.5 && ang < 157.5) touchHeld.down = true;
        if (ang < -22.5 && ang > -157.5) touchHeld.up = true;
        continue;
      }
    }
    input.slider = slider;
    document.querySelectorAll('#pad .arr').forEach(el => {
      const k = { u: 'up', d: 'down', l: 'left', r: 'right' }[el.classList[1]]; el.classList.toggle('on', touchHeld[k]);
    });
    document.querySelectorAll('.btn').forEach(el => el.classList.toggle('on', touchHeld[el.dataset.k]));
    if (slider !== null) $('knob').style.left = (slider * 78) + '%';
  }
  function bindControls() {
    const c = $('controls');
    const on = (e) => { e.preventDefault(); audio(); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { c.setPointerCapture(e.pointerId); } catch (_) { } recomputeTouch(); };
    const mv = (e) => { if (!pointers.has(e.pointerId)) return; e.preventDefault(); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); recomputeTouch(); };
    const off = (e) => { pointers.delete(e.pointerId); recomputeTouch(); };
    c.addEventListener('pointerdown', on); c.addEventListener('pointermove', mv);
    c.addEventListener('pointerup', off); c.addEventListener('pointercancel', off); c.addEventListener('lostpointercapture', off);
    c.addEventListener('contextmenu', e => e.preventDefault());
    const cv = $('cv');
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault(); audio(); if (!cur) return;
      const r = cv.getBoundingClientRect();
      input.taps.push({ x: (e.clientX - r.left) / r.width * cur.def.w, y: (e.clientY - r.top) / r.height * cur.def.h });
    });
  }
  function stepInput() {
    KEYS.forEach(k => {
      input.held[k] = touchHeld[k] || keyHeld[k];
      input.pressed[k] = input.held[k] && !input.prev[k];
      input.prev[k] = input.held[k];
    });
  }

  // ---------------- game session ----------------
  let cur = null; // { def, inst, k, paused, over }
  const cv = () => $('cv');

  function layout() {
    if (!cur) return;
    const d = cur.def, W = innerWidth, Hh = innerHeight - 52;
    const minCtrl = d.controls.pad === 'none' && !d.controls.a ? 64 : (d.controls.pad === 'slider' ? 150 : 230);
    const s = Math.min(W / d.w, (Hh - minCtrl) / d.h);
    const cw = Math.floor(d.w * s), ch = Math.floor(d.h * s);
    const c = cv(); c.style.width = cw + 'px'; c.style.height = ch + 'px';
    $('stage').style.height = ch + 'px';
    const dpr = window.devicePixelRatio || 1, dw = Math.round(cw * dpr), dh = Math.round(ch * dpr);
    c.width = dw; c.height = dh;
    if (!cur.buf || cur.buf.width !== d.w) { cur.buf = document.createElement('canvas'); cur.buf.width = d.w; cur.buf.height = d.h; }
    // CRT scanlines: darken the lower part of every game pixel row
    const sc = document.createElement('canvas'); sc.width = 1; sc.height = dh; const sx = sc.getContext('2d'), ph = dh / d.h;
    if (ph >= 3) { sx.fillStyle = 'rgba(0,0,0,0.28)'; for (let y = 0; y < d.h; y++) sx.fillRect(0, Math.round(y * ph + ph * 0.62), 1, Math.max(1, Math.round(ph * 0.3))); }
    cur.scan = sc;
  }
  addEventListener('resize', layout);

  // the game's own sounds also drive shake, flashes and fireworks
  const loudSfx = new Proxy(sfx, { get: (t, k) => (...args) => { if (window.Show) window.Show.heard(k, args); return t[k](...args); } });
  const quiet = new Proxy({}, { get: () => () => { } });
  function makeApi(def, preview, diff) {
    return {
      // diff is set when a level (not free play) is running; EINFACH plays by the games' middle rules, only slower
      diff: diff ? Object.assign({}, diff, { tier: Math.max(1, diff.tier) }) : null, clear: () => levelDone(),
      W: def.w, H: def.h, input, sfx: preview ? quiet : loudSfx, fx: preview || !window.Show ? quiet : window.Show.fx, vibrate: preview ? () => { } : vibrate, sprite, spr: drawSpr, text, textWidth, pad, disc, line, poly, box, canvas,
      best: store.get('best_' + def.id, 0),
      rnd: (a, b) => a + Math.random() * (b - a),
      irnd: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
      pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
      clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
      over: (score) => gameOver(score),
    };
  }

  // games with several maps let you pick one, so nobody has to clear level 1 to see the rest
  const numbered = (word, n) => Array.from({ length: n }, (_, k) => word + ' ' + (k + 1));
  const MAPS = {
    hop: ['Stadt', 'Bruecken', 'Breiter Fluss', 'Hecken Irrweg', 'Bahnhof', 'Verkehrte Welt', 'Nachtautobahn', 'Inselmeer', 'Winter', 'Steinschlag', 'Sumpf', 'Wurmjagd', 'Wueste', 'Stossverkehr', 'Seerosensee', 'Grosser Bahnhof', 'Dschungel', 'Feuernacht'],
    girder: ['Baustelle', 'Pyramide', 'Schiefe Balken', 'Aufzuege', 'Foerderband', 'Zwei Tuerme', 'Funkenturm', 'Sanduhr', 'Zickzack', 'Treppe', 'Doppelband', 'Inseln', 'Funkengasse', 'Seilbahn', 'Lange Leitern', 'Roboterthron', 'Wilde Schraege', 'Roboterhoehle'],
    swarm: ['Bogen', 'Mutterschiff', 'Pfeil', 'Meteorsturm', 'Fluegel', 'Kreuzfeuer', 'Welle', 'Weltraumwurm', 'Trichter', 'Minenfeld', 'Ringe', 'Felsentunnel', 'Schaukel', 'Krone'],
    tower: ['Bambushain', 'Aufstieg', 'Sonnentempel', 'Kaputte Bruecke', 'Schneepass', 'Huegel', 'Kristallhoehle', 'Abstieg', 'Drachenpalast', 'Fallenhalle', 'Kirschgarten', 'Kampfring', 'Vulkan', 'Mondbruecke', 'Donnergipfel', 'Himmelsthron'],
    maze: ['Ziegelkeller', 'Rundkeller', 'Garten', 'Riesig', 'Violette Gaenge', 'Das Kreuz', 'Steinburg', 'Dunkelkeller', 'Eisgrotte', 'Schmetterling', 'Rosenhof', 'Zaubertore', 'Goldmine', 'Diamant', 'Blaue Stadt', 'Saeulenhalle', 'Lavakeller', 'Smaragd', 'Holzscheune', 'Zauberschloss'],
    rocks: ['Freier Raum', 'Schwarzes Loch', 'Vier Saeulen', 'Drehbalken', 'Zwei Mauern', 'Wanderwaende', 'Deckel', 'Riesenbrocken', 'Kreuz', 'Kristalljagd', 'Ecken', 'Meteorschauer', 'Stufen', 'Vier Kammern', 'Truemmerfeld', 'Enger Raum'],
    shield: ['Heimatland', 'Himmelsinsel', 'Zwei Fluegel', 'Bergdoerfer', 'Ostwacht', 'Untertassen', 'Mitte', 'Meteorkoenig', 'Wueste', 'Von der Seite', 'Schwarze Nacht', 'Gummimeteore', 'Eismeer', 'Himmelsdrache', 'Drei Werfer', 'Fahrender Werfer'],
    crawler: ['Wildwuchs', 'Heckengarten', 'Beete', 'Teich', 'Raute', 'Zwillinge', 'Spaliere', 'Raupenkoenigin', 'Kreuzweg', 'Nachtgarten', 'Gitter', 'Raupenschwarm', 'Hexenringe', 'Eichelsturm', 'Steingarten'],
    bricks: ['Mauer 1', 'Schieber', 'Mauer 2', 'Karussell', 'Mauer 3', 'Steinmonster', 'Mauer 4', 'Lawine', 'Mauer 5', 'Flipper', 'Mauer 6', 'Festung', 'Mauer 7', 'Zaubertore', 'Mauer 8', 'Pendel', 'Mauer 9', 'Spirale', 'Mauer 10', 'Bienen']
      .concat(numbered('Mauer', 30).slice(10)),
    siege: ['Pyramide', 'Zangengriff', 'Block', 'Karussell', 'Zwei Trupps', 'Nachtwurm', 'Raute', 'Sturzflug', 'Schachbrett', 'Kuerbiskoenig', 'Trichter', 'Geisterstunde', 'Saeulen', 'Huepfkuerbisse', 'Stern', 'Nachtregen', 'Zangen', 'Festung'],
  };
  // ---------------- levels: 10 easy, 10 medium, 10 hard, all open from the start ----------------
  const TIERS = [{ name: 'EINFACH', col: '#6bff9a' }, { name: 'MITTEL', col: '#ffd23b' }, { name: 'SCHWER', col: '#ff3b6b' }];
  // which of the levels 1..30 have been beaten (versions up to 3.1 only stored the highest one in a row)
  const wonList = (id) => store.get('won_' + id, null) || Array.from({ length: store.get('done_' + id, 0) }, (_, i) => i + 1);
  const inTier = (won, t) => won.filter(l => Math.floor((l - 1) / 10) === t).length;
  const starsOf = (won) => [0, 1, 2].filter(t => inTier(won, t) === 10).length; // one star per finished difficulty
  const mapFor = (id, level) => (level - 1) % MAPS[id].length + 1;
  function difficulty(level) {
    if (!level) return null;
    const tier = Math.floor((level - 1) / 10), step = (level - 1) % 10;
    return { tier, step, name: TIERS[tier].name + ' ' + (step + 1),
      pace: [1.05, 1.25, 1.48][tier] + step * [0.015, 0.018, 0.022][tier], // how fast the enemy side moves
      lives: [2, step < 5 ? 2 : 1, 1][tier] };
  }
  function play(level, map) {
    cur.level = level; cur.map = map; cur.choosing = false;
    restart(); sfx.coin();
  }
  function chooseMap(tab) {
    const id = cur.def.id, names = MAPS[id], won = wonList(id);
    // open on the difficulty you are playing, else the first one not finished yet
    if (tab === undefined) tab = cur.level ? Math.floor((cur.level - 1) / 10) : cur.map ? 3 : Math.max(0, [0, 1, 2].find(t => inTier(won, t) < 10) ?? 2);
    cur.paused = true; cur.choosing = true;
    const tabs = [...TIERS.map(t => t.name), 'FREI'].map((n, i) => `<button class="${i === tab ? '' : 'alt'}" data-tab="${i}">${n}</button>`).join('');
    let list, note, many = '';
    if (tab < 3) {
      const first = tab * 10 + 1, suggest = Array.from({ length: 10 }, (_, k) => first + k).find(l => !won.includes(l));
      list = Array.from({ length: 10 }, (_, k) => {
        const level = first + k;
        return `<button class="${level === suggest ? '' : 'alt'}" data-level="${level}"><b>${k + 1}</b>${won.includes(level) ? '★' : names[mapFor(id, level) - 1]}</button>`;
      }).join('');
      const have = inTier(won, tab);
      note = have === 10 ? 'Alle 10 geschafft!' : `${have} von 10 geschafft. ` + ['Hier geht es los.', 'Tipp: erst in EINFACH üben.', 'Sehr schwer! Besser erst die anderen üben.'][tab];
    } else {
      const last = store.get('map_' + id, 1);
      list = names.map((n, i) => `<button class="${i + 1 === last ? '' : 'alt'}" data-n="${i + 1}"><b>${i + 1}</b>${n}</button>`).join('');
      note = 'Freies Spiel: so lange du willst.'; if (names.length > 24) many = ' many';
    }
    showOverlay(`<div class="row small"><button class="alt" id="mapBack">◀ Zurück</button></div><h2 style="color:${tab < 3 ? TIERS[tab].col : 'var(--cool)'}">${tab < 3 ? TIERS[tab].name : 'FREI'}</h2><div class="tabs">${tabs}</div><div class="note">${note}</div><div class="maps${many}">${list}</div>`);
    $('mapBack').onclick = () => { sfx.click(); goMenu(); };
    $('overlay').querySelectorAll('.tabs button').forEach(b => { b.onclick = () => { sfx.click(); chooseMap(+b.dataset.tab); }; });
    $('overlay').querySelectorAll('.maps button').forEach(b => {
      b.onclick = () => {
        if (b.dataset.level) play(+b.dataset.level, mapFor(id, +b.dataset.level));
        else { store.set('map_' + id, +b.dataset.n); play(0, +b.dataset.n); }
      };
    });
  }
  // a game calls api.clear() when the level's goal is reached
  function levelDone() {
    if (!cur || cur.over || !cur.level) return;
    cur.over = true; Music.stop();
    const id = cur.def.id, level = cur.level, inst = cur.inst, d = difficulty(level), score = inst.score || 0;
    const won = wonList(id), fresh = !won.includes(level);
    if (fresh) { won.push(level); store.set('won_' + id, won); }
    if (score > store.get('best_' + id, 0)) store.set('best_' + id, score);
    sfx.win();
    setTimeout(() => {
      if (!cur || cur.inst !== inst || !cur.over) return;
      const news = !fresh ? '' : won.length === 30 ? '<div class="big">ALLE 30 LEVEL GESCHAFFT!</div>' : inTier(won, d.tier) === 10 ? `<div class="big" style="color:${TIERS[d.tier].col}">ALLE ${TIERS[d.tier].name} GESCHAFFT!</div>` : '';
      showOverlay(`<h2 style="color:${TIERS[d.tier].col}">GESCHAFFT!</h2><div class="big">${d.name}</div><div class="note">Score ${score}</div>${news}<div class="row">${level < 30 ? '<button id="next">Nächstes Level</button>' : ''}<button class="alt" id="again">Nochmal</button></div><div class="row"><button class="alt" id="toMaps">Level-Liste</button><button class="alt" id="toMenu">Menu</button></div>`);
      if (level < 30) $('next').onclick = () => play(level + 1, mapFor(id, level + 1));
      $('again').onclick = restart; $('toMaps').onclick = () => chooseMap(); $('toMenu').onclick = goMenu; armOverlay();
    }, 900);
  }
  function startOn(n) { cur.inst.start(n); cur.map = n; }
  function openGame(def, pushHash = true) {
    $('menu').hidden = true; $('game').hidden = false;
    $('gTitle').textContent = def.title;
    const c = def.controls;
    padMode = c.pad || 'none'; diagonals = padMode === 'three' || !!c.diagonals;
    const padEl = $('pad'), names = c.labels; padEl.className = names ? 'named' : padMode === 'four' ? '' : padMode; padEl.hidden = padMode === 'none';
    padEl.querySelector('.u').textContent = names ? names.up : '▲'; padEl.querySelector('.d').textContent = names ? names.down : '▼';
    const ba = document.querySelector('.btn.a'), bb = document.querySelector('.btn.b');
    ba.textContent = c.a || ''; ba.hidden = !c.a; bb.textContent = c.b || ''; bb.hidden = !c.b;
    $('hint').textContent = c.hint || '';
    $('controls').classList.toggle('two', !!(c.a && c.b));
    $('controls').style.justifyContent = padMode === 'none' ? 'center' : (padMode === 'slider' || (!c.a && !c.b) ? 'center' : 'space-between');
    cur = { def, inst: null, buf: null, scan: null, paused: false, over: false };
    layout();
    restart();
    if (pushHash) { chooseMap(); try { location.hash = 'play-' + def.id; } catch (e) { /* ignore */ } }
  }
  function restart() {
    hideOverlay();
    input.taps.length = 0; input.slider = null; $('knob').style.left = '39%'; // knob starts where the paddle does
    cur.over = false; cur.paused = false;
    cur.startBest = store.get('best_' + cur.def.id, 0);
    const d = difficulty(cur.level);
    cur.inst = cur.def.create(makeApi(cur.def, false, d));
    Show.reset(cur.def.w, cur.def.h);
    Music.stop();
    if (cur.map) startOn(cur.map); // "play again" stays on the map you picked
    Music.play(cur.def.id, cur.inst.theme || 0);
    sfx.start();
    if (d) Show.fx.shout(d.name, TIERS[d.tier].col);
  }
  function closeGame() {
    keepBest(); cur = null; pointers.clear(); recomputeTouch();
    $('game').hidden = true; $('menu').hidden = false; renderMenu(); Music.play('menu');
  }
  function goMenu() { if (location.hash) history.back(); else closeGame(); }
  addEventListener('hashchange', () => {
    if (location.hash || !cur) return;
    if (!cur.paused && !cur.over) { location.hash = 'play-' + cur.def.id; togglePause(true); } else closeGame();
  });

  const table = (id) => store.get('top_' + id, store.get('best_' + id, 0) > 0 ? [['PAPA', store.get('best_' + id, 0)]] : []);
  const tableHtml = (list, mine) => '<ol class="top">' + list.map((e, i) => `<li class="${i === mine ? 'me' : ''}"><span>${i + 1}.</span><b>${e[0]}</b><em>${e[1]}</em></li>`).join('') + '</ol>';
  function armOverlay() { const o = $('overlay'); o.classList.add('wait'); setTimeout(() => o.classList.remove('wait'), 800); }
  function gameOver(score) {
    if (!cur || cur.over) return;
    cur.over = true; Music.stop();
    const id = cur.def.id, key = 'best_' + id, best = cur.startBest, isNew = score > best;
    const list = table(id);
    let mine = -1;
    if (score > 0) {
      let at = list.findIndex(e => score > e[1]); if (at < 0) at = list.length;
      if (at < 5) { mine = at; list.splice(at, 0, [store.get('initials', 'PAPA'), score]); list.length = Math.min(5, list.length); store.set('top_' + id, list); }
    }
    if (score > store.get(key, 0)) store.set(key, score);
    if (isNew) sfx.record(); else sfx.over();
    const stars = starsOf(wonList(id)), d = difficulty(cur.level);
    const head = `<h2>${isNew ? 'NEUER REKORD!' : 'GAME OVER'}</h2><div class="note">${d ? d.name + ' nicht geschafft' : 'Freies Spiel'}</div><div class="big">Score ${score}</div><div class="stars">${'★'.repeat(stars)}<i>${'★'.repeat(3 - stars)}</i></div>`;
    const result = () => {
      showOverlay(head + tableHtml(list, mine) + '<div class="row"><button id="again">Play again</button></div><div class="row"><button class="alt" id="toMaps">Level-Liste</button><button class="alt" id="toMenu">Menu</button></div>');
      $('again').onclick = restart; $('toMaps').onclick = () => chooseMap(); $('toMenu').onclick = goMenu; armOverlay();
    };
    if (mine < 0) { result(); return; }
    // arcade style: enter your name for the table
    const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ ', name = (list[mine][0] + '    ').slice(0, 4).split('');
    showOverlay(head + '<div class="note">Trag dich ein:</div><div class="letters">' + name.map((c, i) => `<div><button data-i="${i}" data-d="-1">▲</button><b id="l${i}">${c}</b><button data-i="${i}" data-d="1">▼</button></div>`).join('') + '</div><div class="row"><button id="ok">OK</button></div>');
    $('overlay').querySelectorAll('.letters button').forEach(btn => {
      btn.onclick = () => { const i = +btn.dataset.i; name[i] = ABC[(ABC.indexOf(name[i]) + +btn.dataset.d + ABC.length) % ABC.length]; $('l' + i).textContent = name[i]; sfx.tick(); };
    });
    $('ok').onclick = () => { const n = name.join('').trim() || 'PAPA'; list[mine][0] = n; store.set('top_' + id, list); store.set('initials', n); sfx.coin(); result(); };
    armOverlay();
  }
  // a high score also counts when the game is left or interrupted before GAME OVER
  function keepBest() {
    if (!cur || !cur.inst || cur.over) return;
    const key = 'best_' + cur.def.id, s = cur.inst.score || 0;
    if (s > store.get(key, 0)) store.set(key, s);
  }
  function togglePause(force) {
    if (!cur || cur.over || cur.choosing) return;
    keepBest();
    const was = cur.paused;
    cur.paused = force === undefined ? !cur.paused : force;
    if (cur.paused) Music.stop(); else Music.play(cur.def.id, cur.inst.theme || 0);
    if (cur.paused !== was && !document.hidden) sfx[cur.paused ? 'pause' : 'resume']();
    if (cur.paused) {
      showOverlay(`<h2 style="color:var(--cool)">PAUSED</h2><div class="note">${cur.def.help || ''}</div>
        <div class="row"><button id="resume">Continue</button><button class="alt" id="toMenu">Menu</button></div>
        <div class="row small"><button class="alt" id="sndT"></button><button class="alt" id="musT"></button></div>`);
      $('resume').onclick = () => togglePause(false); $('toMenu').onclick = goMenu;
      const names = () => { $('sndT').textContent = 'Sound: ' + (soundOn ? 'ON' : 'OFF'); $('musT').textContent = 'Musik: ' + (Music.on ? 'ON' : 'OFF'); };
      $('sndT').onclick = () => { setSound(!soundOn); names(); }; $('musT').onclick = () => { Music.toggle(); names(); }; names();
    } else hideOverlay();
  }
  function showOverlay(html) { const o = $('overlay'); o.classList.remove('wait'); o.innerHTML = html; o.hidden = false; }
  function hideOverlay() { $('overlay').hidden = true; $('overlay').innerHTML = ''; }
  function setSound(v) { soundOn = v; store.set('sound', v); if (v) sfx.blip(); else if (ac) ac.suspend(); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (cur) togglePause(true); Music.stop(); } else if (!cur) Music.play('menu');
  });

  // ---------------- main loop ----------------
  const DT = 1 / 60; let acc = 0, last = 0, menuT = 0, tick = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    const el = Math.min(0.1, (t - last) / 1000 || 0); last = t; tick++;
    if (!cur || !cur.inst) { if (!$('menu').hidden) animateMenu(el); return; }
    if (!cur.paused) {
      acc += el; let n = 0;
      while (acc >= DT && n < 5) {
        acc -= DT; n++;
        if (Show.frozen(DT)) continue; // a heavy hit holds the picture for a moment
        if (!cur.over) { stepInput(); cur.inst.update(DT); input.taps.length = 0; }
        if (!cur) return;
        Show.step(DT, cur.inst.score || 0);
      }
      if (n === 5) acc = 0;
      if (!cur.over && cur.inst.theme !== undefined) Music.play(cur.def.id, cur.inst.theme);
    }
    const c = cv(), ctx = c.getContext('2d'), b = cur.buf.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0); b.imageSmoothingEnabled = false; b.globalAlpha = 1;
    b.fillStyle = '#000'; b.fillRect(0, 0, cur.def.w, cur.def.h);
    cur.inst.draw(b);
    Show.draw(b);
    const k = c.width / cur.def.w, sh = cur.paused ? 0 : Show.shake;
    const sx = Math.round((Math.random() - 0.5) * sh * 2 * k), sy = Math.round((Math.random() - 0.5) * sh * 2 * k);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(cur.buf, sx, sy, c.width, c.height);
    Show.glow(ctx, cur.buf, sx, sy, c.width, c.height);
    ctx.drawImage(cur.scan, 0, 0, c.width, c.height);
  }

  // ---------------- menu ----------------
  const COLORS = { hop: '#6bff9a', girder: '#ffb03a', swarm: '#3bc8ff', tower: '#ff3b6b', maze: '#ffd23b', rocks: '#b47bff', shield: '#ff8a1f', crawler: '#8bff4a', bricks: '#ff6bd8', siege: '#35d8c0' };
  let cards = [], nextCard = 0;
  function demo(card) { // a silent copy of the game that plays behind its card
    const def = card.def; card.age = 0; card.done = false;
    card.inst = def.create(Object.assign(makeApi(def, true), { preview: true, over: () => { card.done = true; } }));
    for (let i = 0; i < (def.previewFrames || 40) && !card.done; i++) card.inst.update(DT);
  }
  function paint(card) {
    const def = card.def, bx = card.buf.getContext('2d');
    bx.fillStyle = '#000'; bx.fillRect(0, 0, def.w, def.h); card.inst.draw(bx);
    const x = card.cv.getContext('2d'), top = def.h * 0.12, sc = Math.min(320 / def.w, 200 / (def.h - top)), pw = def.w * sc, ph = (def.h - top) * sc; // cut the score line, keep the player
    x.imageSmoothingEnabled = true; // smooth: keeps small text readable when shrunk
    x.fillStyle = '#000'; x.fillRect(0, 0, 320, 200);
    x.drawImage(card.buf, 0, top, def.w, def.h - top, (320 - pw) / 2, (200 - ph) / 2, pw, ph);
  }
  function animateMenu(el) {
    menuT += el;
    if (tick % 2 === 0) Show.menuSky($('sky'), menuT);
    let done = 0;
    for (let n = 0; n < cards.length && done < 2; n++) {
      const card = cards[nextCard = (nextCard + 1) % cards.length];
      const r = card.cv.getBoundingClientRect(); if (!card.inst || r.bottom < 0 || r.top > innerHeight) continue;
      done++;
      try { for (let i = 0; i < 4 && !card.done; i++) card.inst.update(DT); card.age += 4; if (card.done || card.age > 900) demo(card); paint(card); } catch (e) { console.error('preview', card.def.id, e); card.inst = null; }
    }
  }
  function renderMenu() {
    const list = $('list'); list.innerHTML = ''; cards = [];
    let total = 0;
    games.forEach(def => {
      const b = document.createElement('button'); b.className = 'card'; b.style.setProperty('--c', COLORS[def.id] || '#3bc8ff');
      const pc = document.createElement('canvas'); pc.width = 320; pc.height = 200;
      b.appendChild(pc);
      const nm = label(def.title, 2, '#fff', '#d8284f'); nm.className = 'name'; b.appendChild(nm);
      const best = store.get('best_' + def.id, 0), won = wonList(def.id), done = won.length, stars = starsOf(won); total += stars;
      b.insertAdjacentHTML('beforeend', `<div class="kinds">${done} / 30 LEVEL</div><div class="best">BEST ${best}</div><div class="stars">${'★'.repeat(stars)}<i>${'★'.repeat(3 - stars)}</i></div>`);
      b.onclick = () => { audio(); sfx.coin(); openGame(def); };
      list.appendChild(b);
      const buf = document.createElement('canvas'); buf.width = def.w; buf.height = def.h;
      const card = { def, cv: pc, buf, inst: null };
      cards.push(card);
      try { demo(card); paint(card); } catch (e) { console.error('preview', def.id, e); }
    });
    $('total').textContent = '★ ' + total + ' / ' + games.length * 3 + (total === games.length * 3 ? '  ARCADE-MEISTER!' : '');
    $('soundBtn').textContent = 'Sound: ' + (soundOn ? 'ON' : 'OFF');
    $('musicBtn').textContent = 'Musik: ' + (Music.on ? 'ON' : 'OFF');
  }

  window.Arcade = {
    register(def) { games.push(def); },
    games,
    boot() {
      bindControls();
      try { $('logo').appendChild(label("DAD'S ARCADE", 4, '#ffd23b', '#ff3b6b')); } catch (e) { /* ignore */ }
      $('backBtn').onclick = () => { sfx.click(); goMenu(); };
      $('pauseBtn').onclick = () => togglePause();
      $('soundBtn').onclick = () => { setSound(!soundOn); renderMenu(); if (soundOn) Music.play('menu'); };
      $('musicBtn').onclick = () => { if (Music.toggle()) Music.play('menu'); renderMenu(); };
      // browsers only allow sound after a touch
      addEventListener('pointerdown', () => { audio(); if (!cur && !document.getElementById('intro') && !Music.playing) Music.play('menu'); });
      if (location.hash) { try { history.replaceState(null, '', location.pathname); } catch (e) { location.hash = ''; } }
      renderMenu();
      requestAnimationFrame(frame);
      if (!/[?&]nointro/.test(location.search)) Show.intro(() => Music.play('menu'));
    },
    audio: () => { const a = audio(); return a && { ac: a, master }; },
    sfx, vibrate,
    draw: { label, text, textWidth, disc },
    clampX: (x, half, w) => Math.max(half, Math.min(w - half, x)),
    _open: (id) => openGame(games.find(g => g.id === id), false), // used by tests
    _cur: () => cur,
    _input: input,
    _level: (id, level) => { openGame(games.find(g => g.id === id), false); play(level, mapFor(id, level)); },
  };
})();
