import { Puzzle, type PuzzleEnv } from './PuzzleBase';
import { h } from '../utils/dom';
import { EVIDENCE, evidenceById } from '../config/evidence';

export interface Claim { id: string; question: string; answer: string[]; }

/** The case Adam must prove; each claim is satisfied by any of the listed evidence ids. */
export const CLAIMS: Claim[] = [
  { id: 'who', question: 'Who ordered the experiment on Hollow Pines?', answer: ['ev_echo_memo', 'ev_halvorsen_log'] },
  { id: 'what', question: 'What does the Echo carrier actually do?', answer: ['ev_purpose', 'ev_trial_tape'] },
  { id: 'victims', question: 'Where are the missing villagers?', answer: ['ev_ward_records', 'ev_hall_notice'] },
  { id: 'harm', question: 'Proof that subjects were harmed', answer: ['ev_trial_tape', 'ev_ward_records'] },
  { id: 'broadcast', question: 'Proof of the planned national broadcast', answer: ['ev_relay_printout', 'ev_purpose'] },
  { id: 'coverup', question: 'Proof of an intended cover-up', answer: ['ev_halvorsen_log', 'ev_ranger_log'] },
];

export function scoreCase(selection: Record<string, string>): { correct: number; total: number } {
  let correct = 0; for (const c of CLAIMS) if (c.answer.includes(selection[c.id])) correct++;
  return { correct, total: CLAIMS.length };
}

/**
 * Evidence review: assign collected documents to each claim. Completing the review always advances the
 * story; a fully correct case (with enough key evidence) unlocks the Truth ending.
 */
export class EvidenceMatchPuzzle extends Puzzle {
  result: { correct: number; total: number } | null = null;
  constructor(env: PuzzleEnv, private collected: string[], private minCorrect: number) {
    super(env, 'evidence_match', 'Assemble the Case', 'Evidence console', ['Each claim needs a document that proves it directly. Recordings and official logs are strongest.', 'Directive 7 or the Director\'s log prove who ordered it. Ward records prove where the villagers are.']);
  }

  protected build(): HTMLElement {
    const sel: Record<string, string> = {};
    const items = EVIDENCE.filter((e) => this.collected.includes(e.id));
    const status = h('div', { class: 'muted', style: 'margin-top:8px;font-size:13px' }, `${items.length} of ${EVIDENCE.length} evidence items collected.`);
    const claims = CLAIMS.map((c) => {
      const s = h('select', { 'aria-label': c.question }, h('option', { value: '' }, '— select evidence —'), ...items.map((e) => h('option', { value: e.id }, e.title))) as HTMLSelectElement;
      s.addEventListener('change', () => { sel[c.id] = s.value; });
      return h('div', { class: 'claim' }, h('h4', {}, c.question), s);
    });
    const submit = h('button', { class: 'btn', onclick: () => {
      const r = scoreCase(sel); this.result = r;
      if (Object.keys(sel).length < CLAIMS.length) { status.textContent = 'Assign evidence to every claim (or submit an incomplete case with "Submit anyway").'; this.fail(); return; }
      if (r.correct >= this.minCorrect) { status.textContent = `Case complete: ${r.correct}/${r.total} claims proven.`; this.solve(); }
      else { status.textContent = `${r.correct}/${r.total} claims hold up. A journalist would tear this apart.`; this.fail(); }
    } }, 'Submit case');
    const anyway = h('button', { class: 'btn ghost', onclick: () => { this.result = scoreCase(sel); this.solve(); } }, 'Submit anyway');
    return h('div', {}, h('p', { class: 'muted', style: 'margin-top:0' }, 'Match your evidence to each claim. Only what you collected is available.'), h('div', { class: 'match-grid' }, ...claims), status, h('div', { style: 'display:flex;gap:10px;margin-top:12px;justify-content:flex-end' }, anyway, submit));
  }

  static titleOf(id: string) { return evidenceById(id)?.title ?? id; }
}
