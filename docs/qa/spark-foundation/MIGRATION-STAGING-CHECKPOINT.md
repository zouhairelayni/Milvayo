# C3 private migration staging and shared-screen operation costs

Predecessor `5240a98` is the verified C2 checkpoint. This slice adds the local staging engine and measures the session layer used by the shared screens. Shared publication, application migration controls, and C4–C9 remain open.

## Migration contract

- Sources are existing v1 and v2 collaboration backup envelopes or a normalized local workspace whose project, portfolio and program records round-trip exactly through the canonical record codec. Existing backups are validated before staging. The source remains available for rollback.
- Existing record IDs, project and relationship IDs, cloud actors and recipients, read markers, project currencies, resource rates, per-entry historical rates and original collaboration metadata are retained in the private archive. A projection that would discard a project field, an archive with an unsupported envelope, broken dependencies or an oversized record stops staging.
- Each stage uses a digest of its manifest and ordered chunk hashes. The bounded chunks are stored under a verified account scope and enforced single-writer lease. A restart verifies already stored chunks before skipping them. Verified export rechecks each chunk, recomputes the whole-backup checksums and validates canonical relationships.
- Abort removes only the scoped staging copy, preserves the original, and keeps the manifest until chunk cleanup succeeds. Storage quota errors retain verified chunks and leave the original untouched. Local device storage capacity still applies.
- The stage uses the existing AsyncStorage adapter. It isolates normal app accounts and relies on local platform storage security. Checksums detect corruption. Source provenance still depends on the selected backup.
- The canonical archive preserves attachment reference fields that the legacy codec supports. File transfer, historical file bytes absent from a backup, legacy ACL mapping and authoritative Firestore projection remain open. Importing an archive into the current narrow Spark record schema would lose data. Staging uses local storage only. Publication remains gated.

## Shared publication gate

Firestore rules can check known paths using `getAfter()`; their documented per-operation and batch access limits rule out checking an arbitrarily large manifest in one publish transition. A validated owner-local checksum establishes completeness of the staged backup. Shared publication also needs typed rules for each record, independently enforced access, verified importer identity distinct from historical attribution, and a visibility transition proven against missing and stale chunks. [Firestore rules access limits](https://firebase.google.com/docs/firestore/security/rules-conditions#access_call_limits)

A candidate for the next C3 slice is an immutable project-scoped manifest with bounded checkpoint transactions. Each transaction would introduce explicitly addressed typed records and advance that import's private progress only after the rules verify the same named writes. Publication would require proven completion and version compatibility. The prototype must measure the added authorization and checkpoint operations and reject skipped chunks, changed records and unauthorized reads of staged data before the rules can be released.

## Shared-screen cost contract

The emulator scenarios exercise project discovery, session open, mixed task/comment/time submission, replacement of a task listener while paging, explicit comment/time cursor reads, navigation away and back, Firestore SDK network disable/enable, queued write recovery and account switching. A second session for the same project/account must fail before starting a listener. Paging and navigation must stay at a single peak listener. The account-switch scenario uses distinct rules-authenticated Firestore clients and an injected account transition, with old drafts withheld from the second account. Interactive provider consent is pending device acceptance.

MOCTEST records SDK reads, writes, deletes, attempts, retries, subscriptions, unsubscriptions, peak concurrency, callback counts and JSON bytes. App-visible reconnect activity comes from the Firestore emulator and SDK callbacks. Actual wire transfer, real reconnect traffic and production billing are unmeasured. Rule evaluations may add reads for ACLs and parent or rate records. [Firestore rules-dependent billing](https://firebase.google.com/docs/firestore/pricing#cloud_firestore_security_rules)

| Shared-session scenario | SDK reads | Writes | Listener starts/stops/peak | Callback max | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Open, create and edit task, comment, log time | 6 | 4 | 1/0/1 | 2 | 579.062 |
| Page tasks, comments and time | 4 | 0 | 1/1/1 | 1 | 237.907 |
| Navigate away and return | 0 | 0 | 1/1/1 | 2 | 71.256 |
| Reconnect and flush one offline time entry | 2 | 1 | 0/0/1 | 2 | 176.376 |
| Switch between project members | 0 | 0 | 1/2/1 | 1 | 195.526 |

All 45 existing budgets held. Five added scenarios passed 10 samples each. Offline MOCTEST passed 170 samples. MOCTEST emulator passed 170 offline and 330 emulator samples. Archives under `qa-evidence/operation-cost/` are `2026-12-26T21-06-59-034Z-20700-640508.zip` and `2026-12-26T21-06-58-983Z-20698-9130e7.zip`.

Full MTEST passed with zero failures: 1,424 app, 525 legacy emulator and 7 Spark emulator passes. There were 23 app skips and 7 legacy skips. Archive `qa-evidence/functional/2026-12-26T21-06-45-205Z-19923-6ba789.zip`. MTEST and both MOCTEST reports matched source fingerprint `3f0781b73eba93dec601f65e6a15cf0346922061655d7a4683c7be002c813a3d`. Three focused staging tests passed. Expo dependency alignment and JSX parsing passed. Termux Metro returned HTTP 200 for Web and Android bundles. React Native DevTools reported an ARM64 setup error. Browser and Expo Go interaction and Fast Refresh were **Not run**.

## Rollback and remaining acceptance

Revert this checkpoint to restore the C2 source. Keep the original local data, backups and journals. A staged copy can be exported or removed through the staging API on a compatible build. Native and Web signed/device interaction, OAuth consent, real email and attestation remain unverified. Read-only Firebase verification confirmed the existing Standard database in `us-east1`, deployed rule source and index configuration, disabled billing and unenforced App Check for Auth and Firestore. C4–C9 depend on typed records and verified application parity. Legacy handlers remain necessary.

## Files

Added `src/cloud/spark/migrationStage.cjs`, `tests/cloud/spark-migration-stage.test.cjs`, `scripts/moc-shared-screens.cjs` and this report. Updated the Spark client, MOCTEST runner, scenarios and budgets, roadmap, legacy action inventory and cumulative changelog.
