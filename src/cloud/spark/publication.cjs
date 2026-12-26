// /src/cloud/spark/publication.cjs
'use strict';

const S = require('../schema.cjs');
const { id } = require('./model.cjs');
const { profile, digest, planPublication, decodeProject } = require('./publicationModel.cjs');

function createPublication({ db, sdk, scope }) {
  if (scope.projectId !== 'demo-milvayo-spark' || db.app?.options?.projectId !== scope.projectId) {
    throw Error('Shared publication requires the Spark demo emulators');
  }
  const uid = id(scope.uid);
  const root = p => sdk.doc(db, 'sparkProjects', id(p));
  const row = (p, key) => sdk.doc(db, 'sparkProjects', id(p), 'projectRecords', key);

  async function checkpoint(plan, operation) {
    scope.assertCurrent();
    const result = await sdk.runTransaction(db, async tx => {
      scope.assertCurrent();
      const ref = root(plan.projectId);
      const state = (await tx.get(ref)).data();
      if (state?.ownerUid !== uid || state.migrationId !== plan.migrationId ||
          !S.equal(state.manifest, plan.rows.map(record => record.key))) throw Error('Project or import identity changed');
      return operation(tx, ref, state);
    });
    scope.assertCurrent();
    return result;
  }

  function currentProgress(plan) {
    return checkpoint(plan, (_tx, _ref, state) => ({
      projectId: plan.projectId, migrationId: plan.migrationId, next: state.next, state: state.state,
    }));
  }

  async function begin(plan) {
    scope.assertCurrent();
    const manifest = plan.rows.map(record => record.key);
    const initial = { protocol: profile, id: plan.projectId, ownerUid: uid, memberUids: [uid], roles: {},
      name: plan.name, state: 'importing', migrationId: plan.migrationId, manifest, next: 0 };
    const ref = root(plan.projectId);
    // A denied create may be a lost acknowledgement. Only recover the same immutable import.
    try { await sdk.setDoc(ref, initial); }
    catch (error) {
      if (!['permission-denied', 'unavailable', 'deadline-exceeded'].includes(error.code)) throw error;
      return checkpoint(plan, (_tx, _ref, current) => {
        if (!['importing', 'published'].includes(current.state)) throw Error('Import is no longer available');
        return { projectId: plan.projectId, migrationId: plan.migrationId, next: current.next, state: current.state };
      });
    }
    scope.assertCurrent();
    return { projectId: plan.projectId, migrationId: plan.migrationId, next: 0, state: 'importing' };
  }

  async function append(plan, index, count = 1) {
    const entries = plan.rows.slice(index, index + count);
    if (!Number.isSafeInteger(index) || index < 0 || !Number.isSafeInteger(count) ||
        count < 1 || count > 3 || entries.length !== count) throw Error('Invalid import checkpoint');
    const next = index + count;
    return checkpoint(plan, async (tx, ref, state) => {
      if (state.state !== 'importing' && state.state !== 'published') throw Error('Import is unavailable');
      if (next <= state.next) {
        const saved = await Promise.all(entries.map(entry => tx.get(row(plan.projectId, entry.key))));
        if (!saved.every((snapshot, offset) => S.equal(snapshot.data(), entries[offset]))) {
          throw Error('Import record differs from the staged source');
        }
        return { outcome: 'duplicate', next: state.next };
      }
      if (state.state !== 'importing' || index !== state.next) throw Error('Earlier import checkpoints are required');
      for (const entry of entries) tx.set(row(plan.projectId, entry.key), entry);
      tx.update(ref, { next });
      return { outcome: 'write', next };
    });
  }

  const backupFor = records => ({ format: 'milvayo.cloud.backup.v1', schema: S.SCHEMA, records, checksum: digest(records) });

  async function readProject(projectId, allowStaging = false) {
    scope.assertCurrent();
    const state = (await sdk.getDocFromServer(root(projectId))).data();
    if (state?.protocol !== profile || (state.state !== 'published' &&
        !(allowStaging && state.state === 'importing' && state.ownerUid === uid))) throw Error('Shared project is unavailable');
    const collection = sdk.collection(db, 'sparkProjects', id(projectId), 'projectRecords');
    const result = await sdk.getDocsFromServer(sdk.query(collection, sdk.limit(100)));
    scope.assertCurrent();
    const records = new Map(result.docs.map(doc => [doc.id, doc.data()]));
    const ordered = state.manifest.map(key => records.get(key));
    if (records.size !== ordered.length || ordered.some(entry => !entry) ||
        digest(ordered) !== state.migrationId) throw Error('Shared project failed archive verification');
    const project = decodeProject(projectId, ordered);
    // Validate canonical hierarchy and scheduling before a caller can display or export it.
    const canonical = S.pack({ projects: [project] });
    if (planPublication(backupFor(canonical)).migrationId !== state.migrationId) {
      throw Error('Shared project contains noncanonical typed records');
    }
    return { state, project, records: canonical };
  }

  async function publish(plan) {
    const readback = await readProject(plan.projectId, true);
    if (readback.state.migrationId !== plan.migrationId || readback.state.ownerUid !== uid) {
      throw Error('Import verification differs from the local stage');
    }
    return checkpoint(plan, (tx, ref, state) => {
      if (state.state === 'published') return { outcome: 'duplicate' };
      if (state.state !== 'importing' || state.next !== state.manifest.length) throw Error('Import is incomplete');
      tx.update(ref, { state: 'published' });
      return { outcome: 'write' };
    });
  }

  async function abort(plan) {
    return checkpoint(plan, (tx, ref, state) => {
      if (state.state === 'aborted') return { outcome: 'duplicate', next: 0, state: 'aborted' };
      if (state.state !== 'importing' && state.state !== 'aborting') throw Error('Published projects cannot be aborted');
      if (state.state === 'importing') {
        tx.update(ref, { state: 'aborting' });
        return { outcome: 'write', next: state.next, state: 'aborting' };
      }
      if (state.next > 0) {
        tx.delete(row(plan.projectId, state.manifest[state.next - 1]));
        tx.update(ref, { next: state.next - 1 });
        return { outcome: 'write', next: state.next - 1, state: 'aborting' };
      }
      tx.update(ref, { state: 'aborted' });
      return { outcome: 'write', next: 0, state: 'aborted' };
    });
  }

  async function grantViewer(projectId, recipient, enabled) {
    scope.assertCurrent();
    const target = id(recipient);
    if (target === uid || typeof enabled !== 'boolean') throw Error('Invalid viewer change');
    await sdk.runTransaction(db, async tx => {
      scope.assertCurrent();
      const ref = root(projectId);
      const state = (await tx.get(ref)).data();
      if (state?.state !== 'published' || state.ownerUid !== uid) throw Error('Only the shared owner can manage access');
      const roles = { ...state.roles };
      if (enabled) roles[target] = 'viewer';
      else delete roles[target];
      if (!S.equal(roles, state.roles)) tx.update(ref, { roles, memberUids: [uid, ...Object.keys(roles)] });
    });
    scope.assertCurrent();
  }

  async function prepare(stage) {
    scope.assertCurrent();
    const plan = planPublication(await stage.exportVerified());
    scope.assertCurrent();
    const offsets = new Map(plan.rows.map((entry, index) => [entry.key, index]));
    function appendChunk(index) {
      let count = 1;
      for (const entry of plan.rows.slice(index + 1, index + 3)) {
        if (entry.kind === 'task' && (offsets.get('board-' + entry.data.boardId) >= index ||
            (entry.data.parentId && offsets.get('task-' + entry.data.parentId) >= index))) break;
        count++;
      }
      return append(plan, index, count);
    }
    return {
      projectId: plan.projectId, total: plan.rows.length, migrationId: plan.migrationId,
      begin: () => begin(plan), progress: () => currentProgress(plan), append: index => append(plan, index), appendChunk,
      publish: () => publish(plan), abort: () => abort(plan),
    };
  }

  async function exportProject(projectId) {
    const { records } = await readProject(projectId);
    return backupFor(records);
  }

  return { prepare, readProject: projectId => readProject(projectId), exportProject, grantViewer };
}

module.exports = { createPublication };
