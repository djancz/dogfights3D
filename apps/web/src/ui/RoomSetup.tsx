import { altitudeIn, ERAS } from '@df3d/aircraft';
import { missionById, MISSIONS } from '@df3d/campaign';
import {
  CHOICES,
  mapOfMatch,
  rulesFor,
  SCENARIO_IDS,
  SCENARIOS,
  TOGETHER,
  type BotLevel,
  type MatchSetup,
  type ModeId,
  type NuclearRule,
} from '@df3d/match';
import { TEAM } from '@df3d/sim';
import { teamName } from '../game/match-view.ts';
import { t } from '../i18n.ts';
import { powerText } from '../readings.ts';
import { SkyChoice, years } from './Battle.tsx';
import { Choice } from './Choice.tsx';
import { Briefing, dayOf, LEVEL_NAMES, MissionChoices } from './Missions.tsx';

const same = <T extends number>(list: readonly T[], unit = ''): [T, string][] =>
  list.map((n) => [n, `${n}${unit}`]);

const levels = (): [number, string][] => [
  [-1, t('None|bots')],
  [0, t('Beginners')],
  [1, t('Regulars')],
  [2, t('Veterans')],
  [3, t('Aces')],
];

const attacks = (s: MatchSetup, team: number): boolean =>
  TEAM[SCENARIOS[s.scenario].attackers] === team;

/** A team, and what it does when one attacks and the other defends. */
export const sideName = (s: MatchSetup, team: number): string =>
  s.mode !== 'assault'
    ? teamName(team, s.year, s.mode)
    : attacks(s, team)
      ? t('{team} (attacks)', { team: teamName(team, s.year) })
      : t('{team} (defends)', { team: teamName(team, s.year) });

type Change = (next: Partial<MatchSetup>) => void;

function ScenarioChoice(p: { setup: MatchSetup; change: Change }) {
  return (
    <Choice
      label={t('Target of the attack')}
      value={p.setup.scenario}
      options={SCENARIO_IDS.map(
        (id) => [id, `${t(SCENARIOS[id].title)} (${SCENARIOS[id].year})`] as const,
      )}
      change={(scenario) => p.change({ scenario })}
    />
  );
}

function MissionPick(p: { setup: MatchSetup; change: Change }) {
  const { setup: s, change } = p;
  return (
    <>
      <Choice
        label={t('Mission')}
        value={s.mission}
        options={TOGETHER.map((m) => [m.id, `${MISSIONS.indexOf(m) + 1} ${t(m.title)}`] as const)}
        change={(mission) => change({ mission })}
      />
      <MissionChoices
        mission={missionById(s.mission)!}
        choice={{ level: s.level, start: s.start }}
        change={change}
      />
    </>
  );
}

const ruleText = (r: NuclearRule): string =>
  r === 'none'
    ? t('None|nuclear weapons')
    : r === 'tactical'
      ? t('Up to {power}', { power: powerText(50) })
      : t('Without a limit');

/** Aircraft, time and limits of the battles that have no story of their own. */
function BattleChoice(p: { setup: MatchSetup; change: Change }) {
  const { setup: s, change } = p;
  const solo = s.mode === 'free';
  const rules = rulesFor(s, mapOfMatch(s));
  return (
    <>
      <Choice
        label={t('Year')}
        value={s.year}
        options={years()}
        change={(year) => change({ year, altitude: altitudeIn(year, s.year, s.altitude) })}
      />
      {solo ? (
        <Choice
          label={t('Victories to win')}
          value={s.target}
          options={same<number>(CHOICES.target)}
          change={(target) => change({ target })}
        />
      ) : (
        <Choice
          label={t('Stock of aircraft for each team')}
          value={s.stock}
          options={same<number>(CHOICES.stock)}
          change={(stock) => change({ stock })}
        />
      )}
      <Choice
        label={t('Longest time')}
        value={s.minutes}
        options={same<number>(CHOICES.minutes, ' min')}
        change={(minutes) => change({ minutes })}
      />
      <Choice
        label={t('Altitude')}
        value={s.altitude}
        options={same<number>(ERAS[s.year].altitudes, ' m')}
        change={(altitude) => change({ altitude })}
      />
      {rules.length > 1 && (
        <Choice
          label={t('Nuclear weapons')}
          value={s.nuclear}
          options={rules.map((r) => [r, ruleText(r)] as const)}
          change={(nuclear) => change({ nuclear })}
        />
      )}
      {!solo && (
        <Choice
          label={t('Anti-aircraft guns')}
          value={s.guns ? 'on' : 'off'}
          options={[
            ['on', t('Yes')],
            ['off', t('No')],
          ]}
          change={(v) => change({ guns: v === 'on' })}
        />
      )}
    </>
  );
}

/** What the founder decides. */
export function SetupChoice(p: { setup: MatchSetup; change: Change }) {
  const { setup: s, change } = p;
  const kind = (
    <Choice<ModeId>
      label={t('Kind of battle')}
      value={s.mode}
      options={[
        ['team', t('Teams')],
        ['free', t('Everybody for himself')],
        ['mission', t('Mission together')],
        ['assault', t('Attack and defence')],
        ['carriers', t('Battle of the carriers')],
      ]}
      change={(mode) => change({ mode, planes: mode === 'free' ? 6 : 4 })}
    />
  );
  if (s.mode === 'mission')
    return (
      <>
        {kind}
        <MissionPick setup={s} change={change} />
      </>
    );
  return (
    <>
      {kind}
      {s.mode === 'assault' && <ScenarioChoice setup={s} change={change} />}
      <Choice
        label={s.mode === 'free' ? t('Aircraft in the air') : t('Aircraft of each team')}
        value={s.planes}
        options={same<number>(CHOICES.planes[s.mode])}
        change={(planes) => change({ planes })}
      />
      <Choice
        label={t('Bots in empty places')}
        value={s.bots ?? -1}
        options={levels()}
        change={(n) => change({ bots: n < 0 ? null : (n as BotLevel) })}
      />
      {s.mode === 'carriers' ? (
        <Choice
          label={t('Longest time')}
          value={s.minutes}
          options={same<number>(CHOICES.minutes, ' min')}
          change={(minutes) => change({ minutes })}
        />
      ) : (
        s.mode !== 'assault' && <BattleChoice setup={s} change={change} />
      )}
      <SkyChoice weather={s.weather} time={s.time} change={change} />
    </>
  );
}

/** The same in one sentence for everybody else. */
export function setupText(s: MatchSetup): string {
  switch (s.mode) {
    case 'mission':
      return `${t('Mission together')}: ${t(missionById(s.mission)!.title)}, ${t(LEVEL_NAMES[s.level])}`;
    case 'assault':
      return `${t('Attack and defence')}: ${t(SCENARIOS[s.scenario].title)}, ${s.year}, ${s.minutes} min`;
    case 'carriers':
      return `${t('Battle of the carriers')}: ${t('teams of {n}', { n: s.planes })}, ${s.year}, ${s.minutes} min`;
    case 'free':
    case 'team': {
      const what =
        s.mode === 'free'
          ? t('Everybody for himself, {n} aircraft, {target} victories win', {
              n: s.planes,
              target: s.target,
            })
          : t('Teams of {n}, {stock} aircraft in stock', { n: s.planes, stock: s.stock });
      const nuclear =
        s.nuclear === 'none' ? '' : `; ${t('Nuclear weapons')}: ${ruleText(s.nuclear)}`;
      return `${what}; ${s.year}, ${s.altitude} m, ${s.minutes} min${nuclear}`;
    }
  }
}

/** What everybody has to know before he takes off, when there is more to do than to win. */
export function Orders(p: { setup: MatchSetup }) {
  const { setup: s } = p;
  if (s.mode === 'mission') {
    const mission = missionById(s.mission)!;
    return (
      <>
        <p className="small">
          {`${dayOf(mission)} · ${t('{n} pilots fly it together', { n: s.planes })}`}
        </p>
        <Briefing mission={mission} />
      </>
    );
  }
  if (s.mode === 'carriers')
    return (
      <ul className="goals">
        <li>{t('Each side has a carrier under way. Sink the other one and protect your own.')}</li>
        <li className="extra">
          {t(
            'Aircraft with a hook start from the deck and land on it; there they are mended and loaded again.',
          )}
        </li>
        <li className="extra">
          {t('When time runs out, the side whose ship has taken less damage wins.')}
        </li>
      </ul>
    );
  if (s.mode !== 'assault') return null;
  const o = SCENARIOS[s.scenario];
  const n = o.need[s.planes as keyof typeof o.need];
  const side = (team: number): string =>
    `${teamName(team, s.year)}: ${attacks(s, team) ? `${t(o.attack)} (${n})` : t(o.defend)}`;
  return (
    <ul className="goals">
      <li>{side(TEAM.allies)}</li>
      <li>{side(TEAM.axis)}</li>
      <li className="extra">
        {t('The attack has {n} minutes. Every loss takes an aircraft from the stock.', {
          n: s.minutes,
        })}
      </li>
    </ul>
  );
}
