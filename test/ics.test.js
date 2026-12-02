// Run: TZ=America/New_York node test/ics.test.js
const assert = require('assert');
require('../site/ics.js');
const ICS = global.ICS;
const feed = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT', 'UID:a', 'SUMMARY:Dentist\\, Dr. Kim', 'DTSTART:20261215T150000Z', 'DTEND:20261215T160000Z', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:b', 'SUMMARY:Christmas', 'DTSTART;VALUE=DATE:20261225', 'DTEND;VALUE=DATE:20261226', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:c', 'SUMMARY:Choir', 'DTSTART;TZID=America/Los_Angeles:20261001T190000', 'DTEND;TZID=America/Los_Angeles:20261001T200000',
  'RRULE:FREQ=WEEKLY;BYDAY=TH', 'EXDATE;TZID=America/Los_Angeles:20261217T190000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:d', 'SUMMARY:Mom bday', 'DTSTART;VALUE=DATE:19600220', 'RRULE:FREQ=YEARLY', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:e', 'SUMMARY:Book club', 'DTSTART:20260101T180000', 'DURATION:PT2H', 'RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=50',
  'BEGIN:VALARM', 'SUMMARY:ignore me', 'END:VALARM', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:c', 'SUMMARY:Choir (moved)', 'RECURRENCE-ID;TZID=America/Los_Angeles:20261210T190000',
  'DTSTART;TZID=America/Los_Angeles:20261211T190000', 'DTEND;TZID=America/Los_Angeles:20261211T200000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:f', 'SUMMARY:Gone', 'STATUS:CANCELLED', 'DTSTART:20261216T150000Z', 'END:VEVENT',
  'END:VCALENDAR'].join('\r\n');

const occ = ICS.occurrences(feed, new Date(2026, 11, 1), new Date(2026, 11, 31));
const names = occ.map(o => o.title + ' ' + o.start.toISOString());
console.log(names.join('\n'));
assert(names.includes('Dentist, Dr. Kim 2026-12-15T15:00:00.000Z'));
assert(occ.find(o => o.title === 'Christmas').allDay);
// Thursdays in Dec 2026: 3, 10 (moved), 17 (excluded), 24, 31 (outside window end Dec 31 00:00 local)
const choir = occ.filter(o => o.title === 'Choir').map(o => o.start.toISOString());
assert.deepStrictEqual(choir, ['2026-12-04T03:00:00.000Z', '2026-12-25T03:00:00.000Z']);
assert(names.includes('Choir (moved) 2026-12-12T03:00:00.000Z'));
assert(!names.some(n => n.startsWith('Gone')));
// Last Friday of Dec 2026 is the 25th, 6pm local
assert(occ.some(o => o.title === 'Book club' && o.start.getDate() === 25 && o.start.getHours() === 18));
// Yearly birthday from 1960 shows in Feb 2027
const feb = ICS.occurrences(feed, new Date(2027, 1, 1), new Date(2027, 2, 1));
assert(feb.some(o => o.title === 'Mom bday' && o.start.getDate() === 20));
assert(!feb.some(o => o.title === 'ignore me'));
console.log('ics tests passed');
