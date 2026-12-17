// Open-Meteo (free for non-commercial use, no key, CORS ok). Two calls:
//   models: six weather models side by side, for the comparison
//   best:   Open-Meteo's own blend, for everyday details (UV, sunrise, 15-minute rain)
import { getJson } from '../http';
import { fromWmo } from './conditions';
import { daysFromHours, localDate } from './days';
import { emptyHour, type CurrentWx, type HourWx, type MinuteWx, type SourceForecast, type SourceId } from './types';

const API = 'https://api.open-meteo.com/v1/forecast';

/**
 * Open-Meteo model id → source. Pure models only: `gfs_seamless` starts with HRRR's
 * numbers, so GFS is `gfs_global`, or HRRR would be counted twice.
 */
export const OPEN_METEO_MODELS = {
  ecmwf_ifs: 'ecmwf',
  gfs_global: 'gfs',
  icon_global: 'icon',
  gem_seamless: 'gem',
  ncep_hrrr_conus: 'hrrr',
  ncep_nbm_conus: 'nbm',
} as const satisfies Record<string, SourceId>;

const MODEL_HOURLY = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation_probability',
  'precipitation',
  'snowfall',
  'weather_code',
  'wind_speed_10m',
  'wind_gusts_10m',
  'wind_direction_10m',
  'cloud_cover',
  'is_day',
];
const BEST_HOURLY = [...MODEL_HOURLY, 'dew_point_2m', 'relative_humidity_2m', 'uv_index'];
const BEST_CURRENT = [
  'temperature_2m',
  'apparent_temperature',
  'relative_humidity_2m',
  'dew_point_2m',
  'weather_code',
  'is_day',
  'wind_speed_10m',
  'wind_gusts_10m',
  'wind_direction_10m',
  'pressure_msl',
  'visibility',
  'uv_index',
];
const BEST_DAILY = ['sunrise', 'sunset', 'uv_index_max'];

const at = (lat: number, lon: number) => `latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}`;
// unix times, so days are counted in the place's time zone even across a DST change
const COMMON = 'timezone=auto&timeformat=unixtime';

export const modelsUrl = (lat: number, lon: number) =>
  `${API}?${at(lat, lon)}&models=${Object.keys(OPEN_METEO_MODELS).join(',')}&hourly=${MODEL_HOURLY.join(',')}&forecast_days=10&${COMMON}`;

export const bestUrl = (lat: number, lon: number) =>
  `${API}?${at(lat, lon)}&current=${BEST_CURRENT.join(',')}&hourly=${BEST_HOURLY.join(',')}&daily=${BEST_DAILY.join(',')}` +
  `&minutely_15=precipitation&forecast_minutely_15=16&forecast_days=16&${COMMON}`;

type Columns = Record<string, (number | null)[]>;

interface OpenMeteoJson {
  timezone: string;
  current?: Record<string, number | null>;
  hourly?: Columns;
  daily?: Columns;
  minutely_15?: Columns;
}

/** Hours from a block of columns; `model` picks the suffixed columns of a multi-model call. */
function hoursOf(hourly: Columns | undefined, model?: string): HourWx[] {
  if (!hourly) return [];
  const col = (name: string) => hourly[model ? `${name}_${model}` : name] ?? [];
  const [temp, feels, chance, rain, snow, code, wind, gust, dir, cloud, isDay, dew, rh, uv] = [
    'temperature_2m',
    'apparent_temperature',
    'precipitation_probability',
    'precipitation',
    'snowfall',
    'weather_code',
    'wind_speed_10m',
    'wind_gusts_10m',
    'wind_direction_10m',
    'cloud_cover',
    'is_day',
    'dew_point_2m',
    'relative_humidity_2m',
    'uv_index',
  ].map(col);
  return (hourly.time ?? [])
    .map((t, i) => {
      const h = emptyHour(new Date(t! * 1000));
      h.tempC = temp[i] ?? null;
      h.feelsLikeC = feels[i] ?? null;
      h.dewpointC = dew[i] ?? null;
      h.humidity = rh[i] ?? null;
      h.precipChance = chance[i] ?? null;
      h.precipMm = rain[i] ?? null;
      h.snowCm = snow[i] ?? null;
      h.windKmh = wind[i] ?? null;
      h.gustKmh = gust[i] ?? null;
      h.windDir = dir[i] ?? null;
      h.cloudCover = cloud[i] ?? null;
      h.uvIndex = uv[i] ?? null;
      h.condition = fromWmo(code[i]);
      h.isDay = isDay[i] == null ? null : isDay[i] === 1;
      return h;
    })
    // past the end of a model's run its columns are empty
    .filter((h) => h.tempC != null);
}

export function parseModels(json: OpenMeteoJson, fetched: Date): SourceForecast[] {
  const timeZone = json.timezone;
  return Object.entries(OPEN_METEO_MODELS)
    .map(([model, source]): SourceForecast => {
      const hourly = hoursOf(json.hourly, model);
      // Open-Meteo fills HRRR's rain chance from NBM, so it isn't HRRR's own
      if (source === 'hrrr') for (const h of hourly) h.precipChance = null;
      return {
        source,
        issued: null,
        fetched,
        timeZone,
        current: null,
        hourly,
        daily: daysFromHours(hourly, timeZone),
        minutely: [],
      };
    })
    .filter((s) => s.hourly.length > 0);
}

function currentOf(c: Record<string, number | null> | undefined): CurrentWx | null {
  if (!c?.time) return null;
  const v = (k: string) => c[k] ?? null;
  const visibility = v('visibility');
  const isDay = v('is_day');
  return {
    time: new Date(c.time * 1000),
    tempC: v('temperature_2m'),
    feelsLikeC: v('apparent_temperature'),
    dewpointC: v('dew_point_2m'),
    humidity: v('relative_humidity_2m'),
    windKmh: v('wind_speed_10m'),
    gustKmh: v('wind_gusts_10m'),
    windDir: v('wind_direction_10m'),
    pressureHpa: v('pressure_msl'),
    visibilityKm: visibility == null ? null : visibility / 1000,
    uvIndex: v('uv_index'),
    condition: fromWmo(v('weather_code')),
    isDay: isDay == null ? null : isDay === 1,
  };
}

export function parseBest(json: OpenMeteoJson, fetched: Date): SourceForecast {
  const timeZone = json.timezone;
  const hourly = hoursOf(json.hourly);
  const daily = daysFromHours(hourly, timeZone);

  const d = json.daily;
  if (d?.time) {
    const byDate = new Map(daily.map((day) => [day.date, day]));
    d.time.forEach((t, i) => {
      const day = byDate.get(localDate(new Date(t! * 1000), timeZone));
      if (!day) return;
      const sunrise = d.sunrise?.[i];
      const sunset = d.sunset?.[i];
      if (sunrise != null) day.sunrise = new Date(sunrise * 1000);
      if (sunset != null) day.sunset = new Date(sunset * 1000);
      day.uvIndex = d.uv_index_max?.[i] ?? day.uvIndex;
    });
  }

  const m = json.minutely_15;
  const minutely: MinuteWx[] = (m?.time ?? []).map((t, i) => {
    const mm = m?.precipitation?.[i];
    // millimetres in 15 minutes → millimetres per hour
    return { time: new Date(t! * 1000), precipMmH: mm == null ? null : mm * 4, precipChance: null };
  });

  return { source: 'openmeteo', issued: null, fetched, timeZone, current: currentOf(json.current), hourly, daily, minutely };
}

export async function getOpenMeteoModels(lat: number, lon: number): Promise<SourceForecast[]> {
  return parseModels(await getJson<OpenMeteoJson>(modelsUrl(lat, lon)), new Date());
}

export async function getOpenMeteo(lat: number, lon: number): Promise<SourceForecast> {
  return parseBest(await getJson<OpenMeteoJson>(bestUrl(lat, lon)), new Date());
}
