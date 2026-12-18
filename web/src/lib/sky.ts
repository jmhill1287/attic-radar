// Sky colors (Settings › Colors). In Dusk, the page is always the evening blue-gray. In Sky,
// it takes the color of the sky at home, and goes plain gray while any alert is in effect
// for home, so the alert's NWS color is the only color on screen (DESIGN.md, "Sky").

import { useEffect } from 'react';
import { fromNwsIcon, type Condition } from '../data/forecast/conditions';
import type { CurrentWx } from '../data/forecast/types';
import type { Observation } from '../data/nws';
import { useObservation, useOpenMeteo, usePoint } from '../data/queries';
import { usePlace, useSettings } from './settings';

export type Sky = 'clear' | 'cloudy' | 'wet' | 'night' | 'alert' | 'alert-night';

/** Skies drawn light, with dark text. */
const LIGHT = new Set<Sky>(['clear', 'cloudy', 'wet', 'alert']);

/** The last sky shown, so the app reopens on it instead of flashing Dusk first (see index.html). */
export const LAST_SKY_KEY = 'home-weather.sky.v1';

const CLEAR = new Set<Condition>(['clear', 'partly-cloudy', 'windy']);
const WET = new Set<Condition>(['drizzle', 'rain', 'heavy-rain', 'snow', 'heavy-snow', 'mix', 'thunderstorms']);

/** The sky right now: the station's report when it has one, else Open-Meteo's estimate. The Now card shows the same. */
export function skyNow(obs: Observation | undefined, current: CurrentWx | null | undefined) {
  const measured = obs?.tempC != null;
  const isDay = measured && obs!.icon ? !obs!.icon.includes('/night/') : (current?.isDay ?? true);
  const condition = (measured ? fromNwsIcon(obs!.icon) : null) ?? current?.condition ?? null;
  return { condition, isDay };
}

/** Which sky to paint. Any alert for home wins, then night, then rain or snow, then clear or cloudy. */
export function pickSky(condition: Condition | null, isDay: boolean, alert: boolean): Sky {
  if (alert) return isDay ? 'alert' : 'alert-night';
  if (!isDay) return 'night';
  if (condition && WET.has(condition)) return 'wet';
  if (condition && CLEAR.has(condition)) return 'clear';
  return 'cloudy';
}

/**
 * Paints the page in Sky mode: sets data-sky (and data-tone for light skies) on <html>,
 * which base.css turns into colors, and points the phone's bar color at the page.
 * Asks for nothing in Dusk mode.
 */
export function useSkyTheme(alertsAtHome: number) {
  const { palette } = useSettings();
  const { home } = usePlace();
  const on = palette === 'sky';
  const point = usePoint(on ? home : null);
  const obs = useObservation(on ? point.data : undefined);
  const best = useOpenMeteo(on ? home : null);

  const known = obs.data != null || best.data != null;
  const { condition, isDay } = skyNow(obs.data, best.data?.current);
  // until home's sky is known, keep whatever the page opened with
  const sky = !on ? null : known ? pickSky(condition, isDay, alertsAtHome > 0) : undefined;

  useEffect(() => {
    if (sky === undefined) return;
    const root = document.documentElement;
    const tone = sky && (LIGHT.has(sky) ? 'light' : 'dark');
    if (sky && tone) {
      root.dataset.sky = sky;
      root.dataset.tone = tone;
    } else {
      delete root.dataset.sky;
      delete root.dataset.tone;
    }
    const page = getComputedStyle(root).getPropertyValue('--dusk').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', page);
    try {
      if (sky) localStorage.setItem(LAST_SKY_KEY, JSON.stringify({ sky, tone, page }));
      else localStorage.removeItem(LAST_SKY_KEY);
    } catch {
      // storage unavailable: the app just opens on Dusk first
    }
  }, [sky]);
}
