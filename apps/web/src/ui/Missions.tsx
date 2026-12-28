import { AIRCRAFT } from '@df3d/aircraft';
import {
  landOfMission,
  missionById,
  MISSIONS,
  type Level,
  type Mission,
  CAMPAIGN_IDS,
  CAMPAIGNS,
  SERIES,
} from '@df3d/campaign';
import { useEffect, useRef, type ReactNode } from 'react';
import { getLang, msg, t } from '../i18n.ts';
import { Choice } from './Choice.tsx';
import { drawMap } from './map-picture.ts';
import { useLand } from './use-land.ts';

/** `10 July 1940` in the language of the game. */
export const dayOf = (m: Mission): string =>
  new Intl.DateTimeFormat(getLang() === 'cs' ? 'cs' : 'en-GB', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${m.date}T00:00:00Z`));

export const LEVEL_NAMES = [msg('Easy'), msg('Medium|difficulty'), msg('Hard')] as const;

/** Careers and other series in the order of the numbers of their missions. */
const GROUPS = [...CAMPAIGN_IDS.map((id) => CAMPAIGNS[id]), ...SERIES].sort(
  (a, b) => MISSIONS.indexOf(a.missions[0]!) - MISSIONS.indexOf(b.missions[0]!),
);

export function MissionsPage(p: { choose(id: string): void; back(): void }) {
  return (
    <>
      <h2>{t('Missions')}</h2>
      {GROUPS.map(({ title, missions }) => (
        <section key={title}>
          <h3>{t(title)}</h3>
          <ol className="missions">
            {missions.map((m) => (
              <li key={m.id}>
                <button onClick={() => p.choose(m.id)}>
                  <span className="number">{MISSIONS.indexOf(m) + 1}</span>
                  <span>
                    {t(m.title)}
                    <small>{`${dayOf(m)} · ${AIRCRAFT[m.own.type].shortName}`}</small>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <p className="small">
        {t(
          'The missions of both world wars follow what happened in those places and years. The squadrons, their pilots and the enemy aces are fictional, and so is everything in the missions of 1989. Of those of 1961 only the first flight took place.',
        )}
      </p>
      <button className="quiet" onClick={p.back}>
        {t('Back')}
      </button>
    </>
  );
}

function MissionMap(p: { mission: Mission; level: Level }) {
  const land = useLand(landOfMission(p.mission));
  const canvas = useRef<HTMLCanvasElement>(null);
  const lang = getLang();
  useEffect(() => {
    if (land) drawMap(canvas.current!, land, p.mission, p.level);
  }, [p.mission, land, p.level, lang]);
  return (
    <canvas
      ref={canvas}
      className="map"
      role="img"
      aria-label={t('Map: your way in blue, the enemy in red')}
    />
  );
}

export interface MissionChoice {
  level: Level;
  start: 'air' | 'field';
}

/** What a mission is about, and what has to be done. */
export function Briefing(p: { mission: Mission }) {
  const { mission: m } = p;
  return (
    <>
      {m.briefing.map((s) => (
        <p key={s}>{t(s)}</p>
      ))}
      <ul className="goals">
        {m.goals.map((g) => (
          <li key={g.id} className={g.needed ? '' : 'extra'}>
            {t(g.text)}
            {!g.needed && ` (${t('for more points')})`}
          </li>
        ))}
      </ul>
    </>
  );
}

/** How hard it is and where it begins. */
export function MissionChoices(p: {
  mission: Mission;
  choice: MissionChoice;
  change(next: Partial<MissionChoice>): void;
}) {
  return (
    <>
      <Choice
        label={t('Difficulty')}
        value={p.choice.level}
        options={LEVEL_NAMES.map((name, i) => [i as Level, t(name)] as const)}
        change={(level) => p.change({ level })}
      />
      {p.mission.own.field !== undefined && !p.mission.own.scramble && (
        <Choice
          label={t('Start')}
          value={p.choice.start}
          options={[
            ['air', t('Near the action')],
            ['field', t('On the airfield')],
          ]}
          change={(start) => p.change({ start })}
        />
      )}
    </>
  );
}

export function BriefingPage(p: {
  id: string;
  choice: MissionChoice;
  change(next: Partial<MissionChoice>): void;
  start(): void;
  back(): void;
  /** What a career adds to the choice. */
  children?: ReactNode;
}) {
  const m = missionById(p.id)!;
  return (
    <>
      <h2>{t(m.title)}</h2>
      <p className="small">{`${dayOf(m)} · ${AIRCRAFT[m.own.type].name}`}</p>
      <MissionMap mission={m} level={p.choice.level} />
      <Briefing mission={m} />
      <MissionChoices mission={m} choice={p.choice} change={p.change} />
      {p.children}
      <details>
        <summary>{t('What really happened')}</summary>
        <p>{t(m.history)}</p>
      </details>
      <footer>
        <button onClick={p.start}>{t('Take off')}</button>
        <button className="quiet" onClick={p.back}>
          {t('Back')}
        </button>
      </footer>
    </>
  );
}
