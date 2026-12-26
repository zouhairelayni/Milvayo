// /src/cloud/spark/cost.cjs
'use strict';
const QUOTA = Object.freeze({ reads: 50000, writes: 20000, deletes: 20000, storageBytes: 2 ** 30, egressBytes: 10 * 2 ** 30 });
function number(n, name) {
  if (!Number.isFinite(n) || n < 0) throw Error('Invalid ' + name);
  return n;
}
// Deliberately explicit inputs: independent documents avoid root mutation
// contention but authorization still needs a dependent project document read.
function estimate({ users, opensPerUser, docsPerOpen, editsPerUser, watchersPerEdit, transactionReads = 1,
  ruleReadsPerEdit = 2, ruleReadsPerOpen = 1, ruleReadsPerListenerUpdate = 1,
  retriesPerEdit = 0, retryRuleReads = 2, averageDocBytes = 0, days = 30, deletes = 0 }) {
  const values = { users, opensPerUser, docsPerOpen, editsPerUser, watchersPerEdit, transactionReads, ruleReadsPerEdit,
    ruleReadsPerOpen, ruleReadsPerListenerUpdate, retriesPerEdit, retryRuleReads, averageDocBytes, days, deletes };
  Object.entries(values).forEach(([k, v]) => number(v, k));
  const edits = users * editsPerUser;
  const snapshots = users * opensPerUser * docsPerOpen + edits * (transactionReads + retriesPerEdit * transactionReads + watchersPerEdit);
  const ruleReads = users * opensPerUser * ruleReadsPerOpen +
    edits * (ruleReadsPerEdit + retriesPerEdit * retryRuleReads + watchersPerEdit * ruleReadsPerListenerUpdate);
  const reads = snapshots + ruleReads;
  const writes = edits;
  // Proxy only, not wire egress/billing. Includes data snapshots, excludes
  // auth, index reads, metadata, rules dependency network and extra requests.
  const egressProxyBytes = snapshots * averageDocBytes * days;
  return { reads, writes, deletes, snapshots, ruleReads, egressProxyBytes,
    exceeds: { reads: reads > QUOTA.reads, writes: writes > QUOTA.writes, deletes: deletes > QUOTA.deletes,
      egressProxy: egressProxyBytes > QUOTA.egressBytes } };
}
module.exports = { QUOTA, estimate };
