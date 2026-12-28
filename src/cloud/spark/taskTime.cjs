// /src/cloud/spark/taskTime.cjs
'use strict';

const { id } = require('./model.cjs');
const { epochFields } = require('./lifecycle.cjs');

function makeTimeIntent(projectId, taskId, actor, mutationId, { day, hundredths, note } = {}, epochs = {}) {
  if (!Number.isSafeInteger(day) || day < 0 || day > 2932896 ||
      !Number.isSafeInteger(hundredths) || hundredths < 1 || hundredths > 2400 ||
      typeof note !== 'string' || note.length > 1000) throw Error('Invalid time entry');
  return { kind: 'time-add', projectId: id(projectId), taskId: id(taskId), actor: id(actor),
    mutationId: id(mutationId), ...epochFields(epochs), desired: { day, hundredths, note } };
}

function createTaskTime({ db, sdk, uid }) {
  const rateRef = (p, actor) => sdk.doc(db, 'sparkProjects', id(p), 'timeRates', id(actor));
  const path = (p, t) => ['sparkProjects', id(p), 'tasks', id(t), 'timeEntries'];

  function setTimeRate(p, actor, cents, expectedCents, epochs = {}) {
    for (const value of [cents, expectedCents]) {
      if (!Number.isSafeInteger(value) || value < 0 || value > 10000000) throw Error('Invalid hourly rate');
    }
    const ref = rateRef(p, actor);
    return sdk.runTransaction(db, async tx => {
      const current = (await tx.get(ref)).data()?.cents ?? 0;
      if (current === cents) return { outcome: 'duplicate' };
      if (current !== expectedCents) throw Object.assign(Error('The rate changed'), { code: 'conflict' });
      tx.set(ref, { cents, ...epochFields(epochs, ['projectEpoch']) });
      return { outcome: 'write' };
    });
  }

  function addTime(intent) {
    if (intent.actor !== uid) throw Error('Time entry identity mismatch');
    const valid = makeTimeIntent(intent.projectId, intent.taskId, uid, intent.mutationId, intent.desired, intent);
    const entry = sdk.doc(db, ...path(valid.projectId, valid.taskId), valid.mutationId);
    return sdk.runTransaction(db, async tx => {
      const original = (await tx.get(entry)).data();
      const { day, hundredths, note } = valid.desired;
      if (original) {
        if (original.actorUid === uid && original.day === day && original.hundredths === hundredths &&
            original.note === note && (original.projectEpoch ?? 0) === (valid.projectEpoch ?? 0) &&
            (original.parentEpoch ?? 0) === (valid.parentEpoch ?? 0)) return { outcome: 'duplicate' };
        throw Object.assign(Error('This time entry ID has a different record'), { code: 'conflict' });
      }
      const rateCents = (await tx.get(rateRef(valid.projectId, uid))).data()?.cents ?? 0;
      tx.set(entry, { actorUid: uid, day, hundredths, note, rateCents, ...epochFields(valid), createdAt: sdk.serverTimestamp() });
      return { outcome: 'write' };
    });
  }

  async function listTime(p, t, { pageLimit = 20, after = null } = {}) {
    if (!Number.isSafeInteger(pageLimit) || pageLimit < 1 || pageLimit > 100) throw Error('Invalid time page limit');
    const cursor = after === null ? [] : [sdk.startAfter(new sdk.Timestamp(after.seconds, after.nanoseconds), id(after.id))];
    const query = sdk.query(sdk.collection(db, ...path(p, t)), sdk.orderBy('createdAt', 'desc'),
      sdk.orderBy(sdk.documentId(), 'desc'), ...cursor, sdk.limit(pageLimit));
    const result = await sdk.getDocsFromServer(query);
    const rows = result.docs.map(doc => {
      const { createdAt, ...entry } = doc.data();
      return { ...entry, id: doc.id, at: createdAt.toMillis() };
    });
    const tail = result.docs.at(-1);
    const time = tail?.data().createdAt;
    return { rows, nextCursor: rows.length === pageLimit ? { id: tail.id, seconds: time.seconds, nanoseconds: time.nanoseconds } : null };
  }

  return { addTime, listTime, setTimeRate };
}

module.exports = { createTaskTime, makeTimeIntent };
