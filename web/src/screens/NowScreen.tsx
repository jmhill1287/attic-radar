import { Conditions } from '../components/Conditions';
import { DailyList, HourlyStrip } from '../components/Forecasts';
import { HomePicker } from '../components/HomePicker';
import { OfficeText } from '../components/OfficeText';
import { RiskLadder } from '../components/RiskLadder';
import { StatusBand } from '../components/StatusBand';
import { useAlerts, useForecast, useHourly, useObservation, useOfficeText, usePoint, useRisk } from '../data/queries';
import { clockTime } from '../lib/format';
import { useNow } from '../lib/hooks';
import { useSettings } from '../lib/settings';
import './now.css';

function Welcome() {
  return (
    <div className="welcome">
      <h1 className="welcome__title">Where’s home?</h1>
      <p className="welcome__lede">
        Everything here is for one place: conditions, alerts, and the severe storm risk at your house. It’s saved on
        this device only.
      </p>
      <HomePicker />
    </div>
  );
}

export function NowScreen() {
  const settings = useSettings();
  const now = useNow();
  const { home } = settings;

  const point = usePoint(home);
  const alerts = useAlerts(home);
  const risk = useRisk(home);
  const obs = useObservation(point.data);
  const forecast = useForecast(point.data);
  const hourly = useHourly(point.data);
  const office = useOfficeText(point.data);

  if (!home) return <Welcome />;

  const tz = point.data?.timeZone;
  const place = point.data ? `${point.data.city}, ${point.data.state}` : home.label;
  // points is a one-time lookup; if it fails, everything below it waits on it
  const pointError = point.error as Error | null;

  return (
    <div className="now">
      <header className="now__head">
        <h1 className="now__place">{place}</h1>
        <p className="now__clock">
          <time dateTime={now.toISOString()}>{clockTime(now, tz)}</time>
        </p>
      </header>

      <StatusBand
        data={alerts.data}
        error={alerts.error as Error | null}
        checkedAt={alerts.dataUpdatedAt ? new Date(alerts.dataUpdatedAt) : undefined}
        now={now}
        timeZone={tz}
      />

      {pointError && (
        <p className="problem now__point-error">
          Couldn’t look up the NWS forecast area for home ({pointError.message}). Conditions and forecasts will load
          once it responds.
        </p>
      )}

      <div className="now__cols">
        <div className="now__col">
          <Conditions obs={obs.data} error={obs.error as Error | null} settings={settings} now={now} timeZone={tz} />
          <RiskLadder days={risk.data} error={risk.error as Error | null} now={now} timeZone={tz} />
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
