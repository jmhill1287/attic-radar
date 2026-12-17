// Every source's hourly temperature on one chart. The sources are thin gray lines (color is
// for hazards, DESIGN.md rule 1), the counted sources' range is shaded, and their middle
// value is the bold line. A crosshair names each source's value at the hour under the
// pointer, so no line needs a color to be told apart.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { HourConsensus } from '../data/forecast/consensus';
import type { Line } from '../data/forecast/compare';
import { SOURCES } from '../data/forecast/sources';
import type { SourceId } from '../data/forecast/types';
import { cToUnit, hourLabel, temp, weekday } from '../lib/format';
import type { TempUnit } from '../lib/settings';

const HOUR = 3_600_000;
const PLOT_H = 220;
const AXIS_H = 28;
const LEFT = 36;
const RIGHT = 12;
const TOP = 10;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

interface Props {
  lines: Line[];
  /** the counted sources' middle value and range, hour by hour */
  hourly: HourConsensus[];
  unit: TempUnit;
  timeZone: string;
  now: Date;
}

export function TempChart({ lines, hourly, unit, timeZone, now }: Props) {
  const { ref, width } = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const [focus, setFocus] = useState<SourceId | null>(null);
  const t = (c: number) => cToUnit(c, unit);

  const start = Math.floor((now.getTime() - HOUR) / HOUR) * HOUR + HOUR;
  const end = Math.max(...lines.flatMap((l) => l.points.map((p) => p.time)), start + HOUR);
  const middle = useMemo(
    () => hourly.filter((h) => h.temp && h.time.getTime() >= start && h.time.getTime() <= end),
    [hourly, start, end],
  );
  const hours = useMemo(() => {
    const out: number[] = [];
    for (let x = start; x <= end; x += HOUR) out.push(x);
    return out;
  }, [start, end]);

  // y range in the person's unit, padded out to whole gridlines
  const step = unit === 'F' ? 10 : 5;
  const values = lines.flatMap((l) => l.points.map((p) => t(p.c)));
  const lo = Math.floor(Math.min(...values) / step) * step;
  const hi = Math.ceil(Math.max(...values) / step) * step;
  const plotW = Math.max(0, width - LEFT - RIGHT);
  const x = (time: number) => LEFT + ((time - start) / (end - start)) * plotW;
  /** a value already in the person's unit */
  const yUnit = (v: number) => TOP + (1 - (v - lo) / Math.max(hi - lo, step)) * PLOT_H;
  const y = (c: number) => yUnit(t(c));
  const path = (pts: { time: number; c: number }[]) =>
    pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.time).toFixed(1)},${y(p.c).toFixed(1)}`).join('');

  if (!lines.length || !values.length) return null;

  const band =
    middle.length > 1
      ? `${path(middle.map((h) => ({ time: h.time.getTime(), c: h.temp!.max })))}L${[...middle]
          .reverse()
          .map((h) => `${x(h.time.getTime()).toFixed(1)},${y(h.temp!.min).toFixed(1)}`)
          .join('L')}Z`
      : null;
  const middleLine = path(middle.map((h) => ({ time: h.time.getTime(), c: h.temp!.median })));

  const yTicks: number[] = [];
  for (let v = lo; v <= hi; v += step) yTicks.push(v);
  // every 6 hours; midnight is named by its weekday
  const xTicks = hours.filter((h) => new Date(h).getUTCMinutes() === 0 && Number(hourLabel(new Date(h), timeZone).match(/^\d+/)?.[0]) % 6 === 0);

  const hovered = hover != null ? hours[hover] : null;
  const readout =
    hovered != null
      ? lines
          .map((l) => ({ source: l.source, p: l.points.find((p) => p.time === hovered) }))
          .filter((r): r is { source: SourceId; p: { time: number; c: number } } => !!r.p)
          .sort((a, b) => b.p.c - a.p.c)
      : [];
  const hoveredMiddle = hovered != null ? middle.find((h) => h.time.getTime() === hovered)?.temp : null;

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = start + ((e.clientX - box.left - LEFT) / plotW) * (end - start);
    setHover(Math.max(0, Math.min(hours.length - 1, Math.round((at - start) / HOUR))));
  };
  const keys = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const d = e.key === 'ArrowLeft' ? -1 : 1;
    setHover((h) => Math.max(0, Math.min(hours.length - 1, (h ?? -d) + d)));
  };

  const widest = middle.reduce<HourConsensus | null>(
    (w, h) => (!w || h.temp!.max - h.temp!.min > w.temp!.max - w.temp!.min ? h : w),
    null,
  );
  const summary =
    `Hourly temperatures from ${lines.length} forecasts for the next ${hours.length - 1} hours.` +
    (middle.length
      ? ` The middle value runs from ${temp(Math.round(t(Math.min(...middle.map((h) => h.temp!.median)))))} to ${temp(
          Math.round(t(Math.max(...middle.map((h) => h.temp!.median)))),
        )}.`
      : '') +
    (widest
      ? ` They’re furthest apart at ${hourLabel(widest.time, timeZone)} ${weekday(widest.time, timeZone)}: ${temp(
          Math.round(t(widest.temp!.min)),
        )} to ${temp(Math.round(t(widest.temp!.max)))}.`
      : '') +
    ' Use the left and right arrow keys to read each hour.';

  const tipLeft = hovered != null ? x(hovered) : 0;
  const tipOnLeft = tipLeft > width / 2;

  return (
    <div className="tempchart">
      <ul className="tempchart__legend">
        <li>
          <span className="tempchart__key tempchart__key--middle" aria-hidden="true" />
          Middle value
        </li>
        <li>
          <span className="tempchart__key tempchart__key--band" aria-hidden="true" />
          Range of the counted forecasts
        </li>
        <li>
          <span className="tempchart__key tempchart__key--line" aria-hidden="true" />
          Each forecast
        </li>
      </ul>

      <div className="tempchart__plot" ref={ref}>
        {width > 0 && (
          <svg
            width={width}
            height={TOP + PLOT_H + AXIS_H}
            role="img"
            aria-label={summary}
            tabIndex={0}
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
            onKeyDown={keys}
            onBlur={() => setHover(null)}
          >
            {yTicks.map((v) => (
              <g key={v}>
                <line className="tempchart__grid" x1={LEFT} x2={width - RIGHT} y1={yUnit(v)} y2={yUnit(v)} />
                <text className="tempchart__tick" x={LEFT - 8} y={yUnit(v)} dy="0.35em" textAnchor="end">
                  {v}°
                </text>
              </g>
            ))}
            {xTicks.map((h) => {
              const midnight = /^12\s?AM$/i.test(hourLabel(new Date(h), timeZone));
              return (
                <g key={h}>
                  <line className="tempchart__grid" x1={x(h)} x2={x(h)} y1={TOP} y2={TOP + PLOT_H} />
                  <text className="tempchart__tick" x={x(h)} y={TOP + PLOT_H + 20} textAnchor="middle">
                    {midnight ? weekday(new Date(h), timeZone) : hourLabel(new Date(h), timeZone)}
                  </text>
                </g>
              );
            })}

            {band && <path className="tempchart__band" d={band} />}
            {lines.map((l) => (
              <path
                key={l.source}
                className={`tempchart__line${focus === l.source ? ' tempchart__line--focus' : ''}`}
                d={path(l.points)}
              />
            ))}
            {middle.length > 1 && <path className="tempchart__middle" d={middleLine} />}

            {hovered != null && (
              <g>
                <line className="tempchart__crosshair" x1={x(hovered)} x2={x(hovered)} y1={TOP} y2={TOP + PLOT_H} />
                {hoveredMiddle && <circle className="tempchart__dot" cx={x(hovered)} cy={y(hoveredMiddle.median)} r={5} />}
              </g>
            )}
          </svg>
        )}

        {hovered != null && (
          <div
            className="tempchart__tip"
            style={tipOnLeft ? { right: width - tipLeft + 12 } : { left: tipLeft + 12 }}
            aria-live="polite"
          >
            <p className="tempchart__tip-time">
              {weekday(new Date(hovered), timeZone)} {hourLabel(new Date(hovered), timeZone)}
            </p>
            {hoveredMiddle && (
              <p className="tempchart__tip-middle">
                Middle {temp(Math.round(t(hoveredMiddle.median)))}
              </p>
            )}
            <ul>
              {readout.map((r) => (
                <li key={r.source} className={SOURCES[r.source].vote === 'no' ? 'tempchart__tip-uncounted' : undefined}>
                  <span>{SOURCES[r.source].label}</span>
                  <span>{temp(Math.round(t(r.p.c)))}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="tempchart__focus" role="group" aria-label="Pick out one forecast on the chart">
        {lines.map((l) => (
          <button
            key={l.source}
            className="tempchart__chip"
            aria-pressed={focus === l.source}
            onClick={() => setFocus(focus === l.source ? null : l.source)}
          >
            {SOURCES[l.source].label}
          </button>
        ))}
      </div>
    </div>
  );
}
