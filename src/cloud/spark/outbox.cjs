// /src/cloud/spark/outbox.cjs
'use strict';
const M = require('./model.cjs');
const { transitionIntent, epochFields } = require('./lifecycle.cjs');
const { makeCommentIntent, makeCommentRemoval } = require('./taskNotes.cjs');
const { normalizeDeliveryIntent } = require('./governanceDelivery.cjs');
const { normalizeIntent: normalizeGovernanceIntent, normalizePreferenceIntent } = require('./governanceModel.cjs');
const { makeTimeIntent } = require('./taskTime.cjs');
// Pilot-only serial writer; caller must acquire an exclusive local lease before
// opening a second instance for the same account/project.
async function openOutbox({ storage, uid, projectId, transport, codec }) {
  M.id(uid); M.id(projectId);
  const key = 'milvayo-spark-pilot-v1:' + uid + ':' + projectId + (codec ? ':' + M.id(codec.namespace) : '');
  const raw = await storage.getItem(key);
  let queue = raw === null || raw === undefined ? [] : JSON.parse(raw);
  if (!Array.isArray(queue) || queue.some(row => !row || row.intent?.actor !== uid ||
      row.intent?.projectId !== projectId || !['pending', 'attempted', 'review'].includes(row.state))) {
    throw Error('Invalid outbox; retain data for recovery');
  }
  if (codec) queue.forEach(row => codec.normalize(row.intent));
  else for (const {intent} of queue) {
    if (intent.kind === 'governance') normalizeGovernanceIntent(intent);
    if (intent.kind === 'delivery') normalizeDeliveryIntent(intent);
    if (intent.kind === 'governance-preference') normalizePreferenceIntent(intent);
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
    if (codec) return codec.normalize(intent);
    if (intent.kind === 'governance') return normalizeGovernanceIntent(intent);
    if (intent.kind === 'delivery') return normalizeDeliveryIntent(intent);
    if (intent.kind === 'governance-preference') return normalizePreferenceIntent(intent);
    if (['tombstone', 'restore'].includes(intent.kind)) return transitionIntent(intent);
    if (intent.kind === 'create') return { ...M.makeCreateIntent(intent.projectId, intent.taskId, intent.actor,
      intent.desired?.title, intent.desired?.priority, intent.mutationId), ...epochFields(intent, ['projectEpoch']) };
    if (intent.kind === 'comment-add') return makeCommentIntent(intent.projectId, intent.taskId, intent.actor,
      intent.mutationId, intent.desired?.body, intent);
    if (intent.kind === 'comment-remove') return makeCommentRemoval(intent.projectId, intent.taskId, intent.actor,
      intent.mutationId, intent.desired?.commentId, intent);
    if (intent.kind === 'time-add') return makeTimeIntent(intent.projectId, intent.taskId, intent.actor,
      intent.mutationId, intent.desired, intent);
    if (intent.kind !== undefined) throw Error('Unsupported outbox operation');
    return clone(intent);
  }
  function append(intents, review = false) {
    return serial(async () => {
      const ids = new Set(queue.map(row => row.intent.mutationId));
      const rows = intents.map(intent => {
        if (!intent || intent.actor !== uid || intent.projectId !== projectId) throw Error('Intent scope mismatch');
        M.id(intent.mutationId);
        if (!codec && !['governance','governance-preference'].includes(intent.kind) && (intent.taskId !== undefined || !['tombstone', 'restore'].includes(intent.kind))) M.id(intent.taskId);
        if (ids.has(intent.mutationId)) throw Error('Mutation already queued');
        ids.add(intent.mutationId);
        const clean = normalizeIntent(intent);
        if (review && clean.kind === undefined) M.validateEditIntent(clean);
        return review ? { intent: clean, state: 'review', error: 'stale-lifecycle' } : { intent: clean, state: 'pending' };
      });
      if (rows.length) await save([...queue, ...rows]);
    });
  }

  return {
    enqueue: intent => append([intent]),
    retainDraft: intents => append(intents, true),
    flushOne({ explicitRetry = false } = {}) {
      return serial(async () => {
        // Keep ordering conservative: a conflict blocks later intents until reviewed.
        const row = queue[0];
        if (!row || row.state === 'review') return { outcome: row ? 'review' : 'empty' };
        const uncertain = row.state === 'attempted';
        if (uncertain && explicitRetry !== true) return { outcome: 'paused' };
        if (!uncertain && transport.stale?.(row.intent)) {
          await save([{ ...row, state: 'review', error: 'stale-lifecycle' }, ...queue.slice(1)]);
          return { outcome: 'review' };
        }
        if (!uncertain) await save([{ ...row, state: 'attempted' }, ...queue.slice(1)]);
        let result;
        try {
          const intent = normalizeIntent(row.intent);
          if (codec) result = await transport.apply(intent, { uncertain });
          else switch (intent.kind) {
            case 'governance-preference':
            case 'delivery':
            case 'governance': result = await transport.governance(intent, { uncertain }); break;
            case 'tombstone':
            case 'restore': result = await transport.transition(intent); break;
            case 'create': result = await transport.create(intent); break;
            case 'comment-add':
            case 'comment-remove': result = await transport.comment(intent); break;
            case 'time-add': result = await transport.addTime(intent); break;
            default: result = await transport.patch(intent, { uncertain });
          }
        } catch (error) {
          if (['conflict', 'needs-review', 'permission-denied', 'invalid-argument'].includes(error?.code)) {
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
          if (codec || row.intent.kind !== undefined || replacement.kind !== undefined) throw Error('This operation cannot be rebased');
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
const pausedNotice = 'Sync paused. Your changes are saved on this device. Retry when the service resumes.';
const guidance = new Set([
  'Enter a valid work date (YYYY-MM-DD)', 'Enter a valid work date', 'Enter hours with up to two decimals',
  'Enter between 0.01 and 24 hours', 'Use at most 1,000 characters for a note',
  'This publication profile cannot preserve all source record families', 'Select one project for shared publication',
  'This publication profile would lose project fields or historical data', 'Publication requires the default main board',
  'Publication archive exceeds the 5 MB local limit', 'Lifecycle archive checksum mismatch',
  'Local storage unavailable', 'Invalid time entry', 'Clipboard unavailable',
  'Save or discard the current draft before switching projects',
  'Load this board before resuming its change', 'Load all board pages before editing',
  'Wait for the verified record update', 'You can comment on this board',
  'Canvas backup could not be saved', 'Governance backup could not be saved',
  'Canvas access could not be verified.', 'Shared access changed. Reopen the project to verify permissions.',
  'Invalid outbox; retain data for recovery'
]);
function syncNotice(error) {
  try {
    switch (error?.code) {
      case 'resource-exhausted':
      case 'unavailable':
      case 'deadline-exceeded': return 'Sync paused. Retry queued changes when service resumes.';
      case 'permission-denied': return 'Access denied. Check your project permissions.';
      case 'stale-lifecycle': return 'The record was archived or restored. Review your original edit.';
      case 'invalid-argument': return 'Check the values in your queued edit.';
      case 'conflict':
      case 'needs-review': return 'The shared record changed. Review your queued edit.';
      case 'workspace-in-use': return 'This project is open in another tab.';
      case 'workspace-coordination-unavailable': return 'This browser cannot coordinate project edits across tabs.';
      case 'auth/account-changed': return 'Account changed. Reopen shared work.';
      case undefined: {
        const message = error?.message;
        if (guidance.has(message)) return message;
      }
    }
  } catch { /* Malformed errors can have throwing accessors. */ }
  return 'Sync failed. Review your queued changes.';
}

module.exports = { syncNotice, pausedNotice, openOutbox };
