import { useState } from 'react';
import { milesFrom, rankAlerts, shortArea } from '../data/alerts';
import { useWarnings } from '../data/queries';
import type { Home } from '../lib/settings';
import { AlertRow } from './AlertRow';
import { Freshness } from './Freshness';

const NEAR_MILES = 50;

interface Props {
  home: Home;
  /** ids of home's own alerts, which the band already shows */
  homeIds: Set<string>;
  now: Date;
  timeZone?: string;
}

/** Storm-based warnings near home but not for it: what may be coming. */
export function NearbyWarnings({ home, homeIds, now, timeZone }: Props) {
  const warnings = useWarnings();
  const [open, setOpen] = useState<string | null>(null);
  const near = rankAlerts((warnings.data?.alerts ?? []).filter((a) => !homeIds.has(a.id)))
    .map((v) => ({ v, miles: milesFrom(v, home) }))
    .filter((x) => x.miles <= NEAR_MILES);

  return (
    <section aria-labelledby="near-h">
      <h2 id="near-h" className="section-title">
        Warnings within {NEAR_MILES} miles {near.length > 0 && <span className="count">{near.length}</span>}
      </h2>
      {warnings.error && !warnings.data && <p className="problem">{(warnings.error as Error).message}. Trying again every minute.</p>}
      {warnings.data && near.length === 0 && <p className="fresh">No warnings within {NEAR_MILES} miles of home.</p>}
      {near.length > 0 && (
        <ul className="alert-list">
          {near.map(({ v, miles }) => (
            <AlertRow
              key={v.alert.id}
              view={v}
              open={open === v.alert.id}
              onToggle={() => setOpen(open === v.alert.id ? null : v.alert.id)}
              now={now}
              timeZone={timeZone}
              where={`${Math.max(1, Math.round(miles))} mi from home. ${shortArea(v.alert.areaDesc)}`}
            />
          ))}
        </ul>
      )}
      {warnings.data && (
        <Freshness at={new Date(warnings.dataUpdatedAt)} now={now} label="Checked" staleAfter={5} oldAfter={15} />
      )}
    </section>
  );
}
