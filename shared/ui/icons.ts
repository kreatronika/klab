/**
 * The kit's icons: 16-unit line drawings, 1.5 stroke, round ends, in the text's colour. For `button`'s
 * `icon` and the kit's own components. Add an icon here rather than in a page when two pages could
 * use it.
 */
const svg = (d: string) =>
  `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export const ICONS = {
  undo: svg('<path d="M5.5 3 2.5 6l3 3"/><path d="M2.5 6h7a4 4 0 0 1 0 8H7"/>'),
  redo: svg('<path d="m10.5 3 3 3-3 3"/><path d="M13.5 6h-7a4 4 0 0 0 0 8H9"/>'),
  copy: svg('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 3V2.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1H4"/>'),
  download: svg('<path d="M8 2v8.5M4.5 7 8 10.5 11.5 7"/><path d="M2.5 11.5v1a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-1"/>'),
  share: svg('<path d="M3 8h10M9 4l4 4-4 4"/>'),
  view: svg('<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.8"/>'),
  close: svg('<path d="m4 4 8 8M12 4l-8 8"/>'),
  plus: svg('<path d="M8 3v10M3 8h10"/>'),
  minus: svg('<path d="M3 8h10"/>'),
  reset: svg('<path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9"/><path d="M2.5 2.5v3h3"/>'),
  help: svg('<circle cx="8" cy="8" r="6"/><path d="M6.2 6.3a1.8 1.8 0 1 1 2.6 1.6c-.5.3-.8.6-.8 1.2"/><path d="M8 11.3v.01"/>'),
  chevronUp: svg('<path d="m4 10 4-4 4 4"/>'),
  chevronDown: svg('<path d="m4 6 4 4 4-4"/>'),
  chevronLeft: svg('<path d="m10 4-4 4 4 4"/>'),
  chevronRight: svg('<path d="m6 4 4 4-4 4"/>'),
  chevronsLeft: svg('<path d="m8 4-4 4 4 4M12 4 8 8l4 4"/>'),
  folder: svg('<path d="M2 4.5v8h12v-7H8L6.5 3.5H2z"/>'),
  file: svg('<path d="M9.5 1.5h-6v13h9v-10zM9.5 1.5v3h3"/>'),
  save: svg('<path d="M2.5 2.5h9l2 2v9h-11zM5 2.5v3.5h5V2.5M5 13.5v-4h6v4"/>'),
} as const;

export type IconName = keyof typeof ICONS;
