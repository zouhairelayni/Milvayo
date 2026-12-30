// /src/cloud/spark/governanceSprint.cjs
'use strict';

const {id, canonicalText} = require('./model.cjs');

const MAX_HISTORY = 500;
const MAX_ACTIVE_HISTORY = MAX_HISTORY - 1;
const MAX_MEMBERS = 100;

function assertSprint(condition, field) {
  if (!condition) throw Object.assign(Error('Invalid sprint ' + field), {code: 'invalid-argument'});
}

function exactKeys(record, keys) {
  return record && typeof record === 'object' && !Array.isArray(record) &&
    Object.keys(record).length === keys.length && keys.every(key => Object.hasOwn(record, key));
}

function validateCounts({total, remaining}) {
  assertSprint(Number.isSafeInteger(total) && Number.isSafeInteger(remaining) &&
    remaining >= 0 && remaining <= total && total <= MAX_MEMBERS, 'counts');
}

function exactTimestamp(value) {
  assertSprint(value && Number.isSafeInteger(value.seconds) && value.seconds >= -62135596800 &&
    value.seconds <= 253402300799 && Number.isSafeInteger(value.nanoseconds) &&
    value.nanoseconds >= 0 && value.nanoseconds < 1e9, 'timestamp');
  return {seconds: value.seconds, nanoseconds: value.nanoseconds};
}

function sprintHistory(history) {
  assertSprint(history && typeof history === 'object' && !Array.isArray(history), 'history map');
  const keys = Object.keys(history);
  assertSprint(keys.length <= MAX_HISTORY, 'history capacity');
  return Array.from({length: keys.length}, (_, ordinal) => {
    assertSprint(Object.hasOwn(history, String(ordinal)), 'history ordinal');
    const event = history[String(ordinal)];
    assertSprint(exactKeys(event, ['at', 'total', 'remaining']), 'history event');
    validateCounts(event);
    return {at: exactTimestamp(event.at), total: event.total, remaining: event.remaining};
  });
}

function sprintHistoryUpdate(history, counts, timestamp, {completion = false} = {}) {
  const previous = sprintHistory(history);
  validateCounts(counts);
  const last = previous.at(-1);
  if (last?.total === counts.total && last.remaining === counts.remaining) return history;
  assertSprint(previous.length < (completion ? MAX_HISTORY : MAX_ACTIVE_HISTORY), 'history capacity; finish required');
  return {...history, [String(previous.length)]: {at: timestamp, total: counts.total, remaining: counts.remaining}};
}

function calendarTime(value) {
  assertSprint(typeof value === 'string' && /^[1-9][0-9]{3}-\d{2}-\d{2}$/.test(value), 'date');
  const time = Date.parse(value + 'T00:00:00Z');
  assertSprint(Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value, 'date');
  return time;
}

function validateSprint(data) {
  assertSprint(exactKeys(data, ['name','goal','start','end','state','startedAt','completedAt',
    'members','total','remaining','history']), 'fields');
  assertSprint(canonicalText(data.name,100,true) && canonicalText(data.goal,1200) &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(data.name + data.goal), 'details');
  const span = (calendarTime(data.end) - calendarTime(data.start)) / 86400000;
  assertSprint(span >= 0 && span <= 89, 'date range');
  validateCounts(data);
  assertSprint(data.members && typeof data.members === 'object' && !Array.isArray(data.members), 'members');
  const members = Object.entries(data.members);
  assertSprint(members.length === data.total &&
    members.every(([key, done]) => !!id(key) && typeof done === 'boolean') &&
    members.filter(([, done]) => !done).length === data.remaining, 'member counts');
  const events = sprintHistory(data.history);
  assertSprint(['planned','active','completed'].includes(data.state), 'state');
  if (data.state === 'planned') assertSprint(!events.length && data.startedAt === null && data.completedAt === null, 'planned history');
  else {
    exactTimestamp(data.startedAt);
    assertSprint(events.length > 0 &&
      (data.state !== 'active' || events.length <= MAX_ACTIVE_HISTORY), 'history length');
    if (data.state === 'completed') exactTimestamp(data.completedAt);
    else assertSprint(data.completedAt === null, 'active completion');
  }
  return data;
}

module.exports = {sprintHistory, sprintHistoryUpdate, validateSprint};
