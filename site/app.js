/* Family Dashboard. Plain ES2017 for the frame's old WebView: no modules, no ?. or ??. */
(function () {
  'use strict';

  // Some frames' clocks drift. A nightly check against internet time sets clockFix, and every
  // `new Date()` / Date.now() below adds it, so the clock, calendar, sleep and timers all agree.
  var RealDate = window.Date, clockFix = 0;
  var Date = class extends RealDate { // shadows the global Date in this file only
    constructor() {
      if (arguments.length) super(...arguments);
      else super(RealDate.now() + clockFix);
    }
    static now() { return RealDate.now() + clockFix; }
  };

  var KEY = 'fd:v1', CAL_CACHE = 'fd:cal';
  var COLORS = ['#e0684b', '#3f8f6b', '#4a74c9', '#9b59b6', '#d4a017', '#e05d9a'];
  var NOTE_COLORS = ['#fff6d8', '#ffe1e1', '#dff3e4', '#dde9ff', '#efe3ff'];
  // min / def: smallest and starting size, in grid cells [columns, rows]
  var WIDGETS = {
    calendar: { label: 'Calendar', desc: 'What’s coming up from your calendars', icon: '📅', min: [2, 2], def: [2, 4] },
    todo: { label: 'To-do list', desc: 'A checklist you tick off with a tap', icon: '✅', min: [2, 2], def: [2, 4] },
    notes: { label: 'Notes', desc: 'Sticky notes for messages and reminders', icon: '📝', min: [2, 2], def: [2, 3] },
    photos: { label: 'Photos', desc: 'A changing photo from the frame', icon: '🖼️', min: [1, 1], def: [2, 2] },
    fact: { label: 'Fun fact', desc: 'Something new to learn every day', icon: '💡', min: [2, 1], def: [2, 1] },
    word: { label: 'Word of the day', desc: 'A new word and what it means, every day', icon: '🔤', min: [2, 1], def: [2, 1] },
    timer: { label: 'Timer', desc: 'A kitchen timer with a chime', icon: '⏲️', min: [2, 1], def: [2, 1] },
    countdown: { label: 'Countdown', desc: 'Days left until a date you pick', icon: '⏳', min: [1, 1], def: [2, 1] },
    weather: { label: 'Weather', desc: 'Today’s weather and the next few days', icon: '🌤️', min: [1, 1], def: [2, 2] },
    sports: { label: 'Sports', desc: 'Today’s game, live score or next game for your teams', icon: '🏆', min: [2, 1], def: [2, 2] },
    stocks: { label: 'Stocks', desc: 'Prices and today’s change for stocks you pick', icon: '📈', min: [2, 1], def: [2, 2] },
    news: { label: 'News', desc: 'Latest headlines from news sources you pick', icon: '📰', min: [2, 1], def: [2, 2] },
    cookbook: { label: 'Cookbook', desc: 'Recipes you saved, with search', icon: '📖', min: [2, 1], def: [2, 1] },
    carousel: { label: 'Carousel', desc: 'Takes turns showing boxes you pick', icon: '🎠', min: [2, 1], def: [2, 2] }
  };
  var COLS = 6, ROWS = 4; // the home screen grid
  // Light and dark palettes per theme: [bg, card, ink, muted, line, accent]
  // Light and dark palettes per theme: [bg, card, ink, muted, line, accent]
  var THEMES = {
    cream: { name: 'Cream', light: ['#efe4d2', '#fffaf1', '#2b2622', '#857867', '#e3d5bf', '#e0684b'], dark: ['#1d1a17', '#2a2622', '#f3ece4', '#a59b92', '#3d3731', '#f08a6c'] },
    sage: { name: 'Sage', light: ['#d6e4cf', '#f4f9f1', '#22301f', '#6c7f68', '#c3d6ba', '#3f8f6b'], dark: ['#141c15', '#1f2a20', '#e6f0e4', '#93a68f', '#324133', '#6cc296'] },
    ocean: { name: 'Ocean', light: ['#cfe0f0', '#f3f8fd', '#1b2836', '#66798f', '#bad0e6', '#3d6fc4'], dark: ['#111a24', '#1b2633', '#e4eef8', '#8ea2b8', '#2c3b4c', '#7aa2ec'] },
    blush: { name: 'Blush', light: ['#f1d6dc', '#fff5f7', '#33212a', '#8f6f7b', '#e7c2cb', '#d9548f'], dark: ['#1e1519', '#2b1f25', '#f6e8ee', '#ad94a0', '#433039', '#f088b8'] },
    slate: { name: 'Slate', light: ['#d5d9df', '#f7f8fa', '#1f242a', '#6c747e', '#c2c8d0', '#4f6274'], dark: ['#131518', '#1e2126', '#eceef1', '#9aa1aa', '#343940', '#9fb0c2'] },
    night: { name: 'Night', light: ['#2a2f45', '#363c57', '#eef0fa', '#a9aecb', '#474e6e', '#f2b84b'], dark: ['#15182a', '#20243b', '#eef0fa', '#9aa0c2', '#33395a', '#f2b84b'] }
  };
  var FONTS = {
    classic: { body: '-apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif', head: '' },
    rounded: { body: 'Nunito, sans-serif', head: '' },
    elegant: { body: 'Lora, Georgia, serif', head: '' },
    handwritten: { body: 'Nunito, sans-serif', head: 'Caveat, cursive' },
    modern: { body: 'Inter, sans-serif', head: '' },
    friendly: { body: 'Quicksand, sans-serif', head: '' },
    storybook: { body: 'Merriweather, Georgia, serif', head: '' },
    fancy: { body: 'Lora, Georgia, serif', head: '"Playfair Display", Georgia, serif' },
    script: { body: 'Quicksand, sans-serif', head: '"Dancing Script", cursive' },
    marker: { body: '"Patrick Hand", sans-serif', head: '' },
    bold: { body: 'Inter, sans-serif', head: 'Oswald, sans-serif' }
  };
  var IN_KIOSK = location.host === '127.0.0.1:8765';

  function nextChristmas() {
    var now = new Date(), y = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear();
    return y + '-12-25';
  }

  function defaults() {
    return {
      name: '',
      widgets: [
        { id: 'calendar', on: true, x: 0, y: 0, w: 2, h: 4 }, { id: 'todo', on: true, x: 2, y: 0, w: 2, h: 4 },
        { id: 'notes', on: true, x: 4, y: 0, w: 2, h: 3 }, { id: 'fact', on: true, x: 4, y: 3, w: 2, h: 1 },
        { id: 'photos', on: false, x: 0, y: 0, w: 2, h: 2 }, { id: 'countdown', on: false, x: 0, y: 0, w: 2, h: 1 },
        { id: 'weather', on: false, x: 0, y: 0, w: 2, h: 2 },
        { id: 'sports', on: false, x: 0, y: 0, w: 2, h: 2 },
        { id: 'cookbook', on: false, x: 0, y: 0, w: 2, h: 1 },
        { id: 'word', on: false, x: 0, y: 0, w: 2, h: 1 },
        { id: 'news', on: false, x: 0, y: 0, w: 2, h: 2 },
        { id: 'timer', on: false, x: 0, y: 0, w: 2, h: 1 },
        { id: 'stocks', on: false, x: 0, y: 0, w: 2, h: 2 },
        { id: 'carousel', on: false, x: 0, y: 0, w: 2, h: 2 }
      ],
      cookbook: [],
      stocks: [], stockTape: false, sportsTape: false,
      news: ['nbc', 'nyt'], newsTopic: '',
      // end: when a running timer rings (ms); left: what's left while paused (ms); total: what was set.
      timer: { end: null, left: null, total: 0 },
      sports: [],
      weather: { name: '', lat: null, lon: null, unit: /^America\//.test(zoneName()) ? 'F' : 'C' },
      carousel: [],
      // Saved screens (up to 3). The live one's boxes are in widgets/carousel above; the others keep theirs here.
      screens: [{ name: 'Home' }], screen: 0,
      calendars: [], calRange: 14, todos: [], notes: [], idleMin: 3, slideSec: 20, guided: false,
      countdown: { label: 'Christmas', date: nextChristmas(), slides: false },
      theme: 'cream', accent: '', mode: 'light', nightBy: 'sun', nightFrom: 20, nightTo: 7, font: 'classic', zoom: 1,
      sleepOn: false, sleepFrom: 1380, sleepTo: 420, album: ''
    };
  }

  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* first boot or bad data */ }
    var d = defaults();
    if (!s || typeof s !== 'object') return d;
    Object.keys(d).forEach(function (k) { if (!(k in s)) s[k] = d[k]; });
    // Older versions had one note and a "note" widget.
    if (typeof s.note === 'string') {
      if (s.note.trim()) s.notes.push({ id: uid(), text: s.note, color: NOTE_COLORS[0], at: Date.now() });
      delete s.note;
    }
    s.widgets.forEach(function (w) { if (w.id === 'note') w.id = 'notes'; });
    s.widgets = fillWidgets(s.widgets);
    // Older versions stored a size name instead of a grid position: lay those out again.
    if (s.widgets.some(function (w) { return typeof w.x !== 'number'; })) {
      var placed = [];
      s.widgets.forEach(function (w) {
        var def = WIDGETS[w.id].def, min = WIDGETS[w.id].min;
        w.w = def[0]; w.h = def[1];
        var spot = w.on && (findSpot(def[0], def[1], placed) || findSpot(min[0], min[1], placed));
        if (spot) { w.x = spot.x; w.y = spot.y; w.w = spot.w; w.h = spot.h; placed.push(spot); }
        else { w.on = false; w.x = 0; w.y = 0; }
      });
    }
    delete s.size;
    return s;
  }

  // Drop boxes this build doesn't know, and add ones a newer build brought, off-screen but with a
  // position, so the layout check in load() doesn't mistake it for an old save and rearrange the screen.
  function fillWidgets(list) {
    list = list.filter(function (w) { return WIDGETS[w.id]; });
    defaults().widgets.forEach(function (dw) {
      if (!list.some(function (x) { return x.id === dw.id; })) list.push({ id: dw.id, on: false, x: 0, y: 0, w: dw.w, h: dw.h });
    });
    return list;
  }

  // ---------- grid layout ----------
  function overlap(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
  function inside(r) { return r.x >= 0 && r.y >= 0 && r.x + r.w <= COLS && r.y + r.h <= ROWS; }
  function findSpot(w, h, placed) {
    for (var y = 0; y <= ROWS - h; y++) {
      for (var x = 0; x <= COLS - w; x++) {
        var r = { x: x, y: y, w: w, h: h };
        if (!placed.some(function (p) { return overlap(p, r); })) return r;
      }
    }
    return null;
  }
  function rectOf(w) { return { x: w.x, y: w.y, w: w.w, h: w.h }; }

  // Puts `moving` at rect r. Boxes in the way move to where `moving` came from, or any free
  // spot. Returns {id: rect} for every box on screen, or null when it can't all fit.
  function arrange(moving, r, from) {
    if (!inside(r)) return null;
    var result = {}, fixed = [r], bumped = [];
    result[moving.id] = r;
    state.widgets.forEach(function (w) {
      if (!w.on || w === moving) return;
      if (overlap(w, r)) bumped.push(w);
      else { fixed.push(rectOf(w)); result[w.id] = rectOf(w); }
    });
    for (var i = 0; i < bumped.length; i++) {
      var b = bumped[i], cand = { x: from.x, y: from.y, w: b.w, h: b.h };
      if (!inside(cand) || fixed.some(function (f) { return overlap(f, cand); })) cand = findSpot(b.w, b.h, fixed);
      if (!cand) return null;
      fixed.push(cand);
      result[b.id] = cand;
    }
    return result;
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  var state = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('save failed', e); }
  }

  // Setup script can pass a calendar in the address: ?ics=<url>&calname=<name>
  (function seedFromQuery() {
    var q = {};
    location.search.replace(/^\?/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
    });
    if (q.ics && !state.calendars.some(function (c) { return c.url === q.ics; })) {
      state.calendars.push({ name: q.calname || 'Calendar', url: q.ics, color: COLORS[state.calendars.length % COLORS.length] });
      save();
    }
  })();

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function show(e) { e.classList.remove('hidden'); }
  function hide(e) { e.classList.add('hidden'); }
  var toastTimer = null;
  function toast(text, ms) {
    var t = $('toast');
    t.textContent = text;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('hidden'); }, ms || 5000);
  }
  function isOpen(id) { return !$(id).classList.contains('hidden'); }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function timeText(d) { return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function dayLabel(d) {
    var today = new Date(), tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    if (sameDay(d, today)) return 'Today';
    if (sameDay(d, tomorrow)) return 'Tomorrow';
    return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  }
  function hourLabel(h) { return new Date(2000, 0, 1, h).toLocaleTimeString([], { hour: 'numeric' }); }

  // ---------- look and feel ----------
  function isDark() {
    if (state.mode === 'dark') return true;
    if (state.mode !== 'auto') return false;
    if (state.nightBy !== 'hours') return Sun.isNight(new Date());
    var h = new Date().getHours(), from = +state.nightFrom, to = +state.nightTo;
    return from > to ? (h >= from || h < to) : (h >= from && h < to);
  }
  var appliedLook = '';
  function applyLook() {
    var theme = THEMES[state.theme] || THEMES.cream;
    var dark = isDark();
    var key = [state.theme, state.accent, dark, state.font, state.zoom].join('|');
    if (key === appliedLook) return;
    appliedLook = key;
    var p = dark ? theme.dark : theme.light, root = document.documentElement.style;
    ['--bg', '--card', '--ink', '--muted', '--line', '--accent'].forEach(function (v, i) { root.setProperty(v, p[i]); });
    if (state.accent) root.setProperty('--accent', state.accent);
    root.setProperty('--shadow', dark ? '0 2px 10px rgba(0,0,0,0.35)' : '0 2px 10px rgba(60,40,20,0.08)');
    root.setProperty('--field', dark || state.theme === 'night' ? p[1] : '#ffffff');
    var f = FONTS[state.font] || FONTS.classic;
    root.setProperty('--font', f.body);
    root.setProperty('--head-font', f.head || f.body);
    document.body.classList.toggle('dark', dark || state.theme === 'night');
    document.body.style.zoom = state.zoom;
  }

  // ---------- header ----------
  function renderHeader() {
    var h = new Date().getHours();
    var part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    var g = $('greeting'), size = 34;
    g.textContent = part + (state.name ? ', ' + state.name : '');
    // Long names or wide fonts: shrink to stay on one line rather than push the boxes down.
    g.style.fontSize = '';
    while (g.scrollWidth > g.clientWidth && size > 22) g.style.fontSize = --size + 'px';
    $('today').textContent = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  }

  // ---------- widgets ----------
  var builders = {
    calendar: function (box) {
      box.addEventListener('click', openCalRange);
      box.appendChild(el('h2', 'cal-title', ''));
      box.appendChild(el('div', 'agenda', ''));
      renderAgenda();
    },
    todo: function (box) {
      box.appendChild(el('h2', null, 'To-do'));
      var add = el('button', 'todo-add', '＋ Add something…');
      add.addEventListener('click', function () {
        openTyper('New to-do', 'Add', function (text) {
          state.todos.push({ id: uid(), text: text, done: false });
          save();
          renderTodos();
        });
      });
      box.appendChild(add);
      box.appendChild(el('ul', 'todo-list'));
      var clear = el('button', 'btn ghost small todo-clear', 'Clear finished');
      clear.addEventListener('click', function () {
        state.todos = state.todos.filter(function (t) { return !t.done; });
        save();
        renderTodos();
      });
      box.appendChild(clear);
      renderTodos();
    },
    notes: function (box) {
      var head = el('div', 'widget-head');
      head.appendChild(el('h2', null, 'Notes'));
      var add = el('button', 'btn small', '+ New note');
      add.addEventListener('click', function () { openNote(null); });
      head.appendChild(add);
      box.appendChild(head);
      box.appendChild(el('div', 'note-board'));
      renderNotes();
    },
    photos: function (box) {
      box.appendChild(el('img', 'photo-frame-img'));
      box.appendChild(el('div', 'photo-empty muted', 'Photos will show here.'));
      box.addEventListener('click', startSlideshow);
      nextWidgetPhoto();
    },
    fact: function (box) {
      box.appendChild(el('h2', null, 'Fun fact'));
      box.appendChild(el('p', 'fact-text', ''));
      renderFact();
    },
    word: function (box) {
      box.appendChild(el('h2', null, 'Word of the day'));
      box.appendChild(el('div', 'wd-body'));
      renderWord();
    },
    timer: function (box) {
      box.addEventListener('click', openTimer);
      box.appendChild(el('h2', 'tm-head', 'Timer'));
      box.appendChild(el('div', 'tm-time'));
      var row = el('div', 'tm-buttons');
      var pause = el('button', 'btn small tm-pause', 'Pause'), cancel = el('button', 'btn ghost small tm-cancel', 'Cancel');
      pause.addEventListener('click', function (e) { e.stopPropagation(); pauseTimer(); });
      cancel.addEventListener('click', function (e) { e.stopPropagation(); cancelTimer(); });
      row.appendChild(pause);
      row.appendChild(cancel);
      box.appendChild(row);
      renderTimer();
    },
    countdown: function (box) {
      box.addEventListener('click', openCountdown);
      box.appendChild(el('div', 'cd-num', ''));
      box.appendChild(el('div', 'cd-label', ''));
      renderCountdown();
    },
    weather: function (box) {
      box.addEventListener('click', function () {
        if (state.weather.lat !== null && wxData) openWeatherPage(); else openWeather();
      });
      box.appendChild(el('div', 'wx-body'));
      renderWeather();
    },
    stocks: function (box) {
      box.addEventListener('click', openStocks);
      var w = state.widgets.filter(function (x) { return x.id === 'stocks' && x.on; })[0] ||
        state.widgets.filter(function (x) { return x.id === 'carousel'; })[0];
      // The scrolling tape is for one-row boxes; taller boxes keep the rows.
      if (state.stockTape && (!w || w.h === 1)) {
        box.classList.add('st-tape-box');
        box.appendChild(el('div', 'st-tape'));
      } else {
        box.appendChild(el('h2', null, 'Stocks'));
        box.appendChild(el('div', 'st-body'));
      }
      renderStocks();
    },
    news: function (box) {
      box.addEventListener('click', openNews);
      box.appendChild(el('h2', null, 'News'));
      box.appendChild(el('div', 'nw-body'));
      renderNews();
    },
    cookbook: function (box) {
      box.addEventListener('click', openCookbook);
      box.appendChild(el('h2', null, 'Cookbook'));
      box.appendChild(el('div', 'cb-title'));
      renderCookbookBox();
    },
    sports: function (box) {
      box.addEventListener('click', openSports);
      var w = state.widgets.filter(function (x) { return x.id === 'sports' && x.on; })[0] ||
        state.widgets.filter(function (x) { return x.id === 'carousel'; })[0];
      // Off unless turned on; like Stocks, the scrolling tape is only for one-row boxes.
      if (state.sportsTape && (!w || w.h === 1)) {
        box.classList.add('st-tape-box');
        var body = el('div', 'sp-body sp-tape-body');
        body.appendChild(el('div', 'st-tape sp-tape'));
        box.appendChild(body);
      } else {
        box.appendChild(el('h2', null, 'Sports'));
        box.appendChild(el('div', 'sp-body'));
      }
      renderSports();
    },
    carousel: function (box) {
      var items = carouselItems();
      if (!items.length) {
        box.classList.add('carousel-empty');
        box.appendChild(el('h2', null, 'Carousel'));
        box.appendChild(el('p', 'muted', 'Tap to pick boxes to take turns here.'));
        box.addEventListener('click', openCarouselPicker);
        return;
      }
      box.appendChild(el('div', 'carousel-slide'));
      // A footer row of its own, so the button never covers a button inside the slide.
      var foot = el('div', 'carousel-foot');
      var change = el('button', 'carousel-change', 'Change');
      change.addEventListener('click', function (e) { e.stopPropagation(); openCarouselPicker(); });
      foot.appendChild(change);
      box.appendChild(foot);
      box.addEventListener('pointerdown', function () { carouselTouched = Date.now(); });
      showCarouselItem(false);
    }
  };

  // ---------- weather (Open-Meteo: free, no account; the only thing sent is the place's coordinates) ----------
  var wxData = null;
  try { wxData = JSON.parse(localStorage.getItem('fd:wx')); } catch (e) { wxData = null; }
  var WX = { 0: ['☀️', 'Clear'], 1: ['🌤️', 'Mostly clear'], 2: ['⛅', 'Partly cloudy'], 3: ['☁️', 'Cloudy'], 45: ['🌫️', 'Fog'], 48: ['🌫️', 'Fog'],
    51: ['🌦️', 'Drizzle'], 53: ['🌦️', 'Drizzle'], 55: ['🌦️', 'Drizzle'], 56: ['🌧️', 'Freezing drizzle'], 57: ['🌧️', 'Freezing drizzle'],
    61: ['🌧️', 'Light rain'], 63: ['🌧️', 'Rain'], 65: ['🌧️', 'Heavy rain'], 66: ['🌧️', 'Freezing rain'], 67: ['🌧️', 'Freezing rain'],
    71: ['🌨️', 'Light snow'], 73: ['🌨️', 'Snow'], 75: ['❄️', 'Heavy snow'], 77: ['🌨️', 'Snow grains'], 80: ['🌦️', 'Showers'], 81: ['🌧️', 'Showers'],
    82: ['🌧️', 'Heavy showers'], 85: ['🌨️', 'Snow showers'], 86: ['🌨️', 'Snow showers'], 95: ['⛈️', 'Thunderstorms'], 96: ['⛈️', 'Thunderstorms'], 99: ['⛈️', 'Thunderstorms'] };
  function wx(code) { return WX[code] || ['🌡️', '']; }
  function zoneName() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } }
  // The frame's old Android doesn't trust Open-Meteo's new certificate, so the kiosk uses plain http.
  // Responses only ever reach the page through textContent and Math.round.
  var WX_SCHEME = IN_KIOSK ? 'http://' : 'https://';
  function refreshWeather() {
    var w = state.weather;
    if (w.lat === null) return Promise.resolve();
    var url = WX_SCHEME + 'api.open-meteo.com/v1/forecast?latitude=' + w.lat + '&longitude=' + w.lon +
      '&current=temperature_2m,weather_code,apparent_temperature,relative_humidity_2m,wind_speed_10m' +
      '&hourly=temperature_2m,weather_code,precipitation_probability' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset&timezone=auto&forecast_days=8' +
      (w.unit === 'F' ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : '');
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (d) {
      wxData = { at: Date.now(), key: w.lat + ',' + w.lon + w.unit, d: d };
      try { localStorage.setItem('fd:wx', JSON.stringify(wxData)); } catch (e) { /* cache is optional */ }
      renderWeather();
    }).catch(function () { renderWeather(); });
  }
  function renderWeather() {
    var body = document.querySelector('.wx-body');
    if (!body) return;
    body.innerHTML = '';
    var w = state.weather;
    if (w.lat === null) {
      body.appendChild(el('div', 'wx-icon', '🌤️'));
      body.appendChild(el('p', 'muted', 'Tap to set your location.'));
      return;
    }
    if (!wxData || wxData.key !== w.lat + ',' + w.lon + w.unit) { body.appendChild(el('p', 'muted', 'Getting the weather for ' + w.name + '…')); return; }
    var d = wxData.d, now = wx(d.current.weather_code);
    var main = el('div', 'wx-main'), top = el('div', 'wx-now');
    top.appendChild(el('span', 'wx-icon', now[0]));
    top.appendChild(el('span', 'wx-temp', Math.round(d.current.temperature_2m) + '°'));
    main.appendChild(top);
    body.appendChild(main);
    var desc = el('div', 'wx-desc', now[1] + ' · ');
    desc.appendChild(el('span', 'nowrap', 'H ' + Math.round(d.daily.temperature_2m_max[0]) + '° L ' + Math.round(d.daily.temperature_2m_min[0]) + '°'));
    main.appendChild(desc);
    main.appendChild(el('div', 'wx-place muted', w.name + (Date.now() - wxData.at > 3 * 3600000 ? ' (not updated lately)' : '')));
    // Bigger boxes show more: up to a week of days, a details row, and the next hours.
    var box = state.widgets.filter(function (x) { return x.id === 'weather' && x.on; })[0] ||
      state.widgets.filter(function (x) { return x.id === 'carousel'; })[0] || { w: 2, h: 2 };
    var bw = box.w, bh = box.h, daily = d.daily, cur = d.current, rain = daily.precipitation_probability_max;
    var nDays = bh === 1 ? bw + 1 : bw === 1 ? (bh >= 4 ? 7 : 4) : bw === 2 ? 4 : bw === 3 ? 5 : 7;
    if (bh >= 3 && bw >= 2 && cur.apparent_temperature != null) {
      var wind = state.weather.unit === 'F' ? ' mph' : ' km/h', facts = el('div', 'wx-details');
      [['Feels', Math.round(cur.apparent_temperature) + '°'], ['Wind', Math.round(cur.wind_speed_10m) + wind],
        ['Humidity', Math.round(cur.relative_humidity_2m) + '%'], ['Rain', (rain ? Math.round(rain[0]) : 0) + '%'],
        ['UV', daily.uv_index_max ? Math.round(daily.uv_index_max[0]) : '–'],
        ['Sunrise', daily.sunrise ? clock(daily.sunrise[0]) : '–'], ['Sunset', daily.sunset ? clock(daily.sunset[0]) : '–']].forEach(function (f) {
        var c = el('span', 'wx-fact');
        c.appendChild(el('span', 'muted', f[0] + ' '));
        c.appendChild(document.createTextNode(f[1]));
        facts.appendChild(c);
      });
      body.appendChild(facts);
    }
    if (bh >= 3 && bw >= 2 && d.hourly) {
      var hours = el('div', 'wx-hours'), from = 0, nowMs = Date.now();
      while (from < d.hourly.time.length - 1 && localTime(d.hourly.time[from + 1]) <= nowMs) from++;
      for (var k = from + 1; k <= from + Math.min(12, 2 * bw) && k < d.hourly.time.length; k++) {
        var hr = el('div', 'wx-hour');
        hr.appendChild(el('div', 'muted', clock(d.hourly.time[k], true)));
        hr.appendChild(el('div', 'wx-day-icon', wx(d.hourly.weather_code[k])[0]));
        hr.appendChild(el('div', null, Math.round(d.hourly.temperature_2m[k]) + '°'));
        if (d.hourly.precipitation_probability[k] >= 20) hr.appendChild(el('div', 'wx-rain', '💧' + d.hourly.precipitation_probability[k] + '%'));
        hours.appendChild(hr);
      }
      body.appendChild(hours);
    }
    body.classList.toggle('wx-roomy', bh >= 4 && bw >= 3);
    var days = el('div', 'wx-days' + (bw === 2 ? ' wx-compact' : ''));
    for (var i = 1; i <= nDays && i < daily.time.length; i++) {
      var p = daily.time[i].split('-'), day = el('div', 'wx-day');
      day.appendChild(el('div', 'muted', new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString([], { weekday: 'short' })));
      day.appendChild(el('div', 'wx-day-icon', wx(daily.weather_code[i])[0]));
      day.appendChild(el('div', null, Math.round(daily.temperature_2m_max[i]) + '° / ' + Math.round(daily.temperature_2m_min[i]) + '°'));
      if (bh >= 4 && bw >= 3 && rain && rain[i] >= 20) day.appendChild(el('div', 'wx-rain', '💧' + rain[i] + '%'));
      days.appendChild(day);
    }
    body.appendChild(days);
  }
  // Open-Meteo times are the place's local time with no zone, e.g. "2026-12-02T17:00".
  function localTime(t) { var m = t.split(/[-T:]/); return new Date(+m[0], +m[1] - 1, +m[2], +m[3] || 0, +m[4] || 0).getTime(); }
  function clock(t, hourOnly) {
    var m = t.split(/[-T:]/), h = +m[3], mins = m[4];
    return hourOnly ? hourLabel(h) : new Date(2000, 0, 1, h, +mins).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  // ---------- full weather page ----------
  var wxPageDay = -1;
  function openWeatherPage() {
    wxPageDay = -1;
    renderWeatherPage();
    show($('wx-page'));
  }
  function renderWeatherPage() {
    var d = wxData.d, daily = d.daily, now = wx(d.current.weather_code), top = $('wx-page-now');
    top.innerHTML = '';
    top.appendChild(el('span', 'wx-icon', now[0]));
    top.appendChild(el('span', 'wx-temp', Math.round(d.current.temperature_2m) + '°'));
    var t = el('div', 'wx-page-what');
    t.appendChild(el('div', 'wx-desc', now[1] + ' · Feels ' + Math.round(d.current.apparent_temperature) + '°'));
    t.appendChild(el('div', 'wx-place muted', state.weather.name));
    top.appendChild(t);
    var week = $('wx-week');
    week.innerHTML = '';
    for (var i = 0; i < 7 && i < daily.time.length; i++) {
      var p = daily.time[i].split('-'), b = el('button', 'wx-week-day' + (i === wxPageDay ? ' on' : ''));
      b.appendChild(el('div', 'muted', i === 0 ? 'Today' : new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString([], { weekday: 'short' })));
      b.appendChild(el('div', 'wx-day-icon', wx(daily.weather_code[i])[0]));
      b.appendChild(el('div', null, Math.round(daily.temperature_2m_max[i]) + '° / ' + Math.round(daily.temperature_2m_min[i]) + '°'));
      if (daily.precipitation_probability_max && daily.precipitation_probability_max[i] >= 20) b.appendChild(el('div', 'wx-rain', '💧' + daily.precipitation_probability_max[i] + '%'));
      b.addEventListener('click', (function (i) { return function () { wxPageDay = wxPageDay === i ? -1 : i; renderWeatherPage(); }; })(i));
      week.appendChild(b);
    }
    // The chosen day's hours (today's from now on); tapping the same day again hides them.
    var hourly = $('wx-hourly');
    hourly.innerHTML = '';
    hourly.classList.toggle('hidden', wxPageDay < 0);
    if (wxPageDay < 0 || !d.hourly) return;
    var day = daily.time[wxPageDay], nowMs = Date.now() - 3600000;
    d.hourly.time.forEach(function (h, k) {
      if (h.slice(0, 10) !== day || localTime(h) < nowMs) return;
      var c = el('div', 'wx-hour');
      c.appendChild(el('div', 'muted', clock(h, true)));
      c.appendChild(el('div', 'wx-day-icon', wx(d.hourly.weather_code[k])[0]));
      c.appendChild(el('div', null, Math.round(d.hourly.temperature_2m[k]) + '°'));
      c.appendChild(el('div', 'wx-rain', d.hourly.precipitation_probability[k] >= 20 ? '💧' + d.hourly.precipitation_probability[k] + '%' : ''));
      hourly.appendChild(c);
    });
  }
  function openWeather() {
    $('wx-results').innerHTML = '';
    $('wx-msg').textContent = state.weather.lat === null ? 'No location set yet.' : 'Showing the weather for ' + state.weather.name + '.';
    $('wx-unit').textContent = state.weather.unit === 'F' ? '°F' : '°C';
    show($('wx-dialog'));
  }
  function searchWeatherPlace() {
    hide($('wx-dialog'));
    openTyper('Your city or ZIP code', 'Search', function (text) {
      openWeather();
      $('wx-msg').textContent = 'Searching…';
      fetch(WX_SCHEME + 'geocoding-api.open-meteo.com/v1/search?count=6&language=en&name=' + encodeURIComponent(text))
        .then(function (r) { return r.json(); }).then(function (d) {
          var res = d.results || [];
          $('wx-msg').textContent = res.length ? 'Which one is it?' : 'No places found for “' + text + '”. Try just the city name.';
          res.forEach(function (r) {
            var label = r.name + (r.admin1 ? ', ' + r.admin1 : '') + (r.country ? ', ' + r.country : '');
            var b = el('button', 'add-item', label);
            b.addEventListener('click', function () {
              state.weather.name = r.name;
              state.weather.lat = r.latitude;
              state.weather.lon = r.longitude;
              save();
              hide($('wx-dialog'));
              renderWeather();
              refreshWeather();
            });
            $('wx-results').appendChild(b);
          });
        }).catch(function () { $('wx-msg').textContent = 'Couldn’t search. Check that the frame is on Wi-Fi.'; });
    });
  }

  // ---------- sports (ESPN's public score feed: no account, unofficial, so fail quietly) ----------
  // [feed path, name, icon, scoreboard filter (college boards only list ranked games without it)]
  var LEAGUES = {
    nfl: ['football/nfl', 'NFL', '🏈', ''], cfb: ['football/college-football', 'College football', '🏈', '&groups=80'],
    nba: ['basketball/nba', 'NBA', '🏀', ''], cbb: ['basketball/mens-college-basketball', 'College basketball', '🏀', '&groups=50'],
    mlb: ['baseball/mlb', 'MLB', '⚾', ''], nhl: ['hockey/nhl', 'NHL', '🏒', '']
  };
  // Same certificate problem as the weather: the frame's old Android doesn't trust ESPN's https.
  var ESPN = (IN_KIOSK ? 'http://' : 'https://') + 'site.api.espn.com/apis/site/v2/sports/';
  var spGames = {}, spNext = {}, spBoards = {}, spGot = {}, spLive = {}, spTimer = 0;
  // ESPN leaves out the CORS header on some responses (college team lists especially), so in the
  // kiosk the frame app fetches them instead of the page.
  function getJson(url) {
    return fetch(IN_KIOSK ? '/__page?u=' + encodeURIComponent(url) : url)
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  // One game from either the scoreboard or a schedule, seen from team t's side. Score is a string on
  // the scoreboard and an object in schedules.
  function logoOf(team) { return (team && (team.logo || (team.logos && team.logos[0] && team.logos[0].href))) || ''; }
  // ESPN's image server resizes logos and also answers over plain http, which the frame's old
  // Android needs; anything else goes through the kiosk.
  function logoSrc(url) {
    var m = /^https?:\/\/a\.espncdn\.com(\/i\/[^?#]+)/.exec(url);
    if (m) return (IN_KIOSK ? 'http' : 'https') + '://a.espncdn.com/combiner/i?img=' + m[1] + '&w=80&h=80';
    return IN_KIOSK ? '/__img?u=' + encodeURIComponent(url) : url;
  }
  function teamIcon(t) {
    if (!t.logo) return el('span', 'sp-icon', LEAGUES[t.lg][2]);
    var img = el('img', 'sp-icon sp-logo');
    img.alt = '';
    img.onerror = function () { img.parentNode.replaceChild(el('span', 'sp-icon', LEAGUES[t.lg][2]), img); };
    img.src = logoSrc(t.logo);
    return img;
  }
  function gameFor(ev, t) {
    var c = ev.competitions && ev.competitions[0];
    if (!c || !c.competitors) return null;
    var me = null, them = null;
    c.competitors.forEach(function (x) { if (x.team && String(x.team.id) === t.id) me = x; else them = x; });
    if (!me || !them) return null;
    // Teams followed before logos were shown pick theirs up from their games.
    if (!t.logo && logoOf(me.team)) { t.logo = logoOf(me.team); save(); }
    var st = (ev.status || c.status || {}).type || {};
    var score = function (x) { var v = x.score; return v == null ? '' : typeof v === 'object' ? (v.displayValue || '') : String(v); };
    var tv = (c.broadcasts || []).map(function (b) { return (b.names || [b.media && b.media.shortName]).join('/'); }).filter(Boolean)[0] ||
      ((c.geoBroadcasts || [])[0] && c.geoBroadcasts[0].media && c.geoBroadcasts[0].media.shortName) || '';
    var side = function (x) {
      var tm = x.team || {};
      return { name: tm.shortDisplayName || tm.abbreviation || tm.displayName || '?', abbr: tm.abbreviation || tm.shortDisplayName || '?',
        logo: logoOf(tm), score: score(x), me: x === me };
    };
    var away = me.homeAway === 'home' ? them : me, home = away === me ? them : me;
    return { at: new Date(ev.date), state: st.state || 'pre', detail: st.shortDetail || '',
      home: me.homeAway === 'home', opp: (them.team && (them.team.abbreviation || them.team.shortDisplayName)) || '?',
      mine: score(me), theirs: score(them), tv: tv, away: side(away), homeTeam: side(home) };
  }
  function refreshSports() {
    clearTimeout(spTimer);
    var teams = state.sports, now = new Date(), leagues = {};
    if (!teams.length) return;
    teams.forEach(function (t) { leagues[t.lg] = 1; });
    // Scoreboards are big (college ones list every game), so during a live game only that league reloads each minute.
    var jobs = [];
    Object.keys(leagues).forEach(function (lg) {
      if (!spLive[lg] && Date.now() - (spGot[lg] || 0) < 14 * 60000) return;
      var L = LEAGUES[lg];
      jobs.push(getJson(ESPN + L[0] + '/scoreboard?limit=400' + L[3]).then(function (d) { spBoards[lg] = d.events || []; spGot[lg] = Date.now(); }).catch(function () { /* keep the last board */ }));
    });
    teams.forEach(function (t) {
      var k = t.lg + t.id, n = spNext[k];
      if (n && Date.now() - n.got < 6 * 3600000 && (!n.game || n.game.at > now)) return;
      jobs.push(getJson(ESPN + LEAGUES[t.lg][0] + '/teams/' + t.id + '/schedule').then(function (d) {
        var next = null;
        (d.events || []).forEach(function (ev) {
          var g = gameFor(ev, t);
          if (g && g.state === 'pre' && g.at > now && (!next || g.at < next.at)) next = g;
        });
        spNext[k] = { got: Date.now(), game: next };
      }).catch(function () { /* show what we have */ }));
    });
    Promise.all(jobs).then(function () {
      var live = false;
      spLive = {};
      teams.forEach(function (t) {
        var today = null;
        (spBoards[t.lg] || []).forEach(function (ev) {
          var g = gameFor(ev, t);
          if (g && (sameDay(g.at, new Date()) || g.state === 'in')) today = g;
        });
        spGames[t.lg + t.id] = today;
        if (today && today.state === 'in') live = spLive[t.lg] = true;
      });
      renderSports();
      // Live games refresh every minute, otherwise every 15.
      spTimer = setTimeout(refreshSports, (live ? 1 : 15) * 60000);
    }).catch(function () { renderSports(); spTimer = setTimeout(refreshSports, 15 * 60000); });
  }
  function gameTime(g) {
    var t = g.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return sameDay(g.at, new Date()) ? 'Today ' + t : g.at.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' + t;
  }
  function renderSports() {
    var body = document.querySelector('.sp-body');
    if (!body) return;
    var tape = body.querySelector('.sp-tape');
    if (tape) body = tape; // tape mode: keep the tape element, fill it instead
    body.innerHTML = '';
    if (!state.sports.length) { body.appendChild(el('p', 'muted', 'Tap to pick your teams.')); return; }
    var rows = state.sports.map(function (t) {
      var today = spGames[t.lg + t.id], next = spNext[t.lg + t.id];
      return { t: t, g: today || (next && next.game), today: !!today, rank: today ? (today.state === 'in' ? 0 : 1) : next && next.game ? 2 : 3 };
    });
    rows.sort(function (a, b) { return a.rank - b.rank || (a.g && b.g ? a.g.at - b.g.at : 0); });
    if (tape) return renderSportsTape(tape, rows);
    // ESPN-app style: the two teams stacked (away on top), scores on the right, game status beside.
    rows.forEach(function (r) {
      var row = el('div', 'sp-row'), g = r.g, teams = el('div', 'sp-teams'), status = el('div', 'sp-status');
      var line = function (logo, name, score, cls) {
        var l = el('div', 'sp-line' + (cls ? ' ' + cls : ''));
        l.appendChild(teamIcon({ lg: r.t.lg, logo: logo }));
        l.appendChild(el('span', 'sp-name', name));
        if (score !== '') l.appendChild(el('span', 'sp-score', score));
        return l;
      };
      if (!g) {
        teams.appendChild(line(r.t.logo, r.t.name, '', ''));
        status.appendChild(el('div', 'muted', spNext[r.t.lg + r.t.id] ? 'No games scheduled' : 'Getting games…'));
        status.appendChild(el('div', 'muted sp-league', LEAGUES[r.t.lg][1]));
      } else {
        var scored = g.state !== 'pre', a = +g.away.score, h = +g.homeTeam.score, done = g.state === 'post';
        teams.appendChild(line(g.away.logo, g.away.name, scored ? g.away.score : '', done && a < h ? 'sp-lost' : ''));
        teams.appendChild(line(g.homeTeam.logo, g.homeTeam.name, scored ? g.homeTeam.score : '', done && h < a ? 'sp-lost' : ''));
        if (g.state === 'in') { status.appendChild(el('span', 'sp-live', 'LIVE')); status.appendChild(el('div', null, g.detail)); }
        else if (done) status.appendChild(el('div', 'sp-final', g.detail || 'Final'));
        else {
          status.appendChild(el('div', null, gameTime(g).replace(', ', ' ')));
          if (g.tv) status.appendChild(el('div', 'muted', g.tv));
        }
      }
      row.appendChild(teams);
      row.appendChild(status);
      body.appendChild(row);
    });
    setTimeout(pageSports, 0); // after the box is on screen and has a height
  }
  function renderSportsTape(tape, rows) {
    tape.innerHTML = '';
    var strip = el('div', 'st-strip');
    for (var copy = 0; copy < 2; copy++) {
      rows.forEach(function (r) {
        var g = r.g, item = el('span', 'st-item');
        if (!g) { item.appendChild(el('b', null, r.t.name + ' ')); item.appendChild(el('span', 'muted', 'No games scheduled')); }
        else if (g.state === 'pre') {
          item.appendChild(el('b', null, g.away.abbr + ' @ ' + g.homeTeam.abbr + ' '));
          item.appendChild(document.createTextNode(gameTime(g).replace(', ', ' ') + (g.tv ? ' · ' + g.tv : '')));
        } else {
          if (g.state === 'in') item.appendChild(el('span', 'sp-live', 'LIVE'));
          item.appendChild(el('b', null, g.away.abbr + ' ' + g.away.score + ' – ' + g.homeTeam.abbr + ' ' + g.homeTeam.score + ' '));
          item.appendChild(el('span', 'muted', g.detail));
        }
        strip.appendChild(item);
      });
    }
    tape.appendChild(strip);
    setTimeout(function () { tapeSpeed(strip); }, 0);
  }
  // Show only whole teams: when they don't all fit, take turns a page at a time.
  var spPage = 0;
  function pageSports() { pageRows(document.querySelector('.sp-body'), '.sp-row', spPage); }
  function pageRows(body, rowSel, n) {
    if (!body) return;
    var rows = [].slice.call(body.querySelectorAll(rowSel)), pages = [[]], used = 0;
    rows.forEach(function (r) { r.style.display = ''; });
    rows.forEach(function (r) {
      var h = r.offsetHeight, page = pages[pages.length - 1];
      if (used + h > body.clientHeight && page.length) { page = []; pages.push(page); used = 0; }
      page.push(r);
      used += h;
    });
    var show = pages[n % pages.length];
    rows.forEach(function (r) {
      r.style.display = show.indexOf(r) >= 0 ? '' : 'none';
      r.style.borderTopWidth = r === show[0] ? '0' : '';
    });
  }
  // ---------- news: headlines from the sources' public RSS feeds ----------
  var NEWS = {
    nbc: ['NBC News', 'https://feeds.nbcnews.com/nbcnews/public/news'],
    nyt: ['New York Times', 'https://rss.nytimes.com/services/xml/rss/nyt/HomePage.xml'],
    npr: ['NPR', 'https://feeds.npr.org/1001/rss.xml'],
    bbc: ['BBC News', 'https://feeds.bbci.co.uk/news/rss.xml'],
    cbs: ['CBS News', 'https://www.cbsnews.com/latest/rss/main'],
    abc: ['ABC News', 'https://abcnews.go.com/abcnews/topstories'],
    fox: ['Fox News', 'https://moxie.foxnews.com/google-publisher/latest.xml'],
    guardian: ['The Guardian', 'https://www.theguardian.com/us-news/rss'],
    google: ['Google News', 'https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en']
  };
  var newsItems = [], nwTimer = 0, nwPage = 0;
  function googleSearch(q) { return 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=en-US&gl=US&ceid=US:en'; }
  function refreshNews() {
    clearTimeout(nwTimer);
    var feeds = state.news.filter(function (k) { return NEWS[k]; }).map(function (k) { return { name: NEWS[k][0], url: NEWS[k][1] }; });
    if (state.newsTopic) feeds.push({ name: state.newsTopic, url: googleSearch(state.newsTopic) });
    var lists = [];
    Promise.all(feeds.map(function (f, i) {
      // lists[i] keeps the picked order, so the first source (the main one) leads each turn.
      return getText(f.url).then(function (xml) { lists[i] = parseFeed(xml, f.name); }).catch(function () { lists[i] = []; });
    })).then(function () {
      // Take turns between sources, newest first within each, so a busy feed can't crowd out the others.
      var mixed = [];
      for (var i = 0; mixed.length < 40 && lists.some(function (l) { return l && l[i]; }); i++) {
        lists.forEach(function (l) { if (l[i]) mixed.push(l[i]); });
      }
      if (mixed.length || !feeds.length) newsItems = mixed;
      renderNews();
      nwTimer = setTimeout(refreshNews, 15 * 60000);
    });
  }
  function getText(url) {
    return fetch(IN_KIOSK ? '/__page?u=' + encodeURIComponent(url) : url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    });
  }
  function parseFeed(xml, name) {
    var items = new DOMParser().parseFromString(xml, 'text/xml').getElementsByTagName('item'), out = [];
    [].forEach.call(items, function (it) {
      var get = function (tag) { var e = it.getElementsByTagName(tag)[0]; return e ? e.textContent.trim() : ''; };
      var title = plain(get('title')), src = get('source') || name, at = new Date(get('pubDate'));
      // Google News puts the outlet's name on the end of each headline.
      if (get('source') && title.slice(-src.length - 3) === ' - ' + src) title = title.slice(0, -src.length - 3);
      var key = get('link') || title;
      // Some feeds list the same story twice.
      if (title && !out.some(function (o) { return (o.link || o.title) === key; })) out.push({ title: title, link: get('link'), src: src, at: isNaN(at) ? null : at });
    });
    out.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    return out;
  }
  function ago(d) {
    if (!d) return '';
    var min = Math.max(0, Math.round((Date.now() - d) / 60000));
    return min < 1 ? 'just now' : min < 60 ? min + ' min ago' : min < 1440 ? Math.round(min / 60) + ' hr ago' : d.toLocaleDateString([], { weekday: 'short' });
  }
  function renderNews() {
    var body = document.querySelector('.nw-body');
    if (!body) return;
    body.innerHTML = '';
    var none = !state.news.length && !state.newsTopic ? 'Tap to pick news sources.' : !newsItems.length ? 'Getting headlines…' : '';
    if (none) { body.appendChild(el('p', 'muted', none)); return; }
    newsItems.forEach(function (n) {
      var row = el('div', 'nw-row');
      row.appendChild(el('div', 'nw-title', n.title));
      row.appendChild(el('div', 'nw-meta muted', n.src + (n.at ? ' · ' + ago(n.at) : '')));
      body.appendChild(row);
    });
    setTimeout(pageNews, 0);
  }
  function pageNews() {
    var body = document.querySelector('.nw-body');
    pageRows(body, '.nw-row', nwPage);
    if (!body) return;
    // A page holds at least one headline; in a small box a long one shrinks until it fits.
    [].forEach.call(body.querySelectorAll('.nw-row'), function (r) {
      if (r.style.display === 'none') return;
      var t = r.querySelector('.nw-title'), size = parseFloat(getComputedStyle(t).fontSize);
      while (r.offsetHeight > body.clientHeight && size > 11) t.style.fontSize = --size + 'px';
    });
  }
  var nwListPage = 0, NW_PER_PAGE = 5;
  function openNews() {
    nwListPage = 0;
    newsTab(state.news.length || state.newsTopic ? 'heads' : 'srcs');
    show($('nw-dialog'));
  }
  // The News screen has two tabs: Headlines (5 to a page) and Sources.
  function newsTab(tab) {
    hide($('nw-qr'));
    $('nw-tab-heads').classList.toggle('ghost', tab !== 'heads');
    $('nw-tab-srcs').classList.toggle('ghost', tab !== 'srcs');
    $('nw-heads').classList.toggle('hidden', tab !== 'heads');
    $('nw-srcs').classList.toggle('hidden', tab !== 'srcs');
    $('nw-pager').classList.toggle('hidden', tab !== 'heads');
    if (tab === 'srcs') renderNewsSources(); else renderNewsList();
  }
  function renderNewsList() {
    var list = $('nw-list'), pages = Math.max(1, Math.ceil(Math.min(newsItems.length, 40) / NW_PER_PAGE));
    nwListPage = Math.min(nwListPage, pages - 1);
    list.innerHTML = '';
    if (!newsItems.length) list.appendChild(el('p', 'hint', state.news.length || state.newsTopic ? 'Getting headlines…' : 'Pick a source in Sources.'));
    $('nw-page').textContent = 'Page ' + (nwListPage + 1) + ' of ' + pages;
    $('nw-prev').disabled = nwListPage === 0;
    $('nw-next').disabled = nwListPage >= pages - 1;
    newsItems.slice(nwListPage * NW_PER_PAGE, (nwListPage + 1) * NW_PER_PAGE).forEach(function (n) {
      var b = el('button', 'add-item nw-item');
      var t = el('span', 'add-text');
      t.appendChild(el('strong', null, n.title));
      t.appendChild(el('span', 'muted', n.src + (n.at ? ' · ' + ago(n.at) : '')));
      b.appendChild(t);
      b.addEventListener('click', function () { showNewsQr(n); });
      list.appendChild(b);
    });
  }
  // The frame can't show the full story, so hand it to a phone.
  function showNewsQr(n) {
    if (!n.link) return;
    var qr = qrcode(0, 'M');
    qr.addData(n.link);
    qr.make();
    $('nw-qr-code').innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
    $('nw-qr-title').textContent = n.title;
    show($('nw-qr'));
    $('nw-dialog').querySelector('.sheet-card').scrollTop = 0;
  }
  function renderNewsSources() {
    var box = $('nw-sources');
    box.innerHTML = '';
    Object.keys(NEWS).forEach(function (k) {
      var on = state.news.indexOf(k) >= 0, b = el('button', 'add-item' + (on ? ' picked' : ''));
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.appendChild(el('span', 'grow', NEWS[k][0]));
      b.appendChild(el('span', 'add-check', on ? '✓' : ''));
      b.addEventListener('click', function () {
        var i = state.news.indexOf(k);
        if (i >= 0) state.news.splice(i, 1); else state.news.push(k);
        save();
        renderNewsSources();
        refreshNews();
      });
      box.appendChild(b);
    });
    var topic = el('div', 'add-item');
    topic.appendChild(el('span', 'grow', state.newsTopic ? 'Following “' + state.newsTopic + '” (Google News)' : 'Follow a topic or town'));
    var btn = el('button', 'btn ghost', state.newsTopic ? '✕' : '+ Add');
    btn.addEventListener('click', function () {
      if (state.newsTopic) { state.newsTopic = ''; save(); renderNewsSources(); refreshNews(); return; }
      hide($('nw-dialog'));
      openTyper('A topic or town to follow (like Winston-Salem)', 'Follow', function (text) {
        state.newsTopic = text.trim().slice(0, 60);
        save();
        refreshNews();
        show($('nw-dialog'));
        newsTab('srcs');
      });
    });
    topic.appendChild(btn);
    box.appendChild(topic);
  }
  function openSports() {
    var list = $('sp-list'), tapeBtn = $('sp-tape');
    tapeBtn.textContent = state.sportsTape ? 'On' : 'Off';
    tapeBtn.classList.toggle('on', !!state.sportsTape);
    list.innerHTML = '';
    $('sp-msg').textContent = state.sports.length ? 'Tap ✕ to stop following a team.' : 'You’re not following any teams yet.';
    state.sports.forEach(function (t, i) {
      var b = el('div', 'add-item sp-picked');
      b.appendChild(teamIcon(t));
      b.appendChild(el('span', 'grow', t.name + ' · ' + LEAGUES[t.lg][1]));
      var x = el('button', 'btn ghost', '✕');
      x.addEventListener('click', function () { state.sports.splice(i, 1); save(); renderSports(); openSports(); });
      b.appendChild(x);
      list.appendChild(b);
    });
    show($('sp-dialog'));
  }
  function pickLeague() {
    var list = $('sp-list');
    list.innerHTML = '';
    $('sp-msg').textContent = 'Which league?';
    Object.keys(LEAGUES).forEach(function (lg) {
      var b = el('button', 'add-item', LEAGUES[lg][2] + '  ' + LEAGUES[lg][1]);
      b.addEventListener('click', function () { pickTeam(lg); });
      list.appendChild(b);
    });
  }
  function pickTeam(lg) {
    var list = $('sp-list'), L = LEAGUES[lg], college = !!L[3];
    list.innerHTML = '';
    $('sp-msg').textContent = 'Getting the ' + L[1] + ' teams…';
    var got = getJson(ESPN + L[0] + '/teams?limit=1000').then(function (d) {
      var teams = (((d.sports || [])[0] || {}).leagues || [{}])[0].teams || [];
      teams = teams.map(function (x) { return x.team; }).filter(function (t) { return t && t.id && t.displayName; });
      return teams.sort(function (a, b) { return a.displayName.localeCompare(b.displayName); });
    });
    var showTeams = function (match) {
      got.then(function (teams) {
        list.innerHTML = '';
        var found = teams.filter(function (t) { return !match || (t.displayName + ' ' + (t.abbreviation || '')).toLowerCase().indexOf(match) >= 0; });
        $('sp-msg').textContent = found.length ? 'Tap a team to follow it.' : 'No teams match “' + match + '”. Try a shorter name.';
        found.slice(0, 60).forEach(function (t) {
          var have = state.sports.some(function (x) { return x.lg === lg && x.id === String(t.id); });
          var b = el('button', 'add-item' + (have ? ' picked' : ''), t.displayName);
          b.disabled = have;
          b.addEventListener('click', function () {
            state.sports.push({ lg: lg, id: String(t.id), name: t.shortDisplayName || t.displayName, logo: logoOf(t) });
            save();
            openSports();
            renderSports();
            refreshSports();
          });
          list.appendChild(b);
        });
      }).catch(function () { $('sp-msg').textContent = 'Couldn’t get the teams. Check that the frame is on Wi-Fi.'; });
    };
    // College leagues have hundreds of teams, so search those by name. The typing box opens right
    // away, during the tap: Android only shows its keyboard for a field focused by a tap.
    if (college) {
      hide($('sp-dialog'));
      openTyper('Search ' + L[1] + ' teams', 'Search', function (text) { show($('sp-dialog')); showTeams(text.trim().toLowerCase()); });
    } else showTeams('');
  }

  // ---------- stocks (Yahoo Finance's public chart feed: no account, unofficial, so fail quietly) ----------
  var stData = {}, stTimer = 0, stPage = 0;
  function stockUrl(sym) { return 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?range=1d&interval=5m'; }
  // Yahoo's page doesn't allow other sites to read it, so in the kiosk the frame app fetches it.
  function getStock(sym) {
    return fetch(IN_KIOSK ? '/__page?u=' + encodeURIComponent(stockUrl(sym)) : stockUrl(sym))
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        var res = d.chart && d.chart.result && d.chart.result[0];
        if (!res || !res.meta || res.meta.regularMarketPrice == null) throw new Error('no such stock');
        var m = res.meta, prev = m.chartPreviousClose != null ? m.chartPreviousClose : m.previousClose;
        var closes = ((res.indicators && res.indicators.quote && res.indicators.quote[0] || {}).close || []).filter(function (v) { return v != null; });
        return { sym: m.symbol || sym, name: m.shortName || m.longName || '', price: m.regularMarketPrice, prev: prev, points: closes, at: Date.now() };
      });
  }
  function marketOpen() {
    var ny = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
    var mins = ny.getHours() * 60 + ny.getMinutes(), day = ny.getDay();
    return day > 0 && day < 6 && mins >= 570 && mins < 960;
  }
  function refreshStocks() {
    clearTimeout(stTimer);
    if (!state.stocks.length) return;
    Promise.all(state.stocks.map(function (s) {
      return getStock(s.sym).then(function (q) { stData[s.sym] = q; }).catch(function () { /* keep the last price */ });
    })).then(function () {
      renderStocks();
      // Every 5 minutes while the market is open, hourly otherwise.
      stTimer = setTimeout(refreshStocks, (marketOpen() ? 5 : 60) * 60000);
    });
  }
  function money(v) { return v >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(2); }
  function stockMove(q) {
    if (q.prev == null) return { up: true, text: '' };
    var ch = q.price - q.prev, pct = q.prev ? ch / q.prev * 100 : 0;
    return { up: ch >= 0, text: (ch >= 0 ? '▲' : '▼') + Math.abs(ch).toFixed(2) + ' (' + (ch >= 0 ? '+' : '−') + Math.abs(pct).toFixed(2) + '%)' };
  }
  function sparkline(q, up) {
    var pts = q.points.slice();
    if (pts.length < 2) return null;
    if (q.prev != null) pts.unshift(q.prev);
    var lo = Math.min.apply(null, pts), hi = Math.max.apply(null, pts), span = hi - lo || 1, W = 100, H = 30;
    var line = pts.map(function (v, i) { return (i / (pts.length - 1) * W).toFixed(1) + ',' + (H - 2 - (v - lo) / span * (H - 4)).toFixed(1); }).join(' ');
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), pl = document.createElementNS(ns, 'polyline');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('class', 'st-spark');
    pl.setAttribute('points', line);
    pl.setAttribute('fill', 'none');
    pl.setAttribute('stroke', up ? '#2e9d5b' : '#d93a3a');
    pl.setAttribute('stroke-width', '2');
    pl.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.appendChild(pl);
    return svg;
  }
  function renderStocks() {
    var tape = document.querySelector('.st-tape:not(.sp-tape)'), body = document.querySelector('.st-body');
    if (tape) return renderTape(tape);
    if (!body) return;
    body.innerHTML = '';
    if (!state.stocks.length) { body.appendChild(el('p', 'muted', 'Tap to add stocks by ticker, like AAPL.')); return; }
    state.stocks.forEach(function (s) {
      var q = stData[s.sym], row = el('div', 'st-row');
      var left = el('div', 'st-left');
      left.appendChild(el('div', 'st-sym', s.sym));
      left.appendChild(el('div', 'st-name muted', s.name || ''));
      row.appendChild(left);
      if (!q) { row.appendChild(el('div', 'st-right muted', 'Getting price…')); body.appendChild(row); return; }
      var mv = stockMove(q), spark = sparkline(q, mv.up);
      if (spark) row.appendChild(spark);
      var right = el('div', 'st-right');
      right.appendChild(el('div', 'st-price', money(q.price)));
      right.appendChild(el('div', 'st-move ' + (mv.up ? 'st-up' : 'st-down'), mv.text));
      row.appendChild(right);
      body.appendChild(row);
    });
    if (!marketOpen()) body.appendChild(el('div', 'st-note muted', 'Market closed'));
    setTimeout(pageStocks, 0); // after the box is on screen and has a height
  }
  // Like Sports: show whole rows only, a page at a time.
  function pageStocks() {
    var body = document.querySelector('.st-body');
    if (!body) return;
    var rows = [].slice.call(body.querySelectorAll('.st-row')), note = body.querySelector('.st-note'), pages = [[]];
    rows.forEach(function (r) { r.style.display = ''; });
    if (note) note.style.display = '';
    // "Market closed" only shows when it fits under a full row.
    var room = body.clientHeight, tallest = Math.max.apply(null, rows.map(function (r) { return r.offsetHeight; }).concat(0));
    if (note && note.offsetHeight + tallest > room) note.style.display = 'none';
    var used = note && note.style.display !== 'none' ? note.offsetHeight : 0, start = used;
    rows.forEach(function (r) {
      var h = r.offsetHeight, page = pages[pages.length - 1];
      if (used + h > room && page.length) { page = []; pages.push(page); used = start; }
      page.push(r);
      used += h;
    });
    var show = pages[stPage % pages.length];
    rows.forEach(function (r) {
      r.style.display = show.indexOf(r) >= 0 ? '' : 'none';
      r.style.borderTopWidth = r === show[0] ? '0' : '';
    });
  }
  function renderTape(tape) {
    tape.innerHTML = '';
    var strip = el('div', 'st-strip');
    if (!state.stocks.length) { tape.appendChild(el('p', 'muted st-tape-empty', 'Tap to add stocks by ticker, like AAPL.')); return; }
    // Two copies side by side, so the loop is seamless.
    for (var copy = 0; copy < 2; copy++) {
      state.stocks.forEach(function (s) {
        var q = stData[s.sym], item = el('span', 'st-item');
        item.appendChild(el('b', null, s.sym + ' '));
        if (q) {
          var mv = stockMove(q);
          item.appendChild(document.createTextNode(money(q.price) + ' '));
          item.appendChild(el('span', mv.up ? 'st-up' : 'st-down', mv.text));
        } else item.appendChild(el('span', 'muted', '…'));
        strip.appendChild(item);
      });
    }
    tape.appendChild(strip);
    setTimeout(function () { tapeSpeed(strip); }, 0);
  }
  // About 100 pixels a second, however many items. 15 steps a second instead of a smooth scroll:
  // the frame's GPU repaints every step, and this halves the processor use (measured 37% → ~20%).
  function tapeSpeed(strip) {
    var sec = Math.max(8, strip.scrollWidth / 2 / 100);
    strip.style.animationDuration = sec + 's';
    strip.style.animationTimingFunction = 'steps(' + Math.round(sec * 15) + ')';
  }
  function openStocks() {
    var list = $('st-list');
    list.innerHTML = '';
    $('st-msg').textContent = state.stocks.length ? 'Tap ✕ to remove a stock.' : 'No stocks yet.';
    state.stocks.forEach(function (s, i) {
      var b = el('div', 'add-item');
      b.appendChild(el('span', 'grow', s.sym + (s.name ? ' · ' + s.name : '')));
      var x = el('button', 'btn ghost', '✕');
      x.addEventListener('click', function () { state.stocks.splice(i, 1); save(); renderStocks(); openStocks(); });
      b.appendChild(x);
      list.appendChild(b);
    });
    var tape = $('st-tape');
    tape.textContent = state.stockTape ? 'On' : 'Off';
    tape.classList.toggle('on', !!state.stockTape);
    show($('st-dialog'));
  }
  // Company names or tickers: Yahoo's search lists matches, and a tap adds one.
  function searchStocks(text) {
    var url = 'https://query1.finance.yahoo.com/v1/finance/search?quotesCount=8&newsCount=0&q=' + encodeURIComponent(text);
    return fetch(IN_KIOSK ? '/__page?u=' + encodeURIComponent(url) : url)
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { return (d.quotes || []).filter(function (q) { return q.symbol; }); });
  }
  function addStock() {
    hide($('st-dialog'));
    openTyper('Search for a company or ticker (like Coca-Cola or KO)', 'Search', function (text) {
      text = text.trim().replace(/^\$/, '');
      openStocks();
      if (!text) return;
      var box = $('st-results');
      $('st-msg').textContent = 'Searching for “' + text + '”…';
      var offline = false;
      searchStocks(text).catch(function () {
        // Search unreachable: still allow a typed ticker.
        offline = true;
        return /^[A-Za-z0-9.\-^]{1,10}$/.test(text) ? [{ symbol: text.toUpperCase() }] : [];
      }).then(function (found) {
        box.innerHTML = '';
        if (!found.length) { $('st-msg').textContent = offline ? 'Couldn’t search right now. Type the ticker (like KO) to add it anyway.' : 'Nothing found for “' + text + '”. Try another name or ticker.'; return; }
        $('st-msg').textContent = offline ? 'Couldn’t search right now. Tap to add the ticker you typed:' : 'Tap the one you want:';
        found.forEach(function (q) {
          var b = el('button', 'add-item st-pick');
          b.appendChild(el('b', null, q.symbol));
          b.appendChild(el('span', 'grow', ' ' + (q.shortname || q.longname || '') + (q.exchDisp ? ' · ' + q.exchDisp : '')));
          b.addEventListener('click', function () { box.innerHTML = ''; addSymbol(q.symbol.toUpperCase()); });
          box.appendChild(b);
        });
      });
    });
  }
  function addSymbol(sym) {
      if (state.stocks.some(function (s) { return s.sym === sym; })) { $('st-msg').textContent = sym + ' is already on the list.'; return; }
      $('st-msg').textContent = 'Looking up ' + sym + '…';
      getStock(sym).then(function (q) {
        stData[q.sym] = q;
        state.stocks.push({ sym: q.sym, name: q.name });
        save();
        renderStocks();
        openStocks();
      }).catch(function () { $('st-msg').textContent = 'Couldn’t get a price for ' + sym + '. Try again if the frame is offline.'; });
  }

  // ---------- carousel: one box that takes turns showing other boxes ----------
  var CAROUSEL_SEC = 15, carouselIdx = 0, carouselShownAt = 0, carouselTouched = 0;
  // A box can't be in the carousel and on the home screen at once: the boxes draw into the first
  // matching element on the page, so a second copy would stay blank.
  function onScreen(id) { return state.widgets.some(function (w) { return w.id === id && w.on; }); }
  // A box only takes a turn if the carousel is at least as big as that box's smallest size.
  function fitsCarousel(id) {
    var c = state.widgets.filter(function (x) { return x.id === 'carousel'; })[0], min = WIDGETS[id].min;
    return !!c && c.w >= min[0] && c.h >= min[1];
  }
  function carouselItems() {
    return state.carousel.filter(function (id) { return WIDGETS[id] && id !== 'carousel' && !onScreen(id) && fitsCarousel(id); });
  }
  function showCarouselItem(fade) {
    var slide = document.querySelector('.carousel-slide');
    var items = carouselItems();
    if (!slide || !items.length) return;
    var draw = function () {
      var id = items[carouselIdx % items.length];
      var w = state.widgets.filter(function (x) { return x.id === 'carousel'; })[0];
      slide.className = 'carousel-slide w-' + id + ' ' + sizeClass(w);
      slide.innerHTML = '';
      builders[id](slide);
      slide.style.opacity = 1;
      carouselShownAt = Date.now();
    };
    if (!fade) { draw(); return; }
    slide.style.opacity = 0;
    setTimeout(draw, 350);
  }
  function tickCarousel() {
    if (editMode || isOpen('slideshow') || document.querySelector('.sheet:not(.hidden)')) return;
    // Hold still while someone is using a box inside it.
    if (Date.now() - carouselTouched < 30000 || Date.now() - carouselShownAt < CAROUSEL_SEC * 1000) return;
    if (carouselItems().length < 2) return;
    carouselIdx++;
    showCarouselItem(true);
  }
  function openCarouselPicker() {
    var list = $('carousel-list');
    list.innerHTML = '';
    Object.keys(WIDGETS).forEach(function (id) {
      if (id === 'carousel') return;
      var taken = onScreen(id), small = !fitsCarousel(id), on = state.carousel.indexOf(id) >= 0 && !taken && !small;
      var b = el('button', 'add-item' + (on ? ' picked' : ''));
      b.disabled = taken || small;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.appendChild(el('span', 'add-icon', WIDGETS[id].icon));
      var t = el('span', 'add-text');
      t.appendChild(el('strong', null, WIDGETS[id].label));
      t.appendChild(el('span', 'muted', taken ? 'Already on the home screen' : small ? 'Needs a taller carousel' : WIDGETS[id].desc));
      b.appendChild(t);
      b.appendChild(el('span', 'add-check', on ? '✓' : ''));
      b.addEventListener('click', function () {
        var i = state.carousel.indexOf(id);
        if (i >= 0) state.carousel.splice(i, 1); else state.carousel.push(id);
        save();
        openCarouselPicker();
      });
      list.appendChild(b);
    });
    show($('carousel-dialog'));
  }


  function sizeClass(w) {
    var area = w.w * w.h;
    return (area <= 2 ? 'size-small' : area >= 8 ? 'size-big' : 'size-mid') +
      (w.w === 1 && w.h > 1 ? ' shape-narrow' : w.h === 1 && w.w >= 3 ? ' shape-wide' : '');
  }
  function place(box, r) {
    box.style.gridColumn = (r.x + 1) + ' / span ' + r.w;
    box.style.gridRow = (r.y + 1) + ' / span ' + r.h;
  }

  function renderWidgets() {
    var root = $('widgets');
    root.innerHTML = '';
    if (editMode) {
      for (var y = 0; y < ROWS; y++) {
        for (var x = 0; x < COLS; x++) {
          var c = el('div', 'cell');
          c.setAttribute('data-x', x);
          c.setAttribute('data-y', y);
          place(c, { x: x, y: y, w: 1, h: 1 });
          root.appendChild(c);
        }
      }
    }
    if (editMode) {
      var ghost = el('div', 'edit-ghost hidden');
      ghost.id = 'edit-ghost';
      root.appendChild(ghost);
    }
    var on = state.widgets.filter(function (w) { return w.on; });
    on.forEach(function (w) {
      var box = el('section', 'widget w-' + w.id + ' ' + sizeClass(w) + (editMode && selected === w ? ' selected' : ''));
      box.setAttribute('data-id', w.id);
      place(box, w);
      root.appendChild(box);
      if (editMode) addEditChrome(box, w);
      else builders[w.id](box);
    });
    if (editMode) renderSteps();
    if (!on.length && !editMode) {
      var empty = el('section', 'widget empty', 'Nothing on the home screen. Tap the tiles button at the top to add boxes.');
      place(empty, { x: 0, y: 0, w: COLS, h: ROWS });
      root.appendChild(empty);
    }
  }

  // ---------- edit mode: move and resize boxes right on the home screen ----------
  var editMode = false, drag = null, pressTimer = null;

  function enterEdit() {
    if (editMode) return;
    editMode = true;
    document.body.classList.add('editing');
    hide($('settings'));
    renderEditBar();
    renderScreenButton();
    renderWidgets();
  }
  function exitEdit() {
    editMode = false;
    selected = null;
    drag = null;
    document.body.classList.remove('editing');
    renderWidgets();
  }
  var EDIT_HELP = 'Drag a box to move it. Tap a box to resize it, or tap two boxes to swap them.';
  function renderEditBar() {
    $('edit-msg').textContent = EDIT_HELP;
  }
  // ---------- screens: up to 3 saved layouts; only the live one is built ----------
  var MAX_SCREENS = 3, screenArmed = -1;
  function renderScreenButton() { $('edit-screens').textContent = 'Screen: ' + state.screens[state.screen].name + ' ▾'; }
  function switchScreen(i) {
    if (i === state.screen) return;
    var cur = state.screens[state.screen], next = state.screens[i];
    cur.widgets = state.widgets;
    cur.carousel = state.carousel;
    state.widgets = fillWidgets(next.widgets || defaults().widgets);
    state.carousel = next.carousel || [];
    delete next.widgets;
    delete next.carousel;
    state.screen = i;
    selected = null;
    carouselIdx = 0;
    save();
    renderScreenButton();
    renderWidgets();
  }
  function openScreens() {
    screenArmed = -1;
    renderScreens();
    show($('sc-dialog'));
  }
  function renderScreens() {
    var list = $('sc-list');
    list.innerHTML = '';
    state.screens.forEach(function (sc, i) {
      var live = i === state.screen, row = el('div', 'add-item' + (live ? ' picked' : ''));
      var pick = el('button', 'sc-pick');
      pick.appendChild(el('strong', null, sc.name));
      pick.appendChild(el('span', 'muted', live ? 'Showing now' : 'Tap to show this screen'));
      pick.addEventListener('click', function () { switchScreen(i); hide($('sc-dialog')); });
      row.appendChild(pick);
      var rename = el('button', 'btn ghost small', 'Rename');
      rename.addEventListener('click', function () { nameScreen(i); });
      row.appendChild(rename);
      if (!live) {
        var del = el('button', 'btn ghost small sc-del', screenArmed === i ? 'Delete?' : '✕');
        del.setAttribute('aria-label', 'Delete ' + sc.name);
        del.addEventListener('click', function () {
          if (screenArmed !== i) { screenArmed = i; renderScreens(); return; }
          state.screens.splice(i, 1);
          if (i < state.screen) state.screen--;
          screenArmed = -1;
          save();
          renderScreenButton();
          renderScreens();
        });
        row.appendChild(del);
      }
      list.appendChild(row);
    });
    $('sc-new').classList.toggle('hidden', state.screens.length >= MAX_SCREENS);
    $('sc-msg').textContent = state.screens.length >= MAX_SCREENS ? 'That’s the most screens (3). Delete one to make another.' : 'A new screen starts as a copy of the one showing now.';
  }
  function nameScreen(i) {
    hide($('sc-dialog'));
    openTyper(i == null ? 'Name the new screen' : 'Rename “' + state.screens[i].name + '”', i == null ? 'Make it' : 'Save', function (text) {
      var name = text.trim().slice(0, 24);
      if (name) {
        if (i == null) {
          // Copy the live screen's layout, then show the copy.
          state.screens.push({ name: name, widgets: JSON.parse(JSON.stringify(state.widgets)), carousel: state.carousel.slice() });
          switchScreen(state.screens.length - 1);
          return; // show the new copy straight away
        }
        state.screens[i].name = name;
        save();
        renderScreenButton();
      }
      openScreens();
    });
  }
  function openAddList() {
    var list = $('add-list');
    list.innerHTML = '';
    var hidden = state.widgets.filter(function (w) { return !w.on; });
    if (!hidden.length) list.appendChild(el('p', 'muted', 'Everything is already on the screen.'));
    hidden.forEach(function (w) {
      var b = el('button', 'add-item');
      b.appendChild(el('span', 'add-icon', WIDGETS[w.id].icon));
      var t = el('span', 'add-text');
      t.appendChild(el('strong', null, WIDGETS[w.id].label));
      t.appendChild(el('span', 'muted', WIDGETS[w.id].desc));
      b.appendChild(t);
      b.addEventListener('click', function () { hide($('add-dialog')); addWidget(w); });
      list.appendChild(b);
    });
    show($('add-dialog'));
  }
  function addWidget(w) {
    var placed = state.widgets.filter(function (x) { return x.on; }).map(rectOf);
    var def = WIDGETS[w.id].def, min = WIDGETS[w.id].min;
    var spot = findSpot(def[0], def[1], placed) || findSpot(min[0], min[1], placed);
    if (!spot) { $('edit-msg').textContent = 'No room for ' + WIDGETS[w.id].label + '. Make a box smaller or remove one (×) first.'; return; }
    w.x = spot.x; w.y = spot.y; w.w = spot.w; w.h = spot.h; w.on = true;
    save();
    renderEditBar();
    renderWidgets();
  }
  function addEditChrome(box, w) {
    var del = el('button', 'edit-del', '×');
    del.setAttribute('aria-label', 'Remove ' + WIDGETS[w.id].label);
    del.addEventListener('click', function (e) {
      e.stopPropagation();
      w.on = false;
      save();
      renderEditBar();
      renderWidgets();
    });
    box.appendChild(del);
    box.appendChild(el('div', 'edit-label', WIDGETS[w.id].label));
    var grip = el('div', 'edit-resize', '◢');
    box.appendChild(grip);
    box.addEventListener('pointerdown', function (e) { startDrag(e, box, w, e.target === grip ? 'resize' : 'move'); });
  }
  // A tapped box gets big one-cell steps: easier than dragging the corner on the frame's slow screen.
  function renderSteps() {
    var wrap = $('edit-steps'), w = selected;
    wrap.innerHTML = '';
    $('edit-title').textContent = w ? WIDGETS[w.id].label + ': ' + w.w + ' × ' + w.h : 'Arranging your home screen';
    if (!$('edit-msg').getAttribute('data-warn')) $('edit-msg').textContent = w ? 'Change its size, or tap another box to swap them.' : EDIT_HELP;
    $('edit-msg').removeAttribute('data-warn');
    if (!w) return;
    var min = WIDGETS[w.id].min;
    [['Narrower', -1, 0, w.w <= min[0]], ['Wider', 1, 0, w.w >= COLS],
     ['Shorter', 0, -1, w.h <= min[1]], ['Taller', 0, 1, w.h >= ROWS]].forEach(function (s) {
      var b = el('button', 'btn small', s[0]);
      b.disabled = s[3];
      b.addEventListener('click', function (e) { e.stopPropagation(); stepSize(w, s[1], s[2]); });
      wrap.appendChild(b);
    });
  }
  function stepSize(w, dw, dh) {
    var f = rectOf(w), r = { x: f.x, y: f.y, w: f.w + dw, h: f.h + dh };
    // Growing at the right or bottom edge grows left or up instead.
    r.x = Math.max(0, Math.min(r.x, COLS - r.w));
    r.y = Math.max(0, Math.min(r.y, ROWS - r.h));
    var result = arrange(w, r, f);
    if (!result) { $('edit-msg').textContent = 'No room to make ' + WIDGETS[w.id].label + ' bigger. Make another box smaller or remove one (×).'; return; }
    commit(result);
    renderWidgets();
  }
  // Cell rects are measured once when a drag starts, so moving a finger only does arithmetic.
  function measureCells() {
    return Array.prototype.map.call($('widgets').querySelectorAll('.cell'), function (c) {
      var r = c.getBoundingClientRect();
      return { x: +c.getAttribute('data-x'), y: +c.getAttribute('data-y'), cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    });
  }
  function nearestCell(cells, px, py) {
    var best = null, bd = Infinity;
    for (var i = 0; i < cells.length; i++) {
      var d = (cells[i].cx - px) * (cells[i].cx - px) + (cells[i].cy - py) * (cells[i].cy - py);
      if (d < bd) { bd = d; best = cells[i]; }
    }
    return best;
  }
  function widgetAtCell(c, except) {
    return state.widgets.filter(function (w) {
      return w.on && w !== except && c.x >= w.x && c.x < w.x + w.w && c.y >= w.y && c.y < w.y + w.h;
    })[0];
  }
  // Box w trades places with box t: sizes swap too when both still fit their minimum size,
  // otherwise w keeps its size at t's spot and the others make room.
  function swapResult(w, t) {
    var f = rectOf(w), min = WIDGETS[w.id].min, tMin = WIDGETS[t.id].min;
    if (t.w >= min[0] && t.h >= min[1] && f.w >= tMin[0] && f.h >= tMin[1]) {
      var result = {};
      state.widgets.forEach(function (o) { if (o.on) result[o.id] = rectOf(o); });
      result[w.id] = rectOf(t);
      result[t.id] = f;
      return result;
    }
    return arrange(w, { x: Math.min(t.x, COLS - f.w), y: Math.min(t.y, ROWS - f.h), w: f.w, h: f.h }, f);
  }
  function commit(result) {
    state.widgets.forEach(function (w) {
      var r = result[w.id];
      if (r && w.on) { w.x = r.x; w.y = r.y; w.w = r.w; w.h = r.h; }
    });
    save();
  }
  var selected = null; // tap a box, then another, to swap without dragging

  function startDrag(e, box, w, mode) {
    if (e.target.classList.contains('edit-del')) return;
    var cells = measureCells(), c = nearestCell(cells, e.clientX, e.clientY);
    if (!c) return;
    e.preventDefault();
    box.setPointerCapture(e.pointerId);
    drag = {
      box: box, w: w, mode: mode, cells: cells, from: rectOf(w), grab: { x: c.x - w.x, y: c.y - w.y },
      sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, key: '', result: null, frame: 0, target: null
    };
    box.classList.add('dragging');
  }
  function moveDrag(e) {
    if (!drag) return;
    drag.px = e.clientX;
    drag.py = e.clientY;
    if (!drag.frame) drag.frame = requestAnimationFrame(dragFrame);
  }
  function dragFrame() {
    if (!drag) return;
    drag.frame = 0;
    // The box follows the finger right away; the layout preview only changes when the cell does.
    if (drag.mode === 'move') drag.box.style.transform = 'translate(' + (drag.px - drag.sx) + 'px,' + (drag.py - drag.sy) + 'px)';
    var c = nearestCell(drag.cells, drag.px, drag.py);
    var key = c.x + ',' + c.y;
    if (key === drag.key) return;
    drag.key = key;
    var w = drag.w, min = WIDGETS[w.id].min, f = drag.from, result = null, target = null;
    if (drag.mode === 'move') {
      target = widgetAtCell(c, w);
      if (target) {
        result = swapResult(w, target);
      } else {
        result = arrange(w, { x: Math.min(Math.max(0, c.x - drag.grab.x), COLS - f.w), y: Math.min(Math.max(0, c.y - drag.grab.y), ROWS - f.h), w: f.w, h: f.h }, f);
      }
    } else {
      var r = { x: f.x, y: f.y, w: Math.max(min[0], c.x - f.x + 1), h: Math.max(min[1], c.y - f.y + 1) };
      r.w = Math.min(r.w, COLS - f.x);
      r.h = Math.min(r.h, ROWS - f.y);
      result = arrange(w, r, f);
    }
    // Only a light outline moves while dragging; the boxes themselves rearrange once, on release.
    // The frame's chip can't re-lay out the whole screen on every finger move.
    if (drag.target !== target) {
      if (drag.targetBox) drag.targetBox.classList.remove('swap-target');
      drag.targetBox = target ? $('widgets').querySelector('.widget[data-id="' + target.id + '"]') : null;
      if (drag.targetBox) drag.targetBox.classList.add('swap-target');
      drag.target = target;
    }
    var ghost = $('edit-ghost');
    drag.result = result;
    if (!result) { ghost.className = 'edit-ghost invalid'; return; }
    ghost.className = 'edit-ghost';
    ghost.textContent = result[w.id].w + ' × ' + result[w.id].h;
    place(ghost, result[w.id]);
  }
  function endDrag(e) {
    if (!drag) return;
    var d = drag;
    cancelAnimationFrame(d.frame);
    drag = null;
    var moved = Math.abs(d.px - d.sx) + Math.abs(d.py - d.sy) > 12;
    if (!moved && d.mode === 'move') { tapBox(d.w); return; }
    if (d.result) commit(d.result);
    selected = null;
    renderWidgets();
  }
  function tapBox(w) {
    if (selected && selected !== w) {
      var result = swapResult(selected, w);
      selected = null;
      if (result) commit(result);
      else { $('edit-msg').textContent = 'Those two can’t swap. Make one smaller first.'; $('edit-msg').setAttribute('data-warn', '1'); }
    } else {
      selected = selected === w ? null : w;
    }
    renderWidgets();
  }

  // Hold a finger on any box for a moment to start arranging.
  function startPress(e) {
    if (editMode || !e.target.closest || !e.target.closest('.widget')) return;
    cancelPress();
    pressTimer = setTimeout(enterEdit, 500);
    pressStart = { x: e.clientX, y: e.clientY };
  }
  var pressStart = null;
  function cancelPress() { clearTimeout(pressTimer); pressTimer = null; }

  var shownTime = '';
  // Cloudflare's trace page has the exact time (ts=<unix seconds>); worldtimeapi is the backup.
  var clockMsg = 'The clock is checked against internet time every night at midnight.', lastClockCheck = '';
  function checkClock() {
    if (!IN_KIOSK) return;
    var sources = [['https://cloudflare.com/cdn-cgi/trace', function (t) { return +(t.match(/ts=([\d.]+)/) || [])[1] * 1000; }],
      ['https://worldtimeapi.org/api/timezone/Etc/UTC', function (t) { return JSON.parse(t).unixtime * 1000; }]];
    (function tryNext(i) {
      if (i >= sources.length) { clockMsg = 'Couldn’t reach an internet clock last time. It tries again at midnight.'; return; }
      var sent = RealDate.now();
      fetch('/__page?u=' + encodeURIComponent(sources[i][0])).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
        var net = sources[i][1](t), back = RealDate.now();
        if (!(net > 1.7e12)) return tryNext(i + 1);
        var off = net + (back - sent) / 2 - back;
        clockFix = Math.abs(off) > 30000 ? off : 0; // ignore small differences
        clockMsg = clockFix ? 'The frame’s own clock was ' + Math.round(Math.abs(off) / 60000) + ' min ' + (off > 0 ? 'slow' : 'fast') + ', so the dashboard shows the corrected time.'
          : 'The clock was right when it was checked at ' + timeText(new Date()) + '.';
        var zone = wxData && wxData.d && wxData.d.timezone, mine = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (zone && mine && zone !== mine && zone !== 'GMT') clockMsg += ' The frame’s time zone is ' + mine + ' but your weather is in ' + zone + '. Change it in the frame menu → Date & time.';
        shownTime = '';
        tickClock();
        renderHeader();
      }).catch(function () { tryNext(i + 1); });
    })(0);
  }
  function tickClock() {
    var t = timeText(new Date());
    if (t === shownTime) return; // the old WebView re-lays out the page on every text write
    shownTime = t;
    $('top-time').textContent = t;
    $('slide-clock').textContent = t;
  }

  function renderTodos() {
    var list = document.querySelector('.todo-list');
    if (!list) return;
    list.innerHTML = '';
    if (!state.todos.length) list.appendChild(el('li', 'muted', 'Nothing to do. Nice!'));
    state.todos.forEach(function (t) {
      var li = el('li', t.done ? 'done' : '');
      var check = el('button', 'check', t.done ? '✓' : '');
      check.setAttribute('aria-label', t.done ? 'Mark not done' : 'Mark done');
      var label = el('span', 'todo-text', t.text);
      var del = el('button', 'del', '×');
      del.setAttribute('aria-label', 'Remove');
      function toggle() { t.done = !t.done; save(); renderTodos(); }
      check.addEventListener('click', toggle);
      label.addEventListener('click', toggle);
      del.addEventListener('click', function () {
        state.todos = state.todos.filter(function (x) { return x !== t; });
        save();
        renderTodos();
      });
      li.appendChild(check);
      li.appendChild(label);
      li.appendChild(del);
      list.appendChild(li);
    });
    var clear = document.querySelector('.todo-clear');
    // Takes no room until something is checked off, so the list gets the space.
    if (clear) clear.style.display = state.todos.some(function (t) { return t.done; }) ? '' : 'none';
  }

  // ---------- notes ----------
  var editing = null, noteColor = NOTE_COLORS[0];
  function renderNotes() {
    var board = document.querySelector('.note-board');
    if (!board) return;
    board.innerHTML = '';
    if (!state.notes.length) board.appendChild(el('p', 'muted', 'No notes yet. Tap “+ New note”.'));
    state.notes.slice().sort(function (a, b) { return b.at - a.at; }).forEach(function (n) {
      var card = el('div', 'note-card', n.text);
      card.setAttribute('role', 'button');
      card.style.background = n.color;
      card.addEventListener('click', function () { openNote(n); });
      board.appendChild(card);
    });
  }
  function openNote(n) {
    editing = n;
    noteColor = n ? n.color : NOTE_COLORS[state.notes.length % NOTE_COLORS.length];
    $('note-text').value = n ? n.text : '';
    $('note-delete').style.visibility = n ? 'visible' : 'hidden';
    $('note-delete').textContent = 'Delete';
    noteDeleteArmed = false;
    renderNoteColors();
    show($('note-editor'));
    $('note-text').focus();
  }
  function renderNoteColors() {
    var box = $('note-colors');
    box.innerHTML = '';
    $('note-text').style.background = noteColor;
    NOTE_COLORS.forEach(function (c) {
      var b = el('button', 'swatch' + (c === noteColor ? ' picked' : ''));
      b.style.background = c;
      b.setAttribute('aria-label', 'Note color');
      b.addEventListener('click', function () { noteColor = c; renderNoteColors(); });
      box.appendChild(b);
    });
  }
  function closeNote() {
    var text = $('note-text').value.trim();
    if (editing && !text) {
      state.notes = state.notes.filter(function (x) { return x !== editing; });
    } else if (editing) {
      editing.text = text; editing.color = noteColor; editing.at = Date.now();
    } else if (text) {
      state.notes.push({ id: uid(), text: text, color: noteColor, at: Date.now() });
    }
    save();
    $('note-text').blur();
    hide($('note-editor'));
    renderNotes();
  }
  var noteDeleteArmed = false;
  function deleteNote() {
    if (!noteDeleteArmed) { noteDeleteArmed = true; $('note-delete').textContent = 'Tap again to delete'; return; }
    state.notes = state.notes.filter(function (x) { return x !== editing; });
    save();
    $('note-text').blur();
    hide($('note-editor'));
    renderNotes();
  }

  // ---------- typing box (stays above the keyboard) ----------
  var typerDone = null;
  function openTyper(title, okLabel, onDone) {
    typerDone = onDone;
    $('typer-title').textContent = title;
    $('typer-ok').textContent = okLabel;
    $('typer-input').value = '';
    show($('typer'));
    $('typer-input').focus();
  }
  function closeTyper() { $('typer-input').blur(); hide($('typer')); }

  // Dialogs with text fields slide to the top while typing, so the keyboard doesn't cover them.
  document.addEventListener('focusin', function (e) {
    var t = e.target, sheet = t.closest && t.closest('.sheet');
    if (!sheet || !/^(INPUT|TEXTAREA)$/.test(t.tagName) || t.type === 'date') return;
    sheet.classList.add('typing');
    setTimeout(function () { t.scrollIntoView({ block: 'center' }); }, 300);
  });
  document.addEventListener('focusout', function (e) {
    var sheet = e.target.closest && e.target.closest('.sheet');
    if (sheet) sheet.classList.remove('typing');
  });

  // ---------- phone upload QR ----------
  // Draws the frame's phone link (with `path` swapped in) as a QR code; hides `row` when offline.
  function showPhoneCode(box, hint, path, row, extra) {
    box.innerHTML = '';
    hint.textContent = 'Getting the frame’s address…';
    var info = IN_KIOSK ? fetch('/__upload-info').then(function (r) { return r.json(); }) : Promise.resolve({ url: '' });
    info.catch(function () { return { url: '' }; }).then(function (d) {
      if (!d.url) {
        hint.textContent = 'The frame isn’t on Wi-Fi right now. Connect it to Wi-Fi and try again.';
        if (row) row.classList.add('hidden');
        return;
      }
      var url = d.url.replace('/?k=', path + '?k=') + (extra || '');
      var qr = qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      hint.textContent = 'Or type this into a browser on the same Wi-Fi: ' + url;
    });
  }
  function openQr() {
    show($('qr-dialog'));
    showPhoneCode($('qr-code'), $('qr-url'), '/');
  }

  // ---------- recipes sent from a phone ----------
  // Most recipe sites describe the recipe in a schema.org JSON-LD block (what Google reads).
  // shortcut: sites with only microdata or no structured recipe aren't read; add a microdata pass if that's common.
  function plain(s) {
    var t = document.createElement('textarea');
    t.innerHTML = String(s == null ? '' : s);
    return t.value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function findRecipe(o) {
    if (!o || typeof o !== 'object') return null;
    if (Array.isArray(o)) { for (var i = 0; i < o.length; i++) { var f = findRecipe(o[i]); if (f) return f; } return null; }
    if ([].concat(o['@type']).indexOf('Recipe') >= 0) return o;
    return findRecipe(o['@graph']) || findRecipe(o.mainEntity);
  }
  function duration(iso) {
    var m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(iso || '');
    if (!m) return '';
    var mins = (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0), h = Math.floor(mins / 60);
    return !mins ? '' : (h ? h + ' hr' + (mins % 60 ? ' ' : '') : '') + (mins % 60 ? mins % 60 + ' min' : '');
  }
  function parseRecipe(html, url) {
    var doc = new DOMParser().parseFromString(html, 'text/html'), r = null;
    [].forEach.call(doc.querySelectorAll('script[type="application/ld+json"]'), function (sc) {
      if (r) return;
      // Some sites leave raw line breaks inside the JSON strings, which JSON.parse rejects.
      try { r = findRecipe(JSON.parse(sc.textContent.replace(/[\u0000-\u001f]+/g, ' '))); } catch (e) { /* a broken block; try the next */ }
    });
    if (!r) return null;
    var steps = [];
    var addStep = function (x) {
      if (typeof x === 'string') { if (plain(x)) steps.push({ text: plain(x) }); return; }
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach(addStep); return; }
      if (x.itemListElement) { if (x.name) steps.push({ head: plain(x.name) }); addStep(x.itemListElement); return; }
      if (x.text || x.name) steps.push({ text: plain(x.text || x.name) });
    };
    // Some sites put all the steps in one string, one per line.
    if (typeof r.recipeInstructions === 'string') r.recipeInstructions.replace(/<\/?(p|li|br)[^>]*>/gi, '\n').split(/\n+/).forEach(addStep);
    else addStep(r.recipeInstructions);
    var img = r.image;
    if (Array.isArray(img)) img = img[0];
    if (img && typeof img === 'object') img = img.url;
    var yields = [].concat(r.recipeYield || [])[0];
    return {
      url: url, name: plain(r.name) || 'Recipe', image: typeof img === 'string' ? img : '',
      serves: yields ? plain(yields) : '', time: duration(r.totalTime) || duration(r.cookTime),
      ingredients: [].concat(r.recipeIngredient || r.ingredients || []).map(plain).filter(Boolean), steps: steps
    };
  }
  function openRecipeQr() {
    show($('recipe-qr-dialog'));
    showPhoneCode($('recipe-qr-code'), $('recipe-qr-url'), '/recipe');
  }
  function loadRecipe(url) {
    toast('Getting the recipe…');
    fetch('/__page?u=' + encodeURIComponent(url)).then(function (r) {
      if (!r.ok) throw r.status;
      return r.text();
    }).then(function (html) {
      var rec = parseRecipe(html, url);
      if (!rec || !rec.ingredients.length) { toast('Couldn’t find a recipe on that page. Try the page with the full recipe.', 9000); return; }
      hide($('recipe-qr-dialog'));
      showRecipe(rec);
    }).catch(function (code) {
      toast(code === 403 || code === 429 || code === 401 || code === 503
        ? 'That site blocks devices like the frame from reading its pages. Try the same recipe on another site.'
        : 'Couldn’t open that page. Check the link and the frame’s Wi-Fi, then try again.', 9000);
    });
  }
  var shownRecipe = null;
  function inCookbook(r) { return state.cookbook.some(function (x) { return x.url === r.url; }); }
  function renderSaveBtn() {
    var saved = inCookbook(shownRecipe), b = $('recipe-save');
    b.textContent = saved ? '✓ Saved in Cookbook' : '📖 Save to Cookbook';
    b.disabled = saved;
  }
  function showRecipe(r) {
    shownRecipe = r;
    renderSaveBtn();
    try { localStorage.setItem('fd:recipe', JSON.stringify(r)); } catch (e) { /* stays up until reload */ }
    $('recipe-title').textContent = r.name;
    $('recipe-meta').textContent = [r.time, r.serves ? 'Serves ' + r.serves.replace(/^serves\s*/i, '') : '', r.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]].filter(Boolean).join(' · ');
    var img = $('recipe-img');
    img.classList.toggle('hidden', !r.image);
    img.onerror = function () { img.classList.add('hidden'); };
    img.src = !r.image ? '' : IN_KIOSK ? '/__img?u=' + encodeURIComponent(r.image) : r.image;
    var ing = $('recipe-ingredients'), steps = $('recipe-steps');
    ing.innerHTML = '';
    steps.innerHTML = '';
    // Tap an ingredient or step to mark it done.
    r.ingredients.forEach(function (t) { var li = el('li', null, t); li.addEventListener('click', function () { li.classList.toggle('done'); }); ing.appendChild(li); });
    var n = 0;
    r.steps.forEach(function (s) {
      if (s.head) { steps.appendChild(el('li', 'recipe-section', s.head)); return; }
      var li = el('li', 'recipe-step');
      li.appendChild(el('span', 'recipe-num', String(++n)));
      li.appendChild(el('span', null, s.text));
      li.addEventListener('click', function () { li.classList.toggle('done'); });
      steps.appendChild(li);
    });
    $('recipe-body').scrollTop = 0;
    $('toast').classList.add('hidden');
    show($('recipe-view'));
  }

  // ---------- cookbook: saved recipes (kept whole, so they open even if the site changes) ----------
  var cbIdx = 0;
  function renderCookbookBox() {
    var t = document.querySelector('.cb-title');
    if (!t) return;
    var list = state.cookbook;
    t.classList.toggle('muted', !list.length);
    t.textContent = list.length ? list[cbIdx % list.length].name : 'Save recipes here from the 🍲 button.';
  }
  function openCookbook() {
    $('cb-search').value = '';
    renderCookbookList();
    show($('cb-dialog'));
  }
  function renderCookbookList() {
    var q = $('cb-search').value.trim().toLowerCase(), list = $('cb-list');
    list.innerHTML = '';
    var found = state.cookbook.filter(function (r) {
      return !q || (r.name + ' ' + r.ingredients.join(' ')).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    $('cb-msg').textContent = !state.cookbook.length ? 'No saved recipes yet. Open a recipe with the 🍲 button and tap “Save to Cookbook”.' :
      !found.length ? 'No recipes match “' + q + '”.' : found.length + ' recipe' + (found.length === 1 ? '' : 's');
    found.forEach(function (r) {
      var row = el('div', 'add-item cb-row');
      var open = el('button', 'cb-open', r.name);
      open.addEventListener('click', function () { $('cb-search').blur(); hide($('cb-dialog')); showRecipe(r); });
      row.appendChild(open);
      // Two taps to delete: the first asks, the second removes.
      var del = el('button', 'btn ghost small', '✕');
      del.setAttribute('aria-label', 'Remove ' + r.name);
      del.addEventListener('click', function () {
        if (!del.classList.contains('danger')) { del.classList.add('danger'); del.textContent = 'Remove?'; return; }
        state.cookbook = state.cookbook.filter(function (x) { return x !== r; });
        save();
        renderCookbookBox();
        renderCookbookList();
      });
      row.appendChild(del);
      list.appendChild(row);
    });
  }

  // ---------- fun fact & countdown ----------
  // One fact per calendar day (local time), the same all day.
  function dayNumber() {
    var now = new Date();
    return Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
  }
  function renderFact() {
    var t = document.querySelector('.fact-text');
    var facts = window.FUN_FACTS || [];
    if (t && facts.length) t.textContent = facts[dayNumber() % facts.length];
  }
  // Merriam-Webster's Word of the Day, from their public feed; the built-in list (one per calendar day,
  // like the fun fact) fills in until it arrives or when the frame is offline.
  var MW_FEED = 'https://www.merriam-webster.com/wotd/feed/rss2', wotdTried = 0;
  function todayKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function savedWotd() {
    try { var c = JSON.parse(localStorage.getItem('fd:wotd')); return c && c.day === todayKey() ? c.w : null; } catch (e) { return null; }
  }
  function fetchWotd() {
    if (!IN_KIOSK || savedWotd() || Date.now() - wotdTried < 30 * 60000) return;
    wotdTried = Date.now();
    fetch('/__page?u=' + encodeURIComponent(MW_FEED)).then(function (r) {
      if (!r.ok) throw r.status;
      return r.text();
    }).then(function (xml) {
      var w = parseWotd(xml);
      if (!w) return;
      try { localStorage.setItem('fd:wotd', JSON.stringify({ day: todayKey(), w: w })); } catch (e) { /* shown until reload */ }
      renderWord(w);
    }).catch(function () { /* keep the built-in word; try again in 30 minutes */ });
  }
  // [word, part of speech, short meaning, example] from the newest feed item.
  function parseWotd(xml) {
    var item = new DOMParser().parseFromString(xml, 'text/xml').getElementsByTagName('item')[0];
    if (!item) return null;
    var text = function (tag) { var e = item.getElementsByTagName(tag)[0]; return e ? e.textContent.trim() : ''; };
    var word = text('title'), def = text('mw:shortdef');
    if (!def) { var sd = item.getElementsByTagNameNS('*', 'shortdef')[0]; def = sd ? sd.textContent.trim() : ''; }
    if (!word || !def) return null;
    var doc = new DOMParser().parseFromString(text('description'), 'text/html'), pos = '', ex = '', afterWord = false, afterEx = false;
    [].forEach.call(doc.querySelectorAll('strong, em, p'), function (e) {
      var t = e.textContent.trim();
      if (e.tagName === 'STRONG') { afterWord = t.toLowerCase() === word.toLowerCase(); afterEx = afterEx || t === 'Examples:'; return; }
      if (e.tagName === 'EM' && afterWord && !pos) pos = t;
      if (e.tagName === 'P' && afterEx && !ex && t && t !== 'Examples:' && !e.querySelector('strong')) ex = t.replace(/^\/\/\s*/, '');
    });
    return [word, pos, def.charAt(0).toUpperCase() + def.slice(1), ex];
  }
  function renderWord(got) {
    var body = document.querySelector('.wd-body'), words = window.WORDS || [];
    if (!body || !words.length) return;
    var w = got || savedWotd() || words[dayNumber() % words.length], head = el('div', 'wd-word', w[0] + ' ');
    if (!got) fetchWotd();
    head.appendChild(el('span', 'wd-pos', w[1]));
    body.innerHTML = '';
    body.appendChild(head);
    body.appendChild(el('p', 'wd-def', w[2]));
    if (w[3]) body.appendChild(el('p', 'wd-ex', '“' + w[3] + '”'));
    // Once it's laid out, drop the example, then shrink the text, until it fits. Again later, because
    // a web font can arrive after the first layout and wrap the words differently.
    var fit = function () {
      var ex = body.querySelector('.wd-ex'), size = parseFloat(getComputedStyle(body).fontSize);
      if (ex && body.scrollHeight > body.clientHeight + 1) body.removeChild(ex);
      while (body.scrollHeight > body.clientHeight + 1 && size > 11) body.style.fontSize = --size + 'px';
    };
    setTimeout(fit, 0);
    setTimeout(fit, 2000);
  }
  function countdownText() {
    var parts = (state.countdown.date || '').split('-');
    if (parts.length !== 3) return null;
    var target = new Date(+parts[0], +parts[1] - 1, +parts[2]), now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var days = Math.round((target - today) / 86400000);
    var what = state.countdown.label || 'the big day';
    if (days > 0) return { num: days, label: (days === 1 ? 'day' : 'days') + ' until ' + what };
    if (days === 0) return { num: '🎉', label: 'Today is ' + what + '!' };
    return { num: -days, label: (days === -1 ? 'day' : 'days') + ' since ' + what };
  }
  function renderCountdown() {
    var num = document.querySelector('.cd-num');
    if (!num) return;
    var t = countdownText();
    num.textContent = t ? t.num : '–';
    document.querySelector('.cd-label').textContent = t ? t.label : 'Tap to pick a date';
  }
  // ---------- sleep mode ----------
  // Times are minutes after midnight. The kiosk (Build 48 app and up) dims the backlight, lets the
  // screen turn off, and wakes it at sleepTo; older apps just get the black cover.
  var asleep = false, wokeUntil = 0, testUntil = 0;
  function minutesNow() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function inSleepHours() {
    var m = minutesNow(), from = state.sleepFrom, to = state.sleepTo;
    return from > to ? (m >= from || m < to) : (m >= from && m < to);
  }
  function nextWake() {
    var d = new Date();
    d.setHours(Math.floor(state.sleepTo / 60), state.sleepTo % 60, 0, 0);
    if (d <= new Date()) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  function checkSleep() {
    var want = Date.now() < testUntil || (state.sleepOn && inSleepHours() && Date.now() > wokeUntil);
    if (want === asleep) return;
    asleep = want;
    $('sleep').classList.toggle('hidden', !want);
    if (want && isOpen('slideshow')) stopSlideshow();
    if (IN_KIOSK) fetch('/__screen?sleep=' + (want ? '1&wake=' + (Date.now() < testUntil ? testUntil : nextWake()) : '0')).catch(function () {});
  }
  function wakeAWhile() { testUntil = 0; wokeUntil = Date.now() + 5 * 60000; lastTouch = Date.now(); checkSleep(); }
  function renderSleepSettings() {
    var b = $('set-sleep');
    b.textContent = state.sleepOn ? 'On' : 'Off';
    b.classList.toggle('on', state.sleepOn);
    $('sleep-row').classList.toggle('hidden', !state.sleepOn);
    $('sleep-from').value = String(state.sleepFrom);
    $('sleep-to').value = String(state.sleepTo);
  }
  function sleepChanged() { save(); renderSleepSettings(); wokeUntil = Date.now() + 60000; checkSleep(); }
  function renderCdToggle() {
    var b = $('cd-slides');
    b.textContent = state.countdown.slides ? 'On' : 'Off';
    b.classList.toggle('on', !!state.countdown.slides);
  }
  // ---------- timer ----------
  // It counts to an end time rather than counting ticks, so it stays right through reloads and busy moments.
  function timerLeft() {
    var t = state.timer;
    return t.end ? Math.max(0, t.end - Date.now()) : t.left;
  }
  function clockText(ms) {
    var sec = Math.ceil(ms / 1000), h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s2 = sec % 60;
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return h ? h + ':' + pad(m) + ':' + pad(s2) : m + ':' + pad(s2);
  }
  var shownTimer = '';
  function renderTimer() {
    var box = document.querySelector('.tm-time');
    if (!box) return;
    var left = timerLeft(), on = left != null, paused = on && !state.timer.end;
    var text = on ? clockText(left) : 'Tap to set';
    if (text + paused === shownTimer && box.textContent) return; // the old WebView re-lays out the page on every write
    var grew = text.length !== (shownTimer.length - String(paused).length);
    shownTimer = text + paused;
    box.textContent = text;
    box.classList.toggle('tm-idle', !on);
    if (grew) { // shrink "1:30:00" to fit a narrow box; only when the digit count changes
      box.style.fontSize = '';
      for (var size = parseFloat(getComputedStyle(box).fontSize); box.scrollWidth > box.clientWidth && size > 20; size -= 4) box.style.fontSize = size - 4 + 'px';
    }
    var head = document.querySelector('.tm-head');
    head.textContent = paused ? 'Timer · Paused' : 'Timer';
    document.querySelector('.tm-buttons').classList.toggle('hidden', !on);
    document.querySelector('.tm-pause').textContent = paused ? 'Resume' : 'Pause';
  }
  function startTimer(ms) {
    state.timer = { end: Date.now() + ms, left: null, total: ms };
    save();
    shownTimer = '';
    renderTimer();
  }
  function pauseTimer() {
    var t = state.timer;
    if (t.end) { t.left = Math.max(0, t.end - Date.now()); t.end = null; } else if (t.left != null) { t.end = Date.now() + t.left; t.left = null; }
    save();
    renderTimer();
  }
  function cancelTimer() {
    state.timer = { end: null, left: null, total: state.timer.total };
    save();
    renderTimer();
  }
  function tickTimer() {
    var t = state.timer;
    if (t.end && Date.now() >= t.end) {
      // A timer that ran out long ago (say the frame was off) isn't worth ringing for.
      var late = Date.now() - t.end > 10 * 60000;
      cancelTimer();
      if (!late) ringTimer();
    }
    if (t.end || t.left != null) renderTimer();
  }
  var tmParts = { h: 0, m: 5, s: 0 };
  function openTimer() {
    var t = state.timer.total || 300000;
    tmParts = { h: Math.floor(t / 3600000), m: Math.floor(t % 3600000 / 60000), s: Math.floor(t % 60000 / 1000) };
    renderTimerPicker();
    show($('tm-dialog'));
  }
  function renderTimerPicker() {
    ['h', 'm', 's'].forEach(function (k) { $('tm-' + k).textContent = (k === 'h' ? '' : tmParts[k] < 10 ? '0' : '') + tmParts[k]; });
    $('tm-start').disabled = !(tmParts.h || tmParts.m || tmParts.s);
  }
  function stepTimer(k, d) {
    var max = k === 'h' ? 23 : 59;
    tmParts[k] = (tmParts[k] + d + max + 1) % (max + 1);
    renderTimerPicker();
  }
  // Time's up: a pop-up over everything and a chime every 2 seconds until it's closed.
  var chimeTimer = 0, audio = null;
  function chime() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      var now = audio.currentTime;
      [[880, 0], [1320, 0.18], [1760, 0.36]].forEach(function (n) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.type = 'sine';
        o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, now + n[1]);
        g.gain.exponentialRampToValueAtTime(0.6, now + n[1] + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + n[1] + 1.1);
        o.connect(g);
        g.connect(audio.destination);
        o.start(now + n[1]);
        o.stop(now + n[1] + 1.2);
      });
    } catch (e) { /* no sound on this device; the pop-up still shows */ }
  }
  function ringTimer() {
    if (isOpen('slideshow')) stopSlideshow();
    var total = state.timer.total;
    $('tm-alarm-what').textContent = total ? clockText(total) + ' timer' : '';
    show($('tm-alarm'));
    wakeAWhile();
    clearInterval(chimeTimer);
    chime();
    chimeTimer = setInterval(chime, 2000);
  }
  function stopAlarm() {
    clearInterval(chimeTimer);
    hide($('tm-alarm'));
    lastTouch = Date.now();
  }
  function openCountdown() {
    $('cd-label').value = state.countdown.label;
    $('cd-date').value = state.countdown.date;
    renderCdToggle();
    show($('cd-dialog'));
  }


  // ---------- calendar range (tap the calendar box) ----------
  var CAL_RANGES = { 1: 'Today', 7: 'This week', 14: 'Next 2 weeks' }; // days from today
  function openCalRange() {
    var box = $('cal-range-list');
    box.innerHTML = '';
    [1, 7, 14].forEach(function (d) {
      var b = el('button', 'btn' + (state.calRange === d ? '' : ' ghost'), CAL_RANGES[d]);
      b.addEventListener('click', function () {
        state.calRange = d;
        save();
        renderAgenda();
        hide($('cal-range-dialog'));
      });
      box.appendChild(b);
    });
    show($('cal-range-dialog'));
  }

  // ---------- calendars ----------
  var calData = {}; // url -> ics text
  var calErrors = {};
  try { calData = JSON.parse(localStorage.getItem(CAL_CACHE)) || {}; } catch (e) { calData = {}; }

  function feedUrl(url) {
    url = url.trim().replace(/^webcal:\/\//i, 'https://');
    return IN_KIOSK ? '/__ics?u=' + encodeURIComponent(url) : url;
  }

  function fetchCalendar(cal) {
    return fetch(feedUrl(cal.url)).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (text) {
      if (text.indexOf('BEGIN:VCALENDAR') < 0) throw new Error('not a calendar');
      calData[cal.url] = text;
      delete calErrors[cal.url];
    });
  }

  function refreshCalendars() {
    return Promise.all(state.calendars.map(function (cal) {
      return fetchCalendar(cal).catch(function (e) { calErrors[cal.url] = e.message; });
    })).then(function () {
      var keep = {};
      state.calendars.forEach(function (c) { if (calData[c.url]) keep[c.url] = calData[c.url]; });
      calData = keep;
      try { localStorage.setItem(CAL_CACHE, JSON.stringify(calData)); } catch (e) { /* cache is optional */ }
      renderAgenda();
      if (isOpen('settings')) renderCalendarSettings();
    });
  }

  function renderAgenda() {
    var box = document.querySelector('.agenda');
    if (!box) return;
    var range = CAL_RANGES[state.calRange] ? state.calRange : 14;
    var title = document.querySelector('.cal-title');
    if (title) title.textContent = 'Coming up · ' + CAL_RANGES[range];
    box.innerHTML = '';
    if (!state.calendars.length) {
      box.appendChild(el('p', 'muted', 'No calendar connected yet.'));
      var b = el('button', 'btn', '+ Connect a calendar');
      b.addEventListener('click', function (e) { e.stopPropagation(); openCalDialog(); });
      box.appendChild(b);
      return;
    }
    var now = new Date();
    var from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + range);
    var items = [];
    state.calendars.forEach(function (cal) {
      if (!calData[cal.url]) return;
      try {
        ICS.occurrences(calData[cal.url], from, to).forEach(function (o) { o.color = cal.color; items.push(o); });
      } catch (e) { calErrors[cal.url] = 'could not read'; }
    });
    items = items.filter(function (o) { return o.allDay || o.end > now; });
    items.sort(function (a, b) { return a.start - b.start || (b.allDay - a.allDay); });
    if (!items.length) {
      var anyLoaded = state.calendars.some(function (c) { return calData[c.url]; });
      box.appendChild(el('p', 'muted', anyLoaded ? (range === 1 ? 'Nothing else on the calendar today.' : range === 7 ? 'Nothing on the calendar this week.' : 'Nothing on the calendar for the next two weeks.') : 'Loading your calendar…'));
      return;
    }
    var lastDay = '';
    items.slice(0, 40).forEach(function (o) {
      // An all-day event that started earlier still belongs under today.
      var shownDay = o.start < from ? from : o.start;
      var label = dayLabel(shownDay);
      if (label !== lastDay) { box.appendChild(el('div', 'agenda-day', label)); lastDay = label; }
      var row = el('div', 'agenda-item');
      var bar = el('span', 'agenda-bar');
      bar.style.background = o.color;
      row.appendChild(bar);
      row.appendChild(el('span', 'agenda-time', o.allDay ? 'All day' : timeText(o.start)));
      var text = el('span', 'agenda-title', o.title);
      if (o.location) text.appendChild(el('small', null, o.location));
      row.appendChild(text);
      box.appendChild(row);
    });
  }

  var calColor = COLORS[0];
  function openCalDialog() {
    $('cal-name').value = '';
    $('cal-url').value = '';
    $('cal-status').textContent = '';
    calColor = COLORS[state.calendars.length % COLORS.length];
    renderSwatches($('cal-colors'), COLORS, calColor, function (c) { calColor = c; openCalColors(); });
    $('cal-qr-row').classList.toggle('hidden', !IN_KIOSK);
    $('cal-type-label').classList.toggle('hidden', !IN_KIOSK);
    show($('cal-dialog'));
    if (IN_KIOSK) showPhoneCode($('cal-qr'), $('cal-qr-url'), '/calendar', $('cal-qr-row'));
  }
  function openCalColors() { renderSwatches($('cal-colors'), COLORS, calColor, function (c) { calColor = c; openCalColors(); }); }
  function renderSwatches(box, colors, picked, onPick) {
    box.innerHTML = '';
    colors.forEach(function (c) {
      var b = el('button', 'swatch' + (c === picked ? ' picked' : ''));
      b.style.background = c;
      b.setAttribute('aria-label', 'Color ' + c);
      b.addEventListener('click', function () { onPick(c); });
      box.appendChild(b);
    });
  }
  function saveCalendar() {
    var url = $('cal-url').value.trim();
    var name = $('cal-name').value.trim() || 'Calendar';
    if (!/^(https?|webcal):\/\//i.test(url)) {
      $('cal-status').textContent = 'That link should start with https:// or webcal://';
      return;
    }
    var cal = { name: name, url: url, color: calColor };
    $('cal-status').textContent = 'Checking the link…';
    $('cal-save').disabled = true;
    addCalendar(cal).then(function () {
      hide($('cal-dialog'));
    }).catch(function () {
      $('cal-status').textContent = 'That link didn’t work. Check that it’s the private iCal/ICS address and that the frame is on Wi-Fi.';
    }).then(function () { $('cal-save').disabled = false; });
  }

  function addCalendar(cal) {
    return fetchCalendar(cal).then(function () {
      state.calendars.push(cal);
      save();
      refreshCalendars();
      renderCalendarSettings();
      if (isOpen('guide')) renderGuide();
    });
  }

  // Calendars sent from the phone page. Checked often while someone is likely adding one.
  var pendingTick = 0;
  function checkPhoneCalendars() {
    if (!IN_KIOSK) return;
    if (!(isOpen('cal-dialog') || isOpen('guide') || isOpen('settings') || isOpen('recipe-qr-dialog') || isOpen('album-dialog')) && pendingTick++ % 12) return;
    fetch('/__pending-calendars').then(function (r) { return r.json(); }).then(function (list) {
      list.forEach(function (c) {
        // A shared album link pasted on the phone (on either page) sets the album.
        if (albumToken(c.recipe || c.url)) { hide($('album-dialog')); setAlbum(c.recipe || c.url); return; }
        if (c.recipe) { loadRecipe(c.recipe); return; }
        if (state.calendars.some(function (x) { return x.url === c.url; })) {
          toast('“' + c.name + '” is already connected.');
          return;
        }
        var cal = { name: c.name, url: c.url, color: c.color || COLORS[state.calendars.length % COLORS.length] };
        toast('Checking “' + cal.name + '” from your phone…');
        addCalendar(cal).then(function () {
          if (isOpen('cal-dialog')) hide($('cal-dialog'));
          toast('✅ “' + cal.name + '” is connected!');
        }).catch(function () {
          toast('That link from your phone didn’t work. Make sure it’s the private iCal/ICS address.', 9000);
        });
      });
    }).catch(function () { /* not in the kiosk app, or an old one */ });
  }

  // ---------- settings ----------
  function renderCalendarSettings() {
    var box = $('set-calendars');
    box.innerHTML = '';
    if (!state.calendars.length) box.appendChild(el('p', 'hint', 'No calendars yet.'));
    state.calendars.forEach(function (c) {
      var row = el('div', 'set-row');
      var dot = el('span', 'dot');
      dot.style.background = c.color;
      row.appendChild(dot);
      var label = el('span', 'set-label', c.name);
      if (calErrors[c.url]) label.appendChild(el('small', 'warn', ' Not updating, check Wi-Fi or the link'));
      row.appendChild(label);
      var del = el('button', 'btn ghost small', 'Remove');
      var armed = false;
      del.addEventListener('click', function () {
        if (!armed) { armed = true; del.textContent = 'Tap again to remove'; return; }
        state.calendars = state.calendars.filter(function (x) { return x !== c; });
        save();
        renderCalendarSettings();
        renderAgenda();
      });
      row.appendChild(del);
      box.appendChild(row);
    });
  }
  function renderLookSettings() {
    var themes = $('set-themes');
    themes.innerHTML = '';
    Object.keys(THEMES).forEach(function (k) {
      var t = THEMES[k].light;
      // A tiny preview of the home screen in that theme.
      var b = el('button', 'theme-tile' + (k === state.theme ? ' picked' : ''));
      var prev = el('span', 'theme-prev');
      prev.style.background = t[0];
      [0, 1].forEach(function () { var c = el('span', 'theme-card'); c.style.background = t[1]; prev.appendChild(c); });
      var dot = el('span', 'theme-dot');
      dot.style.background = state.accent && k === state.theme ? state.accent : t[5];
      prev.appendChild(dot);
      b.appendChild(prev);
      b.appendChild(el('span', 'theme-name', THEMES[k].name));
      b.addEventListener('click', function () { state.theme = k; lookChanged(); });
      themes.appendChild(b);
    });
    var themeAccent = (THEMES[state.theme] || THEMES.cream).light[5];
    var accents = $('set-accents');
    renderSwatches(accents, [themeAccent].concat(COLORS.filter(function (c) { return c !== themeAccent; })),
      state.accent || themeAccent, function (c) { state.accent = c === themeAccent ? '' : c; lookChanged(); });
    $('set-mode').value = state.mode;
    $('set-nightby').value = state.nightBy;
    $('set-nightby-row').classList.toggle('hidden', state.mode !== 'auto');
    $('set-night-row').classList.toggle('hidden', !(state.mode === 'auto' && state.nightBy === 'hours'));
    $('set-night-from').value = String(state.nightFrom);
    $('set-night-to').value = String(state.nightTo);
    var sun = Sun.today(new Date());
    $('set-sun').textContent = state.mode === 'auto' && state.nightBy !== 'hours' && sun
      ? 'Today the sun sets at ' + timeText(sun.sunset) + ' and rises at ' + timeText(sun.sunrise) + ' (from the frame’s time zone).'
      : '';
    $('set-font').value = state.font;
    $('set-zoom').value = String(state.zoom);
  }
  function lookChanged() { save(); applyLook(); renderLookSettings(); }
  // Sound: the frame's media volume, which the timer chime plays at.
  function loadVolume() {
    var row = $('vol-row');
    if (!IN_KIOSK) { row.classList.add('hidden'); return; }
    fetch('/__volume').then(function (r) { return r.json(); }).then(function (d) {
      $('set-vol').max = d.max;
      $('set-vol').value = d.v;
    }).catch(function () { row.classList.add('hidden'); });
  }
  // Over-Wi-Fi updates: CI publishes version.json and site.zip on the "latest" release for each push to main.
  var BUILD = +(document.querySelector('.hint.build').textContent.match(/\d+/) || [0])[0];
  var VERSION_URL = 'https://github.com/tpark24/family-dashboard/releases/download/latest/version.json';
  var updateInfo = null, lastUpdateCheck = '';
  function checkUpdate(byHand) {
    if (!IN_KIOSK) { $('upd-status').textContent = 'Updates work on the frame only.'; return; }
    if (byHand) $('upd-status').textContent = 'Checking…';
    fetch('/__page?u=' + encodeURIComponent(VERSION_URL)).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (v) {
      updateInfo = v.build > BUILD ? v : null;
      $('btn-settings').classList.toggle('has-update', !!updateInfo);
      renderUpdate();
    }).catch(function () {
      if (byHand) $('upd-status').textContent = 'Couldn’t reach GitHub. Check the Wi-Fi and try again.';
    });
  }
  function renderUpdate() {
    $('upd-status').textContent = updateInfo
      ? 'Update available: Build ' + updateInfo.build + (updateInfo.note ? ', ' + updateInfo.note : '') + '. Your settings, photos and notes stay.'
      : 'You’re up to date (Build ' + BUILD + ').';
    $('upd-go').classList.toggle('hidden', !updateInfo);
  }
  function installUpdate() {
    $('upd-go').disabled = true;
    $('upd-status').textContent = 'Downloading the update…';
    fetch('/__update').then(function (r) { return r.json(); }).then(function (d) {
      if (!d.ok) throw new Error(d.error);
      if (!updateInfo.app) return location.reload();
      // A newer frame app too (older apps answer 404 here and just reload).
      $('upd-status').textContent = 'Downloading the frame app…';
      return fetch('/__update-app?code=' + updateInfo.app).then(function (r) { return r.ok ? r.json() : { ok: true }; }).then(function (a) {
        if (a.ok && a.app) {
          $('upd-status').textContent = 'Tap Install on the next screen. If it then says App installed, tap Done.';
          return;
        }
        if (a.error === 'unknown-sources') {
          $('upd-go').disabled = false;
          $('upd-status').textContent = 'One-time step: turn on “Unknown sources” on the screen that just opened, press Back, then tap Update now again.';
          return;
        }
        location.reload();
      });
    }).catch(function () {
      $('upd-go').disabled = false;
      $('upd-status').textContent = 'The update didn’t finish, so the frame is still on Build ' + BUILD + '. Try again later.';
    });
  }
  // ---------- iCloud shared album ----------
  // The frame app copies the album into its Pictures folder, so it mixes with the other photos.
  // Takes the album's link in any of Apple's forms (icloud.com/sharedalbum/#B0aB…,
  // photos.icloud.com/shared/album/09…, icloud.com/photos/#/sc,09…) or just its code.
  function albumToken(text) {
    var m = String(text).match(/(?:sharedalbum\/[^#]*#|shared\/album\/|#\/sc,)([A-Za-z0-9]+)/) || String(text).trim().match(/^#?([A-Za-z0-9]{8,40})$/);
    return m ? m[1] : '';
  }
  function syncAlbum() {
    if (!IN_KIOSK || !state.album) return;
    fetch('/__icloud?sync=1&t=' + state.album).catch(function () { /* older frame app */ });
  }
  function renderAlbum() {
    var msg = $('album-msg');
    $('album-remove').classList.toggle('hidden', !state.album);
    $('album-set').textContent = state.album ? 'Change' : 'Add album link';
    if (!state.album || !IN_KIOSK) return;
    fetch('/__icloud?t=' + state.album).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (a) {
      msg.textContent = a.error ? 'Couldn’t get the album (' + a.error + '). Check that Public Website is on.' :
        a.count != null ? (a.name ? '“' + a.name + '”: ' : '') + a.count + ' photos' + (a.running ? ', checking for new ones…' : ', checked every few hours.') :
        'Getting the album…';
    }).catch(function () { msg.textContent = 'This frame needs the latest app for shared albums. Check for updates below.'; });
  }
  function setAlbum(text) {
    var t = albumToken(text);
    if (!t) { toast('That isn’t a shared album link. It looks like https://www.icloud.com/sharedalbum/#B0…', 7000); return false; }
    state.album = t;
    save();
    syncAlbum();
    renderAlbum();
    toast('Getting your shared album. New photos join the slideshow as they arrive.');
    return true;
  }
  function openSettings() {
    loadVolume();
    $('clock-msg').textContent = clockMsg;
    renderAlbum();
    // Shows the frame app's version next to the build (apps before version 6 don't answer).
    if (IN_KIOSK) fetch('/__app').then(function (r) { return r.json(); }).then(function (a) {
      if (a.code) document.querySelector('.hint.build').textContent = 'Build ' + BUILD + ' · App ' + a.code;
    }).catch(function () {});
    renderSleepSettings();
    if (updateInfo) renderUpdate();
    $('set-name').value = state.name;
    $('set-idle').value = String(state.idleMin);
    $('set-slide').value = String(state.slideSec);
    resetArmed = false;
    $('reset').textContent = 'Reset the dashboard';
    renderCalendarSettings();
    renderLookSettings();
    show($('settings'));
    if (IN_KIOSK) { show($('wifi-row')); loadWifi(); }
  }
  // ---------- Wi-Fi: list nearby networks and join one, while Settings is open ----------
  var wifiTimer = null, wifiJoining = null, wifiErr = '';
  function loadWifi() {
    clearTimeout(wifiTimer);
    if (!isOpen('settings')) return;
    fetch('/__wifi').then(function (r) { return r.json(); }).then(renderWifi).catch(function () {})
      .then(function () { wifiTimer = setTimeout(loadWifi, 4000); });
  }
  function renderWifi(w) {
    var msg = (wifiErr ? wifiErr + ' ' : '') + (w.current ? 'Connected to ' + w.current + '.' : 'Not connected to Wi-Fi.');
    if (wifiJoining) {
      if (w.current === wifiJoining.ssid) wifiJoining = null;
      else if (Date.now() - wifiJoining.at < 25000) msg = 'Joining ' + wifiJoining.ssid + '…';
      else { msg = 'Couldn’t join ' + wifiJoining.ssid + '. Check the password and try again. ' + msg; }
    }
    if (w.needPermission) msg += ' Tap Allow on Android’s question so the frame can list nearby networks.';
    else if (w.locationOff) msg += ' Android needs Location turned on to list networks. Use the button below instead.';
    $('wifi-status').textContent = msg;
    var box = $('wifi-list');
    box.innerHTML = '';
    (w.networks || []).slice(0, 8).forEach(function (n) {
      var b = el('button', 'add-item wifi-net');
      b.appendChild(el('span', 'grow', n.ssid));
      b.appendChild(el('span', null, (n.ssid === w.current ? 'Connected · ' : n.saved ? 'Saved · ' : '') +
        ['▂', '▂▄', '▂▄▆', '▂▄▆█'][n.bars] + (n.secure ? ' 🔒' : '')));
      b.addEventListener('click', function () {
        if (n.ssid === w.current) return;
        if (!n.secure || n.saved) return joinWifi(n.ssid, '');
        openTyper('Password for ' + n.ssid, 'Join', function (text, raw) { joinWifi(n.ssid, raw); });
      });
      box.appendChild(b);
    });
  }
  function joinWifi(ssid, pass) {
    wifiErr = '';
    $('wifi-status').textContent = 'Joining ' + ssid + '…';
    fetch('/__wifi-join?ssid=' + encodeURIComponent(ssid) + '&pass=' + encodeURIComponent(pass))
      .then(function (r) { return r.json(); }).then(function (res) {
        if (res.error) { wifiJoining = null; wifiErr = res.error; $('wifi-status').textContent = res.error; return; }
        wifiJoining = { ssid: ssid, at: Date.now() };
      }).catch(function () {});
  }
  on('wifi-android', function () { fetch('/__wifi-settings').catch(function () {}); });

  var resetArmed = false;
  function resetAll() {
    if (!resetArmed) { resetArmed = true; $('reset').textContent = 'Tap again to erase everything'; return; }
    try { localStorage.removeItem(KEY); localStorage.removeItem(CAL_CACHE); } catch (e) { /* nothing stored */ }
    // Drop ?ics= so a reset really starts empty.
    location.replace(location.pathname);
  }

  // ---------- photos ----------
  var photos = [], photosLoaded = 0, photoIdx = 0, slideTimer = null, front = 'a', lastTouch = Date.now();
  var widgetPhotoIdx = 0;

  function loadPhotos() {
    if (!IN_KIOSK) return Promise.resolve();
    if (Date.now() - photosLoaded < 60000) return Promise.resolve();
    return fetch('/__photos/').then(function (r) { return r.json(); }).then(function (list) {
      photos = list.map(function (p) { return '/__photos' + p; });
      for (var i = photos.length - 1; i > 0; i--) { // shuffle
        var j = Math.floor(Math.random() * (i + 1)), t = photos[i];
        photos[i] = photos[j]; photos[j] = t;
      }
      photosLoaded = Date.now();
    }).catch(function () { photos = []; });
  }
  // ---------- photo manager: tap photos to pick them, then delete them together ----------
  var managed = [], managedShown = 0, picked = {};
  function openPhotoManager() {
    $('photo-grid').innerHTML = '';
    $('photos-msg').textContent = 'Loading…';
    $('photos-more').classList.add('hidden');
    picked = {};
    updatePhotoMsg();
    show($('photos-dialog'));
    if (!IN_KIOSK) { $('photos-msg').textContent = 'Photos can only be managed on the frame.'; return; }
    fetch('/__photos/').then(function (r) { return r.json(); }).then(function (list) {
      managed = list.sort().reverse(); // phone uploads are named by time, so newest first
      managedShown = 0;
      showMorePhotos();
    }).catch(function () { $('photos-msg').textContent = 'Couldn’t load the photos.'; });
  }
  // shortcut: 12 thumbnails per tap of "Show more" so the frame never decodes hundreds of full-size photos at once.
  function showMorePhotos() {
    var grid = $('photo-grid');
    managed.slice(managedShown, managedShown + 12).forEach(function (p) {
      var b = el('button');
      b.setAttribute('aria-label', 'Pick this photo');
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('data-p', p);
      var img = el('img');
      img.src = '/__photos' + p;
      b.appendChild(img);
      b.addEventListener('click', function () {
        if (picked[p]) delete picked[p]; else picked[p] = true;
        b.classList.toggle('picked', !!picked[p]);
        b.setAttribute('aria-pressed', picked[p] ? 'true' : 'false');
        updatePhotoMsg();
      });
      grid.appendChild(b);
    });
    managedShown = Math.min(managed.length, managedShown + 12);
    updatePhotoMsg();
  }
  function plural(n) { return n + (n === 1 ? ' image' : ' images'); }
  function updatePhotoMsg() {
    var n = Object.keys(picked).length;
    $('photos-msg').textContent = !managed.length ? 'No photos on the frame yet.'
      : n ? plural(n) + ' picked. Tap again to unpick.' : 'Tap the photos you want to delete. ' + managed.length + ' on the frame.';
    $('photos-more').classList.toggle('hidden', managedShown >= managed.length);
    $('photos-delete').disabled = !n;
    $('photos-delete').textContent = n ? 'Delete ' + plural(n) : 'Delete images';
  }
  function askDeletePhotos() {
    var n = Object.keys(picked).length;
    if (!n) return;
    $('photo-del-title').textContent = 'Delete ' + plural(n) + '?';
    $('photo-del-msg').textContent = (n === 1 ? 'It' : 'They') + ' will be removed from the frame for good.';
    $('photo-del-ok').disabled = false;
    show($('photo-del-dialog'));
  }
  function deletePhotos() {
    var list = Object.keys(picked), failed = 0;
    $('photo-del-ok').disabled = true;
    $('photo-del-msg').textContent = 'Deleting…';
    // One at a time, so a failure leaves the rest of the list accurate.
    list.reduce(function (chain, p) {
      return chain.then(function () {
        return fetch('/__delete-photo?p=' + encodeURIComponent(decodeURIComponent(p)), { method: 'POST' }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          delete picked[p];
          managed = managed.filter(function (x) { return x !== p; });
          managedShown--;
          photos = photos.filter(function (x) { return x !== '/__photos' + p; });
          var b = document.querySelector('#photo-grid button[data-p="' + p.replace(/"/g, '\\"') + '"]');
          if (b) b.parentNode.removeChild(b);
        }).catch(function () { failed++; });
      });
    }, Promise.resolve()).then(function () {
      photosLoaded = 0;
      updatePhotoMsg();
      nextWidgetPhoto();
      if (failed) {
        $('photo-del-msg').textContent = plural(failed) + ' couldn’t be deleted. They’re still picked; try again.';
        $('photo-del-ok').disabled = false;
      } else {
        hide($('photo-del-dialog'));
      }
    });
  }
  function nextWidgetPhoto() {
    var img = document.querySelector('.photo-frame-img');
    if (!img) return;
    loadPhotos().then(function () {
      var empty = document.querySelector('.photo-empty');
      if (!photos.length) { if (empty) empty.style.display = ''; img.removeAttribute('src'); return; }
      if (empty) empty.style.display = 'none';
      img.src = photos[widgetPhotoIdx++ % photos.length];
    });
  }
  var slideNo = 0;
  function nextSlide() {
    var cd = state.countdown.slides && countdownText();
    slideNo++;
    // Every 4th slide is the countdown (or every slide when there are no photos).
    var showCd = cd && (!photos.length || slideNo % 4 === 0);
    $('slide-cd').classList.toggle('hidden', !showCd);
    if (showCd) {
      $('slide-cd-num').textContent = cd.num;
      $('slide-cd-label').textContent = cd.label;
      return;
    }
    if (!photos.length) return;
    var img = $('slide-' + (front === 'a' ? 'b' : 'a'));
    img.onload = function () {
      img.classList.add('visible');
      $('slide-' + front).classList.remove('visible');
      front = front === 'a' ? 'b' : 'a';
    };
    img.src = photos[photoIdx++ % photos.length];
  }
  function startSlideshow() {
    if (isOpen('slideshow')) return;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    loadPhotos().then(function () {
      if (photos.length || (state.countdown.slides && countdownText())) hide($('slide-empty')); else show($('slide-empty'));
      slideNo = 0;
      show($('slideshow'));
      document.body.classList.add('slideshow-on');
      nextSlide();
      clearInterval(slideTimer);
      slideTimer = setInterval(nextSlide, state.slideSec * 1000);
    });
  }
  function stopSlideshow() {
    clearInterval(slideTimer);
    hide($('slideshow'));
    document.body.classList.remove('slideshow-on');
    lastTouch = Date.now();
  }
  function checkIdle() {
    var busy = editMode || isOpen('cd-dialog') || isOpen('guide') || isOpen('cal-dialog') || isOpen('note-editor') || isOpen('typer') || isOpen('qr-dialog') || isOpen('photos-dialog') || isOpen('cal-range-dialog') || isOpen('carousel-dialog') || isOpen('wx-dialog') || isOpen('wx-page') || isOpen('album-dialog') || isOpen('sp-dialog') || isOpen('photo-del-dialog') || isOpen('recipe-qr-dialog') || isOpen('recipe-view') || isOpen('cb-dialog') || isOpen('st-dialog') || isOpen('nw-dialog') || isOpen('tm-dialog') || isOpen('tm-alarm');
    if (!busy && !asleep && state.idleMin > 0 && Date.now() - lastTouch > state.idleMin * 60000) startSlideshow();
  }

  // ---------- first-boot guide ----------
  var GUIDE = [
    { emoji: '👋', title: 'Welcome to your dashboard!', text: 'It shows your calendar, a to-do list, notes, a fun fact and your photos. This short tour shows you how it works. Tap Next to keep going.', extra: 'name' },
    { emoji: '📅', title: 'Your calendar', text: 'The Coming up box lists what’s ahead. Tap it to choose today, this week or the next two weeks. Connect Google, iPhone (iCloud) or Outlook calendars, as many as you like. Tap Connect and scan the code with your phone: you paste the link there, no typing on the frame. You can also do this later in Settings.', extra: 'calendar' },
    { emoji: '✅', title: 'Your to-do list', text: 'Tap “Add something…”. A typing box opens at the top of the screen, above the keyboard. Type, then tap Add. Tap an item to check it off. Tap × to remove it.' },
    { emoji: '📝', title: 'Your notes', text: 'Tap “+ New note” to write one. It opens at the top of the screen so the keyboard never hides your words. Tap a note to read or change it, pick a color, or delete it.' },
    { emoji: '🖼️', title: 'Your photos', text: 'When nobody touches the screen for a few minutes, your photos fill the screen. Tap anywhere to come back. To add photos, anyone on your Wi-Fi can scan a code with their phone camera.', extra: 'photos' },
    { emoji: '⚙️', title: 'Make it yours', text: 'Tap the tiles button at the top (or hold a finger on any box) to rearrange the home screen: drag a box to move it, tap a box for Wider/Taller buttons (or drag its ◢ corner) to resize, tap two boxes to swap them, tap + to add a photo box or a countdown. Tap the gear button for colors, fonts, text size and night mode. Tap the countdown box to change its date.' },
    { emoji: '✋', title: 'If you get stuck', text: 'Hold two fingers still on the screen for 2 seconds to open the frame menu (Wi-Fi, reload). Settings → Reset the dashboard erases everything and shows this tour again.' }
  ];
  var guideStep = 0;

  function renderGuide() {
    var s = GUIDE[guideStep];
    $('guide-emoji').textContent = s.emoji;
    $('guide-title').textContent = s.title;
    $('guide-text').textContent = s.text;
    var extra = $('guide-extra');
    extra.innerHTML = '';
    if (s.extra === 'name') {
      var label = el('label', null, 'What should the dashboard call you?');
      var input = el('input');
      input.type = 'text';
      input.placeholder = 'e.g. Mom';
      input.value = state.name;
      input.addEventListener('input', function () { state.name = input.value.trim(); save(); renderHeader(); });
      label.appendChild(input);
      extra.appendChild(label);
    } else if (s.extra === 'photos') {
      var q = el('button', 'btn', '📱 Show the photo code');
      q.addEventListener('click', openQr);
      extra.appendChild(q);
    } else if (s.extra === 'calendar') {
      var b = el('button', 'btn', state.calendars.length ? '+ Connect another calendar' : '+ Connect a calendar now');
      b.addEventListener('click', openCalDialog);
      var h = el('button', 'btn ghost', 'How do I find my calendar link?');
      h.addEventListener('click', function () { show($('cal-help-dialog')); });
      extra.appendChild(b);
      extra.appendChild(h);
      if (state.calendars.length) extra.appendChild(el('p', 'hint', 'Connected: ' + state.calendars.map(function (c) { return c.name; }).join(', ')));
    }
    var dots = $('guide-dots');
    dots.innerHTML = '';
    GUIDE.forEach(function (_, i) { dots.appendChild(el('span', i === guideStep ? 'on' : '')); });
    $('guide-back').style.visibility = guideStep ? 'visible' : 'hidden';
    $('guide-next').textContent = guideStep === GUIDE.length - 1 ? 'Start using it' : 'Next';
  }
  function openGuide() {
    guideStep = 0;
    hide($('settings'));
    renderGuide();
    show($('guide'));
  }
  function guideNext() {
    if (guideStep < GUIDE.length - 1) { guideStep++; renderGuide(); return; }
    state.guided = true;
    save();
    hide($('guide'));
    lastTouch = Date.now();
  }

  // ---------- wiring ----------
  function on(id, fn) { $(id).addEventListener('click', fn); }
  (function fillSleepTimes() {
    ['sleep-from', 'sleep-to'].forEach(function (id) {
      for (var m = 0; m < 1440; m += 30) {
        var o = el('option', null, new Date(2000, 0, 1, 0, m).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
        o.value = String(m);
        $(id).appendChild(o);
      }
    });
  })();
  on('set-sleep', function () { state.sleepOn = !state.sleepOn; sleepChanged(); });
  $('sleep-from').addEventListener('change', function () { state.sleepFrom = +this.value; sleepChanged(); });
  $('sleep-to').addEventListener('change', function () { state.sleepTo = +this.value; sleepChanged(); });
  on('sleep', wakeAWhile);
  on('album-set', function () {
    hide($('settings'));
    show($('album-dialog'));
    if (IN_KIOSK) showPhoneCode($('album-qr'), $('album-qr-url'), '/recipe', $('album-qr-row'), '&for=album');
    else $('album-qr-row').classList.add('hidden');
  });
  on('album-cancel', function () { hide($('album-dialog')); openSettings(); });
  on('album-type', function () {
    hide($('album-dialog'));
    openTyper('Paste or type the shared album link (or the code after #)', 'Save', function (text) { setAlbum(text); openSettings(); });
  });
  on('album-remove', function () {
    state.album = '';
    save();
    if (IN_KIOSK) fetch('/__icloud?t=').catch(function () {});
    photosLoaded = 0;
    $('album-msg').textContent = 'Album removed from this frame.';
    renderAlbum();
  });
  // A one-minute sleep that wakes with the same alarm as the morning; a tap ends it sooner.
  on('sleep-test', function () {
    hide($('settings'));
    testUntil = Date.now() + 60000;
    wokeUntil = 0;
    checkSleep();
    setTimeout(checkSleep, 61000);
  });
  (function fillHours() {
    ['set-night-from', 'set-night-to'].forEach(function (id) {
      for (var h = 0; h < 24; h++) { var o = el('option', null, hourLabel(h)); o.value = String(h); $(id).appendChild(o); }
    });
  })();
  on('btn-settings', openSettings);
  on('btn-edit', enterEdit);
  on('edit-done', exitEdit);
  on('edit-add', openAddList);
  on('edit-screens', openScreens);
  on('sc-new', function () { nameScreen(null); });
  on('sc-close', function () { hide($('sc-dialog')); });
  on('add-close', function () { hide($('add-dialog')); });
  document.addEventListener('pointermove', function (e) {
    if (drag) { moveDrag(e); return; }
    if (pressTimer && pressStart && Math.abs(e.clientX - pressStart.x) + Math.abs(e.clientY - pressStart.y) > 12) cancelPress();
  });
  document.addEventListener('pointerup', function () { cancelPress(); endDrag(); });
  document.addEventListener('pointercancel', function () { cancelPress(); endDrag(); });
  document.addEventListener('pointerdown', startPress);
  on('btn-photos', startSlideshow);
  on('settings-done', function () {
    state.name = $('set-name').value.trim();
    save();
    renderHeader();
    hide($('settings'));
  });
  $('set-idle').addEventListener('change', function () { state.idleMin = +this.value; save(); });
  $('set-slide').addEventListener('change', function () { state.slideSec = +this.value; save(); });
  $('set-nightby').addEventListener('change', function () { state.nightBy = this.value; lookChanged(); });
  $('cd-label').addEventListener('input', function () { state.countdown.label = this.value.trim(); save(); renderCountdown(); });
  $('cd-date').addEventListener('change', function () { state.countdown.date = this.value; save(); renderCountdown(); });
  on('cd-slides', function () { state.countdown.slides = !state.countdown.slides; save(); renderCdToggle(); });
  on('cd-done', function () { hide($('cd-dialog')); });  $('set-mode').addEventListener('change', function () { state.mode = this.value; lookChanged(); });
  $('set-night-from').addEventListener('change', function () { state.nightFrom = +this.value; lookChanged(); });
  $('set-night-to').addEventListener('change', function () { state.nightTo = +this.value; lookChanged(); });
  $('set-font').addEventListener('change', function () { state.font = this.value; lookChanged(); });
  $('set-zoom').addEventListener('change', function () { state.zoom = +this.value; lookChanged(); });
  on('cal-add-open', openCalDialog);
  on('cal-help', function () { show($('cal-help-dialog')); });
  on('cal-help-close', function () { hide($('cal-help-dialog')); });
  on('cal-cancel', function () { hide($('cal-dialog')); });
  on('cal-save', saveCalendar);
  on('note-done', closeNote);
  on('typer-cancel', closeTyper);
  $('typer-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = $('typer-input').value.trim();
    if (text && typerDone) typerDone(text, $('typer-input').value); // untrimmed too, for Wi-Fi passwords
    closeTyper();
  });
  on('qr-open', openQr);
  on('photos-manage', openPhotoManager);
  on('wx-search', searchWeatherPlace);
  on('wx-unit', function () {
    state.weather.unit = state.weather.unit === 'F' ? 'C' : 'F';
    save();
    this.textContent = state.weather.unit === 'F' ? '°F' : '°C';
    renderWeather();
    refreshWeather();
  });
  on('wx-close', function () { hide($('wx-dialog')); });
  on('wx-page-close', function () { hide($('wx-page')); });
  on('wx-page-settings', function () { hide($('wx-page')); openWeather(); });
  on('sp-add', pickLeague);
  on('st-add', addStock);
  on('sp-tape', function () {
    state.sportsTape = !state.sportsTape;
    save();
    this.textContent = state.sportsTape ? 'On' : 'Off';
    this.classList.toggle('on', state.sportsTape);
    renderWidgets();
  });
  on('st-close', function () { $('st-results').innerHTML = ''; hide($('st-dialog')); });
  on('nw-close', function () { hide($('nw-dialog')); });
  on('nw-qr-back', function () { hide($('nw-qr')); });
  on('nw-tab-heads', function () { newsTab('heads'); });
  ['h', 'm', 's'].forEach(function (k) {
    on('tm-' + k + '-up', function () { stepTimer(k, k === 's' ? 5 : 1); });
    on('tm-' + k + '-down', function () { stepTimer(k, k === 's' ? -5 : -1); });
  });
  [].forEach.call(document.querySelectorAll('[data-min]'), function (b) {
    b.addEventListener('click', function () { var m = +b.getAttribute('data-min'); tmParts = { h: Math.floor(m / 60), m: m % 60, s: 0 }; renderTimerPicker(); });
  });
  on('tm-start', function () {
    hide($('tm-dialog'));
    startTimer(((tmParts.h * 60 + tmParts.m) * 60 + tmParts.s) * 1000);
  });
  on('tm-close', function () { hide($('tm-dialog')); });
  on('tm-alarm-done', stopAlarm);
  $('set-vol').addEventListener('change', function () { fetch('/__volume?v=' + this.value).then(chime, chime); });
  on('vol-test', chime);
  on('upd-check', function () { checkUpdate(true); });
  on('upd-go', installUpdate);
  on('tm-alarm-again', function () { stopAlarm(); startTimer(state.timer.total); });
  on('nw-tab-srcs', function () { newsTab('srcs'); });
  on('nw-prev', function () { nwListPage--; renderNewsList(); });
  on('nw-next', function () { nwListPage++; renderNewsList(); });
  on('st-tape', function () {
    state.stockTape = !state.stockTape;
    save();
    this.textContent = state.stockTape ? 'On' : 'Off';
    this.classList.toggle('on', state.stockTape);
    renderWidgets();
  });
  on('sp-close', function () { hide($('sp-dialog')); });
  on('cal-range-close', function () { hide($('cal-range-dialog')); });
  on('carousel-done', function () { hide($('carousel-dialog')); carouselIdx = 0; renderWidgets(); });
  on('photos-more', showMorePhotos);
  on('photos-close', function () { hide($('photos-dialog')); });
  on('photo-del-cancel', function () { hide($('photo-del-dialog')); });
  on('photo-del-ok', deletePhotos);
  on('photos-delete', askDeletePhotos);
  on('qr-close', function () { hide($('qr-dialog')); });
  on('btn-recipe', openRecipeQr);
  on('recipe-save', function () {
    if (!shownRecipe || inCookbook(shownRecipe)) return;
    state.cookbook.push(shownRecipe);
    save();
    renderSaveBtn();
    renderCookbookBox();
    toast('📖 Saved to your Cookbook.');
  });
  on('cb-close', function () { $('cb-search').blur(); hide($('cb-dialog')); });
  $('cb-search').addEventListener('input', renderCookbookList);
  // Keep the search box focused when a result is tapped: losing focus resizes the dialog under the
  // finger, and the tap would miss.
  $('cb-list').addEventListener('mousedown', function (e) { e.preventDefault(); });
  setInterval(function () { cbIdx++; renderCookbookBox(); }, 8000);
  on('recipe-qr-close', function () { hide($('recipe-qr-dialog')); });
  on('recipe-qr-saved', function () { hide($('recipe-qr-dialog')); openCookbook(); });
  on('recipe-close', function () {
    hide($('recipe-view'));
    try { localStorage.removeItem('fd:recipe'); } catch (e) { /* nothing saved */ }
  });
  // A recipe stays up until it's closed, even if the dashboard reloads.
  try { var savedRecipe = JSON.parse(localStorage.getItem('fd:recipe')); if (savedRecipe && savedRecipe.name) showRecipe(savedRecipe); } catch (e) { /* none saved */ }
  on('note-delete', deleteNote);
  on('guide-again', openGuide);
  on('reset', resetAll);
  on('guide-next', guideNext);
  on('guide-back', function () { if (guideStep) { guideStep--; renderGuide(); } });
  $('slideshow').addEventListener('click', stopSlideshow);
  ['touchstart', 'mousedown', 'keydown'].forEach(function (t) {
    document.addEventListener(t, function () { lastTouch = Date.now(); }, true);
  });
  // The calendar dialog can open from the guide; refresh the guide's step when it closes.
  new MutationObserver(function () { if (isOpen('guide')) renderGuide(); })
    .observe($('cal-dialog'), { attributes: true, attributeFilter: ['class'] });

  applyLook();
  renderHeader();
  // A web font can arrive after the first layout and change how text wraps; fit things again then.
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { renderHeader(); pageSports(); pageStocks(); pageNews(); });
  tickClock();
  renderWidgets();
  refreshCalendars();
  if (!state.guided) openGuide();

  setInterval(function () { tickClock(); tickTimer(); }, 1000);
  setInterval(function () { renderHeader(); applyLook(); checkSleep(); }, 60000);
  checkSleep();
  document.addEventListener('visibilitychange', checkSleep);
  setInterval(checkIdle, 15000);
  setTimeout(syncAlbum, 90000);
  setInterval(syncAlbum, 4 * 3600000);
  // The new version tells the frame it started fine; otherwise the frame goes back to the old one.
  setTimeout(checkClock, 20000);
  if (IN_KIOSK) { fetch('/__update-ok').catch(function () {}); setTimeout(function () { checkUpdate(false); }, 60000); }
  setInterval(function () {
    var d = new Date(), day = d.toDateString();
    if (d.getHours() === 3 && lastUpdateCheck !== day) { lastUpdateCheck = day; checkUpdate(false); }
    if (d.getHours() === 0 && lastClockCheck !== day) { lastClockCheck = day; checkClock(); }
  }, 10 * 60000);
  setInterval(refreshCalendars, 15 * 60000);
  setInterval(refreshWeather, 30 * 60000);
  refreshWeather();
  refreshSports();
  setInterval(function () { spPage++; pageSports(); stPage++; pageStocks(); nwPage++; pageNews(); }, 8000);
  refreshNews();
  refreshStocks();
  setInterval(checkPhoneCalendars, 5000);
  setInterval(tickCarousel, 1000);
  setInterval(nextWidgetPhoto, 30000);
  // Drop finished events, roll over to the next day, and keep the countdown current.
  setInterval(function () { renderAgenda(); renderCountdown(); renderFact(); renderWord(); }, 5 * 60000);
})();
