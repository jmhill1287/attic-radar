import { describe, expect, it } from 'vitest';
import {
  dayNightCondition,
  fromGoogleType,
  fromNwsIcon,
  fromPirateIcon,
  fromWmo,
  majority,
  summarize,
  type Condition,
} from './conditions';

describe('fromNwsIcon', () => {
  it('reads the condition code from the icon URL', () => {
    expect(fromNwsIcon('https://api.weather.gov/icons/land/night/skc?size=small')).toBe('clear');
    expect(fromNwsIcon('https://api.weather.gov/icons/land/day/bkn?size=medium')).toBe('mostly-cloudy');
    expect(fromNwsIcon('https://api.weather.gov/icons/land/day/rain_fzra,70?size=medium')).toBe('mix');
  });
  it('lets rain or snow in either half of a two-part icon win, the more serious if both', () => {
    expect(fromNwsIcon('https://api.weather.gov/icons/land/day/sct/tsra_sct,40?size=medium')).toBe('thunderstorms');
    expect(fromNwsIcon('https://api.weather.gov/icons/land/night/rain_showers,30/skc')).toBe('rain');
    expect(fromNwsIcon('https://api.weather.gov/icons/land/night/rain_showers,70/snow,40?size=medium')).toBe('mix');
    expect(fromNwsIcon('https://api.weather.gov/icons/land/night/snow,70/blizzard,90?size=medium')).toBe('heavy-snow');
  });
  it('otherwise reads a two-part icon by how the period ends', () => {
    // "Patchy fog then partly sunny" is a partly cloudy day, not a foggy one
    expect(fromNwsIcon('https://api.weather.gov/icons/land/day/fog/sct?size=medium')).toBe('partly-cloudy');
    expect(fromNwsIcon('https://api.weather.gov/icons/land/night/bkn/fog?size=medium')).toBe('fog');
  });
  it('gives null for anything it can’t read', () => {
    expect(fromNwsIcon('')).toBeNull();
    expect(fromNwsIcon('https://example.com/x.png')).toBeNull();
  });
});

describe('fromWmo', () => {
  it.each([
    [0, 'clear'],
    [1, 'clear'],
    [2, 'partly-cloudy'],
    [3, 'cloudy'],
    [45, 'fog'],
    [53, 'drizzle'],
    [66, 'mix'],
    [63, 'rain'],
    [82, 'heavy-rain'],
    [73, 'snow'],
    [75, 'heavy-snow'],
    [99, 'thunderstorms'],
  ] as [number, Condition][])('%i → %s', (code, condition) => {
    expect(fromWmo(code)).toBe(condition);
  });
  it('gives null for a missing code', () => expect(fromWmo(null)).toBeNull());
});

describe('fromPirateIcon', () => {
  it.each([
    ['partly-cloudy-night', 'partly-cloudy'],
    ['mostly-clear-day', 'clear'],
    ['possible-thunderstorm-day', 'thunderstorms'],
    ['light-sleet', 'mix'],
    ['possible-freezing-rain-day', 'mix'],
    ['light-rain', 'rain'],
    ['possible-rain-day', 'rain'],
    ['drizzle', 'drizzle'],
    ['flurries', 'snow'],
    ['heavy-snow', 'heavy-snow'],
    ['breezy', 'windy'],
    ['mist', 'fog'],
  ] as [string, Condition][])('%s → %s', (icon, condition) => {
    expect(fromPirateIcon(icon)).toBe(condition);
  });
});

describe('fromGoogleType', () => {
  it.each([
    ['SCATTERED_THUNDERSTORMS', 'thunderstorms'],
    ['HAIL_SHOWERS', 'thunderstorms'],
    ['RAIN_AND_SNOW', 'mix'],
    ['HEAVY_SNOW_SHOWERS', 'heavy-snow'],
    ['CHANCE_OF_SNOW_SHOWERS', 'snow'],
    ['WIND_AND_RAIN', 'rain'],
    ['RAIN_PERIODICALLY_HEAVY', 'heavy-rain'],
    ['MOSTLY_CLOUDY', 'mostly-cloudy'],
    ['MOSTLY_CLEAR', 'clear'],
    ['WINDY', 'windy'],
  ] as [string, Condition][])('%s → %s', (type, condition) => {
    expect(fromGoogleType(type)).toBe(condition);
  });
  it('gives null for TYPE_UNSPECIFIED', () => expect(fromGoogleType('TYPE_UNSPECIFIED')).toBeNull());
});

describe('choosing one condition', () => {
  it('majority breaks a tie toward the more serious', () => {
    expect(majority(['clear', 'cloudy'])).toBe('cloudy');
    expect(majority(['clear', 'clear', 'rain'])).toBe('clear');
    expect(majority([null, null])).toBeNull();
  });
  it('summarize lets three hours of rain outweigh a sunny day, but not two', () => {
    const day = (rainHours: number): Condition[] => [
      ...Array<Condition>(12 - rainHours).fill('clear'),
      ...Array<Condition>(rainHours).fill('rain'),
    ];
    expect(summarize(day(3))).toBe('rain');
    expect(summarize(day(2))).toBe('clear');
  });
  it('dayNightCondition uses the night only when it brings rain or snow', () => {
    expect(dayNightCondition('clear', 'rain')).toBe('rain');
    expect(dayNightCondition('rain', 'thunderstorms')).toBe('thunderstorms');
    expect(dayNightCondition('cloudy', 'clear')).toBe('cloudy');
    expect(dayNightCondition('snow', 'snow')).toBe('snow');
    expect(dayNightCondition(null, 'snow')).toBe('snow');
  });
  it('makes rain and snow on the same day a wintry mix, unless the snow is heavy', () => {
    expect(dayNightCondition('rain', 'snow')).toBe('mix');
    expect(dayNightCondition('drizzle', 'heavy-snow')).toBe('heavy-snow');
    expect(dayNightCondition('rain', 'thunderstorms')).toBe('thunderstorms');
    const day: Condition[] = [...Array<Condition>(10).fill('rain'), ...Array<Condition>(4).fill('snow'), ...Array<Condition>(10).fill('cloudy')];
    expect(summarize(day)).toBe('mix');
  });
});
