# Pilot Briefing GMT for Pebble Round 2

A Pebble take on the At a Glance face from [hybrid-hr-bridge](https://github.com/joshspicer/hybrid-hr-bridge) (`apps/ataglance`, for the Skagen Gen 6 Hybrid), rebuilt for **Pebble Round 2**: SDK platform `gabbro`,
a 260 × 260 round screen with 64 colours ([hardware information][hw]). The same rows as on the Hybrid,
except that the UTC-hour pill is now a GMT hand: the date pill, the airport pill (METAR category, ceiling, wind, and the TAF's next category change),
rain and temperature pills either side of the hub (always the same size), the next-event card (sunrise or
sunset when there's no event left today), and status icons.

| Main | More Info (wrist flick) | An event 13 minutes away, data gone stale | Everything turned off |
|---|---|---|---|
| ![main](screenshots/gabbro_main.png) | ![more](screenshots/gabbro_more_info.png) | ![soon](screenshots/gabbro_event_soon.png) | ![hands](screenshots/gabbro_hands_only.png) |

## What changed from the Hybrid

The Hybrid's design worked around e-ink, four greys and real hands. Here the screen redraws freely and
has 64 colours, so:

- **Every complication can be turned off** on the settings page, down to just the hands and the GMT
  ring. The phone then skips the fetches nothing shows: no airport pill, no METAR or TAF.
- **The hands read first.** At rest, the complications step back: grey text, dark outlines, and quieter
  mid-tone shades for the flight categories and the 24-hour ring. The amber hands stay at full brightness
  with black keylines. A flick (More Info) brings everything up to full brightness. The colours are all in
  `src/c/palette.c`.
- **Colour only where it means something.** Outlines and text are plain. In the airport pill, the flight
  category words are in aviation's colours (VFR green, MVFR blue, IFR red, LIFR magenta), so
  "MVFR > IFR 18Z" reads blue to red. Separators are dimmed, and an old report ("KPAE -") goes darker
  still. The card's outline turns amber 15 minutes before its event, and the low-battery bars stay red.
- **Exact countdowns.** The card says "in 5h 20m" and the rain pill "RAIN 1h 40m" (or "1h40m", then "2h"
  if it won't fit). The Hybrid's whole-hour and 10-minute steps were there to spare the e-ink.
- **Drawn hands with black keylines,** so they stand off the text they cross. Amber hour and minute
  hands, a red second hand, and a blue **GMT hand** that goes round once a day. It reads against the
  24-hour chapter ring at the edge (even hours as numerals with 24 at the top, as on a GMT bezel, and dots
  for the odd hours) and shows UTC, or the second zone if the phone sends one (`TZ2`); the date pill then names it
  ("THU 17 · LON").
- **More Info is a wrist flick,** because PebbleOS doesn't send button events to watchfaces. A flick changes
  every pill, so it's clear you're in it. The date pill shows the next sunrise and sunset. The airport pill shows the report's age, altimeter and temperature/dew point
  ("KPAE 12m · A2995 · 05/03"), grey once the report is over 55 minutes old. The rain pill shows the chance
  of rain, the temperature pill the high and low, and the card the event after next. A flick also asks
  the phone for fresh data; More Info lasts a minute, or until a second flick. It's a setting: with it
  off, the watch doesn't listen for flicks.
- **The second hand is a setting** (on by default). With it off, the face redraws once a minute.

## Pebble SDK 2026 features used

- **Plugin sources** (Pebble app 2.0, `Pebble.subscribeToSource`, `src/pkjs/sources.js`):
  - `calendar/event` fills the card with your next events. It needs the `Calendar` permission, which is
    optional; without it, the card shows sunrise and sunset.
  - `phone/phone_state` turns on the low-phone-battery icon at 20 % or less.
  - `preferences/units` uses the watch's own °F/°C setting.
  - Sources push their changes, so a new event or a battery drop reaches the watch without a refresh.
    Pebble apps older than 2.0 don't have the call, and the face carries on without them.
- **Manifest version 2 permissions** (`usesPermissions`, SDK 4.44): each API domain, location and calendar,
  each with a reason the phone shows when it asks. `pebble convert-manifest` finds nothing left to convert.
- **`alarm_service_peek_next()`** (SDK 4.33): the alarm icon shows when one of the watch's alarms goes off
  within a day.
- **Unobstructed area** (`unobstructed_area_service_subscribe`, `layer_get_unobstructed_bounds`, fixed in
  SDK 4.44): when the system draws over the bottom of the screen, such as the timeline peek, the card and
  icons give way instead of being half covered.
- **Platform defines**: the layout checks `PBL_DISPLAY_WIDTH`/`PBL_DISPLAY_HEIGHT` (260 × 260 on gabbro)
  when it compiles.

Not used, and why:
- **Alloy** (JavaScript on the watch) would mean rewriting the face for no gain: the C APIs used here,
  such as text measuring, the alarm peek and the unobstructed area, are what the face needs, and the
  release notes say many aren't in Alloy yet.
- **RGB backlight tint**: gabbro doesn't have it (`PBL_RGB_BACKLIGHT` is defined only for emery).
- **Touch**: watchfaces get no touch events.
- **A bundled `configPage`**: the guide documents it only for plugins. The settings page uses the
  documented `showConfiguration` flow.

## Build and run

```bash
brew install uv node libpng                     # what the SDK page lists for macOS
uv tool install --python 3.13 pebble-tool       # pebble-tool needs Python 3.10–3.13
pebble sdk install latest                       # SDK 4.44: about 235 MB with the toolchain
pebble build                                    # build/pilot-briefing-gmt.pbw
pebble install --emulator gabbro                # Round 2 emulator (it runs on UTC)
pebble emu-tap --emulator gabbro                # a wrist flick: More Info
pebble screenshot --emulator gabbro --no-open main.png
node tests/pills.test.js                        # the phone-side pill logic
```

In the emulator, the face shows sample data (`src/pkjs/demo.js`) until settings are saved. On a phone,
it shows live data.

Paths in the source comments (`apps/ataglance/…`, `hybridHRBridge/…`) are in the hybrid-hr-bridge repo,
the face and iPhone app this one is ported from.

## Install, releases and the appstore

**Newest build of main:** [pilot-briefing-gmt.pbw](https://github.com/joshspicer/pebble-round-pilot-gmt/releases/download/main/pilot-briefing-gmt.pbw).
Open it on your iPhone and share it to the Pebble app, or run `pebble install --phone <IP> pilot-briefing-gmt.pbw`
with the Pebble app's Developer Connection on. The Publish workflow (`.github/workflows/publish.yml`)
replaces it on every push to main.

**Appstore releases** are automatic. Bump `version` in `package.json` (as `major.minor.0`: 1.1.0, 1.2.0, …)
and push to main. The workflow uploads that version to the Pebble appstore, where it goes live straight away
(there's no review queue), then tags it with a GitHub release holding the `.pbw`, the store screenshots
and the listing text. A push that leaves the version alone only updates the main build: every store
release needs a version not used before ([preparing a submission][store]).

The very first release has to be published by hand: a workflow's token can add releases to an app but
not create one. Signed in with `pebble login`, run `pebble publish --is-published` once, then tag that
version (`git tag v1.0.0 && git push --tags`) so the workflow knows it's out.

Publishing uses the dashboard's "Publish from GitHub Actions" setting, which trusts `publish.yml` on main:
no stored credentials. `pebble publish` finds the app by the `.pbw`'s UUID (the first run created the
listing) and uploads the release with `store/description.txt` and `screenshots/gabbro_*.png`
(260 × 260, unframed, as the store asks); those screenshots replace the listing's on each release.

[store]: https://developer.repebble.com/guides/appstore-publishing/preparing-a-submission

## How data arrives

The watch keeps time and draws the hands. Everything else comes from the phone as AppMessage
strings, which the watch keeps in persistent storage (`src/c/data.c`). Most of them are **schedules**,
as on the Hybrid (`config.pills`, apps/ataglance/README.md): `unix\ttext\n` lines in time order. The face
shows the last line whose time has come, and `""` hides the pill. So the rain countdown, forecast trends
and stale reports ("KPAE -") change on time with the phone away. Each value is at most
255 bytes, the size of one persist string.

| Key | Content |
|---|---|
| `WX`, `WX2` | airport line, full length (the watch measures it and shortens it the way `FacePills.airportLine` does); More Info's "KPAE ^<observed> · A2995 · 05/03" (`^unix`: the watch writes the report's age) |
| `RAIN`, `RAIN2` | "RAIN @1797480000" before a spell (`@unix`: the watch writes a clock time in its own zone and 12/24-hour style), "RAIN ~1797486000" during it (`~unix`: the watch counts down to it), "NO RAIN"; "RAIN 80%" |
| `TEMP`, `TEMP2` | "43° CLOUDY" (the watch drops the sky word if it doesn't fit); "H47 L38" |
| `EVENTS` | calendar events (`calendar/event`), `start\ttitle` lines, soonest first |
| `SUN` | sunrises and sunsets in the same format, for the card when there's no event left today |
| `TZ2` | second zone for the GMT hand: `LABEL\toffset\tuntil\tnext` (seconds east of UTC; switches at `until`). Empty: UTC |
| `ICONS` | `alarm,focus,phone_low,watch_low`; the phone sends phone_low (`phone/phone_state`). The watch adds alarm (`alarm_service_peek_next`), watch_low (≤ 20 %, not charging) and no_phone (app disconnected) itself |
| `SECONDS` | 1 or 0: the second hand (settings page) |
| `FLICK` | 1 or 0: More Info on a wrist flick (settings page) |
| `SHOW` | which complications show, as bits: 1 date, 2 airport, 4 rain, 8 temperature, 16 next event, 32 status icons (settings page). The hands and GMT ring always show |
| `REFRESH` | watch → phone: send everything again (every 30 minutes, on a flick, on reconnect) |

The phone side is PebbleKit JS (`src/pkjs`). It needs no API keys: Open-Meteo for temperature, sky, the
15-minute rain forecast, high/low, rain chance and sunrise/sunset, and the aviationweather.gov Data API
for the METAR and TAF. `pills.js` is a port of the iPhone app's `FacePills.swift`,
`AviationWeather.swift`, `AviationForecast.swift` and `WeatherService.rainWindows`. Its tests use the iPhone
app's own cases. Settings (airport, °F/°C if the watch doesn't give its own, second hand, which complications show, sample data) are on the face's settings page in the Pebble app.

Calendar events and the phone's battery come from the Pebble app's plugin sources (above). The SDK 4.44
emulator has them too, with made-up events, so you can try them there.

The SDK builds with manifest version 2, so `package.json` declares the domains and location
(`usesPermissions`, [SDK 4.44 changelog][cl]).

[hw]: https://developer.repebble.com/guides/tools-and-resources/hardware-information/
[cl]: https://developer.repebble.com/sdk/changelogs/4.44/
