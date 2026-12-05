// One hook per data source, each with its own refresh rate.
import { useQuery } from '@tanstack/react-query';
import { roundCoord, type Home } from '../lib/settings';
import {
  getAlerts,
  getForecast,
  getObservation,
  getOfficeText,
  getPoint,
  parseAlerts,
  type Alerts,
  type PointInfo,
} from './nws';
import { getRisk } from './spc';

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

export function useAlerts(home: Home | null) {
  const demo = import.meta.env.DEV && /[?&]demo=alerts/.test(location.hash);
  return useQuery({
    queryKey: ['alerts', home?.lat, home?.lon, demo],
    queryFn: () => {
      if (import.meta.env.DEV && demo) return loadDemoAlerts();
      return getAlerts(roundCoord(home!.lat), roundCoord(home!.lon));
    },
    enabled: home != null,
    refetchInterval: MIN,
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
