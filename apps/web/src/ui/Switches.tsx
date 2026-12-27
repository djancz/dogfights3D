import type { Settings } from '../game/settings.ts';

type Switch = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];

/** Settings that are on or off. */
export function Switches(p: {
  settings: Settings;
  change(next: Partial<Settings>): void;
  list: readonly (readonly [Switch, string])[];
}) {
  return p.list.map(([key, label]) => (
    <label key={key}>
      <input
        type="checkbox"
        checked={p.settings[key]}
        onChange={(e) => p.change({ [key]: e.target.checked })}
      />
      {label}
    </label>
  ));
}
