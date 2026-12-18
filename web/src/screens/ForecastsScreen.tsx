// Every forecast side by side (PLAN.md Phase 11), opened from the Now screen's card.
import { useState, type ReactNode } from 'react';
import { Freshness } from '../components/Freshness';
import { TempChart } from '../components/TempChart';
import { WxIcon } from '../components/WxIcon';
import { agreement, chanceRange, comparedDates, dayRows, nextTwoDays, tempLines } from '../data/forecast/compare';
import type { Spread } from '../data/forecast/consensus';
import { localDate } from '../data/forecast/days';
import { SOURCES } from '../data/forecast/sources';
import type { SourceId } from '../data/forecast/types';
import { useComparison, usePoint } from '../data/queries';
import { cToUnit, rainAmount, temp } from '../lib/format';
import { useNow } from '../lib/hooks';
import { usePlace, useSettings } from '../lib/settings';
import './forecasts.css';

const t = (c: number | null | undefined, unit: 'F' | 'C') => (c == null ? null : Math.round(cToUnit(c, unit)));

function dayLabel(date: string, today: string) {
  if (date === today) return 'Today';
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function RangeText({ s, unit }: { s: Spread | null; unit: 'F' | 'C' }) {
  if (!s || s.n < 2) return null;
  const lo = t(s.min, unit);
  const hi = t(s.max, unit);
  return lo === hi ? null : <span className="fc-table__range">{`${lo}–${temp(hi)}`}</span>;
}

export default function ForecastsScreen() {
  const { place, where } = usePlace();
  const settings = useSettings();
  const now = useNow(60_000);
  const point = usePoint(place);
  const tz = point.data?.timeZone;
  const cmp = useComparison(place);
  const [picked, setPicked] = useState<string | null>(null);
  const [about, setAbout] = useState(false);
  const unit = settings.temp;

  if (!tz) return <p className="fresh">Loading the forecasts for {where}</p>;

  const today = localDate(now, tz);
  const dates = comparedDates(cmp.shown, now, tz);
  const date = picked && dates.includes(picked) ? picked : dates[0];
  const rows = date ? dayRows(cmp.shown, cmp.consensus, date) : [];
  const middle = cmp.consensus.daily.find((d) => d.date === date);
  const lines = tempLines(cmp.shown, now, 48);
  const shownIds = new Set(cmp.shown.map((f) => f.source));
  const allIds = Object.keys(SOURCES) as SourceId[];
  const googleShown = shownIds.has('google');

  return (
    <div className="fc">
      <header className="fc__head">
        <a className="text-button" href="#/">
          Back to Now
        </a>
        <h1 className="screen-title">Forecasts compared</h1>
        <p className="fc__lede">
          {agreement(nextTwoDays(cmp.consensus, now, tz), unit)}
        </p>
      </header>

      <section className="fc__section" aria-labelledby="fc-hours-h">
        <h2 id="fc-hours-h" className="section-title">
          Next 48 hours
        </h2>
        {lines.length ? (
          <TempChart lines={lines} hourly={cmp.consensus.hourly} unit={unit} timeZone={tz} now={now} />
        ) : (
          <p className="fresh">Loading the hourly forecasts</p>
        )}
      </section>

      <section className="fc__section" aria-labelledby="fc-day-h">
        <h2 id="fc-day-h" className="section-title">
          Day by day
        </h2>
        <div className="fc__days" role="group" aria-label="Pick a day">
          {dates.map((d) => (
            <button key={d} className="tempchart__chip" aria-pressed={d === date} onClick={() => setPicked(d)}>
              {dayLabel(d, today)}
            </button>
          ))}
        </div>
        {date && (
          <div className="fc-table__wrap">
            <table className="fc-table">
              <caption className="sr-only">Every forecast for {dayLabel(date, today)}</caption>
              <thead>
                <tr>
                  <th scope="col">Forecast</th>
                  <th scope="col">
                    <span className="sr-only">Sky</span>
                  </th>
                  <th scope="col">High</th>
                  <th scope="col">Low</th>
                  <th scope="col">Rain</th>
                  <th scope="col">Amount</th>
                </tr>
              </thead>
              <tbody>
                {middle && (
                  <tr className="fc-table__middle">
                    <th scope="row">
                      Middle value
                      <span className="fc-table__note">
                        {middle.sources.length} forecast{middle.sources.length === 1 ? '' : 's'}
                      </span>
                    </th>
                    <td>
                      <WxIcon condition={middle.condition} isDay size={22} />
                    </td>
                    <td>
                      {temp(t(middle.hi?.median, unit))}
                      <RangeText s={middle.hi} unit={unit} />
                    </td>
                    <td>
                      {temp(t(middle.lo?.median, unit))}
                      <RangeText s={middle.lo} unit={unit} />
                    </td>
                    <td>
                      {middle.precipChance ? `${Math.round(middle.precipChance.median / 5) * 5}%` : '—'}
                      {middle.precipChance && middle.precipChance.n > 1 && (
                        <span className="fc-table__range">{chanceRange(middle.precipChance)}</span>
                      )}
                    </td>
                    <td>{middle.precipMm ? rainAmount(middle.precipMm.median, unit) : '—'}</td>
                  </tr>
                )}
                {rows.map(({ source, day, counted }) => (
                  <tr key={source} className={counted ? undefined : 'fc-table__uncounted'}>
                    <th scope="row">
                      {SOURCES[source].label}
                      {!counted && <span className="fc-table__note">{day ? 'not counted' : 'no forecast'}</span>}
                    </th>
                    <td>{day && <WxIcon condition={day.condition} isDay size={22} />}</td>
                    <td>{temp(t(day?.hiC, unit))}</td>
                    <td>{temp(t(day?.loC, unit))}</td>
                    <td>{day?.precipChance != null ? `${Math.round(day.precipChance)}%` : '—'}</td>
                    <td>{day?.precipMm != null ? rainAmount(day.precipMm, unit) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {cmp.failed.length > 0 && (
          <p className="problem fc__note">{cmp.failed.map((f) => SOURCES[f.source].label).join(', ')} didn’t answer.</p>
        )}
      </section>

      <section className="fc__section">
        <button className="text-button" aria-expanded={about} onClick={() => setAbout(!about)}>
          {about ? 'Hide the details' : 'About these forecasts'}
        </button>
        {about && (
          <>
            <p className="fc__how">
              The middle value counts each underlying model once. HRRR counts for its first 18 hours, and NBM and Open-Meteo’s
              blend aren’t counted, since they repeat the others. Highs are for 7 AM to 7 PM, lows for the night after, and
              rain from 7 AM to 7 AM (for today, from now on).
            </p>
            <ul className="fc__sources">
              {allIds.map((id) => {
                const f = cmp.shown.find((x) => x.source === id);
                const failed = cmp.failed.find((x) => x.source === id);
                const left = cmp.consensus.left.find((x) => x.source === id);
                let status: ReactNode;
                if (cmp.off.includes(id)) status = <p className="fresh">Turned off in Settings</p>;
                else if (f)
                  status = f.issued ? (
                    <Freshness at={f.issued} now={now} label="Issued" staleAfter={6 * 60} oldAfter={12 * 60} />
                  ) : (
                    <Freshness at={f.fetched} now={now} label="Fetched" staleAfter={90} oldAfter={6 * 60} />
                  );
                else if (failed) status = <p className="problem">Didn’t answer: {failed.error.message}</p>;
                else if (cmp.waiting.includes(id)) status = <p className="fresh">Loading</p>;
                else status = <p className="fresh">{id === 'pirate' || id === 'google' ? 'Home only, when the home server has its key' : 'Not available here'}</p>;
                return (
                  <li key={id} className="fc__source">
                    <p className="fc__source-name">
                      {SOURCES[id].label}
                      {SOURCES[id].vote === 'no' && <span className="fc-table__note">not counted</span>}
                      {left?.reason === 'too old' && <span className="fc-table__note">too old to count</span>}
                    </p>
                    <p className="fc__source-about">{SOURCES[id].about}</p>
                    {status}
                  </li>
                );
              })}
            </ul>
            <p className="fresh fc__note">
              Turn forecasts on or off in <a href="#/settings">Settings</a>.
            </p>
          </>
        )}
      </section>

      <footer className="fc__credits fresh">
        <p>
          Forecasts from NWS. Models from ECMWF, NOAA, DWD and Environment Canada, via{' '}
          <a href="https://open-meteo.com">Open-Meteo</a> (CC BY 4.0).
          {shownIds.has('pirate') && (
            <>
              {' '}
              Powered by <a href="https://pirateweather.net">Pirate Weather</a>.
            </>
          )}
        </p>
        {googleShown && <p>Includes weather data from Google.</p>}
      </footer>
    </div>
  );
}
