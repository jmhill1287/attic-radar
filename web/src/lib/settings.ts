import { useSyncExternalStore } from 'react';
import type { SourceId } from '../data/forecast/types';
import type { Ahead, ColorChoice } from '../radar/forecast';

export interface Home {
  lat: number;
  lon: number;
  /** what the person picked or searched, e.g. "Norman, Oklahoma" */
  label: string;
}

export type TempUnit = 'F' | 'C';
export type WindUnit = 'mph' | 'kmh' | 'kt';
export type Palette = 'dusk' | 'sky';

export interface Settings {
  /** home picked on this device; the server's home (HOME_LAT / HOME_LON) takes its place when set */
  home: Home | null;
  temp: TempUnit;
  wind: WindUnit;
  /** other places looked at recently, newest first */
  recent: Home[];
  /** the radar's control panel: everything, or just the loop so more map shows */
  radarControls: 'full' | 'compact';
  /** forecast sources turned off in Settings: hidden from the comparison and left out of its middle value */
  forecastOff: SourceId[];
  /** the radar's forecast loop: the next 6 hours in 15-minute steps, or 12 in hourly steps */
  radarAhead: Ahead;
  /** the forecast loop's colors: radar colors, rain and snow colors, or by season */
  radarColors: ColorChoice;
  /** the screen's colors: Dusk always, or Sky, which follows the sky at home (lib/sky.ts) */
  palette: Palette;
}

const KEY = 'home-weather.settings.v1';
const SERVER_KEY = 'home-weather.server-home.v1';
const SOURCES_KEY = 'home-weather.server-sources.v1';
const DEFAULTS: Settings = {
  home: null,
  temp: 'F',
  wind: 'mph',
  recent: [],
  radarControls: 'full',
  forecastOff: [],
  radarAhead: 6,
  radarColors: 'auto',
  palette: 'dusk',
};
const MAX_RECENT = 5;

function isHome(v: unknown): v is Home {
  const h = v as Home | null;
  return !!h && Number.isFinite(h.lat) && Number.isFinite(h.lon) && typeof h.label === 'string';
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage can be unavailable (private mode); settings still apply for this visit
  }
}

function loadSettings(): Settings {
  const saved = read<Partial<Settings>>(KEY) ?? {};
  return {
    ...DEFAULTS,
    ...saved,
    recent: (saved.recent ?? []).filter(isHome),
    forecastOff: Array.isArray(saved.forecastOff) ? saved.forecastOff : [],
    radarAhead: saved.radarAhead === 12 ? 12 : 6,
    radarColors: saved.radarColors === 'REFD' || saved.radarColors === 'REFP' ? saved.radarColors : 'auto',
    palette: saved.palette === 'sky' ? 'sky' : 'dusk',
  };
}

interface Store {
  settings: Settings;
  /** home from the server, remembered so the app opens on it offline */
  serverHome: Home | null;
  /** keyed forecasts the server looks up for home (e.g. "pirate", "google"), remembered for offline */
  serverSources: string[];
  /** whether the server has answered (or failed to) since the app opened */
  serverChecked: boolean;
  /** another place being looked at; not saved, so the app always reopens on home */
  viewing: Home | null;
}

const cachedServerHome = read<Home>(SERVER_KEY);
const cachedSources = read<unknown>(SOURCES_KEY);
const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
let store: Store = {
  settings: loadSettings(),
  serverHome: isHome(cachedServerHome) ? cachedServerHome : null,
  serverSources: isStringList(cachedSources) ? cachedSources : [],
  serverChecked: false,
  viewing: null,
};
const listeners = new Set<() => void>();

function set(patch: Partial<Store>) {
  store = { ...store, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function updateSettings(patch: Partial<Settings>) {
  const settings = { ...store.settings, ...patch };
  write(KEY, settings);
  set({ settings });
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => store.settings);
}

/** Asks the home server for the household's home. Called once at startup. */
export async function loadServerHome() {
  try {
    const response = await fetch('/config.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(String(response.status));
    const body = (await response.json()) as { home?: unknown; forecastSources?: unknown };
    const serverHome = isHome(body.home) ? body.home : null;
    const serverSources = isStringList(body.forecastSources) ? body.forecastSources : [];
    write(SERVER_KEY, serverHome);
    write(SOURCES_KEY, serverSources);
    set({ serverHome, serverSources, serverChecked: true });
  } catch {
    // offline, or no home server (plain `vite` without the proxy): keep the remembered home
    set({ serverChecked: true });
  }
}

const sameSpot = (a: Home, b: Home) => Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01;

/** Look at another place until "Back to home" (or the app reopens). */
export function viewPlace(place: Home) {
  const home = store.serverHome ?? store.settings.home;
  if (home && sameSpot(place, home)) {
    set({ viewing: null });
    return;
  }
  const recent = [place, ...store.settings.recent.filter((p) => !sameSpot(p, place))].slice(0, MAX_RECENT);
  updateSettings({ recent });
  set({ viewing: place });
}

export function backHome() {
  set({ viewing: null });
}

export interface PlaceState {
  /** the household's home: the server's if it has one, else this device's */
  home: Home | null;
  homeFrom: 'server' | 'device' | null;
  /** the place every screen shows: home, or another place being looked at */
  place: Home | null;
  away: boolean;
  /** how sentences name the place: "No alerts for home", "No alerts for Tulsa" */
  where: string;
  /** false until the server has been asked, so a first visit doesn't flash the home picker */
  ready: boolean;
  recent: Home[];
}

/** A short name for sentences: "Tulsa" from "Tulsa, Oklahoma"; typed coordinates read "this place". */
export function shortName(p: Home) {
  return /^[-\d]/.test(p.label) ? 'this place' : p.label.split(',')[0];
}

export function usePlace(): PlaceState {
  const s = useSyncExternalStore(subscribe, () => store);
  const home = s.serverHome ?? s.settings.home;
  const place = s.viewing ?? home;
  const away = s.viewing != null;
  return {
    home,
    homeFrom: s.serverHome ? 'server' : s.settings.home ? 'device' : null,
    place,
    away,
    where: away && place ? shortName(place) : 'home',
    ready: s.serverChecked || home != null,
    recent: s.settings.recent,
  };
}

/** Keyed forecasts the home server looks up for home ("pirate", "google"); empty without a server. */
export function useServerSources(): string[] {
  return useSyncExternalStore(subscribe, () => store.serverSources);
}

/** Coordinates rounded the way api.weather.gov wants them (max 4 decimals). */
export function roundCoord(n: number) {
  return Math.round(n * 1e4) / 1e4;
}
