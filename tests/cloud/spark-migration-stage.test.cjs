// /tests/cloud/spark-migration-stage.test.cjs
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { sha256 } = require('js-sha256');
const S = require('../../src/cloud/schema.cjs');
const model = require('../../src/domain/model.cjs');
const { FAMILIES } = require('../../src/cloud/archive.cjs');
const { generate } = require('../../src/cloud/tools/fixtures.cjs');
const { migrationSourceFromWorkspace, planMigration, openMigrationStage } = require('../../src/cloud/spark/migrationStage.cjs');

const hash = value => sha256(S.stable(value));

function fixture() {
  const workspace = generate({ tasks: 105, objects: 2 });
  const project = workspace.projects[0];
  project.budget = { amount: 1200, currency: 'EUR' };
  project.tasks[1].dependsOn = ['task-0'];
  project.resources = [{ id: 'historical-resource', name: 'Original contributor', hourlyRate: 19.37, weeklyHours: 32 }];
  project.timeEntries = [{ id: 'historical-time', owner: 'Original contributor', rateAtEntry: 17.23,
    taskId: 'task-0', date: '2026-11-06', hours: 1.27, note: 'Retain historical rate' }];
  const canonical = model.normalizeWorkspace(workspace);
  const { records, checksum } = migrationSourceFromWorkspace(canonical);
  const projectId = project.id, threadId = 'task-task-0', taskId = 'task-0';
  const message = { id: 'old-message', body: 'Original text', projectId, taskId, threadId,
    actor: 'historical-user', sequence: 1, at: 123, mentions: [] };
  const extras = Object.fromEntries(FAMILIES.map(family => [family, []]));
  extras.messages.push({ id: message.id, data: message });
  extras.conversations.push({ id: hash([projectId, threadId]), data: { projectId, threadId, taskId, sequence: 1 } });
  extras.notifications.push({ id: hash([message.id, 'original-recipient']), data: {
    projectId, threadId, taskId, uid: 'original-recipient', messageId: message.id, read: false,
  } });
  const source = { format: 'milvayo.cloud.backup.v2', schema: 1, orgId: 'old-org', workspaceId: 'old-workspace',
    sequence: 42, exportedAt: 123, records, extras, checksum, dataChecksum: hash({ records, extras }) };
  return { canonical, source };
}

function stageHarness() {
  const files = new Map([['guest-workspace', 'original workspace bytes']]);
  let current = 'owner';
  const controller = {
    captureVerifiedScope() {
      const uid = current;
      return { key: 'demo-project:' + uid, assertCurrent() { assert.equal(current, uid, 'Account changed'); } };
    },
  };
  const storage = {
    getItem: key => files.get(key), setItem: (key, value) => files.set(key, value), removeItem: key => files.delete(key),
  };
  return { files, storage, change(uid) { current = uid; },
    open: id => openMigrationStage({ controller, storage, id, acquireWriter: async () => () => {} }) };
}

test('Spark migration stages exact records and historical archive identities without rewriting source data', async () => {
  const { canonical, source } = fixture();
  const original = structuredClone(source);
  const plan = planMigration(source);
  assert.equal(planMigration(structuredClone(source)).id, plan.id);
  assert.ok(plan.chunks.filter(chunk => chunk.family === 'records').length > 1);
  const harness = stageHarness();
  const stage = harness.open(plan.id);
  const saved = await stage.stage(plan);
  assert.equal(saved.written, plan.chunks.length);
  const restored = await harness.open(plan.id).exportVerified();
  assert.deepEqual(restored, original);
  assert.deepEqual(S.unpack(restored.records).projects, canonical.projects);
  assert.deepEqual(source, original);
  assert.equal(harness.files.get('guest-workspace'), 'original workspace bytes');
  assert.equal(await stage.stage(plan).then(result => result.written), 0);
});

test('Spark migration resumes interrupted writes, rejects tampering and keeps abort scoped and reversible', async () => {
  const { source } = fixture();
  const plan = planMigration(source);
  const harness = stageHarness();
  const store = harness.storage.setItem;
  let interrupted = false;
  harness.storage.setItem = (key, value) => {
    if (key.endsWith(':chunk:1') && !interrupted) {
      interrupted = true;
      throw Error('Interrupted storage write');
    }
    return store(key, value);
  };
  const session = harness.open(plan.id);
  await assert.rejects(session.stage(plan), /Interrupted storage/);
  await assert.rejects(session.exportVerified(), /chunk checksum/);
  assert.equal((await harness.open(plan.id).stage(plan)).written, plan.chunks.length - 1);
  const corrupted = [...harness.files.keys()].find(key => key.endsWith(':chunk:1'));
  harness.files.set(corrupted, '{"family":"records","rows":[{}]}');
  await assert.rejects(session.exportVerified(), /checksum/);
  await assert.rejects(session.stage(plan), /checksum/);
  harness.change('other-account');
  await assert.rejects(session.exportVerified(), /Account changed/);
  await assert.rejects(harness.open(plan.id).exportVerified(), /manifest checksum/);
  await harness.open(plan.id).abort();
  assert.equal(harness.files.has(corrupted), true);
  harness.change('owner');
  await session.abort();
  assert.deepEqual([...harness.files.keys()], ['guest-workspace']);
  await assert.rejects(session.exportVerified(), /manifest checksum/);
  await session.stage(plan);
  assert.deepEqual(await session.exportVerified(), source);
});

test('Spark migration refuses lossy projection, damaged source and a changed import plan', async () => {
  const { canonical, source } = fixture();
  canonical.projects[0].inventedField = 'Do not silently discard this';
  assert.throws(() => migrationSourceFromWorkspace(canonical), /round-trip/);
  const damaged = structuredClone(source);
  damaged.extras.messages[0].data.actor = 'replacement actor';
  assert.throws(() => planMigration(damaged), /checksum/);
  const plan = planMigration(source);
  const stage = stageHarness().open(plan.id);
  assert.throws(() => stage.stage({ ...plan, id: '0'.repeat(64) }), /source changed/);
  const changed = structuredClone(plan);
  changed.chunks[0].rows[0].order++;
  assert.throws(() => stage.stage(changed), /checksum/);
});
