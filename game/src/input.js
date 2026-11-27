// Keyboard, mouse and touch input. Lane changes, jumps and slides are discrete one-shot
// actions queued as they happen, so a press between two frames is never lost and never
// counted twice; pause, confirm and mute are bit flags taken once by the loop.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_LEFT = 8;
export const ACTION_RIGHT = 16;
export const ACTION_JUMP = 32;
export const ACTION_SLIDE = 64;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const JUMP = new Set(['ArrowUp', 'KeyW', 'Space']);
const SLIDE = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  let actions = 0;
  let pointerStart = null;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (LEFT.has(event.code)) actions |= ACTION_LEFT;
    else if (RIGHT.has(event.code)) actions |= ACTION_RIGHT;
    else if (JUMP.has(event.code)) actions |= ACTION_JUMP;
    else if (SLIDE.has(event.code)) actions |= ACTION_SLIDE;
    else if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
    else return;
    event.preventDefault();
  });

  function canvasPoint(event) {
    const rect = target.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  target.addEventListener('pointerdown', (event) => {
    pointerStart = { ...canvasPoint(event), time: performance.now() };
  });
  target.addEventListener('pointerup', (event) => {
    if (!pointerStart) return;
    const point = canvasPoint(event);
    const dx = point.x - pointerStart.x;
    const dy = point.y - pointerStart.y;
    const moved = Math.hypot(dx, dy);
    const quick = performance.now() - pointerStart.time < 400;
    pointerStart = null;
    if (moved > 60 && quick) {
      // A swipe: sideways changes lane, down slides, up jumps.
      if (Math.abs(dx) > Math.abs(dy)) actions |= dx < 0 ? ACTION_LEFT : ACTION_RIGHT;
      else actions |= dy > 0 ? ACTION_SLIDE : ACTION_JUMP;
      return;
    }
    if (moved > 24) return;
    // A tap: top corners are the pause and mute buttons; the rest of the screen steers.
    if (point.y < 64) {
      if (point.x > 1160) actions |= ACTION_MUTE;
      else if (point.x > 1040) actions |= ACTION_PAUSE;
      return;
    }
    if (point.x < 1280 / 3) actions |= ACTION_LEFT;
    else if (point.x > (1280 * 2) / 3) actions |= ACTION_RIGHT;
    else actions |= ACTION_JUMP;
  });
  target.addEventListener('pointercancel', () => {
    pointerStart = null;
  });

  return {
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
