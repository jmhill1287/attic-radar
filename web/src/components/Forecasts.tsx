import { useState } from 'react';
import type { Forecast, Period } from '../data/nws';
import { convertWindText, fToUnit, hourLabel, temp, weekday } from '../lib/format';
import type { Settings } from '../lib/settings';
import { Freshness } from './Freshness';

interface Props {
  forecast: Forecast | undefined;
  error: Error | null;
  settings: Settings;
  now: Date;
  timeZone?: string;
}

function Loading({ error, what }: { error: Error | null; what: string }) {
  return <p className={error ? 'problem' : 'fresh'}>{error ? `${error.message}. Trying again shortly.` : `Loading ${what}`}</p>;
}

export function HourlyStrip({ forecast, error, settings, now, timeZone }: Props) {
  const hours = forecast?.periods.filter((p) => p.end > now).slice(0, 12) ?? [];
  return (
    <section className="hourly" aria-labelledby="hourly-h">
      <h2 id="hourly-h" className="section-title">Next 12 hours</h2>
      {!forecast ? (
        <Loading error={error} what="the hourly forecast" />
      ) : (
        <ol className="hourly__list">
          {hours.map((p, i) => (
            <li key={p.start.toISOString()} className="hourly__hour" title={p.short}>
              <span className="hourly__time">{i === 0 ? 'Now' : hourLabel(p.start, timeZone)}</span>
              <span className="hourly__temp">{temp(fToUnit(p.tempF, settings.temp))}</span>
              <span className="hourly__rain">
                {p.precipChance != null && p.precipChance >= 10 ? `${p.precipChance}%` : <span aria-hidden="true">&nbsp;</span>}
              </span>
              <span className="hourly__wind">
                {/^0\b/.test(p.wind) ? 'Calm' : convertWindText(`${p.windDirection} ${p.wind}`, settings.wind).replace(/ mph| km\/h| kt/, '')}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

interface Day {
  key: string;
  name: string;
  day?: Period;
  night?: Period;
}

function groupDays(periods: Period[], timeZone?: string): Day[] {
  const days: Day[] = [];
  for (const p of periods) {
    const last = days[days.length - 1];
    if (!p.isDaytime && last && last.day && !last.night) {
      last.night = p;
      continue;
    }
    const first = days.length === 0;
    days.push({
      key: p.start.toISOString(),
      name: first ? p.name : weekday(p.start, timeZone),
      day: p.isDaytime ? p : undefined,
      night: p.isDaytime ? undefined : p,
    });
  }
  return days;
}

export function DailyList({ forecast, error, settings, now, timeZone }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  if (!forecast) {
    return (
      <section className="daily" aria-labelledby="daily-h">
        <h2 id="daily-h" className="section-title">7 days</h2>
        <Loading error={error} what="the 7-day forecast" />
      </section>
    );
  }

  const days = groupDays(forecast.periods, timeZone);
  const t = (f: number | undefined) => (f == null ? null : fToUnit(f, settings.temp));
  const all = days.flatMap((d) => [d.day?.tempF, d.night?.tempF]).filter((x): x is number => x != null);
  const min = Math.min(...all);
  const span = Math.max(1, Math.max(...all) - min);
  const pos = (f: number) => `${((f - min) / span) * 100}%`;

  return (
    <section className="daily" aria-labelledby="daily-h">
      <h2 id="daily-h" className="section-title">7 days</h2>
      <ul className="daily__list">
        {days.map((d) => {
          const hi = d.day?.tempF;
          const lo = d.night?.tempF;
          const rain = Math.max(d.day?.precipChance ?? 0, d.night?.precipChance ?? 0);
          const isOpen = open === d.key;
          return (
            <li key={d.key} className="daily__item">
              <button className="daily__row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : d.key)}>
                <span className="daily__name">{d.name}</span>
                <span className="daily__sky">{(d.day ?? d.night)!.short}</span>
                <span className="daily__rain">{rain >= 10 ? `${rain}%` : ''}</span>
                <span className="daily__lo">{lo != null ? temp(t(lo)) : ''}</span>
                <span className="daily__bar" aria-hidden="true">
                  <span
                    className="daily__fill"
                    style={{ left: pos(lo ?? hi!), right: `calc(100% - ${pos(hi ?? lo!)})` }}
                  />
                </span>
                <span className="daily__hi">{hi != null ? temp(t(hi)) : ''}</span>
              </button>
              {isOpen && (
                <div className="daily__detail">
                  {d.day && (
                    <p>
                      <strong>{d.day.name}:</strong> {convertWindText(d.day.detailed, settings.wind)}
                    </p>
                  )}
                  {d.night && (
                    <p>
                      <strong>{d.night.name}:</strong> {convertWindText(d.night.detailed, settings.wind)}
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Freshness at={forecast.updated} now={now} label="NWS forecast updated" staleAfter={6 * 60} oldAfter={18 * 60} />
      {error && <p className="problem">Latest update failed: {error.message}</p>}
    </section>
  );
}
