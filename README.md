# Pilot Briefing GMT for Pebble Round 2

A Pebble take on the At a Glance face from [hybrid-hr-bridge](https://github.com/joshspicer/hybrid-hr-bridge) (`apps/ataglance`, for the Skagen Gen 6 Hybrid), rebuilt for **Pebble Round 2**: SDK platform `gabbro`,
a 260 × 260 round screen with 64 colours ([hardware information][hw]). It starts simple: the date pill and the
next-event card (sunrise or sunset when there's no event left today), with the second hand. The settings
page fills the other spots from the Hybrid's rows (the airport pill with METAR category, ceiling, wind and
the TAF's next category change; rain and temperature either side of the hub) and more, and turns on the
status icons. The Hybrid's UTC-hour pill is a GMT hand here.

| Aviation | Just the hands and the GMT ring | More Info | An event 13 minutes away, the report gone stale | Your own layout, 12-hour ring |
|---|---|---|---|---|
| ![aviation](screenshots/gabbro_1_aviation.png) | ![hands](screenshots/gabbro_2_hands_only.png) | ![more](screenshots/gabbro_3_more_info.png) | ![soon](screenshots/gabbro_4_event_soon.png) | ![yours](screenshots/gabbro_5_your_layout.png) |

## What changed from the Hybrid

The Hybrid's design worked around e-ink, four greys and real hands. Here the screen redraws freely and
has 64 colours, so:

- **Every spot is yours.** The settings page is a picture of the face: tap a spot and pick what it shows,
  or nothing, down to just the hands and the GMT ring ("Spots and complications" below). The phone then
  fetches only what some spot shows.
- **The hands read first.** At rest, the complications step back: grey text, dark outlines, and quieter
  mid-tone shades for the flight categories and the 24-hour ring. The amber hands stay at full brightness
  with black keylines. More Info brings everything up to full brightness. The colours are all in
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
- **More Info is a gesture,** because PebbleOS doesn't give watchfaces the buttons: a swipe across the lit
  screen unless the settings pick another. It changes every pill, so it's clear you're in it. The date pill
  shows the next sunrise and sunset. The airport pill shows the report's age, altimeter and temperature/dew
  point ("KPAE 12m · A2995 · 05/03"), grey once the report is over 55 minutes old. The rain pill shows the
  chance of rain, the temperature pill the high and low, and the card the event after next. It also asks
  the phone for fresh data, and lasts a minute or until the gesture again.
- **The ring has four styles** (settings page, Ring). Blue is always GMT, amber the hour and minute hands'
  12-hour dial: the 24-hour GMT ring; GMT with only the current hour's numeral (the one you read); or a local
  12-hour dial, as ticks or numerals at every other dot, with the GMT hour's numeral still showing (it takes
  the place of a local mark it lands on). The dots for every hour stay in all of them.
- **Hands for a glance without the backlight** (settings page, Hands). Unlit, the screen shows by the
  light it reflects, and the Hybrid's amber (FFAA00) reflects no blue and only part of the green, so it
  reads dimmer than it looks lit. Yellow (FFFF00) reflects nearly what white does, and white the most; or
  the hands can be white while the light is off and amber while it's on (BacklightService, subscribed only
  then). "Bolder hands" widens the hour and minute hands from 7 to 10 pixels.
- **The hands can step aside** for 5 seconds, so a time that puts them over a pill never hides it: a double
  tap unless the settings pick another. The ring stays, and the gesture again brings them back early.
- **Gestures, one per action** (settings page): a swipe, a double tap, two wrist flicks, a press and hold,
  or off, for More Info and for hiding the hands. A single tap does nothing, and neither does a single wrist
  flick, which the OS keeps for lighting the screen: of two flicks, the second (within 1.5 s) counts. A
  swipe or hold counts whatever TouchService's `non_navigational` says, as PebbleOS arms touch only after
  a touch wake or a button, not the flick that lit the screen. The watch listens only for what the
  settings use: no touch sensor without a swipe, double tap or hold, and no accelerometer taps without two
  flicks.
- **The second hand is a setting** (on by default). With it off, the face redraws once a minute.

## Spots and complications

The face has five **spots**: the top pill (sized to its content), the wide pill, the left and right pills
beside the hub, and the card. A **complication** is a kind of data that goes in a spot. Each has a resting
view and a More Info view, and fits itself to its spot's width, falling back to shorter wordings.
Spots use the room that empty ones leave: with no wide pill, the top pill drops into its row and may grow
to its width; with no side pills, the card rises to mirror it about the hub. They move with the layout, not
with what has data, so nothing jumps when data comes and goes.

| Complication | At rest | More Info | Spots |
|---|---|---|---|
| Date | "FRI 18" ("FRI 18 · LON" with a second zone) | the next sunrise and sunset | pills |
| Airport weather | "MVFR · BKN029 > IFR 19Z" in flight-category colours | "KPAE 12m · A2995 · 05/03" | pills |
| Rain | "RAIN 1h 40m", "RAIN 14:15", "NO RAIN" | "RAIN 80%" | pills |
| Temperature | "43° CLOUDY" | "H47 L38" | pills |
| Sunrise and sunset | both, with sun icons (the next one in a side pill) | "SUNSET IN 2h 5m" | pills |
| Next event | "16:00 Standup" in a pill; the two-line card | the event after | pills, card |
| Battery | "WATCH 80%" ("CHARGING 80%") | "PHONE 64%" | pills |
| Wind | "WIND 18012G20" from the airport's METAR ("18012G20" in a side pill) | the altimeter and the report's age, "A2995 · 12m" | pills |
| Steps | "4,210 STEPS" (the watch's health tracking) | "3.4 KM · 210 KCAL" | pills |

How it's built:
- **Watch:** `src/c/comps.c` turns a complication into a *piece* fitted to the room it's given (plain
  text, the coloured airport line, or sun icons with times). `src/c/draw.c` knows the spots: where each one
  is, how much room it has, and its outline. A new complication is an id and a case in `comps.c`.
- **Phone:** `src/pkjs/catalog.js` lists the spots and complications once, with each one's wordings
  (longest first, at rest and in More Info) for the settings page's preview, which fits them as the watch does. The settings page
  (`settings_page.js`) draws its picker from it, `index.js` fetches only what the layout `needs`, and the
  watch gets the layout as `LAYOUT`.
- Settings from 1.2.0 and earlier (an on/off switch per fixed complication) carry over (`config.js`).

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
- **TouchService** (`touch_service_subscribe`, gabbro) and **AccelerometerService**
  (`accel_tap_service_subscribe`): the gestures for More Info and hiding the hands.
- **HealthService** (`health_service_sum_today`, `PBL_HEALTH` on gabbro): the Steps complication, with
  distance in the units the watch's health settings use (`health_service_get_measurement_system_for_display`).
- **Platform defines**: the layout checks `PBL_DISPLAY_WIDTH`/`PBL_DISPLAY_HEIGHT` (260 × 260 on gabbro)
  when it compiles.

Not used, and why:
- **Alloy** (JavaScript on the watch) would mean rewriting the face for no gain: the C APIs used here,
  such as text measuring, the alarm peek and the unobstructed area, are what the face needs, and the
  release notes say many aren't in Alloy yet.
- **RGB backlight tint**: gabbro doesn't have it (`PBL_RGB_BACKLIGHT` is defined only for emery).
- **A bundled `configPage`**: the guide documents it only for plugins. The settings page uses the
  documented `showConfiguration` flow.

## Build and run

```bash
brew install uv node libpng                     # what the SDK page lists for macOS
uv tool install --python 3.13 pebble-tool       # pebble-tool needs Python 3.10–3.13
pebble sdk install latest                       # SDK 4.44: about 235 MB with the toolchain
pebble build                                    # build/pilot-briefing-gmt.pbw
pebble install --emulator gabbro                # Round 2 emulator (it runs on UTC)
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
(260 × 260, unframed, as the store asks); those screenshots replace the listing's on each release. They're
numbered because the store keeps their order, and the first is the one people see first.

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
| `PHONE` | the phone's battery, "64" (`phone/phone_state`), for the Battery complication's More Info |
| `LAYOUT` | each spot's complication, top to bottom: "date,airport,rain,temp,event" (`catalog.js`; "" leaves a spot empty) |
| `OPTIONS` | the settings page's switches as bits: 1 second hand, 2 bolder hands, 4 status icons, 8 and 16 the ring's style (0 24-hour GMT, 1 current GMT hour only, 2 12-hour ticks, 3 12-hour numerals), 32 to 128 More Info's gesture and 256 to 1024 hiding's (0 swipe, 1 double tap, 2 two wrist flicks, 3 press and hold, 4 off), 2048 and 4096 the hands' colour (0 amber, 1 yellow, 2 white, 3 white while the light is off). Bit 2 was More Info on a tap up to 1.11.0; the watch has kept them under a new persist key since 1.12.0 |
| `WIND`, `WIND2` | "WIND 18012G20\|18012G20", then "WIND -" once the report is out of date; "A2995 · ^<observed>\|A2995". After a `\|` come shorter wordings, longest first: the watch shows the first that fits (`comps.c` slot_piece) |
| `REFRESH` | watch → phone: send everything again (every 30 minutes, with More Info, on reconnect) |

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
