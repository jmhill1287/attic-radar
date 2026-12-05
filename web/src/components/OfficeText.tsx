import { useState, type ReactNode } from 'react';
import type { OfficeText as OfficeTextData } from '../data/nws';
import { clockTime } from '../lib/format';
import { Freshness } from './Freshness';

interface Props {
  text: OfficeTextData | null | undefined;
  error: Error | null;
  now: Date;
  timeZone?: string;
}

const BULLET = /^\s*[-*•]\s*/;

/** Paragraphs, with the forecasters' "-" bullet lines turned into real lists. */
function renderParagraphs(text: string) {
  const out: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      out.push(
        <ul key={`ul${out.length}`} className="office__list">
          {bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>,
      );
      bullets = [];
    }
  };
  for (const para of text.split('\n\n')) {
    if (BULLET.test(para)) {
      bullets.push(para.replace(BULLET, ''));
    } else {
      flush();
      out.push(<p key={`p${out.length}`}>{para}</p>);
    }
  }
  flush();
  return out;
}

export function OfficeText({ text, error, now, timeZone }: Props) {
  const [full, setFull] = useState(false);
  if (text === undefined) {
    return error ? (
      <section className="office" aria-labelledby="office-h">
        <h2 id="office-h" className="section-title">From your forecast office</h2>
        <p className="problem">{error.message}</p>
      </section>
    ) : null;
  }
  if (text === null) return null;

  return (
    <section className="office" aria-labelledby="office-h">
      <h2 id="office-h" className="section-title">{text.title}</h2>
      <h3 className="office__sub">{text.summaryTitle}</h3>
      <div className="office__body">{renderParagraphs(full ? text.full : text.summary)}</div>
      <button className="text-button" aria-expanded={full} onClick={() => setFull(!full)}>
        {full ? 'Show the summary' : `Read the full ${text.kind === 'HWO' ? 'outlook' : 'discussion'}`}
      </button>
      <Freshness
        at={text.issued}
        now={now}
        label={`${text.office} issued at ${clockTime(text.issued, timeZone)},`}
        staleAfter={12 * 60}
        oldAfter={30 * 60}
      />
    </section>
  );
}
