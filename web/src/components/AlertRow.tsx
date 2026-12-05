import type { ReactNode } from 'react';
import type { AlertView } from '../data/alerts';
import { untilTime } from '../lib/format';

/** The issued NWS text, with "What to do" first. Shown as issued, never rewritten. */
export function AlertText({ view }: { view: AlertView }) {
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
      {alert.description.split(/\n\s*\n/).map((para, i) => (
        <p key={i}>{para.replace(/\s*\n\s*/g, ' ')}</p>
      ))}
      <p className="alert-text__meta">
        Issued by {alert.sender} for {alert.areaDesc}
      </p>
    </div>
  );
}

export function alertEnd(v: AlertView) {
  return v.alert.ends ?? v.alert.expires;
}

interface RowProps {
  view: AlertView;
  open: boolean;
  onToggle: () => void;
  now: Date;
  timeZone?: string;
  /** shown under the title, e.g. the counties or the distance from home */
  where?: string;
  /** extra controls under the text when open, e.g. "Show on map" */
  actions?: ReactNode;
}

export function AlertRow({ view, open, onToggle, now, timeZone, where, actions }: RowProps) {
  return (
    <li className="alert-row">
      <button className="alert-row__head" aria-expanded={open} onClick={onToggle}>
        <span className="alert-row__swatch" style={{ background: view.color }} aria-hidden="true" />
        <span className="alert-row__main">
          <span className="alert-row__title">{view.title}</span>
          {where && <span className="alert-row__where">{where}</span>}
        </span>
        <span className="alert-row__until">until {untilTime(alertEnd(view), now, timeZone)}</span>
      </button>
      {open && (
        <div className="alert-row__body">
          {view.tags.length > 0 && (
            <ul className="alert-row__tags">
              {view.tags.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          <AlertText view={view} />
          {actions}
        </div>
      )}
    </li>
  );
}
