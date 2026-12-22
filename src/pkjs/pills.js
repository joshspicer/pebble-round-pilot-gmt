// The face's pills as schedules: airport (METAR category, ceiling, TAF trend), wind, runway, temperature, rain.
// A schedule is [[unix seconds, text], …] in time order; the face shows the last entry whose time has come.
// Pure functions (no Pebble APIs), so tests/pills.test.js runs them in node.

var taf = require('./taf');
var runways = require('./runways');

var DA_SHOWN = 1000;       // feet above the field the density altitude must be to show (airportMore)
var REPORT_MAX_AGE = 3300; // an airport report older than this reads "KPAE -" (METARs come hourly)
var HORIZON = 6 * 3600;    // a TAF change counts if it starts within this

function pad(n, w) { var s = String(Math.abs(n)); while (s.length < w) s = '0' + s; return s; }

// Lowest BKN/OVC/OVX layer of a METAR's or TAF period's clouds.
function ceilingLayer(m) {
  var best = null;
  taf.layers(m).forEach(function (c) {
    if (['BKN', 'OVC', 'OVX'].indexOf(c.cover) >= 0 && typeof c.base === 'number' && (!best || c.base < best.base)) best = c;
  });
  return best;
}

// visib: a number, or "10+" / "6+".
function visibility(m) {
  if (typeof m.visib === 'number') return m.visib;
  var v = parseFloat(String(m.visib || '').replace('+', ''));
  return isNaN(v) ? null : v;
}

// LIFR ceiling < 500 ft or visibility < 1 SM; IFR < 1000 / < 3; MVFR ≤ 3000 / ≤ 5; else VFR.
function flightCategory(ceiling, vis) {
  var c = ceiling === null || ceiling === undefined ? Infinity : ceiling, v = vis === null ? 10 : vis;
  if (c < 500 || v < 1) return 'LIFR';
  if (c < 1000 || v < 3) return 'IFR';
  if (c <= 3000 || v <= 5) return 'MVFR';
  return 'VFR';
}

function visibilityText(miles) {
  if (miles < 0.25) return 'M1/4';
  var quarters = miles < 3 ? Math.floor(miles * 4) : Math.floor(miles) * 4;
  var whole = Math.floor(quarters / 4), part = ['', '1/4', '1/2', '3/4'][quarters % 4];
  return whole === 0 ? part : part === '' ? String(whole) : whole + ' ' + part;
}

// One aviationweather.gov /api/data/metar JSON entry → the fields the pills need.
function parseMetar(m) {
  var layer = ceilingLayer(m), vis = visibility(m);
  var ceiling = layer ? layer.base : null;
  return {
    airport: m.icaoId, observed: m.obsTime, category: m.fltCat || flightCategory(ceiling, vis),
    windDirection: typeof m.wdir === 'number' ? m.wdir : null, windSpeed: typeof m.wspd === 'number' ? m.wspd : null,
    windGust: typeof m.wgst === 'number' ? m.wgst : null, visibility: vis, ceiling: ceiling,
    ceilingCover: layer ? layer.cover : null, altimeter: m.altim, temperature: m.temp, dewpoint: m.dewp,
    elevation: typeof m.elev === 'number' ? m.elev / 0.3048 : null, lat: m.lat, lon: m.lon, trend: null
  };
}

function ceilingText(r) {
  if (r.ceiling !== null) return (r.ceilingCover === 'OVX' ? 'VV' : r.ceilingCover) + pad(Math.floor(r.ceiling / 100), 3);
  if (r.category !== 'VFR' && r.visibility !== null && r.visibility <= 5) return visibilityText(r.visibility) + 'SM';
  return '';
}

function windText(r) {
  if (r.windSpeed === null) return '';
  if (r.windSpeed === 0) return 'CALM';
  var dir = r.windDirection === null ? 'VRB' : pad(r.windDirection, 3);
  return dir + pad(r.windSpeed, 2) + (r.windGust ? 'G' + r.windGust : '');
}

// A TAF's main line (taf.js periods: not TEMPO or PROB, and BECMG carrying on what it leaves out) as
// [{ at, category }] in time order: where it starts, each change to another category (a group may change only the
// wind), and at `also` if given.
function mainLine(groups, validTo, also) {
  var periods = taf.periods({ fcsts: groups, validTimeTo: validTo }), at = periods.map(function (p) { return p.start; });
  groups.forEach(function (g) { if (taf.MAIN.indexOf(g.fcstChange) >= 0) at.push(g.timeFrom); });
  if (also) at.push(also);
  return at.sort(function (a, b) { return a - b; }).map(function (t) {
    var p = periods.filter(function (x) { return x.start <= t && !(x.end <= t); }).pop();
    return p && { at: t, category: p.category };
  }).filter(function (c, i, all) {
    return c && (c.at === also || !all[i - 1] || all[i - 1].category !== c.category);
  });
}

// The TAF's first main-line change to another category within the horizon.
function trend(periods, current, now) {
  var main = mainLine(periods);
  for (var i = 0; i < main.length; i++) {
    var c = main[i];
    if (c.at > now && c.at <= now + HORIZON && c.category !== current) return c;
  }
  return null;
}

// The forecast tape (TAPE): the report's category now, the TAF's once the report's hour is up (`until`), then
// each main-line change to another, until the TAF's end, where the tape stops ("").
function tape(periods, current, now, validTo, until) {
  var out = [[0, current]];
  mainLine(periods, validTo, until).forEach(function (c) {
    if (c.at > now && (!validTo || c.at < validTo) && c.category !== out[out.length - 1][1]) out.push([c.at, c.category]);
  });
  if (validTo) out.push([validTo, '']);
  return out;
}

// "IFR 15Z", or "IFR 1530Z" off the hour.
function trendText(t) {
  var d = new Date(t.at * 1000), m = d.getUTCMinutes();
  return t.category + ' ' + pad(d.getUTCHours(), 2) + (m ? pad(m, 2) : '') + 'Z';
}

// "MVFR · BKN029 · 18012 > IFR 03Z": everything; the watch measures and drops parts to fit
// (src/c/text.c text_fit_wx).
function airportLine(category, ceiling, wind, trendStr) {
  var base = [category, ceiling, wind].filter(function (s) { return s; }).join(' · ');
  return trendStr ? base + ' > ' + trendStr : base;
}

function airport(r, id) {
  if (!r) return [[0, id + ' -']]; // as once a report is out of date
  var stale = r.observed + REPORT_MAX_AGE, out = [];
  var line = function (t) { return airportLine(r.category, ceilingText(r), windText(r), t); };
  out.push([0, line(r.trend ? trendText(r.trend) : '')]);
  if (r.trend && r.trend.at < stale) out.push([r.trend.at, line('')]);
  out.push([stale, id + ' -']);
  return out;
}

// More Info: "KPAE ^<observed> · A2994 · 05/M02", with "DA 3400" after the altimeter on a hot or high day.
// The watch writes the report's age for ^ ("KPAE 12m"), greys the line once it's old, so the details stay
// readable with their age, and drops parts from the end where it doesn't fit.
function airportMore(r, id) {
  if (!r) return [];
  var parts = [id + ' ^' + r.observed];
  if (typeof r.altimeter === 'number') parts.push(altimeterText(r));
  if (densityText(r)) parts.push(densityText(r));
  if (typeof r.temperature === 'number') {
    var c = function (v) { var x = Math.round(v); return (x < 0 ? 'M' : '') + pad(x, 2); };
    parts.push(c(r.temperature) + '/' + (typeof r.dewpoint === 'number' ? c(r.dewpoint) : ''));
  }
  return [[0, parts.join(' · ')]];
}

// Density altitude (ft), by the FAA's rules of thumb (Pilot's Handbook of Aeronautical Knowledge, FAA-H-8083-25,
// ch. 4): pressure altitude is the field elevation plus 1,000 ft for each inch of mercury the altimeter
// setting is below 29.92; density altitude adds 120 ft for each °C above the standard temperature there
// (15 °C at sea level, 2 °C less each 1,000 ft). null without the elevation, altimeter or temperature.
function densityAltitude(r) {
  if (typeof r.elevation !== 'number' || typeof r.altimeter !== 'number' || typeof r.temperature !== 'number') return null;
  var pressure = r.elevation + (29.92 - r.altimeter * 0.0295300) * 1000;
  return pressure + 120 * (r.temperature - (15 - 2 * pressure / 1000));
}

// "DA 3400", only when the density altitude is at least DA_SHOWN above the field (a hot or high day).
function densityText(r) {
  var da = densityAltitude(r);
  return da !== null && da - r.elevation >= DA_SHOWN ? 'DA ' + Math.round(da / 100) * 100 : '';
}

// "A2995": hPa to inches of mercury, as US METARs give it.
function altimeterText(r) { return 'A' + pad(Math.round(r.altimeter * 0.0295300 * 100), 4); }

// The Wind complication: "WIND 18012G20", or "18012G20" where that doesn't fit (the watch takes the first
// wording after a "|" that fits), and "WIND -" once the report is out of date. More Info: the altimeter
// and the report's age, "A2995 · ^<observed>".
function wind(r) {
  var w = r ? windText(r) : '';
  if (!w) return [];
  return [[0, 'WIND ' + w + '|' + w], [r.observed + REPORT_MAX_AGE, 'WIND -']];
}

function windMore(r) {
  if (!r || typeof r.altimeter !== 'number') return [];
  return [[0, altimeterText(r) + ' \u00b7 ^' + r.observed + '|' + altimeterText(r)]];
}

// The Runway crosswind complication: the runway the wind favours and the crosswind on it, "RWY 16R · X12G18", and
// if it's to reach the settings' `limit` (knots; 0 for none) within the horizon, when and how much:
// "RWY 16R · X8 > X18 21Z". A "!" first (the watch turns the line amber) once it's at the limit. A wind that
// favours no runway (variable, or none known) shows as it is; calm hides. "RWY -" once the report is out of date.
// ends, crosswinds: runways.js.
function runway(r, ends, crosswinds, limit, now) {
  var w = r && runways.wind({ wdir: r.windDirection, wspd: r.windSpeed, wgst: r.windGust });
  if (!w || !w.speed) return [];
  var f = runways.favoured(ends, w), stale = r.observed + REPORT_MAX_AGE;
  var over = limit && f && runways.most(f) >= limit, text = windText(r), alts = ['WIND ' + text, text];
  if (f && f.id) {
    var x = 'X' + f.cross + (f.gust ? 'G' + f.gust : '');
    alts = ['RWY ' + f.id + ' \u00b7 ' + x, f.id + ' ' + x, x];
  }
  var line = (over ? '!' : '') + alts.join('|'), out = [[0, line]];
  var next = limit && !over && crosswinds.filter(function (c) {
    return c.start > now && c.start <= now + HORIZON && c.knots >= limit;
  })[0];
  if (next) {
    var then = ' > ' + trendText({ category: 'X' + next.knots, at: next.start });
    out = [[0, alts.slice(0, 2).map(function (a) { return a + then; }).concat(line).join('|')]];
    if (next.start < stale) out.push([next.start, line]);
  }
  return out.concat([[stale, 'RWY -']]);
}

// More Info: the headwind, and the side the crosswind is from.
function runwayMore(r, ends) {
  var f = r && runways.favoured(ends, runways.wind({ wdir: r.windDirection, wspd: r.windSpeed, wgst: r.windGust }));
  if (!f || !f.id) return [];
  var head = 'HEAD ' + f.head;
  return [[0, f.cross ? [head + ' \u00b7 FROM ' + f.from, head + ' \u00b7 ' + f.from, head].join('|') : head]];
}

// "43° CLOUDY" (the watch drops the sky word if it doesn't fit), hidden at `until`.
function temperature(temp, sky, until) { return [[0, sky ? temp + ' ' + sky : temp], [until, '']]; }

// "RAIN @<start>" until a spell starts (the watch writes the clock time), then "RAIN ~<end>" while it
// falls (the watch counts down to it: "RAIN 1h 40m"); hidden after the last, as the event pill is with
// no events, and at `until`.
// One entry per spell. spells: [{start, end (null: still falling at the forecast's end), snow}], unix seconds.
function rain(spells, until) {
  if (!spells) return [];
  var out = [], from = 0;
  for (var i = 0; i < spells.length; i++) {
    var w = spells[i], word = w.snow ? 'SNOW' : 'RAIN';
    if (w.start > from) out.push([from, word + ' @' + w.start]);
    if (w.end === null || w.end === undefined) {
      out.push([Math.max(w.start, from), word]);
      return out.concat([[until, '']]);
    }
    out.push([Math.max(w.start, from), word + ' ~' + w.end]);
    from = w.end;
  }
  return out.filter(function (e) { return e[0] < until; }).concat([[Math.min(from, until), '']]);
}

// Open-Meteo minutely_15 slots [{start, mm, snowCm}] → up to `limit` spells.
function rainWindows(slots, now, limit) {
  limit = limit || 3;
  var ahead = slots.filter(function (s) { return s.start + 900 > now; }), out = [], from = 0;
  while (out.length < limit) {
    var first = -1, i, j;
    for (i = from; i < ahead.length; i++) if (ahead[i].mm >= 0.1) { first = i; break; }
    if (first < 0) break;
    var end = -1;
    for (j = first + 1; j < ahead.length; j++) {
      if (ahead[j].mm < 0.1 && (j + 1 === ahead.length || ahead[j + 1].mm < 0.1)) { end = j; break; }
    }
    var water = 0, snow = 0;
    for (i = first; i < (end < 0 ? ahead.length : end); i++) { water += ahead[i].mm; snow += ahead[i].snowCm; }
    out.push({ start: ahead[first].start, end: end < 0 ? null : ahead[end].start, snow: snow > 0 && snow >= water / 3 });
    if (end < 0) break;
    from = end + 1;
  }
  return out;
}

function watchText(wmo) {
  if (wmo === 0) return 'CLEAR';
  if (wmo === 1 || wmo === 2) return 'PT CLDY';
  if (wmo === 3) return 'CLOUDY';
  if (wmo === 45 || wmo === 48) return 'FOG';
  if (wmo >= 51 && wmo <= 57) return 'DRIZZLE';
  if ((wmo >= 61 && wmo <= 67) || (wmo >= 80 && wmo <= 82)) return 'RAIN';
  if ((wmo >= 71 && wmo <= 77) || wmo === 85 || wmo === 86) return 'SNOW';
  if (wmo >= 95 && wmo <= 99) return 'STORM';
  return '';
}

// A schedule as the watch stores it: "unix\ttext\n" lines, whole entries only, under 256 bytes
// (PERSIST_STRING_MAX_LENGTH, with room for the terminator). Later entries are dropped first: the phone
// sends a fresh schedule long before they'd show.
function encode(schedule) {
  var out = '';
  for (var i = 0; i < schedule.length; i++) {
    var line = Math.max(0, Math.floor(schedule[i][0])) + '\t' + schedule[i][1] + '\n';
    if (utf8Length(out + line) > 255) break;
    out += line;
  }
  return out;
}

function utf8Length(s) { return unescape(encodeURIComponent(s)).length; }

module.exports = {
  parseMetar: parseMetar, densityAltitude: densityAltitude, trend: trend, tape: tape, trendText: trendText, airport: airport, airportMore: airportMore,
  ceilingText: ceilingText, windText: windText, wind: wind, windMore: windMore,
  runway: runway, runwayMore: runwayMore, temperature: temperature, rain: rain, rainWindows: rainWindows,
  watchText: watchText, encode: encode, utf8Length: utf8Length
};
