// Small line icons for the menu rows (Kelbo's "flair and life" pass, 20 Dec
// 2026). Our own drawings, 24 x 24, drawn as strokes in the text colour so
// they suit every theme. Purely decorative: the row's words say what it does,
// so screen readers skip them.

import { svg } from './dom';

/** One path per icon ("M... Z" strings), drawn with a 1.6 px round stroke. */
const PATHS = {
  // A hard hat: the career.
  career: 'M4 16a8 8 0 0 1 16 0M2 16h20v2.5H2zM10.5 8.2V16M13.5 8.2V16',
  // A camera: photo mode.
  photo: 'M4 8h4l2-3h4l2 3h4v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7',
  // A calendar page: the daily tour.
  daily: 'M4 6h16v14H4zM4 10.5h16M9 3.5v4M15 3.5v4M8 14h2M14 14h2M8 17h2',
  // A gauge with its needle: Kill school.
  school: 'M4.5 18a9 9 0 1 1 15 0M12 13l4-5M8 18h8M12 4v2M4.5 12h2M17.5 12h2',
  // A sheet with a stepped line down it: the well plan.
  plan: 'M5 3h14v18H5zM9 7v4h3v3h3v3',
  // A survey flag on its stake: a new tour.
  newTour: 'M6 21V4M6 4h11l-2.5 4L17 12H6',
  // An arrow turning back on itself: start this well over.
  startOver: 'M5 4v5h5M5.6 9A8 8 0 1 1 4 13.5',
  // A floppy disk: saves.
  saves: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
  // A gear: settings.
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1',
  // A question mark in a ring: help.
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17v.5',
  // The derrick: back to the main menu (the start screen's rig).
  rig: 'M9 21 12 3l3 18M10 15h4M10.8 10h2.4M7 21h10M12 3v-1',
} as const;

export type IconName = keyof typeof PATHS;

/** A decorative line icon, sized by CSS (`.icon`). */
export function icon(name: IconName): SVGSVGElement {
  return svg('svg', { class: `icon icon--${name}`, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, [
    svg('path', { d: PATHS[name] }),
  ]);
}
