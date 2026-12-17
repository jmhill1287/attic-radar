// Pirate Weather and Google, from fixtures built from their docs (no live keys yet).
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

  it('turns centimetres of rain and ice into millimetres, and keeps snow in cm', () => {
    expect(p.hourly[1].precipMm).toBeCloseTo(1.5);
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
    expect(g.hourly[0].snowCm).toBeNull(); // Google gives no separate snow amount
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

  it('reads current conditions', () => {
    expect(g.current!.tempC).toBe(3.9);
    expect(g.current!.visibilityKm).toBe(16);
    expect(g.current!.condition).toBe('clear');
    expect(g.timeZone).toBe('America/Chicago');
  });
});
