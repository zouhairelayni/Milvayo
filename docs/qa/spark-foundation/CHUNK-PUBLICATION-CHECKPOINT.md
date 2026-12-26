# Bounded publication chunks

This checkpoint extends the existing protocol-2 writer and Tasks publication controls. Both previously stored protocol-2 snapshots and private stages use the same decoder, archive digest and record addresses. Protocol-1 discovery, journals, tasks, comments, time and invitations are unchanged. The client still requires a verified demo account and explicitly initiated publication.

## Operation audit

| Operation | Purpose | SDK cost |
| --- | --- | --- |
| Create root | Reserve the project ID, bind the verified owner to the immutable manifest and keep staged records private. | 1 write. A rejected or uncertain create can trigger an identity-check read. |
| Read progress before append | Resume from the last acknowledged state, verify owner and manifest, and serialize concurrent attempts. The root includes the full manifest even when the client only needs the next few addresses. | 1 read per attempt. |
| Write named records | Store independently addressable typed records. Rules require each address to be absent before the commit and present afterward. | 1 write per record. |
| Advance progress | Couple record creation with the manifest prefix becoming complete. The transaction must create every addressed row and each creation must fall inside the advancement. | 1 root write per chunk. |
| Verify prior references | Rules require a task's board and optional parent in already committed storage. This keeps imported task ancestry acyclic and rejects imports that reference absent records. | Up to 2 additional rule document-access calls per task. |
| Exact replay | After an uncertain acknowledgement compare every replayed row with its staged payload. Same-manifest progress alone does not establish equality. | 1 progress read and 1 read per replayed row, 0 writes. |
| Read back before publish | Verify the typed digest and canonical round trip against the local archive. Rules verify the accepted manifest's addresses, while the client verifies the payload. | 1 root read and 1 document read per returned record. |
| Finalize | Recheck the current lifecycle and immutable import identity before atomically making the complete snapshot visible. | 1 transaction read and 1 write. |
| Reopen and export | Verify archive integrity against the recorded digest before returning a complete project or backup. | 1 root read and 1 document read per returned record. Uses zero listeners. |
| Abort | Close writes first, delete the last accepted record in reverse order atomically with progress, and retain a terminal tombstone to prevent stale reuse. | 1 transaction read per step. Deletes remain one at a time. |
| Share with a viewer | Change the ACL explicitly after publication. Firebase Rules enforce member reads, and the imported actor labels convey no authority. | 1 transaction read and at most 1 write. |

The chosen maximum is three rows. A conservative count without relying on Rules call caching is six named row existence checks on the progress update plus twelve calls across three row creates. Each create needs the old and new root and at most two prior references. Four rows could require 24 calls, exceeding the 20-call atomic request budget. A reference to a row in the same chunk causes the client to split before the dependent row. Old clients retain the one-record path. If an older writer commits only part of a proposed chunk, retrying that whole chunk fails and resume starts at the server’s current progress. See the [Firestore rule access-call limits](https://firebase.google.com/docs/firestore/security/rules-conditions#access_call_limits).

## Emulator comparison

Each path used ten samples of the same fixture shape. The through-publish totals include root creation, readback and finalization. JSON and p95 cover checkpoints only. The compatibility path ran in the same emulator run for comparison.

| Records | Checkpoints before → after | SDK reads through publish | Committed writes through publish | JSON up before → after | JSON down before → after | Checkpoint p95 before → after |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 4 → 2 | 10 → 8 | 10 → 8 | 1,072 → 1,052 B | 1,392 → 708 B | 452 → 370 ms |
| 18 | 18 → 7 | 38 → 27 | 38 → 27 | 6,131 → 6,016 B | 9,926 → 3,902 B | 2,335 → 1,769 ms |
| 64 | 64 → 22 | 130 → 88 | 130 → 88 | 22,875 → 22,419 B | 79,414 → 27,430 B | 7,316 → 3,171 ms |

The preceding 64-record checkpoint p95 was 4,898 ms in a different run. The comparison here does not predict production latency, network bandwidth, or Firebase billing. The application JSON includes the longer fixture identifier used for the chunk runs. Migrations in the measured fixtures spent one read per checkpoint and one write per record plus one progress write per checkpoint. Reopen still needs one root read plus all returned records. No transaction retries or listeners occurred in these migration samples. The existing shared-screen session peaked at one active listener.

Offline MOCTEST passed 170 samples. Emulator MOCTEST passed 170 offline and 530 emulator samples against 70 ceilings. All 67 preceding budget entries are identical. SDK operations and JSON data were instrumented. Rules-dependent lookups are bounded estimates. The emulator does not report charged reads or actual wire bytes. Peak migration memory and 100-, 500- and 1,000-record fixtures were outside this implementation slice.

Evidence under `qa-evidence/operation-cost/` is `2026-12-26T23-11-46-603Z-5692-f208d6.zip` and `2026-12-26T23-11-46-313Z-5691-75faaf.zip`. Both reports use source fingerprint `980804156aaad28673004490a16c90a34a0031cfddf35eb1fa7c2c6e1e79dfec`. Expo dependency alignment, JSX parsing and Web and Android Metro requests passed. Headless Chromium 159 rendered the local app with cloud environment variables excluded, dismissed the first-run tour, and navigated to Tasks in guest mode. The browser emitted a console error from `react-native-svg` while rendering the existing first-run artwork. The guest navigation check still completed. Metro also reported the known Termux ARM64 React Native DevTools setup error.

Full MTEST passed 1,425 app, 525 legacy emulator and 8 Spark emulator tests with zero failures and the same source fingerprint. The app suite skipped 16 legacy emulator cases and eight Spark-only cases. The legacy suite skipped those eight Spark cases. Spark had zero skips. The functional archive is `qa-evidence/functional/2026-12-26T23-11-39-737Z-5484-30d041.zip`. Focused screen coverage verified that the Tasks sheet resumes using the returned checkpoint offset. Emulator coverage denied missing rows, out-of-range writes, premature visibility and mutations of accepted rows, then verified exact chunk replay and archive export. A separate disposable emulator check committed a three-row chunk with three distinct boards and three distinct parents. A batch that also tried to write a valid row beyond its declared progress was denied, and the accepted chunk exported the original canonical archive.

## Remaining architecture gates

The current 100-record cap and legacy root manifest representation still apply. Chunking reads that root fewer times. A compact address commitment or segmented manifest still needs independently verifiable order, completeness, crash recovery and bounded cleanup before it can replace this representation. Assess a forward-linked manifest commitment with a bounded key preimage and immutable starting commitment. Keep an explicit end marker and exercise exact replay and terminal abort before removing the old bound. This is a candidate for investigation.

Typed records are still immutable after publish. The next editing slice must keep archive evidence distinct from mutable record verification, support account-scoped reuse of the existing writer lease and outbox, and provide a verified transition for already published snapshots. Keep identifier fields stable and maintain per-record revisions. Queued edits require exact field bases and proof of acknowledgement. The current live-rate-at-sync and broad historical rate visibility in protocol 1 remain limitations. A unified model needs explicit historical rate versions and separate authorized cost documents before exposing more accounting workflows.

A compact-manifest prototype can commit to the first segment digest, archive digest and total count when reserving the project ID. Each advance would open only the next segment with the exact ordered keys and following segment digest, verify the preimage using Rules' SHA-256, and require all named creates in the same commit. One record per key and complete progression to an explicit end marker would establish address completeness. Abort could replay that immutable sequence forward up to the accepted offset, with each named delete coupled to progress. A constant-size checkpoint can expire from the live project root after publication, while the original digest stays as provenance supplied by the importer. The prototype must still prove record order on paged export, deny early end markers and reject duplicate keys across segments. It also needs a recovery path when the owner's original private stage is unavailable. [Firebase Rules hash functions](https://firebase.google.com/docs/reference/rules/rules.hashing)

For editable projects, keep typed task records authoritative. Let the existing Spark transport adapt record reads to the journal contract instead of copying each task into both collections. The first compatibility decision is whether existing roots gain an explicit, resumable editable transition or stay with a decoder until the owner upgrades. The typed reader must continue to verify existing immutable snapshots. A mutable export needs stable revision evidence and must detect changes during the paged export. Existing ACL and invitation checks should stay scoped to a project. Only a bounded view should acquire the existing writer lease and listener.

Supported record coverage remains as listed in [typed publication QA](TYPED-PUBLICATION-CHECKPOINT.md). Advanced fields and legacy v2 collaboration archives are refused before shared publication. The original archive, workspace and private stage stay intact.

## Device acceptance and rollback

In Expo Go and a real browser, run the supported local emulator configuration and sign in to verified demo accounts. In Tasks, open Shared tasks, check a compatible project and explicitly publish it. Close the sheet midway, restart the app, resume and verify against the original local project. Grant viewer access, verify from a second device with the selected demo identity, then revoke and retry a fresh read. Export the backup and verify it through the existing restore preview. Repeat once by cancelling an interrupted import. Confirm local and guest projects remain available. Edit the local application in Metro and check Fast Refresh with the same project open. These interaction checks were **Not run**.

The real browser and Android acceptance checklist also covers email and provider consent through the registered application, signed Android builds, and attestation with enforcement off. Follow the [Spark Auth guide](../../instructions/spark-auth.md), [Android signing guide](../../instructions/android-apk-first-build.md) and [App Check guide](../../instructions/spark-app-check.md). No actual delivery, consent, signed build or attestation was performed here.

Revert the chunk checkpoint on `work` to restore the one-record UI writer. Keep all local stages and workspace data. Restore the preceding Firestore rules from `1945a0f` only with the one-record app version, since that ruleset permits one record per append. The index configuration is identical across both checkpoints. A committed chunk only advances the existing compatible counter and stores the existing row format. Existing published snapshots and partial stages remain readable after a rollback. Preserve all rollback commits and stored projects.

Source changes cover the publication client, Tasks sheet, Spark Security Rules, focused emulator and screen test cases, MOCTEST scenarios and budgets, roadmap, cumulative changelog and action inventory. This checkpoint removes no legacy action and changes no index.

## Verified Firestore release

Firebase CLI 16.0.1 compiled and deployed only `firestore:rules` from `firebase.spark.json` to `milvayo`. Live reads confirmed byte-for-byte agreement with the tested rules, all existing index exemptions, the READY notes composite index, Standard Firestore in `us-east1`, disabled billing, and unenforced Auth and Firestore App Check. The indexes were already current. All test writes used demo emulators.

- Active ruleset `projects/milvayo/rulesets/3c5e543e-6644-402f-9433-b5fe3bd51192`
- Active rules SHA-256 `00536aa690ed942bc99102294dd415ebb22cdb38fcd699eac3abe300514678fc`
- Unchanged index source SHA-256 `1beab222c0428823ef3bc5c83db4aed740549bcbc33371eb3758788585216549`
- Prior active ruleset `projects/milvayo/rulesets/decf2a07-04e8-48f5-b3df-81111b9d126f`, preserved at `1945a0f`.
