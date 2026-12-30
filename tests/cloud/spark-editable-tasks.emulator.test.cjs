// /tests/cloud/spark-editable-tasks.emulator.test.cjs
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { makeProject } = require('../../src/domain/model.cjs');
const { migrationSourceFromWorkspace } = require('../../src/cloud/spark/migrationStage.cjs');
const { planPublication } = require('../../src/cloud/spark/publicationModel.cjs');
const { createPublication } = require('../../src/cloud/spark/publication.cjs');
const { createSparkPilot } = require('../../src/cloud/spark/transport.cjs');
const { openTaskSync } = require('../../src/cloud/spark/taskSync.cjs');
const { makeIntent } = require('../../src/cloud/spark/model.cjs');

test('versioned typed copies edit one canonical record and preserve verified export, scope and replay', {
  skip: process.env.MILVAYO_SPARK_EMULATORS !== '1' && 'Dedicated Spark emulator required',
  timeout: 60000,
}, async t => {
  const sdk = require('firebase/firestore');
  const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
  const projectId = 'demo-milvayo-spark';
  const env = await initializeTestEnvironment({ projectId, firestore: {
    host: '127.0.0.1', port: 8189, rules: fs.readFileSync('spark.firestore.rules', 'utf8'),
  } });
  t.after(() => env.cleanup());
  function actor(uid) {
    const scope = { key: projectId + ':' + uid, uid, projectId, assertCurrent() {} };
    const db = env.authenticatedContext(uid, { email_verified: true }).firestore();
    return { scope, db, api: createSparkPilot({ db, sdk, ...scope }),
      publication: createPublication({ db, sdk, scope }) };
  }
  const owner = actor('typed-owner'), peer = actor('typed-editor');
  const pid = 'typed-editable-project';
  const archive = migrationSourceFromWorkspace({ projects: [makeProject({
    id: pid, importedAt: '2026-01-01', tasks: [{ id: 'task', title: 'Original', owner: 'Historical actor' }],
  })] });
  const plan = planPublication(archive);
  const session = owner.publication.preparePlan({ ...plan, editVersion: 1 });
  await session.begin();
  for (let next = 0; next < session.total;) next = (await session.appendChunk(next)).next;
  await session.publish();
  await owner.api.grant(pid, peer.scope.uid, 'contributor');
  const root = sdk.doc(owner.db, 'sparkProjects', pid);
  const rootBefore = (await sdk.getDocFromServer(root)).data();
  const base = await owner.api.getTask(pid, 'task', 1);
  const rename = makeIntent(base, owner.scope.uid, 'rename', { title: 'Renamed' });
  const detail = makeIntent(base, peer.scope.uid, 'detail', { description: 'Detail', status: 'Validation', priority: 'High' });
  assert.deepEqual(await owner.api.patch(rename, { uncertain: false }), { outcome: 'write', confirmedRevision: 2 });
  assert.deepEqual(await owner.api.patch(rename), { outcome: 'duplicate', confirmedRevision: 2 });
  await assert.rejects(owner.api.patch({ ...rename, before: { title: 'Different base' } }), { code: 'conflict' });
  await assert.rejects(owner.api.patch(makeIntent(base, owner.scope.uid, 'overlap', { title: 'Overlap' }), { uncertain: false }), { code: 'conflict' });
  assert.equal((await peer.api.patch(detail, { uncertain: false })).outcome, 'write');
  await assert.rejects(owner.api.patch(rename), { code: 'needs-review' });
  assert.deepEqual((await sdk.getDocFromServer(root)).data(), rootBefore);
  const current = await peer.api.getTask(pid, 'task', 1);
  assert.equal(current.revision, 3);
  assert.equal(current.owner, 'Historical actor');
  const canonical = sdk.doc(peer.db, 'sparkProjects', pid, 'projectRecords', 'task-task');
  const row = (await sdk.getDocFromServer(canonical)).data();
  const next = { ...row.edit, revision: 4, baseRevision: 3, id: 'next',
    before: { title: row.data.title }, patch: { title: 'Next' } };
  await assertFails(sdk.updateDoc(canonical, { edit: { ...next, actor: owner.scope.uid }, 'data.title': 'Next' }));
  await assertFails(sdk.updateDoc(canonical, { edit: next, 'data.title': 'Next', 'data.id': 'changed' }));
  await assertFails(sdk.updateDoc(canonical, { edit: { ...next, version: 2 }, 'data.title': 'Next' }));
  await assertFails(sdk.updateDoc(canonical, { edit: next, 'data.title': 'Next', 'data.status': 'invalid' }));

  await assertFails(sdk.updateDoc(canonical, { edit: { ...next, before: {} }, 'data.title': 'Next' }));
  await assertFails(sdk.updateDoc(canonical, { edit: { ...next, before: { title: 'Wrong base' } }, 'data.title': 'Next' }));
  await assertFails(sdk.updateDoc(canonical, { edit: { ...next, revision: 5 }, 'data.title': 'Next' }));
  await assertFails(sdk.updateDoc(canonical, { edit: next, 'data.title': 'Next', 'data.owner': 'Forged owner' }));
  await assertFails(sdk.updateDoc(canonical, { edit: next, 'data.title': 'Next', 'data.unexpected': true }));
  for (const [uid, verified] of [[peer.scope.uid, false], ['typed-stranger', true]]) {
    const client = env.authenticatedContext(uid, { email_verified: verified }).firestore();
    await assertFails(sdk.updateDoc(sdk.doc(client, canonical.path), {
      edit: { ...next, actor: uid }, 'data.title': 'Next',
    }));
  }
  assert.deepEqual((await sdk.getDocFromServer(canonical)).data(), row);
  assert.deepEqual((await sdk.getDocFromServer(root)).data(), rootBefore);

  const files = new Map();
  const storage = { getItem: async key => files.get(key), setItem: async (key, value) => files.set(key, value) };
  const sync = (account, transportSdk = sdk) => openTaskSync({ controller: { captureVerifiedScope: () => account.scope, subscribe: () => () => {} },
    projectId: pid, db: account.db, sdk: transportSdk, storage, editVersion: 1 });
  let editor = await sync(peer);
  await editor.enqueue(makeIntent(current, peer.scope.uid, 'offline', { title: 'Queued offline' }));
  await editor.close();
  editor = await sync(owner);
  assert.equal(editor.journal().length, 0);
  await editor.close();
  await owner.api.grant(pid, peer.scope.uid, 'viewer');
  await assertFails(sdk.updateDoc(canonical, { edit: next, 'data.title': 'Next' }));
  editor = await sync(peer);
  assert.equal(editor.journal().length, 1);
  assert.equal((await editor.flushOne()).outcome, 'review');
  await editor.close();
  await owner.api.grant(pid, peer.scope.uid, null);
  await assertFails(sdk.getDocFromServer(canonical));

  const concurrentBase = await owner.api.getTask(pid, 'task', 1);
  const outcomes = await Promise.all([
    owner.api.patch(makeIntent(concurrentBase, owner.scope.uid, 'concurrent-priority', { priority: 'Critical' }), { uncertain: false }),
    owner.api.patch(makeIntent(concurrentBase, owner.scope.uid, 'concurrent-status', { status: 'Done' }), { uncertain: false }),
  ]);
  assert(outcomes.every(result => result.outcome === 'write'));
  let lost = await sync(owner, { ...sdk, async runTransaction(...args) {
    await sdk.runTransaction(...args);
    throw Object.assign(Error('Acknowledgement was lost'), { code: 'unavailable' });
  } });
  const afterConcurrent = await owner.api.getTask(pid, 'task', 1);
  await lost.enqueue(makeIntent(afterConcurrent, owner.scope.uid, 'lost', { description: 'Confirmed after restart' }));
  await assert.rejects(lost.flushOne(), { code: 'unavailable' });
  assert.equal(lost.journal()[0].state, 'attempted');
  await lost.close();
  lost = await sync(owner);
  assert.deepEqual(await lost.flushOne({explicitRetry:true}), { outcome: 'duplicate', confirmedRevision: afterConcurrent.revision + 1 });
  assert.equal(lost.journal().length, 0);
  await lost.close();

  const exported = await owner.publication.exportProject(pid);
  const exportedTask = exported.records.find(record => record.kind === 'tasks');
  assert.equal(exportedTask.data.title, 'Renamed');
  assert.equal(exportedTask.data.owner, 'Historical actor');
  assert.equal(exportedTask.data.description, 'Confirmed after restart');
  assert.equal((await owner.publication.readProject(pid)).state.migrationId, plan.migrationId);
  assert.equal((await owner.api.listProjects()).rows[0].editVersion, 1);

  const received = await new Promise((resolve, reject) => {
    const stop = owner.api.listenTasks(pid, page => {
      if (!page.fromCache) { stop(); resolve(page); }
    }, reject, { editVersion: 1, pageLimit: 1 });
  });
  assert.equal(received.rows[0].id, 'task');
  assert.equal(received.nextCursor, 'task');

  const rootAfterMembership = (await sdk.getDocFromServer(root)).data();
  const verified = await owner.api.getTask(pid, 'task', 1);
  const taskRef = sdk.doc(root, 'projectRecords', 'task-task');
  const canonicalBefore = (await sdk.getDocFromServer(taskRef)).data();
  const direct = (before, patch, id) => sdk.updateDoc(taskRef, {
    edit: { version: 1, revision: before.revision + 1, actor: owner.scope.uid,
      baseRevision: before.revision, id, before: Object.fromEntries(Object.keys(patch).map(k => [k, before[k]])), patch },
    ...Object.fromEntries(Object.entries(patch).map(([k, value]) => ['data.' + k, value])),
  });
  for (const patch of ['', '   ', '\t\n\r', '\u00a0', '\u2003', '\ufeff',
    '\u1680\u2000\u200a\u2028\u2029\u202f\u205f\u3000', 'a'.repeat(241), '😀'.repeat(121),
    '😀'.repeat(120) + '界', 42].map(title => ({ title })).concat([
    { description: 'a'.repeat(12001) }, { description: '😀'.repeat(6001) },
    { description: '😀'.repeat(6000) + '界' }, { status: 'invalid' }, { priority: 'invalid' },
  ])) {
    await assertFails(direct(verified, patch, 'denied'));
    assert.deepEqual((await sdk.getDocFromServer(taskRef)).data(), canonicalBefore);
    assert.deepEqual((await sdk.getDocFromServer(root)).data(), rootAfterMembership);
  }
  for (const [index, patch] of [
    { title: '  العربية café 中文 😀  ', description: 'Multiline\n行' },
    { title: 'a'.repeat(240), description: 'a'.repeat(12000) },
    { title: '😀'.repeat(120), description: '😀'.repeat(6000) },
    { title: '😀'.repeat(119) + '界é', description: '😀'.repeat(5999) + '界é' },
    { title: '\u200b', description: '' },
  ].entries()) {
    await direct(await owner.api.getTask(pid, 'task', 1), patch, 'boundary-' + index);
    const backup = await owner.publication.exportProject(pid);
    assert.equal(require('../../src/cloud/recovery.cjs').verifyBackup(backup), backup);
    const restored = backup.records.find(record => record.kind === 'tasks').data;
    for (const [key, value] of Object.entries(patch)) assert.equal(restored[key], value);
    assert.deepEqual((await sdk.getDocFromServer(root)).data(), rootAfterMembership);
  }


  await owner.api.grant(pid, peer.scope.uid, 'viewer');
  const viewerExport = createPublication({ db: peer.db, scope: peer.scope, sdk: {
    ...sdk, async getDocsFromServer(query) {
      const rows = await sdk.getDocsFromServer(query);
      await owner.api.grant(pid, peer.scope.uid, null);
      return rows;
    },
  } });
  await assert.rejects(viewerExport.exportProject(pid), { code: 'permission-denied' });
  const old = await owner.api.getTask(pid, 'task', 1);
  const concurrentExport = createPublication({ db: owner.db, scope: owner.scope, sdk: {
    ...sdk, async getDocsFromServer(query) {
      const rows = await sdk.getDocsFromServer(query);
      const intent = makeIntent(old, owner.scope.uid, 'after-query', { title: 'Changed after readback' });
      assert.equal((await owner.api.patch(intent, { uncertain: false })).outcome, 'write');
      return rows;
    },
  } });
  assert.equal((await concurrentExport.exportProject(pid)).records.find(row => row.kind === 'tasks').data.title, old.title);
  assert.equal((await owner.api.getTask(pid, 'task', 1)).title, 'Changed after readback');
  assert.deepEqual((await sdk.getDocFromServer(root)).data(), {...rootAfterMembership,
    aclRevision: (rootAfterMembership.aclRevision ?? 0) + 2,
    inviteEpoch: (rootAfterMembership.inviteEpoch ?? 0) + 1,
  });
  await assert.rejects(peer.api.openProject(pid), { code: 'permission-denied' });
  await assert.rejects(owner.api.openProject('typed-nonexistent-project'), { code: 'permission-denied' });

});
