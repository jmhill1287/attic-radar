// NEXRAD Level 3 decoder for the digital radial products (packet 16): super-resolution
// reflectivity (153) and velocity (154), plus the older digital 94 / 99.
//
// Layout (NWS ICD 2620001): optional WMO header lines, an 18-byte message header,
// a 102-byte product description block, then the symbology block, which is
// bzip2-compressed for these products. Ported in spirit from the classic app's
// MetPy-derived parser, trimmed to what the radar screen draws.
//
// Pure functions only, so the same code runs in the worker and in tests under Node.

export const PRODUCTS = {
  153: { name: 'Reflectivity', units: 'dBZ', maxRangeKm: 460, velocity: false },
  154: { name: 'Velocity', units: 'm/s', maxRangeKm: 300, velocity: true },
  94: { name: 'Reflectivity', units: 'dBZ', maxRangeKm: 460, velocity: false },
  99: { name: 'Velocity', units: 'm/s', maxRangeKm: 300, velocity: true },
} as const;

export type ProductCode = keyof typeof PRODUCTS;

export interface Level3 {
  product: ProductCode;
  lat: number;
  lon: number;
  heightFt: number;
  vcp: number;
  /** start of the volume scan this product came from */
  time: Date;
  elevation: number;
  firstBin: number;
  nbins: number;
  gateKm: number;
  nradials: number;
  /** radial start azimuth and width, degrees */
  startAz: Float32Array;
  widthAz: Float32Array;
  /** raw data levels, nradials × nbins; 0 = below threshold, 1 = range folded (velocity) */
  levels: Uint8Array;
  /** level → physical value (dBZ or m/s); NaN where the level carries no value */
  lut: Float32Array;
}

export const RANGE_FOLDED = 1;

function messageStart(bytes: Uint8Array) {
  // "SDUS54 KLZK 051559\r\r\nN0BLZK\r\r\n" precedes the message in NOAAPORT/S3 files
  if (bytes[0] === 0x53 /* S */ || bytes[0] === 0x4e /* N */) {
    let crlf = 0;
    for (let i = 0; i < Math.min(bytes.length - 2, 200); i++) {
      if (bytes[i] === 0x0d && bytes[i + 1] === 0x0d && bytes[i + 2] === 0x0a) {
        crlf++;
        if (crlf === 2) return i + 3;
        i += 2;
      }
    }
  }
  return 0;
}

export function parseLevel3(input: Uint8Array, decompress: (data: Uint8Array) => Uint8Array): Level3 {
  const start = messageStart(input);
  const view = new DataView(input.buffer, input.byteOffset + start, input.byteLength - start);
  // ICD halfword numbers are 1-based from the start of the message header
  const hw = (n: number) => view.getInt16((n - 1) * 2);
  const uhw = (n: number) => view.getUint16((n - 1) * 2);
  const word = (n: number) => view.getInt32((n - 1) * 2);

  const product = hw(16) as ProductCode;
  if (!(product in PRODUCTS)) throw new Error(`Unsupported Level 3 product ${product}`);
  if (hw(10) !== -1) throw new Error('Not a Level 3 product (missing block divider)');

  const volDate = uhw(21); // days since 1969-12-31
  const volSeconds = view.getUint32((22 - 1) * 2);
  const time = new Date((volDate - 1) * 86_400_000 + volSeconds * 1000);

  const minValue = hw(31) * 0.1;
  const increment = hw(32) * 0.1;
  const numLevels = uhw(33);
  const compressed = hw(51) === 1;
  const symbologyOffset = word(55) * 2;

  let sym: DataView;
  if (compressed) {
    const packed = new Uint8Array(view.buffer, view.byteOffset + 120, view.byteLength - 120);
    const raw = decompress(packed);
    sym = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  } else {
    sym = new DataView(view.buffer, view.byteOffset + symbologyOffset, view.byteLength - symbologyOffset);
  }

  // symbology block: divider, id, length(4), layers; layer: divider, length(4); then the packet
  if (sym.getInt16(0) !== -1 || sym.getInt16(2) !== 1) throw new Error('Unexpected symbology block');
  let p = 16;
  const packetCode = sym.getUint16(p);
  if (packetCode !== 16) throw new Error(`Unsupported packet ${packetCode}`);
  const firstBin = sym.getInt16(p + 2);
  const nbins = sym.getInt16(p + 4);
  const nradials = sym.getInt16(p + 12);
  p += 14;

  const startAz = new Float32Array(nradials);
  const widthAz = new Float32Array(nradials);
  const levels = new Uint8Array(nradials * nbins);
  const bytes = new Uint8Array(sym.buffer, sym.byteOffset, sym.byteLength);
  for (let r = 0; r < nradials; r++) {
    const n = sym.getUint16(p);
    startAz[r] = sym.getInt16(p + 2) * 0.1;
    widthAz[r] = sym.getInt16(p + 4) * 0.1;
    levels.set(bytes.subarray(p + 6, p + 6 + Math.min(n, nbins)), r * nbins);
    p += 6 + n + (n % 2);
  }

  const lut = new Float32Array(256).fill(NaN);
  for (let i = 0; i < Math.min(numLevels, 254); i++) lut[i + 2] = minValue + i * increment;

  const spec = PRODUCTS[product];
  return {
    product,
    lat: word(11) / 1000,
    lon: word(13) / 1000,
    heightFt: hw(15),
    vcp: hw(18),
    time,
    elevation: hw(30) * 0.1,
    firstBin,
    nbins,
    gateKm: spec.maxRangeKm / nbins,
    nradials,
    startAz,
    widthAz,
    levels,
    lut,
  };
}

/** Value at a map point, for tap-to-inspect. Returns null outside the scan or where there's no echo. */
export function valueAt(l3: Level3, lon: number, lat: number): { value: number | null; rangeFolded: boolean } | null {
  const R = 6371;
  const toRad = Math.PI / 180;
  const φ1 = l3.lat * toRad;
  const φ2 = lat * toRad;
  const Δλ = (lon - l3.lon) * toRad;
  const a = Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  const km = 2 * R * Math.asin(Math.sqrt(a));
  const az =
    ((Math.atan2(Math.sin(Δλ) * Math.cos(φ2), Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)) / toRad) +
      360) %
    360;
  const gate = Math.floor(km / l3.gateKm) - l3.firstBin;
  if (gate < 0 || gate >= l3.nbins) return null;
  for (let r = 0; r < l3.nradials; r++) {
    const off = (az - l3.startAz[r] + 360) % 360;
    if (off < l3.widthAz[r]) {
      const level = l3.levels[r * l3.nbins + gate];
      if (level === RANGE_FOLDED && PRODUCTS[l3.product].velocity) return { value: null, rangeFolded: true };
      const value = l3.lut[level];
      return Number.isNaN(value) ? null : { value, rangeFolded: false };
    }
  }
  return null;
}
