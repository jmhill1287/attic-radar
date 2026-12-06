// Practice mode: a real tornado emergency warning (NWS Birmingham, Jan 12 2023, the
// Selma tornado), moved so the storm is a few miles from home and heading straight for
// it. Everything that reads home's alerts sees it, so severe mode runs end to end.
import { useSyncExternalStore } from 'react';
import { offset, parseMotion } from '../lib/stormMotion';
import type { Home } from '../lib/settings';
import { PRACTICE_PREFIX } from './alerts';
import { parseAlerts, type Alert } from './nws';

/** how far away the storm starts, in miles (about 8 minutes at its 52 mph) */
const START_MILES = 7;

/** the original warning ran 45 minutes; practice ends with it */
const LENGTH_MS = 45 * 60_000;

let startedAt: Date | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

export function startPractice() {
  startedAt = new Date();
  clearTimeout(timer);
  timer = setTimeout(endPractice, LENGTH_MS);
  listeners.forEach((l) => l());
}

export function endPractice() {
  startedAt = null;
  clearTimeout(timer);
  listeners.forEach((l) => l());
}

/** When practice started, or null. Kept in memory only, so it never outlives the visit. */
export function usePractice() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => startedAt,
  );
}

export async function practiceAlerts(home: Home, start: Date): Promise<Alert[]> {
  const parsed = parseAlerts((await import('./practice.json')).default as any);
  const warning = parsed.alerts.find((a) => a.event === 'Tornado Warning')!;
  const motion = parseMotion(warning.parameters.eventMotionDescription?.[0])!;
  const [stormLon, stormLat] = motion.points[0];
  // put the storm upstream of home when practice starts, then move the warning polygon with it
  const [lat, lon] = offset(home.lat, home.lon, motion.bearing + 180, START_MILES);
  const dLat = lat - stormLat;
  const dLon = lon - stormLon;
  const shiftRing = (ring: number[][]) => ring.map(([x, y]) => [x + dLon, y + dLat]);

  // the warning is issued as practice starts; everything else keeps its timing relative to it
  const shift = (d: Date | null) => d && new Date(start.getTime() + (d.getTime() - warning.sent.getTime()));
  return parsed.alerts.map((a) => {
    const params = { ...a.parameters };
    if (a === warning) {
      params.eventMotionDescription = [
        `${shift(motion.time)!.toISOString()}...storm...${(motion.bearing + 180) % 360}DEG...${Math.round(motion.kmh / 1.852)}KT...${lat.toFixed(2)},${lon.toFixed(2)}`,
      ];
    }
    return {
      ...a,
      id: `${PRACTICE_PREFIX}${a.id}`,
      sender: `${a.sender} (Jan 12, 2023)`,
      sent: shift(a.sent)!,
      onset: shift(a.onset),
      expires: shift(a.expires)!,
      ends: shift(a.ends),
      parameters: params,
      geometry:
        a.geometry?.type === 'Polygon'
          ? { type: 'Polygon', coordinates: (a.geometry.coordinates as number[][][]).map(shiftRing) }
          : a.geometry,
    };
  });
}
