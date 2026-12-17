import type { ReactNode } from 'react';
import type { Route } from '../lib/hooks';

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

type TabRoute = Exclude<Route, 'severe' | 'forecasts'>;

const icon: Record<TabRoute, ReactNode> = {
  now: svg(
    <>
      <path d="M4 11.5 12 5l8 6.5" />
      <path d="M6.5 10v9h11v-9" />
    </>,
  ),
  radar: svg(
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 12 18 6" />
    </>,
  ),
  // stacked outlook contours
  outlook: svg(
    <>
      <path d="M4 15c2-5 6-8 11-8 2.5 0 4 1 5 2" />
      <path d="M7 17c1.5-3 4-5 7-5 1.5 0 2.5.5 3 1" />
      <path d="M3 20h18" />
    </>,
  ),
  alerts: svg(
    <>
      <path d="M12 4 21 19H3Z" />
      <path d="M12 10v4" />
      <path d="M12 17h.01" />
    </>,
  ),
  // a hand-held weather radio: antenna, speaker grille, dial
  radio: svg(
    <>
      <path d="M8 7 15 3" />
      <rect x="4" y="7" width="16" height="13" rx="2" />
      <circle cx="9.5" cy="13.5" r="3" />
      <path d="M15.5 11h1.5M15.5 14h1.5M15.5 17h1.5" />
    </>,
  ),
  settings: svg(
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>,
  ),
};

const TABS: { route: TabRoute; label: string }[] = [
  { route: 'now', label: 'Now' },
  { route: 'radar', label: 'Radar' },
  { route: 'outlook', label: 'Outlook' },
  { route: 'alerts', label: 'Alerts' },
  { route: 'radio', label: 'Radio' },
  { route: 'settings', label: 'Settings' },
];

interface Props {
  current: Route;
  /** alerts in effect for home, in the lead alert's NWS color */
  alertBadge?: { count: number; color: string; ink: string };
}

export function TabBar({ current, alertBadge }: Props) {
  return (
    <nav className="tabs" aria-label="Screens">
      {TABS.map((t) => (
        <a
          key={t.route}
          className="tabs__link"
          href={t.route === 'now' ? '#/' : `#/${t.route}`}
          aria-current={t.route === current ? 'page' : undefined}
        >
          <span className="tabs__icon">
            {icon[t.route]}
            {t.route === 'alerts' && alertBadge && (
              <span className="tabs__badge" style={{ background: alertBadge.color, color: alertBadge.ink }}>
                {alertBadge.count}
              </span>
            )}
          </span>
          {t.label}
          {t.route === 'alerts' && alertBadge && <span className="sr-only">, {alertBadge.count} for home</span>}
        </a>
      ))}
    </nav>
  );
}
