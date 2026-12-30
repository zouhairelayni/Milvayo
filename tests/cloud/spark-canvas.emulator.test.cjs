// /tests/cloud/spark-canvas.emulator.test.cjs
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createCanvasTransport } = require('../../src/cloud/spark/canvasTransport.cjs');
const { createSparkPilot } = require('../../src/cloud/spark/transport.cjs');

test('shared Canvas validates board and row writes in Spark Rules', {
  skip: process.env.MILVAYO_SPARK_EMULATORS !== '1' && 'Dedicated Spark emulator required',
  timeout: 120000,
}, async t => {
  const sdk = require('firebase/firestore');
  const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
  const projectId = 'demo-milvayo-spark';
  const env = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 8189,
    rules: fs.readFileSync('spark.firestore.rules', 'utf8') } });
  t.after(() => env.cleanup());
  function actor(uid, verified = true) {
    const db = env.authenticatedContext(uid, { email_verified: verified }).firestore();
    const scope = { uid, projectId, assertCurrent() {} };
    return { db, uid, canvas: createCanvasTransport({ db, sdk, scope }), pilot: createSparkPilot({ db, sdk, ...scope }) };
  }
  const owner = actor('canvas-owner');
  const viewer = actor('canvas-viewer');
  const stranger = actor('canvas-stranger');
  const unverified = actor(owner.uid, false);
  const scope = { projectId: 'canvas-test', boardId: 'board', projectEpoch: 0 };
  await owner.pilot.createProject(scope.projectId, 'Canvas test');
  await owner.pilot.grant(scope.projectId, viewer.uid, 'viewer');
  await owner.canvas.createBoard({ ...scope, mutationId: 'create-board', title: 'Board' });
  assert.equal((await viewer.canvas.listBoards(scope.projectId)).size, 1);
  await assertFails(stranger.canvas.openBoard(scope.projectId,scope.boardId));
  await assertFails(unverified.canvas.openBoard(scope.projectId,scope.boardId));
  const boards = sdk.collection(viewer.db,'sparkProjects',scope.projectId,'canvasBoards');
  await assertFails(sdk.getDocsFromServer(boards));
  await assertFails(sdk.getDocsFromServer(sdk.query(boards,sdk.where('state','==','published'),sdk.limit(101))));
  await assertFails(sdk.getDocFromServer(sdk.doc(env.unauthenticatedContext().firestore(),
    'sparkProjects',scope.projectId,'canvasBoards',scope.boardId)));
  const note = { type: 'note', x: 0, y: 0, width: 240, height: 144, zIndex: 1, color: '',
    locked: false, groupId: '', members: [], text: 'Canvas note', payload: '' };
  const create = { ...scope, kind: 'canvas', actor: owner.uid, mutationId: 'create-note', boardEpoch: 0,
    rows: [{ id: 'note', kind: 'object', revision: 0, epoch: 0, action: 'create',
      base: null, desired: note, references: {} }] };
  assert.equal((await owner.canvas.apply(create)).outcome, 'write');
  assert.equal((await owner.canvas.apply(create)).outcome, 'duplicate');
  const patch = { ...create, mutationId: 'move-note', rows: [{ ...create.rows[0], revision: 1,
    base: note, action: 'patch', desired: { ...note, x: 10 } }] };
  await assertFails(viewer.canvas.apply({ ...patch, actor: viewer.uid }));
  assert.equal((await owner.canvas.apply(patch)).outcome, 'write');
  assert.equal((await viewer.canvas.readRow(scope.projectId, scope.boardId, 'object-note')).data.x, 10);
  const target=sdk.doc(owner.db,'sparkProjects',scope.projectId,'canvasBoards',scope.boardId,'canvasRows','object-note');
  const base=(await sdk.getDocFromServer(target)).data();
  const receipt={...base.lastMutation,id:'bad',baseRevision:base.revision};
  for(const change of [
    { creatorUid:'canvas-stranger',lastMutation:receipt },
    { lastMutation:{...receipt,actor:'canvas-stranger'} },
    { data:{...base.data,unknown:'unrecognized'},lastMutation:receipt },
    { lastMutation:{...receipt,baseRevision:0} },
  ])await assertFails(sdk.updateDoc(target,{revision:3,updatedAt:sdk.serverTimestamp(),...change}));
  const connector = { from: 'note', to: 'second', label: 'Link', style: 'curve', arrow: true, color: '' };
  const attach = { ...create, mutationId: 'attach', rows: [
    { ...create.rows[0], id: 'second', desired: { ...note, x: 200 } },
    { kind: 'connector', id: 'edge', revision: 0, epoch: 0, action: 'create', base: null,
      desired: connector, references: { 'object-note': 0, 'object-second': 0 } },
  ] };
  assert.equal((await owner.canvas.apply(attach)).outcome, 'write');
  await assertFails(owner.canvas.apply({ ...attach, mutationId: 'orphan', rows: [
    { ...attach.rows[1], id: 'orphan', desired: { ...connector, to: 'absent' },
      references: { 'object-note': 0, 'object-absent': 0 } },
  ] }));
  const { planLocalImport } = require('../../src/cloud/spark/canvasModel.cjs');
  const local = require('../../src/domain/canvas.cjs');
  const now = '2026-12-28T12:00:00.000Z';
  const importBoard = local.changeBoard(local.createBoard({ id: 'local', projectId: 'local-project', now }),
    { type: 'add', objects: [local.createObject({ id: 'source-note', boardId: 'local', now })] }, now);
  const plan = planLocalImport(local.exportBoard(importBoard), { ...scope, boardId: 'imported', actor: owner.uid });
  await owner.canvas.beginImport(plan, 0, 'reserve-import');
  await assertFails(viewer.canvas.openBoard(scope.projectId, plan.boardId));
  const pendingHeader=sdk.doc(owner.db,'sparkProjects',scope.projectId,'canvasBoards',plan.boardId);
  const initial=(await sdk.getDocFromServer(pendingHeader)).data();
  await assertFails(owner.canvas.beginImport(plan,0,'duplicate-reservation'));
  await assertFails(sdk.updateDoc(pendingHeader,{state:'published',revision:2,updatedAt:sdk.serverTimestamp(),
    lastMutation:{...initial.lastMutation,id:'premature',baseRevision:1,action:'finalize'}}));
  await assertFails(sdk.updateDoc(pendingHeader,{manifest:{...initial.manifest,next:1,keys:['object-missing']},
    revision:2,updatedAt:sdk.serverTimestamp(),
    lastMutation:{...initial.lastMutation,id:'skip',baseRevision:1,action:'append'}}));
  assert.equal((await owner.canvas.appendImport(plan, plan.chunks[0], 'append-import')).outcome, 'write');
  assert.equal((await owner.canvas.appendImport(plan, plan.chunks[0], 'append-import')).outcome, 'duplicate');
  t.diagnostic('Single-row hidden import and exact chunk replay passed');
  const staged = await owner.canvas.openBoard(scope.projectId, plan.boardId);
  assert.equal((await owner.canvas.finishImport(plan, staged, 'finish-import')).outcome, 'write');
  assert.equal((await viewer.canvas.listBoards(scope.projectId)).size, 2);
  t.diagnostic('Verified publication and member discovery passed');
  await owner.canvas.apply({ ...create, mutationId: 'third-note', rows: [{ ...create.rows[0], id: 'third' }] });
  const frame = { ...note, type: 'frame', members: ['note', 'second', 'third'] };
  const group = { ...create, mutationId: 'group', rows: [
    { ...create.rows[0], id: 'frame', desired: frame },
    { ...create.rows[0], action: 'patch', revision: 2, base: { ...note, x: 10 },
      desired: { ...note, x: 10, groupId: 'frame' }, references: { 'object-frame': 0 } },
    { ...create.rows[0], action: 'patch', revision: 1, id: 'second', base: { ...note, x: 200 },
      desired: { ...note, x: 200, groupId: 'frame' }, references: { 'object-frame': 0 } },
    { ...create.rows[0], id: 'third', action: 'patch', revision: 1, base: note, desired: { ...note, groupId: 'frame' }, references: { 'object-frame': 0 } },
  ] };
  await assertFails(owner.canvas.apply({ ...group, mutationId: 'missing-member', rows: group.rows.slice(0, 3) }));
  await t.test('four-row frame creation is atomic', async () => {
    assert.equal((await owner.canvas.apply(group)).outcome, 'write');
  });
  const other=actor('canvas-editor');
  await owner.pilot.grant(scope.projectId,other.uid,'contributor');
  for(const key of ['left','right'])await owner.canvas.apply({...create,mutationId:'seed-'+key,
    rows:[{...create.rows[0],id:key}]});
  function editAs(client,id,revision,base,next,mutationId){
    return client.canvas.apply({...create,actor:client.uid,mutationId,rows:[{
      ...create.rows[0],id,revision,base,desired:next,action:'patch',
    }]});
  }
  const l={...note,x:10},r={...note,x:20};
  const independent=await Promise.all([editAs(owner,'left',1,note,l,'left-move'),
    editAs(other,'right',1,note,r,'right-move')]);
  assert.ok(independent.every(result=>result.outcome==='write'));
  const overlap=await Promise.allSettled([editAs(owner,'left',2,l,{...l,x:11},'owner-next'),
    editAs(other,'left',2,l,{...l,x:12},'editor-next')]);
  assert.equal(overlap.filter(result=>result.status==='fulfilled').length,1);
  const loser=overlap.findIndex(result=>result.status==='rejected');
  // Rules can reject the stale commit before the SDK retries its callback.
  // Only the winning payload may survive, and an exact retry of the losing
  // intent must see the authoritative changed basis and enter conflict review.
  const authoritative=await owner.canvas.readRow(scope.projectId,scope.boardId,'object-left');
  assert.equal(authoritative.revision,3);
  assert.equal(authoritative.data.x,loser===0?12:11);
  if(loser===0)await assert.rejects(editAs(owner,'left',2,l,{...l,x:11},'owner-next'),{code:'conflict'});
  else await assert.rejects(editAs(other,'left',2,l,{...l,x:12},'editor-next'),{code:'conflict'});
  await assertFails(other.canvas.editBoard({...scope,revision:1,epoch:0,action:'archive',mutationId:'contributor-archive'}));
  await owner.pilot.grant(scope.projectId,other.uid,'commenter');
  await assertFails(editAs(other,'right',2,r,{...r,x:21},'commenter-geometry'));
  await owner.pilot.grant(scope.projectId,other.uid,'viewer');
  await assertFails(editAs(other,'right',2,r,{...r,x:21},'downgraded'));
  await owner.pilot.grant(scope.projectId,other.uid,null);
  await assertFails(other.canvas.readRow(scope.projectId,scope.boardId,'object-right'));
  const pending=planLocalImport(local.exportBoard(importBoard),{...scope,boardId:'pending',actor:owner.uid});
  await owner.canvas.beginImport(pending,0,'reserve-pending');
  await owner.canvas.appendImport(pending,pending.chunks[0],'append-pending');
  await assertFails(viewer.canvas.cancelImport(scope.projectId,pending.boardId,'cancel','viewer-cancel'));
  const pendingKey='object-'+pending.rows[0].id;
  const privateRow=sdk.doc(owner.db,'sparkProjects',scope.projectId,'canvasBoards',pending.boardId,'canvasRows',pendingKey);
  await assertFails(sdk.deleteDoc(privateRow));
  await owner.canvas.cancelImport(scope.projectId,pending.boardId,'cancel','cancel-pending');
  await owner.canvas.cancelImport(scope.projectId,pending.boardId,'cleanup','cleanup-pending',[pendingKey]);
  await owner.canvas.cancelImport(scope.projectId,pending.boardId,'cancelled','cancelled-pending');
  assert.equal((await owner.canvas.openBoard(scope.projectId,pending.boardId)).state,'cancelled');
  await assertFails(viewer.canvas.openBoard(scope.projectId,pending.boardId));
  await owner.pilot.createTask(scope.projectId,'source','Linked task','Low','seed-source');
  await owner.pilot.transition({projectId:scope.projectId,actor:owner.uid,taskId:'source',
    kind:'tombstone',revision:1,epoch:0,mutationId:'archive-task',projectEpoch:0});
  await owner.pilot.transition({projectId:scope.projectId,actor:owner.uid,taskId:'source',
    kind:'restore',revision:2,epoch:1,mutationId:'restore-task',projectEpoch:0});
  const link={...create,mutationId:'stale-source',rows:[{...create.rows[0],id:'linked',
    desired:{...note,type:'linked',sourceType:'task',sourceMode:'live',sourceId:'source',payload:'{}'},
    references:{'task-source':0}}]};
  await assertFails(owner.canvas.apply(link));
  assert.equal((await owner.canvas.apply({...link,mutationId:'fresh-source',rows:[
    {...link.rows[0],references:{'task-source':2}},
  ]})).outcome,'write');
  await t.test('atomic frames validate each live task generation', async () => {
    const { planCommand, planWrites } = require('../../src/cloud/spark/canvasModel.cjs');
    const ids = ['live-a', 'live-b', 'live-c'];
    const sourceEpochs = {};
    const records = new Map();
    const header = await owner.canvas.openBoard(scope.projectId, scope.boardId);
    const plan = (mutationId, changes) => planCommand({ project: { id: scope.projectId }, header,
      records, actor: owner.uid, mutationId, changes, sourceEpochs });
    async function apply(intent) {
      assert.equal((await owner.canvas.apply(intent)).outcome, 'write');
      for (const row of intent.rows) {
        const key = 'object-' + row.id;
        records.set(key, await owner.canvas.readRow(scope.projectId, scope.boardId, key));
      }
    }
    for (const id of ids) {
      await owner.pilot.createTask(scope.projectId, id, id, 'Low', 'seed-' + id);
      sourceEpochs['task-' + id] = 0;
      await apply(plan('place-' + id, [{ id, kind: 'object', action: 'create',
        desired: { ...note, type: 'linked', sourceType: 'task', sourceMode: 'live', sourceId: id, payload: '{}' } }]));
    }
    const frameId = 'linked-frame';
    const patchRow = (id, fields, action = 'patch') => ({
      id, kind: 'object', action, desired: { ...records.get('object-' + id).data, ...fields },
    });
    const join = plan('join-live', [{ id: frameId, kind: 'object', action: 'create',
      desired: { ...frame, members: ids } }, ...ids.map(id => patchRow(id, { groupId: frameId }))]);
    const batch = sdk.writeBatch(owner.db);
    const writes = planWrites(join, join.rows.map(row => records.get('object-' + row.id))).writes;
    for (const write of writes) {
      const row = join.rows[write.index];
      const ref = sdk.doc(owner.db, 'sparkProjects', scope.projectId, 'canvasBoards', scope.boardId,
        'canvasRows', 'object-' + row.id);
      const fields = { ...write.fields, updatedAt: sdk.serverTimestamp() };
      if (row.id === ids[1]) fields.lastMutation = { ...fields.lastMutation, references: { 'object-linked-frame': 0 } };
      if (row.action === 'create') batch.set(ref, { ...fields, createdAt: sdk.serverTimestamp() });
      else batch.update(ref, fields);
    }
    await assertFails(batch.commit());
    await apply(join);
    const transform = (mutationId, fields) => plan(mutationId,
      [frameId, ...ids].map(id => patchRow(id, fields)));
    await apply(transform('move-live', { x: 25 }));
    const stale = transform('resize-live', { width: 300 });
    for (const id of ids) {
      await owner.pilot.transition({ projectId: scope.projectId, actor: owner.uid, taskId: id,
        kind: 'tombstone', revision: 1, epoch: 0, mutationId: 'archive-' + id, projectEpoch: 0 });
      await owner.pilot.transition({ projectId: scope.projectId, actor: owner.uid, taskId: id,
        kind: 'restore', revision: 2, epoch: 1, mutationId: 'restore-' + id, projectEpoch: 0 });
      await assertFails(owner.canvas.apply({ ...stale, rows: stale.rows.map(row => row.id === id ? row :
        { ...row, references: Object.fromEntries(Object.entries(row.references).map(([key, epoch]) =>
          [key, sourceEpochs[key] ?? epoch])) }) }));
      sourceEpochs['task-' + id] = 2;
    }
    await apply(transform('resize-fresh', { width: 300 }));
    await apply(plan('detach-live', [patchRow(frameId, { members: ids.slice(1) }),
      patchRow(ids[0], { groupId: '' })]));
    await apply(plan('rejoin-live', [patchRow(frameId, { members: ids }),
      patchRow(ids[0], { groupId: frameId })]));
    await apply(plan('archive-live-frame', [patchRow(frameId, { members: [] }, 'archive'),
      ...ids.map(id => patchRow(id, { groupId: '' }))]));
  });
  await t.test('board journal restores a reserved ID after a lost create acknowledgement', async () => {
    const { openCanvasSync } = require('../../src/cloud/spark/canvasSync.cjs');
    const values = new Map();
    const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
    const identity = { uid: owner.uid, key: owner.uid, projectId, assertCurrent() {} };
    const controller = { captureVerifiedScope: () => identity, subscribe: () => () => {} };
    const input = { ...scope, kind: 'canvas-header', boardId: 'reserved', actor: owner.uid, boardEpoch: 0,
      action: 'create', revision: 0, title: 'Reserved board', mutationId: 'reserved-create' };
    let writes = 0;
    const injected = { ...sdk, async setDoc(...args) {
      const result = await sdk.setDoc(...args);
      if (++writes === 1) throw Object.assign(Error('Acknowledgement lost'), { code: 'unavailable' });
      return result;
    } };
    const open = async () => {
      const session = await openCanvasSync({ controller, db: owner.db, sdk: injected, storage,
        projectId: scope.projectId, boardId: input.boardId, acquireWriter: async () => async () => {} });
      session.attachCreation({ id: scope.projectId, role: 'owner' });
      return session;
    };
    let session = await open();
    await session.enqueue(input);
    await session.close();
    session = await open();
    await assert.rejects(session.flushOne(), { code: 'unavailable' });
    assert.equal(session.snapshot().journal[0].state, 'attempted');
    await session.close();
    session = await open();
    assert.deepEqual(session.snapshot().journal[0].intent, input);
    assert.equal((await session.flushOne({explicitRetry:true})).outcome, 'duplicate');
    assert.deepEqual(session.snapshot().journal, []);
    await session.close();
    assert.equal(writes, 1);
    const rename = { ...input, action: 'patch', revision: 1, title: 'Renamed', mutationId: 'rename-reserved' };
    assert.equal((await owner.canvas.apply(rename)).outcome, 'write');
    assert.equal((await owner.canvas.apply(rename, { uncertain: true })).outcome, 'duplicate');
    await assert.rejects(owner.canvas.apply({ ...rename, title: 'Different' }), { code: 'conflict' });
    await assert.rejects(owner.canvas.apply(input, { uncertain: true }), { code: 'conflict' });
    const absent = { ...input, boardId: 'absent-reservation', mutationId: 'absent-reservation' };
    assert.equal((await owner.canvas.apply(absent, { uncertain: true })).outcome, 'write');
    await assertFails(stranger.canvas.openBoard(scope.projectId, 'absent-stranger'));
    await assertFails(unverified.canvas.openBoard(scope.projectId, 'absent-unverified'));
  });
  await owner.canvas.editBoard({ ...scope, revision: 1, epoch: 0, action: 'archive', mutationId: 'archive-board' });
  await assertFails(owner.canvas.apply({ ...create, mutationId: 'new-note',
    rows: [{ ...create.rows[0], id: 'new-note' }] }));
  assert.equal((await viewer.canvas.readRow(scope.projectId, scope.boardId, 'object-note')).data.x, 10);
});
