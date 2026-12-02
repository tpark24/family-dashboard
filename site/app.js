/* Family Dashboard. Plain ES2017 for the frame's old WebView: no modules, no ?. or ??. */
(function () {
  'use strict';

  var KEY = 'fd:v1', CAL_CACHE = 'fd:cal';
  var COLORS = ['#e0684b', '#3f8f6b', '#4a74c9', '#9b59b6', '#d4a017', '#e05d9a'];
  var NOTE_COLORS = ['#fff6d8', '#ffe1e1', '#dff3e4', '#dde9ff', '#efe3ff'];
  var WIDGETS = {
    clock: { label: 'Clock', icon: '🕰️' },
    calendar: { label: 'Calendar', icon: '📅' },
    todo: { label: 'To-do list', icon: '✅' },
    notes: { label: 'Notes', icon: '📝' },
    photos: { label: 'Photos', icon: '🖼️' },
    fact: { label: 'Fun fact', icon: '💡' },
    countdown: { label: 'Countdown', icon: '⏳' }
  };
  var SIZES = { small: [1, 1], wide: [2, 1], tall: [1, 2], big: [2, 2] };
  var SIZE_LABELS = { small: 'Small', wide: 'Wide', tall: 'Tall', big: 'Big' };
  var GRID_CELLS = 8; // 4 columns x 2 rows
  // Light and dark palettes per theme: [bg, card, ink, muted, line, accent]
  var THEMES = {
    cream: { name: 'Cream', light: ['#f6f1ea', '#fffdf9', '#2b2622', '#8a8079', '#e7ded3', '#e0684b'], dark: ['#1d1a17', '#2a2622', '#f3ece4', '#a59b92', '#3d3731', '#f08a6c'] },
    sage: { name: 'Sage', light: ['#eef2ea', '#fbfdf8', '#24302a', '#7c8a80', '#dbe4d6', '#3f8f6b'], dark: ['#161c18', '#212a24', '#e8f0ea', '#97a69c', '#334038', '#6cc296'] },
    ocean: { name: 'Ocean', light: ['#eaf1f7', '#fafcfe', '#1f2a36', '#74859a', '#d6e2ee', '#4a74c9'], dark: ['#131a22', '#1d2631', '#e6eef7', '#93a4b8', '#2f3c4b', '#7aa2ec'] },
    blush: { name: 'Blush', light: ['#f8ecee', '#fffafb', '#33242a', '#937b84', '#efdbe0', '#e05d9a'], dark: ['#1e1619', '#2b2024', '#f6e9ee', '#ae97a0', '#433239', '#f088b8'] },
    slate: { name: 'Slate', light: ['#eceef1', '#fbfbfc', '#22262b', '#7d848d', '#dcdfe4', '#5c6b7a'], dark: ['#15171a', '#202328', '#eceef1', '#9aa1aa', '#353a41', '#9fb0c2'] }
  };
  var FONTS = {
    classic: { body: '-apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif', head: '' },
    rounded: { body: 'Nunito, sans-serif', head: '' },
    elegant: { body: 'Lora, Georgia, serif', head: '' },
    handwritten: { body: 'Nunito, sans-serif', head: 'Caveat, cursive' }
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
        { id: 'clock', on: true, size: 'small' }, { id: 'calendar', on: true, size: 'tall' },
        { id: 'todo', on: true, size: 'tall' }, { id: 'notes', on: true, size: 'tall' },
        { id: 'fact', on: true, size: 'small' }, { id: 'photos', on: false, size: 'wide' },
        { id: 'countdown', on: false, size: 'small' }
      ],
      calendars: [], todos: [], notes: [], idleMin: 3, slideSec: 20, guided: false,
      countdown: { label: 'Christmas', date: nextChristmas() },
      theme: 'cream', accent: '', mode: 'light', nightFrom: 20, nightTo: 7, font: 'classic', zoom: 1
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
    s.widgets = s.widgets.filter(function (w) { return WIDGETS[w.id]; });
    d.widgets.forEach(function (dw) {
      var w = s.widgets.filter(function (x) { return x.id === dw.id; })[0];
      if (!w) s.widgets.push({ id: dw.id, on: false, size: dw.size });
      else if (!SIZES[w.size]) w.size = dw.size;
    });
    return s;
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
    root.setProperty('--field', dark ? p[1] : '#ffffff');
    var f = FONTS[state.font] || FONTS.classic;
    root.setProperty('--font', f.body);
    root.setProperty('--head-font', f.head || f.body);
    document.body.classList.toggle('dark', dark);
    document.body.style.zoom = state.zoom;
  }

  // ---------- header ----------
  function renderHeader() {
    var h = new Date().getHours();
    var part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    $('greeting').textContent = part + (state.name ? ', ' + state.name : '');
    $('today').textContent = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  }

  // ---------- widgets ----------
  var builders = {
    clock: function (box) {
      box.appendChild(el('div', 'clock-time', ''));
      box.appendChild(el('div', 'clock-date', ''));
      tickClock();
    },
    calendar: function (box) {
      box.appendChild(el('h2', null, 'Coming up'));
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
      box.appendChild(el('h2', null, '💡 Fun fact'));
      box.appendChild(el('p', 'fact-text', ''));
      box.appendChild(el('div', 'hint', 'Tap for another'));
      box.addEventListener('click', function () { factIdx++; renderFact(); });
      renderFact();
    },
    countdown: function (box) {
      box.appendChild(el('div', 'cd-num', ''));
      box.appendChild(el('div', 'cd-label', ''));
      renderCountdown();
    }
  };

  function cellsUsed() {
    return state.widgets.reduce(function (n, w) { return w.on ? n + SIZES[w.size][0] * SIZES[w.size][1] : n; }, 0);
  }

  function renderWidgets() {
    var root = $('widgets');
    root.innerHTML = '';
    var on = state.widgets.filter(function (w) { return w.on; });
    on.forEach(function (w) {
      var box = el('section', 'widget w-' + w.id + ' size-' + w.size);
      var sz = SIZES[w.size];
      box.style.gridColumn = 'span ' + sz[0];
      box.style.gridRow = 'span ' + sz[1];
      root.appendChild(box);
      builders[w.id](box);
    });
    if (!on.length) {
      root.appendChild(el('section', 'widget empty', 'Everything is turned off. Tap ⚙️ to choose what to show.'));
    }
  }

  function tickClock() {
    var t = document.querySelector('.clock-time');
    var now = new Date();
    if (t) {
      t.textContent = timeText(now).replace(/\s?[AP]M$/i, '');
      document.querySelector('.clock-date').textContent = now.toLocaleDateString([], { weekday: 'long' });
    }
    $('slide-clock').textContent = timeText(now);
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
    if (clear) clear.style.visibility = state.todos.some(function (t) { return t.done; }) ? 'visible' : 'hidden';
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
  function openQr() {
    $('qr-code').innerHTML = '';
    $('qr-url').textContent = 'Getting the frame’s address…';
    show($('qr-dialog'));
    var info = IN_KIOSK ? fetch('/__upload-info').then(function (r) { return r.json(); }) : Promise.resolve({ url: '' });
    info.catch(function () { return { url: '' }; }).then(function (d) {
      if (!d.url) {
        $('qr-url').textContent = 'The frame isn’t on Wi-Fi right now. Connect it to Wi-Fi and try again.';
        return;
      }
      var qr = qrcode(0, 'M');
      qr.addData(d.url);
      qr.make();
      $('qr-code').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      $('qr-url').textContent = 'Or type this into the phone’s browser: ' + d.url;
    });
  }

  // ---------- fun fact & countdown ----------
  var factIdx = Math.floor(Date.now() / 3600000); // a new fact every hour
  function renderFact() {
    var t = document.querySelector('.fact-text');
    var facts = window.FUN_FACTS || [];
    if (t && facts.length) t.textContent = facts[factIdx % facts.length];
  }
  function renderCountdown() {
    var num = document.querySelector('.cd-num');
    if (!num) return;
    var parts = (state.countdown.date || '').split('-');
    var label = document.querySelector('.cd-label');
    if (parts.length !== 3) { num.textContent = '–'; label.textContent = 'Set a date in ⚙️ Settings'; return; }
    var target = new Date(+parts[0], +parts[1] - 1, +parts[2]), now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var days = Math.round((target - today) / 86400000);
    var what = state.countdown.label || 'the big day';
    if (days > 0) { num.textContent = days; label.textContent = (days === 1 ? 'day' : 'days') + ' until ' + what; }
    else if (days === 0) { num.textContent = '🎉'; label.textContent = 'Today is ' + what + '!'; }
    else { num.textContent = -days; label.textContent = (days === -1 ? 'day' : 'days') + ' since ' + what; }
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
    box.innerHTML = '';
    if (!state.calendars.length) {
      box.appendChild(el('p', 'muted', 'No calendar connected yet.'));
      var b = el('button', 'btn', '+ Connect a calendar');
      b.addEventListener('click', openCalDialog);
      box.appendChild(b);
      return;
    }
    var now = new Date();
    var from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 14);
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
      box.appendChild(el('p', 'muted', anyLoaded ? 'Nothing on the calendar for the next two weeks.' : 'Loading your calendar…'));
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
    show($('cal-dialog'));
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
    fetchCalendar(cal).then(function () {
      state.calendars.push(cal);
      save();
      hide($('cal-dialog'));
      refreshCalendars();
      renderCalendarSettings();
    }).catch(function () {
      $('cal-status').textContent = 'That link didn’t work. Check that it’s the private iCal/ICS address and that the frame is on Wi-Fi.';
    }).then(function () { $('cal-save').disabled = false; });
  }

  // ---------- settings ----------
  function renderWidgetSettings() {
    var box = $('set-widgets');
    box.innerHTML = '';
    state.widgets.forEach(function (w, i) {
      var row = el('div', 'set-row');
      var toggle = el('button', 'toggle' + (w.on ? ' on' : ''), w.on ? 'On' : 'Off');
      toggle.addEventListener('click', function () { w.on = !w.on; changedLayout(); });
      row.appendChild(toggle);
      row.appendChild(el('span', 'set-label', WIDGETS[w.id].icon + '  ' + WIDGETS[w.id].label));
      var size = el('select', 'short');
      Object.keys(SIZES).forEach(function (k) {
        var o = el('option', null, SIZE_LABELS[k]);
        o.value = k;
        size.appendChild(o);
      });
      size.value = w.size;
      size.addEventListener('change', function () { w.size = size.value; changedLayout(); });
      row.appendChild(size);
      var up = el('button', 'arrow', '▲');
      up.setAttribute('aria-label', 'Move up');
      up.disabled = i === 0;
      up.addEventListener('click', function () { move(i, -1); });
      var down = el('button', 'arrow', '▼');
      down.setAttribute('aria-label', 'Move down');
      down.disabled = i === state.widgets.length - 1;
      down.addEventListener('click', function () { move(i, 1); });
      row.appendChild(up);
      row.appendChild(down);
      box.appendChild(row);
    });
    var used = cellsUsed();
    $('set-fit').textContent = used > GRID_CELLS
      ? 'That’s more than fits on the screen (' + used + ' of ' + GRID_CELLS + ' spaces). Make some boxes smaller or turn one off.'
      : 'Space used: ' + used + ' of ' + GRID_CELLS + '.';
    $('set-fit').classList.toggle('warn', used > GRID_CELLS);
  }
  function changedLayout() { save(); renderWidgetSettings(); renderWidgets(); }
  function move(i, dir) {
    var w = state.widgets.splice(i, 1)[0];
    state.widgets.splice(i + dir, 0, w);
    changedLayout();
  }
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
      var b = el('button', 'theme-chip' + (k === state.theme ? ' picked' : ''), THEMES[k].name);
      b.style.background = THEMES[k].light[0];
      b.style.color = THEMES[k].light[2];
      b.style.borderBottomColor = THEMES[k].light[5];
      b.addEventListener('click', function () { state.theme = k; state.accent = ''; lookChanged(); });
      themes.appendChild(b);
    });
    renderSwatches($('set-accents'), COLORS, state.accent, function (c) { state.accent = c; lookChanged(); });
    $('set-mode').value = state.mode;
    $('set-night-row').style.display = state.mode === 'auto' ? '' : 'none';
    $('set-night-from').value = String(state.nightFrom);
    $('set-night-to').value = String(state.nightTo);
    $('set-font').value = state.font;
    $('set-zoom').value = String(state.zoom);
  }
  function lookChanged() { save(); applyLook(); renderLookSettings(); }
  function openSettings() {
    $('set-name').value = state.name;
    $('set-idle').value = String(state.idleMin);
    $('set-slide').value = String(state.slideSec);
    $('set-cd-label').value = state.countdown.label;
    $('set-cd-date').value = state.countdown.date;
    resetArmed = false;
    $('reset').textContent = 'Reset the dashboard';
    renderWidgetSettings();
    renderCalendarSettings();
    renderLookSettings();
    show($('settings'));
  }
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
  function nextSlide() {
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
      if (photos.length) hide($('slide-empty')); else show($('slide-empty'));
      show($('slideshow'));
      nextSlide();
      clearInterval(slideTimer);
      slideTimer = setInterval(nextSlide, state.slideSec * 1000);
    });
  }
  function stopSlideshow() {
    clearInterval(slideTimer);
    hide($('slideshow'));
    lastTouch = Date.now();
  }
  function checkIdle() {
    var busy = isOpen('guide') || isOpen('cal-dialog') || isOpen('note-editor') || isOpen('typer') || isOpen('qr-dialog');
    if (!busy && state.idleMin > 0 && Date.now() - lastTouch > state.idleMin * 60000) startSlideshow();
  }

  // ---------- first-boot guide ----------
  var GUIDE = [
    { emoji: '👋', title: 'Welcome to your dashboard!', text: 'It shows your calendar, a to-do list, notes, a fun fact and your photos. This short tour shows you how it works. Tap Next to keep going.', extra: 'name' },
    { emoji: '📅', title: 'Your calendar', text: 'The Coming up box lists the next two weeks. You can connect Google, iPhone (iCloud) or Outlook calendars, as many as you like. You can also do this later in Settings.', extra: 'calendar' },
    { emoji: '✅', title: 'Your to-do list', text: 'Tap “Add something…”. A typing box opens at the top of the screen, above the keyboard. Type, then tap Add. Tap an item to check it off. Tap × to remove it.' },
    { emoji: '📝', title: 'Your notes', text: 'Tap “+ New note” to write one. It opens at the top of the screen so the keyboard never hides your words. Tap a note to read or change it, pick a color, or delete it.' },
    { emoji: '🖼️', title: 'Your photos', text: 'When nobody touches the screen for a few minutes, your photos fill the screen. Tap anywhere to come back. To add photos, anyone on your Wi-Fi can scan a code with their phone camera.', extra: 'photos' },
    { emoji: '⚙️', title: 'Make it yours', text: 'Tap ⚙️ at the top right to choose which boxes show and how big they are, add a photo box or a countdown, and pick colors, fonts, text size and night mode.' },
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
  (function fillHours() {
    ['set-night-from', 'set-night-to'].forEach(function (id) {
      for (var h = 0; h < 24; h++) { var o = el('option', null, hourLabel(h)); o.value = String(h); $(id).appendChild(o); }
    });
  })();
  on('btn-settings', openSettings);
  on('btn-photos', startSlideshow);
  on('settings-done', function () {
    state.name = $('set-name').value.trim();
    save();
    renderHeader();
    hide($('settings'));
  });
  $('set-idle').addEventListener('change', function () { state.idleMin = +this.value; save(); });
  $('set-slide').addEventListener('change', function () { state.slideSec = +this.value; save(); });
  $('set-cd-label').addEventListener('input', function () { state.countdown.label = this.value.trim(); save(); renderCountdown(); });
  $('set-cd-date').addEventListener('change', function () { state.countdown.date = this.value; save(); renderCountdown(); });
  $('set-mode').addEventListener('change', function () { state.mode = this.value; lookChanged(); });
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
    if (text && typerDone) typerDone(text);
    closeTyper();
  });
  on('qr-open', openQr);
  on('qr-close', function () { hide($('qr-dialog')); });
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
  renderWidgets();
  refreshCalendars();
  if (!state.guided) openGuide();

  setInterval(tickClock, 1000);
  setInterval(function () { renderHeader(); applyLook(); }, 60000);
  setInterval(checkIdle, 15000);
  setInterval(refreshCalendars, 15 * 60000);
  setInterval(nextWidgetPhoto, 30000);
  // Drop finished events, roll over to the next day, and keep the countdown current.
  setInterval(function () { renderAgenda(); renderCountdown(); }, 5 * 60000);
  setInterval(function () { factIdx++; renderFact(); }, 60 * 60000);
})();
