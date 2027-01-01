// Stops the game at chosen moments: until(cond) runs rules and figures without drawing until cond(sim) is true, then draws a few pictures.
window.until = async (cond, { max = 40, n = 6, bot = true, skill = 0.95, dt = 1 / 60 } = {}) => {
  const g = window.game; if (bot && !g.botOn) { g.botOn = true; const m = await import('../js/bot.js'); g.setBot(m.createBot(g.sim, { skill })); }
  const r = g.post.render; g.post.render = () => {}; let i = 0; for (; i < max / dt && !cond(g.sim); i++) { g.tick(dt); if (i % 120 === 0) await new Promise(q => setTimeout(q)); } g.post.render = r; g.post.cut(); for (let k = 0; k < n; k++) g.tick(k < 2 ? dt : 0.002); return { t: i * dt, ...g.stats(), foes: g.sim.foes.map(f => [f.kind, f.state, f.move?.name, Math.round(f.hp)].join(' ')), hero: [g.sim.hero.state, g.sim.hero.move?.name] };
};

/** A camera of its own: around the middle between hero and nearest living foe (or a dead one), a = angle from their line, d metres, h height. */
window.aside = (a = 1.4, d = 3, h = 1.3, up = 1) => { const g = window.game; g.hook = a === null ? null : c => { const x = g.sim.hero, f = g.sim.foes.filter(f => !f.dead || f.gone < 9).sort((p, q) => Math.hypot(p.x - x.x, p.z - x.z) - Math.hypot(q.x - x.x, q.z - x.z))[0] || { x: x.x - Math.sin(x.yaw), z: x.z - Math.cos(x.yaw), y: x.y }; const mx = (x.x + f.x) / 2, mz = (x.z + f.z) / 2, w = Math.atan2(f.x - x.x, f.z - x.z) + a; c.position.set(mx + Math.sin(w) * d, x.y + h, mz + Math.cos(w) * d); c.lookAt(mx, x.y + up, mz); }; };
window.foe = s => s.foes.find(f => !f.dead);
/** Close look at one fighter: kind of view a = angle to its face, d metres, h height. */
window.face = (who, a, d, h, up) => { const g = window.game; g.hook = c => { const x = who(g.sim); if (!x) return; const w = x.yaw + Math.PI + a, X = x.rx ?? x.x, Z = x.rz ?? x.z; c.position.set(X + Math.sin(w) * d, x.y + h, Z + Math.cos(w) * d); c.lookAt(X, x.y + up, Z); }; };
window.hudOff = () => document.head.insertAdjacentHTML('beforeend', '<style>#hud,#say,#bars{display:none!important}</style>');
