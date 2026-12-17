// Air quality from Open-Meteo (CAMS model data), free and without a key. AirNow is the
// official US source but needs a key, so this is the everyday estimate.
import { getJson } from './http';

const API = 'https://air-quality-api.open-meteo.com/v1/air-quality';

export interface AirQuality {
  time: Date;
  /** US EPA Air Quality Index */
  aqi: number | null;
}

export async function getAirQuality(lat: number, lon: number): Promise<AirQuality> {
  const json = await getJson<{ current?: { time: number; us_aqi: number | null } }>(
    `${API}?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=us_aqi&timezone=auto&timeformat=unixtime`,
  );
  if (!json.current) throw new Error('Open-Meteo sent no air quality');
  return { time: new Date(json.current.time * 1000), aqi: json.current.us_aqi };
}

/** The EPA's categories and their official colors (a hazard convention, so allowed by rule 1). */
const LEVELS = [
  { max: 50, name: 'Good', color: '#00E400' },
  { max: 100, name: 'Moderate', color: '#FFFF00' },
  { max: 150, name: 'Unhealthy for sensitive groups', color: '#FF7E00' },
  { max: 200, name: 'Unhealthy', color: '#FF0000' },
  { max: 300, name: 'Very unhealthy', color: '#8F3F97' },
  { max: Infinity, name: 'Hazardous', color: '#7E0023' },
];

export function aqiLevel(aqi: number) {
  return LEVELS.find((l) => aqi <= l.max)!;
}
