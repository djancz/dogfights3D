/** A phone or a tablet: fingers are all there is to point with. */
export const handheld = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;

/** Displays narrower than this (points) have to lie on their side: tablets have room either way. */
const NARROW = 600;

/** What the player points with: a computer may have a display for fingers beside its mouse. */
export class Pointing {
  /** Fingers fly. The last press tells, and before the first one the kind of device. */
  fingers = handheld();

  constructor(target: Window) {
    target.addEventListener(
      'pointerdown',
      (e) => {
        // Without a way to hold the mouse nothing but fingers can fly.
        const holds = 'requestPointerLock' in document.documentElement;
        this.fingers = e.pointerType !== 'mouse' || !holds;
      },
      { capture: true },
    );
  }

  /** A phone that stands upright shows a strip of the sky, and thumbs have no room. */
  upright(width: number, height: number): boolean {
    return this.fingers && width < height && width < NARROW;
  }
}
