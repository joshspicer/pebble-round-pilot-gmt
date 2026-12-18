// Settings (localStorage on the phone). The settings page (settings_page.js) returns them through
// pebblejs://close#<json>, the PebbleKit JS configuration flow (developer.repebble.com guides: app
// configuration).
var catalog = require('./catalog');
var page = require('./settings_page');

var KEY = 'pilot-briefing-gmt-settings';
var DEFAULTS = { airport: 'KPAE', fahrenheit: true, seconds: true, tap: true, icons: true, demo: false };
var OPT = { seconds: 1, tap: 2, icons: 4 }; // the watch's OPT_ bits (src/c/draw.h)

// Before spots, each complication had an on/off switch in its fixed place (1.2.0): carry those over.
// Up to 1.3.0 More Info came on a wrist flick (`flick`); it's a tap now.
function migrated(s) {
  if ('flick' in s) { s.tap = s.flick; delete s.flick; }
  if (s.layout) return s;
  var old = { top: 'date', wide: 'airport_on', left: 'rain', right: 'temp', card: 'card' };
  var layout = {};
  catalog.SPOTS.forEach(function (spot) {
    var on = s[old[spot.id]];
    layout[spot.id] = on === false ? '' : catalog.DEFAULT_LAYOUT[spot.id];
    delete s[old[spot.id]];
  });
  s.layout = layout;
  return s;
}

function load() {
  var s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
  s = migrated(s);
  for (var k in DEFAULTS) if (s[k] === undefined) s[k] = DEFAULTS[k];
  s.layout = catalog.normalized(s.layout);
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
  ['fahrenheit', 'seconds', 'tap', 'icons', 'demo'].forEach(function (k) { s[k] = !!v[k]; });
  s.layout = catalog.normalized(v.layout || {});
  s.saved = true;
  localStorage.setItem(KEY, JSON.stringify(s));
  return true;
}

// The watch's OPTIONS bitmask.
function options(s) {
  var bits = 0;
  for (var k in OPT) if (s[k]) bits |= OPT[k];
  return bits;
}

function pageURL() { return page.url(load(), catalog); }

function lastPosition() {
  try { return JSON.parse(localStorage.getItem(KEY + '-pos')); } catch (e) { return null; }
}

function savePosition(lat, lon) { localStorage.setItem(KEY + '-pos', JSON.stringify({ lat: lat, lon: lon })); }

module.exports = { load: load, save: save, options: options, pageURL: pageURL, normalized: normalized,
  lastPosition: lastPosition, savePosition: savePosition };
