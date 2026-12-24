/* Music: every game has its own style, every map its own tune. All composed by a few rules and synthesised here; no sound files. */
(function () {
  'use strict';
  const R = Math.random;
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], dorian: [0, 2, 3, 5, 7, 9, 10],
    mixo: [0, 2, 4, 5, 7, 9, 10], desert: [0, 1, 4, 5, 7, 8, 10], penta: [0, 2, 4, 7, 9],
    yo: [0, 2, 5, 7, 9], insen: [0, 1, 5, 7, 8], hira: [0, 2, 3, 7, 8], // Japanese five-note scales
  };
  // drum lines are one bar of sixteen steps; bass: r = root, o = octave up, f = fifth
  const STYLES = {
    menu: { bpm: 108, root: 57, scale: 'minor', lead: ['soft', 'saw'], prog: [[0, 5, 2, 6]], bass: 'synth', line: 'r..r..r.o..r..r.', drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.' }, pad: true, density: 0.42, echo: 0.3 },
    hop: { bpm: 122, root: 60, scale: 'major', lead: ['whistle', 'pluck'], prog: [[0, 3, 4, 0], [0, 5, 3, 4], [0, 1, 4, 0]], bass: 'round', line: 'r...f...r...f...', drums: { kick: 'x.......x.......', wood: '....x..x....x...', shaker: 'x.x.x.x.x.x.x.x.' }, chop: 'pluck', swing: 0.28, density: 0.5 },
    girder: { bpm: 126, root: 55, scale: 'mixo', lead: ['square', 'brass'], prog: [[0, 0, 3, 4], [0, 6, 3, 0], [0, 3, 6, 4]], bass: 'funk', line: 'r..o..r.f.o...r.', drums: { kick: 'x.....x.x.......', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.', clank: '..........x.....' }, density: 0.48 },
    swarm: { bpm: 140, root: 52, scale: 'minor', lead: ['saw', 'square'], prog: [[0, 5, 6, 4], [0, 0, 5, 6], [0, 3, 5, 6]], bass: 'synth', line: 'rrorrrorrrorrror', drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.' }, arp: 'square', density: 0.4, echo: 0.25 },
    tower: { bpm: 100, root: 50, scale: 'insen', lead: ['koto', 'flute'], prog: [[0, 0, 3, 0], [0, 2, 3, 0], [0, 3, 0, 2]], bass: 'drone', line: 'r.......f.......', drums: { taiko: 'x.....x.x.......', wood: '....x.......x.x.' }, arp: 'koto', sparse: true, density: 0.4, echo: 0.32 },
    maze: { bpm: 128, root: 58, scale: 'dorian', lead: ['marimba', 'square'], prog: [[0, 3, 0, 4], [0, 5, 1, 4], [0, 1, 3, 4]], bass: 'round', line: 'r...r...f...o...', drums: { kick: 'x.......x.......', hat: '..x...x...x...x.', wood: '....x.......x...' }, chop: 'pluck', swing: 0.4, density: 0.52 },
    rocks: { bpm: 80, root: 45, scale: 'minor', lead: ['bell', 'theremin'], prog: [[0, 0, 5, 4], [0, 6, 5, 6], [0, 3, 0, 4]], bass: 'drone', line: 'r..r............', drums: { kick: 'x..x............', hat: '........x.......' }, pad: true, density: 0.2, echo: 0.45 },
    shield: { bpm: 104, root: 48, scale: 'minor', lead: ['brass', 'soft'], prog: [[0, 3, 5, 4], [0, 5, 3, 4], [0, 6, 5, 4]], bass: 'round', line: 'r...r...r...r.f.', drums: { kick: 'x.......x.......', snare: '....x..x....xxxx', hat: '................' }, pad: true, density: 0.34, echo: 0.3 },
    crawler: { bpm: 124, root: 53, scale: 'harmonic', lead: ['marimba', 'pluck'], prog: [[0, 3, 4, 0], [0, 5, 4, 4], [0, 0, 3, 4]], bass: 'round', line: 'r..f..r..f..o...', drums: { kick: 'x.....x.........', wood: '..x...x...x...xx', shaker: '....x.......x...' }, swing: 0.2, density: 0.55 },
    bricks: { bpm: 124, root: 57, scale: 'major', lead: ['square', 'saw'], prog: [[0, 5, 3, 4], [0, 2, 3, 4], [5, 3, 0, 4]], bass: 'funk', line: 'r.o.r.o.r.o.r.o.', drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.' }, chop: 'saw', density: 0.45 },
    siege: { bpm: 112, root: 47, scale: 'harmonic', lead: ['theremin', 'organ'], prog: [[0, 6, 5, 4], [0, 3, 0, 4], [0, 1, 0, 4]], bass: 'synth', line: 'r...f...r...f...', drums: { kick: 'x.......x.......', snare: '............x...', wood: '..x...x...x...x.' }, arp: 'organ', density: 0.34, echo: 0.35 },
  };
  // maps with a theme of their own get a matching sound
  const themed = {
    tower: [
      { scale: 'yo', bpm: 96, lead: ['flute', 'koto'] }, // bamboo grove
      { scale: 'insen', bpm: 104, lead: ['koto', 'flute'] }, // sunset temple
      { scale: 'insen', bpm: 82, lead: ['flute', 'bell'], drums: { taiko: 'x...............', wood: '........x.......' } }, // snow pass
      { scale: 'hira', bpm: 90, lead: ['bell', 'koto'], echo: 0.55 }, // crystal cave
      { scale: 'insen', bpm: 126, lead: ['koto', 'brass'], drums: { taiko: 'x..x..x.x..x.xx.', wood: '....x.......x...' } }, // dragon palace
      { scale: 'yo', bpm: 100, lead: ['koto', 'flute'], swing: 0.15 }, // cherry garden
      { scale: 'insen', bpm: 138, lead: ['koto', 'saw'], drums: { taiko: 'x.x.x..xx.x.x.xx', wood: '....x.......x...' } }, // volcano
      { scale: 'hira', bpm: 76, lead: ['flute', 'koto'], drums: { taiko: 'x...............' }, echo: 0.5 }, // moon bridge
      { scale: 'insen', bpm: 148, lead: ['koto', 'flute'], drums: { taiko: 'xx..x.x.xx..x.xx', snare: '............x...' } }, // thunder peak
      { scale: 'yo', bpm: 118, lead: ['bell', 'koto'], drums: { taiko: 'x.....x.x.....x.', wood: '....x.......x...', shaker: '..x...x...x...x.' }, pad: true }, // sky throne
    ],
    hop: [
      {}, // town
      { scale: 'penta', bpm: 108, lead: ['pluck', 'whistle'] }, // wide river
      { scale: 'mixo', bpm: 136, drums: { kick: 'x...x...x...x...', shaker: 'xxxxxxxxxxxxxxxx', wood: '..x...x...x...x.' } }, // rail yard: chugging
      { scale: 'dorian', bpm: 100, lead: ['soft', 'bell'], echo: 0.4, pad: true }, // night highway
      { bpm: 112, lead: ['bell', 'whistle'], drums: { shaker: 'x.x.x.x.x.x.x.x.', kick: 'x.......x.......' } }, // winter
      { scale: 'minor', bpm: 96, lead: ['marimba', 'theremin'], swing: 0.35 }, // swamp
      { scale: 'desert', bpm: 116, lead: ['pluck', 'flute'] }, // desert
      { scale: 'mixo', bpm: 144, lead: ['square', 'brass'], chop: 'saw' }, // city rush
      { scale: 'penta', bpm: 100, lead: ['marimba', 'flute'], echo: 0.35 }, // lily lake
      { bpm: 132, lead: ['brass', 'whistle'] }, // big station
      { scale: 'dorian', bpm: 118, lead: ['marimba', 'whistle'], drums: { taiko: 'x..x....x.......', wood: '..x...xx..x...x.', shaker: 'x.x.x.x.x.x.x.x.' } }, // jungle
      { scale: 'harmonic', bpm: 140, lead: ['saw', 'brass'] }, // fire night
    ],
  };
  const SHIFT = [0, 5, -2, 3, 7, 2, -4, 4, -1, 6, 1, -3];
  const PACE = [0, 6, -8, 10, -4, 14, -12, 4, 8, -6, 12, 2];
  function seeded(s) { s = (s % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // ---------------- composing ----------------
  function style(id, map) {
    const base = STYLES[id] || STYLES.menu, own = (themed[id] || [])[map];
    const s = Object.assign({ swing: 0, echo: 0.12 }, base);
    if (map && !own) { s.root = base.root + SHIFT[map % SHIFT.length]; s.bpm = base.bpm + PACE[map % PACE.length]; if (map % 2) s.lead = [base.lead[1], base.lead[0]]; }
    if (own) { Object.assign(s, own); s.root = base.root + SHIFT[map % SHIFT.length]; }
    return s;
  }
  function compose(id, map = 0) {
    const s = style(id, map), sc = SCALES[s.scale], n = sc.length;
    const rnd = seeded((id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 100003) * 131 + map * 7919 + 3);
    for (let i = 0; i < 5; i++) rnd();
    const note = (deg) => s.root + sc[((deg % n) + n) % n] + 12 * Math.floor(deg / n);
    const prog = s.prog[map % s.prog.length];
    const tones = [0, 2, 4, n];
    // two-bar ideas; every note is a step away from the last one or a chord tone
    function idea(busy) {
      const out = []; let d = tones[Math.floor(rnd() * 3)];
      for (let i = 0; i < 32; i++) {
        const strong = i % 4 === 0, chance = busy * (strong ? 2 : i % 2 ? 0.35 : 1.1);
        if (rnd() < Math.min(0.95, chance)) { d = strong && rnd() < 0.6 ? tones[Math.floor(rnd() * 4)] : Math.max(-2, Math.min(n + 4, d + (rnd() < 0.5 ? -1 : 1) * (rnd() < 0.2 ? 2 : 1))); out.push(d); } else out.push(null);
      }
      return out;
    }
    const A = idea(s.density), B = idea(s.density * 1.15), C = idea(s.density * 0.75);
    const form = [A, A, B, A, C, C, B, A]; // sixteen bars
    const steps = [];
    form.forEach((phrase, part) => {
      for (let bar = 0; bar < 2; bar++) {
        const chord = prog[(part * 2 + bar) % prog.length], b = part * 2 + bar;
        for (let i = 0; i < 16; i++) {
          let m = phrase[bar * 16 + i];
          if (b === 15 && i >= 8) m = i % 2 ? null : n - (i - 8) / 2; // run home into the repeat
          const lead = m === null ? null : note(chord + m + n);
          const c = s.line[i], bass = c === '.' ? null : note(chord + (c === 'f' ? Math.round(n * 0.6) : 0) - n) + (c === 'o' ? 0 : -12);
          let len = 1; if (lead !== null) while (len < 8 && i + len < 16 && phrase[bar * 16 + i + len] === null) len++;
          const step = { lead, len, voice: s.lead[part >= 4 && part < 6 ? 1 : 0], bass, drums: [] };
          for (const k in s.drums) if (s.drums[k][i] === 'x') step.drums.push(k);
          if (s.arp && part % 4 >= 2 && i % (s.sparse ? 4 : 2) === (s.sparse ? 2 : 0)) step.arp = note(chord + [0, 2, 4, 2][(i >> 1) % 4] + n * 2);
          if (s.chop && i % 8 === 4) step.chop = [note(chord + n), note(chord + 2 + n), note(chord + 4 + n)];
          if (s.pad && i === 0) step.pad = [note(chord), note(chord + 2), note(chord + 4)];
          steps.push(step);
        }
      }
    });
    return { style: s, steps, step: 60 / s.bpm / 4 };
  }

  // ---------------- instruments ----------------
  function Band(a, dest, echo) {
    const out = a.createGain(); out.gain.value = 0.62; out.connect(dest);
    const delay = a.createDelay(1), back = a.createGain(), wet = a.createGain();
    delay.delayTime.value = 0.23; back.gain.value = 0.32; wet.gain.value = echo;
    delay.connect(back); back.connect(delay); delay.connect(wet); wet.connect(out);
    const noise = a.createBuffer(1, a.sampleRate, a.sampleRate);
    { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; }
    function env(t, dur, vol, attack = 0.006, send) {
      const g = a.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(out); if (send) g.connect(delay); return g;
    }
    function osc(t, f, dur, type, to, opts = {}) {
      const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
      if (opts.glide) o.frequency.exponentialRampToValueAtTime(opts.glide, t + (opts.glideTime || 0.06));
      if (opts.detune) o.detune.value = opts.detune;
      if (opts.vib) { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = opts.vib; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * (opts.depth || 0.012), t + dur * 0.6); l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur); }
      o.connect(to); o.start(t); o.stop(t + dur + 0.02);
    }
    function filtered(t, dur, from, to, dest2) { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); f.connect(dest2); return f; }
    function hiss(t, dur, vol, type, freq, q = 1, attack = 0.003, send) {
      const src = a.createBufferSource(), f = a.createBiquadFilter(); src.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
      src.connect(f); f.connect(env(t, dur, vol, attack, send)); src.start(t, R() * 0.6); src.stop(t + dur + 0.02);
    }
    const voices = {
      square: (t, f, d) => osc(t, f, d, 'square', env(t, d, 0.05, 0.006, true)),
      soft: (t, f, d) => { const e = env(t, d * 1.2, 0.13, 0.03, true); osc(t, f, d * 1.2, 'triangle', e, { vib: 5 }); },
      saw: (t, f, d) => { const e = filtered(t, d, 4200, 900, env(t, d, 0.05, 0.008, true)); osc(t, f, d, 'sawtooth', e, { detune: -7 }); osc(t, f, d, 'sawtooth', e, { detune: 7 }); },
      brass: (t, f, d) => { const e = filtered(t, d, 700, 2400, env(t, d * 1.1, 0.07, 0.04, true)); osc(t, f, d * 1.1, 'sawtooth', e, { vib: 5.5, depth: 0.006 }); osc(t, f / 2, d * 1.1, 'square', e); },
      pluck: (t, f, d) => { const e = filtered(t, 0.25, 3600, 500, env(t, 0.32, 0.13, 0.003, true)); osc(t, f, 0.32, 'sawtooth', e); },
      koto: (t, f, d) => { // sharp pluck, a little bend into the note, long ring
        const ring = Math.max(0.5, d * 1.6), e = filtered(t, ring, 5200, 420, env(t, ring, 0.17, 0.002, true));
        osc(t, f * 1.035, ring, 'sawtooth', e, { glide: f, glideTime: 0.05 }); osc(t, f * 2, ring * 0.35, 'triangle', env(t, ring * 0.35, 0.05, 0.002));
        hiss(t, 0.02, 0.07, 'highpass', 3500);
      },
      flute: (t, f, d) => { // bamboo flute: breathy, slow to speak, wavering
        const len = Math.max(0.35, d * 1.25), e = env(t, len, 0.15, 0.09, true);
        osc(t, f * 0.97, len, 'sine', e, { glide: f, glideTime: 0.12, vib: 5.2, depth: 0.018 }); osc(t, f * 2, len, 'sine', env(t, len, 0.022, 0.1));
        hiss(t, len * 0.8, 0.035, 'bandpass', f * 2, 3, 0.06, true);
      },
      whistle: (t, f, d) => osc(t, f * 2, d, 'sine', env(t, d, 0.085, 0.02, true), { vib: 6, depth: 0.008 }),
      bell: (t, f, d) => { const len = Math.max(0.7, d * 2); osc(t, f * 2, len, 'sine', env(t, len, 0.08, 0.002, true)); osc(t, f * 5.52, len * 0.4, 'sine', env(t, len * 0.4, 0.025, 0.002, true)); },
      marimba: (t, f, d) => { osc(t, f, 0.28, 'sine', env(t, 0.28, 0.2, 0.002, true)); osc(t, f * 4, 0.07, 'sine', env(t, 0.07, 0.06, 0.001)); },
      theremin: (t, f, d) => { const len = Math.max(0.3, d * 1.4); osc(t, f * 0.9, len, 'sine', env(t, len, 0.13, 0.07, true), { glide: f, glideTime: 0.1, vib: 6.5, depth: 0.025 }); },
      organ: (t, f, d) => { for (const [k, v] of [[1, 0.06], [2, 0.035], [3, 0.018]]) osc(t, f * k, d, 'sine', env(t, d, v, 0.015, true)); },
    };
    const basses = {
      round: (t, f, d) => osc(t, f, d * 1.8, 'triangle', env(t, d * 1.8, 0.22)),
      synth: (t, f, d) => osc(t, f, d * 1.5, 'sawtooth', filtered(t, d * 1.5, 900, 180, env(t, d * 1.5, 0.13))),
      funk: (t, f, d) => osc(t, f, d * 1.4, 'square', filtered(t, d * 1.4, 1400, 160, env(t, d * 1.4, 0.13))),
      drone: (t, f, d) => { osc(t, f, d * 7, 'triangle', env(t, d * 7, 0.19, 0.04)); osc(t, f * 1.5, d * 7, 'sine', env(t, d * 7, 0.04, 0.2)); },
    };
    const drums = {
      kick: (t) => osc(t, 140, 0.12, 'sine', env(t, 0.12, 0.3, 0.002), { glide: 45, glideTime: 0.1 }),
      snare: (t) => { hiss(t, 0.11, 0.1, 'bandpass', 1900, 0.8); osc(t, 190, 0.06, 'triangle', env(t, 0.06, 0.07)); },
      hat: (t) => hiss(t, 0.03, 0.04, 'highpass', 7500),
      shaker: (t) => hiss(t, 0.05, 0.028, 'bandpass', 5200, 2, 0.015),
      wood: (t) => osc(t, 1100, 0.04, 'triangle', env(t, 0.04, 0.09, 0.001, true)),
      clank: (t) => { for (const f of [1320, 1986]) osc(t, f, 0.16, 'triangle', env(t, 0.16, 0.04, 0.001, true)); },
      taiko: (t) => { osc(t, 130, 0.42, 'sine', env(t, 0.42, 0.42, 0.003, true), { glide: 52, glideTime: 0.14 }); hiss(t, 0.09, 0.1, 'lowpass', 700, 0.7, 0.002, true); },
    };
    return {
      play(n, t, step, s) {
        if (n.lead !== null) voices[n.voice](t, hz(n.lead), step * Math.min(4, n.len) * 0.95);
        if (n.bass !== null) basses[s.bass](t, hz(n.bass), step);
        if (n.arp) voices[s.arp](t, hz(n.arp), step * 1.2);
        if (n.chop) for (const m of n.chop) osc(t, hz(m), 0.09, s.chop === 'saw' ? 'sawtooth' : 'triangle', env(t, 0.09, 0.03));
        if (n.pad) { const e = filtered(t, step * 16, 900, 700, env(t, step * 16, 0.035, step * 4)); for (const m of n.pad) { osc(t, hz(m), step * 16, 'sawtooth', e, { detune: -6 }); osc(t, hz(m), step * 16, 'sawtooth', e, { detune: 6 }); } }
        for (const d of n.drums) drums[d](t);
      },
      close() { try { out.disconnect(); delay.disconnect(); } catch (e) { /* gone */ } },
    };
  }

  // ---------------- playing ----------------
  let on = true, song = null, key = '', timer = null, next = 0, pos = 0, band = null;
  try { on = JSON.parse(localStorage.getItem('music') || 'true'); } catch (e) { /* keep on */ }
  function pump() {
    const au = window.Arcade.audio(); if (!au || !song) return;
    const a = au.ac;
    if (!band) band = Object.assign(Band(a, au.master, song.style.echo), { ac: a });
    if (next < a.currentTime) next = a.currentTime + 0.05;
    while (next < a.currentTime + 0.2) {
      const i = pos % song.steps.length;
      band.play(song.steps[i], next + (i % 4 === 2 ? song.style.swing * song.step : 0), song.step, song.style);
      next += song.step; pos++;
    }
  }
  function hush() { clearInterval(timer); timer = null; if (band) { band.close(); band = null; } }
  window.Music = {
    get on() { return on; },
    get playing() { return timer !== null; },
    get now() { return key; },
    play(id, map = 0) {
      const want = (STYLES[id] ? id : 'menu') + ':' + map;
      if (want !== key) { hush(); key = want; song = compose(STYLES[id] ? id : 'menu', map); pos = 0; next = 0; }
      if (on && timer === null) timer = setInterval(pump, 30);
    },
    stop: hush,
    toggle() { on = !on; try { localStorage.setItem('music', JSON.stringify(on)); } catch (e) { /* ignore */ } if (!on) hush(); return on; },
    compose, styles: STYLES,
    // used by tests: play a tune into any audio context
    render(a, id, map, seconds, at = 0, level = 0.9) {
      const sng = compose(id, map), g = a.createGain(); g.gain.value = level; g.connect(a.destination);
      const b = Band(a, g, sng.style.echo);
      for (let i = 0; i * sng.step < seconds; i++) b.play(sng.steps[i % sng.steps.length], at + 0.05 + i * sng.step + (i % 4 === 2 ? sng.style.swing * sng.step : 0), sng.step, sng.style);
    },
  };
})();
