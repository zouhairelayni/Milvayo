// /tests/helpers/restricted-transactions.cjs
'use strict';
const assert=require('node:assert/strict');

async function linkedFrame({sdk,assertFails,owner,scope,note,frame}){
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
}

async function sprintLifecycle({sdk,assertFails,env,projectId,actor,creation,managerUid}){
    const manager = actor(managerUid);
    const data = {name:'Delivery sprint',goal:'Verify delivery',start:'2026-12-29',end:'2027-01-12',
      state:'planned',startedAt:null,completedAt:null,members:{},total:0,remaining:0,history:{}};
    const input = {...creation,actor:managerUid,recordKind:'sprint',recordId:'first',
      mutationId:'plan-first',desired:data};
    await manager.api.apply(input);
    await manager.api.apply({...input,recordId:'second',mutationId:'plan-second'});
    const {initialDelivery,normalizeDeliveryIntent,planDelivery,planSprintPeer} =
      require('../../src/cloud/spark/governanceDelivery.cjs');
    const taskPath = ['sparkProjects',projectId,'projectRecords','task-sprint-task'];
    await env.withSecurityRulesDisabled(context=>sdk.setDoc(sdk.doc(context.firestore(),...taskPath),{
      key:'task-sprint-task',kind:'task',order:0,data:{id:'sprint-task',title:'Verification',status:'Backlog',priority:'Low'},
    }));
    const assignment={kind:'delivery',projectId,taskId:'sprint-task',actor:managerUid,mutationId:'assign-task',
      projectEpoch:0,taskEpoch:0,revision:1,action:'patch',
      before:{status:'Backlog',delivery:initialDelivery},
      desired:{status:'Backlog',delivery:{...initialDelivery,sprintId:'first'}},
      peers:{first:{revision:1,epoch:0}}};
    assert.equal((await manager.api.apply(assignment)).outcome,'write');
    const assigned={...data,members:{'sprint-task':false},total:1,remaining:1};
    const start = {...input,action:'start',revision:2,base:assigned,desired:assigned,controlRevision:0,mutationId:'start-first'};
    const ref = sdk.doc(manager.db,'sparkProjects',projectId,'governanceRecords','sprint-first');
    const pointer = sdk.doc(manager.db,'sparkProjects',projectId,'governanceControl','sprint');
    const old = (await sdk.getDocFromServer(ref)).data();
    for (const badHistory of [
      {'1':{at:sdk.serverTimestamp(),total:1,remaining:1}},
      {'0':{at:sdk.Timestamp.fromMillis(0),total:1,remaining:1}},
      {'0':{at:sdk.serverTimestamp(),total:1,remaining:0}},
    ]) {
      const batch = sdk.writeBatch(manager.db);
      batch.update(ref,{revision:3,updatedAt:sdk.serverTimestamp(),
        data:{...assigned,state:'active',startedAt:sdk.serverTimestamp(),history:badHistory},
        lastMutation:{...old.lastMutation,id:'start-first',baseRevision:2,action:'start',references:{}}});
      batch.set(pointer,{activeId:'first',revision:1,projectEpoch:0,
        lastMutation:{id:'start-first',actor:managerUid,sprintId:'first',action:'start'}});
      await assertFails(batch.commit());
    }
    assert.equal((await manager.api.apply(start)).outcome,'write');
    await assert.rejects(manager.api.apply({...start,recordId:'second',revision:1,base:data,desired:data,mutationId:'start-second'}),{code:'conflict'});
    const active = (await sdk.getDocFromServer(ref)).data();
    assert.deepEqual(Object.keys(active.data.history),['0']);
    assert.equal(active.data.history['0'].at.isEqual(active.updatedAt),true);
    const progress = normalizeDeliveryIntent({...assignment,revision:2,mutationId:'progress-task',
      before:assignment.desired,desired:{...assignment.desired,status:'Done'},peers:{first:{revision:3,epoch:0}}});
    const taskRef=sdk.doc(manager.db,...taskPath);
    const currentTask=(await sdk.getDocFromServer(taskRef)).data();
    const time=sdk.serverTimestamp();
    const plannedTask=planDelivery(progress,currentTask);
    const plannedSprint=planSprintPeer(progress,'first',active,time,false);
    const event=plannedSprint.data.history['1'];
    for(const history of [
      {'0':active.data.history['0'],'2':event},
      {'1':event},
      {'0':{...active.data.history['0'],remaining:0},'1':event},
      {'0':active.data.history['0'],'1':{...event,at:sdk.Timestamp.fromMillis(0)}},
      {'0':active.data.history['0'],'1':{...event,total:2}},
    ]){
      const batch=sdk.writeBatch(manager.db);
      batch.update(taskRef,plannedTask.fields);
      batch.update(ref,{...plannedSprint,data:{...plannedSprint.data,history}});
      await assertFails(batch.commit());
    }
    await assertFails(sdk.updateDoc(taskRef,plannedTask.fields));
    assert.equal((await manager.api.apply(progress)).outcome,'write');
    assert.equal((await manager.api.apply(progress,{uncertain:true})).outcome,'duplicate');
    const advanced=(await sdk.getDocFromServer(ref)).data();
    assert.deepEqual(Object.keys(advanced.data.history),['0','1']);
    assert.equal(advanced.data.history['1'].remaining,0);
    assert.equal(advanced.data.history['1'].at.isEqual(advanced.updatedAt),true);
    const finish = {...start,action:'finish',revision:4,controlRevision:1,mutationId:'finish-first',
      base:advanced.data,desired:advanced.data};
    for (const badHistory of [
      {},
      {...advanced.data.history,'0':{...active.data.history['0'],at:sdk.serverTimestamp()}},
    ]) {
      const batch = sdk.writeBatch(manager.db);
      batch.update(ref,{revision:5,updatedAt:sdk.serverTimestamp(),
        data:{...advanced.data,state:'completed',completedAt:sdk.serverTimestamp(),history:badHistory},
        lastMutation:{...advanced.lastMutation,id:'finish-first',baseRevision:4,action:'finish',references:{}}});
      batch.set(pointer,{activeId:'',revision:2,projectEpoch:0,
        lastMutation:{id:'finish-first',actor:managerUid,sprintId:'first',action:'finish'}});
      await assertFails(batch.commit());
    }
    assert.equal((await manager.api.apply(finish)).outcome,'write');
    assert.equal((await manager.api.apply(finish,{uncertain:true})).outcome,'duplicate');
    const finished = (await sdk.getDocFromServer(ref)).data();
    assert.equal(finished.data.history['0'].at.isEqual(active.data.history['0'].at),true);
    await assertFails(sdk.updateDoc(ref,{revision:6,updatedAt:sdk.serverTimestamp(),
      'data.history.0.total':2,lastMutation:{...finished.lastMutation,id:'change-finished',baseRevision:5,action:'patch'}}));
}
module.exports={linkedFrame,sprintLifecycle};
