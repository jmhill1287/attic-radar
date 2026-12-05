import { useLayoutEffect, useRef } from 'react';
import { backHome, usePlace, viewPlace, type Home } from '../lib/settings';
import { PlacePicker } from './HomePicker';

function splitLabel(label: string) {
  const [name, ...rest] = label.split(',');
  return { name: name.trim(), region: rest.join(',').trim() };
}

/** Search for another place to look at; home itself never changes here. */
export function PlacesPanel({ onDone }: { onDone: () => void }) {
  const { away, recent } = usePlace();
  const go = (p: Home) => {
    viewPlace(p);
    onDone();
  };

  return (
    <section className="places" aria-labelledby="places-h">
      <div className="places__head">
        <h2 id="places-h" className="section-title">
          Look at another place
        </h2>
        <button className="text-button" onClick={onDone}>
          Close
        </button>
      </div>
      {away && (
        <button
          className="button places__home"
          onClick={() => {
            backHome();
            onDone();
          }}
        >
          Back to home
        </button>
      )}
      <PlacePicker
        onPick={go}
        locate={{ label: 'Where I am now', placeLabel: () => 'Your location' }}
        searchLabel="Search for a town or ZIP code"
        hideLocateIfUnavailable
      />
      {recent.length > 0 && (
        <div>
          <h3 className="places__title">Recent</h3>
          <ul className="picker__results">
            {recent.map((p) => {
              const { name, region } = splitLabel(p.label);
              return (
                <li key={`${p.lat},${p.lon}`}>
                  <button className="picker__result" onClick={() => go(p)}>
                    <span className="picker__name">{name}</span>
                    {region && <span className="picker__region">{region}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <p className="places__note">Home stays the same. The app goes back to home each time it opens.</p>
    </section>
  );
}

interface AwayProps {
  /** the place being looked at */
  name: string;
  /** the lead alert at home, so a warning there isn't missed while looking elsewhere */
  homeAlert?: { title: string; count: number; color: string; ink: string };
}

/** Shown on every screen while looking at somewhere other than home. */
export function AwayBar({ name, homeAlert }: AwayProps) {
  const ref = useRef<HTMLDivElement>(null);

  // full-screen layouts (the radar) shrink by the bar's height
  useLayoutEffect(() => {
    const el = ref.current!;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty('--away-h', `${el.offsetHeight}px`));
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--away-h');
    };
  }, []);

  return (
    <div ref={ref} className="away" role="region" aria-label="Looking at another place">
      <p className="away__where">
        Showing <strong>{name}</strong>
      </p>
      {homeAlert && (
        <p className="away__alert" style={{ background: homeAlert.color, color: homeAlert.ink }}>
          {homeAlert.title} at home{homeAlert.count > 1 ? ` and ${homeAlert.count - 1} more` : ''}
        </p>
      )}
      <button className="button away__back" onClick={backHome}>
        Back to home
      </button>
    </div>
  );
}
