// NOAA Weather Radio: which transmitters broadcast to a county (NWS's county coverage
// list), and which of them have a live online stream right now (wxradio.org, a
// volunteer-run Icecast server). Both allow CORS, so the browser fetches them directly.
import { getJson } from './http';

const COVERAGE_URL = 'https://www.weather.gov/source/nwr/JS/CCL.js';
const STREAMS_URL = 'https://wxradio.org/status-json.xsl';

export interface Transmitter {
  call: string;
  /** MHz, e.g. "162.550" */
  freq: string;
  /** where the antenna is, e.g. "Little Rock" */
  site: string;
  siteState: string;
  lat: number;
  lon: number;
  watts: number;
  /** "NORMAL", "OUT OF SERVICE" or "DEGRADED" */
  status: string;
  /** the NWS office that programs it, e.g. "Little Rock, AR" */
  office: string;
}

export interface Coverage {
  transmitter: Transmitter;
  /** which part of the county it reaches: "" or "ALL" for all of it, else e.g. "SW", "N 1/2" */
  part: string;
}

export interface CoverageList {
  /** six-digit SAME county code → transmitters that reach it */
  byCounty: Map<string, Coverage[]>;
  transmitters: Map<string, Transmitter>;
  /** two-letter state → SAME state digits, e.g. "AR" → "05" */
  stateCodes: Map<string, string>;
  /** county names by SAME code, e.g. "005119" → "Pulaski" */
  counties: Map<string, string>;
}

/**
 * NWS publishes the list as a script of parallel arrays (`CALLSIGN[12] = "WXJ51";`),
 * about 2.5 MB (470 KB compressed). Parse it as text; never run it.
 */
export async function getCoverage(): Promise<CoverageList> {
  const response = await fetch(COVERAGE_URL, { signal: AbortSignal.timeout(45_000) }).catch(() => {
    throw new Error('Could not reach weather.gov for the weather radio list');
  });
  if (!response.ok) throw new Error(`NWS weather radio list: HTTP ${response.status}`);
  const text = await response.text();
  const fields = new Map<string, string[]>();
  for (const m of text.matchAll(/^([A-Z]+)\[(\d+)\] = "(.*?)";/gm)) {
    let column = fields.get(m[1]);
    if (!column) fields.set(m[1], (column = []));
    column[Number(m[2])] = m[3];
  }
  const col = (name: string) => fields.get(name) ?? [];
  const [call, same, st, county, site, siteState, freq, lat, lon, pwr, status, wfo, remarks] = [
    'CALLSIGN', 'SAME', 'ST', 'COUNTY', 'SITENAME', 'SITESTATE', 'FREQ', 'LAT', 'LON', 'PWR', 'STATUS', 'WFO', 'REMARKS',
  ].map(col);
  if (!call.length) throw new Error('NWS weather radio list was empty');

  const byCounty = new Map<string, Coverage[]>();
  const transmitters = new Map<string, Transmitter>();
  const stateCodes = new Map<string, string>();
  const counties = new Map<string, string>();
  call.forEach((c, i) => {
    if (!c || !same[i]) return;
    let t = transmitters.get(c);
    if (!t) {
      t = {
        call: c,
        freq: freq[i],
        site: site[i],
        siteState: siteState[i],
        lat: Number(lat[i]),
        lon: Number(lon[i]),
        watts: Number(pwr[i]),
        status: status[i],
        office: (wfo[i] ?? '').replace('|', ', '),
      };
      transmitters.set(c, t);
    }
    const list = byCounty.get(same[i]) ?? [];
    list.push({ transmitter: t, part: remarks[i] ?? '' });
    byCounty.set(same[i], list);
    stateCodes.set(st[i], same[i].slice(1, 3));
    counties.set(same[i], county[i]);
  });
  return { byCounty, transmitters, stateCodes, counties };
}

/** NWS county zone ("ARC119") → SAME county code ("005119"). */
export function sameCode(list: CoverageList, countyZone: string) {
  const state = list.stateCodes.get(countyZone.slice(0, 2));
  return state ? `0${state}${countyZone.slice(3)}` : null;
}

const PARTS: Record<string, string> = {
  N: 'north', S: 'south', E: 'east', W: 'west', NE: 'northeast', NW: 'northwest', SE: 'southeast', SW: 'southwest',
};

/** "all of the county", "the southwest part", "scattered parts" */
export function describePart(part: string) {
  const p = part.trim().toUpperCase();
  if (!p || p === 'ALL') return 'all of the county';
  if (p === 'SCATTERED') return 'scattered parts of the county';
  if (p === 'CENTRAL') return 'the central part';
  const word = PARTS[p.replace(/ 1\/2|ERN$/, '')] ?? p.replace(/ 1\/2|ERN$/, '').toLowerCase();
  return /1\/2/.test(p) ? `the ${word} half` : `the ${word} part`;
}

export interface Stream {
  call: string;
  url: string;
  /** a backup feed of the same transmitter ("-alt1") */
  alternate: boolean;
  listeners: number;
  started: Date;
}

const CALLSIGN = /^(?:[KW][A-Z]{2}\d{2,3}|WZ\d{4})$/;

/** Streams online right now. A mount is named like "OK-Norman-KEC97" or "TX-Dallas-KEC56-alt1". */
export async function getStreams(): Promise<Stream[]> {
  const json = await getJson<{ icestats: { source?: unknown } }>(STREAMS_URL);
  const raw = json.icestats.source;
  const sources = (Array.isArray(raw) ? raw : raw ? [raw] : []) as {
    listenurl: string;
    listeners?: number;
    stream_start_iso8601?: string;
  }[];
  const streams: Stream[] = [];
  for (const s of sources) {
    const mount = s.listenurl.split('/').pop() ?? '';
    const call = mount.split('-').find((part) => CALLSIGN.test(part));
    if (!call) continue;
    streams.push({
      call,
      // the status page lists the plain-HTTP port; the same mount is served over HTTPS
      url: `https://wxradio.org/${mount}`,
      alternate: !mount.endsWith(call),
      listeners: s.listeners ?? 0,
      started: new Date(s.stream_start_iso8601 ?? NaN),
    });
  }
  // main feeds first
  return streams.sort((a, b) => Number(a.alternate) - Number(b.alternate));
}
