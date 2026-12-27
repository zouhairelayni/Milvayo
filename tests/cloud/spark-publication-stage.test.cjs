// /tests/cloud/spark-publication-stage.test.cjs
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { makeProject } = require('../../src/domain/model.cjs');
const { migrationSourceFromWorkspace, openMigrationStage, planMigration } = require('../../src/cloud/spark/migrationStage.cjs');
const { planPublication, compactManifest } = require('../../src/cloud/spark/publicationModel.cjs');
const { preparePublicationStage } = require('../../src/cloud/spark/publicationStage.cjs');

const fixture = (extra = {}) => makeProject({ id: 'publication-stage', importedAt: '2026-01-01', ...extra });
const backup = project => migrationSourceFromWorkspace({ projects: [project] });

function harness() {
  const files = new Map();
  const lock = new Set();
  let failWrite = () => false;
  let current = true;
  let switchAfterWrite = () => false;
  const scope = { uid: 'owner', key: 'demo:owner', assertCurrent() { if (!current) throw Error('Account changed'); } };
  const storage = {
    getItem: async key => files.get(key),
    setItem: async (key, value) => {
      if (failWrite(key)) throw Error('Interrupted storage write');
      files.set(key, value);
      if (switchAfterWrite(key)) current = false;
    },
  };
  const acquireWriter = async key => {
    assert(!lock.has(key));
    lock.add(key);
    return () => lock.delete(key);
  };
  const openStage = id => openMigrationStage({ controller: { captureVerifiedScope: () => scope }, storage, acquireWriter, id });
  const prepare = (archive, options = {}) => preparePublicationStage({
    scope, storage, acquireWriter, openStage, projectId: fixture().id, source: () => archive, ...options,
  });
  return { files, lock, openStage, prepare, fail: fn => { failWrite = fn; },
    switchAfter: fn => { switchAfterWrite = fn; } };
}

test('preflight rejects invalid dates and SDK-incompatible typed fields before setting a stage pointer', async () => {
  const { files, prepare } = harness();
  await assert.rejects(prepare(backup(fixture({ importedAt: '2026-02-30' }))), /project.importedAt/);
  await assert.rejects(prepare(backup(fixture({ tasks: [{ id: 'task-1', position: Number.MAX_SAFE_INTEGER + 1 }] }))), /position/);
  await assert.rejects(prepare(backup(fixture({ tasks: [{ id: 'constructor' }] }))), /task.id constructor/);
  assert.equal(files.size, 0);
});

test('a pointer survives interruption before a chunk write and can resume only the original source', async () => {
  const { files, lock, prepare, fail } = harness();
  const project = fixture();
  const original = backup(project);
  const bytes = JSON.stringify(project);
  fail(key => key.endsWith(':chunk:0'));
  await assert.rejects(prepare(original), /Interrupted/);
  const pointer = [...files.keys()].find(key => key.endsWith(':v1') && key.includes('publication:'));
  assert.equal(JSON.parse(files.get(pointer)).ready, false);
  assert.equal(lock.size, 0);
  fail(() => false);
  await assert.rejects(prepare(backup(fixture({ name: 'Changed' })), { resume: true }), /exact original/);
  const session = await prepare(original, { resume: true });
  assert.equal(JSON.parse(files.get(pointer)).ready, true);
  await assert.rejects(prepare(original, { resume: true }), /already open/);
  await session.close();
  assert.equal(lock.size, 0);
  const resumed = await prepare(backup(fixture({ name: 'Changed' })), { resume: true });
  assert.equal(resumed.plan.migrationId, session.plan.migrationId);
  await resumed.close();
  assert.equal(JSON.stringify(project), bytes);
});

test('account change after writing the pointer releases the lease and writes no chunks', async () => {
  const { files, lock, prepare, switchAfter } = harness();
  switchAfter(key => key.includes(':publication:'));
  await assert.rejects(prepare(backup(fixture())), /Account changed/);
  assert.equal(files.size, 1);
  assert.equal(lock.size, 0);
});

test('legacy pointer remains readable and a corrupt stage requires verified reattachment', async () => {
  const { files, openStage, prepare } = harness();
  const original = backup(fixture());
  const local = planMigration(original);
  await openStage(local.id).stage(local);
  const key = 'milvayo:spark:publication:demo:owner:publication-stage';
  files.set(key, local.id);
  const session = await prepare(original, { resume: true });
  await session.close();
  const corrupt = [...files.keys()].find(entry => entry.endsWith(':chunk:0'));
  files.set(corrupt, '{}');
  await assert.rejects(prepare(original, { resume: true }), /checksum mismatch/);
  const recovery = { migrationId: planPublication(original).migrationId };
  await assert.rejects(prepare(backup(fixture({ name: 'Different' })), { resume: true, recovery }), /exact original/);
  const repaired = await prepare(original, { resume: true, recovery });
  assert.equal(repaired.plan.migrationId, recovery.migrationId);
  await repaired.close();
  assert.equal(files.get(key), local.id);
});

test('compact terminal commitment has a stable ASCII golden vector', () => {
  const cloudId = 'p3-00000000-0000-4000-8000-000000000000';
  const plan = {
    projectId: 'Source_0-a', migrationId: '0'.repeat(64),
    rows: [{ key: 'settings' }, { key: 'board-board-default' }],
  };
  const { commitment, segments } = compactManifest(cloudId, plan);
  assert.equal(commitment, 'ae9e41c79b19fabbbfbcde7e3549b67f272de6d7847abb3572b6bf7cc4a5d186');
  assert.equal(segments.get(0).tail, 'end');
});
