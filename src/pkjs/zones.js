// The zone the blue hand shows: UTC, or a city's (catalog.js ZONES), with its clock changes. The settings page works
// those out when it's saved, since its web view knows the time zones (Intl) and PebbleKit JS may not.

// Runs in the page: the offsets of zone `id`, seconds east of UTC, as [from (unix), offset]: the one at `from`,
// then each change until `to`. No zone changes its clocks and back within a week.
function zoneChanges(id, from, to) {
  var WEEK = 7 * 86400, format = new Intl.DateTimeFormat('en-US', { timeZone: id, hourCycle: 'h23', year: 'numeric',
    month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  function offset(t) {
    var p = {};
    format.formatToParts(new Date(t * 1000)).forEach(function (part) { p[part.type] = +part.value; });
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / 1000 - t;
  }
  var out = [[from, offset(from)]];
  for (var t = from; t < to; t += WEEK) {
    var was = out[out.length - 1][1], lo = t, hi = t + WEEK, now = offset(hi);
    if (now === was) continue;
    while (hi - lo > 1) {
      var mid = Math.floor((lo + hi) / 2);
      if (offset(mid) === was) lo = mid; else hi = mid;
    }
    out.push([hi, now]);
  }
  return out;
}

// For the watch (README.md `TZ2`): the zone's name and offset at `now`, and its next change; '' for UTC.
function text(zone, changes, now) {
  if (!changes.length) return '';
  var i = 0;
  while (i + 1 < changes.length && changes[i + 1][0] <= now) i++;
  var next = changes[i + 1] || [0, 0];
  return [zone.label, changes[i][1], next[0], next[1]].join('\t');
}

// Whether `changes` came from zoneChanges.
function valid(changes) {
  return Array.isArray(changes) && changes.length > 0 && changes.every(function (c) {
    return Array.isArray(c) && c.length === 2 && c.every(function (n) { return typeof n === 'number' && isFinite(n); });
  });
}

module.exports = { zoneChanges: zoneChanges, text: text, valid: valid };
