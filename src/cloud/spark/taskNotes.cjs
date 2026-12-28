// /src/cloud/spark/taskNotes.cjs
'use strict';

const { id } = require('./model.cjs');
const { epochFields } = require('./lifecycle.cjs');

function makeCommentIntent(projectId, taskId, actor, mutationId, body, epochs = {}) {
  const text = typeof body === 'string' ? body.trim() : '';
  if (!text || text.length > 4000) throw Error('Use between 1 and 4,000 characters for a comment');
  return { kind: 'comment-add', projectId: id(projectId), taskId: id(taskId), actor: id(actor),
    mutationId: id(mutationId), ...epochFields(epochs), desired: { body: text } };
}

function makeCommentRemoval(projectId, taskId, actor, mutationId, commentId, epochs = {}) {
  return { kind: 'comment-remove', projectId: id(projectId), taskId: id(taskId), actor: id(actor),
    mutationId: id(mutationId), ...epochFields(epochs), desired: { commentId: id(commentId) } };
}

function createTaskNotes({ db, sdk, uid }) {
  const path = (p, t) => ['sparkProjects', id(p), 'tasks', id(t), 'notes'];

  function addComment(intent) {
    const valid = makeCommentIntent(intent.projectId, intent.taskId, uid, intent.mutationId, intent.desired.body, intent);
    if (intent.actor !== uid) throw Error('Comment identity mismatch');
    const ref = sdk.doc(db, ...path(valid.projectId, valid.taskId), valid.mutationId);
    return sdk.runTransaction(db, async tx => {
      const original = (await tx.get(ref)).data();
      if (original) {
        if (!original.removed && original.actorUid === uid && original.body === valid.desired.body &&
            (original.projectEpoch ?? 0) === (valid.projectEpoch ?? 0) && (original.parentEpoch ?? 0) === (valid.parentEpoch ?? 0)) {
          return { outcome: 'duplicate' };
        }
        throw Object.assign(Error('This comment ID already has a different or removed record'), { code: 'conflict' });
      }
      tx.set(ref, { id: valid.mutationId, actorUid: uid, body: valid.desired.body, removed: false, ...epochFields(valid),
        createdAt: sdk.serverTimestamp() });
      return { outcome: 'write' };
    });
  }

  function removeComment(intent) {
    if (intent.actor !== uid) throw Error('Comment identity mismatch');
    const ref = sdk.doc(db, ...path(intent.projectId, intent.taskId), id(intent.desired.commentId));
    return sdk.runTransaction(db, async tx => {
      const current = (await tx.get(ref)).data();
      if (!current) throw Object.assign(Error('The comment is unavailable'), { code: 'conflict' });
      const epochs = epochFields(intent);
      if (current.removed) {
        if ((current.removalFence?.projectEpoch ?? 0) === (epochs.projectEpoch ?? 0) &&
            (current.removalFence?.parentEpoch ?? 0) === (epochs.parentEpoch ?? 0) &&
            current.removalFence?.operationId === intent.mutationId && current.removalFence?.actorUid === uid) return { outcome: 'duplicate' };
        throw Object.assign(Error('Comment removal needs review'), { code: 'conflict' });
      }
      tx.update(ref, { body: '', removed: true,
        removalFence: { ...epochs, operationId: id(intent.mutationId), actorUid: uid },
      });
      return { outcome: 'write' };
    });
  }

  async function listComments(p, t, { pageLimit = 20, after = null } = {}) {
    const collection = sdk.collection(db, ...path(p, t));
    if (!Number.isSafeInteger(pageLimit) || pageLimit < 1 || pageLimit > 100) throw Error('Invalid comment page limit');
    const cursor = after === null ? [] : [sdk.startAfter(new sdk.Timestamp(after.seconds, after.nanoseconds), id(after.id))];
    const q = sdk.query(collection, sdk.where('removed', '==', false), sdk.orderBy('createdAt', 'desc'),
      sdk.orderBy(sdk.documentId(), 'desc'), ...cursor, sdk.limit(pageLimit));
    const result = await sdk.getDocsFromServer(q);
    const rows = result.docs.map(doc => {
      const row = doc.data();
      return { id: doc.id, actorUid: row.actorUid, body: row.body, at: row.createdAt.toMillis() };
    });
    const tail = result.docs.at(-1);
    const time = tail?.data().createdAt;
    const nextCursor = rows.length === pageLimit ? { id: tail.id, seconds: time.seconds, nanoseconds: time.nanoseconds } : null;
    return { rows, nextCursor };
  }

  return { addComment, removeComment, listComments };
}

module.exports = { makeCommentIntent, makeCommentRemoval, createTaskNotes };
