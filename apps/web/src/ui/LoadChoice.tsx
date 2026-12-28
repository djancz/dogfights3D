import { AIRCRAFT, BOMBS, type AircraftId, type NuclearId } from '@df3d/aircraft';
import type { Special } from '@df3d/sim';
import { t } from '../i18n.ts';
import { powerText } from '../readings.ts';
import { Choice } from './Choice.tsx';

export type Load = 'none' | 'bombs';
export const loads = (): [Load, string][] => [
  ['none', t('Guns only')],
  ['bombs', t('Guns and bombs')],
];

/** Guns only, bombs, or one of the nuclear weapons its type was made to carry. */
type Carried = Load | NuclearId;

/** Every nuclear weapon of an aircraft at every power it could be set to, the weakest first. */
export const specials = (id: AircraftId): Special[] =>
  (AIRCRAFT[id].nuclear ?? []).flatMap(({ weapon }) =>
    BOMBS[weapon].nuclear!.yields.map((kt) => ({ weapon, kt })).sort((a, b) => a.kt - b.kt),
  );

/** What hangs below the wings, and how strong it is if that can be set. */
export function LoadChoice(p: {
  aircraft: AircraftId;
  bombs: boolean;
  special: Special | null;
  /** The nuclear bombs there are to choose from. */
  weapons: readonly Special[];
  change(next: { bombs: boolean; special: Special | null }): void;
}) {
  const { bombs: usual, role } = AIRCRAFT[p.aircraft];
  const { weapons, special } = p;
  const kinds = [...new Set(weapons.map((w) => w.weapon))];
  const options: [Carried, string][] = [
    ...loads().filter(([l]) => (l === 'none' ? role === 'fighter' : usual !== null)),
    ...kinds.map((k): [Carried, string] => [k, BOMBS[k].name]),
  ];
  if (options.length < 2) return null;
  const taken = weapons.find((w) => w.weapon === special?.weapon && w.kt === special.kt);
  const powers = weapons.filter((w) => w.weapon === taken?.weapon);
  return (
    <>
      <Choice
        label={t('Load|weapons')}
        value={taken ? taken.weapon : p.bombs ? 'bombs' : 'none'}
        options={options}
        change={(v) => {
          // The usual setting stands first in the data of the bomb.
          const offered = weapons.filter((w) => w.weapon === v);
          const next =
            v === 'none' || v === 'bombs'
              ? null
              : (offered.find((w) => w.kt === BOMBS[v].nuclear!.yields[0]) ?? offered.at(-1)!);
          p.change({ bombs: v !== 'none', special: next });
        }}
      />
      {taken && powers.length > 1 && (
        <Choice
          label={t('Power of the explosion')}
          value={taken.kt}
          options={powers.map(({ kt }) => [kt, powerText(kt)] as const)}
          change={(kt) => p.change({ bombs: true, special: { weapon: taken.weapon, kt } })}
        />
      )}
    </>
  );
}
