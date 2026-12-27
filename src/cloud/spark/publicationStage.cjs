// /src/cloud/spark/publicationStage.cjs
'use strict';

const { id } = require('./model.cjs');
const { planPublication } = require('./publicationModel.cjs');
const { planMigration } = require('./migrationStage.cjs');

const digest = /^[a-f0-9]{64}$/;
const active = new Set();

async function preparePublicationStage({ scope, storage, acquireWriter, openStage, projectId, source, resume, recovery }) {
  const key = 'milvayo:spark:publication:' + scope.key + ':' + id(projectId);
  const pointerKey = key + ':v1';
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
    const raw = await read(pointerKey);
    const legacy = await read(key);
    let pointer = raw === null || raw === undefined ? null : JSON.parse(raw);
    if (pointer && (pointer.version !== 1 || pointer.projectId !== projectId ||
        !digest.test(pointer.stageId) || !digest.test(pointer.migrationId) || typeof pointer.ready !== 'boolean')) {
      throw Error('Publication recovery pointer is invalid');
    }
    if (legacy != null && (!digest.test(legacy) || (pointer && pointer.stageId !== legacy))) {
      throw Error('Publication recovery pointer differs from the existing stage');
    }
    if ((pointer || legacy) && !resume) throw Error('Resume the original staged publication');
    if (!pointer && !legacy && resume && !recovery) throw Error('No staged publication. Recover using the shared project ID and original archive');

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
      pointer = { version: 1, projectId, stageId: local.id, migrationId: plan.migrationId, ready: false };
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
    return { plan, close };
  } finally {
    if (!handedOff) await close();
  }
}

module.exports = { preparePublicationStage };
