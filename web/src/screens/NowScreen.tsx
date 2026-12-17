import { lazy, Suspense, useMemo, useState } from 'react';
import { CompareCard } from '../components/CompareCard';
import { Details } from '../components/Details';
import { DailyList, HourlyStrip } from '../components/Forecasts';
import { HomePicker } from '../components/HomePicker';
import { NearbyWarnings } from '../components/NearbyWarnings';
import { NextHour } from '../components/NextHour';
import { NowCard } from '../components/NowCard';
import { OfficeText } from '../components/OfficeText';
import { PlacesPanel } from '../components/Places';
import { ReadyCard } from '../components/ReadyCard';
import { RiskLadder, SevereLine, todayLevel } from '../components/RiskLadder';
import { Segmented } from '../components/Segmented';
import { StatusBand } from '../components/StatusBand';
import { nextHour, summaryLine, totals } from '../data/forecast/everyday';
import {
  useAirQuality,
  useAlerts,
  useComparison,
  useEveryday,
  useObservation,
  useOfficeText,
  usePoint,
  usePressureTrend,
  useRisk,
} from '../data/queries';
import { clockTime } from '../lib/format';
import { homeMode, useHomeLayout, type Layout } from '../lib/homeMode';
import { useNow } from '../lib/hooks';
import { useHomeSevere } from '../lib/severe';
import { usePlace, useSettings } from '../lib/settings';
import './now.css';

// carries MapLibre, so it loads only when the severe layout shows
const RadarCard = lazy(() => import('../components/RadarCard'));

function Welcome() {
  return (
    <div className="welcome">
      <h1 className="welcome__title">Where’s home?</h1>
      <p className="welcome__lede">
        Everything here is for one place: conditions, alerts, and the severe storm risk at your house. It’s saved on
        this device only. To set it for every device, add HOME_LAT and HOME_LON to the home server’s .env file.
      </p>
      <HomePicker />
    </div>
  );
}

export function NowScreen() {
  const settings = useSettings();
  const now = useNow();
  const { place, where, ready, away } = usePlace();
  const severe = useHomeSevere();
  const [choosing, setChoosing] = useState(false);
  const [moreWeather, setMoreWeather] = useState(false);

  const point = usePoint(place);
  const alerts = useAlerts(place);
  const risk = useRisk(place);
  const obs = useObservation(point.data);
  const trend = usePressureTrend(obs.data?.stationId);
  const air = useAirQuality(place);
  const wx = useEveryday(place);
  const cmp = useComparison(place);
  const office = useOfficeText(point.data);

  // the summary and next-hour chart only change with the data or the minute
  const minute = Math.floor(now.getTime() / 60_000);
  const { summary, next, next24 } = useMemo(() => {
    const at = new Date(minute * 60_000);
    const e = wx.data;
    return {
      summary: e ? summaryLine(e, at) : null,
      next: e ? nextHour(wx.pirate ?? null, wx.best ?? null, e.hours, at) : null,
      next24: e ? totals(e.hours, at) : { precipMm: null, snowCm: null },
    };
  }, [wx.data, wx.pirate, wx.best, minute]);

  const tz = point.data?.timeZone;
  const level = todayLevel(risk.data);
  // home's mode; unknown (null) until home's alerts load, so nothing switches on a guess
  const mode = severe.alerts.data ? homeMode(severe.views, away ? -1 : level, now) : null;
  const { layout, choose, ended, dismissEnded } = useHomeLayout(mode, now, tz);
  // the severe layout is about home; another place always gets the everyday one
  const severeLayout = !away && layout === 'severe';

  if (!place) return ready ? <Welcome /> : <p className="fresh">Finding home</p>;

  // severe storm risk: one line on quiet days, the ladder from Marginal, up under Now from Slight
  const ladder = <RiskLadder days={risk.data} error={risk.error as Error | null} now={now} timeZone={tz} where={where} />;
  const placeName = point.data ? `${point.data.city}, ${point.data.state}` : place.label;
  // points is a one-time lookup; if it fails, everything below it waits on it
  const pointError = point.error as Error | null;

  return (
    <div className="now">
      <header className="now__head">
        <div className="now__where">
          <h1 className="now__place">{placeName}</h1>
          <button className="text-button now__other" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
            Other places
          </button>
        </div>
        <p className="now__clock">
          <time dateTime={now.toISOString()}>{clockTime(now, tz)}</time>
        </p>
      </header>

      {choosing && <PlacesPanel onDone={() => setChoosing(false)} />}

      <StatusBand
        data={alerts.data}
        error={alerts.error as Error | null}
        checkedAt={alerts.dataUpdatedAt ? new Date(alerts.dataUpdatedAt) : undefined}
        now={now}
        timeZone={tz}
        where={where}
        severe={severeLayout ? { home: place } : undefined}
      />

      {!away && mode?.mode === 'severe' && (
        <div className="now__switch">
          <Segmented<Layout>
            legend="Show"
            hideLegend
            name="now-layout"
            value={layout}
            options={[
              ['severe', 'Severe weather'],
              ['everyday', 'Everyday weather'],
            ]}
            onChange={choose}
          />
        </div>
      )}

      {!away && !severeLayout && ended && (
        <p className="now__ended" role="status">
          <span>{ended} Back to everyday weather.</span>
          <button className="text-button" onClick={dismissEnded}>
            OK
          </button>
        </p>
      )}

      {severeLayout && severe.shelter && (
        <a className="now__open-severe" href="#/severe" style={{ borderColor: severe.shelter.color }}>
          <span className="now__open-severe-title">Open severe mode</span>
          <span className="now__open-severe-sub">Your shelter checklist and when the storm reaches home, with the screen kept on</span>
        </a>
      )}

      {!away && !severe.shelter && severe.ready && <ReadyCard reason={severe.ready} now={now} timeZone={tz} />}

      {pointError && (
        <p className="problem now__point-error">
          Couldn’t look up the NWS forecast area for {where} ({pointError.message}). Conditions and forecasts will load
          once it responds.
        </p>
      )}

      {severeLayout ? (
        /* On phones: radar, risk, warnings nearby, the forecasters' notes, then the weather. */
        <div className="now__cols">
          <div className="now__col now__col--main">
            <Suspense fallback={<p className="fresh">Loading the radar</p>}>
              <RadarCard home={place} now={now} timeZone={tz} />
            </Suspense>
            {ladder}
            <NearbyWarnings
              home={place}
              homeIds={new Set(alerts.data?.alerts.map((a) => a.id) ?? [])}
              now={now}
              timeZone={tz}
            />
          </div>
          <div className="now__col now__col--side">
            <OfficeText text={office.data} error={office.error as Error | null} now={now} timeZone={tz} />
            <NowCard
              obs={obs.data}
              obsError={obs.error as Error | null}
              current={wx.best?.current}
              currentFetched={wx.best?.fetched}
              today={wx.data?.days[0]}
              summary={summary}
              settings={settings}
              now={now}
              timeZone={tz}
              compact
            />
            {next && <NextHour next={next} now={now} timeZone={tz} />}
            <HourlyStrip
              e={wx.data}
              updated={wx.nwsHourlyUpdated}
              error={wx.error}
              settings={settings}
              now={now}
              count={12}
              title="Next 12 hours"
            />
            <button className="button now__more" aria-expanded={moreWeather} onClick={() => setMoreWeather(!moreWeather)}>
              {moreWeather ? 'Hide 10 days and details' : 'Show 10 days and details'}
            </button>
            {moreWeather && (
              <>
                <DailyList
                  e={wx.data}
                  updated={wx.nwsDailyUpdated}
                  bestFetched={wx.best?.fetched}
                  currentC={obs.data?.tempC ?? wx.best?.current?.tempC}
                  error={wx.error}
                  settings={settings}
                  now={now}
                />
                <Details
                  obs={obs.data}
                  trend={trend.data}
                  current={wx.best?.current}
                  currentFetched={wx.best?.fetched}
                  days={wx.data?.days ?? []}
                  next24={next24}
                  air={air.data}
                  settings={settings}
                  now={now}
                  timeZone={tz}
                />
              </>
            )}
          </div>
        </div>
      ) : (
        /* On phones the two columns stack: now, next hour, hours, days, severe, details, notes. */
        <div className="now__cols">
          <div className="now__col now__col--main">
            <NowCard
              obs={obs.data}
              obsError={obs.error as Error | null}
              current={wx.best?.current}
              currentFetched={wx.best?.fetched}
              today={wx.data?.days[0]}
              summary={summary}
              settings={settings}
              now={now}
              timeZone={tz}
            />
            {level >= 2 && ladder}
            {next && <NextHour next={next} now={now} timeZone={tz} />}
            <HourlyStrip e={wx.data} updated={wx.nwsHourlyUpdated} error={wx.error} settings={settings} now={now} />
            <DailyList
              e={wx.data}
              updated={wx.nwsDailyUpdated}
              bestFetched={wx.best?.fetched}
              currentC={obs.data?.tempC ?? wx.best?.current?.tempC}
              error={wx.error}
              settings={settings}
              now={now}
            />
          </div>
          <div className="now__col now__col--side">
            {level === 1 && ladder}
            {level < 1 && <SevereLine days={risk.data} error={risk.error as Error | null} now={now} timeZone={tz} />}
            <Details
              obs={obs.data}
              trend={trend.data}
              current={wx.best?.current}
              currentFetched={wx.best?.fetched}
              days={wx.data?.days ?? []}
              next24={next24}
              air={air.data}
              settings={settings}
              now={now}
              timeZone={tz}
            />
            <CompareCard cmp={cmp} settings={settings} now={now} timeZone={tz} />
            <OfficeText text={office.data} error={office.error as Error | null} now={now} timeZone={tz} />
          </div>
        </div>
      )}
    </div>
  );
}
