// node tests/pills.test.js — the ported pill logic against the iPhone app's own cases
// (hybridHRBridge/hybridHRBridgeTests/FacePillsTests.swift). Width-based shortening isn't here: on the
// Pebble the watch measures and shortens (src/c/draw.c fit_wx), so the phone sends the full line.
var assert = require('assert');
var p = require('../src/pkjs/pills');
var config;
global.localStorage = { s: {}, getItem: function (k) { return this.s[k] || null; }, setItem: function (k, v) { this.s[k] = v; } };
config = require('../src/pkjs/config');
var catalog = require('../src/pkjs/catalog');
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
  assert.deepStrictEqual(texts(p.airport(null, 'KXXX')), ['NO DATA']);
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

test('temperature keeps the sky for the watch to fit', function () {
  assert.deepStrictEqual(texts(p.temperature('43°', 'CLOUDY', 9)), ['43° CLOUDY', '']);
  assert.deepStrictEqual(texts(p.temperature('43°', '', 9)), ['43°', '']);
});

test('rain schedule: a clock time, then a countdown target, per spell', function () {
  var t = 1800000000;
  var spells = [{ start: t + 1800, end: t + 1800 + 2 * 3600 + 900 }, { start: t + 5 * 3600, end: null, snow: true }];
  assert.deepStrictEqual(p.rain(spells, t + 8 * 3600), [[0, 'RAIN @' + (t + 1800)], [t + 1800, 'RAIN ~' + (t + 9900)],
    [t + 9900, 'SNOW @' + (t + 18000)], [t + 18000, 'SNOW'], [t + 8 * 3600, '']]);
  assert.deepStrictEqual(texts(p.rain([], t)), ['NO RAIN', '']);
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
  assert.strictEqual(config.normalized('pae'), 'KPAE');
  assert.strictEqual(config.normalized('KPAEX'), '');
  assert.ok(config.save(encodeURIComponent(JSON.stringify({ airport: 'sea', fahrenheit: false, seconds: false,
    layout: { top: 'steps', wide: 'event', left: '', right: 'nonsense', card: 'rain' } }))));
  var s = config.load();
  assert.strictEqual(s.airport, 'KSEA');
  assert.strictEqual(s.fahrenheit, false);
  assert.strictEqual(config.options(s) & 7, 0); // nothing ticked: no seconds, no icons
  // Unknown ids and ones that don't fit their spot (rain on the card) leave the spot empty.
  assert.deepStrictEqual(s.layout, { top: 'steps', wide: 'event', left: '', right: '', card: '' });
  config.save(encodeURIComponent(JSON.stringify({ seconds: true, icons: true, more: 'hold', hide: 'swipe' })));
  s = config.load();
  assert.strictEqual(config.options(s), 1 | 4 | 3 << 5 | 0 << 8);
  assert.strictEqual(catalog.layoutText(s.layout), 'date,,,,event'); // no layout: the defaults
});

test('settings from before spots carry over', function () {
  localStorage.s = { 'pilot-briefing-gmt-settings': JSON.stringify({ airport: 'KBFI', saved: true, date: true,
    airport_on: false, rain: true, temp: false, card: true, icons: false }) };
  var s = config.load();
  assert.strictEqual(catalog.layoutText(s.layout), 'date,,rain,,event');
  assert.strictEqual(s.icons, false);
  assert.strictEqual(s.airport, 'KBFI');
  localStorage.s = { 'pilot-briefing-gmt-settings': JSON.stringify({ airport: 'KBFI', saved: true }) };
  assert.strictEqual(catalog.layoutText(config.load().layout), 'date,airport,rain,temp,event'); // all were on
  localStorage.s = {}; // a new install: the date and the next event, seconds on, icons off
  assert.strictEqual(catalog.layoutText(config.load().layout), 'date,,,,event');
  // Seconds; More Info on a swipe, a double tap hides the hands: the watch's OPT_DEFAULT (draw.h).
  assert.strictEqual(config.options(config.load()), 1 | 0 << 5 | 1 << 8);
  localStorage.s = { 'pilot-briefing-gmt-settings': JSON.stringify({ layout: {}, flick: false }) };
  assert.strictEqual(config.load().more, 'off'); // 1.3.0's flick switch, then the tap switch, turned it off
  assert.ok(!('flick' in config.load()) && !('tap' in config.load()));
  localStorage.s = { 'pilot-briefing-gmt-settings': JSON.stringify({ layout: {}, tap: true }) };
  assert.strictEqual(config.load().more, 'swipe'); // up to 1.11.0, a tap
  localStorage.s = { 'pilot-briefing-gmt-settings': JSON.stringify({ layout: {}, gmtHour: true }) };
  assert.strictEqual(config.load().ring, 'gmt_hour'); // 1.6.0's switch is a ring style now
  assert.strictEqual(config.options(config.load()) >> 3 & 3, 1);
  config.save(encodeURIComponent(JSON.stringify({ ring: 'local_numerals' })));
  assert.strictEqual(config.options(config.load()) >> 3 & 3, 3);
  config.save(encodeURIComponent(JSON.stringify({ ring: 'sundial' })));
  assert.strictEqual(config.load().ring, 'gmt');
  // The ring styles are in the watch's RingStyle order (src/c/hands.h).
  var h = require('fs').readFileSync(__dirname + '/../src/c/hands.h', 'utf8');
  var order = h.match(/enum \{([^}]*)\} RingStyle/)[1].match(/RING_[A-Z_]+/g).map(function (r) { return r.slice(5).toLowerCase(); });
  assert.deepStrictEqual(order, catalog.RINGS.map(function (r) { return r.id; }));
  // Gestures: 3 bits each, More Info's at 32, hiding's at 256, in the watch's Gesture order (draw.h); an
  // unknown one is the default, and one gesture does one thing.
  config.save(encodeURIComponent(JSON.stringify({ more: 'flicks', hide: 'off' })));
  assert.strictEqual(config.options(config.load()) >> 5 & 7, 2);
  assert.strictEqual(config.options(config.load()) >> 8 & 7, 4);
  config.save(encodeURIComponent(JSON.stringify({ more: 'wink', hide: 'wink' })));
  assert.strictEqual(config.load().more, 'swipe');
  assert.strictEqual(config.load().hide, 'double_tap');
  config.save(encodeURIComponent(JSON.stringify({ more: 'hold', hide: 'hold' })));
  assert.strictEqual(config.load().hide, 'off');
  // The hands: amber unless set, at 2048; bolder at 2; in the watch's HandColor order (draw.h).
  assert.strictEqual(config.load().hands, 'amber');
  config.save(encodeURIComponent(JSON.stringify({ hands: 'auto', bold: true })));
  assert.strictEqual(config.options(config.load()) >> 11 & 3, 3);
  assert.strictEqual(config.options(config.load()) & 2, 2);
  config.save(encodeURIComponent(JSON.stringify({ hands: 'neon' })));
  assert.strictEqual(config.load().hands, 'amber');
  var d = require('fs').readFileSync(__dirname + '/../src/c/draw.h', 'utf8');
  var hc = d.match(/enum \{([^}]*)\} HandColor/)[1].match(/HANDS_[A-Z]+/g).map(function (r) { return r.slice(6).toLowerCase(); });
  assert.deepStrictEqual(hc, catalog.HANDS.map(function (r) { return r.id; }));
  order = d.match(/enum \{([^}]*)\} Gesture/)[1].match(/GESTURE_[A-Z_]+/g).map(function (r) { return r.slice(8).toLowerCase(); });
  assert.deepStrictEqual(order, catalog.GESTURES.map(function (r) { return r.id; }));
  assert.ok(!('airport_on' in s) && !('card' in s));
  localStorage.s = {};
});

test('catalog: what each layout fetches, and what fits where', function () {
  assert.deepStrictEqual(catalog.needs({ top: 'steps', wide: 'battery', left: '', right: '', card: '' }),
    { airport: false, forecast: false });
  assert.deepStrictEqual(catalog.needs({ top: 'date', wide: 'airport' }), { airport: true, forecast: true });
  assert.ok(catalog.fits('event', 'card') && !catalog.fits('steps', 'card') && catalog.fits('steps', 'left'));
  // Every complication the phone offers is one the watch knows (src/c/comps.c kIds).
  var c = require('fs').readFileSync(__dirname + '/../src/c/comps.c', 'utf8');
  catalog.COMPS.forEach(function (comp) { assert.ok(c.indexOf('"' + comp.id + '"') >= 0, comp.id); });
  // Each has wordings for the preview, longest first, at rest and on a tap, and the card's two lines if it fits there.
  catalog.COMPS.forEach(function (comp) {
    ['rest', 'tapped'].forEach(function (m) {
      assert.ok(comp[m].length > 0, comp.id + ' ' + m);
      comp[m].forEach(function (t, i) { assert.ok(!i || t.length <= comp[m][i - 1].length, comp.id + ': ' + t); });
      if (comp.card) assert.strictEqual(comp.card[m].length, 2, comp.id);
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
});

test('settings page: a data URL whose script runs', function () {
  var url = config.pageURL();
  assert.ok(url.indexOf('data:text/html;charset=utf-8,') === 0);
  var html = decodeURIComponent(url.slice(url.indexOf(',') + 1));
  var script = html.slice(html.indexOf('<script>') + 8, html.indexOf('</script>'));
  assert.doesNotThrow(function () { new Function(script); }); // it parses
  assert.ok(html.indexOf('Tap a spot') > 0 && html.indexOf('id="seconds"') > 0);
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
  assert.strictEqual(sources.fahrenheit(), null);
  subs['preferences/units'].onData({ instances: [{ properties: { temperature: { shortText: { text: '\u00b0C' } } } }] });
  assert.strictEqual(sources.fahrenheit(), false);
  assert.deepStrictEqual(changes, ['events', 'icons', 'icons', 'units']);
  delete global.Pebble;
});

test('no plugin sources on older Pebble apps', function () {
  delete require.cache[require.resolve('../src/pkjs/sources')];
  global.Pebble = {};
  assert.strictEqual(require('../src/pkjs/sources').subscribe(function () {}), false);
  delete global.Pebble;
});

console.log('all ' + n + ' passed');
