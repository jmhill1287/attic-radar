// The weather radio player. One audio element for the whole app, so a stream keeps
// playing while moving between screens (and, on phones, with the screen locked).
import { useSyncExternalStore } from 'react';

export interface Station {
  call: string;
  url: string;
  /** e.g. "162.550 MHz, Little Rock, AR" */
  detail: string;
}

export type PlayerStatus = 'idle' | 'connecting' | 'playing' | 'reconnecting' | 'failed';

interface State {
  station: Station | null;
  status: PlayerStatus;
}

let state: State = { station: null, status: 'idle' };
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

let audio: HTMLAudioElement | null = null;
let retries = 0;
/** whether the current station has played at all; a stream that never connects fails fast */
let played = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
const MAX_RETRIES = 6;

function element() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'none';
  audio.addEventListener('playing', () => {
    retries = 0;
    played = true;
    set({ status: 'playing' });
  });
  audio.addEventListener('waiting', () => {
    if (state.status === 'playing') set({ status: 'reconnecting' });
  });
  // a live stream that errors, stalls for good or "ends" has dropped; reconnect
  const dropped = () => {
    if (!state.station) return;
    clearTimeout(retryTimer);
    if (retries >= (played ? MAX_RETRIES : 2)) {
      set({ status: 'failed' });
      return;
    }
    if (played) set({ status: 'reconnecting' });
    const delay = Math.min(30_000, 2_000 * 2 ** retries++);
    retryTimer = setTimeout(() => state.station && connect(state.station), delay);
  };
  audio.addEventListener('error', dropped);
  audio.addEventListener('ended', dropped);
  return audio;
}

function connect(station: Station) {
  const a = element();
  // a fresh URL each time, so the browser doesn't replay a stale buffer
  a.src = `${station.url}?t=${Date.now()}`;
  a.play().catch((err: unknown) => {
    // NotAllowedError: the browser wants a tap first (only if this wasn't started by one)
    if (err instanceof DOMException && err.name === 'NotAllowedError') set({ status: 'failed' });
  });
}

function mediaSession(station: Station | null) {
  if (!('mediaSession' in navigator)) return;
  if (!station) {
    navigator.mediaSession.metadata = null;
    return;
  }
  navigator.mediaSession.metadata = new MediaMetadata({
    title: `${station.call} NOAA Weather Radio`,
    artist: station.detail,
    artwork: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
  });
  navigator.mediaSession.setActionHandler('pause', () => stopRadio());
  navigator.mediaSession.setActionHandler('stop', () => stopRadio());
  navigator.mediaSession.setActionHandler('play', () => state.station && playRadio(state.station));
}

/** Call from a tap: browsers only start audio in response to one. */
export function playRadio(station: Station) {
  clearTimeout(retryTimer);
  retries = 0;
  played = false;
  set({ station, status: 'connecting' });
  connect(station);
  mediaSession(station);
}

export function stopRadio() {
  clearTimeout(retryTimer);
  if (audio) {
    audio.pause();
    // drop the connection rather than buffer a live stream in the background
    audio.removeAttribute('src');
    audio.load();
  }
  set({ station: null, status: 'idle' });
  mediaSession(null);
}

export function useRadio() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
