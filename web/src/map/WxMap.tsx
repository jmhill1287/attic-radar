// Shared map: a recolored dark basemap, a home marker, and a context that lets
// <GeoLayer> children add their data. Layers register a `describe` function so a
// tap on the map can list everything under the finger.
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AttributionControl,
  Map as MlMap,
  Marker,
  Popup,
  setWorkerUrl,
  type LngLatLike,
  type MapGeoJSONFeature,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Home } from '../lib/settings';
import { ensureHatchPatterns, ensureStormIcons } from './patterns';
import './map.css';

setWorkerUrl(workerUrl);

const STYLE = 'https://tiles.openfreemap.org/styles/dark';
const CONUS: [[number, number], [number, number]] = [
  [-125, 24],
  [-66.5, 49.5],
];

/** Where the Radar screen opens, in zoom; the Now screen's radar picture matches it. */
export const RADAR_ZOOM = 7;

/** Hue means hazard: strip the basemap down to the app's dusk blue-grays. */
function tuneBasemap(map: MlMap) {
  const set = (layer: string, prop: string, value: unknown) => {
    if (map.getLayer(layer)) map.setPaintProperty(layer, prop as any, value as any);
  };
  set('background', 'background-color', '#2a3042');
  set('water', 'fill-color', '#212637');
  set('waterway', 'line-color', '#212637');
  set('landcover_wood', 'fill-color', '#2d3346');
  set('landuse_park', 'fill-color', '#2d3346');
  set('landuse_residential', 'fill-color', '#2f3548');
  set('building', 'fill-color', '#262b3c');
  set('aeroway-area', 'fill-color', '#262b3c');
  set('road_area_pier', 'fill-color', '#262b3c');
  set('boundary_state', 'line-color', 'rgba(183,187,200,0.55)');
  set('boundary_country_z0-4', 'line-color', 'rgba(183,187,200,0.8)');
  set('boundary_country_z5-', 'line-color', 'rgba(183,187,200,0.8)');
  for (const layer of map.getStyle().layers) {
    if (layer.type === 'symbol' && layer.id.startsWith('place')) {
      set(layer.id, 'text-color', '#b7bbc8');
      set(layer.id, 'text-halo-color', '#2a3042');
    }
    // The dark style draws roads and rails near black, for near-black land. On Dusk that
    // reads as heavy ink, so keep them a shade darker than the land, casings a shade lighter.
    if (layer.type === 'line' && /^(highway|railway|aeroway|road)/.test(layer.id)) {
      set(layer.id, 'line-color', layer.id.includes('casing') ? '#3a4156' : '#232839');
    }
  }
}

export interface PickItem {
  title: string;
  detail?: string;
  color?: string;
}

interface Registered {
  layerIds: string[];
  describe?: (feature: MapGeoJSONFeature) => PickItem | null;
  /** for layers that aren't GeoJSON features (radar): describe the point itself */
  pickAt?: (lng: number, lat: number) => PickItem | null;
}

interface MapContextValue {
  map: MlMap;
  register: (key: string, entry: Registered) => () => void;
  /** first basemap label layer; data drawn under labels goes before it */
  labelLayer: string | undefined;
  /** first state/country border layer; filled areas go under the borders */
  boundaryLayer: string | undefined;
}

const MapContext = createContext<MapContextValue | null>(null);

export function useWxMap() {
  return useContext(MapContext);
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

interface Props {
  /** marked with a dot */
  home: Home | null;
  /** where the map opens: another place being looked at (marked with a ring), else home */
  place?: Home | null;
  /** zoom used when centering on the place; without one the map shows the lower 48 */
  homeZoom?: number;
  className?: string;
  label: string;
  children?: ReactNode;
  /** changes to this value fly the map to a feature's bounds */
  focus?: { bounds: [[number, number], [number, number]]; key: string } | null;
  /** where the attribution sits; full-screen maps move it clear of floating panels */
  attribution?: 'bottom-right' | 'top-right';
  /** the map shares a scrolling page; on narrow screens a one-finger drag scrolls the page instead of the map */
  pageScroll?: boolean;
  /** false for a picture of the map that can't be moved or tapped (the Now screen's radar picture) */
  interactive?: boolean;
}

export function WxMap({
  home,
  place = home,
  homeZoom = 5.2,
  className,
  label,
  children,
  focus,
  attribution = 'bottom-right',
  pageScroll = false,
  interactive = true,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [ctx, setCtx] = useState<MapContextValue | null>(null);
  const registry = useRef(new Map<string, Registered>());

  useEffect(() => {
    const map = new MlMap({
      container: container.current!,
      style: STYLE,
      bounds: place ? undefined : CONUS,
      center: place ? ([place.lon, place.lat] as LngLatLike) : undefined,
      zoom: place ? homeZoom : undefined,
      maxPitch: 0,
      interactive,
      dragRotate: false,
      touchPitch: false,
      // on phones the map sits inside a scrolling page: one finger scrolls the page, two move the map
      cooperativeGestures: pageScroll && window.matchMedia('(max-width: 899px)').matches,
      attributionControl: false,
      fadeDuration: 0,
    });
    map.addControl(new AttributionControl({ compact: true }), attribution);
    if (import.meta.env.DEV) (window as unknown as { __wxmap: MlMap }).__wxmap = map; // for debugging in the console
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();

    const markers: Marker[] = [];
    const mark = (at: Home, className: string, name: string) => {
      const el = document.createElement('div');
      el.className = className;
      el.setAttribute('aria-label', name);
      markers.push(new Marker({ element: el }).setLngLat([at.lon, at.lat]).addTo(map));
    };
    if (home) mark(home, 'home-marker', 'Home');
    if (place && place !== home) mark(place, 'place-marker', place.label);

    const popup = new Popup({ closeButton: true, maxWidth: '300px', className: 'wx-popup' });
    map.on('click', (e) => {
      const items: PickItem[] = [];
      // newest layers draw on top, so list them first
      for (const entry of [...registry.current.values()].reverse()) {
        if (entry.pickAt) {
          const item = entry.pickAt(e.lngLat.lng, e.lngLat.lat);
          if (item) items.push(item);
          continue;
        }
        const layers = entry.layerIds.filter((id) => map.getLayer(id));
        if (!layers.length || !entry.describe) continue;
        const seen = new Set<string>();
        for (const f of map.queryRenderedFeatures(e.point, { layers })) {
          const item = entry.describe(f);
          const key = item && `${item.title}|${item.detail}`;
          if (item && !seen.has(key!)) {
            seen.add(key!);
            items.push(item);
          }
        }
      }
      if (!items.length) {
        popup.remove();
        return;
      }
      const html = items
        .slice(0, 6)
        .map(
          (i) =>
            `<div class="wx-popup__item"><span class="wx-popup__swatch" style="background:${escapeHtml(
              i.color ?? 'transparent',
            )}"></span><div><div class="wx-popup__title">${escapeHtml(i.title)}</div>${
              i.detail ? `<div class="wx-popup__detail">${escapeHtml(i.detail)}</div>` : ''
            }</div></div>`,
        )
        .join('');
      popup.setLngLat(e.lngLat).setHTML(html).addTo(map);
    });

    // the basemap references a few POI icons it doesn't ship; give them an empty image
    map.on('styleimagemissing', (e) => {
      if (!map.hasImage(e.id)) map.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
    });

    // 'style.load' fires as soon as the style is parsed; 'load' would wait for every tile
    map.once('style.load', () => {
      tuneBasemap(map);
      ensureHatchPatterns(map);
      ensureStormIcons(map);
      const layers = map.getStyle().layers;
      const labelLayer = layers.find((l) => l.type === 'symbol')?.id;
      const boundaryLayer = layers.find((l) => l.id.startsWith('boundary'))?.id ?? labelLayer;
      setCtx({
        map,
        labelLayer,
        boundaryLayer,
        register: (key, entry) => {
          registry.current.set(key, entry);
          return () => registry.current.delete(key);
        },
      });
    });

    return () => {
      setCtx(null);
      markers.forEach((m) => m.remove());
      map.remove();
    };
    // the map is created once per screen; place changes remount the screen (App keys it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (ctx && focus) ctx.map.fitBounds(focus.bounds, { padding: 48, maxZoom: 8, duration: 600 });
  }, [ctx, focus]);

  return (
    <div className={`wxmap ${className ?? ''}`}>
      <div ref={container} className="wxmap__canvas" role="region" aria-label={label} />
      {ctx && <MapContext.Provider value={ctx}>{children}</MapContext.Provider>}
    </div>
  );
}
