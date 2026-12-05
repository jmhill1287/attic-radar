import type { Map as MlMap } from 'maplibre-gl';

/**
 * Hatch patterns for SPC Conditional Intensity Groups, drawn over the probability
 * fills: CIG1 single diagonal, CIG2 cross-hatch, CIG3 dense cross-hatch.
 */
export function ensureHatchPatterns(map: MlMap) {
  const ratio = 2;
  const levels: [string, number, boolean][] = [
    ['cig-1', 16, false],
    ['cig-2', 16, true],
    ['cig-3', 8, true],
  ];
  for (const [name, spacing, cross] of levels) {
    if (map.hasImage(name)) continue;
    const size = spacing * ratio;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.lineWidth = 1.5 * ratio;
    ctx.lineCap = 'square';
    ctx.beginPath();
    for (const k of [-size, 0, size]) {
      ctx.moveTo(k, size);
      ctx.lineTo(k + size, 0);
      if (cross) {
        ctx.moveTo(k, 0);
        ctx.lineTo(k + size, size);
      }
    }
    ctx.stroke();
    map.addImage(name, ctx.getImageData(0, 0, size, size), { pixelRatio: ratio });
  }
}

/** Tornado vortex signature marker: the NWS convention, a red downward triangle. */
export function ensureStormIcons(map: MlMap) {
  const ratio = 2;
  const icons: [string, boolean][] = [
    ['tvs', true],
    ['etvs', false], // elevated TVS: outline only
  ];
  for (const [name, filled] of icons) {
    if (map.hasImage(name)) continue;
    const size = 22 * ratio;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.beginPath();
    ctx.moveTo(3 * ratio, 4 * ratio);
    ctx.lineTo(size - 3 * ratio, 4 * ratio);
    ctx.lineTo(size / 2, size - 3 * ratio);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.5 * ratio;
    ctx.strokeStyle = '#161d25';
    ctx.stroke();
    if (filled) {
      ctx.fillStyle = '#ff2020';
      ctx.fill();
    } else {
      ctx.lineWidth = 2 * ratio;
      ctx.strokeStyle = '#ff2020';
      ctx.stroke();
    }
    map.addImage(name, ctx.getImageData(0, 0, size, size), { pixelRatio: ratio });
  }
}
