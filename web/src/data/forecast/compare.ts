// What the comparison screens show: today's and tomorrow's middle value and spread, how
// much the sources agree, each source's row for a day, and their hourly temperatures.
import { cToUnit } from '../../lib/format';
import type { TempUnit } from '../../lib/settings';
import type { Consensus, Spread } from './consensus';
import { addDays, forecastDate, localDate } from './days';
import { SOURCES } from './sources';
import type { DayWx, SourceForecast, SourceId } from './types';

const HOUR = 3_600_000;

/**
 * Today's rain chance and amounts from the hours still ahead. A day's chance covers 7 AM to
 * 7 AM, so by noon a rainy morning would still read 100% for a dry afternoon; for today only
 * what's left of the day is worth comparing. Other days are unchanged.
 */
export function withRestOfToday(forecasts: SourceForecast[], now: Date): SourceForecast[] {
  const from = Math.floor(now.getTime() / HOUR) * HOUR;
  return forecasts.map((f) => {
    const today = localDate(now, f.timeZone);
    const hours = f.hourly.filter((h) => h.time.getTime() >= from && forecastDate(h.time, f.timeZone) === today);
    if (!hours.length) return f;
    const vals = (k: 'precipChance' | 'precipMm' | 'snowCm') => hours.map((h) => h[k]).filter((v): v is number => v != null);
    const chances = vals('precipChance');
    const mm = vals('precipMm');
    const snow = vals('snowCm');
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    return {
      ...f,
      daily: f.daily.map((d) =>
        d.date !== today
          ? d
          : {
              ...d,
              precipChance: chances.length ? Math.max(...chances) : null,
              precipMm: mm.length ? sum(mm) : d.precipMm,
              snowCm: snow.length ? sum(snow) : d.snowCm,
            },
      ),
    };
  });
}

export interface DaySummary {
  date: string;
  /** "today" or "tomorrow", for sentences */
  word: 'today' | 'tomorrow';
  hi: Spread | null;
  lo: Spread | null;
  precipChance: Spread | null;
  /** how many sources gave this day */
  n: number;
}

/** Today and tomorrow at the place, by its calendar date. */
export function nextTwoDays(c: Consensus, now: Date, timeZone: string): DaySummary[] {
  const today = localDate(now, timeZone);
  return [
    { date: today, word: 'today' as const },
    { date: addDays(today, 1), word: 'tomorrow' as const },
  ].map(({ date, word }) => {
    const d = c.daily.find((x) => x.date === date);
    return { date, word, hi: d?.hi ?? null, lo: d?.lo ?? null, precipChance: d?.precipChance ?? null, n: d?.sources.length ?? 0 };
  });
}

/** degrees, in the person's unit, within which the sources count as agreeing (about 3 °C) */
const AGREE: Record<TempUnit, number> = { F: 5, C: 3 };

/**
 * One sentence on how far apart the sources are on the highs and lows:
 * "Sources agree within 3°." or "Sources disagree by 11° on tomorrow’s high: 52° to 63°."
 */
export function agreement(days: DaySummary[], unit: TempUnit): string {
  const t = (c: number) => Math.round(cToUnit(c, unit));
  let widest: { width: number; min: number; max: number; what: string; s: Spread } | null = null;
  for (const d of days) {
    for (const [s, what] of [
      [d.hi, `${d.word}’s high`],
      [d.lo, `${d.word === 'today' ? 'tonight' : 'tomorrow night'}’s low`],
    ] as const) {
      if (!s || s.n < 2) continue;
      const width = t(s.max) - t(s.min);
      if (!widest || width > widest.width) widest = { width, min: t(s.min), max: t(s.max), what, s };
    }
  }
  if (!widest) return 'Only one source has answered so far.';
  if (widest.width === 0) return 'Sources agree on the highs and lows.';
  if (widest.width <= AGREE[unit]) return `Sources agree within ${widest.width}° on the highs and lows.`;
  // naming the ends shows whether one forecast is off on its own
  const by = (id?: SourceId) => (id ? ` (${SOURCES[id].label})` : '');
  return `Sources disagree by ${widest.width}° on ${widest.what}: ${widest.min}°${by(widest.s.minFrom)} to ${widest.max}°${by(widest.s.maxFrom)}.`;
}

/** "10–40%", "20%" */
export function chanceRange(s: Spread | null): string | null {
  if (!s) return null;
  const lo = Math.round(s.min / 5) * 5;
  const hi = Math.round(s.max / 5) * 5;
  return lo === hi ? `${lo}%` : `${lo}–${hi}%`;
}

/** Sources in the order tables and charts list them: counted first, as in SOURCES. */
export function sourceOrder(a: SourceId, b: SourceId) {
  const ids = Object.keys(SOURCES) as SourceId[];
  const counted = (s: SourceId) => (SOURCES[s].vote === 'no' ? 1 : 0);
  return counted(a) - counted(b) || ids.indexOf(a) - ids.indexOf(b);
}

export interface DayRow {
  source: SourceId;
  day: DayWx | null;
  /** whether it counted toward the middle value for this day */
  counted: boolean;
}

/** Every shown source's forecast for one day; a source without that day gets an empty row. */
export function dayRows(forecasts: SourceForecast[], c: Consensus, date: string): DayRow[] {
  const voters = new Set(c.daily.find((d) => d.date === date)?.sources ?? []);
  return forecasts
    .map((f) => ({ source: f.source, day: f.daily.find((d) => d.date === date) ?? null, counted: voters.has(f.source) }))
    .sort((a, b) => sourceOrder(a.source, b.source));
}

/** The dates any shown source covers, from today on, up to `max` of them (the Now screen shows 10). */
export function comparedDates(forecasts: SourceForecast[], now: Date, timeZone: string, max = 10): string[] {
  const today = localDate(now, timeZone);
  const dates = new Set<string>();
  for (const f of forecasts) for (const d of f.daily) if (d.date >= today && (d.hiC != null || d.loC != null)) dates.add(d.date);
  return [...dates].sort().slice(0, max);
}

export interface Line {
  source: SourceId;
  points: { time: number; c: number }[];
}

/** Each source's hourly temperature from the hour under way, for `hours` hours. */
export function tempLines(forecasts: SourceForecast[], now: Date, hours = 48): Line[] {
  const from = now.getTime() - 3_600_000;
  const to = now.getTime() + hours * 3_600_000;
  return forecasts
    .map((f) => ({
      source: f.source,
      points: f.hourly
        .filter((h) => h.tempC != null && h.time.getTime() > from && h.time.getTime() <= to)
        .map((h) => ({ time: h.time.getTime(), c: h.tempC! })),
    }))
    .filter((l) => l.points.length > 1)
    .sort((a, b) => sourceOrder(a.source, b.source));
}
