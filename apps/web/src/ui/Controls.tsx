import type { Settings } from '../game/settings.ts';
import { t } from '../i18n.ts';
import { Choice } from './Choice.tsx';
import { ACTION_NAMES, BINDINGS, keyLabel, type Action } from '../input/keys.ts';

export function Controls(p: {
  settings: Settings;
  change(next: Partial<Settings>): void;
  back(): void;
  measure(): void;
}) {
  const { settings: s, change } = p;
  return (
    <>
      <h2>{t('Controls')}</h2>
      <p>
        {t(
          'Point the ring with the mouse: the pilot flies the nose to it. Left button fires, right button looks closer, the wheel sets the throttle, and pressing it drops a bomb or launches a missile.',
        )}
      </p>
      <table>
        <tbody>
          {(Object.keys(BINDINGS) as Action[]).map((a) => (
            <tr key={a}>
              <th scope="row">{t(ACTION_NAMES[a])}</th>
              <td>{[...new Set(BINDINGS[a].map(keyLabel))].join('  ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {t(
          'Controller: left stick flies, right stick looks around, RT fires, A drops a bomb or launches a missile, B moves the flaps or, in a jet, changes the missile, LT looks closer, LB and RB move the rudder, d-pad up and down sets the throttle, left moves the wheels, right brakes or opens the dive brakes, X gives emergency power, Y changes the view, pressing the left stick throws decoys, pressing the right one looks at the target. Start pauses, Back starts the flight again.',
        )}
      </p>
      <Choice
        label={t('Picture quality')}
        value={s.quality}
        options={[
          ['phone', t('Phone|quality')],
          ['low', t('Low')],
          ['medium', t('Medium')],
          ['high', t('High')],
          ['ultra', t('Ultra')],
        ]}
        change={(quality) => change({ quality })}
      />
      <label>
        {t('Volume')}
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={s.volume}
          onChange={(e) => change({ volume: Number(e.target.value) })}
        />
      </label>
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
          ['showMarks', t('Mark other aircraft')],
          ['showLead', t('Show where to aim')],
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
      <button className="quiet" onClick={p.measure}>
        {t('Measure how fast the picture is (about one minute)')}
      </button>
      <button onClick={p.back}>{t('Back')}</button>
    </>
  );
}
