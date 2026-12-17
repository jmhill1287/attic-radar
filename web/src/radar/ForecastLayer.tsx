// The HRRR model's simulated radar, one raster layer per frame like MosaicLayer. Up to 24
// frames at once is a lot of tiles for a phone, so only the frames around the one on
// screen are loaded: one behind it and a few ahead, so playback rarely waits.
import { useEffect, useRef } from 'react';
import { useWxMap } from '../map/WxMap';
import type { ForecastFrame } from './forecast';
import { forecastTiles, type ForecastKind } from './source';

interface Props {
  run: Date | undefined;
  kind: ForecastKind;
  frames: ForecastFrame[];
  /** the frame on screen, or null while the radar (not the forecast) is showing */
  current: number | null;
  /** while the loop plays, load further ahead, and keep the first frames for when it starts over */
  playing: boolean;
  /** called with the minutes of the frames whose tiles in view have all loaded */
  onLoaded: (minutes: Set<number>) => void;
}

const OPACITY = 0.85;

export function ForecastLayer({ run, kind, frames, current, playing, onLoaded }: Props) {
  const ctx = useWxMap();
  /** layer id → minute, for the frames on the map now */
  const mounted = useRef(new Map<string, number>());
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  const runKey = run?.getTime();
  const framesKey = frames.map((f) => f.minute).join(',');

  useEffect(() => {
    if (!ctx) return;
    const { map } = ctx;
    const id = (minute: number) => `forecast-${kind}-${runKey}-${minute}`;
    const want = new Map<string, number>();
    if (run && current != null) {
      const ahead = playing ? 4 : 2;
      const pick = (i: number) => {
        if (frames[i]) want.set(id(frames[i].minute), frames[i].minute);
      };
      for (let i = current - 1; i <= current + ahead; i++) pick(i);
      if (playing) [0, 1].forEach(pick);
    }
    for (const old of [...mounted.current.keys()]) {
      if (want.has(old)) continue;
      if (map.getLayer(old)) map.removeLayer(old);
      if (map.getSource(old)) map.removeSource(old);
      mounted.current.delete(old);
    }
    for (const [layerId, minute] of want) {
      if (mounted.current.has(layerId)) continue;
      map.addSource(layerId, {
        type: 'raster',
        tiles: [forecastTiles(kind, run!, minute)],
        tileSize: 256,
        maxzoom: 8,
        attribution: 'Forecast radar: HRRR model via Iowa Environmental Mesonet',
      });
      map.addLayer(
        {
          id: layerId,
          type: 'raster',
          source: layerId,
          paint: {
            'raster-opacity': 0,
            'raster-opacity-transition': { duration: 0, delay: 0 },
            'raster-fade-duration': 0,
            'raster-resampling': 'nearest',
          },
        },
        ctx.labelLayer,
      );
      mounted.current.set(layerId, minute);
    }
    const shown = current != null && frames[current] ? id(frames[current].minute) : null;
    for (const layerId of mounted.current.keys()) map.setPaintProperty(layerId, 'raster-opacity', layerId === shown ? OPACITY : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, runKey, kind, framesKey, current, playing]);

  // report which frames are ready, so playback can wait for the next one
  useEffect(() => {
    if (!ctx) return;
    const { map } = ctx;
    let raf = 0;
    const check = () => {
      raf = 0;
      const done = new Set<number>();
      for (const [layerId, minute] of mounted.current) {
        if (map.getSource(layerId) && map.isSourceLoaded(layerId)) done.add(minute);
      }
      onLoadedRef.current(done);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    map.on('sourcedata', schedule);
    map.on('idle', schedule);
    return () => {
      map.off('sourcedata', schedule);
      map.off('idle', schedule);
      cancelAnimationFrame(raf);
      if (!map.getStyle()) return;
      for (const layerId of mounted.current.keys()) {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(layerId)) map.removeSource(layerId);
      }
      mounted.current.clear();
    };
  }, [ctx]);

  return null;
}
