import { age } from '../lib/format';

interface Props {
  /** when the data was made (observation time, issue time) or fetched */
  at: Date | undefined;
  now: Date;
  label: string;
  /** minutes until the stamp turns amber, then red */
  staleAfter: number;
  oldAfter: number;
}

/** "Observed 12 min ago": every reading on screen shows its age. */
export function Freshness({ at, now, label, staleAfter, oldAfter }: Props) {
  if (!at || Number.isNaN(at.getTime())) return null;
  const minutes = (now.getTime() - at.getTime()) / 60_000;
  const level = minutes >= oldAfter ? 'old' : minutes >= staleAfter ? 'stale' : 'ok';
  return (
    <p className={`fresh${level === 'ok' ? '' : ` fresh--${level}`}`}>
      {label} {age(at, now)}
      {level === 'old' && ', may be out of date'}
    </p>
  );
}
