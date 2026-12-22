// Data from the Pebble app's built-in plugin sources (Pebble mobile app 2.0 and later, manifest version 2):
// Pebble.subscribeToSource({ category, item, properties, limit, onData, onError }), where onData gets
// { instances: [{ instanceId, properties: { <name>: { <shape>: … } } }] }
// (developer.repebble.com/guides/communication/using-pebblekit-js "Plugins", /guides/plugins/preview).
//   calendar/event       the card's events (needs the Calendar permission; the next 10 by default)
//   phone/phone_state    battery_level, for the low-phone-battery icon (steps of 5 % on iOS); wifi and
//                        mobile_data, for the offline icon
//   notifications/notification   what's in the phone's notification shade, for the notifications icon's
//                        count (needs the Notifications permission)
//   music/track          playing, for the music icon (needs the ReadMusic permission)
//   preferences/units    the user's temperature unit ("°C" / "°F"), no permission
// Property shapes as the SDK emulator's model of the Pebble app serves them (pypkjs/plugins/builtin.py):
//   calendar/event     name {shortText}, starts_at and ends_at {timestamp: {value: epoch s}},
//                      all_day {boolean: {value}}
//   phone/phone_state  battery_level {numericValue: {value: 0–100, unit: "%"}}, wifi and mobile_data {boolean}
//   music/track        playing {boolean}
//   preferences/units  temperature {shortText: {text: "°C"}}
// Older Pebble apps don't have subscribeToSource (the SDK 4.44 emulator does): then nothing here runs and the
// event pill and card stay hidden.
var pills = require('./pills');

var PHONE_LOW = 20;     // percent: the low-phone-battery icon from here
var EVENT_TITLE = 36;   // characters kept per title: the watch cuts it to fit ("…"); values must fit 255 bytes

var state = { events: null, phoneBattery: null, offline: false, notifications: 0, playing: false, fahrenheit: null };

function text(p) { return p && (p.shortText || p.longText) ? (p.shortText || p.longText).text : null; }
function number(p) { return p && p.numericValue ? p.numericValue.value : null; }
function time(p) { return p && p.timestamp ? p.timestamp.value : null; }
function flag(p) { return !!(p && p.boolean && p.boolean.value); }
function known(p) { return !!(p && p.boolean); }

// calendar/event instances → [start, title, end]: timed events still to come, soonest first.
function events(instances, now) {
  var out = [];
  (instances || []).forEach(function (inst) {
    var p = inst.properties || {}, start = time(p.starts_at);
    if (flag(p.all_day) || !start || start <= now) return; // all-day: no time to count down to
    out.push([start, String(text(p.name) || 'Event').replace(/[\t\n]/g, ' ').substring(0, EVENT_TITLE),
      time(p.ends_at) || start]);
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
    category: 'phone', item: 'phone_state', properties: ['battery_level', 'wifi', 'mobile_data'],
    onData: function (env) {
      var p = (env && env.instances && env.instances[0] || {}).properties || {};
      var b = number(p.battery_level);
      if (typeof b === 'number') state.phoneBattery = b;
      // Offline only when the phone says so for both: a missing reading isn't a dropped connection.
      state.offline = known(p.wifi) && known(p.mobile_data) && !flag(p.wifi) && !flag(p.mobile_data);
      onChange('icons');
    },
    onError: onError('phone')
  });
  Pebble.subscribeToSource({
    category: 'notifications', item: 'notification', properties: ['app'],
    onData: function (env) { state.notifications = (env && env.instances || []).length; onChange('icons'); },
    onError: onError('notifications')
  });
  Pebble.subscribeToSource({
    category: 'music', item: 'track', properties: ['playing'],
    onData: function (env) {
      var i = env && env.instances && env.instances[0];
      state.playing = flag(i && (i.properties || {}).playing);
      onChange('icons');
    },
    onError: onError('music')
  });
  Pebble.subscribeToSource({
    category: 'calendar', item: 'event', properties: ['name', 'starts_at', 'ends_at', 'all_day'],
    onData: function (env) { state.events = events(env && env.instances, Date.now() / 1000); onChange('events'); },
    onError: onError('calendar')
  });
  return true;
}

// For the watch: null while a source hasn't answered, so the caller keeps its fallback.
function eventsText(now) {
  return state.events ? pills.encode(state.events.filter(function (e) { return e[0] > now; })) : null;
}
// The events [start, title, end], for the trips; null while the source hasn't answered.
function list() { return state.events; }
// The phone's status icons, as the watch reads them (README.md `ICONS`): "phone_low,notifications:3,music".
function icons() {
  var out = [];
  if (state.phoneBattery !== null && state.phoneBattery <= PHONE_LOW) out.push('phone_low');
  if (state.notifications) out.push('notifications:' + state.notifications);
  if (state.offline) out.push('offline');
  if (state.playing) out.push('music');
  return out.join(',');
}
function fahrenheit() { return state.fahrenheit; }
// The phone's battery as the watch wants it: "64", or "" before the source has answered.
function phoneBattery() { return state.phoneBattery === null ? '' : String(Math.round(state.phoneBattery)); }

module.exports = { subscribe: subscribe, eventsText: eventsText, list: list, icons: icons, fahrenheit: fahrenheit,
  phoneBattery: phoneBattery,
  events: events };
