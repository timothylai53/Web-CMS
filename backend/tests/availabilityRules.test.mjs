import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, dayRange, addDays, dateProblem, cleanBlockedDates, cleanMaxEventsPerDay, formatDay } from '../utils/availability.js';

test('days are counted in Malaysia time', () => {
  // 20:00 UTC on 1 March is already 2 March in Malaysia (UTC+8)
  assert.equal(dayKey(new Date('2027-03-01T20:00:00Z')), '2027-03-02');
  assert.equal(dayKey(new Date('2027-03-01T15:59:00Z')), '2027-03-01');
  // A date picked in the browser arrives as midnight UTC and stays on its own day
  assert.equal(dayKey(new Date('2027-03-01')), '2027-03-01');
});

test('a day runs from midnight to midnight Malaysia time', () => {
  const { start, end } = dayRange('2027-03-02');
  assert.equal(start.toISOString(), '2027-03-01T16:00:00.000Z');
  assert.equal(end.toISOString(), '2027-03-02T16:00:00.000Z');
});

test('adding days crosses months and years', () => {
  assert.equal(addDays('2027-12-30', 3), '2028-01-02');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
});

const rules = { today: '2027-03-01', leadTimeDays: 3, blockedDates: ['2027-03-10'], maxEventsPerDay: 2, booked: 0 };

test('a free day far enough ahead is bookable', () => {
  assert.equal(dateProblem({ ...rules, day: '2027-03-04' }), null);
});

test('a day inside the notice period is refused, unless notice is not checked', () => {
  assert.equal(dateProblem({ ...rules, day: '2027-03-03' }), 'notice');
  assert.equal(dateProblem({ ...rules, day: '2027-03-03', checkNotice: false }), null);
});

test('a blocked day is refused', () => {
  assert.equal(dateProblem({ ...rules, day: '2027-03-10' }), 'blocked');
});

test('a day with as many events as the limit is full; no limit means never full', () => {
  assert.equal(dateProblem({ ...rules, day: '2027-03-05', booked: 1 }), null);
  assert.equal(dateProblem({ ...rules, day: '2027-03-05', booked: 2 }), 'full');
  assert.equal(dateProblem({ ...rules, day: '2027-03-05', booked: 40, maxEventsPerDay: null }), null);
});

test('blocked dates are checked, de-duplicated, sorted, and past ones dropped', () => {
  assert.deepEqual(
    cleanBlockedDates(['2027-03-09', '2027-03-02', '2027-03-09', '2027-02-27'], '2027-03-01'),
    { dates: ['2027-03-02', '2027-03-09'] }
  );
  assert.match(cleanBlockedDates(['2027-02-30'], '2027-03-01').error, /2027-02-30 is not a valid date/);
  assert.match(cleanBlockedDates(['next friday'], '2027-03-01').error, /not a valid date/);
  assert.match(cleanBlockedDates('2027-03-02', '2027-03-01').error, /list of dates/);
});

test('the daily limit is a whole number from 1 to 50, or empty for no limit', () => {
  assert.deepEqual(cleanMaxEventsPerDay(3), { value: 3 });
  assert.deepEqual(cleanMaxEventsPerDay('4'), { value: 4 });
  assert.deepEqual(cleanMaxEventsPerDay(null), { value: null });
  assert.deepEqual(cleanMaxEventsPerDay(''), { value: null });
  for (const bad of [0, -1, 1.5, 51, 'many']) {
    assert.match(cleanMaxEventsPerDay(bad).error, /between 1 and 50/);
  }
});

test('days read as "1 Sep 2027", with three-letter months whatever the locale data says', () => {
  assert.equal(formatDay('2027-09-01'), '1 Sep 2027');
  assert.equal(formatDay('2027-03-13'), '13 Mar 2027');
});
