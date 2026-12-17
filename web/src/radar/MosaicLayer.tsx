// Iowa State's national radar composite: one raster layer per 5-minute frame, all
// loaded up front so the loop plays smoothly; only the current frame is opaque.
import { useEffect } from 'react';
import { useWxMap } from '../map/WxMap';
import { MOSAIC_MINUTES, mosaicTiles } from './source';

interface Props {
  valid: Date | undefined;
  frame: number;
  visible: boolean;
  /** load only the newest frame (a still picture, not a loop) */
  latestOnly?: boolean;
}

export function MosaicLayer({ valid, frame, visible, latestOnly = false }: Props) {
  const ctx = useWxMap();
  const validKey = valid?.getTime();
  const minutesList = latestOnly ? [0] : MOSAIC_MINUTES;

  useEffect(() => {
    if (!ctx || !valid || !visible) return;
    const { map } = ctx;
    const ids = minutesList.map((m) => `mosaic-${m}`);
    minutesList.forEach((minutes, i) => {
      map.addSource(ids[i], {
        type: 'raster',
        tiles: [mosaicTiles(minutes, valid)],
        tileSize: 256,
        maxzoom: 9,
        attribution: 'Radar mosaic: Iowa Environmental Mesonet',
      });
      map.addLayer(
        {
          id: ids[i],
          type: 'raster',
          source: ids[i],
          paint: {
            'raster-opacity': 0,
            'raster-opacity-transition': { duration: 0, delay: 0 },
            'raster-fade-duration': 0,
            'raster-resampling': 'nearest',
          },
        },
        ctx.labelLayer,
      );
    });
    return () => {
      if (!map.getStyle()) return;
      for (const id of ids) {
        if (map.getLayer(id)) map.removeLayer(id);
        if (map.getSource(id)) map.removeSource(id);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, validKey, visible, latestOnly]);

  useEffect(() => {
    if (!ctx || !visible) return;
    minutesList.forEach((m, i) => {
      const id = `mosaic-${m}`;
      if (ctx.map.getLayer(id)) ctx.map.setPaintProperty(id, 'raster-opacity', i === frame ? 0.85 : 0);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, frame, visible, validKey, latestOnly]);

  return null;
}
