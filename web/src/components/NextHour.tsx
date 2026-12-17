import { intensity, RATE, type NextHour as NextHourData } from '../data/forecast/everyday';
import { clockTime } from '../lib/format';
import { Freshness } from './Freshness';

interface Props {
  next: NextHourData;
  now: Date;
  timeZone?: string;
}

// bar height: log scale, so light rain still shows and heavy rain fills the chart
const TOP_MMH = 12;
const height = (mmH: number) => Math.min(1, Math.log1p(Math.max(0, mmH)) / Math.log1p(TOP_MMH));

const SOURCE = { pirate: 'Pirate Weather', openmeteo: 'Open-Meteo' };

/** Rain or snow due within 2 hours: when it starts or stops, and how hard, minute by minute. */
export function NextHour({ next, now, timeZone }: Props) {
  const wet = next.points.filter((p) => (p.precipMmH ?? 0) >= 0.1);
  const peak = wet.reduce((a, b) => ((b.precipMmH ?? 0) > (a.precipMmH ?? 0) ? b : a), wet[0]);
  const described = peak
    ? `${next.headline}. Heaviest ${intensity(peak.precipMmH!)} around ${clockTime(peak.time, timeZone)}.`
    : next.headline;
  const twoHours = next.source === 'openmeteo';

  return (
    <section className="nexthour" aria-labelledby="nexthour-h">
      <h2 id="nexthour-h" className="section-title">{twoHours ? 'Next 2 hours' : 'Next hour'}</h2>
      <p className="nexthour__headline">{next.headline}</p>
      <div className="nexthour__chart" role="img" aria-label={described}>
        <span className="nexthour__guide" style={{ bottom: `${height(RATE.moderate) * 100}%` }} />
        <span className="nexthour__guide" style={{ bottom: `${height(RATE.heavy) * 100}%` }} />
        <span className="nexthour__band" style={{ bottom: 0 }}>
          Light
        </span>
        <span className="nexthour__band" style={{ bottom: `${height(RATE.moderate) * 100}%` }}>
          Moderate
        </span>
        <span className="nexthour__band" style={{ bottom: `${height(RATE.heavy) * 100}%` }}>
          Heavy
        </span>
        <div className={`nexthour__bars${twoHours ? ' nexthour__bars--wide' : ''}`}>
          {next.points.map((p) => (
            <span key={p.time.getTime()} className="nexthour__bar" style={{ height: `${height(p.precipMmH ?? 0) * 100}%` }} />
          ))}
        </div>
      </div>
      <div className="nexthour__axis" aria-hidden="true">
        <span>Now</span>
        <span>{twoHours ? '1 hr' : '30 min'}</span>
        <span>{twoHours ? '2 hr' : '60 min'}</span>
      </div>
      <Freshness at={next.fetched} now={now} label={`${SOURCE[next.source]}, updated`} staleAfter={20} oldAfter={45} />
    </section>
  );
}
