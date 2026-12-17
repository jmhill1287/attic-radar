import { aqiLevel, type AirQuality } from '../data/airQuality';
import { localParts } from '../data/forecast/days';
import type { EverydayDay } from '../data/forecast/everyday';
import type { CurrentWx } from '../data/forecast/types';
import type { Observation, PressureTrend } from '../data/nws';
import { clockTime, compass, cToUnit, kmhToUnit, pressure, rainAmount, snowAmount, temp, WIND_LABEL } from '../lib/format';
import type { Settings } from '../lib/settings';
import { Freshness } from './Freshness';

interface Props {
  obs: Observation | undefined;
  trend: PressureTrend | null | undefined;
  current: CurrentWx | null | undefined;
  currentFetched: Date | undefined;
  days: EverydayDay[];
  next24: { precipMm: number | null; snowCm: number | null };
  air: AirQuality | undefined;
  settings: Settings;
  now: Date;
  timeZone?: string;
}

interface Tile {
  label: string;
  value: string;
  /** set smaller after the figure: "mph", "inHg", "PM" */
  unit?: string;
  sub?: string | null;
  swatch?: string;
}

/** "30.07 inHg" → value "30.07", unit "inHg" */
function split(text: string): Pick<Tile, 'value' | 'unit'> {
  const i = text.lastIndexOf(' ');
  return i === -1 ? { value: text } : { value: text.slice(0, i), unit: text.slice(i + 1) };
}

// EPA UV index categories
function uvWord(uv: number) {
  return uv < 3 ? 'Low' : uv < 6 ? 'Moderate' : uv < 8 ? 'High' : uv < 11 ? 'Very high' : 'Extreme';
}

function trendWord(t: PressureTrend) {
  const c = t.changeHpa;
  if (Math.abs(c) < 1) return 'Steady';
  return `${c > 0 ? 'Rising' : 'Falling'}${Math.abs(c) >= 4 ? ' quickly' : ''}`;
}

/** The rest of what it's like out: wind, UV, humidity, sun, pressure, visibility, totals, air. */
export function Details({ obs, trend, current, currentFetched, days, next24, air, settings, now, timeZone }: Props) {
  const wind = (kmh: number) => `${Math.round(kmhToUnit(kmh, settings.wind))} ${WIND_LABEL[settings.wind]}`;
  const tiles: Tile[] = [];

  const windKmh = obs?.windKmh ?? current?.windKmh;
  if (windKmh != null) {
    const dir = obs?.windKmh != null ? obs.windDir : current?.windDir;
    const gust = obs?.windKmh != null ? obs.gustKmh : current?.gustKmh;
    tiles.push({
      label: 'Wind',
      ...(windKmh < 1 ? { value: 'Calm' } : split(wind(windKmh))),
      sub: [windKmh >= 1 && dir != null && `From the ${compass(dir)}`, gust && `Gusts ${wind(gust)}`].filter(Boolean).join(', ') || null,
    });
  }

  const humidity = obs?.humidity ?? current?.humidity;
  const dew = obs?.dewpointC ?? current?.dewpointC;
  if (humidity != null) {
    tiles.push({
      label: 'Humidity',
      value: `${Math.round(humidity)}%`,
      sub: dew != null ? `Dew point ${temp(cToUnit(dew, settings.temp))}` : null,
    });
  }

  const today = days[0];
  if (current?.uvIndex != null) {
    const uv = Math.round(current.uvIndex);
    const max = today?.uvIndex != null ? Math.round(today.uvIndex) : null;
    tiles.push({ label: 'UV index', value: String(uv), unit: uvWord(uv), sub: max != null && max > uv ? `Up to ${max} today` : null });
  }

  // the next sunrise or sunset, and the other one under it
  const events = days
    .flatMap((d) => [d.sunrise && { word: 'Sunrise', at: d.sunrise }, d.sunset && { word: 'Sunset', at: d.sunset }])
    .filter((x): x is { word: string; at: Date } => !!x && x.at > now)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  if (events.length) {
    const [next, after] = events;
    const day = (at: Date) =>
      timeZone && localParts(at, timeZone).date !== localParts(now, timeZone).date ? ' tomorrow' : '';
    tiles.push({
      label: next.word,
      ...split(clockTime(next.at, timeZone)),
      sub: after ? `${after.word} ${clockTime(after.at, timeZone)}${day(after.at)}` : null,
    });
  }

  const pa = obs?.pressurePa;
  const hpa = pa != null ? pa / 100 : current?.pressureHpa;
  if (hpa != null) {
    tiles.push({ label: 'Pressure', ...split(pressure(hpa, settings.temp)), sub: trend ? `${trendWord(trend)} over 3 hours` : null });
  }

  const visM = obs?.visibilityM ?? (current?.visibilityKm != null ? current.visibilityKm * 1000 : null);
  if (visM != null) {
    const miles = Math.round(visM / 1609.344);
    tiles.push({
      label: 'Visibility',
      ...split(settings.temp === 'F' ? `${Math.min(10, miles)}${miles >= 10 ? '+' : ''} mi` : `${Math.round(visM / 1000)} km`),
    });
  }

  if (next24.precipMm != null) {
    // the amount is everything melted down; snow is also given as its depth
    const snow = next24.snowCm != null && next24.snowCm >= 0.1 ? `Including ${snowAmount(next24.snowCm, settings.temp)} of snow` : null;
    tiles.push({
      label: 'Rain and snow, next 24 hours',
      ...(next24.precipMm < 0.05 ? { value: 'None' } : split(rainAmount(next24.precipMm, settings.temp))),
      sub: snow,
    });
  }

  if (air?.aqi != null) {
    const level = aqiLevel(air.aqi);
    tiles.push({ label: 'Air quality', value: String(Math.round(air.aqi)), sub: level.name, swatch: level.color });
  }

  if (!tiles.length) return null;

  return (
    <section className="details" aria-labelledby="details-h">
      <h2 id="details-h" className="section-title">Details</h2>
      <dl className="details__grid">
        {tiles.map((tile) => (
          <div key={tile.label} className="tile">
            <dt className="tile__label">{tile.label}</dt>
            <dd className="tile__value">
              {tile.swatch && <span className="tile__swatch" style={{ background: tile.swatch }} aria-hidden="true" />}
              {tile.value}
              {tile.unit && <span className="tile__unit">{tile.unit}</span>}
            </dd>
            {tile.sub && <dd className="tile__sub">{tile.sub}</dd>}
          </div>
        ))}
      </dl>
      <div className="details__source">
        {obs && (
          <Freshness
            at={obs.time}
            now={now}
            label={`Wind, humidity, pressure and visibility: ${obs.stationId}, observed`}
            staleAfter={90}
            oldAfter={180}
          />
        )}
        <Freshness at={currentFetched} now={now} label="UV and sun times: Open-Meteo, updated" staleAfter={60} oldAfter={180} />
        {air && <Freshness at={air.time} now={now} label="Air quality: Open-Meteo estimate from" staleAfter={3 * 60} oldAfter={6 * 60} />}
      </div>
    </section>
  );
}
