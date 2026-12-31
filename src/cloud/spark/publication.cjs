// /src/cloud/spark/publication.cjs
'use strict';

const S = require('../schema.cjs');
const { id } = require('./model.cjs');
const { profile, compactProfile, terminalCommitment, digest, planPublication, decodeProject,
  chunkLength, compactManifest, verifyLifecycleBackup } = require('./publicationModel.cjs');

function createPublication({ target, db, sdk, scope, enableCompact = false }) {
  if (!require('./target.cjs').allowed(db, scope.projectId, target)) {
    throw Error('Shared publication requires the Spark demo emulators');
  }
  if(target?.live) enableCompact=false;
  const uid = id(scope.uid);
  const root = p => sdk.doc(db, 'sparkProjects', id(p));
  const row = (p, key) => sdk.doc(db, 'sparkProjects', id(p), 'projectRecords', key);

  const targetId = plan => plan.cloudId ?? plan.projectId;
  const recordTotal = state => state.protocol === compactProfile ? state.total : state.manifest.length;
  const publicationProfile = state => (state?.protocol===profile||(!target?.live&&state?.protocol===compactProfile));
  const recordsAt = p => sdk.collection(db, 'sparkProjects', id(p), 'projectRecords');

  async function checkpoint(plan, operation) {
    scope.assertCurrent();
    const result = await sdk.runTransaction(db, async tx => {
      scope.assertCurrent();
      const ref = root(targetId(plan));
      const state = (await tx.get(ref)).data();
      scope.assertCurrent();
      const sameManifest = plan.compact
        ? state?.protocol === compactProfile && state.sourceId === plan.projectId &&
          state.head === plan.compact.commitment && state.total === plan.rows.length
        : state?.protocol === profile && state.editVersion === plan.editVersion && S.equal(state.manifest, plan.rows.map(record => record.key));
      if (!sameManifest || state.ownerUid !== uid || state.migrationId !== plan.migrationId) {
        throw Error('Project or import identity changed');
      }
      if (plan.compact && ['importing', 'published'].includes(state.state)) {
        const expected = state.next === plan.rows.length ? terminalCommitment : plan.compact.segments.get(state.next)?.head;
        if (!expected || state.cursor !== expected) throw Error('Compact import progress differs from the verified archive');
      }
      return operation(tx, ref, state);
    });
    scope.assertCurrent();
    return result;
  }

  function currentProgress(plan) {
    return checkpoint(plan, (_tx, _ref, state) => ({
      projectId: targetId(plan), migrationId: plan.migrationId, next: state.next, state: state.state,
    }));
  }

  async function begin(plan) {
    scope.assertCurrent();
    const manifest = plan.compact ? {
      protocol: compactProfile, sourceId: plan.projectId, total: plan.rows.length,
      head: plan.compact.commitment, cursor: plan.compact.commitment, keys: [],
    } : { protocol: profile, manifest: plan.rows.map(record => record.key) };
    const initial = { ...manifest, ...(plan.editVersion === 1 ? { editVersion: 1 } : {}), id: targetId(plan), ownerUid: uid, memberUids: [uid], roles: {},
      name: plan.name, state: 'importing', migrationId: plan.migrationId, next: 0 };
    const ref = root(targetId(plan));
    // A denied create may be a lost acknowledgement. Only recover the same immutable import.
    try { await sdk.setDoc(ref, initial); }
    catch (error) {
      if (!['permission-denied', 'unavailable', 'deadline-exceeded'].includes(error.code)) throw error;
      return checkpoint(plan, (_tx, _ref, current) => {
        if (!['importing', 'published'].includes(current.state)) throw Error('Import is no longer available');
        return { projectId: targetId(plan), migrationId: plan.migrationId, next: current.next, state: current.state };
      });
    }
    scope.assertCurrent();
    return { projectId: targetId(plan), migrationId: plan.migrationId, next: 0, state: 'importing' };
  }

  async function append(plan, index, count = 1) {
    const segment = plan.compact?.segments.get(index);
    if (plan.compact && (!segment || count !== segment.keys.length)) throw Error('Invalid compact import checkpoint');
    const entries = plan.rows.slice(index, index + count).map((entry, offset) =>
      segment ? { ...entry, ordinal: index + offset } : entry);
    const projectId = targetId(plan);
    if (!Number.isSafeInteger(index) || index < 0 || !Number.isSafeInteger(count) ||
        count < 1 || count > 3 || entries.length !== count) throw Error('Invalid import checkpoint');
    const next = index + count;
    return checkpoint(plan, async (tx, ref, state) => {
      if (state.state !== 'importing' && state.state !== 'published') throw Error('Import is unavailable');
      if (next <= state.next) {
        const saved = await Promise.all(entries.map(entry => tx.get(row(projectId, entry.key))));
        scope.assertCurrent();
        if (!saved.every((snapshot, offset) => S.equal(snapshot.data(), entries[offset]))) {
          throw Error('Import record differs from the staged source');
        }
        return { outcome: 'duplicate', next: state.next };
      }
      if (state.state !== 'importing' || index !== state.next) throw Error('Earlier import checkpoints are required');
      if (segment && state.cursor !== segment.head) throw Error('Compact import proof changed');
      for (const entry of entries) tx.set(row(projectId, entry.key), entry);
      tx.update(ref, segment ? { next, keys: segment.keys, cursor: segment.tail } : { next });
      return { outcome: 'write', next };
    });
  }

  const backupFor = records => ({ format: 'milvayo.cloud.backup.v1', schema: S.SCHEMA, records, checksum: digest(records) });

  async function readOrdered(projectId, state) {
    if (state.protocol === profile) {
      const result = await sdk.getDocsFromServer(sdk.query(recordsAt(projectId), sdk.limit(100)));
      scope.assertCurrent();
      const records = new Map(result.docs.map(doc => [doc.id, doc.data()]));
      if (records.size !== state.manifest.length) throw Error('Shared project failed archive verification');
      return state.manifest.map(key => records.get(key));
    }

    if (state.next !== state.total || state.cursor !== terminalCommitment) throw Error('Compact import is incomplete');
    const rows = [];
    const pageSize = 20;
    while (true) {
      scope.assertCurrent();
      const cursor = rows.length ? [sdk.startAfter(rows.length - 1)] : [];
      const result = await sdk.getDocsFromServer(sdk.query(recordsAt(projectId),
        sdk.orderBy('ordinal'), ...cursor, sdk.limit(pageSize)));
      scope.assertCurrent();
      for (const doc of result.docs) {
        const { ordinal, ...entry } = doc.data();
        if (ordinal !== rows.length || doc.id !== entry.key || rows.length >= state.total) {
          throw Error('Compact archive has missing or extra records');
        }
        rows.push(entry);
      }
      if (result.size < pageSize) break;
    }
    if (rows.length !== state.total) throw Error('Compact archive has missing records');
    return rows;
  }

  async function readProject(projectId, allowStaging = false, finalizing = false) {
    scope.assertCurrent();
    const state = (await sdk.getDocFromServer(root(projectId))).data();
    scope.assertCurrent();
    if (!publicationProfile(state) || (state.state !== 'published' &&
        !(allowStaging && state.state === 'importing' && state.ownerUid === uid))) throw Error('Shared project is unavailable');
    const compact = state.protocol === compactProfile;
    const rows = await readOrdered(projectId, state);
    const editable = state.editVersion === 1 && state.state === 'published' && !finalizing;
    let lifecycle;
    if (editable) {
      // Protocol 2 fits in one bounded query. Recheck the same root after the
      // query to confirm membership before releasing the consistent snapshot.
      const current = (await sdk.getDocFromServer(root(projectId))).data();
      scope.assertCurrent();
      if (current?.editVersion !== 1 || current.state !== 'published' ||
          current.migrationId !== state.migrationId || !S.equal(current.lifecycle ?? null, state.lifecycle ?? null) || !current.memberUids.includes(uid)) {
        throw Error('Shared project changed during verification');
      }
    }
    const tasks = {};
    const portable = marker => ({
      ...marker,
      changedAt: { seconds: marker.changedAt.seconds, nanoseconds: marker.changedAt.nanoseconds },
    });
    const ordered = editable ? rows.map(row => {
      if (!row) return row;
      if(row.delivery)throw Error('This task-only backup cannot retain shared delivery evidence');
      const { edit, lifecycle: marker, projectEpoch, ...record } = row;
      if (projectEpoch !== undefined && (!marker || !Number.isSafeInteger(projectEpoch) || projectEpoch < 0)) throw Error('Invalid lifecycle project epoch');
      if (marker !== undefined) {
        if (record.kind !== 'task') throw Error('Unexpected lifecycle record');
        tasks[id(record.data.id)] = portable(marker);
      }
      if (edit && (record.kind !== 'task' || edit.version !== 1 ||
          !Number.isSafeInteger(edit.revision) || edit.revision < 2)) {
        throw Error('Editable record schema does not match');
      }
      return record;
    }) : rows;
    if (ordered.some(entry => !entry) || (!editable && digest(ordered) !== state.migrationId)) {
      throw Error('Shared project failed archive verification');
    }
    const project = decodeProject(compact ? state.sourceId : projectId, ordered);
    const canonical = S.pack({ projects: [project] });
    const verified = planPublication(backupFor(canonical), { historical: !compact && !editable, compact });
    if (verified.migrationId !== (editable ? digest(ordered) : state.migrationId) ||
        (compact && compactManifest(projectId, verified).commitment !== state.head)) {
      throw Error('Shared project contains noncanonical typed records');
    }
    // Publication reauthorizes in the final transaction. Standalone exports
    // and reopens reauthorize after paging, including a revoke during readback.
    if (compact && !finalizing) {
      scope.assertCurrent();
      const current = (await sdk.getDocFromServer(root(projectId))).data();
      scope.assertCurrent();
      if (current?.state !== state.state || current.head !== state.head ||
          current.migrationId !== state.migrationId || !current.memberUids.includes(uid)) {
        throw Error('Shared project changed during verification');
      }
    }
    if (editable && (state.lifecycle || Object.keys(tasks).length)) {
      lifecycle = { provenance: state.migrationId, project: state.lifecycle ? portable(state.lifecycle) : null, tasks };
      const backup = backupFor(canonical);
      verifyLifecycleBackup({ format: 'milvayo.spark.lifecycle.v1', backup, lifecycle, checksum: digest({ backup, lifecycle }) });
    }
    return { state, project, records: canonical, lifecycle };
  }

  async function publish(plan) {
    const readback = await readProject(targetId(plan), true, !plan.editVersion);
    if (readback.state.migrationId !== plan.migrationId || readback.state.ownerUid !== uid ||
        readback.state.editVersion !== plan.editVersion) {
      throw Error('Import verification differs from the local stage');
    }
    if (readback.state.state === 'published') return { outcome: 'duplicate' };
    return checkpoint(plan, (tx, ref, state) => {
      if (state.state === 'published') return { outcome: 'duplicate' };
      if (state.state !== 'importing' || state.next !== recordTotal(state)) throw Error('Import is incomplete');
      tx.update(ref, { state: 'published' });
      return { outcome: 'write' };
    });
  }

  function ownerState(state, migrationId) {
    if (!publicationProfile(state) || state.ownerUid !== uid ||
        (migrationId !== undefined && state.migrationId !== migrationId)) {
      throw Error('Publication owner or import identity changed');
    }
    return state;
  }

  async function recovery(projectId) {
    scope.assertCurrent();
    const state = ownerState((await sdk.getDocFromServer(root(projectId))).data());
    scope.assertCurrent();
    return { projectId, migrationId: state.migrationId, next: state.next,
      total: recordTotal(state), state: state.state,
      ...(state.editVersion === 1 ? { editVersion: 1 } : {}),
      ...(state.protocol === compactProfile ? { protocol: compactProfile, sourceId: state.sourceId,
        commitment: state.head, cursor: state.cursor } : {}) };
  }

  async function abortById(projectId, migrationId, { chunk = false } = {}) {
    scope.assertCurrent();
    if (typeof migrationId !== 'string' || !/^[a-f0-9]{64}$/.test(migrationId)) throw Error('Import identity required');
    const result = await sdk.runTransaction(db, async tx => {
      scope.assertCurrent();
      const ref = root(projectId);
      const state = ownerState((await tx.get(ref)).data(), migrationId);
      scope.assertCurrent();
      return abortStep(tx, ref, state, projectId, chunk ? 3 : 1);
    });
    scope.assertCurrent();
    return result;
  }

  async function abortStep(tx, ref, state, projectId, maximum = 1) {
    if (state.state === 'aborted') return { outcome: 'duplicate', next: 0, state: 'aborted' };
    if (state.state !== 'importing' && state.state !== 'aborting') throw Error('Published projects cannot be aborted');
    if (state.state === 'importing') {
      tx.update(ref, { state: 'aborting' });
      return { outcome: 'write', next: state.next, state: 'aborting' };
    }
    if (state.next > 0) {
      const count = Math.min(maximum, state.next);
      const next = state.next - count;
      let keys;
      if (state.protocol === compactProfile) {
        const result = await sdk.getDocsFromServer(sdk.query(recordsAt(projectId),
          sdk.orderBy('ordinal'), sdk.startAt(next), sdk.limit(count)));
        scope.assertCurrent();
        if (result.docs.length !== count || result.docs.some((doc, index) => doc.data().ordinal !== next + index)) {
          throw Error('Compact cancellation could not find the accepted records');
        }
        keys = result.docs.map(doc => doc.id);
        tx.update(ref, { next, keys });
      } else {
        keys = state.manifest.slice(next, state.next);
        tx.update(ref, { next });
      }
      for (const key of keys) tx.delete(row(projectId, key));
      return { outcome: 'write', next, state: 'aborting' };
    }
    tx.update(ref, { state: 'aborted' });
    return { outcome: 'write', next: 0, state: 'aborted' };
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
      if (!S.equal(roles,state.roles)) tx.update(ref,{roles,memberUids:[uid,...Object.keys(roles)],
        ...(state.protocol===2 && state.editVersion===1 ?
          {aclRevision:(state.aclRevision??0)+1,...(!enabled?{inviteEpoch:(state.inviteEpoch??0)+1}:{})} : {})});
    });
    scope.assertCurrent();
  }

  async function prepare(stage) {
    scope.assertCurrent();
    return preparePlan(planPublication(await stage.exportVerified()));
  }

  async function prepareCompact(stage, cloudId) {
    scope.assertCurrent();
    if (!enableCompact) throw Error('Compact publication is disabled');
    const plan = planPublication(await stage.exportVerified(), { compact: true });
    scope.assertCurrent();
    return preparePlan({ ...plan, cloudId, compact: compactManifest(cloudId, plan) });
  }

  function preparePlan(plan) {
    scope.assertCurrent();
    if (plan.compact && !enableCompact) throw Error('Compact publication is disabled');
    const offsets = new Map(plan.rows.map((entry, index) => [entry.key, index]));
    return {
      projectId: targetId(plan), total: plan.rows.length, migrationId: plan.migrationId,
      ...(plan.compact ? { sourceId: plan.projectId } : {}),
      begin: () => begin(plan), progress: () => currentProgress(plan), append: index => append(plan, index),
      appendChunk: index => append(plan, index, plan.compact
        ? plan.compact.segments.get(index)?.keys.length ?? 0 : chunkLength(plan.rows, offsets, index)),
      publish: () => publish(plan),
      abort: () => checkpoint(plan, (tx, ref, state) => abortStep(tx, ref, state, targetId(plan))),
    };
  }

  async function exportProject(projectId, { recover = false } = {}) {
    const { records, lifecycle } = await readProject(projectId, recover);
    const backup = backupFor(records);
    return lifecycle ? { format: 'milvayo.spark.lifecycle.v1', backup, lifecycle, checksum: digest({ backup, lifecycle }) } : backup;
  }

  return { prepare, prepareCompact, preparePlan, recovery, abortById, readProject: projectId => readProject(projectId), exportProject, grantViewer };
}

module.exports = { createPublication };
