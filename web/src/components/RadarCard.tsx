// The Now screen's radar: a still picture of the newest national mosaic, with the warnings
// and watches around the place, at the zoom the Radar screen opens with. Tapping it opens
// Radar. It's loaded on its own, so the rest of the Now screen never waits for MapLibre.
// Map and radar credits are on the Radar screen and in Settings; they'd cover a third of this.
import { useQuery } from '@tanstack/react-query';
import { useWarnings, useWatches } from '../data/queries';
import { clockTime } from '../lib/format';
import type { Home } from '../lib/settings';
import { WarningLayer, WatchLayer } from '../map/layers';
import { RADAR_ZOOM, WxMap } from '../map/WxMap';
import { MosaicLayer } from '../radar/MosaicLayer';
import { mosaicValid } from '../radar/source';
import { Freshness } from './Freshness';

const MIN = 60_000;

interface Props {
  home: Home | null;
  /** where the picture is centered: home, or another place being looked at */
  place: Home;
  now: Date;
  timeZone?: string;
}

/** The picture and its time. The map is made once, so give it a new key for a new place. */
export default function RadarCard({ home, place, now, timeZone }: Props) {
  // shares the Radar screen's query
  const valid = useQuery({ queryKey: ['mosaic-valid'], queryFn: mosaicValid, refetchInterval: MIN });
  const warnings = useWarnings();
  const watches = useWatches();
  const time = valid.data && clockTime(valid.data, timeZone);

  return (
    <>
      <a className="radarcard__map" href="#/radar" aria-label="Open Radar">
        <WxMap home={home} place={place} homeZoom={RADAR_ZOOM} label="Radar picture" interactive={false}>
          <MosaicLayer valid={valid.data} frame={0} visible latestOnly />
          <WatchLayer products={watches.data} visible now={now} timeZone={timeZone} />
          <WarningLayer alerts={warnings.data?.alerts} now={now} timeZone={timeZone} />
        </WxMap>
      </a>
      {time ? (
        <Freshness at={valid.data} now={now} current={time} label={`${time},`} staleAfter={15} oldAfter={30} />
      ) : (
        <p className={valid.error ? 'problem' : 'fresh'}>
          {valid.error ? `Radar unavailable: ${(valid.error as Error).message}` : 'Loading the radar'}
        </p>
      )}
    </>
  );
}
