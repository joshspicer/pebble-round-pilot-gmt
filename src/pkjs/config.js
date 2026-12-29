// Settings (localStorage on the phone). The settings page (settings_page.js) returns them through
// pebblejs://close#<json>, the PebbleKit JS configuration flow (developer.repebble.com guides: app
// configuration).
var catalog = require('./catalog');
var page = require('./settings_page');
var taf = require('./taf');
var zones = require('./zones');

var KEY = 'pilot-briefing-gmt-settings';
var DEFAULTS = { airport: 'KPAE', limit: 0, fahrenheit: true, seconds: true, bold: false, icons: false, ring: 'gmt',
  time: 'analog', hands: 'amber', zone: 'UTC', more: 'two_flicks', hide: 'three_flicks', otherwise: 'date', near: 3, ahead: 18, demo: false };
var SWITCHES = ['fahrenheit', 'seconds', 'bold', 'icons', 'demo'];
// The settings picked from a catalogue list, and where the watch's OPTIONS (src/c/draw.h) holds each one's
// index in it; the switches are bits of their own.
var CHOICES = { ring: [catalog.RINGS, 3], more: [catalog.GESTURES, 5], hide: [catalog.GESTURES, 7],
  hands: [catalog.HANDS, 9], time: [catalog.TIMES, 11], ahead: [catalog.AHEAD, 12] };
var OPT = { seconds: 1, bold: 2, icons: 4 };

function index(list, id) { return list.map(function (r) { return r.id; }).indexOf(id); }

// Anything unknown goes back to its default, and one gesture does one thing.
function checked(s) {
  for (var k in DEFAULTS) if (s[k] === undefined) s[k] = DEFAULTS[k];
  for (var c in CHOICES) if (index(CHOICES[c][0], s[c]) < 0) s[c] = DEFAULTS[c];
  // A city needs its clock changes, which come with it from the settings page (zones.js).
  if (index(catalog.ZONES, s.zone) < 0 || !zones.valid(s.zoneChanges)) s.zone = DEFAULTS.zone;
  if (s.zone === DEFAULTS.zone) s.zoneChanges = [];
  if (index(catalog.LIMITS, s.limit) < 0) s.limit = DEFAULTS.limit;
  if (index(catalog.OTHERWISE, s.otherwise) < 0) s.otherwise = DEFAULTS.otherwise;
  if (index(catalog.NEAR, s.near) < 0) s.near = DEFAULTS.near;
  if (s.hide === s.more && s.hide !== 'off') s.hide = 'off';
  s.layout = catalog.normalized(s.layout);
  return s;
}

function load() {
  var s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
  return checked(s);
}

function save(response) {
  if (!response) return false;
  var v;
  try { v = JSON.parse(decodeURIComponent(response)); } catch (e) { return false; }
  var s = { airport: taf.airport(v.airport), limit: Number(v.limit), layout: v.layout || {}, zone: v.zone, zoneChanges: v.zoneChanges,
    otherwise: v.otherwise, near: Number(v.near) };
  SWITCHES.forEach(function (k) { s[k] = !!v[k]; });
  for (var c in CHOICES) s[c] = v[c];
  s.ahead = Number(v.ahead);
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

// The blue hand's zone for the watch (TZ2).
function zoneText(s, now) { return zones.text(catalog.ZONES[index(catalog.ZONES, s.zone)], s.zoneChanges, now); }

// `denied`: the names of the wearer's complications the face may not read, which the page says.
function pageURL(denied) { return page.url(load(), catalog, denied); }

function lastPosition() {
  try { return JSON.parse(localStorage.getItem(KEY + '-pos')); } catch (e) { return null; }
}

function savePosition(lat, lon) { localStorage.setItem(KEY + '-pos', JSON.stringify({ lat: lat, lon: lon })); }

module.exports = { load: load, save: save, options: options, zoneText: zoneText, pageURL: pageURL,
  lastPosition: lastPosition, savePosition: savePosition };
