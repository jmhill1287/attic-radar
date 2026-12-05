import { lazy, Suspense } from 'react';
import { TabBar } from './components/TabBar';
import { rankAlerts } from './data/alerts';
import { useAlerts } from './data/queries';
import { useRoute } from './lib/hooks';
import { useSettings } from './lib/settings';
import { NowScreen } from './screens/NowScreen';
import { SettingsScreen } from './screens/SettingsScreen';

// the map screens carry MapLibre (~1 MB), so load them only when opened
const OutlookScreen = lazy(() => import('./screens/OutlookScreen'));
const AlertsScreen = lazy(() => import('./screens/AlertsScreen'));
const RadarScreen = lazy(() => import('./screens/RadarScreen'));

export function App() {
  const route = useRoute();
  const { home } = useSettings();
  // shares the Now screen's query, so this costs no extra requests
  const alerts = useAlerts(home);
  const ranked = rankAlerts(alerts.data?.alerts ?? []);
  const badge = ranked.length ? { count: ranked.length, color: ranked[0].color, ink: ranked[0].ink } : undefined;
  const wide = route === 'outlook' || route === 'alerts';
  const full = route === 'radar';

  return (
    <div className="shell">
      <main className={`shell__main${wide ? ' shell__main--wide' : ''}${full ? ' shell__main--full' : ''}`}>
        <Suspense fallback={<p className="fresh">Loading the map</p>}>
          {route === 'now' && <NowScreen />}
          {route === 'radar' && <RadarScreen />}
          {route === 'outlook' && <OutlookScreen />}
          {route === 'alerts' && <AlertsScreen />}
          {route === 'settings' && <SettingsScreen />}
        </Suspense>
      </main>
      <TabBar current={route} alertBadge={badge} />
    </div>
  );
}
