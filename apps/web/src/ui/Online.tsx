import { DEFAULT_MATCH } from '@df3d/match';
import { readCode, readName } from '@df3d/net';
import { useState, useSyncExternalStore } from 'react';
import { msg, t } from '../i18n.ts';
import type { Line, Trouble } from '../net/line.ts';
import { PublicRooms, useRooms } from './PublicRooms.tsx';

const TROUBLES: Record<Trouble, string> = {
  unreachable: msg('The server for online battles does not answer.'),
  lost: msg('The connection to the server was lost.'),
  outdated: msg('This page is older than the server.'),
  name: msg('This name does not work. Use 2 to 16 letters or digits.'),
  rude: msg('Please choose another name.'),
  unknown: msg('There is no room with this code. Perhaps everybody has left it.'),
  full: msg('This room is full.'),
  busy: msg('All rooms of the server are taken. Try it again later.'),
  small: msg('There are more players in the room than such a battle has places.'),
  crowd: msg('Too many players or rooms come from your address. Try it again later.'),
  removed: msg('Whoever leads the room has sent you away.'),
  idle: msg('The room was closed because nothing has happened in it for a long time.'),
  moved: msg('You go on in another window.'),
  flood: msg('The server has ended the connection.'),
};

/** `renew` changes to the version of the server; inside a room it is never needed. */
export function TroubleNote(p: { line: Line; renew?(): void }) {
  const { trouble } = p.line;
  return trouble ? (
    <>
      <p className="trouble" role="alert">
        {t(TROUBLES[trouble])}
      </p>
      {trouble === 'outdated' && p.renew && (
        <button onClick={p.renew}>{t('Change to the new version')}</button>
      )}
    </>
  ) : null;
}

const listen = (change: () => void): (() => void) => {
  for (const name of ['online', 'offline']) window.addEventListener(name, change);
  return () => {
    for (const name of ['online', 'offline']) window.removeEventListener(name, change);
  };
};
/** There is a network at all; whether the server answers is another question. */
const useNetwork = (): boolean => useSyncExternalStore(listen, () => navigator.onLine);

/** The game does what it can by itself; the player only has to wait. */
export function WayBack(p: { line: Line }) {
  return p.line.returning ? (
    <p className="trouble" role="status">
      {t('The connection is lost. On the way back…')}
    </p>
  ) : null;
}

/** Name of the player, the public list, a new room, or the code of one. */
export function OnlinePage(p: {
  line: Line;
  nick: string;
  /** Code from the address the player came with. */
  invited: string;
  rename(nick: string): void;
  /** Changes to the version of the server. */
  renew(): void;
  back(): void;
}) {
  const { line } = p;
  const network = useNetwork();
  const listed = useRooms();
  const [name, setName] = useState(p.nick);
  const [code, setCode] = useState(p.invited);
  const nick = readName(name);
  const room = readCode(code);
  const go = (wish: Parameters<Line['enter']>[1]): void => {
    p.rename(nick!);
    line.enter(nick!, wish);
  };
  const ready = nick !== null && !line.connecting && network;
  const join = room && (
    <button disabled={!ready} onClick={() => go({ t: 'join', code: room })}>
      {t('Join room {code}', { code: room })}
    </button>
  );
  return (
    <>
      <h2>{t('Online battle')}</h2>
      <TroubleNote line={line} renew={p.renew} />
      {!network && (
        <p className="trouble" role="status">
          {t('There is no connection. Battles against others need one, everything else works.')}
        </p>
      )}
      <label className="field">
        {t('Your name')}
        <input
          value={name}
          maxLength={16}
          autoComplete="nickname"
          spellCheck={false}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {name !== '' && !nick && <p className="small">{t(TROUBLES.name)}</p>}
      {name === '' && (
        <p className="small">
          {t('No account is needed. The server forgets your name as soon as you leave.')}
        </p>
      )}
      {p.invited !== '' && join}
      <PublicRooms listed={listed} ready={ready} join={(open) => go({ t: 'join', code: open })} />
      {Array.isArray(listed) && (
        <button
          disabled={!ready}
          onClick={() => go({ t: 'create', open: true, setup: DEFAULT_MATCH })}
        >
          {t('Open a public room')}
        </button>
      )}
      <button
        disabled={!ready}
        onClick={() => go({ t: 'create', open: false, setup: DEFAULT_MATCH })}
      >
        {t('Open a room for friends')}
      </button>
      <label className="field">
        {t('Code of a room')}
        <input
          value={code}
          maxLength={8}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
        />
      </label>
      {p.invited === '' && join}
      {line.connecting && <p className="small">{t('Connecting…')}</p>}
      <button className="quiet" onClick={p.back}>
        {t('Back')}
      </button>
    </>
  );
}
