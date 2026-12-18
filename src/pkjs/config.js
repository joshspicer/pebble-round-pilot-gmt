// Settings (localStorage on the phone). The settings page (settings_page.js) returns them through
// pebblejs://close#<json>, the PebbleKit JS configuration flow (developer.repebble.com guides: app
// configuration).
var catalog = require('./catalog');
var page = require('./settings_page');

var KEY = 'pilot-briefing-gmt-settings';
var DEFAULTS = { airport: 'KPAE', fahrenheit: true, seconds: true, icons: false, ring: 'gmt', hands: 'amber', bold: false, more: 'swipe',
  hide: 'double_tap', demo: false };
var OPT = { seconds: 1, bold: 2, icons: 4 };
// The watch's OPT_ bits (src/c/draw.h); the ring's style and each action's gesture go in as their index in
// the catalog's lists, at OPT_RING_SHIFT and the actions' shifts.
var RING_SHIFT = 3, HANDS_SHIFT = 11, SHIFT = { more: 5, hide: 8 };

// Before spots (1.2.0), each complication had an on/off switch in a fixed place, all on unless turned off:
// settings saved then carry over as that layout. Up to 1.3.0 More Info came on a wrist flick (`flick`), up
// to 1.11.0 on a tap (`tap`), which a swipe takes over now.
var OLD = { top: ['date', 'date'], wide: ['airport_on', 'airport'], left: ['rain', 'rain'], right: ['temp', 'temp'],
  card: ['card', 'event'] };

function migrated(s) {
  if ('flick' in s) { s.tap = s.flick; delete s.flick; }
  if ('tap' in s) { s.more = s.tap ? 'swipe' : 'off'; delete s.tap; }
  if ('gmtHour' in s) { s.ring = s.gmtHour ? 'gmt_hour' : 'gmt'; delete s.gmtHour; } // 1.6.0's switch
  if (s.layout || !s.saved) return s;
  s.layout = {};
  catalog.SPOTS.forEach(function (spot) {
    var key = OLD[spot.id][0];
    s.layout[spot.id] = s[key] === false ? '' : OLD[spot.id][1];
    delete s[key];
  });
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
  ['fahrenheit', 'seconds', 'bold', 'icons', 'demo'].forEach(function (k) { s[k] = !!v[k]; });
  s.hands = index(catalog.HANDS, v.hands) >= 0 ? v.hands : DEFAULTS.hands;
  s.layout = catalog.normalized(v.layout || {});
  s.ring = index(catalog.RINGS, v.ring) >= 0 ? v.ring : DEFAULTS.ring;
  catalog.ACTIONS.forEach(function (a) {
    s[a.id] = index(catalog.GESTURES, v[a.id]) >= 0 ? v[a.id] : DEFAULTS[a.id];
  });
  if (s.hide === s.more) s.hide = 'off'; // one gesture, one action
  s.saved = true;
  localStorage.setItem(KEY, JSON.stringify(s));
  return true;
}

function index(list, id) { return list.map(function (r) { return r.id; }).indexOf(id); }

// The watch's OPTIONS bitmask.
function options(s) {
  var bits = 0;
  for (var k in OPT) if (s[k]) bits |= OPT[k];
  bits |= Math.max(0, index(catalog.RINGS, s.ring)) << RING_SHIFT;
  bits |= Math.max(0, index(catalog.HANDS, s.hands)) << HANDS_SHIFT;
  for (var a in SHIFT) bits |= Math.max(0, index(catalog.GESTURES, s[a])) << SHIFT[a];
  return bits;
}

function pageURL() { return page.url(load(), catalog); }

function lastPosition() {
  try { return JSON.parse(localStorage.getItem(KEY + '-pos')); } catch (e) { return null; }
}

function savePosition(lat, lon) { localStorage.setItem(KEY + '-pos', JSON.stringify({ lat: lat, lon: lon })); }

module.exports = { load: load, save: save, options: options, pageURL: pageURL, normalized: normalized,
  lastPosition: lastPosition, savePosition: savePosition };
