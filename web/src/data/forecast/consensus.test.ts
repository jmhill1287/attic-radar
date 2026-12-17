import { describe, expect, it } from 'vitest';
import { consensus, spread } from './consensus';
import { emptyDay, emptyHour, type SourceForecast, type SourceId } from './types';

const NOW = new Date('2026-12-17T13:00:00Z');
const HOUR = 3_600_000;

function source(id: SourceId, hi: number, opts: { fetched?: Date; hours?: [number, number][] } = {}): SourceForecast {
  const day = emptyDay('2026-12-17');
  day.hiC = hi;
  day.loC = hi - 10;
  day.condition = 'clear';
  return {
    source: id,
    issued: null,
    fetched: opts.fetched ?? NOW,
    timeZone: 'America/Chicago',
    current: null,
    hourly: (opts.hours ?? [[1, hi]]).map(([after, temp]) => {
      const h = emptyHour(new Date(NOW.getTime() + after * HOUR));
      h.tempC = temp;
      return h;
    }),
    daily: [day],
    minutely: [],
  };
}

describe('spread', () => {
  it('gives the median, range and count', () => {
    expect(spread([3, 1, 2])).toEqual({ median: 2, min: 1, max: 3, n: 3 });
    expect(spread([4, 1, 3, 2])).toEqual({ median: 2.5, min: 1, max: 4, n: 4 });
  });
  it('ignores missing values', () => {
    expect(spread([null, 5, undefined])).toEqual({ median: 5, min: 5, max: 5, n: 1 });
    expect(spread([null])).toBeNull();
  });
});

describe('consensus', () => {
  it('counts each model once and leaves blends out', () => {
    const c = consensus([source('nws', 10), source('gfs', 12), source('ecmwf', 20), source('nbm', 100), source('openmeteo', 100)], NOW);
    expect(c.daily[0].hi).toEqual({ median: 12, min: 10, max: 20, n: 3, minFrom: 'nws', maxFrom: 'ecmwf' });
    expect(c.sources).toEqual(['nws', 'gfs', 'ecmwf']);
    expect(c.left).toEqual([
      { source: 'nbm', reason: 'not counted' },
      { source: 'openmeteo', reason: 'not counted' },
    ]);
  });

  it('leaves out sources turned off or too old', () => {
    const c = consensus(
      [source('nws', 10), source('google', 12), source('pirate', 14, { fetched: new Date(NOW.getTime() - 7 * HOUR) })],
      NOW,
      { off: new Set<SourceId>(['google']) },
    );
    expect(c.sources).toEqual(['nws']);
    expect(c.left).toEqual([
      { source: 'google', reason: 'turned off' },
      { source: 'pirate', reason: 'too old' },
    ]);
  });

  it('counts HRRR for its first 18 hours, and not for days', () => {
    const c = consensus(
      [
        source('nws', 10, { hours: [[1, 10], [20, 10]] }),
        source('hrrr', 30, { hours: [[1, 30], [20, 30]] }),
      ],
      NOW,
    );
    const at = (after: number) => c.hourly.find((h) => h.time.getTime() === NOW.getTime() + after * HOUR)!;
    expect(at(1).sources).toEqual(['nws', 'hrrr']);
    expect(at(1).temp!.median).toBe(20);
    expect(at(20).sources).toEqual(['nws']);
    expect(c.daily[0].sources).toEqual(['nws']);
  });

  it('takes the most common condition', () => {
    const rainy = source('gfs', 12);
    rainy.daily[0].condition = 'rain';
    const c = consensus([source('nws', 10), source('ecmwf', 11), rainy], NOW);
    expect(c.daily[0].condition).toBe('clear');
  });
});
