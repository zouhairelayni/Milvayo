// /tests/cloud/spark-governance.emulator.test.cjs
'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createGovernanceTransport} = require('../../src/cloud/spark/governanceTransport.cjs');

test('ordinary governance mutations enforce membership and exact record lifecycle in Spark Rules', {
  skip: process.env.MILVAYO_SPARK_EMULATORS !== '1' && 'Dedicated Spark emulator required',
  timeout: 120000,
}, async t => {
  const sdk = require('firebase/firestore');
  const {initializeTestEnvironment, assertFails} = require('@firebase/rules-unit-testing');
  const backend = 'demo-milvayo-spark';
  const projectId = 'governance-ordinary';
  const env = await initializeTestEnvironment({projectId: backend, firestore: {host: '127.0.0.1', port: 8189,
    rules: fs.readFileSync('spark.firestore.rules', 'utf8')}});
  t.after(() => env.cleanup());

  const roles = {manager: 'manager', contributor: 'contributor', commenter: 'commenter', viewer: 'viewer'};
  await env.withSecurityRulesDisabled(async context => {
    await sdk.setDoc(sdk.doc(context.firestore(), 'sparkProjects', projectId), {
      id: projectId, protocol: 2, state: 'published', editVersion: 1, ownerUid: 'owner',
      roles, memberUids: ['owner', ...Object.keys(roles)],
    });
  });

  const risk = {title: 'Delivery risk', category: 'Quality', type: 'Threat', prob: 2, impact: 4,
    strategy: 'Mitigate', response: 'Run the checks', owner: '', status: 'Open'};
  const creation = {kind: 'governance', projectId, actor: 'contributor', mutationId: 'create-risk', projectEpoch: 0,
    recordKind: 'risk', recordId: 'gate', action: 'create', revision: 0, epoch: 0, base: null, desired: risk};
  function actor(uid, verified = true) {
    const db = env.authenticatedContext(uid, {email_verified: verified}).firestore();
    return {db, api: createGovernanceTransport({db, sdk, scope: {projectId: backend, uid, assertCurrent() {}}})};
  }
  const contributor = actor('contributor');
  for (const uid of ['commenter', 'viewer', 'stranger']) {
    await assertFails(actor(uid).api.apply({...creation, actor: uid}));
  }
  await assertFails(actor('contributor', false).api.apply(creation));
  assert.equal((await contributor.api.apply(creation)).outcome, 'write');
  assert.equal((await contributor.api.apply(creation, {uncertain: true})).outcome, 'duplicate');
  const patch = {...creation, action: 'patch', revision: 1, base: risk, mutationId: 'risk-patch',
    desired: {...risk, title: 'Revised risk', impact: 3}};
  assert.equal((await contributor.api.apply(patch)).outcome, 'write');
  assert.equal((await contributor.api.apply(patch)).outcome, 'duplicate');

  const ref = sdk.doc(contributor.db, 'sparkProjects', projectId, 'governanceRecords', 'risk-gate');
  const current = (await sdk.getDocFromServer(ref)).data();
  await assertFails(sdk.updateDoc(ref, {
    revision: 3, updatedAt: sdk.serverTimestamp(), data: {...current.data, prob: 6},
    lastMutation: {...current.lastMutation, id: 'invalid-direct-edit', baseRevision: 2},
  }));
  await assertFails(sdk.deleteDoc(ref));
  const archive = {...patch, action: 'archive', revision: 2, base: patch.desired, mutationId: 'archive-risk'};
  await assertFails(contributor.api.apply(archive));
  const manager = actor('manager');
  assert.equal((await manager.api.apply({...archive, actor: 'manager'})).outcome, 'write');
  assert.equal((await manager.api.apply({...archive, actor: 'manager', action: 'restore',
    epoch: 1, revision: 3, mutationId: 'restore-risk'})).outcome, 'write');
  await assert.rejects(contributor.api.apply({...patch, mutationId: 'stale-after-restore'}), {code: 'conflict'});

  await t.test('PM fields check active parent generations and approved status', async () => {
    const doc = {...creation, recordKind: 'pm-doc', recordId: 'scope', mutationId: 'create-scope',
      desired: {status: 'Draft'}};
    const field = {...creation, recordKind: 'pm-field', recordId: 'scope-description',
      mutationId: 'create-scope-description', references: {'pm-doc-scope': 0},
      desired: {docKey: 'scope', fieldKey: 'description', itemId: '', value: {text:'Project scope'}}};
    await assertFails(contributor.api.apply(field));
    assert.equal((await contributor.api.apply(doc)).outcome,'write');
    assert.equal((await contributor.api.apply(field)).outcome,'write');
    const approve = {...doc, action:'patch', revision:1, base:doc.desired, desired:{status:'Approved'},
      mutationId:'approve-scope'};
    await assertFails(contributor.api.apply(approve));
    assert.equal((await manager.api.apply({...approve,actor:'manager'})).outcome,'write');
    const edit = {...field, action:'patch', revision:1, base:field.desired, mutationId:'edit-approved',
      desired:{...field.desired,value:{text:'Edited'}}};
    await assertFails(contributor.api.apply(edit));
    assert.equal((await manager.api.apply({...edit,actor:'manager'})).outcome,'write');
    const archive = {...edit, actor:'manager', action:'archive', revision:2, base:edit.desired,
      mutationId:'archive-approved-field'};
    await assertFails(contributor.api.apply({...archive,actor:'contributor'}));
    await assertFails(manager.api.apply({...archive,references:{'pm-doc-scope':2}}));
    assert.equal((await manager.api.apply(archive)).outcome,'write');
    await assertFails(manager.api.apply({...field,actor:'manager',mutationId:'duplicate-archived-scalar'}));
    const restore = {...archive,action:'restore',revision:3,epoch:1,mutationId:'restore-approved-field'};
    await assertFails(contributor.api.apply({...restore,actor:'contributor'}));
    assert.equal((await manager.api.apply(restore)).outcome,'write');
    assert.equal((await manager.api.apply(restore)).outcome,'duplicate');
    const restored=(await sdk.getDocFromServer(sdk.doc(manager.db,'sparkProjects',projectId,
      'governanceRecords','pm-field-scope-description'))).data();
    assert.deepEqual(restored.data,edit.desired);
    assert.equal(restored.id,field.recordId);
    assert.equal(restored.lifecycle.epoch,2);
    const info = {...creation, recordKind:'info', recordId:'main', mutationId:'info-create',
      desired:{code:'',sponsor:'',manager:'',customer:'',phase:'Planning',health:'On track',
        objective:'',start:'2024-02-29',end:'2024-03-05'}};
    assert.equal((await contributor.api.apply(info)).outcome,'write');
  });


  await t.test('sprint start and finish fence the singleton and immutable ordinal history', async () => {
    const manager = actor('manager');
    const data = {name:'Delivery sprint',goal:'Verify delivery',start:'2026-12-29',end:'2027-01-12',
      state:'planned',startedAt:null,completedAt:null,members:{},total:0,remaining:0,history:{}};
    const input = {...creation,actor:'manager',recordKind:'sprint',recordId:'first',
      mutationId:'plan-first',desired:data};
    await manager.api.apply(input);
    await manager.api.apply({...input,recordId:'second',mutationId:'plan-second'});
    const {initialDelivery,normalizeDeliveryIntent,planDelivery,planSprintPeer} =
      require('../../src/cloud/spark/governanceDelivery.cjs');
    const taskPath = ['sparkProjects',projectId,'projectRecords','task-sprint-task'];
    await env.withSecurityRulesDisabled(context=>sdk.setDoc(sdk.doc(context.firestore(),...taskPath),{
      key:'task-sprint-task',kind:'task',order:0,data:{id:'sprint-task',title:'Verification',status:'Backlog',priority:'Low'},
    }));
    const assignment={kind:'delivery',projectId,taskId:'sprint-task',actor:'manager',mutationId:'assign-task',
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
        lastMutation:{id:'start-first',actor:'manager',sprintId:'first',action:'start'}});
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
        lastMutation:{id:'finish-first',actor:'manager',sprintId:'first',action:'finish'}});
      await assertFails(batch.commit());
    }
    assert.equal((await manager.api.apply(finish)).outcome,'write');
    assert.equal((await manager.api.apply(finish,{uncertain:true})).outcome,'duplicate');
    const finished = (await sdk.getDocFromServer(ref)).data();
    assert.equal(finished.data.history['0'].at.isEqual(active.data.history['0'].at),true);
    await assertFails(sdk.updateDoc(ref,{revision:6,updatedAt:sdk.serverTimestamp(),
      'data.history.0.total':2,lastMutation:{...finished.lastMutation,id:'change-finished',baseRevision:5,action:'patch'}}));
  });


  await t.test('delivery evidence gates and sprint plus release proof corrections are atomic', async () => {
    const {initialDelivery}=require('../../src/cloud/spark/governanceDelivery.cjs');
    const manager=actor('manager');
    const taskPath=['sparkProjects',projectId,'projectRecords','task-delivery'];
    await env.withSecurityRulesDisabled(context=>sdk.setDoc(sdk.doc(context.firestore(),...taskPath),{
      key:'task-delivery',kind:'task',order:1,data:{id:'delivery',title:'Release task',status:'Backlog',priority:'Low'},
    }));
    const release={name:'Review release',status:'Planned',repo:'',version:'1.0',mainSha:'main-1',notes:'',
      members:{},total:0,ready:0,lastReleasedAt:null};
    await manager.api.apply({...creation,actor:'manager',recordKind:'release',recordId:'rollout',
      mutationId:'release-create',desired:release});
    let task={status:'Backlog',delivery:initialDelivery}, revision=1;
    async function change(action, next, mutationId, peers={}, releasePeers={}){
      const intent={kind:'delivery',projectId,taskId:'delivery',actor:'manager',mutationId,
        projectEpoch:0,taskEpoch:0,revision,action,before:task,desired:next,peers,releasePeers};
      try { assert.equal((await manager.api.apply(intent)).outcome,'write'); }
      catch (error) { throw Error(mutationId + ': ' + error.message,{cause:error}); }
      task=next;
      revision++;
      return intent;
    }
    await manager.api.apply({...creation,actor:'manager',recordKind:'phase',recordId:'verify-phase',
      mutationId:'create-verify-phase',desired:{name:'Verification',stage:'Testing',description:'',goal:'Review',exit:''}});
    await change('patch',{...task,delivery:{...task.delivery,phaseId:'verify-phase'}},'link-verify-phase');
    await change('patch',{...task,delivery:{...task.delivery,sprintId:'second'}},'assign-second',{second:{revision:1,epoch:0}});
    const sprintRef=sdk.doc(manager.db,'sparkProjects',projectId,'governanceRecords','sprint-second');
    const planned=(await sdk.getDocFromServer(sprintRef)).data().data;
    await manager.api.apply({...creation,actor:'manager',recordKind:'sprint',recordId:'second',action:'start',
      revision:2,controlRevision:2,mutationId:'start-live-second',base:planned,desired:planned});
    await change('patch',{...task,delivery:{...task.delivery,releaseId:'rollout'}},'assign-rollout',{}, {rollout:{revision:1,epoch:0}});
    await change('patch',{...task,delivery:{...task.delivery,evidence:'QA archive',actual:'Passed',mainSha:'main-1',
      checks:[{id:'mtest',title:'MTEST',result:'passed',evidence:'QA evidence'}]}},'record-evidence');
    await change('verify',{status:'Done',delivery:{...task.delivery,verified:true}},'verify-task',{second:{revision:3,epoch:0}});
    await change('merge',{...task,delivery:{...task.delivery,merged:true}},'merge-task',{}, {rollout:{revision:2,epoch:0}});
    const releaseRef=sdk.doc(manager.db,'sparkProjects',projectId,'governanceRecords','release-rollout');
    const before=(await sdk.getDocFromServer(releaseRef)).data().data;
    assert.equal(before.ready,1);
    await manager.api.apply({...creation,actor:'manager',recordKind:'release',recordId:'rollout',action:'patch',
      revision:3,mutationId:'release-ready',base:before,desired:{...before,status:'Ready'}});
    const invalidation=await change('patch',{status:'Backlog',delivery:{...task.delivery,verified:false,merged:false}},
      'invalidate-both',{second:{revision:4,epoch:0}},{rollout:{revision:4,epoch:0}});
    assert.equal((await manager.api.apply(invalidation,{uncertain:true})).outcome,'duplicate');
    const after=(await sdk.getDocFromServer(releaseRef)).data().data;
    assert.equal(after.ready,0);
    assert.equal(after.status,'Testing');
    const progress=(await sdk.getDocFromServer(sprintRef)).data().data;
    assert.equal(progress.history['2'].remaining,1);
    assert.equal(progress.history['2'].total,1);
  });


  await t.test('WBS leaf mutations maintain exactly the named parent counts',async()=>{
    const manager=actor('manager');
    const work={name:'Work package',owner:'',hours:100,note:'',parent:'w0',depth:1,activeChildCount:0};
    const root={...creation,actor:'manager',recordKind:'wbs',recordId:'left',mutationId:'root-left',desired:work};
    const other={...root,recordId:'right',mutationId:'root-right'};
    await manager.api.apply(root);
    await manager.api.apply(other);
    const child={...root,recordId:'leaf',mutationId:'create-leaf',desired:{...work,parent:'left',depth:2},
      references:{'wbs-left':0},parents:{left:1}};
    assert.equal((await manager.api.apply(child)).outcome,'write');
    assert.equal((await manager.api.apply(child,{uncertain:true})).outcome,'duplicate');
    const moved={...child,action:'patch',revision:1,mutationId:'move-leaf',base:child.desired,
      desired:{...child.desired,parent:'right'},references:{'wbs-left':0,'wbs-right':0},parents:{left:2,right:1}};
    assert.equal((await manager.api.apply(moved)).outcome,'write');
    const tombstone={...moved,action:'archive',revision:2,mutationId:'archive-leaf',base:moved.desired,
      references:{'wbs-right':0},parents:{right:2}};
    assert.equal((await manager.api.apply(tombstone)).outcome,'write');
    assert.equal((await manager.api.apply({...tombstone,action:'restore',epoch:1,revision:3,mutationId:'restore-leaf',
      parents:{right:3}})).outcome,'write');
    const parent=(await sdk.getDocFromServer(sdk.doc(manager.db,'sparkProjects',projectId,'governanceRecords','wbs-right'))).data();
    assert.equal(parent.data.activeChildCount,1);
    await assertFails(sdk.updateDoc(sdk.doc(manager.db,'sparkProjects',projectId,'governanceRecords','wbs-right'),{
      'data.activeChildCount':0,revision:parent.revision+1,updatedAt:sdk.serverTimestamp(),
      lastMutation:{...parent.lastMutation,id:'forge-count',action:'patch',references:{},baseRevision:parent.revision},
    }));
  });

  await t.test('discussion preferences are private and read markers use authoritative message time',async()=>{
    const commenter=actor('commenter'),viewer=actor('viewer');
    const message={...creation,actor:'commenter',recordKind:'message',recordId:'message',
      mutationId:'post-message',desired:{body:'Review the latest change',taskId:'',taskEpoch:0,
        mentions:['viewer'],actorUid:'commenter',parentMessageId:'',parentEpoch:0}};
    await assertFails(commenter.api.apply({...message,desired:{...message.desired,mentions:['stranger']}}));
    assert.equal((await commenter.api.apply(message)).outcome,'write');
    assert.equal((await commenter.api.apply(message,{uncertain:true})).outcome,'duplicate');
    const basis={watching:false,lastReadId:'',lastReadAt:null};
    const watch={kind:'governance-preference',projectId,actor:'viewer',revision:0,projectEpoch:0,
      mutationId:'watch-discussion',action:'watch',base:basis,desired:{...basis,watching:true}};
    assert.equal((await viewer.api.apply(watch)).outcome,'write');
    await assertFails(sdk.getDocFromServer(sdk.doc(commenter.db,'sparkProjects',projectId,'governancePreferences','viewer')));
    const posted=(await sdk.getDocFromServer(sdk.doc(viewer.db,'sparkProjects',projectId,'governanceRecords','message-message'))).data();
    const read={...watch,action:'read',revision:1,mutationId:'mark-discussion',base:watch.desired,
      desired:{...watch.desired,lastReadId:'message',lastReadAt:posted.createdAt}};
    await assertFails(viewer.api.apply({...read,desired:{...read.desired,lastReadAt:sdk.Timestamp.fromMillis(0)}}));
    assert.equal((await viewer.api.apply(read)).outcome,'write');
    assert.equal((await viewer.api.apply(read,{uncertain:true})).outcome,'duplicate');
  });

  await t.test('live Canvas governance links require the current same-project source generation',async()=>{
    const {createCanvasTransport}=require('../../src/cloud/spark/canvasTransport.cjs');
    const canvas=createCanvasTransport({db:manager.db,sdk,scope:{projectId:backend,uid:'manager',assertCurrent(){}}});
    const boardId='governance-board';
    const scope={projectId,boardId,projectEpoch:0,boardEpoch:0,actor:'manager'};
    await canvas.createBoard({...scope,mutationId:'create-governance-board',title:'Governance evidence'});
    const data={type:'linked',x:0,y:0,width:240,height:144,zIndex:1,color:'',locked:false,
      groupId:'',members:[],text:'Risk gate',sourceType:'risk',sourceId:'gate',sourceMode:'live',payload:'{}'};
    const create={...scope,kind:'canvas',mutationId:'create-risk-link',
      rows:[{id:'link',kind:'object',action:'create',revision:0,epoch:0,base:null,desired:data,references:{'risk-gate':2}}]};
    assert.equal((await canvas.apply(create)).outcome,'write');
    const target=sdk.doc(manager.db,'sparkProjects',projectId,'canvasBoards',boardId,'canvasRows','object-link');
    const original=(await sdk.getDocFromServer(target)).data();
    const x={...data,x:20};
    const mutation={...original.lastMutation,id:'move-linked',baseRevision:1,action:'patch'};
    const direct=references=>sdk.updateDoc(target,{data:x,revision:2,updatedAt:sdk.serverTimestamp(),
      lastMutation:{...mutation,references}});
    await assertFails(direct({}));
    await assertFails(direct({'risk-gate':0}));
    assert.equal((await canvas.apply({...create,mutationId:'move-linked',rows:[{...create.rows[0],revision:1,
      action:'patch',base:data,desired:x}]})).outcome,'write');
    const archiveAgain={...archive,actor:'manager',revision:4,epoch:2,mutationId:'archive-linked-risk'};
    await manager.api.apply(archiveAgain);
    await manager.api.apply({...archiveAgain,revision:5,epoch:3,action:'restore',mutationId:'restore-linked-risk'});
    const after=(await sdk.getDocFromServer(target)).data();
    await assertFails(sdk.updateDoc(target,{data:{...x,x:40},revision:3,updatedAt:sdk.serverTimestamp(),
      lastMutation:{...after.lastMutation,id:'stale-source',baseRevision:2}}));
    assert.equal((await sdk.getDocFromServer(target)).data().data.x,20);
  });

});
