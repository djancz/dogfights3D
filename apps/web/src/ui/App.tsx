import { useEffect, useRef, useState } from 'react';
import { Game, type Phase } from '../game/game.ts';
import { DEFAULT_BATTLE, type QuickBattle } from '../game/quick-battle.ts';
import { loadSettings, saveSettings, type Settings } from '../game/settings.ts';
import { getLang, LANG_LABELS, LANGS, setLang, t } from '../i18n.ts';
import { BenchPanel } from './Bench.tsx';
import { BattlePage, FreeFlightPage } from './Battle.tsx';
import { Controls } from './Controls.tsx';
import { Debriefing } from './Debriefing.tsx';

type Page = 'start' | 'battle' | 'free' | 'controls';

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [battle, setBattle] = useState<QuickBattle>(DEFAULT_BATTLE);
  const [page, setPage] = useState<Page>('start');
  const [, redraw] = useState(0);

  useEffect(() => {
    if (game.current) return;
    const g = new Game(host.current!, picture.current!, overlay.current!, loadSettings());
    g.onPhase = (next) => {
      setPhase(next);
      redraw((n) => n + 1);
    };
    game.current = g;
    // `?test` gives tests a handle and stops the clock, `?test=live` leaves it running.
    const test = new URLSearchParams(location.search).get('test');
    if (test !== null && test !== 'live') g.hold();
    if (import.meta.env.DEV || test !== null) (window as unknown as { __df3d: Game }).__df3d = g;
  }, []);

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
      {phase === 'loading' && <p className="notice">{t('Loading the Strait of Dover…')}</p>}
      {phase === 'failed' && (
        <main className="panel">
          <h2>{t('The map could not be loaded')}</h2>
          <p>{t('Check the connection and try again.')}</p>
          <button onClick={() => void game.current?.load()}>{t('Try again')}</button>
        </main>
      )}
      {phase === 'menu' && (
        <main className="panel">
          <h1>Dogfights 3D</h1>
          {page === 'start' && (
            <nav>
              <button onClick={() => setPage('battle')}>{t('Quick battle')}</button>
              <button onClick={() => setPage('free')}>{t('Free flight')}</button>
              <button onClick={() => setPage('controls')}>{t('Controls and help')}</button>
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
              start={(id, parked, bombs) => go((g) => g.freeFlight(id, parked, bombs))}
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
          <h2>{t('Paused')}</h2>
          <button onClick={() => game.current?.resume()}>{t('Continue')}</button>
          <button onClick={() => go((g) => g.again())}>{t('Start again')}</button>
          <button className="quiet" onClick={() => game.current?.leave()}>
            {t('Leave the flight')}
          </button>
        </main>
      )}
      {phase === 'over' && game.current?.outcome && (
        <Debriefing
          outcome={game.current.outcome}
          again={() => go((g) => g.again())}
          leave={() => game.current?.leave()}
        />
      )}
    </div>
  );
}
