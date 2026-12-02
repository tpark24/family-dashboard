// Run: TZ=America/New_York node test/sun.test.js
const assert = require('assert');
require('../site/sun.js');
const Sun = global.Sun;
function hm(d) { return d.getHours() * 60 + d.getMinutes(); }
// New York, Dec 2 2026: sunrise ~7:02 AM, sunset ~4:29 PM (EST)
let t = Sun.times(new Date(2026, 11, 2), 40.71, -74.01);
console.log('NYC Dec 2', t.sunrise.toLocaleTimeString(), t.sunset.toLocaleTimeString());
assert(Math.abs(hm(t.sunrise) - (7 * 60 + 2)) <= 4);
assert(Math.abs(hm(t.sunset) - (16 * 60 + 29)) <= 4);
// New York, Jun 21 2026: sunrise ~5:25 AM, sunset ~8:31 PM (EDT)
t = Sun.times(new Date(2026, 5, 21), 40.71, -74.01);
console.log('NYC Jun 21', t.sunrise.toLocaleTimeString(), t.sunset.toLocaleTimeString());
assert(Math.abs(hm(t.sunrise) - (5 * 60 + 25)) <= 4);
assert(Math.abs(hm(t.sunset) - (20 * 60 + 31)) <= 4);
assert.strictEqual(Sun.isNight(new Date(2026, 11, 2, 12, 0)), false);
assert.strictEqual(Sun.isNight(new Date(2026, 11, 2, 17, 0)), true);
assert.strictEqual(Sun.isNight(new Date(2026, 11, 2, 6, 30)), true);
console.log('sun tests passed');
