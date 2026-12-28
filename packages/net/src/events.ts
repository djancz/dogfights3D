import type { Vec3 } from '@df3d/shared';
import { BOMBS, MISSILE_IDS } from '@df3d/aircraft';
import { WEAPON_LIST, type BattleEvent } from '@df3d/sim';
import type { Reader, Writer } from './bytes.ts';

/** How one kind of value travels. */
interface Coder {
  write(w: Writer, v: unknown): void;
  read(r: Reader): unknown;
}

const coder = <T>(write: (w: Writer, v: T) => void, read: (r: Reader) => T): Coder => ({
  write: write as Coder['write'],
  read,
});

const one = (list: readonly string[]): Coder =>
  coder<string>(
    (w, v) => w.u8(list.indexOf(v)),
    (r) => list[r.u8()] ?? list[0]!,
  );

const ID = coder<number>(
  (w, v) => w.u16(v),
  (r) => r.u16(),
);
const AT = coder<Vec3>(
  (w, v) => w.place(v),
  (r) => r.place(),
);
const SPEED = coder<Vec3>(
  (w, v) => w.small(v, 0.05),
  (r) => r.small(0.05),
);
const AMOUNT = coder<number>(
  (w, v) => w.f32(v),
  (r) => r.f32(),
);
const ON = coder<boolean>(
  (w, v) => w.u8(v ? 1 : 0),
  (r) => r.u8() !== 0,
);
const TEXT = coder<string>(
  (w, v) => w.text(v),
  (r) => r.text(),
);
const WEAPON = one(WEAPON_LIST);
const PARTS = one(['leftWing', 'rightWing', 'tailplane', 'fin', 'fuselage']);
const CAUSE = one(['bomb', 'flak', 'thing', 'missile']);
const MISSILE = one(MISSILE_IDS);
const BOMB = one(Object.keys(BOMBS));
const DECOY = one(['flare', 'chaff']);
const SURFACE = one(['air', 'land', 'water']);

type Fields<K extends BattleEvent['kind']> = {
  [F in Exclude<keyof Extract<BattleEvent, { kind: K }>, 'kind'>]: Coder;
};

/** What every kind of event carries. The compiler makes sure that nothing is missing. */
const KINDS: { readonly [K in BattleEvent['kind']]: Fields<K> } = {
  shot: { plane: ID, weapon: WEAPON, at: AT, velocity: SPEED },
  hit: { plane: ID, by: ID, weapon: WEAPON, module: TEXT, at: AT },
  fire: { plane: ID },
  break: { plane: ID, part: PARTS, at: AT },
  lost: { plane: ID, by: ID, at: AT },
  bailout: { plane: ID, at: AT, velocity: SPEED },
  strike: { thing: ID, by: ID, weapon: WEAPON, at: AT },
  gunfire: { thing: ID, at: AT },
  bomb: { plane: ID, at: AT, kt: AMOUNT },
  plunge: { by: ID, runs: ON, at: AT },
  launch: { plane: ID, missile: MISSILE, target: ID, at: AT },
  decoy: { plane: ID, decoy: DECOY, at: AT, velocity: SPEED },
  blast: { cause: CAUSE, at: AT, radius: AMOUNT, surface: SURFACE },
  burst: { by: ID, bomb: BOMB, kt: AMOUNT, at: AT, height: AMOUNT },
  shock: { plane: ID, by: ID, share: AMOUNT, from: AT },
  destroyed: { thing: ID, by: ID, at: AT },
  away: { thing: ID },
  left: { plane: ID },
  touchdown: { plane: ID, at: AT, sink: AMOUNT, belly: ON },
  serviced: { plane: ID, field: TEXT },
  splash: { at: AT, water: ON, weapon: WEAPON },
  crash: { plane: ID, at: AT, water: ON },
};
const ORDER = Object.keys(KINDS) as BattleEvent['kind'][];

export function writeEvent(w: Writer, e: BattleEvent): void {
  w.u8(ORDER.indexOf(e.kind));
  const o = e as unknown as Record<string, unknown>;
  for (const [key, c] of Object.entries<Coder>(KINDS[e.kind])) c.write(w, o[key]);
}

export function readEvent(r: Reader): BattleEvent {
  const kind = ORDER[r.u8()];
  if (!kind) throw new RangeError('unknown event');
  const o: Record<string, unknown> = { kind };
  for (const [key, c] of Object.entries<Coder>(KINDS[kind])) o[key] = c.read(r);
  return o as unknown as BattleEvent;
}
