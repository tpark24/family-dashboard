/* Family Dashboard. Plain ES2017 for the frame's old WebView: no modules, no ?. or ??. */
(function () {
  'use strict';

  var KEY = 'fd:v1', CAL_CACHE = 'fd:cal';
  var COLORS = ['#e0684b', '#3f8f6b', '#4a74c9', '#9b59b6', '#d4a017', '#e05d9a'];
  var WIDGETS = {
    clock: { label: 'Clock', icon: '🕰️' },
    calendar: { label: 'Calendar', icon: '📅' },
    todo: { label: 'To-do list', icon: '✅' },
    note: { label: 'Note', icon: '📝' }
  };
  var IN_KIOSK = location.host === '127.0.0.1:8765';

  function defaults() {
    return {
      name: '',
      widgets: [{ id: 'clock', on: true }, { id: 'calendar', on: true }, { id: 'todo', on: true }, { id: 'note', on: true }],
      calendars: [], todos: [], note: '', idleMin: 3, slideSec: 20, guided: false
    };
  }

  function load() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* first boot or bad data */ }
    var d = defaults();
    if (!s || typeof s !== 'object') return d;
    Object.keys(d).forEach(function (k) { if (!(k in s)) s[k] = d[k]; });
    // Keep widgets added in later versions.
    Object.keys(WIDGETS).forEach(function (id) {
      if (!s.widgets.some(function (w) { return w.id === id; })) s.widgets.push({ id: id, on: false });
    });
    s.widgets = s.widgets.filter(function (w) { return WIDGETS[w.id]; });
    return s;
  }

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
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function timeText(d) { return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function dayLabel(d) {
    var today = new Date(), tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    if (sameDay(d, today)) return 'Today';
    if (sameDay(d, tomorrow)) return 'Tomorrow';
    return d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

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
      box.classList.add('w-clock');
      box.appendChild(el('div', 'clock-time', ''));
      box.appendChild(el('div', 'clock-date', ''));
      tickClock();
    },
    calendar: function (box) {
      box.classList.add('w-calendar');
      box.appendChild(el('h2', null, 'Coming up'));
      box.appendChild(el('div', 'agenda', ''));
      renderAgenda();
    },
    todo: function (box) {
      box.classList.add('w-todo');
      box.appendChild(el('h2', null, 'To-do'));
      var form = el('form', 'todo-add');
      var input = el('input');
      input.type = 'text';
      input.placeholder = 'Add something…';
      var btn = el('button', 'btn', 'Add');
      btn.type = 'submit';
      form.appendChild(input);
      form.appendChild(btn);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var text = input.value.trim();
        if (!text) return;
        state.todos.push({ id: uid(), text: text, done: false });
        input.value = '';
        input.blur();
        save();
        renderTodos();
      });
      box.appendChild(form);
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
    note: function (box) {
      box.classList.add('w-note');
      box.appendChild(el('h2', null, 'Note'));
      var ta = el('textarea');
      ta.placeholder = 'Tap to write a note…';
      ta.value = state.note;
      ta.addEventListener('input', function () { state.note = ta.value; save(); });
      box.appendChild(ta);
    }
  };

  function renderWidgets() {
    var root = $('widgets');
    root.innerHTML = '';
    var on = state.widgets.filter(function (w) { return w.on; });
    root.className = 'widgets count-' + on.length;
    on.forEach(function (w) {
      var box = el('section', 'widget');
      root.appendChild(box);
      builders[w.id](box);
    });
    if (!on.length) {
      var empty = el('section', 'widget empty', 'Everything is turned off. Tap ⚙️ to choose what to show.');
      root.appendChild(empty);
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
      if (!$('settings').classList.contains('hidden')) renderCalendarSettings();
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
    renderColorPicker();
    show($('cal-dialog'));
  }
  function renderColorPicker() {
    var box = $('cal-colors');
    box.innerHTML = '';
    COLORS.forEach(function (c) {
      var b = el('button', 'swatch' + (c === calColor ? ' picked' : ''));
      b.style.background = c;
      b.setAttribute('aria-label', 'Color ' + c);
      b.addEventListener('click', function () { calColor = c; renderColorPicker(); });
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
      toggle.addEventListener('click', function () { w.on = !w.on; save(); renderWidgetSettings(); renderWidgets(); });
      row.appendChild(toggle);
      row.appendChild(el('span', 'set-label', WIDGETS[w.id].icon + '  ' + WIDGETS[w.id].label));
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
  }
  function move(i, dir) {
    var w = state.widgets.splice(i, 1)[0];
    state.widgets.splice(i + dir, 0, w);
    save();
    renderWidgetSettings();
    renderWidgets();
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
  function openSettings() {
    $('set-name').value = state.name;
    $('set-idle').value = String(state.idleMin);
    $('set-slide').value = String(state.slideSec);
    resetArmed = false;
    $('reset').textContent = 'Reset the dashboard';
    renderWidgetSettings();
    renderCalendarSettings();
    show($('settings'));
  }
  var resetArmed = false;
  function resetAll() {
    if (!resetArmed) { resetArmed = true; $('reset').textContent = 'Tap again to erase everything'; return; }
    try { localStorage.removeItem(KEY); localStorage.removeItem(CAL_CACHE); } catch (e) { /* nothing stored */ }
    // Drop ?ics= so a reset really starts empty.
    location.replace(location.pathname);
  }

  // ---------- slideshow ----------
  var photos = [], photoIdx = 0, slideTimer = null, front = 'a', lastTouch = Date.now();

  function loadPhotos() {
    if (!IN_KIOSK) return Promise.resolve();
    return fetch('/__photos/').then(function (r) { return r.json(); }).then(function (list) {
      photos = list.map(function (p) { return '/__photos' + p; });
      for (var i = photos.length - 1; i > 0; i--) { // shuffle
        var j = Math.floor(Math.random() * (i + 1)), t = photos[i];
        photos[i] = photos[j]; photos[j] = t;
      }
    }).catch(function () { photos = []; });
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
    if (!$('slideshow').classList.contains('hidden')) return;
    document.activeElement && document.activeElement.blur && document.activeElement.blur();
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
    var busy = !$('guide').classList.contains('hidden') || !$('cal-dialog').classList.contains('hidden');
    if (!busy && state.idleMin > 0 && Date.now() - lastTouch > state.idleMin * 60000) startSlideshow();
  }

  // ---------- first-boot guide ----------
  var GUIDE = [
    { emoji: '👋', title: 'Welcome to your dashboard!', text: 'It shows your calendar, a to-do list, a note and your photos. This short tour shows you how it works. Tap Next to keep going.', extra: 'name' },
    { emoji: '📅', title: 'Your calendar', text: 'The Coming up box lists the next two weeks. You can connect Google, iPhone (iCloud) or Outlook calendars, as many as you like. You can also do this later in Settings.', extra: 'calendar' },
    { emoji: '✅', title: 'Your to-do list', text: 'Tap the box that says “Add something…”, type, then tap Add. Tap an item to check it off. Tap × to remove it.' },
    { emoji: '🖼️', title: 'Your photos', text: 'When nobody touches the screen for a few minutes, your photos fill the screen. Tap anywhere to come back. The 🖼️ button at the top shows them any time.' },
    { emoji: '⚙️', title: 'Make it yours', text: 'Tap ⚙️ at the top right to turn boxes on or off, move them around, change your name, or add calendars.' },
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
  on('cal-add-open', openCalDialog);
  on('cal-help', function () { show($('cal-help-dialog')); });
  on('cal-help-close', function () { hide($('cal-help-dialog')); });
  on('cal-cancel', function () { hide($('cal-dialog')); });
  on('cal-save', saveCalendar);
  on('guide-again', openGuide);
  on('reset', resetAll);
  on('guide-next', guideNext);
  on('guide-back', function () { if (guideStep) { guideStep--; renderGuide(); } });
  $('slideshow').addEventListener('click', stopSlideshow);
  ['touchstart', 'mousedown', 'keydown'].forEach(function (t) {
    document.addEventListener(t, function () { lastTouch = Date.now(); }, true);
  });
  // The calendar dialog can open from the guide; refresh the guide's step when it closes.
  new MutationObserver(function () { if (!$('guide').classList.contains('hidden')) renderGuide(); })
    .observe($('cal-dialog'), { attributes: true, attributeFilter: ['class'] });

  renderHeader();
  renderWidgets();
  refreshCalendars();
  if (!state.guided) openGuide();

  setInterval(tickClock, 1000);
  setInterval(renderHeader, 60000);
  setInterval(checkIdle, 15000);
  setInterval(refreshCalendars, 15 * 60000);
  // Drop finished events and roll over to the next day.
  setInterval(renderAgenda, 5 * 60000);
})();
