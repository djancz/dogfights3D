import {
  awardsOf,
  chooseWingman,
  LONGEST_NAME,
  missionById,
  CAREER_MISSIONS,
  nextMission,
  rankAfter,
  rankOf,
  totals,
  wingFor,
  type Award,
  type Career,
  type CareerNews,
  type Mission,
} from '@df3d/campaign';
import { useState } from 'react';
import { msg, t } from '../i18n.ts';
import { dayOf } from './Missions.tsx';

/** What the experience of a pilot is called, from the least on. */
const EXPERIENCE = [
  [0.4, msg('Novice')],
  [0.58, msg('Regular')],
  [0.74, msg('Veteran')],
  [Infinity, msg('Ace')],
] as const;

const experienceOf = (skill: number): string => t(EXPERIENCE.find(([to]) => skill < to)![1]);

const FATES = {
  captured: msg('{name} is a prisoner of war'),
  killed: msg('{name} was killed'),
} as const;

function Awards(p: { list: readonly Award[] }) {
  return (
    <ul className="awards">
      {p.list.map((a) => (
        <li key={a.id}>
          <span className={`ribbon ${a.id}`} />
          <span>
            {t(a.name)}
            <small>{t(a.reason)}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Beginning(p: { begin(pilot: string): void; back(): void }) {
  const [name, setName] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        p.begin(name.trim());
      }}
    >
      <h2>{t('Career')}</h2>
      <p>
        {t(
          'July 1940. You come to a fighter squadron at Hawkinge as a Pilot Officer. Ten missions lie ahead of you, six this summer and four in the summer of 1944.',
        )}
      </p>
      <p>
        {t(
          'Twelve pilots fly with you. They learn with every flight, but those who fall are gone for good and novices take their places. If you are shot down before a mission is done, you fly it again and nothing of it counts.',
        )}
      </p>
      <label className="field">
        {t('Your name')}
        <input
          value={name}
          maxLength={LONGEST_NAME}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <button disabled={!name.trim()}>{t('Join the squadron')}</button>
      <p className="small">{t('The career is saved in this browser only.')}</p>
      <button type="button" className="quiet" onClick={p.back}>
        {t('Back')}
      </button>
    </form>
  );
}

function Squadron(p: { career: Career }) {
  return (
    <table className="roster">
      <caption>{t('Squadron')}</caption>
      <thead>
        <tr>
          <th scope="col">{t('Pilot')}</th>
          <th scope="col">{t('Experience')}</th>
          <th scope="col">{t('Flights')}</th>
          <th scope="col">{t('Victories')}</th>
        </tr>
      </thead>
      <tbody>
        {[...p.career.squadron]
          .sort((a, b) => b.skill - a.skill)
          .map((m) => (
            <tr key={m.name}>
              <th scope="row">{m.name}</th>
              <td>{experienceOf(m.skill)}</td>
              <td>{m.flights}</td>
              <td>{m.victories}</td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}

function LogBook(p: { career: Career }) {
  return (
    <table className="roster">
      <caption>{t('Log book')}</caption>
      <thead>
        <tr>
          <th scope="col">{t('Mission')}</th>
          <th scope="col">{t('Victories')}</th>
          <th scope="col">{t('Points')}</th>
        </tr>
      </thead>
      <tbody>
        {p.career.log.map((s) => {
          const m = missionById(s.mission)!;
          return (
            <tr key={s.mission}>
              <th scope="row">
                {t(m.title)}
                <small>{dayOf(m)}</small>
                {s.gone.map((g) => (
                  <small key={g.name}>{t(FATES[g.fate], { name: g.name })}</small>
                ))}
              </th>
              <td>{s.victories}</td>
              <td>{s.points}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Asks before the old career is thrown away. */
function Anew(p: { drop(): void }) {
  const [asked, ask] = useState(false);
  if (!asked)
    return (
      <button className="quiet" onClick={() => ask(true)}>
        {t('Begin a new career')}
      </button>
    );
  return (
    <div className="question">
      <p>{t('This career will be deleted when the new one begins.')}</p>
      <button onClick={p.drop}>{t('Begin a new career')}</button>
      <button className="quiet" onClick={() => ask(false)}>
        {t('Keep this one')}
      </button>
    </div>
  );
}

/** The first mission of a new summer. */
const newSummer = (m: Mission): boolean =>
  CAREER_MISSIONS[CAREER_MISSIONS.indexOf(m) - 1]?.date.slice(0, 4) !== m.date.slice(0, 4);

function Overview(p: { career: Career; fly(): void; drop(): void; back(): void }) {
  const { career: c } = p;
  const sum = totals(c.log);
  const next = nextMission(c);
  const higher = rankAfter(sum.points);
  return (
    <>
      <h2>{`${rankOf(sum.points).name} ${c.pilot}`}</h2>
      <Awards list={awardsOf(c.log)} />
      <table>
        <tbody>
          <tr>
            <th scope="row">
              {t('Points')}
              {higher && next && (
                <small>{t('{rank} from {n} on', { rank: higher.name, n: higher.from })}</small>
              )}
            </th>
            <td>{sum.points}</td>
          </tr>
          <tr>
            <th scope="row">{t('Victories')}</th>
            <td>{sum.victories}</td>
          </tr>
          <tr>
            <th scope="row">{t('Targets destroyed')}</th>
            <td>{sum.destroyed}</td>
          </tr>
        </tbody>
      </table>
      {next ? (
        <>
          {c.log.length > 0 && newSummer(next) && (
            <p>
              {t(
                'Four years later. The squadron has given up its Spitfires for Mustangs and is back at Hawkinge. This time the front lies on the other side of the Strait.',
              )}
            </p>
          )}
          <button className="next" onClick={p.fly}>
            {t(next.title)}
            <small>
              {t('Mission {k} of {m}', { k: c.log.length + 1, m: CAREER_MISSIONS.length })} ·{' '}
              {dayOf(next)}
            </small>
          </button>
        </>
      ) : (
        <p>
          {t(
            'The war moves on to the east and the squadron follows it. After ten missions you stay behind to teach others what kept you alive.',
          )}
        </p>
      )}
      <Squadron career={c} />
      {c.log.length > 0 && <LogBook career={c} />}
      <Anew drop={p.drop} />
      <button className="quiet" onClick={p.back}>
        {t('Back')}
      </button>
    </>
  );
}

export function CareerPage(p: {
  career: Career | null;
  begin(pilot: string): void;
  fly(): void;
  back(): void;
}) {
  const [anew, setAnew] = useState(false);
  if (!p.career || anew)
    return (
      <Beginning
        begin={(pilot) => {
          setAnew(false);
          p.begin(pilot);
        }}
        back={anew ? () => setAnew(false) : p.back}
      />
    );
  return <Overview career={p.career} fly={p.fly} drop={() => setAnew(true)} back={p.back} />;
}

const CALLS = [msg('Blue Two'), msg('Blue Three'), msg('Blue Four')] as const;

/** Who flies along; choosing somebody who already does makes the two change places. */
export function WingChoice(p: { career: Career; mission: Mission; change(c: Career): void }) {
  const { career: c, mission } = p;
  const best = [...c.squadron].sort((a, b) => b.skill - a.skill);
  return (
    <fieldset className="wing">
      <legend>{t('Your wing')}</legend>
      {wingFor(c, mission).map((mate, i) => (
        <label key={CALLS[i]}>
          {t(CALLS[i]!)}
          <select
            value={mate.name}
            onChange={(e) => p.change(chooseWingman(c, mission, i, e.target.value))}
          >
            {best.map((m) => (
              <option key={m.name} value={m.name}>
                {`${m.name} (${experienceOf(m.skill)})`}
              </option>
            ))}
          </select>
        </label>
      ))}
    </fieldset>
  );
}

/** What a flight has changed in the career, on the panel after it. */
export function News(p: { news: CareerNews | null }) {
  const { news } = p;
  if (!news)
    return (
      <p>{t('This flight does not count. Nobody is missing, and the mission waits for you.')}</p>
    );
  const lines = [
    ...news.rescued.map((name) =>
      t('{name} lost the aircraft but is back with the squadron', { name }),
    ),
    ...news.gone.map((g) => t(FATES[g.fate], { name: g.name })),
    ...news.joined.map((name) => t('{name} joins the squadron', { name })),
  ];
  return (
    <>
      {news.promoted && (
        <p className="promotion">{t('Promoted to {rank}', { rank: news.promoted.name })}</p>
      )}
      <Awards list={news.awards} />
      {lines.length > 0 && (
        <ul className="lines">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
    </>
  );
}
