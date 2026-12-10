import { Puzzle, type PuzzleEnv } from './PuzzleBase';
import { h } from '../utils/dom';

/** Tile connectors as bitmask: 1=N 2=E 4=S 8=W. */
export type TileKind = 'straight' | 'corner' | 'tee' | 'cross' | 'end' | 'empty';
export interface Tile { kind: TileKind; rot: number; fixed?: boolean; source?: boolean; target?: boolean; }

const BASE: Record<TileKind, number> = { straight: 1 | 4, corner: 1 | 2, tee: 1 | 2 | 4, cross: 15, end: 1, empty: 0 };
export function mask(t: Tile): number { let m = BASE[t.kind]; for (let i = 0; i < ((t.rot % 4) + 4) % 4; i++) m = ((m << 1) | (m >> 3)) & 15; return m; }

/** Flood fill from sources through mutually-connected edges. Pure; exported for tests. */
export function powered(grid: Tile[][]): boolean[][] {
  const R = grid.length, C = grid[0].length;
  const on = grid.map((r) => r.map(() => false));
  const q: [number, number][] = [];
  grid.forEach((r, y) => r.forEach((t, x) => { if (t.source) { on[y][x] = true; q.push([y, x]); } }));
  const dirs: [number, number, number, number][] = [[-1, 0, 1, 4], [0, 1, 2, 8], [1, 0, 4, 1], [0, -1, 8, 2]];
  while (q.length) {
    const [y, x] = q.shift()!; const m = mask(grid[y][x]);
    for (const [dy, dx, out, inn] of dirs) {
      const ny = y + dy, nx = x + dx;
      if (ny < 0 || nx < 0 || ny >= R || nx >= C || on[ny][nx]) continue;
      if (m & out && mask(grid[ny][nx]) & inn) { on[ny][nx] = true; q.push([ny, nx]); }
    }
  }
  return on;
}
export function solved(grid: Tile[][]): boolean { const on = powered(grid); return grid.every((r, y) => r.every((t, x) => !t.target || on[y][x])); }

/** Parse a compact layout: each cell "K r" with K in S C T X E . and flags * (source) @ (target) # (fixed). */
export function parseLayout(rows: string[]): Tile[][] {
  const kinds: Record<string, TileKind> = { S: 'straight', C: 'corner', T: 'tee', X: 'cross', E: 'end', '.': 'empty' };
  return rows.map((row) => row.trim().split(/\s+/).map((cell) => ({
    kind: kinds[cell[0]], rot: Number(cell.match(/\d/)?.[0] ?? 0), source: cell.includes('*'), target: cell.includes('@'), fixed: cell.includes('#') || cell.includes('*') || cell.includes('@'),
  })));
}

/** Electrical routing puzzle: rotate cable tiles to power every target (lamps/relays) from the source. */
export class CircuitPuzzle extends Puzzle {
  constructor(env: PuzzleEnv, id: string, title: string, sub: string, private grid: Tile[][], hints: string[], private flavor = 'Rotate the cable junctions to route power to every relay.') { super(env, id, title, sub, hints); }

  protected build(): HTMLElement {
    const C = this.grid[0].length;
    const tileSize = Math.min(72, Math.floor(Math.min(window.innerWidth * 0.8, 720) / C) - 6, Math.floor((window.innerHeight * 0.55) / this.grid.length) - 6);
    const gridEl = h('div', { class: 'circuit-grid', style: `grid-template-columns:repeat(${C}, ${tileSize}px);--tile:${tileSize}px` });
    const status = h('div', { class: 'muted', style: 'margin-top:12px;font-size:13px;text-align:center' }, this.flavor);
    const render = () => {
      const on = powered(this.grid);
      gridEl.innerHTML = '';
      this.grid.forEach((row, y) => row.forEach((t, x) => {
        const live = on[y][x]; const col = live ? '#f0c25a' : '#4b5560';
        const m = BASE[t.kind];
        let paths = '';
        if (m & 1) paths += `<line x1="50" y1="50" x2="50" y2="0" />`;
        if (m & 2) paths += `<line x1="50" y1="50" x2="100" y2="50" />`;
        if (m & 4) paths += `<line x1="50" y1="50" x2="50" y2="100" />`;
        if (m & 8) paths += `<line x1="50" y1="50" x2="0" y2="50" />`;
        const node = t.source ? `<rect x="30" y="30" width="40" height="40" rx="4" fill="#7fb7c9" />` : t.target ? `<circle cx="50" cy="50" r="17" fill="${live ? '#ffd76a' : '#222'}" stroke="${col}" stroke-width="4" ${live ? 'filter="url(#g)"' : ''}/>` : t.kind !== 'empty' ? `<circle cx="50" cy="50" r="7" fill="${col}" />` : '';
        const svg = `<svg viewBox="0 0 100 100" style="transform:rotate(${t.rot * 90}deg)"><defs><filter id="g"><feGaussianBlur stdDeviation="3"/></filter></defs><g stroke="${col}" stroke-width="12" stroke-linecap="round">${paths}</g>${node}</svg>`;
        const tile = h('div', { class: `tile ${t.fixed ? 'fixed' : ''}`, html: svg, role: 'button', 'aria-label': `tile ${x},${y}` });
        if (!t.fixed) tile.addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.done) return; t.rot = (t.rot + 1) % 4; this.env.audio.play('switch', { volume: 0.35 }); render(); if (solved(this.grid)) { status.textContent = 'All relays energised.'; this.solve(); } });
        gridEl.append(tile);
      }));
    };
    render();
    return h('div', {}, gridEl, status);
  }
}
