/** Line-art SVG icon set (original, stroke-based, inherits currentColor). */
const P: Record<string, string> = {
  flashlight: '<path d="M4 9h9l5-3v12l-5-3H4z"/><path d="M18 9l3-1M18 12h3M18 15l3 1"/>',
  battery: '<rect x="3" y="7" width="16" height="10" rx="1.5"/><path d="M21 10v4"/><path d="M6 10v4M9 10v4"/>',
  radio: '<rect x="3" y="8" width="18" height="12" rx="1.5"/><path d="M7 8l9-5"/><circle cx="15" cy="14" r="3"/><path d="M6 12h4M6 15h4M6 18h4"/>',
  fuse: '<rect x="7" y="4" width="10" height="16" rx="2"/><path d="M12 2v2M12 20v2M9 9l6 6"/>',
  medkit: '<rect x="3" y="7" width="18" height="13" rx="1.5"/><path d="M9 7V4h6v3M12 10v7M8.5 13.5h7"/>',
  key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M21 12v2"/>',
  fuel: '<path d="M6 4h9l3 3v13H6z"/><path d="M9 4v3h6M9 12h6"/>',
  plug: '<path d="M9 2h6v5H9zM10 7h4v6h-4zM12 13v4M8 17h8l-2 5h-4z"/>',
  card: '<rect x="2" y="6" width="20" height="13" rx="2"/><path d="M2 10h20M6 15h5"/>',
  tape: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2.2"/><circle cx="16" cy="12" r="2.2"/><path d="M6 19l2-3h8l2 3"/>',
  mask: '<path d="M4 9c0-3 4-5 8-5s8 2 8 5v4c0 4-4 7-8 7s-8-3-8-7z"/><circle cx="9" cy="10" r="2"/><circle cx="15" cy="10" r="2"/><circle cx="12" cy="16" r="2.4"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/><path d="M10 10h4v4h-4z"/>',
  note: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 11h8M8 14h8M8 17h5"/>',
  signal: '<path d="M12 20v-8"/><circle cx="12" cy="10" r="2"/><path d="M8 6a6 6 0 0 0 0 8M16 6a6 6 0 0 1 0 8M5 3a10 10 0 0 0 0 14M19 3a10 10 0 0 1 0 14"/>',
  tree: '<path d="M12 2l6 8h-3l4 6h-4l3 4H6l3-4H5l4-6H6z"/><path d="M12 20v2"/>',
  doc: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4"/><path d="M8 12h8M8 15h8"/><path d="M8 18h4" stroke-dasharray="1 2"/>',
  person: '<circle cx="12" cy="7" r="3.5"/><path d="M5 21c0-4 3-7 7-7s7 3 7 7"/>',
  journal: '<path d="M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2z"/><path d="M5 17a2 2 0 0 1 2-2h12M9 7h6M9 10h6"/>',
  puzzle: '<path d="M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4v-4a2 2 0 1 0 0-4z"/>',
  skull: '<path d="M12 3c-4.5 0-8 3-8 7.5 0 2.5 1.2 4.2 3 5.3V19h10v-3.2c1.8-1.1 3-2.8 3-5.3C20 6 16.5 3 12 3z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/><path d="M10 19v2M14 19v2"/>',
  tower: '<path d="M12 2v3M9 22l3-17 3 17M10 14h4M9.5 18h5M10.6 10h2.8"/><path d="M6 6a8 8 0 0 1 12 0"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  star: '<path d="M12 3l2.7 5.6 6.2.9-4.5 4.3 1.1 6.1L12 17l-5.5 2.9 1.1-6.1L3.1 9.5l6.2-.9z"/>',
  heart: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  run: '<circle cx="14" cy="4" r="2"/><path d="M8 21l3-6 3 2v5M10 10l3-2 3 3 3 1M7 12l3-2"/>',
  inventory: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  hand: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V3.5a1.5 1.5 0 0 1 3 0V11M14 11V5a1.5 1.5 0 0 1 3 0v8c0 4-2.5 8-7 8-3 0-4.5-2-6-5l-1.5-3a1.5 1.5 0 0 1 2.5-1.5L8 15"/>',
  jump: '<path d="M12 19V5M6 11l6-6 6 6"/><path d="M5 21h14"/>',
  crouch: '<path d="M12 5v14M6 13l6 6 6-6"/><path d="M5 3h14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  ad: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  hint: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.2 1 2.1h5c0-.9.4-1.7 1-2.1A6 6 0 0 0 12 3z"/>',
};

export function icon(name: string, cls = ''): string {
  const body = P[name] ?? P.note;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
export function iconEl(name: string, cls = ''): HTMLElement { const s = document.createElement('span'); s.style.display = 'contents'; s.innerHTML = icon(name, cls); return s; }
