// /src/cloud/spark/publicationStage.cjs
'use strict';

const { id } = require('./model.cjs');
const { planPublication, compactManifest, compactProfile, terminalCommitment, compactId } = require('./publicationModel.cjs');
const { planMigration } = require('./migrationStage.cjs');

const digest = /^[a-f0-9]{64}$/;
const active = new Set();

async function preparePublicationStage({ scope, storage, acquireWriter, openStage, projectId, source, resume, recovery, compact, editable = false }) {
  const key = 'milvayo:spark:publication:' + scope.key + ':' + id(projectId);
  const pointerKey = key + (compact ? ':compact:v1' : ':v1');
  scope.assertCurrent();
  if (active.has(key)) throw Error('Publication is already open for this project');
  active.add(key);
  let release;
  let handedOff = false;
  async function close() {
    if (!active.has(key) || release === null) return;
    const unlock = release;
    release = null;
    try { await unlock?.(); } finally { active.delete(key); }
  }
  async function read(key) {
    scope.assertCurrent();
    const value = await storage.getItem(key);
    scope.assertCurrent();
    return value;
  }
  async function write(key, value) {
    scope.assertCurrent();
    await storage.setItem(key, value);
    scope.assertCurrent();
  }
  function checkPlan(plan, migrationId) {
    if (plan.projectId !== projectId || (migrationId && migrationId !== plan.migrationId)) {
      throw Error('Choose the exact original archive for this publication');
    }
  }

  try {
    release = await acquireWriter(key);
    scope.assertCurrent();
    if (compact) {
      const raw = await read(pointerKey);
      let binding = raw == null ? null : JSON.parse(raw);
      if (binding && (binding.version !== 1 || binding.protocol !== compactProfile ||
          binding.sourceId !== projectId || !digest.test(binding.stageId) ||
          !digest.test(binding.archiveDigest) || !digest.test(binding.migrationId) ||
          !digest.test(binding.commitment) || typeof binding.ready !== 'boolean')) {
        throw Error('Compact publication binding is invalid');
      }
      if (compact.newAttempt && (recovery || resume)) throw Error('Choose one publication action');
      if (!binding && resume && !recovery) throw Error('No compact publication binding');
      if (binding && !resume && !recovery && !compact.newAttempt) throw Error('Resume the existing compact publication');
      if (binding && recovery && binding.cloudId !== recovery.projectId) throw Error('A different compact attempt is already bound');
      if (binding && compact.newAttempt) {
        const previous = await compact.inspect(binding.cloudId);
        scope.assertCurrent();
        if (previous.state !== 'aborted' || previous.migrationId !== binding.migrationId ||
            previous.sourceId !== binding.sourceId || previous.commitment !== binding.commitment) {
          throw Error('Cancel the existing compact publication before starting another');
        }
        binding = null;
      }

      const archive = binding?.ready && !recovery
        ? await openStage(binding.stageId).exportVerified() : source();
      scope.assertCurrent();
      const plan = planPublication(archive, { compact: true });
      checkPlan(plan, recovery?.migrationId ?? binding?.migrationId);
      const local = planMigration(archive);
      const cloudId = binding?.cloudId ?? recovery?.projectId ?? compact.newCloudId();
      const manifest = compactManifest(cloudId, plan);
      const expectedCursor = recovery?.next === plan.rows.length
        ? terminalCommitment : manifest.segments.get(recovery?.next)?.head;
      if ((binding && (binding.stageId !== local.id || binding.archiveDigest !== archive.checksum ||
          binding.commitment !== manifest.commitment)) ||
          (recovery && (recovery.protocol !== compactProfile || recovery.sourceId !== projectId ||
          recovery.commitment !== manifest.commitment || recovery.total !== plan.rows.length ||
          !['importing', 'published'].includes(recovery.state) ||
          (recovery.state === 'published' && recovery.next !== plan.rows.length) ||
          !expectedCursor || recovery.cursor !== expectedCursor))) {
        throw Error('Choose the exact original archive for this publication');
      }
      if (!binding?.ready || recovery) {
        const next = { version: 1, protocol: compactProfile, sourceId: projectId, cloudId, stageId: local.id,
          archiveDigest: archive.checksum, migrationId: plan.migrationId, commitment: manifest.commitment };
        if (!binding?.ready) await write(pointerKey, JSON.stringify({ ...next, ready: false }));
        const stage = openStage(local.id);
        await stage.stage(local, { repair: Boolean(recovery) });
        scope.assertCurrent();
        const verified = await stage.exportVerified();
        scope.assertCurrent();
        if (verified.checksum !== archive.checksum) throw Error('Local archive verification failed');
        await write(pointerKey, JSON.stringify({ ...next, ready: true }));
      }
      handedOff = true;
      return { plan: { ...plan, cloudId, compact: manifest }, close };
    }

    const raw = await read(pointerKey);
    const legacy = await read(key);
    let pointer = raw === null || raw === undefined ? null : JSON.parse(raw);
    if (pointer && (pointer.version !== 1 || pointer.projectId !== projectId ||
        (pointer.editVersion !== undefined && pointer.editVersion !== 1) ||
        !digest.test(pointer.stageId) || !digest.test(pointer.migrationId) || typeof pointer.ready !== 'boolean')) {
      throw Error('Publication recovery pointer is invalid');
    }
    if (legacy != null && (!digest.test(legacy) || (pointer && pointer.stageId !== legacy))) {
      throw Error('Publication recovery pointer differs from the existing stage');
    }
    if ((pointer || legacy) && !resume) throw Error('Resume the original staged publication');
    if (!pointer && !legacy && resume && !recovery) throw Error('No staged publication. Recover using the shared project ID and original archive');

    const editVersion = recovery?.editVersion ?? pointer?.editVersion ?? (editable ? 1 : undefined);
    if (recovery && pointer && recovery.editVersion !== pointer.editVersion) throw Error('Publication mode changed');

    let plan;
    // A ready stage is the selected source. The current workspace may have changed.
    if ((pointer?.ready || legacy) && !recovery) {
      const archive = await openStage(pointer?.stageId ?? legacy).exportVerified();
      scope.assertCurrent();
      plan = planPublication(archive);
      checkPlan(plan, pointer?.migrationId);
      if (!pointer) {
        pointer = { version: 1, projectId, stageId: legacy, migrationId: plan.migrationId, ready: true };
        await write(pointerKey, JSON.stringify(pointer));
      }
      if (legacy == null) await write(key, pointer.stageId);
    } else {
      const archive = source();
      plan = planPublication(archive);
      checkPlan(plan, recovery?.migrationId ?? pointer?.migrationId);
      const local = planMigration(archive);
      if ((pointer && pointer.stageId !== local.id) || (legacy && legacy !== local.id)) {
        throw Error('Choose the exact original archive for this publication');
      }
      pointer = { version: 1, projectId, stageId: local.id, migrationId: plan.migrationId, ready: false,
        ...(editVersion === 1 ? { editVersion } : {}) };
      await write(pointerKey, JSON.stringify(pointer));
      const stage = openStage(local.id);
      await stage.stage(local, { repair: Boolean(recovery) });
      scope.assertCurrent();
      const verified = await stage.exportVerified();
      scope.assertCurrent();
      if (verified.checksum !== archive.checksum) throw Error('Local archive verification failed');
      await write(pointerKey, JSON.stringify({ ...pointer, ready: true }));
      // A ready pointer remains usable by the released protocol-2 application.
      await write(key, local.id);
    }

    handedOff = true;
    return { plan: { ...plan, ...(editVersion === 1 ? { editVersion } : {}) }, close };
  } finally {
    if (!handedOff) await close();
  }
}

async function openPublicationSession({ api, remoteId, compact, ...options }) {
  options.scope.assertCurrent();
  const recoveryId = remoteId ?? (compact ? options.recovery?.projectId : undefined);
  const recovery = recoveryId != null
    ? await api.recovery(compact ? compactId(recoveryId) : id(recoveryId)) : options.recovery;
  options.scope.assertCurrent();
  if (recovery?.protocol === compactProfile && !compact) throw Error('Compact publication is disabled');
  let projectId = recovery?.projectId ?? options.projectId;
  if (recoveryId && recovery?.projectId !== recoveryId) throw Error('Publication identity differs from the remote attempt');
  if (compact && recovery) {
    if (recovery.protocol !== compactProfile) throw Error('Not a compact publication');
    projectId = id(recovery.sourceId);
    if (projectId === compactId(recovery.projectId)) throw Error('Distinct cloud project ID required');
    if (options.projectId != null && options.projectId !== projectId) {
      throw Error('Choose the exact original archive for this publication');
    }
  }
  const draft = await preparePublicationStage({
    ...options, recovery, projectId,
    compact: compact && { ...compact, inspect: api.recovery },
  });
  try {
    return { ...api.preparePlan(draft.plan), close: draft.close };
  } catch (error) {
    await draft.close();
    throw error;
  }
}

module.exports = { preparePublicationStage, openPublicationSession };
