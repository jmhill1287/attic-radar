# Home Weather App — Build Plan

A personal, mobile-first weather app for home monitoring and severe-weather prep: live radar, forecasts, SPC outlooks and tornado probabilities, NWS alerts, NOAA Weather Radio, and a "severe mode" that takes over when a warning hits home.

Written 2026-12-05. Every data source below was checked live that day.

## Decisions (2026-12-05)

| Topic | Decision |
|---|---|
| Hosting | **Docker on a home machine**, reached over HTTPS through a Cloudflare Tunnel (set up outside this repo). Cloudflare hosting comes later (Phase 7). The server code is written so it can move there without a rewrite. |
| Severe alerts to phone | **Home Assistant critical notifications** |
| Places | **Home only** |
| Personal weather station | None. Use the nearest NWS observation station. |
| "Emergency weather stations" | **NOAA Weather Radio streams.** A battery NWR receiver is already at home as the offline backup. |

---

## 1. Where the current app stands

This repo is a fork of [SteepAtticStairs/AtticRadar](https://github.com/SteepAtticStairs/AtticRadar), plus your Dec 5 commits: Mapbox → MapLibre/OpenFreeMap (`patch.js`) and a `Dockerfile`.

### Worth keeping
- **Radar engine.** Client-side NEXRAD Level 2 and Level 3 parsing (`app/radar/libnexrad/`), velocity dealiasing (WASM), and WebGL rendering onto the map (`app/radar/plot/`). This is the hard part and it is already done.
- Storm tracks, TVS and mesocyclone plotting (`app/radar/libnexrad_helpers/level3/storm_tracks/`).
- Alert polygon handling, including zone-based alerts via bundled county/forecast zone shapes (`app/alerts/`).
- NOAA Weather Radio station list and stream links (`app/radio/data/`).
- Test fixtures in `data/`: the 2013 Moore tornado (`KTLX20130520_*`), tornado-emergency and PDS alert JSON, and a HIGH-risk outlook. These can drive a replay mode for testing severe mode on a calm day.

### Broken as of 2026-12-05 (all fixed in Phase 0)

| Problem | Effect | Fix |
|---|---|---|
| `corsproxy.io` returns **401 "A valid API key is required"** (`app/core/utils.js:9`) | Broke everything routed through `ut.phpProxy`: storm tracks/TVS/MDA and other latest Level 3 from NWS tgftp, radar status messages, METARs, NHC hurricanes, lightning, SPC outlook text | Own allowlisted proxy in `server/` (see §3). The fallback in the comments, allorigins, is also down (522). |
| SPC now ships **Conditional Intensity Group** areas ("CIG1"…) *inside* the tornado / wind / hail files, with a solid gray fill | The app drew them fully opaque: a gray blob hiding the probability contours under it | Split CIG features out and draw them as hatching (single, cross, dense cross for CIG1–3) with a dashed outline; popup lists both the probability and the CIG |
| `noaa-nexrad-level2` S3 bucket returns **403 Access Denied** (`app/radar/libnexrad/loaders_nexrad.js:53,55`) | Only the Level 2 auto-update path used it, and the current UI never reaches that path (Level 2 only arrives by file upload, which turns auto-update off). It matters for the new radar in Phase 3. | Changed to `unidata-nexrad-level2` (CORS ok, same key layout). Its newest file runs ~10–12 min behind real time, which is why the chunks feed is the Phase 3 stretch goal. |
| SPC **"significant" (hatched) layers frozen since 2026-03-03** (`sigtorn`, `sigwind`, `sighail` in `app/spc/urls.js`) | None in practice: they were commented out of the menu | Removed the dead URLs; CIG replaces them |
| MapLibre renamed CSS classes `mapboxgl-*` → `maplibregl-*` | Alert popup and custom control styles in `index.css` no longer applied | Renamed in `index.css` and `app/core/map/map.js` |

### Housekeeping (all but the last item done in Phase 0)
- `index.html:821-827` loads the **original author's Google Analytics tag** (`G-DFPY4VLRJR`), so your usage is reported to their account. Remove it.
- `CNAME` points at `atticradar.steepatticstairs.net`. Remove it.
- `index.html:979-980` loads `maplibre-gl@4` (floating major). Pin an exact version.
- `Dockerfile` reruns `patch.js` on source that is already patched. This is harmless but can be removed.
- **Code reuse:** the upstream README asks people to contact the author before reusing AtticRadar code in their own projects, and the repo has no LICENSE file. For a private personal app this is low stakes. Before publishing a public repo that contains the ported radar engine, message the author (contact details are in the upstream README).

---

## 2. What the app does (screens)

Mobile-first: bottom tab bar on phones, side rail on tablet and desktop, dark theme by default, large touch targets, safe-area insets for notched phones. Installable as a PWA (home-screen icon, full-screen, no browser chrome).

**Now** (home screen)
- Current conditions from the nearest NWS observation station (`api.weather.gov/stations/{id}/observations/latest`; no proxy needed)
- Active alerts for home, with the most severe pinned to the top
- **"Your risk today" card**: SPC Day 1 category, tornado / wind / hail % and CIG level *at your home* (point-in-polygon on the SPC GeoJSON), plus a Day 2–3 strip
- Next 12 hours (hourly) and 7-day forecast from NWS
- Hazardous Weather Outlook summary from your NWS office
- A freshness stamp on every card ("updated 2 min ago"), turning amber or red when stale

**Radar**
- Single-site NEXRAD at full resolution: reflectivity, velocity, storm-relative velocity, CC, ZDR, and other products (the existing engine)
- National and regional composite view for zoomed-out looks and fast loops
- Overlays: warning polygons, watches, MDs, storm tracks, TVS/MDA, lightning, local storm reports, home marker with range rings
- Loop with scrubber; auto-select the nearest radar to home

**Outlooks**
- SPC Convective Outlook Day 1–8, with switches for categorical, tornado, wind, hail, CIG, and probabilistic Day 4–8
- Active watches and Mesoscale Discussions, with full text
- Today's storm reports (SPC) and local storm reports (IEM)
- Fire weather outlooks (already wired in the current app)

**Alerts**
- List and detail of active alerts, plus a "home" filter
- Visual tiers: Tornado Emergency, PDS, and "considerable/destructive" damage tags get distinct styling
- Parsed impact tags from the CAP data: hazard, source (radar-indicated vs. observed), max hail and wind, tornado damage threat

**Radio**
- NOAA Weather Radio transmitters that cover home, with a streaming player where an online stream exists
- Works in the background on phones, so it can be left playing during an event

**Severe mode** (automatic)
- Triggers when home is inside a Tornado Warning, a destructive Severe Thunderstorm Warning, or a Flash Flood Emergency polygon
- Full-screen banner, warning text highlights, time remaining
- **Storm ETA**: the CAP `eventMotionDescription` gives storm position, direction, and speed. Project it to give "reaches home in ~N min" (clearly labeled as an estimate).
- Radar locked on home with fastest refresh. The screen stays awake (Wake Lock API).
- Shelter checklist: shoes, helmet, phone charged, battery radio on
- A lighter "watch mode" when home is in a watch, or in SPC Enhanced+ / tornado ≥10%: a prep checklist covering device charging, flashlights, radio batteries, and shelter clearance
- Opening a Home Assistant alert notification lands directly in severe mode (`https://<app>/#/severe`)

---

## 3. Architecture

```
 Phone / PC (installed PWA)
 ┌──────────────────────────────┐
 │ Vite + React + TypeScript    │
 │ MapLibre GL + radar engine   │──── direct (CORS ok) ───▶ api.weather.gov, spc.noaa.gov,
 │ service worker (offline)     │                           NEXRAD S3, IEM, Open-Meteo
 └──────────────┬───────────────┘
                │ HTTPS via Tailscale
                ▼
 Home machine (Docker Compose)
 ┌──────────────────────────────┐
 │ app server (Hono on Node)    │──── allowlisted proxy ──▶ tgftp, aviationweather,
 │  - serves the built PWA      │     + short cache          NHC, lightning
 │  - /proxy for no-CORS feeds  │
 └──────────────────────────────┘

 Home Assistant (already running)
 ┌──────────────────────────────┐
 │ NWS alerts for home          │──── critical notification ──▶ HA companion app
 │ automation by alert severity │     (bypasses Silent / DND)     (tap → app severe mode)
 └──────────────────────────────┘
```

**Main rule: the app keeps working if the home server is unreachable.** Most sources allow CORS, so the browser calls them directly. Once the PWA is installed, its service worker caches the app itself. During a home power or internet outage, a phone on cellular can still open the app and load radar (Level 3 and Level 2 straight from S3), alerts, outlooks, and forecasts. Only the proxied extras drop out: METARs, lightning, NHC, and latest-from-tgftp. This is also why Phase 7 (Cloudflare) is worth doing.

**Home server**
- One Docker Compose service, replacing `http-server` in the current `Dockerfile`.
- Built on **[Hono](https://hono.dev)**, which runs on both Node and Cloudflare Workers. The proxy and API code written for Docker now can move to a Worker in Phase 7 without a rewrite.
- `/proxy?url=…` accepts **only** an allowlist of hosts (tgftp.nws.noaa.gov, aviationweather.gov, nhc.noaa.gov, the lightning source). This keeps it from being an open proxy. It caches responses for 15–60 s and sends a proper `User-Agent`.

**HTTPS is required, not optional.** Service workers (offline support and home-screen install), the Wake Lock API, and geolocation only work over HTTPS. A phone opening `http://192.168.x.x:3333` gets none of them. Done with a **Cloudflare Tunnel** pointed at the server's port: a real certificate, the same address on Wi-Fi and cellular, and no open router ports. If the tunnel's hostname is public, put Cloudflare Access in front of it, since `/config.json` hands out the home location. `localhost` on the PC counts as secure, so desktop development needs no setup.

**Severe alerts (Home Assistant)**
- HA does the alerting itself, rather than the app server telling HA. HA is already running, and alerting then still works if the app server is down.
- Source: the NWS Alerts integration (HACS), or a plain REST sensor on `api.weather.gov/alerts/active?point=<home>`. Pick one after looking at your HA setup.
- Automation tiers:
  - **Critical** (sounds in Silent/Focus): Tornado Warning, Tornado Emergency, PDS, destructive Severe Thunderstorm Warning, Flash Flood Emergency
  - **Normal:** Tornado/Severe Thunderstorm Watch, Severe Thunderstorm Warning, Flash Flood Warning
  - **Morning summary:** SPC Day 1 at Slight or higher for home
- Critical notifications on iOS use `push: sound: critical: 1`; Android uses the `alarm_stream` channel. Which one depends on your phone.
- The notification's tap action opens `https://<app>/#/severe`.

**Frontend stack**
- Vite + React + TypeScript
- MapLibre GL JS, pinned to an exact version
- TanStack Query for polling, caching, and per-source refresh intervals
- `vite-plugin-pwa` (Workbox) for install and offline support. The last-known data goes to IndexedDB.
- Radar engine ported from `app/radar/` into a TypeScript module that decodes in a Web Worker and renders through a MapLibre custom WebGL layer. The parsers are mostly self-contained. The coupling to jQuery and globals (`$('#dataDiv').data(...)`, `window.atticData`) gets replaced with plain function inputs and outputs.

**Repo layout (proposed)**
```
attic-radar/
  (legacy app stays at the root until the new radar reaches parity, then is retired)
  web/                 new PWA
    src/features/{now,radar,outlooks,alerts,radio,severe}/
    src/radar-engine/  ported libnexrad + WebGL layer
    src/data/          one typed client per source (nws, spc, iem, nexrad, ...)
  server/              Hono app: static hosting + /proxy (Node now, Workers later)
  ha/                  Home Assistant automation YAML, kept under version control
  docker-compose.yml
  PLAN.md
```

**Configuration:** the home location lives in a git-ignored `.env` (`HOME_LAT`, `HOME_LON`, `HOME_NAME`; see `.env.example`). The server hands it to every device at `/config.json`, and each device remembers it for offline use. Without it, each device picks its own home. It never goes in committed files.

---

## 4. Data sources (checked 2026-12-05)

| Feature | Source | Browser-direct? |
|---|---|---|
| Alerts (authoritative) | `api.weather.gov/alerts/active?point=lat,lon` | ✅ |
| Alert polygons incl. zone-based | `realearth.ssec.wisc.edu/api/shapes?products=NWS-Alerts-All` (used by current app) | ✅ |
| Forecast, hourly, HWO, AFD | `api.weather.gov/points/…` → `gridpoints/…/forecast`, `/products/types/HWO/locations/{WFO}` | ✅ |
| Current conditions | `api.weather.gov/stations/{id}/observations/latest` (station list from `points/…`) | ✅ |
| SPC outlooks Day 1–8, tornado %, CIG | `spc.noaa.gov/products/outlook/day*otlk_*.lyr.geojson`, `…/exper/day4-8/day*prob.lyr.geojson` | ✅ |
| Watches / MDs | `spc.noaa.gov/products/watch/ActiveWW.kmz`, `…/md/ActiveMD.kmz` | ✅ |
| Today's storm reports | `spc.noaa.gov/climo/reports/today.csv` | ✅ |
| Local storm reports | `mesonet.agron.iastate.edu/geojson/lsr.geojson?hours=N` | ✅ |
| NEXRAD Level 2 (full volumes) | `unidata-nexrad-level2.s3.amazonaws.com` | ✅ (the old `noaa-nexrad-level2` bucket returns 403) |
| NEXRAD Level 2 real-time chunks | `unidata-nexrad-level2-chunks.s3.amazonaws.com` | ✅ |
| NEXRAD Level 3 (listing + files) | `unidata-nexrad-level3.s3.amazonaws.com` | ✅ |
| Latest Level 3 straight from NWS | `tgftp.nws.noaa.gov/SL.us008001/DF.of/DC.radar/…/sn.last` | ❌ → proxy |
| Composite and single-site radar tiles | IEM `cache/tile.py/1.0.0/nexrad-n0q-900913/…`, `…/ridge::{RADAR}-{PROD}-0/…` | ✅ |
| METARs | `aviationweather.gov/api/data/metar` | ❌ → proxy |
| Hurricanes | `nhc.noaa.gov/CurrentStorms.json` | ❌ → proxy |
| Lightning | Blitzortung placefile via saratoga-weather.org (current app) | ❌ → proxy |
| NOAA Weather Radio audio | wxradio.org / Broadcastify stream URLs | ✅ (`<audio>` needs no CORS) |
| Model fields (CAPE, shear) — optional | `api.open-meteo.com` | ✅ |

**Suggested refresh rates** (normal → severe mode): alerts 2 min → 30 s · radar 60 s → 15 s (chunks ~5 s) · LSRs 5 min → 2 min · SPC outlooks/watches/MDs 10 min → 2 min · forecast 30 min.

---

## 5. Phases

Each phase ends with something you can use.

### Phase 0: Get the current radar working again (small; do first)
- [x] Switch the Level 2 bucket to `unidata-nexrad-level2`
- [x] Draw SPC CIG areas as hatching instead of an opaque gray fill; drop the frozen significant-layer URLs
- [x] Remove the upstream GA tag and `CNAME`; pin MapLibre to 4.7.1; rename `mapboxgl-*` CSS classes
- [x] Add `server/` (Hono on Node) with the allowlisted `/proxy` and static hosting. Point `ut.phpProxy` at it. Replace `http-server` in the `Dockerfile` (now Node 24, non-root, health check), and add `docker-compose.yml`.
- [x] SPC GeoJSON is fetched directly (it allows CORS), not through the proxy
- **Done when:** `docker compose up` on the PC serves the app, and latest L2, latest L3, METARs, lightning, and NHC all load.

### Phase 1: New app shell and the "Now" screen
- [x] Scaffold `web/` (Vite 8, React 19, TypeScript, PWA, tab bar on phones / side rail on desktop, dark theme), served by `server/` at `/`; the classic radar moved to `/classic/`
- [x] Settings: home location (device GPS, town/ZIP search via Open-Meteo, or typed coordinates; stored on device) and units
- [x] Typed data clients for NWS points, observations, forecast, alerts, and office text
- [x] "Now" screen: alert status band, current conditions, hourly and 7-day forecast, freshness stamps on every section
- [x] Pulled forward from Phase 2: the "Your risk today" SPC card (category meter, tornado/wind/hail %, CIG, days 2–3)
- [x] Dev-only replay of the 2023 Selma tornado emergency (`#/?demo=alerts`) to check the warning state
- [x] Home set once on the server (`.env`), so every device opens on it; "Other places" looks at somewhere else (search, device location, recent places) with a "Back to home" bar on every screen that also shows any warning at home. Looking elsewhere is never saved, so the app always reopens on home.
- [x] HTTPS through a Cloudflare Tunnel to the home server, and the app installed on the phone's home screen (instead of Tailscale)
- [ ] Confirm the offline service worker registers in real Chrome / on the phone (the editor's built-in browser blocks service workers, so it couldn't be checked there)
- **Done when:** you can open it from your home screen, on Wi-Fi or cellular, and see today's weather and alerts for home.

Notes from building it:
- Only 41 of ~120 NWS offices still publish a Hazardous Weather Outlook through the API. The office-text section uses the HWO when there is one and falls back to the Area Forecast Discussion's key messages.
- Plain CSS with design tokens instead of Tailwind. The design rules live in `web/DESIGN.md`.

### Phase 2: Outlooks and alerts
- [x] SPC client: Day 1–8 layers, CIG, watches/MDs (KMZ unzipped in the browser with `fflate`; text from SPC's HTML pages)
- [x] "Your risk today" point query and card (done in Phase 1)
- [x] Map foundation (`web/src/map/`): MapLibre 6 with OpenFreeMap's dark style recolored to the app palette, home marker, tap-to-list everything under the finger
- [x] Outlook tab: "week at a glance" day strip (home's risk for each day in SPC colors), hazard picker, official SPC fills and legend, CIG hatching, at-home sentence
- [x] Watches and mesoscale discussions on the map and in a list, with SPC's text, watch chance and PDS flag
- [x] Storm reports from the last 24 hours (IEM local storm reports: tornado, wind, hail in SPC colors)
- [x] Alerts tab: warnings map (storm-based warnings nationwide plus SPC watch outlines), lists for home, warnings within 100 miles, and the rest of the state; "Show on map"; alert count badge on the tab
- **Done when:** you can answer "what's my tornado risk today and what's active right now" in two taps.

Notes from building it:
- SPC's Day 4–8 product was last issued Dec 2 when this was built (SPC's own page says so). The app drops Day 4–8 days that are expired or overlap Days 1–3, and the freshness stamp turns red on stale issues.
- MapLibre's `load` event waits for every tile; the map sets up on `style.load` instead.
- Zone-based alerts (watches, advisories) are listed but not drawn; drawing them needs NWS zone shapes (the classic app bundles these in `app/alerts/zones/`).

### Phase 3a: Everyday radar (done)
- [x] National mosaic from IEM tiles with a 30-minute loop and real valid times
- [x] Single-site Level 3 radar in `web/src/radar/`: super-res reflectivity (153) and velocity (154), plus the older 94 / 99. Fetch and decode in a Web Worker; draw with a MapLibre custom WebGL layer.
- [x] Own bzip2 decoder (`bzip2.ts`, CRC-checked; byte-identical to Python's on test files). The npm `bz2` package mis-decodes the first byte of these files; `seek-bzip` needs Node's Buffer.
- [x] One triangle strip per scan with flat shading: about 3–5 MB per scan on a busy day, 10 MB for Hurricane Ian
- [x] Warnings, watches, home marker and 50 / 100 mile range rings over the radar
- [x] Radar screen: site picker (6 nearest radars to home), product picker, loop timeline with notches at real scan times, play / pause, tap to read dBZ or velocity in your units, scan age that turns amber and red
- [x] Tested on live scans and 10 saved files (Moore 2013, Harvey 2017, Ian 2022, and others)
- **Done when:** the Radar tab is the one you open day to day. The classic radar stays linked for Level 2 and dual-pol.

### Phase 3b: Full radar engine
Part 1, from Level 3 (done):
- [x] Dual-pol: correlation coefficient (161), differential reflectivity (159), specific differential phase (163), with their own color scales; CC calls out low values as possible debris
- [x] Tilt picker for the four lowest tilts the archive carries (N0–N3). Tilts are labeled by number and the real angle is shown, because it varies by scan pattern (one radar's second Level 3 tilt was 1.3°, not 0.9°).
- [x] Storm tracks (58): each cell's ID, past track and 15-minute forecast points. Tapping a cell gives its motion and, if its forecast track passes within 10 miles of home, roughly when (labeled as an estimate).
- [x] Tornado vortex signatures (61) as red triangles and mesocyclones (141) as yellow circles, matched to the scan on screen
- [x] Checked against the Apr 19, 2023 Oklahoma outbreak files: storm E3's track passes 1.5 km from Shawnee 10 minutes after the 8:55 PM scan, matching when the Shawnee tornado hit

Part 2, Level 2 and real time:
- [x] Level 2 decoder (`web/src/radar/level2.ts`): message 31 radials, REF / VEL / RHO / ZDR, 16-bit ZDR squeezed to 8 bits. Decodes saved volumes (Harvey 2017, Ian 2022, D.C. 2022).
- [x] Real-time lowest tilt from the chunks bucket (`live.ts`, in the worker): newest volume with the 999 → 1 wrap, fetches only new chunks, stops once the lowest reflectivity and velocity sweeps are complete (~1.2 MB per volume). Appears as the newest loop notch (a ring) when it's newer than Level 3, tagged "Live, Level 2".
- [ ] Watch the live notch appear in the browser between a new volume starting and its Level 3 file arriving (pipeline tested in Node against the live feed; not yet seen on screen)

Not planned (decided 2026-12-05): full Level 2 volumes (every tilt), velocity dealiasing, storm-relative velocity, hydrometeor classification and hurricane-size memory work. They help someone reading storm structure; for getting ready at home, NWS warnings, storm tracks, tornado signatures and correlation coefficient already cover it. They're in the Phase 6 backlog. The classic radar stays linked for anything else.

### Phase 4: Home Assistant alerts (mostly already in place)
Already set up in Home Assistant (reviewed 2026-12-05):
- [x] HACS NWS Alerts integration watching home by GPS
- [x] "NWS TORNADO WARNING": critical phone push (sounds in Silent mode) for each new Tornado Warning, deduped by alert ID, queued
- [x] "NWS Severe Weather Alert": normal push for Severe Thunderstorm and Flash Flood Warnings and Tornado, Severe Thunderstorm, Flash Flood and Flood Watches, deduped, queued
- [x] Tapping either opens the HA weather dashboard

Gaps worth closing (each needs your OK before anything in HA changes):
- [ ] The "until" time uses `Expires`, which is when NWS reissues the product, not `Ends`, when the hazard ends. A Flood Watch running through Sunday evening reads "Expires 6:00 PM" today.
- [ ] Make the worst non-tornado alerts critical too: Flash Flood Emergency, destructive Severe Thunderstorm Warnings, and Extreme Wind Warning (not watched at all today). The integration has no damage-threat fields, so these match on the warning text.
- [ ] Title a Tornado Emergency or PDS warning as such, so the lock screen shows the difference
- [ ] Tapping a notification opens this app's severe mode (`https://<app>/#/severe`) instead of the HA dashboard
- [ ] Optional: morning summary when SPC has home at Slight or higher
- **Done when:** the worst alerts all sound in Silent mode and say what they are at a glance.

### Phase 5: Severe mode and resilience
- [x] Severe mode (`#/severe`): opens by itself once per warning when home is in a Tornado Warning (any), a destructive Severe Thunderstorm Warning, an Extreme Wind Warning or a Flash Flood Emergency. Shows the warning in its NWS color, time left, the storm's arrival, NWS's "What to do", a shelter checklist (tornado, wind or flood) and other alerts for home. After it's closed, a bar in the warning's color stays on every screen.
- [x] Watch mode: a "Be ready" card with a prep checklist on the Now screen when home is in a Tornado or Severe Thunderstorm Watch, or SPC has home at Enhanced+ or 10%+ tornado today. Checklist ticks are kept per warning / per day on the device.
- [x] Storm ETA from `eventMotionDescription`: straight-line projection of the cell (or line segment) to its closest point to home: "Reaches home around 8:00 PM" or "Closest around 8:00 PM, about 5 miles to the south". Checked against live tornado warnings on 2026-12-05 (matched the warning text's own timing).
- [x] Wake Lock while severe mode is open (says so when the browser can't); alerts every 30 s during a watch or warning (1 min otherwise); radar scans every 30 s and the live feed every 15 s during a warning
- [x] **Practice mode** (Settings > Practice) instead of a Moore replay: the real Jan 12, 2023 Selma tornado emergency, moved so the storm starts 7 miles from home heading for it (about 8 minutes out), labeled "Practice" everywhere, device only, ends after 45 minutes. Its polygon shows on the radar and alerts maps. No saved NWS alert text exists for Moore 2013, and radar replay isn't included.
- [ ] Offline: app shell cached; last-known alerts, radar frame, and outlook shown with a clear STALE banner
- [ ] Graceful degradation when the home server is unreachable: hide or flag the proxied layers, keep everything direct
- [ ] Low-bandwidth mode: text-only alerts and a single radar frame, for when cell networks are overloaded
- **Done when:** a practice warning runs severe mode end to end (done), and the app still works on cellular with the home server stopped.

### Phase 5b: Weather radio (done)
- [x] Radio tab: the NOAA Weather Radio transmitters that broadcast to home's county, from NWS's live county coverage list (`weather.gov/source/nwr/JS/CCL.js`, fetched once a day). Frequency first, then the site, distance, which part of the county it reaches, the NWS office, and any outage NWS lists. Ordered by rough signal strength (power over distance squared).
- [x] "Setting up a battery radio": the frequency to tune to and home's SAME county code
- [x] Live streams from wxradio.org's Icecast status list (checked every 5 minutes). Listen on any transmitter that streams; if none of home's do, the three nearest online streams within 150 miles.
- [x] One player for the whole app: keeps playing across screens, a bar with Stop above the tabs, lock-screen controls (Media Session), reconnects after drops (fails after ~7 s if a stream never connects). Audio only ever starts from a tap.
- [x] Severe mode links to it
- Not checked yet: playback with the phone locked in the installed app

### Phase 6: Backlog
- Full Level 2 radar, dealiasing, storm-relative velocity, hydrometeor classification (moved from Phase 3b)
- Mesoanalysis images (SPC meso page: CAPE, shear, STP)
- Hurricane tracks and cones (port of the existing module)
- HA extras: flash lights or announce on speakers for a Tornado Warning; a weather card on your HA dashboard
- Personal weather station, if you get one (the existing code already reads WeatherFlow Tempest)
- More saved places (work, family)
- Tides (already in the current app, if relevant)

### Phase 7: Explore Cloudflare
- [ ] Deploy the same Hono server to a Cloudflare Worker, and the PWA to Cloudflare Pages
- [ ] Compare with the home setup: works during a home outage, latency, free-tier limits
- [ ] Decide: move fully, or keep home as primary with Cloudflare as a fallback address
- Note: HA alerts still depend on home power. WEA and your battery radio cover that gap.

---

## 6. Safety and resilience notes

- This app adds to official warnings; it does not replace them. Keep **Wireless Emergency Alerts** on. Your **battery NOAA Weather Radio** is the backup that works when the power and internet are both out; the app and Home Assistant cannot.
- While everything is hosted at home, a home power outage takes down HA's critical alerts and the proxy. The installed PWA on cellular still covers radar, alerts, and outlooks (see §3).
- Every panel shows data age. Stale data that looks current is the main way a personal weather app can mislead you.
- Put the router, modem, and the home server (and the HA host) on a small UPS. Most home-internet outages during storms are power-related.
- Use the NWS's own text for warnings. The app only highlights it; it never rewrites it.
