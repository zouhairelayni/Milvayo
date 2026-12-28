# C5 linked-record lifecycle development evidence

C4 was closed in e01bb0135884939f0aabe428e7ac17a47c85a976 and verified at origin/work. The reviewed C4 ZIP matched its published SHA-256. All 28 staged paths matched its files byte for byte. Both source inventories matched all three raw C4 QA archives. Rules, indexes, the reverse patch and all 109 budgets matched saved evidence. The prior 89 and 70 budgets also matched their Git checkpoints. Three intentional Markdown hard breaks in the reviewed corrective specification were preserved.

## Initial partial checkpoint and workflow inventory

| Path | Current behavior | Remaining C5 work |
| --- | --- | --- |
| Spark projects and invitations | Root membership controls reads. Roles and invitation epoch control admission. | Owner-only lifecycle, invitation invalidation and archived access tests. |
| Protocol-1 tasks, notes and time entries | Task revisions govern edits. Child creates require task existence and role checks. | Parent and root pre/post generation checks, durable intent context and adversarial tests. |
| Editable typed tasks | Canonical projectRecords task documents carry the C4 edit revision. | Dedicated lifecycle mutation, verified export metadata, journal and restore listener barrier. |
| Immutable and compact publication | Staging and publication states are separate. Compact writes are restricted to the dedicated emulator. | Verify compatibility after any editable export format change. |
| Local task recovery | The workspace store invokes deleteTaskWithLinks with local snapshots. Legacy shared recovery uses its server transport. | Preserve the local and legacy behavior. |
| Canvas | The local library and store manage archived boards and workspace snapshots. Legacy Canvas calls use v4Writes. | Verify local endpoint behavior. An authoritative Spark Canvas write transport is outside C5. |

The lifecycle model validates bounded epochs and revisions, plans exact transition replay and returns review when a receipt is superseded. Linked intents can retain captured epochs across deletion and restore. Reference resolution distinguishes active, archived, inaccessible, missing and unloaded records.

Twenty-eight focused tests passed, including six lifecycle tests, a real scoped outbox restart with an SDK double, and existing review and pilot regressions. The existing task patch planner rejects archived tasks and outdated task epochs it can observe. The typed transport projection retains lifecycle metadata when present. Rules, indexes and the original 109 budget definitions are unchanged. Two offline budgets cover cached enqueue and reference projection at zero SDK reads, writes and deletes. At that checkpoint the model awaited shared integration. Lifecycle SDK costs, atomic child-write denial, journal restart, archived screens, and editable export remain unverified. Interactive device acceptance was not run.

To reverse the uncommitted slice, preserve its diff and remove only the new specification, lifecycle module, tests and C5 QA record and reverse the task model, task session, typed projection, cost definitions and scenarios, fingerprint inventory, roadmap and changelog edits. The slice creates no persisted lifecycle marker or changed journal format.

## Build and local evidence

- Expo dependency check passed with network available. Changed JS, JSX and CJS parsed successfully.
- Final production-mode Metro bundles passed for Web (4,673,355 bytes) and Android (5,082,187 bytes).
- A native Termux headless Chromium session skipped guest onboarding and opened Tasks. Shared C5 screen interaction and interactive device acceptance were Not run.
- Git diff checks, a changed-source credential scan and rollback ancestry checks passed.
- Base commit e01bb0135884939f0aabe428e7ac17a47c85a976, Node v24.24.0.
- Rules SHA-256 20aa6e3240510f69a34536b1187c4de3a64a695d72ead52ee9ca5c4331d4fc1a.
- Index SHA-256 133cd492fcd51be2d323be89d24c7e53a8ecf66e763ffad0c0f7cd72c11d09a1.

## Raw runner evidence

The full MTEST invocation started before the final two lifecycle tests were added. It passed 1,447 app tests, 542 legacy emulator tests and 13 Spark emulator tests. The final-source app rerun passed 1,449. App skips were 26, legacy skips 10 and Spark skips zero. All suites had zero failures. The two emulator phases ran after source changes were complete.

- Full MTEST archive: qa-evidence/functional/2026-12-28T13-21-30-174Z-15451-9e737d.zip
- Final-source app archive: qa-evidence/functional/2026-12-28T13-28-24-818Z-22058-7fbe50.zip
- Offline MOCTEST archive: qa-evidence/operation-cost/2026-12-28T13-33-26-554Z-26223-8afa49.zip
- Source fingerprint: 84915d950e1f622c067f543992b61dbf6a292acf2b49e3c6bac16d514424d261
- Expanded fingerprint: 77f6cf80b6b041c035561aac823cb1b5e3a4c52388e2e2ae95d8076b8db07eb6

Offline MOCTEST passed 190 samples. Cached enqueue and local reference projection each used zero SDK reads, writes, deletes, transactions and listener starts. Their p95 times were 1.168 ms and 0.491 ms, respectively, in the offline SDK double. These measurements provide no Firestore billing or network evidence for C5 transitions.

Emulator MOCTEST passed 794 emulator samples and repeated all 190 offline samples across 111 budgets. The original 109 definitions matched the C4 commit field for field. Raw evidence is in qa-evidence/operation-cost/2026-12-28T13-33-27-271Z-26234-4a356b.zip. All four final runner archives passed ZIP integrity, fingerprint recalculation and expanded source inventory checks.

The reversible uncommitted diff, source inventories, quality logs and build hashes are in qa-evidence/functional/C5-lifecycle-partial-local.zip. The reverse patch is relative to the complete uncommitted slice. Both directions were checked on a disposable reconstruction. The partial checkpoint left C5 Security Rules, archive and restore transactions, root and child fences, archived screens and versioned lifecycle exports open. The C4 export verifier expects the C4 typed record shape, so a lifecycle marker must not be written until there is a compatible versioned export path.

## Shared Tasks before-audit

Spacing uses the existing row and panel gaps. Color uses the existing neutral surfaces and button variants. Icons need no additions. Copy needs explicit Archive, Restore and archived-history labels. Typography uses the existing task titles and muted metadata. Layout keeps archive controls next to the authoritative row. Details require confirmed revisions and queued review state. Visuals remain the task and history content. Motion remains the existing controls.

- Product — Work management with recoverable shared records.
- Character — Calm, exact, dependable.
- World — The existing Milvayo technical workspace.
- Moments — Archived history and confirmed restore.
- Signature — The existing user-selected accent.

## Shared implementation

The archive and restore actions use the existing account-scoped outbox and one transaction on the target document. Task transitions are owner or manager operations. Project transitions are owner operations. A transition advances the existing authoritative revision and lifecycle epoch, retains history and returns an exact receipt while that receipt is still provable. No children are removed or rewritten. Protocol-1 project transitions also advance the invitation epoch. An immutable published snapshot and a staged import cannot receive an editable lifecycle marker.

Task writes carry the intended project generation and the edit receipt carries the task generation. Comment and time writes retain both generations, with exact historical replay compared before a new write. The Rules check root and parent before and after linked writes and reject a same-batch archive or restore with a child write. Notes keep their original body-redaction permission, and new removals retain a bounded actor and operation receipt. Existing epoch-zero clients can use the legacy write shape only against an untransitioned relevant record. Owner role administration remains available to revoke archived history access. Previously downloaded history is outside Firestore's revocation boundary.

An archived task remains visible in the existing page, and selecting it exposes permitted history. A restore acknowledgment keeps the task editor closed until that same listener reaches the confirmed revision. Root metadata comes from project discovery, a direct project open or explicit access refresh. There is no continuous project-root listener. A remote root transition can remain unknown to the current screen until refresh, but Rules still fence new writes. When a confirmed projection already proves a pending intent stale, the journal records review before SDK invocation. The original intent can be copied and a newly confirmed incarnation can be edited separately.

### Export and compatibility

An editable typed project with lifecycle history exports a versioned lifecycle envelope. It combines a canonical v1 backup, the original publication digest, task and project lifecycle receipts, and a checksum covering the entire payload. Export checks canonical records and the root generation surrounding the bounded record read. Immutable and untransitioned typed projects retain the existing export format. Verification returns the canonical backup and checked lifecycle metadata together. The normal publication flow rejects the envelope as an input so it cannot silently republish archived records as active or assign new history to an existing authoritative identity. Shared reimport of lifecycle envelopes is outside this checkpoint. Protocol-1 history remains readable through its task, note and time pages. Rate visibility and captured accounting are unchanged.

### Rules access accounting

A task transition or edit uses the same project document for ACL and before/after generation checks, at most two distinct pre/post document accesses before caching. A linked mutation checks the project and task in both states, at most four pre/post accesses. A time append additionally uses the existing rate document validation, up to two access expressions. A root transition uses the current and requested root already supplied by Rules. The emulator covers successful mutations and atomic failures within the documented Rules access limits. These counts describe rule-dependent accesses, separately from SDK instrumentation and any billed operations.

### Rollback and product boundaries

Keep the C4 commit, the earlier partial rollback bundle and this candidate's rollback pair. Before using an older client with already-transitioned data, preserve the typed export and unresolved journals. Keep lifecycle-aware Rules in place so epoch-zero writes remain fenced. A full source rollback with C4 Rules is safe only against a disposable or pre-C5 database without lifecycle state. Do not drop lifecycle metadata or restore older Rules against a database containing C5 history. Shared Canvas has no Spark write transport in this checkpoint. The reference resolver handles unavailable and archived endpoints without synthesizing edges, and local Canvas continues using the existing local recovery model. C6 and real-device acceptance remain separate gates.

The C4 client was also exercised with a persisted C5 transition on a disposable local journal. It rejected the unsupported operation without dispatching a write and retained the exact attempted intent. Reopening that journal under C5 recovered the intent.

## Frozen-source verification

The earlier focused Rules run found a directory payload regression for untransitioned collaborators. The directory now preserves the old payload for those members and supplies the revision where the owner needs it. After the focused Rules suite passed, export timestamps were changed to retain exact Firestore seconds and nanoseconds, and the full gates were restarted. The first interrupted run is not final evidence.

- Focused session, model and screen checks passed 40 tests, including single-listener restoration, a stale edit after scoped restart, and uncertain transition recovery when journal acknowledgment persistence fails.
- Expo dependency alignment, JS and JSX syntax, Web and Android bundles (4,683,640 and 5,092,408 bytes) and headless Chromium guest navigation passed on the final source.
- Interactive Expo Go, Fast Refresh, real provider consent, two-device collaboration, file download handling, signed Android, production and App Check attestation were Not run.
- The headless shared-screen harness ran. The browser smoke test exercised guest mode.

A task transition combined with a linked write has at most eight distinct pre/post access expressions even when rate lookup is needed. The root transition itself uses no dependent document path, so a root transition with a time append has at most six. The Rules deny both atomic combinations independently of device cache state.

The complete MTEST run passed 1,451 app, 543 legacy emulator and 14 Spark emulator tests with zero failures. App and legacy skips were 27 and 11, including the dedicated Spark-only fixture, which ran in the Spark phase. The Spark suite exercised lifecycle writes, permission denial, atomic child denial, stale journal review, historical time retention, expired invitation epochs, typed export checksum validation and nanosecond preservation.

- MTEST archive: qa-evidence/functional/2026-12-28T15-43-22-845Z-17830-8f42ea.zip
- Offline MOCTEST archive: qa-evidence/operation-cost/2026-12-28T15-57-54-606Z-32030-8eed62.zip
- Source fingerprint: 007cbb98184092564bd9568547b03d2d6df7b4feb26b106dbd61a90609f9d978
- Expanded source fingerprint: 8c1cf57af04590ec62585f7765cf3dd17bc7bca1a0bdaa969c1701d59103fd45
- Rules SHA-256: 01ef384588811f6cf3bd1a787a66344f8afe3a226cf64bd8f18d9df1f3dd42d7
- Index SHA-256: 133cd492fcd51be2d323be89d24c7e53a8ecf66e763ffad0c0f7cd72c11d09a1

Offline MOCTEST passed 190 samples. The focused real-emulator lifecycle cost run observed 1 read and 1 write for project and task transitions, including task fixtures with 1, 64 and 1,000 linked rows. Exact replay, cold readiness and archived page opening each used 1 read and zero writes. A known stale local intent used zero SDK operations. A stale linked mutation attempted a write with zero commits. The contention pair used 2 reads and 1 committed write in the focused run. No lifecycle fixture deleted a record.

Emulator MOCTEST passed 908 emulator samples plus the repeated 190 offline samples. All 126 budgets passed, including the unchanged 111 prior definitions. The raw emulator operation rows matched the rows in the archived sample file. Each raw runner ZIP passed its integrity check, source inventory comparison and fingerprint check.

- Emulator MOCTEST archive: qa-evidence/operation-cost/2026-12-28T15-57-55-258Z-32045-12ea87.zip
- MTEST archive SHA-256: 2ed036c8edb26542bc6c431f29bc3fe4a906cfa20f0f01bc4d6da4a8e8e1aa44
- Offline MOCTEST archive SHA-256: 44a45981272a8e2777d51452cbb2050643e611439b3145eee8f4a6bea6cdfeec
- Emulator MOCTEST archive SHA-256: 287aef123e2ffb9458ea60f92422cf42ef01838f9b1a01de2472843ee6f502b8
- Review bundle with verified forward and reverse patches: qa-evidence/functional/C5-lifecycle-local.zip

The isolated transition paths started no listeners and retried no transactions. The contention fixture issued two transaction attempts and two write attempts for one committed write. The denied linked write issued one attempt and committed zero. Existing listener budgets continued to pass. The measurements below report SDK activity and application JSON sizes.

| Emulator scenario | Samples | Reads / commits / deletes | SDK attempts / retries | JSON up / down bytes | Median / p95 / p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| task-archive-1 | 10 | 1 / 1 / 0 | 1 / 0 | 197 / 522 | 35.722 / 58.192 / 58.192 |
| task-restore-1 | 10 | 1 / 1 / 0 | 1 / 0 | 193 / 526 | 32.408 / 53.443 / 53.443 |
| cold-project | 1 | 1 / 0 / 0 | 0 / 0 | 0 / 173 | 15.056 / 15.056 / 15.056 |
| observed-stale | 1 | 0 / 0 / 0 | 0 / 0 | 0 / 0 | 0.149 / 0.149 / 0.149 |
| exact-replay | 10 | 1 / 0 / 0 | 1 / 0 | 0 / 522 | 24.064 / 39.453 / 39.453 |
| obsolete-transition | 10 | 1 / 0 / 0 | 1 / 0 | 0 / 522 | 11.559 / 18.870 / 18.870 |
| stale-linked-create | 10 | 1 / 0 / 0 | 1 / 0 | 126 / 0 | 35.477 / 59.833 / 59.833 |
| root-archive | 10 | 1 / 1 / 0 | 1 / 0 | 202 / 403 | 56.708 / 74.461 / 74.461 |
| root-restore | 10 | 1 / 1 / 0 | 1 / 0 | 198 / 407 | 55.364 / 154.487 / 154.487 |
| contention | 1 | 2 / 1 / 0 | 2 / 0 | 409 / 1044 | 102.678 / 102.678 / 102.678 |
| archived-comment-page | 1 | 1 / 0 / 0 | 0 / 0 | 0 / 176 | 63.423 / 63.423 / 63.423 |
| task-archive-64 | 10 | 1 / 1 / 0 | 1 / 0 | 197 / 523 | 61.675 / 73.692 / 73.692 |
| task-restore-64 | 10 | 1 / 1 / 0 | 1 / 0 | 193 / 527 | 58.936 / 74.376 / 74.376 |
| task-archive-1000 | 10 | 1 / 1 / 0 | 1 / 0 | 197 / 525 | 23.528 / 42.336 / 42.336 |
| task-restore-1000 | 10 | 1 / 1 / 0 | 1 / 0 | 193 / 529 | 22.037 / 50.186 / 50.186 |

The table records emulator latency and instrumented payload sizes. Actual network traffic, billed operations and live project performance were outside this run. A denied write can still use Rules-dependent reads. The candidate is uncommitted for independent review.

## Final correction before-audit

Spacing stays with the existing rows and review panel. Color and icons keep the current controls. Copy needs an explicit archived label and a clear way to keep or discard stale drafts. Typography and layout keep the existing forms. Details require a verified project projection and immutable original form generations. Visuals and motion require no change.

- Product — Recoverable project work and history.
- Character — Calm, exact, dependable.
- World — The existing Milvayo technical workspace.
- Moments — Project reopening and explicit draft review.
- Signature — The existing user-selected accent.

## 2026-12-28 final corrections

The reviewed source ZIP and all 24 dirty paths matched the working candidate. Both pre-correction fingerprints, Rules and index hashes and the 126-budget baseline SHA matched the acceptance specification. C4 remained at e01bb0135884939f0aabe428e7ac17a47c85a976 on work and origin/work. The reviewed forward and reverse patches and prior QA bundle remain available.

The directory, cached and direct opens, project creation and invitation acceptance now feed the verified project record into the same scoped projection. A root receipt updates only its matching cached row. It uses the acknowledged epoch and revision. A delayed earlier epoch cannot replace the current projection. Failed refresh or ambiguous root acknowledgment blocks ordinary actions until access is known. Protocol-1 membership administration invalidates the archive revision until explicit refresh. Directory selection has no extra root read.

Task and linked-entry drafts keep their original project and task epochs and task field bases. Refresh preserves dirty values and blocks sending across a generation or permission change. The user can copy, discard or retain the original operation for review. The scoped journal appends it in review without dispatching any earlier queue entry. A failed save leaves the form intact. The existing page listener remains the only task confirmation source, and Rules remain unchanged.

The expanded emulator case covers typed task and root lifecycle receipts, roles, forged markers, active-parent fences, immutable snapshots, Unicode edits after restore, archived export provenance, exact timestamp fields, malformed metadata with a recalculated checksum, root changes and membership revocation during export. The lifecycle envelope checksum provides integrity checking. Normal shared publishing continues to reject that envelope.

Fifteen budgets were appended. The 126 prior definitions matched field for field. Protocol-1 lifecycle cost scenarios retain their previous measurement boundaries. New isolated typed transition cases instrument the actual SDK transactions. Export reads count returned records plus both root reads. Offline directory handoff measures local metadata processing only, separately from discovering projects and opening the existing task listener.

### Rollback boundary

Retain the earlier C5 and C4 bundles. The cumulative correction patch is relative to C4; the incremental patch is relative to the exact reviewed C5 candidate. Preserve scoped drafts, exports and lifecycle-aware Rules if any database has lifecycle history. A source rollback does not remove existing markers or authorize old-generation cloud writes.

The Bundled Unslop review follows Damir Sokolovsky's CC BY 4.0 guidance and retains the existing UI language. The shared-screen harness and focused journal and pilot coverage passed 57 tests without skips. The headless Chromium guest flow opened Tasks. Expo dependency alignment, JavaScript and JSX syntax, and production-mode Metro bundles passed for Web (4,689,056 bytes) and Android (5,097,769 bytes).

- Frozen source fingerprint: 43f10f031fbb3e7249b3c970f6a51e2fe25c1ae94f8e9b681d946974a2d22582
- Expanded fingerprint: a05bf781b1a697ccf6423aa5da7bc60763b663542084e2c9b0ed77def963a1d4
- Rules SHA-256: 01ef384588811f6cf3bd1a787a66344f8afe3a226cf64bd8f18d9df1f3dd42d7
- Index SHA-256: 133cd492fcd51be2d323be89d24c7e53a8ecf66e763ffad0c0f7cd72c11d09a1
- Corrected baseline SHA-256: f1020f9bc7ea7b8580905256d953c6cc70060607d7b162ea917d2efc30303086
- Node v24.24.0 and Milvayo 0.8.10. The 126, 111, 109, 95, 89 and 70 budget sets each matched their respective saved definitions.

Interactive Expo Go, Fast Refresh, two-device sharing, real email and provider consent, Android signing, file download handling and App Check attestation were Not run. The candidate remains uncommitted for independent review.

The full frozen-source MTEST passed 1,468 app, 544 legacy emulator and 14 Spark emulator tests, with zero failures. App, legacy and Spark skips were 27, 11 and 0. The dedicated Spark checks ran in the Spark phase. Offline MOCTEST passed 220 samples, including the three new zero-SDK-operation paths.

- Full MTEST archive: qa-evidence/functional/2026-12-28T16-39-22-353Z-18792-b54878.zip
- Offline MOCTEST archive: qa-evidence/operation-cost/2026-12-28T16-48-49-941Z-24828-56798c.zip

Emulator MOCTEST passed 1,001 emulator samples plus the repeated 220 offline samples. All 141 budgets passed. The 126 earlier definitions are unchanged. Typed archive and restore reached the proposed one-read, one-write ceilings. Exact replay used one read and zero writes. Known stale draft retention used zero SDK operations. Lifecycle exports used one bounded record query and two root reads, with no writes, transactions or listeners. None of the new cases deleted records.

- Emulator MOCTEST archive: qa-evidence/operation-cost/2026-12-28T16-48-50-736Z-24838-8de002.zip
- Full MTEST archive SHA-256: 5294262ebc999df00025f8b1d4692a9f6b2a55cbe8a77f4290ed72b1f305f476
- Offline MOCTEST archive SHA-256: 04796c8326dc599218d4ad1e00a5a3c3edb741b754dfba92dede950749f7ddd2
- Emulator MOCTEST archive SHA-256: 67b56958866084e55cab4a58f041698efc78964eea46ece3dd03d6b164a4e73e
- Verified cumulative and incremental rollback bundle: qa-evidence/functional/C5-final-corrections-local.zip

The three raw archives passed integrity and source inventory checks against the same frozen source. The emulator log rows matched the raw sample JSON. The following rows report maximum SDK activity and application JSON sizes. They do not measure Firestore billing, actual wire bytes or production latency. Rules-dependent accesses follow the unchanged lifecycle Rules.

| Added scenario | Samples | SDK reads / commits / deletes | Transaction / write attempts | JSON up / down bytes | Median / p95 / p99 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| offline-sdk-double:lifecycle-directory-open-metadata | 10 | 0 / 0 / 0 | 0 / 0 | 0 / 0 | 0.021 / 0.233 / 0.233 |
| offline-sdk-double:lifecycle-stale-draft-review | 10 | 0 / 0 / 0 | 0 / 0 | 0 / 0 | 0.143 / 4.281 / 4.281 |
| offline-sdk-double:lifecycle-envelope-verify | 10 | 0 / 0 / 0 | 0 / 0 | 0 / 0 | 4.380 / 11.069 / 11.069 |
| emulator:lifecycle-export-18 | 1 | 20 / 0 / 0 | 0 / 0 | 0 / 7508 | 177.065 / 177.065 / 177.065 |
| emulator:lifecycle-export-64 | 1 | 66 / 0 / 0 | 0 / 0 | 0 / 25126 | 271.001 / 271.001 / 271.001 |
| emulator:lifecycle-export-100 | 1 | 102 / 0 / 0 | 0 / 0 | 0 / 38918 | 411.711 / 411.711 / 411.711 |
| emulator:lifecycle-typed-task-archive | 10 | 1 / 1 / 0 | 1 / 1 | 196 / 349 | 54.655 / 64.136 / 64.136 |
| emulator:lifecycle-typed-task-restore | 10 | 1 / 1 / 0 | 1 / 1 | 192 / 590 | 54.189 / 63.653 / 63.653 |
| emulator:lifecycle-typed-task-replay | 10 | 1 / 0 / 0 | 1 / 0 | 0 / 586 | 37.095 / 131.071 / 131.071 |
| emulator:lifecycle-typed-obsolete-transition | 10 | 1 / 0 / 0 | 1 / 0 | 0 / 586 | 17.231 / 25.514 / 25.514 |
| emulator:lifecycle-typed-root-archive | 10 | 1 / 1 / 0 | 1 / 1 | 179 / 362 | 60.356 / 73.154 / 73.154 |
| emulator:lifecycle-typed-root-restore | 10 | 1 / 1 / 0 | 1 / 1 | 175 / 586 | 50.086 / 73.685 / 73.685 |
| emulator:lifecycle-typed-root-replay | 10 | 1 / 0 / 0 | 1 / 0 | 0 / 582 | 37.429 / 50.099 / 50.099 |
| emulator:lifecycle-typed-observed-stale-draft | 10 | 0 / 0 / 0 | 0 / 0 | 0 / 0 | 1.314 / 4.290 / 4.290 |
| emulator:lifecycle-export-4 | 10 | 6 / 0 / 0 | 0 / 0 | 0 / 2433 | 141.863 / 174.134 / 174.134 |

## Dismissal correction before-audit

Use the existing footer spacing, neutral text color and controls. Add no icons. Name the existing save, copy and discard choices in the feedback. Keep the current text scale, sheet layout, focusable controls, task visuals and sheet motion.

- Product — Recoverable shared work.
- Character — Calm, exact and dependable.
- World — The existing Milvayo workspace.
- Moment — Leaving a sheet with an unsaved stale draft.
- Signature — The existing user-selected accent.

Review standard: Unslop by Damir Sokolovsky, CC BY 4.0.

## Final dismissal correction

The shared sheet routes Done and its existing close callback through the mounted editor's account-scoped guard. A stale draft stays in the same editor until the user explicitly discards it or the existing journal durably retains it. The guard also stays active during that save. Copying keeps the draft. Account replacement and authorization loss clear the old registration and close the previous scope through the existing session cleanup.

The regression harness exercised the real launcher, editor, Sheet handlers and scoped outbox. It covered repeated Done, header, backdrop, swipe, modal, accessibility escape and back-layer dismissal, plus stale task, new-task, comment and time drafts. The back dispatcher consumed guarded dismissals before root navigation. Persistence failure retained the draft, and persistence success preserved the original task base, actor and epochs in review. Account replacement released the previous listener. Seventy-four focused screen, lifecycle, journal and back-navigation tests passed with zero failures or skips.

The guard adds no SDK operations and starts no listener. The harness compared SDK counters before and after repeated dismissal, optional copy, and explicit retention. Only the existing local outbox save was permitted. All 141 budget definitions remain byte-identical. The existing zero-operation stale-draft review scenario covers the local retention route.

### Final frozen-source verification

- MTEST passed 1,474 app, 544 legacy emulator and 14 Spark emulator tests with zero failures. App, legacy and Spark skips were 27, 11 and 0.
- MOCTEST passed 220 offline and 1,001 emulator samples across all 141 existing budgets. The stale-draft retention scenario again recorded zero reads, writes, deletes, transactions and listener starts. Its p95 on the offline SDK double was 4.098 ms in the combined run.
- Expo dependency alignment, changed JS and JSX parsing, Web and Android production Metro bundles (4,689,664 and 5,098,360 bytes), headless Chromium guest navigation and the shared-screen harness passed. Interactive device acceptance was Not run.
- Source fingerprint: f13766d0e6c4b5116531ad818d62140a2bb43855b3ee0c5456dc9b1c9cfdc083
- Expanded fingerprint: f02efa83c22c1ec4ecb4c9b21687634ad2dabc776ac7dfd2cefef6fc2d1cf743
- Rules SHA-256: 01ef384588811f6cf3bd1a787a66344f8afe3a226cf64bd8f18d9df1f3dd42d7
- Index SHA-256: 133cd492fcd51be2d323be89d24c7e53a8ecf66e763ffad0c0f7cd72c11d09a1
- Budget baseline SHA-256: f1020f9bc7ea7b8580905256d953c6cc70060607d7b162ea917d2efc30303086

The following archives passed ZIP integrity, source inventory and fingerprint verification. The archived emulator log matched the raw samples.

- MTEST archive: qa-evidence/functional/2026-12-28T17-34-40-060Z-6239-655d13.zip, SHA-256 29a14e3d9995070a54e8ff908040cc57817eb3ddf2fb90dd58bfdffb5c962c2b
- Offline MOCTEST archive: qa-evidence/operation-cost/2026-12-28T17-44-32-161Z-17186-f68a27.zip, SHA-256 d9509c6d0c17e62c400701755c7db0743200f1e9ba016b99d59f5c325653d8b2
- Emulator MOCTEST archive: qa-evidence/operation-cost/2026-12-28T17-44-33-317Z-17200-f76d5b.zip, SHA-256 58f6fc70a3a1069bbfdb85f086a953db75af8c01fea33cc8048cbd01434e2d95

The cumulative patch is relative to C4. The incremental dismissal patch is relative to the reviewed F01/F02 working candidate. Both forward and reverse pairs reproduced the expected files byte for byte in scratch. They are preserved in qa-evidence/functional/C5-dismissal-local.zip alongside the earlier C5 rollback bundle. The existing Rules and data rollback contract still applies. C5 remains uncommitted and unstaged on work for independent review.
