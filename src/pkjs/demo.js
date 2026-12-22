// Sample data for screenshots and the emulator: rain starting soon, an MVFR report turning IFR, two events.
var pills = require('./pills');
var runways = require('./runways');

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
    windDirection: 210, windSpeed: 12, windGust: 20, altimeter: 1014.2, temperature: 5, dewpoint: 3,
    trend: { category: 'IFR', at: Math.ceil((now + 60) / 3600) * 3600 } // the next hour: "IFR 13Z"
  };
  // MVFR, IFR from the next hour for three hours, MVFR, then VFR to the end of a day's forecast.
  var groups = [
    { timeFrom: hour, clouds: [{ cover: 'BKN', base: 2900 }], visib: 10, wdir: 210, wspd: 12, wgst: 20 },
    { timeFrom: hour + 3600, fcstChange: 'FM', clouds: [{ cover: 'OVC', base: 800 }], visib: 4, wdir: 250, wspd: 15, wgst: 25 },
    { timeFrom: hour + 4 * 3600, fcstChange: 'FM', clouds: [{ cover: 'OVC', base: 1800 }], visib: 6, wdir: 230, wspd: 10 },
    { timeFrom: hour + 7 * 3600, fcstChange: 'FM', clouds: [{ cover: 'SCT', base: 4000 }], visib: '6+', wdir: 200, wspd: 6 }
  ];
  var paine = runways.ends({ magdec: '16E', runways: [{ id: '16R/34L', dimension: '9010x150', alignment: 179 }] });
  var crosswinds = runways.timeline(paine, null, { fcsts: groups, validTimeTo: hour + 24 * 3600 });
  var rainStart = now - 600, rainEnd = now + 6000; // falling now: "RAIN 1h 40m"
  return {
    WX: pills.encode(pills.airport(report, 'KPAE')),
    WX2: pills.encode(pills.airportMore(report, 'KPAE')),
    WIND: pills.encode(pills.wind(report)),
    WIND2: pills.encode(pills.windMore(report)),
    RWY: pills.encode(pills.runway(report, paine, crosswinds, 15, now)),
    RWY2: pills.encode(pills.runwayMore(report, paine)),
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
    TAPE: pills.encode(pills.tape(groups, 'MVFR', now, hour + 24 * 3600))
  };
}

module.exports = { message: message };
