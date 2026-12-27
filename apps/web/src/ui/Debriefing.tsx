import type { CareerNews, Failure, Merit, MissionResult } from '@df3d/campaign';
import type { Outcome } from '../game/outcome.ts';
import { fx, msg, t } from '../i18n.ts';
import { News } from './Career.tsx';

type Row = readonly [string, string];

const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function flightRows(o: Outcome): Row[] {
  const share = o.shots > 0 ? `${o.hits} (${fx((100 * o.hits) / o.shots, 1)} %)` : '0';
  return [
    [t('Victories'), String(o.victories)],
    ...(o.destroyed > 0 ? [[t('Targets destroyed'), String(o.destroyed)] as const] : []),
    [t('Friends lost'), String(o.friendsLost)],
    [t('Hits'), share],
    [t('Time'), clock(o.seconds)],
  ];
}

const MERITS: Record<Merit, string> = {
  mission: msg('Mission accomplished'),
  extra: msg('Further goals'),
  victories: msg('Victories'),
  targets: msg('Targets destroyed'),
  landing: msg('Landing at home'),
  return: msg('Way home'),
  friends: msg('Friends lost'),
  aircraft: msg('Own aircraft lost'),
};

const FAILURES: Record<Failure, string> = {
  down: msg('You did not come back.'),
  goal: msg('A goal that mattered could not be reached any more.'),
  late: msg('It took too long.'),
};

function Account(p: { result: MissionResult }) {
  const { result: r } = p;
  return (
    <>
      <ul className="goals">
        {r.goals.map((g) => (
          <li key={g.text} className={g.state}>
            {t(g.text)}
            {g.of > 0 && ` (${g.now})`}
          </li>
        ))}
      </ul>
      {r.failure && <p>{t(FAILURES[r.failure])}</p>}
      <table>
        <tbody>
          {r.account.map((a) => (
            <tr key={a.merit}>
              <th scope="row">
                {a.count > 1 ? `${t(MERITS[a.merit])} × ${a.count}` : t(MERITS[a.merit])}
              </th>
              <td>{a.points > 0 ? `+${a.points}` : a.points}</td>
            </tr>
          ))}
          <tr className="sum">
            <th scope="row">{t('Points')}</th>
            <td>{r.points}</td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

export function Debriefing(p: {
  outcome: Outcome;
  news: CareerNews | null;
  again(): void;
  next(): void;
  leave(): void;
}) {
  const { outcome: o } = p;
  const { mission, career } = o;
  const title = mission
    ? mission.won
      ? t('Mission accomplished')
      : t('The mission has failed')
    : o.kind === 'won'
      ? t('The sky is yours')
      : o.kind === 'lost'
        ? t('You were shot down')
        : o.kind === 'sunk'
          ? t('Your carrier has been sunk')
          : t('Aircraft lost');
  return (
    <main className="panel">
      <h2>{title}</h2>
      {career && <News news={p.news} />}
      {mission && <Account result={mission} />}
      {o.kind !== 'crashed' && (
        <table>
          <tbody>
            {flightRows(o).map(([name, value]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {mission && (
        <button onClick={p.next}>{career ? t('Back to the squadron') : t('Missions')}</button>
      )}
      {!(career && mission?.won) && (
        <button onClick={p.again}>{mission ? t('Fly it again') : t('Start again')}</button>
      )}
      <button className="quiet" onClick={p.leave}>
        {t('Main menu')}
      </button>
    </main>
  );
}
