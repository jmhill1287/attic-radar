// Storm motion from a warning's eventMotionDescription, and when it comes closest to home.
//
// NWS writes it as "2023-01-12T18:59:00-00:00...storm...238DEG...45KT...32.66,-86.48":
// the time of the position, the direction the storm is moving FROM, its speed in knots,
// and one position (a cell) or several (a line of storms, west to east or north to south).

const R = 6371;
const toRad = Math.PI / 180;
const KM_PER_MILE = 1.609344;

export interface StormMotion {
  time: Date;
  /** compass bearing the storm is moving toward */
  bearing: number;
  kmh: number;
  /** [lon, lat] */
  points: [number, number][];
}

export function parseMotion(text: string | undefined): StormMotion | null {
  const m = text?.match(/^(.+?)\.\.\.[^.]*\.\.\.(\d+)DEG\.\.\.(\d+)KT\.\.\.(.+)$/);
  if (!m) return null;
  const time = new Date(m[1]);
  const points = m[4]
    .trim()
    .split(/\s+/)
    .map((pair) => pair.split(',').map(Number))
    .filter((p) => p.length === 2 && p.every(Number.isFinite))
    .map(([lat, lon]) => [lon, lat] as [number, number]);
  if (Number.isNaN(time.getTime()) || !points.length) return null;
  return { time, bearing: (Number(m[2]) + 180) % 360, kmh: Number(m[3]) * 1.852, points };
}

/** [lon, lat] → km east / north of `origin` (fine over the size of a warning) */
function local(origin: { lat: number; lon: number }, lon: number, lat: number): [number, number] {
  return [(lon - origin.lon) * toRad * R * Math.cos(origin.lat * toRad), (lat - origin.lat) * toRad * R];
}

const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
export const compassWord = (bearing: number) => COMPASS[Math.round((((bearing % 360) + 360) % 360) / 45) % 8];

export interface Approach {
  /** when the storm is closest to home */
  at: Date;
  /** how far from home it passes, in miles */
  miles: number;
  /** which side of home it passes on, when it doesn't pass over it */
  side: string | null;
  /** false once the closest point is behind the storm */
  coming: boolean;
}

/**
 * Projects the storm forward in a straight line at constant speed, as NWS does for the
 * warning's "locations impacted" list. A line of storms is treated as a moving segment.
 */
export function approachHome(motion: StormMotion, home: { lat: number; lon: number }): Approach | null {
  if (motion.kmh <= 0) return null;
  const v: [number, number] = [Math.sin(motion.bearing * toRad), Math.cos(motion.bearing * toRad)];
  const pts = motion.points.map(([lon, lat]) => local(home, lon, lat));
  // home sits at the origin; follow it backwards in the storm's frame of reference
  let best: { km: number; along: number; point: [number, number] } | null = null;
  const consider = (p: [number, number]) => {
    const along = -(p[0] * v[0] + p[1] * v[1]);
    const closest: [number, number] = [p[0] + along * v[0], p[1] + along * v[1]];
    const km = Math.hypot(closest[0], closest[1]);
    if (!best || km < best.km) best = { km, along, point: closest };
  };
  pts.forEach(consider);
  // for a line, the nearest spot on the line as it sweeps by: project home onto each segment
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const d: [number, number] = [b[0] - a[0], b[1] - a[1]];
    // solve a + s·d + t·v = 0: the point s along the segment that reaches home after t km
    const det = d[0] * v[1] - d[1] * v[0];
    if (Math.abs(det) < 1e-9) continue;
    const s = (a[1] * v[0] - a[0] * v[1]) / det;
    if (s < 0 || s > 1) continue;
    const t = (a[0] * d[1] - a[1] * d[0]) / det;
    best = { km: 0, along: t, point: [0, 0] };
    break;
  }
  if (!best) return null;
  const { km, along, point } = best as { km: number; along: number; point: [number, number] };
  const miles = km / KM_PER_MILE;
  return {
    at: new Date(motion.time.getTime() + (along / motion.kmh) * 3_600_000),
    miles,
    side: miles < 2 ? null : compassWord((Math.atan2(point[0], point[1]) / toRad + 360) % 360),
    coming: along > 0,
  };
}

/** Moves a position `miles` along `bearing` (for building the practice warning). */
export function offset(lat: number, lon: number, bearing: number, miles: number): [number, number] {
  const δ = (miles * KM_PER_MILE) / R;
  const θ = bearing * toRad;
  const φ1 = lat * toRad;
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = lon * toRad + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return [φ2 / toRad, λ2 / toRad];
}
