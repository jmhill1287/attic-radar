// NOAA Weather Radio: the transmitters that broadcast to home's county, their
// frequencies and SAME code (for setting up a battery radio), and a live stream where
// one exists.
import { Freshness } from '../components/Freshness';
import { describePart, sameCode, type Coverage, type Stream, type Transmitter } from '../data/nwr';
import { usePoint, useRadioCoverage, useRadioStreams } from '../data/queries';
import { distanceKm } from '../lib/geo';
import { useNow } from '../lib/hooks';
import { playRadio, stopRadio, useRadio, type PlayerStatus } from '../lib/radio';
import { usePlace } from '../lib/settings';
import './radio.css';

const MILES = 1.609344;
const NEARBY_MILES = 150;

const STATUS_TEXT: Record<PlayerStatus, string> = {
  idle: '',
  connecting: 'Connecting',
  playing: 'Playing live',
  reconnecting: 'Lost the stream, reconnecting',
  failed: 'Couldn’t connect. The stream may be down.',
};

function ListenButton({ stream, call, detail }: { stream: Stream; call: string; detail: string }) {
  const radio = useRadio();
  const mine = radio.station?.call === call;
  return (
    <div className="station__listen">
      {mine ? (
        <button className="button button--primary" onClick={stopRadio}>
          Stop
        </button>
      ) : (
        <button className="button" onClick={() => playRadio({ call, url: stream.url, detail })}>
          Listen
        </button>
      )}
      {mine && (
        <p className={`station__status${radio.status === 'failed' ? ' problem' : ''}`} aria-live="polite">
          {STATUS_TEXT[radio.status]}
        </p>
      )}
    </div>
  );
}

function StationRow({ c, stream, miles }: { c: Coverage | { transmitter: Coverage['transmitter']; part: null }; stream?: Stream; miles: number }) {
  const t = c.transmitter;
  const detail = `${t.freq} MHz, ${t.site}, ${t.siteState}`;
  const down = t.status !== 'NORMAL';
  return (
    <li className="station">
      <div className="station__head">
        <p className="station__freq">
          {t.freq}
          <span className="station__mhz"> MHz</span>
        </p>
        <p className="station__call">{t.call}</p>
      </div>
      <p className="station__where">
        Transmits from {t.site}, {t.siteState}, {Math.round(miles)} miles away.
        {c.part != null && ` Reaches ${describePart(c.part)}.`}
      </p>
      <p className="station__office">Programmed by NWS {t.office}</p>
      {down && <p className="problem">NWS lists this transmitter as {t.status.toLowerCase()}.</p>}
      {stream ? (
        <ListenButton stream={stream} call={t.call} detail={detail} />
      ) : (
        <p className="station__nostream">No online stream</p>
      )}
    </li>
  );
}

export function RadioScreen() {
  const { place, where } = usePlace();
  const point = usePoint(place);
  const coverage = useRadioCoverage();
  const streams = useRadioStreams();
  const now = useNow();

  if (!place) return <p className="fresh">Set home in Settings to see its weather radio stations.</p>;

  const list = coverage.data;
  const zone = point.data?.countyZone;
  const same = list && zone ? sameCode(list, zone) : null;
  const countyName = same ? list!.counties.get(same) : undefined;
  const live = new Map<string, Stream>();
  for (const s of streams.data ?? []) if (!live.has(s.call)) live.set(s.call, s);
  const milesTo = (lat: number, lon: number) => distanceKm(place.lat, place.lon, lat, lon) / MILES;

  // rough received strength (power over distance squared), so the first is the one to tune to
  const signal = (t: Transmitter) => t.watts / Math.max(1, milesTo(t.lat, t.lon)) ** 2;
  const local = (same && list?.byCounty.get(same)) || [];
  const sorted = [...local].sort(
    (a, b) =>
      Number(a.transmitter.status !== 'NORMAL') - Number(b.transmitter.status !== 'NORMAL') ||
      Number(!['', 'ALL'].includes(a.part)) - Number(!['', 'ALL'].includes(b.part)) ||
      signal(b.transmitter) - signal(a.transmitter),
  );
  const localStreams = sorted.filter((c) => live.has(c.transmitter.call));

  // no stream for the place's own transmitters: offer the nearest ones that are online
  const nearby =
    list && streams.data && !localStreams.length
      ? [...live.values()]
          .map((s) => ({ s, t: list.transmitters.get(s.call) }))
          .filter((x): x is { s: Stream; t: NonNullable<typeof x.t> } => !!x.t)
          .map((x) => ({ ...x, miles: milesTo(x.t.lat, x.t.lon) }))
          .filter((x) => x.miles <= NEARBY_MILES)
          .sort((a, b) => a.miles - b.miles)
          .slice(0, 3)
      : [];

  const problem = (coverage.error ?? point.error) as Error | null;

  return (
    <div className="radio">
      <h1 className="screen-title">Weather radio</h1>

      {problem && <p className="problem">{problem.message}</p>}
      {!list || !point.data ? (
        !problem && <p className="fresh">Loading the NWS transmitter list</p>
      ) : !same || !sorted.length ? (
        <p>NWS doesn’t list a weather radio transmitter for {where}’s county.</p>
      ) : (
        <>
          <section aria-labelledby="stations-h">
            <h2 id="stations-h" className="section-title">
              Stations for {where}
              {countyName && (
                <span className="radio__county">
                  {' '}
                  in {countyName}, {zone!.slice(0, 2)}
                </span>
              )}
            </h2>
            <ul className="radio__stations">
              {sorted.map((c) => (
                <StationRow
                  key={c.transmitter.call}
                  c={c}
                  stream={live.get(c.transmitter.call)}
                  miles={milesTo(c.transmitter.lat, c.transmitter.lon)}
                />
              ))}
            </ul>
          </section>

          <section className="radio__same" aria-labelledby="same-h">
            <h2 id="same-h" className="section-title">
              Setting up a battery radio
            </h2>
            <p>
              Tune it to <strong>{sorted[0].transmitter.freq} MHz</strong>. To hear alerts for this county only, enter
              SAME code <strong className="radio__code">{same}</strong>.
            </p>
          </section>

          {nearby.length > 0 && (
            <section aria-labelledby="nearby-h">
              <h2 id="nearby-h" className="section-title">
                Nearest online streams
              </h2>
              <p className="radio__lede">
                None of the stations above stream online right now. These are the closest that do. A station
                programmed by the same NWS office airs the same warnings.
              </p>
              <ul className="radio__stations">
                {nearby.map(({ s, t, miles }) => (
                  <StationRow key={t.call} c={{ transmitter: t, part: null }} stream={s} miles={miles} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <section className="radio__note">
        <p>
          Online streams are run by volunteers through{' '}
          <a href="https://wxradio.org/" rel="noreferrer">
            wxradio.org
          </a>
          . They can run a minute or more behind the broadcast and can drop out during storms. Your battery weather
          radio is the one to rely on.
        </p>
        <Freshness
          at={streams.dataUpdatedAt ? new Date(streams.dataUpdatedAt) : undefined}
          now={now}
          label="Stream list checked"
          staleAfter={15}
          oldAfter={60}
        />
        {streams.error && <p className="problem">Couldn’t check which streams are online: {(streams.error as Error).message}</p>}
      </section>
    </div>
  );
}
