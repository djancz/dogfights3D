import type { Outcome } from '../game/game.ts';
import { fx, t } from '../i18n.ts';

export function Debriefing(p: { outcome: Outcome; again(): void; leave(): void }) {
  const { outcome: o } = p;
  const minutes = Math.floor(o.seconds / 60);
  const rows: [string, string][] =
    o.kind === 'crashed'
      ? []
      : [
          [t('Victories'), String(o.victories)],
          ...(o.destroyed > 0
            ? ([[t('Targets destroyed'), String(o.destroyed)]] as [string, string][])
            : []),
          [t('Friends lost'), String(o.friendsLost)],
          [t('Hits'), o.shots > 0 ? `${o.hits} (${fx((100 * o.hits) / o.shots, 1)} %)` : '0'],
          [t('Time'), `${minutes}:${String(Math.floor(o.seconds % 60)).padStart(2, '0')}`],
        ];
  return (
    <main className="panel">
      <h2>
        {o.kind === 'won'
          ? t('The sky is yours')
          : o.kind === 'lost'
            ? t('You were shot down')
            : t('Aircraft lost')}
      </h2>
      {rows.length > 0 && (
        <table>
          <tbody>
            {rows.map(([name, value]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <button onClick={p.again}>{t('Start again')}</button>
      <button className="quiet" onClick={p.leave}>
        {t('Main menu')}
      </button>
    </main>
  );
}
