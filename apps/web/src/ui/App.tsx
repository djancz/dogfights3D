import { asWingmen, nextMission, wingFor, type Career } from '@df3d/campaign';
import { useEffect, useRef, useState } from 'react';
import { CareerBook } from '../game/career-book.ts';
import { Game, type Phase } from '../game/game.ts';
import { Installation } from '../game/installation.ts';
import { DEFAULT_BATTLE, type QuickBattle } from '../game/quick-battle.ts';
import { loadSettings, saveSettings, type Settings } from '../game/settings.ts';
import { getLang, LANG_LABELS, LANGS, setLang, t } from '../i18n.ts';
import { invitation, storedPlace } from '../net/line.ts';
import { BenchPanel } from './Bench.tsx';
import { BattlePage, FreeFlightPage } from './Battle.tsx';
import { CareerPage, WingChoice } from './Career.tsx';
import { Controls } from './Controls.tsx';
import { Debriefing } from './Debriefing.tsx';
import { DevicePage } from './Device.tsx';
import { BriefingPage, MissionsPage, type MissionChoice } from './Missions.tsx';
import { OnlinePage, WayBack } from './Online.tsx';
import { EndForAll, Members, NextFlight, RoomPage } from './Room.tsx';

/** `orders` is the briefing of the next mission in a career. */
type Page =
  | 'start'
  | 'online'
  | 'career'
  | 'orders'
  | 'missions'
  | 'briefing'
  | 'battle'
  | 'free'
  | 'controls'
  | 'device';

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const fingers = useRef<HTMLDivElement>(null);
  const game = useRef<Game | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [battle, setBattle] = useState<QuickBattle>(DEFAULT_BATTLE);
  const [invited] = useState(invitation);
  const [page, setPage] = useState<Page>(() =>
    invited || storedPlace(invited) ? 'online' : 'start',
  );
  const [mission, setMission] = useState('patrol');
  const [choice, setChoice] = useState<MissionChoice>({ level: 1, start: 'air' });
  const [book] = useState(() => new CareerBook());
  const [installation] = useState(() => new Installation());
  const [, redraw] = useState(0);

  useEffect(() => {
    if (game.current) return;
    const g = new Game(
      host.current!,
      picture.current!,
      overlay.current!,
      fingers.current!,
      loadSettings(),
    );
    g.onPhase = (next) => {
      if (next === 'over' && g.outcome?.career) book.enter(g.outcome.mission!);
      setPhase(next);
      redraw((n) => n + 1);
    };
    g.onLine = () => redraw((n) => n + 1);
    game.current = g;
    installation.onChange = () => redraw((n) => n + 1);
    void installation.start();
    // `?test` gives tests a handle and stops the clock, `?test=live` leaves it running.
    const test = new URLSearchParams(location.search).get('test');
    if (test !== null && test !== 'live') g.hold();
    if (import.meta.env.DEV || test !== null) (window as unknown as { __df3d: Game }).__df3d = g;
  }, [book, installation]);

  const changeCareer = (next: Career): void => {
    book.change(next);
    redraw((n) => n + 1);
  };
  const orders = book.career && nextMission(book.career);
  const line = game.current?.line;
  const online = game.current?.session?.online;
  const change = (next: Partial<Settings>): void => {
    const s = { ...settings, ...next };
    setSettings(s);
    saveSettings(s);
    game.current?.configure(s);
  };
  /** Starts something and takes the mouse in the same click. */
  const go = (start: (g: Game) => void): void => {
    start(game.current!);
    game.current!.grab();
  };

  return (
    <div ref={host} className="game">
      <canvas ref={picture} className="layer" />
      <canvas ref={overlay} className="layer" />
      <div ref={fingers} className="touch" hidden />
      {phase === 'flying' && game.current?.upright && (
        <main className="panel turn">
          <h2>{t('Turn the phone on its side')}</h2>
          <p>{t('If the picture does not turn with it, switch off the rotation lock.')}</p>
          <button className="quiet" onClick={() => game.current?.pause()}>
            {t('Back to the menu')}
          </button>
        </main>
      )}
      {phase === 'loading' && <p className="notice">{t('Loading the map…')}</p>}
      {phase === 'failed' && (
        <main className="panel">
          <h2>{t('The map could not be loaded')}</h2>
          <p>{t('Check the connection and try again.')}</p>
          <button onClick={() => game.current?.load()}>{t('Try again')}</button>
          {game.current?.ready && (
            <button className="quiet" onClick={() => game.current?.leave()}>
              {t('Back')}
            </button>
          )}
        </main>
      )}
      {phase === 'menu' && (
        <main className="panel">
          <h1>Dogfights 3D</h1>
          {page === 'start' && (
            <nav>
              {installation.fresh && (
                <button className="next" onClick={() => void installation.renew()}>
                  {t('Change to the new version')}
                  <small>{t('It is here already, and careers stay.')}</small>
                </button>
              )}
              <button onClick={() => setPage('career')}>{t('Career')}</button>
              <button onClick={() => setPage('missions')}>{t('Missions')}</button>
              <button onClick={() => setPage('battle')}>{t('Quick battle')}</button>
              <button onClick={() => setPage('online')}>{t('Online battle')}</button>
              <button onClick={() => setPage('free')}>{t('Free flight')}</button>
              <button onClick={() => setPage('controls')}>{t('Controls and help')}</button>
              <button onClick={() => setPage('device')}>{t('App and offline')}</button>
              <div className="langs">
                {LANGS.map((l) => (
                  <button
                    key={l}
                    className="quiet"
                    aria-pressed={getLang() === l}
                    onClick={() => {
                      setLang(l);
                      redraw((n) => n + 1);
                    }}
                  >
                    {LANG_LABELS[l]}
                  </button>
                ))}
              </div>
            </nav>
          )}
          {page === 'online' &&
            line &&
            (line.room ? (
              <RoomPage line={line} room={line.room} leave={() => line.quit()} />
            ) : (
              <OnlinePage
                line={line}
                nick={settings.nick}
                invited={invited}
                rename={(nick) => change({ nick })}
                renew={() => void installation.renew()}
                back={() => {
                  line.close();
                  setPage('start');
                }}
              />
            ))}
          {page === 'career' && (
            <CareerPage
              campaign={book.campaign}
              all={book.all}
              open={(id) => {
                book.campaign = id;
                redraw((n) => n + 1);
              }}
              begin={(pilot) => {
                book.begin(pilot);
                redraw((n) => n + 1);
              }}
              fly={() => setPage('orders')}
              back={() => setPage('start')}
            />
          )}
          {page === 'orders' && book.career && orders && (
            <BriefingPage
              id={orders.id}
              choice={book.career}
              change={(next) => changeCareer({ ...book.career!, ...next })}
              start={() => {
                const { level, start } = book.career!;
                const wing = asWingmen(wingFor(book.career!, orders));
                go((g) => g.mission(orders.id, level, start, wing));
              }}
              back={() => setPage('career')}
            >
              <WingChoice career={book.career} mission={orders} change={changeCareer} />
            </BriefingPage>
          )}
          {page === 'missions' && (
            <MissionsPage
              choose={(id) => {
                setMission(id);
                setPage('briefing');
              }}
              back={() => setPage('start')}
            />
          )}
          {page === 'briefing' && (
            <BriefingPage
              id={mission}
              choice={choice}
              change={(next) => setChoice({ ...choice, ...next })}
              start={() => go((g) => g.mission(mission, choice.level, choice.start))}
              back={() => setPage('missions')}
            />
          )}
          {page === 'battle' && (
            <BattlePage
              battle={battle}
              change={(next) => setBattle({ ...battle, ...next })}
              start={() => go((g) => g.quickBattle(battle))}
              back={() => setPage('start')}
            />
          )}
          {page === 'free' && (
            <FreeFlightPage
              start={(id, parked, bombs, map) => go((g) => g.freeFlight(id, parked, bombs, map))}
              back={() => setPage('start')}
            />
          )}
          {page === 'device' && (
            <DevicePage
              installation={installation}
              careers={book.all}
              take={(careers) => {
                book.take(careers);
                redraw((n) => n + 1);
              }}
              back={() => setPage('start')}
            />
          )}
          {page === 'controls' && (
            <Controls
              settings={settings}
              change={change}
              back={() => setPage('start')}
              measure={() => void game.current?.bench()}
            />
          )}
        </main>
      )}
      {phase === 'bench' && (
        <BenchPanel
          report={game.current?.report ?? null}
          progress={game.current?.progress ?? ''}
          back={() => game.current?.leave()}
        />
      )}
      {phase === 'paused' && (
        <main className="panel">
          <h2>{online ? t('The battle goes on') : t('Paused')}</h2>
          {online && <p>{t('Your aircraft flies straight on. After a while a bot takes over.')}</p>}
          {online && line && <WayBack line={line} />}
          <button onClick={() => game.current?.resume()}>
            {online ? t('Take the controls') : t('Continue')}
          </button>
          {game.current?.session?.story?.outcome === 'won' && (!online || online.flying) && (
            <button onClick={() => game.current?.goHome()}>{t('Finish the mission')}</button>
          )}
          {!online && !game.current?.kept && (
            <button onClick={() => go((g) => g.again())}>{t('Start again')}</button>
          )}
          {online && line && <EndForAll line={line} />}
          {online && line?.room && line.room.founder === line.id && (
            <Members line={line} room={line.room} />
          )}
          <button className="quiet" onClick={() => game.current?.leave()}>
            {online ? t('Leave the battle') : t('Leave the flight')}
          </button>
        </main>
      )}
      {phase === 'waiting' && online && <NextFlight game={game.current!} online={online} />}
      {phase === 'over' && game.current?.outcome && (
        <Debriefing
          outcome={game.current.outcome}
          news={book.news}
          again={() => go((g) => g.again())}
          next={() => {
            setPage(game.current?.outcome?.career ? 'career' : 'missions');
            game.current?.leave();
          }}
          leave={() => {
            setPage('start');
            game.current?.leave();
          }}
        />
      )}
    </div>
  );
}
