import type { Settings } from '../game/settings.ts';
import { ICONS } from '../hud/icons.ts';
import { BUTTON_NAMES } from '../hud/touch-names.ts';
import { t } from '../i18n.ts';
import { Choice } from './Choice.tsx';
import { Switches } from './Switches.tsx';

/** How fingers fly: the signs on the buttons and what the player can choose. */
export function TouchHelp(p: { settings: Settings; change(next: Partial<Settings>): void }) {
  const { settings: s, change } = p;
  return (
    <>
      <p>
        {t(
          'The left thumb steers anywhere on the left half of the display. The right one holds the trigger and aims as well when it moves there. Drag the lever at the edge to set the throttle; past its end lies emergency power, or the afterburner. Drag over the free part on the right to look around. On the ground the closed throttle brakes.',
        )}
      </p>
      <Choice
        label={t('The left thumb')}
        value={s.touchSteering}
        options={[
          ['drag', t('Moves the aim')],
          ['stick', t('Holds a stick')],
        ]}
        change={(touchSteering) => change({ touchSteering })}
      />
      <label>
        {t('Finger speed')}
        <input
          type="range"
          min={0.2}
          max={3}
          step={0.1}
          value={s.touchSpeed}
          onChange={(e) => change({ touchSpeed: Number(e.target.value) })}
        />
      </label>
      <Choice
        label={t('The aim stays with its target')}
        value={s.touchHelp}
        options={[
          ['off', t('No')],
          ['light', t('A little')],
          ['strong', t('Firmly')],
        ]}
        change={(touchHelp) => change({ touchHelp })}
      />
      <p>
        {t(
          'Against other players it never holds more than a little: that makes a thumb as good as a mouse.',
        )}
      </p>
      <Switches
        settings={s}
        change={change}
        list={[
          ['autoFire', t('Fire by itself when the nose points at the target')],
          ['invertTouch', t('Swap up and down')],
        ]}
      />
      <table className="signs">
        <tbody>
          {(Object.keys(BUTTON_NAMES) as (keyof typeof BUTTON_NAMES)[]).map((b) => (
            <tr key={b}>
              <td>
                {b === 'fast' ? (
                  '4×'
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d={ICONS[b]} />
                  </svg>
                )}
              </td>
              <th scope="row">{t(BUTTON_NAMES[b])}</th>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
