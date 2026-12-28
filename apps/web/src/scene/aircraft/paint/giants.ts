import { SHAPES } from '../shapes.ts';
import { finStripes, servicePaint } from './service.ts';
import { metal, starAndBars } from './korea.ts';
import { guide } from './marks.ts';

const WHITE = '#dcdedb';
const BLACK = '#17191a';
const RED = '#a8302a';

const strato = guide(SHAPES.b52g.wing);

/** Bare metal above, white below: the paint that was to throw back the flash of its own bombs. */
export const STRATOFORTRESS_PAINT = servicePaint({
  id: 'b52g',
  front: -22.6,
  back: 26.6,
  top: 8.8,
  height: 11.6,
  upper: metal(3, 3),
  lower: WHITE,
  side: metal(7, 3),
  border: () => 0.46,
  frames: [-20, -17.6, -14.5, -11, -7.5, -4, 0, 4, 7.5, 11, 14.5, 18, 21.5],
  spars: [0.15, 0.4, 0.66],
  soot: null,
  marks: (view, d) => {
    if (view === 'above' || view === 'below') {
      starAndBars(d, strato.on(view === 'above' ? -1 : 1, 0.74, 0.46), 0.95, [0, -1]);
      if (view === 'below') d.text('USAF', strato.on(-1, 0.68, 0.5), 1.5, BLACK, 0.8);
      return;
    }
    starAndBars(d, [7.6, 0.55], 0.72, [0, 1]);
    d.text('U.S. AIR FORCE', [-11.5, 1.02], 0.78, BLACK, 0.85);
    d.text('76468', [21.2, 4.4], 0.72, BLACK, 0.85);
    finStripes(d, 'b52g', 0, 1, '#c9a02e', 0.86, 0.9);
  },
});

/** Metal above and white below, a red number, red tips of the fin. */
export const BEAR_PAINT = servicePaint({
  id: 'tu95m',
  front: -24.4,
  back: 23.8,
  top: 8.8,
  height: 11.4,
  upper: metal(13, 3),
  lower: WHITE,
  side: metal(4, 3),
  border: () => 0.4,
  frames: [-21, -18.6, -15.5, -12, -8.5, -5, -1.5, 2, 5.5, 9, 12.5, 16, 19],
  spars: [0.15, 0.42, 0.68],
  soot: null,
  marks: (view, d) => {
    if (view === 'above' || view === 'below') {
      for (const s of [1, -1])
        for (const x of [6.35, 12.9])
          for (const k of [0.85, -0.85])
            d.streak(
              [s * x + k, x < 10 ? -3 : 0.8],
              [s * x + k, x < 10 ? 2.6 : 5],
              0.35,
              '32,28,24',
              0.8,
            );
      return;
    }
    d.text('32', [-16.6, 0.42], 1.05, RED, 0.85);
    d.text('32', [21, 6.9], 0.5, RED, 0.85);
    finStripes(d, 'tu95m', 0, 1, RED, 0.955, 1);
  },
});
