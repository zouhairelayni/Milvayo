# C8 security and acceptance evidence

### C8 closed under revised local acceptance

The owner approved `fea6bd5d86731e503578a628eb0a709f3b43e8b0` after Android Expo Go testing and independent review of F01 explicit retry and F02 safe error reporting. Both findings are closed. Rechecking the frozen inventories and three raw archives confirmed 1,516 app, 564 legacy and 25 Spark passes with zero failures and all 301 unchanged budgets passing across 490 offline and 2,251 emulator samples. See SECURITY-ACCEPTANCE-C8.md for the recorded hashes. This decision supersedes earlier pending status below.

The owner canceled queued workflow 52833216553 before compilation. No build failed. C10 retains signed APK and packaged Hermes verification, interactive shared workflows, Web/PWA installation, hosted authentication and App Check attestation.

30 December 2026 · work · C7_BASE `448d94cb2f563bbc933133b9e218d0953478c792`

The approved C7 staged inventories matched 742 and 872 files. The three raw archives passed CRC, SHA-256, functional recount and scenario maxima checks. All four patches reproduced their expected trees. The staged diff matched the approved cumulative patch byte for byte. C7 published with matching remote and local SHA and a clean tree. Historical rollback ancestors through C6 remain reachable.

## Security boundaries

Paths below are relative to sparkProjects/{project}. Tests named below use the Spark test family in tests/cloud. A passing suite establishes only its asserted cases.

| ID | Threat and required behavior | Source and exercise | Dependent documents and limitation |
|---|---|---|---|
| B1 | Mixed emulator and hosted settings could select a wrong service. Reject before constructing Auth. | auth/config.cjs, auth/client.js, spark-auth and c8-invalid-config-local. Added host and mixed setting rejection. | None. A matching domain cannot independently prove API key ownership. |
| B2 | Stranger reads another tenant or writes a task or ACL. Deny all three. | spark-pilot and c8-cross-tenant plus c8-role-escalation. Direct SDK denial. Privileged fixture compares root and absence afterward. | Task reads require project membership. Root update evaluates existing root. List limits 100. |
| B3 | Invite replay or wrong recipient. Require verified email and atomic membership. | invitations.cjs, spark-invitations, spark-editable-tasks | Root and named invitation before and after. Historical attribution confers no membership. |
| B4 | Forged actor, stale parent or partial coupled edit. Reject inconsistent revisions. | spark-lifecycle, spark-canvas, spark-governance cover frame with three sources, singleton ordinal history, PMI approval, private markers, WBS counters and sprint plus release. | Root, named board, source task, frame and child rows or named sprint, control and release. Repeated paths may be cached. |
| B5 | Incomplete publication or corrupt backup. Refuse visibility or recovery from unverified data. | spark-publication, spark-compact-publication, spark-migration-stage and governance backup tests. Owner cancellation remains possible by remote ID. | Root and ordered records. Original archive authenticity depends on owner source. Compact Rules transformer remains demo-only. |
| B6 | Cross-account callbacks and quota retries. Stop observation, preserve attempted intent, require explicit retry. | taskSync, canvasSync, outbox, shared-screen harness and C8 pause, persist, corrupt and revocation scenarios. | Account and project scoped local lease and storage. Device storage does not establish OS encryption. |
| B7 | Expose SDK details or cache private responses. Redact service errors and restrict cache to listed assets. | syncNotice, service worker and stamp script. Chromium guest and cache inspection. | No API or Auth URLs in observed cache. General navigation and query-bearing private URLs bypass worker. |

The initial ACL-only revocation probe timed out after 15 seconds. The emulator deferred rechecking the open query. The final fixture commits an independently metered owner task after revocation to exercise reevaluation. A denial stops the original subscription. Idle revocation timing remains a device and hosted acceptance gap. No polling was added. Already downloaded data cannot be remotely erased.

## Cost and capacity

The SDK meter counts completed snapshots and committed writes. A rejected get still attempts one server request. Both rejected writes transmit one payload each. Rules can require additional reads even on denial. A task under the project generally requires one distinct parent path per evaluation. A frame with three linked tasks may consult the project, board, frame and three task paths with both preconditions and postconditions. These are dependency estimates. Listener callbacks, reconnects, empty queries and index work can incur additional costs. See [Firestore pricing](https://firebase.google.com/docs/firestore/pricing) and [quotas](https://firebase.google.com/docs/firestore/quotas).

The existing estimator assumes one five-document open, two edits, one transaction read and one watcher per edit. Nine returned snapshots plus seven estimated dependency reads per user give 16 reads and two writes daily. At 512 bytes per snapshot over 30 days the proxy is 138,240 bytes per user. Assume ten stored rows per user and 50% extra index storage. Positive headroom means remaining allowance.

| Daily users | Reads left | Writes left | Deletes left | Stored bytes left | Monthly outbound bytes left |
|---:|---:|---:|---:|---:|---:|
| 100 | 48400 | 19800 | 20000 | 1072973824 | 10723594240 |
| 1000 | 34000 | 18000 | 20000 | 1066061824 | 10599178240 |
| 100000 | -1550000 | -180000 | 20000 | 305741824 | -3086581760 |

A proposed 20% reserve gives 2,500 users under these assumptions or 2,409 with 10% retries at three extra reads per retry. This model assumes no other usage. It provides no production latency or throughput guarantee. For separately approved C10 testing limit the initial synthetic cohort to two accounts and stop at 200 estimated reads, 40 writes, zero deletes, 1 MiB transfer, unexpected access, repeated denial or quota signals. Live consumption and actual billable reads remain unmeasured. Termux denied access to loopback interface counters.

## Stop and recovery

On quota, timeout or unavailable service, pause shared edits. Preserve the original account and queue. Wait for service recovery or quota reset. Reopen the same scope and explicitly retry the original attempted entry once. Review a conflict or permission denial before sending another operation. Preserve local drafts until durable retention or deliberate discard. If storage fails, free space without clearing app data. Keep corrupted journals intact. Use only error code, queue length and retry count for diagnostics. Never include credentials, account addresses or project text.

For source rollback, close the app and preserve local backups and journals. Apply the evidence reverse patch to a separate copy of the exact candidate after git apply --check. Verify C7 inventories before using that copy. Restore the candidate using the forward patch against C7. No live rollback is involved.

## Read-only preflight

Explicit milvayo metadata requests using the existing Firebase CLI account confirmed disabled billing, free-tier Standard default database in us-east1, one Web and one Android registration, email enabled, Google and Apple enabled and three Auth domains. Firestore and Auth enforcement were UNENFORCED. One listed index was READY and 24 field overrides returned. Active release ruleset 3c5e543e-6644-402f-9433-b5fe3bd51192 had source SHA-256 00536aa690ed942bc99102294dd415ebb22cdb38fcd699eac3abe300514678fc. The historical live rules differ from the demo candidate. Hosted smoke and actual attestation require C10 authorization.

The read-only App Check provider endpoints returned named Web reCAPTCHA v3 and Enterprise configurations and Android Play Integrity configuration. Provider effectiveness and actual token exchange are unverified.

### Two-account contention

Two concurrent typed edits of the same title produced one commit and one conflict. Combined SDK reads were three, including one explicit transaction recheck after Rules rejection. SDK automatic retries were zero. Editing two tasks in one project and editing separate projects each produced two reads, two commits and zero retries. The write-path assertion allowed only projectRecords. The first exploratory protocol-1 race returned permission-denied and one commit. That older path sends denials to review and lacks the typed conflict classification. Neither result establishes hosted throughput.

### Failure history

A stale fixture initially masked the injected quota error. A fresh task now isolates one attempted transaction before restart. The first escalation fixture assumed the emulator setup callback returned its result. The corrected fixture captures the root inside that callback. The screen harness required explicit binding for the notice helper. Initial browser validation expected the default manifest and was corrected to inspect the active theme manifest. All failed runs remain local.

The original hostile task creation omitted the server timestamp and the forged root put the owner in its own role map. These errors could mask access failures. The final fixtures use a valid timestamp and role shape. The pilot regression compares an unauthorized request with an authorized contributor and exercises collection-group denial, unbounded queries, unknown root fields and atomic self-grant attempts. The initial functional run was stopped for these corrections and restarted from the application suite.

The emulator logged an ArrayIndexOutOfBoundsException in permissionTracesAsJsonArray during WebSocket diagnostic publishing after Rules evaluation. Dependency counts therefore remain estimates. SDK responses, stored state checks and callback counters provide the operation evidence.

In the original candidate the downloaded specification was byte-identical to the original. Six existing trailing spaces in that Markdown generate Git patch warnings. Tracked git diff --check passes. The isolated full diff checked all other candidate paths for whitespace. Incremental patches use the first C8 pre-correction tree reconstructed by first/C8-forward.patch. Cumulative patches start at C7_BASE.

## Original C8 verification before F01 and F02

MTEST passed 1,511 application, 562 legacy and 25 Spark tests. Zero failures. The overlapping suites skipped 29, 13 and zero respectively under runner-specific environment guards. Offline MOCTEST passed 490 samples. Emulator MOCTEST passed 2,251 emulator and 490 offline samples. All 293 original definitions and metadata match C7. All 301 ceilings passed. Raw archives and the full recomputation are in qa-evidence/functional/C8-security-acceptance.zip.

| Scenario | Samples | SDK completed R/W/D | p50 / p95 / p99 ms |
|---|---:|---|---|
| offline-sdk-double:c8-invalid-config-local | 10 | 0 / 0 / 0 | 0.152 / 1.633 / 1.633 |
| offline-sdk-double:c8-failed-persist-no-send | 10 | 0 / 0 / 0 | 0.195 / 3.124 / 3.124 |
| offline-sdk-double:c8-quota-paused-no-loop | 10 | 0 / 0 / 0 | 0.325 / 4.243 / 4.243 |
| offline-sdk-double:c8-corrupt-journal-no-send | 10 | 0 / 0 / 0 | 0.109 / 0.269 / 0.269 |
| emulator:c8-cross-tenant-get-denied | 10 | 0 / 0 / 0 | 11.079 / 111.854 / 111.854 |
| emulator:c8-cross-tenant-write-denied | 10 | 0 / 0 / 0 | 30.217 / 57.706 / 57.706 |
| emulator:c8-role-escalation-denied | 10 | 0 / 0 / 0 | 34.093 / 107.744 / 107.744 |
| emulator:c8-revoked-listener-stop | 10 | 0 / 0 / 0 | 48.467 / 75.598 / 75.598 |

Each denial scenario ran ten times with one rejected request per sample. Attempted JSON payloads peaked at 260 bytes for a task and 186 bytes for root escalation. Revocation stopped one open listener without restarting or delivering any documents during measurement. Owner revocation and the subsequent probe were recorded separately. Quota injection attempted one transaction per sample before the zero-operation paused interval. The observation covers restart and an event-loop turn. It cannot prove arbitrary future inactivity.

| Inventory or archive | SHA-256 |
|---|---|
| Primary 742 | b77bf366830305ae28a8cd1d9aef4580271f57cd2434786d0eed1adb04ade770 |
| Expanded 1070 | 66d361044c3bc79dddab54723f0cd898a00ae32bd38f659bbc6956c3d3673512 |
| rules | 3e17a99082d0623f873b962fbc0a04c5539ec2da36c530b3cefd5eaa32dceba6 |
| indexes | b6c078372e185eaadd53c5dc2309e5df8bf09aa60384a71d3ae5a7bff4848815 |
| budgetHash | 273fed3366d1d2d307f1603e181ecabef846c06a551fcb56026a5217d021500b |
| qa-evidence/functional/2026-12-30T19-16-52-090Z-2977-030f0e.zip | f07ad06d33f4d295a56f6f45b9fa10e63d59ff4b887073b3aeda03b7045f257c |
| qa-evidence/operation-cost/2026-12-30T19-16-51-299Z-2959-79be7c.zip | 00347a5a4319719027f1f139bbaa1ffa212f49ba5360f5917cf812f7ecd6f237 |
| qa-evidence/operation-cost/2026-12-30T19-28-06-072Z-9530-19f21d.zip | 2f92dae4c058ee92f2b339f23f2c2c28dd62f073943f495358cc16d455a86242 |

## Corrected C8 development candidate

F01. The serialized outbox stops before any write, normalization, stale check or network call when the durable head is attempted, unless a deliberate action passes boolean true. Pending and review entries retain their semantics. Shared Tasks, Canvas rows and headers, governance and preferences use the same decision. Only Retry, Sync queued edits or Resume board change can authorize uncertain replay. One action handles one entry. No new listener or retry worker runs. Restart and page delivery leave the head intact.

F02. Shared notices map known service codes and exact validation messages to controlled text. Unknown messages and malformed objects get a fixed recovery notice. Shared Canvas backup and project recovery use the same boundary. Local-only exports are unchanged.

Focused tests passed 125 cases. Thirteen emulator cases were skipped in the standalone run. Coverage includes byte-preserved restart, account isolation, rapid taps, two local saves, exact replay, reserved board IDs, governance receipt loss, listener updates, failed retention, synthetic sensitive errors and rendered backup notices. The first cost check exposed a missing read method in the offline double. Adding that method let the scenario verify both task documents outside the paused interval. The first board harness passed a foreign-realm object to the canonical validator. The fixture now clones that input across the harness boundary. The initial build lacked the invitation URL. Its functional run was interrupted and replaced with a fresh freeze.

Quota injection used one attempted transaction, one completed read and one write attempt with no committed write. After restart the second enqueue, two implicit flushes and one event-loop turn produced zero across all measured SDK counters. The original attempted head remained byte-identical. Outside that interval the explicit retry and subsequent second send each measured 1R/1W/0D in separate transactions. Three postcondition reads check both tasks separately. These offline SDK counters do not measure Rules access, billable operations or wire traffic.

The expanded inventory includes the Android workflow. Six inherited Markdown trailing spaces in the owner specification were removed for whitespace checks. The original bytes are recoverable in the incremental reverse patch. The QA workflow selects loopback demo values only by explicit dispatch on work. The regular build profile retains its existing environment. Signing, merged policy, actual certificate and packaged bytecode require the matching workflow artifact.

Rollback uses the evidence bundle C8-corrected-development.zip under qa-evidence/functional. In a separate clean copy of the corrected candidate, use git apply --check and then git apply on incremental-reverse.patch to recover the original dirty C8, or C8-reverse.patch to recover C7. Apply the corresponding forward patch from that boundary to reconstruct this candidate. Preserve all journals and local data. No schema changes or live rollback are required.

### Frozen F01 and F02 results

Full MTEST passed 1,516 application, 564 overlapping legacy and 25 Spark cases. Failures and cancellations were zero. The 29 application and 13 legacy skips are emulator selection guards. The dedicated Spark run skipped none. Negative probes contain Firestore expression-limit diagnostics (25 log lines), including legacy cleanup. The denial result alone cannot establish which condition rejected those requests. No Rules or index change was made.

Offline MOCTEST passed 490 samples. Full emulator mode passed 2,251 emulator samples plus 490 offline samples. The recount checked each sample maximum, latency percentile, raw scenario set and all 301 definitions against the original budget file. All three archives passed CRC and inventory comparisons. The expanded source inventory now covers 1,071 files including the workflow. The primary inventory covers 742. Expo prebuild in a scratch copy confirmed the expected application ID and versions, Hermes enabled and the demo-only generated loopback network policy. This is pre-merge manifest evidence only.

| Corrected source or raw archive | SHA-256 |
|---|---|
| Primary | 007552ea0a92c2ff21919dbbfb0310ddcdb9d22b8380a2b2f77a966b9e23b3ae |
| Expanded | f10d2ef0ad1f3ba80a38293275e5c5ce66a415806c18638371bb81e30389c5f4 |
| rules | 3e17a99082d0623f873b962fbc0a04c5539ec2da36c530b3cefd5eaa32dceba6 |
| indexes | b6c078372e185eaadd53c5dc2309e5df8bf09aa60384a71d3ae5a7bff4848815 |
| budgetHash | 273fed3366d1d2d307f1603e181ecabef846c06a551fcb56026a5217d021500b |
| qa-evidence/functional/2026-12-30T20-03-11-835Z-21647-076bf9.zip | c1fa26bddb30fb0c22f5a7a3418530dea438e9cb6134cf090ab52b7404fd52cb |
| qa-evidence/operation-cost/2026-12-30T20-03-10-736Z-21629-c48913.zip | 6a5929bd621ffe4fb7e419b27ae526e94ac1fc33cea692bbced44a8a2631eb24 |
| qa-evidence/operation-cost/2026-12-30T20-15-18-253Z-28401-357d10.zip | 438ba29e6d75bc4fc38fa7d770bd9c5112f1070626e5ce3f86e955bb20a67fe9 |

Signed APK and interactive acceptance remain open. See [device steps](C8-DEVICE-ACCEPTANCE.md) for the handoff. No permission for retirement or hosted tests follows from this development checkpoint.
