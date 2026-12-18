import type { TempUnit, WindUnit } from './settings';

// ── units ──────────────────────────────────────────────────────────────────

export function cToUnit(c: number, unit: TempUnit) {
  return unit === 'F' ? (c * 9) / 5 + 32 : c;
}

export function fToUnit(f: number, unit: TempUnit) {
  return unit === 'F' ? f : ((f - 32) * 5) / 9;
}

export function temp(value: number | null | undefined) {
  return value == null ? '–' : `${Math.round(value)}°`;
}

/** A chance of precipitation to the nearest 5%; null under 10%, which isn't worth a mention. */
export const chanceText = (c: number | null) => (c != null && c >= 10 ? `${Math.round(c / 5) * 5}%` : null);

const WIND_FROM_KMH: Record<WindUnit, number> = { mph: 0.621371, kmh: 1, kt: 0.539957 };
const WIND_FROM_MPH: Record<WindUnit, number> = { mph: 1, kmh: 1.609344, kt: 0.868976 };
export const WIND_LABEL: Record<WindUnit, string> = { mph: 'mph', kmh: 'km/h', kt: 'kt' };

export function kmhToUnit(kmh: number, unit: WindUnit) {
  return kmh * WIND_FROM_KMH[unit];
}

/** NWS forecast wind strings are like "5 to 10 mph"; convert the numbers in place. */
export function convertWindText(text: string, unit: WindUnit) {
  if (unit === 'mph') return text;
  return text.replace(/(\d+)/g, (n) => String(Math.round(Number(n) * WIND_FROM_MPH[unit]))).replace('mph', WIND_LABEL[unit]);
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export function compass(degrees: number) {
  return COMPASS[Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16];
}

/** Rain (liquid) in inches with °F, millimetres with °C. */
export function rainAmount(mm: number, unit: TempUnit) {
  if (unit === 'F') {
    const inches = mm / 25.4;
    return inches > 0 && inches < 0.01 ? 'Under 0.01 in' : `${inches.toFixed(2)} in`;
  }
  return mm > 0 && mm < 0.1 ? 'Under 0.1 mm' : `${mm < 10 ? mm.toFixed(1) : Math.round(mm)} mm`;
}

/** Snow depth in inches with °F, centimetres with °C. */
export function snowAmount(cm: number, unit: TempUnit) {
  const v = unit === 'F' ? cm / 2.54 : cm;
  const label = unit === 'F' ? 'in' : 'cm';
  return v > 0 && v < 0.1 ? `Under 0.1 ${label}` : `${v < 10 ? v.toFixed(1) : Math.round(v)} ${label}`;
}

/** Pressure in inches of mercury with °F, hectopascals with °C. */
export function pressure(hpa: number, unit: TempUnit) {
  return unit === 'F' ? `${(hpa / 33.86389).toFixed(2)} inHg` : `${Math.round(hpa)} hPa`;
}

// ── time ───────────────────────────────────────────────────────────────────

export function clockTime(date: Date, timeZone?: string) {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
}

export function hourLabel(date: Date, timeZone?: string) {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', timeZone }).replace(':00', '').replace(' ', ' ');
}

export function weekday(date: Date, timeZone?: string) {
  return date.toLocaleDateString('en-US', { weekday: 'short', timeZone });
}

function sameLocalDay(a: Date, b: Date, timeZone?: string) {
  const f = (d: Date) => d.toLocaleDateString('en-US', { timeZone });
  return f(a) === f(b);
}

/** "4:45 PM" today, "Sun 4:45 PM" on another day. */
export function untilTime(date: Date, now: Date, timeZone?: string) {
  const time = clockTime(date, timeZone);
  return sameLocalDay(date, now, timeZone) ? time : `${weekday(date, timeZone)} ${time}`;
}

export function age(from: Date, now: Date) {
  const seconds = Math.max(0, Math.round((now.getTime() - from.getTime()) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ${minutes % 60 ? `${minutes % 60} min ` : ''}ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}
