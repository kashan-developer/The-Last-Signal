import { Puzzle, type PuzzleEnv } from './PuzzleBase';
import { h } from '../utils/dom';

export const GEN_SEQUENCE = ['fuel', 'plug', 'valve', 'choke', 'prime', 'pull'] as const;
export type GenStep = (typeof GEN_SEQUENCE)[number];

/** Pure step validator: steps must happen in order; a wrong step resets priming. */
export function nextGenState(done: GenStep[], step: GenStep): { ok: boolean; done: GenStep[]; msg: string } {
  const expected = GEN_SEQUENCE[done.length];
  if (step === expected) return { ok: true, done: [...done, step], msg: '' };
  const msgs: Partial<Record<GenStep, string>> = { pull: 'The engine coughs and dies. Something was missed.', prime: 'Nothing to prime — the fuel isn\'t flowing yet.', choke: 'Choke set, but there\'s no fuel in the line.', valve: 'The tank is empty.' };
  return { ok: false, done: done.filter((s) => s === 'fuel' || s === 'plug'), msg: msgs[step] ?? 'That doesn\'t do anything yet.' };
}

/** Generator repair: refuel, fit the spark plug, open the valve, choke, prime, then a timed starter pull. */
export class GeneratorPuzzle extends Puzzle {
  private done_: GenStep[] = [];
  private primes = 0;
  constructor(env: PuzzleEnv, id: string, hints: string[]) { super(env, id, 'Village Generator', 'Restore electricity', hints); }

  protected build(): HTMLElement {
    const msg = h('div', { class: 'muted', style: 'margin-top:12px;min-height:20px;font-size:13px' }, 'A diesel generator. Dry tank, cracked spark plug, everything cold.');
    const labels: Record<GenStep, [string, string]> = {
      fuel: ['Refuel', 'Pour the fuel can in'], plug: ['Spark plug', 'Replace the cracked plug'], valve: ['Fuel valve', 'Open the fuel cock'],
      choke: ['Choke', 'Close the choke (cold start)'], prime: ['Primer', 'Pump the primer bulb ×3'], pull: ['Starter', 'Pull the cord in rhythm'],
    };
    const timing = h('div', { class: 'timing', style: 'display:none' }, h('div', { class: 'zone', style: 'left:62%;width:14%' }), h('div', { class: 'needle' }));
    const grid = h('div', { class: 'gen-steps' });
    const draw = () => {
      grid.innerHTML = '';
      for (const s of GEN_SEQUENCE) {
        const [t, d] = labels[s];
        grid.append(h('button', { class: `gen-step ${this.done_.includes(s) ? 'done' : ''}`, onclick: () => this.step(s, msg, timing, draw) }, h('div', { style: 'font-size:14px;letter-spacing:.1em;text-transform:uppercase' }, t), h('div', { class: 'muted', style: 'font-size:12px;margin-top:6px' }, d, s === 'prime' ? ` (${this.primes}/3)` : '')));
      }
    };
    draw();
    // starter timing needle
    let raf = 0; const needle = timing.querySelector('.needle') as HTMLElement; let pos = 0, dir = 1;
    const loop = () => { pos += dir * 1.4; if (pos > 100 || pos < 0) dir *= -1; needle.style.left = `${pos}%`; raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    this.cleanups.push(() => cancelAnimationFrame(raf));
    (timing as HTMLElement).dataset.pos = '0';
    timing.addEventListener('pointerdown', () => this.pull(pos, msg, timing, draw));
    return h('div', {}, grid, timing, msg);
  }

  private step(s: GenStep, msg: HTMLElement, timing: HTMLElement, draw: () => void): void {
    if (this.done) return;
    if (s === 'pull' && this.done_.length === 5) { timing.style.display = ''; msg.textContent = 'Tap the gauge when the needle is in the green zone.'; return; }
    if (s === 'prime' && this.done_.length === 4) {
      this.primes++; this.env.audio.play('drawer_open', { volume: 0.4, rate: 1.6 });
      if (this.primes < 3) { msg.textContent = `Primer pumped (${this.primes}/3).`; draw(); return; }
    }
    const r = nextGenState(this.done_, s);
    this.done_ = r.done;
    if (!r.ok) { this.primes = 0; this.fail(); msg.textContent = r.msg; } else { this.env.audio.play('switch', { volume: 0.5 }); msg.textContent = ''; }
    draw();
  }

  private pull(pos: number, msg: HTMLElement, timing: HTMLElement, draw: () => void): void {
    if (this.done) return;
    if (pos >= 62 && pos <= 76) {
      this.done_ = [...this.done_, 'pull']; draw(); timing.style.display = 'none';
      this.env.audio.play('generator_start'); msg.textContent = 'The engine catches, stutters — and roars.'; this.solve();
    } else { this.fail(); this.env.audio.play('cine_engine_fail', { volume: 0.4, rate: 1.8 }); msg.textContent = 'Bad pull. Wait for the needle to reach the green.'; }
  }
}
