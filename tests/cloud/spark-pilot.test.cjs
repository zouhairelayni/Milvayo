// /tests/cloud/spark-pilot.test.cjs
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../../src/cloud/spark/model.cjs');
const { createSparkPilot } = require('../../src/cloud/spark/transport.cjs');
const { estimate } = require('../../src/cloud/spark/cost.cjs');
const base = () => M.makeTask('p', 't', 'a', 'Initial', 'Medium', 'create-1');
test('pilot membership has one owner and explicit bounded roles', () => {
  const project = M.makeProject('p', 'a', 'Project');
  assert.equal(project.revision, 1);
  const result = M.changeMember(project, 'a', 'b', 'viewer');
  assert.deepEqual(result, { roles: { b: 'viewer' }, memberUids: ['a', 'b'] });
  assert.deepEqual(M.changeMember({ ...project, ...result }, 'a', 'b', null).memberUids, ['a']);
  assert.throws(() => M.changeMember(project, 'b', 'c', 'manager'), /Owner/);
  assert.throws(() => M.changeMember(project, 'a', 'a', null), /Owner/);
  assert.throws(() => M.changeMember(project, 'a', 'b', 'owner'), /role/);
  assert.throws(() => M.changeMember(project, 'a', '__proto__', 'viewer'), /ID/);
});
test('field patch preserves independent changes and refuses same-field conflict', () => {
  const b = base(), title = M.makeIntent(b, 'a', 'operation-1', { title: 'New' });
  const prio = M.makeIntent(b, 'b', 'operation-2', { priority: 'High' });
  const first = { ...b, ...M.planPatch(b, title).data };
  const second = { ...first, ...M.planPatch(first, prio).data };
  assert.equal(second.title, 'New');
  assert.equal(second.priority, 'High');
  assert.equal(second.revision, 3);
  assert.throws(() => M.planPatch(first, M.makeIntent(b, 'b', 'operation-3', { title: 'Other' })), /Concurrent/);
  assert.equal(M.makeIntent(b, 'a', 'noop', { title: b.title }), null);
});
test('duplicate exact intent does not write; ambiguous late replay retained for review', () => {
  const b = base(), intent = M.makeIntent(b, 'a', 'operation-1', { title: 'New' });
  const current = { ...b, ...M.planPatch(b, intent).data };
  assert.deepEqual(M.planPatch(current, intent, { uncertain: true }), { outcome: 'duplicate' });
  assert.throws(() => M.planPatch(current, { ...intent, desired: { title: 'Different' } }), /reused/);
  const later = { ...current, ...M.planPatch(current, M.makeIntent(current, 'b', 'operation-2', { priority: 'Low' })).data };
  assert.throws(() => M.planPatch(later, intent, { uncertain: true }), e => e.code === 'needs-review');
  assert.throws(() => M.planPatch(null, intent), /no longer/);
});
test('prototype cannot patch unvalidated scheduling, membership, or status fields', () => {
  const b = base();
  for (const patch of [{ status: 'Done' }, { ownerUid: 'b' }, { title: 'x'.repeat(241) }, { priority: 'invalid' }])
    assert.throws(() => M.makeIntent(b, 'a', 'operation', patch));
});
test('transaction adapter isolates task writes from project root and refuses wrong project', async () => {
  const store = new Map(), counts = { reads: 0, writes: 0 };
  const sdk = {
    doc: (_db, ...parts) => parts.join('/'),
    setDoc: (ref, data) => { counts.writes++; if (store.has(ref)) throw Error('already exists'); store.set(ref, data); },
    serverTimestamp: () => 'timestamp',
    runTransaction: async (_db, callback) => {
      const staged = new Map();
      const result = await callback({
        get: async ref => { counts.reads++; return { exists: () => store.has(ref), data: () => store.get(ref) }; },
        set: (ref, v) => staged.set(ref, v),
        update: (ref, v) => staged.set(ref, { ...store.get(ref), ...v })
      });
      for (const [ref, data] of staged) { store.set(ref, data); counts.writes++; }
      return result;
    }
  };
  const db = { app: { options: { projectId: 'demo-milvayo-spark' } } };
  assert.throws(() => createSparkPilot({ db, sdk, uid: 'a', projectId: 'production' }), /emulator-only/);
  const adapter = createSparkPilot({ db, sdk, uid: 'a', projectId: 'demo-milvayo-spark' });
  await adapter.createProject('p', 'Project');
  await adapter.createTask('p', 't', 'Initial', 'Medium', 'create-1');
  const root = store.get('sparkProjects/p');
  const b = store.get('sparkProjects/p/tasks/t');
  const intent = M.makeIntent(b, 'a', 'op-1', { title: 'Updated' });
  assert.deepEqual(await adapter.patch(intent), { outcome: 'write' });
  assert.deepEqual(await adapter.patch(intent, { uncertain: true }), { outcome: 'duplicate' });
  assert.equal(store.get('sparkProjects/p'), root);
  assert.deepEqual(counts, { reads: 3, writes: 3 });
  await assert.rejects(adapter.patch({ ...intent, actor: 'b' }), /identity/);
});
test('cost model exposes dependent ACL and listener reads and flags 100k users', () => {
  const m = estimate({ users: 100000, opensPerUser: 1, docsPerOpen: 1, editsPerUser: 0, watchersPerEdit: 0 });
  assert.equal(m.reads, 200000);
  assert.equal(m.exceeds.reads, true);
  const one = estimate({ users: 1, opensPerUser: 0, docsPerOpen: 0, editsPerUser: 1, watchersPerEdit: 2, averageDocBytes: 1024 });
  assert.equal(one.snapshots, 3);
  assert.equal(one.ruleReads, 4);
  assert.equal(one.reads, 7);
  assert.equal(one.writes, 1);
  assert.equal(one.deletes, 0);
});
test('outbox persists attempted before send and recovers uncertain acknowledgment after restart', async () => {
  const { openOutbox } = require('../../src/cloud/spark/outbox.cjs');
  const storage = { getItem: async () => storage.raw ?? null, setItem: async (_k, v) => { storage.raw = v; } };
  const b = base(), intent = M.makeIntent(b, 'a', 'operation-1', { title: 'New' });
  let current = b, attempts = 0;
  const transport = { patch: async (i, options) => {
    assert.equal(JSON.parse(storage.raw)[0].state, 'attempted');
    const result = M.planPatch(current, i, options);
    if (result.outcome === 'write') current = { ...current, ...result.data };
    if (++attempts === 1) throw Error('Response lost');
    assert.equal(options.uncertain, true);
    return result;
  } };
  const args = { storage, uid: 'a', projectId: 'p', transport };
  const first = await openOutbox(args);
  await first.enqueue(intent);
  await assert.rejects(first.flushOne(), /lost/);
  assert.equal(first.snapshot()[0].state, 'attempted');
  const restarted = await openOutbox(args);
  const raw=storage.raw;
  assert.deepEqual(await restarted.flushOne(),{outcome:'paused'});
  assert.equal(storage.raw,raw);assert.equal(attempts,1);
  assert.equal((await restarted.flushOne({explicitRetry:true})).outcome, 'duplicate');
  assert.equal(current.revision, 2);
  assert.deepEqual(restarted.snapshot(), []);
});
test('failed local persistence cannot trigger a remote write', async () => {
  const { openOutbox } = require('../../src/cloud/spark/outbox.cjs');
  let sends = 0;
  const storage = { getItem: async () => null, setItem: async () => { throw Error('Disk failure'); } };
  const outbox = await openOutbox({ storage, uid: 'a', projectId: 'p', transport: { patch: () => { sends++; } } });
  await assert.rejects(outbox.enqueue(M.makeIntent(base(), 'a', 'op', { title: 'Another' })), /Disk/);
  assert.deepEqual(outbox.snapshot(), []);
  assert.equal(sends, 0);
});


test('failed conflict resolution preserves the durable original and later queued edits', async () => {
  const { openOutbox } = require('../../src/cloud/spark/outbox.cjs');
  let persisted;
  let diskFull = false;
  const storage = {
    getItem: async () => persisted ?? null,
    async setItem(_key, value) {
      if (diskFull) throw Error('Disk full');
      persisted = value;
    },
  };
  const transport = { patch: async () => { throw Object.assign(Error('Concurrent field edit'), { code: 'conflict' }); } };
  const args = { storage, uid: 'a', projectId: 'p', transport };
  const original = M.makeIntent(base(), 'a', 'original', { title: 'Local title' });
  const later = M.makeIntent(base(), 'a', 'later', { priority: 'High' });
  const outbox = await openOutbox(args);
  await outbox.enqueue(original);
  await outbox.enqueue(later);
  assert.equal((await outbox.flushOne()).outcome, 'review');
  const before = persisted;
  await assert.rejects(outbox.resolveReview('wrong'), /no longer current/);
  await assert.rejects(outbox.resolveReview('original', original), /does not match/);
  diskFull = true;
  await assert.rejects(outbox.resolveReview('original'), /Disk full/);
  assert.equal(persisted, before);
  diskFull = false;
  const reopened = await openOutbox(args);
  assert.equal(reopened.snapshot()[0].state, 'review');
  await reopened.resolveReview('original');
  assert.deepEqual(reopened.snapshot(), [{ intent: later, state: 'pending' }]);
});

test('queued task creation replays the same identity and payload after a lost acknowledgment', async () => {
  const { openOutbox } = require('../../src/cloud/spark/outbox.cjs');
  let disk;
  const storage = {
    getItem: async () => disk ?? null,
    setItem: async (_key, value) => { disk = value; },
  };
  const intent = M.makeCreateIntent('p', 'offline-task', 'a', 'Queued task', 'Medium', 'local-operation');
  const observed = [];
  const transport = { async create(payload) {
    assert.equal(JSON.parse(disk)[0].state, 'attempted');
    observed.push(payload);
    if (observed.length === 1) throw Error('Acknowledgment lost');
    return { outcome: 'duplicate' };
  } };
  const args = { storage, uid: 'a', projectId: 'p', transport };
  const first = await openOutbox(args);
  await first.enqueue(intent);
  await assert.rejects(first.flushOne(), /Acknowledgment lost/);
  const recovered = await openOutbox(args);
  assert.deepEqual(await recovered.flushOne({explicitRetry:true}), { outcome: 'duplicate' });
  assert.deepEqual(observed, [intent, intent]);
  assert.deepEqual(recovered.snapshot(), []);
});


test('the outbox preserves exact offline comment operations across reopening', async () => {
  const { openOutbox } = require('../../src/cloud/spark/outbox.cjs');
  const { makeCommentIntent, makeCommentRemoval } = require('../../src/cloud/spark/taskNotes.cjs');
  const add = makeCommentIntent('p', 't', 'a', 'comment', ' Retained message ');
  const remove = makeCommentRemoval('p', 't', 'a', 'remove-comment', 'comment');
  let stored;
  const sent = [];
  const storage = { getItem: async () => stored ?? null, setItem: async (_key, raw) => { stored = raw; } };
  const transport = { comment: async intent => { sent.push(intent); return { outcome: 'write' }; } };
  const args = { storage, uid: 'a', projectId: 'p', transport };
  const first = await openOutbox(args);
  await first.enqueue(add);
  await first.enqueue(remove);
  const restored = await openOutbox(args);
  await restored.flushOne();
  await restored.flushOne();
  assert.deepEqual(sent, [add, remove]);
  assert.deepEqual(restored.snapshot(), []);
});

test('typed task intent preserves canonical Unicode and rejects invalid local text', () => {
  const { makeIntent } = require('../../src/cloud/spark/model.cjs');
  const base = { projectId: 'p', id: 't', editVersion: 1, revision: 1, title: 'Old', description: '' };
  for (const title of ['\t\r\n \u00a0\u2003\ufeff', '\ud800', '\udc00', '😀'.repeat(121)]) {
    assert.throws(() => makeIntent(base, 'actor', 'edit', { title }), { code: 'invalid-argument' });
  }
  for (const description of ['\ud800', '😀'.repeat(6000) + 'a']) {
    assert.throws(() => makeIntent(base, 'actor', 'edit', { description }), { code: 'invalid-argument' });
  }
  const desired = { title: '  العربية café 中文 😀  ', description: '😀'.repeat(6000) };
  assert.deepEqual(makeIntent(base, 'actor', 'edit', desired).desired, desired);
});

test('only explicit recovery can advance an attempted head in its own scoped journal',async()=>{
  const {openOutbox}=require('../../src/cloud/spark/outbox.cjs');
  for(const code of ['resource-exhausted','unavailable','deadline-exceeded',undefined]){
    const disk=new Map(),calls=[];
    const storage={getItem:key=>disk.get(key),setItem:(key,v)=>disk.set(key,v)};
    const transport={patch(intent,options){
      calls.push([intent,options.uncertain]);
      if(calls.length===1)throw Object.assign(Error('unknown'),{code});
      return {outcome:'write'};
    }};
    const open=(uid='a')=>openOutbox({uid,projectId:'p',storage,transport});
    const one=M.makeIntent(base(),'a','op-one',{title:'One'});
    const two=M.makeIntent({...base(),id:'other'},'a','op-two',{title:'Two'});
    const first=await open();
    await first.enqueue(one);
    await assert.rejects(first.flushOne(),/unknown/);
    const next=await open();
    await next.enqueue(two);
    const original=[...disk];
    for(const explicitRetry of [false,1,'true',undefined])assert.deepEqual(await next.flushOne({explicitRetry}),{outcome:'paused'});
    assert.deepEqual(await (await open('b')).flushOne({explicitRetry:true}),{outcome:'empty'});
    assert.deepEqual([...disk],original);
    assert.deepEqual(calls,[[one,false]]);
    await next.flushOne({explicitRetry:true});
    assert.deepEqual(calls,[[one,false],[one,true]]);
    assert.deepEqual(next.snapshot(),[{intent:two,state:'pending'}]);
  }
});
