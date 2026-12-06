import { useLayoutEffect, useRef } from 'react';
import { stopRadio, useRadio } from '../lib/radio';

const STATUS: Record<string, string> = {
  connecting: 'Connecting',
  playing: 'Playing live',
  reconnecting: 'Reconnecting',
  failed: 'Couldn’t connect',
};

/** While weather radio plays, a bar above the tabs on every screen, with Stop. */
export function PlayerBar() {
  const { station, status } = useRadio();
  const ref = useRef<HTMLDivElement>(null);

  // screens leave room for it (the radar shrinks by its height)
  useLayoutEffect(() => {
    const el = ref.current;
    const root = document.documentElement;
    if (!el) return;
    const observer = new ResizeObserver(() => root.style.setProperty('--player-h', `${el.offsetHeight}px`));
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--player-h');
    };
  }, [station != null]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!station) return null;
  return (
    <div ref={ref} className="player" role="region" aria-label="Weather radio">
      <svg className="player__icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
        <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
      </svg>
      <a className="player__what" href="#/radio">
        <strong>{station.call}</strong> {station.detail.split(',')[0]}
        <span className={`player__status${status === 'failed' ? ' problem' : ''}`} aria-live="polite">
          {STATUS[status]}
        </span>
      </a>
      <button className="button player__stop" onClick={stopRadio}>
        Stop
      </button>
    </div>
  );
}
