/* Sunrise and sunset for "dark at night", with no internet: the frame's time zone gives an
 * approximate location, and the NOAA sunrise equation gives the times. Plain ES2017. */
(function (root) {
  'use strict';

  // Representative [latitude, longitude] for common time zones.
  // shortcut: one city per zone, so times can be off by up to ~20 min at the zone's edges; fine for a theme switch.
  var ZONES = {
    'America/New_York': [40.71, -74.01], 'America/Detroit': [42.33, -83.05], 'America/Toronto': [43.65, -79.38],
    'America/Chicago': [41.88, -87.63], 'America/Denver': [39.74, -104.99], 'America/Phoenix': [33.45, -112.07],
    'America/Los_Angeles': [34.05, -118.24], 'America/Anchorage': [61.22, -149.9], 'Pacific/Honolulu': [21.31, -157.86],
    'America/Halifax': [44.65, -63.57], 'America/Vancouver': [49.28, -123.12], 'America/Mexico_City': [19.43, -99.13],
    'America/Indiana/Indianapolis': [39.77, -86.16], 'America/Boise': [43.62, -116.2], 'America/Puerto_Rico': [18.47, -66.11],
    'Europe/London': [51.51, -0.13], 'Europe/Paris': [48.86, 2.35], 'Europe/Berlin': [52.52, 13.4],
    'Europe/Madrid': [40.42, -3.7], 'Europe/Rome': [41.9, 12.5], 'Asia/Seoul': [37.57, 126.98],
    'Asia/Tokyo': [35.68, 139.69], 'Asia/Shanghai': [31.23, 121.47], 'Asia/Kolkata': [28.61, 77.21],
    'Australia/Sydney': [-33.87, 151.21], 'UTC': [51.48, 0]
  };

  function zone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; }
  }

  // Unknown zone: longitude from the UTC offset, a mid-northern latitude.
  function place(tz, date) {
    if (ZONES[tz]) return ZONES[tz];
    var jan = new Date(date.getFullYear(), 0, 1).getTimezoneOffset();
    return [40, -jan / 4];
  }

  function rad(d) { return d * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }

  // Sunrise and sunset (Dates) on the local calendar day of `date`, or null for polar day/night.
  function times(date, lat, lon) {
    var noonUtc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12);
    var n = Math.round(noonUtc / 86400000 + 2440587.5 - 2451545.0 + 0.0008);
    var jStar = n - lon / 360;
    var m = (357.5291 + 0.98560028 * jStar) % 360;
    var c = 1.9148 * Math.sin(rad(m)) + 0.02 * Math.sin(rad(2 * m)) + 0.0003 * Math.sin(rad(3 * m));
    var lambda = (m + c + 180 + 102.9372) % 360;
    var jTransit = 2451545.0 + jStar + 0.0053 * Math.sin(rad(m)) - 0.0069 * Math.sin(rad(2 * lambda));
    var dec = Math.asin(Math.sin(rad(lambda)) * Math.sin(rad(23.44)));
    var cosW = (Math.sin(rad(-0.833)) - Math.sin(rad(lat)) * Math.sin(dec)) / (Math.cos(rad(lat)) * Math.cos(dec));
    if (cosW < -1 || cosW > 1) return null;
    var w = deg(Math.acos(cosW)) / 360;
    function toDate(j) { return new Date((j - 2440587.5) * 86400000); }
    return { sunrise: toDate(jTransit - w), sunset: toDate(jTransit + w) };
  }

  // Is it dark now, by the sun? Falls back to 8 PM to 7 AM in the polar case.
  function isNight(now) {
    var p = place(zone(), now), t = times(now, p[0], p[1]);
    if (!t) { var h = now.getHours(); return h >= 20 || h < 7; }
    return now < t.sunrise || now >= t.sunset;
  }

  function today(now) { var p = place(zone(), now); return times(now, p[0], p[1]); }

  root.Sun = { times: times, isNight: isNight, today: today, place: place };
})(typeof window !== 'undefined' ? window : global);
