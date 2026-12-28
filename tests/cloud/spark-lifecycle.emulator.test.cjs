// /tests/cloud/spark-lifecycle.emulator.test.cjs
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createSparkPilot } = require('../../src/cloud/spark/transport.cjs');
const { createPublication } = require('../../src/cloud/spark/publication.cjs');
const { verifyLifecycleBackup, planPublication, digest } = require('../../src/cloud/spark/publicationModel.cjs');
const { migrationSourceFromWorkspace } = require('../../src/cloud/spark/migrationStage.cjs');
const { makeProject } = require('../../src/domain/model.cjs');
const { makeCommentIntent } = require('../../src/cloud/spark/taskNotes.cjs');
const { prepareInvitation } = require('../../src/cloud/spark/invitations.cjs');
const { makeTimeIntent } = require('../../src/cloud/spark/taskTime.cjs');
const { openTaskSync } = require('../../src/cloud/spark/taskSync.cjs');
const { makeIntent } = require('../../src/cloud/spark/model.cjs');

test('shared lifecycle enforces generation, batch integrity and verified typed export', {
  skip: process.env.MILVAYO_SPARK_EMULATORS !== '1' && 'Dedicated Spark emulator required',
  timeout: 90000,
}, async t => {
  const sdk = require('firebase/firestore');
  const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
  const projectId = 'demo-milvayo-spark';
  const env = await initializeTestEnvironment({ projectId, firestore: {
    host: '127.0.0.1', port: 8189, rules: fs.readFileSync('spark.firestore.rules', 'utf8'),
  } });
  t.after(() => env.cleanup());
  function actor(uid, verified = true) {
    const db = env.authenticatedContext(uid, { email_verified: verified }).firestore();
    const scope = { uid, projectId, assertCurrent() {} };
    return { db, uid, api: createSparkPilot({ db, sdk, ...scope }), publication: createPublication({ db, sdk, scope }) };
  }
  const owner = actor('life-owner'), peer = actor('life-peer');
  const pid = 'lifecycle-protocol1', taskId = 'task';
  const task = sdk.doc(owner.db, 'sparkProjects', pid, 'tasks', taskId);
  const comment = (client, mutationId, epochs) => makeCommentIntent(pid, taskId, client.uid, mutationId, 'History', epochs);
  const transition = (client, fields) => client.api.transition({ actor: client.uid, projectId: pid, ...fields });
  await owner.api.createProject(pid, 'Lifecycle');
  await owner.api.grant(pid, peer.uid, 'contributor');
  await owner.api.createTask(pid, taskId, 'Task', 'Low', 'created');
  await owner.api.addComment(comment(owner, 'historical'));
  await owner.api.setTimeRate(pid, owner.uid, 2100, 0);
  await owner.api.addTime(makeTimeIntent(pid, taskId, owner.uid, 'old-time', {day:1,hundredths:100,note:'Time history'}));
  const timeBefore = (await owner.api.listTime(pid, taskId)).rows[0];
  await assertFails(owner.api.addComment({ ...comment(owner, 'missing-parent'), taskId: 'absent' }));
  const invitation = prepareInvitation(pid, 'late@example.test', 'viewer');
  await owner.api.sendInvitation(invitation);
  const late = env.authenticatedContext('late', { email_verified: true, email: 'late@example.test' }).firestore();
  const lateApi = createSparkPilot({ db:late, sdk, uid:'late', projectId });
  const historical = (await owner.api.listComments(pid, taskId)).rows[0];
  const tombstone = { kind: 'tombstone', taskId, epoch: 0, revision: 1, mutationId: 'archive' };
  await assertFails(transition(peer, tombstone));
  await assertFails(transition(actor(owner.uid, false), tombstone));
  const batch = sdk.writeBatch(owner.db);
  batch.update(task, { revision: 2, projectEpoch: 0, lifecycle: {
    revision: 2, epoch: 1, state: 'tombstoned', actorUid: owner.uid, operationId: 'batch-archive', changedAt: sdk.serverTimestamp(),
  } });
  batch.set(sdk.doc(owner.db, task.path, 'notes', 'batch-note'), {
    id: 'batch-note', actorUid: owner.uid, body: 'Rejected', removed: false, createdAt: sdk.serverTimestamp(),
  });
  await assertFails(batch.commit());
  assert.equal((await owner.api.getTask(pid, taskId)).revision, 1);
  assert.equal((await sdk.getDocFromServer(sdk.doc(owner.db, task.path, 'notes', 'batch-note'))).exists(), false);
  for (const lifecycle of [
    {revision:2,epoch:1,state:'tombstoned',actorUid:'forged',operationId:'forged',changedAt:sdk.serverTimestamp()},
    {revision:2,epoch:9007199254740992,state:'tombstoned',actorUid:owner.uid,operationId:'overflow',changedAt:sdk.serverTimestamp()},
  ]) await assertFails(sdk.updateDoc(task,{revision:2,lifecycle,projectEpoch:0}));
  const files=new Map();
  const queued=await openTaskSync({
    controller:{captureVerifiedScope:()=>({uid:peer.uid,key:peer.uid,projectId,assertCurrent(){}}),subscribe:()=>()=>{}},
    db:peer.db,sdk,storage:{getItem:key=>files.get(key),setItem:(key,value)=>files.set(key,value)},projectId:pid,
  });
  t.after(()=>queued.close());
  const staleDraft=comment(peer,'old-journal');
  await queued.enqueue(staleDraft);
  const competing = await Promise.allSettled([
    transition(owner, tombstone), transition(owner, { ...tombstone, mutationId: 'competing' }),
  ]);
  const winner = competing[0].status === 'fulfilled' ? tombstone : { ...tombstone, mutationId: 'competing' };
  assert.equal(competing.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal((await transition(owner, winner)).outcome, 'duplicate');
  await assertFails(peer.api.addComment(comment(peer, 'stale')));
  assert.deepEqual((await peer.api.listComments(pid, taskId)).rows, [historical]);
  const restoreBatch=sdk.writeBatch(owner.db);
  restoreBatch.update(task,{revision:3,lifecycle:{revision:3,epoch:2,state:'active',actorUid:owner.uid,operationId:'restore-batch',changedAt:sdk.serverTimestamp()}});
  restoreBatch.set(sdk.doc(owner.db,task.path,'notes','restore-batch-note'),{id:'restore-batch-note',actorUid:owner.uid,
    body:'Stale',removed:false,createdAt:sdk.serverTimestamp(),parentEpoch:0,projectEpoch:0});
  await assertFails(restoreBatch.commit());
  assert.equal((await owner.api.getTask(pid,taskId)).revision,2);
  await transition(owner, { kind: 'restore', taskId, epoch: 1, revision: 2, mutationId: 'restore' });
  assert.equal((await queued.flushOne()).outcome,'review');
  assert.deepEqual(queued.journal()[0].intent,staleDraft);
  assert.deepEqual((await owner.api.listTime(pid,taskId)).rows,[timeBefore]);
  await assertFails(peer.api.addComment(comment(peer, 'stale')));
  assert.equal((await peer.api.addComment(comment(peer, 'fresh', { projectEpoch: 0, parentEpoch: 2 }))).outcome, 'write');
  const rootDelete = { kind: 'tombstone', epoch: 0, revision: 2, mutationId: 'archive-project' };
  await assertFails(transition(peer, rootDelete));
  await transition(owner, rootDelete);
  await assertFails(peer.api.addComment(comment(peer, 'archived-root', { parentEpoch: 2 })));
  await transition(owner, { kind: 'restore', epoch: 1, revision: 3, mutationId: 'restore-project' });
  await assertFails(peer.api.addComment(comment(peer, 'stale-root', { parentEpoch: 2 })));
  await assertFails(lateApi.acceptInvitation(pid,invitation.invitationId));
  await peer.api.addComment(comment(peer, 'fresh-root', { projectEpoch: 2, parentEpoch: 2 }));
  const base = await peer.api.getTask(pid, taskId);
  const edit = makeIntent(base, peer.uid, 'stale-edit', { title: 'New title' });
  await assertFails(peer.api.patch(edit));
  await peer.api.patch({ ...edit, projectEpoch: 2 });
  await owner.api.grant(pid, peer.uid, null);
  await assertFails(peer.api.listComments(pid, taskId));
  assert.equal((await owner.api.listComments(pid, taskId)).rows.length, 3);

  const typedId = 'lifecycle-typed';
  const backup = migrationSourceFromWorkspace({ projects: [makeProject({
    id: typedId, importedAt: '2026-01-01', tasks: [{ id: taskId, title: 'Original' }],
  })] });
  const plan = planPublication(backup);
  const stage = owner.publication.preparePlan({ ...plan, editVersion: 1 });
  await stage.begin();
  for (let next = 0; next < stage.total;) next = (await stage.appendChunk(next)).next;
  await stage.publish();
  assert.equal((await owner.publication.exportProject(typedId)).format, 'milvayo.cloud.backup.v1');
  const typedTask=sdk.doc(owner.db,'sparkProjects',typedId,'projectRecords','task-task');
  const typedRoot=sdk.doc(owner.db,'sparkProjects',typedId);
  const typedBefore=(await sdk.getDocFromServer(typedTask)).data();
  const typedArchive={...tombstone,projectId:typedId,actor:owner.uid,editVersion:1};
  const typedBase=await owner.api.getTask(typedId,taskId,1);
  const oldEdit=makeIntent(typedBase,owner.uid,'obsolete-edit',{title:'Stale typed edit'});
  for(const role of ['contributor','viewer']){
    await owner.api.grant(typedId,peer.uid,role);
    await assertFails(peer.api.transition({...typedArchive,actor:peer.uid}));
  }
  await assertFails(actor('outsider').api.transition({...typedArchive,actor:'outsider'}));
  for(const bad of [{actorUid:peer.uid},{revision:3},{epoch:2},{state:'active'}]){
    await assertFails(sdk.updateDoc(typedTask,{projectEpoch:0,lifecycle:{
      actorUid:owner.uid,revision:2,epoch:1,state:'tombstoned',operationId:'forged-mark',
      changedAt:sdk.serverTimestamp(),...bad,
    }}));
  }
  assert.deepEqual((await sdk.getDocFromServer(typedTask)).data(),typedBefore);
  await owner.api.grant(typedId,peer.uid,'manager');
  const managerArchive={...typedArchive,actor:peer.uid};
  await peer.api.transition(managerArchive);
  assert.equal((await peer.api.transition(managerArchive)).outcome,'duplicate');
  await assert.rejects(owner.api.patch(oldEdit),{code:'conflict'});

  await owner.api.transition({ ...rootDelete, revision: 1, projectId: typedId, actor: owner.uid });
  const typedRestore={...typedArchive,kind:'restore',epoch:1,revision:2,mutationId:'typed-task-restore'};
  await assertFails(owner.api.transition(typedRestore));
  await env.withSecurityRulesDisabled(async admin => {
    await sdk.updateDoc(sdk.doc(admin.firestore(),'sparkProjects',typedId,'projectRecords','task-task'), {
      'lifecycle.changedAt': new sdk.Timestamp(1767225600,123456000),
    });
  });
  const exported = await owner.publication.exportProject(typedId);
  assert.deepEqual(exported.lifecycle.tasks.task.changedAt,{seconds:1767225600,nanoseconds:123456000});
  assert.equal(verifyLifecycleBackup(JSON.parse(JSON.stringify(exported))).lifecycle.tasks.task.state, 'tombstoned');
  assert.equal(exported.lifecycle.project.state, 'tombstoned');
  assert.equal(exported.lifecycle.provenance, plan.migrationId);
  const corrupt = JSON.parse(JSON.stringify(exported));
  corrupt.lifecycle.tasks.task.actorUid = 'other';
  assert.throws(() => verifyLifecycleBackup(corrupt), /checksum/);
  assert.throws(() => planPublication(exported));
  await assert.rejects(stage.abort());
  assert.equal((await owner.publication.exportProject(typedId)).checksum, exported.checksum);
  for(const damage of [
    envelope=>{envelope.lifecycle.tasks.task.epoch=2;},
    envelope=>{envelope.lifecycle.tasks.unknown=envelope.lifecycle.tasks.task;},
    envelope=>{envelope.lifecycle.tasks.task.changedAt.nanoseconds=1000000000;},
    envelope=>{envelope.lifecycle.tasks.task.revision=1;},
  ]){
    const invalid=JSON.parse(JSON.stringify(exported));
    damage(invalid);
    invalid.checksum=digest({backup:invalid.backup,lifecycle:invalid.lifecycle});
    assert.throws(()=>verifyLifecycleBackup(invalid));
  }

  const rootRestore={...rootDelete,kind:'restore',epoch:1,revision:2,mutationId:'typed-root-restore',projectId:typedId,actor:owner.uid};
  const taskUnderArchive=(await sdk.getDocFromServer(typedTask)).data();
  await owner.api.transition(rootRestore);
  assert.equal((await owner.api.transition(rootRestore)).outcome,'duplicate');
  assert.deepEqual((await sdk.getDocFromServer(typedTask)).data(),taskUnderArchive);
  await assertFails(owner.api.transition(typedRestore));
  await owner.api.transition({...typedRestore,projectEpoch:2});
  assert.equal((await owner.api.transition({...typedRestore,projectEpoch:2})).outcome,'duplicate');
  await assert.rejects(owner.api.transition({...typedArchive,projectEpoch:2}),{code:'conflict'});
  const live=await owner.api.getTask(typedId,taskId,1);
  const updated=makeIntent(live,owner.uid,'unicode-restored',{title:'Ångström 中文 😀'});
  await assertFails(owner.api.patch(updated));
  assert.equal((await owner.api.patch({...updated,projectEpoch:2})).confirmedRevision,4);
  const current=verifyLifecycleBackup(await owner.publication.exportProject(typedId));
  assert.equal(current.lifecycle.tasks.task.revision,3);
  assert.equal(current.lifecycle.tasks.task.epoch,2);
  assert.equal(current.lifecycle.project.epoch,2);
  assert.equal(current.lifecycle.provenance,plan.migrationId);
  assert.equal(current.backup.records.find(row=>row.kind==='tasks'&&row.id===taskId).data.title,'Ångström 中文 😀');

  let intercepted=false;
  const duringExport=(client,change)=>createPublication({db:client.db,scope:{uid:client.uid,projectId,assertCurrent(){}},
    sdk:{...sdk,async getDocsFromServer(query){
      const rows=await sdk.getDocsFromServer(query);
      if(!intercepted){intercepted=true;await change();}
      return rows;
    }},
  });
  await assert.rejects(duringExport(owner,()=>owner.api.transition({...rootRestore,kind:'tombstone',epoch:2,revision:3,
    mutationId:'archive-during-export'})).exportProject(typedId),/changed during verification/);
  intercepted=false;
  await assert.rejects(duringExport(peer,()=>owner.api.grant(typedId,peer.uid,null)).exportProject(typedId),{code:'permission-denied'});
  assert.equal((await sdk.getDocFromServer(typedRoot)).data().migrationId,plan.migrationId);

  const immutableId='lifecycle-immutable';
  const immutable=owner.publication.preparePlan(planPublication(migrationSourceFromWorkspace({projects:[makeProject({
    id:immutableId,importedAt:'2026-01-01',tasks:[{id:taskId,title:'Untouched'}],
  })]})));
  await immutable.begin();
  for(let next=0;next<immutable.total;)next=(await immutable.appendChunk(next)).next;
  await assertFails(owner.api.transition({...typedArchive,projectId:immutableId}));
  await immutable.publish();
  await assertFails(owner.api.transition({...typedArchive,projectId:immutableId}));
  assert.equal((await owner.publication.exportProject(immutableId)).format,'milvayo.cloud.backup.v1');

});
