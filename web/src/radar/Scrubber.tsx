import { useRef, type KeyboardEvent, type PointerEvent } from 'react';

interface Props {
  times: Date[];
  /** the notch that comes from the real-time feed, drawn as a ring */
  liveIndex?: number;
  index: number;
  onChange: (index: number) => void;
  label: string;
}

/**
 * Loop timeline. Each scan is a notch placed by its real time, so the gaps show when
 * the radar changes scan modes or a scan is missing. Drag, tap or use arrow keys.
 */
export function Scrubber({ times, liveIndex, index, onChange, label }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const t0 = times[0]?.getTime() ?? 0;
  const span = Math.max(1, (times[times.length - 1]?.getTime() ?? 0) - t0);
  const pct = (t: Date) => (times.length < 2 ? 100 : ((t.getTime() - t0) / span) * 100);

  const pick = (clientX: number) => {
    const rect = track.current!.getBoundingClientRect();
    const target = t0 + ((clientX - rect.left) / rect.width) * span;
    let best = 0;
    times.forEach((t, i) => {
      if (Math.abs(t.getTime() - target) < Math.abs(times[best].getTime() - target)) best = i;
    });
    if (best !== index) onChange(best);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    pick(e.clientX);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) pick(e.clientX);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onChange(Math.max(0, index - 1));
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onChange(Math.min(times.length - 1, index + 1));
    else if (e.key === 'Home') onChange(0);
    else if (e.key === 'End') onChange(times.length - 1);
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={track}
      className="scrub"
      role="slider"
      tabIndex={0}
      aria-label="Scan time"
      aria-valuemin={0}
      aria-valuemax={Math.max(0, times.length - 1)}
      aria-valuenow={index}
      aria-valuetext={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onKeyDown={onKeyDown}
    >
      <span className="scrub__track" aria-hidden="true" />
      {times.map((t, i) => (
        <span
          key={t.getTime()}
          className={`scrub__tick${i === index ? ' scrub__tick--current' : ''}${i === liveIndex ? ' scrub__tick--live' : ''}`}
          style={{ left: `${pct(t)}%` }}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}
