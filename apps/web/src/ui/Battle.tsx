import {
  AIRCRAFT,
  altitudeIn,
  BOMBS,
  ERAS,
  fighterOf,
  flewIn,
  PLAYER_IDS,
  type AircraftId,
  type NuclearId,
  type Year,
} from '@df3d/aircraft';
import type { Special } from '@df3d/sim';
import { useState } from 'react';
import { MAP_IDS, MAPS, type Conditions, type MapId } from '@df3d/world';
import { atSea } from '@df3d/campaign';
import {
  bombersAgainst,
  mapOfBattle,
  mapsOfBattle,
  yearOf,
  type QuickBattle,
} from '../game/quick-battle.ts';
import { msg, t } from '../i18n.ts';
import { powerText } from '../readings.ts';
import { Choice } from './Choice.tsx';

const counts = (from: number, to: number): [number, string][] =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, String(from + i)]);

export const years = (): [Year, string][] => [
  [1918, t('Spring 1918')],
  [1940, t('Summer 1940')],
  [1942, t('Autumn 1942')],
  [1944, t('Summer 1944')],
  [1952, t('Autumn 1952')],
  [1961, t('Autumn 1961')],
  [1989, t('Autumn 1989')],
  [2020, t('Exercise of our days')],
];

export const MAP_NAMES: Readonly<Record<MapId, string>> = {
  dover: msg('Strait of Dover'),
  guadalcanal: msg('Guadalcanal'),
  somme: msg('The Somme'),
  harz: msg('The Harz'),
  stewart: msg('Carriers near the Stewart Islands'),
  yalu: msg('MiG Alley at the Yalu'),
  novaya: msg('Novaya Zemlya'),
};

/** Guns only, bombs, or one of the nuclear weapons its type was made to carry. */
type Carried = 'none' | 'bombs' | NuclearId;

/** The nuclear weapons of an aircraft with their powers; nothing for all that never had any. */
const specials = (id: AircraftId): readonly { weapon: NuclearId; yields: readonly number[] }[] =>
  (AIRCRAFT[id].nuclear ?? []).map(({ weapon }) => ({
    weapon,
    yields: BOMBS[weapon].nuclear!.yields,
  }));

export type Load = 'none' | 'bombs';
export const loads = (): [Load, string][] => [
  ['none', t('Guns only')],
  ['bombs', t('Guns and bombs')],
];

/** Weather and time of day, for every page that sets up a battle. */
export function SkyChoice(p: Conditions & { change(next: Partial<Conditions>): void }) {
  return (
    <>
      <Choice
        label={t('Weather')}
        value={p.weather}
        options={[
          ['clear', t('Clear')],
          ['scattered', t('Scattered clouds')],
          ['broken', t('Broken clouds')],
          ['overcast', t('Overcast')],
        ]}
        change={(weather) => p.change({ weather })}
      />
      <Choice
        label={t('Time of day')}
        value={p.time}
        options={[
          ['dawn', t('Dawn')],
          ['morning', t('Morning')],
          ['noon', t('Noon')],
          ['evening', t('Evening')],
        ]}
        change={(time) => p.change({ time })}
      />
    </>
  );
}

/** What a player should know about an aircraft before he takes it. */
export function Remark({ of }: { of: AircraftId }) {
  const { remark } = AIRCRAFT[of];
  return remark ? <p className="remark">{t(remark)}</p> : null;
}

/** What hangs below the wings, and how strong it is if that can be set. */
function LoadChoice({
  battle: { aircraft, bombs, special },
  change,
}: {
  battle: QuickBattle;
  change(next: Partial<QuickBattle>): void;
}) {
  const own = specials(aircraft);
  const { bombs: usual, role } = AIRCRAFT[aircraft];
  const options: [Carried, string][] = [
    ...loads().filter(([l]) => (l === 'none' ? role === 'fighter' : usual !== null)),
    ...own.map((n): [Carried, string] => [n.weapon, BOMBS[n.weapon].name]),
  ];
  if (options.length < 2) return null;
  const taken = own.find((n) => n.weapon === special?.weapon);
  return (
    <>
      <Choice
        label={t('Load|weapons')}
        value={taken ? taken.weapon : bombs ? 'bombs' : 'none'}
        options={options}
        change={(v) => {
          const next = own.find((n) => n.weapon === v);
          change(
            next
              ? { bombs: true, special: { weapon: next.weapon, kt: next.yields[0]! } }
              : { bombs: v === 'bombs', special: null },
          );
        }}
      />
      {taken && taken.yields.length > 1 && (
        <Choice
          label={t('Power of the explosion')}
          value={special!.kt}
          options={[...taken.yields]
            .sort((a, b) => a - b)
            .map((kt) => [kt, powerText(kt)] as const)}
          change={(kt) => change({ special: { weapon: taken.weapon, kt } })}
        />
      )}
    </>
  );
}

export function BattlePage(p: {
  battle: QuickBattle;
  change(next: Partial<QuickBattle>): void;
  start(): void;
  back(): void;
}) {
  const { battle: b, change } = p;
  const { side, role } = AIRCRAFT[b.aircraft];
  const year = yearOf(b);
  const map = mapOfBattle(b);
  const sea = atSea(map);
  const maps = mapsOfBattle(b);
  // A dive bomber has ships to attack, whoever else is there.
  const empty = b.fighters + b.bombers === 0 && role === 'fighter';
  const fly = (aircraft: AircraftId, to = year): void => {
    const { bombs, role: next } = AIRCRAFT[aircraft];
    // Another year or a torpedo may lead to another place, and only ships have a deck to start from.
    const there = mapOfBattle({ aircraft, year: to, ...(b.map ? { map: b.map } : {}) });
    const ashore = b.start === 'deck' ? 'even' : b.start;
    change({
      aircraft,
      year: to,
      start: !atSea(there)
        ? ashore
        : !sea
          ? 'deck'
          : next === 'fighter' || b.start === 'deck'
            ? b.start
            : 'even',
      altitude: altitudeIn(to, year, b.altitude),
      bombers: bombersAgainst(aircraft, there) ? b.bombers : 0,
      // It always carries its bomb; a fighter only when somebody asks for it.
      bombs: next !== 'fighter' || (b.bombs && role === 'fighter' && bombs !== null && !b.special),
      special: null,
    });
  };
  return (
    <>
      <h2>{t('Quick battle')}</h2>
      <Choice
        label={t('Year')}
        value={year}
        options={years()}
        change={(y) => fly(fighterOf(side, y), y)}
      />
      {maps.length > 1 && (
        <Choice
          label={t('Where')}
          value={map}
          options={maps.map((id) => [id, t(MAP_NAMES[id])] as const)}
          change={(next) =>
            change({
              map: next,
              start: atSea(next) ? 'deck' : b.start === 'deck' ? 'even' : b.start,
              bombers: bombersAgainst(b.aircraft, next) ? b.bombers : 0,
            })
          }
        />
      )}
      <Choice
        label={t('Your aircraft')}
        value={b.aircraft}
        options={PLAYER_IDS.filter((id) => flewIn(AIRCRAFT[id], year)).map(
          (id) => [id, AIRCRAFT[id].shortName] as const,
        )}
        change={(id) => fly(id)}
      />
      <Remark of={b.aircraft} />
      <Choice
        label={role === 'fighter' ? t('Friends beside you') : t('Fighters of your escort')}
        value={b.friends}
        options={counts(0, 5)}
        change={(friends) => change({ friends })}
      />
      <Choice
        label={t('Enemy fighters')}
        value={b.fighters}
        options={counts(0, 6)}
        change={(fighters) => change({ fighters })}
      />
      {bombersAgainst(b.aircraft, map) && (
        <Choice
          label={t('Enemy bombers')}
          value={b.bombers}
          options={[0, 1, 3, 5].map((n) => [n, String(n)] as const)}
          change={(bombers) => change({ bombers })}
        />
      )}
      <LoadChoice battle={b} change={change} />
      <Choice
        label={t('Enemy pilots')}
        value={b.level}
        options={[
          [0, t('Beginners')],
          [1, t('Regulars')],
          [2, t('Veterans')],
          [3, t('Aces')],
        ]}
        change={(level) => change({ level })}
      />
      <Choice
        label={t('Altitude')}
        value={b.altitude}
        options={ERAS[year].altitudes.map((m) => [m, `${m} m`] as const)}
        change={(altitude) => change({ altitude })}
      />
      <Choice
        label={t('Start')}
        value={b.start}
        options={[
          ...(sea ? [['deck', t('On the deck of the carrier')] as const] : []),
          ['even', sea && role !== 'fighter' ? t('In the air') : t('Head on')],
          ...(sea && role !== 'fighter'
            ? []
            : [
                ['advantage', t('You are higher')] as const,
                ['bounced', t('They are behind you')] as const,
              ]),
        ]}
        change={(start) => change({ start })}
      />
      <Choice
        label={t('Anti-aircraft guns')}
        value={b.guns ? 'on' : 'off'}
        options={[
          ['on', t('Yes')],
          ['off', t('No')],
        ]}
        change={(v) => change({ guns: v === 'on' })}
      />
      <SkyChoice weather={b.weather} time={b.time} change={change} />
      <footer>
        <button disabled={empty} onClick={p.start}>
          {empty ? t('Choose at least one enemy') : t('Take off')}
        </button>
        <button className="quiet" onClick={p.back}>
          {t('Back')}
        </button>
      </footer>
    </>
  );
}

export function FreeFlightPage(p: {
  start(id: AircraftId, parked: boolean, bombs: boolean, map: MapId, special: Special | null): void;
  back(): void;
}) {
  const [start, setStart] = useState<'air' | 'field'>('air');
  const [load, setLoad] = useState<Load | 'nuclear'>('none');
  const [map, setMap] = useState<MapId>('dover');
  /** Not every side has an airfield on every map, jets need concrete, and a deck asks for a hook. */
  const parks = (id: AircraftId): boolean =>
    (atSea(map) && AIRCRAFT[id].gear.hook === true) ||
    MAPS[map].fields.some(
      (f) =>
        f.side === AIRCRAFT[id].side &&
        (AIRCRAFT[id].engine.kind !== 'jet' || f.surface === 'concrete'),
    );
  return (
    <>
      <h2>{t('Free flight')}</h2>
      <Choice
        label={t('Where')}
        value={map}
        options={MAP_IDS.map((id) => [id, t(MAP_NAMES[id])] as const)}
        change={(v) => setMap(v)}
      />
      <Choice
        label={t('Start')}
        value={start}
        options={[
          ['air', t('In the air')],
          ['field', atSea(map) ? t('On the deck of the carrier') : t('On the airfield')],
        ]}
        change={(v) => setStart(v)}
      />
      <Choice
        label={t('Load|weapons')}
        value={load}
        options={[...loads(), ['nuclear', t('Nuclear bomb')] as const]}
        change={(v) => setLoad(v)}
      />
      {load === 'nuclear'
        ? PLAYER_IDS.filter((id) => specials(id).length > 0).map((id) => (
            <section key={id} className="hangar">
              <h3>{AIRCRAFT[id].name}</h3>
              {specials(id).flatMap(({ weapon, yields }) =>
                [...yields]
                  .sort((a, b) => a - b)
                  .map((kt) => (
                    <button
                      key={`${weapon} ${kt}`}
                      disabled={start === 'field' && !parks(id)}
                      onClick={() => p.start(id, start === 'field', true, map, { weapon, kt })}
                    >
                      {`${BOMBS[weapon].name} · ${powerText(kt)}`}
                    </button>
                  )),
              )}
            </section>
          ))
        : years().map(([year, name]) => (
            <section key={year} className="hangar">
              <h3>{name}</h3>
              {PLAYER_IDS.filter((id) => AIRCRAFT[id].year === year).map((id) => (
                <button
                  key={id}
                  disabled={
                    (load === 'bombs' && !AIRCRAFT[id].bombs) || (start === 'field' && !parks(id))
                  }
                  onClick={() => p.start(id, start === 'field', load === 'bombs', map, null)}
                >
                  {AIRCRAFT[id].name}
                </button>
              ))}
            </section>
          ))}
      <button className="quiet" onClick={p.back}>
        {t('Back')}
      </button>
    </>
  );
}
