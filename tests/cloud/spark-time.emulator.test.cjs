// /tests/cloud/spark-time.emulator.test.cjs
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { createSparkPilot } = require('../../src/cloud/spark/transport.cjs');
const { makeTimeIntent } = require('../../src/cloud/spark/taskTime.cjs');
const { openOutbox } = require('../../src/cloud/spark/outbox.cjs');

test('Spark time entries preserve rate history and replay exact offline drafts', {
  skip: process.env.MILVAYO_SPARK_EMULATORS !== '1' ? 'Requires Spark Firestore emulator' : false,
  timeout: 60000,
}, async t => {
  const sdk = require('firebase/firestore');
  const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
  const projectId = 'demo-milvayo-spark';
  const env = await initializeTestEnvironment({ projectId, firestore: {
    host: '127.0.0.1', port: 8189, rules: fs.readFileSync('spark.firestore.rules', 'utf8'),
  } });
  t.after(() => env.cleanup());
  function actor(uid) {
    const db = env.authenticatedContext(uid, { email_verified: true }).firestore();
    return { db, pilot: createSparkPilot({ db, sdk, uid, projectId }) };
  }
  const owner = actor('time-owner'), contributor = actor('time-contributor'), viewer = actor('time-viewer');
  const p = 'time-' + randomUUID();
  await owner.pilot.createProject(p, 'Time entries');
  await owner.pilot.createTask(p, 'task', 'An independently shared task', 'Medium', 'task-create');
  await owner.pilot.grant(p, 'time-contributor', 'contributor');
  await owner.pilot.grant(p, 'time-viewer', 'viewer');
  const root = sdk.doc(owner.db, 'sparkProjects', p);
  const before = (await sdk.getDocFromServer(root)).data();
  const taskBefore = await owner.pilot.getTask(p, 'task');
  await owner.pilot.setTimeRate(p, 'time-contributor', 1250, 0);
  await assert.rejects(owner.pilot.setTimeRate(p, 'time-contributor', 999, 0), { code: 'conflict' });
  await assertFails(contributor.pilot.setTimeRate(p, 'time-contributor', 100, 1250));
  const draft = makeTimeIntent(p, 'task', 'time-contributor', 'entry', { day: 20100, hundredths: 125, note: 'Planning' });
  const entry = (user, id) => sdk.doc(user.db, 'sparkProjects', p, 'tasks', 'task', 'timeEntries', id);
  await assertFails(sdk.setDoc(entry(contributor, 'forged'), { ...draft.desired, actorUid: draft.actor,
    rateCents: 999, createdAt: sdk.serverTimestamp() }));
  await assertFails(contributor.pilot.addTime({ ...draft, taskId: 'missing' }));
  await assertFails(viewer.pilot.addTime({ ...draft, actor: 'time-viewer' }));

  const journal = new Map();
  const options = { storage: { getItem: key => journal.get(key), setItem: (key, value) => journal.set(key, value) },
    uid: draft.actor, projectId: p };
  const interrupted = await openOutbox({ ...options, transport: { async addTime(intent) {
    await contributor.pilot.addTime(intent);
    throw Error('Lost acknowledgement');
  } } });
  await interrupted.enqueue(draft);
  await assert.rejects(interrupted.flushOne(), /Lost acknowledgement/);
  await owner.pilot.setTimeRate(p, 'time-contributor', 2400, 1250);
  const reopened = await openOutbox({ ...options, transport: contributor.pilot });
  assert.equal(reopened.snapshot()[0].state, 'attempted');
  assert.equal((await reopened.flushOne({explicitRetry:true})).outcome, 'duplicate');
  assert.deepEqual(reopened.snapshot(), []);
  await assert.rejects(contributor.pilot.addTime({ ...draft, desired: { ...draft.desired, hundredths: 126 } }), { code: 'conflict' });

  await contributor.pilot.addTime({ ...draft, mutationId: 'second' });
  await owner.pilot.addTime({ ...draft, actor: 'time-owner', mutationId: 'zero' });
  const page = await viewer.pilot.listTime(p, 'task', { pageLimit: 1 });
  const next = await viewer.pilot.listTime(p, 'task', { after: page.nextCursor });
  const entries = Object.fromEntries([...page.rows, ...next.rows].map(row => [row.id, row.rateCents]));
  assert.deepEqual(entries, { entry: 1250, second: 2400, zero: 0 });
  await assertFails(sdk.updateDoc(entry(owner, 'entry'), { hundredths: 1 }));
  await assertFails(sdk.deleteDoc(entry(owner, 'entry')));
  await assertFails(sdk.getDocs(sdk.collection(viewer.db, 'sparkProjects', p, 'tasks', 'task', 'timeEntries')));
  await owner.pilot.grant(p, 'time-contributor', null);
  await assertFails(contributor.pilot.listTime(p, 'task'));
  await assertFails(contributor.pilot.addTime(draft));
  assert.deepEqual((await sdk.getDocFromServer(root)).data().revision, before.revision + 1);
  assert.deepEqual(await owner.pilot.getTask(p, 'task'), taskBefore);
});
