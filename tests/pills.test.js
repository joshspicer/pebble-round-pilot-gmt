// node tests/pills.test.js — the pill logic, settings and catalogue. Width-based shortening isn't here: the
// watch measures and shortens (src/c/comps.c), so the phone sends the full line.
var assert = require('assert');
var p = require('../src/pkjs/pills');
var config;
global.localStorage = { s: {}, getItem: function (k) { return this.s[k] || null; }, setItem: function (k, v) { this.s[k] = v; } };
config = require('../src/pkjs/config');
var catalog = require('../src/pkjs/catalog');
var taf = require('../src/pkjs/taf');
var texts = function (s) { return s.map(function (e) { return e[1]; }); };
var n = 0;
function test(name, fn) { fn(); n++; console.log('ok ' + n + ' ' + name); }

test('airport schedule drops the trend then goes stale', function () {
  var r = p.parseMetar({ icaoId: 'KPAE', obsTime: 1000000, fltCat: 'MVFR', wdir: 180, wspd: 12,
    clouds: [{ cover: 'OVC', base: 1500 }] });
  r.trend = { category: 'IFR', at: 1000800 }; // 14:00Z
  var s = p.airport(r, 'KPAE');
  assert.deepStrictEqual(s.map(function (e) { return e[0]; }), [0, 1000800, 1003300]);
  assert.deepStrictEqual(texts(s), ['MVFR · OVC015 · 18012 > IFR 14Z', 'MVFR · OVC015 · 18012', 'KPAE -']);
  assert.deepStrictEqual(texts(p.airport(null, 'KXXX')), ['KXXX -']);
});

test('airport: a TAF change hours after the report goes stale still shows', function () {
  var r = p.parseMetar({ icaoId: 'KPAE', obsTime: 1000000, fltCat: 'VFR', visib: 10, clouds: [] });
  r.trend = { category: 'IFR', at: 1015200 }; // 18:00Z
  assert.deepStrictEqual(p.airport(r, 'KPAE'), [[0, 'VFR > IFR 18Z'], [1003300, 'KPAE -']]);
});

test('TAF trend from a real forecast', function () {
  var per = function (from, change, clouds, visib) {
    var m = { timeFrom: from, visib: visib === undefined ? '6+' : visib, clouds: clouds };
    if (change) m.fcstChange = change;
    return m;
  };
  var periods = [per(1797465600, null, [{ cover: 'OVC', base: 2000 }], 6),
    per(1797472800, 'FM', [{ cover: 'BKN', base: 2500 }, { cover: 'OVC', base: 3500 }]),
    per(1797487200, 'FM', [{ cover: 'SCT', base: 700 }, { cover: 'OVC', base: 2000 }]),
    per(1797490000, 'TEMPO', [{ cover: 'OVC', base: 600 }])];
  assert.strictEqual(p.trend(periods, 'MVFR', 1797465000), null);
  assert.strictEqual(p.trendText(p.trend(periods, 'VFR', 1797465000)), 'MVFR 00Z');
  assert.strictEqual(p.trend(periods, 'MVFR', 1797473000), null);
  // The tape: now's category, then main-line changes to another (not TEMPO), stopping at the TAF's end.
  periods.push(per(1797494400, 'FM', [{ cover: 'OVC', base: 800 }], 2));
  assert.deepStrictEqual(p.tape(periods, 'VFR', 1797465000, 1797552000),
    [[0, 'VFR'], [1797465600, 'MVFR'], [1797494400, 'IFR'], [1797552000, '']]);
  assert.deepStrictEqual(p.tape(periods, 'MVFR', 1797490000, 1797490500), [[0, 'MVFR'], [1797490500, '']]);
  // A BECMG group that changes only the wind leaves the ceiling as it was: still IFR.
  var windy = [{ timeFrom: 0, timeTo: 9000, visib: 6, clouds: [{ cover: 'OVC', base: 800 }] },
    { timeFrom: 3000, timeTo: 4000, fcstChange: 'BECMG', wspd: 20 }];
  assert.strictEqual(p.trend(windy, 'IFR', 10), null);
  assert.deepStrictEqual(p.tape(windy, 'IFR', 10, 9000), [[0, 'IFR'], [9000, '']]);
  // Nor does it make the forecast's category news: it was IFR all along, though the report says better.
  assert.strictEqual(p.trend(windy, 'VFR', 10), null);
  // A report better than the forecast stands for its hour, then the forecast does.
  assert.deepStrictEqual(p.tape(windy, 'VFR', 10, 9000, 2000), [[0, 'VFR'], [2000, 'IFR'], [9000, '']]);
});

test('altimeter, temperatures, wind and ceiling', function () {
  var r = p.parseMetar({ icaoId: 'KPAE', obsTime: 1, altim: 1014, temp: 5, dewp: -2.4 });
  assert.deepStrictEqual(p.airportMore(r, 'KPAE'), [[0, 'KPAE ^1 · A2994 · 05/M02']]);
  var g = p.parseMetar({ obsTime: 1, wdir: 160, wspd: 14, wgst: 21, fltCat: 'IFR', visib: 2.5, clouds: [] });
  assert.strictEqual(p.windText(g), '16014G21');
  assert.strictEqual(p.ceilingText(g), '2 1/2SM');
  assert.strictEqual(p.windText(p.parseMetar({ wdir: 'VRB', wspd: 3 })), 'VRB03');
  assert.strictEqual(p.ceilingText(p.parseMetar({ fltCat: 'LIFR', clouds: [{ cover: 'OVX', base: 200 }] })), 'VV002');
});

test('runway crosswind: the favoured runway, the limit, and when the TAF gets there', function () {
  var runways = require('../src/pkjs/runways');
  var ends = runways.ends({ magdec: '16E', runways: [{ id: '16R/34L', dimension: '9010x150', alignment: 179 }] });
  var at = function (wdir, wspd, wgst) { return p.parseMetar({ icaoId: 'KPAE', obsTime: 1000000, wdir: wdir, wspd: wspd, wgst: wgst }); };
  var later = [{ start: 1000000, end: 1015200, knots: 6 }, { start: 1015200, end: 1030000, knots: 18 }]; // 18:00Z
  var plain = 'RWY 16R \u00b7 X10G15|16R X10G15|X10G15';
  assert.deepStrictEqual(p.runway(at(209, 20, 30), ends, later, 0, 1000000), [[0, plain], [1003300, 'RWY -']]);
  assert.deepStrictEqual(p.runway(at(209, 20, 30), ends, later, 15, 1000000), [[0, '!' + plain], [1003300, 'RWY -']]);
  assert.deepStrictEqual(p.runway(at(209, 12), ends, later, 15, 1000000),
    [[0, 'RWY 16R \u00b7 X6 > X18 18Z|16R X6 > X18 18Z|RWY 16R \u00b7 X6|16R X6|X6'], [1003300, 'RWY -']]);
  assert.deepStrictEqual(p.runwayMore(at(209, 20), ends), [[0, 'HEAD 17 \u00b7 FROM RIGHT|HEAD 17 \u00b7 RIGHT|HEAD 17']]);
  // Variable: the wind as it is, all of it maybe across. No runways known: the wind. Calm, or no report: hidden.
  assert.deepStrictEqual(p.runway(at('VRB', 6), ends, [], 5, 1000000)[0], [0, '!WIND VRB06|VRB06']);
  assert.deepStrictEqual(p.runway(at(209, 20), [], [], 15, 1000000)[0], [0, 'WIND 20920|20920']);
  assert.deepStrictEqual([p.runway(at(0, 0), ends, [], 15, 0), p.runway(null, ends, [], 15, 0), p.runwayMore(at('VRB', 6), ends)],
    [[], [], []]);
});

test('density altitude: shown on a hot or high day, after the altimeter', function () {
  // 5,000 ft (1,524 m), 29.92 inHg (1013.2 hPa), 30 °C: standard there is 5 °C, so 5,000 + 120 × 25 = 8,000 ft.
  var hot = p.parseMetar({ icaoId: 'KXYZ', obsTime: 1, elev: 1524, altim: 1013.2, temp: 30, dewp: 2 });
  assert.ok(Math.abs(p.densityAltitude(hot) - 8000) < 20);
  assert.deepStrictEqual(p.airportMore(hot, 'KXYZ'), [[0, 'KXYZ ^1 · A2992 · DA 8000 · 30/02']]);
  // A standard day at sea level: no more than the field, so not shown; no elevation, none worked out.
  var standard = p.parseMetar({ obsTime: 1, elev: 0, altim: 1013.2, temp: 15, dewp: 2 });
  assert.ok(Math.abs(p.densityAltitude(standard)) < 20);
  assert.deepStrictEqual(p.airportMore(standard, 'KSTD'), [[0, 'KSTD ^1 · A2992 · 15/02']]);
  assert.strictEqual(p.densityAltitude(p.parseMetar({ altim: 1013, temp: 30 })), null);
});

test('temperature keeps the sky for the watch to fit', function () {
  assert.deepStrictEqual(texts(p.temperature('43°', 'CLOUDY', 9)), ['43° CLOUDY', '']);
  assert.deepStrictEqual(texts(p.temperature('43°', '', 9)), ['43°', '']);
});

test('rain schedule: a clock time, then a countdown target, per spell', function () {
  var t = 1800000000;
  var spells = [{ start: t + 1800, end: t + 1800 + 2 * 3600 + 900 }, { start: t + 5 * 3600, end: null, snow: true }];
  assert.deepStrictEqual(p.rain(spells, t + 8 * 3600), [[0, 'RAIN @' + (t + 1800)], [t + 1800, 'RAIN ~' + (t + 9900)],
    [t + 9900, 'SNOW @' + (t + 18000)], [t + 18000, 'SNOW'], [t + 8 * 3600, '']]);
  assert.deepStrictEqual(p.rain([], t), [[0, '']]); // dry: hidden
  assert.deepStrictEqual(p.rain([{ start: t + 60, end: t + 120 }], t + 3600), [[0, 'RAIN @' + (t + 60)],
    [t + 60, 'RAIN ~' + (t + 120)], [t + 120, '']]);
  assert.deepStrictEqual(p.rain(null, t), []);
});

test('rain spells from 15-minute slots', function () {
  var mm = [0, 0.2, 0.3, 0, 0.4, 0, 0, 0.1, 0.1];
  var slots = mm.map(function (v, i) { return { start: i * 900, mm: v, snowCm: 0 }; });
  // One dry slot inside a shower doesn't end it; two do.
  assert.deepStrictEqual(p.rainWindows(slots, 0), [{ start: 900, end: 4500, snow: false },
    { start: 6300, end: null, snow: false }]);
  assert.strictEqual(p.watchText(3), 'CLOUDY');
  assert.strictEqual(p.watchText(2), 'PT CLDY');
});

test('schedules fit one persist string', function () {
  var long = [];
  for (var i = 0; i < 40; i++) long.push([1800000000 + i * 600, 'RAIN ' + i + 'm']);
  var e = p.encode(long);
  assert.ok(p.utf8Length(e) <= 255 && /\n$/.test(e));
  assert.strictEqual(p.encode([[0, '43° CLOUDY']]), '0\t43° CLOUDY\n');
});

test('wind: METAR wind with a shorter wording, the altimeter on a tap', function () {
  var r = { observed: 1000, windDirection: 270, windSpeed: 12, windGust: 20, altimeter: 1014.2 };
  assert.deepStrictEqual(p.wind(r), [[0, 'WIND 27012G20|27012G20'], [4300, 'WIND -']]);
  assert.deepStrictEqual(p.windMore(r), [[0, 'A2995 \u00b7 ^1000|A2995']]);
  assert.deepStrictEqual(p.wind({ observed: 0, windDirection: null, windSpeed: 0 })[0], [0, 'WIND CALM|CALM']);
  assert.deepStrictEqual(p.wind({ observed: 0, windSpeed: null }), []);
  assert.deepStrictEqual(p.wind(null), []);
  assert.deepStrictEqual(p.windMore({ observed: 0 }), []);
});

test('settings page round trip', function () {
  assert.strictEqual(taf.airport('pae'), 'KPAE');
  assert.strictEqual(taf.airport('KPAEX'), '');
  assert.ok(config.save(encodeURIComponent(JSON.stringify({ airport: 'sea', fahrenheit: false, seconds: false,
    layout: { top: 'steps', wide: 'event', left: '', right: 'nonsense', card: 'rain' } }))));
  var s = config.load();
  assert.strictEqual(s.airport, 'KSEA');
  assert.strictEqual(s.fahrenheit, false);
  assert.strictEqual(config.options(s) & 7, 0); // nothing ticked: no seconds, no icons
  // Unknown ids and ones that don't fit their spot (rain on the card) leave the spot empty.
  assert.deepStrictEqual(s.layout, { top: 'steps', wide: 'event', left: '', right: '', card: '' });
  config.save(encodeURIComponent(JSON.stringify({ seconds: true, icons: true, more: 'three_flicks', hide: 'off' })));
  s = config.load();
  assert.strictEqual(config.options(s), 1 | 4 | 1 << 5 | 2 << 7);
  assert.strictEqual(catalog.layoutText(s.layout), 'date,,,,event'); // no layout: the defaults
});

test('settings: defaults, choices, and the watch\'s OPTIONS bits', function () {
  var d = require('fs').readFileSync(__dirname + '/../src/c/draw.h', 'utf8');
  var h = require('fs').readFileSync(__dirname + '/../src/c/hands.h', 'utf8');
  function shift(name) { return +d.match(new RegExp(name + ' = (\\d+)'))[1]; }
  function order(src, type, prefix) {
    return src.match(new RegExp('enum \\{([^}]*)\\} ' + type))[1].match(new RegExp(prefix + '[A-Z_]+', 'g'))
      .map(function (r) { return r.slice(prefix.length).toLowerCase(); });
  }
  // Each list is in its watch enum's order.
  assert.deepStrictEqual(order(h, 'RingStyle', 'RING_'), catalog.RINGS.map(function (r) { return r.id; }));
  assert.deepStrictEqual(order(d, 'Gesture', 'GESTURE_'), catalog.GESTURES.map(function (r) { return r.id; }));
  assert.deepStrictEqual(order(d, 'TimeStyle', 'TIME_'), catalog.TIMES.map(function (r) { return r.id; }));
  assert.deepStrictEqual(order(d, 'HandColor', 'HANDS_'), catalog.HANDS.map(function (r) { return r.id; }));
  // A new install: the date and the next event; seconds; two flicks for More Info, three to hide the hands.
  localStorage.s = {};
  var s = config.load();
  assert.strictEqual(catalog.layoutText(s.layout), 'date,,,,event');
  assert.strictEqual(config.options(s), 1 | 0 << shift('OPT_MORE_SHIFT') | 1 << shift('OPT_HIDE_SHIFT'));
  // Each choice lands at its draw.h shift.
  config.save(encodeURIComponent(JSON.stringify({ ring: 'local_numerals', time: 'digital', hands: 'auto', bold: true,
    more: 'off', hide: 'two_flicks' })));
  var bits = config.options(config.load());
  assert.strictEqual(bits >> shift('OPT_RING_SHIFT') & 3, 3);
  assert.strictEqual(bits >> shift('OPT_HANDS_SHIFT') & 3, 3);
  assert.strictEqual(bits >> shift('OPT_TIME_SHIFT') & 1, 1);
  assert.strictEqual(bits >> shift('OPT_MORE_SHIFT') & 3, 2);
  assert.strictEqual(bits >> shift('OPT_HIDE_SHIFT') & 3, 0);
  assert.strictEqual(bits & shift('OPT_BOLD'), shift('OPT_BOLD'));
  // Unknown values go back to the defaults (as do settings saved by older versions); one gesture, one action.
  config.save(encodeURIComponent(JSON.stringify({ ring: 'sundial', time: 'binary', hands: 'neon', more: 'swipe', hide: 'hold' })));
  s = config.load();
  assert.deepStrictEqual([s.ring, s.time, s.hands, s.more, s.hide], ['gmt', 'analog', 'amber', 'two_flicks', 'three_flicks']);
  assert.strictEqual(s.limit, 0);
  config.save(encodeURIComponent(JSON.stringify({ limit: '15', more: 'three_flicks', hide: 'three_flicks' })));
  assert.strictEqual(config.load().limit, 15); // the page's menu gives text
  assert.strictEqual(config.load().hide, 'off');
  localStorage.s = {};
});

test('second zone: UTC unless a city is picked, its clock changes, and what the watch gets', function () {
  var zones = require('../src/pkjs/zones'), at = function (iso) { return Date.parse(iso) / 1000; };
  var from = at('2026-12-22T00:00:00Z'), year = from + 366 * 86400;
  // Europe/London 2027: clocks go forward at 01:00 UTC on 28 March and back at 01:00 UTC on 31 October (gov.uk/when-do-the-clocks-change).
  var london = zones.zoneChanges('Europe/London', from, year);
  assert.deepStrictEqual(london, [[from, 0], [at('2027-03-28T01:00:00Z'), 3600], [at('2027-10-31T01:00:00Z'), 0]]);
  assert.deepStrictEqual(zones.zoneChanges('Asia/Kolkata', from, year), [[from, 19800]]);
  assert.deepStrictEqual(zones.zoneChanges('Asia/Kathmandu', from, from), [[from, 20700]]);
  assert.strictEqual(zones.zoneChanges('America/St_Johns', from, from)[0][1], -12600);
  // Every city is a zone, with a name that fits the watch's three letters (data.h data_zone) and no other's.
  var labels = catalog.ZONES.slice(1).map(function (z) {
    assert.ok(zones.valid(zones.zoneChanges(z.id, from, from)) && /^[A-Z]{2,3}$/.test(z.label), z.id);
    return z.label;
  });
  assert.strictEqual(new Set(labels).size, labels.length, labels.join());
  // Saved with its changes; without them, or an unknown one, back to UTC.
  var save = function (v) { config.save(encodeURIComponent(JSON.stringify(v))); return config.load(); };
  var s = save({ zone: 'Europe/London', zoneChanges: london });
  assert.strictEqual(config.zoneText(s, from + 60), 'LON\t0\t' + london[1][0] + '\t3600');
  assert.strictEqual(config.zoneText(s, london[1][0]), 'LON\t3600\t' + london[2][0] + '\t0');
  assert.strictEqual(config.zoneText(s, year), 'LON\t0\t0\t0');
  [{ zone: 'Europe/London' }, { zone: 'Mars/Olympus', zoneChanges: london }, {}].forEach(function (v) {
    s = save(v);
    assert.strictEqual(s.zone, 'UTC');
    assert.strictEqual(config.zoneText(s, from), '');
  });
  localStorage.s = {};
});

test('catalog: what each layout fetches, and what fits where', function () {
  assert.deepStrictEqual(catalog.needs({ top: 'steps', wide: 'battery', left: '', right: '', card: '' }),
    { airport: false, runways: false, forecast: false });
  assert.deepStrictEqual(catalog.needs({ top: 'date', wide: 'airport' }), { airport: true, runways: false, forecast: true });
  assert.deepStrictEqual(catalog.needs({ top: 'runway' }), { airport: true, runways: true, forecast: false });
  assert.ok(catalog.fits('event', 'card') && !catalog.fits('steps', 'card') && catalog.fits('steps', 'left'));
  // Every complication the phone offers is one the watch knows (src/c/comps.c kIds).
  var c = require('fs').readFileSync(__dirname + '/../src/c/comps.c', 'utf8');
  catalog.COMPS.forEach(function (comp) { assert.ok(c.indexOf('"' + comp.id + '"') >= 0, comp.id); });
  // Each has wordings for the preview, longest first, at rest and on a tap, and the card's two lines if it fits there.
  catalog.COMPS.forEach(function (comp) {
    ['rest', 'more'].forEach(function (m) {
      assert.ok(comp[m].length > 0, comp.id + ' ' + m);
      comp[m].forEach(function (t, i) { assert.ok(!i || t.length <= comp[m][i - 1].length, comp.id + ': ' + t); });
      if (comp.card) assert.strictEqual(comp.card[m].length, comp.any ? 1 : 2, comp.id);
    });
  });
  // The preview's boxes are the watch's (src/c/draw.c kSpots and kSettle).
  var draw = require('fs').readFileSync(__dirname + '/../src/c/draw.c', 'utf8');
  var inC = function (b) {
    return draw.indexOf('{{' + b[0] + ', ' + b[1] + '}, {' + b[2] + ', ' + (b[3] === 26 ? 'PILL_H' : b[3]) + '}}') >= 0;
  };
  catalog.SPOTS.forEach(function (spot) {
    if (!spot.grows) assert.ok(inC(spot.box), spot.id);
    if (spot.settles) assert.ok(inC(spot.settles.box), spot.id + ' settles');
  });
  // And in digits, its rows with every spot in use, from the top of the stack to its bottom.
  var def = function (name) { return +draw.match(new RegExp('#define ' + name + ' (\\d+)'))[1]; };
  var heights = draw.match(/kRowH\[ROW_COUNT\] = \{([^}]*)\}/)[1].split(',').map(function (h) { return +h || def(h.trim()); });
  var sum = heights.reduce(function (a, b) { return a + b; }), gap = (def('STACK_BOTTOM') - def('STACK_TOP') - sum) / 4;
  var y = def('STACK_TOP'), tops = heights.map(function (h) { var at = y; y += h + gap; return at; });
  assert.deepStrictEqual(catalog.SPOTS.map(function (s) { return s.digital[1]; }), [tops[0], tops[1], tops[3], tops[3], tops[4]]);
});

test('catalog: what a layout wants of the wearer\'s complications, and nothing until they\'re picked', function () {
  var none = { top: 'date', wide: '', left: 'rain', right: '', card: 'event' };
  assert.strictEqual(catalog.picks(none, 'date', 3), null);
  assert.deepStrictEqual(catalog.picks({ top: 'picks', card: 'picks' }, 'date', 3), { picks: [true, false, false, false, true], auto: false, dated: false, own: 'date,3' });
  assert.deepStrictEqual(catalog.picks({ top: 'auto', left: 'picks' }, 'picks', 12), { picks: [true, false, true, false, false], auto: true, dated: false, own: 'picks,12' });
  assert.deepStrictEqual(catalog.needs({ card: 'auto' }, 'runway'), { airport: true, runways: true, forecast: false });
  assert.deepStrictEqual(catalog.needs({ card: 'event' }, 'runway'), { airport: false, runways: false, forecast: false });
  ['picks', 'auto'].forEach(function (id) { catalog.SPOTS.forEach(function (s) { assert.ok(catalog.fits(id, s.id)); }); });
  config.save(encodeURIComponent(JSON.stringify({ otherwise: 'steps', near: '6', layout: { card: 'auto' } })));
  assert.deepStrictEqual([config.load().otherwise, config.load().near, config.load().layout.card], ['steps', 6, 'auto']);
  config.save(encodeURIComponent(JSON.stringify({ otherwise: 'auto', near: '5' })));
  assert.deepStrictEqual([config.load().otherwise, config.load().near], ['date', 3]);
  // The next event's own: until it's set it adds nothing to OPTIONS, whatever Automatic's is, and the watch has the same hours in the same order.
  var c = require('fs').readFileSync(__dirname + '/../src/c/comps.c', 'utf8').match(/kHours\[\] = \{ EVENT_AHEAD \/ 3600, (.*) \}/)[1];
  assert.strictEqual(catalog.AHEAD.slice(1).map(function (o) { return o.id; }).join(', '), c);
  var plain = config.options(config.load());
  assert.ok(plain < 1 << 12);
  [18, 12, 6, 3, 1, 5].forEach(function (h, i) {
    config.save(encodeURIComponent(JSON.stringify({ near: '1', ahead: String(h) })));
    assert.strictEqual(config.options(config.load()) >> 12, i % 5, h + ' hours');
  });
  localStorage.s = {};
});

test('settings page: a data URL whose script runs', function () {
  var url = config.pageURL();
  assert.ok(url.indexOf('data:text/html;charset=utf-8,') === 0);
  var html = decodeURIComponent(url.slice(url.indexOf(',') + 1));
  var script = html.slice(html.indexOf('<script>') + 8, html.indexOf('</script>'));
  assert.doesNotThrow(function () { new Function(script); }); // it parses
  assert.ok(html.indexOf('Tap a spot') > 0 && html.indexOf('return_to') > 0 && html.indexOf('id="seconds"') > 0);
});

test('plugin sources: calendar events, phone battery, units', function () {
  var sources = require('../src/pkjs/sources');
  var now = 1800000000, subs = {};
  global.Pebble = { subscribeToSource: function (c) { subs[c.category + '/' + c.item] = c; return {}; } };
  var changes = [];
  assert.ok(sources.subscribe(function (w) { changes.push(w); }));
  // Envelopes as the plugins guide shows them: { instances: [{ instanceId, properties: { name: { shape } } }] }.
  var ev = function (start, title, extra) {
    var p = { name: { shortText: { text: title } }, starts_at: { shortText: { text: '14:00' }, timestamp: { value: start } } };
    for (var k in extra) p[k] = extra[k];
    return { instanceId: title, properties: p };
  };
  subs['calendar/event'].onData({ instances: [ev(now + 7200, 'Standup'), ev(now - 60, 'Past'),
    ev(now + 600, 'Jet lag with JP and a very long title'), ev(now + 900, 'Holiday', { all_day: { boolean: { value: true } } })] });
  assert.deepStrictEqual(sources.events(subs.x, now), []);
  assert.strictEqual(sources.eventsText(now), (now + 600) + '\tJet lag with JP and a very long titl\n' + (now + 7200) + '\tStandup\n');
  subs['phone/phone_state'].onData({ instances: [{ properties: { battery_level: { numericValue: { value: 15 } } } }] });
  assert.strictEqual(sources.icons(), 'phone_low');
  subs['phone/phone_state'].onData({ instances: [{ properties: { battery_level: { numericValue: { value: 80 } } } }] });
  assert.strictEqual(sources.icons(), '');
  var on = function (v) { return { boolean: { value: v } }; };
  subs['phone/phone_state'].onData({ instances: [{ properties: { wifi: on(false), mobile_data: on(false) } }] });
  subs['notifications/notification'].onData({ instances: [{}, {}, {}] });
  subs['music/track'].onData({ instances: [{ properties: { playing: on(true) } }] });
  assert.strictEqual(sources.icons(), 'notifications:3,offline,music'); // the battery reading stays
  subs['phone/phone_state'].onData({ instances: [{ properties: { wifi: on(true), mobile_data: on(false) } }] });
  subs['notifications/notification'].onData({ instances: [] });
  subs['music/track'].onData({ instances: [{ properties: { playing: on(false) } }] });
  assert.strictEqual(sources.icons(), '');
  assert.strictEqual(sources.fahrenheit(), null);
  subs['preferences/units'].onData({ instances: [{ properties: { temperature: { shortText: { text: '\u00b0C' } } } }] });
  assert.strictEqual(sources.fahrenheit(), false);
  assert.deepStrictEqual(changes, ['events'].concat(Array(8).fill('icons'), ['units']));
  delete global.Pebble;
});

test('no plugin sources on older Pebble apps', function () {
  delete require.cache[require.resolve('../src/pkjs/sources')];
  global.Pebble = {};
  assert.strictEqual(require('../src/pkjs/sources').subscribe(function () {}), false);
  delete global.Pebble;
});

console.log('all ' + n + ' passed');
