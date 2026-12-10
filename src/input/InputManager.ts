import { Emitter } from '../utils/events';
import type { ControlSettings } from '../storage/Settings';

export type Action = 'interact' | 'flashlight' | 'inventory' | 'journal' | 'pause' | 'jump' | 'crouch' | 'useBattery' | 'useMedkit' | 'objectives' | 'skip';
type InputEvents = { action: Action; anyInput: void };

/**
 * Unified input: keyboard + mouse (pointer lock), touch (virtual joystick + look pad, wired by
 * ui/MobileControls), and gamepad (standard mapping). Gameplay reads `move`, `look`, `sprint`,
 * `crouchHeld` each frame and listens for discrete `action` events.
 */
export class InputManager extends Emitter<InputEvents> {
  move = { x: 0, y: 0 }; // x strafe, y forward (-1..1)
  look = { x: 0, y: 0 }; // accumulated pixels since last consume
  sprint = false;
  crouchToggled = false;
  enabled = true;
  gameplayActive = false;
  private keys = new Set<string>();
  touchMove = { x: 0, y: 0 };
  touchSprint = false;
  private padPrev: boolean[] = [];
  private canvas: HTMLCanvasElement;
  settings!: ControlSettings;
  pointerLocked = false;
  lastDevice: 'keyboard' | 'touch' | 'gamepad' = 'keyboard';

  constructor(canvas: HTMLCanvasElement) {
    super();
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.move.x = this.move.y = 0; });
    document.addEventListener('pointerlockchange', () => { this.pointerLocked = document.pointerLockElement === this.canvas; });
    canvas.addEventListener('mousemove', (e) => { if (this.pointerLocked && this.enabled && this.gameplayActive) { this.look.x += e.movementX; this.look.y += e.movementY; } });
    canvas.addEventListener('click', () => { if (this.gameplayActive && this.enabled && this.lastDevice !== 'touch') this.requestPointerLock(); });
    window.addEventListener('touchstart', () => { this.lastDevice = 'touch'; }, { passive: true });
  }

  requestPointerLock(): void {
    if (this.pointerLocked || this.lastDevice === 'touch') return;
    try { const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* not allowed */ }
  }
  exitPointerLock(): void { if (document.pointerLockElement) document.exitPointerLock(); }

  private onKeyDown = (e: KeyboardEvent) => {
    this.lastDevice = 'keyboard';
    this.emit('anyInput', undefined);
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (e.repeat && this.keys.has(e.code)) return;
    this.keys.add(e.code);
    const map: Record<string, Action> = {
      KeyE: 'interact', KeyF: 'flashlight', KeyI: 'inventory', KeyJ: 'journal', Escape: 'pause', KeyP: 'pause', Space: 'jump', KeyC: 'crouch',
      KeyR: 'useBattery', KeyH: 'useMedkit', KeyO: 'objectives', Tab: 'objectives', Enter: 'skip',
    };
    const a = map[e.code];
    if (a) { if (e.code === 'Tab' || e.code === 'Space') e.preventDefault(); this.emit('action', a); }
  };

  trigger(a: Action): void { this.emit('action', a); }

  /** Called once per frame. */
  update(): void {
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    if (this.touchMove.x || this.touchMove.y) { x = this.touchMove.x; y = this.touchMove.y; sprint = this.touchSprint; }
    this.pollGamepad((gx, gy, lx, ly, gs) => { if (Math.abs(gx) > 0.15 || Math.abs(gy) > 0.15) { x = gx; y = gy; sprint = gs; } this.look.x += lx; this.look.y += ly; });
    const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }
    this.move.x = this.enabled ? x : 0; this.move.y = this.enabled ? y : 0;
    this.sprint = this.enabled && sprint;
  }

  consumeLook(): { x: number; y: number } { const l = { ...this.look }; this.look.x = this.look.y = 0; return this.enabled ? l : { x: 0, y: 0 }; }

  private pollGamepad(cb: (mx: number, my: number, lx: number, ly: number, sprint: boolean) => void): void {
    const pads = navigator.getGamepads?.() ?? [];
    const gp = [...pads].find((p) => p && p.connected);
    if (!gp) return;
    const dz = (v: number) => (Math.abs(v) < 0.15 ? 0 : v);
    const sens = (this.settings?.gamepadSensitivity ?? 1) * 14;
    const lx = dz(gp.axes[2] ?? 0) * sens, ly = dz(gp.axes[3] ?? 0) * sens;
    const pressed = gp.buttons.map((b) => b.pressed);
    if (pressed.some(Boolean) || lx || ly) this.lastDevice = 'gamepad';
    const edge = (i: number) => pressed[i] && !this.padPrev[i];
    const map: [number, Action][] = [[0, 'jump'], [2, 'interact'], [1, 'crouch'], [3, 'flashlight'], [9, 'pause'], [8, 'journal'], [5, 'inventory'], [12, 'useBattery'], [13, 'useMedkit']];
    for (const [i, a] of map) if (edge(i)) this.emit('action', a);
    this.padPrev = pressed;
    cb(dz(gp.axes[0] ?? 0), -dz(gp.axes[1] ?? 0), lx, ly, !!pressed[10] || !!pressed[4]);
  }
}
