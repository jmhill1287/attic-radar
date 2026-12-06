// One hook per data source, each with its own refresh rate.
import { useQuery } from '@tanstack/react-query';
import { roundCoord, usePlace, type Home } from '../lib/settings';
import { rankAlerts } from './alerts';
import { practiceAlerts, usePractice } from './practice';
import { getCoverage, getStreams } from './nwr';
import { getReports } from './reports';
import { getDiscussions, getProductText, getWatches } from './spcActive';
import {
  getAlerts,
  getForecast,
  getStateAlerts,
  getWarnings,
  getObservation,
  getOfficeText,
  getPoint,
  parseAlerts,
  type Alerts,
  type PointInfo,
} from './nws';
import { getOutlook, getRisk, getWeekAtHome, type Hazard } from './spc';

const MIN = 60_000;

export function usePoint(home: Home | null) {
  const lat = home && roundCoord(home.lat);
  const lon = home && roundCoord(home.lon);
  return useQuery({
    queryKey: ['point', lat, lon],
    queryFn: () => getPoint(lat!, lon!),
    enabled: home != null,
    staleTime: 24 * 60 * MIN,
    gcTime: Infinity,
  });
}

/**
 * Dev only: `#/?demo=alerts` replays alerts from the 2023 Selma, AL tornado emergency,
 * shifted so they were issued a few minutes ago. Production builds drop this code.
 */
async function loadDemoAlerts(): Promise<Alerts> {
  const parsed = parseAlerts((await import('../dev/demoAlerts.json')).default as any);
  const offset = Date.now() - 4 * MIN - Math.max(...parsed.alerts.map((a) => a.sent.getTime()));
  const shift = (d: Date | null) => d && new Date(d.getTime() + offset);
  return {
    updated: new Date(),
    alerts: parsed.alerts.map((a) => ({
      ...a,
      sent: shift(a.sent)!,
      onset: shift(a.onset),
      expires: shift(a.expires)!,
      ends: shift(a.ends),
    })),
  };
}

/** True when the alerts include a warning or watch that calls for faster checks. */
function heightened(data: Alerts | undefined) {
  return rankAlerts(data?.alerts ?? []).some((v) => v.shelter || v.watch);
}

/**
 * Alerts for a place. For home, a practice warning (Settings > Practice) is mixed in
 * while practice runs. Checks every minute, every 30 s during a watch or warning.
 */
export function useAlerts(place: Home | null) {
  const demo = import.meta.env.DEV && /[?&]demo=alerts/.test(location.hash);
  const { home } = usePlace();
  const practice = usePractice();
  const isHome = !!place && !!home && place.lat === home.lat && place.lon === home.lon;
  const practiceStart = isHome ? practice : null;
  return useQuery({
    queryKey: ['alerts', place?.lat, place?.lon, demo, practiceStart?.getTime()],
    queryFn: async () => {
      if (import.meta.env.DEV && demo) return loadDemoAlerts();
      const real = getAlerts(roundCoord(place!.lat), roundCoord(place!.lon));
      if (!practiceStart) return real;
      // practice still works offline or when api.weather.gov is down
      const [actual, made] = await Promise.all([real.catch(() => null), practiceAlerts(place!, practiceStart)]);
      return { updated: actual?.updated ?? new Date(), alerts: [...made, ...(actual?.alerts ?? [])] };
    },
    enabled: place != null,
    refetchInterval: (query) => (heightened(query.state.data) ? 30_000 : MIN),
    refetchIntervalInBackground: true,
  });
}

export function useObservation(point: PointInfo | undefined) {
  return useQuery({
    queryKey: ['observation', point?.stationsUrl],
    queryFn: () => getObservation(point!.stationsUrl),
    enabled: !!point,
    refetchInterval: 5 * MIN,
  });
}

export function useForecast(point: PointInfo | undefined) {
  return useQuery({
    queryKey: ['forecast', point?.forecastUrl],
    queryFn: () => getForecast(point!.forecastUrl),
    enabled: !!point,
    refetchInterval: 30 * MIN,
  });
}

export function useHourly(point: PointInfo | undefined) {
  return useQuery({
    queryKey: ['hourly', point?.hourlyUrl],
    queryFn: () => getForecast(point!.hourlyUrl),
    enabled: !!point,
    refetchInterval: 30 * MIN,
  });
}

export function useRisk(home: Home | null) {
  return useQuery({
    queryKey: ['spc-risk', home?.lat, home?.lon],
    queryFn: () => getRisk(home!.lat, home!.lon),
    enabled: home != null,
    refetchInterval: 10 * MIN,
  });
}

export function useOfficeText(point: PointInfo | undefined) {
  return useQuery({
    queryKey: ['office-text', point?.wfo, point?.forecastZone],
    queryFn: () => getOfficeText(point!.wfo, point!.forecastZone),
    enabled: !!point,
    refetchInterval: 30 * MIN,
  });
}

// ── Phase 2: outlooks, SPC products, reports, warnings ─────────────────────

export function useOutlook(day: number, hazard: Hazard) {
  return useQuery({
    queryKey: ['outlook', day, hazard],
    queryFn: () => getOutlook(day, hazard),
    refetchInterval: 10 * MIN,
  });
}

export function useWeek(home: Home | null) {
  return useQuery({
    queryKey: ['week', home?.lat, home?.lon],
    queryFn: () => getWeekAtHome(home!.lat, home!.lon),
    enabled: home != null,
    refetchInterval: 15 * MIN,
  });
}

export function useWatches() {
  return useQuery({ queryKey: ['spc-watches'], queryFn: getWatches, refetchInterval: 2 * MIN });
}

export function useDiscussions() {
  return useQuery({ queryKey: ['spc-mds'], queryFn: getDiscussions, refetchInterval: 2 * MIN });
}

/** Issued text never changes, so cache it for the life of the app. */
export function useProductText(url: string, enabled = true) {
  return useQuery({ queryKey: ['spc-text', url], queryFn: () => getProductText(url), enabled, staleTime: Infinity });
}

export function useReports() {
  return useQuery({ queryKey: ['reports'], queryFn: () => getReports(24), refetchInterval: 5 * MIN });
}

export function useWarnings() {
  const demo = import.meta.env.DEV && /[?&]demo=alerts/.test(location.hash);
  const { home } = usePlace();
  const practice = usePractice();
  return useQuery({
    queryKey: ['warnings', demo, practice?.getTime()],
    queryFn: async () => {
      if (import.meta.env.DEV && demo) return loadDemoAlerts();
      if (!practice || !home) return getWarnings();
      const [actual, made] = await Promise.all([getWarnings().catch(() => null), practiceAlerts(home, practice)]);
      return { updated: actual?.updated ?? new Date(), alerts: [...made.filter((a) => a.geometry), ...(actual?.alerts ?? [])] };
    },
    refetchInterval: MIN,
  });
}

export function useStateAlerts(state: string | undefined) {
  return useQuery({
    queryKey: ['state-alerts', state],
    queryFn: () => getStateAlerts(state!),
    enabled: !!state,
    refetchInterval: 2 * MIN,
  });
}

// ── weather radio ──────────────────────────────────────────────────────────

/** NWS's transmitter coverage list: changes rarely, so fetch it once a day. */
export function useRadioCoverage() {
  return useQuery({ queryKey: ['nwr-coverage'], queryFn: getCoverage, staleTime: 24 * 60 * MIN, gcTime: Infinity });
}

/** Streams online now. */
export function useRadioStreams() {
  return useQuery({ queryKey: ['nwr-streams'], queryFn: getStreams, refetchInterval: 5 * MIN });
}
