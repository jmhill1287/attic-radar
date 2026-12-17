// Pirate Weather (Dark Sky-style), asked for by the home server with units=ca (°C, km/h,
// mm/h, cm), version=2 (rain, snow and ice amounts), extend=hourly (168 hours) and
// icon=pirate (the fuller icon list).
import { fromPirateIcon } from './conditions';
import { localDate } from './days';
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
  // amounts are in cm; an hour's intensity in mm/h is its amount when there's no amount
  h.precipMm = cmToMm(p.liquidAccumulation) ?? n(p.precipIntensity);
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

function dayOf(p: Point, timeZone: string): DayWx {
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
  d.condition = fromPirateIcon(p.icon);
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

export function fromPirate(json: PirateJson, fetched: Date): SourceForecast {
  const timeZone = json.timezone;
  return {
    source: 'pirate',
    issued: null,
    fetched,
    timeZone,
    current: currentOf(json.currently),
    hourly: (json.hourly?.data ?? []).map(hourOf),
    daily: (json.daily?.data ?? []).map((p) => dayOf(p, timeZone)),
    minutely: (json.minutely?.data ?? []).map(
      (p): MinuteWx => ({ time: new Date(p.time * 1000), precipMmH: n(p.precipIntensity), precipChance: pct(p.precipProbability) }),
    ),
  };
}
