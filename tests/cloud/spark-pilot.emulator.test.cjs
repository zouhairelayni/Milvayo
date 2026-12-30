// /tests/cloud/spark-pilot.emulator.test.cjs
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const M = require('../../src/cloud/spark/model.cjs');
test('Spark pilot Security Rules deny cross-project reads, privilege escalation and malformed writes', {
  skip: process.env.MILVAYO_SPARK_EMULATORS !== '1' ? 'Requires dedicated Spark Firestore emulator at 127.0.0.1:8189' : false,
  timeout: 60000
}, async t => {
  const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
  const sdk = require('firebase/compat/app');
  require('firebase/compat/firestore');
  const stamp = () => sdk.firestore.FieldValue.serverTimestamp();
  const env = await initializeTestEnvironment({ projectId: 'demo-milvayo-spark',
    firestore: { host: '127.0.0.1', port: 8189, rules: fs.readFileSync('spark.firestore.rules', 'utf8') } });
  t.after(() => env.cleanup());
  await env.clearFirestore();
  const a = env.authenticatedContext('a', {email_verified:true}).firestore(), b = env.authenticatedContext('b', {email_verified:true}).firestore(),
    c = env.authenticatedContext('c', {email_verified:true}).firestore(), guest = env.unauthenticatedContext().firestore();
  const root = d => d.doc('sparkProjects/p'), task = d => d.doc('sparkProjects/p/tasks/t');
  const unverified = env.authenticatedContext('a', {email_verified:false}).firestore();
  const project = M.makeProject('p', 'a', 'Project');
  await assertFails(root(unverified).set(project));
  await assertSucceeds(root(a).set(project));
  await assertFails(root(unverified).get());
  await assertFails(root(a).set(project)); // create cannot overwrite
  await assertFails(root(b).get()); await assertFails(root(guest).get());
  await assertFails(root(b).update({ roles: { b: 'manager' }, memberUids: ['a', 'b'], revision: 2 }));
  const grant = M.changeMember(project, 'a', 'b', 'contributor');
  await assertSucceeds(root(a).update({ ...grant, revision: 2 }));
  await assertSucceeds(root(b).get());
  await assertSucceeds(b.collection('sparkProjects').where('memberUids', 'array-contains', 'b').limit(100).get());
  await assertFails(b.collection('sparkProjects').limit(100).get());
  await assertFails(root(a).update({ memberUids: ['a', 'b', 'c'], revision: 3 }));
  await assertFails(root(b).update({ ownerUid: 'b', revision: 3 }));
  const record = { ...M.makeTask('p', 't', 'b', 'Task', 'Medium', 'create-1'), updatedAt: stamp() };
  await assertFails(task(c).set({...M.makeTask('p','t','c','Task','Medium','create-1'),updatedAt:stamp()}));
  await assertFails(a.collection('sparkProjects/p/tasks').get());
  await assertFails(a.collectionGroup('tasks').limit(1).get());
  await assertFails(root(a).update({ extra: true, revision: 3 }));
  await assertFails(root(c).set({ ...project, ownerUid:'c', roles:{a:'viewer'}, memberUids:['c','a'], revision:3 }));
  const batch=c.batch();
  batch.update(root(c),{roles:{b:'contributor',c:'manager'},memberUids:['a','b','c'],revision:3});
  batch.set(task(c),{...M.makeTask('p','t','c','Task','Medium','create-1'),updatedAt:stamp()});
  await assertFails(batch.commit());
  assert.equal((await task(a).get()).exists,false);
  await assertSucceeds(task(b).set(record));
  await assertFails(task(c).get()); await assertFails(task(guest).get());
  await assertFails(task(b).set(record));
  const edit = { title: 'Renamed', revision: 2, lastMutation: { actor: 'b', id: 'operation-1', patch: { title: 'Renamed' } }, updatedAt: stamp() };
  await assertSucceeds(task(b).update(edit));
  await assertFails(task(b).update({ ...edit, revision: 3, priority: 'High' }));
  await assertFails(task(b).update({ ...edit, revision: 3, lastMutation: { ...edit.lastMutation, actor: 'a', id: 'spoof' } }));
  await assertFails(task(b).delete());
  await assertSucceeds(root(a).update({ roles: {}, memberUids: ['a'], revision: 3, inviteEpoch: 1 }));
  await assertFails(task(b).get());
  await assertFails(task(b).update({ title: 'Revoked', revision: 3, lastMutation: { actor: 'b', id: 'operation-2', patch: { title: 'Revoked' } }, updatedAt: stamp() }));
  assert.equal((await task(a).get()).data().title, 'Renamed');
});
