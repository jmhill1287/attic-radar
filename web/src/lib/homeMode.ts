// Which layout the Now screen shows for home, from home's alerts and today's SPC risk:
//   calm:     nothing in effect
//   heads-up: an advisory, a watch or warning that isn't for severe storms, or SPC Marginal+
//             today. Everyday layout, with the alert in its NWS color (or "Be ready") on top.
//   severe:   a watch or warning for severe storms (decision 1). The severe layout.
// During a severe event the person can switch layouts; the choice lasts until the event
// ends, or until a new watch or warning arrives. When the event ends the screen goes back
// to everyday weather by itself and says so.
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { alertEnd, type AlertView } from '../data/alerts';
import { clockTime } from './format';

export type ModeName = 'calm' | 'heads-up' | 'severe';
export type Layout = 'everyday' | 'severe';

/** Watches and warnings for home that switch the Now screen to the severe layout (decision 1). */
export const SEVERE_EVENTS = new Set([
  'Tornado Warning',
  'Severe Thunderstorm Warning',
  'Flash Flood Warning',
  'Extreme Wind Warning',
  'Tornado Watch',
  'Severe Thunderstorm Watch',
]);

export interface HomeMode {
  mode: ModeName;
  /** home's watches and warnings for severe storms, most serious first */
  triggers: AlertView[];
}

/**
 * @param views home's alerts, most serious first (`rankAlerts`)
 * @param level today's SPC category for home: -1 none, 0 general thunder, 1 Marginal … 5 High
 */
export function homeMode(views: AlertView[], level: number, now: Date): HomeMode {
  // NWS can list an alert for a minute or two after it ends
  const live = views.filter((v) => alertEnd(v).getTime() > now.getTime());
  const triggers = live.filter((v) => SEVERE_EVENTS.has(v.alert.event));
  if (triggers.length) return { mode: 'severe', triggers };
  return { mode: live.length || level >= 1 ? 'heads-up' : 'calm', triggers };
}

export interface Choice {
  layout: Layout;
  /** the watches and warnings in effect when it was made */
  keys: string[];
}

/** The layout to show: the person's choice while it still fits the event, else what the mode calls for. */
export function layoutFor(mode: HomeMode, choice: Choice | null): Layout {
  if (mode.mode !== 'severe') return 'everyday';
  // a watch or warning that wasn't in effect when they chose brings the severe layout back
  if (choice && mode.triggers.every((v) => choice.keys.includes(v.key))) return choice.layout;
  return 'severe';
}

export interface Tracked {
  /** what the person chose during this event */
  choice: Choice | null;
  /** the watches and warnings in effect when last checked */
  active: { title: string; end: number; practice: boolean }[] | null;
  /** the last event's end, to say so on the everyday layout */
  ended: { text: string; at: number } | null;
}

export const EMPTY: Tracked = { choice: null, active: null, ended: null };

/** "Tornado Watch", "Tornado Watch and Severe Thunderstorm Warning", "Practice" */
export function endedText(active: NonNullable<Tracked['active']>) {
  if (active.every((a) => a.practice)) return 'Practice';
  const names = [...new Set(active.filter((a) => !a.practice).map((a) => a.title))];
  if (names.length <= 2) return names.join(' and ');
  return `${names[0]} and ${names.length - 1} others`;
}

/** The next tracked state once home's mode is known. Returns `prev` itself when nothing changed. */
export function track(prev: Tracked, mode: HomeMode, now: Date): Tracked {
  if (mode.mode === 'severe') {
    const active = mode.triggers.map((v) => ({ title: v.title, end: alertEnd(v).getTime(), practice: v.practice }));
    if (JSON.stringify(active) === JSON.stringify(prev.active) && !prev.ended) return prev;
    return { choice: prev.choice, active, ended: null };
  }
  if (!prev.active?.length) return prev.choice ? { ...prev, choice: null } : prev;
  // canceled early: it ended about now. Expired while the app was closed: at its end time.
  const at = Math.min(now.getTime(), Math.max(...prev.active.map((a) => a.end)));
  return { choice: null, active: null, ended: { text: endedText(prev.active), at } };
}

/** how long "Tornado Watch ended at 9:00 PM" stays on screen */
const ENDED_SHOWN_MS = 3 * 3_600_000;

const KEY = 'home-weather.home-mode.v1';

function load(): Tracked {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<Tracked>) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

let saved: Tracked = load();
const listeners = new Set<() => void>();

function save(next: Tracked) {
  saved = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage can be unavailable (private mode); this still works for the visit
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/**
 * The layout for home, the switch between layouts, and the note after an event ends.
 * `mode` is null until home's alerts have loaded, so nothing changes on a guess.
 */
export function useHomeLayout(mode: HomeMode | null, now: Date, timeZone?: string) {
  const state = useSyncExternalStore(subscribe, () => saved);
  const signature = mode && `${mode.mode} ${mode.triggers.map((v) => `${v.key} ${alertEnd(v).getTime()}`).join('|')}`;

  useEffect(() => {
    if (!mode) return;
    const next = track(saved, mode, new Date());
    if (next !== saved) save(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const choose = useCallback(
    (layout: Layout) => mode && save({ ...saved, choice: { layout, keys: mode.triggers.map((v) => v.key) } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signature],
  );
  const dismissEnded = useCallback(() => save({ ...saved, ended: null }), []);

  const ended =
    state.ended && now.getTime() - state.ended.at < ENDED_SHOWN_MS
      ? `${state.ended.text} ended at ${clockTime(new Date(state.ended.at), timeZone)}.`
      : null;
  return { layout: mode ? layoutFor(mode, state.choice) : ('everyday' as Layout), choose, ended, dismissEnded };
}
