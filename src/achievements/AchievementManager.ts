import { ACHIEVEMENTS, type AchievementDef } from '../config/achievements';
import type { ProfileState } from '../storage/types';
import { Emitter } from '../utils/events';
import { EVIDENCE } from '../config/evidence';
import { MAJOR_PUZZLES } from '../story/missions';

type Events = { unlocked: AchievementDef };

/** Persistent achievements stored in the profile. Targets for counting achievements are derived from content. */
export class AchievementManager extends Emitter<Events> {
  constructor(private profile: () => ProfileState) { super(); }

  target(id: string): number {
    if (id === 'master_investigator') return EVIDENCE.length;
    if (id === 'puzzle_expert') return MAJOR_PUZZLES.length;
    if (id === 'complete_story') return 3;
    return ACHIEVEMENTS.find((a) => a.id === id)?.target ?? 1;
  }

  state(id: string) { return this.profile().achievements[id] ?? { unlocked: false, progress: 0 }; }

  unlock(id: string): void { this.progress(id, this.target(id)); }

  progress(id: string, value: number): void {
    const def = ACHIEVEMENTS.find((a) => a.id === id); if (!def) return;
    const p = this.profile();
    const cur = p.achievements[id] ?? { unlocked: false, progress: 0 };
    if (cur.unlocked) return;
    cur.progress = Math.max(cur.progress, value);
    if (cur.progress >= this.target(id)) { cur.unlocked = true; cur.at = Date.now(); p.achievements[id] = cur; this.emit('unlocked', def); }
    else p.achievements[id] = cur;
  }

  list() { return ACHIEVEMENTS.map((a) => ({ def: a, ...this.state(a.id), target: this.target(a.id) })); }
}
