// /scripts/moc-shared-screens.cjs
'use strict';

const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { meter } = require('./moc-scenarios.cjs');
const { createSparkPilot } = require('../src/cloud/spark/transport.cjs');
const { openTaskSync } = require('../src/cloud/spark/taskSync.cjs');
const { makeCreateIntent, makeIntent } = require('../src/cloud/spark/model.cjs');
const { makeCommentIntent } = require('../src/cloud/spark/taskNotes.cjs');
const { makeTimeIntent } = require('../src/cloud/spark/taskTime.cjs');

function observe(session, options, predicate = () => true) {
  let timer;
  const first = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(Error('Timed out waiting for a verified task page')), 15000);
    session.listenPage(page => { if (predicate(page)) resolve(page); }, reject, options);
  });
  return first.finally(() => clearTimeout(timer));
}

async function sharedScreenScenarios(env, sdk, samples) {
  const projectId = 'demo-milvayo-spark';
  const users = ['moc-screen-owner', 'moc-screen-member'];
  const databases = users.map(uid => env.authenticatedContext(uid, { email_verified: true }).firestore());
  const measured = meter(sdk);
  const rows = [];
  const listeners = new Set();
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  let account = users[0];
  let epoch = 0;
  const controller = {
    captureVerifiedScope() {
      const uid = account, captured = epoch;
      return { uid, projectId, key: projectId + ':' + uid,
        assertCurrent() { assert.equal(epoch, captured, 'Account scope changed'); } };
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  function switchAccount(uid) {
    account = uid;
    epoch++;
    for (const notify of listeners) notify({ status: 'verified', account: { uid } });
  }
  function open(index, project) {
    return openTaskSync({ controller, db: databases[index], sdk: measured.sdk, storage, projectId: project });
  }
  async function measure(name, action) {
    measured.reset();
    const start = performance.now();
    await action();
    rows.push({ name, mode: 'emulator', latencyMs: performance.now() - start, ...measured.snapshot() });
  }
  for (let i = 0; i < samples; i++) {
    switchAccount(users[0]);
    const project = 'moc-screen-' + i;
    const owner = createSparkPilot({ db: databases[0], sdk, uid: users[0], projectId });
    const directory = createSparkPilot({ db: databases[0], sdk: measured.sdk, uid: users[0], projectId });
    await owner.createProject(project, 'Shared screen fixture');
    await owner.grant(project, users[1], 'contributor');
    await owner.createTask(project, 'first', 'Original', 'Low', 'create-first');
    await owner.createTask(project, 'second', 'Second', 'Low', 'create-second');
    const comment = id => makeCommentIntent(project, 'first', users[0], id, 'Shared comment');
    const time = id => makeTimeIntent(project, 'first', users[0], id, { day: 20100, hundredths: 125, note: '' });
    await owner.addComment(comment('seed-comment'));
    await owner.addTime(time('seed-time'));
    let session, peer, first;
    const sessions = [];
    try {
      await measure('shared-screen-open-and-edit', async () => {
        assert.equal((await directory.listProjects({ pageLimit: 1 })).rows[0].role, 'owner');
        session = await open(0, project);
        sessions.push(session);
        first = await observe(session, { pageLimit: 1 });
        await assert.rejects(open(0, project), /already open/);
        const intents = [
          makeCreateIntent(project, 'third', users[0], 'Created from the shared screen', 'Medium', 'create-third'),
          makeIntent(first.rows[0], users[0], 'title', { title: 'Updated', priority: 'High' }),
          comment('new-comment'), time('new-time'),
        ];
        for (const intent of intents) {
          await session.enqueue(intent);
          assert.equal((await session.flushOne()).outcome, 'write');
        }
      });
      await measure('shared-screen-pagination', async () => {
        const second = await observe(session, { pageLimit: 1, after: first.nextCursor });
        assert.equal(second.rows[0].id, 'second');
        for (const list of [session.listComments, session.listTime]) {
          const page = await list('first', { pageLimit: 1 });
          const next = await list('first', { pageLimit: 1, after: page.nextCursor });
          assert.equal(next.rows.length, 1);
          assert.notEqual(page.rows[0].id, next.rows[0].id);
        }
      });
      await measure('shared-screen-navigation', async () => {
        await session.close();
        session = await open(0, project);
        sessions.push(session);
        const page = await observe(session, { pageLimit: 1 });
        assert.equal(page.rows[0].title, 'Updated');
      });
      await measure('shared-screen-reconnect', async () => {
        await sdk.disableNetwork(databases[0]);
        try {
          await session.enqueue(time('offline-time'));
          assert.equal(session.journal().length, 1);
        } finally {
          await sdk.enableNetwork(databases[0]);
        }
        assert.equal((await session.flushOne()).outcome, 'write');
        assert.equal(session.journal().length, 0);
      });
      await measure('shared-screen-account-switch', async () => {
        await session.enqueue(time('owner-only'));
        switchAccount(users[1]);
        await session.close();
        assert.throws(() => session.journal(), /closed/);
        peer = await open(1, project);
        sessions.push(peer);
        assert.equal(peer.journal().length, 0);
        await observe(peer, { pageLimit: 1 });
        await peer.close();
        switchAccount(users[0]);
        session = await open(0, project);
        sessions.push(session);
        assert.equal(session.journal()[0].intent.mutationId, 'owner-only');
      });
      await session.close();
      switchAccount(users[1]);
      peer=await open(1,project);
      sessions.push(peer);
      let visible, denied;
      const lost=new Promise(resolve=>{denied=resolve;});
      measured.reset();
      await new Promise((resolve,reject)=>peer.listenPage(page=>{
        visible=page.rows;
        resolve();
      },error=>{visible=[]; denied(error); reject(error);}));
      assert.ok(visible.length);
      const initial=measured.snapshot();
      let revoke;
      const issuer=meter(sdk);
      const admin=createSparkPilot({db:databases[0],sdk:issuer.sdk,uid:users[0],projectId});
      await measure('c8-revoked-listener-stop',async()=>{
        await admin.grant(project,users[1],null);
        revoke=issuer.snapshot();
        issuer.reset();
        // Force query reevaluation on emulators that defer dependent ACL changes.
        await admin.createTask(project,'after-revoke','Private','Low','after-revoke');
        assert.equal(revoke.writes,1);
        let timer;
        try {
          const error=await Promise.race([lost,new Promise((_,reject)=>{
            timer=setTimeout(()=>reject(Error('Revocation timeout')),15000);
          })]);
          assert.equal(error.code,'permission-denied');
        } finally {clearTimeout(timer);}
        assert.deepEqual(visible,[]);
        assert.throws(()=>peer.journal(),/closed/);
      });
      Object.assign(rows.at(-1),{initial,ownerRevoke:revoke,ownerProbe:issuer.snapshot()});
      assert.equal(rows.at(-1).listenerStops,1);
    } finally {
      for (const item of sessions) await item.close();
    }
  }
  return rows;
}

module.exports = { sharedScreenScenarios };
