import { usePoint } from '../data/queries';
import { useSettings } from '../lib/settings';
import './settings.css';

/** Until the radar is rebuilt here (Phase 3), hand off to the classic radar. */
export function RadarScreen() {
  const { home } = useSettings();
  const point = usePoint(home);
  return (
    <div className="radar-screen">
      <h1 className="radar-screen__title">Radar</h1>
      <p>The radar is moving into this app in a later phase. For now, it opens in the classic radar.</p>
      {point.data && (
        <p className="radar-screen__station">
          <strong>{point.data.radarStation}</strong>
          nearest radar to home
        </p>
      )}
      <a className="button button--primary" href="/classic/">
        Open the classic radar
      </a>
    </div>
  );
}
