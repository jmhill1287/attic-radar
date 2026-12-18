import { describe, expect, it } from 'vitest';
import type { CurrentWx } from '../data/forecast/types';
import type { Observation } from '../data/nws';
import { pickSky, skyNow } from './sky';

describe('pickSky', () => {
  it('turns gray for any alert, light by day and dark at night', () => {
    expect(pickSky('clear', true, true)).toBe('alert');
    expect(pickSky('rain', false, true)).toBe('alert-night');
  });

  it('is night after dark, whatever the weather', () => {
    expect(pickSky('clear', false, false)).toBe('night');
    expect(pickSky('heavy-rain', false, false)).toBe('night');
  });

  it('darkens for rain, snow and storms by day', () => {
    for (const c of ['drizzle', 'rain', 'heavy-rain', 'snow', 'heavy-snow', 'mix', 'thunderstorms'] as const) {
      expect(pickSky(c, true, false)).toBe('wet');
    }
  });

  it('is blue when clear or partly cloudy, gray otherwise', () => {
    expect(pickSky('clear', true, false)).toBe('clear');
    expect(pickSky('partly-cloudy', true, false)).toBe('clear');
    expect(pickSky('mostly-cloudy', true, false)).toBe('cloudy');
    expect(pickSky('fog', true, false)).toBe('cloudy');
    expect(pickSky(null, true, false)).toBe('cloudy');
  });
});

describe('skyNow', () => {
  const obs = (icon: string | null, tempC: number | null = 5) => ({ tempC, icon }) as Observation;
  const current = (isDay: boolean) => ({ condition: 'clear', isDay }) as CurrentWx;

  it('reads the station first: its icon says night and overcast', () => {
    expect(skyNow(obs('https://api.weather.gov/icons/land/night/ovc?size=medium'), current(true))).toEqual({
      condition: 'cloudy',
      isDay: false,
    });
  });

  it("falls back to Open-Meteo when the station hasn't measured", () => {
    expect(skyNow(obs(null, null), current(false))).toEqual({ condition: 'clear', isDay: false });
    expect(skyNow(undefined, current(true))).toEqual({ condition: 'clear', isDay: true });
  });
});
