// /src/cloud/spark/governanceBackup.cjs
'use strict';

const {id, incarnation} = require('./model.cjs');
const {stable} = require('./canvasModel.cjs');
const {digest,decodeProject} = require('./publicationModel.cjs');
const {governanceKey,validateData} = require('./governanceModel.cjs');
const {validateDelivery,releaseReady} = require('./governanceDelivery.cjs');
const {sprintHistory} = require('./governanceSprint.cjs');
const {utf8Bytes} = require('../../store/importFiles.cjs');

const FORMAT = 'milvayo.spark.governance.v1';
const MAX_ROWS = 1000;
const MAX_BYTES = 8 * 1024 * 1024;

function requireBackup(condition, detail) {
  if(!condition)throw Error('Invalid governance backup ' + detail);
}
function timestamp(value) {
  requireBackup(value && Number.isSafeInteger(value.seconds) && value.seconds>=-62135596800 &&
    value.seconds<=253402300799 && Number.isInteger(value.nanoseconds) &&
    value.nanoseconds>=0 && value.nanoseconds<1e9,'timestamp');
  return {seconds:value.seconds,nanoseconds:value.nanoseconds};
}
function portableLifecycle(value) {
  incarnation(value);
  id(value.operationId);
  id(value.actorUid);
  return {...value,changedAt:timestamp(value.changedAt)};
}

function governanceArchive(project, tasks, rows, control) {
  const projectId=id(project.id);
  requireBackup(project.protocol===2 && project.editVersion===1 && project.state==='published','project scope');
  return verifyPayload({
    project:{id:projectId,name:project.name,provenance:project.migrationId,
      lifecycle:project.lifecycle?portableLifecycle(project.lifecycle):null},
    typedRecords:tasks.map(row=>({...row,...(row.lifecycle?{lifecycle:portableLifecycle(row.lifecycle)}:{})})),
    governanceRecords:rows.map(row=>({...row,createdAt:timestamp(row.createdAt),updatedAt:timestamp(row.updatedAt),
      ...(row.lifecycle?{lifecycle:portableLifecycle(row.lifecycle)}:{}),
      data:row.kind==='sprint'?{...row.data,startedAt:row.data.startedAt?timestamp(row.data.startedAt):null,
        completedAt:row.data.completedAt?timestamp(row.data.completedAt):null,history:sprintHistory(row.data.history)}:
        row.kind==='release'?{...row.data,lastReleasedAt:row.data.lastReleasedAt?timestamp(row.data.lastReleasedAt):null}:row.data})),
    sprintControl:control??null,
  });
}

function verifyPayload(payload) {
  const {project,typedRecords,governanceRecords,sprintControl}=payload;
  id(project.id);
  requireBackup(typeof project.name==='string' && /^[a-f0-9]{64}$/.test(project.provenance),'project metadata');
  if(project.lifecycle)portableLifecycle(project.lifecycle);
  requireBackup(Array.isArray(typedRecords)&&Array.isArray(governanceRecords)&&
    typedRecords.length+governanceRecords.length<=MAX_ROWS && utf8Bytes(stable(payload))<=MAX_BYTES,'capacity');
  const ordered=(rows,key)=>rows.every((row,index)=>index===0||key(rows[index-1])<key(row));
  requireBackup(ordered(typedRecords,row=>row.key)&&ordered(governanceRecords,row=>governanceKey(row.kind,row.id)),'record order');
  for(const row of typedRecords){
    if(row.lifecycle)portableLifecycle(row.lifecycle);
    if(row.delivery){
      requireBackup(row.kind==='task','delivery scope');
      validateDelivery(row.delivery);
    }
  }
  const canonical=typedRecords.map(({key,kind,order,data})=>({key,kind,order,data}));
  // The older typed model owns validation of the publication families.
  decodeProject(project.id,[...canonical].sort((a,b)=>a.kind===b.kind?a.order-b.order:
    ['settings','board','task'].indexOf(a.kind)-['settings','board','task'].indexOf(b.kind)));
  const byKey=new Map();
  for(const row of governanceRecords){
    requireBackup(row.projectId===project.id && row.governanceVersion===1 &&
      Number.isSafeInteger(row.revision)&&row.revision>=1,'row scope');
    id(row.creatorUid);
    id(row.lastMutation.id);
    id(row.lastMutation.actor);
    timestamp(row.createdAt);
    timestamp(row.updatedAt);
    if(row.lifecycle)portableLifecycle(row.lifecycle);
    const data=row.kind==='sprint'?{...row.data,history:Object.fromEntries(row.data.history.map((event,index)=>[String(index),event]))}:row.data;
    validateData(row.kind,data);
    byKey.set(governanceKey(row.kind,row.id),row);
  }
  const active=governanceRecords.filter(row=>row.kind==='sprint'&&row.data.state==='active');
  requireBackup(active.length<=1 && (sprintControl?.activeId??'')===(active[0]?.id??''),'active sprint control');
  const tasks=new Map(typedRecords.filter(row=>row.kind==='task').map(row=>[row.data.id,row]));
  const childCounts=new Map();
  for(const row of governanceRecords){
    const d=row.data;
    if(row.kind==='pm-field')requireBackup(byKey.has('pm-doc-'+d.docKey),'PM header');
    if(row.kind==='wbs'){
      const parent=d.parent==='w0'?null:byKey.get('wbs-'+d.parent);
      requireBackup(d.parent==='w0'?d.depth===1:parent&&parent.data.depth+1===d.depth,'WBS parent');
      if(parent&&incarnation(row.lifecycle).state==='active'){
        requireBackup(incarnation(parent.lifecycle).state==='active','active WBS parent');
        childCounts.set(parent.id,(childCounts.get(parent.id)??0)+1);
      }
    }
    if(row.kind==='message'){
      if(d.taskId)requireBackup(tasks.has(d.taskId)&&d.taskEpoch<=incarnation(tasks.get(d.taskId).lifecycle).epoch,'message task');
      if(d.parentMessageId){
        const parent=byKey.get('message-'+d.parentMessageId);
        requireBackup(parent&&parent.id!==row.id&&d.parentEpoch<=incarnation(parent.lifecycle).epoch,'discussion parent');
      }
    }
    if(row.kind==='reminder')requireBackup(tasks.has(d.taskId),'reminder task');
    if(row.kind==='sprint'||row.kind==='release'){
      for(const [key,flag] of Object.entries(d.members)){
        const task=tasks.get(key);
        requireBackup(task,'delivery member task');
        if(row.kind==='sprint'&&d.state==='completed')continue;
        requireBackup(task.delivery?.[row.kind+'Id']===row.id&&
          task.delivery[row.kind+'Epoch']===incarnation(row.lifecycle).epoch&&
          flag===(row.kind==='sprint'?task.data.status==='Done':releaseReady({status:task.data.status,delivery:task.delivery})),
          'delivery membership proof');
      }
    }
  }
  for(const row of governanceRecords){
    if(row.kind==='wbs')requireBackup(row.data.activeChildCount===(childCounts.get(row.id)??0),'WBS child count');
  }
  for(const task of tasks.values()){
    if(!task.delivery)continue;
    for(const kind of ['phase','sprint','release']){
      const key=task.delivery[kind+'Id'];
      if(!key)continue;
      const target=byKey.get(kind+'-'+key);
      requireBackup(target&&task.delivery[kind+'Epoch']<=incarnation(target.lifecycle).epoch,'delivery reference');
      if(kind!=='phase')requireBackup(Object.hasOwn(target.data.members,task.data.id),'delivery reverse membership');
    }
  }
  return payload;
}

function encodeGovernanceBackup(project,tasks,rows,control) {
  const payload=governanceArchive(project,tasks,rows,control);
  return stable({format:FORMAT,payload,checksum:digest(payload)});
}
function verifyGovernanceBackup(text) {
  requireBackup(typeof text==='string'&&utf8Bytes(text)<=MAX_BYTES+512,'file size');
  const archive=JSON.parse(text);
  requireBackup(archive?.format===FORMAT&&Object.keys(archive).length===3&&digest(archive.payload)===archive.checksum,
    'checksum');
  return verifyPayload(archive.payload);
}
module.exports={encodeGovernanceBackup,verifyGovernanceBackup,MAX_ROWS,MAX_BYTES};
