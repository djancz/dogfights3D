import type { Reader, Writer } from './bytes.ts';

/** Numbers and switches in nested objects and lists; texts are left out. */
type Plain = Record<string, unknown>;

/**
 * Writes every number and switch of an object in the order of a sample of the same kind. What is
 * added to the state of flight later travels along without a change here.
 */
export function writePlain(w: Writer, sample: Plain, o: Plain): void {
  for (const key of Object.keys(sample)) {
    const v = o[key];
    if (typeof v === 'number') w.f32(v);
    else if (typeof v === 'boolean') w.u8(v ? 1 : 0);
    else if (typeof v === 'object' && v !== null) writePlain(w, sample[key] as Plain, v as Plain);
  }
}

/** Reads them back into an object made from the same sample. */
export function readPlain(r: Reader, o: Plain): void {
  for (const key of Object.keys(o)) {
    const v = o[key];
    if (typeof v === 'number') o[key] = r.f32();
    else if (typeof v === 'boolean') o[key] = r.u8() !== 0;
    else if (typeof v === 'object' && v !== null) readPlain(r, v as Plain);
  }
}
