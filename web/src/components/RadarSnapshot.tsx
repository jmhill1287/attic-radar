// The frame around RadarCard that the Now screen carries: the heading, a same-size placeholder
// while the map code loads, and a plain link if the map can't run (no WebGL, or its code
// didn't download). Whatever happens to the map, the rest of the Now screen stays up.
import { Component, lazy, Suspense, type ReactNode } from 'react';
import type { Home } from '../lib/settings';

const RadarCard = lazy(() => import('./RadarCard'));

class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <p>
        The radar picture couldn’t load.{' '}
        <a className="text-button" href="#/radar">
          Open Radar
        </a>
      </p>
    );
  }
}

interface Props {
  home: Home | null;
  place: Home;
  now: Date;
  timeZone?: string;
}

export function RadarSnapshot(props: Props) {
  const key = `${props.place.lat},${props.place.lon}`;
  return (
    <section className="radarcard" aria-labelledby="radarcard-h">
      <h2 id="radarcard-h" className="section-title">
        Radar
      </h2>
      <MapBoundary key={key}>
        <Suspense
          fallback={
            <>
              <div className="radarcard__map radarcard__map--loading" />
              <p className="fresh">Loading the radar</p>
            </>
          }
        >
          <RadarCard {...props} />
        </Suspense>
      </MapBoundary>
    </section>
  );
}
