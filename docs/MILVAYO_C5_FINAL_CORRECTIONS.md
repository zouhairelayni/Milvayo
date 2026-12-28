# MILVAYO — C5 final corrections and independent acceptance specification

**Date:** 28 December 2026  
**Branch:** work  
**Implementer:** Codex (Sol 6.2, low effort; execute this specification, do not create another plan)  
**Status:** C4 closed; C5 implemented in disposable demo emulators, NOT approved for closure. Two source-level defects and lifecycle cost coverage gaps remain.

## 1. Authority, evidence and immutable baseline

- C4 owner-approved development checkpoint: `e01bb0135884939f0aabe428e7ac17a47c85a976`, reported committed and pushed to origin/work. Do not recommit or rewrite C4. Preserve historical checkpoints including 892c191, 60da155, bd3f1fa and all earlier ancestors.
- Reviewed C5 candidate: `Milvayo_SOURCE_20261228_161109_763472.zip`, SHA-256 `c6a0c16b2f7968f2beacd1a832c20c4cda75012001f631c06ec8b31138dfa254`. It is dirty on the C4 commit. Keep the entire working candidate; do not reset or restore the checkout from Git.
- Existing plan: `docs/MILVAYO_C5_LINKED_RECORD_LIFECYCLE_PLAN.md`. Current report: `docs/qa/spark-foundation/LINKED-RECORD-LIFECYCLE-C5.md`. This correction document supplements them; it is not a replacement architecture.
- Independently regenerated source fingerprints: `007cbb98184092564bd9568547b03d2d6df7b4feb26b106dbd61a90609f9d978`, expanded `8c1cf57af04590ec62585f7765cf3dd17bc7bca1a0bdaa969c1701d59103fd45`.
- Rules SHA-256 `01ef384588811f6cf3bd1a787a66344f8afe3a226cf64bd8f18d9df1f3dd42d7`; indexes `133cd492fcd51be2d323be89d24c7e53a8ecf66e763ffad0c0f7cd72c11d09a1`.
- Current `scripts/moc-baseline.json` SHA-256 `a0b08c662c428c7868e94619a1444e21d99d16e3b65348b9ed75fba40489ec3b` (126 budgets). The 111-budget prior file was independently reconstructed byte-for-byte, Git blob `156e1f3ecc0e6f4c3aa94033e294c3f603b45ad2`. The 109 C4 definitions remain preserved.
- Independent local review: 29 focused tests passed, 11 UI tests skipped for missing app dependencies, zero failures; 190 offline MOCTEST rows passed. Both source fingerprints and Rules/index hashes match. The implementer's full final MTEST reports 1451 app / 543 legacy / 14 Spark passed, app/legacy/Spark skips 27/11/0, zero failures; MOCTEST 190 offline + 908 emulator rows across 126 budgets. Raw final emulator archives and original closure patch were not independently supplied in the source archive. Treat reported counts/costs as reported, not independent emulator execution. Interactive device acceptance Not run.

### Preflight (no destructive recovery)
Read AGENTS.md, PRODUCT.md, DESIGN.md, the original C5 plan, current QA report, roadmap and relevant tests. Verify HEAD, branch, status, ancestry, origin/work (read-only), and current source inventory. If source advanced, identify precise deltas and preserve them; do not substitute an earlier ZIP or discard new work. Copy the baseline JSON and both dirty forward/reverse patch evidence into existing QA evidence storage outside source fingerprint inputs; compare old budgets structurally after edits. Do not stage, commit, push, deploy or merge C5. Use existing native Termux tools, existing demo emulator config (loopback, demo-milvayo-spark), existing package versions. C6 remains closed to implementation. No app version bump.

## 2. F01 — Directory open loses lifecycle authority (high)

### Verified issue and trace

In `src/screens/workspace/SparkCollaboration.js`, the directory row handler calls:
```js
onPress={()=>run(api=>open(api,row.id,row.role,row.editVersion))}
```
The existing `open(api,id,access=null,version,record={})` passes that default empty record to `next.observeProject(record)` and `setProjectRecord(record)`. `incarnation(undefined)` means active epoch 0; consequently an archived or restored project appears as untransitioned. This affects the archive/restore control, edit and note/time controls, invitation eligibility and captured project generations. The server Rules still reject obsolete writes; the screen incorrectly invites them and may waste SDK work.

`transport.cjs:listProjects()` already includes lifecycle metadata when present and protocol-1 owner revision as needed. Protocol-2 editable root revision derives from its lifecycle receipt, default 1. `openProject()` returns lifecycle and revision. The typed/manual paths already have most data necessary. Do not add a root listener or one get per directory selection.

### Required implementation

1. Pass the entire row: `open(api,row.id,row.role,row.editVersion,row)`. Use the same record for both state and session observation. Keep exact existing untransitioned collaborator payload; no default field inflation on the network.
2. Centralize the narrow operation applying a *known* project projection to the current active session, scoped to uid/project/session token. Accept implicit epoch zero **only for a verified row/open/create result** (not absence of a record). Use an explicit unknown state for missing lifecycle context before enabling edit, create, invite, time or transition. Do not equate a failed refresh with a valid epoch-zero root. Existing successful createProject returns the canonical record: pass that result to the new project open without another read.
3. Directory, manual ID open when cached, manual cold open, invitation acceptance and project creation must all use the same application path. Verify correct ID, role, editVersion, lifecycle and root revision. Existing direct open can remain one read, cached directory opening zero new SDK reads beyond its existing discovery/page listener. Retain one active task-page listener, no automatic refresh/poll/per-row fetch.
4. After a root transition acknowledgement, update or invalidate just the matching cached directory row and its current projection using the acknowledged revision/epoch; preserve role/name/editVersion. If the only trusted local receipt is the epoch and revision, use that exact receipt for gating rather than fabricating a server timestamp or full Firestore marker. Do not cache guessed state as authoritative after an error or ambiguous result. Old receipts must never overwrite a newer observed incarnation. Maintain monotonically observed epoch per scoped active session; a stale delayed projection from earlier navigation does not reopen controls. For unknown remote root changes, explicit refresh and Rules remain the existing boundary.
5. Explicit refresh performs the existing single openProject read. If root epoch or role changes, apply F02 before permitting more mutations. Root revision after membership changes must be updated from a verified response or refreshed explicitly; do not assume a successful grant leaves root revision unchanged. No extra automatic read is necessary. Invalidation can mark a row unknown and require the existing explicit refresh only if its metadata really cannot be proved, not for ordinary directory open.
6. Render the existing archived project state, disable ordinary writes, keep read-only authorized history. Owner can restore only from verified current state; manager/contributor/viewer must not obtain project moderation through client defaults. Keep existing roles and Rules authoritative. Directory entries can reuse existing label with an explicit Archived suffix; no new screens, visual redesign or extra widgets. Follow Android portrait/web accessibility; error/review copy must be actionable and truthful.

### Regressions (existing tests/ui/spark-shared-work.test.cjs)
- Directory fixtures: epoch absent, archived epoch 1/revision 2, restored epoch 2/revision 3; both protocol-1 and typed where appropriate. Capture argument forwarded to observeProject. Assert right archive/restore control, correct read-only state, intent epoch/revision, no openProject call, no duplicate listener.
- Root success and exact replay: directory reselect after archive then restore uses updated epoch/revision; other project rows unaffected. Manual cached path must not regress. Cold explicit open remains one read; unknown/failure cannot show active controls.
- Grant or remote access refresh must not use obsolete revision silently. Account switch, late response from prior project, delayed listener and failed journal acknowledgement cannot overwrite active projection or expose another account.
- Existing untransitioned role/directory payload and one-listener pagination tests remain unchanged.

## 3. F02 — Drafts can silently cross a project incarnation (high)

### Verified issue

In SparkCollaboration.js, the selected task stores its task snapshot, but `rootLife.epoch` comes from the *current* projectRecord at render/submit time. `Refresh project access` updates that record without resetting or fencing task/comment/time/new-task drafts. Save task and create-task handlers attach the current root epoch; `childEpochs()` reads the current root and selected task lifecycle. A draft begun in epoch 0 before a remote archive and restore (epoch 2) can be submitted with epoch 2. Rules correctly check the **submitted** epoch but cannot detect the client's replacement of its original base. Task epoch alone does not solve root epoch changes. A user intentionally starting a new operation on a confirmed restored project is legitimate; automatic reassignment of an old draft is not.

### Minimal secure design: frozen local context

- Keep the existing UI state, session, outbox and transport. Add a small immutable local draft-context value/ref (or a narrowly tested helper) for the active form, containing scoped uid/project ID, project epoch, task ID (if any), task epoch and original task base/revision where applicable; retain editVersion. Do not add a parallel persistent draft store, a root metadata collection, a synchronization manager, automatic writes or subscriptions.
- Capture project + task generation at selection/start of task editor from the confirmed page and known root; comments and time drafts use that same frozen selected-task context. New task: capture verified root generation on first user input/first draft creation, not at Save. Priority-only changes count as draft input. For a removal or lifecycle button without a draft, use the currently verified projection at the deliberate action. An empty form may take the next confirmed context when the user starts anew; never replace a nonempty draft's context.
- Validate identifiers, protocol, safe integer epochs and exact account/session scope using existing helpers. Cache/pending-write listener frames are not confirmation. Do not infer a missing root from a task row. Treat malformed/unknown lifecycle state fail-closed.
- Compare captured context with observed active project and task incarnations before enabling send or reapply. Compare both state and generation: active epoch 0 -> active epoch 2 is stale even if active again and all field values match. A changed task revision within the *same* incarnation still follows C4 exact field-base merge/conflict behavior; do not block harmless disjoint edits by replacing existing concurrency semantics.
- Do not reset or overwrite the dirty draft in the refresh callback. Mark it stale, retain original text, status/priority, comment, time date/hundredths/note and original epochs. Disable ordinary Save/Create/Post/Log on a proven stale draft; show concise existing review UI/copy (e.g. "Project was archived or restored. Your draft remains on this device."). Require explicit copy, discard or save-old-draft-for-review. New selection or navigation must not silently discard a known stale draft: use existing review/journal or explicit discard/copy choice. Do not force new remote writes on a refresh.
- Use the existing outbox for durable retention of a stale draft when the user elects to save it for review. Build the ordinary immutable intent from the original captured context (not current state). Validate same project/actor/id/desired shape through existing normalizeIntent; save it with review/stale-lifecycle via a narrow session/outbox entrypoint or enqueue without dispatch followed by local stale processing. If earlier queue entries exist, preserve ordering and all entries: never flush an unrelated head merely to record this stale draft, never delete earlier pending/attempted operations, and never promote a stale intent to a fresh one automatically. A small local option allowing the session to persist an explicitly proven stale *new* row as review is acceptable; existing enqueue semantics and serialization must remain intact. Review UI must allow Copy queued operation and explicit discard. If the implementation chooses enqueue pending, the original fenced intent must enter review at its turn without SDK calls when staleness is already known; do not claim immediate review before it occurs.
- Await durable save before clearing form. On storage failure retain form and context; no cloud attempt. On sign-out/account change never display old user's draft to the next user; already saved scoped journal remains recoverable through the original account. No private draft data in logs/QA.
- For active compatible context build existing intents: `makeIntent(originalBase,...)` + captured projectEpoch (zero may remain absent for compatibility); create uses captured projectEpoch; `makeCommentIntent`, `makeCommentRemoval`, `makeTimeIntent` or existing timeInput use captured epochs. Check current session in async completion. No automatic generation rewriting by normalizeIntent, taskSync, retry or rebase. `taskSync.stale` only optimizes known pending writes; attempted ambiguous outcomes must continue exact-replay or conservative review, even if remote lifecycle changed. Existing C4 no-op matched confirmation barrier remains.
- When a root or task restore is acknowledged, existing verified listener barrier for task revision remains; do not reopen editing on cached/pending snapshots or synthesize a confirmed task. Root acknowledgement itself is proven by the transaction; no new root listener. A genuinely fresh draft requires current confirmed active incarnation and explicit user action. When root metadata unknown, block new cloud intents until explicit existing refresh; no extra readiness fetch for a warm verified path.

### Rules/security invariants (do not loosen existing Rules)

Rules already perform current root/projectFence and childFence before/after, task lifecycle checks and exact role, state and revision restrictions. Keep those. Old epoch-zero shape accepted only against zero-generation relevant records; stale non-zero and missing epochs forbidden after transition. Auth verified, stable record IDs, owner root transitions, owner/manager task transitions, role revocation, history read permissions, old invite rejection, no cascading writes. Protocol 1 notes/time linked writes retain their parent and root generation. Protocol 2 typed tasks retain one authoritative projectRecords record. Protocol 3 writer disabled outside dedicated demo. No security bypass to make a budget pass. A hostile authorized client can submit a genuinely current epoch; Rules cannot attest when it originated. This correction prevents client-side stale-draft relabeling, not all malicious-current-authorized writes. Keep privacy policy/rate access untouched.

### Test matrix
Use real screen harness and real scoped session/outbox with SDK instrumentation; extend existing files, not a parallel test runner.
- For each of typed edit (title/description/status/priority), protocol-1 edit, new task, comment, time entry: begin at epoch 0, edit text, refresh to tombstoned epoch 1 then restored epoch 2; also direct 0 -> 2 observation. Assert original values/context preserved, no enqueue with epoch 2, no SDK send. Save original draft to review (if supported) with epoch-zero intent; inspect durable journal and reopen same scope after restart. Confirm no other queued row dispatched by this action.
- Same scenario starting at epoch 2 then 4; task-only generation 0 -> 2 with unchanged root; two generations changing; account/project switch during refresh; abandoned empty form can adopt new epoch, never dirty form.
- Explicit fresh edit after restore captures new epoch, succeeds under current rules; same-generation disjoint edit remains legal. Corrupted/missing context fails closed; cache and pending snapshots never unblock.
- Attempted queue after lost acknowledgement retains exact ID/payload; exact replay 1R/0W while receipt provable, obsolete receipt review; unknown outcome not treated as a new mutation. Role removal while draft open does not permit write. Include storage rejection then retry; no draft loss and no unrelated queue loss.

## 4. Additional coverage — typed lifecycle and export

The existing `scripts/moc-scenarios.cjs:lifecycleScenarios` fixtures exercise protocol-1 task/root transitions and 1/64/1000 note rows. Keep them unmodified for cost comparison. For typed records, extend `scripts/moc-publication.cjs:publicationScenarios` with existing stage/whole helpers, `createSparkPilot`, `createPublication`, meter and `verifyLifecycleBackup`. Publish legitimate protocol-2 EDITABLE fixture, use `getTask(pid, id, 1)` and `openProject(pid)` outside measured boundary to obtain starting revision/epoch. Use exact target doc and real transactions. Do not place measured action under Rules-disabled context. Read assertions outside measurement and prove the one intended changed record and no root/child writes. Setup fixture seeding, listener delivery and final assertion reads separately, not hide real application reads within setup.

Required functional coverage:
- Editable typed task archive/restore, exact replay, stale epoch edit, obsolete transition, owner/manager authorized and contributor/viewer/outsider denied; active root and valid epoch, forged marker/actor/revision/state denial; root archived denies ordinary typed edits and task transitions, restored old intent denied. Immutable snapshots and staged imports still reject lifecycle writes. Verify direct SDK denial leaves canonical data and history untouched.
- Typed root transitions one root document, no child fanout; once restored capture root epoch in new task lifecycle/edit intent. Task transition revisions are max(edit.revision, lifecycle.revision)+1; root typed lifecycle revision in marker. Include ordinary edit after restore and export, proving marker survives edit, original migrationId unchanged.
- Lifecycle-envelope export `milvayo.spark.lifecycle.v1` uses existing root read, one bounded record query, root reauthorization. Validate canonical v1 backup, original digest provenance, latest project/task lifecycle receipts, original changedAt seconds + nanoseconds, stable IDs, task state and epoch. "History" here is retained underlying records and latest lifecycle receipt/generation, not a full per-transition audit log; no additional log or collection.
- Exact roundtrip verify serialized output, archive/restore states, Unicode typed edit and task references, marker revision, fingerprint/checksum. Tampering without checksum recalculation rejected; semantic invalid marker with recomputed checksum rejected (bad parity, unknown ID, malformed timestamp, revision <= epoch). Hash is integrity not authentication; no claim of tamper-proof provenance against a caller able to recompute. Local verification uses no SDK operations. Reject this envelope as ordinary shared publication input; do not implement republishing. Verify root before/after generation mismatch or membership revoke fails cleanly instead of releasing stale export.
- No format change to immutable and untransitioned typed exports. Protocol-2 bounded profile max 100 canonical records; 1000-record **protocol-1 history** scaling evidence is not a supported typed 1000-record fixture.

## 5. MOCTEST budgets — append only

Keep 126 prior names and every ceiling field exactly; preserve historical 111/109/95/89/70. Record baseline SHA before edits and compare parsed key/field equality, not just counts. Reuse existing aggregation/meter; add scenarios with clear measured boundaries and real assertions. No new baseline override or test-only bypass. These are proposed ceilings, not measured results; use existing default samples, and note separately controlled contention retries. Keep no listener starts in isolated transitions and exports; no queries except bounded export. All cases zero deletes.

| New scenario name (emulator: unless stated) | SDK reads | Committed writes | Other ceilings/requirements |
|---|---:|---:|---|
| lifecycle-typed-task-archive | 1 | 1 | one write/transaction attempt, zero retries, zero query/listener starts |
| lifecycle-typed-task-restore | 1 | 1 | same |
| lifecycle-typed-task-replay | 1 | 0 | one transaction attempt, zero write attempts |
| lifecycle-typed-root-archive | 1 | 1 | one root write, zero task writes |
| lifecycle-typed-root-restore | 1 | 1 | same |
| lifecycle-typed-root-replay | 1 | 0 | zero write attempts |
| lifecycle-typed-obsolete-transition | 1 | 0 | explicit conflict, no write attempts |
| lifecycle-typed-observed-stale-draft | 0 | 0 | no write/transaction/query/listener attempts; durable local review |
| lifecycle-export-4 | 6 | 0 | 4 returned docs, 1 query, 2 direct root reads |
| lifecycle-export-18 | 20 | 0 | 18 returned docs, 1 query, 2 direct root reads |
| lifecycle-export-64 | 66 | 0 | 64 returned docs, 1 query, 2 direct root reads |
| lifecycle-export-100 | 102 | 0 | 100 returned docs, 1 query, 2 direct root reads |
| offline-sdk-double:lifecycle-directory-open-metadata | 0 | 0 | measure metadata handoff only (existing discovery + page subscription separate) |
| offline-sdk-double:lifecycle-stale-draft-review | 0 | 0 | real scoped journal, zero operations; test dirty and same-generation fresh controls separately |
| offline-sdk-double:lifecycle-envelope-verify | 0 | 0 | checksum + semantic verification only |

Scenario names may follow existing naming convention; avoid duplicate aliases. For directory path, screen harness additionally assert zero openProject calls and at most one existing listener, not a claim that Firestore page opening costs zero reads. For export, count N returned docs plus 2 roots, not one "query read"; no writes/deletes/transactions/listeners. Include fixture with actual lifecycle marker and verified export, not untransitioned C4 backup. If measuring a separate denied stale remote write (cache unaware), Rules must deny zero commits, count actual attempted writes and existing retry path; no fabricated zero network cost. Distinguish SDK counts, rule-dependent reads, per-query/index costs, bytes vs actual wire bandwidth and latency vs live service. Do not relax 126 previous ceilings. If any target fails, diagnose real path and report precise blocker rather than increase budgets to pass.

## 6. Execution order and final evidence

1. Freeze candidate; save pre-correction diff and baseline. F01 + its regression tests. F02 + tests. Typed functional export/lifecycle tests, then MOCTEST extensions. Keep implementation limited to existing modules. No schema/index changes required for these fixes; do not touch Rules unless a concrete failing adversarial case demands a narrowly reviewed correction.
2. Run focused tests with installed dependencies, not skipped UI tests. Run actual Spark demo emulator tests with existing rules and disposable fixtures. Then run full gates from same final source: `bash mtest.sh`, `bash moctest.sh`, `bash moctest.sh --emulator`. Check ports first; do not stop unrelated sessions. Run existing Expo dependency alignment, JS/JSX/CJS parsing, Web/Android production bundles, headless guest and shared-screen harness. Record actual interactive device acceptance as Not run unless actually executed.
3. Recompute both source fingerprints using existing qa-runner-common. If the new spec is part of audited source, add its exact path to the expanded fingerprint list only (existing included paths unchanged), before freezing and running gates. Preserve raw MTEST and both MOCTEST ZIPs, sample rows, report JSON, hashes, exact package/runtime, Rules/index hashes, budget comparison 126/126 and new scenario totals. Reverify archived inventories, sample counts and all hashes. Report payload/performance separately. Full gates must bind to the identical final source with no late edits; if source changes rerun affected evidence and full gate as necessary.
4. Generate cumulative C5 forward/reverse patch relative to C4 and incremental correction patch relative to reviewed C5. Verify apply/reverse byte-for-byte in isolated scratch reconstruction, not live checkout. Preserve earlier partial bundle, C4 checkpoint and existing rollback boundaries. If any database ever contains lifecycle history, code rollback must not drop markers or restore C4 Rules against that data. Preserve exports/journals. Existing lifecycle-aware Rules protect old client against stale writes. No live deployment, tags, commits, push, merge, C6, shared Canvas parity, governance expansion, time privacy redesign or rate policy change.
5. Update existing C5 QA report with dated correction addendum, roadmap, changelog (do not bump version). Document measured vs proposed cost, any pending product/device/live gates, raw archives and rollback paths. If any test fails or skipped required shared screen/emulator check, state exact blocker; do not mark closed. Leave uncommitted for independent review. Only owner approves a new source checkpoint.

## 7. Copy-and-paste Codex prompt

Download/extract this Markdown to phone Downloads. In the existing Milvayo Codex session paste:

```text
Continue C5 on work at e01bb0135884939f0aabe428e7ac17a47c85a976.

cd "$HOME/Milvayo" && cp "$HOME/storage/downloads/MILVAYO_C5_FINAL_CORRECTIONS.md" docs/MILVAYO_C5_FINAL_CORRECTIONS.md

Read the copied file in full, AGENTS.md, the existing C5 implementation plan, C5 QA report and roadmap. Implement F01 and F02 exactly, retaining the current C5 candidate and every rollback checkpoint. C4 is already closed and pushed; do not recommit it.

Preserve all 126 MOCTEST budgets field for field. Add the typed lifecycle, draft and verified lifecycle-envelope coverage using the existing harness and exact cost boundaries. Achieve 1 read/1 committed write for uncontended transitions, 1 read/0 writes for exact replay, zero for known stale draft handling, and N+2 reads/0 writes for verified lifecycle export. Keep existing listener and journal, no extra collections or root reads on warm paths.

Run all functional, adversarial Rules, offline and emulator MOCTEST, build, fingerprint and rollback gates against the same frozen final source. Update the QA report, roadmap and changelog, preserve raw QA archives. Leave C5 uncommitted for independent review. Do not deploy, merge, push, start C6 or modify live Firebase. Act as implementer, not planner; complete all named tests and report any actual blockers.
```
