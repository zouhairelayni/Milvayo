// /src/cloud/spark/transport.cjs
'use strict';
const M = require('./model.cjs');
const { createInvitations } = require('./invitations.cjs');
const { createTaskTime } = require('./taskTime.cjs');
const { createTaskNotes } = require('./taskNotes.cjs');
// Explicit SDK injection makes the transaction logic testable offline. This pilot
// is wired into emulator-only shared screens, never the production database.
function createSparkPilot({ db, sdk, uid, projectId }) {
  if (projectId !== 'demo-milvayo-spark' || !db || db.app?.options?.projectId !== projectId) throw Error('Spark pilot is emulator-only');
  M.id(uid);
  const root = p => sdk.doc(db, 'sparkProjects', M.id(p));
  const task = (p, t) => sdk.doc(db, 'sparkProjects', M.id(p), 'tasks', M.id(t));
  async function createProject(p, name) {
    const record = M.makeProject(p, uid, name);
    // Rules permit create with revision 1 only; updates must increment
    // revision exactly once. A repeated set cannot overwrite existing data.
    // Reading a not-yet-existing project is not authorized.
    await sdk.setDoc(root(p), record);
    return record;
  }
  async function grant(p, target, role) {
    return sdk.runTransaction(db, async tx => {
      const ref = root(p), old = await tx.get(ref);
      if (!old.exists()) throw Error('Project unavailable');
      const next = M.changeMember(old.data(), uid, target, role);
      const current = old.data();
      if (JSON.stringify(next.roles) === JSON.stringify(current.roles) && JSON.stringify(next.memberUids) === JSON.stringify(current.memberUids)) return { outcome: 'noop' };
      const removed = next.memberUids.length < current.memberUids.length;
      const epoch = removed ? { inviteEpoch: (current.inviteEpoch ?? 0) + 1 } : {};
      tx.update(ref, { ...next, ...epoch, revision: current.revision + 1 });
      return { outcome: 'write' };
    });
  }
  async function createTask(p, t, title, priority, mutationId) {
    const record = M.makeTask(p, t, uid, title, priority, mutationId);
    // Creation uses a transaction because SDK set() is an upsert. A conflicting
    // ID is never silently overwritten. Same-ID replay only when exact payload is
    // still verifiable; otherwise caller must review.
    return sdk.runTransaction(db, async tx => {
      const ref = task(p, t), old = await tx.get(ref);
      if (old.exists()) {
        const v = old.data();
        if (v.revision === 1 && v.lastMutation?.actor === uid && v.lastMutation?.id === mutationId && v.title === title && v.priority === priority) return { outcome: 'duplicate' };
        throw Object.assign(Error('Task already exists; review current data'), { code: 'conflict' });
      }
      tx.set(ref, { ...record, updatedAt: sdk.serverTimestamp() });
      return { outcome: 'write' };
    });
  }
  async function patch(intent, options = { uncertain: true }) {
    if (intent.actor !== uid) throw Error('Intent identity mismatch');
    return sdk.runTransaction(db, async tx => {
      const ref = task(intent.projectId, intent.taskId), snapshot = await tx.get(ref);
      const result = M.planPatch(snapshot.exists() ? snapshot.data() : null, intent, options);
      if (result.outcome === 'write') tx.update(ref, { ...result.data, updatedAt: sdk.serverTimestamp() });
      return { outcome: result.outcome };
    });
  }
  function pageConstraints(pageLimit, after) {
    if (!Number.isSafeInteger(pageLimit) || pageLimit < 1 || pageLimit > 100) throw Error('Invalid pilot page limit');
    const cursor = after === null ? [] : [sdk.startAfter(M.id(after))];
    return [sdk.orderBy(sdk.documentId()), ...cursor, sdk.limit(pageLimit)];
  }
  async function listProjects({ pageLimit = 20, after = null } = {}) {
    const collection = sdk.collection(db, 'sparkProjects');
    const query = sdk.query(collection, sdk.where('memberUids', 'array-contains', uid), ...pageConstraints(pageLimit, after));
    const snapshot = await sdk.getDocsFromServer(query);
    const rows = [];
    const snapshots = [];
    for (const doc of snapshot.docs) {
      const p = doc.data();
      const item = { id: doc.id, name: p.name, role: p.ownerUid === uid ? 'owner' : p.roles[uid] };
      if (p.protocol === 1) rows.push(item);
      else if ([2, 3].includes(p.protocol)) snapshots.push({ ...item, state: p.state });
    }
    return { rows, ...(snapshots.length ? { snapshots } : {}),
      nextCursor: snapshot.size === pageLimit ? snapshot.docs.at(-1).id : null };
  }
  async function getTask(project, taskId) {
    const snapshot = await sdk.getDocFromServer(task(project, taskId));
    return snapshot.exists() ? snapshot.data() : null;
  }
  // Scope and unsubscribe this listener with the active view. No polling/heads,
  // no duplicate get+listen, no project-root write on an ordinary task edit.
  function listenTasks(p, onRows, onError, { pageLimit = 100, after = null } = {}) {
    const collection = sdk.collection(db, 'sparkProjects', M.id(p), 'tasks');
    const q = sdk.query(collection, ...pageConstraints(pageLimit, after));
    return sdk.onSnapshot(q, { includeMetadataChanges: true }, snapshot => {
      const rows = snapshot.docs.map(d => d.data());
      onRows({ rows, fromCache: snapshot.metadata.fromCache, hasPendingWrites: snapshot.metadata.hasPendingWrites,
        boundedPage: true, nextCursor: rows.length === pageLimit ? rows.at(-1).id : null });
    }, onError);
  }
  return { createProject, grant, createTask, patch, getTask, listProjects, listenTasks, ...createInvitations({ db, sdk, uid, root, pageConstraints }),
    ...createTaskNotes({ db, sdk, uid }), ...createTaskTime({ db, sdk, uid }) };
}
module.exports = { createSparkPilot };
