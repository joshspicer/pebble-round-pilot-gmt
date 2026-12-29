// The face's spots and the complications that can go in them: the settings page, the phone's fetching and
// the watch (src/c/comps.h, which knows the same ids) all work from this list. Adding a complication: an
// entry here and a case in comps.c.
// box: where each spot is on the 260 x 260 watch, [x, y, w, h] (src/c/draw.c kSpots). grows: the least width
// of a spot sized to what it shows, centred (its box gives the most). settles: the box it moves to when the
// spots in `when` are all empty, to use the room they leave (draw.c kSettle). pad: the text's margin each
// side (draw.c room). digital: its box when the time is in digits and every spot is in use; the watch closes up
// the rows of empty ones (draw.c row_y).
var SPOTS = [
  { id: 'top', name: 'Top pill', box: [55, 35, 150, 26], digital: [81, 24, 98, 26], grows: 82, pad: 11,
    settles: { when: ['wide'], box: [45, 52, 170, 26] } },
  { id: 'wide', name: 'Wide pill', box: [36, 69, 188, 26], digital: [40, 54, 180, 26], pad: 7 },
  { id: 'left', name: 'Left pill', box: [22, 117, 94, 26], digital: [33, 132, 94, 26], pad: 5 },
  { id: 'right', name: 'Right pill', box: [144, 117, 94, 26], digital: [133, 132, 94, 26], pad: 5 },
  { id: 'card', name: 'Card', box: [42, 162, 176, 50], digital: [42, 162, 176, 50], pad: 7, card: true,
    settles: { when: ['left', 'right'], box: [42, 153, 176, 50] } }
];

// For the settings page's preview, the wordings the watch falls back through as room runs out (src/c/comps.c),
// at rest and in More Info (`more`); the page shows the first that fits a spot, cutting the last with "…".
// {AIRPORT} is the airport set on the page. info: what More Info shows, in words. needs: what the phone fetches. card: the card's two lines.
var COMPS = [
  { id: 'date', name: 'Date', info: 'Sunrise and sunset', needs: 'forecast',
    rest: ['FRI 18'], more: ['\u2191 07:53  \u2193 16:19', '\u2193 16:19'] },
  { id: 'airport', name: 'Airport weather', info: 'Report age, altimeter, temperature/dew point', needs: 'airport',
    rest: ['MVFR \u00b7 BKN029 > IFR 19Z', 'MVFR \u00b7 BKN029', 'MVFR'],
    more: ['{AIRPORT} 12m \u00b7 A2995 \u00b7 05/03', '{AIRPORT} 12m \u00b7 A2995', '{AIRPORT} 12m'] },
  { id: 'rain', name: 'Rain', info: 'Chance of rain today', needs: 'forecast',
    rest: ['RAIN 1h 40m', '1h 40m'], more: ['RAIN 80%', '80%'] },
  { id: 'temp', name: 'Temperature', info: 'High and low', needs: 'forecast',
    rest: ['43\u00b0 CLOUDY', '43\u00b0'], more: ['H47 L38'] },
  { id: 'sun', name: 'Sunrise and sunset', info: 'Time to the next', needs: 'forecast',
    rest: ['\u2191 07:53  \u2193 16:19', '\u2193 16:19'], more: ['SUNSET IN 2h 5m', 'SET 2h 5m', '2h 5m'] },
  { id: 'event', name: 'Next event', info: 'The event after',
    rest: ['16:00 Standup'], more: ['SAT 09:30 Design review'],
    card: { rest: ['16:00 in 5h 20m', 'Standup'], more: ['SAT 09:30', 'Design review'] } },
  { id: 'battery', name: 'Battery', info: 'Phone battery',
    rest: ['WATCH 80%', 'BATT 80%', '80%'], more: ['PHONE 64%', '64%'] },
  { id: 'wind', name: 'Wind', info: 'Altimeter and the report\u2019s age', needs: 'airport',
    rest: ['WIND 21012G20', '21012G20'], more: ['A2995 \u00b7 12m', 'A2995'] },
  { id: 'runway', name: 'Runway crosswind', info: 'The headwind, and the side the crosswind is from',
    needs: ['airport', 'runways'], rest: ['RWY 16R \u00b7 X6G10 > X24 19Z', '16R X6G10 > X24 19Z', 'RWY 16R \u00b7 X6G10', '16R X6G10', 'X6G10'],
    more: ['HEAD 10 \u00b7 FROM RIGHT', 'HEAD 10 \u00b7 RIGHT', 'HEAD 10'] },
  { id: 'steps', name: 'Steps', info: 'Distance and calories',
    rest: ['4,210 STEPS', '4,210'], more: ['3.4 KM \u00b7 210 KCAL', '3.4 KM'] },
  // tape: the preview's strip instead of text, [category, hours] from now (src/c/tape.c), over `hours`.
  { id: 'tape', name: 'Forecast tape', info: 'The whole forecast, up to a day', needs: 'airport',
    rest: ['NO TAF'], more: ['NO TAF'],
    tape: { rest: { hours: 6, spans: [['MVFR', 0.9], ['IFR', 3], ['MVFR', 2.1]] },
            more: { hours: 24, spans: [['MVFR', 0.9], ['IFR', 3], ['MVFR', 3], ['VFR', 16]] } } },
  // any: it can go in several spots, as each shows another thing. note: what the page says of it instead of its More Info.
  { id: 'picks', name: 'My picks', note: 'Chosen in the Pebble app: Settings, Plugins, Complications', any: true,
    rest: ['MY PICK'], more: ['MY PICK'], card: { rest: ['MY PICK'], more: ['MY PICK'] } },
  { id: 'auto', name: 'Automatic', note: 'An event that\u2019s near, then flashcards if any are due, or else what you choose below', any: true,
    rest: ['AUTOMATIC', 'AUTO'], more: ['AUTOMATIC', 'AUTO'], card: { rest: ['AUTOMATIC'], more: ['AUTOMATIC'] } }
];

// What a spot that chooses for itself shows otherwise, and how many hours before it an event is near.
var OTHERWISE = COMPS.filter(function (c) { return ['event', 'tape', 'auto'].indexOf(c.id) < 0; })
  .map(function (c) { return { id: c.id, name: c.name }; }).concat([{ id: '', name: 'Nothing' }]);
function hours(list) { return list.map(function (h) { return { id: h, name: h + (h > 1 ? ' hours' : ' hour') + ' before' }; }); }
var NEAR = hours([1, 3, 6, 12]);
// The same for a spot set to the next event, in the watch's order (src/c/comps.c in_reach): first as far ahead as it looks (src/c/data.h EVENT_AHEAD).
var AHEAD = hours([18, 12, 6, 3, 1]);

// A new install starts simple: the date and the next event; the settings page adds the rest.
// The watch's pill text (Gothic 18 bold) is this wide for this sample, measured in the emulator: the
// preview sizes its own font to match, so what fits there fits on the watch. The card's title is Gothic 24.
var TEXT = { sample: 'RAIN 1h 40m', width: 81, title: 24 / 18 };

// The edge ring's styles, in the order of the watch's RingStyle (src/c/hands.h): blue is always GMT, amber the
// 12-hour dial of the hour and minute hands.
var RINGS = [
  { id: 'gmt', name: '24-hour GMT', sub: 'Every other hour numbered, for the GMT hand' },
  { id: 'gmt_hour', name: 'GMT, current hour only', sub: 'One numeral, where the GMT hand is' },
  { id: 'local_ticks', name: '12-hour ticks', sub: 'Local hours as ticks, and the GMT hour' },
  { id: 'local_numerals', name: '12-hour numerals', sub: 'Local hours as numerals, and the GMT hour' }
];

// How the time shows, in the watch's TimeStyle order (src/c/draw.h).
var TIMES = [
  { id: 'analog', name: 'Hands' },
  { id: 'digital', name: 'Digital', sub: 'Big digits, quicker to read' }
];

// The hour and minute hands' colours (and the digits'), in the watch's HandColor order (src/c/draw.h), and how they look
// on the settings page (`at`: the colour an unlit glance sees).
var HANDS = [
  { id: 'amber', name: 'Amber', at: '#ffaa00' },
  { id: 'yellow', name: 'Yellow', at: '#ffff00' },
  { id: 'white', name: 'White', at: '#ffffff' },
  { id: 'auto', name: 'White, amber when lit', at: '#ffffff' }
];

// What the blue hand can show: UTC, or a city's time, by its IANA time zone (iana.org/time-zones). A zone's name on
// the watch is its city's first three letters, or the initials of a longer name ("LON", "NY").
var ZONES = [{ id: 'UTC', name: 'UTC (GMT)' }].concat(['Africa/Cairo', 'Africa/Johannesburg', 'Africa/Lagos', 'Africa/Nairobi',
  'America/Anchorage', 'America/Bogota', 'America/Chicago', 'America/Denver', 'America/Halifax', 'America/Lima',
  'America/Los_Angeles', 'America/Mexico_City', 'America/New_York', 'America/Phoenix', 'America/Sao_Paulo', 'America/St_Johns',
  'America/Toronto', 'America/Vancouver', 'Asia/Bangkok', 'Asia/Dhaka', 'Asia/Dubai', 'Asia/Hong_Kong', 'Asia/Jakarta',
  'Asia/Karachi', 'Asia/Kathmandu', 'Asia/Kolkata', 'Asia/Manila', 'Asia/Seoul', 'Asia/Shanghai', 'Asia/Singapore',
  'Asia/Tehran', 'Asia/Tokyo', 'Atlantic/Reykjavik', 'Australia/Adelaide', 'Australia/Brisbane', 'Australia/Perth',
  'Australia/Sydney', 'Europe/Athens', 'Europe/Berlin', 'Europe/Istanbul', 'Europe/Lisbon', 'Europe/London', 'Europe/Madrid',
  'Europe/Paris', 'Europe/Rome', 'Pacific/Auckland', 'Pacific/Honolulu'].map(function (id) {
    var name = id.split('/')[1].replace(/_/g, ' '), words = name.split(' ');
    return { id: id, name: name, group: 'Cities',
      label: (words.length > 1 ? words.map(function (w) { return w[0]; }).join('') : name.slice(0, 3)).toUpperCase() };
  }).sort(function (a, b) { return a.name < b.name ? -1 : 1; }));

// The crosswind limits to choose from, in knots; 0 for none (pills.js runway).
var LIMITS = [0, 5, 8, 10, 12, 15, 20, 25, 30].map(function (k) { return { id: k, name: k ? k + ' kt' : 'None' }; });

// The gestures, in the watch's Gesture order (src/c/draw.h), and the actions that each take one of them.
var GESTURES = [
  { id: 'two_flicks', name: 'Two wrist flicks', sub: 'The first lights the screen; flick again right after' },
  { id: 'three_flicks', name: 'Three wrist flicks', sub: 'Once more after the second' },
  { id: 'off', name: 'Off' }
];
var ACTIONS = [
  { id: 'more', name: 'More Info', does: 'brings up More Info', off: '' },
  { id: 'hide', name: 'Hide the hands', does: 'hides the hands', off: '' }
];

var DEFAULT_LAYOUT = { top: 'date', wide: '', left: '', right: '', card: 'event' };

function comp(id) {
  for (var i = 0; i < COMPS.length; i++) if (COMPS[i].id === id) return COMPS[i];
  return null;
}

// Whether `id` can go in spot `spotId`: the card takes only complications made for it, pills take any.
function fits(id, spotId) {
  var c = comp(id);
  if (!c) return false;
  return spotId === 'card' ? !!c.card : true;
}

// A layout with only known ids in spots they fit: a spot it doesn't mention gets its default, one with an
// unknown id is left empty ('').
function normalized(layout) {
  var out = {};
  SPOTS.forEach(function (s) {
    if (!layout || !(s.id in layout)) out[s.id] = DEFAULT_LAYOUT[s.id];
    else out[s.id] = fits(layout[s.id], s.id) ? layout[s.id] : '';
  });
  return out;
}

// For the watch: the spots' ids top to bottom, "date,airport,rain,temp,event" (src/c/main.c read_layout).
function layoutText(layout) {
  return SPOTS.map(function (s) { return layout[s.id] || ''; }).join(',');
}

// Whether any spot chooses for itself, and what the layout may show in each.
function auto(layout) { return SPOTS.some(function (s) { return layout[s.id] === 'auto'; }); }
function each(layout, otherwise) { return SPOTS.map(function (s) { return layout[s.id] === 'auto' ? otherwise : layout[s.id]; }); }

// What the layout wants of the wearer's complications (picks.js follow); null for nothing.
function picks(layout, otherwise, near) {
  var some = each(layout, otherwise).map(function (id) { return id === 'picks'; });
  if (!auto(layout) && !some.some(Boolean)) return null;
  return { picks: some, auto: auto(layout), dated: false, own: otherwise + ',' + near };
}

// What the phone has to fetch for this layout: { airport, runways, forecast }.
function needs(layout, otherwise) {
  var out = { airport: false, runways: false, forecast: false };
  each(layout, otherwise).forEach(function (id) {
    var c = comp(id);
    [].concat((c && c.needs) || []).forEach(function (n) { out[n] = true; });
  });
  return out;
}

module.exports = { SPOTS: SPOTS, COMPS: COMPS, TEXT: TEXT, RINGS: RINGS, TIMES: TIMES, HANDS: HANDS, ZONES: ZONES, LIMITS: LIMITS, GESTURES: GESTURES, ACTIONS: ACTIONS,
  OTHERWISE: OTHERWISE, NEAR: NEAR, AHEAD: AHEAD, DEFAULT_LAYOUT: DEFAULT_LAYOUT, auto: auto, picks: picks, comp: comp, fits: fits,
  normalized: normalized, layoutText: layoutText, needs: needs };
