// /src/cloud/spark/lifecycle.cjs
'use strict';

const { id, incarnation } = require('./model.cjs');

function projectProjection(projectId, record) {
  if (!record || record.unknown || (record.id !== undefined && record.id !== projectId) ||
      !['owner', 'manager', 'contributor', 'commenter', 'viewer'].includes(record.role) ||
      ![undefined, 1].includes(record.editVersion)) return null;
  try {
    id(projectId);
    incarnation(record.lifecycle);
    const revision = record.revision ?? record.lifecycle?.revision ??
      (record.lifecycle === undefined ? 1 : undefined);
    if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 1)) return null;
    return { ...record, id: projectId, revision };
  } catch { return null; }
}

function transitionIntent({ projectId, taskId, actor, mutationId, kind, editVersion, epoch, revision, projectEpoch }) {
  if (!['tombstone', 'restore'].includes(kind) ||
      !Number.isSafeInteger(epoch) || epoch < 0 || epoch === Number.MAX_SAFE_INTEGER ||
      !Number.isSafeInteger(revision) || revision < 1 || revision === Number.MAX_SAFE_INTEGER ||
      (projectEpoch !== undefined && (!Number.isSafeInteger(projectEpoch) || projectEpoch < 0 || taskId === undefined)) ||
      (editVersion !== undefined && (editVersion !== 1 || taskId === undefined))) {
    throw Error('Invalid lifecycle intent');
  }
  return {
    kind, projectId: id(projectId), actor: id(actor), mutationId: id(mutationId), epoch, revision,
    ...(projectEpoch === undefined ? {} : { projectEpoch }),
    ...(taskId === undefined ? {} : { taskId: id(taskId) }),
    ...(editVersion === undefined ? {} : { editVersion }),
  };
}

function capturedEpochs(root, parent) {
  if (!root || !parent) return null;
  const project = incarnation(root.lifecycle);
  const target = incarnation(parent.lifecycle);
  if (project.state !== 'active' || target.state !== 'active') return null;
  return { projectEpoch: project.epoch, parentEpoch: target.epoch };
}

function matchesEpochs(root, parent, expected) {
  const current = capturedEpochs(root, parent);
  if (!current) return false;
  if (expected === undefined) return current.projectEpoch === 0 && current.parentEpoch === 0;
  return current.projectEpoch === expected?.projectEpoch && current.parentEpoch === expected?.parentEpoch;
}

// Called with the authoritative target for the intent's exact record path.
function planTransition(record, input) {
  const intent = transitionIntent(input);
  const review = { outcome: 'review' };
  if (!record || record.id !== (intent.taskId ?? intent.projectId) ||
      (intent.taskId !== undefined &&
        (record.projectId !== intent.projectId || record.editVersion !== intent.editVersion))) return review;
  const marker = record.lifecycle;
  const current = incarnation(marker);
  const state = intent.kind === 'tombstone' ? 'tombstoned' : 'active';
  const revision = intent.revision + 1;
  const epoch = intent.epoch + 1;
  if (marker?.operationId === intent.mutationId) {
    return marker.actorUid === intent.actor && current.state === state &&
      current.epoch === epoch && record.revision === revision
      ? { outcome: 'duplicate', confirmedRevision: revision } : review;
  }
  if (current.epoch !== intent.epoch || record.revision !== intent.revision || current.state === state) return review;
  return {
    outcome: 'write', confirmedRevision: revision,
    lifecycle: { state, epoch, operationId: intent.mutationId, actorUid: intent.actor },
  };
}

function epochFields(value, keys = ['projectEpoch', 'parentEpoch']) {
  const fields = {};
  for (const key of keys) {
    const epoch = value[key];
    if (epoch === undefined) continue;
    if (!Number.isSafeInteger(epoch) || epoch < 0) throw Error('Invalid lifecycle epoch');
    fields[key] = epoch;
  }
  return fields;
}

function referenceState(records, key, { complete = false, accessible = true } = {}) {
  if (!accessible) return 'inaccessible';
  const record = records.get(key);
  if (!record) return complete ? 'missing' : 'unresolved';
  return incarnation(record.lifecycle).state === 'active' ? 'active' : 'archived';
}

module.exports = { incarnation, projectProjection, transitionIntent, planTransition, capturedEpochs, matchesEpochs, epochFields, referenceState };
