import { conditionLabel, fromNwsIcon } from '../data/forecast/conditions';
import type { EverydayDay } from '../data/forecast/everyday';
import type { CurrentWx } from '../data/forecast/types';
import type { Observation } from '../data/nws';
import { clockTime, cToUnit, temp } from '../lib/format';
import type { Settings } from '../lib/settings';
import { Freshness } from './Freshness';
import { WxIcon } from './WxIcon';

interface Props {
  /** the nearest station's latest observation: measured, so it comes first */
  obs: Observation | undefined;
  obsError: Error | null;
  /** Open-Meteo's estimate, when no station has reported */
  current: CurrentWx | null | undefined;
  currentFetched: Date | undefined;
  today: EverydayDay | undefined;
  summary: string | null;
  settings: Settings;
  now: Date;
  timeZone?: string;
  /** smaller, for the severe layout */
  compact?: boolean;
}

/** The top of a calm day: how warm it is, the sky, today's high and low, and what's next. */
export function NowCard({ obs, obsError, current, currentFetched, today, summary, settings, now, timeZone, compact = false }: Props) {
  const t = (c: number | null | undefined) => (c == null ? null : cToUnit(c, settings.temp));
  const measured = obs?.tempC != null;
  const tempC = measured ? obs!.tempC : current?.tempC;

  if (tempC == null) {
    return (
      <section className="nowcard" aria-labelledby="nowcard-h">
        <h2 id="nowcard-h" className="section-title">Right now</h2>
        <p className={obsError ? 'problem' : 'fresh'}>{obsError ? obsError.message : 'Loading the latest observation'}</p>
      </section>
    );
  }

  const isDay = measured && obs!.icon ? !obs!.icon.includes('/night/') : (current?.isDay ?? true);
  const condition = (measured ? fromNwsIcon(obs!.icon) : null) ?? current?.condition ?? null;
  const sky = (measured && obs!.description) || (condition ? conditionLabel(condition, isDay) : null);
  const feels = measured ? (obs!.feelsLikeC ?? obs!.tempC) : current?.feelsLikeC;

  return (
    <section className={`nowcard${compact ? ' nowcard--compact' : ''}`} aria-labelledby="nowcard-h">
      <h2 id="nowcard-h" className={compact ? 'section-title' : 'sr-only'}>
        Right now
      </h2>
      <div className="nowcard__main">
        <p className="nowcard__temp">{temp(t(tempC))}</p>
        <div className="nowcard__side">
          {sky && (
            <p className="nowcard__sky">
              <WxIcon condition={condition} isDay={isDay} size={28} labelled={false} />
              <span>{sky}</span>
            </p>
          )}
          {today && (
            <p className="nowcard__hilo">
              {today.hiC != null && <span>High {temp(t(today.hiC))}</span>}
              {today.loC != null && <span>Low {temp(t(today.loC))}</span>}
            </p>
          )}
          {feels != null && <p className="nowcard__feels">Feels like {temp(t(feels))}</p>}
        </div>
      </div>
      {summary && <p className="nowcard__summary">{summary}</p>}
      {measured ? (
        <Freshness
          at={obs!.time}
          now={now}
          label={`${obs!.stationId} observed at ${clockTime(obs!.time, timeZone)},`}
          staleAfter={90}
          oldAfter={180}
        />
      ) : (
        <Freshness at={currentFetched} now={now} label="No station nearby has reported. Open-Meteo estimate, updated" staleAfter={30} oldAfter={90} />
      )}
    </section>
  );
}
