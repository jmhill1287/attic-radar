import { describe, expect, it } from 'vitest';
import { localDate } from './days';
import best from './fixtures/openmeteo-best.json';
import models from './fixtures/openmeteo-models.json';
import { bestUrl, modelsUrl, parseBest, parseModels } from './openMeteo';

const fetched = new Date('2026-12-17T13:30:00Z');

describe('URLs', () => {
  it('asks for pure models, unix times and the place’s time zone', () => {
    const url = modelsUrl(35.2226, -97.4395);
    expect(url).toContain('models=ecmwf_ifs,gfs_global,icon_global,gem_seamless,ncep_hrrr_conus,ncep_nbm_conus');
    expect(url).not.toContain('gfs_seamless');
    expect(url).toContain('timeformat=unixtime');
    expect(url).toContain('timezone=auto');
    expect(bestUrl(35.2226, -97.4395)).toContain('minutely_15=precipitation');
  });
});

describe('parseModels with a saved response (Norman, OK, Dec 17 2026)', () => {
  const sources = parseModels(models as any, fetched);
  const by = Object.fromEntries(sources.map((s) => [s.source, s]));

  it('gives one source per model', () => {
    expect(sources.map((s) => s.source).sort()).toEqual(['ecmwf', 'gem', 'gfs', 'hrrr', 'icon', 'nbm']);
    expect(sources.every((s) => s.timeZone === 'America/Chicago')).toBe(true);
  });

  it('keeps hours on the hour, with a temperature', () => {
    for (const s of sources) {
      expect(s.hourly.length).toBeGreaterThan(0);
      expect(s.hourly.every((h) => h.time.getTime() % 3_600_000 === 0 && h.tempC != null)).toBe(true);
    }
  });

  it('keeps GFS and HRRR apart', () => {
    const gfs = by.gfs.hourly.slice(0, 6).map((h) => h.tempC);
    const hrrr = by.hrrr.hourly.slice(0, 6).map((h) => h.tempC);
    expect(gfs).not.toEqual(hrrr);
  });

  it('drops HRRR’s rain chance, which Open-Meteo copies from NBM', () => {
    expect(by.hrrr.hourly.every((h) => h.precipChance == null)).toBe(true);
    expect(by.ecmwf.hourly.some((h) => h.precipChance != null)).toBe(true);
  });

  it('builds days from the hours', () => {
    const days = by.ecmwf.daily;
    expect(days.length).toBeGreaterThanOrEqual(3);
    expect(days[0].date).toBe('2026-12-17');
    expect(days[0].hiC).not.toBeNull();
    expect(days[0].loC).not.toBeNull();
  });
});

describe('parseBest with a saved response', () => {
  const om = parseBest(best as any, fetched);

  it('reads current conditions', () => {
    expect(om.current).not.toBeNull();
    expect(om.current!.tempC).toBeTypeOf('number');
    expect(om.current!.visibilityKm).toBeLessThan(200); // metres turned into km
  });

  it('adds sunrise, sunset and UV to the days', () => {
    const today = om.daily[0];
    expect(today.date).toBe(localDate(om.hourly[0].time, om.timeZone));
    expect(today.sunrise).toBeInstanceOf(Date);
    expect(today.sunset!.getTime()).toBeGreaterThan(today.sunrise!.getTime());
    expect(today.uvIndex).not.toBeNull();
  });

  it('turns 15-minute amounts into hourly rates', () => {
    const raw = (best as any).minutely_15.precipitation as number[];
    expect(om.minutely).toHaveLength(raw.length);
    om.minutely.forEach((m, i) => expect(m.precipMmH).toBeCloseTo(raw[i] * 4));
  });
});
