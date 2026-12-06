import { useState } from 'react';
import { AlertRow } from '../components/AlertRow';
import { Freshness } from '../components/Freshness';
import { rankAlerts, type AlertView } from '../data/alerts';
import { useAlerts, usePoint, useStateAlerts, useWarnings, useWatches } from '../data/queries';
import { bounds, distanceToKm } from '../lib/geo';
import { useNow } from '../lib/hooks';
import { usePlace } from '../lib/settings';
import { WarningLayer, WatchLayer } from '../map/layers';
import { WxMap } from '../map/WxMap';
import './outlook.css';

const NEAR_MILES = 100;
const KM_PER_MILE = 1.609344;

const STATE_NAMES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'D.C.', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana',
  IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts',
  MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota',
  OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico',
};

function shortArea(areaDesc: string) {
  const parts = areaDesc.split(';').map((s) => s.trim());
  return parts.length > 3 ? `${parts.slice(0, 3).join(', ')} and ${parts.length - 3} more` : parts.join(', ');
}

export default function AlertsScreen() {
  const { home, place, where } = usePlace();
  const now = useNow();
  const point = usePoint(place);
  const tz = point.data?.timeZone;
  const state = point.data?.state;

  const homeAlerts = useAlerts(place);
  const warnings = useWarnings();
  const stateAlerts = useStateAlerts(state);
  const watches = useWatches();

  const [open, setOpen] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ bounds: [[number, number], [number, number]]; key: string } | null>(null);

  const forHome = rankAlerts(homeAlerts.data?.alerts ?? []);
  const homeIds = new Set(forHome.map((v) => v.alert.id));

  const milesFromHome = (v: AlertView) =>
    place && v.alert.geometry ? distanceToKm(v.alert.geometry, place.lon, place.lat) / KM_PER_MILE : Infinity;
  const near = rankAlerts((warnings.data?.alerts ?? []).filter((a) => !homeIds.has(a.id))).filter(
    (v) => milesFromHome(v) <= NEAR_MILES,
  );
  const nearIds = new Set(near.map((v) => v.alert.id));
  const elsewhere = rankAlerts((stateAlerts.data?.alerts ?? []).filter((a) => !homeIds.has(a.id) && !nearIds.has(a.id)));

  const toggle = (id: string) => setOpen(open === id ? null : id);
  const showOnMap = (v: AlertView) => {
    const b = bounds(v.alert.geometry);
    if (!b) return;
    setFocus({ bounds: b, key: `${v.alert.id}-${Date.now()}` });
    document.querySelector('.alerts__map')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const row = (v: AlertView, where?: string) => (
    <AlertRow
      key={v.alert.id}
      view={v}
      open={open === v.alert.id}
      onToggle={() => toggle(v.alert.id)}
      now={now}
      timeZone={tz}
      where={where}
      actions={
        v.alert.geometry ? (
          <div className="row-actions">
            <button className="button" onClick={() => showOnMap(v)}>
              Show on map
            </button>
          </div>
        ) : undefined
      }
    />
  );

  const errors = [homeAlerts.error, warnings.error, stateAlerts.error].filter(Boolean) as Error[];
  const stateName = state ? STATE_NAMES[state] ?? state : 'your state';

  return (
    <div className="alerts">
      <header className="alerts__head">
        <h1 className="screen-title">Alerts</h1>
        <Freshness
          at={homeAlerts.dataUpdatedAt ? new Date(homeAlerts.dataUpdatedAt) : undefined}
          now={now}
          label="Checked"
          staleAfter={5}
          oldAfter={15}
        />
        {errors.length > 0 && <p className="problem">{errors.map((e) => e.message).join('. ')}. Trying again every minute.</p>}
      </header>

      <WxMap className="alerts__map" home={home} place={place} homeZoom={6} label="Map of active warnings and watches" focus={focus} pageScroll>
        <WatchLayer products={watches.data} visible now={now} timeZone={tz} />
        <WarningLayer alerts={warnings.data?.alerts} now={now} timeZone={tz} />
      </WxMap>

      <div className="alerts__details">
        <section className="alerts__summary" aria-labelledby="al-home-h">
          <h2 id="al-home-h" className="section-title">
            For {where} {forHome.length > 0 && <span className="count">{forHome.length}</span>}
          </h2>
          {homeAlerts.data && forHome.length === 0 && <p className="fresh">No alerts for {where}.</p>}
          {forHome.length > 0 && <ul className="alert-list">{forHome.map((v) => row(v))}</ul>}
        </section>

        <section className="alerts__summary" aria-labelledby="al-near-h">
          <h2 id="al-near-h" className="section-title">
            Warnings within {NEAR_MILES} miles {near.length > 0 && <span className="count">{near.length}</span>}
          </h2>
          {warnings.data && near.length === 0 && <p className="fresh">No warnings within {NEAR_MILES} miles of {where}.</p>}
          {near.length > 0 && (
            <ul className="alert-list">
              {near.map((v) => row(v, `${Math.max(1, Math.round(milesFromHome(v)))} mi from ${where}. ${shortArea(v.alert.areaDesc)}`))}
            </ul>
          )}
        </section>

        <section className="alerts__rest" aria-labelledby="al-state-h">
          <h2 id="al-state-h" className="section-title">
            Elsewhere in {stateName} {elsewhere.length > 0 && <span className="count">{elsewhere.length}</span>}
          </h2>
          {stateAlerts.data && elsewhere.length === 0 && <p className="fresh">Nothing else in effect in {stateName}.</p>}
          {elsewhere.length > 0 && <ul className="alert-list">{elsewhere.map((v) => row(v, shortArea(v.alert.areaDesc)))}</ul>}
        </section>

        <p className="fresh">
          The map shows storm-based warnings nationwide and SPC watch outlines. Advisories issued by county or zone are listed
          but not drawn.
        </p>
      </div>
    </div>
  );
}
