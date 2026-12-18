// Home's alerts, and the one that takes over the screen (severe mode), if any.
import { useEffect, useState } from 'react';
import { rankAlerts, type AlertView } from '../data/alerts';
import { useAlerts } from '../data/queries';
import { usePlace } from './settings';

export interface HomeSevere {
  /** every alert for home, most serious first */
  views: AlertView[];
  /** the warning to shelter from, if any */
  shelter: AlertView | null;
  alerts: ReturnType<typeof useAlerts>;
}

export function useHomeSevere(): HomeSevere {
  const { home } = usePlace();
  const alerts = useAlerts(home);
  const views = rankAlerts(alerts.data?.alerts ?? []);
  const shelter = views.find((v) => v.shelter) ?? null;
  return { views, shelter, alerts };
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
