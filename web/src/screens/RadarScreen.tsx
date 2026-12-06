import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Segmented } from '../components/Segmented';
import { usePoint, useWarnings, useWatches } from '../data/queries';
import { age, clockTime, kmhToUnit, WIND_LABEL } from '../lib/format';
import { distanceKm } from '../lib/geo';
import { useNow } from '../lib/hooks';
import { useHomeSevere } from '../lib/severe';
import { updateSettings, usePlace, useSettings } from '../lib/settings';
import { GeoLayer, type FeatureCollection } from '../map/GeoLayer';
import { WarningLayer, WatchLayer } from '../map/layers';
import { WxMap } from '../map/WxMap';
import { colorAt, CORRELATION, cssGradient, DIFFERENTIAL, PHASE, REFLECTIVITY, VELOCITY, type Palette } from '../radar/colormaps';
import { MosaicLayer } from '../radar/MosaicLayer';
import { RadarLayer } from '../radar/RadarLayer';
import { Scrubber } from '../radar/Scrubber';
import { RADAR_SITES } from '../radar/sites';
import {
  availableTilts,
  hasLive,
  listScans,
  loadLive,
  loadScan,
  loadStorm,
  MOSAIC_MINUTES,
  mosaicValid,
  productCode,
  type ProductLetter,
  type Scan,
  type ScanRef,
} from '../radar/source';
import { StormLayer } from '../radar/StormLayer';
import './radar.css';

type Mode = 'mosaic' | ProductLetter;

const PRODUCT_INFO: Record<ProductLetter, { label: string; name: string; palette: Palette }> = {
  B: { label: 'Reflectivity', name: 'Reflectivity', palette: REFLECTIVITY },
  G: { label: 'Velocity', name: 'Velocity', palette: VELOCITY },
  C: { label: 'CC', name: 'Correlation coefficient', palette: CORRELATION },
  X: { label: 'ZDR', name: 'Differential reflectivity', palette: DIFFERENTIAL },
  K: { label: 'KDP', name: 'Specific differential phase', palette: PHASE },
};
const MODES: [Mode, string][] = [
  ['mosaic', 'Mosaic'],
  ...(Object.keys(PRODUCT_INFO) as ProductLetter[]).map((l): [Mode, string] => [l, PRODUCT_INFO[l].label]),
];
const LOOP_LENGTH = 8;
const MIN = 60_000;

/** Load scans in the background, newest first, and hand back the ones that are ready (oldest first). */
function useScans(refs: ScanRef[] | undefined) {
  const [loaded, setLoaded] = useState<Map<string, Scan>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const keys = refs?.map((r) => r.key).join('|') ?? '';
  useEffect(() => {
    if (!refs?.length) return;
    let cancelled = false;
    setError(null);
    (async () => {
      for (const ref of [...refs].reverse()) {
        try {
          const scan = await loadScan(ref);
          if (cancelled) return;
          setLoaded((prev) => (prev.has(ref.key) ? prev : new Map(prev).set(ref.key, scan)));
        } catch (err) {
          if (!cancelled) setError((err as Error).message);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys]);
  const scans = (refs ?? []).map((r) => loaded.get(r.key)).filter((s): s is Scan => !!s);
  return { scans, error };
}

/** The newest storm product issued no later than the scan being shown. */
function useStormAt(site: string, code: 'NST' | 'NTV' | 'NMD', at: Date | undefined, enabled: boolean, fast: boolean) {
  const list = useQuery({
    queryKey: ['storm-list', site, code],
    queryFn: () => listScans(site, code, 12),
    enabled,
    refetchInterval: fast ? MIN : 2 * MIN,
  });
  const ref = at ? [...(list.data ?? [])].reverse().find((r) => r.time.getTime() <= at.getTime() + 2 * MIN) : undefined;
  return useQuery({
    queryKey: ['storm', ref?.key],
    queryFn: () => loadStorm(ref!),
    enabled: enabled && !!ref,
    staleTime: Infinity,
  }).data;
}

function rings(lat: number, lon: number): FeatureCollection {
  const toRad = Math.PI / 180;
  const features = [50, 100].map((miles) => {
    const δ = (miles * 1.609344) / 6371;
    const coords: number[][] = [];
    for (let b = 0; b <= 360; b += 3) {
      const θ = b * toRad;
      const φ1 = lat * toRad;
      const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
      const λ2 = lon * toRad + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
      coords.push([λ2 / toRad, φ2 / toRad]);
    }
    return { type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: { miles } };
  });
  return { type: 'FeatureCollection', features };
}

const hex = ([r, g, b]: number[]) => `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;

function tickPosition(p: Palette, value: number) {
  const lo = p.stops[0][0];
  const hi = p.stops[p.stops.length - 1][0];
  return ((value - lo) / (hi - lo)) * 100;
}

export default function RadarScreen() {
  const settings = useSettings();
  const { home, place, where } = usePlace();
  // a warning to shelter from at home: check for new scans twice as often
  const fast = !!useHomeSevere().shelter;
  const now = useNow(10_000);
  const point = usePoint(place);
  const tz = point.data?.timeZone;

  const [mode, setMode] = useState<Mode>(place ? 'B' : 'mosaic');
  const [tiltFor, setTiltFor] = useState<Partial<Record<ProductLetter, number>>>({});
  const [chosenSite, setChosenSite] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const site = chosenSite ?? point.data?.radarStation ?? 'KTLX';
  const siteInfo = RADAR_SITES.find((s) => s.id === site);

  const nearby = useMemo(() => {
    const from = place ?? siteInfo ?? { lat: 39, lon: -96 };
    return [...RADAR_SITES]
      .map((s) => ({ ...s, km: distanceKm(from.lat, from.lon, s.lat, s.lon) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 6);
  }, [place, siteInfo]);

  // ── single-site scans
  const siteMode = mode !== 'mosaic';
  const letter: ProductLetter = siteMode ? mode : 'B';
  const tilts = useQuery({
    queryKey: ['tilts', site, letter],
    queryFn: () => availableTilts(site, letter),
    enabled: siteMode,
    staleTime: 30 * MIN,
  });
  const tilt = tilts.data?.includes(tiltFor[letter] ?? 0) ? (tiltFor[letter] ?? 0) : (tilts.data?.[0] ?? 0);
  const code = productCode(letter, tilt);
  const refs = useQuery({
    queryKey: ['scans', site, code],
    queryFn: () => listScans(site, code, LOOP_LENGTH),
    enabled: siteMode,
    refetchInterval: fast ? 30_000 : MIN,
  });
  const { scans: archived, error: scanError } = useScans(siteMode ? refs.data : undefined);

  // the newest lowest-tilt sweep from the real-time Level 2 feed, minutes ahead of Level 3
  const liveEnabled = siteMode && tilt === (tilts.data?.[0] ?? 0) && hasLive(letter);
  const live = useQuery({
    queryKey: ['live', site, letter],
    queryFn: () => loadLive(site, letter),
    enabled: liveEnabled,
    refetchInterval: fast ? 15_000 : 30_000,
  });
  const newestArchived = archived.at(-1)?.l3.time.getTime() ?? 0;
  const liveScan = liveEnabled && live.data && live.data.l3.time.getTime() > newestArchived + 30_000 ? live.data : null;
  const scans = liveScan ? [...archived, liveScan] : archived;

  // ── mosaic
  const valid = useQuery({ queryKey: ['mosaic-valid'], queryFn: mosaicValid, enabled: !siteMode, refetchInterval: MIN });

  // ── loop state
  const times = siteMode
    ? scans.map((s) => s.l3.time)
    : valid.data
      ? MOSAIC_MINUTES.map((m) => new Date(valid.data.getTime() - m * MIN))
      : [];
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const last = times.length - 1;
  const current = index < 0 || index > last ? last : index;

  // follow the newest scan unless the person has scrubbed back
  useEffect(() => {
    if (!playing) setIndex(-1);
  }, [site, code, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // play the loop, holding on the newest scan for a moment before starting over
  const hold = useRef(0);
  useEffect(() => {
    if (!playing || times.length < 2) return;
    const id = setInterval(() => {
      setIndex((i) => {
        const at = i < 0 ? last : i;
        if (at < last) return at + 1;
        if (hold.current++ < 2) return at;
        hold.current = 0;
        return 0;
      });
    }, 650);
    return () => clearInterval(id);
  }, [playing, last, times.length]);

  const shownTime = times[current];
  const latestTime = times[last];
  const minutesOld = latestTime ? (now.getTime() - latestTime.getTime()) / MIN : 0;
  const ageClass = minutesOld >= 20 ? ' radar__age--old' : minutesOld >= 10 ? ' radar__age--stale' : '';

  const info = PRODUCT_INFO[letter];
  const palette = info.palette;
  const windUnit = WIND_LABEL[settings.wind];
  const toUnit = (ms: number) => Math.round(kmhToUnit(ms * 3.6, settings.wind));

  const warnings = useWarnings();
  const watches = useWatches();
  const scan = siteMode ? (scans[current] ?? null) : null;
  const ringData = useMemo(() => (siteInfo ? rings(siteInfo.lat, siteInfo.lon) : null), [siteInfo]);

  // storm tracks, TVS and mesocyclones matched to the scan on screen
  const tracks = useStormAt(site, 'NST', shownTime, siteMode, fast);
  const tvs = useStormAt(site, 'NTV', shownTime, siteMode, fast);
  const meso = useStormAt(site, 'NMD', shownTime, siteMode, fast);

  const elevation = scan ? `${scan.l3.elevation.toFixed(1)}°` : '';
  const showingLive = !!scan && scan === liveScan;
  const describe = (value: number | null, rangeFolded: boolean) => {
    if (rangeFolded) return { title: 'Range folded', detail: 'The radar can’t measure velocity here', color: '#7b3fbf' };
    if (value == null) return null;
    const detail = `${info.name} at ${elevation}`;
    const color = hex(colorAt(palette, value));
    switch (letter) {
      case 'G': {
        const speed = toUnit(Math.abs(value));
        const title = speed === 0 ? `0 ${windUnit}` : `${speed} ${windUnit} ${value < 0 ? 'toward' : 'away from'} the radar`;
        return { title, detail, color };
      }
      case 'C':
        return { title: value.toFixed(2), detail: value < 0.8 ? `${detail}. Low values can mean debris or non-weather targets` : detail, color };
      case 'X':
        return { title: `${value.toFixed(1)} dB`, detail, color };
      case 'K':
        return { title: `${value.toFixed(2)} °/km`, detail, color };
      default:
        return { title: `${Math.round(value)} dBZ`, detail, color };
    }
  };

  // keep the map's attribution just above the floating panel
  const panelRef = useRef<HTMLElement>(null);
  const [panelHeight, setPanelHeight] = useState(0);
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setPanelHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // the panel folds down to just the loop, so more of the map shows on a phone
  const compact = settings.radarControls === 'compact';
  const setCompact = (c: boolean) => updateSettings({ radarControls: c ? 'compact' : 'full' });
  // a swipe on the handle folds (down) or unfolds (up); a tap toggles
  const swipe = useRef<{ y: number; done: boolean } | null>(null);
  const fold = (
    <button
      className="radar__fold"
      aria-expanded={!compact}
      aria-label={compact ? 'Show all radar controls' : 'Hide radar controls'}
      onPointerDown={(e) => {
        swipe.current = { y: e.clientY, done: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={(e) => {
        const s = swipe.current;
        const dy = s ? e.clientY - s.y : 0;
        if (s && Math.abs(dy) > 24) {
          setCompact(dy > 0);
          s.done = true;
          // the click that follows this pointerup must not undo the swipe
          setTimeout(() => (swipe.current = null), 0);
        }
      }}
      onClick={() => {
        if (!swipe.current?.done) setCompact(!compact);
        swipe.current = null;
      }}
    >
      <svg viewBox="0 0 28 14" aria-hidden="true">
        <path d={compact ? 'M4 10 14 4l10 6' : 'M4 4l10 6 10-6'} />
      </svg>
    </button>
  );

  const loading = siteMode ? !scans.length : !valid.data;
  const noTilts = siteMode && tilts.data && tilts.data.length === 0;
  const problem = noTilts
    ? `${site} isn’t sending ${info.name.toLowerCase()} right now`
    : siteMode
      ? ((refs.error as Error | null)?.message ?? scanError)
      : (valid.error as Error | null)?.message;

  return (
    <div className="radar" style={{ '--panel-h': `${panelHeight}px` } as CSSProperties}>
      <WxMap className="radar__map" home={home} place={place} homeZoom={7} label="Radar map">
        <MosaicLayer valid={valid.data} frame={current} visible={!siteMode} />
        <RadarLayer scan={scan} loopKeys={scans.map((s) => s.key)} palette={palette} visible={siteMode} describe={describe} />
        <GeoLayer
          id="range-rings"
          data={siteMode ? ringData : null}
          below="labels"
          line={{ 'line-color': 'rgba(151,165,179,0.45)', 'line-width': 1, 'line-dasharray': [3, 3] }}
        />
        <WatchLayer products={watches.data} visible now={now} timeZone={tz} />
        <WarningLayer alerts={warnings.data?.alerts} now={now} timeZone={tz} />
        <StormLayer tracks={tracks} tvs={tvs} meso={meso} place={place} where={where} wind={settings.wind} timeZone={tz} visible={siteMode} />
      </WxMap>

      <div className="radar__top">
        {siteMode ? (
          <button className="radar__site" aria-expanded={picking} onClick={() => setPicking(!picking)}>
            <span className="radar__site-id">{site}</span>
            <span className="radar__site-name">{siteInfo?.name ?? 'Radar site'}</span>
          </button>
        ) : (
          <span className="radar__site radar__site--static">
            <span className="radar__site-id">US</span>
            <span className="radar__site-name">National mosaic</span>
          </span>
        )}
        {latestTime && <span className={`radar__age${ageClass}`}>Latest {age(latestTime, now)}</span>}
      </div>

      {picking && siteMode && (
        <div className="radar__sites" role="dialog" aria-label="Choose a radar">
          <p className="radar__sites-title">Radars near {place ? where : site}</p>
          <ul>
            {nearby.map((s) => (
              <li key={s.id}>
                <button
                  className="radar__sites-item"
                  aria-current={s.id === site ? 'true' : undefined}
                  onClick={() => {
                    setChosenSite(s.id === point.data?.radarStation ? null : s.id);
                    setPicking(false);
                  }}
                >
                  <span className="radar__site-id">{s.id}</span>
                  <span>{s.name}</span>
                  <span className="radar__sites-km">{Math.round(s.km / 1.609344)} mi</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <section ref={panelRef} className={`radar__panel${compact ? ' radar__panel--compact' : ''}`} aria-label="Radar controls">
        {fold}
        {!compact && (
          <Segmented<Mode> legend="Radar product" hideLegend name="radar-mode" value={mode} options={MODES} onChange={setMode} />
        )}

        {!compact && siteMode && tilts.data && tilts.data.length > 1 && (
          <div className="radar__tilts">
            <Segmented<string>
              legend="Elevation"
              hideLegend
              name="radar-tilt"
              value={String(tilt)}
              options={tilts.data.map((t) => [String(t), t === 0 ? 'Lowest tilt' : `Tilt ${t + 1}`])}
              onChange={(t) => setTiltFor({ ...tiltFor, [letter]: Number(t) })}
            />
          </div>
        )}

        <div className="radar__loop">
          <button
            className="radar__play"
            onClick={() => setPlaying(!playing)}
            disabled={times.length < 2}
            aria-label={playing ? 'Pause the loop' : 'Play the loop'}
          >
            {playing ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
            )}
          </button>
          <Scrubber
            times={times}
            liveIndex={liveScan ? times.length - 1 : undefined}
            index={current}
            onChange={(i) => {
              setPlaying(false);
              setIndex(i === last ? -1 : i);
            }}
            label={shownTime ? clockTime(shownTime, tz) : 'loading'}
          />
          <span className="radar__time">
            {shownTime ? clockTime(shownTime, tz) : loading ? 'Loading' : ''}
            {compact ? (
              <span className="radar__ago">{siteMode ? info.name : 'Mosaic'}</span>
            ) : (
              shownTime && current !== last && <span className="radar__ago">{age(shownTime, now)}</span>
            )}
          </span>
        </div>

        {compact ? null : siteMode ? (
          <div className="colorbar">
            <span className="colorbar__title">
              {info.name}
              {elevation && ` at ${elevation}`}
              {showingLive && <span className="radar__live">Live, Level 2</span>}
            </span>
            <span className="colorbar__ramp" style={{ background: cssGradient(palette) }} aria-hidden="true" />
            <span className="colorbar__ticks">
              {palette.ticks.map((t) => (
                <span key={t} style={{ left: `${tickPosition(palette, t)}%` }}>
                  {letter === 'G' ? toUnit(Math.abs(t)) : t}
                </span>
              ))}
            </span>
            <span className="colorbar__ends">
              <span>{palette.ends[0]}</span>
              <span>{letter === 'G' ? windUnit : palette.units}</span>
              <span>{palette.ends[1]}</span>
            </span>
          </div>
        ) : (
          <p className="radar__note">
            Composite of every NWS radar, updated every 5 minutes. Pick a product for full detail from {site}.
          </p>
        )}

        {problem && <p className="problem">{problem}. Trying again every minute.</p>}
        {!compact && (
          <a className="radar__classic" href="/classic/">
            Classic radar
          </a>
        )}
      </section>
    </div>
  );
}
