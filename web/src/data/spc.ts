// Storm Prediction Center convective outlooks, queried at a single point.
// spc.noaa.gov serves these GeoJSON files with CORS enabled.
import { contains, type Geometry } from '../lib/geo';
import { getJson } from './http';

const OUTLOOK = 'https://www.spc.noaa.gov/products/outlook';

export const CATEGORIES = [
  { code: 'TSTM', name: 'Thunderstorms', short: 'T', level: 0, fill: '#C1E9C1', stroke: '#55BB55' },
  { code: 'MRGL', name: 'Marginal', short: '1', level: 1, fill: '#66A366', stroke: '#005500' },
  { code: 'SLGT', name: 'Slight', short: '2', level: 2, fill: '#FFE066', stroke: '#DDAA00' },
  { code: 'ENH', name: 'Enhanced', short: '3', level: 3, fill: '#FFA366', stroke: '#FF6600' },
  { code: 'MDT', name: 'Moderate', short: '4', level: 4, fill: '#E06666', stroke: '#CC0000' },
  { code: 'HIGH', name: 'High', short: '5', level: 5, fill: '#EE99EE', stroke: '#CC00CC' },
] as const;

export type Category = (typeof CATEGORIES)[number];

export interface Feature {
  geometry: Geometry | null;
  properties: { LABEL: string; LABEL2: string; DN: number; VALID: string; EXPIRE: string; ISSUE: string };
}
export interface Collection {
  type?: string;
  features: Feature[];
}

export interface HazardRisk {
  /** probability within 25 miles, e.g. 5 for 5%; 0 when home is outside every contour */
  percent: number;
  /** Conditional Intensity Group (1–3), or 0 */
  intensityGroup: number;
}

export interface DayRisk {
  day: 1 | 2 | 3;
  category: Category | null;
  valid: Date;
  expires: Date;
  issued: Date;
  tornado?: HazardRisk;
  wind?: HazardRisk;
  hail?: HazardRisk;
}

function spcTime(s: string) {
  // "202612051300" (UTC)
  return new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +s.slice(10, 12)));
}

export function times(c: Collection) {
  const p = c.features[0]?.properties;
  return p
    ? { valid: spcTime(p.VALID), expires: spcTime(p.EXPIRE), issued: spcTime(p.ISSUE) }
    : { valid: new Date(NaN), expires: new Date(NaN), issued: new Date(NaN) };
}

export function categoryAt(c: Collection, lon: number, lat: number): Category | null {
  let best: Category | null = null;
  for (const f of c.features) {
    const cat = CATEGORIES.find((x) => x.code === f.properties.LABEL);
    if (cat && (!best || cat.level > best.level) && contains(f.geometry, lon, lat)) best = cat;
  }
  return best;
}

export function hazardAt(c: Collection, lon: number, lat: number): HazardRisk {
  const risk: HazardRisk = { percent: 0, intensityGroup: 0 };
  for (const f of c.features) {
    if (!contains(f.geometry, lon, lat)) continue;
    const label = f.properties.LABEL;
    if (label.startsWith('CIG')) risk.intensityGroup = Math.max(risk.intensityGroup, Number(label.slice(3)) || 0);
    else if (!label.startsWith('SIG')) risk.percent = Math.max(risk.percent, Math.round(Number(label) * 100) || 0);
  }
  return risk;
}

export async function getRisk(lat: number, lon: number): Promise<DayRisk[]> {
  const load = (name: string) => getJson<Collection>(`${OUTLOOK}/${name}.lyr.geojson`, 'application/json');
  const [d1, torn, wind, hail, d2, d3] = await Promise.allSettled([
    load('day1otlk_cat'),
    load('day1otlk_torn'),
    load('day1otlk_wind'),
    load('day1otlk_hail'),
    load('day2otlk_cat'),
    load('day3otlk_cat'),
  ]);
  const ok = <T,>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? r.value : null);

  const days: DayRisk[] = [];
  const day1 = ok(d1);
  if (!day1) throw new Error('SPC Day 1 outlook did not load');
  const hazard = (r: PromiseSettledResult<Collection>) => {
    const c = ok(r);
    return c ? hazardAt(c, lon, lat) : undefined;
  };
  days.push({
    day: 1,
    category: categoryAt(day1, lon, lat),
    ...times(day1),
    tornado: hazard(torn),
    wind: hazard(wind),
    hail: hazard(hail),
  });
  for (const [day, r] of [[2, d2], [3, d3]] as const) {
    const c = ok(r);
    if (c) days.push({ day, category: categoryAt(c, lon, lat), ...times(c) });
  }
  return days;
}

// ── full outlooks for the Outlook screen ───────────────────────────────────

export type Hazard = 'cat' | 'torn' | 'wind' | 'hail' | 'prob';

export const HAZARD_NAMES: Record<Hazard, string> = {
  cat: 'Categorical',
  torn: 'Tornado',
  wind: 'Wind',
  hail: 'Hail',
  prob: 'Any severe',
};

export function hazardsForDay(day: number): Hazard[] {
  return day <= 2 ? ['cat', 'torn', 'wind', 'hail'] : day === 3 ? ['cat', 'prob'] : ['prob'];
}

export function outlookUrl(day: number, hazard: Hazard) {
  if (day >= 4) return `https://www.spc.noaa.gov/products/exper/day4-8/day${day}prob.lyr.geojson`;
  return `${OUTLOOK}/day${day}otlk_${hazard}.lyr.geojson`;
}

/** SPC's own page for the outlook, for the full discussion text. */
export function outlookPage(day: number) {
  return day >= 4 ? 'https://www.spc.noaa.gov/products/exper/day4-8/' : `${OUTLOOK}/day${day}otlk.html`;
}

export interface Outlook {
  day: number;
  hazard: Hazard;
  /** probability or category areas, lowest first */
  areas: Collection;
  /** conditional intensity areas (CIG1–3), drawn as hatching */
  intensity: Collection;
  valid: Date;
  expires: Date;
  issued: Date;
}

const isCig = (f: Feature) => f.properties.LABEL?.startsWith('CIG');
const hasShape = (f: Feature) => !!f.geometry && f.geometry.type !== 'GeometryCollection';

export async function getOutlook(day: number, hazard: Hazard): Promise<Outlook> {
  const c = await getJson<Collection>(outlookUrl(day, hazard), 'application/json');
  const shaped = c.features.filter(hasShape).filter((f) => !f.properties.LABEL?.startsWith('SIG'));
  return {
    day,
    hazard,
    areas: { type: 'FeatureCollection', features: shaped.filter((f) => !isCig(f)) },
    intensity: { type: 'FeatureCollection', features: shaped.filter(isCig) },
    ...times(c),
  };
}

export interface WeekDay {
  day: number;
  valid: Date;
  /** categorical level at home for days 1–3 */
  category?: Category | null;
  /** chance of severe storms at home for days 4–8 (15 or 30), 0 if none */
  percent?: number;
  fill?: string;
}

/** Home's risk for each of the next 8 days: categorical for days 1–3, probability for 4–8. */
export async function getWeekAtHome(lat: number, lon: number): Promise<WeekDay[]> {
  const days = [1, 2, 3, 4, 5, 6, 7, 8];
  const results = await Promise.allSettled(
    days.map((day) => getJson<Collection>(outlookUrl(day, day <= 3 ? 'cat' : 'prob'), 'application/json')),
  );
  const week: WeekDay[] = [];
  let day1Valid: Date | null = null;
  results.forEach((r, i) => {
    const day = days[i];
    if (r.status !== 'fulfilled') return;
    const c = r.value;
    let { valid } = times(c);
    if (day === 1) day1Valid = valid;
    if (Number.isNaN(valid.getTime()) && day1Valid) valid = new Date(day1Valid.getTime() + (day - 1) * 86_400_000);
    if (day <= 3) {
      const category = categoryAt(c, lon, lat);
      week.push({ day, valid, category, fill: category?.fill });
    } else {
      let percent = 0;
      let fill: string | undefined;
      for (const f of c.features) {
        const p = Math.round(Number(f.properties.LABEL) * 100);
        if (p > percent && contains(f.geometry, lon, lat)) {
          percent = p;
          fill = (f.properties as any).fill;
        }
      }
      week.push({ day, valid, percent, fill });
    }
  });
  // Days 4–8 come from a separate SPC product that is sometimes days old. Drop any
  // day that has already ended or that Days 1–3 already cover.
  const lastShortRange = Math.max(...week.filter((d) => d.day <= 3).map((d) => d.valid.getTime()));
  return week.filter(
    (d) => d.day <= 3 || (d.valid.getTime() > lastShortRange && d.valid.getTime() + 86_400_000 > Date.now()),
  );
}
