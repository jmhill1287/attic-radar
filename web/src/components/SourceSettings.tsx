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
        Turn one off to leave it out of Forecasts compared.
      </p>
      <ul className="settings__fsources">
        {ids.map((id) => {
          const info = SOURCES[id];
          const server = status.data?.sources.find((s) => s.id === id);
          const keyed = id === 'pirate' || id === 'google';
          let serverNote: string | null = null;
          if (keyed) {
            if (status.error) serverNote = 'Couldn’t reach the home server.';
            else if (server && !server.configured) serverNote = 'Needs a key in the home server’s .env file.';
            else if (server)
              serverNote = `${n(server.callsThisMonth)} ${server.callsThisMonth === 1 ? 'call' : 'calls'} counted this month, of ${n(server.monthlyCeiling)} allowed.${
                server.error ? ` Last problem: ${server.error}` : ''
              }`;
          }
          return (
            <li key={id} className="settings__fsource">
              <label className="settings__check">
                <input type="checkbox" checked={!forecastOff.includes(id)} onChange={(e) => toggle(id, e.target.checked)} />
                <span className="settings__fsource-name">{info.label}</span>
              </label>
              <p className="fresh">{info.about}</p>
              {serverNote && <p className="fresh">{serverNote}</p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
