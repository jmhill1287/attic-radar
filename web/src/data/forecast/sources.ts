// Who each forecast source is, and whether it counts in the comparison.
//
// Providers aren't independent: NWS starts from NBM, Pirate Weather blends GFS, HRRR, NBM
// and ECMWF, and Open-Meteo's "best match" blends the models listed here. So each underlying
// model gets one vote (PLAN.md §7, decision 3), and blends of them don't vote.
import type { SourceId } from './types';

export interface SourceInfo {
  /** short name for tables and charts */
  label: string;
  /** what it is, in a few words */
  about: string;
  /**
   * all:      counts for every hour and day it gives
   * short:    counts only for its first 18 hours (HRRR is a short-range model)
   * no:       shown, not counted
   */
  vote: 'all' | 'short' | 'no';
}

export const SOURCES: Record<SourceId, SourceInfo> = {
  nws: { label: 'NWS', about: 'National Weather Service forecasters', vote: 'all' },
  google: { label: 'Google', about: 'Google Weather', vote: 'all' },
  pirate: { label: 'Pirate Weather', about: 'Pirate Weather’s blend of models', vote: 'all' },
  ecmwf: { label: 'ECMWF', about: 'European model (IFS), via Open-Meteo', vote: 'all' },
  gfs: { label: 'GFS', about: 'US global model, via Open-Meteo', vote: 'all' },
  icon: { label: 'ICON', about: 'German model, via Open-Meteo', vote: 'all' },
  gem: { label: 'GEM', about: 'Canadian model, via Open-Meteo', vote: 'all' },
  hrrr: { label: 'HRRR', about: 'US short-range model, via Open-Meteo', vote: 'short' },
  nbm: { label: 'NBM', about: 'National Blend of Models (where NWS starts), via Open-Meteo', vote: 'no' },
  openmeteo: { label: 'Open-Meteo', about: 'Open-Meteo’s blend of the models above', vote: 'no' },
};

/** How far ahead a "short" source counts. */
export const SHORT_RANGE_HOURS = 18;
