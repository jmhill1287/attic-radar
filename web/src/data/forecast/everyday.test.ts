import { describe, expect, it } from 'vitest';
import { everyday, hoursOfDay, nextHour, summaryLine, totals } from './everyday';
import { emptyDay, emptyHour, type HourWx, type MinuteWx, type SourceForecast } from './types';

const TZ = 'America/Chicago';
// 11 AM Central, Thursday Dec 17
const NOW = new Date('2026-12-17T17:00:00Z');
const H = 3_600_000;

function source(source: SourceForecast['source'], parts: Partial<SourceForecast>): SourceForecast {
  return { source, issued: null, fetched: NOW, timeZone: TZ, current: null, hourly: [], daily: [], minutely: [], ...parts };
}

function hours(from: Date, n: number, each: (i: number) => Partial<HourWx> = () => ({})): HourWx[] {
  return Array.from({ length: n }, (_, i) => ({ ...emptyHour(new Date(from.getTime() + i * H)), tempC: 5, ...each(i) }));
}

const day = (date: string, hiC: number | null, loC: number | null, more: object = {}) => ({ ...emptyDay(date), hiC, loC, ...more });

describe('everyday', () => {
  const nws = source('nws', {
    hourly: hours(NOW, 3, () => ({ condition: 'cloudy', isDay: true })),
    daily: [
      day('2026-12-17', null, -1, { text: 'Tonight: Clear, with a low around 30.' }),
      day('2026-12-18', 6, -2, { precipChance: 20 }),
    ],
  });
  const best = source('openmeteo', {
    hourly: hours(new Date(NOW.getTime() - 2 * H), 8, () => ({ uvIndex: 2, condition: 'clear' })),
    daily: [
      day('2026-12-17', 9, 0, { uvIndex: 3, sunrise: new Date('2026-12-17T12:55:00Z') }),
      day('2026-12-18', 7, -3, { uvIndex: 2 }),
      day('2026-12-19', 8, 1),
      day('2026-12-20', 12, 2),
    ],
  });
  const e = everyday(nws, best)!;

  it('uses NWS where it has a forecast and fills the gaps from Open-Meteo', () => {
    expect(e.days.map((d) => [d.date, d.source])).toEqual([
      ['2026-12-17', 'nws'],
      ['2026-12-18', 'nws'],
      ['2026-12-19', 'openmeteo'],
      ['2026-12-20', 'openmeteo'],
    ]);
    // tonight-only NWS day: the high comes from Open-Meteo, the low stays NWS's
    expect(e.days[0].hiC).toBe(9);
    expect(e.days[0].loC).toBe(-1);
    expect(e.days[0].uvIndex).toBe(3);
    expect(e.days[0].sunrise).toEqual(new Date('2026-12-17T12:55:00Z'));
    expect(e.days[1].hiC).toBe(6);
    expect(e.days[1].precipChance).toBe(20);
  });

  it('keeps NWS hours and continues with Open-Meteo after them', () => {
    expect(e.hours).toHaveLength(3 + 3);
    expect(e.hours[0].condition).toBe('cloudy'); // NWS's own
    expect(e.hours[0].uvIndex).toBe(2); // filled in
    expect(e.hours[3].time).toEqual(new Date(NOW.getTime() + 3 * H));
  });

  it('works with only one of the two', () => {
    expect(everyday(null, best)!.days).toHaveLength(4);
    expect(everyday(nws, null)!.days).toHaveLength(2);
    expect(everyday(null, null)).toBeNull();
  });

  it('groups a day’s hours 7 AM to 7 AM', () => {
    const all = hours(new Date('2026-12-17T12:00:00Z'), 30); // 6 AM Thursday onward
    const thursday = hoursOfDay(all, '2026-12-17', TZ);
    expect(thursday[0].time).toEqual(new Date('2026-12-17T13:00:00Z'));
    expect(thursday).toHaveLength(24);
  });
});

describe('summaryLine', () => {
  const base = (hourly: HourWx[], days = [day('2026-12-17', 10, 0), day('2026-12-18', 9, 0)]) =>
    everyday(source('nws', { hourly, daily: days }), null)!;

  it('says when rain is likely to start', () => {
    const e = base(hours(NOW, 24, (i) => (i >= 4 ? { precipChance: 70, condition: 'rain' } : { precipChance: 10, condition: 'cloudy' })));
    expect(summaryLine(e, NOW)).toBe('Rain likely after 3 PM.');
  });

  it('says when it stops, if it’s raining now', () => {
    const e = base(hours(NOW, 24, (i) => (i < 5 ? { precipChance: 90, condition: 'rain' } : { precipChance: 10 })));
    expect(summaryLine(e, NOW)).toBe('Rain until 4 PM.');
  });

  it('gives a chance in NWS’s words, and names snow', () => {
    const e = base(hours(NOW, 24, (i) => (i === 14 ? { precipChance: 40, condition: 'snow' } : {})));
    expect(summaryLine(e, NOW)).toBe('A chance of snow after 1 AM tonight.');
  });

  it('says dry, and a big change tomorrow', () => {
    const e = base(hours(NOW, 24), [day('2026-12-17', 15, 3), day('2026-12-18', 5, -4)]);
    expect(summaryLine(e, NOW)).toBe('Dry for the next 24 hours. Much colder tomorrow.');
  });
});

describe('nextHour', () => {
  const minutes = (from: Date, n: number, stepMin: number, mmH: (i: number) => number): MinuteWx[] =>
    Array.from({ length: n }, (_, i) => ({ time: new Date(from.getTime() + i * stepMin * 60_000), precipMmH: mmH(i), precipChance: null }));
  const rainHours = hours(NOW, 3, () => ({ condition: 'rain' }));

  it('uses Pirate Weather’s minutes when rain is coming within the hour', () => {
    const pirate = source('pirate', { minutely: minutes(NOW, 61, 1, (i) => (i >= 25 ? 1.2 : 0)) });
    const n = nextHour(pirate, null, rainHours, NOW)!;
    expect(n.source).toBe('pirate');
    expect(n.headline).toBe('Rain starting in about 25 min');
  });

  it('says when rain that’s falling now stops', () => {
    const pirate = source('pirate', { minutely: minutes(NOW, 61, 1, (i) => (i < 20 ? 3 : 0)) });
    expect(nextHour(pirate, null, rainHours, NOW)!.headline).toBe('Rain stopping in about 20 min');
  });

  it('falls back to Open-Meteo’s 15-minute steps for the next 2 hours', () => {
    const pirate = source('pirate', { minutely: minutes(NOW, 61, 1, () => 0) });
    const best = source('openmeteo', { minutely: minutes(NOW, 16, 15, (i) => (i >= 6 ? 0.8 : 0)) });
    const n = nextHour(pirate, best, hours(NOW, 3, () => ({ condition: 'snow' })), NOW)!;
    expect(n.source).toBe('openmeteo');
    expect(n.points).toHaveLength(9);
    expect(n.headline).toBe('Snow starting in about 1.5 hours');
  });

  it('shows nothing when it stays dry', () => {
    const best = source('openmeteo', { minutely: minutes(NOW, 16, 15, (i) => (i >= 10 ? 2 : 0)) });
    expect(nextHour(null, best, rainHours, NOW)).toBeNull();
  });
});

describe('totals', () => {
  it('adds up the next 24 hours', () => {
    const all = hours(NOW, 30, (i) => ({ precipMm: i < 24 ? 0.5 : 10, snowCm: null }));
    expect(totals(all, NOW)).toEqual({ precipMm: 12, snowCm: null });
  });
});
