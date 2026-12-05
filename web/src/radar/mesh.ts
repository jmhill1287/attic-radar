// Turns a decoded scan into one WebGL triangle strip.
//
// For each run of consecutive gates with echoes along a radial, the strip walks
// outward: A0 B0 A1 B1 … where A is the radial's left edge and B its right edge at
// each gate boundary. With flat shading the provoking (last) vertex of a strip
// triangle sets its color, so gate j's two triangles take their level from A(j+1)
// and B(j+1). Runs are joined with degenerate (zero-area) triangles. That keeps a
// scan at about 18 bytes per gate with echo, small enough to hold a loop in memory.
import { PRODUCTS, RANGE_FOLDED, type Level3 } from './level3';

export interface Mesh {
  /** web mercator x, y in 0..1 */
  positions: Float32Array;
  /** data level per vertex (0–255), looked up in the color table */
  levels: Uint8Array;
  count: number;
}

const R = 6371;
const toRad = Math.PI / 180;

/**
 * @param minValue gates below this value are left out (they'd be drawn transparent
 *   anyway); for reflectivity that drops ground clutter and noise under 5 dBZ
 */
export function buildMesh(l3: Level3, minValue = -Infinity): Mesh {
  const velocity = PRODUCTS[l3.product].velocity;
  const drawable = new Uint8Array(256);
  for (let level = 2; level < 256; level++) drawable[level] = l3.lut[level] >= minValue ? 1 : 0;
  if (velocity) drawable[RANGE_FOLDED] = 1;
  const keep = (level: number) => drawable[level] === 1;

  // count vertices first so the arrays are allocated once
  let vertices = 0;
  for (let r = 0; r < l3.nradials; r++) {
    const row = r * l3.nbins;
    let j = 0;
    while (j < l3.nbins) {
      if (!keep(l3.levels[row + j])) {
        j++;
        continue;
      }
      const s = j;
      while (j < l3.nbins && keep(l3.levels[row + j])) j++;
      vertices += 2 * (j - s + 1) + 2; // the run, plus two degenerate joins
    }
  }

  const positions = new Float32Array(vertices * 2);
  const levels = new Uint8Array(vertices);
  let v = 0;
  const lat1 = l3.lat * toRad;
  const lon1 = l3.lon * toRad;
  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);

  // great-circle destination, written straight into web mercator
  const push = (bearing: number, km: number, level: number) => {
    const δ = km / R;
    const sinδ = Math.sin(δ);
    const cosδ = Math.cos(δ);
    const sinLat2 = sinLat1 * cosδ + cosLat1 * sinδ * Math.cos(bearing);
    const lat2 = Math.asin(sinLat2);
    const lon2 = lon1 + Math.atan2(Math.sin(bearing) * sinδ * cosLat1, cosδ - sinLat1 * sinLat2);
    positions[v * 2] = (lon2 / toRad + 180) / 360;
    positions[v * 2 + 1] = (1 - Math.log(Math.tan(lat2) + 1 / Math.cos(lat2)) / Math.PI) / 2;
    levels[v] = level;
    v++;
  };
  const repeatLast = () => {
    positions[v * 2] = positions[(v - 1) * 2];
    positions[v * 2 + 1] = positions[(v - 1) * 2 + 1];
    levels[v] = levels[v - 1];
    v++;
  };

  let firstRun = true;
  for (let r = 0; r < l3.nradials; r++) {
    const row = r * l3.nbins;
    const a = l3.startAz[r] * toRad;
    const b = (l3.startAz[r] + l3.widthAz[r]) * toRad;
    let j = 0;
    while (j < l3.nbins) {
      if (!keep(l3.levels[row + j])) {
        j++;
        continue;
      }
      const s = j;
      while (j < l3.nbins && keep(l3.levels[row + j])) j++;
      const near = l3.firstGateKm + s * l3.gateKm;
      if (!firstRun) {
        // join from the previous run: repeat its last vertex and this run's first,
        // which makes four zero-area triangles and keeps the strip's parity
        repeatLast();
        push(a, near, 0);
      }
      push(a, near, 0);
      push(b, near, 0);
      for (let g = s; g < j; g++) {
        const level = l3.levels[row + g];
        // neighbors with the same level become one longer quad (flat shading colors
        // it from the far end): about a quarter fewer vertices for velocity, a few
        // percent for reflectivity
        if (g + 1 < j && l3.levels[row + g + 1] === level) continue;
        const far = l3.firstGateKm + (g + 1) * l3.gateKm;
        push(a, far, level);
        push(b, far, level);
      }
      firstRun = false;
    }
  }
  return { positions: positions.subarray(0, v * 2), levels: levels.subarray(0, v), count: v };
}
