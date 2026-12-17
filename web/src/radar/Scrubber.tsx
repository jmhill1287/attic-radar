import { useRef, type KeyboardEvent, type PointerEvent } from 'react';

interface Props {
  times: Date[];
  /** the notch that comes from the real-time feed, drawn as a ring */
  liveIndex?: number;
  index: number;
  onChange: (index: number) => void;
  label: string;
  /** where the forecast frames start; they get their own stretch of the track after "Now" */
  futureFrom?: number;
}

/** the share of the track for radar when a forecast follows it, and where the forecast starts */
const PAST_END = 30;
const FUTURE_START = 40;

/** Each notch's place along the track, 0 to 100. Radar and forecast are each spaced by time. */
export function notchPositions(times: Date[], futureFrom?: number): number[] {
  const spread = (list: Date[], from: number, to: number) => {
    if (list.length < 2) return list.map(() => to);
    const t0 = list[0].getTime();
    const span = Math.max(1, list[list.length - 1].getTime() - t0);
    return list.map((t) => from + ((t.getTime() - t0) / span) * (to - from));
  };
  if (futureFrom == null || futureFrom >= times.length) return spread(times, 0, 100);
  if (futureFrom <= 0) return spread(times, FUTURE_START, 100);
  const past = spread(times.slice(0, futureFrom), 0, PAST_END);
  const future = times.slice(futureFrom);
  return [...past, ...(future.length < 2 ? future.map(() => FUTURE_START) : spread(future, FUTURE_START, 100))];
}

/**
 * Loop timeline. Each scan is a notch placed by its real time, so the gaps show when
 * the radar changes scan modes or a scan is missing. Forecast frames follow on a dashed
 * stretch after "Now", with hollow notches. Drag, tap or use arrow keys.
 */
export function Scrubber({ times, liveIndex, index, onChange, label, futureFrom }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const positions = notchPositions(times, futureFrom);
  const hasFuture = futureFrom != null && futureFrom < times.length;
  const hasPast = !hasFuture || futureFrom > 0;

  const pick = (clientX: number) => {
    if (!times.length) return;
    const rect = track.current!.getBoundingClientRect();
    const at = ((clientX - rect.left) / rect.width) * 100;
    let best = 0;
    positions.forEach((p, i) => {
      if (Math.abs(p - at) < Math.abs(positions[best] - at)) best = i;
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
      {hasFuture ? (
        <>
          {hasPast && <span className="scrub__track" style={{ right: `${100 - PAST_END}%` }} aria-hidden="true" />}
          <span className="scrub__now" style={{ left: `${(PAST_END + FUTURE_START) / 2}%` }} aria-hidden="true">
            Now
          </span>
          <span className="scrub__track scrub__track--future" style={{ left: `${FUTURE_START}%` }} aria-hidden="true" />
        </>
      ) : (
        <span className="scrub__track" aria-hidden="true" />
      )}
      {times.map((t, i) => (
        <span
          key={`${i >= (futureFrom ?? Infinity) ? 'f' : 'p'}${t.getTime()}`}
          className={`scrub__tick${i >= (futureFrom ?? Infinity) ? ' scrub__tick--future' : ''}${
            i === index ? ' scrub__tick--current' : ''
          }${i === liveIndex ? ' scrub__tick--live' : ''}`}
          style={{ left: `${positions[i]}%` }}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}
