import { DEFAULT_MATCH } from '@df3d/match';
import { readCode, readName } from '@df3d/net';
import { useState } from 'react';
import { msg, t } from '../i18n.ts';
import type { Line, Trouble } from '../net/line.ts';

const TROUBLES: Record<Trouble, string> = {
  unreachable: msg('The server for online battles does not answer.'),
  lost: msg('The connection to the server was lost.'),
  outdated: msg('This page is older than the server. Load it again.'),
  name: msg('This name does not work. Use 2 to 16 letters or digits.'),
  unknown: msg('There is no room with this code. Perhaps everybody has left it.'),
  full: msg('This room is full.'),
  busy: msg('All rooms of the server are taken. Try it again later.'),
  small: msg('There are more players in the room than such a battle has places.'),
  flood: msg('The server has ended the connection.'),
};

export function TroubleNote(p: { line: Line }) {
  return p.line.trouble ? (
    <p className="trouble" role="alert">
      {t(TROUBLES[p.line.trouble])}
    </p>
  ) : null;
}

/** Name of the player, a new room, or the code of one. */
export function OnlinePage(p: {
  line: Line;
  nick: string;
  /** Code from the address the player came with. */
  invited: string;
  rename(nick: string): void;
  back(): void;
}) {
  const { line } = p;
  const [name, setName] = useState(p.nick);
  const [code, setCode] = useState(p.invited);
  const nick = readName(name);
  const room = readCode(code);
  const go = (wish: Parameters<Line['enter']>[1]): void => {
    p.rename(nick!);
    line.enter(nick!, wish);
  };
  const join = room && (
    <button disabled={!nick || line.connecting} onClick={() => go({ t: 'join', code: room })}>
      {t('Join room {code}', { code: room })}
    </button>
  );
  return (
    <>
      <h2>{t('Online battle')}</h2>
      <TroubleNote line={line} />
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
      {p.invited !== '' && join}
      <button
        disabled={!nick || line.connecting}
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
