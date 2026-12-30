// /tests/cloud/spark-lifecycle.test.cjs
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { incarnation, planTransition, capturedEpochs, matchesEpochs, referenceState } = require('../../src/cloud/spark/lifecycle.cjs');

const remove = { kind: 'tombstone', projectId: 'project', taskId: 'task', actor: 'owner', mutationId: 'delete', epoch: 0, revision: 1 };
const task = { id: 'task', projectId: 'project' };
const restore = { ...remove, kind: 'restore', mutationId: 'restore', epoch: 1, revision: 2 };

test('lifecycle transitions preserve revision and epoch, and exact receipts survive lost acknowledgements', () => {
  const deleted = planTransition({ ...task, revision: 1 }, remove);
  assert.deepEqual(deleted, {
    outcome: 'write', confirmedRevision: 2,
    lifecycle: { state: 'tombstoned', epoch: 1, operationId: 'delete', actorUid: 'owner' },
  });
  const tombstone = { ...task, revision: 2, lifecycle: deleted.lifecycle };
  assert.deepEqual(planTransition(tombstone, remove), { outcome: 'duplicate', confirmedRevision: 2 });
  const restored = planTransition(tombstone, restore);
  assert.equal(restored.outcome, 'write');
  assert.deepEqual(incarnation(restored.lifecycle), { state: 'active', epoch: 2 });
  assert.deepEqual(planTransition({ ...task, revision: 3, lifecycle: restored.lifecycle }, remove), { outcome: 'review' });
  assert.deepEqual(planTransition({ ...task, revision: 3, lifecycle: restored.lifecycle }, restore), { outcome: 'duplicate', confirmedRevision: 3 });
});

test('divergent, stale or superseded lifecycle attempts require review', () => {
  const tombstone = { ...task, revision: 2, lifecycle: planTransition({ ...task, revision: 1 }, remove).lifecycle };
  assert.equal(planTransition(tombstone, { ...remove, actor: 'other' }).outcome, 'review');
  assert.equal(planTransition(tombstone, { ...remove, mutationId: 'other' }).outcome, 'review');
  assert.equal(planTransition({ ...tombstone, revision: 3 }, remove).outcome, 'review');
  assert.equal(planTransition({ ...task, revision: 2 }, remove).outcome, 'review');
  assert.equal(planTransition(null, remove).outcome, 'review');
  assert.throws(() => planTransition(tombstone, { ...restore, epoch: Number.MAX_SAFE_INTEGER }));
  assert.throws(() => incarnation({ state: 'active', epoch: 1 }));
});

test('linked reference resolution keeps archived history and distinguishes absent pages from missing endpoints', () => {
  const records = new Map([
    ['live', {}], ['archived', { lifecycle: { state: 'tombstoned', epoch: 1 } }],
  ]);
  assert.equal(referenceState(records, 'live'), 'active');
  assert.equal(referenceState(records, 'archived'), 'archived');
  assert.equal(referenceState(records, 'unknown'), 'unresolved');
  assert.equal(referenceState(records, 'unknown', { complete: true }), 'missing');
  assert.equal(referenceState(records, 'live', { accessible: false }), 'inaccessible');
  assert.equal(records.size, 2);
});

test('linked intent keeps the captured incarnations across deletion and restore', () => {
  const before = capturedEpochs({}, {});
  assert.deepEqual(before, { projectEpoch: 0, parentEpoch: 0 });
  assert.equal(capturedEpochs(null, {}), null);
  assert.equal(matchesEpochs({}, {}, undefined), true);
  const deleted = { lifecycle: { state: 'tombstoned', epoch: 1 } };
  const restored = { lifecycle: { state: 'active', epoch: 2 } };
  assert.equal(matchesEpochs({}, deleted, before), false);
  assert.equal(matchesEpochs({}, restored, before), false);
  assert.equal(matchesEpochs(restored, {}, before), false);
  assert.equal(matchesEpochs(restored, {}, undefined), false);
  assert.equal(matchesEpochs(restored, restored, capturedEpochs(restored, restored)), true);
  assert.equal(planTransition({ ...task, projectId: 'other', revision: 1 }, remove).outcome, 'review');
});

test('task patch planning fences pre-C5 intents across archive and restore', () => {
  const { makeIntent, makeTask, planPatch } = require('../../src/cloud/spark/model.cjs');
  const task = makeTask('project', 'task', 'owner', 'Title', 'Low', 'created');
  const offline = makeIntent(task, 'owner', 'edit', { title: 'Edited' });
  const archived = { ...task, revision: 2, lifecycle: { state: 'tombstoned', epoch: 1 } };
  const restored = { ...task, revision: 3, lifecycle: { state: 'active', epoch: 2 } };
  assert.equal(offline.taskEpoch, undefined);
  assert.throws(() => makeIntent(archived, 'owner', 'edit', { title: 'Edited' }), { code: 'conflict' });
  assert.throws(() => planPatch(archived, offline), { code: 'conflict' });
  assert.throws(() => planPatch(restored, offline), { code: 'conflict' });
  const fresh = makeIntent(restored, 'owner', 'fresh', { title: 'Edited' });
  assert.equal(fresh.taskEpoch, 2);
  assert.equal(planPatch(restored, fresh).outcome, 'write');
});

test('a restarted session preserves a stale edit for review without writing on the restored task', async () => {
  const { openTaskSync } = require('../../src/cloud/spark/taskSync.cjs');
  const { makeIntent, makeTask } = require('../../src/cloud/spark/model.cjs');
  const projectId = 'demo-milvayo-spark';
  const base = makeTask('project', 'task', 'owner', 'Title', 'Low', 'created');
  const current = { ...base, revision: 3, lifecycle: { state: 'active', epoch: 2 } };
  const files = new Map();
  const calls = [];
  const open = uid => openTaskSync({
    controller: {
      captureVerifiedScope: () => ({ uid, key: uid, projectId, assertCurrent() {} }),
      subscribe: () => () => {},
    },
    storage: { getItem: key => files.get(key), setItem: (key, value) => files.set(key, value) },
    db: { app: { options: { projectId } } },
    sdk: {
      doc: (_, ...path) => path.join('/'),
      getDocFromServer: async () => { calls.push('preview'); return { data: () => current }; },
      runTransaction: (_, fn) => fn({
        get: async () => { calls.push('transaction read'); return { data: () => current }; },
        update: () => assert.fail('Stale edit must not write'),
      }),
    },
    projectId: base.projectId,
  });
  const first = await open('owner');
  const intent = makeIntent(base, 'owner', 'offline-edit', { title: 'Draft' });
  await first.enqueue(intent);
  await first.close();
  const other = await open('other');
  assert.deepEqual(other.journal(), []);
  await other.close();
  const restarted = await open('owner');
  try {
    assert.deepEqual(calls, []);
    assert.equal((await restarted.flushOne()).outcome, 'review');
    assert.deepEqual(restarted.journal(), [{ intent, state: 'review', error: 'conflict' }]);
    await restarted.previewReview();
    await assert.rejects(restarted.rebaseReview('offline-edit', 'replace'), /archived or restored/);
    assert.deepEqual(restarted.journal(), [{ intent, state: 'review', error: 'conflict' }]);
    assert.deepEqual(calls, ['transaction read', 'preview']);
  } finally {
    await restarted.close();
  }
});

test('transition acknowledgement survives a failed journal save and replays the same durable intent', async () => {
  const { openOutbox } = require('../../src/cloud/spark/outbox.cjs');
  const payloads = [];
  let value, failSave = false;
  const storage = {
    getItem: () => value,
    setItem: (_, next) => {
      if (failSave) throw Error('Disk full');
      value = next;
    },
  };
  const open = transport => openOutbox({ storage, uid: remove.actor, projectId: remove.projectId, transport });
  const first = await open({ transition(intent) {
    payloads.push(intent);
    failSave = true;
    return { outcome: 'write', confirmedRevision: 2 };
  } });
  await first.enqueue(remove);
  await assert.rejects(first.flushOne(), /Disk full/);
  assert.equal(JSON.parse(value)[0].state, 'attempted');
  failSave = false;
  const second = await open({ transition(intent) {
    payloads.push(intent);
    return { outcome: 'duplicate', confirmedRevision: 2 };
  } });
  assert.equal((await second.flushOne({explicitRetry:true})).outcome, 'duplicate');
  assert.deepEqual(payloads, [remove, remove]);
  assert.deepEqual(JSON.parse(value), []);
});

test('stale draft retention is scoped, atomic and leaves earlier attempted work untouched', async () => {
  const { openTaskSync } = require('../../src/cloud/spark/taskSync.cjs');
  const { makeTask, makeIntent } = require('../../src/cloud/spark/model.cjs');
  const projectId='demo-milvayo-spark', pid='draft-scope', uid='owner';
  const files=new Map();
  let reject=false, calls=0;
  const open = () => openTaskSync({
    controller:{captureVerifiedScope:()=>({uid,projectId,key:uid,assertCurrent(){}}),subscribe:()=>()=>{}},
    db:{app:{options:{projectId}}},
    sdk:{doc(){return 'task';},runTransaction(){calls++;throw Error('Acknowledgment unknown');}},
    storage:{getItem:key=>files.get(key),setItem(key,value){if(reject)throw Error('Disk full');files.set(key,value);}},
    projectId:pid,
  });
  const session=await open();
  const base=makeTask(pid,'task',uid,'Old','Low','created');
  const first=makeIntent(base,uid,'earlier',{title:'Earlier pending edit'});
  const stale={...makeIntent(base,uid,'stale',{title:'Original draft'}),projectEpoch:2};
  await session.enqueue(first);
  await assert.rejects(session.flushOne(),/Acknowledgment unknown/);
  session.observeProject({id:pid,lifecycle:{state:'active',epoch:4}});
  reject=true;
  await assert.rejects(session.retainDraft([stale]),/Disk full/);
  assert.deepEqual(session.journal(),[{intent:first,state:'attempted'}]);
  reject=false;
  await assert.rejects(session.retainDraft([stale,{...stale,actor:'other'}]),/scope mismatch/);
  await session.retainDraft([stale]);
  await session.close();
  const resumed=await open();
  try {
    assert.deepEqual(resumed.journal(),[{intent:first,state:'attempted'},{intent:stale,state:'review',error:'stale-lifecycle'}]);
    assert.equal(calls,1);
  } finally {await resumed.close();}
});
