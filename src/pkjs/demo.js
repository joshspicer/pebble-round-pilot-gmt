// Sample data for screenshots and the emulator: rain starting soon, an MVFR report turning IFR, two events.
var pills = require('./pills');

// A December day's sunrise (07:53) and sunset (16:19), today and tomorrow, in the phone's zone.
function sun(now) {
  var out = [];
  [0, 1].forEach(function (day) {
    [[7, 53, 'Sunrise'], [16, 19, 'Sunset']].forEach(function (e) {
      var d = new Date(now * 1000);
      d.setDate(d.getDate() + day);
      d.setHours(e[0], e[1], 0, 0);
      out.push([Math.floor(d.getTime() / 1000), e[2]]);
    });
  });
  return out;
}

function message(now) {
  now = Math.floor(now);
  var hour = Math.floor(now / 3600) * 3600, until = hour + 4 * 3600;
  var report = {
    category: 'MVFR', observed: now - 300, ceiling: 2900, ceilingCover: 'BKN', visibility: 10,
    windDirection: 180, windSpeed: 12, windGust: 20, altimeter: 1014.2, temperature: 5, dewpoint: 3,
    trend: { category: 'IFR', at: Math.ceil((now + 60) / 3600) * 3600 } // the next hour: "IFR 13Z"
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
    EVENTS: pills.encode([[now + 5 * 3600 + 1200, 'Fly KPAE-KBOI'], [now + 9 * 3600 + 1800, 'Ground school']]),
    TRIPS: pills.encode([[now + 5 * 3600 + 1200, 'KPAE:MVFR/IFR KBOI:IFR']]),
    SUN: pills.encode(sun(now)),
    TZ2: '',
    ICONS: 'phone_low,notifications:3',
    PHONE: '18',
    // MVFR, IFR from the next hour for three hours, MVFR, then VFR to the end of a day's forecast.
    TAPE: pills.encode(pills.tape([
      { timeFrom: hour, clouds: [{ cover: 'BKN', base: 2900 }], visib: 10 },
      { timeFrom: hour + 3600, fcstChange: 'FM', clouds: [{ cover: 'OVC', base: 800 }], visib: 4 },
      { timeFrom: hour + 4 * 3600, fcstChange: 'FM', clouds: [{ cover: 'OVC', base: 1800 }], visib: 6 },
      { timeFrom: hour + 7 * 3600, fcstChange: 'FM', clouds: [{ cover: 'SCT', base: 4000 }], visib: '6+' }
    ], 'MVFR', now, hour + 24 * 3600))
  };
}

module.exports = { message: message };
