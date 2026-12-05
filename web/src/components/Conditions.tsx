import type { Observation } from '../data/nws';
import { clockTime, compass, cToUnit, kmhToUnit, temp, WIND_LABEL } from '../lib/format';
import type { Settings } from '../lib/settings';
import { Freshness } from './Freshness';

interface Props {
  obs: Observation | undefined;
  error: Error | null;
  settings: Settings;
  now: Date;
  timeZone?: string;
}

export function Conditions({ obs, error, settings, now, timeZone }: Props) {
  if (!obs) {
    return (
      <section className="conditions" aria-labelledby="conditions-h">
        <h2 id="conditions-h" className="section-title">Right now</h2>
        <p className={error ? 'problem' : 'fresh'}>{error ? error.message : 'Loading the latest observation'}</p>
      </section>
    );
  }

  const t = (c: number | null) => (c == null ? null : cToUnit(c, settings.temp));
  const w = (kmh: number | null) => (kmh == null ? null : Math.round(kmhToUnit(kmh, settings.wind)));
  const wind =
    obs.windKmh == null
      ? 'Not reported'
      : obs.windKmh < 1
        ? 'Calm'
        : `${obs.windDir != null ? `${compass(obs.windDir)} ` : ''}${w(obs.windKmh)} ${WIND_LABEL[settings.wind]}${
            obs.gustKmh ? `, gusts ${w(obs.gustKmh)}` : ''
          }`;
  const pressure =
    obs.pressurePa == null
      ? null
      : settings.temp === 'F'
        ? `${(obs.pressurePa / 3386.389).toFixed(2)} inHg`
        : `${Math.round(obs.pressurePa / 100)} hPa`;
  const visibility =
    obs.visibilityM == null
      ? null
      : settings.temp === 'F'
        ? `${Math.min(10, Math.round(obs.visibilityM / 1609.344))} mi`
        : `${Math.round(obs.visibilityM / 1000)} km`;

  const rows: [string, string | null][] = [
    ['Feels like', obs.feelsLikeC != null ? temp(t(obs.feelsLikeC)) : null],
    ['Wind', wind],
    ['Humidity', obs.humidity != null ? `${Math.round(obs.humidity)}%` : null],
    ['Dew point', obs.dewpointC != null ? temp(t(obs.dewpointC)) : null],
    ['Pressure', pressure],
    ['Visibility', visibility],
  ];

  return (
    <section className="conditions" aria-labelledby="conditions-h">
      <h2 id="conditions-h" className="sr-only">Right now</h2>
      <div className="conditions__lead">
        <p className="conditions__temp">{temp(t(obs.tempC))}</p>
        <p className="conditions__sky">{obs.description || 'Sky not reported'}</p>
      </div>
      <dl className="conditions__grid">
        {rows
          .filter(([, v]) => v != null)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <div className="conditions__source">
        <Freshness at={obs.time} now={now} label={`${obs.stationId} observed at ${clockTime(obs.time, timeZone)},`} staleAfter={90} oldAfter={180} />
        {error && <p className="problem">Latest update failed: {error.message}</p>}
      </div>
    </section>
  );
}
