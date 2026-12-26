// /scripts/moc-publication.cjs
'use strict';

const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { meter } = require('./moc-scenarios.cjs');
const { makeProject } = require('../src/domain/model.cjs');
const { migrationSourceFromWorkspace, planMigration, openMigrationStage } = require('../src/cloud/spark/migrationStage.cjs');
const { createPublication } = require('../src/cloud/spark/publication.cjs');

const sizes = { small: 4, medium: 18, large: 64 };

async function publicationScenarios(env, sdk, samples) {
  const uid = 'moc-publication-owner';
  const projectId = 'demo-milvayo-spark';
  const scope = { uid, projectId, key: uid, assertCurrent() {} };
  const db = env.authenticatedContext(uid, { email_verified: true }).firestore();
  const measured = meter(sdk);
  const api = createPublication({ db, sdk: measured.sdk, scope });
  const rows = [];
  async function measure(name, run) {
    measured.reset();
    const start = performance.now();
    const result = await run();
    rows.push({ name, mode: 'emulator', latencyMs: performance.now() - start, ...measured.snapshot() });
    return result;
  }
  async function stage(name, total) {
    const project = makeProject({ id: name, name: 'Publication cost fixture',
      importedAt: '2026-01-01T00:00:00Z',
      tasks: Array.from({ length: total - 2 }, (_, index) => ({
        id: 'task-' + index, title: 'Publication task',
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
    const cancelled = await api.prepare(await stage('moc-publication-abort-' + sample, sizes.small));
    await cancelled.begin();
    await cancelled.append(0);
    await cancelled.append(1);
    await measure('migration-abort', async () => {
      for (let step = 0; step < 4; step++) await cancelled.abort();
      assert.equal((await cancelled.progress()).state, 'aborted');
    });
  }
  return rows;
}

module.exports = { publicationScenarios };
