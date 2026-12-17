// /tests/cloud/sprint-refs-notes.emulator.test.cjs
'use strict';
// Firebase emulator integration test for the 0.8.53 to 0.8.59 actions: a card in a sprint, the server-written sprint history, start and finish of a sprint,
// phase and release on a card (with the delete guard), deleting a comment, and the refused legacy pull. NOT RUN in the sandbox (no emulators there): run `npm run test:cloud` (or mtest.sh) in Termux.
// Still without an emulator test: createProject/deleteProject, workspace portfolios/programs, Canvas thread delete and nested groups (planner-tested only).
const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const H=require('../helpers/cloud-emulators.cjs'),S=require('../../src/cloud/schema.cjs'),m=require('../../src/domain/model.cjs'),agile=require('../../src/domain/agile.cjs'),{scenario}=require('../helpers/cloud-scenarios.cjs');
const enabled=process.env.MILVAYO_EMULATORS==='1',skip=!enabled?'Not run: use npm run test:cloud against Firebase emulators':false;
test('v4 sprint, phase and release, comment delete and legacy pull guard behave in the emulators',{skip,timeout:300000},async t=>{
 const env=await H.environment();t.after(()=>env.cleanup());
 const owner=await H.account('sprint-owner'),contributor=await H.account('sprint-contributor'),{workspace,id}=scenario({tasks:4}),published=await H.publish(owner,workspace,'sprint-v4'),scope={orgId:published.orgId,workspaceId:published.workspaceId};
 const call=(u,b)=>H.request(u,{...scope,...b}),op=()=>crypto.randomUUID();
 const records=async()=>{let rows;await env.withSecurityRulesDisabled(async c=>{rows=(await c.firestore().collection(`orgs/${scope.orgId}/workspaces/${scope.workspaceId}/records`).get()).docs.map(d=>d.data());});return rows;};
 const rec=async(kind,rid)=>(await records()).find(r=>r.kind===kind&&r.id===rid);
 await call(owner,{action:'workspaceControl',protocol:4});
 const pid=(await records()).find(r=>r.kind==='tasks'&&r.id===id(0)).projectId;
 const sprint=sid=>agile.normalizeSprint({id:sid,name:'Sprint '+sid,goal:'',start:'2026-01-05',end:'2026-01-16'});
 const makeSprint=async sid=>call(owner,{action:'createProjectRecord',projectId:pid,recordKind:'sprints',recordId:sid,order:1,data:sprint(sid),opId:op()});
 const patchTask=async(tid,set)=>call(owner,{action:'patch',projectId:pid,taskId:tid,baseRevision:(await rec('tasks',tid)).revision,set,opId:op()});

 await t.test('a card goes into a planned sprint; start writes the first history entry; a card change adds one; finish freezes the cards',async()=>{
  assert.equal((await makeSprint('emu-s1')).ok,true);
  assert.equal((await patchTask(id(0),{sprintId:'emu-s1'})).ok,true);assert.equal((await patchTask(id(1),{sprintId:'emu-s1'})).ok,true);
  const s=await rec('sprints','emu-s1');const started=await call(owner,{action:'startSprint',projectId:pid,recordId:'emu-s1',baseRevision:s.revision,opId:op()});assert.equal(started.ok,true);
  let now=await rec('sprints','emu-s1');assert.equal(now.data.state,'active');assert.deepEqual(now.data.history.map(e=>e.remaining+'/'+e.total),['2/2']);
  const done=await patchTask(id(0),{status:'Done'});assert.equal(done.ok,true,JSON.stringify(done));assert.ok(done.measured.documentWrites>=2,'the task and the sprint history');
  now=await rec('sprints','emu-s1');assert.deepEqual(now.data.history.map(e=>e.remaining+'/'+e.total),['2/2','1/2']);
  const fin=await call(owner,{action:'finishSprint',projectId:pid,recordId:'emu-s1',baseRevision:now.revision,opId:op()});assert.equal(fin.ok,true);assert.equal(fin.done,true);
  now=await rec('sprints','emu-s1');assert.equal(now.data.state,'completed');assert.deepEqual([...now.data.taskIds].sort(),[id(0),id(1)].sort());
  assert.equal((await rec('tasks',id(0))).data.sprintId||'','');
  {const live=(await records()).filter(x=>!x.deleted);assert.doesNotThrow(()=>S.validateRecords(live));}
 });
 await t.test('a missing sprint is refused; a sprint with cards cannot be deleted',async()=>{
  await assert.rejects(patchTask(id(2),{sprintId:'ghost'}),e=>/does not exist/.test(String(e.message)));
  assert.equal((await makeSprint('emu-s2')).ok,true);assert.equal((await patchTask(id(2),{sprintId:'emu-s2'})).ok,true);
  const s=await rec('sprints','emu-s2');
  await assert.rejects(call(owner,{action:'deleteProjectRecord',projectId:pid,recordKind:'sprints',recordId:'emu-s2',baseRevision:s.revision,opId:op()}),e=>/Move the tasks out/.test(String(e.message)));
  assert.equal((await patchTask(id(2),{sprintId:''})).ok,true);
  assert.equal((await call(owner,{action:'deleteProjectRecord',projectId:pid,recordKind:'sprints',recordId:'emu-s2',baseRevision:(await rec('sprints','emu-s2')).revision,opId:op()})).ok,true);
 });
 await t.test('phase and release on a card; delete waits for the cards',async()=>{
  const ph=m.LIST_ITEMS.phases({id:'emu-ph',name:'Build',stage:'Development'}),rl=m.LIST_ITEMS.releases({id:'emu-rl',name:'v1',status:'Planned'});
  assert.equal((await call(owner,{action:'createProjectRecord',projectId:pid,recordKind:'phases',recordId:'emu-ph',order:1,data:ph,opId:op()})).ok,true);
  assert.equal((await call(owner,{action:'createProjectRecord',projectId:pid,recordKind:'releases',recordId:'emu-rl',order:1,data:rl,opId:op()})).ok,true);
  await assert.rejects(patchTask(id(3),{phaseId:'ghost'}),e=>/does not exist/.test(String(e.message)));
  assert.equal((await patchTask(id(3),{phaseId:'emu-ph',releaseId:'emu-rl'})).ok,true);
  await assert.rejects(call(owner,{action:'deleteProjectRecord',projectId:pid,recordKind:'phases',recordId:'emu-ph',baseRevision:(await rec('phases','emu-ph')).revision,opId:op()}),e=>/Move the tasks out of this phase/.test(String(e.message)));
  assert.equal((await patchTask(id(3),{phaseId:'',releaseId:''})).ok,true);
  assert.equal((await call(owner,{action:'deleteProjectRecord',projectId:pid,recordKind:'phases',recordId:'emu-ph',baseRevision:(await rec('phases','emu-ph')).revision,opId:op()})).ok,true);
  assert.equal((await call(owner,{action:'deleteProjectRecord',projectId:pid,recordKind:'releases',recordId:'emu-rl',baseRevision:(await rec('releases','emu-rl')).revision,opId:op()})).ok,true);
 });
 await t.test('a comment is deleted by its author or a manager; a stranger to it cannot',async()=>{
  const invite=await call(owner,{action:'invite',uid:contributor.uid,grant:{workspaceRole:'contributor',projects:{}}});await call(contributor,{action:'accept',token:invite.token});
  const task=id(0);
  await call(owner,{action:'addComment',projectId:pid,taskId:task,commentId:'emu-c-owner',opId:op(),data:{id:'emu-c-owner',taskId:task,author:'Owner',body:'Hello',at:'x'}});
  await assert.rejects(call(contributor,{action:'deleteTaskNote',projectId:pid,recordKind:'comments',recordId:'emu-c-owner',baseRevision:(await rec('comments','emu-c-owner')).revision,opId:op()}),e=>/author or a manager/.test(String(e.message)));
  assert.equal((await call(owner,{action:'deleteTaskNote',projectId:pid,recordKind:'comments',recordId:'emu-c-owner',baseRevision:(await rec('comments','emu-c-owner')).revision,opId:op()})).ok,true);
 });
 await t.test('the old whole-workspace pull is refused on a protocol-4 workspace',async()=>{
  await assert.rejects(call(owner,{action:'pull',cursor:0,accessVersion:''}),e=>/Update the app/.test(String(e.message)));
 });
});
