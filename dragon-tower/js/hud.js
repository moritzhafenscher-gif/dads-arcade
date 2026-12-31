// Text and bars over the picture. HTML, so it stays sharp at every picture quality. Writes only what has changed.
import * as THREE from 'three';
export function createHud(camera) {
  const $ = q => document.querySelector(q), bars = $('#bars'), old = {}, v = new THREE.Vector3(), pool = [], [hpA, hpB] = document.querySelectorAll('#hp b'), st = $('#st b'), [bA, bB] = document.querySelectorAll('#boss b'), boss = $('#boss'), say = $('#say'), hint = $('#hint'); let sayT = 0, hintT = 0, slow = 1, slowB = 1, g = -1, k = -1;
  const scale = (e, x, id) => { x = Math.max(0, Math.min(1, x)); if (Math.abs((old[id] ?? -1) - x) > 0.002) { old[id] = x; e.style.transform = `scaleX(${x.toFixed(3)})`; } };
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  return {
    say(big, small) { if (!big && !small) { sayT = 0; say.classList.remove('on'); return; } say.textContent = big; if (small) { const s = el('small'); s.textContent = small; say.append(s); } say.classList.add('on'); sayT = big ? 3.4 : 2.6; },
    hint(t, s) { hint.textContent = t; hint.classList.add('on'); hintT = s; },
    update(sim, dt) {
      const h = sim.hero, x = h.hp / h.maxHp; slow = x > slow ? x : slow + (x - slow) * (1 - Math.exp(-dt * (h.sinceHurt > 1 ? 4 : 1.8))); scale(hpA, slow, 'a'); scale(hpB, x, 'b'); scale(st, h.stamina / 100, 'c');
      if (g !== h.gourds) { g = h.gourds; $('#gourds').replaceChildren(...Array.from({ length: sim.L.gourds }, (_, i) => el('s', i < g ? '' : 'no'))); } const n = h.power > 0 ? 8 : h.streak; if (k !== n) { k = n; $('#streak').replaceChildren(...Array.from({ length: 8 }, (_, i) => el('s', i < n ? 'on' : ''))); $('#streak').classList.toggle('full', h.power > 0); }
      const B = sim.boss, on = !!B && !B.dead; if (boss.hidden === on) boss.hidden = !on; if (on) { const y = B.hp / B.maxHp; slowB += (y - slowB) * (1 - Math.exp(-dt * 2)); scale(bA, slowB, 'd'); scale(bB, y, 'e'); } else slowB = 1;
      let i = 0; for (const f of sim.foes) { if (f.dead || f.kind === 'boss' || (f.hp >= f.maxHp && h.lock !== f)) continue; v.set(f.rx ?? f.x, (f.ry ?? f.y) + f.k.h + 0.32, f.rz ?? f.z).project(camera); if (v.z > 1) continue; let e = pool[i]; if (!e) { e = pool[i] = el('i'); e.append(el('b')); bars.append(e); }
        e.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((0.5 - v.y * 0.5) * innerHeight).toFixed(1)}px)`; e.hidden = false; e.classList.toggle('lock', h.lock === f); scale(e.firstChild, f.hp / f.maxHp, 'f' + i); i++; }
      for (; i < pool.length; i++) pool[i].hidden = true; if (sayT > 0 && (sayT -= dt) <= 0) say.classList.remove('on'); if (hintT > 0 && (hintT -= dt) <= 0) hint.classList.remove('on');
    },
  };
}
