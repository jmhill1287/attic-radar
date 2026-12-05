// Radar color scales. These are weather conventions, so they're the one place the
// app uses a full spectrum: the NWS reflectivity ramp, and velocity with inbound
// (toward the radar) green and outbound red.
import { RANGE_FOLDED, type Level3 } from './level3';

type Stop = [value: number, color: string, alpha?: number];

export interface Palette {
  units: string;
  stops: Stop[];
  /** values below the first stop are transparent (reflectivity) or clamp (velocity) */
  transparentBelow: boolean;
  /** labels for the color bar, in the palette's units */
  ticks: number[];
  /** draw range-folded gates (velocity) in purple */
  rangeFolded?: boolean;
  /** words for the two ends of the color bar */
  ends: [string, string];
}

export const REFLECTIVITY: Palette = {
  units: 'dBZ',
  transparentBelow: true,
  ends: ['Light', 'Intense'],
  ticks: [10, 20, 30, 40, 50, 60, 70],
  stops: [
    [5, '#04e9e7', 0.55],
    [10, '#019ff4', 0.8],
    [15, '#0300f4'],
    [20, '#02fd02'],
    [25, '#01c501'],
    [30, '#008e00'],
    [35, '#fdf802'],
    [40, '#e5bc00'],
    [45, '#fd9500'],
    [50, '#fd0000'],
    [55, '#d40000'],
    [60, '#bc0000'],
    [65, '#f800fd'],
    [70, '#9854c6'],
    [75, '#fdfdfd'],
  ],
};

export const VELOCITY: Palette = {
  units: 'm/s',
  transparentBelow: false,
  rangeFolded: true,
  ends: ['Toward the radar', 'Away'],
  ticks: [-40, -20, 0, 20, 40],
  stops: [
    [-60, '#00ffff'],
    [-40, '#00ff6a'],
    [-26, '#00d400'],
    [-12, '#008c00'],
    [-2, '#2f4a2f'],
    [0, '#5a5a5a'],
    [2, '#4a2f2f'],
    [12, '#9c0000'],
    [26, '#e60000'],
    [40, '#ff6a6a'],
    [60, '#ffff00'],
  ],
};

// Correlation coefficient: rain and snow sit near 1; tornado debris, birds and
// ground clutter drop well below 0.8, so the low end gets the cool, distinct colors.
export const CORRELATION: Palette = {
  units: '',
  transparentBelow: true,
  ends: ['Debris, non-weather', 'Uniform precipitation'],
  ticks: [0.3, 0.5, 0.7, 0.8, 0.9, 1],
  stops: [
    [0.2, '#1b0f3d'],
    [0.45, '#3b2a8f'],
    [0.6, '#2f7bd6'],
    [0.7, '#19b3b3'],
    [0.8, '#3fc24a'],
    [0.85, '#a8d83a'],
    [0.9, '#f2e33a'],
    [0.93, '#f5a623'],
    [0.96, '#e8432b'],
    [0.98, '#b0123a'],
    [1.0, '#d63fa6'],
    [1.05, '#f5e1f0'],
  ],
};

// Differential reflectivity: near 0 for small round drops and hail, high for big
// flattened drops; strongly negative values are usually non-weather.
export const DIFFERENTIAL: Palette = {
  units: 'dB',
  transparentBelow: false,
  ends: ['Round targets', 'Large drops'],
  ticks: [-2, 0, 1, 2, 3, 4, 6],
  stops: [
    [-2, '#4a4a8a'],
    [-0.5, '#6f6f7a'],
    [0, '#9a9a9a'],
    [0.5, '#3a6fd8'],
    [1, '#2fb5d0'],
    [1.5, '#3fc24a'],
    [2, '#c6e23a'],
    [2.5, '#f2e33a'],
    [3, '#f5a623'],
    [4, '#e8432b'],
    [5, '#d63fa6'],
    [6, '#ffffff'],
  ],
};

// Specific differential phase: grows with liquid water content; high values mark
// very heavy rain.
export const PHASE: Palette = {
  units: '°/km',
  transparentBelow: false,
  ends: ['Little liquid water', 'Very heavy rain'],
  ticks: [0, 1, 2, 3, 4, 5, 6],
  stops: [
    [-1, '#555555'],
    [0, '#8a8a8a'],
    [0.5, '#3a6fd8'],
    [1, '#2fb5d0'],
    [1.5, '#3fc24a'],
    [2, '#c6e23a'],
    [3, '#f2e33a'],
    [4, '#f5a623'],
    [5, '#e8432b'],
    [6, '#d63fa6'],
    [7, '#ffffff'],
  ],
};

export const RANGE_FOLDED_COLOR = '#7b3fbf';

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function colorAt(p: Palette, value: number): [number, number, number, number] {
  const s = p.stops;
  if (value < s[0][0]) {
    if (p.transparentBelow) return [0, 0, 0, 0];
    return [...rgb(s[0][1]), Math.round((s[0][2] ?? 1) * 255)];
  }
  for (let i = 0; i < s.length - 1; i++) {
    const [v0, c0, a0 = 1] = s[i];
    const [v1, c1, a1 = 1] = s[i + 1];
    if (value <= v1) {
      const t = (value - v0) / (v1 - v0);
      const x = rgb(c0);
      const y = rgb(c1);
      return [
        Math.round(x[0] + (y[0] - x[0]) * t),
        Math.round(x[1] + (y[1] - x[1]) * t),
        Math.round(x[2] + (y[2] - x[2]) * t),
        Math.round((a0 + (a1 - a0) * t) * 255),
      ];
    }
  }
  const last = s[s.length - 1];
  return [...rgb(last[1]), Math.round((last[2] ?? 1) * 255)];
}

/** RGBA for each of a scan's 256 data levels, for the WebGL color texture. */
export function levelColors(l3: Level3, p: Palette): Uint8Array {
  const out = new Uint8Array(256 * 4);
  for (let level = 0; level < 256; level++) {
    let c: [number, number, number, number] = [0, 0, 0, 0];
    if (level === RANGE_FOLDED && p.rangeFolded) c = [...rgb(RANGE_FOLDED_COLOR), 255];
    else if (!Number.isNaN(l3.lut[level])) c = colorAt(p, l3.lut[level]);
    out.set(c, level * 4);
  }
  return out;
}

/** CSS gradient for the color bar between the palette's first and last stop. */
export function cssGradient(p: Palette) {
  const lo = p.stops[0][0];
  const hi = p.stops[p.stops.length - 1][0];
  const parts = p.stops.map(([v, c]) => `${c} ${(((v - lo) / (hi - lo)) * 100).toFixed(1)}%`);
  return `linear-gradient(90deg, ${parts.join(', ')})`;
}
