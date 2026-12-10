import { Emitter } from '../utils/events';
import { evaluate, progressOf } from './conditions';
import { chapterDef, type MissionDef, type ObjectiveDef } from '../story/missions';
import type { RunState } from '../storage/types';

type MissionEvents = {
  missionStarted: MissionDef;
  missionCompleted: MissionDef;
  objectiveCompleted: { mission: MissionDef; objective: ObjectiveDef };
  chapterObjectivesDone: number;
};

export interface ObjectiveView { id: string; text: string; done: boolean; optional: boolean; progress: string | null; hint?: string; }

/**
 * Tracks the active chapter's missions. Missions are sequential: the current mission is the first one
 * whose required objectives are not all satisfied. Objectives can be completed out of order (e.g.
 * picking up an item early), which immediately satisfies them when their mission becomes current.
 */
export class MissionManager extends Emitter<MissionEvents> {
  chapter = 1;
  private doneObjectives = new Set<string>();
  private doneMissions = new Set<string>();
  private getState: () => RunState;

  constructor(getState: () => RunState) { super(); this.getState = getState; }

  load(chapter: number): void {
    this.chapter = chapter;
    this.doneMissions.clear(); this.doneObjectives.clear();
    const s = this.getState();
    // silently mark already-satisfied missions (resume from save)
    for (const m of this.missions) {
      for (const ob of m.objectives) if (evaluate(ob.when, s)) this.doneObjectives.add(`${m.id}.${ob.id}`);
      if (this.isComplete(m, s) && s.flags[`mission:${m.id}`]) this.doneMissions.add(m.id); else break;
    }
  }

  get missions(): MissionDef[] { return chapterDef(this.chapter).missions; }
  get current(): MissionDef | null { return this.missions.find((m) => !this.doneMissions.has(m.id)) ?? null; }
  get allDone(): boolean { return this.current === null; }
  get completedCount(): number { return this.doneMissions.size; }

  isComplete(m: MissionDef, s = this.getState()): boolean { return m.objectives.filter((o) => !o.optional).every((o) => evaluate(o.when, s)); }

  /** Re-evaluate after any state change. Emits events for newly completed objectives/missions. */
  evaluate(): void {
    const s = this.getState();
    let guard = 0;
    while (guard++ < 20) {
      const m = this.current; if (!m) return;
      for (const ob of m.objectives) {
        const key = `${m.id}.${ob.id}`;
        if (!this.doneObjectives.has(key) && evaluate(ob.when, s)) { this.doneObjectives.add(key); this.emit('objectiveCompleted', { mission: m, objective: ob }); }
      }
      if (!this.isComplete(m, s)) return;
      this.doneMissions.add(m.id);
      s.flags[`mission:${m.id}`] = true;
      this.emit('missionCompleted', m);
      const next = this.current;
      if (next) this.emit('missionStarted', next); else { this.emit('chapterObjectivesDone', this.chapter); return; }
    }
  }

  view(m: MissionDef | null = this.current): ObjectiveView[] {
    if (!m) return [];
    const s = this.getState();
    return m.objectives.map((o) => {
      const p = progressOf(o.when, s);
      return { id: o.id, text: o.text, done: evaluate(o.when, s), optional: !!o.optional, progress: p ? `${p.have}/${p.need}` : null, hint: o.hint };
    });
  }

  /** First unmet objective's hint for the hint system. */
  currentHint(): string | null { const v = this.view().find((o) => !o.done && o.hint); return v?.hint ?? null; }
}
