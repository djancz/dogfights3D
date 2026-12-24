import { AIRCRAFT, FIGHTER_IDS, type AircraftId } from '@df3d/aircraft';
import { useState } from 'react';
import type { QuickBattle } from '../game/quick-battle.ts';
import { t } from '../i18n.ts';
import { Choice } from './Choice.tsx';

const counts = (from: number, to: number): [number, string][] =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, String(from + i)]);

export function BattlePage(p: {
  battle: QuickBattle;
  change(next: Partial<QuickBattle>): void;
  start(): void;
  back(): void;
}) {
  const { battle: b, change } = p;
  const empty = b.fighters + b.bombers === 0;
  return (
    <>
      <h2>{t('Quick battle')}</h2>
      <Choice
        label={t('Your aircraft')}
        value={b.aircraft}
        options={FIGHTER_IDS.map((id) => [id, AIRCRAFT[id].shortName] as const)}
        change={(aircraft) => change({ aircraft, bombers: aircraft === 'bf109e4' ? 0 : b.bombers })}
      />
      <Choice
        label={t('Friends beside you')}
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
      {AIRCRAFT[b.aircraft].side === 'allies' && (
        <Choice
          label={t('Enemy bombers')}
          value={b.bombers}
          options={[0, 1, 3, 5].map((n) => [n, String(n)] as const)}
          change={(bombers) => change({ bombers })}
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
        options={[
          [1000, '1000 m'],
          [3000, '3000 m'],
          [6000, '6000 m'],
        ]}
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
        label={t('Weather')}
        value={b.weather}
        options={[
          ['clear', t('Clear')],
          ['scattered', t('Scattered clouds')],
          ['broken', t('Broken clouds')],
          ['overcast', t('Overcast')],
        ]}
        change={(weather) => change({ weather })}
      />
      <Choice
        label={t('Time of day')}
        value={b.time}
        options={[
          ['dawn', t('Dawn')],
          ['morning', t('Morning')],
          ['noon', t('Noon')],
          ['evening', t('Evening')],
        ]}
        change={(time) => change({ time })}
      />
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

export function FreeFlightPage(p: { start(id: AircraftId, parked: boolean): void; back(): void }) {
  const [start, setStart] = useState<'air' | 'field'>('air');
  return (
    <>
      <h2>{t('Free flight')}</h2>
      <Choice
        label={t('Start')}
        value={start}
        options={[
          ['air', t('In the air')],
          ['field', t('On the airfield')],
        ]}
        change={(v) => setStart(v)}
      />
      {FIGHTER_IDS.map((id) => (
        <button key={id} onClick={() => p.start(id, start === 'field')}>
          {AIRCRAFT[id].name}
        </button>
      ))}
      <button className="quiet" onClick={p.back}>
        {t('Back')}
      </button>
    </>
  );
}
