// Against the real NWS and Open-Meteo APIs, so a change on their side shows up here.
// Skipped in `npm test`; run with `npm run test:live`.
import { describe, expect, it } from 'vitest';
import { getForecast, getGrid, getPoint } from '../nws';
import { consensus } from './consensus';
import { fromNws } from './nws';
import { getOpenMeteo, getOpenMeteoModels } from './openMeteo';

// the example home in .env.example
const LAT = 35.2226;
const LON = -97.4395;

describe.skipIf(import.meta.env.MODE !== 'live')('live forecasts', () => {
  it('come back in one shape and agree enough to average', { timeout: 60_000 }, async () => {
    const point = await getPoint(LAT, LON);
    const [daily, hourly, grid, best, models] = await Promise.all([
      getForecast(point.forecastUrl),
      getForecast(point.hourlyUrl),
      getGrid(point.gridUrl),
      getOpenMeteo(LAT, LON),
      getOpenMeteoModels(LAT, LON),
    ]);
    const nws = fromNws({ daily, hourly, grid, timeZone: point.timeZone, fetched: new Date() })!;
    const all = [nws, best, ...models];
    expect(all.map((s) => s.source).sort()).toEqual(['ecmwf', 'gem', 'gfs', 'hrrr', 'icon', 'nbm', 'nws', 'openmeteo']);

    const now = new Date();
    const c = consensus(all, now);
    expect(c.sources.sort()).toEqual(['ecmwf', 'gem', 'gfs', 'hrrr', 'icon', 'nws']);
    const days = c.daily.filter((d) => d.hi && d.lo);
    expect(days.length).toBeGreaterThanOrEqual(6);
    for (const d of days.slice(0, 3)) {
      expect(d.hi!.n).toBeGreaterThanOrEqual(4);
      // forecasts for the next three days shouldn't be 15 °C apart
      expect(d.hi!.max - d.hi!.min).toBeLessThan(15);
    }

    const f = (c: number) => Math.round((c * 9) / 5 + 32);
    console.table(
      c.daily.slice(0, 7).map((d) => ({
        date: d.date,
        high: d.hi && `${f(d.hi.median)}° (${f(d.hi.min)}–${f(d.hi.max)})`,
        low: d.lo && `${f(d.lo.median)}° (${f(d.lo.min)}–${f(d.lo.max)})`,
        rain: d.precipChance && `${Math.round(d.precipChance.median)}% (${d.precipChance.min}–${d.precipChance.max})`,
        sky: d.condition,
        sources: d.sources.join(' '),
      })),
    );
  });
});
