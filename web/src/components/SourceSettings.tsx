// Settings > Forecast sources: turn each forecast on or off for the comparison, and see
// which keyed sources the home server has and how many of their free calls it has used.
import { useQuery } from '@tanstack/react-query';
import { SOURCES } from '../data/forecast/sources';
import type { SourceId } from '../data/forecast/types';
import { getJson } from '../data/http';
import { updateSettings, useSettings } from '../lib/settings';

interface ServerStatus {
  sources: { id: string; name: string; configured: boolean; callsThisMonth: number; monthlyCeiling: number; error: string | null }[];
}

/** what each provider gives free a month; the server stops a little under it */
const FREE_CALLS: Record<string, number> = { pirate: 10_000, google: 10_000 };

const n = (x: number) => x.toLocaleString('en-US');

export function SourceSettings() {
  const { forecastOff } = useSettings();
  const status = useQuery({
    queryKey: ['forecast-status'],
    queryFn: () => getJson<ServerStatus>('/api/forecast', 'application/json'),
    refetchInterval: 5 * 60_000,
  });
  const ids = Object.keys(SOURCES) as SourceId[];

  const toggle = (id: SourceId, on: boolean) =>
    updateSettings({ forecastOff: on ? forecastOff.filter((s) => s !== id) : [...forecastOff, id] });

  return (
    <section className="settings__section" aria-labelledby="fsrc-h">
      <h2 id="fsrc-h" className="section-title">
        Forecast sources
      </h2>
      <p className="settings__text">
        Turn a forecast off to hide it from Forecasts compared and leave it out of the middle value. The Now screen’s own
        forecast always comes from NWS, filled in from Open-Meteo.
      </p>
      <ul className="settings__fsources">
        {ids.map((id) => {
          const info = SOURCES[id];
          const server = status.data?.sources.find((s) => s.id === id);
          const keyed = id === 'pirate' || id === 'google';
          let note: string | null = null;
          if (info.vote === 'no') note = 'Shown, not counted: it repeats the others.';
          if (info.vote === 'short') note = 'Counts for its first 18 hours only.';
          let serverNote: string | null = null;
          if (keyed) {
            if (status.error) serverNote = 'Couldn’t reach the home server to check its key.';
            else if (server && !server.configured) serverNote = 'Not set up on the home server. Add its key to the server’s .env file.';
            else if (server)
              serverNote = `Set up on the home server, for home only. ${n(server.callsThisMonth)} calls this month, counted since the server last started. It stops at ${n(
                server.monthlyCeiling,
              )}, under the free ${n(FREE_CALLS[id])}.${server.error ? ` Last problem: ${server.error}` : ''}`;
          }
          return (
            <li key={id} className="settings__fsource">
              <label className="settings__check">
                <input type="checkbox" checked={!forecastOff.includes(id)} onChange={(e) => toggle(id, e.target.checked)} />
                <span className="settings__fsource-name">{info.label}</span>
              </label>
              <p className="fresh">
                {info.about}.{note && ` ${note}`}
              </p>
              {serverNote && <p className="fresh">{serverNote}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
