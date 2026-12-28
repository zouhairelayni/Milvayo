# C4 typed task editing

## Before audit

In Tasks → Shared tasks, spacing uses the existing 8- and 12-unit groups. Color uses the selected accent for priority and status. Icons have no role in this flow. Copy needs to distinguish an editable copy from a snapshot. Typography and layout can keep the shared controls and task list. Details need an explicit publication choice and a pending indicator. Visual content is the tasks themselves. The sheet already owns the motion. Review standard is Unslop by Damir Sokolovsky, CC BY 4.0.

Product — local-first project work with an explicit sharing choice.
Character — calm, exact, dependable.
World — planning instruments and quiet technical workbenches.
Moments — choosing the copy type and resolving a conflicting edit.
Signature — the selected accent and visible task status.

## Storage and authorization

An owner chooses an editable copy during the existing local publication preflight. The immutable version marker is written when the new protocol-2 copy is reserved and follows its account-scoped stage through resume. An already occupied project ID cannot be overwritten or upgraded in place. The original local workspace and immutable snapshots remain usable. Protocol 3 keeps its existing disabled write gate.

Typed tasks retain the canonical `projectRecords/task-<taskId>` address. The task data and one bounded edit envelope are committed in the same document transaction. The edit envelope stores revision, actor, mutation ID, exact field base and desired values. The existing journal and writer lease persist and replay that intent. Disjoint changes can merge against the current field bases. Overlap or uncertain acknowledgement after a later write enters review. The root stores initial import provenance and is never updated by a task edit.

The existing Tasks shared sheet uses one document-ID-bounded listener for task rows. Owner-controlled roles allow task updates by owners, managers and contributors. Viewers read only. Current membership and the allowed field diff are evaluated by Rules. A task’s existing identifying, relational and historical fields cannot change in this editor. Invitations, task creation, notes, time and richer edits remain outside this copy’s controls. [Firestore field validation](https://firebase.google.com/docs/firestore/security/rules-fields)

## Export and rollback

An editable export reads a complete, bounded single query, verifies canonical reconstruction and the exported backup checksum, and rechecks access against the current root before saving. The original import digest remains historical provenance. Immutable readback retains the original digest checks. The edit envelope is sync metadata and is omitted from the portable canonical backup.

Before reverting the application and Rules source, export editable copies that have received edits. An older reader expects immutable snapshot content to match the original publication digest and may reject an edited copy. Recovery uses a verified export or the preserved local source. The rollback does not delete shared records, revert live task edits or rewrite history.

This candidate has emulator-only shared screens. Interactive Web and Android, device restart, downloaded-file handling, real provider consent and App Check attestation are **Not run**.

## Verification notes

- Expo dependency alignment, JS/JSX syntax, Web and Android Metro bundles and the headless guest Tasks flow passed. Termux reproduced the existing ARM64 DevTools warning and the Web onboarding SVG console error.
- The first screen harness test exposed a mismatch between its VM realm and the model validator. The fixture now passes plain objects in the model’s own realm. The focused screen suite passed, including explicit local save without SDK synchronization.
- An initial full run passed the app suite but reported emulator ports busy while a one-sample cost smoke test was still shutting down. The smoke test had already output its sampled rows. Subsequent runs are serialized and the cost child exits only after emulator client cleanup and evidence flush.
- The C4 reverse code patch passed `git apply --check`. Its SHA-256 is `c89048fcf8023f7f1213bfde14f682f0d0a96b79e42de6856984058a22a79dd8`.
- Directory opening reuses the returned copy version. Opening an unlisted project by ID reads one root to select the correct record adapter. The task mutation itself performs no explicit root read, and no root writes.
- Pending fields display from the account-scoped journal. Saving a typed edit does not contact Firestore. The existing queue controls start synchronization explicitly.
- Concurrent commits exposed a stale-revision permission response before the SDK returned a standard contention code. The transport now writes only the changed canonical fields and rechecks once after that denial. The second transaction proceeds only if the record revision advanced, and applies the same exact payload and authorization checks. The focused emulator suite passed real concurrent edits, denial cases, lost acknowledgement, restart and verified export after the fix.

Full MTEST passed with 1,432 application, 530 legacy emulator and 13 Spark emulator tests. There were zero failures, 26 application skips, ten legacy skips and zero Spark skips. The added dedicated Spark test accounts for the extra skip in the first two suites. The full archive is `qa-evidence/functional/2026-12-27T16-14-04-506Z-23046-f4c362.zip` and includes the reverse code patch.

The verified source fingerprints are `e9c14f66a67975f5ce87a69f4edaec3e917e22318a8ed7285c2f88308b392825` and `a70a497ab7f9dc89545de4c21253c918b0f443cd5904a650352e2e2986f079f7`. The focused test and full rerun confirmed the contention fix with the new path still on one authoritative task document.

## Measured operation costs

Offline MOCTEST passed 170 samples. Emulator MOCTEST passed 672 samples. All 95 budgets passed, including the unchanged 89 C3 and 70 original ceiling objects. Both cost archives match the functional source inventories. The raw files are `2026-12-27T16-13-09-871Z-22211-56bb73.zip` and `2026-12-27T16-27-25-444Z-5075-57c97e.zip` under `qa-evidence/operation-cost/`.

| Typed path | SDK reads | Committed writes | Deletes | SDK retries | Peak listeners | JSON up/down bytes, max | Emulator p95 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Ordinary edit | 1 | 1 | 0 | 0 | 0 | 182 / 349 | 45.935 ms |
| Multi-field edit | 1 | 1 | 0 | 0 | 0 | 317 / 498 | 34.929 ms |
| Exact replay | 1 | 0 | 0 | 0 | 0 | 0 / 498 | 26.744 ms |
| Overlapping conflict | 1 | 0 | 0 | 0 | 0 | 0 / 498 | 19.350 ms |
| Enqueue before sync | 0 | 0 | 0 | 0 | 0 | 0 / 0 | 0.445 ms |
| Active listener disconnect and reconnect | 0 | 0 | 0 | 0 | 1 | 0 / 2,252 | 56.503 ms |

A reconnect sample had one explicit network cycle, one listener start and stop, and a maximum of four snapshot callbacks and four delivered document instances. The Rules access estimate is up to two root accesses for a one-read, one-write edit and up to one for replay or conflict, before any caching. Concurrent retry amplification was exercised functionally. The isolated cost samples did not encounter contention. SDK counts and application JSON are distinct from billing, wire bandwidth and production latency.
