import { useEffect, useState, useSyncExternalStore } from 'react';

/** Current time, re-rendering every `everyMs` so "3 min ago" stays true. */
export function useNow(everyMs = 15_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/**
 * `severe` has no tab: it opens itself during a warning, and from a Home Assistant notification.
 * `forecasts` has none either: the Now screen's "Forecasts compared" card opens it.
 */
export type Route = 'now' | 'radar' | 'outlook' | 'alerts' | 'radio' | 'settings' | 'severe' | 'forecasts';
const ROUTES: Route[] = ['now', 'radar', 'outlook', 'alerts', 'radio', 'settings', 'severe', 'forecasts'];

function readRoute(): Route {
  const path = location.hash.replace(/^#\/?/, '').split('?')[0];
  return (ROUTES as string[]).includes(path) ? (path as Route) : 'now';
}

function subscribeHash(listener: () => void) {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

/** Hash routing keeps every screen reachable from the cached app shell, even offline. */
export function useRoute(): Route {
  return useSyncExternalStore(subscribeHash, readRoute);
}
