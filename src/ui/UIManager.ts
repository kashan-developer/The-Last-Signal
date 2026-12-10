import { h, wait } from '../utils/dom';
import { icon } from './icons';
import type { AudioManager } from '../audio/AudioManager';
import { SPEAKERS } from '../story/dialogue';
import type { ObjectiveView } from '../missions/MissionManager';
import type { AccessibilitySettings } from '../storage/Settings';

/**
 * DOM overlay UI: HUD, prompts, subtitles, toasts, banners, fades, loading screen and a modal
 * screen stack. Screens are plain functions returning an element (see ui/screens.ts).
 */
export class UIManager {
  root: HTMLElement;
  hud: HTMLElement;
  private crosshair: HTMLElement;
  private prompt: HTMLElement;
  private objective: HTMLElement;
  private bars: Record<'health' | 'stamina' | 'battery', HTMLElement>;
  private damage: HTMLElement;
  private subs: HTMLElement;
  private toasts: HTMLElement;
  private fadeEl: HTMLElement;
  private stack: { el: HTMLElement; onClose?: () => void; id: string }[] = [];
  private loadingEl: HTMLElement | null = null;
  private subTimer = 0;

  constructor(root: HTMLElement, private audio: AudioManager) {
    this.root = root;
    this.crosshair = h('div', { class: 'crosshair' });
    this.prompt = h('div', { class: 'prompt' });
    this.objective = h('div', { class: 'objective' });
    const bar = (cls: string, ic: string) => h('div', { class: `bar ${cls}`, html: `${icon(ic)}<div class="track"><div class="fill"></div></div>` });
    this.bars = { health: bar('health', 'heart'), stamina: bar('stamina', 'run'), battery: bar('battery', 'battery') };
    this.hud = h('div', { class: 'hud hidden' }, this.crosshair, this.prompt, this.objective, h('div', { class: 'vitals' }, this.bars.health, this.bars.stamina, this.bars.battery));
    this.damage = h('div', { class: 'damage-vignette' });
    this.subs = h('div', { class: 'subtitles' });
    this.toasts = h('div', { class: 'toasts' });
    this.fadeEl = h('div', { class: 'fade' });
    root.append(this.damage, this.hud, this.subs, this.toasts, this.fadeEl);
    // UI sounds for every button
    root.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) this.audio.play('ui_click'); });
    root.addEventListener('pointerover', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b && !b.disabled && (e as PointerEvent).pointerType === 'mouse') this.audio.play('ui_hover'); });
  }

  applyAccessibility(a: AccessibilitySettings): void {
    document.documentElement.style.setProperty('--sub-size', { small: '16px', medium: '20px', large: '25px', xl: '31px' }[a.subtitleSize]);
    this.root.classList.toggle('hc', a.highContrastIndicators);
    document.body.classList.toggle('reduced-motion', a.reducedMotion);
    this.subs.style.display = a.subtitles ? '' : 'none';
  }

  showHud(on: boolean): void { this.hud.classList.toggle('hidden', !on); }

  setPrompt(text: string | null, keyLabel = 'E'): void {
    this.crosshair.classList.toggle('focus', !!text);
    if (text) { this.prompt.innerHTML = `<span class="key">${keyLabel}</span><span>${text}</span>`; this.prompt.classList.add('show'); }
    else this.prompt.classList.remove('show');
  }

  setObjective(title: string | null, items: ObjectiveView[]): void {
    if (!title) { this.objective.innerHTML = ''; return; }
    this.objective.innerHTML = '';
    this.objective.append(h('div', { class: 'mtitle' }, title), h('ul', {}, ...items.map((o) => h('li', { class: `${o.done ? 'done' : ''} ${o.optional ? 'opt' : ''}` }, `${o.optional ? '(Optional) ' : ''}${o.text}${o.progress && !o.done ? ` — ${o.progress}` : ''}`))));
  }

  setVitals(health: number, stamina: number, battery: number, hasFlashlight: boolean): void {
    const set = (k: 'health' | 'stamina' | 'battery', v: number, low: boolean) => { (this.bars[k].querySelector('.fill') as HTMLElement).style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; this.bars[k].classList.toggle('low', low); };
    set('health', health / 100, health < 30);
    set('stamina', stamina, false);
    set('battery', battery, battery < 0.15);
    this.bars.battery.style.display = hasFlashlight ? '' : 'none';
    this.bars.stamina.style.opacity = stamina > 0.98 ? '0.35' : '1';
  }

  damageFlash(strength: number): void { this.damage.style.opacity = String(Math.min(1, strength)); setTimeout(() => { this.damage.style.opacity = '0'; }, 220); }
  lowHealth(v: number): void { if (v < 30) this.damage.style.opacity = String(0.25 + (30 - v) / 60); }

  subtitle(speaker: string, text: string, radio = false, duration = 0): void {
    clearTimeout(this.subTimer);
    const sp = SPEAKERS[speaker] ?? { name: speaker, color: '#ddd' };
    this.subs.innerHTML = '';
    const el = h('div', { class: `subtitle ${radio ? 'radio' : ''}` });
    if (sp.name) el.append(h('span', { class: 'who', style: `color:${sp.color}` }, sp.name + ':'));
    el.append(text);
    this.subs.append(el);
    if (duration > 0) this.subTimer = window.setTimeout(() => this.clearSubtitle(), duration);
  }
  clearSubtitle(): void { this.subs.innerHTML = ''; }
  get subtitleContainer() { return this.subs; }

  toast(title: string, body: string, ic = 'note', kind = ''): void {
    const t = h('div', { class: `toast ${kind}`, html: `${icon(ic)}<div><div class="tt">${title}</div><div>${body}</div></div>` });
    this.toasts.append(t);
    while (this.toasts.children.length > 4) this.toasts.firstElementChild?.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 3800);
  }

  async banner(kicker: string, title: string, ms = 3200): Promise<void> {
    const b = h('div', { class: 'center-banner' }, h('div', { class: 'kicker' }, kicker), h('h1', {}, title));
    this.root.append(b);
    await wait(ms);
    b.style.transition = 'opacity .8s'; b.style.opacity = '0';
    await wait(800); b.remove();
  }

  letterbox(on: boolean): void { this.root.classList.toggle('letterbox', on); }

  async fade(toBlack: boolean, ms = 800): Promise<void> {
    this.fadeEl.style.transitionDuration = `${ms}ms`;
    this.fadeEl.classList.toggle('on', toBlack);
    await wait(ms);
  }

  // ---------- loading ----------
  showLoading(kicker: string, title: string, text: string, tip: string): void {
    this.hideLoading();
    this.loadingEl = h('div', { class: 'loading' },
      h('div', { class: 'bg' }),
      h('div', { class: 'content' }, h('div', { class: 'kicker' }, kicker), h('h1', {}, title), h('p', {}, text),
        h('div', { class: 'progress' }, h('div', {})), h('div', { class: 'status' }, 'Preparing…')),
      h('div', { class: 'tip' }, tip));
    this.root.append(this.loadingEl);
  }
  setLoading(f: number, status?: string): void {
    if (!this.loadingEl) return;
    (this.loadingEl.querySelector('.progress div') as HTMLElement).style.width = `${Math.round(f * 100)}%`;
    if (status) (this.loadingEl.querySelector('.status') as HTMLElement).textContent = status;
  }
  async hideLoading(): Promise<void> {
    const el = this.loadingEl; this.loadingEl = null;
    if (!el) return;
    el.style.transition = 'opacity .8s'; el.style.opacity = '0';
    await wait(800); el.remove();
  }

  // ---------- modal screens ----------
  push(id: string, el: HTMLElement, onClose?: () => void): HTMLElement {
    this.stack.push({ el, onClose, id });
    el.dataset.screen = id;
    this.root.append(el);
    const first = el.querySelector<HTMLElement>('button:not([disabled]), [tabindex]');
    first?.focus({ preventScroll: true });
    return el;
  }
  pop(): boolean {
    const top = this.stack.pop(); if (!top) return false;
    top.el.remove(); top.onClose?.();
    return true;
  }
  close(id: string): void { const i = this.stack.findIndex((s) => s.id === id); if (i >= 0) { const [s] = this.stack.splice(i, 1); s.el.remove(); s.onClose?.(); } }
  closeAll(): void { while (this.stack.length) this.pop(); }
  get top(): string | null { return this.stack[this.stack.length - 1]?.id ?? null; }
  isOpen(id: string): boolean { return this.stack.some((s) => s.id === id); }
  get anyOpen(): boolean { return this.stack.length > 0; }

  /** Confirmation dialog. */
  confirm(title: string, body: string, ok = 'Confirm', cancel = 'Cancel', danger = false): Promise<boolean> {
    return new Promise((res) => {
      const done = (v: boolean) => { this.close('confirm'); res(v); };
      const el = h('div', { class: 'screen transparent' }, h('div', { class: 'panel', style: 'min-width:min(460px,92vw)' },
        h('div', { class: 'panel-head' }, h('h2', {}, title)),
        h('div', { class: 'panel-body' }, h('p', { style: 'line-height:1.6;margin:0' }, body)),
        h('div', { class: 'panel-foot' }, h('button', { class: 'btn ghost', onclick: () => done(false) }, cancel), h('button', { class: `btn ${danger ? 'danger' : ''}`, onclick: () => done(true) }, ok))));
      this.push('confirm', el, () => {});
    });
  }
}
