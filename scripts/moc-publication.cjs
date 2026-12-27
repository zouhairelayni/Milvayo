// /scripts/moc-publication.cjs
'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { meter } = require('./moc-scenarios.cjs');
const { makeProject } = require('../src/domain/model.cjs');
const { migrationSourceFromWorkspace, planMigration, openMigrationStage } = require('../src/cloud/spark/migrationStage.cjs');
const { createSparkPilot } = require('../src/cloud/spark/transport.cjs');
const { createPublication } = require('../src/cloud/spark/publication.cjs');

const sizes = { small: 4, medium: 18, large: 64 };

async function publicationScenarios(env, sdk, samples) {
  const uid = 'moc-publication-owner';
  const projectId = 'demo-milvayo-spark';
  const scope = { uid, projectId, key: uid, assertCurrent() {} };
  const db = env.authenticatedContext(uid, { email_verified: true }).firestore();
  const measured = meter(sdk);
  const api = createPublication({ db, sdk: measured.sdk, scope, enableCompact: true });
  const rows = [];
  async function measure(name, run) {
    measured.reset();
    const start = performance.now();
    const result = await run();
    rows.push({ name, ...result?.measurement, mode: 'emulator', latencyMs: performance.now() - start, ...measured.snapshot() });
    return result;
  }
  async function stage(name, total, { deep = false, wide = false } = {}) {
    const project = makeProject({ id: name, name: 'Publication cost fixture',
      importedAt: '2026-01-01T00:00:00Z',
      boards: wide ? [{id:'extra-a',name:'Estación'}, {id:'extra-b',name:'Équipe'}] : [],
      tasks: Array.from({ length: total - (wide ? 4 : 2) }, (_, index) => ({
        id: 'task-' + index, title: 'Publication task',
        ...(deep && index % 40 !== 0 ? { parentId: 'task-' + (index - 1) } : {}),
        ...(wide ? { boardId: ['board-default','extra-a','extra-b'][index % 3],
          description: index === 0 ? '界'.repeat(12000) : '' } : {}),
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
      })) });
    const plan = planMigration(migrationSourceFromWorkspace({ projects: [project] }));
    const contents = new Map();
    const value = openMigrationStage({ id: plan.id, controller: { captureVerifiedScope: () => scope },
      acquireWriter: async () => () => {}, storage: {
        getItem: key => contents.get(key), setItem: (key, data) => contents.set(key, data),
      } });
    await value.stage(plan);
    return value;
  }

  async function whole(session, total) {
    let chunks = 0;
    let peakHeapBytes = process.memoryUsage().heapUsed;
    await session.begin();
    const before = measured.snapshot();
    let next = 0;
    while (next < total) {
      const result = await session.appendChunk(next);
      assert.equal(result.outcome, 'write');
      next = result.next;
      chunks++;
      peakHeapBytes = Math.max(peakHeapBytes, process.memoryUsage().heapUsed);
    }
    assert.equal(next, total);
    const after = measured.snapshot();
    assert.equal((await session.publish()).outcome, 'write');
    peakHeapBytes = Math.max(peakHeapBytes, process.memoryUsage().heapUsed);
    return { measurement: {
      records: total, chunks, sampledPeakHeapBytes: peakHeapBytes,
      checkpointUploadBytes: after.uploadPayloadBytes - before.uploadPayloadBytes,
      checkpointDownloadBytes: after.downloadPayloadBytes - before.downloadPayloadBytes,
      // Each row can require up to four checks plus two addressed-existence
      // checks. The readback queries refer to the root for authorization.
      estimatedRulesAccessUpperBound: 6 * total + measured.snapshot().queryRequests,
    } };
  }

  for (let sample = 0; sample < samples; sample++) {
    for (const [size, total] of Object.entries(sizes)) {
      const p = 'moc-publication-' + size + '-' + sample;
      const local = await stage(p, total);
      const importSession = await measure('migration-preflight-' + size, () => api.prepare(local));
      assert.equal(importSession.total, total);
      await measure('migration-manifest-' + size, () => importSession.begin());
      await measure('migration-checkpoints-' + size, async () => {
        for (let index = 0; index < total; index++) assert.equal((await importSession.append(index)).outcome, 'write');
      });
      if (size === 'small') {
        await measure('migration-interrupted-reopen', async () => {
          const reopened = await api.prepare(local);
          assert.equal((await reopened.progress()).next, total);
          assert.equal((await reopened.append(total - 1)).outcome, 'duplicate');
        });
      }
      await measure('migration-finalize-' + size, () => importSession.publish());
      await measure('migration-open-' + size, () => api.readProject(p));
    }
    for (const [size, total] of Object.entries(sizes)) {
      const p = 'moc-publication-chunk-' + size + '-' + sample;
      const session = await api.prepare(await stage(p, total));
      await session.begin();
      await measure('migration-chunk-checkpoints-' + size, async () => {
        let next = 0;
        while (next < total) {
          const result = await session.appendChunk(next);
          assert.equal(result.outcome, 'write');
          next = result.next;
        }
        assert.equal(next, total);
      });
      await session.publish();
    }
    for (const [size, total] of Object.entries(sizes)) {
      const local = await stage('publication-pair-' + size + '-' + sample, total);
      const v2 = await api.prepare(local);
      const compact = await api.prepareCompact(local, 'p3-' + randomUUID());
      await measure('migration-v2-total-' + size, () => whole(v2, total));
      await measure('migration-compact-total-' + size, () => whole(compact, total));
    }
    const cancelled = await api.prepare(await stage('moc-publication-abort-' + sample, sizes.small));
    await cancelled.begin();
    await cancelled.append(0);
    await cancelled.append(1);
    await measure('migration-abort', async () => {
      for (let step = 0; step < 4; step++) await cancelled.abort();
      assert.equal((await cancelled.progress()).state, 'aborted');
    });
    const recoveryId = 'moc-owner-recovery-' + sample;
    const lost = await api.prepare(await stage(recoveryId, sizes.small));
    await lost.begin();
    await lost.appendChunk(0);
    await measure('migration-owner-recovery', async () => {
      const { migrationId, next } = await api.recovery(recoveryId);
      assert.equal(next, 2);
      for (let step = 0; step < 4; step++) await api.abortById(recoveryId, migrationId);
      assert.equal((await api.recovery(recoveryId)).state, 'aborted');
    });
  }
  for (const compact of [false, true]) {
    const label = compact ? 'compact' : 'v2';
    const local = await stage('moc-chunk-cleanup-' + label, 6);
    const session = compact ? await api.prepareCompact(local, 'p3-' + randomUUID()) : await api.prepare(local);
    await session.begin();
    for (let next = 0; next < session.total;) next = (await session.appendChunk(next)).next;
    await measure('migration-chunk-cleanup-' + label, async () => {
      const { migrationId } = await api.recovery(session.projectId);
      for (let step = 0; step < 4; step++) await api.abortById(session.projectId, migrationId, { chunk: true });
      assert.equal((await api.recovery(session.projectId)).state, 'aborted');
    });
  }
  const duplicate = await api.prepare(await stage('moc-verified-duplicate-finalize', sizes.small));
  await whole(duplicate, sizes.small);
  await measure('migration-verified-duplicate-finalize', async () => {
    assert.equal((await duplicate.publish()).outcome, 'duplicate');
  });
  const directoryUid = 'moc-directory-mixed';
  const directoryDb = env.authenticatedContext(directoryUid, { email_verified: true }).firestore();
  const pilot = createSparkPilot({ db: directoryDb, sdk: measured.sdk, uid: directoryUid, projectId });
  const directory = createPublication({ db: directoryDb, sdk: measured.sdk,
    scope: { ...scope, uid: directoryUid }, enableCompact: true });
  await pilot.createProject('directory-editable', 'Editable project');
  const shared = await directory.prepare(await stage('directory-snapshot', sizes.small));
  await whole(shared, sizes.small);
  const pending = await directory.prepareCompact(await stage('directory-pending', sizes.small), 'p3-' + randomUUID());
  await pending.begin();
  await measure('migration-mixed-directory', async () => {
    const first = await pilot.listProjects({ pageLimit: 2 });
    assert.equal(first.rows[0].id, 'directory-editable');
    assert.equal(first.snapshots[0].state, 'published');
    const last = await pilot.listProjects({ after: first.nextCursor, pageLimit: 2 });
    assert.equal(last.snapshots[0].state, 'importing');
    assert.equal(last.nextCursor, null);
  });
  // Large fixtures run once each so default Termux verification stays bounded.
  for (const total of [100, 500, 1000]) {
    const local = await stage('publication-fixture-' + total, total);
    const compact = await api.prepareCompact(local, 'p3-' + randomUUID());
    await measure('migration-compact-total-' + total, () => whole(compact, total));
    await measure('migration-compact-export-' + total, async () => {
      assert.deepEqual(await api.exportProject(compact.projectId), await local.exportVerified());
    });
  }
  for (const [name, total, options] of [['deep', 120, {deep:true}], ['wide', 25, {wide:true}]]) {
    const local = await stage('publication-fixture-' + name, total, options);
    const compact = await api.prepareCompact(local, 'p3-' + randomUUID());
    await measure('migration-compact-' + name, () => whole(compact, total));
    assert.deepEqual(await api.exportProject(compact.projectId), await local.exportVerified());
  }
  return rows;
}

module.exports = { publicationScenarios };
