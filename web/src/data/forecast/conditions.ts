// Every provider names the sky its own way: NWS icon codes, WMO weather codes (Open-Meteo),
// Pirate Weather icon names, Google condition types. They all map onto this one list.

export type Condition =
  | 'clear'
  | 'partly-cloudy'
  | 'mostly-cloudy'
  | 'cloudy'
  | 'haze'
  | 'smoke'
  | 'fog'
  | 'windy'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'heavy-rain'
  | 'mix'
  | 'heavy-snow'
  | 'thunderstorms';

/** How much a condition matters, low to high; used to break ties and pick a day's icon. */
export const SEVERITY: Record<Condition, number> = {
  clear: 0,
  'partly-cloudy': 1,
  'mostly-cloudy': 2,
  cloudy: 3,
  haze: 4,
  smoke: 4,
  fog: 5,
  windy: 5,
  drizzle: 6,
  rain: 7,
  snow: 8,
  'heavy-rain': 9,
  mix: 9,
  'heavy-snow': 10,
  thunderstorms: 11,
};

const PRECIPITATING = new Set<Condition>(['drizzle', 'rain', 'snow', 'heavy-rain', 'mix', 'heavy-snow', 'thunderstorms']);
export const isPrecipitating = (c: Condition | null) => c != null && PRECIPITATING.has(c);

const RAINY = new Set<Condition>(['drizzle', 'rain', 'heavy-rain']);
const SNOWY = new Set<Condition>(['snow', 'heavy-snow']);

/**
 * The more serious of two conditions, except that rain and snow together make a wintry mix
 * (heavy snow still reads as heavy snow). A 59° day of rain that turns to snow overnight
 * is a mix, not "Snow".
 */
export function wetter(a: Condition | null, b: Condition | null): Condition | null {
  if (!a) return b;
  if (!b) return a;
  if ((RAINY.has(a) && SNOWY.has(b)) || (SNOWY.has(a) && RAINY.has(b))) {
    return a === 'heavy-snow' || b === 'heavy-snow' ? 'heavy-snow' : 'mix';
  }
  return SEVERITY[b] > SEVERITY[a] ? b : a;
}

export function conditionLabel(c: Condition, isDay: boolean | null = true): string {
  switch (c) {
    case 'clear':
      return isDay === false ? 'Clear' : 'Sunny';
    case 'partly-cloudy':
      return 'Partly cloudy';
    case 'mostly-cloudy':
      return 'Mostly cloudy';
    case 'cloudy':
      return 'Cloudy';
    case 'haze':
      return 'Hazy';
    case 'smoke':
      return 'Smoke';
    case 'fog':
      return 'Fog';
    case 'windy':
      return 'Windy';
    case 'drizzle':
      return 'Drizzle';
    case 'rain':
      return 'Rain';
    case 'snow':
      return 'Snow';
    case 'heavy-rain':
      return 'Heavy rain';
    case 'mix':
      return 'Wintry mix';
    case 'heavy-snow':
      return 'Heavy snow';
    case 'thunderstorms':
      return 'Thunderstorms';
  }
}

/** The most common condition; a tie goes to the more serious one. */
export function majority(conditions: (Condition | null)[]): Condition | null {
  const counts = new Map<Condition, number>();
  for (const c of conditions) if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  let best: Condition | null = null;
  let bestCount = 0;
  for (const [c, n] of counts) {
    if (n > bestCount || (n === bestCount && best && SEVERITY[c] > SEVERITY[best])) {
      best = c;
      bestCount = n;
    }
  }
  return best;
}

/**
 * One condition for a day from its daytime and nighttime forecasts: the daytime one,
 * unless the night brings rain or snow, since days here run 7 AM to 7 AM. When both are
 * wet, the more serious wins, and rain with snow is a wintry mix.
 */
export function dayNightCondition(day: Condition | null, night: Condition | null): Condition | null {
  if (!day) return night;
  if (!night) return day;
  if (!isPrecipitating(night)) return day;
  return isPrecipitating(day) ? wetter(day, night) : night;
}

/**
 * One condition for a stretch of hours (a day): the most serious one that lasts at least
 * `minHours`, so three hours of storms beat a mostly sunny day; otherwise the most common.
 */
export function summarize(conditions: (Condition | null)[], minHours = 3): Condition | null {
  const counts = new Map<Condition, number>();
  for (const c of conditions) if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
  let serious: Condition | null = null;
  for (const [c, n] of counts) if (isPrecipitating(c) && n >= minHours) serious = wetter(serious, c);
  return serious ?? majority(conditions);
}

// ── WMO weather codes (Open-Meteo) ─────────────────────────────────────────

export function fromWmo(code: number | null | undefined): Condition | null {
  if (code == null) return null;
  if (code <= 1) return 'clear';
  if (code === 2) return 'partly-cloudy';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 51 && code <= 55) return 'drizzle';
  if (code === 56 || code === 57 || code === 66 || code === 67) return 'mix';
  if (code === 61 || code === 63 || code === 80 || code === 81) return 'rain';
  if (code === 65 || code === 82) return 'heavy-rain';
  if (code === 71 || code === 73 || code === 77 || code === 85) return 'snow';
  if (code === 75 || code === 86) return 'heavy-snow';
  if (code >= 95) return 'thunderstorms';
  return null;
}

// ── NWS icon URLs, e.g. https://api.weather.gov/icons/land/day/tsra_sct,40/rain,30?size=medium ──

const NWS_CODES: Record<string, Condition> = {
  skc: 'clear',
  few: 'clear',
  hot: 'clear',
  cold: 'clear',
  sct: 'partly-cloudy',
  bkn: 'mostly-cloudy',
  ovc: 'cloudy',
  wind_skc: 'windy',
  wind_few: 'windy',
  wind_sct: 'windy',
  wind_bkn: 'windy',
  wind_ovc: 'windy',
  fog: 'fog',
  haze: 'haze',
  dust: 'haze',
  smoke: 'smoke',
  rain: 'rain',
  rain_showers: 'rain',
  rain_showers_hi: 'rain',
  snow: 'snow',
  rain_snow: 'mix',
  rain_sleet: 'mix',
  snow_sleet: 'mix',
  fzra: 'mix',
  rain_fzra: 'mix',
  snow_fzra: 'mix',
  sleet: 'mix',
  blizzard: 'heavy-snow',
  tsra: 'thunderstorms',
  tsra_sct: 'thunderstorms',
  tsra_hi: 'thunderstorms',
  tornado: 'thunderstorms',
  hurricane: 'heavy-rain',
  tropical_storm: 'heavy-rain',
};

/**
 * An NWS icon can show two conditions, how the period starts and how it ends. Rain or snow
 * in either half wins (see `wetter` when both are wet); otherwise it's how the period ends,
 * so "fog/sct" (morning fog, then partly sunny) reads as partly cloudy.
 */
export function fromNwsIcon(url: string | null | undefined): Condition | null {
  if (!url) return null;
  const path = url.split('?')[0].match(/\/icons\/land\/(?:day|night)\/(.+)$/)?.[1];
  if (!path) return null;
  const parts = path
    .split('/')
    .map((part) => NWS_CODES[part.split(',')[0]])
    .filter((c): c is Condition => c != null);
  let wet: Condition | null = null;
  for (const c of parts) if (isPrecipitating(c)) wet = wetter(wet, c);
  return wet ?? parts.at(-1) ?? null;
}

// ── Pirate Weather icons (with icon=pirate for the fuller set) ─────────────

export function fromPirateIcon(icon: string | null | undefined): Condition | null {
  if (!icon) return null;
  const name = icon.replace(/-(day|night)$/, '');
  if (/thunderstorm/.test(name)) return 'thunderstorms';
  if (/sleet|mixed|freezing|ice/.test(name)) return 'mix';
  if (name === 'heavy-snow') return 'heavy-snow';
  if (/snow|flurries/.test(name)) return 'snow';
  if (name === 'heavy-rain') return 'heavy-rain';
  if (name === 'drizzle') return 'drizzle';
  if (/rain|precipitation/.test(name)) return 'rain';
  if (name === 'fog' || name === 'mist') return 'fog';
  if (name === 'haze') return 'haze';
  if (name === 'smoke') return 'smoke';
  if (/wind|breezy/.test(name)) return 'windy';
  if (name === 'mostly-cloudy') return 'mostly-cloudy';
  if (name === 'partly-cloudy') return 'partly-cloudy';
  if (name === 'cloudy') return 'cloudy';
  if (name === 'clear' || name === 'mostly-clear') return 'clear';
  return null;
}

// ── Google weather condition types, e.g. SCATTERED_THUNDERSTORMS ─────────

export function fromGoogleType(type: string | null | undefined): Condition | null {
  if (!type || type === 'TYPE_UNSPECIFIED') return null;
  const t = type.toUpperCase();
  if (/THUNDER|HAIL/.test(t)) return 'thunderstorms';
  if (/SLEET|FREEZING|ICE|RAIN_AND_SNOW/.test(t)) return 'mix';
  if (/HEAVY_SNOW|SNOWSTORM|BLIZZARD|BLOWING_SNOW|SNOW_PERIODICALLY_HEAVY/.test(t)) return 'heavy-snow';
  if (/SNOW/.test(t)) return 'snow';
  if (/HEAVY_RAIN|RAIN_PERIODICALLY_HEAVY|RAINSTORM/.test(t)) return 'heavy-rain';
  if (/DRIZZLE/.test(t)) return 'drizzle';
  if (/RAIN|SHOWER/.test(t)) return 'rain';
  if (/FOG|MIST/.test(t)) return 'fog';
  if (/HAZE|DUST|SAND/.test(t)) return 'haze';
  if (/SMOKE/.test(t)) return 'smoke';
  if (/WIND/.test(t)) return 'windy';
  if (/MOSTLY_CLOUDY/.test(t)) return 'mostly-cloudy';
  if (/PARTLY_CLOUDY/.test(t)) return 'partly-cloudy';
  if (/CLOUDY|OVERCAST/.test(t)) return 'cloudy';
  if (/CLEAR|SUNNY/.test(t)) return 'clear';
  return null;
}
