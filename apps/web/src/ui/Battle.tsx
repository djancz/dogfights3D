import {
  AIRCRAFT,
  altitudeIn,
  ERAS,
  fighterOf,
  flewIn,
  PLAYER_IDS,
  type AircraftId,
  type Year,
} from '@df3d/aircraft';
import { useState } from 'react';
import { MAP_IDS, MAPS, type Conditions, type MapId } from '@df3d/world';
import { bombersAgainst, yearOf, type QuickBattle } from '../game/quick-battle.ts';
import { msg, t } from '../i18n.ts';
import { Choice } from './Choice.tsx';

const counts = (from: number, to: number): [number, string][] =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, String(from + i)]);

export const years = (): [Year, string][] => [
  [1918, t('Spring 1918')],
  [1940, t('Summer 1940')],
  [1942, t('Autumn 1942')],
  [1944, t('Summer 1944')],
  [1989, t('Autumn 1989')],
  [2020, t('Exercise of our days')],
];

const MAP_NAMES: Readonly<Record<MapId, string>> = {
  dover: msg('Strait of Dover'),
  guadalcanal: msg('Guadalcanal'),
  somme: msg('The Somme'),
  harz: msg('The Harz'),
};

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

export function BattlePage(p: {
  battle: QuickBattle;
  change(next: Partial<QuickBattle>): void;
  start(): void;
  back(): void;
}) {
  const { battle: b, change } = p;
  const { side, role } = AIRCRAFT[b.aircraft];
  const year = yearOf(b);
  // A dive bomber has ships to attack, whoever else is there.
  const empty = b.fighters + b.bombers === 0 && role === 'fighter';
  const fly = (aircraft: AircraftId, to = year): void => {
    const { bombs, role: next } = AIRCRAFT[aircraft];
    change({
      aircraft,
      year: to,
      altitude: altitudeIn(to, year, b.altitude),
      bombers: bombersAgainst(aircraft) ? b.bombers : 0,
      // It always carries its bomb; a fighter only when somebody asks for it.
      bombs: next === 'diveBomber' || (b.bombs && role !== 'diveBomber' && bombs !== null),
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
      <Choice
        label={t('Your aircraft')}
        value={b.aircraft}
        options={PLAYER_IDS.filter((id) => flewIn(AIRCRAFT[id], year)).map(
          (id) => [id, AIRCRAFT[id].shortName] as const,
        )}
        change={(id) => fly(id)}
      />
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
      {bombersAgainst(b.aircraft) && (
        <Choice
          label={t('Enemy bombers')}
          value={b.bombers}
          options={[0, 1, 3, 5].map((n) => [n, String(n)] as const)}
          change={(bombers) => change({ bombers })}
        />
      )}
      {AIRCRAFT[b.aircraft].bombs && role === 'fighter' && (
        <Choice
          label={t('Load|weapons')}
          value={b.bombs ? 'bombs' : 'none'}
          options={loads()}
          change={(v) => change({ bombs: v === 'bombs' })}
        />
      )}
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
          ['even', t('Head on')],
          ['advantage', t('You are higher')],
          ['bounced', t('They are behind you')],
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
  start(id: AircraftId, parked: boolean, bombs: boolean, map: MapId): void;
  back(): void;
}) {
  const [start, setStart] = useState<'air' | 'field'>('air');
  const [load, setLoad] = useState<Load>('none');
  const [map, setMap] = useState<MapId>('dover');
  /** Not every side has an airfield on every map, and jets need concrete. */
  const parks = (id: AircraftId): boolean =>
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
          ['field', t('On the airfield')],
        ]}
        change={(v) => setStart(v)}
      />
      <Choice label={t('Load|weapons')} value={load} options={loads()} change={(v) => setLoad(v)} />
      {PLAYER_IDS.map((id) => (
        <button
          key={id}
          disabled={(load === 'bombs' && !AIRCRAFT[id].bombs) || (start === 'field' && !parks(id))}
          onClick={() => p.start(id, start === 'field', load === 'bombs', map)}
        >
          {AIRCRAFT[id].name}
        </button>
      ))}
      <button className="quiet" onClick={p.back}>
        {t('Back')}
      </button>
    </>
  );
}
