# Milvayo — C5 linked-record lifecycle implementation plan

**Date:** 2026-12-28  
**Branch:** `work`  
**Purpose:** Close the approved C4 checkpoint, then implement C5 with secure, bounded lifecycle operations, durable offline recovery, and measurable Spark operation costs. This is an implementation specification, not a release approval or a test report.

## 1. Controlling evidence and approval

The owner approved C4 closure and requested a separate detailed C5 specification, with C4 committed and pushed to `origin/work` first, every rollback checkpoint preserved, and all **109 MOCTEST budgets unchanged**. See [approval](https://chatgpt.com/c/6b30f7c5-d164-83ea-b3f9-422bf194553c?messageId=bbb210ee-e38b-4c61-b83c-3b422e513d6e) and [final independent review](https://chatgpt.com/c/6b30f7c5-d164-83ea-b3f9-422bf194553c?messageId=b732251a-fe12-5169-84a0-8c6983d3b8ee).

Use the exact reviewed C4 candidate, `Milvayo_SOURCE_20261227_195358_585950.zip` (Library `libfile_63f8aedadc748191921d4198866a79c5`, SHA-256 `901b6568c662b4c70f3e56d80fe2e95122f5faa928427b45e29d54817644717c`). Remote C3 baseline was `bd3f1fa0ccf246517e5a33419d59f67f6881dff0`. A clean clone of that commit does not include C4. MemoryRelay final C4 record: `499238726f80`; master index `c0acdc831d0a`. Newer verified evidence supersedes this dated baseline, but do not silently substitute a different candidate.

Reported final C4 MTEST: 1,443 app passes (26 skipped), 536 legacy emulator passes (10 skipped), 13 Spark emulator passes; no failures. Reported MOCTEST: 170 offline and 794 emulator samples; all 109 budgets unchanged. Independent review verified 2,082 inventory paths, source fingerprints, rollback reconstruction, 170 offline samples and the zero-extra-operation matched-review resolution. Full emulator evidence was reported, not independently rerun there; interactive device acceptance remains Not run. Do not turn these numbers into C5 results.

## 2. Phase 0 — Secure the approved C4 checkpoint before coding C5

1. In the existing `~/Milvayo` checkout, inspect `AGENTS.md`, `git status --short`, `git branch --show-current`, `git log`, `git rev-parse HEAD`, `git diff --stat`, `git diff --check`, and `git ls-remote origin refs/heads/work`. Verify the current branch and exact candidate against the reviewed inventory and both QA fingerprints. Do not replace the checkout with C3 or discard unrelated changes.
2. Confirm the 109 budget entries in `scripts/moc-baseline.json`, the three raw QA archives, Rules/index hashes, closure report, and reversible patch match the reviewed candidate. Verify the prior 89 and all 109 definitions unchanged. In case of a mismatch, isolate it and report the concrete discrepancy; do not commit a different candidate as approved C4. Keep raw evidence and local rollback snapshots intact, with no debug credentials, tokens, generated build outputs or private end-user records in Git.
3. If C4 is already committed and pushed, verify its exact commit/diff and remote ancestry and skip this step rather than create a duplicate commit. Otherwise stage only the nine reviewed changed/added paths and legitimate accompanying approved evidence intended for version control (do not blindly stage subsequent edits). Run staged diff/credential checks. Create one descriptive local checkpoint, e.g. `Close verified C4 shared task synchronization`, then push **only** the approved C4 commit on `work` via `git push origin work`. Verify local and remote SHA match, the checkpoint is clean, and `fc24277`, `6f43993`, `004c9ca`, `ace80ef`, `3a713e4`, `19fb08f`, `1945a0f`, `892c191`, `60da155`, `bd3f1fa` and subsequent genuine rollback points remain in ancestry. No force push or rebase. If the remote has legitimately advanced, stop and reconcile without overwriting it.
4. Record C4 commit, full fingerprint, evidence and backup result. Start the C5 worktree changes only after this gate. Maintain C5 as a separate reviewable delta; owner approval here covers C4 closure/push, **not** automatic C5 commit/push or deployment. No `test`/`main` merges.

## 3. Scope and concrete source anchors

`docs/Milvayo_Development_Roadmap.md`, C5 (line 71 in the reviewed archive): active parents for child writes, task/project/Canvas tombstones, bounded restore, stale offline refusal, retained history, orphan/reference handling. C6 is full shared Canvas parity; C7 governance; C8 device, security and production acceptance; C9 legacy retirement. Do not implement those later phases or delete legacy handlers prematurely.

Use the existing authoritative paths, not new shadow collections:

| File / location (reviewed C4) | Existing behavior to extend |
|---|---|
| `spark.firestore.rules` lines 15–35, 76–79, 377–391 | `sparkProjects/{pid}` has membership, roles, revision and active protocol-1 shape; publication has separate states. Existing owner update restricts affected keys. |
| `spark.firestore.rules` lines 129–150, 424–446 | Protocol-1 task revision, task edit and child rules; time/comment creation currently tests task existence. Hard deletion is already denied. |
| `spark.firestore.rules` lines 341–396 | Protocol-2 `projectRecords/task-<id>` edits check published editable state and exact field/revision rules. No legacy `/tasks` mirror for these typed records. |
| `src/cloud/spark/model.cjs` | Canonical immutable IDs, `makeIntent`, `planPatch`, exact conflict/replay decisions. |
| `src/cloud/spark/transport.cjs` | `createSparkPilot`, `typedView`, single-doc task create/patch transaction, revision retry, existing paged task listeners. Explicit demo project allowlist. |
| `src/cloud/spark/taskNotes.cjs`, `taskTime.cjs` | Immutable same-ID comment/time creates and comment removal; time entries retain captured rate. |
| `src/cloud/spark/outbox.cjs`, `taskSync.cjs` | Scoped durable pending/attempted/review journal, serial writer, exact retry and C4 matched-preview listener barrier. |
| `src/cloud/spark/publication.cjs`, `publicationModel.cjs`, `publicationStage.cjs` | Typed publication integrity, bounded checkpointed staging, export and independent compact recovery. Protocol 3 remains demo-only/disabled in checked-in production rules. |
| `scripts/moc-baseline.json`, `moc-run.cjs`, `moc-scenarios.cjs`, `moc-shared-screens.cjs`, `moc-publication.cjs` | Existing independent operation-budget harness, SDK spies and dedicated emulators. |
| `tests/cloud/spark-*.test.cjs`, `tests/cloud/spark-*.emulator.test.cjs`, `tests/ui/spark-shared-work.test.cjs` | Extend focused coverage rather than create a competing runner. |

First trace all real call sites for deletion, restore, new linked rows, project admission, Canvas and export (including legacy local paths). Create a short inventory: path, parent/endpoint, read permission, write permission, current behavior, replacement and test. Distinguish current Cloud paths from local-only features. Do not promote a legacy local action into shared behavior implicitly.

## 4. Phase A — One lifecycle representation, not cascading deletes

### Design invariant

A delete is a reversible tombstone of an existing authoritative record, not a destructive cascade. Use a minimal bounded lifecycle marker on the existing record, e.g. `lifecycle: {state, epoch, operationId, actorUid, changedAt}` (illustrative names; adapt to the existing document shapes). State is active/tombstoned, epoch is an exact nonnegative safe integer, increment exactly once on each accepted transition. Default existing records with no lifecycle marker to active epoch 0. A revision/epoch is not a timestamp; no local clock grants authority.

- Keep stable identifiers; never reuse an ID for an unrelated newly created object. No physical deletes of published/project/task/Canvas history, no recursive deletion, TTL, Cloud Functions, paid services, new root counters or per-child fanout.
- For protocol-1 project root, keep existing member roles, `inviteEpoch`, revision and ID; lifecycle is a narrowly allowed owner transition, not a broad shape relaxation. C4 typed publication states (`importing`, `published`, `aborting`, `aborted`) remain publication states. Do not overwrite them with `deleted`. Add an orthogonal lifecycle marker only on eligible active/published editable objects; staged/immutable historical snapshots retain existing publication behavior. Extend exact allowed keys and validators, not arbitrary fields.
- Keep current revision semantics. Task delete/restore updates the canonical task record and increments its revision or existing typed edit revision in a rule-verifiable transition. Typed metadata is outside canonical historical payload. Do not rehash an original publication commitment to pretend history changed; preserve existing canonical export/verification and explicitly version the lifecycle metadata for editable exports if necessary. Do not route lifecycle transitions through ordinary `typedTaskEdit` with a fake title or patch.
- Add one narrowly validated transaction per delete/restore: read the target, assert expected lifecycle epoch/revision and allowed state, perform one atomic update of that record. Exact replay with same operation ID, kind and resulting state: duplicate, zero writes. Same ID/different intent or an intervening transition: review, no write. Do not maintain a separate growing operation log; if last-transition evidence is no longer sufficient to prove exact replay, fail closed for review. Server timestamp on transition, bounded operation ID, immutable IDs/author/ownership/history, explicit field allowlist. No ordinary project rewrite for a task transition.
- Rights: enforce existing role hierarchy and owner-only project tombstone/restore. For tasks, inherit the existing authorized editing role only where consistent with the existing product's delete permission; where ambiguity affects destructive shared action, default deny and document the product decision. Viewer/commenter cannot delete tasks/projects. Preserve explicit author/moderator note removal rights, but do not confuse comment removal (existing body-redacted marker) with deleting its task. Owner restore must verify current authorization; a removed member cannot regain access through an old tombstone, and old invitations must not reopen a project. If invitations can outlive a project transition, invalidate with the existing invitation epoch mechanism, with appropriate role/rules tests, not a scan of all invites.

### Parent authorization and generation fencing

Use the same root/member document for role and project lifecycle. Verify the specific authoritative direct task or typed parent path, not a guessed ID in another collection. New child records carry the **captured project epoch and parent epoch** in their immutable intent and on the persisted write; connector mutations additionally capture the existing endpoint incarnations where applicable. Every new mutation must be for the intended currently active parent and its observed incarnation; never replace stale epochs during retry/reconnect. For an ordinary edit, carry the existing target revision and target lifecycle epoch. For current pre-C5 clients/records with no marker, permit the old shape only on the implicit epoch-zero path while preserving all old restrictions. Once an affected entity has lifecycle history, refuse unversioned writes; preserve them locally for review/export, not silently migrate them into fresh intent. If safe compatibility cannot be proven, gate the new lifecycle path by an explicit schema version and document it rather than enabling it for old clients.

Use existing project/task snapshot or already verified UI projection to capture epochs without a new network read on every action. A missing trusted projection requires a bounded readiness fetch or blocked offline action, not an assumed current epoch. Direct SDK callers are untrusted: Rules compare exact input epoch to the authoritative `get` / `getAfter` state. Local epoch checks prevent waste but are never the security boundary. Rules can prove the submitted epoch is current, not that an authorized malicious client actually captured it at a particular earlier moment. A deliberately fresh, currently authorized mutation is not stale replay; distinguish that from the exact persisted old intent. Do not promise stronger historical attestation without a separately approved protocol.

For a new linked write, require both pre-commit and post-commit authoritative parent/root state to be active and the captured epoch unchanged, where a same-batch transition could otherwise bypass checks. A batch that deletes or restores a parent and inserts a child under a stale generation must fail atomically; do not weaken existing import rules to accommodate this. For a newly created parent+child, continue to enforce existing supported import/transaction protocol and validate the valid post-state, or keep ordinary creation separate; do not grant broad new batch authority. Use bounded exact-path checks, not client-side queries for validation. Compute and test Rules access-call counts per operation and per atomic group (10 per ordinary operation; 20 total multi-document atomic request, still 10 per operation). Identical dependent reads can be cached by the Rules evaluator, but do not assume that guarantees zero reads billed. See [Firebase rules conditions](https://firebase.google.com/docs/firestore/security/rules-conditions).

Pseudocode (adapt existing rule helper names; validate actual emulator semantics):

```
childWriteAllowed = signedIn && permittedRole(rootBefore)
  && active(rootBefore) && active(rootAfter)
  && capturedRootEpoch == epoch(rootBefore) == epoch(rootAfter)
  && active(parentBefore) && active(parentAfter)
  && capturedParentEpoch == epoch(parentBefore) == epoch(parentAfter)
  && childSchemaAndActorValid && immutableReplayRules
```

The chained equality is explanatory pseudocode, not Firestore Rules syntax. Compute `getAfter` on concrete same-database paths; missing parent or deleted parent is deny. Verify no overlapping broad `allow` lets a caller bypass the constraint. Retain query bounds, email-verified membership, role revocation and all existing checks. Protect new fields from direct tampering, including epoch reset, repeated transition and forged actor.

## 5. Phase B — Transport, journal and UI lifecycle

1. Extend `model.cjs` normalization and `planPatch` to include versioned lifecycle context; allow existing payloads only on the safe compatibility path described above. Add explicit `tombstone` and `restore` intent kinds to the same outbox. Reuse stable mutation IDs, current serialization and storage lease. No new journal, listener, duplicate authoritative record or project-root writes per ordinary child edit.
2. In `transport.cjs`, expose lifecycle methods for allowed protocol/entity. Distinguish canonical typed task `projectRecords/task-<id>` from protocol-1 `/tasks/<id>`. Bind IDs, actor and epoch, never create a mirror to make child rules pass. Route lifecycle writes before ordinary patch auto-retry. A stale epoch is a semantic conflict: no automatic rebase; a retry after ambiguous permission denial cannot cross a tombstone or root lifecycle transition. Retain unrelated concurrent drafts and existing C4 precise acknowledgement behavior.
3. Update `taskNotes.cjs` and `taskTime.cjs` only for eligible supported parent types. Preserve original deterministic row IDs, exact-payload replay and rate capture. Keep existing historical rows; do not rewrite their rate/currency/actor/date or expand access. If an exact old child creation already committed, identify the existing unchanged record as a duplicate only when current authorization legitimately permits the lookup; do not perform a new write. Otherwise review without claiming success. No auto-creation of a new comment/time row after restore. Review outdated work explicitly, allowing the user to copy/export the old draft and choose whether to submit a **new** intent on a confirmed active incarnation.
4. On parent deletion, render tombstoned/unavailable from existing subscription/cache; prevent editing and creating linked records, including offline. Preserve the local queue and unrelated edits; never clear all pending operations because a single parent changed. Existing attempted rows remain attempted until verified or reviewed. A restart, account switch and second-tab writer must not alter the scoped lifecycle metadata or expose the previous account's drafts. After exact accepted restore wait for existing listener to confirm the target revision before reopening editor, just as C4 does; no new confirmation read. Provide a clearly labelled archived view and authorized restore action; do not implement new design system or global listener.
5. Avoid hiding every historical record by changing a broad parent read guard. Define and test a separate authorized archival-read policy that allows the existing appropriate owner/members to preserve/export history, while active editing is refused. Revocation still wins and no historical rate privacy is weakened. If retaining archived visibility changes intended owner policy, keep it read-only and prepare the explicit product decision before going live. Query filtering must match Rules query constraints; test exact paginated list rather than assuming Rules act as filters. Prefer existing page/projection with local tombstone rendering; add an index only if a required query demonstrably needs one, with documented exemptions impact.

## 6. Phase C — Linked records and Canvas boundaries

Build a reference-resolution helper on the existing authoritative projection, keyed by stable IDs, distinguishing active, archived, inaccessible and unresolved/not-loaded. Missing or archived parents/endpoints must not resurrect a row or display fabricated links. Keep child history and IDs intact instead of recursively deleting or reparenting. Display an archived/missing-endpoint status, suppress actions dependent on active endpoint, and permit only intentional, authorized repair/relink as a fresh validated mutation. A dependency cycle or unknown parent remains invalid; do not let the C5 lifecycle marker bypass existing dependency and workflow validation.

For existing local Canvas deletion/restore and connector endpoints, use the current local record model and its scoped storage/undo paths; preserve geometry, history and references and avoid new cloud writes for local-only objects. Audit actual shared Canvas paths. Any supported shared endpoint must have the same bounded root/endpoint lifecycle proof and explicit allowed shape, with owner/role checks. If a shared Canvas transport does not yet exist in the authoritative Spark candidate, provide a tested lifecycle contract/reusable resolver and clearly list the blocked shared Canvas cases for C6. Do not create a parallel shared Canvas transport in C5 or call its parity complete. In particular, no listener per connector, per-object recursive fetch or fanout cleanup. Restore cost must remain independent of descendant/history count; recommission of a child/link must be explicit if its generation is obsolete.

Document any owner decision not already approved: shared hourly rate visibility is a known assumption (active members can read the rate on a readable time entry); do not broaden the field or introduce a new rate migration here. A historical time record is not a live task. No physical pruning of published history; [Firestore does not cascade deletion to subcollections](https://firebase.google.com/docs/firestore/manage-data/delete-data). Any future purge requires separate product and retention approval.

## 7. Phase D — Extend MOCTEST without moving the goalposts

Preserve every existing key/value in `scripts/moc-baseline.json` and all 109 scenarios. Keep existing measurement fields from `moc-scenarios.cjs`, `moc-run.cjs` aggregate maxima and raw rows. Use dedicated demo emulators and synthetic data. Add lifecycle cases to the existing runner. Do not delete skipped/negative cases, redefine old budgets, replace actual SDK instrumentation with an internal counter, exclude retries to force a pass, or conflate rule-dependent reads with SDK counts.

Proposed *new* ceilings for uncontended SDK transaction hot paths (verify against actual baseline and document any necessary bounded cold lookup before choosing final budgets; these are design targets, not measured):

| Scenario | SDK reads / committed writes / deletes | Method |
|---|---|---|
| Cached local serialize/enqueue; local Canvas projection | 0/0/0 | reuse scoped journal/snapshot |
| Task or root tombstone, known current revision | 1/1/0 | one existing target transaction |
| Task or root restore, known current revision | 1/1/0 | same target, epoch increment |
| Exact transition replay, proof still present | 1/0/0 | existing target only |
| Stale known local intent (deleted or restored parent already observed) | 0/0/0 | review before SDK invocation |
| Stale or hostile request after missing signal | bounded existing transaction; **0 commits/0 deletes** | Rules deny even if local check stale; record attempted writes and reads explicitly |
| Authorized warm task edit, comment create, time append, exact replay | existing C4 109 ceilings unchanged | avoid extra SDK reads via existing projection, deterministic IDs, existing rate read |
| Tombstone/restore 1 vs. 64 vs. 1,000 linked history records | same 1/1/0 hot-path target | no descendant scans or writes |
| Archived/export history | paged existing supported readback | no writes; measure pages and payload separately, not an invented absolute total |

Test cold metadata recovery separately (maximum one direct read per genuinely missing required snapshot, no unbounded repeated fetch, document exact path and boundary). For rules, record pre/post dependent document access and expected charge caveat; count returned documents and empty-query / index reads separately when possible. Fail if rule access limits or transactions are invalid. A denied Rules write is not zero network/zero billed reads; aggregate retries, attempted mutations, commits, listener deliveries, bytes, and latency p50/p95/p99 separately. SDK fixture counts are not actual Firebase bills. No live operation to measure billing; retain Spark quotas/disabled billing.

## 8. Phase E — Required correctness and adversarial tests

Run tests through the real SDK/Rules path and production-shaped journal/screen boundary; direct hostile writes via emulator rule testing, not just mock UI. For every failure, verify persisted state and that no unintended mutation succeeded. Add bounded fixture tests for:

- Active parent and authorized new child succeeds; missing, tombstoned, other-project or wrong-protocol parent fails. Direct post-batch parent-delete + child create fails atomically; restore + stale old-epoch child fails. Wrong or missing epoch after lifecycle transition, forged actor, invalid transition shape, epoch reset/overflow, unsupported role, unverified/revoked user and old invitation fail.
- User A enqueues a child create/edit offline on epoch 0, user B tombstones parent, A reconnects and gets review, same ID retained. Repeat with parent restored before A reconnects: epoch differs even though active now, so reject. Also test legitimate new intent made after confirmed restore. Include root deletion/restore and endpoint deletion for supported links.
- Concurrent delete/edit, delete/restore, repeated delete, duplicate restore, two-device competing transitions. Exact lost-ack replay writes zero; stale mutation ID with divergent contents cannot overwrite. If a newer mutation obscures exact receipt, mark review rather than assume success. Uncertain retry cannot cross actor/project scope or generation.
- Preserve previously committed comments, time entries, linked records, original rate/actor/date, unrelated edits and pending queue; no child deletion. Owner and permitted members can access intended preserved history, revoked account cannot. Archived view, restore, stale listener event then matching/newer revision, offline restart, scoped account switch and two-tab lease correctness; no stale frame from another account. Storage failure during attempted/acknowledged transition preserves recovery.
- Typed canonical export/import and checksum parity for original snapshots, editable lifecycle projection roundtrip where supported, reject corrupted/unsupported/incomplete state, preserve protocol 1/2 and demo-only protocol 3 status. Cancellation of staged import cannot be repurposed to delete a published project. No extra root write during ordinary edit. Connector references with unknown/archived endpoint display unavailable without generating a new connector or deleting history.
- All 109 existing budgets and full functional gates. Add operation traces for the new cases, including at least one contention and a bounded history-size comparison. Prove denial leaves target and linked records unchanged, not merely that an exception was thrown.

## 9. Final gates, evidence and stop conditions

Use installed native Termux tooling; check active emulator ports before launch, never terminate unrelated jobs or switch Node/global packages without need. Run from `~/Milvayo`:

```bash
bash mtest.sh
bash moctest.sh
bash moctest.sh --emulator
```

Use existing focused test conventions before full serial gates; if a port is busy diagnose without killing somebody else's job. Run Expo dependency check, JS/JSX/CJS syntax, Web and Android bundle and available headless guest/shared-screen flow, `git diff --check`, source/credential scan and Rules/index validation. If interactive real device, OAuth, email, App Check or live acceptance cannot be done, record **Not run**, no claim of release acceptance. Keep billing disabled, production collaboration/compact activation off; no new functions, live calls, deploy, merge, tag or C5 push.

Save raw MTEST, offline MOCTEST, emulator MOCTEST archives, both source fingerprints, exact Node/runtime/ref, Rules and index hashes, fixture receipts, original 109 budget comparison, all additional budget definitions/samples, inventory of remaining blockers, and verified forward/reverse C5 patch. Update roadmap, cumulative changelog and `docs/qa/spark-foundation/` with C5 evidence. Test rollback on a disposable copy including local journal compatibility and history preservation, not on the user's live data. A rollback code path must not silently re-enable old writes against a changed lifecycle schema; document a paired compatible rules/client rollback path and any required owner decision. No blanket destructive rollback. If security/compatibility/cost gate cannot pass, report the exact failing case and proposed bounded correction, preserve source and evidence, and stop before marking C5 closed. Do not start C6 automatically. Deliver a concise checkpoint summary distinguishing independently verified source and reported tests, new targets and measurements, local emulator pass and future live/device gates. Request owner review before C5 commit/push.

## 10. Short Codex prompt (existing session)

Download this file to phone Downloads, then paste the following into the existing Milvayo Codex session:

```text
Continue the current Milvayo development on work.

cd "$HOME/Milvayo" &&
cp "$HOME/storage/downloads/MILVAYO_C5_LINKED_RECORD_LIFECYCLE_PLAN.md" docs/MILVAYO_C5_LINKED_RECORD_LIFECYCLE_PLAN.md

Read the copied specification in full, AGENTS.md, roadmap and QA evidence.
First close the approved C4 checkpoint: verify the reviewed candidate, commit it and push it to origin/work, preserving rollback checkpoints. If already pushed, verify the matching checkpoint instead of duplicating it.
Then implement C5 phases A–E, preserving all 109 MOCTEST budgets, Spark-only operation, existing authoritative records, security, local-first recovery and history. Run full MTEST and both MOCTEST modes. Update roadmap, changelog and raw QA evidence. Keep C5 separate and uncommitted for independent review. No live deployment, branch merge, C6 work or C5 push. Implement and verify, do not create another plan.
```
