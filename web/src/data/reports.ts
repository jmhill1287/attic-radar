// Local storm reports from the NWS, via Iowa State's IEM (CORS enabled), limited to
// the three kinds SPC tracks: tornadoes, damaging wind and hail.
import { getJson } from './http';

export type ReportKind = 'tornado' | 'wind' | 'hail';

// SPC storm report map colors
export const REPORT_COLORS: Record<ReportKind, string> = {
  tornado: '#FF3B3B',
  wind: '#4C8DFF',
  hail: '#2ECC71',
};

const KIND: Record<string, ReportKind> = {
  TORNADO: 'tornado',
  'FUNNEL CLOUD': 'tornado',
  WATERSPOUT: 'tornado',
  HAIL: 'hail',
  'MARINE HAIL': 'hail',
  'TSTM WND GST': 'wind',
  'TSTM WND DMG': 'wind',
  'MARINE TSTM WIND': 'wind',
};

export interface Report {
  kind: ReportKind;
  type: string;
  time: Date;
  magnitude: string;
  place: string;
  remark: string;
  lat: number;
  lon: number;
}

function magnitude(p: any) {
  const m = Number(p.magnitude);
  if (!m) return '';
  if (p.typetext.includes('HAIL')) return `${m.toFixed(2)} in`;
  if (p.unit === 'MPH' || p.typetext.includes('WND')) return `${Math.round(m)} mph`;
  return `${p.magnitude} ${p.unit ?? ''}`.trim();
}

function title(type: string) {
  return (
    {
      TORNADO: 'Tornado',
      'FUNNEL CLOUD': 'Funnel cloud',
      WATERSPOUT: 'Waterspout',
      HAIL: 'Hail',
      'MARINE HAIL': 'Hail',
      'TSTM WND GST': 'Thunderstorm wind gust',
      'TSTM WND DMG': 'Thunderstorm wind damage',
      'MARINE TSTM WIND': 'Thunderstorm wind',
    }[type] ?? type
  );
}

export async function getReports(hours = 24): Promise<Report[]> {
  const data = await getJson<{ features: { properties: any }[] }>(
    `https://mesonet.agron.iastate.edu/geojson/lsr.geojson?hours=${hours}`,
    'application/json',
  );
  return data.features
    .map(({ properties: p }) => ({ p, kind: KIND[p.typetext as string] }))
    .filter(({ kind }) => kind)
    .map(({ p, kind }) => ({
      kind,
      type: title(p.typetext),
      time: new Date(p.valid),
      magnitude: magnitude(p),
      place: `${p.city}, ${p.st ?? p.state}`,
      remark: p.remark ?? '',
      lat: p.lat,
      lon: p.lon,
    }));
}
