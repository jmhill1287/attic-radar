// Map layers shared by the Outlook and Alerts screens.
import { ALERT_COLORS } from '../data/alertColors';
import { rankAlerts } from '../data/alerts';
import type { Alert } from '../data/nws';
import { REPORT_COLORS, type Report } from '../data/reports';
import type { Outlook } from '../data/spc';
import type { SpcProduct } from '../data/spcActive';
import { clockTime, untilTime } from '../lib/format';
import { GeoLayer, type FeatureCollection } from './GeoLayer';

export const WATCH_COLORS = {
  'tornado-watch': ALERT_COLORS['Tornado Watch']?.color ?? '#FFFF00',
  'severe-watch': ALERT_COLORS['Severe Thunderstorm Watch']?.color ?? '#DB7093',
  // SPC draws discussions in blue; lightened to read on the dark map
  md: '#6EA8FF',
};

const fc = (features: any[]): FeatureCollection => ({ type: 'FeatureCollection', features });

export function OutlookLayers({ outlook }: { outlook: Outlook | undefined }) {
  return (
    <>
      <GeoLayer
        id="outlook"
        below="boundaries"
        data={outlook?.areas as FeatureCollection | undefined}
        fill={{ 'fill-color': ['get', 'fill'], 'fill-opacity': 0.8 }}
        line={{ 'line-color': ['get', 'stroke'], 'line-width': 1.5 }}
        describe={(f) => ({ title: f.properties.LABEL2, color: f.properties.fill })}
      />
      <GeoLayer
        id="outlook-cig"
        below="boundaries"
        data={outlook?.intensity as FeatureCollection | undefined}
        fill={{ 'fill-pattern': ['match', ['get', 'LABEL'], 'CIG3', 'cig-3', 'CIG2', 'cig-2', 'cig-1'] }}
        line={{ 'line-color': '#000000', 'line-width': 1.5, 'line-dasharray': [2, 2] }}
        describe={(f) => ({ title: f.properties.LABEL2 })}
      />
    </>
  );
}

interface ProductLayerProps {
  products: SpcProduct[] | undefined;
  visible: boolean;
  now: Date;
  timeZone?: string;
}

export function WatchLayer({ products, visible, now, timeZone }: ProductLayerProps) {
  const data = fc(
    (products ?? [])
      .filter((p) => p.geometry)
      .map((p) => ({
        type: 'Feature',
        geometry: p.geometry,
        properties: {
          title: p.title,
          color: WATCH_COLORS[p.kind],
          until: p.expires ? `Until ${untilTime(p.expires, now, timeZone)}` : '',
        },
      })),
  );
  return (
    <GeoLayer
      id="watches"
      data={data}
      visible={visible}
      fill={{ 'fill-color': ['get', 'color'], 'fill-opacity': 0.1 }}
      line={{ 'line-color': ['get', 'color'], 'line-width': 2.5 }}
      describe={(f) => ({ title: f.properties.title, detail: f.properties.until, color: f.properties.color })}
    />
  );
}

export function DiscussionLayer({ products, visible, now, timeZone }: ProductLayerProps) {
  const data = fc(
    (products ?? [])
      .filter((p) => p.geometry)
      .map((p) => ({
        type: 'Feature',
        geometry: p.geometry,
        properties: { title: p.title, until: p.expires ? `Until ${untilTime(p.expires, now, timeZone)}` : '' },
      })),
  );
  return (
    <GeoLayer
      id="mds"
      data={data}
      visible={visible}
      fill={{ 'fill-color': WATCH_COLORS.md, 'fill-opacity': 0.06 }}
      line={{ 'line-color': WATCH_COLORS.md, 'line-width': 2, 'line-dasharray': [2, 1.5] }}
      describe={(f) => ({ title: f.properties.title, detail: f.properties.until, color: WATCH_COLORS.md })}
    />
  );
}

// later features draw on top: tornadoes last
const ORDER = { wind: 0, hail: 1, tornado: 2 } as const;

export function ReportLayer({ reports, visible, timeZone }: { reports: Report[] | undefined; visible: boolean; timeZone?: string }) {
  const data = fc(
    [...(reports ?? [])].sort((a, b) => ORDER[a.kind] - ORDER[b.kind]).map((r) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
      properties: {
        color: REPORT_COLORS[r.kind],
        title: `${r.type}${r.magnitude ? `, ${r.magnitude}` : ''}`,
        detail: `${r.place} at ${clockTime(r.time, timeZone)}${r.remark ? `. ${r.remark}` : ''}`,
      },
    })),
  );
  return (
    <GeoLayer
      id="reports"
      data={data}
      visible={visible}
      circle={{
        'circle-color': ['get', 'color'],
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 3.5, 8, 7],
        'circle-stroke-color': '#161d25',
        'circle-stroke-width': 1.5,
      }}
      describe={(f) => ({ title: f.properties.title, detail: f.properties.detail, color: f.properties.color })}
    />
  );
}

export function WarningLayer({ alerts, now, timeZone }: { alerts: Alert[] | undefined; now: Date; timeZone?: string }) {
  // lowest priority first, so the most important warnings draw on top
  const views = rankAlerts((alerts ?? []).filter((a) => a.geometry)).reverse();
  const data = fc(
    views.map((v) => ({
      type: 'Feature',
      geometry: v.alert.geometry,
      properties: {
        title: v.title,
        color: v.color,
        detail: `Until ${untilTime(v.alert.ends ?? v.alert.expires, now, timeZone)}. ${v.alert.sender}`,
      },
    })),
  );
  return (
    <GeoLayer
      id="warnings"
      data={data}
      fill={{ 'fill-color': ['get', 'color'], 'fill-opacity': 0.2 }}
      line={{ 'line-color': ['get', 'color'], 'line-width': 2.5 }}
      describe={(f) => ({ title: f.properties.title, detail: f.properties.detail, color: f.properties.color })}
    />
  );
}
