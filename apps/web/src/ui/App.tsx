import { AIRCRAFT, AIRCRAFT_IDS, type AircraftId } from '@df3d/aircraft';
import { useEffect, useRef, useState } from 'react';
import { Game, type Phase } from '../game/game.ts';
import { loadSettings, saveSettings, type Settings } from '../game/settings.ts';
import { getLang, LANG_LABELS, LANGS, setLang, t } from '../i18n.ts';
import { ACTION_NAMES, BINDINGS, keyLabel, type Action } from '../input/keys.ts';

export function App() {
  const host = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game | null>(null);
  const [phase, setPhase] = useState<Phase>('menu');
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [page, setPage] = useState<'start' | 'controls'>('start');
  const [, redraw] = useState(0);

  useEffect(() => {
    if (game.current) return;
    const g = new Game(host.current!, picture.current!, overlay.current!, loadSettings());
    g.onPhase = setPhase;
    game.current = g;
    if (import.meta.env.DEV || new URLSearchParams(location.search).has('test'))
      (window as unknown as { __df3d: Game }).__df3d = g;
  }, []);

  const change = (next: Partial<Settings>): void => {
    const s = { ...settings, ...next };
    setSettings(s);
    saveSettings(s);
    if (game.current) game.current.settings = s;
  };
  const fly = (id: AircraftId): void => {
    game.current?.freeFlight(id);
    game.current?.grab();
  };

  return (
    <div ref={host} className="game">
      <canvas ref={picture} className="layer" />
      <canvas ref={overlay} className="layer" />
      {phase === 'menu' && (
        <main className="panel">
          <h1>Dogfights 3D</h1>
          {page === 'start' ? (
            <>
              <h2>{t('Free flight')}</h2>
              <div className="choices">
                {AIRCRAFT_IDS.map((id) => (
                  <button key={id} onClick={() => fly(id)}>
                    {AIRCRAFT[id].name}
                  </button>
                ))}
              </div>
              <button className="quiet" onClick={() => setPage('controls')}>
                {t('Controls')}
              </button>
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
            </>
          ) : (
            <Controls settings={settings} change={change} back={() => setPage('start')} />
          )}
        </main>
      )}
      {phase === 'paused' && (
        <main className="panel">
          <h2>{t('Paused')}</h2>
          <button onClick={() => game.current?.resume()}>{t('Continue')}</button>
          <button className="quiet" onClick={() => game.current?.leave()}>
            {t('Leave the flight')}
          </button>
        </main>
      )}
      {phase === 'lost' && (
        <main className="panel">
          <h2>{t('Aircraft lost')}</h2>
          <button onClick={() => fly(game.current!.player()!.plane.type)}>
            {t('Start again')}
          </button>
          <button className="quiet" onClick={() => game.current?.leave()}>
            {t('Main menu')}
          </button>
        </main>
      )}
    </div>
  );
}

function Controls(p: { settings: Settings; change(next: Partial<Settings>): void; back(): void }) {
  const { settings: s, change } = p;
  return (
    <>
      <h2>{t('Controls')}</h2>
      <p>
        {t(
          'Point the ring with the mouse: the pilot flies the nose to it. Left button fires, right button looks closer, the wheel sets the throttle.',
        )}
      </p>
      <table>
        <tbody>
          {(Object.keys(BINDINGS) as Action[]).map((a) => (
            <tr key={a}>
              <th scope="row">{t(ACTION_NAMES[a])}</th>
              <td>{BINDINGS[a].map(keyLabel).join('  ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {t(
          'Controller: left stick flies, right stick looks around, RT fires, LT looks closer, LB and RB move the rudder, d-pad sets the throttle, X gives emergency power.',
        )}
      </p>
      <label>
        {t('Mouse speed')}
        <input
          type="range"
          min={0.2}
          max={3}
          step={0.1}
          value={s.mouseSensitivity}
          onChange={(e) => change({ mouseSensitivity: Number(e.target.value) })}
        />
      </label>
      {(
        [
          ['invertMouse', t('Invert the mouse')],
          ['invertKeys', t('Invert the arrow keys')],
          ['invertPad', t('Invert the controller stick')],
        ] as const
      ).map(([key, label]) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={s[key]}
            onChange={(e) => change({ [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
      <label>
        <input
          type="checkbox"
          checked={s.flying === 'direct'}
          onChange={(e) => change({ flying: e.target.checked ? 'direct' : 'assisted' })}
        />
        {t('Fly without the instructor (the stick moves the control surfaces directly)')}
      </label>
      <button onClick={p.back}>{t('Back')}</button>
    </>
  );
}
