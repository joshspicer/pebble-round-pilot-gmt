// Data from the Pebble app's built-in plugin sources (Pebble mobile app 2.0 and later, manifest version 2):
// Pebble.subscribeToSource({ category, item, properties, limit, onData, onError }), where onData gets
// { instances: [{ instanceId, properties: { <name>: { <shape>: … } } }] }
// (developer.repebble.com/guides/communication/using-pebblekit-js "Plugins", /guides/plugins/preview).
//   calendar/event       the card's events (needs the Calendar permission; the next 10 by default)
//   phone/phone_state    battery_level, for the low-phone-battery icon (steps of 5 % on iOS)
//   preferences/units    the user's temperature unit ("°C" / "°F"), no permission
// Property shapes as the SDK emulator's model of the Pebble app serves them (pypkjs/plugins/builtin.py):
//   calendar/event     name {shortText}, starts_at {timestamp: {value: epoch s}}, all_day {boolean: {value}}
//   phone/phone_state  battery_level {numericValue: {value: 0–100, unit: "%"}}
//   preferences/units  temperature {shortText: {text: "°C"}}
// Older Pebble apps don't have subscribeToSource (the SDK 4.44 emulator does): then nothing here runs and the face
// shows sunrise and sunset on its card, as before.
var pills = require('./pills');

var PHONE_LOW = 20;     // percent: the low-phone-battery icon from here
var EVENT_TITLE = 36;   // characters kept per title: the watch cuts it to fit ("…"); values must fit 255 bytes

var state = { events: null, phoneBattery: null, fahrenheit: null };

function text(p) { return p && (p.shortText || p.longText) ? (p.shortText || p.longText).text : null; }
function number(p) { return p && p.numericValue ? p.numericValue.value : null; }
function time(p) { return p && p.timestamp ? p.timestamp.value : null; }
function flag(p) { return !!(p && p.boolean && p.boolean.value); }

// calendar/event instances → [start, title]: timed events still to come, soonest first.
function events(instances, now) {
  var out = [];
  (instances || []).forEach(function (inst) {
    var p = inst.properties || {}, start = time(p.starts_at);
    if (flag(p.all_day) || !start || start <= now) return; // all-day: no time to count down to
    out.push([start, String(text(p.name) || 'Event').replace(/[\t\n]/g, ' ').substring(0, EVENT_TITLE)]);
  });
  out.sort(function (a, b) { return a[0] - b[0]; });
  return out;
}

function subscribe(onChange) {
  if (typeof Pebble === 'undefined' || typeof Pebble.subscribeToSource !== 'function') return false;
  var onError = function (what) {
    return function (e) { console.log('Pilot Briefing GMT: ' + what + ': ' + (e && (e.code + ' ' + e.message))); };
  };
  Pebble.subscribeToSource({
    category: 'preferences', item: 'units', properties: ['temperature'],
    onData: function (env) {
      var i = env && env.instances && env.instances[0];
      var t = i && text((i.properties || {}).temperature);
      if (typeof t === 'string') { state.fahrenheit = t.indexOf('F') >= 0; onChange('units'); }
    },
    onError: onError('units')
  });
  Pebble.subscribeToSource({
    category: 'phone', item: 'phone_state', properties: ['battery_level'],
    onData: function (env) {
      var i = env && env.instances && env.instances[0];
      var b = i && number((i.properties || {}).battery_level);
      if (typeof b === 'number') { state.phoneBattery = b; onChange('icons'); }
    },
    onError: onError('phone')
  });
  Pebble.subscribeToSource({
    category: 'calendar', item: 'event', properties: ['name', 'starts_at', 'all_day'],
    onData: function (env) { state.events = events(env && env.instances, Date.now() / 1000); onChange('events'); },
    onError: onError('calendar')
  });
  return true;
}

// For the watch: null while a source hasn't answered, so the caller keeps its fallback.
function eventsText(now) {
  return state.events ? pills.encode(state.events.filter(function (e) { return e[0] > now; })) : null;
}
function icons() { return state.phoneBattery !== null && state.phoneBattery <= PHONE_LOW ? 'phone_low' : ''; }
function fahrenheit() { return state.fahrenheit; }
// The phone's battery as the watch wants it: "64", or "" before the source has answered.
function phoneBattery() { return state.phoneBattery === null ? '' : String(Math.round(state.phoneBattery)); }

module.exports = { subscribe: subscribe, eventsText: eventsText, icons: icons, fahrenheit: fahrenheit,
  phoneBattery: phoneBattery,
  events: events };
