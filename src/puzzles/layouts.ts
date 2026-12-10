/**
 * Circuit puzzle layouts with their known solutions (row, col, rotation). Unit tests apply each
 * solution and assert the grid is solved and that the scrambled start is not, so levels stay solvable.
 * Cell grammar: K + rotation digit, K in S C T X E . ; * source, @ target, # fixed.
 */
export interface CircuitLayout { rows: string[]; solution: [number, number, number][]; }

export const BREAKER: CircuitLayout = {
  rows: [
    '.   C3  S0 C0  .',
    'E1* T0  C1 E0@ .',
    '.   C0  T2 S0  E3@',
    'E1@ S0  C1 S0  .',
  ],
  solution: [[1, 1, 3], [0, 1, 1], [0, 2, 1], [0, 3, 2], [1, 2, 2], [2, 2, 0], [2, 3, 1], [3, 2, 3], [3, 1, 1]],
};

export const COMMS: CircuitLayout = {
  rows: [
    'E1* S0  C0 .',
    'C1  E1@ T1 .',
    '.   S0  C2 E3@',
    'T3  .   S1 .',
  ],
  solution: [[0, 1, 1], [0, 2, 2], [1, 2, 2], [2, 2, 0]],
};

export const TOWER: CircuitLayout = {
  rows: [
    'C1  T2 .  E2@ .',
    '.   C0 S0 C1  .',
    'E1* X0 .  .   .',
    '.   C2 T0 S0  E3@',
    'C3  .  E0@ .  S1',
  ],
  solution: [[1, 1, 1], [1, 2, 1], [1, 3, 3], [3, 1, 0], [3, 2, 1], [3, 3, 1]],
};
