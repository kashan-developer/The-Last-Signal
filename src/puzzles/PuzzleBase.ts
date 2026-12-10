import { h } from '../utils/dom';
import { icon } from '../ui/icons';
import type { UIManager } from '../ui/UIManager';
import type { AudioManager } from '../audio/AudioManager';

export interface PuzzleEnv {
  ui: UIManager;
  audio: AudioManager;
  /** returns true if a hint may be shown now (free, spare hint, or rewarded ad succeeded) */
  requestHint: () => Promise<boolean>;
  hintsEnabled: boolean;
}

/**
 * Base for DOM puzzle overlays. `open()` resolves true when solved, false when the player backs out.
 * Subclasses build their body in `build()` and call `this.solve()` / `this.fail()`.
 */
export abstract class Puzzle {
  protected el!: HTMLElement;
  protected body!: HTMLElement;
  protected hintBox!: HTMLElement;
  private resolve!: (v: boolean) => void;
  private hintIndex = 0;
  protected done = false;
  protected cleanups: (() => void)[] = [];

  constructor(protected env: PuzzleEnv, public id: string, public title: string, public subtitle: string, public hints: string[]) {}

  protected abstract build(): HTMLElement;

  open(): Promise<boolean> {
    return new Promise((res) => {
      this.resolve = res;
      this.hintBox = h('div', { class: 'hint-box', style: 'display:none' });
      this.body = h('div', { class: 'panel-body' });
      this.body.append(this.build(), this.hintBox);
      const hintBtn = this.hints.length && this.env.hintsEnabled ? h('button', { class: 'btn ghost small', html: `${icon('hint')} Hint`, onclick: () => void this.showHint() }) : null;
      this.el = h('div', { class: 'screen transparent' }, h('div', { class: 'panel puzzle' },
        h('div', { class: 'panel-head' }, h('div', { style: 'flex:1' }, h('div', { class: 'kicker' }, this.subtitle), h('h2', {}, this.title)), hintBtn, h('button', { class: 'close-x', 'aria-label': 'Close', onclick: () => this.cancel() }, '✕')),
        this.body));
      this.env.ui.push(`puzzle:${this.id}`, this.el, () => { if (!this.done) { this.done = true; this.teardown(); res(false); } });
    });
  }

  private async showHint(): Promise<void> {
    if (!(await this.env.requestHint())) return;
    const text = this.hints[Math.min(this.hintIndex, this.hints.length - 1)];
    this.hintIndex++;
    this.hintBox.style.display = '';
    this.hintBox.textContent = text;
  }

  protected solve(): void {
    if (this.done) return;
    this.done = true;
    this.env.audio.play('puzzle_success');
    this.env.audio.vibrate([30, 40, 60]);
    setTimeout(() => { this.teardown(); this.env.ui.close(`puzzle:${this.id}`); this.resolve(true); }, 900);
  }
  protected fail(): void { this.env.audio.play('puzzle_fail'); this.env.audio.vibrate(120); }
  cancel(): void { this.env.ui.close(`puzzle:${this.id}`); }
  protected teardown(): void { this.cleanups.forEach((f) => f()); this.cleanups = []; }
}
