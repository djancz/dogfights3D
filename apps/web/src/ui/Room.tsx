import { AIRCRAFT } from '@df3d/aircraft';
import { CHOICES, typesFor, type BotLevel, type MatchSetup } from '@df3d/match';
import type { Member, RoomView, Wish } from '@df3d/net';
import { TEAM } from '@df3d/sim';
import { useRef, useState } from 'react';
import type { Game } from '../game/game.ts';
import { resultOfMatch, rowsOf, teamName, type TableRow } from '../game/match-view.ts';
import type { Online } from '../game/session.ts';
import { t } from '../i18n.ts';
import type { Line } from '../net/line.ts';
import { loads, SkyChoice, years } from './Battle.tsx';
import { Choice } from './Choice.tsx';
import { TroubleNote } from './Online.tsx';

const same = <T extends number>(list: readonly T[], unit = ''): [T, string][] =>
  list.map((n) => [n, `${n}${unit}`]);

const levels = (): [number, string][] => [
  [-1, t('None|bots')],
  [0, t('Beginners')],
  [1, t('Regulars')],
  [2, t('Veterans')],
  [3, t('Aces')],
];

export function Scores(p: { rows: readonly TableRow[] }) {
  return (
    <table className="roster">
      <thead>
        <tr>
          <th scope="col">{t('Pilot')}</th>
          <th scope="col">{t('Aircraft|table')}</th>
          <th scope="col">{t('Victories')}</th>
          <th scope="col">{t('Losses')}</th>
        </tr>
      </thead>
      <tbody>
        {p.rows.map((r) => (
          <tr key={r.id} className={r.mine ? 'mine' : r.friend ? 'friend' : 'enemy'}>
            <th scope="row">{r.name}</th>
            <td>{r.aircraft}</td>
            <td>{r.victories}</td>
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
        {t('Send this address to your friends')}
        <input ref={field} readOnly value={link} onFocus={(e) => e.target.select()} />
      </label>
      <button onClick={copy}>{copied ? t('Copied') : t('Copy')}</button>
    </div>
  );
}

/** What the founder decides. */
function SetupChoice(p: { setup: MatchSetup; change(next: Partial<MatchSetup>): void }) {
  const { setup: s, change } = p;
  const solo = s.mode === 'free';
  return (
    <>
      <Choice
        label={t('Kind of battle')}
        value={s.mode}
        options={[
          ['team', t('Teams')],
          ['free', t('Everybody for himself')],
        ]}
        change={(mode) => change({ mode, planes: mode === 'free' ? 6 : 4 })}
      />
      <Choice
        label={t('Year')}
        value={s.year}
        options={years()}
        change={(year) => change({ year })}
      />
      <Choice
        label={solo ? t('Aircraft in the air') : t('Aircraft of each team')}
        value={s.planes}
        options={same<number>(CHOICES.planes[s.mode])}
        change={(planes) => change({ planes })}
      />
      <Choice
        label={t('Bots in empty places')}
        value={s.bots ?? -1}
        options={levels()}
        change={(n) => change({ bots: n < 0 ? null : (n as BotLevel) })}
      />
      {solo ? (
        <Choice
          label={t('Victories to win')}
          value={s.target}
          options={same<number>(CHOICES.target)}
          change={(target) => change({ target })}
        />
      ) : (
        <Choice
          label={t('Stock of aircraft for each team')}
          value={s.stock}
          options={same<number>(CHOICES.stock)}
          change={(stock) => change({ stock })}
        />
      )}
      <Choice
        label={t('Longest time')}
        value={s.minutes}
        options={same<number>(CHOICES.minutes, ' min')}
        change={(minutes) => change({ minutes })}
      />
      <Choice
        label={t('Altitude')}
        value={s.altitude}
        options={same<number>(CHOICES.altitude, ' m')}
        change={(altitude) => change({ altitude })}
      />
      {!solo && (
        <Choice
          label={t('Anti-aircraft guns')}
          value={s.guns ? 'on' : 'off'}
          options={[
            ['on', t('Yes')],
            ['off', t('No')],
          ]}
          change={(v) => change({ guns: v === 'on' })}
        />
      )}
      <SkyChoice weather={s.weather} time={s.time} change={change} />
    </>
  );
}

/** The same in one sentence for everybody else. */
function setupText(s: MatchSetup): string {
  const what =
    s.mode === 'free'
      ? t('Everybody for himself, {n} aircraft, {target} victories win', {
          n: s.planes,
          target: s.target,
        })
      : t('Teams of {n}, {stock} aircraft in stock', { n: s.planes, stock: s.stock });
  return `${what}; ${s.year}, ${s.altitude} m, ${s.minutes} min`;
}

/** What a player takes into the air; changes count from the next flight on. */
export function WishChoice(p: {
  setup: MatchSetup;
  team: number | null;
  wish: Pick<Wish, 'type' | 'start' | 'bombs'>;
  change(next: Partial<Wish>): void;
}) {
  const { setup, wish, change } = p;
  const types = typesFor(setup, p.team ?? TEAM.allies);
  return (
    <>
      {types.length > 1 && (
        <Choice
          label={t('Your aircraft')}
          value={wish.type}
          options={types.map((id) => [id, AIRCRAFT[id].shortName] as const)}
          change={(type) => change({ type })}
        />
      )}
      <Choice
        label={t('Start')}
        value={wish.start}
        options={[
          ['air', t('In the air')],
          ['field', t('On the airfield')],
        ]}
        change={(start) => change({ start })}
      />
      {AIRCRAFT[types.includes(wish.type) ? wish.type : types[0]!].bombs && (
        <Choice
          label={t('Load|weapons')}
          value={wish.bombs ? 'bombs' : 'none'}
          options={loads()}
          change={(v) => change({ bombs: v === 'bombs' })}
        />
      )}
    </>
  );
}

function Members(p: { room: RoomView; id: number }) {
  const { room } = p;
  const teamOf = (m: Member): string =>
    room.setup.mode === 'free' ? '' : m.team === null ? t('where fewer are') : teamName(m.team);
  return (
    <ul className="members">
      {room.members.map((m) => (
        <li key={m.id} className={m.id === p.id ? 'mine' : ''}>
          <span>{m.name}</span>
          <small>
            {[teamOf(m), m.id === room.founder ? t('leads the room') : '']
              .filter(Boolean)
              .join(', ')}
          </small>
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
      <h2>{t('Room {code}', { code: room.code })}</h2>
      <TroubleNote line={line} />
      {last && (
        <section className="last">
          <h3>{resultOfMatch(shown)}</h3>
          <Scores rows={rowsOf(shown)} />
        </section>
      )}
      <Invitation code={room.code} />
      <Members room={room} id={line.id} />
      {me && setup.mode === 'team' && (
        <Choice
          label={t('Your team')}
          value={me.team ?? 0}
          options={[
            [0, t('Where fewer are')],
            [TEAM.allies, teamName(TEAM.allies)],
            [TEAM.axis, teamName(TEAM.axis)],
          ]}
          change={(n) => line.say({ t: 'wish', wish: { team: n === 0 ? null : n } })}
        />
      )}
      {me && (
        <WishChoice
          setup={setup}
          team={me.team}
          wish={me}
          change={(wish) => line.say({ t: 'wish', wish })}
        />
      )}
      {leads ? <SetupChoice setup={setup} change={change} /> : <p>{setupText(setup)}</p>}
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

/** Between two flights: what to take next. */
export function NextFlight(p: { game: Game; online: Online }) {
  const { game, online } = p;
  const { seat, setup } = online;
  const [wish, setWish] = useState({
    type: seat?.type ?? typesFor(setup, TEAM.allies)[0]!,
    start: seat?.start ?? ('air' as const),
    bombs: seat?.bombs ?? false,
  });
  return (
    <main className="panel">
      <h2>{t('Next flight')}</h2>
      <WishChoice
        setup={setup}
        team={seat?.team ?? null}
        wish={wish}
        change={(next) => {
          setWish({ ...wish, ...next });
          game.line.say({ t: 'wish', wish: next });
        }}
      />
      <button onClick={() => game.ask()}>{t('Fly again')}</button>
      <Scores rows={rowsOf(online)} />
      <button className="quiet" onClick={() => game.leave()}>
        {t('Leave the battle')}
      </button>
    </main>
  );
}
