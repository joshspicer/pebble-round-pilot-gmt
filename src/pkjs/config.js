// Settings (localStorage on the phone) and the settings page the Pebble app opens for the face.
// The page is a data: URL (no hosting needed); it returns its values through pebblejs://close#<json>, the
// PebbleKit JS configuration flow (developer.repebble.com guides: app configuration).
var KEY = 'pilot-briefing-gmt-settings';
// The complications, in the face's SHOW bits (draw.h); the hands and the GMT ring always show.
var PARTS = [['date', 'Date (sunrise and sunset on a flick)'], ['airport', 'Airport weather'], ['rain', 'Rain'],
  ['temp', 'Temperature'], ['card', 'Next event'], ['icons', 'Status icons']];
var DEFAULTS = { airport: 'KPAE', fahrenheit: true, seconds: true, flick: true, demo: false,
  date: true, airport_on: true, rain: true, temp: true, card: true, icons: true };

function key(part) { return part === 'airport' ? 'airport_on' : part; }

// The SHOW bitmask for the watch.
function show(s) {
  return PARTS.reduce(function (bits, p, i) { return bits | (s[key(p[0])] ? 1 << i : 0); }, 0);
}

function load() {
  var s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
  for (var k in DEFAULTS) if (s[k] === undefined) s[k] = DEFAULTS[k];
  return s;
}

// ICAO identifiers are 4 letters or digits; a 3-letter US one gets the K (AviationWeather.normalized).
function normalized(airport) {
  var id = String(airport || '').trim().toUpperCase();
  if (!/^[A-Z0-9]*$/.test(id)) return '';
  if (/^[A-Z]{3}$/.test(id)) id = 'K' + id;
  return id.length === 4 ? id : '';
}

function save(response) {
  if (!response) return false;
  var v;
  try { v = JSON.parse(decodeURIComponent(response)); } catch (e) { return false; }
  var s = load();
  s.airport = normalized(v.airport);
  s.fahrenheit = !!v.fahrenheit;
  s.seconds = !!v.seconds;
  s.flick = !!v.flick;
  s.demo = !!v.demo;
  PARTS.forEach(function (p) { s[key(p[0])] = !!v[key(p[0])]; });
  s.saved = true;
  localStorage.setItem(KEY, JSON.stringify(s));
  return true;
}

function pageURL() {
  var s = load();
  var check = function (name, label) {
    return '<label><input type="checkbox" id="' + name + '"' + (s[name] ? ' checked' : '') + '> ' + label + '</label>';
  };
  var html = '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width">' +
    // The Pebble app shows the page on its own (sometimes dark) background, so the page sets every colour
    // itself, following the phone's light or dark mode.
    '<meta name="color-scheme" content="light dark">' +
    '<style>:root{color-scheme:light dark;--bg:#fff;--fg:#111;--muted:#666;--field:#f2f2f2}' +
    '@media (prefers-color-scheme:dark){:root{--bg:#000;--fg:#f2f2f2;--muted:#999;--field:#1c1c1e}}' +
    'body{font:17px -apple-system,sans-serif;padding:16px;background:var(--bg);color:var(--fg)}' +
    'h4{color:var(--muted);margin:24px 0 0}label{display:block;margin:14px 0}' +
    'input[type=text]{font-size:17px;width:6em;text-transform:uppercase;background:var(--field);color:var(--fg);' +
    'border:1px solid var(--muted);border-radius:6px;padding:4px 8px}' +
    'button{font-size:17px;padding:8px 20px;background:var(--field);color:var(--fg);border:1px solid var(--muted);' +
    'border-radius:8px}</style>' +
    '</head><body><h3>Pilot Briefing GMT</h3>' +
    '<label>Airport (ICAO, blank for none) <input type="text" id="airport" value="' + (s.airport || '') + '"></label>' +
    check('fahrenheit', 'Fahrenheit (if the watch\'s unit setting isn\'t available)') + check('seconds', 'Second hand (uses more battery)') +
    check('flick', 'More Info on a wrist flick') +
    '<h4>Show</h4>' + PARTS.map(function (p) { return check(key(p[0]), p[1]); }).join('') +
    '<h4>Other</h4>' + check('demo', 'Sample data (for screenshots)') +
    '<button onclick="var v={airport:airport.value};' +
    'document.querySelectorAll(\'input[type=checkbox]\').forEach(function(c){v[c.id]=c.checked});' +
    'location.href=\'pebblejs://close#\'+encodeURIComponent(JSON.stringify(v))">Save</button>' +
    '</body></html>';
  return 'data:text/html,' + encodeURIComponent(html);
}

function lastPosition() {
  try { return JSON.parse(localStorage.getItem(KEY + '-pos')); } catch (e) { return null; }
}

function savePosition(lat, lon) { localStorage.setItem(KEY + '-pos', JSON.stringify({ lat: lat, lon: lon })); }

module.exports = { load: load, save: save, pageURL: pageURL, normalized: normalized, show: show,
  lastPosition: lastPosition, savePosition: savePosition };
