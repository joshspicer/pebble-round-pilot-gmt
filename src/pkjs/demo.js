// Sample data for screenshots and the emulator, like the Hybrid's emulator shots
// (docs/face-weather-pills-emulator.png): rain starting soon, an MVFR report turning IFR, two events.
var pills = require('./pills');

function message(now) {
  now = Math.floor(now);
  var hour = Math.floor(now / 3600) * 3600, until = hour + 4 * 3600;
  var report = {
    category: 'MVFR', observed: now - 600, ceiling: 2900, ceilingCover: 'BKN', visibility: 10,
    windDirection: 180, windSpeed: 12, windGust: 20, altimeter: 1014.2, temperature: 5, dewpoint: 3,
    trend: { category: 'IFR', at: Math.ceil((now + 60) / 1800) * 1800 }
  };
  var rainStart = now - 600, rainEnd = now + 6000; // falling now: "RAIN 1h 40m"
  return {
    WX: pills.encode(pills.airport(report, 'KPAE')),
    WX2: pills.encode(pills.airportMore(report, 'KPAE')),
    WIND: pills.encode(pills.wind(report)),
    WIND2: pills.encode(pills.windMore(report)),
    RAIN: pills.encode(pills.rain([{ start: rainStart, end: rainEnd, snow: false }], until)),
    RAIN2: pills.encode([[0, 'RAIN 80%'], [until, '']]),
    TEMP: pills.encode(pills.temperature('43°', 'CLOUDY', until)),
    TEMP2: pills.encode([[0, 'H47 L38'], [until, '']]),
    EVENTS: pills.encode([[now + 5 * 3600 + 1200, 'Jet lag with JP'], [now + 26 * 3600, 'Standup']]),
    SUN: pills.encode([[now + 2 * 3600, 'Sunset'], [now + 15 * 3600, 'Sunrise']]),
    TZ2: '',
    ICONS: 'phone_low',
    PHONE: '18'
  };
}

module.exports = { message: message };
