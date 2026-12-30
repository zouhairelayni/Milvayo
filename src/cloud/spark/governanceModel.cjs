// /src/cloud/spark/governanceModel.cjs
'use strict';

const {id, canonicalText, incarnation} = require('./model.cjs');
const {stable} = require('./canvasModel.cjs');
const {utf8Bytes} = require('../../store/importFiles.cjs');

const {validateRelease} = require('./governanceDelivery.cjs');
const {validateSprint, sprintHistoryUpdate} = require('./governanceSprint.cjs');
const {pmFields} = require('./governanceSchemas.cjs');
const documentKeys = Object.keys(pmFields);
const currencies = ['USD','EUR','GBP','CAD','AUD','NZD','CHF'];
const MAX_SAFE_EPOCH = Number.MAX_SAFE_INTEGER - 1;
const schemas = Object.freeze({
  wbs: {name:-300,owner:120,hours:[0,10000000],note:2000,parent:'id',depth:[1,3],activeChildCount:[0,500]},
  sprint: null,
  release: null,
  info: {code: 100, sponsor: 150, manager: 150, customer: 150,
    phase: ['Initiating','Planning','Executing','Monitoring and controlling','Closing'],
    health: ['On track','At risk','Off track'], objective: 3000, start: 'date', end: 'date'},
  'budget-config': {currency: currencies, contingencyBps: [0, 10000]},
  'budget-line': {category: 150, currency: currencies, planned: [0, 10 ** 12],
    committed: [0, 10 ** 12], actual: [0, 10 ** 12]},
  'pm-field': null,
  'pm-doc': {status: ['Not started','Draft','In review','Approved']},
  change: {message: -3000},
  reminder: {taskId:'id',date:'date-required',note:500,done:'flag'},
  message: {body:-4000,taskId:'optional-id',taskEpoch:[0,MAX_SAFE_EPOCH],mentions:'mentions',
    actorUid:'id',parentMessageId:'optional-id',parentEpoch:[0,MAX_SAFE_EPOCH]},
  risk: {title: -300, category: 80, type: ['Threat', 'Opportunity'], prob: [1, 5], impact: [1, 5],
    strategy: 80, response: 2000, owner: 150, status: 80},
  phase: {name: -180, stage: ['Development', 'Testing', 'Production'], description: 4000, goal: 4000, exit: 4000},
  schema: {name: -180, description: 12000, content: 20000},
  api: {name: -180, description: 12000},
  playbook: {name: -180, description: 12000},
});
const MAX_REVISION = Number.MAX_SAFE_INTEGER;

function requireValid(condition, field) {
  if (!condition) throw Object.assign(Error('Invalid governance ' + field), {code: 'invalid-argument'});
}

function exactFields(value, keys) {
  requireValid(value && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)), 'fields');
}

function governanceKey(kind, recordId) {
  requireValid(Object.hasOwn(schemas, kind), 'record kind');
  requireValid(!['info','budget-config'].includes(kind) || recordId === 'main', 'singleton id');
  requireValid(kind !== 'wbs' || recordId !== 'w0', 'virtual WBS root');
  requireValid(kind !== 'pm-doc' || documentKeys.includes(recordId), 'document key');
  return id(kind + '-' + id(recordId));
}

function calendarDate(value) {
  if (value === '') return true;
  if (typeof value !== 'string' || !/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateFields(data, schema) {
  exactFields(data, Object.keys(schema));
  for (const [field, constraint] of Object.entries(schema)) {
    const value = data[field];
    const valid = constraint === 'id' ? !!id(value) :
      constraint === 'optional-id' ? value === '' || !!id(value) :
      constraint === 'flag' ? typeof value === 'boolean' :
      constraint === 'mentions' ? Array.isArray(value) && value.length <= 3 &&
        new Set(value).size === value.length && value.every(uid=>!!id(uid)) :
      constraint === 'date' || constraint === 'date-required' ? calendarDate(value) && (constraint==='date'||value!=='') :
      typeof constraint === 'number' ?
      canonicalText(value, Math.abs(constraint), constraint < 0) && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(value) :
      typeof constraint[0] === 'number' ?
        Number.isSafeInteger(value) && value >= constraint[0] && value <= constraint[1] : constraint.includes(value);
    requireValid(valid, field);
  }
}

function pmFieldId(data) {
  return data.docKey + '-' + data.fieldKey + (data.itemId ? '-' + data.itemId : '');
}

function validateData(kind, data) {
  requireValid(Object.hasOwn(schemas, kind), 'record kind');
  if (kind === 'sprint') validateSprint(data);
  else if (kind === 'release') validateRelease(data);
  else if (kind === 'pm-field') {
    exactFields(data, ['docKey','fieldKey','itemId','value']);
    const doc = Object.hasOwn(pmFields, data.docKey) && pmFields[data.docKey];
    const section = doc && Object.hasOwn(doc, data.fieldKey) && doc[data.fieldKey];
    requireValid(section && (section.items ? !!id(data.itemId) : data.itemId === ''), 'PM section identity');
    validateFields(data.value, section.columns);
  } else validateFields(data, schemas[kind]);
  requireValid(kind !== 'info' || !data.start || !data.end || data.start <= data.end, 'date range');
  requireValid(utf8Bytes(stable(data)) <= (['sprint','release'].includes(kind) ? 96 : kind === 'pm-field' ? 48 : 32) * 1024, 'record size');
}

function governanceTaskKey(value) {
  return id('task-' + id(value));
}

function normalizeIntent(input) {
  const workElement = input?.recordKind === 'wbs';
  if(workElement && !Object.hasOwn(input,'parents'))input={...input,parents:{}};
  const sprintTransition = input?.recordKind === 'sprint' && ['start','finish'].includes(input.action);
  if (input && !Object.hasOwn(input, 'references')) input = {...input, references: {}};
  exactFields(input, ['kind', 'projectId', 'actor', 'mutationId', 'projectEpoch', 'recordKind',
    'recordId', 'revision', 'epoch', 'action', 'base', 'desired', 'references', ...(sprintTransition ? ['controlRevision'] : []), ...(workElement ? ['parents'] : [])]);
  const {kind, projectId, actor, mutationId, projectEpoch, recordKind, recordId, revision, epoch, action, base, desired} = input;
  requireValid(kind === 'governance' && (['create', 'patch', 'archive', 'restore'].includes(action) || sprintTransition), 'intent');
  [projectId, actor, mutationId].forEach(id);
  governanceKey(recordKind, recordId);
  requireValid([projectEpoch, revision, epoch].every(value => Number.isSafeInteger(value) &&
    value >= 0 && value < MAX_REVISION) && projectEpoch % 2 === 0, 'revision or epoch');
  requireValid(action === 'create' ? revision === 0 && epoch === 0 && base === null :
    revision > 0 && (action === 'restore') === (epoch % 2 === 1), 'record basis');
  requireValid(!['change','message'].includes(recordKind) || action !== 'patch', 'immutable record');
  if (base !== null) validateData(recordKind, base);
  validateData(recordKind, desired);
  if (sprintTransition) {
    requireValid(Number.isSafeInteger(input.controlRevision) && input.controlRevision >= 0 &&
      input.controlRevision < MAX_REVISION, 'sprint control revision');
    requireValid(base.state === (action === 'start' ? 'planned' : 'active') &&
      stable(base) === stable(desired), 'sprint transition basis');
  } else if (recordKind === 'sprint') {
    requireValid(desired.state === 'planned' && (base === null || base.state === 'planned') &&
      (action === 'patch' ? stable(base.members) === stable(desired.members) : desired.total === 0), 'sprint planning basis');
  }
  if (recordKind === 'release') {
    requireValid(action === 'create' ?
      desired.total === 0 && desired.status === 'Planned' && desired.lastReleasedAt === null :
      stable(base.members) === stable(desired.members) && stable(base.lastReleasedAt) === stable(desired.lastReleasedAt) &&
      (action === 'patch' || desired.total === 0), 'release basis');
  }
  if (recordKind === 'pm-field') {
    requireValid(recordId === pmFieldId(desired) && (base === null || recordId === pmFieldId(base)), 'PM record identity');
    const key = governanceKey('pm-doc', desired.docKey);
    exactFields(input.references, [key]);
    const parentEpoch = input.references[key];
    requireValid(Number.isSafeInteger(parentEpoch) && parentEpoch >= 0 && parentEpoch % 2 === 0, 'PM document generation');
  } else if(recordKind==='reminder'||recordKind==='message'){
    const expected={};
    if(desired.taskId)expected[governanceTaskKey(desired.taskId)]=desired.taskEpoch??input.references[governanceTaskKey(desired.taskId)];
    if(desired.parentMessageId)expected[governanceKey('message',desired.parentMessageId)]=desired.parentEpoch;
    requireValid(stable(expected)===stable(input.references) &&
      Object.values(expected).every(epoch=>Number.isSafeInteger(epoch)&&epoch>=0&&epoch%2===0),'discussion reference epochs');
    if(recordKind==='message'){
      requireValid((action!=='create'||desired.actorUid===actor) &&
        (desired.taskId||desired.taskEpoch===0) && (desired.parentMessageId||desired.parentEpoch===0) &&
        desired.parentMessageId!==recordId,'message identity');
    }else requireValid(!base||base.taskId===desired.taskId,'reminder task identity');
  } else if(workElement){
    requireValid(desired.parent!==recordId && (desired.parent==='w0')===(desired.depth===1), 'WBS parent');
    const previous=base?.parent;
    const changed=action==='patch' && previous!==desired.parent;
    requireValid(action==='patch' ?
      base.activeChildCount===desired.activeChildCount &&
        (changed ? base.activeChildCount===0 : base.depth===desired.depth) :
      desired.activeChildCount===0,'WBS leaf basis');
    const related=[...new Set([previous,desired.parent].filter(parent=>parent&&parent!=='w0'))];
    exactFields(input.references,related.map(parent=>'wbs-'+parent));
    const coupled=action!=='patch'||changed;
    exactFields(input.parents,coupled?related:[]);
    for(const parent of related){
      const generation=input.references['wbs-'+parent];
      requireValid(Number.isSafeInteger(generation)&&generation>=0&&generation%2===0,'WBS parent epoch');
      if(coupled)requireValid(Number.isSafeInteger(input.parents[parent])&&input.parents[parent]>=1 &&
        input.parents[parent]<MAX_REVISION,'WBS parent revision');
    }
  } else exactFields(input.references, []);
  requireValid(!['archive', 'restore'].includes(action) || stable(base) === stable(desired), 'lifecycle payload');
  return JSON.parse(stable(input));
}

function planWrite(intent, current, timestamp) {
  const {recordKind, recordId, projectId, revision, epoch, actor, mutationId, action, projectEpoch, base} = intent;
  const sprintTransition = action === 'start' || action === 'finish';
  const commitTime = current?.lastMutation?.id === mutationId ? current.updatedAt : timestamp;
  // Compare the persisted basis below. Preserve SDK timestamp values on the
  // verified row when sending a new transition.
  const priorData = current?.lastMutation?.id === mutationId ? base : current?.data ?? base;
  let desired = sprintTransition ? {...priorData,
    state: action === 'start' ? 'active' : 'completed',
    startedAt: action === 'start' ? commitTime : priorData.startedAt,
    completedAt: action === 'finish' ? commitTime : null,
    history: sprintHistoryUpdate(priorData.history, priorData, commitTime, {completion: action === 'finish'}),
  } : intent.desired;
  if(recordKind==='release' && action==='patch'){
    desired={...desired,lastReleasedAt:desired.status==='Released' && base.status!=='Released' ?
      commitTime : priorData.lastReleasedAt};
  }
  const nextRevision = revision + 1;
  const lifecycleAction = action === 'archive' || action === 'restore';
  const lastMutation = {id: mutationId, actor, baseRevision: revision, projectEpoch, rowEpoch: epoch, action, references: intent.references};
  const conflict = () => { throw Object.assign(Error('Governance record changed; review the original intent'), {code: 'conflict'}); };

  if (current) {
    if (current.governanceVersion !== 1 || current.id !== recordId || current.kind !== recordKind ||
      current.projectId !== projectId) conflict();
    const currentEpoch = incarnation(current.lifecycle).epoch;
    if (current.lastMutation?.id === mutationId) {
      if (current.revision !== nextRevision || current.projectEpoch !== projectEpoch ||
        currentEpoch !== epoch + Number(lifecycleAction) || stable(current.lastMutation) !== stable(lastMutation) ||
        stable(current.data) !== stable(desired) || (action === 'create' && current.creatorUid !== actor)) conflict();
      return {outcome: 'duplicate', revision: nextRevision};
    }
    if (action === 'create' || current.revision !== revision || currentEpoch !== epoch || stable(current.data) !== stable(base)) conflict();
  } else if (action !== 'create') conflict();

  const fields = {revision: nextRevision, projectEpoch, updatedAt: timestamp, lastMutation, data: desired};
  if (action === 'create') Object.assign(fields, {governanceVersion: 1, projectId, id: recordId, kind: recordKind,
    creatorUid: actor, createdAt: timestamp});
  if (lifecycleAction) fields.lifecycle = {epoch: epoch + 1, state: action === 'archive' ? 'tombstoned' : 'active',
    operationId: mutationId, actorUid: actor, changedAt: timestamp, revision: nextRevision};
  return {outcome: 'write', revision: nextRevision, fields};
}

function planWbsParent(intent,key,row,stamp,replay){
  const revision=intent.parents[key];
  const epoch=intent.references['wbs-'+key];
  const conflict=()=>{throw Object.assign(Error('Review the original WBS relationship'),{code:'conflict'});};
  if(row?.kind!=='wbs'||row.id!==key||row.projectId!==intent.projectId||incarnation(row.lifecycle).epoch!==epoch)conflict();
  const receipt={id:intent.mutationId,actor:intent.actor,baseRevision:revision,projectEpoch:intent.projectEpoch,
    rowEpoch:epoch,action:'wbs-count',references:{['wbs-'+intent.recordId]:intent.epoch}};
  if(replay){
    if(row.revision!==revision+1||stable(row.lastMutation)!==stable(receipt))conflict();
    return undefined;
  }
  if(row.revision!==revision)conflict();
  const before=intent.action!=='restore'&&intent.base?.parent===key;
  const after=intent.action!=='archive'&&intent.desired.parent===key;
  requireValid(before!==after && (!after||intent.desired.depth===row.data.depth+1), 'WBS membership');
  const data={...row.data,activeChildCount:row.data.activeChildCount+(after?1:-1)};
  validateData('wbs',data);
  return {data,revision:revision+1,projectEpoch:intent.projectEpoch,updatedAt:stamp,lastMutation:receipt};
}

function normalizePreferenceIntent(value) {
  exactFields(value,['kind','projectId','actor','mutationId','projectEpoch','revision','action','base','desired']);
  requireValid(value.kind==='governance-preference' && ['watch','read'].includes(value.action),'preference intent');
  [value.projectId,value.actor,value.mutationId].forEach(id);
  requireValid(Number.isSafeInteger(value.revision)&&value.revision>=0&&value.revision<MAX_REVISION&&
    Number.isSafeInteger(value.projectEpoch)&&value.projectEpoch>=0&&value.projectEpoch%2===0,'preference basis');
  for(const state of [value.base,value.desired]){
    exactFields(state,['watching','lastReadId','lastReadAt']);
    requireValid(typeof state.watching==='boolean','watch state');
    if(state.lastReadId==='')requireValid(state.lastReadAt===null,'read marker');
    else{
      governanceKey('message',state.lastReadId);
      const stamp=state.lastReadAt;
      requireValid(stamp && Number.isSafeInteger(stamp.seconds)&&Number.isSafeInteger(stamp.nanoseconds)&&
        stamp.nanoseconds>=0&&stamp.nanoseconds<1e9,'read timestamp');
    }
  }
  const {base,desired}=value;
  requireValid(value.action==='watch' ? base.lastReadId===desired.lastReadId&&
    stable(base.lastReadAt)===stable(desired.lastReadAt)&&base.watching!==desired.watching :
    base.watching===desired.watching&&desired.lastReadId!=='','preference mutation');
  return JSON.parse(stable(value));
}

function knownStaleGovernance(intent, project, rows) {
  if(project){
    const root=incarnation(project.lifecycle);
    if(root.state!=='active'||root.epoch!==intent.projectEpoch)return true;
  }
  const record=rows.find(row=>row.kind===intent.recordKind&&row.id===intent.recordId);
  if(record&&(record.revision!==intent.revision||incarnation(record.lifecycle).epoch!==intent.epoch))return true;
  return Object.entries(intent.references??{}).some(([key,epoch])=>{
    const peer=rows.find(row=>governanceKey(row.kind,row.id)===key);
    return !!peer&&(incarnation(peer.lifecycle).epoch!==epoch||
      intent.parents?.[peer.id]!==undefined&&intent.parents[peer.id]!==peer.revision);
  });
}

function governanceBudgetSummary(rows,complete) {
  const total={planned:0,committed:0,actual:0,complete};
  for(const row of rows){
    if(row.kind==='budget-line'&&incarnation(row.lifecycle).state==='active'){
      total.planned+=row.data.planned;
      total.committed+=row.data.committed;
      total.actual+=row.data.actual;
    }
  }
  return total;
}

module.exports = {schemas, governanceKey, normalizeIntent, validateData, pmFieldId, planWrite, planWbsParent, normalizePreferenceIntent,knownStaleGovernance,governanceBudgetSummary};
