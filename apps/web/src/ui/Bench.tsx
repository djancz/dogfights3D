import type { BenchReport } from '../game/bench.ts';
import { fx, t } from '../i18n.ts';

const NAMES = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' } as const;

export function BenchPanel(p: { report: BenchReport | null; progress: string; back(): void }) {
  const { report: r } = p;
  if (!r)
    return <p className="notice">{t('Measuring the picture: {what}', { what: p.progress })}</p>;
  return (
    <main className="panel">
      <h2>{t('Frames per second')}</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">{t('Picture quality')}</th>
            <th scope="col">{t('Mean')}</th>
            <th scope="col">{t('Slowest 1 %')}</th>
          </tr>
        </thead>
        <tbody>
          {r.rows.map((row) => (
            <tr key={row.quality}>
              <th scope="row">{t(NAMES[row.quality])}</th>
              <td>{fx(row.mean, 0)}</td>
              <td>{fx(row.low, 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>{r.card}</p>
      <p>{r.pixels}</p>
      <button onClick={p.back}>{t('Main menu')}</button>
    </main>
  );
}
