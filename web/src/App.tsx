import { lazy, Suspense, useEffect, useRef } from 'react';
import { AwayBar } from './components/Places';
import { PlayerBar } from './components/PlayerBar';
import { TabBar } from './components/TabBar';
import { SevereBar, TopBars } from './components/TopBars';
import { usePoint } from './data/queries';
import { useRoute } from './lib/hooks';
import { useHomeSevere } from './lib/severe';
import { usePlace } from './lib/settings';
import { useSkyTheme } from './lib/sky';
import { NowScreen } from './screens/NowScreen';
import { RadioScreen } from './screens/RadioScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SevereScreen } from './screens/SevereScreen';

// the map screens carry MapLibre (~1 MB), so load them only when opened
const OutlookScreen = lazy(() => import('./screens/OutlookScreen'));
const AlertsScreen = lazy(() => import('./screens/AlertsScreen'));
const RadarScreen = lazy(() => import('./screens/RadarScreen'));
const ForecastsScreen = lazy(() => import('./screens/ForecastsScreen'));

export function App() {
  const route = useRoute();
  const { home, place, away } = usePlace();
  // always home's alerts, even while looking elsewhere; the Now screen shares this query
  const { views, shelter } = useHomeSevere();
  // Sky colors (Settings): the page follows the sky at home, gray while any alert is in effect
  useSkyTheme(views.length);
  const lead = views[0];
  const badge = lead ? { count: views.length, color: lead.color, ink: lead.ink } : undefined;
  const point = usePoint(away ? place : null);
  const homePoint = usePoint(home);
  const wide = route === 'outlook' || route === 'alerts';
  const full = route === 'radar';
  // maps center on the place when they open, so a new place opens them fresh
  const placeKey = place ? `${place.lat},${place.lon}` : 'none';

  // A new warning to shelter from opens severe mode once. After it's closed, the bar
  // stays on every screen. Reopening the app during the warning opens it again.
  const opened = useRef(new Set<string>());
  useEffect(() => {
    if (!shelter || opened.current.has(shelter.key)) return;
    opened.current.add(shelter.key);
    if (route !== 'severe') location.hash = '#/severe';
  }, [shelter?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const severeBar = shelter && route !== 'severe';
  const bars = severeBar || (away && place);

  return (
    <div className={`shell${bars ? ' shell--bars' : ''}`}>
      {bars && (
        <TopBars>
          {severeBar && <SevereBar view={shelter} timeZone={homePoint.data?.timeZone} />}
          {away && place && (
            <AwayBar
              name={point.data ? `${point.data.city}, ${point.data.state}` : place.label}
              // the severe bar already names a warning at home
              homeAlert={!severeBar && badge ? { ...badge, title: lead.title } : undefined}
            />
          )}
        </TopBars>
      )}
      <main className={`shell__main${wide ? ' shell__main--wide' : ''}${full ? ' shell__main--full' : ''}`}>
        <Suspense fallback={<p className="fresh">Loading the map</p>}>
          {route === 'now' && <NowScreen />}
          {route === 'radar' && <RadarScreen key={placeKey} />}
          {route === 'outlook' && <OutlookScreen key={placeKey} />}
          {route === 'alerts' && <AlertsScreen key={placeKey} />}
          {route === 'radio' && <RadioScreen />}
          {route === 'settings' && <SettingsScreen />}
          {route === 'severe' && <SevereScreen />}
          {route === 'forecasts' && <ForecastsScreen key={placeKey} />}
        </Suspense>
      </main>
      <PlayerBar />
      {/* the comparison opens from Now, so Now stays lit */}
      <TabBar current={route === 'forecasts' ? 'now' : route} alertBadge={badge} />
    </div>
  );
}
