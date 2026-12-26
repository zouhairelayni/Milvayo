// /tests/cloud/spark-notes.emulator.test.cjs
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { createSparkPilot } = require('../../src/cloud/spark/transport.cjs');
const { makeCommentIntent, makeCommentRemoval } = require('../../src/cloud/spark/taskNotes.cjs');

test('Spark task comments honor commenter roles, exact replay and removal without touching the project root', {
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
  const p = 'notes-' + randomUUID();
  const actor = uid => {
    const db = env.authenticatedContext(uid, { email_verified: true }).firestore();
    return { db, pilot: createSparkPilot({ db, sdk, uid, projectId }) };
  };
  const owner = actor('note-owner'), author = actor('note-author'), viewer = actor('note-viewer'), peer = actor('note-peer');
  const outsider = actor('note-outsider');
  const root = sdk.doc(owner.db, 'sparkProjects', p);
  const note = (user, id) => sdk.doc(user.db, 'sparkProjects', p, 'tasks', 'task', 'notes', id);
  await owner.pilot.createProject(p, 'Notes');
  await owner.pilot.createTask(p, 'task', 'Original task', 'Medium', 'create-1');
  await owner.pilot.grant(p, 'note-author', 'commenter');
  await owner.pilot.grant(p, 'note-peer', 'commenter');
  await owner.pilot.grant(p, 'note-viewer', 'viewer');
  const before = (await sdk.getDocFromServer(root)).data();
  await assertFails(author.pilot.createTask(p, 'forbidden', 'Denied', 'Medium', 'op-forbidden'));
  await assertFails(viewer.pilot.addComment(makeCommentIntent(p, 'task', 'note-viewer', 'try', 'Viewer draft')));
  await assertFails(author.pilot.addComment(makeCommentIntent(p, 'missing', 'note-author', 'try', 'Missing task')));
  const draft = makeCommentIntent(p, 'task', 'note-author', 'first', 'First comment');
  assert.equal((await author.pilot.addComment(draft)).outcome, 'write');
  assert.equal((await author.pilot.addComment(draft)).outcome, 'duplicate');
  await assert.rejects(author.pilot.addComment({ ...draft, desired: { body: 'Different payload' } }), { code: 'conflict' });
  await author.pilot.addComment(makeCommentIntent(p, 'task', 'note-author', 'second', 'Second comment'));
  const page = await viewer.pilot.listComments(p, 'task', { pageLimit: 1 });
  assert.equal(page.rows.length, 1);
  const page2 = await viewer.pilot.listComments(p, 'task', { after: page.nextCursor });
  assert.deepEqual(new Set([...page.rows, ...page2.rows].map(row => row.id)), new Set(['first', 'second']));
  await assertFails(outsider.pilot.listComments(p, 'task'));
  await assertFails(sdk.getDocs(sdk.query(sdk.collection(viewer.db, 'sparkProjects', p, 'tasks', 'task', 'notes'), sdk.limit(5))));
  await assertFails(sdk.updateDoc(note(author, 'first'), { body: 'Rewrite' }));
  await assertFails(peer.pilot.removeComment(makeCommentRemoval(p, 'task', 'note-peer', 'remove-peer', 'first')));
  const removal = makeCommentRemoval(p, 'task', 'note-author', 'remove-own', 'first');
  assert.equal((await author.pilot.removeComment(removal)).outcome, 'write');
  assert.equal((await author.pilot.removeComment(removal)).outcome, 'duplicate');
  await assert.rejects(author.pilot.addComment(draft), { code: 'conflict' });
  assert.equal((await sdk.getDocFromServer(note(viewer, 'first'))).data().body, '');
  assert.deepEqual((await viewer.pilot.listComments(p, 'task')).rows.map(row => row.id), ['second']);
  await assertFails(sdk.deleteDoc(note(owner, 'first')));
  await owner.pilot.removeComment(makeCommentRemoval(p, 'task', 'note-owner', 'remove-owner', 'second'));
  assert.deepEqual((await viewer.pilot.listComments(p, 'task')).rows, []);
  assert.deepEqual((await sdk.getDocFromServer(root)).data(), before);
});
