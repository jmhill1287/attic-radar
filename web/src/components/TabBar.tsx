import type { Route } from '../lib/hooks';

const icon = {
  now: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 11.5 12 5l8 6.5" />
      <path d="M6.5 10v9h11v-9" />
    </svg>
  ),
  radar: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 12 18 6" />
    </svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </svg>
  ),
};

const TABS: { route: Route; label: string; href: string }[] = [
  { route: 'now', label: 'Now', href: '#/' },
  { route: 'radar', label: 'Radar', href: '#/radar' },
  { route: 'settings', label: 'Settings', href: '#/settings' },
];

export function TabBar({ current }: { current: Route }) {
  return (
    <nav className="tabs" aria-label="Screens">
      {TABS.map((t) => (
        <a key={t.route} className="tabs__link" href={t.href} aria-current={t.route === current ? 'page' : undefined}>
          {icon[t.route]}
          {t.label}
        </a>
      ))}
    </nav>
  );
}
