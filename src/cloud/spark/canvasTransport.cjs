// /src/cloud/spark/canvasTransport.cjs
'use strict';

const { id, canonicalText, incarnation } = require('./model.cjs');
const { rowKey, normalizeIntent, planWrites, encodeBackup, backupRecord, stable, MAX_ROWS, MAX_BOARD_BYTES } = require('./canvasModel.cjs');

const rowKeyForTask = value => 'task-' + id(value);

function createCanvasTransport({ db, sdk, scope }) {
  if (scope.projectId !== 'demo-milvayo-spark' || db?.app?.options?.projectId !== scope.projectId) {
    throw Error('Shared Canvas requires the Milvayo demo emulator');
  }
  const root = pid => sdk.doc(db, 'sparkProjects', id(pid));
  const board = (pid, bid) => sdk.doc(db, 'sparkProjects', id(pid), 'canvasBoards', id(bid));
  const row = (pid, bid, key) => sdk.doc(db, 'sparkProjects', id(pid), 'canvasBoards', id(bid), 'canvasRows', id(key));
  const page = (pid, bid, cursor) => sdk.query(
    sdk.collection(db, 'sparkProjects', id(pid), 'canvasBoards', id(bid), 'canvasRows'),
    sdk.orderBy(sdk.documentId()), ...(cursor === undefined ? [] : [sdk.startAfter(id(cursor))]), sdk.limit(100));
  async function checked(operation) {
    scope.assertCurrent();
    const result = await operation();
    scope.assertCurrent();
    return result;
  }
  function apply(input, { uncertain = false } = {}) {
    const intent = normalizeIntent(input);
    if (intent.actor !== scope.uid) throw Error('Canvas intent identity mismatch');
    if (intent.kind === 'canvas-header') return applyHeader(intent, uncertain);
    return checked(() => sdk.runTransaction(db, async tx => {
      scope.assertCurrent();
      const targets = intent.rows.map(item => row(intent.projectId, intent.boardId, rowKey(item.kind, item.id)));
      const snapshots = await Promise.all(targets.map(target => tx.get(target)));
      scope.assertCurrent();
      const { writes, ...result } = planWrites(intent, snapshots.map(snapshot => snapshot.data()));
      for (const write of writes) {
        const fields = { ...write.fields, updatedAt: sdk.serverTimestamp() };
        if (fields.lifecycle) fields.lifecycle = { ...fields.lifecycle, changedAt: sdk.serverTimestamp() };
        if (intent.rows[write.index].kind === 'thread' &&
          (write.action === 'create' || intent.rows[write.index].base.resolved !== fields.data.resolved)) {
          fields.resolvedAt = fields.data.resolved ? sdk.serverTimestamp() : null;
        }
        if (write.action === 'create') tx.set(targets[write.index], { ...fields, createdAt: sdk.serverTimestamp() });
        else tx.update(targets[write.index], fields);
      }
      return result;
    }, { maxAttempts: 2 }));
  }
  async function exportBoard(pid, bid) {
    return checked(async () => {
      const metadata = async () => {
        const snapshots = await Promise.all([root(pid), board(pid, bid)].map(ref => sdk.getDocFromServer(ref)));
        scope.assertCurrent();
        return snapshots.map(snapshot => snapshot.data());
      };
      async function scan() {
        const rows = [];
        let cursor;
        let bytes = 0;
        for (;;) {
          const snapshot = await sdk.getDocsFromServer(page(pid, bid, cursor));
          scope.assertCurrent();
          for (const doc of snapshot.docs) {
            const row = doc.data();
            if (rowKey(row.kind, row.id) !== doc.id) throw Error('Canvas row path mismatch');
            rows.push(row);
            bytes += require('../../store/importFiles.cjs').utf8Bytes(stable(row));
            if (rows.length > MAX_ROWS || bytes > MAX_BOARD_BYTES) throw Error('Canvas export exceeds the supported working set');
            cursor = doc.id;
          }
          if (snapshot.docs.length < 100) return rows;
        }
      }
      const [beforeProject, beforeBoard] = await metadata();
      if (beforeProject?.id !== pid || beforeBoard?.id !== bid || beforeBoard.projectId !== pid) throw Error('Canvas unavailable');
      const first = encodeBackup(beforeBoard, await scan());
      const secondRows = await scan();
      const [afterProject, afterBoard] = await metadata();
      if (stable(beforeProject) !== stable(afterProject) ||
        stable(backupRecord(beforeBoard)) !== stable(backupRecord(afterBoard)) ||
        first !== encodeBackup(afterBoard, secondRows)) {
        throw Object.assign(Error('Canvas changed during export; retry explicitly'), { code: 'conflict' });
      }
      return first;
    });
  }
  function headerFields(input, action, base, epoch) {
    const { projectId, boardId, mutationId, projectEpoch } = input;
    [projectId, boardId, mutationId].forEach(id);
    if (!Number.isSafeInteger(projectEpoch) || projectEpoch < 0) throw Error('Invalid project epoch');
    return { revision: base + 1, projectEpoch, updatedAt: sdk.serverTimestamp(),
      lastMutation: { id: mutationId, actor: scope.uid, baseRevision: base, projectEpoch,
        boardEpoch: epoch, rowEpoch: epoch, action, references: {} } };
  }
  function createBoard(input) {
    if (!canonicalText(input.title, 180, true)) throw Error('Invalid Canvas title');
    const fields = headerFields(input, 'create', 0, 0);
    return checked(() => sdk.setDoc(board(input.projectId, input.boardId), {
      ...fields, canvasVersion: 1, id: input.boardId, projectId: input.projectId,
      creatorUid: scope.uid, createdAt: sdk.serverTimestamp(), title: input.title, state: 'published',
    }));
  }
  async function applyHeader(intent, uncertain) {
    const { projectId, boardId, action, revision, boardEpoch, title } = intent;
    if (action !== 'create') return editBoard({ ...intent, epoch: boardEpoch });
    if (uncertain) {
      const snapshot = await checked(() => sdk.getDocFromServer(board(projectId, boardId)));
      if (snapshot.exists()) {
        const current = snapshot.data();
        const expected = headerFields(intent, 'create', 0, 0).lastMutation;
        if (current.id === boardId && current.projectId === projectId && current.canvasVersion === 1 &&
          current.state === 'published' && current.creatorUid === scope.uid && current.revision === 1 &&
          incarnation(current.lifecycle).epoch === 0 && current.title === title &&
          stable(current.lastMutation) === stable(expected)) return { outcome: 'duplicate', revision: current.revision };
        throw Object.assign(Error('A different Canvas board occupies the reserved ID'), { code: 'conflict' });
      }
    }
    await createBoard(intent);
    return { outcome: 'write', revision: revision + 1 };
  }
  function editBoard(input) {
    const { projectId, boardId, revision, epoch, action, title } = input;
    if (!['patch', 'archive', 'restore'].includes(action) ||
      !Number.isSafeInteger(revision) || revision < 1 || !Number.isSafeInteger(epoch) || epoch < 0 ||
      (action === 'patch' && !canonicalText(title, 180, true))) throw Error('Invalid Canvas header edit');
    const fields = headerFields(input, action, revision, epoch);
    const target = board(projectId, boardId);
    return checked(() => sdk.runTransaction(db, async tx => {
      scope.assertCurrent();
      const old = (await tx.get(target)).data();
      scope.assertCurrent();
      const nextEpoch = epoch + Number(action !== 'patch');
      if (old?.lastMutation?.id === input.mutationId && stable(old.lastMutation) === stable(fields.lastMutation) &&
        old.revision === revision + 1 && incarnation(old.lifecycle).epoch === nextEpoch &&
        (action !== 'patch' || old.title === title)) return { outcome: 'duplicate', revision: old.revision };
      if (!old || old.revision !== revision || incarnation(old.lifecycle).epoch !== epoch ||
        ((epoch % 2 === 1) !== (action === 'restore'))) {
        throw Object.assign(Error('Canvas header changed'), { code: 'conflict' });
      }
      if (action === 'patch') fields.title = title;
      else fields.lifecycle = { operationId: input.mutationId, actorUid: scope.uid, revision: fields.revision,
        epoch: nextEpoch, state: action === 'archive' ? 'tombstoned' : 'active', changedAt: sdk.serverTimestamp() };
      tx.update(target, fields);
      return { outcome: 'write', revision: fields.revision };
    }, { maxAttempts: 2 }));
  }
  const stagedRows = (pid, bid, last = false) => sdk.query(
    sdk.collection(db, 'sparkProjects', id(pid), 'canvasBoards', id(bid), 'canvasRows'),
    sdk.orderBy('importOrdinal', last ? 'desc' : 'asc'), sdk.limit(last ? 3 : 100));
  const importKeys = chunk => chunk.map(item => rowKey(item.kind, item.id));
  function sameAttempt(header, plan) {
    if (!header || header.id !== plan.boardId || header.projectId !== plan.projectId ||
      header.creatorUid !== scope.uid || header.manifest?.checksum !== plan.checksum ||
      header.manifest.count !== plan.rows.length) throw Error('A different Canvas import occupies this ID');
  }
  function verifyImported(actual, expected) {
    if (!actual || actual.importOrdinal !== expected.importOrdinal || actual.id !== expected.id ||
      actual.kind !== expected.kind || actual.boardId !== expected.boardId ||
      actual.projectId !== expected.projectId || actual.creatorUid !== scope.uid ||
      actual.revision !== 1 || stable(actual.data) !== stable(expected.data)) throw Error('Canvas import prefix differs from the archive');
  }
  function beginImport(plan, projectEpoch, mutationId) {
    if (plan.actor !== scope.uid) throw Error('Canvas import account changed');
    const input = { ...plan, projectEpoch, mutationId };
    return checked(() => sdk.setDoc(board(plan.projectId, plan.boardId), {
      ...headerFields(input, 'stage', 0, 0), canvasVersion: 1, id: plan.boardId, projectId: plan.projectId,
      creatorUid: scope.uid, createdAt: sdk.serverTimestamp(), title: plan.title, state: 'staging',
      manifest: { checksum: plan.checksum, count: plan.rows.length, next: 0, keys: [] },
    }));
  }
  function appendImport(plan, chunk, mutationId) {
    const { projectId, boardId } = plan;
    if (!chunk.length || chunk.length > 4 || !plan.chunks.includes(chunk)) throw Error('Invalid Canvas import chunk');
    const keys = importKeys(chunk);
    const target = board(projectId, boardId);
    const refs = keys.map(key => row(projectId, boardId, key));
    const start = chunk[0].importOrdinal;
    const end = start + chunk.length;
    const byKey = new Map(plan.rows.map(item => [rowKey(item.kind, item.id), item]));
    return checked(() => sdk.runTransaction(db, async tx => {
      scope.assertCurrent();
      const [snapshot, ...existing] = await Promise.all([target, ...refs].map(ref => tx.get(ref)));
      scope.assertCurrent();
      const current = snapshot.data();
      sameAttempt(current, plan);
      if (current.state !== 'staging') throw Error('Canvas import is no longer staging');
      if (current.manifest.next >= end) {
        existing.forEach((item, i) => {
          const stored=item.data();
          verifyImported(stored,chunk[i]);
          if(stored.lastMutation.id!==mutationId)throw Error('Canvas chunk receipt differs from the original attempt');
        });
        return { outcome: 'duplicate', next: current.manifest.next };
      }
      if (current.manifest.next !== start || existing.some(item => item.exists())) throw Error('Canvas import checkpoint differs');
      const input = { projectId, boardId, mutationId, projectEpoch: current.projectEpoch };
      const checkpoint = headerFields(input, 'append', current.revision, 0);
      for (const [index, item] of chunk.entries()) {
        const d = item.data;
        const referenceKeys = item.kind === 'connector' ? ['object-' + d.from, 'object-' + d.to] :
          item.kind === 'object' && d.groupId ? ['object-' + d.groupId] :
          item.kind === 'thread' && d.objectId ? ['object-' + d.objectId] :
          item.kind === 'message' ? ['thread-' + d.threadId] : [];
        if (item.kind === 'message') {
          const parent = byKey.get(referenceKeys[0]);
          if (parent?.data.objectId) referenceKeys.push('object-' + parent.data.objectId);
        }
        const fields = headerFields(input, 'append', 0, 0);
        fields.lastMutation.references = Object.fromEntries(referenceKeys.map(key => [key, 0]));
        tx.set(refs[index], { ...item, ...fields, boardEpoch: 0, creatorUid: scope.uid,
          createdAt: sdk.serverTimestamp(),
          ...(item.kind === 'thread' ? { resolvedAt: d.resolved ? sdk.serverTimestamp() : null } : {}) });
      }
      tx.update(target, { ...checkpoint, manifest: { ...current.manifest, keys, next: end } });
      return { outcome: 'write', next: end };
    }, { maxAttempts: 2 }));
  }
  async function verifyImport(plan, header) {
    const { projectId, boardId } = plan;
    sameAttempt(header, plan);
    if (header.state !== 'staging') throw Error('Canvas import is no longer staging');
    let cursor, count = 0;
    for (;;) {
      scope.assertCurrent();
      const query = stagedRows(projectId, boardId);
      const page = cursor === undefined ? query : sdk.query(query, sdk.startAfter(cursor));
      const snapshot = await sdk.getDocsFromServer(page);
      scope.assertCurrent();
      for (const doc of snapshot.docs) {
        if (count >= header.manifest.next) throw Error('Unexpected Canvas import record');
        verifyImported(doc.data(), plan.rows[count++]);
        cursor = doc.data().importOrdinal;
      }
      if (snapshot.size < 100) break;
    }
    if (count !== header.manifest.next) throw Error('Incomplete Canvas import prefix');
    return count;
  }
  function finishImport(plan, expected, mutationId) {
    const { projectId, boardId } = plan;
    return checked(async () => {
      if (expected.state !== 'published' && await verifyImport(plan, expected) !== plan.rows.length) {
        throw Error('Canvas import has missing rows');
      }
      const target = board(projectId, boardId);
      return sdk.runTransaction(db, async tx => {
        scope.assertCurrent();
        const current = (await tx.get(target)).data();
        scope.assertCurrent();
        sameAttempt(current, plan);
        if (current.state === 'published') return { outcome: 'duplicate' };
        if (current.state !== 'staging' || current.revision !== expected.revision ||
          current.manifest.next !== plan.rows.length) throw Error('Canvas import changed');
        tx.update(target, { ...headerFields({ projectId, boardId, mutationId, projectEpoch: current.projectEpoch },
          'finalize', current.revision, 0), state: 'published' });
        return { outcome: 'write' };
      }, { maxAttempts: 2 });
    });
  }
  function cancelImport(pid, bid, action, mutationId, candidates = []) {
    const target = board(pid,bid);
    const refs = candidates.map(key => row(pid,bid,key));
    if (!['cancel','cleanup','cancelled'].includes(action) || refs.length > 3 ||
      (action === 'cleanup') !== (refs.length > 0)) throw Error('Invalid Canvas cleanup step');
    return checked(() => sdk.runTransaction(db, async tx => {
      scope.assertCurrent();
      const [snapshot, ...items] = await Promise.all([target, ...refs].map(ref => tx.get(ref)));
      scope.assertCurrent();
      const old = snapshot.data();
      if (!old || old.creatorUid !== scope.uid || !['staging','cancelling','cancelled'].includes(old.state)) {
        throw Error('Canvas import is unavailable');
      }
      if (old.state === 'cancelled' || (action === 'cancel' && old.state === 'cancelling') ||
        old.lastMutation?.id === mutationId && old.lastMutation.action === action) return { outcome: 'duplicate' };
      const next = old.manifest.next - refs.length;
      if (action === 'cancel' ? old.state !== 'staging' :
        old.state !== 'cancelling' || (action === 'cancelled' ? next !== 0 :
          next < 0 || items.some((item,index) => item.data()?.importOrdinal !== next + index))) {
        throw Error('Canvas cleanup checkpoint changed');
      }
      const header = headerFields({ projectId: pid, boardId: bid, mutationId, projectEpoch: old.projectEpoch },
        action, old.revision, 0);
      tx.update(target, action === 'cleanup' ? { ...header, manifest: { ...old.manifest, next, keys: candidates } } :
        { ...header, state: action === 'cancel' ? 'cancelling' : 'cancelled' });
      refs.forEach(ref => tx.delete(ref));
      return { outcome: 'write', next };
    }, { maxAttempts: 2 }));
  }
  return {
    apply,
    beginImport, appendImport, verifyImport, finishImport, cancelImport,
    cleanupPage: (pid, bid) => checked(() => sdk.getDocsFromServer(stagedRows(pid, bid, true))),
    createBoard,
    editBoard,
    listImports(pid, cursor) {
      return checked(() => sdk.getDocsFromServer(sdk.query(
        sdk.collection(db,'sparkProjects',id(pid),'canvasBoards'),
        sdk.where('state','in',['staging','cancelling']),
        sdk.orderBy(sdk.documentId()),...(cursor===undefined?[]:[sdk.startAfter(id(cursor))]),sdk.limit(100))));
    },
    listBoards(pid, cursor) {
      return checked(() => sdk.getDocsFromServer(sdk.query(
        sdk.collection(db, 'sparkProjects', id(pid), 'canvasBoards'), sdk.where('state', '==', 'published'),
        sdk.orderBy(sdk.documentId()), ...(cursor === undefined ? [] : [sdk.startAfter(id(cursor))]), sdk.limit(100))));
    },
    exportBoard,
    openProject: pid => checked(async () => (await sdk.getDocFromServer(root(pid))).data()),
    sourceGovernance(pid, after) {
      return checked(async()=>{
        const collection=sdk.collection(db,'sparkProjects',id(pid),'governanceRecords');
        const result=await sdk.getDocsFromServer(sdk.query(collection,sdk.orderBy(sdk.documentId()),
          ...(after?[sdk.startAfter(id(after))]:[]),sdk.limit(100)));
        const rows=result.docs.map(doc=>doc.data()).filter(row=>
          ['risk','wbs','sprint','pm-doc'].includes(row.kind)&&row.projectId===pid&&incarnation(row.lifecycle).state==='active');
        return {rows,next:result.size===100?result.docs.at(-1).id:undefined};
      });
    },
    async sourceTasks(pid, typed, cursor) {
      id(pid);
      return checked(async () => {
        const col = sdk.collection(db,'sparkProjects',pid,typed?'projectRecords':'tasks');
        const range = cursor ? [sdk.startAfter(id(cursor))] : typed ? [sdk.startAt('task-')] : [];
        const query = sdk.query(col,sdk.orderBy(sdk.documentId()),...range,
          ...(typed?[sdk.endAt('task-\uf8ff')]:[]),sdk.limit(100));
        const snap = await sdk.getDocsFromServer(query);
        const rows = [];
        for(const doc of snap.docs){
          const record = doc.data(), values = typed ? record.data : record;
          if(!values || (typed ? record.kind !== 'task' || rowKeyForTask(values.id) !== doc.id :
            record.projectId !== pid || values.id !== doc.id) ||
            !canonicalText(values.title,240,true) || incarnation(record.lifecycle).state !== 'active') continue;
          rows.push({id:values.id,title:values.title,status:values.status||'Backlog',priority:values.priority||'Low',
            start:values.start||'',due:values.due||'',description:values.description||'',
            owner:values.owner||'', parentId:values.parentId||'',phaseId:values.phaseId||'',
            sprintId:values.sprintId||'',milestone:values.milestone===true,estimateHours:values.estimateHours||0,
            epoch:incarnation(record.lifecycle).epoch});
        }
        return {rows,next:snap.size===100?snap.docs.at(-1).id:undefined};
      });
    },
    openBoard: (pid, bid) => checked(async () => (await sdk.getDocFromServer(board(pid, bid))).data()),
    readRow: (pid, bid, key) => checked(async () => (await sdk.getDocFromServer(row(pid, bid, key))).data()),
    readPage: (pid, bid, cursor) => checked(() => sdk.getDocsFromServer(page(pid, bid, cursor))),
    watchPage(pid, bid, cursor, onPage, onError) {
      scope.assertCurrent();
      return sdk.onSnapshot(page(pid, bid, cursor), { includeMetadataChanges: true }, snapshot => {
        try { scope.assertCurrent(); }
        catch (error) { onError(error); return; }
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) onPage(snapshot);
      }, onError);
    },
  };
}

module.exports = { createCanvasTransport };
