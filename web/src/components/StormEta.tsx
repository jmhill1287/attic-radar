// When a warned storm reaches home, from the storm motion NWS puts in the warning.
// Severe mode shows it as a section; the Now screen's severe layout puts it in the band.
import type { AlertView } from '../data/alerts';
import { clockTime, kmhToUnit, WIND_LABEL } from '../lib/format';
import { useSettings, type Home } from '../lib/settings';
import { approachHome, compassWord, parseMotion } from '../lib/stormMotion';

export interface Arrival {
  /** "Closest to home around 9:42 PM" */
  headline: string;
  /** "About 3 miles to the north, in about 12 min" */
  sub: string;
  /** "Moving northeast at 45 mph. An estimate from …" */
  how: string;
}

/** Null when the alert gives no storm motion (watches, most flood warnings) or it never nears home. */
export function useArrival(view: AlertView | null | undefined, home: Home | null, now: Date, timeZone?: string): Arrival | null {
  const settings = useSettings();
  const motion = view && parseMotion(view.alert.parameters.eventMotionDescription?.[0]);
  const approach = motion && home && approachHome(motion, home);
  if (!motion || !approach) return null;

  const minutes = Math.round((approach.at.getTime() - now.getTime()) / 60_000);
  const at = clockTime(approach.at, timeZone);
  const when = minutes <= 1 ? 'any minute now' : `in about ${minutes} min`;
  const miles = Math.round(approach.miles);
  let headline: string;
  let sub: string;
  if (minutes < -2) {
    headline = 'Projected to be past home';
    sub = `Its closest point to home was around ${at}. Stay sheltered until the warning ends.`;
  } else if (approach.side == null) {
    headline = `Reaches home around ${at}`;
    sub = when[0].toUpperCase() + when.slice(1);
  } else {
    headline = `Closest to home around ${at}`;
    sub = `About ${miles} mile${miles === 1 ? '' : 's'} to the ${approach.side}, ${when}`;
  }
  const speed = Math.round(kmhToUnit(motion.kmh, settings.wind));
  const how = `Moving ${compassWord(motion.bearing)} at ${speed} ${WIND_LABEL[settings.wind]}. An estimate from where NWS placed the storm at ${clockTime(motion.time, timeZone)}, if it keeps the same speed and direction.`;
  return { headline, sub, how };
}

export function StormEta({ view, home, now, timeZone }: { view: AlertView; home: Home; now: Date; timeZone?: string }) {
  const arrival = useArrival(view, home, now, timeZone);
  if (!arrival) return null;
  return (
    <section className="severe__eta" aria-labelledby="eta-h">
      <h2 id="eta-h" className="section-title">
        The storm
      </h2>
      <p className="severe__eta-headline">{arrival.headline}</p>
      <p className="severe__eta-sub">{arrival.sub}</p>
      <p className="fresh severe__eta-how">{arrival.how}</p>
    </section>
  );
}
