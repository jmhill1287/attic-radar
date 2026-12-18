# Home Weather

A weather app for one home: right now, the next 24 hours and 10 days, live radar with a forecast loop, severe storm outlooks, NWS alerts and NOAA Weather Radio. When a warning for home comes in, it switches to a severe weather layout. It runs on a home server and installs on phones as an app.

[PLAN.md](PLAN.md) has the roadmap and how each part was built. [web/DESIGN.md](web/DESIGN.md) has the design rules.

**This is a hobby project. Never rely on it alone for a warning.** Keep Wireless Emergency Alerts on, have a battery weather radio, and follow the [National Weather Service](https://www.weather.gov).

## Run it

```
cp .env.example .env    # then put your home's latitude and longitude in it
docker compose up --build -d
```
Then open http://localhost:3333. With `HOME_LAT` and `HOME_LON` set, every device opens on home; "Other places" on the Now screen looks at somewhere else until you tap "Back to home" or reopen the app. Without them, each device asks for its own home. After editing `.env`, run `docker compose up -d` to apply it.

Installing it on a phone and using it offline need HTTPS. `/config.json` gives out the home location, so if the address is public, put a sign-in in front of it.

Without Docker:

```
cd web && npm ci && npm run build && cd ..
cd server && npm ci && HOME_LAT=35.2226 HOME_LON=-97.4395 npm start
```

## Work on it

Run the server as above, then `cd web && npm run dev` and open http://localhost:5173, which reloads as you edit. Adding `#/?demo=alerts` to that address replays the alerts from the January 2023 Selma, AL tornado emergency. `npm test` runs the tests, in `web/` and in `server/`.

- `web/` is the app (Vite, React, TypeScript, MapLibre).
- `server/` serves it, tells it where home is (`/config.json`), and looks up the forecasts that need a key (`/api/forecast`). Everything else comes straight from the weather services to the phone, so the app keeps working when the server is down.

## Credits

This started as a fork of [AtticRadar](https://github.com/SteepAtticStairs/AtticRadar) by SteepAtticStairs. AtticRadar itself was removed in December 2026, once the radar here had replaced it; it's still in this repo's history. What came from it:

- The Level 3 radar decoder (`web/src/radar/level3.ts`) follows AtticRadar's, which is a port of [MetPy's](https://github.com/Unidata/MetPy/blob/main/src/metpy/io/nexrad.py).
- The table of NWS hazard colors (`web/src/data/alertColors.ts`) and the list of radar sites (`web/src/radar/sites.ts`).

AtticRadar's author asks people to get in touch before reusing its code in their own projects; its README has the contact details.

Weather data comes from the National Weather Service, the Storm Prediction Center, the Iowa Environmental Mesonet, Open-Meteo and others. The app lists them all in Settings.
