# AtticRadar

A clean, simple, but powerful weather toolkit for the web browser. Includes NEXRAD parsing and plotting, doppler velocity dealiasing, weather alerts, real time lightning data, METAR station data, and much more.

## Running this fork at home
This fork is the starting point for a personal home weather app. See [PLAN.md](PLAN.md) for the roadmap.

```
cp .env.example .env    # then put your home's latitude and longitude in it
docker compose up --build -d
```
Then open http://localhost:3333. With `HOME_LAT` and `HOME_LON` set, every device opens on home; "Other places" on the Now screen looks at somewhere else until you tap "Back to home" or reopen the app. Without them, each device asks for its own home. After editing `.env`, run `docker compose up -d` to apply it.

- `/` is the new app (`web/`): conditions, alerts and severe storm risk for home.
- `/classic/` is the classic AtticRadar radar.
- `/config.json` tells the app where home is.
- `/proxy` is used by the classic radar for the few weather feeds that don't allow cross-origin requests (NWS radar files, METARs, NHC, lightning). It only fetches from an allowlist of hosts.

Without Docker:

```
npm ci --omit=dev
npx browserify -t brfs app/core/entry/entry.js -p [ glslify-require ] -o dist/bundle.js
cd web && npm ci && npm run build && cd ..
cd server && npm ci && HOME_LAT=35.2226 HOME_LON=-97.4395 npm start
```

To work on the new app with live reload, run the server as above, then `cd web && npm run dev` and open http://localhost:5173. Adding `#/?demo=alerts` to the dev URL replays the alerts from the January 2023 Selma, AL tornado emergency.

## Approved Source Code Usage
AtticRadar's source code is published here on GitHub for people to explore and see how everything works under the hood. If you're interested in using some of AtticRadar's code in your project, please reach out to me first. My email is open at `steepatticstairs@gmail.com`, or you can send me a message on Discord at `steepatticstairs` if you'd prefer.

## Website
You can find the app live here:<br>
<b>[https://atticradar.steepatticstairs.net](https://atticradar.steepatticstairs.net)</b>

## Credits
The libraries that parse NEXRAD files client-side were provided by two python packages, which can be found here:
- Level 2 parsing comes from [nexrad_level2.py](https://github.com/ARM-DOE/pyart/blob/main/pyart/io/nexrad_level2.py), ported to JavaScript from [pyart](https://github.com/ARM-DOE/pyart/)
- Level 3 parsing comes from [nexrad.py](https://github.com/Unidata/MetPy/blob/main/src/metpy/io/nexrad.py), ported to JavaScript from [MetPy](https://github.com/Unidata/MetPy/)

Inspiration for the app to be created, and some of the code for WebGL rendering, came from [QuadWeather's](https://twitter.com/quadweather) radar app, which can be found here: [https://radar.quadweather.com](https://radar.quadweather.com)

Virtually all of the code for the doppler dealiasing algorithm comes from [pyart](https://github.com/ARM-DOE/pyart). I used their [region-based](https://github.com/ARM-DOE/pyart/blob/main/pyart/correct/region_dealias.py) dealiasing algorithm. I go into more depth about the process behind this in the JavaScript dealiasing file in this project.

The Storm-Relative Velocity implementation comes from [@slash2314](https://github.com/slash2314)! Here's the [pull request](https://github.com/SteepAtticStairs/AtticRadar/pull/12) link for more details.

Thanks to [@wolf20482](https://github.com/wolf20482) for fixing some serious radar accuracy bugs!

## Setup
```
git clone https://github.com/SteepAtticStairs/AtticRadar.git
cd AtticRadar
npm install
npm run build
npm run start
```
I use `http-server` as my local dev server on port 3333, so you can go to `localhost:3333` to view your local copy of AtticRadar.

Browserify is used in AtticRadar to implement a moduling system. `npm run build` bundles the project with Browserify to be used in distribution.

You can also run
```
npm run serve
```
to use `watchify` (another project by Browserify) to auto-bundle the project every time you make a change.

## History
* `Jul 13 2022` - On that morning, I stumbled across QuadWeather's radar app, which was still in development, while browsing Twitter. This was the initial inspiration to create AtticRadar (called "NexradJS" at the time).
* `Sep 10 2022` - Renamed this project from "NexradJS" to "AtticRadar"
* `Jun 28 2023` - Updated URL from "steepatticstairs.net/AtticRadar" to "atticradar.steepatticstairs.net"
* `Jul 8 2025` - The project's 1000th commit was made

## ⚠️ Disclaimer ⚠️
This app is a hobby project that doesn't follow rigorous saftey testing, so the accuracy or 24/7 availability of AtticRadar is not always guaranteed.
<br><br>
🚨 **AtticRadar should NEVER be used for life-saving information! ALWAYS go to the NWS or other sources with accurate data and information!!!** 🚨
<br><br>
In my mind, AtticRadar is more of a proof-of-concept rather than an app to use in the field.
<br> Some apps with data that is known to be accurate include [radar.weather.gov](https://radar.weather.gov), RadarScope, RadarOmega, [WeatherWise](https://web.weatherwise.app/), [QuadWeather](https://radar.quadweather.com), and [supercell-wx](https://github.com/dpaulat/supercell-wx).