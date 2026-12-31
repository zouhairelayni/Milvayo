// /src/cloud/spark/transport.cjs
'use strict';
const M = require('./model.cjs');
const { planTransition, transitionIntent } = require('./lifecycle.cjs');
const { createInvitations } = require('./invitations.cjs');
const { createTaskTime } = require('./taskTime.cjs');
const { createTaskNotes } = require('./taskNotes.cjs');
// Explicit SDK injection makes the transaction logic testable offline. This pilot
// requires an explicit app binding outside the dedicated emulator.
function createSparkPilot({ target, db, sdk, uid, projectId }) {
  if (!require('./target.cjs').allowed(db, projectId, target)) throw Error('Spark pilot is emulator-only');
  M.id(uid);
  const root = p => sdk.doc(db, 'sparkProjects', M.id(p));
  const task = (p, t) => sdk.doc(db, 'sparkProjects', M.id(p), 'tasks', M.id(t));
  const typedTask = (p, t) => sdk.doc(db, 'sparkProjects', M.id(p), 'projectRecords', 'task-' + M.id(t));
  const typedView = (p, row) => row?.kind === 'task' ? {
    ...row.data, protocol: M.PROTOCOL, editVersion: 1, projectId: p,
    revision: Math.max(row.edit?.revision ?? 1, row.lifecycle?.revision ?? 1), lastMutation: row.edit,
    ...(row.lifecycle === undefined ? {} : { lifecycle: row.lifecycle }),
    ...(row.delivery ? {delivery:row.delivery} : {}),
  } : null;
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
      if (current.protocol === 2) {
        if (current.editVersion !== 1 || current.state !== 'published') throw Error('Editable copy required');
        tx.update(ref, {...next,aclRevision:(current.aclRevision??0)+1,
          ...(removed?{inviteEpoch:(current.inviteEpoch??0)+1}:{})});
        return { outcome: 'write' };
      }
      const epoch = removed ? { inviteEpoch: (current.inviteEpoch ?? 0) + 1 } : {};
      tx.update(ref, { ...next, ...epoch, revision: current.revision + 1 });
      return { outcome: 'write' };
    });
  }
  async function createTask(p, t, title, priority, mutationId, projectEpoch) {
    const record = M.makeTask(p, t, uid, title, priority, mutationId);
    // Creation uses a transaction because SDK set() is an upsert. A conflicting
    // ID is never silently overwritten. Same-ID replay only when exact payload is
    // still verifiable; otherwise caller must review.
    return sdk.runTransaction(db, async tx => {
      const ref = task(p, t), old = await tx.get(ref);
      if (old.exists()) {
        const v = old.data();
        if (v.revision === 1 && v.lastMutation?.actor === uid && v.lastMutation?.id === mutationId && v.title === title && v.priority === priority && (v.projectEpoch ?? 0) === (projectEpoch ?? 0)) return { outcome: 'duplicate' };
        throw Object.assign(Error('Task already exists; review current data'), { code: 'conflict' });
      }
      tx.set(ref, { ...record, ...(projectEpoch ? { projectEpoch } : {}), updatedAt: sdk.serverTimestamp() });
      return { outcome: 'write' };
    });
  }
  async function transition(input) {
    const intent = transitionIntent(input);
    if (intent.actor !== uid) throw Error('Intent identity mismatch');
    const typed = intent.editVersion === 1;
    const target = intent.taskId ? (typed ? typedTask : task)(intent.projectId, intent.taskId) : root(intent.projectId);
    return sdk.runTransaction(db, async tx => {
      const row = (await tx.get(target)).data();
      const current = typed && intent.taskId ? typedView(intent.projectId, row) :
        row && !intent.taskId ? { ...row, revision: row.revision ?? row.lifecycle?.revision ?? 1 } : row;
      const result = planTransition(current, intent);
      if (result.outcome === 'review') throw Object.assign(Error('Lifecycle operation needs review'), { code: 'conflict' });
      const { lifecycle, ...ack } = result;
      if (!lifecycle && intent.taskId && (row.projectEpoch ?? 0) !== (intent.projectEpoch ?? 0)) {
        throw Object.assign(Error('Lifecycle receipt does not match the project epoch'), { code: 'conflict' });
      }
      if (lifecycle) {
        const fields = { lifecycle: { ...lifecycle, revision: result.confirmedRevision, changedAt: sdk.serverTimestamp() } };
        if (intent.taskId) {
          if (!typed) fields.revision = result.confirmedRevision;
          fields.projectEpoch = intent.projectEpoch ?? 0;
        } else if (row.protocol === 1) {
          fields.revision = result.confirmedRevision;
          fields.inviteEpoch = (row.inviteEpoch ?? 0) + 1;
        }
        tx.update(target, fields);
      }
      return ack;
    });
  }
  async function patch(intent, options = { uncertain: true }) {
    if (intent.actor !== uid) throw Error('Intent identity mismatch');
    const typed = intent.editVersion === 1;
    const ref = (typed ? typedTask : task)(intent.projectId, intent.taskId);
    let attemptedRevision;
    function attempt(denial, deniedRevision) {
      return sdk.runTransaction(db, async tx => {
        const row = (await tx.get(ref)).data();
        const current = typed ? typedView(intent.projectId, row) : row;
        if (denial && (!current || current.revision <= deniedRevision)) throw denial;
        const result = M.planPatch(current, intent, options);
        if (result.outcome === 'write') {
          if (typed) {
            attemptedRevision = current.revision;
            const { revision, lastMutation, ...changes } = result.data;
            const fields = Object.fromEntries(Object.entries(changes).map(([key, value]) => ['data.' + key, value]));
            tx.update(ref, { ...fields, edit: { ...lastMutation, revision } });
          } else tx.update(ref, { ...result.data, updatedAt: sdk.serverTimestamp() });
        }
        return { outcome: result.outcome, ...(typed ? { confirmedRevision: result.data?.revision ?? current.revision } : {}) };
      });
    }
    try {
      return await attempt();
    } catch (error) {
      // Rules may reject a stale revision before the SDK classifies the commit
      // as contention. Recheck once. Same-revision denials cannot be bypassed.
      if (!typed || error.code !== 'permission-denied' || attemptedRevision === undefined) throw error;
      return attempt(error, attemptedRevision);
    }
  }
  function pageConstraints(pageLimit, after) {
    if (!Number.isSafeInteger(pageLimit) || pageLimit < 1 || pageLimit > 100) throw Error('Invalid pilot page limit');
    const cursor = after === null ? [] : [sdk.startAfter(M.id(after))];
    return [sdk.orderBy(sdk.documentId()), ...cursor, sdk.limit(pageLimit)];
  }
  async function listProjects({ namedId, pageLimit = 20, after = null } = {}) {
    if(target?.live)M.id(namedId);
    const collection = sdk.collection(db, 'sparkProjects');
    const query = sdk.query(collection, ...(target?.live?[sdk.where(sdk.documentId(),'==',namedId)]:[]), sdk.where('memberUids', 'array-contains', uid), ...pageConstraints(pageLimit, after));
    const snapshot = await sdk.getDocsFromServer(query);
    const rows = [];
    const snapshots = [];
    for (const doc of snapshot.docs) {
      const p = doc.data();
      const item = { id: doc.id, name: p.name, role: p.ownerUid === uid ? 'owner' : p.roles[uid], ...(p.lifecycle ? { lifecycle: p.lifecycle } : {}), ...(p.ownerUid === uid && p.protocol === 1 && p.revision > 1 ? { revision: p.revision } : {}) };
      if (p.protocol === 1) rows.push(item);
      else if (p.protocol === 2 && p.editVersion === 1 && p.state === 'published') rows.push({ ...item, editVersion: 1 });
      else if ([2, 3].includes(p.protocol)) snapshots.push({ ...item, state: p.state });
    }
    return { rows, ...(snapshots.length ? { snapshots } : {}),
      nextCursor: snapshot.size === pageLimit ? snapshot.docs.at(-1).id : null };
  }
  async function openProject(p, { includeMembers = false } = {}) {
    const snapshot = await sdk.getDocFromServer(root(p));
    const state = snapshot.data();
    if (!state || !(state.protocol === 1 ||
        (state.protocol === 2 && state.editVersion === 1 && state.state === 'published'))) {
      throw Error('Shared task editing is unavailable for this project');
    }
    return { ...(includeMembers ? { memberUids: state.memberUids } : {}), role: state.ownerUid === uid ? 'owner' : state.roles[uid], editVersion: state.editVersion, ...(state.lifecycle ? { lifecycle: state.lifecycle } : {}), ...(state.lifecycle || state.revision > 1 ? { revision: state.revision ?? state.lifecycle.revision } : {}) };
  }
  async function getTask(project, taskId, editVersion, { requireVerified = false } = {}) {
    const snapshot = await sdk.getDocFromServer((editVersion === 1 ? typedTask : task)(project, taskId));
    if(requireVerified&&(snapshot.metadata?.fromCache||snapshot.metadata?.hasPendingWrites))throw Error('Task revision is not server confirmed');
    return editVersion === 1 ? typedView(project, snapshot.data()) : snapshot.data() ?? null;
  }
  // Scope and unsubscribe this listener with the active view. No polling/heads,
  // no duplicate get+listen, no project-root write on an ordinary task edit.
  function listenTasks(p, onRows, onError, { pageLimit = 100, after = null, editVersion } = {}) {
    const typed = editVersion === 1;
    const collection = sdk.collection(db, 'sparkProjects', M.id(p), typed ? 'projectRecords' : 'tasks');
    const constraints = pageConstraints(pageLimit, typed ? null : after);
    const bounds = typed ? [
      after === null ? sdk.startAt('task-') : sdk.startAfter('task-' + M.id(after)),
      sdk.endAt('task-\uf8ff'),
    ] : [];
    const q = sdk.query(collection, ...constraints, ...bounds);
    return sdk.onSnapshot(q, { includeMetadataChanges: true }, snapshot => {
      const rows = snapshot.docs.map(d => typed ? typedView(p, d.data()) : d.data());
      onRows({ rows, fromCache: snapshot.metadata.fromCache, hasPendingWrites: snapshot.metadata.hasPendingWrites,
        boundedPage: true, nextCursor: rows.length === pageLimit ? rows.at(-1).id : null });
    }, onError);
  }
  return { createProject, grant, createTask, transition, patch, getTask, openProject, listProjects, listenTasks, ...createInvitations({ db, sdk, uid, root, pageConstraints }),
    ...createTaskNotes({ db, sdk, uid }), ...createTaskTime({ db, sdk, uid }) };
}
module.exports = { createSparkPilot };
