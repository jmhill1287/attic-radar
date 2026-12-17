// The everyday forecast on the Now screen: NWS's forecast where it has one (a forecaster
// checked it), filled in from Open-Meteo's blend for UV, sunrise and sunset, anything NWS
// leaves empty, and days 8–10. Also the one-line summary and the next-hour rain chart.
import { isPrecipitating, type Condition } from './conditions';
import { forecastDate, localParts } from './days';
import type { DayWx, HourWx, MinuteWx, SourceForecast } from './types';

export interface EverydayDay extends DayWx {
  /** where the day's forecast came from; Open-Meteo past NWS's 7 days */
  source: 'nws' | 'openmeteo';
}

export interface Everyday {
  timeZone: string;
  /** every forecast hour, NWS's first and then Open-Meteo's */
  hours: HourWx[];
  /** up to 10 days, starting today */
  days: EverydayDay[];
}

const DAYS = 10;

/** Copy every empty field of `into` that `from` has. */
function fill<T extends object>(into: T, from: Partial<T> | undefined): T {
  if (!from) return into;
  for (const k of Object.keys(into) as (keyof T)[]) if (into[k] == null && from[k] != null) into[k] = from[k] as T[keyof T];
  return into;
}

export function everyday(nws: SourceForecast | null, best: SourceForecast | null): Everyday | null {
  const timeZone = nws?.timeZone ?? best?.timeZone;
  if (!timeZone) return null;

  const bestHours = new Map((best?.hourly ?? []).map((h) => [h.time.getTime(), h]));
  const hours = (nws?.hourly ?? []).map((h) => fill({ ...h }, bestHours.get(h.time.getTime())));
  const lastNws = hours.length ? hours[hours.length - 1].time.getTime() : -Infinity;
  for (const h of best?.hourly ?? []) if (h.time.getTime() > lastNws) hours.push(h);

  const bestDays = new Map((best?.daily ?? []).map((d) => [d.date, d]));
  const days: EverydayDay[] = (nws?.daily ?? [])
    .filter((d) => d.hiC != null || d.loC != null)
    .map((d): EverydayDay => fill<EverydayDay>({ ...d, source: 'nws' }, bestDays.get(d.date)));
  const first = days[0]?.date ?? best?.daily[0]?.date;
  const last = days.length ? days[days.length - 1].date : '';
  for (const d of best?.daily ?? []) {
    if (days.length >= DAYS) break;
    if (first && d.date >= first && d.date > last) days.push({ ...d, source: 'openmeteo' });
  }
  return { timeZone, hours, days: days.slice(0, DAYS) };
}

/** Hours from the one now under way. */
export function hoursFrom(hours: HourWx[], now: Date, count: number) {
  const start = now.getTime() - 3_600_000;
  return hours.filter((h) => h.time.getTime() > start).slice(0, count);
}

/** A day's hours, 7 AM to 7 AM, the same span as its rain chance and totals. */
export function hoursOfDay(hours: HourWx[], date: string, timeZone: string) {
  return hours.filter((h) => forecastDate(h.time, timeZone) === date);
}

// ── words ─────────────────────────────────────────────────────────────────

/** What's falling, as a sentence starts: "Rain", "Snow", "Storms". */
export function precipWord(c: Condition | null) {
  switch (c) {
    case 'thunderstorms':
      return 'Storms';
    case 'snow':
    case 'heavy-snow':
      return 'Snow';
    case 'mix':
      return 'A wintry mix';
    case 'drizzle':
      return 'Drizzle';
    default:
      return 'Rain';
  }
}

function hourWord(at: Date, now: Date, timeZone: string) {
  const time = at.toLocaleTimeString('en-US', { hour: 'numeric', timeZone });
  const today = localParts(now, timeZone).date;
  const { date, hour } = localParts(at, timeZone);
  if (date === today) return time;
  // after midnight but before sunrise still reads as tonight
  if (hour < 6 && localParts(new Date(now.getTime() + 86_400_000), timeZone).date === date) return `${time} tonight`;
  return `${time} tomorrow`;
}

// NWS's words for a chance of precipitation: 30–50% "chance", 60% and up "likely"
const LIKELY = 60;
const CHANCE = 30;

/**
 * One or two sentences for the next 24 hours: when rain or snow starts or stops, and whether
 * tomorrow is much warmer or colder. "Rain likely after 3 PM. Colder tomorrow."
 */
export function summaryLine(e: Everyday, now: Date): string | null {
  const next = hoursFrom(e.hours, now, 24);
  if (!next.length) return null;
  const sentences: string[] = [];
  const chance = (h: HourWx) => h.precipChance ?? 0;
  const wet = (h: HourWx, min: number) => chance(h) >= min && (h.condition == null || isPrecipitating(h.condition));

  const nowHour = next[0];
  if (wet(nowHour, LIKELY)) {
    const stop = next.findIndex((h) => chance(h) < CHANCE);
    const what = precipWord(nowHour.condition);
    sentences.push(stop === -1 ? `${what} for the next 24 hours.` : `${what} until ${hourWord(next[stop].time, now, e.timeZone)}.`);
  } else {
    const likely = next.find((h) => wet(h, LIKELY));
    const possible = next.find((h) => wet(h, CHANCE));
    if (likely) sentences.push(`${precipWord(likely.condition)} likely after ${hourWord(likely.time, now, e.timeZone)}.`);
    else if (possible) sentences.push(`A chance of ${precipWord(possible.condition).toLowerCase()} after ${hourWord(possible.time, now, e.timeZone)}.`);
    else if (next.length >= 12) sentences.push(`Dry for the next ${next.length >= 24 ? 24 : next.length} hours.`);
  }

  const [today, tomorrow] = e.days;
  if (today?.hiC != null && tomorrow?.hiC != null) {
    const diffF = ((tomorrow.hiC - today.hiC) * 9) / 5;
    if (diffF >= 15) sentences.push('Much warmer tomorrow.');
    else if (diffF >= 8) sentences.push('Warmer tomorrow.');
    else if (diffF <= -15) sentences.push('Much colder tomorrow.');
    else if (diffF <= -8) sentences.push('Colder tomorrow.');
  }
  return sentences.length ? sentences.join(' ') : null;
}

// ── the next hour or two ──────────────────────────────────────────────────

export type Intensity = 'light' | 'moderate' | 'heavy';

/** NWS rain-rate words: light under 2.5 mm/h (0.10 in/h), heavy from 7.6 mm/h (0.30 in/h). */
export const RATE = { moderate: 2.5, heavy: 7.6 };
export function intensity(mmH: number): Intensity {
  return mmH >= RATE.heavy ? 'heavy' : mmH >= RATE.moderate ? 'moderate' : 'light';
}

export interface NextHour {
  source: 'pirate' | 'openmeteo';
  fetched: Date;
  /** minutes between points */
  step: number;
  points: MinuteWx[];
  /** "Rain starting in about 25 min" */
  headline: string;
}

const WET_MMH = 0.1;
const isWet = (m: MinuteWx) => (m.precipMmH ?? 0) >= WET_MMH && (m.precipChance == null || m.precipChance >= CHANCE);

function minutesWord(ms: number) {
  const min = Math.round(ms / 60_000 / 5) * 5;
  if (min < 5) return 'in a few minutes';
  if (min < 60) return `in about ${min} min`;
  const hr = Math.round(min / 30) / 2;
  return `in about ${hr === 1 ? '1 hour' : `${hr} hours`}`;
}

function nextFrom(source: NextHour['source'], f: SourceForecast, now: Date, spanMin: number, hours: HourWx[]): NextHour | null {
  const step = source === 'pirate' ? 1 : 15;
  const t0 = now.getTime() - step * 60_000;
  const points = f.minutely.filter((m) => m.time.getTime() > t0 && m.time.getTime() <= now.getTime() + spanMin * 60_000);
  if (points.length < 2) return null;
  const firstWet = points.findIndex(isWet);
  if (firstWet === -1) return null;

  // the hour's forecast says rain or snow; minute data only gives an amount
  const at = points[firstWet].time.getTime();
  const hour = hours.find((h) => h.time.getTime() <= at && at < h.time.getTime() + 3_600_000);
  const what = precipWord(hour?.condition ?? null);
  const span = spanMin === 60 ? 'the next hour' : `the next ${spanMin / 60} hours`;

  let headline: string;
  if (firstWet === 0) {
    const stop = points.findIndex((m) => !isWet(m));
    headline = stop === -1 ? `${what} for ${span}` : `${what} stopping ${minutesWord(points[stop].time.getTime() - now.getTime())}`;
  } else {
    headline = `${what} starting ${minutesWord(at - now.getTime())}`;
  }
  return { source, fetched: f.fetched, step, points, headline };
}

/**
 * The next-hour chart, only when rain or snow is due within 2 hours: Pirate Weather's
 * minute-by-minute hour when it has rain in it, otherwise Open-Meteo's 15-minute steps.
 */
export function nextHour(pirate: SourceForecast | null, best: SourceForecast | null, hours: HourWx[], now: Date): NextHour | null {
  return (pirate && nextFrom('pirate', pirate, now, 60, hours)) ?? (best && nextFrom('openmeteo', best, now, 120, hours)) ?? null;
}

/** Rain and snow totals over the next `count` hours. */
export function totals(hours: HourWx[], now: Date, count = 24) {
  const next = hoursFrom(hours, now, count);
  const sum = (pick: (h: HourWx) => number | null) => {
    const xs = next.map(pick).filter((v): v is number => v != null);
    return xs.length ? xs.reduce((a, b) => a + b, 0) : null;
  };
  return { precipMm: sum((h) => h.precipMm), snowCm: sum((h) => h.snowCm) };
}
