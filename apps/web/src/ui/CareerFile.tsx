import {
  campaignOf,
  packCareers,
  unpackCareers,
  type CampaignId,
  type Career,
} from '@df3d/campaign';
import { useState } from 'react';
import { t } from '../i18n.ts';
import { saveFile } from './save-file.ts';

const line = (c: Career): string =>
  `${t(campaignOf(c).title)}: ${c.pilot}, ${t('Missions flown: {k} of {m}', {
    k: c.log.length,
    m: campaignOf(c).missions.length,
  })}`;

/** `dogfights3D-2026-12-27.json` in the time of the player. */
const nameOfFile = (now: Date): string =>
  `dogfights3D-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}.json`;

/** Careers out of this browser and into it. */
export function CareerFile(p: {
  all: ReadonlyMap<CampaignId, Career>;
  take(careers: readonly Career[]): void;
}) {
  /** Careers from a file that would replace some that are here. */
  const [found, setFound] = useState<Career[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const take = (careers: readonly Career[]): void => {
    p.take(careers);
    setFound(null);
    setNote(t('Careers loaded: {n}', { n: careers.length }));
  };
  const read = async (file: File): Promise<void> => {
    const careers = unpackCareers(await file.text());
    setNote(careers ? null : t('This file holds no career of this game.'));
    if (careers?.some((c) => p.all.has(c.campaign))) setFound(careers);
    else if (careers) take(careers);
  };
  return (
    <>
      <h3>{t('Careers in a file')}</h3>
      <p>
        {t(
          'Careers are saved in this browser only. The game on the home screen has careers of its own, and browsers may delete what was not used for a long time. A file takes them along and keeps them safe.',
        )}
      </p>
      {p.all.size > 0 && (
        <button onClick={() => void saveFile(nameOfFile(new Date()), packCareers(p.all.values()))}>
          {t('Save careers to a file')}
        </button>
      )}
      <label className="file">
        {t('Load careers from a file')}
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const [file] = e.target.files ?? [];
            // The same file can be chosen again.
            if (file) void read(file).finally(() => (e.target.value = ''));
          }}
        />
      </label>
      {note && <p role="status">{note}</p>}
      {found && (
        <div className="question">
          <p>{t('In the file:')}</p>
          <ul className="lines">
            {found.map((c) => (
              <li key={c.campaign}>{line(c)}</li>
            ))}
          </ul>
          <p>{t('These careers here would be replaced:')}</p>
          <ul className="lines">
            {found.flatMap((c) => {
              const here = p.all.get(c.campaign);
              return here ? [<li key={c.campaign}>{line(here)}</li>] : [];
            })}
          </ul>
          <button onClick={() => take(found)}>{t('Replace them')}</button>
          <button className="quiet" onClick={() => setFound(null)}>
            {t('Keep what is here')}
          </button>
        </div>
      )}
    </>
  );
}
