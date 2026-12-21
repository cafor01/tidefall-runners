// input.js — keyboard + mouse flight controls with a dead zone and smoothing.
// Mouse: X = bank/turn, Y = pitch; wheel = throttle. Keys: W/S throttle, A/D turn, arrows pitch,
// Space flaps/airbrake, Shift water brake, C/Tab camera, P pause, M mute, R reset, Esc menu.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false };
    this.mouseActive = false;
    this.wheelDelta = 0;
    this.smoothed = { pitch: 0, roll: 0 };
    this.onAction = null; // callback(actionName) for discrete keys
    this._bind();
  }

  _bind() {
    const c = this.canvas;
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      // dispatch every non-repeat key: mapped actions plus raw codes (Enter/arrows on title/result)
      const action = ACTION_MAP[e.code] || '';
      if (this.onAction) this.onAction(action, e);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    c.addEventListener('mousemove', (e) => {
      const r = c.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
      this.mouseActive = true;
    });
    c.addEventListener('mousedown', () => { this.mouse.down = true; });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.wheelDelta += Math.sign(e.deltaY); }, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Smoothed analog axes in [-1, 1]: pitch (+ up), roll (+ right). Dead zone ±8px around centre. */
  axes(dt) {
    const DEAD = 8 / (this.canvas.clientWidth || 1);
    let targetPitch = 0, targetRoll = 0;
    if (this.mouseActive) {
      const dx = Math.abs(this.mouse.x) > DEAD ? this.mouse.x : 0;
      const dy = Math.abs(this.mouse.y) > DEAD ? this.mouse.y : 0;
      targetRoll = clamp(dx * 1.6, -1, 1);
      targetPitch = clamp(-dy * 1.6, -1, 1);
    }
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) targetRoll -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) targetRoll += 1;
    if (this.keys.has('ArrowUp')) targetPitch += 1;
    if (this.keys.has('ArrowDown')) targetPitch -= 1;
    targetPitch = clamp(targetPitch, -1, 1);
    targetRoll = clamp(targetRoll, -1, 1);
    const k = Math.min(1, dt * 9);
    this.smoothed.pitch += (targetPitch - this.smoothed.pitch) * k;
    this.smoothed.roll += (targetRoll - this.smoothed.roll) * k;
    return this.smoothed;
  }

  takeWheel() { const d = this.wheelDelta; this.wheelDelta = 0; return d; }
  isDown(code) { return this.keys.has(code); }
}

const ACTION_MAP = {
  KeyC: 'camera', Tab: 'camera', KeyP: 'pause', KeyM: 'mute', KeyR: 'reset', Escape: 'menu',
};

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
