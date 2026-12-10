import { describe, expect, it } from 'vitest';
import { MissionManager } from '../../src/missions/MissionManager';
import { newRun } from '../../src/storage/SaveManager';

describe('MissionManager', () => {
  it('advances chapter 1 missions in order as flags are set', () => {
    const s = newRun('normal', 1);
    const mm = new MissionManager(() => s); mm.load(1);
    const done: string[] = []; mm.on('missionCompleted', (m) => done.push(m.id));
    expect(mm.current?.id).toBe('m1_exit');
    s.flags.car_exited = true; mm.evaluate();
    expect(mm.current?.id).toBe('m1_flashlight');
    s.inventory.flashlight = 1; s.flags.c1_battery_1 = true; mm.evaluate();
    expect(mm.current?.id).toBe('m1_batteries');
    s.flags.c1_battery_2 = true; mm.evaluate();
    expect(done).toEqual(['m1_exit', 'm1_flashlight', 'm1_batteries']);
    expect(s.flags['mission:m1_batteries']).toBe(true);
  });
  it('restores progress silently on load', () => {
    const s = newRun('normal', 1);
    Object.assign(s.flags, { car_exited: true, 'mission:m1_exit': true });
    const mm = new MissionManager(() => s); mm.load(1);
    expect(mm.current?.id).toBe('m1_flashlight');
  });
  it('optional objectives do not block completion', () => {
    const s = newRun('normal', 1);
    const mm = new MissionManager(() => s); mm.load(1);
    const note = mm.missions.find((m) => m.id === 'm1_note')!;
    s.evidence.push('ev_hunter_note');
    expect(mm.isComplete(note, s)).toBe(true);
  });
});
