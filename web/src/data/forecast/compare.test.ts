import { describe, expect, it } from 'vitest';
import {
  agreement,
  chanceRange,
  comparedDates,
  dayRows,
  nextTwoDays,
  tempLines,
  withRestOfToday,
  type DaySummary,
} from './compare';
import { consensus, spread, spreadBy } from './consensus';
import { emptyDay, emptyHour, type SourceForecast, type SourceId } from './types';

const TZ = 'America/Chicago';
const NOW = new Date('2026-12-17T18:00:00Z'); // noon Central
const HOUR = 3_600_000;
const fToC = (f: number) => (f - 32) / 1.8;

function source(id: SourceId, hiF: number, loF: number, chance: number | null = null): SourceForecast {
  const days = ['2026-12-17', '2026-12-18'].map((date, i) => ({
    ...emptyDay(date),
    hiC: fToC(hiF + i),
    loC: fToC(loF + i),
    precipChance: chance,
  }));
  return {
    source: id,
    issued: null,
    fetched: NOW,
    timeZone: TZ,
    current: null,
    hourly: [0, 1, 2].map((i) => ({ ...emptyHour(new Date(NOW.getTime() + i * HOUR)), tempC: fToC(hiF - i) })),
    daily: days,
    minutely: [],
  };
}

const day = (word: DaySummary['word'], hi: number[], lo: number[]): DaySummary => ({
  date: word === 'today' ? '2026-12-17' : '2026-12-18',
  word,
  hi: spread(hi.map(fToC)),
  lo: spread(lo.map(fToC)),
  precipChance: null,
  n: hi.length,
});

describe('agreement', () => {
  it('says the sources agree when highs and lows are within 5 °F', () => {
    expect(agreement([day('today', [47, 48, 50], [27, 28, 29]), day('tomorrow', [44, 45], [30, 31])], 'F')).toBe(
      'Sources agree within 3° on the highs and lows.',
    );
    expect(agreement([day('today', [48, 48], [28, 28])], 'F')).toBe('Sources agree on the highs and lows.');
  });

  it('names the widest disagreement, with its range', () => {
    expect(agreement([day('today', [47, 50], [27, 29]), day('tomorrow', [52, 58, 63], [30, 31])], 'F')).toBe(
      'Sources disagree by 11° on tomorrow’s high: 52° to 63°.',
    );
    expect(agreement([day('today', [47, 49], [20, 29])], 'F')).toBe('Sources disagree by 9° on tonight’s low: 20° to 29°.');
  });

  it('names the forecasts at each end when it knows them', () => {
    const lo = spreadBy([
      { source: 'gem', v: fToC(19) },
      { source: 'gfs', v: fToC(30) },
      { source: 'icon', v: fToC(34) },
    ]);
    expect(agreement([{ ...day('today', [48, 49], []), lo }], 'F')).toBe(
      'Sources disagree by 15° on tonight’s low: 19° (GEM) to 34° (ICON).',
    );
  });

  it('uses a 3° line in Celsius', () => {
    expect(agreement([day('today', [fToCtoF(4), fToCtoF(7)], [])], 'C')).toBe('Sources agree within 3° on the highs and lows.');
    expect(agreement([day('today', [fToCtoF(4), fToCtoF(8)], [])], 'C')).toBe('Sources disagree by 4° on today’s high: 4° to 8°.');
  });

  it('needs two sources to compare', () => {
    expect(agreement([day('today', [48], [28])], 'F')).toBe('Only one source has answered so far.');
  });
});

function fToCtoF(c: number) {
  return c * 1.8 + 32;
}

describe('rain chance range', () => {
  it('rounds to 5% and collapses a single value', () => {
    expect(chanceRange(spread([12, 38]))).toBe('10–40%');
    expect(chanceRange(spread([20, 21]))).toBe('20%');
    expect(chanceRange(null)).toBeNull();
  });
});

describe('the comparison', () => {
  const forecasts = [source('nws', 48, 28, 10), source('gfs', 50, 27, 30), source('ecmwf', 46, 29, 20), source('nbm', 60, 40)];

  it('gives today and tomorrow by the place’s date, from the counted sources', () => {
    const [today, tomorrow] = nextTwoDays(consensus(forecasts, NOW), NOW, TZ);
    expect(today.date).toBe('2026-12-17');
    expect(today.n).toBe(3); // NBM is shown, not counted
    expect(Math.round(today.hi!.median * 1.8 + 32)).toBe(48);
    expect(tomorrow.word).toBe('tomorrow');
  });

  it('changes when a source is turned off', () => {
    const on = nextTwoDays(consensus(forecasts, NOW), NOW, TZ)[0];
    const off = nextTwoDays(consensus(forecasts, NOW, { off: new Set<SourceId>(['gfs']) }), NOW, TZ)[0];
    expect(off.n).toBe(2);
    expect(off.hi!.max).toBeLessThan(on.hi!.max);
  });

  it('lists a day’s rows counted sources first, and marks the rest', () => {
    const rows = dayRows(forecasts, consensus(forecasts, NOW), '2026-12-17');
    expect(rows.map((r) => r.source)).toEqual(['nws', 'ecmwf', 'gfs', 'nbm']);
    expect(rows.map((r) => r.counted)).toEqual([true, true, true, false]);
  });

  it('covers the dates any source gives, from today on', () => {
    expect(comparedDates(forecasts, NOW, TZ)).toEqual(['2026-12-17', '2026-12-18']);
    expect(comparedDates(forecasts, new Date(NOW.getTime() + 24 * HOUR), TZ)).toEqual(['2026-12-18']);
  });

  it('draws a line for each source with at least two hours', () => {
    const lines = tempLines(forecasts, NOW, 48);
    expect(lines.map((l) => l.source)).toEqual(['nws', 'ecmwf', 'gfs', 'nbm']);
    expect(lines[0].points).toHaveLength(3);
  });
});

describe('today’s rain', () => {
  it('counts only the hours still ahead', () => {
    const f = source('ecmwf', 48, 28, 100);
    // a wet 7 AM, then dry from noon on
    f.hourly = [-5, -4, 0, 1, 2].map((i) => ({
      ...emptyHour(new Date(NOW.getTime() + i * HOUR)),
      precipChance: i < 0 ? 100 : 5,
      precipMm: i < 0 ? 0.7 : 0,
    }));
    const [g] = withRestOfToday([f], NOW);
    expect(g.daily[0].precipChance).toBe(5);
    expect(g.daily[0].precipMm).toBe(0);
    expect(g.daily[1]).toBe(f.daily[1]); // tomorrow unchanged
  });
});
