import type { Spread } from '../data/forecast/consensus';
import { agreement, chanceRange, nextTwoDays } from '../data/forecast/compare';
import { SOURCES } from '../data/forecast/sources';
import type { Comparison } from '../data/queries';
import { cToUnit, temp } from '../lib/format';
import type { Settings } from '../lib/settings';

interface Props {
  cmp: Comparison;
  settings: Settings;
  now: Date;
  timeZone?: string;
}

function TempCell({ s, unit }: { s: Spread | null; unit: Settings['temp'] }) {
  if (!s) return <td className="compare__cell">—</td>;
  const t = (c: number) => Math.round(cToUnit(c, unit));
  return (
    <td className="compare__cell">
      <span className="compare__mid">{temp(t(s.median))}</span>
      {s.n > 1 && t(s.min) !== t(s.max) && (
        <span className="compare__range">
          {t(s.min)}–{temp(t(s.max))}
        </span>
      )}
    </td>
  );
}

/** The Now screen's summary of every forecast: the middle value, and how far apart they are. */
export function CompareCard({ cmp, settings, now, timeZone }: Props) {
  const { consensus: c } = cmp;
  const days = timeZone ? nextTwoDays(c, now, timeZone) : [];
  // short-range models sit out whole days, so count the sources behind the days themselves
  const n = Math.max(0, ...days.map((d) => d.n));
  const loading = n === 0;

  return (
    <section className="compare" aria-labelledby="compare-h">
      <h2 id="compare-h" className="section-title">
        Forecasts compared
      </h2>
      {loading ? (
        <p className={cmp.failed.length && !cmp.waiting.length ? 'problem' : 'fresh'}>
          {cmp.waiting.length ? 'Loading the forecasts' : 'No forecasts have answered yet. Trying again shortly.'}
        </p>
      ) : (
        <>
          <table className="compare__table">
            <thead>
              <tr>
                <td />
                <th scope="col">High</th>
                <th scope="col">Low</th>
                <th scope="col">Rain</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.date}>
                  <th scope="row">{d.word === 'today' ? 'Today' : 'Tomorrow'}</th>
                  <TempCell s={d.hi} unit={settings.temp} />
                  <TempCell s={d.lo} unit={settings.temp} />
                  <td className="compare__cell compare__cell--rain">{chanceRange(d.precipChance) ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="compare__agree">{agreement(days, settings.temp)}</p>
          {(cmp.waiting.length > 0 || cmp.failed.length > 0) && (
            <p className="fresh">
              {[
                cmp.waiting.length > 0 && `${cmp.waiting.length} still loading.`,
                cmp.failed.length > 0 && `${cmp.failed.map((f) => SOURCES[f.source].label).join(', ')} didn’t answer.`,
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
          )}
        </>
      )}
      <a className="button compare__open" href="#/forecasts">
        Compare every forecast
      </a>
    </section>
  );
}
