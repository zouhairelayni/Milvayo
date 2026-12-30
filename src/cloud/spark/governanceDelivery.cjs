// /src/cloud/spark/governanceDelivery.cjs
'use strict';

const {id, canonicalText, incarnation} = require('./model.cjs');
const {sprintHistoryUpdate} = require('./governanceSprint.cjs');
const {stable} = require('./canvasModel.cjs');
const {canVerify, canMerge} = require('../../domain/model.cjs');

const fields = {repo:120,branch:200,commit:120,mainSha:120,evidence:4000,expected:4000,actual:4000,rollback:4000};
const links = ['phase','sprint','release'];
const statuses = ['Backlog','In progress','Validation','Done'];
const initialDelivery = Object.freeze({
  phaseId:'',phaseEpoch:0,sprintId:'',sprintEpoch:0,releaseId:'',releaseEpoch:0,
  repo:'',branch:'',commit:'',mainSha:'',evidence:'',expected:'',actual:'',rollback:'',
  checks:Object.freeze([]),verified:false,merged:false,
});

function ensure(condition, issue, code = 'invalid-argument') {
  if (!condition) throw Object.assign(Error(issue), {code});
}

function keys(value, expected) {
  return value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === expected.length && expected.every(key=>Object.hasOwn(value,key));
}
function text(value, max, required = false) {
  return canonicalText(value,max,required) && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(value);
}
function epoch(value) {
  return Number.isSafeInteger(value) && value >= 0 && value % 2 === 0;
}
function validateDelivery(data) {
  ensure(keys(data,Object.keys(initialDelivery)),'Invalid delivery fields');
  for (const [name, max] of Object.entries(fields)) ensure(text(data[name],max),'Invalid delivery '+name);
  for (const link of links) {
    const key = data[link+'Id'];
    const generation = data[link+'Epoch'];
    ensure(key === '' ? generation === 0 : !!id(link+'-'+id(key)) && epoch(generation),'Invalid delivery reference');
  }
  ensure(Array.isArray(data.checks) && data.checks.length <= 4 &&
    data.checks.every(check=>keys(check,['id','title','result','evidence']) && !!id(check.id) &&
      check.id.length <= 100 && text(check.title,500,true) && text(check.evidence,2000) &&
      ['pending','passed','failed','blocked'].includes(check.result)) &&
    new Set(data.checks.map(check=>check.id)).size===data.checks.length,'Invalid verification checks');
  ensure(typeof data.verified === 'boolean' && typeof data.merged === 'boolean' && (!data.merged || data.verified),
    'Invalid verification flags');
}

function normalizeDeliveryIntent(value) {
  if(value && !Object.hasOwn(value,'peers'))value={...value,peers:{}};
  if(value && !Object.hasOwn(value,'releasePeers'))value={...value,releasePeers:{}};
  ensure(keys(value,['kind','projectId','taskId','actor','mutationId','projectEpoch','taskEpoch',
    'revision','action','before','desired','peers','releasePeers']) && value.kind==='delivery','Invalid delivery intent');
  [value.projectId,value.actor,value.mutationId,id('task-'+id(value.taskId))].forEach(id);
  ensure(epoch(value.projectEpoch) && epoch(value.taskEpoch) &&
    Number.isSafeInteger(value.revision) && value.revision>=1 && value.revision<Number.MAX_SAFE_INTEGER,'Invalid delivery basis');
  for (const side of [value.before,value.desired]) {
    ensure(keys(side,['status','delivery']) && statuses.includes(side.status),'Invalid delivery task status');
    validateDelivery(side.delivery);
  }
  const {before,desired,action}=value;
  const oldRelease=before.delivery.releaseId;
  const nextRelease=desired.delivery.releaseId;
  const needsRelease = oldRelease!==nextRelease || releaseReady(before)!==releaseReady(desired);
  const releaseIds = needsRelease ? [...new Set([oldRelease,nextRelease].filter(Boolean))] : [];
  ensure(keys(value.releasePeers,releaseIds),'Release peers must match the changed gate or assignment');
  for(const [key,peer] of Object.entries(value.releasePeers)){
    ensure(keys(peer,['revision','epoch']) && Number.isSafeInteger(peer.revision) && peer.revision>=1 &&
      epoch(peer.epoch) && (key!==oldRelease||peer.epoch===before.delivery.releaseEpoch) &&
      (key!==nextRelease||peer.epoch===desired.delivery.releaseEpoch),'Invalid release peer basis');
  }
  ensure(oldRelease!==nextRelease || before.delivery.releaseEpoch===desired.delivery.releaseEpoch,'Release generation changed');
  const required = new Set();
  const previous = before.delivery.sprintId;
  const next = desired.delivery.sprintId;
  if(previous!==next || (before.status==='Done')!==(desired.status==='Done')){
    if(previous)required.add(previous);
    if(next)required.add(next);
  }
  ensure(keys(value.peers,[...required]),'Sprint peers must match the changed assignment or progress');
  for(const [key,peer] of Object.entries(value.peers)){
    ensure(keys(peer,['revision','epoch']) && Number.isSafeInteger(peer.revision) && peer.revision>=1 &&
      epoch(peer.epoch) && (key!==previous||peer.epoch===before.delivery.sprintEpoch) &&
      (key!==next||peer.epoch===desired.delivery.sprintEpoch),'Invalid sprint peer basis');
  }
  ensure(required.size+releaseIds.length<=2 && !(previous!==next && oldRelease!==nextRelease),
    'Change one delivery assignment at a time');
  ensure(previous!==next || before.delivery.sprintEpoch===desired.delivery.sprintEpoch,'Sprint generation changed');
  const fencedData = ({verified,merged,...rest})=>rest;
  const task={...desired.delivery,tests:desired.delivery.checks};
  if(action==='patch'){
    ensure(!desired.delivery.verified&&!desired.delivery.merged&&stable(before)!==stable(desired),
      'Edited evidence must clear verification');
  }else{
    ensure(['verify','merge'].includes(action) &&
      stable(fencedData(before.delivery))===stable(fencedData(desired.delivery)) && desired.status==='Done' &&
      desired.delivery.verified && canVerify(task),'Verification requires passing evidence');
    ensure(action==='verify' ? !desired.delivery.merged :
      before.status==='Done' && before.delivery.verified && desired.delivery.merged && canMerge(task),'Invalid merge assertion');
  }
  return JSON.parse(stable(value));
}

function planDelivery(intent, current) {
  const revision=Math.max(current?.edit?.revision??1,current?.lifecycle?.revision??1);
  const old={status:current?.data?.status,delivery:current?.delivery??initialDelivery};
  const edit={version:2,revision:intent.revision+1,baseRevision:intent.revision,actor:intent.actor,id:intent.mutationId,
    projectEpoch:intent.projectEpoch,taskEpoch:intent.taskEpoch,action:intent.action,
    peers:Object.fromEntries(Object.entries(intent.peers).map(([key,peer])=>[key,peer.epoch])),
    releasePeers:Object.fromEntries(Object.entries(intent.releasePeers).map(([key,peer])=>[key,peer.epoch]))};
  const conflict=()=>{throw Object.assign(Error('Review the original delivery edit'),{code:'conflict'});};
  if(current?.kind!=='task'||current?.key!=='task-'+intent.taskId||current?.data?.id!==intent.taskId||
    incarnation(current?.lifecycle).epoch!==intent.taskEpoch)conflict();
  if(current.edit?.id===intent.mutationId){
    if(revision!==edit.revision||stable(current.edit)!==stable(edit)||stable(old)!==stable(intent.desired))conflict();
    return {outcome:'duplicate',revision};
  }
  if(revision!==intent.revision||stable(old)!==stable(intent.before))conflict();
  return {outcome:'write',revision:edit.revision,fields:{
    data:{...current.data,status:intent.desired.status},delivery:intent.desired.delivery,edit,
  }};
}
function planSprintPeer(intent, key, current, stamp, replay) {
  const peer=intent.peers[key];
  const nextAssigned=intent.desired.delivery.sprintId===key;
  const oldAssigned=intent.before.delivery.sprintId===key;
  const nextDone=intent.desired.status==='Done';
  const oldDone=intent.before.status==='Done';
  const conflict=()=>ensure(false,'Review the original sprint membership edit','conflict');
  if(current?.kind!=='sprint'||current.id!==key||current.projectId!==intent.projectId||
    incarnation(current.lifecycle).epoch!==peer.epoch)conflict();
  // A completed sprint only accepts an existing historical pointer as a basis.
  // Later task edits or reassignment leave the frozen sprint untouched.
  if(current.data.state==='completed'){
    if(!oldAssigned||current.revision!==peer.revision)conflict();
    return undefined;
  }
  const lastMutation={id:intent.mutationId,actor:intent.actor,baseRevision:peer.revision,
    projectEpoch:intent.projectEpoch,rowEpoch:peer.epoch,action:'sprint-member',
    references:{['task-'+intent.taskId]:intent.taskEpoch}};
  if(replay){
    if(current.revision!==peer.revision+1||stable(current.lastMutation)!==stable(lastMutation)||
      (nextAssigned ? current.data.members[intent.taskId]!==nextDone : Object.hasOwn(current.data.members,intent.taskId)))conflict();
    return undefined;
  }
  if(current.revision!==peer.revision ||
    (oldAssigned ? current.data.members[intent.taskId]!==oldDone : Object.hasOwn(current.data.members,intent.taskId)))conflict();
  const members={...current.data.members};
  if(nextAssigned)members[intent.taskId]=nextDone;
  else delete members[intent.taskId];
  const total=Object.keys(members).length;
  ensure(total<=100,'A sprint supports at most 100 tasks');
  const remaining=Object.values(members).filter(done=>!done).length;
  const data={...current.data,members,total,remaining};
  if(data.state==='active' && (total!==current.data.total||remaining!==current.data.remaining)){
    data.history=sprintHistoryUpdate(current.data.history,data,stamp);
  }
  return {data,revision:peer.revision+1,projectEpoch:intent.projectEpoch,updatedAt:stamp,lastMutation};
}

function releaseReady({status,delivery}) {
  return status==='Done' && delivery.merged && canMerge({...delivery,tests:delivery.checks});
}

function validateRelease(data) {
  ensure(keys(data,['name','status','repo','version','mainSha','notes','members','total','ready','lastReleasedAt']) &&
    text(data.name,180,true) && ['Planned','Testing','Ready','Released'].includes(data.status) &&
    text(data.repo,120) && text(data.version,40) && text(data.mainSha,120) &&
    text(data.notes,3000),'Invalid release fields');
  ensure(data.members && typeof data.members==='object' && !Array.isArray(data.members),'Invalid release members');
  const members=Object.entries(data.members);
  ensure(members.length<=100 && members.every(([key,ready])=>!!id(key)&&typeof ready==='boolean') &&
    data.total===members.length && data.ready===members.filter(([,ready])=>ready).length,'Invalid release gate counts');
  if(data.lastReleasedAt!==null)ensure(Number.isSafeInteger(data.lastReleasedAt?.seconds) &&
    Number.isSafeInteger(data.lastReleasedAt?.nanoseconds) && data.lastReleasedAt.nanoseconds>=0 &&
    data.lastReleasedAt.nanoseconds<1e9,'Invalid release timestamp');
  if(['Ready','Released'].includes(data.status)){
    ensure(data.total>0 && data.ready===data.total && data.mainSha.trim(),'Release evidence is incomplete');
  }
}

function planReleasePeer(intent,key,current,replay) {
  const peer=intent.releasePeers[key];
  const nextAssigned=intent.desired.delivery.releaseId===key;
  const oldAssigned=intent.before.delivery.releaseId===key;
  const oldReady=releaseReady(intent.before);
  const nextReady=releaseReady(intent.desired);
  const conflict=()=>ensure(false,'Review the original release membership edit','conflict');
  if(current?.kind!=='release'||current.id!==key||current.projectId!==intent.projectId||
    incarnation(current.lifecycle).epoch!==peer.epoch)conflict();
  const lastMutation={id:intent.mutationId,actor:intent.actor,baseRevision:peer.revision,projectEpoch:intent.projectEpoch,
    rowEpoch:peer.epoch,action:'release-member',references:{['task-'+intent.taskId]:intent.taskEpoch}};
  if(replay){
    if(current.revision!==peer.revision+1||stable(current.lastMutation)!==stable(lastMutation)||
      (nextAssigned ? current.data.members[intent.taskId]!==nextReady : Object.hasOwn(current.data.members,intent.taskId)))conflict();
    return undefined;
  }
  if(current.revision!==peer.revision||
    (oldAssigned ? current.data.members[intent.taskId]!==oldReady : Object.hasOwn(current.data.members,intent.taskId)))conflict();
  const members={...current.data.members};
  if(nextAssigned)members[intent.taskId]=nextReady;
  else delete members[intent.taskId];
  const total=Object.keys(members).length;
  const ready=Object.values(members).filter(Boolean).length;
  const status=['Ready','Released'].includes(current.data.status)&&(total===0||ready!==total)?'Testing':current.data.status;
  const data={...current.data,members,total,ready,status};
  validateRelease(data);
  return {data,revision:peer.revision+1,projectEpoch:intent.projectEpoch,lastMutation};
}

module.exports={initialDelivery,normalizeDeliveryIntent,planDelivery,planSprintPeer,planReleasePeer,validateDelivery,validateRelease,releaseReady};
