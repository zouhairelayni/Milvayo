# C3 and C4 corrections

Base `bd3f1fa0` on `work`, with the original uncommitted C4 candidate as the corrective rollback base.

## Shared Tasks before-audit

The existing sheet has consistent group spacing, neutral chrome and semantic status colors. Existing controls need no new icons. The copy lacks a state for an acknowledged edit whose confirmed row has yet to arrive. Typography and section layout support that state with the existing muted text. The selected task can retain a stale revision after sync. Visual assets and motion are unnecessary for the correction.

- **Product** Milvayo organizes shared and local project work.
- **Character** Calm, exact and dependable.
- **World** Planning instruments and quiet technical workbenches.
- **Moments** Task status and actionable conflict review carry the detail.
- **Signature** The selected accent and established status colors retain their existing meaning.

Review standard from Unslop by Damir Sokolovsky, CC BY 4.0.

## Verification

The dedicated pre-fix emulator reproduced a whitespace-only title accepted by Rules and rejected on export. The first post-fix run exposed a test fixture comparing the root against a snapshot taken before membership revocation. The test now captures the root after that revocation.

## Implementation

- `model.cjs` and `publicationModel.cjs` use the same canonical text predicate. Typed-only Rules count UTF-16 units after replacing supplementary scalars with two ASCII characters and other non-ASCII scalars with one. The title expression excludes the complete ECMAScript trim set. SDK strings cannot faithfully carry unpaired surrogates, so the local intent validator rejects them before queueing. The Rules add no document access or index. [Firebase Rules string reference](https://firebase.google.com/docs/reference/rules/rules.String)
- `transport.cjs` returns the confirmed revision from the existing transaction. `SparkCollaboration.js` keeps the selected form base stable while a draft is dirty. After durable Save it closes the form. It blocks reselection while that task is queued or awaiting the acknowledged server revision, and clears barriers on page or session change. The same flush path serves explicit Sync and review reapplication, with one scoped listener.
- `publication.cjs` and `publicationStage.cjs` reattach using a fresh owner read, distinct original and cloud identities, the exact archive, and the verified commitment and cursor. The existing local binding, writer lease and stage remain authoritative on-device. Protocol 3 stays disabled in checked-in Rules and the normal app.
- The operation runner preserves the prior meter and distinguishes injected failures around real emulator transactions from actual concurrent clients. The same-revision case exposes the original injected denial on two SDK invocations, including the deliberate rethrow. Only one injection occurs. The fixture checks the first write never commits. Firestore 13.2.0 defaults to five attempts per SDK invocation, so the separate real-contention budget allows at most ten callbacks over two invocations.
- Directory selection uses the existing row and the screen test rejects an extra root get. Pagination and reconnection are measured separately. Export rechecks access after the query. Its checksum covers that query's records, while the original migration digest remains publication provenance.

## Rollback

The corrective source patches are relative to the preserved pre-correction C4 working tree. The forward and reverse directions were applied in a disposable reconstruction and compared byte-for-byte. `git apply --check` also passed for the reverse patch in the workspace. Preserve the earlier C4-to-C3 and C3-to-A2 patches and all local stages, journals, archives and tombstones. Export editable copies using a compatible reader before any rollback across the original C4 boundary. No rollback operation deletes shared records.

Interactive Expo Go, Fast Refresh, two-device collaboration, provider consent, download handling, signed Android builds and App Check attestation remain **Not run**.
## Final verification

MTEST passed with zero failures, cancellations or todos in all three suites. app-tests 1435 passed and 26 skipped, legacy-emulator-tests 531 passed and 10 skipped, spark-emulator-tests 13 passed and 0 skipped.

Offline MOCTEST passed 170 samples. The combined gate passed 794 emulator samples against 109 total ceilings. Compared every field in the saved 95 budgets against the candidate, and separately checked the 89 and 70 historical definitions. All matched. The upper-bound export and pagination use one fixture. Other new scenarios use ten iterations.

Expo dependency check, changed JS/JSX parsing, CJS syntax, Web and Android Metro bundling, headless Chromium guest onboarding and Tasks navigation, and `git diff --check` passed. The first headless navigation timed out while Metro was cold. The same guest path passed after warming Metro. The existing Termux DevTools warning appeared. An interrupted focused emulator launch was replaced by the complete MTEST gate.

### SDK measurements

| Emulator path | Samples | Read / committed write / delete max | Scheduled writes / callbacks / SDK retries max | Queries / result rows max | Listeners start / stop / peak max | JSON up / down bytes max | p50 / p95 / p99 ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| typed-edit | 10 | 1 / 1 / 0 | 1 / 1 / 0 | 0 / 0 | 0 / 0 / 0 | 182 / 349 | 14.181 / 20.630 / 20.630 |
| typed-edit-replay | 10 | 1 / 0 / 0 | 0 / 1 / 0 | 0 / 0 | 0 / 0 / 0 | 0 / 498 | 10.658 / 15.987 / 15.987 |
| typed-edit-conflict | 10 | 1 / 0 / 0 | 0 / 1 / 0 | 0 / 0 | 0 / 0 / 0 | 0 / 498 | 5.711 / 10.664 / 10.664 |
| typed-edit-multiple | 10 | 1 / 1 / 0 | 1 / 1 / 0 | 0 / 0 | 0 / 0 / 0 | 317 / 498 | 14.557 / 36.751 / 36.751 |
| typed-export-small | 10 | 6 / 0 / 0 | 0 / 0 / 0 | 1 / 4 | 0 / 0 / 0 | 0 / 1987 | 33.046 / 38.332 / 38.332 |
| typed-open-by-id | 10 | 1 / 0 / 0 | 0 / 0 / 0 | 0 / 0 | 0 / 0 / 0 | 0 / 361 | 6.200 / 14.472 / 14.472 |
| typed-invalid-local-edit | 10 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 | 0 / 0 / 0 | 0 / 0 | 0.146 / 0.505 / 0.505 |
| typed-edit-offline-intent | 10 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 | 0 / 0 / 0 | 0 / 0 | 0.126 / 0.297 / 0.297 |
| typed-edit-listener-reconnect | 10 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 | 1 / 1 / 1 | 0 / 2336 | 31.988 / 42.268 / 42.268 |
| typed-denial-recovery-disjoint | 10 | 2 / 1 / 0 | 2 / 2 / 0 | 0 / 0 | 0 / 0 / 0 | 406 / 1124 | 86.443 / 113.112 / 113.112 |
| typed-denial-recovery-overlap | 10 | 2 / 0 / 0 | 1 / 2 / 0 | 0 / 0 | 0 / 0 / 0 | 212 / 1090 | 31.682 / 59.342 / 59.342 |
| typed-denial-same-revision | 10 | 2 / 0 / 0 | 1 / 2 / 0 | 0 / 0 | 0 / 0 / 0 | 232 / 1102 | 18.211 / 24.677 / 24.677 |
| typed-real-contention-disjoint | 10 | 2 / 1 / 0 | 2 / 2 / 0 | 0 / 0 | 0 / 0 / 0 | 416 / 1134 | 36.108 / 54.641 / 54.641 |
| typed-real-contention-overlap | 10 | 2 / 1 / 0 | 1 / 2 / 0 | 0 / 0 | 0 / 0 / 0 | 200 / 1146 | 27.897 / 36.246 / 36.246 |
| typed-export-medium | 10 | 20 / 0 / 0 | 0 / 0 / 0 | 1 / 18 | 0 / 0 / 0 | 0 / 79317 | 53.776 / 85.729 / 85.729 |
| typed-export-large | 10 | 66 / 0 / 0 | 0 / 0 / 0 | 1 / 64 | 0 / 0 / 0 | 0 / 96933 | 112.778 / 155.252 / 155.252 |
| typed-export-bound-100 | 1 | 102 / 0 / 0 | 0 / 0 / 0 | 1 / 100 | 0 / 0 / 0 | 0 / 110731 | 167.507 / 167.507 / 167.507 |
| typed-listener-pagination | 1 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 | 2 / 2 / 1 | 0 / 172786 | 66.575 / 66.575 / 66.575 |
| compact-remote-only-reattach | 10 | 1 / 0 / 0 | 0 / 0 / 0 | 0 / 0 | 0 / 0 / 0 | 0 / 528 | 14.600 / 22.400 / 22.400 |
| compact-binding-progress | 10 | 1 / 0 / 0 | 0 / 1 / 0 | 0 / 0 | 0 / 0 / 0 | 0 / 528 | 9.815 / 16.050 / 16.050 |

Pagination returned two distinct 20-task pages, with four callbacks carrying 80 document instances and 40 reported changes. Reconnect produced up to four callbacks carrying four document instances and one change event. Both peaked at one active listener. Real disjoint contention wrote in all ten measured subject attempts. Real overlap wrote in four and returned a conflict in six, with one total winning commit per race. Maximum per subject was two explicit transaction invocations, one observed denial and zero internal SDK retries.

The earlier ordinary edit, replay and conflict ceilings were 1/1/0, 1/0/0 and 1/0/0. Offline enqueue and invalid intent have zero cloud operations. The authorization root may be accessed by Rules on task reads and writes. Export has two explicit root reads and the bounded query can depend on the root for authorization. Listener deliveries, SDK reads and Rules-dependent access estimates are distinct. Application JSON byte counts exclude transport and authentication overhead. Emulator timings do not establish production capacity.

The one-sample smoke run captured the new operation counts before pagination was wired. It correctly failed the missing paging case and the draft same-revision denial count, which counts an injected error and its intentional rethrow. The full gate uses the stable scenario catalog. All pre-existing ceilings were preserved.

### Evidence

- Original source fingerprint `621360745e88fade9a81837972586563c6f70fc6a1a7e878ef57bc2f10cd806e`
- Expanded source fingerprint `0326382875936aa8a3c19b916151bdd60f05687ffe12dd389691af1589e7485b`
- Spark Rules SHA-256 `20aa6e3240510f69a34536b1187c4de3a64a695d72ead52ee9ca5c4331d4fc1a`
- Spark indexes SHA-256 `133cd492fcd51be2d323be89d24c7e53a8ecf66e763ffad0c0f7cd72c11d09a1`
- Corrective reverse patch SHA-256 `36947658c025e2536703e4f212da4289801bc57274c766bfddb6a48db51a908f`
- `qa-evidence/functional/2026-12-27T18-16-14-608Z-29518-abf188.zip` SHA-256 `7b241aecccb40e35f40714cf0ce66495a17b99720cd14fe3887a841d4b6d4d21`
- `qa-evidence/operation-cost/2026-12-27T18-24-08-318Z-4807-698550.zip` SHA-256 `f6db609e7f13b3cfe6842951f6c8158f480ee0eb78f89efe964bfca9f19023aa`
- `qa-evidence/operation-cost/2026-12-27T18-24-08-717Z-29504-dbc267.zip` SHA-256 `5d86e79b1f3f515b86ddf558ca88377ad2a5afc99930086faef04b6e6a4dbba7`
- `qa-evidence/functional/C4-corrective-local.zip` contains the corrective patches and supplementary diagnostics.


## 27 December 2026 — Final C4 closure

The Tasks before-audit found consistent spacing, neutral and semantic colors, established icons, an existing confirmation message, readable typography and a stable layout. The detail to correct is stale selection after matched review. This workflow needs no new visual or motion treatment.

- **Product** Shared and local project work in one task workspace.
- **Character** Calm, exact and dependable.
- **World** Planning instruments and quiet technical workbenches.
- **Moments** Task status and explicit conflict review.
- **Signature** The established accent and meaningful status colors.

Review standard from Unslop by Damir Sokolovsky, CC BY 4.0.

Starting state was `work` at `bd3f1fa0ccf246517e5a33419d59f67f6881dff0`, with the 18:43 C4 candidate uncommitted. The closure remains uncommitted and unstaged. All historical rollback commits remain ancestors.

- `src/cloud/spark/taskSync.cjs` returns the already-verified preview revision and task ID after a durable typed match. A storage error leaves the review available. A session closed during persistence suppresses the response. Protocol-1 retains its original result shape.
- `src/screens/workspace/SparkCollaboration.js` shares the visible-row revision gate across matched review and write or duplicate acknowledgements. It checks session and page identity before using the result and preserves unrelated drafts.
- `tests/cloud/spark-shared-screens.test.cjs` exercises actual session and journal logic with SDK spies. `tests/ui/spark-shared-work.test.cjs` uses the screen harness to cover listener order, cached and pending snapshots, a retained queue item, an unrelated draft and listener denial.
- `scripts/qa-runner-common.cjs` fingerprints the copied closure specification in the expanded inventory. Rules, indexes, operation-cost budget definitions, app versions and earlier evidence were preserved.

The focused session regression records one existing authorized preview read and zero additional SDK calls during matched reapply, including after a local persistence failure and retry. The screen harness confirms no second sync invocation or listener. These focused fixtures use SDK and screen doubles. The normal emulator cost suite measures the existing real SDK paths independently.

### Final gates

Twenty focused tests passed with no skips or failures. All full MTEST suites had zero failures, cancellations and todos.

| MTEST suite | Passed | Skipped |
|---|---:|---:|
| app-tests | 1443 | 26 |
| legacy-emulator-tests | 536 | 10 |
| spark-emulator-tests | 13 | 0 |

Both MOCTEST modes passed, with 170 offline and 794 emulator samples. All 109 budget definitions matched the saved file byte-for-byte, and the 95, 89 and 70 preceding sets matched field by field. No new cost budget was introduced. The matched path was verified at the session seam with one existing preview read and zero subsequent SDK operations.

Expo dependency alignment, Web and Android Metro bundles, JS/JSX and CJS syntax, headless Chromium guest onboarding and Tasks navigation, and `git diff --check` passed. No full gate needed a retry. Interactive Expo Go, Fast Refresh, real two-device collaboration, downloads, provider consent, signed Android builds and App Check attestation were **Not run**. Independent review of these raw artifacts is pending.

### Evidence and rollback

Both source inventories and fingerprints match all three raw archives. The verified archives contain the original runner reports, logs and cost samples. The earlier 18:43 archive hashes and the previous corrective reverse patch were also verified against the closure specification.

- `qa-evidence/functional/2026-12-27T19-26-58-663Z-18562-58f591.zip` SHA-256 `2b556a7b802bcd984185df9f8ce80330be0ac851bf7b9faf46e2ec2de743767d`
- `qa-evidence/operation-cost/2026-12-27T19-35-43-633Z-23536-01a436.zip` SHA-256 `0f08baab94bf46b606b6340970c6ccce9696554959242065e14c97192bf64616`
- `qa-evidence/operation-cost/2026-12-27T19-35-44-035Z-23546-1ad259.zip` SHA-256 `ca9781a8f83c3bcd47b30abfe29209b8a6ce9eebb72af1512046c58228a9e4d1`
- `qa-evidence/functional/C4-final-closure-local.zip` SHA-256 `a1098bbd191078985b2cba80599505c02c13c777f2884fee0e9e013c9e8a2fca`
- Original fingerprint `599e94ad2b01f24be005774603ae637a76f0c20a94c4035ae98d27edfade9837`
- Expanded fingerprint `95a79abbd782c1ad21373164a48c07177e3bf307c9f07c2ec9e0dbb5339ecec1`
- Spark Rules SHA-256 `20aa6e3240510f69a34536b1187c4de3a64a695d72ead52ee9ca5c4331d4fc1a`
- Spark indexes SHA-256 `133cd492fcd51be2d323be89d24c7e53a8ecf66e763ffad0c0f7cd72c11d09a1`
- Closure forward patch SHA-256 `e75e1e6f10746bd16aa4fb2f6e3455b1057a8300b9385db1ba9a93f18a23ff47`
- Closure reverse patch SHA-256 `55d4a2c12978af47966b04a6ce1299f2e0e0e6618020fdc71562c6714b146917`

The closure source patch covers the five implementation and test paths above. Earlier documentation and the new dated QA addendum remain available after a code rollback. Both directions applied and reproduced byte-identical files in scratch against the saved dirty C4 baseline. The actual working tree passed `git apply --check` for the reverse direction. Preserve the older rollback boundaries, all local stages, journals and exported archives. No live data operation is part of rollback.
