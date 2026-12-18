// The face's spots and the complications that can go in them: the settings page, the phone's fetching and
// the watch (src/c/comps.h, which knows the same ids) all work from this list. Adding a complication: an
// entry here and a case in comps.c.
// box: where each spot is on the 260 x 260 watch, [x, y, w, h] (src/c/draw.c kSpots). grows: the least width
// of a spot sized to what it shows, centred (its box gives the most). settles: the box it moves to when the
// spots in `when` are all empty, to use the room they leave (draw.c kSettle). pad: the text's margin each
// side (draw.c room).
var SPOTS = [
  { id: 'top', name: 'Top pill', box: [55, 35, 150, 26], grows: 82, pad: 11,
    settles: { when: ['wide'], box: [45, 52, 170, 26] } },
  { id: 'wide', name: 'Wide pill', box: [36, 69, 188, 26], pad: 7 },
  { id: 'left', name: 'Left pill', box: [22, 117, 94, 26], pad: 5 },
  { id: 'right', name: 'Right pill', box: [144, 117, 94, 26], pad: 5 },
  { id: 'card', name: 'Card', box: [42, 162, 176, 50], pad: 7, card: true,
    settles: { when: ['left', 'right'], box: [42, 153, 176, 50] } }
];

// For the settings page's preview, the wordings the watch falls back through as room runs out (src/c/comps.c),
// at rest and on a tap (`tapped`); the page shows the first that fits a spot, cutting the last with "…".
// {AIRPORT} is the airport set on the page. tap: what a tap (More Info) shows, in words. needs: what the phone fetches. card: the card's two lines.
var COMPS = [
  { id: 'date', name: 'Date', tap: 'Sunrise and sunset', needs: 'forecast',
    rest: ['FRI 18'], tapped: ['\u2191 07:53  \u2193 16:19', '\u2193 16:19'] },
  { id: 'airport', name: 'Airport weather', tap: 'Report age, altimeter, temperature/dew point', needs: 'airport',
    rest: ['MVFR \u00b7 BKN029 > IFR 19Z', 'MVFR \u00b7 BKN029', 'MVFR'],
    tapped: ['{AIRPORT} 12m \u00b7 A2995 \u00b7 05/03', '{AIRPORT} 12m \u00b7 A2995', '{AIRPORT} 12m'] },
  { id: 'rain', name: 'Rain', tap: 'Chance of rain today', needs: 'forecast',
    rest: ['RAIN 1h 40m', '1h 40m'], tapped: ['RAIN 80%', '80%'] },
  { id: 'temp', name: 'Temperature', tap: 'High and low', needs: 'forecast',
    rest: ['43\u00b0 CLOUDY', '43\u00b0'], tapped: ['H47 L38'] },
  { id: 'sun', name: 'Sunrise and sunset', tap: 'Time to the next', needs: 'forecast',
    rest: ['\u2191 07:53  \u2193 16:19', '\u2193 16:19'], tapped: ['SUNSET IN 2h 5m', 'SET 2h 5m', '2h 5m'] },
  { id: 'event', name: 'Next event', tap: 'The event after', needs: 'forecast',
    rest: ['16:00 Standup'], tapped: ['SAT 09:30 Design review'],
    card: { rest: ['16:00 in 5h 20m', 'Standup'], tapped: ['SAT 09:30', 'Design review'] } },
  { id: 'battery', name: 'Battery', tap: 'Phone battery',
    rest: ['WATCH 80%', 'BATT 80%', '80%'], tapped: ['PHONE 64%', '64%'] },
  { id: 'wind', name: 'Wind', tap: 'Altimeter and the report\u2019s age', needs: 'airport',
    rest: ['WIND 18012G20', '18012G20'], tapped: ['A2995 \u00b7 12m', 'A2995'] },
  { id: 'steps', name: 'Steps', tap: 'Distance and calories',
    rest: ['4,210 STEPS', '4,210'], tapped: ['3.4 KM \u00b7 210 KCAL', '3.4 KM'] }
];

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

// The hour and minute hands' colours, in the watch's HandColor order (src/c/draw.h), and how they look
// on the settings page (`at`: the colour an unlit glance sees).
var HANDS = [
  { id: 'amber', name: 'Amber', sub: 'The Hybrid\u2019s colour', at: '#ffaa00' },
  { id: 'yellow', name: 'Yellow', sub: 'Brighter without the backlight, and still warm', at: '#ffff00' },
  { id: 'white', name: 'White', sub: 'The brightest without the backlight', at: '#ffffff' },
  { id: 'auto', name: 'White when the light\u2019s off', sub: 'Amber while the backlight is on', at: '#ffffff' }
];

// The gestures, in the watch's Gesture order (src/c/draw.h), and the actions that each take one of them.
var GESTURES = [
  { id: 'swipe', name: 'Swipe', sub: 'Across the lit screen, any way' },
  { id: 'double_tap', name: 'Double tap', sub: 'Two quick taps' },
  { id: 'flicks', name: 'Two wrist flicks', sub: 'The first lights the screen as usual; flick again right after' },
  { id: 'hold', name: 'Press and hold', sub: 'A finger on the lit screen for a moment' },
  { id: 'off', name: 'Off' }
];
var ACTIONS = [
  { id: 'more', name: 'More Info', does: 'brings up More Info', off: 'The face stays as it is at rest',
    title: 'More Info, for a minute' },
  { id: 'hide', name: 'Hide the hands', does: 'hides the hands', off: 'The hands always show',
    title: 'Hide the hands, for 5 seconds' }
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

// What the phone has to fetch for this layout: { airport, forecast }.
function needs(layout) {
  var out = { airport: false, forecast: false };
  SPOTS.forEach(function (s) {
    var c = comp(layout[s.id]);
    if (c && c.needs) out[c.needs] = true;
  });
  return out;
}

module.exports = { SPOTS: SPOTS, COMPS: COMPS, TEXT: TEXT, RINGS: RINGS, HANDS: HANDS, GESTURES: GESTURES, ACTIONS: ACTIONS,
  DEFAULT_LAYOUT: DEFAULT_LAYOUT, comp: comp, fits: fits,
  normalized: normalized, layoutText: layoutText, needs: needs };
