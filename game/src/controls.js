// Keyboard and mouse: smoothed stick and rudder from the keys, a mouse yoke under pointer lock,
// throttle on Shift/Z, the number row or the wheel, right-drag to look around, and one-shot
// actions (flaps, camera, crate release, pause) queued for the game loop to consume.

const ONE_SHOTS = {
  KeyF: 'flaps-down', KeyV: 'flaps-up', KeyC: 'camera', Space: 'drop', KeyP: 'pause',
  KeyM: 'mute', KeyT: 'smoke', KeyI: 'invert', KeyR: 'restart', Escape: 'pause', KeyH: 'help',
};
const BLOCKED = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Tab']);

export function createControls(element) {
  const held = new Set();
  const actions = [];
  const stick = { pitch: 0, roll: 0, yaw: 0 };
  const yoke = { x: 0, y: 0 };
  const look = { yaw: 0, pitch: 0, dragging: false };
  const state = { throttle: 0, brakes: 0, invert: false, mouseYoke: false, enabled: false, throttleTouched: false };

  window.addEventListener('keydown', (event) => {
    if (BLOCKED.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (!state.enabled && event.code !== 'Escape') return;
    const action = ONE_SHOTS[event.code];
    if (action) actions.push(action);
    if (/^Digit\d$/.test(event.code)) {
      const n = Number(event.code.slice(5));
      state.throttle = n === 0 ? 1 : n / 10;
      state.throttleTouched = true;
    }
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  element.addEventListener('click', () => {
    if (state.enabled && document.pointerLockElement !== element && element.requestPointerLock) {
      try { element.requestPointerLock(); } catch { /* not available: keyboard still flies */ }
    }
  });
  document.addEventListener('pointerlockchange', () => {
    state.mouseYoke = document.pointerLockElement === element;
    if (!state.mouseYoke) { yoke.x = 0; yoke.y = 0; }
  });
  element.addEventListener('contextmenu', (event) => event.preventDefault());
  element.addEventListener('mousedown', (event) => { if (event.button === 2 || event.button === 1) look.dragging = true; });
  window.addEventListener('mouseup', (event) => { if (event.button === 2 || event.button === 1) look.dragging = false; });
  window.addEventListener('mousemove', (event) => {
    if (look.dragging) {
      look.yaw -= event.movementX * 0.005;
      look.pitch = Math.max(-1.2, Math.min(1.2, look.pitch - event.movementY * 0.004));
    } else if (state.mouseYoke) {
      yoke.x = Math.max(-1, Math.min(1, yoke.x + event.movementX * 0.0035));
      yoke.y = Math.max(-1, Math.min(1, yoke.y + event.movementY * 0.0035));
    }
  });
  element.addEventListener('wheel', (event) => {
    if (!state.enabled) return;
    event.preventDefault();
    state.throttle = Math.max(0, Math.min(1, state.throttle - Math.sign(event.deltaY) * 0.05));
    state.throttleTouched = true;
  }, { passive: false });

  const down = (...codes) => codes.some((c) => held.has(c));

  /** Advance the smoothed stick; returns the controls to hand to the flight model. */
  function update(dt) {
    const pitchKeys = (down('KeyS', 'ArrowDown') ? 1 : 0) - (down('KeyW', 'ArrowUp') ? 1 : 0);
    const rollKeys = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0);
    const yawKeys = (down('KeyE') ? 1 : 0) - (down('KeyQ') ? 1 : 0);
    const ease = Math.min(1, dt * 5);
    const settle = Math.min(1, dt * 3.5);
    const pitchTarget = pitchKeys !== 0 ? pitchKeys * (state.invert ? -1 : 1) : state.mouseYoke ? -yoke.y * (state.invert ? -1 : 1) : 0;
    const rollTarget = rollKeys !== 0 ? rollKeys : state.mouseYoke ? yoke.x : 0;
    stick.pitch += (pitchTarget - stick.pitch) * (pitchKeys !== 0 || state.mouseYoke ? ease : settle);
    stick.roll += (rollTarget - stick.roll) * (rollKeys !== 0 || state.mouseYoke ? ease : settle);
    stick.yaw += (yawKeys - stick.yaw) * ease;
    if (state.mouseYoke) {
      yoke.x *= Math.exp(-0.35 * dt);
      yoke.y *= Math.exp(-0.35 * dt);
    }
    if (down('ShiftLeft', 'ShiftRight', 'Equal', 'PageUp')) { state.throttle = Math.min(1, state.throttle + dt * 0.5); state.throttleTouched = true; }
    if (down('KeyZ', 'Minus', 'PageDown')) { state.throttle = Math.max(0, state.throttle - dt * 0.5); state.throttleTouched = true; }
    state.brakes = down('KeyB') ? 1 : 0;
    if (!look.dragging) {
      look.yaw *= Math.exp(-2.5 * dt);
      look.pitch *= Math.exp(-2.5 * dt);
    }
    return stick;
  }

  function takeActions() {
    return actions.splice(0, actions.length);
  }

  function setEnabled(on) {
    state.enabled = on;
    if (!on && document.pointerLockElement === element) document.exitPointerLock();
    if (!on) held.clear();
  }

  return { update, takeActions, setEnabled, state, stick, look, yoke };
}
