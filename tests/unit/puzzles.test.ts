import { describe, expect, it } from 'vitest';
import { parseLayout, solved, mask } from '../../src/puzzles/CircuitPuzzle';
import { BREAKER, COMMS, TOWER, type CircuitLayout } from '../../src/puzzles/layouts';
import { checkCode } from '../../src/puzzles/KeypadPuzzle';
import { TerminalShell } from '../../src/puzzles/TerminalPuzzle';
import { GEN_SEQUENCE, nextGenState, type GenStep } from '../../src/puzzles/GeneratorPuzzle';
import { bandError } from '../../src/puzzles/FrequencyPuzzle';
import { scoreCase, CLAIMS } from '../../src/puzzles/EvidenceMatchPuzzle';

describe('circuit puzzles', () => {
  it('rotates masks clockwise', () => {
    expect(mask({ kind: 'end', rot: 0 })).toBe(1); // N
    expect(mask({ kind: 'end', rot: 1 })).toBe(2); // E
    expect(mask({ kind: 'straight', rot: 1 })).toBe(2 | 8);
    expect(mask({ kind: 'corner', rot: 2 })).toBe(4 | 8);
  });
  for (const [name, L] of Object.entries({ BREAKER, COMMS, TOWER }) as [string, CircuitLayout][]) {
    it(`${name} starts unsolved and the documented solution solves it`, () => {
      const g = parseLayout(L.rows);
      expect(g.every((r) => r.length === g[0].length)).toBe(true);
      expect(solved(g)).toBe(false);
      for (const [y, x, rot] of L.solution) { expect(g[y][x].fixed).toBeFalsy(); g[y][x].rot = rot; }
      expect(solved(g)).toBe(true);
    });
  }
});

describe('keypad', () => {
  it('classifies input', () => {
    expect(checkCode('0712', '0712')).toBe('ok');
    expect(checkCode('07', '0712')).toBe('partial');
    expect(checkCode('0713', '0712')).toBe('wrong');
  });
});

describe('terminal', () => {
  const spec = { host: 'h', user: 'u', password: 'talvi', motd: '', goalFile: 'purpose.txt', files: [{ name: 'README', content: 'hint' }, { name: 'purpose.txt', locked: true, content: 'secret' }] };
  it('requires login for locked files and reaches the goal', () => {
    const sh = new TerminalShell(spec);
    expect(sh.run('cat purpose.txt').goal).toBe(false);
    expect(sh.run('login wrong').out).toMatch(/failure/);
    expect(sh.run('login TALVI').out).toMatch(/Welcome/);
    const r = sh.run('cat purpose.txt');
    expect(r.goal).toBe(true); expect(r.out).toBe('secret');
  });
  it('handles unknown commands', () => { expect(new TerminalShell(spec).run('rm -rf /').out).toMatch(/not found/); });
});

describe('generator', () => {
  it('accepts only the correct sequence', () => {
    let done: GenStep[] = [];
    expect(nextGenState(done, 'choke').ok).toBe(false);
    for (const step of GEN_SEQUENCE.filter((s) => s !== 'pull')) { const r = nextGenState(done, step); expect(r.ok).toBe(true); done = r.done; }
  });
});

describe('frequency', () => {
  it('error is zero on target and grows away from it', () => {
    const b = { label: 'x', targetFreq: 3, targetAmp: 0.5, targetPhase: 180 };
    expect(bandError(b, 3, 0.5, 180)).toBeCloseTo(0, 5);
    expect(bandError(b, 4, 0.5, 180)).toBeGreaterThan(bandError(b, 3.2, 0.5, 180));
    expect(bandError(b, 3, 0.5, 0)).toBeGreaterThan(bandError(b, 3, 0.5, 170));
    expect(bandError(b, 3, 0.5, -180 + 360)).toBeCloseTo(0, 5);
  });
});

describe('evidence matching', () => {
  it('scores a perfect case', () => {
    const sel: Record<string, string> = {}; for (const c of CLAIMS) sel[c.id] = c.answer[0];
    expect(scoreCase(sel)).toEqual({ correct: CLAIMS.length, total: CLAIMS.length });
    expect(scoreCase({}).correct).toBe(0);
  });
});
