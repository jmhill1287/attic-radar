import { useState } from 'react';
import { Conditions } from '../components/Conditions';
import { DailyList, HourlyStrip } from '../components/Forecasts';
import { HomePicker } from '../components/HomePicker';
import { OfficeText } from '../components/OfficeText';
import { PlacesPanel } from '../components/Places';
import { ReadyCard } from '../components/ReadyCard';
import { RiskLadder } from '../components/RiskLadder';
import { StatusBand } from '../components/StatusBand';
import { useAlerts, useForecast, useHourly, useObservation, useOfficeText, usePoint, useRisk } from '../data/queries';
import { clockTime } from '../lib/format';
import { useNow } from '../lib/hooks';
import { useHomeSevere } from '../lib/severe';
import { usePlace, useSettings } from '../lib/settings';
import './now.css';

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

  const point = usePoint(place);
  const alerts = useAlerts(place);
  const risk = useRisk(place);
  const obs = useObservation(point.data);
  const forecast = useForecast(point.data);
  const hourly = useHourly(point.data);
  const office = useOfficeText(point.data);

  if (!place) return ready ? <Welcome /> : <p className="fresh">Finding home</p>;

  const tz = point.data?.timeZone;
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
      />

      {!away && !severe.shelter && severe.ready && <ReadyCard reason={severe.ready} now={now} timeZone={tz} />}

      {pointError && (
        <p className="problem now__point-error">
          Couldn’t look up the NWS forecast area for {where} ({pointError.message}). Conditions and forecasts will load
          once it responds.
        </p>
      )}

      <div className="now__cols">
        <div className="now__col">
          <Conditions obs={obs.data} error={obs.error as Error | null} settings={settings} now={now} timeZone={tz} />
          <RiskLadder days={risk.data} error={risk.error as Error | null} now={now} timeZone={tz} where={where} />
        </div>
        <div className="now__col">
          <HourlyStrip forecast={hourly.data} error={hourly.error as Error | null} settings={settings} now={now} timeZone={tz} />
          <DailyList forecast={forecast.data} error={forecast.error as Error | null} settings={settings} now={now} timeZone={tz} />
          <OfficeText text={office.data} error={office.error as Error | null} now={now} timeZone={tz} />
        </div>
      </div>
    </div>
  );
}
