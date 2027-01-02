import { AIRCRAFT } from '@df3d/aircraft';
import {
  fromFields,
  hasSides,
  mapOfMatch,
  typesFor,
  weaponsFor,
  type MatchSetup,
} from '@df3d/match';
import type { Member, RoomView, Wish } from '@df3d/net';
import { TEAM, type Special } from '@df3d/sim';
import { useRef, useState } from 'react';
import type { Game } from '../game/game.ts';
import { resultOfMatch, rowsOf, teamName, type TableRow } from '../game/match-view.ts';
import type { Online } from '../game/session.ts';
import { t } from '../i18n.ts';
import type { Line } from '../net/line.ts';
import { Remark } from './Battle.tsx';
import { Choice } from './Choice.tsx';
import { LoadChoice } from './LoadChoice.tsx';
import { TroubleNote, WayBack } from './Online.tsx';
import { Orders, SetupChoice, setupText, sideName } from './RoomSetup.tsx';

export function Scores(p: { rows: readonly TableRow[] }) {
  const targets = p.rows[0]?.targets != null;
  return (
    <table className="roster">
      <thead>
        <tr>
          <th scope="col">{t('Pilot')}</th>
          <th scope="col">{t('Aircraft|table')}</th>
          <th scope="col">{t('Victories')}</th>
          {targets && <th scope="col">{t('Targets')}</th>}
          <th scope="col">{t('Losses')}</th>
        </tr>
      </thead>
      <tbody>
        {p.rows.map((r) => (
          <tr key={r.id} className={r.mine ? 'mine' : r.friend ? 'friend' : 'enemy'}>
            <th scope="row">{r.name}</th>
            <td>{r.aircraft}</td>
            <td>{r.victories}</td>
            {targets && <td>{r.targets}</td>}
            <td>{r.losses}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Address that leads friends straight into the room. */
function Invitation(p: { code: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/?room=${p.code}`;
  const copy = (): void => {
    field.current!.select();
    // Without a certificate browsers keep the clipboard to themselves; the old way still works.
    const done = navigator.clipboard
      ? navigator.clipboard.writeText(link)
      : Promise.resolve(void document.execCommand('copy'));
    done.then(
      () => setCopied(true),
      () => undefined,
    );
  };
  return (
    <div className="invitation">
      <label className="field">
        {t('Send this address to your friends, or the code {code}', { code: p.code })}
        <input ref={field} readOnly value={link} onFocus={(e) => e.target.select()} />
      </label>
      <button onClick={copy}>{copied ? t('Copied') : t('Copy')}</button>
    </div>
  );
}

/** What a player takes into the air; changes count from the next flight on. */
export function WishChoice(p: {
  setup: MatchSetup;
  team: number | null;
  wish: Pick<Wish, 'type' | 'start' | 'bombs' | 'special'>;
  /** Nuclear bombs the team has left; left out: the battle has not begun. */
  left?: number;
  change(next: Partial<Wish>): void;
}) {
  const { setup, wish, change } = p;
  const types = typesFor(setup, p.team ?? TEAM.allies);
  const type = types.includes(wish.type) ? wish.type : types[0]!;
  return (
    <>
      {types.length > 1 && (
        <Choice
          label={t('Your aircraft')}
          value={wish.type}
          options={types.map((id) => [id, AIRCRAFT[id].shortName] as const)}
          change={(id) =>
            change({
              type: id,
              special: null,
              ...(AIRCRAFT[id].role !== 'fighter' ? { bombs: true } : {}),
            })
          }
        />
      )}
      <Remark of={type} />
      {fromFields(setup, type) && (
        <Choice
          label={t('Start')}
          value={wish.start}
          options={[
            ['air', t('In the air')],
            [
              'field',
              setup.mode === 'carriers' ? t('On the deck of the carrier') : t('On the airfield'),
            ],
          ]}
          change={(start) => change({ start })}
        />
      )}
      <LoadChoice
        aircraft={type}
        bombs={wish.bombs}
        special={wish.special}
        weapons={p.left === 0 ? [] : weaponsFor(setup, mapOfMatch(setup), type)}
        change={change}
      />
      {p.left !== undefined && setup.nuclear !== 'none' && (
        <p className="small">
          {t('Nuclear bombs your team has left: {n}. Whoever kills his own people loses points.', {
            n: p.left,
          })}
        </p>
      )}
    </>
  );
}

/** Everybody in the room; whoever leads it can send the others away. */
export function Members(p: { line: Line; room: RoomView }) {
  const { line, room } = p;
  // A second click makes sure that the first one was no slip.
  const [asked, setAsked] = useState(0);
  const teamOf = (m: Member): string =>
    !hasSides(room.setup)
      ? ''
      : m.team === null
        ? t('where fewer are')
        : teamName(m.team, room.setup.year, room.setup.mode);
  return (
    <ul className="members">
      {room.members.map((m) => (
        <li key={m.id} className={m.id === line.id ? 'mine' : ''}>
          <span>{m.name}</span>
          <small>
            {[
              teamOf(m),
              m.id === room.founder ? t('leads the room') : '',
              m.away ? t('connection lost') : '',
            ]
              .filter(Boolean)
              .join(', ')}
          </small>
          {room.founder === line.id && m.id !== line.id && (
            <button
              className="quiet"
              aria-label={`${asked === m.id ? t('Really send away?') : t('Send away')} ${m.name}`}
              onClick={() =>
                asked === m.id ? line.say({ t: 'remove', id: m.id }) : setAsked(m.id)
              }
            >
              {asked === m.id ? t('Really send away?') : t('Send away')}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Before a battle and after it. */
export function RoomPage(p: { line: Line; room: RoomView; leave(): void }) {
  const { line, room } = p;
  const { setup } = room;
  const me = room.members.find((m) => m.id === line.id);
  const leads = room.founder === line.id;
  const founder = room.members.find((m) => m.id === room.founder);
  const change = (next: Partial<MatchSetup>): void =>
    line.say({ t: 'setup', open: room.open, setup: { ...setup, ...next } });
  const last = line.match?.end ? line.match : null;
  const mySeat = last?.seats.find((s) => s.player === me?.name)?.id ?? 0;
  const shown = { table: last, seatId: mySeat, setup };
  return (
    <>
      <h2>{t('Room {name}', { name: room.name })}</h2>
      <WayBack line={line} />
      <TroubleNote line={line} />
      {last && (
        <section className="last">
          <h3>{resultOfMatch(shown)}</h3>
          <Scores rows={rowsOf(shown)} />
        </section>
      )}
      <Invitation code={room.code} />
      {line.lists && leads && (
        <Choice
          label={t('Who may come in')}
          value={room.open ? 'all' : 'friends'}
          options={[
            ['friends', t('Friends with the address')],
            ['all', t('Anybody, from the public list')],
          ]}
          change={(who) => line.say({ t: 'setup', open: who === 'all', setup })}
        />
      )}
      {room.open && !leads && <p className="small">{t('This room stands in the public list.')}</p>}
      <Members line={line} room={room} />
      {me && hasSides(setup) && (
        <Choice
          label={t('Your team')}
          value={me.team ?? 0}
          options={[
            [0, t('Where fewer are')],
            [TEAM.allies, sideName(setup, TEAM.allies)],
            [TEAM.axis, sideName(setup, TEAM.axis)],
          ]}
          change={(n) => line.say({ t: 'wish', wish: { team: n === 0 ? null : n } })}
        />
      )}
      {me && setup.mode !== 'mission' && (
        <WishChoice
          setup={setup}
          team={me.team}
          wish={me}
          change={(wish) => line.say({ t: 'wish', wish })}
        />
      )}
      {leads ? <SetupChoice setup={setup} change={change} /> : <p>{setupText(setup)}</p>}
      <Orders setup={setup} />
      <footer>
        {leads ? (
          <button onClick={() => line.say({ t: 'begin' })}>{t('Begin the battle')}</button>
        ) : (
          <p>{t('{name} begins the battle', { name: founder?.name ?? '' })}</p>
        )}
        <button className="quiet" onClick={p.leave}>
          {t('Leave the room')}
        </button>
      </footer>
    </>
  );
}

/** Only the founder may do that. */
export function EndForAll({ line }: { line: Line }) {
  if (line.room?.founder !== line.id) return null;
  return <button onClick={() => line.say({ t: 'stop' })}>{t('End the battle for all')}</button>;
}

/** Between two flights: what to take next. */
export function NextFlight(p: { game: Game; online: Online }) {
  const { game, online } = p;
  const { seat, setup } = online;
  const crew = setup.mode === 'mission';
  const [wish, setWish] = useState({
    type: seat?.type ?? typesFor(setup, TEAM.allies)[0]!,
    start: seat?.start ?? ('air' as const),
    bombs: seat?.bombs ?? false,
    special: null as Special | null,
  });
  return (
    <main className="panel">
      <h2>{crew ? t('Your aircraft is lost') : t('Next flight')}</h2>
      <WayBack line={game.line} />
      {crew ? (
        <p>{t('You can take over an aircraft of the flight as long as a bot flies one.')}</p>
      ) : (
        <WishChoice
          setup={setup}
          team={seat?.team ?? null}
          wish={wish}
          left={online.table?.nukes.find(([team]) => team === seat?.team)?.[1] ?? 0}
          change={(next) => {
            setWish({ ...wish, ...next });
            game.line.say({ t: 'wish', wish: next });
          }}
        />
      )}
      <button onClick={() => game.ask()}>
        {crew ? t('Take over an aircraft') : t('Fly again')}
      </button>
      <Scores rows={rowsOf(online)} />
      <EndForAll line={game.line} />
      <button className="quiet" onClick={() => game.leave()}>
        {t('Leave the battle')}
      </button>
    </main>
  );
}
