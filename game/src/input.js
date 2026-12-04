// KESTREL Deep Survey — keyboard and mouse input. One job: turn raw browser events into
// the game's controls (thrust vector, edge-triggered actions, canvas clicks).
export const ACTION_NONE = 0;
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MAP = 4;

const THRUST_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const clicks = [];
  let mouse = { x: 0, y: 0 };

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
  });
  canvas.addEventListener('mousemove', (event) => {
    mouse = toCanvas(event);
  });
  canvas.addEventListener('mousedown', (event) => {
    mouse = toCanvas(event);
    clicks.push({ ...mouse, button: event.button });
  });

  return {
    mouse() {
      return mouse;
    },
    thrustVector() {
      let ix = 0;
      let iy = 0;
      for (const code of keys) {
        const v = THRUST_KEYS[code];
        if (v) {
          ix += v[0];
          iy += v[1];
        }
      }
      const mag = Math.hypot(ix, iy);
      if (mag > 1) {
        ix /= mag;
        iy /= mag;
      }
      return { ix, iy };
    },
    scanHeld() {
      return keys.has('KeyE');
    },
    takeActions() {
      let actions = ACTION_NONE;
      if (pressed.has('Enter') || pressed.has('Space')) actions |= ACTION_CONFIRM;
      if (pressed.has('KeyP') || pressed.has('Escape')) actions |= ACTION_PAUSE;
      if (pressed.has('KeyM')) actions |= ACTION_MAP;
      pressed.clear();
      return actions;
    },
    consumeClicks() {
      if (clicks.length === 0) return [];
      const out = clicks.splice(0, clicks.length);
      return out;
    },
  };
}
