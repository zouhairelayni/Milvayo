// /src/cloud/spark/outbox.cjs
'use strict';
const M = require('./model.cjs');
const { makeCommentIntent, makeCommentRemoval } = require('./taskNotes.cjs');
const { makeTimeIntent } = require('./taskTime.cjs');
// Pilot-only serial writer; caller must acquire an exclusive local lease before
// opening a second instance for the same account/project.
async function openOutbox({ storage, uid, projectId, transport }) {
  M.id(uid); M.id(projectId);
  const key = 'milvayo-spark-pilot-v1:' + uid + ':' + projectId;
  const raw = await storage.getItem(key);
  let queue = raw === null || raw === undefined ? [] : JSON.parse(raw);
  if (!Array.isArray(queue) || queue.some(row => !row || row.intent?.actor !== uid ||
      row.intent?.projectId !== projectId || !['pending', 'attempted', 'review'].includes(row.state))) {
    throw Error('Invalid outbox; retain data for recovery');
  }
  let chain = Promise.resolve();
  const serial = fn => {
    const next = chain.then(fn);
    chain = next.catch(() => {});
    return next;
  };
  async function save(next) {
    await storage.setItem(key, JSON.stringify(next));
    queue = next;
  }
  const clone = x => JSON.parse(JSON.stringify(x));
  function normalizeIntent(intent) {
    if (intent.kind === 'create') return M.makeCreateIntent(intent.projectId, intent.taskId, intent.actor,
      intent.desired?.title, intent.desired?.priority, intent.mutationId);
    if (intent.kind === 'comment-add') return makeCommentIntent(intent.projectId, intent.taskId, intent.actor,
      intent.mutationId, intent.desired?.body);
    if (intent.kind === 'comment-remove') return makeCommentRemoval(intent.projectId, intent.taskId, intent.actor,
      intent.mutationId, intent.desired?.commentId);
    if (intent.kind === 'time-add') return makeTimeIntent(intent.projectId, intent.taskId, intent.actor,
      intent.mutationId, intent.desired);
    if (intent.kind !== undefined) throw Error('Unsupported outbox operation');
    return clone(intent);
  }
  return {
    enqueue(intent) {
      return serial(async () => {
        if (!intent || intent.actor !== uid || intent.projectId !== projectId) throw Error('Intent scope mismatch');
        M.id(intent.mutationId); M.id(intent.taskId);
        if (queue.some(row => row.intent.mutationId === intent.mutationId)) throw Error('Mutation already queued');
        await save([...queue, { intent: normalizeIntent(intent), state: 'pending' }]);
      });
    },
    flushOne() {
      return serial(async () => {
        // Keep ordering conservative: a conflict blocks later intents until reviewed.
        const row = queue[0];
        if (!row || row.state === 'review') return { outcome: row ? 'review' : 'empty' };
        const uncertain = row.state === 'attempted';
        if (!uncertain) await save([{ ...row, state: 'attempted' }, ...queue.slice(1)]);
        let result;
        try {
          const intent = normalizeIntent(row.intent);
          switch (intent.kind) {
            case 'create': result = await transport.create(intent); break;
            case 'comment-add':
            case 'comment-remove': result = await transport.comment(intent); break;
            case 'time-add': result = await transport.addTime(intent); break;
            default: result = await transport.patch(intent, { uncertain });
          }
        } catch (error) {
          if (['conflict', 'needs-review', 'permission-denied', 'invalid-argument'].includes(error.code)) {
            await save([{ ...row, state: 'review', error: String(error.code) }, ...queue.slice(1)]);
            return { outcome: 'review' };
          }
          // Unknown network outcome: attempted remains durable, never retry
          // uncertain edit as though it were a fresh new intent.
          throw error;
        }
        if (!['write', 'duplicate'].includes(result?.outcome)) throw Error('Unexpected acknowledgment');
        await save(queue.slice(1));
        return result;
      });
    },
    resolveReview(mutationId, replacement = null) {
      return serial(async () => {
        const row = queue[0];
        if (row?.state !== 'review' || row.intent.mutationId !== mutationId) {
          throw Error('The queued review is no longer current');
        }
        const rest = queue.slice(1);
        if (replacement) {
          if (row.intent.kind !== undefined || replacement.kind !== undefined) throw Error('This operation cannot be rebased');
          const nextId = M.id(replacement.mutationId);
          if (replacement.actor !== uid || replacement.projectId !== projectId ||
              replacement.taskId !== row.intent.taskId || queue.some(item => item.intent.mutationId === nextId)) {
            throw Error('Replacement intent does not match the queued review');
          }
          rest.unshift({ intent: clone(replacement), state: 'pending' });
        }
        await save(rest);
      });
    },
    snapshot() { return clone(queue); }
  };
}
module.exports = { openOutbox };
