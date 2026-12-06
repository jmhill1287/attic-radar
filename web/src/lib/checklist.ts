// Checklists for severe mode and watch mode. Ticks are remembered per warning or per
// day on this device, so reopening the app mid-event keeps them.
import { useSyncExternalStore } from 'react';
import type { Shelter } from '../data/alerts';

export const SHELTER_STEPS: Record<Shelter, string[]> = {
  tornado: [
    'Go to your shelter: lowest floor, small interior room, away from windows',
    'Shoes on',
    'Helmets on, for anyone who has one',
    'Phone with you, and a battery pack',
    'Weather radio on',
    'Flashlight with you',
    'Everyone and the pets are with you',
  ],
  wind: [
    'Move to an interior room, away from windows',
    'Shoes on',
    'Phone with you, and a battery pack',
    'Weather radio on',
    'Flashlight with you, in case the power goes out',
    'Everyone and the pets are inside',
  ],
  flood: [
    'Move to higher ground if water is rising near you',
    'Don’t drive or walk into flood water',
    'Phone with you, and a battery pack',
    'Weather radio on',
    'Flashlight with you',
  ],
};

export const READY_STEPS = [
  'Phones charged and battery packs topped up',
  'Weather radio on, with fresh batteries',
  'Flashlights in the shelter',
  'Shoes and helmets by the shelter',
  'Shelter cleared so everyone fits',
  'Pets nearby, carriers ready',
  'Emergency alerts on, on every phone',
];

const KEY = 'home-weather.checklists.v1';
const KEEP = 10;

type Store = Record<string, string[]>;

function load(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

let store: Store = load();
const listeners = new Set<() => void>();

function save(next: Store) {
  // keep only the most recent lists
  const keys = Object.keys(next);
  store = Object.fromEntries(keys.slice(Math.max(0, keys.length - KEEP)).map((k) => [k, next[k]]));
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // storage unavailable: ticks last for this visit
  }
  listeners.forEach((l) => l());
}

export function useChecklist(id: string) {
  const all = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => store,
  );
  const done = all[id] ?? [];
  const toggle = (step: string) => {
    const { [id]: current = [], ...rest } = store;
    const next = current.includes(step) ? current.filter((s) => s !== step) : [...current, step];
    save({ ...rest, [id]: next });
  };
  return { done, toggle };
}
