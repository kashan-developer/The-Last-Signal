import { describe, expect, it } from 'vitest';
import { SaveManager, checksum, migrate, newRun, type KeyValueStore } from '../../src/storage/SaveManager';
import { SAVE_VERSION } from '../../src/storage/types';

const memStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k) };
};

describe('SaveManager', () => {
  it('starts fresh when nothing is stored', () => {
    const r = new SaveManager(memStore()).load();
    expect(r.status).toBe('new');
    expect(r.data.run).toBeNull();
    expect(r.data.version).toBe(SAVE_VERSION);
  });

  it('round-trips a run with checksum', () => {
    const store = memStore(); const sm = new SaveManager(store);
    const d = sm.load().data; d.run = newRun('survival', 2); d.run.flags.power_on = true; d.run.inventory.battery = 3;
    sm.save(d);
    const r = new SaveManager(store).load();
    expect(r.status).toBe('ok');
    expect(r.data.run?.difficulty).toBe('survival');
    expect(r.data.run?.flags.power_on).toBe(true);
    expect(r.data.run?.inventory.battery).toBe(3);
  });

  it('recovers from the backup when the primary save is corrupted', () => {
    const store = memStore(); const sm = new SaveManager(store);
    const d = sm.load().data; d.run = newRun('normal', 1); sm.save(d);
    d.run.flags.radio_repaired = true; sm.save(d); // previous save becomes backup
    const key = [...store.data.keys()].find((k) => k === 'tls.save')!;
    store.data.set(key, store.data.get(key)!.replace('radio_repaired', 'radio_rXpaired')); // checksum mismatch
    const r = new SaveManager(store).load();
    expect(r.status).toBe('recovered-backup');
    expect(r.data.run).not.toBeNull();
  });

  it('keeps the unreadable file and resets when no backup exists', () => {
    const store = memStore();
    store.data.set('tls.save', '{not json');
    const r = new SaveManager(store).load();
    expect(r.status).toBe('corrupted-reset');
    expect([...store.data.keys()].some((k) => k.startsWith('tls.save.corrupted.'))).toBe(true);
  });

  it('migrates a version-1 save to the current version', () => {
    const v1 = { version: 1, savedAt: 1, run: { chapter: 2, difficulty: 'normal', flags: {}, inventory: ['battery', 'battery', 'medkit'], evidence: [], health: 100, battery: 1, checkpoint: null, playSeconds: 10 }, profile: { chaptersUnlocked: 2 } };
    const d = migrate(v1);
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.run?.chapter).toBe(2);
    expect(d.profile.chaptersUnlocked).toBe(2);
    expect(d.run?.inventory).toEqual({ battery: 2, medkit: 1 });
    expect(d.run?.hints).toBe(0);
    expect(Array.isArray(d.profile.puzzlesSolvedIds)).toBe(true);
  });

  it('checksum is stable and sensitive', () => {
    expect(checksum('abc')).toBe(checksum('abc'));
    expect(checksum('abc')).not.toBe(checksum('abd'));
  });
});
