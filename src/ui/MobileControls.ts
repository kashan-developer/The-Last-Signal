import { h, isTouchDevice } from '../utils/dom';
import { icon } from './icons';
import type { InputManager, Action } from '../input/InputManager';
import type { ControlSettings } from '../storage/Settings';
import type { Game } from '../engine/Game';

/**
 * Touch controls: floating left joystick (push past 85% to sprint), right-side look pad with
 * multi-touch support, and action buttons. Shown on touch devices (or forced in settings).
 */
export class MobileControls {
  el: HTMLElement;
  private knob: HTMLElement;
  private base: HTMLElement;
  private interactBtn: HTMLElement;
  private joyId: number | null = null;
  private lookId: number | null = null;
  private joyCenter = { x: 0, y: 0 };
  private lookLast = { x: 0, y: 0 };
  private visible = false;
  private mode: ControlSettings['showMobileControls'] = 'auto';

  constructor(root: HTMLElement, private input: InputManager, private game: Game) {
    this.knob = h('div', { class: 'joy-knob' });
    this.base = h('div', { class: 'joy-base' }, this.knob);
    const joyZone = h('div', { class: 'joy-zone' }, this.base);
    const look = h('div', { class: 'look-pad' });
    const btn = (cls: string, ic: string, action: Action | (() => void), style: string, label = '') => {
      const b = h('button', { class: `mbtn ${cls}`, style, html: `${icon(ic)}${label}`, 'aria-label': typeof action === 'string' ? action : label });
      b.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('active'); this.game.audio.unlock(); if (typeof action === 'string') this.input.trigger(action); else action(); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); b.classList.remove('active'); }, { passive: false });
      b.addEventListener('click', (e) => { if ((e as PointerEvent).pointerType !== 'touch') { if (typeof action === 'string') this.input.trigger(action); else action(); } });
      return b;
    };
    this.interactBtn = btn('big interact', 'hand', 'interact', 'right:calc(30px + var(--safe-r));bottom:calc(120px + var(--safe-b))');
    this.el = h('div', { class: 'mobile-controls hidden' }, joyZone, look,
      this.interactBtn,
      btn('', 'jump', 'jump', 'right:calc(120px + var(--safe-r));bottom:calc(40px + var(--safe-b))'),
      btn('', 'crouch', 'crouch', 'right:calc(196px + var(--safe-r));bottom:calc(26px + var(--safe-b))'),
      btn('', 'flashlight', 'flashlight', 'right:calc(30px + var(--safe-r));bottom:calc(38px + var(--safe-b))'),
      btn('small', 'run', () => { this.input.touchSprint = !this.input.touchSprint; }, 'left:calc(28px + var(--safe-l));bottom:calc(190px + var(--safe-b))'),
      h('div', { class: 'mtop' }, btn('small', 'inventory', 'inventory', ''), btn('small', 'journal', 'journal', ''), btn('small', 'signal', 'objectives', ''), btn('small', 'pause', 'pause', '')),
    );
    root.append(this.el);

    joyZone.addEventListener('touchstart', (e) => {
      if (this.joyId !== null) return;
      const t = e.changedTouches[0]; this.joyId = t.identifier;
      this.joyCenter = { x: t.clientX, y: t.clientY };
      this.base.style.left = `${t.clientX}px`; this.base.style.top = `${t.clientY}px`; this.base.style.bottom = 'auto'; this.base.style.marginBottom = '0';
      e.preventDefault();
    }, { passive: false });
    look.addEventListener('touchstart', (e) => { if (this.lookId !== null) return; const t = e.changedTouches[0]; this.lookId = t.identifier; this.lookLast = { x: t.clientX, y: t.clientY }; e.preventDefault(); }, { passive: false });
    window.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joyId) {
          const R = 60 * (this.game.settings.value.controls.joystickSize ?? 1);
          let dx = t.clientX - this.joyCenter.x, dy = t.clientY - this.joyCenter.y;
          const len = Math.hypot(dx, dy); if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
          this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
          this.input.touchMove = { x: dx / R, y: -dy / R };
          if (len > R * 1.25 && -dy > R * 0.6) this.input.touchSprint = true;
        } else if (t.identifier === this.lookId) {
          this.input.look.x += (t.clientX - this.lookLast.x) * 1.1; this.input.look.y += (t.clientY - this.lookLast.y) * 1.1;
          this.lookLast = { x: t.clientX, y: t.clientY };
        }
      }
    }, { passive: true });
    const end = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.joyId) { this.joyId = null; this.input.touchMove = { x: 0, y: 0 }; this.input.touchSprint = false; this.knob.style.transform = ''; this.base.style.left = ''; this.base.style.top = ''; this.base.style.bottom = ''; this.base.style.marginBottom = ''; }
        if (t.identifier === this.lookId) this.lookId = null;
      }
    };
    window.addEventListener('touchend', end); window.addEventListener('touchcancel', end);
  }

  apply(c: ControlSettings): void { this.mode = c.showMobileControls; this.el.style.setProperty('--js', String(c.joystickSize)); this.show(this.visible); }
  show(on: boolean): void {
    this.visible = on;
    const enabled = this.mode === 'on' || (this.mode === 'auto' && isTouchDevice());
    this.el.classList.toggle('hidden', !(on && enabled));
  }
  setInteractReady(r: boolean): void { this.interactBtn.classList.toggle('ready', r); }
}
