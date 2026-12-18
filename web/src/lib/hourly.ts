// What the hourly chart draws besides temperature: stretches of the same weather, where
// their icons fit, and night. Kept apart from the drawing so it can be tested.
import { conditionLabel, isPrecipitating, SEVERITY, type Condition } from '../data/forecast/conditions';
import type { HourWx } from '../data/forecast/types';

const HOUR = 3_600_000;

export interface Stretch {
  condition: Condition | null;
  isDay: boolean | null;
  /** first and last hour, as positions in the list */
  from: number;
  to: number;
}

/** The only conditions with a moon in their night icon; the rest look the same day and night. */
const HAS_MOON = new Set<Condition>(['clear', 'partly-cloudy']);

/** Neighboring hours with the same weather, joined. Sunset splits clear and partly cloudy only. */
export function stretches(hours: Pick<HourWx, 'condition' | 'isDay'>[]): Stretch[] {
  const out: Stretch[] = [];
  hours.forEach((h, i) => {
    const last = out[out.length - 1];
    const same =
      last &&
      last.condition === h.condition &&
      (!h.condition || !HAS_MOON.has(h.condition) || (last.isDay === false) === (h.isDay === false));
    if (same) last.to = i;
    else out.push({ condition: h.condition, isDay: h.isDay, from: i, to: i });
  });
  return out;
}

export interface StretchLabel {
  /** which stretch it names */
  at: number;
  /** left edge and width, in px */
  x: number;
  width: number;
  /** the condition in words, when the stretch is wide enough to hold them */
  text: string | null;
}

export const ICON = 20;
const GAP = 5;
/** a little over the average letter at 14 px, so words never spill past their stretch */
const LETTER = 7.4;

/**
 * An icon over the middle of each stretch, with its name where that fits. A one-hour stretch
 * is narrower than an icon, so when two would touch, rain and snow win, then the more serious
 * sky, then the longer stretch. The chart's readout still names every hour.
 */
export function stretchLabels(all: Stretch[], x: (i: number) => number, step: number, width: number): StretchLabel[] {
  const placed: StretchLabel[] = [];
  const free = (l: number, w: number) => placed.every((p) => l + w + GAP <= p.x || p.x + p.width + GAP <= l);
  const order = all
    .map((s, at) => ({ s, at, hours: s.to - s.from + 1 }))
    .filter((o) => o.s.condition)
    .sort((a, b) => {
      const wetA = isPrecipitating(a.s.condition);
      const wetB = isPrecipitating(b.s.condition);
      if (wetA !== wetB) return wetA ? -1 : 1;
      if (wetA) return SEVERITY[b.s.condition!] - SEVERITY[a.s.condition!] || b.hours - a.hours;
      return b.hours - a.hours;
    });
  for (const { s, at, hours } of order) {
    const middle = (x(s.from) + x(s.to)) / 2;
    const text = conditionLabel(s.condition!, s.isDay);
    const full = ICON + GAP + text.length * LETTER;
    const put = (w: number, t: string | null) => {
      const left = Math.max(0, Math.min(width - w, middle - w / 2));
      if (!free(left, w)) return false;
      placed.push({ at, x: left, width: w, text: t });
      return true;
    };
    if (full <= hours * step - GAP && put(full, text)) continue;
    put(ICON, null);
  }
  return placed.sort((a, b) => a.at - b.at);
}

export interface SunEvent {
  kind: 'sunrise' | 'sunset';
  at: Date;
}

export function sunEvents(days: { sunrise: Date | null; sunset: Date | null }[]): SunEvent[] {
  return days
    .flatMap((d) => [d.sunrise && { kind: 'sunrise' as const, at: d.sunrise }, d.sunset && { kind: 'sunset' as const, at: d.sunset }])
    .filter((e): e is SunEvent => !!e)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** The dark parts of a span, sunset to sunrise. `dark` says how it starts when no sun event is left in it. */
export function nights(events: SunEvent[], start: number, end: number, dark: boolean): [number, number][] {
  const inside = events.filter((e) => e.at.getTime() > start && e.at.getTime() < end);
  let since: number | null = (inside.length ? inside[0].kind === 'sunrise' : dark) ? start : null;
  const out: [number, number][] = [];
  for (const e of inside) {
    if (e.kind === 'sunset') since ??= e.at.getTime();
    else if (since != null) {
      out.push([since, e.at.getTime()]);
      since = null;
    }
  }
  if (since != null) out.push([since, end]);
  return out;
}

/** The sunrise or sunset inside an hour, if there is one. */
export const sunIn = (events: SunEvent[], hour: Date) =>
  events.find((e) => e.at.getTime() >= hour.getTime() && e.at.getTime() < hour.getTime() + HOUR);

/** What a chance of precipitation is a chance of: "rain", "snow", or both when it's near freezing and the sky doesn't say. */
export function chanceOf(h: Pick<HourWx, 'condition' | 'tempC'>) {
  switch (h.condition) {
    case 'thunderstorms':
      return 'storms';
    case 'snow':
    case 'heavy-snow':
      return 'snow';
    case 'mix':
      return 'wintry mix';
    case 'drizzle':
    case 'rain':
    case 'heavy-rain':
      return 'rain';
    default:
      return h.tempC != null && h.tempC <= 3 ? 'rain or snow' : 'rain';
  }
}
