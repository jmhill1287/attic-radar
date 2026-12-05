import { useState } from 'react';
import { rankAlerts, type AlertView } from '../data/alerts';
import type { Alerts } from '../data/nws';
import { untilTime } from '../lib/format';
import { Freshness } from './Freshness';

interface Props {
  data: Alerts | undefined;
  error: Error | null;
  checkedAt: Date | undefined;
  now: Date;
  timeZone?: string;
}

function endOf(v: AlertView) {
  return v.alert.ends ?? v.alert.expires;
}

function AlertText({ view }: { view: AlertView }) {
  const { alert } = view;
  return (
    <div className="alert-text">
      {alert.instruction && (
        <>
          <h3>What to do</h3>
          <p>{alert.instruction.replace(/\s*\n\s*/g, ' ')}</p>
        </>
      )}
      <h3>Details</h3>
      {alert.description
        .split(/\n\s*\n/)
        .map((para, i) => <p key={i}>{para.replace(/\s*\n\s*/g, ' ')}</p>)}
      <p className="alert-text__meta">
        Issued by {alert.sender} for {alert.areaDesc}
      </p>
    </div>
  );
}

/** The first thing on screen: is anything in effect for home right now? */
export function StatusBand({ data, error, checkedAt, now, timeZone }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const views = data ? rankAlerts(data.alerts) : [];
  const lead = views[0];
  const others = views.slice(1);

  if (!data) {
    return (
      <section className="status" aria-live="polite">
        <p className="status__title">{error ? 'Alerts unavailable' : 'Checking alerts'}</p>
        {error && <p className="problem">{error.message}. Trying again every minute.</p>}
      </section>
    );
  }

  const stamp = <Freshness at={checkedAt} now={now} label="Checked" staleAfter={5} oldAfter={15} />;

  if (!lead) {
    return (
      <section className="status" aria-live="polite">
        <p className="status__title">No alerts for home</p>
        {stamp}
        {error && <p className="problem">Latest check failed: {error.message}</p>}
      </section>
    );
  }

  const leadOpen = open === lead.alert.id;
  return (
    <section aria-live="assertive">
      <div className="status status--alert" style={{ background: lead.color, color: lead.ink }}>
        <p className="status__title">{lead.title}</p>
        <p className="status__until">
          Until {untilTime(endOf(lead), now, timeZone)}
          <span className="status__sender">{lead.alert.sender}</span>
        </p>
        {lead.tags.length > 0 && (
          <ul className="status__tags">
            {lead.tags.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
        <button className="status__toggle" aria-expanded={leadOpen} onClick={() => setOpen(leadOpen ? null : lead.alert.id)}>
          {leadOpen ? 'Hide the full text' : 'Read the full text'}
        </button>
        {leadOpen && <AlertText view={lead} />}
      </div>

      {others.length > 0 && (
        <ul className="also" aria-label="Other alerts for home">
          {others.map((v) => {
            const isOpen = open === v.alert.id;
            return (
              <li key={v.alert.id} className="also__item">
                <button className="also__row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : v.alert.id)}>
                  <span className="also__swatch" style={{ background: v.color }} aria-hidden="true" />
                  <span className="also__title">{v.title}</span>
                  <span className="also__until">until {untilTime(endOf(v), now, timeZone)}</span>
                </button>
                {isOpen && <AlertText view={v} />}
              </li>
            );
          })}
        </ul>
      )}
      <div className="status__stamp">{stamp}</div>
    </section>
  );
}
