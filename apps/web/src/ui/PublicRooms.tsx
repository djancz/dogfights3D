import type { RoomEntry } from '@df3d/net';
import { useEffect, useState } from 'react';
import { t } from '../i18n.ts';
import { openRooms } from '../net/line.ts';
import { setupText } from './RoomSetup.tsx';

/** Time between two looks at the list (ms). */
const EVERY = 4000;

/** What is known of the public list; `none` = the server keeps no list. */
export type Listed = 'loading' | 'failed' | 'none' | readonly RoomEntry[];

/** Asks the server for the rooms as long as somebody looks at them. */
export function useRooms(): Listed {
  const [listed, setListed] = useState<Listed>('loading');
  useEffect(() => {
    const end = new AbortController();
    const look = (): void => {
      openRooms(end.signal).then(
        (rooms) => setListed(rooms ?? 'none'),
        () => end.signal.aborted || setListed('failed'),
      );
    };
    look();
    const timer = window.setInterval(look, EVERY);
    return () => {
      window.clearInterval(timer);
      end.abort();
    };
  }, []);
  return listed;
}

/** Rooms anybody may enter. */
export function PublicRooms(p: { listed: Listed; ready: boolean; join(code: string): void }) {
  const { listed } = p;
  if (listed === 'none') return null;
  return (
    <section className="rooms">
      <h3>{t('Public rooms')}</h3>
      {listed === 'loading' && <p className="small">{t('Loading…')}</p>}
      {listed === 'failed' && (
        <p className="small">{t('The server for online battles does not answer.')}</p>
      )}
      {Array.isArray(listed) && listed.length === 0 && (
        <p className="small">
          {t('Nobody has opened a public room yet. Yours could be the first.')}
        </p>
      )}
      {Array.isArray(listed) && listed.length > 0 && (
        <ul>
          {(listed as readonly RoomEntry[]).map((r) => (
            <li key={r.code}>
              <button disabled={!p.ready || r.players >= r.places} onClick={() => p.join(r.code)}>
                <span>{r.name}</span>
                <span className="count">{t('{n} of {all}', { n: r.players, all: r.places })}</span>
                <small>{setupText(r.setup)}</small>
                <small>
                  {r.players >= r.places
                    ? t('Full')
                    : r.stage === 'battle'
                      ? t('The battle goes on')
                      : t('Getting ready')}
                </small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
