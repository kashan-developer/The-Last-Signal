import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CHAPTERS, MAJOR_PUZZLES } from '../../src/story/missions';
import { DIALOGUE } from '../../src/story/dialogue';
import { EVIDENCE, KEY_EVIDENCE_COUNT } from '../../src/config/evidence';
import { ITEMS } from '../../src/config/items';
import { evaluate, type Condition } from '../../src/missions/conditions';
import { endingAvailability } from '../../src/story/endings';
import { ENDING_RULES } from '../../src/config/game';
import { newRun } from '../../src/storage/SaveManager';
import audio from '../../src/config/audio.json';

const SRC = join(__dirname, '../../src');
const allSource = (dir: string): string => readdirSync(dir, { withFileTypes: true }).map((d) => (d.isDirectory() ? allSource(join(dir, d.name)) : d.name.endsWith('.ts') ? readFileSync(join(dir, d.name), 'utf8') : '')).join('\n');
const code = allSource(SRC);
const scenes = allSource(join(SRC, 'scenes'));

function walk(c: Condition, out: { flags: Set<string>; items: Set<string>; evidence: Set<string>; prefixes: Set<string> }) {
  if ('flag' in c) out.flags.add(c.flag);
  else if ('item' in c) out.items.add(c.item);
  else if ('hasEvidence' in c) out.evidence.add(c.hasEvidence);
  else if ('flagCount' in c) out.prefixes.add(c.flagCount.prefix);
  else if ('all' in c) c.all.forEach((x) => walk(x, out));
  else if ('any' in c) c.any.forEach((x) => walk(x, out));
  else if ('not' in c) walk(c.not, out);
}

describe('story wiring', () => {
  const refs = { flags: new Set<string>(), items: new Set<string>(), evidence: new Set<string>(), prefixes: new Set<string>() };
  CHAPTERS.forEach((ch) => ch.missions.forEach((m) => m.objectives.forEach((o) => walk(o.when, refs))));

  it('has five chapters with missions', () => { expect(CHAPTERS.map((c) => c.n)).toEqual([1, 2, 3, 4, 5]); CHAPTERS.forEach((c) => expect(c.missions.length).toBeGreaterThan(3)); });
  it('every objective flag is set somewhere in the game code', () => {
    const missing = [...refs.flags].filter((f) => !code.includes(`'${f}'`) && !code.includes(`${f}:`));
    expect(missing).toEqual([]);
  });
  it('every counted flag prefix has enough setters in the levels', () => {
    for (const p of refs.prefixes) expect(scenes.includes(p), p).toBe(true);
  });
  it('every objective item exists and can be obtained', () => {
    for (const i of refs.items) { expect(ITEMS[i], i).toBeTruthy(); expect(scenes.includes(`'${i}'`), i).toBe(true); }
  });
  it('every objective evidence exists and is placed in a level', () => {
    for (const e of refs.evidence) { expect(EVIDENCE.find((x) => x.id === e), e).toBeTruthy(); expect(scenes.includes(`'${e}'`), e).toBe(true); }
  });
  it('every evidence item is obtainable somewhere', () => {
    const missing = EVIDENCE.filter((e) => !scenes.includes(`'${e.id}'`)).map((e) => e.id);
    expect(missing).toEqual([]);
  });
  it('every dialogue referenced in code exists', () => {
    const ids = new Set([...code.matchAll(/dialogue(?:\.play)?\(\s*'([a-z0-9_]+)'/g), ...code.matchAll(/(?:dialogue|lockedDialogue):\s*'([a-z0-9_]+)'/g)].map((m) => m[1]));
    for (const id of ids) expect(DIALOGUE[id], id).toBeTruthy();
    for (const d of Object.values(DIALOGUE)) for (const c of d.choices ?? []) if (c.next) expect(DIALOGUE[c.next], c.next).toBeTruthy();
  });
  it('every sound key played by levels is registered', () => {
    const keys = new Set(Object.keys((audio as { sounds?: object }).sounds ?? audio));
    const used = new Set([...scenes.matchAll(/(?:audio\.play|w\.sound)\(\s*'([a-z0-9_]+)'/g)].map((m) => m[1]));
    for (const k of used) expect(keys.has(k), k).toBe(true);
  });
  it('every major puzzle has a station in a level', () => { for (const p of MAJOR_PUZZLES) expect(scenes.includes(`'${p}'`), p).toBe(true); });
  it('truth ending threshold is reachable', () => { expect(ENDING_RULES.truthEvidenceRequired).toBeLessThanOrEqual(KEY_EVIDENCE_COUNT); });
});

describe('conditions', () => {
  const s = newRun('normal', 1);
  s.flags = { a: true, c1_battery_1: true, c1_battery_2: true, zero: false }; s.inventory = { fuse: 1 }; s.evidence = ['ev_hunter_note'];
  it('evaluates leaves and combinators', () => {
    expect(evaluate({ flag: 'a' }, s)).toBe(true);
    expect(evaluate({ flag: 'zero' }, s)).toBe(false);
    expect(evaluate({ item: 'fuse' }, s)).toBe(true);
    expect(evaluate({ hasEvidence: 'ev_hunter_note' }, s)).toBe(true);
    expect(evaluate({ flagCount: { prefix: 'c1_battery_', n: 2 } }, s)).toBe(true);
    expect(evaluate({ flagCount: { prefix: 'c1_battery_', n: 3 } }, s)).toBe(false);
    expect(evaluate({ all: [{ flag: 'a' }, { not: { flag: 'b' } }] }, s)).toBe(true);
    expect(evaluate({ any: [{ flag: 'b' }, { item: 'radio' }] }, s)).toBe(false);
  });
});

describe('endings', () => {
  it('escape is always available; rescue and truth depend on actions', () => {
    const s = newRun('normal', 5);
    const av = (id: string) => endingAvailability(s).find((e) => e.id === id)!.available;
    expect(av('escape')).toBe(true); expect(av('rescue')).toBe(false); expect(av('truth')).toBe(false);
    s.flags.ward_released = true; expect(av('rescue')).toBe(true);
    s.flags.evidence_matched = true; s.flags.data_preserved = true;
    expect(av('truth')).toBe(false); // not enough key evidence yet
    s.evidence = EVIDENCE.filter((e) => e.key).map((e) => e.id);
    expect(av('truth')).toBe(true);
  });
});
