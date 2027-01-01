// Keys, mouse and gamepad become the same few wishes for every game. Presses are kept until a step of the rules has seen them.
export function createInput(canvas, opts) {
  const keys = new Set(), hit = { jump: false, use: false, hit: false, alt: false }, I = { mx: 0, mz: 0, f: 0, r: 0, jump: false, hold: false, use: false, hit: false, alt: false, fire: false, aim: false, run: false, yaw: 0, px: 0, py: 0 }, robot = navigator.webdriver; let on = false, dx = 0, dy = 0, lx = null, ly = null, pad = [], left = false, right = false, gx = 0, gy = 0, gp = {}, quiet = 9;
  const locked = () => document.pointerLockElement === canvas, press = { Space: 'jump', KeyE: 'use', KeyJ: 'hit', KeyK: 'alt', KeyF: 'hit', KeyQ: 'alt' };
  addEventListener('keydown', e => { if (!on) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code); if (press[e.code]) hit[press[e.code]] = true; });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); left = right = false; }); document.body.addEventListener('contextmenu', e => { if (on) e.preventDefault(); });
  addEventListener('mousedown', e => { if (!on) return; if (!locked() && !robot) grab(); if (e.button === 0) { hit.hit = true; left = true; } if (e.button === 2) { hit.alt = true; right = true; } }); addEventListener('mouseup', e => { if (e.button === 0) left = false; if (e.button === 2) right = false; });
  addEventListener('mousemove', e => { if (!on) return; if (locked()) { dx += e.movementX; dy += e.movementY; } else { if (lx !== null) { dx += e.clientX - lx; dy += e.clientY - ly; } lx = e.clientX; ly = e.clientY; } });
  function grab() { try { const p = canvas.requestPointerLock?.({ unadjustedMovement: false }); p?.catch?.(() => {}); } catch {} }
  return {
    grab() { if (!robot) grab(); }, locked, set on(v) { on = v; keys.clear(); left = right = false; lx = null; dx = dy = 0; quiet = 9; for (const k in hit) hit[k] = false; }, get on() { return on; }, get quiet() { return quiet; },
    /** How far the mouse has turned the view since the last picture, in radians. */
    look(out, dt) { const k = .0021 * opts.sens; out.x = dx * k; out.y = dy * k; quiet = dx || dy ? 0 : quiet + dt; dx = dy = 0; const g = [...(navigator.getGamepads?.() || [])].find(Boolean); gx = gy = 0; gp = {};
      if (g) { const q = v => abs(v) < .14 ? 0 : v, abs = Math.abs, b = i => g.buttons[i]?.pressed, down = i => b(i) && !pad[i]; gx = q(g.axes[0]); gy = q(g.axes[1]); const ax = q(g.axes[2]), ay = q(g.axes[3]); if (ax || ay) quiet = 0; out.x += ax * dt * 3 * opts.sens; out.y += ay * dt * 2.1 * opts.sens; if (down(0)) hit.jump = true; if (down(3)) hit.use = true; if (down(2) || down(7)) hit.hit = true; if (down(1) || down(6)) hit.alt = true; gp = { hold: b(0), fire: b(2) || b(7), aim: b(6), run: b(10) || b(5) }; pad = g.buttons.map(x => x.pressed); if (down(9)) opts.pause?.(); } return out; },
    /** Wishes for one step; yaw = where the camera looks. mx mz = direction in the world, f r = forward and right as pressed. */
    read(yaw) { const k = c => keys.has(c); let f = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0) - gy, r = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0) + gx; const l = Math.hypot(f, r); if (l > 1) { f /= l; r /= l; } const s = Math.sin(yaw), c = Math.cos(yaw); I.f = f; I.r = r; I.mx = -s * f + c * r; I.mz = -c * f - s * r; I.yaw = yaw; I.hold = k('Space') || !!gp.hold; I.fire = left || k('KeyJ') || k('KeyF') || !!gp.fire; I.aim = right || !!gp.aim; I.run = k('ShiftLeft') || k('ShiftRight') || !!gp.run; Object.assign(I, hit); return I; },
    seen() { for (const k in hit) hit[k] = false; },
  };
}
