// Home's alert level, from home's alerts and today's SPC outlook:
//   shelter: a warning that takes over the screen (severe mode)
//   ready:   a watch, or an SPC Enhanced+ / 10%+ tornado day (watch mode: a prep checklist)
import { useEffect, useState } from 'react';
import { rankAlerts, type AlertView } from '../data/alerts';
import { useAlerts, useRisk } from '../data/queries';
import { usePlace } from './settings';

export interface ReadyReason {
  kind: 'watch' | 'outlook';
  /** the watch, for kind "watch" */
  view?: AlertView;
  /** what the outlook gives home, e.g. "an Enhanced risk (level 3 of 5)" */
  text?: string;
  /** the watch's NWS color, or the SPC category's */
  color: string;
  /** a stable id for the checklist */
  key: string;
}

export interface HomeSevere {
  /** every alert for home, most serious first */
  views: AlertView[];
  /** the warning to shelter from, if any */
  shelter: AlertView | null;
  /** why to get ready, when there's no warning */
  ready: ReadyReason | null;
  alerts: ReturnType<typeof useAlerts>;
}

export function useHomeSevere(): HomeSevere {
  const { home } = usePlace();
  const alerts = useAlerts(home);
  const risk = useRisk(home);
  const views = rankAlerts(alerts.data?.alerts ?? []);
  const shelter = views.find((v) => v.shelter) ?? null;

  let ready: ReadyReason | null = null;
  const watch = views.find((v) => v.watch);
  if (watch) ready = { kind: 'watch', view: watch, color: watch.color, key: watch.key };
  else {
    const today = risk.data?.find((d) => d.day === 1);
    const now = Date.now();
    if (today && today.valid.getTime() <= now && now < today.expires.getTime()) {
      const level = today.category?.level ?? 0;
      const tornado = today.tornado?.percent ?? 0;
      const parts: string[] = [];
      if (level >= 3) parts.push(`${level === 3 ? 'an' : 'a'} ${today.category!.name} risk (level ${level} of 5)`);
      if (tornado >= 10) parts.push(`a ${tornado}% chance of a tornado within 25 miles`);
      if (parts.length) {
        ready = {
          kind: 'outlook',
          text: parts.join(' and '),
          color: today.category?.fill ?? '#FFC800',
          key: `spc ${today.valid.toISOString()}`,
        };
      }
    }
  }
  return { views, shelter, ready, alerts };
}

/** "38 min left", "2 hr 5 min left" */
export function timeLeft(end: Date, now: Date) {
  const minutes = Math.ceil((end.getTime() - now.getTime()) / 60_000);
  if (minutes <= 0) return 'Ending now';
  if (minutes < 90) return `${minutes} min left`;
  return `${Math.floor(minutes / 60)} hr ${minutes % 60} min left`;
}

/** Keeps the screen awake while `on`; says whether the browser allowed it. */
export function useWakeLock(on: boolean) {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!on || !supported) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) {
          void lock.release();
          return;
        }
        setHeld(true);
        lock.addEventListener('release', () => setHeld(false));
      } catch {
        setHeld(false);
      }
    };
    // the browser drops the lock whenever the page is hidden; take it again on return
    const onVisible = () => void acquire();
    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
      setHeld(false);
    };
  }, [on, supported]);

  return { supported, held };
}
