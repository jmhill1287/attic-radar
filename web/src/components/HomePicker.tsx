import { useState, type FormEvent } from 'react';
import { parseCoordinates, searchPlaces, type Place } from '../data/geocode';
import { updateSettings, type Home } from '../lib/settings';

type State =
  | { kind: 'idle' }
  | { kind: 'busy'; what: string }
  | { kind: 'results'; places: Place[] }
  | { kind: 'error'; message: string };

const round2 = (n: number) => n.toFixed(2);
const canLocate = () => 'geolocation' in navigator && window.isSecureContext;

interface Props {
  onPick: (place: Home) => void;
  /** the device-location button, e.g. "Use my current location" */
  locate: { label: string; placeLabel: (lat: number, lon: number) => string };
  /** label above the search box */
  searchLabel: string;
  /** leave the location button out where it can't work (plain http) instead of explaining why */
  hideLocateIfUnavailable?: boolean;
}

/** Pick a place by device location, a place search, or typed coordinates. */
export function PlacePicker({ onPick, locate, searchLabel, hideLocateIfUnavailable }: Props) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });

  function pick(lat: number, lon: number, label: string) {
    setState({ kind: 'idle' });
    setQuery('');
    onPick({ lat, lon, label });
  }

  function useDeviceLocation() {
    if (!canLocate()) {
      setState({
        kind: 'error',
        message: 'This browser can only share your location over HTTPS. Search for your town instead.',
      });
      return;
    }
    setState({ kind: 'busy', what: 'Finding your location' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        pick(latitude, longitude, locate.placeLabel(latitude, longitude));
      },
      (err) =>
        setState({
          kind: 'error',
          message:
            err.code === err.PERMISSION_DENIED
              ? 'Location access is turned off for this site. Allow it in your browser settings, or search instead.'
              : 'Could not get your location. Search for your town instead.',
        }),
      { enableHighAccuracy: false, timeout: 15_000 },
    );
  }

  async function search(e: FormEvent) {
    e.preventDefault();
    const coords = parseCoordinates(query);
    if (coords) {
      pick(coords.lat, coords.lon, `${round2(coords.lat)}, ${round2(coords.lon)}`);
      return;
    }
    if (query.trim().length < 2) return;
    setState({ kind: 'busy', what: 'Searching' });
    try {
      const places = await searchPlaces(query);
      setState(
        places.length
          ? { kind: 'results', places }
          : { kind: 'error', message: `No US places match “${query.trim()}”. Try a town name or ZIP code.` },
      );
    } catch (err) {
      setState({ kind: 'error', message: `Search failed: ${(err as Error).message}` });
    }
  }

  const busy = state.kind === 'busy';
  const showLocate = !hideLocateIfUnavailable || canLocate();
  return (
    <div className="picker">
      {showLocate && (
        <button className="button button--primary" onClick={useDeviceLocation} disabled={busy}>
          {locate.label}
        </button>
      )}
      <form className="picker__search" onSubmit={search} role="search">
        <label htmlFor="place-q" className="picker__label">
          {searchLabel}
        </label>
        <div className="picker__row">
          <input
            id="place-q"
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Town or ZIP code"
            autoComplete="off"
            enterKeyHint="search"
          />
          <button className="button" type="submit" disabled={busy}>
            Search
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {state.kind === 'busy' && <p className="fresh">{state.what}</p>}
        {state.kind === 'error' && <p className="problem">{state.message}</p>}
        {state.kind === 'results' && (
          <ul className="picker__results">
            {state.places.map((p) => (
              <li key={p.id}>
                <button className="picker__result" onClick={() => pick(p.lat, p.lon, `${p.name}, ${p.region}`)}>
                  <span className="picker__name">{p.name}</span>
                  <span className="picker__region">{p.region}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Set this device's home. */
export function HomePicker({ onDone }: { onDone?: () => void }) {
  return (
    <PlacePicker
      onPick={(home) => {
        updateSettings({ home });
        onDone?.();
      }}
      locate={{ label: 'Use my current location', placeLabel: (lat, lon) => `My location (${round2(lat)}, ${round2(lon)})` }}
      searchLabel="Or search for a town or ZIP code"
    />
  );
}
