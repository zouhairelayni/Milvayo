// /tests/cloud/spark-invitations.emulator.test.cjs
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { createSparkPilot } = require('../../src/cloud/spark/transport.cjs');
const { prepareInvitation, invitationLink, invitationFromLink } = require('../../src/cloud/spark/invitations.cjs');
const { makeIntent, makeCreateIntent } = require('../../src/cloud/spark/model.cjs');
const { openTaskSync } = require('../../src/cloud/spark/taskSync.cjs');
const { meter } = require('../../scripts/moc-scenarios.cjs');

test('Spark invitations bind access to a verified recipient with atomic, single-use acceptance', {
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
  const pid = 'invite-' + randomUUID();
  const actor = (uid, email, verified = true) => {
    const db = env.authenticatedContext(uid, { email, email_verified: verified }).firestore();
    const measured = meter(sdk);
    return { db, measured, pilot: createSparkPilot({ db, sdk: measured.sdk, uid, projectId }) };
  };
  const owner = actor('owner', 'owner@example.test');
  const candidate = actor('guest', 'Guest@example.test');
  const wrong = actor('wrong', 'wrong@example.test');
  const unverified = actor('unverified', 'guest@example.test', false);
  const project = user => sdk.doc(user.db, 'sparkProjects', pid);
  const invitation = (user, token) => sdk.doc(user.db, 'sparkProjects', pid, 'invitations', token);
  const task = user => sdk.doc(user.db, 'sparkProjects', pid, 'tasks', 'one');
  const send = async (email, role = 'contributor') => {
    const prepared = prepareInvitation(pid, email, role);
    assert.deepEqual(await owner.pilot.sendInvitation(prepared), { outcome: 'write' });
    return prepared;
  };
  await owner.pilot.createProject(pid, 'Invitation example');
  await owner.pilot.createProject(pid + '-private', 'Private project');
  await owner.pilot.createTask(pid, 'one', 'Initial title', 'Medium', 'create-1');
  const prepared = await send('guest@example.test');
  const token = prepared.invitationId;
  owner.measured.reset();
  const ownerPage = await owner.pilot.listInvitations(pid, { pageLimit: 1 });
  assert.equal(ownerPage.rows[0].id, token);
  assert.equal(ownerPage.rows[0].email, 'guest@example.test');
  assert.equal(owner.measured.snapshot().reads, 1);
  assert.deepEqual(await owner.pilot.listInvitations(pid, { after: ownerPage.nextCursor }), { rows: [], nextCursor: null });
  await assertFails(candidate.pilot.listInvitations(pid));
  assert.deepEqual(invitationFromLink(invitationLink('https://milvayo.example/', pid, token), 'https://milvayo.example/'),
    { projectId: pid, invitationId: token });
  assert.deepEqual(await owner.pilot.sendInvitation(prepared), { outcome: 'duplicate' });
  await assertFails(wrong.pilot.acceptInvitation(pid, token));
  await assertFails(unverified.pilot.acceptInvitation(pid, token));
  await assertFails(sdk.getDoc(project(candidate)));
  await assertFails(sdk.getDocs(sdk.query(sdk.collection(candidate.db, 'sparkProjects', pid, 'invitations'), sdk.limit(100))));
  await assertFails(sdk.updateDoc(invitation(candidate, token), { state: 'accepted', acceptedBy: 'guest' }));
  await assertFails(sdk.getDoc(task(candidate)));

  candidate.measured.reset();
  assert.deepEqual(await candidate.pilot.acceptInvitation(pid, token), { outcome: 'write' });
  assert.equal(candidate.measured.snapshot().reads, 1);
  assert.equal(candidate.measured.snapshot().writes, 3);
  candidate.measured.reset();
  assert.deepEqual(await candidate.pilot.acceptInvitation(pid, token), { outcome: 'duplicate' });
  assert.equal(candidate.measured.snapshot().writes, 0);
  assert.equal((await sdk.getDoc(project(candidate))).data().roles.guest, 'contributor');
  assert.equal((await sdk.getDoc(task(candidate))).data().title, 'Initial title');
  candidate.measured.reset();
  const directory = await candidate.pilot.listProjects({ pageLimit: 1 });
  assert.deepEqual(directory, { rows: [{ id: pid, name: 'Invitation example', role: 'contributor' }], nextCursor: pid });
  assert.equal(candidate.measured.snapshot().reads, 1);
  assert.deepEqual(await candidate.pilot.listProjects({ after: pid }), { rows: [], nextCursor: null });
  await assertFails(sdk.getDocs(sdk.query(sdk.collection(candidate.db, 'sparkProjects'), sdk.limit(20))));
  await assertFails(unverified.pilot.listProjects());
  const original = (await sdk.getDoc(task(candidate))).data();
  const journal = new Map();
  const storage = {
    getItem: async key => journal.get(key) ?? null,
    setItem: async (key, value) => { journal.set(key, value); },
  };
  let activeUid = 'guest';
  const observers = new Set();
  const controller = {
    captureVerifiedScope() {
      const uid = activeUid;
      return { uid, key: projectId + ':' + uid, projectId, assertCurrent() {
        assert.equal(activeUid, uid, 'Account changed');
      } };
    },
    subscribe(fn) { observers.add(fn); return () => observers.delete(fn); },
  };
  const held = new Set();
  const acquireWriter = async key => {
    assert.ok(!held.has(key));
    held.add(key);
    return async () => { assert.ok(held.delete(key)); };
  };
  const args = { controller, db: candidate.db, sdk, storage, projectId: pid, acquireWriter };
  const session = await openTaskSync(args);
  t.after(() => session.close());
  await session.enqueue(makeIntent(original, 'guest', 'rename-1', { title: 'Offline draft' }));
  await assert.rejects(openTaskSync(args), /already open/);
  activeUid = 'owner';
  for (const notify of observers) notify({ account: { uid: activeUid }, status: 'verified' });
  assert.throws(() => session.journal(), /closed/);
  await session.close();

  const ownerSession = await openTaskSync({ ...args, db: owner.db });
  t.after(() => ownerSession.close());
  assert.deepEqual(ownerSession.journal(), []);
  await ownerSession.enqueue(makeIntent(original, 'owner', 'priority-1', { priority: 'High' }));
  assert.equal((await ownerSession.flushOne()).outcome, 'write');
  await ownerSession.close();

  activeUid = 'guest';
  const resumed = await openTaskSync(args);
  t.after(() => resumed.close());
  assert.equal(resumed.journal().length, 1);
  assert.equal((await resumed.flushOne()).outcome, 'write');
  const page = await new Promise((resolve, reject) => resumed.listenPage(resolve, reject, { pageLimit: 1 }));
  assert.equal(page.rows[0].title, 'Offline draft');
  assert.equal(page.rows[0].priority, 'High');
  assert.equal(page.nextCursor, 'one');
  const empty = await new Promise((resolve, reject) => resumed.listenPage(resolve, reject, { after: page.nextCursor }));
  assert.deepEqual(empty.rows, []);
  const current = (await sdk.getDoc(task(candidate))).data();
  await resumed.enqueue(makeIntent(current, 'guest', 'conflict-1', { title: 'Local title' }));
  await owner.pilot.patch(makeIntent(current, 'owner', 'peer-title-1', { title: 'Shared title' }));
  assert.equal((await resumed.flushOne()).outcome, 'review');
  await resumed.close();
  assert.equal(held.size, 0);

  const reviewSession = await openTaskSync(args);
  t.after(() => reviewSession.close());
  await assert.rejects(reviewSession.rebaseReview('conflict-1', 'confirmed-1'), /Review the current/);
  const preview = await reviewSession.previewReview();
  assert.equal(preview.desired.title, 'Local title');
  assert.equal(preview.shared.title, 'Shared title');
  const beforeConcurrent = (await sdk.getDoc(task(owner))).data();
  await owner.pilot.patch(makeIntent(beforeConcurrent, 'owner', 'peer-title-2', { title: 'Newer shared title' }));
  assert.equal((await reviewSession.rebaseReview('conflict-1', 'confirmed-1')).outcome, 'queued');
  assert.equal((await reviewSession.flushOne()).outcome, 'review');
  assert.equal((await reviewSession.previewReview()).shared.title, 'Newer shared title');
  assert.equal((await reviewSession.rebaseReview('confirmed-1', 'confirmed-2')).outcome, 'queued');
  assert.equal((await reviewSession.flushOne()).outcome, 'write');
  assert.equal((await sdk.getDoc(task(owner))).data().title, 'Local title');
  const offlineCreate = makeCreateIntent(pid, 'offline', 'guest', 'Recovered creation', 'Medium', 'create-offline');
  await reviewSession.enqueue(offlineCreate);
  assert.equal(await candidate.pilot.getTask(pid, 'offline'), null);
  await reviewSession.close();
  const afterRestart = await openTaskSync(args);
  t.after(() => afterRestart.close());
  assert.equal((await afterRestart.flushOne()).outcome, 'write');
  assert.equal((await owner.pilot.getTask(pid, 'offline')).title, 'Recovered creation');
  await afterRestart.enqueue(offlineCreate);
  assert.equal((await afterRestart.flushOne()).outcome, 'duplicate');
  await afterRestart.close();
  assert.equal(held.size, 0);
  assert.equal((await sdk.getDoc(project(owner))).data().revision, 2);
  await assertFails(candidate.pilot.grant(pid, 'owner', null));

  const pending = await send('guest@example.test', 'manager');
  await assertFails(candidate.pilot.acceptInvitation(pid, pending.invitationId));
  await owner.pilot.grant(pid, 'guest', null);
  await assertFails(sdk.getDoc(task(candidate)));
  assert.deepEqual(await candidate.pilot.listProjects(), { rows: [], nextCursor: null });
  await assertFails(candidate.pilot.acceptInvitation(pid, pending.invitationId));
  const revoked = await send('guest@example.test');
  assert.deepEqual(await owner.pilot.revokeInvitation(pid, revoked.invitationId), { outcome: 'write' });
  assert.deepEqual(await owner.pilot.revokeInvitation(pid, revoked.invitationId), { outcome: 'duplicate' });
  await assert.rejects(candidate.pilot.acceptInvitation(pid, revoked.invitationId), /unavailable/);
  const expired = await send('guest@example.test');
  await env.withSecurityRulesDisabled(async admin => {
    await sdk.updateDoc(invitation({ db: admin.firestore() }, expired.invitationId), { expiresAt: sdk.Timestamp.fromMillis(0) });
  });
  await assertFails(candidate.pilot.acceptInvitation(pid, expired.invitationId));

  const next = await send('guest@example.test', 'viewer');
  const race = await Promise.all([
    candidate.pilot.acceptInvitation(pid, next.invitationId),
    candidate.pilot.acceptInvitation(pid, next.invitationId),
  ]);
  assert.deepEqual(race.map(result => result.outcome).sort(), ['duplicate', 'write']);
  await assertFails(candidate.pilot.createTask(pid, 'two', 'Denied', 'Medium', 'create-2'));
  await assertFails(sdk.updateDoc(project(candidate), { ownerUid: 'guest' }));
});
