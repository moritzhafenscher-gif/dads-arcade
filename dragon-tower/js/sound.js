// The ears of the game. createSound() is silent and cheap until unlock() is called inside the first click or key.
// What flows (wind, leaves, cloth) is a loop steered in update(); what hits is a short buffer started by event().
//   event(name, { x, y, z, force 0..1, surface, arc, kind })   no x = at the hero
//   step   surface stone|stairs|wood|leaves|earth (or a material name; left out = taken from the path), kind = who walks
//   swing  call it at the start of `active`; force = weight 0..1, arc from MOVES
import { gust } from './wind.js';
import { rng, TOWER_BODY, PIECES } from './route.js';
import { createMusic } from './sound-music.js';

const { min, max, abs, sin, cos, hypot, exp } = Math, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = u => (u = cl(u)) * u * (3 - 2 * u);
// name: [level, share sent to the room, metres at which it is at full level]
const MIX = {
  stone: [.4, .3, 4.5], stair: [.44, .32, 4.5], wood: [.4, .3, 4.5], leaf: [.34, .14, 4.5], earth: [.36, .14, 4.5], creak: [.12, .35, 4.5], rattle: [.075, .2, 4.5], rattleBig: [.16, .25, 5], giant: [.52, .5, 8], land: [.62, .35, 5],
  swing: [.55, .12, 4.5], swingBig: [.62, .14, 5], swingBoss: [.44, .2, 7], thrust: [.26, .1, 4.5], puff: [.3, .1, 4.5], shoot: [.3, .2, 6],
  clang: [1.35, .55, 6], block: [1.3, .3, 5], break: [1.15, .5, 6], armour: [1.2, .28, 5], flesh: [1.15, .16, 5], hit: [.95, .2, 5],
  grunt: [.32, .2, 5], hurt: [.34, .2, 5], die: [.36, .3, 5], roar: [.66, .75, 11], breath: [.16, .3, 5], gate: [.7, .6, 8], gong: [.62, .6, 14], drink: [.3, .1, 5], heart: [.4, 0, 9], tick: [.2, 0, 9], koto: [.4, .5, 9],
  bird: [.035, 1.6, 9], bell: [.1, 1.1, 9],
};
const MUSIC = { koto: .31, flute: .17, odaiko: .68, chu: .75, shime: .95, rim: .5, biwa: .6, conch: .42, clap: .5 };
const GROUND = { stone: 'stone', brick: 'stone', granite: 'stone', rock: 'stone', plaster: 'stone', rooftile: 'stone', metal: 'stone', paved: 'stone', tower: 'stone', keep: 'stone', arena: 'stone', court: 'stone', stairs: 'stair', stair: 'stair', wood: 'wood', planks: 'wood', gap: 'wood', leaves: 'leaf', leaf: 'leaf', earth: 'earth', dirt: 'earth' };
const ROOMS = ['rmOpen', 'rmGate', 'rmCourt'], LOOPS = ['wind', 'ear', 'leaves', 'cloth', 'howl', 'drone'], VOICES = 44, AHEAD = .3;
const GAPS = PIECES.filter(p => p.kind === 'gap');

export function createSound({ context = null, seed = 20261031, mute = [] } = {}) { // context and mute: only for tests
  const r = rng(seed), bank = {}, lastTake = {}, voices = [], notes = [], stat = { sounds: 0, longest: 0, events: 0, stolen: 0 };
  let rooms = 1, C = context, N = null, music = null, worker = null, started = false, vMaster = .8, vMusic = .7, done = false;
  let resolveReady; const ready = new Promise(res => resolveReady = res);
  let lx = 0, ly = 0, lz = 0, yaw = 0, piece = null, inGate = 0, dip = -9, air = 0, nextBird = 4, nextBell = 16, nextHeart = 0, nextBreath = 0, bossNow = false;

  const gainNode = (to, v = 1) => { const g = C.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (to, type, f, q = .5) => { const b = C.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; try { b.frequency.automationRate = 'k-rate'; } catch {} b.connect(to); return b; }; // once a block is enough and far cheaper
  // a steered number: writes to the audio thread only when it has really changed
  const steer = (param, v0) => ({ p: param, v: (param.value = v0) });
  const go = (k, v, tau = .06) => { if (abs(v - k.v) > .004 * abs(k.v) + 1e-5) { k.v = v; k.p.setTargetAtTime(v, C.currentTime, tau); } };

  function build() {
    N = {}; const out = C.createWaveShaper(), curve = new Float32Array(4097); // last guard: straight up to .6, then bends and never passes .87 (-1.2 dB)
    for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 2, a = abs(x); curve[i] = Math.sign(x) * (a < .6 ? a : .6 + .27 * Math.tanh((a - .6) / .27)); }
    out.curve = curve; out.connect(C.destination); const pre = gainNode(out, .53); // the curve covers -2..2; a touch more, for the level
    const lim = C.createDynamicsCompressor(); lim.threshold.value = -7; lim.knee.value = 5; lim.ratio.value = 14; lim.attack.value = .002; lim.release.value = .14; lim.connect(pre);
    const master = gainNode(lim, vMaster * vMaster); N.master = steer(master.gain, vMaster * vMaster);
    N.world = gainNode(master); N.worldLP = filter(N.world, 'lowpass', 19000); // hits
    N.airBus = gainNode(master); N.airLP = filter(N.airBus, 'lowpass', 19000);  // what flows
    N.worldF = steer(N.worldLP.frequency, 19000); N.airF = steer(N.airLP.frequency, 19000); N.airG = steer(N.airBus.gain, 1);
    N.send = gainNode(null); N.sendG = steer(N.send.gain, rooms); N.rooms = ROOMS.map((_, i) => { const inp = gainNode(null), g = gainNode(inp, 0); inp.channelCount = 1; inp.channelCountMode = 'explicit'; const join = C.createChannelMerger(2); join.connect(N.world); N.send.connect(g); return { inp, join, k: steer(g.gain, i ? 0 : 1) }; });
    N.music = gainNode(master, vMusic * vMusic); N.musicG = steer(N.music.gain, vMusic * vMusic); N.duck = gainNode(N.music); N.music.connect(gainNode(N.send, .4)); // the music stands in the same room, so only one room has to be computed at a time
    N.loops = {}; music = createMusic(playNote, seed ^ 0x5bd1);
  }
  /** One finished sound arrives from the worker. Each is its own small task. */
  function receive({ name, k, ch }) {
    const t0 = performance.now(), b = C.createBuffer(ch.length, ch[0].length, C.sampleRate); ch.forEach((c, i) => b.copyToChannel(c, i)); (bank[name] ??= [])[k] = b; stat.sounds++;
    const room = ROOMS.indexOf(name); if (room >= 0) { delete bank[name]; if (context) { side(room, ch, 0); side(room, ch, 1); } else { setTimeout(side, 0, room, ch, 0); setTimeout(side, 40, room, ch, 1); } }
    if (LOOPS.includes(name) && !mute.includes(name)) startLoop(name, b);
    const ms = performance.now() - t0; if (ms > stat.longest) { stat.longest = ms; stat.slowest = name; }
  }
  /** Left and right of a room are two plain convolvers, so that the browser prepares each in a short task of its own. */
  function side(room, ch, i) {
    const t0 = performance.now(), b = C.createBuffer(1, ch[i].length, C.sampleRate), c = C.createConvolver(), R = N.rooms[room]; b.copyToChannel(ch[i], 0); c.normalize = false; c.channelCount = 1; c.channelCountMode = 'explicit'; c.buffer = b;
    R.inp.connect(c); c.connect(R.join, 0, i); const ms = performance.now() - t0; if (ms > stat.longest) { stat.longest = ms; stat.slowest = ROOMS[room]; }
  }
  function startLoop(name, b) {
    const src = C.createBufferSource(); src.buffer = b; src.loop = true; const L = { rate: steer(src.playbackRate, 1) }, to = name === 'drone' ? N.duck : N.airLP;
    if (name === 'leaves') { // left and right follow the gust on their own side
      const split = C.createChannelSplitter(2), join = C.createChannelMerger(2), f = filter(split, 'lowpass', 7000); src.connect(f); L.f = steer(f.frequency, 7000);
      for (const i of [0, 1]) { const g = gainNode(null, 0); split.connect(g, i); g.connect(join, 0, i); L[i ? 'r' : 'l'] = steer(g.gain, 0); } join.connect(to);
    } else { const g = gainNode(to, 0), f = filter(g, 'lowpass', 1200); src.connect(f); L.f = steer(f.frequency, 1200); L.g = steer(g.gain, 0); }
    src.start(0, r() * b.duration); N.loops[name] = L;
  }
  const take = name => { const l = bank[name]; if (!l) return null; let k = Math.floor(r() * l.length); if (k === lastTake[name] && l.length > 1) k = (k + 1) % l.length; lastTake[name] = k; return l[k] || l[0]; };

  /** Starts one short sound. p: place or null, g: extra level, o: { rate, at (s from now), sweep -1..1, lp, take } */
  function hit(name, p, g = 1, o = {}) {
    const buffer = o.take !== undefined ? bank[name]?.[o.take] : take(name), m = MIX[name]; if (!buffer || !m) return;
    const now = C.currentTime, t = now + (o.at || 0); let pan = o.pan || 0, cut = o.lp || 20000, wet = m[1];
    if (p && p.x !== undefined) {
      const dx = p.x - lx, dy = (p.y ?? ly) - ly, dz = p.z - lz, d = hypot(dx, dy, dz), side = dx * cos(yaw) - dz * sin(yaw), front = -dx * sin(yaw) - dz * cos(yaw);
      pan = .75 * side / max(d, 2.5); const fall = min(1, m[2] / max(d, .1)); g *= fall; wet *= Math.sqrt(1 / max(fall, .05)); // far things are mostly echo
      cut = min(cut, 20000 * exp(-max(0, d - 4) / 28) + 500, front < 0 ? 7500 : 20000);
    }
    g *= m[0]; if (g < .0015) return;
    if (voices.length >= VOICES) { let w = 0; for (let i = 1; i < voices.length; i++) if (voices[i].g * (voices[i].end - now) < voices[w].g * (voices[w].end - now)) w = i; const v = voices[w]; v.node.gain.setTargetAtTime(0, now, .012); v.src.stop(now + .09); voices.splice(w, 1); stat.stolen++; }
    const src = C.createBufferSource(); src.buffer = buffer; const rate = (o.rate || 1) * (o.exact ? 1 : .95 + r() * .1); src.playbackRate.value = rate;
    const amp = gainNode(null, g * (o.exact ? 1 : .86 + r() * .22)), pn = C.createStereoPanner(); let head = src; if (cut < 16000) { const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = .3; src.connect(f); head = f; }
    head.connect(amp); amp.connect(pn); pn.connect(N.worldLP); const s = gainNode(N.send, wet); pn.connect(s);
    if (o.sweep) { pn.pan.setValueAtTime(cl(pan - o.sweep * .55, -1, 1), t); pn.pan.linearRampToValueAtTime(cl(pan + o.sweep * .55, -1, 1), t + buffer.duration / rate * .7); } else pn.pan.value = cl(pan, -1, 1);
    src.start(t); const v = { src, node: amp, g, end: t + buffer.duration / rate }; voices.push(v); src.onended = () => { const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); pn.disconnect(); s.disconnect(); };
  }
  function playNote(name, k, when, g, pan, { rate = 1, bend }) {
    const l = bank[name], buffer = l && l[k % l.length]; if (!buffer) return; const t = max(when, C.currentTime + .005);
    const src = C.createBufferSource(); src.buffer = buffer; src.playbackRate.value = rate; if (bend) { src.detune.setValueAtTime(0, t + bend[1]); src.detune.linearRampToValueAtTime(bend[0] * 100, t + bend[1] + bend[2]); }
    const amp = gainNode(null, g * MUSIC[name]), pn = C.createStereoPanner(); pn.pan.value = pan; src.connect(amp); amp.connect(pn); pn.connect(N.duck); src.start(t);
    const n = { src, amp, t }; notes.push(n); src.onended = () => { notes.splice(notes.indexOf(n), 1); pn.disconnect(); };
  }
  function hush() { const t = C.currentTime; for (const n of notes) { if (n.t > t) { n.src.onended = null; n.src.stop(); n.amp.disconnect(); } else { n.amp.gain.setTargetAtTime(0, t, .25); n.src.stop(t + 2); } } for (let i = notes.length - 1; i >= 0; i--) if (notes[i].t > t) notes.splice(i, 1); }
  /** The rest steps back for a moment, so that a parry or a roar stands free. */
  function duck(depth, back) { const t = C.currentTime, p = N.duck.gain; p.cancelScheduledValues(t); p.setTargetAtTime(depth, t, .012); p.setTargetAtTime(1, t + .09, back); }

  // ---- what the game tells us ----
  const heavy = k => k === 'boss';
  const ON = {
    step(e, f) {
      const k = GROUND[e.surface] || GROUND[piece?.kind] || 'stone', far = e.kind && e.kind !== 'hero' ? .75 : 1;
      if (heavy(e.kind)) { hit('giant', e, .55 + .6 * f); hit('rattleBig', e, .5 + .7 * f, { at: .02 }); if (k === 'leaf' || k === 'wood') hit(k, e, 1, { rate: .7 }); return; }
      hit(k, e, far * (.3 + .95 * f), { rate: e.kind === 'spearman' ? .92 : 1 + .08 * (f - .5) }); if (k === 'wood' && r() < .22) hit('creak', e, .5 + f, { at: .05 });
      if (f > .3 || e.kind === 'spearman') hit('rattle', e, far * (e.kind === 'spearman' ? 1.5 : 1) * (.2 + f), { at: .012, rate: .9 });
      if (k !== 'leaf' && piece && (piece.kind === 'court' || piece.kind === 'arena') && !e.surface && r() < .3) hit('leaf', e, .5 * far); // single leaves on the yard
    },
    land(e, f) { hit(heavy(e.kind) ? 'giant' : 'land', e, .25 + 1.1 * f, { rate: 1.1 - .25 * f }); hit(GROUND[e.surface] || GROUND[piece?.kind] || 'stone', e, .5 + f); hit(heavy(e.kind) ? 'rattleBig' : 'rattle', e, .8 + 2 * f, { at: .015 }); if (!e.kind || e.kind === 'hero') dip = C.currentTime; },
    swing(e, f) {
      const big = heavy(e.kind), sweep = { slashR: -1, slashL: 1, sweep: -1, throw: .4 }[e.arc] || 0;
      if (e.arc === 'kick') return hit('puff', e, .5 + .5 * f);
      if (e.arc === 'throw') return ON.shoot(e, f);
      const n = big ? 'swingBoss' : e.arc === 'thrust' ? 'thrust' : f > .55 || e.arc === 'sweep' ? 'swingBig' : 'swing';
      hit(n, e, .55 + .65 * f, { sweep: sweep * (big ? 1.3 : 1), rate: (e.arc === 'rise' ? 1.15 : e.arc === 'over' || e.arc === 'slam' ? .92 : 1) * (1.08 - .16 * f) }); if (big && e.arc === 'thrust') hit('thrust', e, 1.2, { rate: .7 });
      if (!big && r() < (f > .55 ? .6 : .22) && (!e.kind || e.kind === 'hero')) hit('grunt', e, .5 + .5 * f);
    },
    clang(e, f) { hit('clang', e, .75 + .35 * f, { rate: heavy(e.kind) ? .9 : 1 }); if (heavy(e.kind)) hit('hit', e, .8); duck(.5, .35); },
    block(e, f) { hit('block', e, .6 + .6 * f, { rate: heavy(e.kind) ? .82 : 1 }); hit('hit', e, .3 + .6 * f); },
    warn(e) { hit('clang', e, .34, { rate: 1.75, exact: true }); hit('gong', e, .22, { rate: 1.5, exact: true }); }, // a blow that no guard can stop is coming
    break(e, f) { hit('break', e, .8 + .3 * f); duck(.55, .5); },
    flesh(e, f) { hit('flesh', e, .7 + .4 * f, { rate: 1.06 - .14 * f }); },
    armour(e, f) { hit('armour', e, .65 + .5 * f, { rate: heavy(e.kind) ? .72 : 1 }); if (heavy(e.kind)) hit('rattleBig', e, .7, { at: .02 }); },
    hit(e, f) { hit('hit', e, .55 + .65 * f, { rate: 1.1 - .2 * f }); if (f > .6) hit('rattle', e, 2, { at: .02 }); },
    hurt(e, f) { hit('hurt', e, .7 + .5 * f, { rate: VOICE[e.kind] || 1 }); },
    grunt(e, f) { hit('grunt', e, .6 + .6 * f, { rate: VOICE[e.kind] || 1 }); },
    die(e) { if (heavy(e.kind)) { hit('roar', e, .6, { rate: .8 }); hit('rattleBig', e, 1.4, { at: .9, rate: .8 }); } else hit('die', e, 1, { rate: VOICE[e.kind] || 1 }); hit('rattle', e, 2, { at: .12 }); },
    roar(e, f) { hit('roar', e, .7 + .4 * f); duck(.45, .9); },
    gong(e) { hit('gong', e, 1, { exact: true }); hush(); music.sting('gong', C.currentTime); },
    shoot(e, f) { hit('shoot', e, .7 + .5 * f, { sweep: .3 }); }, whoosh(e, f) { hit('puff', e, .5 + .7 * f); if (f > .3) hit('rattle', e, .8); },
    gate(e) { hit('gate', e, 1, { exact: true }); }, drink(e) { hit('drink', e, 1); }, heal(e) { [4, 6, 7, 9].forEach((k, i) => hit('koto', e, .5 + .08 * i, { take: k, at: i * .085, exact: true })); },
    victory() { hush(); music.sting('victory', C.currentTime); }, death() { hush(); music.sting('death', C.currentTime); },
    ui(e) { hit('tick', null, 1, { take: e.kind === 'ok' ? 0 : e.kind === 'back' ? 2 : 1, exact: true }); },
  };
  const bossAt = {}, VOICE = { hero: 1, ronin: .9, spearman: .82, shadow: 1.14, boss: .58 }, NONE = {}, recent = {};

  const api = {
    /** Call it inside a click or key handler. Resolves when the context runs; the sounds follow within seconds. */
    async unlock() {
      if (!C) { const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!A) return false; try { C = new A({ sampleRate: 48000, latencyHint: 'interactive' }); } catch { C = new A(); } }
      if (!started) {
        started = true; build(); worker = new Worker(new URL('./sound-worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = e => { if (e.data.done) { done = true; resolveReady(true); worker = null; } else receive(e.data); }; worker.onerror = e => { console.warn('sound: worker failed', e.message || ''); resolveReady(false); }; worker.postMessage({ rate: C.sampleRate });
        if (!context && globalThis.document) document.addEventListener('visibilitychange', () => { if (document.hidden) C.suspend(); else C.resume(); }); // a hidden tab is silent
      }
      if (!context && C.state !== 'running') await C.resume(); return true;
    },
    /** Resolves when every sound is there (true) or cannot be made (false). */
    ready,
    /** 0..1 each, as the sliders stand (they are squared here, which the ear hears as even). */
    setVolume(master, mus) { vMaster = cl(master); vMusic = cl(mus ?? vMusic); if (N) { go(N.master, vMaster * vMaster, .03); go(N.musicG, vMusic * vMusic, .03); } },
    /** Below .2 the rooms fall silent and cost nothing; they are the dearest part of the sound. */
    setDetail(d) { rooms = d < .2 ? 0 : 1; if (N) go(N.sendG, rooms); },
    event(name, e = NONE) {
      if (!N || !ON[name]) return; const t = C.currentTime, key = name + (e.kind || ''); if (name !== 'step' && t - (recent[key] ?? -9) < .025) return; recent[key] = t; // the same blow told twice
      if (e.kind === 'boss' && e.x !== undefined) { bossAt.x = e.x; bossAt.y = e.y; bossAt.z = e.z; }
      stat.events++; ON[name](e, cl(e.force ?? .6));
    },
    update(dt, st) {
      if (!N) return; const now = C.currentTime, L = N.loops, s = st.s ?? 0, speed = st.speed || 0, time = st.time ?? now, combat = cl(st.combat || 0);
      if (st.listener) { lx = st.listener.x; ly = st.listener.y; lz = st.listener.z; yaw = st.listener.yaw || 0; }
      const q = st.piece; piece = typeof q === 'number' ? PIECES[q] : typeof q === 'string' ? PIECES.find(p => p.id === q) : q || null;
      // where: gatehouse, yard or open mountain, each crossing over within a metre
      inGate = 0; let court = 0; if (piece) { if (piece.kind === 'tower') inGate = ss(TOWER_BODY / 2 + .5 - abs(s - (piece.s0 + piece.s1) / 2)); else if (piece.kind === 'court' || piece.kind === 'arena') court = ss(min(s - piece.s0, piece.s1 - s)); }
      go(N.rooms[0].k, (1 - inGate) * (1 - court)); go(N.rooms[1].k, .95 * inGate); go(N.rooms[2].k, .8 * court * (1 - inGate));
      const low = st.hp !== undefined && st.hp < .3 && st.hp > 0 ? 1 - st.hp / .3 : 0; // near death the world draws back
      go(N.worldF, (19000 - 9500 * inGate) * (1 - .4 * low)); go(N.airF, 19000 * exp(-3 * inGate) * (1 - .8 * low)); go(N.airG, 1 - .45 * inGate);
      // air
      const flying = st.ground === false; air += ((flying ? 1 : 0) - air) * min(1, dt / .07); const drop = 1 - .75 * exp(-(now - dip) / .22);
      const g = gust(lx, lz, time), rx = cos(yaw) * 10, rz = -sin(yaw) * 10, gl = gust(lx - rx, lz - rz, time), gr = gust(lx + rx, lz + rz, time), v = cl(speed / 5.2, 0, 2.5), quiet = 1 - .35 * combat;
      let hole = 0; for (const p of GAPS) hole = max(hole, 1 - max(0, abs(s - (p.s0 + p.s1) / 2) - 3) / 7);
      if (L.wind) { go(L.wind.g, (.05 + .25 * g) * quiet * drop); go(L.wind.f, 350 + 1500 * g); go(L.wind.rate, .9 + .2 * g, .1); }
      if (L.ear) { const u = v * v * (.75 + .5 * g); go(L.ear.g, (.17 * u + air * (.07 + .09 * v)) * drop); go(L.ear.f, 300 + 1500 * v + 1800 * air * (.4 + v)); go(L.ear.rate, .85 + .2 * v + .12 * air, .1); }
      if (L.cloth) { go(L.cloth.g, (.075 * v + .1 * air * v) * drop); go(L.cloth.f, 1500 + 2600 * v); }
      if (L.leaves) { const wood = piece && piece.kind === 'arena' ? .7 : 1; go(L.leaves.l, wood * quiet * (.012 + .3 * gl * gl), .1); go(L.leaves.r, wood * quiet * (.012 + .3 * gr * gr), .1); go(L.leaves.f, 3500 + 9000 * g); }
      if (L.howl) { const h = max(inGate, .8 * cl(hole)); go(L.howl.g, h * (.1 + .36 * g)); go(L.howl.f, 900); go(L.howl.rate, .88 + .3 * g, .1); }
      if (L.drone) { go(L.drone.g, st.boss ? .1 + .1 * combat : 0, .6); go(L.drone.f, 260 + 600 * combat, .4); }
      // life far away: birds are silent while steel rings
      if (now > nextBird) { nextBird = now + 5 + r() * 14; if (combat < .1 && !st.boss && inGate < .5) hit('bird', null, .5 + r() * .6, { pan: r() * 1.8 - .9, lp: 3500 + r() * 3500 }); }
      if (now > nextBell && combat < .1 && !st.boss) { nextBell = now + 75 + r() * 70; hit('bell', null, 1, { pan: -.5, lp: 1400, exact: true }); }
      if (low > 0 && now > nextHeart) { nextHeart = now + 1.05 - .4 * low; hit('heart', null, .4 + .6 * low, { exact: true }); }
      if (st.boss && !bossNow) nextBreath = now + 5; bossNow = !!st.boss;
      if (bossNow && now > nextBreath && bossAt.x !== undefined) { nextBreath = now + 3.5 + r() * 4; hit('breath', bossAt, 1); }
      music.tick(now, AHEAD, combat, bossNow);
    },
    stats: () => ({ ...stat, done, voices: voices.length, notes: notes.length, state: C?.state || 'none', time: C?.currentTime || 0 }),
    get context() { return C; },
  };
  return api;
}
