import { Puzzle, type PuzzleEnv } from './PuzzleBase';
import { h } from '../utils/dom';

export function checkCode(input: string, code: string): 'ok' | 'wrong' | 'partial' { if (input === code) return 'ok'; if (input.length >= code.length) return 'wrong'; return 'partial'; }

/** Numeric keypad / lockbox. Wrong codes give feedback; three wrong attempts add a short lockout. */
export class KeypadPuzzle extends Puzzle {
  private input = '';
  private attempts = 0;
  private lockedUntil = 0;
  constructor(env: PuzzleEnv, id: string, title: string, sub: string, private code: string, hints: string[], private flavor: string) { super(env, id, title, sub, hints); }

  protected build(): HTMLElement {
    const display = h('div', { class: 'keypad-display' }, '');
    const msg = h('div', { class: 'muted', style: 'text-align:center;margin-top:10px;font-size:13px' }, this.flavor);
    const press = (k: string) => {
      if (this.done || Date.now() < this.lockedUntil) return;
      this.env.audio.play('computer', { volume: 0.35, rate: 1.4 });
      if (k === 'C') this.input = '';
      else if (k === '⏎') this.submit(display, msg);
      else if (this.input.length < this.code.length) this.input += k;
      display.textContent = this.input.padEnd(this.code.length, '·');
      if (this.input.length === this.code.length && k !== '⏎') this.submit(display, msg);
    };
    const pad = h('div', { class: 'keypad' }, ...['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⏎'].map((k) => h('button', { onclick: () => press(k) }, k)));
    const onKey = (e: KeyboardEvent) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('C'); else if (e.key === 'Enter') press('⏎'); };
    window.addEventListener('keydown', onKey); this.cleanups.push(() => window.removeEventListener('keydown', onKey));
    display.textContent = ''.padEnd(this.code.length, '·');
    return h('div', { style: 'max-width:360px;margin:0 auto' }, display, pad, msg);
  }

  private submit(display: HTMLElement, msg: HTMLElement): void {
    const r = checkCode(this.input, this.code);
    if (r === 'ok') { display.textContent = 'ACCESS'; this.solve(); return; }
    if (r === 'wrong') {
      this.attempts++; this.fail();
      display.classList.add('err'); display.textContent = 'DENIED';
      if (this.attempts % 3 === 0) { this.lockedUntil = Date.now() + 5000; msg.textContent = 'Too many attempts — keypad locked for 5 seconds.'; }
      setTimeout(() => { display.classList.remove('err'); this.input = ''; display.textContent = ''.padEnd(this.code.length, '·'); }, 900);
    }
  }
}
