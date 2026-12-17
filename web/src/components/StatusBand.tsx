import { useState } from 'react';
import { rankAlerts } from '../data/alerts';
import type { Alerts } from '../data/nws';
import { untilTime } from '../lib/format';
import { timeLeft } from '../lib/severe';
import type { Home } from '../lib/settings';
import { AlertRow, AlertText, alertEnd } from './AlertRow';
import { Freshness } from './Freshness';
import { useArrival } from './StormEta';

interface Props {
  data: Alerts | undefined;
  error: Error | null;
  checkedAt: Date | undefined;
  now: Date;
  timeZone?: string;
  /** "home", or the short name of another place being looked at */
  where: string;
  /** the severe layout: add the time left and when the warned storm reaches home */
  severe?: { home: Home };
}

/** The first thing on screen: is anything in effect for home right now? */
export function StatusBand({ data, error, checkedAt, now, timeZone, where, severe }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const views = data ? rankAlerts(data.alerts) : [];
  const lead = views[0];
  const others = views.slice(1);
  const arrival = useArrival(severe ? lead : null, severe?.home ?? null, now, timeZone);

  if (!data) {
    // unknown alert state stays big: it matters as much as an alert would
    return error ? (
      <section className="status" aria-live="polite">
        <p className="status__title">Alerts unavailable</p>
        <p className="problem">{error.message}. Trying again every minute.</p>
      </section>
    ) : (
      <section className="status status--calm" aria-live="polite">
        <p className="status__calm">Checking alerts for {where}</p>
      </section>
    );
  }

  const stamp = <Freshness at={checkedAt} now={now} label="Checked" staleAfter={5} oldAfter={15} />;

  if (!lead) {
    // nothing in effect: still the first thing on screen, but one quiet line
    return (
      <section className="status status--calm" aria-live="polite">
        <p className="status__calm">
          <span className="status__calm-title">No alerts for {where}</span>
          <Freshness at={checkedAt} now={now} label="checked" staleAfter={5} oldAfter={15} inline />
        </p>
        {error && <p className="problem">Latest check failed: {error.message}</p>}
      </section>
    );
  }

  const leadOpen = open === lead.alert.id;
  const toggle = (id: string) => setOpen(open === id ? null : id);
  return (
    <section aria-live="assertive">
      <div className="status status--alert" style={{ background: lead.color, color: lead.ink }}>
        <p className="status__title">{lead.title}</p>
        <p className="status__until">
          {severe ? (
            <span>
              {timeLeft(alertEnd(lead), now)}, until {untilTime(alertEnd(lead), now, timeZone)}
            </span>
          ) : (
            <span>Until {untilTime(alertEnd(lead), now, timeZone)}</span>
          )}
          <span className="status__sender">{lead.alert.sender}</span>
        </p>
        {arrival && (
          <p className="status__storm">
            <strong>{arrival.headline}.</strong> {arrival.sub.replace(/\.$/, '')}.
          </p>
        )}
        {lead.tags.length > 0 && (
          <ul className="status__tags">
            {lead.tags.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
        <button className="status__toggle" aria-expanded={leadOpen} onClick={() => toggle(lead.alert.id)}>
          {leadOpen ? 'Hide the full text' : 'Read the full text'}
        </button>
        {leadOpen && <AlertText view={lead} />}
      </div>

      {others.length > 0 && (
        <ul className="alert-list" aria-label={`Other alerts for ${where}`}>
          {others.map((v) => (
            <AlertRow
              key={v.alert.id}
              view={v}
              open={open === v.alert.id}
              onToggle={() => toggle(v.alert.id)}
              now={now}
              timeZone={timeZone}
            />
          ))}
        </ul>
      )}
      <div className="status__stamp">{stamp}</div>
    </section>
  );
}
