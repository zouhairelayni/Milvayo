// /tests/cloud/spark-publication.emulator.test.cjs
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { normalizeWorkspace } = require('../../src/domain/model.cjs');
const { verifyBackup } = require('../../src/cloud/recovery.cjs');
const { migrationSourceFromWorkspace, planMigration, openMigrationStage } = require('../../src/cloud/spark/migrationStage.cjs');
const { planPublication } = require('../../src/cloud/spark/publicationModel.cjs');
const { createPublication } = require('../../src/cloud/spark/publication.cjs');

test('Spark typed migration verifies stage, advances atomically, publishes and reopens the exact project', {
  skip: process.env.MILVAYO_SPARK_EMULATORS !== '1' ? 'Requires Spark Firestore emulator' : false,
  timeout: 60000,
}, async t => {
  const sdk = require('firebase/firestore');
  const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
  const projectId = 'demo-milvayo-spark';
  const env = await initializeTestEnvironment({ projectId, firestore: {
    host: '127.0.0.1', port: 8189, rules: fs.readFileSync('spark.firestore.rules', 'utf8'),
  } });
  t.after(() => env.cleanup());
  const canonical = id => normalizeWorkspace({ projects: [{ id, name: 'Publication fixture', budget: { amount: 47.25, currency: 'EUR' },
    importedAt: '2026-01-01T00:00:00Z', tasks: [
      { id: 'child', parentId: 'parent', title: 'Subtask', description: 'Retained', owner: 'Original operator',
        createdAt: '2026-01-02T00:00:00Z', updatedAt: '2026-02-12T00:00:00Z' },
      { id: 'parent', title: 'Parent', status: 'In progress', priority: 'High' },
    ] }] });
  const actor = uid => {
    const db = env.authenticatedContext(uid, { email_verified: true }).firestore();
    const scope = { uid, projectId, key: uid, assertCurrent() {} };
    return { db, scope, client: createPublication({ db, sdk, scope }) };
  };
  const owner = actor('publisher'), peer = actor('reader'), outsider = actor('other');
  const files = new Map();
  async function stage(source) {
    const plan = planMigration(source);
    const value = openMigrationStage({ id: plan.id, controller: { captureVerifiedScope: () => owner.scope },
      acquireWriter: async () => () => {}, storage: {
        getItem: key => files.get(key), setItem: (key, item) => files.set(key, item), removeItem: key => files.delete(key),
      } });
    await value.stage(plan);
    return value;
  }
  const pid = 'publication-' + randomUUID();
  const workspace = canonical(pid);
  const source = migrationSourceFromWorkspace(workspace);
  const plan = planPublication(source);
  const localStage = await stage(source);
  const publishing = await owner.client.prepare(localStage);
  const ref = (actor, ...path) => sdk.doc(actor.db, 'sparkProjects', pid, ...path);
  const root = ref(owner);
  assert.equal((await publishing.begin()).next, 0);
  await assertFails(sdk.getDocFromServer(ref(peer)));
  await assertFails(sdk.getDocFromServer(ref(peer, 'projectRecords', 'settings')));
  await assertFails(sdk.updateDoc(root, { ownerUid: 'other' }));
  await assertFails(sdk.updateDoc(root, { protocol: 9 }));
  await assertFails(sdk.updateDoc(root, { state: 'published' }));
  await assertFails(sdk.updateDoc(root, { next: 1 }));
  await assertFails(sdk.updateDoc(root, { memberUids: ['publisher', 'reader'], roles: { reader: 'viewer' } }));
  await assertFails(sdk.setDoc(ref(owner, 'projectRecords', 'settings'), plan.rows[0]));
  const malformed = sdk.writeBatch(owner.db);
  malformed.update(root, { next: 1 });
  malformed.set(ref(owner, 'projectRecords', 'settings'), { ...plan.rows[0],
    data: { ...plan.rows[0].data, actorUid: 'other' } });
  await assertFails(malformed.commit());
  await assert.rejects(publishing.append(1), /Earlier/);
  assert.equal((await publishing.append(0)).outcome, 'write');
  assert.equal((await publishing.append(0)).outcome, 'duplicate');
  await assertFails(sdk.updateDoc(ref(owner, 'projectRecords', 'settings'), { order: 1 }));
  await assert.rejects(owner.client.readProject(pid), /unavailable/);
  const restarted = await owner.client.prepare(localStage);
  assert.equal((await restarted.begin()).next, 1);
  await assert.rejects(restarted.publish(), /verification/);
  for (let i = 1; i < restarted.total; i++) await restarted.append(i);
  assert.equal((await restarted.publish()).outcome, 'write');
  assert.equal((await restarted.publish()).outcome, 'duplicate');
  assert.deepEqual((await owner.client.readProject(pid)).project, workspace.projects[0]);
  assert.deepEqual(verifyBackup(await owner.client.exportProject(pid)), source);
  await assertFails(sdk.getDocFromServer(ref(outsider)));
  await owner.client.grantViewer(pid, 'reader', true);
  assert.deepEqual((await peer.client.readProject(pid)).project, workspace.projects[0]);
  await assertFails(sdk.updateDoc(ref(peer), { ownerUid: 'reader' }));
  await assertFails(sdk.deleteDoc(ref(owner, 'projectRecords', 'task-parent')));
  await assertFails(sdk.setDoc(ref(owner, 'projectRecords', 'task-new'), plan.rows.at(-1)));
  await assert.rejects(restarted.abort(), /cannot be aborted/);
  await owner.client.grantViewer(pid, 'reader', false);
  await assertFails(sdk.getDocFromServer(ref(peer, 'projectRecords', 'task-child')));
  const changed = canonical(pid);
  changed.projects[0].name = 'Different archive';
  const collision = await owner.client.prepare(await stage(migrationSourceFromWorkspace(changed)));
  await assert.rejects(collision.begin(), /identity changed/);
  const unsupported = canonical('unsupported');
  unsupported.projects[0].tasks[0].labels = ['must not be lost'];
  assert.throws(() => planPublication(migrationSourceFromWorkspace(unsupported)), /lose|families/);

  const chunkId = 'chunk-' + randomUUID();
  const chunkWorkspace = canonical(chunkId);
  const project = chunkWorkspace.projects[0];
  for (const name of ['one', 'two', 'three']) {
    project.tasks.push({ ...project.tasks[1], id: name, parentId: 'child' });
  }
  const chunkSource = migrationSourceFromWorkspace(chunkWorkspace);
  const chunkPlan = planPublication(chunkSource);
  const chunkStage = await stage(chunkSource);
  const chunked = await owner.client.prepare(chunkStage);
  await chunked.begin();
  const chunkRoot = sdk.doc(owner.db, 'sparkProjects', chunkId);
  const first = sdk.doc(chunkRoot, 'projectRecords', chunkPlan.rows[0].key);
  const missing = sdk.writeBatch(owner.db);
  missing.update(chunkRoot, { next: 2 });
  missing.set(first, chunkPlan.rows[0]);
  await assertFails(missing.commit());
  const outside = sdk.writeBatch(owner.db);
  outside.update(chunkRoot, { next: 2 });
  for (const entry of chunkPlan.rows.slice(0, 3)) {
    outside.set(sdk.doc(chunkRoot, 'projectRecords', entry.key), entry);
  }
  await assertFails(outside.commit());
  assert.equal((await chunked.progress()).next, 0);
  assert.deepEqual(await chunked.appendChunk(0), { outcome: 'write', next: 2 });
  assert.equal((await chunked.appendChunk(2)).next, 3);
  assert.equal((await chunked.appendChunk(3)).next, 4);
  const reopenedChunk = await owner.client.prepare(chunkStage);
  assert.deepEqual(await reopenedChunk.appendChunk(4), { outcome: 'write', next: 7 });
  assert.deepEqual(await reopenedChunk.appendChunk(4), { outcome: 'duplicate', next: 7 });
  await reopenedChunk.publish();
  assert.deepEqual(verifyBackup(await owner.client.exportProject(chunkId)), chunkSource);

  const abandonedId = 'abandon-' + randomUUID();
  const abandoned = await owner.client.prepare(await stage(migrationSourceFromWorkspace(canonical(abandonedId))));
  await abandoned.begin();
  await abandoned.append(0);
  await abandoned.abort();
  await assert.rejects(abandoned.append(1), /unavailable/);
  await abandoned.abort();
  await abandoned.abort();
  assert.equal((await abandoned.abort()).outcome, 'duplicate');
  await assert.rejects(abandoned.begin(), /no longer available/);
});
