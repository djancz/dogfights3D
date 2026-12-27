import type { Part } from '../input/touch.ts';

/** Signs on the buttons for fingers: lines on a square of 24. */
export type Icon =
  | Exclude<Part, 'steer' | 'look' | 'throttle' | 'fast' | 'drop'>
  | 'hook'
  | 'bomb'
  | 'torpedo'
  | 'missile';

export const ICONS: Readonly<Record<Icon, string>> = {
  fire: 'M12 2.5v6M12 15.5v6M2.5 12h6M15.5 12h6M12 11.9v.2',
  zoom: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM14.5 14.5 21 21M10 7.5v5M7.5 10h5',
  track: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  decoy:
    'M12 3v5M12 16v5M3 12h5M16 12h5M5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6',
  cycle: 'M4 9h14l-4-4M20 15H6l4 4',
  pause: 'M8.5 5v14M15.5 5v14',
  view: 'M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12zM12 9.3a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4z',
  gear: 'M7 3h10M12 3v9M12 12a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 16.4v.2',
  hook: 'M4 4l10 9c3.5 3 1.5 7.5-2 7.5-2 0-3.5-1.5-3.5-3.5',
  flaps: 'M2 10.5c3-4 9-4 13-1zM16 10.5l5 7',
  brakes: 'M3 12h9M12 12l7-7.5M12 12l7 7.5M3 8v8',
  jump: 'M3 11a9 8 0 0 1 18 0zM3 11l9 10 9-10M9 11l3 10 3-10',
  finish: 'M6 21V4h12l-3.2 4L18 12H6',
  // An aircraft that comes down to a strip.
  copilot:
    'M3 20.5h18M4 5.5l3.2 1.2 1.6 3 8.7 4.2c1.6.8 1.2 2.4-.6 2L6.6 13.2zM10 10.2l4.2-4.7 1.6.6-1.4 6.1',
  scores: 'M4 6h16M4 12h16M4 18h16',
  bomb: 'M12 21.5c-2.8-2-3.6-6-3.6-8.8 0-2.3 1.3-4.2 3.6-4.2s3.6 1.9 3.6 4.2c0 2.8-.8 6.8-3.6 8.8zM8.5 3l3.5 5.5L15.5 3z',
  torpedo: 'M6 9h10c3 0 5.5 1.4 5.5 3S19 15 16 15H6zM6 9 2.5 6.5v11L6 15',
  missile:
    'M20.5 3.5c-4 .3-7 2-9.5 4.5l-6 6 5 5 6-6c2.5-2.5 4.2-5.5 4.5-9.5zM7.5 11.5 3 12l2 2M12.5 16.5 12 21l-2-2',
};

export const iconMarkup = (name: Icon): string =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
