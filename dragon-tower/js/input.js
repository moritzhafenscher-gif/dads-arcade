// Keys, mouse and gamepad become the same few wishes for the rules. Presses are kept until a step of the rules has seen them.
import { NONE } from './sim.js';
export function createInput(canvas, opts) {
  const keys = new Set(), hit = { light: false, heavy: false, dodge: false, drink: false, lock: false, next: 0 }, I = { ...NONE }, robot = navigator.webdriver; let block = false, dx = 0, dy = 0, on = false, lx = null, ly = null, pad = [], padBlock = false, padRun = false, px = 0, py = 0;
  const locked = () => document.pointerLockElement === canvas, press = { KeyR: 'heavy', Space: 'dodge', KeyE: 'drink', KeyQ: 'lock' };
  addEventListener('keydown', e => { if (!on) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code); if (press[e.code]) hit[press[e.code]] = true; if (e.code === 'Tab') hit.lock = true; if (e.code === 'KeyF') block = true; if (e.code === 'KeyJ') hit.light = true; if (e.code === 'KeyK') hit.heavy = true; });
  addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'KeyF') block = false; }); addEventListener('blur', () => { keys.clear(); block = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault()); document.body.addEventListener('contextmenu', e => { if (on) e.preventDefault(); });
  addEventListener('mousedown', e => { if (!on) return; if (e.button === 1) e.preventDefault(); if (!locked() && !robot) grab(); if (e.button === 0) hit.light = true; if (e.button === 1) hit.heavy = true; if (e.button === 2) block = true; });
  addEventListener('mouseup', e => { if (e.button === 2) block = false; }); addEventListener('wheel', e => { if (on && Math.abs(e.deltaY) > 3) hit.next = Math.sign(e.deltaY); }, { passive: true });
  addEventListener('mousemove', e => { if (!on) return; if (locked()) { dx += e.movementX; dy += e.movementY; } else { if (lx !== null) { dx += e.clientX - lx; dy += e.clientY - ly; } lx = e.clientX; ly = e.clientY; } }); // without a locked pointer the camera follows the pointer and turns on at the edges
  function grab() { try { const p = canvas.requestPointerLock?.({ unadjustedMovement: false }); p?.catch?.(() => {}); } catch {} }
  return {
    grab() { if (!robot) grab(); }, locked, set on(v) { on = v; keys.clear(); block = false; lx = null; dx = dy = 0; for (const k in hit) hit[k] = k === 'next' ? 0 : false; }, get on() { return on; },
    look(out, dt) { const k = 0.0021 * opts.sens; out.x = dx * k; out.y = dy * k; dx = dy = 0; if (!locked() && lx !== null) { const e = lx < 24 ? -1 : lx > innerWidth - 24 ? 1 : 0; out.x += e * dt * 2; } const g = [...(navigator.getGamepads?.() || [])].find(Boolean); padBlock = padRun = false; px = py = 0;
      if (g) { const q = v => Math.abs(v) < 0.14 ? 0 : v, b = i => g.buttons[i]?.pressed, down = i => b(i) && !pad[i]; px = q(g.axes[0]); py = q(g.axes[1]); out.x += q(g.axes[2]) * dt * 3 * opts.sens; out.y += q(g.axes[3]) * dt * 2.1 * opts.sens; if (down(5) || down(2)) hit.light = true; if (down(7) || down(3)) hit.heavy = true; if (down(1) || down(0)) hit.dodge = true; if (down(12)) hit.drink = true; if (down(11)) hit.lock = true; padBlock = b(4) || b(6); padRun = b(10); pad = g.buttons.map(x => x.pressed); if (down(9)) opts.pause?.(); }
      return out; },
    /** Wishes for one step; yaw = where the camera looks. */
    read(yaw) { const k = c => keys.has(c); let f = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0) - py, r = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0) + px; const l = Math.hypot(f, r); if (l > 1) { f /= l; r /= l; }
      const s = Math.sin(yaw), c = Math.cos(yaw); I.mx = -s * f + c * r; I.mz = -c * f - s * r; I.camYaw = yaw; I.sprint = k('ShiftLeft') || k('ShiftRight') || padRun; I.walk = k('AltLeft') || (l > 0 && l < 0.55); I.block = block || padBlock; Object.assign(I, hit); return I; },
    seen() { hit.light = hit.heavy = hit.dodge = hit.drink = hit.lock = false; hit.next = 0; },
  };
}
