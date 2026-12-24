/* The show around the games: particles, screen shake, combo shouts, glow, music, the opening scene and the menu sky.
   Everything here is drawn and synthesised in code, no picture or sound files. */
(function () {
  'use strict';
  const A = () => window.Arcade;
  const TAU = Math.PI * 2, R = Math.random;
  const RAINBOW = ['#ff3b6b', '#ff8a1f', '#ffd23b', '#6bff9a', '#3bc8ff', '#b47bff'];
  const FIRE = ['#ffffff', '#ffe24a', '#ff8a1f', '#ff3b3b'];

  // big pixel-font text, any size
  const labels = new Map();
  function big(ctx, s, cx, cy, k, color, shadow = '#000') {
    const key = s + color + shadow; let c = labels.get(key);
    if (!c) { c = A().draw.label(s, 1, color, shadow); if (labels.size > 120) labels.clear(); labels.set(key, c); }
    const w = c.width * k, h = c.height * k;
    ctx.drawImage(c, Math.round(cx - w / 2), Math.round(cy - h / 2), Math.round(w), Math.round(h));
  }

  // ---------------- particles ----------------
  function Sparks(max) {
    let list = [];
    return {
      add(p) { if (list.length >= max) list.shift(); list.push(Object.assign({ x: 0, y: 0, vx: 0, vy: 0, g: 0, life: 0.6, t: 0, size: 2, color: '#fff' }, p)); },
      burst(x, y, colors, n = 16, speed = 90, g = 120) {
        const cs = Array.isArray(colors) ? colors : [colors, '#ffffff'];
        for (let i = 0; i < n; i++) { const a = R() * TAU, v = speed * (0.3 + R()); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25, g, life: 0.35 + R() * 0.45, size: R() < 0.3 ? 3 : 2, color: cs[i % cs.length] }); }
      },
      step(dt) { for (const p of list) { p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; } list = list.filter(p => p.t < p.life); },
      draw(ctx) {
        for (const p of list) {
          const k = 1 - p.t / p.life, s = Math.max(1, Math.round(p.size * (0.4 + k * 0.6)));
          ctx.fillStyle = p.color; ctx.globalAlpha = Math.min(1, k * 2);
          ctx.fillRect(Math.round(p.x), Math.round(p.y), s, s);
        }
        ctx.globalAlpha = 1;
      },
      clear() { list = []; },
      get size() { return list.length; },
    };
  }

  // ---------------- effects on top of a running game ----------------
  const SHOUTS = [[3, 'SUPER!'], [5, 'MEGA!'], [8, 'WAHNSINN!'], [12, 'UNGLAUBLICH!'], [18, 'PAPA-POWER!'], [28, 'LEGENDE!']];
  const sparks = Sparks(420);
  let W = 224, H = 288, shake = 0, freeze = 0, flashA = 0, flashC = '#fff', combo = 0, comboT = 0, party = 0, partyNext = 0, clock = 0;
  let rings = [], pops = [], shout = null, spot = null, lastScore = 0;

  const fx = {
    burst(x, y, colors = FIRE, n = 16, speed = 90, g = 120) { sparks.burst(x, y, colors, n, speed, g); },
    ring(x, y, color = '#ffffff', r = 22) { rings.push({ x, y, color, r, t: 0 }); },
    shake(n) { shake = Math.min(8, Math.max(shake, n)); },
    stop(s) { freeze = Math.max(freeze, s); },
    flash(color = '#ffffff', a = 0.5) { flashC = color; flashA = Math.max(flashA, a); },
    shout(s, color) { shout = { s, t: 0, color }; },
    // something was destroyed here: explosion, ring, and one step up the combo
    hit(x, y, colors = FIRE, opts = {}) {
      sparks.burst(x, y, colors, opts.n || (opts.big ? 34 : 14), opts.big ? 130 : 85);
      fx.ring(x, y, Array.isArray(colors) ? colors[1] || colors[0] : colors, opts.big ? 34 : 16);
      if (opts.big) { fx.shake(5); fx.stop(0.07); fx.flash('#ffffff', 0.35); }
      combo++; comboT = 1.8;
      const s = SHOUTS.find(q => q[0] === combo); if (s) { fx.shout(s[1]); A().sfx.combo(SHOUTS.indexOf(s)); }
      if (!opts.noPop) spot = { x, y };
    },
    fireworks(sec = 2) { party = Math.max(party, sec); },
  };

  function reset(w, h) { W = w; H = h; sparks.clear(); rings = []; pops = []; shout = null; spot = null; shake = freeze = flashA = combo = comboT = party = 0; lastScore = 0; }
  // the games only make sounds; the show listens to them so that every game gets the matching effect
  const onSound = {
    boom() { fx.shake(4); },
    rock(size) { fx.shake(size); },
    die() { fx.shake(7); fx.flash('#ff1f3b', 0.6); fx.stop(0.12); combo = 0; },
    hurt() { fx.shake(3); fx.flash('#ff1f3b', 0.3); combo = 0; },
    splash() { fx.shake(4); },
    squash() { fx.shake(5); },
    kick() { fx.shake(2); fx.stop(0.05); },
    punch() { fx.shake(1.5); fx.stop(0.035); },
    clang() { fx.shake(1); },
    firework() { fx.shake(2); },
    power() { fx.flash('#ffd23b', 0.4); },
    life() { fx.flash('#6bff9a', 0.4); fx.shout('EXTRA LEBEN!', '#6bff9a'); },
    gong() { fx.shake(5); fx.flash('#ff8a1f', 0.35); },
    win() { fx.fireworks(1.8); fx.flash('#ffffff', 0.45); music.faster(); },
  };
  function heard(name, args) { const f = onSound[name]; if (f) f(...args); }

  function step(dt, score) {
    clock += dt;
    if (score > lastScore && spot) pops.push({ x: spot.x, y: spot.y, s: '+' + (score - lastScore), t: 0 });
    lastScore = score; spot = null;
    sparks.step(dt);
    for (const r of rings) r.t += dt; rings = rings.filter(r => r.t < 0.35);
    for (const p of pops) p.t += dt; pops = pops.filter(p => p.t < 0.8);
    if (shout) { shout.t += dt; if (shout.t > 1.2) shout = null; }
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
    if (party > 0) {
      party -= dt; partyNext -= dt;
      if (partyNext <= 0) { partyNext = 0.16; const x = 20 + R() * (W - 40), y = 30 + R() * H * 0.45, c = RAINBOW[Math.floor(R() * 6)]; sparks.burst(x, y, [c, '#ffffff', c], 30, 95, 90); fx.ring(x, y, c, 20); }
    }
    shake = Math.max(0, shake - dt * 22); flashA = Math.max(0, flashA - dt * 2.6);
  }
  function draw(ctx) {
    for (const r of rings) {
      const k = r.t / 0.35, rad = 3 + r.r * k; ctx.fillStyle = r.color; ctx.globalAlpha = 1 - k;
      for (let i = 0, n = Math.round(rad * 3); i < n; i++) { const a = i / n * TAU; ctx.fillRect(Math.round(r.x + Math.cos(a) * rad), Math.round(r.y + Math.sin(a) * rad), 1, 1); }
      ctx.globalAlpha = 1;
    }
    sparks.draw(ctx);
    for (const p of pops) big(ctx, p.s, A().clampX(p.x, p.s.length * 4, W), p.y - 6 - p.t * 22, 1, p.t < 0.12 ? '#ffffff' : '#ffd23b');
    if (combo >= 3) big(ctx, 'COMBO X' + combo, W / 2, H * 0.2, 1, RAINBOW[combo % 6]);
    if (shout) {
      const t = shout.t, k = t < 0.14 ? 4 - t / 0.14 * 2 : 2, fit = Math.min(k, (W - 8) / (shout.s.length * 6));
      if (t < 0.95 || Math.floor(t * 20) % 2) big(ctx, shout.s, W / 2, H * 0.3, fit, shout.color || RAINBOW[Math.floor(clock * 14) % 6], '#2a0a3a');
    }
    if (flashA > 0.02) { ctx.globalAlpha = Math.min(0.6, flashA); ctx.fillStyle = flashC; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  }

  // ---------------- glow: bright things bleed light, like an old tube screen ----------------
  const glowC = document.createElement('canvas');
  function glow(ctx, buf, x, y, w, h) {
    const gw = Math.max(1, Math.round(buf.width / 3)), gh = Math.max(1, Math.round(buf.height / 3));
    if (glowC.width !== gw || glowC.height !== gh) { glowC.width = gw; glowC.height = gh; }
    const g = glowC.getContext('2d');
    g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = true; g.drawImage(buf, 0, 0, gw, gh);
    g.globalCompositeOperation = 'multiply'; g.drawImage(glowC, 0, 0); g.drawImage(glowC, 0, 0); // only the bright parts stay
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 0.55;
    ctx.drawImage(glowC, x, y, w, h); ctx.restore();
  }

  // ---------------- music: original loops, built from a chord row and a seed ----------------
  const SONGS = {
    menu: { bpm: 112, root: 57, scale: 'minor', chords: [0, 5, 2, 6], seed: 7 },
    hop: { bpm: 126, root: 60, scale: 'major', chords: [0, 3, 4, 0], seed: 11 },
    girder: { bpm: 134, root: 55, scale: 'major', chords: [0, 4, 5, 3], seed: 23 },
    swarm: { bpm: 140, root: 52, scale: 'minor', chords: [0, 5, 6, 4], seed: 31 },
    tower: { bpm: 120, root: 50, scale: 'penta', chords: [0, 0, 3, 2], seed: 43 },
    maze: { bpm: 130, root: 58, scale: 'major', chords: [0, 5, 1, 4], seed: 5 },
    rocks: { bpm: 100, root: 45, scale: 'minor', chords: [0, 0, 5, 4], seed: 59 },
    shield: { bpm: 108, root: 48, scale: 'minor', chords: [0, 3, 5, 4], seed: 61 },
    crawler: { bpm: 128, root: 53, scale: 'minor', chords: [0, 2, 3, 4], seed: 71 },
    bricks: { bpm: 124, root: 57, scale: 'major', chords: [0, 2, 3, 4], seed: 83 },
    siege: { bpm: 118, root: 47, scale: 'minor', chords: [0, 6, 5, 4], seed: 97 },
  };
  const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], penta: [0, 3, 5, 7, 10] };
  const music = (function () {
    let on = true, song = null, id = null, timer = null, next = 0, pos = 0, out = null, extra = 0, noise = null;
    try { on = JSON.parse(localStorage.getItem('music') || 'true'); } catch (e) { /* keep on */ }
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    function seeded(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }
    function compose(def) {
      const rnd = seeded(def.seed * 7919 + 1), sc = SCALES[def.scale], bars = [];
      const note = (deg) => def.root + sc[((deg % sc.length) + sc.length) % sc.length] + 12 * Math.floor(deg / sc.length);
      // one two-bar tune, sung again over every chord pair; degrees count from the chord
      const motif = []; let d = 4;
      for (let i = 0; i < 32; i++) {
        const strong = i % 4 === 0;
        if (rnd() < (strong ? 0.85 : i % 2 ? 0.14 : 0.45)) { d = strong ? [0, 2, 4, 7][Math.floor(rnd() * 4)] : Math.max(-1, Math.min(9, d + (rnd() < 0.5 ? -1 : 1))); motif.push(d); } else motif.push(null);
      }
      for (let b = 0; b < 8; b++) {
        const c = def.chords[b % 4];
        for (let i = 0; i < 16; i++) {
          let m = motif[(b % 2) * 16 + i];
          if (b === 7 && i >= 8) m = i % 2 ? null : 7 - (i - 8) / 2; // run down into the repeat
          bars.push({ lead: m === null ? null : note(c + m + sc.length), bass: [0, 3, 6, 8, 11, 14].includes(i) ? note(c - sc.length) - (i === 8 ? 0 : 12) + (i % 3 === 2 ? 12 : 0) : null, arp: b >= 4 && i % 2 === 0 ? note(c + [0, 2, 4, 2][(i / 2) % 4] + sc.length * 2) : null });
        }
      }
      return bars;
    }
    function tone(a, t, f, dur, type, vol) {
      const o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
    }
    function drum(a, t, dur, vol, cut, type) {
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      s.buffer = noise; f.type = type; f.frequency.value = cut;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(f); f.connect(g); g.connect(out); s.start(t, R() * 0.5); s.stop(t + dur + 0.02);
    }
    function pump() {
      const au = A().audio(); if (!au || !song) return;
      const a = au.ac;
      if (!out || out.context !== a) {
        out = a.createGain(); out.gain.value = 0.6; out.connect(au.master);
        noise = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
      }
      const step = 60 / (SONGS[id].bpm + extra) / 4;
      if (next < a.currentTime) next = a.currentTime + 0.05;
      while (next < a.currentTime + 0.15) {
        const n = song[pos % song.length], i = pos % 16;
        if (n.lead !== null) tone(a, next, hz(n.lead), step * 1.7, 'square', 0.045);
        if (n.bass !== null) tone(a, next, hz(n.bass), step * 1.8, 'triangle', 0.16);
        if (n.arp !== null) tone(a, next, hz(n.arp), step * 0.9, 'square', 0.018);
        if (i === 0 || i === 8 || (i === 10 && pos % 32 > 15)) { tone(a, next, 110, 0.09, 'sine', 0.22); }
        if (i === 4 || i === 12) drum(a, next, 0.09, 0.08, 1800, 'bandpass');
        if (i % 2 === 0) drum(a, next, 0.025, i % 4 === 2 ? 0.035 : 0.018, 7000, 'highpass');
        next += step; pos++;
      }
    }
    function hush() { clearInterval(timer); timer = null; if (out) { try { out.disconnect(); } catch (e) { /* gone */ } out = null; } }
    return {
      get on() { return on; },
      get playing() { return timer !== null; },
      play(name) {
        const same = name === id && timer !== null;
        if (!same) { hush(); id = SONGS[name] ? name : 'menu'; song = compose(SONGS[id]); pos = 0; next = 0; extra = 0; }
        if (on && timer === null) timer = setInterval(pump, 30);
      },
      stop: hush,
      faster() { extra = Math.min(36, extra + 4); },
      toggle() { on = !on; try { localStorage.setItem('music', JSON.stringify(on)); } catch (e) { /* ignore */ } if (!on) hush(); return on; },
      _compose: compose, SONGS,
    };
  })();

  // ---------------- a low-resolution full screen canvas for the menu sky and the opening scene ----------------
  function screenCanvas(c) {
    const w = 180, h = Math.round(w * innerHeight / Math.max(1, innerWidth));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return x;
  }
  const winter = () => { const m = new Date().getMonth(); return m === 11 || m === 0; };
  const stars = Array.from({ length: 90 }, () => ({ x: R(), y: R(), z: 0.2 + R() * 0.8 }));
  const flakes = Array.from({ length: 60 }, () => ({ x: R(), y: R(), v: 0.02 + R() * 0.05, p: R() * TAU }));
  function snow(ctx, w, h, t) {
    ctx.fillStyle = '#ffffff';
    for (const f of flakes) { const y = ((f.y + t * f.v) % 1) * h, x = ((f.x + Math.sin(t * 0.7 + f.p) * 0.02 + 1) % 1) * w; ctx.globalAlpha = 0.25 + f.v * 8; ctx.fillRect(x, y, f.v > 0.05 ? 2 : 1, f.v > 0.05 ? 2 : 1); }
    ctx.globalAlpha = 1;
  }
  function sky(ctx, w, h, t) {
    const bands = ['#07060f', '#0b0820', '#120b2e', '#1d0e3c', '#2c1048', '#44124e'];
    const hor = Math.round(h * 0.66);
    bands.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, Math.floor(i * hor / bands.length), w, Math.ceil(hor / bands.length) + 1); });
    for (const s of stars) { if (s.y < 0.64 && Math.sin(t * 2 * s.z + s.x * 40) > -0.6) { ctx.fillStyle = s.z > 0.7 ? '#ffffff' : '#8f88c8'; ctx.fillRect(s.x * w, s.y * h, 1, 1); } }
    // a striped setting sun and a grid running towards the player
    const cx = w / 2, r = 34;
    for (let dy = -r; dy < 0; dy++) { if (dy > -16 && (dy + 100 + Math.floor(t * 5)) % 5 < 2) continue; const half = Math.floor(Math.sqrt(r * r - dy * dy)); ctx.fillStyle = dy < -20 ? '#ffd23b' : dy < -9 ? '#ff8a1f' : '#ff3b6b'; ctx.fillRect(cx - half, hor + dy, half * 2, 1); }
    ctx.fillStyle = '#0a0618'; ctx.fillRect(0, hor, w, h - hor);
    ctx.fillStyle = '#c23bd8';
    for (let i = 0; i < 9; i++) { const k = ((i + t * 1.2) % 9) / 9, y = hor + (h - hor) * k * k; ctx.globalAlpha = 0.25 + k * 0.6; ctx.fillRect(0, Math.round(y), w, 1); }
    ctx.globalAlpha = 0.55;
    for (let i = -8; i <= 8; i++) for (let y = hor; y < h; y += 2) { const k = (y - hor) / (h - hor), x = cx + i * (6 + k * 46); if (x >= 0 && x < w) ctx.fillRect(Math.round(x), y, 1, 2); }
    ctx.globalAlpha = 1; ctx.fillStyle = '#3bc8ff'; ctx.fillRect(0, hor, w, 1);
  }
  function menuSky(c, t) { const x = screenCanvas(c); sky(x, c.width, c.height, t); if (winter()) snow(x, c.width, c.height, t); }

  // ---------------- the opening scene ----------------
  function intro(done) {
    const el = document.createElement('div'); el.id = 'intro';
    const c = document.createElement('canvas'); el.appendChild(c); document.body.appendChild(el);
    const sp = Sparks(600), xmas = winter();
    let t = 0, on = false, last = 0, next = 0, raf = 0, shake = 0, stage = 0;
    const line1 = xmas ? 'FROHE' : 'READY,', line2 = xmas ? 'WEIHNACHTEN,' : 'PLAYER', line3 = 'PAPA!';
    const finish = () => { cancelAnimationFrame(raf); el.remove(); done(); };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!on) { on = true; t = 0; A().audio(); A().sfx.warp(); }
      else if (t > 1.2) { A().sfx.start(); finish(); }
    });
    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; t += dt;
      const x = screenCanvas(c), w = c.width, h = c.height;
      x.setTransform(1, 0, 0, 1, 0, 0);
      if (!on) { // the dark machine, waiting for a coin
        x.fillStyle = '#05040a'; x.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 3) { x.fillStyle = '#0c0a18'; x.fillRect(0, y, w, 1); }
        if (Math.floor(t * 2) % 2 === 0) big(x, 'TIPPEN!', w / 2, h * 0.5, 3, '#ffd23b', '#5a2a00');
        big(x, 'MUENZE EINWERFEN', w / 2, h * 0.5 + 28, 1, '#9a94c4');
        return;
      }
      x.save();
      if (shake > 0) { shake = Math.max(0, shake - dt * 30); x.translate(Math.round((R() - 0.5) * shake * 2), Math.round((R() - 0.5) * shake * 2)); }
      if (t < 1.4) { // warp flight
        x.fillStyle = '#03020a'; x.fillRect(-9, -9, w + 18, h + 18);
        const sp2 = t * t * 1.6;
        for (const s of stars) {
          const a = s.x * TAU, d = ((s.y + sp2 * s.z) % 1), len = 2 + sp2 * 26 * d;
          x.fillStyle = RAINBOW[Math.floor(s.z * 17) % 6];
          for (let i = 0; i < len; i += 2) { const rr = d * h * 0.7 - i; if (rr > 0) x.fillRect(w / 2 + Math.cos(a) * rr, h / 2 + Math.sin(a) * rr, 1 + (d > 0.6), 1 + (d > 0.6)); }
        }
      } else {
        sky(x, w, h, t);
        if (stage === 0) { stage = 1; shake = 9; A().sfx.boom(); A().sfx.gong(); music.play('menu'); sp.burst(w / 2, h * 0.2, FIRE, 90, 160, 80); A().vibrate(120); }
        const k = Math.min(1, (t - 1.4) / 0.25), zoom = 3 + (1 - k) * 9;
        big(x, "DAD'S", w / 2, h * 0.14, zoom, '#ffd23b', '#ff3b6b');
        big(x, 'ARCADE', w / 2, h * 0.14 + 28, zoom, '#ffd23b', '#ff3b6b');
        const say = (s, y, scale, at) => {
          const n = Math.floor((t - at) * 18); if (n <= 0) return;
          const part = s.slice(0, n), full = s.length * 6 * scale;
          [...part].forEach((ch, i) => { if (ch !== ' ') big(x, ch, w / 2 - full / 2 + i * 6 * scale + 3 * scale, y + Math.sin(t * 5 + i * 0.6) * 1.5, scale, xmas ? ['#ffffff', '#ff4b5c', '#6bff9a'][(i + Math.floor(t * 3)) % 3] : RAINBOW[(i + Math.floor(t * 6)) % 6], '#1a0526'); });
        };
        say(line1, h * 0.38, 3, 2.3); say(line2, h * 0.38 + 26, 2, 2.7); say(line3, h * 0.38 + 54, 4, 3.5);
        if (t > 2.3 && stage === 1) { stage = 2; A().sfx.win(); }
        if (t > 3.5 && stage === 2) { stage = 3; shake = 6; A().sfx.boom(); A().sfx.coin(); A().vibrate(90); }
        next -= dt;
        if (t > 3.5 && next <= 0) { next = 0.3 + R() * 0.3; const fx2 = 20 + R() * (w - 40), fy = h * 0.06 + R() * h * 0.5, col = RAINBOW[Math.floor(R() * 6)]; sp.burst(fx2, fy, [col, '#ffffff', col], 46, 85, 60); if (t < 9) A().sfx.firework(); }
        if (xmas) snow(x, w, h, t);
        sp.step(dt); sp.draw(x);
        if (t > 4.6 && Math.floor(t * 2) % 2 === 0) big(x, 'TIPPEN ZUM SPIELEN', w / 2, h * 0.9, 1, '#ffffff');
      }
      x.restore();
    }
    raf = requestAnimationFrame(frame);
  }

  window.Show = {
    fx, reset, step, draw, glow, heard, music, intro, menuSky, big, Sparks,
    get shake() { return shake; },
    frozen(dt) { if (freeze > 0) { freeze -= dt; return true; } return false; },
    get combo() { return combo; },
  };
})();
