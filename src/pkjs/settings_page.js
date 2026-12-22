// The settings page the Pebble app opens for the face. Its top is a preview of the round face: tap a spot to pick
// what it shows from the complications that fit there (catalog.js). The rest, in the order of the page: the time,
// the ring, the status icons, the gestures and the weather. Save returns everything (settings_shell.js).
var shell = require('./settings_shell');

var STYLE = [
  '.hint{color:var(--muted);font-size:14px;text-align:center;margin:10px 0 0}',
  '#face{position:relative;width:min(300px,84vw);aspect-ratio:1;margin:0 auto;border-radius:50%;',
  'background:#000;box-shadow:0 0 0 6px #8e8e93,0 0 0 9px #3a3a3c;overflow:hidden;font-weight:700;',
  '-webkit-user-select:none;user-select:none}',
  '.spot{position:absolute;display:flex;align-items:center;justify-content:center;border:2px solid #555;',
  'color:#bbb;background:#000;border-radius:999px;white-space:nowrap;overflow:hidden;cursor:pointer;',
  'font-family:-apple-system,system-ui,sans-serif;transition:color .2s,border-color .2s}',
  '.tape{position:relative;align-self:stretch;flex:1}.tape i,.tape b{position:absolute;top:62%;height:20%}',
  '.tape b{width:1px;background:#000}.tape span{position:absolute;top:2%;transform:translateX(-50%);color:inherit}',
  '.tape:before{content:"";position:absolute;left:0;top:55%;height:34%;width:2px;background:currentColor}',
  '.fit{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '#face.more .spot{color:#fff;border-color:#aaa}#face.more .num{color:#3fa9f5}',
  '#mode{display:flex;width:fit-content;margin:0 auto 14px;background:var(--card);border-radius:9px;padding:2px}',
  '#mode button{font:600 13px -apple-system,sans-serif;border:0;background:none;color:var(--muted);',
  'padding:6px 14px;border-radius:7px}#mode button.on{background:var(--accent);color:#fff}',
  '.spot.card{border-radius:10px;flex-direction:column;line-height:1.2}',
  '.spot.empty{border-style:dashed;color:#555}.spot.sel{border-color:var(--accent);color:#fff;',
  'box-shadow:0 0 0 2px rgba(10,132,255,.45)}',
  '.num{position:absolute;color:#1f6f9f;transform:translate(-50%,-50%);font-family:-apple-system,sans-serif}',
  '.num.dot{width:2px;height:2px;border-radius:50%;background:#1f6f9f}.num.gmt{color:#00aaff}',
  '.num.local{color:#aa5500}.num.tick{background:#aa5500;border-radius:1px}',
  '#face.more .num.local{color:#ffaa00}#face.more .num.tick{background:#ffaa00}',
  '.hand{position:absolute;left:50%;top:50%;transform-origin:0 50%;border-radius:4px;pointer-events:none;',
  'box-shadow:0 0 0 2px #000}.hand.dot{border-radius:50%;margin:0;transform:none}',
  '.time{position:absolute;left:0;right:0;display:flex;align-items:center;justify-content:center;pointer-events:none}',
  '.time span{color:#00aaff;text-align:center;line-height:1.25}.digital .hands,#fill{display:none}.digital #fill{display:block}',
  '.chip{font-size:12px;font-weight:700;border:1.5px solid var(--line);border-radius:999px;padding:3px 8px;',
  'display:block;color:var(--muted);max-width:42%;flex:none}.chip.strip{display:flex;width:104px;height:26px}',
  '.sub.also{color:var(--accent)}.link{display:block;margin:10px auto 0;font:15px -apple-system,sans-serif;',
  'background:none;border:0;color:var(--accent);padding:8px}'
].join('');

// Runs in the page, as source text: keep it to what an older web view understands (no arrows or let).
function pageScript(CAT, S) {
  var layout = S.layout, selected = 'top', mode = 'rest', ring = S.ring || 'gmt', time = S.time;
  var hands = S.hands || 'amber';
  var picked = { more: S.more, hide: S.hide }; // each action's gesture (catalog.js ACTIONS)
  var face = document.getElementById('face');
  // The preview's GMT hand, in degrees: 09:20 on the 24-hour ring, clear of the pills; in digits, the 18:08 they say.
  function gmtAngle() { return time === 'digital' ? 272 : 140; }

  function comp(id) {
    for (var i = 0; i < CAT.COMPS.length; i++) if (CAT.COMPS[i].id === id) return CAT.COMPS[i];
    return null;
  }
  function spot(id) {
    for (var i = 0; i < CAT.SPOTS.length; i++) if (CAT.SPOTS[i].id === id) return CAT.SPOTS[i];
    return null;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // A complication's wordings with the page's airport in them.
  function words(alts) {
    var id = document.getElementById('airport').value.trim().toUpperCase() || 'KPAE';
    return alts.map(function (t) { return t.replace(/\{AIRPORT\}/g, id); });
  }

  // The names of the other spots that show `id`, for the picker ("Also in the card").
  function elsewhere(id) {
    return CAT.SPOTS.filter(function (s) { return s.id !== selected && layout[s.id] === id; })
      .map(function (s) { return s.name.toLowerCase(); });
  }

  function overlaps(a, b) { return a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]; }

  // The page's font size that draws text as wide as the watch does (catalog.js TEXT), at scale k. Measured at
  // about that size and refined once: system fonts change their cut with size, so widths don't scale.
  function textPx(k) {
    var probe = el('span', '', CAT.TEXT.sample), want = CAT.TEXT.width * k, px = 12 * k;
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
    face.appendChild(probe);
    for (var i = 0; i < 2; i++) {
      probe.style.fontSize = px + 'px';
      px *= want / probe.getBoundingClientRect().width;
    }
    face.removeChild(probe);
    return px;
  }

  // Where a spot goes in this layout: its box, or where it settles when the spots it leans on are empty.
  function box(s) {
    if (time === 'digital') return s.digital;
    var settled = s.settles && s.settles.when.every(function (id) { return !layout[id]; });
    return settled ? s.settles.box : s.box;
  }

  function isDefault() {
    return CAT.SPOTS.every(function (s) { return layout[s.id] === CAT.DEFAULT_LAYOUT[s.id]; });
  }

  // Show the first of `alts` that fits `box`, as the watch does (comps.c text_piece); the last is cut with "…".
  // `size` sets the line's own font size. Whether one fitted.
  function fit(box, alts, size) {
    var span = el('span', 'fit');
    if (size) span.style.fontSize = size + 'px';
    box.appendChild(span);
    var range = document.createRange(), cs = getComputedStyle(box);
    for (var i = 0; i < alts.length; i++) {
      span.textContent = alts[i];
      // The text's exact width against the room inside the box (scrollWidth rounds, and the box clips).
      range.selectNodeContents(span);
      var room = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (range.getBoundingClientRect().width <= room + 0.5) return true;
    }
    return false;
  }

  // The forecast tape as tape.c draws it: categories in a strip from now, cut and labelled as often as room allows.
  var CATEGORY = { rest: { VFR: '#55aa55', MVFR: '#55aaaa', IFR: '#aa5555', LIFR: '#aa55aa' },
    more: { VFR: '#00ff00', MVFR: '#00aaff', IFR: '#ff0000', LIFR: '#ff00ff' } };
  function tape(d, t, k) {
    var strip = el('div', 'tape'), at = 0, step = 1;
    d.appendChild(strip);
    var w = strip.clientWidth;
    [1, 2, 3, 6, 12].some(function (s) { step = s; return s * w / t.hours >= 26 * k; });
    t.spans.forEach(function (s) {
      var seg = el('i');
      seg.style.cssText = 'left:' + at / t.hours * 100 + '%;width:' + s[1] / t.hours * 100 + '%;background:' +
        CATEGORY[mode][s[0]];
      strip.appendChild(seg);
      at += s[1];
    });
    for (var h = 1; h < t.hours; h++) {
      var x = (h - 0.1) / t.hours * 100, zulu = (19 + h - 1) % 24; // the sample's first whole hour: 19Z
      if (zulu % step) continue;
      var cut = el('b');
      cut.style.left = x + '%';
      strip.appendChild(cut);
      var label = el('span', '', (zulu < 10 ? '0' : '') + zulu + 'Z');
      label.style.cssText = 'left:' + x + '%;font-size:' + 10 * k + 'px';
      strip.appendChild(label);
    }
  }

  function drawFace() {
    var k = face.clientWidth / 260;
    face.innerHTML = '';
    face.className = mode;
    // The ring as hands.c draws it (catalog.js RINGS): blue for GMT, amber for the 12-hour dial.
    var gmt = gmtAngle(), gmtHour = Math.floor(gmt / 15) || 24;
    for (var h = 1; h <= 24; h++) {
      var a = h / 24 * 2 * Math.PI, n, r = 123;
      var now = h === gmtHour && (ring !== 'gmt' || time === 'digital');
      if (now || (ring === 'gmt' && h % 2 === 0)) {
        n = el('div', 'num' + (now ? ' gmt' : ''), String(h));
        r = 119;
      } else if (ring === 'local_ticks' && h % 2 === 0) {
        n = el('div', 'num tick');
        n.style.width = 2 * k + 'px';
        n.style.height = 8 * k + 'px';
        n.style.transform = 'translate(-50%,-50%) rotate(' + h * 15 + 'deg)';
        r = 121.5;
      } else if (ring === 'local_numerals' && h % 2 === 0) {
        n = el('div', 'num local', String(h / 2));
        r = 119;
      } else n = el('div', 'num dot');
      n.style.left = (130 + Math.sin(a) * r) * k + 'px';
      n.style.top = (130 - Math.cos(a) * r) * k + 'px';
      n.style.fontSize = 10 * k + 'px';
      face.appendChild(n);
    }
    var px = textPx(k), at = {};
    CAT.SPOTS.forEach(function (s) { at[s.id] = box(s); });
    // An empty spot whose room another has settled into offers its "+" where that one came from.
    CAT.SPOTS.forEach(function (e) {
      if (layout[e.id]) return;
      CAT.SPOTS.forEach(function (s) {
        if (s.settles && at[s.id] === s.settles.box && overlaps(at[s.id], at[e.id])) {
          at[e.id] = s.grows ? [130 - s.grows / 2, s.box[1], s.grows, s.box[3]] : s.box;
        }
      });
    });
    CAT.SPOTS.forEach(function (s) {
      var b = at[s.id], c = comp(layout[s.id]), d = el('div', 'spot' + (s.card ? ' card' : ''));
      if (s.id === selected) d.className += ' sel';
      if (!c) d.className += ' empty';
      d.style.top = b[1] * k + 'px';
      d.style.height = b[3] * k + 'px';
      d.style.fontSize = px + 'px';
      d.style.padding = '0 ' + Math.max(0, s.pad * k - 2) + 'px'; // less the 2 px border
      if (s.grows && c) { // sized to what it shows, between its least and most width (draw.c)
        d.style.left = '50%';
        d.style.transform = 'translateX(-50%)';
        d.style.minWidth = s.grows * k + 'px';
        d.style.maxWidth = b[2] * k + 'px';
      } else {
        d.style.left = b[0] * k + 'px';
        d.style.width = b[2] * k + 'px';
      }
      d.onclick = function () { selected = s.id; render(); };
      face.appendChild(d);
      if (!c) fit(d, ['+']);
      else if (s.card) {
        var lines = words(c.card[mode]);
        fit(d, [lines[0]]);
        // The title in the larger font, else the smaller, as the watch does (draw.c card).
        if (!fit(d, [lines[1]], px * CAT.TEXT.title)) { d.removeChild(d.lastChild); fit(d, [lines[1]], px); }
      } else if (c.tape) tape(d, c.tape[mode], k);
      else fit(d, words(c[mode]));
    });
    // Hands at 10:08, as watch photos show them, drawn as hands.c draws them: the GMT hand first with the dot
    // at its tip, then the hour and minute hands, then the cap over the hub. They let taps through to the spots.
    function dot(angle, r, size, color) {
      var d = el('div', 'hand dot'), rad = angle * Math.PI / 180;
      d.style.width = d.style.height = 2 * size * k + 'px';
      d.style.left = (130 + Math.sin(rad) * r - size) * k + 'px';
      d.style.top = (130 - Math.cos(rad) * r - size) * k + 'px';
      d.style.background = color;
      face.appendChild(d);
    }
    var color = CAT.HANDS.filter(function (h) { return h.id === hands; })[0].at;
    if (time === 'digital') { // the digits as draw.c time_row has them
      var row = el('div', 'time', '10:08'), zone = el('span', '', 'GMT');
      row.style.cssText = 'top:' + 84 * k + 'px;height:' + 44 * k + 'px;gap:' + 8 * k + 'px;color:' + color + ';font-size:' + 46 * k + 'px';
      zone.style.fontSize = px + 'px';
      zone.appendChild(el('br'));
      zone.appendChild(document.createTextNode('18:08'));
      row.appendChild(zone);
      face.appendChild(row);
      return;
    }
    var w = document.getElementById('bold').checked ? 10 : 7;
    [[gmt, 106, 3, '#00aaff'], [304, 64, w, color], [48, 104, w, color]].forEach(function (hd, i) {
      var d = el('div', 'hand');
      d.style.width = hd[1] * k + 'px';
      d.style.height = hd[2] * k + 'px';
      d.style.marginTop = -hd[2] * k / 2 + 'px';
      d.style.background = hd[3];
      d.style.transform = 'rotate(' + (hd[0] - 90) + 'deg)';
      face.appendChild(d);
      if (i === 0) dot(hd[0], hd[1], 4, hd[3]);
    });
    dot(0, 0, Math.floor(w / 2) + 5, color);
  }

  function drawPicker() {
    var s = spot(selected), list = document.getElementById('picker');
    document.getElementById('picking').textContent = s.name + ' shows';
    list.innerHTML = '';
    var options = [{ id: '', name: 'Nothing', info: 'Leave this spot empty' }];
    CAT.COMPS.forEach(function (c) { if (s.card ? c.card : true) options.push(c); });
    options.forEach(function (c) {
      var row = el('button', 'row'), text = el('div', 'text'), chip;
      row.appendChild(el('div', 'check', layout[selected] === c.id ? '✓' : ''));
      text.appendChild(el('div', '', c.name));
      text.appendChild(el('div', 'sub', c.id ? 'More Info: ' + c.info : c.info));
      var also = c.id ? elsewhere(c.id) : [];
      if (also.length) text.appendChild(el('div', 'sub also', 'Also in the ' + also.join(' and the ')));
      row.appendChild(text);
      row.onclick = function () { layout[selected] = c.id; render(); };
      list.appendChild(row);
      if (c.id && !s.card) {
        chip = el('span', 'chip' + (c.tape ? ' strip' : ''));
        row.appendChild(chip);
        if (c.tape) tape(chip, c.tape[mode], 0.8);
        else fit(chip, words(c[mode]));
      }
    });
  }

  // An action's gestures: one each, so picking one another action has moves it here, and that one goes off.
  function drawGestures(action) {
    var other = CAT.ACTIONS.filter(function (a) { return a.id !== action.id; })[0];
    function moves(id) { return picked[other.id] === id && !(other.id === 'hide' && time === 'digital'); }
    drawChoices(action.id, CAT.GESTURES.map(function (g) {
      var sub = g.id === 'off' ? action.off : moves(g.id) ? 'Now ' + other.does + ': picking it moves it here' : g.sub;
      return { id: g.id, name: g.name, sub: sub };
    }), picked[action.id], function (id) {
      if (id !== 'off' && picked[other.id] === id) picked[other.id] = 'off';
      picked[action.id] = id;
    });
  }

  // A list of choices to pick one of, like the spots' (catalog.js RINGS, GESTURES).
  function drawChoices(id, choices, chosen, pick) {
    var list = document.getElementById(id);
    list.innerHTML = '';
    choices.forEach(function (r) {
      var row = el('button', 'row'), text = el('div', 'text');
      row.appendChild(el('div', 'check', chosen === r.id ? '\u2713' : ''));
      text.appendChild(el('div', '', r.name));
      if (r.sub) text.appendChild(el('div', 'sub', r.sub));
      row.appendChild(text);
      row.onclick = function () { pick(r.id); render(); };
      list.appendChild(row);
    });
  }

  function drawMode() {
    var b = document.querySelectorAll('#mode button');
    for (var i = 0; i < b.length; i++) b[i].className = b[i].getAttribute('data-mode') === mode ? 'on' : '';
  }

  function render() {
    document.body.className = time;
    drawMode();
    drawFace();
    drawPicker();
    drawChoices('ring', CAT.RINGS, ring, function (id) { ring = id; });
    drawChoices('times', CAT.TIMES, time, function (id) { time = id; });
    CAT.ACTIONS.forEach(drawGestures);
    document.getElementById('restore').style.display = isDefault() ? 'none' : '';
  }

  document.getElementById('restore').onclick = function () {
    CAT.SPOTS.forEach(function (s) { layout[s.id] = CAT.DEFAULT_LAYOUT[s.id]; });
    render();
  };
  document.getElementById('airport').oninput = render;
  document.getElementById('bold').onchange = render;

  var modes = document.querySelectorAll('#mode button');
  for (var i = 0; i < modes.length; i++) {
    modes[i].onclick = function () { mode = this.getAttribute('data-mode'); render(); };
  }

  ['fahrenheit', 'seconds', 'bold', 'icons', 'demo'].forEach(function (k) {
    document.getElementById(k).checked = !!S[k];
  });
  document.getElementById('airport').value = S.airport || '';
  function menu(id, options, chosen) {
    options.forEach(function (o) {
      var e = el('option', '', o.name);
      e.value = o.id;
      document.getElementById(id).appendChild(e);
    });
    document.getElementById(id).value = chosen;
  }
  menu('limit', CAT.LIMITS, S.limit);
  menu('hands', CAT.HANDS, hands);
  document.getElementById('hands').onchange = function () { hands = this.value; render(); };
  document.getElementById('save').onclick = function () {
    var v = { airport: document.getElementById('airport').value, limit: document.getElementById('limit').value, layout: layout,
      ring: ring, time: time, hands: hands, more: picked.more, hide: picked.hide };
    ['fahrenheit', 'seconds', 'bold', 'icons', 'demo'].forEach(function (k) {
      v[k] = document.getElementById(k).checked;
    });
    finish(v);
  };
  window.onresize = drawFace;
  render();
}

// A setting's row: its name, a line of help, and its control.
function row(label, sub, control, cls) {
  return '<label class="row ' + (cls || '') + '"><div class="text"><div>' + label + '</div>' +
    (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>' + control + '</label>';
}
function toggle(id, label, sub, cls) { return row(label, sub, '<input type="checkbox" id="' + id + '">', cls); }
function menu(id, label, sub) { return row(label, sub, '<select id="' + id + '"></select>'); }
function group(rows) { return '<div class="group">' + rows + '</div>'; }

// Rows of class "hands" hide while the time is in digits.
var BODY = '<div id="mode"><button data-mode="rest">At rest</button><button data-mode="more">More Info</button></div>' +
  '<div id="face"></div><p class="hint">Tap a spot on the face to choose what it shows.</p>' +
  '<p class="hint" id="fill">On the watch, the rows of empty spots close up.</p>' +
  '<h2 id="picking"></h2><div class="group" id="picker"></div>' +
  '<button id="restore" class="link">Restore the default layout</button>' +
  '<h2>Time</h2>' + group('<div id="times"></div>' +
    menu('hands', 'Colour', 'Yellow and white are easier to see with the light off') +
    toggle('bold', 'Bolder hands', '', 'hands') + toggle('seconds', 'Second hand', 'Off saves battery', 'hands')) +
  '<h2>Ring</h2><div class="group" id="ring"></div>' +
  '<h2>Status icons</h2>' + group(toggle('icons', 'Under the card', 'Notifications, Quiet Time, alarm, battery, music, connection')) +
  '<h2>More Info, for a minute</h2><div class="group" id="more"></div>' +
  '<div class="hands"><h2>Hide the hands, for 5 seconds</h2><div class="group" id="hide"></div></div>' +
  '<h2>Weather</h2>' + group(
    row('Airport', 'ICAO code, such as KPAE', '<input type="text" id="airport" maxlength="4" autocapitalize="characters" ' +
      'autocomplete="off" spellcheck="false" placeholder="ICAO">') +
    menu('limit', 'Your crosswind limit', 'Runway crosswind turns amber from it, gusts included') +
    toggle('fahrenheit', 'Fahrenheit', 'If the watch doesn\u2019t say which it uses')) +
  '<h2>Other</h2>' + group(toggle('demo', 'Sample data', 'A made-up day, for screenshots'));

function url(settings, catalog) { return shell.url('Pilot Briefing GMT', STYLE, BODY, pageScript, [catalog, settings]); }

module.exports = { url: url };
