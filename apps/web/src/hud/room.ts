/** Where the display may write: beside the camera of a phone and under the thumbs it may not. */
export interface Room {
  /** Fingers fly: small letters, and buttons in the corners. */
  touch: boolean;
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Where the messages in the upper right corner begin. */
  under: number;
}

export const WHOLE: Room = { touch: false, left: 0, right: 0, top: 0, bottom: 0, under: 0 };

/** Width of the buttons around the right thumb, and of the one in the upper left corner. */
export const CLUSTER = 236;
export const CORNER = 56;
/** So far from the left edge the thumb that steers hides what is written below. */
export const THUMB = 130;
/** Radius of the radar picture between the thumbs. */
export const RADAR = 46;

export const letters = (r: Room, size: number, weight = 500): string =>
  `${weight} ${r.touch ? Math.round(size * 0.82) : size}px system-ui, sans-serif`;
