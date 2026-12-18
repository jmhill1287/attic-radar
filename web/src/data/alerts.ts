// Ranking and presentation of NWS alerts: which one leads, what color it is, and
// the impact tags NWS puts in the CAP parameters.
import { distanceToKm } from '../lib/geo';
import { ALERT_COLORS } from './alertColors';
import type { Alert } from './nws';

export interface AlertView {
  alert: Alert;
  /** event name, upgraded to the emergency / PDS wording when the tags say so */
  title: string;
  color: string;
  /** text color that stays readable on `color` */
  ink: string;
  rank: number;
  tags: string[];
  /** warnings that take over the screen (severe mode), by what to shelter from */
  shelter: Shelter | null;
  /** watches that bring up the severe layout on the Now screen */
  watch: boolean;
  /** the made-up warning from Settings > Practice */
  practice: boolean;
  /**
   * Stays the same across a warning's updates (NWS gives each update a new id):
   * office, hazard and event number from the VTEC string, plus the title, so an
   * upgrade to a tornado emergency counts as new.
   */
  key: string;
}

export type Shelter = 'tornado' | 'wind' | 'flood';

export const PRACTICE_PREFIX = 'practice:';

function vtecKey(a: Alert) {
  // "/O.CON.KBMX.TO.W.0029.000000T0000Z-230112T1945Z/" → "KBMX.TO.W.0029"
  const m = a.parameters.VTEC?.[0]?.match(/^\/\w\.\w+\.(\w{4}\.\w{2}\.\w\.\d{4})\./);
  return m ? m[1] : a.id;
}

const param = (a: Alert, key: string) => a.parameters[key]?.[0] ?? '';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Black or white, whichever has more contrast on the background. */
export function inkFor(hex: string) {
  const l = luminance(hex);
  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? '#000000' : '#FFFFFF';
}

const SEVERITY_RANK: Record<string, number> = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };

export function viewAlert(a: Alert): AlertView {
  const known = ALERT_COLORS[a.event];
  const text = `${a.description} ${a.nwsHeadline}`.toUpperCase();
  let title = a.event;
  let rank = known ? known.priority : 200 + (SEVERITY_RANK[a.severity] ?? 4);
  const tags: string[] = [];

  const tornadoThreat = param(a, 'tornadoDamageThreat');
  const stormThreat = param(a, 'thunderstormDamageThreat');
  const floodThreat = param(a, 'flashFloodDamageThreat');

  if (a.event === 'Tornado Warning') {
    if (tornadoThreat === 'CATASTROPHIC' || text.includes('TORNADO EMERGENCY')) {
      title = 'Tornado Emergency';
      rank = -2;
    } else if (tornadoThreat === 'CONSIDERABLE') {
      title = 'Tornado Warning, particularly dangerous situation';
      rank = 0.5;
    }
  }
  if (a.event === 'Flash Flood Warning' && (floodThreat === 'CATASTROPHIC' || text.includes('FLASH FLOOD EMERGENCY'))) {
    title = 'Flash Flood Emergency';
    rank = -1;
  }
  if (a.event === 'Severe Thunderstorm Warning' && stormThreat === 'DESTRUCTIVE') {
    title = 'Destructive Severe Thunderstorm Warning';
    rank = 1.5;
  }
  if (/PARTICULARLY DANGEROUS SITUATION/.test(text) && a.event.endsWith('Watch')) {
    title = `${a.event}, particularly dangerous situation`;
    rank -= 0.5;
  }

  const detection = param(a, 'tornadoDetection');
  if (detection) tags.push(detection === 'OBSERVED' ? 'Tornado observed' : `Tornado ${detection.toLowerCase()}`);
  if (tornadoThreat) tags.push(`Damage threat: ${tornadoThreat.toLowerCase()}`);
  if (stormThreat) tags.push(`Damage threat: ${stormThreat.toLowerCase()}`);
  if (floodThreat) tags.push(`Flood threat: ${floodThreat.toLowerCase()}`);
  const gust = param(a, 'maxWindGust');
  if (gust) tags.push(`Wind gusts ${gust.replace(/MPH/i, 'mph')}`);
  const hail = param(a, 'maxHailSize');
  // NWS writes this as "1.00", "Up to .75" or "<.75"
  const hailInches = Number(hail.match(/\d*\.?\d+/)?.[0]);
  if (hailInches > 0) {
    const size = `${hailInches.toFixed(2)} in`;
    tags.push(/up to|</i.test(hail) ? `Hail up to ${size}` : `Hail ${size}`);
  }

  // NWS has no separate color for a tornado emergency; use dark magenta so it can't be
  // mistaken for an ordinary (red) tornado warning, as most radar apps do
  const color = title === 'Tornado Emergency' ? '#8B008B' : known?.color ?? '#C0C7CF';

  const shelter: Shelter | null =
    a.event === 'Tornado Warning'
      ? 'tornado'
      : a.event === 'Extreme Wind Warning' || title === 'Destructive Severe Thunderstorm Warning'
        ? 'wind'
        : title === 'Flash Flood Emergency'
          ? 'flood'
          : null;
  const watch = a.event === 'Tornado Watch' || a.event === 'Severe Thunderstorm Watch';
  const practice = a.id.startsWith(PRACTICE_PREFIX);
  // each practice run starts fresh (its issue time moves with it)
  const key = practice ? `practice ${a.sent.toISOString()} ${title}` : `${vtecKey(a)} ${title}`;
  if (practice) title = `Practice: ${title}`;
  return { alert: a, title, color, ink: inkFor(color), rank, tags, shelter, watch, practice, key };
}

export function rankAlerts(alerts: Alert[]): AlertView[] {
  return alerts.map(viewAlert).sort((x, y) => x.rank - y.rank || y.alert.sent.getTime() - x.alert.sent.getTime());
}

/** When an alert stops being in effect: the event's end, else when the message expires. */
export function alertEnd(v: AlertView) {
  return v.alert.ends ?? v.alert.expires;
}

const KM_PER_MILE = 1.609344;

/** Miles from a place to the nearest edge of an alert's area (0 inside it), or Infinity when it has no outline. */
export function milesFrom(v: AlertView, place: { lat: number; lon: number }) {
  return v.alert.geometry ? distanceToKm(v.alert.geometry, place.lon, place.lat) / KM_PER_MILE : Infinity;
}

/** "Davidson, TN; Cheatham, TN; …" → the first three, and how many more */
export function shortArea(areaDesc: string) {
  const parts = areaDesc.split(';').map((s) => s.trim());
  return parts.length > 3 ? `${parts.slice(0, 3).join(', ')} and ${parts.length - 3} more` : parts.join(', ');
}
