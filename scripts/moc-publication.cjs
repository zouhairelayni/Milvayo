// /scripts/moc-publication.cjs
'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
const { meter } = require('./moc-scenarios.cjs');
const { makeProject } = require('../src/domain/model.cjs');
const { migrationSourceFromWorkspace, planMigration, openMigrationStage } = require('../src/cloud/spark/migrationStage.cjs');
const { createSparkPilot } = require('../src/cloud/spark/transport.cjs');
const { planPublication, verifyLifecycleBackup } = require('../src/cloud/spark/publicationModel.cjs');
const { makeIntent } = require('../src/cloud/spark/model.cjs');
const { openTaskSync } = require('../src/cloud/spark/taskSync.cjs');
const { verifyBackup } = require('../src/cloud/recovery.cjs');
const { openPublicationSession } = require('../src/cloud/spark/publicationStage.cjs');
const { createPublication } = require('../src/cloud/spark/publication.cjs');

const sizes = { small: 4, medium: 18, large: 64 };

async function publicationScenarios(env, sdk, samples) {
  const uid = 'moc-publication-owner';
  const projectId = 'demo-milvayo-spark';
  const scope = { uid, projectId, key: uid, assertCurrent() {} };
  const db = env.authenticatedContext(uid, { email_verified: true }).firestore();
  const measured = meter(sdk);
  const api = createPublication({ db, sdk: measured.sdk, scope, enableCompact: true });
  const rows = [];
  async function measure(name, run, instrumentation = measured) {
    instrumentation.reset();
    const start = performance.now();
    const result = await run();
    rows.push({ name, ...result?.measurement, mode: 'emulator', latencyMs: performance.now() - start, ...instrumentation.snapshot() });
    return result;
  }
  async function stage(name, total, { deep = false, wide = false } = {}) {
    const project = makeProject({ id: name, name: 'Publication cost fixture',
      importedAt: '2026-01-01T00:00:00Z',
      boards: wide ? [{id:'extra-a',name:'Estación'}, {id:'extra-b',name:'Équipe'}] : [],
      tasks: Array.from({ length: total - (wide ? 4 : 2) }, (_, index) => ({
        id: 'task-' + index, title: 'Publication task',
        ...(deep && index % 40 !== 0 ? { parentId: 'task-' + (index - 1) } : {}),
        ...(wide ? { boardId: ['board-default','extra-a','extra-b'][index % 3],
          description: index === 0 ? '界'.repeat(12000) : '' } : {}),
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

  async function whole(session, total) {
    let chunks = 0;
    let peakHeapBytes = process.memoryUsage().heapUsed;
    await session.begin();
    const before = measured.snapshot();
    let next = 0;
    while (next < total) {
      const result = await session.appendChunk(next);
      assert.equal(result.outcome, 'write');
      next = result.next;
      chunks++;
      peakHeapBytes = Math.max(peakHeapBytes, process.memoryUsage().heapUsed);
    }
    assert.equal(next, total);
    const after = measured.snapshot();
    assert.equal((await session.publish()).outcome, 'write');
    peakHeapBytes = Math.max(peakHeapBytes, process.memoryUsage().heapUsed);
    return { measurement: {
      records: total, chunks, sampledPeakHeapBytes: peakHeapBytes,
      checkpointUploadBytes: after.uploadPayloadBytes - before.uploadPayloadBytes,
      checkpointDownloadBytes: after.downloadPayloadBytes - before.downloadPayloadBytes,
      // Each row can require up to four checks plus two addressed-existence
      // checks. The readback queries refer to the root for authorization.
      estimatedRulesAccessUpperBound: 6 * total + measured.snapshot().queryRequests,
    } };
  }

  async function measureTypedExport(pid, label, total, expected) {
    await measure('typed-export-' + label, async () => {
      const backup = verifyBackup(await api.exportProject(pid));
      const task = backup.records.find(row => row.kind === 'tasks' && row.id === 'task-0').data;
      assert.equal(task.title, expected);
      assert.equal(task.description, label === 'small' ? 'Details' : '界'.repeat(12000));
      const cost = measured.snapshot();
      assert.equal(cost.reads, total + 2);
      assert.equal(cost.queryRequests, 1);
      assert.equal(cost.queryResultDocs, total);
      return { measurement: { typedRows: total, portableRecords: backup.records.length, estimatedRulesAccessUpperBound: 1 } };
    });
  }

  async function measureTypedContention(pid) {
    const root = sdk.doc(db, 'sparkProjects', pid);
    const unchanged = (await sdk.getDocFromServer(root)).data();
    const competitorDb = env.authenticatedContext('moc-typed-competitor', { email_verified: true }).firestore();
    const competitor = createSparkPilot({ db: competitorDb, sdk, uid: 'moc-typed-competitor', projectId });
    const raw = createSparkPilot({ db, sdk, uid, projectId });
    await raw.grant(pid, 'moc-typed-competitor', 'contributor');
    const granted = (await sdk.getDocFromServer(root)).data();
    assert.deepEqual(granted, { ...unchanged, aclRevision: (unchanged.aclRevision ?? 0) + 1,
      roles: { ...unchanged.roles, 'moc-typed-competitor': 'contributor' },
      memberUids: [...unchanged.memberUids, 'moc-typed-competitor'] });

    for (const kind of ['disjoint', 'overlap', 'same-revision']) {
      const name = 'typed-denial-' + (kind === 'same-revision' ? kind : 'recovery-' + kind);
      const before = await raw.getTask(pid, 'task-0', 1);
      const wanted = makeIntent(before, uid, 'subject-' + kind, { title: 'Subject ' + kind });
      const field = kind === 'disjoint' ? 'description' : 'title';
      const other = makeIntent(before, 'moc-typed-competitor', 'other-' + kind, { [field]: 'Competitor ' + kind });
      const denial = Object.assign(Error('Injected pre-commit denial'), { code: 'permission-denied' });
      let invocations = 0;
      let injections = 0;
      const injected = meter({ ...sdk, async runTransaction(database, operation) {
        invocations++;
        if (invocations !== 1) return sdk.runTransaction(database, operation);
        try {
          return await sdk.runTransaction(database, async tx => {
            await operation(tx);
            injections++;
            throw denial;
          });
        } catch (error) {
          assert.equal(error, denial);
          assert.equal((await raw.getTask(pid, 'task-0', 1)).revision, before.revision);
          if (kind !== 'same-revision') assert.equal((await competitor.patch(other, { uncertain: false })).outcome, 'write');
          throw error;
        }
      } });
      const subject = createSparkPilot({ db, sdk: injected.sdk, uid, projectId });
      // Keep the existing meter for scenarios and use the same meter implementation for the injected SDK.
      await measure(name, async () => {
        if (kind === 'disjoint') assert.equal((await subject.patch(wanted, { uncertain: false })).outcome, 'write');
        else await assert.rejects(subject.patch(wanted, { uncertain: false }), { code: kind === 'overlap' ? 'conflict' : 'permission-denied' });
        assert.equal(injections, 1);
        assert.equal(invocations, 2);
        const cost = injected.snapshot();
        assert.equal(cost.reads, 2);
        assert.equal(cost.writeAttempts, kind === 'disjoint' ? 2 : 1);
        assert.equal(cost.writes, kind === 'disjoint' ? 1 : 0);
        // A same-revision recheck propagates the original denial through the second SDK invocation.
        assert.equal(cost.deniedRequests, kind === 'same-revision' ? 2 : 1);
        return { measurement: { injectedFailure: true, explicitTransactionInvocations: invocations,
          estimatedRulesAccessUpperBound: 2 + cost.writeAttempts } };
      }, injected);
      const after = await raw.getTask(pid, 'task-0', 1);
      assert.equal(after.revision, before.revision + ({ disjoint: 2, overlap: 1, 'same-revision': 0 })[kind]);
      assert.deepEqual((await sdk.getDocFromServer(root)).data(), granted);
    }
    for (const overlap of [false, true]) {
      const label = overlap ? 'overlap' : 'disjoint';
      const base = await raw.getTask(pid, 'task-0', 1);
      const yours = makeIntent(base, uid, 'race-' + label, { title: 'Race ' + label });
      const theirs = makeIntent(base, 'moc-typed-competitor', 'race-other-' + label,
        { [overlap ? 'title' : 'description']: 'Race competitor ' + label });
      await measure('typed-real-contention-' + label, async () => {
        const results = await Promise.allSettled([
          transport.patch(yours, { uncertain: false }), competitor.patch(theirs, { uncertain: false }),
        ]);
        const writes = results.filter(result => result.value?.outcome === 'write');
        assert.equal(writes.length, overlap ? 1 : 2);
        if (overlap) assert.equal(results.find(result => result.status === 'rejected').reason.code, 'conflict');
        const cost = measured.snapshot();
        return { measurement: { result: results[0].value?.outcome ?? results[0].reason.code,
          explicitTransactionInvocations: cost.transactionAttempts - cost.retries,
          estimatedRulesAccessUpperBound: cost.reads + cost.writeAttempts } };
      });
      assert.equal((await raw.getTask(pid, 'task-0', 1)).revision, base.revision + (overlap ? 1 : 2));
      assert.deepEqual((await sdk.getDocFromServer(root)).data(), granted);
    }
    await raw.grant(pid, 'moc-typed-competitor', null);
    assert.deepEqual((await sdk.getDocFromServer(root)).data(), { ...unchanged,
      aclRevision: (unchanged.aclRevision ?? 0) + 2, inviteEpoch: (unchanged.inviteEpoch ?? 0) + 1 });
  }

  async function lifecycleExport(pid,total) {
    await measure('lifecycle-export-'+total,async()=>{
      const {backup,lifecycle}=verifyLifecycleBackup(await api.exportProject(pid));
      assert.ok(lifecycle.tasks['task-0']||lifecycle.project);
      assert.ok(backup.records.some(row=>row.id==='task-0'));
      const counts=measured.snapshot();
      assert.equal(counts.reads,total+2);
      assert.equal(counts.queryResultDocs,total);
    });
  }

  async function typedLifecycle(pid,total) {
    const pilot=createSparkPilot({db,sdk:measured.sdk,uid,projectId});
    const base=await pilot.getTask(pid,'task-0',1);
    const project=await pilot.openProject(pid);
    const rootRef=sdk.doc(db,'sparkProjects',pid);
    const taskRef=sdk.doc(db,'sparkProjects',pid,'projectRecords','task-task-0');
    const before=(await sdk.getDocFromServer(rootRef)).data();
    const archive={projectId:pid,taskId:base.id,editVersion:1,actor:uid,kind:'tombstone',epoch:0,
      projectEpoch:project.lifecycle?.epoch??0,revision:base.revision,mutationId:'lifecycle-task-archive'};
    const restore={...archive,kind:'restore',epoch:1,revision:base.revision+1,mutationId:'lifecycle-task-restore'};
    async function transition(label,intent,outcome='write') {
      assert.equal((await measure('lifecycle-typed-'+label,()=>pilot.transition(intent))).outcome,outcome);
    }
    await transition('task-archive',archive);
    await transition('task-restore',restore);
    await transition('task-replay',restore,'duplicate');
    await measure('lifecycle-typed-obsolete-transition',()=>assert.rejects(pilot.transition(archive),{code:'conflict'}));
    assert.deepEqual((await sdk.getDocFromServer(rootRef)).data(),before);
    const restored=(await sdk.getDocFromServer(taskRef)).data();
    assert.equal(restored.lifecycle.epoch,2);
    assert.equal(restored.data.title,base.title);
    const root={projectId:pid,actor:uid,kind:'tombstone',epoch:0,revision:project.revision??1,mutationId:'lifecycle-root-archive'};
    const rootRestore={...root,kind:'restore',epoch:1,revision:root.revision+1,mutationId:'lifecycle-root-restore'};
    await transition('root-archive',root);
    await transition('root-restore',rootRestore);
    await transition('root-replay',rootRestore,'duplicate');
    assert.deepEqual((await sdk.getDocFromServer(taskRef)).data(),restored);
    const files=new Map();
    const journal=await openTaskSync({
      controller:{captureVerifiedScope:()=>scope,subscribe:()=>()=>{}},
      db,sdk:measured.sdk,projectId:pid,editVersion:1,
      storage:{getItem:key=>files.get(key),setItem:(key,value)=>files.set(key,value)},
    });
    try{
      const attempt=makeIntent(base,uid,'observed-stale-draft',{title:'Old draft'});
      journal.observeProject(await pilot.openProject(pid));
      await measure('lifecycle-typed-observed-stale-draft',async()=>{
        await journal.retainDraft([attempt]);
        assert.deepEqual(journal.journal(),[{intent:attempt,state:'review',error:'stale-lifecycle'}]);
      });
    }finally{await journal.close();}
    await lifecycleExport(pid,total);
  }

  const transport = createSparkPilot({ db, sdk: measured.sdk, uid, projectId });
  for (let sample = 0; sample < samples; sample++) {
    const pid = 'moc-typed-editable-' + sample;
    const archive = await (await stage(pid, sizes.small)).exportVerified();
    const session = api.preparePlan({ ...planPublication(archive), editVersion: 1 });
    await whole(session, sizes.small);
    const base = await transport.getTask(pid, 'task-0', 1);
    const initial = makeIntent(base, uid, 'initial', { title: 'Edit' });
    await measure('typed-edit', async () => {
      assert.equal((await transport.patch(initial)).outcome, 'write');
      return { measurement: { estimatedRulesAccessUpperBound: 2 } };
    });
    await measure('typed-edit-replay', async () => {
      assert.equal((await transport.patch(initial)).outcome, 'duplicate');
      return { measurement: { estimatedRulesAccessUpperBound: 1 } };
    });
    await measure('typed-edit-conflict', async () => {
      await assert.rejects(transport.patch(makeIntent(base, uid, 'overlap', { title: 'Overlap' }), { uncertain: false }),
        { code: 'conflict' });
      return { measurement: { estimatedRulesAccessUpperBound: 1 } };
    });
    const current = await transport.getTask(pid, base.id, 1);
    const multi = makeIntent(current, uid, 'multi', { description: 'Details', status: 'Validation', priority: 'High' });
    await measure('typed-edit-multiple', async () => {
      assert.equal((await transport.patch(multi)).outcome, 'write');
      return { measurement: { estimatedRulesAccessUpperBound: 2 } };
    });
    await measureTypedExport(pid, 'small', sizes.small, 'Edit');
    await measure('typed-open-by-id', async () => {
      assert.deepEqual(await transport.openProject(pid), { role: 'owner', editVersion: 1 });
      assert.equal(measured.snapshot().reads, 1);
    });
    await measure('typed-invalid-local-edit', () => {
      assert.throws(() => makeIntent(current, uid, 'invalid-local', { title: '\ud800' }), { code: 'invalid-argument' });
    });
    const files = new Map();
    const sync = await openTaskSync({ controller: { captureVerifiedScope: () => scope, subscribe: () => () => {} },
      db, sdk: measured.sdk, projectId: pid, editVersion: 1, storage: {
        getItem: async key => files.get(key), setItem: async (key, value) => files.set(key, value),
      } });
    try {
      await measure('typed-edit-offline-intent', async () => {
        await sync.enqueue(makeIntent(base, uid, 'offline', { title: 'Offline draft' }));
        assert.equal(sync.journal()[0].intent.mutationId, 'offline');
      });
      await measure('typed-edit-listener-reconnect', async () => {
        let first;
        let disconnected;
        let reconnected;
        let failure;
        const initial = new Promise(resolve => { first = resolve; });
        const cached = new Promise(resolve => { disconnected = resolve; });
        const live = new Promise(resolve => { reconnected = resolve; });
        const failed = new Promise((_, reject) => { failure = reject; });
        let offline = false;
        const stop = transport.listenTasks(pid, page => {
          if (page.rows.length !== 1 || page.hasPendingWrites) return;
          if (!offline && !page.fromCache) first();
          if (offline && page.fromCache) disconnected();
          if (offline && !page.fromCache) reconnected();
        }, failure, { editVersion: 1, pageLimit: 1 });
        const timer = setTimeout(() => failure(Error('Typed listener did not reconnect')), 15000);
        try {
          await Promise.race([failed, (async () => {
            await initial;
            offline = true;
            await sdk.disableNetwork(db);
            await cached;
            await sdk.enableNetwork(db);
            await live;
          })()]);
        } finally {
          clearTimeout(timer);
          stop();
          await sdk.enableNetwork(db);
        }
        return { measurement: { explicitNetworkCycles: 1, estimatedRulesAccessUpperBound: 2 } };
      });
    } finally { await sync.close(); }

    await measureTypedContention(pid);
    for (const [label, total] of [['medium', sizes.medium], ['large', sizes.large], ['bound-100', 100]]) {
      if (label === 'bound-100' && sample !== 0) continue;
      const exportId = 'moc-typed-' + label + '-' + sample;
      const exportArchive = await (await stage(exportId, total)).exportVerified();
      await whole(api.preparePlan({ ...planPublication(exportArchive), editVersion: 1 }), total);
      const task = await transport.getTask(exportId, 'task-0', 1);
      const result = await transport.patch(makeIntent(task, uid, 'export-edit',
        { title: '  العربية café 中文 😀  ', description: '界'.repeat(12000) }), { uncertain: false });
      assert.equal(result.outcome, 'write');
      await measureTypedExport(exportId, label, total, '  العربية café 中文 😀  ');
      if (label === 'bound-100') {
        await measure('typed-listener-pagination', async () => {
          const page = after => new Promise((resolve, reject) => {
            const stop = transport.listenTasks(exportId, value => {
              if (value.fromCache || value.hasPendingWrites) return;
              clearTimeout(timer);
              stop();
              resolve(value);
            }, error => {
              clearTimeout(timer);
              stop();
              reject(error);
            }, { editVersion: 1, pageLimit: 20, after });
            const timer = setTimeout(() => { stop(); reject(Error('Typed task page timed out')); }, 15000);
          });
          const first = await page(null);
          const second = await page(first.nextCursor);
          assert.equal(first.rows.length, 20);
          assert.equal(second.rows.length, 20);
          assert.equal(new Set([...first.rows, ...second.rows].map(row => row.id)).size, 40);
          assert.equal(measured.snapshot().peakListeners, 1);
          return { measurement: { pageSize: 20, estimatedRulesAccessUpperBound: 2 } };
        });
      }
    }
    const sourceId = 'moc-compact-reattach-' + sample;
    const source = await (await stage(sourceId, sizes.small)).exportVerified();
    const cloudId = 'p3-' + randomUUID();
    const partial = await api.prepareCompact({ exportVerified: async () => source }, cloudId);
    await partial.begin();
    const offset = (await partial.appendChunk(0)).next;
    const stages = new Map();
    const storage = { getItem: async key => stages.get(key), setItem: async (key, value) => stages.set(key, value) };
    const acquireWriter = async () => () => {};
    const reattached = await measure('compact-remote-only-reattach', async () => {
      const result = await openPublicationSession({ remoteId: cloudId, api, scope, storage, acquireWriter,
        source: () => source, compact: { newCloudId: () => assert.fail('Reattach must reuse remote ID') },
        openStage: id => openMigrationStage({ id, controller: { captureVerifiedScope: () => scope }, storage, acquireWriter }),
      });
      assert.equal(result.projectId, cloudId);
      assert.equal(result.sourceId, sourceId);
      assert.equal(measured.snapshot().reads, 1);
      return result;
    });
    try {
      await measure('compact-binding-progress', async () => {
        assert.equal((await reattached.progress()).next, offset);
        assert.equal(measured.snapshot().reads, 1);
      });
    } finally { await reattached.close(); }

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
    for (const [size, total] of Object.entries(sizes)) {
      const local = await stage('publication-pair-' + size + '-' + sample, total);
      const v2 = await api.prepare(local);
      const compact = await api.prepareCompact(local, 'p3-' + randomUUID());
      await measure('migration-v2-total-' + size, () => whole(v2, total));
      await measure('migration-compact-total-' + size, () => whole(compact, total));
    }
    const cancelled = await api.prepare(await stage('moc-publication-abort-' + sample, sizes.small));
    await cancelled.begin();
    await cancelled.append(0);
    await cancelled.append(1);
    await measure('migration-abort', async () => {
      for (let step = 0; step < 4; step++) await cancelled.abort();
      assert.equal((await cancelled.progress()).state, 'aborted');
    });
    const recoveryId = 'moc-owner-recovery-' + sample;
    const lost = await api.prepare(await stage(recoveryId, sizes.small));
    await lost.begin();
    await lost.appendChunk(0);
    await measure('migration-owner-recovery', async () => {
      const { migrationId, next } = await api.recovery(recoveryId);
      assert.equal(next, 2);
      for (let step = 0; step < 4; step++) await api.abortById(recoveryId, migrationId);
      assert.equal((await api.recovery(recoveryId)).state, 'aborted');
    });
  }
  for (const total of [18,64,100]) {
    const pid='moc-lifecycle-export-'+total;
    const local=await stage(pid,total);
    const session=api.preparePlan({...planPublication(await local.exportVerified()),editVersion:1});
    await whole(session,total);
    await transport.transition({projectId:pid,actor:uid,kind:'tombstone',epoch:0,revision:1,mutationId:'archive-export'});
    await lifecycleExport(pid,total);
  }
  for (let i=0;i<samples;i++) {
    const pid='moc-typed-lifecycle-'+i;
    const local=await stage(pid,4);
    const session=api.preparePlan({...planPublication(await local.exportVerified()),editVersion:1});
    await whole(session,4);
    await typedLifecycle(pid,4);
  }

  for (const compact of [false, true]) {
    const label = compact ? 'compact' : 'v2';
    const local = await stage('moc-chunk-cleanup-' + label, 6);
    const session = compact ? await api.prepareCompact(local, 'p3-' + randomUUID()) : await api.prepare(local);
    await session.begin();
    for (let next = 0; next < session.total;) next = (await session.appendChunk(next)).next;
    await measure('migration-chunk-cleanup-' + label, async () => {
      const { migrationId } = await api.recovery(session.projectId);
      for (let step = 0; step < 4; step++) await api.abortById(session.projectId, migrationId, { chunk: true });
      assert.equal((await api.recovery(session.projectId)).state, 'aborted');
    });
  }
  const duplicate = await api.prepare(await stage('moc-verified-duplicate-finalize', sizes.small));
  await whole(duplicate, sizes.small);
  await measure('migration-verified-duplicate-finalize', async () => {
    assert.equal((await duplicate.publish()).outcome, 'duplicate');
  });
  const directoryUid = 'moc-directory-mixed';
  const directoryDb = env.authenticatedContext(directoryUid, { email_verified: true }).firestore();
  const pilot = createSparkPilot({ db: directoryDb, sdk: measured.sdk, uid: directoryUid, projectId });
  const directory = createPublication({ db: directoryDb, sdk: measured.sdk,
    scope: { ...scope, uid: directoryUid }, enableCompact: true });
  await pilot.createProject('directory-editable', 'Editable project');
  const shared = await directory.prepare(await stage('directory-snapshot', sizes.small));
  await whole(shared, sizes.small);
  const pending = await directory.prepareCompact(await stage('directory-pending', sizes.small), 'p3-' + randomUUID());
  await pending.begin();
  await measure('migration-mixed-directory', async () => {
    const first = await pilot.listProjects({ pageLimit: 2 });
    assert.equal(first.rows[0].id, 'directory-editable');
    assert.equal(first.snapshots[0].state, 'published');
    const last = await pilot.listProjects({ after: first.nextCursor, pageLimit: 2 });
    assert.equal(last.snapshots[0].state, 'importing');
    assert.equal(last.nextCursor, null);
  });
  // Large fixtures run once each so default Termux verification stays bounded.
  for (const total of [100, 500, 1000]) {
    const local = await stage('publication-fixture-' + total, total);
    const compact = await api.prepareCompact(local, 'p3-' + randomUUID());
    await measure('migration-compact-total-' + total, () => whole(compact, total));
    await measure('migration-compact-export-' + total, async () => {
      assert.deepEqual(await api.exportProject(compact.projectId), await local.exportVerified());
    });
  }
  for (const [name, total, options] of [['deep', 120, {deep:true}], ['wide', 25, {wide:true}]]) {
    const local = await stage('publication-fixture-' + name, total, options);
    const compact = await api.prepareCompact(local, 'p3-' + randomUUID());
    await measure('migration-compact-' + name, () => whole(compact, total));
    assert.deepEqual(await api.exportProject(compact.projectId), await local.exportVerified());
  }
  return rows;
}

module.exports = { publicationScenarios };
