import { useChecklist } from '../lib/checklist';
import './checklist.css';

interface Props {
  /** which warning or day these ticks belong to */
  id: string;
  steps: string[];
  label: string;
}

export function Checklist({ id, steps, label }: Props) {
  const { done, toggle } = useChecklist(id);
  const count = steps.filter((s) => done.includes(s)).length;
  return (
    <div className="checklist">
      <ul aria-label={label}>
        {steps.map((step) => (
          <li key={step}>
            <label className="checklist__step">
              <input type="checkbox" checked={done.includes(step)} onChange={() => toggle(step)} />
              <span>{step}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className="fresh checklist__count" aria-live="polite">
        {count === steps.length ? 'All done' : `${count} of ${steps.length} done`}
      </p>
    </div>
  );
}
