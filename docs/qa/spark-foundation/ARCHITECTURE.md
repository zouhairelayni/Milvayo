# Spark foundation — distributed records, reliability and scale

26 December 2026 — isolated engineering candidate, not a finished migration or a production rollout.

## Decision

The earlier one-project/one-document design is superseded by one project ID with independent records. This maintains one canonical project authority while preventing a project-sized payload, global write counter, or a single hot document. Use Firebase Spark only, no deployed Functions, Cloud Storage, Cloud Run or billing. The existing application and emulator-only v4 remain unchanged until the new protocol passes gates. The pilot is deliberately not connected to the live app UI.

## Latency and scaling to 100,000 concurrently connected users

Concurrent connected clients are different from requests/sec, quota or concurrent writers on a single project. Firestore distributes storage/traffic over key ranges and manages real-time connections. Its documentation explicitly discusses hundreds of thousands of concurrent users. One database is a plausible long-term topology, not a performance guarantee; actual region, document distribution, request rates, index fanout, hot documents, active listeners and reconnection bursts govern latency. The daily Spark quota is independent and cannot support unrestricted cloud-active use at that scale. No quota circumvention or automatic billing upgrade.

Design to avoid hotspots:
- globally unique randomly scattered project IDs and record IDs (existing stable legacy IDs must be explicitly mapped, no collision or sequential hot key);
- one small project metadata/ACL doc, not updated for ordinary task/Canvas changes; no workspace-wide global sequence, changing project counter, last-modified mirror, feed-head or summary write per edit;
- independent task, Canvas object and connector records; bounded cold metadata can be grouped by measured access patterns only when that grouping is safe and beneficial; no blanket per-record history/receipt docs;
- use per-record revisions and exact field bases, independent mutations merge if safe; conflicting same-field or ambiguous retry needs review. Batch bounded atomic multi-record operations only if the rules prove all affected invariants;
- query only authorized projects with matching membership filter; cursor pages/working sets, active-view listeners instead of global listeners, local cache/search/analytics; no per-keystroke or gesture writes;
- avoid indexing large mutable payload and sequential fields not used for queries; limit listeners and backoff reconnect/remote writes (jitter, bounded retry); preserve user work;
- choose region based on measured Morocco/target audience latency and availability; gradual production rollout using provider 500/50/5 guidance, not a promised throughput limit.

A few users editing the same task are fundamentally different from 100k users editing unrelated projects. If many edit one task, that record may still be hot; coalesce intentional changes and use conflict review. Functions can coordinate/batch complex operations, enforce server policy and trusted automation, but cannot remove a hot Firestore key, Firestore document limits or geographic latency. They are unnecessary for Firestore's own automatic scaling, and excluded by Spark. Long-term growth may require explicit approval of billing or another provider, not a schema rewrite merely to increase quotas.

## Proposed data topology

```
sparkProjects/{randomProjectId}                 metadata + project ACL
  tasks/{randomTaskId}                         independent revision and fields
  boards/{boardId}                            future
  canvasBoards/{boardId}                      future
    objects/{objectId}                        future
    connectors/{connectorId}                  future
  planning/{recordId}                         future
  governance/{recordId}                       future
invitations/{opaqueTokenDigest}                future private invitation lifecycle
```

Only project and task collections are implemented in this pilot. Project ACL limits 32 users as an initial test bound, not a database-wide scalability limit. Future larger membership requires a separately reviewed design (possibly per-member grants), with security and cost evidence. Root document membership discovery uses array-contains and a bounded list query; rules read root ACL for task reads and writes. No duplicate ACL in RTDB. Root metadata and member roles visible to project members; private invite credentials are not embedded. Owner-approved UID grant is the implemented first slice. Email/link acceptance, verification and safe one-time token flow pending; no arbitrary email delivery on Spark.

## Cost-first operation contract

- A direct task transaction reads a task, checks current field base(s), writes one task; project ACL checked by Security Rules. Rule-dependent reads may be charged separately for read and commit; model conservatively 2 dependent reads/edit before retries/listeners. Actual count requires real rules/SDK telemetry. Root remains unchanged.
- Open bounded task page: N returned docs plus rule-dependent reads and query costs, instead of just one project document. Subsequent listeners receive changed task records rather than all project task data. Correctness and bandwidth justify the extra startup reads; keep cached authorized records and avoid unnecessary cold-start fetches. No duplicate get+listen.
- Deletion semantics deferred until we can prove references and stale-restore behavior; no physical delete exposed by rules today. An archive/tombstone is a write, not a document delete; actual deletion policy must be approved.
- Outbox saves exact intent and attempted marker before first send; retries after unknown outcome are conservative. Last mutation record only proves most recent exact payload; if interleaved writes make acknowledgment ambiguous, preserve intent for explicit review. No claim of unlimited exactly-once.
- No per-operation receipt docs or root writes in pilot, no functions or RTDB signals. Independent record updates should reduce transfer and contention; actual egress not measured. Cost estimator covers reads/writes/deletes and snapshot-volume proxy including modeled dependent ACL reads and listeners, not actual billing.
- Source user-requested 100k concurrent-user load testing cannot be established using emulator-only or synthetic local runs. Before scale claims, record p50/p95/p99 first server snapshot, committed write, peer convergence, contention retry frequency, failed rate, bytes, query scans and CPU on representative live cohorts, with explicit deployment approval. Pilot load tests: distinct projects, same project different tasks, same-task contention, reconnect burst, large Canvas, permission revoke. Include staged traffic ramp; no live load test on Spark without owner approval.

## Implemented slice

- `src/cloud/spark/model.cjs`: bounded project ACL and simple task title/priority shape, stable IDs, field-base merge and conflict/uncertainty decisions.
- `transport.cjs`: isolated SDK-injected emulator adapter, create project, owner grants, create task, title/priority transaction, one bounded task listener. No app UI integration.
- `outbox.cjs`: scoped persisted serial intent queue for the pilot. Caller must enforce exclusive local writer/lease across instances; no production integration yet. Uncertain acknowledgment remains durable.
- `cost.cjs`: explicit cost/traffic model.
- `spark.firestore.rules`, `spark.firestore.indexes.json`, `firebase.spark.json`: **separate emulator-only candidate**; old Firebase config unchanged. Rules implement strict field whitelists, roles, revision, exact affected field map, bounded lists. Rules not compiled/executed here. No production rule deployment.
- Tests: pure model, fake SDK, outbox failure and recovery; real Firestore rules test written, not run.

## Remaining stages (required, not optional)

1. Verify dedicated Spark rules compile and pass actual Firestore emulator tests, including hostile clients, owner grant and revocation, discovery query and quota instrumentation. Expand cross-device/transaction contention tests. Do not enable cloud before pass.
2. Integrate secure production Auth and private invitations, scoped store/journal, versioned migration and full local snapshot/canonical entity projection. Preserve every field, existing backup format and drafts; no lossy import of current project into narrow pilot.
3. Incrementally prove Board/task schema, scheduling/dependencies, Canvas/group/connector operations, sprint history, releases, governance, comments, cross-project organization and safe deletions. Do not move shared invariants into unchecked client code; unsupported stays local with explicit notice. No broad member write rule.
4. Full app/device acceptance, real cost and latency evidence, actual Spark config and rollout gating. Only after explicit approval disable legacy emulator transport for new cloud projects; preserve migration and recovery paths.
5. Proceed with broader roadmap stages after reliable collaboration.

References:
- https://firebase.google.com/docs/firestore/real-time_queries_at_scale
- https://firebase.google.com/docs/firestore/understand-reads-writes-scale
- https://firebase.google.com/docs/firestore/best-practices
- https://firebase.google.com/docs/firestore/quotas
- https://firebase.google.com/docs/firestore/pricing
