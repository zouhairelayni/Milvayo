// /tests/cloud/spark-compact-publication.emulator.test.cjs
'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');
const test = require('node:test');
const { randomUUID } = require('node:crypto');
const { makeProject } = require('../../src/domain/model.cjs');
const { migrationSourceFromWorkspace } = require('../../src/cloud/spark/migrationStage.cjs');
const { createSparkPilot } = require('../../src/cloud/spark/transport.cjs');
const { createPublication } = require('../../src/cloud/spark/publication.cjs');
const { planPublication, compactManifest } = require('../../src/cloud/spark/publicationModel.cjs');
const { enableCompactDemoRules } = require('../../scripts/compact-demo-rules.cjs');

test('compact snapshot Rules bind the declared sequence, reject invalid writes and retain rollback recovery', {
  skip: process.env.MILVAYO_SPARK_EMULATORS !== '1' && 'Dedicated Spark emulator required',
  timeout: 120000,
}, async t => {
  const sdk = require('firebase/firestore');
  const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
  const projectId = 'demo-milvayo-spark';
  const rules = fs.readFileSync('spark.firestore.rules', 'utf8');
  const env = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 8189, rules } });
  t.after(() => env.cleanup());
  const actor = (uid, verified = true) => {
    const db = env.authenticatedContext(uid, { email_verified: verified }).firestore();
    const scope = { uid, key: uid, projectId, assertCurrent() {} };
    return { db, api: createPublication({ db, sdk, scope, enableCompact: true }),
      reader: createPublication({ db, sdk, scope }) };
  };
  const owner = actor('compact-owner');
  const peer = actor('compact-viewer');
  const unverified = actor('unverified', false);
  const source = migrationSourceFromWorkspace({ projects: [makeProject({
    id: 'original_Spark-99', name: 'Original source', importedAt: '2026-01-01',
    tasks: Array.from({ length: 24 }, (_, i) => ({
      id: 'task-' + i, title: 'Item ' + i, createdAt: '2026-01-01', updatedAt: '2026-01-01',
    })),
  })] });
  const plan = planPublication(source, { compact: true });
  const stage = { exportVerified: async () => source };
  const cloud = 'p3-' + randomUUID();
  const ref = (db, pid = cloud) => sdk.doc(db, 'sparkProjects', pid);
  const root = ref(owner.db);
  const proof = compactManifest(cloud, plan);
  const session = await owner.api.prepareCompact(stage, cloud);
  assert.notEqual(cloud, plan.projectId);
  await assert.rejects(owner.reader.prepareCompact(stage, cloud), /disabled/);
  await assert.rejects(session.begin());
  const enabled = enableCompactDemoRules(rules);
  const load = async source => {
    const response = await fetch('http://127.0.0.1:8189/emulator/v1/projects/' + projectId + ':securityRules', {
      method: 'PUT', body: JSON.stringify({ rules: { files: [{ name: 'spark.firestore.rules', content: source }] } }),
    });
    assert(response.ok, await response.text());
  };
  await load(enabled);
  await assert.rejects((await unverified.api.prepareCompact(stage, 'p3-' + randomUUID())).begin());
  assert.equal((await session.begin()).next, 0);
  await assertFails(sdk.getDocFromServer(ref(peer.db)));
  await assertFails(sdk.updateDoc(root, { state: 'published' }));
  const keys = proof.segments.get(0).keys;
  async function denied({ patch = {}, exclude, edit } = {}) {
    const batch = sdk.writeBatch(owner.db);
    batch.update(root, { next: keys.length, keys, cursor: proof.segments.get(0).tail, ...patch });
    for (let i = 0; i < keys.length; i++) {
      const row = plan.rows[i];
      if (i === exclude) continue;
      batch.set(sdk.doc(root, 'projectRecords', row.key), { ...row, ordinal: i, ...edit?.(i) });
    }
    await assertFails(batch.commit());
    assert.equal((await owner.api.recovery(cloud)).next, 0);
    assert.equal((await sdk.getDocFromServer(sdk.doc(root, 'projectRecords', 'settings'))).exists(), false);
  }
  await denied({ exclude: 1 });
  await denied({ patch: { cursor: 'end' } });
  await denied({ patch: { keys: [...keys].reverse() } });
  await denied({ patch: { migrationId: '0'.repeat(64) } });
  await denied({ edit: i => i === 1 ? { ordinal: 0 } : {} });
  assert.deepEqual(await session.appendChunk(0), { outcome: 'write', next: 2 });
  const restarted = await owner.api.prepareCompact(stage, cloud);
  assert.deepEqual(await restarted.appendChunk(0), { outcome: 'duplicate', next: 2 });
  for (let next = 2; next < session.total;) next = (await restarted.appendChunk(next)).next;
  await restarted.publish();
  await owner.api.grantViewer(cloud, 'compact-viewer', true);
  assert.deepEqual(await peer.reader.exportProject(cloud), source);
  let pages = 0;
  const revokeBetweenPages = createPublication({ db: peer.db,
    scope: { uid: 'compact-viewer', projectId, assertCurrent() {} }, sdk: {
      ...sdk,
      async getDocsFromServer(query) {
        const result = await sdk.getDocsFromServer(query);
        if (++pages === 1) await owner.api.grantViewer(cloud, 'compact-viewer', false);
        return result;
      },
    },
  });
  await assert.rejects(revokeBetweenPages.exportProject(cloud), { code: 'permission-denied' });
  assert.equal(pages, 1);
  await assertFails(sdk.getDocFromServer(sdk.doc(ref(peer.db), 'projectRecords', 'settings')));
  await assert.rejects(peer.reader.exportProject(cloud), { code: 'permission-denied' });

  const directory = createSparkPilot({ db: owner.db, sdk, uid: 'compact-owner', projectId });
  const found = await directory.listProjects({ pageLimit: 1 });
  assert.deepEqual(found.rows, []);
  assert.deepEqual(found.snapshots, [{ id: cloud, name: plan.name, role: 'owner', state: 'published' }]);
  assert.equal(found.nextCursor, cloud);
  assert.deepEqual((await directory.listProjects({ after: found.nextCursor })).rows, []);

  const abandonedId = 'p3-' + randomUUID();
  const abandoned = await owner.api.prepareCompact(stage, abandonedId);
  await abandoned.begin();
  await abandoned.appendChunk(0);
  await abandoned.appendChunk(2);
  await load(rules);
  await assert.rejects(abandoned.appendChunk(5), { code: 'permission-denied' });
  assert.equal((await owner.reader.recovery(abandonedId)).next, 5);
  await owner.reader.abortById(abandonedId, abandoned.migrationId, { chunk: true });
  const compactRoot = ref(owner.db, abandonedId);
  const forged = sdk.writeBatch(owner.db);
  forged.update(compactRoot, { next: 2, keys: ['task-2', 'task-1', 'task-0'] });
  for (const key of ['task-2', 'task-1', 'task-0']) forged.delete(sdk.doc(compactRoot, 'projectRecords', key));
  await assertFails(forged.commit());
  assert.equal((await owner.reader.recovery(abandonedId)).next, 5);
  for (let step = 0; step < 3; step++) await owner.reader.abortById(abandonedId, abandoned.migrationId, { chunk: true });
  assert.equal((await owner.reader.recovery(abandonedId)).state, 'aborted');
  await load(enabled);
  await assert.rejects(abandoned.begin(), /no longer available/);
  const newAttempt = await owner.api.prepareCompact(stage, 'p3-' + randomUUID());
  assert.notEqual(newAttempt.projectId, abandonedId);
  assert.equal((await newAttempt.begin()).next, 0);
  assert.equal((await owner.reader.recovery(abandonedId)).state, 'aborted');
  await load(rules);
  assert.deepEqual(await owner.reader.exportProject(cloud), source);
});
