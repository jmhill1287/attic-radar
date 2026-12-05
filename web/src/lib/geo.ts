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
