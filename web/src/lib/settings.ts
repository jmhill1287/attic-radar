import { useSyncExternalStore } from 'react';

export interface Home {
  lat: number;
  lon: number;
  /** what the person picked or searched, e.g. "Norman, Oklahoma" */
  label: string;
}

export type TempUnit = 'F' | 'C';
export type WindUnit = 'mph' | 'kmh' | 'kt';

export interface Settings {
  home: Home | null;
  temp: TempUnit;
  wind: WindUnit;
}

const KEY = 'home-weather.settings.v1';
const DEFAULTS: Settings = { home: null, temp: 'F', wind: 'mph' };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
}

let current = load();
const listeners = new Set<() => void>();

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // storage can be unavailable (private mode); settings still apply for this visit
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => current);
}

/** Coordinates rounded the way api.weather.gov wants them (max 4 decimals). */
export function roundCoord(n: number) {
  return Math.round(n * 1e4) / 1e4;
}
