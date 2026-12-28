// /src/cloud/spark/model.cjs
'use strict';

// Isolated Spark-v1 pilot: metadata and task records only. Do not project an
// existing Milvayo project into this deliberately narrow schema.
const { utf8Bytes } = require('../../store/importFiles.cjs');

const PROTOCOL = 1;
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const ROLES = ['viewer', 'commenter', 'contributor', 'manager'];
const MAX_MEMBERS = 32;
const MAX_TITLE = 240;
const fail = (message, code = 'invalid-argument') => {
  throw Object.assign(new Error(message), { code });
};
const plain = x => x !== null && typeof x === 'object' && !Array.isArray(x)
  && (Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null);
function id(v) {
  if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(v) || v === '__proto__' || v === 'constructor' || v === 'prototype' || /^__.*__$/.test(v)) fail('Invalid document ID');
  return v;
}
function title(v) {
  if (typeof v !== 'string' || v.length < 1 || v.length > MAX_TITLE || !v.trim()) fail('Invalid title');
  return v;
}
function priority(v) {
  if (!PRIORITIES.includes(v)) fail('Invalid priority');
  return v;
}
function memberRole(v) {
  if (!ROLES.includes(v)) fail('Invalid project role');
  return v;
}
function makeProject(projectId, ownerUid, name) {
  return { protocol: PROTOCOL, id: id(projectId), ownerUid: id(ownerUid), name: title(name), state: 'active', revision: 1, memberUids: [ownerUid], roles: {} };
}
function changeMember(project, actor, target, role) {
  if (!project || project.ownerUid !== actor) fail('Owner permission required', 'permission-denied');
  id(target);
  if (target === project.ownerUid) fail('Owner cannot be changed through member grants');
  const roles = { ...project.roles };
  if (role === null) delete roles[target];
  else roles[target] = memberRole(role);
  const memberUids = [project.ownerUid, ...Object.keys(roles).sort()];
  if (memberUids.length > MAX_MEMBERS) fail('Pilot member limit exceeded', 'resource-exhausted');
  return { roles, memberUids };
}
const statuses = ['Backlog', 'In progress', 'Validation', 'Done'];
function canonicalText(value, max, required = false) {
  return typeof value === 'string' && value.length <= max &&
    !/[\uD800-\uDFFF]/u.test(value) && (!required || value.trim().length > 0) &&
    utf8Bytes(value) <= max * 4;
}
function validPatch(patch, typed = false) {
  if (!plain(patch) || !Object.keys(patch).length || Object.keys(patch).some(k => !['title', 'priority', ...(typed ? ['description', 'status'] : [])].includes(k))) fail('Unsupported task edit');
  if (Object.hasOwn(patch, 'title')) {
    if (!typed) title(patch.title);
    else if (!canonicalText(patch.title, MAX_TITLE, true)) fail('Invalid title');
  }
  if (Object.hasOwn(patch, 'priority')) priority(patch.priority);
  if (Object.hasOwn(patch, 'description') && !canonicalText(patch.description, 12000)) fail('Invalid task description');
  if (Object.hasOwn(patch, 'status') && !statuses.includes(patch.status)) fail('Invalid task status');
  return { ...patch };
}
function makeTask(projectId, taskId, actor, name, prio, mutationId) {
  return { protocol: PROTOCOL, projectId: id(projectId), id: id(taskId), title: title(name), priority: priority(prio),
    revision: 1, lastMutation: { actor: id(actor), id: id(mutationId), patch: { title: name, priority: prio } } };
}
function makeCreateIntent(projectId, taskId, actor, name, prio, mutationId) {
  const record = makeTask(projectId, taskId, actor, name, prio, mutationId);
  return { kind: 'create', projectId: record.projectId, taskId: record.id, actor: record.lastMutation.actor,
    mutationId: record.lastMutation.id, desired: record.lastMutation.patch };
}
function incarnation(marker) {
  if (marker === undefined) return { state: 'active', epoch: 0 };
  if (!marker || !['active', 'tombstoned'].includes(marker.state) ||
      !Number.isSafeInteger(marker.epoch) || marker.epoch < 1 ||
      (marker.epoch % 2 === 1) !== (marker.state === 'tombstoned')) {
    fail('Invalid lifecycle marker', 'conflict');
  }
  return { state: marker.state, epoch: marker.epoch };
}

// Intent is persisted before sending by the existing caller's journal. Once an
// attempt possibly reached the backend, retry only the original immutable intent.
function makeIntent(base, actor, mutationId, changes) {
  if (!base || !Number.isSafeInteger(base.revision) || base.revision < 1) fail('Invalid base revision');
  const lifecycle = incarnation(base.lifecycle);
  if (lifecycle.state !== 'active') fail('Task is archived', 'conflict');
  const typed = base.editVersion === 1;
  const desired = validPatch(changes, typed), before = {};
  for (const k of Object.keys(desired)) {
    before[k] = validPatch({ [k]: base[k] }, typed)[k];
    if (before[k] === desired[k]) { delete before[k]; delete desired[k]; }
  }
  if (!Object.keys(desired).length) return null;
  return { projectId: id(base.projectId), taskId: id(base.id), actor: id(actor), mutationId: id(mutationId),
    baseRevision: base.revision, before, desired, ...(typed ? { editVersion: 1 } : {}),
    ...(lifecycle.epoch ? { taskEpoch: lifecycle.epoch } : {}) };
}
const sameMap = (a, b) => plain(a) && plain(b) &&
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => Object.hasOwn(b, k) && a[k] === b[k]);
function validateEditIntent(intent) {
  if (!Number.isSafeInteger(intent.baseRevision) || intent.baseRevision < 1 ||
      ![undefined, 1].includes(intent.editVersion)) fail('Invalid edit intent');
  const wanted = validPatch(intent.desired, intent.editVersion === 1);
  const before = validPatch(intent.before, intent.editVersion === 1);
  if (Object.keys(wanted).some(key => !Object.hasOwn(before, key)) ||
      Object.keys(wanted).length !== Object.keys(before).length) fail('Invalid edit base');
  for (const epoch of [intent.projectEpoch, intent.taskEpoch]) {
    if (epoch !== undefined && (!Number.isSafeInteger(epoch) || epoch < 0)) fail('Invalid edit epoch');
  }
}

function planPatch(current, intent, { uncertain = false } = {}) {
  if (!intent || !current || current.id !== intent.taskId || current.projectId !== intent.projectId || current.protocol !== PROTOCOL)
    fail('Task no longer available', 'conflict');
  const lifecycle = incarnation(current.lifecycle);
  if (lifecycle.state !== 'active' || (intent.taskEpoch === undefined ? 0 : intent.taskEpoch) !== lifecycle.epoch)
    fail('Task incarnation changed; review the original edit', 'conflict');
  const typed = current.editVersion === 1;
  if (intent.editVersion !== current.editVersion) fail('Stale edit schema', 'conflict');
  const wanted = validPatch(intent.desired, typed), before = validPatch(intent.before, typed);
  if (Object.keys(wanted).sort().join() !== Object.keys(before).sort().join() || !Number.isSafeInteger(intent.baseRevision) || intent.baseRevision < 1 ||
    !Number.isSafeInteger(current.revision) || current.revision < intent.baseRevision || current.revision >= Number.MAX_SAFE_INTEGER)
    fail('Invalid or stale intent', 'conflict');
  id(intent.actor); id(intent.mutationId);
  const last = current.lastMutation;
  const projectEpoch = intent.projectEpoch ?? 0;
  if (!Number.isSafeInteger(projectEpoch) || projectEpoch < 0) fail('Invalid project incarnation', 'conflict');
  if (last?.id === intent.mutationId && last.actor === intent.actor) {
    if ((last.projectEpoch ?? 0) !== projectEpoch || (last.taskEpoch ?? 0) !== lifecycle.epoch || !sameMap(last.patch, wanted) || (typed &&
        (last.baseRevision !== intent.baseRevision || !sameMap(last.before, before)))) fail('Mutation ID reused with a different payload', 'conflict');
    return { outcome: 'duplicate' };
  }
  // A later commit may have overwritten lastMutation. Never infer our earlier
  // write succeeded from current values, or replay an ambiguous intent.
  if (uncertain && current.revision !== intent.baseRevision) fail('Acknowledgment uncertain; review current data', 'needs-review');
  if (Object.keys(wanted).some(k => current[k] !== before[k])) fail('Concurrent change to edited field', 'conflict');
  return { outcome: 'write', data: { ...wanted, revision: current.revision + 1,
    lastMutation: { actor: intent.actor, id: intent.mutationId, patch: wanted,
      ...(projectEpoch ? { projectEpoch } : {}), ...(lifecycle.epoch ? { taskEpoch: lifecycle.epoch } : {}),
      ...(typed ? { version: 1, baseRevision: intent.baseRevision, before } : {}) } } };
}
module.exports = { PROTOCOL, MAX_MEMBERS, makeProject, changeMember, makeTask, makeCreateIntent, makeIntent, planPatch, validateEditIntent, id, memberRole, canonicalText, incarnation };
