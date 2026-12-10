import { Emitter } from '../utils/events';
import type { FlagValue, ProfileState, RunState, SaveData } from '../storage/types';
import { newRun, SaveManager } from '../storage/SaveManager';
import type { Difficulty } from '../config/game';
import { DIFFICULTIES } from '../config/game';
import { ITEMS } from '../config/items';
import { evidenceById } from '../config/evidence';

export type StateEvents = {
  flag: { key: string; value: FlagValue };
  inventory: { id: string; count: number; delta: number };
  evidence: { id: string };
  health: { value: number; delta: number };
  battery: { value: number };
  saved: { reason: string };
  changed: void;
};

/** Live game state backed by the save file. Every mutation goes through here. */
export class GameState extends Emitter<StateEvents> {
  data: SaveData;
  constructor(public saves: SaveManager, data: SaveData) { super(); this.data = data; }

  get run(): RunState { if (!this.data.run) throw new Error('no active run'); return this.data.run; }
  get hasRun(): boolean { return !!this.data.run; }
  get profile(): ProfileState { return this.data.profile; }
  get tuning() { return DIFFICULTIES[this.run.difficulty]; }

  startRun(difficulty: Difficulty, chapter = 1): void {
    this.data.run = newRun(difficulty, chapter);
    this.profile.stats.gamesStarted++;
    // Replaying a later chapter from Chapter Select grants the baseline kit of earlier chapters.
    if (chapter >= 2) Object.assign(this.data.run.inventory, { flashlight: 1, radio: 1, battery: 1 });
    if (chapter >= 3) Object.assign(this.data.run.inventory, { medkit: 1 });
    if (chapter >= 5) Object.assign(this.data.run.inventory, { phaseKey: 1, gasMask: 1 });
    this.save('new-run');
  }

  flag(key: string): FlagValue | undefined { return this.data.run?.flags[key]; }
  is(key: string): boolean { return !!this.data.run?.flags[key]; }
  setFlag(key: string, value: FlagValue = true): void {
    if (!this.data.run) return;
    if (this.run.flags[key] === value) return;
    this.run.flags[key] = value;
    this.emit('flag', { key, value });
    this.emit('changed', undefined);
  }

  count(item: string): number { return this.data.run?.inventory[item] ?? 0; }
  has(item: string): boolean { return this.count(item) > 0; }
  addItem(id: string, n = 1): void {
    if (!ITEMS[id]) { console.warn('[state] unknown item', id); return; }
    const inv = this.run.inventory;
    inv[id] = (inv[id] ?? 0) + n;
    if (!ITEMS[id].stackable) inv[id] = Math.min(inv[id], 1);
    this.profile.stats.itemsCollected += n;
    this.emit('inventory', { id, count: inv[id], delta: n });
    this.emit('changed', undefined);
  }
  removeItem(id: string, n = 1): boolean {
    const inv = this.run.inventory;
    if ((inv[id] ?? 0) < n) return false;
    inv[id] -= n;
    if (inv[id] <= 0) delete inv[id];
    this.emit('inventory', { id, count: inv[id] ?? 0, delta: -n });
    this.emit('changed', undefined);
    return true;
  }

  addEvidence(id: string): boolean {
    if (!evidenceById(id)) { console.warn('[state] unknown evidence', id); return false; }
    if (this.run.evidence.includes(id)) return false;
    this.run.evidence.push(id);
    this.profile.stats.evidenceFound++;
    this.emit('evidence', { id });
    this.emit('changed', undefined);
    return true;
  }

  setHealth(v: number): void {
    const prev = this.run.health;
    this.run.health = Math.max(0, Math.min(100, v));
    if (this.run.health !== prev) this.emit('health', { value: this.run.health, delta: this.run.health - prev });
  }
  setBattery(v: number): void {
    const nv = Math.max(0, Math.min(1, v));
    if (Math.abs(nv - this.run.battery) < 1e-6) return;
    this.run.battery = nv; this.emit('battery', { value: nv });
  }

  save(reason = 'manual'): void {
    this.saves.save(this.data);
    this.emit('saved', { reason });
  }
}
