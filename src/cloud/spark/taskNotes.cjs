// /src/cloud/spark/taskNotes.cjs
'use strict';

const { id } = require('./model.cjs');

function makeCommentIntent(projectId, taskId, actor, mutationId, body) {
  const text = typeof body === 'string' ? body.trim() : '';
  if (!text || text.length > 4000) throw Error('Use between 1 and 4,000 characters for a comment');
  return { kind: 'comment-add', projectId: id(projectId), taskId: id(taskId), actor: id(actor),
    mutationId: id(mutationId), desired: { body: text } };
}

function makeCommentRemoval(projectId, taskId, actor, mutationId, commentId) {
  return { kind: 'comment-remove', projectId: id(projectId), taskId: id(taskId), actor: id(actor),
    mutationId: id(mutationId), desired: { commentId: id(commentId) } };
}

function createTaskNotes({ db, sdk, uid }) {
  const path = (p, t) => ['sparkProjects', id(p), 'tasks', id(t), 'notes'];

  function addComment(intent) {
    const valid = makeCommentIntent(intent.projectId, intent.taskId, uid, intent.mutationId, intent.desired.body);
    if (intent.actor !== uid) throw Error('Comment identity mismatch');
    const ref = sdk.doc(db, ...path(valid.projectId, valid.taskId), valid.mutationId);
    return sdk.runTransaction(db, async tx => {
      const original = (await tx.get(ref)).data();
      if (original) {
        if (!original.removed && original.actorUid === uid && original.body === valid.desired.body) {
          return { outcome: 'duplicate' };
        }
        throw Object.assign(Error('This comment ID already has a different or removed record'), { code: 'conflict' });
      }
      tx.set(ref, { id: valid.mutationId, actorUid: uid, body: valid.desired.body, removed: false,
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
      if (current.removed) return { outcome: 'duplicate' };
      tx.update(ref, { body: '', removed: true });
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
