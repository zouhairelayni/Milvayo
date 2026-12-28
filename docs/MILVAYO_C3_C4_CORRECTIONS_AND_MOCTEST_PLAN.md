# Milvayo — C3/C4 corrective implementation and MOCTEST completion
**Date:** 27 December 2026  
**Audience:** Codex implementation agent (Sol 6.2, low effort). This is an execution specification, not a request to redesign the architecture.  
**Starting point:** branch `work`, committed C3 `bd3f1fa0ccf246517e5a33419d59f67f6881dff0`, A0–A2 checkpoint `60da155`, with the existing C4 implementation uncommitted.  
**Scope:** finish the three independently identified corrections and the associated functional/security/cost coverage. Leave the result uncommitted for owner review. Do not start C5.

## 1. Execute in order; preserve the existing work

1. Read `AGENTS.md`, this document, `docs/MILVAYO_892c191_SOURCE_AUDIT_AND_CODEX_PLAN.md`, the current roadmap, `docs/qa/spark-foundation/COMPACT-IDENTITY-RECOVERY-C3.md`, `EDITABLE-TASKS-C4.md`, and the applicable publication/cost QA. Read the bundled Unslop skill before changing the Tasks sheet; preserve its existing design and follow the before-audit requirement. Do not redesign screens.
2. Inspect `git status --short`, `git branch --show-current`, `git rev-parse HEAD`, `git diff --stat`, and `git diff --check`. The expected state is an intentionally dirty C4 working tree on work. **Do not reset, stash, discard or overwrite it.** If the checkout has advanced since this specification, inspect and adapt to the newer source while preserving all newer verified work.
3. Save the current C4 implementation diff and the exact **95-key** MOCTEST budget file to a private scratch/evidence location outside tracked implementation files. Keep all prior QA archives and implementation reverse patches. Record the starting source inventory and fingerprints using the existing QA runner. Do not require a new Git commit for a rollback checkpoint. The already approved commits remain in history.
4. Implement phase A (canonical edit validation), then B (editor acknowledgement and confirmed base), then C (remote-only compact recovery). Add focused tests within each phase. Failure means fix or explicitly document a blocker; do not weaken validation to get green tests.
5. Phase D expands cost coverage using the existing meter and fixtures. Phase E completes the full frozen-source evidence, rollback verification and handoff.

### Baseline evidence and ownership

The reviewed ZIP is `Milvayo_SOURCE_20261227_164318_912705.zip`. Its 2,079 manifest entries and both fingerprints were independently regenerated; prior A2 and current C4 budget objects were independently compared (all 89 prior objects identical). The current candidate defines 95 budgets. Independent focused tests: 16 passed; inspected CJS syntax passed. The raw C4 MTEST/MOCTEST archives were not in the source ZIP, so the full numbers below are **reported by Codex, not independently rerun**:

- MTEST: 1,432 app, 530 legacy emulator, 13 Spark emulator passes; zero failures. Counts are per suite, not unique tests. App/legacy expected emulator-only skips: 26/10; Spark skips: zero.
- MOCTEST: 170 offline, 672 emulator samples across 95 budgets. All earlier 89 budgets (including the original 70) reported unchanged.
- Original fingerprint: `e9c14f66a67975f5ce87a69f4edaec3e917e22318a8ed7285c2f88308b392825`.
- Expanded fingerprint: `a70a497ab7f9dc89545de4c21253c918b0f443cd5904a650352e2e2986f079f7`.
- Rules SHA-256: `c1d08b9864c025556b28c10fc6d43a2cc7ca09bca9de52f3234e530257facb1b`; index SHA-256: `133cd492fcd51be2d323be89d24c7e53a8ecf66e763ffad0c0f7cd72c11d09a1`.
- Current functional evidence: `qa-evidence/functional/2026-12-27T16-14-04-506Z-23046-f4c362.zip`.
- Current cost evidence: `qa-evidence/operation-cost/2026-12-27T16-13-09-871Z-22211-56bb73.zip` and `2026-12-27T16-27-25-444Z-5075-57c97e.zip`.

New fingerprints will change after edits. Do not try to force them to equal the old fingerprint.

### Non-negotiable architecture and safety

- Retain local-first AsyncStorage, existing account-scoped outbox, exact immutable attempted intent, writer lease, transaction, field-base comparison and explicit conflict review. **One authoritative typed task record**, `sparkProjects/{pid}/projectRecords/task-{tid}`. No duplicate collection, no shadow task, no receipt document, no root-wide counter/revision for edits, no polling, no extra listeners, no sync engine or parallel journal.
- Preserve protocol 1 existing task/time/notes/invitation workflows and all protocol-2 immutable snapshot semantics. C4 is an opt-in protocol-2 `editVersion: 1` pilot for the four fields only; do not expand into task creation, linked deletion, scheduling, governance, Canvas or time accounting.
- Protocol 3 remains disabled in checked-in Rules (`compactWritesEnabled() { return false; }`) and normal app client; only dedicated demo emulator helper may enable it in memory. No live Firebase queries/writes/deployment, no billing, App Check enforcement or paid features, Functions, TTL, Storage, Cloud Run, RTDB mirror or new packages.
- Preserve all original archives, verified stages and tombstones. Do not clear account or device data to fix recovery. Existing code/Rules limitations discussed below are not authorization to rewrite historical documents.
- Respect occupied ports and current terminal sessions. Work on Termux; no desktop-only dependency or requirement. Run demo emulators only using existing scripts.

## 2. Phase A — C4-01: canonical integrity of accepted typed edits

### Problem and exact invariant

In `spark.firestore.rules`, `typedTaskEdit()` uses general `validTitle()`, which only checks nonempty string and length <=240. The canonical publication validator's `text(..., required=true)` in `src/cloud/spark/publicationModel.cjs` additionally rejects whitespace-only strings with `trim()`, invalid surrogate strings and lengths beyond the JS bound. `src/cloud/spark/model.cjs` checks nonblank titles but currently does not apply the surrogate check to typed titles. A contributor bypassing UI may submit otherwise valid mutation metadata with a whitespace-only title; Rules appear to accept it but export fails. This is a static finding; reproduce with actual emulator before patch, not a claimed production incident.

**Invariant:** any accepted four-field edit of a previously canonical, valid editable copy remains representable by the same canonical typed codec; the updated task remains exportable with no loss, normalizing or replacing any user text. Existing importer-attested provenance limits are distinct: Rules do not certify arbitrary original archives, and do not need new cross-record reads here.

### A1. Add tightly scoped matching validation, not a new schema

Files: `src/cloud/spark/model.cjs`, `src/cloud/spark/publicationModel.cjs` only if needed, `spark.firestore.rules`, `tests/cloud/spark-editable-tasks.emulator.test.cjs`, appropriate existing local model tests.

- Keep the current canonical title and description contract: title string 1–240 JS UTF-16 code units, at least one non-ECMAScript-whitespace character; description string 0–12,000 JS UTF-16 units; no unpaired surrogates; valid UTF-8 byte bound (existing canonical check max*4). Preserve actual text including valid leading/trailing spaces, Arabic, accented characters, CJK, newline in description and supplementary characters (emoji). Do not ban non-ASCII, trim stored text, coerce values or silently truncate in the sync adapter. The UI may continue its existing title trim on intentional form save. Status exactly Backlog / In progress / Validation / Done; priority exactly Low / Medium / High / Critical.
- Reuse the existing pure validators. In `validPatch(patch, typed)`, apply the same nonblank and well-formed Unicode rules to the typed title and description as canonical preflight (e.g. extract a tiny shared text predicate in existing `model.cjs` and import it in `publicationModel.cjs` only when useful). Preserve legacy protocol-1 validation and historical protocol-2 decoding. Do not add a general validation service or new library.
- Add typed-specific Rules helpers instead of globally tightening `validTitle` for protocol 1 and legacy snapshots. Keep all existing `typedTaskEdit` authorization and revision checks. Use the new title/description guards in this function. Every changed field must satisfy the canonical contract; do not weaken allowed field diff, ID, historical/relational values, actor, base/patch map key equality, last revision increment, allowed roles or published-only gate.
- Match the JavaScript whitespace predicate explicitly. The ECMAScript trim set is U+0009–000D, U+0020, U+00A0, U+1680, U+2000–200A, U+2028, U+2029, U+202F, U+205F, U+3000, U+FEFF. Do not assume RE2 `\s` equals JS trim. A candidate RE2 full-string predicate (in regex notation, not a Rules string literal) is:
  ```text
  (?s).*[^\x{0009}-\x{000D}\x{0020}\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}].*
  ```
  Escape backslashes once more when embedding in a Rules string; compile and run the **real emulator**. If the installed Rules engine rejects this syntax, use an equivalent supported RE2 expression proven by the same vectors. Do not replace it with an ASCII-only nonblank test or silently leave gaps.
- **Length/Unicode parity:** determine actual Rules string size behavior with boundary tests; do not assume it equals JS UTF-16. If Rules accepts more supplementary code points than canonical JS will accept, use a small typed-only length helper: transform supplementary code points to two ASCII characters and each remaining non-ASCII code point to one ASCII character, then use ASCII `size()`. Candidate expression, subject to emulator verification of regex escapes and global replace semantics: `value.replace('[\\x{10000}-\\x{10FFFF}]', 'aa').replace('[^\\x{0000}-\\x{007F}]', 'a').size()`. Use the simpler existing bound if empirical tests prove parity, and avoid a helper if unnecessary. Invalid Unicode that cannot be represented by Firestore's SDK must be rejected by app validation before enqueue; test direct Rules inputs that are representable, and document encoding limitations instead of claiming the emulator stored an unpaired surrogate. Never relax canonical codec length to hide truncation.
- Keep Rules pure and inside the present document/ACL evaluation. No new `get()`, `exists()`, query, write, external validation or data repair service. Keep the existing edit index exemption. Evaluate expression limits with the longest permitted description on a multi-field edit.

### A2. Emulator regression matrix (direct hostile clients, not only helper calls)

Extend the existing typed test using a fresh editable copy, real authenticated owner/contributor/manager/viewer and unverified/outsider contexts as necessary. Construct a legitimate next mutation envelope with current revision, legitimate actor, correct before and patch maps, correct field diff; vary only the property under test. Use `assertFails` for invalid values and assert the entire record and root unchanged after each denial. Positive cases must verify export.

| Case | Expected |
|---|---|
| ASCII spaces, tabs, newline, CR, NBSP, EM SPACE, BOM, and mixed whitespace-only titles | Denied; prior task still exportable |
| Nonblank Arabic, accented, CJK, emoji, mixed valid title and surrounding whitespace | Accepted exactly if within bound; round-trip equal |
| 240 ASCII title / 12000 ASCII description; one greater | Boundary accepted; oversized denied |
| 120 supplementary code points title / 6000 supplementary description; one greater; mixed BMP/supplementary at boundaries | JS UTF-16 contract accepted/rejected identically, with no truncation |
| Empty description / multiline description / valid zero-width non-trim code point | Accepted as defined by canonical codec |
| Empty title, non-string fields, bad status/priority, malformed maps or missing before keys | Denied |
| Unpaired surrogate input locally | Rejected before journal enqueue/SDK; no remote call |
| Wrong actor, revision, version, base values, historical field, task key, forbidden data field | Denied, preserve current assertions |
| Viewer/downgraded/revoked/unverified/outsider edit | Denied; no state change |
| Valid edit followed by independent certified archive export and restore/project reconstruction | Exact canonical values, original provenance digest unchanged |
| Immutable v2/v3 snapshot write and legacy v1 previous fixtures | Denied or accepted according to original semantics; no regression |

Test both ordinary and multi-field paths, with non-ASCII boundaries. Include a local validator test matrix and explicit `M.makeIntent` validation. Verify every accepted fixture (or a combined well-defined fixture after each final state) through actual `exportProject` and canonical backup verification. Do not confuse a new portable backup checksum with proof the original digest still matches edited data.

### A3. Acceptance

Cost remains exactly the original narrow mutation budget: 1 SDK task read, 1 committed task write, no root write, no additional reads in validation. Invalid local data produces 0 remote calls. Denied hostile direct writes are measured separately, not billed as committed writes. If Rules/compiler or canonical parity remains unproven, stop rather than shipping an editable integrity hole. Existing noncanonical imports, if any, remain an explicit unsupported/corrupt source case; no destructive repair or live migration.

## 3. Phase B — C4-02: selected-task base and acknowledgement synchronization

### Problem and exact invariant

`src/screens/workspace/SparkCollaboration.js` receives new confirmed page rows through `listen(active, after)` → `setPage`, but stores the selected row in independent `task` state via `resetTask(row)`. A successful typed queue sync removes the journal overlay while `task` still has its old revision. The next edit uses `makeIntent(task,...)` with all four form fields, including a previously committed change. The local model reproduced a false overlap after title revision 1→2 then description edit.

**Invariant:** a fresh intent must be based on the exact confirmed record actually presented when the editor opened. A previously saved edit is never silently re-sent or used as a new base. Remote changes during a dirty edit are not silently merged into the form or used to bypass conflict review.

### B1. Minimal implementation (preferred close-and-reselect strategy)

Files: `src/screens/workspace/SparkCollaboration.js`, `src/cloud/spark/transport.cjs` only for typed acknowledgement metadata if needed, `tests/ui/spark-shared-work.test.cjs`, existing taskSync/transport tests.

1. Treat the selected `task` as an immutable **form base** captured at selection, not as the authoritative query row. Keep the existing page as the only confirmed working set. Do not replace the base via effects on every listener update; this can overwrite dirty input and convert concurrent changes into accidental last-writer-wins.
2. On typed Save, construct `M.makeIntent` from the captured base and exact desired fields. If null, no enqueue and no synchronization. Await existing durable `active.enqueue(intent)`. Only on successful local persistence close/reset the edit form (`resetTask()`); display the pending overlay via existing journal and pending indicator. On persistence error keep the form/draft and show the existing error, do not call SDK. Do not immediately flush typed edits (preserve zero-cloud local Save). A pending task may remain selectable for read-only display but no second editable form for that task while the unresolved first intent remains in the queue, including `review`. If using overlay for presentation, retain the explicit review panel and never treat attempted values as confirmed.
3. Close and reselect from a **confirmed** page after a sync acknowledgement. Race condition to handle: the listener may have delivered revision 2 before the flush promise resolves, or may deliver it afterward. Simply closing then reopening from the old page is insufficient.
   - Prefer exposing a tiny typed-only `confirmedRevision` in the existing transport result: on `write`, the transaction already computes `revision = current.revision + 1`; on exact `duplicate`, the transaction already reads `current.revision`. Return this metadata with `outcome` for typed only. No extra reads/writes, no persisted schema changes. Leave protocol-1 result shapes untouched. `openOutbox.flushOne()` already returns the result after durable queue removal; propagate it unchanged. Update exact typed result assertions and keep all legacy assertions.
   - Before flushing, capture the head intent ID, task ID and scope/session. Await `flushOne`. For `write` or `duplicate` matching the captured typed head, close the selected editor if it is the acknowledged task; record an ephemeral confirmation barrier (task ID → acknowledged revision) for that visible task. If the existing confirmed page already contains revision >= acknowledged revision, it is safe to select immediately. If it is older, temporarily disable editing for that row (show "Waiting for confirmed task" using existing text style), until the listener delivers authoritative revision >= barrier. A later revision is acceptable for a *new* selection, not for automatic rebase of a dirty form.
   - Use one small bounded map for the current page, or one barrier if sync UI serializes until confirmation; do not persist a new journal, start a timer, add polling, call getTask, or resubscribe just to learn the acknowledgement. Clear barriers when satisfied and on page/session/account change; a new authorized page must wait for its first non-cache/non-pending snapshot. Keep bounded page size and existing scope guard. If a task not on the current page is acknowledged, no additional read; when its page is later opened, the existing fresh listener provides the base. Guard asynchronous return against a closed/replaced session.
   - Handle both explicit queue Sync and the existing review reapply-and-flush call path with the same small flush helper. Review/error/uncertain outcomes must keep the original durable journal, not clear it or mark a barrier as acknowledged. Legacy queueAndSend remains unchanged.
4. When another member edits while a form is open, retain the captured base and unsaved typed fields. An optional minimal inline "Shared task changed; saving may need review" is enough if the confirmed revision differs. Only actual fields the user changed relative to the captured base become the intent (existing `makeIntent`). A disjoint remote change remains mergeable; an overlapping remote change goes to explicit review. If access ends, existing listener error handling closes the editor and preserves the account-scoped journal. Stale callbacks from previous sessions must not redisplay another account's data.
5. Keep existing one-page listener, no duplicate read or listen, manual Sync, role display, current conflict-review controls, private journal format and writer lease. A full offline cold-start working-set cache is explicitly outside this correction; do not add one.

### B2. Screen and model regression matrix

Use existing `tests/ui/spark-shared-work.test.cjs` harness with a captured listener callback that can deliver successive confirmed rows. Mock SDK/session responses only in this screen test; actual transport behaviour remains emulator-tested.

- Start at revision 1, save title only; verify local enqueue exactly once, no flush/reads, pending overlay and editor closed/read-only. Sync success revision 2; deliver confirmed row **before** acknowledgement in one fixture and **after** acknowledgement in another. Before a matching confirmed row arrives, editing is blocked; afterward reselect and change description only. Assert second intent uses baseRevision 2 and only description in before/desired. No false title overlap.
- Repeat with exact duplicate acknowledgement after lost response; confirm correct revision barrier, no duplicate write.
- Fresh form at revision 2, remote revision 3 changes priority while user edits title: retain base and local draft; make title-only intent; actual emulator merge succeeds. Remote changes same field: conflict review, original queued value retained, no automatic rebase.
- Failure to persist: no remote call, draft remains; no optimistic success. Uncertain flush: journal remains attempted, no acknowledgement barrier created. Permission denial/downgrade: exact intent retained as review. Explicit discard/reapply retains existing semantics, and reapply acknowledgement follows the same UI path.
- Account change, close, page change, listener error, or delayed callback: no foreign/stale page data or stale success indication. One active listener; all listeners are unsubscribed on close as before.
- Two queued tasks on one page: first acknowledgement does not clear or incorrectly unblock the other. A task in review remains noneditable until resolved. No-op changes do not enqueue.
- Existing guest and legacy Tasks, notes, time and invitations tests remain unchanged.

## 4. Phase C — C3-01: truly remote-only compact reattachment

### Problem and invariant

`openPublicationSession()` in `src/cloud/spark/publicationStage.cjs` currently chooses `options.projectId` whenever compact mode is supplied. The reinstall test's helper always supplies the original local project ID, even after clearing private storage. A phone with only the remote attempt ID and the original verified archive may have no project object or source ID supplied by the caller.

**Invariant:** an explicit compact reattachment derives the canonical source identity from the fresh, owner-authorized remote root, not a caller guess. Cloud ID and original ID remain distinct. The original archive and commitment must be verified against that root before the account-scoped binding or stage can be used.

### C1. Implementation in existing coordinator and client

Files: `src/cloud/spark/publicationStage.cjs`, `src/cloud/spark/client.js` if required to avoid the v2 fallback alias, `tests/cloud/spark-compact-publication.emulator.test.cjs`, existing stage tests.

- Preserve the `remoteId ? await api.recovery(remoteId) : options.recovery` structure and scope guards. On explicit compact remote reattach use exactly one fresh owner-authorized `api.recovery(remoteId)` read; do not fetch root in both coordinator and caller. An externally supplied object is not authority to skip verification. The existing protocol-2 UI path already obtains its owner recovery response in the same action; do not add another read to that legacy path.
- Before reading/writing the private binding, derive source ID from `recovery.sourceId` when `recovery.protocol === compactProfile`. Validate both IDs via existing ID/compact UUID rules, reject same source/cloud identity, reject a mismatching explicitly supplied source ID, reject a conflicting `remoteId` vs returned `projectId`. Validate state and protocol; only importing/published as defined by existing coordinator, no reattach of aborted/aborting as an append. Preserve current new-attempt semantics. No new identity generated for reattach. Check captured account scope before and after fresh remote read and throughout persistent writes.
- Prefer a tiny change inside `openPublicationSession`: after authoritative recovery, select `sourceProjectId = recovery.sourceId` for compact reattach, else original options.projectId for compact new/resume without remote, else v2 recovery.projectId or options.projectId. Pass that source ID to `preparePublicationStage`. When both explicit and authoritative source IDs are supplied, validate equality rather than overriding silently. Keep compact disabled if capability not supplied. If client wrapper ever supplies an ID in this path, pass actual local source ID only if present; do not fall back to remote cloud ID for compact (the current v2 fallback is valid for v2). Normal app still cannot create/append compact copies.
- Reuse existing `planPublication(archive,{compact:true})`, `planMigration(archive)`, `compactManifest(cloudId,plan)`, and scoped persisted binding. Verify archive checksum, source ID, typed migration digest, total, commitment, local stage identity and freshly read remote progress/cursor using `checkpoint`. Persist binding readiness only after local stage exportVerified. Check `recovery` identity before storage mutation. Missing/corrupt stage may be repaired only from the exact original archive; never from a partial cloud prefix. On any mismatch fail safely, release lease and retain previous binding/stage and remote data. Preserve protocol-2 legacy pointer alias and editable marker.
- Existing explicit `newAttempt` after confirmed aborted root stays as-is. An old attempt is not overwritten, resurrected or deleted; a fresh cloud ID requires explicit action. Independent cancellation and export by remote ID must continue to work even with no local binding, and under the disabled compact write flag. No new Firestore fields, collections, indexes or reads for this fix.

### C2. Required tests

Modify the reinstall case so it **omits** `projectId` (not just clears Map) and has only `remoteId`, account scope, exact original archive, stage operations and demo-only compact capability. Use a UUID generator that throws if invoked on recovery. Verify correct source ID, same cloud ID, same commitment, verified binding and accepted progress, completion and export with original project ID. Include these independent negative/edge tests:

- Remote-only recovery with exact archive, no local source project or private binding.
- Explicit source ID differs from root's sourceId, remote ID differs, wrong archive/source checksum, wrong owner, unverified/revoked account, malformed identity, protocol mismatch; no new binding overwrite or cloud mutation.
- Same account binding points at different cloud attempt: reject rather than replace; wrong archive preserves existing ready binding.
- Interrupted before reservation and after accepted chunk, lost reservation ack, same cloud ID on resume without generator, corrupt/missing stage repaired only using exact archive. Reuse existing process-death probe and disk-backed stage evidence if rerunning it.
- Scope change during remote inspection or storage operation, lease released; no cross-account storage write or remote mutation. Source-free abort and export still work with compact writes disabled; resume/new writes denied when disabled. Existing v2 editVersion and immutable snapshots still recover identically.
- Explicit new attempt after confirmed tombstone retains the original archive, old tombstone and separate original identity.

Cost: remote-only binding reattachment itself = one SDK root read, zero committed writes and deletes, zero listeners/queries; all stage reconstruction is local. A separate subsequent `progress()` check costs one transaction root read; do not count it as zero or hide it in setup. Do not combine with full publication unless explicitly labeling the end-to-end total.

## 5. Phase D — expand MOCTEST without increasing architectural cost

### D1. Keep existing meter and baseline intact

Use `scripts/moc-publication.cjs`, `scripts/moc-scenarios.cjs`, `scripts/moc-run.cjs`, `scripts/moc-baseline.json` and existing demo fixtures. Do not add a cost framework or alternative SDK wrapper in production. The meter counts SDK transaction callbacks, writes scheduled inside callbacks, committed writes only after successful transaction, returned query rows, empty queries, denied requests and listener callbacks. `retries` counts retries **inside** a single SDK transaction invocation, not the second explicit transaction invoked by transport after permission-denied. Record application retry/second invocation as separate sample metadata if useful, not as a fabricated SDK retry. It is not actual billed Firestore usage. JSON bytes are not wire bandwidth.

Preserve **all 95 prior budget objects field by field**, including all preceding 89 and original 70. Add new named budget objects only. Compare final JSON with the pre-edit saved 95-key copy, in addition to `git show bd3f1fa:scripts/moc-baseline.json` (89 objects) and `git show 892c191:scripts/moc-baseline.json` (70 objects), if commits available. Fail on missing or changed keys. Baseline's max-based comparator does not prove a path executed; add explicit scenario assertions for exact successful outcomes, fixture sizes and zero writes/conflict/no-op. Preserve existing sample counts and runner enforcement; don't remove tests or manually alter data to make measurements pass.

### D2. New cost scenario matrix

These ceilings are **proposed acceptance targets for the specified fixtures**, not newly measured results. Add the following keys under `emulator:` using existing budget fields (reads, writes, deletes, writeAttempts, transactionAttempts, retries, queryRequests, queryResultDocs, emptyQueries, listenerStarts, listenerStops, peakListeners, deniedRequests as relevant). Zero listeners/commits/queries means assert zero where specified. No blanket widening of old budgets.

| New scenario | SDK reads | Committed writes | Deletes | Other constraints |
|---|---:|---:|---:|---|
| typed-export-small (N=4 total rows) | 6 | 0 | 0 | 1 query, 4 rows, 0 listeners/transactions |
| typed-export-medium (N=18) | 20 | 0 | 0 | 1 query, 18 rows; same zero constraints |
| typed-export-large (N=64) | 66 | 0 | 0 | 1 query, 64 rows; same zero constraints |
| typed-export-bound-100 (N=100) | 102 | 0 | 0 | 1 query, 100 rows; no extra page, same zero constraints |
| typed-open-by-id | 1 | 0 | 0 | 1 root get, 0 queries/transactions/listeners |
| typed-open-from-directory | 0 | 0 | 0 | Adapter selection from already returned row; no redundant root get; listen measured separately |
| typed-denial-recovery-disjoint (controlled failure, see D5) | 2 | 1 | 0 | 2 scheduled writes, 2 transaction callbacks, 0 SDK retries if forced, one explicit recheck |
| typed-denial-recovery-overlap (controlled failure) | 2 | 0 | 0 | 1 scheduled write then conflict, 2 transaction callbacks |
| typed-denial-same-revision (controlled denial) | 2 | 0 | 0 | 1 scheduled write, 2 transaction callbacks; no bypass |
| compact-remote-only-reattach | 1 | 0 | 0 | 0 queries/transactions/listeners, no ID generator; separate progress read |
| compact-binding-progress | 1 | 0 | 0 | 1 transaction callback, 0 writes/listeners |
| typed-invalid-local-edit | 0 | 0 | 0 | 0 reads/writes/attempts/queries/listeners |

For a directory-selection UI harness, use the actual shared-screen opening seam with a spy/meter; if the adapter selection is synchronous UI-only, keep the zero-root-get assertion in screen tests and measure the existing open/listen scenario rather than adding a fake empty MOCTEST step. Clearly distinguish SDK-double controlled failures from true emulator contention in names and metadata. If adding an offline model-only scenario, use proper `offline-sdk-double:` namespace, not emulator. Preserve final scenario coverage; any alternative key/name must have a clear mapping and equivalent asserted invariant.

### D3. Editable export implementation and cost

Current `readProject` for published editable protocol 2 already uses one root server get, one bounded server query (up to 100 returned records including settings/boards/tasks), and one final root server get to reauthorize. Do not remove the second authorization read to save cost. For N rows the expected count is N+2 SDK reads, zero writes, deletes, listeners, transaction attempts; queryRequests=1, queryResultDocs=N, emptyQueries=0. No per-row reads, no paginated loop for the 100-record v2 profile. Preserve canonical reconstruction, strip only validated edit envelope and verify actual current canonical checksum. Original root migrationId remains historical provenance, not a checksum of edited data.

Implement measurements using existing prebuilt fixture generator; publish editable copy and make at least one successful supported edit during setup. Setup is outside the export meter but do not mislabel as end-to-end publication. For each measured export assert canonical backup verified, all N records accounted for in typed readback, and exact changed values. Count actual portable record count separately; it may differ from N typed rows. Small/medium/large standard samples can reuse one fixture per existing sample and maintain unique IDs; bound-100 can use fewer documented samples if resource-constrained (minimum one actual upper-bound fixture). Include long/multilingual text in at least one run; record downloaded bytes, peak memory if existing sampling helpers can be reused; no additional telemetry backend.

Use a real revoke-between-query-and-final-root-read test: with contributor/viewer granted, instrument the query completion so owner revokes via separate client before final authorization. Export must reject/no file. Also test valid export concurrent with edit: the bounded one query is the readback; subsequent mutation does not require a project-wide revision counter, and exported backup must describe the records returned by that query. Never return partial data or claim it matches latest after later edits. Existing immutable readback remains separate and unchanged.

### D4. Directory, open and local costs

Measure actual public transport `openProject(pid)` for a known published typed copy and verify role/version; exactly one get. Missing/unauthorized root must reject, not assume editor. Separate already-listed directory path (no root get) from initial listener subscription. Existing Tasks page uses document-ID-bounded listener; maintain one active listener and page limit 20. Meter first authoritative callback, paging and reconnect with separate counts: listener events/doc instances/chgs, starts/stops and explicit network cycles, not document-read billing. Do not add a get before listener or issue a second listing. Test directory open, manual ID open, paging and closing; show total SDK reads for directories separately. Cost ceiling for local Save and invalid local validation: all remote counters zero. Assert actions occurred (intent accepted/rejected), not just meter reset.

### D5. Contention: exact secure bounded recovery, not generic retries

Existing `transport.patch` reads the task within a transaction, runs `M.planPatch`, and for typed edits catches permission-denied only if a write was actually prepared (attemptedRevision defined). It invokes one second transaction, requiring current revision strictly greater than deniedRevision before replanning. This is the right minimal solution to observed stale-revision denials. Preserve it. Do not turn authorization denial into retry loops. Keep same actor, mutation ID, before/desired and uncertain option. Recheck current revision and exact replay; no update if same revision, overlap or ambiguous acknowledgement. Rules still enforce current membership and actor on any second attempted write.

Test controlled failure with existing SDK injection **around real emulator** or a clearly labeled SDK double: force the first transaction to fail without committing its staged update, allow a separately authorized competing edit to advance revision, then permit the second real attempt. Make the competitor's work outside the test subject's meter (report competitor cost separately if desired); measure the complete subject operation including first read/scheduled write/denial and second read/scheduled write. If using injected failure, label it injected, not a genuine Rules denial or billed read. Do not fabricate actual emulator denial by incrementing counters. Use a one-shot hook, ensure it trips exactly once, preserve true abort semantics, and assert the first operation did not commit and the final root is unchanged.

- Disjoint fresh intent: second transaction reads advanced revision, same field base remains, merges exactly once: 2 reads, 2 scheduled writes, 1 committed write; 2 callbacks, no SDK internal retry in the controlled fixture.
- Overlap: competing edit changes desired field; second read returns conflict, no second write; 2 reads, 1 scheduled failed write, 0 committed writes. Journal review retains exact payload.
- Same-revision denial: no competing advance; recheck once, original denial propagated, no second write, same cost as overlap. Include viewer downgrade and revoke; where second read is denied, report only actually completed SDK reads plus denial, not invented results.
- Uncertain intent with intervening commit: review, not merge; exact duplicate with same stored envelope is acknowledged without write. Do not count test competitor operation as the subject commit.
- Also run real concurrent emulator races (disjoint and overlapping) with actual Rules and multiple clients. Record raw callback counts, internal SDK retries and explicit second invocation, denied requests, actual result, final revision. Real retries are nondeterministic; ordinary 1R/1W ceilings do not apply to contention. Use a separately labeled bounded-retry budget based on installed SDK transaction retry configuration (inspect it; do not guess). E.g. at most two transport invocations each bounded by SDK maxAttempts A → at most 2A callbacks/reads/scheduled writes, at most 2(A−1) internal retries and at most one subject committed write. Report actual observed max/p95 and distinguish this conservative bound from controlled 2-read target. No unbounded app retry or new backoff scheduler; preserve existing user-driven retry.

### D6. Compact recovery measure

Reuse C3 coordinator and demo helper in publication scenarios. Create partial compact attempt in setup, close, remove fixture-only local storage, then measure fresh `openPublicationSession` with remoteId and archive, **no original project ID**, throwing ID generator. Exactly one owner root read and no writes, queries, listeners or transaction attempts; local reconstruct/verify and binding writes are AsyncStorage, not cloud. Explicitly close session. Measure `progress()` as its own one-read zero-write transaction scenario. Verify same attempt ID, source ID and accepted offset. Wrong archive/owner, disabled write and account-change tests are functional; optionally measure denials separately with actual SDK result.

### D7. Evidence discipline and capacity

Run new standard scenarios with normal 10 iterations where practical; clearly label upper-bound fixtures with smaller sample counts. Keep original 170 offline and 672 emulator fixture sample coverage (new cases increase relevant count, not replace samples). Use `--samples 1` only as focused smoke, then full default gate. If emulator heap needs existing 640 MiB override, use the documented Termux setting; don't change architecture or test caps to work around Java memory. Preserve every pre-existing budget object. Record max, p50/p95/p99, all raw samples, actual query count/returned docs/empty queries, write attempts vs commits, callback attempts/retries, denials, listener starts/stops/peak and JSON payload. Document conservative Rules accesses per operation (ordinary task read/update each can refer to root; export queries also authorize against root). Do not claim measured invoice savings, real bandwidth, or 100k users free capacity. No quota evasion or billing enablement.

## 6. Phase E — full quality gate and deliverable

### Run sequence after final code changes

From the current repo, run focused existing node tests and dedicated Spark emulator tests. Run full gates serially (never stop or reuse occupied ports):

```bash
cd "$HOME/Milvayo" &&
git diff --check &&
bash mtest.sh &&
bash moctest.sh &&
JAVA_TOOL_OPTIONS='-Xms64m -Xmx640m -XX:ActiveProcessorCount=2' bash moctest.sh --emulator &&
npx expo install --check
```

Use the documented emulator heap override only when appropriate for available Termux memory; equivalent default run is acceptable if successful. If a gate is blocked, preserve other active sessions, report actual reason, reattempt when available. Never mark a partial run as full PASS. Run existing JSX checks, Web and Android Metro export/bundle commands and headless guest onboarding → Tasks with cloud environment variables excluded, using previously verified workflow. Do not add packages or alter Metro to make unrelated warnings vanish. Interactive Android/Expo Go, Fast Refresh, real two-account web/device scenarios, downloads/provider consent, signed builds and real attestation must be reported Pass/Fail/Not run based on actual execution, not inferred from headless test. Don't claim device acceptance when not performed.

### Acceptance checklist

- Phase A hostile tests reproduce prior gap or explicitly show exact pre-fix result, then all new direct-client denials/positive export boundaries pass in emulator. No lost data, field coercion, extra reads or new indexes needed.
- Phase B consecutive edits with listener-before/after acknowledgement, duplicate replay, pending/review gates and unsaved concurrent drafts pass; one listener at most. No additional read for refreshing editor.
- Phase C remote-only reinstall tests actually omit source project ID, verify remote identity/commitment, one remote read and no writes during binding, independent source-free cleanup and disabled gate maintained.
- Full MTEST app, legacy emulator, Spark emulator all pass. Maintain at least the previous 13 Spark cases and zero Spark skips; count additional tests/subtests honestly; preserve earlier test names and coverage. Relevant expected cross-suite skips only, no cancelled/todo/failures. Do not count repeated tests as unique.
- Offline and emulator MOCTEST: all 95 existing budgets unchanged and all new scenario ceilings satisfied; raw per-scenario samples have expected count and semantic assertions. Controlled contention versus actual races explicitly labeled. Measured export costs N+2 and manual open 1, local enqueue/invalid 0, ordinary mutation 1/1, replay/conflict 1/0. No budget change to hide failures.
- Source fingerprints computed by existing runner after final implementation edits; all three QA archives match both fingerprints. Recompute Rules/index SHA-256. Verify archived inventory, samples.json, report.json, logs, summaries and counts. Keep failed-run archives and document real fixes.
- Create exact **corrective reverse patch relative to the pre-correction C4 working tree**, not merely the committed C3 base. Preserve existing C4→C3 and C3→A2 rollback evidence. Verify the patch forward/reverse using a disposable scratch reproduction of pre/post state; `git apply --check` direction must match patch orientation. Don't roll back live user work to test. Record patch SHA-256 and commands, retain both local pointer formats, pending outbox, stages, archives and tombstones. Reverting after edited copies exist requires compatible reader/export and owner-approved handling; never blindly revert Rules or delete shared data. No live changes in this task.
- Update existing cumulative changelog, roadmap, and C3/C4 QA docs or one concise corrective QA document under docs/qa/spark-foundation/. Preserve existing historical records. Record source paths, actual results, residual limitations, relevant failed attempts, exact raw file paths/hashes and rollback. Do not claim C4 full feature parity or C3 protocol-3 production activation.
- Return concise status with actual changed files, base commit, dirty status, budget count and comparative table, functional counts, evidence paths, risks, and a request for owner review. Leave all source changes uncommitted and unstaged unless already staged by the user; do not alter staging of unrelated work. Do not commit/push/merge/deploy or start C5.

Remaining scope decisions (do not resolve in this patch): editable protocol-2 copies remain limited to 100 typed records; protocol 3 remains disabled; a published immutable snapshot cannot be overwritten to make an editable copy; independent copy identity and broader field/relationship parity belong to later approved scope. Complete shared offline cold-start access is not established by the durable outbox. Rate visibility, currency and accounting semantics remain deferred. All 73 legacy actions remain until explicit accepted parity or scope disposition.

## 7. Exact Codex prompt (paste into the current session)

```text
Continue the current Milvayo C4 working tree; do not discard or commit it.

Execute:
cd "$HOME/Milvayo" &&
cp "$HOME/storage/downloads/MILVAYO_C3_C4_CORRECTIONS_AND_MOCTEST_PLAN.md" docs/MILVAYO_C3_C4_CORRECTIONS_AND_MOCTEST_PLAN.md

Read the copied document in full, AGENTS.md, the existing authoritative
audit plan, roadmap and C3/C4 QA. Docs already exists; do not mkdir.
Treat the document's phases A–E as the implementation specification,
not a request for another plan. Inspect the current work branch and
preserve the uncommitted C4 changes plus all rollback checkpoints.

Implement canonical editable-task validation in the model and actual
Firestore Rules (whitespace/Unicode/length parity and verified export),
fix stale selected-task acknowledgement using the existing confirmed
listener with no extra read or listener, and fix compact remote-only
reattachment from authoritative sourceId without a caller project ID.
Follow the detailed test matrices and cost strategy; reuse the existing
journal, writer lease, transport, meter and emulator harness.

Preserve all 95 current MOCTEST budget objects EXACTLY, including the 89
previous and 70 original ceilings. Add the specified export, open,
contention, remote-only recovery and zero-operation coverage. Keep
ordinary edit 1 SDK read/1 committed write, replay and conflict 1/0,
local enqueue 0, editable export N+2, manual open 1, remote-only
reattachment 1, and one active listener at most. Distinguish actual
emulator contention, injected failures, SDK retries, Rules-dependent
accesses and listener delivery from production billing.

Implement each correction, run focused tests, and fix failures before
proceeding. Then run full MTEST, offline and emulator MOCTEST, Expo
dependency and JSX checks, Web/Android bundles and headless guest flow.
Verify raw evidence, both matching fingerprints, source Rules/index
hashes and corrective rollback patches. Preserve previous evidence and
test coverage. Update the roadmap and cumulative changelog. Do not
invent passes or relax budgets. Report actual interactive-device
acceptance as Not run unless performed.

Do not introduce new collections, listeners, duplicate task records,
root counters, journals, paid features or unnecessary abstractions.
Keep Spark and local-first architecture, immutable snapshots, all prior
data and protocol compatibility. Protocol 3 remains disabled outside
the dedicated demo emulator. No live Firebase configuration or data
changes, no commit, push, merge, deployment or C5 work.
Leave the corrected C4 implementation uncommitted for owner review.
```
