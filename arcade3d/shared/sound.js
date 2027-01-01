// The ears of every game. Silent and cheap until unlock() is called inside the first click or key.
// What flows (wind, belts, wheels) is a loop that the game steers; what hits is a short sound with a place in the world.
const { min, max, abs, sin, cos, hypot, exp } = Math, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ROOM = 'room', VOICES = 40;
export function createSound() {
  let C = null, N = null, vMaster = .8, vMusic = .6, game = null, done = false; const bank = {}, last = {}, voices = [], notes = [], recent = {}, loops = {}; let lx = 0, ly = 0, lz = 0, yaw = 0, resolve; let ready = new Promise(r => resolve = r);
  const gain = (to, v = 1) => { const g = C.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, go = (p, v, tau = .06) => p.setTargetAtTime(v, C.currentTime, tau);
  function build() {
    N = {}; const out = C.createWaveShaper(), curve = new Float32Array(4097); for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 2, a = abs(x); curve[i] = Math.sign(x) * (a < .6 ? a : .6 + .27 * Math.tanh((a - .6) / .27)); } out.curve = curve; out.connect(C.destination); // last guard, never above -1.2 dB
    const pre = gain(out, .53), lim = C.createDynamicsCompressor(); lim.threshold.value = -7; lim.knee.value = 5; lim.ratio.value = 14; lim.attack.value = .002; lim.release.value = .14; lim.connect(pre);
    N.master = gain(lim, vMaster * vMaster); N.world = gain(N.master); N.air = gain(N.master); N.send = gain(null); N.music = gain(N.master, vMusic * vMusic); N.music.connect(gain(N.send, .22));
  }
  function receive({ name, k, ch }) {
    const b = C.createBuffer(ch.length, ch[0].length, C.sampleRate); ch.forEach((c, i) => b.copyToChannel(c, i));
    if (name === ROOM || name.startsWith('rm')) { const j = C.createChannelMerger(2); j.connect(N.world); ch.forEach((c, i) => setTimeout(() => { const x = C.createBuffer(1, c.length, C.sampleRate), v = C.createConvolver(); x.copyToChannel(c, 0); v.normalize = false; v.channelCount = 1; v.channelCountMode = 'explicit'; v.buffer = x; N.send.connect(v); v.connect(j, 0, i); }, i * 40)); return; }
    (bank[name] ??= [])[k] = b; const L = game.loops?.[name]; if (L && !loops[name]) { const src = C.createBufferSource(), g = gain(L.world ? N.world : N.air, 0), f = C.createBiquadFilter(), pn = C.createStereoPanner(); f.type = 'lowpass'; f.frequency.value = L.lp || 9000; f.Q.value = .4; src.buffer = b; src.loop = true; src.connect(f); f.connect(pn); pn.connect(g); if (L.wet) pn.connect(gain(N.send, 0)); src.start(0, Math.random() * b.duration); loops[name] = { g: g.gain, f: f.frequency, r: src.playbackRate, p: pn.pan, was: {} }; }
  }
  const api = {
    ready, get context() { return C; }, get now() { return C ? C.currentTime : 0; }, stats: () => ({ state: C?.state || 'none', sounds: Object.keys(bank).length, voices: voices.length, done }),
    /** { bank: URL of a file that exports BANK, mix: { name: [level, share of room, metres at full level] }, loops: { name: { lp } }, music } */
    setGame(g) { game = g; done = false; if (C) fetchBank(); },
    async unlock() { if (!C) { const A = globalThis.AudioContext || globalThis.webkitAudioContext; if (!A) return false; try { C = new A({ sampleRate: 48000, latencyHint: 'interactive' }); } catch { C = new A(); } build(); fetchBank(); document.addEventListener('visibilitychange', () => { if (document.hidden) C.suspend(); else C.resume(); }); } if (C.state !== 'running') await C.resume(); return true; },
    setVolume(a, b) { vMaster = cl(a); vMusic = cl(b); if (N) { go(N.master.gain, vMaster * vMaster, .03); go(N.music.gain, vMusic * vMusic, .03); } },
    /** One short sound. p: { x, y, z } or null. o: rate, at (seconds from now), pan, take, exact */
    play(name, p = null, g = 1, o = {}) {
      const l = bank[name], m = game?.mix[name]; if (!l || !m || !N) return; const now = C.currentTime; if (!o.at && now - (recent[name] ?? -9) < (o.gap ?? .03)) return; recent[name] = now; let k = o.take ?? Math.floor(Math.random() * l.length); if (o.take === undefined && k === last[name] && l.length > 1) k = (k + 1) % l.length; last[name] = k; const buffer = l[k % l.length]; if (!buffer) return;
      let pan = o.pan || 0, cut = 20000, wet = m[1]; if (p) { const dx = p.x - lx, dy = p.y - ly, dz = p.z - lz, d = hypot(dx, dy, dz), side = dx * cos(yaw) - dz * sin(yaw), front = -dx * sin(yaw) - dz * cos(yaw), fall = min(1, (m[2] || 5) / max(d, .1)); pan = .8 * side / max(d, 2.5); g *= fall; wet *= Math.sqrt(1 / max(fall, .05)); cut = min(20000, 20000 * exp(-max(0, d - 5) / 32) + 500, front < 0 ? 7500 : 20000); }
      g *= m[0]; if (g < .0015) return; if (voices.length >= VOICES) { let w = 0; for (let i = 1; i < voices.length; i++) if (voices[i].g < voices[w].g) w = i; const v = voices[w]; v.amp.gain.setTargetAtTime(0, now, .012); v.src.stop(now + .09); voices.splice(w, 1); }
      const src = C.createBufferSource(); src.buffer = buffer; src.playbackRate.value = (o.rate || 1) * (o.exact ? 1 : .95 + Math.random() * .1); const amp = gain(null, g), pn = C.createStereoPanner(); pn.pan.value = cl(pan, -1, 1); let h = src; if (cut < 16000) { const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = .3; src.connect(f); h = f; } h.connect(amp); amp.connect(pn); pn.connect(N.world); const s = gain(N.send, wet); pn.connect(s); src.start(now + (o.at || 0)); const v = { src, amp, g }; voices.push(v); src.onended = () => { const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); pn.disconnect(); s.disconnect(); };
    },
    /** Steers a flowing sound: loudness, brightness in Hz, speed, side. */
    loop(name, g, f, r, p) { const L = loops[name]; if (!L) return; const set = (k, v) => { if (v !== undefined && abs(v - (L.was[k] ?? 1e9)) > .004 * abs(v) + 1e-5) { L.was[k] = v; go(L[k], v, .07); } }; set('g', g); set('f', f); set('r', r); set('p', p); },
    note(name, when, g, pan, rate = 1, take) { const l = bank[name]; if (!l) return; const buffer = l[(take ?? Math.floor(Math.random() * l.length)) % l.length], m = game.mix[name] || [1]; if (!buffer) return; const src = C.createBufferSource(), amp = gain(N.music, g * m[0]), pn = C.createStereoPanner(); src.buffer = buffer; src.playbackRate.value = rate; pn.pan.value = pan; src.connect(pn); pn.connect(amp); const t = max(when, C.currentTime + .005); src.start(t); const n = { src, amp, t }; notes.push(n); src.onended = () => { notes.splice(notes.indexOf(n), 1); amp.disconnect(); }; },
    hush() { const t = C?.currentTime; for (const n of [...notes]) if (n.t > t) { n.src.onended = null; n.src.stop(); n.amp.disconnect(); notes.splice(notes.indexOf(n), 1); } else n.amp.gain.setTargetAtTime(0, t, .2); game?.music?.reset?.(); },
    update(dt, listener, mood) { if (!N) return; lx = listener.x; ly = listener.y; lz = listener.z; yaw = listener.yaw; game?.music?.tick(api, C.currentTime, mood); },
  };
  function fetchBank() { if (!game) return; const w = new Worker(new URL('./sound-worker.js', import.meta.url), { type: 'module' }), mine = game; w.onmessage = e => { if (mine !== game) { w.terminate(); return; } if (e.data.done) { done = true; resolve(true); } else receive(e.data); }; w.onerror = e => { console.warn('sound', e.message); resolve(false); }; w.postMessage({ url: game.bank, rate: C.sampleRate, have: Object.keys(bank) }); }
  return api;
}
/** Music that is written while it plays. song: { bpm, swing, chords: [[half tones]], parts: [{ inst, from: mood 0..1, g, pan, oct, lines: [16 signs] }] }
 *  signs: . rest, x X drum soft and loud, 0-9 tone of the chord (then up an octave), */
export function createMusic(song) {
  let at = -1, bar = 0, mood = 0; const step = 60 / song.bpm / 4, pick = (l, b, i) => l[(b + (b >> 2) * (i + 1) + (b >> 3)) % l.length];
  return { reset() { at = -1; bar = 0; }, tick(snd, now, want = .3) {
      mood += (want - mood) * .03; if (want < 0) { at = -1; return; } if (at < 0 || at < now - .4) at = now + .1;
      while (at < now + .35) { const ch = song.chords[(bar >> (song.slow ?? 1)) % song.chords.length];
        song.parts.forEach((p, i) => { if (mood < (p.from || 0) || p.to && mood > p.to) return; if (p.every && bar % p.every[0] !== p.every[1]) return; const line = bar % 8 === 7 && p.fill || pick(p.lines, bar, i); for (let k = 0; k < 16; k++) { const c = line[k]; if (c === '.' || !c) continue; const t = at + k * step + (k % 2 ? (song.swing || 0) * step : 0) + Math.random() * .004; if (c === 'x' || c === 'X') snd.note(p.inst, t, p.g * (c === 'X' ? 1 : .55) * (.88 + Math.random() * .2), p.pan || 0, p.rate || 1); else { const d = parseInt(c, 16), semi = ch[d % ch.length] + 12 * Math.floor(d / ch.length) + 12 * (p.oct || 0); snd.note(p.inst, t, p.g * (k % 4 ? .8 : 1) * (.85 + Math.random() * .2), p.pan || 0, Math.pow(2, semi / 12)); } } });
        bar++; at += 16 * step; } } };
}
