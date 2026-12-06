# Design notes

The app is read in a hurry, sometimes half-awake at 2 AM with a storm coming. Every screen should answer "is home OK?" before anything else.

## Rules

1. **Hue means hazard.** The interface is gray-blue and white. Every color on screen is a weather convention: SPC risk categories, NWS hazard colors. If something is colorful, the weather made it so. Don't add brand or decorative color.
2. **State first, numbers second.** The alert status band comes before the temperature. A warning fills the whole band with its NWS color.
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
- Scale: 14 / 16 / 18 / 21 / 24 / 36 / 48 / 60 / 72 px. Nothing that matters goes below 14.
- No all-caps labels, no monospace labels, sentence case everywhere.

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
- Giant temperature as the first thing on screen: the alert state matters more.
