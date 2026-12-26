// /src/cloud/spark/taskSync.cjs
'use strict';

const { id } = require('./model.cjs');
const { openOutbox } = require('./outbox.cjs');
const { createSparkPilot } = require('./transport.cjs');
const active = new Set();

async function openTaskSync({ controller, db, sdk, storage, projectId }) {
  const scope = controller.captureVerifiedScope();
  const pid = id(projectId);
  const lease = scope.key + ':' + pid;
  if (active.has(lease)) throw Error('Project sync is already open for this account');
  active.add(lease);
  let closed = false;
  let stopListener;
  let stopAccount;
  let drained;
  const operations = new Set();
  function check() {
    if (closed) throw Error('Project sync is closed');
    scope.assertCurrent();
  }
  function stopPage() {
    stopListener?.();
    stopListener = null;
  }
  function close() {
    if (drained) return drained;
    closed = true;
    stopPage();
    stopAccount?.();
    drained = Promise.allSettled(operations).finally(() => active.delete(lease));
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
    const transport = createSparkPilot({ db, sdk, uid: scope.uid, projectId: scope.projectId });
    const queue = await openOutbox({
      uid: scope.uid,
      projectId: pid,
      storage: {
        getItem: key => storage.getItem(scope.key + ':' + key),
        setItem: (key, value) => storage.setItem(scope.key + ':' + key, value),
      },
      transport: {
        async patch(intent, options) {
          check();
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
      enqueue: intent => run(() => queue.enqueue(intent)),
      flushOne: () => run(() => queue.flushOne()),
      journal() { check(); return queue.snapshot(); },
      listenPage(onRows, onError, options) {
        check();
        stopPage();
        const stop = transport.listenTasks(pid, page => {
          if (closed || page.fromCache || page.hasPendingWrites) return;
          try { scope.assertCurrent(); } catch { return; }
          onRows(page);
        }, error => {
          if (closed) return;
          stopPage();
          if (error.code === 'permission-denied') close();
          onError(error);
        }, options);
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
