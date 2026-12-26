// /src/cloud/spark/timeInput.cjs
'use strict';
const { makeTimeIntent } = require('./taskTime.cjs');

function timeDraft(date, hours, note) {
  // Date-only input represents the user's chosen calendar day, not UTC today.
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('Enter a valid work date (YYYY-MM-DD)');
  const millis = Date.parse(date + 'T00:00:00Z');
  if (!Number.isFinite(millis) || new Date(millis).toISOString().slice(0, 10) !== date || millis < 0) throw Error('Enter a valid work date');
  if (typeof hours !== 'string' || !/^\d{1,2}(?:\.\d{1,2})?$/.test(hours.trim())) throw Error('Enter hours with up to two decimals');
  const [whole, fraction = ''] = hours.trim().split('.');
  const hundredths = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (hundredths < 1 || hundredths > 2400) throw Error('Enter between 0.01 and 24 hours');
  if (typeof note !== 'string' || note.length > 1000) throw Error('Use at most 1,000 characters for a note');
  return { day: millis / 86400000, hundredths, note: note.trim() };
}
function timeIntent(project, task, uid, mutationId, date, hours, note) {
  return makeTimeIntent(project, task, uid, mutationId, timeDraft(date, hours, note));
}
const formatDay = day => new Date(day * 86400000).toISOString().slice(0, 10);
module.exports = { timeDraft, timeIntent, formatDay };
