import { TabBar } from './components/TabBar';
import { useRoute } from './lib/hooks';
import { NowScreen } from './screens/NowScreen';
import { RadarScreen } from './screens/RadarScreen';
import { SettingsScreen } from './screens/SettingsScreen';

export function App() {
  const route = useRoute();
  return (
    <div className="shell">
      <main className="shell__main">
        {route === 'now' && <NowScreen />}
        {route === 'radar' && <RadarScreen />}
        {route === 'settings' && <SettingsScreen />}
      </main>
      <TabBar current={route} />
    </div>
  );
}
