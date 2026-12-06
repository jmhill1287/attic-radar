import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { AlertView } from '../data/alerts';
import { untilTime } from '../lib/format';
import { useNow } from '../lib/hooks';
import { timeLeft } from '../lib/severe';
import { alertEnd } from './AlertRow';

/** Bars pinned above every screen. Full-screen layouts (the radar) shrink by their height. */
export function TopBars({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty('--top-h', `${el.offsetHeight}px`));
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--top-h');
    };
  }, []);
  return (
    <div ref={ref} className="topbars">
      {children}
    </div>
  );
}

/** A warning to shelter from, on every screen but severe mode itself, one tap from it. */
export function SevereBar({ view, timeZone }: { view: AlertView; timeZone?: string }) {
  const now = useNow();
  const end = alertEnd(view);
  return (
    <a className="severe-bar" href="#/severe" style={{ background: view.color, color: view.ink }}>
      <span className="severe-bar__text">
        <strong>{view.title}</strong> at home
        <span className="severe-bar__left">
          {timeLeft(end, now)}, until {untilTime(end, now, timeZone)}
        </span>
      </span>
      <span className="severe-bar__open">Open</span>
    </a>
  );
}
