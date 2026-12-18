import { describe, expect, it } from 'vitest';
import type { Condition } from '../data/forecast/conditions';
import { chanceOf, nights, stretches, stretchLabels, sunEvents, sunIn, type SunEvent } from './hourly';

const h = (condition: Condition | null, isDay = true) => ({ condition, isDay });
const at = (hour: number) => new Date(Date.UTC(2026, 11, 18) + hour * 3_600_000);

describe('stretches', () => {
  it('joins neighboring hours with the same weather', () => {
    const s = stretches([h('cloudy'), h('cloudy'), h('rain'), h('cloudy')]);
    expect(s.map((x) => [x.condition, x.from, x.to])).toEqual([
      ['cloudy', 0, 1],
      ['rain', 2, 2],
      ['cloudy', 3, 3],
    ]);
  });

  it('splits clear at sunset, since sun turns to moon, but not cloudy', () => {
    expect(stretches([h('clear'), h('clear', false)])).toHaveLength(2);
    expect(stretches([h('cloudy'), h('cloudy', false)])).toHaveLength(1);
  });

  it('keeps hours with no condition as a stretch of their own', () => {
    expect(stretches([h('clear'), h(null), h(null)])).toHaveLength(2);
  });
});

describe('stretchLabels', () => {
  const x = (i: number) => 7 + i * 14;
  const labels = (hours: ReturnType<typeof h>[]) => stretchLabels(stretches(hours), x, 14, hours.length * 14);

  it('names a long stretch and leaves a short one as an icon', () => {
    const l = labels([...Array(10).fill(h('mostly-cloudy')), ...Array(3).fill(h('rain'))]);
    expect(l.map((p) => p.text)).toEqual(['Mostly cloudy', null]);
  });

  it('never overlaps, and keeps rain when one-hour stretches compete', () => {
    const hours = [h('cloudy'), h('rain'), h('cloudy'), h('clear'), h('cloudy'), h('fog')];
    const l = labels(hours);
    for (let i = 1; i < l.length; i++) expect(l[i].x).toBeGreaterThan(l[i - 1].x + l[i - 1].width);
    expect(l.some((p) => p.at === 1)).toBe(true);
  });

  it('stays inside the chart', () => {
    const l = labels([h('rain'), ...Array(8).fill(h('clear')), h('snow')]);
    expect(l[0].x).toBeGreaterThanOrEqual(0);
    expect(l[l.length - 1].x + l[l.length - 1].width).toBeLessThanOrEqual(140);
  });
});

describe('nights', () => {
  const sunset: SunEvent = { kind: 'sunset', at: at(17) };
  const sunrise: SunEvent = { kind: 'sunrise', at: at(31) };
  const t = (hour: number) => at(hour).getTime();

  it('runs from sunset to sunrise', () => {
    expect(nights([sunset, sunrise], t(10), t(34), false)).toEqual([[t(17), t(31)]]);
  });

  it('starts dark before sunrise and ends dark after sunset', () => {
    expect(nights([sunset, sunrise], t(20), t(40), true)).toEqual([[t(20), t(31)]]);
    expect(nights([sunset, sunrise], t(10), t(22), false)).toEqual([[t(17), t(22)]]);
  });

  it('goes by the first hour when no sunrise or sunset falls inside', () => {
    expect(nights([], t(20), t(26), true)).toEqual([[t(20), t(26)]]);
    expect(nights([], t(10), t(14), false)).toEqual([]);
  });
});

describe('sun events', () => {
  it('sorts them and finds the one inside an hour', () => {
    const events = sunEvents([{ sunrise: at(7.5), sunset: at(17.2) }, { sunrise: null, sunset: null }]);
    expect(events.map((e) => e.kind)).toEqual(['sunrise', 'sunset']);
    expect(sunIn(events, at(17))?.kind).toBe('sunset');
    expect(sunIn(events, at(16))).toBeUndefined();
  });
});

describe('chanceOf', () => {
  it('uses the hour’s weather, and hedges near freezing when the sky doesn’t say', () => {
    expect(chanceOf({ condition: 'snow', tempC: -2 })).toBe('snow');
    expect(chanceOf({ condition: 'thunderstorms', tempC: 25 })).toBe('storms');
    expect(chanceOf({ condition: 'cloudy', tempC: 1 })).toBe('rain or snow');
    expect(chanceOf({ condition: 'cloudy', tempC: 12 })).toBe('rain');
  });
});
