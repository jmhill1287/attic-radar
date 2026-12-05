import { lazy, Suspense } from 'react';
import { AwayBar } from './components/Places';
import { TabBar } from './components/TabBar';
import { rankAlerts } from './data/alerts';
import { useAlerts, usePoint } from './data/queries';
import { useRoute } from './lib/hooks';
import { usePlace } from './lib/settings';
import { NowScreen } from './screens/NowScreen';
import { SettingsScreen } from './screens/SettingsScreen';

// the map screens carry MapLibre (~1 MB), so load them only when opened
const OutlookScreen = lazy(() => import('./screens/OutlookScreen'));
const AlertsScreen = lazy(() => import('./screens/AlertsScreen'));
const RadarScreen = lazy(() => import('./screens/RadarScreen'));

export function App() {
  const route = useRoute();
  const { home, place, away } = usePlace();
  // always home's alerts, even while looking elsewhere; the Now screen shares this query
  const alerts = useAlerts(home);
  const ranked = rankAlerts(alerts.data?.alerts ?? []);
  const lead = ranked[0];
  const badge = lead ? { count: ranked.length, color: lead.color, ink: lead.ink } : undefined;
  const point = usePoint(away ? place : null);
  const wide = route === 'outlook' || route === 'alerts';
  const full = route === 'radar';
  // maps center on the place when they open, so a new place opens them fresh
  const placeKey = place ? `${place.lat},${place.lon}` : 'none';

  return (
    <div className={`shell${away ? ' shell--away' : ''}`}>
      {away && place && (
        <AwayBar
          name={point.data ? `${point.data.city}, ${point.data.state}` : place.label}
          homeAlert={badge && { ...badge, title: lead.title }}
        />
      )}
      <main className={`shell__main${wide ? ' shell__main--wide' : ''}${full ? ' shell__main--full' : ''}`}>
        <Suspense fallback={<p className="fresh">Loading the map</p>}>
          {route === 'now' && <NowScreen />}
          {route === 'radar' && <RadarScreen key={placeKey} />}
          {route === 'outlook' && <OutlookScreen key={placeKey} />}
          {route === 'alerts' && <AlertsScreen key={placeKey} />}
          {route === 'settings' && <SettingsScreen />}
        </Suspense>
      </main>
      <TabBar current={route} alertBadge={badge} />
    </div>
  );
}
