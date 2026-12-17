import type { CSSProperties } from 'react';
import { CATEGORIES, type Category, type DayRisk, type HazardRisk } from '../data/spc';
import { clockTime, untilTime, weekday } from '../lib/format';
import { Freshness } from './Freshness';

// SPC's own one-line meanings for each category
export const MEANING: Record<string, string> = {
  TSTM: 'Thunderstorms possible, not expected to be severe',
  MRGL: 'Isolated severe storms possible',
  SLGT: 'Scattered severe storms possible',
  ENH: 'Numerous severe storms possible',
  MDT: 'Widespread severe storms likely',
  HIGH: 'Widespread severe storms expected',
};

export function categoryName(c: Category | null) {
  if (!c) return 'No thunderstorms expected';
  if (c.code === 'TSTM') return 'Thunderstorms';
  return `${c.name} risk, level ${c.level} of 5`;
}

function Ladder({ category }: { category: Category | null }) {
  return (
    <ol className="ladder" aria-label="SPC risk scale, thunderstorms then levels 1 to 5">
      {CATEGORIES.map((c) => {
        const lit = category != null && c.level <= category.level;
        const current = category?.code === c.code;
        return (
          <li
            key={c.code}
            className={`ladder__step${lit ? ' ladder__step--lit' : ''}${current ? ' ladder__step--current' : ''}`}
            style={{ '--fill': c.fill, '--edge': c.stroke } as CSSProperties}
            aria-current={current ? 'step' : undefined}
          >
            <span aria-hidden="true">{c.short}</span>
            <span className="sr-only">{c.code === 'TSTM' ? 'Thunderstorms' : `${c.name}, level ${c.level}`}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Hazard({ label, risk, floor }: { label: string; risk: HazardRisk | undefined; floor: number }) {
  if (!risk) return null;
  return (
    <div className="hazard">
      <dt>{label}</dt>
      <dd className="hazard__pct">{risk.percent ? `${risk.percent}%` : `<${floor}%`}</dd>
      {risk.intensityGroup > 0 && <dd className="hazard__cig">CIG {risk.intensityGroup}</dd>}
    </div>
  );
}

interface Props {
  days: DayRisk[] | undefined;
  error: Error | null;
  now: Date;
  timeZone?: string;
  /** "home", or the short name of another place being looked at */
  where: string;
}

export function RiskLadder({ days, error, now, timeZone, where }: Props) {
  const today = days?.find((d) => d.day === 1);
  const later = days?.filter((d) => d.day > 1) ?? [];
  const hazards = today ? [today.tornado, today.wind, today.hail] : [];
  const anyHazard = hazards.some((h) => h && (h.percent || h.intensityGroup));
  const anyCig = hazards.some((h) => h && h.intensityGroup);

  return (
    <section className="risk" aria-labelledby="risk-h">
      <h2 id="risk-h" className="section-title">Severe storm risk</h2>
      {!today ? (
        <p className={error ? 'problem' : 'fresh'}>{error ? `${error.message}. Trying again in 10 minutes.` : 'Loading SPC outlooks'}</p>
      ) : (
        <>
          <Ladder category={today.category} />
          <p className="risk__level">{categoryName(today.category)}</p>
          {today.category && <p className="risk__meaning">{MEANING[today.category.code]}</p>}

          {anyHazard && (
            <dl className="hazards" aria-label={`Chance within 25 miles of ${where}`}>
              <Hazard label="Tornado" risk={today.tornado} floor={2} />
              <Hazard label="Wind" risk={today.wind} floor={5} />
              <Hazard label="Hail" risk={today.hail} floor={5} />
            </dl>
          )}
          {anyHazard && (
            <p className="risk__note">
              Chance within 25 miles of {where}.
              {anyCig && ' CIG is SPC’s conditional intensity group: how intense storms could be where they occur.'}
            </p>
          )}

          {later.length > 0 && (
            <ul className="risk__later">
              {later.map((d) => (
                <li key={d.day}>
                  <span className="risk__day">{weekday(d.valid, timeZone)}</span>
                  <span
                    className="risk__swatch"
                    style={{ background: d.category?.fill ?? 'transparent', borderColor: d.category?.stroke ?? 'var(--fence)' }}
                    aria-hidden="true"
                  />
                  <span>{categoryName(d.category)}</span>
                </li>
              ))}
            </ul>
          )}

          <Freshness
            at={today.issued}
            now={now}
            label={`SPC Day 1 outlook, valid until ${untilTime(today.expires, now, timeZone)}. Issued ${clockTime(today.issued, timeZone)},`}
            staleAfter={8 * 60}
            oldAfter={24 * 60}
          />
          {error && <p className="problem">Latest update failed: {error.message}</p>}
        </>
      )}
    </section>
  );
}

/** Today's SPC level at the place: -1 none, 0 thunderstorms, 1–5 Marginal to High. */
export function todayLevel(days: DayRisk[] | undefined) {
  return days?.find((d) => d.day === 1)?.category?.level ?? -1;
}

/**
 * The severe storm risk in one line, for quiet days (nothing above general thunderstorms
 * today). Marginal and up get the full risk ladder instead.
 */
export function SevereLine({ days, error, now, timeZone }: Omit<Props, 'where'>) {
  const today = days?.find((d) => d.day === 1);
  const later = days?.find((d) => d.day > 1 && d.category && d.category.level >= 1);
  return (
    <section className="severe-line" aria-labelledby="severe-line-h">
      <h2 id="severe-line-h" className="section-title">Severe storms</h2>
      {!today ? (
        <p className={error ? 'problem' : 'fresh'}>{error ? `${error.message}. Trying again in 10 minutes.` : 'Loading SPC outlooks'}</p>
      ) : (
        <>
          <p className="severe-line__text">
            {today.category ? 'Thunderstorms possible today, not expected to be severe.' : 'No severe storms expected today.'}
            {later?.category && (
              <span className="severe-line__later">
                <span
                  className="risk__swatch"
                  style={{ background: later.category.fill, borderColor: later.category.stroke }}
                  aria-hidden="true"
                />
                {later.category.name} risk {weekday(later.valid, timeZone)}
              </span>
            )}
          </p>
          <p className="severe-line__more">
            <a className="text-button" href="#/outlook">
              See the outlook
            </a>
          </p>
          <Freshness
            at={today.issued}
            now={now}
            label={`SPC Day 1 outlook issued ${clockTime(today.issued, timeZone)},`}
            staleAfter={8 * 60}
            oldAfter={24 * 60}
          />
        </>
      )}
    </section>
  );
}
