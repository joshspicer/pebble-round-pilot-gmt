// The face's spots and the complications that can go in them: the settings page, the phone's fetching and
// the watch (src/c/comps.h, which knows the same ids) all work from this list. Adding a complication: an
// entry here and a case in comps.c.
var SPOTS = [
  { id: 'top', name: 'Top pill' },
  { id: 'wide', name: 'Wide pill' },
  { id: 'left', name: 'Left pill' },
  { id: 'right', name: 'Right pill' },
  { id: 'card', name: 'Card', card: true }
];

// sample: how it reads at rest; more: what a flick (More Info) shows instead; needs: what the phone fetches.
var COMPS = [
  { id: 'date', name: 'Date', sample: 'FRI 18', more: 'Sunrise and sunset', needs: 'forecast' },
  { id: 'airport', name: 'Airport weather', sample: 'MVFR · BKN029 > IFR 19Z',
    more: 'Report age, altimeter, temperature/dew point', needs: 'airport' },
  { id: 'rain', name: 'Rain', sample: 'RAIN 1h 40m', more: 'Chance of rain today', needs: 'forecast' },
  { id: 'temp', name: 'Temperature', sample: '43° CLOUDY', more: 'High and low', needs: 'forecast' },
  { id: 'sun', name: 'Sunrise and sunset', sample: '↑ 07:53  ↓ 16:19', more: 'Time to the next',
    needs: 'forecast' },
  { id: 'event', name: 'Next event', sample: '16:00 Standup', more: 'The event after', needs: 'forecast',
    card: true },
  { id: 'battery', name: 'Battery', sample: 'WATCH 80%', more: 'Phone battery' },
  { id: 'steps', name: 'Steps', sample: '4,210 STEPS', more: 'Distance and calories' }
];

var DEFAULT_LAYOUT = { top: 'date', wide: 'airport', left: 'rain', right: 'temp', card: 'event' };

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

module.exports = { SPOTS: SPOTS, COMPS: COMPS, DEFAULT_LAYOUT: DEFAULT_LAYOUT, comp: comp, fits: fits,
  normalized: normalized, layoutText: layoutText, needs: needs };
