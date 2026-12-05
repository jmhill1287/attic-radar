// Place search for picking home. Open-Meteo's geocoder allows CORS and needs no key.
import { getJson } from './http';

export interface Place {
  id: number;
  name: string;
  region: string;
  lat: number;
  lon: number;
}

export async function searchPlaces(query: string): Promise<Place[]> {
  const q = encodeURIComponent(query.trim());
  const data = await getJson<{ results?: any[] }>(
    `https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=6&countryCode=US&language=en&format=json`,
    'application/json',
  );
  return (data.results ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    region: [r.admin2 && `${r.admin2} County`, r.admin1].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

/** "35.22, -97.44" or "35.22 -97.44" typed directly. */
export function parseCoordinates(text: string): { lat: number; lon: number } | null {
  const m = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)[,\s]+(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
