// Finding and loading radar scans.
//   Single site: NEXRAD Level 3 files in the public unidata-nexrad-level3 S3 bucket.
//   Mosaic: Iowa State's national composite tiles (current plus 5-minute history).
import { parseStormProduct, type Level3, type StormProduct } from './level3';
import type { Mesh } from './mesh';
import type { ScanRequest } from './radar.worker';

const S3 = 'https://unidata-nexrad-level3.s3.amazonaws.com';

/** Level 3 product letter: B reflectivity, G velocity, C correlation coefficient, X differential reflectivity, K specific differential phase */
export type ProductLetter = 'B' | 'G' | 'C' | 'X' | 'K';

/** Archive prefix for a product at a tilt (0 = lowest), e.g. N0B, N1G */
export function productCode(letter: ProductLetter, tilt: number) {
  return `N${tilt}${letter}`;
}

export interface ScanRef {
  key: string;
  url: string;
  time: Date;
}

function day(d: Date) {
  return `${d.getUTCFullYear()}_${String(d.getUTCMonth() + 1).padStart(2, '0')}_${String(d.getUTCDate()).padStart(2, '0')}`;
}

/** Most recent files for a site and product code (N0B, N1G, NST, …), oldest first. */
export async function listScans(site: string, product: string, count: number): Promise<ScanRef[]> {
  const id = site.length === 4 ? site.slice(1) : site; // the bucket uses 3-letter ids: KLZK → LZK
  const keys: string[] = [];
  const now = new Date();
  for (const d of [now, new Date(now.getTime() - 86_400_000)]) {
    let response: Response;
    try {
      response = await fetch(`${S3}/?prefix=${id}_${product}_${day(d)}`, { cache: 'no-store' });
    } catch {
      throw new Error('Could not reach the radar archive');
    }
    if (!response.ok) throw new Error(`Radar archive returned ${response.status}`);
    const xml = await response.text();
    const found = [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]);
    keys.unshift(...found);
    if (keys.length >= count) break;
  }
  return keys.slice(-count).map((key) => {
    const [, , y, mo, dd, h, mi, s] = key.split('_').map(Number);
    return { key, url: `${S3}/${key}`, time: new Date(Date.UTC(y, mo - 1, dd, h, mi, s)) };
  });
}

/** Which of the four lowest tilts the radar is producing for a product, e.g. [0, 1, 2, 3]. */
export async function availableTilts(site: string, letter: ProductLetter): Promise<number[]> {
  const id = site.length === 4 ? site.slice(1) : site;
  const now = new Date();
  const hasFiles = async (tilt: number) => {
    for (const d of [now, new Date(now.getTime() - 86_400_000)]) {
      const response = await fetch(`${S3}/?prefix=${id}_${productCode(letter, tilt)}_${day(d)}&max-keys=1`, {
        cache: 'no-store',
      });
      if (response.ok && (await response.text()).includes('<Key>')) return true;
    }
    return false;
  };
  const found = await Promise.all([0, 1, 2, 3].map(hasFiles));
  return [0, 1, 2, 3].filter((t) => found[t]);
}

// ── storm products (small, parsed on the main thread) ─────────────────────

const stormCache = new Map<string, Promise<StormProduct>>();

export function loadStorm(ref: ScanRef): Promise<StormProduct> {
  const hit = stormCache.get(ref.key);
  if (hit) return hit;
  const promise = fetch(ref.url)
    .then((r) => {
      if (!r.ok) throw new Error(`Storm product returned ${r.status}`);
      return r.arrayBuffer();
    })
    .then((buf) => parseStormProduct(new Uint8Array(buf)));
  promise.catch(() => stormCache.delete(ref.key));
  stormCache.set(ref.key, promise);
  while (stormCache.size > 60) stormCache.delete(stormCache.keys().next().value!);
  return promise;
}

// ── decoding in the worker, with a small cache ───────────────────────────

export interface Scan {
  key: string;
  l3: Level3;
  mesh: Mesh;
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (s: { l3: Level3; mesh: Mesh }) => void; reject: (e: Error) => void }>();
const cache = new Map<string, Promise<Scan>>();
const CACHE_SIZE = 24;

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./radar.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { id, ok, l3, mesh, error } = e.data;
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (ok) p.resolve({ l3, mesh });
      else p.reject(new Error(error));
    };
  }
  return worker;
}

export function loadScan(ref: ScanRef): Promise<Scan> {
  const hit = cache.get(ref.key);
  if (hit) return hit;
  const promise = new Promise<{ l3: Level3; mesh: Mesh }>((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, url: ref.url } satisfies ScanRequest);
  }).then(({ l3, mesh }) => ({ key: ref.key, l3, mesh }));
  promise.catch(() => cache.delete(ref.key));
  cache.set(ref.key, promise);
  while (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return promise;
}

// ── national mosaic ───────────────────────────────────────────────────────

export const MOSAIC_MINUTES = [30, 25, 20, 15, 10, 5, 0];

export function mosaicTiles(minutesAgo: number, valid: Date) {
  const layer = minutesAgo ? `nexrad-n0q-900913-m${String(minutesAgo).padStart(2, '0')}m` : 'nexrad-n0q-900913';
  // the valid time busts the browser cache when a new composite comes out
  return `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/${layer}/{z}/{x}/{y}.png?v=${valid.getTime()}`;
}

export async function mosaicValid(): Promise<Date> {
  const response = await fetch('https://mesonet.agron.iastate.edu/data/gis/images/4326/USCOMP/n0q_0.json', {
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Radar mosaic returned ${response.status}`);
  const json = await response.json();
  return new Date(json.meta.valid);
}
