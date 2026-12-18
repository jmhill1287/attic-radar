import { age } from '../lib/format';

interface Props {
  /** when the data was made (observation time, issue time) or fetched */
  at: Date | undefined;
  now: Date;
  label: string;
  /** what to show while it's current; nothing unless the time itself is worth reading */
  current?: string;
  /** minutes until the stamp turns amber, then bold amber */
  staleAfter: number;
  oldAfter: number;
  /** inside a line of text instead of on its own */
  inline?: boolean;
}

/**
 * Silent while the data is current. Once it's older than it should be, says how old:
 * "Observed 2 hr ago" in amber, then in bold. So no stamp means nothing is stale.
 */
export function Freshness({ at, now, label, current, staleAfter, oldAfter, inline = false }: Props) {
  if (!at || Number.isNaN(at.getTime())) return null;
  const minutes = (now.getTime() - at.getTime()) / 60_000;
  const level = minutes >= oldAfter ? 'old' : minutes >= staleAfter ? 'stale' : 'ok';
  const Tag = inline ? 'span' : 'p';
  if (level === 'ok') return current ? <Tag className="fresh">{current}</Tag> : null;
  return (
    <Tag className={`fresh fresh--${level}`}>
      {label} {age(at, now)}
      {level === 'old' && ', may be out of date'}
    </Tag>
  );
}
