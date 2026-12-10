import type { RunState } from '../storage/types';
import { countEvidence, evaluate } from '../missions/conditions';
import { ENDING_RULES } from '../config/game';

export type EndingId = 'rescue' | 'escape' | 'truth';

export interface EndingDef { id: EndingId; letter: string; title: string; music: string; slides: (s: RunState) => string[]; }

const survivors = (s: RunState) => {
  const parts: string[] = [];
  if (s.flags.ward_released) parts.push('Forty-one villagers wake in the Sleep Ward and walk out of the service shaft at dawn.');
  else parts.push('The Sleep Ward stays sealed. Rescue teams arrive days later; not everyone wakes.');
  if (s.flags.tomas_freed) parts.push('Tomas Reyes is waiting at the relay station with blankets and a working radio.');
  if (s.flags.lena_trusted) parts.push('Dr. Lena Moreau leads the sleepers out, one by one, and gives her name to the first police officer she sees.');
  return parts;
};

export const ENDINGS: Record<EndingId, EndingDef> = {
  rescue: { id: 'rescue', letter: 'A', title: 'The Rescue', music: 'music_victory', slides: (s) => [
    'Adam tears the Phase Key out and overloads the transmitter. The tower burns white against the storm — then goes dark for good.',
    ...survivors(s),
    s.flags.data_preserved ? 'The trial data burned with the tower cache. Meridian Systems calls the fire "an unfortunate storm event."' : 'Meridian Systems calls the fire "an unfortunate storm event." Without evidence, no one is charged.',
    'But Hollow Pines sleeps quietly that night, and every voice on the radio is only static.',
  ] },
  escape: { id: 'escape', letter: 'B', title: 'The Escape', music: 'music_gameover', slides: (s) => [
    'Adam walks away from the switch. Down the ridge, through the forest, back to the broken car on the mountain road.',
    'At 02:00 the storm masks the uplink. Somewhere far away, a million radios hum a little louder.',
    s.flags.ward_released ? 'He never learns whether the villagers he released made it out.' : 'He never learns what happened to the people in the Sleep Ward.',
    'Some nights, on a dead band, a voice that sounds like his brother asks him why he left again.',
  ] },
  truth: { id: 'truth', letter: 'C', title: 'The Truth', music: 'music_victory', slides: (s) => [
    'Adam nulls the Echo carrier with its own inverted wave — and in the silence, sends something else down the uplink: the evidence.',
    'Directive 7. Trial 14. The Sleep Ward records. Halvorsen\'s final log. Every newsroom in the country receives it before dawn.',
    ...survivors(s),
    'Meridian Systems\' directors are arrested within the week. Project Echo is contained, dismantled and entered into public record.',
    'Hollow Pines is back on the map. This time, the signal tells the truth.',
  ] },
};

export interface EndingAvailability { id: EndingId; available: boolean; reason?: string; }

/** Which endings the final decision offers, based on actual gameplay. */
export function endingAvailability(s: RunState): EndingAvailability[] {
  const keyEvidence = countEvidence(s, true);
  return [
    { id: 'rescue', available: evaluate({ flag: 'ward_released' }, s), reason: 'Release the Sleep Ward in Chapter 4.' },
    { id: 'truth', available: keyEvidence >= ENDING_RULES.truthEvidenceRequired && !!s.flags.evidence_matched && !!s.flags.data_preserved,
      reason: `Needs ${ENDING_RULES.truthEvidenceRequired}+ key evidence (you have ${keyEvidence}), a complete case at the evidence console, and preserved trial data.` },
    { id: 'escape', available: true },
  ];
}
