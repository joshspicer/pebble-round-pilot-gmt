# Pilot Briefing GMT for Pebble Round 2

A GMT watchface with a pilot's briefing for **Pebble Round 2**: SDK platform `gabbro`, a 260 × 260 round
screen with 64 colours ([hardware information][hw]). It starts simple: the date pill and the next-event card
(when an event starts within 18 hours), with the second hand. The settings page fills the
other spots (the airport pill with METAR category, ceiling, wind and the TAF's next category change; rain,
temperature, wind, sunrise and sunset, battery, steps) and turns on the status icons.

| The GMT hand, sun times, temperature and the next event | Digital | Aviation | More Info | Your own layout, 12-hour ring |
|---|---|---|---|---|
| ![gmt](screenshots/gabbro_1_gmt.png) | ![digital](screenshots/gabbro_2_digital.png) | ![aviation](screenshots/gabbro_3_aviation.png) | ![more](screenshots/gabbro_4_more_info.png) | ![yours](screenshots/gabbro_5_your_layout.png) |

## Design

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
  if it won't fit).
- **Drawn hands with black keylines,** so they stand off the text they cross. Amber hour and minute
  hands, a red second hand, and a blue **GMT hand** that goes round once a day. It reads against the
  24-hour chapter ring at the edge (even hours as numerals with 24 at the top, as on a GMT bezel, and dots
  for the odd hours) and shows UTC, or the time in a city picked in the settings (`src/pkjs/zones.js`), named in blue
  under the 24 ("LON") and beside the digits. Airport reports and forecasts stay in UTC ("19Z") either way.
- **Status icons** (settings page, off by default) sit under the card, each only when it asks for attention,
  most important first: phone disconnected, low watch battery, low phone battery, Quiet Time, notifications
  waiting (with how many: "3", then "9+"), an alarm within a day, the watch charging, the phone offline (no
  Wi-Fi or mobile data, so the briefing can't refresh), and music playing. When more show than fit between
  the 14 and 10 numerals, the last ones give way. While the phone is disconnected, only the watch's own
  icons show: what the phone sent is out of date. `src/c/icons.c` and `icons.h`, which also draw the sun icons, are the
  same files as in [Round Timeline](https://github.com/joshspicer/pebble-round-timeline): change one, copy it to the other.
- **Trips** (`src/pkjs/trips.js`, `src/c/trip.c`): an event on the card whose title names airports ("Fly
  KPAE-KBOI", "SEA to BOI") has each code in the colour of its forecast flight category for then: where it
  leaves from, around the start; where it ends up, around the end. It's the worst from an hour before to an
  hour after (the window of 14 CFR 91.169(b)(2)). A line under a code is a worse category that's possible
  (TEMPO, PROB). More Info says it in words: "KPAE MVFR, maybe IFR". A code the forecast doesn't reach stays
  plain. A code counts in a route, or on its own when it starts with the same letter as your airport's, since
  many are words too (SAVE, HEAT); the codes known are the airports with a TAF (`src/pkjs/airports.js`,
  written by `tools/airports.py`). Titles are read on the phone; only the codes are looked up. It's a glance
  at the weather, not a briefing.
- **More Info** changes every pill, so it's clear you're in it. The date pill shows the next sunrise and
  sunset. The airport pill shows the report's age, altimeter and temperature/dew point
  ("KPAE 12m · A2995 · 05/03"), grey once the report is over 55 minutes old. On a hot or high day, when
  the density altitude is 1,000 ft or more above the field, it follows the altimeter ("A2992 · DA 8000",
  by the FAA's rules of thumb). The rain pill shows the
  chance of rain, the temperature pill the high and low, and the card the event after next (or for a trip,
  its airports' forecasts). It also asks
  the phone for fresh data, and lasts a minute or until the gesture again.
- **The ring has four styles** (settings page, Ring). Blue is always GMT, amber the hour and minute hands'
  12-hour dial: the 24-hour GMT ring; GMT with only the current hour's numeral (the one you read); or a local
  12-hour dial, as ticks or numerals at every other dot, with the GMT hour's numeral still showing (it takes
  the place of a local mark it lands on). The dots for every hour stay in all of them.
- **Or big digits** (settings page, Time): the time in the largest number font that fits any time
  (`src/c/digits.c`), in the hands' colour, with the GMT time beside it in the GMT hand's blue. The ring lights
  the current GMT hour's numeral. The spots stack in rows around the digits, and rows with nothing in them
  close up. The face redraws once a minute, and there are no hands to hide, so that gesture is off.
- **Hands for a glance without the backlight** (settings page, Time). Unlit, the screen shows by the
  light it reflects, and amber (FFAA00) reflects no blue and only part of the green, so it
  reads dimmer than it looks lit. Yellow (FFFF00) reflects nearly what white does, and white the most; or
  the hands can be white while the light is off and amber while it's on (BacklightService, subscribed only
  then). "Bolder hands" widens the hour and minute hands from 7 to 10 pixels.
- **The hands can step aside** for 5 seconds, so a time that puts them over a pill never hides it. The
  ring stays, and the gesture again brings them back early.
- **Gestures are wrist flicks.** A watchface gets no buttons (pebble.h) and no touch (PebbleOS keeps touch
  for watchapps: `applib/touch_service.c`), so More Info and hiding the hands each take two flicks, three
  flicks, or off: two for More Info and three for the hands unless the settings say otherwise. The OS keeps
  the first flick to light the screen; the second comes within 1.5 s of it, a third within 1 s of that. The
  accelerometer's tap service runs only while a gesture is set.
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
| Date | "FRI 18" | the next sunrise and sunset | pills |
| Airport weather | "MVFR · BKN029 > IFR 19Z" in flight-category colours | "KPAE 12m · A2995 · 05/03", with "DA 8000" on a hot or high day | pills |
| Rain | "RAIN 1h 40m", "RAIN 14:15"; hidden when dry | "RAIN 80%"; hidden at 0% | pills |
| Temperature | "43° CLOUDY" | "H47 L38" | pills |
| Sunrise and sunset | both, with sun icons (the next one in a side pill) | "SUNSET IN 2h 5m" | pills |
| Next event | "16:00 Standup" in a pill; the two-line card. Hidden unless one starts within 18 hours, or as few as 1 (a setting) | the event after, if it's within 18 hours too | pills, card |
| Battery | "WATCH 80%" ("CHARGING 80%") | "PHONE 64%" | pills |
| Wind | "WIND 18012G20" from the airport's METAR ("18012G20" in a side pill) | the altimeter and the report's age, "A2995 · 12m" | pills |
| Runway crosswind | "RWY 16R · X12G18": the runway the wind favours and the knots across it. Amber at your limit (a setting) or over; "16R X8 > X18 21Z" when the TAF gets there within 6 hours. Hidden when calm | the headwind and the side it's from, "HEAD 17 · FROM RIGHT" | pills |
| Steps | "4,210 STEPS" (the watch's health tracking) | "3.4 KM · 210 KCAL" | pills |
| My picks | the next of the readings you picked in the Pebble app (Settings, Plugins, Complications), from any plugin: "72 bpm" | the same | pills, card |
| Automatic | an event that's near, then flashcards if any are due, or else what you choose. With several, each shows something else | that one's | pills, card |
| Forecast tape | the airport's TAF as a strip of flight-category colours from now to 6 hours ahead, Zulu hours above it as room allows, a tick at your next event; "NO TAF" for an airport without one | the whole forecast, up to a day | pills |

How it's built:
- **Watch:** `src/c/comps.c` turns a complication into a *piece* fitted to the room it's given (plain
  text, the coloured airport line, or sun icons with times). `src/c/draw.c` knows the spots: where each one
  is, how much room it has, and its outline. A new complication is an id and a case in `comps.c`.
- **Phone:** `src/pkjs/catalog.js` lists the spots and complications once, with each one's wordings
  (longest first, at rest and in More Info) for the settings page's preview, which fits them as the watch does. The settings page
  (`settings_page.js`) draws its picker from it, `index.js` fetches only what the layout `needs`, and the
  watch gets the layout as `LAYOUT`. The page's look and its Save are `settings_shell.js`, the same file as in
  [Round Timeline](https://github.com/joshspicer/pebble-round-timeline); a setting both faces have reads the same.

## Pebble SDK 2026 features used

- **Plugin sources** (Pebble app 2.0, `Pebble.subscribeToSource`, `src/pkjs/sources.js`):
  - `calendar/event` fills the card with your next events. It needs the `Calendar` permission, which is
    optional; without it, the card stays hidden.
  - `phone/phone_state` turns on the low-phone-battery icon at 20 % or less, and the offline icon when
    the phone reports neither Wi-Fi nor mobile data.
  - `notifications/notification` counts what's in the phone's notification shade, and `music/track` says
    whether music is playing. They need the `Notifications` and `ReadMusic` permissions, both optional;
    without them, those icons stay hidden.
  - `preferences/complications` lists the readings the wearer picked, each then read from its own source (`src/pkjs/picks.js`), only
    while a spot shows them. `picks.js`, `src/c/picks.c` and `clock.c`, and their test, are the same files as in
    [Round Timeline](https://github.com/joshspicer/pebble-round-timeline): change one, copy it to the other.
  - `preferences/units` uses the watch's own °F/°C setting.
  - Sources push their changes, so a new event or a battery drop reaches the watch without a refresh.
    Pebble apps older than 2.0 don't have the call, and the face carries on without them.
- **Manifest version 2 permissions** (`usesPermissions`, SDK 4.44): each API domain, location, calendar,
  notifications and music,
  each with a reason the phone shows when it asks. `pebble convert-manifest` finds nothing left to convert.
- **`alarm_service_peek_next()`** (SDK 4.33): the alarm icon shows when one of the watch's alarms goes off
  within a day.
- **`quiet_time_is_active()`**: the Quiet Time icon, on whether it was turned on by hand or by schedule.
- **Unobstructed area** (`unobstructed_area_service_subscribe`, `layer_get_unobstructed_bounds`, fixed in
  SDK 4.44): when the system draws over the bottom of the screen, such as the timeline peek, the card and
  icons give way instead of being half covered.
- **AccelerometerService** (`accel_tap_service_subscribe`): the wrist-flick gestures.
- **BacklightService** (`backlight_service_subscribe`, `light_is_on`): hands that are white while the light
  is off and amber while it's on.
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
npm test                                        # the phone side
```

In the emulator, the face shows sample data (`src/pkjs/demo.js`) until settings are saved. On a phone,
it shows live data.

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
strings, which the watch keeps in persistent storage (`src/c/data.c`). Most of them are **schedules**:
`unix\ttext\n` lines in time order. The face
shows the last line whose time has come, and `""` hides the pill. So the rain countdown, forecast trends
and stale reports ("KPAE -") change on time with the phone away. Each value is at most
255 bytes, the size of one persist string.

| Key | Content |
|---|---|
| `WX`, `WX2` | airport line, full length (the watch measures it and shortens it: `text.c` text_fit_wx); More Info's "KPAE ^<observed> · A2995 · 05/03" (`^unix`: the watch writes the report's age) |
| `RAIN`, `RAIN2` | "RAIN @1797480000" before a spell (`@unix`: the watch writes a clock time in its own zone and 12/24-hour style), "RAIN ~1797486000" during it (`~unix`: the watch counts down to it), then empty (hidden); "RAIN 80%", empty at 0% |
| `TEMP`, `TEMP2` | "43° CLOUDY" (the watch drops the sky word if it doesn't fit); "H47 L38" |
| `EVENTS` | calendar events (`calendar/event`), `start\ttitle` lines, soonest first |
| `SUN` | sunrises and sunsets in the same format, for the date's More Info and the Sunrise and sunset complication |
| `TZ2` | second zone for the GMT hand: `LABEL\toffset\tuntil\tnext` (seconds east of UTC; switches at `until`). Empty: UTC. The settings page works out a city's clock changes for ten years, as its web view knows the time zones and PebbleKit JS may not |
| `ICONS` | the phone's status icons: `phone_low,notifications:3,offline,music` (a `:n` count shows from 2). The watch adds no_phone, watch_low (≤ 20 %, not charging), quiet, alarm and charging itself (`src/c/icons.c`) |
| `PHONE` | the phone's battery, "64" (`phone/phone_state`), for the Battery complication's More Info |
| `LAYOUT` | each spot's complication, top to bottom: "date,airport,rain,temp,event" (`catalog.js`; "" leaves a spot empty) |
| `OPTIONS` | the settings page's switches as bits: 1 second hand, 2 bolder hands, 4 status icons; then two bits each for the ring's style at 8 (0 24-hour GMT, 1 current GMT hour only, 2 12-hour ticks, 3 12-hour numerals), More Info's gesture at 32 and hiding's at 128 (0 two flicks, 1 three flicks, 2 off), and the hands' colour at 512 (0 amber, 1 yellow, 2 white, 3 white while the light is off), then a bit at 2048 for the time in digits, and three at 4096 for how near the next event has to be for a spot set to it (0 18 hours, 1 12, 2 6, 3 3, 4 1) |
| `WIND`, `WIND2` | "WIND 18012G20\|18012G20", then "WIND -" once the report is out of date; "A2995 · ^<observed>\|A2995". After a `\|` come shorter wordings, longest first: the watch shows the first that fits (`comps.c` slot_piece) |
| `RWY`, `RWY2` | "RWY 16R · X12G18\|16R X12G18\|X12G18", wordings as in `WIND`, a "!" before them all at the crosswind limit or over (amber), then "RWY -" once the report is out of date; "HEAD 17 · FROM RIGHT" and shorter |
| `TRIPS` | the forecasts for events that name airports, at the event's start: `KPAE:MVFR/IFR KBOI:VFR` (MVFR, maybe IFR), nothing after the colon for none |
| `TAPE` | the Forecast tape: flight categories as `start\tCATEGORY` lines, the report's category from 0, the TAF's from an hour after the report, and each main-line TAF change (base, FM, BECMG; not TEMPO or PROB) after it, then `validTo\t` where the forecast ends. Empty: no TAF |
| `PICKS` | only while a spot shows them, tabs between: until when the wearer's complications stand; until when the flashcards due do, and how many; the format of the date and UTC if a plugin has one (`src/c/clock.h`); how spots that choose for themselves do, "date,3" (what they show otherwise, and how many hours before it an event is near); then each spot's complication. One that's a time comes as `\1` and unix seconds, one of a clock's as `\2` and its format, and the watch writes them |
| `REFRESH` | watch → phone: send everything again (every 30 minutes, with More Info, on reconnect). An answer that doesn't come the phone asks for again by itself, a minute later (`again.js`) |

The phone side is PebbleKit JS (`src/pkjs`). It needs no API keys: Open-Meteo for temperature, sky, the
15-minute rain forecast, high/low, rain chance and sunrise/sunset, and the aviationweather.gov Data API
for the METAR and TAF. `pills.js` turns them into schedules; `tests/pills.test.js` covers it. Settings are on
the face's settings page in the Pebble app.

The runways come from the same API's `/api/data/airport`, once a week (`runways.js`). The favoured one is the one
most into the wind (of parallels, the longest); the tower may have another in use. Winds are from true north, and
the API gives some runways' true headings and others' magnetic ones, so each is matched to the runway's number (its
magnetic heading) with the airport's variation. Without a variation there's no telling, and the pill shows the wind.

When an answer doesn't come (no signal, a server down), the last one from the same address stands in for up
to a day (kept in the phone's localStorage), so the pills keep what they had rather than going blank. A
kept METAR still shows its age and reads "KPAE -" once it's old.

Calendar events and the phone's battery come from the Pebble app's plugin sources (above). The SDK 4.44
emulator has them too, with made-up events, so you can try them there.

The SDK builds with manifest version 2, so `package.json` declares the domains and location
(`usesPermissions`, [SDK 4.44 changelog][cl]).

[hw]: https://developer.repebble.com/guides/tools-and-resources/hardware-information/
[cl]: https://developer.repebble.com/sdk/changelogs/4.44/
