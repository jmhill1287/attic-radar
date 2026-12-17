// Pirate Weather and Google, from hand-built fixtures checked against live responses.
import { describe, expect, it } from 'vitest';
import googleJson from './fixtures/google.json';
import pirateJson from './fixtures/pirate.json';
import { fromGoogle } from './google';
import { fromPirate } from './pirate';

const fetched = new Date('2026-12-17T13:05:00Z');

describe('fromPirate', () => {
  const p = fromPirate(pirateJson as any, fetched);

  it('turns 0–1 fractions into percentages', () => {
    expect(p.current!.humidity).toBe(62);
    expect(p.hourly[1].precipChance).toBe(62);
    expect(p.hourly[0].cloudCover).toBe(41);
  });

  it('takes an hour’s rain from its rate, and a day’s from its total in cm', () => {
    expect(p.hourly[1].precipMm).toBe(1.5); // not the 1.524 its rounded liquidAccumulation says
    expect(p.daily[0].precipMm).toBeCloseTo(4);
    expect(p.daily[0].snowCm).toBe(0);
  });

  it('dates days in the place’s time zone and reads day or night from the icon', () => {
    expect(p.daily.map((d) => d.date)).toEqual(['2026-12-17', '2026-12-18']);
    expect(p.daily[0].hiC).toBe(11.3);
    expect(p.daily[0].loC).toBe(-1.6); // temperatureLow, the night after; not temperatureMin
    expect(p.hourly[0].isDay).toBe(true);
    expect(p.hourly[2].isDay).toBe(false);
    expect(p.hourly[1].condition).toBe('rain');
  });

  it('reads day or night from the sun times when the icon doesn’t say', () => {
    // "light-rain" at 8 AM, after the 7:03 AM sunrise
    expect(p.hourly[1].isDay).toBe(true);
    const night = fromPirate({ ...pirateJson, hourly: { data: [{ ...pirateJson.hourly.data[1], time: 1797562800 }] } } as any, fetched);
    expect(night.hourly[0].isDay).toBe(false); // 9 PM
  });

  it('builds a day’s sky from its hours when it has most of them, else uses the daily icon', () => {
    expect(p.daily[0].condition).toBe('rain'); // three hours: the daily icon
    // 24 hours of drizzle under a daily icon that says "breezy"
    const hours = Array.from({ length: 24 }, (_, i) => ({ ...pirateJson.hourly.data[1], time: 1797512400 + i * 3600, icon: 'drizzle' }));
    const daily = [{ ...pirateJson.daily.data[0], icon: 'breezy' }];
    const drizzly = fromPirate({ ...pirateJson, hourly: { data: hours }, daily: { data: daily } } as any, fetched);
    expect(drizzly.daily[0].condition).toBe('drizzle');
  });

  it('keeps the next hour of rain', () => {
    expect(p.minutely).toHaveLength(3);
    expect(p.minutely[2]).toEqual({ time: new Date(1797512520 * 1000), precipMmH: 1.6, precipChance: 55 });
  });
});

describe('fromGoogle', () => {
  const g = fromGoogle(googleJson as any, fetched);

  it('reads hours', () => {
    expect(g.hourly).toHaveLength(2);
    expect(g.hourly[1].time).toEqual(new Date('2026-12-17T14:00:00Z'));
    expect(g.hourly[1].precipMm).toBe(1.2);
    expect(g.hourly[1].precipChance).toBe(45);
    expect(g.hourly[1].condition).toBe('rain');
    expect(g.hourly[0].snowCm).toBe(0);
  });

  it('joins the daytime and nighttime halves of a day', () => {
    const today = g.daily[0];
    expect(today.date).toBe('2026-12-17');
    expect(today.hiC).toBe(11.2);
    expect(today.loC).toBe(0.4);
    expect(today.precipChance).toBe(60);
    expect(today.precipMm).toBeCloseTo(3.5);
    expect(today.condition).toBe('rain'); // a sunny day with a rainy night
    expect(today.gustKmh).toBe(30);
    expect(today.sunrise).toEqual(new Date('2026-12-17T13:43:00Z'));
  });

  it('reads snow as depth: snowQpf is the snow itself, qpf its melted water', () => {
    const tomorrow = g.daily[1];
    expect(tomorrow.precipMm).toBe(1.8);
    expect(tomorrow.snowCm).toBeCloseTo(0.95);
    expect(tomorrow.condition).toBe('snow'); // a cloudy day with a snowy night
  });

  it('reads current conditions', () => {
    expect(g.current!.tempC).toBe(3.9);
    expect(g.current!.visibilityKm).toBe(16);
    expect(g.current!.condition).toBe('clear');
    expect(g.timeZone).toBe('America/Chicago');
  });
});
