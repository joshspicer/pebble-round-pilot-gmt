// Phone side of Pilot Briefing GMT (PebbleKit JS): fetches the local weather (Open-Meteo, no key) and an
// airport's METAR and TAF (aviationweather.gov Data API, no key), turns them into the face's pill
// schedules (pills.js) and sends them. Sent on start and whenever the face asks (REFRESH: every 30
// minutes, with More Info, on reconnect). README.md lists every message key.
var pills = require('./pills');
var config = require('./config');
var demo = require('./demo');
var sources = require('./sources');
var catalog = require('./catalog');

var KEPT_FOR = 24 * 3600; // a kept answer stands in this long

function get(url, done) {
  var x = new XMLHttpRequest();
  x.open('GET', url, true);
  x.timeout = 20000;
  x.onload = function () { done(x.status === 200 ? x.responseText : null); };
  x.onerror = x.ontimeout = function () { done(null); };
  x.send();
}

function parse(text) {
  try { return text ? JSON.parse(text) : null; } catch (e) { return null; }
}

// `url`'s answer, kept in localStorage under `name`; when one doesn't come (no signal, a server down) the
// last kept for the same URL stands in for a day, so the pills keep what they had rather than going blank.
// A kept METAR still shows its age, and reads "KPAE -" once old (pills.js REPORT_MAX_AGE).
function answer(name, url, done) {
  get(url, function (text) {
    var body = parse(text), now = Date.now() / 1000;
    if (body) {
      localStorage.setItem(name, JSON.stringify({ url: url, at: now, text: text }));
      done(body);
      return;
    }
    var kept = parse(localStorage.getItem(name));
    done(kept && kept.url === url && now - kept.at < KEPT_FOR ? parse(kept.text) : null);
  });
}

// Every key, so an emptied pill clears what the watch stored; `only` sends just the keys msg has (the
// watch keeps each key on its own), for a calendar or battery update between refreshes.
function send(msg, only) {
  var keys = ['WX', 'WX2', 'RAIN', 'RAIN2', 'TEMP', 'TEMP2', 'EVENTS', 'SUN', 'TZ2', 'ICONS', 'PHONE', 'WIND', 'WIND2', 'TAPE'];
  var out = {};
  keys.forEach(function (k) { if (!only || msg[k] !== undefined) out[k] = msg[k] === undefined ? '' : msg[k]; });
  var s = config.load();
  out.LAYOUT = catalog.layoutText(s.layout);
  out.OPTIONS = config.options(s);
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

// The airport's report with its TAF trend (null: none), then done(report).
function airportReport(id, done) {
  if (!id) { done(null); return; }
  answer('metar', 'https://aviationweather.gov/api/data/metar?ids=' + id + '&format=json', function (list) {
    var r = list && list[0] ? pills.parseMetar(list[0]) : null;
    if (!r) { done(null); return; }
    answer('taf', 'https://aviationweather.gov/api/data/taf?ids=' + id + '&format=json', function (taf) {
      if (taf && taf[0]) {
        var now = Date.now() / 1000, periods = taf[0].fcsts || [];
        r.trend = pills.trend(periods, r.category, now);
        r.tape = pills.tape(periods, r.category, now, taf[0].validTimeTo);
      }
      done(r);
    });
  });
}

// The phone's position; if it won't give one, the last it gave, else the airport's.
function position(report, done) {
  var fallback = function () {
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

function refresh() {
  var s = config.load();
  if (sampleData(s)) { send(demo.message(Date.now() / 1000)); return; }
  // The watch's own unit setting (preferences/units) wins over the settings page's.
  var f = sources.fahrenheit();
  s.fahrenheit = f === null ? s.fahrenheit : f;
  usedFahrenheit = s.fahrenheit;
  var msg = {}, run = ++refreshes;
  // Events and the phone's battery are read when sending: the sources may answer while this fetches.
  var done = function () {
    if (run !== refreshes) return; // a newer refresh (a new unit, say) is under way: its result wins
    msg.EVENTS = sources.eventsText(Date.now() / 1000) || '';
    msg.ICONS = sources.icons();
    msg.PHONE = sources.phoneBattery();
    send(msg);
  };
  // Fetch only what some spot shows (catalog.js `needs`).
  var need = catalog.needs(s.layout);
  var airport = need.airport ? s.airport : '';
  var forecast = need.forecast;
  airportReport(airport, function (r) {
    if (airport) {
      msg.WX = pills.encode(pills.airport(r, s.airport));
      msg.WX2 = pills.encode(pills.airportMore(r, s.airport));
      msg.WIND = pills.encode(pills.wind(r));
      msg.WIND2 = pills.encode(pills.windMore(r));
      msg.TAPE = r && r.tape ? pills.encode(r.tape) : ''; // none: the airport has no TAF ("NO TAF")
    }
    if (!forecast) { done(); return; }
    position(r, function (lat, lon) {
      if (lat === null) { done(); return; }
      answer('weather', weatherURL(lat, lon, s.fahrenheit), function (w) {
        if (w && w.current) weatherPills(w, msg, s);
        done();
      });
    });
  });
}

// Plugin sources push updates whenever they change: events and the phone's battery go straight to the
// watch; a new unit setting means fetching the forecast again.
function sourceChanged(what) {
  if (sampleData(config.load())) return;
  if (what === 'units') {
    if (usedFahrenheit !== null && sources.fahrenheit() !== usedFahrenheit) refresh();
    return;
  }
  send({ EVENTS: sources.eventsText(Date.now() / 1000) || '', ICONS: sources.icons(), PHONE: sources.phoneBattery() },
    true);
}

Pebble.addEventListener('ready', function () {
  if (!sources.subscribe(sourceChanged)) console.log('Pilot Briefing GMT: no plugin sources (Pebble app before 2.0, or the emulator)');
  refresh();
});
Pebble.addEventListener('appmessage', function (e) { if (e.payload && e.payload.REFRESH) refresh(); });
Pebble.addEventListener('showConfiguration', function () { Pebble.openURL(config.pageURL()); });
Pebble.addEventListener('webviewclosed', function (e) { if (config.save(e && e.response)) refresh(); });
