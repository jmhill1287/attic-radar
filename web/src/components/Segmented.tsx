interface Props<T extends string> {
  legend: string;
  /** hide the legend visually when the options speak for themselves */
  hideLegend?: boolean;
  name: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}

/** A row of mutually exclusive options (radio buttons styled as one control). */
export function Segmented<T extends string>({ legend, hideLegend, name, value, options, onChange }: Props<T>) {
  return (
    <fieldset className="choice">
      <legend className={hideLegend ? 'sr-only' : 'choice__legend'}>{legend}</legend>
      <div className="choice__options">
        {options.map(([v, label]) => (
          <label key={v} className="choice__option">
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
