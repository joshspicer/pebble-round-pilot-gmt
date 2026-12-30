// Phone side of Pilot Briefing GMT (PebbleKit JS): fetches the local weather (Open-Meteo, no key) and an
// airport's METAR, TAF and runways (aviationweather.gov Data API, no key), turns them into the face's pill
// schedules (pills.js) and sends them. Sent on start and whenever the face asks (REFRESH: every 30
// minutes, with More Info, on reconnect). README.md lists every message key.
var pills = require('./pills');
var config = require('./config');
var demo = require('./demo');
var sources = require('./sources');
var catalog = require('./catalog');
var taf = require('./taf');
var trips = require('./trips');
var runways = require('./runways');
var picks = require('./picks');
var again = require('./again');

var KEPT_FOR = 24 * 3600; // a kept answer stands in this long
var WEATHER_FOR = 15 * 60; // seconds Open-Meteo stands, so frequent BLE nudges don't refetch every minute
var REPORTS_FOR = 5 * 60;
var FORECAST_FOR = 10 * 60;
var RUNWAYS_FOR = 7 * KEPT_FOR; // an airport's runways aren't asked for again within this
var TOGETHER_MS = 1000;   // the complications' answers within this go in one message

function get(url, done) {
  var x = new XMLHttpRequest();
  x.open('GET', url, true);
  x.timeout = 20000;
  // 204 is aviationweather.gov's "none": no METAR from there.
  x.onload = function () { done(x.status === 200 ? x.responseText : x.status === 204 ? '[]' : null); };
  x.onerror = x.ontimeout = function () { done(null); };
  x.send();
}

function parse(text) {
  try { return text ? JSON.parse(text) : null; } catch (e) { return null; }
}

// `url`'s answer, kept in localStorage under `name`; when one doesn't come (no signal, a server down) the
// last kept for the same URL stands in for a day, so the pills keep what they had rather than going blank.
// A kept METAR still shows its age, and reads "KPAE -" once old (pills.js REPORT_MAX_AGE).
// With `fresh` (seconds), one kept less than that long ago is used without asking.
function answer(name, url, done, fresh) {
  var had = parse(localStorage.getItem(name));
  if (fresh && had && had.url === url && Date.now() / 1000 - had.at < fresh) { done(parse(had.text)); return; }
  get(url, function (text) {
    var body = parse(text), now = Date.now() / 1000;
    if (body) {
      localStorage.setItem(name, JSON.stringify({ url: url, at: now, text: text }));
      done(body);
      return;
    }
    again.miss();
    done(had && had.url === url && now - had.at < KEPT_FOR ? parse(had.text) : null);
  });
}

// What the settings want of the wearer's complications.
function wanted(s) { return catalog.picks(s.layout, s.otherwise, s.near); }

// Every key, so an emptied pill clears what the watch stored; `only` sends just the keys msg has (the
// watch keeps each key on its own), for a calendar or battery update between refreshes.
function send(msg, only) {
  var keys = ['WX', 'WX2', 'RAIN', 'RAIN2', 'TEMP', 'TEMP2', 'EVENTS', 'TRIPS', 'SUN', 'ICONS', 'PHONE', 'WIND', 'WIND2', 'TAPE',
    'RWY', 'RWY2'];
  var out = {};
  keys.forEach(function (k) { if (!only || msg[k] !== undefined) out[k] = msg[k] === undefined ? '' : msg[k]; });
  var s = config.load(), want = wanted(s);
  if (want) out.PICKS = picks.encode(want);
  out.LAYOUT = catalog.layoutText(s.layout);
  out.OPTIONS = config.options(s);
  out.TZ2 = config.zoneText(s, Date.now() / 1000);
  Pebble.sendAppMessage(out, function () { console.log('Pilot Briefing GMT: sent'); },
    function (e) { console.log('Pilot Briefing GMT: send failed ' + JSON.stringify(e)); });
}

// Open-Meteo gives local times ("2026-12-16T14:15") plus utc_offset_seconds for the place.
function unix(local, offset) {
  var p = local.split(/[-T:]/).map(Number);
  return Date.UTC(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0) / 1000 - offset;
}

function weatherURL(lat, lon, fahrenheit) {
  return 'https://api.open-meteo.com/v1/forecast?latitude=' + (Math.round(lat * 100) / 100) +
    '&longitude=' + (Math.round(lon * 100) / 100) +
    '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,' +
    'precipitation_probability_max,sunrise,sunset&minutely_15=precipitation,snowfall' +
    '&forecast_minutely_15=48&timezone=auto&forecast_days=3&temperature_unit=' + (fahrenheit ? 'fahrenheit' : 'celsius');
}

function weatherPills(w, msg, s) {
  var now = Date.now() / 1000, off = w.utc_offset_seconds || 0;
  // Hidden two to four hours after the fetch.
  var step = 7200, until = Math.floor(now / step) * step + 2 * step;
  var temp = Math.round(w.current.temperature_2m) + '°';
  msg.TEMP = pills.encode(pills.temperature(temp, pills.watchText(w.current.weather_code), until));
  msg.TEMP2 = pills.encode([[0, 'H' + Math.round(w.daily.temperature_2m_max[0]) + ' L' +
    Math.round(w.daily.temperature_2m_min[0])], [until, '']]);
  var chance = w.daily.precipitation_probability_max[0] || 0; // none: hidden, as after the last spell
  msg.RAIN2 = pills.encode(chance ? [[0, 'RAIN ' + chance + '%'], [until, '']] : []);
  var m = w.minutely_15;
  if (m) {
    var slots = m.time.map(function (t, i) {
      return { start: unix(t, off), mm: m.precipitation[i] || 0, snowCm: (m.snowfall && m.snowfall[i]) || 0 };
    });
    msg.RAIN = pills.encode(pills.rain(pills.rainWindows(slots, now), until));
  }
  var sun = [];
  (w.daily.sunrise || []).forEach(function (r, i) {
    sun.push([unix(r, off), 'Sunrise']);
    if (w.daily.sunset && w.daily.sunset[i]) sun.push([unix(w.daily.sunset[i], off), 'Sunset']);
  });
  msg.SUN = pills.encode(sun.filter(function (e) { return e[0] > now; }));
}

var reports = {}; // the trips' airports asked about: { KBOI: its periods (taf.js timeline) }

// The trips in the events on the card (none if it isn't shown), and their forecasts as the watch takes them.
function planned() {
  var s = config.load();
  return s.layout.card === 'event' || s.layout.card === 'auto' ? trips.list(sources.list(), s.airport, Date.now() / 1000) : [];
}
function tripsText() { return pills.encode(trips.lines(trips.forecasts(planned(), reports, Date.now() / 1000))); }
function unasked() { return trips.ids(planned()).some(function (id) { return !reports[id]; }); }

// The METARs and TAFs of the trips' airports, into `reports`, then done(). Only the codes are sent.
function tripReports(done, nudge) {
  var ids = trips.ids(planned()), url = 'https://aviationweather.gov/api/data/';
  if (!ids.length) { reports = {}; done(); return; }
  answer('trip-metar', url + 'metar?ids=' + ids + '&format=json', function (metars) {
    answer('trip-taf', url + 'taf?ids=' + ids + '&format=json', function (tafs) {
      var of = function (list, id) { return (list || []).filter(function (r) { return r.icaoId === id; })[0]; };
      reports = {};
      ids.forEach(function (id) { reports[id] = taf.timeline(of(metars, id), of(tafs, id)); });
      done();
    }, nudge ? FORECAST_FOR : 0);
  }, nudge ? REPORTS_FOR : 0);
}

// The airport's report with its TAF trend (null: none) and, if asked for, its runways' ends and the crosswinds to
// come on them, then done(report).
function airportReport(id, across, done, nudge) {
  if (!id) { done(null); return; }
  var url = function (kind) { return 'https://aviationweather.gov/api/data/' + kind + '?ids=' + id + '&format=json'; };
  answer('metar', url('metar'), function (list) {
    var r = list && list[0] ? pills.parseMetar(list[0]) : null;
    if (!r) { done(null); return; }
    answer('taf', url('taf'), function (tafs) {
      if (tafs && tafs[0]) {
        var now = Date.now() / 1000, periods = tafs[0].fcsts || [];
        r.trend = pills.trend(periods, r.category, now);
        r.tape = pills.tape(periods, r.category, now, tafs[0].validTimeTo, r.observed + 3600);
      }
      if (!across) { done(r); return; }
      answer('airport', url('airport'), function (airports) {
        r.ends = runways.ends(airports && airports[0]);
        r.crosswinds = runways.timeline(r.ends, list[0], tafs && tafs[0]);
        done(r);
      }, RUNWAYS_FOR);
    }, nudge ? FORECAST_FOR : 0);
  }, nudge ? REPORTS_FOR : 0);
}

// The phone's position; if it won't give one, the last it gave, else the airport's.
function position(report, done) {
  var fallback = function () {
    again.miss();
    var last = config.lastPosition();
    if (last) done(last.lat, last.lon);
    else if (report && typeof report.lat === 'number') done(report.lat, report.lon);
    else done(null, null);
  };
  navigator.geolocation.getCurrentPosition(function (p) {
    config.savePosition(p.coords.latitude, p.coords.longitude);
    done(p.coords.latitude, p.coords.longitude);
  }, fallback, { timeout: 15000, maximumAge: 30 * 60 * 1000 });
}

// The SDK emulator reports a "qemu_platform_…" model: it shows the sample data until settings are saved.
function emulator() {
  var w = Pebble.getActiveWatchInfo && Pebble.getActiveWatchInfo();
  return !!(w && /^qemu/.test(w.model || ''));
}

function sampleData(s) { return s.demo || (!s.saved && emulator()); }

var usedFahrenheit = null; // the unit of the last forecast asked for, to refetch if the watch's setting changes
var refreshes = 0;

function refresh(nudge) {
  again.begin();
  var s = config.load();
  if (sampleData(s)) { send(demo.message(Date.now() / 1000)); return; }
  // The watch's own unit setting (preferences/units) wins over the settings page's.
  var f = sources.fahrenheit();
  s.fahrenheit = f === null ? s.fahrenheit : f;
  usedFahrenheit = s.fahrenheit;
  var msg = {}, run = ++refreshes, waiting = 2; // the pills and the trips
  // Events and the phone's battery are read when sending: the sources may answer while this fetches.
  var done = function () {
    if (--waiting) return;
    if (run !== refreshes) return; // a newer refresh (a new unit, say) is under way: its result wins
    msg.EVENTS = sources.eventsText(Date.now() / 1000) || '';
    msg.TRIPS = tripsText();
    msg.ICONS = sources.icons();
    msg.PHONE = sources.phoneBattery();
    send(msg);
    again.end(refresh);
    if (unasked()) refresh(); // the calendar changed meanwhile
  };
  tripReports(done, nudge);
  // Fetch only what some spot shows (catalog.js `needs`).
  var need = catalog.needs(s.layout, s.otherwise);
  var airport = need.airport ? s.airport : '';
  var forecast = need.forecast;
  airportReport(airport, need.runways, function (r) {
    if (airport) {
      msg.WX = pills.encode(pills.airport(r, s.airport));
      msg.WX2 = pills.encode(pills.airportMore(r, s.airport));
      msg.WIND = pills.encode(pills.wind(r));
      msg.WIND2 = pills.encode(pills.windMore(r));
      if (r && r.ends) {
        msg.RWY = pills.encode(pills.runway(r, r.ends, r.crosswinds, s.limit, Date.now() / 1000));
        msg.RWY2 = pills.encode(pills.runwayMore(r, r.ends));
      }
      msg.TAPE = r && r.tape ? pills.encode(r.tape) : ''; // none: the airport has no TAF ("NO TAF")
    }
    if (!forecast) { done(); return; }
    position(r, function (lat, lon) {
      if (lat === null) { done(); return; }
      answer('weather', weatherURL(lat, lon, s.fahrenheit), function (w) {
        if (w && w.current) weatherPills(w, msg, s);
        done();
      }, nudge ? WEATHER_FOR : 0);
    });
  }, nudge);
}

// Plugin sources push updates whenever they change: events and the phone's battery go straight to the
// watch; a new unit setting means fetching the forecast again.
function sourceChanged(what) {
  if (sampleData(config.load())) return;
  if (what === 'units') {
    if (usedFahrenheit !== null && sources.fahrenheit() !== usedFahrenheit) refresh();
    return;
  }
  if (what === 'events' && unasked()) refresh();
  send({ EVENTS: sources.eventsText(Date.now() / 1000) || '', TRIPS: tripsText(), ICONS: sources.icons(), PHONE: sources.phoneBattery() },
    true);
}

// Those complications, if a spot shows them; their changes go to the watch by themselves.
var repick;
function followPicks() {
  picks.follow(wanted(config.load()), function () {
    clearTimeout(repick);
    repick = setTimeout(function () { send({}, true); }, TOGETHER_MS);
  });
}

Pebble.addEventListener('ready', function () {
  if (!sources.subscribe(sourceChanged)) console.log('Pilot Briefing GMT: no plugin sources (Pebble app before 2.0, or the emulator)');
  followPicks();
  refresh();
});
Pebble.addEventListener('appmessage', function (e) { if (e.payload && e.payload.REFRESH) refresh(e.payload.REFRESH === 2); });
Pebble.addEventListener('showConfiguration', function () { Pebble.openURL(config.pageURL(picks.denied())); });
Pebble.addEventListener('webviewclosed', function (e) { if (config.save(e && e.response)) { followPicks(); refresh(); } });
