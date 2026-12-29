// /src/cloud/spark/canvasStage.cjs
'use strict';

const { id } = require('./model.cjs');
const { planImport } = require('./canvasModel.cjs');

const active = new Set();

async function openCanvasStage({ scope, projectId, boardId, projectEpoch = 0, storage, acquireWriter, transport, archive }) {
  [projectId, boardId, scope.uid].forEach(id);
  if (!Number.isSafeInteger(projectEpoch) || projectEpoch < 0 || projectEpoch % 2) {
    throw Error('A verified, active project is required to stage a Canvas import');
  }
  scope.assertCurrent();
  const key = scope.key + ':milvayo-canvas-stage-v1:' + projectId + ':' + boardId;
  if (active.has(key)) throw Error('Canvas import is already open for this account');
  active.add(key);
  let release;
  try { release = await acquireWriter('spark-journal:' + key); }
  catch (error) { active.delete(key); throw error; }
  const releaseStage = async () => {
    try { await release(); } finally { active.delete(key); }
  };
  let closing = false;
  let chain = Promise.resolve();
  let closed;
  function check() {
    if (closing) throw Error('Canvas import is closed');
    scope.assertCurrent();
  }
  function run(fn) {
    check();
    const result = chain.then(() => { check(); return fn(); });
    chain = result.catch(() => {});
    return result;
  }
  try {
    check();
    const existing = await storage.getItem(key);
    check();
    const stored = existing == null ? null : JSON.parse(existing);
    const input = { projectId, boardId, actor: scope.uid };
    const plan = planImport(stored?.archive ?? archive, input);
    if (existing != null && (!stored || stored.version !== 1 || stored.actor !== scope.uid ||
      stored.projectId !== projectId || stored.boardId !== boardId || stored.checksum !== plan.checksum ||
      !Number.isSafeInteger(stored.projectEpoch) || stored.projectEpoch < 0 || stored.projectEpoch % 2)) {
      throw Error('Canvas import recovery record is damaged');
    }
    if (archive !== undefined && planImport(archive, input).checksum !== plan.checksum) {
      throw Error('Select the original Canvas import archive');
    }
    const capturedEpoch = stored?.projectEpoch ?? projectEpoch;
    if (!stored) await storage.setItem(key, JSON.stringify({ ...input, projectEpoch: capturedEpoch,
      version: 1, checksum: plan.checksum, archive }));
    check();
    const operation = (action, first = 0) => 'canvas-' + plan.checksum.slice(0, 32) + '-' + action + '-' + first;
    return {
      summary: { projectId, boardId, checksum: plan.checksum, records: plan.rows.length, chunks: plan.chunks.length, archived: plan.omittedArchivedRows ?? 0 },
      reserve: () => run(() => transport.beginImport(plan, capturedEpoch, operation('reserve'))),
      attach: () => run(async () => {
        const header = await transport.openBoard(projectId, boardId);
        check();
        if (!header || header.creatorUid !== scope.uid || header.manifest?.checksum !== plan.checksum) {
          throw Error('Canvas import does not match the original archive');
        }
        if (header.projectEpoch !== capturedEpoch) throw Error('The original Canvas import project generation changed');
        if (header.state === 'staging') await transport.verifyImport(plan, header);
        check();
        return header;
      }),
      append: first => run(async () => {
        const chunk = plan.chunks.find(group => group[0].importOrdinal === first);
        if (!chunk) throw Error('Canvas checkpoint is out of range');
        const result = await transport.appendImport(plan, chunk, operation('append', first));
        check();
        return result;
      }),
      finish: header => run(() => transport.finishImport(plan, header, operation('finish'))),
      close() {
        if (closed) return closed;
        closing = true;
        closed = chain.then(releaseStage);
        return closed;
      },
    };
  } catch (error) {
    await releaseStage();
    throw error;
  }
}
module.exports = { openCanvasStage };
