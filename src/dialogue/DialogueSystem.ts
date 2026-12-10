import { DIALOGUE, type Choice, type Line } from '../story/dialogue';
import type { UIManager } from '../ui/UIManager';
import type { AudioManager, Handle } from '../audio/AudioManager';
import type { GameState } from '../engine/GameState';
import { evaluate } from '../missions/conditions';
import { h, wait } from '../utils/dom';

/**
 * Plays dialogue with subtitles, optional recorded voice, radio static beds and branching choices.
 * Choices set flags / record decisions; every spoken line goes to the dialogue history.
 */
export class DialogueSystem {
  active = false;
  private advance: (() => void) | null = null;
  private voices = new Set<string>();

  constructor(private ui: UIManager, private audio: AudioManager, private state: GameState) {
    void fetch('assets/audio/dialogue/voice-manifest.json').then((r) => r.ok ? r.json() : { available: [] }).then((m) => { for (const v of m.available ?? []) this.voices.add(v); }).catch(() => {});
  }

  /** Skip to next line (E / Enter / tap). */
  next(): void { this.advance?.(); }

  async play(id: string): Promise<void> {
    const def = DIALOGUE[id];
    if (!def) { console.warn('[dialogue] missing', id); return; }
    this.active = true;
    try {
      for (const line of def.lines) await this.say(line);
      if (def.choices?.length) {
        const choice = await this.choose(def.choices);
        if (choice.setFlags) for (const [k, v] of Object.entries(choice.setFlags)) this.state.setFlag(k, v);
        if (choice.decision) this.state.run.decisions[choice.decision[0]] = choice.decision[1];
        this.state.run.dialogueHistory.push({ speaker: 'adam', text: `› ${choice.text}` });
        if (choice.next) await this.play(choice.next);
      } else if (def.then) await this.play(def.then);
    } finally { this.active = false; this.ui.clearSubtitle(); }
  }

  private async say(line: Line): Promise<void> {
    const dur = line.duration ?? Math.max(2200, Math.min(7500, line.text.length * 58));
    this.ui.subtitle(line.speaker, line.text, line.radio);
    this.state.run.dialogueHistory.push({ speaker: line.speaker, text: line.text });
    if (this.state.run.dialogueHistory.length > 200) this.state.run.dialogueHistory.splice(0, 50);
    let voice: Handle | null = null;
    let bed: Handle | null = null;
    if (line.radio) bed = this.audio.play(line.speaker === 'echo' ? 'cine_signal' : 'radio_voice', { volume: line.voice && this.voices.has(line.voice) ? 0.25 : 0.6, loop: true });
    if (line.voice && this.voices.has(line.voice)) voice = this.playVoice(line.voice);
    await new Promise<void>((res) => {
      const t = setTimeout(done, dur);
      const minT = performance.now() + 350;
      function done() { clearTimeout(t); res(); }
      this.advance = () => { if (performance.now() > minT) done(); };
    });
    this.advance = null;
    voice?.stop(0.2); bed?.stop(0.3);
    await wait(120);
  }

  private playVoice(id: string): Handle {
    const key = `voice_${id}`;
    if (!this.audio.def(key)) this.audio.register(key, { file: `assets/audio/dialogue/${id}.mp3`, bus: 'dialogue', volume: 1, priority: 5 });
    return this.audio.play(key);
  }

  private choose(choices: Choice[]): Promise<Choice> {
    return new Promise((res) => {
      const box = h('div', { class: 'choices' });
      const s = this.state.run;
      choices.forEach((c, i) => {
        const ok = !c.requires || evaluate(c.requires, s);
        const b = h('button', { class: 'btn choice', disabled: !ok, onclick: () => { cleanup(); res(c); } }, h('span', { class: 'num' }, `${i + 1}`), c.text, !ok && c.lockedReason ? h('small', {}, `Locked — ${c.lockedReason}`) : null);
        box.append(b);
      });
      const onKey = (e: KeyboardEvent) => { const n = Number(e.key); if (n >= 1 && n <= choices.length) (box.children[n - 1] as HTMLButtonElement).click(); };
      const cleanup = () => { window.removeEventListener('keydown', onKey); box.remove(); document.body.classList.remove('choosing'); };
      window.addEventListener('keydown', onKey);
      document.body.classList.add('choosing');
      this.ui.subtitleContainer.append(box);
      (box.querySelector('button:not([disabled])') as HTMLButtonElement | null)?.focus();
    });
  }
}
