import assert from 'node:assert/strict';
import test from 'node:test';
import { formatOpenCloseTiming, getTimingStatus } from '../src/utils/timings.js';

test('formatOpenCloseTiming formats 24h inputs into 12h open-close string', () => {
  assert.equal(formatOpenCloseTiming('09:00', '16:00', 'Mon-Sat'), '9:00 AM - 4:00 PM (Mon-Sat)');
  assert.equal(formatOpenCloseTiming('10:00', '17:00', 'Working Days'), '10:00 AM - 5:00 PM (Working Days)');
});

test('getTimingStatus detects 24h, open, closed, and Sunday closed states', () => {
  assert.equal(getTimingStatus('24 Hours (Open All Days)').kind, 'open24');
  assert.equal(getTimingStatus('24 Hours Emergency / Casualty (OP: 9:00 AM - 4:00 PM)').kind, 'open24');

  // Monday 11:00 AM
  const monMorning = new Date(2026, 10, 23, 11, 0, 0);
  assert.equal(getTimingStatus('9:00 AM - 4:00 PM (Mon-Sat)', monMorning).kind, 'open');

  // Monday 6:30 PM
  const monEvening = new Date(2026, 10, 23, 18, 30, 0);
  assert.equal(getTimingStatus('9:00 AM - 4:00 PM (Mon-Sat)', monEvening).kind, 'closed');

  // Sunday 11:00 AM
  const sunMorning = new Date(2026, 10, 22, 11, 0, 0);
  assert.equal(getTimingStatus('9:00 AM - 4:00 PM (Mon-Sat)', sunMorning).kind, 'closed');
});
