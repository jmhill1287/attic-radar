# Design notes

The app is read in a hurry, sometimes half-awake at 2 AM with a storm coming. Every screen should answer "is home OK?" before anything else.

## Rules

1. **Hue means hazard.** The interface is gray-blue and white. Every color on screen is a weather convention: SPC risk categories, NWS hazard colors, the EPA's air quality colors. If something is colorful, the weather made it so. Don't add brand or decorative color. One exception: the 10-day bars use the weather-map temperature ramp (violet and blue for cold, through green and yellow, to red for hot), `src/lib/tempColor.ts`. Temperature colors are a weather convention too, and only those bars use them.
2. **State first when it matters.** The alert line is always the first thing under the place name. When nothing is in effect it's one quiet line ("No alerts for home · checked just now") and the weather leads with a big temperature. A warning fills the band with its NWS color. (Phase 10 adds the severe layout that takes over the whole screen.)
3. **Every reading has an age.** Each section shows when its data was made or checked, turning amber and then red as it gets old (`Freshness`).
4. **Calm stays calm.** No motion except in response to a tap.
5. **Use NWS words.** Alert text is shown as issued; the app only highlights it ("What to do" first).
6. **Home is never out of sight.** Looking at another place puts a bar on every screen naming it, with "Back to home"; a warning at home shows in that bar in its NWS color. On maps, the filled dot is always home and a ring marks the other place.

## Tokens (`src/styles/base.css`)

| Name | Hex | Use |
|---|---|---|
| Overcast | `#161D25` | page |
| Shelf cloud | `#212A34` | raised surfaces |
| Rain shaft | `#34414F` | lines, empty meter steps |
| Daylight | `#EDF1F4` | text |
| Mist | `#97A5B3` | secondary text |
| Stale / stale-bad | `#E8B04A` / `#F2766B` | aging data only |

Weather colors live with their data: SPC categories in `src/data/spc.ts`, NWS hazard colors in `src/data/alertColors.ts`.

## Type

- **Big Shoulders** (variable, optical sizes): big figures and alert headlines. Condensed, modeled on Chicago's civic signage.
- **Atkinson Hyperlegible Next** (variable): everything else. Designed by the Braille Institute for low vision; holds up under stress.
- Scale: 14 / 16 / 18 / 21 / 24 / 36 / 48 / 60 / 72 / 96 px. Nothing that matters goes below 14. 96 is only for the temperature right now.
- No all-caps labels, no monospace labels, sentence case everywhere.

## Now screen, calm days (`screens/NowScreen.tsx`)

- Top to bottom on phones: the alert line, right now (temperature, sky, today's high and low, feels-like, a one-line summary), the next hour when rain or snow is due within 2 hours, 48 hours, 10 days, severe storms, details, the forecaster's notes. On wide screens the forecast is the left column and severe storms, details and notes the right.
- The forecast is NWS's where it has one (a forecaster checked it), filled in from Open-Meteo for UV, sunrise and sunset and days 8–10 (`data/forecast/everyday.ts`). Each section's stamp names its source.
- Weather icons are one-color line icons (Lucide, `components/WxIcon.tsx`) in the text color. A day's icon only shows rain or snow when the source gives it at least a 20% chance. Rain and snow on the same day show as a wintry mix.
- The 10-day bars: the whole bar is the coldest low to the warmest high of the 10 days, and the bright part is that day's low to high, colored by temperature. A white dot on today's bar is the temperature now. One caption under the heading says so.
- Severe storms: one line on quiet days, linked to the Outlook. The risk ladder appears from Marginal, and moves up under right now from Slight.
- The next-hour chart is minute by minute from Pirate Weather (home only), or 15-minute steps for 2 hours from Open-Meteo. Bars are on a log scale with NWS's light / moderate / heavy rain rates marked.

## Maps (`src/map/`)

- The basemap is OpenFreeMap's dark style recolored to the tokens: land Overcast, water a shade darker, borders and place names in Mist. It carries no hue, so every color on a map is hazard data.
- SPC outlook areas sit under state borders and city names; warnings, watches, discussions and reports draw on top.
- Watches use NWS watch colors, discussions SPC's blue (lightened for the dark map), storm reports SPC's red / blue / green.
- Tapping the map lists everything under the finger, top layer first.

## Radar (`src/radar/`, `screens/RadarScreen.tsx`)

- The map is the screen. Controls float: radar site and scan age at the top, product / loop / color scale in a panel at the bottom (bottom-left on desktop). The panel's handle (tap, or swipe down / up) folds it to just the loop, the scan time and the product name, and each device remembers the choice.
- Radar palettes are weather conventions, so they're allowed a full spectrum: the NWS reflectivity ramp, and velocity with inbound green and outbound red. Everything around them stays gray-blue.
- The loop timeline places each scan by its real time, so gaps in the radar's schedule are visible.
- Velocity is shown in the person's wind unit and described in words ("12 mph away from the radar").

## Severe mode (`screens/SevereScreen.tsx`)

- A warning to shelter from opens it once; after that, a bar in the warning's NWS color sits above every screen until the warning ends. It takes over by being first and biggest, never by flashing (rule 4 holds here too).
- Order follows what to do next: the warning and time left, when the storm reaches home, the radar, NWS's "What to do" (verbatim), then the checklist.
- The storm's arrival is always labeled an estimate and names the NWS position time it came from.
- Practice is marked with a dashed white outline and "Practice:" in every title. Dashes, not a color, because color is reserved for hazards (rule 1).
- Watch mode's "Be ready" card is edged in the watch's NWS color or the SPC category's fill.

## Weather radio (`screens/RadioScreen.tsx`)

- The frequency is the biggest thing on each station, since it's what a battery radio is tuned to. The SAME code sits right under the list for the same reason.
- Every page says the online streams are volunteer-run and can lag, and that the battery radio is the one to rely on.
- Audio never starts by itself. While it plays, a bar above the tabs names the station and has Stop, on every screen.

## Signature element

The SPC risk meter (`RiskLadder`): six steps in SPC's official fills (thunderstorms, then levels 1–5), lit up to home's level, with "Slight risk, level 2 of 5" under it.

Its companion on the Outlook screen is the week at a glance (`DayStrip`): each outlook day is a button showing home's risk in the same SPC colors, so the riskiest day stands out before anything is tapped.

## Tried and rejected

- Near-black workstation background with one accent color: too generic.
- A decorative radar-color stripe: breaks rule 1.
- Giant temperature as the first thing on screen, above the alert state. The alert line now always comes first, small when nothing is in effect, and the temperature leads only after it.
