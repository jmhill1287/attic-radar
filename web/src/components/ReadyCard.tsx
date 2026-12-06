import { useState } from 'react';
import { READY_STEPS, useChecklist } from '../lib/checklist';
import { untilTime } from '../lib/format';
import type { ReadyReason } from '../lib/severe';
import { alertEnd } from './AlertRow';
import { Checklist } from './Checklist';

interface Props {
  reason: ReadyReason;
  now: Date;
  timeZone?: string;
}

/** Watch mode: a watch for home, or a big SPC day. Get ready now, while there's time. */
export function ReadyCard({ reason, now, timeZone }: Props) {
  const id = `ready ${reason.key}`;
  const { done } = useChecklist(id);
  const allDone = READY_STEPS.every((s) => done.includes(s));
  const [open, setOpen] = useState(!allDone);

  const why =
    reason.kind === 'watch' && reason.view
      ? `${reason.view.title} for home until ${untilTime(alertEnd(reason.view), now, timeZone)}.`
      : `The Storm Prediction Center gives home ${reason.text} today.`;

  return (
    <section className="ready" style={{ borderLeftColor: reason.color }} aria-labelledby="ready-h">
      <h2 id="ready-h" className="ready__title">
        Be ready
      </h2>
      <p className="ready__why">{why}</p>
      <p className="ready__note">
        If a warning comes, there may be only minutes. Doing these now makes taking shelter quick.
      </p>
      {open ? (
        <Checklist id={id} steps={READY_STEPS} label="Get-ready checklist" />
      ) : (
        <p className="ready__done">
          All done.{' '}
          <button className="text-button" onClick={() => setOpen(true)}>
            Show the list
          </button>
        </p>
      )}
    </section>
  );
}
