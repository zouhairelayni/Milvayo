# Milvayo — C4 final closure: matched-review confirmation and evidence

**Date:** 27 December 2026

**Audience:** Codex implementation agent (Sol 6.2 low effort). Execute this specification, do not produce another plan.

**Scope:** one narrowly targeted C4 synchronization correction, evidence completion, and owner-review handoff.

**Expected base:** branch `work`, HEAD `bd3f1fa0ccf246517e5a33419d59f67f6881dff0`, with the corrected C4 candidate already uncommitted. Do not discard or overwrite it.

## 1. Establish baseline and ownership

Read this document in full, repository `AGENTS.md`, the existing roadmap, and:

- `docs/MILVAYO_C3_C4_CORRECTIONS_AND_MOCTEST_PLAN.md`
- `docs/qa/spark-foundation/C3-C4-CORRECTIONS.md`
- `docs/qa/spark-foundation/EDITABLE-TASKS-C4.md`
- `docs/qa/spark-foundation/COMPACT-IDENTITY-RECOVERY-C3.md`
- The relevant existing UI and test-runner instructions. Read the bundled Unslop skill before touching the Tasks screen; use existing styling and controls.

Run read-only inspection:

```bash
cd "$HOME/Milvayo" &&
git branch --show-current &&
git rev-parse HEAD &&
git status --short &&
git diff --stat &&
git diff --check
```

If the checkout has advanced, identify the actual current implementation and adapt this small correction without rolling back newer work. Do not reset, stash, clean, amend or overwrite unrelated files. Preserve the existing index/staging state. Do not stop other emulator or terminal sessions.

Before modifications, preserve a private evidence snapshot of the **entire current dirty C4 candidate**, including relevant untracked documentation and files, the exact `scripts/moc-baseline.json` (109 entries), source inventories/fingerprints and its Rules/index hashes. Keep it outside tracked implementation paths. Preserve all original QA and rollback archives. The next rollback boundary is this corrected candidate, not merely HEAD at C3.

Do not bump the app/package versions: the archived manifest version remains 0.8.10 and historical changelog labels extend through 0.8.61; reconciliation is a separate release task.

## 2. Verified baseline versus reported evidence

Independent review of `Milvayo_SOURCE_20261227_184317_578333.zip` found:

- 2,081 source inventory entries matched size and SHA-256; compared with the preceding C4 candidate, 16 files modified, two docs added, no removals.
- Original fingerprint: `621360745e88fade9a81837972586563c6f70fc6a1a7e878ef57bc2f10cd806e`
- Expanded fingerprint: `0326382875936aa8a3c19b916151bdd60f05687ffe12dd389691af1589e7485b`
- Spark Rules SHA-256: `20aa6e3240510f69a34536b1187c4de3a64a695d72ead52ee9ca5c4331d4fc1a`
- Spark index SHA-256: `133cd492fcd51be2d323be89d24c7e53a8ecf66e763ffad0c0f7cd72c11d09a1`
- All 95 preceding budget objects and all 89 earlier A0–A2/C3 objects match the current 109-entry baseline. Preservation of the original 70 is also reported and must remain intact.
- Independent offline MOCTEST: 170 samples, 17 offline budgets passed. Focused dependency-free Node tests: 28 passed; two additional files could not load because js-sha256 was absent in the independent environment. A separate pilot/screen run had 12 passes and seven dependency-skipped screen cases. Changed CJS syntax passed.
- An independently reconstructed source delta applied and reversed byte-for-byte for all 18 changed paths. This is not verification of the actual original corrective patch artifact, which was not included.

Reported implementer gates for the 18:43 candidate (not independently reproduced in full): MTEST 1,435 app / 531 legacy emulator / 13 Spark emulator passed, no failures, skips 26/10/0; MOCTEST 170 offline and 794 emulator samples, 109 total budgets; Expo dependency checks, parsing, Web and Android bundles, warmed headless guest flow passed. Interactive device acceptance was Not run. The raw evidence and actual corrective patches were not available to the independent reviewer.

The three main corrections are already implemented: typed canonical Unicode parity, confirmed listener revision barrier for write/duplicate acknowledgements, and remote-only compact reattachment. **Do not redo or redesign them.** No new blocking security or cost issue was found at source level.

## 3. Remaining defect: matched review can unblock a stale row

### Reproduction and invariant

The existing `src/cloud/spark/taskSync.cjs` review flow reads a server task using `previewReview()`. On reapply, it computes:

```js
const replacement = makeIntent(preview.current, scope.uid, id(nextId), row.intent.desired);
await queue.resolveReview(mutationId, replacement);
preview = null;
return { outcome: replacement ? 'queued' : 'matched' };
```

If another member has already made the desired change, the new intent is null. The queue entry is durably resolved without sending a mutation. The Tasks screen currently handles only the `queued` result by calling `flushQueued(active)`; the `matched` result bypasses the existing confirmation barrier.

Minimal sequence:

1. The page displays confirmed revision 1, title Original.
2. A peer commits title Matching remote value at revision 2; current page delivery is delayed.
3. The original queued intent encounters overlap and enters review.
4. The user requests Read shared version; the existing server read obtains revision 2 and the desired value already matches.
5. Reapply resolves the queue with outcome matched; no new intent and no write.
6. Until the listener delivers revision 2, revision 1 could become selectable again.
7. Another edit of the title from revision 1 can incur an avoidable conflict.

The underlying model sequence was independently reproduced. This is a source-level UX/reliability finding, not a demonstrated device incident, silent data loss, or authorization bypass.

**Invariant:** after typed review resolution by matching a verified server preview, a task must not become editable from a visible page row older than the preview's revision. This is the same bounded confirmation rule used after write or duplicate acknowledgement. The revision is a minimum confirmed base, not a guarantee of the latest global state. A later concurrent change can still legitimately require review.

## 4. Exact implementation (small diff; no new architecture)

### 4.1 Return the existing verified preview revision on typed matched resolution

File: `src/cloud/spark/taskSync.cjs`, existing `rebaseReview` operation.

Retain all existing review, mutation-ID, actor, project, task, writer lease, account-scope and authorization checks. Do not broaden which errors can be reapplied. Do not perform an additional `getTask`, root read, transaction, or listener subscription.

Capture the existing `preview.current` before the await. Retain it until the durable resolution completes; if persistence fails, leave the review and its exact original intent available for retry. Clear the private preview after successful resolution as today.

Suggested replacement for the narrow tail of the existing method (adapt names to actual source):

```js
const current = preview.current;
const replacement = makeIntent(current, scope.uid, id(nextId), row.intent.desired);
await queue.resolveReview(mutationId, replacement);
preview = null;
if (replacement) return { outcome: 'queued' };
return editVersion === 1
  ? { outcome: 'matched', taskId: row.intent.taskId, confirmedRevision: current.revision }
  : { outcome: 'matched' };
```

- `makeIntent` already validates revision and canonical fields. Use the previously verified, scoped server preview; do not invent an acknowledgement or label it a committed write.
- Return the additional metadata only for a typed matched result. Keep protocol-1 result shapes unchanged. The queued path stays the same.
- Use existing scope guarding at the session boundary; no result from a closed or replaced account/session may update another screen.
- Do not persist the confirmation metadata in the journal or Firestore. It is transient presentation state.
- A non-empty replacement continues through the normal explicit flush and may encounter another conflict. Do not suppress legitimate conflict detection.

### 4.2 Reuse the existing page-revision barrier

File: `src/screens/workspace/SparkCollaboration.js`.

Existing state: `confirmations` (task ID to minimum revision), `confirmedPage` ref, `pageToken` ref, `session` ref, `mounted`, and `waitingForTask`. Existing `flushQueued` already captures the active page/session, handles write/duplicate, resets the selected task when appropriate and blocks until its row reaches the acknowledged revision.

Extract the short post-resolution logic into one helper or equivalently reuse it in both paths. Do not introduce a second map, queue, hook, polling timer or listener. Example:

```js
function confirmTaskRevision(active, token, taskId, revision) {
  if (!mounted.current || session.current !== active ||
      pageToken.current !== token || !Number.isSafeInteger(revision) ||
      revision < 1) return;
  if (task?.id === taskId) resetTask();
  const row = confirmedPage.current?.rows.find(item => item.id === taskId);
  if (row && row.revision < revision) {
    setConfirmations(previous => ({
      ...previous,
      [taskId]: Math.max(previous[taskId] ?? 0, revision),
    }));
  }
}
```

This is illustrative code integrated with the existing closure/state structure, not a new standalone module. Preserve the existing page token and account guards. The helper sets a barrier only for the visible task; a page that does not contain the task need not fetch it. Selection from a new page waits for its first authorized server snapshot and the existing per-page state reset.

Update `flushQueued` to call this helper after successful typed write/duplicate of the captured head and keep its current return/notice semantics. Capture the head intent and page token *before* awaiting the flush. Ensure no preview/matched path is confused with an actual write acknowledgement.

In the existing Reapply queued edit handler, capture the active session/page token and review mutation/task identity before awaiting `active.rebaseReview`. After return, reject stale UI outcomes (unmounted, replaced session, changed page token). Clear the matching review UI. If outcome is queued, retain the current `flushQueued` path. If outcome is typed matched, verify the returned taskId matches the captured review task and the revision is valid; apply the same helper. Do not flush anything on matched. Never reset a different task's dirty form.

- If the existing listener has already delivered revision >= preview revision, immediately permit selection.
- If the confirmed page is older, show the existing Waiting for confirmed task state and disable that row until the normal listener delivers the revision or a later one.
- Ignore cached or pending-write snapshots exactly as today. Keep scope/page token checks on delayed callbacks.
- The recognized matched outcome is a no-op review resolution, not a duplicate commit. Do not change `transport.patch`, mutation semantics, Rules, indexes, publication schema, outbox format, or protocol 3 capability.
- Preserve explicit Discard semantics: discarding an intent intentionally is not proof the desired value was written. Do not misclassify discard as matched.

### 4.3 Minimal documentation cleanup

The independent archive-wide delta reported three Markdown trailing double-spaces used as hard breaks in the copied plan and a spare blank line at EOF in the corrective QA doc. These are not implementation failures. If needed for strict full-tree whitespace hygiene, use ordinary blank lines or explicit Markdown paragraph formatting for the new closure doc and trim accidental EOF blank lines. **Do not gratuitously edit the previous copied corrective plan or change its historical fingerprint.** Distinguish tracked git diff --check from untracked Markdown checks.

## 5. Functional and security regression tests

Extend the existing tests, preferably `tests/cloud/spark-shared-screens.test.cjs`, `tests/ui/spark-shared-work.test.cjs`, and the existing task-sync test seam. Do not add a framework, extra dependency or fake production SDK path. Use actual queue and session implementation for model/session checks and the existing screen harness for delayed listener delivery.

### Session-level tests (required)

| Case | Assertions |
|---|---|
| Typed review preview matches desired at revision 2 | `rebaseReview` returns matched, correct taskId and confirmedRevision 2, exact reviewed intent removed only after durable queue persistence, no replacement, no transport patch or additional get |
| Typed review preview does not match desired | Existing queued result, replacement uses exact preview base, normal conflict/flush semantics unchanged |
| Protocol-1 matched result | Original exact result shape `{ outcome: 'matched' }`; no typed metadata |
| Local persistence failure resolving matched | Original queue retained, no falsely resolved notice or barrier; retry remains possible |
| Wrong mutation ID / stale preview / permission denial | Existing rejection preserved; no unauthorized reapply |
| Account/session closed or replaced | No old-account UI result, lease and scoped journal semantics unchanged |

Use real existing queue writes when feasible; record the number of preview reads separately. The review preview is the already existing authorized task get, not an added read. Include a meaningful assertion that the matched reapply path performs no further SDK operations. Do not use a standalone fake zero-cost action.

### Screen regression matrix (required)

Add a fixture to the existing typed screen harness that reproduces the precise sequence in section 3. Model one active page listener whose authoritative revision delivery is delayed independently of the existing preview read.

1. Start at revision 1, save original intent, then produce a real or mocked conflict response through existing harness seam; verify durable queue and review visible.
2. Read shared version at revision 2, whose desired field already matches; apply rebase result matched with correct metadata. Verify queue is cleared, no flush called, no extra get and no extra listener.
3. Before confirmed revision 2 arrives, the stale visible row is disabled and cannot open a second editor. The existing waiting text is displayed, and unrelated task(s) can still be edited if otherwise eligible.
4. Deliver cached or pending-write revision 2; verify still blocked.
5. Deliver authoritative revision 2 or greater; verify row becomes selectable. Open it and edit a second field or title; assert the new intent's baseRevision is the delivered revision and before/desired contains only actual changed fields. No false repeat overlap from the stale base.
6. Variant: authoritative revision 2 arrives before matched reapply resolves; no waiting barrier required and no redundant listener/read.
7. Variant: stale callback after page navigation or listener denial; no previous page restored or foreign task reopened. Where available, verify account switch and session close with delayed resolution.
8. Variant: two queued tasks, matched resolution of the first leaves the second pending/review-protected and any unrelated dirty form unchanged.
9. Preserve existing write-before-listener, write-after-listener, duplicate-after-lost-ack, dirty form, persistence-failure, permission-denial and protocol-1 screen tests.

A screen test may use the real `makeIntent` model and existing session mock; do not call that emulator verification. Run the screen harness with installed dependencies; a skip caused by missing dependencies is not a pass. No need to manufacture an additional emulator test case if actual session regression plus existing emulator security suite covers the behavior; document evidence boundaries precisely.

## 6. Cost contract and MOCTEST

Freeze all 109 existing budget objects field by field. No budget changes are required by this fix. Preserve original 70, 89, 95 and 109 ceilings from the saved baseline and earlier Git/QA checkpoints. Do not remove scenario coverage, change meter semantics, or loosen retry, listener or payload ceilings.

| Scenario | SDK reads | Committed writes | Deletes | Notes |
|---|---:|---:|---:|---|
| Ordinary/multi-field typed edit | 1 | 1 | 0 | No project-root write |
| Exact replay / overlap | 1 | 0 | 0 | Existing conflict review |
| Offline/invalid local edit | 0 | 0 | 0 | No cloud operations |
| Existing review preview | 1 | 0 | 0 | Already required authorized task read, separate from resolution |
| Matched resolution after preview | 0 | 0 | 0 | No patch, query, root read or new listener |
| Manual open / compact remote-only reattach | 1 | 0 | 0 | Separate compact progress 1/0 |
| Export N typed rows | N+2 | 0 | 0 | 6/20/66/102 for N=4/18/64/100; never remove final authorization read |
| Controlled disjoint contention | 2 | 1 | 0 | 2 scheduled writes, 2 callbacks |
| Controlled overlap / same revision denial | 2 | 0 | 0 | 1 scheduled write, 2 callbacks |
| Paging / reconnect | Existing | Existing | 0 | Peak 1 active listener |

Assert zero additional operations at the actual matched session seam, using existing SDK spies or meter. A new permanent MOCTEST budget is optional only if the existing meter can exercise a meaningful real scenario without duplicate fixture infrastructure; otherwise the session regression plus full unchanged 109-budget gate is sufficient. If a meaningful new scenario is added, preserve the existing 109 objects exactly and clearly report the new key/sample count and why it is needed. Do not label a mocked session test a real emulator cost sample. SDK reads, Rules-dependent access estimates, listener delivery and actual billed usage remain separate.

## 7. Evidence and final gates

Before starting, inspect existing ports and processes without killing or reusing another active emulator. Use the existing Termux runners. On a frozen final candidate with the required dependencies installed, execute sequentially:

```bash
cd "$HOME/Milvayo" &&
git diff --check &&
bash mtest.sh &&
bash moctest.sh &&
JAVA_TOOL_OPTIONS='-Xms64m -Xmx640m -XX:ActiveProcessorCount=2' bash moctest.sh --emulator &&
npx expo install --check
```

The heap override is the previously documented Termux option; use the established default if suitable. If an emulator port is occupied, report and wait for it to clear or use an already supported disposable configuration; do not stop another session. Run focused tests first and use the existing Web/Android Metro bundling, JS/JSX/CJS syntax and headless guest onboarding → Tasks checks. No live SDK environment or production credentials in local tests.

Compare exact baseline JSON objects, not just budget count or max counters. Require no missing or failed scenarios, all old budget fields identical, correctly labeled offline and emulator results. Expected minimum coverage: 170 offline and 794 emulator samples with 109 budgets; report actual counts, not assumptions. If the new tests change MTEST counts, report actual pass/fail/cancel/todo/skip by suite; do not reuse 1,435/531/13 as new results. Keep existing expected environment-only skips distinct from blocked required tests.

Update the existing cumulative changelog, roadmap checkpoint and `docs/qa/spark-foundation/C3-C4-CORRECTIONS.md` with a dated closure addendum, preserving all earlier evidence. Record the exact source base, dirty status, changed paths, actual results, failure/retry notes, counts, budget-preservation comparison, original and expanded source fingerprints, Rules/index hashes, and new evidence/rollback file paths + SHA-256. Keep historical test reports intact. Include the new plan filename in expanded fingerprint inventory if that is consistent with existing audit-document inventory conventions, and finalize before running evidence gates; never edit fingerprinted source afterward without rerunning the affected gates.

### Raw QA package required for independent review

The preceding implementer reported these archives and hashes:

| Artifact | SHA-256 (reported; independently check if present) |
|---|---|
| `qa-evidence/functional/2026-12-27T18-16-14-608Z-29518-abf188.zip` | `7b241aecccb40e35f40714cf0ce66495a17b99720cd14fe3887a841d4b6d4d21` |
| `qa-evidence/operation-cost/2026-12-27T18-24-08-318Z-4807-698550.zip` | `f6db609e7f13b3cfe6842951f6c8158f480ee0eb78f89efe964bfca9f19023aa` |
| `qa-evidence/operation-cost/2026-12-27T18-24-08-717Z-29504-dbc267.zip` | `5d86e79b1f3f515b86ddf558ca88377ad2a5afc99930086faef04b6e6a4dbba7` |
| `qa-evidence/functional/C4-corrective-local.zip` | Contains original corrective patches; reported reverse patch SHA-256 `36947658c025e2536703e4f212da4289801bc57274c766bfddb6a48db51a908f` |

Locate these read-only, verify integrity if present and preserve them. They are **not** substitutes for the new final frozen-source runs. The normal source ZIP excludes qa-evidence; upload/provide the latest full MTEST archive, offline MOCTEST archive, emulator MOCTEST archive and final closure rollback evidence separately. Supply exact filenames/paths, hashes, report.json/samples.json and per-suite raw logs in their normal archives; ensure both source fingerprints match the final candidate in all three new gate archives. Include the prior corrective archive or its verified hashes if needed for chain-of-custody. Never bundle credentials, .env, user workspaces, emulator exports or sensitive logs. If the archives cannot be made available, mark independent raw-evidence acceptance pending rather than claiming it passed.

### Rollback

Create a minimal final closure forward/reverse patch against the saved dirty 18:43 C4 corrective candidate (not against the committed C3 base alone). Verify both directions using an isolated scratch reconstruction: forward patch produces byte-identical final changed files, reverse returns byte-identical prior files including additions/deletions. Run correct-direction `git apply --check` without touching the actual user's working tree; archive patch hashes, source inventories and instructions. Preserve the preceding C4-to-C3, C3-to-A2 and prior corrective boundaries. No rollback operation should delete shared records, stages, archives or journals. Editable copies require a compatible reader/export before rolling across their original feature boundary.

## 8. Hard stop and acceptance

- Only the narrow matched-review issue, necessary tests and documentation/evidence are in scope. Do not start C5 or broaden field/task/time/Canvas/governance parity.
- No new Firestore documents/collections, listeners, reads, transactions, indexes, billing, paid services, schema change, root writes or retry machinery.
- Preserve Spark-only, local-first/guest mode, scoped journal, writer lease, exact replay, immutable snapshot integrity, compact recovery and protocol-3 demo-only guard. Do not weaken any Rules or security controls.
- No dependency or app version bump, no commit, push, merge, tag, release, deployment, or live Firebase change without separate explicit owner authorization.
- Interactive Expo Go, real two-device collaboration, provider consent, downloads, signed APK and App Check attestation remain Not run unless actually exercised and evidenced. A headless guest flow is not device acceptance.
- If any required gate fails or cannot run, fix only within scope or report the blocker. Do not declare closure based only on source review or stale evidence.

Deliver: concise actual outcome; changed files and rationale; old/new budget comparison; test/skip counts; SDK cost of matched resolution; evidence paths/hashes and rollback verification; explicit remaining independent review/device acceptance gaps. Leave candidate uncommitted and unstaged for review, preserving pre-existing staging state. **Stop and request approval before C5.**

## 9. Exact Codex prompt (paste into existing session)

Continue the Milvayo C4 implementation on the existing work branch. You are the implementer, not the planner.

Copy the downloaded document into the existing docs directory:

```bash
cd "$HOME/Milvayo" &&
cp "$HOME/storage/downloads/MILVAYO_C4_FINAL_CLOSURE.md" docs/MILVAYO_C4_FINAL_CLOSURE.md
```

Read the copied document in full and execute sections 1–8 alongside AGENTS.md and the existing corrective plan and QA documentation. Preserve the current dirty C4 candidate and all 109 cost budgets.

Implement the matched-review no-op revision barrier using the already-read verified preview and existing page listener. Add the session and delayed-listener regression coverage; keep the matched resolution zero cloud operations after preview. Do not redesign synchronization or alter Rules/indexes/protocol guards. Run the full MTEST and MOCTEST gates and existing build/headless checks, package the raw QA archives and independently reversible closure patch, and update existing docs with actual evidence.

Leave all changes uncommitted for owner review. Do not start C5, commit, push, merge, deploy, change Firebase, or bump versions. Report any blocked verification honestly and stop after the C4 closure handoff.
