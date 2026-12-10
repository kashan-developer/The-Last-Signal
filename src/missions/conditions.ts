import type { RunState } from '../storage/types';
import { evidenceById } from '../config/evidence';

/** Serializable mission/ending conditions evaluated against the run state. */
export type Condition =
  | { flag: string; equals?: string | number | boolean }
  | { item: string; count?: number }
  | { evidence: number; keyOnly?: boolean }
  | { hasEvidence: string }
  | { flagCount: { prefix: string; n: number } }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition };

export function evaluate(c: Condition, s: RunState): boolean {
  if ('all' in c) return c.all.every((x) => evaluate(x, s));
  if ('any' in c) return c.any.some((x) => evaluate(x, s));
  if ('not' in c) return !evaluate(c.not, s);
  if ('flag' in c) { const v = s.flags[c.flag]; return c.equals === undefined ? !!v : v === c.equals; }
  if ('item' in c) return (s.inventory[c.item] ?? 0) >= (c.count ?? 1);
  if ('hasEvidence' in c) return s.evidence.includes(c.hasEvidence);
  if ('evidence' in c) return countEvidence(s, c.keyOnly) >= c.evidence;
  if ('flagCount' in c) return Object.keys(s.flags).filter((k) => k.startsWith(c.flagCount.prefix) && s.flags[k]).length >= c.flagCount.n;
  return false;
}

export function countEvidence(s: RunState, keyOnly = false): number {
  return keyOnly ? s.evidence.filter((id) => evidenceById(id)?.key).length : s.evidence.length;
}

/** Progress of a counting condition, for "2/3" style objective labels. */
export function progressOf(c: Condition, s: RunState): { have: number; need: number } | null {
  if ('item' in c && (c.count ?? 1) > 1) return { have: Math.min(s.inventory[c.item] ?? 0, c.count!), need: c.count! };
  if ('flagCount' in c) return { have: Math.min(Object.keys(s.flags).filter((k) => k.startsWith(c.flagCount.prefix) && s.flags[k]).length, c.flagCount.n), need: c.flagCount.n };
  if ('evidence' in c) return { have: Math.min(countEvidence(s, c.keyOnly), c.evidence), need: c.evidence };
  return null;
}
