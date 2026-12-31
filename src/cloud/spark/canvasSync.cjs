// /src/cloud/spark/canvasSync.cjs
'use strict';

const { id, incarnation } = require('./model.cjs');
const { openOutbox } = require('./outbox.cjs');
const { normalizeIntent, rowKey, validateWorkingSet, validateCloudRow, stable } = require('./canvasModel.cjs');
const { createCanvasTransport } = require('./canvasTransport.cjs');

const active = new Set();

async function openCanvasSync({target, controller, db, sdk, storage, projectId, boardId, acquireWriter }) {
  const scope = controller.captureVerifiedScope();
  const pid = id(projectId), bid = id(boardId);
  const lease = 'spark-journal:' + scope.key + ':' + pid + ':canvas:' + bid;
  const transport = createCanvasTransport({target, db, sdk, scope });
  if (active.has(lease)) throw Error('Canvas sync is already open for this account');
  active.add(lease);
  let release;
  try { release = await acquireWriter(lease); }
  catch (error) { active.delete(lease); throw error; }
  const operations = new Set();
  const confirmations = new Map();
  let project, header, page, watch;
  let known = new Map();
  let token, nextCursor;
  const invalidKeys = new Set();
  let closed = false, inaccessible = false;
  let review;
  let drain, stopAccount;

  function check() {
    if (closed) throw Error('Canvas sync is closed');
    scope.assertCurrent();
  }
  function stopPage() {
    token = undefined;
    watch?.();
    watch = undefined;
    page = undefined;
  }
  function close() {
    if (drain) return drain;
    closed = true;
    stopPage();
    stopAccount?.();
    confirmations.clear();
    review = undefined;
    known.clear();
    project = undefined;
    header = undefined;
    drain = Promise.allSettled(operations).then(release).finally(() => active.delete(lease));
    return drain;
  }
  function run(operation) {
    check();
    const pending = Promise.resolve().then(() => { check(); return operation(); });
    operations.add(pending);
    const done = () => operations.delete(pending);
    pending.then(done, done);
    return pending;
  }
  function verifyRow(key, row) {
    if (rowKey(row.kind, row.id) !== key) throw Error('Canvas row path mismatch');
    if (confirmations.has(key) && row.revision >= confirmations.get(key)) confirmations.delete(key);
  }

  try {
    check();
    stopAccount = controller.subscribe(state => {
      if (state.status !== 'verified' || state.account?.uid !== scope.uid) close();
    });
    const queue = await openOutbox({
      storage: {
        getItem: key => storage.getItem(scope.key + ':canvas:' + bid + ':' + key),
        setItem: (key, value) => storage.setItem(scope.key + ':canvas:' + bid + ':' + key, value),
      },
      uid: scope.uid, projectId: pid,
      codec: {
        namespace: 'canvas-v1',
        normalize(input) {
          const value = normalizeIntent(input);
          if (value.projectId !== pid || value.boardId !== bid || value.actor !== scope.uid) throw Error('Canvas scope mismatch');
          return value;
        },
      },
      transport: {
        stale(intent) {
          check();
          const root = incarnation(project?.lifecycle), parent = incarnation(header?.lifecycle);
          if (intent.kind === 'canvas-header') return !project || root.epoch !== intent.projectEpoch ||
            (intent.action === 'create' ? !!header : !header || parent.epoch !== intent.boardEpoch ||
              header.revision !== intent.revision);
          return root.epoch !== intent.projectEpoch || parent.epoch !== intent.boardEpoch ||
            intent.rows.some(target => {
              const current = known.get(rowKey(target.kind, target.id));
              return (current && incarnation(current.lifecycle).epoch !== target.epoch) ||
                Object.entries(target.references).some(([key,epoch])=>{
                  const reference=known.get(key);
                  return reference&&incarnation(reference.lifecycle).epoch!==epoch;
                });
            });
        },
        async apply(intent, options) {
          check();
          if (inaccessible) throw Object.assign(Error('Canvas access needs verification'), { code: 'permission-denied' });
          if (!project || (!header && intent.kind !== 'canvas-header')) throw Error('Verify Canvas access before sending drafts');
          const result = await transport.apply(intent, options);
          check();
          if (intent.kind === 'canvas-header' && header && intent.action === 'patch') {
            header = { ...header, title: intent.title, revision: result.revision };
          }
          for (const [key, revision] of Object.entries(result.revisions ?? {})) {
            if ((page?.get(key)?.revision ?? 0) < revision) confirmations.set(key, revision);
          }
          return result;
        },
      },
    });
    check();
    return {
      close,
      attachCreation(verifiedProject) {
        check();
        if (verifiedProject?.id !== pid || !['owner','manager','contributor'].includes(verifiedProject.role))
          throw Error('Canvas creation scope changed');
        project = verifiedProject;
      },
      attach(verifiedProject, verifiedBoard) {
        check();
        if (verifiedProject?.id !== pid || !['owner','manager','contributor','commenter','viewer'].includes(verifiedProject.role) ||
          verifiedBoard?.id !== bid || verifiedBoard.projectId !== pid ||
          verifiedBoard.canvasVersion !== 1 || verifiedBoard.state !== 'published') throw Error('Canvas directory scope changed');
        project = verifiedProject;
        header = verifiedBoard;
        return { project, header };
      },
      refresh: () => run(async () => {
        try {
          const [root, board] = await Promise.all([transport.openProject(pid), transport.openBoard(pid, bid)]);
          check();
          if (root?.id !== pid || board?.id !== bid || board.projectId !== pid || board.state !== 'published') {
            throw Error('Shared Canvas is unavailable');
          }
          project = root;
          header = board;
          inaccessible = false;
          return { project, header };
        } catch (error) {
          inaccessible = true;
          stopPage();
          known.clear();
          project = undefined;
          header = undefined;
          throw error;
        }
      }),
      watchPage(cursor, onPage, onError) {
        check();
        if (!header) throw Error('Verify Canvas access before opening rows');
        if (cursor !== undefined && (!nextCursor || cursor !== nextCursor)) throw Error('Canvas page cursor is no longer current');
        stopPage();
        if (cursor === undefined) { known.clear(); invalidKeys.clear(); }
        nextCursor = undefined;
        const current = Symbol('Canvas page');
        token = current;
        function fail(error) {
          if (token !== current || closed) return;
          inaccessible = true;
          stopPage();
          known.clear();
          onError(error);
        }
        watch = transport.watchPage(pid, bid, cursor, snapshot => {
          if (token !== current || closed) return;
          try {
            const next = new Map();
            const invalid = [];
            for (const doc of snapshot.docs) {
              const row = doc.data();
              try {
                const entry = validateWorkingSet([validateCloudRow(row)], pid, bid);
                if (!entry.has(doc.id)) throw Error('Canvas row path mismatch');
                next.set(doc.id, row);
              } catch { invalid.push(doc.id); }
            }
            for (const key of invalid) { known.delete(key); invalidKeys.add(key); }
            for (const key of next.keys()) invalidKeys.delete(key);
            const merged = new Map([...known, ...next]);
            validateWorkingSet([...merged.values()], pid, bid);
            for (const [key, row] of next) verifyRow(key, row);
            known = merged;
            page = next;
            nextCursor = snapshot.docs.length === 100 ? snapshot.docs.at(-1)?.id : undefined;
            onPage({ rows: [...known.values()], complete: snapshot.docs.length < 100 && !invalidKeys.size,
              invalid: [...invalidKeys], cursor: nextCursor });
          } catch (error) { fail(error); }
        }, fail);
      },
      enqueue: intent => run(() => queue.enqueue(intent)),
      retainDraft: intent => run(() => queue.retainDraft(Array.isArray(intent) ? intent : [intent])),
      flushOne: options => run(() => queue.flushOne(options)),
      discardReview: mutationId => run(async () => {
        await queue.resolveReview(mutationId);
        review = undefined;
      }),
      previewReview: mutationId => run(async () => {
        const entry = queue.snapshot()[0];
        if (entry?.state !== 'review' || entry.intent.mutationId !== mutationId) throw Error('Canvas review changed');
        const rows = await Promise.all(entry.intent.rows.map(async target => {
          const key = rowKey(target.kind, target.id);
          const row = await transport.readRow(pid, bid, key);
          if (row) validateWorkingSet([validateCloudRow(row)], pid, bid);
          return { key, row, target };
        }));
        check();
        const matches = rows.every(({ row, target }) => row && row.id === target.id &&
          incarnation(row.lifecycle).epoch === target.epoch + Number(['archive','restore'].includes(target.action)) &&
          stable(row.data) === stable(target.desired));
        review = matches ? { mutationId, rows } : undefined;
        return { matches, rows: rows.map(({ key, row }) => ({ key, data: row?.data, revision: row?.revision })) };
      }),
      acceptReviewMatch: mutationId => run(async () => {
        if (review?.mutationId !== mutationId) throw Error('Preview the current matching Canvas review');
        const match = review;
        await queue.resolveReview(mutationId);
        check();
        for (const { key, row } of match.rows) {
          if ((page?.get(key)?.revision ?? 0) < row.revision) confirmations.set(key, row.revision);
        }
        review = undefined;
      }),
      async confirmRow(key) {
        return run(async () => {
          const row = await transport.readRow(pid, bid, key);
          check();
          validateWorkingSet([validateCloudRow(row)], pid, bid);
          verifyRow(key, row);
          const updated=new Map(known);
          updated.set(key,row);
          validateWorkingSet([...updated.values()],pid,bid);
          known=updated;
          return row;
        });
      },
      snapshot() {
        check();
        return { journal: queue.snapshot(), awaiting: [...confirmations.keys()] };
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
function blocksCanvasDismissal({ pending, draft }) {
  return pending || draft !== null && draft !== undefined;
}
module.exports = { openCanvasSync, blocksCanvasDismissal };
