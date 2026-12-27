import { BENCH_SCENES, type BenchReport } from '../game/bench.ts';
import { fx, msg, t } from '../i18n.ts';
import type { QualityId } from '../scene/graphics.ts';

const NAMES: Record<QualityId, string> = {
  phone: msg('Phone|quality'),
  low: msg('Low'),
  medium: msg('Medium'),
  high: msg('High'),
  ultra: msg('Ultra'),
};
const SCENES: Record<(typeof BENCH_SCENES)[number]['name'], string> = {
  town: msg('town'),
  clouds: msg('clouds'),
  sea: msg('sea'),
};
const DEPTHS = { reversed: msg('depth reversed'), logarithmic: msg('depth logarithmic') } as const;

export function BenchPanel(p: { report: BenchReport | null; progress: string; back(): void }) {
  const { report: r } = p;
  if (!r)
    return (
      <p className="notice">
        {p.progress
          ? t('Measuring the picture: {what}', { what: p.progress })
          : t('Turn the phone on its side')}
      </p>
    );
  return (
    <main className="panel bench">
      <h2>{t('Frames per second')}</h2>
      <p>
        {r.card}, {t(DEPTHS[r.depth])}
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">{t('Picture quality')}</th>
            <th scope="col">{t('Mean')}</th>
            <th scope="col">{t('Slowest 1 %')}</th>
            <th scope="col">{t('Processor')}</th>
          </tr>
        </thead>
        <tbody>
          {r.rows.map((row) => (
            <tr key={row.quality}>
              <th scope="row">
                {t(NAMES[row.quality])}
                <small>
                  {BENCH_SCENES.map(
                    (s, i) => `${t(SCENES[s.name])} ${fx(row.scenes[i] ?? 0, 0)}`,
                  ).join(', ')}
                  {` · ${row.pixels}`}
                </small>
              </th>
              <td>{fx(row.mean, 0)}</td>
              <td>{fx(row.low, 0)}</td>
              <td>{fx(row.work, 1)} ms</td>
            </tr>
          ))}
        </tbody>
      </table>
      {r.gaveUp && (
        <p>
          {t('The browser gave up at the level {name}, most likely for want of memory.', {
            name: t(NAMES[r.gaveUp]),
          })}
        </p>
      )}
      <button onClick={p.back}>{t('Main menu')}</button>
    </main>
  );
}
