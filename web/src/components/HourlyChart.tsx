// The next 24 hours as beads on strings: each bead is an hour's temperature, hung from a rail
// that shows the sky. The rail breaks where the weather changes, with an icon over each
// stretch. Rain chance stands at the foot, and night is shaded. Drag, tap or use the arrow
// keys to read any hour.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { conditionLabel } from '../data/forecast/conditions';
import { localParts } from '../data/forecast/days';
import { hoursFrom, type Everyday } from '../data/forecast/everyday';
import type { HourWx } from '../data/forecast/types';
import { chanceText, clockTime, cToUnit, hourLabel, temp, weekday } from '../lib/format';
import { chanceOf, ICON, nights, stretches, stretchLabels, sunEvents, sunIn } from '../lib/hourly';
import type { Settings } from '../lib/settings';
import { tempColor } from '../lib/tempColor';
import { useWidth } from '../lib/useWidth';
import { Loading } from './Forecasts';
import { Freshness } from './Freshness';
import { WxIcon } from './WxIcon';

const HOUR = 3_600_000;

// top to bottom, in px: icons, rail, beads, rain chance (only when there is some), hours
const RAIL = 31;
const WARMEST = 69;
const COLDEST = 115;
const BEAD_H = 20;
const DRY_FOOT = 148;
const WET_FOOT = 186;
const BAR_H = 26;
const AXIS_H = 22;
/** the least the chart spans top to bottom (about 10 °F), so a steady day looks steady */
const MIN_SPAN_C = 5.5;

interface ChartProps {
  hours: HourWx[];
  e: Everyday;
  settings: Settings;
  now: Date;
}

function Chart({ hours, e, settings, now }: ChartProps) {
  const { ref, width } = useWidth();
  // the hour being read, by time, so it stays put when the chart moves on an hour; null is now
  const [picked, setPicked] = useState<number | null>(null);
  const before = useRef<number | null>(null);
  const tz = e.timeZone;

  const at = Math.max(0, hours.findIndex((h) => h.time.getTime() === picked));
  const pickHour = (i: number) => {
    const k = Math.max(0, Math.min(hours.length - 1, i));
    setPicked(k ? hours[k].time.getTime() : null);
  };

  const today = localParts(now, tz).date;
  const t = (h: HourWx) => temp(h.tempC == null ? null : cToUnit(h.tempC, settings.temp));
  const name = (h: HourWx, i: number) => {
    if (!i && h.time <= now) return 'Now';
    const hour = hourLabel(h.time, tz);
    return localParts(h.time, tz).date === today ? hour : `${weekday(h.time, tz)} ${hour}`;
  };
  const rain = (h: HourWx) => {
    const c = chanceText(h.precipChance);
    return c && `${c} ${chanceOf(h)}`;
  };

  const events = sunEvents(e.days);
  const sel = hours[at];
  const sun = sunIn(events, sel.time);
  const sunText = sun && `${sun.kind === 'sunrise' ? 'Sunrise' : 'Sunset'} ${clockTime(sun.at, tz)}`;
  const sky = sel.condition && conditionLabel(sel.condition, sel.isDay);

  const step = width / hours.length;
  const x = (i: number) => (i + 0.5) * step;
  const start = hours[0].time.getTime();
  const xTime = (ms: number) => Math.max(0, Math.min(width, x((ms - start) / HOUR)));

  const temps = hours.map((h) => h.tempC).filter((c): c is number => c != null);
  const lo = Math.min(...temps);
  const hi = Math.max(...temps);
  const span = Math.max(hi - lo, MIN_SPAN_C);
  const y = (c: number) => (WARMEST + COLDEST) / 2 - ((c - (lo + hi) / 2) / span) * (COLDEST - WARMEST);
  const hiAt = Math.max(0, hours.findIndex((h) => h.tempC === hi));
  const loAt = Math.max(0, hours.findIndex((h) => h.tempC === lo));

  const wet = hours.some((h) => chanceText(h.precipChance));
  const foot = wet ? WET_FOOT : DRY_FOOT;
  const top = Math.max(...hours.map((h) => h.precipChance ?? 0));
  const topHours = hours.flatMap((h, i) => ((h.precipChance ?? 0) === top ? [i] : []));
  const topAt = topHours[Math.floor(topHours.length / 2)];

  const runs = stretches(hours);
  const labels = width ? stretchLabels(runs, x, step, width) : [];
  const run = runs.findIndex((r) => at >= r.from && at <= r.to);

  const beadW = Math.min(13, step * 0.68);
  const every = hours.length > 12 ? 6 : 3;
  const inside = (i: number) => Math.max(14, Math.min(width - 14, x(i)));
  // the high and low are labeled, unless the readout is already showing them
  const showHi = at !== hiAt;
  const showLo = at !== loAt && t(hours[loAt]) !== t(hours[hiAt]);
  const hiY = y(hi) - BEAD_H / 2 - 6;
  /** strings start under the high's label instead of running through it */
  const stringTop = (i: number) => (showHi && i !== at && Math.abs(x(i) - inside(hiAt)) < 15 ? hiY + 5 : RAIL + 3);

  const pick = (ev: PointerEvent<SVGSVGElement>) => {
    const box = ev.currentTarget.getBoundingClientRect();
    pickHour(Math.floor((ev.clientX - box.left) / step));
  };
  const keys = (ev: KeyboardEvent<SVGSVGElement>) => {
    const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: hours.length - 1 }[ev.key];
    if (to == null) return;
    ev.preventDefault();
    pickHour(to);
  };

  return (
    <>
      <div className="hours__read">
        <span className="hours__temp">{t(sel)}</span>
        <span className="hours__what">
          <strong>{name(sel, at)}</strong>
          <span className="hours__sky">{sky}</span>
        </span>
        <span className="hours__more">
          {rain(sel) && <strong>{rain(sel)}</strong>}
          {sunText && <span className="hours__sky">{sunText}</span>}
        </span>
      </div>

      <div className="hours__plot" ref={ref} style={{ height: foot + AXIS_H }}>
        {width > 0 && temps.length > 0 && (
          <svg
            width={width}
            height={foot + AXIS_H}
            role="slider"
            tabIndex={0}
            aria-label={`Hour by hour, next ${hours.length} hours`}
            aria-valuemin={0}
            aria-valuemax={hours.length - 1}
            aria-valuenow={at}
            aria-valuetext={[name(sel, at), t(sel), sky, rain(sel), sunText].filter(Boolean).join(', ')}
            onPointerDown={(ev) => {
              before.current = picked;
              pick(ev);
            }}
            onPointerMove={pick}
            onPointerLeave={(ev) => ev.pointerType === 'mouse' && setPicked(null)}
            // the finger was scrolling the page, not reading an hour
            onPointerCancel={() => setPicked(before.current)}
            onKeyDown={keys}
            onBlur={() => setPicked(null)}
          >
            {nights(events, start, start + hours.length * HOUR, hours[0].isDay === false).map(([a, b]) => {
              const left = a <= start ? 0 : xTime(a);
              const right = b >= start + (hours.length - 0.5) * HOUR ? width : xTime(b);
              return <rect key={a} className="hours__night" x={left} y={RAIL} width={right - left} height={foot - RAIL} />;
            })}

            {runs.map((r, i) => (
              <line
                key={r.from}
                className={`hours__rail${i === run ? ' hours__rail--on' : ''}`}
                x1={x(r.from) - step / 2 + (r.from ? 3.5 : 1.5)}
                x2={x(r.to) + step / 2 - (r.to < hours.length - 1 ? 3.5 : 1.5)}
                y1={RAIL}
                y2={RAIL}
              />
            ))}
            {labels.map((l) => (
              <g key={l.at} className={`hours__stretch${l.at === run ? ' hours__stretch--on' : ''}`} transform={`translate(${l.x} 2)`}>
                <WxIcon condition={runs[l.at].condition} isDay={runs[l.at].isDay} size={ICON} labelled={false} />
                {l.text && (
                  <text x={ICON + 5} y={15}>
                    {l.text}
                  </text>
                )}
              </g>
            ))}

            {hours.map((h, i) => {
              const on = i === at;
              const chance = chanceText(h.precipChance) ? h.precipChance! : 0;
              const barW = Math.min(16, step - 3);
              const barH = (chance / 100) * BAR_H;
              const grow = on ? 2 : 0;
              return (
                <g key={h.time.getTime()}>
                  {h.tempC != null && (
                    <>
                      <line className={`hours__string${on ? ' hours__string--on' : ''}`} x1={x(i)} x2={x(i)} y1={Math.min(stringTop(i), y(h.tempC))} y2={y(h.tempC)} />
                      <rect
                        className={`hours__bead${on ? ' hours__bead--on' : ''}`}
                        x={x(i) - (beadW + grow) / 2}
                        y={y(h.tempC) - (BEAD_H + grow) / 2}
                        width={beadW + grow}
                        height={BEAD_H + grow}
                        rx={(beadW + grow) / 2}
                        fill={tempColor(h.tempC)}
                      />
                    </>
                  )}
                  {chance > 0 && (
                    <rect
                      className={`hours__rain${on ? ' hours__rain--on' : ''}`}
                      x={x(i) - barW / 2}
                      y={foot - 4 - barH}
                      width={barW}
                      height={barH}
                      rx={2}
                    />
                  )}
                </g>
              );
            })}

            {showHi && (
              <text className="hours__value" x={inside(hiAt)} y={hiY}>
                {t(hours[hiAt])}
              </text>
            )}
            {showLo && (
              <text className="hours__value" x={inside(loAt)} y={y(lo) + BEAD_H / 2 + 17}>
                {t(hours[loAt])}
              </text>
            )}
            {wet && (
              <text className="hours__chance" x={inside(topAt)} y={foot - 4 - (top / 100) * BAR_H - 5}>
                {chanceText(top)}
              </text>
            )}

            {hours.map((h, i) => {
              const hour = localParts(h.time, tz).hour;
              const first = !i;
              // leave "Now" room of its own
              if (!first && (hour % every || x(i) < 56 || x(i) > width - 14)) return null;
              return (
                <text key={i} className="hours__tick" x={first ? 0 : x(i)} y={foot + 16} textAnchor={first ? 'start' : 'middle'}>
                  {first ? (h.time <= now ? 'Now' : hourLabel(h.time, tz)) : hour ? hourLabel(h.time, tz) : weekday(h.time, tz)}
                </text>
              );
            })}
          </svg>
        )}
      </div>
    </>
  );
}

interface Props {
  e: Everyday | null;
  updated: Date | undefined;
  error: Error | null;
  settings: Settings;
  now: Date;
  /** how many hours, counting the one under way */
  count?: number;
  title?: string;
}

export function HourlyChart({ e, updated, error, settings, now, count = 24, title = 'Hourly' }: Props) {
  const hours = e ? hoursFrom(e.hours, now, count) : [];
  return (
    <section className="hours" aria-labelledby="hourly-h">
      <h2 id="hourly-h" className="section-title">{title}</h2>
      {!e || !hours.length ? (
        <Loading error={error} what="the hourly forecast" />
      ) : (
        <>
          <Chart hours={hours} e={e} settings={settings} now={now} />
          {updated && <Freshness at={updated} now={now} label="Updated" staleAfter={6 * 60} oldAfter={18 * 60} />}
        </>
      )}
    </section>
  );
}
