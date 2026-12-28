// /src/cloud/spark/taskSync.cjs
'use strict';

const { id, incarnation, makeIntent } = require('./model.cjs');
const { openOutbox } = require('./outbox.cjs');
const { createSparkPilot } = require('./transport.cjs');
const active = new Set();

async function openTaskSync({ controller, db, sdk, storage, projectId, acquireWriter, editVersion }) {
  const scope = controller.captureVerifiedScope();
  const pid = id(projectId);
  const lease = scope.key + ':' + pid;
  if (active.has(lease)) throw Error('Project sync is already open for this account');
  active.add(lease);
  let closed = false;
  let stopListener;
  let stopAccount;
  let drained;
  let releaseWriter;
  let preview;
  let pageToken;
  let projectSnapshot;
  let taskPage;
  const operations = new Set();
  function check() {
    if (closed) throw Error('Project sync is closed');
    scope.assertCurrent();
  }
  function stopPage() {
    pageToken = null;
    taskPage = null;
    stopListener?.();
    stopListener = null;
  }
  function close() {
    if (drained) return drained;
    closed = true;
    preview = null;
    stopPage();
    stopAccount?.();
    drained = Promise.allSettled(operations).then(() => releaseWriter?.()).finally(() => active.delete(lease));
    return drained;
  }
  function run(operation) {
    check();
    const result = Promise.resolve().then(() => {
      check();
      return operation();
    });
    operations.add(result);
    const done = () => operations.delete(result);
    result.then(done, done);
    return result;
  }

  try {
    releaseWriter = await acquireWriter?.('spark-journal:' + lease);
    check();
    const transport = createSparkPilot({ db, sdk, uid: scope.uid, projectId: scope.projectId });
    const queue = await openOutbox({
      uid: scope.uid,
      projectId: pid,
      storage: {
        getItem: key => storage.getItem(scope.key + ':' + key),
        setItem: (key, value) => storage.setItem(scope.key + ':' + key, value),
      },
      transport: {
        stale(intent) {
          check();
          const transition = ['tombstone', 'restore'].includes(intent.kind);
          if (projectSnapshot) {
            const root = incarnation(projectSnapshot.lifecycle);
            if (transition && !intent.taskId) return root.epoch !== intent.epoch;
            if (root.state !== 'active' || root.epoch !== (intent.projectEpoch ?? 0)) return true;
          }
          const row = taskPage?.rows.find(item => item.id === intent.taskId);
          if (!row || intent.kind === 'create') return false;
          const current = incarnation(row.lifecycle);
          if (transition) return current.epoch !== intent.epoch || row.revision !== intent.revision;
          return current.state !== 'active' || current.epoch !== (intent.taskEpoch ?? intent.parentEpoch ?? 0);
        },
        async transition(intent) {
          check();
          if (intent.taskId && intent.editVersion !== editVersion) throw Object.assign(Error('Stale lifecycle schema'), { code: 'conflict' });
          const response = await transport.transition(intent);
          check();
          return response;
        },
        async create(intent) {
          check();
          const response = await transport.createTask(pid, intent.taskId, intent.desired.title, intent.desired.priority, intent.mutationId, intent.projectEpoch);
          check();
          return response;
        },
        async comment(intent) {
          check();
          const method = intent.kind === 'comment-add' ? transport.addComment : transport.removeComment;
          const response = await method(intent);
          check();
          return response;
        },
        async addTime(intent) {
          check();
          const response = await transport.addTime(intent);
          check();
          return response;
        },
        async patch(intent, options) {
          check();
          if (intent.editVersion !== editVersion) throw Object.assign(Error('Stale edit schema'), { code: 'conflict' });
          const response = await transport.patch(intent, options);
          check();
          return response;
        },
      },
    });
    check();
    stopAccount = controller.subscribe(state => {
      if (state.account?.uid !== scope.uid || state.status !== 'verified') close();
    });
    return {
      observeProject(snapshot) {
        check();
        if (snapshot?.id !== undefined && snapshot.id !== pid) throw Error('Project scope mismatch');
        if (snapshot && (!projectSnapshot ||
            incarnation(snapshot.lifecycle).epoch >= incarnation(projectSnapshot.lifecycle).epoch)) projectSnapshot = snapshot;
      },
      enqueue: intent => run(() => queue.enqueue(intent)),
      retainDraft: intents => run(() => queue.retainDraft(intents)),
      flushOne: () => run(() => queue.flushOne()),
      journal() { check(); return queue.snapshot(); },
      listComments: (taskId, options) => run(async () => {
        const result = await transport.listComments(pid, taskId, options);
        check();
        return result;
      }),
      listTime: (taskId, options) => run(async () => {
        const result = await transport.listTime(pid, taskId, options);
        check();
        return result;
      }),
      previewReview: () => run(async () => {
        preview = null;
        const row = queue.snapshot()[0];
        if (row?.state !== 'review') throw Error('No queued edit needs review');
        if (row.intent.kind === 'comment-add' || row.intent.kind === 'comment-remove') {
          throw Error('A comment operation cannot be reapplied as a task edit');
        }
        if (['time-add', 'tombstone', 'restore'].includes(row.intent.kind)) {
          return { mutationId: row.intent.mutationId, kind: row.intent.kind, desired: row.intent.desired,
            error: row.error, shared: null };
        }
        const current = await transport.getTask(pid, row.intent.taskId, editVersion);
        check();
        if (queue.snapshot()[0]?.intent.mutationId !== row.intent.mutationId) throw Error('The queued review changed');
        preview = { mutationId: row.intent.mutationId, current };
        return { mutationId: preview.mutationId, kind: row.intent.kind, desired: row.intent.desired, error: row.error,
          shared: current ? { title: current.title, priority: current.priority,
            ...(editVersion === 1 ? { description: current.description, status: current.status } : {}) } : null };
      }),
      discardReview: mutationId => run(() => queue.resolveReview(mutationId)),
      rebaseReview: (mutationId, nextId) => run(async () => {
        const row = queue.snapshot()[0];
        if (row?.state !== 'review' || row.intent.mutationId !== mutationId ||
            preview?.mutationId !== mutationId || !preview.current) {
          throw Error('Review the current shared task before retrying');
        }
        if (row.intent.kind !== undefined || ['permission-denied', 'invalid-argument', 'stale-lifecycle'].includes(row.error)) {
          throw Error('This edit cannot be reapplied from conflict review');
        }
        const current = preview.current;
        const life = incarnation(current.lifecycle);
        const taskEpoch = row.intent.taskEpoch === undefined ? 0 : row.intent.taskEpoch;
        const root = projectSnapshot && incarnation(projectSnapshot.lifecycle);
        if (life.state !== 'active' || life.epoch !== taskEpoch ||
            (root && (root.state !== 'active' || root.epoch !== (row.intent.projectEpoch ?? 0)))) {
          throw Error('The task was archived or restored. Keep the original draft for review.');
        }
        const replacement = makeIntent(current, scope.uid, id(nextId), row.intent.desired);
        if (replacement && row.intent.projectEpoch !== undefined) replacement.projectEpoch = row.intent.projectEpoch;
        await queue.resolveReview(mutationId, replacement);
        check();
        preview = null;
        if (replacement) return { outcome: 'queued' };
        return editVersion === 1
          ? { outcome: 'matched', taskId: row.intent.taskId, confirmedRevision: current.revision }
          : { outcome: 'matched' };
      }),
      listenPage(onRows, onError, options) {
        check();
        stopPage();
        const token = Symbol();
        pageToken = token;
        const stop = transport.listenTasks(pid, page => {
          if (closed || pageToken !== token || page.fromCache || page.hasPendingWrites) return;
          try { scope.assertCurrent(); } catch { return; }
          taskPage = page;
          onRows(page);
        }, error => {
          if (closed || pageToken !== token) return;
          try { scope.assertCurrent(); } catch { return; }
          stopPage();
          if (error.code === 'permission-denied') close();
          onError(error);
        }, { ...options, editVersion });
        stopListener = stop;
        return () => { if (stopListener === stop) stopPage(); };
      },
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}

module.exports = { openTaskSync };
