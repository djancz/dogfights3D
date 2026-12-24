/** A row of options of which one is chosen. */
export function Choice<T extends string | number>(p: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  change(value: T): void;
}) {
  return (
    <fieldset className="choice">
      <legend>{p.label}</legend>
      <div>
        {p.options.map(([value, name]) => (
          <label key={value} className={value === p.value ? 'chosen' : ''}>
            <input
              type="radio"
              name={p.label}
              checked={value === p.value}
              onChange={() => p.change(value)}
            />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
