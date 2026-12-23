import { BTN } from '../shared/constants.js';
import { settings } from './settings.js';

const KEYS = { Space: BTN.JUMP, KeyF: BTN.BLOCK, KeyQ: BTN.DASH, ShiftLeft: BTN.DASH, ShiftRight: BTN.DASH, KeyE: BTN.S1, KeyR: BTN.S2, KeyG: BTN.ULT };
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

/** Keyboard and mouse. Touch controls write into `touch` through touch.js. */
export class Input {
  constructor(canvas) {
    this.canvas = canvas; this.down = new Set(); this.mouse = 0; this.tapped = 0; this.active = false; this.scores = false;
    this.yaw = 0; this.pitch = -0.12; this.touch = { x: 0, y: 0, buttons: 0 }; this.isTouch = false; this.onKey = null; this.drag = false;
    addEventListener('keydown', (e) => {
      if (!this.active || e.target.closest?.('input,textarea')) return;
      if (e.code in KEYS || e.code in MOVE || e.code === 'Tab') e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code); this.tapped |= KEYS[e.code] ?? 0;
      if (e.code === 'Tab') this.scores = true;
      this.onKey?.(e.code);
    });
    addEventListener('keyup', (e) => { this.down.delete(e.code); if (e.code === 'Tab') this.scores = false; });
    addEventListener('blur', () => this.clear());
    canvas.addEventListener('mousedown', (e) => {
      if (!this.active || this.isTouch) return;
      if (!this.locked && !this.noLock) { this.lock(); return; }
      const b = e.button === 0 ? BTN.ATTACK : e.button === 2 ? BTN.BLOCK : 0;
      this.mouse |= b; this.tapped |= b; this.drag = true;
    });
    addEventListener('mouseup', (e) => { this.mouse &= ~(e.button === 0 ? BTN.ATTACK : e.button === 2 ? BTN.BLOCK : 0); this.drag = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (this.active && (this.locked || (this.noLock && this.drag))) this.look(e.movementX, e.movementY, 0.0023); });
    document.addEventListener('pointerlockchange', () => { if (!this.locked) { this.mouse = 0; if (this.active) this.onUnlock?.(); } else this.onLock?.(); });
  }
  get locked() { return document.pointerLockElement === this.canvas; }
  lock() {
    if (this.isTouch) return;
    try {
      const r = this.canvas.requestPointerLock?.();
      if (!this.canvas.requestPointerLock) this.noLock = true;
      r?.catch?.((e) => { if (e?.name === 'NotSupportedError') this.noLock = true; /* otherwise the next click tries again */ });
    } catch { this.noLock = true; }
  }
  look(dx, dy, k) {
    dx = Math.max(-250, Math.min(250, dx)); dy = Math.max(-250, Math.min(250, dy));
    this.yaw = (this.yaw - dx * k * settings.sens) % (Math.PI * 2);
    this.pitch = Math.max(-1.25, Math.min(1.1, this.pitch - dy * k * settings.sens));
  }
  clear() { this.down.clear(); this.mouse = 0; this.tapped = 0; this.scores = false; this.touch.x = this.touch.y = 0; this.touch.buttons = 0; }
  /** Movement in world space plus the buttons, for one fixed step. Quick taps are never missed. */
  sample() {
    let x = this.touch.x, y = this.touch.y, b = this.mouse | this.tapped | this.touch.buttons;
    this.tapped = 0;
    for (const k of this.down) { if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; } b |= KEYS[k] ?? 0; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return { mx: s * y - c * x, mz: c * y + s * x, buttons: b };
  }
}
