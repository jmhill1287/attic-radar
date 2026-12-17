// Pirate Weather (Dark Sky-style), asked for by the home server with units=ca (°C, km/h,
// mm/h, cm), version=2 (rain, snow and ice amounts), extend=hourly (168 hours) and
// icon=pirate (the fuller icon list). Checked against a live response on 2026-12-17.
import { fromPirateIcon, summarize } from './conditions';
import { forecastDate, localDate } from './days';
import { emptyDay, emptyHour, type CurrentWx, type DayWx, type HourWx, type MinuteWx, type SourceForecast } from './types';

/** A Pirate Weather data point; every field is optional in practice. */
interface Point {
  time: number;
  icon?: string;
  summary?: string;
  precipIntensity?: number;
  precipProbability?: number;
  precipAccumulation?: number;
  liquidAccumulation?: number;
  snowAccumulation?: number;
  iceAccumulation?: number;
  temperature?: number;
  apparentTemperature?: number;
  dewPoint?: number;
  humidity?: number;
  pressure?: number;
  windSpeed?: number;
  windGust?: number;
  windBearing?: number;
  cloudCover?: number;
  uvIndex?: number;
  visibility?: number;
  temperatureHigh?: number;
  temperatureLow?: number;
  sunriseTime?: number;
  sunsetTime?: number;
}

export interface PirateJson {
  timezone: string;
  currently?: Point;
  minutely?: { data: Point[] };
  hourly?: { data: Point[] };
  daily?: { data: Point[] };
}

const n = (v: number | undefined) => (v == null || v === -999 ? null : v);
const pct = (v: number | undefined) => (n(v) == null ? null : Math.round(v! * 100));
const isDayIcon = (icon?: string) => (icon?.endsWith('-day') ? true : icon?.endsWith('-night') ? false : null);
const cmToMm = (v: number | undefined) => (n(v) == null ? null : v! * 10);

function hourOf(p: Point): HourWx {
  const h = emptyHour(new Date(p.time * 1000));
  h.tempC = n(p.temperature);
  h.feelsLikeC = n(p.apparentTemperature);
  h.dewpointC = n(p.dewPoint);
  h.humidity = pct(p.humidity);
  h.precipChance = pct(p.precipProbability);
  // An hour's rate in mm/h is its amount. The hourly liquidAccumulation (cm) is rounded to
  // 0.01 inch and lags the rate, though the day's total matches the rates added up.
  h.precipMm = n(p.precipIntensity) ?? cmToMm(p.liquidAccumulation);
  h.snowCm = n(p.snowAccumulation);
  h.iceMm = cmToMm(p.iceAccumulation);
  h.windKmh = n(p.windSpeed);
  h.gustKmh = n(p.windGust);
  h.windDir = n(p.windBearing);
  h.cloudCover = pct(p.cloudCover);
  h.uvIndex = n(p.uvIndex);
  h.condition = fromPirateIcon(p.icon);
  h.isDay = isDayIcon(p.icon);
  return h;
}

/**
 * The day's sky from its hours (7 AM to 7 AM), as for every other source, when Pirate
 * Weather gives most of them; otherwise its daily icon. The daily icon prefers wind to
 * light rain: a breezy day with a 64% chance of rain came back as "breezy".
 */
function daySkies(hours: HourWx[], timeZone: string) {
  const byDate = new Map<string, HourWx[]>();
  for (const h of hours) {
    const date = forecastDate(h.time, timeZone);
    byDate.set(date, [...(byDate.get(date) ?? []), h]);
  }
  const skies = new Map<string, ReturnType<typeof summarize>>();
  for (const [date, list] of byDate) if (list.length >= 18) skies.set(date, summarize(list.map((h) => h.condition)));
  return skies;
}

function dayOf(p: Point, timeZone: string, skies: Map<string, ReturnType<typeof summarize>>): DayWx {
  const d = emptyDay(localDate(new Date(p.time * 1000), timeZone));
  // temperatureHigh: 6 AM to 6 PM; temperatureLow: 6 PM to 6 AM the next morning
  d.hiC = n(p.temperatureHigh);
  d.loC = n(p.temperatureLow);
  d.precipChance = pct(p.precipProbability);
  d.precipMm = cmToMm(p.liquidAccumulation);
  d.snowCm = n(p.snowAccumulation);
  d.iceMm = cmToMm(p.iceAccumulation);
  d.windKmh = n(p.windSpeed);
  d.gustKmh = n(p.windGust);
  d.uvIndex = n(p.uvIndex);
  d.condition = skies.get(d.date) ?? fromPirateIcon(p.icon);
  d.sunrise = n(p.sunriseTime) == null ? null : new Date(p.sunriseTime! * 1000);
  d.sunset = n(p.sunsetTime) == null ? null : new Date(p.sunsetTime! * 1000);
  d.text = p.summary ?? null;
  return d;
}

function currentOf(p: Point | undefined): CurrentWx | null {
  if (!p) return null;
  return {
    time: new Date(p.time * 1000),
    tempC: n(p.temperature),
    feelsLikeC: n(p.apparentTemperature),
    dewpointC: n(p.dewPoint),
    humidity: pct(p.humidity),
    windKmh: n(p.windSpeed),
    gustKmh: n(p.windGust),
    windDir: n(p.windBearing),
    pressureHpa: n(p.pressure),
    visibilityKm: n(p.visibility),
    uvIndex: n(p.uvIndex),
    condition: fromPirateIcon(p.icon),
    isDay: isDayIcon(p.icon),
  };
}

/** Icons like "drizzle" and "breezy" don't say day or night; the sun times do. */
function fillDayNight(hours: HourWx[], days: Point[]) {
  if (!days.length) return;
  const from = days[0].time * 1000;
  const to = (days[days.length - 1].time + 86_400) * 1000;
  const daylight = days
    .filter((p) => n(p.sunriseTime) != null && n(p.sunsetTime) != null)
    .map((p) => [p.sunriseTime! * 1000, p.sunsetTime! * 1000]);
  for (const h of hours) {
    const t = h.time.getTime();
    if (h.isDay != null || t < from || t >= to) continue;
    h.isDay = daylight.some(([rise, set]) => t >= rise && t < set);
  }
}

export function fromPirate(json: PirateJson, fetched: Date): SourceForecast {
  const timeZone = json.timezone;
  const days = json.daily?.data ?? [];
  const hourly = (json.hourly?.data ?? []).map(hourOf);
  fillDayNight(hourly, days);
  const skies = daySkies(hourly, timeZone);
  return {
    source: 'pirate',
    issued: null,
    fetched,
    timeZone,
    current: currentOf(json.currently),
    hourly,
    daily: days.map((p) => dayOf(p, timeZone, skies)),
    minutely: (json.minutely?.data ?? []).map(
      (p): MinuteWx => ({ time: new Date(p.time * 1000), precipMmH: n(p.precipIntensity), precipChance: pct(p.precipProbability) }),
    ),
  };
}
