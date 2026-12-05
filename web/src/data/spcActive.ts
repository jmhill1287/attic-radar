// Active SPC watches and mesoscale discussions. SPC publishes each as a KMZ (a zipped
// KML file) listing one link per product; each linked KMZ holds the polygon. The
// product text comes from the matching HTML page. All of these allow CORS.
import { strFromU8, unzipSync } from 'fflate';
import { FetchError } from './http';

const SPC = 'https://www.spc.noaa.gov/products';

async function fetchKml(url: string): Promise<Document> {
  const https = url.replace(/^http:/, 'https:');
  let response: Response;
  try {
    response = await fetch(https, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new FetchError('Could not reach spc.noaa.gov');
  }
  if (!response.ok) throw new FetchError(`spc.noaa.gov returned ${response.status}`, response.status);
  const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const kml = Object.entries(files).find(([name]) => name.toLowerCase().endsWith('.kml'));
  if (!kml) throw new FetchError(`No KML inside ${https}`);
  return new DOMParser().parseFromString(strFromU8(kml[1]), 'application/xml');
}

function links(doc: Document) {
  return [...doc.getElementsByTagName('NetworkLink')].map((link) => ({
    name: link.getElementsByTagName('name')[0]?.textContent?.trim() ?? '',
    href: link.getElementsByTagName('href')[0]?.textContent?.trim() ?? '',
  }));
}

function ring(el: Element | undefined) {
  return (el?.getElementsByTagName('coordinates')[0]?.textContent ?? '')
    .trim()
    .split(/\s+/)
    .map((pair) => pair.split(',').slice(0, 2).map(Number))
    .filter((p) => p.length === 2 && p.every(Number.isFinite));
}

function polygons(doc: Document) {
  return [...doc.getElementsByTagName('Polygon')].map((poly) => [
    ring(poly.getElementsByTagName('outerBoundaryIs')[0]),
    ...[...poly.getElementsByTagName('innerBoundaryIs')].map(ring),
  ]);
}

export interface SpcProduct {
  kind: 'tornado-watch' | 'severe-watch' | 'md';
  number: number;
  title: string;
  expires: Date | null;
  textUrl: string;
  geometry: { type: 'MultiPolygon'; coordinates: number[][][][] } | null;
}

const pad4 = (n: number) => String(n).padStart(4, '0');

/** The polygon(s) in one watch or MD KMZ. */
export async function productGeometry(href: string): Promise<SpcProduct['geometry']> {
  const polys = polygons(await fetchKml(href)).filter((p) => p[0].length >= 4);
  return polys.length ? { type: 'MultiPolygon', coordinates: polys } : null;
}

async function withPolygon(product: Omit<SpcProduct, 'geometry'>, href: string): Promise<SpcProduct> {
  try {
    return { ...product, geometry: await productGeometry(href) };
  } catch {
    return { ...product, geometry: null };
  }
}

export async function getWatches(): Promise<SpcProduct[]> {
  const doc = await fetchKml(`${SPC}/watch/ActiveWW.kmz`);
  const watches = links(doc).flatMap(({ name, href }) => {
    // "Tornado Watch 187 Active Till 20240507/0000UTC"
    const m = name.match(/^(Tornado|Severe Thunderstorm) Watch (\d+) Active Till (\d{4})(\d{2})(\d{2})\/(\d{2})(\d{2})/i);
    if (!m) return [];
    const number = Number(m[2]);
    const expires = new Date(Date.UTC(+m[3], +m[4] - 1, +m[5], +m[6], +m[7]));
    const tornado = /tornado/i.test(m[1]);
    return [
      withPolygon(
        {
          kind: tornado ? 'tornado-watch' : 'severe-watch',
          number,
          title: `${tornado ? 'Tornado' : 'Severe Thunderstorm'} Watch ${number}`,
          expires,
          textUrl: `${SPC}/watch/ww${pad4(number)}.html`,
        },
        href,
      ),
    ];
  });
  return Promise.all(watches);
}

export async function getDiscussions(): Promise<SpcProduct[]> {
  const doc = await fetchKml(`${SPC}/md/ActiveMD.kmz`);
  const now = new Date();
  const mds = links(doc).flatMap(({ name, href }) => {
    // "MD 0677 Active Till 1915 UTC"
    const m = name.match(/^MD (\d+) Active Till (\d{2})(\d{2})\s*UTC/i);
    if (!m) return [];
    const number = Number(m[1]);
    let expires = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), +m[2], +m[3]));
    if (expires.getTime() < now.getTime() - 6 * 3_600_000) expires = new Date(expires.getTime() + 86_400_000);
    return [
      withPolygon(
        { kind: 'md', number, title: `Mesoscale Discussion ${number}`, expires, textUrl: `${SPC}/md/md${pad4(number)}.html` },
        href,
      ),
    ];
  });
  return Promise.all(mds);
}

export interface ProductText {
  text: string;
  /** one-line summary pulled from the text, e.g. "Severe potential, watch likely" */
  summary: string;
  /** chance SPC will issue a watch, from an MD */
  watchChance: number | null;
  pds: boolean;
}

function dedent(text: string) {
  const lines = text.replace(/\r/g, '').split('\n');
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)![0].length));
  return lines
    .map((l) => l.slice(indent))
    .join('\n')
    .trim();
}

function oneLine(s: string) {
  return s.replace(/\s+/g, ' ').trim();
}

export async function getProductText(url: string): Promise<ProductText> {
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new FetchError('Could not reach spc.noaa.gov');
  }
  if (!response.ok) throw new FetchError(`spc.noaa.gov returned ${response.status}`, response.status);
  const html = new DOMParser().parseFromString(await response.text(), 'text/html');
  const pre = html.querySelector('pre');
  const text = dedent(pre?.textContent ?? '');

  const concerning = text.match(/Concerning\.\.\.([\s\S]*?)\n\s*\n/i);
  const threats = text.match(/\* Primary threats include\.\.\.\n([\s\S]*?)\n\s*\n/i);
  const chance = text.match(/Probability of Watch Issuance\.\.\.(\d+) percent/i);
  const summary = concerning
    ? oneLine(concerning[1]).replace(/\.\.\./g, ', ')
    : threats
      ? threats[1]
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .join('. ')
      : '';
  return {
    text,
    summary,
    watchChance: chance ? Number(chance[1]) : null,
    pds: /PARTICULARLY DANGEROUS SITUATION/i.test(text),
  };
}
