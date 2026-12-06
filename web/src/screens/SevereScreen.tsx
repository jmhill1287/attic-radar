// Severe mode: everything that matters while home is under a tornado warning (or a
// destructive storm, extreme wind or flash flood emergency), on one screen.
import { useState } from 'react';
import { AlertRow, alertEnd } from '../components/AlertRow';
import { Checklist } from '../components/Checklist';
import { Freshness } from '../components/Freshness';
import type { AlertView } from '../data/alerts';
import { endPractice } from '../data/practice';
import { usePoint } from '../data/queries';
import { SHELTER_STEPS } from '../lib/checklist';
import { clockTime, kmhToUnit, untilTime, WIND_LABEL } from '../lib/format';
import { useNow } from '../lib/hooks';
import { timeLeft, useHomeSevere, useWakeLock } from '../lib/severe';
import { backHome, usePlace, useSettings, type Home } from '../lib/settings';
import { approachHome, compassWord, parseMotion } from '../lib/stormMotion';
import './severe.css';

function StormEta({ view, home, now, timeZone }: { view: AlertView; home: Home; now: Date; timeZone?: string }) {
  const settings = useSettings();
  const motion = parseMotion(view.alert.parameters.eventMotionDescription?.[0]);
  const approach = motion && approachHome(motion, home);
  if (!motion || !approach) return null;

  const minutes = Math.round((approach.at.getTime() - now.getTime()) / 60_000);
  const at = clockTime(approach.at, timeZone);
  const when = minutes <= 1 ? 'any minute now' : `in about ${minutes} min`;
  const miles = Math.round(approach.miles);
  let headline: string;
  let sub: string;
  if (minutes < -2) {
    headline = 'Projected to be past home';
    sub = `Its closest point to home was around ${at}. Stay sheltered until the warning ends.`;
  } else if (approach.side == null) {
    headline = `Reaches home around ${at}`;
    sub = when[0].toUpperCase() + when.slice(1);
  } else {
    headline = `Closest to home around ${at}`;
    sub = `About ${miles} mile${miles === 1 ? '' : 's'} to the ${approach.side}, ${when}`;
  }
  const speed = Math.round(kmhToUnit(motion.kmh, settings.wind));

  return (
    <section className="severe__eta" aria-labelledby="eta-h">
      <h2 id="eta-h" className="section-title">
        The storm
      </h2>
      <p className="severe__eta-headline">{headline}</p>
      <p className="severe__eta-sub">{sub}</p>
      <p className="fresh severe__eta-how">
        Moving {compassWord(motion.bearing)} at {speed} {WIND_LABEL[settings.wind]}. An estimate from where NWS placed
        the storm at {clockTime(motion.time, timeZone)}, if it keeps the same speed and direction.
      </p>
    </section>
  );
}

function WarningText({ view }: { view: AlertView }) {
  const [open, setOpen] = useState(false);
  const { alert } = view;
  return (
    <section className="severe__section">
      <button className="text-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide the full warning' : 'Read the full warning'}
      </button>
      {open && (
        <div className="alert-text">
          {alert.description.split(/\n\s*\n/).map((para, i) => (
            <p key={i}>{para.replace(/\s*\n\s*/g, ' ')}</p>
          ))}
          <p className="alert-text__meta">
            Issued by {alert.sender} for {alert.areaDesc}
          </p>
          {view.practice && (
            <p className="alert-text__meta">
              This is the Jan 12, 2023 Selma, Alabama tornado emergency, moved so the storm heads for your home. The
              places and times in its text are from then.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function ScreenStatus({ on }: { on: boolean }) {
  const { supported, held } = useWakeLock(on);
  return (
    <p className="fresh severe__awake">
      {held
        ? 'The screen stays on while this is open.'
        : supported
          ? 'Trying to keep the screen on.'
          : 'This browser can’t keep the screen on, so it may lock as usual.'}
    </p>
  );
}

function NoWarning() {
  const { ready, views, alerts } = useHomeSevere();
  const now = useNow();
  if (!alerts.data) {
    return (
      <div className="severe severe--calm">
        <h1 className="screen-title">Checking for warnings</h1>
        {alerts.error && <p className="problem">{(alerts.error as Error).message}. Trying again.</p>}
      </div>
    );
  }
  return (
    <div className="severe severe--calm">
      <h1 className="screen-title">No warning for home</h1>
      <p className="severe__calm-lede">
        {ready
          ? 'Nothing to take shelter from right now, but stay ready.'
          : views.length
            ? 'Nothing to take shelter from right now. Other alerts for home are on the Now screen.'
            : 'Nothing is in effect for home right now.'}
      </p>
      <Freshness at={new Date(alerts.dataUpdatedAt)} now={now} label="Checked" staleAfter={5} oldAfter={15} />
      <a className="button severe__back" href="#/">
        Go to the Now screen
      </a>
    </div>
  );
}

export function SevereScreen() {
  const { home } = usePlace();
  const { shelter, views, alerts } = useHomeSevere();
  const now = useNow(5_000);
  const point = usePoint(home);
  const tz = point.data?.timeZone;
  const [othersOpen, setOthersOpen] = useState<string | null>(null);

  if (!shelter || !home) return <NoWarning />;

  const { alert } = shelter;
  const end = alertEnd(shelter);
  const others = views.filter((v) => v !== shelter);
  const instruction = alert.instruction.replace(/\s*\n\s*/g, ' ').trim();

  return (
    <div className="severe">
      {shelter.practice && (
        <div className="severe__practice" role="note">
          <p>
            <strong>Practice, not a real warning</strong>
          </p>
          <button className="button" onClick={endPractice}>
            End practice
          </button>
        </div>
      )}

      <section className="severe__hero" style={{ background: shelter.color, color: shelter.ink }} aria-live="assertive">
        <h1 className="severe__title">{shelter.title}</h1>
        <p className="severe__for">Home is inside this warning</p>
        <p className="severe__left">
          {timeLeft(end, now)}
          <span className="severe__until">until {untilTime(end, now, tz)}</span>
        </p>
        {shelter.tags.length > 0 && (
          <ul className="severe__tags">
            {shelter.tags.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        )}
      </section>

      <div className="severe__cols">
        <div className="severe__col">
          <StormEta view={shelter} home={home} now={now} timeZone={tz} />
          <div className="severe__links">
            <a className="button" href="#/radar" onClick={backHome}>
              See it on the radar
            </a>
            <a className="button" href="#/radio" onClick={backHome}>
              Weather radio
            </a>
          </div>

          {instruction && (
            <section className="severe__section" aria-labelledby="do-h">
              <h2 id="do-h" className="section-title">
                What to do
              </h2>
              <p className="severe__instruction">{instruction}</p>
              <p className="fresh">From {alert.sender}</p>
            </section>
          )}
          <WarningText view={shelter} />
        </div>

        <div className="severe__col">
          <section className="severe__section" aria-labelledby="list-h">
            <h2 id="list-h" className="section-title">
              Your checklist
            </h2>
            <Checklist id={shelter.key} steps={SHELTER_STEPS[shelter.shelter!]} label="Shelter checklist" />
          </section>

          {others.length > 0 && (
            <section className="severe__section" aria-labelledby="others-h">
              <h2 id="others-h" className="section-title">
                Also in effect for home
              </h2>
              <ul className="alert-list">
                {others.map((v) => (
                  <AlertRow
                    key={v.alert.id}
                    view={v}
                    open={othersOpen === v.alert.id}
                    onToggle={() => setOthersOpen(othersOpen === v.alert.id ? null : v.alert.id)}
                    now={now}
                    timeZone={tz}
                  />
                ))}
              </ul>
            </section>
          )}

          <section className="severe__section severe__foot">
            <ScreenStatus on />
            <Freshness
              at={alerts.dataUpdatedAt ? new Date(alerts.dataUpdatedAt) : undefined}
              now={now}
              label="Checked"
              staleAfter={2}
              oldAfter={5}
            />
            <p className="fresh">Checking every 30 seconds. Keep your weather radio on too.</p>
            <a className="text-button severe__close" href="#/">
              Close
            </a>
          </section>
        </div>
      </div>
    </div>
  );
}
