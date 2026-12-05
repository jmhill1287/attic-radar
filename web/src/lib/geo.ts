// Point-in-polygon for GeoJSON Polygon / MultiPolygon (ray casting, holes respected).

type Ring = number[][];
export type Geometry =
  | { type: 'Polygon'; coordinates: Ring[] }
  | { type: 'MultiPolygon'; coordinates: Ring[][] }
  | { type: 'GeometryCollection'; geometries: Geometry[] }
  | { type: string; coordinates?: unknown; geometries?: Geometry[] };

function inRing(lon: number, lat: number, ring: Ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inPolygon(lon: number, lat: number, rings: Ring[]) {
  if (!rings.length || !inRing(lon, lat, rings[0])) return false;
  return !rings.slice(1).some((hole) => inRing(lon, lat, hole));
}

export function contains(geometry: Geometry | null | undefined, lon: number, lat: number): boolean {
  if (!geometry) return false;
  switch (geometry.type) {
    case 'Polygon':
      return inPolygon(lon, lat, geometry.coordinates as Ring[]);
    case 'MultiPolygon':
      return (geometry.coordinates as Ring[][]).some((rings) => inPolygon(lon, lat, rings));
    case 'GeometryCollection':
      return (geometry.geometries ?? []).some((g) => contains(g, lon, lat));
    default:
      return false;
  }
}

// ── distances and bounds ───────────────────────────────────────────────────

const EARTH_KM = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.sqrt(a));
}

function positions(geometry: Geometry | null | undefined): number[][] {
  if (!geometry) return [];
  if (geometry.type === 'GeometryCollection') return (geometry.geometries ?? []).flatMap(positions);
  const out: number[][] = [];
  const walk = (x: unknown) => {
    if (Array.isArray(x) && typeof x[0] === 'number') out.push(x as number[]);
    else if (Array.isArray(x)) x.forEach(walk);
  };
  walk((geometry as { coordinates?: unknown }).coordinates);
  return out;
}

/** 0 when the point is inside, otherwise the distance to the nearest vertex (close enough for warnings). */
export function distanceToKm(geometry: Geometry | null | undefined, lon: number, lat: number) {
  if (contains(geometry, lon, lat)) return 0;
  let best = Infinity;
  for (const [x, y] of positions(geometry)) best = Math.min(best, distanceKm(lat, lon, y, x));
  return best;
}

export function bounds(geometry: Geometry | null | undefined): [[number, number], [number, number]] | null {
  const pts = positions(geometry);
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [
    [Math.min(...xs), Math.min(...ys)],
    [Math.max(...xs), Math.max(...ys)],
  ];
}
