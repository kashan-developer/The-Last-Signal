import { Puzzle, type PuzzleEnv } from './PuzzleBase';
import { h } from '../utils/dom';

export interface Band { label: string; targetFreq: number; targetAmp: number; targetPhase?: number; }

/** Pure scoring: 0 = perfect match, 1 = far off. Exported for unit tests. */
export function bandError(b: Band, freq: number, amp: number, phase = 0): number {
  const ef = Math.abs(freq - b.targetFreq) / 4;
  const ea = Math.abs(amp - b.targetAmp) / 1;
  let ep = 0;
  if (b.targetPhase !== undefined) { const d = Math.abs(phase - b.targetPhase) % 360; ep = Math.min(d, 360 - d) / 180; }
  return Math.min(1, ef * 0.5 + ea * 0.3 + ep * 0.4);
}

/**
 * Radio tuning puzzle: match the incoming waveform (frequency / gain, optionally phase) on one or more
 * bands. Holding a match for 1.2 s locks the band. Used for the radio repair (1 band) and the final
 * transmission (3 bands with an inverted 180° phase).
 */
export class FrequencyPuzzle extends Puzzle {
  private bands: Band[];
  private locked: boolean[];
  private current = 0;
  private vals = { f: 2, a: 0.3, p: 0 };
  private holdT = 0;

  constructor(env: PuzzleEnv, id: string, title: string, sub: string, bands: Band[], private usePhase: boolean, hints: string[], private onTune?: () => void) {
    super(env, id, title, sub, hints);
    this.bands = bands; this.locked = bands.map(() => false);
  }

  protected build(): HTMLElement {
    const canvas = h('canvas', { width: 900, height: 280 });
    const label = h('div', { class: 'kicker', style: 'margin-bottom:8px' });
    const meter = h('div', { class: 'lock-meter' }, h('div', {}));
    const status = h('div', { class: 'muted', style: 'margin-top:8px;font-size:13px' }, 'Turn the dials until the green trace overlays the incoming signal.');
    const slider = (name: string, min: number, max: number, step: number, key: 'f' | 'a' | 'p') => {
      const input = h('input', { type: 'range', min, max, step, value: this.vals[key], 'aria-label': name }) as HTMLInputElement;
      input.addEventListener('input', () => { this.vals[key] = Number(input.value); this.onTune?.(); this.env.audio.play('radio_tune', { volume: 0.4 }); });
      return h('div', { class: 'knob-wrap' }, name, input);
    };
    const knobs = h('div', { class: 'knobs' }, slider('Frequency', 0.5, 10, 0.01, 'f'), slider('Gain', 0.05, 1, 0.01, 'a'), this.usePhase ? slider('Phase', 0, 360, 1, 'p') : null);
    const ctx = canvas.getContext('2d')!;
    let raf = 0; let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const b = this.bands[this.current];
      const err = bandError(b, this.vals.f, this.vals.a, this.usePhase ? this.vals.p : 0);
      const W = canvas.width, H = canvas.height, t = now / 1000;
      ctx.fillStyle = '#040807'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(127,183,201,.12)'; ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 45) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 35) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      const noise = 0.08 + err * 0.5;
      const wave = (f: number, a: number, ph: number, color: string, jitter: number, lw: number) => {
        ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath();
        for (let x = 0; x <= W; x += 3) { const u = x / W; const y = H / 2 - Math.sin(u * f * Math.PI * 2 + t * 2 + (ph * Math.PI) / 180) * a * (H * 0.42) + (Math.random() - 0.5) * jitter * H * 0.3; x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
        ctx.stroke();
      };
      wave(b.targetFreq, b.targetAmp, b.targetPhase ?? 0, 'rgba(240,190,90,.75)', noise, 2);
      wave(this.vals.f, this.vals.a, this.usePhase ? this.vals.p : 0, err < 0.06 ? '#7cf2a4' : 'rgba(124,242,164,.55)', 0.02, 2.5);
      ctx.fillStyle = 'rgba(230,226,216,.6)'; ctx.font = '14px monospace';
      ctx.fillText(`${(140 + this.vals.f * 1.03).toFixed(3)} MHz   SNR ${Math.max(0, (1 - err) * 32).toFixed(1)} dB`, 14, 22);
      label.textContent = this.bands.length > 1 ? `Band ${this.current + 1} of ${this.bands.length} — ${b.label}` : b.label;
      if (!this.done) {
        if (err < 0.06) this.holdT += dt; else this.holdT = Math.max(0, this.holdT - dt * 2);
        (meter.firstChild as HTMLElement).style.width = `${Math.min(1, this.holdT / 1.2) * 100}%`;
        if (this.holdT >= 1.2) {
          this.locked[this.current] = true; this.holdT = 0;
          this.env.audio.play('computer');
          const next = this.locked.findIndex((l) => !l);
          if (next === -1) { status.textContent = 'Signal locked.'; this.solve(); }
          else { this.current = next; status.textContent = `Band locked. ${this.locked.filter(Boolean).length}/${this.bands.length}`; this.vals = { f: 2, a: 0.3, p: 0 }; knobs.querySelectorAll('input').forEach((i, k) => { (i as HTMLInputElement).value = String([2, 0.3, 0][k]); }); }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const staticH = this.env.audio.play('amb_static', { volume: 0.5, loop: true });
    this.cleanups.push(() => { cancelAnimationFrame(raf); staticH.stop(0.3); });
    return h('div', {}, label, canvas, meter, knobs, status);
  }
}
