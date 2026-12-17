// /src/cloud/server/patch.cjs
'use strict';
// Firebase v4.0 lean record patch. A routine edit of one task or one Canvas object writes exactly one document:
// no version, receipt, audit, workspace-sequence or summary write. Available only on workspaces whose protocol is 4.
const crypto=require('node:crypto');
const S=require('../schema.cjs'),IAM=require('../iam.cjs'),V=require('../taskMutation.cjs'),canvas=require('../../domain/canvas.cjs'),model=require('../../domain/model.cjs'),{LIMITS,createCascade,invalidate,newEdge,readEdges,shell}=require('./cascade.cjs');
// Mirrors of the canonical normalizers in operations.cjs (text trimming, valid calendar dates, whole-number limits); the equivalence tests compare them with canonical validation.
const txt=(v,n=240)=>typeof v==='string'?v.trim().slice(0,n):'';
const isDate=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const whole=(v,max)=>Number.isFinite(v)&&v>=0&&v<=max?Math.round(v*100)/100:0;
// Appended records are refused above these counts (their canonical array limits are 10,000 tasks, 20,000 comments, 10,000 time entries) so a cloud project can never become unloadable.
const CAPS=Object.freeze({tasks:9000,comments:19000,timeEntries:9500,'canvas.objects':1000,'canvas.connectors':2000,canvases:1000,'canvas.threads':1000});
// An operation ID is bound to the actor and the exact edit, so a reused ID can never acknowledge different content.
const fingerprint=(uid,b)=>crypto.createHash('sha256').update(S.stable({...(b.recordKind?{recordKind:b.recordKind,recordId:b.recordId}:{}),uid,action:b.action,projectId:b.projectId,boardId:b.boardId||'',id:b.taskId||b.objectId,set:b.set,dependsOn:b.dependsOn,objectIds:b.objectIds,bases:b.bases,data:b.data,order:b.order,commentId:b.commentId,entryId:b.entryId})).digest('hex').slice(0,32);
const ALLOWED=new Set([...V.PATCHABLE].filter(k=>k!=='updatedAt'));
// Canvas objects: geometry and layer only. Text, grouping, links and drawings keep the full legacy validation (board size and group rules span records).
const CANVAS_ALLOWED=new Set(['x','y','width','height','zIndex','text','color','locked','groupId','sourceLink']);
const CONNECTOR_ALLOWED=new Set(['label','style','arrow','color']);
// EXPERIMENT (default off): MILVAYO_PATCH_AUTH_MODE=snapshot reads membership, grant, workspace and seat documents outside the transaction so that
// shared documents are not locked by every edit. Authorization may then be a few milliseconds stale relative to a concurrent revoke; the default keeps every read transactional.
const authMode=()=>process.env.MILVAYO_PATCH_AUTH_MODE==='snapshot'?'snapshot':'transaction';
function patchHandlers({db,access,fail,stamp=Date.now}){
 // Stage timing for the concurrency investigation: wall time of the whole transaction, the duration of each attempt (more than one means a retry) and the authorization phase.
 const ms=t=>+(performance.now()-t).toFixed(1);
 const timedTx=(timings,fn)=>{const t0=performance.now();timings.attemptMs=[];return db.runTransaction(async tx=>{const s=performance.now();try{return await fn(tx);}finally{timings.attemptMs.push(ms(s));}}).then(r=>{timings.transactionMs=ms(t0);if(r&&r.measured)r.measured.timings=timings;if(r&&timings.bench&&process.env.MILVAYO_BENCH==='1')r.txTimings=timings;return r;});};
 const reject=(code,current)=>({ok:false,code,current});
 async function run(uid,b,spec){
  S.segment(b.projectId);S.segment(b.opId);
  if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<1)fail('Invalid base revision','invalid-argument');
  if(spec.move){if(!Number.isFinite(b.order)||b.order<0||b.order>100000)fail('Invalid position','invalid-argument');b={...b,set:{}};}
  else{
  if(!b.set||typeof b.set!=='object'||Array.isArray(b.set)||!Object.keys(b.set).length||Object.keys(b.set).length>20)fail('A patch needs 1–20 fields','invalid-argument');
  for(const k of Object.keys(b.set))if(!spec.allowed.has(k))fail(k==='updatedAt'?'updatedAt is set by the server':`Field is not patchable: ${k}`,'invalid-argument');}
  const key=spec.key(b),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const reads={authorization:3,subscription:0,record:0,configuration:0,dependencies:0},reader=authMode()==='snapshot'?{get:r=>r.get()}:tx,accessStart=performance.now();
   const a=await access(reader,uid,b.orgId,b.workspaceId);timings.accessMs=ms(accessStart);
   if(a.member?.active!==true||a.meta?.state!=='active')fail('Workspace access is unavailable');
   if(!IAM.can(a.member,a.grant,b.projectId,spec.permission||'edit'))fail('Action is outside the scoped grant');
   if(a.meta.protocol!==4)fail('This workspace does not accept field patches','failed-precondition');
   if(a.meta.writeFreeze===true)fail('Writes are temporarily paused for this workspace','failed-precondition');
   const ref=a.ws.collection('records').doc(key),[sub,snap]=await Promise.all([reader.get(a.org.collection('subscription').doc('current')),tx.get(ref)]);reads.subscription=1;reads.record=1;
   if(!sub.data()?.seats?.includes(uid))fail('A licensed seat is required for project editing');
   if(!snap.exists)fail('Record is unavailable','failed-precondition');
   const old=snap.data();if(!spec.owns(old,b))fail('Record is unavailable','failed-precondition');
   const measured=()=>IAM.administer(a.member)?{documentReads:Object.values(reads).reduce((x,y)=>x+y,0),documentWrites:0,documentDeletes:0,readBreakdown:reads,validationClass:'patch',transactionAttempts:attempts}:undefined;
   if(old.deleted)return {...reject('deleted',old),measured:measured()};
   // Retry safety without receipts: the last accepted operation is remembered on the record itself.
   const hash=fingerprint(uid,b);
   if(old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,revision:old.revision,record:old,measured:measured()};}
   const applied=spec.move?old.order===b.order:Object.entries(b.set).every(([k,v])=>v===null&&(spec.clearable||[]).includes(k)?!Object.hasOwn(old.data,k):S.equal(old.data[k],v));
   if(old.revision!==b.baseRevision)return applied?{ok:true,alreadyApplied:true,revision:old.revision,record:old,measured:measured()}:{...reject('conflict',old),measured:measured()};
   const now=stamp(),moved=spec.move?{order:b.order}:{},data={...old.data,...b.set,...(spec.stampData?{updatedAt:new Date(now).toISOString()}:{})},next={...old,data};
   for(const k of spec.clearable||[])if(b.set&&b.set[k]===null)delete data[k];
   await spec.validate({tx,a,b,old,next,reads});
   const side=spec.sideRecords?await spec.sideRecords({tx,a,b,old,next,reads,now}):[];
   const record={...old,data,...moved,revision:old.revision+1,updatedAt:now,updatedBy:uid,lastOpId:b.opId,lastOpHash:hash};
   tx.update(ref,{data,...moved,revision:record.revision,updatedAt:now,updatedBy:uid,lastOpId:b.opId,lastOpHash:hash});
   const sides=side.map(({record:r,update})=>{const n={...r,...update,revision:r.revision+1,updatedAt:now,updatedBy:uid};tx.update(a.ws.collection('records').doc(r.key),{...update,revision:n.revision,updatedAt:now,updatedBy:uid});return n;});
   const m=measured();if(m)m.documentWrites=1+sides.length;
   return {ok:true,revision:record.revision,record,...(sides.length?{changed:[record,...sides]}:{}),measured:m?{...m,authMode:authMode()}:undefined};
  });
 }
 // 0.8.51: a card may sit on any live board and in any column that board has (a board without stored columns has the four built-in ones, named like the app names them: <board>-lane-<n>). The built-in main board with no column needs no read.
 const placeCheck=async({tx,col,projectId,data,reads})=>{
  const bid=data.boardId||model.boards.DEFAULT_BOARD_ID;if(bid===model.boards.DEFAULT_BOARD_ID&&!data.listId)return;
  const snap=await tx.get(col.doc(S.keyOf('boards',projectId,bid)));reads.record=(reads.record||0)+1;const rec=snap.exists?snap.data():null;
  if(!rec||rec.deleted)fail('The board for this card does not exist','failed-precondition');
  if(data.listId){const lists=Array.isArray(rec.data.lists)&&rec.data.lists.length?rec.data.lists.map(l=>l.id):model.STATUSES.map((_,i)=>`${bid}-lane-${i}`);if(!lists.includes(data.listId))fail('The column for this card does not exist on that board','failed-precondition');}
 };
 // 0.8.53: a card may be put in a PLANNED sprint of its project, or taken out of one. An active sprint keeps a progress history that every such change would have to extend, and a completed sprint is frozen, so those stay
 // on the device ("not shared yet"): the server refuses a move into, or out of, a sprint that is not planned.
 const sprintCheck=async({tx,col,projectId,from,to,reads})=>{
  if(from===to)return;
  for(const [id,into] of [[to,true],[from,false]]){
   if(!id)continue;const snap=await tx.get(col.doc(S.keyOf('sprints',projectId,id)));reads.record=(reads.record||0)+1;const rec=snap.exists?snap.data():null;
   if(!rec||rec.deleted){if(into)fail('The sprint for this card does not exist','failed-precondition');continue;}
   if(rec.data.state==='completed'||rec.finishing)fail(rec.finishing?'This sprint is being finished':'A finished sprint is closed','failed-precondition');
  }
 };
 // 0.8.54: the burndown history of the ACTIVE sprint is written here, never by a device (one writer, so two people changing cards at once cannot clash or invent numbers). One entry {at,remaining,total} is added when the card
 // counts change, exactly like agile.snapshot does in the app. `change` = {id, status} for a card that is (now) in the sprint, or {id} for one that left it.
 // shortcut: counts at most 500 cards (101 would be enough for the delete check, here the whole sprint is read); a bigger active sprint refuses the card change ("use the full editor"). Other server paths that change a card of the active sprint (cascades, restore) add no entry; the next card edit does.
 const SPRINT_SCAN=500,MAX_HISTORY=500;
 const sprintHistory=async({tx,col,projectId,sprintId,change,reads,now})=>{
  if(!sprintId)return null;
  const snap=await tx.get(col.doc(S.keyOf('sprints',projectId,sprintId)));reads.record=(reads.record||0)+1;const rec=snap.exists?snap.data():null;
  if(!rec||rec.deleted||rec.data.state!=='active'||rec.finishing)return null;
  const q=await tx.get(col.where('projectId','==',projectId).where('data.sprintId','==',sprintId).limit(SPRINT_SCAN+1));reads.queries=(reads.queries||0)+Math.max(1,q.docs.length);
  if(q.docs.length>SPRINT_SCAN)fail('This sprint has too many cards to track its progress; use the full editor','failed-precondition');
  const cards=q.docs.map(x=>x.data()).filter(r=>r.kind==='tasks'&&!r.deleted&&r.id!==change.id).map(r=>r.data.status);if(change.status!==undefined)cards.push(change.status);
  const total=cards.length,remaining=cards.filter(x=>x!=='Done').length,last=(rec.data.history||[]).at(-1);
  if(last&&last.remaining===remaining&&last.total===total)return null;
  return {record:rec,update:{data:{...rec.data,history:[...(rec.data.history||[]),{at:new Date(now).toISOString(),remaining,total}].slice(-MAX_HISTORY)}}};
 };
 // The sprints a card change touches: the one it leaves and the one it joins (or the same one, when only its status changed).
 const sprintsTouched=async({tx,col,projectId,id,status,from,to,reads,now})=>{
  const out=[];for(const sid of new Set([from,to].filter(Boolean))){const u=await sprintHistory({tx,col,projectId,sprintId:sid,change:sid===to?{id,status}:{id},reads,now});if(u)out.push(u);}return out;
 };
 // 0.8.58: the phase and the release a card names must be live records of its project (an empty value is fine). Deleting a phase or a release is refused while a card still names it (see taskRef below).
 const refCheck=async({tx,col,projectId,data,old,reads})=>{
  for(const [field,kind,label] of [['phaseId','phases','phase'],['releaseId','releases','release']]){
   const id=data[field]||'';if(!id||(old&&(old.data[field]||'')===id))continue;
   const snap=await tx.get(col.doc(S.keyOf(kind,projectId,id)));reads.record=(reads.record||0)+1;const rec=snap.exists?snap.data():null;
   if(!rec||rec.deleted)fail(`The ${label} for this card does not exist`,'failed-precondition');
  }
 };
 const taskSpec={allowed:ALLOWED,stampData:true,key:b=>S.keyOf('tasks',b.projectId,S.segment(b.taskId)),owns:(old,b)=>old.kind==='tasks'&&old.projectId===b.projectId&&old.id===b.taskId,
  async validate({tx,a,b,old,next,reads}){
   const data=next.data;let project;
   if(V.needsConfiguration(old,next)){const p=await tx.get(a.ws.collection('records').doc(S.keyOf('projects',b.projectId,b.projectId)));reads.configuration=1;project=p.data();}
   V.validatePatch(old,next,project);
   await refCheck({tx,col:a.ws.collection('records'),projectId:b.projectId,data,old,reads});
   if(old.data.sprintId!==data.sprintId)await sprintCheck({tx,col:a.ws.collection('records'),projectId:b.projectId,from:old.data.sprintId||'',to:data.sprintId||'',reads});
   if(old.data.boardId!==data.boardId||old.data.listId!==data.listId)await placeCheck({tx,col:a.ws.collection('records'),projectId:b.projectId,data,reads});
   if(old.data.status!==data.status&&data.status==='Done'&&data.dependsOn.length){
    const deps=await Promise.all(data.dependsOn.map(id=>tx.get(a.ws.collection('records').doc(S.keyOf('tasks',b.projectId,id)))));reads.dependencies=deps.length;
    const status=new Map(deps.filter(d=>d.exists&&!d.data().deleted).map(d=>[d.data().id,d.data().data.status]));V.validateDone(old,next,id=>status.get(id));
   }
  },
  // 0.8.54: a changed status or sprint of a card adds an entry to the history of the active sprint it is (or was) in.
  async sideRecords({tx,a,b,old,next,reads,now}){
   const o=old.data,n=next.data;if(o.status===n.status&&(o.sprintId||'')===(n.sprintId||''))return [];
   return sprintsTouched({tx,col:a.ws.collection('records'),projectId:b.projectId,id:old.id,status:n.status,from:o.sprintId||'',to:n.sprintId||'',reads,now});
  }};
 // The frame an object joins: live, same board, really a frame, itself ungrouped.
 const frameOf=async(tx,a,obj,frameId,reads,fail)=>{
  if(frameId===obj.id)fail('An object cannot be its own frame','invalid-argument');
  const snap=await tx.get(a.ws.collection('records').doc(S.keyOf('canvas.objects',obj.projectId,S.segment(frameId),obj.boardId)));reads.record++;const f=snap.exists?snap.data():null;
  if(!f||f.deleted||f.kind!=='canvas.objects'||f.data.type!=='frame')fail('The group frame is unavailable','failed-precondition');
  if(f.data.groupId)fail('Nested groups need the full editor','failed-precondition');
  if(f.data.locked)fail('Unlock the object before editing','failed-precondition');
  return f;
 };
 const canvasSpec={allowed:CANVAS_ALLOWED,stampData:false,key:b=>S.keyOf('canvas.objects',b.projectId,S.segment(b.objectId),S.segment(b.boardId)),owns:(old,b)=>old.kind==='canvas.objects'&&old.projectId===b.projectId&&old.id===b.objectId&&old.boardId===b.boardId,
  // Same rule as the canonical board: a locked object can only be unlocked (or locked again) until the lock is lifted.
  async validate({tx,a,old,next,reads}){const changed=[...new Set([...Object.keys(old.data),...Object.keys(next.data)])].filter(k=>!S.equal(old.data[k],next.data[k]));if(old.data.locked===true&&changed.some(k=>k!=='locked'))fail('Unlock the object before editing','failed-precondition');
   let clean;try{clean=canvas.normalizeObject(next.data,old.boardId,old.projectId);}catch{throw Error('Canvas change violates the canonical object schema');}
   if(!S.equal(clean,next.data))throw Error('Canvas change violates the canonical object schema');
   // 0.8.43: joining a group. The frame must be a live frame of the same board that is not itself inside a group (a frame inside a group cannot hold members, as in the app), the object must be free and not a frame, and a locked frame cannot take members.
   if(changed.includes('groupId')&&next.data.groupId){
    if(old.data.groupId)fail('Ungroup first; moving between groups needs the full editor','failed-precondition');
    // 0.8.57: an EMPTY frame may join another frame (the app's own rule: a frame that already holds members cannot be grouped, and a frame that is inside a group cannot hold members, so nesting is at most two levels).
    // shortcut: looks for one live member; indexed on (projectId, data.groupId).
    if(next.data.type==='frame'){const kids=await tx.get(a.ws.collection('records').where('projectId','==',old.projectId).where('data.groupId','==',old.id).limit(5));reads.queries=(reads.queries||0)+Math.max(1,kids.docs.length);if(kids.docs.some(x=>{const r=x.data();return r.kind==='canvas.objects'&&!r.deleted&&r.boardId===old.boardId;}))fail('Ungroup existing groups first; nested grouping is unavailable','failed-precondition');}
    await frameOf(tx,a,old,next.data.groupId,reads,fail);
   }}};
 // A connector edit (label, line style, arrow, colour). Validated through a two-object board so the canonical connector rules apply.
 const connectorKey=b=>S.keyOf('canvas.connectors',b.projectId,S.segment(b.connectorId),S.segment(b.boardId));
 const connectorSpec={allowed:CONNECTOR_ALLOWED,stampData:false,key:connectorKey,owns:(old,b)=>old.kind==='canvas.connectors'&&old.projectId===b.projectId&&old.id===b.connectorId&&old.boardId===b.boardId,
  async validate({old,next}){const end=id=>canvas.normalizeObject(canvas.createObject({id,boardId:old.boardId,x:0,y:0,now:'2026-01-01T00:00:00.000Z',zIndex:0}),old.boardId,old.projectId);
   let clean;try{clean=canvas.normalizeBoard({...canvas.createBoard({id:old.boardId,projectId:old.projectId,title:'x',now:'2026-01-01T00:00:00.000Z'}),objects:[end(next.data.from),end(next.data.to)],connectors:[next.data],threads:[]},old.projectId).connectors[0];}catch{throw Error('Canvas change violates the canonical connector schema');}
   // The canonical connector has no `color` key when the colour is empty: clearing it removes the key.
   if(next.data.color==='')delete next.data.color,delete clean.color;
   if(!S.equal(clean,next.data))throw Error('Canvas change violates the canonical connector schema');}};
 // 0.8.41: rename or archive a Canvas board (owner approved 2026-11-23). Only the title and the archive time; the board's counter, update time and viewport stay local bookkeeping and the objects are untouched.
 const BOARD_ALLOWED=new Set(['title','archivedAt']);
 const boardSpec={allowed:BOARD_ALLOWED,stampData:false,key:b=>S.keyOf('canvases',b.projectId,S.segment(b.boardId)),owns:(old,b)=>old.kind==='canvases'&&old.projectId===b.projectId&&old.id===b.boardId,
  async validate({old,next}){let clean;try{clean=canvas.normalizeBoard({...next.data,objects:[],connectors:[],threads:[]},old.projectId);}catch{throw Error('Canvas change violates the canonical board schema');}
   if(typeof next.data.title!=='string'||!next.data.title.trim()||clean.title!==next.data.title||!S.equal(clean.archivedAt??null,next.data.archivedAt??null))throw Error('Canvas change violates the canonical board schema');}};
 const moveSpec={...taskSpec,move:true,stampData:false,validate:async()=>{}};
 const patch=(uid,b)=>run(uid,b,taskSpec),moveTask=(uid,b)=>run(uid,b,moveSpec),patchCanvas=(uid,b)=>run(uid,b,canvasSpec),patchCanvasBoard=(uid,b)=>run(uid,b,boardSpec),patchCanvasConnector=(uid,b)=>run(uid,b,connectorSpec);
 // Shared guards for cascading edits: authorization, protocol, freeze, seat, idempotency and the revision check.
 async function preflight(tx,uid,b,permission,key,timings={bench:b.bench===true}){
  const reads={authorization:3,subscription:0,record:0,configuration:0,dependencies:0,queries:0,releases:0,links:0},reader=authMode()==='snapshot'?{get:r=>r.get()}:tx;
  const accessStart=performance.now(),a=await access(reader,uid,b.orgId,b.workspaceId);timings.accessMs=ms(accessStart);
  if(a.member?.active!==true||a.meta?.state!=='active')fail('Workspace access is unavailable');
  if(!IAM.can(a.member,a.grant,b.projectId,permission))fail('Action is outside the scoped grant');
  if(a.meta.protocol!==4)fail('This workspace does not accept field patches','failed-precondition');
  if(a.meta.writeFreeze===true)fail('Writes are temporarily paused for this workspace','failed-precondition');
  const ref=a.ws.collection('records').doc(key),[sub,snap]=await Promise.all([reader.get(a.org.collection('subscription').doc('current')),tx.get(ref)]);reads.subscription=1;reads.record=1;
  if(!sub.data()?.seats?.includes(uid))fail('A licensed seat is required for project editing');
  const total=()=>Object.values(reads).reduce((x,y)=>x+y,0),admin=IAM.administer(a.member);
  return {a,reads,ref,snap,admin,total,reader};
 }
 const cascadeBase=b=>{S.segment(b.projectId);S.segment(b.taskId);S.segment(b.opId);if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<1)fail('Invalid base revision','invalid-argument');};
 const iso=now=>new Date(now).toISOString();
 const taskOwns=(old,b)=>old.kind==='tasks'&&old.projectId===b.projectId&&old.id===b.taskId;
 // Applies every record update in one transaction. Reads are finished before the first write; each record gains one revision.
 function commitAll(tx,ctx,uid,now,main,others){
  const all=[main,...others];if(all.length>LIMITS.changedRecords)fail('This change touches too many records for a field patch; use the full editor','failed-precondition');
  const col=ctx.a.ws.collection('records'),records=[];
  for(const {record,update} of all){const next={...record,...update,revision:record.revision+1,updatedAt:now,updatedBy:uid};if(record.revision===0)tx.set(col.doc(record.key),next);else tx.update(col.doc(record.key),{...update,revision:next.revision,updatedAt:now,updatedBy:uid});records.push(next);}
  return records;
 }
 // Edge records: tombstone a live edge, or create (or revive) a default edge. Both are exactly one write.
 const tombstoneEdge=(e,now)=>e.record&&!e.record.deleted?{record:e.record,update:{deleted:true,deletedAt:now}}:null;
 const addEdge=(e,projectId)=>e.record&&!e.record.deleted?null:{record:e.record||newEdge(projectId,e.pred,e.succ),update:{deleted:false,deletedAt:null,data:{predecessorId:e.pred,successorId:e.succ,type:'FS',lagDays:0}}};
 async function deleteTask(uid,b){
  cascadeBase(b);const key=S.keyOf('tasks',b.projectId,b.taskId),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'delete',key,timings),{a,reads,snap}=ctx;
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'delete',transactionAttempts:attempts}:undefined;
   if(!snap.exists)fail('Record is unavailable','failed-precondition');const old=snap.data();if(!taskOwns(old,b))fail('Record is unavailable','failed-precondition');
   if(old.deleted)return {ok:true,alreadyApplied:true,revision:old.revision,deleted:true,changed:[],measured:measured()};
   const hash=fingerprint(uid,b);
   if(old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,revision:old.revision,deleted:true,changed:[],measured:measured()};}
   if(old.revision!==b.baseRevision)return {ok:false,code:'conflict',current:old,measured:measured()};
   const now=stamp(),id=b.taskId,c=createCascade({tx,a,projectId:b.projectId,fail,reads}),col=a.ws.collection('records');
   const [dependents,children,linked]=await Promise.all([c.dependents(id),c.children(id),c.linked(id)]);
   const originals=new Map([...dependents,...children].map(r=>[r.id,r])),edited=new Map();
   for(const r of originals.values())if(r.id!==id)edited.set(r.id,{...r,data:{...r.data,parentId:r.data.parentId===id?'':r.data.parentId,dependsOn:r.data.dependsOn.filter(d=>d!==id),verified:false,merged:false,updatedAt:iso(now)}});
   const {changed,releases}=await invalidate(c,edited,old.data.releaseId?[old.data.releaseId]:[],now,new Set([id]));
   const edges=await readEdges(c,tx,col,reads,b.projectId,[...old.data.dependsOn.map(p=>[p,id]),...dependents.map(d=>[id,d.id])]);
   const others=[];
   if(old.data.sprintId)others.push(...await sprintsTouched({tx,col,projectId:b.projectId,id,status:undefined,from:old.data.sprintId,to:'',reads,now}));
   for(const r of edited.values())others.push({record:originals.get(r.id),update:{data:r.data}});
   for(const r of changed.values())others.push({record:r,update:{data:r.data}});
   for(const r of releases)others.push({record:r,update:{data:r.data}});
   for(const r of linked)others.push({record:r,update:{deleted:true,deletedAt:now}});
   for(const e of edges){const t=tombstoneEdge(e,now);if(t)others.push(t);}
   const records=commitAll(tx,ctx,uid,now,{record:old,update:{deleted:true,deletedAt:now,lastOpId:b.opId,lastOpHash:hash}},others);
   return {ok:true,revision:records[0].revision,deleted:true,changed:records,measured:measured(records.length)};
  });
 }
 // 0.8.40: bring a DELETED task back (owner approved 2026-11-23). Needs the same permission level as restoring (manager). The task returns on its own: its own fields come back
 // (from the snapshot the device sends, otherwise from the cloud's kept copy), but nothing that points at OTHER records is brought back: no parent, no dependencies, and no board list,
 // sprint, phase or release. Other tasks that were changed when it was deleted stay as they are. The deleted copy's revision is checked, so a task restored by someone else is not overwritten.
 async function restoreTask(uid,b){
  cascadeBase(b);const key=S.keyOf('tasks',b.projectId,b.taskId),timings={bench:b.bench===true};let attempts=0;
  if(b.data!==undefined&&(!b.data||typeof b.data!=='object'||Array.isArray(b.data)||b.data.id!==b.taskId))fail('The snapshot must be the task with this ID','invalid-argument');
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'restore',key,timings),{a,reads,snap}=ctx;
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'restore',transactionAttempts:attempts}:undefined;
   if(!snap.exists)fail('Record is unavailable','failed-precondition');const old=snap.data();if(!taskOwns(old,b))fail('Record is unavailable','failed-precondition');
   const hash=fingerprint(uid,b);
   if(old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,revision:old.revision,record:old,changed:[],measured:measured()};}
   if(!old.deleted)return {ok:true,alreadyApplied:true,revision:old.revision,record:old,changed:[],measured:measured()};
   if(old.revision!==b.baseRevision)return {ok:false,code:'conflict',current:old,measured:measured()};
   const now=stamp(),col=a.ws.collection('records'),source=b.data||old.data;
   const data={...S.clone(source),parentId:'',dependsOn:[],verified:false,merged:false,boardId:'board-default',listId:'',sprintId:'',phaseId:'',releaseId:'',updatedAt:iso(now)};
   if(!S.equal(model.defaultTask(data),data))fail('Cloud change violates the canonical task schema','invalid-argument');
   const project=(await tx.get(col.doc(S.keyOf('projects',b.projectId,b.projectId)))).data();reads.configuration=1;if(!project||project.deleted)fail(project?'This project was deleted':'Task configuration is unavailable','failed-precondition');
   model.taskSchema.validateTask(project.data,data);
   const records=commitAll(tx,ctx,uid,now,{record:old,update:{deleted:false,deletedAt:null,data,lastOpId:b.opId,lastOpHash:hash}},[]);
   return {ok:true,revision:records[0].revision,record:records[0],changed:records,restored:true,measured:measured(records.length)};
  });
 }
 async function patchDependencies(uid,b){
  cascadeBase(b);if(!Array.isArray(b.dependsOn)||b.dependsOn.length>200)fail('dependsOn must be a list of at most 200 task IDs','invalid-argument');
  const list=[...new Set(b.dependsOn.map(id=>S.segment(id)))],key=S.keyOf('tasks',b.projectId,b.taskId),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'edit',key,timings),{a,reads,snap}=ctx;
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'dependencies',transactionAttempts:attempts}:undefined;
   if(!snap.exists)fail('Record is unavailable','failed-precondition');const old=snap.data();if(!taskOwns(old,b))fail('Record is unavailable','failed-precondition');
   if(old.deleted)return {ok:false,code:'deleted',current:old,measured:measured()};
   const hash=fingerprint(uid,b);
   if(old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,revision:old.revision,record:old,changed:[],measured:measured()};}
   const same=old.data.dependsOn.length===list.length&&old.data.dependsOn.every(d=>list.includes(d));
   if(old.revision!==b.baseRevision)return same?{ok:true,alreadyApplied:true,revision:old.revision,record:old,changed:[],measured:measured()}:{ok:false,code:'conflict',current:old,measured:measured()};
   if(same)return {ok:true,alreadyApplied:true,revision:old.revision,record:old,changed:[],measured:measured()};
   const now=stamp(),id=b.taskId,added=list.filter(d=>!old.data.dependsOn.includes(d)),removed=old.data.dependsOn.filter(d=>!list.includes(d)),c=createCascade({tx,a,projectId:b.projectId,fail,reads}),col=a.ws.collection('records');
   if(list.includes(id))fail('Task cannot depend on itself','invalid-argument');
   for(const pred of added)if(!(await c.get('tasks',pred)))fail('Missing dependency '+pred,'invalid-argument');
   await c.assertNoCycle(id,added);
   const data={...old.data,dependsOn:list,verified:false,merged:false,updatedAt:iso(now)};if(!S.equal(model.defaultTask(data),data))fail('Cloud change violates the canonical task schema','invalid-argument');
   const {changed,releases}=await invalidate(c,new Map([[id,{...old,data}]]),[],now);
   const edges=await readEdges(c,tx,col,reads,b.projectId,[...removed.map(p=>[p,id]),...added.map(p=>[p,id])]),others=[];
   for(const r of changed.values())others.push({record:r,update:{data:r.data}});for(const r of releases)others.push({record:r,update:{data:r.data}});
   for(const e of edges){const op=removed.includes(e.pred)?tombstoneEdge(e,now):addEdge(e,b.projectId);if(op)others.push(op);}
   const records=commitAll(tx,ctx,uid,now,{record:old,update:{data,lastOpId:b.opId,lastOpHash:hash}},others);
   return {ok:true,revision:records[0].revision,record:records[0],changed:records,measured:measured(records.length)};
  });
 }
 // Create handlers: exactly one new document (plus one per dependency link for a task). The record count is checked with an aggregation query (1 read per 1,000 rows).
 const createBase=b=>{S.segment(b.projectId);S.segment(b.opId);};
 // Governance kinds count deleted markers too, so their ceiling is four times the real limit (the real limit is checked on live rows inside the create).
 const capOf=kind=>CAPS[kind]||(PROJECT_KINDS[kind]&&PROJECT_KINDS[kind].cap*4);
 async function createRecord(uid,b,spec){
  createBase(b);const {id,boardId='',order=0}=spec.identify(b),key=S.keyOf(spec.kind,b.projectId,id,boardId),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,spec.permission,key,timings),{a,reads,snap}=ctx,col=a.ws.collection('records');reads.aggregation=0;
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'create-'+spec.kind,transactionAttempts:attempts}:undefined;
   const hash=fingerprint(uid,{...b,id});
   if(snap.exists){const old=snap.data();if(old.lastOpId===b.opId&&old.lastOpHash===hash)return {ok:true,duplicate:true,revision:old.revision,record:old,changed:[],measured:measured()};fail('Record already exists','already-exists');}
   const now=stamp(),c=createCascade({tx,a,projectId:b.projectId,fail,reads});
   let kindQuery=col.where('projectId','==',b.projectId).where('kind','==',spec.kind);if(spec.boardScoped)kindQuery=kindQuery.where('boardId','==',b.boardId);let rows;
   try{rows=(await kindQuery.count().get()).data().count;reads.aggregation=Math.max(1,Math.ceil(rows/1000));}
   catch{// Aggregation queries are missing from some emulator builds: fall back to a bounded key-only query (billed per row, but only reached where aggregation is unavailable).
    const snap=await kindQuery.select().limit(capOf(spec.kind)+1).get();rows=snap.size;reads.aggregation=Math.max(1,snap.size);reads.aggregationFallback=1;}
   if(rows>=capOf(spec.kind))fail(spec.boardScoped?'This Canvas is too large for a field patch; use the full editor':'This project is too large for a field patch; use the full editor','failed-precondition');
   const out=await spec.prepare({tx,a,b,c,col,reads,now,uid,id,fail,rows});
   const records=commitAll(tx,ctx,uid,now,{record:shell(spec.kind,b.projectId,id,order,boardId),update:{deleted:false,data:out.data,lastOpId:b.opId,lastOpHash:hash}},out.others||[]);
   return {ok:true,revision:1,record:records[0],changed:records,measured:measured(records.length)};
  });
 }
 const taskCreate={kind:'tasks',permission:'create',identify:b=>({id:S.segment(b.taskId),order:Number.isSafeInteger(b.order)&&b.order>=0&&b.order<=100000?b.order:100000}),
  async prepare({tx,a,b,c,col,reads,now,fail,id}){
   if(!b.data||typeof b.data!=='object'||Array.isArray(b.data)||b.data.id!==id)fail('The task must carry its own ID','invalid-argument');
   const data={...b.data,updatedAt:iso(now)};
   if(!S.equal(model.defaultTask(data),data))fail('Cloud change violates the canonical task schema','invalid-argument');
   if(data.verified||data.merged)fail('A new task cannot be verified or merged','invalid-argument');
   await refCheck({tx,col,projectId:b.projectId,data,reads});
   await sprintCheck({tx,col,projectId:b.projectId,from:'',to:data.sprintId||'',reads});
   await placeCheck({tx,col,projectId:b.projectId,data,reads});
   const project=(await tx.get(col.doc(S.keyOf('projects',b.projectId,b.projectId)))).data();reads.configuration=1;if(!project||project.deleted)fail(project?'This project was deleted':'Task configuration is unavailable','failed-precondition');
   model.taskSchema.validateTask(project.data,data);
   if(data.parentId){let key=data.parentId,depth=0;while(key){if(++depth>40)fail('Task hierarchy exceeds 40 levels','invalid-argument');const p=await c.get('tasks',key);if(!p)fail('Missing parent: '+key,'invalid-argument');key=p.data.parentId;}}
   const preds=[...new Set(data.dependsOn)],statuses=new Map();
   if(preds.length!==data.dependsOn.length)fail('Duplicate dependency','invalid-argument');
   for(const pred of preds){const t=await c.get('tasks',pred);if(!t)fail('Missing dependency '+pred,'invalid-argument');statuses.set(pred,t.data.status);}
   V.validateDone({data:{status:'Backlog'}},{data},id=>statuses.get(id));
   const edges=await readEdges(c,tx,col,reads,b.projectId,preds.map(p=>[p,id])),others=[];
   for(const e of edges){const op=addEdge(e,b.projectId);if(op)others.push(op);}
   if(data.sprintId)others.push(...await sprintsTouched({tx,col,projectId:b.projectId,id,status:data.status,from:'',to:data.sprintId,reads,now}));
   return {data,others};
  }};
 const commentCreate={kind:'comments',permission:'comment',identify:b=>({id:S.segment(b.commentId)}),
  async prepare({a,b,c,now,fail,id}){
   const d=b.data;if(!d||typeof d!=='object'||Array.isArray(d)||d.id!==id||d.taskId!==b.taskId)fail('The comment must carry its own ID and task','invalid-argument');
   const data={...d,at:iso(now)},clean={id:txt(data.id,120),taskId:txt(data.taskId,120),author:txt(data.author,120)||'Local operator',body:txt(data.body,4000),at:data.at};
   if(!S.equal(clean,data)||!clean.id||!clean.taskId||!clean.body)fail('Cloud change violates the canonical comment schema','invalid-argument');
   if(!(await c.get('tasks',b.taskId)))fail('Comment task is unavailable','failed-precondition');
   return {data};
  }};
 const timeCreate={kind:'timeEntries',permission:'create',identify:b=>({id:S.segment(b.entryId)}),
  async prepare({b,c,fail,id}){
   const d=b.data;if(!d||typeof d!=='object'||Array.isArray(d)||d.id!==id||d.taskId!==b.taskId)fail('The time entry must carry its own ID and task','invalid-argument');
   const clean={id:txt(d.id,120),taskId:txt(d.taskId,120),owner:txt(d.owner,120),date:d.date,hours:whole(d.hours,24),rateAtEntry:Number.isFinite(d.rateAtEntry)&&d.rateAtEntry>=0&&d.rateAtEntry<=100000?d.rateAtEntry:null,note:txt(d.note,1000)};
   if(!isDate(d.date)||clean.hours<=0||!S.equal(clean,d))fail('Cloud change violates the canonical time entry schema','invalid-argument');
   if(!(await c.get('tasks',b.taskId)))fail('Time entry task is unavailable','failed-precondition');
   return {data:d};
  }};
 const createTask=(uid,b)=>createRecord(uid,b,taskCreate),addComment=(uid,b)=>createRecord(uid,b,commentCreate),logTime=(uid,b)=>createRecord(uid,b,timeCreate);
 // Canvas creates: one new object or connector (one write). The board must exist and be live; the object count per board is capped like the canonical board (1,000 objects, 2,000 connectors).
 // Objects that need the full editor (linked sources, group membership) are refused; a connector's two ends must be live objects of the same board.
 const boardOf=async(tx,col,b,reads,fail)=>{const snap=await tx.get(col.doc(S.keyOf('canvases',b.projectId,S.segment(b.boardId))));reads.board=1;const rec=snap.exists?snap.data():null;if(!rec||rec.deleted||rec.kind!=='canvases'||rec.projectId!==b.projectId)fail('Canvas is unavailable','failed-precondition');return rec;};
 const canvasObjectCreate={kind:'canvas.objects',permission:'edit',boardScoped:true,identify:b=>({id:S.segment(b.objectId),boardId:S.segment(b.boardId),order:Number.isSafeInteger(b.order)&&b.order>=0&&b.order<=100000?b.order:100000}),
  async prepare({tx,a,b,col,reads,fail,id}){
   const d=b.data;if(!d||typeof d!=='object'||Array.isArray(d)||d.id!==id||d.boardId!==b.boardId)fail('The Canvas object must carry its own ID and board','invalid-argument');
   await boardOf(tx,col,b,reads,fail);
   // 0.8.43: a linked object (live link or snapshot of a source in this project) and an object created inside a frame are allowed; both pass the canonical object schema below.
   if(d.groupId){await frameOf(tx,{ws:a.ws},{id:d.id,projectId:b.projectId,boardId:b.boardId},d.groupId,reads,fail);}
   let clean;try{clean=canvas.normalizeObject(d,b.boardId,b.projectId);}catch{fail('Canvas change violates the canonical object schema','invalid-argument');}
   if(!S.equal(clean,d))fail('Canvas change violates the canonical object schema','invalid-argument');
   return {data:d};
  }};
 const canvasConnectorCreate={kind:'canvas.connectors',permission:'edit',boardScoped:true,identify:b=>({id:S.segment(b.connectorId),boardId:S.segment(b.boardId),order:Number.isSafeInteger(b.order)&&b.order>=0&&b.order<=100000?b.order:100000}),
  async prepare({tx,b,col,reads,fail,id}){
   const d=b.data;if(!d||typeof d!=='object'||Array.isArray(d)||d.id!==id)fail('The connector must carry its own ID','invalid-argument');
   const board=await boardOf(tx,col,b,reads,fail),ends=[];
   for(const end of [d.from,d.to]){const snap=await tx.get(col.doc(S.keyOf('canvas.objects',b.projectId,S.segment(end),b.boardId)));reads.endpoints=(reads.endpoints||0)+1;const r=snap.exists?snap.data():null;if(!r||r.deleted)fail('A connector end is unavailable','failed-precondition');ends.push({...r.data,groupId:''});}
   let clean;try{clean=canvas.normalizeBoard({...board.data,objects:ends.filter((o,i)=>i===0||o.id!==ends[0].id),connectors:[d],threads:[]},b.projectId).connectors[0];}catch{fail('Canvas change violates the canonical connector schema','invalid-argument');}
   if(!S.equal(clean,d))fail('Canvas change violates the canonical connector schema','invalid-argument');
   return {data:d};
  }};
 const createCanvasObject=(uid,b)=>createRecord(uid,b,canvasObjectCreate),createCanvasConnector=(uid,b)=>createRecord(uid,b,canvasConnectorCreate);

 // 0.8.42: create a Canvas board (owner approved 2026-11-23). One new board record, empty. The live boards of a project are capped at 50 like the canonical project (deleted boards stay as markers and do not count).
 const BOARD_CHILDREN=['objects','connectors','threads'];
 const canvasBoardCreate={kind:'canvases',permission:'edit',identify:b=>({id:S.segment(b.boardId),boardId:'',order:Number.isSafeInteger(b.order)&&b.order>=0&&b.order<=100000?b.order:100000}),
  async prepare({tx,b,col,reads,fail,id}){
   const d=b.data;if(!d||typeof d!=='object'||Array.isArray(d)||d.id!==id)fail('The Canvas board must carry its own ID','invalid-argument');
   let clean;try{clean=canvas.normalizeBoard({...d,objects:[],connectors:[],threads:[]},b.projectId);}catch{fail('Canvas change violates the canonical board schema','invalid-argument');}
   const meta={...clean};for(const f of BOARD_CHILDREN)delete meta[f];
   if(!S.equal(meta,d))fail('Canvas change violates the canonical board schema','invalid-argument');
   const project=await tx.get(col.doc(S.keyOf('projects',b.projectId,b.projectId)));reads.configuration=1;if(!project.exists||project.data().deleted)fail('Project is unavailable','failed-precondition');
   const boards=await tx.get(col.where('projectId','==',b.projectId).where('kind','==','canvases').limit(1001));reads.queries+=Math.max(1,boards.docs.length);
   if(boards.docs.filter(x=>!x.data().deleted).length>=50)fail('A project can hold at most 50 Canvas boards','failed-precondition');
   return {data:d};
  }};
 const createCanvasBoard=(uid,b)=>createRecord(uid,b,canvasBoardCreate);
 // 0.8.44: Canvas comment threads (owner approved 2026-11-23). A thread is anchored to a live object of the same board (or free-floating). Anyone who may comment can start a thread and reply or resolve it;
 // replies can only be ADDED (never edited or removed), and the author shown is the app's canonical one.
 // 0.8.56: a thread may also be moved (x, y); the app only does that through undo/redo, as it has no move command for a thread.
 const THREAD_ALLOWED=new Set(['messages','resolvedAt','x','y']);
 const threadShape=(thread,b,anchor)=>{
  const now=new Date(0).toISOString(),stub=thread.objectId?[anchor||canvas.createObject({id:thread.objectId,boardId:b.boardId,type:'note',text:'x',now})]:[];
  const board=canvas.createBoard({id:b.boardId,projectId:b.projectId,title:'x',now});
  return canvas.normalizeBoard({...board,objects:stub,threads:[thread]},b.projectId).threads[0];
 };
 const threadSpec={allowed:THREAD_ALLOWED,permission:'comment',stampData:false,key:b=>S.keyOf('canvas.threads',b.projectId,S.segment(b.threadId),S.segment(b.boardId)),owns:(old,b)=>old.kind==='canvas.threads'&&old.projectId===b.projectId&&old.id===b.threadId&&old.boardId===b.boardId,
  async validate({old,next}){
   const was=old.data.messages||[],now=next.data.messages;
   if(!Array.isArray(now)||now.length<was.length||now.length>was.length+10||was.some((m,i)=>!S.equal(m,now[i])))fail('A comment thread only accepts new replies','failed-precondition');
   let clean;try{clean=threadShape(next.data,{projectId:old.projectId,boardId:old.boardId});}catch{throw Error('Canvas change violates the canonical comment schema');}
   if(!S.equal(clean,next.data))throw Error('Canvas change violates the canonical comment schema');
  }};
 const canvasThreadCreate={kind:'canvas.threads',permission:'comment',boardScoped:true,identify:b=>({id:S.segment(b.threadId),boardId:S.segment(b.boardId),order:Number.isSafeInteger(b.order)&&b.order>=0&&b.order<=100000?b.order:100000}),
  async prepare({tx,b,col,reads,fail,id}){
   const d=b.data;if(!d||typeof d!=='object'||Array.isArray(d)||d.id!==id)fail('The comment thread must carry its own ID','invalid-argument');
   await boardOf(tx,col,b,reads,fail);
   let anchor;
   if(d.objectId){const snap=await tx.get(col.doc(S.keyOf('canvas.objects',b.projectId,S.segment(d.objectId),b.boardId)));reads.endpoints=(reads.endpoints||0)+1;const r=snap.exists?snap.data():null;if(!r||r.deleted)fail('The commented object is unavailable','failed-precondition');anchor={...r.data,groupId:''};}
   if(!Array.isArray(d.messages)||d.messages.length<1)fail('A comment thread needs a first comment','invalid-argument');
   let clean;try{clean=threadShape(d,b,anchor);}catch{fail('Canvas change violates the canonical comment schema','invalid-argument');}
   if(!S.equal(clean,d))fail('Canvas change violates the canonical comment schema','invalid-argument');
   return {data:d};
  }};
 const createCanvasThread=(uid,b)=>createRecord(uid,b,canvasThreadCreate),patchCanvasThread=(uid,b)=>run(uid,b,threadSpec);

 // 0.8.45: governance records (risks, work breakdown, budget lines, documents), one generic table-driven set of actions: createProjectRecord, patchProjectRecord, deleteProjectRecord.
 // Each kind is checked with the app's own cleaner (governanceCore) so the cloud can never hold something the app would reshape. Later project lists (phases, releases...) are added to this table.
 const gov=require('../../domain/governanceCore.cjs');
 const WBS_ROOT='w0',DOC_KEY=/^[a-zA-Z]{1,40}$/;
 const wbsNorm=d=>{const probe=d.id===WBS_ROOT?d:{...d,parent:d.parent===null?null:WBS_ROOT},n=gov.normalizeGovernance({wbs:[probe]}).wbs.find(x=>x.id===d.id);return n?{...n,parent:d.parent===null?null:(typeof d.parent==='string'?d.parent:n.parent)}:null;};
 const PROJECT_KINDS=Object.freeze({
  'governance.risks':{cap:500,fields:['title','category','type','prob','impact','strategy','response','owner','status'],norm:d=>gov.normalizeGovernance({risks:[d]}).risks[0],hasId:true},
  'governance.budget.lines':{cap:500,fields:['category','planned','committed','actual'],norm:d=>gov.normalizeGovernance({budget:{lines:[d]}}).budget.lines[0],hasId:true},
  'governance.wbs':{cap:500,fields:['parent','name','owner','hours','note'],norm:wbsNorm,hasId:true,structure:true},
  'governance.docs':{cap:30,fields:['status','values'],norm:(d,id)=>gov.normalizeGovernance({docs:{[id]:d}}).docs[id],hasId:false,approval:true},
  // 0.8.46: the simple project lists. Each item is cleaned by the app's own cleaner (model.LIST_ITEMS, operations, planning, agile), so the cloud never holds what the app would reshape.
  phases:{cap:200,fields:['name','stage','description','goal','exit'],norm:model.LIST_ITEMS.phases,hasId:true,taskRef:'phaseId',label:'phase'},
  releases:{cap:500,fields:['name','status','repo','version','mainSha','notes'],norm:model.LIST_ITEMS.releases,hasId:true,taskRef:'releaseId',label:'release'},
  schemas:{cap:200,fields:['name','description','content'],norm:model.LIST_ITEMS.schemas,hasId:true},
  apiContracts:{cap:400,fields:['name','description'],norm:model.LIST_ITEMS.apiContracts,hasId:true},
  playbooks:{cap:200,fields:['name','description'],norm:model.LIST_ITEMS.playbooks,hasId:true},
  changelog:{cap:1000,fields:['at','message'],norm:model.LIST_ITEMS.changelog,hasId:true},
  savedViews:{cap:50,fields:['name','filters','sort','descending'],norm:d=>model.planning.normalizeView(d),hasId:true},
  resources:{cap:80,fields:['name','weeklyHours','hourlyRate'],norm:model.operations.resourceItem,hasId:true},
  // 0.8.47: Kanban boards. The board's name must be unique in the project (any letter case), the main board is built in (cannot be created, renamed or deleted), a board holds 1-40 columns,
  // and a board or column that tasks still point at cannot be deleted. Which board or column a TASK sits in is not shared yet (tasks keep that on the device).
  boards:{cap:16,fields:['name','archived','lists'],clearable:['archived','lists'],norm:d=>model.boards.normalizedBoards({boards:[d]}).find(x=>x.id===d.id),hasId:true,boardRules:true},
  // A dependency link between two tasks. Links are created and removed when a task's "depends on" changes (already shared), so only its type and lag can be edited here.
  dependencies:{cap:0,fields:['type','lagDays'],norm:(d,id)=>{const KINDS=model.projectScheduling.KINDS;if(!d||typeof d.predecessorId!=='string'||typeof d.successorId!=='string'||id!==d.predecessorId+'>'+d.successorId||d.predecessorId===d.successorId||!KINDS.includes(d.type)||!Number.isInteger(d.lagDays)||Math.abs(d.lagDays)>365)return null;return {predecessorId:d.predecessorId,successorId:d.successorId,type:d.type,lagDays:d.lagDays};},hasId:false,anyKey:true,noCreate:true,noDelete:true},
  // A reminder belongs to one task (fixed at creation, checked to exist); its date, note and done flag can change.
  reminders:{cap:1000,fields:['date','note','done'],norm:d=>model.operations.date(d&&d.date)?model.operations.reminderItem(d):null,hasId:true,needsTask:true},
  // A sprint may be created and edited (name, goal, dates) and deleted only while it is still planned. Starting or finishing a sprint also rewrites its tasks, so that stays on the device ("not shared yet").
  sprints:{cap:200,fields:['name','goal','start','end'],norm:d=>model.agile.normalizeSprint(d),hasId:true,
   initial:(d,fail)=>{if(d.state!=='planned'||d.startedAt||d.completedAt||(d.taskIds||[]).length||(d.history||[]).length)fail('A new sprint must be planned and empty; starting it is not shared yet','failed-precondition');},
   unlocked:(old,fail,what)=>{if(old.state!=='planned')fail(what==='delete'?'Only planned sprints may be deleted':'A started sprint is fixed','failed-precondition');},taskRef:'sprintId',label:'sprint'},
  // 0.8.48: project settings. The `projects` record is the project without its lists (schema.metaOf), cleaned by the app's own makeProject run with the project's live boards (Power-Ups and Kanban views may only point at boards that exist).
  // Not shared yet: workflow, task types and custom fields (they decide which task values are valid), the ID, the format and the import time. Archiving or recovering needs manager level, and the last active project cannot be archived.
  // 0.8.49: creating and deleting a project have their own actions (createProject, deleteProject) because they touch the project's other records too.
  projects:{cap:30,fields:[...S.PROJECT_SETTINGS,...S.PROJECT_TASK_CONFIG],managerFields:['archived',...S.PROJECT_TASK_CONFIG],taskConfig:true,
   norm:(d,id,ctx)=>S.metaOf(model.makeProject({...d,boards:ctx.boards,tasks:[]})),hasId:true,selfId:true,boardAware:true,nameCode:true,lastActive:true,noCreate:'Create a project with createProject, not as a record',noDelete:'Delete a project with deleteProject, not as a record'}
 });
 const CREATED_BY_TASKS='This record is created by changing the tasks it links, not directly',REMOVED_BY_TASKS='This record is removed by changing the tasks it links, not directly';
 const why=(v,fallback)=>typeof v==='string'?v:fallback;
 const kindOf=b=>{const k=PROJECT_KINDS[b.recordKind];if(!k||!Object.hasOwn(PROJECT_KINDS,b.recordKind))fail('Unknown record kind','invalid-argument');return k;};
 const recordIdOf=(b,k)=>{const id=S.segment(b.recordId);if(k.selfId&&id!==b.projectId)fail('A project record is keyed by its own project','invalid-argument');if(!k.hasId&&!k.anyKey&&!DOC_KEY.test(id))fail('Invalid document key','invalid-argument');return id;};
 const canonical=(k,d,id,ctx={})=>{let clean;try{clean=k.norm(d,id,ctx);}catch{clean=null;}if(!clean||!S.equal(clean,d)||(k.hasId&&d.id!==id))return false;return true;};
 // The live boards of a project (their stored data). shortcut: reads at most 101 board records, deleted markers included; matters only after a project has deleted over 100 boards.
 const liveBoards=async({tx,a,projectId,reads})=>{const snap=await tx.get(a.ws.collection('records').where('projectId','==',projectId).where('kind','==','boards').limit(LIMITS.queryRows+1));reads.queries=(reads.queries||0)+Math.max(1,snap.docs.length);return snap.docs.map(x=>x.data()).filter(r=>!r.deleted).map(r=>r.data);};
 // A document may only be approved (or changed once approved) by someone with approve rights, as in the plan agreed with the owner (2026-11-25).
 const approvalGate=(a,projectId,oldData,nextData,fail)=>{if((oldData&&oldData.status==='Approved'||nextData.status==='Approved')&&!IAM.can(a.member,a.grant,projectId,'approve'))fail('Approving a document, or changing an approved one, needs manager level','failed-precondition');};
 // 0.8.47 board helpers. Every lookup is indexed on (projectId, kind) or (projectId, data.boardId / data.listId).
 const boardNames=async({tx,a,projectId,reads,exceptId})=>{const snap=await tx.get(a.ws.collection('records').where('projectId','==',projectId).where('kind','==','boards').limit(40));reads.queries+=Math.max(1,snap.docs.length);return new Set(snap.docs.map(x=>x.data()).filter(r=>!r.deleted&&r.id!==exceptId).map(r=>String(r.data.name||'').toLowerCase()));};
 const tasksOnBoard=async({tx,a,projectId,boardId,reads})=>{const snap=await tx.get(a.ws.collection('records').where('projectId','==',projectId).where('data.boardId','==',boardId).limit(LIMITS.queryRows+1));reads.queries+=Math.max(1,snap.docs.length);return snap.docs.some(x=>{const r=x.data();return r.kind==='tasks'&&!r.deleted;});};
 const columnsInUse=async({tx,a,projectId,boardId,listIds,reads})=>{for(let i=0;i<listIds.length;i+=30){const snap=await tx.get(a.ws.collection('records').where('projectId','==',projectId).where('data.listId','in',listIds.slice(i,i+30)).limit(LIMITS.queryRows+1));reads.queries+=Math.max(1,snap.docs.length);if(snap.docs.some(x=>{const r=x.data();return r.kind==='tasks'&&!r.deleted&&(r.data.boardId||model.boards.DEFAULT_BOARD_ID)===boardId;}))return true;}return false;};
 // The parent of a work element must exist and may not be the element itself or one of its descendants; the chain is limited to 30 levels so a subtree can never push the outline past 40.
 const wbsParentCheck=async({tx,a,projectId,id,parent,reads})=>{
  if(parent===null)return;if(id===WBS_ROOT)fail('The project root cannot have a parent','failed-precondition');
  const col=a.ws.collection('records');let cur=parent,steps=0;
  while(cur!==null){
   if(cur===id)fail('A work element cannot sit under itself or its own sub-elements','failed-precondition');
   if(++steps>30)fail('The work breakdown is too deep for a field patch; use the full editor','failed-precondition');
   const snap=await tx.get(col.doc(S.keyOf('governance.wbs',projectId,S.segment(cur))));reads.record++;const r=snap.exists?snap.data():null;
   if(!r||r.deleted)fail('The parent work element is unavailable','failed-precondition');
   if(cur===WBS_ROOT)return;cur=r.data.parent;
  }
 };
 // An older build left Kanban view / Power-Up entries behind for boards it deleted. An untouched stale entry is dropped here (so settings stay editable); an entry that THIS change adds for a missing board is kept, so it is refused.
 const dropStaleBoardEntries=(next,old,boards)=>{const ids=new Set([model.boards.DEFAULT_BOARD_ID,...boards.map(x=>x.id)]);for(const f of ['kanbanViews','powerUps']){const cur=next.data[f];if(cur&&typeof cur==='object'&&!Array.isArray(cur))next.data[f]=Object.fromEntries(Object.entries(cur).filter(([i,v])=>ids.has(i)||!S.equal(v,(old.data[f]||{})[i])));}};
 // The project must keep at least one active project, or no device could open the workspace. shortcut: reads the first 101 project records by ID; matters only after 70+ projects were deleted (0.8.49). Index: (kind, projectId).
 const anotherActiveProject=async({tx,a,exceptId,reads})=>{const snap=await tx.get(a.ws.collection('records').where('kind','==','projects').orderBy('projectId').limit(LIMITS.queryRows+1));reads.queries=(reads.queries||0)+Math.max(1,snap.docs.length);return snap.docs.some(x=>{const r=x.data();return !r.deleted&&r.id!==exceptId&&r.data.archived!==true;});};
 const projectRecordCreate=b=>{const k=kindOf(b);return {kind:b.recordKind,permission:'create',identify:b=>({id:recordIdOf(b,k),order:Number.isSafeInteger(b.order)&&b.order>=0&&b.order<=100000?b.order:100000}),
  async prepare({tx,a,b,c,col,reads,fail,id,rows}){
   if(k.noCreate)fail(why(k.noCreate,CREATED_BY_TASKS),'failed-precondition');
   const d=b.data;if(!d||typeof d!=='object'||Array.isArray(d))fail('The record must carry its data','invalid-argument');
   if(!canonical(k,d,id))fail('Change violates the canonical governance schema','invalid-argument');
   if(id===WBS_ROOT)fail('The project root already exists','already-exists');
   if(k.initial)k.initial(d,fail);
   if(k.boardRules){if(id===model.boards.DEFAULT_BOARD_ID)fail('The main board is built in','already-exists');if((await boardNames({tx,a,projectId:b.projectId,reads})).has(d.name.toLowerCase()))fail('Board name already exists','already-exists');}
   if(k.needsTask&&!(await c.get('tasks',d.taskId)))fail('The task for this reminder is unavailable','failed-precondition');
   if(rows>=k.cap){const live=await tx.get(col.where('projectId','==',b.projectId).where('kind','==',b.recordKind).limit(k.cap*4));reads.queries+=Math.max(1,live.docs.length);if(live.docs.filter(x=>!x.data().deleted).length>=k.cap)fail('This project holds the most of this kind that a field patch allows; use the full editor','failed-precondition');}
   if(k.approval)approvalGate(a,b.projectId,null,d,fail);
   if(k.structure)await wbsParentCheck({tx,a,projectId:b.projectId,id,parent:d.parent,reads});
   return {data:d};
  }};};
 // 0.8.52: the task configuration (workflow, task types, custom fields) decides which task values are valid. A change that can only add or loosen something needs no task read; anything else (a type or field removed, a field's type changed,
 // a field made required, a select option removed) is checked against EVERY live task of the project, exactly like the app's own check (taskSchema.validateProject), and refused if any task would no longer fit.
 // shortcut: the scan reads at most 2,000 tasks; a bigger project must use the full editor.
 const TASK_SCAN=2000;
 const configRisky=(o,n)=>{const nt=new Set(n.taskTypes.map(t=>t.id)),nf=new Map(n.customFields.map(f=>[f.id,f]));
  if(o.taskTypes.some(t=>!nt.has(t.id)))return true;
  return o.customFields.some(f=>{const g=nf.get(f.id);return !g||g.type!==f.type||(!f.required&&g.required)||f.options.some(x=>!g.options.includes(x));});};
 const taskConfigCheck=async({tx,a,projectId,old,next,reads})=>{
  const TS=model.taskSchema;let oldS,newS;try{oldS=TS.normalizeSchema(old.data);newS=TS.normalizeSchema(next.data);}catch(e){fail(String(e&&e.message||'Invalid task configuration'),'invalid-argument');}
  if(!configRisky(oldS,newS))return;
  const snap=await tx.get(a.ws.collection('records').where('projectId','==',projectId).where('kind','==','tasks').limit(TASK_SCAN+1));reads.queries=(reads.queries||0)+Math.max(1,snap.docs.length);
  if(snap.docs.length>TASK_SCAN)fail('This project has too many tasks to check a task configuration change; use the full editor','failed-precondition');
  let bad=0,first='';for(const d of snap.docs){const r=d.data();if(r.deleted)continue;try{TS.validateTask(next.data,r.data,newS);}catch(e){if(!bad++)first=String(e&&e.message||'');}}
  if(bad)fail(`${bad} task${bad===1?'':'s'} would no longer fit this task configuration (${first}). Change those tasks first.`,'failed-precondition');
 };
 const projectRecordSpec=b=>{const k=kindOf(b),allowed=new Set(k.fields);return {allowed,clearable:k.clearable,permission:k.managerFields&&b.set&&typeof b.set==='object'&&Object.keys(b.set).some(f=>k.managerFields.includes(f))?'manage':'edit',stampData:false,key:b=>S.keyOf(b.recordKind,b.projectId,recordIdOf(b,k)),owns:(old,b)=>old.kind===b.recordKind&&old.projectId===b.projectId&&old.id===b.recordId,
  async validate({tx,a,b,old,next,reads}){
   if(k.structure&&old.id===WBS_ROOT&&next.data.parent!==null)fail('The project root cannot have a parent','failed-precondition');
   // 0.8.49: a project that is being deleted no longer accepts settings (a half-emptied project must not be recovered by accident).
   if(old.deleteStartedAt)fail('This project is being deleted','failed-precondition');
   if(k.nameCode&&(!next.data.name||!next.data.code))fail('Project name and code are required','invalid-argument');
   // 0.8.48: the app trims name and code before it saves them (store.updateProject); the cleaner does not, so the server checks the same rule on what this change sets.
   if(k.nameCode)for(const f of ['name','code'])if(Object.hasOwn(b.set,f)&&(typeof b.set[f]!=='string'||b.set[f].trim()!==b.set[f]))fail(b.set[f]&&typeof b.set[f]==='string'&&b.set[f].trim()?'Project name and code cannot start or end with spaces':'Project name and code are required','invalid-argument');
   const ctx={};
   if(k.boardAware){ctx.boards=await liveBoards({tx,a,projectId:b.projectId,reads});dropStaleBoardEntries(next,old,ctx.boards);}
   if(!canonical(k,next.data,old.id,ctx))fail('Change violates the canonical governance schema','invalid-argument');
   if(k.taskConfig&&S.PROJECT_TASK_CONFIG.some(f=>Object.hasOwn(b.set,f)))await taskConfigCheck({tx,a,projectId:b.projectId,old,next,reads});
   if(k.lastActive&&next.data.archived===true&&old.data.archived!==true&&!(await anotherActiveProject({tx,a,exceptId:old.id,reads})))fail('Cannot archive the last active project. Create another project first.','failed-precondition');
   if(k.unlocked)k.unlocked(old.data,fail,'edit');
   if(k.boardRules){
    if(old.data.name!==next.data.name&&(await boardNames({tx,a,projectId:b.projectId,reads,exceptId:old.id})).has(next.data.name.toLowerCase()))fail('Board name already exists','already-exists');
    const keep=new Set((next.data.lists||[]).map(l=>l.id)),gone=(old.data.lists||[]).map(l=>l.id).filter(i=>!keep.has(i));
    if(gone.length&&await columnsInUse({tx,a,projectId:b.projectId,boardId:old.id,listIds:gone,reads}))fail('Move the cards out of a column before removing it','failed-precondition');
   }
   if(k.approval)approvalGate(a,b.projectId,old.data,next.data,fail);
   if(k.structure&&!S.equal(old.data.parent,next.data.parent))await wbsParentCheck({tx,a,projectId:b.projectId,id:old.id,parent:next.data.parent,reads});
  }};};
 const createProjectRecord=(uid,b)=>{if(kindOf(b).noCreate)fail(why(kindOf(b).noCreate,CREATED_BY_TASKS),'failed-precondition');return createRecord(uid,b,projectRecordCreate(b));},patchProjectRecord=(uid,b)=>run(uid,b,projectRecordSpec(b));
 async function deleteProjectRecord(uid,b){
  const k=kindOf(b);S.segment(b.projectId);S.segment(b.opId);const id=recordIdOf(b,k);
  if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<1)fail('Invalid base revision','invalid-argument');
  const key=S.keyOf(b.recordKind,b.projectId,id),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'delete',key,timings),{a,reads}=ctx,col=a.ws.collection('records');
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'project-record-delete',transactionAttempts:attempts}:undefined;
   if(!ctx.snap.exists)fail('Record is unavailable','failed-precondition');
   const old=ctx.snap.data();if(old.kind!==b.recordKind||old.projectId!==b.projectId||old.id!==id)fail('Record is unavailable','failed-precondition');
   if(old.deleted)return {ok:true,alreadyApplied:true,changed:[],measured:measured()};
   const hash=fingerprint(uid,b);
   if(old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,changed:[],measured:measured()};}
   if(old.revision!==b.baseRevision)return {ok:false,code:'conflict',current:old,measured:measured()};
   if(k.noDelete)fail(why(k.noDelete,REMOVED_BY_TASKS),'failed-precondition');
   const others=[];
   if(k.unlocked)k.unlocked(old.data,fail,'delete');
   // 0.8.53/0.8.58: the app's own delete of a sprint, phase or release takes the tasks out of it in the same edit; here they are moved first (their own calls), so the server only has to be sure none is left. Indexed on (projectId, data.<field>). shortcut: looks at the first 101 records that name it.
   if(k.taskRef){const named=await tx.get(a.ws.collection('records').where('projectId','==',b.projectId).where('data.'+k.taskRef,'==',id).limit(LIMITS.queryRows+1));reads.queries+=Math.max(1,named.docs.length);if(named.docs.some(x=>{const r=x.data();return r.kind==='tasks'&&!r.deleted;}))fail(`Move the tasks out of this ${k.label} before deleting it`,'failed-precondition');}
   if(k.boardRules){if(id===model.boards.DEFAULT_BOARD_ID)fail('The main board cannot be deleted','failed-precondition');if(await tasksOnBoard({tx,a,projectId:b.projectId,boardId:id,reads}))fail('Move the cards off this board before deleting it','failed-precondition');
    // 0.8.48: the Kanban view settings and Power-Ups kept for this board go with it in the same transaction, so the project record never points at a missing board.
    const pr=(await tx.get(col.doc(S.keyOf('projects',b.projectId,b.projectId)))).data();reads.configuration=1;
    if(pr&&!pr.deleted){const drop=o=>Object.fromEntries(Object.entries(o||{}).filter(([i])=>i!==id)),views=drop(pr.data.kanbanViews),ups=drop(pr.data.powerUps);
     if(Object.keys(views).length!==Object.keys(pr.data.kanbanViews||{}).length||Object.keys(ups).length!==Object.keys(pr.data.powerUps||{}).length)others.push({record:pr,update:{data:{...pr.data,kanbanViews:views,powerUps:ups}}});}
    // The app's own board delete also switches off the automation commands that name the board and clears the board (model: boards.deleteBoard). A command that still names a missing board makes the project fail to load (automation.validate), so the server does the same here. Indexed on (projectId, data.boardId). shortcut: looks at the first 101 records that name this board.
    const named=await tx.get(col.where('projectId','==',b.projectId).where('data.boardId','==',id).limit(LIMITS.queryRows+1));reads.queries=(reads.queries||0)+Math.max(1,named.docs.length);
    for(const x of named.docs){const r=x.data();if(r.kind==='automationCommands'&&!r.deleted)others.push({record:r,update:{data:{...r.data,enabled:false,boardId:''}}});}
   }
   if(k.structure){
    if(id===WBS_ROOT)fail('The project root cannot be deleted','failed-precondition');
    // Indexed on (projectId, data.parent) like the other data.* lookups (data itself is exempt from automatic indexing).
    const kids=await tx.get(col.where('projectId','==',b.projectId).where('data.parent','==',id).limit(LIMITS.queryRows+1));reads.queries+=Math.max(1,kids.docs.length);
    if(kids.docs.some(x=>{const r=x.data();return r.kind==='governance.wbs'&&!r.deleted;}))fail('Remove the nested work elements first','failed-precondition');
   }
   const now=stamp(),records=commitAll(tx,ctx,uid,now,{record:old,update:{deleted:true,deletedAt:now,lastOpId:b.opId,lastOpHash:hash}},others);
   return {ok:true,deleted:[id],changed:records,measured:measured(records.length)};
  });
 }
 // 0.8.50: portfolios and programs are workspace-level records (no project). A workspace-level manager role decides, because project grants do not apply to them. All live ones are read with one indexed query (projectId == '').
 // shortcut: reads at most 101 workspace-level records; the app allows 50 portfolios and 50 programs.
 const workspaceLevel=async({tx,a,reads})=>{const snap=await tx.get(a.ws.collection('records').where('projectId','==','').limit(LIMITS.queryRows+1));reads.queries=(reads.queries||0)+Math.max(1,snap.docs.length);return snap.docs.map(x=>x.data()).filter(r=>!r.deleted&&(r.kind==='portfolios'||r.kind==='programs'));};
 // 0.8.49: create a project (workspace managers only: a project that does not exist yet has no grant of its own, so the workspace role decides). One call creates the project record AND the two records every project has
 // (the main board and the work breakdown root), because the cloud must hold exactly what the app packs; the app's other records of the new project follow as their own creates. The workspace holds at most 30 projects.
 // shortcut: counts the first 101 project records by ID (deleted ones included); matters only after 70+ projects were deleted. Index: (kind, projectId).
 const PROJECT_CAP=30,DEFAULT_RECORDS=Object.freeze([['boards',model.boards.DEFAULT_BOARD_ID],['governance.wbs',WBS_ROOT]]);
 const liveProjectCount=async({tx,a,reads})=>{const snap=await tx.get(a.ws.collection('records').where('kind','==','projects').orderBy('projectId').limit(LIMITS.queryRows+1));reads.queries=(reads.queries||0)+Math.max(1,snap.docs.length);return snap.docs.filter(x=>!x.data().deleted).length;};
 async function createProject(uid,b){
  S.segment(b.projectId);S.segment(b.opId);const id=b.projectId,d=b.data;
  if(!d||typeof d!=='object'||Array.isArray(d)||d.id!==id)fail('The project must carry its own ID','invalid-argument');
  const order=Number.isSafeInteger(b.order)&&b.order>=0&&b.order<=100000?b.order:100000,defaults=b.defaults;
  if(!Array.isArray(defaults)||defaults.length!==DEFAULT_RECORDS.length||DEFAULT_RECORDS.some(([kind,cid])=>defaults.filter(x=>x&&x.kind===kind&&x.id===cid).length!==1))fail('A new project needs its main board and its work breakdown root','invalid-argument');
  const key=S.keyOf('projects',id,id),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'manage',key,timings),{a,reads,snap}=ctx,col=a.ws.collection('records');
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'create-project',transactionAttempts:attempts}:undefined;
   const hash=fingerprint(uid,{...b,data:{project:d,defaults}});
   if(snap.exists){const old=snap.data();
    if(old.lastOpId===b.opId&&old.lastOpHash===hash){const kids=await Promise.all(DEFAULT_RECORDS.map(([kind,cid])=>tx.get(col.doc(S.keyOf(kind,id,cid)))));reads.record+=kids.length;return {ok:true,duplicate:true,revision:old.revision,record:old,changed:[old,...kids.filter(x=>x.exists).map(x=>x.data())],measured:measured()};}
    fail('Project already exists','already-exists');}
   if(await liveProjectCount({tx,a,reads})>=PROJECT_CAP)fail('This workspace already holds 30 projects, the most it allows','failed-precondition');
   const k=PROJECT_KINDS.projects;
   if(typeof d.name!=='string'||!d.name||d.name.trim()!==d.name||typeof d.code!=='string'||!d.code||d.code.trim()!==d.code)fail('Project name and code are required, without spaces at the start or end','invalid-argument');
   // The project record is cleaned like any later edit, with no boards but the built-in one: Power-Ups and Kanban views for other boards are added by a later edit, once those boards exist.
   if(!canonical(k,d,id,{boards:[]}))fail('Change violates the canonical project schema','invalid-argument');
   const kids=defaults.map(x=>{const kind=PROJECT_KINDS[x.kind];if(!kind||!x.data||typeof x.data!=='object'||Array.isArray(x.data)||!canonical(kind,x.data,x.id)||(x.kind==='governance.wbs'&&x.data.parent!==null)||!Number.isFinite(x.order)||x.order<0||x.order>100000)fail('Change violates the canonical project schema','invalid-argument');return x;});
   const now=stamp(),others=kids.map(x=>({record:shell(x.kind,id,x.id,x.order,''),update:{deleted:false,data:x.data}}));
   const records=commitAll(tx,ctx,uid,now,{record:shell('projects',id,id,order),update:{deleted:false,data:d,lastOpId:b.opId,lastOpHash:hash}},others);
   return {ok:true,revision:1,record:records[0],changed:records,measured:measured(records.length)};
  });
 }
 // 0.8.49: delete a project that was archived first (managers only; owner approved 2026-12-07). A project can own thousands of records but one cloud change touches at most 100, so the delete runs in repeatable steps:
 // each call turns up to 90 of the project's live records into deleted markers WITHOUT changing their update time (so nobody else sees the project empty out), and returns where it stopped (`cursor`, `done:false`).
 // The call that finds nothing left also deletes the project record, last. Only then do the other people's devices lose the project (it leaves their directory). Until then the project is marked "being deleted"
 // (an envelope field, never sent to devices): its settings cannot be edited or recovered half-way. A call may be repeated: records already deleted are skipped. Restoring a deleted project is not built.
 const DELETE_PAGE=250,DELETE_STEP=90;
 async function deleteProject(uid,b){
  S.segment(b.projectId);S.segment(b.opId);
  if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<1)fail('Invalid base revision','invalid-argument');
  if(b.cursor!==undefined&&b.cursor!==null){try{S.documentKey(b.cursor);}catch{fail('Invalid cursor','invalid-argument');}}
  const key=S.keyOf('projects',b.projectId,b.projectId),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'delete',key,timings),{a,reads}=ctx,col=a.ws.collection('records');
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'project-delete',transactionAttempts:attempts}:undefined;
   if(!ctx.snap.exists)fail('Project is unavailable','failed-precondition');
   const old=ctx.snap.data();if(old.kind!=='projects'||old.projectId!==b.projectId||old.id!==b.projectId)fail('Project is unavailable','failed-precondition');
   if(old.deleted)return {ok:true,alreadyApplied:true,deleted:[old.id],changed:[old],done:true,measured:measured()};
   if(old.revision!==b.baseRevision)return {ok:false,code:'conflict',current:old,measured:measured()};
   if(old.data.archived!==true)fail('Archive the project before deleting it','failed-precondition');
   let query=col.where('projectId','==',b.projectId).orderBy('__name__');if(b.cursor)query=query.startAfter(b.cursor);
   const page=await tx.get(query.limit(DELETE_PAGE)),docs=page.docs.map(x=>x.data());reads.queries=(reads.queries||0)+Math.max(1,docs.length);
   const live=docs.filter(r=>!r.deleted&&r.key!==old.key),step=live.slice(0,DELETE_STEP),finished=live.length<=DELETE_STEP&&docs.length<DELETE_PAGE,now=stamp();
   // 0.8.50: the app removes a deleted project from every portfolio and program (projectRelations.removeProjectLinks). The cloud does the same in the last step, so no device is left with a list that names a missing project.
   // Read before the first write of this transaction. At most 50 portfolios and 1 program name one project directly, so this stays under the 100-record limit of a change.
   const links=finished?(await workspaceLevel({tx,a,reads})).filter(r=>(r.data.projectIds||[]).includes(b.projectId)):[];
   // The step's records keep their update time on purpose: the feed delivers changes by update time, so these deleted markers reach no other device before the project itself is gone.
   for(const r of step)tx.update(col.doc(r.key),{deleted:true,deletedAt:now,revision:r.revision+1});
   if(!finished){
    if(!old.deleteStartedAt)tx.update(ctx.ref,{deleteStartedAt:now});
    const cursor=live.length>DELETE_STEP?step.at(-1).key:docs.at(-1).key;
    return {ok:true,done:false,quiet:true,cursor,deleted:step.length,changed:[],measured:measured(step.length+1)};
   }
   const hash=fingerprint(uid,b),records=commitAll(tx,ctx,uid,now,{record:old,update:{deleted:true,deletedAt:now,lastOpId:b.opId,lastOpHash:hash}},links.map(r=>({record:r,update:{data:{...r.data,projectIds:r.data.projectIds.filter(x=>x!==b.projectId)}}})));
   return {ok:true,done:true,deleted:[b.projectId],changed:records,measured:measured(step.length+1)};
  });
 }
 // 0.8.54: start and finish a sprint (workspace managers only, owner approved 2026-12-09). The server writes everything the app's own startSprint / finishSprint would: the start time, the first history entry, the frozen card list,
 // the last history entry, and the cleared sprint of every card. Starting reads the cards that name the sprint; finishing clears them in steps of 90 (the answer says done:false until the last step; the sprint is `finishing`, takes no card changes, and shows as finished only after the last step).
 // shortcut: a sprint of more than 500 cards cannot be started or finished from here ("use the full editor"); the end time and the counts are taken when the step runs, not from the device clock.
 const SPRINT_STEP=90;
 const agile=require('../../domain/agile.cjs');
 async function sprintLifecycle(uid,b0,what){
  const b={...b0,recordKind:'sprints'};S.segment(b.projectId);S.segment(b.recordId);S.segment(b.opId);
  if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<1)fail('Invalid base revision','invalid-argument');
  const key=S.keyOf('sprints',b.projectId,b.recordId),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'manage',key,timings),{a,reads,snap}=ctx,col=a.ws.collection('records');
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'sprint-'+what,transactionAttempts:attempts}:undefined;
   if(!snap.exists)fail('Sprint is unavailable','failed-precondition');
   const old=snap.data();if(old.kind!=='sprints'||old.projectId!==b.projectId||old.id!==b.recordId)fail('Sprint is unavailable','failed-precondition');
   if(old.deleted)return {ok:false,code:'deleted',current:old,measured:measured()};
   const hash=fingerprint(uid,b);
   if(old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,done:true,revision:old.revision,record:old,changed:[old],measured:measured()};}
   if(old.revision!==b.baseRevision)return {ok:false,code:'conflict',current:old,measured:measured()};
   const now=stamp(),at=iso(now);
   const cards=async()=>{const q=await tx.get(col.where('projectId','==',b.projectId).where('data.sprintId','==',old.id).limit(SPRINT_SCAN+1));reads.queries=(reads.queries||0)+Math.max(1,q.docs.length);if(q.docs.length>SPRINT_SCAN)fail('This sprint has too many cards for the cloud; use the full editor','failed-precondition');return q.docs.map(x=>x.data()).filter(r=>r.kind==='tasks'&&!r.deleted);};
   if(what==='start'){
    if(old.data.state!=='planned')fail('Only planned sprints can start','failed-precondition');
    const others=await tx.get(col.where('projectId','==',b.projectId).where('kind','==','sprints'));reads.queries=(reads.queries||0)+Math.max(1,others.docs.length);
    if(others.docs.some(x=>{const r=x.data();return !r.deleted&&r.id!==old.id&&r.data.state==='active';}))fail('Finish the active sprint first','failed-precondition');
    const list=await cards(),total=list.length,remaining=list.filter(r=>r.data.status!=='Done').length;
    const data={...old.data,state:'active',startedAt:at,history:[{at,remaining,total}]};
    let clean;try{clean=agile.normalizeSprint(data);}catch(e){fail(e.message,'failed-precondition');}
    if(!S.equal(clean,data))fail('Cloud change violates the canonical sprint schema','invalid-argument');
    const records=commitAll(tx,ctx,uid,now,{record:old,update:{data,lastOpId:b.opId,lastOpHash:hash}},[]);
    return {ok:true,done:true,revision:records[0].revision,record:records[0],changed:records,measured:measured(1)};
   }
   if(old.data.state!=='active')fail('Only an active sprint can be completed','failed-precondition');
   // The first step takes the card list and the counts (they must not change while cards are being cleared); later steps read them back from the sprint record.
   let fin=old.finishing;const list=await cards();
   if(!fin){const remaining=list.filter(r=>r.data.status!=='Done').length;fin={at,scope:list.map(r=>r.id),total:list.length,remaining};}
   const step=list.slice(0,SPRINT_STEP),last=list.length<=SPRINT_STEP;
   const cleared=step.map(r=>({record:r,update:{data:{...r.data,sprintId:'',updatedAt:at}}}));
   if(!last){
    // Not finished: the cards leave the sprint and the sprint remembers what it was. Its revision stays, so the next step (same revision) is accepted.
    for(const {record:r,update} of cleared)tx.update(col.doc(r.key),{...update,revision:r.revision+1,updatedAt:now,updatedBy:uid});
    tx.update(ctx.ref,{finishing:fin});
    return {ok:true,done:false,revision:old.revision,changed:[],measured:measured(cleared.length+1)};
   }
   const prev=old.data.history||[],end=prev.at(-1),entry={at:fin.at,remaining:fin.remaining,total:fin.total};
   const history=end&&end.remaining===entry.remaining&&end.total===entry.total?prev:[...prev,entry].slice(-MAX_HISTORY);
   const data={...old.data,state:'completed',completedAt:fin.at,taskIds:fin.scope,history};
   let clean;try{clean=agile.normalizeSprint(data);}catch(e){fail(e.message,'failed-precondition');}
   if(!S.equal(clean,data))fail('Cloud change violates the canonical sprint schema','invalid-argument');
   const records=commitAll(tx,ctx,uid,now,{record:old,update:{data,finishing:null,lastOpId:b.opId,lastOpHash:hash}},cleared);
   return {ok:true,done:true,revision:records[0].revision,record:records[0],changed:records,measured:measured(records.length)};
  });
 }
 const startSprint=(uid,b)=>sprintLifecycle(uid,b,'start'),finishSprint=(uid,b)=>sprintLifecycle(uid,b,'finish');
 // 0.8.50: save (create or replace) and delete a portfolio or a program (workspace managers only; owner approved 2026-11-25). The whole record is sent with the revision it was based on (0 = new).
 // Every value must be exactly what the app's own save rules produce (operations.savePortfolio, programs.save), so the cloud never holds what the app would reshape: the projects and portfolios a record names must exist,
 // a portfolio or project may belong to one program only. Deleting a portfolio also removes it from the programs that name it, like the app does (projectRelations.removePortfolioLinks).
 const WS_KINDS=Object.freeze(['portfolios','programs']);
 const wsBase=b=>{if(!WS_KINDS.includes(b.recordKind))fail('Only portfolios and programs are workspace-level records','invalid-argument');S.segment(b.recordId);S.segment(b.opId);return {...b,projectId:''};};
 async function saveWorkspaceRecord(uid,b0){
  const b=wsBase(b0),id=b.recordId,d=b.data;
  if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<0)fail('Invalid base revision','invalid-argument');
  if(!d||typeof d!=='object'||Array.isArray(d)||d.id!==id)fail('The record must carry its own ID','invalid-argument');
  const order=Number.isSafeInteger(b.order)&&b.order>=0&&b.order<=100000?b.order:100000,key=S.keyOf(b.recordKind,'',id),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'manage',key,timings),{a,reads,snap}=ctx,col=a.ws.collection('records');
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'workspace-record',transactionAttempts:attempts}:undefined;
   const old=snap.exists?snap.data():null,hash=fingerprint(uid,b);
   if(old&&(old.kind!==b.recordKind||old.projectId!==''||old.id!==id))fail('Record is unavailable','failed-precondition');
   if(old&&old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,revision:old.revision,record:old,changed:[old],measured:measured()};}
   if(old&&!old.deleted){if(b.baseRevision===0)fail('This '+b.recordKind.slice(0,-1)+' already exists','already-exists');if(old.revision!==b.baseRevision)return {ok:false,code:'conflict',current:old,measured:measured()};}
   else if(b.baseRevision!==0){if(old)return {ok:false,code:'deleted',current:old,measured:measured()};fail('Record is unavailable','failed-precondition');}
   const rows=await workspaceLevel({tx,a,reads}),portfolios=rows.filter(r=>r.kind==='portfolios').map(r=>r.data),programs=rows.filter(r=>r.kind==='programs').map(r=>r.data);
   const named=[...new Set([...(Array.isArray(d.projectIds)?d.projectIds:[]).filter(x=>typeof x==='string')])].slice(0,31);
   const found=await Promise.all(named.map(pid=>tx.get(col.doc(S.keyOf('projects',pid,pid)))));reads.record+=found.length;
   const projects=found.filter(x=>x.exists&&!x.data().deleted).map(x=>({id:x.data().id}));
   if(named.length!==projects.length)fail('A project in this '+b.recordKind.slice(0,-1)+' does not exist','failed-precondition');
   const ws={projects,portfolios,programs};let saved;
   try{
    if(b.recordKind==='portfolios'){
     if(typeof d.name!=='string'||!d.name.trim())fail('Portfolio name required','invalid-argument');
     saved=require('../../domain/operations.cjs').savePortfolio(ws,d).portfolios.find(x=>x.id===id);
    }else{
     if(typeof d.name!=='string'||!d.name.trim())fail('Program name required','invalid-argument');
     const known=new Set(portfolios.map(x=>x.id));if((Array.isArray(d.portfolioIds)?d.portfolioIds:[]).some(x=>!known.has(x)))fail('A portfolio in this program does not exist','failed-precondition');
     saved=require('../../domain/programs.cjs').save(ws,d).programs.find(x=>x.id===id);
    }
   }catch(e){if(e&&e.code)throw e;fail(String(e&&e.message||'Invalid record'),'failed-precondition');}
   if(!saved||!S.equal(saved,d))fail('Change violates the canonical workspace schema','invalid-argument');
   const now=stamp(),record=old||shell(b.recordKind,'',id,order,''),records=commitAll(tx,ctx,uid,now,{record,update:{deleted:false,deletedAt:null,order,data:d,lastOpId:b.opId,lastOpHash:hash}},[]);
   return {ok:true,revision:records[0].revision,record:records[0],changed:records,measured:measured(records.length)};
  });
 }
 async function deleteWorkspaceRecord(uid,b0){
  const b=wsBase(b0),id=b.recordId;
  if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<1)fail('Invalid base revision','invalid-argument');
  const key=S.keyOf(b.recordKind,'',id),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'manage',key,timings),{a,reads,snap}=ctx;
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'workspace-record-delete',transactionAttempts:attempts}:undefined;
   if(!snap.exists)fail('Record is unavailable','failed-precondition');
   const old=snap.data();if(old.kind!==b.recordKind||old.projectId!==''||old.id!==id)fail('Record is unavailable','failed-precondition');
   if(old.deleted)return {ok:true,alreadyApplied:true,changed:[],measured:measured()};
   const hash=fingerprint(uid,b);
   if(old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,changed:[],measured:measured()};}
   if(old.revision!==b.baseRevision)return {ok:false,code:'conflict',current:old,measured:measured()};
   const others=[];
   if(b.recordKind==='portfolios')for(const r of (await workspaceLevel({tx,a,reads})))if(r.kind==='programs'&&(r.data.portfolioIds||[]).includes(id))others.push({record:r,update:{data:{...r.data,portfolioIds:r.data.portfolioIds.filter(x=>x!==id)}}});
   const now=stamp(),records=commitAll(tx,ctx,uid,now,{record:old,update:{deleted:true,deletedAt:now,lastOpId:b.opId,lastOpHash:hash}},others);
   return {ok:true,deleted:[id],changed:records,measured:measured(records.length)};
  });
 }
 // Removes up to 50 Canvas objects with the same cascade as canvas.changeBoard({type:'remove'}): attached connectors and anchored comment threads
 // are removed, children of a removed frame lose their group. Related rows are found with indexed `in` queries (30 IDs each), never by scanning the board.
 async function deleteCanvasObjects(uid,b){
  S.segment(b.projectId);S.segment(b.boardId);S.segment(b.opId);
  if(!Array.isArray(b.objectIds)||!b.objectIds.length||b.objectIds.length>50)fail('Choose between 1 and 50 Canvas objects','invalid-argument');
  const ids=[...new Set(b.objectIds.map(id=>S.segment(id)))];
  if(!b.bases||typeof b.bases!=='object'||ids.some(id=>!Number.isSafeInteger(b.bases[id])||b.bases[id]<1))fail('Every Canvas object needs its base revision','invalid-argument');
  const objectKey=id=>S.keyOf('canvas.objects',b.projectId,id,b.boardId),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'delete',objectKey(ids[0]),timings),{a,reads}=ctx,col=a.ws.collection('records');
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'canvas-delete',transactionAttempts:attempts}:undefined;
   const found=await Promise.all(ids.map(async(id,i)=>i===0?ctx.snap:(reads.record++,tx.get(col.doc(objectKey(id)))))),objects=found.map(f=>f.exists?f.data():null);
   if(objects.some(o=>!o||o.kind!=='canvas.objects'||o.projectId!==b.projectId||o.boardId!==b.boardId))fail('Canvas object is unavailable','failed-precondition');
   if(objects.every(o=>o.deleted))return {ok:true,alreadyApplied:true,changed:[],measured:measured()};
   const hash=fingerprint(uid,b);
   if(objects[0].lastOpId===b.opId){if(objects[0].lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,changed:[],measured:measured()};}
   if(objects.some((o,i)=>o.deleted||o.revision!==b.bases[ids[i]]))return {ok:false,code:'conflict',current:objects,measured:measured()};
   if(objects.some(o=>o.data.locked))fail('Unlock the object before editing','failed-precondition');
   const now=stamp(),chosen=new Set(ids),related=new Map(),chunks=[];for(let i=0;i<ids.length;i+=30)chunks.push(ids.slice(i,i+30));
   const query=async(field,chunk)=>{const snap=await tx.get(col.where('projectId','==',b.projectId).where(field,'in',chunk).limit(LIMITS.queryRows+1));reads.queries+=Math.max(1,snap.docs.length);if(snap.docs.length>LIMITS.queryRows)fail('The Canvas selection is connected to too many items for a field patch; use the full editor','failed-precondition');return snap.docs.map(d=>d.data());};
   for(const chunk of chunks)for(const field of ['data.groupId','data.from','data.to','data.objectId'])for(const r of await query(field,chunk))if(!r.deleted&&r.boardId===b.boardId&&['canvas.objects','canvas.connectors','canvas.threads'].includes(r.kind)&&!chosen.has(r.id))related.set(r.key,r);
   const others=[];
   for(const r of related.values()){
    if(r.kind==='canvas.objects'&&chosen.has(r.data.groupId))others.push({record:r,update:{data:{...r.data,groupId:''}}});
    else if(r.kind==='canvas.connectors'&&(chosen.has(r.data.from)||chosen.has(r.data.to)))others.push({record:r,update:{deleted:true,deletedAt:now}});
    else if(r.kind==='canvas.threads'&&chosen.has(r.data.objectId))others.push({record:r,update:{deleted:true,deletedAt:now}});
   }
   for(const o of objects.slice(1))others.push({record:o,update:{deleted:true,deletedAt:now}});
   const records=commitAll(tx,ctx,uid,now,{record:objects[0],update:{deleted:true,deletedAt:now,lastOpId:b.opId,lastOpHash:hash}},others);
   return {ok:true,deleted:ids,changed:records,measured:measured(records.length)};
  });
 }
 // Removes one Canvas connector (a tombstone, one write). Nothing hangs off a connector, so there is no cascade.
 async function deleteCanvasConnector(uid,b){
  S.segment(b.projectId);S.segment(b.boardId);S.segment(b.connectorId);S.segment(b.opId);
  if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<1)fail('Invalid base revision','invalid-argument');
  const timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'delete',connectorKey(b),timings),{a,reads}=ctx;
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'canvas-connector-delete',transactionAttempts:attempts}:undefined;
   if(!ctx.snap.exists)fail('Canvas connector is unavailable','failed-precondition');
   const old=ctx.snap.data();if(old.kind!=='canvas.connectors'||old.projectId!==b.projectId||old.boardId!==b.boardId||old.id!==b.connectorId)fail('Canvas connector is unavailable','failed-precondition');
   if(old.deleted)return {ok:true,alreadyApplied:true,changed:[],measured:measured()};
   const hash=fingerprint(uid,b);
   if(old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,changed:[],measured:measured()};}
   if(old.revision!==b.baseRevision)return {ok:false,code:'conflict',current:old,measured:measured()};
   const now=stamp(),records=commitAll(tx,ctx,uid,now,{record:old,update:{deleted:true,deletedAt:now,lastOpId:b.opId,lastOpHash:hash}},[]);
   return {ok:true,deleted:[b.connectorId],changed:records,measured:measured(records.length)};
  });
 }
 // 0.8.56: delete one Canvas comment thread on its own (the app does this only through undo/redo; deleting its anchor object or its board is the server's cascade). Manager level, like a connector.
 async function deleteCanvasThread(uid,b){
  S.segment(b.projectId);S.segment(b.boardId);S.segment(b.threadId);S.segment(b.opId);
  if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<1)fail('Invalid base revision','invalid-argument');
  const timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'delete',S.keyOf('canvas.threads',b.projectId,b.threadId,b.boardId),timings),{reads}=ctx;
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'canvas-thread-delete',transactionAttempts:attempts}:undefined;
   if(!ctx.snap.exists)fail('Canvas comment is unavailable','failed-precondition');
   const old=ctx.snap.data();if(old.kind!=='canvas.threads'||old.projectId!==b.projectId||old.boardId!==b.boardId||old.id!==b.threadId)fail('Canvas comment is unavailable','failed-precondition');
   if(old.deleted)return {ok:true,alreadyApplied:true,changed:[],measured:measured()};
   const hash=fingerprint(uid,b);
   if(old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,changed:[],measured:measured()};}
   if(old.revision!==b.baseRevision)return {ok:false,code:'conflict',current:old,measured:measured()};
   const now=stamp(),records=commitAll(tx,ctx,uid,now,{record:old,update:{deleted:true,deletedAt:now,lastOpId:b.opId,lastOpHash:hash}},[]);
   return {ok:true,deleted:[b.threadId],changed:records,measured:measured(records.length)};
  });
 }
 // 0.8.55: delete one comment or one time entry of a card (the app has no way to edit either, so only delete is needed). The person who wrote it may delete it, and so may a manager: the record's last writer is its author, because it is never edited.
 // The level needed to reach this call: a comment needs `comment`, a time entry `create` (what writing it needed); anyone else needs `delete`.
 const NOTE_KINDS={comments:'comment',timeEntries:'create'};
 async function deleteTaskNote(uid,b){
  S.segment(b.projectId);S.segment(b.recordId);S.segment(b.opId);
  if(!Object.prototype.hasOwnProperty.call(NOTE_KINDS,b.recordKind))fail('Only comments and time entries can be deleted here','invalid-argument');
  if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<1)fail('Invalid base revision','invalid-argument');
  const key=S.keyOf(b.recordKind,b.projectId,b.recordId),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,NOTE_KINDS[b.recordKind],key,timings),{a,reads}=ctx;
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'task-note-delete',transactionAttempts:attempts}:undefined;
   if(!ctx.snap.exists)fail('The record is unavailable','failed-precondition');
   const old=ctx.snap.data();if(old.kind!==b.recordKind||old.projectId!==b.projectId||old.id!==b.recordId)fail('The record is unavailable','failed-precondition');
   if(old.deleted)return {ok:true,alreadyApplied:true,changed:[],measured:measured()};
   if(old.updatedBy!==uid&&!IAM.can(a.member,a.grant,b.projectId,'delete'))fail('Only its author or a manager can delete this','permission-denied');
   const hash=fingerprint(uid,b);
   if(old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,changed:[],measured:measured()};}
   if(old.revision!==b.baseRevision)return {ok:false,code:'conflict',current:old,measured:measured()};
   const now=stamp(),records=commitAll(tx,ctx,uid,now,{record:old,update:{deleted:true,deletedAt:now,lastOpId:b.opId,lastOpHash:hash}},[]);
   return {ok:true,deleted:[b.recordId],changed:records,measured:measured(records.length)};
  });
 }
 // 0.8.42: delete a Canvas board that was archived first (as the app requires). The board and every live object, connector and comment thread of it become deleted markers in one transaction.
 // A board with more than 99 live items is refused (the 100-record limit of a field patch): delete items first and the rest follows. Nothing is half-deleted.
 async function deleteCanvasBoard(uid,b){
  S.segment(b.projectId);S.segment(b.boardId);S.segment(b.opId);
  if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<1)fail('Invalid base revision','invalid-argument');
  const key=S.keyOf('canvases',b.projectId,b.boardId),timings={bench:b.bench===true};let attempts=0;
  return timedTx(timings,async tx=>{
   attempts++;const ctx=await preflight(tx,uid,b,'delete',key,timings),{a,reads}=ctx,col=a.ws.collection('records');
   const measured=(writes=0)=>ctx.admin?{documentReads:ctx.total(),documentWrites:writes,documentDeletes:0,readBreakdown:{...reads},validationClass:'canvas-board-delete',transactionAttempts:attempts}:undefined;
   if(!ctx.snap.exists)fail('Canvas is unavailable','failed-precondition');
   const old=ctx.snap.data();if(old.kind!=='canvases'||old.projectId!==b.projectId||old.id!==b.boardId)fail('Canvas is unavailable','failed-precondition');
   if(old.deleted)return {ok:true,alreadyApplied:true,changed:[],measured:measured()};
   const hash=fingerprint(uid,b);
   if(old.lastOpId===b.opId){if(old.lastOpHash!==hash)fail('Operation ID was reused with different content','already-exists');return {ok:true,duplicate:true,changed:[],measured:measured()};}
   if(old.revision!==b.baseRevision)return {ok:false,code:'conflict',current:old,measured:measured()};
   if(!old.data.archivedAt)fail('Archive the Canvas before deleting it','failed-precondition');
   const rows=await tx.get(col.where('projectId','==',b.projectId).where('boardId','==',b.boardId).limit(501));reads.queries+=Math.max(1,rows.docs.length);
   if(rows.docs.length>500)fail('This Canvas has too much history for a field patch; delete its items first or use the full editor','failed-precondition');
   const live=rows.docs.map(d=>d.data()).filter(r=>!r.deleted&&['canvas.objects','canvas.connectors','canvas.threads'].includes(r.kind));
   if(live.length>LIMITS.changedRecords-1)fail('This Canvas has more than 99 items; delete some of them first, then delete the Canvas','failed-precondition');
   const now=stamp(),others=live.map(record=>({record,update:{deleted:true,deletedAt:now}}));
   const records=commitAll(tx,ctx,uid,now,{record:old,update:{deleted:true,deletedAt:now,lastOpId:b.opId,lastOpHash:hash}},others);
   return {ok:true,deleted:[b.boardId],changed:records,measured:measured(records.length)};
  });
 }
 // Read-only latency probe for the concurrency investigation (administrators only, no writes): separates plain reads and read-only
 // transactions, the floor for any patch, from the cost of our own logic.
 async function latencyProbe(uid,b){
  let ref;await db.runTransaction(async tx=>{const a=await access(tx,uid,b.orgId,b.workspaceId);if(!IAM.administer(a.member)||!a.meta)fail('Organization administrator required');ref=a.ws;});
  const iterations=Math.min(Math.max(Number(b.iterations)||5,1),20);
  const sample=async fn=>{const out=[];for(let i=0;i<iterations;i++){const t=performance.now();await fn();out.push(performance.now()-t);}out.sort((x,y)=>x-y);return {medianMs:+out[Math.floor(out.length/2)].toFixed(1),maxMs:+out.at(-1).toFixed(1)};};
  const five=()=>[ref,ref.collection('grants').doc(uid),ref.collection('grants').doc('probe-1'),ref.collection('records').doc('probe-2'),ref.collection('records').doc('probe-3')];
  return {ok:true,iterations,plainRead:await sample(()=>ref.get()),readOnlyTransactionOneDoc:await sample(()=>db.runTransaction(tx=>tx.get(ref))),readOnlyTransactionFiveDocs:await sample(()=>db.runTransaction(tx=>Promise.all(five().map(r=>tx.get(r)))))};
 }
 // Administrator controls: the workspace protocol marker and the destructive-write freeze.
 async function workspaceControl(uid,b){
  return db.runTransaction(async tx=>{
   const a=await access(tx,uid,b.orgId,b.workspaceId);if(!IAM.administer(a.member)||!a.meta)fail('Organization administrator required');
   const change={};if(b.protocol!==undefined){if(![3,4].includes(b.protocol))fail('Protocol must be 3 or 4','invalid-argument');change.protocol=b.protocol;}
   if(b.writeFreeze!==undefined){if(typeof b.writeFreeze!=='boolean')fail('writeFreeze must be true or false','invalid-argument');change.writeFreeze=b.writeFreeze;}
   if(!Object.keys(change).length)fail('Nothing to change','invalid-argument');
   tx.update(a.ws,change);tx.create(a.org.collection('adminAudit').doc(),{actor:uid,action:'Changed workspace controls',workspaceId:b.workspaceId,...change,at:Date.now()});
   return {ok:true,...change};
  });
 }
 return {patch,moveTask,patchCanvas,patchCanvasBoard,deleteCanvasObjects,deleteTask,restoreTask,patchDependencies,createTask,addComment,logTime,createCanvasObject,createCanvasConnector,createCanvasBoard,deleteCanvasBoard,createCanvasThread,patchCanvasThread,createProjectRecord,patchProjectRecord,deleteProjectRecord,createProject,deleteProject,deleteTaskNote,deleteCanvasThread,startSprint,finishSprint,saveWorkspaceRecord,deleteWorkspaceRecord,patchCanvasConnector,deleteCanvasConnector,workspaceControl,latencyProbe};
}
module.exports={patchHandlers,ALLOWED,CANVAS_ALLOWED,CONNECTOR_ALLOWED};
