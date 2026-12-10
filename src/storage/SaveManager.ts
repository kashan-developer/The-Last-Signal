import { SAVE_VERSION, type ProfileState, type RunState, type SaveData } from './types';
import type { Difficulty } from '../config/game';

/** Storage backend abstraction so the save system is testable and can mirror to IndexedDB. */
export interface KeyValueStore { get(key: string): string | null; set(key: string, value: string): void; remove(key: string): void; }

export const localStore: KeyValueStore = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { console.warn('[save] localStorage write failed', e); } },
  remove: (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

const KEY = 'tls.save';
const BACKUP_KEY = 'tls.save.backup';

export function defaultProfile(): ProfileState {
  return {
    chaptersUnlocked: 1, chaptersCompleted: [], endingsUnlocked: [], achievements: {},
    stats: { totalPlaySeconds: 0, deaths: 0, puzzlesSolved: 0, itemsCollected: 0, evidenceFound: 0, distanceWalked: 0, gamesStarted: 0, adsWatched: 0 },
    cosmetics: [], entitlements: [], puzzlesSolvedIds: [], evidenceSeen: [], seenIntro: false, firstLaunchAt: Date.now(),
  };
}

export function newRun(difficulty: Difficulty, chapter = 1): RunState {
  return {
    difficulty, chapter, flags: {}, inventory: {}, evidence: [], health: 100, battery: 1, flashlightOn: false, hints: 0,
    checkpoint: null, decisions: {}, dialogueHistory: [], startedAt: Date.now(), playSeconds: 0,
  };
}

/** FNV-1a checksum used to detect truncated / hand-edited saves. */
export function checksum(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
}

/** Ordered migrations: index n upgrades version n -> n+1. */
type Migration = (d: Record<string, any>) => Record<string, any>;
export const MIGRATIONS: Record<number, Migration> = {
  1: (d) => { // v1 had a flat `inventory` array of ids
    if (d.run && Array.isArray(d.run.inventory)) {
      const inv: Record<string, number> = {};
      for (const id of d.run.inventory) inv[id] = (inv[id] ?? 0) + 1;
      d.run.inventory = inv;
    }
    return { ...d, version: 2 };
  },
  2: (d) => { // v2 lacked hints, decisions and cosmetics
    if (d.run) { d.run.hints ??= 0; d.run.decisions ??= {}; d.run.dialogueHistory ??= []; }
    if (d.profile) { d.profile.cosmetics ??= []; d.profile.entitlements ??= []; }
    return { ...d, version: 3 };
  },
};

export function migrate(raw: Record<string, any>): SaveData {
  let d = { ...raw };
  let v = typeof d.version === 'number' ? d.version : 1;
  if (v > SAVE_VERSION) throw new Error(`save version ${v} is newer than supported ${SAVE_VERSION}`);
  while (v < SAVE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`no migration from v${v}`);
    d = m(d); v = d.version;
  }
  // fill any missing fields defensively
  const profile = { ...defaultProfile(), ...(d.profile ?? {}) };
  profile.stats = { ...defaultProfile().stats, ...(d.profile?.stats ?? {}) };
  return { version: SAVE_VERSION, savedAt: d.savedAt ?? Date.now(), run: d.run ? sanitizeRun(d.run) : null, profile };
}

function sanitizeRun(r: Record<string, any>): RunState {
  const base = newRun(['story', 'normal', 'survival'].includes(r.difficulty) ? r.difficulty : 'normal');
  const run = { ...base, ...r } as RunState;
  run.chapter = Math.min(5, Math.max(1, Math.floor(Number(run.chapter) || 1)));
  run.health = Math.min(100, Math.max(1, Number(run.health) || 100));
  run.battery = Math.min(1, Math.max(0, Number(run.battery) || 0));
  if (typeof run.flags !== 'object' || !run.flags) run.flags = {};
  if (typeof run.inventory !== 'object' || !run.inventory) run.inventory = {};
  if (!Array.isArray(run.evidence)) run.evidence = [];
  return run;
}

export type LoadResult = { data: SaveData; status: 'ok' | 'new' | 'recovered-backup' | 'corrupted-reset' | 'migrated' };

export class SaveManager {
  constructor(private store: KeyValueStore = localStore) {}

  serialize(data: SaveData): string {
    const body = JSON.stringify({ ...data, version: SAVE_VERSION, savedAt: Date.now() });
    return JSON.stringify({ c: checksum(body), b: body });
  }

  private parse(text: string | null): Record<string, any> | null {
    if (!text) return null;
    try {
      const wrap = JSON.parse(text);
      if (typeof wrap?.b !== 'string') return wrap && typeof wrap === 'object' && 'profile' in wrap ? wrap : null; // legacy unwrapped
      if (checksum(wrap.b) !== wrap.c) return null;
      return JSON.parse(wrap.b);
    } catch { return null; }
  }

  load(): LoadResult {
    const primaryText = this.store.get(KEY);
    const primary = this.parse(primaryText);
    if (primary) {
      try {
        const wasOld = primary.version !== SAVE_VERSION;
        const data = migrate(primary);
        return { data, status: wasOld ? 'migrated' : 'ok' };
      } catch (e) { console.warn('[save] primary save unusable', e); }
    }
    const backup = this.parse(this.store.get(BACKUP_KEY));
    if (backup) {
      try { const data = migrate(backup); this.save(data); return { data, status: 'recovered-backup' }; } catch { /* fallthrough */ }
    }
    const fresh: SaveData = { version: SAVE_VERSION, savedAt: Date.now(), run: null, profile: defaultProfile() };
    if (primaryText) {
      // Keep the unreadable file for support/debugging instead of silently destroying it.
      this.store.set(`${KEY}.corrupted.${Date.now()}`, primaryText.slice(0, 200000));
      this.save(fresh);
      return { data: fresh, status: 'corrupted-reset' };
    }
    return { data: fresh, status: 'new' };
  }

  save(data: SaveData): void {
    const text = this.serialize(data);
    const prev = this.store.get(KEY);
    if (prev && this.parse(prev)) this.store.set(BACKUP_KEY, prev);
    this.store.set(KEY, text);
    void mirrorToIndexedDB(text);
  }

  resetAll(): SaveData {
    this.store.remove(KEY); this.store.remove(BACKUP_KEY);
    void mirrorToIndexedDB(null);
    const fresh: SaveData = { version: SAVE_VERSION, savedAt: Date.now(), run: null, profile: defaultProfile() };
    this.save(fresh);
    return fresh;
  }
}

/** Secondary copy in IndexedDB (survives some localStorage quota evictions). Best-effort. */
async function mirrorToIndexedDB(text: string | null): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const req = indexedDB.open('the-last-signal', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('saves');
      req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
    });
    const tx = db.transaction('saves', 'readwrite');
    if (text === null) tx.objectStore('saves').delete('main'); else tx.objectStore('saves').put(text, 'main');
    await new Promise((r) => { tx.oncomplete = r; tx.onerror = r; });
    db.close();
  } catch { /* private mode etc. */ }
}

/** Restore from IndexedDB if localStorage was wiped. Called once at boot. */
export async function restoreFromIndexedDB(store: KeyValueStore = localStore): Promise<boolean> {
  if (store.get(KEY) || typeof indexedDB === 'undefined') return false;
  try {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const req = indexedDB.open('the-last-signal', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('saves');
      req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error);
    });
    const text = await new Promise<string | undefined>((res) => {
      const r = db.transaction('saves').objectStore('saves').get('main');
      r.onsuccess = () => res(r.result as string | undefined); r.onerror = () => res(undefined);
    });
    db.close();
    if (text) { store.set(KEY, text); return true; }
  } catch { /* ignore */ }
  return false;
}
