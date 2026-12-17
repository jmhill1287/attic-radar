// The severe layout's radar: a still picture of the newest national mosaic, with the
// warnings and watches around home. Tapping it opens the Radar screen. Loaded on its
// own so the Now screen doesn't carry MapLibre on calm days.
import { useQuery } from '@tanstack/react-query';
import { useWarnings, useWatches } from '../data/queries';
import { clockTime } from '../lib/format';
import type { Home } from '../lib/settings';
import { WarningLayer, WatchLayer } from '../map/layers';
import { WxMap } from '../map/WxMap';
import { MosaicLayer } from '../radar/MosaicLayer';
import { mosaicValid } from '../radar/source';
import { Freshness } from './Freshness';

const MIN = 60_000;

interface Props {
  home: Home;
  now: Date;
  timeZone?: string;
}

export default function RadarCard({ home, now, timeZone }: Props) {
  // shares the Radar screen's query, so opening it is instant
  const valid = useQuery({ queryKey: ['mosaic-valid'], queryFn: mosaicValid, refetchInterval: MIN });
  const warnings = useWarnings();
  const watches = useWatches();
  const open = () => {
    location.hash = '#/radar';
  };

  return (
    <section className="radarcard" aria-labelledby="radarcard-h">
      <h2 id="radarcard-h" className="section-title">
        Radar
      </h2>
      {/* the link below does the same for keyboards and screen readers */}
      <div className="radarcard__map" onClick={open} aria-hidden="true">
        <WxMap home={home} homeZoom={7} label="Radar and warnings around home" interactive={false}>
          <MosaicLayer valid={valid.data} frame={0} visible latestOnly />
          <WatchLayer products={watches.data} visible now={now} timeZone={timeZone} />
          <WarningLayer alerts={warnings.data?.alerts} now={now} timeZone={timeZone} />
        </WxMap>
      </div>
      <div className="radarcard__foot">
        {valid.data ? (
          <Freshness at={valid.data} now={now} label={`Radar from ${clockTime(valid.data, timeZone)},`} staleAfter={15} oldAfter={30} />
        ) : (
          <p className={valid.error ? 'problem' : 'fresh'}>
            {valid.error ? `Radar unavailable: ${(valid.error as Error).message}` : 'Loading the radar'}
          </p>
        )}
        <a className="button" href="#/radar">
          Open Radar
        </a>
      </div>
      {/* the map's own credits would cover a third of a map this small */}
      <p className="fresh radarcard__credits">
        Radar mosaic: Iowa Environmental Mesonet. Map: OpenFreeMap, © OpenMapTiles, data from OpenStreetMap.
      </p>
    </section>
  );
}
