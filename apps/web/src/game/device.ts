/** A phone or a tablet: fingers are all there is to point with. */
export const handheld = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
