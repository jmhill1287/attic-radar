import { useState } from 'react';
import { HomePicker } from '../components/HomePicker';
import { SourceSettings } from '../components/SourceSettings';
import { endPractice, startPractice, usePractice } from '../data/practice';
import { updateSettings, usePlace, useSettings, type Palette, type TempUnit, type WindUnit } from '../lib/settings';
import './settings.css';

function Choice<T extends string>({
  legend,
  value,
  options,
  onChange,
}: {
  legend: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="choice">
      <legend className="choice__legend">{legend}</legend>
      <div className="choice__options">
        {options.map(([v, label]) => (
          <label key={v} className="choice__option">
            <input type="radio" name={legend} value={v} checked={value === v} onChange={() => onChange(v)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function SettingsScreen() {
  const settings = useSettings();
  const { home, homeFrom } = usePlace();
  const [changing, setChanging] = useState(false);
  const practice = usePractice();

  return (
    <div className="settings">
      <h1 className="screen-title">Settings</h1>

      <section className="settings__section" aria-labelledby="home-h">
        <h2 id="home-h" className="section-title">Home</h2>
        {home && homeFrom === 'server' ? (
          <div className="settings__home">
            <p className="settings__home-name">{home.label}</p>
            <p className="fresh">
              {home.lat.toFixed(4)}, {home.lon.toFixed(4)}
            </p>
          </div>
        ) : settings.home && !changing ? (
          <div className="settings__home">
            <p className="settings__home-name">{settings.home.label}</p>
            <p className="fresh">
              {settings.home.lat.toFixed(4)}, {settings.home.lon.toFixed(4)}
            </p>
            <button className="button" onClick={() => setChanging(true)}>
              Change home
            </button>
          </div>
        ) : (
          <>
            <HomePicker onDone={() => setChanging(false)} />
            {settings.home && (
              <button className="text-button" onClick={() => setChanging(false)}>
                Keep {settings.home.label}
              </button>
            )}
          </>
        )}
      </section>

      <section className="settings__section" aria-labelledby="units-h">
        <h2 id="units-h" className="section-title">Units</h2>
        <Choice<TempUnit>
          legend="Temperature"
          value={settings.temp}
          options={[
            ['F', '°F'],
            ['C', '°C'],
          ]}
          onChange={(temp) => updateSettings({ temp })}
        />
        <Choice<WindUnit>
          legend="Wind speed"
          value={settings.wind}
          options={[
            ['mph', 'mph'],
            ['kmh', 'km/h'],
            ['kt', 'knots'],
          ]}
          onChange={(wind) => updateSettings({ wind })}
        />
      </section>

      <section className="settings__section" aria-labelledby="colors-h">
        <h2 id="colors-h" className="section-title">Colors</h2>
        <Choice<Palette>
          legend="Screen colors"
          value={settings.palette}
          options={[
            ['dusk', 'Dusk'],
            ['sky', 'Sky'],
          ]}
          onChange={(palette) => updateSettings({ palette })}
        />
        <p className="fresh">
          Sky follows the weather at home, and turns gray during an alert.
        </p>
      </section>

      {home && (
        <section className="settings__section" aria-labelledby="practice-h">
          <h2 id="practice-h" className="section-title">Practice</h2>
          <p className="settings__text">
            Rehearse a tornado warning near home. Shows on this device only, for 45 minutes or until you end it.
          </p>
          {practice ? (
            <button className="button" onClick={endPractice}>
              End practice
            </button>
          ) : (
            <button
              className="button"
              onClick={() => {
                startPractice();
                location.hash = '#/severe';
              }}
            >
              Start a practice warning
            </button>
          )}
        </section>
      )}

      <SourceSettings />

      <section className="settings__section" aria-labelledby="sources-h">
        <h2 id="sources-h" className="section-title">Where the data comes from</h2>
        <ul className="settings__sources">
          <li>
            Alerts, observations and forecasts: <a href="https://www.weather.gov/documentation/services-web-api">National Weather Service</a>
          </li>
          <li>
            Severe storm risk: <a href="https://www.spc.noaa.gov/products/outlook/">Storm Prediction Center</a>
          </li>
          <li>
            Radar: NWS, with the national mosaic from the <a href="https://mesonet.agron.iastate.edu">Iowa Environmental Mesonet</a>
          </li>
          <li>
            Maps: <a href="https://openfreemap.org">OpenFreeMap</a>, © OpenMapTiles, data from{' '}
            <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>
          </li>
          <li>
            Weather models (ECMWF, NOAA, DWD, Environment Canada), UV, sun times, air quality and place search:{' '}
            <a href="https://open-meteo.com">Open-Meteo</a>, CC BY 4.0
          </li>
          <li>
            Next-hour rain: <a href="https://pirateweather.net">Pirate Weather</a>
          </li>
          <li>Forecasts compared also includes weather data from Google</li>
        </ul>
        <p className="settings__note">
          This app doesn’t replace official warnings. Keep emergency alerts on.
        </p>
      </section>
    </div>
  );
}
