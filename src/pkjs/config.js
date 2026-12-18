// Settings (localStorage on the phone). The settings page (settings_page.js) returns them through
// pebblejs://close#<json>, the PebbleKit JS configuration flow (developer.repebble.com guides: app
// configuration).
var catalog = require('./catalog');
var page = require('./settings_page');

var KEY = 'pilot-briefing-gmt-settings';
var DEFAULTS = { airport: 'KPAE', fahrenheit: true, seconds: true, bold: false, icons: false, ring: 'gmt',
  hands: 'amber', more: 'two_flicks', hide: 'three_flicks', demo: false };
var SWITCHES = ['fahrenheit', 'seconds', 'bold', 'icons', 'demo'];
// The settings picked from a catalogue list, and where the watch's OPTIONS (src/c/draw.h) holds each one's
// index in it; the switches are bits of their own.
var CHOICES = { ring: [catalog.RINGS, 3], more: [catalog.GESTURES, 5], hide: [catalog.GESTURES, 7],
  hands: [catalog.HANDS, 9] };
var OPT = { seconds: 1, bold: 2, icons: 4 };

function index(list, id) { return list.map(function (r) { return r.id; }).indexOf(id); }

// Anything unknown goes back to its default, and one gesture does one thing.
function checked(s) {
  for (var k in DEFAULTS) if (s[k] === undefined) s[k] = DEFAULTS[k];
  for (var c in CHOICES) if (index(CHOICES[c][0], s[c]) < 0) s[c] = DEFAULTS[c];
  if (s.hide === s.more && s.hide !== 'off') s.hide = 'off';
  s.layout = catalog.normalized(s.layout);
  return s;
}

function load() {
  var s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
  return checked(s);
}

// ICAO identifiers are 4 letters or digits; a 3-letter US one gets the K.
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
  var s = { airport: normalized(v.airport), layout: v.layout || {} };
  SWITCHES.forEach(function (k) { s[k] = !!v[k]; });
  for (var c in CHOICES) s[c] = v[c];
  s = checked(s);
  s.saved = true;
  localStorage.setItem(KEY, JSON.stringify(s));
  return true;
}

// The watch's OPTIONS bitmask.
function options(s) {
  var bits = 0;
  for (var k in OPT) if (s[k]) bits |= OPT[k];
  for (var c in CHOICES) bits |= Math.max(0, index(CHOICES[c][0], s[c])) << CHOICES[c][1];
  return bits;
}

function pageURL() { return page.url(load(), catalog); }

function lastPosition() {
  try { return JSON.parse(localStorage.getItem(KEY + '-pos')); } catch (e) { return null; }
}

function savePosition(lat, lon) { localStorage.setItem(KEY + '-pos', JSON.stringify({ lat: lat, lon: lon })); }

module.exports = { load: load, save: save, options: options, pageURL: pageURL, normalized: normalized,
  lastPosition: lastPosition, savePosition: savePosition };
