# Milvayo — Firebase Spark-only development roadmap (revised)

## C10 F05–F09 · Authenticated hosted applications

Signed Android and hosted Web/PWA require a restored verified Firebase identity. A full-screen gateway replaces the hosted guest entry. Google-only users may add a password to the same UID during onboarding or in Settings. The legacy emulator panel is limited to development. A PWA update reloads the entry HTML to avoid retaining the old guest shell. Earlier guest and configuration entries are historical.

Frozen regressions passed 1,538 application, 575 legacy and 33 Spark cases. MOCTEST passed 600 offline and 2,251 emulator samples across 301 preserved and 11 additional budgets. Real Google-first linking, account switching, device acceptance, attestation and collaboration remain release gates. See the C10 acceptance ledger for the controlled scope.

## C10 contained authentication pilot · 31 December 2026

Owner confirmed isolation and accepted missing aggregate telemetry for containment and authentication. Console reported No Data. Unavailable usage remains unknown. Android Play Integrity registered. Firestore deny-all active, anonymous synthetic lookup denied. Hosted Web guest Tasks, Canvas, service worker control and offline reload passed in headless Chromium. Physical sign-in, attestation and account isolation pending. Collaboration remains closed. This entry supersedes earlier holds for containment and Hosting.

## C10 signed build · 31 December 2026

Published the Kotlin coroutine correction on work at `0fa406e6f55e8d10cfd916ada28d9660cea8c538`. [Run 52986836610](https://github.com/zouhairelayni/Milvayo/actions/runs/52986836610) passed. Signed ARM64 live-test APK 0.8.10 (100) verified. All 301 budget definitions and canonical Rules and indexes match the reviewed source. Deployment and device acceptance await quota confirmation.

## C10 Android build and Web App Check · 31 December 2026

Published Gradle module version 1.0.0 at `47ad1d2dcbee9fc34f9c1f684f34be0da8deaeef`. [Run 52983290760](https://github.com/zouhairelayni/Milvayo/actions/runs/52983290760) passed autolinking and failed Kotlin compilation at the Google credential clearing coroutine. Local explicit zero-argument fix pending signed build. All 15 focused JS tests passed. No APK produced.

Enabled reCAPTCHA Enterprise and verified one score key bound to the existing Web app for milvayo.web.app and milvayo.firebaseapp.com. Billing disabled and Auth and Firestore enforcement off. Owner confirmed isolation. Quota evidence pending. No deployment, enrollment or interactive acceptance.

## C10 publication · 31 December 2026

Published `2576e3c2b073faac44daa141c4c28dcf01f399f5` with 301 unchanged budgets. Registered both original Android certificate fingerprints and verified OAuth binding. Run 52981777087 failed during Expo autolinking. Local Web offline reload passed. Containment, signed Android, genuine authentication, attestation and collaboration remain open. Earlier candidate status follows for history.

## C10 controlled test candidate · 31 December 2026

C9 closed on work at 94a868275416269a85058c8abadb7628b270846b. C10 F01–F04 add scoped hosted project lookup, restricted Rules verification, Firebase-verified account state and Android Credential Manager Google sign-in. MTEST passed 1,531 application, 572 legacy emulator and 32 Spark emulator tests with zero failures. All 301 cost budgets passed unchanged. Source approval, Android native compilation, signed Android and Hermes verification, live containment, hosted authentication, usage verification and device acceptance remain open. See [C10 QA](qa/spark-foundation/LIVE-ACCEPTANCE-C10.md).


### C8 closed under revised local acceptance

The owner approved `fea6bd5d86731e503578a628eb0a709f3b43e8b0` after Android Expo Go testing and independent review of F01 explicit retry and F02 safe error reporting. Both findings are closed. Rechecking the frozen inventories and three raw archives confirmed 1,516 app, 564 legacy and 25 Spark passes with zero failures and all 301 unchanged budgets passing across 490 offline and 2,251 emulator samples. See SECURITY-ACCEPTANCE-C8.md for the recorded hashes. This decision supersedes earlier pending status below.

The owner canceled queued workflow 52833216553 before compilation. No build failed. C10 retains signed APK and packaged Hermes verification, interactive shared workflows, Web/PWA installation, hosted authentication and App Check attestation.

C10 requires separate owner approval. After independent source review, publish the approved C10 candidate and build from the matching work SHA. Verify package, version, ABI, signing certificate, artifact digest and merged network policy before installation and runtime checks. Perform read-only preflight and prepare exact rollback before any separately authorized Spark Rules/index deployment. Verify Android and Web email and Google sign-in, Web Apple, session recovery and attestation under safe containment before separately approving two-account collaboration and quota checks. Broader release requires another acceptance decision.

Prepared: 26 December 2026
Revision: 4 — C3 atomic publication chunks and C4 typed compatibility.
Status: Spark foundation, Auth, invitation and task/comment/time emulator transport verified by Termux; Firestore rules/indexes deployed per checkpoint 19fb08f. Shared-screen candidate now exposes supported task/time workflows; production collaboration is still emulator-guarded and no device acceptance is claimed. The owner relaxed the earlier one-document restriction in the foundation stage (see candidate changelog and architecture). No deployment, purchase or migration authorized by this document.
Companions: [dispatcher migration inventory](qa/spark-foundation/LEGACY-ACTIONS.md), [Termux baseline and evidence](qa/spark-foundation/TERMUX-BASELINE.md), and [distributed-record architecture and cost model](qa/spark-foundation/ARCHITECTURE.md).

## 1. Product objective and execution rules

Milvayo is a local-first, mobile-first work studio connecting ideas, tasks, Canvas, scheduling, releases, verification evidence and governance. Preserve the React Native/Expo codebase, deterministic model and current dark/AMOLED/Daylight visual identity. Prioritize minimal **reads, writes, deletes and bandwidth** over additional features.

- **Firebase Spark only**, no billing account, no Blaze, no deployed Cloud Functions/Cloud Run, no Firebase Storage. Firestore and Authentication are primary; static Hosting optional. RTDB deferred until secure, low-cost, standalone authorization can be proved. Do not silently use a second provider or paid service.
- **One project, one immutable ID, one authoritative shared project namespace.** Use independently addressable records where validated and cost-effective; no duplicate user copies or gratuitous receipts/heads. The initial pilot uses sparkProjects/{projectId} and tasks/{taskId}. Private invitation docs are a proposed infrastructure exception requiring explicit owner approval; alternatively use owner-approved join links/UID sharing with no extra docs. Never expose invitation credentials in readable project data.
- Local-only operation remains available without account, internet or subscription. AsyncStorage snapshots and scoped outbox, exact-payload retry, explicit conflict response, recovery and backup compatibility survive migration.
- Security Rules are authoritative for direct client writes. Preserve only provable shared invariants, no client-trust shortcuts. Complex unbounded graph/cascade/sprint/admin operations remain local or redesign after proof. Do not present unshared work as synchronized.
- Separate Milvayo environment from RIVNA. Preserve emulator guards; only approved Spark project(s) and one eligible Firestore database each. No billing activation or deployment without separate authorization.
- Work on Git `work`; no automatic commits, pushes, merges or deployments. Run AGENTS.md/Unslop workflow for UI changes, version-sync package.json/package-lock.json/app.json, one cumulative changelog, QA in docs/qa, instructions in docs/instructions. Phone/Termux-compatible workflow.
- Source baseline archive 26 Dec 2026: 0.8.10 package/app/lockfile vs changelog through 0.8.61; reconcile before introducing new version. Static dispatcher inventory: 73 unique action names; old emulator-only architecture not directly Spark compatible.

## 2. Cost-first architecture decision

Firebase retained, specifically **Spark**, not the previous Blaze-capable v4 Function architecture. Cloudflare remains excluded unless the owner explicitly changes this decision. Do not dual-write or create a new Firebase project per Milvayo project.

### Quotas and operating model

**Historical cost example below:** the earlier single-document assumptions are not the current distributed-record pilot. Recalculate using actual dependent ACL reads, record-level reads/writes and listener payloads before rollout.

| Firestore Standard eligible free quota | Amount |
|---|---:|
| Document reads | 50,000/day |
| Document writes | 20,000/day |
| Document deletes | 20,000/day |
| Stored data | 1 GiB |
| Outbound transfer | 10 GiB/month |

In the superseded aggregate model, a nested task delete is one project-document update (one write, zero document deletes). One project open is one data read; each validated mutation transaction ideally one project read + one write with no external ACL rule reads. One document listener can cost one read per delivered update per connected device, plus reconnects, rules and retries. 10 active devices x 50 edits/day with all listening: model ~5,520 reads/day and 500 writes/day, full-document volume proxy ~10.11 GiB/month at 64 KiB; actual egress must be measured. 30 x 100 commits/day modeled 93,060 reads/day, over free quota. See audit for assumptions, size cases and alternative comparison.

Prefer one active foreground listener, local cached search/navigation/analytics, no polling in parallel, no per-keystroke or drag-frame writes, only committed edits; coalesce compatible intents without dropping intent. Exempt unused payload maps from indexes; no dummy writes to signal sync. Use console Usage and app diagnostics; keep local mode functional through quota exhaustion. Client caps cannot guarantee global read usage; no promise of unlimited collaboration. Proposed pilot planning envelope (owner approval required): <=5 active devices/project, 50 committed edits/device/day, aim <=64 KiB typical docs, target project-wide aggregate measured <=50% of each free quota, including egress. These are estimates, not enforced service limits.

### Target architecture

- Historical single-document design (superseded; retain for comparison): `projects/{projectId}` doc: same immutable ID, embedded owner and bounded role/member map plus membership discovery index, schema/protocol, server timestamp, revision, bounded mutation retry metadata, normalized project maps. Direct client transactions and Security Rules; no privileged server required.
- Read only the active project metadata and required record collections; authorized discovery returns only accessible projects; cache and derive local summaries. Do not read all projects behind current UI or every time a task opens.
- Prospective metadata/roles shared to all authorized readers; no private content within readable same doc. Store private drafts, backups, local attachments, secrets, user UI settings locally. Cross-project workspace/portfolio metadata stays local initially.
- Capacity: Firestore document <=1 MiB, depth <=20, index constraints. Source can support 10,000 tasks and 2 MiB Canvas board. Model-derived sample with 500 tasks and 1,000-byte descriptions ~790,667 estimated Firestore bytes before Canvas/receipts. Propose warnings at 384/512 KiB and admission ceiling 768 KiB, much lower preferred for egress, pending owner approval/tests. Enforce provable structural caps and final Firestore size limit. These historical thresholds apply only to the superseded aggregate design. Use bounded independent records and explicit export for unsupported oversized individual records; no truncation or opaque compressed blob.
- Auth: real email/password + verified email, optional Google, appropriate persisted sessions. Hosting invite landing route with native app/web fallback. Share by native email/share sheet; do not assume Firebase sends arbitrary invitation mail. Spark passwordless Auth email sign-in allowance 5/day; do not depend on it.
- Invite path decision: private invitation infrastructure doc with opaque token digest, email binding or single-use expiry, atomic rule-proved acceptance and revocation **only if the owner permits this auxiliary exception**; otherwise owner-approved join request link/UID grant. No secrets in project docs. Document invitation cost separately.
- No functions/Storage/RTDB mirror/paid backups; local archive and verified restore. Direct Firestore cannot enforce arbitrary business logic or hide fields in readable docs. Only enable narrowly rule-proved operations; no broad member-write rule.

### Mutation contract

1. Validate locally, durably persist intent (scope, base field values/revisions, op ID and immutable payload) and snapshot/recovery before claiming locally saved; show optimistic/pending status accurately.
2. Online transaction reads the affected record(s) and only required authorization state, verifies base fields, merges only independent changes, writes narrow mutation and revision exactly once. No transaction UI side effects; retries are bounded and counted. Offline transactions fail; durable outbox owns recovery.
3. Security Rules verify authenticated actor, current role, immutable IDs and ownership, command shape, actual affected fields and bounded reference/revision constraints. Prove exact changed map key; no generic CRUD or unchecked full-document rewrite.
4. For known duplicate, no new write. Bounded receipt/idempotency proof must cover late retries with interleaved users; ambiguous/expired receipt enters review rather than resubmitting under a new identity. No unlimited exactly-once claim.
5. Snapshot listeners apply revision-monotonic normalized canonical data, preserve dirty drafts/conflicts and recover through crash/account changes. Revoked users cannot access new data; purge authorized cache on sign-out/revocation where possible (cannot erase hostile downloaded copy).
6. Local checks may optimize UX but cannot substitute for rules. Unsupported complex mutations remain local and clearly labeled; never weaken permissions to make sync work.

## Legacy retirement sequence — explicit exit gates (P0)

Baseline: reported/pushed `19fb08f` on `work`; preserve `3a713e4`, `ace80ef`, `004c9ca`, `6f43993`, `fc24277` and earlier rollback commits. Source reviewed from the 17:50:55 archive. The reported full MTEST was 1,414 app / 517 legacy emulator / 7 Spark emulator passes, with 23 / 7 / 0 skips; MOCTEST 170 offline + 280 emulator samples, 45 budgets. These are historical Termux results, not acceptance of this newer source candidate. See [time checkpoint](qa/spark-foundation/TASK-TIME-CHECKPOINT.md) and [screen candidate QA](qa/spark-foundation/SHARED-SCREENS-CHECKPOINT.md).

The following sequence is a mandatory release gate for removing legacy collaboration, not permission to remove local-first domain features. The legacy dispatcher inventory has 73 actions; verify each caller and outcome, not just the presence of a similar Spark transport method.

| Gate | State | Required exit evidence |
| --- | --- | --- |
| C1 — Core Spark transport | Emulator verified at 19fb08f | Verified Auth/role/invite, task create/title/priority, comments, immutable time entries, exact replay, paginated reads; rules/client hashes and cost budgets preserved. |
| C2 — Existing screen access | Automated gates passed; device gate open | Tasks and Team capacity expose one reusable scoped editor; project selection, task title/priority, comments, self-time date/decimal input, bounded pages, pending/review and retry; guest and legacy data unchanged; verified role/revocation and two-device UI tests. This is not full TaskSheet/project projection. |
| C3 — Durable project projection and migration | Bounded snapshot publication with atomic chunks implemented; full archive parity open | Explicit opt-in; deterministic typed mapping, original IDs/actors/currencies/rates/dates/attachments; checkpointed bounded manifest, checksums, publish only validated complete records; restart/abort/export/rollback, no partial visible imports. Unsupported records stay local or block publication. Preserve account isolation and local-only mode. |
| C4 — Rich task and time parity | Narrow typed task editing checkpoint closed at e01bb01; full rich parity open | Full TaskSheet/Board/Timeline/Resources/Costs integration with one authoritative data source, no dual writes; rich fields, dependencies and verified workflow gates; named-resource and delegated time, rate management/privacy/currency policy, correction records, complete totals vs partial pages, cost regression; preserve historical snapshots. |
| C5 — Linked-record lifecycle | Approved and published at `968044e71c369fc5f92334926844ca02f4af2c22` | Rule-proved active parent for new child writes, task/project/Canvas tombstones and bounded restore semantics; deny stale offline writes to deleted parents, preserve historical records, handle orphaned references/connector endpoints; no client-trusted unbounded cascades. |
| C6 — Canvas parity | Approved and published at `6de02d4dd655f6b533181772cd635b22dae34d61` | [Candidate verification](qa/spark-foundation/CANVAS-PARITY-C6.md) records the demo-only shared Canvas corrections, passing automated gates and 218 verified cost budgets. Interactive device acceptance is pending. |
| C7 — Governance and remaining shared workflows | Approved and published at `448d94cb2f563bbc933133b9e218d0953478c792` | The corrected demo profile passed MTEST and all 293 MOCTEST budgets. Sprint control verification, task pagination, record-level confirmation and PMI field lifecycle passed integrated tests. Independent review and device acceptance remain open. [C7 governance evidence](qa/spark-foundation/GOVERNANCE-C7.md) |
| C8 — Security and device acceptance | Closed under owner-approved local scope. Signed and interactive gates move to C10 | C8 F01 and F02 passed 1,516 application, 564 legacy and 25 Spark tests with zero failures and 301 unchanged budgets. Signed Android and interactive Web acceptance remain open. [Security evidence](qa/spark-foundation/SECURITY-ACCEPTANCE-C8.md) and [device gates](qa/spark-foundation/C8-DEVICE-ACCEPTANCE.md). Automatic saves leave uncertain operations paused. Shared recovery messages suppress unexpected error text. Hosted tests require C10 authorization. |
| C9 — Legacy retirement | C9 review candidate. Three unused legacy SDK initializations removed. MTEST passed 1,518 app, 566 legacy and 25 Spark. All 301 budgets passed. 51 actions retained for compatibility, 22 await decisions. [Evidence](qa/spark-foundation/RETIREMENT-C9.md) | 73-action inventory mapped to accepted replacement/local-only/approved retirement, caller scan and representative device acceptance; verified backup/rollback and drain or export unresolved legacy journals; then remove unused handlers, routes, APIs, tests superseded by equivalent assertions, unused dependencies and legacy cloud config. Preserve local features and checkpoint history; rerun all gates; do not deploy functions or delete live data. |

**Decisions required before C4:** historic rate is currently captured at successful synchronization, not draft time, and every active member can read the rate embedded in a time entry. Decide currency/precision, visibility and offline rate semantics with the owner before migration; hiding a field in UI is not privacy. Preserve existing 2 SDK reads / 1 write for a time append and 1 read / 0 writes for exact replay; no task or project rewrite. A page of time entries is not a project total.

**Production guard:** existing live Firestore deployment is configuration-only, not live application collaboration. Keep the demo-project allowlist, billing disabled and App Check unenforced until explicit approved production gates. No new billing, Cloud Functions, branch merge, deployment or push authorized by this document.

## 3. Staged execution plan

Stages are planning units, not version numbers. Measure cost first and pass explicit gates before moving on.

### Stage 1 — Spark architecture, source baseline and cost audit
**Priority:** P0 | **Dependency:** none

1. Compare actual Termux checkout/Git work ref with uploaded archive and version mismatch; establish baseline.
2. Review companion audit: 73 dispatched names, old record-per-entity schema, current direct-write denial, emulator-only client, required Function/Storage removal. Generate definitive shared/local/deferred feature matrix.
3. Approve one-project/one-ID distributed-record contract, identity and invitation exception decision, roles/visibility, supported capacity, receipt retention and cost pilot target. No code or deployment required to decide.
4. Benchmark encoded document sizes, index costs and operations for 10/100/500/2,000 tasks/objects and 1/2/5/10/20/30 users, including refused oversize; compare old archived v4 counts with distributed-record costs. Instrument actual emulator listeners/retries and measure live Usage only after approved deployment.
5. Establish new immutable protocol version, local-cloud projection schema, migration/export plan and threat model. Preserve original server fixtures for regressions; never change production just to pass emulator checks.

**Gate:** owner approves schema/cost/invite choice; no known contradiction with Spark or distributed-record contract; exact baseline identified; source findings not mislabeled tests.
**Rollback:** no data changes; revert docs/prototype only.

### Stage 2 — Local persistence and offline reliability
**Priority:** P0 | **Dependency:** Stage 1

1. Audit store.js, latestWriter.cjs, workspaces.cjs, journal.cjs, journalStorage.cjs, lease/localWriter; prove durable acceptance across process kill, failed snapshot/outbox writes, reconnect, duplicate acknowledgment and background/foreground.
2. Retain scoped immutable intents, recoverable snapshot/outbox/cursor generation markers as needed, project/account/workspace isolation and checksum backups.
3. Develop deterministic bounded projection + restore from the authoritative project records, round-trip all supported fields; unsupported/oversized edits retained locally and labeled. No silent loss.
4. Benchmark local serialization, normalization and write coalescing; preserve data and current local UX. No wholesale persistence rewrite absent evidence.
5. Test import corruption, wrong project ID, duplicate import, interrupted migration, backup/export, storage failure and concurrent tabs.

**Gate:** no loss of acknowledged locally saved edits in failpoint tests; consistent restart and cross-scope isolation; portable backup round trip; no mutation payload lost.
**Rollback:** old readable backup format + verified pre-migration export.

### Stage 3 — Spark client, Auth, membership, rules and core collaboration

The shared time-entry pilot extends the scoped task journal with append-only records and a historical rate snapshot. The existing project model's named-resource time logging and imports still need a migration mapping. Canvas, governance, and linked-record lifecycle are still open. [Shared time checkpoint](qa/spark-foundation/TASK-TIME-CHECKPOINT.md)


**Authentication checkpoint — 26 December 2026 (source candidate):**
- Implemented standalone Firebase Auth email/password signup and login, Auth display name, verification/resend/token refresh, reset, logout, guest access, and persistent SDK sessions on native/web. Web Google provider implemented; native Google integration and real device tests remain blocked.
- Zero mandatory Firestore operations for account flows: no user profile docs, no startup membership read, no duplicate token store. Account scope is project+UID and stale handles invalidate on sign-out/account change. Existing local workspaces stay device-owned and are never uploaded on sign-in; the supported Spark journal is account-scoped; full durable project cache/projection remains pending.
- Spark rules require a verified email token. The dedicated Termux emulator suites cover Auth and the supported collaboration operations. Firebase app registration and initial Firestore deployment are recorded. Real email delivery, OAuth consent, attestation and device acceptance remain open.
- The legacy emulator collaboration engine is still in use and separate. Remove it, its test-only sign-in, obsolete providers/configs and functions only after equivalent supported Spark workflows pass acceptance; do not retain replaced dead code.
- Historical source-candidate results were 8 focused Auth passes and 915 passes, 233 failures and 17 skips in the app suite. Current Termux results are in the verification checkpoints below. Stage 3 remains open for full collaboration parity and device acceptance.

**Stage B Termux checkpoint.** The online Expo dependency check passes with the installed SDK 58 updates. The Auth emulator verifies Google provider credentials, SDK reinitialization using React Native persistence, durable logout and separate account scopes. Real Google popup, email delivery and physical-device acceptance remain open. [Stage B QA](qa/spark-auth/QA.md)

**Stage C emulator slice.** Verified demo accounts can issue and accept single-use email-bound invitations, manage membership and synchronize a bounded page of task records. Account-scoped title edits queue locally and replay through per-task transactions. The pilot leaves existing local projects and the legacy emulator workflow available. Full data projection, device acceptance and legacy parity remain open. [Collaboration checkpoint](qa/spark-foundation/COLLABORATION-CHECKPOINT.md)

**Stage C recovery checkpoint.** The demo adds scoped project discovery, queued task creation, explicit stale-edit recovery and a same-origin Web writer lease. The 73-action inventory stays open for complete legacy scope. [Recovery QA](qa/spark-foundation/RECOVERY-CHECKPOINT.md)

**Stage C task comments.** The demo adds independently paged task comments, commenter membership, verified authorship, offline comment operations and a replay-safe removal record. The legacy task-note action also handles time entries. That branch, project projection and linked-record deletion remain open. [Task comment QA](qa/spark-foundation/TASK-COMMENTS-CHECKPOINT.md)

**Stage B App Check and Apple candidate.** Web attestation configuration, runtime-only debug credentials, an opt-in Android Play Integrity bridge, and Web Apple sign-in are implemented. Expo autolinking and Auth emulator coverage are separate from real provider and device acceptance. Enforcement remains off. [App Check QA](qa/spark-auth/APP-CHECK-CHECKPOINT.md)

**Stage C invitation administration.** The demo owner can open a server-authorized page of earlier invitations and revoke a selected invitation after restart. Full legacy collaboration parity is still open.

**Priority:** P0 | **Dependencies:** Stages 1–2

1. Emulator-only prototype separate from existing v4: explicit Spark config/approved Firebase project allowlist, real-auth-compatible client interface, persistent native/web sessions, no Function/Storage/RTDB production dependency.
2. New rules deny all by default; project create, member read/query, role grant/revoke, archive; narrow per-field typed updates with immutable IDs, revisions, actor and exact nested affected path. Malicious extra fields, arbitrary owner change and cross-scope denial tests.
3. Implement invitation method approved in Stage 1: verified email + share link or owner-approved join; atomic, revocable, expiry/replay safe. Do not claim arbitrary email sending from Auth.
4. Implement distributed-record snapshot synchronization and client transaction adapter; scope record collections and ACL reads; no duplicate head/polling/listener. Preserve explicit conflict handling, bounded receipt proof, retry after uncertain acknowledgment and offline journal.
5. Enable rule-proved core task creation/title/priority, small board/card and comments/time changes. Progressively add Timeline/Canvas metadata, object and connector features only as proven. Delete/restore/cascades, cycle-sensitive dependencies, custom configurations, sprint freeze and cross-project governance require specific proof or marked local-only.
6. Test 2 real clients for same-field conflict, independent fields, delete/edit, role revoke during edit, reconnect/kill/reopen, stale receipt, quota refusal and project size boundary.

**Gate:** every enabled shared mutation has a positive and adversarial negative rule test; one immutable project identity with no duplicate authoritative records; two-client convergence for independent edits; no false sync indicator; unsupported explicitly local.
**Rollback:** feature gate prototype and preserve local/legacy outbox; no incompatible older-client writes.

### Stage 4 — Security, cost and operations acceptance
**Priority:** P0 | **Dependencies:** Stages 1–3

1. Measure full per-action and full workflow R/W/D including transaction attempts, rule-dependent docs, discover/read/listener/reconnect, denied requests, bytes, indexes/storage and Auth/Hosting usage. Existing meter is server-only; add client-side harness and emulator rules tests.
2. Test per-record contention, cross-project load distribution and snapshot bandwidth across scenario matrix, inactive listeners, bulk coalescing, Canvas gesture completion. Verify aggregate total against owner-approved Spark quota headroom; no assumption that doc counts guarantee egress.
3. Threat model tenant/query isolation, role escalation, invitation/grant racing, stale writes, nested shape misuse, size/receipt/replay, revoked identity, field exposure and local cached data. Rules cannot cap all malicious read usage; design honest abuse/rate limitations and alert/pause mechanisms.
4. Remove live simulated billing/platform/admin routes that need trusted server. No Storage transfer; local attachments or explicit authorized URLs only. No paid TTL/PITR/export services. Test manual local recovery/restore, archive/delete and expired invitations.
5. Redacted diagnostics: queue age, sync state, logical mutation, retry count, bytes, rule denial/error, estimated aggregate operations; no credentials/project payload logging. Operational runbook for Spark interruption and quota reset.
6. Test recovery on permission denied/resource exhausted/unavailable; no retry storm, local edits and backup remain available. Separate proposed targets from actual measurements.

**Gate:** no critical security/data-integrity defect; results and exclusions documented; cost envelope accepted, device tests pass, no paid services required.
**Rollback:** deny live sync/disable unsafe features, preserve local journals and exports; never permissive fallback.

### Stage 4A — Independent QA runners (Termux baseline measured)

This is a cross-stage prerequisite, not a renumbering of the twelve product stages. Run both gates after every relevant change and before any release. Run the installed scripts directly from the project root.

| Gate | Entry point | Scope |
|---|---|---|
| Functional | `bash mtest.sh` | Recursive app/planner inventory, legacy emulator regression and Spark Auth/Firestore emulator suites |
| Operation cost | `bash moctest.sh` | Offline instrumented SDK scenarios and provisional per-operation budgets |
| Emulator cost | `bash moctest.sh --emulator` | Additional disposable Spark emulator SDK measurements |

- MTEST options: `--skip-cloud`, `--spark-only`, `--legacy-only`. Dedicated Spark demo project uses `firebase.spark.json`, Auth and Firestore only. Legacy emulator coverage remains until functional parity and removal; it is not a live deployment requirement.
- MOCTEST options: `--samples 30`, `--baseline /path/to/accepted-budget.json`. Track attempted/committed writes, reads, deletes, transaction retries, listener activity, application JSON bytes and median/p95/p99 elapsed time. Baseline `scripts/moc-baseline.json` is provisional; changes require explicit review, never automatic relaxation. Missing/unrecognized scenarios or budget exceedance fail the gate.
- Evidence: `qa-evidence/functional/<timestamp>/` and `qa-evidence/operation-cost/<timestamp>/`, each with sibling ZIP, reports and source fingerprint. Keep phases separate to avoid double-counting overlapping tests. Exit 0 passed, 1 failed, 2 blocked/request error (failure takes precedence). Intentional skips are distinct from blocked tests.
- No extraction, deployment, dependency installation, source/test deletion or killing unrelated processes during execution. Occupied emulator ports block safely. Old `scripts/qa-evidence.cjs` delegates to the new runner; remove remaining legacy code only after verified replacement parity.

**Reported patch QA (26 December 2026):** runner self-tests and folder structure 12/12; full app phase 921 passed / 233 failed / 17 skipped (previous candidate 915/233/17); offline MOCTEST 17 scenarios / 170 samples passed provisional budgets; deliberately stricter budget failed as expected. Legacy and Spark emulator phases and optional emulator cost run blocked by unavailable CLI/dependencies. Evidence generation and syntax checks passed. These are recorded patch results, not fresh tests of the owner's checkout.

**Measurement boundary:** offline SDK doubles and application payload bytes are not billed operations or TCP/TLS bandwidth. Emulator SDK calls and local latency do not establish production capacity. Rule-dependent reads, index reads, actual egress and live quota use need separate evidence. Canvas, deletion and full synchronization remain outside the cost pilot. Invitation acceptance, comments and shared time have dedicated emulator scenarios.

**Termux gate:** the historical 233 failures did not reproduce with installed dependencies. The two current app failures were fixed and both emulator phases and MOCTEST emulator mode ran. Cost budgets remain provisional. Production acceptance still depends on the security and device gates.

### Stage 5 — Controlled Spark cloud rollout

The owner-authorized initial Spark Firestore rules and indexes are installed in the dedicated live project. Client collaboration and device attestation remain independently gated. [Initial deployment evidence](qa/spark-foundation/INITIAL-FIRESTORE-DEPLOYMENT.md)
**Priority:** P0 | **Dependency:** Stages 1–4 and explicit deployment approval

1. Owner approves new Milvayo-only Spark project ID, region and static Hosting/Auth/Firestore configuration; don't link billing. Use separate local demo and approved test/live configs, no RIVNA IDs. Verify no paid services/managed backup/TTL dependencies.
2. Deploy only validated Firestore rules/indexes and static Hosting if needed, configure permitted Auth methods and domain links. Explicit deploy target; exclude Functions/Storage/RTDB while disabled; no auto upgrade.
3. Start synthetic-data smoke tests, restricted invited beta with real Android/web two accounts, then opt-in local project import one project at a time; checksum/size-check, no overwrite or partial migration. Archive/export recovery.
4. Observe live actual quota usage and network behavior, compare to model; small cohort, enforce supported limits and pause onboarding if egress/contention exceeds headroom. No expansion solely because write counts are small.
5. Test access revocation, conflict recovery, quota interruption, session persistence, PWA cache, compatible rollback, local-only continuity. Release only accepted supported features.

**Gate:** owner approves actual Spark usage, no critical defect, no billing linked; supported actions and capacity clearly published; production enablement is separate go/no-go.
**Rollback:** stop onboarding/new cloud writes, keep local state and exports; rollback compatible code/rules without weakening security; do not downgrade newer data into unsafe protocol.

### Stage 6 — Performance, scalability and architecture refinement
**Priority:** P1 | **Dependency:** Stages 2–4 for core changes; may begin measurement earlier

1. Capture real baseline on Android (including owner's Termux/Expo testing), web and representative lower-memory hardware. Measure cold/warm start, input responsiveness, task-sheet open, Board gestures, Timeline drag/pinch, Canvas pan/zoom, memory and sync latency.
2. Granular state selectors, memoized derived indices and component-level render measurements, avoiding whole workspace fan-out.
3. Improve indexed task/entity lookup, filtering, pagination and virtualization. Maintain Board drag/drop against full logical order, dependency lines attached in Timeline and Canvas vector interaction quality.
4. Profile AsyncStorage writes/parse/normalization, backups and queue size; evaluate incremental persistence only if needed. Prototype SQLite or segmented snapshots behind a reversible adapter rather than migrating blindly.
5. Refactor hotspot modules (Timeline.js, Board.js, store.js, server/patch.cjs) into responsibility-based units without changing validated behavior; use deterministic pure domain logic and contract tests.
6. Reduce cloud reads and bytes with cached local project data, one active listener, bounded intent coalescing and a compact typed field projection. Never add extra documents or skip rule-proven permissions just to save reads. Reassess actual egress and contention before raising the supported capacity.

**Proposed targets to calibrate against Stage 1 baseline:** p95 local visible interaction response under 100ms, p95 warm screen transition under 300ms, p95 foreground two-client convergence under 2s on a defined healthy test network, no sustained high-memory growth during repeated page visits. These are engineering targets, not measured current results. Large-workspace limits must be advertised if not met.
**Gate:** no regressions in recovery, accessibility or gestures; before/after metrics on defined hardware/dataset; native acceptance.
**Rollback:** feature-gated optimizations, storage format compatibility and verified backups.

### Stage 7 — Daily productivity and personalized navigation
**Priority:** P1 | **Dependency:** Stage 2; cloud inbox parts additionally require Stage 5

1. Correct Overview.js Your Focus (first five open tasks today) and today.cjs Next Due (count is truncated at five). Separate aggregate count from preview rows.
2. Add My Work across authorized projects: assigned to me, overdue, today, upcoming, blocked, waiting for review, unscheduled, completed; local solo identity and real collaboration identity clearly represented. Cross-project aggregation runs on already authorized cached data, not a read on each view.
3. Deterministic ranking using urgency, priority, blocker status, dependencies and milestone impact. Explain ranking; let user override/pin/sort, no artificial AI.
4. Global search/command palette over scoped, normalized, indexed entities (tasks, projects, docs, comments, Canvas text, milestones/releases); filters, recent search, keyboard support and deep navigation. Rebuild/purge index on access changes, workspace switch and logout.
5. Unified inbox: mentions, assignments, review requests, blockers, due reminders, sync problems; dedup, read/unread/actioned state, snooze, preferences. Distinguish local in-app reminders from actual delivered push notifications; do not rely on deployed notification senders on Spark; actual remote push delivery remains deferred unless a cost-free, authorized design is independently approved.
6. Quick capture tasks/ideas/notes/reminders, deferred classification and inbox triage; reversible draft; default selected project but confirm context. Personal favorites/pinned navigation, including Canvas, saved views and shortcuts.
7. Refine accessible portrait/desktop states, onboarding and empty states. Keep existing app theme and touch targets; no full redesign.

**Gate:** full counts correct; no search or inbox result leaks across scopes; quick capture works offline; inbox event dedup and deep links work; large fonts, navigation Back and keyboard checks pass.
**Rollback:** optional views/pins, no required schema migration for basic task behavior.

### Stage 8 — Canvas and connected workspaces
**Priority:** P1 | **Dependencies:** Stages 3, 6, 7

1. Preserve existing linked Canvas object semantics. Elevate Canvas as an optionally pinned first-class tool.
2. Add note-to-task conversion and task-to-Canvas placement with stable IDs, project link, explicit convert/copy choice and undo. Avoid duplicating independent sources of truth.
3. Cross-board references and backlinks, dependency and WBS views, linked roadmaps whose live fields reflect underlying records, and stale/deleted-link indicators.
4. Workshop templates (roadmap, planning, sprint retrospective, mind map, risk matrix and WBS) with original UI artwork; no accidental template imports or unauthorized remote asset copying.
5. Presentation mode, fit/reset/accessibility/export and optional comments/mentions threaded to real anchors. Maintain scoped visibility and export permissions.
6. Verify object creation, group membership, connectors, lock/delete, move/resize, undo/redo and concurrent edits for the rule-proved subset. Presence remains deferred until separately authorized and cost-verified. Reject oversized projects without truncation. Keep viewport/selection local-only; do not send every gesture frame.
7. Improve linking between tasks, Canvas, specifications, releases, tests, risks and documents using stable references and invalidation, not duplicate mutable text.

**Gate:** note-to-task round trip, two-user Canvas convergence, no dangling references or leaked export; Android phone gestures responsive; undo safe after remote edits.
**Rollback:** new link types feature-gated with version-aware handling, preserve existing Canvas format/imports.

### Stage 9 — Deterministic planning, forecasting and project intelligence
**Priority:** P1 | **Dependencies:** Stages 6–8

1. Extend existing scheduling/dependency engine with critical path and slack, explainable forecast date, dependency bottlenecks, milestones and calendar constraints. Validate against reference scenarios and date/time-zone rules.
2. Compare actual progress with approved baseline: planned vs actual duration, schedule variance, effort, budget and capacity. Show missing data explicitly; no fabricated estimates.
3. Resource overload and cross-project allocation where authorized; distinguish working capacity, actual logged effort and planned effort.
4. What-if scenarios are sandboxed copies of inputs and never modify live dates until confirmed. Show affected tasks, changes in release date, assumptions and risk.
5. Portfolio/program dashboard with comparable per-project indicators, risks, milestones, confidence ranges or explicit uncertainty instead of a magical composite score.
6. Explain every warning with underlying task/resource/cost records. Risk and release indicators must respect verified evidence and immutable history.

**Gate:** deterministic test fixtures cover cycles, calendars, dates, slack, zero/missing data, dependency rescheduling and scope; all forecast changes traceable; scenarios leave originals unchanged unless approved.
**Rollback:** disable indicators and forecasting views without changing scheduling records.

### Stage 10 — Integrations, automations and delivery workflows
**Priority:** P2 | **Dependencies:** Stages 4–5, 7–9 where relevant

1. GitHub integration via explicit opt-in and least privilege. Start read-only repository, issue, PR, commit and check associations; distinguish verified remote API evidence from manually entered SHA. No silent Git operations or automatic merges.
2. Calendar export (ICS) before optional bidirectional sync with conflict, cancellation and timezone rules. CSV/Markdown import/export with preview, validation, mapping and duplicate prevention; preserve portable backups.
3. Investigate versioned API and webhooks only if a separately approved Spark-compatible transport is possible. A trusted public webhook receiver or server automation is not supplied by Spark; defer rather than introduce paid compute or a trusted local-client fiction.
4. Improve existing local automations with deterministic triggers/actions, dry run, trace, dedup, permission checks and loop limits. Shared automation rules need a canonical execution owner and cannot run independently on every connected device; local-only or manual confirmed automation is the safe default without trusted compute.
5. Delivery review links between requirements, tasks, checks, risks and releases; prevent automation from marking real-world deployment, payment or external CI result as verified without evidence.
6. Add CI evidence refresh and explicit owner approvals for sensitive outbound operations.

**Gate:** sandboxed connector tests, no production side effects from test credentials, reproducible import/export, webhook replay and invalid signature tests, scope isolation and audit.
**Rollback:** revoke tokens/webhooks, disable integrations without deleting local records.

### Stage 11 — Optional AI copilot and authorized MCP
**Priority:** P2 | **Dependencies:** Stages 4–5, 7–10

1. Implement optional provider adapters and bring-your-own-key with secure credential handling, explicit usage limits and failure modes. AI service charges are independent of Firebase; no paid backend or provider activation without explicit approval. No provider secrets in shared project docs or ordinary exports.
2. Read-only grounded Q&A, project summaries, risk explanation, planning and task breakdown suggestions, Canvas/diagram proposals and release-readiness assistance. Cite linked authorized records; never invent progress.
3. Preview structured commands and their diffs; validate via normal domain and Spark transaction/Security Rules route; apply only on explicit user approval. No bypass of permissions or unreviewed schedule/budget/release changes.
4. Investigate an explicitly authorized local MCP read-only bridge first (no deployed server on Spark): workspace/project enumeration scoped to identity, task lookup, dependency context, specifications, testing and release evidence. Require explicit authorization, tenant isolation, capability scoping, revocation and audit. Then optional validated proposal tools, not raw database writes.
5. Restrict tool outputs/context, handle prompt injection in imported docs/comments, prevent secret leakage and cross-workspace retrieval; treat retrieved text as untrusted data.
6. Model usage budget, token/context limits, per-workspace opt-in, privacy/data transfer policy, disabled-by-default AI processing, and local-only workflows remain unaffected.

**Gate:** grounded evaluation set, adversarial permission/prompt injection tests, no hidden writes, deterministic validation of suggestions, opt-in and cost controls verified.
**Rollback:** disable provider/model/MCP access and revoke tokens without affecting normal project workflows.

### Stage 12 — Product launch, support and continuous improvement
**Priority:** P1 at launch | **Dependencies:** Stage 5 for core launch; later features launch selectively after their own gate

1. Curate onboarding and starter project templates; tailor defaults to solo developer, independent professional and small team. Offer local mode first, cloud opt-in second; no fabricated project activity.
2. Publish CLI-friendly installation, backup/restore, sharing/access, conflict recovery and privacy documentation. Define transparent local/cloud feature boundaries and supported capacity.
3. Establish release readiness checklist, regression suite, versioned changelog and reproducible distribution, owner approval before branch merge, APK release or deployment.
4. Record privacy-respecting product telemetry and voluntary feedback; measure activation, first task, repeat use, time to useful action, sync success and retention. Do not log task content by default.
5. Select business model only after actual cost evidence: local-first free functionality, one bounded free Spark collaboration tier initially; do not commit to unlimited free hosted usage. Any paid cloud tier or provider migration is a separate owner decision, not a fallback.
6. Prioritize defects by data integrity, security, collaboration failure, core mobile usability and performance; maintain a clean backlog and deprecate redundant tools carefully.

**Gate:** owner-approved release criteria, user support/recovery path, tested downgrade/restore strategy, explicit transparency about supported features and remaining limitations.
**Rollback:** staged rollout, pause new enrollments/new features, preserve local data and export.

## 4. Release governance and acceptance

Evidence tiers: source-reviewed; unit/planner-tested; actual emulator-tested; complete flow-tested; owner Android/web device-verified; production-observed. None implies the next. Record exact source SHA/version/protocol, scope, commands, counts pass/fail/skip/not run, cost model vs measured usage, known gaps, and rollback. No baseline failure renamed pass. Follow AGENTS.md required tests/npm test/JSX/Expo dependency checks where available; report unavailable dependencies. No cloud deployment without owner approval.

Minimum collaboration matrix: two identities and devices, independent and same-field edits, delete/edit, ID collisions, update path injection, unauthorized query, stale/invalid role, invite redemption and replay, role revoke, archive/restore, local journal failure and process kill/restart, reconnect/retry/receipt expiry, schema/version mismatch, rule limits, document capacity, quota errors, bulk/gesture writes and listener fanout. Every enabled action has security-rule positive/negative tests and exact R/W/D/bytes model plus measured evidence where possible. No unsupported feature presented as shared.

Owner decisions: (1) exact baseline; (2) auxiliary private invite document exception or owner-approved UID link; (3) target users/document size/receipt retention and measured cost ceiling; (4) Spark project/region/auth methods and explicit deployment; (5) approve each later feature and any optional external consumer integration separately. If a record layout fails capacity or contention gates, redesign bounded records with clear costs; never enable billing implicitly.

## 5. Immediate work package

**A0 verified working tree:** Strict publication preflight, durable source selection and owner recovery by shared project ID passed full MTEST and both MOCTEST modes. A1 compact proof publication precedes A2 cost changes. [A0 QA](qa/spark-foundation/PUBLICATION-RECOVERY-A0.md) · [Source audit and plan](MILVAYO_892c191_SOURCE_AUDIT_AND_CODEX_PLAN.md)

**A1 verified emulator candidate:** Compact commitments, independent cloud attempt IDs, paged verified export and owner cleanup are implemented in the disposable demo emulator. New candidate writes are disabled in the application and checked-in Rules. Full MTEST and both MOCTEST modes passed. A2 can proceed. [A1 QA](qa/spark-foundation/COMPACT-PUBLICATION-A1.md)

**A2 verified working tree:** Bounded cleanup, verified duplicate finalization and a mixed project directory passed MTEST and both MOCTEST modes. Candidate writes remain disabled. [A2 QA](qa/spark-foundation/PUBLICATION-COST-A2.md)

**C4 closure candidate.** Matched review uses the existing confirmed-revision gate and remains a local resolution after the authorized read. [Closure QA and rollback](qa/spark-foundation/C3-C4-CORRECTIONS.md)

**C3/C4 corrective candidate:** Canonical edit validation, confirmed listener revision gates and remote-only compact reattachment use the existing Rules, journal and publication stage. The corrective cost gates cover exports, opening, pagination, contention and reattachment. [Corrective QA and rollback](qa/spark-foundation/C3-C4-CORRECTIONS.md)

**C4 narrow candidate:** Owners can explicitly publish bounded editable task copies for title, description, status and priority in the existing Tasks shared sheet. Relationship edits, expanded time accounting and rich workflow parity remain open. [Typed editing QA](qa/spark-foundation/EDITABLE-TASKS-C4.md)

**C3 identity and recovery:** The compact publisher persists distinct source and cloud attempt IDs through staging and recovery. It verifies the original archive and the server-confirmed cursor before resuming. Compact writes stay disabled in the normal app and checked-in Rules. [Identity and recovery QA](qa/spark-foundation/COMPACT-IDENTITY-RECOVERY-C3.md)

**A0–A2 approved:** The verified implementation is on `origin/work` at `60da155`. Protocol-3 activation remains gated. C4’s initial editable task scope is documented for review. [Checkpoint closure and C4 scope](qa/spark-foundation/PUBLICATION-CLOSURE-A0-A2.md)

**Latest committed checkpoint:** C3 atomic publication chunks on the typed snapshot foundation. The shared screens use the existing Spark journal and paged editor. MOCTEST now measures the shared-session workflow and listener lifecycle. C3 can create, resume, verify, export and abort a private staged archive. A bounded typed profile publishes and reopens lossless project snapshots. Compact manifests, publication above 100 records, full archive projection and shared editing remain open. [Chunk publication QA](qa/spark-foundation/CHUNK-PUBLICATION-CHECKPOINT.md) · [Publication QA](qa/spark-foundation/TYPED-PUBLICATION-CHECKPOINT.md) · [C2 QA](qa/spark-foundation/SHARED-SCREENS-CHECKPOINT.md) · [C3 staging QA](qa/spark-foundation/MIGRATION-STAGING-CHECKPOINT.md)

1. Complete C2 device acceptance and compare it with the automated MOCTEST shared-session baseline.
2. Expand the typed publication profile with independently validated record families. Preserve the original local source and reject any unsupported data before upload.
3. Complete C4/C5 rich task and time workflows, then C6 Canvas and C7 governance. Keep legacy callers until each workflow passes parity.
4. Complete C8 device/security/cost gates, then C9 legacy retirement. Commit verified work checkpoints only when authorized. No live changes without approval.

**Scale objective:** 100,000 active users distributed across many projects in one database, not one hot project. Test independent project traffic, per-record contention, scoped listeners, reconnect bursts and p95/p99 latency separately from quota models. Local tests cannot certify production throughput; Spark quotas remain a separate hard constraint. Cloud Functions are not required for Firestore partitioning and do not remove its limits.

## Official references

- https://firebase.google.com/docs/firestore/quotas
- https://firebase.google.com/docs/firestore/pricing
- https://firebase.google.com/docs/firestore/storage-size
- https://firebase.google.com/docs/firestore/best-practices
- https://firebase.google.com/docs/firestore/manage-data/transactions
- https://firebase.google.com/docs/firestore/transaction-data-contention
- https://firebase.google.com/docs/firestore/security/rules-conditions
- https://firebase.google.com/docs/auth/limits
- https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- https://firebase.google.com/docs/functions/quotas
- https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024

Pricing/quotas may change. The roadmap is a proposed architecture and development plan, not device/production acceptance. Historical candidate reports and the separately executed Termux checkpoint are both recorded above. Live deployment and production performance remain outside this checkpoint.

## C10 F10–F11

Centered account screens, inset password controls and provider marks. Enabled the missing Play Integrity API in milvayo. See the C10 ledger for owner Web acceptance and remaining device gates. Firestore stays closed.

## C10 F12–F14

Account-scoped local workspaces, separate recovery copies and explicit provider linking extend the authenticated client. Supported shared records use the existing explicit project workflow and durable queue. Local projects remain private. The owner confirmed F10 registration and F11 design. Genuine attestation, provider linking, physical two-account isolation and controlled synchronization remain release gates. See the C10 ledger before enabling any cohort.

### C10 F15–F16 · Open

Owner accepted the authentication design, Android email and Google login, password recovery, account switching isolation on both platforms, offline local editing and Android cache/force-stop retention. Clearing app data erased local work. No cross-device delivery of local tasks or workspace occurred under containment. Both App Check registrations confirmed. Genuine attestation, live authorized task delivery, reconnect and clean restoration remain open. See C10-LEDGER.md for observed results and test boundaries.

The shared task editor can resume eligible unsent task operations on a verified page. Ordinary workspace editors remain local. Account-owned cloud workspaces still require an explicit opt-in binding and scoped discovery as detailed in LIVE-ACCEPTANCE-C10.md. Apple deferred by owner until configured. No application version change.

### C10 · Account-owned workspace pilot · open

Workspaces now separates My cloud workspace from Device only. The controlled profile binds one private project to the owner UID and restores the selected mode locally. Clean devices opt in through the picker. Supported task creation and title/priority changes reuse the existing journal and page listener. The separate editable publication is for collaboration. The pilot does not mirror local workspace archives, arbitrary project groups, Canvas or governance. Do not treat this as acceptance of full workspace parity. Genuine cross-device delivery, offline replay, clean recovery, isolation, conflict handling, access denial and genuine attestation still gate C10. See C10-LEDGER.md. Keep 0.8.10.
