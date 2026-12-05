import type { WeekDay } from '../data/spc';
import { weekday } from '../lib/format';

interface Props {
  week: WeekDay[] | undefined;
  selected: number;
  onSelect: (day: number) => void;
  now: Date;
  timeZone?: string;
  /** "home", or the short name of another place being looked at */
  where: string;
}

function dayName(d: WeekDay, now: Date, timeZone?: string) {
  if (Number.isNaN(d.valid.getTime())) return `Day ${d.day}`;
  const name = weekday(d.valid, timeZone);
  return name === weekday(now, timeZone) && d.day === 1 ? 'Today' : name;
}

function riskText(d: WeekDay) {
  if (d.day <= 3) {
    if (!d.category) return { short: '–', long: 'no thunderstorms' };
    return d.category.code === 'TSTM'
      ? { short: 'T', long: 'thunderstorms' }
      : { short: d.category.short, long: `${d.category.name.toLowerCase()} risk, level ${d.category.level}` };
  }
  return d.percent ? { short: `${d.percent}%`, long: `${d.percent}% severe` } : { short: '–', long: 'below 15% severe' };
}

/** The week at a glance: one button per SPC outlook day, showing home's risk in SPC colors. */
export function DayStrip({ week, selected, onSelect, now, timeZone, where }: Props) {
  const days: WeekDay[] =
    week ?? [1, 2, 3, 4, 5, 6, 7, 8].map((day) => ({ day, valid: new Date(NaN) }));
  return (
    <div className="days" role="group" aria-label={`Outlook day, with the risk at ${where}`}>
      {days.map((d) => {
        const risk = riskText(d);
        return (
          <button
            key={d.day}
            className="days__day"
            aria-pressed={d.day === selected}
            onClick={() => onSelect(d.day)}
            aria-label={`${dayName(d, now, timeZone)}, ${where}: ${week ? risk.long : 'loading'}`}
          >
            <span className="days__name">{dayName(d, now, timeZone)}</span>
            <span className={`days__risk${d.fill ? ' days__risk--lit' : ''}`} style={d.fill ? { background: d.fill } : undefined}>
              {week ? risk.short : ''}
            </span>
          </button>
        );
      })}
    </div>
  );
}
