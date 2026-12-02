/* Minimal iCalendar (.ics) reader: events, all-day events, time zones, common repeat rules.
 * Plain ES2017 so it runs on the frame's old Android WebView (Chrome 61). */
(function (root) {
  'use strict';

  // Outlook feeds often use Windows zone names, which Intl doesn't know.
  var WINDOWS_ZONES = {
    'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago',
    'Mountain Standard Time': 'America/Denver', 'US Mountain Standard Time': 'America/Phoenix',
    'Pacific Standard Time': 'America/Los_Angeles', 'Alaskan Standard Time': 'America/Anchorage',
    'Hawaiian Standard Time': 'Pacific/Honolulu', 'Atlantic Standard Time': 'America/Halifax',
    'GMT Standard Time': 'Europe/London', 'W. Europe Standard Time': 'Europe/Berlin',
    'Romance Standard Time': 'Europe/Paris', 'Central Europe Standard Time': 'Europe/Budapest',
    'Korea Standard Time': 'Asia/Seoul', 'Tokyo Standard Time': 'Asia/Tokyo',
    'China Standard Time': 'Asia/Shanghai', 'India Standard Time': 'Asia/Kolkata',
    'AUS Eastern Standard Time': 'Australia/Sydney', 'UTC': 'UTC'
  };
  var DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  var fmtCache = {};

  function zoneFormatter(tz) {
    if (!(tz in fmtCache)) {
      try {
        fmtCache[tz] = new Intl.DateTimeFormat('en-US', {
          timeZone: tz, hour12: false, year: 'numeric', month: 'numeric', day: 'numeric',
          hour: 'numeric', minute: 'numeric', second: 'numeric'
        });
      } catch (e) { fmtCache[tz] = null; }
    }
    return fmtCache[tz];
  }

  // Milliseconds the zone is ahead of UTC at the given instant.
  function zoneOffset(ms, tz) {
    var f = zoneFormatter(tz);
    if (!f) return -new Date(ms).getTimezoneOffset() * 60000;
    var p = {};
    f.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = +x.value; });
    var asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
    return asUtc - Math.floor(ms / 1000) * 1000;
  }

  // Wall-clock time in a zone (or the frame's own zone when tz is empty) to a Date.
  function makeDate(y, mo, d, h, mi, s, tz) {
    if (!tz) return new Date(y, mo, d, h, mi, s);
    if (tz === 'UTC') return new Date(Date.UTC(y, mo, d, h, mi, s));
    var guess = Date.UTC(y, mo, d, h, mi, s);
    var t = guess - zoneOffset(guess, tz);
    return new Date(guess - zoneOffset(t, tz));
  }

  function normalizeZone(tzid) {
    if (!tzid) return '';
    tzid = tzid.replace(/^"|"$/g, '');
    if (WINDOWS_ZONES[tzid]) return WINDOWS_ZONES[tzid];
    return zoneFormatter(tzid) ? tzid : '';
  }

  // Returns {y, mo, d, h, mi, s, tz, allDay} (wall-clock parts) or null.
  function parseDateParts(value, params) {
    var m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec((value || '').trim());
    if (!m) return null;
    var allDay = !m[4] || params.VALUE === 'DATE';
    return {
      y: +m[1], mo: +m[2] - 1, d: +m[3],
      h: allDay ? 0 : +m[4], mi: allDay ? 0 : +m[5], s: allDay ? 0 : +(m[6] || 0),
      tz: allDay ? '' : (m[7] ? 'UTC' : normalizeZone(params.TZID)),
      allDay: allDay
    };
  }

  function partsToDate(p) { return makeDate(p.y, p.mo, p.d, p.h, p.mi, p.s, p.tz); }

  function unescapeText(v) {
    return v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  }

  function parseLines(text) {
    var lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    var out = [];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line) continue;
      // The value starts at the first colon that isn't inside a quoted parameter.
      var inQuote = false, idx = -1;
      for (var j = 0; j < line.length; j++) {
        var c = line[j];
        if (c === '"') inQuote = !inQuote;
        else if (c === ':' && !inQuote) { idx = j; break; }
      }
      if (idx < 0) continue;
      var head = line.slice(0, idx).split(';');
      var params = {};
      for (var k = 1; k < head.length; k++) {
        var eq = head[k].indexOf('=');
        if (eq > 0) params[head[k].slice(0, eq).toUpperCase()] = head[k].slice(eq + 1);
      }
      out.push({ name: head[0].toUpperCase(), params: params, value: line.slice(idx + 1) });
    }
    return out;
  }

  // Reads VEVENTs into plain objects.
  function parseEvents(text) {
    var events = [], ev = null, depth = 0;
    parseLines(text).forEach(function (l) {
      if (l.name === 'BEGIN') {
        if (l.value === 'VEVENT') { ev = { exdates: [] }; depth = 0; }
        else if (ev) depth++;
        return;
      }
      if (l.name === 'END') {
        if (l.value === 'VEVENT' && ev) { if (ev.start) events.push(ev); ev = null; }
        else if (ev) depth--;
        return;
      }
      if (!ev || depth > 0) return; // skip VALARM etc.
      switch (l.name) {
        case 'SUMMARY': ev.title = unescapeText(l.value); break;
        case 'LOCATION': ev.location = unescapeText(l.value); break;
        case 'UID': ev.uid = l.value; break;
        case 'STATUS': ev.status = l.value.toUpperCase(); break;
        case 'DTSTART': ev.start = parseDateParts(l.value, l.params); break;
        case 'DTEND': ev.end = parseDateParts(l.value, l.params); break;
        case 'DURATION': ev.duration = parseDuration(l.value); break;
        case 'RRULE': ev.rrule = parseRule(l.value); break;
        case 'RECURRENCE-ID': ev.recurrenceId = parseDateParts(l.value, l.params); break;
        case 'EXDATE':
          l.value.split(',').forEach(function (v) {
            var p = parseDateParts(v, l.params);
            if (p) ev.exdates.push(partsToDate(p).getTime());
          });
          break;
      }
    });
    return events;
  }

  function parseDuration(v) {
    var m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v);
    if (!m) return 0;
    var ms = (((+(m[2] || 0) * 7 + +(m[3] || 0)) * 24 + +(m[4] || 0)) * 60 + +(m[5] || 0)) * 60000 + +(m[6] || 0) * 1000;
    return m[1] === '-' ? -ms : ms;
  }

  function parseRule(v) {
    var r = {};
    v.split(';').forEach(function (part) {
      var eq = part.indexOf('=');
      if (eq > 0) r[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1);
    });
    var rule = {
      freq: r.FREQ, interval: Math.max(1, +(r.INTERVAL || 1)), count: r.COUNT ? +r.COUNT : 0,
      until: null, byday: [], bymonthday: [], bymonth: []
    };
    if (r.UNTIL) {
      var u = parseDateParts(r.UNTIL, {});
      // A date-only UNTIL includes that whole day.
      if (u) rule.until = u.allDay ? new Date(u.y, u.mo, u.d, 23, 59, 59).getTime() : partsToDate(u).getTime();
    }
    if (r.BYDAY) r.BYDAY.split(',').forEach(function (d) {
      var m = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(d.trim());
      if (m) rule.byday.push({ n: m[1] ? +m[1] : 0, wd: DAY_CODES.indexOf(m[2]) });
    });
    if (r.BYMONTHDAY) rule.bymonthday = r.BYMONTHDAY.split(',').map(Number);
    if (r.BYMONTH) rule.bymonth = r.BYMONTH.split(',').map(function (x) { return +x - 1; });
    return rule;
  }

  function daysInMonth(y, mo) { return new Date(y, mo + 1, 0).getDate(); }

  // Days of a month matching BYDAY / BYMONTHDAY, or the start's day of month.
  function monthDays(y, mo, rule, startDay) {
    var dim = daysInMonth(y, mo), out = [];
    if (rule.byday.length) {
      rule.byday.forEach(function (b) {
        var first = (b.wd - new Date(y, mo, 1).getDay() + 7) % 7 + 1, all = [];
        for (var d = first; d <= dim; d += 7) all.push(d);
        if (b.n > 0 && all[b.n - 1]) out.push(all[b.n - 1]);
        else if (b.n < 0 && all[all.length + b.n]) out.push(all[all.length + b.n]);
        else if (b.n === 0) out = out.concat(all);
      });
    } else if (rule.bymonthday.length) {
      rule.bymonthday.forEach(function (d) {
        var day = d < 0 ? dim + d + 1 : d;
        if (day >= 1 && day <= dim) out.push(day);
      });
    } else if (startDay <= dim) {
      out.push(startDay);
    }
    return out.sort(function (a, b) { return a - b; });
  }

  // Candidate dates [y, mo, d] for the k-th period of the rule.
  function periodDates(rule, s, k) {
    var i = k * rule.interval, out = [];
    if (rule.freq === 'DAILY') {
      var dd = new Date(s.y, s.mo, s.d + i);
      out.push([dd.getFullYear(), dd.getMonth(), dd.getDate()]);
    } else if (rule.freq === 'WEEKLY') {
      var startWd = new Date(s.y, s.mo, s.d).getDay();
      var monday = (startWd + 6) % 7; // weeks start on Monday (WKST default)
      var days = rule.byday.length ? rule.byday.map(function (b) { return b.wd; }) : [startWd];
      days.map(function (wd) { return (wd + 6) % 7; }).sort().forEach(function (off) {
        var w = new Date(s.y, s.mo, s.d - monday + off + i * 7);
        out.push([w.getFullYear(), w.getMonth(), w.getDate()]);
      });
    } else if (rule.freq === 'MONTHLY') {
      var m0 = new Date(s.y, s.mo + i, 1);
      monthDays(m0.getFullYear(), m0.getMonth(), rule, s.d).forEach(function (d) {
        out.push([m0.getFullYear(), m0.getMonth(), d]);
      });
    } else if (rule.freq === 'YEARLY') {
      var y = s.y + i;
      var months = rule.bymonth.length ? rule.bymonth : [s.mo];
      months.forEach(function (mo) {
        var r = (rule.byday.length || rule.bymonthday.length) ? rule : { byday: [], bymonthday: [] };
        monthDays(y, mo, r, s.d).forEach(function (d) { out.push([y, mo, d]); });
      });
    }
    return out;
  }

  function eventLength(ev) {
    if (ev.end) return partsToDate(ev.end) - partsToDate(ev.start);
    if (ev.duration) return ev.duration;
    return ev.start.allDay ? 86400000 : 0;
  }

  // All occurrences overlapping [from, to), sorted by start.
  // Each: {title, location, start: Date, end: Date, allDay}
  function occurrences(text, from, to) {
    var events = parseEvents(text), out = [], moved = {};
    events.forEach(function (ev) {
      if (ev.recurrenceId && ev.uid) {
        (moved[ev.uid] = moved[ev.uid] || {})[partsToDate(ev.recurrenceId).getTime()] = true;
      }
    });
    events.forEach(function (ev) {
      if (ev.status === 'CANCELLED') return;
      var len = eventLength(ev), s = ev.start;
      function add(start) {
        var end = new Date(start.getTime() + len);
        if (end > from && start < to) {
          out.push({ title: ev.title || '(No title)', location: ev.location || '', start: start, end: end, allDay: s.allDay });
        }
      }
      if (!ev.rrule || ev.recurrenceId || !ev.rrule.freq) { add(partsToDate(s)); return; }
      var rule = ev.rrule, first = partsToDate(s).getTime(), n = 0, skip = moved[ev.uid] || {};
      // shortcut: plain DAILY/WEEKLY rules without COUNT jump to near the window; others step from the start.
      var k = 0;
      if (!rule.count && (rule.freq === 'DAILY' || rule.freq === 'WEEKLY')) {
        var step = rule.interval * (rule.freq === 'DAILY' ? 1 : 7) * 86400000;
        k = Math.max(0, Math.floor((from.getTime() - len - first) / step) - 1);
      }
      for (var guard = 0; guard < 3000; guard++, k++) {
        var dates = periodDates(rule, s, k), past = false;
        for (var i = 0; i < dates.length; i++) {
          var d = dates[i];
          var start = s.allDay ? new Date(d[0], d[1], d[2]) : makeDate(d[0], d[1], d[2], s.h, s.mi, s.s, s.tz);
          var t = start.getTime();
          if (t < first) continue;
          if (rule.until && t > rule.until) { past = true; break; }
          n++;
          if (rule.count && n > rule.count) { past = true; break; }
          if (start >= to) { past = true; break; }
          if (ev.exdates.indexOf(t) < 0 && !skip[t]) add(start);
        }
        if (past) break;
      }
    });
    return out.sort(function (a, b) { return a.start - b.start || (b.allDay - a.allDay); });
  }

  root.ICS = { occurrences: occurrences, parseEvents: parseEvents };
})(typeof window !== 'undefined' ? window : global);
