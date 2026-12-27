// /src/cloud/spark/migrationStage.cjs
'use strict';

const { sha256 } = require('js-sha256');
const S = require('../schema.cjs');
const { FAMILIES } = require('../archive.cjs');
const { verifyBackup } = require('../recovery.cjs');
const { batches } = require('../batches.cjs');
const { tooBig } = require('../../store/importFiles.cjs');

const hash = value => sha256(S.stable(value));
const digestPattern = /^[a-f0-9]{64}$/;
const maxBatchBytes = 650000;
const activeStages = new Set();

function migrationSourceFromWorkspace(workspace) {
  const records = S.pack(workspace);
  const restored = S.unpack(records);
  for (const family of ['projects', 'portfolios', 'programs']) {
    if (!S.equal(workspace[family] ?? [], restored[family])) {
      throw Error('Project records cannot round-trip without changes: ' + family);
    }
  }
  return { format: 'milvayo.cloud.backup.v1', schema: S.SCHEMA, records, checksum: hash(records) };
}

function planMigration(source) {
  const { records, extras, ...header } = verifyBackup(source);
  S.importRecords(records);
  if (Object.keys(header).some(key => !['format', 'schema', 'checksum', 'dataChecksum', 'orgId', 'workspaceId', 'sequence', 'exportedAt'].includes(key)) ||
      (Object.hasOwn(source, 'extras') !== (header.format === 'milvayo.cloud.backup.v2'))) {
    throw Error('Unsupported migration source fields');
  }
  S.assertJson(header);
  if (tooBig(S.stable(header), 4096)) throw Error('Migration header exceeds the budget');
  const groups = { records };
  if (extras) for (const family of FAMILIES) groups[family] = extras[family];

  const chunks = Object.entries(groups).flatMap(([family, rows]) =>
    [...batches(rows, 100, maxBatchBytes)].map(batch => ({ family, rows: batch })));
  const manifest = { version: 1, header, chunks: chunks.map(hash) };
  return S.clone({ id: hash(manifest), manifest, chunks });
}

function openMigrationStage({ controller, storage, acquireWriter, id }) {
  if (typeof id !== 'string' || !digestPattern.test(id)) throw Error('Invalid migration ID');
  const scope = controller.captureVerifiedScope();
  const prefix = 'milvayo:spark:migration:v1:' + sha256(scope.key) + ':' + id;
  const manifestKey = prefix + ':manifest';
  const chunkKey = index => prefix + ':chunk:' + index;

  async function run(action) {
    scope.assertCurrent();
    if (activeStages.has(prefix)) throw Error('Migration is already open');
    activeStages.add(prefix);
    let release;
    const io = {
      async get(key) {
        scope.assertCurrent();
        const value = await storage.getItem(key);
        scope.assertCurrent();
        return value == null ? null : JSON.parse(value);
      },
      async put(key, value) {
        scope.assertCurrent();
        await storage.setItem(key, S.stable(value));
        scope.assertCurrent();
      },
      async remove(key) {
        scope.assertCurrent();
        await storage.removeItem(key);
        scope.assertCurrent();
      },
    };
    try {
      release = await acquireWriter(prefix);
      scope.assertCurrent();
      return await action(io);
    } finally {
      try { await release?.(); } finally { activeStages.delete(prefix); }
    }
  }

  function validateManifest(manifest) {
    if (manifest?.version !== 1 || !Array.isArray(manifest.chunks) ||
        !manifest.chunks.every(digest => typeof digest === 'string' && digestPattern.test(digest)) ||
        hash(manifest) !== id) throw Error('Migration manifest checksum mismatch');
    return manifest;
  }

  function validateChunk(chunk, expected) {
    if (!chunk || !['records', ...FAMILIES].includes(chunk.family) ||
        !Array.isArray(chunk.rows) || chunk.rows.length < 1 || chunk.rows.length > 100 ||
        tooBig(S.stable(chunk.rows), maxBatchBytes) || hash(chunk) !== expected) {
      throw Error('Migration chunk checksum mismatch');
    }
  }

  return {
    stage(plan, { repair = false } = {}) {
      if (plan.id !== id) throw Error('Migration source changed');
      const expected = validateManifest(plan.manifest);
      if (plan.chunks.length !== expected.chunks.length) throw Error('Incomplete migration plan');
      plan.chunks.forEach((chunk, index) => validateChunk(chunk, expected.chunks[index]));
      // Copy once before asynchronous storage calls so callers cannot mutate a pending import.
      const chunks = S.clone(plan.chunks);
      const manifest = S.clone(expected);
      return run(async io => {
        const prior = await io.get(manifestKey);
        if (prior) validateManifest(prior);
        else await io.put(manifestKey, manifest);
        let written = 0;
        for (let index = 0; index < chunks.length; index++) {
          let priorChunk;
          try { priorChunk = await io.get(chunkKey(index)); }
          catch (error) {
            if (!repair || !(error instanceof SyntaxError)) throw error;
            priorChunk = null;
          }
          if (priorChunk !== null) {
            try {
              validateChunk(priorChunk, manifest.chunks[index]);
              continue;
            } catch (error) {
              if (!repair) throw error;
            }
          }
          await io.put(chunkKey(index), chunks[index]);
          written++;
        }
        return { written, total: chunks.length };
      });
    },
    exportVerified() {
      return run(async io => {
        const manifest = validateManifest(await io.get(manifestKey));
        const records = [];
        const extras = Object.fromEntries(FAMILIES.map(family => [family, []]));
        for (let index = 0; index < manifest.chunks.length; index++) {
          const chunk = await io.get(chunkKey(index));
          validateChunk(chunk, manifest.chunks[index]);
          if (chunk.family === 'records') records.push(...chunk.rows);
          else extras[chunk.family].push(...chunk.rows);
        }
        const backup = { ...manifest.header, records };
        if (backup.format === 'milvayo.cloud.backup.v2') backup.extras = extras;
        return verifyBackup(backup);
      });
    },
    abort() {
      return run(async io => {
        const prior = await io.get(manifestKey);
        if (prior === null) return;
        const manifest = validateManifest(prior);
        // Keep the manifest until cleanup finishes so interrupted abort can resume.
        for (let index = 0; index < manifest.chunks.length; index++) await io.remove(chunkKey(index));
        await io.remove(manifestKey);
      });
    },
  };
}

module.exports = { migrationSourceFromWorkspace, planMigration, openMigrationStage };
