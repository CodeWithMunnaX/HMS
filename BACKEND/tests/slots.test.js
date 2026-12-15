const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isPastSlot } = require('../controllers/appointmentController');

const istDay = (offset) => {
  const d = new Date(Date.now() + offset * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
};

test('a slot on an earlier day is over, a later day is open', () => {
  assert.equal(isPastSlot(istDay(-1), '04:00 PM - 05:00 PM'), true);
  assert.equal(isPastSlot(istDay(1), '09:00 AM - 10:00 AM'), false);
});

test('today, a slot that started at midnight is over and an unknown date is never over', () => {
  assert.equal(isPastSlot(istDay(0), '12:00 AM - 01:00 AM'), true);
  assert.equal(isPastSlot('not-a-date', '09:00 AM - 10:00 AM'), false);
});
