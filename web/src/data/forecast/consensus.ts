// What the forecasts say together: for each hour and day, the middle value (median) of the
// sources that vote, and how far apart they are. The median, not the mean, so one source
// that's way off moves the answer as little as possible.
import { majority, type Condition } from './conditions';
import { SHORT_RANGE_HOURS, SOURCES } from './sources';
import type { SourceForecast, SourceId } from './types';

export interface Spread {
  median: number;
  min: number;
  max: number;
  /** how many sources gave a value */
  n: number;
  /** which sources gave the lowest and highest values, where known */
  minFrom?: SourceId;
  maxFrom?: SourceId;
}

export interface HourConsensus {
  time: Date;
  temp: Spread | null;
  precipChance: Spread | null;
  precipMm: Spread | null;
  wind: Spread | null;
  condition: Condition | null;
  sources: SourceId[];
}

export interface DayConsensus {
  date: string;
  hi: Spread | null;
  lo: Spread | null;
  precipChance: Spread | null;
  precipMm: Spread | null;
  snowCm: Spread | null;
  condition: Condition | null;
  sources: SourceId[];
}

export interface Consensus {
  hourly: HourConsensus[];
  daily: DayConsensus[];
  /** sources that voted */
  sources: SourceId[];
  /** sources left out, and why */
  left: { source: SourceId; reason: 'not counted' | 'turned off' | 'too old' }[];
}

export function spread(values: (number | null | undefined)[]): Spread | null {
  const xs = values.filter((v): v is number => v != null && Number.isFinite(v)).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  const median = xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
  return { median, min: xs[0], max: xs[xs.length - 1], n: xs.length };
}

/** A spread that also says which source is at each end. */
export function spreadBy(values: { source: SourceId; v: number | null | undefined }[]): Spread | null {
  const s = spread(values.map((x) => x.v));
  if (!s) return null;
  const at = (target: number) => values.find((x) => x.v === target)?.source;
  return { ...s, minFrom: at(s.min), maxFrom: at(s.max) };
}

interface Options {
  /** sources turned off in Settings */
  off?: ReadonlySet<SourceId>;
  /** a source whose data is older than this drops out (default 6 hours) */
  maxAgeHours?: number;
}

export function consensus(forecasts: SourceForecast[], now: Date, { off, maxAgeHours = 6 }: Options = {}): Consensus {
  const left: Consensus['left'] = [];
  const voters = forecasts.filter((f) => {
    const vote = SOURCES[f.source].vote;
    if (vote === 'no') left.push({ source: f.source, reason: 'not counted' });
    else if (off?.has(f.source)) left.push({ source: f.source, reason: 'turned off' });
    else if (now.getTime() - f.fetched.getTime() > maxAgeHours * 3_600_000) left.push({ source: f.source, reason: 'too old' });
    else return true;
    return false;
  });

  // ── hours
  const hours = new Map<number, { source: SourceId; h: SourceForecast['hourly'][number] }[]>();
  for (const f of voters) {
    const short = SOURCES[f.source].vote === 'short';
    const until = f.fetched.getTime() + SHORT_RANGE_HOURS * 3_600_000;
    for (const h of f.hourly) {
      const t = h.time.getTime();
      if (short && t > until) continue;
      const list = hours.get(t);
      if (list) list.push({ source: f.source, h });
      else hours.set(t, [{ source: f.source, h }]);
    }
  }
  const hourly = [...hours.entries()]
    .sort(([a], [b]) => a - b)
    .map(
      ([t, list]): HourConsensus => ({
        time: new Date(t),
        temp: spread(list.map((x) => x.h.tempC)),
        precipChance: spread(list.map((x) => x.h.precipChance)),
        precipMm: spread(list.map((x) => x.h.precipMm)),
        wind: spread(list.map((x) => x.h.windKmh)),
        condition: majority(list.map((x) => x.h.condition)),
        sources: list.map((x) => x.source),
      }),
    );

  // ── days (short-range sources don't cover whole days, so they sit these out)
  const days = new Map<string, { source: SourceId; d: SourceForecast['daily'][number] }[]>();
  for (const f of voters) {
    if (SOURCES[f.source].vote === 'short') continue;
    for (const d of f.daily) {
      const list = days.get(d.date);
      if (list) list.push({ source: f.source, d });
      else days.set(d.date, [{ source: f.source, d }]);
    }
  }
  const daily = [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([date, list]): DayConsensus => ({
        date,
        hi: spreadBy(list.map((x) => ({ source: x.source, v: x.d.hiC }))),
        lo: spreadBy(list.map((x) => ({ source: x.source, v: x.d.loC }))),
        precipChance: spread(list.map((x) => x.d.precipChance)),
        precipMm: spread(list.map((x) => x.d.precipMm)),
        snowCm: spread(list.map((x) => x.d.snowCm)),
        condition: majority(list.map((x) => x.d.condition)),
        sources: list.map((x) => x.source),
      }),
    );

  return { hourly, daily, sources: voters.map((f) => f.source), left };
}
